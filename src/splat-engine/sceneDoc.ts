import { SCENE_SETTINGS, type SceneSetting } from './setting.ts'
import type { Vec3 } from '../splat-core/blobs.ts'
import type { Orbit } from '../splat-core/orbit.ts'
import { fromOklab, toOklab } from '../splat-core/color.ts'
import { MAX_PALETTE_SIZE, darkest, heatPace, type PixelLook, type Rgb } from '../splat-core/pixel.ts'
import type { LightCone, PointLight } from './engine.ts'
import { axisAngle, mulQ, Skeleton, type Bone } from './rig.ts'
import { INK_MARKS, LETTERS, MAX_LAMPS, PAINTED, blend, box, many, lathe, letterGrid, pixelText, sweep, cone, cut, cylinder, displace, ellipsoid, roof, sphere, torus, union, type LooseBlob, type Shape, type VoxelPart, type VoxelSpec } from './voxel.ts'
import { PUFFS } from './poke.ts'
import { GROW_STYLES, grow, growBounds, type GrowStyle } from './grow.ts'
import { ARCHES, arcade, fence, steps, wall } from './built.ts'
import { antler, brackets, brain, cactus, horn, ribs, rosette, shell, tree } from './life.ts'
import { MAX_DROPS, arch, butte, hoodoo, land, mud, pebbles } from './erode.ts'
import { RISES, cluster, columns, crystal, drips, flowstone, geode, icicles } from './forms.ts'
import { drift, fallAt, fallShare, frost, groundUnder, type Falling } from './weather.ts'
import { MOST_STARS, withHeavens, type HeavensDoc } from './heavens.ts'
import { paintOf, withMaterials, type MaterialDoc } from './materials.ts'
import type { LavaPlan } from './lava.ts'
import type { PotionPlan } from './potion.ts'
import { CLOUD_COVERS, WIND_MOST, gustRun, windLevelOf } from './skyRecipes.ts'
import { placedShape, placer } from './place.ts'
import { checkTags, type Tag } from './tags.ts'
import { setRustle } from './rustle.ts'

/**
 * A pixel-art scene written as data: no code, so it can be typed by hand, kept
 * in a file, or written by Claude from a prompt (docs/scene-descriptions.md).
 * `checkScene` says what is wrong with one, in words that point at the place;
 * `compileScene` turns a sound one into what the voxel builder, the bones and
 * pixel mode need.
 *
 * Units: about 1 is a small house, and a whole scene is about 4 across. y is up, the ground is y = 0, and the
 * camera starts on the +z side. Colors are '#rrggbb'.
 */
export interface SceneDoc {
  /** The scene's name. */
  name: string
  /** Seconds before everything repeats: 4 to 60. */
  loop: number
  /**
   * The baked sun: `from` points toward it. `ramp` (0–1, 0.7 when left out) turns shade toward cool violet and full
   * sun toward warm yellow, as a painter's ramp does; `crevice` (0.5) darkens corners and cracks; `wear` (0.5)
   * lightens sharp outer edges. 0 turns any of them off. `bounce` (off unless set) lets surfaces throw their color onto
   * what faces them, as a red wall warms the floor beside it; it costs build time, so use it where it shows.
   */
  light?: { from?: Vec3; ambient?: number; shadow?: number; ramp?: number; crevice?: number; wear?: number; bounce?: number }
  /**
   * Its lamps as a whole: 'always' keeps everything that says `lit: 'dark'` shining at any time of day, as in a cave or
   * a dungeon, where it is never day. Left out, each goes by its own `lit`.
   */
  lamps?: 'dark' | 'always'
  /**
   * Where it is, and so how the sky reaches it (setting.ts): 'open' under the sky (when left out), 'enclosed' for a room
   * or a cave (with `outdoors`, weather passes outside its opening; without, there is none), 'underwater' (nothing
   * falls and no wind blows, but the day and the weather over the surface dim the light), 'space' (no sky at all).
   */
  setting?: SceneSetting
  /** What its land is, from the fixed list (tags.ts: grassy, rocky, sandy, snowy, sea, pond, night): Scene Creator's search finds the land by these. */
  tags?: Tag[]
  /** The colors the picture is drawn in, 2 to 32. */
  palette: string[]
  /** The sky behind, top and bottom. Left out, the background is clear. */
  sky?: [string, string]
  /** How far down the picture the sky's blend runs before it is all the bottom color: 0.05 to 1, the whole way when left out. */
  skyReach?: number
  /**
   * The pixel look it asks for: how much dither and glow, and whether to draw an outline and edge lines. `steps` paints
   * the scene in steps of its palette as it is cut (each blob takes one palette color, a step of its own paint from shade
   * to sun), so shade falls in flat bands; left out, shading is smooth and the picture is matched to the palette pixel by pixel.
   * Art-pixel effects (after Ink Studio's, MIT): `bands` (1 or 2) draws glow in flat rings, `heat` (1 to 3 pixels) makes
   * the air shimmer above anything glowing, `selout` softens the outline where it goes round something lit, and `cycle`
   * steps scene pixels of a few palette colors round their list a whole number of `times` a loop, as old games ran
   * water, fire and lights.
   */
  look?: { dither?: number; glow?: number; outline?: boolean; edges?: boolean; steps?: boolean; bands?: number; heat?: number; selout?: boolean; cycle?: { colors: string[]; times: number }[] }
  /**
   * How wide each surface disc is, as a share of the grid: 0.4 to 1, 0.55 when left out. Small discs keep paint
   * crisp but let about a tenth of what lies behind a surface show through; a subject whose far side or inner
   * parts are much darker or lighter than its near side (a head over an open jaw) wants 0.75, as creatures use.
   */
  disc?: number
  /**
   * Cut every surface one cell deep in true distance, not in the shape's own units: a shape whose distance changes
   * faster than one for one (anything `rough`, worn land on a slope) otherwise leaves its skin thinner than a cell in
   * places, and the inside of the far side shows through. With `disc` 0.75 it is what keeps solid ground solid from
   * every side (the floating islands are checked for it). It costs a few blobs more.
   */
  trueShell?: boolean
  /**
   * A big place to walk round rather than a diorama: things may stand up to 8 from the middle, it may carry 128 bones,
   * a part may be about 6 units across and the parts four times the surface between them. It takes about four times as
   * long to cut, so a scene is big only when it needs the room.
   */
  big?: boolean
  /**
   * A place far bigger again, to explore on foot (Biome Islands): things may stand up to 40 from the middle and it may
   * carry 230 bones; with its specks it must still stay inside the 255 one byte names. Implies `big`.
   */
  huge?: boolean
  /**
   * The grid it is cut on, as a share of the detail's own: 0.5 to 1.5, 1 when left out. A small subject in a scene of
   * open water or sky (the lighthouse on its rock) takes a finer grid, so its bricks and windows get as many cells as
   * a bigger subject's would. It costs blobs: 0.72 is about twice as many. A scene of big surfaces seen from both
   * sides (a room seen as a dollhouse) takes a coarser one, or its finest detail passes what a phone holds.
   */
  grid?: number
  /**
   * Where the view starts. `swing` rocks it gently from side to side by that many degrees, once a loop.
   */
  camera: Orbit & { swing?: number }
  /**
   * For a scene inside a room with a window: the stretch of the outdoors seen through it, a square `at` [x, z] with
   * `half` its half side, open to the sky up to `top`. The shared weather falls and lies only there, so it rains
   * outside the window and never in the room, and the scene keeps its time of day and weather though its land is
   * `indoor`.
   */
  outdoors?: { at: [number, number]; half: number; top: number }
  /** Things that move. The land itself needs none: parts with no bone stand still. */
  bones?: BoneDoc[]
  /** Everything in the scene, each a shape with its paint. */
  parts: PartDoc[]
  /** What surfaces are made of, by name (materials.ts): a part names one with `material` in place of a paint of its own. */
  materials?: Record<string, MaterialDoc>
  /** What moves, each a whole number of times a loop. */
  moves?: MoveDoc[]
  /** Live lights, at most four: they light what is near them, frame by frame. */
  lights?: LightDoc[]
  /** What hangs in the air: distance haze, low mist, beams of light and drifting specks. */
  air?: AirDoc
  /**
   * Snow, moss or dust laid over everything once it is cut (parts marked `bare` and glowing ones keep their paint):
   * `snow` settles on tops open to the sky, `moss` creeps over shut-in and up-turned faces in patches, `dust` lies
   * thin on every upturned face. `amount` 0 to 1, from a dusting to most of what faces up.
   */
  cover?: { kind: 'snow' | 'moss' | 'dust'; color: string; amount: number }
  /** Where the eye goes: within `r` of `at` the scene is cut at full detail, further out on a grid twice as coarse, in about a quarter of the blobs. */
  focus?: { at: Vec3; r: number }
  /** A pond whose surface ripples where rain lands on it and where things move through it. */
  water?: WaterDoc
  /** A pool of molten rock that turns over, cools to a crust that cracks into plates, and bubbles (lava.ts): a shared recipe, as water is. A scene has water or lava, not both. */
  lava?: LavaDoc
  /** A round pool of potion that is stirred, marbles its colors and bubbles up and pops (potion.ts): a shared recipe, as water and lava are. A scene has one pool: water, lava or a potion. A prop may carry one (a cauldron's); it comes with it when set down where the land has none. */
  potion?: PotionDoc
  /** Fires that burn (fire.ts): hot gas rising off a bed of fuel, worked out as the water's ripples are: a shared recipe. At most `MAX_FIRES`. */
  fires?: FireDoc[]
  /**
   * The moon, the sun, the stars and how cloudy the sky is, from the shared recipes (heavens.ts): say where and how
   * many, and every scene's moon looks the same, cloud cover puts them out, and time of day brings the right ones. A
   * scene with a sky of its own (an eclipse, a red sun, three moons) draws it as parts instead.
   */
  heavens?: HeavensDoc
}

/**
 * Water that moves (water.ts): a pond, a pool or a puddle. Wherever the still ground inside the box `from` to `to`
 * lies under `level` there is water, standing at that level, and its surface is a grid of heights stepped by the
 * wave equation. Rain that lands (`air.specks` of `rain` with `land`) falls onto it and each drop leaves its splash
 * where it comes down, so its rings spread from there, cross each other and bounce off the banks and whatever
 * stands in the water. One whole loop of it is worked out when the scene is made (`SceneWater`), so it repeats with
 * the scene. Dig the pond with a `cut` in the ground; float leaves on a bone that moves, since only what stays put
 * holds water back.
 */
export interface WaterDoc {
  /** The height its surface stands at. */
  level: number
  /** One corner of the ground looked over for water, [x, z]. */
  from: [number, number]
  /** The opposite corner. */
  to: [number, number]
  /** The water's own color, seen looking straight down into it. */
  color: string
  /** What its surface mirrors where nothing stands over it: the sky overhead, then the sky low down. The scene's `sky` when left out. */
  sky?: [string, string]
  /** How solid it is looking straight down, 0 to 1: 0.5 when left out. Lower shows more of the bed and what swims under it. */
  clear?: number
  /** A cell of its grid: 0.012 to 0.1, 0.022 when left out. The grid may hold 40,000 cells. */
  cell?: number
  /** How fast a ring travels, units a second: 0.32 when left out. */
  speed?: number
  /** The share of its motion the water loses a second, 0.05 to 0.95: 0.6 when left out. */
  damping?: number
  /** How many times steeper than it is the surface is drawn and lit, so small ripples read: 1 to 12, 4 when left out. */
  ripple?: number
  /** A raindrop's mark: a crater `r` across (half) and `depth` deep with a raised rim. About a cell and a half wide and a fifth of a cell deep when left out. */
  splash?: { r: number; depth: number }
  /** How deep the water is taken to be for the light a ripple gathers on the bed, which is what shows one from above: 0 to 2, 0.05 when left out. Too deep for the ripples' size and every crest is a white line. */
  deep?: number
  /**
   * What swims or floats through the surface, at most twelve: a ball of radius `r` round the point `at`, riding
   * `bone`. Where it breaks the surface it pushes aside the water it takes the place of, so a back that rises
   * leaves a ring and one that moves along leaves a wake. `draft` is how deep the water it moves is where it
   * crosses: a tenth of `r` when left out, which suits a fish whose back just shows; a post standing on the bed
   * moves the whole depth.
   */
  bodies?: { bone: string; at: Vec3; r: number; draft?: number }[]
  /**
   * Swells rolling in from the open sea, at most four, made by nothing in the scene: each is a long straight wave
   * train coming from the way `from` (degrees round the upright, measured as the camera's azimuth is: 0 from +z, 90
   * from +x), `height` meters from crest to rest, `times` crests a loop, starting `phase` (0 to 1) of the way through.
   * The water nearest that side is held to the swells as they would come in from beyond the scene, so they roll in
   * straight across the whole width of the water, bend round what stands in it, and what comes back out to that side
   * runs off rather than bouncing. Few, long and low is the sea: crests come `speed` × loop / `times` apart.
   */
  swells?: { from: number; height: number; times: number; phase?: number }[]
  /**
   * What rides the water, at most twelve: the bone `bone` rises and falls with the surface at the point `at` (where
   * it sits on the water at rest) and tips with the surface's slope across `size` (half its length), steepened as the
   * surface is drawn (`ripple`). A boat, a buoy, a lily pad. Its own moves still apply under it.
   */
  floats?: { bone: string; at: Vec3; size: number }[]
  /**
   * Foam where the water strikes what stands in it (a post, a rock, a bank): it gathers where the surge against a
   * wall runs up fast, spreads a little and fades over a second or two, and the surface is drawn white under it.
   * `foam` is how readily it gathers, 0 (none, when left out) to 4; 1 suits swells against posts.
   */
  foam?: number
  /**
   * Caustics (caustics.ts, a shared recipe): the light the scene's lamps throw off the moving water onto what stands
   * round it, a net of bright lines that moves with the ripples on walls, posts and the underside of a bridge. `true`
   * for the usual, or `strength` (0 to 3, 1 when left out) times as bright and `reach` (0.1 to 2, 0.7 when left out)
   * how far above the water and out past it blobs take it. Only lamps over the water throw any; drawn on the blobs'
   * own colors, so every style but Blocks shows it.
   */
  caustics?: true | { strength?: number; reach?: number }
  /**
   * How deep the water is where the pixel renderer lays pale foam along its banks, in the scene's units: 0 to 0.2. Left
   * out, the stage's own (a pond's shore). 0 for a puddle, which is shallow all over and would be all foam.
   */
  shore?: number
  /**
   * How the pixel renderer mirrors what stands over the water: `strength` times as much as a pond does (0.2 to 8, 1
   * when left out; a film of rain on a road mirrors a sign far more than a pond seen from above), and looking `reach`
   * times as far along the mirrored line for something to mirror (1 to 4, 1 when left out; further costs more looks a pixel).
   */
  mirror?: { strength?: number; reach?: number }
}

/**
 * Lava that moves (lava.ts): molten rock wherever the still ground inside the box `from` to `to` lies under `level`,
 * found as water is (dig the pool with a `cut`). Its surface is the water's height field run slow and thick, and over
 * it a field of heat: rock wells up hot at `vents` and spreads out over the surface, cooling as it goes from white-hot
 * through orange and red to a dark crust, which breaks into plates with glowing cracks between them, piles up along
 * the bank and where two vents' spreads meet, and is broken open by bubbles. One whole loop is worked out when the
 * scene is made, as the water's is, and it glows by itself. Give the scene a light over it for what it lights.
 */
export interface LavaDoc {
  /** The height its surface stands at. */
  level: number
  /** One corner of the ground looked over for lava, [x, z]. */
  from: [number, number]
  /** The opposite corner. */
  to: [number, number]
  /** Its colors from cold to hot: crust, dull red, orange, white-hot. A dark crust and a red, orange and pale yellow glow when left out. */
  colors?: [string, string, string, string]
  /** A cell of its grid: 0.012 to 0.1, 0.022 when left out. */
  cell?: number
  /** Seconds for the surface to lose two thirds of its heat: 0.5 to 20, 3 when left out. Shorter, and the crust closes in nearer the vents. */
  cool?: number
  /** How fast the surface moves out from a vent's edge, units a second: 0.005 to 0.5, 0.06 when left out. */
  flow?: number
  /** How big the crust's plates are, units across: 0.02 to 1, 0.1 when left out. */
  plate?: number
  /** Where hot rock wells up, at most six: round `at` ([x, z]), `r` across (half; a fifth of the pool's narrower side when left out), wandering `wander` round that spot (0) `times` a loop (1) from `phase`. One in the middle when left out. */
  vents?: { at: [number, number]; r?: number; wander?: number; times?: number; phase?: number }[]
  /** How many bubbles burst a loop: 0 to 60, 8 when left out. */
  bubbles?: number
  /** How wide a bubble is (half): 0.01 to 0.3, three cells when left out. */
  pop?: number
  /** How fast a swell travels, units a second: 0.05 to 2, 0.12 when left out. */
  speed?: number
  /** The share of its motion the surface loses a second, 0.05 to 0.95: 0.9 when left out. */
  damping?: number
  /** How many times steeper than it is the surface is drawn: 1 to 12, 3 when left out. */
  ripple?: number
}

/**
 * A potion that brews (potion.ts): a round pool of liquid round `at` ([x, z]) out to `r`, at `level`, wherever the
 * still ground there lies under the level (dig the pot with a `cut`). Its surface is the water's height field, a
 * little thicker; it is stirred round, which draws its second color out through its own in spirals, small eddies
 * wander in it, and bubbles swell up into domes and pop, sending rings out and leaving froth that the stir carries
 * off. One whole loop is worked out when the scene is made, as the water's is. It glows unless told not to: give the
 * scene a light over it for what it lights.
 */
export interface PotionDoc {
  /** The pool's middle, [x, z]. */
  at: [number, number]
  /** The pool's radius: 0.05 to 3. */
  r: number
  /** The height its surface stands at. */
  level: number
  /** Its colors: deep (in its hollows), its own, its second (marbled through it), froth. A glowing pink when left out. */
  colors?: [string, string, string, string]
  /** How brightly it glows, 0 (lit like anything else) to 1: 0.85 when left out. */
  glow?: number
  /** A cell of its grid: 0.012 to 0.1, 0.022 when left out. */
  cell?: number
  /** How many times a loop it is stirred round, a whole number from −6 to 6 (under 0 the other way): 1 when left out. */
  stir?: number
  /** How many small eddies wander in it: 0 to 6, 3 when left out. */
  eddies?: number
  /** How many bubbles pop a loop: 0 to 80, 18 when left out. */
  bubbles?: number
  /** How wide a bubble is (half): 0.01 to 0.3, three cells when left out. */
  pop?: number
  /** Seconds a bubble swells before it pops: 0.1 to 3, 0.7 when left out. */
  rise?: number
  /** How high a bubble's dome stands, as a share of its half width: 0 to 1.5, 0.5 when left out. */
  dome?: number
  /** Seconds froth takes to fade to a third: 0.1 to 10, 1.2 when left out. */
  froth?: number
  /** How fast a ring travels, units a second: 0.05 to 2, 0.22 when left out. */
  speed?: number
  /** The share of its motion the surface loses a second, 0.05 to 0.95: 0.7 when left out. */
  damping?: number
  /** How many times steeper than it is the surface is drawn: 1 to 12, 3 when left out. */
  ripple?: number
}

/** The colors of a potion when a scene names none: deep, its own, its second, froth. */
export const POTION_COLORS: [string, string, string, string] = ['#6a1050', '#c0208a', '#ff5ac0', '#ffb0e0']

/** The colors of lava when a scene names none: crust, dull red, orange, white-hot. */
export const LAVA_COLORS: [string, string, string, string] = ['#2b181c', '#8f1a1c', '#ff8a1e', '#fff3a8']

/** A scene's air: haze, mist, shafts of light and specks. */
export interface AirDoc {
  /** Things far from the camera fade toward `color`: it starts `from` units past the view's target (0 when left out) and would be total at `to` (4). */
  haze?: { color: string; from?: number; to?: number }
  /** Low banks of mist that drift slowly to and fro, at most four. */
  mist?: MistDoc[]
  /** Beams of light, as from a window or a gap in the leaves, at most six: what they land on is lit by them. */
  shafts?: ShaftDoc[]
  /**
   * Windows the sun comes in through, at most four: their beams are not written down or baked into what they land on
   * but worked out from where the sun stands at the moment (a time of day moves them, the dark puts them out), and
   * drawn as light in dusty air with a pool where they land and dust drifting in them (sunbeams.ts `SceneBeams`).
   */
  windows?: WindowDoc[]
  /** Swarms of small things, each moving on its own, at most eight swarms and 300 specks in all. */
  specks?: SpeckDoc[]
}

/** One bank of mist. */
export interface MistDoc {
  /** The middle of the bank. */
  at: Vec3
  /** Half its size along x, y (its depth) and z. */
  half: Vec3
  /** Its color. */
  color: string
  /** How thick it is, 0 to 1 (0.5 when left out). */
  thick?: number
}

/** One beam of light. */
export interface ShaftDoc {
  /** Where it starts (a window, a crack, a lamp) and where it lands. */
  from: Vec3
  /** Where it lands. */
  to: Vec3
  /** How wide it is, as a radius. */
  r: number
  /** Its color. */
  color: string
  /** How bright, 0 to 1 (0.6 when left out). */
  strength?: number
  /**
   * How much the beam is seen in the air itself, as light through dust, 0 to 1 (0, only what it lands on, when left
   * out): faint blobs along it and a pool of light where it lands, drawn by sunbeams.ts `SceneBeams` beside the scene
   * (so every style shows them, blocks too), which cloud over the sky puts out.
   */
  seen?: number
  /** When it shines (rule 14): a beam of sunlight is `'day'`. Left out, always. */
  lit?: LitWhen
}

/** A window the sun comes in through (`AirDoc.windows`). */
export interface WindowDoc {
  /** Its middle. */
  at: Vec3
  /** Half its width along the wall and half its height. */
  half: [number, number]
  /** The axis the wall runs across: 'z' for a wall facing along z (running along x), 'x' for one facing along x. */
  facing: 'x' | 'z'
  /** The beams' color. */
  color: string
  /** How bright the pool where they land is, 0 to 1 (0.6 when left out). */
  strength?: number
  /** How much they are seen in the air, 0 to 1 (0.5 when left out). */
  seen?: number
  /** How many beams side by side across it, 1 to 4 (2): one a pane, say. */
  across?: number
  /** The height of the floor they land on (0). */
  floor?: number
  /** How many motes of dust drift in each beam, 0 to 60 (24 when left out). */
  motes?: number
  /** When the sun comes in (rule 14): `'day'` when left out. */
  lit?: LitWhen
}

/**
 * What a swarm does: `dust` hangs and twinkles, `embers` rise and fade, `rain` falls fast as streaks, `snow` falls
 * slowly and sways, `leaves` flutter down, `fireflies` wander and blink, `bubbles` rise and wobble, `smoke` rises in a
 * curling column of puffs that swell as they climb and thin away at its top, leaning downwind in a wind.
 */
export type SpeckKind = 'dust' | 'embers' | 'rain' | 'snow' | 'leaves' | 'fireflies' | 'bubbles' | 'smoke'

/**
 * When something is lit: a lamp only when it is 'dark' (unless whoever sets the scene says its lamps always burn),
 * what belongs to the night itself only at 'night' (the moon, stars, fireflies: no setting brings them out by day),
 * a sun only by 'day', or 'always' (magic, lava, a crystal). A light, a glowing part or a swarm of glowing specks says
 * it with `lit`; `litFor` is what puts out the ones whose time it is not.
 */
export type LitWhen = 'dark' | 'night' | 'day' | 'always'

/** One swarm of specks: dust, embers, rain, snow, leaves, fireflies or bubbles. */
export interface SpeckDoc {
  /** What they are, which sets how they move. */
  kind: SpeckKind
  /** How many. */
  count: number
  /** Two opposite corners of the box they live in: rain and snow fall from its top to its bottom, embers and bubbles rise from its bottom to its top. */
  from: Vec3
  /** The box's opposite corner. */
  to: Vec3
  /** Each speck takes one of these. */
  colors: string[]
  /** A speck's radius; left out, a size that suits the kind. */
  size?: number
  /** Rain only: half a streak's length (0.07 when left out). */
  long?: number
  /** Whether they give off light; left out, embers and fireflies do. */
  glow?: boolean
  /** When they are there, for specks that belong to a lamp or a time (a fire's embers, fireflies): gone for the rest. Left out, always. */
  lit?: LitWhen
  /** Rain, snow and leaves only: each lands on whatever stands still under it, lies a while and goes, then falls again. One whose spot has nothing under it comes down somewhere that has (the box's floor only when none is found). */
  land?: boolean
  /** Rain, snow and leaves only: how far the wind carries each sideways over its whole fall, [x, z]; rain slants along it. */
  wind?: [number, number]
  /**
   * Leaves only: shaken loose by the wind, so none fall in a calm or a breeze. Windy, some come down, straight down,
   * and land; in a gale all of them, carried away downwind before they can lie (`CompiledScene.blow`).
   */
  shaken?: boolean
}

/** One bone of a scene: something for parts to ride on and moves to turn. */
export interface BoneDoc {
  /** What parts and moves call it. */
  name: string
  /** The point it turns and grows about. */
  at: Vec3
  /** Another bone it rides on (named earlier in the list). */
  parent?: string
  /**
   * Marks a thing of its own (a mill, a tree, a sheep): its name as a prop in Scene Creator. The parts on this bone and
   * on the bones under it are the prop, and the scene comes apart into props by these marks with nothing picked by
   * hand. Not on a bone under another marked one.
   */
  prop?: string
  /**
   * With `prop`, what the prop is and how it behaves, from the fixed list (tags.ts): kinds such as tree, rock or lamp
   * for search, and qualities the shared recipes act on (leafy, evergreen, floats).
   */
  tags?: Tag[]
  /**
   * A wall of a room seen from outside, as a dollhouse's (Matt, 2026-11-29): it is taken away (size 0) whenever the
   * view looks at the room from its side, so the room is open toward the eye however the view turns. Its outside is
   * the way from the view's target to the bone's place, on the level, so put the bone at the wall's middle.
   */
  cutaway?: boolean
}

/** An axis a bone turns about: 'x', 'y' or 'z', or any way as [x, y, z] (a prop set down turned writes one). */
export type MoveAxis = 'x' | 'y' | 'z' | Vec3

/** The way an axis points, of length 1. */
export function moveAxis(a: MoveAxis): Vec3 {
  if (typeof a === 'string') return a === 'x' ? [1, 0, 0] : a === 'y' ? [0, 1, 0] : [0, 0, 1]
  const l = Math.hypot(a[0], a[1], a[2])
  return [a[0] / l, a[1] / l, a[2] / l]
}

