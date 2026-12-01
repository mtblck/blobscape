import { MAX_IDS, SURFEL_FLOATS, type DistanceField } from './surfelData.ts'
import type { Basis, Vec3 } from './camera.ts'

/**
 * The spike's renderer: a bare WebGL 2 context that draws surfels (surfelData.ts) as hard-edged discs with a depth
 * test into buffers the size of the art (each pixel's paint and glow, the way it faces, its depth), then works the
 * light out once a pixel. No sorting and no blending: the nearest surfel under a pixel's middle is that pixel, whole.
 * It is a throwaway for judging the look; the real one is to be the engine's.
 *
 * A surfel smaller than a pixel is drawn as exactly one pixel (a square a pixel across lands on one pixel's middle),
 * and one seen nearly edge on as a line a pixel wide, so nothing fine is lost between pixel middles.
 *
 * Light (`Lighting`; left out, the surfels' own colors are the picture, as step 1 drew a cut with its light baked in):
 * each pixel is put back in the world from its depth and takes the sky's light, the sun where the sun's own depth map
 * (the same surfels drawn from the sun, about the world's origin so it never swims) says it reaches, and each lamp by
 * distance and facing, less what the scene's distance field (surfelData.ts) finds standing between. Corners are
 * darkened from the depths round each pixel, and a fourth buffer holds each pixel's part, material and flags, which
 * the lines between things are drawn from. A surface seen must face the eye, so a normal is turned to: the cutter's sign is not relied on.
 */
export interface Finish {
  /** Steps a channel is rounded to (2 to 256); under 2, colors are left as they are. */
  levels: number
  /** How much of a step the ordered dither moves a color, 0 to 1. */
  dither: number
  /** How far a disc reaches, in its standard deviations. */
  reach: number
  /** The backdrop, top and bottom, sRGB 0 to 1. */
  sky: [Vec3, Vec3]
  /** Lines where one thing ends in front of another or of the backdrop: how dark, 0 (none) to 1. */
  lines?: number
  /** How strong the halo round what glows is, 0 (none) and up. */
  halo?: number
  /** How much of the palette's grade (`setGrade`) is laid on, 0 to 1. */
  grade?: number
}

/** A lamp: where, its color times its strength (linear), and its reach (the engine's `PointLight`). */
export interface Lamp { position: readonly number[]; color: readonly number[]; range: number }

export interface Lighting {
  /** The way to the sun (any length). */
  sun: Vec3
  /** The sun's color times its strength, linear. */
  sunColor: Vec3
  /** The light from all round, linear. */
  ambient: Vec3
  /** How hard the sun's shadows are: 1 keeps all of the sun out of them. */
  shadow: number
  lamps: Lamp[]
  /** How many times its own color a glowing thing is drawn. */
  glow: number
  /** How much of a lamp's light what stands in its way takes, 0 to 1 (it needs the scene's distance field). */
  lampShadow: number
  /** How dark corners and creases go, 0 to 1. */
  corners: number
  /** Steps the light's strength is moved onto (2 and up); under 2 it is smooth. */
  steps: number
  /** How much of a step the ordered pattern mixes between two steps, 0 to 1. */
  stepDither: number
  /** How far shade leans cool and full light warm, 0 to 1. */
  shift: number
}

export const MAX_LAMPS = 16
const SHADOW_SIZE = 2048

const BAYER = `
uniform ivec2 uCell;
const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
// the ordered pattern, laid on the world's grid of pixels (\`cell\` is the picture's corner on it), not the screen's, so
// it rides with the scene as the view slides
float bayerAt(ivec2 cell) {
  ivec2 p = (ivec2(gl_FragCoord.xy) + cell) & 3;
  return (BAYER[p.y * 4 + p.x] + 0.5) / 16. - 0.5;
}`

const FINISH = `
uniform float uLevels, uDither;
vec3 finish(vec3 c, ivec2 cell) {
  if (uLevels < 2.) return c;
  return clamp(floor(c * (uLevels - 1.) + bayerAt(cell) * uDither + 0.5) / (uLevels - 1.), 0., 1.);
}`

