import { Blobs, type Quat, type Vec3 } from '../splat-core/blobs.ts'
import type { Actor } from './engine.ts'
import { Skeleton, emptySkin, setWeights } from './rig.ts'
import type { LitWhen, ShaftDoc } from './sceneDoc.ts'

/**
 * Sunlight through a window as a recipe (Matt, 2026-11-29: the cabin room's sunbeams through its window and onto the
 * floor): the beams a window lets in for the scene's own sun, worked out from where the window is and where the sun
 * stands, so moving either moves the beams. Each beam lights what it lands on (`ShaftDoc`, baked as the scene is cut)
 * and is seen in the air as light through dust (`seen`), shines by day only, and goes as cloud comes over
 * (`SceneBeams`, drawn beside the scene so every style shows it).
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
      opacity: (0.015 + 0.075 * seen) * (1 - 0.5 * f),
    }
  })
  // the pool: the beam cut by the floor, an ellipse drawn out along the way it goes by how low it comes in
  const flat = Math.hypot(dir[0], dir[2])
  if (flat < 1e-3 || dir[1] > -0.05) return air
  const along = m.r / Math.min(1, -dir[1]), spin = Math.atan2(dir[0], dir[2])
  const quat: Quat = [0, Math.sin(spin / 2), 0, Math.cos(spin / 2)]
  const hx = dir[0] / flat, hz = dir[2] / flat, pool: BeamBlob[] = []
  const lit = color.map((c) => Math.min(1, c * 0.6 + 0.4)) as Vec3
  for (let a = -2; a <= 2; a++) for (let b = -1; b <= 1; b++) {
    const u = a / 2.5, v = b / 1.5, edge = Math.hypot(u, v)
    if (edge > 1) continue
    pool.push({
      center: [m.to[0] + hx * u * along - hz * v * m.r, m.to[1] + 0.006, m.to[2] + hz * u * along + hx * v * m.r],
      scale: [m.r * 0.5, 0.004, along * 0.42],
      quat,
      color: lit,
      opacity: (0.1 + 0.25 * (m.strength ?? 0.6)) * (1 - 0.5 * edge),
    })
  }
  return [...air, ...pool]
}

/**
 * The beams a scene has seen in the air (`CompiledScene.beams`), drawn as one soft actor beside the scene's own, with a
 * bone a beam: soft, so it stays light in the air among blocks, and every style draws it. A scene compiled for the
 * night has none. `show` puts them out as cloud comes over.
 */
export class SceneBeams {
  /** The actor to hand the stage beside the scene's (`Stage.setActor`'s extras). */
  readonly actor: Actor
  private shown = -1

  constructor(beams: readonly ShaftDoc[]) {
    const all = beams.map((m) => beamBlobs(m)), count = all.reduce((n, b) => n + b.length, 0)
    const blobs = new Blobs(count), skin = emptySkin(count)
    const skeleton = new Skeleton(beams.map((m, i) => ({ name: `~beam${i}`, parent: -1, head: [m.from[0], m.from[1], m.from[2]] as Vec3 })))
    all.forEach((list, i) => {
      for (const b of list) {
        setWeights(skin, blobs.count, [[i, 1]])
        blobs.push(b)
      }
    })
    skeleton.update()
    this.actor = { blobs, skin, skeleton, soft: true }
  }

  /** Shows the beams under `cover` of cloud (0 clear to 1 overcast). Call it each pose; it does nothing when nothing changed. */
  show(cover: number) {
    const k = beamsUnder(cover)
    if (Math.abs(k - this.shown) < 1e-3) return
    this.shown = k
    const sk = this.actor.skeleton
    sk.size.fill(k)
    sk.update()
  }
}

/** Turns +z onto `dir` (a unit way): about the axis z × dir, by the angle between them. */
function turnZOnto(dir: Vec3): Quat {
  const ax: Vec3 = [-dir[1], dir[0], 0], s = Math.hypot(ax[0], ax[1]), c = dir[2]
  const half = Math.acos(Math.max(-1, Math.min(1, c))) / 2
  return s < 1e-6 ? (c > 0 ? [0, 0, 0, 1] : [1, 0, 0, 0]) : [(ax[0] / s) * Math.sin(half), (ax[1] / s) * Math.sin(half), 0, Math.cos(half)]
}

const unit = (hex: string): Vec3 => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255) as Vec3
