/**
 * Caustics: the light a lamp throws off rippling water onto what stands round it, the moving net of bright lines
 * under a bridge or on a quay wall at night. A shared recipe: any scene with water (`WaterDoc.caustics`) gets it,
 * worked out from the water as it really moves (sceneWater.ts), not painted or keyed.
 *
 * For each blob near the water (a "receiver"), each lamp over the water is mirrored in the still surface: the line
 * from the blob to the lamp's mirror image crosses the surface at the one point the blob sees the lamp's reflection
 * in. A ripple there tips the surface and curves it. Its slope moves where the reflected light lands (by twice the
 * slope times the way still to go), and its curvature spreads or gathers it: a dip gathers it like a dish, a crest
 * spreads it. To first order a patch of surface sends its light onto a patch `J` times its size, where `J` is the
 * determinant of I + 2·b·H (b the distance on to the blob, H the surface's second derivatives), so the light it brings
 * is 1/|J| of what a still mirror would; where J passes through zero the reflected rays cross and the light piles up
 * into the bright lines caustics are known for. The light is then kept to the same mean over every receiver (the
 * piles are where the light that left the rest went), held under `CAUSTIC_MOST` times it, and laid on the blob as one
 * more light, by the same fall-off and facing as the engine's lights (light.ts `lightAt`).
 *
 * The receivers' colors are baked colors that the engine multiplies by the light reaching them, so a blob takes
 * (L + C) / L times its color, L being the light reaching it (worked out as the engine does) and C the caustic.
 * The page hands the changed colors to the stage (`Stage.recolor`, only the receivers' stretch of the buffer).
 *
 * Simplifications, on purpose: nothing between the lamp, the water and the blob shades the reflection; the water is
 * drawn `ripple` times steeper than it is (as the surface is drawn), so its light is gathered as if it were; and the
 * water reflects `CAUSTIC_REFLECT` of the light whatever the angle, since true Fresnel reflection off water seen from
 * above is a few percent, too faint to see in a picture.
 */
import { linearToSrgb, srgbToLinear } from '../splat-core/color.ts'
import type { Blobs } from '../splat-core/blobs.ts'
import type { Light, PointLight } from './engine.ts'
import { lightAt } from './light.ts'

/** The share of a lamp's light the water throws back, for the picture. */
export const CAUSTIC_REFLECT = 0.45
/** The brightest a spot of caustic light gets, as times the mean over every receiver. */
export const CAUSTIC_MOST = 5
/** The least |J| counted, so a point where reflected rays cross is bright but finite. */
export const CAUSTIC_LEAST = 0.08
/** How far above the water (and out past its box) blobs take its light, where a scene doesn't say. */
export const CAUSTIC_REACH = 0.7

/** What the caustics need from a scene's water. */
export interface CausticWater {
  /** The height of the still surface. */
  level: number
  /** The grid's corner along x and z, its cells along x and z, and a cell's side. */
  x0: number
  z0: number
  nx: number
  nz: number
  cell: number
  /** Each cell's height over the level, as it is now. */
  h: ArrayLike<number>
  /** Which cells hold water. */
  wet: ArrayLike<number>
  /** How many times steeper than it is the surface is drawn (`WaterPlan.ripple`). */
  ripple: number
}

/** How a scene's caustics are made: `strength` (1) times how bright, `reach` how far from the water blobs take them. */
export interface CausticLook {
  strength?: number
  reach?: number
}

/**
 * Where light from a lamp at `lamp` is seen reflected in a still surface at height `level` by a point `p`: the point
 * on the surface, or null when either is not over it. Pure.
 */
export function mirrorPoint(p: ArrayLike<number>, lamp: ArrayLike<number>, level: number): [number, number, number] | null {
  if (p[1] <= level || lamp[1] <= level) return null
  // the lamp's mirror image is as far under the level as it is over it; the line from the point to it crosses the level
  const my = 2 * level - lamp[1], dy = my - p[1], t = (level - p[1]) / dy
  return [p[0] + (lamp[0] - p[0]) * t, level, p[2] + (lamp[2] - p[2]) * t]
}

/**
 * How much of a still mirror's light reaches a point `b` past a patch of surface with slope `g` ([dh/dx, dh/dz]) and
 * second derivatives `H` ([hxx, hzz, hxz]): 1/|det(I + 2bH)|, at most 1/`CAUSTIC_LEAST`. Pure.
 */
export function focusOf(b: number, H: readonly [number, number, number]): number {
  const a = 1 + 2 * b * H[0], d = 1 + 2 * b * H[1], c = 2 * b * H[2]
  return 1 / Math.max(CAUSTIC_LEAST, Math.abs(a * d - c * c))
}

