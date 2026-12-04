/**
 * The lava lamp on the pixel renderer (pure, tested): the base and cap cut crisp with the glass as a hollow shell of
 * real glass tinted by the liquid (`cutLamp`), and the wax as a melt (`waxShapes`, `waxMelt`): the same shapes
 * surface.ts asks distances of, handed to the stage as ellipsoids and tubes it marches a pixel at a time, so the wax is
 * round to the pixel, hot at its core and glowing, with nothing cut again as it moves.
 */
import { buildVoxels, lathe, type VoxelPart } from '../../splat-engine/voxel.ts'
import type { CompiledScene } from '../../splat-engine/sceneDoc.ts'
import { MAX_MELT_SHAPES, MELT_FLOATS, MELT_RADII, cutPixelScene, type PixelLamp, type PixelMelt, type PixelScene } from '../../splat-engine/pixel/index.ts'
import { GLASS_FLOOR, GLASS_HEIGHT, GLASS_THICK, LAMP_STYLES, VESSEL, glassRadius, type LampStyle, type WaxColor } from './lamp.ts'
import { waxParts } from './surface.ts'
import { VISCOUS, Wax, radiiOf, type WaxKnobs } from './wax.ts'

type Vec3 = [number, number, number]

/** How far in from the glass the wax stops, and how wide its joins between touching blobs are (the surface's cell). */
export const WAX_INSET = 0.004, WAX_CELL = 0.006
/** A blob drawn out past `TEAR_FROM` trails a tail, this many of its lengths longer for each unit it is drawn out further. */
const TEAR_FROM = 1.15, TEAR_LONG = 1.6
/** How much of its own light the hottest wax gives. */
export const WAX_GLOW = 0.62
/** How thick a line of sight through the wax must be to see its hot core. */
export const WAX_CORE = 0.07
/** How far the glass reaches in from its inside radius, so the shell is two or more cells thick. */
const GLASS_IN = 0.004
/** How much of what is behind the glass shows through it, and how much it mirrors. */
export const GLASS_SEE = 0.82, GLASS_MIRROR = 0.2
/** How much the liquid glows, at the bottom (over the bulb) and the top, as a share at full heat. */
const LIQUID_LOW = 0.12, LIQUID_TOP = 0.025

/** The glass: a hollow shell round the inside of the glass, closed at the bottom, as one lathe. */
export function glassShell(): VoxelPart['shape'] {
  const steps = 96, outer: [number, number][] = [], inner: [number, number][] = []
  for (let k = 0; k <= steps; k++) {
    const y = (k / steps) * GLASS_HEIGHT
    outer.push([glassRadius(y) + GLASS_THICK, y])
    inner.push([glassRadius(y) - GLASS_IN, y])
  }
  return lathe([0, GLASS_FLOOR, 0], [[0, -GLASS_THICK], [glassRadius(0) + GLASS_THICK, -GLASS_THICK], ...outer, ...inner.reverse(), [0, 0]])
}

/** The base's and cap's parts with the glass after them (the last part), tinted by the liquid. */
export function lampParts(style: LampStyle, liquid: Vec3): VoxelPart[] {
  return [...style.parts(), { shape: glassShell(), color: liquid, bone: 'lamp', glass: { see: GLASS_SEE, mirror: GLASS_MIRROR } }]
}

/**
 * The lamp cut for the pixel renderer at a grid spacing: the base and cap as surfels the stage lights (the bulb's
 * porthole and the like glowing), the glass after them as glass. The parts stand in for a compiled description, which
 * is how the cut learns which part is glass and which shapes cast the lamps' shadows.
 */
export function cutLamp(style: LampStyle, liquid: Vec3, spacing: number): PixelScene {
  const parts = lampParts(style, liquid)
  const spec = { bones: [{ name: 'lamp', parent: -1, head: [0, 0, 0] as Vec3 }], parts, disc: 0.75, trueShell: true, light: { dir: [-0.5, 0.7, 0.55] as Vec3, ambient: 0.55, shadow: 0.5 } }
  const compiled = { spec: () => spec, paints: [], windows: [] } as unknown as CompiledScene
  return cutPixelScene({ make: (sp) => buildVoxels({ ...spec, spacing: sp }), compiled }, { spacing, live: true })
}

