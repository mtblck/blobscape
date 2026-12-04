import { test } from 'node:test'
import assert from 'node:assert/strict'
import { BAKED_MAGIC, inMortonOrder, packPixelScene, shuffled, unpackPixelScene, unshuffled } from './bake.ts'
import type { PixelScene } from './cut.ts'
import { SURFEL_FLOATS } from './surfels.ts'

/** A small made-up cut: numbers that tell every surfel and every float apart. */
function cut(count: number, solid = count): PixelScene {
  const data = new Float32Array(count * SURFEL_FLOATS)
  for (let i = 0; i < count; i++) {
    // middles scattered through the scene by a hash, the rest of the record told apart by its number
    for (let k = 0; k < 3; k++) data[i * SURFEL_FLOATS + k] = (((i * 2654435761 + k * 40503) >>> 0) / 2 ** 32) * 2 - 1
    for (let k = 3; k < SURFEL_FLOATS; k++) data[i * SURFEL_FLOATS + k] = i + k / 100
  }
  return {
    count, solid, data, reach: 1.5, spacing: 0.017, seconds: 0.25, windows: [],
    bones: [{ name: 'root', parent: -1, head: [0, 0, 0] }],
    field: { size: [2, 2, 2], cells: new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]) },
  } as unknown as PixelScene
}

test('bytes shuffled a plane at a time come back as they were, with a part record left over', () => {
  const bytes = Uint8Array.from({ length: 37 }, (_, i) => (i * 31) & 255)
  for (const stride of [1, 4, 8, 64]) assert.deepEqual(unshuffled(shuffled(bytes, stride), stride), bytes)
  assert.deepEqual([...shuffled(Uint8Array.of(1, 2, 3, 4, 5, 6, 7), 3)], [1, 4, 2, 5, 3, 6, 7])
})

test('a packed cut reads back number for number', async () => {
  const scene = cut(500, 420)
  const file = await packPixelScene(scene)
  assert.equal(new TextDecoder().decode(file.subarray(0, BAKED_MAGIC.length)), BAKED_MAGIC)
  const back = await unpackPixelScene(file)
  assert.deepEqual(back.data, scene.data)
  assert.equal(back.data.byteOffset, 0)
  const rest = (s: PixelScene) => JSON.stringify({ ...s, data: 0 }, (_, v) => (ArrayBuffer.isView(v) ? [v.constructor.name, ...(v as unknown as number[])] : v))
  assert.equal(rest(back), rest(scene))
})

test('bytes that are not a baked cut, or are cut short, are refused', async () => {
  const file = await packPixelScene(cut(50))
  await assert.rejects(unpackPixelScene(new Uint8Array(4)), /not a baked cut/)
  await assert.rejects(unpackPixelScene(Uint8Array.from(file, (b, i) => (i === 4 ? 57 : b))), /not a baked cut/)
  await assert.rejects(unpackPixelScene(file.subarray(0, BAKED_MAGIC.length + 10)), /cut short/)
  await assert.rejects(unpackPixelScene(file.subarray(0, file.length - 40)))
})

test('Morton order keeps every surfel, solid before glass, and is the same each time', () => {
  const scene = cut(300, 200)
  const a = inMortonOrder(scene), b = inMortonOrder(scene)
  assert.deepEqual(a.data, b.data)
  assert.equal(a.count, 300)
  // each record is told by its fourth float: i + 0.03
  const ids = (s: PixelScene, from: number, to: number) => Array.from({ length: to - from }, (_, i) => Math.round(s.data[(from + i) * SURFEL_FLOATS + 3] - 0.03))
  assert.deepEqual(ids(a, 0, 200).sort((x, y) => x - y), ids(scene, 0, 200))
  assert.deepEqual(ids(a, 200, 300).sort((x, y) => x - y), ids(scene, 200, 300))
  assert.notDeepEqual(ids(a, 0, 200), ids(scene, 0, 200))
  // neighbors in the table are nearer one another than in the scattered cut
  const hop = (s: PixelScene) => { let sum = 0; for (let i = 1; i < 200; i++) sum += Math.hypot(...[0, 1, 2].map((k) => s.data[i * SURFEL_FLOATS + k] - s.data[(i - 1) * SURFEL_FLOATS + k])); return sum }
  assert.ok(hop(a) < hop(scene) * 0.5)
  const skinned = { ...scene, skin: new Float32Array(300 * 16) } as PixelScene
  assert.equal(inMortonOrder(skinned), skinned)
})
