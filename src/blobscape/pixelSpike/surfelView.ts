import { SURFEL_BYTES } from './surfelData.ts'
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
 * distance and facing. A surface seen must face the eye, so a normal is turned to: the cutter's sign is not relied on.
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
}

export const MAX_LAMPS = 16
const SHADOW_SIZE = 2048

const FINISH = `
uniform float uLevels, uDither;
uniform ivec2 uCell;
const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
vec3 finish(vec3 c, ivec2 cell) {
  if (uLevels < 2.) return c;
  // the pattern is laid on the world's grid of pixels, not the screen's, so it rides with the scene as the view slides
  ivec2 p = (ivec2(gl_FragCoord.xy) + cell) & 3;
  float b = (BAYER[p.y * 4 + p.x] + 0.5) / 16. - 0.5;
  return clamp(floor(c * (uLevels - 1.) + b * uDither + 0.5) / (uLevels - 1.), 0., 1.);
}`

const VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 corner;
layout(location = 1) in vec3 iCenter;
layout(location = 2) in vec3 iU;
layout(location = 3) in vec3 iV;
layout(location = 4) in vec4 iColor;
layout(location = 5) in vec3 iNormal;
layout(location = 6) in float iGlow;
uniform sampler2D uBones;
uniform vec3 uRight, uUp, uFwd, uOrigin;
uniform float uInvUnit, uDepth, uReach;
uniform vec2 uHalf;
out vec2 vQ;
out vec4 vColor;
out vec3 vNormal;
flat out float vWhole;
void main() {
  int j = int(iColor.a * 255. + 0.5);
  mat4 B = mat4(texelFetch(uBones, ivec2(0, j), 0), texelFetch(uBones, ivec2(1, j), 0), texelFetch(uBones, ivec2(2, j), 0), texelFetch(uBones, ivec2(3, j), 0));
  // a bone sized to nothing (a wall cut away, a spark not out) draws nothing
  if (dot(B[0].xyz, B[0].xyz) < 1e-8) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec3 c = (B * vec4(iCenter, 1.)).xyz - uOrigin;
  vec3 u = mat3(B) * iU * uReach, v = mat3(B) * iV * uReach;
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
  vec3 n = normalize(mat3(B) * iNormal);
  // what is seen faces the eye
  vNormal = dot(n, uFwd) > 0. ? -n : n;
  vQ = corner;
  vColor = vec4(iColor.rgb, iGlow);
  vWhole = whole;
  gl_Position = vec4((sc + su * corner.x + sv * corner.y) / uHalf, (dot(c, uFwd) + zu * corner.x + zv * corner.y) * uDepth, 1.);
}`

const FRAG = `#version 300 es
precision highp float;
in vec2 vQ;
in vec4 vColor;
in vec3 vNormal;
flat in float vWhole;
layout(location = 0) out vec4 oPaint;
layout(location = 1) out vec4 oFacing;
void main() {
  if (vWhole < 0.5 && dot(vQ, vQ) > 1.) discard;
  oPaint = vColor;
  oFacing = vec4(normalize(vNormal) * 0.5 + 0.5, 1.);
}`

const FULL_VERT = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`

