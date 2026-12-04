import type { Vec3 } from '../../splat-core/blobs.ts'
import type { MaterialDoc } from '../../splat-engine/materials.ts'
import type { PropDoc, SceneProject } from '../../splat-engine/project.ts'
import type { MoveDoc, PaintDoc, PartDoc, SceneDoc, ShapeDoc } from '../../splat-engine/sceneDoc.ts'
import type { MadeProp } from './garden.ts'

/**
 * A rainy back street at night (Matt's ask, 2026-12-04, after a reference video): a low block-built wall with a
 * doorway under a corrugated awning, a hot-pink blade sign that is the street's main light, a woman on a concrete
 * bench looking at her phone, a boxy old sedan at a red curb, a tall street lamp, and wet asphalt whose puddles are
 * real water (the shared `water` recipe), ringed by the shared weather's rain and mirroring the sign. Now and then a
 * wagon drives through the foreground with its headlights on. The land is the street itself (sidewalk, curb, gutter,
 * road); everything else is a piece of its own. Data only, as a scene description is (docs/scenes-from-props.md).
 * The sign's glyphs are shapes of our own and say nothing.
 */

/** The seconds before the scene repeats. */
export const STREET_LOOP = 16

/** Night purples, wet grays, the sign's pinks, lamp amber, curb reds and a few colors for the small things. */
const PALETTE = [
  '#07060d', '#100d1c', '#1a1530', '#262044', '#372c5c', '#4e3f78', '#6c5a96', '#9484b4',
  '#c4b8d8', '#16161c', '#24242c', '#34353f', '#4a4c58', '#666978', '#8c8fa0', '#5c1244',
  '#a01c6c', '#e02c96', '#ff58b4', '#ffa6dc', '#ffe4f4', '#d08a28', '#ffb848', '#ffe2a0',
  '#5a1420', '#96202c', '#cc3038', '#d49a7c', '#24402c', '#3c6a3c', '#8a6a44', '#a8c8ff',
]
const SKY: [string, string] = ['#07060d', '#1a1530']
/** No moon: a little cold light from the overcast, and the sign and the lamp do the rest live. */
const LIGHT: SceneDoc['light'] = { from: [-0.4, 0.85, 0.5], ambient: 0.34, shadow: 0.6, crevice: 0.5, ramp: 0.3 }
const LOOK: SceneDoc['look'] = { dither: 0.5, glow: 1.5, outline: true, edges: true }

/** The sidewalk's top; the road's is 0. */
const WALK = 0.05
/** The puddles' level, a little under the road. */
const LEVEL = -0.006
/** The building line: the sidewalk runs from here to the curb at z = 0. */
const WALL_Z = -0.72

// ---- what the street is made of (named materials, rule 18) ----

const METAL_RAMP: [string, string] = ['#262044', '#c4b8d8']
const CONCRETE_RAMP: [string, string] = ['#262044', '#c4b8d8']
const MATERIALS = {
  /** Poured concrete, blotched with damp. */
  concrete: { paint: { kind: 'weathered', stain: '#34353f', mottle: 0.4, size: 0.08, streaks: 0.4, every: 0.2, long: 0.1, seed: 4, paint: { kind: 'speckle', size: 0.02, colors: ['#8c8fa0', '#8c8fa0', '#666978', '#c4b8d8'] } }, ramp: CONCRETE_RAMP },
  /** Dark painted iron. */
  iron: { paint: '#24242c', ramp: METAL_RAMP },
  /** Bare, dull metal. */
  steel: { paint: '#4a4c58', ramp: METAL_RAMP },
  /** Tires and rubber. */
  rubber: { paint: '#16161c', ramp: ['#100d1c', '#4a4c58'] },
  /** A car's windows. */
  carGlass: { paint: '#1a1530', glass: { see: 0.25, mirror: 0.5 }, ramp: ['#100d1c', '#6c5a96'] },
  /** A dark window in a wall. */
  pane: { paint: '#100d1c', ramp: ['#07060d', '#4e3f78'] },
  skin: { paint: '#d49a7c', ramp: ['#5c1244', '#ffe2a0'] },
  cardboard: { paint: '#8a6a44', ramp: ['#372c5c', '#d08a28'] },
} satisfies Record<string, MaterialDoc>

/** A prop written on the origin, framed for its card. */
function made(name: string, tall: number, parts: PartDoc[], more: Partial<Pick<SceneDoc, 'bones' | 'moves' | 'lights' | 'air'>> = {}, wide = tall): PropDoc {
  return {
    name,
    foot: [0, 0, 0],
    doc: {
      name, loop: STREET_LOOP, light: LIGHT, palette: PALETTE, sky: SKY, look: LOOK, materials: MATERIALS,
      camera: { target: [0, tall / 2, 0], distance: Math.max(0.8, Math.max(tall, wide) * 2.6), azimuth: -24, elevation: 16 },
      parts, ...more,
    },
  }
}

const box = (at: Vec3, half: Vec3, round?: number): ShapeDoc => ({ kind: 'box', at, half, ...(round ? { round } : {}) })

// ---- the land: sidewalk, red curb, gutter and wet road ----

/** Old asphalt, patched and stained. */
const ASPHALT: PaintDoc = { kind: 'weathered', stain: '#100d1c', mottle: 0.45, size: 0.16, streaks: 0, seed: 7, paint: { kind: 'speckle', size: 0.022, colors: ['#24242c', '#24242c', '#34353f', '#16161c'] } }
/** Sidewalk slabs, cracked and damp. */
const SLABS: PaintDoc = { kind: 'weathered', stain: '#24242c', mottle: 0.4, size: 0.12, streaks: 0, seed: 9, paint: { kind: 'bricks', size: [0.32, 0.32], colors: ['#666978', '#8c8fa0', '#666978', '#4a4c58'], line: '#24242c' } }
/** The curb's red paint, worn through to the concrete in places. */
const CURB_RED: PaintDoc = { kind: 'weathered', stain: '#4a4c58', mottle: 0.3, size: 0.05, streaks: 0.5, every: 0.05, long: 0.04, seed: 11, paint: { kind: 'speckle', size: 0.03, colors: ['#96202c', '#96202c', '#cc3038', '#5a1420'] } }

/** The puddles: shallow lens-shaped hollows worn into the road, [x, z, half across x, half across z]. */
const PUDDLES: [number, number, number, number][] = [
  [-0.62, 0.62, 0.72, 0.4], [-0.85, 1.12, 0.6, 0.3], [0.2, 1.05, 0.5, 0.22], [1.2, 1.25, 0.5, 0.18], [1.45, 0.62, 0.32, 0.14], [-1.55, 0.3, 0.26, 0.12],
]

