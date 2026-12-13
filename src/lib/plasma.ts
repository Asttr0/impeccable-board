/*
 * Background for the transition screens (invite, join, lobby, theme reveal, phase curtains):
 * the 21st.dev "az" ASCII look. A slow "paper swirl" field in #09090B → #1D4ED8 → #A855F7 →
 * #F0ABFC shows softly behind (bgOpacity 59), and on top every 9px cell becomes a braille glyph
 * whose dots light up with the cell's brightness (contrast 158, density 20), pulsing.
 *
 * It runs as one WebGL1 fragment shader instead of Canvas2D: the same recipe, but the dots are
 * drawn at the screen's real pixel density (sharp on retina) and it costs the CPU nothing.
 */

const VERTEX = `
attribute vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }
`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 u_resolution;   // canvas size in device pixels
uniform float u_time;        // seconds
uniform float u_cell;        // braille cell size in device pixels (9 css px)

const vec3 C0 = vec3(0.035, 0.035, 0.043);  // #09090B
const vec3 C1 = vec3(0.114, 0.306, 0.847);  // #1D4ED8
const vec3 C2 = vec3(0.659, 0.333, 0.969);  // #A855F7
const vec3 C3 = vec3(0.941, 0.671, 0.988);  // #F0ABFC

vec3 palette(float x) {
  x = clamp(x, 0.0, 1.0) * 3.0;
  vec3 c = mix(C0, C1, smoothstep(0.0, 1.0, clamp(x, 0.0, 1.0)));
  c = mix(c, C2, smoothstep(0.0, 1.0, clamp(x - 1.0, 0.0, 1.0)));
  return mix(c, C3, smoothstep(0.0, 1.0, clamp(x - 2.0, 0.0, 1.0)));
}

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// "Paper swirl": soft folds that turn around the centre (speed 25, zoom 38, intensity 35).
float field(vec2 frag) {
  vec2 p = (frag - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y) * 2.1;
  float t = u_time * 0.22;
  float r = length(p);
  float a = 1.25 * exp(-r * 0.85) + t * 0.35;
  float ca = cos(a), sa = sin(a);
  p = mat2(ca, -sa, sa, ca) * p;
  float v = sin(p.x * 2.1 + 1.3 * sin(p.y * 1.6 + t) + t * 0.7)
          + sin(p.y * 2.5 + 1.2 * sin(p.x * 1.8 - t * 0.9) - t * 0.5)
          + 0.55 * sin((p.x - p.y) * 3.0 + t * 1.1);
  v = 0.5 + 0.5 * (v / 2.55);
  return smoothstep(0.08, 0.98, v);
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  // Soft background: the field itself at 59% (it is smooth, so it already reads as blurred).
  vec3 bg = palette(field(frag)) * 0.59;

  // Braille: sample the field once per cell, at its centre. A cell is 9 x 14 css px, a braille
  // glyph's proportions, so the 2 x 4 dots sit apart like real type instead of merging.
  vec2 cell = vec2(u_cell, u_cell * 1.56);
  vec2 cellId = floor(frag / cell);
  vec2 centre = (cellId + 0.5) * cell;
  float lum = field(centre);
  lum = clamp((lum - 0.5) * 1.58 + 0.5, 0.0, 1.0);             // contrast 158
  // Pulse: each cell breathes on its own phase (anim intensity 60).
  float phase = hash(cellId) * 6.2832;
  float level = lum * (1.0 + 0.3 * sin(u_time * 2.6 + phase));

  // Dot (i, j) lights when the cell is brighter than the dot's own random threshold, so
  // brighter cells fill up dot by dot; density 20 keeps the dark areas empty.
  vec2 px = frag - centre;                                       // pixels from the cell centre
  float unit = u_cell / 9.0;                                     // one css pixel
  vec2 pitch = vec2(3.6, 3.1) * unit;
  vec2 dotId = clamp(floor(px / pitch + vec2(1.0, 2.0)), vec2(0.0), vec2(1.0, 3.0));
  vec2 dotCentre = (dotId - vec2(0.5, 1.5)) * pitch;
  float threshold = 0.2 + 0.8 * hash(cellId * 7.13 + dotId * 1.37);
  float on = step(threshold, level);
  float d = length(px - dotCentre);
  float radius = 1.05 * unit;
  float dotMask = on * (1.0 - smoothstep(radius - 0.6, radius + 0.6, d));

  vec3 ink = mix(palette(lum), C3, 0.35) * (0.75 + 0.45 * lum);
  vec3 col = mix(bg, ink, dotMask * clamp(0.55 + level * 0.6, 0.0, 1.0));
  // Fine grain (12) so flat areas don't band.
  col += (hash(frag + fract(u_time) * 97.0) - 0.5) * 0.03;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn("[backdrop]", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

/**
 * Starts the background on a canvas and returns a stop function. The canvas fills its
 * positioned parent. Pauses while the tab is hidden; one still frame for reduced motion.
 */
export function startPlasma(canvas: HTMLCanvasElement): () => void {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: "low-power" });
  const fail = () => { canvas.classList.add("plasma--fallback"); return () => {}; };
  if (!gl) return fail();
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return fail();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return fail();
  gl.useProgram(program);

  // One triangle that covers the whole screen.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "a_position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const uResolution = gl.getUniformLocation(program, "u_resolution");
  const uTime = gl.getUniformLocation(program, "u_time");
  const uCell = gl.getUniformLocation(program, "u_cell");

  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const start = performance.now() - 8_000;
  let frame = 0;
  let stopped = false;
  let dpr = 1;

  function resize() {
    // Real pixel density (capped at 2) so the dots stay crisp; the shader is cheap per pixel.
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
      gl!.viewport(0, 0, width, height);
    }
  }

  function draw(now: number) {
    frame = 0;
    if (stopped) return;
    resize();
    gl!.uniform2f(uResolution, canvas.width, canvas.height);
    gl!.uniform1f(uTime, (now - start) / 1000);
    gl!.uniform1f(uCell, Math.round(9 * dpr));
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    if (!still && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function visibility() {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
    else if (!frame && !still && !stopped) frame = requestAnimationFrame(draw);
  }

  document.addEventListener("visibilitychange", visibility);
  frame = requestAnimationFrame(draw);
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", visibility);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
}
