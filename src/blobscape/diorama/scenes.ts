import { exposureOf, type Exposure } from '../../splat-engine/setting.ts'
import type { Orbit } from '../../splat-core/view.ts'
import type { PixelLook, Rgb } from '../../splat-core/pixel.ts'
import type { Built } from '../../splat-engine/body.ts'
import type { PointLight } from '../../splat-engine/engine.ts'
import type { Bone, Skeleton } from '../../splat-engine/rig.ts'
import { compileScene, litFor, type SceneDoc } from '../../splat-engine/sceneDoc.ts'
import type { HeavensDoc } from '../../splat-engine/heavens.ts'
import { paletteAt, timeOf, type TimeId } from '../timeOfDay.ts'
import { SceneWater } from '../../splat-engine/sceneWater.ts'
import { SceneFire } from '../../splat-engine/sceneFire.ts'
import { SceneBeams } from '../../splat-engine/sunbeams.ts'
import { DEFAULT_LIGHT, buildVoxels } from '../../splat-engine/voxel.ts'
import * as meadow from '../fourways/meadow/build.ts'
import { CAMPFIRE, CAMPFIRE_PROJECT } from './scenes/campfire.ts'
import { BEE, BEE_PROJECT } from './scenes/bee.ts'
import { DRAGON_PROJECT } from '../props/cave.ts'
import { HAND, HAND_PROJECT } from './scenes/hand.ts'
import { ISLES, ISLES_PROJECT } from './scenes/isles.ts'
import { OCTOPUS, OCTOPUS_PROJECT } from './scenes/octopus.ts'
import { OWL, OWL_PROJECT } from './scenes/owl.ts'
import { REEF, REEF_PROJECT } from './scenes/reef.ts'
import { CROC, CROC_PROJECT } from './scenes/croc.ts'
import { GROVE, GROVE_PROJECT } from './scenes/grove.ts'
import { HARVEST, HARVEST_PROJECT } from './scenes/harvest.ts'
import { CORNUCOPIA_PROJECT } from '../props/cornucopia.ts'
import { LIVING_ROOM_PROJECT } from '../props/livingroom.ts'
import { CANAL_PROJECT } from '../props/canal.ts'
import { STREET_PROJECT } from '../props/street.ts'
import { JUNGLE_PROJECT } from '../props/jungle.ts'
import { MAKER_PROJECT } from '../props/maker.ts'
import { LAB, LAB_PROJECT } from './scenes/lab.ts'
import { HUT, HUT_PROJECT } from './scenes/hut.ts'
import { SNAIL, SNAIL_PROJECT } from './scenes/snail.ts'
import { SPIDER, SPIDER_PROJECT } from './scenes/spider.ts'
import { WINDOW, WINDOW_PROJECT } from './scenes/window.ts'
import { WINDMILL, WINDMILL_PROJECT } from './scenes/windmill.ts'
import { RUIN, RUIN_PROJECT } from './scenes/ruin.ts'
import { CAVE, CAVE_PROJECT } from './scenes/cave.ts'
import { CANYON, CANYON_PROJECT } from './scenes/canyon.ts'
import { CABIN, CABIN_PROJECT } from './scenes/cabin.ts'
import { KOI_PROJECT } from './scenes/koi.ts'
import { FIREPLACE_PROJECT, ORNAMENT_PROJECT, PRESENTS_PROJECT, SANTA_PROJECT, SLEIGH_PROJECT, SNOWFLAKE_PROJECT, SNOWMAN_PROJECT, TREE_PROJECT } from '../props/christmas.ts'
import { madeProp, madeTags } from '../props/index.ts'
import { composeScene } from '../../splat-engine/compose.ts'
import type { SceneProject } from '../../splat-engine/project.ts'
import type { SkyEffectId } from '../../splat-engine/skyEffects.ts'
import type { WeatherId } from '../../splat-engine/skyRecipes.ts'
import { HENGE, HENGE_PROJECT } from './scenes/henge.ts'
import { WHALES, WHALES_PROJECT } from './scenes/whales.ts'
import { TURKEY, TURKEY_PROJECT } from './scenes/turkey.ts'
import { FISHING } from './scenes/fishing.ts'
import { LIGHTHOUSE as LIGHTHOUSE_DOC, LIGHTHOUSE_PROJECT } from './scenes/lighthouse.ts'
import { ambientAt, lightsAt, poseFishing, skyAt } from './fishing.ts'

