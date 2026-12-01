import type { PaintDoc } from '../sceneDoc.ts'

/**
 * Paint worked out a pixel at a time. A part's paint, as its description wrote it, is laid out as a small program in a
 * table the renderer reads: the surfel pass then works each pixel's paint out from where the pixel lies on the part (in
 * the rest pose, so the paint rides with what moves) and which way the surface faces, instead of taking the one color
 * its surfel was cut with. A brick's mortar is then a pixel wide however coarsely the scene was cut.
 *
 * The table is texels of four floats, `PAINT_WIDTH` a row, addressed by one running number:
 *
 *   material m (1 and up; 0 is "the surfel's own color"): four texels from 4m
 *     [its first node, -, -, -] and three rows of the map from the scene to where the paint was written (x y z, shift)
 *   a node: three texels
 *     [kind, a, b, c]  [d, child, child, child]  [first color, how many, the line's color, the deep color]  (colors by number, -1 for none)
 *   a color: one texel, sRGB 0 to 1
 *
 * `PAINT_GLSL` is the reader. Kinds the reader does not know (pieces, key, near, waves, clumps, patches) and parts whose
 * blobs carry more than paint (ink, strokes, grime, the scene's cover) keep material 0.
 */
export const PAINT_WIDTH = 256
/** A node's kind. */
export const PAINT = { plain: 1, bands: 2, bricks: 3, boards: 4, speckle: 5, hex: 6, faces: 7, split: 8 } as const

/** A part's paint and how to get from the scene to where it was written. */
export interface PaintSource { paint: PaintDoc; back?: (p: [number, number, number]) => [number, number, number]; dressed?: boolean }

/** The table, and each part's material in it. @internal */
export interface PaintTable { data: Float32Array; rows: number; materialOf: number[]; materials: number }

const AXIS = { x: 0, y: 1, z: 2 } as const
const rgb = (h: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number]