/** One part of a scene: a shape, its paint and the bone that carries it. */
export interface PartDoc {
  /** Its shape. */
  shape: ShapeDoc
  /** Its paint. May be left out when `material` names one. */
  paint?: PaintDoc
  /** One of the scene's `materials`, by name: the part takes its paint, ramp and glass, bar what it says for itself. */
  material?: string
  /** The bone that carries it; left out, it is part of the land. */
  bone?: string
  /** Gives off light and takes none: lamps, fire, stars, anything that must stay bright. */
  glow?: boolean
  /**
   * With `glow`: it glows only to keep its own color (a white gull, foam, smoke, a flower, a koi), and is no light. The
   * pixel renderer, which lights every pixel itself, draws it as any surface, with no halo; the blob renderer is unchanged.
   */
  keeps?: boolean
  /**
   * When it is lit, for a part that is a lamp or part of one (a lantern's panes, a lit window, a flame, a star, the
   * sun): 'dark', 'night', 'day' or 'always'. For the rest of the time it is as `unlit` says. Left out, it never changes: right
   * for anything that only keeps its own color (a flower, a bird, foam), wrong for a lamp.
   */
  lit?: LitWhen
  /**
   * What is there while it is not lit: a color (the part in that paint, taking light and shade like any other), or
   * 'gone' for something with nothing left behind (a flame, a star, the sun). Left out, a dull shade of its own paint.
   */
  unlit?: string
  /** Casts no shadow: thin things in the air. */
  noShadow?: boolean
  /**
   * Laid on other parts (a pane on its frame): its own face is cut whole, and the face under it is what is left out.
   * `litFor` sets it on a lamp's part it has put out: a glowing pane and the dark frame it lies in would otherwise
   * each lose the face inside the other and leave a hole (Matt saw black windows by day, 2026-11-21).
   */
  laid?: boolean
  /**
   * Never seen from below (a dollhouse's floor slab, a tabletop on legs): cells facing down are left out, as a
   * cutaway wall's outside is (`AWAY_FACING`). Light and shadows still go by the whole shape.
   */
  noUnderside?: boolean
  /** A color that gathers in its corners and cracks, as moss or soot does. */
  grime?: string
  /** Takes none of the scene's `cover`: water, glass, a fresh fire. */
  bare?: boolean
  /** Meets other parts by design as it moves (foam round a bobbing buoy): the check for parts passing through each other lets it. */
  touches?: boolean
  /**
   * Little drawn marks over it, one in some 4-by-4 blocks of pixels, never repeating: `hatch`, `stipple`, `cracks`,
   * `grain` (wood), `tufts` (grass) or `scales`. `amount` (0.5) is the share of blocks marked; `color` the ink, a
   * darker step of the paint when left out.
   */
  ink?: { kind: 'hatch' | 'stipple' | 'cracks' | 'grain' | 'tufts' | 'scales'; amount?: number; color?: string }
  /**
   * Water, ice or glass: it shows what lies behind it (`see`, 0.6) and mirrors what is over it (`mirror`, 0.3, more
   * at a glancing look), painted for the scene's own camera. Its paint tints what shows through, and where the line
   * from the eye leaves it with nothing met, a darker step of it shows, as the bottom of a pond does. `top` keeps it
   * to upturned faces, for a pond cut as one slab with earth sides.
   */
  glass?: { see?: number; mirror?: number; top?: boolean }
  /**
   * The part's ramp, for a renderer that lights the scene itself (the pixel renderer): the color its paint leans to in
   * shade, then the color it leans to in full light, as a painter picks a darker color of another hue rather than the
   * same color with less light on it. Grass might go to a deep teal in shade and a yellow green in sun. Left out, shade
   * leans a little cool and light a little warm. Today's renderer takes no notice.
   */
  ramp?: [string, string]
  /** Dabs that follow the form: 0 to 1, how far each cell is drawn as a stroke along the level line round the shape. Shows as brushwork in the Blobs view. */
  strokes?: number
  /**
   * Where the prop this part belongs to was set down, when the part was written somewhere else: its shape and paint
   * are as written, moved from `foot` to `at`, turned `turn` degrees about the upright (counterclockwise seen from
   * above) and sized `size` times. A scene made of library props (compose.ts) writes it; nobody needs to by hand.
   */
  placed?: { foot: Vec3; at: Vec3; turn: number; size: number }
}

/**
 * A shape, written as data: `kind` says which. The guide, docs/scene-descriptions.md in the repository, goes through
 * them all.
 */
export type ShapeDoc =
  | { kind: 'sphere'; at: Vec3; r: number }
  /** A stretched ball: radii along x, y, z. */
  | { kind: 'ball'; at: Vec3; r: Vec3 }
  /** `half` is half its size along x, y, z. */
  | { kind: 'box'; at: Vec3; half: Vec3; round?: number }
  /** Upright, standing on `at`; `rTop` tapers it. */
  | { kind: 'cylinder'; at: Vec3; height: number; r: number; rTop?: number }
  /** A round-ended stick from one point to another, `rTo` tapering it: branches, legs, logs, flames. Its ends are balls, so it reaches `r` past `from`; for a flat-bottomed cone (a pine, a spire) use a cylinder with a small `rTop`. */
  | { kind: 'cone'; from: Vec3; to: Vec3; r: number; rTo?: number }
  /** A ring lying flat: `r` to the middle of the tube, `tube` its thickness. */
  | { kind: 'ring'; at: Vec3; r: number; tube: number }
  /** A pitched roof standing on `at`, ridge along x: `half` is [along the ridge, eave to ridge]. */
  | { kind: 'roof'; at: Vec3; half: [number, number]; height: number }
  /**
   * Shapes made one. `blend` fills the seams where they meet: 'smooth' a rounded fillet, 'chamfer' a flat bevel,
   * 'stairs' a run of `steps` little steps (3 when left out), each reaching `by` from the seam.
   */
  | { kind: 'join'; shapes: ShapeDoc[]; blend?: 'smooth' | 'chamfer' | 'stairs'; by?: number; steps?: number }
  /** Turned on a lathe: `profile` is [radius, height above `at`] pairs from the bottom up, spun round the upright through `at`. Vases, bells, bottles, posts. */
  | { kind: 'lathe'; at: Vec3; profile: [number, number][] }
  /** A tube through a list of points, `r` thick at the first and `rTo` at the last: vines, pipes, rails, tails. */
  | { kind: 'sweep'; path: Vec3[]; r: number; rTo?: number }
  /** Words in blocky 3-by-5 letters, `size` tall and `depth` thick, centered on `at`, reading along +x (or along -z when `facing` is 'x'). Letters, digits, space and . , ! ? - : only. */
  | { kind: 'text'; at: Vec3; text: string; size: number; depth: number; facing?: 'x' | 'z' }
  /** A model drawn in letters: `layers` from the bottom up, each a list of rows from back to front, each row read along +x; any letter but '.' fills a cube `size` across. It stands on `at`. Paint it with a `key`. */
  | { kind: 'blocks'; at: Vec3; size: number; layers: string[][] }
  /**
   * Grown by a branching rule from `seed` (the same seed, the same plant): a 'tree', a 'coral' or a cluster of
   * 'crystal' spikes standing on `at`, its trunk `size` long and `r` thick at the foot. `depth` and `branches` change
   * the rule's splits. `tips` puts a ball that size at every branch's end (leaves, polyps); `only` keeps just the
   * 'twigs' or just the 'tips', so two parts can paint them apart from one grower.
   */
  | { kind: 'grow'; style: GrowStyle; at: Vec3; seed: number; size: number; r: number; depth?: number; branches?: number; tips?: number; only?: 'twigs' | 'tips' }
  /**
   * A wall of bricks in courses from `from` to `to` (feet on the ground, any direction), each brick a little proud,
   * sunk or off size (`jitter`, 0 to 1), with sunk mortar between. `brick` is [length, course height] (0.16 by 0.08
   * when left out), fitted so whole bricks fill it. `ruin` (0 to 1) breaks the top down in a ragged line, `missing`
   * (0 to 0.5) takes bricks out of the face, `fallen` lays that many at its foot. Paint it with `pieces`.
   */
  | { kind: 'wall'; from: Vec3; to: Vec3; height: number; thick: number; brick?: [number, number]; jitter?: number; ruin?: number; missing?: number; fallen?: number; seed: number }
  /** A flight of `count` stone steps climbing along `dir` ([x, z]) from `at`, the bottom step's front middle: each block its own, `wear` (0 to 1) rounding the noses and hollowing the treads. */
  | { kind: 'steps'; at: Vec3; dir: [number, number]; count: number; rise: number; run: number; width: number; wear?: number; seed: number }
  /**
   * Posts and rails along `path` (on the ground, 2 to 16 points), each straight run cut into whole bays about `bay`
   * long, so a post stands at every corner. `post` is half a post's thickness, `rails` 1 to 4; `lean`, `missing`
   * (rails gone or hanging from one end) and `sag`, 0 to 1, wear it down.
   */
  | { kind: 'fence'; path: Vec3[]; bay: number; height: number; post: number; rails: number; lean?: number; missing?: number; sag?: number; seed: number }
  /** A wall from `from` to `to` cut into `bays` equal bays, an opening in each with a `pillar` between: 'round', 'pointed' or 'flat' heads springing at `spring`. Stones in courses `course` high and wedges round each arch, for `pieces`. `ruin` (0 to 1, with a `seed`) breaks its top down, never below the arches. */
  | { kind: 'arcade'; from: Vec3; to: Vec3; height: number; thick: number; bays: number; pillar: number; spring?: number; arch?: 'round' | 'pointed' | 'flat'; course?: number; ruin?: number; seed?: number }
  /** A crystal with `sides` (3 to 8, 6) and a pointed end (`tip`, the share of its length, 0.3), growing from `at` along `dir`; `chips` (0 to 6) knocks pieces off its faces. */
  | { kind: 'crystal'; at: Vec3; dir: Vec3; length: number; r: number; sides?: number; tip?: number; chips?: number; seed: number }
  /** A cluster of `count` crystals from one root at `at`: the middle one `size` long and upright, the rest leaning out up to `spread` degrees (50), shorter the further they lean. */
  | { kind: 'crystals'; at: Vec3; count: number; size: number; r: number; spread?: number; sides?: number; chips?: number; seed: number }
  /** A geode broken open, its cut face looking along `open`: a rind (`rind`, a share of `r`, 0.15), `bands` layers (3), a hollow lined with crystals `lining` long (a share of `r`, 0.22). Paint `pieces` with `ordered`: the rind takes the first color, the bands the next two by turns, the crystals `line`. */
  | { kind: 'geode'; at: Vec3; r: number; open: Vec3; rind?: number; bands?: number; lining?: number; seed: number }
  /** Basalt columns on a hex grid round `at`, `r` across, each `cell` wide, the tallest `height`: `rise` 'steps' (a causeway, the default), 'dome' (organ pipes) or 'random'. */
  | { kind: 'columns'; at: Vec3; r: number; cell: number; height: number; rise?: 'dome' | 'steps' | 'random'; seed: number }
  /** `count` stalactites hanging from a roof at height `roof`, the longest `length`, spread `r` round `at` on the floor, with stalagmites where their drips land, joined into columns where they meet. */
  | { kind: 'drips'; at: Vec3; r: number; roof: number; count: number; length: number; seed: number }
  /** Flowstone down a wall: a curtain of stone `width` wide and `drop` deep in `folds` folds (5), hanging from `at` along `along` ([x, z]); its face looks out to the right of `along`. */
  | { kind: 'flowstone'; at: Vec3; along: [number, number]; width: number; drop: number; folds?: number; seed: number }
  /** Icicles under every downward edge of the shape `on` (which is only looked at: give it a part of its own), about `every` apart, the longest `length`; only from edges higher than `above`, if given (not where it rests on the ground). */
  | { kind: 'icicles'; on: ShapeDoc; every: number; length: number; above?: number; seed: number }
  /**
   * A tree grown by space colonization: its trunk rises `height` from `at`, then branches grow to fill a crown with
   * radii `crown`, each limb as thick as what it carries (the trunk `r` at its foot). `points` (160, up to 400) makes
   * it finer, `leaves` puts a ball that size at every twig's end, and `only` ('limbs' or 'leaves') keeps one of them.
   */
  | { kind: 'tree'; at: Vec3; height: number; crown: Vec3; r: number; points?: number; leaves?: number; only?: 'limbs' | 'leaves'; seed: number }
  /** A ribbed cactus `height` tall and `r` thick with `ribs` (8) and `arms` (0 to 4, 2) that bend up. */
  | { kind: 'cactus'; at: Vec3; height: number; r: number; ribs?: number; arms?: number; seed: number }
  /** A succulent: `leaves` (3 to 60) thick pointed leaves set round a spiral, reaching `r`, the inner ones short and upright. */
  | { kind: 'rosette'; at: Vec3; r: number; leaves: number; seed: number }
  /** Bracket fungi: `count` half-round shelves `r` wide stacked up a trunk from `at`, facing out along `facing` ([x, z]). */
  | { kind: 'brackets'; at: Vec3; facing: [number, number]; r: number; count: number; seed: number }
  /** Brain coral: a dome `r` across worn into meandering grooves `groove` wide. */
  | { kind: 'brain'; at: Vec3; r: number; groove?: number; seed: number }
  /** A shell wound on a log spiral, about `size` across: `turns` whorls (3), `spire` 0 (a flat nautilus coil) to 1 (a tall whelk), turned `facing` degrees. Each stretch of its tube is a piece. */
  | { kind: 'shell'; at: Vec3; size: number; turns?: number; spire?: number; facing?: number }
  /** A horn from `at` along `dir`, `length` long and `r` thick at the root: `curl` turns (0.5; 1 is a ram's full curl) down and back, `twist` winding it sideways, `ridges` rings (12). */
  | { kind: 'horn'; at: Vec3; dir: Vec3; length: number; r: number; curl?: number; twist?: number; ridges?: number }
  /** An antler: a main beam from `at` along `dir` that sweeps up and round, with `tines` (1 to 8) rising off it. */
  | { kind: 'antler'; at: Vec3; dir: Vec3; length: number; r: number; tines: number; seed: number }
  /** A spine from `from` to `to` with `count` pairs of ribs curving out `span` and down `drop`, widest in the middle, `r` thick. */
  | { kind: 'ribs'; from: Vec3; to: Vec3; count: number; span: number; drop: number; r: number }
  /**
   * Land worn by water: hills (`peaks`, each [x, z], a height and a reach) and `noise` on a block `half` across, `base`
   * deep (0.2), then worn by `drops` water drops (up to 30000) that carve gullies and drop what they carry in fans, and
   * slumped (`slump`, 0 to 1) to scree. `beds` lays it in rock beds from its foot up, soft ones wearing faster.
   * Pieces: each bed (for `pieces` with `ordered`), and -1 (`line`) where something was laid down.
   */
  | { kind: 'land'; at: Vec3; half: [number, number]; base?: number; peaks: { at: [number, number]; h: number; r: number }[]; noise?: number; drops?: number; slump?: number; beds?: { thick: number; hard: number }[]; seed: number }
  /** A butte or mesa: rock in `beds` turned about the upright, each soft bed worn back by `wear` (0.3) so hard beds stand out as ledges; `cap` makes a caprock that much wider, overhanging. Each bed is a piece. */
  | { kind: 'butte'; at: Vec3; r: number; height: number; beds?: { thick: number; hard: number }[]; wear?: number; cap?: number; seed: number }
  /** A hoodoo: a thin pillar of soft rock, waisted where it is softest, under a hard cap. */
  | { kind: 'hoodoo'; at: Vec3; height: number; r: number; seed: number }
  /** A natural arch: a fin of rock in `beds` from `from` to `to` (its feet), `height` tall and `thick`, with a hole worn through its soft bed at `soft` of its height (0.4). */
  | { kind: 'arch'; from: Vec3; to: Vec3; height: number; thick: number; soft?: number; beds?: { thick: number; hard: number }[]; seed: number }
  /** Dried mud, `r` round `at`, cracked into plates about `plate` wide whose edges `curl` up (0 to 1, 0.5). Each plate is a piece and the cracks are `line`. */
  | { kind: 'mud'; at: Vec3; r: number; plate: number; curl?: number; seed: number }
  /** `count` pebbles (up to 200) along a stream's `path`, `width` wide: the biggest, `size`, mid-stream where it runs fastest. Each is a piece. */
  | { kind: 'pebbles'; path: Vec3[]; width: number; count: number; size: number; seed: number }
  /**
   * Snow lying in drifts over everything in the parts before it, `half` wide round `at`: `depth` on open level ground,
   * piled up to `pile` (3 × depth) downwind of whatever stands in the `wind` ([x, z]), as far as `reach` (4) times its
   * height, scoured thin where the wind meets it, and thin along a trodden `path` (`pathWidth` wide). A part's own shape only.
   */
  | { kind: 'drift'; at: Vec3; half: [number, number]; depth: number; wind: [number, number]; pile?: number; reach?: number; path?: Vec3[]; pathWidth?: number; seed: number }
  /**
   * A frost fern on a surface facing `facing`, spreading `r` from `at` in `arms` (5) main branches, each throwing side
   * branches. `stage` [from, to] shows only that share of its growth: give each share a part on a bone that sprouts in
   * turn and it grows a branch at a time. Pieces are the generations, 0 the main branches.
   */
  | { kind: 'frost'; at: Vec3; facing: Vec3; r: number; arms?: number; stage?: [number, number]; seed: number }
  /** The first shape with the second cut out of it. */
  | { kind: 'cut'; shape: ShapeDoc; hole: ShapeDoc }
  /** A lumpy version: `by` is how far the surface moves, `scale` how big the lumps are. */
  | { kind: 'rough'; shape: ShapeDoc; by: number; scale?: number }

/** A part's paint: one color, or a pattern of several. */
export type PaintDoc =
  | string
  /** Stripes across an axis, `size` thick, taking the colors in turn. */
  | { kind: 'bands'; axis: 'x' | 'y' | 'z'; size: number; colors: string[] }
  /** Courses of bricks, tiles or planks: `size` is [length, height], `line` the color between them. */
  | { kind: 'bricks'; size: [number, number]; colors: string[]; line: string }
  /**
   * Floorboards seen from above: rows `size[1]` wide running along `axis` (x when left out), each board `size[0]`
   * long and a color of its own, the ends staggered row to row, `line` the seam between. For a floor or a deck.
   */
  | { kind: 'boards'; size: [number, number]; colors: string[]; line: string; axis?: 'x' | 'z' }
  /** Six-sided cells `size` across, as honeycomb, scales or paving: each cell picks a color (earlier ones commoner), with `line` between cells and, if given, `deep` in the middle of each, which reads as a hollow. */
  | { kind: 'hex'; size: number; colors: string[]; line: string; deep?: string }
  /** Small flecks: each cell of `size` picks one color; earlier colors are commoner. */
  | { kind: 'speckle'; size: number; colors: string[] }
  /** Soft-edged patches `size` across, as moss on rock or light on water. */
  | { kind: 'patches'; size: number; colors: string[] }
  /** One `base` color with clumps of the others scattered through it, as grass with patches of other grass, earth and stone: clumps about `size` across, ragged at the edges, covering about `amount` (0 to 0.8, 0.3) of the surface and placed by `seed`; each clump takes one of `colors` (earlier ones commoner). Unlike `patches` it never falls into a repeating pattern, however big the surface. */
  | { kind: 'clumps'; size: number; base: string; colors: string[]; amount?: number; seed?: number }
  /** For a `blocks` shape: each letter of the model takes its color. */
  | { kind: 'key'; colors: Record<string, string> }
  /** One paint where the surface faces up, another on the sides, another underneath. `up` (0 to 1, 0.6) is how near level a face must be to count as a top or an underside: higher keeps grass off steep banks. */
  | { kind: 'faces'; top?: PaintDoc; side: PaintDoc; under?: PaintDoc; up?: number }
  /** One paint under a height (or left of x, or behind z), another over it. */
  | { kind: 'split'; axis: 'x' | 'y' | 'z'; at: number; below: PaintDoc; above: PaintDoc }
  /** For a shape made of pieces (wall, steps, fence, arcade and the rest): each brick, block, post or stone takes one of `colors` (earlier ones commoner), and what lies between them `line`. `ordered` takes the colors in turn by the piece's number instead (a geode's rind and bands). */
  | { kind: 'pieces'; colors: string[]; line?: string; ordered?: boolean }
  /**
   * One paint within `within` of a shape, another further off: a pale shore where the sea meets a rock, a worn path
   * across grass. `at` measures at that height instead of the point's own, so the shape's outline at that level is a
   * line on the map (a path drawn as a `sweep` at height 0 marks the grass over it whatever its height).
   */
  | { kind: 'near'; shape: ShapeDoc; within: number; at?: number; near: PaintDoc; far: PaintDoc }
  /** Open water seen from above: broken wave lines across z, `size` apart, in `colors` [water, crest, trough]. */
  | { kind: 'waves'; size: number; colors: [string, string, string] }
  /**
   * Years of weather over another `paint`, drawn a grid cell at a time so it holds detail down to one blob: `stain`
   * gathers in thin streaks running down a wall from under each ledge, `every` apart in height (0.5) and up to `long`
   * (0.3) down, in about `streaks` (0 to 1, 0.35) of the wall's columns, fading as they go; in soft blotches about
   * `size` across (0.08) over `mottle` (0 to 1, 0.25) of every face; and solidly below `damp`, a height with a ragged
   * edge (a tide mark at a canal wall, rising damp). `seed` places it all.
   */
  | { kind: 'weathered'; paint: PaintDoc; stain: string; streaks?: number; every?: number; long?: number; mottle?: number; size?: number; damp?: number; seed?: number }
  /**
   * A small picture laid on a surface over another `paint`, a letter a pixel: a shop sign, a poster, a number on a
   * door, a chalk mark, a face on a clock. `rows` are the picture from its top row down, all the same length (at most
   * `DECAL_MOST` rows and letters a row); a letter in `colors` is that color (at most 15 of them), any other (a `.`)
   * lets the paint under it show. It is thrown along the axis `on` onto faces turned toward that axis (`side` 1, when
   * left out) or away from it (`side` -1), and reads the right way round from the side it faces (from above, with -z
   * at its top). `at` is its middle, `size` its height in the scene, its width following from the rows, and it reaches
   * `depth` either side of `at` along `on` (half its height when left out), so it marks one wall and not the next.
   * The pixel renderer draws it a pixel at a time, so keep a letter at least a pixel of the picture
   * (`size` over the rows about 0.013 or more); elsewhere it is as fine as the grid.
   */
  | { kind: 'decal'; paint: PaintDoc; rows: string[]; colors: Record<string, string>; on: 'x' | 'y' | 'z'; at: Vec3; size: number; side?: 1 | -1; depth?: number }

/**
 * When in the loop a move happens: [from, to] as shares of the loop (0 to 1). The move's `times` then fit between the
 * two, and for the rest of the loop the bone waits as the move starts and ends: a sprout or drift at nothing, a sway,
 * bob or pulse where its `phase` leaves it. `from` may be later than `to`, for a move that runs across the loop's
 * seam. This is how a scene tells a story: something appears at one moment, waves once at another and is gone.
 */
export type During = [number, number]

/** Every move repeats a whole number of `times` in the loop (or in its `during`), so the scene loops. */
export type MoveDoc =
  /**
   * Turns right round, `times` per loop (negative turns the other way). With `wind`, a thing the wind turns (a mill's
   * sails): `times` in a calm, `wind` times a loop in a gale and evenly between by the wind's level, a little quicker
   * in each gust (`CompiledScene.blow`). `wind` less `times` a whole number of times `WIND_MOST`, so it loops at each level.
   */
  | { kind: 'spin'; bone: string; axis: MoveAxis; times: number; phase?: number; during?: During; wind?: number }
  /**
   * Rocks to and fro by `degrees`. With `wind`, a thing the wind moves (a tree, a stalk, a flower): in a gale it leans
   * that many degrees downwind and swings wider, less in a lighter wind, gusting with it (`CompiledScene.blow`).
   */
  | { kind: 'sway'; bone: string; axis: MoveAxis; degrees: number; times: number; phase?: number; during?: During; wind?: number }
  /** Slides to and fro by `by`. */
  | { kind: 'bob'; bone: string; by: Vec3; times: number; phase?: number; during?: During }
  /** Is born, travels `by`, and fades away, over and over: smoke, sparks, bubbles, foam. `grow` is its size at birth and at the end. */
  | { kind: 'drift'; bone: string; by: Vec3; times: number; grow?: [number, number]; phase?: number; during?: During }
  /** Swells and shrinks between two sizes. */
  | { kind: 'pulse'; bone: string; size: [number, number]; times: number; phase?: number; during?: During }
  /**
   * Grows from nothing as you watch, stands, and shrinks away again before it starts over, `times` per loop: crystals,
   * icicles, a sprout. `rise` and `fall` are the shares of its time spent growing and shrinking (0.4 and 0.15 when left
   * out; together at most 1): small ones make a thing appear and vanish.
   */
  | { kind: 'sprout'; bone: string; times: number; phase?: number; during?: During; rise?: number; fall?: number }
  /**
   * Goes by, over and over: it travels `by` at an even speed, `times` per loop, small for a moment where it comes in
   * and where it leaves. `phase` (0 to 1) is how far along its way it is drawn in the description, so things spread
   * along a road are each drawn where they stand as the loop starts. What a runner on the spot runs past: fence
   * posts, trees, a sign.
   */
  | { kind: 'pass'; bone: string; by: Vec3; times: number; phase?: number; during?: During }
  /**
   * Gathers out of drifting motes, stands, and dissolves into them again, `times` per loop: the parts on this bone
   * itself (not on its children) come and go a blob at a time, each drifting up to about `by` (0.4 when left out)
   * as it shrinks to nothing. `rise` and `fall` are the shares of its time spent gathering and dissolving (0.3 and
   * 0.5 when left out; together at most 1). A beam of light that breaks up, a ghost, smoke.
   */
  | { kind: 'dissolve'; bone: string; times: number; by?: number; phase?: number; during?: During; rise?: number; fall?: number }
  /**
   * Rustles: every blob on this bone trembles on its own, as leaves do in moving air, by up to `by` (a cell or two:
   * 0.01 to 0.02), `times` beats a loop, each blob at a beat and way of its own (rustle.ts), while the bone itself holds
   * still or sways. The parts on this bone itself (not on its children) rustle. With `wind`, they tremble that many
   * times further in a gale, and less as the wind drops (`CompiledScene.blow`). Leaves, flowers, ivy, grass, a flag.
   */
  | { kind: 'rustle'; bone: string; by: number; times: number; phase?: number; during?: During; wind?: number }

/**
 * A fire that burns (fire.ts): fuel burning on a round bed heats the air over it, which rises, draws air in from the
 * sides and cools as it goes, and the flames are that hot gas. Their shape and height are not drawn: they follow from
 * the bed and from `height`, which says how long the gas holds its heat. Model the logs, the hearth or the wick as
 * parts; the fire is laid over them. Its light is one of the scene's `lights` that names it (`LightDoc.fire`).
 */
export interface FireDoc {
  /** The middle of the bed the fuel burns on (the top of the logs, a torch's head). */
  at: Vec3
  /** How far out from there the bed burns. */
  r: number
  /** About how tall the flames stand; 3.6 times `r` where left out. */
  height?: number
  /** Its colors from its coolest gas to its hottest (deep orange, orange, yellow, white-hot where left out); palette colors, so pixel art can show them. */
  colors?: [string, string, string, string]
  /** Sparks thrown a second; 1.5 where left out, 0 for none. */
  sparks?: number
  /** When it burns: 'dark' for a campfire or a torch that is lit when it gets dark, 'always' for one that never goes out. Left out, it always burns. */
  lit?: LitWhen
  /** Another fire of the same size burns differently with another seed. */
  seed?: number
  /** Under a roof (a hearth, a lantern): rain, snow and wind never reach it, so it burns as it is whatever the weather. */
  sheltered?: boolean
}

/** The colors of a fire when a scene names none: deep orange, orange, yellow, white-hot. */
export const FIRE_COLORS: [string, string, string, string] = ['#d9541e', '#f59a2a', '#ffd166', '#fff3b0']
/** The most fires a scene can have. */
export const MAX_FIRES = 10

