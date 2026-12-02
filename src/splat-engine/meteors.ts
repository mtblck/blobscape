/**
 * A meteor shower, simulated: each meteor is a grain that comes into the air fast and burns away. Its flight is the
 * single-body model meteor work uses, in its own units: the air thickens as the grain comes down (`exp(-h / H)`), drag
 * slows it by the air it meets over its own weight, and the same air wears it away by the cube of its speed; the light
 * it gives is the energy of what it loses. So a meteor brightens as the air thickens, peaks, and goes out as there is
 * no more of it, a heavy one deeper and brighter than a light one, with none of that written in. Each has its place in
 * the sky, its moment in the loop and its way, all falling from one radiant; behind its head it leaves a train that
 * fades. Pure: no drawing here (the pixel renderer draws them on the backdrop, `METEOR_FRAG`).
 *
 * The sky is the aurora's: `u` is turns round it, `y` shares of the picture's height up from its bottom, and the
 * picture is `SKY_ACROSS` of a turn wide.
 */

/** The share of a turn of the sky a picture is across (the aurora's too). */
export const SKY_ACROSS = 0.3
/** Meteors a loop a picture's width of sky, the moments of a flight kept, the numbers `meteorsAt` writes a meteor, and the most it writes. */
export const METEORS_ACROSS = 9, FLIGHT_STEPS = 24, METEOR_FLOATS = 6, METEORS_MOST = 8
/** How long a train is (seconds of flight behind the head) and how long it lingers after the head is out. */
const TRAIN = 0.22, LINGER = 0.35
/** The air's scale height and where a meteor comes in, in the same units; drag and wear. */
const SCALE = 1, ENTRY = 9, DRAG = 0.9, WEAR = 0.55

/** One meteor: when and where it flies, and how far along and how bright it is at even moments of its flight. */
export interface Meteor {
  /** The share of the loop at which it comes in, and how long it flies, in seconds. */
  when: number
  long: number
  /** Where it starts (`u`, `y`) and the whole of its path from there (`du`, `dy`). */
  from: [number, number]
  path: [number, number]
  /** How far along its path it is (0 to 1) and how bright (0 to 1) at `FLIGHT_STEPS` + 1 even moments. */
  along: Float32Array
  light: Float32Array
}

/** One loop of a meteor shower. */
export interface MeteorRun { loop: number; meteors: Meteor[] }

const hash = (a: number, b: number, c: number) => {
  let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul(b | 0, 0x85ebca6b) ^ Math.imul(c | 0, 0xc2b2ae35)) >>> 0
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296
}

/**
 * A grain's flight: how far it has come (as a share of its whole way) and the light it gives (not yet sized) at even
 * moments from coming in until it is gone, for a grain of `mass` coming in at `steep` (the share of its speed that is
 * downward, 0 to 1).
 */
export function flight(mass: number, steep: number): { along: Float32Array; light: Float32Array; peak: number } {
  // stepped finely, then read at even moments
  const dt = 0.002, way: number[] = [0], lit: number[] = [0]
  let h = ENTRY, v = 1, m = mass, s = 0
  for (let k = 0; k < 20000 && m > mass * 0.01 && v > 0.15 && h > 0; k++) {
    const air = Math.exp(-h / SCALE) * 60
    const lost = WEAR * air * v * v * v * Math.cbrt(m * m) * dt
    v -= (DRAG * air * v * v) / Math.cbrt(m) * dt
    m -= lost
    h -= v * steep * dt * 6
    s += v * dt
    way.push(s); lit.push((lost / dt) * v * v)
  }
  // its flight is over when its light is: the long slow end, with next to nothing left of it, is left out
  const most = Math.max(...lit)
  let n = way.length - 1
  while (n > 2 && lit[n] < most * 0.03) n--
  const along = new Float32Array(FLIGHT_STEPS + 1), light = new Float32Array(FLIGHT_STEPS + 1)
  let peak = 0
  for (let k = 0; k <= FLIGHT_STEPS; k++) {
    const at = (k / FLIGHT_STEPS) * n, a = Math.floor(at), b = Math.min(n, a + 1), f = at - a
    along[k] = (way[a] + (way[b] - way[a]) * f) / (way[n] || 1)
    light[k] = k === FLIGHT_STEPS ? 0 : lit[a] + (lit[b] - lit[a]) * f
    peak = Math.max(peak, light[k])
  }
  return { along, light, peak }
}

