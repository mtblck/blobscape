/**
 * The aurora, simulated: curtains of light hanging round the sky, each a closed string of points. Two things live on a
 * curtain and are stepped along it. Its foot rises and falls as a string does (the wave equation, held loosely to
 * its rest and damped), pushed by a few slow hands that travel round it, so folds form and run along the curtain. Its
 * brightness is carried along it, spreads and dies away, fed by bursts that come and go at their own moments in the
 * loop and by a faint glow that is always there. Everything that drives it repeats once a loop and everything fades,
 * so after a warm run the curtains themselves repeat: one loop is kept, a few moments a second, and blended between.
 * Pure: no drawing here. A renderer draws a curtain from its foot and brightness (the pixel renderer's backdrop pass).
 */

/** How many curtains, the points round each, and the moments kept a second. */
export const AURORA_BANDS = 3, AURORA_POINTS = 96, AURORA_FPS = 6
/** The numbers kept a point: how far its foot stands off its rest (within -1 to 1) and how bright it is (0 up to 1). */
export const AURORA_FLOATS = 2

/** Steps between kept moments, and loops run before the kept one. */
const SUB = 5, WARM = 3
/** How fast a fold runs along a curtain (turns of the sky a second), how hard the foot is held to its rest, and how fast it settles. */
const WAVE = 0.012, HOLD = 0.5, SETTLE = 0.45
/** How long brightness lasts (seconds), how fast it spreads (turns² a second), and the glow that is always there. */
const LAST = 2.6, SPREAD = 0.00005, REST = 0.25
/** Hands pushing each curtain's foot, and bursts of brightness a curtain in a loop of `BURST_EVERY` seconds each. */
const HANDS = 6, BURST_EVERY = 1.6
/** How far a foot usually stands off its rest, and how bright a curtain usually is, once sized. */
const REACH = 0.5, USUAL = 0.55

/** One loop of the aurora. */
export interface AuroraRun {
  /** The loop's length in seconds. */
  loop: number
  /** The moments kept: `AURORA_BANDS` × `AURORA_POINTS` × `AURORA_FLOATS` numbers each. */
  frames: Float32Array[]
  /** How bright the whole aurora is at each kept moment, beside its mean over the loop (about 1). */
  power: Float32Array
}

const hash = (a: number, b: number, c: number) => {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b) ^ Math.imul(c | 0, 0xc2b2ae35)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

/** The distance between two places on a closed curtain, the short way round (0 to 0.5). */
const round = (a: number, b: number) => { const d = Math.abs(a - b) % 1; return d > 0.5 ? 1 - d : d }

