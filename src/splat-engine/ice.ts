/**
 * Water that freezes when it snows (Matt, 2026-12-04: "can we figure out freezing simulated water so that when it
 * snows, the snow can pile on it"). A shared recipe: every scene with `water` has it, and nothing is written a scene.
 *
 * `IceField` holds how frozen each cell of a pond's grid is, 0 (open water) to 1 (ice that carries snow), and steps it
 * by the clock from how much snow falls. Ice starts where water touches something colder than itself, a bank or a
 * thing standing in it, and grows out from there cell by cell: a cell freezes only beside a bank or a neighbor that
 * is mostly ice, at `ICE_FRONT` units a second in heavy snow, slower the deeper the water under it (`ICE_DEEP`), and
 * the water's own warmth works against it by its depth (`ICE_WARMTH`). So a puddle is ice in a quarter of a minute,
 * a pond in a minute or two from its rim inward, and a sea keeps to a shelf along its shore: light snow freezes only
 * the shallows. Nothing freezes within reach of a warm light (`warm`), which keeps a hole open. When the snow stops
 * the same field runs backward: it thaws from the deep middle out, the rim last.
 *
 * It is plain numbers, so it runs in Node tests. `SceneWater` owns one (`SceneWater.ice`), stills its waves by it and
 * hands it to whatever draws the surface; `snowCover.ts` lays snow over the cells it has frozen.
 */

/** How fast the edge of the ice moves out from a bank over shallow water in heavy snow, in scene units a second. */
export const ICE_FRONT = 0.012
/** The depth of water that halves how fast it freezes, in scene units. */
export const ICE_DEEP = 0.08
/** How fast the warmth of deep water melts ice from under, a second: what keeps a sea open past its shore. */
export const ICE_WARMTH = 0.06
/** How many seconds shallow ice takes to thaw once no snow falls (deeper water thaws sooner). */
export const THAW_SECONDS = 40
/** How frozen a cell must be before the cell beside it starts to freeze, and before snow lies on it. */
export const ICE_HOLDS = 0.6
/** The seconds of freezing a scene drawn off screen is given at once (a still or a check, where no clock runs). */
export const ICE_SETTLED = 240
/** The longest step the field takes at once, in seconds: a longer time is cut into steps this long. */
const STEP = 0.25

/** What an `IceField` is laid over: a pond's grid. */
export interface IceGrid {
  /** Cells along x. */
  nx: number
  /** Cells along z. */
  nz: number
  /** The grid's corner along x. */
  x0: number
  /** The grid's corner along z. */
  z0: number
  /** A cell's side. */
  cell: number
  /** Which cells hold water: 1 for wet. */
  wet: ArrayLike<number>
}

/** What a field is told about its pond beyond the grid. */
export interface IceOptions {
  /** How deep the water is at a point, in scene units (asked a few times a cell at most; left out, shallow everywhere). */
  depth?: (x: number, z: number) => number
  /**
   * Whether something stands out of the water at a dry point (a bank, a rock, a post), which ice starts from. Left
   * out, every dry cell inside the grid does. The grid's own edge never does: past it a sea goes on.
   */
  stands?: (x: number, z: number) => boolean
  /** Warm lights over the water (`warmthOf`): nothing freezes within `reach` of one, and ice there melts. */
  warm?: readonly { at: readonly number[]; reach: number }[]
  /** The height of the water's surface, for the distance to a warm light (0 left out). */
  level?: number
}

/** A number from 0 to 1 for a cell, the same every time. */
function hashOf(k: number): number {
  let x = Math.imul(k + 0x9e3779b9, 0x85ebca6b)
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35)
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296
}

/** How much a snowfall of `snow` (0 to 1) chills water: by its square, as snow lying builds (`pileStep`). */
export const chillOf = (snow: number) => (snow > 0.01 ? Math.min(1, snow) ** 2 : 0)

/** How frozen each cell of a pond is, stepped by the clock: see the top of this file. */
export class IceField {
  /** How frozen each cell is, 0 to 1 (0 in dry cells). */
  readonly ice: Float32Array
  /** Goes up each time `ice` changes. */
  version = 0
  /** The share of the wet cells' ice there is, 0 (open) to 1 (frozen over), as last stepped. */
  share = 0
  /** How deep the water is under each cell. */
  readonly depth: Float32Array
  /** 1 for a wet cell beside a bank or something standing in the water. */
  readonly shore: Uint8Array
  /** 1 for a wet cell a warm light keeps open. */
  readonly kept: Uint8Array
  private readonly grid: IceGrid
  private readonly next: Float32Array
  /** Each wet cell's own readiness, a little either side of 1, so the edge of the ice is ragged and not a ruled line. */
  private readonly ease: Float32Array
  private readonly cells: Int32Array
  private settled = NaN