/** A point light in a scene. */
export interface LightDoc {
  /** Where it is. */
  at: Vec3
  /** Its color. */
  color: string
  /**
   * When it shines: 'dark' (a lamp, a candle, a lit window, a campfire), 'night' (moonlight), 'day' or 'always'
   * (magic, lava, a crystal). Every light should say; left out, it always shines.
   */
  lit?: LitWhen
  /** 1 is a torch; 3 lights dark ground brightly. */
  strength: number
  /** How far it reaches. */
  range: number
  /** Flickers by this share of its strength, `times` per loop. */
  flicker?: { by: number; times: number }
  /**
   * It is the light of the scene's fire of this number (its place in `fires`): where the fire is played (`SceneFire`),
   * the light's strength follows how hard the fire burns from moment to moment, in place of `flicker`, which is what a
   * page that does not play the fire falls back on.
   */
  fire?: number
  /**
   * The bone that carries it: the light moves, turns and grows with that bone as the scene plays (a lantern in a hand,
   * a sun on an orrery's arm), `at` being where it is in the rest pose. Not with `shadows`.
   */
  bone?: string
  /** Goes round a circle of this radius about `at`, `times` per loop, starting `phase` (0 to 1) of the way round. */
  circle?: { r: number; times: number; phase?: number }
  /**
   * Casts shadows, worked out once when the scene is built, so they cost nothing as it plays and flicker with it. Only
   * the first four lights can, and not one that goes round a circle. Give it to a lamp or fire out in the open: a light
   * set inside something (a jar, a window, a hollow) to stand for its glow would shade everything outside.
   */
  shadows?: boolean
  /** Shines only for this share of the loop, [from, to], coming up over the first fifth of it and dying away over the last: a flash, a spell. */
  during?: During
  /**
   * With `shadows`: how much open room there is round the light, 0.15 where left out. Nothing nearer the light than
   * this shades it. A light in a small hollow (a stone lantern's light box) sets it to the hollow's size, or the stone
   * right round it is taken for part of the lamp and lets the light through.
   */
  clear?: number
  /**
   * It shines one way only: a cone with its tip at the light, down the way `toward` points (any length), `angle`
   * degrees (5 to 85) from its middle to its edge, fading over the outer `soft` share of that (0.35 where left out).
   * `air` is how much the air in the cone shows of it (1 where left out, 0 for none): a street lamp's cone on a damp
   * night, a headlight's beam. With `bone`, the cone turns with the bone. The pixel renderer draws it; the older blob
   * pages and Blocks light all round as if it were not said.
   */
  cone?: { toward: Vec3; angle: number; soft?: number; air?: number }
}

// --- Checking

const HEX = /^#[0-9a-f]{6}$/i
const LIT_WHENS: LitWhen[] = ['dark', 'night', 'day', 'always']
const AXES = ['x', 'y', 'z']
const SMALL_REACH = 4
const MAX_PARTS = 240
const SMALL_BONES = 64
const MAX_DEPTH = 6
const MAX_SCENE_LIGHTS = 4
/** Simple shapes in the whole scene, however they are joined. */
const MAX_SHAPES = 600
/** The most surface a scene's parts may have between them, by their boxes, in square units: a third over the fullest scene we ship (the dragon, about 160). Past it the build takes seconds and the blobs run to millions. */
const SMALL_SURFACE = 200
/** Every paint kind, in the order the checker names them; the record fails to compile when `PaintDoc` gains or loses one. */
const PAINT_KIND_SET: Record<Exclude<PaintDoc, string>['kind'], true> = {
  bands: true, bricks: true, boards: true, hex: true, speckle: true, patches: true, clumps: true, key: true,
  faces: true, split: true, pieces: true, near: true, waves: true, weathered: true, decal: true,
}
const PAINT_KINDS = Object.keys(PAINT_KIND_SET)
/** The most rows a decal has, and letters a row. */
export const DECAL_MOST = 48
/** How squarely a face must be turned toward a decal's axis to take it (the facing's share along the axis). */
export const DECAL_FACING = 0.3
type DecalPaint = Extract<PaintDoc, { kind: 'decal' }>
/** A decal's picture as numbers: each pixel 0 (clear) or one more than its color's place in `colors`, row by row from the top. */
export function decalGrid(p: DecalPaint): { wide: number; high: number; cells: Uint8Array; colors: string[] } {
  const keys = Object.keys(p.colors), wide = [...p.rows[0]].length, high = p.rows.length, cells = new Uint8Array(wide * high)
  p.rows.forEach((row, j) => [...row].forEach((ch, i) => { if (i < wide) cells[j * wide + i] = keys.indexOf(ch) + 1 }))
  return { wide, high, cells, colors: keys.map((k) => p.colors[k]) }
}
/**
 * Which of a decal's pixels lies at `q` on a face turned `n`: its number in the grid (row by row from the top), or -1
 * where the decal does not reach (off its picture, past its depth, or a face not turned its way). The pixel
 * renderer's reader does the same arithmetic (`PAINT.decal` in pixel/paint.ts): change both.
 */
export function decalPixel(p: DecalPaint, wide: number, high: number, q: ArrayLike<number>, n: ArrayLike<number>): number {
  const ax = IDX_OF[p.on], side = p.side ?? 1
  if (n[ax] * side <= DECAL_FACING) return -1
  const d = [q[0] - p.at[0], q[1] - p.at[1], q[2] - p.at[2]]
  if (Math.abs(d[ax]) >= (p.depth ?? p.size / 2)) return -1
  // across and up the picture, as read from the side it faces
  const u = ax === 0 ? -d[2] * side : ax === 1 ? d[0] : d[0] * side, v = ax === 1 ? -d[2] * side : d[1]
  const px = p.size / high, col = Math.floor(u / px + wide / 2), row = Math.floor(high / 2 - v / px)
  return col < 0 || col >= wide || row < 0 || row >= high ? -1 : row * wide + col
}
const IDX_OF = { x: 0, y: 1, z: 2 } as const
/** A `big` scene's room: reach, bones and surface. */
const BIG = { reach: 8, bones: 128, surface: 800 }
/** A `huge` scene's room. */
const HUGE = { reach: 40, bones: 230, surface: 24000 }
const MAX_MOVES_PER_BONE = 6
/** Specks in a whole scene: each is a bone of its own, posed every frame. */
const MAX_SPECKS = 300
/** A cell of a scene's water when it names none, and the most cells its grid may hold. */
const WATER_CELL = 0.022, MAX_WATER_CELLS = 40000
/** How far under the level the ground must lie for there to be water over it. */
const WATER_LEAST = 0.004
const SPECK_KINDS: SpeckKind[] = ['dust', 'embers', 'rain', 'snow', 'leaves', 'fireflies', 'bubbles', 'smoke']
/** A value for a message: only what is safe to print (anything can arrive from a prompt). */
const COVERS = ['snow', 'moss', 'dust']
const SHAPE_KINDS = ['sphere', 'ball', 'box', 'cylinder', 'cone', 'ring', 'roof', 'join', 'lathe', 'sweep', 'grow', 'text', 'blocks', 'wall', 'steps', 'fence', 'arcade', 'crystal', 'crystals', 'geode', 'columns', 'drips', 'flowstone', 'icicles', 'tree', 'cactus', 'rosette', 'brackets', 'brain', 'shell', 'horn', 'antler', 'ribs', 'land', 'butte', 'hoodoo', 'arch', 'mud', 'pebbles', 'drift', 'frost', 'cut', 'rough']
const BLENDS = ['smooth', 'chamfer', 'stairs']
/** The keys paints use, found anywhere inside one. */
const keysIn = (p: unknown): Record<string, unknown>[] => {
  if (typeof p !== 'object' || p === null) return []
  const q = p as Record<string, unknown>
  if (q.kind === 'key') return [q]
  return [q.top, q.side, q.under, q.below, q.above, q.paint].flatMap(keysIn)
}
const show = (v: unknown) => (typeof v === 'string' ? `'${v.slice(0, 40)}'` : typeof v === 'number' || typeof v === 'boolean' ? String(v) : v === undefined ? 'nothing' : `a ${Array.isArray(v) ? 'list' : typeof v}`)
/** Half the size of a sound shape's box, near enough: for adding up how much surface a scene has. */
function halfSize(s: ShapeDoc): Vec3 {
  switch (s.kind) {
    case 'sphere': return [s.r, s.r, s.r]
    case 'ball': return s.r
    case 'box': return s.half
    case 'cylinder': { const r = Math.max(s.r, s.rTop ?? 0); return [r, s.height / 2, r] }
    case 'cone': { const r = Math.max(s.r, s.rTo ?? 0); return [Math.abs(s.to[0] - s.from[0]) / 2 + r, Math.abs(s.to[1] - s.from[1]) / 2 + r, Math.abs(s.to[2] - s.from[2]) / 2 + r] }
    case 'ring': return [s.r + s.tube, s.tube, s.r + s.tube]
    case 'roof': return [s.half[0], s.height / 2, s.half[1]]
    case 'join': return s.shapes.map(halfSize).reduce((a, b) => [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])])
    case 'lathe': { const r = Math.max(...s.profile.map((q) => q[0])); return [r, (Math.max(...s.profile.map((q) => q[1])) - Math.min(...s.profile.map((q) => q[1]))) / 2, r] }
    case 'sweep': return [0, 1, 2].map((i) => (Math.max(...s.path.map((q) => q[i])) - Math.min(...s.path.map((q) => q[i]))) / 2 + Math.max(s.r, s.rTo ?? 0)) as Vec3
    case 'text': { const w = ((s.text.length * 4 - 1) * s.size) / 10; return s.facing === 'x' ? [s.depth / 2, s.size / 2, w] : [w, s.size / 2, s.depth / 2] }
    case 'blocks': return [(Math.max(...s.layers.flatMap((l) => l.map((r) => r.length))) * s.size) / 2, (s.layers.length * s.size) / 2, (Math.max(...s.layers.map((l) => l.length)) * s.size) / 2]
    case 'grow': { const h = growBounds(s).half, k = s.only === 'twigs' ? 0 : s.tips ?? 0; return [h[0] + k, h[1] + k, h[2] + k] }
    case 'wall': case 'arcade': {
      const r = s.kind === 'wall' ? (s.fallen ? s.thick / 2 + 0.2 + s.height * 0.35 : s.thick / 2) : s.thick / 2
      return [Math.abs(s.to[0] - s.from[0]) / 2 + r, s.height / 2, Math.abs(s.to[2] - s.from[2]) / 2 + r]
    }
    case 'steps': {
      const l = Math.hypot(s.dir[0], s.dir[1]) || 1, run = s.run * s.count
      return [Math.abs((s.dir[0] / l) * run) / 2 + s.width / 2, (s.rise * s.count) / 2, Math.abs((s.dir[1] / l) * run) / 2 + s.width / 2]
    }
    case 'fence': return [0, 1, 2].map((i) => (i === 1 ? s.height / 2 : (Math.max(...s.path.map((q) => q[i])) - Math.min(...s.path.map((q) => q[i]))) / 2 + s.post + s.height * 0.15)) as Vec3
    case 'crystal': { const e = [0, 1, 2].map((i) => Math.abs(s.dir[i]) / (Math.hypot(...s.dir) || 1) * s.length / 2 + s.r); return e as Vec3 }
    case 'crystals': return [s.size * 0.8 + s.r, s.size / 2 + s.r, s.size * 0.8 + s.r]
    case 'geode': return [s.r, s.r, s.r]
    case 'columns': return [s.r + s.cell, s.height / 2, s.r + s.cell]
    case 'drips': return [s.r, Math.abs(s.roof - s.at[1]) / 2, s.r]
    case 'flowstone': return [s.width / 2 + s.drop * 0.25, s.drop / 2, s.width / 2 + s.drop * 0.25]
    // only the icicles are drawn, under the host's edges: about a third of its box, as deep as they hang
    case 'icicles': { const h = halfSize(s.on); return [h[0] / 2, s.length / 2, h[2] / 2] }
    case 'tree': return [s.crown[0] + s.r, (s.height + s.crown[1] * 1.8) / 2, s.crown[2] + s.r]
    case 'cactus': return [s.r * 3, s.height / 2, s.r * 3]
    case 'rosette': return [s.r, s.r / 2, s.r]
    case 'brackets': return [s.r, (s.count * s.r * 0.55) / 2, s.r]
    case 'brain': return [s.r, s.r / 2, s.r]
    case 'shell': return [s.size / 2, s.size / 2 + (s.spire ?? 0) * s.size * 0.6, s.size / 2]
    case 'horn': case 'antler': return [s.length / 2, s.length / 2, s.length / 2]
    case 'ribs': { const l = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1], s.to[2] - s.from[2]); return [l / 2 + s.span, s.drop / 2, l / 2 + s.span] }
    case 'land': return [s.half[0], (Math.max(0, ...s.peaks.map((k) => k.h)) + (s.noise ?? 0) + (s.base ?? 0.2)) / 2, s.half[1]]
    case 'butte': return [s.r * (1.3 + (s.cap ?? 0)), s.height / 2, s.r * (1.3 + (s.cap ?? 0))]
    case 'hoodoo': return [s.r * 1.6, s.height / 2, s.r * 1.6]
    case 'arch': { const l = Math.hypot(s.to[0] - s.from[0], s.to[2] - s.from[2]); return [l / 2 + s.thick, s.height / 2, l / 2 + s.thick] }
    case 'mud': return [s.r, s.plate * 0.1, s.r]
    case 'pebbles': return [0, 1, 2].map((i) => (i === 1 ? s.size / 2 : (Math.max(...s.path.map((q) => q[i])) - Math.min(...s.path.map((q) => q[i]))) / 2 + s.width / 2)) as Vec3
    case 'drift': return [s.half[0], (s.pile ?? s.depth * 3) / 2 + s.depth, s.half[1]]
    case 'frost': return [s.r, s.r, s.r]
    case 'cut': case 'rough': return halfSize(s.shape)
  }
}

/** The shapes the `pieces` paint can paint, as they are or cut and roughened. */
const PIECED = ['wall', 'steps', 'fence', 'arcade', 'crystals', 'geode', 'columns', 'drips', 'icicles', 'shell', 'land', 'butte', 'hoodoo', 'arch', 'mud', 'pebbles', 'frost']
const hasPieces = (s: unknown): boolean => {
  if (typeof s !== 'object' || s === null) return false
  const q = s as Record<string, unknown>
  if (PIECED.includes(q.kind as string)) return true
  if (q.kind === 'cut' || q.kind === 'rough') return hasPieces(q.shape)
  if (q.kind === 'join' && Array.isArray(q.shapes)) return q.shapes.some(hasPieces)
  return false
}
const piecesIn = (p: unknown): boolean => {
  if (typeof p !== 'object' || p === null) return false
  const q = p as Record<string, unknown>
  if (q.kind === 'pieces') return true
  return [q.top, q.side, q.under, q.below, q.above].some(piecesIn)
}

/**
 * Everything wrong with a scene description, each as `where: what`. Empty when
 * it is sound. It takes anything, so it can check what came back from a prompt.
 */
