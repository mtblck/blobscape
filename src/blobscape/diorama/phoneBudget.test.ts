import { test } from 'node:test'
import assert from 'node:assert/strict'
import { PHONE_DISCS, densityOf, discsAt, heldSpacing } from './phoneBudget.ts'

test('a light scene is cut as asked, a heavy one only as fine as the budget holds', () => {
  const FINEST = 0.017
  // the windmill and the stone hand, as counted at Standard
  const mill = densityOf(74_696, FINEST), hand = densityOf(197_113, FINEST)
  assert.equal(heldSpacing(FINEST / 2, mill), FINEST / 2)
  assert.equal(heldSpacing(FINEST, hand), FINEST)
  for (const by of [2, 3]) {
    const s = heldSpacing(FINEST / by, hand)
    assert.ok(s > FINEST / by && s < FINEST)
    assert.ok(discsAt(hand, s) <= PHONE_DISCS)
    assert.ok(discsAt(hand, s) > PHONE_DISCS * 0.9)
  }
  assert.equal(heldSpacing(0.01, undefined), 0.01)
})
