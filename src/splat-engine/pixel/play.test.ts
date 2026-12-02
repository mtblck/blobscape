import { test } from 'node:test'
import assert from 'node:assert/strict'
import type { SceneDoc } from '../sceneDoc.ts'
import { Skeleton } from '../rig.ts'
import { ScenePlay, backdropOf, pixelPlayerFor, pixelView, playableScene, sunAngles } from './play.ts'
import { SkyEase, skyState } from '../skyRecipes.ts'
import type { PixelScene } from './cut.ts'
import type { PixelStage } from './stage.ts'

// a small night camp: turf, a fire with its light, and a short loop so the fire's loop plays quickly
const CAMP: SceneDoc = {
  name: 'Camp',
  loop: 4,
  palette: ['#0a0f1e', '#1f2d55', '#1b3a2a', '#4a8048', '#6e4a2e', '#f59a2a', '#ffd166'],
  sky: ['#0a0f1e', '#1f2d55'],
  camera: { target: [0, 0.2, 0], distance: 3, azimuth: 20, elevation: 20 },
  parts: [{ shape: { kind: 'cylinder', at: [0, -0.2, 0], height: 0.2, r: 1 }, paint: '#4a8048' }],
  fires: [{ at: [0, 0.02, 0], r: 0.12, height: 0.5, lit: 'dark' }],
  lights: [{ at: [0, 0.3, 0], color: '#f59a2a', strength: 2, range: 1.5, lit: 'dark', fire: 0 }],
}

/** A stand-in for a stage: what the players hand it, kept. */
function fakeStage() {
  const got = { clouds: [] as unknown[], falling: [] as unknown[], lights: [] as { lights: unknown[]; ambient: unknown }[], players: 0, extras: [] as unknown[][], scenes: 0, light: {} as object }
  const stage = {
    view: { target: [0, 0.2, 0], azimuth: 20, elevation: 20, zoom: 1 },
    info: { unit: 0.01 },
    setHaze() {}, setAurora() {}, setMeteors() {}, setWaterField() {}, reshape() {}, invalidate() {},
    setClouds(c: unknown) { got.clouds.push(c) },
    setFalling(f: unknown) { got.falling.push(f) },
    setLights(lights: unknown[], ambient: unknown) { got.lights.push({ lights, ambient }) },
    setScene() { got.scenes++ },
    setPlayer() { got.players++ },
    setExtras(a: unknown[]) { got.extras.push(a) },
    setLight(l: object) { got.light = l },
  }
  return { stage: stage as unknown as PixelStage, got }
}

test("a scene's starting view on the pixel stage shows what the engine's own camera shows there", () => {
  const v = pixelView({ target: [1, 2, 3], distance: 4, azimuth: 30, elevation: 10 })
  assert.deepEqual(v.target, [1, 2, 3])
  assert.ok(Math.abs(v.height - 2 * 4 * Math.tan((20 * Math.PI) / 180)) < 1e-9)
})

test('a backdrop is sRGB 0 to 1 from either scale, and a way to the sun is a turn and a height', () => {
  assert.deepEqual(backdropOf([[255, 0, 51], [0.5, 0.5, 0.5]]), [[1, 0, 0.2], [0.5, 0.5, 0.5]])
  const s = sunAngles([0, 1, 1])
  assert.ok(Math.abs(s.sunTurn) < 1e-9 && Math.abs(s.sunHeight - 45) < 1e-9)
  assert.ok(Math.abs(sunAngles([1, 0, 0]).sunTurn - 90) < 1e-9)
})

test('a scene set at night has its fire lit and a night sky; by day the fire waits for the dark', () => {
  const night = playableScene(CAMP, { time: 'night' })
  assert.equal(night.compiled.fires.length, 1)
  assert.ok(night.played.fire, 'a lit fire plays')
  assert.deepEqual(night.played.views[0].orbit, night.compiled.orbit)
  assert.ok(night.played.ambient, 'a time of day dims the scene')
  const day = playableScene(CAMP, { time: 'afternoon' })
  assert.equal(day.compiled.fires.length, 0)
  assert.equal(day.played.fire, undefined)
  assert.notDeepEqual(day.played.sky, night.played.sky)
})

