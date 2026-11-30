import type { Vec3 } from '../../splat-core/blobs.ts'
import type { PropDoc, SceneProject } from '../../splat-engine/project.ts'
import type { BoneDoc, MoveDoc, PaintDoc, PartDoc, SceneDoc, ShapeDoc } from '../../splat-engine/sceneDoc.ts'
import type { MadeProp } from './garden.ts'

/**
 * The maker's world (Matt, 2026-11-29: "envision yourself as a grand creator, looking down upon their creations"), seen
 * from high above as its maker sees it. A round world floats in a starry void, half made. Its far half is finished and
 * alive: meadows, a lake whose river pours off the edge as a waterfall into a cloud of spray, a village with lit windows, a
 * windmill, orchards and sheep. Its near half is still bare clay ruled with chalk, where a timber frame stands
 * waiting for walls, clay trees wait for their color, a deer of light gathers out of motes and breaks up again, and
 * lumps of rock rise out of the void to the ragged edge. The maker's brush hangs over the line between, painting
 * grass and flowers onto the clay as it sways, and the maker's palette floats beside it. Round it all a brass orrery
 * carries a little sun and moon, whose lights ride them round the world once a loop (`LightDoc.bone`), so the day goes
 * round it as the scene plays, and a hawk circles over the village.
 * Each thing is a library piece written on its own (docs/scenes-from-props.md); data only, as a scene description is.
 */

/** The seconds before the scene repeats: the sun goes once round the world in it. */
export const MAKER_LOOP = 12

/** The colors every piece here carries, so any of them can stand alone in Scene Creator. */
const PALETTE = [
  '#07061a', '#15123a', '#2a2160', '#4a3790', '#8a6ac8', '#f4f2ff',
  '#1d4426', '#2e6a34', '#4d943e', '#86bf52', '#c4e27a',
  '#2a1c18', '#4c3024', '#74503a', '#a07a56',
  '#857a72', '#b0a597', '#d8cdbe', '#f3ece0',
  '#163e70', '#2f78bc', '#86ccef',
  '#5e3d14', '#9a6c24', '#d9a640', '#ffe08a',
  '#ff8a2a', '#fff3c4', '#a8c4ff',
  '#5ff2c2', '#ff6fa8', '#6a8cff',
]
/** The void behind the world, darkest at the top of the picture. */
const VOID: [string, string] = ['#07061a', '#2a2160']
/** The light baked in: from high over the finished half, soft, since the orrery's sun goes round and does the rest. */
const LIGHT: SceneDoc['light'] = { from: [-0.5, 1, 0.35], ambient: 0.58, shadow: 0.45, crevice: 0.35 }
const LOOK: SceneDoc['look'] = { dither: 0.5, glow: 1.2, outline: true, edges: true }

const round = (v: number) => Math.round(v * 1e4) / 1e4
const deg = Math.PI / 180

/** A prop written on the origin, framed for its card. */
function made(name: string, tall: number, parts: PartDoc[], more: Partial<Pick<SceneDoc, 'bones' | 'moves' | 'lights'>> = {}, wide = tall, foot: Vec3 = [0, 0, 0]): PropDoc {
  const size = Math.max(tall, wide)
  return {
    name,
    foot,
    doc: {
      name, loop: MAKER_LOOP, light: LIGHT, palette: PALETTE, sky: VOID, look: LOOK,
      camera: { target: [0, round(foot[1] + tall / 2), 0], distance: Math.max(0.9, size * 2.4), azimuth: 24, elevation: 18 },
      parts, ...more,
    },
  }
}

// ---- the world ----

/** The world's radius, and the depth of its top slab. */
const R = 2
const SLAB = 0.32
/** The lake in the finished half, and the river that runs from it to the edge, where it falls. */
const LAKE: ShapeDoc = { kind: 'ball', at: [-0.85, -0.05, 0.2], r: [0.53, 0.2, 0.46] }
const RIVER: ShapeDoc = { kind: 'sweep', path: [[-0.9, -0.06, 0.6], [-1.04, -0.06, 0.98], [-0.96, -0.06, 1.38], [-1.06, -0.06, 2.1]], r: 0.1 }
/** Where the river leaves the edge, for the waterfall. */
export const LIP: Vec3 = [-1.0, -0.05, 1.79]
/** The water's level in the lake and river. */
const LEVEL = -0.045

/** The finished half: its edge wanders across the middle of the world, so the line between made and unmade is not straight. */
const FINISHED: ShapeDoc = {
  kind: 'join',
  shapes: ([
    [-1.25, -0.8, 1.1], [-0.95, 0.55, 1.0], [-0.25, -1.3, 0.82], [-0.3, 0.05, 0.8], [0.3, -0.6, 0.55],
    [-0.45, 1.35, 0.62], [0.12, 0.72, 0.42], [0.55, -1.25, 0.42], [-1.5, 1.2, 0.6],
  ] as [number, number, number][]).map(([x, z, r]): ShapeDoc => ({ kind: 'ball', at: [x, 0, z], r: [r, 0.6, r * 0.92] })),
}
/** Bites out of the edge of the unmade half: the world is not finished there. */
const RAGGED: ShapeDoc[] = ([
  [-72, 0.32, -0.12], [-44, 0.27, -0.2], [-18, 0.4, -0.1], [8, 0.3, -0.24], [32, 0.38, -0.08], [58, 0.26, -0.18], [80, 0.22, -0.3],
] as [number, number, number][]).map(([a, r, y]): ShapeDoc => ({ kind: 'ball', at: [round(2.05 * Math.cos(a * deg)), y, round(2.05 * Math.sin(a * deg))], r: [r, r * 1.3, r] }))

const GRASS: PaintDoc = { kind: 'clumps', size: 0.18, base: '#4d943e', colors: ['#2e6a34', '#86bf52', '#4d943e'], amount: 0.5 }
/** Fresh paint along the line, where the brush has just been. */
const FRESH: PaintDoc = { kind: 'speckle', size: 0.04, colors: ['#86bf52', '#c4e27a', '#86bf52'] }
/** Bare clay, ruled with chalk in a grid of hexagons: the maker's plan, not yet painted. */
const CLAY: PaintDoc = { kind: 'hex', size: 0.2, colors: ['#857a72', '#b0a597', '#857a72'], line: '#d8cdbe' }
const SAND: PaintDoc = { kind: 'speckle', size: 0.05, colors: ['#a07a56', '#74503a'] }
const TOP: PaintDoc = {
  kind: 'near', shape: LAKE, within: 0.06, near: SAND,
  far: { kind: 'near', shape: RIVER, within: 0.05, near: SAND, far: { kind: 'near', shape: FINISHED, within: 0.1, near: { kind: 'near', shape: FINISHED, within: 0, near: GRASS, far: FRESH }, far: CLAY } },
}
/** The world's rock in beds, earth over stone. */
const STRATA: PaintDoc = { kind: 'bands', axis: 'y', size: 0.13, colors: ['#74503a', '#4c3024', '#a07a56', '#74503a', '#2a1c18', '#4c3024'] }

