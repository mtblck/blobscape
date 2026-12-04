import { CAUSTIC_REACH } from '../caustics.ts'
import type { Built } from '../body.ts'
import { Skeleton, type Bone } from '../rig.ts'
import type { CompiledScene } from '../sceneDoc.ts'
import { clearGlass, surfaced, unlit, type Shape } from '../voxel.ts'
import { distanceField, fitStandIns, surfelField, surfelsOf, type DistanceField, type Dressing, type GlassPart, type StandIn, type WaterInfo } from './surfels.ts'
import type { WindowBeam } from './renderer.ts'
import { paintTable, type PaintTable } from './paint.ts'

/**
 * A scene cut for the pixel renderer: plain data, made once (in a worker, as a rule) and handed to a `PixelStage`.
 * Its big arrays can be moved between threads rather than copied (`pixelSceneBuffers`).
 */
export interface PixelScene {
  /** How many surfels there are. */
  count: number
  /** How many of them are solid surfaces: the first `solid`; the rest are glass. */
  solid: number
  /** The surfels' records. @internal */
  data: Float32Array
  /** How far the furthest surfel is from the origin, in the scene's units. */
  reach: number
  /**
   * How far about the origin the sun's shadow map reaches, where that is less than `reach`: a creature on a wide floor
   * keeps the map fitted to itself, so its shadow is crisp (what lies outside the map is in the sun). Left out, `reach`.
   */
  sunReach?: number
  /** The grid's spacing it was cut on, in the scene's units (blocks are whole cells of it). */
  spacing?: number
  /** The scene's bones in their rest pose. */
  bones: Bone[]
  /** The still shapes as a coarse grid of distances, which lamps' shadows are marched through. @internal */
  field?: DistanceField
  /** A byte a bone: 1 where the bone never moves (what stands on it can go into a distance field), 0 where it may. @internal */
  still?: Uint8Array
  /** Capsules riding the moving bones, which stand in for them in the lamps' shadows. @internal */
  standIns?: StandIn[]
  /** The parts' paints as programs the renderer works out a pixel at a time, and how many there are. @internal */
  paints?: Pick<PaintTable, 'data' | 'rows' | 'materials'>
  /** The scene's water, where it has some. @internal */
  water?: WaterInfo
  /** The windows the sun's beams show behind. */
  windows: WindowBeam[]
  /** How long the cut took, in seconds. */
  seconds: number
  /** A creature's skin: four bones, their weights and how the weights change across the skin, a record a surfel (creature.ts). @internal */
  skin?: Float32Array
  /** A creature's morph targets by surfel (creature.ts), each morph's name and how many targets it has. @internal */
  morphs?: { data: Float32Array; names: string[]; targets: number[] }
  /**
   * A creature's cut only (`cutPixelCreature`): which of the creature's blobs each surfel came from, by its index among
   * them (below 0 for a floor's tile: −1 less the tile's number, counted along x and then z), in the surfel table's order. A page that recolors blobs (a floor that burns) finds their
   * surfels by it and hands them to `PixelStage.recolorSurfels`. Placing or joining the cut leaves it out.
   */
  from?: Int32Array
}

/** What is cut: a builder of the scene's blobs at a spacing and, where it was written as a description, the compiled description. */
export interface PixelCutSource {
  /** The scene's blobs at a grid spacing. */
  make(spacing: number): Built
  /** The compiled description: its parts say what is glass, its shapes cast the lamps' shadows, and its water and windows are drawn. */
  compiled?: CompiledScene
  /** The scene's pose at a time: bones the pose never moves are the ones whose shapes stand still (and cast the lamps' shadows). */
  pose?(sk: Skeleton, t: number): void
  /** How long the scene's loop is, in seconds: `pose` is looked at across it. */
  loop?: number
}

/** How a scene is cut for the pixel renderer. */
export interface PixelCutOptions {
  /** The grid's spacing, in the scene's units: about half an art pixel or less. */
  spacing: number
  /** True (as a rule) cuts the scene with no light in its colors, for the stage to light; false keeps the description's baked light. */
  live?: boolean
}