/** A scene Diorama can show: how to build it, move it and light it, and how it asks to be drawn. */
export interface Diorama {
  id: string
  label: string
  /**
   * The land and library props it is made of, for a scene written that way (docs/scenes-from-props.md): its
   * description is made from them (`composeScene`), and Scene Creator opens it as these pieces.
   */
  project?: SceneProject
  /** The shared weather it starts under (skyRecipes.ts `WEATHERS`), where it has one: the koi pond's light rain. */
  weather?: WeatherId
  /**
   * The shared sky effect it starts with (skyEffects.ts `SKY_EFFECTS`), where it has one: the lantern grove's aurora.
   * Laid behind the scene, never cut into it, and out only at night under a clear enough sky.
   */
  skyEffect?: SkyEffectId
  /** False where the weather's clouds start left out, its rain and snow falling in from over the picture (the koi pond's tree and bamboo stand nearly into them). */
  overhead?: boolean
  /**
   * True where the scene as written is a day (the koi pond's gray afternoon): what waits for the night (its shared moon
   * and stars) is out until a night is picked, while its lamps stay lit as written.
   */
  byDay?: boolean
  /** The time of day it is set in when none is picked, for a scene that has no good look as written (the lighthouse, whose lamp hardly shows with everything lit): the new page then offers no "Scene's own". */
  startsAt?: TimeId
  /**
   * True for a scene out in space (its land tagged `space`; the space whales, Matt 2026-11-22) or inside a room (tagged
   * `indoor`; the fireplace): it keeps its own sky or has none, so Diorama offers it no time of day and no weather.
   */
  space?: boolean
  /** How the sky reaches it (splat-engine/setting.ts): what of time, weather, wind and sky effects a page offers, and what the scene player lets through. */
  exposure?: Exposure
  /** True for a scene inside a room (its land tagged `indoor`), so the page can say why there is no weather. */
  indoor?: boolean
  /**
   * Takes away the walls marked `cutaway` that stand between the eye and the room (`CompiledScene.cutAway`), so a room
   * is seen into as a dollhouse is: the poser calls it after the pose, before the skeleton is updated.
   */
  cutAway?: (sk: Skeleton, eye: readonly [number, number, number]) => void
  /**
   * For a room with a window (`SceneDoc.outdoors`): the square of outdoors seen through it, where the weather falls
   * and lies. Such a room keeps its time of day and weather.
   */
  outdoors?: SceneDoc['outdoors']
  /** For the view's label: what is in the picture. */
  about: string
  /** Seconds before it repeats. */
  loop: number
  /** Its own palette, and what to call it. */
  palette: { label: string; colors: Rgb[] }
  sky: NonNullable<PixelLook['sky']>
  /** How it starts out: the Finish controls. */
  /** The finish the scene asks for; the art-pixel effects (`bands`, `heat`, `selout`, `cycle`) are as `PixelLook` has them. */
  finish: { dither: number; glow: number; outline: boolean; edges: boolean; sky: boolean; steps: boolean; bands?: number; heat?: number; selout?: boolean; cycle?: PixelLook['cycle'] }
  views: { id: string; label: string; orbit: Orbit }[]
  /** Degrees the view rocks to either side while it plays, once a loop. */
  swing: number
  /** Cuts the scene. With `steps` (a palette), it is painted in steps of that palette as it is cut. */
  make(spacing: number, steps?: Rgb[]): Built
  pose(sk: Skeleton, t: number): void
  /** After `pose`: blows the scene's own rain, snow and leaves and turns its sails by a wind of the moment, `level` its level (`CompiledScene.blow`), where it has any. */
  blow?(sk: Skeleton, t: number, wind: readonly [number, number], wrap?: { at: readonly [number, number]; half: number }, level?: number): void
  /** Its live lights `t` seconds in. `shadows` says whether one that can cast shadows should (the page asks only where the GPU works them out). */
  lights(t: number, shadows?: boolean): PointLight[]
  /** How much of its painted color everything keeps before its lights are added: 1 where left out, less for a scene lit mostly live. */
  ambient?: number | readonly [number, number, number]
  /** The same, for a scene whose light changes as it plays (day turning to night): a share or a color, `t` seconds in. It is used in place of `ambient`. */
  ambientAt?: (t: number) => number | [number, number, number]
  /** The sky `t` seconds in, top and bottom, for a scene whose sky changes as it plays: used in place of `sky`, with its reach. */
  skyAt?: (t: number) => [Rgb, Rgb]
  /** How dark what stands in a casting light's way makes it, for a scene whose lights cast shadows: the engine's own where left out. */
  shadowDensity?: number
  /** Distance haze: its color (linear) and where it starts and would be total, in units past the view's target. */
  haze?: { color: [number, number, number]; from: number; to: number }
  /** The same, for a scene whose air changes (weather laid over it, diorama/weather.ts), seen from `distance`: used in place of `haze`. */
  hazeAt?: (distance: number) => { color: [number, number, number]; from: number; to: number } | undefined
  /** Its moon, sun, stars and own clouds from the shared recipes (splat-engine/heavens.ts): the clouds are drawn with the weather's (diorama/weather.ts). */
  heavens?: HeavensDoc
  /** The height of what stays put under (x, z), looking down from `top` (`bottom` where nothing is): what weather laid over the scene lands on. */
  ground?: (x: number, z: number, top: number, bottom: number) => number
  /** Where snow lies, on moving things too, with the bone that carries it (`CompiledScene.lying`): snow lying rides it. */
  lying?: (x: number, z: number, top: number, bottom: number) => { y: number; bone: number }
  /** The scene's bones as compiled, which `lying` numbers. */
  bones?: readonly Bone[]
  /** Parts (by their place in the list) that meet others by design: the check for parts passing through each other lets them. */
  touching?: number[]
  /** How big its description is, in bytes, written out as JSON: only for a scene that is data alone. */
  bytes?: number
  /** Which way its baked sun lies (a direction toward it, in the world), for the rim of light pixel art picks out: none for a scene with no sun. */
  sun?: readonly [number, number, number]
  /** How much light its baked shade keeps (the description's ambient share): pixel art shaded a pixel at a time shades by as much. */
  shade?: number
  /** Its description, for a scene that is one: what Scene Creator splits by the props it marks. */
  doc?: SceneDoc
  /** How many moves its description lists. */
  moves?: number
  /** How many parts its description lists: specks and mist in the air are not counted. */
  parts?: number
  /**
   * Its water, for a scene that has some: one loop of ripples worked out the first time it is asked for (it takes a
   * moment), then kept. The page draws its `surface` with the scene and shows it for each moment.
   */
  water?: () => SceneWater
  /**
   * Its fires, for a scene that has some burning: one loop of each worked out the first time it is asked for, then
   * kept. The page draws its `actor` with the scene, shows it for each moment and has it `shine` on the scene's lights.
   */
  fire?: () => SceneFire
  /** Its beams of light seen in the air (sunlight through a window), for a scene that has some shining: made the first time asked for. */
  beams?: () => SceneBeams
  /**
   * The scene at a time of day, where a page sets one (timeOfDay.ts): under that time's sky and light, in a palette
   * that has its colors as that light leaves them, with its lamps, lit windows and fires lit only in the dark (those
   * the description says wait for it) and its sun only by day. Every style draws it. Left out for a scene that is not
   * a description alone.
   */
  timed?: (time: TimeId, lamps?: 'always') => Diorama
  /** For a scene `timed` made: the description it is cut from, with its lamps lit or out and what is gone by that time left out (`doc` stays the scene's own). */
  cutFrom?: SceneDoc
  /** For a scene `timed` made: the scene it is a time of day of. */
  of?: Diorama
  /** For a scene `timed` made: which time of day it is. */
  at?: TimeId
}

