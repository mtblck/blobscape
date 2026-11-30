import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BEAMS_GO, POOL_MOST, SceneBeams, beamBlobs, beamsUnder, sunThrough } from './sunbeams.ts'
import { Skeleton } from './rig.ts'
import { checkScene, compileScene, litFor, type SceneDoc } from './sceneDoc.ts'

const WINDOW = { at: [0.5, 1.2, -1.6] as [number, number, number], half: [0.5, 0.45] as [number, number], facing: 'z' as const }

test('beams start on the window and run away from the sun down to the floor', () => {
  const sun: [number, number, number] = [0.3, 0.8, -1]
  const beams = sunThrough(WINDOW, sun, { color: '#ffe0a0', across: 3 })
  assert.equal(beams.length, 3)
  for (const b of beams) {
    assert.ok(Math.abs(b.from[2] - WINDOW.at[2]) < 1e-9 && Math.abs(b.from[0] - WINDOW.at[0]) <= WINDOW.half[0])
    assert.ok(Math.abs(b.to[1]) < 1e-3, 'lands on the floor')
    // away from the sun: into the room, the other side of the wall from it
    assert.ok(b.to[2] > b.from[2] && b.to[0] < b.from[0])
    const way = b.to.map((v, k) => v - b.from[k]), n = Math.hypot(...way), s = Math.hypot(...sun)
    assert.ok(way.every((v, k) => Math.abs(v / n + sun[k] / s) < 1e-3), 'along the sun')
    assert.equal(b.lit, 'day')
  }
  assert.deepEqual(sunThrough(WINDOW, [0, -0.2, -1], { color: '#ffe0a0' }), [], 'no beams with the sun down')
})

const ROOM: SceneDoc = {
  name: 'Beam test', loop: 8, palette: ['#202020', '#c0a080', '#ffe0a0'],
  camera: { target: [0, 0.8, 0], distance: 1.2, azimuth: 0, elevation: 8 },
  outdoors: { at: [0.5, -2.4], half: 0.8, top: 2.6 },
  parts: [{ shape: { kind: 'box', at: [0, -0.05, 0], half: [1.6, 0.05, 1.6] }, paint: '#c0a080' }],
  air: { shafts: sunThrough(WINDOW, [0.3, 0.8, -1], { color: '#ffe0a0', seen: 0.6 }) },
}

test('a room with seen beams checks, draws them beside itself, and its beams go by night and under cloud', () => {
  assert.deepEqual(checkScene(ROOM), [])
  const c = compileScene(ROOM)
  assert.equal(c.beams.length, 2)
  // by night the beams are not there, nor what they light
  assert.equal(litFor(ROOM, true).air?.shafts?.length, 0)
  assert.equal(compileScene(litFor(ROOM, true)).beams.length, 0)
  // cloud thins them and a cloudy sky puts them out
  const rays = new SceneBeams(c.beams)
  assert.equal(rays.actor.skeleton.count, 2)
  assert.ok(rays.actor.soft)
  rays.show(BEAMS_GO[0])
  assert.ok([...rays.actor.skeleton.size].every((v) => v === 1))
  rays.show(BEAMS_GO[1])
  assert.ok([...rays.actor.skeleton.size].every((v) => v === 0))
  assert.ok(beamsUnder(0.3) > 0 && beamsUnder(0.3) < 1)
})

test('a beam in the air is faint blobs along it, turned to lie along it, fading toward the floor, then a pool on the floor', () => {
  const [b] = ROOM.air!.shafts!
  const blobs = beamBlobs(b)
  const way = b.to.map((v, k) => v - b.from[k]), n = Math.hypot(...way)
  const air = blobs.filter((x) => x.center[1] > 0.02), pool = blobs.filter((x) => x.center[1] <= 0.02)
  assert.ok(air.length >= 3 && pool.length >= 5)
  for (const x of air) {
    // +z turned by the blob's quat lies along the beam
    const [qx, qy, qz, qw] = x.quat
    const z = [2 * (qx * qz + qw * qy), 2 * (qy * qz - qw * qx), 1 - 2 * (qx * qx + qy * qy)]
    assert.ok(Math.abs(z[0] * way[0] + z[1] * way[1] + z[2] * way[2]) / n > 0.999)
    assert.ok(x.opacity > 0 && x.opacity < 0.13)
  }
  assert.ok(air[0].opacity > air[air.length - 1].opacity)
  // the pool lies flat round where the beam lands
  for (const x of pool) {
    assert.ok(x.scale[1] < 0.01)
    assert.ok(Math.hypot(x.center[0] - b.to[0], x.center[2] - b.to[2]) < b.r * 3)
  }
})

