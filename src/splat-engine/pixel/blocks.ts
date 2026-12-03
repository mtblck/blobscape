import { KIND, SURFEL_FLOATS, packBones, packIds, packKind } from './surfels.ts'

/**
 * Blocks: a cut's solid surfels as cubes on a grid, for the pixel renderer. A cube is not a new thing to draw: each of
 * its faces that shows is one more record of the surfel table, a square (`KIND.face`) lying on the face and turned
 * out of the cube, so the paint, light, lines, shadows and water passes take cubes as they take any surface.
 *
 * Every solid surfel falls in one cell of a grid laid in the rest pose, a grid a bone (its heaviest), so a cube rides
 * its bone whole and never bends. A filled cell is one cube in the commonest color among its surfels (never their mix),
 * glowing as those glow. An empty cell shut in on four sides or more is a hole in a surface and is filled. A face between two cubes of one bone is left out. Glass keeps its surfels as they are.
 * Pure: no drawing here.
 */
export interface BlockTable {
  /** The records: the cubes' faces, then the cut's glass surfels. */
  data: Float32Array
  count: number
  /** How many of them are faces (solid). */
  solid: number
  /** How many cubes there are. */
  cubes: number
}

/** The six ways out of a cube, each with the two ways along its face, so their cross is the way out. */
const SIDES: readonly [readonly number[], readonly number[], readonly number[]][] = [
  [[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
]
/** How many of an empty cell's six sides must have cubes for it to be a hole in a surface. */
const HOLE_SIDES = 4
/** Cells each way of the origin a grid reaches. */
const SPAN = 2048

interface Cell { bone: number; x: number; y: number; z: number; colors: Map<number, number>; glow: Map<number, number>; part: number }

/** The cubes of a cut's first `solid` surfels on a grid of `cell`, as faces, followed by the surfels from `solid` to `count` (its glass). */
export function blockTable(data: Float32Array, count: number, solid: number, cell: number): BlockTable {
  const F = SURFEL_FLOATS, cells = new Map<number, Cell>()
  const key = (bone: number, x: number, y: number, z: number) => ((bone * (SPAN * 2) + x + SPAN) * (SPAN * 2) + y + SPAN) * (SPAN * 2) + z + SPAN
  // a surfel that is already a square face (a creature's floor tiles) stays as it is: it is no surface to make cubes of
  const kept: number[] = []
  for (let i = 0; i < solid; i++) {
    const o = i * F, bone = data[o + 3] & 255
    if ((data[o + 12] & 15) === KIND.face) { kept.push(i); continue }
    const x = Math.floor(data[o] / cell), y = Math.floor(data[o + 1] / cell), z = Math.floor(data[o + 2] / cell)
    if (Math.abs(x) >= SPAN || Math.abs(y) >= SPAN || Math.abs(z) >= SPAN) continue
    const k = key(bone, x, y, z)
    let c = cells.get(k)
    if (!c) cells.set(k, (c = { bone, x, y, z, colors: new Map(), glow: new Map(), part: data[o + 11] }))
    const paint = data[o + 7]
    c.colors.set(paint, (c.colors.get(paint) ?? 0) + 1)
    c.glow.set(paint, Math.max(c.glow.get(paint) ?? 0, data[o + 13]))
  }
  // a hole: an empty cell with cubes of one bone on four or more of its six sides is a gap in a surface (a slanted
  // face's surfels can miss a cell), and takes a cube in the commonest color of those round it
  const holes = new Map<number, { bone: number; x: number; y: number; z: number; round: Cell[] }>()
  for (const c of cells.values()) for (const [out] of SIDES) {
    const x = c.x + out[0], y = c.y + out[1], z = c.z + out[2], k = key(c.bone, x, y, z)
    if (cells.has(k) || Math.abs(x) >= SPAN || Math.abs(y) >= SPAN || Math.abs(z) >= SPAN) continue
    let h = holes.get(k)
    if (!h) holes.set(k, (h = { bone: c.bone, x, y, z, round: [] }))
    h.round.push(c)
  }
  const top = (c: Cell) => { let paint = 0, most = 0; for (const [p, n] of c.colors) if (n > most) { most = n; paint = p }; return paint }
  for (const [k, h] of holes) {
    if (h.round.length < HOLE_SIDES) continue
    const colors = new Map<number, number>(), glow = new Map<number, number>()
    for (const c of h.round) { const p = top(c); colors.set(p, (colors.get(p) ?? 0) + 1); glow.set(p, Math.max(glow.get(p) ?? 0, c.glow.get(p) ?? 0)) }
    cells.set(k, { bone: h.bone, x: h.x, y: h.y, z: h.z, colors, glow, part: h.round[0].part })
  }
  // a face shows unless a cube of the same bone stands against it
  const faces: number[] = []
  const h = cell / 2
  for (const c of cells.values()) {
    const paint = top(c)
    const glow = c.glow.get(paint) ?? 0, mid = [(c.x + 0.5) * cell, (c.y + 0.5) * cell, (c.z + 0.5) * cell]
    for (const [out, u, v] of SIDES) {
      if (cells.has(key(c.bone, c.x + out[0], c.y + out[1], c.z + out[2]))) continue
      faces.push(
        mid[0] + out[0] * h, mid[1] + out[1] * h, mid[2] + out[2] * h, packBones(c.bone, c.bone, 1),
        u[0] * h, u[1] * h, u[2] * h, paint,
        v[0] * h, v[1] * h, v[2] * h, packIds(c.part % 4096, 0),
        packKind(KIND.face, 0), glow, 0, 0,
      )
    }
  }
  const made = faces.length / F, n = made + kept.length, glass = count - solid
  const out = new Float32Array((n + glass) * F)
  out.set(faces)
  kept.forEach((i, k) => out.set(data.subarray(i * F, (i + 1) * F), (made + k) * F))
  out.set(data.subarray(solid * F, count * F), n * F)
  return { data: out, count: n + glass, solid: n, cubes: cells.size }
}