/** A described scene with some of it replaced, at every time of day (`make` is called when the list is put together, so `described` is defined by then). */
function withOver(make: () => Diorama, over: Partial<Diorama>): Diorama {
  const d = make()
  const out: Diorama = { ...d, ...over }
  const kept = new Map<Diorama, Diorama>()
  if (d.timed) out.timed = (time, lamps) => {
    const t = d.timed!(time, lamps)
    let k = kept.get(t)
    if (!k) kept.set(t, (k = { ...t, ...over, timed: out.timed, of: out }))
    return k
  }
  return out
}

/** The scene a page picked, whatever time of day of it is showing. */
export const sceneOf = (d: Diorama): Diorama => d.of ?? d

/** The name of the palette chosen for a scene, on its chip. */
const OWN_PALETTE = 'Made for it'

/** The lighthouse, the first scene, keeps its own five views and does not rock. */
const LIGHTHOUSE: Diorama = withOver(
  () => described('lighthouse', LIGHTHOUSE_DOC, 'A lighthouse and a cottage on a rock in the sea at dusk, with a turning lamp, pines, a jetty, a small boat, gulls and clouds', { project: LIGHTHOUSE_PROJECT, startsAt: 'night' }),
  { views: [
    { id: 'shore', label: 'From the shore', orbit: { target: [0.05, 0.84, 0.05], distance: 3.7, azimuth: 28, elevation: 10 } },
    { id: 'above', label: 'From above', orbit: { target: [0, 0.6, 0], distance: 5.2, azimuth: 40, elevation: 38 } },
    { id: 'lamp', label: 'The lamp', orbit: { target: [0.05, 1.35, -0.05], distance: 2.0, azimuth: 20, elevation: 6 } },
    { id: 'cottage', label: 'The cottage', orbit: { target: [-0.3, 0.4, 0.15], distance: 2.0, azimuth: 10, elevation: 14 } },
    { id: 'boat', label: 'The boat', orbit: { target: [0.82, 0.2, 0.65], distance: 2.0, azimuth: 55, elevation: 16 } },
  ],
  },
)

