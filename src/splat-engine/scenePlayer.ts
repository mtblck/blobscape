import type { Actor, PointLight } from './engine.ts'
import type { Built } from './body.ts'
import { castBy, glowGain } from './glow.ts'
import { heavenBones, ownClouds, showHeavens } from './heavens.ts'
import { PlayedWeather, SceneSkyEffect, type PlayedScene } from './playedScene.ts'
import { Pokes } from './poke.ts'
import type { MirrorImage } from './reflect.ts'
import type { Skeleton } from './rig.ts'
import type { SceneFire } from './sceneFire.ts'
import type { SceneWater } from './sceneWater.ts'
import { effectOut, type SkyEffectId } from './skyEffects.ts'
import { windAt, type SkyState } from './skyRecipes.ts'
import { pileStep } from './snowCover.ts'
import { nightOf } from './styles/celLooks.ts'
import type { SceneBeams } from './sunbeams.ts'

/**
 * What plays a scene. A scene is more than its own blobs and pose: its water, its fires, its sunbeams, the weather
 * over it, the sky effect behind it, the shared moon and stars, the snow that lies on it and the taps that poke it
 * are each made once and each moved every frame, in an order that matters (the wind blows after the pose, floats ride
 * the water after the bones are worked out, lights follow the flames). A `ScenePlayer` makes them for one cut of one
 * scene and runs that order, so a page gives it a stage to draw on and the facts of the moment and need know no more.
 *
 *   const player = new ScenePlayer(scene, built, { weather: true })
 *   stage.setActor(built, undefined, player.extras)
 *   stage.setPoser((sk, t) => player.frame(sk, t, { sky, target, eye, wall: performance.now() / 1000, glow }))
 *
 * It keeps two clocks of its own, both the wall's: how deep snow lies, and how the fires burn under the weather. No
 * loop of the scene knows how long it has been snowing.
 */

/** What a player needs of whatever draws the scene. */
export interface PlayerHost {
  /** Sends an actor's shapes and colors up again after the player changed them. */
  reshape(actor: Actor): void
  /** Sets the lights and the light from all round. */
  setLights(lights: PointLight[], ambient: number | readonly [number, number, number]): void
}

/** What a player is made with. */
export interface PlayerOptions {
  /** The scene as it stands under the sky of the moment (`underSky`), where weather is on: its pose, wind, lights and sky are asked of this one. The scene itself when left out. */
  dressed?: PlayedScene
  /** Whether weather is wanted at all; a scene with clouds of its own has them either way. */
  weather?: boolean
  /** Whether clouds stand over the scene (true when left out) or only what falls is drawn. */
  overhead?: boolean
  /** The sky effect behind the scene, if any. */
  skyEffect?: SkyEffectId
}

/** The facts of one frame. */
export interface PlayerFrame {
  /** The sky of the moment, on its way to `target`, the sky asked for. */
  sky: SkyState
  target: SkyState
  /** Where the eye is. */
  eye: readonly [number, number, number]
  /** The wall clock, in seconds. */
  wall: number
  /** The Glow setting (the scene's own `finish.glow` leaves its lights as written). */
  glow: number
  /** Whether lights that cast live shadows are wanted. */
  shadows?: boolean
  /** Held for an export: the scene's own loop and nothing else, so no pokes, and snow and fires stay as they stand. */
  held?: boolean
  /** Off screen, for a check: nothing eases, and snow lies `pile` deep at once while it falls. */
  offscreen?: boolean
  pile?: number
}

const weathers = new WeakMap<PlayedScene, Map<boolean, PlayedWeather>>()
const effects = new WeakMap<PlayedScene, Map<SkyEffectId, SceneSkyEffect>>()
/** How deep snow lies on each scene, 0 to 1: kept by the scene, so cutting it again at another detail does not melt it. */
const piles = new WeakMap<PlayedScene, number>()

export class ScenePlayer {
  /** The scene, and the scene as it is posed and lit (under the sky of the moment where weather is on). */
  readonly scene: PlayedScene
  readonly dressed: PlayedScene
  /** Its water, fires and sunbeams, the weather over it and the sky effect behind it, where it has them. */
  readonly water: SceneWater | undefined
  readonly fire: SceneFire | undefined
  readonly beams: SceneBeams | undefined
  readonly weather: PlayedWeather | undefined
  readonly effect: SceneSkyEffect | undefined
  /** Every actor to draw beside the scene's own, in the order they are drawn. */
  readonly extras: Actor[]
  /** Taps on the scene. */
  readonly pokes: Pokes
  private readonly heavens: ReturnType<typeof heavenBones>
  private readonly own: number
  private pileClock = 0
  private fireClock = 0
  private out = 0

