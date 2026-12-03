import type { Creature } from '../body.ts'
import type { Morph } from '../morph.ts'
import { MAX_STRETCH, type Bone } from '../rig.ts'
import { weightGradients } from '../stretch.ts'
import { painted, surfaced, unlit } from '../voxel.ts'
import type { Painted } from '../creaturePaint.ts'
import { paintTable } from './paint.ts'
import type { PixelScene } from './cut.ts'
import { KIND, MAX_PIXEL_MORPH_TARGETS, MORPH_FLOATS, SKIN_FLOATS, SURFEL_FLOATS, fitStandIns, packBones, packColor, packIds, packKind, surfelField, surfelsOf } from './surfels.ts'

/**
 * Creatures as surfels: a rigged body (bones, a skin of up to four bones a blob, maybe morphs) cut into hard surfels
 * that bend with it. Beside the surfel table a creature's cut carries a skin table, `SKIN_FLOATS` floats a surfel, laid
 * out as the surfel table is (four texels a surfel), which the renderer reads in place of the surfel's own two bones:
 *
 *   0–3   its four bones (whole numbers)        4–6   the weights of the second, third and fourth (the first's is
 *   7–9   ∇w of the second bone, in the rest pose      one less their sum)
 *   10–12 ∇w of the third                       13–15 ∇w of the fourth
 *
 * The ∇w are stretch.ts `weightGradients`: how a blob's weights change across the skin, from which the skinning adds
 * how the skin is pulled out between bones (rig.ts `skinBlob`), so a knee or a wing's membrane does not open gaps.
 * The surfel's two axes go through the blended skin matrix and then take that stretch, capped at `MAX_STRETCH` times
 * their own length. `skinnedSurfel` is the CPU twin of the renderer's vertex stage (change both).
 *
 * Morphs ride in a third table, `MORPH_FLOATS` a surfel a target: the target's move of the surfel's middle and what its
 * shape map does to each of the blob's three axes (G·u, G·v and G·w, G = J − I, w the thin axis the surfel drops), so a
 * morphed blob is the rest one plus the weighted sum, before skinning. A surfel then keeps the two longest of the three
 * morphed axes (`keptAxes`): a disc lying across a pufferfish's spike that the puff draws out along the spike becomes
 * long that way, where keeping its own two axes left a ladder of rungs. At most `MAX_PIXEL_MORPH_TARGETS` targets.
 */
export { MAX_PIXEL_MORPH_TARGETS, MORPH_FLOATS, SKIN_FLOATS }

/** A rigged body to cut: an engine `Creature`, with what some carry. */
export interface PixelCreature extends Creature {
  /** Which part each blob came from (lines between parts, and what a tap picks). */
  partOf?: ArrayLike<number>
  /** How much of its own light each blob gives, a byte a blob (the dragon's eyes and breath). */
  glow?: ArrayLike<number>
  /** Its blend shapes, on its rest blobs. */
  morphs?: Morph[]
  /** The grid it was cut on, where it was sculpted (blocks are whole cells of it). */
  spacing?: number
  /**
   * Its bones' numbers, four a blob, in place of the skin's own (which are bytes), for a body of more than 256 bones:
   * many rigs joined into one, as a walk through a forest is. The skin's weights still say how much each counts.
   */
  joints?: Uint16Array
  /**
   * Which blobs have a paint written as data, and the paints (voxel.ts `painted`, creaturePaint.ts): the renderer works
   * those out a pixel at a time in the rest pose. The rest keep their blobs' own colors.
   */
  painted?: Painted
}

/** A floor of flat surfels under a creature, in tiles of two colors or each of a color of its own. */
export interface PixelFloor {
  /** Half its side, in the creature's units. */
  half: number
  /** A tile's side; 0 for one color. */
  tile?: number
  /** Its two colors, sRGB 0 to 1. */
  colors?: [[number, number, number], [number, number, number]]
  /**
   * A tile's own color in place of the two (sRGB 0 to 1), asked once a tile: its middle, and which tile it is along x
   * and along z, counted from the floor's low corner. Needs `tile`.
   */
  colorAt?: (x: number, z: number, xi: number, zi: number) => [number, number, number]
  /** Its height. */
  y?: number
}

