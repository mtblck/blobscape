import type { Built } from '../body.ts'
import type { Shape } from '../voxel.ts'

/**
 * A cut as surfels, the form the pixel renderer draws: each blob solid enough to be a surface becomes a flat disc.
 *
 * A surfel is a fixed record of `SURFEL_FLOATS` (16) floats, which the renderer keeps as four texels of a float
 * texture (so rows can be sent up again one at a time, shared between placements, or streamed):
 *
 *   0–2  its middle, in the rest pose            3   its two heaviest bones and the first one's share (`packBones`)
 *   4–6  its long half-axis (a σ long)           7   its paint, sRGB, as one whole number (`packColor`)
 *   8–10 its short half-axis                     11  its part and its material (`packIds`)
 *   12   its kind and flags (`packKind`)         13  how much it glows, 0 to 1
 *   14, 15  two numbers for its kind: glass's `see` and `mirror`; for a solid surfel how much of its own color is kept
 *           over its part's paint (`dress`) and which side of a `near` paint it is on
 *
 * Whole numbers ride in floats, which hold 24 bits exactly. Its facing is not kept: it is the cross of its two axes,
 * and the renderer turns it to face the eye, since what is seen faces the eye.
 *
 * A surfel flagged `glass` is see-through: slots 14 and 15 hold how much of what is behind it shows (`see`) and how much it
 * mirrors looked at straight on. Glass surfels come after every solid one in the table (`Surfels.solid` is where they
 * start), so the solid ones are drawn alone into the picture's own buffers and into the sun's depth map, and the glass
 * into a layer of its own.
 *
 * Left out: blobs fainter than `FAINT_FROM` (mist and loose sparks, which the renderer's own mist stands in for) and each
 * blob's thinnest axis (a surfel is flat).
 */
export const SURFEL_FLOATS = 16
/** Blobs under this opacity are not solid surfaces: down to `FAINT_FROM` they are see-through ones. */
export const SOLID_FROM = 0.5
/** Blobs under this opacity are not surfaces at all. */
export const FAINT_FROM = 0.2
/** A creature's skin record, floats a surfel (creature.ts). */
export const SKIN_FLOATS = 16
/**
 * Floats a surfel a morph target, four texels (creature.ts): its middle's move and the length of its rest thin axis, then
 * G·u, G·v and G·w (G = J − I, w the thin axis, which a surfel drops but a morph may grow), each padded to four.
 */
export const MORPH_FLOATS = 16
/** The most morph targets (in-betweens counted) a creature's cut may carry: the renderer's weights are uniforms. */
export const MAX_PIXEL_MORPH_TARGETS = 16
/** The most parts and materials an id holds. */
export const MAX_IDS = 4096

/** What a surfel is, in the low four bits of its kind (a `face` is a square, one face of a cube, whose axes' cross is the way out of the cube: blocks.ts): only still or bone-carried surfaces yet; motion kinds come with weather. */
export const KIND = { surface: 0, face: 1 } as const
/** Flags over the kind. The first four reach the renderer; `noShadow` (a part that casts no shadow) is read on the CPU only, when a distance field or stand-ins are made from the surfels. */
export const FLAG = { noOutline: 1, water: 2, glass: 4, outward: 8, noShadow: 16 } as const

export const packBones = (first: number, second: number, share: number) => first + second * 256 + Math.round(Math.max(0, Math.min(1, share)) * 255) * 65536
export const packColor = (r: number, g: number, b: number) => r + g * 256 + b * 65536
export const packIds = (part: number, material: number) => (part % MAX_IDS) + (material % MAX_IDS) * MAX_IDS
export const packKind = (kind: number, flags: number) => kind + flags * 16

export interface Surfels {
  count: number
  /** `count` × `SURFEL_FLOATS`. */
  data: Float32Array
  /** How far the furthest surfel's middle is from the origin: the depth range a view needs. */
  reach: number
  /** How many come first that are solid; the rest are glass. */
  solid: number
}

