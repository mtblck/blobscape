import { auroraAt, auroraPower, runAurora, type AuroraRun } from './aurora.ts'
import { METEORS_MOST, METEOR_FLOATS, meteorsAt, runMeteors, type MeteorRun } from './meteors.ts'
import type { Orbit } from '../splat-core/orbit.ts'
import type { PixelLook, Rgb } from '../splat-core/pixel.ts'
import type { Actor, PointLight } from './engine.ts'
import type { HeavensDoc } from './heavens.ts'
import type { Exposure } from './setting.ts'
import type { Bone, Skeleton } from './rig.ts'
import { compileScene, type CompiledScene, type SceneDoc } from './sceneDoc.ts'
import type { SceneFire } from './sceneFire.ts'
import type { SceneWater } from './sceneWater.ts'
import { SceneWeather } from './sceneWeather.ts'
import { auroraLight, effectSpacing, skyEffectDoc, type SkyEffectId } from './skyEffects.ts'
import { hazeUnder, lightningAt, lightUnder, seaUnder, skyUnder, type SkyState } from './skyRecipes.ts'
import type { SceneBeams } from './sunbeams.ts'
import { buildVoxels } from './voxel.ts'

/**
 * A scene as something that plays: what a `ScenePlayer` (scenePlayer.ts) needs of it each frame, and nothing a page
 * shows about it (its name, its list of views, its statistics). A page's own scene type holds these fields and more.
 */
export interface PlayedScene {
  /** Seconds before everything repeats. */
  loop: number
  /** Its views, the first the one it starts in: weather and sky effects are placed by it. */
  views: { orbit: Orbit }[]
  /** Its backdrop, top and bottom, sRGB 0 to 255. */
  sky: NonNullable<PixelLook['sky']>
  /** How strongly its own description glows: the Glow setting is measured against it. */
  finish: { glow: number }
  /** Degrees the view rocks to either side once a loop (0 for none). */
  swing: number
  /** Poses its bones for a time in the loop. */
  pose(sk: Skeleton, t: number): void
  /** Blows what the wind moves, after the pose: what falls, what sways, what turns. */
  blow?(sk: Skeleton, t: number, wind: readonly [number, number], wrap?: { at: readonly [number, number]; half: number }, level?: number): void
  /** Its lights at a time; `shadows` asks for the ones that cast live shadows. */
  lights(t: number, shadows?: boolean): PointLight[]
  /** The light from all round: a share or a color (linear). */
  ambient?: number | readonly [number, number, number]
  /** The same by the time, for a scene whose light changes as it plays: used in place of `ambient`. */
  ambientAt?: (t: number) => number | [number, number, number]
  /** Its sky at a time, where it changes as the scene plays. */
  skyAt?: (t: number) => [Rgb, Rgb]
  /** How fast blobs in the way dim a live light. */
  shadowDensity?: number
  /** Its haze: its color (linear) and where it starts and would be total, in units past the view's target. */
  haze?: { color: [number, number, number]; from: number; to: number }
  /** Its haze seen from a distance, for a scene whose air changes (weather over it): used in place of `haze`. */
  hazeAt?: (distance: number) => { color: [number, number, number]; from: number; to: number } | undefined
  /** The shared moon, sun, stars and clouds it asks for. */
  heavens?: HeavensDoc
  /** The height of the still ground under a point, looking down from `top` (`bottom` where nothing is): what weather lands on. */
  ground?: (x: number, z: number, top: number, bottom: number) => number
  /** Where snow lies under a point, on moving things too, with the bone that carries it. */
  lying?: (x: number, z: number, top: number, bottom: number) => { y: number; bone: number }
  /** Its bones as compiled, which `lying` numbers. */
  bones?: readonly Bone[]
  /** The way to its sun. */
  sun?: readonly [number, number, number]
  /** A room's square of outdoors, where the weather falls. */
  outdoors?: SceneDoc['outdoors']
  /** How the sky reaches it (setting.ts): where weather falls, whether wind moves it, whether its fires and water answer the weather. Open when left out. */
  exposure?: Exposure
  /** Takes away what would hide the scene from where the eye stands. */
  cutAway?: (sk: Skeleton, eye: readonly [number, number, number]) => void
  /** Its water, made once when first asked. */
  water?: () => SceneWater
  /** Its fires, made once when first asked. */
  fire?: () => SceneFire
  /** Its sunbeams, made once when first asked. */
  beams?: () => SceneBeams
}

/** The engine's `SceneWeather` for a played scene: its rain, snow and clouds, made once and posed by time and sky. */
export class PlayedWeather extends SceneWeather {
  /** `overhead` false leaves the clouds out and starts what falls over the picture's top edge. */
  constructor(d: PlayedScene, options: { overhead?: boolean } = {}) {
    super({ loop: d.loop, view: d.views[0].orbit, heavens: d.heavens, ground: d.ground, lying: d.lying, bones: d.bones, water: d.water?.(), sun: d.sun, lights: d.lights(0), outdoors: d.outdoors }, options)
  }
}

type Light = number | readonly [number, number, number]
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)

/**
 * A scene as it stands under a sky that `sky()` gives for the moment: its light multiplied, its sky grayed and
 * darkened, lightning in both, and haze by the view's distance. Everything else is the scene's own, so it is drawn
 * as any scene whose sky and light change as it plays.
 */
