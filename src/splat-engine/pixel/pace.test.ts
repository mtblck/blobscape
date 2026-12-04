import { test } from 'node:test'
import assert from 'node:assert/strict'
import { WAIT_FRAMES, WAIT_MS, clocksAfter, keepWaiting } from './pace.ts'

test('a card that has answered before is waited for by the clock, however many frames go by', () => {
  assert.equal(keepWaiting(true, 10_000, WAIT_MS - 1), true)
  assert.equal(keepWaiting(true, 1, WAIT_MS), false)
})

test('a card that never answered is waited for a few frames only', () => {
  assert.equal(keepWaiting(false, WAIT_FRAMES - 1, 60_000), true)
  assert.equal(keepWaiting(false, WAIT_FRAMES, 0), false)
})

test('time out of sight is taken out of the scene clock, so the loop goes on from where it was left', () => {
  const began = 1000, left = 5000, back = 65_000, loop = 12_000
  const c = clocksAfter(began, back - left, back)
  assert.equal((back - c.began) % loop, (left - began) % loop)
  assert.equal(c.lastDrawn, back)
  assert.equal(clocksAfter(began, -5, back).began, began)
})
