/*
 * Background for the transition screens (invite, join, lobby, reveals, phase curtains).
 * Each mode has its own look (LOOKS below). The braille looks show a slow field softly behind
 * (bgOpacity 59), and on top every 9px cell becomes a braille glyph whose dots light up with the
 * cell's brightness (contrast 158, density 20), pulsing. The dither look has no background: each
 * cell is one square pixel, on or off by a Bayer threshold.
 *
 * It runs as one WebGL1 fragment shader instead of Canvas2D: the same recipe, but the dots are
 * drawn at the screen's real pixel density (sharp on retina) and it costs the CPU nothing.
 */

const VERTEX = `
attribute vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }
`;

const FIELD_FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 u_resolution;   // the canvas, in device pixels
uniform vec2 u_size;         // this small texture
uniform float u_time;
uniform float u_look;

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = mat2(1.6, 1.2, -1.2, 1.6) * p;
    a *= 0.5;
  }
  return v;
}

// "Paper swirl": soft folds that turn around the centre (speed 25, zoom 38, intensity 35).
float swirl(vec2 frag) {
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

// "Smoke": slow, folded plumes (domain-warped noise; speed 25, zoom 38, detail 32).
float smoke(vec2 frag) {
  vec2 p = (frag - 0.5 * u_resolution) / min(u_resolution.x, u_resolution.y) * 2.6;
  float t = u_time * 0.09;
  vec2 q = vec2(fbm(p + vec2(0.0, t)), fbm(p + vec2(5.2, 1.3) - vec2(t * 0.8, 0.0)));
  vec2 r = vec2(fbm(p + 2.2 * q + vec2(1.7, 9.2) + t * 0.6), fbm(p + 2.2 * q + vec2(8.3, 2.8) - t * 0.5));
  float v = fbm(p + 2.4 * r);
  return smoothstep(0.22, 0.82, v);
}

float field(vec2 frag) {
  return u_look < 0.5 ? swirl(frag) : smoke(frag);
}

void main() {
  gl_FragColor = vec4(field(gl_FragCoord.xy * (u_resolution / u_size)), 0.0, 0.0, 1.0);
}
`;

const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 u_resolution;   // canvas size in device pixels
uniform float u_time;        // seconds
uniform float u_cell;        // cell size in device pixels (9 css px)
uniform float u_look;        // 0 swirl + braille, 1 smoke + braille, 2 smoke + dither
uniform vec3 u_c0;
uniform vec3 u_c1;
uniform vec3 u_c2;
uniform vec3 u_c3;

vec3 palette(float x) {
  x = clamp(x, 0.0, 1.0) * 3.0;
  vec3 c = mix(u_c0, u_c1, smoothstep(0.0, 1.0, clamp(x, 0.0, 1.0)));
  c = mix(c, u_c2, smoothstep(0.0, 1.0, clamp(x - 1.0, 0.0, 1.0)));
  return mix(c, u_c3, smoothstep(0.0, 1.0, clamp(x - 2.0, 0.0, 1.0)));
}

float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// The field, computed once per few pixels in the first pass and smoothly sampled here.
uniform sampler2D u_field;
float field(vec2 frag) {
  return texture2D(u_field, frag / u_resolution).r;
}

// 4 x 4 ordered-dither threshold for a cell: the 2 x 2 Bayer matrix [0 2; 3 1], nested.
float bayer2(vec2 a) {
  return a.x < 0.5 ? (a.y < 0.5 ? 0.0 : 3.0) : (a.y < 0.5 ? 2.0 : 1.0);
}
float bayer(vec2 id) {
  return (4.0 * bayer2(mod(id, 2.0)) + bayer2(mod(floor(id / 2.0), 2.0)) + 0.5) / 16.0;
}

void main() {
  vec2 frag = gl_FragCoord.xy;
  float unit = u_cell / 9.0;                                     // one css pixel

  if (u_look > 1.5) {
    // Dither ("Base"): no background; each 9px cell is one square pixel in the field's own
    // colour, on when its brightness beats the cell's Bayer threshold. It pulses gently.
    vec2 cellId = floor(frag / u_cell);
    vec2 centre = (cellId + 0.5) * u_cell;
    float lum = field(centre);
    lum = clamp((lum - 0.5) * 1.58 + 0.5, 0.0, 1.0);            // contrast 158
    float phase = hash(cellId) * 6.2832;
    float level = lum * (1.0 + 0.3 * sin(u_time * 2.6 + phase));
    float on = step(bayer(cellId), level * 0.82);
    vec2 inCell = abs(frag - centre);
    float half_ = 0.5 * u_cell - 0.9 * unit;                     // a hairline gap between pixels
    float square = 1.0 - smoothstep(half_ - 0.5, half_ + 0.5, max(inCell.x, inCell.y));
    vec3 ink = palette(0.15 + 0.8 * lum) * (0.62 + 0.3 * lum);
    vec3 col = mix(u_c0 * 0.6, ink, on * square);
    col += (hash(frag + fract(u_time) * 97.0) - 0.5) * 0.025;
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    return;
  }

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
  vec2 pitch = vec2(3.6, 3.1) * unit;
  vec2 dotId = clamp(floor(px / pitch + vec2(1.0, 2.0)), vec2(0.0), vec2(1.0, 3.0));
  vec2 dotCentre = (dotId - vec2(0.5, 1.5)) * pitch;
  float threshold = 0.2 + 0.8 * hash(cellId * 7.13 + dotId * 1.37);
  float on = step(threshold, level);
  float d = length(px - dotCentre);
  float radius = 1.05 * unit;
  float dotMask = on * (1.0 - smoothstep(radius - 0.6, radius + 0.6, d));

  vec3 ink = mix(palette(lum), u_c3, 0.35) * (0.75 + 0.45 * lum);
  vec3 col = mix(bg, ink, dotMask * clamp(0.55 + level * 0.6, 0.0, 1.0));
  // Fine grain (12) so flat areas don't band.
  col += (hash(frag + fract(u_time) * 97.0) - 0.5) * 0.03;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

/**
 * The three looks, one per mode. The page says which with <html data-stage="…">.
 * - hackathon: 21st.dev "az", braille over a paper swirl, blue → violet → pink.
 * - presentation: 21st.dev "neon 1", braille over smoke, in deep teal → amber.
 * - notebook: 21st.dev "Base", a square-pixel dither over smoke, ember red → cream.
 */
export type StageLook = "hackathon" | "presentation" | "notebook";
const LOOKS: Record<StageLook, { look: number; colors: [string, string, string, string] }> = {
  hackathon: { look: 0, colors: ["#09090B", "#1D4ED8", "#A855F7", "#F0ABFC"] },
  presentation: { look: 1, colors: ["#020A0B", "#06333A", "#0F8B8D", "#F6B44B"] },
  notebook: { look: 2, colors: ["#0C0A09", "#7C2D12", "#F25C3B", "#FCE7C3"] }
};

function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function currentLook(): StageLook {
  const value = document.documentElement.dataset.stage as StageLook | undefined;
  return value && value in LOOKS ? value : "hackathon";
}

/** Sets the look of every transition screen on the page (the mode's colours and pattern). */
export function setStageLook(look: StageLook): void {
  if (document.documentElement.dataset.stage !== look) document.documentElement.dataset.stage = look;
}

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

function link(gl: WebGLRenderingContext, fragment: string): WebGLProgram | null {
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, fragment);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return null;
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.bindAttribLocation(program, 0, "a_position");
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

/**
 * Starts the background on a canvas and returns a stop function. The canvas fills its
 * positioned parent. Pauses while the tab is hidden; one still frame for reduced motion.
 *
 * Two passes: the slow field (noise, swirl) is drawn into a small texture, about one texel
 * per 4 css pixels, then the full-size pass only reads it and draws the dots. So even the
 * smoke look costs a laptop's GPU very little at full resolution.
 */
export function startPlasma(canvas: HTMLCanvasElement): () => void {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: false, powerPreference: "low-power" });
  const fail = () => { canvas.classList.add("plasma--fallback"); return () => {}; };
  if (!gl) return fail();
  const fieldProgram = link(gl, FIELD_FRAGMENT);
  const program = link(gl, FRAGMENT);
  if (!fieldProgram || !program) return fail();

  // One triangle that covers the whole screen.
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const f = {
    resolution: gl.getUniformLocation(fieldProgram, "u_resolution"),
    size: gl.getUniformLocation(fieldProgram, "u_size"),
    time: gl.getUniformLocation(fieldProgram, "u_time"),
    look: gl.getUniformLocation(fieldProgram, "u_look")
  };
  const m = {
    resolution: gl.getUniformLocation(program, "u_resolution"),
    time: gl.getUniformLocation(program, "u_time"),
    cell: gl.getUniformLocation(program, "u_cell"),
    look: gl.getUniformLocation(program, "u_look"),
    field: gl.getUniformLocation(program, "u_field"),
    colors: ["u_c0", "u_c1", "u_c2", "u_c3"].map((name) => gl.getUniformLocation(program, name))
  };

  // The small texture the field is drawn into.
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const framebuffer = gl.createFramebuffer();
  let texW = 0;
  let texH = 0;

  let shown: StageLook | null = null;
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const start = performance.now() - 8_000;
  let frame = 0;
  let stopped = false;
  let dpr = 1;

  function resize() {
    // Real pixel density (capped at 2) so the dots stay crisp.
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const w = Math.max(1, Math.ceil(canvas.clientWidth / 4));
    const h = Math.max(1, Math.ceil(canvas.clientHeight / 4));
    if (w !== texW || h !== texH) {
      texW = w;
      texH = h;
      gl!.bindTexture(gl!.TEXTURE_2D, texture);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, w, h, 0, gl!.RGBA, gl!.UNSIGNED_BYTE, null);
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, framebuffer);
      gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, texture, 0);
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    }
  }

  function draw(now: number) {
    frame = 0;
    if (stopped) return;
    resize();
    const time = (now - start) / 1000;
    const look = currentLook();

    // Pass 1: the field, small.
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, framebuffer);
    gl!.viewport(0, 0, texW, texH);
    gl!.useProgram(fieldProgram);
    gl!.uniform2f(f.resolution, canvas.width, canvas.height);
    gl!.uniform2f(f.size, texW, texH);
    gl!.uniform1f(f.time, time);
    gl!.uniform1f(f.look, LOOKS[look].look);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);

    // Pass 2: the dots, full size.
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    gl!.viewport(0, 0, canvas.width, canvas.height);
    gl!.useProgram(program);
    gl!.activeTexture(gl!.TEXTURE0);
    gl!.bindTexture(gl!.TEXTURE_2D, texture);
    gl!.uniform1i(m.field, 0);
    gl!.uniform2f(m.resolution, canvas.width, canvas.height);
    gl!.uniform1f(m.time, time);
    gl!.uniform1f(m.cell, Math.round(9 * dpr));
    if (look !== shown) {
      shown = look;
      gl!.uniform1f(m.look, LOOKS[look].look);
      LOOKS[look].colors.forEach((hex, index) => gl!.uniform3fv(m.colors[index], rgb(hex)));
    }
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
