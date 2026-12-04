import { Blobs, quatFacing } from '../splat-core/blobs.ts'
import { Skeleton, emptySkin, type Bone } from './rig.ts'

/**
 * Snow that lies and builds up (Matt, 2026-11-21: snow and heavy snow should pile up over time and cover the ground).
 *
 * A layer of flat white blobs laid once over whatever stays put under a stretch of sky, found the way falling snow
 * finds where it lands (`ground`, a scene's `CompiledScene.ground`): the tops of the land, roofs, walls and rocks, on
 * faces no steeper than `STEEPEST`. Every blob has its turn to come (`rank`): flat, open ground first and in clumps
 * (value noise over a few cells), so snow starts as patches that spread and join. `pileSnow(cover, depth)` sets the
 * layer for a depth from 0 (none) to 1 (all of it lying, a little deeper than a blob is thick): a blob whose turn has
 * come grows from nothing, and the whole layer rises as it deepens. How deep it is, is the page's: snow builds up
 * over the time it falls (`pileStep`), which no scene's loop knows.
 *
 * Snow stays on what it lies on (Matt, 2026-11-24): given a scene's bones and a ground that says which bone carries
 * each spot (`CompiledScene.lying`), every blob rides its bone, so snow on a swaying crown, a turning sail, a boat on
 * the waves or anything that walks goes with it. `followSnow` hands the layer each frame's pose; snow on a thing turned
 * past `SLIDE_FROM` from upright slides off it (shrinks onto its bone) and settles again as it comes back up.
 */

/** The steepest face snow lies on: the up part of its normal. */
export const STEEPEST = 0.55
/** The depth over which a blob grows from nothing to its full size once its turn has come. */
const GROW = 0.3
/** How deep the layer is at depth 1, in blob sizes. */
const DEEPEST = 0.9

/** A layer of snow lying on a scene: an actor of flat white blobs, with what `pileSnow` needs to deepen it. */
export interface SnowCover {
  /** The layer's blobs, one a spot snow can lie on. */
  blobs: Blobs
  /** Every blob on the one still bone. */
  skin: ReturnType<typeof emptySkin>
  /** The scene's bones (one still bone when it gave none), posed by `followSnow`. */
  skeleton: Skeleton
  /** Drawn as blobs while the stage draws blocks, beside the weather. */
  soft: true
  /** It is weather, which the Blocks look draws as cubes or leaves as blobs. */
  weather: true
  /** It lies on things: among blocks it is raised onto the cubes' tops. */
  lies: true
  /** When each blob comes, 0 to 1: at depth `rank · (1 − GROW)` it starts to grow. */
  rank: Float32Array
  /** Where each blob lies on the surface, x y z, and the surface's normal there. */
  at: Float32Array
  /** The surface's normal under each blob, x y z. */
  normal: Float32Array
  /** Each blob's full radius. */
  size: Float32Array
  /** The depth the layer was last set for. */
  depth: number
  /** For a blob that lies on water, the cell of the water's grid it is over (`makeSnowCover`'s `water`); -1 on land. Left out where none does. */
  over?: Int32Array
  /** The version of the ice the layer was last set for (`pileSnow`). */
  iced?: number
  /** For each bone of the layer, its index in the skeleton `followSnow` was last given (-1: none), and that skeleton. */
  follows?: { from: Skeleton; index: Int16Array }
}

/**
 * Where a spot of snow lies: the height, and the bone of the scene's that carries it. Where that is something that
 * moves about, `under` is the still ground beneath it, which takes snow of its own: the thing moves off and the
 * ground it stood over at rest is as white as the rest (left out where there is none, or the top is the ground).
 */
export type Lying = { y: number; bone: number; under?: number }

/** A number from 0 to 1 for two whole numbers, the same everywhere. */
function hash2(i: number, j: number): number {
  let x = Math.imul(i, 0x27d4eb2d) ^ Math.imul(j, 0x165667b1)
  x = Math.imul(x ^ (x >>> 15), 0x85ebca6b)
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}