test('a played scene hands the stage its fire, the clouds, the rain and the fire\'s light each frame', () => {
  const scene = playableScene(CAMP, { time: 'night' })
  const bones = scene.source.make(0.08).skeleton.bones
  const { stage, got } = fakeStage()
  const ease = new SkyEase()
  ease.set(skyState('light-rain'), Infinity)
  const p = pixelPlayerFor(stage, scene.played, bones, { sky: ease, weather: true, offscreen: true })
  assert.ok(p.scenePlayer.fire && p.scenePlayer.extras.includes(p.scenePlayer.fire.actor), 'the fire is among the loose things')
  assert.ok(p.scenePlayer.weather, 'the weather plays')
  const sk = new Skeleton(bones)
  for (const t of [0, 1, 2]) p.player.pose(sk, t)
  assert.ok(got.clouds.some((c) => c), 'clouds were handed over')
  assert.ok(got.falling.some((f) => f && (f as { rain: number }).rain > 0), 'rain was handed over')
  assert.ok(got.lights.at(-1)!.lights.length >= 1, "the fire's light")
  // the backdrop is the sky of the moment, grayed under the rain
  assert.notDeepEqual(p.player.sky, backdropOf(scene.played.sky))
})

test('a scene play makes its players again only when the weather comes or goes, and keeps what a room lets through', () => {
  const scene = playableScene(CAMP, { time: 'night' })
  const bones = scene.source.make(0.08).skeleton.bones
  const { stage, got } = fakeStage()
  const play = new ScenePlay(stage, scene, { weather: 'rain', offscreen: true })
  play.show({ bones } as unknown as PixelScene)
  assert.equal(got.scenes, 1)
  assert.ok(play.scenePlayer?.weather)
  assert.equal((got.light as { sunTurn?: number }).sunTurn, scene.light.sunTurn)
  // rain to snow: the same players, the sky eased
  play.setSky({ weather: 'snow' })
  assert.equal(got.players, 0)
  assert.equal(play.target.snow > 0, true)
  // to a clear sky: made again, with no weather among the loose things
  play.setSky({})
  assert.equal(got.players, 1)
  assert.equal(play.scenePlayer?.weather, undefined)
  // a room shut in lets no weather in, whatever is asked
  const room = playableScene({ ...CAMP, setting: 'enclosed' }, { time: 'night' })
  const shut = new ScenePlay(fakeStage().stage, room, { weather: 'thunderstorm' })
  assert.equal(shut.target.rain, 0)
})

test("a style put on through a scene play keeps the scene's sun, under the style's own light", () => {
  const scene = playableScene(CAMP, { time: 'night' })
  const bones = scene.source.make(0.08).skeleton.bones
  const { stage, got } = fakeStage()
  const styles: unknown[] = []
  Object.assign(stage, { setStyle(s: unknown) { styles.push(s) } })
  const play = new ScenePlay(stage, scene, { offscreen: true })
  play.show({ bones } as unknown as PixelScene)
  play.setStyle({ id: 'x', label: 'X', about: '', light: { skyLight: 0.9, steps: 3 } })
  assert.equal(styles.length, 1)
  const l = got.light as { sunTurn?: number; sunHeight?: number; skyLight?: number; steps?: number }
  assert.equal(l.sunTurn, scene.light.sunTurn)
  assert.equal(l.sunHeight, scene.light.sunHeight)
  assert.equal(l.skyLight, 0.9, "the style's own light wins over the scene's shade")
  assert.equal(l.steps, 3)
  // a cut shown again keeps the style's light
  play.show({ bones } as unknown as PixelScene, true)
  assert.equal((got.light as { skyLight?: number }).skyLight, 0.9)
  // a style with no light worked out is left so
  got.light = { untouched: true }
  play.setStyle({ id: 'y', label: 'Y', about: '', light: null })
  assert.deepEqual(got.light, { untouched: true })
})
