/**
 * The sharpness spike's camera (`/dev/pixel-spike/`): orthographic, and snapped to whole art pixels.
 *
 * An orthographic view draws a world point at (p · right, p · up) / unit art pixels from wherever the camera is. So
 * if the camera only ever stands where that is a whole number, every still surface lands on the same pixels however
 * far the view has been slid: the picture moves in whole pixels and nothing on it changes color. The part of a pixel
 * left over (`shift`) is given to the page, which slides the finished picture by it, so the view still moves smoothly.
 */
import type { Vec3 } from '../../splat-core/blobs.ts'

// the main entry's own: three numbers, a point or a direction in the scene's units, or a color
export type { Vec3 }

/** Where the view looks from and how big an art pixel is in the world. */
export interface IsoView {
  /** The point in the middle of the picture. */
  target: Vec3
  /** Degrees around the upright; 0 looks from +z (as the engine's `Orbit`). */
  azimuth: number
  /** Degrees above the level. */
  elevation: number
  /** World units one art pixel covers. */
  unit: number
  /** Degrees the picture is tipped about the way the view looks, clockwise as seen; left out, upright. */
  roll?: number
}

/** The view's three ways: across the picture, up it, and into it (away from the eye). */
export interface Basis {
  /** The way right across the picture, in the world. */
  right: Vec3
  /** The way up the picture, in the world. */
  up: Vec3
  /** The way the view looks, into the picture. */
  fwd: Vec3
}

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/**
 * The ways of a view turned `azimuth` round the upright and `elevation` above the level, in degrees, and tipped `roll`
 * degrees about the way it looks (what it shows leans clockwise).
 */
export function basisOf(azimuth: number, elevation: number, roll = 0): Basis {
  const a = (azimuth * Math.PI) / 180, e = (Math.max(-89, Math.min(89, elevation)) * Math.PI) / 180
  const fwd: Vec3 = [-Math.sin(a) * Math.cos(e), -Math.sin(e), -Math.cos(a) * Math.cos(e)]
  const right: Vec3 = [Math.cos(a), 0, -Math.sin(a)]
  // up = right × fwd turned so it points up the picture
  const up: Vec3 = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ]
  if (!roll) return { right, up, fwd }
  // the picture's own right and up turn the other way from what it shows
  const r = (roll * Math.PI) / 180, c = Math.cos(r), n = Math.sin(r)
  return { right: [0, 1, 2].map((i) => right[i] * c + up[i] * n) as Vec3, up: [0, 1, 2].map((i) => up[i] * c - right[i] * n) as Vec3, fwd }
}

/**
 * The view snapped to the art's grid: `origin` is the point the picture is drawn about (the target moved by less than
 * a pixel onto the grid) and `shift` how far, in art pixels across and up, the target lies from it (each within half
 * a pixel). The page slides the picture by `shift` the other way. `cell` is which pixel of the world's grid the origin
 * is: a pattern laid by pixel (the dither) is laid from it, so the pattern stays on the surfaces as the view slides.
 */
export function snapped(v: IsoView, b: Basis = basisOf(v.azimuth, v.elevation, v.roll)): { origin: Vec3; shift: [number, number]; cell: [number, number] } {
  const tx = dot(v.target, b.right) / v.unit, ty = dot(v.target, b.up) / v.unit
  const sx = tx - Math.round(tx), sy = ty - Math.round(ty)
  return {
    origin: [0, 1, 2].map((i) => v.target[i] - (b.right[i] * sx + b.up[i] * sy) * v.unit) as Vec3,
    shift: [sx, sy],
    cell: [Math.round(tx), Math.round(ty)],
  }
}

/** Where a world point lands, in art pixels across and up from the middle of a picture drawn about `origin`. */
export function pixelOf(p: readonly number[], origin: readonly number[], b: Basis, unit: number): [number, number] {
  const d = [p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]]
  return [dot(d, b.right) / unit, dot(d, b.up) / unit]
}

/** The view slid by art pixels across and up the picture. */
export function panned(v: IsoView, across: number, up: number): IsoView {
  const b = basisOf(v.azimuth, v.elevation, v.roll)
  return { ...v, target: [0, 1, 2].map((i) => v.target[i] + (b.right[i] * across + b.up[i] * up) * v.unit) as Vec3 }
}

