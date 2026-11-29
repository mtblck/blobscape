import { Blobs, type Quat, type Vec3 } from '../splat-core/blobs.ts'
import type { Actor } from './engine.ts'
import { Skeleton, emptySkin, setWeights } from './rig.ts'
import type { LitWhen, ShaftDoc, WindowDoc } from './sceneDoc.ts'

/**
 * Sunlight through a window as a recipe (Matt, 2026-11-29: the cabin room's sunbeams through its window and onto the
 * floor): the beams a window lets in for the scene's own sun, worked out from where the window is and where the sun
 * stands, so moving either moves the beams. A scene's `air.windows` are worked out live for the sun of the moment
 * (Matt, 2026-11-29: simulated, not baked; a time of day moves them, `TimeOfDay.sunWay`, and none come in by night):
 * light through dust with a pool where they land and motes drifting in them (`SceneBeams`, drawn beside the scene so
 * every style shows it), going as cloud comes over. `sunThrough` also writes beams down as `ShaftDoc`s, which light
 * what they land on as the scene is cut.
 */

/** A window or other opening the sun comes in through. */
export interface Opening {
  /** Its middle. */
  at: Vec3
  /** Half its width along the wall and half its height. */
  half: [number, number]
  /** The axis the wall runs across: 'z' for a wall facing along z (running along x), 'x' for one facing along x. */
  facing: 'x' | 'z'
}

/** How the beams look: their color, how bright where they land, how much they are seen in the air, and how many across. */
export interface BeamLook {
  /** Their color, a palette color. */
  color: string
  /** How bright what they land on is lit, 0 to 1 (0.6). */
  strength?: number
  /** How much they are seen in the air, 0 to 1 (0.5). */
  seen?: number
  /** How many beams side by side across the opening (2): one a pane, say. */
  across?: number
  /** The height of the floor they land on (0). */
  floor?: number
  /** When they shine ('day'). */
  lit?: LitWhen
}

/**
 * The beams the sun lets in through `opening`: `sun` is the way toward the sun (a scene's `light.from`), which must
 * stand above the horizon. Each starts on the opening, side by side across it, and runs away from the sun until it
 * meets the floor. Nothing when the sun is below the horizon.
 */
export function sunThrough(opening: Opening, sun: Vec3, look: BeamLook): ShaftDoc[] {
  const len = Math.hypot(...sun)
  if (!(len > 0) || sun[1] / len < 0.05) return []
  const way = sun.map((v) => v / len) as Vec3
  const across = Math.max(1, Math.round(look.across ?? 2)), floor = look.floor ?? 0
  const [w, h] = opening.half
  const r = round(Math.max(0.02, Math.min(w / across, h) * 0.85))
  return Array.from({ length: across }, (_, i) => {
    const f = across === 1 ? 0 : ((i + 0.5) / across) * 2 - 1
    const from: Vec3 = opening.facing === 'z' ? [opening.at[0] + f * w, opening.at[1], opening.at[2]] : [opening.at[0], opening.at[1], opening.at[2] + f * w]
    const t = (from[1] - floor) / way[1]
    const to = from.map((v, k) => round(v - way[k] * t)) as Vec3
    return { from: from.map(round) as Vec3, to, r, color: look.color, strength: look.strength ?? 0.6, seen: look.seen ?? 0.5, lit: look.lit ?? 'day' }
  })
}

const round = (v: number) => Math.round(v * 1e4) / 1e4

/** The cover at which beams seen in the air start to fade, and at which they are gone. */
export const BEAMS_GO: [number, number] = [0.1, 0.5]

/** How much of a beam is seen under a sky with `cover` of cloud, 0 to 1. */
export const beamsUnder = (cover: number) => 1 - Math.min(1, Math.max(0, (cover - BEAMS_GO[0]) / (BEAMS_GO[1] - BEAMS_GO[0])))

/** One blob of a beam seen in the air, or of the pool of light it leaves where it lands. */
export interface BeamBlob {
  /** Its middle. */
  center: Vec3
  /** Its size along its own three axes. */
  scale: Vec3
  /** How it is turned. */
  quat: Quat
  /** Its color, 0 to 1 (sRGB). */
  color: Vec3
  /** How much it covers, 0 to 1. */
  opacity: number
}

/**
 * A beam seen in the air (`ShaftDoc.seen`): faint blobs drawn out along it from where it comes in to where it lands,
 * overlapping by half so it reads as one shaft of light through dust, thinning toward where it lands; then a pool of
 * flat blobs on the floor where it lands, as wide as the beam across and drawn out along the way it goes.
 */
