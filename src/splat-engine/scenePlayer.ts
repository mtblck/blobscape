import type { Actor, PointLight } from './engine.ts'
import type { Built } from './body.ts'
import { Caustics } from './caustics.ts'
import { castBy, glowGain } from './glow.ts'
import { heavenBones, ownClouds, showHeavens } from './heavens.ts'
import { PlayedWeather, SceneSkyEffect, type PlayedScene } from './playedScene.ts'
import { Pokes } from './poke.ts'
import type { MirrorImage } from './reflect.ts'
import type { Skeleton } from './rig.ts'
import type { SceneFire } from './sceneFire.ts'
import type { SceneWater } from './sceneWater.ts'
import type { CloudSky, SceneWeather } from './sceneWeather.ts'
import { effectOut, type SkyEffectId } from './skyEffects.ts'
import { OPEN } from './setting.ts'
import { skyState, windAt, type SkyState } from './skyRecipes.ts'
import { pileStep } from './snowCover.ts'
import { ICE_SETTLED } from './ice.ts'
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
 * A page or an experiment adds to the routine through `steps`, never by copying it: `posed` runs once the scene and the
 * wind have set the bones' turns and sizes and before they are worked out, `worked` once they are (pieces of the scene
 * that are actors of their own are posed there, as Scene Creator's props are). A step that proves its worth becomes a
 * part of `frame` itself. Whatever a page already holds (water or weather made for a composed scene) is handed in
 * through the options in place of what the player would make.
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
  /** Sends a stretch of an actor's colors up again: where the lamps' light thrown off the water lands (`glints`). */
  recolor?(actor: Actor, from?: number, to?: number): void
}

/** What a player is made with. */
export interface PlayerOptions {
  /** The scene as it stands under the sky of the moment (`underSky`), where weather is on: its pose, wind, lights and sky are asked of this one. The scene itself when left out. */
  dressed?: PlayedScene
  /** Whether weather is wanted at all (a scene with clouds of its own has them either way); or the weather itself where the page has made it for a scene put together from pieces, `null` for none. */
  weather?: boolean | SceneWeather | null
  /** Whether clouds stand over the scene (true when left out) or only what falls is drawn. */
  overhead?: boolean
  /**
   * False where the host draws the water's surface itself from the water's own heights (the pixel renderer): the
   * surface's blobs are then not among the extras, and `wet` sets the heights, the foam and the spray without shading them.
   */
  surface?: boolean
  /** The sky effect behind the scene, if any. */
  skyEffect?: SkyEffectId
  /** True where the host draws the sky effect itself from `aurora()` and `meteors()` (the pixel stage's backdrop): its blobs are then left out of `extras`. */
  effectDrawn?: boolean
  /** True where the host draws the clouds itself from `clouds()` (the pixel stage marches them): the cloud actor is then left out of `extras`. */
  cloudsDrawn?: boolean
  /** True where the host simulates what falls itself from `falling()` (the pixel stage, fallSim.ts): the rain and snow actors are then left out of `extras`. */
  fallsDrawn?: boolean
  /** The scene's water where the page has made it itself (for a scene put together from pieces): `null` for none, left out for the player to make the scene's own. */
  water?: SceneWater | null
  /** Its fires, likewise. */
  fire?: SceneFire | null
  /** Its sunbeams, likewise. */
  beams?: SceneBeams | null
  /** How much cloud the scene has of its own, 0 to 1, where the page knows better than the scene's `heavens`. */
  clouds?: number
  /** Whether what floats rides the water on the scene's own bones (true when left out): false where the water was made for other bones than the ones posed. */
  floats?: boolean
  /** Whether taps poke the scene (true when left out). */
  pokes?: boolean
  /** Whether the player sets the lights (true when left out): false where the page gathers them from several pieces itself. */
  lights?: boolean
  /** More to do each frame, at two moments of the routine. */
  steps?: PlayerSteps
  /**
   * The scene's own cut, where its water asks for `caustics`: the lamps' light thrown back off the ripples is laid on its
   * colors near the water each time the water is shaped (`wet`), through the host's `recolor`. Left out, none.
   */
  glints?: Actor
}