/**
 * A flat square laid by hand beside a creature's own surfels (a wall's brick, a ceiling's slab): drawn square to the
 * edge as a floor's tile is, and seen only from the side its `u` × `v` points to.
 */
export interface PixelFace {
  /** Its middle. */
  at: [number, number, number]
  /** Its two half sides: it reaches each one's length each way from the middle, and its outside is the way `u` × `v` points. */
  u: [number, number, number]
  /** The other half side. */
  v: [number, number, number]
  /** Its color, sRGB 0 to 1. */
  color: [number, number, number]
  /** The bone of the creature's that carries it; left out, the floor's own (which never moves). */
  bone?: number
}

/** How a creature is cut for the pixel renderer. */
export interface PixelCreatureOptions {
  /** True (as a rule) cuts it with no light in its colors, for the stage to light; false keeps the light it was made with. */
  live?: boolean
  /** A floor to stand it on, on a bone of its own after the creature's. */
  floor?: PixelFloor
  /**
   * Squares laid by hand, after the floor's tiles in the surfel table: in `PixelScene.from` face `k` is −1 less the
   * floor's tiles less `k`. One with no `bone` needs a `floor`.
   */
  faces?: readonly PixelFace[]
  /**
   * A byte a bone of the creature, 1 where what the bone carries casts the lamps' shadows through a stand-in. A cut of
   * more than 256 bones has stand-ins only for the bones named here (a hall's hero among hundreds of pooled bones);
   * a smaller one has them for every moving bone unless this names some. Bones that share a number over 1 cast as
   * one thing: one stand-in round all they carry, riding the first of them (a crate cut into pieces on bones of their
   * own, a slime's body on three). With this given a cut keeps up to 96 stand-ins, of which the stage's lamps look at
   * the nearest few each frame.
   */
  casts?: ArrayLike<number>
  /**
   * A byte a bone of the creature, 1 where the bone never moves (a hall's walls, its floor): the surfels that ride only
   * such bones are made into a distance field, through which the stage's lamps cast shadows. Left out, there is none.
   */
  still?: ArrayLike<number>
}

/**
 * A strand of fur is one long blob (fur.ts): drawn hard to the disc's full reach it is a leaf as wide as a third of its
 * length, and a coat of them reads as feathers. A surfel this many times longer than wide is a strand, drawn `STRAND_THIN`
 * as wide: a hair, which the renderer never draws thinner than a pixel.
 */
const STRAND_FROM = 3, STRAND_THIN = 0.4
const FLOOR_COLORS: [[number, number, number], [number, number, number]] = [[0.8, 0.77, 0.71], [0.76, 0.73, 0.67]]
/** Squares along a floor's side, where it has no tiles. */
const FLOOR_ACROSS = 64
/** How much further than the creature's own reach the sun's map reaches (a jump, a swung tail), about the origin. */
const SUN_ROOM = 1.6
/** The most bones a cut may have: each is a row of a texture, and every device takes textures this tall. */
const MOST_BONES = 2048

/**
 * Cuts a rigged creature for the pixel renderer: `make` builds it (run with no light baked in, and with sculpted discs
 * set down on their shapes' surfaces), and its blobs become surfels that bend with all four of their bones, stretch
 * between them, and take its morphs. The cut's bones are the creature's, a `PixelPlayer` poses them as the creature's
 * moves do, and gives its morphs' weights with `morphs`. Picking gives the bone a surfel leans on most.
 *
 * A creature's skin names its bones in a byte each, so 256 at most (with a floor, 255), unless it gives their numbers in
 * full (`joints`): then up to 2048. A cut of more than 256 bones is never drawn as cubes and has no stand-ins for the
 * lamps' shadows, since a surfel's own record names two bones in a byte each.
 */
