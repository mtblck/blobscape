import assert from 'node:assert/strict'
import { test } from 'node:test'
import { blockTable } from './blocks.ts'
import { KIND, SURFEL_FLOATS, packBones, packColor, packIds, packKind } from './surfels.ts'

const surfel = (x: number, y: number, z: number, color: number, bone = 0, flags = 0) => [x, y, z, packBones(bone, bone, 1), 0.1, 0, 0, color, 0, 0.1, 0, packIds(3, 0), packKind(KIND.surface, flags), 0, 0, 0]
const RED = packColor(200, 0, 0), BLUE = packColor(0, 0, 200)

test('surfels in one cell are one cube of six faces, in their commonest color', () => {
  const data = new Float32Array([...surfel(0.2, 0.2, 0.2, RED), ...surfel(0.4, 0.3, 0.6, RED), ...surfel(0.7, 0.7, 0.7, BLUE)])
  const t = blockTable(data, 3, 3, 1)
  assert.equal(t.cubes, 1)
  assert.equal(t.solid, 6)
  for (let f = 0; f < 6; f++) {
    const o = f * SURFEL_FLOATS
    assert.equal(t.data[o + 7], RED)
    assert.equal(t.data[o + 12] & 15, KIND.face)
    // a face lies half a cell from the cube's middle, along the cross of its two axes
    const u = t.data.subarray(o + 4, o + 7), v = t.data.subarray(o + 8, o + 11)
    const out = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]].map((c) => c * 2)
    for (let k = 0; k < 3; k++) assert.ok(Math.abs(t.data[o + k] - (0.5 + out[k])) < 1e-6)
  }
})

test('the face between two cubes of one bone is left out, and kept between two bones', () => {
  const same = blockTable(new Float32Array([...surfel(0.5, 0.5, 0.5, RED), ...surfel(1.5, 0.5, 0.5, RED)]), 2, 2, 1)
  assert.equal(same.solid, 10)
  const apart = blockTable(new Float32Array([...surfel(0.5, 0.5, 0.5, RED, 0), ...surfel(1.5, 0.5, 0.5, RED, 1)]), 2, 2, 1)
  assert.equal(apart.solid, 12)
})

test('glass keeps its surfels, after the faces', () => {
  const data = new Float32Array([...surfel(0.5, 0.5, 0.5, RED), ...surfel(3, 3, 3, BLUE, 0, 4)])
  const t = blockTable(data, 2, 1, 1)
  assert.equal(t.count, 7)
  assert.deepEqual([...t.data.subarray(6 * SURFEL_FLOATS)], [...data.subarray(SURFEL_FLOATS)])
})

test('a gap in a wall of cubes is filled, and the air beside a wall is not', () => {
  const wall: number[] = []
  for (let x = 0; x < 3; x++) for (let y = 0; y < 3; y++) if (!(x === 1 && y === 1)) wall.push(...surfel(x + 0.5, y + 0.5, 0.5, RED))
  const t = blockTable(new Float32Array(wall), 8, 8, 1)
  assert.equal(t.cubes, 9)
  // a whole 3 by 3 by 1 slab shows 2 × 9 + 4 × 3 faces
  assert.equal(t.solid, 30)
})