export function checkScene(doc: unknown): string[] {
  const errs: string[] = []
  // a big place has more room in every way
  const huge = typeof doc === 'object' && doc !== null && (doc as { huge?: unknown }).huge === true
  const big = huge || (typeof doc === 'object' && doc !== null && (doc as { big?: unknown }).big === true)
  const room = huge ? HUGE : big ? BIG : { reach: SMALL_REACH, bones: SMALL_BONES, surface: SMALL_SURFACE }
  const REACH = room.reach, MAX_BONES = room.bones, MAX_SURFACE = room.surface
  // every mistake is counted, though only the first 40 are listed
  let found = 0
  const bad = (at: string, what: string) => { found++; if (errs.length < 40) errs.push(`${at}: ${what}`) }
  const obj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v)
  const num = (v: unknown, at: string, min: number, max: number) => {
    if (typeof v !== 'number' || !Number.isFinite(v)) { bad(at, 'must be a number'); return false }
    if (v < min || v > max) { bad(at, `must be from ${min} to ${max}`); return false }
    return true
  }
  const opt = (v: unknown, at: string, min: number, max: number) => v === undefined || num(v, at, min, max)
  const vec = (v: unknown, at: string, min = -REACH, max = REACH, n = 3) => {
    if (!Array.isArray(v) || v.length !== n) { bad(at, `must be ${n} numbers`); return false }
    return v.map((c, i) => num(c, `${at}[${i}]`, min, max)).every(Boolean)
  }
  const litWhen = (v: unknown, at: string) => { if (v !== undefined && !LIT_WHENS.includes(v as LitWhen)) bad(at, `must be one of ${LIT_WHENS.map((k) => `'${k}'`).join(', ')}`) }
  const hex = (v: unknown, at: string) => { if (typeof v !== 'string' || !HEX.test(v)) bad(at, "must be a color like '#a37a52'") }
  const hexes = (v: unknown, at: string, min: number, max: number) => {
    if (!Array.isArray(v) || v.length < min || v.length > max) { bad(at, `must be ${min} to ${max} colors`); return }
    v.forEach((c, i) => hex(c, `${at}[${i}]`))
  }
  const axis = (v: unknown, at: string) => { if (!AXES.includes(v as string)) bad(at, "must be 'x', 'y' or 'z'") }
  const turnAxis = (v: unknown, at: string) => {
    if (Array.isArray(v)) { vec(v, at, -1, 1); if (v.length === 3 && Math.hypot(Number(v[0]), Number(v[1]), Number(v[2])) < 0.5) bad(at, 'must point some way: [x, y, z] about 1 long') }
    else axis(v, at)
  }
  /** Each point of a path a little way from the one before, along the ground: a repeated point makes a piece with no length. */
  const apart = (path: unknown[], at: string) => {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i]
      if (Array.isArray(a) && Array.isArray(b) && Math.hypot(Number(b[0]) - Number(a[0]), Number(b[2]) - Number(a[2])) < 0.01) bad(`${at}[${i}]`, 'must be apart from the point before it along the ground')
    }
  }
  const count = (v: unknown, at: string, min: number, max: number, optional = false) => { if (optional && v === undefined) return; if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) bad(at, `must be a whole number from ${min} to ${max}`) }
  const sides = (v: unknown, at: string) => count(v, at, 3, 8, true)
  const beds = (v: unknown, at: string) => {
    if (v === undefined) return
    if (!Array.isArray(v) || !v.length || v.length > 12) { bad(at, 'must be a list of 1 to 12 beds'); return }
    v.forEach((b, i) => { if (!obj(b)) bad(`${at}[${i}]`, 'must be an object'); else { num(b.thick, `${at}[${i}].thick`, 0.01, 2); num(b.hard, `${at}[${i}].hard`, 0, 1) } })
  }
  const seed = (v: unknown, at: string) => { if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) bad(at, 'must be a whole number, 0 or more') }
  const during = (v: unknown, at: string) => {
    if (v === undefined) return
    if (!Array.isArray(v) || v.length !== 2 || v.some((k) => typeof k !== 'number' || !Number.isFinite(k) || k < 0 || k > 1)) bad(at, 'must be [from, to], two shares of the loop from 0 to 1')
    else if (spanOf(v as During) < 0.005) bad(at, 'must last at least 0.005 of the loop')
  }
  const whole = (v: unknown, at: string) => { if (typeof v !== 'number' || !Number.isInteger(v) || v === 0 || Math.abs(v) > 60) bad(at, 'must be a whole number of times per loop (not 0), so the scene loops') }

  if (!obj(doc)) return ['scene: must be an object']
  if (typeof doc.name !== 'string' || !doc.name.trim() || doc.name.length > 60) bad('name', 'must be a short name')
  num(doc.loop, 'loop', 4, 60)
  if (doc.light !== undefined) {
    if (!obj(doc.light)) bad('light', 'must be an object')
    else {
      if (doc.light.from !== undefined && vec(doc.light.from, 'light.from', -1, 1) && Math.hypot(...(doc.light.from as Vec3)) < 0.1) bad('light.from', 'must point somewhere')
      for (const k of ['ambient', 'shadow', 'ramp', 'crevice', 'wear', 'bounce']) opt(doc.light[k], `light.${k}`, 0, 1)
    }
  }
  hexes(doc.palette, 'palette', 2, MAX_PALETTE_SIZE)
  if (doc.lamps !== undefined && doc.lamps !== 'dark' && doc.lamps !== 'always') bad('lamps', "must be 'dark' or 'always'")
  checkTags(doc.tags, 'tags', bad)
  if (doc.sky !== undefined) hexes(doc.sky, 'sky', 2, 2)
  opt(doc.skyReach, 'skyReach', 0.05, 1)
  opt(doc.disc, 'disc', 0.4, 1)
  for (const k of ['trueShell', 'big', 'huge']) if (doc[k] !== undefined && typeof doc[k] !== 'boolean') bad(k, 'must be true or false')
  opt(doc.grid, 'grid', 0.5, 1.5)
  if (doc.look !== undefined) {
    if (!obj(doc.look)) bad('look', 'must be an object')
    else {
      opt(doc.look.dither, 'look.dither', 0, 1)
      opt(doc.look.glow, 'look.glow', 0, 4)
      for (const k of ['outline', 'edges', 'steps', 'selout']) if (doc.look[k] !== undefined && typeof doc.look[k] !== 'boolean') bad(`look.${k}`, 'must be true or false')
      for (const [k, most] of [['bands', 2], ['heat', 3]] as const) if (doc.look[k] !== undefined && (typeof doc.look[k] !== 'number' || !Number.isInteger(doc.look[k]) || doc.look[k] < 0 || doc.look[k] > most)) bad(`look.${k}`, `must be a whole number from 0 to ${most}`)
      if (doc.look.cycle !== undefined) {
        if (!Array.isArray(doc.look.cycle) || doc.look.cycle.length > 4) bad('look.cycle', 'must be a list of at most 4 cycles')
        else doc.look.cycle.forEach((c: unknown, i: number) => {
          if (!obj(c)) { bad(`look.cycle[${i}]`, 'must be an object'); return }
          hexes(c.colors, `look.cycle[${i}].colors`, 2, 8)
          if (typeof c.times !== 'number' || !Number.isInteger(c.times) || c.times < 1 || c.times > 600) bad(`look.cycle[${i}].times`, 'must be a whole number of steps a loop, 1 to 600, so the scene loops')
        })
      }
    }
  }
  if (!obj(doc.camera)) bad('camera', 'must be an object')
  else {
    vec(doc.camera.target, 'camera.target')
    num(doc.camera.distance, 'camera.distance', 0.5, huge ? 120 : 20)
    num(doc.camera.azimuth, 'camera.azimuth', -360, 360)
    num(doc.camera.elevation, 'camera.elevation', -10, 89)
    opt(doc.camera.swing, 'camera.swing', 0, 60)
  }
  if (doc.setting !== undefined && !SCENE_SETTINGS.includes(doc.setting as SceneSetting)) bad('setting', `must be one of ${SCENE_SETTINGS.join(', ')}`)
  if (doc.outdoors !== undefined && doc.setting !== undefined && doc.setting !== 'enclosed') bad('outdoors', "is the opening of an 'enclosed' scene: this one's setting is " + doc.setting)
  if (doc.outdoors !== undefined) {
    if (!obj(doc.outdoors)) bad('outdoors', 'must be an object')
    else {
      const o = doc.outdoors
      if (!Array.isArray(o.at) || o.at.length !== 2 || o.at.some((v: unknown) => typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > REACH)) bad('outdoors.at', `must be [x, z] within ${REACH} of the middle`)
      num(o.half, 'outdoors.half', 0.3, REACH); num(o.top, 'outdoors.top', 0.2, REACH * 2)
    }
  }

  const names = new Set<string>()
  // bones marked as props, and those riding on them
  const marked = new Set<string>(), propNames = new Set<string>()
  if (doc.bones !== undefined) {
    if (!Array.isArray(doc.bones) || doc.bones.length > MAX_BONES) bad('bones', `must be a list of at most ${MAX_BONES}`)
    else doc.bones.forEach((b: unknown, i: number) => {
      const at = `bones[${i}]`
      if (!obj(b)) { bad(at, 'must be an object'); return }
      if (typeof b.name !== 'string' || !b.name || b.name === 'land') bad(`${at}.name`, "must be a name (not 'land', which is the ground itself)")
      else if (names.has(b.name)) bad(`${at}.name`, `'${b.name}' is used twice`)
      vec(b.at, `${at}.at`)
      if (b.parent !== undefined && !names.has(b.parent as string)) bad(`${at}.parent`, `${show(b.parent)} is not a bone named earlier in the list`)
      if (b.prop !== undefined) {
        if (typeof b.prop !== 'string' || !b.prop.trim() || b.prop.length > 40) bad(`${at}.prop`, 'must be a name of at most 40 characters')
        else if (propNames.has(b.prop)) bad(`${at}.prop`, `'${b.prop}' names two props`)
        else propNames.add(b.prop)
        if (typeof b.parent === 'string' && marked.has(b.parent)) bad(`${at}.prop`, `rides on '${b.parent}', which is a prop already: mark one or the other`)
      }
      if (b.cutaway !== undefined && typeof b.cutaway !== 'boolean') bad(`${at}.cutaway`, 'must be true or false')
      if (b.tags !== undefined) {
        if (b.prop === undefined) bad(`${at}.tags`, 'only a bone marked as a prop takes tags')
        checkTags(b.tags, `${at}.tags`, bad)
      }
      if (typeof b.name === 'string') {
        names.add(b.name)
        if (b.prop !== undefined || (typeof b.parent === 'string' && marked.has(b.parent))) marked.add(b.name)
      }
    })
  }
  const bone = (v: unknown, at: string) => { if (typeof v !== 'string' || !names.has(v)) bad(at, `${show(v)} is not one of the bones`) }

  let shapes = 0, surface = 0
  const shape = (s: unknown, at: string, depth: number) => {
    if (!obj(s)) { bad(at, 'must be a shape'); return }
    shapes++
    if (depth > MAX_DEPTH) { bad(at, 'shapes are nested too deep'); return }
    switch (s.kind) {
      case 'sphere': vec(s.at, `${at}.at`); num(s.r, `${at}.r`, 0.001, REACH); break
      case 'ball': vec(s.at, `${at}.at`); vec(s.r, `${at}.r`, 0.001, REACH); break
      case 'box': vec(s.at, `${at}.at`); vec(s.half, `${at}.half`, 0.001, REACH); opt(s.round, `${at}.round`, 0, 1); break
      case 'cylinder': vec(s.at, `${at}.at`); num(s.height, `${at}.height`, 0.001, REACH); num(s.r, `${at}.r`, 0.001, REACH); opt(s.rTop, `${at}.rTop`, 0, REACH); break
      case 'cone': vec(s.from, `${at}.from`); vec(s.to, `${at}.to`); num(s.r, `${at}.r`, 0.001, REACH); opt(s.rTo, `${at}.rTo`, 0, REACH); break
      case 'ring': vec(s.at, `${at}.at`); num(s.r, `${at}.r`, 0.001, REACH); num(s.tube, `${at}.tube`, 0.001, REACH); break
      case 'roof': vec(s.at, `${at}.at`); vec(s.half, `${at}.half`, 0.001, REACH, 2); num(s.height, `${at}.height`, 0.001, REACH); break
      case 'join':
        if (!Array.isArray(s.shapes) || !s.shapes.length || s.shapes.length > 40) bad(`${at}.shapes`, 'must be a list of 1 to 40 shapes')
        else s.shapes.forEach((k: unknown, i: number) => shape(k, `${at}.shapes[${i}]`, depth + 1))
        if (s.blend !== undefined) {
          if (!BLENDS.includes(s.blend as string)) bad(`${at}.blend`, `must be one of ${BLENDS.map((b) => `'${b}'`).join(', ')}`)
          num(s.by, `${at}.by`, 0.005, 1)
          if (s.steps !== undefined && (typeof s.steps !== 'number' || !Number.isInteger(s.steps) || s.steps < 1 || s.steps > 8)) bad(`${at}.steps`, 'must be a whole number from 1 to 8')
        } else if (s.by !== undefined || s.steps !== undefined) bad(`${at}.blend`, 'is needed for by or steps')
        break
      case 'lathe':
        vec(s.at, `${at}.at`)
        if (!Array.isArray(s.profile) || s.profile.length < 2 || s.profile.length > 24) bad(`${at}.profile`, 'must be a list of 2 to 24 [radius, height] pairs')
        else s.profile.forEach((q: unknown, i: number) => vec(q, `${at}.profile[${i}]`, 0, REACH, 2))
        break
      case 'sweep':
        if (!Array.isArray(s.path) || s.path.length < 2 || s.path.length > 16) bad(`${at}.path`, 'must be a list of 2 to 16 points')
        else s.path.forEach((q: unknown, i: number) => vec(q, `${at}.path[${i}]`))
        num(s.r, `${at}.r`, 0.001, REACH); opt(s.rTo, `${at}.rTo`, 0, REACH)
        break
      case 'grow':
        if (!GROW_STYLES.includes(s.style as GrowStyle)) bad(`${at}.style`, `${show(s.style)} is not a style (${GROW_STYLES.join(', ')})`)
        vec(s.at, `${at}.at`); num(s.size, `${at}.size`, 0.02, REACH); num(s.r, `${at}.r`, 0.002, REACH)
        if (typeof s.seed !== 'number' || !Number.isInteger(s.seed) || s.seed < 0) bad(`${at}.seed`, 'must be a whole number, 0 or more')
        if (s.depth !== undefined && (typeof s.depth !== 'number' || !Number.isInteger(s.depth) || s.depth < 1 || s.depth > 6)) bad(`${at}.depth`, 'must be a whole number from 1 to 6')
        if (s.branches !== undefined && (typeof s.branches !== 'number' || !Number.isInteger(s.branches) || s.branches < 1 || s.branches > 9)) bad(`${at}.branches`, 'must be a whole number from 1 to 9')
        opt(s.tips, `${at}.tips`, 0, REACH)
        if (s.only !== undefined && s.only !== 'twigs' && s.only !== 'tips') bad(`${at}.only`, "must be 'twigs' or 'tips'")
        if (s.only === 'tips' && !s.tips) bad(`${at}.tips`, "is needed when only is 'tips'")
        break
      case 'text':
        vec(s.at, `${at}.at`); num(s.size, `${at}.size`, 0.05, REACH); num(s.depth, `${at}.depth`, 0.005, REACH)
        if (typeof s.text !== 'string' || !s.text.length || s.text.length > 24) bad(`${at}.text`, 'must be 1 to 24 characters')
        else { const odd = [...s.text.toUpperCase()].find((c) => !(c in LETTERS)); if (odd !== undefined) bad(`${at}.text`, `can't draw ${show(odd)}: letters, digits, space and . , ! ? - : only`) }
        if (s.facing !== undefined && s.facing !== 'x' && s.facing !== 'z') bad(`${at}.facing`, "must be 'x' or 'z'")
        break
      case 'blocks': {
        vec(s.at, `${at}.at`); num(s.size, `${at}.size`, 0.01, REACH)
        const rows = Array.isArray(s.layers) ? s.layers : undefined
        if (!rows || !rows.length || rows.length > 24) { bad(`${at}.layers`, 'must be a list of 1 to 24 layers'); break }
        rows.forEach((l: unknown, j: number) => {
          if (!Array.isArray(l) || !l.length || l.length > 24) bad(`${at}.layers[${j}]`, 'must be a list of 1 to 24 rows')
          else l.forEach((r: unknown, k: number) => {
            if (typeof r !== 'string' || !r.length || r.length > 24) bad(`${at}.layers[${j}][${k}]`, 'must be a row of 1 to 24 letters')
            else if (/['"`\\]/.test(r)) bad(`${at}.layers[${j}][${k}]`, 'must not hold quotes or backslashes')
          })
        })
        break
      }
      case 'wall':
        vec(s.from, `${at}.from`); vec(s.to, `${at}.to`); num(s.height, `${at}.height`, 0.02, REACH); num(s.thick, `${at}.thick`, 0.01, 1)
        if (s.brick !== undefined) vec(s.brick, `${at}.brick`, 0.02, 1, 2)
        opt(s.jitter, `${at}.jitter`, 0, 1); opt(s.ruin, `${at}.ruin`, 0, 1); opt(s.missing, `${at}.missing`, 0, 0.5)
        if (s.fallen !== undefined && (typeof s.fallen !== 'number' || !Number.isInteger(s.fallen) || s.fallen < 0 || s.fallen > 60)) bad(`${at}.fallen`, 'must be a whole number from 0 to 60')
        seed(s.seed, `${at}.seed`)
        if (Array.isArray(s.from) && Array.isArray(s.to) && Math.hypot((s.to[0] as number) - (s.from[0] as number), (s.to[2] as number) - (s.from[2] as number)) < 0.05) bad(`${at}.to`, 'must be apart from from along the ground')
        break
      case 'steps':
        vec(s.at, `${at}.at`); vec(s.dir, `${at}.dir`, -1, 1, 2)
        if (Array.isArray(s.dir) && Math.hypot(Number(s.dir[0]) || 0, Number(s.dir[1]) || 0) < 0.1) bad(`${at}.dir`, 'must point somewhere along the ground')
        if (typeof s.count !== 'number' || !Number.isInteger(s.count) || s.count < 1 || s.count > 24) bad(`${at}.count`, 'must be a whole number from 1 to 24')
        num(s.rise, `${at}.rise`, 0.01, 1); num(s.run, `${at}.run`, 0.01, 1); num(s.width, `${at}.width`, 0.02, REACH); opt(s.wear, `${at}.wear`, 0, 1)
        seed(s.seed, `${at}.seed`)
        break
      case 'fence':
        if (!Array.isArray(s.path) || s.path.length < 2 || s.path.length > 16) bad(`${at}.path`, 'must be a list of 2 to 16 points')
        else { s.path.forEach((q: unknown, i: number) => vec(q, `${at}.path[${i}]`)); apart(s.path, `${at}.path`) }
        num(s.bay, `${at}.bay`, 0.05, REACH); num(s.height, `${at}.height`, 0.02, 2); num(s.post, `${at}.post`, 0.003, 0.2)
        if (typeof s.rails !== 'number' || !Number.isInteger(s.rails) || s.rails < 1 || s.rails > 4) bad(`${at}.rails`, 'must be a whole number from 1 to 4')
        opt(s.lean, `${at}.lean`, 0, 1); opt(s.missing, `${at}.missing`, 0, 1); opt(s.sag, `${at}.sag`, 0, 1)
        seed(s.seed, `${at}.seed`)
        break
      case 'arcade':
        vec(s.from, `${at}.from`); vec(s.to, `${at}.to`); num(s.height, `${at}.height`, 0.05, REACH); num(s.thick, `${at}.thick`, 0.01, 1)
        if (typeof s.bays !== 'number' || !Number.isInteger(s.bays) || s.bays < 1 || s.bays > 16) bad(`${at}.bays`, 'must be a whole number from 1 to 16')
        num(s.pillar, `${at}.pillar`, 0.01, REACH); opt(s.spring, `${at}.spring`, 0, REACH); opt(s.course, `${at}.course`, 0.01, 1); opt(s.ruin, `${at}.ruin`, 0, 1)
        if (s.seed !== undefined) seed(s.seed, `${at}.seed`)
        if (s.arch !== undefined && !ARCHES.includes(s.arch as never)) bad(`${at}.arch`, `must be one of ${ARCHES.map((k) => `'${k}'`).join(', ')}`)
        if (Array.isArray(s.from) && Array.isArray(s.to) && typeof s.bays === 'number' && typeof s.pillar === 'number' && Math.hypot((s.to[0] as number) - (s.from[0] as number), (s.to[2] as number) - (s.from[2] as number)) / s.bays <= s.pillar) bad(`${at}.pillar`, 'leaves no room for an opening in each bay')
        break
      case 'crystal':
        vec(s.at, `${at}.at`); vec(s.dir, `${at}.dir`, -1, 1); num(s.length, `${at}.length`, 0.01, REACH); num(s.r, `${at}.r`, 0.003, 1)
        if (Array.isArray(s.dir) && Math.hypot(...s.dir.map((c) => Number(c) || 0)) < 0.1) bad(`${at}.dir`, 'must point somewhere')
        sides(s.sides, `${at}.sides`); opt(s.tip, `${at}.tip`, 0.1, 0.8); count(s.chips, `${at}.chips`, 0, 6, true); seed(s.seed, `${at}.seed`)
        break
      case 'crystals':
        vec(s.at, `${at}.at`); count(s.count, `${at}.count`, 1, 40); num(s.size, `${at}.size`, 0.01, REACH); num(s.r, `${at}.r`, 0.003, 1)
        opt(s.spread, `${at}.spread`, 0, 85); sides(s.sides, `${at}.sides`); count(s.chips, `${at}.chips`, 0, 6, true); seed(s.seed, `${at}.seed`)
        break
      case 'geode':
        vec(s.at, `${at}.at`); num(s.r, `${at}.r`, 0.03, 2); vec(s.open, `${at}.open`, -1, 1)
        if (Array.isArray(s.open) && Math.hypot(...s.open.map((c) => Number(c) || 0)) < 0.1) bad(`${at}.open`, 'must point somewhere')
        opt(s.rind, `${at}.rind`, 0.05, 0.4); count(s.bands, `${at}.bands`, 1, 8, true); opt(s.lining, `${at}.lining`, 0.05, 0.4); seed(s.seed, `${at}.seed`)
        break
      case 'columns':
        vec(s.at, `${at}.at`); num(s.r, `${at}.r`, 0.05, 3); num(s.cell, `${at}.cell`, 0.02, 1); num(s.height, `${at}.height`, 0.02, REACH)
        if (s.rise !== undefined && !RISES.includes(s.rise as never)) bad(`${at}.rise`, `must be one of ${RISES.map((k) => `'${k}'`).join(', ')}`)
        if (typeof s.r === 'number' && typeof s.cell === 'number' && s.r / s.cell > 30) bad(`${at}.cell`, 'is too small for the field: at most 30 columns across its radius')
        seed(s.seed, `${at}.seed`)
        break
      case 'drips':
        vec(s.at, `${at}.at`); num(s.r, `${at}.r`, 0.01, 3); num(s.roof, `${at}.roof`, -REACH, REACH); count(s.count, `${at}.count`, 1, 60); num(s.length, `${at}.length`, 0.01, REACH)
        if (Array.isArray(s.at) && typeof s.roof === 'number' && s.roof <= (s.at[1] as number) + 0.05) bad(`${at}.roof`, 'must be above the floor at at')
        seed(s.seed, `${at}.seed`)
        break
      case 'flowstone':
        vec(s.at, `${at}.at`); vec(s.along, `${at}.along`, -1, 1, 2); num(s.width, `${at}.width`, 0.02, REACH); num(s.drop, `${at}.drop`, 0.02, REACH)
        if (Array.isArray(s.along) && Math.hypot(Number(s.along[0]) || 0, Number(s.along[1]) || 0) < 0.1) bad(`${at}.along`, 'must point somewhere along the ground')
        opt(s.folds, `${at}.folds`, 1, 20); seed(s.seed, `${at}.seed`)
        break
      case 'icicles':
        shape(s.on, `${at}.on`, depth + 1); num(s.every, `${at}.every`, 0.01, 1); num(s.length, `${at}.length`, 0.01, 2); opt(s.above, `${at}.above`, -REACH, REACH); seed(s.seed, `${at}.seed`)
        break
      case 'tree':
        vec(s.at, `${at}.at`); num(s.height, `${at}.height`, 0, REACH); vec(s.crown, `${at}.crown`, 0.05, 2); num(s.r, `${at}.r`, 0.005, 0.5)
        count(s.points, `${at}.points`, 10, 400, true); opt(s.leaves, `${at}.leaves`, 0, 0.5)
        if (s.only !== undefined && s.only !== 'limbs' && s.only !== 'leaves') bad(`${at}.only`, "must be 'limbs' or 'leaves'")
        if (s.only === 'leaves' && !s.leaves) bad(`${at}.leaves`, "is needed when only is 'leaves'")
        seed(s.seed, `${at}.seed`)
        break
      case 'cactus': vec(s.at, `${at}.at`); num(s.height, `${at}.height`, 0.05, REACH); num(s.r, `${at}.r`, 0.01, 1); count(s.ribs, `${at}.ribs`, 3, 24, true); count(s.arms, `${at}.arms`, 0, 4, true); seed(s.seed, `${at}.seed`); break
      case 'rosette': vec(s.at, `${at}.at`); num(s.r, `${at}.r`, 0.02, 1); count(s.leaves, `${at}.leaves`, 3, 60); seed(s.seed, `${at}.seed`); break
      case 'brackets':
        vec(s.at, `${at}.at`); vec(s.facing, `${at}.facing`, -1, 1, 2); num(s.r, `${at}.r`, 0.01, 1); count(s.count, `${at}.count`, 1, 8); seed(s.seed, `${at}.seed`)
        if (Array.isArray(s.facing) && Math.hypot(Number(s.facing[0]) || 0, Number(s.facing[1]) || 0) < 0.1) bad(`${at}.facing`, 'must point somewhere along the ground')
        break
      case 'brain': vec(s.at, `${at}.at`); num(s.r, `${at}.r`, 0.03, 2); opt(s.groove, `${at}.groove`, 0.01, 1); seed(s.seed, `${at}.seed`); break
      case 'shell': vec(s.at, `${at}.at`); num(s.size, `${at}.size`, 0.03, 2); opt(s.turns, `${at}.turns`, 1, 6); opt(s.spire, `${at}.spire`, 0, 1); opt(s.facing, `${at}.facing`, -360, 360); break
      case 'horn':
        vec(s.at, `${at}.at`); vec(s.dir, `${at}.dir`, -1, 1); num(s.length, `${at}.length`, 0.02, 2); num(s.r, `${at}.r`, 0.003, 0.5)
        opt(s.curl, `${at}.curl`, -1.5, 1.5); opt(s.twist, `${at}.twist`, -1, 1); opt(s.ridges, `${at}.ridges`, 0, 40)
        if (Array.isArray(s.dir) && Math.hypot(...s.dir.map((c) => Number(c) || 0)) < 0.1) bad(`${at}.dir`, 'must point somewhere')
        break
      case 'antler':
        vec(s.at, `${at}.at`); vec(s.dir, `${at}.dir`, -1, 1); num(s.length, `${at}.length`, 0.02, 2); num(s.r, `${at}.r`, 0.003, 0.5); count(s.tines, `${at}.tines`, 1, 8); seed(s.seed, `${at}.seed`)
        if (Array.isArray(s.dir) && Math.hypot(...s.dir.map((c) => Number(c) || 0)) < 0.1) bad(`${at}.dir`, 'must point somewhere')
        break
      case 'ribs':
        vec(s.from, `${at}.from`); vec(s.to, `${at}.to`); count(s.count, `${at}.count`, 1, 16); num(s.span, `${at}.span`, 0.01, 2); num(s.drop, `${at}.drop`, 0, 2); num(s.r, `${at}.r`, 0.003, 0.3)
        if (Array.isArray(s.from) && Array.isArray(s.to) && Math.hypot(...s.from.map((c, i) => (Number(c) || 0) - (Number((s.to as unknown[])[i]) || 0))) < 0.05) bad(`${at}.to`, 'must be apart from from')
        break
      case 'land':
        vec(s.at, `${at}.at`); vec(s.half, `${at}.half`, 0.1, REACH, 2); opt(s.base, `${at}.base`, 0, 2); opt(s.noise, `${at}.noise`, 0, 1)
        if (!Array.isArray(s.peaks) || s.peaks.length > 16) bad(`${at}.peaks`, 'must be a list of at most 16')
        else s.peaks.forEach((k: unknown, i: number) => {
          if (!obj(k)) { bad(`${at}.peaks[${i}]`, 'must be an object'); return }
          vec(k.at, `${at}.peaks[${i}].at`, -REACH, REACH, 2); num(k.h, `${at}.peaks[${i}].h`, -2, 3); num(k.r, `${at}.peaks[${i}].r`, 0.05, REACH)
        })
        count(s.drops, `${at}.drops`, 0, MAX_DROPS, true); opt(s.slump, `${at}.slump`, 0, 1); beds(s.beds, `${at}.beds`); seed(s.seed, `${at}.seed`)
        break
      case 'butte': vec(s.at, `${at}.at`); num(s.r, `${at}.r`, 0.02, 2); num(s.height, `${at}.height`, 0.05, REACH); beds(s.beds, `${at}.beds`); opt(s.wear, `${at}.wear`, 0, 0.8); opt(s.cap, `${at}.cap`, 0, 1.5); seed(s.seed, `${at}.seed`); break
      case 'hoodoo': vec(s.at, `${at}.at`); num(s.height, `${at}.height`, 0.05, REACH); num(s.r, `${at}.r`, 0.01, 1); seed(s.seed, `${at}.seed`); break
      case 'arch':
        vec(s.from, `${at}.from`); vec(s.to, `${at}.to`); num(s.height, `${at}.height`, 0.1, REACH); num(s.thick, `${at}.thick`, 0.02, 1); opt(s.soft, `${at}.soft`, 0.15, 0.7); beds(s.beds, `${at}.beds`); seed(s.seed, `${at}.seed`)
        if (Array.isArray(s.from) && Array.isArray(s.to) && Math.hypot((s.to[0] as number) - (s.from[0] as number), (s.to[2] as number) - (s.from[2] as number)) < 0.1) bad(`${at}.to`, 'must be apart from from along the ground')
        break
      case 'mud': vec(s.at, `${at}.at`); num(s.r, `${at}.r`, 0.05, 3); num(s.plate, `${at}.plate`, 0.03, 1); opt(s.curl, `${at}.curl`, 0, 1); seed(s.seed, `${at}.seed`); break
      case 'pebbles':
        if (!Array.isArray(s.path) || s.path.length < 2 || s.path.length > 16) bad(`${at}.path`, 'must be a list of 2 to 16 points')
        else { s.path.forEach((q: unknown, i: number) => vec(q, `${at}.path[${i}]`)); apart(s.path, `${at}.path`) }
        num(s.width, `${at}.width`, 0.02, 2); count(s.count, `${at}.count`, 1, 200); num(s.size, `${at}.size`, 0.005, 0.5); seed(s.seed, `${at}.seed`)
        break
      case 'drift':
        if (depth > 0) bad(`${at}.kind`, "a drift lies over the parts before it, so it must be a part's own shape")
        vec(s.at, `${at}.at`); vec(s.half, `${at}.half`, 0.05, REACH, 2); num(s.depth, `${at}.depth`, 0.005, 0.5)
        vec(s.wind, `${at}.wind`, -1, 1, 2); opt(s.pile, `${at}.pile`, 0, 1); opt(s.reach, `${at}.reach`, 0.5, 20); opt(s.pathWidth, `${at}.pathWidth`, 0.02, 2)
        if (s.path !== undefined) {
          if (!Array.isArray(s.path) || s.path.length < 2 || s.path.length > 16) bad(`${at}.path`, 'must be a list of 2 to 16 points')
          else { s.path.forEach((q: unknown, i: number) => vec(q, `${at}.path[${i}]`)); apart(s.path, `${at}.path`) }
        }
        seed(s.seed, `${at}.seed`)
        break
      case 'frost':
        vec(s.at, `${at}.at`); vec(s.facing, `${at}.facing`, -1, 1)
        if (Array.isArray(s.facing) && Math.hypot(...(s.facing as number[]).map((v) => Number(v) || 0)) < 0.1) bad(`${at}.facing`, 'must point somewhere')
        num(s.r, `${at}.r`, 0.02, 2); count(s.arms, `${at}.arms`, 1, 8, true); seed(s.seed, `${at}.seed`)
        if (s.stage !== undefined) {
          vec(s.stage, `${at}.stage`, 0, 1, 2)
          if (Array.isArray(s.stage) && !((s.stage[0] as number) + 0.05 <= (s.stage[1] as number))) bad(`${at}.stage`, 'must run from a share to one at least 0.05 later')
        }
        break
      case 'cut': shape(s.shape, `${at}.shape`, depth + 1); shape(s.hole, `${at}.hole`, depth + 1); break
      case 'rough': shape(s.shape, `${at}.shape`, depth + 1); num(s.by, `${at}.by`, 0, 0.3); opt(s.scale, `${at}.scale`, 0.02, REACH); break
      default: bad(`${at}.kind`, `${show(s.kind)} is not a shape (${SHAPE_KINDS.join(', ')})`)
    }
  }
  const paint = (p: unknown, at: string, depth: number) => {
    if (typeof p === 'string') { hex(p, at); return }
    if (!obj(p)) { bad(at, 'must be a color or a paint'); return }
    if (depth > MAX_DEPTH) { bad(at, 'paints are nested too deep'); return }
    switch (p.kind) {
      case 'bands': axis(p.axis, `${at}.axis`); num(p.size, `${at}.size`, 0.005, REACH); hexes(p.colors, `${at}.colors`, 2, 8); break
      case 'bricks': vec(p.size, `${at}.size`, 0.01, REACH, 2); hexes(p.colors, `${at}.colors`, 1, 8); hex(p.line, `${at}.line`); break
      case 'boards': vec(p.size, `${at}.size`, 0.01, REACH, 2); hexes(p.colors, `${at}.colors`, 1, 8); hex(p.line, `${at}.line`); if (p.axis !== undefined && p.axis !== 'x' && p.axis !== 'z') bad(`${at}.axis`, `${show(p.axis)} must be 'x' or 'z'`); break
      case 'hex': num(p.size, `${at}.size`, 0.03, REACH); hexes(p.colors, `${at}.colors`, 1, 8); hex(p.line, `${at}.line`); if (p.deep !== undefined) hex(p.deep, `${at}.deep`); break
      case 'key':
        if (!obj(p.colors) || !Object.keys(p.colors).length) bad(`${at}.colors`, 'must map letters to colors')
        else for (const [k, c] of Object.entries(p.colors)) { if ([...k].length !== 1) bad(`${at}.colors`, `${show(k)} is not one letter`); hex(c, `${at}.colors.${k}`) }
        break
      case 'speckle': case 'patches': num(p.size, `${at}.size`, 0.005, REACH); hexes(p.colors, `${at}.colors`, 2, 8); break
      case 'clumps': num(p.size, `${at}.size`, 0.02, REACH); hex(p.base, `${at}.base`); hexes(p.colors, `${at}.colors`, 1, 8); opt(p.amount, `${at}.amount`, 0, 0.8); opt(p.seed, `${at}.seed`, 0, 1e9); break
      case 'faces':
        opt(p.up, `${at}.up`, 0, 1)
        paint(p.side, `${at}.side`, depth + 1)
        if (p.top !== undefined) paint(p.top, `${at}.top`, depth + 1)
        if (p.under !== undefined) paint(p.under, `${at}.under`, depth + 1)
        break
      case 'split': axis(p.axis, `${at}.axis`); num(p.at, `${at}.at`, -REACH, REACH); paint(p.below, `${at}.below`, depth + 1); paint(p.above, `${at}.above`, depth + 1); break
      case 'pieces':
        hexes(p.colors, `${at}.colors`, 1, 8); if (p.line !== undefined) hex(p.line, `${at}.line`)
        if (p.ordered !== undefined && typeof p.ordered !== 'boolean') bad(`${at}.ordered`, 'must be true or false')
        break
      case 'near':
        shape(p.shape, `${at}.shape`, depth + 1); num(p.within, `${at}.within`, 0, REACH); opt(p.at, `${at}.at`, -REACH, REACH)
        paint(p.near, `${at}.near`, depth + 1); paint(p.far, `${at}.far`, depth + 1)
        break
      case 'waves': num(p.size, `${at}.size`, 0.02, REACH); hexes(p.colors, `${at}.colors`, 3, 3); break
      case 'weathered':
        paint(p.paint, `${at}.paint`, depth + 1); hex(p.stain, `${at}.stain`)
        opt(p.streaks, `${at}.streaks`, 0, 1); opt(p.every, `${at}.every`, 0.05, REACH); opt(p.long, `${at}.long`, 0.01, REACH)
        opt(p.mottle, `${at}.mottle`, 0, 1); opt(p.size, `${at}.size`, 0.01, REACH); opt(p.damp, `${at}.damp`, -REACH, REACH); opt(p.seed, `${at}.seed`, 0, 1e9)
        break
      case 'decal': {
        paint(p.paint, `${at}.paint`, depth + 1); axis(p.on, `${at}.on`); vec(p.at, `${at}.at`, -REACH, REACH, 3); num(p.size, `${at}.size`, 0.01, REACH)
        if (p.side !== undefined && p.side !== 1 && p.side !== -1) bad(`${at}.side`, 'must be 1 or -1')
        opt(p.depth, `${at}.depth`, 0.001, REACH)
        if (!obj(p.colors) || !Object.keys(p.colors).length || Object.keys(p.colors).length > 15) bad(`${at}.colors`, 'must map 1 to 15 letters to colors')
        else for (const [k, c] of Object.entries(p.colors)) { if ([...k].length !== 1) bad(`${at}.colors`, `${show(k)} is not one letter`); hex(c, `${at}.colors.${k}`) }
        const rows = p.rows
        if (!Array.isArray(rows) || !rows.length || rows.length > DECAL_MOST || rows.some((r) => typeof r !== 'string')) bad(`${at}.rows`, `must be 1 to ${DECAL_MOST} rows of letters, top row first`)
        else {
          const wide = [...(rows[0] as string)].length
          if (!wide || wide > DECAL_MOST) bad(`${at}.rows[0]`, `must be 1 to ${DECAL_MOST} letters`)
          rows.forEach((r, j) => { if ([...(r as string)].length !== wide) bad(`${at}.rows[${j}]`, `must be ${wide} letters, as the first row is`) })
        }
        break
      }
      default: bad(`${at}.kind`, `${show(p.kind)} is not a paint (${PAINT_KINDS.join(', ')})`)
    }
  }
  if (doc.materials !== undefined) {
    if (!obj(doc.materials)) bad('materials', 'must be an object of materials by name')
    else for (const [name, m] of Object.entries(doc.materials)) {
      const at = `materials.${name}`
      if (!obj(m)) { bad(at, 'must be an object'); continue }
      paint(m.paint, `${at}.paint`, 0)
      if (m.ramp !== undefined) hexes(m.ramp, `${at}.ramp`, 2, 2)
      if (m.glass !== undefined && !obj(m.glass)) bad(`${at}.glass`, 'must be an object')
    }
  }
  if (!Array.isArray(doc.parts) || !doc.parts.length || doc.parts.length > (huge ? MAX_PARTS * 6 : MAX_PARTS)) bad('parts', `must be a list of 1 to ${huge ? MAX_PARTS * 6 : MAX_PARTS} parts`)
  else doc.parts.forEach((p: unknown, i: number) => {
    const at = `parts[${i}]`
    if (!obj(p)) { bad(at, 'must be an object'); return }
    const before = found
    shape(p.shape, `${at}.shape`, 0)
    if (i === 0 && (p.shape as { kind?: unknown } | undefined)?.kind === 'drift') bad(`${at}.shape`, 'a drift lies over the parts before it, so it cannot come first')
    if (found === before) {
      // a sound shape: add its box's surface, and catch one so big it would take seconds to cut
      const [a, b, c] = halfSize(p.shape as ShapeDoc)
      const area = 8 * (a * b + b * c + c * a)
      if (area > MAX_SURFACE / 2) bad(`${at}.shape`, `is too big: keep a part within about ${huge ? 32 : big ? 6 : 3} units across`)
      surface += area
    }
    // a part's paint is its own, or its material's
    const named = p.material === undefined ? undefined : obj(doc.materials) && typeof p.material === 'string' && obj(doc.materials[p.material]) ? doc.materials[p.material] : null
    if (named === null) bad(`${at}.material`, `${show(p.material)} is not one of the scene's materials`)
    const pt = p.paint ?? (named as { paint?: unknown } | null | undefined)?.paint
    if (pt === undefined) { if (named !== null) bad(`${at}.paint`, 'is missing: give the part a paint or a material') } else if (p.paint !== undefined) paint(p.paint, `${at}.paint`, 0)
    const keys = keysIn(pt)
    if (keys.length) {
      const sh = p.shape as Record<string, unknown> | undefined
      if (sh?.kind !== 'blocks') bad(`${at}.paint`, 'a key paints a blocks shape only')
      else if (Array.isArray(sh.layers)) {
        const used = new Set((sh.layers as unknown[]).flat().filter((r): r is string => typeof r === 'string').flatMap((r) => [...r]).filter((c) => c !== '.' && c !== ' '))
        for (const k of keys) if (obj(k.colors)) for (const c of used) if (!(c in k.colors)) bad(`${at}.paint`, `the key has no color for ${show(c)}`)
      }
    }
    if (piecesIn(pt) && !hasPieces(p.shape)) bad(`${at}.paint`, `pieces paints a shape made of pieces only (${PIECED.join(', ')})`)
    if (p.bone !== undefined) bone(p.bone, `${at}.bone`)
    for (const k of ['glow', 'keeps', 'noShadow', 'laid', 'bare', 'touches', 'noUnderside']) if (p[k] !== undefined && typeof p[k] !== 'boolean') bad(`${at}.${k}`, 'must be true or false')
    litWhen(p.lit, `${at}.lit`)
    if (p.unlit !== undefined) {
      if (p.lit === undefined) bad(`${at}.unlit`, 'is for a part that says when it is lit (lit)')
      if (p.unlit !== 'gone') hex(p.unlit, `${at}.unlit`)
    } else if (p.lit !== undefined && p.glow !== true) bad(`${at}.lit`, "a part that does not glow needs unlit: 'gone' (it is there only while lit)")
    if (p.grime !== undefined) hex(p.grime, `${at}.grime`)
    opt(p.strokes, `${at}.strokes`, 0, 1)
    if (p.placed !== undefined) {
      if (!obj(p.placed)) bad(`${at}.placed`, 'must be an object')
      else { vec(p.placed.foot, `${at}.placed.foot`); vec(p.placed.at, `${at}.placed.at`); num(p.placed.turn, `${at}.placed.turn`, -360, 360); num(p.placed.size, `${at}.placed.size`, 0.1, 10) }
    }
    if (p.glass !== undefined) {
      if (!obj(p.glass)) bad(`${at}.glass`, 'must be an object')
      else {
        opt(p.glass.see, `${at}.glass.see`, 0, 1); opt(p.glass.mirror, `${at}.glass.mirror`, 0, 1)
        if (p.glass.top !== undefined && typeof p.glass.top !== 'boolean') bad(`${at}.glass.top`, 'must be true or false')
      }
    }
    if (p.ink !== undefined) {
      if (!obj(p.ink)) bad(`${at}.ink`, 'must be an object')
      else {
        if (!(typeof p.ink.kind === 'string' && p.ink.kind in INK_MARKS)) bad(`${at}.ink.kind`, `must be one of ${Object.keys(INK_MARKS).map((k) => `'${k}'`).join(', ')}`)
        opt(p.ink.amount, `${at}.ink.amount`, 0, 1)
        if (p.ink.color !== undefined) hex(p.ink.color, `${at}.ink.color`)
      }
    }
    if (p.ramp !== undefined) hexes(p.ramp, `${at}.ramp`, 2, 2)
  })

  if (shapes > (huge ? MAX_SHAPES * 10 : MAX_SHAPES)) bad('parts', `hold ${shapes} shapes between them; the most is ${huge ? MAX_SHAPES * 10 : MAX_SHAPES}`)
  if (surface > MAX_SURFACE) bad('parts', 'have too much surface between them to build quickly: make the scene smaller or use fewer big parts')

  const perBone = new Map<unknown, number>()
  if (doc.moves !== undefined) {
    if (!Array.isArray(doc.moves) || doc.moves.length > 200) bad('moves', 'must be a list of at most 200')
    else doc.moves.forEach((m: unknown, i: number) => {
      const at = `moves[${i}]`
      if (!obj(m)) { bad(at, 'must be an object'); return }
      bone(m.bone, `${at}.bone`)
      perBone.set(m.bone, (perBone.get(m.bone) ?? 0) + 1)
      if (perBone.get(m.bone) === MAX_MOVES_PER_BONE + 1) bad(`${at}.bone`, `${show(m.bone)} has more than ${MAX_MOVES_PER_BONE} moves`)
      whole(m.times, `${at}.times`)
      opt(m.phase, `${at}.phase`, -1, 1)
      during(m.during, `${at}.during`)
      switch (m.kind) {
        case 'spin':
          turnAxis(m.axis, `${at}.axis`)
          if (m.wind !== undefined && num(m.wind, `${at}.wind`, -24, 24) && typeof m.times === 'number' && !Number.isInteger(((m.wind as number) - m.times) / WIND_MOST)) bad(`${at}.wind`, `less times must be a whole number of ${WIND_MOST}s, so the sails loop at every level of wind`)
          break
        case 'sway': turnAxis(m.axis, `${at}.axis`); num(m.degrees, `${at}.degrees`, -180, 180); if (m.wind !== undefined) num(m.wind, `${at}.wind`, 0, 45); break
        case 'bob': vec(m.by, `${at}.by`); break
        case 'drift':
          vec(m.by, `${at}.by`)
          if (m.grow !== undefined) vec(m.grow, `${at}.grow`, 0, 4, 2)
          if (typeof m.times === 'number' && m.times < 0) bad(`${at}.times`, 'must be over 0 for a drift')
          break
        case 'pulse': vec(m.size, `${at}.size`, 0, 4, 2); break
        case 'sprout':
          if (typeof m.times === 'number' && m.times < 0) bad(`${at}.times`, 'must be over 0 for a sprout')
          opt(m.rise, `${at}.rise`, 0.01, 1); opt(m.fall, `${at}.fall`, 0.01, 1)
          if (((typeof m.rise === 'number' ? m.rise : 0.4) + (typeof m.fall === 'number' ? m.fall : 0.15)) > 1 + 1e-9) bad(`${at}.rise`, 'rise and fall together must be at most 1')
          break
        case 'pass':
          vec(m.by, `${at}.by`)
          if (typeof m.times === 'number' && m.times < 0) bad(`${at}.times`, 'must be over 0 for a pass')
          break
        case 'dissolve':
          if (typeof m.times === 'number' && m.times < 0) bad(`${at}.times`, 'must be over 0 for a dissolve')
          opt(m.by, `${at}.by`, 0, 4); opt(m.rise, `${at}.rise`, 0.01, 1); opt(m.fall, `${at}.fall`, 0.01, 1)
          if (((typeof m.rise === 'number' ? m.rise : DISSOLVE_RISE) + (typeof m.fall === 'number' ? m.fall : DISSOLVE_FALL)) > 1 + 1e-9) bad(`${at}.rise`, 'rise and fall together must be at most 1')
          break
        case 'rustle':
          num(m.by, `${at}.by`, 0, 0.1)
          if (typeof m.times === 'number' && m.times <= 0) bad(`${at}.times`, 'must be over 0 for a rustle')
          if (m.wind !== undefined) num(m.wind, `${at}.wind`, 1, 6)
          if ((doc.moves as { kind?: unknown; bone?: unknown }[]).some((o) => o !== m && o?.bone === m.bone && (o.kind === 'dissolve' || o.kind === 'rustle'))) bad(`${at}.bone`, `${show(m.bone)} already dissolves or rustles: a bone can do one of the two`)
          break
        default: bad(`${at}.kind`, `${show(m.kind)} is not a move (spin, sway, bob, drift, pulse, sprout, pass, dissolve, rustle)`)
      }
    })
  }
  if (doc.lights !== undefined) {
    if (!Array.isArray(doc.lights) || doc.lights.length > MAX_SCENE_LIGHTS) bad('lights', `must be a list of at most ${MAX_SCENE_LIGHTS}`)
    else doc.lights.forEach((l: unknown, i: number) => {
      const at = `lights[${i}]`
      if (!obj(l)) { bad(at, 'must be an object'); return }
      vec(l.at, `${at}.at`); hex(l.color, `${at}.color`); num(l.strength, `${at}.strength`, 0, 8); num(l.range, `${at}.range`, 0.05, REACH)
      if (l.flicker !== undefined) {
        if (!obj(l.flicker)) bad(`${at}.flicker`, 'must be an object')
        else { num(l.flicker.by, `${at}.flicker.by`, 0, 1); whole(l.flicker.times, `${at}.flicker.times`) }
      }
      if (l.shadows !== undefined && typeof l.shadows !== 'boolean') bad(`${at}.shadows`, 'must be true or false')
      litWhen(l.lit, `${at}.lit`)
      during(l.during, `${at}.during`)
      if (l.clear !== undefined) num(l.clear, `${at}.clear`, 0.01, 1)
      if (l.cone !== undefined) {
        if (!obj(l.cone)) bad(`${at}.cone`, 'must be an object')
        else {
          if (vec(l.cone.toward, `${at}.cone.toward`) && Math.hypot(...(l.cone.toward as number[])) < 1e-6) bad(`${at}.cone.toward`, 'must point some way')
          num(l.cone.angle, `${at}.cone.angle`, 5, 85); opt(l.cone.soft, `${at}.cone.soft`, 0, 1); opt(l.cone.air, `${at}.cone.air`, 0, 4)
        }
      }
      if (l.fire !== undefined && (typeof l.fire !== 'number' || !Number.isInteger(l.fire) || l.fire < 0 || !Array.isArray(doc.fires) || l.fire >= doc.fires.length)) bad(`${at}.fire`, 'must be the number of one of the scene\'s fires (0 is the first)')
      if (l.bone !== undefined) {
        if (typeof l.bone !== 'string' || !(Array.isArray(doc.bones) && (doc.bones as BoneDoc[]).some((b) => b.name === l.bone))) bad(`${at}.bone`, `${show(l.bone)} is not one of the scene's bones`)
        else if (l.shadows) bad(`${at}.shadows`, 'a light a bone carries moves, so its shadows cannot be baked')
      }
      if (l.circle !== undefined) {
        if (!obj(l.circle)) bad(`${at}.circle`, 'must be an object')
        else { num(l.circle.r, `${at}.circle.r`, 0, REACH); whole(l.circle.times, `${at}.circle.times`); opt(l.circle.phase, `${at}.circle.phase`, -1, 1) }
      }
    })
  }
  if (doc.focus !== undefined) {
    if (!obj(doc.focus)) bad('focus', 'must be an object')
    else { vec(doc.focus.at, 'focus.at'); num(doc.focus.r, 'focus.r', 0.1, REACH * 2) }
  }
  if (doc.cover !== undefined) {
    const c = doc.cover
    if (!obj(c)) bad('cover', 'must be an object')
    else {
      if (!COVERS.includes(c.kind as string)) bad('cover.kind', `must be one of ${COVERS.map((k) => `'${k}'`).join(', ')}`)
      hex(c.color, 'cover.color')
      num(c.amount, 'cover.amount', 0, 1)
    }
  }
  if (doc.lava !== undefined) {
    const l = doc.lava
    if (!obj(l)) bad('lava', 'must be an object')
    else {
      if (doc.water !== undefined) bad('lava', 'a scene has water or lava, not both')
      num(l.level, 'lava.level', -REACH, REACH)
      const cell = opt(l.cell, 'lava.cell', 0.012, 0.1) ? (l.cell as number | undefined) ?? WATER_CELL : WATER_CELL
      if (vec(l.from, 'lava.from', -REACH, REACH, 2) && vec(l.to, 'lava.to', -REACH, REACH, 2)) {
        const [a, b] = [l.from as number[], l.to as number[]], nx = Math.abs(b[0] - a[0]) / cell, nz = Math.abs(b[1] - a[1]) / cell
        if (nx < 4 || nz < 4) bad('lava.to', 'must be at least four cells from lava.from each way')
        else if (nx * nz > MAX_WATER_CELLS) bad('lava.cell', `makes a grid of ${Math.round(nx * nz)} cells; the most is ${MAX_WATER_CELLS}, so make the box smaller or the cell bigger`)
      }
      if (l.colors !== undefined) hexes(l.colors, 'lava.colors', 4, 4)
      opt(l.cool, 'lava.cool', 0.5, 20); opt(l.flow, 'lava.flow', 0.005, 0.5); opt(l.plate, 'lava.plate', 0.02, 1)
      opt(l.bubbles, 'lava.bubbles', 0, 60); opt(l.pop, 'lava.pop', 0.01, 0.3)
      opt(l.speed, 'lava.speed', 0.05, 2); opt(l.damping, 'lava.damping', 0.05, 0.95); opt(l.ripple, 'lava.ripple', 1, 12)
      if (l.vents !== undefined) {
        if (!Array.isArray(l.vents) || l.vents.length < 1 || l.vents.length > 6) bad('lava.vents', 'must be a list of one to six')
        else l.vents.forEach((v: unknown, i: number) => {
          const at = `lava.vents[${i}]`
          if (!obj(v)) { bad(at, 'must be an object'); return }
          vec(v.at, `${at}.at`, -REACH, REACH, 2); opt(v.r, `${at}.r`, 0.01, 2); opt(v.wander, `${at}.wander`, 0, 2); opt(v.phase, `${at}.phase`, -1, 1)
          if (v.times !== undefined) whole(v.times, `${at}.times`)
        })
      }
    }
  }
  if (doc.potion !== undefined) {
    const l = doc.potion
    if (!obj(l)) bad('potion', 'must be an object')
    else {
      if (doc.water !== undefined || doc.lava !== undefined) bad('potion', 'a scene has one pool: water, lava or a potion')
      num(l.level, 'potion.level', -REACH, REACH)
      vec(l.at, 'potion.at', -REACH, REACH, 2)
      const cell = opt(l.cell, 'potion.cell', 0.012, 0.1) ? (l.cell as number | undefined) ?? WATER_CELL : WATER_CELL
      if (num(l.r, 'potion.r', 0.05, 3)) {
        const n = (2 * (l.r as number)) / cell
        if (n < 4) bad('potion.r', 'must be at least two cells')
        else if (n * n > MAX_WATER_CELLS) bad('potion.cell', `makes a grid of ${Math.round(n * n)} cells; the most is ${MAX_WATER_CELLS}, so make the pool smaller or the cell bigger`)
      }
      if (l.colors !== undefined) hexes(l.colors, 'potion.colors', 4, 4)
      opt(l.glow, 'potion.glow', 0, 1); opt(l.eddies, 'potion.eddies', 0, 6); opt(l.bubbles, 'potion.bubbles', 0, 80)
      opt(l.pop, 'potion.pop', 0.01, 0.3); opt(l.rise, 'potion.rise', 0.1, 3); opt(l.dome, 'potion.dome', 0, 1.5); opt(l.froth, 'potion.froth', 0.1, 10)
      opt(l.speed, 'potion.speed', 0.05, 2); opt(l.damping, 'potion.damping', 0.05, 0.95); opt(l.ripple, 'potion.ripple', 1, 12)
      if (l.stir !== undefined && (!Number.isInteger(l.stir) || (l.stir as number) < -6 || (l.stir as number) > 6)) bad('potion.stir', 'must be a whole number from -6 to 6')
      if (l.eddies !== undefined && !Number.isInteger(l.eddies)) bad('potion.eddies', 'must be a whole number')
    }
  }
  if (doc.fires !== undefined) {
    if (!Array.isArray(doc.fires) || doc.fires.length > MAX_FIRES) bad('fires', `must be a list of at most ${MAX_FIRES}`)
    else doc.fires.forEach((f: unknown, i: number) => {
      const at = `fires[${i}]`
      if (!obj(f)) { bad(at, 'must be an object'); return }
      vec(f.at, `${at}.at`)
      if (num(f.r, `${at}.r`, 0.02, 2)) opt(f.height, `${at}.height`, f.r as number, Math.min(REACH, (f.r as number) * 12))
      if (f.colors !== undefined) hexes(f.colors, `${at}.colors`, 4, 4)
      opt(f.sparks, `${at}.sparks`, 0, 8)
      litWhen(f.lit, `${at}.lit`)
      if (f.sheltered !== undefined && typeof f.sheltered !== 'boolean') bad(`${at}.sheltered`, 'must be true or false')
      if (f.seed !== undefined && (typeof f.seed !== 'number' || !Number.isInteger(f.seed) || f.seed < 0 || f.seed > 9999)) bad(`${at}.seed`, 'must be a whole number from 0 to 9999')
    })
  }
  if (doc.water !== undefined) {
    const w = doc.water
    if (!obj(w)) bad('water', 'must be an object')
    else {
      num(w.level, 'water.level', -REACH, REACH)
      const cell = opt(w.cell, 'water.cell', 0.012, 0.1) ? (w.cell as number | undefined) ?? WATER_CELL : WATER_CELL
      if (vec(w.from, 'water.from', -REACH, REACH, 2) && vec(w.to, 'water.to', -REACH, REACH, 2)) {
        const [a, b] = [w.from as number[], w.to as number[]], nx = Math.abs(b[0] - a[0]) / cell, nz = Math.abs(b[1] - a[1]) / cell
        if (nx < 4 || nz < 4) bad('water.to', 'must be at least four cells from water.from each way')
        else if (nx * nz > MAX_WATER_CELLS) bad('water.cell', `makes a grid of ${Math.round(nx * nz)} cells; the most is ${MAX_WATER_CELLS}, so make the box smaller or the cell bigger`)
      }
      hex(w.color, 'water.color')
      if (w.sky !== undefined) hexes(w.sky, 'water.sky', 2, 2)
      opt(w.clear, 'water.clear', 0, 1); opt(w.speed, 'water.speed', 0.05, 2); opt(w.damping, 'water.damping', 0.05, 0.95)
      opt(w.ripple, 'water.ripple', 1, 12); opt(w.deep, 'water.deep', 0, 2)
      if (w.splash !== undefined) {
        if (!obj(w.splash)) bad('water.splash', 'must be an object')
        else { num(w.splash.r, 'water.splash.r', 0.01, 0.5); num(w.splash.depth, 'water.splash.depth', 0, 0.1) }
      }
      if (w.bodies !== undefined) {
        if (!Array.isArray(w.bodies) || w.bodies.length > 12) bad('water.bodies', 'must be a list of at most 12')
        else w.bodies.forEach((b: unknown, i: number) => {
          const at = `water.bodies[${i}]`
          if (!obj(b)) { bad(at, 'must be an object'); return }
          if (typeof b.bone !== 'string' || !names.has(b.bone)) bad(`${at}.bone`, `${show(b.bone)} is not a bone of this scene`)
          vec(b.at, `${at}.at`); num(b.r, `${at}.r`, 0.005, 0.5); opt(b.draft, `${at}.draft`, 0, 0.5)
        })
      }
      if (w.caustics !== undefined && w.caustics !== true) {
        if (!obj(w.caustics)) bad('water.caustics', 'must be true or an object')
        else { opt(w.caustics.strength, 'water.caustics.strength', 0, 3); opt(w.caustics.reach, 'water.caustics.reach', 0.1, 2) }
      }
      opt(w.shore, 'water.shore', 0, 0.2)
      if (w.mirror !== undefined) {
        if (!obj(w.mirror)) bad('water.mirror', 'must be an object')
        else { opt(w.mirror.strength, 'water.mirror.strength', 0.2, 8); opt(w.mirror.reach, 'water.mirror.reach', 1, 4) }
      }
      if (w.swells !== undefined) {
        if (!Array.isArray(w.swells) || w.swells.length > 4) bad('water.swells', 'must be a list of at most 4')
        else w.swells.forEach((v: unknown, i: number) => {
          const at = `water.swells[${i}]`
          if (!obj(v)) { bad(at, 'must be an object'); return }
          num(v.from, `${at}.from`, -360, 360); num(v.height, `${at}.height`, 0.0005, 0.1); whole(v.times, `${at}.times`); opt(v.phase, `${at}.phase`, -1, 1)
        })
      }
      if (w.floats !== undefined) {
        if (!Array.isArray(w.floats) || w.floats.length > 12) bad('water.floats', 'must be a list of at most 12')
        else w.floats.forEach((f: unknown, i: number) => {
          const at = `water.floats[${i}]`
          if (!obj(f)) { bad(at, 'must be an object'); return }
          if (typeof f.bone !== 'string' || !names.has(f.bone)) bad(`${at}.bone`, `${show(f.bone)} is not a bone of this scene`)
          vec(f.at, `${at}.at`); num(f.size, `${at}.size`, 0.01, 1)
        })
      }
      opt(w.foam, 'water.foam', 0, 4)
    }
  }
  if (doc.air !== undefined) {
    const air = doc.air
    const list = (v: unknown, at: string, max: number) => {
      if (v === undefined) return []
      if (!Array.isArray(v) || v.length > max) { bad(at, `must be a list of at most ${max}`); return [] }
      return v.map((x, i) => (obj(x) ? x : (bad(`${at}[${i}]`, 'must be an object'), undefined)))
    }
    if (!obj(air)) bad('air', 'must be an object')
    else {
      if (air.haze !== undefined) {
        if (!obj(air.haze)) bad('air.haze', 'must be an object')
        else { hex(air.haze.color, 'air.haze.color'); opt(air.haze.from, 'air.haze.from', -REACH, 2 * REACH); opt(air.haze.to, 'air.haze.to', -REACH, 4 * REACH) }
        if (obj(air.haze) && typeof air.haze.from === 'number' && typeof air.haze.to === 'number' && air.haze.to <= air.haze.from) bad('air.haze.to', 'must be past from')
      }
      list(air.mist, 'air.mist', 4).forEach((m, i) => {
        if (!m) return
        const at = `air.mist[${i}]`
        vec(m.at, `${at}.at`); vec(m.half, `${at}.half`, 0.05, 2.5); hex(m.color, `${at}.color`); opt(m.thick, `${at}.thick`, 0, 1)
      })
      list(air.shafts, 'air.shafts', 6).forEach((m, i) => {
        if (!m) return
        const at = `air.shafts[${i}]`
        vec(m.from, `${at}.from`); vec(m.to, `${at}.to`); num(m.r, `${at}.r`, 0.02, 1); hex(m.color, `${at}.color`); opt(m.strength, `${at}.strength`, 0, 1)
        opt(m.seen, `${at}.seen`, 0, 1)
        litWhen(m.lit, `${at}.lit`)
      })
      list(air.windows, 'air.windows', 4).forEach((m, i) => {
        if (!m) return
        const at = `air.windows[${i}]`
        vec(m.at, `${at}.at`); hex(m.color, `${at}.color`)
        if (!Array.isArray(m.half) || m.half.length !== 2 || m.half.some((v: unknown) => typeof v !== 'number' || !(v >= 0.05 && v <= 3))) bad(`${at}.half`, 'must be [half width, half height], each 0.05 to 3')
        if (m.facing !== 'x' && m.facing !== 'z') bad(`${at}.facing`, `${show(m.facing)} must be 'x' or 'z'`)
        opt(m.strength, `${at}.strength`, 0, 1); opt(m.seen, `${at}.seen`, 0, 1); opt(m.across, `${at}.across`, 1, 4); opt(m.floor, `${at}.floor`, -REACH, REACH); opt(m.motes, `${at}.motes`, 0, 60)
        litWhen(m.lit, `${at}.lit`)
      })
      let specks = 0
      list(air.specks, 'air.specks', 8).forEach((m, i) => {
        if (!m) return
        const at = `air.specks[${i}]`
        if (!SPECK_KINDS.includes(m.kind as SpeckKind)) bad(`${at}.kind`, `${show(m.kind)} is not a kind of speck (${SPECK_KINDS.join(', ')})`)
        if (num(m.count, `${at}.count`, 1, MAX_SPECKS)) specks += m.count as number
        vec(m.from, `${at}.from`); vec(m.to, `${at}.to`)
        hexes(m.colors, `${at}.colors`, 1, 4)
        opt(m.size, `${at}.size`, 0.003, 0.1)
        if (m.glow !== undefined && typeof m.glow !== 'boolean') bad(`${at}.glow`, 'must be true or false')
        litWhen(m.lit, `${at}.lit`)
        const falls = m.kind === 'rain' || m.kind === 'snow' || m.kind === 'leaves'
        if (m.land !== undefined && typeof m.land !== 'boolean') bad(`${at}.land`, 'must be true or false')
        if (m.land && !falls) bad(`${at}.land`, 'only rain, snow and leaves land')
        if (m.wind !== undefined) { vec(m.wind, `${at}.wind`, -2, 2, 2); if (!falls) bad(`${at}.wind`, 'only rain, snow and leaves are blown') }
        if (m.long !== undefined) { opt(m.long, `${at}.long`, 0.01, 0.3); if (m.kind !== 'rain') bad(`${at}.long`, 'only rain falls as streaks') }
        if (m.shaken !== undefined) { if (typeof m.shaken !== 'boolean') bad(`${at}.shaken`, 'must be true or false'); else if (m.shaken && m.kind !== 'leaves') bad(`${at}.shaken`, 'only leaves are shaken loose') }
      })
      if (specks > MAX_SPECKS) bad('air.specks', `hold ${specks} specks between them; the most is ${MAX_SPECKS}`)
    }
  }
  if (doc.heavens !== undefined) {
    const h = doc.heavens
    if (!obj(h)) bad('heavens', 'must be an object')
    else {
      const body = (b: unknown, at: string) => {
        if (b === undefined) return undefined
        if (!obj(b)) { bad(at, 'must be an object'); return undefined }
        vec(b.at, `${at}.at`, -4 * REACH, 4 * REACH); num(b.r, `${at}.r`, 0.02, 1)
        return b
      }
      const moon = body(h.moon, 'heavens.moon')
      if (moon?.colors !== undefined) hexes(moon.colors, 'heavens.moon.colors', 2, 2)
      const sun = body(h.sun, 'heavens.sun')
      if (sun?.color !== undefined) hex(sun.color, 'heavens.sun.color')
      if (h.stars !== undefined) {
        const s = h.stars
        if (!obj(s)) bad('heavens.stars', 'must be an object')
        else {
          num(s.count, 'heavens.stars.count', 1, MOST_STARS)
          if ((s.from === undefined) !== (s.to === undefined)) bad('heavens.stars', 'give both from and to, or neither')
          if (s.from !== undefined) { vec(s.from, 'heavens.stars.from', -4 * REACH, 4 * REACH); vec(s.to, 'heavens.stars.to', -4 * REACH, 4 * REACH) }
          opt(s.size, 'heavens.stars.size', 0.005, 0.1)
          if (s.colors !== undefined) hexes(s.colors, 'heavens.stars.colors', 1, 4)
        }
      }
      if (h.clouds !== undefined) {
        const c = h.clouds
        if (!obj(c)) bad('heavens.clouds', 'must be an object')
        else {
          if (!CLOUD_COVERS.some((k) => k.id === c.cover)) bad('heavens.clouds.cover', `${show(c.cover)} is not a cloud cover (${CLOUD_COVERS.map((k) => k.id).join(', ')})`)
          if (c.colors !== undefined) hexes(c.colors, 'heavens.clouds.colors', 3, 3)
          if (c.glow !== undefined && typeof c.glow !== 'boolean') bad('heavens.clouds.glow', 'must be true or false')
        }
      }
      const added = (moon ? 1 : 0) + (sun ? 1 : 0) + (obj(h.stars) && typeof h.stars.count === 'number' ? Math.min(MOST_STARS, h.stars.count) : 0)
      if ((Array.isArray(doc.bones) ? doc.bones.length : 0) + added > MAX_BONES) bad('heavens', `its moon, sun and stars take a bone each, ${added} in all, past the ${MAX_BONES} bones a scene may carry`)
    }
  }
  return errs
}

// --- Building

const TAU = Math.PI * 2
const rgb = (h: string): Rgb => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]
const unit = (h: string): Vec3 => { const c = rgb(h); return [c[0] / 255, c[1] / 255, c[2] / 255] }
const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
/** A repeatable number in 0..1 for three whole numbers. */
const hash = (a: number, b: number, c: number) => { const v = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return v - Math.floor(v) }
/** Smooth value noise on a unit grid, 0..1: no repeat, unlike `wobble`'s sines, which line up into a lattice over a big surface. */
function valueNoise(x: number, z: number): number {
  const fx = Math.floor(x), fz = Math.floor(z), u = x - fx, v = z - fz
  const s = (t: number) => t * t * (3 - 2 * t), a = s(u), b = s(v)
  const h = (i: number, j: number) => hash(fx + i, fz + j, 11)
  return (h(0, 0) * (1 - a) + h(1, 0) * a) * (1 - b) + (h(0, 1) * (1 - a) + h(1, 1) * a) * b
}