export function cutPixelCreature(make: () => PixelCreature, { live = true, floor, faces, still: stillBones, casts }: PixelCreatureOptions = {}): PixelScene {
  const from = performance.now()
  const c = surfaced(() => (live ? painted(() => unlit(make)) : make()))
  const n = c.blobs.count
  const partOf = c.partOf ? Uint16Array.from(c.partOf) : new Uint16Array(n)
  const glow = c.glow ? Uint8Array.from(c.glow) : undefined
  const blobOf = new Int32Array(n)
  const joints = c.joints ?? c.skin.joints
  // a surfel's own record and the stretch's neighbors take the bones as bytes: within one rig of a joined body (one
  // part or more of its own) they still tell its bones apart
  const bytes = c.joints ? { joints: Uint8Array.from(c.joints, (j) => j & 255), weights: c.skin.weights } : c.skin
  // bones that cast the lamps' shadows as one thing: each reads as the first bone with its number
  let lead: Int32Array | undefined
  if (casts) {
    const first = new Map<number, number>()
    lead = Int32Array.from({ length: Math.max(casts.length, c.skeleton.bones.length) }, (_, b) => {
      const g = casts[b] ?? 0
      if (g < 2) return b
      if (!first.has(g)) first.set(g, b)
      return first.get(g)!
    })
  }
  const s = surfelsOf({ blobs: c.blobs, skin: bytes, skeleton: c.skeleton, partOf, glow }, undefined, undefined, undefined, undefined, blobOf)
  const grads = weightGradients(c.blobs, bytes, partOf)
  const bones: Bone[] = c.skeleton.bones.map((b) => ({ ...b, head: [...b.head] as Bone['head'], tail: b.tail && ([...b.tail] as Bone['head']) }))
  const most = c.joints ? MOST_BONES : 256
  if (bones.length + (floor ? 1 : 0) > most) throw new Error(`a creature cut for the pixel renderer may have at most ${most - (floor ? 1 : 0)} bones; this one has ${bones.length}`)
  const floorBone = bones.length
  const tiles = floor || faces?.length ? tilesOf(floor ? floorSurfels(floor, floorBone) : undefined, faces ?? [], floorBone) : undefined
  const count = s.count + (tiles?.count ?? 0)
  // the floor's surfels go after the creature's solid ones and before its glass, which must come last
  const data = new Float32Array(count * SURFEL_FLOATS), skin = new Float32Array(count * SKIN_FLOATS)
  const solid = s.solid + (tiles?.count ?? 0)
  const order: number[] = []
  for (let k = 0; k < s.solid; k++) order.push(k)
  for (let k = 0; k < (tiles?.count ?? 0); k++) order.push(-1 - k)
  for (let k = s.solid; k < s.count; k++) order.push(k)
  const { weights } = c.skin
  // which of the creature's blobs each surfel came from (below 0 for the floor's: -1 less its tile's number)
  const source = new Int32Array(count)
  order.forEach((k, at) => {
    const o = at * SKIN_FLOATS
    if (k < 0) {
      data.set(tiles!.data.subarray((-1 - k) * SURFEL_FLOATS, (-k) * SURFEL_FLOATS), at * SURFEL_FLOATS)
      skin[o] = skin[o + 1] = skin[o + 2] = skin[o + 3] = tiles!.bones[-1 - k]
      source[at] = k
      return
    }
    const d = at * SURFEL_FLOATS
    data.set(s.data.subarray(k * SURFEL_FLOATS, (k + 1) * SURFEL_FLOATS), d)
    if (Math.hypot(data[d + 4], data[d + 5], data[d + 6]) > STRAND_FROM * Math.hypot(data[d + 8], data[d + 9], data[d + 10])) for (let q = 8; q < 11; q++) data[d + q] *= STRAND_THIN
    const i = blobOf[k]
    source[at] = i
    let sum = 0
    for (let q = 0; q < 4; q++) sum += weights[i * 4 + q]
    for (let q = 0; q < 4; q++) skin[o + q] = joints[i * 4 + q]
    for (let q = 1; q < 4; q++) skin[o + 3 + q] = sum > 0 ? weights[i * 4 + q] / sum : 0
    if (grads) for (let q = 0; q < 9; q++) skin[o + 7 + q] = grads[i * 9 + q]
  })
  // paint worked out a pixel at a time, only where the stage lights the creature (baked colors are paint and light
  // together): each painted blob's surfel takes its paint's material, beside its part
  let paints: PixelScene['paints']
  if (live && c.painted && c.painted.sources.length) {
    const table = paintTable(c.painted.sources)
    const of = c.painted.of
    order.forEach((k, at) => {
      if (k < 0) return
      const i = blobOf[k], m = of[i] ? table.materialOf[of[i] - 1] : 0
      if (m) data[at * SURFEL_FLOATS + 11] = packIds(partOf[i], m)
    })
    if (table.materials > 0) paints = { data: table.data, rows: table.rows, materials: table.materials }
  }
  // morph targets, by surfel, in the order the morphs list them
  let morphs: PixelScene['morphs']
  const all = c.morphs?.filter((m) => m.targets.length) ?? []
  const targets = all.reduce((t, m) => t + m.targets.length, 0)
  if (targets > MAX_PIXEL_MORPH_TARGETS) throw new Error(`a creature cut for the pixel renderer may have at most ${MAX_PIXEL_MORPH_TARGETS} morph targets; this one has ${targets}`)
  if (targets) {
    const m = new Float32Array(targets * count * MORPH_FLOATS)
    let t = 0
    for (const morph of all) for (const target of morph.targets) {
      order.forEach((k, at) => {
        if (k < 0) return
        const i = blobOf[k], o = (t * count + at) * MORPH_FLOATS, d = at * SURFEL_FLOATS, g = target.grad
        const thin = Math.min(c.blobs.scale[i * 3], c.blobs.scale[i * 3 + 1], c.blobs.scale[i * 3 + 2])
        const w = thinAxis(data, d, thin)
        const by = (a: ArrayLike<number>, r: number) => g[i * 9 + r * 3] * a[0] + g[i * 9 + r * 3 + 1] * a[1] + g[i * 9 + r * 3 + 2] * a[2]
        const u = data.subarray(d + 4, d + 7), v = data.subarray(d + 8, d + 11)
        m[o + 3] = thin
        for (let r = 0; r < 3; r++) {
          m[o + r] = target.delta[i * 3 + r]
          m[o + 4 + r] = by(u, r)
          m[o + 8 + r] = by(v, r)
          m[o + 12 + r] = by(w, r)
        }
      })
      t++
    }
    morphs = { data: m, names: all.map((x) => x.name), targets: all.map((x) => x.targets.length) }
  }
  if (floor) bones.push({ name: 'floor', parent: -1, head: [0, 0, 0] })
  const still = new Uint8Array(bones.length)
  if (stillBones) for (let b = 0; b < floorBone; b++) still[b] = stillBones[b] ? 1 : 0
  if (floor) still[floorBone] = 1
  // the still surfels (every bone they ride with any weight is still) as a distance field, for the lamps' shadows
  let field: PixelScene['field']
  if (live && stillBones) {
    const keep: number[] = []
    for (let at = 0; at < solid; at++) {
      const o = at * SKIN_FLOATS, w0 = 1 - skin[o + 4] - skin[o + 5] - skin[o + 6]
      let ok = true
      for (let q = 0; q < 4 && ok; q++) if ((q ? skin[o + 3 + q] : w0) > 0 && !still[skin[o + q]]) ok = false
      if (ok) keep.push(at)
    }
    const sub = new Float32Array(keep.length * SURFEL_FLOATS)
    keep.forEach((at, j) => sub.set(data.subarray(at * SURFEL_FLOATS, (at + 1) * SURFEL_FLOATS), j * SURFEL_FLOATS))
    field = surfelField(sub, keep.length)
  }
  return {
    count, solid, data, reach: Math.max(s.reach, floor ? floor.half * Math.SQRT2 : 0), // a creature made to a count may name no grid: a sixtieth of its own reach then, never of its floor's, for Blocks
    spacing: c.spacing ?? s.reach / 60, bones, still,
    // a floor wider than the creature would spread the sun's map over all of it: the map is kept to the creature
    sunReach: floor ? Math.min(s.reach * SUN_ROOM, floor.half * Math.SQRT2) : undefined,
    standIns: live && (bones.length <= 256 || casts) ? fitStandIns(data, solid, {
      still: casts ? still.map((s, b) => (s || !casts[b] ? 1 : 0)) : still,
      most: casts ? 96 : undefined,
      // a surfel's heaviest bone, in full, from its skin; bones that cast as one thing all read as the first of them
      boneOf: (i) => { const o = i * SKIN_FLOATS; let best = skin[o], w = 1 - skin[o + 4] - skin[o + 5] - skin[o + 6]; for (let q = 1; q < 4; q++) if (skin[o + 3 + q] > w) { w = skin[o + 3 + q]; best = skin[o + q] } return lead ? lead[best] : best },
    }) : undefined,
    windows: [], skin, morphs, paints, field, from: source,
    seconds: (performance.now() - from) / 1000,
  }
}

