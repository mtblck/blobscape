import { RETURN_REST, clocksAfter } from './pace.ts'
import { AURORA_BANDS, AURORA_POINTS } from '../aurora.ts'
import { FALL_ROOM, Fall, FallLoop } from '../fallSim.ts'
import { Skeleton } from '../rig.ts'
import { basisOf, panned, perspectiveOf, projectView, sightOf, snapped, turnStep, unprojectView, type Basis, type IsoView, type Vec3 } from './camera.ts'
import type { Rgb } from '../../splat-core/pixel.ts'
import { gradeLut } from './grade.ts'
import { LOOSE_ROW, SurfelView, type PixelCutoutLook, type EngravingLook, type StrokeLook, type PixelGlassLook, type PixelLamp, type Lighting, type LineLook, type WaterBody, type WaterDrop, type PixelWaterLook } from './renderer.ts'
import type { PixelMelt } from './melt.ts'
import type { ScreenLook } from './screens.ts'
import { KIND, MAX_IDS, MAX_STAND_INS, SURFEL_FLOATS, looseBones, looseSlots, looseSurfels, packBones, packColor, type LooseActor, type WaterInfo } from './surfels.ts'
import type { PixelScene } from './cut.ts'
import { blockTable } from './blocks.ts'
import { SKIN_FLOATS, morphTargetWeights, skinnedSurfel } from './creature.ts'
import type { PixelStyle } from './styles.ts'

/**
 * The pixel renderer's front door: a canvas, a cut scene and whatever plays it, a view, a light and a look. Everything
 * a page does goes through this class; the passes, the surfel table and the shaders behind it are the engine's own.
 *
 *   const stage = new PixelStage(canvas)
 *   stage.setScene(cutPixelScene(source, { spacing }), player)
 *   stage.setLight({ sunTurn: 40, sunHeight: 50 })
 *   stage.play()
 */

/** What plays a cut scene on the page: its pose from the time alone, its lamps, its sky and where its view starts. */
export interface PixelPlayer {
  /** The loop's length in seconds. */
  loop: number
  /** Poses the scene's bones for a time in the loop. */
  pose(sk: Skeleton, t: number): void
  /** Takes away what would hide the scene from where the eye stands (a room's near walls). The light still sees them. */
  cutAway?(sk: Skeleton, eye: Vec3): void
  /** The scene's lamps at a time: where (the scene's units), color times strength (linear, not sRGB), and reach (the scene's units). */
  lights?(t: number): PixelLamp[]
  /** The backdrop, top and bottom, sRGB 0 to 1. */
  sky: [Vec3, Vec3]
  /** A creature's morph weights at a time, one a morph in the order its cut lists them (`cutPixelCreature`); left out, none. */
  morphs?(t: number): ArrayLike<number>
  /** Whether what rides a bone casts the lamps' shadows now, asked each frame for each stand-in's bone (a crate that has been broken casts none); left out, all do. */
  casts?(bone: number): boolean
  /**
   * Where the view starts: what it looks at (the scene's units), from which way (azimuth and elevation in degrees),
   * how far off the eye stands and how much of the world the picture's height shows (both in the scene's units).
   */
  view: { target: Vec3; azimuth: number; elevation: number; distance: number; height: number }
  /**
   * A point the view follows, for a player that moves through its scene (a walk): asked each frame right after `pose`,
   * it becomes the view's target, moved onto whole art pixels so the picture never slides by part of one, and the sun's
   * shadow map is laid about it in place of the world's origin (keep the cut's `sunReach` to what is near it). Left out,
   * the view stays where it is put.
   */
  target?(t: number): Vec3
  /**
   * The view itself for a player that steers it (a chase view behind a walker): asked each frame right after `pose` (and
   * `target`), and whatever it gives is laid on the view: where it looks, from which way, and with perspective its field
   * of view and how far back the eye stands. A `target` here is followed as `target`'s is. Left out, the view stays where
   * it is put.
   */
  camera?(t: number): Partial<PixelView> | undefined
}

/** The light a stage works out for each art pixel. Every field has a default; `setLight` takes any of them. */
export interface PixelLight {
  /** The sun's way round the upright, in degrees. */
  sunTurn: number
  /** The sun's height over the level, in degrees (0 on the horizon, 90 overhead). */
  sunHeight: number
  /** The sun's strength: 1 as a description's own light. */
  sunPower: number
  /** The share of the light that comes from all round, 0 to 1; the sun has the rest. */
  skyLight: number
  /** How hard the sun's shadows are, 0 to 1. */
  shadows: number
  /** How many texels the sun's shadow map is across, 256 to 2048 (2048 left out): fewer costs a slow graphics card less and gives coarser shadows. */
  shadowSize?: number
  /** The sun's shadow map is drawn afresh once in this many frames (1 left out): 2 halves its cost, and a moving thing's shadow is then a frame behind it. */
  shadowEvery?: number
  /** How strong the scene's own lamps are: 0 for none. */
  lamps: number
  /** How much of a lamp's light what stands in its way takes, 0 to 1. */
  lampShadow: number
  /** How dark corners and creases go, 0 to 1. */
  corners: number
  /** Steps the light's strength is moved onto (2 and up); 0 for smooth light. */
  steps: number
  /** How much of a step the ordered pattern mixes between two steps of light, 0 (hard steps) to 1. */
  stepDither: number
  /** How far shade leans cool and full light warm, 0 to 1. */
  shift: number
  /** How far a part with a ramp of its own leans to its shade and light colors instead, 0 to 1. */
  ramps: number
  /** How strongly the sun's beams show in the air behind the scene's windows. */
  beams: number
  /** Ground mist: how thick, 0 for none. */
  mist: number
  /** The height of the ground mist's top, in the scene's units. */
  mistTop: number
}

/** What falls over the scene. */
export interface PixelWeather {
  /** Rain falls as streaks, snow as flakes. */
  kind: 'rain' | 'snow'
  /** How much falls, 0 to 1. */
  amount: number
  /** How far the wind carries it sideways, as a share of its fall. */
  wind: number
}

/**
 * How the picture is finished. Every field has a default; `setLook` takes any of them. Units: `size` is in CSS pixels;
 * the lengths inside `lines`, `water`, `glass`, `cutout`, `engraving` and `strokes` are in art pixels (an art pixel
 * is `size` CSS pixels); a `screen` look's sizes are in CSS pixels; colors are sRGB 0 to 1. (The main entry's
 * `PixelLook` is the blob stage's pixel pass, another thing.)
 */
export interface PixelStageLook {
  /** An art pixel's size in CSS pixels (rounded to whole device pixels). */
  size: number
  /** Paint worked out a pixel at a time where a part's paint allows it (true), or every surfel in the one color it was cut with. */
  paint: boolean
  /** Flat paint: each pattern drawn as its commonest color alone, as a cel painter fills a shape. */
  flat: boolean
  /** Steps each color channel is rounded to (2 to 256). */
  levels: number
  /** How much of a step the ordered pattern moves a color, 0 to 1. */
  dither: number
  /** How far a surfel's disc reaches, in its standard deviations. */
  reach: number
  /**
   * How far each disc is pushed back toward its edge, as a share of its reach at its edge, so that where two overlap on a
   * rounded surface the one whose middle is nearer shows (0 leaves each at its own plane, where the further one shows).
   */
  settle: number
  /**
   * In a view with perspective, what stands near the eye thins out, a disc at a time: whole from the second share of
   * the eye's distance to what it looks at, gone by the first (`[0.2, 0.5]`), so a thing between the eye and what it
   * follows does not hide it. Square faces (a floor, walls) stay whole. Left out, nothing thins.
   */
  thin?: [number, number]
  /** The lines drawn on the picture: outlines, creases, where parts meet, and shadows' edges (renderer.ts `LineLook`). */
  lines: LineLook
  /** How strong the halo round what glows is: 0 for none, 1 as it comes. */
  halo: number
  /** How the scene's water is drawn. */
  water: PixelWaterLook
  /** How the scene's glass is drawn. */
  glass: PixelGlassLook
  /** What falls, or nothing. */
  weather: PixelWeather | undefined
  /** Shadows between layers, as cut paper casts, and paper grain; or neither. */
  cutout: PixelCutoutLook | undefined
  /** The picture as ink on paper in marks attached to the surfaces; or the picture as it is lit. */
  engraving: EngravingLook | undefined
  /** Paint laid in brush strokes along each surface; or paint a pixel at a time. */
  strokes: StrokeLook | undefined
  /** Stop motion: the scene is held on this many frames a second; 0 for every frame. */
  hold: number
  /** Blocks: the scene as cubes on a grid, `size` cells of its cut across each (blocks.ts); or its surfaces as they are. A scene of more than 256 bones is never cubes. */
  blocks: { size: number } | undefined
  /** A style that is a pass over the finished picture at the screen's own size (dots, letters, tiles, a picture tube); or the art as it is. */
  screen: ScreenLook | undefined
}

