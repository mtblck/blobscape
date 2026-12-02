import type { Vec3 } from '../../splat-core/blobs.ts'
import type { MaterialDoc } from '../../splat-engine/materials.ts'
import type { PropDoc, SceneProject } from '../../splat-engine/project.ts'
import type { PartDoc, SceneDoc } from '../../splat-engine/sceneDoc.ts'
import type { MadeProp } from './garden.ts'

/**
 * A cozy cabin living room (Matt, 2026-11-29), a square room seen from outside as a dollhouse is: the walls are
 * marked `cutaway`, so the ones between the view and the room are taken away as it turns, and there is no ceiling.
 * Bookshelves line two walls, a stone fireplace has a fire going (the shared fire recipe), a rocking chair rocks a
 * little by it, a dog sleeps on the rug, and a blue bird hops in a cage on a stand. A big window beside the
 * fireplace looks out on a yard behind the cabin (`outdoors`), where the shared weather falls and lies; by day a low
 * sun comes in through it as beams through dusty air onto the floor, worked out for the sun of the moment
 * (`air.windows`, sunbeams.ts), so a time of day moves them and none come in by night.
 * Each thing is a library piece written on its own (docs/scenes-from-props.md); data only, as a scene description is.
 */

/** The seconds before the scene repeats. */
export const LIVING_ROOM_LOOP = 12

/** The colors every piece here carries, so any of them can stand alone in Scene Creator. */
const PALETTE = [
  '#140e0c', '#2a1a14', '#45281a', '#6b4024', '#8e5a32', '#b07a45', '#d2a368', '#f2e6cc',
  '#2b2a2e', '#55545c', '#7a726a', '#a89e92', '#d6ccbe', '#6e1c1c', '#a8322a', '#d8563a',
  '#24402a', '#3e6a3c', '#6e9a52', '#1e3a6a', '#2f6cc0', '#6aa8e8', '#7a4a1c', '#c08a3c',
  '#e8b866', '#b8902c', '#ffb04a', '#ffe68a', '#9cc4e4', '#e8f0f4', '#dcb070', '#c89a58',
]
/** A clear day's sky, seen through the window. */
const SKY: [string, string] = ['#6a9ed4', '#e0ecf4']
/** The way to the sun: low behind the window wall, a little to the right, so the back wall shades the room and its beams cross the floor toward the view. */
const SUN: Vec3 = [0.3, 0.5, -1]
const LIGHT: SceneDoc['light'] = { from: SUN, ambient: 0.68, shadow: 0.95, crevice: 0.4 }
const LOOK: SceneDoc['look'] = { dither: 0.5, glow: 1.15, outline: true, edges: true }

/** The room's walls, inside. */
const ROOM = { from: [-1.6, 0, -1.6] as Vec3, to: [1.6, 2.3, 1.6] as Vec3 }
/** The window in the back wall beside the fireplace: its middle and half its width and height. */
const WINDOW = { at: [1.0, 1.25, -1.62] as Vec3, half: [0.36, 0.5] as [number, number] }

/** A prop written on the origin, framed for its card. */
function made(name: string, tall: number, parts: PartDoc[], more: Partial<Pick<SceneDoc, 'bones' | 'moves' | 'lights' | 'fires' | 'materials'>> = {}): PropDoc {
  return {
    name,
    foot: [0, 0, 0],
    doc: {
      name, loop: LIVING_ROOM_LOOP, light: LIGHT, palette: PALETTE, sky: ['#2a1a14', '#6b4024'], look: LOOK,
      camera: { target: [0, tall / 2, 0], distance: Math.max(0.9, tall * 2.4), azimuth: 18, elevation: 12 },
      parts, ...more,
    },
  }
}

/**
 * What the room and its furniture are made of (named materials, docs/scene-descriptions.md rule 18), shared by the props
 * that use them. Each paint is as it was; `ramp` is the shade and full-light color the new pixel renderer leans it to: the
 * woods shade toward red-brown and light toward orange-tan, the stones toward violet-gray and warm cream. The books, the
 * rugs and the fire irons have none.
 */
const WOOD_RAMP: [string, string] = ['#4a1c28', '#f0b070']
const STONE_RAMP: [string, string] = ['#34304c', '#e4d4b8']
const mat = (paint: MaterialDoc['paint'], ramp: [string, string]): MaterialDoc => ({ paint, ramp })

// ---- the room ----

const round = (v: number) => Math.round(v * 1e4) / 1e4

/** Pale honey floorboards, lighter and yellower than the log walls so the floor stands apart from them (Matt, 2026-11-29). */
const PLANKS = { kind: 'boards' as const, size: [0.62, 0.13] as [number, number], colors: ['#d2a368', '#c08a3c', '#dcb070', '#c89a58'], line: '#7a4a1c' }
/** Log walls: courses of round logs, light on the log and dark in the chinking between. */
const LOGS = { kind: 'bands' as const, axis: 'y' as const, size: 0.055, colors: ['#8e5a32', '#b07a45', '#8e5a32', '#45281a'] }

/** A log wall on its own bone at the wall's middle, marked to be taken away when it stands between the view and the room. */
const WALL = (name: string, at: Vec3) => ({ name, at, cutaway: true })
/** The stone footing's sides. */
const FOOTING = { kind: 'bricks' as const, size: [0.2, 0.1] as [number, number], colors: ['#7a726a', '#a89e92', '#55545c'], line: '#2b2a2e' }
/** The logs capping the walls and the corner posts. */
const CAP = { kind: 'faces' as const, top: '#b07a45', side: '#8e5a32', under: '#45281a' }
const POST = { kind: 'bands' as const, axis: 'y' as const, size: 0.4, colors: ['#8e5a32', '#7a4a1c'] }
const M_floor = mat({ kind: 'faces', top: PLANKS, side: FOOTING, under: '#2b2a2e' }, ['#463232', '#ffd090'])
const M_logs = mat(LOGS, WOOD_RAMP)
const M_logCap = mat(CAP, WOOD_RAMP)
const M_post = mat(POST, WOOD_RAMP)
const M_walnut = mat('#45281a', WOOD_RAMP)
const M_darkOak = mat('#6b4024', WOOD_RAMP)
const M_oak = mat('#8e5a32', WOOD_RAMP)
const M_honey = mat('#b07a45', WOOD_RAMP)
const M_pine = mat('#d2a368', WOOD_RAMP)
const M_yardStone = mat('#7a726a', STONE_RAMP)
const M_brass = mat('#b8902c', ['#5a2e1a', '#ffe090'])
/** Where the door stands along the front wall. */
const DOOR = 0.9
/** Paintings: their colors top to bottom. */
const LAKE = ['#9cc4e4', '#e8f0f4', '#3e6a3c', '#24402a', '#2f6cc0', '#6aa8e8']
const PEAKS = ['#e0ecf4', '#9cc4e4', '#f2e6cc', '#55545c', '#7a726a', '#3e6a3c', '#24402a']
const FOREST = ['#e8b866', '#d8563a', '#24402a', '#3e6a3c', '#6b4024']
/** A framed picture flat on a wall at `at`, the wall running along `along` ('x' for a side wall, so the picture lies in z), half its height and width. */
function picture(bone: string, at: Vec3, along: 'x' | 'z', [h, w]: [number, number], colors: string[]): PartDoc[] {
  const flat = (t: number, more: number): Vec3 => along === 'x' ? [t, h + more, w + more] : [w + more, h + more, t]
  const out = (d: number): Vec3 => along === 'x' ? [at[0] - Math.sign(at[0]) * d, at[1], at[2]] : [at[0], at[1], at[2] - Math.sign(at[2]) * d]
  return [
    { shape: { kind: 'box', at: out(0.012), half: flat(0.012, 0.04) }, paint: '#45281a', bone },
    { shape: { kind: 'box', at: out(0.026), half: flat(0.006, 0) }, paint: { kind: 'bands', axis: 'y', size: round((2 * h) / colors.length), colors }, noShadow: true, laid: true, bone },
  ]
}

/**
 * The room: a plank floor, four log walls with no ceiling, the window in the back wall and a door in the right one,
 * and a yard behind the cabin under the sky. Seen from outside as a dollhouse (`cutaway` walls); the weather falls in
 * the yard only (`outdoors`).
 */
