/**
 * Clouds over a scene, as a field seen from above: how much cloud stands over each cell of a square grid. A sky has
 * `CLOUD_COUNT` clouds, each with its own place (dealt so the first few stand well apart and later ones fill between
 * them) and its own heap of rounded lobes. A cloud that is in the sky stays in it: nothing forms and dries away as it
 * plays (Matt, 2026-12-02: the first, with thermals that came and went, had clouds appearing and vanishing every few
 * seconds). What changes is the cover: as it rises the clouds come in one after another, each growing out from its
 * core, and as it falls they go the same way, last in first out. While a cloud stands its lobes drift a little about
 * their places, once a loop, so it billows without going anywhere.
 *
 * Pure: no drawing here (the pixel renderer marches the field, `CLOUD_FRAG`).
 */

/** Cells along a side of the grid, the clouds a sky has, and the field's value cloud stands over. */
export const CLOUD_CELLS = 64, CLOUD_COUNT = 16, CLOUD_LEVEL = 0.3
/** The numbers kept a cell: how much cloud stands over it, and how tall the cloud there heaps (a share of the tallest a cloud may be). */
export const CLOUD_BYTES = 2
/** How tall a cloud heaps, as a share of the slab the clouds stand in: some half of it, the others two thirds (Matt, 2026-12-02: shorter, and not all alike). */
export const CLOUD_TALL = [0.5, 2 / 3] as const

/** One cloud: where its middle is on the grid (0 to 1 each way) and the lobes it is heaped from. */
export interface CloudPuff {
  x: number
  z: number
  /** How tall it heaps, a share of the slab (one of `CLOUD_TALL`). */
  tall: number
  /** Each lobe: its place from the cloud's middle, its radius, how much cloud it holds, how tall it heaps beside the cloud's own height, and where in the loop its drift starts. */
  lobes: { dx: number; dz: number; r: number; much: number; tall: number; phase: number }[]
}

/** A sky's clouds, in the order they come in. */
export interface CloudPlan { puffs: CloudPuff[] }

/** A cloud's tail: how far out each of its lobes stands (a share of the tail's length), its radius (a share of the cloud's size), how much cloud it holds and how tall it heaps beside the cloud's own height. */
const TAIL = [{ out: 0.4, r: 0.8, much: 1, tall: 0.85 }, { out: 0.72, r: 0.68, much: 0.95, tall: 0.7 }, { out: 1, r: 0.55, much: 0.85, tall: 0.55 }]

const hash = (a: number, b: number, c: number) => {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b) ^ Math.imul(c | 0, 0xc2b2ae35)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

/** Plans a sky's clouds from a seed: the same seed gives the same sky. */
export function planClouds(seed = 1): CloudPlan {
  const puffs: CloudPuff[] = []
  for (let i = 0; i < CLOUD_COUNT; i++) {
    // each takes the best of a handful of places: the one furthest from the clouds before it, so the first few are well apart
    let best = [0.5, 0.5], room = -1
    for (let k = 0; k < 24; k++) {
      const x = 0.14 + 0.72 * hash(seed, i * 32 + k, 1), z = 0.14 + 0.72 * hash(seed, i * 32 + k, 2)
      let near = Infinity
      for (const p of puffs) near = Math.min(near, Math.hypot(p.x - x, p.z - z))
      // (the first stands near the middle, where a view looks)
      if (!puffs.length) near = -Math.hypot(x - 0.5, z - 0.42)
      if (near > room) { room = near; best = [x, z] }
    }
    // later clouds are bigger, since they are there to close the sky
    const size = (0.075 + 0.03 * hash(seed, i, 3)) * (i >= CLOUD_COUNT / 2 ? 1.35 : 1)
    const count = 4 + Math.floor(hash(seed, i, 4) * 3)
    const lobes = Array.from({ length: count }, (_, j) => {
      // one in the middle, the rest round it, wider than deep so a cloud is longer than it is thick
      const a = hash(seed, i * 16 + j, 5) * Math.PI * 2, out = j ? size * (0.55 + 0.5 * hash(seed, i * 16 + j, 6)) : 0
      return { dx: Math.cos(a) * out * 1.25, dz: Math.sin(a) * out * 0.8, r: size * (j ? 0.5 + 0.35 * hash(seed, i * 16 + j, 7) : 0.85), much: j ? 0.55 + 0.35 * hash(seed, i * 16 + j, 8) : 1, tall: 1, phase: hash(seed, i * 16 + j, 9) }
    })
    // one side is drawn out into a tail (Matt, 2026-12-02: each cloud was boxy and the same all round): a few more
    // lobes one after another along a way of its own, each smaller, thinner and lower than the last
    // (drawn out toward the middle of the sky, more or less: out past the sky's edge it would not be seen)
    const way = Math.atan2(0.5 - best[1], 0.5 - best[0]) + (hash(seed, i, 11) - 0.5) * 2.6, far = 2.4 + 1.4 * hash(seed, i, 12), bend = (hash(seed, i, 13) - 0.5) * 0.9
    for (let k = 0; k < TAIL.length; k++) {
      const a = way + bend * (k / TAIL.length), out = size * far * TAIL[k].out
      lobes.push({ dx: Math.cos(a) * out, dz: Math.sin(a) * out, r: size * TAIL[k].r, much: TAIL[k].much, tall: TAIL[k].tall, phase: hash(seed, i * 16 + 8 + k, 9) })
    }
    puffs.push({ x: best[0], z: best[1], tall: CLOUD_TALL[hash(seed, i, 10) < 0.5 ? 0 : 1], lobes })
  }
  return { puffs }
}