const night = (palette: Rgb[]): [Rgb, Rgb] => {
  const dark = [...palette].sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]))
  return dark.length > 1 ? [dark[0], dark[1]] : [[9, 13, 32], [60, 94, 164]]
}

/** A scene written as a description (splat-engine/sceneDoc.ts), made ready for the page. */
/** What the page calls the palette a scene was made with. */

/**
 * A described scene made ready for the page. `sun` is the way toward the sun its windows' beams are worked out for
 * (sunbeams.ts): the description's own light when left out, none for `null` (a time of day with no sun up).
 */
export function described(id: string, doc: SceneDoc, about: string, more: Pick<Diorama, 'project' | 'weather' | 'overhead' | 'byDay' | 'skyEffect' | 'startsAt'> = {}, sun?: readonly number[] | null): Diorama {
  // a scene written as a day keeps its lamps as written but has no moon or stars out ('always' never lights the night's)
  const c = compileScene(more.byDay ? litFor(doc, false, 'always') : doc)
  let pond: SceneWater | undefined
  let flames: SceneFire | undefined
  let rays: SceneBeams | undefined
  const times = new Map<string, Diorama>()
  const landTags = more.project ? (typeof more.project.land === 'string' ? madeTags(more.project.land) : more.project.land.doc.tags) : doc.tags
  // where it is, and so how the sky reaches it (setting.ts): the one table every page and the scene player ask
  const reach = exposureOf(doc, landTags)
  const indoor = reach.kind === 'enclosed' || reach.kind === 'sheltered'
  // nothing of the sky to set: no time of day and no weather (a place shut in, or out in space)
  const space = !reach.time && !reach.weather
  const self: Diorama = {
    ...more,
    space,
    indoor,
    exposure: reach,
    outdoors: doc.outdoors,
    id,
    label: c.name,
    about,
    doc,
    bytes: new TextEncoder().encode(JSON.stringify(doc)).length,
    moves: doc.moves?.length ?? 0,
    parts: doc.parts.length,
    touching: c.touching,
    loop: c.loop,
    palette: { label: OWN_PALETTE, colors: c.palette },
    // with no sky of its own, the switch gives it a night made of its two darkest colors
    sky: c.look.sky ?? night(c.palette),
    finish: { dither: c.look.dither, glow: c.look.glow, outline: !!c.look.outline, edges: !!c.look.edges, sky: !!c.look.sky, steps: c.steps, bands: c.look.bands, heat: c.look.heat?.pixels, selout: c.look.selout, cycle: c.look.cycle },
    views: [
      { id: 'start', label: 'From the front', orbit: c.orbit },
      { id: 'above', label: 'From above', orbit: { ...c.orbit, elevation: 40, distance: c.orbit.distance * 1.25 } },
      { id: 'close', label: 'Close up', orbit: { ...c.orbit, target: [c.orbit.target[0], c.orbit.target[1] * 0.6, c.orbit.target[2]], distance: c.orbit.distance * 0.55 } },
    ],
    swing: c.swing,
    sun: doc.light?.from ?? DEFAULT_LIGHT.dir,
    ...((doc.bones ?? []).some((b) => b.cutaway) ? { cutAway: (sk: Skeleton, eye: readonly [number, number, number]) => c.cutAway(sk, eye, c.orbit.target) } : {}),
    shade: doc.light?.ambient ?? DEFAULT_LIGHT.ambient,
    make: (spacing, steps) => {
      const built = buildVoxels(c.spec(spacing, steps))
      const empty = c.empty(built)
      if (empty.length) console.warn(`${c.name}: parts ${empty.join(', ')} have no blobs at this detail`)
      return built
    },
    pose: c.pose,
    blow: c.blow,
    lights: c.lights,
    haze: c.haze,
    ground: c.ground,
    lying: c.lying,
    bones: c.bones,
    heavens: doc.heavens,
    water: c.water ? () => (pond ??= new SceneWater(c)) : undefined,
    fire: c.fires.length ? () => (flames ??= new SceneFire(c)) : undefined,
    beams: c.beams.length || c.windows.length ? () => (rays ??= new SceneBeams(c.beams, { windows: c.windows, sun: sun === null ? undefined : [...(sun ?? doc.light?.from ?? DEFAULT_LIGHT.dir)] as [number, number, number], loop: c.loop, ground: c.ground })) : undefined,
    // `lamps` 'always' is a day too gloomy for lamps to stay out (a storm, skyRecipes.ts `gloomy`): what waits for the dark is lit
    timed: (when, lamps) => {
      const key = `${when}|${lamps ?? ''}`
      let d = times.get(key)
      if (!d) {
        const time = timeOf(when)
        // the time changes the sky, the light and what is lit, never what the scene is: its description and size stay its own
        const lit = litFor(doc, time.dark, lamps ?? doc.lamps)
        // at night what glows only to keep its own color (a cloud, a flower, a gull: no `lit`) takes the night's light like the rest
        const parts = time.dark ? lit.parts.map((p) => (p.glow && !p.lit ? { ...p, glow: undefined, laid: true } : p)) : lit.parts
        const at: SceneDoc = { ...lit, parts, sky: time.sky, skyReach: undefined }
        const t = described(id, at, about, { ...more, byDay: undefined }, time.sunWay ?? null)
        // its clouds keep their own color by night only as the scene was written; set at night they take the night's light
        const clouds = doc.heavens?.clouds
        const heavens = doc.heavens && { ...doc.heavens, clouds: clouds && { ...clouds, glow: clouds.glow && !time.dark } }
        d = { ...t, doc, cutFrom: at, heavens, bytes: self.bytes, ambient: time.light, palette: { label: OWN_PALETTE, colors: paletteAt(t.palette.colors, time) }, timed: self.timed, of: self, at: when }
        times.set(key, d)
      }
      return d
    },
  }
  // out in space or inside a room there is no morning or night to set it in
  if (!reach.time) self.timed = undefined
  return self
}