/** What a step is told: the moment's wind as it carries what falls, its level, the cloud over the scene (0 to 1) and the frame's own facts. */
export interface StepFacts {
  /** The wind on the scene as it carries what falls: how far sideways a unit of fall, along x and z. */
  wind: readonly [number, number]
  /** The wind's level (`WINDS`, 0 calm). */
  level: number
  /** How much cloud is over the scene, 0 to 1. */
  cover: number
  /** The frame's own facts. */
  frame: PlayerFrame
  /** The wind out of doors, where it differs from the wind on the scene: seen from a room, what stands outside its opening is blown though nothing indoors is. */
  gust: { wind: readonly [number, number]; level: number }
  /** Whether a spot on the ground is out of doors: everywhere under the open sky, a room's square of outdoors, nowhere where no weather reaches. */
  outside(x: number, z: number): boolean
}

/** Steps a page or an experiment adds to the routine. */
export interface PlayerSteps {
  /** After the scene's pose and the wind, before the bones are worked out: turn or size the scene's own bones here. */
  posed?(sk: Skeleton, t: number, facts: StepFacts): void
  /** After the bones are worked out: pose what stands beside the scene (other actors), read where bones are. */
  worked?(sk: Skeleton, t: number, facts: StepFacts): void
}

/** The facts of one frame. */
export interface PlayerFrame {
  /** The sky of the moment, on its way to `target`. */
  sky: SkyState
  /** The sky asked for. */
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
  /** How deep snow lies off screen while it falls, 0 to 1 (all of it when left out). */
  pile?: number
  /** False holds the scene's own bones as they are (a cut that does not match the scene yet); everything else still plays. */
  pose?: boolean
  /** The bones snow lying rides, where they are not the scene's own (a composed scene posed beside its pieces): asked each frame. */
  carrier?: (facts: StepFacts) => Skeleton | undefined
}

/** Each cut's caustics, made once: it keeps the cut's own colors to lay the light on afresh. */
const glinted = new WeakMap<Actor, Caustics>()
const weathers = new WeakMap<PlayedScene, Map<boolean, PlayedWeather>>()
const effects = new WeakMap<PlayedScene, Map<SkyEffectId, SceneSkyEffect>>()
/** How deep snow lies on each scene, 0 to 1: kept by the scene, so cutting it again at another detail does not melt it. */
const piles = new WeakMap<PlayedScene, number>()
/** The sky a fire burns under where no weather reaches it. */
const CLEAR = skyState()

/** Plays one cut of one scene with its water, fires, sunbeams, weather, sky effect, moon and stars: see the top of this file. */
export class ScenePlayer {
  /** The scene. */
  readonly scene: PlayedScene
  /** The scene as it is posed and lit: under the sky of the moment where weather is on. */
  readonly dressed: PlayedScene
  /** Its water, where it has some. */
  readonly water: SceneWater | undefined
  /** Its fires, where it has some burning. */
  readonly fire: SceneFire | undefined
  /** Its sunbeams in the air, where it has some. */
  readonly beams: SceneBeams | undefined
  /** The weather over it (rain, snow, clouds, snow lying), where any plays. */
  readonly weather: SceneWeather | undefined
  /** The sky effect behind it, where one is asked for. */
  readonly effect: SceneSkyEffect | undefined
  /** Every actor to draw beside the scene's own, in the order they are drawn. */
  readonly extras: Actor[]
  /** Taps on the scene. */
  readonly pokes: Pokes
  private readonly heavens: ReturnType<typeof heavenBones>
  private readonly own: number
  private readonly opts: { floats: boolean; pokes: boolean; lights: boolean; steps?: PlayerSteps }
  private pileClock = 0
  private iceClock = 0
  private readonly drawsSurface: boolean
  private readonly outdoor: number[]
  private fireClock = 0
  private out = 0
  private moment: { t: number; sky: SkyState; wall: number; joined: boolean } | undefined
  private readonly cloudsDrawn: boolean
  private readonly glint: { actor: Actor; caustics: Caustics } | undefined
  private shone: { lights: PointLight[]; ambient: number | readonly [number, number, number] } | undefined

