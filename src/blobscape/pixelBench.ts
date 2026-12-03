import type { PixelStage } from '../splat-engine/pixel/index.ts'

/** One thing a benchmark switches off: `on` switches it off, `off` puts it back. */
export interface BenchCase { name: string; on(): void; off(): void }

/**
 * Times a pixel stage's frame with one thing switched off at a time, so a slow device says which pass costs it its
 * frame rate (a page's `?bench=1`). Each frame is drawn by `frame` and read back, which waits for the graphics card,
 * so a time is the page's work and the card's together and does not depend on the screen's refresh. Gives lines of
 * text: each case's median milliseconds a frame and what that saves beside the first case.
 */
export async function benchStage(stage: PixelStage, frame: () => void, cases: readonly BenchCase[], said: (line: string) => void, frames = 20): Promise<string[]> {
  const rest = () => new Promise((r) => setTimeout(r, 30))
  const lines: string[] = []
  let first = 0
  for (const c of cases) {
    c.on()
    for (let i = 0; i < 4; i++) { frame(); stage.read() }
    const times: number[] = []
    for (let i = 0; i < frames; i++) {
      const t = performance.now()
      frame()
      stage.read()
      times.push(performance.now() - t)
      if (i % 5 === 4) await rest()
    }
    c.off()
    times.sort((a, b) => a - b)
    const ms = times[times.length >> 1]
    if (!lines.length) first = ms
    const line = `${ms.toFixed(1).padStart(6)} ms  ${lines.length ? `${(first - ms >= 0 ? '-' : '+') + Math.abs(first - ms).toFixed(1)}`.padStart(6) : '      '}  ${c.name}`
    lines.push(line)
    said(line)
    await rest()
  }
  return lines
}
