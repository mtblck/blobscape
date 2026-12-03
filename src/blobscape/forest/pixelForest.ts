import { Blobs } from '../../splat-core/blobs.ts'
import { Skeleton, type Bone } from '../../splat-engine/rig.ts'
import { cutPixelCreature, type PixelCreature, type PixelScene, type Vec3 } from '../../splat-engine/pixel/index.ts'
import { steer } from '../pond/wade.ts'
import { Forest, type ForestOptions } from './forest.ts'
import { AIR, type Input, type Walker } from './world.ts'
import type { Season } from './plants.ts'

/**
 * Forest Walk on the pixel renderer (ForestNext.tsx), without the drawing: the forest's actors (the elf, the fox, the
 * ring of ground tiles and every plant, each a rig of its own) joined into one body for `cutPixelCreature`, how a frame's
 * pose is copied from the forest's own skeletons onto that body's, and how a push on the keys or the stick becomes a
 * walk in a view that does not turn with the elf.
 *
 * The forest is some 760 bones (the ferns alone are 17 each), far past the 256 a surfel's record names in a byte each,
 * so the body gives its bones' numbers in full (`PixelCreature.joints`) and its surfels bend by their skin alone.
 */

/** How far the sun's shadow map reaches about the view's target, meters: what is in sight, and no more. */
export const SUN_NEAR = 16
/** Half the side of the plain floor under the forest's own ground, meters; it rides under the elf. */
export const FLOOR_HALF = 40
/** The floor's squares, meters: it moves by whole squares, so its edges never crawl. */
export const FLOOR_TILE = 2.5

/** A forest's actors as one body: their blobs and skins one after another, their bones one after another. */
export interface ForestBody extends PixelCreature {
  /** Where each actor's bones start among the body's. */
  first: number[]
}

/** Where each of the forest's actors' bones start among the joined body's: its own bones come one rig after another. */
export function firstBones(f: Forest): number[] {
  let at = 0
  return f.actors.map((a) => { const from = at; at += a.skeleton.bones.length; return from })
}

/**
 * Joins the forest's actors into one body: actor k's bones are named `<k>/<name>` and numbered on after actor k − 1's,
 * its blobs and skin follow the last's, and each of its parts is a part of its own (so the skin's stretch looks for
 * neighbors only within one rig, whose rest poses all stand about the origin).
 */
export function forestBody(f: Forest): ForestBody {
  const actors = f.actors
  const n = actors.reduce((s, a) => s + a.blobs.count, 0)
  const blobs = new Blobs(n)
  const joints = new Uint16Array(n * 4), weights = new Float32Array(n * 4), partOf = new Uint16Array(n)
  const bones: Bone[] = [], first = firstBones(f)
  let at = 0, part = 0
  actors.forEach((a, k) => {
    const b = a.blobs, c = b.count, base = first[k]
    for (const bone of a.skeleton.bones) bones.push({ ...bone, name: `${k}/${bone.name}`, parent: bone.parent < 0 ? -1 : bone.parent + base, head: [...bone.head] as Vec3, tail: bone.tail && ([...bone.tail] as Vec3) })
    blobs.center.set(b.center.subarray(0, c * 3), at * 3)
    blobs.scale.set(b.scale.subarray(0, c * 3), at * 3)
    blobs.quat.set(b.quat.subarray(0, c * 4), at * 4)
    blobs.color.set(b.color.subarray(0, c * 3), at * 3)
    blobs.opacity.set(b.opacity.subarray(0, c), at)
    for (let i = 0; i < c * 4; i++) { joints[at * 4 + i] = a.skin.joints[i] + base; weights[at * 4 + i] = a.skin.weights[i] }
    const own = (a as { partOf?: ArrayLike<number> }).partOf
    let most = 0
    for (let i = 0; i < c; i++) { const p = own ? own[i] : 0; partOf[at + i] = Math.min(4095, part + p); most = Math.max(most, p) }
    part += most + 1
    at += c
  })
  blobs.count = n
  // the skin's own joints are bytes: the body's bones go in `joints`, and these stay as they are (the weights are what count)
  const skin = { joints: Uint8Array.from(joints, (j) => j & 255), weights }
  return { blobs, skin, skeleton: new Skeleton(bones), partOf, joints, first }
}

