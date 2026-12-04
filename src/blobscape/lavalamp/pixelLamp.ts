/**
 * The lava lamp on the pixel renderer (pure, tested): the base and cap cut crisp with the glass as a hollow shell of
 * real glass tinted by the liquid (`cutLamp`), and the wax as a melt (`waxShapes`, `waxMelt`): waxFlow.ts's masses,
 * columns and waists handed to the stage as ellipsoids and tubes it marches a pixel at a time, so the wax is round to
 * the pixel, opaque and lit, with nothing cut again as it moves.
 */
import { buildVoxels, lathe, type VoxelPart } from '../../splat-engine/voxel.ts'
import type { CompiledScene } from '../../splat-engine/sceneDoc.ts'
import { MELT_RADII, cutPixelScene, type PixelLamp, type PixelMelt, type PixelScene } from '../../splat-engine/pixel/index.ts'
import { GLASS_FLOOR, GLASS_HEIGHT, GLASS_THICK, LAMP_STYLES, WAX_COLORS, glassRadius, type LampStyle, type WaxColor } from './lamp.ts'
import type { Vessel } from './wax.ts'
import type { WaxKnobs } from './wax.ts'
import { WaxFlow } from './waxFlow.ts'

type Vec3 = [number, number, number]

/** How far in from the glass the wax stops, and how wide its joins between touching blobs are (the surface's cell). */
export const WAX_INSET = 0.004, WAX_CELL = 0.006
/** How much of its own light the hottest wax gives: it glows, lit from within, and feeds the halo. */
export const WAX_GLOW = 0.72
/** How much the warmest masses light the liquid round them. */
const WAX_LIGHT = 1
/** How thick a line of sight through the wax must be to see its hot core, how far that core whitens it, and how much darker its skin is at a slant. */
export const WAX_CORE = 0.07, WAX_SHINE = 0.15, WAX_RIM = 0.25
/** How deep the wax's skin wobbles (a share of a shape's radius): a little, its shapes are smooth. */
export const WAX_WOBBLE = 0.02
/** How hot the pool is drawn (the hottest wax, over the bulb), how much its top swells, and how far in from the glass its top rounds down to meet it. */
const POOL_HEAT_SHOWN = 0.95, POOL_SWELL = 0.012, POOL_EDGE = 0.016
/** How far the glass reaches in from its inside radius, so the shell is two or more cells thick. */
const GLASS_IN = 0.004
/** How much of what is behind the glass shows through it, and how much it mirrors. */
export const GLASS_SEE = 0.82, GLASS_MIRROR = 0.2
/** How much the liquid glows, at the bottom (over the bulb) and the top, as a share at full heat. */
const LIQUID_LOW = 0.12, LIQUID_TOP = 0.025
/** How much darker the liquid is at the top of the glass than at the bottom, where the bulb lights it. */
const LIQUID_DARKER = 0.35

/**
 * The glass's inside radius at a height over its floor, on this page: a plain straight taper, as a real lamp's glass
 * is, from its widest just over the base to the cap, with a short rounded shoulder down into the base. It meets the
 * bases and caps where the blob page's glass does (`glassRadius` at the floor and the top).
 */
export function straightRadius(y: number): number {
  const u = Math.max(0, Math.min(1, y / GLASS_HEIGHT)), foot = glassRadius(0), top = glassRadius(GLASS_HEIGHT)
  const line = WIDEST + (top - WIDEST) * u
  return u >= SHOULDER ? line : line - (WIDEST - foot) * (1 - u / SHOULDER) ** 2
}
/** The straight glass's radius where its line would meet the floor, and the share of its height its shoulder takes. */
const WIDEST = 0.148, SHOULDER = 0.06

/** The inside of this page's glass, for the wax. */
export const STRAIGHT_VESSEL: Vessel = { height: GLASS_HEIGHT, radius: straightRadius }