/** A stage's view: what it looks at, the way it looks from in degrees, and how far it is zoomed in (1 as the scene starts). */
export interface PixelView {
  /** The point the view looks at, in the scene's units. */
  target: Vec3
  /** The way round the upright it looks from, in degrees. */
  azimuth: number
  /** How far above the level it looks down from, in degrees. */
  elevation: number
  /** How far it is zoomed in: 1 as the scene starts, 2 for twice as close. */
  zoom: number
  /**
   * Degrees the picture is tipped about the way the view looks, so what it shows leans clockwise: a thing picked up and
   * tilted in the hand. Left out or 0, upright. While tipped, the grid of art pixels is tipped with it, so fine detail
   * shimmers until the view is upright again.
   */
  roll?: number
  /**
   * Perspective: the field of view up the picture, in degrees; left out or 0, the view is flat (every line of sight runs
   * the same way, and the picture is snapped to whole art pixels so still things never shimmer). With perspective nothing
   * is snapped (it cannot hold still under an eye that moves), so fine detail shimmers as the view moves; a pattern laid
   * by pixel (the dither) is laid on the picture, not on the world. Discs keep their reach in their own standard
   * deviations and are never drawn under a pixel wide, as in a flat view; a disc very near the eye is not drawn.
   */
  fov?: number
  /**
   * With perspective, how far the eye stands back from `target`, in the scene's units (`zoom` narrows the field of view
   * and leaves the eye where it is: twice the zoom, half the picture's height at the target). Left out, as far as makes
   * the picture's height at the target the player's own `view.height` at zoom 1. A flat view does not use it.
   */
  distance?: number
}

/** What a stage says about the scene on show and the picture it last drew. */
export interface PixelInfo {
  /** Surfels on show. */
  surfels: number
  /** How many of the surfels on show are glass. */
  glass: number
  /** Loose things drawn over the scene just now (flames, clouds, flakes, snow lying), as surfels. */
  loose: number
  /** How many paints are worked out a pixel at a time. */
  paints: number
  /** Whether the scene has water. */
  water: boolean
  /** Whether this device can run the water's waves (it needs to draw into float textures); without, the water is flat. */
  waves: boolean
  /** Whether the scene has windows for the sun's beams. */
  windows: boolean
  /** The art's size in art pixels, across and up. */
  art: [number, number]
  /** The world units one art pixel covers. */
  unit: number
  /** The part of an art pixel the finished picture is slid by, across and up (none with perspective). */
  shift: [number, number]
  /** With perspective, how far the eye stood from the view's target when last drawn, in the scene's units; 0 for a flat view. */
  distance: number
  /** Frames drawn a second while playing. */
  fps: number
}

/** The light a stage starts with. */
export const DEFAULT_PIXEL_LIGHT: PixelLight = { sunTurn: 320, sunHeight: 50, sunPower: 1, skyLight: 0.4, shadows: 1, lamps: 0.6, lampShadow: 1, corners: 0.6, steps: 0, stepDither: 0.5, shift: 0.5, ramps: 1, beams: 1, mist: 0, mistTop: 0.25 }
/** The finish a stage starts with. */
export const DEFAULT_PIXEL_LOOK: PixelStageLook = {
  size: 2, paint: true, flat: false, levels: 32, dither: 0.5, reach: 2.1, settle: 0.3, lines: { outline: 0, creases: 0, parts: 0, shadows: 0 }, halo: 0.8,
  water: { refract: 0.5, murk: 4, mirror: 2, foam: 0.012, caustics: 1.5 },
  glass: { bend: 2, tint: 1, shine: 1, rim: 0.6, shade: 1 },
  weather: undefined,
  cutout: undefined,
  engraving: undefined,
  strokes: undefined,
  hold: 0,
  blocks: undefined,
  screen: undefined,
}

/**
 * A lying thing's blobs by the bone that carries them (first and last blob too, for the rows to send), with room for
 * each bone's matrix as it stood when its blobs were last written.
 */
function lyingOn(a: LooseActor) {
  const bones = looseBones(a), lists = new Map<number, number[]>()
  bones.forEach((b, i) => { const l = lists.get(b); if (l) l.push(i); else lists.set(b, [i]) })
  const groups = [...lists].map(([bone, l]) => ({ bone, blobs: Uint32Array.from(l), from: l[0], to: l[l.length - 1] }))
  return { count: a.blobs.count, groups, at: new Float32Array(a.skeleton.matrix.length), shown: 0 }
}

/** What lies on the scene is read afresh once in this many frames while nothing changed it (it only rides the bones it lies on). */
const LIES_EVERY = 4
/**
 * With perspective the sun's shadow map is laid about a point this share of its reach ahead of the view's target along
 * the ground: a view with perspective sees further off in front than behind.
 */
const SUN_AHEAD = 0.45
/** How many times its own color a glowing thing is drawn. */
const GLOW = 1.6
/** Raindrops a second that ring the water when the most rain falls, and the most streaks and flakes in the air. */
const RINGS = 30, STREAKS = 700, FLAKES = 900

/** Where the balls that ride the scene's bones cut the water's surface just now, and how far each stands over it. */
function pressing(w: WaterInfo, sk: Skeleton): WaterBody[] {
  const out: WaterBody[] = [], m = sk.matrix
  for (const b of w.bodies) {
    const o = b.bone * 16, [x, y, z] = b.at
    const cx = m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12], cy = m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13], cz = m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14]
    const off = Math.abs(w.level - cy)
    if (off < b.r) out.push({ x: cx, z: cz, r: Math.sqrt(b.r * b.r - off * off), over: 0.5 * (b.r - off) })
  }
  return out
}

/** A raindrop somewhere on the water, or none if the place tried is dry. */
function rainDrop(w: WaterInfo, rnd: () => number): WaterDrop | undefined {
  const x = Math.floor(rnd() * w.nx), z = Math.floor(rnd() * w.nz)
  return w.wet[z * w.nx + x] ? { x: w.x0 + (x + 0.5) * w.cell, z: w.z0 + (z + 0.5) * w.cell, r: w.splash.r, depth: w.splash.depth } : undefined
}

/** The aurora behind a scene at a moment (`PixelStage.setAurora`). */
export interface PixelAurora {
  /** Each curtain's foot and brightness, a point round the sky (aurora.ts `auroraAt`). */
  rows: Float32Array
  /** How much of it is out, 0 to 1: none by day or under cloud. */
  out: number
  /** The share of its loop gone by, 0 to 1, by which its rays drift. */
  share: number
  /** Its colors at the foot, up the curtain and at the top, sRGB 0 to 1; left out, pale green, green and violet. */
  colors?: [Vec3, Vec3, Vec3]
}

/** The clouds over a scene at a moment (`PixelStage.setClouds`): the engine's `CloudSky`. */
export interface PixelClouds {
  /** How much cloud stands over each cell of a square grid and how tall it heaps there, two bytes a cell. */
  cells: Uint8Array
  /** The grid's cells a side. */
  size: number
  /** Cloud stands where a cell is over this (0 to 1). */
  level: number
  /** The grid's middle on the ground (x, z), in the scene's units. */
  at: [number, number]
  /** Half the grid's side, in the scene's units. */
  half: number
  /** The height of the clouds' undersides, in the scene's units. */
  base: number
  /** How tall the tallest heap is, in the scene's units. */
  thick: number
  /** Their color underneath, sRGB 0 to 1. */
  under: Vec3
  /** Their color on top, sRGB 0 to 1. */
  top: Vec3
  /** The share of the loop gone by, 0 to 1. */
  share: number
  /** Lightning inside the clouds just now: where on the ground it is over (x, z, the scene's units) and how bright, 0 to 1. */
  flash?: { at: [number, number]; much: number }
  /**
   * Where a loop must join: how far the clouds drift in a loop, in grid sides along x and z, so what falls can be told
   * where they stand at other moments of it (`PixelFalling.loop`). Left out, they are taken to stand where they are.
   */
  drift?: [number, number]
}

