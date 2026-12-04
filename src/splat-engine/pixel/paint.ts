import { DECAL_FACING, decalGrid, type PaintDoc } from '../sceneDoc.ts'
import type { AnyPaint, CreaturePaint, PaintTest } from '../creaturePaint.ts'

/**
 * Paint worked out a pixel at a time. A part's paint, as its description wrote it, is laid out as a small program in a
 * table the renderer reads: the surfel pass then works each pixel's paint out from where the pixel lies on the part (in
 * the rest pose, so the paint rides with what moves) and which way the surface faces, instead of taking the one color
 * its surfel was cut with. A brick's mortar is then a pixel wide however coarsely the scene was cut.
 *
 * The table is texels of four floats, `PAINT_WIDTH` a row, addressed by one running number:
 *
 *   material m (1 and up; 0 is "the surfel's own color"): four texels from 4m
 *     [its first node (-1: the surfel's own color), its ramp's shade and light colors each as one whole number, 1 if it has a ramp] and three rows of the map from the scene to where the paint was written (x y z, shift)
 *   a node: three texels
 *     [kind, a, b, c]  [d, child, child, child]  [first color, how many, the line's color, the deep color]  (colors by number, -1 for none)
 *   a color: one texel, sRGB 0 to 1
 *
 * `PAINT_GLSL` is the reader. Kinds it does not know (pieces and key, which ask the part's shape which piece a point is
 * in) keep material 0. Two things ride on each surfel instead of in the table (surfels.ts, slots 14 and 15): how much
 * of the surfel's own color is kept (`dress`: where the cutter laid ink or the scene's cover on it, the surfel's color
 * differs from its paint and is shown instead), and which side of a `near` paint it is on, since that asks a shape.
 */
export const PAINT_WIDTH = 256
/** A node's kind. */
export const PAINT = { plain: 1, bands: 2, bricks: 3, boards: 4, speckle: 5, hex: 6, faces: 7, split: 8, patches: 9, clumps: 10, waves: 11, near: 12, weathered: 13, weatherOf: 14, own: 15, when: 16, scales: 17, rows: 18, shine: 19, blend: 20, dots: 21, around: 22, decal: 23 } as const

/** How many of a decal's pixels one float of the table holds, four bits each (24 bits, which a float keeps whole). */
const DECAL_PACK = 6
/** A part's paint and how to get from the scene to where it was written. */
export interface PaintSource { paint: AnyPaint; back?: (p: [number, number, number]) => [number, number, number]; dressed?: boolean; ramp?: [string, string] }

/** The table, and each part's material in it (the renderer's own: `paint.ts` is not part of the public entry). */
export interface PaintTable { data: Float32Array; rows: number; materialOf: number[]; materials: number }

const AXIS = { x: 0, y: 1, z: 2 } as const
const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]

/** The reader's whole-number hash, 0 to 1: the same arithmetic as `hash3` in `PAINT_GLSL`. */
export function hash3(a: number, b: number, c: number): number {
  let h = (Math.imul(a, 0x8da6b343) ^ Math.imul(b, 0xd8163841) ^ Math.imul(c, 0xcb1ab31f)) >>> 0
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d) >>> 0; h ^= h >>> 12; h = Math.imul(h, 0x297a2d39) >>> 0; h ^= h >>> 15
  return (h >>> 8) / 16777216
}
/** Smooth noise on a unit grid from `hash3`, 0 to 1: the twin of `vnoise` in `PAINT_GLSL`. */
function vnoise(x: number, z: number): number {
  const fx = Math.floor(x), fz = Math.floor(z), s = (t: number) => t * t * (3 - 2 * t), a = s(x - fx), b = s(z - fz)
  return (hash3(fx, fz, 11) * (1 - a) + hash3(fx + 1, fz, 11) * a) * (1 - b) + (hash3(fx, fz + 1, 11) * (1 - a) + hash3(fx + 1, fz + 1, 11) * a) * b
}
/** Where clumps are, in clump sizes: two octaves of noise, as the reader's `clumpsAt`. */
export const clumpsAt = (x: number, z: number, seed: number) => { const s = seed * 7.31; return vnoise(x + s, z - s) * 0.7 + vnoise(x * 2.7 - s, z * 2.7 + 3.1) * 0.3 }
/** The level of `clumpsAt` over which `amount` of the ground lies: found by sampling, since the noise's spread is not even. */
function clumpCut(seed: number, amount: number): number {
  const tries = Array.from({ length: 2048 }, (_, i) => clumpsAt(hash3(i, 1, 9) * 97, hash3(i, 2, 9) * 97, seed)).sort((a, b) => a - b)
  return tries[Math.floor((1 - amount) * (tries.length - 1))]
}

/** How wide a weathered paint's streak is in the scene, at least: fixed, so zooming in does not deal the streaks again (an art pixel where that is wider). */
export const STREAK_WIDE = 0.008

/**
 * How stained a point of a `weathered` paint is, 0 to 1, worked out a pixel at a time: the twin of `stainOf` in
 * `PAINT_GLSL`. The same streaks, blotches and tide mark as the cutter's `stainAt` (sceneDoc.ts), but on the reader's
 * hashes and with lines an art pixel (`cell`) wide rather than a cell of the cut: the detail is finer than the blobs.
 */
