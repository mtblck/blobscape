import { CELL_H, CELL_W, RAMP_INK, glyphAtlas } from '../../splat-core/glyphs.ts'
import { SPOT_FIT } from '../../splat-core/halftone.ts'

/**
 * Screens: styles that are a pass over the finished picture, drawn at the screen's own size (private; pages reach
 * them as `PixelLook.screen`). The art is finished as ever (light, lines, water, glass, halo, grade, levels) into a
 * target the size of the art, and one more pass draws the canvas, which for these is as many device pixels across as
 * the art's pixels cover, so a dot, a letter or a tile can be finer than an art pixel. Each pixel of that pass reads
 * the art, the depths and the ids. Sizes a look gives are in CSS pixels. A screen's grid is laid on the canvas, so the
 * picture slides under it as the view moves.
 *
 * Every screen shares one set of uniforms (`uA`, `uB`, two colors, a mode), filled by `screenUniforms`, and is
 * compiled the first time it is asked for, so a phone pays only for the one on show.
 */
type Rgb1 = readonly [number, number, number]

/** A printed picture: dots of ink on paper, a screen an ink, each at its own angle. */
export interface HalftoneScreen {
  kind: 'halftone'
  /** A dot's cell, in CSS pixels. */
  dot: number
  /** Four process inks, or one ink alone. */
  inks: 'cmyk' | 'mono'
  /** The one ink's color, and the paper's, sRGB 0 to 1. */
  ink: Rgb1
  paper: Rgb1
  /** How far each plate is off true, in CSS pixels. */
  shift: number
}

/** The picture as characters in rows: letters by how much ink each lays down, braille dots, or quarter blocks. */
export interface TextScreen {
  kind: 'text'
  set: 'ascii' | 'braille' | 'blocks'
  /** A font pixel, in CSS pixels (a character is 6 by 8 of them). */
  size: number
  /** How much of each thing's own color its characters take, 0 (all in `ink`) to 1. */
  color: number
  ink: Rgb1
  ground: Rgb1
}

/** The picture as small tiles set in grout. */
export interface MosaicScreen {
  kind: 'mosaic'
  /** A tile's side and the grout's width, in CSS pixels. */
  tile: number
  grout: number
  groutColor: Rgb1
  /** How much tiles differ from one another, and how deep their bevel is, 0 to 1. */
  vary: number
  bevel: number
  /** Rows set off by half a tile, as bricks are laid. */
  brick: boolean
}

/** The picture on a picture tube: curved glass, scanlines, color smeared along each line, noise and a rolling band. */
export interface CrtScreen {
  kind: 'crt'
  curve: number
  scan: number
  bleed: number
  noise: number
  /** How much rows wander sideways, 0 to 1; 0 holds still. */
  wobble: number
}

/** The picture as a heat camera shows it: what is brightly lit or glows is hot. */
export interface ThermalScreen {
  kind: 'thermal'
  ramp: 'iron' | 'rainbow' | 'white'
  /** How far heat spreads round a thing, in CSS pixels. */
  spread: number
  noise: number
}

/** The picture as a drawing on blueprint paper: lines where things end and meet, over a ruled grid. */
export interface BlueprintScreen {
  kind: 'blueprint'
  paper: Rgb1
  ink: Rgb1
  /** The grid's squares, in CSS pixels (every fifth line is heavier); 0 for none. */
  grid: number
  /** How much of each thing's own light and dark is washed in under the lines, 0 to 1. */
  fill: number
}

/** A style that is a pass over the finished picture at the screen's own size. */
export type ScreenLook = HalftoneScreen | TextScreen | MosaicScreen | CrtScreen | ThermalScreen | BlueprintScreen

/** The kinds of screen there are. */
export const SCREENS = ['halftone', 'text', 'mosaic', 'crt', 'thermal', 'blueprint'] as const

/** What a screen's shader is handed: two sets of four numbers, two colors and a whole number. */
export interface ScreenUniforms { a: number[]; b: number[]; c0: Rgb1; c1: Rgb1; mode: number }

const ZERO: Rgb1 = [0, 0, 0]

