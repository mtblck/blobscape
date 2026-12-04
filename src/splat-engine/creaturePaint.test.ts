import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { Vec3 } from '../splat-core/blobs.ts'
import { creatureColor, cutterScales, joinPainted, keptPainted, grownPainted, type CreaturePaint } from './creaturePaint.ts'
import { scales } from './sculpt.ts'

const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
const rand = (i: number) => { const s = Math.sin(i * 91.7) * 43758.5453; return s - Math.floor(s) }
const points = Array.from({ length: 4000 }, (_, i): [Vec3, Vec3] => {
  const p: Vec3 = [rand(i) * 4 - 2, rand(i + 0.3) * 4 - 1, rand(i + 0.7) * 8 - 4]
  const n: Vec3 = [rand(i + 0.1) * 2 - 1, rand(i + 0.2) * 2 - 1, rand(i + 0.4) * 2 - 1]
  const l = Math.hypot(...n)
  return [p, [n[0] / l, n[1] / l, n[2] / l]]
})

test('the cutter\'s scales are the sculptor\'s', () => {
  for (const [p] of points) assert.deepEqual(cutterScales(p, 0.13), scales(p, 0.13))
})

test('a paint written as data gives the color the function it replaced gave, to the bit', () => {
  // the dragon's hide as it was written as a function (zoo/dragon.ts before), and as data over the same own color
  const body: Vec3 = [0.46, 0.68, 0.88], dark: Vec3 = [0.2, 0.34, 0.58], belly: Vec3 = [0.86, 0.93, 0.99], frost: Vec3 = [0.93, 0.98, 1]
  const base = (p: Vec3, n: Vec3): Vec3 => {
    const band = 0.5 + 0.5 * Math.sin(p[2] * 5.2 + Math.abs(p[0]) * 2.4)
    return mix(body, dark, Math.max(0, Math.min(0.7, n[1] * 0.3 + band * band * 0.4 * Math.max(0, n[1] + 0.35))))
  }
  const hide = (p: Vec3, n: Vec3): Vec3 => {
    const sc = scales(p, 0.13)
    if (n[1] < -0.5 && Math.abs(p[0]) < 0.42) {
      const f = p[2] / 0.17 - Math.floor(p[2] / 0.17)
      return f < 0.16 ? mix(belly, dark, 0.5) : mix(belly, body, 0.1 + 0.12 * sc.id)
    }
    let c = base(p, n)
    if (sc.id > 0.86) c = mix(c, frost, 0.6)
    else if (sc.id < 0.22) c = mix(c, dark, 0.3)
    else if (sc.id > 0.6) c = mix(c, belly, 0.12)
    return sc.out > 0.8 ? mix(c, dark, 0.55) : c
  }
  const data: CreaturePaint = {
    kind: 'when', test: { facing: { axis: 'y', below: -0.5 }, place: { axis: 'x', abs: true, below: 0.42 } },
    then: { kind: 'rows', axis: 'z', size: 0.17, line: 0.16, lineColor: mix(belly, dark, 0.5), fill: { kind: 'scales', size: 0.13, ramp: { a: belly, b: body, t0: 0.1, t1: 0.12 } } },
    else: { kind: 'scales', size: 0.13, over: 'own', flecks: [{ above: 0.86, color: frost, amount: 0.6 }, { below: 0.22, color: dark, amount: 0.3 }, { above: 0.6, color: belly, amount: 0.12 }], seam: { from: 0.8, color: dark, amount: 0.55 } },
  }
  const read = creatureColor(data, base)
  for (const [p, n] of points) assert.deepEqual(read(p, n), hide(p, n))
})

test('tests, shine, blend, dots and around read as written', () => {
  const red: Vec3 = [1, 0, 0], blue: Vec3 = [0, 0, 1]
  const inside = creatureColor({ kind: 'when', test: { inside: { at: [0, 0, 0], r: [1, 2, 1], below: 1 } }, then: red, else: blue }, [0, 0, 0])
  assert.deepEqual(inside([0, 1.9, 0], [0, 1, 0]), red)
  assert.deepEqual(inside([0, 2.1, 0], [0, 1, 0]), blue)
  const band = creatureColor({ kind: 'when', test: { place: { axis: 'y', near: 1, within: 0.1 } }, then: red, else: 'own' }, blue)
  assert.deepEqual(band([0, 1.05, 0], [0, 1, 0]), red)
  assert.deepEqual(band([0, 1.15, 0], [0, 1, 0]), blue)
  const shine = creatureColor({ kind: 'shine', over: blue, way: [0, 1, 0], power: 2, much: 0.5, color: red }, [0, 0, 0])
  assert.deepEqual(shine([0, 0, 0], [0, 1, 0]), [0.5, 0, 0.5])
  assert.deepEqual(shine([0, 0, 0], [0, -1, 0]), blue)
  const blend = creatureColor({ kind: 'blend', a: red, over: blue, by: { axis: 'y' }, from: 0, to: 1 }, [0, 0, 0])
  assert.deepEqual(blend([0, 0, 0], [0, 0.25, 0]), [0.75, 0, 0.25])
  const eased = creatureColor({ kind: 'blend', a: red, over: blue, by: { way: [0, 1, 0] }, from: 0, to: 1, smooth: true }, [0, 0, 0])
  assert.deepEqual(eased([0, 0, 0], [0, 0.5, 0]), [0.5, 0, 0.5])
  // every dot is at a grid point and no wider than its radius
  const dots = creatureColor({ kind: 'dots', cell: 1, above: 0, r: 0.2, color: red, over: blue }, [0, 0, 0])
  assert.deepEqual(dots([3.1, 0, 0], [0, 1, 0]), red)
  assert.deepEqual(dots([3.5, 0, 0], [0, 1, 0]), blue)
  // around changes nothing for the cutter, which has each blob's own facing
  const around = creatureColor({ kind: 'around', at: [0, 0, 0], r: [1, 1, 1], paint: { kind: 'when', test: { facing: { axis: 'y', above: 0 } }, then: red, else: blue } }, [0, 0, 0])
  assert.deepEqual(around([0, -1, 0], [0, 1, 0]), red)
})

test('paints follow their blobs through joins, cuts and fur', () => {
  const a = { of: Uint16Array.from([1, 0, 1]), sources: [{ paint: 'own' as const }] }
  const b = { of: Uint16Array.from([0, 1]), sources: [{ paint: [1, 0, 0] as const }] }
  const j = joinPainted(a, 3, b, 2)!
  assert.deepEqual([...j.of], [1, 0, 1, 0, 2])
  assert.equal(j.sources.length, 2)
  assert.deepEqual([...joinPainted(undefined, 2, b, 2)!.of], [0, 0, 0, 1])
  assert.equal(joinPainted(undefined, 2, undefined, 2), undefined)
  assert.deepEqual([...keptPainted(a, [2, 1])!.of], [1, 0])
  assert.deepEqual([...grownPainted(a, 5)!.of], [1, 0, 1, 0, 0])
})