/**
 * The maker's void: a round world floating among the stars, half finished. The finished half is meadow with a lake and
 * a river cut into it, the river leaving through a notch in the edge; the unmade half is chalk-ruled clay with a ragged
 * edge. Under it, beds of rock taper to a point, with roots hanging and crystals glowing. Out in space: no time of day
 * and no weather; the orrery's sun brings the day.
 */
export const MAKERS_VOID: PropDoc = {
  name: 'The maker\'s void',
  foot: [0, 0, 0],
  doc: {
    name: 'The maker\'s void',
    loop: MAKER_LOOP,
    tags: ['space', 'grassy', 'pond'],
    big: true,
    light: LIGHT,
    palette: PALETTE,
    sky: VOID,
    skyReach: 1,
    look: LOOK,
    disc: 0.75, trueShell: true,
    // a whole world, rings round it and the rock under it: cut on a grid a fifth coarser, or Finest passes what a phone holds
    grid: 1.2,
    camera: { target: [0.1, -0.2, 0.15], distance: 7.8, azimuth: 24, elevation: 46, swing: 10 },
    heavens: { stars: { count: 40, from: [-4.6, -4.6, -4.4], to: [4.6, -2.7, 3.2], size: 0.03, colors: ['#f4f2ff', '#fff3c4', '#a8c4ff', '#8a6ac8'] } },
    air: {
      specks: [{ kind: 'dust', count: 70, from: [-4.2, -4.2, -4], to: [4.2, -1.2, 3.4], colors: ['#f4f2ff', '#a8c4ff', '#ffe08a', '#8a6ac8'], size: 0.02, glow: true }],
    },
    water: { level: LEVEL, from: [-1.4, -0.32], to: [-0.3, 1.74], color: '#2f78bc', sky: ['#2a2160', '#4a3790'], clear: 0.45, ripple: 3, deep: 0.05 },
    parts: [
      // the world: its top slab and the rock under it, with the lake, the river and the ragged unmade edge cut away
      {
        shape: {
          kind: 'cut',
          shape: {
            kind: 'join', shapes: [
              { kind: 'cylinder', at: [0, -SLAB, 0], height: SLAB, r: R },
              { kind: 'rough', shape: { kind: 'lathe', at: [0, -2.42, 0], profile: [[0.05, 0], [0.38, 0.34], [0.78, 0.74], [1.2, 1.14], [1.58, 1.54], [1.86, 1.87], [R - 0.02, 2.12]] }, by: 0.07, scale: 0.28 },
            ],
          },
          hole: { kind: 'join', shapes: [LAKE, RIVER, ...RAGGED] },
        },
        paint: { kind: 'faces', top: TOP, side: STRATA, under: STRATA },
      },
      // roots hanging from under the finished half, where things already grow
      ...([[-1.5, -0.7, 0.4], [-1.1, -1.25, 0.5], [-0.4, -1.6, 0.35], [-1.6, 0.4, 0.55]] as [number, number, number][]).map(([x, z, l]): PartDoc => ({
        shape: { kind: 'sweep', path: [[x, -0.5, z], [x * 1.04, -0.5 - l * 0.5, z * 1.04], [x * 1.02, -0.5 - l, z * 1.02]], r: 0.03, rTo: 0.01 }, paint: '#4c3024', noShadow: true,
      })),
      // crystals glowing in the rock underneath
      { shape: { kind: 'crystal', at: [0.5, -1.66, 0.55], dir: [0.45, -1, 0.5], length: 0.42, r: 0.08, sides: 6, seed: 3 }, paint: '#5ff2c2', glow: true, lit: 'always', noShadow: true },
      { shape: { kind: 'crystal', at: [1.15, -1.24, 0.3], dir: [0.8, -0.7, 0.2], length: 0.3, r: 0.06, sides: 6, seed: 5 }, paint: '#6a8cff', glow: true, lit: 'always', noShadow: true },
      { shape: { kind: 'crystal', at: [0.22, -2.06, 0.18], dir: [0.2, -1, 0.2], length: 0.36, r: 0.07, sides: 6, seed: 7 }, paint: '#5ff2c2', glow: true, lit: 'always', noShadow: true },
    ],
  },
}

// ---- the orrery ----

/** The orrery's two rings round the world, and how high the sun and moon ride over them. */
const SUN_RING = 2.72, MOON_RING = 2.46
const SUN_AT: Vec3 = [round(SUN_RING + 0.25), 1.05, 0]
const MOON_AT: Vec3 = [round(-MOON_RING - 0.14), 0.72, 0]
const BRASS: PaintDoc = { kind: 'faces', top: '#d9a640', side: '#9a6c24', under: '#5e3d14' }

/** A brass gear lying flat at `at`, `r` across with `teeth`, on bone `bone`. */
function gear(bone: string, at: Vec3, r: number, teeth: number): PartDoc[] {
  return [
    { shape: { kind: 'cylinder', at: [at[0], at[1] - 0.02, at[2]], height: 0.04, r }, paint: BRASS, bone },
    { shape: { kind: 'join', shapes: Array.from({ length: teeth }, (_, i): ShapeDoc => { const a = (i / teeth) * 2 * Math.PI; return { kind: 'box', at: [round(at[0] + Math.cos(a) * (r + 0.02)), at[1], round(at[2] + Math.sin(a) * (r + 0.02))], half: [0.022, 0.018, 0.022] } }) }, paint: '#d9a640', bone },
    { shape: { kind: 'cylinder', at: [at[0], at[1] - 0.03, at[2]], height: 0.06, r: r * 0.28 }, paint: '#9a6c24', bone },
  ]
}

/**
 * A brass orrery round the world: two rings ruled with the hours and held to the rock by four struts, gears turning
 * where the struts meet them, and on carriages that run round the rings a little sun with a flaring corona and a
 * cratered moon. Each carries its own light (`LightDoc.bone`), so as they go round the day goes round with them.
 */