/** A back street at night: a sidewalk of cracked slabs, a red curb, a gutter and wet asphalt with broad shallow puddles of real water. */
export const BACK_STREET: PropDoc = {
  name: 'Back street',
  foot: [0, 0, 0],
  doc: {
    name: 'Back street',
    loop: STREET_LOOP,
    light: LIGHT,
    palette: PALETTE,
    sky: SKY,
    look: LOOK,
    materials: MATERIALS,
    camera: { target: [-0.15, 0.42, -0.1], distance: 4.3, azimuth: -24, elevation: 30, swing: 14 },
    air: { haze: { color: '#100d1c', from: 3, to: 10 } },
    water: {
      level: LEVEL, from: [-1.88, 0.01], to: [1.88, 1.48], color: '#100d1c', sky: ['#100d1c', '#262044'], clear: 0.55,
      cell: 0.02, speed: 0.3, damping: 0.7, ripple: 6, deep: 0.03,
      caustics: { strength: 1.2, reach: 0.4 },
      // a film of rain on a road: no shore foam, and it mirrors the sign as a long streak
      shore: 0, mirror: { strength: 5, reach: 3 },
    },
    parts: [
      // the road, with the puddles' hollows and the gutter worn into it
      {
        shape: {
          kind: 'cut', shape: box([0, -0.1, 0.72], [1.9, 0.1, 0.78]),
          hole: { kind: 'join', shapes: [...PUDDLES.map(([x, z, rx, rz]): ShapeDoc => ({ kind: 'ball', at: [x, 0.002, z], r: [rx, 0.026, rz] })), box([0, 0, 0.065], [1.9, 0.016, 0.055])] },
        },
        paint: { kind: 'faces', top: ASPHALT, side: { kind: 'bands', axis: 'y', size: 0.05, colors: ['#16161c', '#24242c'] }, up: 0.5 },
        ramp: ['#100d1c', '#9484b4'],
      },
      // the curb, painted red
      { shape: box([0, -0.07, -0.03], [1.9, 0.123, 0.032]), paint: { kind: 'faces', top: CURB_RED, side: CURB_RED, up: 0.6 }, ramp: ['#5a1420', '#ff58b4'] },
      // the sidewalk, running back under the buildings
      { shape: box([0, -0.075, -0.68], [1.9, 0.125, 0.62]), paint: { kind: 'faces', top: SLABS, side: '#24242c' }, ramp: CONCRETE_RAMP },
      // a manhole cover in the road and a patch of newer tar
      { shape: { kind: 'cylinder', at: [0.62, -0.012, 0.74], height: 0.015, r: 0.085 }, paint: { kind: 'hex', size: 0.03, colors: ['#34353f', '#4a4c58'], line: '#16161c' }, ramp: METAL_RAMP },
      { shape: box([0.3, -0.01, 0.68], [0.16, 0.0115, 0.1], 0.004), paint: '#16161c' },
      // a faded line down the middle of the road, worn away in stretches
      ...[-1.5, -0.55, 0.4, 1.35].map((x): PartDoc => ({ shape: box([x, -0.008, 1.42], [0.2, 0.0095, 0.018]), paint: { kind: 'speckle', size: 0.03, colors: ['#8c8fa0', '#666978', '#34353f'] } })),
    ],
  },
}

// ---- the building ----

/** Big masonry blocks under old paint, stained under every ledge. */
const BLOCKS = (colors: string[], seed: number): PaintDoc => ({ kind: 'weathered', stain: '#1a1530', streaks: 0.5, every: 0.36, long: 0.22, mottle: 0.35, size: 0.1, seed, paint: { kind: 'bricks', size: [0.3, 0.15], colors, line: '#1a1530' } })

/** A dark window in a frame, with a sill; `lit` makes its pane glow dimly behind a blind. */
function wallWindow(at: Vec3, half: [number, number], lit?: string): PartDoc[] {
  const [x, y, z] = at, [w, h] = half
  return [
    { shape: { kind: 'cut', shape: box([x, y, z + 0.004], [w + 0.014, h + 0.014, 0.012]), hole: box([x, y, z + 0.004], [w, h, 0.03]) }, material: 'iron' },
    lit
      ? { shape: box([x, y, z - 0.002], [w, h, 0.006]), paint: { kind: 'bands', axis: 'y', size: 0.022, colors: [lit, lit, '#7a5a30'] }, glow: true, lit: 'dark', unlit: '#262044', laid: true }
      : { shape: box([x, y, z - 0.002], [w, h, 0.006]), material: 'pane', laid: true },
    { shape: box([x, y - h - 0.02, z + 0.012], [w + 0.022, 0.008, 0.02]), material: 'concrete' },
  ]
}

const FACADE_HALF = 1.3, FACADE_TALL = 1.32, FACADE_DEEP = 0.5
/** Where the doorway is cut into the wall, along it. */
const DOOR_X = -0.55

/** A low two-story wall of big painted blocks: a doorway cut into it, a ledge between the floors, shuttered windows above (one lit behind a blind), a parapet, a water tank and an aerial on the flat roof, and loose cables sagging along it. */
export const STREET_FACADE: PropDoc = made('Block-built facade', FACADE_TALL, [
  {
    shape: { kind: 'cut', shape: box([0, FACADE_TALL / 2, -FACADE_DEEP / 2], [FACADE_HALF, FACADE_TALL / 2, FACADE_DEEP / 2]), hole: box([DOOR_X, 0.2, 0], [0.125, 0.215, 0.07]) },
    paint: { kind: 'split', axis: 'y', at: 0.7, below: BLOCKS(['#6c5a96', '#6c5a96', '#9484b4', '#4e3f78'], 3), above: BLOCKS(['#372c5c', '#372c5c', '#4e3f78', '#262044'], 5) },
    ramp: ['#1a1530', '#c4b8d8'],
  },
  // a darker plinth, the ledge between the floors and the parapet
  { shape: box([0.34, 0.035, 0.008], [0.96, 0.035, 0.012]), paint: '#262044' },
  { shape: box([-1.0, 0.035, 0.008], [0.3, 0.035, 0.012]), paint: '#262044' },
  { shape: box([0, 0.7, 0.012], [FACADE_HALF, 0.016, 0.022]), material: 'concrete' },
  { shape: box([0, FACADE_TALL + 0.02, -FACADE_DEEP / 2 + 0.01], [FACADE_HALF + 0.02, 0.024, FACADE_DEEP / 2 + 0.03]), paint: { kind: 'faces', top: { kind: 'patches', size: 0.3, colors: ['#16161c', '#24242c'] }, side: '#4a4c58' }, ramp: CONCRETE_RAMP },
  // the upper floor's windows, one lit
  ...wallWindow([-0.85, 1.0, 0], [0.1, 0.12]),
  ...wallWindow([-0.1, 1.0, 0], [0.1, 0.12], '#d08a28'),
  ...wallWindow([0.65, 1.0, 0], [0.1, 0.12]),
  // on the roof: a water tank on legs and an aerial
  { shape: { kind: 'cylinder', at: [0.8, FACADE_TALL + 0.1, -0.28], height: 0.2, r: 0.11 }, paint: { kind: 'bands', axis: 'y', size: 0.05, colors: ['#34353f', '#4a4c58'] }, ramp: METAL_RAMP },
  { shape: { kind: 'join', shapes: [[-0.07, -0.07], [0.07, -0.07], [-0.07, 0.07], [0.07, 0.07]].map(([dx, dz]): ShapeDoc => ({ kind: 'cylinder', at: [0.8 + dx, FACADE_TALL + 0.03, -0.28 + dz], height: 0.08, r: 0.012 })) }, material: 'iron' },
  { shape: { kind: 'join', shapes: [{ kind: 'cylinder', at: [-0.9, FACADE_TALL + 0.03, -0.3], height: 0.34, r: 0.008 }, box([-0.9, FACADE_TALL + 0.33, -0.3], [0.09, 0.006, 0.006]), box([-0.9, FACADE_TALL + 0.27, -0.3], [0.06, 0.006, 0.006])] }, material: 'iron', noShadow: true },
  // loose cables sagging along the wall and down to the door
  { shape: { kind: 'sweep', path: [[-1.28, 0.86, 0.016], [-0.8, 0.8, 0.02], [-0.3, 0.84, 0.02], [0.3, 0.79, 0.02], [0.9, 0.85, 0.02], [1.28, 0.8, 0.016]], r: 0.007 }, paint: '#100d1c', noShadow: true },
  { shape: { kind: 'sweep', path: [[-0.3, 0.84, 0.02], [-0.32, 0.66, 0.03], [-0.36, 0.52, 0.02]], r: 0.006 }, paint: '#100d1c', noShadow: true },
], {}, 2.6)