/** A smooth wobble, about -1..1. */
const wobble = (x: number, y: number, z: number) => (Math.sin(x * 7.3 + z * 3.1 + y * 1.7) + Math.sin(z * 8.7 - x * 2.3 + y * 5.1) + Math.sin((x + z) * 13.1 + y * 9.7) * 0.5) / 2.5
const IDX: Record<string, number> = { x: 0, y: 1, z: 2 }

/** A shape for the builder. Nothing is made thinner than `thin`, so it catches the grid at any detail. */
function toShape(s: ShapeDoc, thin: number, under?: (x: number, z: number) => number): Shape {
  const t = (v: number) => Math.max(v, thin)
  switch (s.kind) {
    // a ball has to be a little fatter than a box to be sure of holding a grid point
    case 'sphere': return sphere(s.at, Math.max(s.r, thin * 1.2))
    case 'ball': return ellipsoid(s.at, [Math.max(s.r[0], thin * 1.2), Math.max(s.r[1], thin * 1.2), Math.max(s.r[2], thin * 1.2)])
    case 'box': return box(s.at, [t(s.half[0]), t(s.half[1]), t(s.half[2])], Math.min(s.round ?? 0, Math.min(...s.half) * 0.9))
    case 'cylinder': return cylinder([s.at[0], s.at[2]], s.at[1], s.at[1] + Math.max(s.height, thin * 2), t(s.r), t(s.rTop ?? s.r))
    case 'cone': return cone(s.from, s.to, t(s.r), Math.max(s.rTo ?? s.r, thin * 0.6))
    case 'ring': return torus(s.at, s.r, t(s.tube))
    case 'roof': return roof([s.at[0], s.at[2]], s.at[1], s.at[1] + Math.max(s.height, thin * 2), t(s.half[0]), t(s.half[1]))
    case 'join': {
      const all = s.shapes.map((k) => toShape(k, thin))
      return s.blend ? blend(s.blend, s.by ?? 0.05, all, s.steps) : union(...all)
    }
    case 'lathe': return lathe(s.at, s.profile.map(([r, h]) => [Math.max(r, thin), h] as [number, number]))
    case 'sweep': return sweep(s.path, t(s.r), Math.max(s.rTo ?? s.r, thin * 0.6))
    case 'text': return pixelText(s.at, s.text, Math.max(s.size, thin * 5), t(s.depth), s.facing)
    case 'blocks': return letterGrid(s.at, t(s.size), s.layers)
    case 'grow': {
      const { twigs, tips } = grow(s)
      const all: Shape[] = []
      if (s.only !== 'tips') for (const w of twigs) all.push(cone(w.from, w.to, t(w.r), Math.max(w.rTo, thin * 0.6)))
      if (s.only !== 'twigs' && s.tips) for (const p of tips) all.push(sphere(p, Math.max(s.tips, thin * 1.2)))
      return all.length ? many(all) : sphere(s.at, thin * 1.2)
    }
    case 'wall': return wall({ ...s, height: Math.max(s.height, thin * 2), thick: t(s.thick) }, thin / 0.75)
    case 'steps': return steps({ ...s, rise: t(s.rise), run: t(s.run), width: t(s.width) })
    case 'fence': return fence({ ...s, post: Math.max(s.post, thin * 0.75) }, thin / 0.75)
    case 'arcade': return arcade({ ...s, thick: t(s.thick), pillar: t(s.pillar) }, thin / 0.75)
    case 'crystal': return crystal({ ...s, r: Math.max(s.r, thin * 1.2) })
    case 'crystals': return cluster({ ...s, r: Math.max(s.r, thin * 1.2) })
    case 'geode': return geode(s)
    case 'columns': return columns({ ...s, cell: Math.max(s.cell, thin * 3) })
    case 'drips': return drips(s, thin)
    case 'flowstone': return flowstone(s)
    case 'icicles': return icicles(toShape(s.on, thin), { ...s, every: Math.max(s.every, thin * 2) }, thin)
    case 'tree': return tree({ ...s, r: Math.max(s.r, thin) }, thin)
    case 'cactus': return cactus({ ...s, r: Math.max(s.r, thin * 1.5) })
    case 'rosette': return rosette(s, thin)
    case 'brackets': return brackets({ ...s, r: Math.max(s.r, thin * 3) })
    case 'brain': return brain(s)
    case 'shell': return shell(s, thin)
    case 'horn': return horn(s, thin)
    case 'antler': return antler(s, thin)
    case 'ribs': return ribs(s, thin)
    case 'land': return land(s)
    case 'butte': return butte(s)
    case 'hoodoo': return hoodoo(s)
    case 'arch': return arch(s)
    case 'mud': return mud(s, thin / 0.75)
    case 'pebbles': return pebbles(s, thin)
    case 'drift': {
      if (!under) throw new Error('a drift needs the ground under it')
      return drift(s, under, thin)
    }
    case 'frost': return frost(s, thin)
    case 'cut': return cut(toShape(s.shape, thin), toShape(s.hole, 0))
    case 'rough': {
      const k = 1 / (s.scale ?? 0.5)
      return displace(toShape(s.shape, thin), (x, y, z) => wobble(x * k, y * k, z * k) * s.by, s.by * 1.2)
    }
  }
}