export const MAKERS_ORRERY: PropDoc = made('Maker\'s orrery', 1.3, [
  // the two rings, and the hour marks on the outer one, every third a studded one
  { shape: { kind: 'ring', at: [0, -0.22, 0], r: SUN_RING, tube: 0.05 }, paint: BRASS },
  { shape: { kind: 'ring', at: [0, -0.3, 0], r: MOON_RING, tube: 0.032 }, paint: BRASS },
  { shape: { kind: 'join', shapes: Array.from({ length: 24 }, (_, i): ShapeDoc => { const a = (i / 24) * 2 * Math.PI; return { kind: 'box', at: [round(Math.cos(a) * SUN_RING), -0.165, round(Math.sin(a) * SUN_RING)], half: [0.024, 0.012, 0.024] } }) }, paint: '#9a6c24' },
  { shape: { kind: 'join', shapes: Array.from({ length: 8 }, (_, i): ShapeDoc => { const a = ((i + 0.5) / 8) * 2 * Math.PI; return { kind: 'sphere', at: [round(Math.cos(a) * SUN_RING), -0.16, round(Math.sin(a) * SUN_RING)], r: 0.04 } }) }, paint: '#ffe08a' },
  // four struts from the rings in to the rock under the world, with a star finial over each
  ...[45, 135, 225, 315].flatMap((d): PartDoc[] => {
    const c = Math.cos(d * deg), s = Math.sin(d * deg), o = (k: number, y: number): Vec3 => [round(c * k), y, round(s * k)]
    return [
      { shape: { kind: 'sweep', path: [o(SUN_RING, -0.22), o(2.2, -0.42), o(1.62, -0.8)], r: 0.035, rTo: 0.028 }, paint: BRASS },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: o(SUN_RING, -0.18), to: o(SUN_RING, 0.12), r: 0.02, rTo: 0.004 }, { kind: 'cone', from: o(SUN_RING - 0.12, 0), to: o(SUN_RING + 0.12, 0), r: 0.016, rTo: 0.004 }, { kind: 'sphere', at: o(SUN_RING, 0), r: 0.035 }] }, paint: '#ffe08a' },
    ]
  }),
  // gears turning where the struts meet the rings
  ...gear('gear0', [round(Math.cos(45 * deg) * 2.2), -0.36, round(Math.sin(45 * deg) * 2.2)], 0.13, 10),
  ...gear('gear1', [round(Math.cos(135 * deg) * 2.2), -0.36, round(Math.sin(135 * deg) * 2.2)], 0.1, 8),
  ...gear('gear2', [round(Math.cos(225 * deg) * 2.2), -0.36, round(Math.sin(225 * deg) * 2.2)], 0.13, 10),
  ...gear('gear3', [round(Math.cos(315 * deg) * 2.2), -0.36, round(Math.sin(315 * deg) * 2.2)], 0.1, 8),
  // the sun's carriage on the outer ring, its arm, the sun and its corona
  { shape: { kind: 'box', at: [SUN_RING, -0.2, 0], half: [0.08, 0.06, 0.1], round: 0.02 }, paint: BRASS, bone: 'sun arm' },
  { shape: { kind: 'sweep', path: [[SUN_RING, -0.14, 0], [SUN_RING + 0.12, 0.4, 0], [SUN_AT[0], SUN_AT[1] - 0.24, 0]], r: 0.03 }, paint: BRASS, bone: 'sun arm' },
  { shape: { kind: 'sphere', at: SUN_AT, r: 0.2 }, paint: { kind: 'patches', size: 0.06, colors: ['#ffe08a', '#fff3c4', '#ffe08a'] }, bone: 'sun', glow: true, lit: 'always', noShadow: true },
  {
    shape: {
      kind: 'join', shapes: Array.from({ length: 12 }, (_, i): ShapeDoc => {
        const a = (i / 12) * 2 * Math.PI, b = (i % 3 - 1) * 0.6, l = i % 2 ? 0.34 : 0.42
        const way: Vec3 = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)]
        return { kind: 'cone', from: [round(SUN_AT[0] + way[0] * 0.16), round(SUN_AT[1] + way[1] * 0.16), round(SUN_AT[2] + way[2] * 0.16)], to: [round(SUN_AT[0] + way[0] * l), round(SUN_AT[1] + way[1] * l), round(SUN_AT[2] + way[2] * l)], r: 0.05, rTo: 0.006 }
      }),
    },
    paint: '#ff8a2a', bone: 'corona', glow: true, lit: 'always', noShadow: true,
  },
  // the moon's carriage on the inner ring, its arm and the moon with its craters
  { shape: { kind: 'box', at: [-MOON_RING, -0.28, 0], half: [0.06, 0.05, 0.08], round: 0.02 }, paint: BRASS, bone: 'moon arm' },
  { shape: { kind: 'sweep', path: [[-MOON_RING, -0.23, 0], [-MOON_RING - 0.06, 0.2, 0], [MOON_AT[0], MOON_AT[1] - 0.15, 0]], r: 0.024 }, paint: BRASS, bone: 'moon arm' },
  { shape: { kind: 'sphere', at: MOON_AT, r: 0.14 }, paint: '#f4f2ff', bone: 'moon arm', glow: true, lit: 'always', noShadow: true },
  { shape: { kind: 'join', shapes: [[0.05, 0.06, 0.1], [-0.07, -0.02, 0.11], [0.02, -0.08, 0.11], [0.09, 0.02, -0.08]].map(([x, y, z]): ShapeDoc => ({ kind: 'sphere', at: [round(MOON_AT[0] + x), round(MOON_AT[1] + y), round(MOON_AT[2] + z)], r: 0.035 })) }, paint: '#d8cdbe', bone: 'moon arm', glow: true, lit: 'always', noShadow: true },
], {
  bones: [
    { name: 'sun arm', at: [0, 0, 0] },
    { name: 'sun', at: SUN_AT, parent: 'sun arm' },
    { name: 'corona', at: SUN_AT, parent: 'sun' },
    { name: 'moon arm', at: [0, 0, 0] },
    ...[0, 1, 2, 3].map((i): BoneDoc => { const d = (45 + i * 90) * deg; return { name: `gear${i}`, at: [round(Math.cos(d) * 2.2), -0.36, round(Math.sin(d) * 2.2)] } }),
  ],
  moves: [
    { kind: 'spin', bone: 'sun arm', axis: 'y', times: 1 },
    { kind: 'pulse', bone: 'sun', size: [0.94, 1.06], times: 6 },
    { kind: 'spin', bone: 'corona', axis: 'y', times: -2 },
    { kind: 'spin', bone: 'moon arm', axis: 'y', times: 2, phase: 0.5 },
    ...[0, 1, 2, 3].map((i): MoveDoc => ({ kind: 'spin', bone: `gear${i}`, axis: 'y', times: i % 2 ? -5 : 4 })),
  ],
  lights: [
    { at: SUN_AT, color: '#ffd890', strength: 1.4, range: 4, lit: 'always', bone: 'sun' },
    { at: MOON_AT, color: '#a8c4ff', strength: 0.6, range: 3.5, lit: 'always', bone: 'moon arm' },
  ],
}, 6.2, [0, -0.78, 0])

