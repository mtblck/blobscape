import { pixelSceneBuffers } from '../../splat-engine/pixel/index.ts'
import { cutCreature, entryNamed, type CreatureCutJob } from './nextEntries.ts'

// Splat Creatures' cut on the pixel renderer (CreatureNext.tsx), off the page's thread: which creature, by name.
self.onmessage = (ev: MessageEvent<CreatureCutJob>) => {
  const { id, creature, seed, detail, look } = ev.data
  const post = (m: unknown, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move)
  try {
    const e = entryNamed(creature, seed)
    if (!e) throw new Error(`no creature named ${creature}`)
    const scene = cutCreature(e, detail, look)
    post({ id, scene }, pixelSceneBuffers(scene))
  } catch (err) {
    post({ id, error: err instanceof Error ? err.message : String(err) })
  }
}