export function weatherAt(p: Extract<PaintDoc, { kind: 'weathered' }>, q: [number, number, number], n: [number, number, number], cell: number): number {
  const seed = (p.seed ?? 0) % 9973, flat = Math.abs(n[1]) > 0.6
  const u = flat ? q[0] : Math.abs(n[0]) > Math.abs(n[2]) ? q[2] : q[0], v = flat ? q[2] : q[1]
  let k = 0
  if (!flat) {
    const w = Math.max(cell, STREAK_WIDE), col = Math.floor(u / w), every = p.every ?? 0.5, long = p.long ?? 0.3
    if (hash3(col, seed, 31) < (p.streaks ?? 0.35)) {
      const row = Math.ceil(q[1] / every), top = row * every - hash3(col, row, 32 + seed) * every * 0.2
      const d = top - q[1], len = long * (0.35 + 0.65 * hash3(col, row, 33 + seed))
      if (d >= 0 && d < len) k = Math.max(k, (1 - d / len) ** 0.8 * (0.55 + 0.45 * hash3(col, row, 34 + seed)))
    }
  }
  const mottle = p.mottle ?? 0.25
  if (mottle > 0) {
    const sz = 1 / (p.size ?? 0.08), sd = seed * 1.37, m = vnoise(u * sz + sd, v * sz - sd) * 0.65 + vnoise(u * sz * 2.9 - sd, v * sz * 2.9 + 1.7) * 0.35
    const from = 0.75 - 0.5 * mottle
    if (m > from) k = Math.max(k, Math.min(1, (m - from) / 0.18) * 0.7)
  }
  if (p.damp !== undefined && !flat) {
    const edge = p.damp + (vnoise(u * 9 + seed * 1.37, 3.3) - 0.5) * 0.06 + (hash3(Math.floor(u / Math.max(cell, STREAK_WIDE)), 7, 35 + seed) - 0.5) * cell
    if (q[1] < edge) k = Math.max(k, 0.85)
    else if (q[1] < edge + 0.05) k = Math.max(k, 0.35 * (1 - (q[1] - edge) / 0.05))
  }
  return k
}

/** A creature's own kinds of paint (creaturePaint.ts), which the reader always knows. */
const CREATURE_KINDS = new Set(['when', 'scales', 'rows', 'shine', 'blend', 'dots', 'around'])
/** No bound: a test's missing `above` or `below`. */
const OPEN = 1e30

/** Staggered scales `size` across, as the reader finds them: how far a point is from its scale's middle (1 at the seam) and the scale's number, 0 to 1. The twin of `scaleAt` in `PAINT_GLSL`. */
export function scalesAt(q: ArrayLike<number>, size: number): { out: number; id: number } {
  const j = Math.floor(q[1] / size + 0.5), off = (((j % 2) + 2) % 2) * 0.5
  const i = Math.floor(q[0] / size + off + 0.5), k = Math.floor(q[2] / size + off + 0.5)
  const out = Math.max(Math.abs(q[0] / size + off - i), Math.abs(q[1] / size - j), Math.abs(q[2] / size + off - k)) * 2
  return { out, id: hash3(i, j, k + 101) }
}

/** Whether the reader can work a paint out. */
export function paintable(q: AnyPaint, depth = 0): boolean {
  if (typeof q === 'string' || Array.isArray(q)) return true
  if (CREATURE_KINDS.has((q as { kind: string }).kind)) return true
  const p = q as Exclude<PaintDoc, string>
  if (depth > 5) return false
  switch (p.kind) {
    case 'bands': case 'bricks': case 'boards': case 'speckle': case 'hex': case 'patches': case 'clumps': case 'waves': return true
    case 'near': return paintable(p.near, depth + 1) && paintable(p.far, depth + 1)
    case 'faces': return paintable(p.side, depth + 1) && (p.top === undefined || paintable(p.top, depth + 1)) && (p.under === undefined || paintable(p.under, depth + 1))
    case 'split': return paintable(p.below, depth + 1) && paintable(p.above, depth + 1)
    case 'weathered': case 'decal': return paintable(p.paint, depth + 1)
    default: return false
  }
}

