import { test } from 'node:test'
import assert from 'node:assert/strict'
import { alongOf, basisOf, depthOf, panned, perspectiveOf, pixelOf, projectView, sightOf, snapped, turnStep, unprojectView, type IsoView } from './camera.ts'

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

test('with perspective a point goes to its pixel and back, through the depth buffer as the shaders read it', () => {
  const b = basisOf(200, 12), origin = [3.1, 0.8, -7.4]
  const v = perspectiveOf(55, 5.4, 240)
  const depth = 1 / 80
  for (const p of [[3, 0.2, -5], [4.2, 1.9, -12], [-1, 0, -20], [3.3, 0.85, -7.2]]) {
    const [x, y, along] = projectView(p, origin, b, v.unit, v.persp)
    // as a depth buffer holds it (a float target here; the real one rounds to 24 bits)
    const back = unprojectView([x, y], alongOf(depthOf(along, depth), depth), origin, b, v.unit, v.persp)
    for (const k of [0, 1, 2]) assert.ok(Math.abs(back[k] - p[k]) < 1e-9, `${p}: ${back}`)
  }
})

test('every pixel\'s line of sight starts at the eye and runs along its own way', () => {
  const b = basisOf(75, 20), origin = [0, 1, 0], v = perspectiveOf(60, 4, 200)
  const eye = origin.map((c, i) => c - b.fwd[i] * v.distance)
  for (const s of [[0, 0], [90, -40], [-60, 70]] as [number, number][]) {
    const at = unprojectView(s, -v.distance, origin, b, v.unit, v.persp)
    for (const k of [0, 1, 2]) assert.ok(Math.abs(at[k] - eye[k]) < 1e-9)
    // a step `t` along the sight from the target's plane is `t` further along the view and on the same pixel
    const way = sightOf(s, b, v.persp), from = unprojectView(s, 0, origin, b, v.unit, v.persp)
    const q = from.map((c, i) => c + way[i] * 3.7)
    const [x, y, along] = projectView(q, origin, b, v.unit, v.persp)
    assert.ok(Math.abs(x - s[0]) < 1e-9 && Math.abs(y - s[1]) < 1e-9 && Math.abs(along - 3.7) < 1e-9)
  }
})

test('with perspective a thing twice as far from the eye is half as big; with none it is the same size', () => {
  const b = basisOf(0, 0), origin = [0, 0, 0], v = perspectiveOf(50, 5, 300)
  const wide = (z: number, persp: number) => projectView([1, 0, z], origin, b, v.unit, persp)[0] - projectView([0, 0, z], origin, b, v.unit, persp)[0]
  // looking along -z from +5: z = 0 is 5 from the eye, z = -5 is 10
  assert.ok(Math.abs(wide(0, v.persp) / wide(-5, v.persp) - 2) < 1e-9)
  assert.ok(Math.abs(wide(0, 0) - wide(-5, 0)) < 1e-12)
  // and at the target's plane the picture is as tall as the field of view says
  assert.ok(Math.abs(v.unit * 300 - 2 * 5 * Math.tan((50 * Math.PI) / 360)) < 1e-9)
})

test('with no perspective the arithmetic is the flat view\'s', () => {
  const b = basisOf(33, 41), origin = [0.2, 0.1, -0.3], p = [1, 2, 3]
  const [x, y] = projectView(p, origin, b, 0.01)
  const flat = pixelOf(p, origin, b, 0.01)
  assert.ok(Math.abs(x - flat[0]) < 1e-9 && Math.abs(y - flat[1]) < 1e-9)
  assert.deepEqual(sightOf([12, -4], b), b.fwd)
})

test('turning in steps goes to the next whole step either way', () => {
  assert.equal(turnStep(35, 1), 45)
  assert.equal(turnStep(35, -1), 0)
  assert.equal(turnStep(45, 1), 90)
  assert.equal(turnStep(0, -1), 315)
  assert.equal(turnStep(315, 1), 0)
})
