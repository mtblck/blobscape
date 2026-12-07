import type { Vec3 } from '../../splat-core/blobs.ts'
import type { MaterialDoc } from '../../splat-engine/materials.ts'
import type { PropDoc, SceneProject } from '../../splat-engine/project.ts'
import type { MoveDoc, PaintDoc, PartDoc, SceneDoc, ShapeDoc } from '../../splat-engine/sceneDoc.ts'
import type { MadeProp } from './garden.ts'

/**
 * A blue box in a prehistoric jungle (Matt's idea, 2026-12-06, an homage of our own to a time traveler's blue police
 * box): an old blue police-style call box stands in a clearing of tree ferns, cycads and horsetails under giant
 * buttressed trees, a volcano smoking far behind. Partway through the loop its door swings open, a lanky traveler in a
 * brown pinstripe suit, a long coat and white trainers leans out, his spiky head turning to follow two small
 * feathered dinosaurs as they stride by along the muddy trail, then he ducks back in and the door shuts. A dragonfly as
 * big as a crow circles, and a pterosaur wheels high over the trees. Every design here is ours: no names, signs or
 * likenesses from any show. Data only, as a scene description is (docs/scenes-from-props.md).
 */

/** The seconds before the scene repeats. */
export const JUNGLE_LOOP = 16

/** When the door is open, the traveler peeks out and the dinosaurs walk by, as shares of the loop. */
const DOOR: [number, number] = [0.1, 0.9]
const PEEK: [number, number] = [0.3, 0.76]
const LOOK: [number, number] = [0.3, 0.8]
const WALK: [number, number] = [0.28, 0.82]

/** Jungle greens and teals, wet earth, the box's blues, the traveler's browns and skin, lava, a hazy green sky. */
const PALETTE = [
  '#0b1410', '#132219', '#1c3322', '#27462c', '#355e34', '#4a7a3a', '#679a44', '#8fbf52',
  '#c2e07a', '#2f5e56', '#4d8a76', '#2a1d14', '#45301f', '#6b4a2c', '#94693c', '#c09060',
  '#0d1b3a', '#16305e', '#22468a', '#3561b0', '#6f97d8', '#e0b08c', '#3a2a22', '#5c4434',
  '#e8ecd8', '#fff6d8', '#ffd36a', '#ff8a2c', '#d0401c', '#8fc4c0', '#cfe6c8', '#7a2c18',
]
const SKY: [string, string] = ['#8fc4c0', '#cfe6c8']
const LIGHT: SceneDoc['light'] = { from: [-0.5, 0.9, 0.45], ambient: 0.42, shadow: 0.55, crevice: 0.6, ramp: 0.35 }
const LOOK_FINISH: SceneDoc['look'] = { dither: 0.5, glow: 1.4, outline: true, edges: true }

// ---- what the jungle is made of (named materials, rule 18) ----

const LEAF_RAMP: [string, string] = ['#132219', '#c2e07a']
const BARK_RAMP: [string, string] = ['#0b1410', '#c09060']
const BLUE_RAMP: [string, string] = ['#0d1b3a', '#6f97d8']
const MATERIALS = {
  /** Old blue paint on wood, worn and streaked by the damp. */
  boxBlue: { paint: { kind: 'weathered', stain: '#16305e', streaks: 0.35, every: 0.06, long: 0.05, mottle: 0.3, size: 0.03, seed: 3, paint: { kind: 'speckle', size: 0.012, colors: ['#22468a', '#22468a', '#3561b0', '#16305e'] } }, ramp: BLUE_RAMP },
  /** The box's darker trim. */
  boxTrim: { paint: '#16305e', ramp: BLUE_RAMP },
  /** Wet bark, ridged and dark. */
  bark: { paint: { kind: 'speckle', size: 0.012, colors: ['#45301f', '#2a1d14', '#45301f', '#6b4a2c', '#45301f'] }, ramp: BARK_RAMP },
  /** A tree fern's trunk, covered in the scars of old fronds. */
  fernTrunk: { paint: { kind: 'hex', size: 0.03, colors: ['#45301f', '#6b4a2c'], line: '#2a1d14' }, ramp: BARK_RAMP },
  /** Big glossy leaves. */
  leaf: { paint: { kind: 'speckle', size: 0.02, colors: ['#4a7a3a', '#355e34', '#679a44', '#4a7a3a'] }, ramp: LEAF_RAMP },
  /** Fresh fronds, lighter. */
  frond: { paint: { kind: 'speckle', size: 0.016, colors: ['#679a44', '#8fbf52', '#4a7a3a'] }, ramp: LEAF_RAMP },
  /** Moss on stone and logs. */
  moss: { paint: { kind: 'clumps', size: 0.05, base: '#355e34', colors: ['#4a7a3a', '#27462c', '#679a44'], amount: 0.5, seed: 5 }, ramp: LEAF_RAMP },
  /** Gray-green rock. */
  rock: { paint: { kind: 'speckle', size: 0.02, colors: ['#4d8a76', '#2f5e56', '#4d8a76', '#132219'] }, ramp: ['#0b1410', '#8fc4c0'] },
  /** The traveler's brown suit, with a fine light stripe. */
  pinstripe: { paint: { kind: 'bands', axis: 'x', size: 0.005, colors: ['#5c4434', '#5c4434', '#5c4434', '#94693c'] }, ramp: ['#2a1d14', '#c09060'] },
  /** His long coat. */
  coat: { paint: '#45301f', ramp: ['#2a1d14', '#94693c'] },
  skin: { paint: '#e0b08c', ramp: ['#7a2c18', '#fff6d8'] },
  /** A dinosaur's feathered hide, striped along its back. */
  hide: { paint: { kind: 'bands', axis: 'x', size: 0.018, colors: ['#679a44', '#679a44', '#355e34'] }, ramp: ['#132219', '#c2e07a'] },
} satisfies Record<string, MaterialDoc>

/** A prop written on the origin, framed for its card. */
function made(name: string, tall: number, parts: PartDoc[], more: Partial<Pick<SceneDoc, 'bones' | 'moves' | 'lights' | 'air'>> = {}, wide = tall): PropDoc {
  return {
    name,
    foot: [0, 0, 0],
    doc: {
      name, loop: JUNGLE_LOOP, light: LIGHT, palette: PALETTE, sky: SKY, look: LOOK_FINISH, materials: MATERIALS,
      camera: { target: [0, tall / 2, 0], distance: Math.max(0.8, Math.max(tall, wide) * 2.6), azimuth: 20, elevation: 14 },
      parts, ...more,
    },
  }
}

const box = (at: Vec3, half: Vec3, round?: number): ShapeDoc => ({ kind: 'box', at, half, ...(round ? { round } : {}) })
const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
/** A little hash of a seed, 0 to 1, so repeated things differ. */
const rnd = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s) }

// ---- the land: a clearing of wet earth and leaf litter, a muddy trail, a volcano far behind ----

/** Leaf litter and moss on dark earth. */
const FLOOR: PaintDoc = { kind: 'clumps', size: 0.09, base: '#27462c', colors: ['#355e34', '#45301f', '#1c3322', '#4a7a3a'], amount: 0.55, seed: 12 }
/** The trail the dinosaurs use, trodden to mud. */
const TRAIL: ShapeDoc = box([0, 0, 0.6], [2.4, 0.2, 0.17])
const MUD: PaintDoc = { kind: 'weathered', stain: '#2a1d14', mottle: 0.5, size: 0.06, streaks: 0, seed: 8, paint: { kind: 'speckle', size: 0.018, colors: ['#45301f', '#6b4a2c', '#45301f', '#2a1d14'] } }

