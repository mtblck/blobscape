import { DIORAMAS, described, type Diorama } from './scenes.ts'
import type { TimeId } from '../timeOfDay.ts'
import type { SceneDoc } from '../../splat-engine/sceneDoc.ts'
import type { PixelScene } from '../../splat-engine/pixel/index.ts'

// What the page and its cut worker say to each other: kept apart from the worker so the page takes none of its code.

/** The id a scene opened from a file goes by: it is in no list, so its description travels with each job. */
export const OPENED = 'opened'

/**
 * A scene to cut for the pixel renderer: which (or, for one opened from a file, its description), how fine, and the
 * time of day it is set in (with its lamps lit whatever the hour, under a gloomy sky). With `model`, the answer is a
 * 3D model of it (.glb: cubes or a smooth skin on its bones, with its loop) in place of a cut.
 */
export interface PixelCutJob { id: number; scene: string; doc?: SceneDoc; spacing: number; time?: TimeId; lamps?: 'always'; model?: { shape: 'blocks' | 'smooth'; cell: number } }
export interface PixelCutDone { id: number; scene: PixelScene }
export interface PixelModelDone { id: number; glb: Uint8Array; triangles: number; bones: number }

/** The scene a job names: one of the site's, or the description it carries. */
export function sceneOf(job: Pick<PixelCutJob, 'scene' | 'doc'>): Diorama {
  if (job.doc) return described(OPENED, job.doc, `${job.doc.name}, a scene opened from a file`)
  const of = DIORAMAS.find((x) => x.id === job.scene)
  if (!of) throw new Error(`no scene called ${job.scene}`)
  return of
}
