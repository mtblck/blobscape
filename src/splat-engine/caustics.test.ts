import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Blobs } from '../splat-core/blobs.ts'
import { Caustics, CAUSTIC_MOST, focusOf, mirrorPoint } from './caustics.ts'
import type { PointLight } from './engine.ts'

test('a point sees a lamp reflected where the line to its mirror image crosses the surface', () => {
  const w = mirrorPoint([0, 1, 0], [2, 1, 0], 0)!
  assert.deepEqual(w, [1, 0, 0])
  const v = mirrorPoint([0, 3, 0], [4, 1, 0], 0)!
  assert.ok(Math.abs(v[0] - 3) < 1e-9 && v[1] === 0)
  assert.equal(mirrorPoint([0, -1, 0], [1, 1, 0], 0), null)
})

test('a still mirror sends its light on unchanged; a dip gathers it, a crest spreads it', () => {
  assert.equal(focusOf(1, [0, 0, 0]), 1)
  assert.ok(focusOf(0.5, [-0.6, -0.6, 0]) > 1)
  assert.ok(focusOf(0.5, [0.6, 0.6, 0]) < 1)
})

/** A wall of flat blobs facing −x at x = 1, over water filling [−1, 1] × [−1, 1] at level 0, lit by a lamp out over it. */
function quay() {
  const n = 400, b = new Blobs(n)
  b.count = n
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / 20), col = i % 20
    b.center.set([1.02, 0.02 + row * 0.02, -0.4 + col * 0.04], i * 3)
    b.scale.set([0.002, 0.02, 0.02], i * 3)
    b.quat.set([0, 0, 0, 1], i * 4)
    b.color.set([0.5, 0.45, 0.4], i * 3)
    b.opacity[i] = 1
  }
  const cell = 0.02, nx = 100, nz = 100
  const water = { level: 0, x0: -1, z0: -1, nx, nz, cell, wet: new Uint8Array(nx * nz).fill(1), ripple: 1 }
  const lamp: PointLight = { position: [-0.5, 0.6, 0], color: [1, 0.8, 0.5], range: 2 }
  return { b, water, lamp }
}

test('rippled water throws a net of light on a wall: bright lines and dimmer between, about the same light in all', () => {
  const { b, water, lamp } = quay()
  const c = new Caustics(b, water)
  assert.equal(c.index.length, 400)
  const flat = new Float32Array(100 * 100)
  c.cast(flat, [lamp], 0.3)
  const still = Array.from({ length: 400 }, (_, k) => c.light[k * 3])
  assert.ok(still.every((v) => v > 0), 'a still surface lights the whole wall')
  // waves across the light's way
  const h = new Float32Array(100 * 100)
  for (let z = 0; z < 100; z++) for (let x = 0; x < 100; x++) h[z * 100 + x] = 0.004 * Math.sin(x * 0.9) + 0.003 * Math.sin(z * 0.7 + x * 0.3)
  c.cast(h, [lamp], 0.3)
  const moved = Array.from({ length: 400 }, (_, k) => c.light[k * 3])
  const ratio = moved.map((v, k) => v / still[k])
  assert.ok(Math.max(...ratio) > 1.8, `bright lines: ${Math.max(...ratio)}`)
  assert.ok(Math.min(...ratio) < 0.7, `dim between: ${Math.min(...ratio)}`)
  assert.ok(Math.max(...ratio) <= CAUSTIC_MOST * 1.5)
  // the wall's colors take it, and come back
  assert.ok(b.color[0] > 0.5)
  c.restore()
  assert.equal(b.color[0], 0.5)
})

test('no light off the water from a lamp under it, or none at all; far blobs and glowing ones take none', () => {
  const { b, water, lamp } = quay()
  b.center[1] = 5
  const glow = new Uint8Array(400); glow[1] = 200
  const c = new Caustics(b, water, {}, glow)
  assert.equal(c.index.length, 398)
  c.cast(new Float32Array(10000), [{ ...lamp, position: [0, -0.2, 0] }], 0.3)
  assert.ok(c.light.every((v) => v === 0))
  assert.equal(b.color[6], 0.5)
  c.cast(new Float32Array(10000), [], 0.3)
  assert.ok(c.light.every((v) => v === 0))
})
