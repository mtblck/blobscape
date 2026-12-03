import { Blobs, quatToMat, type Vec3 } from '../splat-core/blobs.ts'
import type { Built } from './body.ts'
import { applyMorphs, targetFrom, type Morph } from './morph.ts'
import { neighborPairs, stretch } from './pose.ts'
import { quatFromAxes } from './fur.ts'
import { buildVoxels, cone, ellipsoid, sphere, type VoxelPart } from './voxel.ts'

/**
 * A pufferfish for the Morphs lesson, with three morphs (morph.ts) and no
 * moving bones:
 *
 * - puff: the body swells from an egg into a ball. Run backward it goes thin.
 * - spikes: every spike grows from a nub to its full length, many times over.
 * - tail left, tail right: the tail bends along its length to one side, from
 *   a base that stays put in the body. A morph is a straight line, so pushed
 *   past its shape the tail does not curl further: it grows (`tailLength`).
 *
 * The eyes, mouth, fins and spikes ride on the body: a morph of the body
 * shifts each as a whole from where it is fixed, and does not stretch it.
 */
const C: Vec3 = [0, 1, 0]
/** The body at rest, and puffed: radii along x (nose to tail), y and z. */
const BODY: Vec3 = [0.6, 0.46, 0.46]
const PUFFED: Vec3 = [0.8, 0.78, 0.78]
/** A spike is built at full length, then kept as a nub this share of it. */
const NUB = 0.14
const SPIKE = 0.26
/** A spike's radius at its foot and at its point, and how far a blob on its side reaches up the spike and round it beside the room it has (its
 * standard deviation over its spacing), and how many times longer than wide a blob's room is. */
const SPIKE_FOOT = 0.05, SPIKE_TIP = 0.004, SPIKE_LAP = 0.6, SPIKE_ROUND = 0.42, SPIKE_LONG = 3
/** Where the tail is fixed to the body: it goes where this point of the skin goes when the body puffs. */
const TAIL_ROOT: Vec3 = [-0.6, 1, 0]
/** The tail bends from here (just inside the body) to its tip, a length `TAIL_LONG` behind, where it has turned `TAIL_TURN`. */
const TAIL_BASE = -0.55
const TAIL_LONG = 0.65
export const TAIL_TURN = (60 * Math.PI) / 180

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const unit = (v: Vec3): Vec3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
/** The point of the body's skin in a direction from its middle. */
const onBody = (d: Vec3): Vec3 => { const k = 1 / Math.hypot(d[0] / BODY[0], d[1] / BODY[1], d[2] / BODY[2]); return [C[0] + d[0] * k, C[1] + d[1] * k, C[2] + d[2] * k] }
/** The sand of the back. */
const SAND: Vec3 = [0.96, 0.74, 0.28]

interface Spike { base: Vec3; axis: Vec3 }

/** Spikes spread evenly round the body, leaving the face, the tail and the fins clear. */
function spikes(): Spike[] {
  const out: Spike[] = []
  const n = 64, golden = Math.PI * (3 - Math.sqrt(5))
  for (let i = 0; i < n; i++) {
    const y = 1 - ((i + 0.5) / n) * 2, r = Math.sqrt(1 - y * y), a = i * golden
    const d: Vec3 = [Math.cos(a) * r, y, Math.sin(a) * r]
    if (d[0] > 0.62 || d[0] < -0.8 || (Math.abs(d[2]) > 0.8 && Math.abs(d[1]) < 0.35 && d[0] > -0.2)) continue
    const base = onBody(d)
    const q = sub(base, C)
    out.push({ base, axis: unit([q[0] / BODY[0] ** 2, q[1] / BODY[1] ** 2, q[2] / BODY[2] ** 2]) })
  }
  return out
}

export interface Puffer {
  body: Built
  puff: Morph
  spikes: Morph
  /** The tail bent to its left (+z) and to its right: one slider drives both with `tailWeights`. */
  tails: [Morph, Morph]
  /** Neighboring blobs on the body's flank, for measuring how far a puff pulls them apart. */
  flankPairs: Uint32Array
}