// ---- the maker's brush and palette ----

/** Where the brush's tip hangs, over the line between made and unmade, and the top of its handle, which it swings from. */
const TIP: Vec3 = [0, 0.16, 0]
const GRIP: Vec3 = [0.95, 2.35, 0.55]
const along = (k: number): Vec3 => [round(TIP[0] + (GRIP[0] - TIP[0]) * k), round(TIP[1] + (GRIP[1] - TIP[1]) * k), round(TIP[2] + (GRIP[2] - TIP[2]) * k)]

/** A dab of fresh paint the brush leaves on the ground, which springs up as grass and a flower and fades back to be painted again. */
function dab(i: number, at: [number, number], flower: string): { bones: BoneDoc[]; parts: PartDoc[]; moves: MoveDoc[] } {
  const bone = `dab${i}`, [x, z] = at
  return {
    bones: [{ name: bone, at: [x, 0, z] }],
    parts: [
      { shape: { kind: 'ball', at: [x, 0.008, z], r: [0.11, 0.012, 0.09] }, paint: '#86bf52', bone, noShadow: true, laid: true },
      { shape: { kind: 'join', shapes: [[-0.04, 0.02], [0.03, -0.03], [0.05, 0.04], [-0.02, -0.05]].map(([dx, dz]): ShapeDoc => ({ kind: 'cone', from: [round(x + dx), 0, round(z + dz)], to: [round(x + dx * 1.4), 0.07, round(z + dz * 1.4)], r: 0.012, rTo: 0.003 })) }, paint: '#4d943e', bone },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [x, 0, z], to: [x, 0.09, z], r: 0.007 }, { kind: 'sphere', at: [x, 0.1, z], r: 0.022 }] }, paint: flower, bone, glow: true, lit: 'always' },
    ],
    moves: [{ kind: 'sprout', bone, times: 2, phase: round(i / 6), rise: 0.3, fall: 0.15 }],
  }
}
const DABS = [dab(0, [-0.22, 0.1], '#ff6fa8'), dab(1, [0.18, -0.12], '#6a8cff'), dab(2, [0.05, 0.24], '#fff3c4'), dab(3, [-0.12, -0.22], '#ff6fa8'), dab(4, [0.26, 0.15], '#ffe08a'), dab(5, [-0.3, -0.05], '#6a8cff')]

/**
 * The maker's brush: a great paintbrush hanging over the world, its tip dipped in glowing green, swinging slowly from
 * the top of its handle as if a hand held it. Drops fall from the tip, and where it has been, grass and flowers spring
 * up on the clay and fade to be painted again. The tip carries its own light.
 */
export const MAKERS_BRUSH: PropDoc = made('Maker\'s brush', 2.4, [
  // the handle, lacquered in bands, with a brass cap
  { shape: { kind: 'cone', from: along(0.25), to: GRIP, r: 0.055, rTo: 0.042 }, paint: { kind: 'bands', axis: 'y', size: 0.22, colors: ['#2a2160', '#4a3790', '#2a2160', '#d9a640'] }, bone: 'brush' },
  { shape: { kind: 'sphere', at: [round(GRIP[0] + 0.02), round(GRIP[1] + 0.05), round(GRIP[2] + 0.01)], r: 0.06 }, paint: '#d9a640', bone: 'brush' },
  // the brass ferrule, crimped twice
  { shape: { kind: 'cone', from: along(0.13), to: along(0.26), r: 0.07, rTo: 0.058 }, paint: { kind: 'bands', axis: 'y', size: 0.05, colors: ['#ffe08a', '#d9a640', '#9a6c24'] }, bone: 'brush' },
  // the bristles, pale where they leave the ferrule and dipped in glowing paint at the tip
  { shape: { kind: 'cone', from: along(0.13), to: along(0.05), r: 0.075, rTo: 0.06 }, paint: { kind: 'bands', axis: 'y', size: 0.03, colors: ['#f3ece0', '#d8cdbe'] }, bone: 'brush' },
  { shape: { kind: 'cone', from: along(0.055), to: TIP, r: 0.062, rTo: 0.012 }, paint: '#5ff2c2', bone: 'brush', glow: true, lit: 'always', noShadow: true },
  // drops falling from the tip
  ...[0, 1, 2].map((i): PartDoc => ({ shape: { kind: 'sphere', at: [round(TIP[0] + (i - 1) * 0.02), TIP[1] - 0.03, round(TIP[2] + (i % 2) * 0.02)], r: 0.016 }, paint: '#5ff2c2', bone: `drop${i}`, glow: true, lit: 'always', noShadow: true })),
  ...DABS.flatMap((d) => d.parts),
], {
  bones: [
    { name: 'brush', at: GRIP },
    ...[0, 1, 2].map((i): BoneDoc => ({ name: `drop${i}`, at: [TIP[0], TIP[1] - 0.03, TIP[2]], parent: 'brush' })),
    ...DABS.flatMap((d) => d.bones),
  ],
  moves: [
    { kind: 'sway', bone: 'brush', axis: 'z', degrees: 6, times: 2 },
    { kind: 'sway', bone: 'brush', axis: 'x', degrees: 4, times: 3, phase: 0.25 },
    ...[0, 1, 2].map((i): MoveDoc => ({ kind: 'drift', bone: `drop${i}`, by: [0, -0.14, 0], times: 4, grow: [1, 0.4], phase: round(i / 3) })),
    ...DABS.flatMap((d) => d.moves),
  ],
  lights: [{ at: TIP, color: '#5ff2c2', strength: 1.1, range: 0.9, lit: 'always', bone: 'brush' }],
}, 1.4)

/**
 * The maker's palette: a wooden painter's palette floating on its own, a thumb hole through it, with daubs of every
 * color the world is painted in and a little brush laid across it, bobbing gently.
 */