  /** `built` is the scene's cut, of which only its bones are asked. */
  constructor(scene: PlayedScene, built: Pick<Built, 'skeleton'>, { dressed = scene, weather = false, overhead = true, skyEffect, effectDrawn = false, cloudsDrawn = false, fallsDrawn = false, water, fire, beams, clouds, floats = true, pokes = true, lights = true, surface = true, steps, glints }: PlayerOptions = {}) {
    this.opts = { floats, pokes, lights, steps }
    this.drawsSurface = surface
    this.scene = scene
    this.dressed = dressed
    // a scene's water is drawn by blobs of its own, in the same world: they move with the water, not with a bone
    this.water = water === undefined ? scene.water?.() : water ?? undefined
    // its fires are blobs of their own too: hot gas carried up off each bed, kept as one loop
    this.fire = fire === undefined ? scene.fire?.() : fire ?? undefined
    // sunbeams seen in the air, and the pool of light each leaves on the floor
    this.beams = beams === undefined ? scene.beams?.() : beams ?? undefined
    // rain, snow and clouds are actors of their own beside the scene's, made once a scene and shown by the sky's numbers
    // (a scene with clouds of its own has them drawn this way too, whatever the weather)
    // how the sky reaches this scene: nothing falls under water or in a place shut in, whatever a page asks for
    const reach = scene.exposure ?? OPEN
    this.cloudsDrawn = cloudsDrawn
    if (reach.falls === 'none') weather = null
    if (!reach.skyEffects) skyEffect = undefined
    if (weather && weather !== true) this.weather = weather
    else if (weather !== null && (weather || scene.heavens?.clouds)) {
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
    // the bones that stand in a room's square of outdoors: the wind outside blows them and nothing else
    const sq = scene.outdoors
    this.outdoor = sq ? built.skeleton.bones.flatMap((b, i) => (Math.abs(b.head[0] - sq.at[0]) <= sq.half && Math.abs(b.head[2] - sq.at[1]) <= sq.half ? [i] : [])) : []
    this.own = clouds ?? ownClouds(scene)
    this.pokes = new Pokes(built.skeleton)
    const w = this.water
    // the lamps' light thrown off the ripples onto the quays and the bridge's underside (not off lava or a potion, which glow)
    const plan = w?.plan
    if (w && glints && plan?.caustics && !plan.lava && !plan.potion) {
      let c = glinted.get(glints)
      if (!c) glinted.set(glints, (c = new Caustics(glints.blobs, { level: plan.level, x0: plan.x0, z0: plan.z0, nx: plan.nx, nz: plan.nz, cell: plan.cell, wet: w.water.wet, ripple: plan.ripple }, plan.caustics, glints.glow, glints.seen)))
      this.glint = { actor: glints, caustics: c }
    }
    this.extras = [...(w && surface ? [w.surface] : []), ...(w?.spray ? [w.spray] : []), ...(this.fire ? [this.fire.actor] : []), ...(this.beams ? [this.beams.actor] : []), ...(this.weather?.actors ?? []).filter((_, i) => !(cloudsDrawn && i === 0) && !(fallsDrawn && (i === 1 || i === 2))), ...(this.effect && !effectDrawn ? [this.effect.actor] : [])]
  }

  /**
   * One frame: poses the scene's bones for `t` seconds into its loop and moves everything that goes with it, then
   * sets the lights. `sk` is the scene's skeleton, which is left worked out (`update`d). The order is the scene's
   * pose, the weather, snow lying, rain and wind on the water, the wind on the scene, the moon and stars, the sky
   * effect, sunbeams, cut-away walls, the bones worked out, floats, pokes, snow riding what moves, fires, lights.
   */
  frame(sk: Skeleton, t: number, f: PlayerFrame, host: PlayerHost) {
    const d = this.dressed, now = f.sky, fall = this.weather, pond = this.water, flames = this.fire, effect = this.effect, o = this.opts
    const posing = f.pose !== false
    this.moment = { t, sky: now, wall: f.wall, joined: !!(f.held || f.offscreen) }
    if (posing) d.pose(sk, t)
    fall?.pose(t, now)
    // snow lying builds up while snow falls and melts after, by the wall clock. An export holds it as it stands; off
    // screen it is all there at once (or none)
    const reach = this.scene.exposure ?? OPEN
    // the scene's water freezes while snow falls on it and thaws after (`ice.ts`), by the wall clock as snow lies: held
    // in an export, and off screen all at once, as far as the snow lying has come (never lava or a potion, nor
    // where the weather does not reach)
    if (pond && !f.held) {
      const dt = Math.min(0.25, Math.max(0, f.wall - this.iceClock))
      this.iceClock = f.wall
      pond.freeze(reach.answers ? now.snow : 0, f.offscreen ? Infinity : dt, ICE_SETTLED * (f.pile ?? 1))
    }
    if (fall) {
      const dt = Math.min(0.25, Math.max(0, f.wall - this.pileClock))
      this.pileClock = f.wall
      let pile = piles.get(this.scene) ?? 0
      if (!f.held) piles.set(this.scene, (pile = f.offscreen ? (now.snow > 0.01 ? (f.pile ?? 1) : 0) : pileStep(pile, now.snow, dt)))
      if (fall.pile(pile, pond?.iceNow)) host.reshape(fall.cover)
      // the clouds gray with the sky they are in
      if (!this.cloudsDrawn && fall.shade(now)) host.reshape(fall.actors[0])
    }
    // the weather's rain on the scene's water (its rings as the share of the swarm that falls) and its wind's waves
    // (not where the weather does not reach: a pool in a cave, the sea bed, a room behind its window)
    if (pond) { pond.rain = reach.answers ? now.rain : 0; pond.waves = reach.answers ? now.wind : 0 }
    // the scene's own rain, snow and leaves are blown by the same wind, and its sails turn by it (in a calm too, so
    // they carry on from where the wind left them)
    const blowing = windAt(now, t, d.loop)
    const wind: readonly [number, number] = reach.wind ? blowing : [0, 0], level = reach.wind ? now.wind : 0
    // seen from a room, the wind still blows what stands outside its opening
    const out = this.scene.outdoors, gust = reach.falls === 'outdoors' ? { wind: blowing, level: now.wind } : { wind, level }
    const outside = (x: number, z: number) => (reach.falls === 'everywhere' ? true : reach.falls === 'outdoors' && !!out && Math.abs(x - out.at[0]) <= out.half && Math.abs(z - out.at[1]) <= out.half)
    if (posing && d.blow) {
      if (reach.falls === 'outdoors' && gust.level > 0 && this.outdoor.length) {
        // blown once by the wind outside, for the bones that stand out there, and once in the room's calm for the rest
        const r = sk.rotation.slice(), o = sk.offset.slice(), z = sk.size.slice()
        d.blow(sk, t, gust.wind, undefined, gust.level)
        const br = sk.rotation.slice(), bo = sk.offset.slice(), bz = sk.size.slice()
        sk.rotation.set(r); sk.offset.set(o); sk.size.set(z)
        d.blow(sk, t, wind, undefined, level)
        for (const b of this.outdoor) {
          for (let k = 0; k < 4; k++) sk.rotation[b * 4 + k] = br[b * 4 + k]
          for (let k = 0; k < 3; k++) sk.offset[b * 3 + k] = bo[b * 3 + k]
          sk.size[b] = bz[b]
        }
      } else d.blow(sk, t, wind, undefined, level)
    }
    const cover = Math.max(now.clouds, this.own)
    const facts: StepFacts = { wind, level, cover, frame: f, gust, outside }
    showHeavens(sk.size, this.heavens, cover)
    // the sky effect is out at night under a clear enough sky, and goes with the stars as cloud comes over
    this.out = effect ? effectOut(nightOf(d.skyAt?.(t) ?? [d.sky[0], d.sky[1]]), cover) : 0
    effect?.pose(t, this.out)
    this.beams?.show(cover, t)
    // a room's walls on the side the view looks in from are taken away, as a dollhouse's are
    if (posing) d.cutAway?.(sk, f.eye)
    o.steps?.posed?.(sk, t, facts)
    // the wind's turns and the sky's sizes come after the scene's pose worked the bones out
    if (posing) sk.update()
    // what floats rides the water as it stands at this moment: a boat or a buoy rocks on the waves that pass
    if (o.floats && posing) pond?.ride(sk, t)
    // an export is the scene's own loop: no pokes
    if (o.pokes && !f.held) this.pokes.apply(sk, f.wall)
    o.steps?.worked?.(sk, t, facts)
    // snow lying rides what it lies on: a swaying crown, a turning sail, a boat on the waves
    if (fall) { const on = f.carrier ? f.carrier(facts) : sk; if (on) fall.follow(on) }
    // each fire as it stands at this moment, and its light as bright as it burns (wind leans it and blows it out, rain
    // damps it and puts it out: by the wall clock, as snow lies; all at once off screen and in an export)
    if (flames) {
      const dt = Math.min(0.25, Math.max(0, f.wall - this.fireClock))
      this.fireClock = f.wall
      flames.under(reach.answers ? f.target : CLEAR, f.offscreen || f.held ? Infinity : dt)
      flames.show(t, f.eye as [number, number, number])
      host.reshape(flames.actor)
    }
    if (o.lights) this.light(t, f.glow, host, f.shadows)
  }

  /** The clouds as they stand just now, for a host that draws them itself (`cloudsDrawn`). Nothing where none are out. `calm` leaves a storm's lightning out of them. */
  clouds(calm = false): CloudSky | undefined { return this.moment && this.weather?.clouds(this.moment.t, this.moment.sky, { ...this.moment, calm }) }

  /**
   * What falls just now and the wind that carries it, for a host that simulates it itself (`fallsDrawn`). Nothing where
   * there is no weather. Where a loop must join (`held`, `offscreen`) it says so, with the loop and its wind, so the host
   * can make what falls join too.
   */
  falling() { return this.moment && this.weather?.falling(this.moment.t, this.moment.sky, this.moment) }

  /**
   * The aurora as it stands just now, for a host that draws it itself (`effectDrawn`): each curtain's foot and brightness
   * round the sky, how much of it is out and the share of its loop gone by. Nothing where there is no aurora.
   */
  aurora(): { rows: Float32Array; out: number; share: number } | undefined {
    const c = this.out > 0 ? this.effect?.curtains() : undefined
    return c && { ...c, out: this.out }
  }

  /** The meteors in the sky just now, for a host that draws them itself (`effectDrawn`), with how much of the shower is out. Nothing where there is no shower. */
  meteors(): { streaks: Float32Array; count: number; out: number } | undefined {
    const m = this.out > 0 ? this.effect?.streaks() : undefined
    return m && { ...m, out: this.out }
  }

  /** The light the sky effect throws just now, for a page that gathers the lights itself. */
  effectLights(): PointLight[] { return this.effect?.lights(this.out) ?? [] }

  /** Sets the scene's lights for a time and a Glow setting: its own, its fires' as bright as they burn, the sky effect's. */
  light(t: number, glow: number, host: PlayerHost, shadows = false) {
    const d = this.dressed, lit = d.lights(t, shadows)
    const lights = castBy([...(this.fire ? this.fire.shine(lit, t) : lit), ...(this.effect?.lights(this.out) ?? [])], glowGain(glow, d.finish.glow)), ambient = d.ambientAt?.(t) ?? d.ambient ?? 1
    host.setLights(lights, ambient)
    this.shone = { lights, ambient }
  }

  /** Puts the cut's own colors back where caustics were laid on them: when the player is done with it. */
  release() { this.glint?.caustics.restore() }

  /** Shapes and colors the water's surface for a time, an eye and the last picture of what it mirrors: after a pose, a turn of the view, or a new picture in the mirror. */
  wet(t: number, eye: readonly [number, number, number], host: PlayerHost, mirror: MirrorImage | null = null) {
    const pond = this.water
    if (!pond) return
    if (!this.drawsSurface) pond.at(t)
    else { pond.show(t, eye as [number, number, number], { mirror }); host.reshape(pond.surface) }
    if (pond.spray) host.reshape(pond.spray)
    const g = this.glint
    if (g && this.shone && host.recolor) {
      g.caustics.cast(pond.water.h, this.shone.lights, this.shone.ambient)
      host.recolor(g.actor, g.caustics.from, g.caustics.to)
    }
  }
}
