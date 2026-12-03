import { Blobs, quatFacing } from '../../splat-core/blobs.ts'
import type { Creature } from '../../splat-engine/body.ts'
import { Skeleton, emptySkin, setWeights, type Bone } from '../../splat-engine/rig.ts'
import { cutPixelCreature, type LooseActor, type PixelCreature, type PixelLamp, type PixelScene, type Vec3 } from '../../splat-engine/pixel/index.ts'
import { Dungeon } from './dungeon.ts'
import { HALF, KINDS, PILLARS, type Difficulty, type GameEvent, type Input } from './game.ts'
import { TORCHES, WALL_H } from './hall.ts'
import { ELF_BONES } from '../../splat-engine/zoo/elf.ts'
import { Impact } from './impact.ts'

/**
 * Dungeon Run on the pixel renderer (DungeonNext.tsx), without the drawing. Every actor of the game's `Dungeon` that is
 * a solid thing (the hero, the floor, the walls with the torches' iron, the pillars, every pooled slime with its shards,
 * the crates, urns and barrels with their pieces) is joined into one body and cut once with `cutPixelCreature`; its pose
 * is copied from the dungeon's own skeletons each frame. What glows and comes and goes (the torches' flames, the bolts,
 * the flames and ice on the floor, flames on burning bodies, steam) is drawn as loose things over it. The floor, walls
 * and pillars are recolored as they burn and freeze (`PixelStage.recolor`, by the cut's `from`).
 *
 * The body has some 620 bones, past the 256 a surfel's own record names, so it gives them in full (`joints`). The walls
 * are four bones, one a side, so a flat view from above can take away the ones between it and the hall.
 */

/** Detail: how many blobs the dungeon is built with, as its `Dungeon` options' `detail` (1 is about 190,000). */
export const DUNGEON_DETAIL = [
  { id: 'light', label: 'Light', detail: 0.35 },
  { id: 'full', label: 'Full', detail: 1 },
  { id: 'fine', label: 'Fine', detail: 1.8 },
] as const
export type DungeonDetailId = (typeof DUNGEON_DETAIL)[number]['id']

/** The four walls, each the side whose way out is `n`; a wall stands `HALF` out that way. */
export const SIDES: { name: string; n: [number, number] }[] = [
  { name: 'north', n: [0, 1] }, { name: 'south', n: [0, -1] }, { name: 'east', n: [1, 0] }, { name: 'west', n: [-1, 0] },
]
/** Which wall a point is nearest. */
export function sideOf(x: number, z: number): number {
  let best = 0, near = Infinity
  SIDES.forEach((s, i) => { const d = HALF - (x * s.n[0] + z * s.n[1]); if (d < near) { near = d; best = i } })
  return best
}

/** The heaviest of blob i's four bones. */
const heaviest = (c: Creature, i: number) => {
  let b = 0
  for (let k = 1; k < 4; k++) if (c.skin.weights[i * 4 + k] > c.skin.weights[i * 4 + b]) b = k
  return c.skin.joints[i * 4 + b]
}

/** The blobs of `c` that `keep` passes, with their skin. */
function subset(c: Creature, keep: (i: number) => boolean): { blobs: Blobs; skin: Creature['skin']; from: number[] } {
  const from: number[] = []
  for (let i = 0; i < c.blobs.count; i++) if (keep(i)) from.push(i)
  const blobs = new Blobs(from.length), skin = emptySkin(from.length)
  from.forEach((i, j) => {
    blobs.push(c.blobs.get(i))
    for (let q = 0; q < 4; q++) { skin.joints[j * 4 + q] = c.skin.joints[i * 4 + q]; skin.weights[j * 4 + q] = c.skin.weights[i * 4 + q] }
  })
  return { blobs, skin, from }
}

/**
 * The walls and the torches' iron as one actor of four still bones, one a side: the walls' blobs first and in their own
 * order (so the climbing frost and fire recolor them by index), then each torch's bracket and cup on its wall's bone.
 */