export const MAKERS_PALETTE: PropDoc = made('Maker\'s palette', 1.4, [
  {
    shape: { kind: 'cut', shape: { kind: 'join', blend: 'smooth', by: 0.06, shapes: [{ kind: 'ball', at: [0, 1.2, 0], r: [0.34, 0.022, 0.26] }, { kind: 'ball', at: [0.22, 1.2, -0.12], r: [0.2, 0.022, 0.16] }] }, hole: { kind: 'join', shapes: [{ kind: 'cylinder', at: [-0.17, 1.1, 0.08], height: 0.2, r: 0.05 }, { kind: 'ball', at: [-0.36, 1.2, 0.12], r: [0.08, 0.1, 0.07] }] } },
    paint: { kind: 'faces', top: { kind: 'bands', axis: 'x', size: 0.05, colors: ['#a07a56', '#74503a', '#a07a56'] }, side: '#74503a', under: '#4c3024' }, bone: 'palette',
  },
  ...([[0.1, -0.14, '#5ff2c2'], [0.24, -0.04, '#ff6fa8'], [0.3, -0.2, '#6a8cff'], [0.02, 0.1, '#ffe08a'], [0.16, 0.12, '#86bf52'], [-0.06, -0.12, '#f3ece0'], [0.36, -0.08, '#ff8a2a']] as [number, number, string][]).map(([x, z, c]): PartDoc => ({
    shape: { kind: 'ball', at: [x, 1.235, z], r: [0.045, 0.02, 0.04] }, paint: c, bone: 'palette', ...(c === '#5ff2c2' || c === '#ff6fa8' || c === '#6a8cff' ? { glow: true, lit: 'always' as const } : {}),
  })),
  // a little brush laid across it
  { shape: { kind: 'cone', from: [-0.12, 1.24, -0.2], to: [0.32, 1.25, 0.16], r: 0.014, rTo: 0.01 }, paint: '#2a2160', bone: 'palette' },
  { shape: { kind: 'cone', from: [-0.2, 1.235, -0.265], to: [-0.12, 1.24, -0.2], r: 0.02, rTo: 0.006 }, paint: '#ff6fa8', bone: 'palette' },
], {
  bones: [{ name: 'palette', at: [0, 1.2, 0] }],
  moves: [{ kind: 'bob', bone: 'palette', by: [0, 0.06, 0], times: 2 }, { kind: 'sway', bone: 'palette', axis: 'x', degrees: 5, times: 1, phase: 0.2 }],
}, 0.8, [0, 1.17, 0])

// ---- the unmade half ----

const TIMBER = '#a07a56'
/** A timber from `a` to `b`. */
const beam = (a: Vec3, b: Vec3, r = 0.018): ShapeDoc => ({ kind: 'cone', from: a, to: b, r })

/**
 * A cottage half built: a stone footing, a timber frame with its roof trusses up, the back wall plastered and the rest
 * open, a ladder against it, planks stacked by it, a bucket of plaster, and a hammer that taps at the ridge by itself.
 */
export const UNFINISHED_COTTAGE: PropDoc = made('Unfinished cottage', 0.75, [
  { shape: { kind: 'box', at: [0, 0.035, 0], half: [0.34, 0.035, 0.25], round: 0.01 }, paint: { kind: 'bricks', size: [0.08, 0.035], colors: ['#857a72', '#b0a597'], line: '#4c3024' } },
  // posts, sills and plates
  { shape: { kind: 'join', shapes: [
    ...[[-0.3, -0.21], [0.3, -0.21], [-0.3, 0.21], [0.3, 0.21], [0, -0.21], [0, 0.21]].map(([x, z]) => beam([x, 0.07, z], [x, 0.44, z])),
    beam([-0.31, 0.44, -0.21], [0.31, 0.44, -0.21]), beam([-0.31, 0.44, 0.21], [0.31, 0.44, 0.21]),
    beam([-0.3, 0.44, -0.22], [-0.3, 0.44, 0.22]), beam([0.3, 0.44, -0.22], [0.3, 0.44, 0.22]),
    beam([-0.3, 0.08, 0.21], [0.3, 0.08, 0.21]), beam([-0.3, 0.26, 0.21], [-0.1, 0.26, 0.21]),
    beam([-0.3, 0.1, -0.21], [0, 0.4, -0.21], 0.012), beam([0.3, 0.1, 0.21], [0.05, 0.4, 0.21], 0.012),
  ] }, paint: TIMBER },
  // roof trusses and the ridge beam
  { shape: { kind: 'join', shapes: [
    ...[-0.3, 0, 0.3].flatMap((x): ShapeDoc[] => [beam([x, 0.44, -0.23], [x, 0.66, 0]), beam([x, 0.44, 0.23], [x, 0.66, 0])]),
    beam([-0.34, 0.66, 0], [0.34, 0.66, 0], 0.02),
    beam([-0.3, 0.44, -0.12], [0.3, 0.44, -0.12], 0.012),
  ] }, paint: '#74503a' },
  // the back wall plastered, half the side wall too
  { shape: { kind: 'box', at: [0, 0.255, -0.205], half: [0.29, 0.18, 0.012] }, paint: '#f3ece0' },
  { shape: { kind: 'box', at: [-0.295, 0.2, -0.05], half: [0.012, 0.12, 0.15] }, paint: '#d8cdbe' },
  // a ladder up the front, planks stacked beside, and a bucket of plaster
  { shape: { kind: 'join', shapes: [beam([0.14, 0.07, 0.36], [0.16, 0.5, 0.24], 0.01), beam([0.24, 0.07, 0.36], [0.26, 0.5, 0.24], 0.01), ...[0.14, 0.22, 0.3, 0.38, 0.46].map((y): ShapeDoc => { const k = (y - 0.07) / 0.43; return beam([0.145 + 0.02 * k, y, round(0.36 - 0.12 * k)], [0.255 + 0.02 * k, y, round(0.36 - 0.12 * k)], 0.007) })] }, paint: '#74503a' },
  { shape: { kind: 'join', shapes: [0, 1, 2, 3].map((i): ShapeDoc => ({ kind: 'box', at: [-0.47 + (i % 2) * 0.01, 0.015 + i * 0.024, 0.15], half: [0.025, 0.011, 0.16] })) }, paint: { kind: 'bands', axis: 'y', size: 0.024, colors: ['#a07a56', '#74503a'] } },
  { shape: { kind: 'cylinder', at: [0.42, 0, -0.1], height: 0.08, r: 0.045, rTop: 0.052 }, paint: { kind: 'faces', top: '#f3ece0', side: '#857a72' } },
  // the hammer, tapping by itself at the ridge
  { shape: { kind: 'join', shapes: [beam([0.12, 0.7, 0.12], [0.12, 0.9, 0.2], 0.008), { kind: 'box', at: [0.12, 0.69, 0.115], half: [0.035, 0.016, 0.016] }] }, paint: '#2a2160', bone: 'hammer' },
], {
  bones: [{ name: 'hammer', at: [0.12, 0.9, 0.2] }],
  moves: [{ kind: 'sway', bone: 'hammer', axis: 'x', degrees: 14, times: 6 }],
}, 1)

