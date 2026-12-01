import { DIORAMAS } from '../diorama/scenes.ts'
import { SPIKE_SCENES } from './scenes.ts'
import { compileScene, litFor } from '../../splat-engine/sceneDoc.ts'
import { cutPixelScene, pixelSceneBuffers, type PixelScene } from '../../splat-engine/pixel/index.ts'

/** `plain` cuts the scene with no light baked into its colors, for the stage to light itself. */
export interface SpikeJob { id: number; scene: string; spacing: number; plain?: boolean }
export interface SpikeCut { id: number; scene: PixelScene }

// The page's side of the cut: which scene, by name. The cutting itself is the engine's (`cutPixelScene`).
self.onmessage = (ev: MessageEvent<SpikeJob>) => {
  const { id, scene, spacing, plain } = ev.data
  try {
    const d = [...SPIKE_SCENES, ...DIORAMAS].find((x) => x.id === scene)
    if (!d) throw new Error(`no scene called ${scene}`)
    // only a scene written as a description has its shapes, its glass and its water's plan to hand
    const compiled = d.doc ? compileScene(d.byDay ? litFor(d.doc, false, 'always') : d.doc) : undefined
    const cut = cutPixelScene({ make: (s) => d.make(s), compiled, pose: d.pose, loop: d.loop }, { spacing, live: plain })
    const out: SpikeCut = { id, scene: cut }
    ;(self as unknown as Worker).postMessage(out, pixelSceneBuffers(cut))
  } catch (e) {
    ;(self as unknown as Worker).postMessage({ id, error: e instanceof Error ? e.message : String(e) })
  }
}
