import { STAGE_FOV } from '../../splat-core/fov.ts'
import type { Orbit } from '../../splat-core/orbit.ts'
import type { Rgb } from '../../splat-core/pixel.ts'
import { underSky, type PlayedScene } from '../playedScene.ts'
import { Skeleton, type Bone } from '../rig.ts'
import { compileScene, litFor, type CompiledScene, type SceneDoc } from '../sceneDoc.ts'
import { SceneFire } from '../sceneFire.ts'
import { ScenePlayer, type PlayerSteps } from '../scenePlayer.ts'
import { SceneWater } from '../sceneWater.ts'
import { OPEN, exposureOf } from '../setting.ts'
import type { SkyEffectId } from '../skyEffects.ts'
import { SkyEase, isClear, skyState, type CloudId, type SkyState, type WeatherId, type WindId } from '../skyRecipes.ts'
import { SceneBeams } from '../sunbeams.ts'
import { timeOf, type TimeId } from '../timeOfDay.ts'
import { DEFAULT_LIGHT as BAKED_LIGHT, buildVoxels } from '../voxel.ts'
import { eyeOf, type Vec3 } from './camera.ts'
import type { PixelCutSource, PixelScene } from './cut.ts'
import type { PixelLight, PixelPlayer, PixelStage } from './stage.ts'
import type { PixelStyle } from './styles.ts'

/**
 * A scene played on a `PixelStage` with everything that goes with it: its water, its fires, the weather over it (clouds,
 * rain, snow, snow lying, wind, lightning), its moon and stars and a sky effect (an aurora, a meteor shower). The
 * engine's `ScenePlayer` works those out each frame; what is here hands them to the stage, so a page does not have to.
 *
 *   const scene = playableScene(doc, { time: 'night' })
 *   const cut = cutPixelScene(scene.source, { spacing: 0.017 })      // in a worker, in an app
 *   const play = new ScenePlay(stage, scene, { weather: 'rain' })
 *   play.show(cut)
 *   stage.play()
 *
 * Three layers, each usable alone: `playableScene` makes a description ready to cut and play (set in a time of day where
 * asked); `pixelPlayerFor` is one `PixelPlayer` wired to one `ScenePlayer` for a sky that something else eases (what
 * blobscape.dev's Diorama uses); `ScenePlay` keeps the sky itself and makes the players again when the weather asks for it.
 */

/** How much of the world the picture's height shows at a distance from the eye, through the engine's own camera (`STAGE_FOV`), for which a scene's view is written. */
const viewHeight = (distance: number) => 2 * distance * Math.tan(((STAGE_FOV / 2) * Math.PI) / 180)

/**
 * Where a `PixelPlayer`'s view starts, from a scene's own view (`CompiledScene.orbit`, a `PlayedScene`'s first view): the
 * picture's height shows as much of the world as the engine's `Stage` camera shows there, so a scene is framed as written.
 */
export function pixelView(orbit: Orbit): PixelPlayer['view'] {
  return { target: [orbit.target[0], orbit.target[1], orbit.target[2]], azimuth: orbit.azimuth, elevation: orbit.elevation, distance: orbit.distance, height: viewHeight(orbit.distance) }
}

/** A backdrop as a `PixelPlayer` takes it (sRGB 0 to 1) from a scene's sky, top and bottom, given 0 to 255 (a description's) or already 0 to 1; anything after the two (a sky's reach) is let be. */
export function backdropOf(sky: readonly [readonly number[], readonly number[], ...unknown[]]): [Vec3, Vec3] {
  const one = (c: readonly number[]): Vec3 => (Math.max(c[0], c[1], c[2]) > 1 ? [c[0] / 255, c[1] / 255, c[2] / 255] : [c[0], c[1], c[2]])
  return [one(sky[0]), one(sky[1])]
}

/** A way toward the sun as a `PixelLight`'s turn round the upright and height, in degrees. */
export function sunAngles([x, y, z]: readonly number[]): { sunTurn: number; sunHeight: number } {
  return { sunTurn: ((Math.atan2(x, z) * 180) / Math.PI + 360) % 360, sunHeight: (Math.asin(y / Math.hypot(x, y, z)) * 180) / Math.PI }
}

