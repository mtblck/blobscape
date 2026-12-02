import type { Vec3 } from '../../splat-core/blobs.ts'
import type { PropDoc, SceneProject } from '../../splat-engine/project.ts'
import type { MoveDoc, PaintDoc, PartDoc, SceneDoc, ShapeDoc } from '../../splat-engine/sceneDoc.ts'
import type { MadeProp } from './garden.ts'

/**
 * A canal corner at night (2026-11-30), a test of three things at once: paint finer than the cut (old stone and
 * plaster weathered blob by blob: streaks under every ledge, damp blotches, a tide mark along the water), a few strong
 * lights in a dark scene throwing their light off the moving water onto the walls (the shared caustics recipe,
 * `WaterDoc.caustics`), and small motion everywhere (ivy and flowers that rustle a blob at a time, smoke curling from
 * a chimney, the water's own swell rocking a moored boat). The land is the canal between its two quays; a stone
 * footbridge, two old houses (one with a lit shop window) and a lamp are pieces of their own, with the library's
 * rowing boat and fern. Data only, as a scene description is (docs/scenes-from-props.md).
 */

/** The seconds before the scene repeats. */
export const CANAL_LOOP = 12

/** Night blues, old stone, plaster, damp green, ivy, lamplight and the water. */
const PALETTE = [
  '#07090f', '#0e1420', '#182236', '#243450', '#36496a', '#566c8e', '#8a9cb8', '#c8d2e0',
  '#1a1714', '#2c2722', '#433b33', '#5e544a', '#80746a', '#a2968a', '#4a3226', '#6e4a34',
  '#946a4a', '#b89068', '#1c2a1e', '#2c4028', '#4a6436', '#7a9a4e', '#b4466a', '#e888a0',
  '#e6c84e', '#e07028', '#ffae40', '#ffd884', '#fff4d0', '#0c2630', '#164452', '#2a6a74',
]
const SKY: [string, string] = ['#07090f', '#243450']
/** A low moon behind the houses: the baked light is its cold light, and the lamps do the rest live. */
const LIGHT: SceneDoc['light'] = { from: [-0.5, 0.8, -0.6], ambient: 0.4, shadow: 0.7, crevice: 0.5, ramp: 0.3 }
const LOOK: SceneDoc['look'] = { dither: 0.5, glow: 1.4, outline: true, edges: true }

/** The water's level, the canal's bed and the quays' top. */
const LEVEL = -0.22
const BED = -0.44
/** The canal runs along x between z = −`HALF` and +`HALF`. */
const HALF = 0.32

/** A prop written on the origin, framed for its card. */
function made(name: string, tall: number, parts: PartDoc[], more: Partial<Pick<SceneDoc, 'bones' | 'moves' | 'lights' | 'air'>> = {}): PropDoc {
  return {
    name,
    foot: [0, 0, 0],
    doc: {
      name, loop: CANAL_LOOP, light: LIGHT, palette: PALETTE, sky: SKY, look: LOOK,
      camera: { target: [0, tall / 2, 0], distance: Math.max(1, tall * 2.6), azimuth: 18, elevation: 14 },
      parts, ...more,
    },
  }
}

/** A little pseudo-random number from a seed and an index, so the ivy and flowers come out the same each time. */
const hash = (seed: number, i: number) => {
  let h = Math.imul(seed * 374761393 + i * 668265263, 0x27d4eb2d) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}
const r3 = (v: number) => Math.round(v * 1000) / 1000

// ---- stone and plaster, weathered finer than the cut ----

/** Old quay stone in courses, gone green and dark below the tide mark. */
const QUAY_STONE: PaintDoc = {
  kind: 'weathered', stain: '#1c2a1e', damp: LEVEL + 0.07, streaks: 0.45, every: 0.11, long: 0.09, mottle: 0.3, size: 0.06, seed: 3,
  paint: { kind: 'bricks', size: [0.2, 0.07], colors: ['#433b33', '#5e544a', '#2c2722', '#5e544a'], line: '#1a1714' },
}
/** The cobbles on the quays' tops, worn smooth and dark between. */
const COBBLES: PaintDoc = { kind: 'weathered', stain: '#2c2722', mottle: 0.35, size: 0.1, streaks: 0, seed: 5, paint: { kind: 'bricks', size: [0.07, 0.05], colors: ['#433b33', '#5e544a', '#2c2722', '#80746a'], line: '#1a1714' } }
/** Old ochre plaster over brick, stained below every sill and blotched with damp. */
const PLASTER = (color: string[], seed: number): PaintDoc => ({ kind: 'weathered', stain: '#433b33', streaks: 0.5, every: 0.35, long: 0.2, mottle: 0.35, size: 0.07, seed, paint: { kind: 'speckle', size: 0.02, colors: color } })