/** A look's settings as its shader's uniforms. */
export function screenUniforms(s: ScreenLook): ScreenUniforms {
  switch (s.kind) {
    case 'halftone': return { a: [s.dot, s.shift, 0, 0], b: [0, 0, 0, 0], c0: s.paper, c1: s.ink, mode: s.inks === 'mono' ? 1 : 0 }
    case 'text': return { a: [s.size, s.color, 0, 0], b: [0, 0, 0, 0], c0: s.ground, c1: s.ink, mode: s.set === 'ascii' ? 0 : s.set === 'braille' ? 1 : 2 }
    case 'mosaic': return { a: [s.tile, s.grout, s.vary, s.bevel], b: [0, 0, 0, 0], c0: s.groutColor, c1: ZERO, mode: s.brick ? 1 : 0 }
    case 'crt': return { a: [s.curve, s.scan, s.bleed, s.noise], b: [s.wobble, 0, 0, 0], c0: ZERO, c1: ZERO, mode: 0 }
    case 'thermal': return { a: [s.spread, s.noise, 0, 0], b: [0, 0, 0, 0], c0: ZERO, c1: ZERO, mode: s.ramp === 'iron' ? 0 : s.ramp === 'rainbow' ? 1 : 2 }
    case 'blueprint': return { a: [s.grid, s.fill, 0, 0], b: [0, 0, 0, 0], c0: s.paper, c1: s.ink, mode: 0 }
  }
}

/** The font a text screen reads, as one strip of bytes. */
export const screenFont = glyphAtlas

/** The level the halftone's spot function is cut at for a dot of an area: `spotLevel` in splat-core/halftone.ts, here for the test that holds the two in step. */
export function spotCut(area: number): number {
  const b = 1 - 2 * Math.min(1, Math.max(0, area))
  return SPOT_FIT[0] * b + SPOT_FIT[1] * b ** 3 + SPOT_FIT[2] * b ** 5 + SPOT_FIT[3] * b ** 7
}

const f = (n: number) => (Number.isInteger(n) ? `${n}.` : `${n}`)

