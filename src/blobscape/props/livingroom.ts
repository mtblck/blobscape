import type { Vec3 } from '../../splat-core/blobs.ts'
import type { PropDoc, SceneProject } from '../../splat-engine/project.ts'
import type { PartDoc, SceneDoc } from '../../splat-engine/sceneDoc.ts'
import { sunThrough } from '../../splat-engine/sunbeams.ts'
import type { MadeProp } from './garden.ts'

/**
 * A cozy cabin living room (Matt, 2026-11-29), a square room seen from outside as a dollhouse is: the walls are
 * marked `cutaway`, so the ones between the view and the room are taken away as it turns, and there is no ceiling.
 * Bookshelves line two walls, a stone fireplace has a fire going (the shared fire recipe), a rocking chair rocks a
 * little by it, a dog sleeps on the rug, and a blue bird hops in a cage on a stand. A big window beside the
 * fireplace looks out on a yard behind the cabin (`outdoors`), where the shared weather falls and lies; by day a low
 * sun comes in through it as beams through dusty air onto the floor (`sunThrough`, sunbeams.ts).
 * Each thing is a library piece written on its own (docs/scenes-from-props.md); data only, as a scene description is.
 */

/** The seconds before the scene repeats. */
export const LIVING_ROOM_LOOP = 12

/** The colors every piece here carries, so any of them can stand alone in Scene Creator. */
const PALETTE = [
  '#140e0c', '#2a1a14', '#45281a', '#6b4024', '#8e5a32', '#b07a45', '#d2a368', '#f2e6cc',
  '#2b2a2e', '#55545c', '#7a726a', '#a89e92', '#d6ccbe', '#6e1c1c', '#a8322a', '#d8563a',
  '#24402a', '#3e6a3c', '#6e9a52', '#1e3a6a', '#2f6cc0', '#6aa8e8', '#7a4a1c', '#c08a3c',
  '#e8b866', '#b8902c', '#ffb04a', '#ffe68a', '#9cc4e4', '#e8f0f4',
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
const WINDOW = { at: [1.14, 1.25, -1.62] as Vec3, half: [0.36, 0.5] as [number, number] }

/** A prop written on the origin, framed for its card. */
function made(name: string, tall: number, parts: PartDoc[], more: Partial<Pick<SceneDoc, 'bones' | 'moves' | 'lights' | 'fires'>> = {}): PropDoc {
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

// ---- the room ----

const PLANKS = { kind: 'bands' as const, axis: 'x' as const, size: 0.17, colors: ['#8e5a32', '#6b4024', '#b07a45', '#6b4024', '#8e5a32', '#45281a'] }
/** Log walls: courses of round logs, light on the log and dark in the chinking between. */
const LOGS = { kind: 'bands' as const, axis: 'y' as const, size: 0.055, colors: ['#8e5a32', '#b07a45', '#8e5a32', '#45281a'] }

/** A log wall on its own bone at the wall's middle, marked to be taken away when it stands between the view and the room. */
const WALL = (name: string, at: Vec3) => ({ name, at, cutaway: true })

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
    // the yard behind and the walls are well past a small scene's room
    big: true,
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
      shafts: sunThrough({ ...WINDOW, facing: 'z' }, SUN, { color: '#ffa850', across: 2, seen: 0.6, strength: 0.85 }),
    },
    bones: [
      WALL('back wall', [0, 0, -1.66]),
      WALL('left wall', [-1.66, 0, 0]),
      WALL('right wall', [1.66, 0, 0]),
      WALL('front wall', [0, 0, 1.66]),
    ],
    parts: [
      // the floor, its edge showing where the walls are taken away
      { shape: { kind: 'box', at: [0, -0.06, 0], half: [1.6, 0.06, 1.6] }, paint: { kind: 'faces', top: PLANKS, side: '#45281a', under: '#2a1a14' } },
      // log walls; the back one has the window cut through it, and the side walls stand between the back and front
      { shape: { kind: 'cut', shape: { kind: 'box', at: [0, 1.04, -1.66], half: [1.72, 1.16, 0.06] }, hole: { kind: 'box', at: [WINDOW.at[0], WINDOW.at[1], -1.66], half: [WINDOW.half[0], WINDOW.half[1], 0.12] } }, paint: LOGS, bone: 'back wall', laid: true },
      { shape: { kind: 'box', at: [-1.66, 1.04, 0], half: [0.06, 1.16, 1.6] }, paint: LOGS, bone: 'left wall', laid: true },
      { shape: { kind: 'box', at: [1.66, 1.04, 0], half: [0.06, 1.16, 1.6] }, paint: LOGS, bone: 'right wall', laid: true },
      { shape: { kind: 'box', at: [0, 1.04, 1.66], half: [1.72, 1.16, 0.06] }, paint: LOGS, bone: 'front wall', laid: true },
      // the window: its sill, its frame and the cross of its bars
      { shape: { kind: 'box', at: [WINDOW.at[0], WINDOW.at[1] - WINDOW.half[1] - 0.03, -1.6], half: [WINDOW.half[0] + 0.08, 0.035, 0.09] }, paint: '#d2a368', bone: 'back wall' },
      { shape: { kind: 'box', at: [WINDOW.at[0], WINDOW.at[1] + WINDOW.half[1] + 0.03, -1.585], half: [WINDOW.half[0] + 0.06, 0.035, 0.03] }, paint: '#b07a45', bone: 'back wall' },
      ...[-1, 1].map((s): PartDoc => ({ shape: { kind: 'box', at: [WINDOW.at[0] + s * (WINDOW.half[0] + 0.03), WINDOW.at[1], -1.585], half: [0.035, WINDOW.half[1] + 0.06, 0.03] }, paint: '#b07a45', bone: 'back wall' })),
      { shape: { kind: 'box', at: [WINDOW.at[0], WINDOW.at[1], -1.655], half: [0.018, WINDOW.half[1], 0.018] }, paint: '#d2a368', bone: 'back wall' },
      { shape: { kind: 'box', at: [WINDOW.at[0], WINDOW.at[1] + 0.06, -1.655], half: [WINDOW.half[0], 0.018, 0.018] }, paint: '#d2a368', bone: 'back wall' },
      // the door in the right wall, with its handle
      { shape: { kind: 'box', at: [1.585, 0.98, 0.85], half: [0.03, 0.98, 0.4] }, paint: { kind: 'bands', axis: 'z', size: 0.13, colors: ['#6b4024', '#45281a'] }, bone: 'right wall' },
      { shape: { kind: 'sphere', at: [1.55, 0.98, 0.55], r: 0.03 }, paint: '#b8902c', noShadow: true, bone: 'right wall' },
      // the yard behind the cabin, with a few stones
      { shape: { kind: 'box', at: [0.2, -0.08, -2.5], half: [1.5, 0.1, 0.78] }, paint: { kind: 'clumps', size: 0.22, base: '#3e6a3c', colors: ['#24402a', '#6e9a52'] } },
      ...[[0.3, -2.0, 0.08], [1.5, -2.0, 0.06], [-1.0, -2.3, 0.1], [-0.4, -3.1, 0.09]].map(([x, z, r]): PartDoc => ({ shape: { kind: 'ball', at: [x, 0.02, z], r: [r * 1.3, r * 0.7, r] }, paint: '#7a726a' })),
    ],
  },
}