/** A part drawn see-through: how much of what is behind shows, and how much it mirrors looked at straight on. */
export interface GlassPart {
  see: number
  mirror: number
  /** The part's own shape, by which each of its surfels is turned to face out of the glass (flagged `outward`). */
  sdf?: (x: number, y: number, z: number) => number
}

/** What a solid surfel carries for its part's paint: how much of its own color is kept over it, and whether it is on the near side of a `near` paint. */
export type Dressing = (part: number, center: [number, number, number], facing: [number, number, number], color: [number, number, number]) => { dress: number; near: boolean }

/** `glass` says which parts are glass, `materialOf` each part's paint in the table (0 for none), `dressing` what rides on each painted surfel, `shadowless` which parts cast no shadow. */
export function surfelsOf(b: Built, glass?: ReadonlyMap<number, GlassPart>, materialOf?: readonly number[], dressing?: Dressing, shadowless?: ReadonlySet<number>, from?: Int32Array): Surfels {
  const n = b.blobs.count
  const { center, scale, quat, color, opacity } = b.blobs
  const { joints, weights } = b.skin
  const f = new Float32Array(n * SURFEL_FLOATS)
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)))
  let count = 0, reach = 0, solid = 0
  // solid surfels first, then the see-through ones
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
    const g = glass?.get(b.partOf[i])
    if (opacity[i] < FAINT_FROM) continue
    const through = !!g || opacity[i] < SOLID_FROM
    if (through !== (pass === 1)) continue
    const x = quat[i * 4], y = quat[i * 4 + 1], z = quat[i * 4 + 2], w = quat[i * 4 + 3]
    // the blob's own axes: the columns of its rotation
    const cols = [
      [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
      [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
      [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
    ]
    const s = [scale[i * 3], scale[i * 3 + 1], scale[i * 3 + 2]]
    // the two longest axes span the disc
    const thin = s[0] <= s[1] && s[0] <= s[2] ? 0 : s[1] <= s[2] ? 1 : 2
    let a = (thin + 1) % 3, c = (thin + 2) % 3
    if (s[c] > s[a]) [a, c] = [c, a]
    // its two heaviest bones
    let first = 0, second = -1
    for (let k = 1; k < 4; k++) if (weights[i * 4 + k] > weights[i * 4 + first]) first = k
    for (let k = 0; k < 4; k++) if (k !== first && weights[i * 4 + k] > 0 && (second < 0 || weights[i * 4 + k] > weights[i * 4 + second])) second = k
    const w0 = weights[i * 4 + first], w1 = second < 0 ? 0 : weights[i * 4 + second]
    const o = count * SURFEL_FLOATS
    for (let k = 0; k < 3; k++) {
      f[o + k] = center[i * 3 + k]
      f[o + 4 + k] = cols[a][k] * s[a]
      f[o + 8 + k] = cols[c][k] * s[c]
    }
    f[o + 3] = packBones(joints[i * 4 + first], second < 0 ? joints[i * 4 + first] : joints[i * 4 + second], w0 + w1 > 0 ? w0 / (w0 + w1) : 1)
    // a disc's own thin axis points out of its shape (the cutter lays it so): the two axes kept are ordered so that
    // their cross does too, which is what says which side of a surface is its top
    {
      const u = cols[a], v = cols[c], t = cols[thin]
      if ((u[1] * v[2] - u[2] * v[1]) * t[0] + (u[2] * v[0] - u[0] * v[2]) * t[1] + (u[0] * v[1] - u[1] * v[0]) * t[2] < 0) for (let k = 0; k < 3; k++) f[o + 8 + k] = -f[o + 8 + k]
    }
    f[o + 7] = packColor(byte(color[i * 3]), byte(color[i * 3 + 1]), byte(color[i * 3 + 2]))
    // its material is its part's paint as a program the renderer reads (paint.ts); 0 is this surfel's own color
    f[o + 11] = packIds(b.partOf[i], materialOf?.[b.partOf[i]] ?? 0)
    let flags = through ? FLAG.glass : 0
    if (shadowless?.has(b.partOf[i])) flags |= FLAG.noShadow
    if (g?.sdf) {
      // which side of the disc is the outside of the glass: the way the shape's distance grows
      const e = Math.max(s[a], s[c]) * 0.5, [px, py, pz] = [center[i * 3], center[i * 3 + 1], center[i * 3 + 2]]
      const grad = [g.sdf(px + e, py, pz) - g.sdf(px - e, py, pz), g.sdf(px, py + e, pz) - g.sdf(px, py - e, pz), g.sdf(px, py, pz + e) - g.sdf(px, py, pz - e)]
      const u = [f[o + 4], f[o + 5], f[o + 6]], v = [f[o + 8], f[o + 9], f[o + 10]]
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      if (n[0] * grad[0] + n[1] * grad[1] + n[2] * grad[2] < 0) for (let k = 0; k < 3; k++) f[o + 8 + k] = -v[k]
      flags |= FLAG.outward
    }
    f[o + 12] = packKind(KIND.surface, flags)
    f[o + 13] = b.glow ? b.glow[i] / 255 : 0
    if (!through && dressing && materialOf?.[b.partOf[i]]) {
      const d = dressing(b.partOf[i], [center[i * 3], center[i * 3 + 1], center[i * 3 + 2]], cols[thin] as [number, number, number], [color[i * 3], color[i * 3 + 1], color[i * 3 + 2]])
      f[o + 14] = d.dress
      f[o + 15] = d.near ? 1 : 0
    }
    if (through) {
      // a faint blob that no part calls glass shows through by as much as it is faint, and mirrors nothing
      f[o + 14] = g ? g.see : 1 - opacity[i]
      f[o + 15] = g ? g.mirror : 0
    }
    reach = Math.max(reach, Math.hypot(center[i * 3], center[i * 3 + 1], center[i * 3 + 2]))
    // which blob each surfel came from, where asked (a creature's skin and morphs are kept by blob)
    if (from) from[count] = i
    count++
    if (!through) solid++
  }
  return { count, data: count === n ? f : f.slice(0, count * SURFEL_FLOATS), reach, solid }
}

/**
 * The scene's own shapes as a coarse grid of distances: how far each cell's middle is from the nearest surface, 0 inside
 * a shape and no further than `reach` (a byte a cell, x fastest then y then z). The renderer marches it for whatever
 * asks "is anything between here and there": lamp shadows now; contact shadows, area lights and fog later.
 */
export interface DistanceField {
  /** Cells along x, y and z. */
  size: [number, number, number]
  /** The corner the grid starts from. */
  min: [number, number, number]
  /** A cell's side. */
  cell: number
  /** The distance a byte of 255 stands for. */
  reach: number
  data: Uint8Array
  /**
   * How many cells next to a surface a march passes over before what it meets counts (a field made from surfels: its
   * surfaces are a cell or so thick and their facings rough, so a lamp's march would start inside the surface it lights).
   */
  skin?: number
}

/** How many cells out a distance is kept to. */
const FIELD_REACH = 8

/** The field of `shapes`, `across` cells along the longest side of the box that holds them. */
export function distanceField(shapes: Shape[], across = 128): DistanceField | undefined {
  if (!shapes.length) return undefined
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
  for (const s of shapes) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], s.min[k]); hi[k] = Math.max(hi[k], s.max[k]) }
  const cell = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / (across - 4)
  if (!(cell > 0) || !Number.isFinite(cell)) return undefined
  const min = lo.map((v) => v - 2 * cell) as [number, number, number]
  const size = [0, 1, 2].map((k) => Math.max(1, Math.min(across, Math.ceil((hi[k] - lo[k]) / cell) + 4))) as [number, number, number]
  const reach = FIELD_REACH * cell
  const data = new Uint8Array(size[0] * size[1] * size[2]).fill(255)
  for (const s of shapes) {
    // a shape only matters to the cells within `reach` of its box
    const from = [0, 1, 2].map((k) => Math.max(0, Math.floor((s.min[k] - reach - min[k]) / cell)))
    const to = [0, 1, 2].map((k) => Math.min(size[k] - 1, Math.ceil((s.max[k] + reach - min[k]) / cell)))
    for (let z = from[2]; z <= to[2]; z++) for (let y = from[1]; y <= to[1]; y++) {
      let at = (z * size[1] + y) * size[0] + from[0]
      for (let x = from[0]; x <= to[0]; x++, at++) {
        if (!data[at]) continue
        const d = s.sdf(min[0] + (x + 0.5) * cell, min[1] + (y + 0.5) * cell, min[2] + (z + 0.5) * cell)
        const v = d <= 0 ? 0 : d >= reach ? 255 : Math.round((d / reach) * 255)
        if (v < data[at]) data[at] = v
      }
    }
  }
  return { size, min, cell, reach, data }
}