export const CABIN_ROOM: PropDoc = {
  name: 'Cabin living room',
  foot: [0, 0, 0],
  doc: {
    name: 'Cabin living room',
    loop: LIVING_ROOM_LOOP,
    tags: ['indoor'],
    // the yard behind and the walls are well past a small scene's room, and a room full of things is past a big one's parts
    huge: true,
    light: LIGHT,
    palette: PALETTE,
    sky: SKY,
    // walls seen at a slant from either side: fuller discs, so neither side shows through
    disc: 0.75, trueShell: true,
    // a room is all big walls seen from both sides: cut on a grid half again as coarse, or Finest passes what a phone holds
    grid: 1.5,
    skyReach: 0.9,
    look: LOOK,
    camera: { target: [0, 0.75, -0.15], distance: 6.4, azimuth: 32, elevation: 30, swing: 6 },
    outdoors: { at: [0.6, -2.5], half: 0.8, top: 3.2 },
    heavens: {
      moon: { at: [1.9, 3.4, -4.2], r: 0.16 },
      stars: { count: 30, from: [-2.4, 2.8, -4.4], to: [2.6, 4.4, -4.2], size: 0.016 },
    },
    air: {
      // worked out live from the sun of the moment, not baked: the time of day moves them, and none come in by night
      windows: [{ ...WINDOW, facing: 'z', color: '#ffa850', across: 2, seen: 0.6, strength: 0.85, motes: 28 }],
    },
    bones: [
      WALL('back wall', [0, 0, -1.66]),
      WALL('left wall', [-1.66, 0, 0]),
      WALL('right wall', [1.66, 0, 0]),
      WALL('front wall', [0, 0, 1.66]),
    ],
    materials: { floor: M_floor, logs: M_logs, logCap: M_logCap, post: M_post, walnut: M_walnut, honey: M_honey, pine: M_pine, yardStone: M_yardStone },
    parts: [
      // the floor on a stone footing, the footing's coursed sides showing under the walls; its top a hair under the
      // floor's height, which lies on the grid at every detail and would be cut two cells deep
      { shape: { kind: 'box', at: [0, -0.172, 0], half: [1.78, 0.17, 1.78] }, material: 'floor', noUnderside: true },
      // log walls; the back one has the window cut through it, and the side walls stand between the back and front
      { shape: { kind: 'cut', shape: { kind: 'box', at: [0, 1.04, -1.66], half: [1.72, 1.16, 0.06] }, hole: { kind: 'box', at: [WINDOW.at[0], WINDOW.at[1], -1.66], half: [WINDOW.half[0], WINDOW.half[1], 0.12] } }, material: 'logs', bone: 'back wall', laid: true },
      { shape: { kind: 'box', at: [-1.66, 1.04, 0], half: [0.06, 1.16, 1.6] }, material: 'logs', bone: 'left wall', laid: true },
      { shape: { kind: 'box', at: [1.66, 1.04, 0], half: [0.06, 1.16, 1.6] }, material: 'logs', bone: 'right wall', laid: true },
      { shape: { kind: 'cut', shape: { kind: 'box', at: [0, 1.04, 1.66], half: [1.72, 1.16, 0.06] }, hole: { kind: 'box', at: [DOOR, 0.98, 1.66], half: [0.36, 0.98, 0.12] } }, material: 'logs', bone: 'front wall', laid: true },
      // a round log capping each wall, and a post at each corner (the back corners with the back wall, the front with the front)
      { shape: { kind: 'cone', from: [-1.78, 2.25, -1.66], to: [1.78, 2.25, -1.66], r: 0.08 }, material: 'logCap', bone: 'back wall' },
      { shape: { kind: 'cone', from: [-1.78, 2.25, 1.66], to: [1.78, 2.25, 1.66], r: 0.08 }, material: 'logCap', bone: 'front wall' },
      { shape: { kind: 'cone', from: [-1.66, 2.25, -1.6], to: [-1.66, 2.25, 1.6], r: 0.08 }, material: 'logCap', bone: 'left wall' },
      { shape: { kind: 'cone', from: [1.66, 2.25, -1.6], to: [1.66, 2.25, 1.6], r: 0.08 }, material: 'logCap', bone: 'right wall' },
      ...[-1, 1].map((s): PartDoc => ({ shape: { kind: 'cylinder', at: [s * 1.7, -0.01, -1.7], height: 2.34, r: 0.085 }, material: 'post', bone: 'back wall' })),
      ...[-1, 1].map((s): PartDoc => ({ shape: { kind: 'cylinder', at: [s * 1.7, -0.01, 1.7], height: 2.34, r: 0.085 }, material: 'post', bone: 'front wall' })),
      // a dark baseboard along the foot of each wall, inside
      { shape: { kind: 'box', at: [0, 0.06, -1.585], half: [1.6, 0.06, 0.015] }, material: 'walnut', bone: 'back wall' },
      { shape: { kind: 'box', at: [-1.585, 0.06, 0], half: [0.015, 0.06, 1.6] }, material: 'walnut', bone: 'left wall' },
      { shape: { kind: 'box', at: [1.585, 0.06, 0], half: [0.015, 0.06, 1.6] }, material: 'walnut', bone: 'right wall' },
      // the window: its sill, its frame and the cross of its bars
      { shape: { kind: 'box', at: [WINDOW.at[0], WINDOW.at[1] - WINDOW.half[1] - 0.03, -1.6], half: [WINDOW.half[0] + 0.08, 0.035, 0.09] }, material: 'pine', bone: 'back wall' },
      { shape: { kind: 'box', at: [WINDOW.at[0], WINDOW.at[1] + WINDOW.half[1] + 0.03, -1.585], half: [WINDOW.half[0] + 0.06, 0.035, 0.03] }, material: 'honey', bone: 'back wall' },
      ...[-1, 1].map((s): PartDoc => ({ shape: { kind: 'box', at: [WINDOW.at[0] + s * (WINDOW.half[0] + 0.03), WINDOW.at[1], -1.585], half: [0.035, WINDOW.half[1] + 0.06, 0.03] }, material: 'honey', bone: 'back wall' })),
      { shape: { kind: 'box', at: [WINDOW.at[0], WINDOW.at[1], -1.655], half: [0.018, WINDOW.half[1], 0.018] }, material: 'pine', bone: 'back wall' },
      { shape: { kind: 'box', at: [WINDOW.at[0], WINDOW.at[1] + 0.06, -1.655], half: [WINDOW.half[0], 0.018, 0.018] }, material: 'pine', bone: 'back wall' },
      // a curtain rod over the window and a green curtain gathered at each side, and a little potted plant on the sill
      { shape: { kind: 'cone', from: [WINDOW.at[0] - 0.56, 1.86, -1.55], to: [WINDOW.at[0] + 0.56, 1.86, -1.55], r: 0.015 }, paint: '#2b2a2e', noShadow: true, bone: 'back wall' },
      ...[-1, 1].map((s): PartDoc => ({ shape: { kind: 'box', at: [WINDOW.at[0] + s * 0.47, 1.22, -1.54], half: [0.075, 0.62, 0.035], round: 0.03 }, paint: { kind: 'bands', axis: 'x', size: 0.03, colors: ['#3e6a3c', '#24402a', '#3e6a3c', '#6e9a52'] }, bone: 'back wall' })),
      { shape: { kind: 'cylinder', at: [WINDOW.at[0] - 0.2, WINDOW.at[1] - WINDOW.half[1] + 0.005, -1.55], height: 0.08, r: 0.04, rTop: 0.05 }, paint: '#d8563a', noShadow: true, bone: 'back wall' },
      { shape: { kind: 'ball', at: [WINDOW.at[0] - 0.2, WINDOW.at[1] - WINDOW.half[1] + 0.13, -1.55], r: [0.07, 0.06, 0.05] }, paint: { kind: 'speckle', size: 0.03, colors: ['#3e6a3c', '#6e9a52', '#24402a'] }, noShadow: true, bone: 'back wall' },
      // framed pictures: a lake over the fern, mountains over the sofa, and a small one by the fireplace
      ...picture('left wall', [-1.585, 1.35, 1.2], 'x', [0.2, 0.26], LAKE),
      ...picture('right wall', [1.585, 1.42, 0.3], 'x', [0.24, 0.38], PEAKS),
      ...picture('back wall', [-1.3, 1.55, -1.585], 'z', [0.16, 0.13], FOREST),
      // the door in the front wall, with its handle
      { shape: { kind: 'box', at: [DOOR, 0.98, 1.66], half: [0.36, 0.98, 0.04] }, paint: { kind: 'bands', axis: 'x', size: 0.13, colors: ['#6b4024', '#45281a'] }, bone: 'front wall' },
      { shape: { kind: 'sphere', at: [DOOR - 0.26, 0.98, 1.6], r: 0.03 }, paint: '#b8902c', noShadow: true, bone: 'front wall' },
      // the yard behind the cabin, with a few stones
      { shape: { kind: 'box', at: [0.2, -0.08, -2.62], half: [1.5, 0.1, 0.78] }, paint: { kind: 'clumps', size: 0.22, base: '#3e6a3c', colors: ['#24402a', '#6e9a52'] }, noUnderside: true },
      ...[[0.3, -2.0, 0.08], [1.5, -2.0, 0.06], [-1.0, -2.3, 0.1], [-0.4, -3.1, 0.09]].map(([x, z, r]): PartDoc => ({ shape: { kind: 'ball', at: [x, 0.02, z], r: [r * 1.3, r * 0.7, r] }, material: 'yardStone' })),
    ],
  },
}