export function hallWalls(d: Dungeon): Creature {
  const iron = subset(d.torches, (i) => heaviest(d.torches, i) === 0)
  const w = d.walls.blobs, n = w.count + iron.blobs.count
  const blobs = new Blobs(n), skin = emptySkin(n)
  for (let i = 0; i < w.count; i++) blobs.push(w.get(i))
  for (let i = 0; i < iron.blobs.count; i++) blobs.push(iron.blobs.get(i))
  for (let i = 0; i < n; i++) setWeights(skin, i, [[sideOf(blobs.center[i * 3], blobs.center[i * 3 + 2]), 1]])
  const skeleton = new Skeleton(SIDES.map((s): Bone => ({ name: `wall-${s.name}`, parent: -1, head: [0, 0, 0] })))
  return { blobs, skin, skeleton }
}

/** The pillars' tops (their own color, a little lifted as the hall's stone is for live light). */
const TOP: Vec3 = [0.62, 0.6, 0.57]
/**
 * The pillars with a lid on each: built to be seen from inside the hall, their tops were open, and from above a pillar
 * read as an empty tube. The pillars' own blobs come first and in their own order (the climbing frost recolors them).
 */
export function lidded(pillars: Creature): Creature {
  const p = pillars.blobs, lids: Vec3[] = []
  const step = 0.07
  for (const pl of PILLARS) {
    const R = pl.r + 0.13
    for (let z = -R; z <= R; z += step) for (let x = -R; x <= R; x += step) if (Math.hypot(x, z) < R - step * 0.3) lids.push([pl.x + x, WALL_H, pl.z + z])
  }
  const n = p.count + lids.length, blobs = new Blobs(n), skin = emptySkin(n)
  for (let i = 0; i < p.count; i++) blobs.push(p.get(i))
  const up = quatFacing([0, 1, 0])
  for (const at of lids) blobs.push({ center: at, scale: [step * 0.75, step * 0.75, step * 0.1], quat: up, color: TOP, opacity: 0.98 })
  for (let i = 0; i < n; i++) setWeights(skin, i, [[0, 1]])
  return { blobs, skin, skeleton: pillars.skeleton }
}

/** What is cut, in order: an actor of the dungeon, or the walls (`hallWalls`, posed by `cutAway` alone). */
export type Slot = Creature | 'walls'
/** The cut's actors, in the body's order: hero, floor, walls, pillars, every slime of the pools, the props. */
export function slotsOf(d: Dungeon): Slot[] {
  return [d.hero, d.floor, 'walls', d.pillars, ...KINDS.flatMap((k) => d.slimes[k]), ...d.props]
}
/** Where in the body the walls' slot is, and the floor's and the pillars'. */
export const FLOOR_SLOT = 1, WALLS_SLOT = 2, PILLARS_SLOT = 3
const bonesOf = (s: Slot) => (s === 'walls' ? SIDES.length : s.skeleton.bones.length)

/** Where each slot's bones start among the body's. */
export function firstBones(d: Dungeon): number[] {
  let at = 0
  return slotsOf(d).map((s) => { const from = at; at += bonesOf(s); return from })
}

/** The dungeon's solid things as one body: bones `<k>/<name>` one slot after another, blobs and skins likewise, what glows (the orb) marked. */
export interface DungeonBody extends PixelCreature {
  /** Where each slot's bones start. */
  first: number[]
  /** Where each slot's blobs start. */
  blobFirst: number[]
}