/** The paints of a scene's parts as a table for the renderer. Parts that share a paint and a placing share a material. */
export function paintTable(sources: readonly PaintSource[]): PaintTable {
  const headers: number[][] = [], body: number[][] = []
  const seen = new Map<string, number>(), materialOf: number[] = []
  // nodes and colors are numbered after the headers, which are not all known yet: they are written with numbers of
  // their own first and moved once the headers' length is
  const color = (h: string) => body.push([...rgb(h), 1]) - 1
  const colors = (list: string[]) => { const at = body.length; for (const h of list) color(h); return at }
  // a creature's own kinds: the three texels every node has (children in the second, numbers of colors in the third,
  // which are moved as the table is laid out) and then texels of plain numbers, colors in them as sRGB, never moved
  const bound = (b: { above?: number; below?: number; near?: number; within?: number } | undefined, axis: number, abs = false) =>
    !b ? [-1, -OPEN, OPEN, 0] : b.near !== undefined ? [axis, b.near, b.within ?? 0, abs ? 3 : 1] : [axis, b.above ?? -OPEN, b.below ?? OPEN, abs ? 2 : 0]
  const testTexels = (t: PaintTest) => [
    bound(t.facing, t.facing ? AXIS[t.facing.axis] : -1, t.facing?.abs),
    bound(t.place, t.place ? AXIS[t.place.axis] : -1, t.place?.abs),
    [...(t.way?.dir ?? [0, 0, 0]), t.way ? 1 : 0], bound(t.way, 0),
    [...(t.inside?.at ?? [0, 0, 0]), t.inside ? 1 : 0], [...(t.inside?.r ?? [1, 1, 1]), 0], bound(t.inside, 0),
    [t.facing?.from ?? 0, t.place?.from ?? 0, t.way?.from ?? 0, t.inside?.from ?? 0],
  ]
  const creature = (p: Exclude<CreaturePaint, string | readonly number[]>): number => {
    const raw = (...t: number[][]) => t
    const at = (head: number[], children: number[], more: number[][]) => body.push(head, [0, ...children, ...[-1, -1, -1].slice(children.length)], [-1, 0, -1, -1], ...more) - 3 - more.length
    switch (p.kind) {
      case 'when': { const a = node(p.then), b = node(p.else); return at([PAINT.when, 0, 0, 0], [a, b], testTexels(p.test)) }
      case 'scales': {
        const over = p.ramp ? -1 : node(p.over ?? 'own'), flecks = p.flecks ?? []
        return at([PAINT.scales, p.size, p.ramp ? 1 : 0, p.seam?.from ?? 2], over < 0 ? [] : [over], raw(
          [...(p.seam?.color ?? [0, 0, 0]), p.seam?.amount ?? 0], [...(p.ramp?.a ?? [0, 0, 0]), p.ramp?.t0 ?? 0], [...(p.ramp?.b ?? [0, 0, 0]), p.ramp?.t1 ?? 0], [flecks.length, 0, 0, 0],
          ...flecks.flatMap((f) => [[f.above ?? -OPEN, f.below ?? OPEN, f.amount, 0], [...f.color, 0]]),
        ))
      }
      case 'rows': { const l = node(p.lineColor), f = node(p.fill); return at([PAINT.rows, AXIS[p.axis], p.size, p.line], [l, f], []) }
      case 'shine': { const o = node(p.over); return at([PAINT.shine, p.power, p.much, 0], [o], [[...p.way, 0], [...p.color, 0]]) }
      case 'blend': { const o = node(p.over); return at([PAINT.blend, 'axis' in p.by ? AXIS[p.by.axis] : -1, p.from, p.to], [o], [[...('way' in p.by ? p.by.way : [0, 0, 0]), p.smooth ? 1 : 0], [...p.a, p.toward ? 1 : 0]]) }
      case 'dots': { const o = node(p.over); return at([PAINT.dots, p.cell, p.above, p.r], [o], [[...p.color, 0]]) }
      case 'around': { const o = node(p.paint); return at([PAINT.around, 0, 0, 0], [o], [[...p.at, 0], [...p.r, 0]]) }
    }
  }
  const node = (q: AnyPaint): number => {
    if (q === 'own') return body.push([PAINT.own, 0, 0, 0], [0, -1, -1, -1], [-1, 0, -1, -1]) - 3
    if (Array.isArray(q)) { const c = body.push([q[0], q[1], q[2], 1]) - 1; return body.push([PAINT.plain, 0, 0, 0], [0, -1, -1, -1], [c, 1, -1, -1]) - 3 }
    if (typeof q === 'object' && CREATURE_KINDS.has((q as { kind: string }).kind)) return creature(q as Exclude<CreaturePaint, string | readonly number[]>)
    const p = q as PaintDoc
    if (typeof p === 'string') { const c = color(p); return body.push([PAINT.plain, 0, 0, 0], [0, -1, -1, -1], [c, 1, -1, -1]) - 3 }
    switch (p.kind) {
      case 'bands': { const c = colors(p.colors); return body.push([PAINT.bands, AXIS[p.axis], p.size, 0], [0, -1, -1, -1], [c, p.colors.length, -1, -1]) - 3 }
      case 'bricks': { const c = colors(p.colors), l = color(p.line); return body.push([PAINT.bricks, p.size[0], p.size[1], 0], [0, -1, -1, -1], [c, p.colors.length, l, -1]) - 3 }
      case 'boards': { const c = colors(p.colors), l = color(p.line); return body.push([PAINT.boards, p.size[0], p.size[1], p.axis === 'z' ? 0 : 1], [0, -1, -1, -1], [c, p.colors.length, l, -1]) - 3 }
      case 'speckle': { const c = colors(p.colors); return body.push([PAINT.speckle, p.size, 0, 0], [0, -1, -1, -1], [c, p.colors.length, -1, -1]) - 3 }
      case 'hex': { const c = colors(p.colors), l = color(p.line), d = p.deep === undefined ? -1 : color(p.deep); return body.push([PAINT.hex, p.size, 0, 0], [0, -1, -1, -1], [c, p.colors.length, l, d]) - 3 }
      case 'patches': { const c = colors(p.colors); return body.push([PAINT.patches, p.size, 0, 0], [0, -1, -1, -1], [c, p.colors.length, -1, -1]) - 3 }
      case 'waves': { const c = colors(p.colors); return body.push([PAINT.waves, p.size, 0, 0], [0, -1, -1, -1], [c, 3, -1, -1]) - 3 }
      case 'clumps': {
        const c = colors(p.colors), base = color(p.base), seed = (p.seed ?? 0) % 9973
        return body.push([PAINT.clumps, p.size, seed, clumpCut(seed, p.amount ?? 0.3)], [0, -1, -1, -1], [c, p.colors.length, base, -1]) - 3
      }
      case 'near': { const near = node(p.near), far = node(p.far); return body.push([PAINT.near, 0, 0, 0], [0, near, far, -1], [-1, 0, -1, -1]) - 3 }
      case 'faces': { const side = node(p.side), top = p.top === undefined ? side : node(p.top), under = p.under === undefined ? side : node(p.under); return body.push([PAINT.faces, p.up ?? 0.6, 0, 0], [0, top, side, under], [-1, 0, -1, -1]) - 3 }
      case 'split': { const below = node(p.below), above = node(p.above); return body.push([PAINT.split, AXIS[p.axis], p.at, 0], [0, below, above, -1], [-1, 0, -1, -1]) - 3 }
      case 'weathered': {
        // two nodes: the stain over its paint, and one more holding the numbers the first has no room for
        const under = node(p.paint), stain = color(p.stain)
        const more = body.push([PAINT.weatherOf, p.size ?? 0.08, p.damp ?? 0, (p.seed ?? 0) % 9973], [0, -1, -1, -1], [-1, p.damp === undefined ? 0 : 1, -1, -1]) - 3
        return body.push([PAINT.weathered, p.streaks ?? 0.35, p.every ?? 0.5, p.long ?? 0.3], [0, under, more, -1], [stain, p.mottle ?? 0.25, -1, -1]) - 3
      }
      case 'decal': {
        // the paint under it, its colors, then texels of plain numbers that are never moved: where it lies, and its
        // picture, a pixel four bits (0 clear, else one more than its color's place), six to a float so each is a whole number a float holds
        const under = node(p.paint), g = decalGrid(p), c = colors(g.colors), raw: number[][] = []
        for (let i = 0; i < g.cells.length; i += DECAL_PACK * 4) raw.push([0, 1, 2, 3].map((f) => { let v = 0; for (let k = DECAL_PACK - 1; k >= 0; k--) v = v * 16 + (g.cells[i + f * DECAL_PACK + k] ?? 0); return v }))
        return body.push([PAINT.decal, g.wide, g.high, p.size], [0, under, -1, -1], [c, g.colors.length, -1, -1], [p.at[0], p.at[1], p.at[2], AXIS[p.on]], [p.side ?? 1, p.depth ?? p.size / 2, 0, 0], ...raw) - 5 - raw.length
      }
      default: throw new Error(`a ${p.kind} paint is not worked out a pixel at a time`)
    }
  }
  const roots: number[] = [], ramps: ([string, string] | undefined)[] = []
  const packed = (h: string) => { const c = rgb(h).map((v) => Math.round(v * 255)); return c[0] + c[1] * 256 + c[2] * 65536 }
  for (const s of sources) {
    // a paint the reader does not know still gets a material when the part has a ramp, with no program: the surfel's own color, lit along the ramp
    const known = paintable(s.paint)
    if (!known && !s.ramp) { materialOf.push(0); continue }
    // the map back to where the paint was written, as three rows and a shift (the identity where the part was not placed)
    const o = s.back?.([0, 0, 0]) ?? [0, 0, 0]
    const cols = [0, 1, 2].map((k) => { const e: [number, number, number] = [0, 0, 0]; e[k] = 1; const b = s.back?.(e) ?? e; return [b[0] - o[0], b[1] - o[1], b[2] - o[2]] })
    const map = [0, 1, 2].map((r) => [cols[0][r], cols[1][r], cols[2][r], o[r]])
    const key = JSON.stringify([known ? s.paint : null, s.ramp, map.map((r) => r.map((v) => +v.toFixed(5)))])
    let m = seen.get(key)
    if (m === undefined) {
      m = roots.length + 1
      seen.set(key, m)
      roots.push(known ? node(s.paint) : -1)
      ramps.push(s.ramp)
      headers.push(...map)
    }
    materialOf.push(m)
  }
  // material 0's four texels are empty; nodes and colors start after every header
  const start = (roots.length + 1) * 4
  const move = (i: number) => (i < 0 ? -1 : i + start)
  const texels: number[][] = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
  roots.forEach((r, k) => texels.push([move(r), ramps[k] ? packed(ramps[k]![0]) : 0, ramps[k] ? packed(ramps[k]![1]) : 0, ramps[k] ? 1 : 0], headers[k * 3], headers[k * 3 + 1], headers[k * 3 + 2]))
  // a node's second and third texels hold numbers of other texels; its first and a color's texel do not. Nodes are
  // told from colors by walking from the roots.
  const moved = body.map((t) => [...t])
  const walk = (i: number) => {
    const b = moved[i + 1], c = moved[i + 2]
    if (b[0] === 1) return
    b[0] = 1
    for (const k of [1, 2, 3]) if (body[i + 1][k] >= 0) { walk(body[i + 1][k]); b[k] = move(body[i + 1][k]) }
    for (const k of [0, 2, 3]) c[k] = move(body[i + 2][k])
  }
  for (const r of roots) if (r >= 0) walk(r)
  for (let i = 0; i < moved.length; i++) texels.push(moved[i])
  const rows = Math.max(1, Math.ceil(texels.length / PAINT_WIDTH))
  const data = new Float32Array(rows * PAINT_WIDTH * 4)
  texels.forEach((t, i) => data.set(t, i * 4))
  return { data, rows, materialOf, materials: roots.length }
}