/**
 * A scene's water as the renderer needs it: a level, a grid over it and which cells are wet (the still ground there
 * lies under the level), how its waves travel and die, its own color, and the balls that ride bones through it.
 */
export interface WaterInfo {
  level: number
  /** The height of its lowest bed: seen from the side, the water lies between this and its level. */
  floor: number
  x0: number
  z0: number
  nx: number
  nz: number
  cell: number
  /** How fast a ring travels, units a second. */
  speed: number
  /** The share of its motion the water loses a second. */
  damping: number
  /** How many times steeper than it is the surface is drawn. */
  ripple: number
  /** A raindrop's mark: its half width and its depth. */
  splash: { r: number; depth: number }
  /** The water's own color and the sky it mirrors overhead and low down, linear. */
  body: [number, number, number]
  sky: [number, number, number]
  horizon: [number, number, number]
  /** A byte a cell, x fastest: 255 where there is water. */
  wet: Uint8Array
  /** A ball of radius `r` round the rest point `at`, riding the bone at index `bone`. */
  bodies: { bone: number; at: [number, number, number]; r: number }[]
  /** The lamps' light thrown back off the ripples onto what stands round the water (`WaterDoc.caustics`): how strong, and how far from the water it reaches. Left out, none. */
  glints?: { strength: number; reach: number }
  /** How deep the water is where foam lies along its banks (`WaterDoc.shore`), in place of the look's own. Left out, the look's. */
  shore?: number
  /** How many times the look's mirror the surface mirrors, and how many times as far it looks along the mirrored line (`WaterDoc.mirror`). Left out, 1 and 1. */
  mirror?: { strength: number; reach: number }
  /**
   * Where the pool is not water but lava or a potion (`WaterPlan.lava`, `WaterPlan.potion`): its surface is drawn opaque,
   * a pixel at a time, from the field handed in each frame (a lava's glow a cell, or a potion's dye, froth and swell),
   * colored along its `ramp` (four sRGB colors, lava.ts `lavaColor`, potion.ts `potionColor`), glowing by `glow` (0 to 1;
   * lava by its own heat), never mirrored or seen through. `full` is how curved a potion's hollow is at its deepest.
   */
  molten?: { kind: 'lava' | 'potion'; ramp: [number, number, number][]; glow: number; full: number }
}

