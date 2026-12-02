/**
 * Clouds, simulated: the water a sky holds as cloud, on a square grid seen from above. Warm air rises in thermals,
 * each at its own place and its own moment in the loop, and where one rises cloud forms over it; the air it stands in
 * turns slowly in a few wide eddies and carries the cloud along, so heaps are drawn out, lean into one another and
 * break up; and all the while it thins out and dries away. Everything that drives it repeats once a loop and all of it
 * fades, so after a warm run the sky itself repeats: one loop is kept, a few moments a second, and blended between.
 *
 * How much of the sky is cloud is not played again for each cover: one field serves them all. A cover is a level
 * (`cloudLevel`): cloud stands wherever the field is over it, and heaps higher the further over it is, so as a cover
 * comes on clouds grow out from their cores and join. Pure: no drawing here (the pixel renderer marches it, `CLOUD_FRAG`).
 */

/** Cells along a side of the grid, and the moments kept a second. */
export const CLOUD_CELLS = 64, CLOUD_FPS = 4

/** Steps between kept moments, and loops run before the kept one. */
const SUB = 3, WARM = 2
/** How long cloud lasts (seconds), how fast it spreads (grids² a second) and how fast the eddies turn the air (grids a second). */
const LAST = 5, SPREAD = 0.0002, TURN = 0.02
/** Seconds between thermals over one spot of the sky, the eddies, and the cover levels worked out. */
const EVERY = 0.12, EDDIES = 4, LEVELS = 64

/** One loop of a sky's clouds. */
export interface CloudRun {
  /** The loop's length in seconds. */
  loop: number
  /** The moments kept: `CLOUD_CELLS`² bytes each, a row of x after a row of x along z. */
  frames: Uint8Array[]
  /** The field's value (0 to 1) that a share of the sky lies over, for shares from none to all in `LEVELS` steps. */
  levels: Float32Array
}

const hash = (a: number, b: number, c: number) => {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b) ^ Math.imul(c | 0, 0xc2b2ae35)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

const wrapped = (d: number) => { d = Math.abs(d) % 1; return d > 0.5 ? 1 - d : d }