export function underSky<T extends PlayedScene>(d: T, sky: () => SkyState, calm = false): T {
  const flash = (t: number, s: SkyState) => (s.lightning > 0 && !calm ? lightningAt(t, d.loop) : 0)
  // what is behind a scene under water is the water, which a storm over the surface darkens but does not gray
  const backdrop = d.exposure?.kind === 'underwater' ? seaUnder : skyUnder
  return {
    ...d,
    ambientAt: (t: number) => {
      const s = sky(), base: Light = d.ambientAt?.(t) ?? d.ambient ?? 1, l = lightUnder(s, flash(t, s))
      const b = typeof base === 'number' ? [base, base, base] : base
      return [b[0] * l[0], b[1] * l[1], b[2] * l[2]]
    },
    skyAt: (t: number) => {
      const s = sky(), [top, low] = d.skyAt?.(t) ?? d.sky, f = flash(t, s)
      return [backdrop(top, s, f), backdrop(low, s, f)]
    },
    hazeAt: (distance: number) => {
      const s = sky(), h = hazeUnder(s, distance)
      if (!h) return d.haze
      // the air is the color of the sky low down, so what is far fades into it
      const low = backdrop((d.skyAt?.(0) ?? d.sky)[1], s).map((v) => linear(v / 255)) as [number, number, number]
      return { color: low, from: Math.min(h.from, d.haze?.from ?? Infinity), to: Math.min(h.to, d.haze?.to ?? Infinity) }
    },
  }
}

/**
 * A sky effect laid behind a scene (skyEffects.ts has the recipes): an actor of its own beside the scene's, made once
 * a scene and effect, and shown by how much a night the sky is and how clear. The scene itself is never cut again for it.
 */
export class SceneSkyEffect {
  /** Which effect it is. */
  readonly id: SkyEffectId
  private readonly d: PlayedScene
  private readonly view: Orbit
  private c: CompiledScene | undefined
  private blobs: Actor | undefined
  private run: AuroraRun | undefined
  private rows: Float32Array | undefined
  private shower: MeteorRun | undefined
  private readonly flying = new Float32Array(METEORS_MOST * METEOR_FLOATS)
  private t = 0

  /** The effect `id` behind the scene `d`, placed by its first view. */
  constructor(d: PlayedScene, id: SkyEffectId) {
    this.id = id
    this.d = d
    this.view = d.views[0].orbit
  }

  /** The effect's blobs, to draw beside the scene's: cut when first asked for. */
  get actor(): Actor {
    if (!this.blobs) {
      this.c = compileScene(skyEffectDoc(this.id, this.view, this.d.loop), { puffs: false })
      this.blobs = buildVoxels(this.c.spec(effectSpacing(this.view))) as Actor
      // drawn as blocks, it stays soft blobs among the cubes, as falling weather does by default
      this.blobs.weather = true
    }
    return this.blobs
  }

  /** Poses it for `t` seconds with `out` of it showing (`effectOut`); its blobs only where they have been asked for. */
  pose(t: number, out: number) {
    this.t = t
    if (!this.blobs || !this.c) return
    const sk = this.blobs.skeleton
    this.c.pose(sk, t)
    if (out < 1) for (let b = 0; b < sk.size.length; b++) sk.size[b] *= out
    sk.update()
  }

  /**
   * The aurora simulated (aurora.ts) as it stands at the moment last posed: each curtain's foot and brightness round the
   * sky, and the share of the loop gone by. For a host that draws the aurora itself in place of its blobs; nothing for
   * another effect. The loop is played when first asked for.
   */
  curtains(): { rows: Float32Array; share: number } | undefined {
    if (this.id !== 'aurora') return undefined
    this.run ??= runAurora(this.d.loop)
    this.rows = auroraAt(this.run, this.t, this.rows)
    return { rows: this.rows, share: (((this.t / this.d.loop) % 1) + 1) % 1 }
  }

  /**
   * The meteor shower simulated (meteors.ts) as it stands at the moment last posed: the meteors in the sky, the
   * brightest first (`METEOR_FLOATS` numbers each), and how many. For a host that draws them itself; nothing for
   * another effect.
   */
  streaks(): { streaks: Float32Array; count: number } | undefined {
    if (this.id !== 'meteors') return undefined
    this.shower ??= runMeteors(this.d.loop)
    return { streaks: this.flying, count: meteorsAt(this.shower, this.t, this.flying) }
  }

  /** The light it throws onto the scene, if any: brighter and dimmer with a simulated aurora. */
  lights(out: number): PointLight[] {
    const l = this.id === 'aurora' ? auroraLight(this.view, out * (this.run ? auroraPower(this.run, this.t) : 1)) : undefined
    return l ? [l] : []
  }
}

/** The view `orbit`, rocked `swing` degrees to either side once every `loop` seconds, as it is at `t`. */
export const swung = (orbit: Orbit, swing: number, loop: number, t: number): Orbit => (swing ? { ...orbit, azimuth: orbit.azimuth + Math.sin((t / loop) * Math.PI * 2) * swing } : orbit)

/** Where the eye is for a view. */
export function eyeOf(o: Orbit): [number, number, number] {
  const a = (o.azimuth * Math.PI) / 180, e = (o.elevation * Math.PI) / 180
  return [o.target[0] + o.distance * Math.sin(a) * Math.cos(e), o.target[1] + o.distance * Math.sin(e), o.target[2] + o.distance * Math.cos(a) * Math.cos(e)]
}