export function dungeonBody(d: Dungeon): DungeonBody {
  const slots = slotsOf(d), actors = slots.map((s) => (s === 'walls' ? hallWalls(d) : s === d.pillars ? lidded(s) : s))
  const n = actors.reduce((s, a) => s + a.blobs.count, 0)
  const blobs = new Blobs(n)
  const joints = new Uint16Array(n * 4), weights = new Float32Array(n * 4), partOf = new Uint16Array(n), glow = new Uint8Array(n)
  const bones: Bone[] = [], first = firstBones(d), blobFirst: number[] = []
  const orb = d.hero.skeleton.index('orb')
  let at = 0
  actors.forEach((a, k) => {
    const b = a.blobs, c = b.count, base = first[k]
    blobFirst.push(at)
    for (const bone of a.skeleton.bones) bones.push({ ...bone, name: `${k}/${bone.name}`, parent: bone.parent < 0 ? -1 : bone.parent + base, head: [...bone.head] as Vec3, tail: bone.tail && ([...bone.tail] as Vec3) })
    blobs.center.set(b.center.subarray(0, c * 3), at * 3)
    blobs.scale.set(b.scale.subarray(0, c * 3), at * 3)
    blobs.quat.set(b.quat.subarray(0, c * 4), at * 4)
    blobs.color.set(b.color.subarray(0, c * 3), at * 3)
    blobs.opacity.set(b.opacity.subarray(0, c), at)
    for (let i = 0; i < c * 4; i++) { joints[at * 4 + i] = a.skin.joints[i] + base; weights[at * 4 + i] = a.skin.weights[i] }
    // each actor a part of its own: lines between things, and the skin's stretch looks for neighbors within one rig
    for (let i = 0; i < c; i++) partOf[at + i] = k
    if (a === d.hero) for (let i = 0; i < c; i++) if (heaviest(a, i) === orb) glow[at + i] = 255
    at += c
  })
  blobs.count = n
  const skin = { joints: Uint8Array.from(joints, (j) => j & 255), weights }
  return { blobs, skin, skeleton: new Skeleton(bones), partOf, glow, joints, first, blobFirst }
}

/**
 * The floor under the flagstones (sRGB), which shows where their discs leave a gap: a stone gray, since hard discs leave
 * gaps that the old page's soft blobs blended over, and a dark floor there read as black cracks everywhere.
 */
export const UNDERFLOOR: Vec3 = [0.34, 0.32, 0.3]

/** The dungeon cut for the pixel renderer, and where the floor's, the walls' and the pillars' blobs start in its body. */
export interface DungeonCut { scene: PixelScene; blobFirst: number[]; detail: number }

/** What the cut worker is asked: a detail and the hero's look, and at most how many surfels (a phone's budget), with a number for the answer. */
export interface DungeonCutJob { id: number; detail: number; look: string; most?: number }

/**
 * Cuts the dungeon: built with live light (the stone's own colors, for the stage's lamps), its solid things joined and
 * cut over a dark underfloor, the floor's, walls' and pillars' bones marked still so their surfels cast the lamps' shadows.
 */
export function cutDungeon(detail: number, look: string): DungeonCut {
  let body: DungeonBody | undefined
  // built inside the cut, so the hero is made with no light in its colors as every creature on the renderer is
  const make = () => (body = dungeonBody(new Dungeon({ detail, look, difficulty: 'normal', light: 'live' })))
  const scene = cutPixelCreature(make, { floor: { half: HALF, colors: [UNDERFLOOR, UNDERFLOOR], y: -0.02 }, still: stillBones() })
  return { scene, blobFirst: body!.blobFirst, detail }
}

/** The hero's bones: the elf's and two more, the sword's and the orb's (hero.ts). */
export const HERO_BONES = ELF_BONES.length + 2
/** A byte a bone of the body, 1 for the floor's, the walls' and the pillars' (the bones never move), which cast the lamps' shadows. */
export function stillBones(): Uint8Array {
  const still = new Uint8Array(HERO_BONES + 1 + SIDES.length + 1)
  still.fill(1, HERO_BONES)
  return still
}

/**
 * Cuts the dungeon within `most` surfels: cut as asked, and once more with fewer blobs where that came out over (the
 * blob counts follow the detail about evenly), which a phone needs.
 */
export function cutDungeonWithin(detail: number, look: string, most = Infinity): DungeonCut {
  const c = cutDungeon(detail, look)
  if (c.scene.count <= most) return c
  return cutDungeon(Math.max(0.1, detail * (most / c.scene.count) * 0.95), look)
}

/**
 * Copies the dungeon's pose onto the cut's skeleton: each actor's bones as they are posed, its `place` and the root's
 * `rootScale` folded into its root bones; the walls stand as built (whole, until `cutAway` takes some away).
 */