// ---- the fireplace ----

const STONES = { kind: 'bricks' as const, size: [0.17, 0.11] as [number, number], colors: ['#7a726a', '#a89e92', '#55545c', '#a89e92'], line: '#2b2a2e' }
/** A stone fireplace to the ceiling with a wooden mantel, a log fire that is always going, and a clock on the mantel. */
export const STONE_FIREPLACE = made('Stone fireplace', 2.3, [
  // the chimney breast with the fire's opening, its sooty back, and the breast going on up to the ceiling
  { shape: { kind: 'cut', shape: { kind: 'box', at: [0, 0.66, 0], half: [0.72, 0.66, 0.28] }, hole: { kind: 'box', at: [0, 0.38, 0.14], half: [0.34, 0.36, 0.26] } }, paint: STONES },
  { shape: { kind: 'box', at: [0, 0.38, -0.13], half: [0.34, 0.36, 0.02] }, paint: '#140e0c', noShadow: true },
  { shape: { kind: 'box', at: [0, 1.82, -0.06], half: [0.5, 0.5, 0.22] }, paint: STONES },
  // the hearth stone and the mantel
  { shape: { kind: 'box', at: [0, 0.03, 0.42], half: [0.84, 0.03, 0.16] }, paint: { kind: 'speckle', size: 0.05, colors: ['#7a726a', '#55545c'] } },
  { shape: { kind: 'box', at: [0, 1.36, 0.06], half: [0.82, 0.05, 0.3], round: 0.012 }, paint: { kind: 'faces', top: '#8e5a32', side: '#6b4024', under: '#45281a' } },
  // iron firedogs and the logs across them
  ...[-0.2, 0.2].map((x): PartDoc => ({ shape: { kind: 'box', at: [x, 0.06, 0.08], half: [0.02, 0.06, 0.16] }, paint: '#2b2a2e' })),
  { shape: { kind: 'cone', from: [-0.26, 0.11, 0.0], to: [0.26, 0.11, 0.08], r: 0.055, rTo: 0.05 }, paint: { kind: 'bands', axis: 'x', size: 0.05, colors: ['#6b4024', '#2a1a14'] } },
  { shape: { kind: 'cone', from: [-0.2, 0.18, 0.16], to: [0.24, 0.17, 0.02], r: 0.048, rTo: 0.042 }, paint: { kind: 'bands', axis: 'x', size: 0.05, colors: ['#2a1a14', '#6b4024'] } },
  // a clock and a jar on the mantel
  { shape: { kind: 'box', at: [-0.42, 1.52, 0.24], half: [0.1, 0.11, 0.05], round: 0.02 }, paint: '#6b4024' },
  { shape: { kind: 'ball', at: [-0.42, 1.53, 0.29], r: [0.065, 0.065, 0.012] }, paint: '#f2e6cc', noShadow: true, laid: true },
  { shape: { kind: 'cylinder', at: [0.44, 1.41, 0.24], height: 0.14, r: 0.045, rTop: 0.035 }, paint: '#3e6a3c' },
], {
  // the fire is going whatever the hour: a fireplace is for a room, which is lit by it day and night
  fires: [{ at: [0, 0.16, 0.08], r: 0.15, height: 0.48, sparks: 1.2, lit: 'always', seed: 3, sheltered: true }],
  lights: [{ at: [0, 0.42, 0.5], color: '#f59a2a', strength: 2.8, range: 2.6, lit: 'always', flicker: { by: 0.25, times: 11 }, fire: 0 }],
})