/** What falls over a scene at a moment (`PixelStage.setFalling`). */
export interface PixelFalling {
  /** How much rain falls, 0 to 1. */
  rain: number
  /** How much snow falls, 0 to 1. */
  snow: number
  /** The wind: how far sideways it carries rain a unit of its fall, along x and z. */
  wind: [number, number]
  /** The middle of the square it falls over (x, z), in the scene's units. */
  at: [number, number]
  /** Half the square's side, in the scene's units. */
  half: number
  /** The height it comes in at, in the scene's units. */
  top: number
  /**
   * Where a loop must join (an export, a frame drawn on demand): the loop's length in seconds, the moment of it, and the
   * wind at any moment of it. What falls is then run once through the loop and laid over itself where it ends
   * (fallSim.ts `FallLoop`), so it joins, in place of being stepped by the clock. Left out, it is stepped.
   */
  loop?: { length: number; t: number; wind: (t: number) => [number, number] }
}

const AURORA_SHADES: [Vec3, Vec3, Vec3] = [[0.63, 0.97, 0.82], [0.2, 0.82, 0.6], [0.55, 0.36, 0.85]]

/**
 * The skin matrices with each rustling bone's tremble (rustle.ts) in its spare row: how far, as minus that, in the
 * slot under the first column and where in its beat in the slot under the second, as the blob engine carries them.
 * The surfel pass trembles each surfel by its own hash (\`rustleOf\` in renderer.ts). A copy only where a bone rustles.
 */
function rustling(m: Float32Array, sk: Skeleton): Float32Array {
  let out = m
  for (let b = 0; b < sk.bones.length; b++) {
    if (!(sk.gone[b] < 0)) continue
    if (out === m) out = m.slice()
    out[b * 16 + 3] = sk.gone[b]
    out[b * 16 + 7] = sk.lift[b]
  }
  return out
}

/** A canvas that draws a cut scene as pixel art: see the top of this file. */
export class PixelStage {
  /** The canvas it draws to. */
  readonly canvas: HTMLCanvasElement
  private readonly renderer: SurfelView
  private scene: PixelScene | undefined
  private player: PixelPlayer | undefined
  private skeleton: Skeleton | undefined
  private light: PixelLight | undefined = { ...DEFAULT_PIXEL_LIGHT }
  private look: PixelStageLook = { ...DEFAULT_PIXEL_LOOK }
  private at: PixelView = { target: [0, 0, 0], azimuth: 0, elevation: 30, zoom: 1 }
  private grade = 0
  private drops: WaterDrop[] = []
  private dirty = true
  private playing = false
  private raf = 0
  /** While the tab is out of sight: when it went, and whether the stage was drawing by itself then. */
  private away: { since: number; drawing: boolean } | undefined
  private back = 0
  private began = performance.now()
  private lastDrawn = performance.now()
  private frames = 0
  private since = performance.now()
  private state: PixelInfo = { surfels: 0, loose: 0, glass: 0, paints: 0, water: false, waves: false, windows: false, art: [0, 0], unit: 1, shift: [0, 0], distance: 0, fps: 0 }
  private extras: LooseActor[] = []
  private looseEnds = new Map<LooseActor, number>()
  private changed = new Set<LooseActor>()
  private looseTick = 0
  /** For each thing that lies on the scene: its blobs by the bone that carries them, and each bone's matrix when its blobs were last written. */
  private lying = new WeakMap<LooseActor, ReturnType<typeof lyingOn>>()
  private last = 0
  private standOut = new Float32Array(0)
  private standAll = new Float32Array(0)
  private field: { heights: Float32Array; foam?: Float32Array; glow?: Float32Array; swell?: Float32Array; ice?: Float32Array } | undefined
  private swing = 0
  private aurora: PixelAurora | undefined
  private melt: PixelMelt | undefined
  private clouds: PixelClouds | undefined
  private falling: PixelFalling | undefined
  private fallSim: { key: string; sim: Fall; rows: Float32Array; count: number; at: number | undefined } | undefined
  private fallLoop: { key: string; run: FallLoop; rows: Float32Array } | undefined
  private meteors: { streaks: Float32Array; count: number; out: number } | undefined
  private haze: { color: Vec3; from: number; to: number } | undefined
  private hazeAt = 0
  private sunAt: Vec3 | undefined
  // the view the picture was last drawn through, for what is laid over it and for taps
  private drawn: { origin: Vec3; b: Basis; unit: number; persp: number; distance: number } = { origin: [0, 0, 0], b: basisOf(0, 30), unit: 1, persp: 0, distance: 0 }
  private loose = new Float32Array(0)
  private hostLights: PixelLamp[] | undefined
  private hostDim: Vec3 = [1, 1, 1]
  private checks = 0
  private morphWeights: Float32Array = new Float32Array(0)
  /**
   * Called when the stage cannot draw: a shader this device will not take, a buffer it cannot draw into, the graphics
   * context lost. The message ends with the graphics card's name. The stage stops drawing by itself.
   */
  onError: ((message: string) => void) | undefined
  /** Called after each frame the stage draws by itself. */
  onFrame: ((info: PixelInfo) => void) | undefined