export function makePuffer(spacing = 0.028): Puffer {
  const all = spikes()
  // what rides on the body, and the point of the skin each is fixed at
  const riders: { part: VoxelPart; at: Vec3 }[] = []
  const ride = (at: Vec3, shape: VoxelPart['shape'], color: VoxelPart['color']) => riders.push({ part: { shape, color, bone: 'on' }, at })
  for (const side of [-1, 1]) {
    const eye = onBody([0.62, 0.42, side * 0.5]), out = unit(sub(eye, C))
    // a plain white ball with the pupil a ball of its own standing out of it (Matt, 2026-12-03: bands of color by the
    // facing, a blob at a time, drew as a muddy mix once blobs were hard discs)
    ride(eye, sphere(eye, 0.095), [0.98, 0.98, 0.95])
    const pupil: Vec3 = [eye[0] + out[0] * 0.058, eye[1] + out[1] * 0.058, eye[2] + out[2] * 0.058]
    ride(eye, sphere(pupil, 0.052), [0.05, 0.05, 0.08])
    const fin = onBody([0.15, -0.1, side])
    ride(fin, ellipsoid([fin[0] - 0.05, fin[1], fin[2] + side * 0.08], [0.15, 0.1, 0.1]), [0.95, 0.6, 0.22])
  }
  const lips = onBody([1, -0.06, 0])
  ride(lips, ellipsoid(lips, [0.06, 0.07, 0.11]), [0.88, 0.45, 0.4])
  const top = onBody([-0.25, 1, 0])
  ride(top, ellipsoid([top[0], top[1] + 0.05, 0], [0.16, 0.12, 0.08]), [0.95, 0.6, 0.22])
  const firstSpike = 1 + riders.length
  for (const s of all) {
    const tip: Vec3 = [s.base[0] + s.axis[0] * SPIKE, s.base[1] + s.axis[1] * SPIKE, s.base[2] + s.axis[2] * SPIKE]
    ride(s.base, cone([s.base[0] - s.axis[0] * 0.03, s.base[1] - s.axis[1] * 0.03, s.base[2] - s.axis[2] * 0.03], tip, 0.055, 0.012), [0.99, 0.95, 0.82])
  }
  const firstTail = 1 + riders.length
  const built = buildVoxels({
    spacing,
    light: { dir: [0.3, 0.7, 0.65], ambient: 0.55, shadow: 0.3 },
    // one bone each for the body, what rides on it and the tail, so no part hides another's blobs
    bones: [{ name: 'body', parent: -1, head: [0, 0, 0] }, { name: 'on', parent: 0, head: [0, 0, 0] }, { name: 'tail', parent: 0, head: [0, 0, 0] }],
    parts: [
      {
        shape: ellipsoid(C, BODY), bone: 'body',
        // sandy on top, pale underneath (its brown spots are gone: Matt, 2026-12-03, they read as a fault, not texture):
        // as data (creaturePaint.ts), so the pixel renderer blends it a pixel at a time
        color: SAND,
        paint: { kind: 'blend', a: [0.99, 0.95, 0.86], by: { axis: 'y' }, from: -0.45, to: 0.05, over: SAND },
      },
      ...riders.map((r) => r.part),
      { shape: cone([-0.5, 1, 0], [-0.84, 1, 0], 0.15, 0.07), bone: 'tail', color: [0.96, 0.74, 0.28] },
      { shape: ellipsoid([-1.0, 1, 0], [0.2, 0.27, 0.085]), bone: 'tail', color: [0.95, 0.6, 0.22] },
    ],
  })
  const partOf = built.partOf
  const riderOf = (i: number) => (partOf[i] >= 1 && partOf[i] < firstTail ? riders[partOf[i] - 1] : undefined)
  const spikeOf = (i: number) => (partOf[i] >= firstSpike && partOf[i] < firstTail ? all[partOf[i] - firstSpike] : undefined)
  const isTail = (i: number) => partOf[i] >= firstTail

  // A spike is finer than the grid it is cut on (four cells across at its base, less than one at its tip), so its cut
  // is a blunt lump with no point (Matt, 2026-12-03: "they don't all seem to come to a point"). The cut's blobs of each
  // spike are laid again, by hand, in rings up a cone that does come to a point: each keeps its color and its place in
  // the lists (lowest first, and round the spike as it stood), flat on the cone's side and wide enough to lap the next.
  for (let k = 0; k < all.length; k++) {
    const s = all[k], mine: number[] = []
    for (let i = 0; i < built.blobs.count; i++) if (partOf[i] === firstSpike + k) mine.push(i)
    const n = mine.length
    if (n < 6) continue
    // two ways square to the spike, to measure round it by
    const a = s.axis, side: Vec3 = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]
    const e1 = unit([side[1] * a[2] - side[2] * a[1], side[2] * a[0] - side[0] * a[2], side[0] * a[1] - side[1] * a[0]])
    const e2: Vec3 = [a[1] * e1[2] - a[2] * e1[1], a[2] * e1[0] - a[0] * e1[2], a[0] * e1[1] - a[1] * e1[0]]
    const C3 = built.blobs.center
    const high = (i: number) => (C3[i * 3] - s.base[0]) * a[0] + (C3[i * 3 + 1] - s.base[1]) * a[1] + (C3[i * 3 + 2] - s.base[2]) * a[2]
    const round = (i: number) => { const q: Vec3 = [C3[i * 3] - s.base[0], C3[i * 3 + 1] - s.base[1], C3[i * 3 + 2] - s.base[2]]; return Math.atan2(q[0] * e2[0] + q[1] * e2[1] + q[2] * e2[2], q[0] * e1[0] + q[1] * e1[1] + q[2] * e1[2]) }
    mine.sort((x, y) => high(x) - high(y))
    const radius = (h: number) => SPIKE_FOOT + (SPIKE_TIP - SPIKE_FOOT) * (h / SPIKE)
    // (a flat blob across a cone this narrow sticks out past it, one along it does not: many round, few up)
    const rings = Math.max(3, Math.round(Math.sqrt((n * SPIKE) / (Math.PI * (SPIKE_FOOT + SPIKE_TIP) * SPIKE_LONG))))
    // blobs a ring by its girth, three at least, the last ring taking what is left
    const girth = Array.from({ length: rings }, (_, j) => radius(((j + 0.5) / rings) * SPIKE))
    const whole = girth.reduce((x, y) => x + y, 0), each = girth.map((g) => Math.max(3, Math.round((n * g) / whole)))
    for (let j = rings - 1, over = each.reduce((x, y) => x + y, 0) - n; over !== 0; j = (j + rings - 1) % rings) {
      if (over > 0 && each[j] > 3) { each[j]--; over-- } else if (over < 0) { each[j]++; over++ } else if (each.every((m) => m <= 3)) { each[0] -= over; over = 0 }
    }
    const lean = Math.atan2(SPIKE_FOOT - SPIKE_TIP, SPIKE), cl = Math.cos(lean), sl = Math.sin(lean), step = SPIKE / rings
    let at = 0
    for (let j = 0; j < rings; j++) {
      const m = Math.max(1, each[j]), ring = mine.slice(at, at + m).sort((x, y) => round(x) - round(y))
      at += m
      const h = (j + 0.5) / rings * SPIKE, r = radius(h), turn = j * 2.4
      for (let q = 0; q < ring.length; q++) {
        const i = ring[q], th = turn + (q / ring.length) * Math.PI * 2, c = Math.cos(th), d = Math.sin(th)
        const out: Vec3 = [e1[0] * c + e2[0] * d, e1[1] * c + e2[1] * d, e1[2] * c + e2[2] * d]
        const about: Vec3 = [-e1[0] * d + e2[0] * c, -e1[1] * d + e2[1] * c, -e1[2] * d + e2[2] * c]
        // up the cone's side, and square out of it
        const up: Vec3 = [a[0] * cl - out[0] * sl, a[1] * cl - out[1] * sl, a[2] * cl - out[2] * sl]
        const face: Vec3 = [out[0] * cl + a[0] * sl, out[1] * cl + a[1] * sl, out[2] * cl + a[2] * sl]
        const wide = Math.max(0.0025, ((Math.PI * 2 * r) / ring.length) * SPIKE_ROUND), tall = (step / cl) * SPIKE_LAP
        built.blobs.set(i, { ...built.blobs.get(i), center: [s.base[0] + a[0] * h + out[0] * r, s.base[1] + a[1] * h + out[1] * r, s.base[2] + a[2] * h + out[2] * r], scale: [wide, tall, Math.min(wide, tall) * 0.05], quat: quatFromAxes(about, up, face) })
      }
    }
  }

  // the spikes are cut at full length and kept as nubs: the rest shape is the cut with every spike pulled in
  const along = (p: Vec3, s: Spike, k: number): Vec3 => { const q = sub(p, s.base), h = (q[0] * s.axis[0] + q[1] * s.axis[1] + q[2] * s.axis[2]) * (k - 1); return [p[0] + s.axis[0] * h, p[1] + s.axis[1] * h, p[2] + s.axis[2] * h] }
  const rest = built.blobs.clone()
  applyMorphs(built.blobs, [{ name: 'nubs', targets: [targetFrom(built.blobs, (p, i) => { const s = spikeOf(i); return s ? along(p, s, NUB) : null })] }], [1], rest)
  // Squashing a blob works its axes out afresh, either way round, and a blob's thin axis is what says which side of it
  // is the outside: each nub's is turned to point out from its spike's middle line again, or half the spikes are lit
  // as if from inside.
  for (let i = 0; i < rest.count; i++) {
    const s = spikeOf(i)
    if (!s) continue
    const b = rest.get(i), m = quatToMat(b.quat), col = (k: number): Vec3 => [m[k], m[3 + k], m[6 + k]]
    const thin = b.scale[0] <= b.scale[1] && b.scale[0] <= b.scale[2] ? 0 : b.scale[1] <= b.scale[2] ? 1 : 2
    const q = sub(b.center, s.base), h = q[0] * s.axis[0] + q[1] * s.axis[1] + q[2] * s.axis[2]
    const out: Vec3 = [q[0] - s.axis[0] * h, q[1] - s.axis[1] * h, q[2] - s.axis[2] * h], t = col(thin)
    if (t[0] * out[0] + t[1] * out[1] + t[2] * out[2] >= 0) continue
    const cols = [col(0), col(1), col(2)], other = (thin + 1) % 3
    for (const k of [thin, other]) cols[k] = [-cols[k][0], -cols[k][1], -cols[k][2]]
    rest.set(i, { ...b, quat: quatFromAxes(cols[0], cols[1], cols[2]) })
  }
  const body: Built = { ...built, blobs: rest }

  const swell = (p: Vec3): Vec3 => [C[0] + ((p[0] - C[0]) * PUFFED[0]) / BODY[0], C[1] + ((p[1] - C[1]) * PUFFED[1]) / BODY[1], C[2] + ((p[2] - C[2]) * PUFFED[2]) / BODY[2]]
  const tailShift = sub(swell(TAIL_ROOT), TAIL_ROOT)
  const puff: Morph = {
    name: 'puff',
    targets: [targetFrom(rest, (p, i) => {
      if (partOf[i] === 0) return swell(p)
      // a rider keeps its shape and goes where its patch of skin goes
      const d = isTail(i) ? tailShift : sub(swell(riderOf(i)!.at), riderOf(i)!.at)
      return [p[0] + d[0], p[1] + d[1], p[2] + d[2]]
    })],
  }
  const grow: Morph = { name: 'spikes', targets: [targetFrom(rest, (p, i) => { const s = spikeOf(i); return s ? along(p, s, 1 / NUB) : null })] }
  // the tail's middle line curls into an arc of the same length, and every point keeps its place across it
  const bend = (p: Vec3, side: number): Vec3 => {
    const along = TAIL_BASE - p[0]
    if (along <= 0) return p
    const k = TAIL_TURN / TAIL_LONG, a = k * along
    return [TAIL_BASE - Math.sin(a) / k + side * p[2] * Math.sin(a), p[1], (side * (1 - Math.cos(a))) / k + p[2] * Math.cos(a)]
  }
  const tails = [1, -1].map((side): Morph => ({ name: side > 0 ? 'tail left' : 'tail right', targets: [targetFrom(rest, (p, i) => (isTail(i) ? bend(p, side) : null))] })) as [Morph, Morph]

  const flank = onBody([0.1, 0.5, 1])
  const flankPairs = neighborPairs(rest, (i) => partOf[i] === 0 && Math.hypot(rest.center[i * 3] - flank[0], rest.center[i * 3 + 1] - flank[1], rest.center[i * 3 + 2] - flank[2]) < 0.16)
  return { body, puff, spikes: grow, tails, flankPairs }
}