/** Plays one loop of the aurora, `loop` seconds long, from a seed: the same seed and loop give the same aurora. */
export function runAurora(loop: number, seed = 1): AuroraRun {
  const N = AURORA_POINTS, B = AURORA_BANDS, kept = Math.max(2, Math.round(loop * AURORA_FPS)), steps = kept * SUB, dt = loop / steps, du = 1 / N
  const tau = Math.PI * 2
  // each curtain's hands (where each starts, the whole turns it travels and the whole times it pushes a loop) and bursts
  const hands = Array.from({ length: B }, (_, b) => Array.from({ length: HANDS }, (_, j) => ({
    at: hash(seed, b * 16 + j, 1), turns: j % 3 === 0 ? 0 : hash(seed, b * 16 + j, 2) < 0.5 ? -1 : 1, beats: 1 + Math.floor(hash(seed, b * 16 + j, 3) * 3), phase: hash(seed, b * 16 + j, 4), wide: 0.022 + 0.03 * hash(seed, b * 16 + j, 5),
  })))
  const count = Math.max(2, Math.round(loop / BURST_EVERY))
  const bursts = Array.from({ length: B }, (_, b) => Array.from({ length: count }, (_, j) => ({
    at: hash(seed, b * 64 + j, 6), when: (j + hash(seed, b * 64 + j, 7)) / count, long: (2 + 3 * hash(seed, b * 64 + j, 8)) / loop, wide: 0.03 + 0.07 * hash(seed, b * 64 + j, 9), much: 0.6 + 0.4 * hash(seed, b * 64 + j, 10),
  })))
  // which way brightness is carried along each curtain: a whole number of turns a loop would be far too fast, so it is slow and the loop joins by what feeds it
  const carry = Array.from({ length: B }, (_, b) => (b % 2 ? -1 : 1) * (0.006 + 0.006 * hash(seed, b, 11)))
  const y = new Float32Array(B * N), v = new Float32Array(B * N), e = new Float32Array(B * N).fill(REST), next = new Float32Array(N)
  const push = new Float32Array(N), feed = new Float32Array(N)
  const frames: Float32Array[] = []
  const step = (s: number) => {
    const share = (s % steps) / steps
    for (let b = 0; b < B; b++) {
      const o = b * N
      push.fill(0); feed.fill(0)
      for (const h of hands[b]) {
        const at = h.at + h.turns * share, much = Math.sin((h.beats * share + h.phase) * tau)
        for (let i = 0; i < N; i++) { const d = round(i * du, at) / h.wide; if (d < 3) push[i] += much * Math.exp(-d * d) }
      }
      for (const k of bursts[b]) {
        // a burst rises and falls once, at its own moment, across the loop's end if need be
        const since = (((share - k.when) % 1) + 1) % 1
        if (since > k.long) continue
        const much = k.much * Math.sin((since / k.long) * Math.PI) ** 2
        for (let i = 0; i < N; i++) { const d = round(i * du, k.at) / k.wide; if (d < 3) feed[i] += much * Math.exp(-d * d) }
      }
      // the foot: a string held loosely to its rest
      for (let i = 0; i < N; i++) {
        const l = y[o + ((i + N - 1) % N)], r = y[o + ((i + 1) % N)], c = y[o + i]
        v[o + i] += dt * ((WAVE * WAVE * (l + r - 2 * c)) / (du * du) - HOLD * c - SETTLE * v[o + i] + push[i])
      }
      for (let i = 0; i < N; i++) y[o + i] += dt * v[o + i]
      // brightness: carried along (from upwind), spreading, dying away, fed
      const w = carry[b]
      for (let i = 0; i < N; i++) {
        const l = e[o + ((i + N - 1) % N)], r = e[o + ((i + 1) % N)], c = e[o + i]
        const along = w > 0 ? (c - l) / du : (r - c) / du
        next[i] = c + dt * (-w * along + (SPREAD * (l + r - 2 * c)) / (du * du) + (REST - c) / LAST + feed[i] / LAST)
      }
      e.set(next, o)
    }
  }
  for (let s = 0; s < steps * WARM; s++) step(s)
  for (let s = 0; s < steps; s++) {
    if (s % SUB === 0) {
      const f = new Float32Array(B * N * AURORA_FLOATS)
      for (let i = 0; i < B * N; i++) { f[i * 2] = y[i]; f[i * 2 + 1] = e[i] }
      frames.push(f)
    }
    step(s)
  }
  // both are linear in what drives them, so they can be sized afterward, by what is usual and not by the one largest
  // moment (which left the rest nearly flat and dark): the foot's usual reach to `REACH`, bent over so it stays within 1
  // of its rest, and the usual brightness to `USUAL`, bent over the same way toward 1
  let reach = 0, usual = 0, n = 0
  for (const f of frames) for (let i = 0; i < f.length; i += 2) { reach += f[i] * f[i]; usual += f[i + 1]; n++ }
  reach = Math.sqrt(reach / n) || 1; usual = usual / n || 1
  const power = new Float32Array(frames.length)
  let mean = 0
  frames.forEach((f, k) => {
    let sum = 0
    for (let i = 0; i < f.length; i += 2) {
      f[i] = Math.tanh((f[i] / reach) * REACH)
      f[i + 1] = 1 - Math.exp((-Math.max(0, f[i + 1]) / usual) * USUAL)
      sum += f[i + 1]
    }
    power[k] = sum; mean += sum / frames.length
  })
  for (let k = 0; k < power.length; k++) power[k] /= mean || 1
  return { loop, frames, power }
}

const between = (run: AuroraRun, t: number): [number, number, number] => {
  const n = run.frames.length, at = ((((t / run.loop) % 1) + 1) % 1) * n, a = Math.floor(at) % n
  return [a, (a + 1) % n, at - Math.floor(at)]
}

/** The curtains as they stand at `t` seconds, written into `into` (`AURORA_BANDS` × `AURORA_POINTS` × `AURORA_FLOATS` numbers). */
export function auroraAt(run: AuroraRun, t: number, into: Float32Array = new Float32Array(AURORA_BANDS * AURORA_POINTS * AURORA_FLOATS)): Float32Array {
  const [a, b, f] = between(run, t), A = run.frames[a], C = run.frames[b]
  for (let i = 0; i < into.length; i++) into[i] = A[i] + (C[i] - A[i]) * f
  return into
}

/** How bright the whole aurora is at `t` seconds, beside its mean over the loop. */
export function auroraPower(run: AuroraRun, t: number): number {
  const [a, b, f] = between(run, t)
  return run.power[a] + (run.power[b] - run.power[a]) * f
}
