/**
 * Rain and snow, simulated: every drop and flake is a particle in the air over a scene, stepped by the clock. The air
 * moves (the wind of the moment, weaker near the ground, and slow swirls that wander through it), and what falls is
 * dragged toward the air's own speed plus the speed it falls at in still air: a raindrop is heavy, falls fast and
 * answers the air slowly, so gusts lean it; a flake is light, falls slowly and goes where the air goes, so it drifts
 * and swirls, and tumbles a little by itself. Each is flown until it meets something (`solid`, the scene's own shapes)
 * or the bottom of its box: a raindrop bursts there into a few droplets that hop and fall back, and its landing is
 * reported (`landed`, for rings on water); a flake is simply gone (snow lying is the cover's). So rain stops at a roof
 * and falls past its eaves, with none of that written in. Then it comes in again at the top, from under a cloud where
 * the air is told where the clouds are (`under`).
 *
 * It is stepped, not a function of the time. Where a loop must join (an export, a frame drawn on demand) `FallLoop`
 * runs it once through a loop with everything that drives it repeating once a loop, and lays the run past the loop's
 * end over its start. Pure: no drawing here (the pixel renderer draws the rows `write` gives).
 */

/** The most drops, flakes and splash droplets, and the numbers `write` gives each. */
export const RAIN_DROPS = 900, SNOW_FLAKES = 1100, SPLASHES = 360, FALL_FLOATS = 8
/** What a row is: a raindrop (a streak), a flake or a splash droplet. */
export const FALL_KIND = { rain: 0, snow: 1, splash: 2 } as const

/** The air a fall is in: its box, and what stands in it. */
export interface FallAir {
  /** The box it falls through: the corner it starts from and its size. */
  min: [number, number, number]
  span: [number, number, number]
  /** How far a point is from the nearest thing, negative inside one; left out, nothing stands in the box. */
  solid?: (x: number, y: number, z: number) => number
  /**
   * Whether there is cloud over a spot to fall from; left out, it falls from everywhere. Asked each time a drop or flake
   * comes in, so it may answer by the clouds of the moment.
   */
  under?: (x: number, z: number, t: number) => boolean
  seed?: number
  /**
   * A loop in seconds that everything the air does by itself repeats in (its swirls, the flakes' tumbling): each beat
   * is moved to the nearest whole number of times a loop. Left out, they keep their own beats.
   */
  loop?: number
}

/** The weather of the moment: how much rain and snow falls (0 to 1 each) and the wind, as how far sideways it carries rain a unit of its fall, along x and z. */
export interface FallNow { rain: number; snow: number; wind: [number, number] }

/** How fast rain and snow fall in still air (box heights a second), and how long each takes to take up the air's speed (seconds). */
const RAIN_SPEED = 1.5, SNOW_SPEED = 0.2, RAIN_TAKES = 0.35, SNOW_TAKES = 0.12
/** How long a raindrop's streak is (seconds of its flight), how long a splash droplet lives, and how hard it is thrown (box heights a second). */
const STREAK = 0.028, SPLASH_LIFE = 0.22, SPLASH_THROW = 0.22
/** The swirls in the air: their speed beside a flake's fall, and how much more of them a wind brings. */
const SWIRL = 0.5, SWIRL_WIND = 0.35
/** Tries at finding cloud to fall from. */
const UNDER_TRIES = 10

export class Fall {
  /** Where raindrops came down in the last step: x, y, z each. Read it after `step`. */
  readonly landed: number[] = []
  private readonly air: FallAir
  private readonly n = RAIN_DROPS + SNOW_FLAKES + SPLASHES
  private readonly p: Float32Array
  private readonly v: Float32Array
  /** A splash droplet's seconds left; a drop's or flake's own number between 0 and 1. */
  private readonly own: Float32Array
  private readonly on: Uint8Array
  private splash = 0
  private clock = 0
  private state: number
  /** The air's beats (radians a second): the three swirls, then a flake's tumble as a share of its own. */
  private readonly beats: number[]

