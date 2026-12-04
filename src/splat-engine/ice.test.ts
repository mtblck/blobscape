import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ICE_HOLDS, IceField, chillOf, type IceGrid } from './ice.ts'

/** A square pond `n` cells a side inside a ring of dry bank a cell wide. */
function pond(n: number, cell = 0.03): IceGrid {
  const nx = n + 2, wet = new Uint8Array(nx * nx)
  for (let j = 1; j <= n; j++) for (let i = 1; i <= n; i++) wet[j * nx + i] = 1
  return { nx, nz: nx, x0: 0, z0: 0, cell, wet }
}
const mid = (g: IceGrid) => Math.floor(g.nz / 2) * g.nx + Math.floor(g.nx / 2)

test('ice grows in from the banks: the rim first, the middle last, and all of a shallow pond in the end', () => {
  const g = pond(21), f = new IceField(g, { depth: () => 0.02 })
  assert.equal(f.share, 0)
  assert.ok(f.step(1, 3))
  const rim = 1 * g.nx + 5
  assert.ok(f.ice[rim] > 0.5, `the rim after 3 s: ${f.ice[rim]}`)
  assert.equal(f.ice[mid(g)], 0, 'the middle is still open')
  assert.equal(f.ice[0], 0, 'the bank itself holds none')
  let last = f.share
  for (let s = 0; s < 40; s++) { f.step(1, 3); assert.ok(f.share >= last - 1e-9); last = f.share }
  assert.ok(f.share > 0.999, `frozen over: ${f.share}`)
  assert.equal(f.at(0.03 * 11.5, 0.03 * 11.5), 1)
  assert.equal(f.at(-1, 5), 0)
  // nothing more to do
  assert.equal(f.step(1, 3), false)
})

test('deep water freezes late or not at all, and light snow freezes only the shallows', () => {
  const g = pond(31)
  // a bowl: shallow at the rim, deep in the middle
  const bowl = (x: number, z: number) => { const r = Math.hypot(x - 0.495, z - 0.495) / 0.45; return 0.01 + 0.6 * Math.max(0, 1 - r * r) }
  const heavy = new IceField(g, { depth: bowl }), light = new IceField(g, { depth: bowl })
  heavy.step(1, 600)
  assert.ok(heavy.ice[1 * g.nx + 1] === 1, 'the shallow corner froze')
  assert.equal(heavy.ice[mid(g)], 0, 'the deep middle of it never did')
  assert.ok(heavy.share > 0.05 && heavy.share < 0.9, `a shelf along the shore: ${heavy.share}`)
  light.step(0.4, 600)
  assert.ok(light.share < heavy.share, 'light snow freezes less')
  assert.ok(chillOf(0.4) < chillOf(1) / 5 && chillOf(0) === 0)
  // the same shallow puddle freezes sooner than a deeper one
  const a = new IceField(pond(9), { depth: () => 0.01 }), b = new IceField(pond(9), { depth: () => 0.12 })
  a.step(1, 6); b.step(1, 6)
  assert.ok(a.share > b.share * 1.5, `${a.share} against ${b.share}`)
})

test('when the snow stops the ice thaws, from the deep middle out, until none is left', () => {
  const g = pond(15)
  const f = new IceField(g, { depth: (x, z) => 0.01 + 0.05 * Math.max(0, 1 - Math.hypot(x - 0.255, z - 0.255) / 0.2) })
  f.step(1, 400)
  assert.ok(f.share > 0.99)
  f.step(0, 12)
  const rim = 1 * g.nx + 1
  assert.ok(f.ice[mid(g)] < f.ice[rim], `the middle went first: ${f.ice[mid(g)]} against ${f.ice[rim]}`)
  f.step(0, 120)
  assert.equal(f.share, 0)
  assert.ok(Array.from(f.ice).every((v) => v === 0))
  assert.equal(f.step(0, 5), false)
})

test('a warm light keeps a hole open, and the open edge of a sea is no shore', () => {
  const g = pond(21)
  const f = new IceField(g, { depth: () => 0.02, warm: [{ at: [0.345, 0.1, 0.345], reach: 0.15 }], level: 0 })
  f.step(1, 400)
  assert.equal(f.ice[mid(g)], 0, 'open under the lamp')
  assert.equal(f.ice[1 * g.nx + 1], 1, 'frozen away from it')
  // a grid that is all water: nothing stands in it and its edge is open sea, so nothing starts the ice
  const sea: IceGrid = { nx: 12, nz: 12, x0: 0, z0: 0, cell: 0.05, wet: new Uint8Array(144).fill(1) }
  const open = new IceField(sea, { depth: () => 0.02 })
  assert.equal(open.step(1, 60), false)
  // a post standing in it does
  const wet = new Uint8Array(144).fill(1); wet[6 * 12 + 6] = 0
  const post = new IceField({ ...sea, wet }, { depth: () => 0.02, stands: () => true })
  post.step(1, 10)
  assert.ok(post.ice[6 * 12 + 5] > ICE_HOLDS && post.ice[0] === 0)
  // but a dry cell where nothing stands (no ground at all) does not
  const gap = new IceField({ ...sea, wet }, { depth: () => 0.02, stands: () => false })
  assert.equal(gap.step(1, 10), false)
})

test('set at once, a field is where the same seconds of stepping leave it, and asking again changes nothing', () => {
  const g = pond(17), a = new IceField(g, { depth: () => 0.03 }), b = new IceField(g, { depth: () => 0.03 })
  a.step(1, 20)
  assert.ok(b.settle(1, 20))
  assert.deepEqual(Array.from(b.ice), Array.from(a.ice))
  const v = b.version
  assert.equal(b.settle(1, 20), false)
  assert.equal(b.version, v)
  // no snow: open water again
  assert.ok(b.settle(0, 20))
  assert.equal(b.share, 0)
})
