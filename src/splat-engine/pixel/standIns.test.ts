import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FLAG, KIND, SURFEL_FLOATS, fitStandIns, packBones, packKind, surfelField } from './surfels.ts'

/** Surfels as records: each a small disc lying flat at `at`, on `bone`, glowing by `glow`, with `flags`. */
function records(list: { at: number[]; bone?: number; glow?: number; flags?: number; size?: number }[]): Float32Array {
  const f = new Float32Array(list.length * SURFEL_FLOATS)
  list.forEach((s, i) => {
    const o = i * SURFEL_FLOATS, r = s.size ?? 0.01
    f.set(s.at, o)
    f[o + 3] = packBones(s.bone ?? 0, s.bone ?? 0, 1)
    f.set([r, 0, 0], o + 4)
    f.set([0, 0, r], o + 8)
    f[o + 12] = packKind(KIND.surface, s.flags ?? 0)
    f[o + 13] = s.glow ?? 0
  })
  return f
}

/** The field's distance at a point, in the scene's units (its reach outside the grid). */
function at(f: NonNullable<ReturnType<typeof surfelField>>, x: number, y: number, z: number): number {
  const i = Math.floor((x - f.min[0]) / f.cell), j = Math.floor((y - f.min[1]) / f.cell), k = Math.floor((z - f.min[2]) / f.cell)
  if (i < 0 || j < 0 || k < 0 || i >= f.size[0] || j >= f.size[1] || k >= f.size[2]) return f.reach
  return (f.data[(k * f.size[1] + j) * f.size[0] + i] / 255) * f.reach
}

// a floor of surfels one metre square, a grid of them 2 cm apart, at y = 0
const floor: { at: number[]; bone?: number; glow?: number; flags?: number }[] = []
for (let x = -0.5; x <= 0.5; x += 0.02) for (let z = -0.5; z <= 0.5; z += 0.02) floor.push({ at: [x, 0, z] })
// and a mast at one corner, so the grid stands tall over the floor
for (let y = 0; y <= 1; y += 0.02) floor.push({ at: [0.5, y, 0.5] })

test('a field from surfels is inside on the surface and grows with the distance off it', () => {
  const f = surfelField(records(floor), floor.length)!
  assert.ok(f)
  assert.equal(at(f, 0, 0, 0), 0)
  const near = at(f, 0, 3 * f.cell, 0), far = at(f, 0, 6 * f.cell, 0)
  assert.ok(near > 0 && far > near, `${near} then ${far}`)
  // a distance is never more than the true one (a march must not step through a surface)
  assert.ok(far <= 6 * f.cell + 1e-9)
})

test('glowing surfels, ones that cast no shadow and ones on moving bones are left out of the field', () => {
  const list = [...floor, { at: [0, 0.3, 0], glow: 1 }, { at: [0.1, 0.3, 0], flags: FLAG.noShadow }, { at: [0.2, 0.3, 0], bone: 1 }]
  const f = surfelField(records(list), list.length, { still: [1, 0] })!
  for (const x of [0, 0.1, 0.2]) assert.ok(at(f, x, 0.3, 0) > f.cell, `at ${x}`)
})

test('laid into a base field, the union is kept on the base grid', () => {
  const base = surfelField(records(floor), floor.length)!
  const post = [{ at: [0, 0.2, 0], bone: 1 }]
  const f = surfelField(records(post), 1, { still: [0, 1], base })!
  assert.deepEqual(f.size, base.size)
  assert.equal(at(f, 0, 0, 0), 0)
  assert.ok(at(f, 0, 0.2, 0) < base.cell, 'the post is in')
  assert.ok(at(base, 0, 0.2, 0) > at(f, 0, 0.2, 0), 'the base is left as it was')
})

test('a stand-in runs along what its bone carries, a little inside it, and still bones get none', () => {
  // a rod one metre long along x, ten centimetres round, on bone 2; the floor on still bone 0
  const rod: { at: number[]; bone: number }[] = []
  for (let x = -0.5; x <= 0.5; x += 0.02) for (let a = 0; a < 12; a++) rod.push({ at: [x, 1 + 0.1 * Math.cos((a / 12) * Math.PI * 2), 0.1 * Math.sin((a / 12) * Math.PI * 2)], bone: 2 })
  const list = [...floor, ...rod]
  const s = fitStandIns(records(list), list.length, { still: [1, 0, 0] })
  assert.equal(s.length, 1)
  const c = s[0]
  assert.equal(c.bone, 2)
  assert.ok(c.r > 0.05 && c.r < 0.1, `radius ${c.r}`)
  assert.ok(Math.abs(c.a[1] - 1) < 0.02 && Math.abs(c.b[1] - 1) < 0.02)
  assert.ok(Math.abs(Math.abs(c.b[0] - c.a[0]) - 0.8) < 0.15, `length ${Math.abs(c.b[0] - c.a[0])}`)
})

test('stand-ins are capped, the biggest kept', () => {
  const list: { at: number[]; bone: number }[] = []
  for (let b = 0; b < 6; b++) for (let i = 0; i < 40; i++) list.push({ at: [b * 2 + Math.cos(i) * (0.1 + b * 0.05), Math.sin(i) * (0.1 + b * 0.05), i * 0.01], bone: b })
  const s = fitStandIns(records(list), list.length, { most: 2 })
  assert.deepEqual(s.map((c) => c.bone).sort(), [4, 5])
})
