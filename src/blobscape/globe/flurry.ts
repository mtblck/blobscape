/**
 * The snow in a snow globe as the pixel renderer's page has it (SnowGlobeNext.tsx): the same flakes in the same dome
 * as `Snow` (snow.ts), but stirred so a shake fills the water evenly. Pure; the page steps it by the stage's clock.
 *
 * `Snow` turned the water about one axis and stirred it with three slow waves, so the flakes were carried round the
 * same few streamlines into arcs, and the turning pressed a streak of them against the glass. Here:
 *  - a shake throws each flake toward a point of its own, dealt evenly through the water over the ground, so the snow
 *    rises as a cloud that fills the dome instead of a jet;
 *  - the water is stirred by eddies at three sizes, each a wave of a vector potential whose curl is the speed, so the
 *    water neither gathers nor thins anywhere; the potential is multiplied by (1 − r²)² inside the dome, which brings
 *    the speed to nothing at the glass, so nothing is carried into it or along it. The eddies drift with time, which
 *    mixes the water (chaotic stirring) rather than turning it in a fixed pattern;
 *  - each flake falls at its own speed, takes up the water's speed at its own rate, flutters from side to side at its
 *    own beat and is jostled a little while the water is stirred, so no two flakes share a path.
 * A flake that reaches the ground where the water is too slow to keep it up lies there until the next shake.
 */
import { rng } from '../../splat-engine/body.ts'
import type { Globe } from './snow.ts'

type Vec3 = [number, number, number]

/** Seconds for the stirring to die to a third. */
export const FLURRY_LIFE = 2.6
/** How fast the stirred water moves at its most, in dome radii a second (its root mean square over the dome). */
export const STIR_SPEED = 0.42
/** The slowest and fastest a flake falls through still water, in dome radii a second. */
export const FLURRY_FALL = [0.03, 0.1] as const
/** How quickly a flake takes the water's speed: the slowest and quickest, a third of the difference in 1/rate seconds. */
export const TAKE = [1.6, 4] as const
/** A lying flake is lifted again where the water moves faster than this, in dome radii a second. */
export const FLURRY_LIFT = 0.16
/** How far a flake flutters from side to side as it falls, as a share of its fall. */
export const FLUTTER = 0.7
/** Steps a second the snow is moved in. */
export const TICKS = 40
/** Snow lies only while the way down is within about 20 degrees of straight down (the cosine of that). */
export const TIPPED = 0.94

/** One eddy: a wave of the vector potential `e sin(k·q + ωt + φ)` in the dome's own units (q = (x − center) / radius). */
interface Eddy { k: Vec3; e: Vec3; kxe: Vec3; w: number; phi: number; a: number }

/** The eddies' sizes: wave numbers in the dome's units, how many of each and their share of the stirring. */
const OCTAVES: [number, number, number][] = [[2.6, 3, 1], [5.2, 4, 0.75], [10, 5, 0.5]]

/** The snow in a dome, stirred evenly by a shake (see the top of this file). */
export class Flurry {
  /** How many flakes. */
  readonly count: number
  /** Where each flake is: three numbers a flake. */
  readonly pos: Float32Array
  /** How fast each is going. */
  readonly vel: Float32Array
  /** 1 where a flake lies on the ground. */
  readonly lying: Uint8Array
  /** How fast each falls in still water. */
  readonly fall: Float32Array
  /** The dome. */
  readonly globe: Globe
  /** A flake's radius, which keeps it off the glass and the ground. */
  readonly size: number
  /** How hard the water is stirred, 0 to 1. */
  stir = 0
  /** Seconds the water has been moving, for the eddies' drift. */
  time = 0
  private readonly take: Float32Array
  private readonly beat: Float32Array
  private readonly eddies: Eddy[] = []
  private readonly norm: number
  private readonly heights: Float32Array
  private readonly least: number
  private readonly cells: number
  private readonly random: () => number

