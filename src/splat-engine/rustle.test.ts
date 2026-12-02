import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rustled, setRustle, RUSTLE_UP } from './rustle.ts'
import { dissolved } from './dissolve.ts'
import { skinCenters } from './rig.ts'

test('rustling trembles each blob on its own, within its reach, and joins at the end of a beat', () => {
  const n = 500, by = 0.02
  for (let i = 0; i < n; i++) {
    const [x, y, z] = rustled(i, -by, 0.37)
    if (!(Math.hypot(x, z) <= by + 1e-9 && Math.abs(y) <= by * RUSTLE_UP + 1e-9)) assert.fail(`${i} goes too far`)
    const a = rustled(i, -by, 0), b = rustled(i, -by, 1)
    if (Math.abs(a[0] - b[0]) > 1e-9 || Math.abs(a[2] - b[2]) > 1e-9) assert.fail(`${i} does not join`)
  }
  // neighbors don't move as one: at one moment their ways and sizes differ
  const xs = Array.from({ length: 20 }, (_, i) => rustled(i, -by, 0.2)[0])
  assert.ok(new Set(xs.map((x) => x.toFixed(5))).size > 15)
  // nothing when whole or dissolving
  assert.deepEqual(Array.from(rustled(3, 0, 0.5)), [0, 0, 0])
  assert.deepEqual(Array.from(rustled(3, 0.5, 0.5)), [0, 0, 0])
})

test('a bone set rustling holds its reach as below 0 and its beat as a share', () => {
  const gone = new Float32Array(2), lift = new Float32Array(2)
  setRustle(gone, lift, 1, 0.03, 2.25)
  assert.ok(Math.abs(gone[1] + 0.03) < 1e-7 && Math.abs(lift[1] - 0.25) < 1e-7)
  setRustle(gone, lift, 0, -1, -0.25)
  assert.equal(gone[0], -0)
  assert.ok(Math.abs(lift[0] - 0.75) < 1e-7)
})

test('the centers the sort uses tremble with a rustling bone, and still drift with a dissolving one', () => {
  const n = 50, src = new Float32Array(n * 4), skin = new Uint32Array(n * 2), bones = new Float32Array(20), out = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { src[i * 4] = i; skin[i * 2 + 1] = 255 }
  bones[0] = bones[5] = bones[10] = bones[15] = 1
  bones[7] = -0.04; bones[11] = 0.3
  skinCenters(src, skin, bones, n, out)
  for (let i = 0; i < n; i++) {
    const [x, y, z] = rustled(i, Math.fround(-0.04), Math.fround(0.3))
    if (Math.abs(out[i * 3] - i - x) > 1e-5 || Math.abs(out[i * 3 + 1] - y) > 1e-5 || Math.abs(out[i * 3 + 2] - z) > 1e-5) assert.fail(`${i}`)
  }
  bones[7] = 0.6; bones[11] = 2
  skinCenters(src, skin, bones, n, out)
  const [, x] = dissolved(4, Math.fround(0.6), 2)
  assert.ok(Math.abs(out[12] - 4 - x) < 1e-5)
})
