import { test } from 'node:test'
import assert from 'node:assert/strict'
import { meltDistance } from '../../splat-engine/pixel/index.ts'
import { LAMP_STYLES } from './lamp.ts'
import { WaxFlow, FLOW_TICK } from './waxFlow.ts'
import { measureFlow, measureJumps, type FlowMeasures } from './flowMeasure.ts'
import { LAMP_COLORS, STRAIGHT_VESSEL as VESSEL, cutLamp, glassRows, waxMelt, waxShapes } from './pixelLamp.ts'

// three lamps run three minutes each past a warm start, shared by the tests that look at them
const SEEDS = [3, 7, 11]
const runs: { wax: WaxFlow; seen: FlowMeasures }[] = SEEDS.map((seed) => {
  const wax = new WaxFlow(VESSEL, seed)
  wax.run(30)
  return { wax, seen: measureFlow(wax, 180) }
})
const say = (f: (s: FlowMeasures) => number) => runs.map((r) => f(r.seen).toFixed(2)).join(', ')

test('a few big masses are up, over a pool that always lies on the bottom', () => {
  for (const { seen } of runs) {
    if (!(seen.afloat >= 0.7 && seen.afloat <= 2.2 && seen.most <= 4)) assert.fail(`masses up on average ${say((s) => s.afloat)}, at most ${say((s) => s.most)}`)
    if (!(seen.pool > 0.35 && seen.pool < 0.75)) assert.fail(`the pool's share ${say((s) => s.pool)}`)
    if (!(seen.empty < 0.2)) assert.fail(`nothing up ${say((s) => s.empty)} of the time`)
    if (!(seen.biggest > 0.2 && seen.biggest < 0.68)) assert.fail(`the biggest mass held ${say((s) => s.biggest)} of the wax`)
  }
})

test('columns pinch off, masses join, run together, part again and sink back', () => {
  for (const { wax } of runs) {
    const e = wax.events
    if (!(e.buds >= 8 && e.joins >= 8 && e.merges >= 4 && e.parts >= 2 && e.landed >= 6)) assert.fail(JSON.stringify(e))
  }
})

test('masses that touch are joined at once, nothing turns about quickly or jolts, and the volume holds', () => {
  for (const { seen } of runs) {
    if (!(seen.unjoined <= 1.1)) assert.fail(`two masses touched unjoined for ${say((s) => s.unjoined)} s`)
    if (seen.reversals !== 0) assert.fail(`quick turns about ${say((s) => s.reversals)}`)
    if (!(seen.jolt <= 0.101)) assert.fail(`a speed changed by ${say((s) => s.jolt)} glass heights a second squared`)
    if (!(seen.volume < 1e-9)) assert.fail(`the volume strayed by ${say((s) => s.volume)}`)
  }
})

test('a column rises, necks only near the end and pinches; its head rises and rests high, where the glass leaves room', () => {
  const wax = new WaxFlow(VESSEL, 5)
  const H = VESSEL.height
  let column: number | undefined, thickAtHalf = 0, rose = 0, top = 0, rest = 0
  for (let k = 0; k < 60 / FLOW_TICK; k++) {
    wax.step()
    const c = column === undefined ? wax.masses.find((m) => m.foot) : wax.byId(column)
    if (!c) continue
    column = c.id
    if (c.foot) {
      const share = (c.y - wax.pool.depth) / c.foot.pinch
      if (share > 0.45 && share < 0.55) thickAtHalf = wax.neckRadius(c) / wax.radii(c)[1]
      rose = wax.time
    } else if (c.y / H > top) { top = c.y / H; rest = wax.restAt(c) / H }
  }
  assert.ok(thickAtHalf > 0.6, `the neck halfway up was ${thickAtHalf.toFixed(2)} of the head's width`)
  // it rests as high as the glass leaves it room, never so high that it fills the narrow top
  assert.ok(rose > 0 && top > 0.7 && top > rest - 0.03, `the head reached ${top.toFixed(2)} of the glass, resting at ${rest.toFixed(2)}`)
})

test('the drawn wax moves smoothly from frame to frame, through joins, partings, pinches and slumps', () => {
  // before the drawn shapes were eased, a join or a pinch moved the surface 6% to 14% of the glass in one frame
  for (const seed of [4, 9]) {
    const wax = new WaxFlow(VESSEL, seed)
    wax.run(30)
    const j = measureJumps(wax, 45, (w, t) => { const m = waxMelt(waxShapes(w, t), LAMP_COLORS[0], t); return (x, y, z) => meltDistance(m, x, y, z).distance })
    const e = wax.events
    if (!(e.buds >= 2 && e.joins >= 2)) assert.fail(`only ${e.buds} columns and ${e.joins} joins to look at`)
    if (!(j.most < 0.035)) assert.fail(`seed ${seed}: the surface moved ${j.most.toFixed(3)} of the glass in one frame (usually ${j.usual.toFixed(4)})`)
    if (!(wax.pool.depth > 0 && Math.abs(wax.poolShown() - wax.pool.depth) < 0.01)) assert.fail('the drawn pool strays from the pool')
  }
})

test('the same seed gives the same lamp', () => {
  const a = new WaxFlow(VESSEL, 3), b = new WaxFlow(VESSEL, 3)
  a.run(40); b.run(40)
  assert.deepEqual(a.events, b.events)
  assert.deepEqual(a.masses.map((x) => [x.x, x.y, x.z, x.vol]), b.masses.map((x) => [x.x, x.y, x.z, x.vol]))
})

test("the melt holds every mass's middle and nothing far outside", () => {
  const { wax } = runs[0], t = 3.2, m = waxMelt(waxShapes(wax, t), LAMP_COLORS[0], t)
  for (const q of wax.masses) {
    if (q.into !== undefined || q.vol < wax.total * 0.02) continue
    const d = meltDistance(m, q.x, q.y, q.z).distance
    if (!(d < 0)) assert.fail(`mass ${q.id} at ${q.y.toFixed(3)} is outside the melt (${d})`)
  }
  assert.ok(meltDistance(m, 0, VESSEL.height * 0.999, 0).distance > -0.001 || wax.masses.some((q) => q.y > VESSEL.height * 0.7))
  assert.ok(meltDistance(m, 0, wax.pool.depth * 0.5, 0).distance < 0, 'the pool is in the melt')
})

test('the lamp is cut with its glass after the solid surfels', () => {
  const scene = cutLamp(LAMP_STYLES[0], LAMP_COLORS[0].liquid, 0.012)
  assert.ok(scene.solid > 1000 && scene.count > scene.solid + 500, `${scene.solid} solid, ${scene.count - scene.solid} glass`)
  const g = glassRows(scene)
  for (const h of g.height) if (!(h >= 0 && h <= 1)) assert.fail(`glass at ${h}`)
  assert.ok(scene.field, 'the base casts the lamps\' shadows')
})