  /**
   * `ground(x, z)` is the height snow lies at (worked out once here on a grid of `cells` a side); `least` is the lowest
   * it lies, where there is no ground; `size` a flake's radius.
   */
  constructor(globe: Globe, count: number, ground: (x: number, z: number) => number, size: number, seed = 1, cells = 96, least = globe.floor) {
    this.globe = globe
    this.size = size
    this.count = count
    this.least = least
    this.cells = cells
    this.random = rng(seed)
    const r = this.random
    this.pos = new Float32Array(count * 3)
    this.vel = new Float32Array(count * 3)
    this.lying = new Uint8Array(count)
    this.fall = new Float32Array(count)
    this.take = new Float32Array(count)
    this.beat = new Float32Array(count * 2)
    const R = globe.radius
    for (let i = 0; i < count; i++) {
      // heavy flakes are fewer than light ones
      const heavy = r() ** 1.6
      this.fall[i] = (FLURRY_FALL[0] + (FLURRY_FALL[1] - FLURRY_FALL[0]) * heavy) * R
      // a heavy flake takes up the water's speed more slowly
      this.take[i] = TAKE[1] - (TAKE[1] - TAKE[0]) * heavy * (0.6 + 0.4 * r())
      this.beat[i * 2] = 1.2 + 2.2 * r()
      this.beat[i * 2 + 1] = r() * Math.PI * 2
    }
    for (const [k, n, share] of OCTAVES) for (let j = 0; j < n; j++) {
      const dir = unit([r() * 2 - 1, r() * 2 - 1, r() * 2 - 1])
      // e at right angles to k, so each wave is a whole eddy and none is wasted
      const e = unit(cross(dir, unit([r() * 2 - 1, r() * 2 - 1, r() * 2 - 1])))
      const kv: Vec3 = [dir[0] * k, dir[1] * k, dir[2] * k]
      const kxe = cross(kv, e)
      // smaller eddies turn over faster
      this.eddies.push({ k: kv, e, kxe, w: (0.5 + r()) * Math.sqrt(k) * 0.45, phi: r() * Math.PI * 2, a: share / k })
    }
    // the stirring's root mean square over the dome, measured once, so `STIR_SPEED` is what a full stir moves at
    let sum = 0, n = 0
    const u: Vec3 = [0, 0, 0]
    for (let i = 0; i < 600; i++) {
      const q: Vec3 = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]
      if (q[0] ** 2 + q[1] ** 2 + q[2] ** 2 > 1) continue
      this.eddy(q[0], q[1], q[2], 0, u)
      sum += u[0] ** 2 + u[1] ** 2 + u[2] ** 2
      n++
    }
    this.norm = 1 / Math.sqrt(sum / Math.max(1, n) || 1)
    this.heights = new Float32Array(cells * cells)
    const { center, rim } = globe
    for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) {
      const x = center[0] + ((i + 0.5) / cells * 2 - 1) * rim, z = center[2] + ((j + 0.5) / cells * 2 - 1) * rim
      const g = ground(x, z)
      this.heights[j * cells + i] = Number.isFinite(g) ? Math.max(least, g) : least
    }
    this.lieDown()
  }

  /** Where snow lies under (x, z), bilinear between the grid's heights. */
  groundAt(x: number, z: number): number {
    const { center, rim } = this.globe, n = this.cells
    const u = ((x - center[0]) / rim * 0.5 + 0.5) * n - 0.5, v = ((z - center[2]) / rim * 0.5 + 0.5) * n - 0.5
    if (u < -0.5 || v < -0.5 || u > n - 0.5 || v > n - 0.5) return this.least
    const i = Math.max(0, Math.min(n - 2, Math.floor(u))), j = Math.max(0, Math.min(n - 2, Math.floor(v)))
    const fu = Math.max(0, Math.min(1, u - i)), fv = Math.max(0, Math.min(1, v - j))
    const h = this.heights, h00 = h[j * n + i], h10 = h[j * n + i + 1], h01 = h[(j + 1) * n + i], h11 = h[(j + 1) * n + i + 1]
    // across a step (the edge of a hat, a roof, a snowman's side) the nearest cell's height, so no flake lies in the air beside it
    const step = (2 * this.globe.rim) / n
    if (Math.max(h00, h10, h01, h11) - Math.min(h00, h10, h01, h11) > step * 1.5) return fu < 0.5 ? (fv < 0.5 ? h00 : h01) : fv < 0.5 ? h10 : h11
    const a = h00 + (h10 - h00) * fu, b = h01 + (h11 - h01) * fu
    return a + (b - a) * fv
  }

  /** Every flake lying on the ground, spread over the floor of the dome, the water still. */
  lieDown() {
    const { center, rim } = this.globe
    for (let i = 0; i < this.count; i++) {
      const r = rim * 0.95 * Math.sqrt(this.random()), a = this.random() * Math.PI * 2
      const x = center[0] + r * Math.cos(a), z = center[2] + r * Math.sin(a)
      this.pos[i * 3] = x; this.pos[i * 3 + 1] = this.groundAt(x, z) + this.size; this.pos[i * 3 + 2] = z
      this.vel.fill(0, i * 3, i * 3 + 3)
      this.lying[i] = 1
      this.wall(i)
      this.onGround(i)
    }
    this.stir = 0
  }

  /** A point dealt evenly through the water over the ground (by volume), for a flake thrown up by a shake. */
  private somewhere(out: Vec3, upTo: number): Vec3 {
    const { center, radius: R } = this.globe, r = this.random
    for (let tries = 0; tries < 40; tries++) {
      const x = center[0] + (r() * 2 - 1) * R, z = center[2] + (r() * 2 - 1) * R
      const g = this.groundAt(x, z) + this.size * 3
      const y = g + r() * (center[1] + R - g) * upTo
      const d = Math.hypot(x - center[0], y - center[1], z - center[2])
      if (d < R * 0.96 && y > g) { out[0] = x; out[1] = y; out[2] = z; return out }
    }
    out[0] = center[0]; out[1] = center[1]; out[2] = center[2]
    return out
  }

  /**
   * A shake, `strength` 0 to 1: the water is stirred, and the snow (all that lies, and as many floating as the strength
   * says) is thrown toward points dealt evenly through the water, a gentle shake reaching only part of the way up.
   * `way`, the shake's direction across the view, leans the throw a little that way.
   */
  shake(strength: number, way: readonly [number, number] = [1, 0]) {
    const s = Math.max(0, Math.min(1, strength))
    this.stir = Math.min(1, this.stir + s)
    const to: Vec3 = [0, 0, 0], R = this.globe.radius, lean = 0.25 * R * Math.sign(way[0] || 1)
    for (let i = 0; i < this.count; i++) {
      if (!this.lying[i] && this.random() > s) continue
      this.lying[i] = 0
      this.somewhere(to, 0.35 + 0.65 * s)
      const o = i * 3, k = this.take[i] * (0.85 + 0.3 * this.random())
      // under drag a flake thrown at v goes about v / take before the water stops it
      this.vel[o] = (to[0] - this.pos[o]) * k + lean * this.random()
      this.vel[o + 1] = (to[1] - this.pos[o + 1]) * k + this.fall[i]
      this.vel[o + 2] = (to[2] - this.pos[o + 2]) * k
    }
  }

  /** The eddies' speed at a point in the dome's own units, before scaling: the curl of the tapered potential. */
  private eddy(qx: number, qy: number, qz: number, t: number, out: Vec3): Vec3 {
    out[0] = out[1] = out[2] = 0
    const s = qx * qx + qy * qy + qz * qz
    if (s >= 1) return out
    const m = (1 - s) * (1 - s), g = -4 * (1 - s)
    // ∇m = g q: the curl of m ψ is m (∇ × ψ) + ∇m × ψ
    for (const d of this.eddies) {
      const th = d.k[0] * qx + d.k[1] * qy + d.k[2] * qz + d.w * t + d.phi
      const c = Math.cos(th) * d.a * m, sn = Math.sin(th) * d.a * g
      out[0] += c * d.kxe[0] + sn * (qy * d.e[2] - qz * d.e[1])
      out[1] += c * d.kxe[1] + sn * (qz * d.e[0] - qx * d.e[2])
      out[2] += c * d.kxe[2] + sn * (qx * d.e[1] - qy * d.e[0])
    }
    return out
  }

  /** The water's speed at a point, in the scene's units a second. */
  water(x: number, y: number, z: number, out: Vec3): Vec3 {
    if (this.stir <= 0) { out[0] = out[1] = out[2] = 0; return out }
    const { center, radius: R } = this.globe
    this.eddy((x - center[0]) / R, (y - center[1]) / R, (z - center[2]) / R, this.time, out)
    const k = this.norm * STIR_SPEED * R * this.stir
    out[0] *= k; out[1] *= k; out[2] *= k
    return out
  }

  /** How much is moving, 0 to 1, for the page to say. */
  get moving(): number { return this.stir || (this.spin[0] || this.spin[1] || this.spin[2] || this.down[1] > -TIPPED ? 1 : 0) }

  /** How many flakes are lying on the ground. */
  get settled(): number {
    let n = 0
    for (let i = 0; i < this.count; i++) n += this.lying[i]
    return n
  }

  /**
   * The way down, as the globe sees it (a unit vector): straight down while it stands, leaning while it is tilted in the
   * hand. While it leans past `TIPPED`, snow that lies slides off and nothing settles.
   */
  down: Vec3 = [0, -1, 0]
  /**
   * How the water turns as the globe sees it, a turn about its middle in radians a second: water does not turn with a
   * globe turned in the hand, so to the globe it turns the other way, and carries the snow with it.
   */
  spin: Vec3 = [0, 0, 0]

  /** Moves the snow on `dt` seconds, in steps of at most 1 / `TICKS`. */
  step(dt: number) {
    const steps = Math.max(1, Math.ceil(dt * TICKS))
    for (let s = 0; s < steps; s++) this.tick(dt / steps)
  }

  private tick(dt: number) {
    if (dt <= 0) return
    this.time += dt
    this.stir *= Math.exp(-dt / FLURRY_LIFE)
    if (this.stir < 2e-3) this.stir = 0
    const R = this.globe.radius, lift = FLURRY_LIFT * R
    const u: Vec3 = [0, 0, 0]
    const { pos, vel } = this
    const jostle = this.stir * 0.12 * R * Math.sqrt(dt), t = this.time
    const down = this.down, tipped = down[1] > -TIPPED
    const spin = this.spin, c = this.globe.center, turning = spin[0] !== 0 || spin[1] !== 0 || spin[2] !== 0
    for (let i = 0; i < this.count; i++) {
      const o = i * 3
      this.water(pos[o], pos[o + 1], pos[o + 2], u)
      if (turning) {
        const x = pos[o] - c[0], y = pos[o + 1] - c[1], z = pos[o + 2] - c[2]
        u[0] += spin[1] * z - spin[2] * y; u[1] += spin[2] * x - spin[0] * z; u[2] += spin[0] * y - spin[1] * x
      }
      const speed = Math.hypot(u[0], u[1], u[2])
      if (this.lying[i]) {
        if (speed < lift && !tipped) continue
        this.lying[i] = 0
      }
      const take = 1 - Math.exp(-dt * this.take[i])
      // a flake flutters from side to side at its own beat as it falls
      const f = this.fall[i] * FLUTTER, a = this.beat[i * 2] * t + this.beat[i * 2 + 1]
      const fall = this.fall[i]
      vel[o] += (u[0] + fall * down[0] + f * Math.cos(a) - vel[o]) * take
      vel[o + 1] += (u[1] + fall * down[1] - vel[o + 1]) * take
      vel[o + 2] += (u[2] + fall * down[2] + f * Math.sin(a * 1.3) - vel[o + 2]) * take
      if (jostle > 0) {
        vel[o] += (this.random() - 0.5) * jostle * 3.4
        vel[o + 1] += (this.random() - 0.5) * jostle * 3.4
        vel[o + 2] += (this.random() - 0.5) * jostle * 3.4
      }
      pos[o] += vel[o] * dt; pos[o + 1] += vel[o + 1] * dt; pos[o + 2] += vel[o + 2] * dt
      this.wall(i)
      const g = this.groundAt(pos[o], pos[o + 2]) + this.size
      if (pos[o + 1] < g) {
        pos[o + 1] = g
        if (speed < lift && !tipped) { this.lying[i] = 1; vel.fill(0, o, o + 3) }
        else if (vel[o + 1] < 0) vel[o + 1] = 0
      }
    }
  }

  /** Lifts a flake the glass pushed into the ground back onto it. */
  private onGround(i: number) {
    const o = i * 3, g = this.groundAt(this.pos[o], this.pos[o + 2]) + this.size
    if (this.pos[o + 1] < g) this.pos[o + 1] = g
  }

  /** Puts a flake back inside the glass and turns its speed into the glass back the other way, a little spent. */
  private wall(i: number) {
    const { center, radius } = this.globe, { pos, vel } = this, o = i * 3
    const dx = pos[o] - center[0], dy = pos[o + 1] - center[1], dz = pos[o + 2] - center[2]
    const d = Math.hypot(dx, dy, dz), limit = radius - this.size * 2
    if (d <= limit || d === 0) return
    const nx = dx / d, ny = dy / d, nz = dz / d
    pos[o] = center[0] + nx * limit; pos[o + 1] = center[1] + ny * limit; pos[o + 2] = center[2] + nz * limit
    const out = vel[o] * nx + vel[o + 1] * ny + vel[o + 2] * nz
    if (out > 0) { vel[o] -= out * nx * 1.5; vel[o + 1] -= out * ny * 1.5; vel[o + 2] -= out * nz * 1.5 }
  }
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (v: Vec3): Vec3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l] }