export function beamBlobs(m: ShaftDoc): BeamBlob[] {
  const way = m.to.map((v, k) => v - m.from[k]) as Vec3, long = Math.hypot(...way)
  if (long < 1e-6) return []
  const dir = way.map((v) => v / long) as Vec3, color = unit(m.color), seen = m.seen ?? 0
  const n = Math.max(3, Math.min(24, Math.ceil(long / (m.r * 0.9))))
  const air: BeamBlob[] = Array.from({ length: n }, (_, j) => {
    const f = (j + 0.5) / n
    return {
      center: m.from.map((v, k) => v + way[k] * f) as Vec3,
      scale: [m.r * 0.5, m.r * 0.5, (long / n) * 1.4] as Vec3,
      quat: turnZOnto(dir),
      color,
      // brightest where it comes in, fading toward the floor as the dust it lights thins
      opacity: (0.02 + 0.12 * seen) * (1 - 0.5 * f),
    }
  })
  // the pool: the beam cut by the floor, an ellipse drawn out along the way it goes by how low it comes in
  const flat = Math.hypot(dir[0], dir[2])
  if (flat < 1e-3 || dir[1] > -0.05) return air
  const along = m.r / Math.min(1, -dir[1]), spin = Math.atan2(dir[0], dir[2])
  const quat: Quat = [0, Math.sin(spin / 2), 0, Math.cos(spin / 2)]
  const hx = dir[0] / flat, hz = dir[2] / flat, pool: BeamBlob[] = []
  const lit = color.map((c) => Math.min(1, c * 0.5 + 0.5)) as Vec3
  for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) {
    const u = a / 2.5, v = b / 1.5, edge = Math.hypot(u, v)
    if (edge > 1) continue
    pool.push({
      center: [m.to[0] + hx * u * along - hz * v * m.r, m.to[1] + 0.006, m.to[2] + hz * u * along + hx * v * m.r],
      scale: [m.r * 0.5, 0.004, along * 0.42],
      quat,
      color: lit,
      opacity: (0.15 + 0.45 * (m.strength ?? 0.6)) * (1 - 0.5 * edge),
    })
  }
  return [...air, ...pool]
}

/** How many motes of dust drift in a window's beam when the window leaves it out. */
export const MOTES = 24

/** One mote of dust in a beam: where along it and across it it drifts about, how far, and how it twinkles. */
interface Mote {
  /** The beam's bone it belongs to. */
  beam: number
  from: Vec3
  way: Vec3
  /** Two ways across the beam, each a unit. */
  side: [Vec3, Vec3]
  r: number
  /** Where it drifts about: along the beam (0 to 1) and across it (−1 to 1, as shares of the radius). */
  f: number
  u: number
  v: number
  /** Whole numbers of turns a loop for its drift along, across, and for its twinkle, and where each starts. */
  turns: [number, number, number]
  phase: [number, number, number]
}

/**
 * The beams a scene has seen in the air, drawn as one soft actor beside the scene's own, with a bone a beam: soft, so
 * it stays light in the air among blocks, and every style draws it. Written beams (`CompiledScene.beams`) stand where
 * the description put them; a window's (`CompiledScene.windows`) are worked out here for `sun`, the way toward the sun
 * of the moment (none: the sun is down or it is night, and the window lets no beam in), and carry motes of dust on bones
 * of their own that drift and twinkle in the light, a function of the scene's time alone so the loop still joins.
 * `show` puts it all out as cloud comes over.
 */
export class SceneBeams {
  /** The actor to hand the stage beside the scene's (`Stage.setActor`'s extras). */
  readonly actor: Actor
  /** How many bones are beams (the rest are motes). */
  private readonly beams: number
  private readonly motes: Mote[] = []
  private readonly loop: number
  private shown = -1

