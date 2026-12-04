import type { Vec3 } from '../splat-core/blobs.ts'
import type { PaintDoc } from './sceneDoc.ts'

/**
 * A creature's paint written as data, so that it has one definition and two readers. The cutter reads it here
 * (`creatureColor`), once a blob, for the blob renderer's pages, exactly as the color functions it replaced did; the
 * pixel renderer reads it a pixel at a time in the rest pose (pixel/paint.ts `PAINT_GLSL`), so a scale's seam or the line
 * of a frog's mouth is as fine as the picture, not as coarse as the cut.
 *
 * A part says `paint` beside its `color`, and then its `color` is only what `'own'` stands for: the slow part of the
 * paint (a shade that changes across the body), which stays a blob at a time on both readers. On the pixel renderer
 * `'own'` is the surfel's own color.
 *
 * The readers' hashes differ: the cutter's are the sine hashes the creatures were drawn with (so their pages are
 * unchanged), the pixel renderer's are whole-number ones (`hash3` in pixel/paint.ts). Which scale is flecked or where a
 * spot falls differs between the two, as which brick is which color does for scenes; the kinds of mark are the same.
 * `facing` is the blob's on the cutter and the surfel's on the pixel renderer, except inside `around`, where the pixel
 * renderer works it out at each pixel from an ellipsoid.
 */
export type CreaturePaint =
  /** A color, sRGB 0 to 1. */
  | readonly [number, number, number]
  /** The part's own `color` here: on the pixel renderer, the surfel's own color. */
  | 'own'
  /** `then` where every condition of `test` holds, else `else`. */
  | { kind: 'when'; test: PaintTest; then: CreaturePaint; else: CreaturePaint }
  /**
   * Staggered scales `size` across (sculpt.ts `scales`): each scale one number from 0 to 1 (`id`) and how far a point is
   * from its middle (`out`, 1 at the seam). With `ramp`, a scale's color is a mix along the ramp by its id; else it is
   * `over`, tinted by the first fleck its id falls in, and by the seam where `out` passes the seam's `from`.
   */
  | { kind: 'scales'; size: number; over?: CreaturePaint; ramp?: { a: Rgb; b: Rgb; t0: number; t1: number }; flecks?: Fleck[]; seam?: { from: number; color: Rgb; amount: number } }
  /** Rows across an axis, `size` apart: `line` (a share of a row) of each in `lineColor`, the rest `fill`. */
  | { kind: 'rows'; axis: Axis; size: number; line: number; lineColor: CreaturePaint; fill: CreaturePaint }
  /** A highlight where the surface faces `way`: `over` mixed toward `color` by `much` times the facing to the `power`. */
  | { kind: 'shine'; over: CreaturePaint; way: Vec3; power: number; much: number; color: Rgb }
  /**
   * From `a` toward `over` as a facing (an axis, or `way`) goes from `from` to `to`: in a straight line, or eased
   * (smoothstep) when `smooth`. With `toward`, the other way: from `over` toward `a`.
   */
  | { kind: 'blend'; a: Rgb; over: CreaturePaint; by: { axis: Axis } | { way: Vec3 }; from: number; to: number; smooth?: boolean; toward?: boolean }
  /** Round dots on a grid of `cell`: at a grid point whose hash passes `above`, within `r` of it, `color`; else `over`. */
  | { kind: 'dots'; cell: number; above: number; r: number; color: Rgb; over: CreaturePaint }
  /** `paint` with its facing taken, a pixel at a time on the pixel renderer, as the outward way of the ellipsoid `at`, `r`. */
  | { kind: 'around'; at: Vec3; r: Vec3; paint: CreaturePaint }

type Rgb = readonly [number, number, number]
type Axis = 'x' | 'y' | 'z'
/** A fleck of `scales`: a scale whose id is over `above` and under `below` (either may be left out) is tinted toward `color`. */
export interface Fleck { above?: number; below?: number; color: Rgb; amount: number }

/**
 * Conditions on a point, all of which must hold. Each compares a value (less `from`, where given) with `above` (over
 * it) and `below` (under it), or with `near` (within `within` of it).
 */
export interface PaintTest {
  /** A component of the facing; with `abs`, its size. */
  facing?: Bounds & { axis: Axis; abs?: boolean }
  /** The facing along a way (a dot product). */
  way?: Bounds & { dir: Vec3 }
  /** A component of the place; with `abs`, its size. */
  place?: Bounds & { axis: Axis; abs?: boolean }
  /** Where the place is in an ellipsoid: Σ ((p − at) / r)², under 1 inside it. */
  inside?: Bounds & { at: Vec3; r: Vec3 }
}
interface Bounds { above?: number; below?: number; near?: number; within?: number; from?: number }

/** Any paint a creature's part may give: a scene's (its parts lifted from a scene) or one of a creature's own. */
export type AnyPaint = PaintDoc | CreaturePaint

/** The paints a cut carries: each blob's paint as an index into `sources` plus 1 (0 for none), and the paints. */
export interface Painted {
  of: Uint16Array
  sources: { paint: AnyPaint; back?: (p: Vec3) => Vec3 }[]
}

const AXIS = { x: 0, y: 1, z: 2 } as const
const held = (u: number, b: Bounds, v = b.from === undefined ? u : u - b.from) => (b.above === undefined || v > b.above) && (b.below === undefined || v < b.below) && (b.near === undefined || Math.abs(v - b.near) < (b.within ?? 0))

