import type { PixelStage } from '../splat-engine/pixel/index.ts'

/** One thing a benchmark switches off: `on` switches it off, `off` puts it back. */
export interface BenchCase { name: string; on(): void; off(): void }

/**
 * Times a pixel stage's frame with one thing switched off at a time, so a slow device says which pass costs it its
 * frame rate (a page's `?bench=1`). Reading the picture back waits for the graphics card, so a time does not depend on
 * the screen's refresh; the read has a wait of its own on a phone, so each case is timed as one frame and a read and
 * as four frames and a read, and a frame is a third of the difference. Gives lines of text: a frame's milliseconds
 * (the page's work and the card's), what that saves beside the first case, and the read's own wait.
 */
export async function benchStage(stage: PixelStage, frame: () => void, cases: readonly BenchCase[], said: (line: string) => void, frames = 20): Promise<string[]> {
  const rest = () => new Promise((r) => setTimeout(r, 30))
  const lines: string[] = []
  let first = 0
  // one frame then a read, and four frames then a read: the difference is three frames with the read's own wait taken off
  const run = (n: number) => { const t = performance.now(); for (let i = 0; i < n; i++) frame(); stage.read(); return performance.now() - t }
  const mid = (xs: number[]) => xs.sort((p, q) => p - q)[xs.length >> 1]
  for (const c of cases) {
    c.on()
    run(2)
    const ones: number[] = [], fours: number[] = []
    for (let i = 0; i < frames; i++) {
      if (i % 2) fours.push(run(4)); else ones.push(run(1))
      if (i % 4 === 3) await rest()
    }
    c.off()
    const one = mid(ones), ms = (mid(fours) - one) / 3
    if (!lines.length) { first = ms; said(`  a frame   saved   read  (ms)`) }
    const line = `${ms.toFixed(1).padStart(9)}  ${lines.length ? `${(first - ms >= 0 ? '-' : '+') + Math.abs(first - ms).toFixed(1)}`.padStart(6) : '      '}  ${(one - ms).toFixed(1).padStart(5)}  ${c.name}`
    lines.push(line)
    said(line)
    await rest()
  }
  return lines
}
