import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PAINT, PAINT_WIDTH, paintTable, paintable } from './paint.ts'

const texel = (t: { data: Float32Array }, i: number) => Array.from(t.data.subarray(i * 4, i * 4 + 4))

test('paints the reader knows get a material, and the rest keep the surfel\'s own color', () => {
  const t = paintTable([
    { paint: '#ff0000' },
    { paint: { kind: 'patches', size: 0.1, colors: ['#000000', '#ffffff'] } },
    { paint: { kind: 'bricks', size: [0.3, 0.1], colors: ['#804020', '#603018'], line: '#202020' }, dressed: true },
    { paint: '#ff0000' },
  ])
  assert.deepEqual(t.materialOf, [1, 0, 0, 1])
  assert.equal(t.materials, 1)
  assert.equal(t.data.length % (PAINT_WIDTH * 4), 0)
  assert.ok(!paintable({ kind: 'near', shape: { kind: 'sphere', at: [0, 0, 0], r: 1 }, within: 1, near: '#000000', far: '#ffffff' }))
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