/** Three-toed prints in the mud along the trail. */
const PRINT = ['..p..p..', '...pp...', 'p..pp..p', '.pp..pp.', '...pp...', '..pppp..', '..pppp..', '...pp...']
const prints: PartDoc[] = [[-1.5, 0.55], [-0.9, 0.66], [-0.25, 0.54], [0.45, 0.67], [1.1, 0.55], [1.7, 0.66]].map(([x, z], i): PartDoc => ({
  shape: box([x, -0.006, z], [0.05, 0.0065, 0.05]),
  paint: { kind: 'decal', paint: MUD, rows: PRINT, colors: { p: '#2a1d14' }, on: 'y', side: 1, at: [x, 0, z], size: 0.07 + rnd(i) * 0.015 },
}))

/** A prehistoric jungle clearing: dark leaf litter round a muddy trail, the ground rising behind into a ridge, and a volcano smoking far off. */
export const JUNGLE_CLEARING: PropDoc = {
  name: 'Prehistoric jungle clearing',
  foot: [0, 0, 0],
  doc: {
    name: 'Prehistoric jungle clearing',
    loop: JUNGLE_LOOP,
    big: true,
    light: LIGHT,
    palette: PALETTE,
    sky: SKY,
    skyReach: 0.6,
    look: LOOK_FINISH,
    materials: MATERIALS,
    tags: ['grassy'],
    camera: { target: [0, 0.27, 0.15], distance: 2.4, azimuth: -22, elevation: 13, swing: 8 },
    heavens: { sun: { at: [-2.6, 2.6, -3.2], r: 0.16, color: '#fff6d8' }, moon: { at: [2.4, 2.2, -3.2], r: 0.1 }, stars: { count: 12 } },
    air: {
      haze: { color: '#8fc4c0', from: 2.2, to: 6.5 },
      mist: [{ at: [0, 0.06, -1.1], half: [2.2, 0.08, 0.6], color: '#cfe6c8', thick: 0.2 }],
      specks: [
        { kind: 'dust', count: 24, from: [-1.6, 0.1, -0.6], to: [1.6, 0.9, 1.0], colors: ['#fff6d8', '#c2e07a'], size: 0.006 },
        { kind: 'fireflies', count: 14, from: [-1.8, 0.08, -0.8], to: [1.8, 0.6, 1.3], colors: ['#c2e07a', '#ffd36a'], glow: true, lit: 'night' },
        // the volcano's plume
        { kind: 'smoke', count: 22, from: [-1.72, 1.3, -4.25], to: [-1.2, 2.4, -4.0], colors: ['#4d8a76', '#2f5e56', '#8fc4c0'], size: 0.07 },
      ],
    },
    parts: [
      // the clearing's floor, the trail trodden into it
      { shape: box([0, -0.1, -0.2], [2.6, 0.1, 2.0]), paint: { kind: 'near', shape: TRAIL, within: 0, near: MUD, far: FLOOR }, ramp: ['#0b1410', '#8fbf52'] },
      // the ground rising behind into a ridge, so the trees stand on a slope
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [0, -0.35, -2.0], r: [2.8, 0.75, 0.9] }, by: 0.05, scale: 0.25 }, paint: FLOOR, ramp: ['#0b1410', '#8fbf52'] },
      ...prints,
      // puddles of rain in the ruts, dark and shiny
      ...[[-0.6, 0.62, 0.09], [0.95, 0.58, 0.07], [1.9, 0.63, 0.1]].map(([x, z, r]): PartDoc => ({ shape: { kind: 'ball', at: [x, -0.004, z], r: [r, 0.006, r * 0.55] }, paint: '#2f5e56', glass: { see: 0.3, mirror: 0.5, top: true } })),
      // the volcano far behind, its crater glowing
      { shape: { kind: 'rough', shape: { kind: 'cylinder', at: [-1.45, 0, -4.3], height: 1.25, r: 1.0, rTop: 0.16 }, by: 0.05, scale: 0.25 }, paint: { kind: 'speckle', size: 0.05, colors: ['#2f5e56', '#2f5e56', '#4d8a76', '#132219'] }, ramp: ['#0b1410', '#8fc4c0'], noShadow: true },
      { shape: { kind: 'ball', at: [-1.45, 1.25, -4.3], r: [0.12, 0.03, 0.12] }, paint: '#ff8a2c', glow: true, lit: 'always' },
      // runs of old lava down its side
      { shape: { kind: 'sweep', path: [[-1.38, 1.22, -4.22], [-1.22, 0.95, -4.0], [-1.1, 0.7, -3.75]], r: 0.012, rTo: 0.016 }, paint: '#d0401c', glow: true, lit: 'always', noShadow: true },
    ],
  },
}

/**
 * A turn that holds all loop long: two spins the opposite ways about one axis cancel but for the first's phase, so the
 * bone rests turned `degrees` (a sway must swing, so it can't hold a turn).
 */
const fixedTurn = (bone: string, axis: 'x' | 'y' | 'z', degrees: number): MoveDoc[] => [
  { kind: 'spin', bone, axis, times: 1, phase: degrees / 360 },
  { kind: 'spin', bone, axis, times: -1 },
]

/** One shape of many: joins of at most forty, joined. */
const many = (shapes: ShapeDoc[]): ShapeDoc => shapes.length <= 40 ? { kind: 'join', shapes } : { kind: 'join', shapes: Array.from({ length: Math.ceil(shapes.length / 40) }, (_, i): ShapeDoc => ({ kind: 'join', shapes: shapes.slice(i * 40, i * 40 + 40) })) }

// ---- the blue box ----

const BOX_HALF = 0.135
const FRONT = BOX_HALF + 0.022
/** The door's hinge: the right edge of the doorway, on the front. */
const HINGE: Vec3 = [0.12, 0.05, FRONT]

/** A side's raised framing: rails across and a stile down the middle, laid on the face at `z` (or `x`). */
function framing(face: 'front' | 'back' | 'left' | 'right'): ShapeDoc[] {
  const out: ShapeDoc[] = []
  const d = BOX_HALF + 0.004
  const across = (c: number, y: number, hw: number, hh: number) => face === 'front' || face === 'back'
    ? box([c, y, face === 'front' ? d : -d], [hw, hh, 0.004])
    : box([face === 'right' ? d : -d, y, c], [0.004, hh, hw])
  for (const y of [0.06, 0.17, 0.28, 0.39]) out.push(across(0, y, 0.125, 0.006))
  out.push(across(0, 0.255, 0.006, 0.225))
  return out
}

/** Six small panes in a frame at the top of a face, glowing after dark. */
function windows(face: 'back' | 'left' | 'right'): PartDoc[] {
  const d = BOX_HALF + 0.003
  const pane = (c: number, y: number): ShapeDoc => face === 'back' ? box([c, y, -d], [0.018, 0.017, 0.003]) : box([face === 'right' ? d : -d, y, c], [0.003, 0.017, 0.018])
  const shapes: ShapeDoc[] = []
  for (const c of [-0.08, -0.04, 0.04, 0.08]) for (const y of [0.43, 0.468]) shapes.push(pane(c, y))
  return [{ shape: { kind: 'join', shapes }, paint: '#e8ecd8', glow: true, lit: 'dark', unlit: '#cfe6c8', laid: true }]
}

/** The panes of the doors' top panels, proud of the door. */
const doorPanes = (x0: number, z: number): ShapeDoc[] => [-0.036, 0, 0.036].flatMap((dx) => [0.43, 0.462].map((y) => box([x0 + dx, y, z], [0.014, 0.012, 0.004])))

/** A door's raised panels. */
const doorPanels = (x0: number, z: number): ShapeDoc[] => [0.1, 0.2, 0.3].map((y) => box([x0, y, z], [0.045, 0.04, 0.004]))

/**
 * An old blue police-style call box of wooden panels: corner posts, framed sides with lit panes at the top, a black
 * band round its top, a stepped roof and a lamp that glows after dark. Its right door swings open and shuts again once
 * a loop, and a warm light spills out of it while it is open. Ours, not any show's: it says nothing on it.
 */
