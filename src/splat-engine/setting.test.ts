import test from 'node:test'
import assert from 'node:assert/strict'
import { SCENE_SETTINGS, exposure, exposureOf, settingOf } from './setting.ts'

test('a setting is read from what a description names, then its older tags, then open', () => {
  assert.equal(settingOf({}), 'open')
  assert.equal(settingOf({ tags: ['indoor', 'night'] }), 'enclosed')
  assert.equal(settingOf({ tags: ['space'] }), 'space')
  assert.equal(settingOf({ setting: 'underwater', tags: ['indoor'] }), 'underwater')
  assert.equal(settingOf({}, ['indoor']), 'enclosed')
})

test('an enclosed scene with an opening is sheltered: weather outside it only', () => {
  const room = exposureOf({ setting: 'enclosed', outdoors: { at: [0, 0], half: 1, top: 2 } })
  assert.equal(room.kind, 'sheltered')
  assert.equal(room.falls, 'outdoors')
  assert.ok(room.weather && room.time && room.windPicked && room.skyEffects)
  assert.ok(!room.wind && !room.clouds && !room.answers)
  const shut = exposureOf({ setting: 'enclosed' })
  assert.equal(shut.kind, 'enclosed')
  assert.ok(!shut.weather && !shut.time && !shut.windPicked && shut.falls === 'none')
})

test('under water the weather is light only: nothing falls, no wind, no sky effects', () => {
  const e = exposureOf({ setting: 'underwater' })
  assert.ok(e.weather && e.time)
  assert.equal(e.falls, 'none')
  assert.ok(!e.wind && !e.windPicked && !e.clouds && !e.answers && !e.skyEffects)
})

test('the rows hold together', () => {
  for (const k of [...SCENE_SETTINGS, 'sheltered'] as const) {
    const e = exposure(k)
    assert.equal(e.kind, k)
    // nothing falls, no wind is picked and no cloud floats where no weather can be picked
    if (!e.weather) assert.ok(e.falls === 'none' && !e.windPicked && !e.clouds && !e.answers, k)
    // a wind that moves the scene can be picked
    if (e.wind) assert.ok(e.windPicked, k)
    // every row but the open one says what is missing
    assert.equal(e.why === '', k === 'open', k)
  }
})
