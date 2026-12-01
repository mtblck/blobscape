import { test } from 'node:test'
import assert from 'node:assert/strict'
import { toOklab } from '../../splat-core/color.ts'
import { gradeLut, grader, type Rgb } from './grade.ts'

const EMBER: Rgb[] = [[0x12, 0x0a, 0x06], [0x4d, 0x26, 0x0b], [0xa8, 0x5d, 0x12], [0xf5, 0xb8, 0x3d], [0xff, 0xf6, 0xd6], [0xcf, 0xe9, 0xf2]]

test('a color that is in the palette comes back as itself', () => {
  const grade = grader(EMBER)
  for (const p of EMBER) {
    const out = grade([p[0] / 255, p[1] / 255, p[2] / 255])
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(out[k] * 255 - p[k]) < 3, `${p} came back ${out.map((v) => Math.round(v * 255))}`)
  }
})

test('a color from outside takes a palette hue and keeps its lightness, with steps between palette colors', () => {
  const grade = grader(EMBER)
  // a mid green, which Ember has none of: it comes out far less green, about as light
  const green: Rgb = [0.2, 0.7, 0.25], out = grade(green)
  const [l0, a0] = toOklab(green), [l1, a1] = toOklab(out)
  assert.ok(Math.abs(l1 - l0) < 0.06, `lightness ${l0} to ${l1}`)
  assert.ok(a1 > a0 + 0.08, 'moved off green toward the palette')
  // a run of oranges between two palette colors gives many different colors, not two
  const seen = new Set<string>()
  for (let i = 0; i <= 20; i++) { const t = i / 20; seen.add(grade([0.3 + 0.36 * t, 0.15 + 0.21 * t, 0.04 + 0.03 * t]).map((v) => Math.round(v * 255)).join()) }
  assert.ok(seen.size > 12, `${seen.size} steps`)
})

test('no palette changes nothing, and the cube is laid red fastest', () => {
  assert.deepEqual(grader([])([0.2, 0.4, 0.6]), [0.2, 0.4, 0.6])
  const lut = gradeLut([], 4)
  assert.equal(lut.length, 4 ** 3 * 4)
  assert.deepEqual(Array.from(lut.subarray(4, 8)), [85, 0, 0, 255])
  assert.deepEqual(Array.from(lut.subarray(16 * 4, 16 * 4 + 4)), [0, 0, 85, 255])
})
