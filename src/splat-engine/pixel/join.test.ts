import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { PixelScene } from './cut.ts'
import { joinPixelScenes } from './join.ts'
import { paintTable, type PaintSource } from './paint.ts'
import { MAX_IDS, SURFEL_FLOATS, packBones, packIds } from './surfels.ts'

/** A stand-in cut: `n` solid surfels and one of glass, each on a bone and a part by turns, painted by `sources`. */
function piece(n: number, bones: number, sources: PaintSource[]): PixelScene {
  const t = paintTable(sources)
  const data = new Float32Array((n + 1) * SURFEL_FLOATS)
  for (let k = 0; k <= n; k++) {
    const part = k % sources.length
    data[k * SURFEL_FLOATS] = k
    data[k * SURFEL_FLOATS + 3] = packBones(k % bones, (k + 1) % bones, 0.5)
    data[k * SURFEL_FLOATS + 11] = packIds(part, t.materialOf[part])
  }
  return {
    count: n + 1, solid: n, data, reach: n, seconds: 0, windows: [],
    bones: Array.from({ length: bones }, (_, i) => ({ name: `b${i}`, parent: i - 1, head: [0, i, 0] as [number, number, number] })),
    paints: { data: t.data, rows: t.rows, materials: t.materials },
  }
}

/** A material's paint read out of a table as nested lists: kinds, numbers and colors, with no texel numbers left in it. */
function read(data: Float32Array, material: number): unknown {
  const tx = (i: number) => Array.from(data.subarray(i * 4, i * 4 + 4))
  const node = (at: number): unknown => {
    if (at < 0) return null
    const [a, b, c] = [tx(at), tx(at + 1), tx(at + 2)]
    const colors = c[0] < 0 ? [] : Array.from({ length: c[1] }, (_, k) => tx(c[0] + k))
    return [a, [1, 2, 3].map((k) => node(b[k])), colors, c[2] < 0 ? null : tx(c[2]), c[3] < 0 ? null : tx(c[3])]
  }
  const h = tx(material * 4)
  return [node(h[0]), h.slice(1), tx(material * 4 + 1), tx(material * 4 + 2), tx(material * 4 + 3)]
}

const LAND: PaintSource[] = [
  { paint: { kind: 'faces', top: { kind: 'clumps', size: 0.3, base: '#3a7a4c', colors: ['#1f4a34', '#6a9a4c'] }, side: { kind: 'bands', axis: 'y', size: 0.1, colors: ['#4a2e1c', '#2a1a12'] } } },
  { paint: '#808080' },
  { paint: { kind: 'key', colors: { a: '#ff0000' } } },
]
const PROP: PaintSource[] = [
  { paint: { kind: 'split', axis: 'y', at: 0.5, below: { kind: 'bricks', size: [0.2, 0.1], colors: ['#a04030', '#903020'], line: '#d0c0b0' }, above: { kind: 'hex', size: 0.1, colors: ['#405060'], line: '#101010', deep: '#000000' } }, ramp: ['#202040', '#ffe0a0'] },
  { paint: { kind: 'speckle', size: 0.05, colors: ['#7a4a28', '#b07a40'] } },
]

test('pieces keep their bones, parts and paints when joined', () => {
  const a = piece(7, 3, LAND), b = piece(5, 2, PROP)
  const { scene, pieces } = joinPixelScenes([a, b, b])
  assert.deepEqual(pieces.map((p) => [p.bone, p.bones, p.part]), [[0, 3, 0], [3, 2, 3], [5, 2, 5]])
  assert.equal(scene.count, 20)
  assert.equal(scene.solid, 17)
  assert.deepEqual(scene.bones.map((x) => [x.name, x.parent]), [['b0', -1], ['b1', 0], ['b2', 1], ['1/b0', -1], ['1/b1', 3], ['2/b0', -1], ['2/b1', 5]])
  assert.equal(scene.paints!.materials, a.paints!.materials + 2 * b.paints!.materials)
  // every surfel: the same record, its bones and part moved on by its piece's, its paint the same paint
  const seen = [0, 0, 0]
  const from = [a, b, b], firstSolid = [0, 7, 12], firstGlass = [17, 18, 19]
  from.forEach((p, i) => {
    for (let k = 0; k < p.count; k++) {
      const to = (k < p.solid ? firstSolid[i] + k : firstGlass[i]) * SURFEL_FLOATS, o = k * SURFEL_FLOATS
      assert.equal(scene.data[to], p.data[o])
      const was = p.data[o + 3], now = scene.data[to + 3]
      assert.equal(now % 256, (was % 256) + pieces[i].bone)
      assert.equal(Math.floor(now / 256) % 256, (Math.floor(was / 256) % 256) + pieces[i].bone)
      assert.equal(Math.floor(now / 65536), Math.floor(was / 65536))
      assert.equal(scene.data[to + 11] % MAX_IDS, (p.data[o + 11] % MAX_IDS) + pieces[i].part)
      const m = Math.floor(p.data[o + 11] / MAX_IDS), joined = Math.floor(scene.data[to + 11] / MAX_IDS)
      if (m === 0) assert.equal(joined, 0)
      else assert.deepEqual(read(scene.paints!.data, joined), read(p.paints!.data, m))
      seen[i]++
    }
  })
  assert.deepEqual(seen, [8, 6, 6])
  // the two copies of the prop have materials of their own, so each may be told apart later
  assert.notEqual(Math.floor(scene.data[7 * SURFEL_FLOATS + 11] / MAX_IDS), Math.floor(scene.data[12 * SURFEL_FLOATS + 11] / MAX_IDS))
})

