import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compileScene, type SceneDoc } from '../sceneDoc.ts'
import { buildVoxels } from '../voxel.ts'
import type { Built } from '../body.ts'
import { buildBlocks, rowFill, type SolidCells } from '../blocks.ts'
import { BLOCK_START, blockLook, gridOf } from './blockLooks.ts'

// Blocks at size 1 opened a gap round every block when a scene was cut on a grid coarser than its detail level (a
// room of big walls on `grid: 1.3`), because the block's side came from the page's detail and not from the cut (Matt,
// 2026-11-29, and seen before). Two guards, each held here on a flat wall: the cell is the cut's own grid (`gridOf`),
// and blocks finer than a cut's rows fill each blob's square (`rowFill`), whatever page or creature sizes the cut.

const DETAIL = 0.04
const WALL: SceneDoc = {
  name: 'Wall', loop: 12, palette: ['#806040', '#c0a080'], camera: { target: [0, 0.3, 0], distance: 3, azimuth: 0, elevation: 10 },
  parts: [{ shape: { kind: 'box', at: [0, 0.4, 0], half: [0.5, 0.4, 0.06] }, paint: '#c0a080' }],
}
const compiled = compileScene(WALL, { puffs: false })
/** The wall cut on a grid `k` times the page's detail, as `SceneDoc.grid` does. */
const cuts = new Map<number, Built>()
const cutOn = (k: number) => cuts.get(k) ?? cuts.set(k, buildVoxels(compiled.spec(DETAIL * k))).get(k)!

/** The cells over the wall's face, inset from its edges, with no block in any row through the wall. */
function holes(solid: SolidCells, cell: number): string | undefined {
  let empty = 0, all = 0
  for (let ix = Math.ceil(-0.44 / cell); ix <= Math.floor(0.44 / cell); ix++) {
    for (let iy = Math.ceil(0.06 / cell); iy <= Math.floor(0.74 / cell); iy++) {
      all++
      let hit = false
      for (let iz = -6; iz <= 6 && !hit; iz++) hit = solid(ix, iy, iz)
      if (!hit) empty++
    }
  }
  return empty ? `${empty} of ${all} cells over the wall's face have no block` : undefined
}

test('blocks take the grid the cut stands on, and a wall at size 1 has no gaps on any grid', () => {
  for (const k of [0.72, 1, 1.3, 1.5]) {
    const built = cutOn(k)
    // the page says its detail level; the cut knows better
    const cell = gridOf(DETAIL, built.blobs.center, built.blobs.count, built.grid)
    assert.ok(Math.abs(cell - DETAIL * k) < 1e-9, `grid ${k}: cell ${cell}`)
    const why = holes(buildBlocks([built], blockLook({ ...BLOCK_START, size: 1 }, cell)).solids[0], cell)
    if (why) assert.fail(`grid ${k}: ${why}`)
  }
})

test('blocks finer than the rows a cut stands on fill each blob\'s square, and showed gaps without', () => {
  const built = cutOn(1.3), cell = DETAIL
  const look = blockLook({ ...BLOCK_START, size: 1 }, cell)
  // the old way: the page's detail for the cell, nothing said of the cut's rows
  assert.ok(holes(buildBlocks([{ ...built, grid: undefined }], look).solids[0], cell), 'the check finds the gaps it guards against')
  const why = holes(buildBlocks([built], look).solids[0], cell)
  if (why) assert.fail(why)
})

test('a cut on its own grid or a finer one fills no more cells than its own', () => {
  assert.equal(rowFill(undefined, 0.04), undefined)
  assert.equal(rowFill(0.04, 0.04), undefined)
  assert.equal(rowFill(0.03, 0.04), undefined)
  const steps = rowFill(0.06, 0.04)!
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i] - steps[i - 1] <= 0.02 + 1e-12)
  assert.ok(steps[0] > -0.03 && steps.at(-1)! < 0.03)
  // and the same cubes as ever for a scene whose blocks are its own grid
  const built = cutOn(1), look = blockLook({ ...BLOCK_START, size: 1 }, DETAIL)
  assert.equal(buildBlocks([built], look).blocks, buildBlocks([{ ...built, grid: undefined }], look).blocks)
})
