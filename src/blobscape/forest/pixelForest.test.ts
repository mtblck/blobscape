import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Skeleton } from '../../splat-engine/rig.ts'
import { Forest } from './forest.ts'
import { copyPose, cutForest, followed, forestBody, steerForest } from './pixelForest.ts'

// a skin record's floats (pixel/creature.ts `SKIN_FLOATS`; pages reach the renderer through its public entry alone)
const SKIN_FLOATS = 16

// one small forest for the whole file: a light detail, since only the bones and the skin are looked at
const opts = { detail: 0.05, season: 'summer' as const, look: 'forest', seed: 3 }
const forest = new Forest(opts)

test('the forest joins into one body with every actor’s bones, numbered past a byte', () => {
  const body = forestBody(forest)
  const bones = forest.actors.reduce((s, a) => s + a.skeleton.bones.length, 0)
  assert.equal(body.skeleton.bones.length, bones)
  assert.ok(bones > 256, `the forest has ${bones} bones`)
  assert.equal(body.blobs.count, forest.blobCount)
  let most = 0
  for (const j of body.joints!) { most = Math.max(most, j); if (j >= bones) assert.fail(`joint ${j} of ${bones} bones`) }
  assert.ok(most > 255)
})

test('a frame’s pose copied onto the body puts every bone where the forest’s own skeletons do', () => {
  const f = new Forest(opts)
  for (let k = 0; k < 40; k++) f.update(1 / 20, { forward: 1, turn: k < 20 ? 0.4 : 0 })
  const body = forestBody(f)
  const sk = new Skeleton([...body.skeleton.bones, { name: 'floor', parent: -1, head: [0, 0, 0] }])
  copyPose(f, sk, body.first)
  sk.update()
  let worst = 0
  f.actors.forEach((a, k) => {
    const m = a.skeleton.matrix
    for (let i = 0; i < m.length; i++) worst = Math.max(worst, Math.abs(m[i] - sk.matrix[body.first[k] * 16 + i]))
  })
  assert.ok(worst < 1e-4, `bones differ by ${worst}`)
})

test('the cut keeps every bone and names them in full in its skin', () => {
  const scene = cutForest(opts)
  assert.equal(scene.bones.length, forest.actors.reduce((s, a) => s + a.skeleton.bones.length, 0) + 1)
  let most = 0
  for (let i = 0; i < scene.count; i++) for (let q = 0; q < 4; q++) most = Math.max(most, scene.skin![i * SKIN_FLOATS + q])
  assert.ok(most > 255 && most < scene.bones.length, `the skin's largest bone is ${most}`)
  assert.equal(scene.standIns, undefined)
})

test('a push up the picture walks the elf into it, a push to the side turns it that way first', () => {
  const w = { x: 0, z: 0, heading: 0, speed: 0 }
  // a view from behind (azimuth 180) looks along +z
  const up = steerForest(w, { x: 0, y: 1 }, 180)
  assert.ok(Math.abs(up.forward - 1) < 1e-9 && Math.abs(up.turn) < 1e-9, JSON.stringify(up))
  const right = steerForest(w, { x: 1, y: 0 }, 180)
  assert.ok(right.turn > 0.9 && right.forward < 1e-6, JSON.stringify(right))
  // seen from the side (azimuth 90, looking along −x), up the picture is −x: a half turn to the left of +z
  const side = steerForest(w, { x: 0, y: 1 }, 90)
  assert.ok(side.turn > 0.9, JSON.stringify(side))
  assert.deepEqual(steerForest(w, { x: 0, y: 0 }, 180), { forward: 0, turn: 0 })
})

test('the view eases toward the elf and never passes it', () => {
  let at: [number, number, number] = [0, 0, 0]
  for (let k = 0; k < 120; k++) at = followed(at, [0, 0, 10], 1 / 30)
  assert.ok(at[2] > 9.9 && at[2] <= 10, String(at[2]))
})