/**
 * The fox and wisp of One Scene, Four Ways (fourways/meadow/): not a description alone, because a description cannot
 * yet hold a furred creature or grass. Its turf, stone and sky are one; the fox and the blades are joined on.
 */
const FOX_MEADOW: Diorama = {
  id: 'meadow',
  label: meadow.SCENE.name,
  about: 'A fox with a full coat of fur trotting a ring through tall swaying grass round a standing stone at night, while a wisp of light circles it and throws moving shadows',
  loop: meadow.LOOP,
  palette: { label: OWN_PALETTE, colors: meadow.SCENE.palette },
  sky: meadow.SCENE.look.sky ?? night(meadow.SCENE.palette),
  finish: { dither: meadow.SCENE.look.dither, glow: meadow.SCENE.look.glow, outline: !!meadow.SCENE.look.outline, edges: !!meadow.SCENE.look.edges, sky: !!meadow.SCENE.look.sky, steps: false },
  views: [
    { id: 'start', label: 'From the front', orbit: meadow.SCENE.orbit },
    { id: 'above', label: 'From above', orbit: { ...meadow.SCENE.orbit, elevation: 40, distance: meadow.SCENE.orbit.distance * 1.25 } },
    { id: 'close', label: 'Close up', orbit: { ...meadow.SCENE.orbit, target: [0, 0.3, 0.6], distance: meadow.SCENE.orbit.distance * 0.55 } },
  ],
  swing: 0,
  make: (spacing) => { const s = meadow.sharesAt(spacing); return meadow.buildMeadow(spacing, s.fox, s.blades) },
  pose: meadow.poseMeadowBones,
  lights: (t, shadows = false) => meadow.lightsAt(t, 1, shadows),
  ambient: meadow.AMBIENT,
  shadowDensity: 0.5,
  haze: meadow.SCENE.haze,
  // the fox wades through the grass and its paws press into the turf
  touching: [meadow.SCENE_PARTS, meadow.SCENE_PARTS + 1],
}

