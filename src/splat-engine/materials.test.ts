import { test } from 'node:test'
import assert from 'node:assert/strict'
import { checkScene, compileScene, type SceneDoc } from './sceneDoc.ts'
import { withMaterials } from './materials.ts'

const SCENE: SceneDoc = {
  name: 'Two stones',
  loop: 8,
  palette: ['#202020', '#808080', '#e0e0e0', '#305030', '#70a060'],
  camera: { target: [0, 0.3, 0], distance: 4, azimuth: 20, elevation: 20 },
  materials: {
    stone: { paint: { kind: 'speckle', size: 0.05, colors: ['#808080', '#e0e0e0'] }, ramp: ['#202040', '#fff0d0'] },
    bottle: { paint: '#70a060', glass: { see: 0.6, mirror: 0.4 } },
  },
  parts: [
    { shape: { kind: 'box', at: [0, -0.1, 0], half: [1, 0.1, 1] }, paint: '#305030' },
    { shape: { kind: 'sphere', at: [-0.4, 0.2, 0], r: 0.2 }, material: 'stone' },
    { shape: { kind: 'sphere', at: [0.4, 0.2, 0], r: 0.2 }, material: 'stone', ramp: ['#000000', '#ffffff'] },
    { shape: { kind: 'sphere', at: [0, 0.2, 0.5], r: 0.15 }, material: 'bottle', paint: '#e0e0e0' },
  ],
}

test('a part takes its material\'s paint, ramp and glass, bar what it says for itself', () => {
  assert.deepEqual(checkScene(SCENE), [])
  const d = withMaterials(SCENE)
  assert.equal(d.materials, undefined)
  assert.ok(d.parts.every((p) => p.material === undefined && p.paint !== undefined))
  assert.deepEqual(d.parts[1].paint, SCENE.materials!.stone.paint)
  assert.deepEqual(d.parts[1].ramp, ['#202040', '#fff0d0'])
  assert.deepEqual(d.parts[2].ramp, ['#000000', '#ffffff'])
  assert.equal(d.parts[3].paint, '#e0e0e0')
  assert.deepEqual(d.parts[3].glass, { see: 0.6, mirror: 0.4 })
  // a scene with no materials comes back as it is
  const plain = { ...SCENE, materials: undefined, parts: [SCENE.parts[0]] }
  assert.equal(withMaterials(plain), plain)
})

test('the compiled scene hands the renderer each part\'s paint and ramp as written out', () => {
  const c = compileScene(SCENE)
  assert.deepEqual(c.paints[1].ramp, ['#202040', '#fff0d0'])
  assert.deepEqual(c.paints[1].paint, SCENE.materials!.stone.paint)
  assert.ok(c.spec(0.05).parts[3].glass)
})

test('the checker names a material that is not listed, and a part with neither paint nor material', () => {
  const bad = { ...SCENE, parts: [...SCENE.parts, { shape: { kind: 'sphere', at: [0, 0.5, 0], r: 0.1 }, material: 'brass' }, { shape: { kind: 'sphere', at: [0, 0.8, 0], r: 0.1 } }] }
  const errs = checkScene(bad)
  assert.ok(errs.some((e) => e.startsWith('parts[4].material')), errs.join('; '))
  assert.ok(errs.some((e) => e.startsWith('parts[5].paint')), errs.join('; '))
  assert.ok(checkScene({ ...SCENE, materials: { stone: { paint: { kind: 'nonsense' } } } }).some((e) => e.startsWith('materials.stone.paint')))
})