test('more bones than a surfel can name are refused', () => {
  const big = piece(2, 130, [{ paint: '#ffffff' }])
  assert.throws(() => joinPixelScenes([big, big]), /255/)
})

test('a placed cut keeps its paint on it', async () => {
  const { placePixelScene } = await import('./place.ts')
  const { placer } = await import('../place.ts')
  const a = piece(5, 2, PROP)
  a.data.set([0.3, 0.2, -0.1], 2 * SURFEL_FLOATS); a.data.set([0.1, 0, 0], 2 * SURFEL_FLOATS + 4); a.data.set([0, 0, 0.05], 2 * SURFEL_FLOATS + 8)
  const t = placer([0.1, 0, 0.2], { at: [2, 0.5, -1], turn: 90, size: 2 })
  const b = placePixelScene(a, t)
  const near = (x: ArrayLike<number>, y: ArrayLike<number>) => { for (let i = 0; i < 3; i++) assert.ok(Math.abs(x[i] - y[i]) < 1e-5, `${Array.from(x)} vs ${Array.from(y)}`) }
  near(b.data.subarray(2 * SURFEL_FLOATS, 2 * SURFEL_FLOATS + 3), t.point([0.3, 0.2, -0.1]))
  near(b.data.subarray(2 * SURFEL_FLOATS + 4, 2 * SURFEL_FLOATS + 7), t.dir([0.1, 0, 0]).map((v) => v * 2))
  near(b.bones[1].head, t.point(a.bones[1].head))
  // a point where it now stands, taken through a material's rows, is the point of the description it came from
  const m = Math.floor(a.data[11] / MAX_IDS), rows = [1, 2, 3].map((r) => Array.from(b.paints!.data.subarray((m * 4 + r) * 4, (m * 4 + r) * 4 + 4)))
  const p = t.point([0.3, 0.2, -0.1])
  near(rows.map((r) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2] + r[3]), [0.3, 0.2, -0.1])
  // the cut handed in is left as it was
  near(a.data.subarray(2 * SURFEL_FLOATS, 2 * SURFEL_FLOATS + 3), [0.3, 0.2, -0.1])
  assert.equal(placePixelScene(a, placer([0, 0, 0], { at: [0, 0, 0], turn: 0, size: 1 })), a)
})

test('a placed cut sizes its grid with it, and a joined one keeps the land\'s', async () => {
  const { placePixelScene } = await import('./place.ts')
  const { placer } = await import('../place.ts')
  const land = { ...piece(3, 2, LAND), spacing: 0.02 }, prop = { ...piece(3, 2, PROP), spacing: 0.01 }
  const placed = placePixelScene(prop, placer([0, 0, 0], { at: [1, 0, 0], turn: 30, size: 2.5 }))
  assert.ok(Math.abs(placed.spacing! - 0.025) < 1e-12)
  assert.equal(joinPixelScenes([land, placed]).scene.spacing, 0.02)
  assert.equal(placePixelScene(piece(3, 2, PROP), placer([0, 0, 0], { at: [1, 0, 0], turn: 0, size: 2 })).spacing, undefined)
})

test('a whole place stood larger keeps its field and water, moved and sized; turned, it keeps neither', async () => {
  const { placePixelScene } = await import('./place.ts')
  const { placer } = await import('../place.ts')
  const { withPixelWater } = await import('./cut.ts')
  const a: PixelScene = {
    ...withPixelWater(piece(3, 2, LAND), { x0: -1, z0: -2, nx: 4, nz: 3, cell: 0.5, level: 0.1, floor: -0.2, wet: [0, 1, 1, 0, 1, 1, 1, 1, 0, 0, 1, 0] }),
    field: { size: [2, 2, 2], min: [-1, -0.5, -1], cell: 1, reach: 3, data: new Uint8Array(8) },
  }
  assert.deepEqual(Array.from(a.water!.wet), [0, 255, 255, 0, 255, 255, 255, 255, 0, 0, 255, 0])
  const b = placePixelScene(a, placer([0, 0, 0], { at: [0, 0, 0], turn: 0, size: 4 }), { whole: true })
  assert.deepEqual(b.field!.min, [-4, -2, -4])
  assert.deepEqual([b.field!.cell, b.field!.reach], [4, 12])
  assert.deepEqual([b.water!.x0, b.water!.z0, b.water!.cell, b.water!.level, b.water!.floor], [-4, -8, 2, 0.4, -0.8])
  assert.equal(b.water!.wet, a.water!.wet)
  const turned = placePixelScene(a, placer([0, 0, 0], { at: [0, 0, 0], turn: 30, size: 4 }), { whole: true })
  assert.equal(turned.field, undefined)
  assert.equal(turned.water, undefined)
  assert.equal(placePixelScene(a, placer([0, 0, 0], { at: [0, 0, 0], turn: 0, size: 4 })).field, undefined)
})