/** How far apart a pose has pulled the blobs of the flank: 1 is as built, 2 is twice the spacing. */
export function flankSpread(fish: Puffer, posed: Blobs) {
  return stretch(fish.flankPairs, fish.body.blobs, posed, 0.9)
}

/** How many times its built length a spike is with the spikes morph at `w`. */
export function spikeLength(w: number) {
  return Math.max(0, 1 + w * (1 / NUB - 1))
}

/** The weights of the two tail morphs for one swing, −1 (right) to 1 (left) and past either. */
export function tailWeights(swing: number): [number, number] {
  return [Math.max(0, swing), Math.max(0, -swing)]
}

/**
 * How long the tail's middle line is with its swing at `w`, as a share of its
 * real length. It is exactly 1 at rest and at the full bend. A morph moves
 * every point in a straight line, so in between the tail is a little short,
 * and pushed past its shape it grows instead of curling further.
 */
export function tailLength(w: number) {
  const k = TAIL_TURN / TAIL_LONG, m = Math.abs(w), n = 64
  const at = (s: number) => [-s + m * (s - Math.sin(k * s) / k), (m * (1 - Math.cos(k * s))) / k]
  let sum = 0, a = at(0)
  for (let i = 1; i <= n; i++) { const b = at((i / n) * TAIL_LONG); sum += Math.hypot(b[0] - a[0], b[1] - a[1]); a = b }
  return sum / TAIL_LONG
}

/** The puffer's morphs in one list: the order its moves key their weights in, and the order a file lists them. */
export function pufferMorphs(fish: Puffer): Morph[] {
  return [fish.puff, fish.spikes, ...fish.tails]
}

/**
 * Moves for the puffer as a file (the sample .glb): its bones only bob, and the
 * rest is morph weights, in `pufferMorphs` order. Each loops.
 */
export const PUFFER_MOVES: { name: string; seconds: number; bob: number; weights: (t: number) => number[] }[] = [
  { name: 'swim', seconds: 2, bob: 0.03, weights: (t) => [0, 0, ...tailWeights(0.8 * Math.sin(Math.PI * t))] },
  {
    name: 'puff', seconds: 3, bob: 0.015,
    weights: (t) => {
      // swells and goes down again, the spikes coming out once it's half full
      const u = 0.5 - 0.5 * Math.cos((2 * Math.PI * t) / 3)
      return [u, Math.min(1, Math.max(0, (u - 0.35) / 0.55)), 0, 0]
    },
  },
]
