# Writing scenes and props for @blobscape/engine

This guide is for anyone writing scenes for the engine: a person, or a coding agent working in a project that installs
`@blobscape/engine`. The package ships the tools (the scene type, its checker, its compiler, the cutter, the stage),
not the scenes and props of blobscape.dev. Here is how to write your own.

Every name used below is exported from `@blobscape/engine`. Types such as `SceneDoc` carry a doc comment on every
field, so an editor's hover is the full reference; this guide is the short version and the rules.

## What a scene description is

A scene is data, not code: one plain object (`SceneDoc`) listing shapes, paints, bones, moves and lights. The engine
checks it, cuts its shapes into blobs on a grid, poses its bones from the time alone, and draws it (as pixel art or
in another look). Because it is data, you can keep it as JSON, write it from a prompt, check it before anything runs
and change it a line at a time.

Units and directions:

- About 1 unit is a small house. A whole scene is about 4 across.
- y is up and the ground is y = 0. The camera starts on the +z side, so turn the interesting face toward +z.
- Coordinates must stay within 4 of the middle (8 with `big`, 40 with `huge`).
- Colors are `'#rrggbb'`. Angles are degrees.
- `loop` is the seconds before everything repeats (4 to 60). Every move happens a whole number of times a loop.

The smallest description that passes the checker: a name, a loop, a palette, a camera and one part.

```json
{
  "name": "Smallest",
  "loop": 12,
  "palette": ["#1b3a2a", "#2c5a38", "#4a8048", "#79a85a"],
  "camera": { "target": [0, 0.2, 0], "distance": 4, "azimuth": 20, "elevation": 25 },
  "parts": [
    { "shape": { "kind": "cylinder", "at": [0, -0.2, 0], "height": 0.2, "r": 1.2 }, "paint": "#4a8048" }
  ]
}
```

## Checking, cutting and showing one

`checkScene` takes anything (parsed JSON, an object from a prompt) and returns a list of mistakes, each written as
`where: what`. An empty list means the description is sound. `compileScene` throws on an unsound description and
otherwise gives a `CompiledScene`: the bones, a poser, the lights, the pixel look, and `spec(spacing)` for the cutter.

```ts
import { checkScene, compileScene, buildVoxels, type SceneDoc } from '@blobscape/engine'

declare const text: string                     // a description as JSON

const doc: unknown = JSON.parse(text)
const problems = checkScene(doc)               // ['parts[3].shape.r: must be a number', ...]
if (problems.length) throw new Error(problems.join('\n'))

const scene = compileScene(doc as SceneDoc)
const built = buildVoxels(scene.spec(0.03))    // the grid's spacing: 0.042 coarse, 0.03, 0.022, 0.017 fine
const caughtNothing = scene.empty(built)       // parts that came out with no blobs: the checker cannot see these
console.log(built.partOf.length, 'blobs;', caughtNothing.length, 'empty parts')
```

`SCENE_DETAIL` lists the spacings blobscape.dev cuts at (0.042, 0.03, 0.022, 0.017). A coarse cut of a full scene
takes well under a second; the finest takes a few.

To show it, put the cut on a `Stage` and pose it every frame:

```ts
import { Stage, compileScene, buildVoxels, type SceneDoc } from '@blobscape/engine'

declare const doc: SceneDoc
declare const canvas: HTMLCanvasElement

const scene = compileScene(doc)
const stage = await Stage.start(canvas, { lights: true })
stage.setActor(buildVoxels(scene.spec(0.03)))
stage.setPoser((sk, t) => { scene.pose(sk, t); stage.setLights(scene.lights(t)) })
stage.orbit = scene.orbit
stage.setPixels(scene.look, 4)                 // the scene's palette and look, four screen pixels to one
```

The package README shows the rest of the stage: water, fire and weather actors, time of day and other looks.

The same description can also be drawn by the pixel renderer, `@blobscape/engine/pixel` (new, likely to change):
`cutPixelScene` cuts it into hard surfels and a `PixelStage` lights and paints it a pixel at a time, which is where
`ramp`, `glass` and `keeps` show best. The README's "The pixel renderer" has a working example. There
`playableScene(doc)` makes a description ready to cut and play (in a time of day if asked), and `ScenePlay` plays it
with its water, fires, weather, snow lying, moon and stars and sky effects, the same way blobscape.dev's Diorama does.

## The fields of a description

| Field | Required | What it is, and its limits |
| --- | --- | --- |
| `name` | yes | A short name (at most 60 characters). |
| `loop` | yes | Seconds before everything repeats: 4 to 60. |
| `palette` | yes | 2 to 32 colors. Pixel art snaps every pixel to these. |
| `camera` | yes | `target` [x, y, z], `distance` 0.5 to 20 (120 with `huge`), `azimuth` degrees round from +z, `elevation` -10 to 89. `swing` (0 to 60) rocks the view that many degrees once a loop. |
| `parts` | yes | 1 to 240 parts (1,440 with `huge`). |
| `bones` | | Things that move or that are props: at most 64 (128 with `big`, 230 with `huge`). |
| `moves` | | At most 200, and at most 6 on one bone. |
| `lights` | | At most 4 live point lights. |
| `materials` | | Paints by name, for parts to share. |
| `light` | | The baked sun: `from` (a way toward it), `ambient`, `shadow`, `ramp`, `crevice`, `wear`, `bounce`, each 0 to 1. |
| `sky`, `skyReach` | | Top and bottom colors behind the scene; `skyReach` (0.05 to 1) is how far down the blend runs. Left out, the background is clear. |
| `look` | | Pixel look: `dither` 0 to 1, `glow` 0 to 4, `outline`, `edges`, `steps`, `selout` (true or false), `bands` 0 to 2, `heat` 0 to 3, `cycle` (at most 4 color cycles, each a whole number of steps a loop). |
| `disc`, `trueShell` | | Disc width as a share of the grid (0.4 to 1, 0.55 left out), and cutting the skin one cell deep in true distance. Use `disc: 0.75, trueShell: true` where a far side shows through a near one. |
| `grid` | | The grid as a share of the detail's own, 0.5 to 1.5. Finer for a small subject in open space, coarser for a room of big surfaces. |
| `big`, `huge` | | More room (see the limits below). Both make cutting much slower. |
| `focus` | | `{ at, r }`: full detail within `r` of `at`, coarser outside it. |
| `cover` | | `{ kind: 'snow' | 'moss' | 'dust', color, amount }` laid over everything once it is cut. |
| `air` | | `haze`, `mist`, `shafts`, `windows`, `specks`. |
| `water`, `lava`, `potion` | | At most one of the three: a simulated pool. |
| `fires` | | At most 10 simulated fires. |
| `heavens` | | The shared moon, sun, stars and cloud cover. |
| `setting`, `outdoors` | | Where the scene is: `open` (left out), `enclosed`, `underwater` or `space`. |
| `lamps` | | `'always'` keeps every `lit: 'dark'` thing lit at any hour (a cave, a dungeon). |
| `tags` | | Tags for the land, from `TAGS`. |