/** How far a surfel's color must lie from its part's paint (the largest of the three channels, 0 to 1) to count as dressed at all, and to be kept whole. */
const DRESS_FROM = 0.03, DRESS_FULL = 0.12
/** A surfel this much darker than its paint (its brightness as a share of the paint's) is an ink mark, drawn as the paint times `INK_SHADE`. */
const INK_UNDER = 0.6, INK_SHADE = 0.7
/** Moments of the loop a bone is looked at to see whether it ever moves. */
const LOOKS = 12
const hexLinear = (h: string): [number, number, number] => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number]

/** Which bones the pose moves (a byte a bone), looked at across the loop; none where there is no pose. */
function movingBones(src: PixelCutSource, bones: Bone[]): Uint8Array {
  const moves = new Uint8Array(bones.length)
  if (src.pose) {
    const sk = new Skeleton(bones.map((b) => ({ ...b, head: [...b.head] as Bone['head'] })))
    for (let i = 0; i < LOOKS; i++) {
      src.pose(sk, (i / LOOKS) * (src.loop ?? 1))
      sk.update()
      for (let j = 0; j < bones.length; j++) {
        // a bone at rest carries its blobs nowhere: its skin matrix is the identity
        for (let k = 0; k < 16 && !moves[j]; k++) if (Math.abs(sk.matrix[j * 16 + k] - (k % 5 === 0 ? 1 : 0)) > 1e-4) moves[j] = 1
      }
    }
  }
  return moves
}

/** The shapes that stay put and stand in light's way: parts that neither glow nor are glass nor cast no shadow, on bones the pose never moves. */
function stillShapes(c: CompiledScene, spacing: number, bones: Bone[], moves: Uint8Array): Shape[] {
  const parts = c.spec(spacing).parts
  const at = new Map(bones.map((b, i) => [b.name, i]))
  return parts.filter((p) => !p.glow && !p.noShadow && !p.glass && (p.opacity ?? 1) >= 0.9 && !moves[at.get(p.bone) ?? 0]).map((p) => p.shape)
}

/** The scene's water for the renderer: its plan with the wet cells asked once each. A pool of lava or potion is drawn on the same grid, opaque (`WaterInfo.molten`). */
function waterOf(c: CompiledScene): WaterInfo | undefined {
  const w = c.water
  if (!w) return undefined
  const lava = w.lava, potion = w.potion
  const molten: WaterInfo['molten'] = lava ? { kind: 'lava', ramp: lava.ramp.map((v) => [v[0], v[1], v[2]] as [number, number, number]), glow: 1, full: 1 }
    : potion ? { kind: 'potion', ramp: potion.ramp.map((v) => [v[0], v[1], v[2]] as [number, number, number]), glow: potion.glow, full: (potion.dome * 3) / (potion.pop * potion.pop) } : undefined
  const wet = new Uint8Array(w.nx * w.nz)
  for (let z = 0; z < w.nz; z++) for (let x = 0; x < w.nx; x++) if (w.wet(w.x0 + (x + 0.5) * w.cell, w.z0 + (z + 0.5) * w.cell)) wet[z * w.nx + x] = 255
  // the lowest ground under the water, asked every few cells: where the water stops when it is seen from the side
  let floor = w.level
  const every = Math.max(1, Math.round(Math.max(w.nx, w.nz) / 40))
  for (let z = 0; z < w.nz; z += every) for (let x = 0; x < w.nx; x += every) {
    if (wet[z * w.nx + x]) floor = Math.min(floor, c.ground(w.x0 + (x + 0.5) * w.cell, w.z0 + (z + 0.5) * w.cell, w.level + w.cell, w.level - 4))
  }
  if (!Number.isFinite(floor)) floor = w.level - 4
  return {
    level: w.level, floor, x0: w.x0, z0: w.z0, nx: w.nx, nz: w.nz, cell: w.cell, speed: w.speed, damping: w.damping, ripple: w.ripple, splash: { ...w.splash },
    body: [...w.body] as WaterInfo['body'], sky: [...w.sky] as WaterInfo['sky'], horizon: [...w.horizon] as WaterInfo['horizon'], wet,
    bodies: w.bodies.map((b) => ({ bone: b.bone, at: [...b.at] as [number, number, number], r: b.r })),
    ...(w.caustics && !molten ? { glints: { strength: w.caustics.strength ?? 1, reach: w.caustics.reach ?? CAUSTIC_REACH } } : {}),
    ...(w.shore !== undefined ? { shore: w.shore } : {}),
    ...(w.mirror ? { mirror: { ...w.mirror } } : {}),
    ...(molten ? { molten } : {}),
  }
}

