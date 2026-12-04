import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CHECK_STARTS, PROBE_HIGH, PROBE_MID, byStrength, classOf, deviceStarts, lighter, startsOf } from './device.ts'

test('a quick card with room is high, a slow one low, a software one always low', () => {
  assert.equal(classOf({ phone: false, memory: 8, cores: 10, gpu: 'Apple M2', probe: 2 }).strength, 'high')
  assert.equal(classOf({ phone: false, memory: 8, cores: 8, gpu: 'Intel(R) UHD Graphics 620', probe: PROBE_MID.desktop - 1 }).strength, 'mid')
  assert.equal(classOf({ phone: false, cores: 4, probe: PROBE_MID.desktop + 1 }).strength, 'low')
  assert.equal(classOf({ phone: false, gpu: 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))', probe: 1 }).strength, 'low')
  assert.equal(classOf({ phone: false, probe: Infinity }).strength, 'low')
  // kept facts come back through JSON, where Infinity is null
  assert.equal(classOf(JSON.parse(JSON.stringify({ phone: false, probe: Infinity }))).strength, 'low')
  assert.equal(classOf({ phone: false }).strength, 'low', 'no WebGL 2')
})

test('memory and cores hold a quick card back', () => {
  assert.equal(classOf({ phone: false, memory: 4, probe: 1 }).strength, 'mid')
  assert.equal(classOf({ phone: false, memory: 2, probe: 1 }).strength, 'low')
  assert.equal(classOf({ phone: false, cores: 2, probe: 1 }).strength, 'low')
  // Safari and Firefox say nothing of memory: the card decides
  assert.equal(classOf({ phone: false, probe: 1 }).strength, 'high')
})

test('a phone is judged by a phone card\'s times', () => {
  assert.equal(classOf({ phone: true, memory: 8, cores: 8, probe: PROBE_HIGH.phone - 1 }).strength, 'high')
  assert.equal(classOf({ phone: true, memory: 4, cores: 8, probe: PROBE_HIGH.phone - 1 }).strength, 'mid')
  assert.equal(classOf({ phone: true, probe: PROBE_MID.phone + 1 }).strength, 'low')
})

test('starts: the strongest desktop opens finest at the smallest sizes, a phone never at its finest', () => {
  assert.deepEqual(startsOf({ strength: 'high', phone: false }), { detail: 'high', px: 1, blocks: 2 })
  assert.equal(startsOf({ strength: 'high', phone: true }).detail, 'mid')
  assert.equal(startsOf({ strength: 'high', phone: true }).px, 1)
  for (const strength of ['high', 'mid', 'low'] as const) {
    for (const phone of [false, true]) {
      const s = startsOf({ strength, phone })
      assert.ok([1, 2, 3, 4].includes(s.px) && s.blocks >= 2 && s.blocks <= 20)
      const weaker = startsOf(lighter({ strength, phone }))
      assert.ok(weaker.px >= s.px && weaker.blocks >= s.blocks, 'a lighter class never asks for more')
    }
  }
  assert.deepEqual(startsOf({ strength: 'low', phone: true }), { detail: 'low', px: 2, blocks: 4 })
})

test('on the server, the checks\' starts', () => {
  assert.deepEqual(deviceStarts(), CHECK_STARTS)
  assert.equal(byStrength('mid', { high: 'finest', mid: 'fine', low: 'standard' }), 'fine')
})