const VERT = `#version 300 es
precision highp float;
precision highp sampler2D;
layout(location = 0) in vec2 corner;
uniform sampler2D uSurfels, uBones;
uniform int uPerRow;
uniform vec3 uRight, uUp, uFwd, uOrigin;
uniform float uInvUnit, uDepth, uReach;
uniform vec2 uHalf;
out vec2 vQ;
out vec4 vColor;
out vec3 vNormal;
flat out float vWhole;
flat out vec4 vIds;
mat4 bone(int j) { return mat4(texelFetch(uBones, ivec2(0, j), 0), texelFetch(uBones, ivec2(1, j), 0), texelFetch(uBones, ivec2(2, j), 0), texelFetch(uBones, ivec2(3, j), 0)); }
void main() {
  // a surfel is four texels of the table (surfelData.ts)
  ivec2 at = ivec2((gl_InstanceID % uPerRow) * 4, gl_InstanceID / uPerRow);
  vec4 a = texelFetch(uSurfels, at, 0), b = texelFetch(uSurfels, at + ivec2(1, 0), 0), c4 = texelFetch(uSurfels, at + ivec2(2, 0), 0), d = texelFetch(uSurfels, at + ivec2(3, 0), 0);
  // whole numbers, exact in a float: nothing is added before the cast, since half added to a number this size rounds to its even neighbor
  int bones = int(a.w), paint = int(b.w), ids = int(c4.w), kind = int(d.x);
  float share = float(bones >> 16) / 255.;
  mat4 B = bone(bones & 255);
  if (share < 0.999) B = B * share + bone((bones >> 8) & 255) * (1. - share);
  // a bone sized to nothing (a wall cut away, a spark not out) draws nothing
  if (dot(B[0].xyz, B[0].xyz) < 1e-8) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 c = (B * vec4(a.xyz, 1.)).xyz - uOrigin;
  vec3 u0 = mat3(B) * b.xyz, v0 = mat3(B) * c4.xyz;
  vec3 u = u0 * uReach, v = v0 * uReach;
  vec2 sc = vec2(dot(c, uRight), dot(c, uUp)) * uInvUnit;
  vec2 su = vec2(dot(u, uRight), dot(u, uUp)) * uInvUnit, sv = vec2(dot(v, uRight), dot(v, uUp)) * uInvUnit;
  float zu = dot(u, uFwd), zv = dot(v, uFwd);
  float lu = length(su), lv = length(sv);
  if (lv > lu) { vec2 t = su; su = sv; sv = t; float z = zu; zu = zv; zv = z; lu = lv; }
  float whole = 0.;
  if (lu < 0.5) {
    // smaller than a pixel: one pixel
    su = vec2(0.5, 0.); sv = vec2(0., 0.5); zu = 0.; zv = 0.; whole = 1.;
  } else {
    // seen nearly edge on: a line a pixel wide
    vec2 n = vec2(-su.y, su.x) / lu;
    if (abs(dot(sv, n)) < 0.5) { sv = n * 0.5; zv = 0.; whole = 1.; }
  }
  // it faces along the cross of its axes, and what is seen faces the eye
  vec3 n = normalize(cross(u0, v0));
  vNormal = dot(n, uFwd) > 0. ? -n : n;
  vQ = corner;
  vColor = vec4(float(paint & 255), float((paint >> 8) & 255), float(paint >> 16), d.y * 255.) / 255.;
  int part = ids % ${MAX_IDS}, material = ids / ${MAX_IDS};
  // part in two bytes, the material's low byte, and the flags over a 1 that says something is here
  vIds = vec4(float(part & 255), float(part >> 8), float(material & 255), float(((kind >> 4) << 1) | 1)) / 255.;
  vWhole = whole;
  gl_Position = vec4((sc + su * corner.x + sv * corner.y) / uHalf, (dot(c, uFwd) + zu * corner.x + zv * corner.y) * uDepth, 1.);
}`

const FRAG = `#version 300 es
precision highp float;
in vec2 vQ;
in vec4 vColor;
in vec3 vNormal;
flat in float vWhole;
flat in vec4 vIds;
layout(location = 0) out vec4 oPaint;
layout(location = 1) out vec4 oFacing;
layout(location = 2) out vec4 oIds;
void main() {
  if (vWhole < 0.5 && dot(vQ, vQ) > 1.) discard;
  oPaint = vColor;
  oFacing = vec4(normalize(vNormal) * 0.5 + 0.5, 1.);
  oIds = vIds;
}`

