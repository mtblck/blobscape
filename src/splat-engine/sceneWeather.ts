import type { Orbit } from '../splat-core/orbit.ts'
import type { Rgb } from '../splat-core/pixel.ts'
import type { Actor } from './engine.ts'
import { joinPalettes } from './project.ts'
import { compileScene, type CompiledScene } from './sceneDoc.ts'
import type { SceneWater } from './sceneWater.ts'
import { CLOUD_COLORS, CLOUD_REACH, FLASH_SKY, WEATHERS, WIND_WAY, aboveView, cloudBase, lightningAt, lightningWhere, windAt, WEATHER_COLORS, isClear, showWeather, skyUnder, weatherBones, weatherDocs, type SkyState, type WeatherBones } from './skyRecipes.ts'
import { buildVoxels } from './voxel.ts'
import { CLOUD_CELLS, CLOUD_LEVEL, cloudDriftIn, cloudSpeed, cloudsAt, planClouds, type CloudPlan } from './cloudField.ts'
import { followSnow, makeSnowCover, pileSnow, warmthOf, type Lying, type SnowCover } from './snowCover.ts'
import type { Bone, Skeleton } from './rig.ts'
import { ownClouds, type HeavensDoc } from './heavens.ts'
import { under } from './timeOfDay.ts'

/**
 * Weather laid over a scene (skyRecipes.ts has the recipes): the rain, snow and clouds as actors of their own beside
 * the scene's, shown by the numbers of a sky that may be on its way from one weather to another. The scene itself is
 * never cut again for the weather.
 */

/** What the weather needs to know of the scene it is laid over. */
export interface WeatherScene {
  /** Seconds before the scene repeats: the weather's loop too. */
  loop: number
  /** The view the scene starts from: the clouds are laid out over it, and rain and snow fall over what it shows. */
  view: Orbit & { swing?: number }
  /** The scene's own sky (`SceneDoc.heavens`): its clouds' colors, and how many are out whatever the weather. */
  heavens?: HeavensDoc
  /** Where something falling comes to rest (`CompiledScene.ground`). Left out, nothing lands and no snow lies. */
  ground?: (x: number, z: number, top: number, bottom: number) => number
  /**
   * Where snow lies, on moving things too, with the bone that carries it (`CompiledScene.lying`), and the scene's
   * bones it numbers: snow lying then rides what it lies on (`SceneWeather.follow`). Left out, it lies on `ground` only.
   */
  lying?: (x: number, z: number, top: number, bottom: number) => Lying
  /** The scene's bones, which `lying`'s bone numbers index. */
  bones?: readonly Bone[]
  /** The scene's water, which rain rings and wind roughens. */
  water?: SceneWater
  /** The way to the scene's sun, which shades snow lying on faces turned from it. */
  sun?: readonly [number, number, number]
  /**
   * For a room with a window (`SceneDoc.outdoors`): the square outside it, open to the sky up to `top`. Rain and snow
   * fall over it alone, from that height, and snow lies only there, so nothing falls or lies in the room.
   */
  outdoors?: { at: readonly [number, number]; half: number; top: number }
  /** The scene's lights as it starts: snow melts round a warm one. */
  lights?: readonly { position: readonly number[]; color: readonly number[]; range: number }[]
}

/**
 * The grids the weather is cut on, whatever the scene's detail, so a drop and a flake are the same on every scene:
 * fine for what falls (a drop is fattened to its grid, and should stay a thin streak), coarse for the clouds.
 */
const FALL_SPACING = 0.01, CLOUD_SPACING = 0.034
/**
 * The clouds are laid out by the view, so they are cut coarser for a far view: at one spacing a far view's clouds took
 * over 200,000 blobs, enough to bring a phone down. From `CLOUD_VIEW` out, they are about the same count however far.
 */
const CLOUD_VIEW = 3.7

/** Where each recipe's rain ends in the swarm, so the pond's rings for the rain of a recipe are worked out whole. */
const RAIN_BANDS = [...new Set([...WEATHERS.map((w) => w.rain ?? 0).filter((r) => r > 0), 1])].sort((a, b) => a - b)

/** The snow lying is laid at least this far apart, and about this many blobs across the stretch it lies on. */
const COVER_SPACING = 0.012, COVER_ACROSS = 75
/** The least change in the depth of snow lying that is sent up again: it builds slowly, so a few times a second is enough. */
const PILE_STEP = 0.004

interface Layer { c: CompiledScene; actor: Actor; bones: WeatherBones }

