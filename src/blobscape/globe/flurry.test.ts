import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Flurry, evenness } from './flurry.ts'
import { Snow, type Globe } from './snow.ts'

// a dome over a gently rolling floor of snow, as the pixel page fits one: its middle half its radius over the floor
const globe: Globe = { center: [0, 0.45, 0], radius: 1, floor: 0, rim: Math.sqrt(1 - 0.45 ** 2) }
const ground = (x: number, z: number) => 0.05 + 0.03 * Math.cos(x * 3) * Math.cos(z * 2)
const inside = (x: number, y: number, z: number) => Math.hypot(x - globe.center[0], y - globe.center[1], z - globe.center[2]) <= globe.radius + 1e-4

test('a shake fills the water evenly, where the old snow gathered in streaks and against the glass', () => {
  const run = (snow: Flurry | Snow) => {
    snow.shake(1, [1, 0])
    while (snow.time < 1.5 - 1e-6) snow.step(1 / 30)
    return evenness(snow, 10)
  }
  const now = run(new Flurry(globe, 2000, ground, 0.006, 11))
  const was = run(new Snow(globe, 2000, ground, 0.006, 11))
  // nearly every cell of the water holds snow, no cell holds much more than its share, and no more snow lies against
  // the glass than the water there would hold if it were spread evenly
  assert.ok(now.filled >= 0.9, `only ${now.filled} of the water holds snow`)
  assert.ok(now.peak <= 4, `the fullest cell holds ${now.peak} times the mean`)
  assert.ok(now.glass <= now.shell, `${now.glass} of the snow is against the glass, where an even spread puts ${now.shell}`)
  // the measure tells: the old snow fails it
  assert.ok(was.peak > now.peak && was.glass > now.shell, `old ${JSON.stringify(was)}`)
})

test('the snow stays inside the glass and over the ground, and settles once the water is still', () => {
  const snow = new Flurry(globe, 600, ground, 0.006, 3)
  assert.equal(snow.settled, 600)
  snow.shake(0.8, [-1, 0.2])
  assert.ok(snow.settled < 30, `${snow.settled} still lying after a shake`)
  for (let s = 0; s < 8; s++) {
    snow.step(0.5)
    for (let i = 0; i < snow.count; i++) {
      const x = snow.pos[i * 3], y = snow.pos[i * 3 + 1], z = snow.pos[i * 3 + 2]
      if (!inside(x, y, z)) assert.fail(`flake ${i} left the glass`)
      if (y < snow.groundAt(x, z) + snow.size - 1e-5) assert.fail(`flake ${i} went into the ground`)
    }
  }
  snow.step(60)
  assert.equal(snow.moving, 0)
  assert.equal(snow.settled, 600)
})

test('the stirred water moves no flake into the glass: at the glass it stands still', () => {
  const snow = new Flurry(globe, 1, ground, 0.006, 5)
  snow.stir = 1
  const u: [number, number, number] = [0, 0, 0]
  let most = 0, deep = 0
  for (let i = 0; i < 200; i++) {
    const a = i * 2.4, b = Math.acos(1 - (2 * (i + 0.5)) / 200)
    const n = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]
    const at = (r: number) => snow.water(n[0] * r, 0.45 + n[1] * r, n[2] * r, u)
    at(0.995); most = Math.max(most, Math.hypot(...u))
    at(0.5); deep = Math.max(deep, Math.hypot(...u))
  }
  assert.ok(most < deep * 0.05, `at the glass ${most}, inside ${deep}`)
})