  /** A field over `grid` with no ice yet. */
  constructor(grid: IceGrid, { depth, stands, warm = [], level = 0 }: IceOptions = {}) {
    const { nx, nz, x0, z0, cell, wet } = this.grid = grid
    const n = nx * nz
    this.ice = new Float32Array(n)
    this.next = new Float32Array(n)
    this.depth = new Float32Array(n)
    this.shore = new Uint8Array(n)
    this.kept = new Uint8Array(n)
    this.ease = new Float32Array(n)
    const list: number[] = []
    // the depth is asked on a coarser grid (at most about a thousand times) and read smoothly between
    const every = Math.max(1, Math.ceil(Math.sqrt(n / 1024)))
    const cx = Math.ceil(nx / every) + 1, cz = Math.ceil(nz / every) + 1
    const coarse = depth ? new Float32Array(cx * cz) : null
    if (coarse && depth) for (let j = 0; j < cz; j++) for (let i = 0; i < cx; i++) coarse[j * cx + i] = Math.max(0, depth(x0 + Math.min(nx - 0.5, i * every + 0.5) * cell, z0 + Math.min(nz - 0.5, j * every + 0.5) * cell)) || 0
    const stood = new Map<number, boolean>()
    const standing = (i: number, j: number) => {
      if (i < 0 || j < 0 || i >= nx || j >= nz) return false
      const k = j * nx + i
      if (wet[k]) return false
      if (!stands) return true
      let s = stood.get(k)
      if (s === undefined) stood.set(k, (s = stands(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell)))
      return s
    }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i
      if (!wet[k]) continue
      list.push(k)
      this.ease[k] = 0.7 + 0.6 * hashOf(k)
      if (coarse) {
        const u = i / every, v = j / every, a = Math.min(cx - 2, Math.floor(u)), b = Math.min(cz - 2, Math.floor(v)), fu = u - a, fv = v - b
        this.depth[k] = (coarse[b * cx + a] * (1 - fu) + coarse[b * cx + a + 1] * fu) * (1 - fv) + (coarse[(b + 1) * cx + a] * (1 - fu) + coarse[(b + 1) * cx + a + 1] * fu) * fv
      }
      if (standing(i - 1, j) || standing(i + 1, j) || standing(i, j - 1) || standing(i, j + 1)) this.shore[k] = 1
      const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell
      if (warm.some((w) => Math.hypot(x - w.at[0], level - w.at[1], z - w.at[2]) < w.reach)) this.kept[k] = 1
    }
    this.cells = Int32Array.from(list)
  }

  /** How frozen the water is at a point, 0 where there is none. */
  at(x: number, z: number): number {
    const { nx, nz, x0, z0, cell } = this.grid
    const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell)
    return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : this.ice[j * nx + i]
  }

  /** The cell of the grid a point lies in when it is water, -1 otherwise. */
  cellAt(x: number, z: number): number {
    const { nx, nz, x0, z0, cell, wet } = this.grid
    const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell)
    return i < 0 || j < 0 || i >= nx || j >= nz || !wet[j * nx + i] ? -1 : j * nx + i
  }

  /** Moves the field on `dt` seconds under a snowfall of `snow` (0 to 1; 0 thaws it). Returns whether anything changed. */
  step(snow: number, dt: number): boolean {
    let changed = false
    for (let left = Math.max(0, dt); left > 1e-9; left -= STEP) changed = this.tick(snow, Math.min(STEP, left)) || changed
    if (changed) { this.version++; this.settled = NaN }
    return changed
  }

  /**
   * The field as it stands after `seconds` of a snowfall of `snow` from open water, all at once: for a picture drawn
   * with no clock running. Asked again for the same snow and time it does nothing. Returns whether anything changed.
   */
  settle(snow: number, seconds = ICE_SETTLED): boolean {
    const key = chillOf(snow) * 1e6 + seconds
    if (key === this.settled) return false
    const before = this.share, had = this.version
    this.ice.fill(0)
    this.share = 0
    if (chillOf(snow) > 0) for (let left = seconds; left > 1e-9; left -= STEP) { if (!this.tick(snow, Math.min(STEP, left))) break }
    this.settled = key
    this.version = had + 1
    return this.share !== before || this.share > 0
  }

  private tick(snow: number, dt: number): boolean {
    const { nx, nz, cell } = this.grid, { ice, next, depth, shore, kept, ease, cells } = this
    const chill = chillOf(snow), front = ICE_FRONT / cell
    let changed = false, sum = 0
    const held = (k: number) => { const v = (ice[k] - ICE_HOLDS) / (1 - ICE_HOLDS); return v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v) }
    for (let c = 0; c < cells.length; c++) {
      const k = cells[c], i = k % nx, j = (k - i) / nx, d = depth[k], was = ice[k]
      let rate: number
      if (chill <= 0 || kept[k]) {
        // no snow, or a lamp's warmth: it thaws, deep water first
        rate = -(1 + d / ICE_DEEP) / THAW_SECONDS
      } else {
        // what it touches that is frozen already: a bank, or a neighbor that is mostly ice
        let touch = shore[k] ? 1 : 0
        if (touch < 1) {
          if (i > 0) touch = Math.max(touch, held(k - 1))
          if (i < nx - 1) touch = Math.max(touch, held(k + 1))
          if (j > 0) touch = Math.max(touch, held(k - nx))
          if (j < nz - 1) touch = Math.max(touch, held(k + nx))
        }
        rate = (chill * front * touch * ease[k]) / (1 + d / ICE_DEEP) - (ICE_WARMTH * d) / (d + ICE_DEEP)
      }
      const v = Math.max(0, Math.min(1, was + rate * dt))
      next[k] = v
      sum += v
      if (v !== was) changed = true
    }
    if (changed) for (let c = 0; c < cells.length; c++) ice[cells[c]] = next[cells[c]]
    this.share = cells.length ? sum / cells.length : 0
    return changed
  }
}
