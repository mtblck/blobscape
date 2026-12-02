import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FLIGHT_STEPS, METEORS_MOST, METEOR_FLOATS, flight, meteorsAt, runMeteors } from './meteors.ts'

test('a grain brightens as the air thickens, peaks and goes out; a heavier one is brighter', () => {
  const small = flight(0.3, 0.6), big = flight(3, 0.6)
  for (const f of [small, big]) {
    const peak = f.light.indexOf(Math.max(...f.light))
    assert.ok(peak > 3 && peak < FLIGHT_STEPS - 2, `peak at ${peak}`)
    assert.ok(f.light[1] < f.peak * 0.3 && f.light[FLIGHT_STEPS] === 0)
    for (let k = 1; k <= FLIGHT_STEPS; k++) if (!(f.along[k] > f.along[k - 1])) assert.fail('it only goes on')
    assert.ok(Math.abs(f.along[FLIGHT_STEPS] - 1) < 1e-6)
    // slowed by the air: further in its first half than its second
    assert.ok(f.along[FLIGHT_STEPS / 2] > 0.5)
  }
  assert.ok(big.peak > small.peak * 3)
})

test('a shower is the same for a seed, and its meteors come and go through the loop', () => {
  const run = runMeteors(12, 5), into = new Float32Array(METEORS_MOST * METEOR_FLOATS)
  assert.deepEqual(runMeteors(12, 5).meteors[3], run.meteors[3])
  let seen = 0, most = 0, none = 0
  for (let t = 0; t < 12; t += 0.05) {
    const n = meteorsAt(run, t, into)
    assert.ok(n <= METEORS_MOST)
    seen += n; most = Math.max(most, n); if (!n) none++
    for (let i = 0; i < n; i++) {
      const [hu, hy, tu, ty, head, train] = into.subarray(i * METEOR_FLOATS, (i + 1) * METEOR_FLOATS)
      if (!(head >= 0 && head <= 1 && train >= 0 && train <= 1)) assert.fail(`light ${head}, ${train}`)
      // falling: the head is at or under the far end of its train, and not far from it
      if (!(hy <= ty + 1e-6 && Math.hypot(hu - tu, hy - ty) < 0.4)) assert.fail('a train trails up and behind')
    }
  }
  assert.ok(seen > 100 && most >= 2)
  // the same at the same moment of the next loop
  const a = new Float32Array(into.length), b = new Float32Array(into.length)
  assert.equal(meteorsAt(run, 3.3, a), meteorsAt(run, 15.3, b))
  for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-4) assert.fail(`${a[i]} against ${b[i]}`)
})
