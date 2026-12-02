import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ScenePlayer, type PlayerFrame, type PlayerHost } from '../../splat-engine/scenePlayer.ts'
import { underSky } from '../../splat-engine/playedScene.ts'
import { skyState } from '../../splat-engine/skyRecipes.ts'
import type { Actor } from '../../splat-engine/engine.ts'
import { DIORAMAS } from './scenes.ts'

// The player on two of the site's scenes, cut far coarser than the page cuts them: the campfire (a fire, the shared
// sky, lamps) and the koi pond (water, things that float and swim).
const clear = skyState()
const frame = (over: Partial<PlayerFrame> = {}): PlayerFrame => ({ sky: clear, target: clear, eye: [0, 2, 6], wall: 100, glow: 1, held: true, offscreen: true, ...over })
function host() {
  const reshaped: Actor[] = [], lights: number[] = []
  const h: PlayerHost = { reshape: (a) => { reshaped.push(a) }, setLights: (l) => { lights.push(l.length) } }
  return { h, reshaped, lights }
}

test('the campfire plays: its fire is drawn beside it, lights are set once a frame, and the loop joins', () => {
  const d = DIORAMAS.find((x) => x.id === 'campfire')!
  const built = d.make(0.07)
  const p = new ScenePlayer(d, built)
  assert.ok(p.fire && p.extras.includes(p.fire.actor))
  // a scene with clouds of its own has the weather's actors whatever the weather
  assert.equal(!!p.weather, !!d.heavens?.clouds)
  const { h, reshaped, lights } = host(), sk = built.skeleton
  p.frame(sk, 0, frame(), h)
  const first = sk.matrix.slice()
  assert.equal(lights.length, 1)
  assert.ok(lights[0] > 0 && reshaped.includes(p.fire.actor))
  p.frame(sk, d.loop / 3, frame(), h)
  let moved = 0
  for (let i = 0; i < first.length; i++) moved = Math.max(moved, Math.abs(sk.matrix[i] - first[i]))
  assert.ok(moved > 1e-3, 'something moves through the loop')
  p.frame(sk, d.loop, frame(), h)
  for (let i = 0; i < first.length; i++) if (Math.abs(sk.matrix[i] - first[i]) > 1e-4) assert.fail(`bone ${Math.floor(i / 16)} does not come back at the loop's end`)
})

test('the koi pond plays under weather: the water rings with the rain, snow lies by the frame\'s say, and the dressed scene\'s light is the one set', () => {
  const d = DIORAMAS.find((x) => x.id === 'koi')!
  const built = d.make(0.07)
  const snow = skyState('heavy-snow')
  const dressed = underSky(d, () => snow, true)
  const p = new ScenePlayer(d, built, { dressed, weather: true, overhead: false })
  assert.ok(p.water && p.weather)
  assert.deepEqual(p.extras.slice(0, 1), [p.water.surface])
  const seen: (number | readonly number[])[] = []
  const h: PlayerHost = { reshape: () => {}, setLights: (_, ambient) => { seen.push(ambient) } }
  p.frame(built.skeleton, 1, frame({ sky: snow, target: snow, held: false, pile: 1 }), h)
  assert.equal(p.water.waves, snow.wind)
  // under heavy snow the light from all round is less than the scene's own
  const own = d.ambientAt?.(1) ?? d.ambient ?? 1, under = seen[0] as readonly number[]
  assert.ok(Array.isArray(under) && under[0] < (typeof own === 'number' ? own : own[0]))
  // the water's surface is shaped for an eye without throwing, and sent up
  let sent = 0
  p.wet(1, [0, 2, 6], { reshape: () => { sent++ }, setLights: () => {} })
  assert.ok(sent >= 1)
})

test('the sky reaches a scene by its setting: nothing falls on the sea bed or in a cave, whatever is asked for', () => {
  const storm = skyState('thunderstorm')
  for (const [id, kind] of [['reef', 'underwater'], ['dragon', 'enclosed']] as const) {
    const d = DIORAMAS.find((x) => x.id === id)!
    assert.equal(d.exposure?.kind, kind)
    const built = d.make(0.09)
    const p = new ScenePlayer(d, built, { weather: true, skyEffect: 'aurora', dressed: underSky(d, () => storm) })
    assert.equal(p.weather, undefined, `${id} has no rain, snow or clouds`)
    assert.equal(p.effect, undefined, `${id} has no sky effect`)
    // and no wind stirs it: the pose under a storm is the pose under a clear sky
    const { h } = host(), sk = built.skeleton
    p.frame(sk, 3, frame({ sky: storm, target: storm }), h)
    const stormy = sk.matrix.slice()
    p.frame(sk, 3, frame(), h)
    for (let i = 0; i < stormy.length; i++) if (Math.abs(sk.matrix[i] - stormy[i]) > 1e-6) assert.fail(`${id}: bone ${Math.floor(i / 16)} is moved by the wind`)
  }
  // the reef can still be set in a time of day and under weather (its light dims); the cave in neither
  assert.ok(DIORAMAS.find((x) => x.id === 'reef')!.timed && DIORAMAS.find((x) => x.id === 'reef')!.exposure!.weather)
  assert.ok(!DIORAMAS.find((x) => x.id === 'dragon')!.timed && DIORAMAS.find((x) => x.id === 'dragon')!.space)
  // a room with a window keeps weather, outside the window only
  assert.equal(DIORAMAS.find((x) => x.id === 'living-room')!.exposure!.falls, 'outdoors')
})

test('seen from a room with a window, the wind blows only what stands outside it, and a sky effect is over it as over any scene', () => {
  const d = DIORAMAS.find((x) => x.id === 'living-room')!, gale = skyState('thunderstorm', undefined, 'gale'), sq = d.outdoors!
  const built = d.make(0.12)
  const p = new ScenePlayer(d, built, { weather: true, skyEffect: 'aurora' })
  assert.ok(p.weather && p.effect)
  const { h } = host(), sk = built.skeleton
  p.frame(sk, 2, frame({ sky: gale, target: gale }), h)
  const blown = { r: sk.rotation.slice(), o: sk.offset.slice() }
  p.frame(sk, 2, frame(), h)
  let indoors = 0
  sk.bones.forEach((b, i) => {
    if (Math.abs(b.head[0] - sq.at[0]) <= sq.half && Math.abs(b.head[2] - sq.at[1]) <= sq.half) return
    indoors++
    for (let k = 0; k < 4; k++) if (Math.abs(sk.rotation[i * 4 + k] - blown.r[i * 4 + k]) > 1e-6) assert.fail(`${b.name}, indoors, is turned by the wind`)
    for (let k = 0; k < 3; k++) if (Math.abs(sk.offset[i * 3 + k] - blown.o[i * 3 + k]) > 1e-6) assert.fail(`${b.name}, indoors, is moved by the wind`)
  })
  assert.ok(indoors > 5)
})