/** The caustic light over a scene's water: its receivers, and the colors they had before any was laid on. */
export class Caustics {
  /** The receivers: blobs of the actor near enough to the water, in order. */
  readonly index: Int32Array
  /** The first and one past the last receiver, for sending only that stretch of the colors. */
  readonly from: number
  readonly to: number
  /** Each receiver's normal (its thinnest axis). */
  private readonly normal: Float32Array
  /** Each receiver's color as built (sRGB, 0 to 1), which the caustic light is laid on afresh each time. */
  private readonly base: Float32Array
  private readonly strength: number
  /** Slopes and second derivatives of the surface, a cell at a time, as last worked out. */
  private gx: Float32Array; private gz: Float32Array; private hxx: Float32Array; private hzz: Float32Array; private hxz: Float32Array
  /** Each receiver's caustic light last laid on (linear, per channel), for tests and readouts. */
  readonly light: Float32Array

  /** The blobs it lights (an actor's), the water's grid, and how much of each of the first four lights each blob sees (`Actor.seen`). */
  readonly blobs: Blobs
  readonly water: Omit<CausticWater, 'h'>
  readonly seen?: Uint8Array | null

  /**
   * Finds the receivers among `blobs` (an actor's, still at rest): blobs over the water's box or within `reach` of it,
   * no more than `reach` over the level, solid enough to be seen, and not glowing (`glow`, the actor's bytes).
   */
  constructor(blobs: Blobs, water: Omit<CausticWater, 'h'>, look: CausticLook = {}, glow?: Uint8Array | null, seen?: Uint8Array | null) {
    this.blobs = blobs; this.water = water; this.seen = seen
    const reach = look.reach ?? CAUSTIC_REACH
    this.strength = look.strength ?? 1
    const { level, x0, z0, nx, nz, cell } = water, x1 = x0 + nx * cell, z1 = z0 + nz * cell
    const pick: number[] = []
    for (let i = 0; i < blobs.count; i++) {
      const x = blobs.center[i * 3], y = blobs.center[i * 3 + 1], z = blobs.center[i * 3 + 2]
      if (y <= level || y > level + reach) continue
      if (x < x0 - reach || x > x1 + reach || z < z0 - reach || z > z1 + reach) continue
      if (blobs.opacity[i] < 0.3 || (glow && glow[i] > 0)) continue
      pick.push(i)
    }
    this.index = Int32Array.from(pick)
    this.from = pick.length ? pick[0] : 0
    this.to = pick.length ? pick[pick.length - 1] + 1 : 0
    const n = pick.length
    this.normal = new Float32Array(n * 3)
    this.base = new Float32Array(n * 3)
    this.light = new Float32Array(n * 3)
    pick.forEach((i, k) => {
      const nn = thinnest(blobs, i)
      this.normal.set(nn, k * 3)
      this.base.set(blobs.color.subarray(i * 3, i * 3 + 3), k * 3)
    })
    const cells = nx * nz
    this.gx = new Float32Array(cells); this.gz = new Float32Array(cells)
    this.hxx = new Float32Array(cells); this.hzz = new Float32Array(cells); this.hxz = new Float32Array(cells)
  }

