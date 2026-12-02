import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DIORAMAS } from './scenes.ts'
import { ENGINE_LOOPS, LOOPS } from './loops.ts'

const publicDir = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'public')

test('there is a loop for every scene, in the same order and with the same name', () => {
  assert.deepEqual(LOOPS.map((l) => [l.id, l.label]), DIORAMAS.map((d) => [d.id, d.label]))
})

// a scene's card is a still picture (Matt, 2026-12-01 and 2026-12-02: no recorded loops for cards); only the engine
// page's gallery still plays loops
test('every scene has its still picture, and the engine page\'s gallery scenes their loops', () => {
  for (const { id } of LOOPS) assert.ok(existsSync(join(publicDir, 'loops', `${id}.png`)), `public/loops/${id}.png is missing: run scripts/record-loops.mjs`)
  for (const id of ENGINE_LOOPS) assert.ok(existsSync(join(publicDir, 'loops', `${id}.webp`)), `public/loops/${id}.webp is missing: run scripts/record-loops.mjs`)
})

test('the engine page shows loops that exist', () => {
  for (const id of ENGINE_LOOPS) assert.ok(LOOPS.some((l) => l.id === id), id)
})
