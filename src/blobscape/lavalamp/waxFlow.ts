/**
 * The pixel renderer's lava lamp wax (pure, tested): a few big masses that creep, as the wax of a real lamp does.
 *
 * - The pool always lies on the bottom. Warmed by the bulb past `BUD_AT` it sends up a column: a thick finger with a
 *   foot as wide as its head, fed from the pool, rising slowly and often leaning. Once it stands `pinch` above the pool
 *   its neck narrows (only then: thick for most of its life), thins to a thread and pinches off. The head goes on as a
 *   free mass; the stump left on the pool sinks back in as a soft mound; a tiny satellite may be left at the pinch,
 *   which sinks back and rejoins.
 * - A free mass is an egg, taller than wide, that rises steadily (`RISE`) while it is warmer than the liquid, rests
 *   against the cap's shoulder while it cools, then comes down the middle as a pear, heavy end down, and runs back
 *   into the pool.
 * - Two masses that touch join at once (a `Bond`): a waist opens between them and widens to most of the smaller's
 *   width within `FUSE` seconds, giving hourglass and peanut shapes. Then either the smaller runs into the larger
 *   (`merge`), or, when one is warm and rising and the other cool and sinking and both are big, they hang joined a
 *   moment and then draw apart, the waist thinning until it pinches off again. A falling mass that meets a column is
 *   taken into its head, and a column whose head is cooled past neutral by it slumps back into the pool. Nothing is
 *   pushed apart, bounced or slid past.
 * - Every speed eases toward the one buoyancy gives it over `CREEP` seconds and never changes faster than `STEEPEST`.
 *
 * Volume is kept: the pool's (which includes a column's stem and what a stump is made of) plus every mass's. Stepped at
 * a fixed `FLOW_TICK` from a seed, so the same frames give the same wax.
 */
import { MAX_MELT_SHAPES, MELT_FLOATS } from '../../splat-engine/pixel/index.ts'
import { rng, radiusOf, volumeOf, type Vessel, type WaxKnobs, WAX_KNOBS } from './wax.ts'

type Vec3 = [number, number, number]

/** Seconds of one step. */
export const FLOW_TICK = 1 / 60
/** The share of the glass that is wax, and the share of the wax the pool never gives up. */
export const FLOW_SHARE = 0.17, POOL_KEEPS = 0.36
/** The temperature at which wax weighs what the liquid does; the pool's past which a column rises. */
export const NEUTRAL = 0.5, BUD_AT = 0.68
/** A column's head as a share of all the wax: between these. */
const BUD_LEAST = 0.15, BUD_MOST = 0.27
/** How fast a column's head is fed by the pool, a share of its full volume a second. */
const FEED = 0.32
/** A column's foot as a share of its head's full radius; how far up it pinches (a share of the glass), between these. */
const FOOT = 1.05, PINCH_LEAST = 0.24, PINCH_MOST = 0.4
/** How fast a column climbs, in glass heights a second at full heat. */
const CLIMB = 0.05
/** How fast a free mass rises or sinks, in glass heights a second, at full warmth or chill (`SWAY` of temperature takes it there). */
const RISE = 0.075, SINK = 0.072, SWAY = 0.045
/** Seconds a speed takes to come round, and the most it changes a second (glass heights a second, squared). */
const CREEP = 0.9, STEEPEST = 0.1
/** Seconds a mass takes to come to rest against the cap. */
const ARRIVE = 1.6
/** Slowing down, a speed changes at most this share of `STEEPEST`. */
const TURN = 0.4
/** How fast the liquid takes heat from a mass of radius `COOL_R`, a share a second; a smaller mass cools faster. */
const COOL = 0.062, COOL_R = 0.07
/** Under the cap the liquid is coldest: a mass resting there loses heat this much faster. */
const CAP_CHILL = 0.5
/** No mass grows past this share of the wax by running into another: two that would, part again. */
const MERGE_MOST = 0.36
/** A column slumps back into the pool when what falls into it is more than this share of its head. */
const SLUMP_SHARE = 0.3
/** The liquid's temperature over the pool, just over the bulb's warmth and at the top; how high the warmth reaches. */
const LIQUID_FLOOR = 0.62, LIQUID_LOW = 0.34, LIQUID_TOP = 0.16, WARM_REACH = 0.1
/** How fast the bulb heats the pool (a share a second at full heat) and how fast it loses it. */
const POOL_HEAT = 0.1, POOL_COOL = 0.03
/** Seconds between one column and the next at full heat: at least the first, up to the two together. */
const GAP = 3, GAP_MORE = 3.5
/** How fast a sinking mass is drawn in to the middle, and a rising one, a share of its distance out a second. */
const CENTER_SINK = 0.25, CENTER_RISE = 0.06
/** Seconds a waist takes to widen to its full width, which is this share of the smaller's radius. */
const FUSE = 0.6, WAIST = 0.75
/** Seconds the smaller of two joined masses takes to run into the larger, for one of radius `COOL_R`. */
const RUN = 1.8
/** Two joined masses part when both hold this share of the larger's volume and one rises while the other sinks; they hang joined between these many seconds first. */
const PART_SHARE = 0.45, HOLD = 1, HOLD_MORE = 1.2
/** Parting, how fast they draw apart (glass heights a second), and how far (times the touching distance) before the waist pinches. */
const PART_SPEED = 0.035, PART_FAR = 1.3
/** How far apart (a share of the glass) two parted skins are when the waist between them pinches. */
const CLEAR = 0.012
/** Two joined that will not run together part once the speeds they would each go at differ by this much (glass heights a second). */
const DIFFER = 0.03
/** Seconds a stump takes to sink back into the pool, and a tail to draw back into its mass. */
const STUMP_LIFE = 2.4, TAIL_LIFE = 1.6
/** The heat the melt is given for wax at its coldest, and how much more at its warmest. */
const SHOWN_HEAT = [0.45, 0.55]
/** A satellite left at a pinch: its share of the wax and how likely it is. */
const SATELLITE = 0.006, SATELLITE_CHANCE = 0.55
/** How long and how thick a falling mass's pear runs up behind it, by its speed. */
const PEAR = 0.9
/** How quickly a drawn shape follows where the wax would put it (a critically damped spring's rate, a second). */
const SHOW_RATE = 9
/** How quickly a waist opens once two masses touch (seconds: it widens fast and then more slowly), and how wide it opens between two held from running together. */
const NECK = 0.35, HELD_WAIST = 0.95
/** The thinnest a shape is drawn (the scene's units): thinner, it is left out, which moves the surface no more than that. */
const SHOWN_LEAST = 0.0006
/** How much of the glass's radius a mass resting high up may fill across. */
const NECK_ROOM = 0.74