const FULL_VERT = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`

const LIGHT_FRAG = `#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler3D;
uniform sampler2D uPaint, uFacing, uDepthMap, uShadow, uIds;
uniform sampler3D uField;
uniform vec3 uFieldMin, uFieldSpan;
uniform float uFieldReach, uFieldCell, uLampShadow, uCorners, uLines;
uniform vec3 uRight, uUp, uFwd, uOrigin;
uniform float uUnit, uDepth;
uniform vec2 uHalf;
uniform vec3 uSunRight, uSunUp, uSunFwd, uSunWay, uSunColor, uAmbient;
uniform float uSunUnit, uSunDepth, uSunHalf, uShade, uLive, uGlow;
uniform int uLamps;
uniform vec4 uLampAt[${MAX_LAMPS}];
uniform vec3 uLampColor[${MAX_LAMPS}];
uniform vec3 uTop, uBottom;
uniform float uSteps, uStepDither, uShift;
out vec4 color;
${BAYER}
vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 toDisplay(vec3 c) { return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
// strong light rolls off toward full instead of stopping dead at it, by the brightest channel, so a thing lit hard
// keeps its hue and its shading (a fire a few steps from a wall is several times what the wall can show)
vec3 rolledOff(vec3 c) {
  const float KNEE = 0.6;
  float top = max(c.r, max(c.g, c.b));
  if (top <= KNEE) return c;
  return c * ((KNEE + (1. - KNEE) * (1. - exp(-(top - KNEE) / (1. - KNEE)))) / top);
}
// how much of the sun reaches a point: nine looks at the sun's depth map, from a little off the surface
float sunReaches(vec3 w, vec3 n) {
  vec3 q = w + n * (uSunUnit * 2. + uUnit);
  vec2 s = vec2(dot(q, uSunRight), dot(q, uSunUp)) / uSunUnit + uSunHalf;
  float z = dot(q, uSunFwd) * uSunDepth * 0.5 + 0.5 - 0.0006;
  ivec2 at = ivec2(floor(s));
  float sum = 0.;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 p = clamp(at + ivec2(x, y), ivec2(0), ivec2(int(uSunHalf) * 2 - 1));
    sum += texelFetch(uShadow, p, 0).r < z ? 0. : 1.;
  }
  return sum / 9.;
}
// how far the nearest still shape is from a point, no further than the field's reach
float nearest(vec3 q) {
  vec3 t = (q - uFieldMin) / uFieldSpan;
  if (any(lessThan(t, vec3(0.))) || any(greaterThan(t, vec3(1.)))) return uFieldReach;
  return texture(uField, t).r * uFieldReach;
}
// how much of a lamp reaches a point: a march through the distance field toward it, softer the nearer it passes things
float lampReaches(vec3 w, vec3 n, vec3 lamp) {
  vec3 from = w + n * uFieldCell * 1.5;
  vec3 to = lamp - from;
  float far = length(to);
  vec3 way = to / max(far, 1e-5);
  // a lamp's own housing does not put it out
  float end = far - uFieldCell * 2.5, t = uFieldCell, open = 1.;
  for (int i = 0; i < 28; i++) {
    if (t >= end) break;
    float d = nearest(from + way * t);
    if (d < uFieldCell * 0.3) return 0.;
    open = min(open, 5. * d / t);
    t += max(d, uFieldCell * 0.6);
  }
  return clamp(open, 0., 1.);
}
vec3 placeOf(ivec2 p, float depth) {
  vec2 s = vec2(p) + 0.5 - uHalf;
  return uOrigin + (uRight * s.x + uUp * s.y) * uUnit + uFwd * ((depth * 2. - 1.) / uDepth);
}
// how shut in a pixel is by what is drawn round it: eight looks at fixed places, so it holds still
const ivec2 ROUND[8] = ivec2[8](ivec2(2, 0), ivec2(-2, 1), ivec2(1, 2), ivec2(-1, -2), ivec2(4, 3), ivec2(-3, 4), ivec2(-4, -3), ivec2(3, -4));
float shutIn(ivec2 p, vec3 w, vec3 n) {
  ivec2 most = ivec2(uHalf * 2.) - 1;
  float sum = 0.;
  for (int i = 0; i < 8; i++) {
    ivec2 q = clamp(p + ROUND[i], ivec2(0), most);
    float z = texelFetch(uDepthMap, q, 0).r;
    if (z >= 1.) continue;
    vec3 v = placeOf(q, z) - w;
    float l = length(v);
    // only what is close counts, and only as far as it stands over this pixel's own surface
    sum += max(dot(n, v) / max(l, 1e-5) - 0.2, 0.) * smoothstep(uUnit * 14., uUnit * 5., l);
  }
  return sum / 8.;
}
// a line where this pixel's thing ends in front of another, or of the backdrop
float edge(ivec2 p, float depth) {
  ivec2 most = ivec2(uHalf * 2.) - 1;
  vec4 me = texelFetch(uIds, p, 0);
  for (int i = 0; i < 4; i++) {
    ivec2 q = clamp(p + ivec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0), ivec2(0), most);
    float z = texelFetch(uDepthMap, q, 0).r;
    if (z >= 1.) return 1.;
    vec4 other = texelFetch(uIds, q, 0);
    if ((other.r != me.r || other.g != me.g) && z > depth + 4. * uUnit * uDepth) return 1.;
  }
  return 0.;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float depth = texelFetch(uDepthMap, p, 0).r;
  if (depth >= 1.) { color = vec4(mix(uBottom, uTop, clamp(gl_FragCoord.y / (uHalf.y * 2.), 0., 1.)), 0.); return; }
  vec4 paint = texelFetch(uPaint, p, 0);
  float line = uLines > 0. ? 1. - uLines * edge(p, depth) : 1.;
  if (uLive < 0.5) { color = vec4(paint.rgb * line, paint.a); return; }
  vec3 n = normalize(texelFetch(uFacing, p, 0).xyz * 2. - 1.);
  vec3 w = placeOf(p, depth);
  float open = uCorners > 0. ? 1. - uCorners * min(1., shutIn(p, w, n) * 2.2) : 1.;
  // the sky's light, a little less on what faces down, and less in corners
  vec3 light = uAmbient * (0.75 + 0.25 * n.y) * open;
  float facing = dot(n, uSunWay);
  if (facing > 0.) light += uSunColor * facing * mix(1., sunReaches(w, n), uShade);
  for (int i = 0; i < uLamps; i++) {
    vec3 to = uLampAt[i].xyz - w;
    float d2 = dot(to, to), r2 = uLampAt[i].w * uLampAt[i].w;
    float fade = max(1. - d2 / (r2 * 4.), 0.);
    // the engine's falloff; facing wrapped a little, since a lamp is not a point
    float got = (fade * fade / (1. + d2 / r2)) * max(dot(n, to) * inversesqrt(max(d2, 1e-6)) * 0.8 + 0.2, 0.);
    if (got > 0.004 && uLampShadow > 0.) got *= mix(1., lampReaches(w, n, uLampAt[i].xyz), uLampShadow);
    light += uLampColor[i] * got * mix(1., open, 0.5);
  }
  // light in steps: its strength is moved onto one of a few even steps (even to the eye, so by its root), with the
  // pattern between two steps if asked; and shade leans cool while full light leans warm, as a painted ramp does
  float level = dot(light, vec3(0.2126, 0.7152, 0.0722)), seen = sqrt(max(level, 0.));
  if (uSteps >= 2.) {
    float to = max(floor(seen * uSteps / 1.2 + 0.5 + bayerAt(uCell) * uStepDither), 0.6) * 1.2 / uSteps;
    light *= to * to / max(level, 1e-4);
    seen = to;
  }
  light *= mix(vec3(1.), mix(vec3(0.84, 0.92, 1.12), vec3(1.07, 1., 0.9), clamp(seen, 0., 1.)), uShift);
  vec3 base = toLinear(paint.rgb);
  vec3 lit = base * light;
  // what glows gives its own light whatever falls on it
  lit = mix(lit, max(lit, base * uGlow), paint.a);
  color = vec4(toDisplay(rolledOff(lit)) * line, paint.a);
}`

// A blur one way, nine looks: with \`uGlowOnly\` it reads only what glows (the lit picture's color times its glow)
const BLUR_FRAG = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uInv, uWay;
uniform float uGlowOnly;
out vec4 color;
vec3 take(vec2 uv) { vec4 t = texture(uSrc, uv); return uGlowOnly > 0.5 ? t.rgb * t.a : t.rgb; }
void main() {
  vec2 uv = gl_FragCoord.xy * uInv;
  vec3 sum = take(uv) * 0.227;
  sum += (take(uv + uWay * 1.) + take(uv - uWay * 1.)) * 0.194;
  sum += (take(uv + uWay * 2.) + take(uv - uWay * 2.)) * 0.121;
  sum += (take(uv + uWay * 3.) + take(uv - uWay * 3.)) * 0.054;
  sum += (take(uv + uWay * 4.) + take(uv - uWay * 4.)) * 0.016;
  color = vec4(sum, 1.);
}`

