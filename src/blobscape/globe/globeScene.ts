/**
 * The scenes under the glass as the pixel renderer's Snow Globe has them (SnowGlobeNext.tsx): each is a Diorama scene
 * made of props (a land and library props, `SceneProject`), set down in a dome of its own. Pure; the cut worker and the
 * page make the same descriptions from a scene's id.
 *
 *  - The dome is fitted round the props alone (not the land, which is cut to it): a sphere whose middle stands `DROP`
 *    of its radius over the floor where the glass meets the base, the smallest that holds every prop with `ROOM` to spare.
 *  - The land is the scene's own, cut to the circle where the glass meets the base and to nothing under it, over a disc
 *    of snow that fills the whole floor of the dome, so no bare base shows round a square land.
 *  - The vessel is a description of its own (cut apart and joined to the scene, `joinPixelScenes`): a turned wooden
 *    plinth (a `lathe`) under a brass collar the glass stands in, and the dome as a hollow shell marked glass.
 * The scene's moon and stars, and whatever hung in its air (falling snow, smoke, fireflies), are left out: they would
 * stand outside the glass, and the globe has snow of its own.
 */
import { composeScene } from '../../splat-engine/compose.ts'
import type { PropDoc, SceneProject } from '../../splat-engine/project.ts'
import { compileScene, type PartDoc, type SceneDoc, type ShapeDoc } from '../../splat-engine/sceneDoc.ts'
import { buildVoxels } from '../../splat-engine/voxel.ts'
import { withMaterials } from '../../splat-engine/materials.ts'
import { madeProp } from '../props/index.ts'
import { ORNAMENT_PROJECT, PRESENTS_PROJECT, SANTA_PROJECT, SLEIGH_PROJECT, SNOWMAN_PROJECT, TREE_PROJECT } from '../props/christmas.ts'
import { CABIN_PROJECT } from '../props/cabin.ts'
import { GROVE_PROJECT } from '../props/grove.ts'
import type { Globe } from './snow.ts'

type Vec3 = [number, number, number]

/** A scene that fits under the glass: its project, and how far its props are drawn in toward the middle (1 leaves them). */
export interface GlobeSceneDef { id: string; label: string; project: SceneProject; squeeze?: number }

/** The scenes under the glass, as the old page has them. */
export const GLOBE_SCENES: readonly GlobeSceneDef[] = [
  { id: 'snowman', label: 'Snowman', project: SNOWMAN_PROJECT },
  { id: 'christmas-tree', label: 'Christmas tree', project: TREE_PROJECT },
  { id: 'presents', label: 'Presents', project: PRESENTS_PROJECT },
  { id: 'sleigh', label: 'Sleigh and reindeer', project: SLEIGH_PROJECT },
  { id: 'santa', label: 'Santa', project: SANTA_PROJECT },
  { id: 'cabin', label: 'Snowed-in cabin', project: CABIN_PROJECT, squeeze: 0.72 },
  { id: 'grove', label: 'Lantern grove', project: GROVE_PROJECT, squeeze: 0.7 },
  { id: 'ornament', label: 'Ornament', project: ORNAMENT_PROJECT },
]

/** The dome's middle stands this share of its radius over the floor where the glass meets the base. */
export const DROP = 0.5
/** How much room the dome leaves round the props, as a share of its radius. */
export const GLOBE_ROOM = 0.07
/** The floor where the glass meets the base lies this share of the dome's radius under the ground (y = 0). */
export const SINK = 0.08
/** The glass's thickness, as a share of the dome's radius. */
export const GLASS_THICK = 0.028
/** The plinth's height, as a share of the dome's radius. */
export const PLINTH = 0.42

/** A description with nothing in the air and no sky over it: what stands outside the glass, left out. */
function indoors(doc: SceneDoc): SceneDoc {
  return { ...doc, heavens: undefined, air: undefined }
}

/** The project with its props drawn in toward the middle by `squeeze`. */
function squeezed(def: GlobeSceneDef): SceneProject {
  const k = def.squeeze ?? 1
  return k === 1 ? def.project : { ...def.project, props: def.project.props.map((p) => ({ ...p, at: [p.at[0] * k, p.at[1], p.at[2] * k] as Vec3 })) }
}

