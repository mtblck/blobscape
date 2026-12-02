import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLOUD_CELLS, CLOUD_FPS, cloudLevel, cloudsAt, runClouds } from './cloudField.ts'

const run = runClouds(8, 3), N = CLOUD_CELLS

test('a loop of clouds is kept a few moments a second and reaches full somewhere', () => {
  assert.equal(run.frames.length, 8 * CLOUD_FPS)
  let most = 0
  for (const f of run.frames) { assert.equal(f.length, N * N); for (const v of f) most = Math.max(most, v) }
  assert.equal(most, 255)
})

test('the same seed gives the same sky', () => {
  assert.deepEqual(runClouds(8, 3).frames[4], run.frames[4])
  assert.notDeepEqual(runClouds(8, 4).frames[4], run.frames[4])
})

test('a cover is a level: about that share of the sky is over it, and a heavier cover holds the lighter one', () => {
  const share = (level: number) => { let n = 0; for (const f of run.frames) for (const v of f) if (v / 255 >= level) n++; return n / (run.frames.length * N * N) }
  let last = 2
  for (const cover of [0.1, 0.3, 0.5, 0.8]) {
    const level = cloudLevel(run, cover)
    assert.ok(level < last, 'levels come down as cover goes up')
    last = level
    assert.ok(Math.abs(share(level) - cover) < 0.05, `${cover}: ${share(level)}`)
  }
  assert.ok(share(cloudLevel(run, 0)) < 0.001)
})

test('the loop joins and the sky is smooth from cell to cell', () => {
  const n = run.frames.length
  const jump = (a: Uint8Array, b: Uint8Array) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i] - b[i])); return m }
  let most = 0
  for (let k = 0; k + 1 < n; k++) most = Math.max(most, jump(run.frames[k], run.frames[k + 1]))
  assert.ok(most > 0 && jump(run.frames[n - 1], run.frames[0]) <= most * 1.3)
  const f = run.frames[3]
  let step = 0
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) step = Math.max(step, Math.abs(f[z * N + x] - f[z * N + ((x + 1) % N)]))
  assert.ok(step < 70, `a step of ${step}`)
})

test('between kept moments it is blended', () => {
  const half = cloudsAt(run, 0.5 / CLOUD_FPS), i = 1000
  assert.ok(Math.abs(half[i] - (run.frames[0][i] + run.frames[1][i]) / 2) <= 1)
  assert.deepEqual(cloudsAt(run, 8 + 1), cloudsAt(run, 1))
})