  /** `canvas` is laid out by the stage inside its parent element, which it fills: give the parent the view's size. */
  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.renderer = new SurfelView(canvas)
    canvas.style.position = 'absolute'
    canvas.style.imageRendering = 'pixelated'
    // out of sight until the first frame is drawn: a canvas not yet drawn into is a black box of its default size
    canvas.style.visibility = 'hidden'
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.fail('the graphics context was lost (the device may be short of graphics memory)') })
    if (typeof document !== 'undefined') document.addEventListener('visibilitychange', this.seen)
  }

  /**
   * Out of sight the stage draws nothing, and back in sight it rests a moment and then goes on from the moment it was
   * left at. A phone can put a hidden tab's graphics away; frames handed over the instant it came back, each with what
   * it sends up, froze a phone under heavy snow.
   */
  private seen = () => {
    clearTimeout(this.back)
    if (document.hidden) {
      if (this.away) return
      this.away = { since: performance.now(), drawing: !!this.raf }
      cancelAnimationFrame(this.raf)
      this.raf = 0
      return
    }
    const a = this.away
    if (!a) return
    this.back = setTimeout(() => {
      this.away = undefined
      const now = performance.now(), c = clocksAfter(this.began, now - a.since, now)
      this.began = c.began
      this.lastDrawn = c.lastDrawn
      this.since = now
      this.frames = 0
      // the first frames back are asked whether the device drew them, as a scene's first frames are
      if (this.scene) this.checks = 3
      this.dirty = true
      if (a.drawing && !this.raf) this.tick()
    }, RETURN_REST) as unknown as number
  }

  /** Puts a cut scene on show with what plays it. With `keepView` the view stays where it is (the same scene cut again). */
  setScene(scene: PixelScene, player: PixelPlayer, keepView = false) {
    const r = this.renderer
    this.surfelsOf(scene, this.look.blocks)
    r.setField(scene.field)
    r.setPaints(scene.paints)
    r.setWater(scene.water)
    r.setWindows(scene.windows)
    this.scene = scene
    this.player = player
    this.skeleton = new Skeleton(scene.bones)
    this.drops = []
    this.checks = 3
    this.hostLights = undefined
    this.hostDim = [1, 1, 1]
    // loose things belong to the scene that was on show: another scene starts with none until its player hands its own over
    if (!keepView) { this.extras = []; this.loose = new Float32Array(0) }
    // and so does the water handed in: the next scene's player hands its own
    this.field = undefined
    this.aurora = undefined
    this.clouds = undefined
    this.falling = undefined
    this.fallSim = undefined
    this.fallLoop = undefined
    this.meteors = undefined
    if (!keepView) this.at = { target: [...player.view.target] as Vec3, azimuth: player.view.azimuth, elevation: player.view.elevation, zoom: 1 }
    Object.assign(this.state, { surfels: scene.count, glass: scene.count - scene.solid, paints: scene.paints?.materials ?? 0, water: !!scene.water, waves: r.hasWater.waves, windows: scene.windows.length > 0 })
    this.dirty = true
  }

  private fail(message: string) {
    this.stop()
    let card = ''
    try { card = this.renderer.card } catch { /* the context is gone */ }
    this.onError?.(card ? `${message} [${card}]` : message)
  }

  /** Another player for the cut on show (the same scene under other weather, say): the view stays where it is. */
  setPlayer(player: PixelPlayer) {
    this.player = player
    this.dirty = true
  }

  /**
   * Loose things played over the scene, each an engine `Actor` (blobs, the bones that carry them, what glows): a fire's
   * flames, clouds, snow lying, the moon and stars, a sky effect. They are not part of the cut: each frame they are drawn
   * where their bones stand, in their own colors, hidden by what the scene has in front of them. A scene player's
   * `extras` are these (`ScenePlayer`, made with `water: null` and `beams: null`, since the stage has its own).
   */
  setExtras(actors: readonly LooseActor[]) {
    this.extras = [...actors]
    this.loose = new Float32Array(0)
    this.dirty = true
  }

  /** A scene player's host: an actor it has changed is drawn again (loose things are read afresh every frame). */
  reshape(actor?: LooseActor) { if (actor) this.changed.add(actor); this.dirty = true }

  /**
   * Gives some of the cut's surfels new colors: `surfels` are their places in the cut (a creature's cut says which blob
   * each came from, `PixelScene.from`), `colors` three numbers each in the same order, sRGB 0 to 1 as a blob's are. Only
   * the rows from the first surfel named to the last are sent up again, so name surfels that lie together (a floor's).
   * The cut handed to `setScene` is changed in place. Where the look is blocks the cubes are made again. `glow`, one
   * number a surfel from 0 to 1, also sets how much each gives its own light (stone that burns); left out, that is kept.
   */
  recolorSurfels(surfels: ArrayLike<number>, colors: ArrayLike<number>, glow?: ArrayLike<number>) {
    const s = this.scene
    if (!s || !surfels.length) return
    const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)))
    let lo = Infinity, hi = -Infinity
    for (let j = 0; j < surfels.length; j++) {
      const i = surfels[j]
      if (!(i >= 0 && i < s.count)) continue
      s.data[i * SURFEL_FLOATS + 7] = packColor(byte(colors[j * 3]), byte(colors[j * 3 + 1]), byte(colors[j * 3 + 2]))
      if (glow) s.data[i * SURFEL_FLOATS + 13] = Math.max(0, Math.min(1, glow[j]))
      lo = Math.min(lo, i)
      hi = Math.max(hi, i)
    }
    if (lo > hi) return
    if (this.cubes) this.surfelsOf(s, this.look.blocks)
    else this.renderer.updateSurfels(lo, s.data.subarray(lo * SURFEL_FLOATS, (hi + 1) * SURFEL_FLOATS))
    this.dirty = true
  }

  /**
   * A scene player's host: the lamps of the moment (in place of the player's `lights`; colors linear) and the light
   * from all round, a number or a linear color, which dims the sun and the sky's light as a time of day or a storm does
   * (1 for full). `setScene` forgets them.
   */
  setLights(lights: readonly PixelLamp[], ambient: number | readonly number[] = 1) {
    this.hostLights = lights.map((l) => ({ position: l.position, color: l.color, range: l.range, cone: l.cone }))
    this.hostDim = typeof ambient === 'number' ? [ambient, ambient, ambient] : [ambient[0], ambient[1], ambient[2]]
    this.dirty = true
  }

  /** The light, any of its settings; `null` draws the cut's own baked colors with no light worked out. */
  setLight(light: Partial<PixelLight> | null) {
    this.light = light ? { ...DEFAULT_PIXEL_LIGHT, ...this.light, ...light } : undefined
    this.dirty = true
  }

  /**
   * Puts a style on: the light and the finish go back to how a stage starts and the style's own settings are laid over
   * them (styles.ts `PIXEL_STYLES`, or one of a page's own). A style is settings and nothing more, so `setLight` and
   * `setLook` after it adjust it.
   */
  setStyle(style: PixelStyle) {
    this.light = style.light === null ? undefined : { ...DEFAULT_PIXEL_LIGHT, ...style.light }
    const was = this.look.blocks?.size
    this.look = { ...DEFAULT_PIXEL_LOOK, size: this.look.size, weather: this.look.weather, ...style.look }
    if (this.scene && this.look.blocks?.size !== was) this.surfelsOf(this.scene, this.look.blocks)
    this.dirty = true
  }

  /** The finish, any of its settings. */
  setLook(look: Partial<PixelStageLook>) {
    const was = this.look.blocks?.size
    this.look = { ...this.look, ...look }
    if (this.scene && this.look.blocks?.size !== was) this.surfelsOf(this.scene, this.look.blocks)
    this.dirty = true
  }

  /** Hands the renderer a scene's surfels, or its cubes where the look is blocks. */
  private surfelsOf(scene: PixelScene, blocks: PixelStageLook['blocks']) {
    // a surfel's own record names its bones in a byte each, which is what cubes ride: a scene of more bones than that
    // (a walk joined from many rigs, whose skin names its bones in full) stays surfels
    if (!blocks || scene.bones.length > 256) {
      this.renderer.setSurfels(scene.data, scene.count, scene.reach, scene.solid)
      this.renderer.setSunReach(scene.sunReach)
      // a creature's surfels bend with all four of their bones (creature.ts); cubes ride one bone whole
      this.renderer.setSkin(scene.skin, scene.morphs && { data: scene.morphs.data, count: scene.morphs.targets.reduce((a, b) => a + b, 0) })
      this.cubes = 0
      return
    }
    this.renderer.setSkin(undefined)
    const cell = (scene.spacing ?? scene.reach / 120) * Math.max(1, blocks.size)
    const t = blockTable(scene.data, scene.count, scene.solid, cell)
    this.renderer.setSurfels(t.data, t.count, scene.reach + cell, t.solid)
    this.renderer.setSunReach(scene.sunReach && scene.sunReach + cell)
    this.cubes = t.cubes
  }
  /** How many cubes the scene is drawn as, where the look is blocks (0 otherwise). */
  cubes = 0

  /** A themed palette laid on as a grade (colors sRGB 0 to 255), `strength` 0 to 1; no colors for none. */
  setPalette(colors?: readonly Readonly<Rgb>[], strength = 1) {
    if (colors?.length) this.renderer.setGrade(gradeLut(colors))
    this.grade = colors?.length ? strength : 0
    this.dirty = true
  }

  /** The view as it stands. */
  get view(): PixelView { return { ...this.at, target: [...this.at.target] as Vec3 } }

  /** Moves the view: any of its target, the way it looks from and its zoom. */
  setView(v: Partial<PixelView>) {
    Object.assign(this.at, v)
    this.dirty = true
  }

  /**
   * Rocks the view `degrees` to either side of where it stands, once every loop (0 holds it still). Fine detail lands
   * on new pixels at every angle, so a rocking view shimmers where a still one does not: a page offers it, never forces it.
   */
  setSwing(degrees: number) {
    this.swing = degrees
    this.dirty = true
  }

  /**
   * Haze: what lies far off fades into `color` (linear, 0 to 1), from `from` to `to` (the scene's units) past the view's target along
   * the way it looks (negative for nearer than the target). `undefined` for clear air. Fog is this, brought close.
   */
  setHaze(haze: { color: Vec3; from: number; to: number } | undefined) {
    const was = this.haze
    // set every frame by what plays a scene: only a change asks for another frame
    if (was === haze || (was && haze && was.from === haze.from && was.to === haze.to && was.color.every((c, i) => c === haze.color[i]))) return
    this.haze = haze
    this.dirty = true
  }

  /**
   * A melt as it stands now (melt.ts: the wax of a lava lamp, any soft shapes joined smoothly), drawn by marching each
   * art pixel's line of sight through its distance, so its surface is round to the pixel and changes every frame with
   * nothing cut again. It is lit, tinted by glass in front of it and drawn in every style as any surface is, and its hot
   * parts glow. Set it whenever it moves; kept until set again (`undefined` for none), whatever scene is on show.
   */
  setMelt(melt: PixelMelt | undefined) {
    if (!melt && !this.melt) return
    this.melt = melt
    this.dirty = true
  }

  /**
   * The aurora behind the scene as it stands now, worked out by what plays the scene (aurora.ts, a scene player's
   * `aurora`): drawn softly on the backdrop, turning with the view. Set every frame; `undefined` or `out` 0 for none.
   */
  setAurora(aurora: PixelAurora | undefined) {
    if (!aurora && !this.aurora) return
    this.aurora = aurora
    this.dirty = true
  }

  /**
   * The meteors in the sky just now, worked out by what plays the scene (meteors.ts, a scene player's `meteors`): six
   * numbers each, how many, and how much of the shower is out. Drawn on the backdrop. Set every frame; `undefined` for none.
   */
  setMeteors(meteors: { streaks: Float32Array; count: number; out: number } | undefined) {
    if (!meteors && !this.meteors) return
    this.meteors = meteors
    this.dirty = true
  }

  /**
   * What falls over the scene just now, worked out by what plays the scene (a scene player's `falling`): the stage
   * simulates every drop and flake itself (fallSim.ts), in the air of the moment, landing on the scene's own shapes and
   * its water. Set every frame; `undefined` for none.
   */
  setFalling(falling: PixelFalling | undefined) {
    if (!falling && !this.falling) return
    this.falling = falling
    this.dirty = true
  }

  /** Steps what falls on to the frame being drawn and gives its rows, or nothing where nothing falls. */
  private fell(at: number | undefined, now: number): { rows: Float32Array; count: number } | undefined {
    const f = this.falling, scene = this.scene
    if (!f || !scene || (f.rain <= 0.004 && f.snow <= 0.004 && !this.fallSim?.count)) { if (!f) this.fallSim = undefined; return undefined }
    const field = scene.field, water = scene.water
    const bottom = field ? field.min[1] : f.top - 3 * f.half
    const box = { min: [f.at[0] - f.half, bottom, f.at[1] - f.half] as [number, number, number], span: [2 * f.half, Math.max(0.1, f.top - bottom), 2 * f.half] as [number, number, number] }
    // it falls from under the clouds (at `t` seconds: where a loop must join they drift by a whole number of grids a loop)
    const under = (x: number, z: number, t: number) => {
      const c = this.clouds
      if (!c) return true
      let u = (x - c.at[0]) / c.half, w = (z - c.at[1]) / c.half
      if (u * u + w * w > 0.85 * 0.85) return false
      const lp = f.loop
      if (lp && c.drift) {
        const back = ((((t - lp.t) / lp.length) % 1) + 1) % 1
        u -= 2 * c.drift[0] * back; w -= 2 * c.drift[1] * back
      }
      const wrap = (v: number) => ((v * 0.5 + 0.5) % 1 + 1) % 1
      const gx = Math.min(c.size - 1, Math.floor(wrap(u) * c.size)), gz = Math.min(c.size - 1, Math.floor(wrap(w) * c.size))
      return c.cells[(gz * c.size + gx) * 2] / 255 > c.level + 0.06
    }
    const solid = (x: number, y: number, z: number) => {
      // its water's surface, then the scene's still shapes
      if (water && y < water.level) { const cx = Math.floor((x - water.x0) / water.cell), cz = Math.floor((z - water.z0) / water.cell); if (cx >= 0 && cz >= 0 && cx < water.nx && cz < water.nz && water.wet[cz * water.nx + cx]) return -1 }
      if (!field) return 1
      const gx = Math.floor((x - field.min[0]) / field.cell), gy = Math.floor((y - field.min[1]) / field.cell), gz = Math.floor((z - field.min[2]) / field.cell)
      if (gx < 0 || gy < 0 || gz < 0 || gx >= field.size[0] || gy >= field.size[1] || gz >= field.size[2]) return 1
      return field.data[(gz * field.size[1] + gy) * field.size[0] + gx] ? 1 : -1
    }
    // where a loop must join, the loop run once and laid over itself at its end, drawn at the moment asked for
    if (f.loop) {
      const lp = f.loop, c = this.clouds
      const key = [box.min, box.span, lp.length, Math.round(f.rain * 200), Math.round(f.snow * 200), lp.wind(0), c ? [c.level, c.drift, c.half] : 0].join()
      if (this.fallLoop?.key !== key) {
        // the clouds as they stand now, and where the moment `lp.t` is in the loop, are what the run is told
        const run = new FallLoop({ ...box, under, solid }, lp.length, (t) => ({ rain: f.rain, snow: f.snow, wind: lp.wind(t) }))
        this.fallLoop = { key, run, rows: new Float32Array(FALL_ROOM) }
      }
      const m = this.fallLoop, count = m.run.write(lp.t, m.rows)
      return count ? { rows: m.rows, count } : undefined
    }
    this.fallLoop = undefined
    const key = [f.at[0], f.at[1], f.half, f.top, bottom].join()
    if (this.fallSim?.key !== key) {
      const sim = new Fall({ ...box, under: (x, z) => under(x, z, 0), solid })
      this.fallSim = { key, sim, rows: new Float32Array(FALL_ROOM), count: 0, at: undefined }
      // the air is full of it from the first frame
      for (let k = 0; k < 60; k++) sim.step(1 / 30, f)
    }
    const m = this.fallSim
    // by the real time since the last frame while the scene plays; a frame drawn on demand moves it by the scene's own time since the last one
    const dt = at === undefined ? (this.playing ? Math.min(0.1, (now - this.lastDrawn) / 1000) : 0) : m.at === undefined ? 0 : Math.min(0.25, Math.max(0, at - m.at) || 1 / 12)
    m.at = at
    for (let left = dt; left > 1e-4; left -= 1 / 30) {
      m.sim.step(Math.min(1 / 30, left), f)
      // rain rings the scene's water where it comes down on it (where the water is not handed in, which has its own)
      if (water && !this.field) for (let i = 0; i < m.sim.landed.length; i += 3) if (Math.abs(m.sim.landed[i + 1] - water.level) < water.cell * 2 && this.drops.length < 40) this.drops.push({ x: m.sim.landed[i], z: m.sim.landed[i + 2], r: water.splash.r, depth: water.splash.depth })
    }
    m.count = m.sim.write(m.rows)
    if (dt > 0 && m.count) this.dirty = true
    return m.count ? { rows: m.rows, count: m.count } : undefined
  }

  /**
   * The clouds over the scene as they stand now, worked out by what plays the scene (cloudField.ts, a scene player's
   * `clouds`): marched a pixel at a time over the picture. Set every frame; `undefined` for none.
   */
  setClouds(clouds: PixelClouds | undefined) {
    if (!clouds && !this.clouds) return
    this.clouds = clouds
    this.dirty = true
  }

  /**
   * The scene's own water as it stands now, worked out by what plays the scene (`SceneWater`: swells from the open
   * sea, the wind's waves, the rain's rings, what swims in it, the foam where it breaks): a height a cell of the water's
   * grid (in the scene's units, over the water's level), and how much foam lies there (0 to 1). The stage draws its surface from this, with a tap's rings stepped over it, and
   * no longer presses bodies or lands rain on the water itself. The arrays are read at the next frame, so the same ones
   * may be handed in every frame as they change. `undefined` goes back to the stage's own water.
   *
   * Where the pool is lava or a potion (the cut's water says so), hand in `glow` too: a lava's glow a cell, 0 to 1
   * (`SceneWater.glowNow`), or a potion's dye of every cell followed by its froth, and a potion's `swell` under bubbles
   * about to pop (`SceneWater.swell`). The stage then draws the pool's surface opaque and glowing, a pixel at a time.
   *
   * `ice` is how frozen each cell of plain water is, 0 to 1 (`SceneWater.iceNow`): the stage draws ice there, pale and
   * matte, with little mirrored in it and no caustics under it, and stills a tap's rings.
   */
  setWaterField(field: { heights: Float32Array; foam?: Float32Array; glow?: Float32Array; swell?: Float32Array; ice?: Float32Array } | undefined) {
    this.field = field
    this.dirty = true
  }

  /**
   * Zooms to `zoom` keeping what is under a point of the page (client coordinates: a cursor, the middle of a pinch)
   * where it is, in place of zooming about the picture's middle.
   */
  zoomAbout(zoom: number, clientX: number, clientY: number) {
    const el = this.canvas.parentElement, p = this.player, k = zoom / this.at.zoom
    if (el && p && k > 0 && Number.isFinite(k)) {
      const r = el.getBoundingClientRect(), px = this.pixel()
      const cx = clientX - (r.left + r.width / 2), cy = clientY - (r.top + r.height / 2)
      // the point's place in the world is its place on the picture times a pixel's size, which the zoom changes: the
      // target moves toward it by the difference
      const unit = p.view.height / (el.clientHeight / px) / this.at.zoom
      this.at.target = panned({ ...this.at, unit }, (cx / px) * (1 - 1 / k), (-cy / px) * (1 - 1 / k)).target
    }
    this.at.zoom = zoom
    this.dirty = true
  }

  /** Slides the view by CSS pixels (not art pixels) across and down the picture, as a drag does. */
  pan(dx: number, dy: number) {
    const px = this.pixel()
    this.at.target = panned({ ...this.at, unit: this.state.unit }, -dx / px, dy / px).target
    this.dirty = true
  }

  /** Turns the view to the next whole step round, one way (1) or the other (-1). */
  turn(way: 1 | -1, step = 45) {
    this.at.azimuth = turnStep(this.at.azimuth, way, step)
    this.dirty = true
  }

  /** Lands a drop on the scene's water where a point of the page (client coordinates) looks at it. */
  drop(clientX: number, clientY: number) {
    const w = this.scene?.water, ray = this.rayAt(clientX, clientY)
    if (!w || !ray) return
    const { origin: from, dir } = ray
    if (dir[1] > -0.02) return
    const t = (w.level - from[1]) / dir[1]
    // (with perspective the ray starts at the eye: the water must be in front of it)
    if (this.drawn.persp > 0 && t < 0) return
    this.drops.push({ x: from[0] + dir[0] * t, z: from[2] + dir[2] * t, r: w.splash.r * 1.6, depth: w.splash.depth * 2 })
  }

  /**
   * The line of sight under a point of the page (client coordinates), as a point on it and the way it runs (of unit
   * length). In a flat view every pixel's line runs the view's own way and the point is at the view's target's depth;
   * with perspective (`PixelView.fov`) the point is the eye, and each pixel's line runs its own way from it.
   */
  rayAt(clientX: number, clientY: number): { origin: Vec3; dir: Vec3 } | undefined {
    const el = this.canvas.parentElement
    if (!el || !this.player) return undefined
    const r = el.getBoundingClientRect(), px = this.pixel()
    const across = (clientX - r.left - r.width / 2) / px, up = -(clientY - r.top - r.height / 2) / px
    const dv = this.drawn
    if (dv.persp > 0) {
      const way = sightOf([across, up], dv.b, dv.persp), l = Math.hypot(way[0], way[1], way[2])
      return { origin: unprojectView([across, up], -dv.distance, dv.origin, dv.b, dv.unit, dv.persp), dir: way.map((c) => c / l) as Vec3 }
    }
    const b = basisOf(this.at.azimuth, this.at.elevation, this.at.roll)
    return { origin: [0, 1, 2].map((i) => this.at.target[i] + (b.right[i] * across + b.up[i] * up) * this.state.unit) as Vec3, dir: [...b.fwd] as Vec3 }
  }

  /** Where a point of the world is on the page (client coordinates), for things a page lays over the picture. */
  screenAt(p: readonly number[]): { x: number; y: number } | undefined {
    const el = this.canvas.parentElement
    if (!el || !this.player) return undefined
    const r = el.getBoundingClientRect(), px = this.pixel(), dv = this.drawn
    if (dv.persp > 0) {
      // with perspective, by the view it was last drawn through; nothing for a point behind the eye
      const [x, y, along] = projectView(p, dv.origin, dv.b, dv.unit, dv.persp)
      if (along <= -dv.distance * 0.99) return undefined
      return { x: r.left + r.width / 2 + x * px, y: r.top + r.height / 2 - y * px }
    }
    const b = basisOf(this.at.azimuth, this.at.elevation, this.at.roll)
    const d = [0, 1, 2].map((i) => p[i] - this.at.target[i])
    const dot = (v: readonly number[]) => d[0] * v[0] + d[1] * v[1] + d[2] * v[2]
    return { x: r.left + r.width / 2 + (dot(b.right) / this.state.unit) * px, y: r.top + r.height / 2 - (dot(b.up) / this.state.unit) * px }
  }

  /**
   * What is under a point of the page (client coordinates): the nearest solid surfel the line of sight passes through
   * (meeting the disc's own plane within its reach, or a cube's face within its square), as the scene was last posed. It gives the surfel's part and its heaviest bone (in a scene joined from pieces,
   * `joinPixelScenes` says whose those are) and where it is in the world. Worked out on the CPU, on a tap, not a frame.
   */
  pick(clientX: number, clientY: number): { part: number; bone: number; at: Vec3 } | undefined {
    const ray = this.rayAt(clientX, clientY), scene = this.scene, sk = this.skeleton
    if (!ray || !scene || !sk) return undefined
    const { origin: o, dir: f } = ray, d = scene.data, m = sk.matrix, reach = this.look.reach
    let best = Infinity, hit: { part: number; bone: number; at: Vec3 } | undefined
    const skin = this.look.blocks ? undefined : scene.skin, ms = scene.morphs
    const morph = skin && ms ? { data: ms.data, count: scene.count, tw: this.morphWeights } : undefined
    for (let k = 0; k < scene.solid; k++) {
      const s = k * SURFEL_FLOATS, b = (d[s + 3] % 256) * 16
      let bone = d[s + 3] % 256
      let cx: number, cy: number, cz: number, u: number[], v: number[]
      if (skin) {
        // a creature's surfel, where its four bones and its morphs put it
        const at = skinnedSurfel(d, skin, k, m, morph)
        // the heaviest of its four bones, named in full (a scene may have more bones than a byte names)
        const q = k * SKIN_FLOATS, w = [1 - skin[q + 4] - skin[q + 5] - skin[q + 6], skin[q + 4], skin[q + 5], skin[q + 6]]
        bone = skin[q + w.indexOf(Math.max(...w))]
        cx = at.center[0] - o[0]; cy = at.center[1] - o[1]; cz = at.center[2] - o[2]
        u = at.u; v = at.v
      } else {
        const x = d[s], y = d[s + 1], z = d[s + 2]
        cx = m[b] * x + m[b + 4] * y + m[b + 8] * z + m[b + 12] - o[0]; cy = m[b + 1] * x + m[b + 5] * y + m[b + 9] * z + m[b + 13] - o[1]; cz = m[b + 2] * x + m[b + 6] * y + m[b + 10] * z + m[b + 14] - o[2]
        // its two axes where its bone has turned and sized them (a bone sized to nothing hides its surfels)
        const ax = (k0: number) => [0, 1, 2].map((i) => m[b + i] * d[k0] + m[b + 4 + i] * d[k0 + 1] + m[b + 8 + i] * d[k0 + 2])
        u = ax(s + 4); v = ax(s + 8)
      }
      // where the line meets the disc's own plane, and whether that is within its reach (a cube's face: within its square)
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]
      const fn = f[0] * n[0] + f[1] * n[1] + f[2] * n[2], nn = Math.hypot(n[0], n[1], n[2])
      if (!(nn > 0) || Math.abs(fn) < 1e-6 * nn) continue
      const along = (cx * n[0] + cy * n[1] + cz * n[2]) / fn
      // (with perspective the line starts at the eye: nothing behind it)
      if (along >= best || (along < 0 && this.drawn.persp > 0)) continue
      const q = [f[0] * along - cx, f[1] * along - cy, f[2] * along - cz]
      const a = (q[0] * u[0] + q[1] * u[1] + q[2] * u[2]) / (u[0] * u[0] + u[1] * u[1] + u[2] * u[2]), c = (q[0] * v[0] + q[1] * v[1] + q[2] * v[2]) / (v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
      if ((d[s + 12] & 15) === KIND.face ? Math.max(Math.abs(a), Math.abs(c)) > 1 : a * a + c * c > reach * reach) continue
      best = along
      hit = { part: d[s + 11] % MAX_IDS, bone, at: [f[0] * along + o[0], f[1] * along + o[1], f[2] * along + o[2]] }
    }
    return hit
  }

  /** Starts the stage drawing by itself: every frame while the scene plays, and after any change. */
  play() {
    if (this.playing) return
    this.playing = true
    this.began = performance.now() - this.last * 1000
    this.dirty = true
    if (this.away) this.away.drawing = true
    else if (!this.raf) this.tick()
  }

  /** Holds the scene still at the moment last drawn (`time`); the stage still draws after a change. */
  pause() {
    this.playing = false
    this.dirty = true
    if (this.away) this.away.drawing = true
    else if (!this.raf) this.tick()
  }

  /** Stops the stage drawing by itself altogether: frames come only from `frame`. */
  stop() {
    this.playing = false
    if (this.away) this.away.drawing = false
    cancelAnimationFrame(this.raf)
    this.raf = 0
  }

  /** Marks the picture as wanting to be drawn again (the stage's box changed size). */
  invalidate() { this.dirty = true }

  /** What the stage has on show and the picture it last drew. */
  get info(): PixelInfo { return { ...this.state } }

  private pixel() { return Math.max(1, Math.round(this.look.size * devicePixelRatio)) / devicePixelRatio }

  private tick = () => {
    this.raf = requestAnimationFrame(this.tick)
    if (!this.dirty && !(this.playing && this.skeleton)) return
    // no new frame while the graphics card is still on the last one: frames and what they send up would pile up behind it
    if (!this.renderer.caughtUp()) return
    this.dirty = false
    try { this.draw() } catch (e) { this.fail(e instanceof Error ? e.message : String(e)); return }
    // the first frames of a scene are asked whether the device drew them: a phone's card can fail without a word
    if (this.checks > 0) { this.checks--; const p = this.renderer.problem(); if (p) { this.fail(p); return } }
    this.frames++
    const now = performance.now()
    if (now - this.since > 500) { this.state.fps = (this.frames * 1000) / (now - this.since); this.frames = 0; this.since = now }
    this.onFrame?.(this.info)
  }

  /** The moment of the scene's loop last drawn, in seconds: where a paused scene stands and where `play` goes on from. */
  get time(): number { return this.last }

  /** Draws one frame now: the scene at `t` seconds into its loop, with the water left as it is (step it with `stepWater`). */
  frame(t = 0) { this.draw(t) }

  /** Moves the water on by `seconds` in fixed ticks, with `drops` seeded raindrops landing as it starts: for checks. */
  stepWater(seconds: number, drops = 0) {
    const w = this.scene?.water, sk = this.skeleton
    if (!w) return
    let seed = 12345
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
    const first: WaterDrop[] = []
    for (let i = 0; i < drops; i++) { const d = rainDrop(w, rnd); if (d) first.push(d) }
    for (let t = 0, k = 0; t < seconds; t += 1 / 60, k++) this.renderer.stepWater(1 / 60, sk ? pressing(w, sk) : [], k === 0 ? first : [])
  }

  /** The art as it was last drawn: RGBA bytes, rows from the bottom. */
  read(): Uint8Array { return this.renderer.read() }

  /** The light of the moment as the renderer takes it. */
  private lighting(l: PixelLight, p: PixelPlayer, t: number): Lighting {
    const a = (l.sunTurn * Math.PI) / 180, h = (l.sunHeight * Math.PI) / 180
    const sky = p.sky[0].map((c) => 0.6 + 0.4 * c ** 2.2) as Vec3
    return {
      sun: [Math.sin(a) * Math.cos(h), Math.sin(h), Math.cos(a) * Math.cos(h)],
      // a warm sun over a sky a little its own color; together about what a description's baked light adds up to
      sunColor: [1, 0.95, 0.85].map((c, k) => c * (1 - l.skyLight) * 1.5 * l.sunPower * this.hostDim[k]) as Vec3,
      ambient: sky.map((c, k) => c * l.skyLight * this.hostDim[k]) as Vec3,
      shadow: l.shadows,
      lamps: l.lamps > 0 ? (this.hostLights ?? p.lights?.(t) ?? []).map((x) => ({ ...x, color: x.color.map((c) => c * l.lamps) })) : [],
      // a beam shows more in thick air: rain, snow and fog
      lampAir: 1 + 1.2 * (this.falling?.rain ?? 0) + 0.8 * (this.falling?.snow ?? 0) + (this.haze ? Math.min(3, 30 / Math.max(0.5, this.haze.to - this.haze.from)) : 0),
      glow: GLOW, lampShadow: l.lampShadow, corners: l.corners, steps: l.steps, stepDither: l.stepDither, shift: l.shift, ramps: l.ramps,
      shafts: this.state.windows ? l.beams : 0, mist: l.mist, mistTop: l.mistTop,
      haze: this.haze ? { ...this.haze, at: this.hazeAt } : undefined,
      sunAt: this.sunAt, sunSize: l.shadowSize, sunEvery: l.shadowEvery,
    }
  }

  private draw(at?: number) {
    const el = this.canvas.parentElement, p = this.player, o = this.look, v = this.renderer
    if (!el || !p) return
    // an art pixel is a whole number of device pixels
    const px = this.pixel()
    const w = Math.ceil(el.clientWidth / px) + 2, h = Math.ceil(el.clientHeight / px) + 2
    const sk = this.skeleton, now = performance.now()
    // paused, the scene holds the moment it was last drawn at
    const live = at ?? (this.playing ? ((now - this.began) / 1000) % p.loop : this.last)
    this.last = live
    // stop motion holds the scene on whole frames
    const t = o.hold > 0 ? Math.floor(live * o.hold + 1e-6) / o.hold : live
    // the scene is posed before the view is placed, so a view that follows something sees it where it is this frame
    if (sk) p.pose(sk, t)
    let follow = p.target?.(t)
    const steered = p.camera?.(t)
    if (steered) { Object.assign(this.at, steered); if (steered.target) { this.at.target = [...steered.target] as Vec3; follow = this.at.target } }
    if (follow) this.at.target = [follow[0], follow[1], follow[2]]
    // with perspective the eye stands back from the target, and zooming in narrows the field of view (the eye stays put,
    // so a view behind a walker never comes into it); the picture's height at the target is what the field of view makes it
    const fov = this.at.fov ?? 0, half = Math.tan((fov * Math.PI) / 360)
    const view = fov > 0 ? perspectiveOf((Math.atan(half / this.at.zoom) * 360) / Math.PI, this.at.distance ?? p.view.height / 2 / half, el.clientHeight / px) : undefined
    const unit = view ? view.unit : p.view.height / (el.clientHeight / px) / this.at.zoom
    // the view rocks to either side once a loop, where it is asked to: by the scene's own time, so a loop still joins
    const rocked = this.at.azimuth + (this.swing ? Math.sin((live / p.loop) * Math.PI * 2) * this.swing : 0)
    const iso: IsoView = { target: this.at.target, azimuth: rocked, elevation: this.at.elevation, unit, roll: this.at.roll }
    const b = basisOf(iso.azimuth, iso.elevation, iso.roll), s = snapped(iso, b)
    // a followed view is moved onto whole art pixels: the picture is never slid by part of one. With perspective nothing
    // is snapped: the picture is drawn about the target itself, and the dither is laid on the picture
    if (follow || view) s.shift = [0, 0]
    if (view) { s.origin = [...this.at.target] as Vec3; s.cell = [0, 0] }
    this.drawn = { origin: s.origin, b, unit, persp: view?.persp ?? 0, distance: view?.distance ?? 0 }
    // the sun's map is laid about what is followed; with perspective, about a point ahead of the target along the ground,
    // since a view with perspective sees further off in front than behind
    const ahead = view && this.scene?.sunReach ? this.scene.sunReach * SUN_AHEAD : 0, flat = Math.hypot(b.fwd[0], b.fwd[2]) || 1
    this.sunAt = (follow || view) ? [s.origin[0] + (b.fwd[0] / flat) * ahead, s.origin[1], s.origin[2] + (b.fwd[2] / flat) * ahead] : undefined
    this.hazeAt = this.at.target[0] * b.fwd[0] + this.at.target[1] * b.fwd[1] + this.at.target[2] * b.fwd[2]
    if (sk) {
      // a wall the view has taken away still stands in the sun's way: the light is worked out with every wall in place
      let whole: Float32Array | undefined
      if (p.cutAway) {
        sk.update()
        whole = sk.matrix.slice()
        const back = view ? view.distance : p.view.distance
        p.cutAway(sk, [0, 1, 2].map((i) => this.at.target[i] - b.fwd[i] * back) as Vec3)
      }
      sk.update()
      v.setBones(rustling(sk.matrix, sk), sk.bones.length, whole && rustling(whole, sk))
      const ms = this.scene?.morphs
      if (ms) v.setMorphWeights(this.morphWeights = morphTargetWeights(ms.targets, p.morphs?.(t) ?? []))
      // the moving things' stand-ins carried by their bones to where they stand now, for the lamps' shadows
      const si = this.scene?.standIns
      if (si?.length) {
        const m = sk.matrix, all = this.standAll.length === si.length * 8 ? this.standAll : (this.standAll = new Float32Array(si.length * 8))
        const live: number[] = []
        si.forEach((c, i) => {
          const o = c.bone * 16, size = Math.hypot(m[o], m[o + 1], m[o + 2])
          for (const [q, at] of [[c.a, 0], [c.b, 4]] as const) for (let k = 0; k < 3; k++) all[i * 8 + at + k] = m[o + k] * q[0] + m[o + 4 + k] * q[1] + m[o + 8 + k] * q[2] + m[o + 12 + k]
          // a bone sized to nothing (a thing not out yet) casts nothing, nor one the player says does not
          all[i * 8 + 3] = c.r * size
          all[i * 8 + 7] = 0
          if (size > 1e-3 && (!p.casts || p.casts(c.bone))) live.push(i)
        })
        // the lamps look at no more than `MAX_STAND_INS`: where more are out, those nearest what the view looks at
        if (live.length > MAX_STAND_INS) {
          const far = (i: number) => Math.hypot(all[i * 8] - this.at.target[0], all[i * 8 + 1] - this.at.target[1], all[i * 8 + 2] - this.at.target[2])
          live.sort((x, y) => far(x) - far(y))
          live.length = MAX_STAND_INS
        }
        const out = this.standOut.length === MAX_STAND_INS * 8 ? this.standOut : (this.standOut = new Float32Array(MAX_STAND_INS * 8))
        live.forEach((i, j) => out.set(all.subarray(i * 8, i * 8 + 8), j * 8))
        v.setStandIns(out, live.length)
      } else v.setStandIns(this.standOut, 0)
    }
    // loose things, read where their bones stand now (whatever poses them has run with the scene's pose)
    if (this.extras.length || this.loose.length) {
      // each actor has whole rows of the table to itself, so only the rows of those read afresh are sent up. What lies
      // on the scene (snow, tens of thousands of blobs) is read when it was changed and otherwise every few frames,
      // since sending it all every frame cost a phone several megabytes a frame
      let rows = 0
      const lay = this.extras.map((a) => { const from = rows; rows += Math.ceil(a.blobs.count / LOOSE_ROW); return from })
      const room = rows * LOOSE_ROW * SURFEL_FLOATS
      if (this.loose.length !== room) {
        this.loose = new Float32Array(room)
        // every record starts on the bone that hides it
        for (let k = 3; k < room; k += SURFEL_FLOATS) this.loose[k] = packBones(1, 1, 1)
        this.looseEnds = new Map()
        this.changed = new Set(this.extras)
      }
      this.looseTick++
      const sent: [number, number][] = []
      let shown = 0
      this.extras.forEach((a, i) => {
        const first = lay[i] * LOOSE_ROW, was = this.looseEnds.get(a)
        // (even while it is changing: snow deepens slowly, and sending tens of thousands of surfels up every frame
        // outran a phone's graphics card at a small pixel size until the browser dropped the context)
        if (a.lies) {
          // what lies on the scene has a record a blob, so the blobs one bone carries can be written again alone:
          // all of it once in `LIES_EVERY` frames, and between those only what rides a bone that has moved since it
          // was written (snow on a car driving by trailed the car by up to three frames, and seemed to slide about on it)
          let k = this.lying.get(a)
          if (!k || k.count !== a.blobs.count) this.lying.set(a, (k = lyingOn(a)))
          const m = a.skeleton.matrix
          if (was === undefined || this.looseTick % LIES_EVERY === 0) {
            k.shown = looseSlots(a, this.loose, first)
            k.at.set(m as ArrayLike<number>)
            sent.push([lay[i], Math.ceil((first + a.blobs.count) / LOOSE_ROW)])
          } else for (const g of k.groups) {
            const o = g.bone * 16
            let moved = false
            for (let c = 0; c < 16; c++) if (m[o + c] !== k.at[o + c]) { moved = true; break }
            if (!moved) continue
            for (let c = 0; c < 16; c++) k.at[o + c] = m[o + c]
            looseSlots(a, this.loose, first, g.blobs)
            sent.push([lay[i] + Math.floor(g.from / LOOSE_ROW), lay[i] + Math.ceil((g.to + 1) / LOOSE_ROW)])
          }
          this.looseEnds.set(a, first + a.blobs.count)
          shown += k.shown
          return
        }
        const end = looseSurfels(a, this.loose, first)
        // what it no longer fills is put on the bone that hides it
        for (let k = end; k < (was ?? first + a.blobs.count); k++) this.loose[k * SURFEL_FLOATS + 3] = packBones(1, 1, 1)
        this.looseEnds.set(a, end)
        shown += end - first
        const until = Math.max(end, was ?? first + a.blobs.count)
        if (until > first) sent.push([lay[i], Math.ceil(until / LOOSE_ROW)])
      })
      this.changed.clear()
      v.setLoose(this.loose, rows * LOOSE_ROW, sent)
      this.state.loose = shown
    } else if (this.state.loose) {
      // nothing loose any more (a scene left with snow lying, for one with no weather): the renderer is told so,
      // or it goes on drawing the last loose things it was sent, still where they were
      v.setLoose(this.loose, 0)
      this.state.loose = 0
    }
    // the water moves on by the real time since the last frame while the scene plays (a check steps it itself)
    const wi = this.scene?.water, fall = o.weather && o.weather.amount > 0 ? o.weather : undefined
    if (wi && at === undefined && this.playing) {
      const dt = Math.min(0.1, (now - this.lastDrawn) / 1000)
      // rain rings the water: drops a second over the whole of it, landing on wet cells
      // with the scene's own water handed in (`setWaterField`), that has the rain's rings and what swims already: the stage steps only a tap's ring over it
      const own = !this.field
      if (own) for (let n = (fall?.kind === 'rain' ? fall.amount * RINGS : 0) * dt + Math.random(); n >= 1; n--) { const d = rainDrop(wi, Math.random); if (d) this.drops.push(d) }
      v.stepWater(dt, own && sk ? pressing(wi, sk) : [], this.drops.splice(0))
    }
    const fell = this.fell(at, now)
    this.lastDrawn = now
    v.setWaterBase(this.field?.heights, this.field?.foam, this.field?.glow, this.field?.swell, this.field?.ice)
    v.draw(w, h, s.origin, b, unit, {
      melt: this.melt, persp: this.drawn.persp, paint: o.paint, flat: o.flat, levels: o.levels, dither: o.dither, reach: o.reach, settle: o.settle, thin: o.thin, sky: p.sky, lines: o.lines, halo: o.halo, grade: this.grade, water: o.water, glass: o.glass, cutout: o.cutout, engraving: o.engraving, strokes: o.strokes,
      screen: o.screen ? { look: o.screen, scale: Math.max(1, Math.round(px * devicePixelRatio)), ratio: devicePixelRatio, time: at ?? (this.playing ? (now - this.began) / 1000 : 0) } : undefined,
      clouds: this.clouds && { ...this.clouds, scale: Math.max(1, Math.round(px * devicePixelRatio)) },
      falling: fell,
      meteors: this.meteors && { ...this.meteors, turn: rocked / 360 },
      aurora: this.aurora && this.aurora.out > 0 ? { rows: this.aurora.rows, bands: AURORA_BANDS, points: AURORA_POINTS, out: this.aurora.out, turn: rocked / 360, share: this.aurora.share, colors: this.aurora.colors ?? AURORA_SHADES } : undefined,
      fall: fall ? { kind: fall.kind, count: fall.amount * (fall.kind === 'snow' ? FLAKES : STREAKS), wind: [fall.wind, fall.wind * 0.4], time: at ?? (now - this.began) / 1000 } : undefined,
    }, s.cell, this.light ? this.lighting(this.light, p, t) : undefined)
    const c = this.canvas
    c.style.width = `${w * px}px`
    c.style.height = `${h * px}px`
    c.style.left = `${(el.clientWidth - w * px) / 2}px`
    c.style.top = `${(el.clientHeight - h * px) / 2}px`
    // the part of a pixel the snapped camera left over: the finished picture slides by it
    c.style.transform = `translate(${-s.shift[0] * px}px, ${s.shift[1] * px}px)`
    c.style.visibility = ''
    Object.assign(this.state, { art: [w, h], unit, shift: s.shift, distance: this.drawn.distance })
  }

  /** Lets go of the canvas's graphics context. */
  dispose() {
    this.stop()
    clearTimeout(this.back)
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.seen)
    this.renderer.dispose()
  }
}
