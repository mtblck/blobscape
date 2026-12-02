import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PAINT, PAINT_WIDTH, clumpsAt, hash3, paintTable, paintable } from './paint.ts'

const texel = (t: { data: Float32Array }, i: number) => Array.from(t.data.subarray(i * 4, i * 4 + 4))

test('paints the reader knows get a material, and the rest keep the surfel\'s own color', () => {
  const t = paintTable([
    { paint: '#ff0000' },
    { paint: { kind: 'pieces', colors: ['#000000', '#ffffff'] } },
    { paint: { kind: 'key', colors: { a: '#804020' } } },
    { paint: '#ff0000', dressed: true },
  ])
  assert.deepEqual(t.materialOf, [1, 0, 0, 1])
  assert.equal(t.materials, 1)
  assert.equal(t.data.length % (PAINT_WIDTH * 4), 0)
  // a dressed part is painted too (its surfels say where their own color is kept), and a near paint's two sides are
  assert.ok(paintable({ kind: 'near', shape: { kind: 'sphere', at: [0, 0, 0], r: 1 }, within: 1, near: '#000000', far: { kind: 'patches', size: 0.1, colors: ['#000000', '#ffffff'] } }))
})

test('a tree of paints is laid out so every number in it leads to a node or a color', () => {
  const t = paintTable([{ paint: { kind: 'faces', top: '#00ff00', side: { kind: 'split', axis: 'y', at: 0.5, below: { kind: 'bricks', size: [0.3, 0.1], colors: ['#804020', '#603018'], line: '#202020' }, above: '#ffffff' } } }])
  const root = texel(t, 4)[0]
  const [kind, up] = texel(t, root)
  assert.equal(kind, PAINT.faces)
  assert.ok(Math.abs(up - 0.6) < 1e-6)
  const [, top, side, under] = texel(t, root + 1)
  // with no paint of its own, the underside is the side's
  assert.equal(under, side)
  assert.equal(texel(t, top)[0], PAINT.plain)
  assert.deepEqual(texel(t, texel(t, top + 2)[0]).slice(0, 3), [0, 1, 0])
  assert.equal(texel(t, side)[0], PAINT.split)
  const bricks = texel(t, side + 1)[1]
  assert.equal(texel(t, bricks)[0], PAINT.bricks)
  const [first, count, line] = texel(t, bricks + 2)
  assert.equal(count, 2)
  assert.ok(Math.abs(texel(t, first)[0] - 0x80 / 255) < 1e-6)
  assert.ok(Math.abs(texel(t, line)[0] - 0x20 / 255) < 1e-6)
  // an unplaced part's map is the identity
  assert.deepEqual([texel(t, 5), texel(t, 6), texel(t, 7)], [[1, 0, 0, 0], [0, 1, 0, 0], [0, 0, 1, 0]])
})

test('a placed part carries the way back to where its paint was written', () => {
  // moved by (2, 0, 0) and twice the size: back is (p - shift) / 2
  const t = paintTable([{ paint: '#ffffff', back: (p) => [(p[0] - 2) / 2, p[1] / 2, p[2] / 2] }])
  assert.deepEqual(texel(t, 5), [0.5, 0, 0, -1])
  assert.deepEqual(texel(t, 6), [0, 0.5, 0, 0])
})

test('the hash is whole-number arithmetic a graphics card repeats, and spreads evenly', () => {
  assert.equal(hash3(0, 0, 0), 0)
  let sum = 0, low = 0
  for (let i = -500; i < 500; i++) { const h = hash3(i, 7 - i, 3); assert.ok(h >= 0 && h < 1); sum += h; if (h < 0.5) low++ }
  assert.ok(Math.abs(sum / 1000 - 0.5) < 0.05 && Math.abs(low - 500) < 60, `${sum / 1000} ${low}`)
  // negative numbers go through as two's complement, as a uint cast does
  assert.notEqual(hash3(-1, 0, 0), hash3(1, 0, 0))
})

test('clumps cover about the share of the ground asked for', () => {
  const t = paintTable([{ paint: { kind: 'clumps', size: 0.4, base: '#208020', colors: ['#806040', '#808080'], amount: 0.25, seed: 3 } }])
  const root = Array.from(t.data.subarray(16, 20))[0], cut = t.data[root * 4 + 3]
  let over = 0
  for (let i = 0; i < 4000; i++) if (clumpsAt(hash3(i, 5, 1) * 60, hash3(i, 6, 1) * 60, 3) > cut) over++
  assert.ok(Math.abs(over / 4000 - 0.25) < 0.05, `${over / 4000}`)
})