// ---- the fireplace ----

const STONES = { kind: 'bricks' as const, size: [0.17, 0.11] as [number, number], colors: ['#7a726a', '#a89e92', '#55545c', '#a89e92'], line: '#2b2a2e' }
const M_fireplaceStone = mat(STONES, STONE_RAMP)
/** A stone fireplace to the ceiling with a wooden mantel, a log fire that is always going, and a clock on the mantel. */
export const STONE_FIREPLACE = made('Stone fireplace', 2.3, [
  // the chimney breast with the fire's opening, its sooty back, and the breast going on up to the ceiling
  { shape: { kind: 'cut', shape: { kind: 'box', at: [0, 0.66, 0], half: [0.72, 0.66, 0.28] }, hole: { kind: 'box', at: [0, 0.38, 0.14], half: [0.34, 0.36, 0.26] } }, material: 'fireplaceStone' },
  { shape: { kind: 'box', at: [0, 0.38, -0.13], half: [0.34, 0.36, 0.02] }, paint: '#140e0c', noShadow: true },
  { shape: { kind: 'box', at: [0, 1.82, -0.06], half: [0.5, 0.5, 0.22] }, material: 'fireplaceStone' },
  // the hearth stone and the mantel
  { shape: { kind: 'box', at: [0, 0.03, 0.42], half: [0.84, 0.03, 0.16] }, paint: { kind: 'speckle', size: 0.05, colors: ['#7a726a', '#55545c'] } },
  { shape: { kind: 'box', at: [0, 1.36, 0.06], half: [0.82, 0.05, 0.3], round: 0.012 }, paint: { kind: 'faces', top: '#8e5a32', side: '#6b4024', under: '#45281a' } },
  // iron firedogs and the logs across them
  ...[-0.2, 0.2].map((x): PartDoc => ({ shape: { kind: 'box', at: [x, 0.06, 0.08], half: [0.02, 0.06, 0.16] }, paint: '#2b2a2e' })),
  { shape: { kind: 'cone', from: [-0.26, 0.11, 0.0], to: [0.26, 0.11, 0.08], r: 0.055, rTo: 0.05 }, paint: { kind: 'bands', axis: 'x', size: 0.05, colors: ['#6b4024', '#2a1a14'] } },
  { shape: { kind: 'cone', from: [-0.2, 0.18, 0.16], to: [0.24, 0.17, 0.02], r: 0.048, rTo: 0.042 }, paint: { kind: 'bands', axis: 'x', size: 0.05, colors: ['#2a1a14', '#6b4024'] } },
  // a clock and a jar on the mantel
  { shape: { kind: 'box', at: [-0.42, 1.52, 0.24], half: [0.1, 0.11, 0.05], round: 0.02 }, material: 'darkOak' },
  { shape: { kind: 'ball', at: [-0.42, 1.53, 0.29], r: [0.065, 0.065, 0.012] }, paint: '#f2e6cc', noShadow: true, laid: true },
  { shape: { kind: 'cylinder', at: [0.44, 1.41, 0.24], height: 0.14, r: 0.045, rTop: 0.035 }, glass: { see: 0.55, mirror: 0.4 }, paint: '#3e6a3c' },
], {
  materials: { fireplaceStone: M_fireplaceStone, darkOak: M_darkOak },
  // the fire is going whatever the hour: a fireplace is for a room, which is lit by it day and night
  fires: [{ at: [0, 0.16, 0.08], r: 0.15, height: 0.48, sparks: 1.2, lit: 'always', seed: 3, sheltered: true }],
  lights: [{ at: [0, 0.42, 0.5], color: '#f59a2a', strength: 2.8, range: 2.6, lit: 'always', flicker: { by: 0.25, times: 11 }, fire: 0 }],
})

// ---- the rocking chair ----

/** How far over the floor the runners' curve is centered: the chair rocks about that point. */
const ROCK_R = 0.9
/** How far it rocks each way, in degrees. */
const ROCK_DEG = 4
const runner = (x: number): Vec3[] => [-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42].map((a) => [x, round(ROCK_R - ROCK_R * Math.cos(a)), round(ROCK_R * Math.sin(a))])
/** A wooden rocking chair with a spindle back and a red cushion, rocking gently on its curved runners. */
export const ROCKING_CHAIR = made('Rocking chair', 1.1, [
  ...[-0.22, 0.22].map((x): PartDoc => ({ shape: { kind: 'sweep', path: runner(x), r: 0.025 }, material: 'darkOak', bone: 'chair' })),
  // legs from the runners up to the seat
  ...[[-0.21, 0.17], [0.21, 0.17], [-0.21, -0.17], [0.21, -0.17]].map(([x, z]): PartDoc => ({ shape: { kind: 'cone', from: [x, 0.03, z], to: [x, 0.43, z], r: 0.022 }, material: 'oak', bone: 'chair' })),
  { shape: { kind: 'box', at: [0, 0.44, 0], half: [0.25, 0.025, 0.22], round: 0.01 }, material: 'oak', bone: 'chair' },
  { shape: { kind: 'ball', at: [0, 0.49, 0.01], r: [0.21, 0.035, 0.19] }, paint: { kind: 'bands', axis: 'x', size: 0.06, colors: ['#a8322a', '#6e1c1c', '#a8322a', '#f2e6cc'] }, bone: 'chair' },
  // the back: two posts leaning back, a top rail and spindles between
  ...[-0.23, 0.23].map((x): PartDoc => ({ shape: { kind: 'cone', from: [x, 0.42, -0.2], to: [x * 1.05, 1.08, -0.34], r: 0.025, rTo: 0.02 }, material: 'darkOak', bone: 'chair' })),
  { shape: { kind: 'sweep', path: [[-0.25, 1.04, -0.33], [0, 1.08, -0.35], [0.25, 1.04, -0.33]], r: 0.035 }, material: 'darkOak', bone: 'chair' },
  ...[-0.12, -0.04, 0.04, 0.12].map((x): PartDoc => ({ shape: { kind: 'cone', from: [x, 0.46, -0.2], to: [x, 1.02, -0.33], r: 0.012 }, material: 'oak', bone: 'chair' })),
  // arms on posts
  ...[-0.26, 0.26].flatMap((x): PartDoc[] => [
    { shape: { kind: 'sweep', path: [[x, 0.68, -0.26], [x * 1.04, 0.7, 0], [x * 1.04, 0.67, 0.2]], r: 0.026 }, material: 'oak', bone: 'chair' },
    { shape: { kind: 'cone', from: [x * 0.92, 0.44, 0.16], to: [x * 1.03, 0.67, 0.18], r: 0.018 }, material: 'darkOak', bone: 'chair' },
  ]),
], {
  materials: { darkOak: M_darkOak, oak: M_oak },
  bones: [{ name: 'chair', at: [0, ROCK_R, 0] }],
  // a slow rock, as if someone just got up from it
  // it rolls on its runners rather than turning about a point: as it tips by an angle its middle moves along by the
  // runners' radius times that angle, so where a runner touches the floor stays put for the moment
  moves: [
    { kind: 'sway', bone: 'chair', axis: 'x', degrees: ROCK_DEG, times: 2 },
    { kind: 'bob', bone: 'chair', by: [0, 0, round(ROCK_R * ROCK_DEG * Math.PI / 180)], times: 2 },
  ],
})

// ---- the sleeping dog ----

