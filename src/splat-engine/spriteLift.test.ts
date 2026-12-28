import test from 'node:test'
import assert from 'node:assert/strict'
import { artPixels, checkRecipe, edgeDistance, liftPose, liftSprite, spriteMask, spriteParts, type LiftRecipe, type SpriteImage } from './spriteLift.ts'
import { readRiggedGlb, writeRiggedGlb } from './glb.ts'
import { Skeleton } from './rig.ts'

// a 16 by 10 sprite on blue: a dark outline round a red body (x 2 to 11) with a green tail sheet (x 12 to 14) and a white eye
const BLUE = [40, 60, 90], RED = [200, 40, 40], GREEN = [40, 200, 40], DARK = [10, 10, 10], WHITE = [250, 250, 250]
function sprite(): SpriteImage {
  const W = 16, H = 10, data = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let c = BLUE
    if (x >= 2 && x <= 14 && y >= 1 && y <= 8) c = x === 2 || y === 1 || y === 8 || x === 14 ? DARK : x >= 12 ? GREEN : RED
    if (x === 4 && y === 4) c = WHITE
    data.set([...c, 255], (y * W + x) * 4)
  }
  return { width: W, height: H, data }
}
const recipe = (): LiftRecipe => ({
  name: 'test fish', background: 'corner', height: 1,
  bones: [{ name: 'body', at: [7, 5] }, { name: 'tail', parent: 'body', at: [12, 5] }, { name: 'eye', parent: 'body', at: [4, 4] }, { name: 'eye.far', parent: 'body', at: [4, 4] }],
  parts: [
    { name: 'eye', shape: 'flat', thick: 0.3, over: true, region: [[[4, 4], [5, 4], [5, 5], [4, 5]]], bones: ['eye'] },
    { name: 'tail', shape: 'flat', thick: 0.4, region: [[[12, 0], [16, 0], [16, 10], [12, 10]]], bones: ['tail'] },
    { name: 'body', shape: 'round', thick: 3, bones: ['body', 'tail'] },
  ],
  moves: [{ name: 'swim', seconds: 1, tracks: [{ bone: 'tail', axis: 'y', degrees: 30 }] }],
})

test('a blown-up picture is read back at its own size', () => {
  const s = sprite(), K = 5
  const big = { width: s.width * K, height: s.height * K, data: new Uint8ClampedArray(s.width * s.height * K * K * 4) }
  for (let y = 0; y < big.height; y++) for (let x = 0; x < big.width; x++) for (let k = 0; k < 4; k++) big.data[(y * big.width + x) * 4 + k] = s.data[(Math.floor(y / K) * s.width + Math.floor(x / K)) * 4 + k]
  assert.deepEqual(Array.from(artPixels(big, s.width, s.height).data), Array.from(s.data))
})

test('the background is what joins the edge in the corner color, and the outline can be peeled', () => {
  const s = sprite()
  const kept = spriteMask(s, { background: 'corner' }), peeled = spriteMask(s, { background: 'corner', outline: 'drop' })
  assert.equal(kept.reduce((n, v) => n + v, 0), 13 * 8)
  assert.equal(peeled.reduce((n, v) => n + v, 0), 11 * 6)
})

test('parts take pixels in order, and a part that lies over another leaves that one whole under it', () => {
  const s = sprite(), r = recipe()
  const { owner, under } = spriteParts(s, spriteMask(s, r), r.parts)
  const eye = 4 * 16 + 4
  assert.equal(owner[eye], 0); assert.equal(under[eye], 2)
  assert.equal(owner[5 * 16 + 13], 1); assert.equal(owner[5 * 16 + 7], 2); assert.equal(owner[0], -1)
})

test('distance from the edge grows inward', () => {
  const on = new Uint8Array(49).fill(1), d = edgeDistance(on, 7, 7)
  assert.equal(d[0], 0.5); assert.equal(d[3 * 7 + 3], 3.5)
})