/** A tree waiting for its color: a trunk and a round crown of bare clay, ruled faintly with chalk. */
export const CLAY_TREE: PropDoc = made('Clay tree', 0.85, [
  { shape: { kind: 'cone', from: [0, 0, 0], to: [0, 0.48, 0], r: 0.045, rTo: 0.028 }, paint: '#857a72' },
  { shape: { kind: 'join', blend: 'smooth', by: 0.05, shapes: [{ kind: 'sphere', at: [0, 0.58, 0], r: 0.2 }, { kind: 'sphere', at: [0.12, 0.5, 0.05], r: 0.13 }, { kind: 'sphere', at: [-0.11, 0.52, -0.04], r: 0.14 }, { kind: 'sphere', at: [0.02, 0.72, -0.02], r: 0.12 }] }, paint: { kind: 'hex', size: 0.09, colors: ['#d8cdbe', '#b0a597'], line: '#f3ece0' }, bone: 'crown' },
], {
  bones: [{ name: 'crown', at: [0, 0.46, 0] }],
  moves: [{ kind: 'sway', bone: 'crown', axis: 'z', degrees: 2, times: 1, wind: 4 }],
}, 0.5)

/** A pine waiting for its color: three tiers of bare clay on a clay trunk. */
export const CLAY_PINE: PropDoc = made('Clay pine', 0.9, [
  { shape: { kind: 'cone', from: [0, 0, 0], to: [0, 0.3, 0], r: 0.035 }, paint: '#857a72' },
  { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [0, 0.16, 0], to: [0, 0.48, 0], r: 0.2, rTo: 0.02 }, { kind: 'cone', from: [0, 0.38, 0], to: [0, 0.68, 0], r: 0.15, rTo: 0.015 }, { kind: 'cone', from: [0, 0.58, 0], to: [0, 0.88, 0], r: 0.1, rTo: 0.004 }] }, paint: { kind: 'bands', axis: 'y', size: 0.05, colors: ['#d8cdbe', '#b0a597', '#d8cdbe', '#f3ece0'] }, bone: 'crown' },
], {
  bones: [{ name: 'crown', at: [0, 0.2, 0] }],
  moves: [{ kind: 'sway', bone: 'crown', axis: 'x', degrees: 2, times: 1, phase: 0.4, wind: 4 }],
}, 0.5)

/** Gold. */
const LIGHT_GOLD = '#ffe08a'
/**
 * A deer of light being dreamed up: it gathers out of drifting golden motes, stands a while with its antlers up, and
 * breaks into motes again.
 */
export const DREAMED_DEER: PropDoc = made('Dreamed deer', 0.7, [
  { shape: { kind: 'join', blend: 'smooth', by: 0.04, shapes: [
    { kind: 'ball', at: [0, 0.36, 0], r: [0.19, 0.1, 0.09] },
    { kind: 'cone', from: [0.15, 0.4, 0], to: [0.24, 0.55, 0], r: 0.05, rTo: 0.04 },
    { kind: 'ball', at: [0.28, 0.58, 0], r: [0.07, 0.05, 0.045] },
    { kind: 'cone', from: [0.31, 0.57, 0], to: [0.38, 0.54, 0], r: 0.03, rTo: 0.02 },
  ] }, paint: { kind: 'speckle', size: 0.03, colors: [LIGHT_GOLD, '#fff3c4', LIGHT_GOLD] }, bone: 'deer', glow: true, lit: 'always', noShadow: true },
  { shape: { kind: 'join', shapes: [[-0.12, -0.05], [-0.12, 0.05], [0.12, -0.05], [0.12, 0.05]].map(([x, z]): ShapeDoc => ({ kind: 'cone', from: [x, 0.33, z], to: [x * 1.05, 0.01, z], r: 0.022, rTo: 0.012 })) }, paint: LIGHT_GOLD, bone: 'deer', glow: true, lit: 'always', noShadow: true },
  { shape: { kind: 'join', shapes: [
    { kind: 'antler', at: [0.27, 0.62, -0.03], dir: [-0.2, 1, -0.5], length: 0.2, r: 0.01, tines: 3, seed: 2 },
    { kind: 'antler', at: [0.27, 0.62, 0.03], dir: [-0.2, 1, 0.5], length: 0.2, r: 0.01, tines: 3, seed: 4 },
    { kind: 'cone', from: [0.25, 0.61, -0.04], to: [0.22, 0.66, -0.09], r: 0.015, rTo: 0.006 },
    { kind: 'cone', from: [0.25, 0.61, 0.04], to: [0.22, 0.66, 0.09], r: 0.015, rTo: 0.006 },
    { kind: 'sphere', at: [-0.19, 0.4, 0], r: 0.03 },
  ] }, paint: '#fff3c4', bone: 'deer', glow: true, lit: 'always', noShadow: true },
], {
  bones: [{ name: 'deer', at: [0, 0.3, 0] }],
  moves: [{ kind: 'dissolve', bone: 'deer', times: 1, by: 0.35, rise: 0.35, fall: 0.3 }],
}, 0.5)

/** A lump of rock pulled up out of the void: rough, earth over stone, with a clod of clay on top. */
function lump(i: number, at: Vec3, r: number): PartDoc[] {
  const bone = `lump${i}`
  return [
    { shape: { kind: 'rough', shape: { kind: 'lathe', at: [at[0], round(at[1] - r * 1.7), at[2]], profile: [[0.01, 0], [round(r * 0.6), round(r * 0.5)], [r, round(r * 1.3)], [round(r * 0.9), round(r * 1.7)]] }, by: round(r * 0.18), scale: round(r * 0.9) }, paint: { kind: 'faces', top: '#b0a597', side: STRATA, under: '#4c3024' }, bone },
  ]
}
const LUMPS: [Vec3, number][] = [[[0, -1.6, 0], 0.16], [[0.28, -1.9, 0.22], 0.11], [[-0.24, -1.75, 0.3], 0.09], [[0.18, -1.7, -0.3], 0.13], [[-0.1, -2.0, -0.16], 0.08]]