type Paint = (p: Vec3, n: Vec3) => Vec3

function toPaint(p: PaintDoc, cell: number, letterAt?: (p: Vec3, n: Vec3) => string | undefined, pieceAt?: (p: Vec3) => number): Paint {
  if (typeof p === 'string') { const c = unit(p); return () => c }
  switch (p.kind) {
    case 'pieces': {
      const cs = p.colors.map(unit), line = p.line === undefined ? cs[0] : unit(p.line)
      return (q) => {
        const id = pieceAt?.(q) ?? 0
        // squared, so the first color is the commonest
        return id < 0 ? line : p.ordered ? cs[id % cs.length] : cs[Math.floor(hash(id, 17, 3) ** 2 * cs.length)]
      }
    }
    case 'key': {
      const cs = new Map(Object.entries(p.colors).map(([k, c]) => [k, unit(c)])), none = cs.values().next().value as Vec3
      return (q, n) => cs.get(letterAt?.(q, n) ?? '') ?? none
    }
    case 'bands': {
      const cs = p.colors.map(unit), i = IDX[p.axis], size = Math.max(p.size, cell)
      return (q) => cs[((Math.floor(q[i] / size) % cs.length) + cs.length) % cs.length]
    }
    case 'bricks': {
      const cs = p.colors.map(unit), line = unit(p.line)
      const w = Math.max(p.size[0], cell * 2.5), h = Math.max(p.size[1], cell * 2.2)
      return (q, n) => {
        // along the wall: whichever of x and z the surface runs along (round a tower, the angle would be better, but this holds up)
        // (on a top or an underside the courses run across the floor, not up it: every point there is at one height)
        const level = Math.abs(n[1]) > 0.7
        const u = level ? q[0] : Math.abs(n[0]) > Math.abs(n[2]) ? q[2] : q[0], v = level ? q[2] : q[1]
        const row = Math.floor(v / h), fy = v / h - row
        const along = u / w + (row & 1) * 0.5, col = Math.floor(along), fx = along - col
        if (fy < Math.min(0.4, cell / h) || fx < Math.min(0.3, (cell * 0.8) / w)) return line
        return cs[Math.floor(hash(row, col, 1) * cs.length)]
      }
    }
    case 'boards': {
      const cs = p.colors.map(unit), line = unit(p.line)
      const long = Math.max(p.size[0], cell * 4), wide = Math.max(p.size[1], cell * 2.5), alongX = p.axis !== 'z'
      return (q) => {
        const u = alongX ? q[0] : q[2], v = alongX ? q[2] : q[0]
        const row = Math.floor(v / wide), fv = v / wide - row
        // the ends move along by a share of a board that changes row to row, as boards are laid
        const along = u / long + hash(row, 0, 5), col = Math.floor(along), fu = along - col
        if (fv < Math.min(0.3, (cell * 0.7) / wide) || fu < Math.min(0.15, (cell * 0.7) / long)) return line
        return cs[Math.floor(hash(row, col, 6) * cs.length)]
      }
    }
    case 'hex': {
      const cs = p.colors.map(unit), line = unit(p.line), deep = p.deep === undefined ? undefined : unit(p.deep)
      // wide enough that the line, the cell and its hollow each get a grid cell
      const w = Math.max(p.size, cell * (deep ? 5 : 3.5)), dy = w * 0.8660254
      const edge = 1 - Math.min(0.45, (cell * 1.1) / (w / 2))
      return (q, n) => {
        // on a floor the cells lie in x and z; on a wall, along the wall and up
        const flat = Math.abs(n[1]) > 0.6
        const u = flat ? q[0] : Math.abs(n[0]) > Math.abs(n[2]) ? q[2] : q[0], v = flat ? q[2] : q[1]
        let best = Infinity, col = 0, row = 0, du = 0, dv = 0
        const r0 = Math.round(v / dy)
        for (let r = r0 - 1; r <= r0 + 1; r++) {
          const shift = (r & 1) * 0.5, c = Math.round(u / w - shift)
          const x = u - (c + shift) * w, y = v - r * dy, d = x * x + y * y
          if (d < best) { best = d; col = c; row = r; du = Math.abs(x); dv = Math.abs(y) }
        }
        // 0 in the middle of the cell, 1 on its rim
        const m = Math.max(du, du * 0.5 + dv * 0.8660254) / (w / 2)
        if (m > edge) return line
        if (deep && m < 0.42) return deep
        return cs[Math.floor(hash(col, row, 2) ** 2 * cs.length)]
      }
    }
    case 'speckle': {
      const cs = p.colors.map(unit), size = Math.max(p.size, cell)
      // squared, so the first color is the commonest
      return (q) => cs[Math.floor(hash(Math.floor(q[0] / size), Math.floor(q[1] / size), Math.floor(q[2] / size)) ** 2 * cs.length)]
    }
    case 'patches': {
      const cs = p.colors.map(unit), k = 0.5 / Math.max(p.size, cell * 2)
      return (q) => cs[Math.min(cs.length - 1, Math.floor(((wobble(q[0] * k, q[1] * k, q[2] * k) + 1) / 2) * cs.length))]
    }
    case 'clumps': {
      const base = unit(p.base), cs = p.colors.map(unit), size = Math.max(p.size, cell * 3), seed = ((p.seed ?? 0) % 9973) * 7.31
      // where clumps are: smooth value noise over the ground (two octaves, so edges are ragged), cut at the level that
      // leaves `amount` of it covered (found by sampling, since the noise's spread isn't even)
      const k = 1 / size, at = (x: number, z: number) => valueNoise(x * k + seed, z * k - seed) * 0.7 + valueNoise(x * k * 2.7 - seed, z * k * 2.7 + 3.1) * 0.3
      const tries = Array.from({ length: 2048 }, (_, i) => at(hash(i, 1, 9) * 97, hash(i, 2, 9) * 97)).sort((a, b) => a - b)
      const cut = tries[Math.floor((1 - (p.amount ?? 0.3)) * (tries.length - 1))]
      // which color a clump takes: by the nearest of points on a jittered grid a clump and a half apart, so a clump is mostly one color
      const g = size * 1.5
      const which = (x: number, z: number) => {
        const cx = Math.floor(x / g), cz = Math.floor(z / g)
        let best = Infinity, pick = 0
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
          const a = cx + i, b = cz + j, px = (a + hash(a, b, seed + 5)) * g, pz = (b + hash(a, b, seed + 6)) * g, d = (px - x) ** 2 + (pz - z) ** 2
          if (d < best) { best = d; pick = Math.floor(hash(a, b, seed + 7) ** 1.6 * cs.length) }
        }
        return cs[Math.min(cs.length - 1, pick)]
      }
      return (q) => (at(q[0] + q[1] * 0.3, q[2] - q[1] * 0.3) > cut ? which(q[0], q[2]) : base)
    }
    case 'faces': {
      const side = toPaint(p.side, cell, letterAt, pieceAt), top = p.top === undefined ? side : toPaint(p.top, cell, letterAt, pieceAt), under = p.under === undefined ? side : toPaint(p.under, cell, letterAt, pieceAt)
      const up = p.up ?? 0.6
      return (q, n) => (n[1] > up ? top : n[1] < -up ? under : side)(q, n)
    }
    case 'split': {
      const below = toPaint(p.below, cell, letterAt, pieceAt), above = toPaint(p.above, cell, letterAt, pieceAt), i = IDX[p.axis]
      return (q, n) => (q[i] < p.at ? below : above)(q, n)
    }
    case 'near': {
      const near = toPaint(p.near, cell, letterAt, pieceAt), far = toPaint(p.far, cell, letterAt, pieceAt), sh = toShape(p.shape, 0)
      return (q, n) => (sh.sdf(q[0], p.at ?? q[1], q[2]) < p.within ? near : far)(q, n)
    }
    case 'decal': {
      const under = toPaint(p.paint, cell, letterAt, pieceAt), g = decalGrid(p), cs = g.colors.map(unit)
      return (q, n) => {
        const k = decalPixel(p, g.wide, g.high, q, n), c = k < 0 ? 0 : g.cells[k]
        return c ? cs[c - 1] : under(q, n)
      }
    }
    case 'weathered': {
      const under = toPaint(p.paint, cell, letterAt, pieceAt), stain = unit(p.stain)
      return (q, n) => {
        const c = under(q, n), k = stainAt(p, q, n, cell)
        return k <= 0 ? c : [c[0] + (stain[0] - c[0]) * k, c[1] + (stain[1] - c[1]) * k, c[2] + (stain[2] - c[2]) * k]
      }
    }
    case 'waves': {
      const [water, crest, trough] = p.colors.map(unit), k = (2 * Math.PI) / p.size, m = p.size / ((2 * Math.PI) / 40)
      // a crest a cell or two thick whatever the grid, broken into runs
      const top = Math.cos(Math.min(0.9, 20 * cell * (0.157 / p.size)))
      return (q) => {
        const line = Math.sin(q[2] * k + Math.sin((q[0] * 5) / m) * 2.2)
        const run = hash(Math.floor((q[0] * 3 + q[2] * 9) / m), Math.floor((q[2] * 6.4) / m), 4)
        return line > top && run > 0.5 ? crest : line < -0.8 && run < 0.6 ? trough : water
      }
    }
  }
}

/**
 * How much of a weathered paint's stain lies at `q` on a face turned `n` (0 to 1): streaks down from under each
 * ledge, blotches and a damp line, each a grid `cell` at a time. Pure, for `toPaint` and its test.
 */
export function stainAt(p: Extract<PaintDoc, { kind: 'weathered' }>, q: Vec3, n: Vec3, cell: number): number {
  const seed = ((p.seed ?? 0) % 9973) * 1.37, flat = Math.abs(n[1]) > 0.6
  // along the face: whichever of x and z it runs along (on a top, x and z themselves)
  const u = flat ? q[0] : Math.abs(n[0]) > Math.abs(n[2]) ? q[2] : q[0], v = flat ? q[2] : q[1]
  let k = 0
  if (!flat) {
    // a streak a cell wide in some columns, from just under each ledge, fading as it runs down
    const w = Math.max(cell, 0.004), col = Math.floor(u / w), every = p.every ?? 0.5, long = p.long ?? 0.3
    if (hash(col, seed, 31) < (p.streaks ?? 0.35)) {
      const row = Math.ceil(q[1] / every), top = row * every - hash(col, row, 32 + seed) * every * 0.2
      const d = top - q[1], len = long * (0.35 + 0.65 * hash(col, row, 33 + seed))
      if (d >= 0 && d < len) k = Math.max(k, (1 - d / len) ** 0.8 * (0.55 + 0.45 * hash(col, row, 34 + seed)))
    }
  }
  const mottle = p.mottle ?? 0.25
  if (mottle > 0) {
    // soft blotches, two octaves so their edges are ragged, cut so about `mottle` of the face is under one
    const s = 1 / (p.size ?? 0.08), m = valueNoise(u * s + seed, v * s - seed) * 0.65 + valueNoise(u * s * 2.9 - seed, v * s * 2.9 + 1.7) * 0.35
    const from = 0.75 - 0.5 * mottle
    if (m > from) k = Math.max(k, Math.min(1, (m - from) / 0.18) * 0.7)
  }
  if (p.damp !== undefined && !flat) {
    // a tide mark: solid stain below a ragged line, and a fainter band just over it
    const edge = p.damp + (valueNoise(u * 9 + seed, 3.3) - 0.5) * 0.06 + (hash(Math.floor(u / Math.max(cell, 0.004)), 7, 35 + seed) - 0.5) * cell
    if (q[1] < edge) k = Math.max(k, 0.85)
    else if (q[1] < edge + 0.05) k = Math.max(k, 0.35 * (1 - (q[1] - edge) / 0.05))
  }
  return k
}

/** A scene ready to build and play, from `compileScene`. */
export interface CompiledScene {
  /** The scene's name. */
  name: string
  /** Seconds the scene takes to repeat. */
  loop: number
  /** Where the camera starts. */
  orbit: Orbit
  /** Degrees the view rocks to either side, once a loop: 0 holds still. */
  swing: number
  /** The pixel look the scene asks for. */
  look: PixelLook
  /** The scene's own palette. */
  palette: Rgb[]
  /** The scene's bones. */
  bones: Bone[]
  /** Whether the scene asks to be painted in steps of its palette (`look.steps`). */
  steps: boolean
  /** The parts (by their place in the list) marked `touches`: they meet others by design. */
  touching: number[]
  /** The shapes on a grid of `spacing`. With `steps` (a palette, 0–255), the scene is painted in steps of it as it is cut. */
  spec(spacing: number, steps?: Rgb[]): VoxelSpec
  /**
   * Each part's paint as it was written, in the order of the spec's first parts: for a renderer that works paint out
   * itself rather than reading it off each blob. `back` takes a point (or with `backDir` a direction) of the scene to
   * where the paint was written, for a placed part. `dressed` says the blobs carry more than the paint (ink, strokes,
   * or the scene's cover), which only the cutter lays on. `near` answers, for a point of the scene, the first `near`
   * paint in the part's paint: whether the point is within its shape's reach.
   */
  paints: { paint: PaintDoc; back?: (p: Vec3) => Vec3; backDir?: (v: Vec3) => Vec3; dressed: boolean; near?: (p: Vec3) => boolean; ramp?: [string, string]; /** Its glow only keeps its color (`PartDoc.keeps`). */ keeps?: boolean }[]
  /** The parts (by their place in the list) that came out with no blobs at all, such as a shape whose hole swallows it: `checkScene` can't see those. */
  empty(built: { partOf: ArrayLike<number> }): number[]
  /** Poses the bones for `t` seconds. */
  pose(sk: Skeleton, t: number): void
  /**
   * After `pose` (before the bones are worked out): blows what falls (rain, snow, leaves) by a wind that may change
   * from moment to moment, `wind` ([x, z]) being how far sideways it carries a thing for each unit it falls. Each is
   * moved upwind by that over the fall it has still to come, so it still lands where it was planned to (and rings the
   * water, and lies, there), and rain's streaks lean along it. Snow and leaves are carried `DRIFT` times further.
   * With `wrap` (the square a swarm falls over, its middle and half width), a speck blown out of the square comes in
   * at its other side, so the slanting rain still fills it at every height (one that has landed is always inside).
   * Sways with `wind` lean downwind and swing wider by the root of how far the wind carries (a breeze a quarter of a
   * gale), so they gust with it, and flutter quicker as the wind rises. Spins with `wind` turn quicker by its level,
   * carried on from where they had got to as the level changes, so call it every frame, in a calm too (a wind of
   * [0, 0]). Leaves the wind shakes loose (`SpeckDoc.shaken`) fall only here. `level` is the wind's level
   * (`SkyState.wind`); left out, it is told from how far the wind carries.
   */
  blow(sk: Skeleton, t: number, wind: readonly [number, number], wrap?: { at: readonly [number, number]; half: number }, level?: number): void
  /**
   * Takes away (size 0) each wall marked `cutaway` that stands between the view and the room: the bone's place lies
   * the way the eye is from `target` (on the level), so a room seen from outside is open toward the eye as a
   * dollhouse's is. Call it after posing and before `sk.update()`.
   */
  cutAway(sk: Skeleton, eye: readonly [number, number, number], target: readonly [number, number, number]): void
  /** The scene's live lights at a time, in seconds. */
  lights(t: number): PointLight[]
  /** Distance haze, if the scene asks for it: the color (linear) and where it starts and would be total, in units past the view's target. */
  haze?: { color: Vec3; from: number; to: number }
  /**
   * The height of what stays put under (x, z), looking down from `top`, or `bottom` where nothing is: its still parts,
   * or its water's surface where that is what lies open to the sky. What falls from outside the scene lands on it.
   */
  ground(x: number, z: number, top: number, bottom: number): number
  /**
   * Where snow lies under (x, z): as `ground`, but on whatever takes light, moving or not (a swaying crown, a turning
   * sail, a boat on the water, a walker), with the index of the bone that carries it (0 for the land or the water), so
   * the snow lying there can ride that bone (snowCover.ts `followSnow`). In the rest pose.
   */
  lying(x: number, z: number, top: number, bottom: number): { y: number; bone: number; under?: number }
  /** The scene's water, if it has any, with its defaults filled in: what `SceneWater` plays. */
  water?: WaterPlan
  /** The scene's fires, with their defaults filled in: what `SceneFire` plays. */
  fires: FirePlan[]
  /** Its beams of light seen in the air (`ShaftDoc.seen`), those shining as it was compiled: what `SceneBeams` draws. */
  beams: ShaftDoc[]
  /** Its windows the sun comes in through (`AirDoc.windows`), those shining as it was compiled: `SceneBeams` works their beams out for the sun of the moment. */
  windows: WindowDoc[]
  /**
   * Raindrops of this scene's that come down on water over one loop (where it, or the `water` it was compiled with,
   * has some): where, when, and the share of its swarm before its speck (0 to 1), so a sky that shows only some of a
   * swarm (skyRecipes.ts `showWeather`) knows which of them are falling. Another scene's water can take them.
   */
  landed: WaterDrop[]
}

/** A raindrop coming down on water: where, when in the loop, and the share of its swarm before its speck. */
export interface WaterDrop {
  /** Where it comes down, across. */
  x: number
  /** Where it comes down, along. */
  z: number
  /** When, in seconds into the loop. */
  at: number
  /** The share of its swarm before its speck, 0 to 1. */
  share: number
}

/** A scene's water made ready (`CompiledScene.water`): its grid, its look, the rain that lands on it over one loop and what swims through it. */
export interface WaterPlan {
  /** The height the surface stands at. */
  level: number
  /** The grid's corner along x. */
  x0: number
  /** The grid's corner along z. */
  z0: number
  /** Cells along x. */
  nx: number
  /** Cells along z. */
  nz: number
  /** A cell's side. */
  cell: number
  /** How fast a ring travels, units a second. */
  speed: number
  /** The share of its motion the water loses a second. */
  damping: number
  /** How many times steeper than it is the surface is drawn and lit. */
  ripple: number
  /** How deep the water is taken to be for the light a ripple gathers on the bed. */
  deep: number
  /** How solid the surface is looking straight down. */
  clear: number
  /** A raindrop's mark: its half width and its depth. */
  splash: { r: number; depth: number }
  /** The water's own color, linear. */
  body: Vec3
  /** The sky overhead as the surface mirrors it, linear. */
  sky: Vec3
  /** The sky low down, linear. */
  horizon: Vec3
  /** Whether there is water at a point: the still ground there lies under the level. It measures the ground each time, so ask once a cell. */
  wet(x: number, z: number): boolean
  /** Whether something stands out of the water at a dry point (a rock, a bank, a post), rather than there being no ground at all (past the edge of a scene's sea). Measured each time, as `wet` is. */
  stands(x: number, z: number): boolean
  /** How deep the water is at a point, in scene units (0 where there is none). Measured each time, as `wet` is: ice asks it (`ice.ts`). */
  depth?(x: number, z: number): number
  /** Every raindrop that lands on the water in one loop: where, and how many seconds into the loop. */
  drops: WaterDrop[]
  /** What moves through the surface: a ball of radius `r` round the rest point `at`, riding the bone at index `bone`, moving water `draft` deep where it crosses. */
  bodies: { bone: number; at: Vec3; r: number; draft: number }[]
  /** Swells coming in from the open sea: from the way `from` (degrees, as the camera's azimuth), `height` high, `times` crests a loop from `phase`. */
  swells: { from: number; height: number; times: number; phase: number }[]
  /** What rides the water: the bone at index `bone`, sitting on it at `at`, tipped by its slope across `size`. */
  floats: { bone: number; at: Vec3; size: number }[]
  /** How readily foam gathers where the water strikes something standing in it: 0 for none. */
  foam: number
  /** How the lamps' light thrown off the water is laid on what stands round it (`WaterDoc.caustics`), when it is. */
  caustics?: { strength?: number; reach?: number }
  /** How deep the water is where the pixel renderer lays foam along its banks (`WaterDoc.shore`), when the scene says. */
  shore?: number
  /** How much more than a pond the pixel renderer mirrors, and how much further it looks (`WaterDoc.mirror`), when the scene says. */
  mirror?: { strength: number; reach: number }
  /** Where the pool is molten rock (`SceneDoc.lava`): how it turns over, cools and bubbles. */
  lava?: LavaPlan
  /** Where the pool is a potion (`SceneDoc.potion`): how it is stirred, marbles and bubbles. */
  potion?: PotionPlan
}

/** A scene's fire as compiled (`CompiledScene.fires`). */
export interface FirePlan {
  /** The middle of the bed of fuel. */
  at: Vec3
  /** The bed's radius. */
  r: number
  /** How tall the flames stand. */
  height: number
  /** Its colors from coolest to hottest, 0 to 1 as blobs hold them (sRGB). */
  colors: [Vec3, Vec3, Vec3, Vec3]
  /** Sparks thrown a second. */
  sparks: number
  /** What tells it from another fire of the same size. */
  seed: number
  /** Under a roof: the weather never reaches it. */
  sheltered?: boolean
  /** The scene's lights that are this fire's (their places among `lights`), each with the flicker it falls back on, which the fire's own burning takes the place of. */
  lights: { index: number; flicker?: { by: number; times: number } }[]
}

// --- What hangs in the air

/** How a speck moves, worked out once from the scene: where it starts, how far it travels and how fast, in whole times a loop. */
interface Speck {
  kind: SpeckKind
  bone: string
  /** Its bone's place in the skeleton, set once the bones are listed. */
  index: number
  /** Which swarm of the scene's it is in. */
  swarm: number
  at: Vec3
  travel: number
  /** Whole times a loop it repeats its path (falls, rises), wanders or blinks. */
  times: number
  wander: [number, number, number, number]
  phase: [number, number, number, number, number]
  shape: ShapeDoc
  color: string
  glow: boolean
  /** Whether it lands, and the wind that carries it over its fall. */
  land: boolean
  wind: [number, number]
  /** A falling speck's lean, so a streak of rain points along its fall. */
  lean?: [number, number, number, number]
  /**
   * Rain that lands comes down somewhere new each time it falls: for each of its `times` falls, how far from `at` it
   * starts ([x, z]), how far it falls, and whether it lands on the scene's water.
   */
  falls?: { dx: number; dz: number; travel: number; wet: boolean }[]
  /** A leaf the wind shakes loose (`SpeckDoc.shaken`), and where in its swarm it starts to fall as the wind rises, 0 to 1. */
  shaken?: number
}

/** How much further than rain the wind carries snow and leaves over the same fall: they fall slowly. */
export const DRIFT = 1.8
/** How much wider a sway with `wind` swings, as a share of how far it leans. */
export const FLUTTER = 0.35
/** How many times its own beat a sway with `wind` flutters in a breeze, a wind and a gale: quicker as it rises. */
export const FLUTTER_BEATS = [2, 3, 4]
/** How much further than a falling leaf drifts a gale carries a leaf it shakes loose: off and away. */
export const SHAKEN_AWAY = 2