/**
 * The smallest dome over `floor` whose middle stands `DROP` of its radius over it, above (`cx`, `cz`), that holds every
 * point (three numbers each) with `GLOBE_ROOM` to spare.
 */
export function fitDome(points: ArrayLike<number>, floor: number, cx: number, cz: number): Globe {
  const n = Math.floor(points.length / 3), room = 1 - GLOBE_ROOM
  const holds = (R: number) => {
    const cy = floor + DROP * R
    for (let i = 0; i < n; i++) if (Math.hypot(points[i * 3] - cx, points[i * 3 + 1] - cy, points[i * 3 + 2] - cz) > R * room) return false
    return true
  }
  let lo = 0.05, hi = 0.2
  while (!holds(hi) && hi < 100) hi *= 1.5
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (holds(m)) hi = m; else lo = m }
  return { center: [cx, floor + DROP * hi, cz], radius: hi, floor, rim: hi * Math.sqrt(1 - DROP * DROP) }
}

/** What stands outside the circle of radius `r` about (cx, cz), or under `floor`: the hole a land part is cut by. */
const outside = (cx: number, cz: number, r: number, floor: number): ShapeDoc => ({
  kind: 'join', shapes: [
    { kind: 'cut', shape: { kind: 'box', at: [cx, 0, cz], half: [r + 1, 1.9, r + 1] }, hole: { kind: 'cylinder', at: [cx, floor - 1, cz], height: 3.9, r } },
    { kind: 'box', at: [cx, floor - 1.5, cz], half: [r + 1, 1.5, r + 1] },
  ],
})

/** The scene's land, cut a little inside the dome's floor, over a disc of snow that fills it to the glass and stands as high as the land, so the cut's walls are hidden in it. */
function globeLand(land: PropDoc, g: Globe): PropDoc {
  const [cx, , cz] = g.center, r = g.rim * 0.95
  const hole = outside(cx, cz, r, g.floor)
  const doc = withMaterials(land.doc)
  const parts: PartDoc[] = doc.parts.map((p) => {
    // a drift lies over the parts before it and must be a part's own shape: it is kept to the square inside the circle
    if (p.shape.kind === 'drift') {
      const s = p.shape, k = r * 0.7
      return { ...p, shape: { ...s, at: [cx, s.at[1], cz] as Vec3, half: [Math.min(s.half[0], k), Math.min(s.half[1], k)] as [number, number] } }
    }
    return { ...p, shape: { kind: 'cut', shape: p.shape, hole } }
  })
  const snow: PartDoc = {
    shape: { kind: 'rough', by: Math.min(0.02, g.radius * 0.012), scale: 0.4, shape: { kind: 'cylinder', at: [cx, g.floor, cz], height: -g.floor, r: g.rim * 0.99 } },
    paint: { kind: 'faces', top: { kind: 'patches', size: 0.25, colors: ['#eef3f8', '#ffffff', '#dfe8f2', '#eef3f8'] }, side: { kind: 'bands', axis: 'y', size: 0.04, colors: ['#c4d3e6', '#dfe8f2'] } },
  }
  return { ...land, doc: { ...doc, parts: [snow, ...parts] } }
}

/** What `globeScene` makes: the scene under the glass, the glass and its base, and the dome they were fitted to. */
export interface GlobeDocs {
  /** The scene: its land cut to the dome's floor and its props, with nothing in the air. */
  doc: SceneDoc
  /** The plinth, the brass collar and the glass. */
  vessel: SceneDoc
  /** The dome. */
  globe: Globe
}

/** The props' points, from a coarse cut: blob middles of every part past the land's, with nothing in the air. */
function propPoints(def: GlobeSceneDef): { points: number[]; cx: number; cz: number } {
  const project = squeezed(def)
  const land = typeof project.land === 'string' ? madeProp(project.land) : project.land
  if (!land) throw new Error(`${def.id}: no land`)
  const c = compileScene(indoors(composeScene(project, madeProp)))
  const built = buildVoxels(c.spec(0.05))
  const from = land.doc.parts.length, names = built.skeleton.bones.map((b) => b.name)
  const points: number[] = []
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (let i = 0; i < built.blobs.count; i++) {
    if ((built.partOf?.[i] ?? 0) < from || built.blobs.opacity[i] < 0.2 || names[built.skin.joints[i * 4]]?.startsWith('~')) continue
    const x = built.blobs.center[i * 3], y = built.blobs.center[i * 3 + 1], z = built.blobs.center[i * 3 + 2]
    // a blob reaches a little past its middle
    const s = Math.max(built.blobs.scale[i * 3], built.blobs.scale[i * 3 + 1], built.blobs.scale[i * 3 + 2])
    points.push(x, y + s, z)
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z)
  }
  return { points, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 }
}