const COAT = { kind: 'faces' as const, top: '#f2e6cc', side: '#d6ccbe', under: '#a89e92' }
const M_coat = mat(COAT, ['#6a5878', '#fff0d4'])
const PATCH = '#6b4024'
/** A cream and brown dog lying asleep, its head on its front paws: it breathes, and now and then an ear twitches and its tail thumps. */
export const SLEEPING_DOG = made('Sleeping dog', 0.3, [
  // body, chest and haunch lying along x, head toward +x
  { shape: { kind: 'ball', at: [0, 0.13, 0], r: [0.3, 0.13, 0.15] }, material: 'coat', bone: 'body' },
  { shape: { kind: 'ball', at: [0.2, 0.14, 0], r: [0.15, 0.13, 0.14] }, material: 'coat', bone: 'body' },
  { shape: { kind: 'ball', at: [-0.2, 0.12, 0.02], r: [0.15, 0.12, 0.15] }, material: 'coat', bone: 'body' },
  // brown patches over the back and the haunch
  { shape: { kind: 'ball', at: [0.02, 0.215, 0.01], r: [0.16, 0.05, 0.11] }, paint: PATCH, bone: 'body', noShadow: true },
  { shape: { kind: 'ball', at: [-0.24, 0.17, 0.08], r: [0.09, 0.07, 0.08] }, paint: PATCH, bone: 'body', noShadow: true },
  // front legs stretched out, with the head on them, and the back legs tucked
  ...[0.09, -0.07].flatMap((z): PartDoc[] => [
    { shape: { kind: 'cone', from: [0.24, 0.05, z], to: [0.5, 0.035, z + 0.01], r: 0.042, rTo: 0.036 }, paint: '#d6ccbe', bone: 'body' },
    { shape: { kind: 'ball', at: [0.52, 0.03, z + 0.01], r: [0.045, 0.028, 0.04] }, paint: '#f2e6cc', bone: 'body' },
  ]),
  { shape: { kind: 'ball', at: [-0.2, 0.05, 0.14], r: [0.13, 0.05, 0.055] }, paint: '#d6ccbe', bone: 'body', noShadow: true },
  { shape: { kind: 'ball', at: [-0.06, 0.03, 0.15], r: [0.05, 0.026, 0.035] }, paint: '#f2e6cc', bone: 'body', noShadow: true },
  // the head resting on the paws: skull, muzzle, nose and shut eyes
  { shape: { kind: 'ball', at: [0.42, 0.11, 0.02], r: [0.1, 0.08, 0.085] }, paint: { kind: 'faces', top: PATCH, side: '#8e5a32', under: '#d6ccbe' }, bone: 'head' },
  { shape: { kind: 'cone', from: [0.48, 0.09, 0.02], to: [0.6, 0.075, 0.02], r: 0.05, rTo: 0.036 }, paint: '#f2e6cc', bone: 'head' },
  { shape: { kind: 'sphere', at: [0.61, 0.08, 0.02], r: 0.02 }, paint: '#140e0c', bone: 'head', noShadow: true },
  ...[0.075, -0.035].map((z): PartDoc => ({ shape: { kind: 'ball', at: [0.5, 0.125, z], r: [0.02, 0.006, 0.012] }, paint: '#140e0c', bone: 'head', noShadow: true })),
  // floppy ears, one on its own bone to twitch
  { shape: { kind: 'ball', at: [0.39, 0.12, -0.075], r: [0.06, 0.035, 0.03] }, paint: PATCH, bone: 'head', noShadow: true },
  { shape: { kind: 'ball', at: [0.39, 0.13, 0.11], r: [0.06, 0.03, 0.035] }, paint: PATCH, bone: 'ear', noShadow: true },
  // the feathered tail curled round
  { shape: { kind: 'sweep', path: [[-0.3, 0.12, 0.02], [-0.42, 0.09, 0.05], [-0.53, 0.055, 0.12], [-0.54, 0.035, 0.22], [-0.46, 0.03, 0.29]], r: 0.042, rTo: 0.022 }, paint: '#d6ccbe', bone: 'tail', noShadow: true },
], {
  materials: { coat: M_coat },
  bones: [
    { name: 'body', at: [0, 0.01, 0] },
    { name: 'head', at: [0.32, 0.06, 0.02], parent: 'body' },
    { name: 'ear', at: [0.38, 0.14, 0.08], parent: 'head' },
    { name: 'tail', at: [-0.32, 0.11, 0.02], parent: 'body' },
  ],
  moves: [
    // slow breaths, the head rising a little with each
    { kind: 'pulse', bone: 'body', size: [0.985, 1.025], times: 4 },
    { kind: 'sway', bone: 'head', axis: 'z', degrees: 1.5, times: 4, phase: 0.1 },
    // a twitch of the ear in a dream, and a thump of the tail later
    { kind: 'sway', bone: 'ear', axis: 'x', degrees: 14, times: 3, during: [0.3, 0.38] },
    { kind: 'sway', bone: 'tail', axis: 'y', degrees: 10, times: 2, during: [0.7, 0.82] },
  ],
})

// ---- the bird in its cage ----

/** Where the cage hangs from its stand's arm. */
const CAGE: Vec3 = [0.27, 0.96, 0]
/** The cage's radius: wide, so the gaps between bars are several cells at any detail. */
const CAGE_R = 0.2
/** Bars round the cage: few, so the bird shows between them at a cut's coarse grid, where a bar is a cell wide whatever its own width. */
const BARS = 7
/** The bird drawn a third bigger about the middle of its body: `v` is a place written for a bird its old size, from the cage's floor. */
const B = ([x, y, z]: Vec3): Vec3 => [round(CAGE[0] + x * 1.3), round(CAGE[1] + 0.12 + (y - 0.12) * 1.3), round(z * 1.3)]
/** A blue bird in a round brass cage hung from an iron stand: the cage sways a little, the bird hops on its perch and looks about. */
export const BIRDCAGE = made('Birdcage on a stand', 1.5, [
  // the stand: a round foot, a pole and an arm curling over
  { shape: { kind: 'cylinder', at: [0, 0, 0], height: 0.035, r: 0.17 }, paint: '#2b2a2e' },
  { shape: { kind: 'cylinder', at: [0, 0.03, 0], height: 1.38, r: 0.018 }, paint: '#2b2a2e' },
  { shape: { kind: 'sweep', path: [[0, 1.4, 0], [0.07, 1.47, 0], [0.2, 1.47, 0], [CAGE[0], 1.43, 0]], r: 0.014 }, paint: '#2b2a2e', noShadow: true },
  // the cage: a tray, rings and bars, a dome of bent bars, and its hook
  { shape: { kind: 'cylinder', at: [CAGE[0], CAGE[1] - 0.04, 0], height: 0.04, r: CAGE_R + 0.02 }, material: 'brass', bone: 'cage' },
  ...[CAGE[1] + 0.005, CAGE[1] + 0.27].map((y): PartDoc => ({ shape: { kind: 'ring', at: [CAGE[0], y, 0], r: CAGE_R, tube: 0.008 }, material: 'brass', bone: 'cage', noShadow: true })),
  ...Array.from({ length: BARS }, (_, k): PartDoc => {
    const a = (k / BARS) * Math.PI * 2, x = +(CAGE[0] + CAGE_R * Math.cos(a)).toFixed(4), z = +(CAGE_R * Math.sin(a)).toFixed(4)
    return { shape: { kind: 'cylinder', at: [x, CAGE[1], z], height: 0.27, r: 0.006 }, material: 'brass', bone: 'cage', noShadow: true }
  }),
  ...Array.from({ length: 2 }, (_, k): PartDoc => {
    const a = (k / 2) * Math.PI + Math.PI / 4, c = Math.cos(a), s = Math.sin(a)
    const at = (r: number, y: number): Vec3 => [+(CAGE[0] + r * c).toFixed(4), y, +(r * s).toFixed(4)]
    const back = (r: number, y: number): Vec3 => [+(CAGE[0] - r * c).toFixed(4), y, +(-r * s).toFixed(4)]
    return { shape: { kind: 'sweep', path: [at(CAGE_R, CAGE[1] + 0.27), at(CAGE_R * 0.72, CAGE[1] + 0.37), [CAGE[0], CAGE[1] + 0.41, 0], back(CAGE_R * 0.72, CAGE[1] + 0.37), back(CAGE_R, CAGE[1] + 0.27)], r: 0.006 }, material: 'brass', bone: 'cage', noShadow: true }
  }),
  { shape: { kind: 'sweep', path: [[CAGE[0], CAGE[1] + 0.36, 0], [CAGE[0], 1.48, 0]], r: 0.012 }, material: 'brass', bone: 'cage', noShadow: true },
  // the perch across the cage
  { shape: { kind: 'cone', from: [CAGE[0] - CAGE_R + 0.02, CAGE[1] + 0.08, 0], to: [CAGE[0] + CAGE_R - 0.02, CAGE[1] + 0.08, 0], r: 0.008 }, material: 'oak', bone: 'cage', noShadow: true },
  // the bird: a blue body with a pale breast, wings and tail, and a head that turns; drawn a size up so it reads through the bars
  { shape: { kind: 'ball', at: B([0, 0.125, 0]), r: [0.058, 0.054, 0.045] }, paint: { kind: 'faces', top: '#2f6cc0', side: '#2f6cc0', under: '#6aa8e8', up: 0.2 }, bone: 'bird' },
  ...[0.039, -0.039].map((z): PartDoc => ({ shape: { kind: 'ball', at: B([-0.008, 0.13, z]), r: [0.047, 0.034, 0.013] }, paint: '#1e3a6a', bone: 'bird', noShadow: true })),
  { shape: { kind: 'cone', from: B([-0.035, 0.115, 0]), to: B([-0.085, 0.085, 0]), r: 0.028, rTo: 0.01 }, paint: '#1e3a6a', bone: 'tail', noShadow: true },
  { shape: { kind: 'sphere', at: B([0.03, 0.17, 0]), r: 0.039 }, paint: '#2f6cc0', bone: 'head' },
  { shape: { kind: 'cone', from: B([0.05, 0.168, 0]), to: B([0.085, 0.162, 0]), r: 0.018, rTo: 0.005 }, paint: '#e8b866', bone: 'head', noShadow: true },
  ...[0.022, -0.022].map((z): PartDoc => ({ shape: { kind: 'sphere', at: B([0.042, 0.178, z * 1.3]), r: 0.008 }, paint: '#140e0c', bone: 'head', noShadow: true })),
], {
  materials: { brass: M_brass, oak: M_oak },
  bones: [
    { name: 'cage', at: [CAGE[0], 1.43, 0] },
    { name: 'bird', at: B([0, 0.075, 0]), parent: 'cage' },
    { name: 'head', at: B([0.02, 0.15, 0]), parent: 'bird' },
    { name: 'tail', at: B([-0.035, 0.115, 0]), parent: 'bird' },
  ],
  moves: [
    { kind: 'sway', bone: 'cage', axis: 'z', degrees: 1.5, times: 1 },
    // two quick hops on the perch, and a look about between
    { kind: 'bob', bone: 'bird', by: [0, 0.025, 0], times: 2, during: [0.15, 0.25] },
    { kind: 'bob', bone: 'bird', by: [0, 0.025, 0], times: 1, during: [0.6, 0.66] },
    { kind: 'sway', bone: 'head', axis: 'y', degrees: 35, times: 3 },
    { kind: 'sway', bone: 'tail', axis: 'z', degrees: 14, times: 6, during: [0.2, 0.5] },
  ],
})