/** What `playableScene` makes: a description ready to cut and to play. */
export interface PlayableScene {
  /** The description as it is cut: set in its time of day where one was asked for (lamps lit or out, its sky). */
  doc: SceneDoc
  /** That description compiled. */
  compiled: CompiledScene
  /** What `cutPixelScene` takes to cut it. */
  source: PixelCutSource
  /** The scene as something that plays (`ScenePlayer`, `pixelPlayerFor`, `ScenePlay`). */
  played: PlayedScene
  /** The way toward its sun: the time of day's, else its description's own light. */
  sun: Vec3
  /** The light as the scene has it, to lay on a stage with `setLight` (its sun's place, and as much light from all round as its baked shade keeps, at most 0.45). */
  light: Partial<PixelLight>
}

/** How `playableScene` makes a scene. */
export interface PlayableOptions {
  /** A time of day to set it in (`TIMES`): its sky and light, and its lamps, lit windows and fires lit only in the dark. */
  time?: TimeId
  /** 'always' lights what waits for the dark even by day (a storm too gloomy for lamps to stay out). */
  lamps?: 'always'
  /** The tags of its land, where they are not the description's own (a scene made from props): they say where it is (setting.ts). */
  tags?: readonly string[]
}

/** A sky for a scene with none of its own: a night of its two darkest colors. */
const nightOf = (palette: readonly Rgb[]): [Rgb, Rgb] => {
  const dark = [...palette].sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]))
  return dark.length > 1 ? [dark[0], dark[1]] : [[9, 13, 32], [60, 94, 164]]
}

/** A compiled scene as something that plays (a `PlayedScene`): its loop, pose, lights, weather's ground, water, fires and the rest. */
function played(doc: SceneDoc, c: CompiledScene, tags: readonly string[] | undefined, sun: readonly number[] | undefined): PlayedScene {
  let pond: SceneWater | undefined
  let flames: SceneFire | undefined
  let rays: SceneBeams | undefined
  return {
    loop: c.loop,
    views: [{ orbit: c.orbit }],
    sky: c.look.sky ?? nightOf(c.palette),
    finish: { glow: c.look.glow },
    swing: c.swing,
    pose: c.pose,
    blow: c.blow,
    lights: c.lights,
    haze: c.haze,
    ground: c.ground,
    lying: c.lying,
    bones: c.bones,
    heavens: doc.heavens,
    sun: doc.light?.from ?? BAKED_LIGHT.dir,
    outdoors: doc.outdoors,
    exposure: exposureOf(doc, tags),
    ...((doc.bones ?? []).some((b) => b.cutaway) ? { cutAway: (sk: Skeleton, eye: readonly [number, number, number]) => c.cutAway(sk, eye, c.orbit.target) } : {}),
    water: c.water ? () => (pond ??= new SceneWater(c)) : undefined,
    fire: c.fires.length ? () => (flames ??= new SceneFire(c)) : undefined,
    beams: c.beams.length || c.windows.length ? () => (rays ??= new SceneBeams(c.beams, { windows: c.windows, sun: sun ? [sun[0], sun[1], sun[2]] : undefined, loop: c.loop, ground: c.ground })) : undefined,
  }
}

/**
 * A scene description made ready to cut and play on a `PixelStage`: compiled, with what `cutPixelScene` needs and the
 * scene as something that plays. With `time` it is set in that time of day as blobscape.dev's Diorama sets one: its sky,
 * a light that dims everything but its lamps, its lamps and fires lit only in the dark, and at night what glows only to
 * keep its color (a cloud, a flower) lit by the night like the rest. Compiling takes a moment; cut in a worker.
 */