/** The rain, snow and clouds for one scene: made once (it finds where every drop lands), then posed by time and sky. */
/** A sky's simulated clouds at a moment (cloudField.ts), for a host that draws them itself. */
export interface CloudSky {
  /** How much cloud stands over each cell of the grid and how tall it heaps there, two bytes a cell, `size` cells a side. */
  cells: Uint8Array
  /** How many cells the grid is along a side. */
  size: number
  /** Cloud stands where a cell is over this (0 to 1), and heaps higher the further over. */
  level: number
  /** The middle of the grid on the ground (x, z). */
  at: [number, number]
  /** Half the grid's side, in the scene's units. */
  half: number
  /** The height of the clouds' flat undersides. */
  base: number
  /** How tall the tallest heap stands over that. */
  thick: number
  /** Their color underneath as the sky of the moment leaves it, sRGB 0 to 1. */
  under: [number, number, number]
  /** Their color on top, the same way. */
  top: [number, number, number]
  /** The share of the loop gone by, 0 to 1. */
  share: number
  /** Lightning inside the clouds just now: where on the ground it is over (x, z) and how bright, 0 to 1. Left out with no storm. */
  flash?: { at: [number, number]; much: number }
  /** Where a loop must join: how far they drift in a whole loop, in grid sides along x and z. Left out as the scene plays. */
  drift?: [number, number]
}

/** How tall the clouds heap for a view. */
const CLOUD_THICK = 0.2

/**
 * A scene's weather, made once a scene: the clouds, rain, snow and snow lying as actors of their own laid over it, shown
 * by how much of each the sky of the moment has, and the same as moments for a renderer that draws them itself
 * (`clouds`, `falling`).
 */
export class SceneWeather {
  /** The clouds, the rain, the snow, then the snow lying: drawn in the scene's world as `extras`. */
  readonly actors: Actor[]
  private readonly square: { at: readonly [number, number]; half: number }
  /** Resolves once the water's rain and wind are worked out (at once for a scene with no water). */
  readonly ready: Promise<void>
  /** The snow lying on the scene, which builds up while snow falls (`pile`). */
  readonly cover: SnowCover
  private readonly layers: { clouds: Layer; rain: Layer; snow: Layer }

  /** The share of the clouds the scene's own sky has out, whatever the weather. */
  private readonly own: number
  /** The clouds' own colors, and the gray and dark they were last shaded for (`shade`). */
  private readonly cloudColors: Float32Array
  private shaded = [-1, -1]
  /** The height rain and snow come in at. */
  private readonly top: number
  private readonly sim: { loop: number; view: Orbit; colors: readonly string[]; plan?: CloudPlan; cells?: Uint8Array; drifted: number; wall?: number }

  /** Whether the clouds are drawn over the scene; without them rain and snow come in from over the top of the picture. */
  readonly overhead: boolean

  constructor(d: WeatherScene, { overhead = true }: { overhead?: boolean } = {}) {
    const clouds = d.heavens?.clouds
    this.own = ownClouds(d)
    const out = d.outdoors
    // clouds laid over a room would float inside it: seen from a room, only the sky through the window grays
    this.overhead = overhead && !out
    this.sim = { drifted: 0, loop: d.loop, view: d.view, colors: clouds?.colors ? [clouds.colors[2], clouds.colors[0]] : [CLOUD_COLORS[0], CLOUD_COLORS[2]] }
    const view0 = d.view, top = out ? out.top : overhead ? cloudBase(view0) : aboveView(view0)
    // a scene that asks for clouds of its own colors has every cloud in them, so the few it has and a storm's many match
    this.top = top
    const docs = weatherDocs(view0, d.loop, { colors: clouds?.colors, glow: clouds?.glow }, top, out)
    const ground = d.ground ?? ((_x: number, _z: number, _top: number, bottom: number) => bottom)
    // a scene with water of its own: rain that comes down on it rings it, as the scene's own rain does
    const pond = d.water
    const layer = (doc: typeof docs.rain, spacing: number): Layer => {
      const c = compileScene(doc, { puffs: false, ground, water: pond?.plan.level })
      const actor = buildVoxels(c.spec(spacing)) as Actor
      // drawn as blocks, rain, snow and clouds are cubes too or stay blobs among them, as the look asks
      actor.weather = true
      return { c, actor, bones: weatherBones(c.bones.map((b) => b.name)) }
    }
    this.layers = { clouds: layer(docs.clouds, CLOUD_SPACING * Math.max(1, view0.distance / CLOUD_VIEW)), rain: layer(docs.rain, FALL_SPACING), snow: layer(docs.snow, FALL_SPACING) }
    const cb = this.layers.clouds.actor.blobs
    this.cloudColors = cb.color.slice(0, cb.count * 3)
    // the wind that comes with the weather roughens the water too, along the way the rain leans
    // (worked out a slice at a time, so the page carries on meanwhile)
    this.ready = pond ? pond.prepare(this.layers.rain.c.landed, RAIN_BANDS, WIND_WAY) : Promise.resolve()
    // snow lies wherever it lands, over the same stretch it falls on
    const view = d.view, [tx, ty, tz] = out ? [out.at[0], view.target[1], out.at[1]] : view.target, radius = out ? out.half : Math.max(0.8, view.distance * 0.45)
    // the square rain and snow fall over (`falling`): blown out of it, they come in at its other side
    this.square = { at: [tx, tz], half: radius }
    // on what moves too, riding the bone it lies on, where the scene says which that is
    const carried = d.lying && d.bones ? d.lying : undefined
    const molten = !!pond && !!(pond.plan.lava || pond.plan.potion)
    this.cover = makeSnowCover(carried ?? ground, {
      bones: carried && d.bones,
      x: tx, z: tz, radius, top, bottom: ty - view.distance, spacing: Math.max(COVER_SPACING, radius / COVER_ACROSS), sun: d.sun,
      // snow that falls on lava or a potion is gone; on water it lies once the water has frozen under it (`ice.ts`)
      dry: pond && molten ? (x, y, z) => y <= pond.plan.level + 1e-3 && pond.water.wetAt(x, z) : undefined,
      water: pond && !molten ? (x, y, z) => { const k = y <= pond.plan.level + 1e-3 ? pond.water.index(x, z) : -1; return k >= 0 && pond.water.wet[k] ? k : -1 } : undefined,
      // a fire melts the snow round it as it lands
      warm: warmthOf(d.lights ?? []),
    })
    // (a scene that gives no ground to land on has none)
    this.actors = [this.layers.clouds.actor, this.layers.rain.actor, this.layers.snow.actor, ...(this.cover.blobs.count ? [this.cover as Actor] : [])]
  }

