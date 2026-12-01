import { SURFEL_BYTES } from './surfelData.ts'
import type { Basis, Vec3 } from './camera.ts'

/**
 * The sharpness spike's renderer: a bare WebGL 2 context that draws surfels (surfelData.ts) as hard-edged discs with a
 * depth test, straight onto a canvas the size of the art. No sorting, no blending and no second pass: the nearest
 * surfel under a pixel's middle is that pixel, whole. It is a throwaway for judging the look; the real one is to be a
 * deferred pass on the engine's WebGPU renderer.
 *
 * A surfel smaller than a pixel is drawn as exactly one pixel (a square a pixel across lands on one pixel's middle),
 * and one seen nearly edge on as a line a pixel wide, so nothing fine is lost between pixel middles.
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

const FINISH = `
uniform float uLevels, uDither;
uniform ivec2 uCell;
const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
vec3 finish(vec3 c) {
  if (uLevels < 2.) return c;
  // the pattern is laid on the world's grid of pixels, not the screen's, so it rides with the scene as the view slides
  ivec2 p = (ivec2(gl_FragCoord.xy) + uCell) & 3;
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
uniform sampler2D uBones;
uniform vec3 uRight, uUp, uFwd, uOrigin;
uniform float uInvUnit, uDepth, uReach;
uniform vec2 uHalf;
out vec2 vQ;
out vec3 vColor;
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
  vQ = corner;
  vColor = iColor.rgb;
  vWhole = whole;
  gl_Position = vec4((sc + su * corner.x + sv * corner.y) / uHalf, (dot(c, uFwd) + zu * corner.x + zv * corner.y) * uDepth, 1.);
}`

const FRAG = `#version 300 es
precision highp float;
in vec2 vQ;
in vec3 vColor;
flat in float vWhole;
out vec4 color;
${FINISH}
void main() {
  if (vWhole < 0.5 && dot(vQ, vQ) > 1.) discard;
  color = vec4(finish(vColor), 1.);
}`

const SKY_VERT = `#version 300 es
out float vUp;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  vUp = p.y * 0.5 + 0.5;
  gl_Position = vec4(p, 1., 1.);
}`

const SKY_FRAG = `#version 300 es
precision highp float;
in float vUp;
uniform vec3 uTop, uBottom;
out vec4 color;
${FINISH}
void main() { color = vec4(finish(mix(uBottom, uTop, clamp(vUp, 0., 1.))), 1.); }`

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

export class SurfelView {
  private readonly gl: WebGL2RenderingContext
  private readonly prog: WebGLProgram
  private readonly sky: WebGLProgram
  private readonly vao: WebGLVertexArrayObject
  private readonly instances: WebGLBuffer
  private readonly bones: WebGLTexture
  private readonly at = new Map<string, WebGLUniformLocation | null>()
  private count = 0
  private boneCount = 0
  private reach = 1

  constructor(readonly canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: true, preserveDrawingBuffer: true })
    if (!gl) throw new Error('This browser has no WebGL 2')
    this.gl = gl
    this.prog = program(gl, VERT, FRAG)
    this.sky = program(gl, SKY_VERT, SKY_FRAG)
    this.vao = gl.createVertexArray()!
    gl.bindVertexArray(this.vao)
    const quad = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    this.instances = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances)
    for (let i = 0; i < 3; i++) {
      gl.enableVertexAttribArray(1 + i)
      gl.vertexAttribPointer(1 + i, 3, gl.FLOAT, false, SURFEL_BYTES, i * 12)
      gl.vertexAttribDivisor(1 + i, 1)
    }
    gl.enableVertexAttribArray(4)
    gl.vertexAttribPointer(4, 4, gl.UNSIGNED_BYTE, true, SURFEL_BYTES, 36)
    gl.vertexAttribDivisor(4, 1)
    gl.bindVertexArray(null)
    this.bones = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, this.bones)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
  }

  private u(p: WebGLProgram, name: string) {
    const key = `${p === this.prog ? 'a' : 'b'}${name}`
    if (!this.at.has(key)) this.at.set(key, this.gl.getUniformLocation(p, name))
    return this.at.get(key)!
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

  /** Draws the art: `width` × `height` art pixels about `origin` (the world grid's pixel `cell`), an art pixel `unit` of the world across. */
  draw(width: number, height: number, origin: Vec3, b: Basis, unit: number, f: Finish, cell: readonly [number, number] = [0, 0]) {
    const gl = this.gl
    if (this.canvas.width !== width || this.canvas.height !== height) { this.canvas.width = width; this.canvas.height = height }
    gl.viewport(0, 0, width, height)
    gl.disable(gl.BLEND)
    gl.clearDepth(1)
    gl.clear(gl.DEPTH_BUFFER_BIT)

    gl.disable(gl.DEPTH_TEST)
    gl.depthMask(false)
    gl.useProgram(this.sky)
    gl.uniform3fv(this.u(this.sky, 'uTop'), f.sky[0])
    gl.uniform3fv(this.u(this.sky, 'uBottom'), f.sky[1])
    gl.uniform2i(this.u(this.sky, 'uCell'), 0, 0)
    gl.uniform1f(this.u(this.sky, 'uLevels'), f.levels)
    gl.uniform1f(this.u(this.sky, 'uDither'), f.dither)
    gl.bindVertexArray(null)
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    if (!this.count || !this.boneCount) return
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LESS)
    gl.depthMask(true)
    gl.useProgram(this.prog)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.bones)
    gl.uniform1i(this.u(this.prog, 'uBones'), 0)
    gl.uniform3fv(this.u(this.prog, 'uRight'), b.right)
    gl.uniform3fv(this.u(this.prog, 'uUp'), b.up)
    gl.uniform3fv(this.u(this.prog, 'uFwd'), b.fwd)
    gl.uniform3fv(this.u(this.prog, 'uOrigin'), origin)
    gl.uniform1f(this.u(this.prog, 'uInvUnit'), 1 / unit)
    // everything lies within the cut's reach of the world's origin, so within that plus the origin's own distance of the view's
    gl.uniform1f(this.u(this.prog, 'uDepth'), 1 / (this.reach * 1.5 + Math.hypot(origin[0], origin[1], origin[2]) + 1))
    gl.uniform1f(this.u(this.prog, 'uReach'), f.reach)
    gl.uniform2f(this.u(this.prog, 'uHalf'), width / 2, height / 2)
    // whole pixels from the world's grid to this picture's corner (the picture's middle is the origin)
    gl.uniform2i(this.u(this.prog, 'uCell'), ((cell[0] - Math.floor(width / 2)) % 4 + 4) % 4, ((cell[1] - Math.floor(height / 2)) % 4 + 4) % 4)
    gl.uniform1f(this.u(this.prog, 'uLevels'), f.levels)
    gl.uniform1f(this.u(this.prog, 'uDither'), f.dither)
    gl.bindVertexArray(this.vao)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count)
    gl.bindVertexArray(null)
  }

  /** The art as it was last drawn: RGBA bytes, rows from the bottom. */
  read(): Uint8Array {
    const gl = this.gl, out = new Uint8Array(this.canvas.width * this.canvas.height * 4)
    gl.readPixels(0, 0, this.canvas.width, this.canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, out)
    return out
  }

  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext() }
}