/**
 * A floor's surfels: a square face a tile (`KIND.face`, as Blocks' cubes are: drawn as they project, square to the
 * edge, where round discs left the tiles' edges scalloped), facing up, in two colors.
 */
function tilesOf(floor: { count: number; data: Float32Array } | undefined, faces: readonly PixelFace[], floorBone: number): { count: number; data: Float32Array; bones: Int32Array } {
  const first = floor?.count ?? 0, count = first + faces.length
  const data = new Float32Array(count * SURFEL_FLOATS), bones = new Int32Array(count).fill(floorBone)
  if (floor) data.set(floor.data)
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)))
  faces.forEach((f, j) => {
    const o = (first + j) * SURFEL_FLOATS, bone = f.bone ?? floorBone
    bones[first + j] = bone
    data[o] = f.at[0]; data[o + 1] = f.at[1]; data[o + 2] = f.at[2]
    data[o + 4] = f.u[0]; data[o + 5] = f.u[1]; data[o + 6] = f.u[2]
    data[o + 8] = f.v[0]; data[o + 9] = f.v[1]; data[o + 10] = f.v[2]
    data[o + 3] = packBones(bone & 255, bone & 255, 1)
    data[o + 7] = packColor(byte(f.color[0]), byte(f.color[1]), byte(f.color[2]))
    data[o + 11] = packIds(0, 0)
    data[o + 12] = packKind(KIND.face, 0)
  })
  return { count, data, bones }
}