  /**
   * Hands the snow lying the scene's pose, so it stays on what it lies on: call it once the scene's skeleton `sk` is
   * posed and updated for the frame (after the wind, the water's rocking and pokes).
   */
  follow(sk: Skeleton) {
    if (this.cover.blobs.count) followSnow(this.cover, sk)
  }

  /**
   * Sets how deep the snow lying is, 0 to 1, with the scene's ice where its water has any (`SceneWater.iceNow`): snow
   * lies on water only where it has frozen. Returns whether it changed by enough to send up again (`Stage.reshape(cover)`).
   */
  pile(depth: number, ice?: { ice: ArrayLike<number>; version: number } | null): boolean {
    // a scene with nothing still to lie on (the sky islands all drift) has no cover on the stage to send up: handing
    // the stage one froze the isles a moment after they loaded (Matt, 2026-11-22)
    if (!this.cover.blobs.count) return false
    const was = this.cover.depth
    const refrozen = !!this.cover.over && (ice ? ice.version : -1) !== this.cover.iced
    if (!refrozen && Math.abs(depth - (Number.isNaN(was) ? -1 : was)) < PILE_STEP && depth !== 0 && depth !== 1) return false
    return pileSnow(this.cover, depth, ice)
  }

  /**
   * Turns the clouds as gray and dark as the sky they are in (`skyUnder`'s gray), so a heavy cover reads as cloud, not
   * as a sky of a scene's own dusk-blue clouds. Returns whether they changed by enough to send up again
   * (`Stage.reshape(actors[0])`).
   */
  shade(s: SkyState): boolean {
    if (Math.abs(s.gray - this.shaded[0]) < 0.01 && Math.abs(s.dark - this.shaded[1]) < 0.01) return false
    this.shaded = [s.gray, s.dark]
    const to = this.layers.clouds.actor.blobs.color, from = this.cloudColors
    for (let k = 0; k < from.length; k += 3) {
      const g = skyUnder([from[k] * 255, from[k + 1] * 255, from[k + 2] * 255], { ...s, lightning: 0 })
      for (let c = 0; c < 3; c++) to[k + c] = g[c] / 255
    }
    return true
  }

