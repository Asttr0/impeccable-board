/*
 * "Plasma" background for the transition screens (join, lobby, theme reveal, phase curtains,
 * invite page). Plain WebGL1, one fullscreen triangle, no libraries. The fragment shader is
 * the 21st.dev Shader Builder "Plasma" recipe, unchanged. A light braille layer (Canvas2D)
 * sits on top, sampling the same field, for a little neon texture.
 */

// "Plasma" — made with the 21st.dev Shader Builder
// Packed WebGL1 uniforms (the shader exposes readable u_* aliases as macros):
//   u_colors[8] (first 4 used)
//   vec3(0.086, 0.043, 0.043)
//   vec3(0.761, 0.251, 0.165)
//   vec3(0.957, 0.616, 0.216)
//   vec3(1.000, 0.910, 0.761)
//   u_scene = vec4(canvas width, canvas height, seconds * 0.86, 4.0)
//   u_shape = vec4(1.50, 0.48, 0.50, 0.00)
//   u_surface = vec4(2.40, 0.92, -0.50, 1.00)
//   u_finish = vec4(3.04, 0.61, 0.016, 0.35)
//   u_transform = vec4(7.0, 0.00, 0.16, 0.0)
//   u_space = vec4(0.00, 0.00, pointer x, pointer y)
//   u_cursor = vec4(presence, 4.0, 0.65, 0.30)
const FRAGMENT = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec3 u_colors[8];
// Seven packed vectors + eight colour vectors = 15 fragment uniform vectors,
// one below WebGL1's guaranteed minimum. Macros preserve the public u_* API.
uniform vec4 u_scene;      // resolution.xy, time, colour count
uniform vec4 u_shape;      // scale, intensity, paramA, warp
uniform vec4 u_surface;    // detail, contrast, brightness, saturation
uniform vec4 u_finish;     // hue, vignette, blur, grain
uniform vec4 u_transform;  // seed, rotation, drift, OKLab toggle
uniform vec4 u_space;      // offset.xy, pointer.xy
uniform vec4 u_cursor;

#define u_resolution u_scene.xy
#define u_time u_scene.z
#define u_colorCount u_scene.w
#define u_scale u_shape.x
#define u_intensity u_shape.y
#define u_paramA u_shape.z
#define u_warp u_shape.w
#define u_detail u_surface.x
#define u_contrast u_surface.y
#define u_brightness u_surface.z
#define u_saturation u_surface.w
#define u_hue u_finish.x
#define u_vignette u_finish.y
#define u_blur u_finish.z
#define u_grain u_finish.w
#ifdef GL_FRAGMENT_PRECISION_HIGH
#define u_seed u_transform.x
#else
// Keep hash inputs inside mediump's guaranteed ±2^14 range.
#define u_seed mod(u_transform.x, 31.0)
#endif
#define u_rotate u_transform.y
#define u_drift u_transform.z
#define u_oklab u_transform.w
#define u_offset u_space.xy
#define u_mouse u_space.zw
#define u_cursorPresence u_cursor.x
#define u_cursorEffect u_cursor.y
#define u_cursorStrength u_cursor.z
#define u_cursorRadius u_cursor.w

float hash21(vec2 p) {
#ifndef GL_FRAGMENT_PRECISION_HIGH
  p = mod(p, 31.0);
#endif
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

// Even, un-structured white noise for film grain (Dave Hoskins hash12). The
// multiply hash above is fine for value noise but shows a faint axis-aligned
// mesh at integer fragment coords, which reads as a net over flat areas.
float grainHash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
#ifndef GL_FRAGMENT_PRECISION_HIGH
  p = mod(p, 31.0);
#endif
  float n = sin(dot(p, vec2(41.0, 289.0)));
  return fract(vec2(15731.743, 7892.321) * n);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(17.0, 9.2);
    a *= 0.5;
  }
  return v;
}

// --- OKLab colour mixing (perceptual), gated by u_oklab -----------------------
vec3 srgbToLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)),
    step(0.04045, c));
}
vec3 linearToSrgb(vec3 c) {
  // max() guards the sRGB branch: out-of-gamut OKLab interpolations can send a
  // channel negative, and pow(negative, …) is NaN which mix()/step() would
  // then propagate. The linear branch clips such channels to 0 downstream.
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
    step(0.0031308, c));
}
vec3 linToOklab(vec3 c) {
  float l = 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b;
  float m = 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b;
  float s = 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b;
  l = pow(max(l, 0.0), 1.0 / 3.0);
  m = pow(max(m, 0.0), 1.0 / 3.0);
  s = pow(max(s, 0.0), 1.0 / 3.0);
  return vec3(
    0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s);
}
vec3 oklabToLin(vec3 c) {
  float l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  float m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  float s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  l = l * l * l; m = m * m * m; s = s * s * s;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);
}
vec3 mixColour(vec3 a, vec3 b, float t) {
  if (u_oklab > 0.5) {
    vec3 la = linToOklab(srgbToLinear(a));
    vec3 lb = linToOklab(srgbToLinear(b));
    return clamp(linearToSrgb(oklabToLin(mix(la, lb, t))), 0.0, 1.0);
  }
  return mix(a, b, t);
}

