import { test } from 'node:test'
import assert from 'node:assert/strict'
import { LAPTOP_DISCS, MOST_DISCS, PHONE_DISCS, STANDARD_SPACING, budgetLine, budgetOf, densityOf, discsAt, finestBy, heldSpacing } from './phoneBudget.ts'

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

test('a scene is sized against every target, not against one cap', () => {
  // the stone hand as counted at Standard, measured at the coarsest detail's spacing
  const coarse = 0.042, count = Math.round(197_113 * (STANDARD_SPACING / coarse) ** 2)
  const b = budgetOf(count, coarse)
  assert.ok(Math.abs(b.discs[0] - 197_113) < 200 && Math.abs(b.discs[1] - 4 * 197_113) < 800)
  assert.ok(b.holds.phone > 1.4 && b.holds.phone < 1.5)
  assert.ok(b.holds.laptop > 3 && b.holds.laptop < 3.3)
  assert.ok(b.holds.baked > 4.4 && b.holds.baked < 4.6)
  // what a target holds is within its budget, and a little finer is not
  const density = densityOf(count, coarse)
  for (const most of [PHONE_DISCS, LAPTOP_DISCS, MOST_DISCS]) {
    const by = finestBy(density, most)
    assert.ok(discsAt(density, STANDARD_SPACING / by) <= most * 1.0001)
    assert.ok(discsAt(density, STANDARD_SPACING / (by * 1.05)) > most)
  }
  assert.equal(finestBy(densityOf(1000, STANDARD_SPACING), PHONE_DISCS), 8)
  assert.match(budgetLine(count, coarse), /^197,000 discs at Standard, 788,000 at Fine, 1,774,000 at Finest; a phone holds it to 1\.4 times Standard, a laptop to 3\.1, a baked cut to 4\.5$/)
  assert.equal(heldSpacing(STANDARD_SPACING / 3, density, LAPTOP_DISCS), STANDARD_SPACING / 3)
  assert.ok(heldSpacing(STANDARD_SPACING / 4, density, LAPTOP_DISCS) > STANDARD_SPACING / 4)
})