const SPECK_SIZE: Record<SpeckKind, number> = { dust: 0.01, embers: 0.014, rain: 0.008, snow: 0.014, leaves: 0.022, fireflies: 0.018, bubbles: 0.02, smoke: 0.018 }
/** Seconds one fall or rise takes, about: the rest of a swarm's speed comes from that. A speck that lands lies a while too. */
const SPECK_SECONDS: Record<SpeckKind, number> = { dust: 6, embers: 2.2, rain: 0.55, snow: 7, leaves: 6, fireflies: 3, bubbles: 3, smoke: 4 }
const LANDING_SECONDS: Record<Falling, number> = { rain: 0.7, snow: 8.5, leaves: 9 }

const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** How far a snowflake or leaf has swayed at `life` of its fall, frozen where it landed. */
function swayOf(p: Speck, life: number): [number, number] {
  const k = p.kind === 'snow' || p.kind === 'leaves' ? p.kind : null
  if (!k) return [0, 0]
  const l = p.land ? Math.min(life, fallShare(k)) : life
  // snow sways `wander` times a fall, leaves twice that; counted from the fall's start so it repeats each fall
  const a = k === 'leaves' ? 0.08 : 0.05, n = k === 'leaves' ? 2 : 1, l0 = l - p.phase[0]
  return [a * Math.sin((l0 * p.wander[0] * n + p.phase[1]) * TAU), a * 0.8 * Math.sin((l0 * p.wander[2] * n + p.phase[3]) * TAU)]
}
const BANK_BONES = 3
/** Other spots a landing speck tries when nothing stands under where it would come down. */
const LAND_TRIES = 12

function planSpecks(air: AirDoc | undefined, loop: number, ground: (x: number, z: number, top: number, bottom: number) => number, water?: number): Speck[] {
  const out: Speck[] = []
  ;(air?.specks ?? []).forEach((sw, si) => {
    const lo: Vec3 = [Math.min(sw.from[0], sw.to[0]), Math.min(sw.from[1], sw.to[1]), Math.min(sw.from[2], sw.to[2])]
    const hi: Vec3 = [Math.max(sw.from[0], sw.to[0]), Math.max(sw.from[1], sw.to[1]), Math.max(sw.from[2], sw.to[2])]
    const size = sw.size ?? SPECK_SIZE[sw.kind]
    const glow = sw.glow ?? (sw.kind === 'embers' || sw.kind === 'fireflies')
    for (let j = 0; j < sw.count; j++) {
      const r = (k: number) => hash(si + 1, j + 1, k)
      const across = (i: number, k: number) => lo[i] + (hi[i] - lo[i]) * r(k)
      const falls = sw.kind === 'rain' || sw.kind === 'snow' || sw.kind === 'leaves', rises = sw.kind === 'embers' || sw.kind === 'bubbles' || sw.kind === 'smoke'
      const land = !!sw.land && falls, wind: [number, number] = falls && sw.wind ? sw.wind : [0, 0]
      // blown, a speck starts upwind of where it comes down, so the swarm still lands in its box
      const at: Vec3 = [across(0, 1) - wind[0], falls ? hi[1] : rises ? lo[1] : across(1, 2), across(2, 3) - wind[1]]
      // a little quicker or slower each, so a swarm never moves in step
      const seconds = (land ? LANDING_SECONDS[sw.kind as Falling] : SPECK_SECONDS[sw.kind]) * (0.7 + 0.6 * r(4))
      const times = Math.max(1, Math.round(loop / seconds))
      const wander: Speck['wander'] = [1 + Math.floor(r(5) * 2), 1 + Math.floor(r(6) * 2), 1 + Math.floor(r(7) * 2), Math.max(1, Math.round(loop / (2 + 3 * r(8))))]
      const shape: ShapeDoc = sw.kind === 'rain' ? { kind: 'ball', at, r: [size, sw.long ?? 0.07, size] } : sw.kind === 'leaves' ? { kind: 'ball', at, r: [size, size * 0.3, size * 0.65] } : { kind: 'sphere', at, r: size }
      const p: Speck = {
        kind: sw.kind, bone: `~speck${out.length}`, index: -1, swarm: si, at, travel: hi[1] - lo[1], times, wander,
        phase: [r(9), r(10), r(11), r(12), r(13)], shape, color: sw.colors[Math.floor(r(14) * sw.colors.length)], glow, land, wind,
        shaken: sw.shaken && sw.kind === 'leaves' ? r(15) : undefined,
      }
      if (land) {
        // it falls to whatever is under where it comes down, resting on it
        const [sx, sz] = swayOf(p, 1)
        const rest = sw.kind === 'leaves' ? size * 0.3 : sw.kind === 'rain' ? 0 : size * 0.6
        // where nothing stands under it (past an island's edge), it comes down somewhere that has ground, so it never
        // lies on the open air at the box's floor; the floor is kept only when no try finds ground
        // rain lies nowhere, so a drop past the edge falls on out of the box: brought onto the ground, every drop of a
        // weather over a small round of sea came down on it, and in a wind the sky over its downwind side was left bare
        // (Matt saw a gap in the storm octopus's rain, 2026-11-25)
        const tries = sw.kind === 'rain' ? 0 : LAND_TRIES
        const groundAt = (x: number, z: number) => ground(x, z, hi[1], lo[1])
        let g = groundAt(at[0] + wind[0] + sx, at[2] + wind[1] + sz)
        for (let t = 0; t < tries && g <= lo[1] + 1e-6; t++) {
          const x = across(0, 40 + t * 2) - wind[0], z = across(2, 41 + t * 2) - wind[1], h = groundAt(x + wind[0] + sx, z + wind[1] + sz)
          if (h > lo[1] + 1e-6) { at[0] = x; at[2] = z; g = h }
        }
        p.travel = Math.max(0, hi[1] - (g + rest))
        // rain is a new drop each time: it comes down somewhere else in the box, onto whatever is under it there
        if (sw.kind === 'rain') {
          p.falls = Array.from({ length: times }, (_, n) => {
            let x = at[0] + wind[0], z = at[2] + wind[1], floor = g
            for (let t = 0; n && t <= tries; t++) {
              x = lo[0] + (hi[0] - lo[0]) * hash(si + 1, j + 1, 20 + n * 2 + t * 977)
              z = lo[2] + (hi[2] - lo[2]) * hash(si + 1, j + 1, 21 + n * 2 + t * 977)
              floor = ground(x, z, hi[1], lo[1])
              if (floor > lo[1] + 1e-6) break
            }
            return { dx: x - wind[0] - at[0], dz: z - wind[1] - at[2], travel: Math.max(0, hi[1] - floor), wet: floor === water }
          })
        }
      }
      // a streak of rain leans along its fall
      if (sw.kind === 'rain' && (wind[0] || wind[1])) {
        const fall = Math.max(p.travel, 0.05), w = Math.hypot(wind[0], wind[1]), ang = Math.atan2(w, fall)
        const ax: Vec3 = [-wind[1] / w, 0, wind[0] / w]
        // turning the streak's upright toward -wind tips its bottom downwind
        p.lean = axisAngle(ax, -ang) as unknown as [number, number, number, number]
      }
      out.push(p)
    }
  })
  return out
}

/** Every raindrop that comes down on water over a loop, in the order they land. */
function wetDrops(specks: readonly Speck[], loop: number): WaterDrop[] {
  const drops: WaterDrop[] = []
  const share = fallShare('rain')
  // a speck's place in its swarm, as `showWeather` counts it
  const swarm = new Map<number, number>()
  for (const p of specks) swarm.set(p.swarm, (swarm.get(p.swarm) ?? 0) + 1)
  const seen = new Map<number, number>()
  for (const p of specks) {
    const n0 = seen.get(p.swarm) ?? 0
    seen.set(p.swarm, n0 + 1)
    if (!p.falls) continue
    p.falls.forEach((f, n) => {
      if (!f.wet) return
      // the drop is down when this fall's life reaches the share spent falling
      const u = ((((n + share - p.phase[0]) / p.times) % 1) + 1) % 1
      drops.push({ x: p.at[0] + f.dx + p.wind[0], z: p.at[2] + f.dz + p.wind[1], at: u * loop, share: n0 / swarm.get(p.swarm)! })
    })
  }
  return drops.sort((a, b) => a.at - b.at)
}

/** A scene's water with its defaults filled in, and every raindrop that lands on it in a loop. */
function planWater(w: WaterDoc, box: { x0: number; x1: number; z0: number; z1: number }, doc: SceneDoc, specks: Speck[], bones: Bone[], wet: (x: number, z: number) => boolean, stands: (x: number, z: number) => boolean): WaterPlan {
  const cell = w.cell ?? WATER_CELL
  const lin = (h: string) => unit(h).map(linear) as Vec3
  const body = lin(w.color)
  // with no sky named, a pale and a paler step of its own color: an overcast sky seen in dark water
  const skies = w.sky ?? doc.sky
  const sky = skies ? lin(skies[0]) : body.map((c) => Math.min(1, c * 2.5 + 0.08)) as Vec3, horizon = skies ? lin(skies[1]) : body.map((c) => Math.min(1, c * 4 + 0.2)) as Vec3
  const drops = wetDrops(specks, doc.loop)
  return {
    level: w.level, x0: box.x0, z0: box.z0, nx: Math.max(1, Math.ceil((box.x1 - box.x0) / cell)), nz: Math.max(1, Math.ceil((box.z1 - box.z0) / cell)), cell,
    speed: w.speed ?? 0.32, damping: w.damping ?? 0.6, ripple: w.ripple ?? 4, deep: w.deep ?? 0.05, clear: w.clear ?? 0.5,
    splash: w.splash ?? { r: cell * 1.5, depth: cell * 0.2 },
    body, sky, horizon, wet, stands, drops,
    bodies: (w.bodies ?? []).map((b) => ({ bone: bones.findIndex((k) => k.name === b.bone), at: b.at, r: b.r, draft: b.draft ?? b.r * 0.1 })),
    swells: (w.swells ?? []).map((v) => ({ from: v.from, height: v.height, times: v.times, phase: v.phase ?? 0 })),
    floats: (w.floats ?? []).map((f) => ({ bone: bones.findIndex((k) => k.name === f.bone), at: f.at, size: f.size })),
    foam: w.foam ?? 0,
    ...(w.caustics ? { caustics: w.caustics === true ? {} : { ...w.caustics } } : {}),
    ...(w.shore !== undefined ? { shore: w.shore } : {}),
    ...(w.mirror ? { mirror: { strength: w.mirror.strength ?? 1, reach: w.mirror.reach ?? 1 } } : {}),
  }
}

/** Lava as the water it is planned as: its pool, its grid and its height field, slow and thick. */
function lavaPond(l: LavaDoc): WaterDoc {
  const cell = l.cell ?? WATER_CELL
  return { level: l.level, from: l.from, to: l.to, color: (l.colors ?? LAVA_COLORS)[0], cell, clear: 1, speed: l.speed ?? 0.12, damping: l.damping ?? 0.9, ripple: l.ripple ?? 3, splash: { r: l.pop ?? cell * 3, depth: cell * 0.6 } }
}

/** A potion as the water it is planned as: its pool (the square round its circle), its grid and its height field, a little thick. */
function potionPond(l: PotionDoc): WaterDoc {
  const cell = l.cell ?? WATER_CELL, pad = cell * 0.5
  const pop = l.pop ?? cell * 3
  return {
    level: l.level, from: [l.at[0] - l.r - pad, l.at[1] - l.r - pad], to: [l.at[0] + l.r + pad, l.at[1] + l.r + pad], color: (l.colors ?? POTION_COLORS)[1], cell, clear: 1,
    speed: l.speed ?? 0.22, damping: l.damping ?? 0.7, ripple: l.ripple ?? 3, splash: { r: pop * 1.2, depth: pop * (l.dome ?? 0.5) * 0.8 },
  }
}

/** How a scene's potion is stirred, marbles and bubbles. */
function planPotion(l: PotionDoc): PotionPlan {
  const cell = l.cell ?? WATER_CELL, pop = l.pop ?? cell * 3, stir = l.stir ?? 1
  const eddies = Array.from({ length: l.eddies ?? 3 }, (_, i) => ({ out: 0.35 + 0.3 * ((i * 0.618) % 1), times: (stir < 0 ? -1 : 1) * (1 + (i % 2)), phase: (i * 0.37) % 1, spin: (i % 2 ? -1 : 1) as 1 | -1 }))
  return {
    x: l.at[0], z: l.at[1], r: l.r, stir, eddies, bubbles: l.bubbles ?? 18, pop, rise: l.rise ?? 0.7, dome: pop * (l.dome ?? 0.5), fizzLife: l.froth ?? 1.2,
    ramp: (l.colors ?? POTION_COLORS).map(unit) as PotionPlan['ramp'], glow: l.glow ?? 0.85,
  }
}

/** How a scene's lava turns over, cools and bubbles, over the box `box`. */
function planLava(l: LavaDoc, box: { x0: number; x1: number; z0: number; z1: number }): LavaPlan {
  const cell = l.cell ?? WATER_CELL
  const narrow = Math.min(box.x1 - box.x0, box.z1 - box.z0)
  const vents = l.vents ?? [{ at: [(box.x0 + box.x1) / 2, (box.z0 + box.z1) / 2] as [number, number] }]
  return {
    cool: l.cool ?? 3, flow: l.flow ?? 0.06, plate: l.plate ?? 0.1, bubbles: l.bubbles ?? 8, pop: l.pop ?? cell * 3,
    vents: vents.map((v) => ({ x: v.at[0], z: v.at[1], r: v.r ?? narrow / 5, wander: v.wander ?? 0, times: v.times ?? 1, phase: v.phase ?? 0 })),
    ramp: (l.colors ?? LAVA_COLORS).map(unit) as LavaPlan['ramp'],
  }
}

/** Poses one speck's bone for `u`, the share of the loop gone by. */
function poseSpeck(sk: Skeleton, p: Speck, u: number) {
  const b = p.index
  const wave = (k: number, ph: number) => Math.sin((u * k + ph) * TAU)
  const life = (((u * p.times + p.phase[0]) % 1) + 1) % 1
  let dx = 0, dy = 0, dz = 0, size = 1
  if (p.kind === 'rain' || p.kind === 'snow' || p.kind === 'leaves') {
    const f = p.land ? fallAt(p.kind, life) : { drop: life, lying: false, size: Math.sin(Math.PI * life) ** 0.25 }
    const [sx, sz] = swayOf(p, life)
    const fall = p.falls?.[(((Math.floor(u * p.times + p.phase[0]) % p.times) + p.times) % p.times)]
    dx = p.wind[0] * f.drop + sx + (fall?.dx ?? 0); dz = p.wind[1] * f.drop + sz + (fall?.dz ?? 0); dy = -(fall?.travel ?? p.travel) * f.drop
    size = f.size
    if (p.lean) sk.setRotation(b, p.lean)
    if (p.kind === 'leaves') {
      // a leaf flutters as it falls, rocking less as it comes down, and lies flat where it lands
      const settle = f.lying ? 0 : 1 - smoothstep(0.8, 1, f.drop)
      const yaw = axisAngle([0, 1, 0], (p.phase[4] + (f.lying ? 1 : f.drop) * p.wander[1]) * TAU)
      const rock = axisAngle([1, 0, 0], 0.9 * settle * Math.sin((f.drop * 3 * p.wander[0] + p.phase[2]) * TAU))
      sk.setRotation(b, mulQ(yaw, rock))
    }
    sk.offset[b * 3] += dx; sk.offset[b * 3 + 1] += dy; sk.offset[b * 3 + 2] += dz
    // a leaf the wind shakes loose waits on its tree until a wind blows (`blow`)
    sk.size[b] *= p.shaken === undefined ? size : 0
    return
  }
  switch (p.kind) {
    case 'embers':
      dy = p.travel * life
      dx = 0.05 * life * wave(p.wander[0] * p.times, p.phase[1]); dz = 0.05 * life * wave(p.wander[2] * p.times, p.phase[3])
      size = Math.sin(Math.PI * life) ** 0.6 * (1 - 0.6 * life)
      break
    case 'smoke': {
      // a puff swells as it climbs and curls round the column, thinning away at the top; it starts small at the source
      dy = p.travel * life
      const curl = (life * (1 + p.wander[0] * 0.5) + p.phase[1]) * TAU, reach = SMOKE_CURL * Math.sqrt(life)
      dx = reach * Math.sin(curl); dz = reach * Math.cos(curl) * 0.7
      size = (SMOKE_GROW[0] + (SMOKE_GROW[1] - SMOKE_GROW[0]) * life) * Math.min(1, life * 6) * (1 - smoothstep(0.6, 1, life))
      break
    }
    case 'bubbles':
      dy = p.travel * life
      dx = 0.02 * wave(p.wander[0] * p.times * 2, p.phase[1])
      size = Math.sin(Math.PI * life) ** 0.25
      break
    case 'dust':
      dx = 0.06 * wave(p.wander[0], p.phase[1]); dy = 0.04 * wave(p.wander[1], p.phase[2]); dz = 0.06 * wave(p.wander[2], p.phase[3])
      size = 0.55 + 0.45 * wave(p.wander[3], p.phase[4])
      break
    case 'fireflies':
      dx = 0.15 * wave(p.wander[0], p.phase[1]); dy = 0.08 * wave(p.wander[1], p.phase[2]); dz = 0.15 * wave(p.wander[2], p.phase[3])
      // lit about half the time, coming and going softly
      size = Math.max(0, wave(p.wander[3], p.phase[4])) ** 0.4
      break
  }
  sk.offset[b * 3] += dx; sk.offset[b * 3 + 1] += dy; sk.offset[b * 3 + 2] += dz
  sk.size[b] *= size
}

/** How far a puff of smoke curls out from its column by the top. */
export const SMOKE_CURL = 0.05
/** A puff of smoke's size at its source and at the top of its climb, as shares of the swarm's `size`. */
export const SMOKE_GROW: [number, number] = [0.5, 2.2]
/** How far smoke leans downwind: the wind's carry times this, a unit of climb. */
export const SMOKE_LEAN = 0.8

/** Mist as loose blobs: faint, soft, and never part of a surface. */
function looseAir(air: AirDoc | undefined): LooseBlob[] {
  const out: LooseBlob[] = []
  ;(air?.mist ?? []).forEach((m, mi) => {
    const thick = m.thick ?? 0.5
    const r = Math.min(0.45, Math.max(0.15, Math.min(m.half[0], m.half[2]) * 0.5))
    const n = Math.min(160, Math.ceil(((4 * m.half[0] * m.half[2]) / (r * r)) * (0.8 + 1.2 * thick)))
    // spread evenly, on a jittered grid, so the bank has no thick clumps and thin gaps
    const across = Math.max(1, Math.round(Math.sqrt((n * m.half[0]) / m.half[2]))), deep = Math.max(1, Math.ceil(n / across))
    for (let j = 0; j < across * deep; j++) {
      const q = (k: number) => hash(mi + 50, j + 1, k) * 2 - 1
      const gx = ((j % across) + 0.5 + q(1) * 0.4) / across, gz = (Math.floor(j / across) + 0.5 + q(3) * 0.4) / deep
      out.push({
        center: [m.at[0] + (gx * 2 - 1) * m.half[0], m.at[1] + q(2) * m.half[1] * 0.6, m.at[2] + (gz * 2 - 1) * m.half[2]],
        // a flat cushion: wide, and as deep as the bank
        scale: [r * 0.6, Math.max(0.03, m.half[1] * 0.6), r * 0.6],
        color: unit(m.color), opacity: 0.025 + 0.05 * thick, bone: `~mist${mi}-${j % BANK_BONES}`,
      })
    }
  })
  return out
}

const eased = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k) }

/** A sprout's size through its life (0 to 1): grows from nothing over the first `rise` (40%), stands, and shrinks away over the last `fall` (15%). */
export function sprouted(life: number, rise = 0.4, fall = 0.15) {
  return life < 1 - fall ? eased(life / rise) : eased((1 - life) / fall)
}

/** How long a `during` lasts, as a share of the loop: one that ends before it starts runs across the seam. */
/** The shares of a dissolve's time spent gathering and dissolving where it doesn't say. */
export const DISSOLVE_RISE = 0.3, DISSOLVE_FALL = 0.5
/** How far a dissolve's blobs drift where it doesn't say. */
export const DISSOLVE_BY = 0.4
/** Poses a `dissolve` move `life` (0 to 1) through its time: how far gone the bone's blobs are, and their drift. */
export function dissolving(sk: Skeleton, b: number, life: number, m: { by?: number; rise?: number; fall?: number }) {
  const rise = m.rise ?? DISSOLVE_RISE, fall = m.fall ?? DISSOLVE_FALL
  const here = life < 1 - fall ? Math.min(1, life / rise) : Math.min(1, (1 - life) / fall)
  sk.gone[b] = Math.max(sk.gone[b], 1 - here)
  sk.lift[b] = m.by ?? DISSOLVE_BY
}
const spanOf = (d: During) => (((d[1] - d[0]) % 1) + 1) % 1

/**
 * How far through its `during` a move is at `u` of the loop: 0 as it starts, 1 from its end until it starts again.
 * With none, `u` itself, so the move fills the loop.
 */
export function duringAt(u: number, d?: During) {
  if (!d) return u
  const k = (((u - d[0]) % 1) + 1) % 1
  return Math.min(1, k / spanOf(d))
}

/** The share of its way at each end over which a passing thing grows in and shrinks away. */
export const PASS_EDGE = 0.06

/**
 * A `pass` move at `life` (0 to 1 along its way) for a thing drawn `phase` along it: how far it stands from where it
 * is drawn, as a share of the way, and its size, which is 0 at both ends so the jump back is never seen.
 */
export function passed(life: number, phase: number): [number, number] {
  const ease = (t: number) => { const k = Math.min(1, Math.max(0, t)); return k * k * (3 - 2 * k) }
  return [life - (((phase % 1) + 1) % 1), ease(life / PASS_EDGE) * ease((1 - life) / PASS_EDGE)]
}