/** A purple door set back in its frame under a slanted awning of corrugated metal on two iron brackets, with a worn step. */
export const AWNING_DOORWAY: PropDoc = made('Doorway under an awning', 0.66, [
  // the door, its panels and its handle
  { shape: box([0, 0.2, -0.05], [0.115, 0.2, 0.012]), paint: { kind: 'bricks', size: [0.11, 0.13], colors: ['#4e3f78', '#372c5c'], line: '#262044' }, ramp: ['#1a1530', '#e02c96'] },
  { shape: box([0.085, 0.19, -0.034], [0.008, 0.02, 0.008]), material: 'steel' },
  // the frame and the step
  { shape: { kind: 'cut', shape: box([0, 0.215, -0.005], [0.15, 0.225, 0.014]), hole: box([0, 0.2, 0], [0.118, 0.206, 0.05]) }, paint: '#262044' },
  { shape: box([0, 0.008, 0.03], [0.15, 0.008, 0.05]), material: 'concrete' },
  // the awning: a sheet of corrugated metal sloping out from the wall
  {
    shape: { kind: 'cut', shape: { kind: 'roof', at: [0, 0.47, 0], half: [0.27, 0.26], height: 0.17 }, hole: { kind: 'join', shapes: [{ kind: 'roof', at: [0, 0.444, 0], half: [0.3, 0.26], height: 0.17 }, box([0, 0.55, -0.2], [0.32, 0.2, 0.2])] } },
    paint: { kind: 'weathered', stain: '#5a1420', streaks: 0.3, every: 0.08, long: 0.08, mottle: 0.25, size: 0.05, seed: 13, paint: { kind: 'bands', axis: 'x', size: 0.018, colors: ['#4a4c58', '#34353f', '#666978', '#34353f'] } },
    ramp: METAL_RAMP,
  },
  // its brackets
  ...[-0.24, 0.24].map((x): PartDoc => ({ shape: { kind: 'join', shapes: [{ kind: 'cone', from: [x, 0.44, 0.005], to: [x, 0.475, 0.23], r: 0.007 }, { kind: 'cone', from: [x, 0.44, 0.005], to: [x, 0.6, 0.005], r: 0.007 }] }, material: 'iron' })),
], {}, 0.6)

/** The sign's glyphs, from the top down: shapes of our own that say nothing. Each is drawn on a 5-by-5 grid. */
const GLYPHS = [
  ['#####', '#...#', '#.#.#', '#...#', '#####'],
  ['..#..', '.###.', '#.#.#', '..#..', '..#..'],
  ['#####', '.....', '.###.', '.....', '#####'],
  ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
]

/**
 * A blade sign that hangs out from a wall on two brackets: a dark box with four glyphs of hot-pink tube down each
 * face and a round emblem on top, lit after dark. Its light is strong and pink. It hangs from z = 0, the wall.
 */
export const NEON_SIGN: PropDoc = (() => {
  const zc = 0.13, cell = 0.017, tall = 0.5
  const tubes: ShapeDoc[] = []
  GLYPHS.forEach((g, i) => {
    const cy = tall - 0.07 - i * 0.12
    // each run of filled cells in a row is one bar, read along z
    g.forEach((row, r) => {
      let c = 0
      while (c < 5) {
        if (row[c] !== '#') { c++; continue }
        let e = c
        while (e + 1 < 5 && row[e + 1] === '#') e++
        tubes.push(box([0, cy + (2 - r) * cell, zc + ((c + e) / 2 - 2) * cell], [0.031, cell / 2, ((e - c + 1) * cell) / 2]))
        c = e + 1
      }
    })
  })
  return made('Neon blade sign', 0.64, [
    { shape: box([0, tall / 2, zc], [0.024, tall / 2, 0.062], 0.006), paint: '#100d1c', ramp: ['#07060d', '#a01c6c'] },
    // the glyphs, in two parts so neither joins more shapes than a join may
    { shape: { kind: 'join', shapes: tubes.slice(0, Math.ceil(tubes.length / 2)) }, paint: '#ff58b4', glow: true, lit: 'dark', unlit: '#5c1244' },
    { shape: { kind: 'join', shapes: tubes.slice(Math.ceil(tubes.length / 2)) }, paint: '#ff58b4', glow: true, lit: 'dark', unlit: '#5c1244' },
    // a tube round the edge of each face
    {
      shape: { kind: 'cut', shape: box([0, tall / 2, zc], [0.029, tall / 2 - 0.008, 0.056]), hole: box([0, tall / 2, zc], [0.05, tall / 2 - 0.02, 0.045]) },
      paint: '#e02c96', glow: true, lit: 'dark', unlit: '#5c1244',
    },
    // the emblem on top: a dark disc with a glowing crescent
    { shape: { kind: 'ball', at: [0, tall + 0.075, zc], r: [0.02, 0.062, 0.062] }, paint: '#100d1c' },
    { shape: { kind: 'cut', shape: { kind: 'ball', at: [0, tall + 0.075, zc], r: [0.027, 0.042, 0.042] }, hole: { kind: 'ball', at: [0, tall + 0.09, zc + 0.022], r: [0.05, 0.034, 0.034] } }, paint: '#ffa6dc', glow: true, lit: 'dark', unlit: '#5c1244' },
    // the brackets back to the wall
    { shape: { kind: 'join', shapes: [box([0, tall - 0.04, 0.035], [0.008, 0.008, 0.04]), box([0, 0.05, 0.035], [0.008, 0.008, 0.04]), { kind: 'cone', from: [0, tall + 0.07, 0.004], to: [0, tall - 0.03, 0.07], r: 0.005 }] }, material: 'iron' },
  ], {
    lights: [{ at: [0, tall / 2, zc + 0.14], color: '#ff3d9a', strength: 3.4, range: 2.1, lit: 'dark', shadows: true, clear: 0.2, flicker: { by: 0.07, times: 7 } }],
  }, 0.4)
})()