const HEAD = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uArt, uDepthMap, uIds, uFont;
// the canvas in device pixels, the device pixels an art pixel covers, the device pixels a CSS pixel covers, the time
uniform vec2 uSize;
uniform float uScale, uRatio, uTime;
uniform vec4 uA, uB;
uniform vec3 uC0, uC1;
uniform int uMode;
out vec4 color;
ivec2 artCell(vec2 d) { return clamp(ivec2(floor(d / uScale)), ivec2(0), textureSize(uArt, 0) - 1); }
// the finished art at a place on the canvas (device pixels from the bottom left); its fourth number is how much it glows
vec4 artAt(vec2 d) { return texelFetch(uArt, artCell(d), 0); }
vec3 artSmooth(vec2 d) { return texture(uArt, d / uSize).rgb; }
bool sceneAt(vec2 d) { return texelFetch(uDepthMap, artCell(d), 0).r < 1.; }
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
float hash(vec2 p) { uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; return float(n >> 8) / 16777216.; }
`

const HALFTONE = `${HEAD}
const float PI = 3.14159265;
float cut(float area) {
  float b = 1. - 2. * clamp(area, 0., 1.), b2 = b * b;
  return b * (${f(SPOT_FIT[0])} + b2 * (${f(SPOT_FIT[1])} + b2 * (${f(SPOT_FIT[2])} + b2 * ${f(SPOT_FIT[3])})));
}
// how much of an ink a color asks for: cyan, magenta, yellow with the gray they share handed to black
vec4 inksOf(vec3 c) {
  vec3 cmy = 1. - c;
  float k = min(cmy.x, min(cmy.y, cmy.z)) * 0.85;
  return vec4((cmy - k) / max(1. - k, 1e-3), k);
}
// an ink's dot at this pixel: its screen turned by \`angle\`, its plate \`off\` true, the ink its cell's middle asks for
float dotOf(vec2 d, float angle, vec2 off, int ink) {
  float cell = max(2., uA.x * uRatio), s = sin(angle), c = cos(angle);
  vec2 o = d - uSize * 0.5 - off, q = vec2(c * o.x + s * o.y, -s * o.x + c * o.y) / cell;
  vec2 m = (floor(q) + 0.5) * cell, mid = vec2(c * m.x - s * m.y, s * m.x + c * m.y) + uSize * 0.5 + off;
  vec3 at = artAt(mid).rgb;
  float want = uMode == 1 ? 1. - lum(at) : inksOf(at)[ink];
  vec2 uv = fract(q) - 0.5;
  float spot = (cos(2. * PI * uv.x) + cos(2. * PI * uv.y)) * 0.5, soft = 2.2 / cell;
  return smoothstep(-soft, soft, spot - cut(want));
}
void main() {
  vec2 d = gl_FragCoord.xy;
  float shift = uA.y * uRatio;
  vec3 c = uC0;
  if (uMode == 1) c *= mix(vec3(1.), uC1, dotOf(d, 0.7854, vec2(0.), 3));
  else {
    c *= mix(vec3(1.), vec3(0., 0.68, 0.94), dotOf(d, 0.2618, shift * vec2(0.92, 0.39), 0));
    c *= mix(vec3(1.), vec3(0.93, 0., 0.55), dotOf(d, 1.309, shift * vec2(-0.86, 0.52), 1));
    c *= mix(vec3(1.), vec3(1., 0.93, 0.), dotOf(d, 0., shift * vec2(-0.4, -0.92), 2));
    c *= mix(vec3(1.), vec3(0.1, 0.1, 0.12), dotOf(d, 0.7854, vec2(0.), 3));
  }
  // the paper takes ink a little unevenly
  c *= 0.97 + 0.03 * hash(d / max(1., uRatio));
  color = vec4(c, 1.);
}`

const TEXT = `${HEAD}
const float RAMP[${RAMP_INK.length}] = float[${RAMP_INK.length}](${RAMP_INK.map(f).join(', ')});
const float DOT[8] = float[8](0.0625, 0.5625, 0.8125, 0.3125, 0.4375, 0.9375, 0.6875, 0.1875);
// rooms are dim: a tone is opened up so the whole ramp of characters is used
float toned(float l) { return clamp((l - 0.04) * 2.1, 0., 1.); }
// a part of a cell's tone and color: the art at the middle of the box from \`lo\` to \`hi\`, nothing where the scene is not
vec4 part(vec2 lo, vec2 hi) {
  vec2 m = (lo + hi) * 0.5, q = (hi - lo) * 0.25;
  vec3 sum = vec3(0.); float n = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 at = m + q * vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.);
    if (sceneAt(at)) { sum += artAt(at).rgb; n += 1.; }
  }
  return n > 0. ? vec4(sum / n, n / 4.) : vec4(0.);
}
void main() {
  float px = max(1., floor(uA.x * uRatio + 0.5));
  vec2 size = vec2(${CELL_W}., ${CELL_H}.) * px;
  // rows of text count down from the top
  vec2 d = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y), cell = floor(d / size), lo = cell * size;
  ivec2 in_ = ivec2(floor((d - lo) / px));
  // back to the canvas's own way up to read the art
  #define FLIP(v) vec2((v).x, uSize.y - (v).y)
  vec4 whole = part(FLIP(lo), FLIP(lo + size));
  bool dark = lum(uC0) < lum(uC1);
  float tone = toned(lum(whole.rgb)) * whole.a;
  if (!dark) tone = whole.a > 0. ? (1. - toned(lum(whole.rgb))) * whole.a : 0.;
  bool on = false;
  if (uMode == 0) {
    int best = 0; float off = 9.;
    for (int i = 0; i < ${RAMP_INK.length}; i++) { float o = abs(RAMP[i] - tone); if (o < off) { off = o; best = i; } }
    on = texelFetch(uFont, ivec2(best * ${CELL_W} + in_.x, in_.y), 0).r > 0.5;
  } else if (uMode == 1) {
    // braille: eight dots, two across and four down, each on where its own eighth of the cell is light enough
    int c = in_.x / 3, r = in_.y / 2;
    vec2 e = size * vec2(0.5, 0.25), el = lo + vec2(float(c), float(r)) * e;
    vec4 t = part(FLIP(el), FLIP(el + e));
    float tt = dark ? toned(lum(t.rgb)) * t.a : (t.a > 0. ? (1. - toned(lum(t.rgb))) * t.a : 0.);
    on = tt >= DOT[r < 3 ? r + 3 * c : 6 + c] && in_.x % 3 != 2 && in_.y % 2 == 0;
  } else {
    // blocks: the quarters lighter than the middle of the cell's tones, or one even pattern where they are all alike
    float q[4]; float least = 9., most = -9.;
    for (int i = 0; i < 4; i++) {
      vec2 e = size * 0.5, el = lo + vec2(float(i % 2), float(i / 2)) * e;
      vec4 t = part(FLIP(el), FLIP(el + e));
      q[i] = dark ? toned(lum(t.rgb)) * t.a : (t.a > 0. ? (1. - toned(lum(t.rgb))) * t.a : 0.);
      least = min(least, q[i]); most = max(most, q[i]);
    }
    int mine = (in_.x >= ${CELL_W / 2} ? 1 : 0) + (in_.y >= ${CELL_H / 2} ? 2 : 0);
    if (most - least > 0.25) on = q[mine] > (most + least) * 0.5;
    else on = tone > 0.85 || (tone > 0.6 ? (in_.x + in_.y) % 2 == 0 || in_.x % 2 == 0 : tone > 0.35 ? (in_.x + in_.y) % 2 == 0 : tone > 0.12 && in_.x % 2 == 0 && (in_.y + in_.x / 2) % 2 == 0);
  }
  // a thing's own color, lifted to full strength (never more than four times)
  vec3 own = whole.rgb / max(max(whole.r, max(whole.g, whole.b)), 0.25);
  vec3 ink = mix(uC1, dark ? own : own * 0.6, uA.y);
  color = vec4(on ? ink : uC0, 1.);
}`

const MOSAIC = `${HEAD}
void main() {
  vec2 d = gl_FragCoord.xy;
  float side = max(3., floor(uA.x * uRatio + 0.5));
  float row = floor(d.y / side);
  float x = d.x + (uMode == 1 && mod(row, 2.) > 0.5 ? side * 0.5 : 0.);
  vec2 cell = vec2(floor(x / side), row), in_ = vec2(x, d.y) - cell * side;
  vec2 mid = (cell + 0.5) * side - vec2(x - d.x, 0.);
  vec3 c = artAt(mid).rgb;
  // each tile a little lighter or darker and warmer or cooler than the next
  float h = hash(cell), h2 = hash(cell + 91.7);
  c *= 1. + (h - 0.5) * 0.5 * uA.z;
  c += vec3(h2 - 0.5, 0., 0.5 - h2) * 0.12 * uA.z;
  // a bevel: the two edges toward the light a little lighter, the two away darker
  float edge = side * 0.22;
  float lit = smoothstep(edge, 0., in_.x) + smoothstep(edge, 0., side - in_.y), shade = smoothstep(edge, 0., side - in_.x) + smoothstep(edge, 0., in_.y);
  c *= 1. + (lit - shade) * 0.22 * uA.w;
  // the grout, each tile's edge a little uneven
  float g = uA.y * uRatio * (0.8 + 0.4 * h), near = min(min(in_.x, side - in_.x), min(in_.y, side - in_.y));
  color = vec4(clamp(near < g * 0.5 ? uC0 * (0.94 + 0.06 * hash(d)) : c, 0., 1.), 1.);
}`

const CRT = `${HEAD}
vec3 yiq(vec3 c) { return vec3(dot(c, vec3(0.299, 0.587, 0.114)), dot(c, vec3(0.596, -0.274, -0.322)), dot(c, vec3(0.211, -0.523, 0.312))); }
vec3 rgb(vec3 c) { return vec3(c.x + 0.956 * c.y + 0.621 * c.z, c.x - 0.272 * c.y - 0.647 * c.z, c.x - 1.106 * c.y + 1.703 * c.z); }
void main() {
  // the tube's glass bulges: places toward the corners are read from further out
  vec2 u = gl_FragCoord.xy / uSize * 2. - 1.;
  u *= 1. + uA.x * 0.12 * vec2(u.y * u.y, u.x * u.x);
  if (abs(u.x) > 1. || abs(u.y) > 1.) { color = vec4(0.02, 0.02, 0.03, 1.); return; }
  vec2 d = (u * 0.5 + 0.5) * uSize;
  float line = floor(d.y / uScale), frame = floor(uTime * 30.);
  // rows wander sideways, and a band of bad tracking rolls up the picture
  float band = smoothstep(0.06, 0., abs(fract(d.y / uSize.y - uTime * 0.17) - 0.5));
  d.x += (hash(vec2(line, frame)) - 0.5) * uB.x * uScale * (1.5 + 5. * band);
  // color is carried at less detail than light and dark, and smears along the line
  vec3 here = yiq(artSmooth(d)), smear = vec3(0.);
  for (int i = 1; i <= 5; i++) smear += yiq(artSmooth(d - vec2(float(i) * 1.5 * uRatio, 0.)));
  here.yz = mix(here.yz, smear.yz / 5., clamp(uA.z, 0., 1.));
  here.x = mix(here.x, smear.x / 5., 0.25 * uA.z);
  vec3 c = rgb(here);
  // a line of the tube an art pixel: bright along its middle
  c *= 1. + (0.35 + 0.9 * sin(3.14159 * fract(d.y / uScale)) - 1.) * uA.y;
  c += (hash(gl_FragCoord.xy + frame * 17.) - 0.5) * 0.16 * uA.w + band * 0.05 * uB.x;
  // darker toward the corners
  c *= 1. - 0.25 * dot(u, u) * uA.x;
  color = vec4(clamp(c, 0., 1.), 1.);
}`

const THERMAL = `${HEAD}
// how hot a place is: what is brightly lit is warm, what gives its own light is hot, the sky is cold
float heatAt(vec2 d) {
  if (!sceneAt(d)) return 0.05;
  vec4 a = artAt(d);
  return clamp(pow(lum(a.rgb), 0.8) * 1.15 + a.a * 0.7, 0., 1.);
}
vec3 ramp(float h) {
  if (uMode == 2) return vec3(h);
  if (uMode == 1) return clamp(vec3(1.5 - abs(4. * h - 3.), 1.5 - abs(4. * h - 2.), 1.5 - abs(4. * h - 1.)), 0., 1.);
  vec3 a = vec3(0.01, 0.0, 0.08), b = vec3(0.36, 0.0, 0.55), c = vec3(0.86, 0.16, 0.2), e = vec3(1., 0.62, 0.05), g = vec3(1., 0.97, 0.75);
  return h < 0.25 ? mix(a, b, h * 4.) : h < 0.5 ? mix(b, c, h * 4. - 1.) : h < 0.75 ? mix(c, e, h * 4. - 2.) : mix(e, g, h * 4. - 3.);
}
void main() {
  vec2 d = gl_FragCoord.xy;
  float r = uA.x * uRatio, h = heatAt(d), round_ = 0.;
  // heat spreads: the warmth of what stands round a place reaches it
  for (int i = 0; i < 8; i++) { float t = float(i) * 0.7854; round_ += heatAt(d + r * vec2(cos(t), sin(t))) + heatAt(d + r * 0.5 * vec2(cos(t + 0.39), sin(t + 0.39))); }
  h = max(h, mix(h, round_ / 16., 0.6));
  h += (hash(floor(d / uScale) + floor(uTime * 15.) * 13.) - 0.5) * 0.06 * uA.y;
  color = vec4(ramp(clamp(h, 0., 1.)), 1.);
}`

const BLUEPRINT = `${HEAD}
int partAt(ivec2 p) { vec2 i = texelFetch(uIds, p, 0).rg; return int(i.r * 255. + 0.5) + int(i.g * 255. + 0.5) * 256; }
float depthAt(ivec2 p) { return texelFetch(uDepthMap, p, 0).r; }
// whether a line runs between two art pixels: one is scene and the other not, they are parts apart, or one is clearly nearer
float between(ivec2 a, ivec2 b) {
  float da = depthAt(a), db = depthAt(b);
  if ((da < 1.) != (db < 1.)) return 1.;
  if (da >= 1.) return 0.;
  if (abs(da - db) > 0.004) return 1.;
  return partAt(a) != partAt(b) ? 0.6 : 0.;
}
float gridLine(float v, float every) { float m = mod(v, every); return m < max(1., floor(uRatio + 0.5)) ? 1. : 0.; }
void main() {
  vec2 d = gl_FragCoord.xy;
  ivec2 p = artCell(d), top = textureSize(uArt, 0) - 1;
  vec3 c = uC0;
  // a wash of each thing's own light and dark under the lines
  if (depthAt(p) < 1.) c = mix(c, uC1, uA.y * 0.35 * lum(texelFetch(uArt, p, 0).rgb));
  if (uA.x > 0.) {
    float e = max(4., floor(uA.x * uRatio + 0.5));
    float minor = max(gridLine(d.x, e), gridLine(d.y, e)), major = max(gridLine(d.x, e * 5.), gridLine(d.y, e * 5.));
    c = mix(c, uC1, max(minor * 0.16, major * 0.32));
  }
  float l = 0.;
  if (depthAt(p) < 1.) {
    // a step is looked for to the right and up, so a line is one art pixel wide; where the scene ends, on every side
    l = max(between(p, min(p + ivec2(1, 0), top)), between(p, min(p + ivec2(0, 1), top)));
    if (depthAt(max(p - ivec2(1, 0), ivec2(0))) >= 1. || depthAt(max(p - ivec2(0, 1), ivec2(0))) >= 1.) l = 1.;
  }
  c = mix(c, uC1, l);
  color = vec4(c, 1.);
}`

/** Each screen's fragment shader. */
export const SCREEN_FRAG: Record<ScreenLook['kind'], string> = { halftone: HALFTONE, text: TEXT, mosaic: MOSAIC, crt: CRT, thermal: THERMAL, blueprint: BLUEPRINT }