/**
 * Lumps of rock rising out of the void toward the world's unfinished edge, turning slowly as they come up, and gone
 * into it as they reach it. Set it down at the edge.
 */
export const RISING_ROCKS: PropDoc = made('Rising rocks', 2, LUMPS.flatMap(([at, r], i) => lump(i, at, r)), {
  bones: LUMPS.map(([at], i): BoneDoc => ({ name: `lump${i}`, at })),
  moves: LUMPS.flatMap(([, ], i): MoveDoc[] => [
    { kind: 'pass', bone: `lump${i}`, by: [0, 1.5, 0], times: 1, phase: round(i / LUMPS.length) },
    { kind: 'spin', bone: `lump${i}`, axis: 'y', times: i % 2 ? -1 : 1 },
  ]),
}, 0.8, [0, -2.1, 0])

// ---- the waterfall ----

/** Where the falling water's strands run across its width, and the way each falls: over the lip, out, and straight down. */
const SHEET_X = [-0.1, -0.05, 0, 0.05, 0.1]
const FALL_PATH = (x: number): Vec3[] => [[x, 0, -0.06], [x, -0.03, 0.04], [x, -0.13, 0.12], [x, -0.45, 0.19], [x, -1.08, 0.22]]
/** The white streaks that run down the falling water, so it is seen to fall, and the puffs of its cloud of spray. */
const STREAKS = 8
/** How far down its way each streak is as the loop starts, the way it goes (from the top of the fall), and so where it is drawn: a `pass` draws its thing at its phase along the way. */
const STREAK_PHASE = (i: number) => round(((i * 3) % STREAKS) / STREAKS)
const STREAK_BY: Vec3 = [0, -0.98, 0.12]
const STREAK_AT = (i: number, x = 0): Vec3 => [x, round(-0.08 + STREAK_PHASE(i) * STREAK_BY[1]), round(0.17 + STREAK_PHASE(i) * STREAK_BY[2])]
const PUFFS: [Vec3, number][] = [
  [[0, -1.12, 0.22], 0.12], [[-0.13, -1.08, 0.2], 0.09], [[0.14, -1.1, 0.24], 0.1], [[0.02, -1.06, 0.36], 0.09],
  [[-0.06, -1.2, 0.3], 0.1], [[0.1, -1.2, 0.12], 0.08], [[-0.16, -1.16, 0.34], 0.07], [[0.2, -1.04, 0.36], 0.06],
]
const DROPS = 6
/**
 * A waterfall pouring over an edge: the river bulges white over the lip, falls as one sheet that curves out and down
 * with white streaks running down it, and ends in a billowing cloud of spray with droplets thrown out of it. Nothing
 * catches it: set it down at the lip of a river that runs off a floating world.
 */
export const EDGE_WATERFALL: PropDoc = made('Waterfall over the edge', 1.35, [
  // white water over the lip
  { shape: { kind: 'join', shapes: SHEET_X.map((x): ShapeDoc => ({ kind: 'ball', at: [x, -0.01, -0.01], r: [0.05, 0.035, 0.06] })) }, paint: { kind: 'speckle', size: 0.02, colors: ['#f3ece0', '#86ccef', '#f4f2ff'] }, noShadow: true, bare: true },
  // the falling sheet
  { shape: { kind: 'join', shapes: SHEET_X.map((x): ShapeDoc => ({ kind: 'sweep', path: FALL_PATH(x), r: 0.028, rTo: 0.04 })) }, paint: { kind: 'clumps', size: 0.05, base: '#2f78bc', colors: ['#86ccef', '#163e70'], amount: 0.4, seed: 3 }, noShadow: true, bare: true },
  // streaks running down it
  ...Array.from({ length: STREAKS }, (_, i): PartDoc => {
    const x = SHEET_X[(i * 3) % SHEET_X.length]
    return { shape: { kind: 'ball', at: STREAK_AT(i, x), r: [0.026, 0.09, 0.035] }, paint: i % 3 ? '#f4f2ff' : '#86ccef', bone: `streak${i}`, noShadow: true, bare: true }
  }),
  // the cloud of spray at the foot
  ...[0, 1, 2].map((k): PartDoc => ({ shape: { kind: 'join', shapes: PUFFS.filter((_, i) => i % 3 === k).map(([at, r]): ShapeDoc => ({ kind: 'sphere', at, r })) }, paint: { kind: 'speckle', size: 0.025, colors: k % 2 ? ['#f4f2ff', '#a8c4ff'] : ['#d8e8f6', '#f4f2ff', '#86ccef'] }, bone: `puff${k}`, noShadow: true, bare: true })),
  // droplets thrown out of it
  ...Array.from({ length: DROPS }, (_, i): PartDoc => ({ shape: { kind: 'sphere', at: [0, -1.1, 0.24], r: 0.018 }, paint: i % 2 ? '#f4f2ff' : '#86ccef', bone: `spray${i}`, noShadow: true, bare: true })),
], {
  bones: [
    ...Array.from({ length: STREAKS }, (_, i): BoneDoc => ({ name: `streak${i}`, at: STREAK_AT(i) })),
    ...[0, 1, 2].map((i): BoneDoc => ({ name: `puff${i}`, at: [0, -1.12, 0.26] })),
    ...Array.from({ length: DROPS }, (_, i): BoneDoc => ({ name: `spray${i}`, at: [0, -1.1, 0.24] })),
  ],
  moves: [
    // down the sheet, following its curve closely enough: out a little as they fall
    ...Array.from({ length: STREAKS }, (_, i): MoveDoc => ({ kind: 'pass', bone: `streak${i}`, by: STREAK_BY, times: 6, phase: STREAK_PHASE(i) })),
    // the spray billows
    ...[0, 1, 2].map((i): MoveDoc => ({ kind: 'pulse', bone: `puff${i}`, size: [0.8, 1.12], times: 3 + i, phase: round(i / 3) })),
    // and throws droplets out and away
    ...Array.from({ length: DROPS }, (_, i): MoveDoc => {
      const a = (i / DROPS) * 2 * Math.PI
      return { kind: 'drift', bone: `spray${i}`, by: [round(0.32 * Math.cos(a)), round(0.12 + (i % 3) * 0.06), round(0.18 + 0.22 * Math.sin(a))], times: 4, grow: [1, 0.2], phase: round(i / DROPS) }
    }),
  ],
}, 0.6, [0, -1.32, 0])