// Mix through the recipe colours; x is clamped to 0..1. WebGL1 forbids
// dynamic uniform indexing in fragment shaders, hence the constant loop.
vec3 palette(float x) {
  float n = max(u_colorCount - 1.0, 1.0);
  float f = clamp(x, 0.0, 1.0) * n;
  vec3 col = u_colors[0];
  for (int i = 0; i < 7; i++) {
    if (float(i) < n)
      col = mixColour(col, u_colors[i + 1],
        smoothstep(0.0, 1.0, clamp(f - float(i), 0.0, 1.0)));
  }
  return col;
}

vec3 hueRotate(vec3 col, float a) {
  const mat3 toYIQ = mat3(0.299, 0.596, 0.211,
                          0.587, -0.274, -0.523,
                          0.114, -0.322, 0.312);
  const mat3 toRGB = mat3(1.0, 1.0, 1.0,
                          0.956, -0.272, -1.106,
                          0.621, -0.647, 1.703);
  vec3 yiq = toYIQ * col;
  float ca = cos(a), sa = sin(a);
  yiq = vec3(yiq.x, yiq.y * ca - yiq.z * sa, yiq.y * sa + yiq.z * ca);
  return toRGB * yiq;
}

vec3 shade(vec2 uv, vec2 p, float t) {
  float k = 2.0 + u_intensity * 6.0;
  float v = sin(p.x * k + t) + sin(p.y * k * 0.8 - t * 0.7)
    + sin((p.x + p.y) * k * 0.6 + t * 0.5)
    + sin(length(p) * k * 1.2 - t);
  return palette(0.5 + 0.5 * sin(v + u_seed));
}

