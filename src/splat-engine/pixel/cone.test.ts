import { test } from 'node:test'
import assert from 'node:assert/strict'
import { CONE_SPILL, coneEdges, coneStretch, inCone } from './cone.ts'

function rand(seed: number) {
  let s = seed >>> 0
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296)
}

test('a cone lamp is whole down its middle, spills a little outside, and eases between', () => {
  const toward = [0, -1, 0]
  assert.equal(inCone([0, -2, 0], toward, 30, 0.5), 1)
  assert.equal(inCone([0, 1, 0], toward, 30, 0.5), CONE_SPILL)
  assert.equal(inCone([1, 0, 0], toward, 30, 0.5), CONE_SPILL)
  // 22.5 degrees off the middle: halfway through the soft band of a 30 degree cone eased over its outer half
  const a = (22.5 * Math.PI) / 180
  const mid = inCone([Math.sin(a), -Math.cos(a), 0], toward, 30, 0.5)
  assert.ok(mid > CONE_SPILL + 0.2 && mid < 0.8, `eased: ${mid}`)
  // further off the middle is never brighter
  let last = 1
  for (let d = 0; d <= 60; d += 2) {
    const r = (d * Math.PI) / 180
    const k = inCone([Math.sin(r), -Math.cos(r), 0], toward, 30, 0.5)
    assert.ok(k <= last + 1e-12)
    last = k
  }
  const [edge, whole] = coneEdges(30, 0)
  assert.ok(whole > edge, 'a hard cone still has two different edges')
})

test('the stretch of a line inside a cone matches walking the line', () => {
  const r = rand(7)
  let seen = 0
  for (let n = 0; n < 400; n++) {
    const tip = [r() * 2 - 1, r() * 2, r() * 2 - 1]
    const t0 = [r() - 0.5, -r() - 0.1, r() - 0.5], tl = Math.hypot(t0[0], t0[1], t0[2])
    const toward = t0.map((v) => v / tl)
    const angle = 10 + r() * 70, far = 0.5 + r() * 3
    const from = [r() * 8 - 4, r() * 6 - 1, r() * 8 - 4]
    const way = [r() * 2 - 1, r() * 2 - 1, r() * 2 - 1]
    const got = coneStretch(from, way, tip, toward, angle, far)
    const cos = Math.cos((angle * Math.PI) / 180)
    // walk it
    let lo = Infinity, hi = -Infinity
    const steps = 6000, span = 16
    for (let i = 0; i <= steps; i++) {
      const t = -span + (2 * span * i) / steps
      const p = [from[0] + way[0] * t - tip[0], from[1] + way[1] * t - tip[1], from[2] + way[2] * t - tip[2]]
      const d = Math.hypot(p[0], p[1], p[2])
      if (d < far && d > 1e-9 && (p[0] * toward[0] + p[1] * toward[1] + p[2] * toward[2]) / d > cos) { lo = Math.min(lo, t); hi = Math.max(hi, t) }
    }
    const step = (2 * span) / steps
    if (hi - lo < step * 4) {
      if (got) assert.ok(got[1] - got[0] < step * 8, `a sliver at most: ${got}`)
      continue
    }
    seen++
    assert.ok(got, `missed a stretch ${lo}..${hi}`)
    assert.ok(Math.abs(got[0] - lo) < step * 3 && Math.abs(got[1] - hi) < step * 3, `${got} against ${lo}..${hi}`)
  }
  assert.ok(seen > 40, `only ${seen} lines met a cone`)
})

test('a line that never comes near a cone has no stretch', () => {
  assert.equal(coneStretch([5, 5, 5], [1, 0, 0], [0, 2, 0], [0, -1, 0], 30, 2), undefined)
  // straight down the middle from the tip: the whole reach
  const s = coneStretch([0, 2, 0], [0, -1, 0], [0, 2, 0], [0, -1, 0], 30, 2)
  assert.ok(s && Math.abs(s[1] - 2) < 1e-9 && s[0] <= 1e-9)
})
