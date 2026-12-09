import { Blobs, quatFacing, type Vec3 } from '../splat-core/blobs.ts'
import { recordClip, type Rigged } from './glb.ts'
import { axisAngle, emptySkin, mulQ, setWeights, Skeleton, type Bone } from './rig.ts'

/**
 * A flat picture (a pixel-art sprite seen from the side) made into rigged splats: a thing with a front, a back and
 * a thickness, bones and moves, that every style can draw and a sprite sheet can be baked from.
 *
 * A picture holds no depth, so the depth is a rule, written down in a recipe beside the picture:
 * the sprite is cut out of its background, split into parts by outlines drawn over it (a body, a jaw, a tail fin),
 * and each part is either puffed up like a pillow (`round`: thick in its middle, rounding off toward the sprite's
 * edge) or kept a flat sheet (`flat`: fins, spines). The far side is the near side again, so from the picture's own
 * view the result is the picture. Bones are dots on the picture, and a part hangs on one bone or is shared out along
 * a chain of them, so a tail bends. Moves are turns of bones that repeat a whole number of times a loop.
 *
 * Everything here is in the picture's own pixels (x to the right, y down) until the last step, which stands the
 * sprite on the floor `height` tall, facing +z.
 */

/** A picture as bytes: red, green, blue, alpha per pixel, rows from the top. */
export interface SpriteImage { width: number; height: number; data: ArrayLike<number> }

/** A point on the picture, in its own pixels. */
export type Px = [x: number, y: number]

/** One part of a sprite. */
export interface LiftPart {
  /** What it is, for messages. */
  name: string
  /** Outlines round its pixels (each a polygon). The part with none takes every pixel no part before it took. */
  region?: Px[][]
  /**
   * `round` is puffed up from the sprite's edge inward; `flat` is a sheet of one thickness; `ball` is a sphere as
   * big as the part's own pixels cover, about their middle (a lure, an eye on a stalk), whatever `thick` says.
   */
  shape: 'round' | 'flat' | 'ball'
  /** Half its thickness at its thickest, in pixels. */
  thick: number
  /** It gives its own light: its colors are drawn at full strength and its blobs marked in `Rigged.glow`. */
  glow?: boolean
  /** For a round part, how far in from the edge it reaches full thickness, in pixels (`thick` when left out: a round rim). */
  rim?: number
  /**
   * It lies on top of whatever is drawn under it (a side fin over the body, an eye), on both sides: the part under it
   * is filled in beneath, and the far side's copy hangs on the bone named `<bone>.far` when there is one. Its bones
   * with no `z` of their own stand on that surface (the far side's on the far surface), so a fin hinged there
   * swings out from the body, not through it.
   */
  over?: boolean
  /** The bone it hangs on, or several: then it is shared out along the line through them, so it bends. */
  bones: string[]
}

/** A bone: a dot on the picture. The first is the root. */
export interface LiftBone { name: string; parent?: string; at: Px; z?: number }

/** One bone's swing in a move: `bias` + `degrees` · sin, `times` whole swings a loop, starting `phase` of a swing in. */
export interface LiftTrack { bone: string; axis: 'x' | 'y' | 'z'; degrees: number; times?: number; phase?: number; bias?: number }

/** A move: every track swings at once, and the whole repeats every `seconds`. */
export interface LiftMove { name: string; seconds: number; tracks: LiftTrack[] }

/** How a picture becomes a rigged thing. */
export interface LiftRecipe {
  name: string
  /** The sprite's own size in art pixels, when the picture is a blown-up copy (a screenshot): it is read at each pixel's middle. */
  grid?: [cols: number, rows: number]
  /** What is not sprite: `alpha` is see-through pixels, `corner` whatever joins the picture's edge in its corner's color. */
  background?: 'alpha' | 'corner'
  /** How near the corner's color counts as background, 0 to 1 a channel (0.06). */
  tolerance?: number
  /**
   * The dark line round the sprite's edge. `drop` peels it off. `fill` keeps its pixels but paints those of round
   * parts and balls in the nearest color inside: left dark, the line is the whole rim of a puffed-up part, a black
   * stripe down the middle of the thing seen end on. Styles that draw outlines draw their own.
   */
  outline?: 'keep' | 'drop' | 'fill'
  /** How tall it stands. */
  height: number
  /** How far off the floor its lowest pixel is. */
  float?: number
  parts: LiftPart[]
  bones: LiftBone[]
  moves: LiftMove[]
}