/**
 * How evenly the floating snow fills the water: the dome's water over the ground is cut into a grid of `cells` a side
 * (cells whose middle lies well inside the glass and over the ground), and this gives the share of those cells holding
 * any floating flake, the largest cell's count over the mean, and the share of floating flakes within a tenth of the
 * radius of the glass beside that shell's share of the cells.
 */
export function evenness(snow: { count: number; pos: ArrayLike<number>; lying: ArrayLike<number>; globe: Globe; groundAt(x: number, z: number): number }, cells = 6) {
  const { center, radius: R } = snow.globe
  const n = cells, counts = new Float32Array(n * n * n), inside = new Uint8Array(n * n * n)
  const lo: Vec3 = [center[0] - R, snow.globe.floor, center[2] - R], span: Vec3 = [2 * R, center[1] + R - snow.globe.floor, 2 * R]
  let cellsIn = 0
  for (let k = 0; k < n; k++) for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = lo[0] + ((i + 0.5) / n) * span[0], y = lo[1] + ((j + 0.5) / n) * span[1], z = lo[2] + ((k + 0.5) / n) * span[2]
    const d = Math.hypot(x - center[0], y - center[1], z - center[2])
    if (d < R * 0.85 && y > snow.groundAt(x, z) + span[1] / n * 0.5) { inside[(k * n + j) * n + i] = 1; cellsIn++ }
  }
  // the shell within a tenth of the radius of the glass, over the ground: its share of the water, by sampling
  let water = 0, shell = 0
  for (let s = 0; s < 4000; s++) {
    const x = lo[0] + ((s * 0.618034) % 1) * span[0], y = lo[1] + ((s * 0.7548777) % 1) * span[1], z = lo[2] + ((s * 0.5698403) % 1) * span[2]
    const d = Math.hypot(x - center[0], y - center[1], z - center[2])
    if (d > R || y < snow.groundAt(x, z)) continue
    water++
    if (d > R * 0.9) shell++
  }
  const shellShare = shell / Math.max(1, water)
  let floating = 0, nearGlass = 0
  for (let f = 0; f < snow.count; f++) {
    if (snow.lying[f]) continue
    floating++
    const x = snow.pos[f * 3], y = snow.pos[f * 3 + 1], z = snow.pos[f * 3 + 2]
    if (Math.hypot(x - center[0], y - center[1], z - center[2]) > R * 0.9) nearGlass++
    const i = Math.floor(((x - lo[0]) / span[0]) * n), j = Math.floor(((y - lo[1]) / span[1]) * n), k = Math.floor(((z - lo[2]) / span[2]) * n)
    if (i < 0 || j < 0 || k < 0 || i >= n || j >= n || k >= n) continue
    const c = (k * n + j) * n + i
    if (inside[c]) counts[c]++
  }
  let filled = 0, most = 0, total = 0
  for (let c = 0; c < counts.length; c++) if (inside[c]) { if (counts[c] > 0) filled++; most = Math.max(most, counts[c]); total += counts[c] }
  const mean = total / Math.max(1, cellsIn)
  return { filled: filled / Math.max(1, cellsIn), peak: mean > 0 ? most / mean : Infinity, glass: floating ? nearGlass / floating : 0, shell: shellShare, floating }
}
