// Which browser checks a run picks (scripts/verify/tiers.mjs): the smoke, full and legacy tiers.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pickChecks, unknownNames, legacyHit, backendsFor } from './verify/tiers.mjs'

const CHECKS = [
  { name: 'site', group: 'site', smoke: true },
  { name: 'creature', group: 'experiments' },
  { name: 'diorama-next', group: 'next', smoke: true },
  { name: 'diorama', group: 'legacy', legacy: true },
  { name: 'scene-creator', group: 'creator', legacy: true },
]
const names = (list) => list.map((c) => c.name)

test('a plain run is the full tier: everything but the legacy checks', () => {
  assert.deepEqual(names(pickChecks(CHECKS)), ['site', 'creature', 'diorama-next'])
  assert.deepEqual(names(pickChecks(CHECKS, { names: ['full'] })), ['site', 'creature', 'diorama-next'])
})

test('smoke and legacy pick their own tiers', () => {
  assert.deepEqual(names(pickChecks(CHECKS, { names: ['smoke'] })), ['site', 'diorama-next'])
  assert.deepEqual(names(pickChecks(CHECKS, { names: ['legacy'] })), ['diorama', 'scene-creator'])
})

test('--legacy adds the legacy tier to whatever else is picked', () => {
  assert.deepEqual(names(pickChecks(CHECKS, { legacy: true })), names(CHECKS))
  assert.deepEqual(names(pickChecks(CHECKS, { names: ['smoke'], legacy: true })), ['site', 'diorama-next', 'diorama', 'scene-creator'])
})

test('a legacy check or group named outright runs', () => {
  assert.deepEqual(names(pickChecks(CHECKS, { names: ['diorama'] })), ['diorama'])
  assert.deepEqual(names(pickChecks(CHECKS, { names: ['creator'] })), ['scene-creator'])
  assert.deepEqual(names(pickChecks(CHECKS, { names: ['experiments', 'site'] })), ['site', 'creature'])
})

test('--changed picks what the files reach, names narrow it, and --smoke adds the smoke tier', () => {
  const changed = new Set(['creature', 'diorama'])
  assert.deepEqual(names(pickChecks(CHECKS, { changed })), ['creature', 'diorama'])
  assert.deepEqual(names(pickChecks(CHECKS, { changed, names: ['experiments'] })), ['creature'])
  assert.deepEqual(names(pickChecks(CHECKS, { changed, smoke: true })), ['site', 'creature', 'diorama-next', 'diorama'])
  assert.deepEqual(names(pickChecks(CHECKS, { changed: new Set(), smoke: true })), ['site', 'diorama-next'])
})

test('names that are no check, group or tier are found', () => {
  assert.deepEqual(unknownNames(CHECKS, ['smoke', 'legacy', 'full', 'creature', 'creator', 'nope']), ['nope'])
})

test('a legacy check is reached only through what it alone covers', () => {
  const own = new Set(['src/blobscape/PixelDiorama.tsx', 'src/blobscape/diorama/oldOnly.ts', 'src/splat-engine/engine.ts'])
  const shared = new Set(['src/splat-engine/engine.ts', 'scripts/verify.mjs', 'src/splat-engine/sceneWater.ts'])
  const at = { own, shared, files: ['src/splat-engine/sceneWater.ts', 'public/loops/'], checkFile: 'scripts/verify/checks/legacy.mjs' }
  assert.equal(legacyHit('src/blobscape/PixelDiorama.tsx', at), true)
  assert.equal(legacyHit('src/blobscape/diorama/oldOnly.ts', at), true)
  assert.equal(legacyHit('scripts/verify/checks/legacy.mjs', at), true)
  assert.equal(legacyHit('public/loops/koi.png', at), true)
  // shared engine code, a plain file the rest also covers, the harness and the build: the rest of the suite checks them
  assert.equal(legacyHit('src/splat-engine/engine.ts', at), false)
  assert.equal(legacyHit('src/splat-engine/sceneWater.ts', at), false)
  assert.equal(legacyHit('scripts/verify.mjs', at), false)
  assert.equal(legacyHit('package.json', at), false)
})

test('one backend by day, both at night', () => {
  assert.deepEqual(backendsFor(false), ['webgpu'])
  assert.deepEqual(backendsFor(true), ['webgpu', 'webgl'])
})
