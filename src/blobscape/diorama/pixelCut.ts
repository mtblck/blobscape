import { DIORAMAS, described, type Diorama } from './scenes.ts'
import type { TimeId } from '../timeOfDay.ts'
import { litFor, type SceneDoc } from '../../splat-engine/sceneDoc.ts'
import type { PixelScene } from '../../splat-engine/pixel/index.ts'
import { readMeshFile } from '../../splat-engine/meshFile.ts'
import type { Texture } from '../../splat-engine/meshShape.ts'
import { modelDiorama } from './model.ts'

// What the page and its cut worker say to each other: kept apart from the worker so the page takes none of its code.

/** The id a scene opened from a file goes by: it is in no list, so its description travels with each job. */
export const OPENED = 'opened'

/**
 * A scene to cut for the pixel renderer: which (or, for one opened from a file, its description), how fine, and the
 * time of day it is set in (with its lamps lit whatever the hour, under a gloomy sky). With `model`, the answer is a
 * 3D model of it (.glb: cubes or a smooth skin on its bones, with its loop) in place of a cut.
 */
export interface PixelCutJob {
  id: number; scene: string; doc?: SceneDoc; mesh?: OpenedMesh; spacing: number; time?: TimeId; lamps?: 'always'; model?: { shape: 'blocks' | 'smooth'; cell: number }
  /** How many times finer than Standard `spacing` is, where it is exactly that: a cut baked ahead of time at it (diorama/baked.ts) is fetched in place of cutting. */
  by?: number
}
/** `baked`: the cut came from a file made ahead of time, not from cutting. */
export interface PixelCutDone { id: number; scene: PixelScene; baked?: boolean }
export interface PixelModelDone { id: number; glb: Uint8Array; triangles: number; bones: number }

/** The scene a job names: one of the site's, or the description it carries. */
export function sceneOf(job: Pick<PixelCutJob, 'scene' | 'doc' | 'mesh'>): Diorama {
  if (job.mesh) return meshScene(job.mesh)
  if (job.doc) return described(OPENED, job.doc, `${job.doc.name}, a scene opened from a file`)
  const of = DIORAMAS.find((x) => x.id === job.scene)
  if (!of) throw new Error(`no scene called ${job.scene}`)
  return of
}

/**
 * A 3D model opened as a scene (.obj with its .mtl, or .glb): the file as it was read from disk and its pictures
 * decoded by the page (a worker has no way to decode one everywhere), so the page and the worker make the same scene of it.
 */
export interface OpenedMesh { name: string; bytes: Uint8Array; mtl?: string; images: { width: number; height: number; data: Uint8ClampedArray }[] }

/** A decoded picture as a texture: the color at a place across and up it, wrapping round. */
const textureOf = (im: OpenedMesh['images'][number]): Texture => {
  const wrap = (x: number, n: number) => ((Math.floor(x * n) % n) + n) % n
  return (u, v) => { const i = (wrap(v, im.height) * im.width + wrap(u, im.width)) * 4; return [im.data[i] / 255, im.data[i + 1] / 255, im.data[i + 2] / 255] }
}

/** The scene a model file makes: fitted on a plinth, turning once a loop (`modelDiorama`), under the id `OPENED`. */
export function meshScene(m: OpenedMesh): Diorama {
  const file = readMeshFile(m.name, m.bytes, m.mtl)
  return { ...modelDiorama(m.name, file, m.images.map(textureOf)), id: OPENED }
}

/**
 * What a job is cut from: the scene as it is set (a scene set in a time of day is its own description with lamps lit
 * or out) and the description its paint is read from. A scene set in a time of day is cut from that time's
 * description: its parts are not the scene's own, since what is gone by then is left out, and paint read from the
 * scene's own description went to the wrong parts. The cut worker and the bake command both go by this.
 */
export function cutFrom(job: Pick<PixelCutJob, 'scene' | 'doc' | 'mesh' | 'time' | 'lamps'>): { of: Diorama; set: Diorama; doc?: SceneDoc } {
  const of = sceneOf(job)
  const set = job.time && of.timed ? of.timed(job.time, job.lamps) : of
  const doc = set === of ? (of.doc && of.byDay ? litFor(of.doc, false, 'always') : of.doc) : set.cutFrom ?? set.doc
  return { of, set, doc }
}