function floorSurfels(f: PixelFloor, bone: number): { count: number; data: Float32Array } {
  const across = f.tile ? Math.max(1, Math.ceil((2 * f.half) / f.tile)) : FLOOR_ACROSS
  const side = f.tile ? f.tile : (2 * f.half) / across, from = f.tile ? -across * 0.5 * side : -f.half
  const [a, b] = f.colors ?? FLOOR_COLORS, y = f.y ?? 0
  const data = new Float32Array(across * across * SURFEL_FLOATS)
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)))
  let k = 0
  for (let zi = 0; zi < across; zi++) for (let xi = 0; xi < across; xi++) {
    const x = from + (xi + 0.5) * side, z = from + (zi + 0.5) * side
    const col = f.tile && f.colorAt ? f.colorAt(x, z, xi, zi) : f.tile && (xi + zi) & 1 ? b : a, o = k * SURFEL_FLOATS
    data[o] = x; data[o + 1] = y; data[o + 2] = z
    // the two axes along z and then x, so their cross points up; a face reaches its axes' length each way
    data[o + 6] = side * 0.5
    data[o + 8] = side * 0.5
    data[o + 3] = packBones(bone, bone, 1)
    data[o + 7] = packColor(byte(col[0]), byte(col[1]), byte(col[2]))
    data[o + 11] = packIds(0, 0)
    data[o + 12] = packKind(KIND.face, 0)
    k++
  }
  return { count: k, data }
}