  /** Works the surface's slopes and curvature out, a cell at a time, from heights `h` drawn `ripple` times steeper. */
  private survey(h: ArrayLike<number>, ripple: number) {
    const { nx, nz, cell, wet } = this.water
    const at = (i: number, j: number, k: number) => {
      const ii = Math.min(nx - 1, Math.max(0, i)), jj = Math.min(nz - 1, Math.max(0, j)), q = jj * nx + ii
      // a dry cell is a wall: the water there is taken as level with the cell asked about
      return wet[q] ? h[q] : h[k]
    }
    const s = ripple / cell, s2 = ripple / (cell * cell)
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      if (!wet[k]) { this.gx[k] = this.gz[k] = this.hxx[k] = this.hzz[k] = this.hxz[k] = 0; continue }
      const c = h[k], l = at(i - 1, j, k), r = at(i + 1, j, k), d = at(i, j - 1, k), u = at(i, j + 1, k)
      this.gx[k] = (r - l) * 0.5 * s
      this.gz[k] = (u - d) * 0.5 * s
      this.hxx[k] = (r - 2 * c + l) * s2
      this.hzz[k] = (u - 2 * c + d) * s2
      this.hxz[k] = (at(i + 1, j + 1, k) - at(i - 1, j + 1, k) - at(i + 1, j - 1, k) + at(i - 1, j - 1, k)) * 0.25 * s2
    }
  }

  /** The cell under (x, z), or -1 off the grid or on a dry cell. */
  private cellAt(x: number, z: number) {
    const { x0, z0, nx, nz, cell, wet } = this.water
    const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell)
    if (i < 0 || j < 0 || i >= nx || j >= nz) return -1
    const k = j * nx + i
    return wet[k] ? k : -1
  }

  /**
   * Lays the caustic light of `lights` off the water with heights `h` (as it stands now) on the receivers' colors, with
   * `ambient` the light reaching everything (as the engine is given it). Changes `blobs.color` for the receivers only;
   * hand the actor to `Stage.recolor` afterward.
   */
  cast(h: ArrayLike<number>, lights: readonly Light[], ambient: number | ArrayLike<number> = 1) {
    const { blobs, index, normal, base, light, water } = this, n = index.length
    light.fill(0)
    if (!n) return
    this.survey(h, water.ripple)
    const p = [0, 0, 0], nn = [0, 0, 0]
    // first the focus each receiver gets from each lamp, so it can be kept to a mean of 1
    const lamps = lights.filter((L): L is PointLight => 'position' in L && L.position[1] > water.level && (L.color[0] + L.color[1] + L.color[2]) > 0)
    if (!lamps.length) { this.restore(); return }
    const focus = new Float32Array(n * lamps.length), fall = new Float32Array(n * lamps.length)
    let sum = 0, counted = 0
    for (let k = 0; k < n; k++) {
      const i = index[k]
      p[0] = blobs.center[i * 3]; p[1] = blobs.center[i * 3 + 1]; p[2] = blobs.center[i * 3 + 2]
      nn[0] = normal[k * 3]; nn[1] = normal[k * 3 + 1]; nn[2] = normal[k * 3 + 2]
      lamps.forEach((L, li) => {
        const w = mirrorPoint(p, L.position, water.level)
        if (!w) return
        const bx = p[0] - w[0], by = p[1] - w[1], bz = p[2] - w[2], b = Math.hypot(bx, by, bz)
        // the light lands shifted by twice the slope times the way on, so this point is lit from where the slope sends it here
        let c = this.cellAt(w[0], w[2])
        if (c < 0) return
        const sx = w[0] - 2 * b * this.gx[c], sz = w[2] - 2 * b * this.gz[c]
        const c2 = this.cellAt(sx, sz)
        if (c2 >= 0) c = c2
        const f = focusOf(b, [this.hxx[c], this.hzz[c], this.hxz[c]])
        // how much of the lamp reaches the point by way of its mirror image: the engine's fall-off over the whole path, and its facing
        const mx = L.position[0] - p[0], my = 2 * water.level - L.position[1] - p[1], mz = L.position[2] - p[2]
        const d2 = mx * mx + my * my + mz * mz, r2 = Math.max(1e-3, L.range) ** 2, fade = Math.max(1 - d2 / (r2 * 4), 0)
        const facing = Math.abs((nn[0] * mx + nn[1] * my + nn[2] * mz) / Math.sqrt(Math.max(d2, 1e-6))) * 0.65 + 0.35
        const g = ((fade * fade) / (1 + d2 / r2)) * facing
        if (g <= 0) return
        focus[k * lamps.length + li] = f
        fall[k * lamps.length + li] = g
        sum += f; counted++
      })
    }
    const mean = counted ? sum / counted : 1
    const lit = lights as Light[]
    for (let k = 0; k < n; k++) {
      const i = index[k]
      let cr = 0, cg = 0, cb = 0
      lamps.forEach((L, li) => {
        const g = fall[k * lamps.length + li]
        if (!g) return
        const f = Math.min(CAUSTIC_MOST, focus[k * lamps.length + li] / mean) * g * CAUSTIC_REFLECT * this.strength
        cr += L.color[0] * f; cg += L.color[1] * f; cb += L.color[2] * f
      })
      light[k * 3] = cr; light[k * 3 + 1] = cg; light[k * 3 + 2] = cb
      if (!(cr || cg || cb)) { blobs.color.set(base.subarray(k * 3, k * 3 + 3), i * 3); continue }
      // as one more light: the color times (what reaches it and the caustic) over what reaches it
      const here = lightAt(blobs.center.subarray(i * 3, i * 3 + 3), normal.subarray(k * 3, k * 3 + 3), lit, ambient, this.seen ? this.seen.subarray(i * 4, i * 4 + 4) : undefined)
      const add = [cr, cg, cb]
      for (let ch = 0; ch < 3; ch++) {
        const on = Math.max(here[ch], 0.05)
        blobs.color[i * 3 + ch] = linearToSrgb(Math.min(1, srgbToLinear(base[k * 3 + ch]) * (on + add[ch]) / on))
      }
    }
  }

  /** Puts the receivers' colors back as built. */
  restore() {
    const { blobs, index, base } = this
    for (let k = 0; k < index.length; k++) blobs.color.set(base.subarray(k * 3, k * 3 + 3), index[k] * 3)
  }
}

/** A blob's thinnest axis: its normal, for a flat one. */
function thinnest(b: Blobs, i: number): [number, number, number] {
  const s = b.scale.subarray(i * 3, i * 3 + 3), q = b.quat.subarray(i * 4, i * 4 + 4)
  const a = s[0] <= s[1] && s[0] <= s[2] ? 0 : s[1] <= s[2] ? 1 : 2
  const [x, y, z, w] = [q[0], q[1], q[2], q[3]]
  // the column of the rotation for that axis
  const cols: [number, number, number][] = [
    [1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)],
    [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)],
    [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)],
  ]
  return cols[a]
}