export const BLUE_BOX: PropDoc = made('Blue call box', 0.66, [
  // the plinth it stands on
  { shape: box([0, 0.016, 0], [0.168, 0.016, 0.168], 0.004), material: 'boxTrim', bone: 'box' },
  // the walls, hollow inside, with the doorway cut out of the front
  {
    shape: { kind: 'cut', shape: box([0, 0.27, 0], [BOX_HALF, 0.238, BOX_HALF]), hole: { kind: 'join', shapes: [box([0, 0.26, -0.004], [0.125, 0.225, 0.125]), box([0, 0.255, 0.13], [0.121, 0.205, 0.03])] } },
    material: 'boxBlue', bone: 'box',
  },
  // the warm, roundel-patterned lining inside, glowing from the back wall
  { shape: box([0, 0.26, -0.122], [0.12, 0.22, 0.003]), paint: { kind: 'hex', size: 0.03, colors: ['#ffd36a', '#c09060'], line: '#94693c' }, glow: true, lit: 'always', bone: 'box' },
  // the corner posts
  { shape: { kind: 'join', shapes: [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([sx, sz]) => box([sx * 0.145, 0.29, sz * 0.145], [0.016, 0.26, 0.016])) }, material: 'boxTrim', bone: 'box' },
  // framing on the back and sides, and the frame round the doorway with its middle post
  { shape: { kind: 'join', shapes: [...framing('back'), ...framing('left'), ...framing('right')] }, material: 'boxTrim', bone: 'box', noShadow: true },
  { shape: { kind: 'join', shapes: [box([0, 0.47, FRONT - 0.012], [0.13, 0.012, 0.01]), box([0, 0.04, FRONT - 0.012], [0.13, 0.008, 0.01]), box([0, 0.255, FRONT - 0.006], [0.007, 0.215, 0.008])] }, material: 'boxTrim', bone: 'box' },
  ...windows('back'), ...windows('left'), ...windows('right'),
  // the left door, shut, with its panels, panes and a small white notice
  { shape: box([-0.0625, 0.255, FRONT - 0.008], [0.055, 0.205, 0.006]), material: 'boxBlue', bone: 'box' },
  { shape: { kind: 'join', shapes: doorPanels(-0.0625, FRONT - 0.001) }, material: 'boxTrim', bone: 'box', noShadow: true },
  { shape: { kind: 'join', shapes: doorPanes(-0.0625, FRONT - 0.001) }, paint: '#e8ecd8', glow: true, lit: 'dark', unlit: '#cfe6c8', bone: 'box', laid: true },
  {
    shape: box([-0.0625, 0.32, FRONT - 0.0005], [0.026, 0.03, 0.003]),
    paint: { kind: 'decal', paint: '#e8ecd8', rows: ['......', '.kk.k.', '......', '.k.kk.', '......', '.kkk..', '......'], colors: { k: '#132219' }, on: 'z', side: 1, at: [-0.0625, 0.32, FRONT + 0.0025], size: 0.05 },
    bone: 'box', noShadow: true,
  },
  // the right door, which swings open on its hinge, with its panels, panes and handle
  { shape: box([0.0625, 0.255, FRONT - 0.008], [0.055, 0.205, 0.006]), material: 'boxBlue', bone: 'door', touches: true },
  { shape: { kind: 'join', shapes: doorPanels(0.0625, FRONT - 0.001) }, material: 'boxTrim', bone: 'door', noShadow: true, touches: true },
  { shape: { kind: 'join', shapes: doorPanes(0.0625, FRONT - 0.001) }, paint: '#e8ecd8', glow: true, lit: 'dark', unlit: '#cfe6c8', bone: 'door', laid: true, touches: true },
  { shape: { kind: 'join', shapes: [box([0.016, 0.26, FRONT + 0.002], [0.003, 0.012, 0.004]), box([0.016, 0.244, FRONT + 0.002], [0.0025, 0.0025, 0.0045])] }, paint: '#c09060', bone: 'door', noShadow: true, touches: true },
  // the black band round the top, with pale glyphs of our own on each face, lit after dark
  { shape: box([0, 0.528, 0], [0.152, 0.02, 0.152]), paint: '#0b1410', bone: 'box' },
  ...([[0, 1], [0, -1], [1, 0], [-1, 0]] as const).map(([sx, sz]): PartDoc => ({
    shape: sx === 0 ? box([0, 0.528, sz * 0.153], [0.1, 0.008, 0.002]) : box([sx * 0.153, 0.528, 0], [0.002, 0.008, 0.1]),
    paint: { kind: 'bands', axis: sx === 0 ? 'x' : 'z', size: 0.012, colors: ['#e8ecd8', '#0b1410', '#e8ecd8', '#e8ecd8', '#0b1410'] },
    glow: true, lit: 'dark', unlit: '#cfe6c8', bone: 'box', laid: true, noShadow: true,
  })),
  // the stepped roof
  { shape: box([0, 0.555, 0], [0.16, 0.008, 0.16]), material: 'boxTrim', bone: 'box' },
  { shape: box([0, 0.57, 0], [0.13, 0.008, 0.13]), material: 'boxBlue', bone: 'box' },
  { shape: box([0, 0.582, 0], [0.095, 0.006, 0.095]), material: 'boxTrim', bone: 'box' },
  // the lamp on top: a base, a glass that glows after dark, and a little cap
  { shape: { kind: 'cylinder', at: [0, 0.588, 0], height: 0.012, r: 0.022 }, material: 'boxTrim', bone: 'box' },
  { shape: { kind: 'cylinder', at: [0, 0.6, 0], height: 0.038, r: 0.015 }, paint: '#fff6d8', glow: true, lit: 'dark', bone: 'box' },
  { shape: { kind: 'join', shapes: [{ kind: 'cylinder', at: [0, 0.638, 0], height: 0.008, r: 0.02, rTop: 0.012 }, { kind: 'sphere', at: [0, 0.652, 0], r: 0.006 }] }, material: 'boxTrim', bone: 'box' },
  // moss creeping up the plinth from the jungle floor
  { shape: { kind: 'rough', shape: box([-0.12, 0.018, 0.17], [0.05, 0.014, 0.006]), by: 0.006, scale: 0.02 }, material: 'moss', bone: 'box', noShadow: true },
], {
  bones: [{ name: 'box', at: [0, 0, 0], prop: 'Blue call box', tags: ['building', 'lamp', 'magic'] }, { name: 'door', at: HINGE, parent: 'box' }],
  moves: [
    // the door's turn is a still half open plus a swing from shut to wide and back, flattened at the top by a third of
    // its beat, so it stays shut outside its window and stands open a while in the middle
    ...fixedTurn('door', 'y', 47.5),
    { kind: 'sway', bone: 'door', axis: 'y', degrees: 42, times: 1, phase: 0.75, during: DOOR },
    { kind: 'sway', bone: 'door', axis: 'y', degrees: 5.5, times: 3, phase: 0.75, during: DOOR },
  ],
  lights: [
    { at: [0, 0.62, 0], color: '#fff6d8', strength: 1.1, range: 1.1, lit: 'dark', flicker: { by: 0.35, times: 8 } },
    // warm light spilling out while the door is open
    { at: [0.05, 0.26, 0.22], color: '#ffd36a', strength: 0.9, range: 0.7, lit: 'always', during: DOOR },
  ],
})

// ---- the traveler ----

/**
 * A lanky traveler in a brown pinstripe suit, a long brown coat and white trainers, his dark hair swept up in spikes,
 * a little pen torch with a blue tip in one hand and the other in his pocket. Once a loop he leans forward out of
 * a doorway and turns his head to follow something going by. Ours: no one in particular.
 */
