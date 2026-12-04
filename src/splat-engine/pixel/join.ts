import type { Bone } from '../rig.ts'
import type { PixelScene } from './cut.ts'
import { PAINT, PAINT_WIDTH } from './paint.ts'
import { MAX_IDS, MAX_PIXEL_MORPH_TARGETS, MAX_STAND_INS, MORPH_FLOATS, SKIN_FLOATS, SURFEL_FLOATS, surfelField, type StandIn } from './surfels.ts'

/** Several cuts joined into one for a stage, and where each piece's bones, parts and surfels are in it. */
export interface JoinedScene {
  /** The one scene a stage draws. */
  scene: PixelScene
  /** For each piece, in the order given: its first bone in the joined scene, how many it has, and its first part. */
  pieces: { bone: number; bones: number; part: number; parts: number }[]
}

/** A node kind whose second texel names other nodes. */
const BRANCHES = new Set<number>([PAINT.near, PAINT.faces, PAINT.split])

/**
 * Joins cuts made apart (a land and each prop set down on it) into one scene for a `PixelStage`. Nothing is cut again:
 * each piece keeps its own bones (the first piece's under their own names, so a pose written for it finds them; the others' as `<piece>/<bone>`), so a piece is moved, turned or sized by posing its root
 * bones, and its paint, which is worked out where a pixel lies in the piece's rest pose, rides with it. The distance
 * field (what stands in a lamp's way) is the first piece's that has one with every other piece's still surfels laid
 * into it (`surfelField`, on that field's grid), so props set down cast the lamps' shadows too; the moving things'
 * stand-ins are every piece's, the biggest kept. The water and the windows are the first piece's that has them (the
 * land's), and the grid's spacing (which blocks are whole cells of) is the first piece's.
 *
 * A creature's skin and morphs (creature.ts) come with it: where any piece has a skin, every surfel has a skin record.
 *
 * A surfel names its bones in a byte each and its part in `MAX_IDS`, so the pieces together may have at most 255 bones.
 */