  /**
   * The clouds (cloudField.ts) as they stand at `t` seconds under a sky, for a host that draws them itself in place of
   * the cloud actor: nothing where the sky has no cloud or none is drawn overhead. Only the weather's or the cover's
   * clouds: with no weather picked there are none, whatever clouds the scene was written with (Matt, 2026-12-02).
   * `clock` is the wall clock in seconds and whether the loop must join, by which they drift, and whether less motion is
   * asked for (no lightning then).
   */
  clouds(t: number, s: SkyState, clock?: { wall: number; joined?: boolean; calm?: boolean }): CloudSky | undefined {
    const cover = this.overhead ? s.clouds : 0
    const m = this.sim, v = m.view, share = (((t / m.loop) % 1) + 1) % 1
    // they drift with the wind: by the wall clock as the scene plays, so they go on at any speed and never jump; where
    // a loop must join (an export, a frame drawn on demand) by the scene's own time, a whole number of grids a loop
    if (clock && !clock.joined) {
      if (m.wall !== undefined) m.drifted = (m.drifted + cloudSpeed(s.wind) * Math.min(0.25, Math.max(0, clock.wall - m.wall))) % 1
      m.wall = clock.wall
    }
    if (cover <= 0.004) return undefined
    const far = clock?.joined ? cloudDriftIn(share, m.loop, s.wind) : m.drifted
    m.plan ??= planClouds()
    m.cells = cloudsAt(m.plan, cover, share, m.cells, undefined, [WIND_WAY[0] * far, WIND_WAY[1] * far])
    const shade = (hex: string): [number, number, number] => {
      const g = skyUnder([parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)], { ...s, lightning: 0 })
      return [g[0] / 255, g[1] / 255, g[2] / 255]
    }
    const half = Math.max(0.8, v.distance * 0.45) * CLOUD_REACH
    // a storm's lightning glows inside the clouds, each bolt at a spot of its own (none where less motion is asked for)
    const much = s.lightning > 0 && !clock?.calm ? lightningAt(t, m.loop) * s.lightning : 0, spot = lightningWhere(t, m.loop)
    return {
      cells: m.cells, size: CLOUD_CELLS, level: CLOUD_LEVEL, at: [v.target[0], v.target[2]], half,
      base: cloudBase(v), thick: v.distance * CLOUD_THICK, top: shade(m.colors[0]), under: shade(m.colors[1]), share,
      flash: much > 0 ? { at: [v.target[0] + (spot[0] - 0.5) * 2 * half, v.target[2] + (spot[1] - 0.5) * 2 * half], much } : undefined,
      drift: clock?.joined ? [WIND_WAY[0] * cloudDriftIn(1, m.loop, s.wind), WIND_WAY[1] * cloudDriftIn(1, m.loop, s.wind)] : undefined,
    }
  }

  /**
   * What falls at `t` seconds under a sky, for a host that simulates it itself (fallSim.ts) in place of the rain and
   * snow actors: how much rain and snow (0 to 1), the wind of the moment (how far sideways it carries rain a unit of its
   * fall, along x and z), the square it falls over and the height it comes in at. Where `clock.joined` (a loop must
   * join), also the loop, the moment of it and the wind at any moment of it.
   */
  falling(t: number, s: SkyState, clock?: { joined?: boolean }): { rain: number; snow: number; wind: [number, number]; at: [number, number]; half: number; top: number; loop?: { length: number; t: number; wind: (t: number) => [number, number] } } {
    const loop = this.sim.loop
    return {
      rain: s.rain, snow: s.snow, wind: windAt(s, t, loop), at: [this.square.at[0], this.square.at[1]], half: this.square.half, top: this.top,
      loop: clock?.joined ? { length: loop, t: ((t % loop) + loop) % loop, wind: (u: number) => windAt(s, u, loop) } : undefined,
    }
  }

  /** Poses both for `t` seconds under a sky. */
  pose(t: number, s: SkyState) {
    for (const [l, falls, clouds] of [[this.layers.clouds, 0, this.overhead ? Math.max(s.clouds, this.own) : 0], [this.layers.rain, s.rain, 0], [this.layers.snow, s.snow, 0]] as const) {
      const sk = l.actor.skeleton
      l.c.pose(sk, t)
      // what falls is blown by the wind of the moment, still landing where it was planned to
      if (falls) l.c.blow(sk, t, windAt(s, t, l.c.loop), this.square)
      showWeather(sk.size, l.bones, falls, clouds)
      sk.update()
    }
  }
}

const hex = (c: readonly number[]) => '#' + c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')

/**
 * A palette for a scene under a sky: its colors as that light leaves them and the sky's own first, then the weather's
 * (cloud, rain, snow) and its own as they were, joined down to what a palette holds. Pixel art snaps to it.
 */
export function paletteUnder(colors: readonly Rgb[], sky: readonly (readonly number[] | number | undefined)[], s: SkyState): Rgb[] {
  if (isClear(s)) return [...colors]
  const lit = s.light.map((v) => Math.min(1, v))
  const skies = [skyUnder(sky[0] as readonly number[], s), skyUnder(sky[1] as readonly number[], s)]
  // halfway between, so the haze has a step to fade through
  const between = [0, 1, 2].map((k) => (skies[0][k] + skies[1][k]) / 2)
  const first = [...skies.map(hex), hex(between), ...colors.map((c) => hex(under(c, lit)))]
  const falls = WEATHER_COLORS.map((h) => hex(under([parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)], lit)))
  return joinPalettes([first, [...falls, ...(s.lightning ? [hex(FLASH_SKY)] : [])], colors.map(hex)])
}
