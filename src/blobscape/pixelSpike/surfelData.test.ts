import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Blobs } from '../../splat-core/blobs.ts'
import { Skeleton } from '../../splat-engine/rig.ts'
import type { Built } from '../../splat-engine/body.ts'
import { SURFEL_BYTES, surfelsOf } from './surfelData.ts'

function built(list: { center: number[]; scale: number[]; quat: number[]; color: number[]; opacity: number; joints: number[]; weights: number[] }[]): Built {
  const blobs = new Blobs(list.length)
  blobs.count = list.length
  const joints = new Uint8Array(list.length * 4), weights = new Float32Array(list.length * 4)
  list.forEach((b, i) => {
    blobs.center.set(b.center, i * 3); blobs.scale.set(b.scale, i * 3); blobs.quat.set(b.quat, i * 4); blobs.color.set(b.color, i * 3); blobs.opacity[i] = b.opacity
    joints.set(b.joints, i * 4); weights.set(b.weights, i * 4)
  })
  return { blobs, skin: { joints, weights }, skeleton: new Skeleton([{ name: 'root', parent: -1, head: [0, 0, 0] }]), partOf: new Uint16Array(list.length) } as unknown as Built
}

test('a blob becomes a disc on its two longest axes, on its heaviest bone, and faint blobs are left out', () => {
  const half = Math.SQRT1_2
  const s = surfelsOf(built([
    // thinnest along its own y; turned a quarter turn about z, so its x axis points along the world's y
    { center: [1, 2, 3], scale: [0.4, 0.01, 0.2], quat: [0, 0, half, half], color: [1, 0.5, 0], opacity: 0.96, joints: [3, 7, 0, 0], weights: [0.3, 0.7, 0, 0] },
    { center: [9, 9, 9], scale: [1, 1, 1], quat: [0, 0, 0, 1], color: [1, 1, 1], opacity: 0.2, joints: [0, 0, 0, 0], weights: [1, 0, 0, 0] },
  ]))
  assert.equal(s.count, 1)
  assert.equal(s.data.byteLength, SURFEL_BYTES)
  const f = new Float32Array(s.data, 0, 9), u = new Uint8Array(s.data, 36, 4)
  const near = (a: ArrayLike<number>, b: number[]) => b.forEach((v, i) => assert.ok(Math.abs(a[i] - v) < 1e-5, `${Array.from(a)} against ${b}`))
  near(f.subarray(0, 3), [1, 2, 3])
  near(f.subarray(3, 6), [0, 0.4, 0])
  near(f.subarray(6, 9), [0, 0, 0.2])
  assert.deepEqual(Array.from(u), [255, 128, 0, 7])
  // its thinnest axis, its own y, points along the world's -x after the quarter turn
  assert.deepEqual(Array.from(new Int8Array(s.data, 40, 3)), [-127, 0, 0])
  assert.equal(new Uint8Array(s.data, 43, 1)[0], 0)
  assert.ok(Math.abs(s.reach - Math.hypot(1, 2, 3)) < 1e-5)
})
