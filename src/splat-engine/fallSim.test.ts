import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FALL_FLOATS, FALL_KIND, FALL_ROOM, Fall, FallLoop, RAIN_DROPS, SNOW_FLAKES } from './fallSim.ts'

const box = { min: [-1, 0, -1] as [number, number, number], span: [2, 2, 2] as [number, number, number] }
const rows = (f: Fall) => { const b = new Float32Array(FALL_ROOM), n = f.write(b); return { b, n } }
const run = (f: Fall, seconds: number, now: { rain: number; snow: number; wind: [number, number] }) => { for (let t = 0; t < seconds; t += 1 / 30) f.step(1 / 30, now) }

test('as much falls as the weather asks for, inside its box', () => {
  const f = new Fall(box)
  run(f, 1, { rain: 0.5, snow: 0, wind: [0, 0] })
  let { b, n } = rows(f)
  assert.equal(n, RAIN_DROPS / 2)
  for (let i = 0; i < n; i++) {
    const [x, y, z] = b.subarray(i * FALL_FLOATS)
    if (!(x >= -1 && x <= 1 && z >= -1 && z <= 1 && y >= 0 && y <= 2.2)) assert.fail(`out of its box: ${x}, ${y}, ${z}`)
  }
  run(f, 0.5, { rain: 0, snow: 1, wind: [0, 0] })
  ;({ b, n } = rows(f))
  assert.equal(n, SNOW_FLAKES)
  for (let i = 0; i < n; i++) assert.equal(b[i * FALL_FLOATS + 6], FALL_KIND.snow)
})

test('rain falls fast and straight in still air, and leans with the wind; snow falls slowly and wanders', () => {
  const lean = (wind: [number, number], snow = false) => {
    const f = new Fall(box)
    run(f, 2, { rain: snow ? 0 : 1, snow: snow ? 1 : 0, wind })
    const before = rows(f); f.step(1 / 30, { rain: snow ? 0 : 1, snow: snow ? 1 : 0, wind }); const after = rows(f)
    let dx = 0, dy = 0, n = 0
    for (let i = 0; i < before.n; i++) {
      const ax = after.b[i * 8] - before.b[i * 8], ay = after.b[i * 8 + 1] - before.b[i * 8 + 1]
      // (not the ones that landed and came in again, or went out at a side)
      if (ay < 0 && Math.abs(ax) < 0.5) { dx += ax; dy += ay; n++ }
    }
    return { across: dx / n / (1 / 30), down: -dy / n / (1 / 30) }
  }
  const still = lean([0, 0]), blown = lean([0.5, 0]), flakes = lean([0, 0], true)
  assert.ok(still.down > 2 && Math.abs(still.across) < 0.2, `rain in still air: ${JSON.stringify(still)}`)
  assert.ok(blown.across > 0.2 * blown.down, `rain in wind: ${JSON.stringify(blown)}`)
  assert.ok(flakes.down > 0.15 && flakes.down < still.down / 4, `snow: ${JSON.stringify(flakes)}`)
})

test('rain stops at a roof, bursts there, and none is found under it', () => {
  // a slab across the middle of the box, over x < 0
  const roof = (x: number, y: number) => (x < 0 ? Math.abs(y - 1) - 0.05 : 1)
  const f = new Fall({ ...box, solid: (x, y) => roof(x, y) })
  let landed = 0, splashes = 0
  for (let k = 0; k < 90; k++) {
    f.step(1 / 30, { rain: 1, snow: 0, wind: [0, 0] })
    landed += f.landed.length / 3
    for (let i = 0; i < f.landed.length; i += 3) if (!(f.landed[i] < 0.05 && Math.abs(f.landed[i + 1] - 1) < 0.3)) assert.fail('landed off the roof')
  }
  const { b, n } = rows(f)
  let under = 0, beside = 0
  for (let i = 0; i < n; i++) {
    const [x, y, , , , , kind] = b.subarray(i * FALL_FLOATS)
    if (kind === FALL_KIND.splash) { splashes++; continue }
    // (well in under it: the air's swirls carry a little in at its edge)
    if (y < 0.9) { if (x < -0.3 && x > -0.7) under++; else if (x > 0.05) beside++ }
  }
  assert.ok(landed > 100 && splashes > 0)
  // (those put down under it when the rain began have long since landed)
  assert.ok(under === 0 && beside > 50, `${under} under the roof, ${beside} beside it`)
})

test('the same seed falls the same way', () => {
  const a = new Fall({ ...box, seed: 4 }), b = new Fall({ ...box, seed: 4 })
  run(a, 1, { rain: 1, snow: 0.3, wind: [0.2, 0.1] }); run(b, 1, { rain: 1, snow: 0.3, wind: [0.2, 0.1] })
  assert.deepEqual(rows(a).b, rows(b).b)
})

test('with clouds over one half, rain comes in under them', () => {
  const f = new Fall({ ...box, under: (x) => x < 0 })
  for (let k = 0; k < 60; k++) f.step(1 / 30, { rain: 1, snow: 0, wind: [0, 0] })
  const { b, n } = rows(f)
  let under = 0, clear = 0
  for (let i = 0; i < n; i++) if (b[i * FALL_FLOATS + 6] === FALL_KIND.rain) { if (b[i * FALL_FLOATS] < -0.1) under++; else if (b[i * FALL_FLOATS] > 0.1) clear++ }
  assert.ok(under > 400 && clear < under * 0.05, `${under} under the cloud, ${clear} under clear sky`)
})

test('a loop of what falls joins: the moment before its end leads into its start as any two moments do', () => {
  const loop = 6, now = (t: number) => ({ rain: 0.6, snow: 0.4, wind: [0.1 + 0.05 * Math.sin((t / loop) * 6.2831853), 0] as [number, number] })
  const l = new FallLoop({ ...box, seed: 3 }, loop, now)
  const at = (t: number) => { const b = new Float32Array(FALL_ROOM), n = l.write(t, b); return b.slice(0, n * FALL_FLOATS) }
  assert.deepEqual(at(0), at(loop))
  assert.deepEqual(at(1.25), at(1.25 + 2 * loop))
  // how far things move in a twelfth of a second: the most any one moves among those that stay in the air, and how many come or go
  const moved = (a: Float32Array, b: Float32Array) => {
    let far = 0
    const n = Math.min(a.length, b.length) / FALL_FLOATS
    for (let i = 0; i < n; i++) if (a[i * 8 + 6] === FALL_KIND.snow && b[i * 8 + 6] === FALL_KIND.snow) far += Math.hypot(b[i * 8] - a[i * 8], b[i * 8 + 1] - a[i * 8 + 1], b[i * 8 + 2] - a[i * 8 + 2])
    return far / n
  }
  const seam = moved(at(loop - 1 / 12), at(0)), inside = moved(at(2), at(2 + 1 / 12))
  assert.ok(seam < inside * 2, `across the seam ${seam}, inside the loop ${inside}`)
  assert.ok(Math.abs(at(loop - 1 / 12).length - at(0).length) / at(0).length < 0.05)
})