/** The glass's surfels (the cut's last, after the solid ones) and how high each stands, 0 at the glass's floor to 1 at its top. */
export function glassRows(scene: PixelScene): { rows: Int32Array; height: Float32Array } {
  const n = scene.count - scene.solid, rows = new Int32Array(n), height = new Float32Array(n)
  for (let k = 0; k < n; k++) {
    const i = scene.solid + k
    rows[k] = i
    height[k] = Math.max(0, Math.min(1, (scene.data[i * 16 + 1] - GLASS_FLOOR) / GLASS_HEIGHT))
  }
  return { rows, height }
}

/** The glass's colors and glow: the liquid's tint, glowing low down over the bulb and less up the glass, by the bulb's heat (0 off). */
export function glassPaint(height: Float32Array, liquid: Vec3, bulb: number): { colors: Float32Array; glow: Float32Array } {
  const colors = new Float32Array(height.length * 3), glow = new Float32Array(height.length)
  for (let k = 0; k < height.length; k++) {
    colors.set(liquid, k * 3)
    const u = height[k]
    glow[k] = bulb * (LIQUID_TOP + (LIQUID_LOW - LIQUID_TOP) * Math.exp(-u * 3.2))
  }
  return { colors, glow }
}

/** A wax frame for the stage: its shapes (melt.ts), its pool, and what it is doing. */
export interface WaxShapes {
  shapes: Float32Array
  count: number
  pool: { depth: number; heat: number; swell: number }
  /** Where the hottest big blobs are and how hot, for lamps that follow them (x, y, z, heat, size), up to two. */
  hot: Float32Array
  blobs: number
  events: Wax['events']
  time: number
}

/** A temperature as the melt's heat: 0 cold to 1 at the bulb's heat. */
export const heatOf = (temp: number) => Math.max(0, Math.min(1, (temp - 0.3) / 0.6))

/** The wax as shapes for the stage's melt, at a moment of the page's clock (the skin's wobble). */
export function waxShapes(wax: Wax, seconds: number, cell = WAX_CELL): WaxShapes {
  const parts = waxParts(wax, seconds, cell)
  const shapes = new Float32Array(MAX_MELT_SHAPES * MELT_FLOATS)
  let count = 0
  // blobs first (each is its own body), then the necks and tails that join them, as many as there is room for
  const order = [...parts.filter((p) => p.kind === 'blob'), ...parts.filter((p) => p.kind !== 'blob')]
  for (const p of order) {
    if (count >= MAX_MELT_SHAPES) break
    const o = count++ * MELT_FLOATS
    if (p.kind === 'blob') shapes.set([p.c[0], p.c[1], p.c[2], 0, p.u[0], p.u[1], p.u[2], p.along, p.across, p.k, heatOf(p.temp), p.seed], o)
    else shapes.set([p.a[0], p.a[1], p.a[2], 1, p.b[0], p.b[1], p.b[2], p.ra, p.rb, p.k, heatOf(p.temp), 0], o)
  }
  // a blob drawn out by its speed trails a tail behind it, narrowing away from its body: a teardrop, not an egg
  for (const b of wax.blobs) {
    if (count >= MAX_MELT_SHAPES) break
    const speed = Math.hypot(b.vx, b.vy, b.vz)
    if (b.into !== undefined || b.grow > 0 || b.stretch < TEAR_FROM || speed < 1e-4) continue
    const [along, across] = radiiOf(b), ux = b.vx / speed, uy = b.vy / speed, uz = b.vz / speed
    const reach = along * (0.4 + TEAR_LONG * (b.stretch - TEAR_FROM)), from = along * 0.3
    const a: Vec3 = [b.x - ux * from, b.y - uy * from, b.z - uz * from], e: Vec3 = [b.x - ux * (from + reach), b.y - uy * (from + reach), b.z - uz * (from + reach)]
    shapes.set([a[0], a[1], a[2], 1, e[0], e[1], e[2], across * 0.72, across * 0.16, across * 0.7, heatOf(b.temp) * 0.9, 0], count++ * MELT_FLOATS)
  }
  const hot = new Float32Array(10)
  const big = wax.blobs.filter((b) => b.into === undefined).sort((a, b) => b.vol * heatOf(b.temp) - a.vol * heatOf(a.temp)).slice(0, 2)
  big.forEach((b, i) => hot.set([b.x, b.y, b.z, heatOf(b.temp), Math.cbrt(b.vol)], i * 5))
  return { shapes, count, pool: { depth: wax.pool.depth, heat: heatOf(wax.pool.temp), swell: 0.08 }, hot, blobs: wax.blobs.length, events: { ...wax.events }, time: wax.time }
}

