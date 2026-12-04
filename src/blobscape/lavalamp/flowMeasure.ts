/**
 * Measures a flow lamp (waxFlow.ts) as it runs, for the tests: how many masses are up and how much of the wax lies in
 * the pool, how long the liquid stands empty, whether any speed turns about quickly or changes in a jolt, how long two
 * masses touch without being joined, and whether the volume holds.
 */
import { FLOW_TICK, type WaxFlow } from './waxFlow.ts'

export interface FlowMeasures {
  /** Masses up in the liquid, on average and at most (looked at twice a second). */
  afloat: number
  most: number
  /** The share of looks with nothing up at all: no free mass and no column standing a tenth of the glass tall. */
  empty: number
  /** The pool's share of the wax, on average. */
  pool: number
  /** Times a mass went one way faster than 1.5% of the glass a second and the other way within half a second. */
  reversals: number
  /** The most a free mass's speed changed, in glass heights a second squared. */
  jolt: number
  /** The longest two masses touched without being joined, in seconds. */
  unjoined: number
  /** The largest share of the wax one mass ever held (but a column slumping back into the pool with what fell into it). */
  biggest: number
  /** How far the volume strayed, as a share of all the wax. */
  volume: number
}

/** Runs `wax` on by `seconds`, measuring as it goes. */
export function measureFlow(wax: WaxFlow, seconds: number): FlowMeasures {
  const H = wax.vessel.height, quick = 0.015 * H
  const out: FlowMeasures = { afloat: 0, most: 0, empty: 0, pool: 0, reversals: 0, jolt: 0, unjoined: 0, biggest: 0, volume: 0 }
  const was = new Map<number, number[]>(), history = new Map<number, number[][]>(), touching = new Map<string, number>()
  let looks = 0
  const steps = Math.round(seconds / FLOW_TICK)
  for (let k = 0; k < steps; k++) {
    wax.step()
    const t = wax.time
    for (const m of wax.masses) {
      if (m.into !== undefined) { was.delete(m.id); history.delete(m.id); continue }
      const p = was.get(m.id)
      if (p) out.jolt = Math.max(out.jolt, Math.hypot(m.vx - p[0], m.vy - p[1], m.vz - p[2]) / FLOW_TICK / H)
      was.set(m.id, [m.vx, m.vy, m.vz])
      const h = history.get(m.id) ?? []
      h.push([t, m.vx, m.vy, m.vz])
      while (h[0][0] < t - 0.5) h.shift()
      history.set(m.id, h)
      if (h.some((o) => (o[2] > quick && m.vy < -quick) || (o[2] < -quick && m.vy > quick) || o[1] * m.vx + o[3] * m.vz < -quick * quick)) out.reversals++
      if (!m.foot?.slump) out.biggest = Math.max(out.biggest, m.vol / wax.total)
    }
    const now = new Set<string>()
    const live = wax.masses.filter((m) => m.into === undefined)
    for (const a of live) for (const c of live) {
      if (a.id >= c.id || wax.gap(a, c) > 0) continue
      if (wax.bonds.some((b) => (b.a === a.id && b.b === c.id) || (b.a === c.id && b.b === a.id))) continue
      const key = `${a.id}:${c.id}`, held = (touching.get(key) ?? 0) + FLOW_TICK
      now.add(key); touching.set(key, held); out.unjoined = Math.max(out.unjoined, held)
    }
    for (const key of [...touching.keys()]) if (!now.has(key)) touching.delete(key)
    if (k % 30) continue
    looks++
    const up = wax.afloat()
    out.afloat += up; out.most = Math.max(out.most, up)
    out.pool += wax.pool.vol / wax.total
    if (!up && !wax.masses.some((m) => m.foot && m.y - wax.pool.depth > H * 0.1)) out.empty++
    out.volume = Math.max(out.volume, Math.abs(wax.volume() - wax.total) / wax.total)
  }
  out.afloat /= looks; out.pool /= looks; out.empty /= looks
  return out
}

/** How smoothly the wax's drawn surface moves from frame to frame. */
export interface SurfaceJumps {
  /** The most the surface moved in one frame anywhere near it, in glass heights, and the 99.9th percentile of the frames' worst. */
  most: number
  rare: number
  /** The frame's worst move on a typical frame. */
  usual: number
}

/**
 * Runs `wax` on by `seconds` in frames of `fps`, drawing each frame's surface with `field` (its distance, negative
 * inside, at a point of the melt's frame) on a grid through the glass, and measures how far the surface moved between
 * frames: at each grid point near the surface (within `band` glass heights before or after), how much its distance
 * changed. Steady motion moves it a little every frame; a shape that pops in, out or across moves it a lot at once.
 */
export function measureJumps(wax: WaxFlow, seconds: number, field: (wax: WaxFlow, t: number) => (x: number, y: number, z: number) => number, fps = 30, band = 0.014): SurfaceJumps {
  const H = wax.vessel.height, R = wax.vessel.radius(0), N = 12, M = 36
  const pts: number[] = []
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < M; k++) {
    const x = ((i + 0.5) / N * 2 - 1) * R, z = ((j + 0.5) / N * 2 - 1) * R, y = ((k + 0.5) / M) * H
    if (Math.hypot(x, z) < wax.vessel.radius(y)) pts.push(x, y, z)
  }
  let was: Float32Array | undefined
  const worst: number[] = []
  const frames = Math.round(seconds * fps)
  for (let f = 0; f < frames; f++) {
    for (let s = Math.round(1 / fps / FLOW_TICK); s > 0; s--) wax.step()
    const d = field(wax, f / fps), now = new Float32Array(pts.length / 3)
    for (let p = 0; p < now.length; p++) now[p] = d(pts[p * 3], pts[p * 3 + 1], pts[p * 3 + 2])
    if (was) {
      let w = 0
      for (let p = 0; p < now.length; p++) if (Math.min(Math.abs(now[p]), Math.abs(was[p])) < band * H) w = Math.max(w, Math.abs(now[p] - was[p]))
      worst.push(w / H)
    }
    was = now
  }
  const sorted = [...worst].sort((a, b) => a - b)
  return { most: sorted[sorted.length - 1] ?? 0, rare: sorted[Math.floor(sorted.length * 0.999)] ?? 0, usual: sorted[Math.floor(sorted.length / 2)] ?? 0 }
}