export const TRAVELER: PropDoc = (() => {
  const legs: PartDoc[] = [-1, 1].flatMap((s): PartDoc[] => [
    { shape: { kind: 'cone', from: [s * 0.017, 0.2, 0], to: [s * 0.018, 0.022, 0.002], r: 0.012, rTo: 0.011 }, material: 'pinstripe', bone: 'traveler' },
    // white trainers with a pale sole
    { shape: { kind: 'join', shapes: [{ kind: 'ball', at: [s * 0.019, 0.012, 0.012], r: [0.013, 0.011, 0.026] }, box([s * 0.019, 0.003, 0.012], [0.013, 0.003, 0.026], 0.002)] }, paint: { kind: 'split', axis: 'y', at: 0.006, below: '#c09060', above: '#e8ecd8' }, bone: 'traveler', noShadow: true },
  ])
  // spikes of hair swept up and forward
  const spikes: ShapeDoc[] = [[0, 0.03, 0.018, 0.012], [-0.016, 0.026, 0.008, 0.01], [0.016, 0.027, 0.01, 0.01], [-0.008, 0.03, -0.006, 0.01], [0.01, 0.031, -0.004, 0.01], [-0.02, 0.018, -0.012, 0.009], [0.021, 0.02, -0.01, 0.009], [0, 0.024, -0.02, 0.01]]
    .map(([x, y, z, r]): ShapeDoc => ({ kind: 'cone', from: [x * 0.6, 0.378, z * 0.6], to: [x * 1.2, 0.378 + y, z * 1.1 + 0.006], r, rTo: 0.002 }))
  return made('Traveler peeking out', 0.42, [
    ...legs,
    // the jacket and its open front: shirt, a dark tie
    { shape: { kind: 'cone', from: [0, 0.19, 0], to: [0, 0.33, 0.002], r: 0.032, rTo: 0.037 }, material: 'pinstripe', bone: 'traveler' },
    { shape: { kind: 'join', shapes: [box([0, 0.305, 0.031], [0.008, 0.024, 0.004]), { kind: 'cone', from: [0, 0.325, 0.034], to: [0, 0.27, 0.036], r: 0.005, rTo: 0.006 }] }, paint: { kind: 'split', axis: 'x', at: 0.0045, below: '#e8ecd8', above: '#e8ecd8' }, bone: 'traveler', noShadow: true },
    { shape: { kind: 'cone', from: [0, 0.322, 0.037], to: [0, 0.262, 0.039], r: 0.004, rTo: 0.005 }, paint: '#0d1b3a', bone: 'traveler', noShadow: true },
    // the long coat, open down the front, its hem flaring at the knee
    {
      shape: { kind: 'cut', shape: { kind: 'cone', from: [0, 0.335, -0.003], to: [0, 0.12, -0.006], r: 0.042, rTo: 0.052 }, hole: { kind: 'join', shapes: [{ kind: 'cone', from: [0, 0.34, 0], to: [0, 0.1, -0.003], r: 0.036, rTo: 0.046 }, box([0, 0.22, 0.04], [0.022, 0.13, 0.03])] } },
      material: 'coat', bone: 'traveler',
    },
    // shoulders, the right arm down with its hand in the pocket, the left raised with the pen torch
    { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [0.042, 0.322, 0], to: [0.05, 0.235, 0.01], r: 0.012, rTo: 0.011 }, { kind: 'cone', from: [-0.042, 0.322, 0], to: [-0.05, 0.255, 0.016], r: 0.012, rTo: 0.011 }, { kind: 'cone', from: [-0.05, 0.255, 0.016], to: [-0.034, 0.27, 0.06], r: 0.011, rTo: 0.01 }] }, material: 'coat', bone: 'traveler' },
    { shape: { kind: 'sphere', at: [-0.032, 0.272, 0.066], r: 0.009 }, material: 'skin', bone: 'traveler', noShadow: true },
    { shape: { kind: 'cone', from: [-0.03, 0.272, 0.064], to: [-0.026, 0.31, 0.078], r: 0.0035 }, paint: '#94693c', bone: 'traveler', noShadow: true },
    { shape: { kind: 'sphere', at: [-0.025, 0.314, 0.08], r: 0.004 }, paint: '#6f97d8', glow: true, lit: 'always', bone: 'traveler', noShadow: true },
    // the neck and head, the face toward +z
    { shape: { kind: 'cone', from: [0, 0.322, 0.004], to: [0, 0.352, 0.007], r: 0.013 }, material: 'skin', bone: 'head' },
    { shape: { kind: 'ball', at: [0, 0.37, 0.008], r: [0.023, 0.03, 0.025] }, material: 'skin', bone: 'head' },
    // ears, a long nose, brows and eyes
    { shape: { kind: 'join', shapes: [{ kind: 'ball', at: [0.023, 0.37, 0.004], r: [0.004, 0.009, 0.005] }, { kind: 'ball', at: [-0.023, 0.37, 0.004], r: [0.004, 0.009, 0.005] }, { kind: 'cone', from: [0, 0.376, 0.03], to: [0, 0.364, 0.037], r: 0.004, rTo: 0.005 }] }, material: 'skin', bone: 'head', noShadow: true },
    { shape: { kind: 'join', shapes: [{ kind: 'sphere', at: [0.009, 0.376, 0.029], r: 0.003 }, { kind: 'sphere', at: [-0.009, 0.376, 0.029], r: 0.003 }] }, paint: '#2a1d14', bone: 'head', noShadow: true },
    { shape: { kind: 'join', shapes: [box([0.01, 0.384, 0.028], [0.006, 0.0015, 0.003]), box([-0.01, 0.384, 0.028], [0.006, 0.0015, 0.003])] }, paint: '#2a1d14', bone: 'head', noShadow: true },
    // dark hair: a cap over the crown, long sideburns, and the spikes
    { shape: { kind: 'cut', shape: { kind: 'ball', at: [0, 0.38, 0.003], r: [0.026, 0.027, 0.027] }, hole: { kind: 'join', shapes: [box([0, 0.355, 0.02], [0.03, 0.022, 0.02]), box([0, 0.34, 0.0], [0.03, 0.012, 0.03])] } }, paint: '#2a1d14', bone: 'head' },
    { shape: { kind: 'join', shapes: spikes }, paint: { kind: 'speckle', size: 0.008, colors: ['#2a1d14', '#45301f', '#2a1d14'] }, bone: 'head', noShadow: true },
  ], {
    bones: [{ name: 'traveler', at: [0, 0, 0], prop: 'Traveler peeking out', tags: ['person'] }, { name: 'head', at: [0, 0.335, 0.004], parent: 'traveler' }],
    moves: [
      // steps up to the doorway and leans out from his feet, then back: a still half lean plus a swing from upright to
      // full lean, and a step that rests a little back (a bob outside its window rests at its low end)
      ...fixedTurn('traveler', 'x', 6),
      { kind: 'sway', bone: 'traveler', axis: 'x', degrees: 6, times: 1, phase: 0.75, during: PEEK },
      { kind: 'bob', bone: 'traveler', by: [0, 0, 0.04], times: 1, phase: 0.75, during: PEEK },
      // turns his head right, to the front, left and back, following what goes by
      { kind: 'sway', bone: 'head', axis: 'y', degrees: 42, times: 1, phase: 0, during: LOOK },
      // and a little nod and tilt as he looks
      { kind: 'sway', bone: 'head', axis: 'z', degrees: 6, times: 2, phase: 0, during: LOOK },
    ],
    lights: [{ at: [-0.025, 0.315, 0.09], color: '#6f97d8', strength: 0.35, range: 0.12, lit: 'always' }],
  })
})()

// ---- a small dinosaur ----

/** How far a dinosaur walks along the trail, right to left, while it passes. */
const STRIDE_BY: Vec3 = [-3.9, 0, 0]

/**
 * A small feathered dinosaur about the size of a person's leg, green with dark stripes, a pale belly, an orange crest
 * and yellow eyes, striding by on two legs with its tail held out behind. It walks from right to left across the
 * scene once a loop, partway through, and is gone the rest of the time.
 */