// The last pass: the lit picture, the halo of what glows laid over it, the palette's grade, then each channel rounded
const LAST_FRAG = `#version 300 es
precision highp float;
precision highp sampler2D;
precision highp sampler3D;
uniform sampler2D uLit, uDepthMap, uHaloNear, uHaloFar;
uniform sampler3D uGrade;
uniform vec2 uInv;
uniform float uHalo, uGradeBy;
out vec4 color;
${BAYER}
${FINISH}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec3 c = texelFetch(uLit, p, 0).rgb;
  if (uHalo > 0.) {
    vec2 uv = gl_FragCoord.xy * uInv;
    vec3 h = clamp((texture(uHaloNear, uv).rgb * 0.7 + texture(uHaloFar, uv).rgb) * uHalo, 0., 1.);
    // laid over as light is: it only ever brightens
    c = 1. - (1. - c) * (1. - h);
  }
  if (uGradeBy > 0.) c = mix(c, texture(uGrade, c * (31. / 32.) + 0.5 / 32.).rgb, uGradeBy);
  // the backdrop's pattern stays on the screen, the scene's rides with the scene
  color = vec4(finish(c, texelFetch(uDepthMap, p, 0).r >= 1. ? ivec2(0) : uCell), 1.);
}`

function program(gl: WebGL2RenderingContext, vert: string, frag: string): WebGLProgram {
  const p = gl.createProgram()!
  for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`shader: ${gl.getShaderInfoLog(s)}`)
    gl.attachShader(p, s)
  }
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`program: ${gl.getProgramInfoLog(p)}`)
  return p
}

