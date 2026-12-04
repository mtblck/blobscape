import { test } from 'node:test'
import assert from 'node:assert/strict'
import { meltDistance } from '../../splat-engine/pixel/index.ts'
import { LAMP_STYLES, WAX_COLORS, glassRadius, GLASS_HEIGHT, VESSEL } from './lamp.ts'
import { waxDistance, waxParts } from './surface.ts'
import { LIVELY, Wax, radiiOf } from './wax.ts'
import { cutLamp, glassRows, waxMelt, waxShapes, WAX_CELL } from './pixelLamp.ts'

// one lively lamp run two minutes past a warm start, shared by the tests that look at it
const wax = new Wax(VESSEL, 0.12, 7, LIVELY)
wax.run(30)
const seen = { up: 0, looks: 0, drawn: 0, stretched: 0, most: 0 }
for (let s = 0; s < 120; s += 0.5) {
  wax.run(0.5)
  const up = wax.blobs.filter((b) => b.y > wax.pool.depth + radiiOf(b)[1] * 0.5)
  seen.up += up.length; seen.looks++; seen.most = Math.max(seen.most, up.length)
  for (const b of up) { seen.drawn++; if (b.stretch > 1.4) seen.stretched++ }
}

test('the lively wax keeps five to eight blobs up, many of them drawn out', () => {
  const mean = seen.up / seen.looks
  assert.ok(mean >= 4.5 && mean <= 9, `${mean.toFixed(2)} blobs up on average`)
  assert.ok(seen.stretched / seen.drawn > 0.3, `${((seen.stretched / seen.drawn) * 100).toFixed(0)}% drawn out`)
  assert.ok(wax.events.buds > 10 && wax.events.merges > 5 && wax.events.landed > 3, JSON.stringify(wax.events))
  assert.ok(Math.abs(wax.volume() - wax.total) < wax.total * 1e-9, 'the wax keeps its volume')
})

test("the melt's distance is the surface's, away from the skin", () => {
  const t = 3.2, f = waxShapes(wax, t), m = waxMelt(f, WAX_COLORS[0], t), parts = waxParts(wax, t, WAX_CELL)
  let asked = 0, agree = 0
  for (let y = 0.01; y < GLASS_HEIGHT; y += 0.017) for (let x = -0.15; x <= 0.15; x += 0.019) for (let z = -0.15; z <= 0.15; z += 0.023) {
    if (Math.hypot(x, z) > glassRadius(y) - 0.012) continue
    const a = waxDistance(wax, parts, x, y, z, t, WAX_CELL), b = meltDistance(m, x, y, z).distance
    if (Math.abs(a) < 0.006) continue
    asked++
    if (Math.sign(a) === Math.sign(b)) agree++
  }
  assert.ok(asked > 1000 && agree / asked > 0.99, `${agree} of ${asked} agree`)
})

test('the lamp is cut with its glass after the solid surfels', () => {
  const scene = cutLamp(LAMP_STYLES[0], WAX_COLORS[0].liquid, 0.012)
  assert.ok(scene.solid > 1000 && scene.count > scene.solid + 500, `${scene.solid} solid, ${scene.count - scene.solid} glass`)
  const g = glassRows(scene)
  for (const h of g.height) if (!(h >= 0 && h <= 1)) assert.fail(`glass at ${h}`)
  assert.ok(scene.field, 'the base casts the lamps\' shadows')
})