// ---- the lamp table and the rug ----

/** A small round table with an oil lamp that is lit when it gets dark, and a book left on it. */
export const LAMP_TABLE = made('Lamp table', 0.85, [
  { shape: { kind: 'cylinder', at: [0, 0.55, 0], height: 0.03, r: 0.21 }, paint: { kind: 'faces', top: '#b07a45', side: '#6b4024' } },
  { shape: { kind: 'cylinder', at: [0, 0.04, 0], height: 0.52, r: 0.028 }, material: 'darkOak' },
  ...[0, 120, 240].map((d): PartDoc => {
    const a = (d * Math.PI) / 180
    return { shape: { kind: 'cone', from: [0, 0.08, 0], to: [+(0.17 * Math.cos(a)).toFixed(4), 0.015, +(0.17 * Math.sin(a)).toFixed(4)], r: 0.022, rTo: 0.015 }, material: 'darkOak' }
  }),
  // the oil lamp: a brass foot and font, its glass chimney glowing once lit
  { shape: { kind: 'cylinder', at: [0.04, 0.58, 0.02], height: 0.03, r: 0.06 }, material: 'brass' },
  { shape: { kind: 'ball', at: [0.04, 0.65, 0.02], r: [0.055, 0.045, 0.055] }, material: 'brass' },
  { shape: { kind: 'cylinder', at: [0.04, 0.69, 0.02], height: 0.15, r: 0.032, rTop: 0.026 }, glass: { see: 0.55, mirror: 0.4 }, paint: '#ffe68a', glow: true, lit: 'dark', unlit: '#d6ccbe', noShadow: true },
  // a red book lying on the table
  { shape: { kind: 'box', at: [-0.09, 0.59, -0.05], half: [0.07, 0.015, 0.095] }, paint: { kind: 'split', axis: 'y', at: 0.588, below: '#f2e6cc', above: '#a8322a' } },
], {
  materials: { darkOak: M_darkOak, brass: M_brass },
  lights: [{ at: [0.04, 0.78, 0.02], color: '#ffd27a', strength: 1.3, range: 1.6, lit: 'dark', flicker: { by: 0.06, times: 7 } }],
})

/** An oval braided rug in reds, greens and cream. */
export const BRAIDED_RUG = made('Braided rug', 0.1, [
  { shape: { kind: 'ball', at: [0, 0.008, 0], r: [0.8, 0.018, 0.55] }, paint: { kind: 'bands', axis: 'x', size: 0.07, colors: ['#a8322a', '#6e1c1c', '#3e6a3c', '#f2e6cc', '#d8563a', '#24402a'] }, noShadow: true },
])

// ---- a cabin bookshelf ----

/** A small steady random sequence from a seed, so a shelf is the same every time it is made. */
function seeded(seed: number) {
  let h = seed * 2654435761 >>> 0
  return () => { h = (h ^ (h >>> 15)) * 2246822519 >>> 0; h = (h ^ (h >>> 13)) * 3266489917 >>> 0; h ^= h >>> 16; return (h >>> 0) / 4294967296 }
}
const BOOK_COLORS = ['#a8322a', '#2f6cc0', '#3e6a3c', '#b8902c', '#6e1c1c', '#1e3a6a', '#d8563a', '#7a4a1c', '#f2e6cc', '#24402a']
const BOARD = { kind: 'faces' as const, top: '#b07a45', side: '#8e5a32', under: '#6b4024' }
const M_board = mat(BOARD, WOOD_RAMP)
type Box = Extract<import('../../splat-engine/sceneDoc.ts').ShapeDoc, { kind: 'box' }>

/**
 * One shelf's books, standing and lying, between `x0` and `x1` on a board whose top is at `y`, backs against `back`,
 * with room `tall` over the board: one part a color (books of a color joined), so a full shelf costs a few parts.
 */
function shelfBooks(rand: () => number, y: number, x0: number, x1: number, back: number, tall: number, gaps: [number, number][]): PartDoc[] {
  const by = new Map<string, Box[]>()
  const put = (c: string, b: Box) => { const l = by.get(c) ?? []; l.push(b); by.set(c, l) }
  const pick = () => BOOK_COLORS[Math.floor(rand() * BOOK_COLORS.length)]
  let x = x0
  while (x < x1 - 0.03) {
    const gap = gaps.find(([a, b]) => x >= a - 0.01 && x < b)
    if (gap) { x = gap[1]; continue }
    const r = rand()
    if (r < 0.1 && x1 - x > 0.2) {
      // a few lying flat, one on another
      const n = 2 + Math.floor(rand() * 3), w = 0.15 + rand() * 0.05
      for (let k = 0; k < n; k++) {
        const h = 0.022 + rand() * 0.012, d = 0.17 + rand() * 0.04
        put(pick(), { kind: 'box', at: [round(x + w / 2 + (rand() - 0.5) * 0.015), round(y + h / 2 + k * 0.034), round(back + d / 2)], half: [round(w / 2), round(h / 2), round(d / 2)] })
      }
      x += w + 0.015
    } else if (r < 0.16) {
      x += 0.02 + rand() * 0.04
    } else {
      const w = 0.03 + rand() * 0.028, h = tall * (0.62 + rand() * 0.32), d = 0.17 + rand() * 0.06
      put(pick(), { kind: 'box', at: [round(x + w / 2), round(y + h / 2), round(back + d / 2)], half: [round(w / 2 - 0.002), round(h / 2), round(d / 2)] })
      x += w
    }
  }
  return [...by].map(([c, boxes]) => ({ shape: boxes.length === 1 ? boxes[0] : { kind: 'join', shapes: boxes }, paint: { kind: 'faces', top: '#f2e6cc', side: c }, noShadow: true }))
}

/** How wide, tall and deep a cabin bookshelf is, and its shelves' heights. */
const SHELF_W = 0.9, SHELF_D = 0.32, ALL_BOARDS = [0.12, 0.56, 1.0, 1.44]

/**
 * A pine bookshelf crowded with books of every color, some lying in stacks, with jars, a plant and a candle among them:
 * tall, with four shelves, or shorter with the lowest `shelves` of them (the things kept for a shelf it lacks are left out).
 */
