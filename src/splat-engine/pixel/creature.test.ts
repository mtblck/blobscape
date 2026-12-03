import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Blobs } from '../../splat-core/blobs.ts'
import { Skeleton, emptySkin, setWeights, skinBlob } from '../rig.ts'
import { applyMorphs, targetFrom, targetWeights, type Morph } from '../morph.ts'
import { weightGradients } from '../stretch.ts'
import { cutPixelCreature, morphTargetWeights, skinnedSurfel, SKIN_FLOATS } from './creature.ts'
import { KIND, SURFEL_FLOATS } from './surfels.ts'

/** A strip of flat blobs from one bone's head to the next's, weighted between them: a knee. */
function knee() {
  const sk = new Skeleton([{ name: 'thigh', parent: -1, head: [0, 0, 0] }, { name: 'shin', parent: 0, head: [0, 1, 0] }])
  const n = 240, blobs = new Blobs(n), skin = emptySkin(n)
  for (let i = 0; i < n; i++) {
    const y = (Math.floor(i / 6) / 39) * 2, x = ((i % 6) - 2.5) * 0.05
    // flat in z, a little turned, so both kept axes are tilted
    blobs.push({ center: [x, y, 0], scale: [0.04, 0.03, 1e-5], quat: [0, 0, Math.sin(0.2), Math.cos(0.2)], color: [0.6, 0.4, 0.3], opacity: 1 })
    const t = Math.max(0, Math.min(1, (y - 0.7) / 0.6))
    setWeights(skin, i, [[0, 1 - t], [1, t]])
  }
  return { blobs, skin, skeleton: sk, partOf: new Uint16Array(n) }
}

const cov = (u: number[], v: number[]) => [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]].map(([a, b]) => u[a] * u[b] + v[a] * v[b])

test("a creature's surfel bends with its bones and stretches between them as the blob engine's skinning does", () => {
  const body = knee()
  const scene = cutPixelCreature(() => body, { live: false })
  assert.equal(scene.count, 240)
  const sk = body.skeleton
  sk.setRotation(1, [Math.sin(0.6), 0, 0, Math.cos(0.6)])
  sk.update()
  const grads = weightGradients(body.blobs, body.skin, body.partOf)!
  assert.ok(grads, 'a knee has blobs on two bones')
  const c = new Float32Array(3), m = new Float32Array(6)
  let stretched = 0
  for (let k = 0; k < scene.count; k++) {
    const d = k * SURFEL_FLOATS
    // the blob it came from, by its rest middle
    const i = [...Array(240).keys()].find((j) => Math.abs(body.blobs.center[j * 3] - scene.data[d]) < 1e-6 && Math.abs(body.blobs.center[j * 3 + 1] - scene.data[d + 1]) < 1e-6)!
    skinBlob(body.blobs.center.subarray(i * 3), body.blobs.scale.subarray(i * 3), body.blobs.quat.subarray(i * 4), body.skin.joints.subarray(i * 4), body.skin.weights.subarray(i * 4), sk, 'linear', c, 0, m, 0, grads, i * 9)
    const at = skinnedSurfel(scene.data, scene.skin!, k, sk.matrix)
    for (let r = 0; r < 3; r++) if (Math.abs(at.center[r] - c[r]) > 1e-5) assert.fail(`surfel ${k}: middle ${at.center} against ${[...c]}`)
    const mine = cov(at.u, at.v)
    for (let e = 0; e < 6; e++) if (Math.abs(mine[e] - m[e]) > 1e-6) assert.fail(`surfel ${k}: shape ${mine} against ${[...m]}`)
    if (scene.skin!.subarray(k * SKIN_FLOATS + 7, (k + 1) * SKIN_FLOATS).some((g) => g !== 0)) stretched++
  }
  assert.ok(stretched > 20, `${stretched} surfels stretch`)
})

test("a creature's morphs move its surfels as applyMorphs moves its blobs", () => {
  const body = knee()
  const swell: Morph = { name: 'swell', targets: [targetFrom(body.blobs, (p) => [p[0] * 1.6, p[1] + 0.1 * p[0], p[2]])] }
  const scene = cutPixelCreature(() => ({ ...body, morphs: [swell] }), { live: false })
  assert.deepEqual(scene.morphs?.targets, [1])
  const out = body.blobs.clone()
  applyMorphs(body.blobs, [swell], [0.7], out)
  const tw = morphTargetWeights(scene.morphs!.targets, [0.7])
  for (let k = 0; k < scene.count; k++) {
    const d = k * SURFEL_FLOATS
    const i = [...Array(240).keys()].find((j) => Math.abs(body.blobs.center[j * 3] - scene.data[d]) < 1e-6 && Math.abs(body.blobs.center[j * 3 + 1] - scene.data[d + 1]) < 1e-6)!
    const at = skinnedSurfel(scene.data, scene.skin!, k, body.skeleton.matrix, { data: scene.morphs!.data, count: scene.count, tw })
    for (let r = 0; r < 3; r++) if (Math.abs(at.center[r] - out.center[i * 3 + r]) > 1e-5) assert.fail(`surfel ${k}: morphed middle`)
    // the covariance of the morphed blob, with its thin axis next to nothing
    const one = new Blobs(1)
    one.push({ center: [0, 0, 0], scale: [out.scale[i * 3], out.scale[i * 3 + 1], out.scale[i * 3 + 2]], quat: [...out.quat.subarray(i * 4, i * 4 + 4)] as [number, number, number, number], color: [0, 0, 0], opacity: 1 })
    const want = new Float32Array(6), skip = new Float32Array(3)
    skinBlob([0, 0, 0], one.scale, one.quat, [0, 0, 0, 0], [1, 0, 0, 0], new Skeleton([{ name: 'r', parent: -1, head: [0, 0, 0] }]), 'linear', skip, 0, want, 0)
    const mine = cov(at.u, at.v)
    for (let e = 0; e < 6; e++) if (Math.abs(mine[e] - want[e]) > 1e-5) assert.fail(`surfel ${k}: morphed shape ${mine} against ${[...want]}`)
  }
})