/** Plays one loop of a meteor shower, `loop` seconds long, from a seed. */
export function runMeteors(loop: number, seed = 1): MeteorRun {
  const count = Math.max(4, Math.round((METEORS_ACROSS / SKY_ACROSS) * (loop / 12)))
  const flown = Array.from({ length: count }, (_, i) => {
    // most grains are small; now and then a heavy one
    const mass = 0.2 + 2.8 * hash(seed, i, 1) ** 3, steep = 0.35 + 0.5 * hash(seed, i, 2)
    return { mass, steep, ...flight(mass, steep) }
  })
  const brightest = Math.max(...flown.map((f) => f.peak)) || 1
  const meteors = flown.map((f, i): Meteor => {
    const u = (i + hash(seed, i, 3)) / count, y = 0.5 + 0.42 * hash(seed, i, 4)
    // all from one radiant, up and to one side of where each starts: its way is on from the radiant through its start
    const dx = 0.5 + 0.4 * hash(seed, i, 5), dy = -(0.25 + 0.3 * f.steep), far = Math.hypot(dx, dy)
    // a steep, heavy grain goes further across the picture before it is gone
    const reach = (0.14 + 0.2 * Math.cbrt(f.mass / 3)) / far
    const light = f.light.map((l) => Math.sqrt(l / brightest))
    return { when: hash(seed, i, 6), long: 0.45 + 0.5 * Math.cbrt(f.mass / 3), from: [u, y], path: [dx * reach * SKY_ACROSS, dy * reach], along: f.along, light }
  })
  return { loop, meteors }
}

const read = (a: Float32Array, at: number) => { const x = Math.min(1, Math.max(0, at)) * FLIGHT_STEPS, i = Math.min(FLIGHT_STEPS - 1, Math.floor(x)); return a[i] + (a[i + 1] - a[i]) * (x - i) }

/**
 * The meteors in the sky at `t` seconds, written into `into`, `METEOR_FLOATS` numbers each: the head's `u` and `y`,
 * the far end of its train's, how bright the head is and how bright the train. Returns how many (at most `METEORS_MOST`,
 * the brightest first).
 */
export function meteorsAt(run: MeteorRun, t: number, into: Float32Array): number {
  const share = (((t / run.loop) % 1) + 1) % 1
  const out: number[][] = []
  for (const m of run.meteors) {
    const since = ((((share - m.when) % 1) + 1) % 1) * run.loop
    if (since > m.long + LINGER) continue
    const at = since / m.long, head = read(m.along, at), tail = read(m.along, (since - TRAIN) / m.long)
    const lit = at < 1 ? read(m.light, at) : 0
    // the train is as bright as the head lately was, and fades once the head is out
    const train = Math.max(lit, read(m.light, (since - TRAIN * 0.5) / m.long)) * (at < 1 ? 1 : Math.max(0, 1 - (since - m.long) / LINGER))
    if (lit < 0.01 && train < 0.01) continue
    out.push([m.from[0] + m.path[0] * head, m.from[1] + m.path[1] * head, m.from[0] + m.path[0] * tail, m.from[1] + m.path[1] * tail, lit, train])
  }
  out.sort((a, b) => Math.max(b[4], b[5]) - Math.max(a[4], a[5]))
  const n = Math.min(METEORS_MOST, out.length, Math.floor(into.length / METEOR_FLOATS))
  for (let i = 0; i < n; i++) into.set(out[i], i * METEOR_FLOATS)
  return n
}