Room by size, as the checker counts it:

| | plain | `big` | `huge` |
| --- | --- | --- | --- |
| reach from the middle | 4 | 8 | 40 |
| bones | 64 | 128 | 230 |
| one part across, about | 3 | 6 | 32 |
| parts | 240 | 240 | 1,440 |
| simple shapes in all | 600 | 600 | 6,000 |
| surface of all parts' boxes | 200 | 800 | 24,000 |

Shapes and paints nest at most 6 deep. A scene's moon, sun and stars from `heavens` take a bone each and count
against its bones.

## Shapes

A part's `shape` is one object with a `kind`. Every shape is a distance function cut on the grid; anything thinner
than a grid cell is fattened to one cell, so thin things still show.

- Simple: `sphere` (`at`, `r`), `ball` (`r` is [x, y, z] radii), `box` (`half` sizes, optional `round`), `cylinder`
  (upright, standing on `at`, `height`, `r`, `rTop` to taper), `cone` (a round-ended stick `from` to `to`, `r`, `rTo`:
  its ends are balls), `ring` (lying flat, `r` and `tube`), `roof` (ridge along x, `half` [along, eave to ridge],
  `height`).
- Combined: `join` (1 to 40 `shapes`; `blend` 'smooth', 'chamfer' or 'stairs' with `by`), `cut` (`shape` with `hole`
  taken out), `rough` (`shape` made lumpy by `by`, 0 to 0.3, at `scale`).
- Turned and swept: `lathe` (2 to 24 [radius, height] pairs from the bottom up), `sweep` (a tube through 2 to 16
  points, `r` to `rTo`), `text` (blocky 3-by-5 letters, at most 24 characters: letters, digits, space and
  `. , ! ? - :`), `blocks` (a model typed as rows of letters, painted with a `key` paint; at most 24 layers, rows and
  letters).
- Grown from a `seed` (the same seed, the same result): `grow` ('tree', 'coral', 'crystal'), `tree` (space
  colonization into a `crown`), `cactus`, `rosette`, `brackets`, `brain`, `shell`, `horn`, `antler`, `ribs`.
- Built from a `seed`: `wall` (bricks in courses, `ruin`, `missing`, `fallen`), `steps`, `fence` (posts and rails along
  a `path`), `arcade` (bays with round, pointed or flat arches).
- Formations: `crystal`, `crystals`, `geode`, `columns`, `drips`, `flowstone`, `icicles` (only under the edges of the
  shape `on`, which needs its own part).
- Worn land: `land` (a height field worn by up to 30,000 water `drops`, in rock `beds`), `butte`, `hoodoo`, `arch`,
  `mud`, `pebbles`.
- Weather that lies: `drift` (snow lying over the parts before it; it must be a part's own shape and cannot be the
  first part) and `frost`.

```ts
import type { ShapeDoc } from '@blobscape/engine'

const shapes: ShapeDoc[] = [
  { kind: 'box', at: [0, 0.25, 0], half: [0.3, 0.25, 0.2], round: 0.02 },
  { kind: 'cut', shape: { kind: 'sphere', at: [0, 0.3, 0], r: 0.3 }, hole: { kind: 'sphere', at: [0, 0.3, 0], r: 0.26 } },
  { kind: 'lathe', at: [0, 0, 0], profile: [[0.1, 0], [0.16, 0.12], [0.06, 0.3], [0.08, 0.36]] },
  { kind: 'join', shapes: [{ kind: 'cylinder', at: [0, 0, 0], height: 0.5, r: 0.08 }, { kind: 'box', at: [0, 0, 0], half: [0.2, 0.04, 0.2] }], blend: 'smooth', by: 0.05 },
  { kind: 'sweep', path: [[-0.5, 0.4, 0], [0, 0.3, 0], [0.5, 0.4, 0]], r: 0.01 },
  { kind: 'wall', from: [-1, 0, -0.5], to: [1, 0, -0.5], height: 0.6, thick: 0.12, ruin: 0.4, seed: 2 },
  { kind: 'tree', at: [0, 0, 0], height: 0.6, crown: [0.4, 0.35, 0.4], r: 0.05, leaves: 0.04, seed: 7 },
  { kind: 'text', at: [0, 0.6, 0.3], text: 'INN', size: 0.25, depth: 0.03 },
]
```

Limits a box or a roof always has: it is square to the axes, and a bone has no resting turn. Build slanted things from
cones, or from walls and fences, which run any way along the ground.

## Paints

A part's `paint` is a color or a pattern. Patterns nest.

- `bands` (stripes across an axis), `bricks` (courses with a `line` between), `boards` (floorboards seen from above),
  `hex` (honeycomb, scales, paving), `speckle`, `patches` (soft patches; they can line up into a pattern over a big
  surface), `clumps` (one `base` color with ragged clumps of others, never repeating), `waves` (open water from above).