/** The eye of a view `distance` back from its target: what a room's cutaway walls are judged from. */
export function eyeOf(v: IsoView, distance: number): Vec3 {
  const b = basisOf(v.azimuth, v.elevation, v.roll)
  return [0, 1, 2].map((i) => v.target[i] - b.fwd[i] * distance) as Vec3
}

/** The next whole step of `step` degrees round from `azimuth`, one way (1) or the other (-1). */
export function turnStep(azimuth: number, way: 1 | -1, step = 45): number {
  const at = azimuth / step
  const next = way > 0 ? Math.floor(at + 1e-6) + 1 : Math.ceil(at - 1e-6) - 1
  return (((next * step) % 360) + 360) % 360
}

/**
 * A view with perspective: the eye stands `distance` back from the target along the view's way, and the picture's
 * height at the target is `2 · distance · tan(fov / 2)`. The arithmetic below is written for both kinds of view at once:
 * a world point `along` past the target's plane (along the view's way) is drawn `unit + persp · along` world units an
 * art pixel, where `persp` is 0 for a flat view and `unit / distance` with perspective (so at the eye, `along` =
 * −distance, a pixel covers nothing). Every pass that puts a pixel back in the world goes by this (renderer.ts
 * `VIEW_GLSL` is its shader twin), and the depth buffer holds `along` as it does for a flat view, so depth stays even
 * in the world.
 */
export interface Perspective {
  /** World units an art pixel covers at the target's plane. */
  unit: number
  /** How much more an art pixel covers a unit further off: `unit / distance` (0 for a flat view). */
  persp: number
  /** How far the eye stands back from the target. */
  distance: number
}

/** A perspective view's numbers: a vertical field of view `fov` (degrees), the eye `distance` back, a picture `artHeight` art pixels tall. */
export function perspectiveOf(fov: number, distance: number, artHeight: number): Perspective {
  const unit = (2 * distance * Math.tan((Math.max(1, Math.min(150, fov)) * Math.PI) / 360)) / Math.max(1, artHeight)
  return { unit, persp: unit / distance, distance }
}

/**
 * Where a world point is drawn (the twin of `viewOf` in the shaders): art pixels across and up from the picture's
 * middle, and how far along the view's way it lies past `origin`'s plane. `persp` 0 is a flat view (`pixelOf`, with the
 * third number).
 */
export function projectView(p: readonly number[], origin: readonly number[], b: Basis, unit: number, persp = 0): [number, number, number] {
  const d = [p[0] - origin[0], p[1] - origin[1], p[2] - origin[2]]
  const along = dot(d, b.fwd), size = unit + persp * along
  return [dot(d, b.right) / size, dot(d, b.up) / size, along]
}

/**
 * The world point drawn at art pixel `s` (across and up from the middle) whose depth is `along` past `origin`'s plane:
 * the twin of `worldOf` in the shaders, which is how the light pass, the lines and the water put a pixel back in the world.
 */
export function unprojectView(s: readonly [number, number], along: number, origin: readonly number[], b: Basis, unit: number, persp = 0): Vec3 {
  const size = unit + persp * along
  return [0, 1, 2].map((i) => origin[i] + b.fwd[i] * along + (b.right[i] * s[0] + b.up[i] * s[1]) * size) as Vec3
}

/**
 * The way a pixel's line of sight runs (`s` across and up from the middle), scaled so it goes one unit along the view's
 * way for every unit it is followed: a flat view's is the view's own way. The twin of `sightOf` in the shaders.
 */
export function sightOf(s: readonly [number, number], b: Basis, persp = 0): Vec3 {
  return [0, 1, 2].map((i) => b.fwd[i] + (b.right[i] * s[0] + b.up[i] * s[1]) * persp) as Vec3
}

/**
 * What a picture's depth buffer holds at a pixel for a point `along` past the target's plane, and back: depth is even in
 * the world for both kinds of view (`depth` is the renderer's scale, 1 over the furthest `along` it draws).
 */
export const depthOf = (along: number, depth: number) => along * depth * 0.5 + 0.5
/** The `along` a depth buffer's value stands for (`depthOf` turned round). */
export const alongOf = (z: number, depth: number) => (z * 2 - 1) / depth