  constructor(air: FallAir) {
    this.air = air
    this.p = new Float32Array(this.n * 3)
    this.v = new Float32Array(this.n * 3)
    this.own = new Float32Array(this.n)
    this.on = new Uint8Array(this.n)
    this.state = (air.seed ?? 1) * 2654435761 >>> 0 || 1
    for (let i = 0; i < RAIN_DROPS + SNOW_FLAKES; i++) this.own[i] = this.random()
    this.beats = [0.7, 0.53, 0.9].map((w) => this.beat(w))
  }

  /** A beat (radians a second) moved to a whole number of times the loop, where there is one. */
  private beat(w: number) {
    const loop = this.air.loop
    if (!loop) return w
    const turn = 6.2831853 / loop
    return Math.max(1, Math.round(w / turn)) * turn
  }

  private random() {
    let s = this.state
    s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0
    this.state = s
    return s / 4294967296
  }

  /** Puts particle `i` at the top of the box (or anywhere down it, for one that is only now wanted), falling as it does in still air. */
  private enter(i: number, snow: boolean, anywhere: boolean) {
    const { min, span, under } = this.air, o = i * 3
    // from under a cloud, where there are clouds: a few tries at finding one (under a thin sky the last try stands)
    for (let k = 0; k < (under ? UNDER_TRIES : 1); k++) {
      this.p[o] = min[0] + this.random() * span[0]
      this.p[o + 2] = min[2] + this.random() * span[2]
      if (!under || under(this.p[o], this.p[o + 2], this.clock)) break
    }
    this.p[o + 1] = min[1] + span[1] * (anywhere ? this.random() : 1 + 0.08 * this.random())
    this.v[o] = 0; this.v[o + 1] = -(snow ? SNOW_SPEED : RAIN_SPEED) * span[1]; this.v[o + 2] = 0
    // (one put down inside something starts again from the top)
    if (anywhere && this.air.solid && this.air.solid(this.p[o], this.p[o + 1], this.p[o + 2]) < 0) this.p[o + 1] = min[1] + span[1]
  }

  /** The air's speed at a place: the wind, less of it near the ground, and the swirls. */
  private airAt(x: number, y: number, z: number, wind: [number, number], strength: number, out: Float32Array) {
    const { min, span } = this.air, H = span[1], t = this.clock
    const high = Math.min(1, Math.max(0, (y - min[1]) / H)), lee = 0.45 + 0.55 * Math.sqrt(high)
    const k = 6.2831853 / H, a = strength * H
    // three slow waves, each across the others, so the air turns without gathering much
    const [w1, w2, w3] = this.beats
    const s1 = Math.sin(k * (0.9 * z + 0.4 * y) + w1 * t), s2 = Math.sin(k * (1.3 * x - 0.5 * y) + w2 * t + 1.7), s3 = Math.sin(k * (0.7 * x + 1.1 * z) + w3 * t + 4.1)
    out[0] = wind[0] * lee + a * (s1 + 0.5 * s3)
    out[1] = a * 0.35 * (s2 - s3)
    out[2] = wind[1] * lee + a * (s2 + 0.5 * s1)
  }