const LIGHT_FRAG = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uPaint, uFacing, uDepthMap, uShadow;
uniform vec3 uRight, uUp, uFwd, uOrigin;
uniform float uUnit, uDepth;
uniform vec2 uHalf;
uniform vec3 uSunRight, uSunUp, uSunFwd, uSunWay, uSunColor, uAmbient;
uniform float uSunUnit, uSunDepth, uSunHalf, uShade, uLive, uGlow;
uniform int uLamps;
uniform vec4 uLampAt[${MAX_LAMPS}];
uniform vec3 uLampColor[${MAX_LAMPS}];
uniform vec3 uTop, uBottom;
out vec4 color;
${FINISH}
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
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float depth = texelFetch(uDepthMap, p, 0).r;
  if (depth >= 1.) { color = vec4(finish(mix(uBottom, uTop, clamp(gl_FragCoord.y / (uHalf.y * 2.), 0., 1.)), ivec2(0)), 1.); return; }
  vec4 paint = texelFetch(uPaint, p, 0);
  if (uLive < 0.5) { color = vec4(finish(paint.rgb, uCell), 1.); return; }
  vec3 n = normalize(texelFetch(uFacing, p, 0).xyz * 2. - 1.);
  vec2 s = gl_FragCoord.xy - uHalf;
  vec3 w = uOrigin + (uRight * s.x + uUp * s.y) * uUnit + uFwd * ((depth * 2. - 1.) / uDepth);
  // the sky's light, a little less on what faces down
  vec3 light = uAmbient * (0.75 + 0.25 * n.y);
  float facing = dot(n, uSunWay);
  if (facing > 0.) light += uSunColor * facing * mix(1., sunReaches(w, n), uShade);
  for (int i = 0; i < uLamps; i++) {
    vec3 to = uLampAt[i].xyz - w;
    float d2 = dot(to, to), r2 = uLampAt[i].w * uLampAt[i].w;
    float fade = max(1. - d2 / (r2 * 4.), 0.);
    // the engine's falloff; facing wrapped a little, since a lamp is not a point
    light += uLampColor[i] * (fade * fade / (1. + d2 / r2)) * max(dot(n, to) * inversesqrt(max(d2, 1e-6)) * 0.8 + 0.2, 0.);
  }
  vec3 base = toLinear(paint.rgb);
  vec3 lit = base * light;
  // what glows gives its own light whatever falls on it
  lit = mix(lit, max(lit, base * uGlow), paint.a);
  color = vec4(finish(toDisplay(rolledOff(lit)), uCell), 1.);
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

export class SurfelView {
  private readonly gl: WebGL2RenderingContext
  private readonly surfel: WebGLProgram
  private readonly light: WebGLProgram
  private readonly vao: WebGLVertexArrayObject
  private readonly instances: WebGLBuffer
  private readonly bones: WebGLTexture
  private readonly at = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>()
  private readonly art: { fbo: WebGLFramebuffer; paint: WebGLTexture; facing: WebGLTexture; depth: WebGLTexture; width: number; height: number }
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
    this.vao = gl.createVertexArray()!
    gl.bindVertexArray(this.vao)
    const quad = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    this.instances = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances)
    const each = (at: number, size: number, type: number, normalized: boolean, offset: number) => {
      gl.enableVertexAttribArray(at)
      gl.vertexAttribPointer(at, size, type, normalized, SURFEL_BYTES, offset)
      gl.vertexAttribDivisor(at, 1)
    }
    for (let i = 0; i < 3; i++) each(1 + i, 3, gl.FLOAT, false, i * 12)
    each(4, 4, gl.UNSIGNED_BYTE, true, 36)
    each(5, 3, gl.BYTE, true, 40)
    each(6, 1, gl.UNSIGNED_BYTE, true, 43)
    gl.bindVertexArray(null)
    this.bones = this.texture()
    this.art = { fbo: gl.createFramebuffer()!, paint: this.texture(), facing: this.texture(), depth: this.texture(), width: 0, height: 0 }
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

  private sized(width: number, height: number) {
    const gl = this.gl, a = this.art
    if (a.width === width && a.height === height) return
    a.width = width; a.height = height
    for (const t of [a.paint, a.facing]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null) }
    gl.bindTexture(gl.TEXTURE_2D, a.depth)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, width, height, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, a.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, a.paint, 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, a.facing, 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, a.depth, 0)
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  /** Takes a cut's surfels (`count` × `SURFEL_BYTES`) and how far they reach from the origin. */
  setSurfels(data: ArrayBuffer, count: number, reach: number) {
    const gl = this.gl
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances)
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW)
    this.count = count
    this.reach = Math.max(1, reach)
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

    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, width, height)
    gl.disable(gl.DEPTH_TEST)
    gl.depthMask(false)
    gl.useProgram(p)
    for (const [i, name, t] of [[0, 'uPaint', this.art.paint], [1, 'uFacing', this.art.facing], [2, 'uDepthMap', this.art.depth], [3, 'uShadow', this.shadow.depth]] as const) {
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
    gl.uniform1f(this.u(p, 'uLevels'), f.levels)
    gl.uniform1f(this.u(p, 'uDither'), f.dither)
    // whole pixels from the world's grid to this picture's corner (the picture's middle is the origin)
    gl.uniform2i(this.u(p, 'uCell'), ((cell[0] - Math.floor(width / 2)) % 4 + 4) % 4, ((cell[1] - Math.floor(height / 2)) % 4 + 4) % 4)
    gl.uniform1f(this.u(p, 'uLive'), lighting ? 1 : 0)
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
