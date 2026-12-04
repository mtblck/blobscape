import { Blobs, quatFacing } from '../../splat-core/blobs.ts'
import type { Creature } from '../../splat-engine/body.ts'
import { Skeleton, emptySkin, setWeights, type Bone } from '../../splat-engine/rig.ts'
import { cutPixelCreature, type LooseActor, type PixelFace, type PixelCreature, type PixelLamp, type PixelScene, type Vec3 } from '../../splat-engine/pixel/index.ts'
import { Dungeon } from './dungeon.ts'
import { HALF, KINDS, PILLARS, type Difficulty, type GameEvent, type Input } from './game.ts'
import { SLAB, TORCHES, WALL_H, flagstone, slabTiles, wallTiles } from './hall.ts'
import { climbCells, paintClimb, paintFloor } from './elements.ts'
import type { Ground } from './ground.ts'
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
 * The walls' slot: four still bones, one a side, with each torch's bracket and cup on its wall's bone. The walls
 * themselves are not blobs here: the cut lays them as square tiles on these bones (`cutDungeon`).
 */
export function hallWalls(d: Dungeon): Creature {
  const iron = subset(d.torches, (i) => heaviest(d.torches, i) === 0)
  const n = iron.blobs.count
  const blobs = new Blobs(n), skin = emptySkin(n)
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

/**
 * The mortar between the walls' bricks and the pillars' drums is scattered near-black blobs, which soft blobs blended
 * into thin dark lines and hard discs draw as black specks all over the stone (as they did the floor's): a blob darker
 * than `MORTAR_UNDER` in every channel is mortar, and is drawn `MORTAR_LIFT` times as light, a shade of the stone.
 */
export const MORTAR_UNDER = 0.2, MORTAR_LIFT = 2.5
const mortars = new WeakMap<Blobs, Uint8Array>()
/** Which of an actor's blobs are mortar (a byte each), told from their colors the first time it is asked, before anything burns. */
export function mortarOf(b: Blobs): Uint8Array {
  let m = mortars.get(b)
  if (!m) {
    m = new Uint8Array(b.count)
    for (let i = 0; i < b.count; i++) m[i] = Math.max(b.color[i * 3], b.color[i * 3 + 1], b.color[i * 3 + 2]) < MORTAR_UNDER ? 1 : 0
    mortars.set(b, m)
  }
  return m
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
  // the floor's own blobs are left out: the cut lays the flagstones as square tiles (`cutDungeon`), its bone kept so the slots stay as they are
  const slots = slotsOf(d), actors = slots.map((s) => (s === 'walls' ? hallWalls(d) : s === d.pillars ? lidded(s) : s === d.floor ? { ...s, blobs: new Blobs(0) } : s))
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
    if (slots[k] === d.pillars) {
      const own = d.pillars.blobs, m = mortarOf(own)
      for (let i = 0; i < own.count; i++) if (m[i]) for (let j = 0; j < 3; j++) blobs.color[(at + i) * 3 + j] = Math.min(1, blobs.color[(at + i) * 3 + j] * MORTAR_LIFT)
    }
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

/** The dungeon cut for the pixel renderer, and where the floor's, the walls' and the pillars' blobs start in its body. */
export interface DungeonCut {
  scene: PixelScene; blobFirst: number[]; detail: number
  /** How many tiles the floor is, and the walls after them (in `PixelScene.from`, tile `k` is −1 − `k`); the ceiling's follow. */
  tiles: { floor: number; walls: number }
}
/** The ceiling's stone (sRGB), and its slabs' side, meters. */
const CEILING: Vec3 = [0.3, 0.28, 0.27], CEILING_SLAB = 0.7

/** What the cut worker is asked: a detail and the hero's look, and at most how many surfels (a phone's budget), with a number for the answer. */
export interface DungeonCutJob { id: number; detail: number; look: string; most?: number }

/**
 * Cuts the dungeon: built with live light (the stone's own colors, for the stage's lamps), its solid things joined and
 * cut over a floor of flagstones laid as square tiles (hall.ts `flagstone`; Matt, 2026-12-03: "the floor specks need to
 * be cleaned up": the floor's own scattered blobs, drawn as hard discs, left its dark grout as specks), the walls' and
 * pillars' bones marked still so their surfels cast the lamps' shadows. The walls are tiles too (hall.ts `wallTiles`,
 * each on its wall's bone, so a wall is still taken away whole), and so is a ceiling: plain slabs that face down, so the
 * view from above never sees them and the chase view has stone over the walls where it had the dark.
 */
export function cutDungeon(detail: number, look: string): DungeonCut {
  let body: DungeonBody | undefined
  // built inside the cut, so the hero is made with no light in its colors as every creature on the renderer is
  // which bones cast the lamps' shadows is known once the dungeon is made, which is inside the cut
  const casts = new Uint8Array(2048)
  const make = () => {
    const d = new Dungeon({ detail, look, difficulty: 'normal', light: 'live' })
    casts.set(dungeonCasts(d))
    return (body = dungeonBody(d))
  }
  const n = slabTiles(detail)
  // the walls' bones are the walls' slot's, one a side: known before the body is made, since the hero's bones never change
  const wallBone = HERO_BONES + 1
  const walls = wallTiles(detail).map((t): PixelFace => {
    // up the wall and along it, so their cross is the way into the hall
    const v: Vec3 = [0, t.half, 0], u: Vec3 = [t.n[2] * t.half, 0, -t.n[0] * t.half]
    return { at: t.at, u, v, color: t.color, bone: wallBone + sideOf(t.at[0], t.at[2]) }
  })
  const lid: PixelFace[] = [], across = Math.ceil((2 * HALF) / CEILING_SLAB), h = CEILING_SLAB / 2
  for (let zi = 0; zi < across; zi++) for (let xi = 0; xi < across; xi++) {
    const k = 0.85 + (((xi * 7 + zi * 13) % 5) / 4) * 0.3
    lid.push({ at: [-HALF + (xi + 0.5) * CEILING_SLAB, WALL_H, -HALF + (zi + 0.5) * CEILING_SLAB], u: [h, 0, 0], v: [0, 0, h], color: [CEILING[0] * k, CEILING[1] * k, CEILING[2] * k] })
  }
  const scene = cutPixelCreature(make, { floor: { half: HALF, tile: SLAB / n, colorAt: (x, z, xi, zi) => flagstone(x, z, xi, zi, n) }, faces: [...walls, ...lid], still: stillBones(), casts })
  let floor = 0
  for (const f of scene.from!) if (f < 0) floor++
  return { scene, blobFirst: body!.blobFirst, detail, tiles: { floor: floor - walls.length - lid.length, walls: walls.length } }
}

/**
 * Which of the body's bones cast the lamps' shadows, a byte a bone (`cutPixelCreature`'s `casts`): bones with one
 * number cast as one thing. The hero is five things (its trunk with head, hair and cloak, each arm, each leg) and its
 * sword a sixth; a slime is one (its body's bones, not its shards); a crate, urn or barrel is one, its body and all its
 * pieces, riding its body's bone (`propCasting` says when it has been broken and casts no more).
 */
export function dungeonCasts(d: Dungeon): Uint8Array {
  const slots = slotsOf(d), first = firstBones(d)
  const casts = new Uint8Array(first[first.length - 1] + bonesOf(slots[slots.length - 1]))
  let next = 2
  slots.forEach((slot, k) => {
    if (slot === 'walls' || slot === d.floor || slot === d.pillars) return
    const names = slot.skeleton.bones.map((b) => b.name)
    if (slot === d.hero) {
      const group = new Map<string, number>()
      names.forEach((name, i) => {
        if (name === 'sword') { casts[first[k] + i] = 1; return }
        if (name === 'orb') return
        const arm = /^(.)(Arm|Forearm|Hand|Fingers)$/.exec(name), leg = /^(.)(Thigh|Shin|Foot|Toe)$/.exec(name)
        const key = arm ? arm[1] + 'arm' : leg ? leg[1] + 'leg' : 'trunk'
        if (!group.has(key)) group.set(key, next++)
        casts[first[k] + i] = group.get(key)!
      })
      return
    }
    const g = next++
    names.forEach((name, i) => { if (name !== 'root' && !name.startsWith('shard')) casts[first[k] + i] = g })
  })
  return casts
}

/** For each prop, the bone its stand-in rides (its body's): a broken prop casts no shadow (`PixelPlayer.casts`). */
export function propCasting(d: Dungeon, first: readonly number[]): Map<number, number> {
  const slots = slotsOf(d), at = new Map<number, number>()
  d.props.forEach((p, i) => at.set(first[slots.indexOf(p)] + p.skeleton.bones.findIndex((b) => b.name !== 'root'), i))
  return at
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
 * Which of the cut's surfels stand for which of the pillars' blobs, so the stage can take their colors again as fire and
 * frost climb them: the surfels and the pillar blob each came from.
 */
export interface PaintMap { surfels: Int32Array; blobs: Int32Array }
export function pillarMap(scene: PixelScene, blobFirst: readonly number[], count: number): PaintMap {
  const from = scene.from!, lo = blobFirst[PILLARS_SLOT], hi = lo + count
  const s: number[] = [], b: number[] = []
  for (let i = 0; i < from.length; i++) if (from[i] >= lo && from[i] < hi) { s.push(i); b.push(from[i] - lo) }
  return { surfels: Int32Array.from(s), blobs: Int32Array.from(b) }
}
/**
 * Some of the cut's tiles as the fight repaints them: each tile's surfel, its middle and its own color as cut, as blobs
 * the old page's painters (`paintFloor`, `paintClimb`) color, with how much each glows (stone that burns gives its own
 * light, which the old page's blobs had from their brightness alone). The tiles are numbers `first` to `first + count`.
 */
class Tiles {
  readonly surfels: Int32Array
  readonly blobs: Blobs
  readonly glow: Float32Array
  protected readonly base: Float32Array
  protected painted = -1
  constructor(scene: PixelScene, first: number, count: number) {
    const from = scene.from!, at = new Int32Array(count).fill(-1)
    for (let i = 0; i < from.length; i++) { const k = -1 - from[i] - first; if (from[i] < 0 && k >= 0 && k < count) at[k] = i }
    this.surfels = at
    const b = (this.blobs = new Blobs(count))
    const floats = scene.data.length / scene.count
    at.forEach((s, k) => {
      const o = s * floats, c = scene.data[o + 7]
      b.center[k * 3] = scene.data[o]; b.center[k * 3 + 1] = scene.data[o + 1]; b.center[k * 3 + 2] = scene.data[o + 2]
      // the packed color is one whole number: red, green and blue a byte each
      b.color[k * 3] = (c & 255) / 255; b.color[k * 3 + 1] = ((c >> 8) & 255) / 255; b.color[k * 3 + 2] = ((c >> 16) & 255) / 255
    })
    b.count = count
    this.base = b.color.slice(0, count * 3)
    this.glow = new Float32Array(count)
  }
}
/** The flagstones, colored from the ground as it burns and freezes. */
export class FloorTiles extends Tiles {
  constructor(cut: DungeonCut) { super(cut.scene, 0, cut.tiles.floor) }
  /** Colors the tiles from the ground if it has changed since the last time (or `all`): true when there is something to send up. */
  paint(g: Ground, all = false): boolean {
    if (!all && g.version === this.painted) return false
    this.painted = g.version
    paintFloor(this.blobs, this.base, g, true)
    const c = this.blobs.center
    for (let k = 0; k < this.glow.length; k++) this.glow[k] = Math.min(1, g.sample(g.fire, c[k * 3], c[k * 3 + 2])) * FLOOR_GLOW
    return true
  }
}
/** The walls' bricks, colored from the ground's columns as fire and frost climb them. */
export class WallTiles extends Tiles {
  private readonly at: Int32Array
  constructor(cut: DungeonCut, g: Ground) {
    super(cut.scene, cut.tiles.floor, cut.tiles.walls)
    this.at = climbCells(this.blobs, g)
  }
  /** As `FloorTiles.paint`. */
  paint(g: Ground, all = false): boolean {
    if (!all && g.version === this.painted) return false
    this.painted = g.version
    paintClimb(this.blobs, this.base, this.at, g, true)
    for (let k = 0; k < this.glow.length; k++) this.glow[k] = this.at[k] < 0 ? 0 : Math.min(1, g.upFire[this.at[k]]) * FLOOR_GLOW
    return true
  }
}
/** How much a tile of stone burning at full glows, 0 to 1. */
export const FLOOR_GLOW = 0.7

/** The colors of a map's surfels from their actor's blobs (sRGB, three a surfel). */
export function paintColors(m: PaintMap, color: ArrayLike<number>, mortar?: Uint8Array, out = new Float32Array(m.surfels.length * 3)): Float32Array {
  for (let j = 0; j < m.blobs.length; j++) {
    const i = m.blobs[j] * 3, k = mortar?.[m.blobs[j]] ? MORTAR_LIFT : 1
    out[j * 3] = Math.min(1, color[i] * k); out[j * 3 + 1] = Math.min(1, color[i + 1] * k); out[j * 3 + 2] = Math.min(1, color[i + 2] * k)
  }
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

/**
 * How fast the view catches up with the hero, a second, how far ahead of it it looks and at what height, meters. Quick,
 * so the view is never far behind a hero who runs at four meters a second: at the Forest's pace it trailed by over a
 * meter and went on sliding for most of a second after the hero stood still.
 */
export const FOLLOW = 8, LEAD = 0.7, LOOK_UP = 0.7
/** A move of where the view should look smaller than this is not followed, meters: the hero's last creep to a stop is under a pixel. */
export const FOLLOW_STILL = 0.02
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