- `faces` (one paint on tops, one on sides, one underneath; `up` is how level a top must be), `split` (one paint
  below a height or plane, another above), `near` (one paint within `within` of a shape, another further off: a
  path across grass, a pale shore).
- `pieces`: for shapes made of pieces (`wall`, `steps`, `fence`, `arcade`, `crystals`, `geode`, `columns`, `drips`,
  `icicles`, `shell`, `land`, `butte`, `hoodoo`, `arch`, `mud`, `pebbles`, `frost`): each piece takes one of `colors`
  and the joints take `line`. `ordered` takes the colors in turn.
- `key`: for a `blocks` shape only, a color for every letter its rows use.
- `weathered` (years of weather over another `paint`: `stain` in streaks under ledges, blotches, and solid below
  `damp`) and `decal` (a small picture over another `paint`, a letter a pixel: `rows` from the top down, `colors` for
  up to 15 letters, any other letter clear; thrown along the axis `on` onto faces turned toward it, or away with
  `side: -1`; `at` its middle, `size` its height, `depth` its reach either side). A sign, a poster, a door number.
  Give each letter a pixel or more on screen: `size` over its rows about 0.013 at a scene's own view.

Every pattern lists 1 to 8 colors (`bands`, `speckle` and `patches` need at least 2; `waves` exactly 3). Sizes are in
scene units; a line or a stripe is never drawn thinner than a grid cell.

```ts
import type { PaintDoc } from '@blobscape/engine'

const paints: PaintDoc[] = [
  '#6e4a2e',
  { kind: 'bricks', size: [0.16, 0.08], colors: ['#8f2d1c', '#b9485a'], line: '#c2c0cc' },
  { kind: 'faces', top: { kind: 'clumps', size: 0.3, base: '#2c5a38', colors: ['#4a8048'] }, side: '#4a3020' },
  { kind: 'split', axis: 'y', at: 0.1, below: '#4a3020', above: { kind: 'speckle', size: 0.04, colors: ['#4a8048', '#2c5a38'] } },
  { kind: 'near', shape: { kind: 'sweep', path: [[-1, 0, 0], [1, 0, 0.3]], r: 0.1 }, within: 0, at: 0, near: '#6e4a2e', far: '#2c5a38' },
  { kind: 'decal', on: 'z', at: [0, 0.8, 0.2], size: 0.1, colors: { w: '#f4ecd0' }, rows: ['w.w.www', 'www..w.', 'w.w.www'], paint: '#8f2d1c' },
]
```