function cabinBookshelf(name: string, seed: number, shelves = 4): PropDoc {
  const rand = seeded(seed), hw = SHELF_W / 2, back = -SHELF_D / 2
  const SHELF_BOARDS = ALL_BOARDS.slice(0, shelves), SHELF_H = SHELF_BOARDS[shelves - 1] + 0.46
  const parts: PartDoc[] = [
    // the frame: sides, a crown on top, a plinth and a darker back
    ...[-1, 1].map((s): PartDoc => ({ shape: { kind: 'box', at: [s * (hw - 0.025), SHELF_H / 2, 0], half: [0.025, SHELF_H / 2, SHELF_D / 2] }, material: 'board' })),
    { shape: { kind: 'box', at: [0, SHELF_H + 0.025, 0.01], half: [hw + 0.04, 0.03, SHELF_D / 2 + 0.03], round: 0.01 }, material: 'board' },
    { shape: { kind: 'box', at: [0, 0.05, 0.005], half: [hw, 0.05, SHELF_D / 2] }, paint: { kind: 'faces', top: '#8e5a32', side: '#45281a' } },
    { shape: { kind: 'box', at: [0, SHELF_H / 2, back + 0.01], half: [hw - 0.04, SHELF_H / 2, 0.01] }, material: 'walnut' },
    ...SHELF_BOARDS.slice(1).map((y): PartDoc => ({ shape: { kind: 'box', at: [0, y - 0.015, 0], half: [hw - 0.04, 0.015, SHELF_D / 2 - 0.01] }, material: 'board' })),
  ]
  // what stands among the books, a slot on some shelves
  const tops = [...ALL_BOARDS, SHELF_H - 0.0]
  const all: { shelf: number; at: number; parts: (x: number, y: number) => PartDoc[]; w: number }[] = [
    // a glass jar with a cork
    { shelf: 1, at: 0.12 + rand() * 0.2, w: 0.1, parts: (x, y) => [
      { shape: { kind: 'cylinder', at: [x, y, -0.02], height: 0.15, r: 0.042 }, glass: { see: 0.55, mirror: 0.4 }, paint: '#9cc4e4', noShadow: true },
      { shape: { kind: 'cylinder', at: [x, y + 0.15, -0.02], height: 0.03, r: 0.03 }, paint: '#b07a45', noShadow: true },
    ] },
    // a little potted plant, its leaves hanging over the board
    { shelf: 2, at: -0.32 + rand() * 0.1, w: 0.12, parts: (x, y) => [
      { shape: { kind: 'cylinder', at: [x, y, 0], height: 0.09, r: 0.045, rTop: 0.055 }, paint: '#d8563a' },
      { shape: { kind: 'join', shapes: [{ kind: 'ball', at: [x, y + 0.13, 0], r: [0.07, 0.055, 0.07] }, { kind: 'sweep', path: [[x + 0.03, y + 0.1, 0.04], [x + 0.06, y + 0.05, 0.12], [x + 0.06, y - 0.08, 0.15]], r: 0.018 }] }, paint: { kind: 'speckle', size: 0.03, colors: ['#3e6a3c', '#6e9a52', '#24402a'] }, noShadow: true },
    ] },
    // a candle in a brass holder
    { shelf: 0, at: 0.25 + rand() * 0.1, w: 0.09, parts: (x, y) => [
      { shape: { kind: 'cylinder', at: [x, y, 0], height: 0.02, r: 0.04 }, paint: '#b8902c', noShadow: true },
      { shape: { kind: 'cylinder', at: [x, y + 0.02, 0], height: 0.14, r: 0.018 }, paint: '#f2e6cc', noShadow: true },
    ] },
    // (the trailing plant's stems go out over the crown's front edge, at z 0.2, before they hang: they ran down through it)
    // on top: a lidded basket (solid: its walls would be thinner than a coarse room's grid) and a trailing plant
    { shelf: 4, at: -0.3, w: 0.26, parts: (x, y) => [
      { shape: { kind: 'box', at: [x, y + 0.07, -0.01], half: [0.12, 0.07, 0.1], round: 0.02 }, paint: { kind: 'bands', axis: 'y', size: 0.025, colors: ['#d2a368', '#b07a45'] } },
    ] },
    { shelf: 4, at: 0.2, w: 0.16, parts: (x, y) => [
      { shape: { kind: 'cylinder', at: [x, y, 0], height: 0.1, r: 0.05, rTop: 0.06 }, paint: '#d6ccbe' },
      { shape: { kind: 'join', shapes: [{ kind: 'ball', at: [x, y + 0.13, 0], r: [0.08, 0.05, 0.08] }, { kind: 'sweep', path: [[x + 0.05, y + 0.12, 0.05], [x + 0.07, y + 0.1, 0.15], [x + 0.09, y + 0.04, 0.235], [x + 0.1, y - 0.2, 0.235], [x + 0.09, y - 0.38, 0.22]], r: 0.016 }, { kind: 'sweep', path: [[x - 0.05, y + 0.12, 0.05], [x - 0.08, y + 0.1, 0.15], [x - 0.09, y + 0.04, 0.235], [x - 0.1, y - 0.15, 0.235]], r: 0.016 }] }, paint: { kind: 'speckle', size: 0.03, colors: ['#3e6a3c', '#6e9a52', '#24402a'] }, noShadow: true },
    ] },
  ]
  const things = all.filter((t) => t.shelf === 4 || t.shelf < shelves)
  for (const t of things) parts.push(...t.parts(t.at, tops[t.shelf]))
  for (let k = 0; k < shelves; k++) {
    const y = SHELF_BOARDS[k], room = (k < shelves - 1 ? SHELF_BOARDS[k + 1] - 0.03 : SHELF_H - 0.0) - y
    const gaps = things.filter((t) => t.shelf === k).map((t): [number, number] => [t.at - t.w / 2, t.at + t.w / 2])
    parts.push(...shelfBooks(rand, y, -hw + 0.055, hw - 0.055, back + 0.025, Math.min(room - 0.04, 0.36), gaps))
  }
  return made(name, SHELF_H, parts, { materials: { board: M_board, walnut: M_walnut } })
}
export const CABIN_BOOKSHELF = cabinBookshelf('Cabin bookshelf', 7)
export const CABIN_BOOKSHELF_2 = cabinBookshelf('Second cabin bookshelf', 19)
/** The same bookshelf two shelves high, for under a window or beside a taller one. */
export const CABIN_BOOKSHELF_LOW = cabinBookshelf('Low cabin bookshelf', 31, 2)

// ---- the sofa ----

const SOFA = { kind: 'faces' as const, top: '#a8322a', side: '#6e1c1c', under: '#45281a' }
const M_sofaCloth = mat(SOFA, ['#4a1030', '#f07050'])

/** A deep red sofa on short wooden legs, with plump cushions, two pillows and a green plaid throw over one arm. */
export const CABIN_SOFA = made('Red sofa', 0.85, [
  // the base, the back and the arms
  { shape: { kind: 'box', at: [0, 0.27, 0], half: [0.6, 0.14, 0.34], round: 0.04 }, material: 'sofaCloth' },
  { shape: { kind: 'box', at: [0, 0.6, -0.27], half: [0.6, 0.25, 0.09], round: 0.06 }, material: 'sofaCloth' },
  ...[-1, 1].map((s): PartDoc => ({ shape: { kind: 'box', at: [s * 0.62, 0.43, 0.01], half: [0.08, 0.17, 0.34], round: 0.06 }, material: 'sofaCloth' })),
  // seat cushions, a little apart
  ...[-1, 1].map((s): PartDoc => ({ shape: { kind: 'box', at: [s * 0.27, 0.46, 0.04], half: [0.265, 0.06, 0.28], round: 0.04 }, paint: { kind: 'faces', top: '#d8563a', side: '#a8322a' }, noShadow: true })),
  // two pillows against the back, one cream and one green
  { shape: { kind: 'ball', at: [-0.36, 0.67, -0.12], r: [0.15, 0.13, 0.06] }, paint: '#f2e6cc', noShadow: true },
  { shape: { kind: 'ball', at: [0.33, 0.66, -0.13], r: [0.14, 0.12, 0.06] }, paint: { kind: 'bands', axis: 'x', size: 0.04, colors: ['#3e6a3c', '#24402a', '#3e6a3c', '#f2e6cc'] }, noShadow: true },
  // a plaid throw over the right arm, hanging down its side
  { shape: { kind: 'join', shapes: [{ kind: 'box', at: [0.62, 0.61, 0.06], half: [0.1, 0.02, 0.22] }, { kind: 'box', at: [0.71, 0.42, 0.06], half: [0.02, 0.2, 0.22] }] }, paint: { kind: 'bands', axis: 'z', size: 0.045, colors: ['#3e6a3c', '#24402a', '#3e6a3c', '#a8322a'] }, noShadow: true },
  // short turned legs
  ...[[-0.58, -0.3], [0.58, -0.3], [-0.58, 0.3], [0.58, 0.3]].map(([x, z]): PartDoc => ({ shape: { kind: 'cylinder', at: [x, 0, z], height: 0.13, r: 0.03, rTop: 0.022 }, material: 'walnut' })),
], { materials: { sofaCloth: M_sofaCloth, walnut: M_walnut } })

// ---- the coffee table ----