// ---- the land: the canal between two quays ----

/** The canal and its quays: stone walls into dark water, cobbles on top, and the water itself, which throws the lamps' light back onto the walls. */
export const CANAL_QUAYS: PropDoc = {
  name: 'Canal at night',
  foot: [0, 0, 0],
  doc: {
    name: 'Canal at night',
    loop: CANAL_LOOP,
    light: LIGHT,
    palette: PALETTE,
    sky: SKY,
    skyReach: 0.85,
    look: LOOK,
    camera: { target: [0.1, 0.2, -0.3], distance: 3.4, azimuth: 22, elevation: 28, swing: 6 },
    heavens: {
      moon: { at: [-1.3, 1.9, -2.2], r: 0.09, colors: ['#fff4d0', '#c8d2e0'] },
      stars: { count: 24, from: [-2.2, 1.3, -2.4], to: [2.2, 2.2, -1.8], size: 0.011, colors: ['#fff4d0', '#c8d2e0', '#8a9cb8'] },
    },
    air: { haze: { color: '#182236', from: 2, to: 9 } },
    water: {
      level: LEVEL, from: [-1.75, -HALF], to: [1.75, HALF], color: '#0c2630', sky: ['#182236', '#36496a'], clear: 0.35,
      cell: 0.02, speed: 0.28, damping: 0.5, ripple: 6, deep: 0.05,
      // short, low swells crossing from four ways: the chop a breeze leaves on a canal, which is what breaks the
      // lamps' light thrown back off it into a moving net of lines
      swells: [{ from: 80, height: 0.0025, times: 10, phase: 0 }, { from: 200, height: 0.002, times: 13, phase: 0.3 }, { from: 300, height: 0.0025, times: 8, phase: 0.6 }, { from: 140, height: 0.002, times: 11, phase: 0.15 }],
      caustics: { strength: 3, reach: 0.75 },
    },
    parts: [
      // the two quays, cut from one block; their walls go down into the water and their tops are cobbled
      {
        shape: { kind: 'cut', shape: { kind: 'box', at: [0, (BED - 0.06) / 2, -0.3], half: [1.75, (0.06 - BED) / 2, 1.05] }, hole: { kind: 'box', at: [0, 0, 0], half: [1.9, -BED, HALF] } },
        paint: { kind: 'faces', top: COBBLES, side: QUAY_STONE, up: 0.7 },
      },
      // the canal's bed under the water: silt
      { shape: { kind: 'box', at: [0, BED - 0.02, 0], half: [1.75, 0.02, HALF] }, paint: { kind: 'patches', size: 0.12, colors: ['#1c2a1e', '#2c2722'] }, noShadow: true },
      // a mooring ring and a worn stone step down to the water on the near side
      { shape: { kind: 'ring', at: [1.0, -0.06, HALF + 0.01], r: 0.035, tube: 0.008 }, paint: '#433b33' },
      { shape: { kind: 'steps', at: [1.2, LEVEL + 0.01, HALF + 0.06], dir: [0, 1], count: 3, rise: 0.075, run: 0.08, width: 0.3, wear: 0.4, seed: 4 }, paint: { kind: 'pieces', colors: ['#80746a', '#5e544a', '#a2968a'], line: '#1a1714' } },
    ],
  },
}

// ---- the footbridge ----