export function joinPixelScenes(pieces: readonly PixelScene[]): JoinedScene {
  const from = performance.now()
  const bones: Bone[] = [], places: JoinedScene['pieces'] = []
  // every piece's materials, numbered on after the last piece's; its nodes and colors moved after all the headers
  const materials = pieces.reduce((n, p) => n + (p.paints?.materials ?? 0), 0)
  const start = (materials + 1) * 4
  const texels: number[] = new Array(start * 4).fill(0)
  const body: number[] = []
  let material = 0, part = 0, reach = 0
  const firstMaterial: number[] = []
  for (const [i, p] of pieces.entries()) {
    const parts = partsIn(p)
    places.push({ bone: bones.length, bones: p.bones.length, part, parts })
    const base = bones.length
    for (const b of p.bones) bones.push({ ...b, name: i === 0 ? b.name : `${i}/${b.name}`, parent: b.parent < 0 ? -1 : b.parent + base, head: [...b.head] as Bone['head'], tail: b.tail ? ([...b.tail] as Bone['head']) : undefined })
    firstMaterial.push(material)
    part += parts
    reach = Math.max(reach, p.reach)
    const t = p.paints
    if (!t) continue
    // this piece's nodes and colors lay after its own headers; they now lie after everyone's
    const own = (t.materials + 1) * 4, shift = start + body.length / 4 - own
    const move = (v: number) => (v < 0 ? -1 : v + shift)
    const used = lastTexel(t.data, t.materials) + 1
    const copy = Array.from(t.data.subarray(own * 4, used * 4))
    const walked = new Set<number>()
    const walk = (at: number) => {
      if (at < own || walked.has(at)) return
      walked.add(at)
      const o = (at - own) * 4
      const kind = t.data[at * 4]
      if (BRANCHES.has(kind)) for (const k of [1, 2, 3]) { const child = t.data[(at + 1) * 4 + k]; if (child >= 0) { walk(child); copy[o + 4 + k] = move(child) } }
      for (const k of [0, 2, 3]) copy[o + 8 + k] = move(t.data[(at + 2) * 4 + k])
    }
    for (let m = 1; m <= t.materials; m++) {
      const h = m * 4 * 4, to = (material + m) * 4 * 4
      for (let k = 0; k < 16; k++) texels[to + k] = t.data[h + k]
      const root = t.data[h]
      texels[to] = move(root)
      if (root >= 0) walk(root)
    }
    for (const v of copy) body.push(v)
    material += t.materials
  }
  if (bones.length > 255) throw new Error(`the pieces have ${bones.length} bones between them: a scene may have 255`)
  if (part > MAX_IDS || materials + 1 > MAX_IDS) throw new Error('too many parts or paints to join')
  for (const v of body) texels.push(v)
  const rows = Math.max(1, Math.ceil(texels.length / 4 / PAINT_WIDTH))
  const table = new Float32Array(rows * PAINT_WIDTH * 4)
  table.set(texels)

  // solid surfels first, then every piece's glass
  const count = pieces.reduce((n, p) => n + p.count, 0), solid = pieces.reduce((n, p) => n + p.solid, 0)
  const data = new Float32Array(count * SURFEL_FLOATS)
  let s = 0, g = solid
  // where each piece's surfels went, for its skin and morphs
  const at: Int32Array[] = []
  pieces.forEach((p, i) => {
    const { bone, part } = places[i], m0 = firstMaterial[i]
    const mine = new Int32Array(p.count)
    at.push(mine)
    for (let k = 0; k < p.count; k++) {
      const into = (mine[k] = k < p.solid ? s++ : g++), o = k * SURFEL_FLOATS, to = into * SURFEL_FLOATS
      for (let j = 0; j < SURFEL_FLOATS; j++) data[to + j] = p.data[o + j]
      const b = p.data[o + 3], share = Math.floor(b / 65536)
      data[to + 3] = (b % 256) + bone + (Math.floor(b / 256) % 256 + bone) * 256 + share * 65536
      const ids = p.data[o + 11], mat = Math.floor(ids / MAX_IDS)
      data[to + 11] = ((ids % MAX_IDS) + part) % MAX_IDS + (mat > 0 ? mat + m0 : 0) * MAX_IDS
    }
  })
  // A creature among the pieces bends on all four of its bones (creature.ts): then every surfel takes a skin record,
  // the others' standing for their own two bones (the first's share, the second's the rest) with no stretch
  let skin: Float32Array | undefined
  if (pieces.some((p) => p.skin)) {
    skin = new Float32Array(count * SKIN_FLOATS)
    pieces.forEach((p, i) => {
      const bone = places[i].bone
      for (let k = 0; k < p.count; k++) {
        const o = at[i][k] * SKIN_FLOATS
        if (p.skin) {
          skin!.set(p.skin.subarray(k * SKIN_FLOATS, (k + 1) * SKIN_FLOATS), o)
          for (let j = 0; j < 4; j++) skin![o + j] += bone
        } else {
          const b = p.data[k * SURFEL_FLOATS + 3], share = Math.floor(b / 65536) / 255
          skin![o] = skin![o + 2] = skin![o + 3] = (b % 256) + bone
          skin![o + 1] = (Math.floor(b / 256) % 256) + bone
          skin![o + 4] = 1 - share
        }
      }
    })
  }
  // and its morph targets, every piece's after the last's, naming the surfels where they now stand
  let morphs: PixelScene['morphs']
  const targets = pieces.reduce((n, p) => n + (p.morphs?.targets.reduce((a, b) => a + b, 0) ?? 0), 0)
  if (targets > MAX_PIXEL_MORPH_TARGETS) throw new Error(`the pieces have ${targets} morph targets between them: a scene may have ${MAX_PIXEL_MORPH_TARGETS}`)
  if (targets) {
    const m = new Float32Array(targets * count * MORPH_FLOATS), names: string[] = [], each: number[] = []
    let t = 0
    pieces.forEach((p, i) => {
      if (!p.morphs) return
      p.morphs.names.forEach((n, j) => { names.push(i === 0 ? n : `${i}/${n}`); each.push(p.morphs!.targets[j]) })
      const own = p.morphs.targets.reduce((a, b) => a + b, 0)
      for (let q = 0; q < own; q++, t++) for (let k = 0; k < p.count; k++) {
        const from = (q * p.count + k) * MORPH_FLOATS
        m.set(p.morphs.data.subarray(from, from + MORPH_FLOATS), (t * count + at[i][k]) * MORPH_FLOATS)
      }
      // the length of each surfel's thin axis is read from the first target's rows (creature.ts)
      for (let k = 0; k < p.count; k++) m[at[i][k] * MORPH_FLOATS + 3] = p.morphs.data[k * MORPH_FLOATS + 3]
    })
    morphs = { data: m, names, targets: each }
  }
  const land = (pick: (p: PixelScene) => unknown) => pieces.find((p) => pick(p))
  // which bones are still, and which of their surfels go into the field: a piece whose own field is the base is in it already
  const base = land((p) => p.field)
  const still = new Uint8Array(bones.length), into = new Uint8Array(bones.length)
  pieces.forEach((p, i) => {
    for (let k = 0; k < p.bones.length; k++) {
      still[places[i].bone + k] = p.still?.[k] ?? 0
      into[places[i].bone + k] = p !== base && p.still?.[k] ? 1 : 0
    }
  })
  const field = pieces.length > 1 && into.some((v) => v) ? surfelField(data, solid, { still: into, base: base?.field }) : base?.field
  const standIns: StandIn[] = pieces.flatMap((p, i) => (p.standIns ?? []).map((c) => ({ ...c, bone: c.bone + places[i].bone })))
    .sort((p, q) => q.r * q.r * (Math.hypot(q.b[0] - q.a[0], q.b[1] - q.a[1], q.b[2] - q.a[2]) + q.r) - p.r * p.r * (Math.hypot(p.b[0] - p.a[0], p.b[1] - p.a[1], p.b[2] - p.a[2]) + p.r))
    .slice(0, MAX_STAND_INS)
  return {
    scene: {
      count, solid, data, reach, bones, spacing: pieces[0]?.spacing, still, standIns,
      field,
      paints: materials > 0 ? { data: table, rows, materials } : undefined,
      water: land((p) => p.water)?.water,
      windows: pieces.flatMap((p) => p.windows),
      skin, morphs,
      seconds: (performance.now() - from) / 1000,
    },
    pieces: places,
  }
}

/** One more than the highest part number a piece's surfels name. */
function partsIn(p: PixelScene): number {
  let most = -1
  for (let k = 0; k < p.count; k++) most = Math.max(most, p.data[k * SURFEL_FLOATS + 11] % MAX_IDS)
  return most + 1
}

/** The last texel of a paint table that holds anything. */
function lastTexel(data: Float32Array, materials: number): number {
  for (let i = data.length / 4 - 1; i >= (materials + 1) * 4; i--) if (data[i * 4] !== 0 || data[i * 4 + 1] !== 0 || data[i * 4 + 2] !== 0 || data[i * 4 + 3] !== 0) return i
  return (materials + 1) * 4 - 1
}
