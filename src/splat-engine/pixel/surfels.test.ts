import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Blobs } from '../../splat-core/blobs.ts'
import { Skeleton } from '../rig.ts'
import type { Built } from '../body.ts'
import { FLAG, KIND, SURFEL_FLOATS, distanceField, packBones, packColor, packIds, packKind, surfelsOf } from './surfels.ts'
import { looseBones, looseSlots, looseSurfels as loose_ } from './surfels.ts'

function built(list: { center: number[]; scale: number[]; quat: number[]; color: number[]; opacity: number; joints: number[]; weights: number[] }[]): Built {
  const blobs = new Blobs(list.length)
  blobs.count = list.length
  const joints = new Uint8Array(list.length * 4), weights = new Float32Array(list.length * 4)
  list.forEach((b, i) => {
    blobs.center.set(b.center, i * 3); blobs.scale.set(b.scale, i * 3); blobs.quat.set(b.quat, i * 4); blobs.color.set(b.color, i * 3); blobs.opacity[i] = b.opacity
    joints.set(b.joints, i * 4); weights.set(b.weights, i * 4)
  })
  return { blobs, skin: { joints, weights }, skeleton: new Skeleton([{ name: 'root', parent: -1, head: [0, 0, 0] }]), partOf: new Uint16Array(list.length).fill(5) } as unknown as Built
}

test('a blob becomes a disc on its two longest axes, on its heaviest bone, and faint blobs are left out', () => {
  const half = Math.SQRT1_2
  const s = surfelsOf(built([
    // thinnest along its own y; turned a quarter turn about z, so its x axis points along the world's y
    { center: [1, 2, 3], scale: [0.4, 0.01, 0.2], quat: [0, 0, half, half], color: [1, 0.5, 0], opacity: 0.96, joints: [3, 7, 0, 0], weights: [0.3, 0.7, 0, 0] },
    { center: [9, 9, 9], scale: [1, 1, 1], quat: [0, 0, 0, 1], color: [1, 1, 1], opacity: 0.1, joints: [0, 0, 0, 0], weights: [1, 0, 0, 0] },
  ]))
  assert.equal(s.count, 1)
  assert.equal(s.data.length, SURFEL_FLOATS)
  const f = s.data
  const near = (a: ArrayLike<number>, b: number[]) => b.forEach((v, i) => assert.ok(Math.abs(a[i] - v) < 1e-5, `${Array.from(a)} against ${b}`))
  near(f.subarray(0, 3), [1, 2, 3])
  near(f.subarray(4, 7), [0, 0.4, 0])
  // the short axis, turned whichever way makes the cross of the two point along the blob's own thin axis
  near(f.subarray(8, 11).map(Math.abs), [0, 0, 0.2])
  assert.ok(f[5] * f[10] < 0, 'long × short points along the thin axis, -x here')
  // bone 7 is the heavier, with 0.7 of the two
  assert.equal(f[3] % 65536, packBones(7, 3, 0))
  assert.ok(Math.abs(Math.floor(f[3] / 65536) / 255 - 0.7) < 1 / 255)
  assert.equal(f[7], packColor(255, 128, 0))
  assert.equal(f[11], packIds(5, 0))
  assert.ok(Math.abs(s.reach - Math.hypot(1, 2, 3)) < 1e-5)
})

test('glass parts and faint blobs come after the solid ones, flagged, with how much shows through and is mirrored', () => {
  const one = (opacity: number) => ({ center: [0, 0, 0], scale: [0.1, 0.01, 0.1], quat: [0, 0, 0, 1], color: [1, 1, 1], opacity, joints: [0, 0, 0, 0], weights: [1, 0, 0, 0] })
  const b = built([one(0.3), one(0.96), one(0.96)])
  b.partOf[1] = 9
  const s = surfelsOf(b, new Map([[9, { see: 0.8, mirror: 0.25 }]]))
  assert.equal(s.count, 3)
  assert.equal(s.solid, 1)
  const row = (i: number) => Array.from(s.data.subarray(i * SURFEL_FLOATS + 11, i * SURFEL_FLOATS + 16))
  // the solid one first; then the faint blob (it shows through by as much as it is faint), then the glass part
  assert.deepEqual(row(0).slice(1), [packKind(KIND.surface, 0), 0, 0, 0])
  assert.equal(row(1)[1], packKind(KIND.surface, FLAG.glass))
  assert.ok(Math.abs(row(1)[3] - 0.7) < 1e-6 && row(1)[4] === 0)
  assert.equal(row(2)[0], packIds(9, 0))
  assert.ok(Math.abs(row(2)[3] - 0.8) < 1e-6 && row(2)[4] === 0.25)
})