const RADII = Float32Array.from({ length: MELT_RADII }, (_, i) => glassRadius((i / (MELT_RADII - 1)) * GLASS_HEIGHT))

/** The stage's melt for a wax frame, in a color of wax. */
export function waxMelt(f: WaxShapes, color: WaxColor, seconds: number): PixelMelt {
  return {
    at: [0, GLASS_FLOOR, 0], shapes: f.shapes, count: f.count, pool: f.pool,
    container: { height: GLASS_HEIGHT, radii: RADII, inset: WAX_INSET },
    cool: color.cool, hot: color.hot, glow: WAX_GLOW, core: WAX_CORE, time: seconds, part: 4000,
  }
}

/**
 * The lamp's lights: the bulb up through the glass's floor, a little of it higher in the liquid, the hottest big blobs
 * of wax giving the liquid round them their own color, and none of it with the bulb off but what still glows.
 */
export function lampLamps(style: LampStyle, heat: number, on: boolean, f: WaxShapes | undefined, color: WaxColor): PixelLamp[] {
  const b = style.bulb, k = on ? 0.9 + 0.5 * heat : 0
  const lin = (c: Vec3, s: number): Vec3 => [c[0] ** 2.2 * s, c[1] ** 2.2 * s, c[2] ** 2.2 * s]
  const out: PixelLamp[] = [
    { position: [0, GLASS_FLOOR + 0.012, 0], color: lin(b, k * 1.4), range: 0.32 },
    { position: [0, GLASS_FLOOR + GLASS_HEIGHT * 0.45, 0], color: lin(b, k * 0.35), range: 0.4 },
  ]
  if (f) for (let i = 0; i < 2; i++) {
    const o = i * 5, h = f.hot[o + 3], size = f.hot[o + 4]
    if (size <= 0 || h <= 0.05) continue
    out.push({ position: [f.hot[o], f.hot[o + 1] + GLASS_FLOOR, f.hot[o + 2]], color: lin(color.hot, (0.4 + 0.6 * (on ? 1 : 0.5)) * h * Math.min(1.5, size * 14)), range: 0.08 + size * 0.6 })
  }
  return out
}

/** The lamp's wax as the pixel renderer's page runs it: the creeping tuning (`VISCOUS`), already `warm` seconds on, moved by the page's seconds. */
export class LampWax {
  readonly wax: Wax
  constructor(seed: number, knobs: WaxKnobs, warm: number) {
    this.wax = new Wax(VESSEL, 0.12, seed, VISCOUS)
    this.wax.knobs = { ...knobs }
    this.wax.run(warm)
  }
  /** Moves the wax on by `seconds` of the page's time (a long gap is cut short). */
  advance(seconds: number) { this.wax.advance(seconds) }
  /** The wax as shapes at a moment of the page's clock. */
  shapes(clock: number) { return waxShapes(this.wax, clock) }
}

/** Asks the lamp's cut worker (pixelLamp.worker.ts) for a base, a liquid and a spacing. */
export interface LampCutJob { id: number; base: string; liquid: Vec3; spacing: number }
/** A base by id (the first if none is). */
export const lampStyle = (id: string) => LAMP_STYLES.find((s) => s.id === id) ?? LAMP_STYLES[0]
