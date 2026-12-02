import { compileScene, litFor } from '../../splat-engine/sceneDoc.ts'
import { cutPixelScene, pixelSceneBuffers } from '../../splat-engine/pixel/index.ts'
import { sceneOf, type PixelCutDone, type PixelCutJob, type PixelModelDone } from './pixelCut.ts'
import { blocksToMesh } from '../../splat-engine/blockMesh.ts'
import { blobsToMesh } from '../../splat-engine/mesh.ts'
import { recordClip, writeRiggedMeshGlb } from '../../splat-engine/glb.ts'
import { Skeleton } from '../../splat-engine/rig.ts'

// The page's side of the cut: which scene, by name. The cutting itself is the engine's (`cutPixelScene`).
self.onmessage = (ev: MessageEvent<PixelCutJob>) => {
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
    // (a scene set in a time of day is cut from that time's description: its parts are not the scene's own, since what
    // is gone by then is left out, and paint read from the scene's own description went to the wrong parts)
    const doc = d === of ? (of.doc && of.byDay ? litFor(of.doc, false, 'always') : of.doc) : d.cutFrom ?? d.doc
    const cut = cutPixelScene({ make: (s) => d.make(s), compiled: doc ? compileScene(doc) : undefined, pose: d.pose, loop: d.loop }, { spacing, live: true })
    const out: PixelCutDone = { id, scene: cut }
    post(out, pixelSceneBuffers(cut))
  } catch (e) {
    post({ id, error: e instanceof Error ? e.message : String(e) })
  }
}