/** A mass of wax: a column's head while it is joined to the pool (`foot`), else free. */
export interface Mass {
  id: number
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  vol: number
  /** 0 cold to about 1. */
  temp: number
  /** Seconds since it was made. */
  age: number
  /** While it rises as a column: where its foot stands on the pool, how wide the foot is, how far up it pinches, its full volume and which way it leans. */
  foot?: { x: number; z: number; r: number; pinch: number; full: number; lx: number; lz: number; top: number; slump?: boolean }
  /** While it runs into another (its id) or the pool (-1): how far along (0 to 1), its volume then, and the seconds it takes. */
  into?: number
  run: number
  from: number
  takes: number
  /** A seed for its skin's slow wobble. */
  seed: number
}

/** Two masses joined by a waist. */
export interface Bond {
  a: number
  b: number
  /** Seconds since they touched. */
  age: number
  /** Whether they will part rather than run together, and when they start to. */
  part: boolean
  after: number
  /** How far apart their middles were when they began to part (or touched); the waist thins as they draw past it. */
  d0: number
  /** When (their age) they began to part, once each wants its own way, and how far apart their middles are when the waist pinches. */
  parting?: number
  far?: number
}

/** What is left on the pool when a column pinches off (sinking back), or a tail on a mass drawing back in. */
export interface Stump {
  id: number
  /** The mass a tail hangs from, or -1 for a stump on the pool. */
  mass: number
  x: number; z: number
  /** How tall and thick it was, which way it points, and how long it has been going. */
  height: number
  r: number
  dx: number; dy: number; dz: number
  age: number
  life: number
}

export class WaxFlow {
  readonly vessel: Vessel
  readonly total: number
  readonly masses: Mass[] = []
  readonly bonds: Bond[] = []
  readonly stumps: Stump[] = []
  pool = { vol: 0, temp: 0.6, depth: 0 }
  knobs: WaxKnobs = { ...WAX_KNOBS }
  time = 0
  /** What has happened: columns that pinched off, masses that joined (and then ran together or parted), that sank back into the pool, satellites left. */
  readonly events = { buds: 0, joins: 0, merges: 0, parts: 0, landed: 0, slumped: 0, satellites: 0 }
  private carry = 0
  private next = 1
  private budAfter = 4
  /** Pairs that just parted, kept from joining again for a moment (key `a:b`, until when). */
  private readonly apart = new Map<string, number>()
  private readonly random: () => number
  /** The next column's draws, made when the last rose, so a mound can gather where it will rise. */
  private nextBud: { size: number; a: number; off: number; lean: number; la: number; pinch: number; seed: number }
  private nextStump = 1
  /** The shapes as drawn: each eased toward where the wax would put it, so nothing pops (see `shapes`). */
  private readonly shown = new Map<string, Shown>()
  private order = 0
  /** The pool's depth as drawn, eased with the shapes. */
  private shownDepth = [0, 0]

  constructor(vessel: Vessel, seed = 7) {
    this.vessel = vessel
    this.total = volumeOf(vessel) * FLOW_SHARE
    this.random = rng(seed)
    this.pool = { vol: this.total, temp: BUD_AT - 0.05, depth: 0 }
    this.pool.depth = this.depthOf(this.pool.vol)
    this.shownDepth = [this.pool.depth, 0]
    this.nextBud = this.pickBud()
  }

  private pickBud() {
    const r = this.random
    return { size: r(), a: r() * Math.PI * 2, off: 0.15 + 0.4 * r(), lean: 0.5 * (0.25 + 0.75 * r()), la: (r() - 0.5) * 1.2, pinch: r(), seed: r() * 1000 }
  }

  /** Where the next column will rise: its own spot in the middle half, or across from a column already rising. */
  private budSpot() {
    const nb = this.nextBud, other = this.masses.find((m) => m.foot && m.into === undefined)
    let a = nb.a, off = nb.off * this.vessel.radius(0)
    const rf = radiusOf(this.total * (BUD_LEAST + (BUD_MOST - BUD_LEAST) * nb.size)) * FOOT
    if (other) { const c = other.foot!; a = Math.atan2(-c.z, -c.x) + (nb.a / Math.PI - 1) * 0.4; off = Math.max(off, rf * 0.9) }
    return { x: Math.cos(a) * off, z: Math.sin(a) * off, la: a + nb.la, rf }
  }

  /** Hands a drawn shape on to another key (turned end for end where `swap`), so one thing becoming another runs on smoothly. */
  private rename(from: string, to: string, swap = false) {
    const s = this.shown.get(from)
    if (!s) return
    this.shown.delete(from)
    if (swap && s.kind === 1) for (const v of [s.p, s.v]) {
      for (let i = 0; i < 3; i++) { const t = v[i]; v[i] = v[i + 3]; v[i + 3] = t }
      const t = v[6]; v[6] = v[7]; v[7] = t
    }
    this.shown.set(to, s)
  }

  private stump(s: Omit<Stump, 'id'>) { const id = this.nextStump++; this.stumps.push({ ...s, id }); return id }

  depthOf(vol: number) {
    let y = 0, left = vol
    const dy = this.vessel.height / 400
    while (left > 0 && y < this.vessel.height * 0.5) { const r = this.vessel.radius(y + dy / 2); left -= Math.PI * r * r * dy; y += dy }
    return y
  }

  /** The liquid's temperature at a height: warm only just over the bulb, cool above. */
  liquidAt(y: number) {
    const u = Math.max(0, y / this.vessel.height)
    const low = LIQUID_LOW + (LIQUID_FLOOR * this.knobs.heat - LIQUID_LOW) * Math.exp(-u / WARM_REACH)
    return low + (LIQUID_TOP - LIQUID_LOW) * Math.min(1, u)
  }

