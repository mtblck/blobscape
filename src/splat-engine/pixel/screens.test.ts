import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spotLevel } from '../../splat-core/halftone.ts'
import { SCREENS, SCREEN_FRAG, screenFont, screenUniforms, spotCut } from './screens.ts'
import { PIXEL_STYLES } from './styles.ts'

test('every kind of screen has a shader, and every style with a screen names a kind there is', () => {
  for (const k of SCREENS) assert.ok(SCREEN_FRAG[k].startsWith('#version 300 es'), k)
  assert.deepEqual(Object.keys(SCREEN_FRAG).sort(), [...SCREENS].sort())
  for (const s of PIXEL_STYLES) {
    const sc = s.look?.screen
    if (!sc) continue
    assert.ok((SCREENS as readonly string[]).includes(sc.kind), s.id)
    const u = screenUniforms(sc)
    assert.equal(u.a.length, 4); assert.equal(u.b.length, 4); assert.equal(u.c0.length, 3); assert.equal(u.c1.length, 3)
    for (const v of [...u.a, ...u.b, ...u.c0, ...u.c1, u.mode]) if (!Number.isFinite(v)) assert.fail(`${s.id}: a uniform is not a number`)
  }
})

test('the halftone cuts its spot where the shared arithmetic does', () => {
  for (let a = 0; a <= 1; a += 0.05) assert.ok(Math.abs(spotCut(a) - spotLevel(a)) < 1e-12)
  assert.ok(spotCut(0) > 0.99 && spotCut(1) < -0.99)
})

test('style ids are used once', () => {
  assert.equal(new Set(PIXEL_STYLES.map((s) => s.id)).size, PIXEL_STYLES.length)
})

test('the font is a strip of whole characters', () => {
  const f = screenFont()
  assert.equal(f.data.length, f.width * f.height)
  assert.equal(f.width % 6, 0)
})