/** A hump of old stone over the canal: one round arch springing just over the water, a parapet each side and steps down onto each quay, all of it weathered. Ivy hangs from its side and rustles. */
export const CANAL_BRIDGE: PropDoc = (() => {
  const span = 1.24, deck = 0.3, thick = 0.36
  const stone: PaintDoc = { kind: 'weathered', stain: '#1c2a1e', damp: LEVEL + 0.06, streaks: 0.5, every: 0.12, long: 0.12, mottle: 0.3, size: 0.06, seed: 8, paint: { kind: 'pieces', colors: ['#80746a', '#5e544a', '#a2968a', '#433b33'], line: '#1a1714' } }
  const ivy = hangingIvy([[-thick / 2 - 0.012, deck - 0.02, -0.12], [-thick / 2 - 0.012, deck - 0.02, 0.02], [-thick / 2 - 0.012, deck - 0.02, 0.16]], 'x', 0.26, 11)
  return made('Stone footbridge', 0.5, [
    { shape: { kind: 'arcade', from: [0, BED, -span / 2], to: [0, BED, span / 2], height: deck - BED, thick, bays: 1, pillar: span - 2 * (HALF + 0.005), spring: LEVEL + 0.1 - BED, arch: 'round', course: 0.07, seed: 2 }, paint: stone },
    // the parapets
    { shape: { kind: 'box', at: [-thick / 2 + 0.03, deck + 0.06, 0], half: [0.03, 0.06, span / 2] }, paint: stone },
    { shape: { kind: 'box', at: [thick / 2 - 0.03, deck + 0.06, 0], half: [0.03, 0.06, span / 2] }, paint: stone },
    // steps down onto the quays
    { shape: { kind: 'steps', at: [0, 0, span / 2 + 0.33], dir: [0, -1], count: 3, rise: deck / 3, run: 0.11, width: thick, wear: 0.5, seed: 6 }, paint: stone },
    { shape: { kind: 'steps', at: [0, 0, -span / 2 - 0.33], dir: [0, 1], count: 3, rise: deck / 3, run: 0.11, width: thick, wear: 0.5, seed: 7 }, paint: stone },
    ...ivy.parts,
  ], { bones: [{ name: 'ivy', at: [-thick / 2, deck, 0] }], moves: ivy.moves })
})()

/**
 * Strands of ivy hanging from points along a wall that faces −`facing` (its leaves lie flat against it), each `drop`
 * long, on the bone `ivy`, which rustles: every leaf trembles on its own, more in the wind.
 */
function hangingIvy(tops: Vec3[], facing: 'x' | 'z', drop: number, seed: number, bone = 'ivy'): { parts: PartDoc[]; moves: MoveDoc[] } {
  const parts: PartDoc[] = tops.map((top, s) => {
    const shapes: ShapeDoc[] = []
    const n = Math.round(drop / 0.026)
    for (let i = 0; i < n; i++) {
      const down = i * 0.026 * (0.75 + 0.5 * hash(seed + s, i * 3)) , side = (hash(seed + s, i * 3 + 1) - 0.5) * 0.07 * Math.min(1, i / 3 + 0.3)
      const out = 0.006 + hash(seed + s, i * 3 + 2) * 0.01
      const r: Vec3 = facing === 'x' ? [0.006, 0.019, 0.017] : [0.017, 0.019, 0.006]
      const at: Vec3 = facing === 'x' ? [r3(top[0] - out), r3(top[1] - down), r3(top[2] + side)] : [r3(top[0] + side), r3(top[1] - down), r3(top[2] + out)]
      shapes.push({ kind: 'ball', at, r })
    }
    return { shape: { kind: 'join', shapes }, paint: { kind: 'speckle', size: 0.018, colors: ['#2c4028', '#4a6436', '#1c2a1e', '#7a9a4e'] }, bone, noShadow: true, strokes: 0.3 }
  })
  return { parts, moves: [{ kind: 'rustle', bone, by: 0.007, times: 6, wind: 3 }] }
}

// ---- the houses ----

/** A window pane with its frame: lit warm after dark, pale glass by day. */
function window(at: Vec3, half: [number, number], lit: boolean): PartDoc[] {
  const [x, y, z] = at
  return [
    { shape: { kind: 'box', at: [x, y, z + 0.004], half: [half[0] + 0.018, half[1] + 0.018, 0.012] }, paint: '#2c2722' },
    { shape: { kind: 'box', at: [x, y, z + 0.016], half: [half[0], half[1], 0.006] }, paint: lit ? '#ffd884' : '#182236', ...(lit ? { glow: true, lit: 'dark' as const, unlit: '#566c8e' } : {}), laid: true },
    // the cross of the glazing bars
    { shape: { kind: 'box', at: [x, y, z + 0.022], half: [0.006, half[1], 0.004] }, paint: '#2c2722' },
    { shape: { kind: 'box', at: [x, y + half[1] * 0.2, z + 0.022], half: [half[0], 0.006, 0.004] }, paint: '#2c2722' },
    // the sill, which the streaks run down from
    { shape: { kind: 'box', at: [x, y - half[1] - 0.03, z + 0.025], half: [half[0] + 0.035, 0.012, 0.025] }, paint: '#80746a' },
  ]
}