/** Keys a second in a recorded move. */
export const LIFT_FPS = 24
/** A disc's width as a share of a pixel. */
const DISC = 0.62
/** A disc's thickness as a share of its width. */
const FLAT = 0.18
/** A flat part thinner than this is one sheet, not two. */
const ONE_SHEET = 0.75
/** How dark a pixel on the sprite's edge is to count as its outline. */
const OUTLINE_UNDER = 0.13
/** How far an `over` part stands off what it lies on, in pixels. */
const OVER_GAP = 0.4

/** The dark pixels on the edge of the sprite, and those just inside them (a line two pixels thick). */
export function outlinePixels(image: SpriteImage, mask: Uint8Array): Uint8Array {
  const { width: W, height: H, data: D } = image
  const line = new Uint8Array(W * H)
  const dark = (i: number) => (0.2126 * D[i * 4] + 0.7152 * D[i * 4 + 1] + 0.0722 * D[i * 4 + 2]) / 255 < OUTLINE_UNDER
  for (let pass = 1; pass <= 2; pass++) {
    const out = (x: number, y: number) => x < 0 || y < 0 || x >= W || y >= H || !mask[y * W + x] || (pass === 2 && line[y * W + x] === 1)
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x
      if (mask[i] && !line[i] && dark(i) && (out(x + 1, y) || out(x - 1, y) || out(x, y + 1) || out(x, y - 1))) line[i] = pass
    }
  }
  return line
}

/** A blown-up picture read back at its own size: each art pixel is the picture's color at its middle. */
export function artPixels(image: SpriteImage, cols: number, rows: number): SpriteImage {
  const data = new Uint8ClampedArray(cols * rows * 4)
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const sx = Math.min(image.width - 1, Math.floor((x + 0.5) * image.width / cols))
    const sy = Math.min(image.height - 1, Math.floor((y + 0.5) * image.height / rows))
    for (let k = 0; k < 4; k++) data[(y * cols + x) * 4 + k] = image.data[(sy * image.width + sx) * 4 + k]
  }
  return { width: cols, height: rows, data }
}

/** Which pixels are sprite (1) and which background (0). */
export function spriteMask(image: SpriteImage, recipe: Pick<LiftRecipe, 'background' | 'tolerance' | 'outline'>): Uint8Array {
  const { width: W, height: H, data: D } = image
  const mask = new Uint8Array(W * H)
  if ((recipe.background ?? 'alpha') === 'alpha') {
    for (let i = 0; i < W * H; i++) mask[i] = D[i * 4 + 3] > 127 ? 1 : 0
  } else {
    // flood in from the edge through pixels in the corner's color, so the same color inside the sprite stays
    const tol = (recipe.tolerance ?? 0.06) * 255
    const like = (i: number) => Math.abs(D[i * 4] - D[0]) <= tol && Math.abs(D[i * 4 + 1] - D[1]) <= tol && Math.abs(D[i * 4 + 2] - D[2]) <= tol
    mask.fill(1)
    const queue: number[] = []
    const visit = (x: number, y: number) => { const i = y * W + x; if (x >= 0 && y >= 0 && x < W && y < H && mask[i] && like(i)) { mask[i] = 0; queue.push(i) } }
    for (let x = 0; x < W; x++) { visit(x, 0); visit(x, H - 1) }
    for (let y = 0; y < H; y++) { visit(0, y); visit(W - 1, y) }
    while (queue.length) { const i = queue.pop()!, x = i % W, y = (i - x) / W; visit(x + 1, y); visit(x - 1, y); visit(x, y + 1); visit(x, y - 1) }
  }
  if (recipe.outline === 'drop') {
    const line = outlinePixels(image, mask)
    for (let i = 0; i < W * H; i++) if (line[i] === 1) mask[i] = 0
  }
  return mask
}

function inside(p: Px[], x: number, y: number) {
  let on = false
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) on = !on
  }
  return on
}

/**
 * Which part each sprite pixel belongs to (-1 for background), and for a pixel an `over` part took, the part
 * drawn under it (-1 for none). Parts earlier in the list take a pixel first.
 */
export function spriteParts(image: SpriteImage, mask: Uint8Array, parts: LiftPart[]): { owner: Int16Array; under: Int16Array } {
  const { width: W, height: H } = image
  const owner = new Int16Array(W * H).fill(-1), under = new Int16Array(W * H).fill(-1)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x
    if (!mask[i]) continue
    for (let p = 0; p < parts.length; p++) {
      const part = parts[p]
      if (part.region && !part.region.some((poly) => inside(poly, x + 0.5, y + 0.5))) continue
      if (owner[i] < 0) { owner[i] = p; if (!part.over) break } else if (!part.over) { under[i] = p; break }
    }
  }
  return { owner, under }
}