/** A low pine table with a teapot, two mugs and an open book on it, and more books on the shelf under it. */
export const COFFEE_TABLE = made('Coffee table', 0.5, [
  { shape: { kind: 'box', at: [0, 0.41, 0], half: [0.45, 0.025, 0.26], round: 0.01 }, material: 'board' },
  ...[[-0.4, -0.21], [0.4, -0.21], [-0.4, 0.21], [0.4, 0.21]].map(([x, z]): PartDoc => ({ shape: { kind: 'box', at: [x, 0.19, z], half: [0.03, 0.2, 0.03] }, material: 'darkOak' })),
  { shape: { kind: 'box', at: [0, 0.1, 0], half: [0.4, 0.015, 0.21] }, material: 'board' },
  // books on the shelf under it
  { shape: { kind: 'box', at: [-0.15, 0.135, 0], half: [0.15, 0.02, 0.11] }, paint: { kind: 'faces', top: '#2f6cc0', side: '#f2e6cc' }, noShadow: true },
  { shape: { kind: 'box', at: [-0.13, 0.175, 0.01], half: [0.13, 0.02, 0.1] }, paint: { kind: 'faces', top: '#a8322a', side: '#f2e6cc' }, noShadow: true },
  // the teapot: a round body, its lid and knob, a spout and a handle
  { shape: { kind: 'ball', at: [-0.18, 0.5, -0.04], r: [0.085, 0.07, 0.085] }, paint: '#2f6cc0' },
  { shape: { kind: 'ball', at: [-0.18, 0.57, -0.04], r: [0.045, 0.02, 0.045] }, paint: '#6aa8e8', noShadow: true },
  { shape: { kind: 'sphere', at: [-0.18, 0.6, -0.04], r: 0.015 }, paint: '#f2e6cc', noShadow: true },
  { shape: { kind: 'cone', from: [-0.11, 0.49, -0.04], to: [-0.03, 0.56, -0.04], r: 0.022, rTo: 0.012 }, paint: '#2f6cc0', noShadow: true },
  { shape: { kind: 'sweep', path: [[-0.255, 0.53, -0.04], [-0.29, 0.5, -0.04], [-0.255, 0.46, -0.04]], r: 0.012 }, paint: '#1e3a6a', noShadow: true },
  // two mugs with handles
  ...[[0.05, 0.1], [0.17, -0.06]].flatMap(([x, z]): PartDoc[] => [
    { shape: { kind: 'cut', shape: { kind: 'cylinder', at: [x, 0.435, z], height: 0.08, r: 0.035 }, hole: { kind: 'cylinder', at: [x, 0.47, z], height: 0.06, r: 0.025 } }, paint: '#f2e6cc', noShadow: true },
    { shape: { kind: 'cylinder', at: [x, 0.495, z], height: 0.008, r: 0.026 }, paint: '#7a4a1c', noShadow: true },
    { shape: { kind: 'sweep', path: [[x + 0.035, 0.495, z], [x + 0.06, 0.475, z], [x + 0.035, 0.452, z]], r: 0.009 }, paint: '#d6ccbe', noShadow: true },
  ]),
  // an open book, face up
  ...[-1, 1].map((s): PartDoc => ({ shape: { kind: 'box', at: [0.3 + s * 0.055, 0.443, 0.08], half: [0.053, 0.008, 0.075] }, paint: { kind: 'faces', top: '#f2e6cc', side: '#6e1c1c' }, noShadow: true })),
], { materials: { board: M_board, darkOak: M_darkOak } })

// ---- by the hearth ----

/** A woven basket heaped with split logs, kindling standing up behind them. */
export const LOG_BASKET = made('Log basket', 0.5, [
  { shape: { kind: 'cut', shape: { kind: 'cylinder', at: [0, 0, 0], height: 0.3, r: 0.22, rTop: 0.25 }, hole: { kind: 'cylinder', at: [0, 0.05, 0], height: 0.3, r: 0.2, rTop: 0.23 } }, paint: { kind: 'bands', axis: 'y', size: 0.03, colors: ['#d2a368', '#b07a45', '#8e5a32'] } },
  { shape: { kind: 'join', shapes: [
    { kind: 'cone', from: [-0.2, 0.26, -0.06], to: [0.21, 0.27, -0.08], r: 0.05 },
    { kind: 'cone', from: [-0.18, 0.27, 0.07], to: [0.2, 0.28, 0.06], r: 0.048 },
    { kind: 'cone', from: [-0.15, 0.36, 0.0], to: [0.17, 0.35, -0.01], r: 0.046 },
  ] }, paint: { kind: 'faces', top: '#b07a45', side: { kind: 'bands', axis: 'x', size: 0.05, colors: ['#6b4024', '#45281a'] } } },
  // the cut ends, pale
  ...[[-0.21, 0.265, -0.06], [-0.19, 0.275, 0.07], [-0.16, 0.36, 0.0]].map((p): PartDoc => ({ shape: { kind: 'ball', at: p as Vec3, r: [0.012, 0.045, 0.045] }, material: 'pine', noShadow: true })),
  { shape: { kind: 'join', shapes: [0, 1, 2].map((k): import('../../splat-engine/sceneDoc.ts').ShapeDoc => ({ kind: 'cone', from: [-0.08 + k * 0.07, 0.1, -0.12], to: [-0.1 + k * 0.08, 0.52 + k * 0.03, -0.16], r: 0.014 })) }, material: 'oak', noShadow: true },
], { materials: { pine: M_pine, oak: M_oak } })

/** A stand of iron fire tools: poker, shovel and brush on a hook. */
export const FIRE_TOOLS = made('Fire tools', 0.75, [
  { shape: { kind: 'cylinder', at: [0, 0, 0], height: 0.02, r: 0.09 }, paint: '#2b2a2e' },
  { shape: { kind: 'cone', from: [0, 0.02, 0], to: [0, 0.7, 0], r: 0.012 }, paint: '#2b2a2e' },
  { shape: { kind: 'ring', at: [0, 0.72, 0], r: 0.03, tube: 0.008 }, paint: '#b8902c', noShadow: true },
  // the tools hanging from the cross bar
  { shape: { kind: 'box', at: [0, 0.64, 0], half: [0.08, 0.008, 0.008] }, paint: '#2b2a2e', noShadow: true },
  { shape: { kind: 'cone', from: [-0.07, 0.63, 0], to: [-0.08, 0.12, 0.02], r: 0.008 }, paint: '#55545c', noShadow: true },
  { shape: { kind: 'cone', from: [-0.08, 0.12, 0.02], to: [-0.11, 0.09, 0.04], r: 0.008 }, paint: '#55545c', noShadow: true },
  { shape: { kind: 'cone', from: [0.07, 0.63, 0], to: [0.07, 0.2, 0.02], r: 0.008 }, paint: '#55545c', noShadow: true },
  { shape: { kind: 'box', at: [0.07, 0.15, 0.025], half: [0.035, 0.05, 0.006] }, paint: '#55545c', noShadow: true },
  { shape: { kind: 'cone', from: [0.0, 0.62, 0.02], to: [0.0, 0.22, 0.04], r: 0.008 }, paint: '#7a4a1c', noShadow: true },
  { shape: { kind: 'ball', at: [0.0, 0.17, 0.045], r: [0.03, 0.06, 0.022] }, paint: '#2a1a14', noShadow: true },
])

// ---- in the corners ----

/** A big fern in a terracotta pot, its fronds arching out every way. */
export const POTTED_FERN = made('Potted fern', 0.8, [
  { shape: { kind: 'cylinder', at: [0, 0, 0], height: 0.3, r: 0.14, rTop: 0.18 }, paint: { kind: 'faces', top: '#45281a', side: { kind: 'bands', axis: 'y', size: 0.1, colors: ['#d8563a', '#d8563a', '#a8322a'] } } },
  { shape: { kind: 'join', shapes: Array.from({ length: 9 }, (_, k): import('../../splat-engine/sceneDoc.ts').ShapeDoc => {
    const a = (k * 137.5 * Math.PI) / 180, lean = 0.22 + (k % 3) * 0.06, up = 0.62 - (k % 3) * 0.1
    const c = Math.cos(a), sn = Math.sin(a)
    return { kind: 'sweep', path: [[round(c * 0.04), 0.28, round(sn * 0.04)], [round(c * lean * 0.5), round(up), round(sn * lean * 0.5)], [round(c * lean), round(up + 0.05), round(sn * lean)], [round(c * lean * 1.45), round(up - 0.16), round(sn * lean * 1.45)]], r: 0.03, rTo: 0.012 }
  }) }, paint: { kind: 'speckle', size: 0.035, colors: ['#3e6a3c', '#6e9a52', '#24402a', '#3e6a3c'] }, noShadow: true },
])

