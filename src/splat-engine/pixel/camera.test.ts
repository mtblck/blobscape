import { test } from 'node:test'
import assert from 'node:assert/strict'
import { basisOf, panned, pixelOf, snapped, turnStep, type IsoView } from './camera.ts'

const dot = (a: readonly number[], b: readonly number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

test('the view\'s three ways are at right angles and unit length', () => {
  for (const [az, el] of [[0, 0], [35, 30], [225, 60], [-80, 12]]) {
    const b = basisOf(az, el)
    for (const v of [b.right, b.up, b.fwd]) assert.ok(Math.abs(dot(v, v) - 1) < 1e-9)
    assert.ok(Math.abs(dot(b.right, b.up)) < 1e-9 && Math.abs(dot(b.right, b.fwd)) < 1e-9 && Math.abs(dot(b.up, b.fwd)) < 1e-9)
    assert.ok(b.up[1] > 0, 'up points up the picture')
  }
})

test('a view from the front looks along -z with +x to the right', () => {
  const b = basisOf(0, 0)
  assert.deepEqual(b.right.map((v) => Math.round(v) + 0), [1, 0, 0])
  assert.deepEqual(b.fwd.map((v) => Math.round(v) + 0), [0, 0, -1])
})

test('however the view is slid, a still point keeps the same place within its pixel', () => {
  const view: IsoView = { target: [0.31, 0.77, -0.2], azimuth: 35, elevation: 30, unit: 0.0123 }
  const b = basisOf(view.azimuth, view.elevation)
  const point = [0.4321, 0.1234, 0.9876]
  const frac = (x: number) => x - Math.floor(x)
  const first = pixelOf(point, snapped(view, b).origin, b, view.unit).map(frac)
  let moved = false
  for (let i = 1; i < 40; i++) {
    const v = panned(view, i * 0.37, -i * 0.61)
    const s = snapped(v, b)
    assert.ok(Math.abs(s.shift[0]) <= 0.5 + 1e-9 && Math.abs(s.shift[1]) <= 0.5 + 1e-9)
    const at = pixelOf(point, s.origin, b, v.unit).map(frac)
    // the same share of a pixel each time (or the same across a pixel's edge)
    for (const k of [0, 1]) { const d = Math.abs(at[k] - first[k]); assert.ok(Math.min(d, 1 - d) < 1e-6, `slide ${i}: ${at[k]} against ${first[k]}`) }
    if (Math.abs(s.shift[0]) > 0.05) moved = true
  }
  assert.ok(moved, 'the leftover part of a pixel is handed to the page')
})

test('the snapped origin and the shift give the target back', () => {
  const view: IsoView = { target: [1.234, 0.5, -2.2], azimuth: 110, elevation: 42, unit: 0.02 }
  const b = basisOf(view.azimuth, view.elevation)
  const s = snapped(view, b)
  const at = pixelOf(view.target, s.origin, b, view.unit)
  assert.ok(Math.abs(at[0] - s.shift[0]) < 1e-9 && Math.abs(at[1] - s.shift[1]) < 1e-9)
})

test('turning in steps goes to the next whole step either way', () => {
  assert.equal(turnStep(35, 1), 45)
  assert.equal(turnStep(35, -1), 0)
  assert.equal(turnStep(45, 1), 90)
  assert.equal(turnStep(0, -1), 315)
  assert.equal(turnStep(315, 1), 0)
})
