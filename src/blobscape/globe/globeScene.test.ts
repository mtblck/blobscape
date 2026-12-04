import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compileScene } from '../../splat-engine/sceneDoc.ts'
import { buildVoxels } from '../../splat-engine/voxel.ts'
import { DROP, GLOBE_SCENES, fitDome, globeScene } from './globeScene.ts'

test('a dome holds every point it was fitted to, its middle half its radius over its floor', () => {
  const points = [0, 0, 0, 0.8, 0, 0, 0, 1.4, 0, -0.5, 0.3, 0.4]
  const g = fitDome(points, -0.1, 0, 0)
  for (let i = 0; i < points.length; i += 3) assert.ok(Math.hypot(points[i] - g.center[0], points[i + 1] - g.center[1], points[i + 2] - g.center[2]) <= g.radius)
  assert.ok(Math.abs(g.center[1] - (g.floor + DROP * g.radius)) < 1e-9)
  assert.ok(Math.abs(g.rim - g.radius * Math.sqrt(1 - DROP * DROP)) < 1e-9)
})

test('every scene stands inside its glass on a land that fills the dome\'s floor', () => {
  for (const { id } of GLOBE_SCENES) {
    const { doc, vessel, globe } = globeScene(id)
    // both descriptions are sound
    compileScene(vessel)
    const built = buildVoxels(compileScene(doc).spec(globe.radius / 24))
    const [cx, cy, cz] = globe.center
    let out = 0, edge = 0
    for (let i = 0; i < built.blobs.count; i++) {
      const x = built.blobs.center[i * 3], y = built.blobs.center[i * 3 + 1], z = built.blobs.center[i * 3 + 2]
      if (Math.hypot(x - cx, y - cy, z - cz) > globe.radius * 1.01) out++
      // the land reaches the glass all round: blobs near the rim's circle at the floor
      if (Math.abs(Math.hypot(x - cx, z - cz) - globe.rim) < globe.radius * 0.06 && y < 0.05) edge++
    }
    if (out) assert.fail(`${id}: ${out} blobs stand outside the glass`)
    if (edge < 40) assert.fail(`${id}: the land does not reach the glass (${edge} blobs by the rim)`)
  }
})