/** How far each marked pixel is from the nearest unmarked one, in pixels (a pixel on the edge is 0.5). */
export function edgeDistance(on: Uint8Array, W: number, H: number): Float32Array {
  const d = new Float32Array(W * H)
  const big = W + H
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : d[y * W + x])
  for (let i = 0; i < W * H; i++) d[i] = on[i] ? big : 0
  const R = Math.SQRT2
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x
    if (d[i]) d[i] = Math.min(d[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + R, at(x + 1, y - 1) + R)
  }
  for (let y = H - 1; y >= 0; y--) for (let x = W - 1; x >= 0; x--) {
    const i = y * W + x
    if (d[i]) d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + R, at(x - 1, y + 1) + R)
  }
  for (let i = 0; i < W * H; i++) if (d[i]) d[i] -= 0.5
  return d
}

/** A move's pose: every track's swing at `t` seconds, laid on the rest pose. */
export function liftPose(move: LiftMove): (sk: Skeleton, t: number) => void {
  const AX: Record<string, Vec3> = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] }
  return (sk, t) => {
    sk.reset()
    for (const k of move.tracks) {
      const b = sk.index(k.bone)
      const a = (k.bias ?? 0) + k.degrees * Math.sin(2 * Math.PI * ((k.times ?? 1) * t / move.seconds + (k.phase ?? 0)))
      sk.setRotation(b, mulQ(sk.rotation.subarray(b * 4, b * 4 + 4), axisAngle(AX[k.axis], a * Math.PI / 180)))
    }
  }
}

/** What is wrong with a recipe, each as `where: what`; none when it is sound. */
export function checkRecipe(r: LiftRecipe): string[] {
  const bad: string[] = []
  const names = new Set<string>()
  if (!(r.height > 0)) bad.push('height: must be over 0')
  if (!r.bones?.length) bad.push('bones: needs at least one')
  r.bones?.forEach((b, i) => {
    if (names.has(b.name)) bad.push(`bones[${i}]: two bones are named ${b.name}`)
    if (i === 0 && b.parent) bad.push('bones[0]: the first bone is the root and has no parent')
    if (i > 0 && !names.has(b.parent ?? r.bones[0].name)) bad.push(`bones[${i}].parent: no bone ${b.parent} before ${b.name}`)
    names.add(b.name)
  })
  if (!r.parts?.length) bad.push('parts: needs at least one')
  r.parts?.forEach((p, i) => {
    if (!(p.thick >= 0)) bad.push(`parts[${i}].thick: must be 0 or more`)
    if (!p.bones?.length) bad.push(`parts[${i}].bones: ${p.name} hangs on no bone`)
    for (const b of p.bones ?? []) if (!names.has(b)) bad.push(`parts[${i}].bones: no bone ${b}`)
    if (!p.region && p.over) bad.push(`parts[${i}]: a part that lies over others needs a region`)
  })
  r.moves?.forEach((m, i) => {
    if (!(m.seconds > 0)) bad.push(`moves[${i}].seconds: must be over 0`)
    m.tracks.forEach((k, j) => {
      if (!names.has(k.bone)) bad.push(`moves[${i}].tracks[${j}]: no bone ${k.bone}`)
      if (!Number.isInteger(k.times ?? 1)) bad.push(`moves[${i}].tracks[${j}].times: must be a whole number, so the move loops`)
    })
  })
  return bad
}