/** The maker's world's pieces as the library lists them. */
export const MAKER_MADE: MadeProp[] = [
  { id: 'makers-void', tags: ['space', 'grassy', 'pond'], kind: 'land', about: 'A round world floating among the stars, half made: meadow, a lake and a river on one side, bare clay ruled with chalk and a ragged edge on the other, with rock tapering away under it', prop: MAKERS_VOID },
  { id: 'makers-orrery', tags: ['thing', 'lamp', 'magic'], kind: 'prop', group: 'buildings', about: 'A brass orrery of two rings with turning gears, carrying a little sun and a moon round on carriages, each throwing its own light as it goes', prop: MAKERS_ORRERY },
  { id: 'makers-brush', tags: ['thing', 'lamp', 'magic', 'flower'], kind: 'prop', about: 'A giant paintbrush hanging in the air with glowing green paint on its tip, swinging slowly, with grass and flowers springing up where it has been', prop: MAKERS_BRUSH },
  { id: 'makers-palette', tags: ['thing', 'magic'], kind: 'prop', about: 'A painter\'s palette floating in the air, with daubs of bright paint and a little brush across it', prop: MAKERS_PALETTE },
  { id: 'unfinished-cottage', tags: ['building'], kind: 'prop', group: 'buildings', about: 'A cottage half built: a timber frame with its roof trusses up, one wall plastered, a ladder, planks, a bucket and a hammer tapping by itself', prop: UNFINISHED_COTTAGE },
  { id: 'clay-tree', tags: ['tree'], kind: 'prop', about: 'A round tree of bare clay ruled with chalk, waiting for its color', prop: CLAY_TREE },
  { id: 'clay-pine', tags: ['tree', 'evergreen'], kind: 'prop', about: 'A pine of bare clay in three tiers, waiting for its color', prop: CLAY_PINE },
  { id: 'dreamed-deer', tags: ['animal', 'magic'], kind: 'prop', group: 'living', about: 'A deer of golden light that gathers out of drifting motes, stands with its antlers up, and breaks into motes again', prop: DREAMED_DEER },
  { id: 'rising-rocks', tags: ['rock', 'floats'], kind: 'prop', about: 'Lumps of rock rising slowly out of the void, turning as they come up, and gone at the top', prop: RISING_ROCKS },
  { id: 'edge-waterfall', tags: ['thing'], kind: 'prop', about: 'A waterfall pouring over the edge of a floating world: white water at the lip, one falling sheet streaked white, and a billowing cloud of spray at its foot', prop: EDGE_WATERFALL },
]

/** A point on the world's top `k` of the way out at `a` degrees round from +x toward +z. */
const on = (a: number, k: number, y = 0): Vec3 => [round(Math.cos(a * deg) * R * k), y, round(Math.sin(a * deg) * R * k)]

/** The maker's world: the void and its half-made world, and the pieces set down on it. */
export const MAKER_PROJECT: SceneProject = {
  kind: 'blobscape-project',
  version: 1,
  name: 'The maker\'s world',
  loop: MAKER_LOOP,
  land: 'makers-void',
  props: [
    { prop: 'makers-orrery', at: [0, -0.78, 0], turn: 0, size: 1 },
    // the finished half: a village by the lake, a windmill, orchards and pines along the edge, sheep in the meadow
    { prop: 'keepers-cottage', at: [-1.15, 0, -0.55], turn: 30, size: 0.55 },
    { prop: 'keepers-cottage', at: [-0.55, 0, -1.15], turn: -20, size: 0.5 },
    { prop: 'windmill', at: [-1.45, 0, 0.2], turn: 60, size: 0.42 },
    { prop: 'apple-tree', at: [-0.2, 0, -0.55], turn: 0, size: 0.6 },
    { prop: 'small-apple-tree', at: [0.1, 0, -1.05], turn: 90, size: 0.6 },
    { prop: 'big-apple-tree', at: [-0.3, 0, 1.1], turn: 200, size: 0.55 },
    { prop: 'pine', at: on(-135, 0.86), turn: 0, size: 0.6 },
    { prop: 'tall-pine', at: on(-118, 0.88), turn: 40, size: 0.55 },
    { prop: 'small-pine', at: on(-150, 0.8), turn: 80, size: 0.6 },
    { prop: 'pine', at: on(165, 0.88), turn: 120, size: 0.55 },
    { prop: 'small-pine', at: on(-100, 0.9), turn: 10, size: 0.55 },
    { prop: 'sheep', at: [-0.15, 0, 0.25], turn: 40, size: 0.5 },
    { prop: 'sheep', at: [0.05, 0, -0.15], turn: 160, size: 0.5, phase: 0.4 },
    { prop: 'sheep', at: [-0.4, 0, -0.1], turn: 260, size: 0.45, phase: 0.7 },
    { prop: 'haystack', at: [-0.75, 0, -1.4], turn: 0, size: 0.5 },
    { prop: 'lily-pad', at: [-0.95, LEVEL, 0.1], turn: 0, size: 0.6 },
    { prop: 'lily-pad-in-flower', at: [-0.7, LEVEL, 0.35], turn: 70, size: 0.6 },
    { prop: 'edge-waterfall', at: [LIP[0], round(LIP[1] - 1.32), LIP[2]], turn: 0, size: 1 },
    // the unmade half: a cottage going up, clay trees, a deer being dreamed, rocks rising to the ragged edge
    { prop: 'unfinished-cottage', at: [1.0, 0, -0.75], turn: -25, size: 0.85 },
    { prop: 'clay-tree', at: [0.85, 0, 0.35], turn: 0, size: 0.75 },
    { prop: 'clay-pine', at: [1.35, 0, 0.05], turn: 0, size: 0.75 },
    { prop: 'clay-pine', at: [0.55, 0, -1.45], turn: 0, size: 0.6 },
    { prop: 'clay-tree', at: [1.5, 0, -0.35], turn: 60, size: 0.6 },
    { prop: 'dreamed-deer', at: [1.0, 0, 0.95], turn: 210, size: 0.8 },
    { prop: 'rising-rocks', at: on(-15, 1.02, -2.1), turn: 0, size: 1 },
    { prop: 'rising-rocks', at: on(40, 1.0, round(-2.1 * 0.85)), turn: 120, size: 0.85 },
    // the maker's brush over the line between, painting, and the palette floating beside the world
    { prop: 'makers-brush', at: [0.55, 0, 0.6], turn: 0, size: 1 },
    { prop: 'makers-palette', at: [-2.0, 1.17, -1.7], turn: -40, size: 0.75 },
    { prop: 'circling-hawk', at: [-0.2, 1.15, -0.8], turn: 0, size: 1 },
  ],
}