/** A sound description (see `checkScene`) made ready to build and play. Throws on an unsound one. */
/** `puffs` keeps hidden bones for a tap's puff of sparkles (`poke.ts`); a creature taken from a scene goes without. */
/** `ground` is the ground what falls lands on, in place of the description's own parts: weather laid over another scene (skyRecipes.ts) lands on that scene's. */
export function compileScene(given: SceneDoc, { puffs = true, ground: under, water: level }: {
  puffs?: boolean
  /** What falls lands on instead of this scene's own ground: another scene's (`CompiledScene.ground`), for weather laid over it. */
  ground?: (x: number, z: number, top: number, bottom: number) => number
  /** The height of that scene's water, so drops `ground` brings down on it are counted in `landed`. */
  water?: number
} = {}): CompiledScene {
  const errs = checkScene(given)
  if (errs.length) throw new Error(`Scene "${String((given as { name?: unknown })?.name)}" has ${errs.length} mistake${errs.length > 1 ? 's' : ''}: ${errs.slice(0, 5).join('; ')}`)
  // the shared moon, sun and stars are parts like any other from here on
  const doc = withMaterials(withHeavens(given))
  const bones: Bone[] = [{ name: 'land', parent: -1, head: [0, 0, 0] }]
  for (const b of doc.bones ?? []) bones.push({ name: b.name, parent: b.parent ? bones.findIndex((k) => k.name === b.parent) : 0, head: b.at })
  const palette = doc.palette.map(rgb)
  const moves = doc.moves ?? []
  const windy = moves.filter((m): m is Extract<MoveDoc, { kind: 'sway' }> => m.kind === 'sway' && !!m.wind)
  // spins the wind turns, each with where it has got to: its turns over the plain spin's, the rate it was turning at and when
  const rustling = moves.filter((m): m is Extract<MoveDoc, { kind: 'rustle' }> => m.kind === 'rustle' && m.wind !== undefined)
  const turned = moves.filter((m): m is Extract<MoveDoc, { kind: 'spin' }> => m.kind === 'spin' && m.wind !== undefined)
    .map((m) => ({ m, off: 0, rate: 0, run: 0, u: Number.NaN }))
  const lights = doc.lights ?? []
  // what weather lands on: parts that stay put (on no bone, or one that only sways), in order, a drift over those before it
  const moved = new Set<string>()
  for (const m of moves) if (m.kind !== 'sway') moved.add(m.bone)
  // what swells and fades (smoke puffs, rings on water) takes no snow lying, though it is solid
  const swelling = new Set<string>()
  for (const m of moves) if (m.kind === 'pulse' || (m.kind === 'drift' && m.grow)) swelling.add(m.bone)
  // what floats rides the water, so it is no ground under it
  for (const f of doc.water?.floats ?? []) moved.add(f.bone)
  // what only visits (a `pass` kept to part of the loop: a car that drives through) gathers no snow: it is not there to
  // be snowed on for most of the loop, and where it waits at rest the ground under it is as white as the rest
  const visiting = new Set<string>()
  for (const m of moves) if (m.kind === 'pass' && m.during) visiting.add(m.bone)
  for (const b of doc.bones ?? []) {
    if (b.parent && moved.has(b.parent)) moved.add(b.name)
    if (b.parent && visiting.has(b.parent)) visiting.add(b.name)
  }
  // a part written somewhere else and set down here (PartDoc.placed): its shape and paint are read where it was written
  const placers = doc.parts.map((p) => (p.placed ? placer(p.placed.foot, p.placed) : undefined))
  const solidShapes = (thin: number) => {
    const out: Shape[] = [], still: Shape[] = []
    // what snow can lie on: every part that is solid and takes light, still or moving, with the bone that carries it
    const lie: Shape[] = [], lieBone: number[] = []
    for (const [i, p] of doc.parts.entries()) {
      const t = placers[i]
      const sh = t ? placedShape(toShape(p.shape, thin / t.size), t) : toShape(p.shape, thin, (x, z) => groundUnder(still, x, z, 4, -1))
      out.push(sh)
      if (!p.glow && !(p.bone && moved.has(p.bone))) still.push(sh)
      if (!p.glow && !p.bone?.startsWith('~') && !(p.bone && (swelling.has(p.bone) || visiting.has(p.bone)))) { lie.push(sh); lieBone.push(p.bone ? bones.findIndex((b) => b.name === p.bone) : 0) }
    }
    return { out, still, lie, lieBone }
  }
  // what hangs in the air rides bones of its own, after the scene's: a bone for each speck, a few for each bank of mist
  const lands = (doc.air?.specks ?? []).some((m) => m.land)
  // lava lies in its pool as water does, on the same grid and the same height field: it is planned as water, with its heat beside
  const pond = doc.water ?? (doc.lava && lavaPond(doc.lava)) ?? (doc.potion && potionPond(doc.potion))
  let solid: ReturnType<typeof solidShapes> | undefined
  const standing = () => (solid ??= solidShapes(0.02)).still
  const ground = (lands && !under) || pond ? standing() : []
  const pondBox = pond && { x0: Math.min(pond.from[0], pond.to[0]), x1: Math.max(pond.from[0], pond.to[0]), z0: Math.min(pond.from[1], pond.to[1]), z1: Math.max(pond.from[1], pond.to[1]) }
  /** Whether there is water at (x, z): inside the box, with a bed of still ground under the level to hold it (looked for from just over the surface, so a roof overhead is not in the way). */
  // a potion's pool is round: past its rim there is none, whatever lies under the level there
  const outside = (x: number, z: number) => !!doc.potion && !doc.water && !doc.lava && Math.hypot(x - doc.potion.at[0], z - doc.potion.at[1]) > doc.potion.r
  const bedAt = (x: number, z: number) => !pond || !pondBox || x < pondBox.x0 || x > pondBox.x1 || z < pondBox.z0 || z > pondBox.z1 || outside(x, z) ? -Infinity
    : groundUnder(ground, x, z, pond.level + (pond.cell ?? WATER_CELL), -SMALL_REACH * 2)
  const wetAt = (x: number, z: number) => { const bed = bedAt(x, z); return !!pond && bed > -SMALL_REACH * 2 + 1e-6 && bed < pond.level - WATER_LEAST }
  const standsAt = (x: number, z: number) => !!pond && bedAt(x, z) >= pond.level - WATER_LEAST
  const groundAt = (x: number, z: number, top: number, bottom: number) => {
    const g = groundUnder(standing(), x, z, top, bottom)
    // nothing between the sky and the water there: the water is what it lands on
    return pond && g < pond.level && wetAt(x, z) ? pond.level : g
  }
  const movedBone = bones.map((b) => moved.has(b.name))
  /** Like `groundAt`, but over moving parts too, and with the bone that carries what is met (0 for the land or water). */
  const lyingAt = (x: number, z: number, top: number, bottom: number) => {
    const { lie, lieBone } = (solid ??= solidShapes(0.02))
    const y = groundUnder(lie, x, z, top, bottom)
    if (!(y > bottom)) return { y, bone: 0 }
    if (pond && y < pond.level && wetAt(x, z)) return { y: pond.level, bone: 0 }
    // the part met is the one nearest the point it was met at
    let best = Infinity, bone = 0
    for (const [k, sh] of lie.entries()) {
      if (x < sh.min[0] || x > sh.max[0] || z < sh.min[2] || z > sh.max[2] || y < sh.min[1] - 0.01 || y > sh.max[1] + 0.01) continue
      const d = sh.sdf(x, y, z)
      if (d < best) { best = d; bone = lieBone[k] }
    }
    bone = Math.max(0, bone)
    // on something that moves about, the still ground under it takes snow too (it is bare there once the thing has gone)
    if (bone > 0 && movedBone[bone]) {
      const under = groundAt(x, z, top, bottom)
      if (under > bottom && under < y - 1e-6) return { y, bone, under }
    }
    return { y, bone }
  }
  const specks = planSpecks(doc.air, doc.loop, under ?? groundAt, under ? level : pond?.level)
  const water = pond && pondBox ? planWater(pond, pondBox, doc, specks, bones, wetAt, standsAt) : undefined
  if (water && pond) water.depth = (x, z) => { const bed = bedAt(x, z); return bed > -SMALL_REACH * 2 + 1e-6 ? Math.max(0, pond.level - bed) : 0 }
  if (water && doc.lava) water.lava = planLava(doc.lava, pondBox!)
  else if (water && doc.potion && !doc.water) water.potion = planPotion(doc.potion)
  const banks = doc.air?.mist ?? []
  banks.forEach((m, mi) => { for (let k = 0; k < BANK_BONES; k++) bones.push({ name: `~mist${mi}-${k}`, parent: 0, head: m.at }) })
  for (const p of specks) { p.index = bones.length; bones.push({ name: p.bone, parent: 0, head: p.at }) }
  // a tap on the land throws sparkles from where it lands (poke.ts); they wait hidden at the view's target
  const puffBones = puffs ? Array.from({ length: PUFFS }, (_, k) => bones.push({ name: `~puff${k}`, parent: 0, head: doc.camera.target }) - 1) : []
  const sparkle = palette.reduce((a, c) => (c[0] + c[1] + c[2] > a[0] + a[1] + a[2] ? c : a), palette[0])
  const bankBone = (mi: number, k: number) => bones.findIndex((b) => b.name === `~mist${mi}-${k}`)
  const bankBones = banks.map((_, mi) => Array.from({ length: BANK_BONES }, (_, k) => bankBone(mi, k)))
  const haze = doc.air?.haze
  const cutaways = (doc.bones ?? []).flatMap((b, i) => (b.cutaway ? [i + 1] : []))
  // a cutaway wall is taken away whenever the view is outside it, so its outside is never seen and is not cut: the way
  // out is the one `cutAway` tests, from the view's target to the wall's bone, on the level
  const awayOf = new Map((doc.bones ?? []).flatMap((b): [string, Vec3][] => {
    if (!b.cutaway) return []
    const ox = b.at[0] - doc.camera.target[0], oz = b.at[2] - doc.camera.target[2], l = Math.hypot(ox, oz)
    return l > 1e-6 ? [[b.name, [ox / l, 0, oz / l]]] : []
  }))
  // lights a bone carries (LightDoc.bone): a skeleton of the scene's own, posed from the time alone when they are asked for
  const carriers = lights.map((l) => (l.bone ? bones.findIndex((b) => b.name === l.bone) : -1))
  let carrier: Skeleton | undefined

  const compiled: CompiledScene = {
    name: doc.name,
    loop: doc.loop,
    orbit: { target: doc.camera.target, distance: doc.camera.distance, azimuth: doc.camera.azimuth, elevation: doc.camera.elevation },
    swing: doc.camera.swing ?? 0,
    palette,
    bones,
    beams: (doc.air?.shafts ?? []).filter((m) => (m.seen ?? 0) > 0),
    windows: doc.air?.windows ?? [],
    fires: (doc.fires ?? []).map((f, i) => ({
      at: f.at, r: f.r, height: f.height ?? f.r * 3.6, sparks: f.sparks ?? 1.5, seed: f.seed ?? i + 1, ...(f.sheltered ? { sheltered: true } : {}),
      colors: (f.colors ?? FIRE_COLORS).map((c) => unit(c)) as FirePlan['colors'],
      lights: lights.flatMap((l, index) => (l.fire === i ? [{ index, ...(l.flicker ? { flicker: l.flicker } : {}) }] : [])),
    })),
    look: {
      palette,
      dither: doc.look?.dither ?? 0.1,
      glow: doc.look?.glow ?? 1.5,
      outline: doc.look?.outline === false ? null : darkest(palette),
      edges: doc.look?.edges === false ? 0 : 1,
      sky: doc.sky ? [rgb(doc.sky[0]), rgb(doc.sky[1]), doc.skyReach ?? 1] : undefined,
      bands: doc.look?.bands || undefined,
      heat: doc.look?.heat ? { pixels: doc.look.heat, pace: heatPace(doc.loop) } : undefined,
      selout: doc.look?.selout || undefined,
      cycle: doc.look?.cycle?.map((c) => ({ colors: c.colors.map(rgb), pace: c.times / doc.loop })),
    },
    steps: doc.look?.steps ?? false,
    touching: doc.parts.map((p, i) => (p.touches ? i : -1)).filter((i) => i >= 0),
    paints: doc.parts.map((p, i) => ({
      paint: paintOf(p), back: placers[i]?.same === false ? placers[i]!.back : undefined, backDir: placers[i]?.same === false ? placers[i]!.backDir : undefined,
      dressed: !!(p.ink || (doc.cover && !p.bare && !p.glow)), ramp: p.ramp, keeps: !!(p.keeps && !p.lit),
      near: (() => {
        const first = (q: PaintDoc): Extract<PaintDoc, { kind: 'near' }> | undefined => typeof q === 'string' ? undefined : q.kind === 'near' ? q : q.kind === 'faces' ? first(q.side) ?? (q.top === undefined ? undefined : first(q.top)) ?? (q.under === undefined ? undefined : first(q.under)) : q.kind === 'split' ? first(q.below) ?? first(q.above) : q.kind === 'weathered' || q.kind === 'decal' ? first(q.paint) : undefined
        const n = first(paintOf(p))
        if (!n) return undefined
        let sh: Shape | undefined
        const back = placers[i]?.same === false ? placers[i]!.back : undefined
        return (at: Vec3) => { sh ??= toShape(n.shape, 0); const q = back ? back(at) : at; return sh.sdf(q[0], n.at ?? q[1], q[2]) < n.within }
      })(),
    })),
    spec(detail, steps) {
      const spacing = detail * (doc.grid ?? 1)
      const thin = spacing * 0.75
      const shapes = solidShapes(thin).out
      const parts: VoxelPart[] = doc.parts.map((p, i) => {
        const shape = shapes[i], t = placers[i]
        const paint = toPaint(paintOf(p), spacing / (t?.size ?? 1), 'letterAt' in shape ? (shape.letterAt as (p: Vec3, n: Vec3) => string | undefined) : undefined, shape.pieceAt)
        return {
        shape, color: t && typeof paint === 'function' ? (q: Vec3, n: Vec3) => paint(t.back(q), t.backDir(n)) : paint, bone: p.bone ?? 'land', glow: p.glow, laid: p.laid, noShadow: p.noShadow,
        grime: p.grime === undefined ? undefined : unit(p.grime), bare: p.bare,
        glass: p.glass, strokes: p.strokes, away: p.noUnderside ? [0, -1, 0] : awayOf.get(p.bone ?? 'land'),
        ink: p.ink && { kind: p.ink.kind, amount: p.ink.amount, color: p.ink.color === undefined ? undefined : unit(p.ink.color) },
        }
      })
      for (const p of specks) parts.push({ shape: toShape(p.shape, thin), color: unit(p.color), bone: p.bone, glow: p.glow, noShadow: true, bare: true })
      for (const b of puffBones) parts.push({ shape: toShape({ kind: 'sphere', at: doc.camera.target, r: spacing * 2 }, thin), color: sparkle.map((c) => c / 255) as Vec3, bone: bones[b].name, glow: true, noShadow: true, bare: true })
      // only what the scene sets: a key left undefined would wipe the builder's default
      const light: VoxelSpec['light'] = { ...PAINTED }
      if (doc.light?.from) light.dir = doc.light.from
      for (const k of ['ambient', 'shadow', 'ramp', 'crevice', 'wear', 'bounce'] as const) if (doc.light?.[k] !== undefined) light[k] = doc.light[k]
      if (steps?.length) light.steps = { palette: steps.map((c) => [c[0] / 255, c[1] / 255, c[2] / 255] as Vec3) }
      const beams = (doc.air?.shafts ?? []).map((b) => ({ from: b.from, to: b.to, r: b.r, color: unit(b.color), strength: b.strength ?? 0.6 }))
      // a lamp that stays put casts shadows baked once; byte k of each blob is light k
      const lamps = lights.slice(0, MAX_LAMPS).map((l) => (!l.shadows || l.circle ? null : { at: l.at, reach: l.range, clear: l.clear }))
      const cover = doc.cover && { kind: doc.cover.kind, color: unit(doc.cover.color), amount: doc.cover.amount }
      const { target: tg, distance: dist, azimuth: az, elevation: el } = doc.camera
      const ra = (az * Math.PI) / 180, re = (el * Math.PI) / 180
      const eye: Vec3 = [tg[0] + dist * Math.sin(ra) * Math.cos(re), tg[1] + dist * Math.sin(re), tg[2] + dist * Math.cos(ra) * Math.cos(re)]
      const sky: [Vec3, Vec3] | undefined = doc.sky ? [unit(doc.sky[0]), unit(doc.sky[1])] : doc.air?.haze ? [unit(doc.air.haze.color), unit(doc.air.haze.color)] : undefined
      return { bones, parts, spacing, light, loose: looseAir(doc.air), beams, lamps, cover, eye, sky, focus: doc.focus, disc: doc.disc, trueShell: doc.trueShell }
    },
    empty(built) {
      const seen = new Set<number>()
      for (let i = 0; i < built.partOf.length; i++) seen.add(built.partOf[i])
      return doc.parts.map((_, i) => i).filter((i) => !seen.has(i))
    },
    cutAway(sk, eye, target) {
      for (const k of cutaways) {
        const at = bones[k].head
        const ox = at[0] - target[0], oz = at[2] - target[2]
        if (ox * (eye[0] - at[0]) + oz * (eye[2] - at[2]) > 0) sk.size[k] = 0
      }
    },
    blow(sk, t, wind, wrap, given) {
      const u = t / doc.loop, carry = Math.hypot(wind[0], wind[1])
      const level = Math.min(WIND_MOST, Math.max(0, given ?? windLevelOf(carry)))
      // leaves tremble further as the wind rises, up to `wind` times as far in a gale
      for (const m of rustling) {
        const b = sk.index(m.bone)
        if (sk.gone[b] < 0) sk.gone[b] *= 1 + (m.wind! - 1) * (level / WIND_MOST)
      }
      for (const s of turned) {
        // the turns over the plain spin's go up evenly by level; a gust hurries them (`gustRun` loops); a change of level
        // or a jump back in time carries on from where they were rather than jumping
        const rate = ((s.m.wind! - s.m.times) * level) / WIND_MOST, run = gustRun(u)
        if (!Number.isNaN(s.u)) {
          if (u < s.u) s.off += s.rate * (s.run - run)
          s.off += (s.rate - rate) * run
        }
        s.rate = rate; s.run = run; s.u = u
        const extra = ((rate * run + s.off) % 1) * TAU, b = sk.index(s.m.bone)
        sk.setRotation(b, mulQ(sk.rotation.subarray(b * 4, b * 4 + 4), axisAngle(moveAxis(s.m.axis), extra)))
      }
      // leaves shaken loose: none in a breeze, half of them windy, all in a gale, and a gale carries them off before they lie
      const loose = Math.min(1, Math.max(0, (level - 1) / 2)), away = Math.min(1, Math.max(0, level - 2))
      for (const p of specks) {
        if (p.shaken === undefined) continue
        const life = (((u * p.times + p.phase[0]) % 1) + 1) % 1, f = fallAt('leaves', life), b = p.index
        // eased in by its place in the swarm as the wind rises, so none pops out mid-fall
        const shown = smoothstep(p.shaken * 0.85, p.shaken * 0.85 + 0.15, loose)
        sk.size[b] = f.size * shown * (f.lying ? 1 - away : 1)
        if (!shown || !carry) continue
        // straight down in a wind that only shakes them; a gale takes them downwind, quicker the further they fall
        const off = p.travel * DRIFT * SHAKEN_AWAY * away * f.drop ** 1.5
        sk.offset[b * 3] += wind[0] * off
        sk.offset[b * 3 + 2] += wind[1] * off
      }
      if (!carry) return
      for (const p of specks) {
        if (p.kind === 'smoke') {
          // smoke leans downwind, the further the higher it has climbed
          const life = (((u * p.times + p.phase[0]) % 1) + 1) % 1, up = p.travel * life * SMOKE_LEAN, b = p.index
          sk.offset[b * 3] += wind[0] * up
          sk.offset[b * 3 + 2] += wind[1] * up
          continue
        }
        if (p.kind !== 'rain' && p.kind !== 'snow' && p.kind !== 'leaves') continue
        if (p.shaken !== undefined) continue
        const life = (((u * p.times + p.phase[0]) % 1) + 1) % 1
        const f = p.land ? fallAt(p.kind, life) : { drop: life }
        const fall = p.falls?.[(((Math.floor(u * p.times + p.phase[0]) % p.times) + p.times) % p.times)]
        const travel = fall?.travel ?? p.travel, k = p.kind === 'rain' ? 1 : DRIFT
        const b = p.index, left = travel * (1 - f.drop) * k
        sk.offset[b * 3] -= wind[0] * left
        sk.offset[b * 3 + 2] -= wind[1] * left
        if (wrap) for (const [c, k] of [[0, 0], [2, 1]] as const) {
          const x = sk.bones[b].head[c] + sk.offset[b * 3 + c] - wrap.at[k], span = 2 * wrap.half
          const into = ((((x + wrap.half) % span) + span) % span) - wrap.half
          sk.offset[b * 3 + c] += into - x
        }
        if (p.kind === 'rain') {
          const w = Math.hypot(wind[0], wind[1])
          // its top leans upwind, where it came from, as far as it is carried a unit of fall
          sk.setRotation(b, mulQ(axisAngle([-wind[1] / w, 0, wind[0] / w], Math.atan(w)), sk.rotation.subarray(b * 4, b * 4 + 4)))
        }
      }
      if (!windy.length) return
      const w = Math.hypot(wind[0], wind[1]), push = Math.sqrt(w), down: Vec3 = [wind[1] / w, 0, -wind[0] / w]
      for (const m of windy) {
        const b = sk.index(m.bone), at = duringAt(u, m.during) * m.times + (m.phase ?? 0), most = (m.wind ?? 0) * push * (Math.PI / 180)
        // leans its top downwind (up turned toward the way the wind goes), and swings wider about its own axis, quicker as the
        // wind rises: twice its own beat in a breeze, `FLUTTER_BEATS` by level, one beat passed to the next as it changes
        const lv = Math.min(FLUTTER_BEATS.length - 1, Math.max(0, level - 1)), lo = Math.floor(lv), k = lv - lo, hi = Math.min(FLUTTER_BEATS.length - 1, lo + 1)
        const swing = (1 - k) * Math.sin(at * FLUTTER_BEATS[lo] * TAU) + k * Math.sin(at * FLUTTER_BEATS[hi] * TAU)
        const flutter = axisAngle(moveAxis(m.axis), swing * most * FLUTTER)
        sk.setRotation(b, mulQ(axisAngle(down, most), mulQ(sk.rotation.subarray(b * 4, b * 4 + 4), flutter)))
      }
    },
    pose(sk, t) {
      sk.reset()
      const u = t / doc.loop
      for (const m of moves) {
        const b = sk.index(m.bone), at = duringAt(u, m.during) * m.times + (m.phase ?? 0)
        if (m.kind === 'spin' || m.kind === 'sway') {
          const turn = axisAngle(moveAxis(m.axis), m.kind === 'spin' ? at * TAU : Math.sin(at * TAU) * m.degrees * (Math.PI / 180))
          // moves on one bone add up, in the order they are written
          sk.setRotation(b, mulQ(sk.rotation.subarray(b * 4, b * 4 + 4), turn))
        } else if (m.kind === 'bob') {
          const k = Math.sin(at * TAU)
          for (let i = 0; i < 3; i++) sk.offset[b * 3 + i] += m.by[i] * k
        } else if (m.kind === 'drift') {
          const life = ((at % 1) + 1) % 1, [g0, g1] = m.grow ?? [1, 1]
          for (let i = 0; i < 3; i++) sk.offset[b * 3 + i] += m.by[i] * life
          sk.size[b] *= Math.sin(Math.PI * life) ** 0.6 * (g0 + (g1 - g0) * life)
        } else if (m.kind === 'sprout') {
          sk.size[b] *= sprouted(((at % 1) + 1) % 1, m.rise, m.fall)
        } else if (m.kind === 'pass') {
          const life = ((at % 1) + 1) % 1, [along, size] = passed(life, m.phase ?? 0)
          for (let i = 0; i < 3; i++) sk.offset[b * 3 + i] += m.by[i] * along
          sk.size[b] *= size
        } else if (m.kind === 'dissolve') {
          dissolving(sk, b, ((at % 1) + 1) % 1, m)
        } else if (m.kind === 'rustle') {
          setRustle(sk.gone, sk.lift, b, m.by, at)
        } else {
          sk.size[b] *= m.size[0] + (m.size[1] - m.size[0]) * (0.5 + 0.5 * Math.sin(at * TAU))
        }
      }
      // mist drifts slowly to and fro, a third of a bank out of step with the next
      banks.forEach((m, mi) => {
        for (let k = 0; k < BANK_BONES; k++) {
          const b = bankBones[mi][k], w = Math.sin((u + k / BANK_BONES) * TAU)
          sk.offset[b * 3] += m.half[0] * 0.25 * w
          sk.offset[b * 3 + 2] += m.half[2] * 0.15 * Math.cos((u + k / BANK_BONES) * TAU)
        }
      })
      for (const p of specks) poseSpeck(sk, p, u)
      for (const b of puffBones) sk.size[b] = 0
      sk.update()
    },
    haze: haze ? { color: unit(haze.color).map(linear) as Vec3, from: haze.from ?? 0, to: haze.to ?? 4 } : undefined,
    ground: groundAt,
    lying: lyingAt,
    water,
    landed: water?.drops ?? wetDrops(specks, doc.loop),
    lights(t) {
      const out = lightsAt(lights, t / doc.loop)
      if (!carriers.some((k) => k >= 0)) return out
      carrier ??= new Skeleton(bones)
      compiled.pose(carrier, t)
      return out.map((l, i) => (carriers[i] < 0 ? l : { ...l, position: carried(carrier!.matrix, carriers[i], l.position), ...(l.cone ? { cone: { ...l.cone, toward: turnedBy(carrier!.matrix, carriers[i], l.cone.toward) } } : {}) }))
    },
  }
  return compiled
}

/** A point in the rest pose where bone `b`'s skin matrix (column-major, `Skeleton.matrix`) puts it. */
export function carried(m: ArrayLike<number>, b: number, [x, y, z]: readonly number[]): Vec3 {
  const o = b * 16
  return [m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12], m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13], m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14]]
}

/** A direction in the rest pose as bone `b`'s skin matrix turns it, of length 1 (a cone of light a bone carries). */
export function turnedBy(m: ArrayLike<number>, b: number, [x, y, z]: readonly number[]): Vec3 {
  const o = b * 16
  const v: Vec3 = [m[o] * x + m[o + 4] * y + m[o + 8] * z, m[o + 1] * x + m[o + 5] * y + m[o + 9] * z, m[o + 2] * x + m[o + 6] * y + m[o + 10] * z]
  const l = Math.hypot(v[0], v[1], v[2])
  return l > 1e-9 ? [v[0] / l, v[1] / l, v[2] / l] : [x, y, z]
}

/** How bright a flickering light is `u` of the way through the loop, beside its own strength: two flickers out of step, so it doesn't beat like a clock, but still loops. */
export const flickerAt = (f: { by: number; times: number } | undefined, u: number): number => (f ? 1 + f.by * (0.6 * Math.sin(u * f.times * TAU) + 0.4 * Math.sin(u * f.times * 3 * TAU + 1.3)) : 1)

/** Described lights as they shine `u` of the way through the loop (0 to 1): flickering, going round, coming and going. */
export function lightsAt(lights: readonly LightDoc[], u: number): PointLight[] {
  return lights.map((l) => {
    const c = unit(l.color)
    const on = l.during ? sprouted(duringAt(u, l.during) % 1, 0.2, 0.2) : 1
    const k = on * l.strength * flickerAt(l.flicker, u)
    const a = l.circle ? (u * l.circle.times + (l.circle.phase ?? 0)) * TAU : 0, r = l.circle?.r ?? 0
    return { position: [l.at[0] + Math.cos(a) * r, l.at[1], l.at[2] - Math.sin(a) * r], color: [linear(c[0]) * k, linear(c[1]) * k, linear(c[2]) * k], range: l.range, ...(l.cone ? { cone: coneOf(l.cone) } : {}) }
  })
}

/** How much of a cone's angle its light fades over, and how much of it the air shows, where a description leaves them out. */
export const CONE_SOFT = 0.35, CONE_AIR = 1

/** A description's cone as a light carries it: its way made of length 1, and what was left out filled in. */
export function coneOf(c: NonNullable<LightDoc['cone']>): LightCone {
  const l = Math.hypot(c.toward[0], c.toward[1], c.toward[2]) || 1
  return { toward: [c.toward[0] / l, c.toward[1] / l, c.toward[2] / l], angle: c.angle, soft: c.soft ?? CONE_SOFT, air: c.air ?? CONE_AIR }
}

// --- Lamps that come on when it is dark

/** How much of its lightness and of its color a lamp keeps while it is not lit, where its part names no `unlit` color. */
export const UNLIT_LIGHT = 0.62, UNLIT_COLOR = 0.3

/** A color as a lamp of it looks while it is not lit: darker and nearly gray, as glass with nothing behind it. */
export function dulled(color: string): string {
  const [l, a, b] = toOklab(unit(color))
  return '#' + fromOklab([l * UNLIT_LIGHT, a * UNLIT_COLOR, b * UNLIT_COLOR]).map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('')
}

/** Whether something lit `when` is lit: by day or in the dark, with the scene's `lamps` deciding for those that wait for the dark. */
export function isLit(when: LitWhen | undefined, dark: boolean, lamps?: 'dark' | 'always'): boolean {
  return when === undefined || when === 'always' || (when === 'dark' ? dark || lamps === 'always' : when === 'night' ? dark : !dark)
}

/** Whether anything in a description is lit only some of the time, so that the time of day changes it. */
export function hasLamps(doc: SceneDoc): boolean {
  const some = (w: LitWhen | undefined) => w !== undefined && w !== 'always'
  return doc.parts.some((p) => some(p.lit)) || (doc.lights ?? []).some((l) => some(l.lit)) || (doc.air?.specks ?? []).some((k) => some(k.lit))
}

const repaint = (p: PaintDoc, f: (c: string) => string): PaintDoc => {
  if (typeof p === 'string') return f(p)
  const out: Record<string, unknown> = { ...p }
  for (const [k, v] of Object.entries(p)) {
    if (k === 'kind' || k === 'shape') continue
    if (typeof v === 'string' && HEX.test(v)) out[k] = f(v)
    else if (Array.isArray(v) && v.every((c) => typeof c === 'string')) out[k] = v.map(f)
    else if (v && typeof v === 'object' && !Array.isArray(v)) out[k] = 'kind' in v ? repaint(v as PaintDoc, f) : Object.fromEntries(Object.entries(v).map(([n, c]) => [n, f(c as string)]))
  }
  return out as PaintDoc
}

/**
 * A description as it stands by day (`dark` false) or in the dark: every light, glowing part and swarm of specks whose
 * `lit` says it is not lit now is put out. A light shines at strength 0 (it keeps its place in the list, which baked
 * lamp shadows and props' picks go by); a part stops glowing and takes its `unlit` color, or a dull shade of its own
 * paint (`dulled`), or is left out where it is `unlit: 'gone'`; specks are left out. `lamps` (the scene's own where
 * left out) set to 'always' keeps everything that waits for the dark lit. Colors it adds join the palette while there
 * is room. A description nothing changes in comes back as it is, so a caller can tell there is nothing to cut again.
 */
export function litFor(given: SceneDoc, dark: boolean, lamps: 'dark' | 'always' | undefined = given.lamps): SceneDoc {
  // the shared moon and stars wait for the night, and the sun for the day, as parts written out do
  const doc = withMaterials(withHeavens(given))
  const on = (w: LitWhen | undefined) => isLit(w, dark, lamps)
  if (doc.parts.every((p) => on(p.lit)) && (doc.lights ?? []).every((l) => on(l.lit)) && (doc.air?.specks ?? []).every((k) => on(k.lit)) && (doc.air?.shafts ?? []).every((k) => on(k.lit)) && (doc.air?.windows ?? []).every((k) => on(k.lit ?? 'day')) && (doc.fires ?? []).every((f) => on(f.lit))) return doc
  // a fire that is out is not there, and the lights that name the ones still burning follow them to their new places in the list
  const burning = (doc.fires ?? []).map((f) => on(f.lit)), moved = burning.map((_, i) => burning.slice(0, i).filter(Boolean).length)
  const added = new Set<string>()
  const dull = (c: string) => { const d = dulled(c); added.add(d); return d }
  const parts: PartDoc[] = []
  for (const p of doc.parts) {
    if (on(p.lit)) parts.push(p)
    else if (p.unlit !== 'gone') {
      const { glow: _glow, lit: _lit, unlit, ...rest } = p
      if (unlit) added.add(unlit)
      // its face stays whole over whatever it lies on (`laid`), or a pane and its frame would each lose the face inside the other
      parts.push({ ...rest, paint: unlit ?? repaint(paintOf(p), dull), ...(p.glow ? { laid: true } : {}) })
    }
  }
  const palette = [...doc.palette]
  for (const c of added) if (palette.length < MAX_PALETTE_SIZE && !palette.includes(c)) palette.push(c)
  return {
    ...doc,
    palette,
    parts,
    lights: doc.lights?.map((l) => { const { fire, ...rest } = l; const lit = on(l.lit) ? rest : { ...rest, strength: 0 }; return fire !== undefined && burning[fire] ? { ...lit, fire: moved[fire] } : lit }),
    ...(doc.fires ? { fires: doc.fires.filter((_, i) => burning[i]) } : {}),
    air: doc.air && { ...doc.air, specks: doc.air.specks?.filter((k) => on(k.lit)), shafts: doc.air.shafts?.filter((k) => on(k.lit)), windows: doc.air.windows?.filter((k) => on(k.lit ?? 'day')) },
  }
}