/** Smooth noise from 0 to 1 over cells of side 1. */
function valueNoise(x: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, w = z - j
  const su = u * u * (3 - 2 * u), sw = w * w * (3 - 2 * w)
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1)
  return (a * (1 - su) + b * su) * (1 - sw) + (c * (1 - su) + d * su) * sw
}

/**
 * Lays the layer over a disc of `radius` round (`x`, `z`) at `spacing` between blobs. `ground(x, z, top, bottom)` is
 * where something falling from `top` comes to rest (`bottom` where it meets nothing); `dry(x, y, z)` leaves out a
 * spot (lava: snow falling on it melts); `water(x, y, z)` says which cell of a pond's grid a spot on water is over
 * (-1 on land), and snow lies there only while that cell is frozen (`pileSnow`'s `ice`). `sun` (toward the light)
 * shades faces turned away a little blue.
 */
export function makeSnowCover(
  ground: (x: number, z: number, top: number, bottom: number) => number | Lying,
  { x, z, radius, top, bottom, spacing, sun = [0.4, 0.8, 0.4], dry, water, warm = [], bones }: {
    x: number; z: number; radius: number; top: number; bottom: number; spacing: number
    /** The scene's bones, which `ground`'s bone numbers index: each blob is carried by the bone under it. */
    bones?: readonly Bone[]
    sun?: readonly number[]; dry?: (x: number, y: number, z: number) => boolean
    /** The cell of a pond's grid a spot on its water is over, -1 for a spot on land: snow lies on water only where it has frozen. */
    water?: (x: number, y: number, z: number) => number
    /** Fires and lamps: snow does not lie within `reach` of one (it melts as it lands). */
    warm?: readonly { at: readonly number[]; reach: number }[]
  },
): SnowCover {
  const blobs = new Blobs(1024)
  const rank: number[] = [], at: number[] = [], normal: number[] = [], size: number[] = [], carrier: number[] = []
  const sl = Math.hypot(sun[0], sun[1], sun[2]) || 1
  const n = Math.ceil(radius / spacing), clump = spacing * 7, r = spacing * 1.05
  const lyingAt = (px: number, pz: number): Lying => { const g = ground(px, pz, top, bottom); return typeof g === 'number' ? { y: g, bone: 0 } : g }
  // every spot first, then laid in the order of the bones that carry them: what rides one bone lies together in the
  // layer, so a stage can send the snow on a thing that moved up again without the rest
  const spots: { bone: number; rank: number; at: [number, number, number]; facing: [number, number, number]; size: number; over: number }[] = []
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) {
    // a little off the grid, so the layer has no rows
    const px = x + (i + (hash2(i, j) - 0.5) * 0.6) * spacing, pz = z + (j + (hash2(j + 7, i) - 0.5) * 0.6) * spacing
    if (Math.hypot(px - x, pz - z) > radius) continue
    const top0 = lyingAt(px, pz)
    // on a thing that moves about, and on the still ground under it
    const layers: { y: number; bone: number; height: (qx: number, qz: number) => number }[] = [{ y: top0.y, bone: top0.bone, height: (qx, qz) => lyingAt(qx, qz).y }]
    if (top0.under !== undefined && top0.under < top0.y - 1e-6) layers.push({ y: top0.under, bone: 0, height: (qx, qz) => { const g = lyingAt(qx, qz); return g.under ?? g.y } })
    for (const [li, { y, bone, height }] of layers.entries()) {
      if (!(y > bottom + 1e-6) || dry?.(px, y, pz)) continue
      if (warm.some((w) => Math.hypot(px - w.at[0], y - w.at[1], pz - w.at[2]) < w.reach)) continue
      // the face's slope from the ground round it; a step bigger than a blob is an edge, where snow does not lie flat
      const e = spacing * 0.5
      const dx = height(px + e, pz) - height(px - e, pz), dz = height(px, pz + e) - height(px, pz - e)
      if (Math.abs(dx) > spacing * 1.5 || Math.abs(dz) > spacing * 1.5) continue
      const nx = -dx / (2 * e), nz = -dz / (2 * e), nl = Math.hypot(nx, 1, nz)
      const up = 1 / nl
      if (up < STEEPEST) continue
      // flat ground first, in clumps that spread and join
      const flat = (up - STEEPEST) / (1 - STEEPEST)
      spots.push({
        bone: bones && bone > 0 && bone < bones.length ? bone : 0,
        rank: Math.min(0.999, 0.55 * valueNoise(px / clump, pz / clump) + 0.25 * (1 - flat) + 0.2 * hash2(i + 101, j - 33 + li * 57)),
        at: [px, y, pz], facing: [nx / nl, up, nz / nl], size: r * (0.85 + 0.3 * hash2(i - 5, j + 11)),
        over: water ? water(px, y, pz) : -1,
      })
    }
  }
  spots.sort((p, q) => p.bone - q.bone)
  const wet = spots.some((sp) => sp.over >= 0)
  for (const sp of spots) {
    carrier.push(sp.bone)
    rank.push(sp.rank)
    at.push(...sp.at)
    normal.push(...sp.facing)
    size.push(sp.size)
    // white, a shade blue on faces turned from the sun
    const lit = Math.max(0, (sp.facing[0] * sun[0] + sp.facing[1] * sun[1] + sp.facing[2] * sun[2]) / sl)
    const b = 0.8 + 0.2 * lit
    blobs.push({ center: sp.at, scale: [0, 0, 0], quat: quatFacing(sp.facing), color: [0.9 * b, 0.93 * b, Math.min(1, 1.0 * b + 0.02)], opacity: 0.95 })
  }
  // the scene's own bones, all roots: each takes its pose whole from the scene's (`followSnow`)
  const skeleton = new Skeleton(bones?.length ? bones.map((b) => ({ name: b.name, parent: -1, head: [...b.head] as [number, number, number] })) : [{ name: 'snow', parent: -1, head: [x, 0, z] }])
  const skin = emptySkin(blobs.count)
  for (let k = 0; k < blobs.count; k++) { skin.joints[k * 4] = carrier[k]; skin.weights[k * 4] = 1 }
  const cover: SnowCover = {
    blobs, skin, skeleton, soft: true, weather: true, lies: true,
    rank: Float32Array.from(rank), at: Float32Array.from(at), normal: Float32Array.from(normal), size: Float32Array.from(size), depth: NaN,
    ...(wet ? { over: Int32Array.from(spots, (sp) => sp.over) } : {}),
  }
  pileSnow(cover, 0)
  return cover
}