/** Whether a point passes a test. */
export function passes(t: PaintTest, p: ArrayLike<number>, n: ArrayLike<number>): boolean {
  if (t.facing) { const v = n[AXIS[t.facing.axis]]; if (!held(t.facing.abs ? Math.abs(v) : v, t.facing)) return false }
  if (t.way && !held(n[0] * t.way.dir[0] + n[1] * t.way.dir[1] + n[2] * t.way.dir[2], t.way)) return false
  if (t.place) { const v = p[AXIS[t.place.axis]]; if (!held(t.place.abs ? Math.abs(v) : v, t.place)) return false }
  if (t.inside) {
    const { at: c, r } = t.inside
    if (!held(((p[0] - c[0]) / r[0]) ** 2 + ((p[1] - c[1]) / r[1]) ** 2 + ((p[2] - c[2]) / r[2]) ** 2, t.inside)) return false
  }
  return true
}

/** The cutter's scales: sculpt.ts `scales`, repeated here so this file needs nothing of the sculptor. */
export function cutterScales(p: ArrayLike<number>, a: number): { out: number; id: number } {
  const j = Math.round(p[1] / a)
  const off = (j & 1) * 0.5
  const i = Math.round(p[0] / a + off), k = Math.round(p[2] / a + off)
  const out = Math.max(Math.abs(p[0] / a + off - i), Math.abs(p[1] / a - j), Math.abs(p[2] / a + off - k)) * 2
  const h = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453
  return { out, id: h - Math.floor(h) }
}
const sinHash = (x: number, y: number, z: number) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s) }
const mixed = (a: ArrayLike<number>, b: ArrayLike<number>, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]

/** The cutter's reader: a paint as a color at a point given its outward facing, with `own` the part's own color there. */
export function creatureColor(paint: CreaturePaint, own: Vec3 | ((p: Vec3, n: Vec3) => Vec3)): (p: Vec3, n: Vec3) => Vec3 {
  const base = typeof own === 'function' ? own : () => own
  const at = (q: CreaturePaint, p: Vec3, n: Vec3): Vec3 => {
    if (q === 'own') return base(p, n)
    if (Array.isArray(q)) return q as unknown as Vec3
    const k = q as Exclude<CreaturePaint, 'own' | Rgb>
    switch (k.kind) {
      case 'when': return passes(k.test, p, n) ? at(k.then, p, n) : at(k.else, p, n)
      case 'scales': {
        const sc = cutterScales(p, k.size)
        if (k.ramp) return mixed(k.ramp.a, k.ramp.b, k.ramp.t0 + k.ramp.t1 * sc.id)
        let c = at(k.over ?? 'own', p, n)
        const f = k.flecks?.find((f) => (f.above === undefined || sc.id > f.above) && (f.below === undefined || sc.id < f.below))
        if (f) c = mixed(c, f.color, f.amount)
        return k.seam && sc.out > k.seam.from ? mixed(c, k.seam.color, k.seam.amount) : c
      }
      case 'rows': {
        const v = p[AXIS[k.axis]], f = v / k.size - Math.floor(v / k.size)
        return f < k.line ? at(k.lineColor, p, n) : at(k.fill, p, n)
      }
      case 'shine': {
        const d = Math.max(0, n[0] * k.way[0] + n[1] * k.way[1] + n[2] * k.way[2])
        return mixed(at(k.over, p, n), k.color, k.much * d ** k.power)
      }
      case 'blend': {
        const v = 'axis' in k.by ? n[AXIS[k.by.axis]] : n[0] * k.by.way[0] + n[1] * k.by.way[1] + n[2] * k.by.way[2]
        let t = Math.max(0, Math.min(1, (v - k.from) / (k.to - k.from)))
        if (k.smooth) t = t * t * (3 - 2 * t)
        return k.toward ? mixed(at(k.over, p, n), k.a, t) : mixed(k.a, at(k.over, p, n), t)
      }
      case 'dots': {
        const gx = Math.round(p[0] / k.cell), gy = Math.round(p[1] / k.cell), gz = Math.round(p[2] / k.cell)
        const on = sinHash(gx, gy, gz) > k.above && Math.hypot(p[0] - gx * k.cell, p[1] - gy * k.cell, p[2] - gz * k.cell) < k.r
        return on ? [...k.color] as Vec3 : at(k.over, p, n)
      }
      case 'around': return at(k.paint, p, n)
    }
  }
  return (p, n) => at(paint, p, n)
}

/** Whether a paint is one of a creature's own (data the pixel renderer's paint reader takes as a creature's) rather than a scene's. */
export function isCreaturePaint(p: AnyPaint): p is CreaturePaint {
  return p === 'own' || Array.isArray(p) || (typeof p === 'object' && ['when', 'scales', 'rows', 'shine', 'blend', 'dots', 'around'].includes((p as { kind: string }).kind))
}

/** One cut's paints after another's (`joinBuilt`): `a` has `na` blobs and `b` has `nb`. */
export function joinPainted(a: Painted | undefined, na: number, b: Painted | undefined, nb: number): Painted | undefined {
  if (!a && !b) return undefined
  const of = new Uint16Array(na + nb)
  if (a) of.set(a.of.subarray(0, na))
  const shift = a?.sources.length ?? 0
  if (b) for (let i = 0; i < nb; i++) of[na + i] = b.of[i] ? b.of[i] + shift : 0
  return { of, sources: [...(a?.sources ?? []), ...(b?.sources ?? [])] }
}

/** The paints of the blobs kept, in order (a cut with some blobs left out). */
export function keptPainted(p: Painted | undefined, keep: readonly number[]): Painted | undefined {
  return p && { of: Uint16Array.from(keep, (i) => p.of[i]), sources: p.sources }
}

/** The same paints over more blobs: the blobs added after the first `p.of.length` have none (strands of fur). */
export function grownPainted(p: Painted | undefined, count: number): Painted | undefined {
  if (!p) return undefined
  const of = new Uint16Array(count)
  of.set(p.of.subarray(0, Math.min(count, p.of.length)))
  return { of, sources: p.sources }
}
