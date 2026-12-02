import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLOUD_CELLS, CLOUD_COUNT, CLOUD_LEVEL, CLOUD_TALL, cloudDriftIn, cloudSpeed, cloudIn, cloudsAt, planClouds } from './cloudField.ts'

const plan = planClouds(3), N = CLOUD_CELLS
const share = (f: Uint8Array) => { let n = 0; for (let i = 0; i < f.length; i += 2) if (f[i] / 255 > CLOUD_LEVEL) n++; return n / (f.length / 2) }

test('a sky has its clouds, the first few well apart, the same for a seed', () => {
  assert.equal(plan.puffs.length, CLOUD_COUNT)
  assert.deepEqual(planClouds(3), plan)
  assert.notDeepEqual(planClouds(4).puffs[2], plan.puffs[2])
  for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(plan.puffs[i].x - plan.puffs[j].x, plan.puffs[i].z - plan.puffs[j].z) > 0.25)
})

test('with no cover there is no cloud, and more cover is more cloud', () => {
  assert.equal(share(cloudsAt(plan, 0, 0)), 0)
  let last = 0
  for (const cover of [0.1875, 0.5, 1]) {
    const now = share(cloudsAt(plan, cover, 0))
    assert.ok(now > last + 0.03, `${cover}: ${now} after ${last}`)
    last = now
  }
  assert.ok(last > 0.5, `the heaviest cover is ${last} of the sky`)
})

test('clouds come in one after another, and one that is in stays as the cover rises', () => {
  assert.equal(cloudIn(0, 0), 0)
  assert.equal(cloudIn(0, 1 / CLOUD_COUNT), 1)
  assert.equal(cloudIn(5, 5 / CLOUD_COUNT), 0)
  assert.ok(cloudIn(5, 5.5 / CLOUD_COUNT) > 0.4 && cloudIn(5, 5.5 / CLOUD_COUNT) < 0.6)
  // the cells that are cloud under a light cover are still cloud under a heavier one
  const few = cloudsAt(plan, 0.1875, 0).slice(), more = cloudsAt(plan, 0.5, 0)
  for (let i = 0; i < few.length; i += 2) if (few[i] / 255 > CLOUD_LEVEL && !(more[i] >= few[i])) assert.fail(`cell ${i} lost cloud`)
})

test('a cloud stays where it is as the loop plays: it only billows, and the loop joins', () => {
  const a = cloudsAt(plan, 0.5, 0).slice(), b = cloudsAt(plan, 0.5, 0.5).slice(), c = cloudsAt(plan, 0.5, 1)
  assert.deepEqual(c, a)
  let moved = 0, kept = 0, was = 0
  for (let i = 0; i < a.length; i += 2) {
    moved = Math.max(moved, Math.abs(a[i] - b[i]))
    if (a[i] / 255 > CLOUD_LEVEL + 0.2) { was++; if (b[i] / 255 > CLOUD_LEVEL) kept++ }
  }
  assert.ok(moved > 2, 'it moves')
  assert.ok(kept / was > 0.97, `${kept} of ${was} cells well inside a cloud are still cloud half a loop on`)
})

test('the field is smooth from cell to cell', () => {
  const f = cloudsAt(plan, 1, 0.3)
  let step = 0
  for (let z = 0; z < N; z++) for (let x = 0; x + 1 < N; x++) step = Math.max(step, Math.abs(f[(z * N + x) * 2] - f[(z * N + x + 1) * 2]))
  assert.ok(step < 60, `a step of ${step}`)
})

test('some clouds heap half as tall as the slab and the others two thirds, and a cell says which', () => {
  const talls = new Set(plan.puffs.map((p) => p.tall))
  assert.deepEqual([...talls].sort(), [...CLOUD_TALL])
  const f = cloudsAt(plan, 1, 0)
  for (let i = 0; i < f.length; i += 2) if (f[i] > 0 && !(f[i + 1] >= 68 && f[i + 1] <= 171)) assert.fail(`cell ${i / 2} is ${f[i + 1]} tall`)
})

test('a cloud is drawn out on one side, and lower there', () => {
  for (const p of plan.puffs) {
    const tail = p.lobes.filter((l) => l.tall < 1), body = p.lobes.filter((l) => l.tall === 1)
    assert.equal(tail.length, 3)
    const reach = (ls: typeof p.lobes) => Math.max(...ls.map((l) => Math.hypot(l.dx, l.dz) + l.r))
    assert.ok(reach(tail) > reach(body) * 1.25, `${reach(tail)} beside ${reach(body)}`)
    for (let k = 1; k < 3; k++) assert.ok(tail[k].tall < tail[k - 1].tall && tail[k].r < tail[k - 1].r)
  }
})

test('drifting carries the whole sky along and round, and a loop of it joins', () => {
  const still = cloudsAt(plan, 0.5, 0).slice()
  // a quarter of a grid along x: every cell is the one a quarter of a grid back
  const moved = cloudsAt(plan, 0.5, 0, undefined, undefined, [0.25, 0])
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) if (Math.abs(moved[(z * N + ((x + N / 4) % N)) * 2] - still[(z * N + x) * 2]) > 1) assert.fail(`cell ${x}, ${z}`)
  // a whole grid on is where it began
  assert.deepEqual(cloudsAt(plan, 0.5, 0, undefined, undefined, [1, -2]), still)
  assert.ok(cloudSpeed(3) > cloudSpeed(0) && cloudSpeed(0) > 0)
  for (const level of [0, 1, 2, 3]) assert.ok(Number.isInteger(cloudDriftIn(1, 12, level)))
  assert.equal(cloudDriftIn(1, 12, 0), 0)
  assert.ok(cloudDriftIn(1, 12, 3) >= 1)
})