/** How frozen water must be before snow starts to lie on it; it lies whole on water frozen through. */
export const SNOW_ON_ICE = 0.6

/**
 * Sets the layer for a depth from 0 to 1. Snow over water (`SnowCover.over`) lies only where the water has frozen:
 * `ice` is the pond's ice a cell (`IceField`), and with none the water is open and takes no snow. Returns whether
 * anything changed (then hand it to `Stage.reshape`).
 */
export function pileSnow(cover: SnowCover, depth: number, ice?: { ice: ArrayLike<number>; version: number } | null): boolean {
  const d = Math.max(0, Math.min(1, depth))
  const iced = cover.over ? (ice ? ice.version : -1) : undefined
  if (d === cover.depth && iced === cover.iced) return false
  cover.depth = d
  cover.iced = iced
  const { blobs, rank, at, normal, size, over } = cover
  for (let k = 0; k < rank.length; k++) {
    let grown = Math.max(0, Math.min(1, (d - rank[k] * (1 - GROW)) / GROW))
    if (over && over[k] >= 0) {
      // on water: only as far as it has frozen
      const f = ice ? Math.max(0, Math.min(1, (ice.ice[over[k]] - SNOW_ON_ICE) / (1 - SNOW_ON_ICE))) : 0
      grown *= f * f * (3 - 2 * f)
    }
    const s = size[k] * grown, thick = size[k] * 0.22 * grown
    // it lies on the surface, and the layer rises as it deepens
    const lift = thick * 0.5 + size[k] * DEEPEST * 0.3 * d * grown
    for (let c = 0; c < 3; c++) blobs.center[k * 3 + c] = at[k * 3 + c] + normal[k * 3 + c] * lift
    blobs.scale[k * 3] = s; blobs.scale[k * 3 + 1] = s; blobs.scale[k * 3 + 2] = thick
  }
  return true
}