/** A wide window behind iron bars, dark inside, with a concrete sill. It hangs from z = 0, the wall. */
export const BARRED_WINDOW: PropDoc = (() => {
  const w = 0.2, h = 0.14
  return made('Barred window', 0.34, [
    { shape: box([0, h + 0.03, -0.004], [w, h, 0.008]), material: 'pane', laid: true },
    { shape: { kind: 'cut', shape: box([0, h + 0.03, 0.004], [w + 0.03, h + 0.03, 0.02]), hole: box([0, h + 0.03, 0], [w, h, 0.05]) }, paint: '#262044' },
    { shape: box([0, 0.012, 0.016], [w + 0.03, 0.012, 0.026]), material: 'concrete' },
    // the bars: uprights and two rails
    { shape: { kind: 'join', shapes: [...[-0.15, -0.09, -0.03, 0.03, 0.09, 0.15].map((x): ShapeDoc => box([x, h + 0.03, 0.034], [0.007, h + 0.012, 0.007])), box([0, h + 0.03 + 0.07, 0.034], [w + 0.01, 0.007, 0.007]), box([0, h + 0.03 - 0.07, 0.034], [w + 0.01, 0.007, 0.007])] }, material: 'iron' },
  ], {}, 0.46)
})()

/** An old air conditioner's outdoor box on two brackets, its grille in slats, a drip pipe hanging from it. It hangs from z = 0, the wall. */
export const WALL_AC: PropDoc = made('Wall air conditioner', 0.3, [
  { shape: box([0, 0.2, 0.065], [0.12, 0.075, 0.06], 0.008), paint: { kind: 'faces', top: '#4a4c58', side: { kind: 'weathered', stain: '#5a1420', streaks: 0.4, every: 0.1, long: 0.08, mottle: 0.2, size: 0.04, seed: 17, paint: { kind: 'bands', axis: 'y', size: 0.014, colors: ['#666978', '#34353f'] } } }, ramp: METAL_RAMP },
  { shape: box([0, 0.283, 0.065], [0.128, 0.008, 0.066]), material: 'steel' },
  ...[-0.085, 0.085].map((x): PartDoc => ({ shape: { kind: 'join', shapes: [box([x, 0.118, 0.06], [0.007, 0.007, 0.06]), { kind: 'cone', from: [x, 0.03, 0.006], to: [x, 0.112, 0.11], r: 0.006 }] }, material: 'iron' })),
  { shape: { kind: 'sweep', path: [[0.1, 0.13, 0.03], [0.11, 0.06, 0.012], [0.11, 0.0, 0.012]], r: 0.006 }, paint: '#16161c', noShadow: true },
], {}, 0.3)

/** A rusty drainpipe down a wall, with a hopper at the top, a kink, three brackets and a shoe at the foot. It stands against z = 0, the wall. */
export const DRAINPIPE: PropDoc = made('Drainpipe', 1.3, [
  { shape: { kind: 'sweep', path: [[0, 1.26, 0.03], [0, 0.82, 0.03], [0.05, 0.74, 0.03], [0.05, 0.06, 0.03], [0.05, 0.02, 0.07]], r: 0.017 }, paint: { kind: 'weathered', stain: '#5a1420', streaks: 0.6, every: 0.2, long: 0.16, mottle: 0.3, size: 0.04, seed: 19, paint: '#34353f' }, ramp: METAL_RAMP },
  { shape: box([0, 1.27, 0.03], [0.035, 0.03, 0.03]), material: 'iron' },
  { shape: { kind: 'join', shapes: [box([0, 1.0, 0.024], [0.03, 0.008, 0.024]), box([0.05, 0.5, 0.024], [0.03, 0.008, 0.024]), box([0.05, 0.16, 0.024], [0.03, 0.008, 0.024])] }, material: 'iron' },
], {}, 0.4)

/** A dark building next door: a tall block of old brick with rows of black windows, two of them dimly lit, a ledge and a water tank on its roof. */
export const DARK_TENEMENT: PropDoc = made('Dark tenement', 2.0, [
  {
    shape: box([0, 0.95, -0.3], [0.32, 0.95, 0.3]),
    paint: { kind: 'weathered', stain: '#07060d', streaks: 0.5, every: 0.4, long: 0.3, mottle: 0.3, size: 0.12, seed: 23, paint: { kind: 'bricks', size: [0.1, 0.05], colors: ['#1a1530', '#1a1530', '#262044', '#100d1c'], line: '#07060d' } },
    ramp: ['#07060d', '#6c5a96'],
  },
  { shape: box([0, 1.92, -0.3], [0.34, 0.025, 0.32]), paint: '#262044' },
  // rows of windows on the street side, two lit
  ...[0.5, 0.92, 1.34, 1.7].flatMap((y, r) => [-0.16, 0.14].map((x, c): PartDoc => (r === 1 && c === 1) || (r === 3 && c === 0)
    ? { shape: box([x, y, 0.002], [0.06, 0.09, 0.006]), paint: r === 1 ? '#d08a28' : '#6c5a96', glow: true, lit: 'dark', unlit: '#100d1c', laid: true }
    : { shape: box([x, y, 0.002], [0.06, 0.09, 0.006]), material: 'pane', laid: true })),
  { shape: { kind: 'cylinder', at: [0.08, 1.99, -0.34], height: 0.16, r: 0.09 }, paint: '#100d1c' },
  { shape: box([0.08, 1.965, -0.34], [0.07, 0.024, 0.07]), material: 'iron' },
], {}, 0.7)

// ---- the street lamp ----

/** A tall street lamp: an iron post on a square foot, an arm that curves out over the road and a head whose lens glows amber after dark, with motes drifting in its light. */
export const STREET_LAMP: PropDoc = made('Tall street lamp', 1.6, [
  { shape: box([0, 0.03, 0], [0.04, 0.03, 0.04]), material: 'iron' },
  { shape: { kind: 'cylinder', at: [0, 0.06, 0], height: 1.3, r: 0.02, rTop: 0.014 }, paint: '#34353f', ramp: METAL_RAMP },
  { shape: { kind: 'sweep', path: [[0, 1.34, 0], [0, 1.5, 0.03], [0, 1.57, 0.14], [0, 1.57, 0.3]], r: 0.014, rTo: 0.011 }, paint: '#34353f', ramp: METAL_RAMP },
  { shape: box([0, 1.565, 0.36], [0.04, 0.02, 0.075], 0.01), material: 'iron' },
  { shape: box([0, 1.542, 0.365], [0.028, 0.008, 0.055]), paint: '#ffe2a0', glow: true, lit: 'dark', unlit: '#666978' },
], {
  lights: [{ at: [0, 1.46, 0.37], color: '#ffb040', strength: 2.6, range: 1.9, lit: 'dark', shadows: true, clear: 0.14, flicker: { by: 0.03, times: 3 }, cone: { toward: [0, -1, 0.06], angle: 35, soft: 0.7 } }],
  air: { specks: [{ kind: 'dust', count: 8, from: [-0.24, 0.5, 0.1], to: [0.24, 1.5, 0.62], colors: ['#ffb848', '#ffe2a0', '#d08a28'], size: 0.006, glow: true, lit: 'dark' }] },
}, 0.6)

// ---- the cars ----