/** What a loose thing is made of, as the stage takes it: blobs in their rest pose, the bones that carry them, and how much each glows (a byte a blob). An engine `Actor` is one. */
export interface LooseActor {
  /** The blobs in their rest pose: centers and scales (three numbers each), turns (four), colors (three, linear 0 to 1) and opacities. */
  blobs: { count: number; center: ArrayLike<number>; scale: ArrayLike<number>; quat: ArrayLike<number>; color: ArrayLike<number>; opacity: ArrayLike<number> }
  /** Each blob's four bones and their weights; a blob is carried whole by its heaviest bone. */
  skin: { joints: ArrayLike<number>; weights: ArrayLike<number> }
  /** The bones' skin matrices as they stand now, sixteen numbers a bone. */
  skeleton: { matrix: ArrayLike<number> }
  /** How much each blob glows, a byte a blob (0 to 255); left out, none does. */
  glow?: ArrayLike<number>
  /** Weather (clouds, rain, snow): it glows only to keep its own color, so it gives no light. */
  weather?: boolean
  /** What lies on the scene (snow lying): it glows only to keep its own color, and is read afresh less often. */
  lies?: boolean
  /** How many times its blobs' own size each is drawn (1 when left out). */
  grow?: number
}
/** Loose blobs fainter than this are not drawn. */
export const LOOSE_FROM = 0.03

