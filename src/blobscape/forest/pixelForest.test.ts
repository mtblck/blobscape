import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Skeleton } from '../../splat-engine/rig.ts'
import { Forest } from './forest.ts'
import { basisOf } from '../../splat-engine/pixel/index.ts'
import { CHASE, chaseView, chased, copyPose, cutForest, followed, forestBody, steerChase, steerForest } from './pixelForest.ts'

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
  assert.equal(at[2], 10)
  // partway there it has not passed it, and it arrives: a plain ease never does, and its tail came as late jumps
  let part: [number, number, number] = [0, 0, 0]
  for (let k = 0; k < 20; k++) { part = followed(part, [0, 0, 10], 1 / 30); assert.ok(part[2] <= 10) }
  assert.ok(part[2] > 5 && part[2] < 10, String(part[2]))
  let near: [number, number, number] = [0, 0, 9.9]
  for (let k = 0; k < 4; k++) near = followed(near, [0, 0, 10], 1 / 30)
  assert.equal(near[2], 10)
})

test('the chase view stands behind the elf, looks ahead of it and swings round after a turn', () => {
  const w = { x: 2, z: 5, heading: 0.4 } as Parameters<typeof chased>[1]
  const c = chased(undefined, w, 0), v = chaseView(c)
  // the stage's eye for that view is the chase's eye
  const b = basisOf(v.azimuth, v.elevation), eye = v.target.map((t, i) => t - b.fwd[i] * v.distance)
  for (const k of [0, 1, 2]) assert.ok(Math.abs(eye[k] - c.eye[k]) < 1e-9)
  // behind: the elf is between the eye and the point looked at, along its heading
  const way = [Math.sin(w.heading), Math.cos(w.heading)]
  assert.ok((w.x - c.eye[0]) * way[0] + (w.z - c.eye[2]) * way[1] > CHASE.back - 1e-9)
  assert.ok((c.look[0] - w.x) * way[0] + (c.look[2] - w.z) * way[1] > 0)
  assert.ok(v.elevation > 0 && v.elevation < 30)
  // a turn: the view swings round after it, not at once, and gets there
  const turned = { ...w, heading: w.heading + 1.2 }
  const soon = chased(c, turned, 0.1), later = Array.from({ length: 120 }).reduce<typeof c>((a) => chased(a, turned, 1 / 30), c)
  assert.ok(soon.heading > w.heading && soon.heading < turned.heading)
  assert.ok(Math.abs(later.heading - turned.heading) < 1e-3)
  // and the keys in it are the walk's own: up walks on, right turns right
  assert.deepEqual(steerChase({ x: 1, y: 1 }), { forward: 1, turn: 1 })
})