/** What sets one boxy car apart from another. */
interface CarLook { body: string; low: string; ramp: [string, string]; cabin: [number, number]; wagon?: boolean; lit?: boolean; bone?: string }

/**
 * A boxy car of the 1980s, its nose toward −z: a long low body, a cabin of slanted glass under a flat roof, bumpers,
 * a grille between square headlights, tail lights, door mirrors and four wheels. `cabin` is where the glass runs from
 * and to; a wagon's roof runs right to the tail. With `lit` its lights are on.
 */
function car(look: CarLook): PartDoc[] {
  const w = 0.2, len = 0.55, [c0, c1] = look.cabin
  const cz = (c0 + c1) / 2, ch = (c1 - c0) / 2, base = 0.205, top = 0.325
  const on = look.bone ? { bone: look.bone, noShadow: true } : {}
  // the cabin: two pitched shapes, one for the windshield's slant and one for the rear window's, joined at the middle
  // with their ridges cut off flat. `c0`..`c1` is its foot, `half` its half width and `to` its top.
  const rakeFront = 0.1, rakeRear = look.wagon ? 0.035 : 0.075
  const trapezoid = (from: number, to: number, half: number, up: number): ShapeDoc => {
    const mid = (from + to) / 2, long = to - from, rise = up - base
    return {
      kind: 'cut',
      shape: { kind: 'join', shapes: [
        { kind: 'cut', shape: { kind: 'roof', at: [0, base, from + long], half: [half, long], height: (rise / rakeFront) * long }, hole: box([0, base + 1.9, mid + long], [half + 0.1, 2, long]) },
        { kind: 'cut', shape: { kind: 'roof', at: [0, base, to - long], half: [half, long], height: (rise / rakeRear) * long }, hole: box([0, base + 1.9, mid - long], [half + 0.1, 2, long]) },
      ] },
      hole: box([0, up + 2, mid], [half + 0.1, 2, long * 2]),
    }
  }
  const wheel = (x: number, z: number): ShapeDoc[] => [{ kind: 'ball', at: [x, 0.068, z], r: [0.034, 0.066, 0.066] }]
  const hub = (x: number, z: number): ShapeDoc => ({ kind: 'ball', at: [x + Math.sign(x) * 0.022, 0.068, z], r: [0.016, 0.034, 0.034] })
  const wheels: [number, number][] = [[-w + 0.012, -0.35], [w - 0.012, -0.35], [-w + 0.012, 0.34], [w - 0.012, 0.34]]
  const lamp = (color: string, unlit: string): Partial<PartDoc> => look.lit ? { paint: color, glow: true, lit: 'dark', unlit } : { paint: unlit }
  return [
    // the body, darker along the sills
    { shape: box([0, 0.14, 0], [w, 0.068, len], 0.015), paint: { kind: 'split', axis: 'y', at: 0.105, below: look.low, above: look.body }, ramp: look.ramp, ...on },
    // the glass, hollow, and the dark seats seen through it
    { shape: { kind: 'cut', shape: trapezoid(c0, c1, w - 0.016, top), hole: trapezoid(c0 + 0.016, c1 - 0.016, w - 0.03, top - 0.014) }, material: 'carGlass', ...on },
    { shape: { kind: 'join', shapes: [box([0, base + 0.03, cz - ch * 0.2], [w - 0.06, 0.04, 0.03]), box([0, base + 0.03, cz + ch * 0.45], [w - 0.06, 0.04, 0.03])] }, paint: '#100d1c', ...on },
    // the roof and the pillars: a shell over the glass with the windows cut out of it
    {
      shape: { kind: 'cut', shape: trapezoid(c0 - 0.006, c1 + 0.006, w - 0.01, top + 0.007), hole: { kind: 'join', shapes: [trapezoid(c0 + 0.03, c1 - 0.03, w + 0.1, top - 0.016), trapezoid(c0 - 0.1, c1 + 0.1, w - 0.045, top - 0.016)] } },
      paint: look.body, ramp: look.ramp, ...on,
    },
    { shape: { kind: 'join', shapes: [box([-w + 0.012, base + 0.055, cz + 0.02], [0.006, 0.06, 0.012]), box([w - 0.012, base + 0.055, cz + 0.02], [0.006, 0.06, 0.012])] }, paint: look.body, ramp: look.ramp, ...on },
    // bumpers, grille and plates
    { shape: { kind: 'join', shapes: [box([0, 0.098, -len - 0.006], [w + 0.006, 0.018, 0.016], 0.006), box([0, 0.098, len + 0.006], [w + 0.006, 0.018, 0.016], 0.006)] }, paint: '#24242c', ramp: METAL_RAMP, ...on },
    { shape: box([0, 0.158, -len - 0.002], [0.09, 0.022, 0.006]), paint: { kind: 'bands', axis: 'y', size: 0.012, colors: ['#16161c', '#4a4c58'] }, ...on },
    { shape: { kind: 'join', shapes: [box([0, 0.1, -len - 0.022], [0.05, 0.012, 0.003]), box([0, 0.105, len + 0.022], [0.05, 0.012, 0.003])] }, paint: '#c4b8d8', ...on },
    // headlights and tail lights
    { shape: { kind: 'join', shapes: [box([-0.145, 0.158, -len - 0.003], [0.042, 0.02, 0.006]), box([0.145, 0.158, -len - 0.003], [0.042, 0.02, 0.006])] }, ...lamp('#ffe2a0', '#9484b4'), ...on },
    { shape: { kind: 'join', shapes: [box([-0.14, 0.158, len + 0.003], [0.05, 0.018, 0.006]), box([0.14, 0.158, len + 0.003], [0.05, 0.018, 0.006])] }, ...lamp('#cc3038', '#96202c'), ...on },
    // door mirrors and the seams of the doors
    { shape: { kind: 'join', shapes: [box([-w - 0.014, base + 0.012, cz - ch + 0.07], [0.014, 0.01, 0.008]), box([w + 0.014, base + 0.012, cz - ch + 0.07], [0.014, 0.01, 0.008])] }, paint: look.low, ...on },
    { shape: { kind: 'join', shapes: [-1, 1].flatMap((s): ShapeDoc[] => [box([s * (w + 0.001), 0.155, cz - ch + 0.1], [0.003, 0.05, 0.003]), box([s * (w + 0.001), 0.155, cz], [0.003, 0.05, 0.003]), box([s * (w + 0.001), 0.155, cz + ch - 0.1], [0.003, 0.05, 0.003])]) }, paint: look.low, noShadow: true, ...on },
    // the wheels and their hubcaps
    { shape: { kind: 'join', shapes: wheels.flatMap(([x, z]) => wheel(x, z)) }, material: 'rubber', touches: true, ...on },
    { shape: { kind: 'join', shapes: wheels.map(([x, z]) => hub(x, z)) }, paint: '#8c8fa0', ramp: METAL_RAMP, touches: true, ...on },
  ]
}