/**
 * The reader: `paintAt(material, place, facing)` is the paint (sRGB) of a point of a part in its rest pose. `uPaintCell`
 * is the size of an art pixel in the scene, which every line is at least as wide as. Whole-number hashes, so every
 * graphics card picks the same brick the same color.
 */
export const PAINT_GLSL = `
uniform sampler2D uPaints;
uniform float uPaintCell, uPaintFlat;
vec4 px(int i) { return texelFetch(uPaints, ivec2(i & ${PAINT_WIDTH - 1}, i / ${PAINT_WIDTH}), 0); }
float hash3(int a, int b, int c) {
  uint h = uint(a) * 0x8da6b343u ^ uint(b) * 0xd8163841u ^ uint(c) * 0xcb1ab31fu;
  h ^= h >> 15; h *= 0x2c1b3c6du; h ^= h >> 12; h *= 0x297a2d39u; h ^= h >> 15;
  return float(h >> 8) / 16777216.;
}
vec3 pick(vec4 c, float r) { int n = int(c.y); return px(int(c.x) + min(int(r * float(n)), n - 1)).rgb; }
float vnoise(vec2 p) {
  vec2 f = floor(p), u = p - f;
  u = u * u * (3. - 2. * u);
  ivec2 i = ivec2(f);
  return mix(mix(hash3(i.x, i.y, 11), hash3(i.x + 1, i.y, 11), u.x), mix(hash3(i.x, i.y + 1, 11), hash3(i.x + 1, i.y + 1, 11), u.x), u.y);
}
float clumpsAt(vec2 p, float seed) { float s = seed * 7.31; return vnoise(vec2(p.x + s, p.y - s)) * 0.7 + vnoise(vec2(p.x * 2.7 - s, p.y * 2.7 + 3.1)) * 0.3; }
const float STREAK_WIDE = ${STREAK_WIDE.toFixed(4)};
// how stained a point of a weathered paint is: the twin of \`weatherAt\` in paint.ts
float stainOf(vec4 a, vec4 c, vec4 e, vec4 f, vec3 q, vec3 n, float cell) {
  int seed = int(e.w);
  bool lying = abs(n.y) > 0.6;
  float u = lying ? q.x : abs(n.x) > abs(n.z) ? q.z : q.x, v = lying ? q.z : q.y, k = 0.;
  if (!lying) {
    float w = max(cell, STREAK_WIDE), every = a.z, long_ = a.w;
    int col = int(floor(u / w));
    if (hash3(col, seed, 31) < a.y) {
      int row = int(ceil(q.y / every));
      float top = float(row) * every - hash3(col, row, 32 + seed) * every * 0.2;
      float d = top - q.y, len = long_ * (0.35 + 0.65 * hash3(col, row, 33 + seed));
      if (d >= 0. && d < len) k = max(k, pow(1. - d / len, 0.8) * (0.55 + 0.45 * hash3(col, row, 34 + seed)));
    }
  }
  float mottle = c.y;
  if (mottle > 0.) {
    float sz = 1. / e.y, sd = float(seed) * 1.37;
    float m = vnoise(vec2(u * sz + sd, v * sz - sd)) * 0.65 + vnoise(vec2(u * sz * 2.9 - sd, v * sz * 2.9 + 1.7)) * 0.35;
    float from = 0.75 - 0.5 * mottle;
    if (m > from) k = max(k, min(1., (m - from) / 0.18) * 0.7);
  }
  if (f.y > 0.5 && !lying) {
    float edge = e.z + (vnoise(vec2(u * 9. + float(seed) * 1.37, 3.3)) - 0.5) * 0.06 + (hash3(int(floor(u / max(cell, STREAK_WIDE))), 7, 35 + seed) - 0.5) * cell;
    if (q.y < edge) k = max(k, 0.85);
    else if (q.y < edge + 0.05) k = max(k, 0.35 * (1. - (q.y - edge) / 0.05));
  }
  return k;
}
// A creature's paint (creaturePaint.ts): \`own\` is the surfel's own color, which the surfel pass sets here. Marks laid
// over what is under them (scales, shine, blend, dots) are kept as the reader goes down the program, and laid on, last
// first, over the color it ends at; the place and facing they are laid on at are kept too.
vec3 paintOwn = vec3(1., 0., 1.);
int paintOps[8];
int paintOpCount = 0;
vec3 paintQ, paintN;
float paintCellAt;
bool paintBound(vec4 t, float v, float from) {
  if (t.x < 0.) return true;
  float m = t.w;
  if (m > 1.5) { v = abs(v); m -= 2.; }
  v -= from;
  return m > 0.5 ? abs(v - t.y) < t.z : v > t.y && v < t.z;
}
float paintAxis(vec3 v, float a) { return a < 0.5 ? v.x : a < 1.5 ? v.y : v.z; }
// the twin of creaturePaint.ts \`passes\`
bool paintPasses(int i, vec3 q, vec3 n) {
  vec4 f = px(i), p = px(i + 1), wd = px(i + 2), wb = px(i + 3), ia = px(i + 4), ir = px(i + 5), ib = px(i + 6), fr = px(i + 7);
  if (f.x >= 0. && !paintBound(f, paintAxis(n, f.x), fr.x)) return false;
  if (p.x >= 0. && !paintBound(p, paintAxis(q, p.x), fr.y)) return false;
  if (wd.w > 0.5 && !paintBound(vec4(0., wb.yzw), dot(n, wd.xyz), fr.z)) return false;
  if (ia.w > 0.5) { vec3 d = (q - ia.xyz) / ir.xyz; if (!paintBound(vec4(0., ib.yzw), dot(d, d), fr.w)) return false; }
  return true;
}
// staggered scales \`size\` across: how far from the middle (1 at the seam) and a number for the scale (\`scalesAt\` in paint.ts is the twin)
vec2 scaleAt(vec3 q, float size) {
  float j = floor(q.y / size + 0.5), off = mod(j, 2.) * 0.5;
  float i = floor(q.x / size + off + 0.5), k = floor(q.z / size + off + 0.5);
  float out_ = max(max(abs(q.x / size + off - i), abs(q.y / size - j)), abs(q.z / size + off - k)) * 2.;
  return vec2(out_, hash3(int(i), int(j), int(k) + 101));
}
vec3 paintOp(int node, vec3 c) {
  vec4 a = px(node);
  int kind = int(a.x);
  vec3 q = paintQ, n = paintN;
  if (kind == ${PAINT.scales}) {
    if (uPaintFlat > 0.5) return c;
    vec2 sc = scaleAt(q, a.y);
    int count = int(px(node + 6).x);
    for (int f = 0; f < 6; f++) {
      if (f >= count) break;
      vec4 fl = px(node + 7 + f * 2);
      if (sc.y > fl.x && sc.y < fl.y) { c = mix(c, px(node + 8 + f * 2).rgb, fl.z); break; }
    }
    // the seam at least an art pixel wide, and only where a scale is a few pixels across: seen from further off,
    // a seam to every three or four pixels is a dark mesh over the hide, not scales
    vec4 seam = px(node + 3);
    float shows = smoothstep(3., 6., a.y / max(paintCellAt, 1e-6));
    if (a.w < 1.5 && sc.x > max(0.3, min(a.w, 1. - paintCellAt / a.y))) c = mix(c, seam.rgb, seam.w * shows);
    return c;
  }
  if (kind == ${PAINT.shine}) {
    if (uPaintFlat > 0.5) return c;
    float d = max(0., dot(n, px(node + 3).xyz));
    return mix(c, px(node + 4).rgb, a.z * pow(d, a.y));
  }
  if (kind == ${PAINT.blend}) {
    vec4 w = px(node + 3);
    float v = a.y < 0. ? dot(n, w.xyz) : paintAxis(n, a.y);
    float t = clamp((v - a.z) / (a.w - a.z), 0., 1.);
    if (w.w > 0.5) t = t * t * (3. - 2. * t);
    vec4 e = px(node + 4);
    return e.w > 0.5 ? mix(c, e.rgb, t) : mix(e.rgb, c, t);
  }
  if (kind == ${PAINT.dots}) {
    if (uPaintFlat > 0.5) return c;
    vec3 g = floor(q / a.y + 0.5);
    if (hash3(int(g.x), int(g.y), int(g.z) + 211) > a.z && length(q - g * a.y) < max(a.w, paintCellAt)) return px(node + 3).rgb;
    return c;
  }
  return c;
}
// \`near\` is which side of a near paint the surfel lies on, worked out when the scene was cut
vec3 paintRaw(int m, vec3 w, vec3 facing, float near, out float stain, out vec3 stained);
vec3 paintAt(int m, vec3 w, vec3 facing, float near) {
  float stain; vec3 stained;
  vec3 under = paintRaw(m, w, facing, near, stain, stained);
  for (int k = 7; k >= 0; k--) if (k < paintOpCount) under = paintOp(paintOps[k], under);
  return mix(under, stained, stain);
}
vec3 paintRaw(int m, vec3 w, vec3 facing, float near, out float stain, out vec3 stained) {
  stain = 0.; stained = vec3(0.);
  vec4 r0 = px(m * 4 + 1), r1 = px(m * 4 + 2), r2 = px(m * 4 + 3);
  vec3 q = vec3(dot(r0.xyz, w) + r0.w, dot(r1.xyz, w) + r1.w, dot(r2.xyz, w) + r2.w);
  vec3 n = normalize(vec3(dot(r0.xyz, facing), dot(r1.xyz, facing), dot(r2.xyz, facing)));
  // an art pixel, measured where the paint was written
  float cell = uPaintCell * length(r0.xyz);
  int node = int(px(m * 4).x);
  paintOpCount = 0; paintQ = q; paintN = n; paintCellAt = cell;
  for (int it = 0; it < 16; it++) {
    vec4 a = px(node), b = px(node + 1), c = px(node + 2);
    int kind = int(a.x);
    // a creature's own kinds (creaturePaint.ts)
    if (kind == ${PAINT.own}) return paintOwn;
    if (kind == ${PAINT.when}) { node = int(paintPasses(node + 3, q, n) ? b.y : b.z); continue; }
    if (kind == ${PAINT.around}) {
      // the facing worked out here, from the ellipsoid the paint names: a pixel at a time, not a surfel at a time
      vec3 r = px(node + 4).xyz;
      n = normalize((q - px(node + 3).xyz) / (r * r)); paintN = n;
      node = int(b.y); continue;
    }
    if (kind == ${PAINT.rows}) {
      float v = paintAxis(q, a.y) / a.z;
      node = int(uPaintFlat < 0.5 && v - floor(v) < max(a.w, cell / a.z) ? b.y : b.z); continue;
    }
    if (kind == ${PAINT.scales}) {
      if (a.z > 0.5) {
        vec4 ra = px(node + 4), rb = px(node + 5);
        if (uPaintFlat > 0.5) return ra.rgb;
        return mix(ra.rgb, rb.rgb, ra.w + rb.w * scaleAt(q, a.y).y);
      }
      if (paintOpCount < 8) { paintOps[paintOpCount] = node; paintOpCount++; }
      node = int(b.y); continue;
    }
    if (kind == ${PAINT.shine} || kind == ${PAINT.blend} || kind == ${PAINT.dots}) {
      if (paintOpCount < 8) { paintOps[paintOpCount] = node; paintOpCount++; }
      node = int(b.y); continue;
    }
    if (kind == ${PAINT.faces}) { node = int(n.y > a.y ? b.y : n.y < -a.y ? b.w : b.z); continue; }
    if (kind == ${PAINT.split}) { int ax = int(a.y); node = int((ax == 0 ? q.x : ax == 1 ? q.y : q.z) < a.z ? b.y : b.z); continue; }
    if (kind == ${PAINT.near}) { node = int(near > 0.5 ? b.y : b.z); continue; }
    // years of weather over another paint: the stain worked out here, then the paint under it (never in flat paint)
    if (kind == ${PAINT.weathered}) {
      if (uPaintFlat < 0.5) { int e = int(b.z); stain = stainOf(a, c, px(e), px(e + 2), q, n, cell); stained = px(int(c.x)).rgb; }
      node = int(b.y); continue;
    }
    // a small picture laid on the surface (\`decalPixel\` in sceneDoc.ts is the twin): its pixel's color, or on to the paint under it
    if (kind == ${PAINT.decal}) {
      vec4 e = px(node + 3), g = px(node + 4);
      int ax = int(e.w);
      vec3 d = q - e.xyz;
      if ((ax == 0 ? n.x : ax == 1 ? n.y : n.z) * g.x > ${DECAL_FACING.toFixed(2)} && abs(ax == 0 ? d.x : ax == 1 ? d.y : d.z) < g.y) {
        float u = ax == 0 ? -d.z * g.x : ax == 1 ? d.x : d.x * g.x, v = ax == 1 ? -d.z * g.x : d.y;
        float one = a.w / a.z, col = floor(u / one + a.y * 0.5), row = floor(a.z * 0.5 - v / one);
        if (col >= 0. && col < a.y && row >= 0. && row < a.z) {
          int k = int(row) * int(a.y) + int(col), r = k % ${6*4};
          vec4 t = px(node + 5 + k / ${6*4});
          int at = (int(r < 6 ? t.x : r < 12 ? t.y : r < 18 ? t.z : t.w) >> (4 * (r % 6))) & 15;
          if (at > 0) return px(int(c.x) + at - 1).rgb;
        }
      }
      node = int(b.y); continue;
    }
    // flat paint: a pattern is its commonest color alone (a clump paint's is its base), as a cel painter fills a shape
    if (uPaintFlat > 0.5) return px(int(kind == ${PAINT.clumps} ? c.z : c.x)).rgb;
    if (kind == ${PAINT.patches}) {
      float k = 0.5 / max(a.y, cell * 2.);
      vec3 s = q * k;
      float wob = (sin(s.x * 7.3 + s.z * 3.1 + s.y * 1.7) + sin(s.z * 8.7 - s.x * 2.3 + s.y * 5.1) + sin((s.x + s.z) * 13.1 + s.y * 9.7) * 0.5) / 2.5;
      int count = int(c.y);
      return px(int(c.x) + clamp(int(floor((wob + 1.) / 2. * float(count))), 0, count - 1)).rgb;
    }
    if (kind == ${PAINT.clumps}) {
      float size = max(a.y, cell * 3.);
      if (clumpsAt(vec2(q.x + q.y * 0.3, q.z - q.y * 0.3) / size, a.z) <= a.w) return px(int(c.z)).rgb;
      // which color a clump takes: the nearest of points on a jittered grid a clump and a half apart
      float g = size * 1.5, best = 1e9, r = 0.;
      ivec2 at = ivec2(floor(q.xz / g));
      int seed = int(a.z);
      for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
        ivec2 p = at + ivec2(i, j);
        vec2 d = (vec2(p) + vec2(hash3(p.x, p.y, seed + 5), hash3(p.x, p.y, seed + 6))) * g - q.xz;
        float dd = dot(d, d);
        if (dd < best) { best = dd; r = pow(hash3(p.x, p.y, seed + 7), 1.6); }
      }
      return pick(c, r);
    }
    if (kind == ${PAINT.waves}) {
      float k = 6.2831853 / a.y, mm = a.y / (6.2831853 / 40.);
      float top = cos(min(0.9, 20. * cell * (0.157 / a.y)));
      float line = sin(q.z * k + sin(q.x * 5. / mm) * 2.2);
      float run = hash3(int(floor((q.x * 3. + q.z * 9.) / mm)), int(floor(q.z * 6.4 / mm)), 4);
      return px(int(c.x) + (line > top && run > 0.5 ? 1 : line < -0.8 && run < 0.6 ? 2 : 0)).rgb;
    }
    if (kind == ${PAINT.bands}) {
      int ax = int(a.y), count = int(c.y);
      float size = max(a.z, cell);
      int i = int(floor((ax == 0 ? q.x : ax == 1 ? q.y : q.z) / size)) % count;
      return px(int(c.x) + (i < 0 ? i + count : i)).rgb;
    }
    if (kind == ${PAINT.bricks}) {
      float wide = max(a.y, cell * 2.5), high = max(a.z, cell * 2.2);
      // along the wall: whichever of x and z the surface runs along
      float u = abs(n.x) > abs(n.z) ? q.z : q.x;
      // on a top or an underside the courses run across the floor, not up it: there every point is at one height, so
      // rows by height changed from pixel to pixel as a maze of two colors
      bool level = abs(n.y) > 0.7;
      float v = level ? q.z : q.y;
      if (level) u = q.x;
      float row = floor(v / high), fy = v / high - row;
      float along = u / wide + mod(row, 2.) * 0.5, col = floor(along), fx = along - col;
      if (fy < min(0.4, cell / high) || fx < min(0.3, cell * 0.8 / wide)) return px(int(c.z)).rgb;
      return pick(c, hash3(int(row), int(col), 1));
    }
    if (kind == ${PAINT.boards}) {
      float len = max(a.y, cell * 4.), wide = max(a.z, cell * 2.5);
      float u = a.w > 0.5 ? q.x : q.z, v = a.w > 0.5 ? q.z : q.x;
      float row = floor(v / wide), fv = v / wide - row;
      float along = u / len + hash3(int(row), 0, 5), col = floor(along), fu = along - col;
      if (fv < min(0.3, cell * 0.7 / wide) || fu < min(0.15, cell * 0.7 / len)) return px(int(c.z)).rgb;
      return pick(c, hash3(int(row), int(col), 6));
    }
    if (kind == ${PAINT.speckle}) {
      float size = max(a.y, cell), r = hash3(int(floor(q.x / size)), int(floor(q.y / size)), int(floor(q.z / size)));
      return pick(c, r * r);
    }
    if (kind == ${PAINT.hex}) {
      bool deep = c.w >= 0.;
      float wide = max(a.y, cell * (deep ? 5. : 3.5)), dy = wide * 0.8660254;
      float edge = 1. - min(0.45, cell * 1.1 / (wide / 2.));
      // on a floor the cells lie in x and z; on a wall, along the wall and up
      bool lying = abs(n.y) > 0.6;
      float u = lying ? q.x : abs(n.x) > abs(n.z) ? q.z : q.x, v = lying ? q.z : q.y;
      float best = 1e9, col = 0., row = 0., du = 0., dv = 0., r0i = floor(v / dy + 0.5);
      for (int k = -1; k <= 1; k++) {
        float r = r0i + float(k), shift = mod(r, 2.) * 0.5, cc = floor(u / wide - shift + 0.5);
        float x = u - (cc + shift) * wide, y = v - r * dy, d = x * x + y * y;
        if (d < best) { best = d; col = cc; row = r; du = abs(x); dv = abs(y); }
      }
      float mid = max(du, du * 0.5 + dv * 0.8660254) / (wide / 2.);
      if (mid > edge) return px(int(c.z)).rgb;
      if (deep && mid < 0.42) return px(int(c.w)).rgb;
      float h = hash3(int(col), int(row), 2);
      return pick(c, h * h);
    }
    return px(int(c.x)).rgb;
  }
  return vec3(1., 0., 1.);
}`