/**
 * Each morph target's weight for the morphs' weights (in-betweens shared as morph.ts `targetWeights` shares them),
 * from how many targets each morph has.
 */
export function morphTargetWeights(targets: readonly number[], weights: ArrayLike<number>, out = new Float32Array(targets.reduce((a, b) => a + b, 0))): Float32Array {
  out.fill(0)
  let at = 0
  targets.forEach((n, k) => {
    const w = weights[k] ?? 0
    if (w && n) {
      const x = w * n, seg = Math.min(n - 1, Math.max(0, Math.floor(x))), u = x - seg
      if (seg - 1 >= 0) out[at + seg - 1] = 1 - u
      out[at + seg] = u
    }
    at += n
  })
  return out
}

/** A surfel's rest thin axis: square to its two kept axes (which are square to each other), `thin` long. */
function thinAxis(data: ArrayLike<number>, d: number, thin: number): number[] {
  const u = [data[d + 4], data[d + 5], data[d + 6]], v = [data[d + 8], data[d + 9], data[d + 10]]
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(n[0], n[1], n[2]) || 1
  return n.map((x) => (x / l) * thin)
}

/**
 * The two axes a morphed surfel keeps: its two longest of three (a blob's shape is the sum of its three axes' outer
 * products, and dropping the shortest is how a flat disc is made of it). The thin axis takes the place of the shorter
 * kept one only when it has grown longer. The twin of the renderer's (change both).
 */
export function keptAxes(u: number[], v: number[], w: number[]): [number[], number[]] {
  const lu = Math.hypot(u[0], u[1], u[2]), lv = Math.hypot(v[0], v[1], v[2]), lw = Math.hypot(w[0], w[1], w[2])
  if (lw <= Math.min(lu, lv)) return [u, v]
  return lu >= lv ? [u, w] : [w, v]
}

/**
 * The flat disc that best fits a morphed blob's three axes: its facing is the blob's thinnest way (the longest of the
 * axes' cross products, turned to the side u × v faces), its two axes the blob's spread in the plane across that, the
 * longer first. Where two of the three run nearly together (a spike's disc as the spike grows) taking the two longest
 * gave a sliver; this gives the disc. The twin of the renderer's (change both).
 */
export function fittedAxes(u: number[], v: number[], w: number[]): [number[], number[]] {
  const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const c1 = cross(u, v)
  let n = c1
  for (const c of [cross(v, w), cross(w, u)]) if (dot(c, c) > dot(n, n)) n = c
  const ln = Math.hypot(n[0], n[1], n[2])
  if (!ln) return [u, v]
  const sign = dot(n, c1) < 0 ? -1 : 1
  n = n.map((x) => (x / ln) * sign)
  const flat = [u, v, w].map((x) => { const d = dot(n, x); return x.map((y, r) => y - n[r] * d) })
  let e1 = flat[0]
  for (const f of flat) if (dot(f, f) > dot(e1, e1)) e1 = f
  const l1 = Math.hypot(e1[0], e1[1], e1[2]) || 1
  e1 = e1.map((x) => x / l1)
  const e2 = cross(n, e1)
  let a = 0, b = 0, c = 0
  for (const f of flat) { const x = dot(e1, f), y = dot(e2, f); a += x * x; b += x * y; c += y * y }
  const half = (a + c) / 2, d = Math.sqrt(((a - c) * (a - c)) / 4 + b * b), th = 0.5 * Math.atan2(2 * b, a - c)
  let p1 = e1.map((x, r) => Math.cos(th) * x + Math.sin(th) * e2[r])
  if (dot(p1, u) < 0) p1 = p1.map((x) => -x)
  const p2 = cross(n, p1)
  const s1 = Math.sqrt(half + d), s2 = Math.sqrt(Math.max(half - d, 0))
  return [p1.map((x) => x * s1), p2.map((x) => x * s2)]
}