/** A gray boxy sedan of the 1980s, parked: three boxes, slanted glass, square lights and steel hubcaps. Its nose is toward −z. */
export const BOXY_SEDAN: PropDoc = made('Boxy sedan', 0.34, [
  ...car({ body: '#8c8fa0', low: '#4a4c58', ramp: ['#262044', '#c4b8d8'], cabin: [-0.25, 0.3] }),
  // an aerial on the wing
  { shape: { kind: 'cone', from: [0.17, 0.2, -0.3], to: [0.17, 0.36, -0.27], r: 0.004 }, material: 'iron', noShadow: true },
], {}, 1.1)

/** When the wagon goes by, as shares of the loop. */
const PASSING: [number, number] = [0.3, 0.5]

/**
 * A dark station wagon that drives by with its headlights on, once a loop, 3.8 along −z from where it is set down,
 * throwing spray from its wheels; set down in a land's water, its front wheels push the puddles aside. For the rest
 * of the loop it is not there.
 */
export const PASSING_WAGON: PropDoc = (() => {
  const spray: PartDoc[] = [], bones: NonNullable<SceneDoc['bones']> = [{ name: 'car', at: [0, 0, 0] }], moves: MoveDoc[] = [{ kind: 'pass', bone: 'car', by: [0, 0, -3.8], times: 1, phase: 0, during: PASSING }]
  // puffs of spray behind each wheel, born low and thrown back and up, over and over while it passes
  const behind: Vec3[] = [[-0.2, 0.03, -0.27], [0.2, 0.03, -0.27], [-0.2, 0.03, 0.42], [0.2, 0.03, 0.42]]
  behind.forEach((p, i) => {
    const name = `spray${i}`
    bones.push({ name, at: p, parent: 'car' })
    spray.push({ shape: { kind: 'join', shapes: [0, 1, 2].map((k): ShapeDoc => ({ kind: 'ball', at: [p[0] + (k - 1) * 0.02, p[1] + k * 0.012, p[2] + k * 0.03], r: [0.016, 0.012, 0.022] })) }, paint: '#9484b4', bone: name, noShadow: true, touches: true })
    moves.push({ kind: 'drift', bone: name, by: [Math.sign(p[0]) * 0.04, 0.07, 0.16], times: 6, grow: [0.5, 1.5], phase: i * 0.25, during: PASSING })
  })
  return {
    ...made('Passing wagon', 0.34, [
      ...car({ body: '#262044', low: '#16161c', ramp: ['#100d1c', '#9484b4'], cabin: [-0.25, 0.5], wagon: true, lit: true, bone: 'car' }),
      // roof rails
      { shape: { kind: 'join', shapes: [box([-0.15, 0.342, 0.15], [0.005, 0.005, 0.3]), box([0.15, 0.342, 0.15], [0.005, 0.005, 0.3])] }, material: 'iron', bone: 'car', noShadow: true },
      ...spray,
    ], {
      bones, moves,
      lights: [{ at: [0, 0.16, -0.85], color: '#ffe2a0', strength: 2.2, range: 1.1, lit: 'dark', bone: 'car', during: PASSING, cone: { toward: [0, -0.14, -1], angle: 26, soft: 0.6, air: 0.8 } }],
    }, 1.1),
    water: { wakes: [{ bone: 'car', at: [-0.19, 0.03, -0.35], r: 0.06 }, { bone: 'car', at: [0.19, 0.03, -0.35], r: 0.06 }] },
  }
})()

// ---- on the sidewalk ----

/** A bench of poured concrete: a thick slab on two blocks, a corner knocked off, stained by the rain. */
export const CONCRETE_BENCH: PropDoc = made('Concrete bench', 0.1, [
  { shape: { kind: 'cut', shape: box([0, 0.074, 0], [0.27, 0.018, 0.08], 0.004), hole: { kind: 'sphere', at: [0.28, 0.1, 0.085], r: 0.035 } }, material: 'concrete' },
  { shape: box([-0.19, 0.028, 0], [0.04, 0.028, 0.07]), material: 'concrete' },
  { shape: box([0.19, 0.028, 0], [0.04, 0.028, 0.07]), material: 'concrete' },
], {}, 0.56)

/**
 * A woman in a red dress and dark boots sitting (on a seat 0.09 high) bent over her phone, whose screen lights her
 * face and hands; her head nods a little as she reads. She faces +z.
 */
export const WOMAN_WITH_PHONE: PropDoc = (() => {
  const seat = 0.092
  const legs: PartDoc[] = [-1, 1].flatMap((s): PartDoc[] => {
    const x = s * 0.023
    return [
      // the dress over the thigh, the knee and shin, the boot and its foot
      { shape: { kind: 'cone', from: [x, seat + 0.024, 0.0], to: [x * 1.1, seat + 0.026, 0.07], r: 0.021, rTo: 0.018 }, paint: '#cc3038', ramp: ['#5a1420', '#ff58b4'], bone: 'body' },
      { shape: { kind: 'cone', from: [x * 1.1, seat + 0.024, 0.085], to: [x * 1.1, 0.07, 0.094 + s * 0.008], r: 0.013 }, material: 'skin', bone: 'body' },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [x * 1.1, 0.074, 0.094 + s * 0.008], to: [x * 1.1, 0.02, 0.096 + s * 0.008], r: 0.015 }, { kind: 'ball', at: [x * 1.1, 0.012, 0.112 + s * 0.008], r: [0.015, 0.012, 0.027] }] }, paint: '#16161c', ramp: ['#07060d', '#6c5a96'], bone: 'body' },
    ]
  })
  return made('Woman with a phone', 0.3, [
    // hips and the body of the dress, leaning forward
    { shape: { kind: 'ball', at: [0, seat + 0.026, -0.004], r: [0.046, 0.03, 0.04] }, paint: '#cc3038', ramp: ['#5a1420', '#ff58b4'], bone: 'body' },
    { shape: { kind: 'cone', from: [0, seat + 0.04, 0], to: [0, seat + 0.118, 0.016], r: 0.034, rTo: 0.03 }, paint: '#cc3038', ramp: ['#5a1420', '#ff58b4'], bone: 'body' },
    ...legs,
    // shoulders, arms and hands round the phone
    { shape: { kind: 'join', shapes: [-1, 1].flatMap((s): ShapeDoc[] => [
      { kind: 'cone', from: [s * 0.04, seat + 0.118, 0.016], to: [s * 0.046, seat + 0.06, 0.045], r: 0.011 },
      { kind: 'cone', from: [s * 0.046, seat + 0.06, 0.045], to: [s * 0.014, seat + 0.082, 0.09], r: 0.009 },
    ]) }, material: 'skin', bone: 'body' },
    { shape: box([0, seat + 0.09, 0.096], [0.013, 0.021, 0.005]), paint: '#16161c', bone: 'body' },
    { shape: box([0, seat + 0.091, 0.089], [0.011, 0.018, 0.004]), paint: '#a8c8ff', glow: true, lit: 'dark', unlit: '#24242c', bone: 'body', laid: true },
    // the neck, the bowed head and dark hair to the shoulders
    { shape: { kind: 'cone', from: [0, seat + 0.12, 0.016], to: [0, seat + 0.15, 0.026], r: 0.011 }, material: 'skin', bone: 'head' },
    { shape: { kind: 'ball', at: [0, seat + 0.17, 0.034], r: [0.027, 0.03, 0.028] }, material: 'skin', bone: 'head' },
    { shape: { kind: 'cut', shape: { kind: 'join', shapes: [{ kind: 'ball', at: [0, seat + 0.177, 0.024], r: [0.032, 0.032, 0.032] }, { kind: 'cone', from: [0, seat + 0.165, 0.004], to: [0, seat + 0.105, -0.016], r: 0.027, rTo: 0.02 }] }, hole: { kind: 'ball', at: [0, seat + 0.158, 0.06], r: [0.026, 0.026, 0.03] } }, paint: '#1a1530', ramp: ['#07060d', '#6c5a96'], bone: 'head' },
  ], {
    bones: [{ name: 'body', at: [0, seat, 0] }, { name: 'head', at: [0, seat + 0.14, 0.02], parent: 'body' }],
    moves: [{ kind: 'sway', bone: 'head', axis: 'x', degrees: 3, times: 2 }, { kind: 'sway', bone: 'body', axis: 'x', degrees: 1, times: 3, phase: 0.3 }],
    lights: [{ at: [0, seat + 0.12, 0.07], color: '#a8c8ff', strength: 0.8, range: 0.26, lit: 'dark', flicker: { by: 0.1, times: 4 } }],
  })
})()