/** A tall old house rising straight out of the canal: brick where the water reaches, ochre plaster above, a balcony with a box of flowers and ivy down to the water, a lit window, a lantern on a bracket over the water, and smoke from its chimney. Its front faces +z. */
export const CANAL_HOUSE: PropDoc = (() => {
  const w = 0.36, d = 0.55, top = 1.15, front = 0
  const wall: PaintDoc = { kind: 'split', axis: 'y', at: 0.18, below: { kind: 'weathered', stain: '#1c2a1e', damp: LEVEL + 0.08, streaks: 0.4, every: 0.1, long: 0.1, mottle: 0.3, size: 0.06, seed: 12, paint: { kind: 'bricks', size: [0.09, 0.04], colors: ['#6e4a34', '#4a3226', '#946a4a'], line: '#2c2722' } }, above: PLASTER(['#b89068', '#946a4a', '#a2968a'], 13) }
  const ivy = hangingIvy([[-0.2, 0.44, front], [-0.13, 0.44, front], [-0.05, 0.44, front], [0.24, 0.9, front]], 'z', 0.5, 21)
  const flowers: ShapeDoc[] = []
  for (let i = 0; i < 16; i++) flowers.push({ kind: 'sphere', at: [r3(-0.24 + i * 0.02 + (hash(5, i) - 0.5) * 0.01), r3(0.5 + hash(6, i) * 0.03), r3(front + 0.1 + (hash(7, i) - 0.5) * 0.04)], r: 0.012 })
  const chimney: Vec3 = [0.22, top + 0.2, -d / 2]
  return made('Canal house', 1.4, [
    { shape: { kind: 'box', at: [0, (top + BED) / 2, -d / 2], half: [w, (top - BED) / 2, d / 2] }, paint: wall },
    // a band of stone where the floors meet, and a cornice under the roof
    { shape: { kind: 'box', at: [0, 0.18, front + 0.006], half: [w + 0.01, 0.015, 0.012] }, paint: '#80746a' },
    { shape: { kind: 'box', at: [0, top, -d / 2], half: [w + 0.03, 0.02, d / 2 + 0.03] }, paint: '#80746a' },
    { shape: { kind: 'roof', at: [0, top + 0.02, -d / 2], half: [w + 0.04, d / 2 + 0.05], height: 0.24 }, paint: { kind: 'weathered', stain: '#1a1714', streaks: 0.6, every: 0.08, long: 0.06, mottle: 0.3, size: 0.05, seed: 14, paint: { kind: 'bricks', size: [0.05, 0.03], colors: ['#4a3226', '#6e4a34', '#433b33'], line: '#1a1714' } } },
    { shape: { kind: 'box', at: chimney, half: [0.045, 0.14, 0.045] }, paint: { kind: 'bricks', size: [0.05, 0.025], colors: ['#6e4a34', '#4a3226'], line: '#1a1714' } },
    // windows: a water door at the bottom, then two floors, the top left one lit
    ...window([0.12, 0.02, front], [0.08, 0.1], false),
    ...window([-0.16, 0.62, front], [0.075, 0.12], false),
    ...window([0.17, 0.62, front], [0.075, 0.12], false),
    ...window([-0.16, 0.92, front], [0.07, 0.1], true),
    ...window([0.12, 0.92, front], [0.07, 0.1], false),
    // the balcony: a slab on brackets with an iron rail, and a box of flowers
    { shape: { kind: 'box', at: [-0.13, 0.44, front + 0.09], half: [0.17, 0.012, 0.09] }, paint: '#80746a' },
    { shape: { kind: 'box', at: [-0.13, 0.52, front + 0.175], half: [0.17, 0.004, 0.004] }, paint: '#1a1714' },
    { shape: { kind: 'box', at: [-0.13, 0.48, front + 0.175], half: [0.004, 0.04, 0.004] }, paint: '#1a1714' },
    { shape: { kind: 'box', at: [-0.23, 0.475, front + 0.1], half: [0.06, 0.025, 0.03] }, paint: '#946a4a' },
    { shape: { kind: 'join', shapes: flowers }, paint: { kind: 'speckle', size: 0.016, colors: ['#b4466a', '#e888a0', '#e6c84e', '#4a6436'] }, bone: 'flowers', noShadow: true },
    // a lantern on a bracket over the water, lit after dark
    { shape: { kind: 'box', at: [0.32, 0.36, front + 0.06], half: [0.004, 0.004, 0.06] }, paint: '#1a1714' },
    { shape: { kind: 'box', at: [0.32, 0.31, front + 0.12], half: [0.025, 0.035, 0.025] }, paint: '#ffd884', glow: true, lit: 'dark' },
    { shape: { kind: 'roof', at: [0.32, 0.345, front + 0.12], half: [0.032, 0.032], height: 0.03 }, paint: '#1a1714' },
    ...ivy.parts,
  ], {
    bones: [{ name: 'ivy', at: [0, 0.44, front] }, { name: 'flowers', at: [-0.23, 0.5, front + 0.1] }],
    moves: [...ivy.moves, { kind: 'rustle', bone: 'flowers', by: 0.005, times: 4, wind: 3 }],
    lights: [
      { at: [0.32, 0.31, front + 0.16], color: '#ffae40', strength: 1.6, range: 0.8, lit: 'dark', flicker: { by: 0.1, times: 5 } },
    ],
    air: { specks: [{ kind: 'smoke', count: 14, from: [chimney[0] - 0.02, chimney[1] + 0.14, chimney[2] - 0.02], to: [chimney[0] + 0.02, chimney[1] + 0.7, chimney[2] + 0.02], colors: ['#566c8e', '#36496a', '#8a9cb8'], size: 0.02 }] },
  })
})()