test('a lifted sprite has a front and a back, is thickest in its middle, and keeps the picture\'s colors', () => {
  const r = liftSprite(sprite(), recipe()), b = r.blobs
  let front = 0, back = 0, deepest = 0, mid = 0, rim = Infinity
  const colors = new Set<string>()
  for (let i = 0; i < b.count; i++) {
    const [x, y, z] = b.center.subarray(i * 3, i * 3 + 3)
    if (z > 1e-6) front++; else if (z < -1e-6) back++
    deepest = Math.max(deepest, Math.abs(z))
    if (Math.abs(x) < 0.2 && Math.abs(y - 0.5) < 0.1) mid = Math.max(mid, z)
    if (y > 0.9) rim = Math.min(rim, Math.abs(z))
    colors.add(Array.from(b.color.subarray(i * 3, i * 3 + 3), (c) => Math.round(c * 255)).join())
  }
  assert.equal(front, back)
  assert.ok(front > 100)
  // 8 pixels tall is 1 unit, and the body is 3 pixels thick each way at most, with the eye standing a little off it
  assert.ok(deepest <= 3 / 8 + 0.31 / 8 + 0.4 / 8 && mid > 2.5 / 8, `deepest ${deepest}, middle ${mid}`)
  assert.ok(rim < 1.5 / 8)
  for (const c of [RED, GREEN, DARK, WHITE]) assert.ok(colors.has(c.join()))
  assert.ok(!colors.has(BLUE.join()))
  // the body under the eye is filled in red, and the eye is on both sides, each on its own bone
  const eyes = [...Array(b.count).keys()].filter((i) => Math.round(b.color[i * 3 + 2] * 255) === 250)
  const bonesOf = new Set(eyes.map((i) => r.skeleton.bones[r.skin.joints[i * 4]].name))
  assert.deepEqual([...bonesOf].sort(), ['eye', 'eye.far'])
})

test('a part on a chain of bones is shared out between them', () => {
  const r = liftSprite(sprite(), recipe())
  let shared = 0
  for (let i = 0; i < r.blobs.count; i++) {
    const w = r.skin.weights.subarray(i * 4, i * 4 + 4)
    assert.ok(Math.abs(w[0] + w[1] + w[2] + w[3] - 1) < 1e-5)
    if (w[1] > 0.05) shared++
  }
  assert.ok(shared > 20)
})

test('moves loop, are recorded as clips, and the whole thing survives a .glb', () => {
  const rec = recipe(), r = liftSprite(sprite(), rec)
  const sk = new Skeleton(r.skeleton.bones), pose = liftPose(rec.moves[0])
  pose(sk, 0); const a = Array.from(sk.rotation)
  pose(sk, 0.25); const q = Array.from(sk.rotation)
  pose(sk, 1); const b = Array.from(sk.rotation)
  a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 1e-6))
  assert.ok(Math.abs(q[sk.index('tail') * 4 + 1] - Math.sin(Math.PI / 12)) < 1e-6)
  const back = readRiggedGlb(writeRiggedGlb(r))
  assert.equal(back.blobs.count, r.blobs.count)
  assert.deepEqual(back.clips.map((c) => c.name), ['swim'])
  assert.equal(back.skeleton.count, 4)
})

test('a recipe\'s mistakes are named', () => {
  const r = recipe()
  r.parts[2].bones = ['fin']; r.moves[0].tracks[0].times = 1.5; r.bones[1].parent = 'nobody'
  const bad = checkRecipe(r)
  assert.ok(bad.some((m) => /parts\[2\].bones: no bone fin/.test(m)))
  assert.ok(bad.some((m) => /whole number/.test(m)))
  assert.ok(bad.some((m) => /no bone nobody/.test(m)))
  assert.throws(() => liftSprite(sprite(), r))
})

test('a ball is a sphere that glows, an outline is filled from inside, and glow survives a file', () => {
  // a dark-edged green disc of radius 5 on a see-through ground
  const W = 13, H = 13, data = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const r = Math.hypot(x - 6, y - 6), i = (y * W + x) * 4
    if (r <= 5.5) { const edge = r > 4.5; data.set(edge ? [10, 20, 10, 255] : [90, 180, 40, 255], i) }
  }
  const made = liftSprite({ width: W, height: H, data }, {
    name: 'bulb', outline: 'fill', height: 1,
    bones: [{ name: 'root', at: [6.5, 6.5] }],
    parts: [{ name: 'bulb', shape: 'ball', thick: 1, glow: true, bones: ['root'] }],
    moves: [],
  })
  const b = made.blobs
  let deep = 0, dark = 0
  for (let i = 0; i < b.count; i++) {
    deep = Math.max(deep, Math.abs(b.center[i * 3 + 2]))
    if (Math.max(b.color[i * 3], b.color[i * 3 + 1], b.color[i * 3 + 2]) < 0.99) dark++
  }
  // as deep as it is wide: half a unit across 11 pixels, so about 0.5 each way
  assert.ok(deep > 0.4 && deep < 0.6, `half depth ${deep}`)
  assert.equal(dark, 0, 'every blob is at full strength, the outline too')
  assert.ok(made.glow && made.glow.every((g) => g === 255))
  const back = readRiggedGlb(writeRiggedGlb(made))
  assert.ok(back.glow && back.glow.length === b.count && back.glow[0] === 255)
})