  /** Moves on by `seconds` of the page's time (times the pace), in whole ticks; a long gap is cut short. */
  advance(seconds: number) {
    this.carry += Math.min(seconds * this.knobs.pace, 0.5)
    while (this.carry >= FLOW_TICK) { this.step(); this.carry -= FLOW_TICK }
  }

  /** Runs `seconds` of its own time at once. */
  run(seconds: number) { for (let t = 0; t < seconds; t += FLOW_TICK) this.step() }

  byId(id: number) { return this.masses.find((m) => m.id === id) }

  /** A mass's radius across and along (upright): an egg taller than wide, squeezed taller where the glass is narrow. */
  radii(m: Mass): [along: number, across: number] {
    const r = radiusOf(m.vol)
    let s = m.foot ? 1.15 : 1.22
    const room = this.vessel.radius(Math.max(0, Math.min(this.vessel.height, m.y))) * 0.88
    const across0 = r / Math.sqrt(s)
    if (across0 > room) s = (r / room) ** 2
    return [r * s, r / Math.sqrt(s)]
  }

  /**
   * The highest a mass comes to rest: under the cap, and no higher than where the glass is still wide enough round it
   * (`NECK_ROOM`), so a big mass rests lower down the taper and two never fill the neck between them.
   */
  restAt(m: Mass) {
    const H = this.vessel.height, [along, across] = this.radii(m)
    let y = H - along * 0.95 - H * 0.025
    while (y > H * 0.3 && this.vessel.radius(y) * NECK_ROOM < across) y -= H * 0.005
    return y
  }

  /** The top of the pool where a point stands. */
  poolTop() { return this.pool.depth }