export const SMALL_DINOSAUR: PropDoc = (() => {
  const legs: PartDoc[] = [-1, 1].flatMap((s): PartDoc[] => {
    const z = s * 0.022, bone = s < 0 ? 'legL' : 'legR'
    return [
      { shape: { kind: 'cone', from: [0.005, 0.135, z], to: [0.025, 0.078, z * 1.1], r: 0.017, rTo: 0.01 }, material: 'hide', bone },
      { shape: { kind: 'cone', from: [0.025, 0.078, z * 1.1], to: [0.002, 0.022, z * 1.1], r: 0.008, rTo: 0.006 }, paint: '#355e34', bone, noShadow: true },
      // the foot, its long toes forward and a sickle claw held up
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [0.002, 0.022, z * 1.1], to: [-0.03, 0.006, z * 1.1], r: 0.006, rTo: 0.004 }, { kind: 'cone', from: [0.002, 0.022, z * 1.1], to: [-0.026, 0.006, z * 1.1 + s * 0.01], r: 0.004, rTo: 0.003 }] }, paint: '#27462c', bone, noShadow: true },
      { shape: { kind: 'cone', from: [-0.006, 0.014, z * 1.1], to: [-0.012, 0.03, z * 1.1], r: 0.003, rTo: 0.001 }, paint: '#e8ecd8', bone, noShadow: true },
    ]
  })
  return made('Small dinosaur', 0.24, [
    // the body, a pale belly under it, and a ruff of feathers along the back
    { shape: { kind: 'ball', at: [0, 0.145, 0], r: [0.07, 0.038, 0.033] }, material: 'hide', bone: 'body' },
    { shape: { kind: 'ball', at: [-0.008, 0.13, 0], r: [0.055, 0.025, 0.028] }, paint: '#c09060', bone: 'body', noShadow: true },
    { shape: { kind: 'join', shapes: [-0.04, -0.015, 0.01, 0.035].map((x, i): ShapeDoc => ({ kind: 'cone', from: [x, 0.172, 0], to: [x + 0.014, 0.19 - i * 0.003, 0], r: 0.008, rTo: 0.002 })) }, paint: '#27462c', bone: 'body', noShadow: true },
    // little arms folded under the chest, with a fringe of feathers
    { shape: { kind: 'join', shapes: [-1, 1].flatMap((s): ShapeDoc[] => [{ kind: 'cone', from: [-0.05, 0.145, s * 0.026], to: [-0.065, 0.118, s * 0.03], r: 0.006, rTo: 0.004 }, { kind: 'cone', from: [-0.065, 0.118, s * 0.03], to: [-0.08, 0.124, s * 0.026], r: 0.004, rTo: 0.002 }]) }, paint: '#355e34', bone: 'body', noShadow: true },
    // the neck and head, a crest on top, the jaw, and yellow eyes
    { shape: { kind: 'cone', from: [-0.055, 0.16, 0], to: [-0.098, 0.215, 0], r: 0.02, rTo: 0.015 }, material: 'hide', bone: 'neck' },
    { shape: { kind: 'join', shapes: [{ kind: 'ball', at: [-0.112, 0.228, 0], r: [0.03, 0.02, 0.017] }, { kind: 'cone', from: [-0.12, 0.226, 0], to: [-0.158, 0.217, 0], r: 0.013, rTo: 0.008 }] }, paint: '#679a44', bone: 'neck' },
    { shape: { kind: 'cone', from: [-0.115, 0.212, 0], to: [-0.152, 0.207, 0], r: 0.008, rTo: 0.005 }, paint: '#c09060', bone: 'neck', noShadow: true },
    { shape: { kind: 'join', shapes: [0, 1, 2].map((i): ShapeDoc => ({ kind: 'cone', from: [-0.1 + i * 0.012, 0.243, 0], to: [-0.094 + i * 0.016, 0.262 - i * 0.004, 0], r: 0.005, rTo: 0.001 })) }, paint: '#ff8a2c', bone: 'neck', noShadow: true },
    { shape: { kind: 'join', shapes: [{ kind: 'sphere', at: [-0.122, 0.234, 0.014], r: 0.0045 }, { kind: 'sphere', at: [-0.122, 0.234, -0.014], r: 0.0045 }] }, paint: '#ffd36a', glow: true, keeps: true, bone: 'neck', noShadow: true },
    // the tail held out stiff behind, thinning to a point
    { shape: { kind: 'sweep', path: [[0.055, 0.148, 0], [0.11, 0.156, 0], [0.17, 0.165, 0], [0.24, 0.17, 0]], r: 0.024, rTo: 0.004 }, material: 'hide', bone: 'tail' },
    { shape: { kind: 'join', shapes: [0.15, 0.2, 0.235].map((x): ShapeDoc => ({ kind: 'cone', from: [x, 0.17, 0], to: [x + 0.025, 0.182, 0], r: 0.006, rTo: 0.001 })) }, paint: '#27462c', bone: 'tail', noShadow: true },
    ...legs,
  ], {
    bones: [
      { name: 'dino', at: [0, 0, 0], prop: 'Small dinosaur', tags: ['animal'] },
      { name: 'body', at: [0, 0.135, 0], parent: 'dino' },
      { name: 'neck', at: [-0.055, 0.16, 0], parent: 'body' },
      { name: 'tail', at: [0.05, 0.148, 0], parent: 'body' },
      { name: 'legL', at: [0.005, 0.135, -0.022], parent: 'body' },
      { name: 'legR', at: [0.005, 0.135, 0.022], parent: 'body' },
    ],
    moves: [
      { kind: 'pass', bone: 'dino', by: STRIDE_BY, times: 1, phase: 0, during: WALK },
      // a stride: legs swinging out of step, the body bobbing twice a stride, the head bobbing and the tail swinging
      { kind: 'sway', bone: 'legL', axis: 'z', degrees: 26, times: 20, phase: 0 },
      { kind: 'sway', bone: 'legR', axis: 'z', degrees: 26, times: 20, phase: 0.5 },
      { kind: 'bob', bone: 'body', by: [0, 0.006, 0], times: 40, phase: 0.25 },
      { kind: 'sway', bone: 'neck', axis: 'z', degrees: 5, times: 20, phase: 0.1 },
      { kind: 'sway', bone: 'tail', axis: 'y', degrees: 7, times: 20, phase: 0.2 },
    ],
  })
})()

// ---- plants ----

/** A frond arching out along `way` ([x, z], length 1) from `at`: a stem with leaflets lying flat along it, drooping at its tip. */
function frond(at: Vec3, way: [number, number], length: number, rise: number, leaflet: number, n = 6): ShapeDoc[] {
  const [wx, wz] = way
  const point = (t: number): Vec3 => [at[0] + wx * length * t, at[1] + rise * Math.sin(t * Math.PI * 0.85) - length * 0.35 * t * t, at[2] + wz * length * t]
  const out: ShapeDoc[] = [{ kind: 'sweep', path: [0, 0.33, 0.66, 1].map(point), r: leaflet * 0.18, rTo: leaflet * 0.06 }]
  for (let i = 1; i <= n; i++) {
    const t = i / (n + 1), w = leaflet * (1 - t * 0.55)
    out.push({ kind: 'ball', at: point(t), r: [Math.abs(wz) * w + Math.abs(wx) * w * 0.55, w * 0.16, Math.abs(wx) * w + Math.abs(wz) * w * 0.55] })
  }
  return out
}

/** `n` ways round the upright, turned by `turn` of a whole turn, each with a little of its own wander. */
const ways = (n: number, turn: number, seed: number): [number, number][] => Array.from({ length: n }, (_, i) => {
  const a = ((i + turn + (rnd(seed + i) - 0.5) * 0.4) / n) * Math.PI * 2
  return [Math.cos(a), Math.sin(a)]
})

