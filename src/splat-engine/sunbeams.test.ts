import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BEAMS_GO, SceneBeams, beamBlobs, beamsUnder, sunThrough } from './sunbeams.ts'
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
  camera: { target: [0, 0.8, 0], distance: 1.2, azimuth: 0, elevation: 8, inside: { from: [-1.6, 0, -1.6], to: [1.6, 2.2, 1.6] } },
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

test('a room view that does not hold its target, or a box turned inside out, is refused', () => {
  assert.ok(checkScene({ ...ROOM, camera: { ...ROOM.camera, target: [0, 3, 0] } }).some((e) => e.startsWith('camera.target')))
  assert.ok(checkScene({ ...ROOM, camera: { ...ROOM.camera, inside: { from: [1, 0, 0], to: [0, 2, 2] } } }).some((e) => e.startsWith('camera.inside')))
})
