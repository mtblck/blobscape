import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkScene, compileScene, decalGrid, decalPixel, type PaintDoc, type SceneDoc } from './sceneDoc.ts'
import { PAINT, paintTable } from './pixel/paint.ts'
import { buildVoxels } from './voxel.ts'

type Decal = Extract<PaintDoc, { kind: 'decal' }>
// an arrow pointing right with a dot at its top left, so a mirrored or upturned reading shows
const SIGN: Decal = {
  kind: 'decal', paint: '#806040', on: 'z', at: [0, 0.5, 0.2], size: 0.25,
  colors: { w: '#ffffff', r: '#c02020' },
  rows: ['r.......', '...w....', 'wwwwww..', '...w....', '........'],
}
const scene = (paint: PaintDoc): SceneDoc => ({
  name: 'sign', palette: ['#000000', '#806040', '#ffffff', '#c02020'], loop: 4,
  camera: { target: [0, 0.5, 0], distance: 3, azimuth: 0, elevation: 10 },
  light: { from: [0.3, 1, 0.5] },
  parts: [{ shape: { kind: 'box', at: [0, 0.5, 0], half: [0.4, 0.4, 0.2] }, paint }],
})

test('a decal reads the right way round from the side it faces, on that side only', () => {
  const g = decalGrid(SIGN), one = SIGN.size / g.high, at = (col: number, row: number, d: Decal = SIGN, n: number[] = [0, 0, 1], z = 0.2) => {
    const s = d.side ?? 1
    return decalPixel(d, g.wide, g.high, [d.at[0] + (col + 0.5 - g.wide / 2) * one * s, d.at[1] + (g.high / 2 - row - 0.5) * one, z], n)
  }
  assert.deepEqual([g.wide, g.high, g.colors], [8, 5, ['#ffffff', '#c02020']])
  // from +z, with x to the right: the dot is at the top left and the arrow's shaft along the middle row
  assert.equal(g.cells[at(0, 0)], 2)
  assert.equal(g.cells[at(5, 2)], 1)
  assert.equal(g.cells[at(7, 4)], 0)
  // not on the back of the wall, on its top, past its depth, or off the picture
  assert.equal(at(0, 0, SIGN, [0, 0, -1]), -1)
  assert.equal(at(0, 0, SIGN, [0, 1, 0.2]), -1)
  assert.equal(at(0, 0, SIGN, [0, 0, 1], 0.2 + SIGN.size), -1)
  assert.equal(at(8, 0), -1)
  // facing -z it is read from the other side, where x runs the other way, and still reads left to right
  const back: Decal = { ...SIGN, side: -1, at: [0, 0.5, -0.2] }
  assert.equal(g.cells[at(0, 0, back, [0, 0, -1], -0.2)], 2)
  assert.ok(back.at[0] + (0.5 - g.wide / 2) * one * -1 > 0, 'its left is toward +x')
  // on a wall facing +x, z runs to the left; on a floor, -z is the top
  const east: Decal = { ...SIGN, on: 'x', at: [0.4, 0.5, 0] }
  assert.equal(g.cells[decalPixel(east, 8, 5, [0.4, 0.5 + 2 * one, 3.5 * one], [1, 0, 0])], 2)
  const floor: Decal = { ...SIGN, on: 'y', at: [0, 0.9, 0], depth: 0.05 }
  assert.equal(g.cells[decalPixel(floor, 8, 5, [-3.5 * one, 0.9, -2 * one], [0, 1, 0])], 2)
})

test('the checker takes a decal and names what is wrong with one', () => {
  assert.deepEqual(checkScene(scene(SIGN)), [])
  const bad = checkScene(scene({ ...SIGN, rows: ['ww', 'w'], colors: { ww: '#ffffff' }, side: 2 as 1 }))
  assert.ok(bad.some((m) => m.includes('rows[1]')), bad.join('\n'))
  assert.ok(bad.some((m) => m.includes('not one letter')), bad.join('\n'))
  assert.ok(bad.some((m) => m.includes('side')), bad.join('\n'))
})

test('the cutter paints a decal on the wall it faces, over the paint under it', () => {
  const built = buildVoxels(compileScene(scene(SIGN)).spec(0.02)).blobs
  // some of the front is red (the dot), and none of the back is
  let redFront = 0, redBack = 0
  for (let i = 0; i < built.count; i++) {
    const c = built.color.subarray(i * 3, i * 3 + 3), red = c[0] > 2.5 * c[1] && c[0] > 2.5 * c[2]
    if (red && built.center[i * 3 + 2] > 0.15) redFront++
    if (red && built.center[i * 3 + 2] < -0.15) redBack++
  }
  assert.ok(redFront > 0 && redBack === 0, `${redFront} red in front, ${redBack} behind`)
})

test('the pixel renderer\'s table holds a decal\'s picture, a pixel four bits', () => {
  const t = paintTable([{ paint: SIGN }]), texel = (i: number) => Array.from(t.data.subarray(i * 4, i * 4 + 4))
  const root = texel(4)[0], [kind, wide, high, size] = texel(root)
  assert.deepEqual([kind, wide, high], [PAINT.decal, 8, 5])
  assert.ok(Math.abs(size - 0.25) < 1e-6)
  assert.equal(texel(texel(root + 1)[1])[0], PAINT.plain)
  const [first, count] = texel(root + 2)
  assert.equal(count, 2)
  assert.deepEqual(texel(first + 1).slice(0, 3).map((v) => Math.round(v * 255)), [0xc0, 0x20, 0x20])
  assert.deepEqual(texel(root + 3), [0, 0.5, Math.fround(0.2), 2])
  // read back as the shader reads it
  const g = decalGrid(SIGN)
  for (let k = 0; k < g.cells.length; k++) {
    const r = k % 24, f = texel(root + 5 + Math.floor(k / 24))[Math.floor(r / 6)]
    assert.equal((f >> (4 * (r % 6))) & 15, g.cells[k], `pixel ${k}`)
  }
})