/** How much of cloud `i` is in the sky under `cover` (0 none of the sky, 1 all of it): they come in one after another. */
export function cloudIn(i: number, cover: number): number {
  const p = Math.min(1, Math.max(0, cover * CLOUD_COUNT - i))
  return p * p * (3 - 2 * p)
}

/**
 * The clouds as they stand under `cover` with `share` of the loop gone by (0 to 1), written into `into`
 * (`CLOUD_CELLS`² cells of `CLOUD_BYTES` bytes, a row of x after a row of x along z): cloud stands where a cell's first
 * byte is over `CLOUD_LEVEL` and heaps higher the further over, up to the share of the slab its second byte gives (the
 * heights of the clouds that reach the cell, each by how much of it is there). The grid joins itself side to side, so
 * clouds carried by `drift` leave one side and come in at the other.
 */
export function cloudsAt(plan: CloudPlan, cover: number, share: number, into: Uint8Array = new Uint8Array(CLOUD_CELLS * CLOUD_CELLS * CLOUD_BYTES), sum = new Float32Array(CLOUD_CELLS * CLOUD_CELLS * 2), drift: readonly [number, number] = [0, 0]): Uint8Array {
  const N = CLOUD_CELLS
  sum.fill(0)
  plan.puffs.forEach((puff, i) => {
    const there = cloudIn(i, cover)
    if (there <= 0) return
    for (const l of puff.lobes) {
      // it grows out from its core as it comes in, and drifts a little about its place once a loop
      const turn = (share + l.phase) * Math.PI * 2, r = l.r * (0.45 + 0.55 * there)
      // carried by the wind (`drift`, in grids): what goes out at one side of the sky comes in at the other
      const x = puff.x + drift[0] + l.dx * there + Math.sin(turn) * l.r * 0.16, z = puff.z + drift[1] + l.dz * there + Math.cos(turn) * l.r * 0.12
      const reach = Math.ceil(r * 2.4 * N), cx = Math.floor(x * N), cz = Math.floor(z * N)
      for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) {
        const d2 = (((cx + dx + 0.5) / N - x) ** 2 + ((cz + dz + 0.5) / N - z) ** 2) / (r * r)
        if (d2 >= 5.8) continue
        const much = l.much * there * Math.exp(-d2), at = (((((cz + dz) % N) + N) % N) * N + ((((cx + dx) % N) + N) % N)) * 2
        sum[at] += much; sum[at + 1] += much * puff.tall * l.tall
      }
    }
  })
  // lobes that overlap heap up, but only so far
  for (let i = 0; i < N * N; i++) {
    into[i * 2] = Math.round((1 - Math.exp(-sum[i * 2] * 1.5)) * 255)
    into[i * 2 + 1] = sum[i * 2] > 1e-6 ? Math.round((sum[i * 2 + 1] / sum[i * 2]) * 255) : 0
  }
  return into
}

/** How fast the clouds drift, in grids a second, for a wind of `level` (0 calm and up): slowly in still air, quicker as it blows. */
export const cloudSpeed = (level: number) => 0.01 + 0.022 * Math.max(0, level)

/**
 * How far the clouds have drifted with `share` of a loop of `loop` seconds gone by, where a loop must join: a whole
 * number of grids a loop, the nearest to what the wind would carry them (none at all in still air).
 */
export const cloudDriftIn = (share: number, loop: number, level: number) => share * Math.round(cloudSpeed(level) * loop)
