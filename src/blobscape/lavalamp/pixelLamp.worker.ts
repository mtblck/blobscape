/// <reference lib="webworker" />
/** Cuts the lamp's base, cap and glass for the pixel renderer (pixelLamp.ts `cutLamp`): a few seconds at fine detail. */
import { pixelSceneBuffers } from '../../splat-engine/pixel/index.ts'
import { cutLamp, lampStyle, type LampCutJob } from './pixelLamp.ts'

declare const self: DedicatedWorkerGlobalScope

self.onmessage = (e: MessageEvent<LampCutJob>) => {
  const j = e.data
  try {
    const scene = cutLamp(lampStyle(j.base), j.liquid, j.spacing)
    self.postMessage({ id: j.id, scene }, pixelSceneBuffers(scene))
  } catch (err) { self.postMessage({ id: j.id, error: (err as Error).message }) }
}
