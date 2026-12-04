import { pixelSceneBuffers } from '../../splat-engine/pixel/index.ts'
import { cutGlobe, type GlobeCutJob } from './pixelGlobe.ts'

// Snow Globe's cut on the pixel renderer (SnowGlobeNext.tsx), off the page's thread: a scene, its glass and its plinth.
self.onmessage = (ev: MessageEvent<GlobeCutJob>) => {
  const post = (m: unknown, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move)
  try {
    const done = cutGlobe(ev.data)
    post({ id: ev.data.id, ...done }, pixelSceneBuffers(done.scene))
  } catch (err) {
    post({ id: ev.data.id, error: err instanceof Error ? err.message : String(err) })
  }
}