test('a glass part that gives its shape has every surfel turned to face out of it, and says so', () => {
  // two discs lying on a ball's top, written facing opposite ways
  const top = (quat: number[]) => ({ center: [0, 1, 0], scale: [0.1, 0.01, 0.1], quat, color: [1, 1, 1], opacity: 0.96, joints: [0, 0, 0, 0], weights: [1, 0, 0, 0] })
  const s = surfelsOf(built([top([0, 0, 0, 1]), top([1, 0, 0, 0])]), new Map([[5, { see: 0.7, mirror: 0.3, sdf: (x: number, y: number, z: number) => Math.hypot(x, y, z) - 1 }]]))
  assert.equal(s.solid, 0)
  for (let i = 0; i < 2; i++) {
    const f = s.data.subarray(i * SURFEL_FLOATS)
    const up = f[6] * f[8] - f[4] * f[10]
    assert.ok(up > 0, `surfel ${i} faces ${up}`)
    assert.equal(f[12], packKind(KIND.surface, FLAG.glass | FLAG.outward))
  }
})

test('whole numbers packed into a float come back whole', () => {
  for (const v of [packBones(254, 255, 1), packColor(255, 255, 255), packIds(4095, 4095)]) assert.equal(new Float32Array([v])[0], v)
})

test('the distance field is 0 inside a shape, grows with distance and stops at its reach', () => {
  const ball = { sdf: (x: number, y: number, z: number) => Math.hypot(x, y, z) - 1, min: [-1, -1, -1] as [number, number, number], max: [1, 1, 1] as [number, number, number] }
  const f = distanceField([ball], 40)!
  const at = (x: number, y: number, z: number) => { const c = [x, y, z].map((v, k) => Math.floor((v - f.min[k]) / f.cell)); return (f.data[(c[2] * f.size[1] + c[1]) * f.size[0] + c[0]] / 255) * f.reach }
  assert.equal(at(0, 0, 0), 0)
  assert.ok(Math.abs(at(1.05, 0, 0) - 0.05) < f.cell, `${at(1.05, 0, 0)}`)
  assert.ok(at(0, 1.08, 0) > at(0, 1.02, 0) - 1e-9)
  assert.ok(f.reach > 0 && Math.max(...f.data) <= 255)
  assert.equal(distanceField([]), undefined)
})

test('loose things are written where their bones stand, and what a bone has sized to nothing is left out', () => {
  const blobs = { count: 3, center: [1, 0, 0, 0, 2, 0, 0, 0, 3], scale: [0.1, 0.2, 0.01, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1], quat: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], color: [1, 0, 0, 0, 1, 0, 0, 0, 1], opacity: [1, 0.5, 0.01] }
  const skin = { joints: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0], weights: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0] }
  const id = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]
  // bone 0 moved 10 along x, bone 1 sized to nothing
  const matrix = [...id, 10, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]
  const out = new Float32Array(3 * 16)
  const n = loose_({ blobs, skin, skeleton: { matrix }, glow: [255, 0, 0] }, out)
  assert.equal(n, 1)
  assert.deepEqual([out[0], out[1], out[2]], [11, 0, 0])
  // its long axis is the 0.2 one (y), its short the 0.1 one (x)
  assert.ok(Math.abs(out[5] - 0.2) < 1e-6 && Math.abs(Math.abs(out[8]) - 0.1) < 1e-6)
  assert.equal(out[13], 1); assert.equal(out[14], 1)
  // weather glows only to keep its color
  loose_({ blobs, skin, skeleton: { matrix }, glow: [255, 0, 0], weather: true }, out)
  assert.equal(out[13], 0); assert.equal(out[15], 1)
})

test('what lies has a record a blob, so the blobs of one bone can be written again alone', () => {
  const blobs = { count: 3, center: [1, 0, 0, 0, 2, 0, 0, 0, 3], scale: [0.1, 0.2, 0.01, 0.1, 0.1, 0.01, 0.1, 0.1, 0.01], quat: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1], color: [1, 0, 0, 0, 1, 0, 0, 0, 1], opacity: [1, 1, 1] }
  const skin = { joints: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0], weights: [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0] }
  const id = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]
  // bone 1 sized to nothing
  const matrix = [...id, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1]
  const a = { blobs, skin, skeleton: { matrix }, lies: true }
  assert.deepEqual([...looseBones(a)], [0, 1, 0])
  const out = new Float32Array(5 * SURFEL_FLOATS)
  // from the second record on: each blob keeps its own, shown or not
  assert.equal(looseSlots(a, out, 1), 2)
  assert.deepEqual([out[16], out[17], out[18]], [1, 0, 0])
  assert.equal(out[2 * 16 + 3], packBones(1, 1, 1))
  assert.deepEqual([out[3 * 16], out[3 * 16 + 1], out[3 * 16 + 2]], [0, 0, 3])
  // bone 1 comes out and moves: only its blob is written again, in its own record
  matrix.splice(16, 16, ...id, 5, 0, 0, 1)
  const before = out.slice()
  looseSlots(a, out, 1, [1])
  assert.deepEqual([out[2 * 16], out[2 * 16 + 1], out[2 * 16 + 2]], [5, 2, 0])
  assert.notEqual(out[2 * 16 + 3], packBones(1, 1, 1))
  for (const r of [0, 1, 3, 4]) assert.deepEqual(out.subarray(r * 16, r * 16 + 16), before.subarray(r * 16, r * 16 + 16))
})
