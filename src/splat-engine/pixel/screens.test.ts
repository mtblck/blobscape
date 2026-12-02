import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spotLevel } from '../../splat-core/halftone.ts'
import { SCREENS, SCREEN_COLORS, SCREEN_FRAG, SCREEN_INTS, screenData, screenFont, screenUniforms, spotCut, stitchPixels } from './screens.ts'
import { PIXEL_STYLES, pixelStyle } from './styles.ts'

test('every kind of screen has a shader, and every style with a screen names a kind there is', () => {
  for (const k of SCREENS) assert.ok(SCREEN_FRAG[k].startsWith('#version 300 es'), k)
  assert.deepEqual(Object.keys(SCREEN_FRAG).sort(), [...SCREENS].sort())
  for (const s of PIXEL_STYLES) {
    const sc = s.look?.screen
    if (!sc) continue
    assert.ok((SCREENS as readonly string[]).includes(sc.kind), s.id)
    const u = screenUniforms(sc)
    assert.equal(u.a.length, 4); assert.equal(u.b.length, 4); assert.equal(u.c0.length, 3); assert.equal(u.c1.length, 3)
    for (const v of [...u.a, ...u.b, ...u.c0, ...u.c1, u.mode, ...(u.ints ?? []), ...(u.colors ?? []).flat()]) if (!Number.isFinite(v)) assert.fail(`${s.id}: a uniform is not a number`)
    assert.ok((u.colors?.length ?? 0) <= SCREEN_COLORS && (u.ints?.length ?? 0) <= SCREEN_INTS, s.id)
    const data = screenData(sc, 640, 480, 2)
    if (data) assert.equal(data.make().length, data.width * data.height, s.id)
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

test('the sweater has a chart a stitch a byte, with a pattern in it, made again only when it would differ', () => {
  const knit = PIXEL_STYLES.find((s) => s.id === 'knit')!.look!.screen!
  const a = screenData(knit, 640, 480, 2)!, b = screenData(knit, 640, 480, 2)!, c = screenData(knit, 700, 480, 2)!
  const [w, h] = stitchPixels(7, 2)
  assert.equal(a.width, Math.ceil(640 / w)); assert.equal(a.height, Math.ceil(480 / h))
  assert.equal(a.key, b.key); assert.notEqual(a.key, c.key)
  const chart = a.make()
  assert.ok(chart.some((v) => v === 1) && chart.some((v) => v === 0))
  assert.ok(chart.every((v) => v <= 2))
})

test('claymation is gone: an address or kept scene naming it falls back to the first style; Unstyled and Stained glass are there', () => {
  assert.ok(!PIXEL_STYLES.some((s) => s.id === 'clay'))
  assert.equal(pixelStyle('clay').id, PIXEL_STYLES[0].id)
  const plain = pixelStyle('unstyled')
  assert.equal(plain.id, 'unstyled')
  assert.equal(plain.look?.screen, undefined)
  assert.equal(plain.look?.levels, 256)
  assert.equal(pixelStyle('glass').look?.screen?.kind, 'glass')
})