export function copyDungeonPose(d: Dungeon, sk: Skeleton, first: readonly number[]) {
  slotsOf(d).forEach((slot, k) => {
    const base = first[k]
    if (slot === 'walls') {
      for (let i = 0; i < SIDES.length; i++) {
        const b = base + i
        sk.rotation.set([0, 0, 0, 1], b * 4)
        sk.offset.fill(0, b * 3, b * 3 + 3)
        sk.size[b] = 1
        sk.gone[b] = 0
        sk.lift[b] = 0
      }
      return
    }
    const s = slot.skeleton, count = s.bones.length
    sk.rotation.set(s.rotation.subarray(0, count * 4), base * 4)
    sk.offset.set(s.offset.subarray(0, count * 3), base * 3)
    sk.size.set(s.size.subarray(0, count), base)
    sk.gone.set(s.gone.subarray(0, count), base)
    sk.lift.set(s.lift.subarray(0, count), base)
    for (let i = 0; i < count; i++) {
      if (s.bones[i].parent >= 0) continue
      for (let c = 0; c < 3; c++) sk.offset[(base + i) * 3 + c] += s.place[c]
      if (i === 0) sk.size[base] *= s.rootScale
    }
  })
  sk.rootScale = 1
  sk.place.fill(0)
}

/** The walls a view from `eye` looks through from outside: each of `SIDES`, true where it should be taken away. */
export function wallsAway(eye: readonly number[]): boolean[] {
  return SIDES.map((s) => eye[0] * s.n[0] + eye[2] * s.n[1] > HALF)
}

/**
 * Takes away the walls between a view from `eye` and the hall (their bones sized to nothing), and puts out the torches'
 * flames on those walls (on the dungeon's own torches, drawn loose). Returns which were taken away.
 */
export function cutAway(d: Dungeon, sk: Skeleton, first: readonly number[], eye: readonly number[] | undefined): boolean[] {
  const away = eye ? wallsAway(eye) : SIDES.map(() => false)
  away.forEach((a, i) => { if (a) sk.size[first[WALLS_SLOT] + i] = 0 })
  if (away.some((a) => a)) {
    const t = d.torches.skeleton
    TORCHES.forEach((p, i) => { if (away[sideOf(p[0], p[2])]) t.size[i + 1] = 0 })
    t.update()
  }
  return away
}

/**
 * A loose thing: the blobs of `c` at least `least` opaque (a flame's or a bolt's soft halo, drawn hard, was a ball of
 * light far bigger than the flame), drawn `grow` times their size, all glowing `by` (0 to 255). It rides `c`'s skeleton.
 */
function loose(c: Creature, by: number, { least = LOOSE_LEAST, grow = FLAME_GROW, keep = (_i: number): boolean => true } = {}): LooseActor {
  const s = subset(c, (i) => c.blobs.opacity[i] >= least && keep(i))
  return { blobs: s.blobs, skin: s.skin, skeleton: c.skeleton, glow: new Uint8Array(s.blobs.count).fill(by), grow }
}
/** Loose blobs fainter than this are left out (halos). */
const LOOSE_LEAST = 0.3
/**
 * How large the flames' and bolts' blobs are drawn: they were made to be soft splats, and drawn whole and hard to their
 * full reach a flame was a blob of light (as the candles in Wading Pond were).
 */
export const FLAME_GROW = 0.5

/**
 * What is drawn loose over the cut, in its own colors where its bones stand: the torches' flames, every bolt, the
 * floor's flames and ice, flames on burning bodies, and steam. Each rides the dungeon's own actor's skeleton, so posing
 * the dungeon moves them.
 */
export function looseOf(d: Dungeon): LooseActor[] {
  return [
    loose(d.torches, 255, { keep: (i) => heaviest(d.torches, i) !== 0 }),
    ...[...d.bolts.fire, ...d.bolts.frost].map((b) => loose(b, 255)),
    loose(d.blaze, 255), loose(d.bodyFlames, 255),
    loose(d.ice, ICE_GLOW, { grow: 0.8, least: 0.5 }),
    loose(d.steam, STEAM_GLOW, { least: 0, grow: 1 }),
  ]
}
/** How much the ice on the floor and the steam keep their own colors in the hall's dark (0 to 255). */
export const ICE_GLOW = 50, STEAM_GLOW = 90