/**
 * The boy fishing the moon and the sun out of a cloud: its island, boy and clouds are a description (scenes/fishing.ts),
 * but its story is told in order, which a description's repeating moves can't do, so it is posed by diorama/fishing.ts,
 * which also turns the sky and the light from day to night and back.
 */
const SKY_FISHING: Diorama = (() => {
  const d = described('fishing', FISHING, 'A boy on the edge of a floating island casts his fishing line into a cloud, feels two tugs, and hauls up the moon, flinging it over his head into the sky as the sun sinks and the day turns to a starry night; then he casts again and pulls up the sun, and the day comes back')
  const base = d.pose
  return { ...d, pose: (sk, t) => poseFishing(sk, t, base), lights: (t) => lightsAt(t), ambientAt, skyAt, timed: undefined }
})()

export const DIORAMAS: Diorama[] = [
  LIGHTHOUSE,
  described('campfire', CAMPFIRE, 'A camp in a clearing among pines at night, with a flickering fire throwing sparks, a tent, a lantern, fireflies and the moon', { project: CAMPFIRE_PROJECT }),
  described('dragon', composeScene(DRAGON_PROJECT, madeProp), 'A red dragon bent over a pool of lava in a dark cave, its claws on the rim, its neck swaying, its head turning, its jaw opening and its wings shifting; the lava wells up, crusts over into glowing plates and bubbles, and embers rise', { project: DRAGON_PROJECT }),
  described('bee', BEE, 'A giant bee hovering at a pink flower in a forest clearing, with fluttering pale wings, little bees, butterflies, mushrooms, ferns and drifting pollen', { project: BEE_PROJECT }),
  described('hand', HAND, 'A giant sandstone hand rising from a desert ruin at dusk, holding a glowing blue crystal that turns and bobs, with slowly curling fingers, broken columns, cacti and drifting fireflies', { project: HAND_PROJECT }),
  described('reef', REEF, 'A giant jellyfish beating slowly over a coral reef, trailing swaying arms, with branching corals, seaweed, circling fish and rising bubbles', { project: REEF_PROJECT }),
  described('octopus', OCTOPUS, 'A purple octopus riding a bell buoy through a storm at night, holding up a glowing lantern in one arm while its other arms curl and the bell swings, in falling rain', { project: OCTOPUS_PROJECT, weather: 'light-rain', overhead: false }),
  described('owl', OWL, 'A great owl in a starry wizard hat perched on a stump, turning its head to watch a cauldron of glowing pink potion that stirs itself over a fire, among candles, bottles, books and mushrooms', { project: OWL_PROJECT }),
  described('isles', ISLES, 'Snowy islands of rock adrift in a night sky, joined by rope bridges: a cabin with lit windows and a smoking chimney among pines, a frozen waterfall, a crown of glowing ice crystals, a beacon, and falling snow', { project: ISLES_PROJECT, weather: 'snow', overhead: false }),
  described('harvest', HARVEST, 'A pumpkin patch under a huge moon, kept by a scarecrow with a carved pumpkin head and a lantern, with crows on its arm, a wind pump turning behind, corn and drifting leaves.', { project: HARVEST_PROJECT }),
  described('cornucopia', composeScene(CORNUCOPIA_PROJECT, madeProp), 'A giant woven cornucopia on an autumn green on a golden afternoon, spilling pumpkins, squash, gourds, apples, pears and grapes, with wheat and corn standing out of its mouth; a squirrel scurries in to nibble an acorn, a cardinal flutters down to peck the grapes, and a fox trots out to sniff the gourds and nudge one, each looking it over before it goes', { project: CORNUCOPIA_PROJECT, byDay: true }),
  described('living-room', composeScene(LIVING_ROOM_PROJECT, madeProp), 'A cozy log cabin living room seen as a dollhouse, its near walls taken away as the view turns: two bookshelves crowded with books, a stone fireplace with a fire going and candles on its mantel, a rocking chair rocking on its runners, a golden dog asleep on the braided rug, a red sofa and a coffee table set for tea, a blue bird in a brass cage on a stand, framed pictures, and a big curtained window onto pines outside, where the weather falls, with sunbeams through it onto the floor by day', { project: LIVING_ROOM_PROJECT, byDay: true }),
  described('maker', composeScene(MAKER_PROJECT, madeProp), 'A world in the making, seen from above as its maker sees it: a round world floating among the stars, half meadow, lake and village and half bare clay ruled with chalk, where a cottage frame waits for walls, clay trees wait for color, a deer of light gathers out of motes and rocks rise out of the void to the ragged edge; a great paintbrush hangs over the line between, painting grass and flowers as it sways, the river pours off the edge as a waterfall into a cloud of spray, and a brass orrery carries a little sun and moon round it all, their light going round with them', { project: MAKER_PROJECT }),
  described('canal', composeScene(CANAL_PROJECT, madeProp), 'A canal corner at night: lamplight thrown off the slow-moving water runs in bright moving lines over old stone quays, stained and green below the tide mark, and under a humped footbridge hung with ivy; a tall house rises from the water with flowers and ivy trembling on its balcony, a lit window and smoke curling from its chimney, a shop window glows on the far quay and a rowing boat rocks at its mooring', { project: CANAL_PROJECT }),
  described('rainy-street', composeScene(STREET_PROJECT, madeProp), 'A rainy back street at night: a hot-pink neon sign floods a block wall, a doorway under a tin awning and a woman on a bench with her phone, a boxy sedan waits at the red curb under a street lamp, rain rings the puddles that mirror the sign, and a wagon drives through with its headlights on', { project: STREET_PROJECT, weather: 'heavy-rain', overhead: false, startsAt: 'night' }),
  described('jungle-box', composeScene(JUNGLE_PROJECT, madeProp), 'A blue police-style box stands in a steaming prehistoric jungle under giant trees and tree ferns, a volcano smoking far off: its door swings open, a lanky traveler in a brown pinstripe suit and trainers leans out with a glowing pen torch, and his head turns to follow two small dinosaurs strutting past along a muddy trail, while a giant dragonfly circles and a pterosaur glides overhead', { project: JUNGLE_PROJECT }),
  described('lab', LAB, 'A laboratory at night where sprouts grow in three tall jars of glowing liquid, with rising bubbles, a steaming flask, blinking dials, a swaying lamp and a cat keeping watch.', { project: LAB_PROJECT }),
  described('croc', CROC, 'A crocodile basking on a sandbar in a sunny pond, yawning, with flowers growing along its back, a small bird riding on it and butterflies overhead.', { project: CROC_PROJECT }),
  described('grove', GROVE, 'A grove of birches in the snow at night, their faces lit from inside like lanterns, with paper lamps on the branches, a fox asleep below and ribbons of light in the sky.', { project: GROVE_PROJECT, weather: 'snow', overhead: false, skyEffect: 'aurora' }),
  described('hut', HUT, 'A fishing hut on stilts over a mangrove lagoon at dawn, with a lantern, drying nets, a rowing boat, and a heron in the shallows.', { project: HUT_PROJECT }),
  described('window', WINDOW, 'A round stained glass window with turning rings of panes, in the last wall of a ruined library at sunrise, with shelves, piles of books and a tree grown over the wall.', { project: WINDOW_PROJECT }),
  described('spider', SPIDER, 'A wind-up brass spider with a lantern for a body, on its web between two bare trees, with moths circling the light.', { project: SPIDER_PROJECT }),
  described('snail', SNAIL, 'A giant snail whose shell is a little house, with lit windows, a smoking chimney, a deck with a flag and a swinging lantern, inching through a wood of tall glowing mushrooms with ferns and fireflies', { project: SNAIL_PROJECT }),
  described('windmill', WINDMILL, 'A windmill on a farm by day, with turning sails, sheep, a duck on a pond, a wheat field, trees, clouds and birds', { project: WINDMILL_PROJECT }),
  described('ruin', RUIN, 'A ruined chapel at dusk in autumn: an arcade of pointed arches broken along its top, brick walls fallen in places with their bricks at their feet, worn steps, a leaning fence, a maple and a lantern', { project: RUIN_PROJECT }),
  described('cave', CAVE, 'An ice cave cut open at night, with icicles along its broken roof, stalactites joining stalagmites, flowstone, basalt columns stepping into a still pool, a geode broken open and glowing crystals, one growing as you watch', { project: CAVE_PROJECT }),
  described('canyon', CANYON, 'A desert canyon at sunset worn by water, with banded cliffs and ledges, scree, a mesa, hoodoos, a natural arch, a dry stream bed of pebbles and cracked mud, saguaros, a gnarled tree, a ram skull with curled horns, old ribs, a fossil shell and a circling hawk', { project: CANYON_PROJECT }),
  described('cabin', CABIN, 'A log cabin snowed in on a winter night: snow falling and settling where it lands, drifts piled deep downwind of the cabin, rocks and fence, a path trodden to the gate, frost growing across the lit window, chimney smoke, a woodpile and a lantern', { project: CABIN_PROJECT, weather: 'snow', overhead: false }),
  described('koi', composeScene(KOI_PROJECT, madeProp), 'A koi pond in a moss garden on a rainy day: raindrops ring the water where they land, the rings cross and bounce off the banks and stepping stones, koi circle under the surface and leave wakes, and a tall stone lantern and a low snow-viewing lantern glow under a cherry tree in full bloom that sheds its petals, with bamboo, irises and lily pads', { project: KOI_PROJECT, weather: 'light-rain', overhead: false, byDay: true }),
  described('whales', WHALES, 'A pod of whales swimming through space, a mother and two calves with stars on their backs, their tails and flippers beating slowly, past a ringed planet and its moon, banks of nebula, a far sun, tumbling rocks and stardust streaming by', { project: WHALES_PROJECT }),
  described('turkey', TURKEY, 'A giant turkey chasing a cook in an apron and chef’s hat down a country road in the fall, past a rail fence, trees in fall color, pumpkins, a mailbox and a billboard, with dust at their heels, loose feathers and falling leaves', { project: TURKEY_PROJECT }),
  described('henge', HENGE, 'A ring of standing stones at night where a magic circle flares to life, sparks gather into a witch in a white robe and a tall white hat, who draws a wand, waves it once and vanishes in a shower of sparks', { project: HENGE_PROJECT }),
  described('christmas-tree', composeScene(TREE_PROJECT, madeProp), 'A Christmas tree on a snowy knoll at night, hung with garlands and baubles, its lights twinkling in turn under a gold star', { project: TREE_PROJECT }),
  described('ornament', composeScene(ORNAMENT_PROJECT, madeProp), 'A big striped Christmas ornament swinging gently from a candy cane hook on a snowy knoll at night', { project: ORNAMENT_PROJECT }),
  described('presents', composeScene(PRESENTS_PROJECT, madeProp), 'A Christmas tree on a snowy knoll with wrapped presents round its foot, red, green and blue with ribbons and bows, as snow falls', { project: PRESENTS_PROJECT, weather: 'snow', overhead: false }),
  described('sleigh', composeScene(SLEIGH_PROJECT, madeProp), 'A red sleigh with a sack of presents on a snowy knoll at night, two reindeer in harness before it nodding and pawing the snow, the leader\'s red nose glowing', { project: SLEIGH_PROJECT }),
  described('snowflake', composeScene(SNOWFLAKE_PROJECT, madeProp), 'A big six-armed snowflake turning slowly in the air over a snowy knoll at night, as snow falls', { project: SNOWFLAKE_PROJECT, weather: 'snow', overhead: false }),
  described('fireplace', composeScene(FIREPLACE_PROJECT, madeProp), 'A brick fireplace in a cozy room, its fire crackling under a mantel hung with three stockings, candles at either end, a garland and a wreath above', { project: FIREPLACE_PROJECT }),
  described('snowman', composeScene(SNOWMAN_PROJECT, madeProp), 'A big snowman on a snowy knoll at night in a black top hat with a red band, a carrot nose and a striped scarf, waving a stick arm as snow falls', { project: SNOWMAN_PROJECT, weather: 'snow', overhead: false }),
  described('santa', composeScene(SANTA_PROJECT, madeProp), 'Santa standing at ease on a snowy knoll at night in his red coat, belt and boots, breathing slowly and looking about, the bobble on his hat nodding', { project: SANTA_PROJECT }),
  FOX_MEADOW,
  SKY_FISHING,
]
