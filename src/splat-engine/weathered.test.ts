import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkScene, compileScene, stainAt, type PaintDoc, type SceneDoc } from './sceneDoc.ts'
import { Skeleton } from './rig.ts'

type Weathered = Extract<PaintDoc, { kind: 'weathered' }>
const WALL: Vec = [0, 0, 1]
type Vec = [number, number, number]

test('weathering stains a wall in streaks under its ledges, blotches and a damp line, and changes cell to cell', () => {
  const p: Weathered = { kind: 'weathered', paint: '#808080', stain: '#203020', streaks: 0.5, every: 0.5, long: 0.3, mottle: 0, damp: 0.1, seed: 2 }
  const cell = 0.01
  // under the damp line it is all stain; well above it, only where a streak runs
  for (let x = 0; x < 1; x += 0.013) if (stainAt(p, [x, 0.0, 0], WALL, cell) < 0.8) assert.fail(`below the tide at ${x}`)
  let streaked = 0, clean = 0
  for (let x = 0; x < 1; x += cell) { const k = stainAt(p, [x, 0.42, 0], WALL, cell); if (k > 0.2) streaked++; else if (k === 0) clean++ }
  assert.ok(streaked > 10 && clean > 10, `${streaked} streaked, ${clean} clean`)
  // a streak fades as it runs down from its ledge
  const col = Array.from({ length: 100 }, (_, i) => i * cell).find((x) => stainAt(p, [x, 0.47, 0], WALL, cell) > 0.4)!
  assert.ok(stainAt(p, [col, 0.47, 0], WALL, cell) >= stainAt(p, [col, 0.3, 0], WALL, cell))
  // blotches cover about the share asked for, and none on a clean paint
  const blot: Weathered = { ...p, streaks: 0, damp: undefined, mottle: 0.4, size: 0.05 }
  let on = 0, all = 0
  for (let x = 0; x < 2; x += 0.01) for (let y = 0.2; y < 1.2; y += 0.01) { all++; if (stainAt(blot, [x, y, 0], WALL, cell) > 0) on++ }
  assert.ok(on / all > 0.08 && on / all < 0.6, `${on / all}`)
  assert.equal(stainAt({ ...blot, mottle: 0 }, [0.3, 0.5, 0], WALL, cell), 0)
})

test('smoke rises from its box floor, swells and thins out, and comes round again each loop', () => {
  const doc: SceneDoc = {
    name: 'Smoke', loop: 6, light: { from: [0, 1, 0], ambient: 1, shadow: 0 }, palette: ['#000000', '#808080'], sky: ['#000000', '#101010'], look: {},
    camera: { target: [0, 0.5, 0], distance: 3, azimuth: 0, elevation: 10 },
    parts: [{ shape: { kind: 'box', at: [0, -0.05, 0], half: [0.5, 0.05, 0.5] }, paint: '#808080' }],
    air: { specks: [{ kind: 'smoke', count: 12, from: [-0.02, 0.1, -0.02], to: [0.02, 0.8, 0.02], colors: ['#808080'] }] },
  }
  assert.deepEqual(checkScene(doc), [])
  const c = compileScene(doc), sk = new Skeleton(c.bones)
  const smoke = c.bones.map((b, i) => (b.name.startsWith('~speck') ? i : -1)).filter((i) => i >= 0)
  assert.equal(smoke.length, 12)
  const at = (t: number) => { c.pose(sk, t); sk.update(); return smoke.map((i) => ({ y: sk.matrix[i * 16 + 13], size: sk.size[i] })) }
  const a = at(1.1), b = at(1.1 + doc.loop)
  for (let k = 0; k < 12; k++) if (Math.abs(a[k].y - b[k].y) > 1e-6 || Math.abs(a[k].size - b[k].size) > 1e-6) assert.fail('does not loop')
  // over a loop every puff spends time low and small-ish and higher up, never below the floor
  const ys = Array.from({ length: 30 }, (_, i) => at(i * 0.2)).flat()
  if (ys.some((s) => s.y < 0.09)) assert.fail('below its floor')
  assert.ok(Math.max(...ys.map((s) => s.y)) > 0.5)
  assert.ok(ys.some((s) => s.size > 1.2) && ys.some((s) => s.size < 0.4), 'swells as it rises and is gone at the end')
})
