import { pixelSceneBuffers } from '../../splat-engine/pixel/index.ts'
import { cutForest, type ForestCutJob } from './pixelForest.ts'

// Forest Walk's cut on the pixel renderer (ForestNext.tsx), off the page's thread: the forest at a detail, season and look.
self.onmessage = (ev: MessageEvent<ForestCutJob>) => {
  const { id, detail, season, look } = ev.data
  const post = (m: unknown, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move)
  try {
    const scene = cutForest({ detail, season, look, seed: 1 })
    post({ id, scene }, pixelSceneBuffers(scene))
  } catch (err) {
    post({ id, error: err instanceof Error ? err.message : String(err) })
  }
}