/** The dungeon's live lights as the stage's lamps (the eight torches, the orb, bolts, bursts, fire and ice, eased; at most sixteen). */
export function dungeonLamps(d: Dungeon): PixelLamp[] {
  return d.lights().map((l) => ({ position: [l.position[0], l.position[1], l.position[2]], color: [l.color[0], l.color[1], l.color[2]], range: l.range }))
}

/**
 * Which of the cut's surfels stand for which of the floor's, the walls' and the pillars' blobs, so the stage can take
 * their colors again as the ground burns and freezes: for each, the surfels and the blob of that actor each came from.
 */
export interface PaintMap { surfels: Int32Array; blobs: Int32Array }
export function paintMaps(scene: PixelScene, blobFirst: readonly number[], counts: readonly number[]): PaintMap[] {
  const slots = [FLOOR_SLOT, WALLS_SLOT, PILLARS_SLOT]
  const from = scene.from!
  return slots.map((slot, k) => {
    const lo = blobFirst[slot], hi = lo + counts[k]
    const s: number[] = [], b: number[] = []
    for (let i = 0; i < from.length; i++) if (from[i] >= lo && from[i] < hi) { s.push(i); b.push(from[i] - lo) }
    return { surfels: Int32Array.from(s), blobs: Int32Array.from(b) }
  })
}
/** The colors of a map's surfels from their actor's blobs (sRGB, three a surfel). */
export function paintColors(m: PaintMap, color: ArrayLike<number>, out = new Float32Array(m.surfels.length * 3)): Float32Array {
  for (let j = 0; j < m.blobs.length; j++) { const i = m.blobs[j] * 3; out[j * 3] = color[i]; out[j * 3 + 1] = color[i + 1]; out[j * 3 + 2] = color[i + 2] }
  return out
}

/** The four buttons: a tap counts in the next step even when let go before it. */
export type Act = 'swing' | 'cast' | 'frost' | 'dodge'

/**
 * The fight's own clock: hit stop and shake from the blows that land (impact.ts), taps that last until the next step,
 * and the dungeon stepped and posed. `calm` (reduced motion) never shakes.
 */
export class DungeonClock {
  readonly d: Dungeon
  readonly impact: Impact
  private taps: Record<Act, boolean> = { swing: false, cast: false, frost: false, dodge: false }
  constructor(d: Dungeon, calm = false) {
    this.d = d
    this.impact = new Impact(calm)
  }
  /** A tap of a button or key. */
  tap(what: Act) { this.taps[what] = true }
  /** Runs `dt` seconds with `input` (held buttons in it): none of it while a blow holds the fight. Returns what happened. */
  step(dt: number, input: Input): GameEvent[] {
    const run = this.impact.pass(dt)
    if (dt > 0 && run <= 0) return []
    const t = this.taps, all: Input = { ...input, swing: input.swing || t.swing, cast: input.cast || t.cast, frost: input.frost || t.frost, dodge: input.dodge || t.dodge }
    this.taps = { swing: false, cast: false, frost: false, dodge: false }
    this.d.update(run, all)
    const events = this.d.game.events
    if (events.length) this.impact.add(events)
    return events
  }
  /** Where the camera stands off, from the shake. */
  shake(): Vec3 { return this.impact.offset() }
}

/** How fast the view catches up with the hero, a second, how far ahead of it it looks and at what height, meters. */
export const FOLLOW = 4, LEAD = 0.7, LOOK_UP = 0.7
/** Where the flat view looks for the hero: a little ahead of it, about its middle, kept within the hall. */
export function heroLookAt(h: { x: number; z: number; heading: number }): Vec3 {
  const lim = HALF - 1.5
  const c = (v: number) => Math.max(-lim, Math.min(lim, v))
  return [c(h.x + Math.sin(h.heading) * LEAD), LOOK_UP, c(h.z + Math.cos(h.heading) * LEAD)]
}

/** Keeps a chase view's eye inside the hall, so no wall comes between it and the hero (as the old page's camera). */
export function keptInside<T extends { eye: Vec3 }>(c: T): T {
  const lim = HALF - 0.3
  return { ...c, eye: [Math.max(-lim, Math.min(lim, c.eye[0])), c.eye[1], Math.max(-lim, Math.min(lim, c.eye[2]))] }
}

export type { Difficulty }
