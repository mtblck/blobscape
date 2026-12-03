import assert from 'node:assert/strict'
import { test } from 'node:test'
import { compileProject } from '../../splat-engine/project.ts'
import { placer } from '../../splat-engine/place.ts'
import { joinPixelScenes, placePixelScene } from '../../splat-engine/pixel/index.ts'
import { KOI_PROJECT } from '../diorama/scenes/koi.ts'
import { libraryProp } from './library.ts'
import { cutPiece, described } from './pixelCut.ts'
import { modelFrom, modelJob, type SplatModel } from './models.ts'
import { landFromScan, scanProject } from './scanLand.ts'
import { sampleScan } from '../scan/sample.ts'
import { stillActor } from '../scan/studio.ts'

// coarse: the test is that the pieces come out, are set down and join, not how they look
const SPACING = 0.06

test('a project is cut a piece at a time, set down and joined for the pixel renderer', () => {
  const project = { ...KOI_PROJECT, props: KOI_PROJECT.props.slice(0, 3) }
  const cp = compileProject(project, libraryProp)
  const land = cutPiece({ kind: 'land', project, spacing: SPACING })
  assert.ok(land.placed && land.scene.count > 500)
  assert.ok(land.scene.paints && land.scene.paints.materials > 0, 'the land is painted a pixel at a time')
  const pieces = [land.scene]
  project.props.forEach((_, i) => {
    const job = { kind: 'prop' as const, project, i, spacing: SPACING }
    assert.ok(described(job))
    const p = cutPiece(job)
    assert.ok(!p.placed && p.scene.count > 0, `prop ${i} has surfels`)
    const set = placePixelScene(p.scene, placer(cp.props[i].prop.foot, cp.props[i].placed))
    // it stands where the project puts it: its surfels gather about its place, not about where it was written
    let x = 0, z = 0
    for (let k = 0; k < set.count; k++) { x += set.data[k * 16]; z += set.data[k * 16 + 2] }
    const at = cp.props[i].placed.at
    assert.ok(Math.hypot(x / set.count - at[0], z / set.count - at[2]) < 0.6, `prop ${i} stands near its place`)
    pieces.push(set)
  })
  const { scene, pieces: where } = joinPixelScenes(pieces)
  assert.equal(scene.count, pieces.reduce((n, p) => n + p.count, 0))
  assert.equal(where.length, 4)
  assert.equal(scene.bones.length, pieces.reduce((n, p) => n + p.bones.length, 0))
  assert.ok(scene.water, 'the land brings its water')
})

test('a splat scan for a land is cut for the pixel renderer in its own colors, the scanned light taken out (#381)', () => {
  const land = landFromScan(sampleScan(7, 0.3).blobs)
  const m: SplatModel = { ...modelFrom({ name: 'mug', ...stillActor(land), clips: [] }, 'mug.ply', new Uint8Array([1, 2, 3])), scan: true }
  const project = scanProject(m.id, 'Mug')
  const job = { kind: 'land' as const, project, spacing: SPACING, model: modelJob(m) }
  assert.ok(!described(job), 'a scan is not a description')
  const piece = cutPiece(job)
  assert.ok(piece.placed, 'a land is never set down')
  assert.ok(piece.scene.count > land.count * 0.3, `${piece.scene.count} surfels of ${land.count} blobs`)
  // one the page no longer has is a speck, never a failure
  assert.ok(cutPiece({ kind: 'land', project, spacing: SPACING }).scene.count <= 1)
})
