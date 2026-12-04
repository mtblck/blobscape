import { test } from 'node:test'
import assert from 'node:assert/strict'
import { meltDistance } from '../../splat-engine/pixel/index.ts'
import { LAMP_STYLES, WAX_COLORS, glassRadius, GLASS_HEIGHT, VESSEL } from './lamp.ts'
import { waxDistance, waxParts } from './surface.ts'
import { VISCOUS, WAX_TICK, Wax, radiiOf } from './wax.ts'
import { cutLamp, glassRows, waxMelt, waxShapes, WAX_CELL } from './pixelLamp.ts'

// one creeping lamp run two minutes past a warm start, shared by the tests that look at it: how many blobs are up,
// how they move (no speed turned about quickly, no jolt), and how long any two touch without running together
const wax = new Wax(VESSEL, 0.12, 7, VISCOUS)
wax.run(30)
const H = VESSEL.height
const seen = { up: 0, looks: 0, drawn: 0, stretched: 0, most: 0, reversals: 0, jolt: 0, touch: 0 }
const was = new Map<number, number[]>()
const history = new Map<number, number[][]>()
const touching = new Map<string, number>()
for (let k = 0; k < 120 / WAX_TICK; k++) {
  wax.step()
  const t = wax.time
  for (const b of wax.blobs) {
    const p = was.get(b.id)
    if (p && b.into === undefined) seen.jolt = Math.max(seen.jolt, Math.hypot(b.vx - p[0], b.vy - p[1], b.vz - p[2]) / WAX_TICK / H)
    was.set(b.id, [b.vx, b.vy, b.vz])
    // a quick turn about: going one way over a sixtieth of the glass a second, and the other way within half a second
    const h = history.get(b.id) ?? []
    h.push([t, b.vx, b.vy, b.vz])
    while (h[0][0] < t - 0.5) h.shift()
    history.set(b.id, h)
    const quick = 0.015 * H
    if (b.into === undefined && h.some((o) => (o[2] > quick && b.vy < -quick) || (o[2] < -quick && b.vy > quick) || o[1] * b.vx + o[3] * b.vz < -quick * quick)) seen.reversals++
  }
  const free = wax.blobs.filter((b) => b.into === undefined && b.grow <= 0), now = new Set<string>()
  for (const a of free) for (const c of free) {
    if (a.id >= c.id || Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z) > (radiiOf(a)[1] + radiiOf(c)[1]) * 1.02) continue
    const key = `${a.id}:${c.id}`, held = (touching.get(key) ?? 0) + WAX_TICK
    now.add(key); touching.set(key, held); seen.touch = Math.max(seen.touch, held)
  }
  for (const key of [...touching.keys()]) if (!now.has(key)) touching.delete(key)
  if (k % 30) continue
  const up = wax.blobs.filter((b) => b.y > wax.pool.depth + radiiOf(b)[1] * 0.5)
  seen.up += up.length; seen.looks++; seen.most = Math.max(seen.most, up.length)
  for (const b of up) { seen.drawn++; if (b.stretch > 1.4) seen.stretched++ }
}

test('the creeping wax keeps three to six blobs up, buds, splits, runs together and lands', () => {
  const mean = seen.up / seen.looks
  assert.ok(mean >= 3 && mean <= 6.5 && seen.most <= 10, `${mean.toFixed(2)} blobs up on average, at most ${seen.most}`)
  assert.ok(seen.stretched / seen.drawn > 0.3, `${((seen.stretched / seen.drawn) * 100).toFixed(0)}% drawn out`)
  const e = wax.events
  assert.ok(e.buds > 10 && e.merges > 10 && e.landed > 3 && e.splits > 2, JSON.stringify(e))
  assert.ok(Math.abs(wax.volume() - wax.total) < wax.total * 1e-9, 'the wax keeps its volume')
})

test('the creeping wax never turns about quickly or jolts, and nothing stays pressed against another', () => {
  assert.equal(seen.reversals, 0, 'a blob turned about within half a second')
  assert.ok(seen.jolt < 0.5, `a blob's speed changed by ${seen.jolt.toFixed(2)} glass heights a second squared`)
  assert.ok(seen.touch < 8, `two blobs touched for ${seen.touch.toFixed(1)} s without running together or parting`)
})

test('the same seed gives the same creeping lamp', () => {
  const a = new Wax(VESSEL, 0.12, 3, VISCOUS), b = new Wax(VESSEL, 0.12, 3, VISCOUS)
  a.run(20); b.run(20)
  assert.deepEqual(a.events, b.events)
  assert.deepEqual(a.blobs.map((x) => [x.x, x.y, x.z]), b.blobs.map((x) => [x.x, x.y, x.z]))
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