/**
 * Loose things as surfels where they stand now: what plays over a scene and is made again or moved every frame (a
 * fire's flames, clouds, snow lying, the moon and stars), so not part of the cut. Each blob is carried whole by its
 * heaviest bone, on the CPU, and written as a surfel on bone 0 of a skeleton that stands still; slot 13 is how much
 * light it gives, slot 14 how solid it is and slot 15 how much it keeps its own color whatever the light, each 0 to 1. Records are written from `at` (a count of surfels) and the count after
 * them is given back; `out` must have room for every blob.
 */
export function looseSurfels(a: LooseActor, out: Float32Array, at = 0): number {
  for (let i = 0; i < a.blobs.count; i++) if (looseOne(a, i, out, at * SURFEL_FLOATS)) at++
  return at
}

/**
 * Loose blobs `from` to `to` of an actor, each in a record of its own: blob `i` is always record `at + i`, hidden (on
 * the bone sized to nothing) where it is not drawn just now. So the blobs one bone carries can be written again by
 * themselves when that bone moves (snow lying on something that drives by), without reading the whole actor afresh.
 * `only` picks the blobs written (their numbers); left out, every one from `from` to `to`. Gives back how many are drawn.
 */
export function looseSlots(a: LooseActor, out: Float32Array, at = 0, only?: ArrayLike<number>): number {
  let shown = 0
  const n = only ? only.length : a.blobs.count
  for (let k = 0; k < n; k++) {
    const i = only ? only[k] : k, o = (at + i) * SURFEL_FLOATS
    if (looseOne(a, i, out, o)) shown++
    else out[o + 3] = packBones(1, 1, 1)
  }
  return shown
}

/** Each blob's heaviest bone: the one that carries it as a loose thing. */
export function looseBones(a: LooseActor): Uint16Array {
  const { joints, weights } = a.skin, out = new Uint16Array(a.blobs.count)
  for (let i = 0; i < out.length; i++) {
    let first = 0
    for (let k = 1; k < 4; k++) if (weights[i * 4 + k] > weights[i * 4 + first]) first = k
    out[i] = joints[i * 4 + first]
  }
  return out
}