  /** Moves everything on `dt` seconds under the weather of the moment. */
  step(dt: number, now: FallNow) {
    const { min, span, solid } = this.air, H = span[1], air = new Float32Array(3)
    this.landed.length = 0
    this.clock += dt
    // the wind as the air's own speed: what carries rain that far sideways in a unit of its fall
    const wind: [number, number] = [now.wind[0] * RAIN_SPEED * H, now.wind[1] * RAIN_SPEED * H], blowing = Math.hypot(now.wind[0], now.wind[1])
    const swirl = SNOW_SPEED * (SWIRL + SWIRL_WIND * Math.min(3, blowing * 4))
    const wanted = [Math.round(Math.min(1, Math.max(0, now.rain)) * RAIN_DROPS), Math.round(Math.min(1, Math.max(0, now.snow)) * SNOW_FLAKES)]
    for (let i = 0; i < RAIN_DROPS + SNOW_FLAKES; i++) {
      const snow = i >= RAIN_DROPS, want = snow ? i - RAIN_DROPS < wanted[1] : i < wanted[0], o = i * 3
      if (!want) { this.on[i] = 0; continue }
      if (!this.on[i]) { this.on[i] = 1; this.enter(i, snow, true) }
      this.airAt(this.p[o], this.p[o + 1], this.p[o + 2], wind, swirl, air)
      const takes = snow ? SNOW_TAKES : RAIN_TAKES, fall = (snow ? SNOW_SPEED * (0.75 + 0.5 * this.own[i]) : RAIN_SPEED * (0.85 + 0.3 * this.own[i])) * H
      const pull = 1 - Math.exp(-dt / takes)
      let ax = air[0], ay = air[1] - fall, az = air[2]
      if (snow) {
        // a flake tumbles: it slips sideways by turns, each at its own beat
        const beat = this.clock * (this.air.loop ? this.beat(1.6 + 1.8 * this.own[i]) : 1.6 + 1.8 * this.own[i]) + this.own[i] * 40
        ax += Math.sin(beat) * 0.35 * fall; az += Math.cos(beat * 0.83) * 0.35 * fall
      }
      this.v[o] += (ax - this.v[o]) * pull; this.v[o + 1] += (ay - this.v[o + 1]) * pull; this.v[o + 2] += (az - this.v[o + 2]) * pull
      const x = this.p[o] + this.v[o] * dt, y = this.p[o + 1] + this.v[o + 1] * dt, z = this.p[o + 2] + this.v[o + 2] * dt
      // out at a side, in at the other
      this.p[o] = min[0] + ((((x - min[0]) % span[0]) + span[0]) % span[0])
      this.p[o + 1] = y
      this.p[o + 2] = min[2] + ((((z - min[2]) % span[2]) + span[2]) % span[2])
      // (and halfway there, so a fast drop does not pass through something thin between two steps)
      const hit = y < min[1] + span[1] && solid ? solid(this.p[o], y, this.p[o + 2]) < 0 || solid(this.p[o] - this.v[o] * dt * 0.5, y - this.v[o + 1] * dt * 0.5, this.p[o + 2] - this.v[o + 2] * dt * 0.5) < 0 : false
      if (hit || y < min[1]) {
        if (!snow && hit) {
          this.landed.push(this.p[o], y, this.p[o + 2])
          // it bursts: a few droplets thrown up and out from where it was a moment before
          for (let k = 0; k < 2; k++) {
            const j = RAIN_DROPS + SNOW_FLAKES + (this.splash++ % SPLASHES), q = j * 3, way = this.random() * 6.2831853, out = (0.35 + 0.65 * this.random()) * SPLASH_THROW * H
            this.p[q] = this.p[o] - this.v[o] * dt; this.p[q + 1] = y - this.v[o + 1] * dt; this.p[q + 2] = this.p[o + 2] - this.v[o + 2] * dt
            this.v[q] = Math.cos(way) * out * 0.6; this.v[q + 1] = out; this.v[q + 2] = Math.sin(way) * out * 0.6
            this.own[j] = SPLASH_LIFE * (0.6 + 0.4 * this.random()); this.on[j] = 1
          }
        }
        this.enter(i, snow, false)
      }
    }
    // splash droplets: thrown, pulled back down, gone in a moment
    const g = (2 * SPLASH_THROW * H) / (SPLASH_LIFE * 0.6)
    for (let j = RAIN_DROPS + SNOW_FLAKES; j < this.n; j++) {
      if (!this.on[j]) continue
      this.own[j] -= dt
      if (this.own[j] <= 0) { this.on[j] = 0; continue }
      const q = j * 3
      this.v[q + 1] -= g * dt
      this.p[q] += this.v[q] * dt; this.p[q + 1] += this.v[q + 1] * dt; this.p[q + 2] += this.v[q + 2] * dt
    }
  }

  /** The seconds it has been stepped. */
  get time() { return this.clock }

