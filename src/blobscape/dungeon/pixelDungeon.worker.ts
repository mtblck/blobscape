import { pixelSceneBuffers } from '../../splat-engine/pixel/index.ts'
import { cutDungeonWithin, type DungeonCutJob } from './pixelDungeon.ts'

// Dungeon Run's cut on the pixel renderer (DungeonNext.tsx), off the page's thread: the hall and everything solid in it at a detail and look.
self.onmessage = (ev: MessageEvent<DungeonCutJob>) => {
  const { id, detail, look, most } = ev.data
  const post = (m: unknown, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move)
  try {
    const cut = cutDungeonWithin(detail, look, most)
    post({ id, ...cut }, pixelSceneBuffers(cut.scene))
  } catch (err) {
    post({ id, error: err instanceof Error ? err.message : String(err) })
  }
}