/** A scene by its id set under its glass (see the top of this file). */
export function globeScene(id: string): GlobeDocs {
  const def = GLOBE_SCENES.find((s) => s.id === id)
  if (!def) throw new Error(`no globe scene called ${id}`)
  const { points, cx, cz } = propPoints(def)
  // the floor sinks under the ground by a share of the radius, which depends on the floor: twice round settles it
  let globe = fitDome(points, -0.1, cx, cz)
  globe = fitDome(points, -SINK * globe.radius, cx, cz)
  const project = squeezed(def)
  const land = typeof project.land === 'string' ? madeProp(project.land)! : project.land
  const doc = indoors(composeScene({ ...project, land: globeLand(land, globe) }, madeProp))
  return { doc, vessel: vesselDoc(globe, doc), globe }
}

/** The plinth, its brass collar and the glass, round a dome (see the top of this file), in the scene's light. */
export function vesselDoc(g: Globe, scene: Pick<SceneDoc, 'light' | 'palette' | 'look' | 'camera' | 'loop'>): SceneDoc {
  const [cx, cy, cz] = g.center, R = g.radius, f = g.floor, r0 = g.rim, tall = R * PLINTH
  // the plinth's outline from its foot up: a flared foot, a cove, a straight body, a bead, and a shoulder under the collar
  const profile: [number, number][] = [
    [1.17, 0], [1.22, 0.02], [1.22, 0.065], [1.16, 0.085], [1.1, 0.11], [1.08, 0.135],
    [1.06, 0.27], [1.1, 0.285], [1.11, 0.305], [1.1, 0.325], [1.06, 0.34], [1.05, 0.39], [1.03, 0.4], [1.0, PLINTH],
  ].map(([r, h]) => [r * r0, h * R])
  return {
    name: 'Snow globe',
    big: true,
    loop: scene.loop,
    light: scene.light,
    palette: ['#0f0d17', '#3a3550', '#3a1e10', '#6e3c1e', '#a8653a', '#c99a3e', '#f2d98a', '#e6f2fb'],
    look: scene.look,
    camera: scene.camera,
    materials: {
      wood: { paint: { kind: 'bands', axis: 'y', size: R * 0.016, colors: ['#6e3c1e', '#7c4524', '#6a391c', '#82492a', '#74401f'] }, ramp: ['#2a130a', '#d9965a'] },
      brass: { paint: { kind: 'bands', axis: 'y', size: R * 0.012, colors: ['#c99a3e', '#d8ae52', '#c4933a'] }, ramp: ['#4a2e10', '#ffeab0'] },
      clear: { paint: '#e8f3fb', glass: { see: 0.92, mirror: 0.4 } },
    },
    parts: [
      { shape: { kind: 'lathe', at: [cx, f - tall, cz], profile }, material: 'wood' },
      // the brass collar the glass stands in, with a bead round its top
      { shape: { kind: 'cylinder', at: [cx, f - R * 0.05, cz], height: R * 0.085, r: r0 * 1.04 }, material: 'brass' },
      { shape: { kind: 'ring', at: [cx, f + R * 0.035, cz], r: r0 * 1.03, tube: R * 0.016 }, material: 'brass' },
      // the dome: a hollow sphere cut flat inside the collar
      {
        shape: { kind: 'cut', shape: { kind: 'sphere', at: [cx, cy, cz], r: R }, hole: { kind: 'join', shapes: [{ kind: 'sphere', at: [cx, cy, cz], r: R * (1 - GLASS_THICK) }, { kind: 'box', at: [cx, f - R * 0.5, cz], half: [R * 1.2, R * 0.5, R * 1.2] }] } },
        material: 'clear', noShadow: true, bare: true,
      },
    ],
  }
}