/** Whether the reader can work a paint out. */
export function paintable(p: PaintDoc, depth = 0): boolean {
  if (typeof p === 'string') return true
  if (depth > 5) return false
  switch (p.kind) {
    case 'bands': case 'bricks': case 'boards': case 'speckle': case 'hex': return true
    case 'faces': return paintable(p.side, depth + 1) && (p.top === undefined || paintable(p.top, depth + 1)) && (p.under === undefined || paintable(p.under, depth + 1))
    case 'split': return paintable(p.below, depth + 1) && paintable(p.above, depth + 1)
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
  const node = (p: PaintDoc): number => {
    if (typeof p === 'string') { const c = color(p); return body.push([PAINT.plain, 0, 0, 0], [0, -1, -1, -1], [c, 1, -1, -1]) - 3 }
    switch (p.kind) {
      case 'bands': { const c = colors(p.colors); return body.push([PAINT.bands, AXIS[p.axis], p.size, 0], [0, -1, -1, -1], [c, p.colors.length, -1, -1]) - 3 }
      case 'bricks': { const c = colors(p.colors), l = color(p.line); return body.push([PAINT.bricks, p.size[0], p.size[1], 0], [0, -1, -1, -1], [c, p.colors.length, l, -1]) - 3 }
      case 'boards': { const c = colors(p.colors), l = color(p.line); return body.push([PAINT.boards, p.size[0], p.size[1], p.axis === 'z' ? 0 : 1], [0, -1, -1, -1], [c, p.colors.length, l, -1]) - 3 }
      case 'speckle': { const c = colors(p.colors); return body.push([PAINT.speckle, p.size, 0, 0], [0, -1, -1, -1], [c, p.colors.length, -1, -1]) - 3 }
      case 'hex': { const c = colors(p.colors), l = color(p.line), d = p.deep === undefined ? -1 : color(p.deep); return body.push([PAINT.hex, p.size, 0, 0], [0, -1, -1, -1], [c, p.colors.length, l, d]) - 3 }
      case 'faces': { const side = node(p.side), top = p.top === undefined ? side : node(p.top), under = p.under === undefined ? side : node(p.under); return body.push([PAINT.faces, p.up ?? 0.6, 0, 0], [0, top, side, under], [-1, 0, -1, -1]) - 3 }
      case 'split': { const below = node(p.below), above = node(p.above); return body.push([PAINT.split, AXIS[p.axis], p.at, 0], [0, below, above, -1], [-1, 0, -1, -1]) - 3 }
      default: throw new Error(`a ${p.kind} paint is not worked out a pixel at a time`)
    }
  }
  const roots: number[] = []
  for (const s of sources) {
    if (s.dressed || !paintable(s.paint)) { materialOf.push(0); continue }
    // the map back to where the paint was written, as three rows and a shift (the identity where the part was not placed)
    const o = s.back?.([0, 0, 0]) ?? [0, 0, 0]
    const cols = [0, 1, 2].map((k) => { const e: [number, number, number] = [0, 0, 0]; e[k] = 1; const b = s.back?.(e) ?? e; return [b[0] - o[0], b[1] - o[1], b[2] - o[2]] })
    const map = [0, 1, 2].map((r) => [cols[0][r], cols[1][r], cols[2][r], o[r]])
    const key = JSON.stringify([s.paint, map.map((r) => r.map((v) => +v.toFixed(5)))])
    let m = seen.get(key)
    if (m === undefined) {
      m = roots.length + 1
      seen.set(key, m)
      roots.push(node(s.paint))
      headers.push(...map)
    }
    materialOf.push(m)
  }
  // material 0's four texels are empty; nodes and colors start after every header
  const start = (roots.length + 1) * 4
  const move = (i: number) => (i < 0 ? -1 : i + start)
  const texels: number[][] = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]
  roots.forEach((r, k) => texels.push([move(r), 0, 0, 0], headers[k * 3], headers[k * 3 + 1], headers[k * 3 + 2]))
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
  for (const r of roots) walk(r)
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
uniform float uPaintCell;
vec4 px(int i) { return texelFetch(uPaints, ivec2(i & ${PAINT_WIDTH - 1}, i / ${PAINT_WIDTH}), 0); }
float hash3(int a, int b, int c) {
  uint h = uint(a) * 0x8da6b343u ^ uint(b) * 0xd8163841u ^ uint(c) * 0xcb1ab31fu;
  h ^= h >> 15; h *= 0x2c1b3c6du; h ^= h >> 12; h *= 0x297a2d39u; h ^= h >> 15;
  return float(h >> 8) / 16777216.;
}
vec3 pick(vec4 c, float r) { int n = int(c.y); return px(int(c.x) + min(int(r * float(n)), n - 1)).rgb; }
vec3 paintAt(int m, vec3 w, vec3 facing) {
  vec4 r0 = px(m * 4 + 1), r1 = px(m * 4 + 2), r2 = px(m * 4 + 3);
  vec3 q = vec3(dot(r0.xyz, w) + r0.w, dot(r1.xyz, w) + r1.w, dot(r2.xyz, w) + r2.w);
  vec3 n = normalize(vec3(dot(r0.xyz, facing), dot(r1.xyz, facing), dot(r2.xyz, facing)));
  // an art pixel, measured where the paint was written
  float cell = uPaintCell * length(r0.xyz);
  int node = int(px(m * 4).x);
  for (int it = 0; it < 7; it++) {
    vec4 a = px(node), b = px(node + 1), c = px(node + 2);
    int kind = int(a.x);
    if (kind == ${PAINT.faces}) { node = int(n.y > a.y ? b.y : n.y < -a.y ? b.w : b.z); continue; }
    if (kind == ${PAINT.split}) { int ax = int(a.y); node = int((ax == 0 ? q.x : ax == 1 ? q.y : q.z) < a.z ? b.y : b.z); continue; }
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
      float row = floor(q.y / high), fy = q.y / high - row;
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