test('cutaway walls go when the view is on their side of the room, and only then', () => {
  const walls: SceneDoc = {
    ...ROOM,
    camera: { target: [0, 0.8, 0], distance: 6, azimuth: 30, elevation: 30 },
    bones: [{ name: 'back', at: [0, 0, -1.6], cutaway: true }, { name: 'left', at: [-1.6, 0, 0], cutaway: true }, { name: 'right', at: [1.6, 0, 0], cutaway: true }, { name: 'front', at: [0, 0, 1.6], cutaway: true }, { name: 'post', at: [1, 0, 1] }],
    parts: [...ROOM.parts, ...['back', 'left', 'right', 'front', 'post'].map((bone) => ({ shape: { kind: 'box' as const, at: [0, 1, 0] as [number, number, number], half: [0.1, 0.1, 0.1] as [number, number, number] }, paint: '#202020', bone }))],
  }
  assert.deepEqual(checkScene(walls), [])
  assert.ok(checkScene({ ...walls, bones: [{ name: 'back', at: [0, 0, 0], cutaway: 'yes' as unknown as boolean }] }).some((e) => e.endsWith('.cutaway: must be true or false')))
  const c = compileScene(walls)
  const gone = (eye: [number, number, number]) => {
    const sk = new Skeleton(c.bones)
    c.cutAway(sk, eye, [0, 0.8, 0])
    return ['back', 'left', 'right', 'front', 'post'].filter((n) => sk.size[c.bones.findIndex((b) => b.name === n)] === 0)
  }
  // from the front and to the right the front and right walls go; from behind and to the left, the back and left
  assert.deepEqual(gone([3, 3, 5]), ['right', 'front'])
  assert.deepEqual(gone([-3, 3, -5]), ['back', 'left'])
  // straight in front, only the front wall; a bone not marked never goes
  assert.deepEqual(gone([0, 3, 6]), ['front'])
})

test('a window\'s beams are worked out for the sun of the moment, carry drifting motes that stay in the light, and go by night', () => {
  const room: SceneDoc = { ...ROOM, air: { windows: [{ ...WINDOW, color: '#ffe0a0', seen: 0.6, motes: 10 }] } }
  assert.deepEqual(checkScene(room), [])
  assert.ok(checkScene({ ...room, air: { windows: [{ ...WINDOW, facing: 'y' as 'x', color: '#ffe0a0' }] } }).some((e) => e.includes('facing')))
  const c = compileScene(room)
  assert.equal(c.beams.length, 0, 'nothing written down or baked')
  assert.equal(c.windows.length, 1)
  assert.equal(compileScene(litFor(room, true)).windows.length, 0, 'none by night')
  // two suns, two sets of beams: a low sun throws them further into the room
  const low = new SceneBeams(c.beams, { windows: c.windows, sun: [0.4, 0.5, -1], loop: 8 })
  const high = new SceneBeams(c.beams, { windows: c.windows, sun: [0.1, 2, -0.4], loop: 8 })
  const reach = (r: SceneBeams) => Math.max(...[...r.actor.blobs.center].filter((_, i) => i % 3 === 2))
  assert.ok(reach(low) > reach(high) + 0.3)
  assert.equal(new SceneBeams(c.beams, { windows: c.windows, loop: 8 }).actor.blobs.count, 0, 'no sun, no beams')
  // one bone for the window (two beams across the air, one pool on the floor) and ten motes a beam; motes move with the
  // time and stay inside their beam, and the loop joins
  const sk = low.actor.skeleton
  assert.equal(sk.count, 1 + 20)
  // the pool is one patch under the window's middle, every blob of it too faint for the map of parts
  const flat = [...Array(low.actor.blobs.count).keys()].filter((i) => low.actor.blobs.scale[i * 3 + 1] < 0.005)
  assert.ok(flat.length > 20)
  assert.ok(flat.every((i) => low.actor.blobs.opacity[i] <= POOL_MOST))
  const xs = flat.map((i) => low.actor.blobs.center[i * 3])
  const gaps = xs.sort((p, q) => p - q).slice(1).map((x, i) => x - xs[i])
  assert.ok(Math.max(...gaps) < 0.1, 'no gap between the beams on the floor')
  const beams = sunThrough(WINDOW, [0.4, 0.5, -1], { color: '#ffe0a0', across: 2 })
  const at = (t: number) => { low.show(0, t); return Array.from({ length: 20 }, (_, j) => [0, 1, 2].map((k) => sk.posedHead[(1 + j) * 3 + k])) }
  const a = at(0), b = at(2), c8 = at(8)
  assert.ok(a.some((p, j) => Math.hypot(...p.map((v, k) => v - b[j][k])) > 0.005), 'they drift')
  a.forEach((p, j) => assert.ok(Math.hypot(...p.map((v, k) => v - c8[j][k])) < 1e-4, 'the loop joins'))
  for (const t of [0, 1.3, 2.9, 5.1]) at(t).forEach((p, j) => {
    const m = beams[Math.floor(j / 10)], way = m.to.map((v, k) => v - m.from[k]), n = Math.hypot(...way)
    const d = p.map((v, k) => v - m.from[k]), along = (d[0] * way[0] + d[1] * way[1] + d[2] * way[2]) / n
    const off = Math.sqrt(Math.max(0, d.reduce((s, v) => s + v * v, 0) - along * along))
    assert.ok(along > 0 && along < n && off <= m.r + 1e-6, 'inside its beam')
  })
  // cloud puts the motes out with the beams
  low.show(BEAMS_GO[1], 1)
  assert.ok([...sk.size].every((v) => v === 0))
})