/** The forest cut for the pixel renderer: its body over a plain floor in the season's ground color, the sun's map kept to what is near. */
export function cutForest(opts: ForestOptions): PixelScene {
  const ground = AIR[opts.season].ground
  const color = [(ground >> 16) & 255, (ground >> 8) & 255, ground & 255].map((c) => c / 255) as Vec3
  const scene = cutPixelCreature(() => forestBody(new Forest(opts)), { floor: { half: FLOOR_HALF, tile: FLOOR_TILE, colors: [color, color], y: -0.03 } })
  scene.sunReach = SUN_NEAR
  return scene
}

/** What the cut worker is asked: the forest's options but its seed (which only says where plants stand), and a number for the answer. */
export interface ForestCutJob { id: number; detail: number; season: Season; look: string }

/**
 * Copies the forest's pose onto the joined body's skeleton: each actor's bones as they are posed, its `place` and the
 * root's `rootScale` folded into its root bones (the body has one place and one root scale, its own bone 0's), and the
 * floor's bone moved under the elf by whole squares.
 */
export function copyPose(f: Forest, sk: Skeleton, first: readonly number[]) {
  f.actors.forEach((a, k) => {
    const s = a.skeleton, base = first[k], count = s.bones.length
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
  const floor = sk.bones.length - 1
  sk.offset[floor * 3] = Math.round(f.walker.x / FLOOR_TILE) * FLOOR_TILE
  sk.offset[floor * 3 + 1] = 0
  sk.offset[floor * 3 + 2] = Math.round(f.walker.z / FLOOR_TILE) * FLOOR_TILE
  sk.rootScale = 1
  sk.place.fill(0)
}

/** A push on the keys or the stick, in the picture: `x` to the right, `y` up the picture (into it), each −1 to 1. */
export interface Push { x: number; y: number }

/** How hard the elf turns toward where it is pushed, a radian off. */
const TURN_GAIN = 2.5

/**
 * A push in the picture as the forest's walk takes it: the way it points on the ground for a view that looks from
 * `azimuth` (degrees, as a `PixelView`), which the elf turns toward and walks along as far as it already faces it
 * (so it turns on the spot to go back the way it came, never walks backward).
 */
export function steerForest(w: Walker, push: Push, azimuth: number): Input {
  // the way the view looks along the ground, as a heading (0 is +z): opposite the way it looks from
  const look = (azimuth * Math.PI) / 180 + Math.PI
  const { aim, go } = steer(push, look)
  if (go < 0.01) return { forward: 0, turn: 0 }
  const diff = Math.atan2(Math.sin(aim - w.heading), Math.cos(aim - w.heading))
  // a heading goes down as the walk's turn goes up
  return { forward: go * Math.max(0, Math.cos(diff)), turn: Math.max(-1, Math.min(1, -diff * TURN_GAIN)) }
}

/** How fast the view catches up with the elf, a second, and how far ahead of it the view looks, meters. */
export const FOLLOW = 3, LEAD = 0.9
/** The height the view looks at, meters: about the elf's middle. */
export const LOOK_UP = 0.8

/** Where the view looks for an elf: a little ahead of it, at its middle. */
export const lookAt = (w: Walker): Vec3 => [w.x + Math.sin(w.heading) * LEAD, LOOK_UP, w.z + Math.cos(w.heading) * LEAD]

/** The least speed the view closes on where it wants to be, meters a second: what brings an ease to an end. */
export const FOLLOW_LEAST = 1.2
/**
 * The view's target moved `dt` seconds on toward where it wants to be: eased, so a turn swings it round rather than
 * jumping, but never slower than `FOLLOW_LEAST`, and there exactly once that reaches it. A plain ease never arrives,
 * and its tail, moved onto whole art pixels, came as a few late jumps of a pixel each after the walker had stopped
 * (Matt, 2026-12-03, on Dungeon Run: the world shifted slightly several times before settling). `rate` is how fast it
 * catches up, a second, where a page wants its own.
 */
export function followed(from: Vec3, to: Vec3, dt: number, rate = FOLLOW): Vec3 {
  const d: Vec3 = [to[0] - from[0], to[1] - from[1], to[2] - from[2]], far = Math.hypot(d[0], d[1], d[2])
  const step = Math.max(far * (1 - Math.exp(-dt * rate)), FOLLOW_LEAST * dt)
  if (step >= far) return [to[0], to[1], to[2]]
  const k = step / far
  return [from[0] + d[0] * k, from[1] + d[1] * k, from[2] + d[2] * k]
}

/**
 * The chase view (the stage's view with perspective), with the numbers of the page on the blob engine's Close camera
 * (forest/stage.ts): the eye `BACK` behind the elf and `UP` high, looking at a point `AHEAD` in front of it at `AT_HEIGHT`.
 */
export const CHASE = { back: 3.2, up: 1.75, ahead: 2.2, atHeight: 1.05 }
/** The chase view's field of view up the picture, degrees, and a wider one for a narrow (phone) view, as on the blob engine's page. */
export const CHASE_FOV = 55, CHASE_FOV_NARROW = 68
/** How fast the chase view swings round after the elf's heading, and how fast its eye and the point it looks at catch up, a second. */
export const SWING = 2.5, CATCH = 6

/** Where the chase view stands: the heading it has swung round to, its eye and the point it looks at. */
export interface Chase { heading: number; eye: Vec3; look: Vec3 }

/** The chase view moved `dt` seconds on after the walker (from nowhere, it starts where it wants to be). */
export function chased(c: Chase | undefined, w: Walker, dt: number): Chase {
  // the shortest way round to the elf's heading
  let heading = w.heading
  if (c) { const d = Math.atan2(Math.sin(w.heading - c.heading), Math.cos(w.heading - c.heading)); heading = c.heading + d * (1 - Math.exp(-dt * SWING)) }
  const s = Math.sin(heading), co = Math.cos(heading)
  const eye: Vec3 = [w.x - s * CHASE.back, CHASE.up, w.z - co * CHASE.back], look: Vec3 = [w.x + s * CHASE.ahead, CHASE.atHeight, w.z + co * CHASE.ahead]
  if (!c) return { heading, eye, look }
  const m = 1 - Math.exp(-dt * CATCH), ease = (a: Vec3, b: Vec3): Vec3 => [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m, a[2] + (b[2] - a[2]) * m]
  return { heading, eye: ease(c.eye, eye), look: ease(c.look, look) }
}

/** A chase as the stage's view: what it looks at, from which way (degrees, as a `PixelView`) and how far back the eye stands. */
export function chaseView(c: Chase): { target: Vec3; azimuth: number; elevation: number; distance: number } {
  const d = [c.eye[0] - c.look[0], c.eye[1] - c.look[1], c.eye[2] - c.look[2]], distance = Math.hypot(d[0], d[1], d[2])
  return {
    target: [...c.look] as Vec3,
    azimuth: (((Math.atan2(d[0], d[2]) * 180) / Math.PI) % 360 + 360) % 360,
    elevation: (Math.asin(d[1] / distance) * 180) / Math.PI,
    distance,
  }
}

/** A push on the keys or the stick in the chase view: up walks on (down backs up), and right and left turn the elf. */
export function steerChase(push: Push): Input {
  return { forward: Math.max(-1, Math.min(1, push.y)), turn: Math.max(-1, Math.min(1, push.x)) }
}
