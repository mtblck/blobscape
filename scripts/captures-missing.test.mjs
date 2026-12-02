import test from 'node:test'
import assert from 'node:assert/strict'
import { LOOPS } from '../src/blobscape/diorama/loops.ts'
import { LIBRARY } from '../src/blobscape/creator/library.ts'
import { captureTargets, missingCaptures } from './captures-missing.mjs'

test('only scenes with no still are named, in the gallery order', () => {
  const ids = LOOPS.map((l) => l.id)
  const cards = (path) => path.startsWith('public/props/')
  assert.deepEqual(missingCaptures(() => true), [])
  assert.deepEqual(missingCaptures(cards), ids.map((id) => `scene:${id}`))
  const fresh = new Set([ids[2], ids[0]])
  assert.deepEqual(missingCaptures((path) => cards(path) || ![...fresh].some((id) => path === `public/loops/${id}.png`)), [`scene:${ids[0]}`, `scene:${ids[2]}`])
})

test('library entries with no card are named after the scenes, in the library order', () => {
  const scenes = (path) => path.startsWith('public/loops/')
  assert.deepEqual(missingCaptures(scenes), LIBRARY.map((e) => `card:${e.id}`))
  const gone = LIBRARY.at(-1)
  assert.deepEqual(missingCaptures((path) => path !== `public${gone.picture}`), [`card:${gone.id}`])
  // a scene and a prop may share an id: each is its own target
  const both = LIBRARY.find((e) => LOOPS.some((l) => l.id === e.id))
  if (both) assert.deepEqual(missingCaptures((path) => path !== `public/loops/${both.id}.png` && path !== `public${both.picture}`), [`scene:${both.id}`, `card:${both.id}`])
})

test('every target is a png in public/', () => {
  for (const t of captureTargets()) assert.match(t.path, /^public\/(loops|props)\/[^/]+\.png$/, t.id)
})
