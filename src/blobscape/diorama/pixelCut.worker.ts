import { compileScene } from '../../splat-engine/sceneDoc.ts'
import { cutPixelScene, pixelSceneBuffers, unpackPixelScene, type PixelScene } from '../../splat-engine/pixel/index.ts'
import { BAKED_DIR, BAKED_LIST, bakedFor, docKey, readBakedList, type BakedAsk } from './baked.ts'
import { cutFrom, type PixelCutDone, type PixelCutJob, type PixelModelDone } from './pixelCut.ts'
import { blocksToMesh } from '../../splat-engine/blockMesh.ts'
import { blobsToMesh } from '../../splat-engine/mesh.ts'
import { recordClip, writeRiggedMeshGlb } from '../../splat-engine/glb.ts'
import { Skeleton } from '../../splat-engine/rig.ts'

// The page's side of the cut: which scene, by name. The cutting itself is the engine's (`cutPixelScene`).
/**
 * The cut baked ahead of time for what is asked, fetched from the site, or nothing: no list, no entry for exactly
 * this, a scene edited since it was baked, a file that does not read. Whatever goes wrong, the scene is cut as ever.
 */
async function baked(ask: BakedAsk): Promise<PixelScene | undefined> {
  try {
    const dir = new URL(BAKED_DIR, self.location.origin)
    const list = await fetch(new URL(BAKED_LIST, dir))
    if (!list.ok) return undefined
    const entry = bakedFor(readBakedList(await list.json()), ask)
    if (!entry) return undefined
    const file = await fetch(new URL(entry.file, dir))
    if (!file.ok) return undefined
    return await unpackPixelScene(new Uint8Array(await file.arrayBuffer()))
  } catch { return undefined }
}

self.onmessage = async (ev: MessageEvent<PixelCutJob>) => {
  const { id, spacing, time, lamps, model, by } = ev.data
  const post = (m: unknown, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move)
  try {
    const { of, set: d, doc } = cutFrom(ev.data)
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
    const kept = by && !ev.data.doc && !ev.data.mesh ? await baked({ scene: of.id, time, lamps, by, key: docKey(doc) }) : undefined
    if (kept) { const out: PixelCutDone = { id, scene: kept, baked: true }; post(out, pixelSceneBuffers(kept)); return }
    const cut = cutPixelScene({ make: (s) => d.make(s), compiled: doc ? compileScene(doc) : undefined, pose: d.pose, loop: d.loop }, { spacing, live: true })
    const out: PixelCutDone = { id, scene: cut }
    post(out, pixelSceneBuffers(cut))
  } catch (e) {
    post({ id, error: e instanceof Error ? e.message : String(e) })
  }
}