/** Writes blob `i` of a loose actor as the record at float `o` of `out`, where its bone stands now. False, and nothing written, where it is not drawn. */
function looseOne(a: LooseActor, i: number, out: Float32Array, o: number): boolean {
  const { center, scale, quat, color, opacity } = a.blobs, m = a.skeleton.matrix, { joints, weights } = a.skin
  const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255))), grow = a.grow ?? 1
  if (opacity[i] < LOOSE_FROM) return false
  let first = 0
  for (let k = 1; k < 4; k++) if (weights[i * 4 + k] > weights[i * 4 + first]) first = k
  const b = joints[i * 4 + first] * 16
  // a bone sized to nothing hides what it carries
  if (m[b] * m[b] + m[b + 1] * m[b + 1] + m[b + 2] * m[b + 2] < 1e-10) return false
  const x = quat[i * 4], y = quat[i * 4 + 1], z = quat[i * 4 + 2], w = quat[i * 4 + 3]
  const cols = [
    [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
    [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
    [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
  ]
  const s = [scale[i * 3] * grow, scale[i * 3 + 1] * grow, scale[i * 3 + 2] * grow]
  // sized to nothing (snow not lying yet): the renderer would draw anything under a pixel as one whole pixel
  if (Math.max(s[0], s[1], s[2]) < 1e-6 * grow) return false
  const thin = s[0] <= s[1] && s[0] <= s[2] ? 0 : s[1] <= s[2] ? 1 : 2
  let u = (thin + 1) % 3, v = (thin + 2) % 3
  if (s[v] > s[u]) [u, v] = [v, u]
  const cx = center[i * 3], cy = center[i * 3 + 1], cz = center[i * 3 + 2]
  for (let k = 0; k < 3; k++) {
    out[o + k] = m[b + k] * cx + m[b + 4 + k] * cy + m[b + 8 + k] * cz + m[b + 12 + k]
    out[o + 4 + k] = (m[b + k] * cols[u][0] + m[b + 4 + k] * cols[u][1] + m[b + 8 + k] * cols[u][2]) * s[u]
    out[o + 8 + k] = (m[b + k] * cols[v][0] + m[b + 4 + k] * cols[v][1] + m[b + 8 + k] * cols[v][2]) * s[v]
  }
  out[o + 3] = packBones(0, 0, 1)
  out[o + 7] = packColor(byte(color[i * 3]), byte(color[i * 3 + 1]), byte(color[i * 3 + 2]))
  out[o + 11] = 0
  out[o + 12] = packKind(KIND.surface, 0)
  const glow = (a.glow?.[i] ?? 0) / 255
  // the light it gives goes by how bright it is itself: a lava pool's dark crust glows to keep its color and lights
  // nothing, while the cracks in it shine (all of it shining alike, the pool read as bright red water: Matt, 2026-12-02)
  const bright = Math.min(1, Math.max(color[i * 3], color[i * 3 + 1], color[i * 3 + 2]))
  out[o + 13] = a.weather || a.lies ? 0 : glow * bright * bright
  out[o + 14] = Math.min(1, opacity[i])
  out[o + 15] = glow
  return true
}

/** The most stand-ins a scene keeps for its moving things (`fitStandIns`). */
export const MAX_STAND_INS = 24
/** Fewer surfels than this on a bone and it gets no stand-in. */
const STAND_IN_LEAST = 12

/**
 * A moving thing's stand-in for the lamps' shadows: a capsule from `a` to `b` of radius `r` in the rest pose, riding
 * the bone at index `bone` (its skin matrix carries it to where the bone stands now).
 */
export interface StandIn { bone: number; a: [number, number, number]; b: [number, number, number]; r: number }

/** Whether a surfel stands in light's way: solid, giving no light, and not flagged as casting none. */
function blocks(f: Float32Array, o: number): boolean {
  return !(f[o + 13] > 0) && !(Math.floor(f[o + 12] / 16) & FLAG.noShadow)
}

/**
 * The still part of a cut as a distance field, made from its surfels where there are no shapes to ask (a scan, a mesh
 * covered in blobs, a rigged file, props set down in Scene Creator): every cell a solid surfel's disc touches is marked,
 * and distances are spread out from the marked cells (a 3-4-5 chamfer, in two sweeps), kept to `FIELD_REACH` cells. A
 * marked cell's neighbors read a little inside, so a surface one cell thick still stops a march. Only surfels whose
 * heaviest bone is `still` (all, when left out) and that block light count. With `base`, its grid is kept and the
 * field is the nearer of the two at each cell (the union of what both hold); otherwise the grid is laid over what is
 * marked, `across` cells along its longest side.
 */
export function surfelField(data: Float32Array, solid: number, { still, across = 128, base }: { still?: ArrayLike<number>; across?: number; base?: DistanceField } = {}): DistanceField | undefined {
  const picked: number[] = []
  for (let i = 0; i < solid; i++) {
    const o = i * SURFEL_FLOATS
    if (!blocks(data, o)) continue
    if (still && !still[Math.round(data[o + 3]) & 255]) continue
    picked.push(o)
  }
  if (!picked.length) return base
  let min: [number, number, number], size: [number, number, number], cell: number
  if (base) ({ min, size, cell } = { min: [...base.min] as [number, number, number], size: [...base.size] as [number, number, number], cell: base.cell })
  else {
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]
    for (const o of picked) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], data[o + k]); hi[k] = Math.max(hi[k], data[o + k]) }
    cell = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / (across - 4)
    if (!(cell > 0) || !Number.isFinite(cell)) return undefined
    min = lo.map((v) => v - 2 * cell) as [number, number, number]
    size = [0, 1, 2].map((k) => Math.max(1, Math.min(across, Math.ceil((hi[k] - lo[k]) / cell) + 4))) as [number, number, number]
  }
  const [nx, ny, nz] = size, plane = nx * ny, FAR = 65535
  const d = new Uint16Array(nx * ny * nz).fill(FAR)
  const mark = (x: number, y: number, z: number) => {
    const i = Math.floor((x - min[0]) / cell), j = Math.floor((y - min[1]) / cell), k = Math.floor((z - min[2]) / cell)
    if (i >= 0 && j >= 0 && k >= 0 && i < nx && j < ny && k < nz) d[k * plane + j * nx + i] = 0
  }
  for (const o of picked) {
    const ul = Math.hypot(data[o + 4], data[o + 5], data[o + 6]), vl = Math.hypot(data[o + 8], data[o + 9], data[o + 10])
    // the disc reaches about one and a half of its axes: sampled finely enough that no cell it crosses is missed
    const nu = Math.min(8, Math.ceil((3 * ul) / cell)), nv = Math.min(8, Math.ceil((3 * vl) / cell))
    for (let a = -nu; a <= nu; a++) for (let b = -nv; b <= nv; b++) {
      const s = nu ? (1.5 * a) / nu : 0, t = nv ? (1.5 * b) / nv : 0
      if (s * s + t * t > 2.25) continue
      mark(data[o] + data[o + 4] * s + data[o + 8] * t, data[o + 1] + data[o + 5] * s + data[o + 9] * t, data[o + 2] + data[o + 6] * s + data[o + 10] * t)
    }
  }
  // two sweeps of the chamfer: a step across a face costs 3, across an edge 4, across a corner 5 (a cell is 3)
  const CAP = (FIELD_REACH + 2) * 3
  // the thirteen neighbors a sweep has already been past, as offsets and costs (the backward sweep takes them negated)
  const steps: [number, number, number, number][] = []
  for (let dz = -1; dz <= 0; dz++) for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (dz === 0 && (dy > 0 || (dy === 0 && dx >= 0))) continue
    const n = Math.abs(dx) + Math.abs(dy) + Math.abs(dz)
    steps.push([dx, dy, dz, n === 1 ? 3 : n === 2 ? 4 : 5])
  }
  const sweep = (way: 1 | -1) => {
    const offs = steps.map(([dx, dy, dz]) => (dz * plane + dy * nx + dx) * way), costs = steps.map((q) => q[3])
    const z0 = way > 0 ? 0 : nz - 1, y0 = way > 0 ? 0 : ny - 1, x0 = way > 0 ? 0 : nx - 1
    for (let z = z0; z >= 0 && z < nz; z += way) for (let y = y0; y >= 0 && y < ny; y += way) {
      const edge = z === z0 || y === 0 || y === ny - 1
      for (let x = x0; x >= 0 && x < nx; x += way) {
        const at = z * plane + y * nx + x
        let best = d[at]
        if (!best) continue
        if (!edge && x > 0 && x < nx - 1) {
          for (let q = 0; q < 13; q++) { const v = d[at + offs[q]] + costs[q]; if (v < best) best = v }
        } else {
          for (let q = 0; q < 13; q++) {
            const [dx, dy, dz] = steps[q], qx = x + dx * way, qy = y + dy * way, qz = z + dz * way
            if (qx < 0 || qy < 0 || qz < 0 || qx >= nx || qy >= ny || qz >= nz) continue
            const v = d[at + offs[q]] + costs[q]
            if (v < best) best = v
          }
        }
        d[at] = Math.min(best, CAP)
      }
    }
  }
  sweep(1)
  sweep(-1)
  const reach = base ? base.reach : FIELD_REACH * cell, out = base ? base.data.slice() : new Uint8Array(d.length).fill(255)
  for (let i = 0; i < d.length; i++) {
    // a marked cell's middle is on the surface; a neighbor's reads a quarter of a cell off it
    const dist = Math.max(0, d[i] / 3 - 0.75) * cell
    const v = dist >= reach ? 255 : Math.round((dist / reach) * 255)
    if (v < out[i]) out[i] = v
  }
  return { size, min, cell, reach, data: out, skin: SURFEL_SKIN }
}