/** A tree fern: a shaggy trunk with a crown of long arching fronds that rustle and sway. */
export const TREE_FERN: PropDoc = (() => {
  const top: Vec3 = [0.03, 0.66, 0.01]
  const fronds = ways(7, 0.1, 3).map((w, i) => frond(top, w, 0.34 + rnd(i + 7) * 0.08, 0.06 + rnd(i + 2) * 0.05, 0.085, 2))
  return made('Tree fern', 0.75, [
    { shape: { kind: 'rough', shape: { kind: 'cone', from: [0, 0, 0], to: top, r: 0.048, rTo: 0.032 }, by: 0.008, scale: 0.03 }, material: 'fernTrunk', bone: 'treeFern' },
    { shape: { kind: 'join', shapes: fronds.slice(0, 4).flat() }, material: 'frond', bone: 'crown', noShadow: true },
    { shape: { kind: 'join', shapes: fronds.slice(4).flat() }, material: 'leaf', bone: 'crown', noShadow: true },
    // a curled fiddlehead in the middle
    { shape: { kind: 'join', shapes: [{ kind: 'cone', from: top, to: add(top, [0, 0.07, 0]), r: 0.008, rTo: 0.006 }, { kind: 'ring', at: add(top, [0, 0.085, 0]), r: 0.012, tube: 0.005 }] }, paint: '#8fbf52', bone: 'crown', noShadow: true },
  ], {
    bones: [{ name: 'treeFern', at: [0, 0, 0], prop: 'Tree fern', tags: ['plant', 'evergreen'] }, { name: 'crown', at: top, parent: 'treeFern' }],
    moves: [
      { kind: 'sway', bone: 'treeFern', axis: 'z', degrees: 1.2, times: 2, phase: 0.3, wind: 3 },
      { kind: 'sway', bone: 'crown', axis: 'x', degrees: 3, times: 3, phase: 0.1, wind: 7 },
      { kind: 'rustle', bone: 'crown', by: 0.008, times: 6, wind: 2 },
    ],
  }, 0.9)
})()

/** A cycad: a squat trunk like a pineapple with a ring of stiff, glossy fronds and a cone in the middle. */
export const CYCAD: PropDoc = (() => {
  const top: Vec3 = [0, 0.15, 0]
  const fronds = ways(8, 0, 5).map((w, i) => frond(top, w, 0.2 + rnd(i) * 0.04, 0.09, 0.055, 2))
  return made('Cycad', 0.3, [
    { shape: { kind: 'lathe', at: [0, 0, 0], profile: [[0.05, 0], [0.058, 0.04], [0.052, 0.11], [0.036, 0.16]] }, paint: { kind: 'hex', size: 0.03, colors: ['#6b4a2c', '#94693c'], line: '#2a1d14' }, ramp: BARK_RAMP, bone: 'cycad' },
    { shape: many(fronds.flat()), material: 'leaf', bone: 'cycadCrown', noShadow: true },
    { shape: { kind: 'ball', at: add(top, [0, 0.03, 0]), r: [0.022, 0.04, 0.022] }, paint: { kind: 'speckle', size: 0.008, colors: ['#c09060', '#94693c', '#6b4a2c'] }, bone: 'cycad', noShadow: true },
  ], {
    bones: [{ name: 'cycad', at: [0, 0, 0], prop: 'Cycad', tags: ['plant', 'evergreen'] }, { name: 'cycadCrown', at: top, parent: 'cycad' }],
    moves: [{ kind: 'sway', bone: 'cycadCrown', axis: 'z', degrees: 2, times: 2, phase: 0.6, wind: 5 }, { kind: 'rustle', bone: 'cycadCrown', by: 0.005, times: 5, wind: 2 }],
  }, 0.45)
})()

/** A clump of low ferns, their fronds arching every way, in two greens. */
export const FERN_CLUMP: PropDoc = (() => {
  const plants: [Vec3, number][] = [[[0, 0, 0], 1], [[0.09, 0, 0.05], 0.8], [[-0.08, 0, 0.04], 0.75], [[0.02, 0, -0.08], 0.85]]
  return made('Fern clump', 0.2, plants.map(([at, s], i): PartDoc => ({
    shape: { kind: 'rosette', at, r: 0.15 * s, leaves: 13 + i * 2, seed: 4 + i * 3 },
    material: i % 2 ? 'frond' : 'leaf', bone: `fern${i}`, noShadow: true,
  })), {
    bones: [{ name: 'ferns', at: [0, 0, 0], prop: 'Fern clump', tags: ['plant', 'evergreen'] }, ...plants.map(([at], i) => ({ name: `fern${i}`, at, parent: 'ferns' }))],
    moves: plants.flatMap(([,], i): MoveDoc[] => [
      { kind: 'sway', bone: `fern${i}`, axis: i % 2 ? 'x' : 'z', degrees: 4, times: 2 + (i % 2), phase: rnd(i + 30), wind: 8 },
      { kind: 'rustle', bone: `fern${i}`, by: 0.006, times: 5, wind: 2 },
    ]),
  }, 0.45)
})()

/** A stand of horsetails: jointed green stems ringed in black, with whorls of fine leaves and a cone at each tip. */
export const HORSETAILS: PropDoc = (() => {
  const stems = Array.from({ length: 5 }, (_, i): [Vec3, number] => [[(rnd(i) - 0.5) * 0.14, 0, (rnd(i + 9) - 0.5) * 0.12], 0.18 + rnd(i + 3) * 0.12])
  return made('Horsetails', 0.3, [
    { shape: { kind: 'join', shapes: stems.map(([at, h], i): ShapeDoc => ({ kind: 'cone', from: at, to: [at[0] + (rnd(i + 4) - 0.5) * 0.04, h, at[2] + (rnd(i + 6) - 0.5) * 0.04], r: 0.008, rTo: 0.006 })) }, paint: { kind: 'bands', axis: 'y', size: 0.012, colors: ['#679a44', '#679a44', '#679a44', '#132219'] }, ramp: LEAF_RAMP, bone: 'horsetails', noShadow: true },
    { shape: { kind: 'join', shapes: stems.map(([at, h], i): ShapeDoc => ({ kind: 'ball', at: [at[0] + (rnd(i + 4) - 0.5) * 0.04, h + 0.014, at[2] + (rnd(i + 6) - 0.5) * 0.04], r: [0.008, 0.016, 0.008] })) }, paint: '#94693c', bone: 'horsetails', noShadow: true },
  ], {
    bones: [{ name: 'horsetails', at: [0, 0, 0], prop: 'Horsetails', tags: ['plant', 'evergreen'] }],
    moves: [{ kind: 'sway', bone: 'horsetails', axis: 'z', degrees: 3, times: 3, phase: 0.4, wind: 9 }, { kind: 'rustle', bone: 'horsetails', by: 0.004, times: 4, wind: 2 }],
  })
})()

/**
 * A giant jungle tree: a trunk on spreading buttress roots, a wide crown of dark glossy leaves, and vines hanging from
 * its limbs, the crown rustling and the vines swinging.
 */