/**
 * Cuts a scene for the pixel renderer: its blobs as surfels (glass after the solid ones, each turned to face out of its
 * part), its bones, and from a compiled description the distance field, the water and the windows. Slow (seconds):
 * run it in a worker and hand the result over with `pixelSceneBuffers`.
 */
export function cutPixelScene(src: PixelCutSource, { spacing, live = true }: PixelCutOptions): PixelScene {
  const from = performance.now(), c = src.compiled
  // glass is drawn see-through by the stage, under either light: its parts keep their own paint, and say which way is out
  const glass = new Map<number, GlassPart>()
  c?.spec(spacing).parts.forEach((p, i) => { if (p.glass) glass.set(i, { see: p.glass.see ?? 0.6, mirror: p.glass.mirror ?? 0.3, sdf: p.shape.sdf }) })
  const built = surfaced(() => clearGlass(() => (live ? unlit(() => src.make(spacing)) : src.make(spacing))))
  // a part whose glow only keeps its color is lit as any surface here, and gives no light
  if (c && live && built.glow && built.partOf) for (let i = 0; i < built.glow.length; i++) if (c.paints[built.partOf[i]]?.keeps) built.glow[i] = 0
  // paint is worked out a pixel at a time only where the stage lights the scene: baked colors are paint and light together
  const paints = c && live ? paintTable(c.paints) : undefined
  // what rides on each painted surfel: where the cutter dressed it (ink, the scene's cover), its own color differs from
  // its part's paint there and is kept; and which side of a `near` paint it lies on
  const parts = c?.spec(spacing).parts
  const dressing: Dressing | undefined = c && parts && ((part, at, facing, color) => {
    const src = c.paints[part], p = parts[part]
    let dress = 0
    if (src?.dressed && p) {
      const own = typeof p.color === 'function' ? p.color(at, facing) : p.color
      const off = Math.max(Math.abs(own[0] - color[0]), Math.abs(own[1] - color[1]), Math.abs(own[2] - color[2]))
      const t = Math.max(0, Math.min(1, (off - DRESS_FROM) / (DRESS_FULL - DRESS_FROM)))
      dress = t * t * (3 - 2 * t)
      // an ink mark is the part's own paint much darker in every channel: it rides as a shade of the paint worked out at
      // each pixel (1 + the shade), not as the cutter's near black
      const lum = (v: readonly number[]) => 0.3 * v[0] + 0.59 * v[1] + 0.11 * v[2]
      if (dress > 0.5 && color[0] <= own[0] + 0.02 && color[1] <= own[1] + 0.02 && color[2] <= own[2] + 0.02 && lum(color) < INK_UNDER * lum(own)) dress = 1 + INK_SHADE
    }
    return { dress, near: !!src?.near?.(at) }
  })
  const shadowless = new Set<number>()
  parts?.forEach((p, i) => { if (p.noShadow) shadowless.add(i) })
  const s = surfelsOf(built, glass, paints?.materialOf, dressing, shadowless)
  const bones = built.skeleton.bones.map((b) => ({ ...b, head: [...b.head] as Bone['head'] }))
  // what never moves: bones a pose leaves alone, or the one bone of a thing with no pose (a scan, a still model); a
  // thing with bones and no pose of its own (a creature set down in Scene Creator) is taken as moving
  const moves = src.pose ? movingBones(src, bones) : new Uint8Array(bones.length).fill(bones.length === 1 ? 0 : 1)
  const still = moves.map((m) => 1 - m)
  // the lamps' shadows: from the description's still shapes, or where there are none from the still surfels; the
  // moving things by stand-ins that ride their bones
  const field = live ? (c ? distanceField(stillShapes(c, spacing, bones, moves)) : surfelField(s.data, s.solid, { still })) : undefined
  return {
    count: s.count, solid: s.solid, data: s.data, reach: s.reach, spacing, bones, still,
    field,
    standIns: live ? fitStandIns(s.data, s.solid, { still }) : undefined,
    paints: paints && paints.materials > 0 ? { data: paints.data, rows: paints.rows, materials: paints.materials } : undefined,
    water: c ? waterOf(c) : undefined,
    windows: (c?.windows ?? []).map((w) => ({ at: [...w.at], half: [...w.half] as [number, number], facing: w.facing, floor: w.floor ?? 0, color: hexLinear(w.color), seen: w.seen ?? 0.5 })),
    seconds: (performance.now() - from) / 1000,
  }
}