/**
 * How many cells off the surface being lit a lamp's march through a field made from surfels passes over: a surfel's
 * cells are marked through its whole disc, so a surface reads as solid up to a cell or two over where it is drawn, and a
 * march that grazed it from closer shaded the surface with itself.
 */
const SURFEL_SKIN = 3.5

/**
 * Stand-ins for the moving things' lamp shadows: on each bone not `still` (every bone, when left out), a capsule along
 * the long way of the solid surfels it carries (their mean and their spread's main axis), a little thinner than they
 * are, so the thing does not shade itself. At most `most`, the biggest kept. `boneOf` names each surfel's bone where
 * the record's own byte cannot (a cut of more than 256 bones).
 */
export function fitStandIns(data: Float32Array, solid: number, { still, most = MAX_STAND_INS, boneOf }: { still?: ArrayLike<number>; most?: number; boneOf?: (surfel: number) => number } = {}): StandIn[] {
  const by = new Map<number, number[]>()
  for (let i = 0; i < solid; i++) {
    const o = i * SURFEL_FLOATS, bone = boneOf ? boneOf(i) : Math.round(data[o + 3]) & 255
    if (still?.[bone] || !blocks(data, o)) continue
    let list = by.get(bone)
    if (!list) by.set(bone, list = [])
    list.push(o)
  }
  const out: (StandIn & { size: number })[] = []
  for (const [bone, list] of by) {
    if (list.length < STAND_IN_LEAST) continue
    const n = list.length, m = [0, 0, 0]
    for (const o of list) for (let k = 0; k < 3; k++) m[k] += data[o + k] / n
    // the spread, and its main axis by a few rounds of power iteration
    const c = [0, 0, 0, 0, 0, 0] // xx xy xz yy yz zz
    for (const o of list) {
      const x = data[o] - m[0], y = data[o + 1] - m[1], z = data[o + 2] - m[2]
      c[0] += x * x; c[1] += x * y; c[2] += x * z; c[3] += y * y; c[4] += y * z; c[5] += z * z
    }
    let ax = [1, 0.7, 0.4]
    for (let r = 0; r < 24; r++) {
      const v = [c[0] * ax[0] + c[1] * ax[1] + c[2] * ax[2], c[1] * ax[0] + c[3] * ax[1] + c[4] * ax[2], c[2] * ax[0] + c[4] * ax[1] + c[5] * ax[2]]
      const l = Math.hypot(v[0], v[1], v[2])
      if (!(l > 1e-12)) break
      ax = v.map((e) => e / l)
    }
    const along: number[] = [], off: number[] = []
    for (const o of list) {
      const x = data[o] - m[0], y = data[o + 1] - m[1], z = data[o + 2] - m[2]
      const t = x * ax[0] + y * ax[1] + z * ax[2]
      along.push(t)
      off.push(Math.hypot(x - ax[0] * t, y - ax[1] * t, z - ax[2] * t))
    }
    along.sort((p, q) => p - q)
    off.sort((p, q) => p - q)
    // the thing's surface lies about its middle distance off the axis: the capsule a little inside it
    const r = off[Math.floor(n * 0.5)] * 0.8
    if (!(r > 0)) continue
    let t0 = along[Math.floor(n * 0.05)] + r * 0.5, t1 = along[Math.floor(n * 0.95)] - r * 0.5
    if (t1 < t0) t0 = t1 = (t0 + t1) / 2
    const a = [0, 1, 2].map((k) => m[k] + ax[k] * t0) as [number, number, number], b = [0, 1, 2].map((k) => m[k] + ax[k] * t1) as [number, number, number]
    out.push({ bone, a, b, r, size: r * r * (t1 - t0 + (4 / 3) * r) })
  }
  return out.sort((p, q) => q.size - p.size).slice(0, most).map(({ bone, a, b, r }) => ({ bone, a, b, r }))
}