/** A rug of reds and blues with a cream border and a medallion in the middle, tasseled at both ends. */
export const PATTERNED_RUG = made('Patterned rug', 0.05, [
  { shape: { kind: 'box', at: [0, 0.005, 0], half: [0.7, 0.005, 0.48] }, paint: '#f2e6cc', noShadow: true },
  { shape: { kind: 'box', at: [0, 0.008, 0], half: [0.64, 0.005, 0.42] }, paint: '#6e1c1c', noShadow: true, laid: true },
  { shape: { kind: 'box', at: [0, 0.011, 0], half: [0.56, 0.005, 0.34] }, paint: { kind: 'bands', axis: 'x', size: 0.08, colors: ['#a8322a', '#a8322a', '#1e3a6a'] }, noShadow: true, laid: true },
  { shape: { kind: 'ball', at: [0, 0.012, 0], r: [0.26, 0.006, 0.18] }, paint: '#1e3a6a', noShadow: true, laid: true },
  { shape: { kind: 'ball', at: [0, 0.014, 0], r: [0.13, 0.006, 0.09] }, paint: '#b8902c', noShadow: true, laid: true },
  ...[-1, 1].map((s): PartDoc => ({ shape: { kind: 'box', at: [s * 0.74, 0.004, 0], half: [0.04, 0.004, 0.44] }, paint: { kind: 'bands', axis: 'z', size: 0.03, colors: ['#f2e6cc', '#d6ccbe'] }, noShadow: true })),
])

/** The living room's pieces as the library lists them. */
export const LIVING_ROOM_MADE: MadeProp[] = [
  { id: 'cabin-room', tags: ['indoor'], kind: 'land', about: 'A log cabin living room seen as a dollhouse, its near walls taken away as the view turns, with a big window onto a yard where the weather falls, and sunbeams through it by day', prop: CABIN_ROOM },
  { id: 'stone-fireplace', tags: ['building', 'lamp'], kind: 'prop', about: 'A stone fireplace up to the ceiling with a wooden mantel, a clock and a log fire that is always going', prop: STONE_FIREPLACE },
  { id: 'rocking-chair', tags: ['thing'], kind: 'prop', about: 'A wooden rocking chair with a spindle back and a red cushion, rocking gently', prop: ROCKING_CHAIR },
  { id: 'sleeping-dog', tags: ['animal'], kind: 'prop', group: 'living', about: 'A golden dog asleep with its head on its paws, breathing, an ear twitching and its tail thumping now and then', prop: SLEEPING_DOG },
  { id: 'birdcage', tags: ['animal', 'thing'], kind: 'prop', group: 'living', about: 'A blue bird hopping on its perch in a round brass cage hung from an iron stand', prop: BIRDCAGE },
  { id: 'lamp-table', tags: ['thing', 'lamp'], kind: 'prop', about: 'A small round table with an oil lamp that lights when it gets dark, and a red book', prop: LAMP_TABLE },
  { id: 'braided-rug', tags: ['thing'], kind: 'prop', about: 'An oval braided rug in reds, greens and cream', prop: BRAIDED_RUG },
  { id: 'cabin-bookshelf', tags: ['thing'], kind: 'prop', about: 'A tall pine bookshelf crowded with books of every color, some in stacks, with a jar, a plant, a candle and a basket among them', prop: CABIN_BOOKSHELF },
  { id: 'cabin-bookshelf-2', tags: ['thing'], kind: 'prop', about: 'A second pine bookshelf, its books and things in another order', prop: CABIN_BOOKSHELF_2 },
  { id: 'cabin-bookshelf-low', tags: ['thing'], kind: 'prop', about: 'A low pine bookshelf two shelves high, crowded with books, with a candle among them and a basket and a trailing plant on top', prop: CABIN_BOOKSHELF_LOW },
  { id: 'red-sofa', tags: ['thing'], kind: 'prop', about: 'A deep red sofa with plump cushions, two pillows and a green plaid throw over one arm', prop: CABIN_SOFA },
  { id: 'coffee-table', tags: ['thing'], kind: 'prop', about: 'A low pine table set with a blue teapot, two mugs and an open book, with more books underneath', prop: COFFEE_TABLE },
  { id: 'log-basket', tags: ['thing'], kind: 'prop', about: 'A woven basket heaped with split logs and kindling', prop: LOG_BASKET },
  { id: 'fire-tools', tags: ['thing'], kind: 'prop', about: 'An iron stand of fire tools: a poker, a shovel and a brush', prop: FIRE_TOOLS },
  { id: 'potted-fern', tags: ['plant'], kind: 'prop', group: 'living', about: 'A big fern in a terracotta pot, its fronds arching out every way', prop: POTTED_FERN },
  { id: 'patterned-rug', tags: ['thing'], kind: 'prop', about: 'A red and blue rug with a cream border, a medallion in the middle and tassels', prop: PATTERNED_RUG },
]

/** The fireplace's foot: against the back wall, left of the window. */
const HEARTH: Vec3 = [-0.35, 0, ROOM.from[2] + 0.28]
/** How big the fireplace stands here. */
const HEARTH_SIZE = 0.92
/** The mantel's top, where candles stand. */
const MANTEL = round(1.41 * HEARTH_SIZE)
/** Candles stand as small as their flames allow (a fire's bed is at least 0.02 across). */
const CANDLE = 0.92
/** The turn that faces something standing at `from` toward `to`. */
const facing = (from: Vec3, to: Vec3) => Math.round((Math.atan2(to[0] - from[0], to[2] - from[2]) * 180) / Math.PI)
const CHAIR: Vec3 = [-0.78, 0, 0.3]
/** A cabin bookshelf's foot against the left wall: its back is half its depth behind its foot. */
const SHELF_X = round(ROOM.from[0] + SHELF_D / 2 + 0.01)
/** The coffee table, on the patterned rug in front of the sofa. */
const TABLE: Vec3 = [0.5, 0, 0.35]

/** The cabin living room: the room and the pieces set down in it. */
export const LIVING_ROOM_PROJECT: SceneProject = {
  kind: 'blobscape-project',
  version: 1,
  name: 'Cabin living room',
  loop: LIVING_ROOM_LOOP,
  land: 'cabin-room',
  props: [
    // the hearth: the fireplace with candles on its mantel, logs in a basket and the fire tools beside it
    { prop: 'stone-fireplace', at: HEARTH, turn: 0, size: HEARTH_SIZE },
    { prop: 'lit-candle', at: [-0.98, MANTEL, -1.18], turn: 0, size: CANDLE },
    { prop: 'short-candle', at: [0.25, MANTEL, -1.16], turn: 0, size: CANDLE },
    { prop: 'log-basket', at: [-1.3, 0, -1.28], turn: 20, size: 1 },
    { prop: 'fire-tools', at: [0.42, 0, -1.12], turn: -20, size: 1 },
    // the braided rug before it, the dog asleep on it and the rocking chair drawn up
    { prop: 'braided-rug', at: [-0.35, 0, -0.4], turn: 0, size: 1 },
    { prop: 'sleeping-dog', at: [-0.2, 0.012, -0.45], turn: 160, size: 1 },
    { prop: 'rocking-chair', at: CHAIR, turn: facing(CHAIR, [HEARTH[0], 0, HEARTH[2] + 0.5]), size: 1 },
    // two cabin bookshelves along the left wall and a fern in the corner
    { prop: 'cabin-bookshelf', at: [SHELF_X, 0, -0.58], turn: 90, size: 1 },
    { prop: 'cabin-bookshelf-2', at: [SHELF_X, 0, 0.38], turn: 90, size: 1 },
    { prop: 'potted-fern', at: [-1.3, 0, 1.28], turn: 0, size: 1 },
    // the sofa against the right wall, the coffee table set for tea on the patterned rug, and the lamp in the corner
    { prop: 'patterned-rug', at: [0.62, 0, 0.35], turn: 90, size: 1 },
    { prop: 'red-sofa', at: [1.2, 0, 0.3], turn: -90, size: 1 },
    { prop: 'coffee-table', at: TABLE, turn: 90, size: 1 },
    { prop: 'short-candle', at: [round(TABLE[0] - 0.17), 0.435, round(TABLE[2] + 0.05)], turn: 0, size: CANDLE },
    { prop: 'lamp-table', at: [1.28, 0, 1.25], turn: 30, size: 1 },
    // the bird by the window
    { prop: 'birdcage', at: [1.22, 0, -1.0], turn: 200, size: 1 },
    // pines outside the window
    { prop: 'camp-pine', at: [0.4, 0, -2.5], turn: 0, size: 0.8 },
    { prop: 'camp-pine', at: [1.4, 0, -2.95], turn: 70, size: 1.0 },
    { prop: 'camp-pine', at: [-0.9, 0, -3.0], turn: 140, size: 1.1 },
  ],
}