  step() {
    const dt = FLOW_TICK, H = this.vessel.height, heat = this.knobs.heat, pool = this.pool, r = this.random
    pool.temp = Math.min(0.95, pool.temp + dt * (POOL_HEAT * heat * (1.15 - pool.temp) - POOL_COOL * (pool.temp - LIQUID_LOW)))
    // a column rises out of the pool once it is warm enough, has wax to spare and has gathered itself since the last
    const spare = pool.vol - this.total * POOL_KEEPS
    const columns = this.masses.filter((m) => m.foot && m.into === undefined)
    if (columns.length < 2 && pool.temp > BUD_AT && this.time >= this.budAfter && spare > this.total * BUD_LEAST * 0.8) {
      const nb = this.nextBud, spot = this.budSpot()
      const full = Math.min(spare, this.total * (BUD_LEAST + (BUD_MOST - BUD_LEAST) * nb.size))
      const rf = radiusOf(full) * FOOT
      const vol = full * 0.25
      const m = this.add({ x: spot.x, y: pool.depth, z: spot.z, vx: 0, vy: 0, vz: 0, vol, temp: Math.min(1, pool.temp + 0.15), age: 0, seed: nb.seed })
      m.foot = { x: spot.x, z: spot.z, r: rf, pinch: H * (PINCH_LEAST + (PINCH_MOST - PINCH_LEAST) * nb.pinch), full, lx: Math.cos(spot.la) * nb.lean, lz: Math.sin(spot.la) * nb.lean, top: 0 }
      pool.vol -= vol
      pool.temp -= 0.08 + 0.05 * r()
      this.budAfter = this.time + (GAP + GAP_MORE * r()) / Math.max(0.3, heat)
      // the mound that gathered where it rises becomes its foot
      this.rename('mound:next', `foot:${m.id}`)
      this.nextBud = this.pickBud()
    }
    // heat
    for (const m of this.masses) {
      m.age += dt
      if (m.foot) { if (!m.foot.slump) m.temp += dt * 0.05 * (pool.temp + 0.1 - m.temp); continue }
      const rad = radiusOf(m.vol)
      const under = ease((m.y - this.restAt(m) + this.vessel.height * 0.08) / (this.vessel.height * 0.08))
      m.temp += dt * COOL * (1 + CAP_CHILL * under) * Math.min(4, COOL_R / Math.max(rad, 0.01)) * (this.liquidAt(m.y) - m.temp)
    }
    // where each wants to go
    const want = new Map<number, Vec3>()
    for (const m of this.masses) {
      if (m.into !== undefined) continue
      const [, across] = this.radii(m)
      let wx = 0, wy = 0, wz = 0
      if (m.foot) {
        const f = m.foot, h = m.y - pool.depth
        // fed by the pool while it is warm and joined
        if (m.temp > NEUTRAL) {
          const give = Math.min(f.full - m.vol, FEED * f.full * dt, pool.vol - this.total * POOL_KEEPS * 0.85)
          if (give > 0) { m.vol += give; pool.vol -= give }
        }
        if (m.temp > NEUTRAL) {
          // it climbs quicker as its head fills, leaning as it goes
          wy = CLIMB * H * heat * (0.45 + 0.8 * (m.vol / f.full))
          const tx = f.x + f.lx * h, tz = f.z + f.lz * h
          wx = (tx - m.x) * 1.5; wz = (tz - m.z) * 1.5
        } else {
          // cooled past neutral by what joined it, it slumps back down onto its foot
          wy = -SINK * H * 0.7
          wx = (f.x - m.x) * 1.2; wz = (f.z - m.z) * 1.2
        }
        f.top = Math.max(f.top, h)
      } else {
        const d = m.temp - NEUTRAL, s = Math.tanh(d / SWAY)
        const size = Math.max(0.75, Math.min(1.3, radiusOf(m.vol) / COOL_R))
        wy = (s > 0 ? RISE : SINK) * H * s * Math.sqrt(size)
        const pull = s > 0 ? CENTER_RISE : CENTER_SINK
        wx = -m.x * pull; wz = -m.z * pull
      }
      // the cap and the glass are met softly
      const top = this.restAt(m)
      if (wy > 0) wy = Math.min(wy, Math.max(0, top - m.y) / ARRIVE)
      const R = Math.max(across * 0.2, this.vessel.radius(Math.max(0, m.y)) - across * 0.95), out = Math.hypot(m.x, m.z)
      if (out > 1e-6) { const vr = (wx * m.x + wz * m.z) / out, most = Math.max(0, R - out) / 0.8; if (vr > most) { wx -= ((vr - most) * m.x) / out; wz -= ((vr - most) * m.z) / out } }
      want.set(m.id, [wx, wy, wz])
    }
    // joined masses: those parting draw apart along the line between them; the rest go as one
    for (const b of this.bonds) {
      const a = this.byId(b.a), c = this.byId(b.b)
      if (!a || !c) continue
      const wa = want.get(a.id), wc = want.get(c.id)
      if (!wa || !wc) continue
      b.age += dt
      // two that will not run together hang joined a moment, then part once each wants its own way
      if (b.part && b.parting === undefined && b.age > b.after && Math.hypot(wa[0] - wc[0], wa[1] - wc[1], wa[2] - wc[2]) > DIFFER * H) {
        b.parting = b.age
        b.d0 = Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z)
        // the waist pinches once they have drawn well apart, and their skins are clear of each other
        b.far = Math.max(b.d0 * PART_FAR, b.d0 - this.gap(a, c) + CLEAR * H)
      }
      if (b.parting !== undefined) {
        const dx = c.x - a.x, dy = c.y - a.y, dz = c.z - a.z, d = Math.hypot(dx, dy, dz) || 1e-6, s = PART_SPEED * H * Math.min(1, (b.age - b.parting) / 0.8)
        // each keeps its own way, and they draw apart along their line
        const ka = c.vol / (a.vol + c.vol)
        wa[0] -= (dx / d) * s * ka; wa[1] -= (dy / d) * s * ka; wa[2] -= (dz / d) * s * ka
        wc[0] += (dx / d) * s * (1 - ka); wc[1] += (dy / d) * s * (1 - ka); wc[2] += (dz / d) * s * (1 - ka)
      } else {
        // as one: the speed their joined warmth gives them, weighed by volume (a column holds its partner up)
        const ka = a.foot ? 1 : c.foot ? 0 : a.vol / (a.vol + c.vol)
        for (let i = 0; i < 3; i++) { const v = wa[i] * ka + wc[i] * (1 - ka); wa[i] = v; wc[i] = v }
        // the smaller is drawn toward the larger as it runs in
      }
    }
    // every speed eases toward the one it wants, no faster than the steepest change
    const toward = 1 - Math.exp(-dt / CREEP), most = STEEPEST * H * dt
    for (const m of this.masses) {
      const w = want.get(m.id)
      if (!w) continue
      let ax = (w[0] - m.vx) * toward, ay = (w[1] - m.vy) * toward, az = (w[2] - m.vz) * toward
      // slowing down is gentler still than speeding up, so a mass that turns about does so over a second or more
      const k = Math.hypot(ax, ay, az), slowing = ax * m.vx + ay * m.vy + az * m.vz < 0, cap = slowing ? most * TURN : most
      if (k > cap) { ax *= cap / k; ay *= cap / k; az *= cap / k }
      m.vx += ax; m.vy += ay; m.vz += az
      m.x += m.vx * dt; m.y += m.vy * dt; m.z += m.vz * dt
      // it comes to rest under the cap well before it reaches it; squeezed taller there, it settles a little lower
      const [along] = this.radii(m)
      m.y = Math.min(m.y, H - along * 0.95, this.restAt(m) + H * 0.03)
      // kept in the glass
      const [, across] = this.radii(m), R = Math.max(across * 0.2, this.vessel.radius(Math.max(0, m.y)) - across * 0.9), out = Math.hypot(m.x, m.z)
      if (out > R) { m.x *= R / out; m.z *= R / out }
      m.y = Math.max(m.y, pool.depth)
    }
    // a column stood tall enough pinches off: its head goes on free, its stump sinks back, maybe a satellite between
    for (const m of [...this.masses]) {
      const f = m.foot
      if (!f || m.into !== undefined) continue
      const h = m.y - pool.depth
      if (m.temp > NEUTRAL && h >= f.pinch) {
        const n = this.neck(m)
        m.foot = undefined
        this.events.buds++
        const up = Math.hypot(n.x - f.x, n.y - pool.depth, n.z - f.z) || 1e-6
        const sid = this.stump({ mass: -1, x: f.x, z: f.z, height: up, r: f.r * 0.7, dx: (n.x - f.x) / up, dy: (n.y - pool.depth) / up, dz: (n.z - f.z) / up, age: 0, life: STUMP_LIFE })
        const [along] = this.radii(m)
        const tid = this.stump({ mass: m.id, x: 0, z: 0, height: Math.max(0, m.y - along * 0.5 - n.y) * 0.8 + along * 0.2, r: radiusOf(m.vol) * 0.32, dx: 0, dy: -1, dz: 0, age: 0, life: TAIL_LIFE })
        // the stem's lower half sinks back as the stump, its upper half draws up into the head as a tail
        this.rename(`stem0:${m.id}`, `stump:${sid}`)
        this.rename(`foot:${m.id}`, `mound:${sid}`)
        this.rename(`stem1:${m.id}`, `tail:${tid}`, true)
        if (r() < SATELLITE_CHANCE) {
          const vol = Math.min(this.total * SATELLITE, m.vol * 0.08)
          m.vol -= vol
          this.add({ x: n.x, y: n.y, z: n.z, vx: 0, vy: -0.01, vz: 0, vol, temp: NEUTRAL - 0.12, age: 0, seed: r() * 1000 })
          this.events.satellites++
        }
      }
      // a column slumped back down onto its foot runs into the pool
      else if (m.temp <= NEUTRAL && h < radiusOf(m.vol) * 0.9) { this.startRun(m, -1); this.events.slumped++ }
    }
    // free masses that touch join at once; one that touches a column joins its head
    for (let i = 0; i < this.masses.length; i++) for (let j = i + 1; j < this.masses.length; j++) {
      const a = this.masses[i], c = this.masses[j]
      if (a.into !== undefined || c.into !== undefined) continue
      if (this.bonds.some((b) => (b.a === a.id && b.b === c.id) || (b.a === c.id && b.b === a.id))) continue
      const key = a.id < c.id ? `${a.id}:${c.id}` : `${c.id}:${a.id}`
      if ((this.apart.get(key) ?? 0) > this.time) continue
      const d = this.gap(a, c)
      if (d > 0) continue
      this.join(a, c)
    }
    for (const [k, until] of this.apart) if (until <= this.time) this.apart.delete(k)
    // joined: the waist widens; then the smaller runs in, or they draw apart until the waist pinches
    for (const b of [...this.bonds]) {
      const k = this.bonds.indexOf(b), a = this.byId(b.a), c = this.byId(b.b)
      if (k < 0) continue
      if (!a || !c || a.into !== undefined || c.into !== undefined) { this.bonds.splice(k, 1); continue }
      // their warmth evens out through the waist
      const share = Math.min(1, dt * 0.4 * ease(b.age / FUSE))
      const mean = (a.temp * a.vol + c.temp * c.vol) / (a.vol + c.vol)
      if (!b.part) { if (!a.foot) a.temp += (mean - a.temp) * share; if (!c.foot) c.temp += (mean - c.temp) * share }
      if (b.part) {
        const d = Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z)
        if (b.parting !== undefined && d > b.far!) {
          this.bonds.splice(k, 1)
          this.events.parts++
          const key = a.id < c.id ? `${a.id}:${c.id}` : `${c.id}:${a.id}`
          this.apart.set(key, this.time + 2)
          const ux = (c.x - a.x) / d, uy = (c.y - a.y) / d, uz = (c.z - a.z) / d, gap = d * 0.25
          const ta = this.stump({ mass: a.id, x: 0, z: 0, height: gap, r: radiusOf(a.vol) * 0.25, dx: ux, dy: uy, dz: uz, age: 0, life: TAIL_LIFE })
          const tc = this.stump({ mass: c.id, x: 0, z: 0, height: gap, r: radiusOf(c.vol) * 0.25, dx: -ux, dy: -uy, dz: -uz, age: 0, life: TAIL_LIFE })
          // each half of the waist draws back into its own mass
          const [lo, hi] = a.id < c.id ? [ta, tc] : [tc, ta]
          this.rename(`w0:${pairKey(a, c)}`, `tail:${lo}`)
          this.rename(`w1:${pairKey(a, c)}`, `tail:${hi}`)
        }
      } else if (b.age > FUSE * 0.8) {
        // the smaller runs into the larger (a column's head always takes what joins it)
        const [small, big] = a.foot ? [c, a] : c.foot ? [a, c] : a.vol < c.vol ? [a, c] : [c, a]
        // (unless, grown meanwhile, the two would make one too big: then they only hang together)
        if (!big.foot && small.vol + big.vol > this.total * MERGE_MOST) { b.part = true; continue }
        this.bonds.splice(k, 1)
        this.startRun(small, big.id)
      }
    }
    // a free mass that comes down onto the pool runs into it
    for (const m of this.masses) {
      if (m.into !== undefined || m.foot || m.vy > 0.002 * H) continue
      const [along] = this.radii(m)
      if (m.y - along * 0.85 > pool.depth) continue
      this.startRun(m, -1)
    }
    // running in: the waist widens, the smaller is drawn into the larger and its wax flows across
    for (const m of [...this.masses]) {
      if (m.into === undefined) continue
      const host = m.into >= 0 ? this.byId(m.into) : undefined
      if (m.into >= 0 && !host) { m.into = -1 }
      const was = ease(m.run)
      m.run = Math.min(1, m.run + dt / m.takes)
      const now = ease(m.run), give = Math.min(m.vol, m.from * (now - was))
      m.vol -= give
      const w = Math.min(1, (dt * 2.5) / m.takes)
      if (host) {
        host.temp = (host.temp * host.vol + m.temp * give) / (host.vol + give)
        // a column that takes in a falling mass much over its own head's share slumps back with it
        if (host.foot && m.temp < NEUTRAL && (m.from > host.vol * SLUMP_SHARE || host.vol > this.total * MERGE_MOST)) { host.temp = Math.min(host.temp, NEUTRAL - 0.04); host.foot.slump = true }
        host.vol += give
        if (host.foot) host.foot.full = Math.max(host.foot.full, host.vol)
        m.x += (host.x - m.x) * w; m.y += (host.y - m.y) * w; m.z += (host.z - m.z) * w
        m.vx = host.vx; m.vy = host.vy; m.vz = host.vz
      } else {
        pool.temp = (pool.temp * pool.vol + m.temp * give) / (pool.vol + give)
        pool.vol += give
        m.vx *= 1 - w; m.vz *= 1 - w; m.vy = 0
        m.y += (pool.depth - radiusOf(m.vol) * 0.3 - m.y) * w
      }
      if (m.run >= 1) {
        if (host) host.vol += m.vol; else pool.vol += m.vol
        m.vol = 0
        if (m.foot) {
          const sid = this.stump({ mass: -1, x: m.foot.x, z: m.foot.z, height: m.foot.r * 0.3, r: m.foot.r * 0.6, dx: 0, dy: 1, dz: 0, age: 0, life: STUMP_LIFE })
          this.rename(`stem0:${m.id}`, `stump:${sid}`)
          this.rename(`foot:${m.id}`, `mound:${sid}`)
        }
        this.remove(m)
        if (host) this.events.merges++; else this.events.landed++
      }
    }
    pool.depth = this.depthOf(pool.vol)
    for (let k = this.stumps.length - 1; k >= 0; k--) {
      const s = this.stumps[k]
      s.age += dt
      if (s.age >= s.life || (s.mass >= 0 && !this.byId(s.mass))) this.stumps.splice(k, 1)
    }
    this.showStep(dt)
    this.time += dt
  }

  /** Where a column's neck is narrowest: just over halfway from its foot to its head, leaning as it does. */
  neck(m: Mass): { x: number; y: number; z: number } {
    const f = m.foot!, base = this.pool.depth, u = 0.5
    return { x: f.x + (m.x - f.x) * u, y: base + (m.y - base) * u, z: f.z + (m.z - f.z) * u }
  }

  /** How wide a column's neck is: as thick as the head for most of its climb, thinning to a thread only near its pinch. */
  neckRadius(m: Mass) {
    const f = m.foot!, h = m.y - this.pool.depth
    const k = Math.max(0, Math.min(1, h / f.pinch))
    const [, across] = this.radii(m)
    return Math.max(0.004, across * 0.78 * Math.sqrt(Math.max(0, 1 - k ** 4)))
  }

  /** How far apart two masses' skins are (negative where they touch), a column by its head and stem. */
  gap(a: Mass, c: Mass) {
    const ra = this.radii(a), rc = this.radii(c)
    // ellipsoids as balls of their mean radius, which errs a little toward joining
    const mean = (q: [number, number]) => (q[0] + q[1] * 2) / 3
    let d = Math.hypot(c.x - a.x, (c.y - a.y) * 0.9, c.z - a.z) - mean(ra) - mean(rc)
    for (const [col, o] of [[a, c], [c, a]] as const) {
      if (!col.foot) continue
      const n = this.neck(col), nr = this.neckRadius(col)
      d = Math.min(d, segment(o, [col.foot.x, this.pool.depth, col.foot.z], [n.x, n.y, n.z], col.foot.r * 0.8, nr) - mean(this.radii(o)))
      d = Math.min(d, segment(o, [n.x, n.y, n.z], [col.x, col.y, col.z], nr, this.radii(col)[1] * 0.75) - mean(this.radii(o)))
    }
    return d
  }

  private join(a: Mass, c: Mass) {
    this.events.joins++
    const small = Math.min(a.vol, c.vol) / Math.max(a.vol, c.vol)
    // one rising past one sinking, both big, hang joined a moment and draw apart again; anything else runs together
    const rising = (m: Mass) => m.foot ? m.temp > NEUTRAL : m.vy > 0.004 * this.vessel.height && m.temp > NEUTRAL
    const sinking = (m: Mass) => !m.foot && m.temp < NEUTRAL - 0.02
    const big = a.vol + c.vol > this.total * MERGE_MOST && Math.min(a.vol, c.vol) > this.total * 0.03
    const part = !a.foot && !c.foot && (big || (small > PART_SHARE && ((rising(a) && sinking(c)) || (rising(c) && sinking(a))) && Math.min(a.vol, c.vol) > this.total * 0.05))
    this.bonds.push({ a: a.id, b: c.id, age: 0, part, after: HOLD + HOLD_MORE * this.random(), d0: Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z) })
  }

  private startRun(m: Mass, into: number) {
    m.into = into
    m.run = 0
    m.from = m.vol
    m.takes = RUN * Math.max(0.5, Math.min(1.6, radiusOf(m.vol) / COOL_R))
    for (let q = this.bonds.length - 1; q >= 0; q--) if (this.bonds[q].a === m.id || this.bonds[q].b === m.id) this.bonds.splice(q, 1)
  }

  private add(m: Omit<Mass, 'id' | 'run' | 'from' | 'takes' | 'into' | 'foot'>): Mass {
    const made: Mass = { ...m, into: undefined, foot: undefined, run: 0, from: 0, takes: 0, id: this.next++ }
    this.masses.push(made)
    return made
  }

  private remove(m: Mass) {
    const k = this.masses.indexOf(m)
    if (k >= 0) this.masses.splice(k, 1)
    for (let q = this.bonds.length - 1; q >= 0; q--) if (this.bonds[q].a === m.id || this.bonds[q].b === m.id) this.bonds.splice(q, 1)
    for (const o of this.masses) if (o.into === m.id) o.into = m.into ?? -1
  }

  /** All the wax's volume: the pool's and every mass's (it never changes). */
  volume() { return this.pool.vol + this.masses.reduce((s, m) => s + m.vol, 0) }

  /** Masses up in the liquid: free ones clear of the pool, and columns standing tall. */
  afloat() { return this.masses.filter((m) => m.into === undefined && m.vol > this.total * 0.02 && (m.foot ? false : m.y - this.radii(m)[0] * 0.5 > this.pool.depth)).length }

  /** How heavy a mass is falling: its pear's tail, a share of its length, by its speed. */
  pearOf(m: Mass) { return m.foot || m.vy >= 0 ? 0 : Math.min(1, (-m.vy / (SINK * this.vessel.height)) * PEAR) }

  /**
   * Where the wax would put every shape it is drawn as, this moment: each keyed by what it is (a mass's egg `m:<id>`,
   * a column's foot, stems and head, the two halves of a waist `w0:`/`w1:` by pair, stumps, tails, mounds), so a shape
   * that becomes another runs on under the same key.
   */
  private targets(): Target[] {
    const out: Target[] = []
    const pool = this.pool, depth = pool.depth
    const egg = (key: string, c: Vec3, along: number, across: number, k: number, heat: number, seed: number) =>
      out.push({ key, kind: 0, p: [c[0], c[1], c[2], 0, 1, 0, along, across, k, heat], seed })
    const tube = (key: string, a: Vec3, b: Vec3, ra: number, rb: number, k: number, heat: number) =>
      out.push({ key, kind: 1, p: [a[0], a[1], a[2], b[0], b[1], b[2], ra, rb, k, heat], seed: 0 })
    const at = (m: Mass): Vec3 => [m.x, m.y, m.z]
    // the next column's mound swells where it will rise, as the pool warms toward it and its time comes
    {
      const spot = this.budSpot(), columns = this.masses.filter((m) => m.foot && m.into === undefined).length
      const warm = ease((pool.temp - (BUD_AT - 0.08)) / 0.08), soon = ease(1 - (this.budAfter - this.time) / 2.5)
      const ready = columns < 2 ? warm * soon : 0
      if (ready > 0.01) egg('mound:next', [spot.x, depth, spot.z], spot.rf * 0.3 * ready, spot.rf * (0.55 + 0.35 * ready), spot.rf * 0.8 * ready, heatShown(pool.temp), this.nextBud.seed)
    }
    for (const m of this.masses) {
      const [along, across] = this.radii(m), heat = heatShown(m.temp)
      if (m.foot) {
        // the column: a mound of a foot, a stem narrowing to its neck, widening again into its head (shrinking away as it slumps in)
        const f = m.foot, n = this.neck(m), nr = this.neckRadius(m), base: Vec3 = [f.x, depth, f.z], left = m.into === undefined ? 1 : 1 - ease(m.run)
        const swell = Math.min(1, (m.y - depth) / (f.r * 2))
        egg(`foot:${m.id}`, base, f.r * (0.35 + 0.35 * swell) * left, f.r * (0.5 + 0.5 * left), f.r * 0.7, heatShown(pool.temp), m.seed * 1.7)
        const lo: Vec3 = [f.x + (n.x - f.x) * left, depth + (n.y - depth) * left, f.z + (n.z - f.z) * left]
        const hi: Vec3 = [m.x + (n.x - m.x) * left, m.y + (n.y - m.y) * left, m.z + (n.z - m.z) * left]
        tube(`stem0:${m.id}`, base, lo, f.r * 0.8 * left, nr * left, Math.max(nr, f.r * 0.3) * 0.9 * left, heat)
        tube(`stem1:${m.id}`, hi, at(m), nr * left, across * 0.72 * left, Math.max(nr, across * 0.3) * 0.9 * left, heat)
        egg(`m:${m.id}`, at(m), along, across, Math.max(nr, across * 0.25), heat, m.seed)
        continue
      }
      if (m.into !== undefined) {
        // running in: it shrinks into what it joins, through a waist that has opened all the way
        const k = Math.max(across, 0.01) * (0.6 + 0.8 * ease(m.run))
        egg(`m:${m.id}`, at(m), along, across, k, heat, m.seed)
        const host = m.into >= 0 ? this.byId(m.into) : undefined
        if (host) {
          const hr = this.radii(host)[1], mid: Vec3 = [(m.x + host.x) / 2, (m.y + host.y) / 2, (m.z + host.z) / 2], w = (across * 0.8 + hr * 0.7) / 2
          const [lo, hi, rlo, rhi] = m.id < host.id ? [m, host, across * 0.8, hr * 0.7] : [host, m, hr * 0.7, across * 0.8]
          tube(`w0:${pairKey(m, host)}`, at(lo), mid, rlo, w, k, heat)
          tube(`w1:${pairKey(m, host)}`, at(hi), mid, rhi, w, k, heat)
        } else tube(`land:${m.id}`, at(m), [m.x, depth - across * 0.3, m.z], across * 0.8, across * 0.9, k, heat)
        continue
      }
      // a free mass: an egg rising, a pear sinking (its narrow end drawn up behind it, growing as it gathers speed)
      const pear = this.pearOf(m)
      const joined = this.bonds.some((b) => b.a === m.id || b.b === m.id)
      egg(`m:${m.id}`, [m.x, m.y - along * 0.12 * pear, m.z], along * (1 - 0.08 * pear), across * (1 + 0.04 * pear), across * (joined ? 0.7 : 0.35), heat, m.seed)
      if (pear > 0.01) {
        const g = ease(pear / 0.35)
        tube(`pear:${m.id}`, [m.x, m.y + along * 0.1, m.z], [m.x - m.vx * 2, m.y + along * (0.45 + 0.4 * pear), m.z - m.vz * 2], across * 0.78 * g, across * (0.62 - 0.12 * pear) * g, across * 0.6 * g, heat)
      }
    }
    // waists between joined masses: they meet, and the neck between them widens quickly and then more slowly, as surface
    // tension pulls two drops into one; one held from running together opens nearly to its full width, so no crease shows
    for (const b of this.bonds) {
      const a = this.byId(b.a), c = this.byId(b.b)
      if (!a || !c) continue
      const [lo, hi] = a.id < c.id ? [a, c] : [c, a]
      const rl = this.radii(lo)[1], rh = this.radii(hi)[1], held = b.part
      const d = Math.hypot(c.x - a.x, c.y - a.y, c.z - a.z)
      let w = Math.min(rl, rh) * (held ? HELD_WAIST : WAIST) * Math.sqrt(1 - Math.exp(-b.age / NECK))
      if (b.parting !== undefined) w *= Math.sqrt(Math.max(0, 1 - (d - b.d0) / Math.max(1e-6, b.far! - b.d0)))
      const mid: Vec3 = [(a.x + c.x) / 2, (a.y + c.y) / 2, (a.z + c.z) / 2], heat = heatShown((a.temp + c.temp) / 2)
      const k = Math.max(w * (held ? 2.2 : 1.6), 0.006)
      tube(`w0:${pairKey(a, c)}`, at(lo), mid, rl * 0.7, w, k, heat)
      tube(`w1:${pairKey(a, c)}`, at(hi), mid, rh * 0.7, w, k, heat)
    }
    // stumps sinking back into the pool, and tails drawing back into their masses
    for (const s of this.stumps) {
      const u = Math.min(1, s.age / s.life), left = s.mass < 0 ? (1 - u) ** 1.6 : 1 - ease(u)
      const len = s.height * left, rr = s.r * (0.5 + 0.5 * left)
      if (s.mass < 0) {
        // a soft mound on the pool, and the stem's lower half sinking into it
        const base: Vec3 = [s.x, depth, s.z]
        tube(`stump:${s.id}`, base, [s.x + s.dx * len, depth + s.dy * len, s.z + s.dz * len], rr * 1.4, rr * 0.6, rr * 1.4, heatShown(pool.temp))
        egg(`mound:${s.id}`, base, rr * 0.9 * left + rr * 0.25 * (1 - u), rr * 1.6, rr * 1.2, heatShown(pool.temp), s.id * 3.1)
      } else {
        const m = this.byId(s.mass)
        if (!m) continue
        const [along, across] = this.radii(m), from = Math.abs(s.dy) > 0.9 ? along : across
        const a: Vec3 = [m.x + s.dx * from * 0.6, m.y + s.dy * from * 0.6, m.z + s.dz * from * 0.6]
        tube(`tail:${s.id}`, a, [a[0] + s.dx * len, a[1] + s.dy * len, a[2] + s.dz * len], rr, rr * 0.35, rr * 1.2, heatShown(m.temp))
      }
    }
    return out
  }

  /**
   * Moves every drawn shape on by a tick toward where the wax would put it now: each number on a critically damped
   * spring (`SHOW_RATE`), so its place and its speed both run on smoothly whatever the wax did in a tick. A shape that
   * is new grows from nothing where it is wanted (a tube from its first end); one no longer wanted shrinks to nothing.
   */
  private showStep(dt: number) {
    const w = SHOW_RATE, seen = new Set<string>()
    const depth = this.shownDepth
    depth[1] += (w * w * (this.pool.depth - depth[0]) - 2 * w * depth[1]) * dt
    depth[0] += depth[1] * dt
    const move = (s: Shown, p: ArrayLike<number>) => {
      for (let i = 0; i < 10; i++) { s.v[i] += (w * w * (p[i] - s.p[i]) - 2 * w * s.v[i]) * dt; s.p[i] += s.v[i] * dt }
    }
    for (const t of this.targets()) {
      seen.add(t.key)
      let s = this.shown.get(t.key)
      if (!s) {
        const p = Float64Array.from(t.p)
        p[6] = p[7] = p[8] = 0
        if (t.kind === 1) { p[3] = p[0]; p[4] = p[1]; p[5] = p[2] }
        s = { kind: t.kind, p, v: new Float64Array(10), seed: t.seed, order: this.order++ }
        this.shown.set(t.key, s)
      }
      s.seed = t.seed
      move(s, t.p)
    }
    for (const [key, s] of this.shown) {
      if (seen.has(key)) continue
      // shrinking to nothing, a tube also draws its far end back to its first, so no thread is left
      const p = Float64Array.from(s.p)
      p[6] = p[7] = p[8] = 0
      if (s.kind === 1) {
        p[3] = p[0]; p[4] = p[1]; p[5] = p[2]
        // (keeping its girth until it is short)
        const left = Math.hypot(s.p[3] - s.p[0], s.p[4] - s.p[1], s.p[5] - s.p[2]) / 0.012
        if (left > 1) { p[6] = s.p[6] * (1 - 1 / left); p[7] = s.p[7] * (1 - 1 / left); p[8] = s.p[8] * (1 - 1 / left) }
      }
      move(s, p)
      if (Math.max(s.p[6], s.p[7]) < SHOWN_LEAST && s.p[8] < SHOWN_LEAST && (s.kind === 0 || length(s) < 0.003)) this.shown.delete(key)
    }
  }

  /** The pool's depth as drawn (eased with the shapes). */
  poolShown() { return this.shownDepth[0] }

  /** The wax as melt shapes (pixel/melt.ts), at a moment of the page's clock (the wobble's), with heats as the melt takes them. */
  shapes(seconds: number): { shapes: Float32Array; count: number } {
    const shapes = new Float32Array(MAX_MELT_SHAPES * MELT_FLOATS)
    // the biggest when there are more than the melt takes, always in the order each first showed, so a join never changes
    let list = [...this.shown.values()].filter((s) => Math.max(s.p[6], s.p[7]) >= SHOWN_LEAST || (s.kind === 1 && length(s) > 0.003))
    if (list.length > MAX_MELT_SHAPES) list = list.sort((a, b) => Math.max(b.p[6], b.p[7]) - Math.max(a.p[6], a.p[7])).slice(0, MAX_MELT_SHAPES)
    list.sort((a, b) => a.order - b.order)
    let count = 0
    for (const s of list) {
      const p = s.p, o = count++ * MELT_FLOATS
      if (s.kind === 0) {
        const u = Math.hypot(p[3], p[4], p[5]) || 1
        shapes.set([p[0], p[1], p[2], 0, p[3] / u, p[4] / u, p[5] / u, Math.max(p[6], 1e-5), Math.max(p[7], 1e-5), Math.max(0, p[8]), clamp01(p[9]), s.seed + seconds * 0.35 * Math.PI * 2], o)
      } else {
        // a thread too thin to draw keeps the thinnest girth that is drawn until it has drawn back short
        const thin = Math.max(p[6], p[7]) < SHOWN_LEAST ? SHOWN_LEAST : 0
        shapes.set([p[0], p[1], p[2], 1, p[3], p[4], p[5], Math.max(thin, p[6]), Math.max(thin, p[7]), Math.max(0, p[8]), clamp01(p[9]), 0], o)
      }
    }
    return { shapes, count }
  }
}