/** A leather handbag with a flap, a clasp and a looped strap. */
export const HANDBAG: PropDoc = made('Handbag', 0.12, [
  { shape: box([0, 0.036, 0], [0.05, 0.036, 0.024], 0.012), paint: '#8a6a44', ramp: ['#372c5c', '#ffb848'] },
  { shape: box([0, 0.056, 0.004], [0.052, 0.018, 0.026], 0.008), paint: '#d08a28', ramp: ['#372c5c', '#ffe2a0'] },
  { shape: box([0, 0.042, 0.03], [0.008, 0.008, 0.004]), paint: '#ffe2a0' },
  { shape: { kind: 'sweep', path: [[-0.04, 0.07, 0], [-0.028, 0.105, 0], [0, 0.116, 0], [0.028, 0.105, 0], [0.04, 0.07, 0]], r: 0.006 }, paint: '#8a6a44', noShadow: true },
])

/** A bottle turned on a lathe, standing on `at`. */
const bottle = (at: Vec3, tall: number): ShapeDoc => ({ kind: 'lathe', at, profile: [[0.013, 0], [0.014, tall * 0.5], [0.006, tall * 0.72], [0.006, tall]] })

/** Three empty bottles, two standing and one on its side. */
export const STREET_BOTTLES: PropDoc = made('Empty bottles', 0.1, [
  { shape: bottle([-0.03, 0, 0], 0.09), paint: '#3c6a3c', ramp: ['#24402c', '#ffa6dc'] },
  { shape: bottle([0.012, 0, -0.02], 0.075), paint: '#8a6a44', ramp: ['#372c5c', '#ffb848'] },
  { shape: { kind: 'cone', from: [0.03, 0.013, 0.03], to: [0.095, 0.009, 0.045], r: 0.013, rTo: 0.006 }, paint: '#24402c', ramp: ['#24402c', '#ffa6dc'] },
])

/** A cardboard box trodden flat, its flaps splayed, a strip of tape across it, gone soft in the rain. */
export const FLAT_CARDBOARD: PropDoc = made('Flattened cardboard box', 0.06, [
  { shape: box([0, 0.008, 0], [0.12, 0.008, 0.085]), paint: { kind: 'weathered', stain: '#372c5c', mottle: 0.45, size: 0.06, streaks: 0, seed: 29, paint: '#8a6a44' }, ramp: ['#372c5c', '#d08a28'] },
  { shape: box([0.14, 0.006, 0.02], [0.05, 0.006, 0.06]), material: 'cardboard' },
  { shape: box([-0.05, 0.014, -0.09], [0.06, 0.006, 0.04]), material: 'cardboard' },
  { shape: box([0, 0.017, 0], [0.12, 0.002, 0.012]), paint: '#c4b8d8' },
], {}, 0.4)

/** Litter: a crushed can, balls of paper and a wet flyer. */
export const STREET_LITTER: PropDoc = made('Street litter', 0.07, [
  // a crushed can on its side
  { shape: { kind: 'cone', from: [-0.1, 0.02, 0.01], to: [-0.045, 0.02, 0.045], r: 0.02 }, paint: { kind: 'bands', axis: 'x', size: 0.02, colors: ['#cc3038', '#c4b8d8', '#cc3038'] }, ramp: ['#5a1420', '#ffa6dc'] },
  // balls of paper
  { shape: { kind: 'join', shapes: [{ kind: 'rough', shape: { kind: 'sphere', at: [0.05, 0.022, -0.04], r: 0.024 }, by: 0.006, scale: 0.02 }, { kind: 'rough', shape: { kind: 'sphere', at: [0.14, 0.018, 0.06], r: 0.019 }, by: 0.005, scale: 0.02 }] }, paint: '#c4b8d8' },
  // a wet flyer and a sheet of newspaper, flat on the ground
  { shape: box([0.0, 0.004, 0.09], [0.05, 0.004, 0.065]), paint: { kind: 'bands', axis: 'z', size: 0.02, colors: ['#9484b4', '#c4b8d8'] } },
  { shape: box([-0.1, 0.004, -0.08], [0.07, 0.004, 0.05]), paint: { kind: 'speckle', size: 0.02, colors: ['#8c8fa0', '#666978', '#c4b8d8'] } },
  // a paper cup knocked over, its lid beside it
  { shape: { kind: 'cone', from: [0.1, 0.02, -0.1], to: [0.16, 0.02, -0.07], r: 0.02, rTo: 0.014 }, paint: '#c4b8d8', ramp: ['#372c5c', '#ffe4f4'] },
], {}, 0.3)

/** A small shrub in a square concrete planter, its leaves trembling. */
export const POTTED_SHRUB: PropDoc = made('Shrub in a planter', 0.26, [
  { shape: { kind: 'cut', shape: box([0, 0.045, 0], [0.065, 0.045, 0.065], 0.006), hole: box([0, 0.09, 0], [0.05, 0.02, 0.05]) }, material: 'concrete' },
  { shape: box([0, 0.068, 0], [0.05, 0.006, 0.05]), paint: '#16161c' },
  { shape: { kind: 'grow', style: 'tree', at: [0, 0.07, 0], seed: 5, size: 0.07, r: 0.008, depth: 3, only: 'twigs' }, paint: '#24402c', bone: 'leaves' },
  { shape: { kind: 'grow', style: 'tree', at: [0, 0.07, 0], seed: 5, size: 0.07, r: 0.008, depth: 3, tips: 0.028, only: 'tips' }, paint: { kind: 'speckle', size: 0.02, colors: ['#3c6a3c', '#24402c', '#3c6a3c'] }, ramp: ['#1a1530', '#ffa6dc'], bone: 'leaves' },
], {
  bones: [{ name: 'leaves', at: [0, 0.08, 0] }],
  moves: [{ kind: 'rustle', bone: 'leaves', by: 0.008, times: 5, wind: 2 }, { kind: 'sway', bone: 'leaves', axis: 'x', degrees: 1.5, times: 2, wind: 8 }],
})

