import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Blobs } from '../../splat-core/blobs.ts'
import { Skeleton, emptySkin, setWeights } from '../rig.ts'
import { targetFrom, type Morph } from '../morph.ts'
import { placer } from '../place.ts'
import { placePixelScene } from './place.ts'
import { joinPixelScenes } from './join.ts'
import { cutPixelCreature, morphTargetWeights, skinnedSurfel } from './creature.ts'
import { SKIN_FLOATS, SURFEL_FLOATS, packBones } from './surfels.ts'
import type { PixelScene } from './cut.ts'

/** A creature: a strip of flat blobs on two bones, a knee, with a morph that draws it out (its thin axis too). */
function knee() {
  const sk = new Skeleton([{ name: 'thigh', parent: -1, head: [0, 0, 0] }, { name: 'shin', parent: 0, head: [0, 1, 0] }])
  const n = 240, blobs = new Blobs(n), skin = emptySkin(n)
  for (let i = 0; i < n; i++) {
    const y = (Math.floor(i / 6) / 39) * 2, x = ((i % 6) - 2.5) * 0.05
    blobs.push({ center: [x, y, 0], scale: [0.04, 0.03, 0.004], quat: [0, 0, Math.sin(0.2), Math.cos(0.2)], color: [0.6, 0.4, 0.3], opacity: 1 })
    const t = Math.max(0, Math.min(1, (y - 0.7) / 0.6))
    setWeights(skin, i, [[0, 1 - t], [1, t]])
  }
  const grow: Morph = { name: 'grow', targets: [targetFrom(blobs, (p) => [p[0] * 1.3, p[1], p[2] * 12])] }
  return { blobs, skin, skeleton: sk, partOf: new Uint16Array(n), morphs: [grow] }
}

/** A land with no skin: `n` surfels on three bones by turns, half on each of two. */
function land(n: number): PixelScene {
  const data = new Float32Array(n * SURFEL_FLOATS)
  for (let k = 0; k < n; k++) {
    data[k * SURFEL_FLOATS] = k
    data[k * SURFEL_FLOATS + 4] = 0.1
    data[k * SURFEL_FLOATS + 10] = 0.1
    data[k * SURFEL_FLOATS + 3] = packBones(k % 3, (k + 1) % 3, 0.25)
  }
  return { count: n, solid: n, data, reach: n, seconds: 0, windows: [], bones: [0, 1, 2].map((i) => ({ name: `b${i}`, parent: -1, head: [0, 0, 0] as [number, number, number] })) }
}

/** A placement as a matrix (sixteen numbers, columns first), and its inverse. */
function matrixOf(t: ReturnType<typeof placer>): number[] {
  const o = t.point([0, 0, 0]), cols = [0, 1, 2].map((k) => { const e = [0, 0, 0]; e[k] = 1; const p = t.point(e); return [p[0] - o[0], p[1] - o[1], p[2] - o[2]] })
  return [...cols[0], 0, ...cols[1], 0, ...cols[2], 0, ...o, 1]
}
function inverse(m: number[]): number[] {
  const s2 = m[0] * m[0] + m[1] * m[1] + m[2] * m[2]
  const R = (r: number, c: number) => m[c * 4 + r] / s2
  const t = [0, 1, 2].map((r) => -(R(0, r) * m[12] + R(1, r) * m[13] + R(2, r) * m[14]))
  return [R(0, 0), R(0, 1), R(0, 2), 0, R(1, 0), R(1, 1), R(1, 2), 0, R(2, 0), R(2, 1), R(2, 2), 0, ...t, 1]
}
const mul = (a: ArrayLike<number>, b: ArrayLike<number>) => Array.from({ length: 16 }, (_, e) => { const c = Math.floor(e / 4), r = e % 4; let v = 0; for (let k = 0; k < 4; k++) v += a[k * 4 + r] * b[c * 4 + k]; return v })
const ONE = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

test('a creature set down and joined to a land bends, stretches and morphs where it stands as it did where it was cut', () => {
  const body = knee()
  const cut = cutPixelCreature(() => body, { live: false })
  const t = placer([0, 0, 0], { at: [3, 0.5, -2], turn: 70, size: 1.6 })
  const ground = land(20)
  const { scene, pieces } = joinPixelScenes([ground, placePixelScene(cut, t)])
  assert.ok(scene.skin && scene.morphs, 'the joined scene keeps the skin and the morphs')
  assert.deepEqual(scene.morphs!.targets, [1])
  assert.deepEqual(scene.morphs!.names, ['1/grow'])
  // the knee bent where it was cut; in the joined scene, the same bend with the placement round each skin matrix
  body.skeleton.setRotation(1, [Math.sin(0.5), 0, 0, Math.cos(0.5)])
  body.skeleton.update()
  const T = matrixOf(t), Ti = inverse(T)
  const joint = new Float32Array(scene.bones.length * 16)
  for (let b = 0; b < scene.bones.length; b++) {
    const own = b - pieces[1].bone
    joint.set(own >= 0 ? mul(mul(T, body.skeleton.matrix.subarray(own * 16, own * 16 + 16)), Ti) : ONE, b * 16)
  }
  const tw = morphTargetWeights(scene.morphs!.targets, [0.8])
  let stretched = 0
  for (let k = 0; k < cut.count; k++) {
    const own = skinnedSurfel(cut.data, cut.skin!, k, body.skeleton.matrix, { data: cut.morphs!.data, count: cut.count, tw })
    // the creature's surfels come after the land's in the joined table
    const there = skinnedSurfel(scene.data, scene.skin!, ground.solid + k, joint, { data: scene.morphs!.data, count: scene.count, tw })
    const want = t.point(own.center)
    for (let r = 0; r < 3; r++) if (Math.abs(there.center[r] - want[r]) > 1e-4) assert.fail(`surfel ${k}: middle ${there.center} against ${want}`)
    for (const [a, b] of [[there.u, own.u], [there.v, own.v]]) {
      const w = t.dir(b).map((x) => x * t.size)
      // an axis either way round is the same disc (a morphed disc's axes are fitted, and their sign is chance)
      const off = (s: number) => Math.max(...[0, 1, 2].map((r) => Math.abs(a[r] - s * w[r])))
      if (Math.min(off(1), off(-1)) > 1e-4) assert.fail(`surfel ${k}: axis ${a} against ${w}`)
    }
    if (cut.skin!.subarray(k * SKIN_FLOATS + 7, (k + 1) * SKIN_FLOATS).some((g) => g !== 0)) stretched++
  }
  assert.ok(stretched > 10, `${stretched} surfels stretch`)
  // the land's surfels ride their own two bones by their shares
  const posed = new Float32Array(scene.bones.length * 16)
  for (let b = 0; b < scene.bones.length; b++) posed.set(b < 3 ? [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, b, 0, 0, 1] : ONE, b * 16)
  for (let k = 0; k < ground.count; k++) {
    const at = skinnedSurfel(scene.data, scene.skin!, k, posed), want = k + 0.25 * (k % 3) + 0.75 * ((k + 1) % 3)
    // (a share rides in a byte)
    if (Math.abs(at.center[0] - want) > 0.004) assert.fail(`land surfel ${k} at ${at.center[0]}, not ${want}`)
  }
})