/** A shape where the wax would put it, keyed by what it is (`WaxFlow.targets`). */
interface Target { key: string; kind: 0 | 1; p: number[]; seed: number }
/** A shape as drawn: its ten numbers (see `MELT_FLOATS`, less the kind and the wobble) and how fast each is changing. */
interface Shown { kind: 0 | 1; p: Float64Array; v: Float64Array; seed: number; order: number }

const pairKey = (a: Mass, c: Mass) => (a.id < c.id ? `${a.id}:${c.id}` : `${c.id}:${a.id}`)
const length = (s: Shown) => Math.hypot(s.p[3] - s.p[0], s.p[4] - s.p[1], s.p[5] - s.p[2])
const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
/** The heat the melt is given for a temperature: wax glows by its warmth, but even cooled high up it is never dull. */
const heatShown = (t: number) => SHOWN_HEAT[0] + SHOWN_HEAT[1] * clamp01((t - 0.3) / 0.6)

/** Eases 0 to 1 slowly at both ends. */
export const ease = (t: number) => { const u = Math.max(0, Math.min(1, t)); return u * u * (3 - 2 * u) }

/** Distance from a mass's middle to a tapered tube from `a` (radius `ra`) to `b` (radius `rb`). */
function segment(p: { x: number; y: number; z: number }, a: Vec3, b: Vec3, ra: number, rb: number) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], len2 = bx * bx + by * by + bz * bz
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((p.x - a[0]) * bx + (p.y - a[1]) * by + (p.z - a[2]) * bz) / len2)) : 0
  return Math.hypot(p.x - a[0] - bx * t, p.y - a[1] - by * t, p.z - a[2] - bz * t) - (ra + (rb - ra) * t)
}
