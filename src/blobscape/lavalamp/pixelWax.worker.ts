/// <reference lib="webworker" />
/**
 * Runs the pixel renderer's lamp's wax (pixelLamp.ts `LampWax`, the creeping tuning) off the main thread on the wall
 * clock and posts it about thirty times a second as shapes for the stage's melt: nothing is cut, so a frame is small.
 */
import { LampWax, type WaxShapes } from './pixelLamp.ts'
import type { WaxKnobs } from './wax.ts'

declare const self: DedicatedWorkerGlobalScope

export type ToLampWax =
  | { type: 'start'; id: number; seed: number; knobs: WaxKnobs; warm: number }
  | { type: 'set'; knobs: WaxKnobs }
  | { type: 'play'; playing: boolean }
export type FromLampWax = WaxShapes & { id: number; clock: number }

let run: LampWax | undefined
let id = 0
let playing = true
let last = 0
const POST_EVERY = 1000 / 30

function post(now: number) {
  if (!run) return
  const f = run.shapes(now / 1000)
  self.postMessage({ id, clock: now / 1000, ...f } satisfies FromLampWax, [f.shapes.buffer, f.hot.buffer])
}

function tick() {
  const now = performance.now()
  if (run && playing) { run.advance(Math.min(0.1, (now - last) / 1000)); post(now) }
  last = now
  setTimeout(tick, Math.max(4, POST_EVERY - (performance.now() - now)))
}

self.onmessage = (e: MessageEvent<ToLampWax>) => {
  const m = e.data
  if (m.type === 'start') {
    id = m.id
    run = new LampWax(m.seed, m.knobs, m.warm)
    last = performance.now()
    post(last)
  } else if (m.type === 'set') { if (run) run.wax.knobs = { ...m.knobs } } else if (m.type === 'play') playing = m.playing
}
setTimeout(tick, POST_EVERY)
