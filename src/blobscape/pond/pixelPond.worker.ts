import { pixelSceneBuffers } from '../../splat-engine/pixel/index.ts'
import { cutPond, type PondCutJob } from './pixelPond.ts'

// Wading Pond's cut on the pixel renderer (PondNext.tsx), off the page's thread: the ruin and the elf at a detail and look.
self.onmessage = (ev: MessageEvent<PondCutJob>) => {
  const { id, detail, look } = ev.data
  const post = (m: unknown, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move)
  try {
    const { scene, elfBone } = cutPond(detail, look)
    post({ id, scene, elfBone }, pixelSceneBuffers(scene))
  } catch (err) {
    post({ id, error: err instanceof Error ? err.message : String(err) })
  }
}