/** An iron drain grate for a gutter: a frame and a row of slots. */
export const DRAIN_GRATE: PropDoc = made('Drain grate', 0.03, [
  { shape: box([0, 0.009, 0], [0.11, 0.009, 0.05]), paint: { kind: 'faces', top: { kind: 'bands', axis: 'x', size: 0.016, colors: ['#34353f', '#07060d'] }, side: '#24242c' }, ramp: METAL_RAMP },
  { shape: { kind: 'cut', shape: box([0, 0.01, 0], [0.122, 0.01, 0.062]), hole: box([0, 0.01, 0], [0.108, 0.03, 0.048]) }, material: 'iron' },
], {}, 0.26)

/** The pieces above as the library lists them. */
export const STREET_MADE: MadeProp[] = [
  { id: 'back-street', tags: ['night', 'pond'], kind: 'land', about: 'A back street at night: a sidewalk of cracked slabs, a red curb, a gutter and wet asphalt with broad shallow puddles that rain rings and lights are mirrored in', prop: BACK_STREET },
  { id: 'street-facade', tags: ['building', 'wall'], kind: 'prop', group: 'buildings', about: 'A low two-story wall of big painted blocks with a doorway, upper windows (one lit), a parapet, a roof tank and sagging cables', prop: STREET_FACADE },
  { id: 'dark-tenement', tags: ['building'], kind: 'prop', group: 'buildings', about: 'A tall dark brick building with rows of black windows, two dimly lit, and a water tank on its roof', prop: DARK_TENEMENT },
  { id: 'awning-doorway', tags: ['building', 'thing'], kind: 'prop', group: 'buildings', about: 'A purple door in its frame under a slanted awning of corrugated metal; set it against a wall', prop: AWNING_DOORWAY },
  { id: 'neon-blade-sign', tags: ['sign', 'lamp'], kind: 'prop', about: 'A blade sign of hot-pink neon glyphs with a crescent emblem on top, lit after dark; hang it out from a wall', prop: NEON_SIGN },
  { id: 'barred-window', tags: ['wall', 'thing'], kind: 'prop', about: 'A wide dark window behind iron bars, with a concrete sill; hang it on a wall', prop: BARRED_WINDOW },
  { id: 'wall-air-conditioner', tags: ['thing'], kind: 'prop', about: 'An old air conditioner box on brackets with a drip pipe; hang it on a wall', prop: WALL_AC },
  { id: 'drainpipe', tags: ['thing'], kind: 'prop', about: 'A rusty drainpipe with a hopper, a kink and brackets; stand it against a wall', prop: DRAINPIPE },
  { id: 'street-lamp', tags: ['lamp'], kind: 'prop', about: 'A tall street lamp whose arm curves out over the road, glowing amber after dark with motes in its light', prop: STREET_LAMP },
  { id: 'boxy-sedan', tags: ['thing'], kind: 'prop', about: 'A gray boxy sedan of the 1980s, parked', prop: BOXY_SEDAN },
  { id: 'passing-wagon', tags: ['thing', 'lamp'], kind: 'prop', about: 'A dark station wagon that drives by once a loop with its headlights on, throwing spray', prop: PASSING_WAGON },
  { id: 'concrete-bench', tags: ['thing', 'rock'], kind: 'prop', about: 'A bench of poured concrete with a corner knocked off', prop: CONCRETE_BENCH },
  { id: 'woman-with-phone', tags: ['person', 'lamp'], kind: 'prop', group: 'living', about: 'A woman in a red dress and dark boots sitting bent over her phone, its screen lighting her face; set her on a bench', prop: WOMAN_WITH_PHONE },
  { id: 'handbag', tags: ['thing'], kind: 'prop', about: 'A leather handbag with a flap and a looped strap', prop: HANDBAG },
  { id: 'empty-bottles', tags: ['thing'], kind: 'prop', about: 'Three empty bottles, two standing and one on its side', prop: STREET_BOTTLES },
  { id: 'flat-cardboard', tags: ['thing'], kind: 'prop', about: 'A cardboard box trodden flat, gone soft in the rain', prop: FLAT_CARDBOARD },
  { id: 'street-litter', tags: ['thing'], kind: 'prop', about: 'Litter: a crushed can, balls of paper, a knocked-over cup, a wet flyer and a sheet of newspaper', prop: STREET_LITTER },
  { id: 'potted-shrub', tags: ['plant'], kind: 'prop', about: 'A small shrub in a square concrete planter, its leaves trembling', prop: POTTED_SHRUB },
  { id: 'drain-grate', tags: ['thing'], kind: 'prop', about: 'An iron drain grate for a gutter', prop: DRAIN_GRATE },
]

const at = (prop: string, x: number, y: number, z: number, turn = 0, size = 1, phase?: number) => ({ prop, at: [x, y, z] as Vec3, turn, size, ...(phase === undefined ? {} : { phase }) })

/** The rainy back street: the street and the pieces set down on it. */
export const STREET_PROJECT: SceneProject = {
  kind: 'blobscape-project',
  version: 1,
  name: 'Rainy back street',
  loop: STREET_LOOP,
  land: 'back-street',
  props: [
    // the wall, with dark buildings either side of it
    at('street-facade', 0, WALK, WALL_Z),
    at('dark-tenement', -1.6, WALK, WALL_Z + 0.06),
    at('dark-tenement', 1.6, WALK, WALL_Z - 0.04, 0, 0.9),
    // on the wall: the doorway, the sign beside it, two barred windows, the air conditioner and the drainpipe
    at('awning-doorway', DOOR_X, WALK, WALL_Z),
    at('neon-blade-sign', -0.18, WALK + 0.36, WALL_Z),
    at('barred-window', 0.36, WALK + 0.24, WALL_Z),
    at('barred-window', 0.9, WALK + 0.24, WALL_Z),
    at('wall-air-conditioner', -1.0, WALK + 0.74, WALL_Z),
    at('drainpipe', -1.22, WALK, WALL_Z),
    // by the door: the bench, the woman on it with her bag beside her, bottles, and litter along the sidewalk
    at('concrete-bench', -1.0, WALK, -0.5),
    at('woman-with-phone', -0.9, WALK, -0.5, 0, 0.95),
    at('handbag', -1.14, WALK + 0.092, -0.5, 20),
    at('empty-bottles', -0.72, WALK, -0.62, 0, 0.9),
    at('empty-bottles', 0.62, WALK, -0.64, 140, 0.9),
    at('flat-cardboard', -1.3, WALK, -0.2, 25),
    at('street-litter', 0.2, WALK, -0.3, 60),
    at('street-litter', 1.0, 0, 0.85, 200),
    at('potted-shrub', 1.12, WALK, -0.58),
    // the gutter's grate, the lamp at the curb and the sedan parked under the sign
    at('drain-grate', -0.95, -0.014, 0.065),
    at('street-lamp', 0.5, WALK, -0.12),
    at('boxy-sedan', 0.62, 0, 0.36, 90),
    // and the wagon that drives through the foreground
    at('passing-wagon', 1.85, 0, 1.08, 90),
  ],
}