/**
 * A pond a page works out for itself (water.ts `Water`, stepped on the page, moved by whatever wades through it), to lay
 * on a cut that has no water of its own. Lengths are in the scene's units; colors are linear.
 */
export interface PixelPond {
  /** The grid's corner along x. */
  x0: number
  /** The grid's corner along z. */
  z0: number
  /** Cells along x. */
  nx: number
  /** Cells along z. */
  nz: number
  /** A cell's side. */
  cell: number
  /** The height its still surface stands at. */
  level: number
  /** The height of its lowest bed: seen from the side, the water lies between this and its level. */
  floor: number
  /** Not 0 where a cell holds water, a number a cell, x fastest. */
  wet: ArrayLike<number>
  /** How fast a ring travels, units a second (a tap's rings, which the stage steps itself). */
  speed?: number
  /** The share of its motion the water loses a second (a tap's rings). */
  damping?: number
  /** How many times steeper than it is the surface is drawn: ripples a few millimeters high hardly show at their true slope. */
  ripple?: number
  /** A tap's mark: its half width and depth. */
  splash?: { r: number; depth: number }
  /** The water's own color. */
  body?: [number, number, number]
  /** The sky it mirrors overhead. */
  sky?: [number, number, number]
  /** The sky it mirrors low down. */
  horizon?: [number, number, number]
}

/**
 * A cut with a pond laid on it that the page steps itself: hand its heights to the stage each frame with
 * `PixelStage.setWaterField` (a height a cell over `level`, on this grid), and the stage draws its surface, what lies
 * under it and what it mirrors. Any water the cut had is replaced. The cut handed in is left as it was.
 */
export function withPixelWater(scene: PixelScene, pond: PixelPond): PixelScene {
  const wet = new Uint8Array(pond.nx * pond.nz)
  for (let i = 0; i < wet.length; i++) wet[i] = pond.wet[i] ? 255 : 0
  const water: WaterInfo = {
    level: pond.level, floor: Math.min(pond.floor, pond.level), x0: pond.x0, z0: pond.z0, nx: pond.nx, nz: pond.nz, cell: pond.cell,
    speed: pond.speed ?? 0.8, damping: pond.damping ?? 0.55, ripple: pond.ripple ?? 1, splash: pond.splash ?? { r: pond.cell * 1.5, depth: pond.cell * 0.25 },
    body: pond.body ?? [0.012, 0.085, 0.075], sky: pond.sky ?? [0.012, 0.02, 0.035], horizon: pond.horizon ?? [0.07, 0.11, 0.15],
    wet, bodies: [],
  }
  return { ...scene, water }
}

/** The buffers of a cut scene to move, not copy, when it is posted from a worker. */
export function pixelSceneBuffers(s: PixelScene): ArrayBuffer[] {
  return [s.data.buffer as ArrayBuffer, ...(s.skin ? [s.skin.buffer as ArrayBuffer] : []), ...(s.morphs ? [s.morphs.data.buffer as ArrayBuffer] : []), ...(s.paints ? [s.paints.data.buffer as ArrayBuffer] : []), ...(s.field ? [s.field.data.buffer as ArrayBuffer] : []), ...(s.water ? [s.water.wet.buffer as ArrayBuffer] : []), ...(s.from ? [s.from.buffer as ArrayBuffer] : [])]
}
