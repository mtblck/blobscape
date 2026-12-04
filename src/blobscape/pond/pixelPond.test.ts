import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Skeleton, type Bone } from '../../splat-engine/rig.ts'
import { Pond } from './pond.ts'
import { SCALE } from './scene.ts'
import { copyPondPose, pondWater } from './pixelPond.ts'

// one pond for the file, with no ruin of blobs and a small elf: only the bones and the water are looked at
const pond = new Pond({ spacing: 0.03, look: 'forest', elfBlobs: 1500, ruin: false })

/** The joined scene's bones as `joinPixelScenes` lays them: the ruin's, stood `SCALE` times larger, then the elf's. */
function joinedBones(p: Pond): { bones: Bone[]; elfBone: number } {
  const ruin = p.scene.skeleton.bones.map((b) => ({ ...b, head: b.head.map((v) => v * SCALE) as Bone['head'], tail: undefined }))
  const base = ruin.length
  const elf = p.elf.skeleton.bones.map((b) => ({ ...b, name: `1/${b.name}`, parent: b.parent < 0 ? -1 : b.parent + base, tail: undefined }))
  return { bones: [...ruin, ...elf], elfBone: base }
}

test('the pond’s pose copied onto the joined scene puts the ruin’s and the elf’s bones where the pond’s own skeletons do', () => {
  for (let k = 0; k < 30; k++) pond.update(1 / 30, { forward: 1, turn: 0.3 })
  const { bones, elfBone } = joinedBones(pond)
  const sk = new Skeleton(bones)
  copyPondPose(pond, sk, elfBone)
  sk.update()
  const ruin = pond.scene.skeleton, elf = pond.elf.skeleton
  ruin.update()
  elf.update()
  // the ruin stands SCALE times larger about the origin, as its root scale stood it
  assert.deepEqual(ruin.bones[0].head, [0, 0, 0])
  for (let b = 0; b < ruin.bones.length; b++) for (let c = 0; c < 3; c++) {
    if (Math.abs(sk.posedHead[b * 3 + c] - ruin.posedHead[b * 3 + c]) > 1e-4) assert.fail(`ruin bone ${ruin.bones[b].name} is off`)
  }
  for (let b = 0; b < elf.bones.length; b++) for (let c = 0; c < 3; c++) {
    if (Math.abs(sk.posedHead[(elfBone + b) * 3 + c] - elf.posedHead[b * 3 + c]) > 1e-4) assert.fail(`elf bone ${elf.bones[b].name} is off`)
  }
})

test('the water handed to the stage is the pond’s own grid, wet where it is wet, with its bed under its level', () => {
  const w = pondWater(pond, 2.5), s = pond.water.spec
  assert.deepEqual([w.x0, w.z0, w.nx, w.nz, w.cell, w.level], [s.x0, s.z0, s.nx, s.nz, s.cell, s.level])
  assert.equal(w.wet, pond.water.wet)
  assert.ok(w.floor < w.level && w.floor > w.level - 1, `floor ${w.floor}`)
  assert.ok(pond.water.wetCount > 1000)
})

test('the elf the page wades has the bones the cut elf has, whatever its blob count', async () => {
  const { WalkingElf } = await import('../walkingElf.ts')
  const a = new WalkingElf(800, 'dusk', { x: 0, z: 0, heading: 0, speed: 0 }).elf.skeleton.bones.map((b) => b.name)
  assert.deepEqual(a, pond.elf.skeleton.bones.map((b) => b.name))
})
