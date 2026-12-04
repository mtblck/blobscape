import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { bakedFor, bakedName, docKey, readBakedList, withBaked, type BakedEntry } from './baked.ts'
import { DIORAMAS } from './scenes.ts'
import type { SceneDoc } from '../../splat-engine/sceneDoc.ts'

const entry = (over: Partial<BakedEntry> = {}): BakedEntry => ({ scene: 'windmill', by: 3, key: 'k', file: 'windmill-3x.bpix', count: 10, bytes: 100, ...over })

test('a baked cut stands only for exactly what was asked', () => {
  const list = [entry(), entry({ time: 'night', file: 'windmill-night-3x.bpix' })]
  assert.equal(bakedFor(list, { scene: 'windmill', by: 3, key: 'k' }), list[0])
  assert.equal(bakedFor(list, { scene: 'windmill', by: 3, key: 'k', time: 'night' }), list[1])
  assert.equal(bakedFor(list, { scene: 'windmill', by: 2, key: 'k' }), undefined)
  assert.equal(bakedFor(list, { scene: 'windmill', by: 3, key: 'edited' }), undefined)
  assert.equal(bakedFor(list, { scene: 'windmill', by: 3, key: 'k', lamps: 'always' }), undefined)
  assert.equal(bakedFor(list, { scene: 'campfire', by: 3, key: 'k' }), undefined)
})

test('names, keys and the list', () => {
  assert.equal(bakedName({ scene: 'lighthouse', time: 'night', lamps: 'always', by: 4 }), 'lighthouse-night-lit-4x.bpix')
  const doc = { name: 'a', parts: [] } as unknown as SceneDoc
  assert.equal(docKey(doc), docKey({ ...doc }))
  assert.notEqual(docKey(doc), docKey({ ...doc, name: 'b' }))
  assert.match(docKey(doc), /^[0-9a-f]{16}$/)
  assert.equal(docKey(undefined), '')
  const list = withBaked(withBaked([entry({ count: 1 })], entry({ count: 2 })), entry({ scene: 'campfire', file: 'campfire-3x.bpix' }))
  assert.deepEqual(list.map((e) => [e.scene, e.count]), [['campfire', 10], ['windmill', 2]])
  assert.deepEqual(readBakedList([entry(), { scene: 'x' }, entry({ file: '../etc/passwd' }), null]), [entry()])
  assert.deepEqual(readBakedList({}), [])
})

test("the site's list names scenes the site has, and files that are there", () => {
  const dir = new URL('../../../public/baked/', import.meta.url)
  const raw = JSON.parse(readFileSync(new URL('index.json', dir), 'utf8'))
  const list = readBakedList(raw)
  assert.equal(list.length, raw.length)
  for (const e of list) {
    assert.ok(DIORAMAS.some((d) => d.id === e.scene), `no scene ${e.scene}`)
    assert.equal(e.file, bakedName(e))
    assert.ok(existsSync(new URL(e.file, dir)), `${e.file} is missing`)
  }
})
