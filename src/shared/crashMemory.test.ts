import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CRASH_KEY, crashRemembered, forgetCrash, lighterAddress, rememberCrash } from './crashMemory.ts'

const memory = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), m }
}

test('a failure is remembered for its own page and forgotten', () => {
  const s = memory()
  assert.equal(crashRemembered(s, 'diorama'), undefined)
  rememberCrash(s, { page: 'diorama', detail: 'finest', weather: 'heavy-snow' })
  assert.deepEqual(crashRemembered(s, 'diorama'), { page: 'diorama', detail: 'finest', weather: 'heavy-snow' })
  assert.equal(crashRemembered(s, 'creator'), undefined)
  forgetCrash(s)
  assert.equal(crashRemembered(s, 'diorama'), undefined)
})

test('storage that is missing, refuses or holds nonsense is no failure', () => {
  const refusing = { getItem: () => { throw new Error('no') }, setItem: () => { throw new Error('no') }, removeItem: () => { throw new Error('no') } }
  rememberCrash(refusing, { page: 'diorama' })
  assert.equal(crashRemembered(refusing, 'diorama'), undefined)
  forgetCrash(refusing)
  rememberCrash(undefined, { page: 'diorama' })
  assert.equal(crashRemembered(undefined, 'diorama'), undefined)
  const s = memory()
  s.m.set(CRASH_KEY, '{not json')
  assert.equal(crashRemembered(s, 'diorama'), undefined)
  s.m.set(CRASH_KEY, 'null')
  assert.equal(crashRemembered(s, 'diorama'), undefined)
})

test('the lighter address drops the weather and the view and sets the detail', () => {
  const a = new URL(lighterAddress('https://blobscape.dev/experiments/diorama/?scene=hand&weather=heavy-snow&clouds=overcast&wind=gale&detail=finest&view=1,2,3,4,5,6&px=2', 'standard'))
  assert.equal(a.searchParams.get('weather'), 'none')
  assert.equal(a.searchParams.get('detail'), 'standard')
  assert.equal(a.searchParams.get('scene'), 'hand')
  assert.equal(a.searchParams.get('px'), '2')
  for (const k of ['clouds', 'wind', 'view']) assert.equal(a.searchParams.has(k), false)
  const b = new URL(lighterAddress('https://blobscape.dev/scene-creator/?project=abc&detail=fine'))
  assert.equal(b.searchParams.has('detail'), false)
  assert.equal(b.searchParams.get('project'), 'abc')
})