const norm = (v: readonly number[]): Vec3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const cross = (a: readonly number[], b: readonly number[]): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** The sun's own view of the scene: looking down its light, across and up any way at right angles to it. */
export function sunBasis(sun: readonly number[]): Basis {
  const way = norm(sun), fwd: Vec3 = [-way[0], -way[1], -way[2]]
  const right = norm(cross(Math.abs(fwd[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0], fwd))
  return { right, up: cross(fwd, right), fwd }
}

interface Target { fbo: WebGLFramebuffer; tex: WebGLTexture; width: number; height: number }

export class SurfelView {
  private readonly gl: WebGL2RenderingContext
  private readonly surfel: WebGLProgram
  private readonly light: WebGLProgram
  private readonly blur: WebGLProgram
  private readonly last: WebGLProgram
  private readonly grade: WebGLTexture
  /** The lit picture and the halo's blurs at a half and a quarter of the art's size, two each to blur across then up. */
  private lit: Target | undefined
  private halo: Target[] = []
  private readonly vao: WebGLVertexArrayObject
  private readonly table: WebGLTexture
  private readonly field: WebGLTexture
  private perRow = 512
  private hasField: DistanceField | undefined
  private readonly bones: WebGLTexture
  private readonly at = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>()
  private readonly art: { fbo: WebGLFramebuffer; paint: WebGLTexture; facing: WebGLTexture; ids: WebGLTexture; depth: WebGLTexture; width: number; height: number }
  private readonly shadow: { fbo: WebGLFramebuffer; depth: WebGLTexture }
  private count = 0
  private boneCount = 0
  private reach = 1

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: true })
    if (!gl) throw new Error('This browser has no WebGL 2')
    this.gl = gl
    this.surfel = program(gl, VERT, FRAG)
    this.light = program(gl, FULL_VERT, LIGHT_FRAG)
    this.blur = program(gl, FULL_VERT, BLUR_FRAG)
    this.last = program(gl, FULL_VERT, LAST_FRAG)
    this.vao = gl.createVertexArray()!
    gl.bindVertexArray(this.vao)
    const quad = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    this.bones = this.texture()
    this.table = this.texture()
    // the distance field is read between cells, so it is the one texture here that is smoothed
    this.field = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_3D, this.field)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, 1, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([255]))
    this.grade = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_3D, this.grade)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE)
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]))
    this.art = { fbo: gl.createFramebuffer()!, paint: this.texture(), facing: this.texture(), ids: this.texture(), depth: this.texture(), width: 0, height: 0 }
    this.shadow = { fbo: gl.createFramebuffer()!, depth: this.texture() }
    gl.bindTexture(gl.TEXTURE_2D, this.shadow.depth)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadow.depth, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  private texture(): WebGLTexture {
    const gl = this.gl, t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
    return t
  }

  private u(p: WebGLProgram, name: string) {
    let of = this.at.get(p)
    if (!of) this.at.set(p, of = new Map())
    if (!of.has(name)) of.set(name, this.gl.getUniformLocation(p, name))
    return of.get(name)!
  }

  /** A smoothed color target to draw into and read from. */
  private target(width: number, height: number): Target {
    const gl = this.gl, tex = gl.createTexture()!, fbo = gl.createFramebuffer()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return { fbo, tex, width, height }
  }

  private sized(width: number, height: number) {
    const gl = this.gl, a = this.art
    if (a.width === width && a.height === height) return
    for (const t of [this.lit, ...this.halo]) if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo) }
    this.lit = this.target(width, height)
    const half = [Math.ceil(width / 2), Math.ceil(height / 2)], quarter = [Math.ceil(width / 4), Math.ceil(height / 4)]
    this.halo = [this.target(half[0], half[1]), this.target(half[0], half[1]), this.target(quarter[0], quarter[1]), this.target(quarter[0], quarter[1])]
    a.width = width; a.height = height
    for (const t of [a.paint, a.facing, a.ids]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null) }
    gl.bindTexture(gl.TEXTURE_2D, a.depth)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, width, height, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, a.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a.paint, 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, a.facing, 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, gl.TEXTURE_2D, a.ids, 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, a.depth, 0)
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2])
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  /** Takes a cut's surfels (`count` × `SURFEL_FLOATS` floats) and how far they reach from the origin. */
  setSurfels(data: Float32Array, count: number, reach: number) {
    const gl = this.gl
    // four texels a surfel, as many surfels a row as the widest texture here allows (up to 1024)
    this.perRow = Math.min(1024, Math.floor(gl.getParameter(gl.MAX_TEXTURE_SIZE) / 4))
    const rows = Math.max(1, Math.ceil(count / this.perRow)), floats = rows * this.perRow * SURFEL_FLOATS
    if (rows > gl.getParameter(gl.MAX_TEXTURE_SIZE)) throw new Error(`${count.toLocaleString('en-US')} surfels are more than this device's textures hold`)
    const whole = data.length === floats ? data : (() => { const f = new Float32Array(floats); f.set(data.subarray(0, Math.min(data.length, floats))); return f })()
    gl.bindTexture(gl.TEXTURE_2D, this.table)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, this.perRow * 4, rows, 0, gl.RGBA, gl.FLOAT, whole)
    this.count = count
    this.reach = Math.max(1, reach)
  }

  /** Sends rows of the table up again: `data` holds whole surfels from surfel `first` on. For edits and streaming. */
  updateSurfels(first: number, data: Float32Array) {
    const gl = this.gl, n = data.length / SURFEL_FLOATS
    gl.bindTexture(gl.TEXTURE_2D, this.table)
    for (let done = 0; done < n;) {
      const at = first + done, x = at % this.perRow, run = Math.min(n - done, this.perRow - x)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x * 4, Math.floor(at / this.perRow), run * 4, 1, gl.RGBA, gl.FLOAT, data, done * SURFEL_FLOATS)
      done += run
    }
  }

  /** Takes a palette's grade as a cube 32 a side (grade.ts `gradeLut`); `Finish.grade` says how much of it is laid on. */
  setGrade(lut: Uint8Array) {
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_3D, this.grade)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 32, 32, 32, 0, gl.RGBA, gl.UNSIGNED_BYTE, lut)
  }

  /** Takes the scene's distance field, or none: lamps then cast no shadows. */
  setField(f?: DistanceField) {
    const gl = this.gl
    this.hasField = f
    if (!f) return
    gl.bindTexture(gl.TEXTURE_3D, this.field)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, f.size[0], f.size[1], f.size[2], 0, gl.RED, gl.UNSIGNED_BYTE, f.data)
  }

  /** Takes the posed skeleton's skin matrices: sixteen floats a bone, by columns. */
  setBones(matrix: Float32Array, count: number) {
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.bones)
    if (count !== this.boneCount) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 4, count, 0, gl.RGBA, gl.FLOAT, matrix, 0)
      this.boneCount = count
    } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 4, count, gl.RGBA, gl.FLOAT, matrix, 0)
  }

  /** The surfels drawn into whatever is bound, seen along `b` about `origin`. */
  private surfels(width: number, height: number, origin: readonly number[], b: Basis, unit: number, depth: number, reach: number) {
    const gl = this.gl, p = this.surfel
    gl.viewport(0, 0, width, height)
    gl.disable(gl.BLEND)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LESS)
    gl.depthMask(true)
    gl.clearDepth(1)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    if (!this.count || !this.boneCount) return
    gl.useProgram(p)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.bones)
    gl.uniform1i(this.u(p, 'uBones'), 0)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.table)
    gl.uniform1i(this.u(p, 'uSurfels'), 1)
    gl.uniform1i(this.u(p, 'uPerRow'), this.perRow)
    gl.uniform3fv(this.u(p, 'uRight'), b.right)
    gl.uniform3fv(this.u(p, 'uUp'), b.up)
    gl.uniform3fv(this.u(p, 'uFwd'), b.fwd)
    gl.uniform3fv(this.u(p, 'uOrigin'), origin)
    gl.uniform1f(this.u(p, 'uInvUnit'), 1 / unit)
    gl.uniform1f(this.u(p, 'uDepth'), depth)
    gl.uniform1f(this.u(p, 'uReach'), reach)
    gl.uniform2f(this.u(p, 'uHalf'), width / 2, height / 2)
    gl.bindVertexArray(this.vao)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count)
    gl.bindVertexArray(null)
  }

  /**
   * Draws the art: `width` × `height` art pixels about `origin` (the world grid's pixel `cell`), an art pixel `unit` of
   * the world across. With `lighting` the view lights it; without, the surfels' own colors are the picture.
   */
  draw(width: number, height: number, origin: Vec3, b: Basis, unit: number, f: Finish, cell: readonly [number, number] = [0, 0], lighting?: Lighting) {
    const gl = this.gl, p = this.light
    if (this.canvas.width !== width || this.canvas.height !== height) { this.canvas.width = width; this.canvas.height = height }
    this.sized(width, height)
    // everything lies within the cut's reach of the world's origin
    const far = this.reach * 1.5 + 1
    const depth = 1 / (far + Math.hypot(origin[0], origin[1], origin[2]))
    const sun = sunBasis(lighting?.sun ?? [0, 1, 0]), sunUnit = (this.reach * 2.1) / SHADOW_SIZE, sunDepth = 1 / far
    if (lighting) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.fbo)
      this.surfels(SHADOW_SIZE, SHADOW_SIZE, [0, 0, 0], sun, sunUnit, sunDepth, f.reach)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.art.fbo)
    this.surfels(width, height, origin, b, unit, depth, f.reach)

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.lit!.fbo)
    gl.viewport(0, 0, width, height)
    gl.disable(gl.DEPTH_TEST)
    gl.depthMask(false)
    gl.useProgram(p)
    for (const [i, name, t] of [[0, 'uPaint', this.art.paint], [1, 'uFacing', this.art.facing], [2, 'uDepthMap', this.art.depth], [3, 'uShadow', this.shadow.depth], [4, 'uIds', this.art.ids]] as const) {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.uniform1i(this.u(p, name), i)
    }
    gl.uniform3fv(this.u(p, 'uRight'), b.right)
    gl.uniform3fv(this.u(p, 'uUp'), b.up)
    gl.uniform3fv(this.u(p, 'uFwd'), b.fwd)
    gl.uniform3fv(this.u(p, 'uOrigin'), origin)
    gl.uniform1f(this.u(p, 'uUnit'), unit)
    gl.uniform1f(this.u(p, 'uDepth'), depth)
    gl.uniform2f(this.u(p, 'uHalf'), width / 2, height / 2)
    gl.uniform3fv(this.u(p, 'uTop'), f.sky[0])
    gl.uniform3fv(this.u(p, 'uBottom'), f.sky[1])
    // whole pixels from the world's grid to this picture's corner (the picture's middle is the origin)
    const corner = [((cell[0] - Math.floor(width / 2)) % 4 + 4) % 4, ((cell[1] - Math.floor(height / 2)) % 4 + 4) % 4]
    gl.uniform2i(this.u(p, 'uCell'), corner[0], corner[1])
    gl.uniform1f(this.u(p, 'uSteps'), lighting?.steps ?? 0)
    gl.uniform1f(this.u(p, 'uStepDither'), lighting?.stepDither ?? 0)
    gl.uniform1f(this.u(p, 'uShift'), lighting?.shift ?? 0)
    gl.uniform1f(this.u(p, 'uLive'), lighting ? 1 : 0)
    gl.uniform1f(this.u(p, 'uLines'), f.lines ?? 0)
    gl.activeTexture(gl.TEXTURE5)
    gl.bindTexture(gl.TEXTURE_3D, this.field)
    gl.uniform1i(this.u(p, 'uField'), 5)
    const fd = this.hasField
    gl.uniform1f(this.u(p, 'uLampShadow'), fd && lighting ? lighting.lampShadow : 0)
    gl.uniform1f(this.u(p, 'uCorners'), lighting?.corners ?? 0)
    if (fd) {
      gl.uniform3fv(this.u(p, 'uFieldMin'), fd.min)
      gl.uniform3f(this.u(p, 'uFieldSpan'), fd.size[0] * fd.cell, fd.size[1] * fd.cell, fd.size[2] * fd.cell)
      gl.uniform1f(this.u(p, 'uFieldReach'), fd.reach)
      gl.uniform1f(this.u(p, 'uFieldCell'), fd.cell)
    }
    if (lighting) {
      gl.uniform3fv(this.u(p, 'uSunRight'), sun.right)
      gl.uniform3fv(this.u(p, 'uSunUp'), sun.up)
      gl.uniform3fv(this.u(p, 'uSunFwd'), sun.fwd)
      gl.uniform3fv(this.u(p, 'uSunWay'), norm(lighting.sun))
      gl.uniform3fv(this.u(p, 'uSunColor'), lighting.sunColor)
      gl.uniform3fv(this.u(p, 'uAmbient'), lighting.ambient)
      gl.uniform1f(this.u(p, 'uSunUnit'), sunUnit)
      gl.uniform1f(this.u(p, 'uSunDepth'), sunDepth)
      gl.uniform1f(this.u(p, 'uSunHalf'), SHADOW_SIZE / 2)
      gl.uniform1f(this.u(p, 'uShade'), lighting.shadow)
      gl.uniform1f(this.u(p, 'uGlow'), lighting.glow)
      const lamps = lighting.lamps.slice(0, MAX_LAMPS)
      gl.uniform1i(this.u(p, 'uLamps'), lamps.length)
      if (lamps.length) {
        gl.uniform4fv(this.u(p, 'uLampAt'), lamps.flatMap((l) => [l.position[0], l.position[1], l.position[2], Math.max(1e-3, l.range)]))
        gl.uniform3fv(this.u(p, 'uLampColor'), lamps.flatMap((l) => [l.color[0], l.color[1], l.color[2]]))
      }
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    // the halo: what glows, blurred across then up at a half of the art's size, and again at a quarter for its reach
    const haloOn = (f.halo ?? 0) > 0
    if (haloOn) {
      const b = this.blur
      gl.useProgram(b)
      gl.activeTexture(gl.TEXTURE0)
      gl.uniform1i(this.u(b, 'uSrc'), 0)
      const pass = (from: Target, to: Target, across: boolean, glowOnly: boolean) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo)
        gl.viewport(0, 0, to.width, to.height)
        gl.bindTexture(gl.TEXTURE_2D, from.tex)
        gl.uniform2f(this.u(b, 'uInv'), 1 / to.width, 1 / to.height)
        gl.uniform2f(this.u(b, 'uWay'), across ? 1 / to.width : 0, across ? 0 : 1 / to.height)
        gl.uniform1f(this.u(b, 'uGlowOnly'), glowOnly ? 1 : 0)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
      const [h0, h1, q0, q1] = this.halo
      pass(this.lit!, h0, true, true); pass(h0, h1, false, false)
      pass(h1, q0, true, false); pass(q0, q1, false, false)
    }

    const l = this.last
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, width, height)
    gl.useProgram(l)
    for (const [i, name, t] of [[0, 'uLit', this.lit!.tex], [1, 'uDepthMap', this.art.depth], [2, 'uHaloNear', this.halo[1].tex], [3, 'uHaloFar', this.halo[3].tex]] as const) {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.uniform1i(this.u(l, name), i)
    }
    gl.activeTexture(gl.TEXTURE4)
    gl.bindTexture(gl.TEXTURE_3D, this.grade)
    gl.uniform1i(this.u(l, 'uGrade'), 4)
    gl.uniform2f(this.u(l, 'uInv'), 1 / width, 1 / height)
    gl.uniform1f(this.u(l, 'uHalo'), haloOn ? f.halo! : 0)
    gl.uniform1f(this.u(l, 'uGradeBy'), f.grade ?? 0)
    gl.uniform1f(this.u(l, 'uLevels'), f.levels)
    gl.uniform1f(this.u(l, 'uDither'), f.dither)
    gl.uniform2i(this.u(l, 'uCell'), corner[0], corner[1])
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /** The art as it was last drawn: RGBA bytes, rows from the bottom. */
  read(): Uint8Array {
    const gl = this.gl, out = new Uint8Array(this.canvas.width * this.canvas.height * 4)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.readPixels(0, 0, this.canvas.width, this.canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, out)
    return out
  }

  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext() }
}