export function playableScene(doc: SceneDoc, { time, lamps, tags }: PlayableOptions = {}): PlayableScene {
  const when = time ? timeOf(time) : undefined
  let cut = doc
  if (when) {
    const lit = litFor(doc, when.dark, lamps ?? doc.lamps)
    const parts = when.dark ? lit.parts.map((p) => (p.glow && !p.lit ? { ...p, glow: undefined, laid: true } : p)) : lit.parts
    cut = { ...lit, parts, sky: when.sky, skyReach: undefined }
  } else if (lamps) cut = litFor(doc, false, lamps)
  const compiled = compileScene(cut)
  const sun: Vec3 = [...(when ? when.sunWay ?? doc.light?.from ?? BAKED_LIGHT.dir : doc.light?.from ?? BAKED_LIGHT.dir)] as Vec3
  // a time with no sun up works no beams out through the windows
  let scene = played(cut, compiled, tags ?? doc.tags, when && !when.sunWay ? undefined : sun)
  if (when) {
    // the scene's own clouds keep their color by night only as written; set at night they take the night's light
    const clouds = doc.heavens?.clouds
    scene = { ...scene, heavens: doc.heavens && { ...doc.heavens, clouds: clouds && { ...clouds, glow: clouds.glow && !when.dark } }, ambient: when.light }
  }
  const shade = Math.min(doc.light?.ambient ?? BAKED_LIGHT.ambient, 0.45)
  return {
    doc: cut,
    compiled,
    source: { make: (s) => buildVoxels(compiled.spec(s)), compiled, pose: compiled.pose, loop: compiled.loop },
    played: scene,
    sun,
    light: { ...sunAngles(sun), skyLight: shade },
  }
}

/** A sky on its way somewhere (a `SkyEase`): the sky at a moment on the wall clock, and the sky asked for. */
export interface EasedSky {
  /** The sky at `now`, in seconds on the wall clock (Infinity: where it is going). */
  at(now: number): SkyState
  /** The sky asked for. */
  readonly target: SkyState
}

/** How `pixelPlayerFor` plays a scene. */
export interface PixelPlayOptions {
  /** The sky of the moment and the one asked for, eased by the caller (a `SkyEase`). */
  sky: EasedSky
  /** Whether the weather plays (rain, snow, clouds, wind on the scene, the scene dimmed and grayed under the sky): true for any sky not clear. A scene with clouds of its own has them either way. */
  weather: boolean
  /** Whether clouds stand over the scene (true when left out) or only what falls is drawn. */
  overhead?: boolean
  /** The sky effect behind the scene, if any: out only at night under a clear enough sky, and only where the scene is under the open sky. */
  skyEffect?: SkyEffectId
  /** True where the visitor asks for less motion: a storm's lightning is left out. */
  calm?: boolean
  /** True where frames are drawn on demand (`PixelStage.frame`, for a check or an export): nothing eases and snow lies at once. */
  offscreen?: boolean
  /** The Glow setting: the scene's own (`finish.glow`) leaves its lights as written. */
  glow?: number
  /** More to do each frame (`ScenePlayer`'s steps). */
  steps?: PlayerSteps
}

/** One scene playing on a stage: what `pixelPlayerFor` makes. */
export interface PixelPlaying<T extends PlayedScene = PlayedScene> {
  /** The player to hand the stage (`setScene`, or `setPlayer` for the cut on show). */
  player: PixelPlayer
  /** The engine's player that works out the water, fires, weather and sky effects; its `extras` go to `PixelStage.setExtras`. */
  scenePlayer: ScenePlayer
  /** The scene as it is posed and lit: under the sky of the moment where the weather plays. */
  dressed: T
}

/**
 * A `PixelPlayer` for a scene on a stage, with a `ScenePlayer` worked from its pose each frame: it poses the scene and
 * moves its fires, weather, snow lying, moon and stars and sky effect, lights it, and hands the stage the backdrop of the
 * moment, the haze, the clouds, what falls, the aurora, the meteors and the scene's water (its swells, the wind's waves,
 * the rain's rings, foam and spray). `bones` are the cut's (`PixelScene.bones`). Hand the stage both:
 *
 *   const p = pixelPlayerFor(stage, scene, cut.bones, { sky, weather: true })
 *   stage.setScene(cut, p.player)
 *   stage.setExtras(p.scenePlayer.extras)
 *
 * The stage draws the water's surface, the sunbeams through windows, the clouds, the rain and snow and the sky effects
 * itself, and takes a room's near walls away itself, so the sun still sees them. Lava and a potion are not water to it:
 * their surfaces are drawn as loose blobs.
 */
