import { DIORAMAS } from './scenes.ts'
import type { TimeId } from '../timeOfDay.ts'
import { compileScene, litFor } from '../../splat-engine/sceneDoc.ts'
import { cutPixelScene, pixelSceneBuffers, type PixelScene } from '../../splat-engine/pixel/index.ts'

/** A scene to cut for the pixel renderer: which, how fine, and the time of day it is set in (with its lamps lit whatever the hour, under a gloomy sky). */
export interface PixelCutJob { id: number; scene: string; spacing: number; time?: TimeId; lamps?: 'always' }
export interface PixelCutDone { id: number; scene: PixelScene }

// The page's side of the cut: which scene, by name. The cutting itself is the engine's (`cutPixelScene`).
self.onmessage = (ev: MessageEvent<PixelCutJob>) => {
  const { id, scene, spacing, time, lamps } = ev.data
  try {
    const of = DIORAMAS.find((x) => x.id === scene)
    if (!of) throw new Error(`no scene called ${scene}`)
    // a scene set in a time of day is its own description with lamps lit or out
    const d = time && of.timed ? of.timed(time, lamps) : of
    const doc = d === of ? (of.doc && of.byDay ? litFor(of.doc, false, 'always') : of.doc) : d.doc
    const cut = cutPixelScene({ make: (s) => d.make(s), compiled: doc ? compileScene(doc) : undefined, pose: d.pose, loop: d.loop }, { spacing, live: true })
    const out: PixelCutDone = { id, scene: cut }
    ;(self as unknown as Worker).postMessage(out, pixelSceneBuffers(cut))
  } catch (e) {
    ;(self as unknown as Worker).postMessage({ id, error: e instanceof Error ? e.message : String(e) })
  }
}