A part may also take `ink` (small drawn marks: `hatch`, `stipple`, `cracks`, `grain`, `tufts`, `scales`, with an
`amount` 0 to 1), `grime` (a color in its corners and cracks), `strokes` (0 to 1, brush strokes along the form) and
`bare` (the scene's `cover` leaves it alone).

## Materials and ramps

List what things are made of once, in `materials`, and give a part `material` in place of a paint. A material holds a
`paint`, and optionally a `ramp` and `glass`. What a part says for itself comes first. A part needs a `paint` or a
`material`.

`ramp: [shade, light]` gives the two colors the paint leans to in shade and in full light, as a painter picks a darker
color of another hue for shade. Renderers that light the scene themselves use it; baked light ignores it.

```ts
import type { MaterialDoc, PartDoc } from '@blobscape/engine'

const materials: Record<string, MaterialDoc> = {
  oak: { paint: { kind: 'bands', axis: 'y', size: 0.04, colors: ['#6e4a2e', '#4a3020'] }, ramp: ['#1f2d55', '#ffd166'] },
  bottleGlass: { paint: '#4c9c5c', glass: { see: 0.55, mirror: 0.5 } },
}
const crate: PartDoc = { shape: { kind: 'box', at: [-0.4, 0.15, 0.4], half: [0.15, 0.15, 0.15] }, material: 'oak', ink: { kind: 'grain', amount: 0.4 } }
```

## Bones and moves

A part with no `bone` stands still. A bone is a point things turn and grow about (`at`), may ride a `parent` named
earlier in the list, and may not be called `land`. Bone names must be unique.

Moves each name a bone and a whole number of `times` a loop (not 0; -60 to 60; negative turns the other way):

| Move | Fields | What it does |
| --- | --- | --- |
| `spin` | `axis`, `times`, `wind` | Turns right round. With `wind`, turns faster as the wind rises (`wind` less `times` must be a whole number of 3s). |
| `sway` | `axis`, `degrees`, `times`, `wind` | Rocks to and fro. With `wind` (0 to 45 degrees), leans downwind in a gale. |
| `bob` | `by` | Slides to and fro. |
| `drift` | `by`, `grow` | Is born, travels, fades, over and over: smoke, bubbles. |
| `pulse` | `size` [from, to] | Swells and shrinks. |
| `sprout` | `rise`, `fall` | Grows from nothing, stands, shrinks away. |
| `pass` | `by`, `phase` | Goes by at an even speed (a road under a runner on the spot). |
| `dissolve` | `by`, `rise`, `fall` | Gathers out of motes, stands, breaks up again. |

`axis` is `'x'`, `'y'`, `'z'` or an [x, y, z] way. `phase` (-1 to 1) starts a move that share of a cycle later.
`during: [from, to]` (shares of the loop) fits the move's `times` into that stretch and holds the bone still for the
rest: a thing that appears, waves once and goes. `drift`, `sprout`, `pass` and `dissolve` need `times` over 0.

```ts
import type { BoneDoc, MoveDoc } from '@blobscape/engine'

const bones: BoneDoc[] = [
  { name: 'mill', at: [0, 0, 0], prop: 'Windmill', tags: ['building', 'farm'] },
  { name: 'sails', at: [0, 1.2, 0.3], parent: 'mill' },
  { name: 'crystal', at: [0.8, 0.15, 0.3] },
]
const moves: MoveDoc[] = [
  { kind: 'spin', bone: 'sails', axis: 'z', times: -1, wind: -7 },
  { kind: 'sprout', bone: 'crystal', times: 1, during: [0.2, 0.6] },
]
```

## Lights, `lit`, glow and `keeps`

`lights` are at most four live point lights: `at`, `color`, `strength` (0 to 8; 1 is a torch), `range`. They may
`flicker` (`by` a share, a whole number of `times`), go round a `circle`, ride a `bone`, shine only `during` part of
the loop, or follow a fire (`fire: 0` names the first of `fires`). A light that stays put can cast baked
`shadows: true`; `clear` is the open room round it that never shades it (0.15 left out; smaller inside a lantern's
box). A light a bone carries cannot have `shadows`. A light with `cone: { toward, angle, soft?, air? }` shines one way only (a
street lamp, a headlight): `toward` is the way its middle points, `angle` the degrees from its middle to its edge (5 to
85), `soft` the outer share the light fades over (0.35 left out), `air` how much the air in the cone shows of it (1
left out, 0 for none). The pixel renderer draws the cone, on surfaces and in the air; the blob renderer lights all
round.

Say when everything that gives light is lit, with `lit`:

- `'dark'`: lamps, lanterns, candles, lit windows, campfires and their embers.
- `'night'`: the moon, stars, moonlight, fireflies (never by day, whatever the setting).
- `'day'`: a sun.
- `'always'`: magic, lava, crystals, a glowing creature.

The checker does not insist on `lit` for lights, but a page that sets a time of day goes by it: a light with no `lit`
shines at noon. Give every light one. `litFor(doc, dark)` returns the description as it stands by day
(`dark` false) or in the dark, to compile like any other.

A part that `glow`s gives off light and takes none. If it belongs to a lamp it says `lit`, and `unlit` says what is
there the rest of the time: a color (an unlit window: pale glass such as `'#a9c3d4'`, not a black hole) or `'gone'`
(a flame, a star). A part that does not glow may still take `lit`, but then only with `unlit: 'gone'` (smoke over a
fire). A glowing part that is not a light at all, but only keeps its own color (a flower, a bird, an eye, foam, a
cloud), takes `keeps: true`, so a renderer that lights every pixel itself does not give it a halo.

```ts
import type { LightDoc, PartDoc } from '@blobscape/engine'

const pane: PartDoc = { shape: { kind: 'box', at: [0.3, 0.5, 0.2], half: [0.08, 0.1, 0.01] }, paint: '#ffd166', glow: true, lit: 'dark', unlit: '#a9c3d4', laid: true }
const flower: PartDoc = { shape: { kind: 'sphere', at: [0.4, 0.05, 1], r: 0.03 }, paint: '#b9485a', glow: true, keeps: true, noShadow: true }
const lamp: LightDoc = { at: [0.3, 0.5, 0.3], color: '#ffd166', strength: 1.5, range: 1, lit: 'dark', shadows: true, clear: 0.05 }
```

`laid: true` cuts a part's face whole over what it lies on (a pane on its frame), so an unlit window leaves no hole.
A glowing part laid flush on another without it can lose the shared face and vanish: mark it `laid` or stand it
0.01 or more proud.
Where it is never day (a cave, a room), still write `lit: 'dark'` and set the scene's `lamps: 'always'`.

## Glass

`glass: { see, mirror }` (each 0 to 1) on a part, or in its material, makes it glass: the pixel renderer draws it
see-through and the baked cut paints a picture of glass on it. Anything inside glass must be in a hollow shell (`cut`
a smaller copy out of it), since nothing inside a solid part is ever cut. `top: true` keeps it to upturned faces.

```ts
import type { PartDoc } from '@blobscape/engine'

const bottle: PartDoc = {
  shape: { kind: 'cut', shape: { kind: 'cylinder', at: [-0.8, 0, 0.5], height: 0.3, r: 0.1 }, hole: { kind: 'cylinder', at: [-0.8, 0.02, 0.5], height: 0.4, r: 0.085 } },
  paint: '#4c9c5c', glass: { see: 0.55, mirror: 0.5 }, bare: true,
}
```

## Water, lava, potions and fire

These are simulated, not drawn by hand: one loop of each is worked out once and shown for any moment. A scene has at
most one pool: `water`, `lava` or `potion`.

- `water`: `{ level, from: [x, z], to: [x, z], color }` floods the box up to `level` wherever the still ground lies
  under it, so dig a basin with a `cut` and keep the box inside its banks. The grid (cells of `cell`, 0.022 left out)
  must be at least 4 cells each way and at most 40,000 cells. `bodies` (at most 12) push water aside as their bone
  moves, `floats` (at most 12) ride the surface on their bone, `swells` (at most 4) roll in from the open sea, `foam`
  (0 to 4) gathers where waves strike. Rain specks with `land` ring it where they come down.
  Water freezes by itself under snow (ice grows in from the banks, shallow water first; snow then lies on it;
  a warm light keeps a hole open), so write nothing for it.
- `lava`: the same box as water, run slow and thick: rock wells up at `vents` (1 to 6), cools to a crust and bubbles.
- `potion`: a round pool `{ at: [x, z], r, level }` that is stirred and bubbles. A prop may carry one.
- `fires` (at most 10): `{ at, r }`, the middle and radius of the bed of fuel; `height` (from `r` to 12 `r`), `sparks`
  (0 to 8), `colors`, `seed`, `lit`, `sheltered` (out of the weather, as in a hearth). Make the logs as parts and lay
  the fire over them; never make a flame out of parts.

```ts
import type { FireDoc, LightDoc, SceneDoc } from '@blobscape/engine'

const water: SceneDoc['water'] = {
  level: -0.05, from: [-0.5, 0.25], to: [0.5, 0.95], color: '#1f2d55',
  floats: [{ bone: 'boat', at: [0, 0, 0.6], size: 0.1 }], swells: [{ from: 200, height: 0.004, times: 2 }], foam: 1,
}
const fire: FireDoc = { at: [0.9, 0.05, -0.6], r: 0.1, height: 0.4, lit: 'dark' }
const firelight: LightDoc = { at: [0.9, 0.3, -0.6], color: '#f59a2a', strength: 3, range: 0.9, lit: 'dark', flicker: { by: 0.25, times: 11 }, fire: 0 }
```

`SceneWater` and `SceneFire` play them on a stage (see the package README).

## Air

- `haze`: `{ color, from, to }`: far things fade toward a color.
- `mist` (at most 4): low banks `{ at, half, color, thick }`. Keep them thin and close in color to what they lie on.
- `shafts` (at most 6): beams `{ from, to, r, color }` that light what they land on; `seen` shows them in the air.
- `windows` (at most 4): openings the sun comes in through, `{ at, half: [w, h], facing: 'x' | 'z', color }`; the
  beams are worked out for the sun of the moment.
- `specks` (at most 8 swarms, 300 specks in all): `dust`, `embers`, `rain`, `snow`, `leaves`, `fireflies`,
  `bubbles` or `smoke` in the box `from` to `to`, 1 to 4 `colors`, an optional `size`. Smoke is solid puffs that
  swell to about twice their `size` as they climb: for steam keep `size` at 0.008 or under and the count high. Rain, snow and leaves can `land` and be blown by `wind`
  ([x, z]); only rain takes `long`, only leaves `shaken`.

```ts
import type { AirDoc } from '@blobscape/engine'

const air: AirDoc = {
  haze: { color: '#1f2d55', from: 1, to: 6 },
  mist: [{ at: [0, 0.05, 0], half: [1, 0.05, 1], color: '#c2c0cc', thick: 0.3 }],
  specks: [
    { kind: 'rain', count: 120, from: [-1.2, 0, -1.2], to: [1.2, 2, 1.2], colors: ['#c2c0cc'], land: true, wind: [0.2, 0] },
    { kind: 'fireflies', count: 12, from: [-1, 0.1, -1], to: [1, 0.8, 1], colors: ['#ffd166'], lit: 'night' },
  ],
}
```

For rain, snow and clouds that change with the weather, use the shared weather (`skyState`, `SceneWeather`, or on
the pixel renderer `ScenePlay`'s `weather`, `clouds` and `wind`) rather than writing swarms into the scene.

## Setting

`setting` says where the scene is, and so how the sky reaches it:

- `open` (left out): under the sky. Time of day, weather, wind and sky effects all reach it.
- `enclosed`: a room or a cave. With no opening it has no time of day, weather or wind. With `outdoors`
  (`{ at: [x, z], half, top }`, the square seen through a window), weather falls only in that square and nothing
  indoors is blown about.
- `underwater`: nothing falls and no wind blows, but the time of day and the weather over the surface dim the light.
- `space`: no sky at all.

`outdoors` on a scene that is not `enclosed` is a mistake. The land tags `indoor` and `space` are read as `enclosed`
and `space` when `setting` is left out.

```ts
import { exposureOf, type SceneDoc, type SceneSetting } from '@blobscape/engine'

const setting: SceneSetting = 'enclosed'               // one of SCENE_SETTINGS
const room: Pick<SceneDoc, 'setting' | 'outdoors' | 'lamps'> = { setting, outdoors: { at: [0, -2], half: 1, top: 2 }, lamps: 'always' }
const reach = exposureOf(room)                         // the 'sheltered' row: weather falls outdoors only, no time of day is lost
```

`exposureOf` gives the row of the one table every page asks (time of day, weather, where rain and snow fall, clouds,
wind, whether fires and water answer the weather, sky effects, and a line saying why something is missing).

## The shared sky

Don't make the moon, sun, stars or clouds as parts: ask for them in `heavens`, and they look the same in every scene,
cloud cover puts them out, and a time of day brings the right ones.

- `moon: { at, r, colors? }` and `sun: { at, r, color? }` (`r` 0.02 to 1).
- `stars: { count, from?, to?, size?, colors? }`: at most 40; give both `from` and `to`, or neither (then they are
  scattered behind the view's target).
- `clouds: { cover: 'partly' | 'cloudy' | 'overcast', colors?, glow? }`.

```ts
import type { HeavensDoc } from '@blobscape/engine'

const heavens: HeavensDoc = { moon: { at: [-1.4, 2.6, -1.8], r: 0.18 }, stars: { count: 20 }, clouds: { cover: 'partly' } }
```

The moon and stars are written out as parts on bones named `~moon`, `~star<n>` and `lit: 'night'`; the sun as `~sun`
with `lit: 'day'`. Draw a sky of your own only for one the recipes don't make: an eclipse, a red sun, three moons.

## Tags

Tags come from one fixed list, `TAGS` (each entry has an `id`, a `sort` and what it `means`). Any other word is a
mistake the checker names.

- Kinds, for search: `tree`, `plant`, `flower`, `rock`, `crystal`, `building`, `wall`, `lamp`, `farm`, `thing`,
  `sign`, `boat`, `animal`, `person`, `magic`.
- Land tags, on the scene's own `tags`: `grassy`, `rocky`, `sandy`, `snowy`, `sea`, `pond`, `night`, `space`,
  `indoor`.
- Qualities the shared recipes act on: `leafy` (falling leaves come from under its crown), `evergreen` (they pass it
  by), `floats` (it sits on water).

Only a bone marked as a prop takes `tags`.

## Rules that make a scene look right

The checker keeps a description sound. These keep it good.

1. **Size.** About 1 is a small house and a whole scene about 4 across. One subject should fill it; open ground or
   water only spends blobs.
2. **Paint in palette colors, with steps.** Baked light darkens a color and the picture snaps it to the nearest
   palette color. Give each main hue three or four steps (several greens, not one) and neutral grays for stone, or
   shade snaps to the wrong hue (green going brown).
3. **Glow is for light sources.** Flames, lamps, lit windows, stars. A small bright thing that only keeps its color
   takes `glow` and `keeps`. A pale glowing color goes white: glow a crystal or a lamp in a saturated middle color.
4. **Every move loops.** `times` is whole, so the scene repeats exactly. Give similar things (trees, fireflies)
   different `times` and `phase` so they don't move in step. A sway that should start at one end of its swing takes
   `phase: 0.75` and is modeled at the middle.
5. **Swarms before hand-made particles.** Rain, snow, embers, dust and fireflies are one `air.specks` line each. For a
   few particles on a path of their own, use small parts on bones with `drift` moves, `phase` spread from 0 to 1.
6. **Put a bone at the hinge.** A bone turns about its `at`: the hub of a wheel, the foot of a tree. A child bone rides
   its parent; a chain of small sways along a neck adds up to a wide sweep at the head.
7. **Join only what is close together.** A `join` is searched as one box, so joining far-apart shapes (every star)
   is slow. Make them separate parts.
8. **A cone has round ends.** It reaches `r` past both ends. For a flat-bottomed cone (a pine tier, a spire) use a
   `cylinder` with a small `rTop`.
9. **Detail comes from parts and paint.** Sixty to ninety parts make a full scene; a showpiece can take about 150.
   Give big surfaces a textured paint and scatter small things (stones, flowers, mushrooms).
10. **Read in gray, never snap, never pass through.** A scene should still read in grayscale (its darkest and lightest
    well apart, little colorless mid-gray). Nothing seen should jump from one place to another, at the loop's seam or
    anywhere: a `drift` shrinks away before it starts again; a hand-made particle that wraps while full size jumps. A
    part that turns needs room for its whole sweep: sails must clear their tower. Mark a part `touches: true` only
    when it is meant to meet another as it moves (foam round a buoy).
11. **Give things people will poke a bone of their own.** A tap leans a part on its own bone and lets it wobble back.
12. **Build from components, and mark each as a prop.** Put every distinct thing (a mill, a tree, a lamp post) on a
    bone of its own at the point it stands on, marked `prop: 'Its name'` with `tags`, even if it never moves. Leave
    the ground, water, sky and air unmarked on no bone. A marked bone must not ride on another marked one. Stand each
    light inside the prop it belongs to. See "Props" below.
13. **Say when every light is lit,** and which glowing parts only keep their color (`keeps`). See above.
14. **Take the moon, sun, stars and clouds from `heavens`.**
15. **Tag every prop and the land.**
16. **A room is a dollhouse.** Stand it on a floor slab with no ceiling (the slab `noUnderside: true`), each wall on
    a bone of its own at the wall's middle marked `cutaway: true`, so the wall toward the eye is taken away. Walls need
    `disc: 0.75, trueShell: true`. Rooms are big surfaces: a coarser `grid` (up to 1.5). Say `setting: 'enclosed'`,
    with `outdoors` for a window's square of sky, and `sheltered: true` on a hearth's fire.
17. **Line a big dark body.** A part is one layer of blobs and a little of what is behind shows through. Put the same
    shape, a little smaller, inside it on a still bone of its own, in a dark color, with `noShadow`.
18. **Small parts cast no shadow.** Mark fronds, petals, legs and the like `noShadow`: every caster is checked for
    every lit cell, so many small ones slow the cut for shadows nobody sees.
19. **Mist and beams are light touches.** Keep mist thin and near the color of what it lies on; aim a shaft at a
    floor.
20. **Say where the scene is** with `setting` when it is not under the open sky.

## Props, and scenes made from them

A prop is a thing that can be set down in any scene. There are two ways to get one.

**Marked in a scene.** A bone with `prop: 'Name'` (at most 40 characters, each name once) marks a prop: the parts on
that bone and on the bones riding it, the moves on those bones, and the lights and fires inside its box. Everything
else is the land. `markedPicks(doc)` lists the marks, `splitScene(doc, picks)` lifts them out as `PropDoc`s, and
`outsideProps(doc)` lists what stands outside every prop (a part on an unmarked bone, a light in no prop's box), each
as `where: what`. For a scene built from components, that list should be empty.

**Written on its own.** A `PropDoc` is `{ name, doc, foot, tags? }`: a small description holding one thing, and the
point it stands on. Write it standing on the origin with `foot: [0, 0, 0]`. A land is a `PropDoc` too, holding the
ground, water, sky, air, light, look, palette and camera.

A `SceneProject` sets props down on a land: each `Placed` has `prop` (a `PropDoc`, or an id your `find` function
knows), `at` (where its foot goes), `turn` (degrees about the upright), `size`, and optionally `phase` (its moves start
that share of the loop later, so two of one tree don't sway as one), `still` and `lit`. `composeScene(project, find)`
turns it into one ordinary description, its bones renamed `<prop><n>/<bone>`, which you check and compile like any
other. `checkProject(project, known)` checks a project's own fields.

```ts
import { checkScene, compileScene, composeScene, markedPicks, outsideProps, splitScene, type PropDoc, type SceneDoc, type SceneProject } from '@blobscape/engine'

declare const doc: SceneDoc                    // a scene whose things are on bones marked `prop`

console.log(outsideProps(doc))                 // [] when everything stands in a prop
const { land, props } = splitScene(doc, markedPicks(doc))
const lantern = props.find((p) => p.name === 'Lantern post')!

const library = new Map<string, PropDoc>([['lantern', lantern]])
const project: SceneProject = {
  kind: 'blobscape-project', version: 1, name: 'Two lanterns', loop: 12, land,
  props: [
    { prop: 'lantern', at: [-0.6, 0, 0.4], turn: 0, size: 1 },
    { prop: lantern, at: [0.6, 0, 0.2], turn: 90, size: 0.8, phase: 0.5 },
  ],
}
const both = composeScene(project, (id) => library.get(id))
console.log(checkScene(both))                  // a composed scene is an ordinary description
const scene = compileScene(both)
```

Props are named, not copied: fix a prop in your library and every project that sets it down has the fix. A prop
keeps its lamps' `lit`, so a lantern taken from a cave still waits for the dark in a meadow unless its placement says
`lit: 'always'`. A prop's moves are fitted to the project's loop.

## A full example

A lantern by a birch at night, built from three props on a turf land: materials, a swaying crown, a lamp that is lit
in the dark with baked shadows, flowers that only keep their color, fireflies, and the shared moon and stars. It
passes `checkScene` with nothing outside a prop.

```json
{
  "name": "Lantern by a birch",
  "loop": 12,
  "light": { "from": [-0.4, 0.8, 0.45], "ambient": 0.5, "shadow": 0.7 },
  "palette": [
    "#0a0f1e", "#141c36", "#1f2d55", "#2f477d",
    "#10241c", "#1b3a2a", "#2c5a38", "#4a8048", "#79a85a",
    "#2a1c16", "#4a3020", "#6e4a2e", "#9a6d43",
    "#3a3a48", "#5d5c6c", "#8a8898", "#c2c0cc", "#f4f1e4",
    "#d9541e", "#f59a2a", "#ffd166", "#fff3b0", "#b9485a"
  ],
  "sky": ["#0a0f1e", "#1f2d55"],
  "look": { "dither": 0.5, "glow": 1.5, "outline": true, "edges": true },
  "camera": { "target": [0, 0.5, 0], "distance": 4.2, "azimuth": 18, "elevation": 16, "swing": 6 },
  "tags": ["grassy", "night"],
  "materials": {
    "turf": { "paint": { "kind": "faces", "top": { "kind": "clumps", "size": 0.3, "base": "#2c5a38", "colors": ["#4a8048", "#1b3a2a"], "seed": 3 }, "side": { "kind": "bands", "axis": "y", "size": 0.06, "colors": ["#4a3020", "#2a1c16"] } } },
    "iron": { "paint": "#3a3a48", "ramp": ["#141c36", "#8a8898"] },
    "bark": { "paint": { "kind": "bands", "axis": "y", "size": 0.05, "colors": ["#f4f1e4", "#c2c0cc", "#3a3a48"] } }
  },
  "bones": [
    { "name": "lantern", "at": [0.5, 0, 0.3], "prop": "Lantern post", "tags": ["lamp"] },
    { "name": "birch", "at": [-0.5, 0, -0.2], "prop": "Birch", "tags": ["tree", "leafy"] },
    { "name": "crown", "at": [-0.5, 0.9, -0.2], "parent": "birch" },
    { "name": "flowers", "at": [0.1, 0, 0.7], "prop": "Flowers", "tags": ["flower", "plant"] }
  ],
  "parts": [
    { "shape": { "kind": "rough", "shape": { "kind": "cylinder", "at": [0, -0.3, 0], "height": 0.3, "r": 1.4 }, "by": 0.03, "scale": 0.6 }, "material": "turf" },
    { "shape": { "kind": "cylinder", "at": [0.5, 0, 0.3], "height": 0.7, "r": 0.03 }, "material": "iron", "bone": "lantern" },
    { "shape": { "kind": "cut", "shape": { "kind": "box", "at": [0.5, 0.78, 0.3], "half": [0.08, 0.09, 0.08] }, "hole": { "kind": "box", "at": [0.5, 0.78, 0.3], "half": [0.065, 0.075, 0.1] } }, "material": "iron", "bone": "lantern" },
    { "shape": { "kind": "box", "at": [0.5, 0.78, 0.3], "half": [0.06, 0.07, 0.06] }, "paint": "#ffd166", "bone": "lantern", "glow": true, "lit": "dark", "unlit": "#c2c0cc", "noShadow": true },
    { "shape": { "kind": "roof", "at": [0.5, 0.87, 0.3], "half": [0.1, 0.1], "height": 0.07 }, "material": "iron", "bone": "lantern" },
    { "shape": { "kind": "cylinder", "at": [-0.5, 0, -0.2], "height": 1.0, "r": 0.06, "rTop": 0.03 }, "material": "bark", "bone": "birch" },
    { "shape": { "kind": "rough", "shape": { "kind": "ball", "at": [-0.5, 1.15, -0.2], "r": [0.4, 0.35, 0.4] }, "by": 0.05, "scale": 0.15 }, "paint": { "kind": "patches", "size": 0.12, "colors": ["#2c5a38", "#4a8048", "#79a85a"] }, "bone": "crown" },
    { "shape": { "kind": "sphere", "at": [0.05, 0.05, 0.7], "r": 0.035 }, "paint": "#b9485a", "bone": "flowers", "glow": true, "keeps": true, "noShadow": true },
    { "shape": { "kind": "sphere", "at": [0.15, 0.05, 0.75], "r": 0.035 }, "paint": "#f4f1e4", "bone": "flowers", "glow": true, "keeps": true, "noShadow": true }
  ],
  "moves": [
    { "kind": "sway", "bone": "crown", "axis": "z", "degrees": 2, "times": 2, "wind": 4 },
    { "kind": "sway", "bone": "flowers", "axis": "x", "degrees": 4, "times": 3, "phase": 0.3, "wind": 10 }
  ],
  "lights": [
    { "at": [0.5, 0.78, 0.3], "color": "#f59a2a", "strength": 2, "range": 1.2, "lit": "dark", "flicker": { "by": 0.1, "times": 7 }, "shadows": true, "clear": 0.1 }
  ],
  "air": {
    "haze": { "color": "#141c36", "from": 1, "to": 6 },
    "specks": [{ "kind": "fireflies", "count": 12, "from": [-1, 0.1, -1], "to": [1, 0.8, 1], "colors": ["#ffd166"], "lit": "night" }]
  },
  "heavens": {
    "moon": { "at": [-1.4, 2.6, -1.8], "r": 0.18 },
    "stars": { "count": 12 }
  }
}
```

## Workflow for an agent

1. **Plan in words first.** One subject that fills the scene, where the light comes from, what moves, and the
   palette: a dark ramp for the setting, three or four steps for each main hue, two or three warm steps kept for light
   sources. List the things in it; each will be a prop.
2. **Block the big shapes,** ground and subject, and check. Add small parts only once those are sound.
3. **Run `checkScene`.** Fix every line. Each is `where: what`, and `where` is a path into the object
   (`parts[12].shape.r`, `moves[3].times`, `air.specks[0].land`), so go straight to it. At most 40 are listed; fix
   those and run again.
4. **Compile and cut once** (`compileScene`, then `buildVoxels(scene.spec(0.042))`), and read `scene.empty(built)`:
   a part that caught no blobs was swallowed by a `cut` or buried inside another part on the same bone.
5. **Check the components.** `outsideProps(doc)` should be empty: every part on a bone is in a prop, every light in a
   prop's box.
6. **Run the review checks** on that cut, the same ones the site's scenes pass (see "Review checks" below).
7. **Look at it.** A scene that passes every check can still be a dull picture: is the subject big enough, is there
   a clear lightest and darkest place, did shade snap to the wrong hue, does what should move, move?
8. **Change one thing at a time,** and run the checks again. When stuck on the look, write two or three different
   takes on the weak part and keep the best.
9. **Give it a detail pass,** once it reads and not before. Look at it close and ask of each quarter of the picture
   whether it would hold up alone. No big surface stays one flat color: the pixel renderer works paint out a pixel at
   a time, so a pattern (`bricks`, `boards`, `speckle`, `clumps`, `weathered` over any of them) costs nothing and
   stays sharp; size it at three to eight pixels a piece. Scatter small things in loose bunches, each a little
   different in size, turn and color, and give them small motion (`rustle`, a `sway` with `wind`, `smoke` specks).
   More parts hardly change what a scene costs to draw: that goes with its surface area over the spacing squared
   (about 420,000 surfels is what a phone has held, 2,000,000 a laptop). To spend less, cut big plain surfaces
   coarser with `grid` or `focus`; never take detail out.

### Review checks

A sound description can still read as one tone, snap at its loop's seam, or swing a part through another. These
checks find that from a cut, without looking:

```ts
import { buildVoxels, compileScene, loopSnaps, partClashes, valuesOf, MAX_MUD, MIN_VALUE_RANGE, type SceneDoc } from '@blobscape/engine'

declare const doc: SceneDoc
const spacing = 0.042
const scene = compileScene(doc)
const built = buildVoxels(scene.spec(spacing))
const pose = (sk: Parameters<typeof scene.pose>[0], t: number) => scene.pose(sk, t)

const v = valuesOf(built.blobs)                                        // reads in gray
const flat = v.light - v.dark < MIN_VALUE_RANGE, muddy = v.mud > MAX_MUD
const snaps = loopSnaps(built.skeleton, pose, scene.loop)               // bones that jump while seen
const clashes = partClashes(built, pose, scene.loop, spacing)           // parts through parts
  .filter((c) => !scene.touching.includes(c.part) && !scene.touching.includes(c.into)) // `touches` parts meet by design
```

Common mistakes, with the checker's own words:

| Mistake | Message |
| --- | --- |
| A color that is not `#rrggbb` | `parts[0].paint: must be a color like '#a37a52'` |
| A point too far out | `parts[0].shape.at[0]: must be from -4 to 4` |
| A move that does not loop | `moves[0].times: must be a whole number of times per loop (not 0), so the scene loops` |
| A bone not declared, or declared after its child | `parts[3].bone: 'x' is not one of the bones`, `bones[2].parent: 'arm' is not a bone named earlier in the list` |
| A part with neither paint nor material | `parts[0].paint: is missing: give the part a paint or a material` |
| A material that is not listed | `parts[0].material: 'oak' is not one of the scene's materials` |
| `lit` on a part that does not glow | `parts[0].lit: a part that does not glow needs unlit: 'gone' (it is there only while lit)` |
| `unlit` without `lit` | `parts[0].unlit: is for a part that says when it is lit (lit)` |
| `pieces` on a plain shape | `parts[0].paint: pieces paints a shape made of pieces only (wall, steps, fence, ...)` |
| A prop inside a prop | `bones[1].prop: rides on 'a', which is a prop already: mark one or the other` |
| Tags on an unmarked bone | `bones[0].tags: only a bone marked as a prop takes tags` |
| A word that is not a tag | `tags[0]: 'grass' is not a tag (they are: tree, plant, ...)` |
| Five lights | `lights: must be a list of at most 4` |
| A light's `fire` with no such fire | `lights[0].fire: must be the number of one of the scene's fires (0 is the first)` |
| Water and lava together | `lava: a scene has water or lava, not both` |
| A float or body on a missing bone | `water.floats[0].bone: 'boat' is not a bone of this scene` |
| A part too big | `parts[0].shape: is too big: keep a part within about 3 units across` |
| Too much surface in all | `parts: have too much surface between them to build quickly: make the scene smaller or use fewer big parts` |
| `outdoors` outside a room | `outdoors: is the opening of an 'enclosed' scene: this one's setting is underwater` |
| Too many stars, or a cover that does not exist | `heavens.stars.count: must be from 1 to 40`, `heavens.clouds.cover: 'stormy' is not a cloud cover (partly, cloudy, overcast)` |

`compileScene` on an unsound description throws with the first five: `Scene "Name" has 2 mistakes: ...`.

## What the description can't say yet

- Turned boxes and roofs, and bones with a resting turn.
- Skin that bends between bones: bones here turn, slide and grow, and parts are stiff. A figure of stiff parts can
  still walk or run on the spot (a thigh and a shin each on its own bone with a `sway`).
- Paint that follows a round wall exactly: `bricks` run along x or z.