/** A narrower house on the quay with a shop on its ground floor: a wide window glowing warm after dark under a striped awning, a door, plaster weathered over brick. Its front faces +z. */
export const CANAL_SHOP: PropDoc = (() => {
  const w = 0.28, d = 0.5, top = 0.95
  return made('Canal shop', 1.2, [
    { shape: { kind: 'box', at: [0, top / 2 - 0.03, -d / 2], half: [w, top / 2 + 0.03, d / 2] }, paint: { kind: 'split', axis: 'y', at: 0.36, below: { kind: 'weathered', stain: '#1a1714', streaks: 0.4, every: 0.1, long: 0.12, mottle: 0.3, size: 0.06, seed: 31, paint: { kind: 'bricks', size: [0.09, 0.04], colors: ['#4a3226', '#6e4a34', '#433b33'], line: '#1a1714' } }, above: PLASTER(['#8a9cb8', '#a2968a', '#566c8e'], 32) } },
    { shape: { kind: 'roof', at: [0, top, -d / 2], half: [w + 0.04, d / 2 + 0.05], height: 0.2 }, paint: { kind: 'weathered', stain: '#1a1714', streaks: 0.6, every: 0.08, long: 0.06, mottle: 0.3, size: 0.05, seed: 33, paint: { kind: 'bricks', size: [0.05, 0.03], colors: ['#433b33', '#5e544a', '#2c2722'], line: '#1a1714' } } },
    // the shop window and its door
    { shape: { kind: 'box', at: [-0.06, 0.17, 0.004], half: [0.17, 0.13, 0.012] }, paint: '#2c2722' },
    { shape: { kind: 'box', at: [-0.06, 0.17, 0.016], half: [0.155, 0.115, 0.006] }, paint: '#ffd884', glow: true, lit: 'dark', unlit: '#566c8e', laid: true },
    { shape: { kind: 'box', at: [-0.06, 0.17, 0.022], half: [0.004, 0.115, 0.004] }, paint: '#2c2722' },
    { shape: { kind: 'box', at: [0.2, 0.15, 0.006], half: [0.05, 0.15, 0.012] }, paint: '#4a3226' },
    { shape: { kind: 'sphere', at: [0.17, 0.15, 0.02], r: 0.006 }, paint: '#e6c84e' },
    // a striped awning over the window, tipped down toward the canal
    { shape: { kind: 'roof', at: [-0.06, 0.32, 0.07], half: [0.19, 0.07], height: 0.03 }, paint: { kind: 'bands', axis: 'x', size: 0.035, colors: ['#b4466a', '#c8d2e0'] } },
    // the upper floor: two windows, dark
    ...window([-0.12, 0.62, 0], [0.065, 0.11], false),
    ...window([0.13, 0.62, 0], [0.065, 0.11], false),
  ], {
    lights: [{ at: [-0.06, 0.18, 0.2], color: '#ffd884', strength: 1.3, range: 0.7, lit: 'dark', flicker: { by: 0.04, times: 3 } }],
  })
})()