void main() {
  vec2 uv = gl_FragCoord.xy / u_resolution.xy;
  vec2 screenUv = uv;
  vec2 p = (gl_FragCoord.xy - 0.5 * u_resolution.xy)
    / min(u_resolution.x, u_resolution.y);
  float cursorMask = 0.0;

  // Cursor modes 1–3 are local distortions. Push shifts the same screen-space
  // coordinates before field transforms, so Zoom/Rotate don't change its feel.
  if (u_cursorPresence > 0.001) {
    // u_mouse is normalized to -1..1 in canvas space. Convert it to the same
    // aspect-corrected screen space as p so effects stay under the cursor.
    vec2 cursor = (0.5 * u_mouse * u_resolution.xy)
      / min(u_resolution.x, u_resolution.y);
    vec2 cursorDelta = p - cursor;
    if (u_cursorEffect < 0.5) {
      p += cursor * u_cursorPresence * u_cursorStrength * 0.55;
    } else {
      float cursorDistance = length(cursorDelta);
      vec2 cursorDirection = cursorDelta / max(cursorDistance, 0.0001);
      cursorMask = u_cursorPresence
        * (1.0 - smoothstep(0.0, u_cursorRadius, cursorDistance));
      if (u_cursorEffect < 1.5) {
        p -= cursorDirection * cursorMask * u_cursorStrength * 0.24;
      } else if (u_cursorEffect < 2.5) {
        float cursorAngle = cursorMask * u_cursorStrength * 2.2;
        float cc = cos(cursorAngle), cs = sin(cursorAngle);
        p = cursor + mat2(cc, -cs, cs, cc) * cursorDelta;
      } else if (u_cursorEffect < 3.5) {
        float ripple = sin(
          cursorDistance / max(u_cursorRadius, 0.001) * 18.0 - u_time * 5.0);
        p -= cursorDirection * ripple * cursorMask * u_cursorStrength * 0.07;
      }
    }
  }

  // Keep presets that read uv (rather than p) in the same warped space.
  uv = p * min(u_resolution.x, u_resolution.y) / u_resolution.xy + 0.5;
  p *= u_scale;
  // Field transform: rotate, pan, pointer push, slow drift.
  if (abs(u_rotate) > 0.0001) {
    float cr = cos(u_rotate), sr = sin(u_rotate);
    p = mat2(cr, -sr, sr, cr) * p;
  }
  p += u_offset;
  if (u_drift > 0.0001)
    p += u_drift * vec2(sin(u_time * 0.31), cos(u_time * 0.23));
  // Organic domain warp.
  if (u_warp > 0.0) {
    p += u_warp * (vec2(
      fbm(p * u_detail + u_seed),
      fbm(p * u_detail + vec2(5.2, 1.3))) - 0.5);
  }
  // Shade, with an optional soft 5-tap blur.
  vec3 col;
  if (u_blur > 0.0) {
    float e = u_blur;
    float pe = e * u_scale;
    vec2 uvE = vec2(e) * min(u_resolution.x, u_resolution.y) / u_resolution.xy;
    col  = shade(uv, p, u_time) * 0.36;
    col += shade(uv + vec2(uvE.x, 0.0), p + vec2(pe, 0.0), u_time) * 0.16;
    col += shade(uv - vec2(uvE.x, 0.0), p - vec2(pe, 0.0), u_time) * 0.16;
    col += shade(uv + vec2(0.0, uvE.y), p + vec2(0.0, pe), u_time) * 0.16;
    col += shade(uv - vec2(0.0, uvE.y), p - vec2(0.0, pe), u_time) * 0.16;
  } else {
    col = shade(uv, p, u_time);
  }
  // Post: contrast, saturation, hue, brightness, vignette, grain.
  if (abs(u_contrast - 1.0) > 0.0001)
    col = (col - 0.5) * u_contrast + 0.5;
  if (abs(u_saturation - 1.0) > 0.0001) {
    float luma = dot(col, vec3(0.299, 0.587, 0.114));
    col = mix(vec3(luma), col, u_saturation);
  }
  if (abs(u_hue) > 0.0001)
    col = hueRotate(col, u_hue);
  if (abs(u_brightness) > 0.0001)
    col += u_brightness;
  if (u_vignette > 0.0001) {
    float vd = length(screenUv - 0.5) * 1.41421356;
    col *= 1.0 - u_vignette * smoothstep(0.35, 1.0, vd);
  }
  if (u_cursorPresence > 0.001 && u_cursorEffect > 3.5)
    col += (vec3(0.18) + col * 0.12) * cursorMask * u_cursorStrength;
  if (u_grain > 0.0001)
    col += (grainHash(
      gl_FragCoord.xy + vec2(u_seed * 17.0, u_seed * 31.0)) - 0.5) * u_grain;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const VERTEX = `
attribute vec2 a_position;
void main() { gl_Position = vec4(a_position, 0.0, 1.0); }
`;

const COLORS = new Float32Array([
  0.086, 0.043, 0.043,
  0.761, 0.251, 0.165,
  0.957, 0.616, 0.216,
  1.0, 0.91, 0.761,
  0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
]);

/** Same numbers as the shader, so the braille layer follows the plasma. */
const SCALE = 1.5, INTENSITY = 0.48, SEED = 7.0, DRIFT = 0.16;
const RENDER_SCALE = 0.5;

function compile(gl: WebGLRenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn("[plasma]", gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export interface PlasmaOptions {
  /** Draw the braille texture over the plasma. */
  braille?: boolean;
}

/**
 * Starts the plasma on a canvas and returns a stop function. The canvas fills its
 * positioned parent. Pauses while the tab is hidden; one still frame for reduced motion.
 */
export function startPlasma(canvas: HTMLCanvasElement, options: PlasmaOptions = {}): () => void {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
  if (!gl) { canvas.classList.add("plasma--fallback"); return () => {}; }
  const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
  const program = gl.createProgram();
  if (!vs || !fs || !program) { canvas.classList.add("plasma--fallback"); return () => {}; }
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) { canvas.classList.add("plasma--fallback"); return () => {}; }
  gl.useProgram(program);

  // One triangle that covers the whole screen.
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "a_position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const at = (name: string) => gl.getUniformLocation(program, name);
  gl.uniform3fv(at("u_colors"), COLORS);
  gl.uniform4f(at("u_shape"), 1.5, 0.48, 0.5, 0.0);
  gl.uniform4f(at("u_surface"), 2.4, 0.92, -0.5, 1.0);
  gl.uniform4f(at("u_finish"), 3.04, 0.61, 0.016, 0.35);
  gl.uniform4f(at("u_transform"), 7.0, 0.0, 0.16, 0.0);
  gl.uniform4f(at("u_space"), 0, 0, 0, 0);
  gl.uniform4f(at("u_cursor"), 0, 4.0, 0.65, 0.3); // cursor off
  const scene = at("u_scene");

  const dots = options.braille ? brailleLayer(canvas) : null;
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const start = performance.now() - Math.random() * 20_000;
  let frame = 0;
  let stopped = false;

  function resize() {
    // The field is soft, so it renders below screen resolution and the browser scales it up:
    // DPR capped at 2, then 0.5x. That is 1/4 to 1/16 of the pixels and keeps 60fps on laptops.
    const dpr = Math.min(window.devicePixelRatio || 1, 2) * RENDER_SCALE;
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
    const seconds = (now - start) / 1000;
    gl!.uniform4f(scene, canvas.width, canvas.height, seconds * 0.86, 4.0);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    dots?.draw(seconds * 0.86);
    if (!still && !document.hidden) frame = requestAnimationFrame(draw);
  }

  function visibility() {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; }
    else if (!frame && !still) frame = requestAnimationFrame(draw);
  }

  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("resize", resize);
  frame = requestAnimationFrame(draw);
  return () => {
    stopped = true;
    cancelAnimationFrame(frame);
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("resize", resize);
    dots?.remove();
    gl.getExtension("WEBGL_lose_context")?.loseContext();
  };
}

/*
 * Braille texture: the same plasma field, sampled on a 9px grid, drawn as braille dots
 * that light up on the bright crests and pulse. A fixed fifth of the cells can light up
 * (density 20), glyphs are pre-rendered sprites, and it redraws at ~10 fps: it is
 * texture, not motion, and costs well under a millisecond a frame.
 */
function brailleLayer(source: HTMLCanvasElement) {
  const layer = document.createElement("canvas");
  layer.className = "plasma-dots";
  layer.setAttribute("aria-hidden", "true");
  source.after(layer);
  const ctx = layer.getContext("2d");
  const CELL = 9;
  const glyphs = ["⠁", "⠃", "⠇", "⡇", "⡏", "⡟", "⡿", "⣿"];
  let sprites: HTMLCanvasElement | null = null;
  let cells: Float32Array = new Float32Array(0);
  let size = "";
  let last = -1;

  function build(w: number, h: number) {
    // Cream glyphs drawn once into a strip; each frame only copies them.
    sprites = document.createElement("canvas");
    sprites.width = CELL * glyphs.length;
    sprites.height = CELL + 4;
    const sctx = sprites.getContext("2d")!;
    sctx.font = `${CELL + 2}px ui-monospace, Menlo, Consolas, monospace`;
    sctx.textAlign = "center";
    sctx.textBaseline = "middle";
    sctx.fillStyle = "#ffe8c2";
    glyphs.forEach((glyph, index) => sctx.fillText(glyph, index * CELL + CELL / 2, (CELL + 4) / 2));
    // The cells that may light up, with their positions in field space.
    const list: number[] = [];
    const min = Math.min(w, h);
    for (let y = CELL / 2; y < h; y += CELL) {
      for (let x = CELL / 2; x < w; x += CELL) {
        const r = Math.sin(Math.floor(x / CELL) * 12.9898 + Math.floor(y / CELL) * 78.233) * 43758.5453;
        if (r - Math.floor(r) > 0.2) continue;
        list.push(x, y, ((x - w / 2) / min) * SCALE, ((h / 2 - y) / min) * SCALE);
      }
    }
    cells = new Float32Array(list);
  }

  return {
    draw(t: number) {
      if (!ctx || t - last < 0.1) return;
      last = t;
      const w = layer.clientWidth, h = layer.clientHeight;
      if (!w || !h) return;
      if (size !== `${w}x${h}`) {
        size = `${w}x${h}`;
        layer.width = w;
        layer.height = h;
        build(w, h);
      }
      ctx.clearRect(0, 0, w, h);
      const k = 2 + INTENSITY * 6;
      const pulse = 0.75 + 0.25 * Math.sin(t * 2.4);
      const driftX = DRIFT * Math.sin(t * 0.31), driftY = DRIFT * Math.cos(t * 0.23);
      for (let i = 0; i < cells.length; i += 4) {
        const px = cells[i + 2] + driftX, py = cells[i + 3] + driftY;
        const v = Math.sin(px * k + t) + Math.sin(py * k * 0.8 - t * 0.7)
          + Math.sin((px + py) * k * 0.6 + t * 0.5) + Math.sin(Math.hypot(px, py) * k * 1.2 - t);
        const lit = (0.5 + 0.5 * Math.sin(v + SEED) - 0.82) / 0.18;
        if (lit <= 0) continue;
        const index = Math.min(7, Math.floor(lit * 8 * pulse));
        ctx.globalAlpha = (0.25 + lit * 0.6) * pulse;
        ctx.drawImage(sprites!, index * CELL, 0, CELL, CELL + 4, cells[i] - CELL / 2, cells[i + 1] - (CELL + 4) / 2, CELL, CELL + 4);
      }
      ctx.globalAlpha = 1;
    },
    remove() { layer.remove(); }
  };
}