  /**
   * Every particle's state as it stands, `KEPT` numbers each (where it is, where its tail ends, its own number, and
   * whether it is in the air as 1 or 0), for those from `from` to `to`.
   */
  keep(from: number, to: number, into: Float32Array) {
    for (let i = from, r = 0; i < to; i++, r += KEPT) {
      const o = i * 3, back = i < RAIN_DROPS ? STREAK : 0
      into[r] = this.p[o]; into[r + 1] = this.p[o + 1]; into[r + 2] = this.p[o + 2]
      into[r + 3] = this.p[o] - this.v[o] * back; into[r + 4] = this.p[o + 1] - this.v[o + 1] * back; into[r + 5] = this.p[o + 2] - this.v[o + 2] * back
      into[r + 6] = i >= RAIN_DROPS + SNOW_FLAKES ? Math.min(1, this.own[i] / SPLASH_LIFE) : this.own[i]
      into[r + 7] = this.on[i]
    }
  }

  /** How many particles are in the air. */
  get count() { let n = 0; for (let i = 0; i < this.n; i++) n += this.on[i]; return n }

  /**
   * Writes what is in the air into `into`, `FALL_FLOATS` numbers each: where it is, where its tail ends (a raindrop's
   * streak; its own place for the others), which it is (`FALL_KIND`) and its own number between 0 and 1. Returns how many.
   */
  write(into: Float32Array): number {
    let n = 0
    const most = Math.floor(into.length / FALL_FLOATS)
    for (let i = 0; i < this.n && n < most; i++) {
      if (!this.on[i]) continue
      const o = i * 3, r = n++ * FALL_FLOATS, kind = i < RAIN_DROPS ? FALL_KIND.rain : i < RAIN_DROPS + SNOW_FLAKES ? FALL_KIND.snow : FALL_KIND.splash
      const back = kind === FALL_KIND.rain ? STREAK : 0
      into[r] = this.p[o]; into[r + 1] = this.p[o + 1]; into[r + 2] = this.p[o + 2]
      into[r + 3] = this.p[o] - this.v[o] * back; into[r + 4] = this.p[o + 1] - this.v[o + 1] * back; into[r + 5] = this.p[o + 2] - this.v[o + 2] * back
      into[r + 6] = kind
      into[r + 7] = kind === FALL_KIND.splash ? Math.min(1, this.own[i] / SPLASH_LIFE) : this.own[i]
    }
    return n
  }
}

/** The room `write` needs for everything there can be in the air. */
export const FALL_ROOM = (RAIN_DROPS + SNOW_FLAKES + SPLASHES) * FALL_FLOATS

/** The numbers `Fall.keep` keeps a particle. */
const KEPT = 8
/** How often a `FallLoop` keeps the air (a second), how long it warms up (loops) and how long its run past the loop's end is (seconds). */
export const FALL_LOOP_FPS = 15, FALL_LOOP_WARM = 1, FALL_LOOP_LAP = 1.5

/**
 * What falls, run once through a loop of `loop` seconds so that it joins: the air's own beats repeat once a loop
 * (`FallAir.loop`), the weather of a moment comes from `now(t)` (which should repeat once a loop too), it is warmed up
 * a whole loop, and the air is kept `FALL_LOOP_FPS` times a second from the loop's start to `FALL_LOOP_LAP` past its
 * end. `write(t, into)` gives the air at `t` (any number of seconds; taken round the loop), each particle moved evenly
 * between two kept moments; near the loop's start each particle is taken from the run past the end until a moment of
 * its own (by a hash of its number), so the start takes over from the end a particle at a time and nothing jumps at
 * the seam. Rain's landings are not kept.
 */
export class FallLoop {
  readonly loop: number
  private readonly lap: number
  private readonly frames: Float32Array[] = []
  private readonly ranges: [number, number][]
  private readonly count: number
  /** Half the box's side along x and z. */
  private readonly half: [number, number]