/** An iron lamp on a post at the water's edge, its glass glowing warm after dark: the brightest light on the canal, and the one the water throws back in moving lines. */
export const CANAL_LAMP: PropDoc = made('Canal lamp', 0.6, [
  { shape: { kind: 'cylinder', at: [0, 0, 0], height: 0.05, r: 0.035 }, paint: '#1a1714' },
  { shape: { kind: 'cylinder', at: [0, 0.05, 0], height: 0.42, r: 0.014 }, paint: '#2c2722' },
  { shape: { kind: 'box', at: [0, 0.5, 0], half: [0.035, 0.045, 0.035] }, paint: '#fff4d0', glow: true, lit: 'dark' },
  { shape: { kind: 'roof', at: [0, 0.545, 0], half: [0.045, 0.045], height: 0.04 }, paint: '#1a1714' },
  { shape: { kind: 'box', at: [0, 0.455, 0], half: [0.04, 0.006, 0.04] }, paint: '#1a1714' },
], {
  lights: [{ at: [0, 0.5, 0], color: '#ffc870', strength: 2.2, range: 1.1, lit: 'dark', flicker: { by: 0.05, times: 4 } }],
})

/** The pieces above as the library lists them. */
export const CANAL_MADE: MadeProp[] = [
  { id: 'canal-quays', tags: ['pond', 'night', 'rocky'], kind: 'land', about: 'A canal at night between two old stone quays, the walls stained and green below the tide mark, the water throwing lamplight back onto them', prop: CANAL_QUAYS },
  { id: 'canal-bridge', tags: ['building', 'rock'], kind: 'prop', group: 'buildings', about: 'A humped stone footbridge over a canal, one round arch, weathered, with ivy hanging from its side', prop: CANAL_BRIDGE },
  { id: 'canal-house', tags: ['building', 'lamp', 'flower'], kind: 'prop', group: 'buildings', about: 'A tall old house rising out of a canal: a balcony of flowers, ivy to the water, a lit window, a lantern over the water and smoke from its chimney', prop: CANAL_HOUSE },
  { id: 'canal-shop', tags: ['building', 'lamp'], kind: 'prop', group: 'buildings', about: 'A narrow house with a shop window glowing warm under a striped awning', prop: CANAL_SHOP },
  { id: 'canal-lamp', tags: ['lamp'], kind: 'prop', about: 'An iron lamp on a post that glows warm after dark', prop: CANAL_LAMP },
]

const at = (prop: string, x: number, y: number, z: number, turn = 0, size = 1, phase?: number) => ({ prop, at: [x, y, z] as Vec3, turn, size, ...(phase === undefined ? {} : { phase }) })

/** The canal at night: the quays and the pieces set down on them. */
export const CANAL_PROJECT: SceneProject = {
  kind: 'blobscape-project',
  version: 1,
  name: 'Canal at night',
  loop: CANAL_LOOP,
  land: 'canal-quays',
  props: [
    // the bridge over the canal at the left, the house rising out of the water and the shop on the far quay
    at('canal-bridge', -0.75, 0, 0),
    at('canal-house', 0.12, 0, -HALF),
    at('canal-shop', 0.92, 0, -0.45),
    // two lamps at the near quay's edge, whose light the water throws back up the far walls and under the bridge, and the boat moored by one
    at('canal-lamp', -0.32, 0, HALF + 0.07),
    at('canal-lamp', 1.3, 0, HALF + 0.07, 0, 1, 0.5),
    at('rowing-boat', 0.95, LEVEL - 0.045, -0.04, 0, 0.62, 0.3),
    at('potted-fern', 1.32, 0, -0.42, 0, 0.45, 0.2),
    at('potted-fern', -1.3, 0, 0.6, 60, 0.4, 0.6),
  ],
}