export const JUNGLE_TREE: PropDoc = (() => {
  const crown: Vec3 = [0.55, 0.32, 0.5]
  const vines: Vec3[][] = [[[0.32, 1.1, 0.12], [0.34, 0.85, 0.14], [0.3, 0.6, 0.15]], [[-0.25, 1.15, 0.22], [-0.27, 0.9, 0.24], [-0.24, 0.72, 0.25]], [[0.1, 1.05, 0.38], [0.12, 0.78, 0.4], [0.09, 0.5, 0.42]], [[-0.4, 1.08, -0.1], [-0.42, 0.82, -0.08], [-0.4, 0.6, -0.08]]]
  return made('Giant jungle tree', 1.5, [
    { shape: { kind: 'tree', at: [0, 0, 0], height: 0.95, crown, r: 0.1, points: 220, leaves: 0.075, seed: 17, only: 'limbs' }, material: 'bark', bone: 'jungleTree' },
    // buttress roots flaring out from the trunk's foot
    { shape: { kind: 'join', blend: 'smooth', by: 0.03, shapes: ways(5, 0.2, 4).map(([x, z], i): ShapeDoc => ({ kind: 'cone', from: [x * 0.02, 0.32 - rnd(i) * 0.06, z * 0.02], to: [x * (0.26 + rnd(i + 3) * 0.08), -0.01, z * (0.26 + rnd(i + 3) * 0.08)], r: 0.04, rTo: 0.012 })) }, material: 'bark', bone: 'jungleTree' },
    { shape: { kind: 'tree', at: [0, 0, 0], height: 0.95, crown, r: 0.1, points: 220, leaves: 0.075, seed: 17, only: 'leaves' }, material: 'leaf', bone: 'leaves', noShadow: true },
    // moss and a few bracket fungi on the trunk
    ...vines.map((path, i): PartDoc => ({ shape: { kind: 'join', shapes: [{ kind: 'sweep', path, r: 0.007, rTo: 0.005 }, ...path.slice(1).map((p): ShapeDoc => ({ kind: 'ball', at: add(p, [0.012, 0.02, 0]), r: [0.018, 0.006, 0.014] }))] }, material: 'frond', bone: `vine${i}`, noShadow: true })),
  ], {
    bones: [
      { name: 'jungleTree', at: [0, 0, 0], prop: 'Giant jungle tree', tags: ['tree', 'evergreen'] },
      { name: 'leaves', at: [0, 0.95, 0], parent: 'jungleTree' },
      ...vines.map((p, i) => ({ name: `vine${i}`, at: p[0], parent: 'jungleTree' })),
    ],
    moves: [
      { kind: 'sway', bone: 'leaves', axis: 'z', degrees: 1.2, times: 2, phase: 0.2, wind: 3 },
      { kind: 'rustle', bone: 'leaves', by: 0.012, times: 6, wind: 2 },
      ...vines.map((_, i): MoveDoc => ({ kind: 'sway', bone: `vine${i}`, axis: i % 2 ? 'x' : 'z', degrees: 3, times: 2 + (i % 2), phase: rnd(i + 50), wind: 8 })),
    ],
  }, 1.3)
})()

/** A fallen log furred with moss, ferns sprouting from it, a bracket fungus on its end. */
export const MOSSY_LOG: PropDoc = made('Mossy log', 0.14, [
  { shape: { kind: 'rough', shape: { kind: 'cone', from: [-0.28, 0.055, 0], to: [0.28, 0.05, 0.02], r: 0.055, rTo: 0.048 }, by: 0.006, scale: 0.03 }, material: 'bark', bone: 'log' },
  { shape: { kind: 'rough', shape: { kind: 'ball', at: [0, 0.088, 0.005], r: [0.24, 0.028, 0.045] }, by: 0.008, scale: 0.03 }, material: 'moss', bone: 'log', noShadow: true },
  { shape: { kind: 'join', shapes: [...frond([0.1, 0.1, 0.01], [0.6, 0.8], 0.1, 0.07, 0.022, 4), ...frond([0.1, 0.1, 0.01], [-0.8, 0.6], 0.1, 0.07, 0.022, 4), ...frond([0.1, 0.1, 0.01], [0.2, -1], 0.09, 0.07, 0.022, 4)] }, material: 'frond', bone: 'logFern', noShadow: true },
  { shape: { kind: 'brackets', at: [-0.27, 0.06, 0.02], facing: [-1, 0.3], r: 0.025, count: 2, seed: 5 }, paint: '#e8ecd8', bone: 'log', noShadow: true },
], {
  bones: [{ name: 'log', at: [0, 0, 0], prop: 'Mossy log', tags: ['plant', 'thing'] }, { name: 'logFern', at: [0.1, 0.1, 0.01], parent: 'log' }],
  moves: [{ kind: 'sway', bone: 'logFern', axis: 'x', degrees: 4, times: 2, phase: 0.3, wind: 8 }],
}, 0.6)

/** A boulder of gray-green rock, moss on its top. */
export const JUNGLE_BOULDER: PropDoc = made('Mossy boulder', 0.16, [
  { shape: { kind: 'rough', shape: { kind: 'ball', at: [0, 0.07, 0], r: [0.15, 0.1, 0.12] }, by: 0.02, scale: 0.08 }, material: 'rock', bone: 'boulder' },
  { shape: { kind: 'rough', shape: { kind: 'ball', at: [-0.01, 0.13, 0.0], r: [0.11, 0.045, 0.09] }, by: 0.012, scale: 0.05 }, material: 'moss', bone: 'boulder', noShadow: true },
], { bones: [{ name: 'boulder', at: [0, 0, 0], prop: 'Mossy boulder', tags: ['rock'] }] }, 0.32)

/** A nest of dry fronds and mud with four speckled eggs in it. */
export const EGG_NEST: PropDoc = made('Nest of eggs', 0.08, [
  { shape: { kind: 'cut', shape: { kind: 'rough', shape: { kind: 'ball', at: [0, 0.025, 0], r: [0.1, 0.035, 0.09] }, by: 0.008, scale: 0.02 }, hole: { kind: 'ball', at: [0, 0.055, 0], r: [0.075, 0.035, 0.065] } }, paint: { kind: 'speckle', size: 0.01, colors: ['#6b4a2c', '#94693c', '#45301f'] }, ramp: BARK_RAMP, bone: 'nest' },
  ...([[-0.025, -0.012], [0.025, -0.015], [0.0, 0.025], [0.035, 0.022]] as const).map(([x, z], i): PartDoc => ({ shape: { kind: 'ball', at: [x, 0.04 + i * 0.002, z], r: [0.022, 0.03, 0.022] }, paint: { kind: 'speckle', size: 0.006, colors: ['#e8ecd8', '#e8ecd8', '#c09060', '#4d8a76'] }, bone: 'nest', noShadow: true })),
], { bones: [{ name: 'nest', at: [0, 0, 0], prop: 'Nest of eggs', tags: ['animal', 'thing'] }] }, 0.25)

/** A dragonfly as big as a crow, its wings a blur, circling low over the clearing. */
export const GIANT_DRAGONFLY: PropDoc = (() => {
  const R = 0.32
  return made('Giant dragonfly', 0.1, [
    { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [R - 0.04, 0, 0], to: [R + 0.06, 0, 0], r: 0.006, rTo: 0.004 }, { kind: 'sphere', at: [R - 0.048, 0, 0], r: 0.011 }] }, paint: { kind: 'bands', axis: 'x', size: 0.01, colors: ['#2f5e56', '#4d8a76', '#0b1410'] }, bone: 'fly', noShadow: true },
    { shape: { kind: 'join', shapes: [-1, 1].flatMap((s): ShapeDoc[] => [{ kind: 'ball', at: [R - 0.03, 0.004, s * 0.05], r: [0.014, 0.002, 0.048] }, { kind: 'ball', at: [R - 0.005, 0.004, s * 0.045], r: [0.011, 0.002, 0.042] }]) }, paint: '#cfe6c8', glass: { see: 0.6, mirror: 0.4 }, bone: 'wings', noShadow: true },
    { shape: { kind: 'join', shapes: [{ kind: 'sphere', at: [R - 0.056, 0.004, 0.007], r: 0.005 }, { kind: 'sphere', at: [R - 0.056, 0.004, -0.007], r: 0.005 }] }, paint: '#d0401c', bone: 'fly', noShadow: true },
  ], {
    bones: [{ name: 'circle', at: [0, 0, 0], prop: 'Giant dragonfly', tags: ['animal'] }, { name: 'fly', at: [R, 0, 0], parent: 'circle' }, { name: 'wings', at: [R - 0.02, 0.004, 0], parent: 'fly' }],
    moves: [
      { kind: 'spin', bone: 'circle', axis: 'y', times: 3 },
      { kind: 'bob', bone: 'fly', by: [0, 0.03, 0], times: 5 },
      { kind: 'sway', bone: 'wings', axis: 'x', degrees: 18, times: 60 },
    ],
  }, 0.75)
})()