/** Snow slides off a thing turned so its up is no more than this far up (the y of its turned up): gone by level, whole from here. */
export const SLIDE_FROM = 0.4

/**
 * Poses the layer as the scene's skeleton `sk` stands (posed and updated: call it after everything that moves the
 * scene's bones). Each of the layer's bones takes the skin of the scene's bone of its name, so snow rides what it lies
 * on; on a bone turned past `SLIDE_FROM` its snow shrinks onto the bone's head. Bones the scene lacks stay at rest.
 */
export function followSnow(cover: SnowCover, sk: Skeleton): void {
  const own = cover.skeleton, n = own.count
  if (cover.follows?.from !== sk) {
    const index = new Int16Array(n).fill(-1)
    const byName = new Map(sk.bones.map((b, i) => [b.name, i]))
    for (let i = 0; i < n; i++) index[i] = byName.get(own.bones[i].name) ?? -1
    cover.follows = { from: sk, index }
  }
  const { index } = cover.follows
  for (let i = 0; i < n; i++) {
    const j = index[i]
    if (j < 0) continue
    const m = own.matrix.subarray(i * 16, i * 16 + 16)
    m.set(sk.matrix.subarray(j * 16, j * 16 + 16))
    own.quat.set(sk.quat.subarray(j * 4, j * 4 + 4), i * 4)
    own.posedHead.set(sk.posedHead.subarray(j * 3, j * 3 + 3), i * 3)
    // the layer's own place on top (among blocks it is raised onto the cubes' tops)
    for (let r = 0; r < 3; r++) { m[12 + r] += own.place[r]; own.posedHead[i * 3 + r] += own.place[r] }
    // how far up its up still points: snow slides off a thing turned over
    const qx = own.quat[i * 4], qz = own.quat[i * 4 + 2]
    const up = 1 - 2 * (qx * qx + qz * qz)
    const keep = Math.max(0, Math.min(1, up / SLIDE_FROM))
    own.scale[i] = sk.scale[j] * keep
    if (keep < 1) {
      // shrunk about the posed head: M' = T(h) · keep · T(−h) · M
      const h = own.posedHead.subarray(i * 3, i * 3 + 3)
      for (let c = 0; c < 12; c++) if (c % 4 !== 3) m[c] *= keep
      for (let r = 0; r < 3; r++) m[12 + r] = h[r] + keep * (m[12 + r] - h[r])
    }
  }
}

/** How far round a light snow melts, as a share of its range at a strength of one: a campfire clears the ground round it, a lamp its own cap. */
export const MELT_SHARE = 0.3

/** The places a scene's lights keep clear of snow: warm ones only (more red than blue), by how strong they are. */
export function warmthOf(lights: readonly { position: readonly number[]; color: readonly number[]; range: number }[]) {
  return lights.filter((l) => l.color[0] > l.color[2]).map((l) => ({ at: l.position, reach: l.range * MELT_SHARE * Math.min(2, Math.max(...l.color)) }))
}

/** How fast the snow lying builds up: a whole cover in about this many seconds of heavy snow. */
export const PILE_SECONDS = 45
/** How many seconds snow takes to melt away once none falls. */
export const MELT_SECONDS = 90

/**
 * The most a snowfall of `snow` (0 to 1) lays: heavy snow covers everything, a lighter fall only dusts
 * (Matt, 2026-11-21: light snow covered too quickly).
 */
export const pileMost = (snow: number) => Math.min(1, snow * 1.5)

/**
 * The depth after `dt` seconds more of `snow` (the share of the swarm falling, 0 to 1): it builds by the square of
 * how much falls, so light snow (0.4) lays about a sixth as fast as heavy, up to `pileMost`; above that, and when
 * none falls, it melts.
 */
export function pileStep(depth: number, snow: number, dt: number): number {
  const most = snow > 0.01 ? pileMost(snow) : 0
  const next = depth < most ? Math.min(most, depth + (snow * snow * dt) / PILE_SECONDS) : Math.max(most, depth - dt / MELT_SECONDS)
  return Math.max(0, Math.min(1, next))
}
