import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AURORA_BANDS, AURORA_FLOATS, AURORA_FPS, AURORA_POINTS, auroraAt, auroraPower, runAurora } from './aurora.ts'

const run = runAurora(12, 7)

test('a loop of the aurora is kept a few moments a second, sized to its range', () => {
  assert.equal(run.frames.length, 12 * AURORA_FPS)
  let far = 0, most = 0
  for (const f of run.frames) {
    assert.equal(f.length, AURORA_BANDS * AURORA_POINTS * AURORA_FLOATS)
    for (let i = 0; i < f.length; i += 2) {
      if (!(Math.abs(f[i]) <= 1 && f[i + 1] >= 0 && f[i + 1] <= 1)) assert.fail(`point ${i / 2}: ${f[i]}, ${f[i + 1]}`)
      far = Math.max(far, Math.abs(f[i])); most = Math.max(most, f[i + 1])
    }
  }
  // sized by what is usual: folds reach well off the rest and bright patches are bright, neither past 1
  assert.ok(far > 0.7 && far <= 1 && most > 0.7 && most <= 1, `${far}, ${most}`)
})

test('the same seed gives the same aurora, another seed another', () => {
  const again = runAurora(12, 7), other = runAurora(12, 8)
  assert.deepEqual(again.frames[5], run.frames[5])
  assert.notDeepEqual(other.frames[5], run.frames[5])
})

test('the loop joins: its end runs on into its start no faster than it moves anywhere else', () => {
  const n = run.frames.length
  const jump = (a: Float32Array, b: Float32Array) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m }
  let most = 0
  for (let k = 0; k + 1 < n; k++) most = Math.max(most, jump(run.frames[k], run.frames[k + 1]))
  assert.ok(jump(run.frames[n - 1], run.frames[0]) <= most * 1.2, `${jump(run.frames[n - 1], run.frames[0])} against ${most}`)
})

test('a curtain is smooth along its length, and it moves', () => {
  const f = run.frames[10]
  let step = 0
  for (let b = 0; b < AURORA_BANDS; b++) for (let i = 0; i < AURORA_POINTS; i++) {
    const a = (b * AURORA_POINTS + i) * 2, c = (b * AURORA_POINTS + ((i + 1) % AURORA_POINTS)) * 2
    step = Math.max(step, Math.abs(f[a] - f[c]), Math.abs(f[a + 1] - f[c + 1]))
  }
  assert.ok(step < 0.35, `a step of ${step} between neighbors`)
  const later = run.frames[40]
  let moved = 0
  for (let i = 0; i < f.length; i++) moved = Math.max(moved, Math.abs(f[i] - later[i]))
  assert.ok(moved > 0.2)
})

test('between kept moments it is blended, and its power stays about 1', () => {
  const half = auroraAt(run, 0.5 / AURORA_FPS)
  assert.ok(Math.abs(half[1] - (run.frames[0][1] + run.frames[1][1]) / 2) < 1e-6)
  assert.deepEqual(auroraAt(run, 12 + 1), auroraAt(run, 1))
  let mean = 0
  for (let k = 0; k < 120; k++) { const p = auroraPower(run, k * 0.1); assert.ok(p > 0.2 && p < 3); mean += p / 120 }
  assert.ok(Math.abs(mean - 1) < 0.05)
})