  constructor(scene: PlayedScene, built: Built, { dressed = scene, weather = false, overhead = true, skyEffect }: PlayerOptions = {}) {
    this.scene = scene
    this.dressed = dressed
    // a scene's water is drawn by blobs of its own, in the same world: they move with the water, not with a bone
    this.water = scene.water?.()
    // its fires are blobs of their own too: hot gas carried up off each bed, kept as one loop
    this.fire = scene.fire?.()
    // sunbeams seen in the air, and the pool of light each leaves on the floor
    this.beams = scene.beams?.()
    // rain, snow and clouds are actors of their own beside the scene's, made once a scene and shown by the sky's numbers
    // (a scene with clouds of its own has them drawn this way too, whatever the weather)
    if (weather || scene.heavens?.clouds) {
      let made = weathers.get(scene)
      if (!made) weathers.set(scene, (made = new Map()))
      this.weather = made.get(overhead)
      if (!this.weather) made.set(overhead, (this.weather = new PlayedWeather(scene, { overhead })))
    }
    // the sky effect behind it (an aurora, a meteor shower): made once a scene and effect
    if (skyEffect) {
      let made = effects.get(scene)
      if (!made) effects.set(scene, (made = new Map()))
      this.effect = made.get(skyEffect)
      if (!this.effect) made.set(skyEffect, (this.effect = new SceneSkyEffect(scene, skyEffect)))
    }
    // the shared moon, sun and stars, which cloud cover puts out
    this.heavens = heavenBones(built.skeleton.bones.map((b) => b.name))
    this.own = ownClouds(scene)
    this.pokes = new Pokes(built.skeleton)
    const w = this.water
    this.extras = [...(w ? [w.surface] : []), ...(w?.spray ? [w.spray] : []), ...(this.fire ? [this.fire.actor] : []), ...(this.beams ? [this.beams.actor] : []), ...(this.weather?.actors ?? []), ...(this.effect ? [this.effect.actor] : [])]
  }

  /**
   * One frame: poses the scene's bones for `t` seconds into its loop and moves everything that goes with it, then
   * sets the lights. `sk` is the scene's skeleton, which is left worked out (`update`d). The order is the scene's
   * pose, the weather, snow lying, rain and wind on the water, the wind on the scene, the moon and stars, the sky
   * effect, sunbeams, cut-away walls, the bones worked out, floats, pokes, snow riding what moves, fires, lights.
   */
  frame(sk: Skeleton, t: number, f: PlayerFrame, host: PlayerHost) {
    const d = this.dressed, now = f.sky, fall = this.weather, pond = this.water, flames = this.fire, effect = this.effect
    d.pose(sk, t)
    fall?.pose(t, now)
    // snow lying builds up while snow falls and melts after, by the wall clock. An export holds it as it stands; off
    // screen it is all there at once (or none)
    if (fall) {
      const dt = Math.min(0.25, Math.max(0, f.wall - this.pileClock))
      this.pileClock = f.wall
      let pile = piles.get(this.scene) ?? 0
      if (!f.held) piles.set(this.scene, (pile = f.offscreen ? (now.snow > 0.01 ? (f.pile ?? 1) : 0) : pileStep(pile, now.snow, dt)))
      if (fall.pile(pile)) host.reshape(fall.cover)
      // the clouds gray with the sky they are in
      if (fall.shade(now)) host.reshape(fall.actors[0])
    }
    // the weather's rain on the scene's water (its rings as the share of the swarm that falls) and its wind's waves
    if (pond) { pond.rain = now.rain; pond.waves = now.wind }
    // the scene's own rain, snow and leaves are blown by the same wind, and its sails turn by it (in a calm too, so
    // they carry on from where the wind left them)
    d.blow?.(sk, t, windAt(now, t, d.loop), undefined, now.wind)
    const cover = Math.max(now.clouds, this.own)
    showHeavens(sk.size, this.heavens, cover)
    // the sky effect is out at night under a clear enough sky, and goes with the stars as cloud comes over
    this.out = effect ? effectOut(nightOf(d.skyAt?.(t) ?? [d.sky[0], d.sky[1]]), cover) : 0
    effect?.pose(t, this.out)
    this.beams?.show(cover, t)
    // a room's walls on the side the view looks in from are taken away, as a dollhouse's are
    d.cutAway?.(sk, f.eye)
    // the wind's turns and the sky's sizes come after the scene's pose worked the bones out
    sk.update()
    // what floats rides the water as it stands at this moment: a boat or a buoy rocks on the waves that pass
    pond?.ride(sk, t)
    // an export is the scene's own loop: no pokes
    if (!f.held) this.pokes.apply(sk, f.wall)
    // snow lying rides what it lies on: a swaying crown, a turning sail, a boat on the waves
    fall?.follow(sk)
    // each fire as it stands at this moment, and its light as bright as it burns (wind leans it and blows it out, rain
    // damps it and puts it out: by the wall clock, as snow lies; all at once off screen and in an export)
    if (flames) {
      const dt = Math.min(0.25, Math.max(0, f.wall - this.fireClock))
      this.fireClock = f.wall
      flames.under(f.target, f.offscreen || f.held ? Infinity : dt)
      flames.show(t, f.eye as [number, number, number])
      host.reshape(flames.actor)
    }
    this.light(t, f.glow, host, f.shadows)
  }

  /** Sets the scene's lights for a time and a Glow setting: its own, its fires' as bright as they burn, the sky effect's. */
  light(t: number, glow: number, host: PlayerHost, shadows = false) {
    const d = this.dressed, lit = d.lights(t, shadows)
    host.setLights(castBy([...(this.fire ? this.fire.shine(lit, t) : lit), ...(this.effect?.lights(this.out) ?? [])], glowGain(glow, d.finish.glow)), d.ambientAt?.(t) ?? d.ambient ?? 1)
  }

  /** Shapes and colors the water's surface for a time, an eye and the last picture of what it mirrors: after a pose, a turn of the view, or a new picture in the mirror. */
  wet(t: number, eye: readonly [number, number, number], host: PlayerHost, mirror: MirrorImage | null = null) {
    const pond = this.water
    if (!pond) return
    pond.show(t, eye as [number, number, number], { mirror })
    host.reshape(pond.surface)
    if (pond.spray) host.reshape(pond.spray)
  }
}