/** A pterosaur with a long crest, gliding in wide circles high over the trees, its wings beating now and then. */
export const PTEROSAUR: PropDoc = (() => {
  const R = 0.7
  return made('Gliding pterosaur', 0.1, [
    { shape: { kind: 'join', shapes: [{ kind: 'ball', at: [R, 0, 0], r: [0.016, 0.012, 0.04] }, { kind: 'cone', from: [R, 0.004, -0.036], to: [R, 0.012, -0.08], r: 0.008, rTo: 0.003 }, { kind: 'cone', from: [R, 0.014, -0.05], to: [R, 0.03, -0.012], r: 0.005, rTo: 0.001 }] }, paint: '#7a2c18', bone: 'ptero', noShadow: true },
    { shape: { kind: 'join', shapes: [-1, 1].map((s): ShapeDoc => ({ kind: 'ball', at: [R + s * 0.075, 0.004, 0.0], r: [0.075, 0.003, 0.028] })) }, paint: '#94693c', bone: 'pteroWings', noShadow: true },
  ], {
    bones: [{ name: 'soar', at: [0, 0, 0], prop: 'Gliding pterosaur', tags: ['animal'] }, { name: 'ptero', at: [R, 0, 0], parent: 'soar' }, { name: 'pteroWings', at: [R, 0, 0], parent: 'ptero' }],
    moves: [
      { kind: 'spin', bone: 'soar', axis: 'y', times: -1 },
      { kind: 'sway', bone: 'ptero', axis: 'z', degrees: 14, times: 1, phase: 0.25 },
      { kind: 'bob', bone: 'ptero', by: [0, 0.06, 0], times: 2 },
      { kind: 'sway', bone: 'pteroWings', axis: 'z', degrees: 6, times: 6 },
    ],
  }, 1.6)
})()

/** The pieces above as the library lists them. */
export const JUNGLE_MADE: MadeProp[] = [
  { id: 'prehistoric-jungle', tags: ['grassy'], kind: 'land', about: 'A prehistoric jungle clearing: dark leaf litter round a muddy trail with three-toed prints, ground rising behind, and a volcano smoking far off', prop: JUNGLE_CLEARING },
  { id: 'blue-call-box', tags: ['building', 'lamp', 'magic'], kind: 'prop', group: 'buildings', about: 'An old blue police-style call box of wooden panels with a lamp on top; its door swings open once a loop and warm light spills out', prop: BLUE_BOX },
  { id: 'peeking-traveler', tags: ['person'], kind: 'prop', group: 'living', about: 'A lanky traveler in a brown pinstripe suit, long coat and white trainers who leans forward and looks about once a loop; stand him in a doorway', prop: TRAVELER },
  { id: 'small-dinosaur', tags: ['animal'], kind: 'prop', group: 'living', about: 'A small feathered dinosaur, green and striped with an orange crest, that strides by from right to left once a loop', prop: SMALL_DINOSAUR },
  { id: 'tree-fern', tags: ['plant', 'evergreen'], kind: 'prop', about: 'A tree fern with a shaggy trunk and a crown of long arching fronds', prop: TREE_FERN },
  { id: 'cycad', tags: ['plant', 'evergreen'], kind: 'prop', about: 'A cycad: a squat scaly trunk with a ring of stiff glossy fronds', prop: CYCAD },
  { id: 'fern-clump', tags: ['plant', 'evergreen'], kind: 'prop', about: 'A clump of low ferns arching every way, in two greens', prop: FERN_CLUMP },
  { id: 'horsetails', tags: ['plant', 'evergreen'], kind: 'prop', about: 'A stand of jointed horsetails with whorls of fine leaves', prop: HORSETAILS },
  { id: 'giant-jungle-tree', tags: ['tree', 'evergreen'], kind: 'prop', about: 'A giant jungle tree on buttress roots, its wide crown rustling and vines hanging from its limbs', prop: JUNGLE_TREE },
  { id: 'mossy-log', tags: ['plant', 'thing'], kind: 'prop', about: 'A fallen log furred with moss, ferns sprouting from it', prop: MOSSY_LOG },
  { id: 'mossy-boulder', tags: ['rock'], kind: 'prop', about: 'A boulder of gray-green rock with moss on its top', prop: JUNGLE_BOULDER },
  { id: 'nest-of-eggs', tags: ['animal', 'thing'], kind: 'prop', about: 'A nest of dry fronds and mud with four speckled eggs', prop: EGG_NEST },
  { id: 'giant-dragonfly', tags: ['animal'], kind: 'prop', group: 'living', about: 'A dragonfly as big as a crow, circling low', prop: GIANT_DRAGONFLY },
  { id: 'gliding-pterosaur', tags: ['animal'], kind: 'prop', group: 'living', about: 'A crested pterosaur gliding in wide circles high overhead', prop: PTEROSAUR },
]

const at = (prop: string, x: number, y: number, z: number, turn = 0, size = 1, phase?: number) => ({ prop, at: [x, y, z] as Vec3, turn, size, ...(phase === undefined ? {} : { phase }) })

/** Where the box stands, and the traveler inside its doorway. */
const BOX_AT: Vec3 = [0, 0, -0.1]

/** The blue box in the jungle: the clearing and the pieces set down on it. */
export const JUNGLE_PROJECT: SceneProject = {
  kind: 'blobscape-project',
  version: 1,
  name: 'Blue box in the jungle',
  loop: JUNGLE_LOOP,
  land: 'prehistoric-jungle',
  props: [
    at('blue-call-box', ...BOX_AT),
    at('peeking-traveler', 0.062, 0.032, BOX_AT[2] + 0.07),
    // the two dinosaurs, the second a little smaller, nearer and a moment behind
    at('small-dinosaur', 1.95, 0, 0.56),
    at('small-dinosaur', 2.0, 0, 0.7, 0, 0.86, 0.045),
    // giant trees behind, tree ferns and cycads round the clearing
    at('giant-jungle-tree', -1.3, 0, -0.95),
    at('giant-jungle-tree', 1.45, 0, -1.15, 140, 0.9),
    at('giant-jungle-tree', 0.2, 0, -1.75, 60, 1.1),
    at('tree-fern', -0.62, 0, -0.42),
    at('tree-fern', 0.72, 0, -0.55, 120, 0.85, 0.3),
    at('tree-fern', 1.7, 0, 0.1, 40, 1.1, 0.55),
    at('cycad', -0.42, 0, 0.12, 20),
    at('cycad', 0.5, 0, 0.12, 70, 0.85, 0.4),
    // ferns and horsetails filling the ground, kept off the trail
    at('fern-clump', -0.22, 0, -0.32, 0, 1, 0.1),
    at('fern-clump', 0.3, 0, -0.36, 90, 0.9, 0.5),
    at('fern-clump', -1.0, 0, 0.18, 40, 1.1, 0.7),
    at('fern-clump', 1.15, 0, 0.18, 200, 1, 0.3),
    at('fern-clump', 0.95, 0, 1.15, 120, 1.2, 0.9),
    at('fern-clump', -0.5, 0, 1.2, 300, 1.1, 0.6),
    at('fern-clump', 1.9, 0, -0.6, 10, 1.2, 0.2),
    at('horsetails', -0.82, 0, -0.05, 0, 1, 0.25),
    at('horsetails', 1.02, 0, -0.2, 60, 1.1, 0.65),
    // a log and a boulder in the foreground, the nest beside the log
    at('mossy-log', -0.95, 0, 0.98, 15),
    at('mossy-boulder', 0.75, 0, 0.12, 30),
    at('mossy-boulder', -1.55, 0, -0.55, 110, 1.3),
    at('nest-of-eggs', -0.55, 0, 0.96, 0, 1),
    // a dragonfly circling the clearing and a pterosaur high over the trees
    at('giant-dragonfly', 0.35, 0.55, 0.3),
    at('gliding-pterosaur', 0.2, 1.55, -1.1),
  ],
}
