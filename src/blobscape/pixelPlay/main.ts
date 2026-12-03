// A dev-only test page (/dev/pixel-play/): the package README's example of the pixel entry, as written, on a small scene
// with a fire and water, with buttons to change the sky and the style. It imports the pixel entry alone, as a package user would.
import { PixelStage, ScenePlay, cutPixelScene, pixelStyle, playableScene, type ScenePlaySky } from '../../splat-engine/pixel/index.ts'
import { PLAY_SCENE } from './scene.ts'

const params = new URLSearchParams(location.search)
const offscreen = params.has('offscreen')
const view = document.getElementById('view')!
const status = document.getElementById('status')!
const buttons = document.getElementById('buttons')!

const canvas = document.createElement('canvas')
view.append(canvas)

const time = params.get('time') === 'day' ? undefined : 'night'
const scene = playableScene(PLAY_SCENE, { time })
const t0 = performance.now()
const cut = cutPixelScene(scene.source, { spacing: Number(params.get('spacing')) || 0.017 })
const cutMs = performance.now() - t0

const stage = new PixelStage(canvas)
const errors: string[] = []
stage.onError = (message) => { errors.push(message); status.textContent = message }
stage.setStyle(pixelStyle(params.get('style') ?? 'pixel'))
stage.setLook({ size: 3 })
const play = new ScenePlay(stage, scene, { weather: 'light-rain', wind: 'breeze', offscreen })
play.show(cut)
if (!offscreen) stage.play()
status.textContent = `Cut in ${Math.round(cutMs)} ms: ${cut.count} surfels.`

const skies: Record<string, ScenePlaySky> = {
  clear: {},
  'light rain': { weather: 'light-rain', wind: 'breeze' },
  thunderstorm: { weather: 'thunderstorm', wind: 'gale' },
  snow: { weather: 'heavy-snow' },
  aurora: { skyEffect: 'aurora' },
}
for (const [name, sky] of Object.entries(skies)) {
  const b = document.createElement('button')
  b.textContent = name
  b.dataset.testid = `play-${name.replace(' ', '-')}`
  b.onclick = () => play.setSky(sky)
  buttons.append(b)
}
for (const id of ['pixel', 'cel', 'engraving', 'halftone']) {
  const b = document.createElement('button')
  b.textContent = `style: ${id}`
  b.onclick = () => play.setStyle(pixelStyle(id))
  buttons.append(b)
}

/** For checks: the stage, the play, and the sky and style by name. */
;(window as unknown as { __play: unknown }).__play = {
  stage, play, scene, cut, errors, skies,
  setSky: (name: string) => play.setSky(skies[name]),
  setStyle: (id: string) => play.setStyle(pixelStyle(id)),
}