// ---- the rocking chair ----

/** How far over the floor the runners' curve is centered: the chair rocks about that point. */
const ROCK_R = 0.9
const round = (v: number) => Math.round(v * 1e4) / 1e4
const runner = (x: number): Vec3[] => [-0.42, -0.28, -0.14, 0, 0.14, 0.28, 0.42].map((a) => [x, round(ROCK_R - ROCK_R * Math.cos(a)), round(ROCK_R * Math.sin(a))])
/** A wooden rocking chair with a spindle back and a red cushion, rocking gently on its curved runners. */
export const ROCKING_CHAIR = made('Rocking chair', 1.1, [
  ...[-0.22, 0.22].map((x): PartDoc => ({ shape: { kind: 'sweep', path: runner(x), r: 0.025 }, paint: '#6b4024', bone: 'chair' })),
  // legs from the runners up to the seat
  ...[[-0.21, 0.17], [0.21, 0.17], [-0.21, -0.17], [0.21, -0.17]].map(([x, z]): PartDoc => ({ shape: { kind: 'cone', from: [x, 0.03, z], to: [x, 0.43, z], r: 0.022 }, paint: '#8e5a32', bone: 'chair' })),
  { shape: { kind: 'box', at: [0, 0.44, 0], half: [0.25, 0.025, 0.22], round: 0.01 }, paint: '#8e5a32', bone: 'chair' },
  { shape: { kind: 'ball', at: [0, 0.49, 0.01], r: [0.21, 0.035, 0.19] }, paint: { kind: 'bands', axis: 'x', size: 0.06, colors: ['#a8322a', '#6e1c1c', '#a8322a', '#f2e6cc'] }, bone: 'chair' },
  // the back: two posts leaning back, a top rail and spindles between
  ...[-0.23, 0.23].map((x): PartDoc => ({ shape: { kind: 'cone', from: [x, 0.42, -0.2], to: [x * 1.05, 1.08, -0.34], r: 0.025, rTo: 0.02 }, paint: '#6b4024', bone: 'chair' })),
  { shape: { kind: 'sweep', path: [[-0.25, 1.04, -0.33], [0, 1.08, -0.35], [0.25, 1.04, -0.33]], r: 0.035 }, paint: '#6b4024', bone: 'chair' },
  ...[-0.12, -0.04, 0.04, 0.12].map((x): PartDoc => ({ shape: { kind: 'cone', from: [x, 0.46, -0.2], to: [x, 1.02, -0.33], r: 0.012 }, paint: '#8e5a32', bone: 'chair' })),
  // arms on posts
  ...[-0.26, 0.26].flatMap((x): PartDoc[] => [
    { shape: { kind: 'sweep', path: [[x, 0.68, -0.26], [x * 1.04, 0.7, 0], [x * 1.04, 0.67, 0.2]], r: 0.026 }, paint: '#8e5a32', bone: 'chair' },
    { shape: { kind: 'cone', from: [x * 0.92, 0.44, 0.16], to: [x * 1.03, 0.67, 0.18], r: 0.018 }, paint: '#6b4024', bone: 'chair' },
  ]),
], {
  bones: [{ name: 'chair', at: [0, ROCK_R, 0] }],
  // a slow rock, as if someone just got up from it
  moves: [{ kind: 'sway', bone: 'chair', axis: 'x', degrees: 3, times: 2 }],
})