/** Plays one loop of a sky's clouds, `loop` seconds long, from a seed: the same seed and loop give the same sky. */
export function runClouds(loop: number, seed = 1): CloudRun {
  const N = CLOUD_CELLS, kept = Math.max(2, Math.round(loop * CLOUD_FPS)), steps = kept * SUB, dt = loop / steps, tau = Math.PI * 2
  // thermals: where, when in the loop, how long, how wide and how strong; a few are big and long, most small
  const count = Math.max(8, Math.round(loop / EVERY))
  const thermals = Array.from({ length: count }, (_, j) => {
    const big = hash(seed, j, 1) < 0.25
    return { x: hash(seed, j, 2), z: hash(seed, j, 3), when: hash(seed, j, 4), long: Math.min(0.9, ((big ? 5 : 2.5) + 3 * hash(seed, j, 5)) / loop), wide: (big ? 0.05 : 0.025) + 0.02 * hash(seed, j, 6), much: (big ? 1 : 0.6) + 0.4 * hash(seed, j, 7) }
  })
  // eddies: a stream function of a few waves, each a whole number across the grid and sliding a whole number of times a loop
  const eddies = Array.from({ length: EDDIES }, (_, j) => ({
    kx: 1 + Math.floor(hash(seed, j, 11) * 2), kz: 1 + Math.floor(hash(seed, j, 12) * 2), px: hash(seed, j, 13), pz: hash(seed, j, 14), slide: hash(seed, j, 15) < 0.5 ? -1 : 1, much: 0.6 + 0.4 * hash(seed, j, 16),
  }))
  let c = new Float32Array(N * N), next = new Float32Array(N * N)
  const feed = new Float32Array(N * N)
  const at = (f: Float32Array, x: number, z: number) => {
    const fx = x - Math.floor(x), fz = z - Math.floor(z), x0 = ((Math.floor(x) % N) + N) % N, z0 = ((Math.floor(z) % N) + N) % N, x1 = (x0 + 1) % N, z1 = (z0 + 1) % N
    return (f[z0 * N + x0] * (1 - fx) + f[z0 * N + x1] * fx) * (1 - fz) + (f[z1 * N + x0] * (1 - fx) + f[z1 * N + x1] * fx) * fz
  }
  const step = (s: number) => {
    const share = (s % steps) / steps
    feed.fill(0)
    for (const h of thermals) {
      const since = (((share - h.when) % 1) + 1) % 1
      if (since > h.long) continue
      const much = h.much * Math.sin((since / h.long) * Math.PI) ** 2, reach = Math.ceil(h.wide * 2.5 * N)
      const cx = Math.floor(h.x * N), cz = Math.floor(h.z * N)
      for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) {
        const x = (((cx + dx) % N) + N) % N, z = (((cz + dz) % N) + N) % N
        const d = Math.hypot(wrapped((x + 0.5) / N - h.x), wrapped((z + 0.5) / N - h.z)) / h.wide
        if (d < 2.5) feed[z * N + x] += much * Math.exp(-d * d)
      }
    }
    for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) {
      // the air's way here, from the eddies' stream function (so it neither gathers nor thins the cloud)
      const u = (x + 0.5) / N, w = (z + 0.5) / N
      let vx = 0, vz = 0
      for (const e of eddies) {
        const a = (e.kx * u + e.px + e.slide * share) * tau, b = (e.kz * w + e.pz) * tau
        vx += e.much * Math.sin(a) * Math.cos(b) * e.kz
        vz -= e.much * Math.cos(a) * Math.sin(b) * e.kx
      }
      // carried from upwind
      const from = at(c, x - vx * TURN * dt * N, z - vz * TURN * dt * N)
      const i = z * N + x, l = c[z * N + ((x + N - 1) % N)], r = c[z * N + ((x + 1) % N)], d = c[(((z + N - 1) % N) * N) + x], f = c[(((z + 1) % N) * N) + x]
      next[i] = from + dt * (SPREAD * N * N * (l + r + d + f - 4 * c[i]) - from / LAST + feed[i] / LAST)
    }
    const swap = c; c = next; next = swap
  }
  for (let s = 0; s < steps * WARM; s++) step(s)
  const raw: Float32Array[] = []
  for (let s = 0; s < steps; s++) {
    if (s % SUB === 0) raw.push(c.slice())
    step(s)
  }
  // sized to the most there ever is, and the level each share of the sky lies over, from every kept moment together
  let most = 1e-6
  for (const f of raw) for (let i = 0; i < f.length; i++) most = Math.max(most, f[i])
  const counts = new Uint32Array(256)
  const frames = raw.map((f) => {
    const b = new Uint8Array(f.length)
    for (let i = 0; i < f.length; i++) { b[i] = Math.round(Math.sqrt(f[i] / most) * 255); counts[b[i]]++ }
    return b
  })
  const all = frames.length * N * N, levels = new Float32Array(LEVELS + 1)
  // how many cells are at each value or over it
  const above = new Float64Array(257)
  for (let v = 255; v >= 0; v--) above[v] = above[v + 1] + counts[v]
  for (let k = 0; k <= LEVELS; k++) {
    // the lowest value that no more than this share of the sky reaches
    let v = 0
    while (v < 256 && above[v] > (k / LEVELS) * all) v++
    levels[k] = v / 255
  }
  return { loop, frames, levels }
}

/** The clouds as they stand at `t` seconds, written into `into` (`CLOUD_CELLS`² bytes). */
export function cloudsAt(run: CloudRun, t: number, into: Uint8Array = new Uint8Array(CLOUD_CELLS * CLOUD_CELLS)): Uint8Array {
  const n = run.frames.length, at = ((((t / run.loop) % 1) + 1) % 1) * n, a = Math.floor(at) % n, f = at - Math.floor(at), A = run.frames[a], B = run.frames[(a + 1) % n]
  for (let i = 0; i < into.length; i++) into[i] = A[i] + (B[i] - A[i]) * f + 0.5
  return into
}

/** The level the field is cut at for `cover` of the sky to be cloud (0 none, 1 all): cloud stands where the field is over it. */
export function cloudLevel(run: CloudRun, cover: number): number {
  const at = Math.min(1, Math.max(0, cover)) * LEVELS, a = Math.floor(at), b = Math.min(LEVELS, a + 1)
  return run.levels[a] + (run.levels[b] - run.levels[a]) * (at - a)
}