/**
 * Where surfel `i` of a creature's cut stands for skin matrices `m` (sixteen floats a bone): its middle and its two
 * axes, after its morphs (`morph` and each target's weight `tw`, as `morphTargetWeights` gives) and its four bones with
 * the stretch between them. The CPU twin of the renderer's vertex stage for a skinned surfel (change both).
 */
export function skinnedSurfel(data: ArrayLike<number>, skin: ArrayLike<number>, i: number, m: ArrayLike<number>, morph?: { data: ArrayLike<number>; count: number; tw: ArrayLike<number> }): { center: number[]; u: number[]; v: number[] } {
  const d = i * SURFEL_FLOATS, o = i * SKIN_FLOATS
  const rest = [data[d], data[d + 1], data[d + 2]]
  let ru = [data[d + 4], data[d + 5], data[d + 6]], rv = [data[d + 8], data[d + 9], data[d + 10]]
  if (morph && morph.tw.length) {
    const rw = thinAxis(data, d, morph.data[i * MORPH_FLOATS + 3])
    for (let t = 0; t < morph.tw.length; t++) {
      const w = morph.tw[t]
      if (!w) continue
      const q = (t * morph.count + i) * MORPH_FLOATS
      for (let r = 0; r < 3; r++) { rest[r] += w * morph.data[q + r]; ru[r] += w * morph.data[q + 4 + r]; rv[r] += w * morph.data[q + 8 + r]; rw[r] += w * morph.data[q + 12 + r] }
    }
    if (Array.prototype.some.call(morph.tw, (x: number) => x !== 0)) [ru, rv] = fittedAxes(ru, rv, rw)
  }
  const j = [skin[o], skin[o + 1], skin[o + 2], skin[o + 3]]
  const w = [1 - skin[o + 4] - skin[o + 5] - skin[o + 6], skin[o + 4], skin[o + 5], skin[o + 6]]
  const B = new Array(16).fill(0)
  for (let k = 0; k < 4; k++) if (w[k]) for (let e = 0; e < 16; e++) B[e] += w[k] * m[j[k] * 16 + e]
  const at = (M: ArrayLike<number>, b: number, p: number[], one: number) => [0, 1, 2].map((r) => M[b + r] * p[0] + M[b + 4 + r] * p[1] + M[b + 8 + r] * p[2] + M[b + 12 + r] * one)
  const center = at(B, 0, rest, 1), u = at(B, 0, ru, 0), v = at(B, 0, rv, 0)
  const g = [[0, 0, 0], [skin[o + 7], skin[o + 8], skin[o + 9]], [skin[o + 10], skin[o + 11], skin[o + 12]], [skin[o + 13], skin[o + 14], skin[o + 15]]]
  for (let c = 0; c < 3; c++) g[0][c] = -(g[1][c] + g[2][c] + g[3][c])
  if (g.some((x) => x[0] || x[1] || x[2])) {
    const places = j.map((b) => at(m, b * 16, rest, 1).map((x, r) => x - center[r]))
    for (const [axis, own] of [[u, ru], [v, rv]] as const) {
      const add = [0, 0, 0]
      for (let k = 0; k < 4; k++) { const f = g[k][0] * own[0] + g[k][1] * own[1] + g[k][2] * own[2]; for (let r = 0; r < 3; r++) add[r] += places[k][r] * f }
      const len = Math.hypot(add[0], add[1], add[2]), size = Math.hypot(axis[0], axis[1], axis[2])
      const f = len > MAX_STRETCH * size ? (MAX_STRETCH * size) / len : 1
      for (let r = 0; r < 3; r++) axis[r] += add[r] * f
    }
  }
  return { center, u, v }
}