// ---- the sleeping dog ----

const COAT = { kind: 'faces' as const, top: '#f2e6cc', side: '#d6ccbe', under: '#a89e92' }
const PATCH = '#6b4024'
/** A cream and brown dog lying asleep, its head on its front paws: it breathes, and now and then an ear twitches and its tail thumps. */
export const SLEEPING_DOG = made('Sleeping dog', 0.3, [
  // body, chest and haunch lying along x, head toward +x
  { shape: { kind: 'ball', at: [0, 0.13, 0], r: [0.3, 0.13, 0.15] }, paint: COAT, bone: 'body' },
  { shape: { kind: 'ball', at: [0.2, 0.14, 0], r: [0.15, 0.13, 0.14] }, paint: COAT, bone: 'body' },
  { shape: { kind: 'ball', at: [-0.2, 0.12, 0.02], r: [0.15, 0.12, 0.15] }, paint: COAT, bone: 'body' },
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
  { shape: { kind: 'sweep', path: [[-0.43, 0.08, 0], [-0.55, 0.05, 0.08], [-0.56, 0.035, 0.2], [-0.48, 0.03, 0.27]], r: 0.04, rTo: 0.022 }, paint: '#d6ccbe', bone: 'tail', noShadow: true },
], {
  bones: [
    { name: 'body', at: [0, 0.01, 0] },
    { name: 'head', at: [0.32, 0.06, 0.02], parent: 'body' },
    { name: 'ear', at: [0.38, 0.14, 0.08], parent: 'head' },
    { name: 'tail', at: [-0.42, 0.08, 0], parent: 'body' },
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
const CAGE: Vec3 = [0.2, 0.96, 0]
const BARS = 12
/** A blue bird in a round brass cage hung from an iron stand: the cage sways a little, the bird hops on its perch and looks about. */
export const BIRDCAGE = made('Birdcage on a stand', 1.5, [
  // the stand: a round foot, a pole and an arm curling over
  { shape: { kind: 'cylinder', at: [0, 0, 0], height: 0.035, r: 0.17 }, paint: '#2b2a2e' },
  { shape: { kind: 'cylinder', at: [0, 0.03, 0], height: 1.38, r: 0.018 }, paint: '#2b2a2e' },
  { shape: { kind: 'sweep', path: [[0, 1.4, 0], [0.07, 1.47, 0], [0.16, 1.47, 0], [CAGE[0], 1.43, 0]], r: 0.014 }, paint: '#2b2a2e', noShadow: true },
  // the cage: a tray, rings and bars, a dome of bent bars, and its hook
  { shape: { kind: 'cylinder', at: [CAGE[0], CAGE[1] - 0.04, 0], height: 0.04, r: 0.17 }, paint: '#b8902c', bone: 'cage' },
  ...[CAGE[1] + 0.005, CAGE[1] + 0.27].map((y): PartDoc => ({ shape: { kind: 'ring', at: [CAGE[0], y, 0], r: 0.15, tube: 0.008 }, paint: '#b8902c', bone: 'cage', noShadow: true })),
  ...Array.from({ length: BARS }, (_, k): PartDoc => {
    const a = (k / BARS) * Math.PI * 2, x = +(CAGE[0] + 0.15 * Math.cos(a)).toFixed(4), z = +(0.15 * Math.sin(a)).toFixed(4)
    return { shape: { kind: 'cylinder', at: [x, CAGE[1], z], height: 0.27, r: 0.006 }, paint: '#b8902c', bone: 'cage', noShadow: true }
  }),
  ...Array.from({ length: BARS / 2 }, (_, k): PartDoc => {
    const a = (k / (BARS / 2)) * Math.PI, c = Math.cos(a), s = Math.sin(a)
    const at = (r: number, y: number): Vec3 => [+(CAGE[0] + r * c).toFixed(4), y, +(r * s).toFixed(4)]
    const back = (r: number, y: number): Vec3 => [+(CAGE[0] - r * c).toFixed(4), y, +(-r * s).toFixed(4)]
    return { shape: { kind: 'sweep', path: [at(0.15, CAGE[1] + 0.27), at(0.11, CAGE[1] + 0.36), [CAGE[0], CAGE[1] + 0.395, 0], back(0.11, CAGE[1] + 0.36), back(0.15, CAGE[1] + 0.27)], r: 0.006 }, paint: '#b8902c', bone: 'cage', noShadow: true }
  }),
  { shape: { kind: 'sweep', path: [[CAGE[0], CAGE[1] + 0.36, 0], [CAGE[0], 1.48, 0]], r: 0.012 }, paint: '#b8902c', bone: 'cage', noShadow: true },
  // the perch across the cage
  { shape: { kind: 'cone', from: [CAGE[0] - 0.13, CAGE[1] + 0.08, 0], to: [CAGE[0] + 0.13, CAGE[1] + 0.08, 0], r: 0.008 }, paint: '#8e5a32', bone: 'cage', noShadow: true },
  // the bird: a blue body with a pale breast, wings and tail, and a head that turns
  { shape: { kind: 'ball', at: [CAGE[0], CAGE[1] + 0.125, 0], r: [0.045, 0.042, 0.035] }, paint: { kind: 'faces', top: '#2f6cc0', side: '#2f6cc0', under: '#6aa8e8', up: 0.2 }, bone: 'bird' },
  ...[0.03, -0.03].map((z): PartDoc => ({ shape: { kind: 'ball', at: [CAGE[0] - 0.008, CAGE[1] + 0.13, z], r: [0.036, 0.026, 0.01] }, paint: '#1e3a6a', bone: 'bird', noShadow: true })),
  { shape: { kind: 'cone', from: [CAGE[0] - 0.035, CAGE[1] + 0.115, 0], to: [CAGE[0] - 0.085, CAGE[1] + 0.085, 0], r: 0.022, rTo: 0.008 }, paint: '#1e3a6a', bone: 'tail', noShadow: true },
  { shape: { kind: 'sphere', at: [CAGE[0] + 0.03, CAGE[1] + 0.17, 0], r: 0.03 }, paint: '#2f6cc0', bone: 'head' },
  { shape: { kind: 'cone', from: [CAGE[0] + 0.05, CAGE[1] + 0.168, 0], to: [CAGE[0] + 0.085, CAGE[1] + 0.162, 0], r: 0.014, rTo: 0.004 }, paint: '#e8b866', bone: 'head', noShadow: true },
  ...[0.022, -0.022].map((z): PartDoc => ({ shape: { kind: 'sphere', at: [CAGE[0] + 0.042, CAGE[1] + 0.178, z], r: 0.006 }, paint: '#140e0c', bone: 'head', noShadow: true })),
], {
  bones: [
    { name: 'cage', at: [CAGE[0], 1.43, 0] },
    { name: 'bird', at: [CAGE[0], CAGE[1] + 0.085, 0], parent: 'cage' },
    { name: 'head', at: [CAGE[0] + 0.02, CAGE[1] + 0.15, 0], parent: 'bird' },
    { name: 'tail', at: [CAGE[0] - 0.035, CAGE[1] + 0.115, 0], parent: 'bird' },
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
  { shape: { kind: 'cylinder', at: [0, 0.04, 0], height: 0.52, r: 0.028 }, paint: '#6b4024' },
  ...[0, 120, 240].map((d): PartDoc => {
    const a = (d * Math.PI) / 180
    return { shape: { kind: 'cone', from: [0, 0.08, 0], to: [+(0.17 * Math.cos(a)).toFixed(4), 0.015, +(0.17 * Math.sin(a)).toFixed(4)], r: 0.022, rTo: 0.015 }, paint: '#6b4024' }
  }),
  // the oil lamp: a brass foot and font, its glass chimney glowing once lit
  { shape: { kind: 'cylinder', at: [0.04, 0.58, 0.02], height: 0.03, r: 0.06 }, paint: '#b8902c' },
  { shape: { kind: 'ball', at: [0.04, 0.65, 0.02], r: [0.055, 0.045, 0.055] }, paint: '#b8902c' },
  { shape: { kind: 'cylinder', at: [0.04, 0.69, 0.02], height: 0.15, r: 0.032, rTop: 0.026 }, paint: '#ffe68a', glow: true, lit: 'dark', unlit: '#d6ccbe', noShadow: true },
  // a red book lying on the table
  { shape: { kind: 'box', at: [-0.09, 0.59, -0.05], half: [0.07, 0.015, 0.095] }, paint: { kind: 'split', axis: 'y', at: 0.588, below: '#f2e6cc', above: '#a8322a' } },
], {
  lights: [{ at: [0.04, 0.78, 0.02], color: '#ffd27a', strength: 1.3, range: 1.6, lit: 'dark', flicker: { by: 0.06, times: 7 } }],
})

/** An oval braided rug in reds, greens and cream. */
export const BRAIDED_RUG = made('Braided rug', 0.1, [
  { shape: { kind: 'ball', at: [0, 0.008, 0], r: [0.8, 0.018, 0.55] }, paint: { kind: 'bands', axis: 'x', size: 0.07, colors: ['#a8322a', '#6e1c1c', '#3e6a3c', '#f2e6cc', '#d8563a', '#24402a'] }, noShadow: true },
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
]

/** A bookshelf from the library's pieces against a wall: its back is this far behind its foot. */
const SHELF_BACK = 0.13
/** How big the bookshelves stand here: taller than the ruined library's, nearly to the beams. */
const SHELF = 1.3
/** The fireplace's foot: against the back wall, left of the window. */
const HEARTH: Vec3 = [-0.1, 0, ROOM.from[2] + 0.28]
/** The turn that faces something standing at `from` toward `to`. */
const facing = (from: Vec3, to: Vec3) => Math.round((Math.atan2(to[0] - from[0], to[2] - from[2]) * 180) / Math.PI)
const CHAIR: Vec3 = [-0.75, 0, 0.25]

/** The cabin living room: the room and the pieces set down in it. */
export const LIVING_ROOM_PROJECT: SceneProject = {
  kind: 'blobscape-project',
  version: 1,
  name: 'Cabin living room',
  loop: LIVING_ROOM_LOOP,
  land: 'cabin-room',
  props: [
    { prop: 'stone-fireplace', at: HEARTH, turn: 0, size: 0.92 },
    { prop: 'braided-rug', at: [-0.1, 0, -0.25], turn: 0, size: 1 },
    { prop: 'sleeping-dog', at: [0.05, 0.012, -0.5], turn: 160, size: 1 },
    { prop: 'rocking-chair', at: CHAIR, turn: facing(CHAIR, [HEARTH[0], 0, HEARTH[2] + 0.5]), size: 1 },
    { prop: 'lamp-table', at: [-1.08, 0, -0.45], turn: 30, size: 1 },
    { prop: 'birdcage', at: [1.2, 0, -0.95], turn: 200, size: 1 },
    // bookshelves line the left wall, and a low one stands against the back wall in the corner
    ...[-0.85, 0, 0.85].map((z) => ({ prop: 'tall-bookshelf', at: [ROOM.from[0] + SHELF_BACK * SHELF, 0, z] as Vec3, turn: 90, size: SHELF })),
    { prop: 'low-bookshelf', at: [-1.18, 0, ROOM.from[2] + SHELF_BACK * SHELF], turn: 0, size: SHELF },
    // pines outside the window
    { prop: 'camp-pine', at: [0.4, 0, -2.4], turn: 0, size: 0.8 },
    { prop: 'camp-pine', at: [1.4, 0, -2.85], turn: 70, size: 1.0 },
    { prop: 'camp-pine', at: [-0.9, 0, -2.9], turn: 140, size: 1.1 },
  ],
}
