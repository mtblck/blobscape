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

/** The ways of a view turned `azimuth` round the upright and `elevation` above the level, in degrees. */
export function basisOf(azimuth: number, elevation: number): Basis {
  const a = (azimuth * Math.PI) / 180, e = (Math.max(-89, Math.min(89, elevation)) * Math.PI) / 180
  const fwd: Vec3 = [-Math.sin(a) * Math.cos(e), -Math.sin(e), -Math.cos(a) * Math.cos(e)]
  const right: Vec3 = [Math.cos(a), 0, -Math.sin(a)]
  // up = right × fwd turned so it points up the picture
  const up: Vec3 = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ]
  return { right, up, fwd }
}

/**
 * The view snapped to the art's grid: `origin` is the point the picture is drawn about (the target moved by less than
 * a pixel onto the grid) and `shift` how far, in art pixels across and up, the target lies from it (each within half
 * a pixel). The page slides the picture by `shift` the other way. `cell` is which pixel of the world's grid the origin
 * is: a pattern laid by pixel (the dither) is laid from it, so the pattern stays on the surfaces as the view slides.
 */
export function snapped(v: IsoView, b: Basis = basisOf(v.azimuth, v.elevation)): { origin: Vec3; shift: [number, number]; cell: [number, number] } {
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
  const b = basisOf(v.azimuth, v.elevation)
  return { ...v, target: [0, 1, 2].map((i) => v.target[i] + (b.right[i] * across + b.up[i] * up) * v.unit) as Vec3 }
}

/** The eye of a view `distance` back from its target: what a room's cutaway walls are judged from. */
export function eyeOf(v: IsoView, distance: number): Vec3 {
  const b = basisOf(v.azimuth, v.elevation)
  return [0, 1, 2].map((i) => v.target[i] - b.fwd[i] * distance) as Vec3
}

/** The next whole step of `step` degrees round from `azimuth`, one way (1) or the other (-1). */
export function turnStep(azimuth: number, way: 1 | -1, step = 45): number {
  const at = azimuth / step
  const next = way > 0 ? Math.floor(at + 1e-6) + 1 : Math.ceil(at - 1e-6) - 1
  return (((next * step) % 360) + 360) % 360
}
