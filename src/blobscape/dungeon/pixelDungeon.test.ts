import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Skeleton } from '../../splat-engine/rig.ts'
import { MAX_LIGHTS as ENGINE_LIGHTS } from '../../splat-engine/engine.ts'
import { Dungeon, MAX_LIGHTS } from './dungeon.ts'
import { HALF } from './game.ts'
import { DungeonClock, FLOOR_SLOT, HERO_BONES, PILLARS_SLOT, SIDES, WALLS_SLOT, copyDungeonPose, cutAway, cutDungeon, dungeonBody, firstBones, looseOf, FloorTiles, WallTiles, paintColors, pillarMap, sideOf, stillBones, wallsAway } from './pixelDungeon.ts'

// one light dungeon for the file: the body and the pose are looked at, and one cut at the lightest detail is shared
const d = new Dungeon({ detail: 0.3, look: 'forest', difficulty: 'normal', light: 'live' })
const cut = cutDungeon(0.3, 'forest')

test('the dungeon’s solid things join into one body past a byte of bones, and the still bones are the floor’s, walls’ and pillars’', () => {
  assert.equal(MAX_LIGHTS, ENGINE_LIGHTS)
  const body = dungeonBody(d), first = firstBones(d)
  assert.ok(body.skeleton.bones.length > 256, `${body.skeleton.bones.length} bones`)
  assert.equal(d.hero.skeleton.bones.length, HERO_BONES)
  assert.deepEqual([first[FLOOR_SLOT], first[WALLS_SLOT], first[PILLARS_SLOT]], [HERO_BONES, HERO_BONES + 1, HERO_BONES + 1 + SIDES.length])
  const still = stillBones()
  for (let b = 0; b < body.skeleton.bones.length; b++) {
    const want = b >= first[FLOOR_SLOT] && b < first[PILLARS_SLOT] + 1
    if (!!still[b] !== want) assert.fail(`bone ${b} (${body.skeleton.bones[b].name}) still ${still[b]}`)
  }
  // the orb glows, and nothing else does
  let glows = 0
  for (const g of Array.from(body.glow!)) if (g) glows++
  assert.ok(glows > 20 && glows < body.blobs.count / 20, `${glows} glowing blobs`)
})

test('the cut keeps every bone, says which blob each surfel came from, and has a field of the hall for the lamps’ shadows', () => {
  const s = cut.scene
  assert.ok(s.bones.length > 256 && s.from && s.from.length === s.count)
  assert.ok(s.field, 'no distance field')
  // the pillars' blobs are found among the surfels, each within the pillars
  const map = pillarMap(s, cut.blobFirst, d.pillars.blobs.count)
  assert.ok(map.surfels.length > d.pillars.blobs.count * 0.9, `${map.surfels.length} pillar surfels of ${d.pillars.blobs.count}`)
  for (const b of map.blobs) if (b < 0 || b >= d.pillars.blobs.count) assert.fail(`the map has blob ${b}`)
  const c = paintColors(map, d.pillars.blobs.color)
  assert.deepEqual([...c.subarray(0, 3)], [...d.pillars.blobs.color.subarray(map.blobs[0] * 3, map.blobs[0] * 3 + 3)])
})

test('the floor and the walls are tiles: flagstones with no near-black on them, and burning stone is repainted and glows', () => {
  const floor = new FloorTiles(cut), walls = new WallTiles(cut, d.game.ground)
  assert.ok(cut.tiles.floor > 10000 && cut.tiles.walls > 5000, JSON.stringify(cut.tiles))
  // every tile is a surfel of the cut, at floor height or on a wall
  for (const sf of floor.surfels) if (sf < 0) assert.fail('a floor tile has no surfel')
  for (let k = 0; k < floor.blobs.count; k++) if (Math.abs(floor.blobs.center[k * 3 + 1]) > 1e-6) assert.fail('a floor tile is off the floor')
  for (let k = 0; k < walls.blobs.count; k++) {
    const x = walls.blobs.center[k * 3], z = walls.blobs.center[k * 3 + 2]
    if (Math.abs(Math.max(Math.abs(x), Math.abs(z)) - 7) > 1e-4) assert.fail(`a wall tile stands at ${x}, ${z}`)
  }
  // the specks were near-black grout: no tile is that dark
  let darkest = 1
  for (let k = 0; k < floor.blobs.count; k++) darkest = Math.min(darkest, Math.max(floor.blobs.color[k * 3], floor.blobs.color[k * 3 + 1], floor.blobs.color[k * 3 + 2]))
  assert.ok(darkest > 0.17, `the darkest flagstone tile is ${darkest}`)
  // nothing burns yet: nothing to send; after a fire the floor is repainted and some of it glows
  const g = d.game.ground
  assert.equal(floor.paint(g, true), true)
  assert.equal(floor.paint(g), false)
  assert.ok(floor.glow.every((v) => v === 0))
  g.light(0, 0, 'fire')
  assert.equal(floor.paint(g), true)
  assert.ok(floor.glow.some((v) => v > 0.2), 'no tile glows where the floor burns')
  walls.paint(g, true)
})

test('a frame’s pose copied onto the cut puts every bone where the dungeon’s own skeletons do', () => {
  const k = new DungeonClock(d, true)
  for (let i = 0; i < 60; i++) k.step(1 / 30, { forward: 1, turn: 0.3, swing: i === 20 })
  const body = dungeonBody(d), first = firstBones(d)
  const sk = new Skeleton(body.skeleton.bones)
  copyDungeonPose(d, sk, first)
  sk.update()
  let worst = 0
  for (const [slot, a] of [[0, d.hero], [FLOOR_SLOT, d.floor], [PILLARS_SLOT, d.pillars], [PILLARS_SLOT + 1, Object.values(d.slimes)[0][0]]] as const) {
    a.skeleton.update()
    const m = a.skeleton.matrix
    for (let i = 0; i < m.length; i++) worst = Math.max(worst, Math.abs(m[i] - sk.matrix[first[slot] * 16 + i]))
  }
  assert.ok(worst < 1e-4, `bones differ by ${worst}`)
  assert.ok(d.game.time > 1.5)
})

test('a view from above and behind takes away the near wall and its torches, and keeps the far ones', () => {
  assert.equal(sideOf(0, HALF - 0.1), 0)
  assert.equal(sideOf(-HALF + 0.1, 1), 3)
  // from the south, high up
  assert.deepEqual(wallsAway([0, 30, -30]), [false, true, false, false])
  assert.deepEqual(wallsAway([0, 2, 0]), [false, false, false, false])
  const first = firstBones(d), sk = new Skeleton(dungeonBody(d).skeleton.bones)
  copyDungeonPose(d, sk, first)
  cutAway(d, sk, first, [0, 30, -30])
  assert.deepEqual(SIDES.map((_, i) => sk.size[first[WALLS_SLOT] + i]), [1, 0, 1, 1])
  // the two torches on the south wall are out
  assert.equal([...d.torches.skeleton.size.subarray(1, 9)].filter((s) => s === 0).length, 2)
})

test('what is drawn loose: the torches’ flames, every bolt, the floor’s fire and ice, flames on bodies and steam', () => {
  const loose = looseOf(d)
  assert.equal(loose.length, 1 + d.bolts.fire.length + d.bolts.frost.length + 4)
  // the flames alone of the torches, all glowing, and riding the torches' own bones
  assert.ok(loose[0].blobs.count < d.torches.blobs.count && loose[0].blobs.count > 0)
  assert.ok(Array.from(loose[0].glow!).every((g) => g === 255))
  assert.equal(loose[0].skeleton, d.torches.skeleton)
})