export function pixelPlayerFor<T extends PlayedScene>(stage: PixelStage, scene: T, bones: readonly Bone[], { sky, weather, overhead = true, skyEffect, calm = false, offscreen = false, glow = scene.finish.glow, steps }: PixelPlayOptions): PixelPlaying<T> {
  const wall = () => (offscreen ? Infinity : performance.now() / 1000)
  const dressed = weather ? underSky(scene, () => sky.at(wall()), calm && !offscreen) : scene
  // the stage takes walls away itself, so the sun still sees them
  const bare = (d: PlayedScene): PlayedScene => ({ ...d, cutAway: undefined })
  // lava and a potion are not water to the stage: their surfaces stay blobs of their own, laid over the picture like any loose thing
  const pond0 = scene.water?.(), molten = !!(pond0 && (pond0.plan.lava || pond0.plan.potion))
  const scenePlayer = new ScenePlayer(bare(scene), { skeleton: new Skeleton(bones as Bone[]) }, { dressed: bare(dressed), weather, overhead, effectDrawn: true, cloudsDrawn: true, fallsDrawn: true, skyEffect, surface: molten, beams: null, steps })
  const view = pixelView(scene.views[0].orbit)
  const eye = () => { const v = stage.view; return eyeOf({ target: v.target, azimuth: v.azimuth, elevation: v.elevation, unit: stage.info.unit }, view.distance) }
  const player: PixelPlayer = {
    loop: scene.loop,
    cutAway: scene.cutAway ? (sk, at) => scene.cutAway!(sk, at) : undefined,
    sky: backdropOf(scene.sky),
    view,
    pose: (sk, t) => {
      const now = performance.now() / 1000
      scenePlayer.frame(sk, t, { sky: sky.at(offscreen ? Infinity : now), target: sky.target, eye: eye(), wall: now, glow, offscreen }, stage)
      // the backdrop is the sky of the moment
      player.sky = backdropOf(dressed.skyAt?.(t) ?? dressed.sky)
      // and the air: a scene's own haze, or the weather's, measured from the view's target so it stays put on the scene
      stage.setHaze(dressed.hazeAt ? dressed.hazeAt(view.distance) : dressed.haze)
      stage.setAurora(scenePlayer.aurora())
      stage.setFalling(scenePlayer.falling())
      stage.setMeteors(scenePlayer.meteors())
      stage.setClouds(scenePlayer.clouds(calm && !offscreen))
      // the scene's own water as it stands now; the stage draws its surface from these heights
      const pond = scenePlayer.water
      if (pond) {
        scenePlayer.wet(t, eye(), stage)
        if (!molten) stage.setWaterField({ heights: pond.water.h, foam: pond.foam })
      }
    },
  }
  return { player, scenePlayer, dressed }
}

/** The weather and sky a `ScenePlay` plays a scene under. Anything left out is none (or, for `overhead`, true). */
export interface ScenePlaySky {
  /** A weather (`WEATHERS`): rain, snow, a thunderstorm, fog. */
  weather?: WeatherId
  /** A cloud cover (`CLOUD_COVERS`), where no weather is asked for. */
  clouds?: CloudId
  /** A wind (`WINDS`) over the weather's own. */
  wind?: WindId
  /** Whether clouds stand over the scene (true when left out) or only what falls is drawn. */
  overhead?: boolean
  /** A sky effect (`SKY_EFFECTS`): out only at night under a clear enough sky. */
  skyEffect?: SkyEffectId
}

/** How a `ScenePlay` plays: its sky, and the page's own facts. */
export interface ScenePlayOptions extends ScenePlaySky {
  /** True where the visitor asks for less motion: the sky changes at once and a storm's lightning is left out. */
  calm?: boolean
  /** True where frames are drawn on demand (`PixelStage.frame`, for a check or an export): nothing eases. */
  offscreen?: boolean
  /** More to do each frame (`ScenePlayer`'s steps). */
  steps?: PlayerSteps
}

/**
 * A scene played on a stage under a weather that can change: it keeps the sky (eased over a few seconds from one
 * weather to the next) and makes the players again when the weather comes or goes. What the scene's setting leaves no
 * room for (weather in a room, wind under water) is left out whatever is asked, as it is on blobscape.dev.
 *
 *   const play = new ScenePlay(stage, playableScene(doc), { weather: 'snow' })
 *   play.show(cut)                 // the cut of that scene: cutPixelScene(scene.source, ...)
 *   play.setSky({ weather: 'thunderstorm', wind: 'gale' })
 */