/** The glass: a hollow shell round the inside of the glass, closed at the bottom, as one lathe (its shoulder in steps, its sides one straight line each). */
export function glassShell(): VoxelPart['shape'] {
  const ys = [...Array.from({ length: 13 }, (_, k) => (k / 12) * SHOULDER * GLASS_HEIGHT), GLASS_HEIGHT]
  const outer = ys.map((y): [number, number] => [straightRadius(y) + GLASS_THICK, y])
  const inner = ys.map((y): [number, number] => [straightRadius(y) - GLASS_IN, y])
  return lathe([0, GLASS_FLOOR, 0], [[0, -GLASS_THICK], [straightRadius(0) + GLASS_THICK, -GLASS_THICK], ...outer, ...inner.reverse(), [0, 0]])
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

/** The glass's colors and glow: the liquid's tint, darker toward the top, glowing low down over the bulb and less up the glass, by the bulb's heat (0 off). */
export function glassPaint(height: Float32Array, liquid: Vec3, bulb: number): { colors: Float32Array; glow: Float32Array } {
  const colors = new Float32Array(height.length * 3), glow = new Float32Array(height.length)
  for (let k = 0; k < height.length; k++) {
    const u = height[k], dark = 1 - LIQUID_DARKER * u
    colors.set([liquid[0] * dark, liquid[1] * dark, liquid[2] * dark], k * 3)
    glow[k] = bulb * (LIQUID_TOP + (LIQUID_LOW - LIQUID_TOP) * Math.exp(-u * 3.2))
  }
  return { colors, glow }
}

/** A wax frame for the stage: its shapes (melt.ts), its pool, and what it is doing. */
export interface WaxShapes {
  shapes: Float32Array
  count: number
  pool: { depth: number; heat: number; swell: number; edge?: number }
  /** Where the hottest big masses are and how hot, for lamps that follow them (x, y, z, heat, size), up to two. */
  hot: Float32Array
  /** How many masses are up in the liquid (not counting a column still joined to the pool). */
  blobs: number
  events: WaxFlow['events']
  time: number
}

/** A temperature as the melt's heat: 0 cold to 1 at the bulb's heat. */
export const heatOf = (temp: number) => Math.max(0, Math.min(1, (temp - 0.3) / 0.6))

/** The wax as shapes for the stage's melt, at a moment of the page's clock (the skin's wobble). */
export function waxShapes(wax: WaxFlow, seconds: number): WaxShapes {
  const { shapes, count } = wax.shapes(seconds)
  const hot = new Float32Array(10)
  const big = wax.masses.filter((b) => b.into === undefined).sort((a, b) => b.vol * heatOf(b.temp) - a.vol * heatOf(a.temp)).slice(0, 2)
  big.forEach((b, i) => hot.set([b.x, b.y, b.z, heatOf(b.temp), Math.cbrt(b.vol)], i * 5))
  return { shapes, count, pool: { depth: wax.poolShown(), heat: POOL_HEAT_SHOWN, swell: POOL_SWELL, edge: POOL_EDGE }, hot, blobs: wax.afloat(), events: { ...wax.events }, time: wax.time }
}

const RADII = Float32Array.from({ length: MELT_RADII }, (_, i) => straightRadius((i / (MELT_RADII - 1)) * GLASS_HEIGHT))

/** The stage's melt for a wax frame, in a color of wax. */
export function waxMelt(f: WaxShapes, color: WaxColor, seconds: number): PixelMelt {
  return {
    at: [0, GLASS_FLOOR, 0], shapes: f.shapes, count: f.count, pool: f.pool,
    container: { height: GLASS_HEIGHT, radii: RADII, inset: WAX_INSET },
    cool: color.cool, hot: color.hot, glow: WAX_GLOW, core: WAX_CORE, shine: WAX_SHINE, rim: WAX_RIM, wobble: WAX_WOBBLE, time: seconds, part: 4000,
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
    // the liquid carries the bulb's light up the glass, so wax high up is lit nearly as well as wax low down
    { position: [0, GLASS_FLOOR + GLASS_HEIGHT * 0.45, 0], color: lin(b, k * 0.8), range: 0.55 },
    { position: [0, GLASS_FLOOR + GLASS_HEIGHT * 0.82, 0], color: lin(b, k * 0.45), range: 0.4 },
  ]
  if (f) for (let i = 0; i < 2; i++) {
    const o = i * 5, h = f.hot[o + 3], size = f.hot[o + 4]
    if (size <= 0 || h <= 0.05) continue
    out.push({ position: [f.hot[o], f.hot[o + 1] + GLASS_FLOOR, f.hot[o + 2]], color: lin(color.hot, WAX_LIGHT * (0.4 + 0.6 * (on ? 1 : 0.5)) * h * Math.min(1.5, size * 14)), range: 0.08 + size * 0.6 })
  }
  return out
}

/** The lamp's wax as the pixel renderer's page runs it (waxFlow.ts), already `warm` seconds on, moved by the page's seconds. */
export class LampWax {
  readonly wax: WaxFlow
  constructor(seed: number, knobs: WaxKnobs, warm: number) {
    this.wax = new WaxFlow(STRAIGHT_VESSEL, seed)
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
/**
 * The colors the pixel renderer's lamp offers: green wax in clear blue first (the classic lamp's, and the reference's),
 * then the blob page's.
 */
export const LAMP_COLORS: WaxColor[] = [
  { id: 'classic', label: 'Green in blue', cool: [0.03, 0.72, 0.14], hot: [0.24, 1, 0.26], liquid: [0.14, 0.5, 0.98] },
  ...WAX_COLORS,
]

/** A base by id (the first if none is). */
export const lampStyle = (id: string) => LAMP_STYLES.find((s) => s.id === id) ?? LAMP_STYLES[0]