  constructor(written: readonly ShaftDoc[], opts: { windows?: readonly WindowDoc[]; sun?: Vec3; loop?: number } = {}) {
    this.loop = opts.loop ?? 12
    const lit = opts.sun ? (opts.windows ?? []).map((w) => ({ w, shafts: sunThrough(w, opts.sun!, w) })) : []
    const beams: ShaftDoc[] = [...written, ...lit.flatMap((l) => l.shafts)]
    this.beams = beams.length
    // the motes: a seeded spread through each window beam, from where it comes in to just above where it lands
    let seed = 7
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
    let b = written.length
    for (const { w, shafts } of lit) for (const m of shafts) {
      const way = m.to.map((v, k) => v - m.from[k]) as Vec3, long = Math.hypot(...way)
      const dir = way.map((v) => v / long) as Vec3
      const a = norm(cross(dir, Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), c = norm(cross(dir, a))
      for (let j = 0; j < (w.motes ?? MOTES); j++) {
        this.motes.push({
          beam: b, from: m.from, way, side: [a, c], r: m.r,
          f: 0.08 + 0.84 * rand(), u: rand() * 2 - 1, v: rand() * 2 - 1,
          turns: [1 + Math.floor(rand() * 2), 1 + Math.floor(rand() * 2), 2 + Math.floor(rand() * 4)],
          phase: [rand(), rand(), rand()],
        })
      }
      b++
    }
    const all = beams.map((m) => beamBlobs(m))
    const count = all.reduce((n, l) => n + l.length, 0) + this.motes.length
    const blobs = new Blobs(count), skin = emptySkin(count)
    const heads: { name: string; parent: number; head: Vec3 }[] = beams.map((m, i) => ({ name: `~beam${i}`, parent: -1, head: [m.from[0], m.from[1], m.from[2]] as Vec3 }))
    all.forEach((list, i) => {
      for (const one of list) {
        setWeights(skin, blobs.count, [[i, 1]])
        blobs.push(one)
      }
    })
    // a mote is a speck of the beam's own color made pale, on its own bone at the middle of where it drifts
    this.motes.forEach((m, j) => {
      const at = moteAt(m, 0)
      heads.push({ name: `~mote${j}`, parent: -1, head: at })
      const color = unit(beams[m.beam].color).map((v) => Math.min(1, v * 0.5 + 0.5)) as Vec3
      setWeights(skin, blobs.count, [[heads.length - 1, 1]])
      blobs.push({ center: at, scale: [MOTE_SIZE, MOTE_SIZE, MOTE_SIZE], quat: [0, 0, 0, 1], color, opacity: 0.55 * (0.4 + 0.6 * (beams[m.beam].seen ?? 0.5)) })
    })
    const skeleton = new Skeleton(heads)
    skeleton.update()
    this.actor = { blobs, skin, skeleton, soft: true }
  }

  /**
   * Shows the beams under `cover` of cloud (0 clear to 1 overcast) at the scene's time `t`: the motes drift on. Call it
   * each pose; with no motes it does nothing when nothing changed.
   */
  show(cover: number, t = 0) {
    const k = beamsUnder(cover)
    if (!this.motes.length && Math.abs(k - this.shown) < 1e-3) return
    this.shown = k
    const sk = this.actor.skeleton
    sk.size.fill(k, 0, this.beams)
    this.motes.forEach((m, j) => {
      const i = this.beams + j, at = moteAt(m, t / this.loop), rest = sk.bones[i].head
      for (let c = 0; c < 3; c++) sk.offset[i * 3 + c] = at[c] - rest[c]
      // a mote catches the light now and then as it turns
      const glint = 0.5 + 0.5 * Math.sin(2 * Math.PI * (m.turns[2] * t / this.loop + m.phase[2]))
      sk.size[i] = k * (0.35 + 0.65 * glint)
    })
    sk.update()
  }
}

/** The size of a mote of dust. */
export const MOTE_SIZE = 0.006

/** Where a mote is a share `u` of the way through the loop: drifting slowly along and across its beam, always inside it. */
function moteAt(m: Mote, u: number): Vec3 {
  const wave = (k: number) => Math.sin(2 * Math.PI * (m.turns[k] * u + m.phase[k]))
  const f = Math.min(0.97, Math.max(0.03, m.f + 0.06 * wave(0)))
  const a = 0.75 * m.r * Math.max(-1, Math.min(1, m.u + 0.25 * wave(1))), c = 0.75 * m.r * Math.max(-1, Math.min(1, m.v + 0.25 * Math.cos(2 * Math.PI * (m.turns[1] * u + m.phase[1]))))
  // keep it within the beam's round section
  const out = Math.hypot(a, c) / (0.75 * m.r), s = out > 1 ? 1 / out : 1
  return [0, 1, 2].map((k) => m.from[k] + m.way[k] * f + (m.side[0][k] * a + m.side[1][k] * c) * s) as Vec3
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const norm = (v: Vec3): Vec3 => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l) as Vec3 }

/** Turns +z onto `dir` (a unit way): about the axis z × dir, by the angle between them. */
function turnZOnto(dir: Vec3): Quat {
  const ax: Vec3 = [-dir[1], dir[0], 0], s = Math.hypot(ax[0], ax[1]), c = dir[2]
  const half = Math.acos(Math.max(-1, Math.min(1, c))) / 2
  return s < 1e-6 ? (c > 0 ? [0, 0, 0, 1] : [1, 0, 0, 0]) : [(ax[0] / s) * Math.sin(half), (ax[1] / s) * Math.sin(half), 0, Math.cos(half)]
}

const unit = (hex: string): Vec3 => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255) as Vec3