export class ScenePlay {
  /** The stage it plays on. */
  readonly stage: PixelStage
  /** The scene as something that plays. */
  readonly scene: PlayedScene
  /** The scene's light (its sun's place and its shade), laid on the stage by `show` and by `setStyle`, under what the style says. */
  readonly light: Partial<PixelLight>
  /** The style put on through `setStyle`, whose light the scene's is laid under (none: the stage's as it stands). */
  private style: PixelStyle | undefined
  private readonly ease = new SkyEase()
  private sky: ScenePlaySky = {}
  private readonly opts: { calm: boolean; offscreen: boolean; steps?: PlayerSteps }
  private bones: readonly Bone[] | undefined
  private now: PixelPlaying | undefined
  private made = ''

  /** `scene` is a `playableScene`, or any scene that plays (a `PlayedScene`). Nothing is drawn until `show`. */
  constructor(stage: PixelStage, scene: PlayableScene | PlayedScene, { calm = false, offscreen = false, steps, ...sky }: ScenePlayOptions = {}) {
    this.stage = stage
    const playable = 'played' in scene && 'compiled' in scene
    this.scene = playable ? scene.played : scene
    this.light = playable ? scene.light : this.scene.sun ? sunAngles(this.scene.sun) : {}
    this.opts = { calm, offscreen, steps }
    this.setSky(sky)
  }

  /** The stage's player for the cut on show (none before `show`). */
  get player(): PixelPlayer | undefined { return this.now?.player }
  /** The engine's player for the cut on show: its water, fires, weather and sky effect (none before `show`). */
  get scenePlayer(): ScenePlayer | undefined { return this.now?.scenePlayer }
  /** The sky asked for. */
  get target(): SkyState { return this.ease.target }

  /** Puts a cut of the scene on the stage, with its loose things and its light. `keepView` keeps the view where it is (the same scene cut again). */
  show(cut: PixelScene, keepView = false) {
    this.bones = cut.bones
    this.make(true)
    this.stage.setScene(cut, this.now!.player, keepView)
    this.stage.setExtras(this.now!.scenePlayer.extras)
    this.layLight()
  }

  /**
   * Puts a style on the stage (`PixelStage.setStyle`) and lays the scene's sun on it again, which a style on its own
   * takes back to the stage's default. The style's own light settings win over the scene's shade; a style with no light
   * worked out (`light: null`) is left so.
   */
  setStyle(style: PixelStyle) {
    this.style = style
    this.stage.setStyle(style)
    this.layLight()
  }

  /** The scene's sun and shade on the stage, under the style's own light where one was put on through `setStyle`. */
  private layLight() {
    const style = this.style
    if (!style) { this.stage.setLight(this.light); return }
    if (style.light === null) return
    const { sunTurn, sunHeight, ...rest } = this.light
    this.stage.setLight({ ...rest, ...style.light, ...(sunTurn !== undefined && { sunTurn }), ...(sunHeight !== undefined && { sunHeight }) })
  }

  /** Plays the scene under another sky: the sky eases there, and the players are made again where the weather comes or goes. */
  setSky(sky: ScenePlaySky) {
    this.sky = { ...sky }
    const asked = this.asked()
    const { calm, offscreen } = this.opts
    // at once as it starts, off screen and under reduced motion
    this.ease.set(asked, this.made && !offscreen && !calm ? performance.now() / 1000 : Infinity)
    if (this.bones) this.make(false)
    this.stage.invalidate()
  }

  /** The sky as asked for, kept to what the scene's setting lets through. */
  private asked(): SkyState {
    const reach = this.scene.exposure ?? OPEN, s = this.sky
    return !reach.weather ? skyState() : skyState(s.weather, s.clouds, reach.windPicked ? s.wind : undefined)
  }

  /** Makes the players where they would differ from those playing (or `fresh`), and hands a new one to the stage. */
  private make(fresh: boolean) {
    const reach = this.scene.exposure ?? OPEN, s = this.sky
    const weathered = !isClear(this.ease.target), space = !reach.time && !reach.weather
    const weather = weathered && !space, overhead = s.overhead !== false, skyEffect = space ? undefined : s.skyEffect
    const key = `${weather} ${overhead} ${skyEffect ?? ''}`
    if (!fresh && key === this.made && this.now) return
    this.made = key
    this.now = pixelPlayerFor(this.stage, this.scene, this.bones!, { sky: this.ease, weather, overhead, skyEffect, calm: this.opts.calm, offscreen: this.opts.offscreen, steps: this.opts.steps })
    if (!fresh) {
      this.stage.setPlayer(this.now.player)
      this.stage.setExtras(this.now.scenePlayer.extras)
    }
  }
}
