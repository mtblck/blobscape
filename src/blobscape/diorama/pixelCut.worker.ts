import { DIORAMAS, described, type Diorama } from './scenes.ts'
import type { TimeId } from '../timeOfDay.ts'
import { compileScene, litFor, type SceneDoc } from '../../splat-engine/sceneDoc.ts'
import { cutPixelScene, pixelSceneBuffers, type PixelScene } from '../../splat-engine/pixel/index.ts'
import { blocksToMesh } from '../../splat-engine/blockMesh.ts'
import { blobsToMesh } from '../../splat-engine/mesh.ts'
import { recordClip, writeRiggedMeshGlb } from '../../splat-engine/glb.ts'
import { Skeleton } from '../../splat-engine/rig.ts'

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

// The page's side of the cut: which scene, by name. The cutting itself is the engine's (`cutPixelScene`).
if (typeof self !== 'undefined' && typeof (self as { document?: unknown }).document === 'undefined') self.onmessage = (ev: MessageEvent<PixelCutJob>) => {
  const { id, spacing, time, lamps, model } = ev.data
  const post = (m: unknown, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move)
  try {
    const of = sceneOf(ev.data)
    // a scene set in a time of day is its own description with lamps lit or out
    const d = time && of.timed ? of.timed(time, lamps) : of
    if (model) {
      const built = d.make(spacing)
      const mesh = model.shape === 'blocks' ? blocksToMesh(built.blobs, built.skin, { cell: model.cell }) : blobsToMesh(built.blobs, built.skin, { cells: 140, level: 1 })
      const sk = new Skeleton(built.skeleton.bones)
      const clip = recordClip('loop', sk, (k, t) => d.pose(k, t), d.loop, 24)
      const glb = writeRiggedMeshGlb({ name: d.label, mesh, skeleton: sk, clips: [clip] })
      const out: PixelModelDone = { id, glb, triangles: mesh.triangleCount, bones: sk.count }
      post(out, [glb.buffer as ArrayBuffer])
      return
    }
    const doc = d === of ? (of.doc && of.byDay ? litFor(of.doc, false, 'always') : of.doc) : d.doc
    const cut = cutPixelScene({ make: (s) => d.make(s), compiled: doc ? compileScene(doc) : undefined, pose: d.pose, loop: d.loop }, { spacing, live: true })
    const out: PixelCutDone = { id, scene: cut }
    post(out, pixelSceneBuffers(cut))
  } catch (e) {
    post({ id, error: e instanceof Error ? e.message : String(e) })
  }
}