test('a morph that draws a disc out along its thin axis gives the surfel that axis in place of its shorter one', () => {
  // a spike's nub: discs lying across it (flat in y), and a morph that draws them out up the spike ten times
  const sk = new Skeleton([{ name: 'r', parent: -1, head: [0, 0, 0] }])
  const n = 4, blobs = new Blobs(n), skin = emptySkin(n)
  for (let i = 0; i < n; i++) {
    blobs.push({ center: [0, i * 0.02, 0], scale: [0.03, 0.004, 0.02], quat: [0, 0, 0, 1], color: [0.5, 0.5, 0.5], opacity: 1 })
    skin.weights[i * 4] = 1
  }
  const grow: Morph = { name: 'spikes', targets: [targetFrom(blobs, (p) => [p[0], p[1] * 10, p[2]])] }
  const scene = cutPixelCreature(() => ({ blobs, skin, skeleton: sk, partOf: new Uint16Array(n), morphs: [grow] }), { live: false })
  for (let k = 0; k < scene.count; k++) {
    const at = skinnedSurfel(scene.data, scene.skin!, k, sk.matrix, { data: scene.morphs!.data, count: scene.count, tw: [1] })
    const [lu, lv] = [Math.hypot(...at.u), Math.hypot(...at.v)]
    // the blob's own three axes after the morph: x 0.03, y 0.04, z 0.02; the surfel keeps y and x
    assert.ok(Math.abs(Math.max(lu, lv) - 0.04) < 1e-4, `the long axis ${Math.max(lu, lv)}`)
    assert.ok(Math.abs(Math.min(lu, lv) - 0.03) < 1e-4, `the other ${Math.min(lu, lv)}`)
    const up = lu > lv ? at.u : at.v
    assert.ok(Math.abs(up[1]) > 0.0399, 'the long axis runs up the spike')
    // and unmorphed it is the disc it was
    const flat = skinnedSurfel(scene.data, scene.skin!, k, sk.matrix, { data: scene.morphs!.data, count: scene.count, tw: [0] })
    assert.ok(Math.abs(Math.hypot(...flat.u) - 0.03) < 1e-6 && Math.abs(Math.hypot(...flat.v) - 0.02) < 1e-6)
  }
})

test('morph targets are weighted as the blob engine weighs them, in-betweens shared', () => {
  const body = knee()
  const t = () => targetFrom(body.blobs, (p) => [p[0], p[1], p[2] + 0.1])
  const morphs: Morph[] = [{ name: 'a', targets: [t()] }, { name: 'b', targets: [t(), t(), t()] }]
  for (const w of [[0, 0], [0.3, 0.5], [1, 0.9], [0.5, 0.1]]) assert.deepEqual([...morphTargetWeights([1, 3], w)], [...targetWeights(morphs, w)])
})

test('a floor stands under a creature on a bone of its own that never moves', () => {
  const body = knee()
  const scene = cutPixelCreature(() => body, { live: false, floor: { half: 4, tile: 0.5 } })
  assert.equal(scene.bones.length, 3)
  assert.equal(scene.bones[2].name, 'floor')
  assert.equal(scene.still?.[2], 1)
  // a square face a tile, sixteen tiles a side
  assert.equal(scene.count, 240 + 256)
  assert.equal(scene.solid, scene.count)
  // the sun's map is kept to the creature, not the floor
  assert.ok(scene.sunReach! < scene.reach * 0.7 && scene.sunReach! > 2)
  // every floor surfel is a square face looking up, riding the floor bone
  for (let k = 0; k < scene.count; k++) {
    const s = scene.skin!
    if (s[k * SKIN_FLOATS] !== 2) continue
    if ((scene.data[k * SURFEL_FLOATS + 12] & 15) !== KIND.face) assert.fail(`floor surfel ${k} is not a face`)
    const d = k * SURFEL_FLOATS, u = [scene.data[d + 4], scene.data[d + 5], scene.data[d + 6]], v = [scene.data[d + 8], scene.data[d + 9], scene.data[d + 10]]
    const up = u[2] * v[0] - u[0] * v[2]
    if (!(up > 0)) assert.fail(`floor surfel ${k} faces down`)
  }
})