/** The picture as a rigged thing, by its recipe. Throws with the recipe's faults when it has any. */
export function liftSprite(picture: SpriteImage, recipe: LiftRecipe): Rigged {
  const faults = checkRecipe(recipe)
  if (faults.length) throw new Error(faults.join('; '))
  const image = recipe.grid ? artPixels(picture, recipe.grid[0], recipe.grid[1]) : picture
  const { width: W, height: H, data: D } = image
  const mask = spriteMask(image, recipe)
  const { parts } = recipe
  const { owner, under } = spriteParts(image, mask, parts)

  // each part's pixels: its own, and for the part drawn under an `over` part, those too, in the nearest color of its own
  const N = W * H
  const mine = parts.map(() => new Uint8Array(N))
  const colorOf = parts.map(() => new Int32Array(N).fill(-1)) // the pixel a pixel takes its color from
  for (let i = 0; i < N; i++) {
    if (owner[i] >= 0) { mine[owner[i]][i] = 1; colorOf[owner[i]][i] = i }
    if (under[i] >= 0) mine[under[i]][i] = 1
  }
  const line = recipe.outline === 'fill' ? outlinePixels(image, mask) : undefined
  parts.forEach((part, p) => {
    const from = colorOf[p]
    if (line && part.shape !== 'flat') {
      // the outline's pixels take a color from inside, unless the part is all outline
      let inner = 0
      for (let i = 0; i < N; i++) if (from[i] >= 0 && !line[i]) inner++
      if (inner) for (let i = 0; i < N; i++) if (from[i] >= 0 && line[i]) from[i] = -1
    }
    let edge: number[] = []
    for (let i = 0; i < N; i++) if (from[i] >= 0) edge.push(i)
    while (edge.length) {
      const next: number[] = []
      for (const i of edge) {
        const x = i % W, y = (i - x) / W
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = x + dx, ny = y + dy, j = ny * W + nx
          if (nx >= 0 && ny >= 0 && nx < W && ny < H && mine[p][j] && from[j] < 0) { from[j] = from[i]; next.push(j) }
        }
      }
      edge = next
    }
  })

  // thickness: round parts puff up from the edge of everything round together, so no seam pinches where two meet
  const solid = new Uint8Array(N)
  parts.forEach((part, p) => { if (part.shape === 'round' && !part.over) for (let i = 0; i < N; i++) if (mine[p][i]) solid[i] = 1 })
  const fromEdge = edgeDistance(solid, W, H)
  const half = parts.map((part, p) => {
    const h = new Float32Array(N)
    const own = part.shape === 'round' && part.over ? edgeDistance(mine[p], W, H) : fromEdge
    const rim = Math.max(0.5, part.rim ?? part.thick)
    let cx = 0, cy = 0, area = 0
    if (part.shape === 'ball') for (let i = 0; i < N; i++) if (mine[p][i]) { cx += i % W + 0.5; cy += Math.floor(i / W) + 0.5; area++ }
    cx /= area || 1; cy /= area || 1
    const R = Math.sqrt(area / Math.PI)
    for (let i = 0; i < N; i++) {
      if (!mine[p][i]) continue
      if (part.shape === 'flat') h[i] = part.thick
      else if (part.shape === 'ball') h[i] = Math.sqrt(Math.max(0.25, R * R - (i % W + 0.5 - cx) ** 2 - (Math.floor(i / W) + 0.5 - cy) ** 2))
      else { const u = Math.min(1, own[i] / rim); h[i] = part.thick * Math.sqrt(1 - (1 - u) * (1 - u)) }
    }
    return h
  })
  // what an `over` part lies on: the thickness of the part under it there
  const bed = new Float32Array(N)
  for (let i = 0; i < N; i++) if (under[i] >= 0) bed[i] = half[under[i]][i]

  // the sprite's box, and the picture's pixels turned into the world: on the floor, `height` tall, middle over the origin
  let x0 = W, x1 = -1, y0 = H, y1 = -1
  for (let i = 0; i < N; i++) if (mask[i]) { const x = i % W, y = (i - x) / W; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y) }
  if (x1 < 0) throw new Error('picture: nothing in it but background')
  const unit = recipe.height / (y1 + 1 - y0)
  const world = (x: number, y: number, z: number): Vec3 => [(x - (x0 + x1 + 1) / 2) * unit, (y1 + 1 - y) * unit + (recipe.float ?? 0), z * unit]

  const index = new Map(recipe.bones.map((b, i) => [b.name, i]))
  // a bone an `over` part hangs on stands on the surface the part lies on, its far twin on the far surface
  const stands = new Map<string, number>()
  const bedAt = (at: Px) => { const x = Math.min(W - 1, Math.max(0, Math.floor(at[0]))), y = Math.min(H - 1, Math.max(0, Math.floor(at[1]))); let best = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < W && ny < H) best = Math.max(best, bed[ny * W + nx]) } return best }
  for (const part of parts) if (part.over) for (const name of part.bones) {
    const z = bedAt(recipe.bones[index.get(name)!].at) + OVER_GAP
    stands.set(name, z)
    if (index.has(`${name}.far`)) stands.set(`${name}.far`, -z)
  }
  const bones: Bone[] = recipe.bones.map((b, i) => ({ name: b.name, parent: i ? index.get(b.parent ?? recipe.bones[0].name)! : -1, head: world(b.at[0], b.at[1], b.z ?? stands.get(b.name) ?? 0) }))
  /** A point's share of each bone of a chain: between the two bones whose dots it lies between, along the line through them. */
  const shares = (names: string[], x: number, y: number): [number, number][] => {
    if (names.length === 1) return [[index.get(names[0])!, 1]]
    let best = Infinity, pick: [number, number][] = []
    for (let k = 0; k + 1 < names.length; k++) {
      const a = recipe.bones[index.get(names[k])!].at, b = recipe.bones[index.get(names[k + 1])!].at
      const vx = b[0] - a[0], vy = b[1] - a[1]
      const t = Math.min(1, Math.max(0, ((x - a[0]) * vx + (y - a[1]) * vy) / (vx * vx + vy * vy || 1)))
      const d = Math.hypot(x - a[0] - vx * t, y - a[1] - vy * t)
      if (d < best) { best = d; const s = t * t * (3 - 2 * t); pick = [[index.get(names[k])!, 1 - s], [index.get(names[k + 1])!, s]] }
    }
    return pick
  }

  const blobs = new Blobs(N * 3)
  const pairs: [number, number][][] = []
  const glows: number[] = []
  const width = DISC * unit
  let lit = false
  const put = (x: number, y: number, z: number, n: Vec3, from: number, stretch: number, on: [number, number][]) => {
    const l = Math.hypot(n[0], n[1], n[2]) || 1
    let color: Vec3 = [D[from * 4] / 255, D[from * 4 + 1] / 255, D[from * 4 + 2] / 255]
    // what gives its own light is drawn at its color's full strength
    if (lit) { const m = Math.max(color[0], color[1], color[2], 1e-3); color = [color[0] / m, color[1] / m, color[2] / m] }
    // the picture's y runs down, the world's up
    blobs.push({ center: world(x + 0.5, y + 0.5, z), scale: [width * stretch, width * stretch, width * FLAT], quat: quatFacing([n[0] / l, -n[1] / l, n[2] / l]), color, opacity: 0.95 })
    pairs.push(on)
    glows.push(lit ? 255 : 0)
  }
  parts.forEach((part, p) => {
    const h = half[p], M = mine[p]
    lit = !!part.glow
    const far = part.over ? part.bones.map((b) => (index.has(`${b}.far`) ? `${b}.far` : b)) : part.bones
    const top = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H || !M[y * W + x] ? -1 : h[y * W + x])
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x
      if (!M[i]) continue
      const from = colorOf[p][i]
      const t = h[i], lift = part.over ? bed[i] + OVER_GAP : 0
      const l = top(x - 1, y), r = top(x + 1, y), u = top(x, y - 1), d = top(x, y + 1)
      // the slope of the surface, from neighbors that are part of it
      const gx = ((r < 0 ? t : r) - (l < 0 ? t : l)) / 2, gy = ((d < 0 ? t : d) - (u < 0 ? t : u)) / 2
      const stretch = Math.min(1.5, Math.pow(1 + gx * gx + gy * gy, 0.25))
      for (const side of part.over || t + lift >= ONE_SHEET ? [1, -1] : [0]) {
        const on = shares(side < 0 ? far : part.bones, x + 0.5, y + 0.5)
        put(x, y, side * (lift + t), [-gx, -gy, side || 1], from, stretch, on)
        // the wall down to a lower neighbor, or to the back of an `over` part's own sheet
        for (const [nx, ny, low] of [[-1, 0, l], [1, 0, r], [0, -1, u], [0, 1, d]]) {
          const floor = Math.max(0, low)
          for (let z = t - 0.5; z > floor + 0.25 && side; z -= 1) put(x + nx * 0.5, y + ny * 0.5, side * (lift + z), [nx, ny, 0], from, 1, on)
        }
      }
    }
  })

  const skin = emptySkin(blobs.count)
  pairs.forEach((on, i) => setWeights(skin, i, on))
  const skeleton = new Skeleton(bones)
  const clips = recipe.moves.map((m) => recordClip(m.name, skeleton, liftPose(m), m.seconds, LIFT_FPS))
  skeleton.reset()
  skeleton.update()
  return { name: recipe.name, blobs, skin, skeleton, clips, ...(glows.some((g) => g) ? { glow: Uint8Array.from(glows) } : {}) }
}
