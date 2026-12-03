import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { PaintDoc } from '../sceneDoc.ts'
import { PAINT, PAINT_WIDTH, STREAK_WIDE, clumpsAt, hash3, paintTable, paintable, weatherAt } from './paint.ts'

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

test('a weathered paint is worked out a pixel at a time: its stain over the paint under it, with its numbers beside it', () => {
  const paint: PaintDoc = { kind: 'weathered', paint: { kind: 'bricks', size: [0.3, 0.1], colors: ['#804020'], line: '#202020' }, stain: '#102010', streaks: 0.5, every: 0.4, long: 0.2, mottle: 0.3, size: 0.1, damp: -0.2, seed: 7 }
  assert.ok(paintable(paint))
  // not over a paint the reader does not know
  assert.ok(!paintable({ kind: 'weathered', paint: { kind: 'pieces', colors: ['#000000'] }, stain: '#000000' }))
  const t = paintTable([{ paint }])
  const root = texel(t, 4)[0]
  const [kind, streaks, every, long] = texel(t, root)
  assert.equal(kind, PAINT.weathered)
  assert.ok(Math.abs(streaks - 0.5) < 1e-6 && Math.abs(every - 0.4) < 1e-6 && Math.abs(long - 0.2) < 1e-6)
  const [, under, more] = texel(t, root + 1)
  assert.equal(texel(t, under)[0], PAINT.bricks)
  const [k2, size, damp, seed] = texel(t, more)
  assert.equal(k2, PAINT.weatherOf)
  assert.ok(Math.abs(size - 0.1) < 1e-6 && Math.abs(damp + 0.2) < 1e-6 && seed === 7)
  // it has a damp line, and its stain is the color given
  assert.equal(texel(t, more + 2)[1], 1)
  const [stain, mottle] = texel(t, root + 2)
  assert.ok(Math.abs(mottle - 0.3) < 1e-6)
  assert.ok(Math.abs(texel(t, stain)[1] - 0x20 / 255) < 1e-6)
})

test('weather stains a wall in streaks under its ledges and solid under its damp line, and a floor only in blotches', () => {
  const p: Extract<PaintDoc, { kind: 'weathered' }> = { kind: 'weathered', paint: '#808080', stain: '#101010', streaks: 0.5, every: 0.4, long: 0.2, mottle: 0, damp: -0.5, seed: 3 }
  const wall: [number, number, number] = [0, 0, 1], floor: [number, number, number] = [0, 1, 0]
  let streaked = 0, columns = 0, onFloor = 0
  for (let i = 0; i < 400; i++) {
    const x = (i + 0.5) * STREAK_WIDE
    // just under a ledge (a little below a whole number of `every`s)
    let any = false
    for (let k = 1; k <= 3; k++) if (weatherAt(p, [x, 0.4 - k * 0.03, 0], wall, 0.001) > 0) any = true
    if (any) streaked++
    columns++
    onFloor += weatherAt(p, [x, 0.39, i * 0.013], floor, 0.001)
    // under the damp line every column is stained, whatever its streaks
    assert.ok(weatherAt(p, [x, -0.6, 0], wall, 0.001) >= 0.85)
    // a streak never runs further down than `long`
    assert.equal(weatherAt(p, [x, 0.4 - 0.31, 0], wall, 0.001), 0)
  }
  assert.ok(streaked / columns > 0.3 && streaked / columns < 0.7, `${streaked} of ${columns} columns`)
  assert.equal(onFloor, 0)
  // a streak is as wide in the scene however small an art pixel is: zooming in deals nothing again
  assert.equal(weatherAt(p, [0.1, 0.37, 0], wall, 0.001), weatherAt(p, [0.1, 0.37, 0], wall, 0.004))
})

test('a creature\'s paint is laid out as a tree too: a test, its two sides, scales over the surfel\'s own color, raw colors in place', () => {
  const t = paintTable([{ paint: { kind: 'when', test: { facing: { axis: 'y', below: -0.5 }, place: { axis: 'z', above: 2, from: 0.5 } }, then: [1, 0, 0], else: { kind: 'scales', size: 0.1, over: 'own', seam: { from: 0.8, color: [0, 0, 1], amount: 0.5 } } } }])
  assert.deepEqual(t.materialOf, [1])
  const root = texel(t, 4)[0]
  assert.equal(texel(t, root)[0], PAINT.when)
  const [, then, other] = texel(t, root + 1)
  // the test's bounds ride behind the node: facing y under -0.5, place z over 2, with its `from` in the last texel
  assert.deepEqual(texel(t, root + 3), [1, -1e30, -0.5, 0].map(Math.fround))
  assert.deepEqual(texel(t, root + 4), [2, 2, 1e30, 0].map(Math.fround))
  assert.deepEqual(texel(t, root + 10), [0, 0.5, 0, 0])
  // a plain color written as numbers is kept as they are (sRGB 0 to 1), not read as a hex
  assert.equal(texel(t, then)[0], PAINT.plain)
  assert.deepEqual(texel(t, texel(t, then + 2)[0]), [1, 0, 0, 1])
  assert.equal(texel(t, other)[0], PAINT.scales)
  assert.equal(texel(t, texel(t, other + 1)[1])[0], PAINT.own)
  assert.deepEqual(texel(t, other + 3), [0, 0, 1, 0.5])
})

test('the reader\'s scales are one number all over a scale, staggered row to row, and 1 at the seam', async () => {
  const { scalesAt } = await import('./paint.ts')
  const a = scalesAt([0.31, 0.02, 0.29], 0.1), b = scalesAt([0.33, -0.01, 0.31], 0.1)
  assert.equal(a.id, b.id)
  assert.ok(a.out < 1 && b.out < 1)
  // the row above is set off by half a scale: its middle is where this row's seam is
  assert.ok(scalesAt([0.35, 0.1, 0.35], 0.1).out < 0.01)
  assert.ok(Math.abs(scalesAt([0.35, 0, 0.3], 0.1).out - 1) < 1e-9)
})