  constructor(air: FallAir, loop: number, now: (t: number) => FallNow, { dt = 1 / 30 } = {}) {
    this.loop = loop
    this.lap = Math.min(FALL_LOOP_LAP, loop / 3)
    this.half = [air.span[0] / 2, air.span[2] / 2]
    const fall = new Fall({ ...air, loop })
    const asked = now(0)
    // only the particles this weather wants are kept (and the splashes, where it rains)
    const rain = Math.round(Math.min(1, Math.max(0, asked.rain)) * RAIN_DROPS), snow = Math.round(Math.min(1, Math.max(0, asked.snow)) * SNOW_FLAKES)
    this.ranges = [[0, rain], [RAIN_DROPS, RAIN_DROPS + snow], ...(rain > 0 ? [[RAIN_DROPS + SNOW_FLAKES, RAIN_DROPS + SNOW_FLAKES + SPLASHES] as [number, number]] : [])]
    this.count = this.ranges.reduce((n, [a, b]) => n + b - a, 0)
    const steps = Math.max(1, Math.round(loop / dt)), h = loop / steps
    // warmed up a whole number of loops, so the air's own beats stand where they stand at the loop's start
    for (let k = 0; k < FALL_LOOP_WARM * steps; k++) fall.step(h, now(((fall.time % loop) + loop) % loop))
    const kept = Math.ceil((loop + this.lap) * FALL_LOOP_FPS) + 1, every = 1 / FALL_LOOP_FPS
    let t = 0
    for (let f = 0; f < kept; f++) {
      const at = f * every
      while (t < at - 1e-6) { const d = Math.min(h, at - t); fall.step(d, now(t % loop)); t += d }
      const frame = new Float32Array(this.count * KEPT)
      let r = 0
      for (const [a, b] of this.ranges) { fall.keep(a, b, frame.subarray(r * KEPT)); r += b - a }
      this.frames.push(frame)
    }
  }

  /** The air at `t` seconds, as `Fall.write` gives it. Returns how many. */
  write(t: number, into: Float32Array): number {
    const loop = this.loop, s = ((t % loop) + loop) % loop
    const most = Math.floor(into.length / FALL_FLOATS)
    let n = 0, r = 0
    for (const [a, b] of this.ranges) {
      for (let i = a; i < b; i++, r++) {
        // near the loop's start, a particle is the run past the end's until its own moment
        const past = s < this.lap && hash(i) >= s / this.lap
        const at = (past ? s + loop : s) * FALL_LOOP_FPS, f0 = Math.min(this.frames.length - 1, Math.floor(at)), f1 = Math.min(this.frames.length - 1, f0 + 1), w = at - f0
        const A = this.frames[f0], B = this.frames[f1], o = r * KEPT
        let use = A, mix = 0
        if (A[o + 7] && B[o + 7]) {
          // moved evenly between the two, unless it came in again or went out at a side between them
          const again = i >= RAIN_DROPS + SNOW_FLAKES ? B[o + 6] > A[o + 6] : B[o + 1] > A[o + 1]
          const across = Math.abs(B[o] - A[o]) > this.half[0] || Math.abs(B[o + 2] - A[o + 2]) > this.half[1]
          if (again || across) use = w < 0.5 ? A : B
          else mix = w
        } else use = w < 0.5 ? A : B
        if (!use[o + 7]) continue
        if (n >= most) return n
        const q = n++ * FALL_FLOATS
        for (let k = 0; k < 6; k++) into[q + k] = mix ? A[o + k] + (B[o + k] - A[o + k]) * mix : use[o + k]
        into[q + 6] = i < RAIN_DROPS ? FALL_KIND.rain : i < RAIN_DROPS + SNOW_FLAKES ? FALL_KIND.snow : FALL_KIND.splash
        into[q + 7] = mix ? A[o + 6] + (B[o + 6] - A[o + 6]) * mix : use[o + 6]
      }
    }
    return n
  }
}

/** A particle's own moment in the loop's first seconds, 0 to 1 (never quite 1). */
function hash(i: number) {
  let h = Math.imul(i + 1, 2654435761) >>> 0
  h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13
  return (h >>> 0) / 4294967296
}
