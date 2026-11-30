import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fitInto, readGradient, recordName, recordSize } from './record.ts'

test('a view is fitted whole into the video and centered', () => {
  const view = { x: 100, y: 50, w: 800, h: 600 }
  assert.deepEqual(fitInto(view, view, 1600, 1200), { x: 0, y: 0, w: 1600, h: 1200 })
  // a canvas in the right half
  assert.deepEqual(fitInto(view, { x: 500, y: 50, w: 400, h: 600 }, 1600, 1200), { x: 800, y: 0, w: 800, h: 1200 })
  // the view went wide (full screen): bars above and below, nothing stretched
  const wide = fitInto({ x: 0, y: 0, w: 1600, h: 600 }, { x: 0, y: 0, w: 1600, h: 600 }, 1600, 1200)
  assert.deepEqual(wide, { x: 0, y: 300, w: 1600, h: 600 })
})

test('the video has even sides, the screen\'s own pixels, and a long side of at most 1920', () => {
  assert.deepEqual(recordSize(800, 600, 2), [1600, 1200])
  assert.deepEqual(recordSize(801, 601, 1), [802, 602])
  assert.deepEqual(recordSize(1400, 1050, 2), [1920, 1440])
  assert.deepEqual(recordSize(390, 380, 3), [1170, 1140])
})

test('a gradient is read as the browser reports it', () => {
  assert.deepEqual(readGradient('linear-gradient(rgb(10, 15, 30), rgb(31, 45, 85))'), { angle: 180, stops: [{ color: 'rgb(10, 15, 30)', at: 0 }, { color: 'rgb(31, 45, 85)', at: 1 }] })
  const g = readGradient('linear-gradient(to top, rgb(1, 2, 3) 10%, rgba(4, 5, 6, 0.5), rgb(7, 8, 9), rgb(0, 0, 0) 70%)')!
  assert.equal(g.angle, 0)
  assert.deepEqual(g.stops.map((s) => Math.round(s.at * 100)), [10, 30, 50, 70])
  assert.equal(g.stops[1].color, 'rgba(4, 5, 6, 0.5)')
  assert.equal(readGradient('linear-gradient(45deg, red, blue)')!.angle, 45)
  assert.equal(readGradient('url("a.png")'), undefined)
  assert.equal(readGradient('radial-gradient(red, blue)'), undefined)
  assert.equal(readGradient('linear-gradient(to top left, red, blue)'), undefined)
})

test('a recording is named for its page and the moment', () => {
  assert.equal(recordName('/experiments/seasonal-bouquets/', new Date(2026, 10, 19, 9, 5, 7), 'mp4'), 'blobscape-seasonal-bouquets-20261119-090507.mp4')
  assert.equal(recordName('/', new Date(2026, 0, 2, 3, 4, 5), 'webm'), 'blobscape-blobscape-20260102-030405.webm')
})

test('a view a fraction of a pixel off the video\'s shape still fills it', () => {
  const view = { x: 0, y: 0, w: 818.4, h: 613.8 }
  assert.deepEqual(fitInto(view, view, 818, 614), { x: 0, y: 0, w: 818, h: 614 })
})

test('a radial gradient, stops in pixels and text shadows are read as the browser reports them', async () => {
  const { placeStops, radialReach, readRadial, readShadows, splitTop } = await import('./record.ts')
  const image = 'radial-gradient(circle at 18% 12%, rgb(255, 247, 176) 0px, rgb(255, 247, 176) 6%, rgba(0, 0, 0, 0) 7%), radial-gradient(circle at 1px 1px, rgba(255, 255, 255, 0.35) 2px, rgba(0, 0, 0, 0) 2.5px), linear-gradient(rgb(92, 200, 255) 0%, rgb(155, 231, 255) 45%, rgb(185, 245, 196) 100%)'
  const layers = splitTop(image)
  assert.equal(layers.length, 3)
  const sun = readRadial(layers[0])!
  assert.equal(sun.circle, true)
  assert.deepEqual(sun.at, { x: { v: 18, unit: '%' }, y: { v: 12, unit: '%' } })
  // farthest corner of a 100 by 50 box from (18, 6): the bottom right
  assert.ok(Math.abs(radialReach(sun, 100, 50, 18, 6)[0] - Math.hypot(82, 44)) < 1e-9)
  const dots = readRadial(layers[1])!
  assert.deepEqual(placeStops(dots.parts, 10)!.map((s) => s.at), [0.2, 0.25])
  assert.deepEqual(readRadial('radial-gradient(red, blue)')!.parts, ['red', 'blue'])
  assert.equal(readRadial('radial-gradient(ellipse 20px 10px at center, red, blue)')!.circle, false)
  assert.equal(readRadial('linear-gradient(red, blue)'), undefined)
  // two places on one stop, and a stop never before the one before it
  assert.deepEqual(placeStops(['red 10% 20%', 'blue 5%'])!.map((s) => s.at), [0.1, 0.2, 0.2])
  assert.deepEqual(readShadows('rgb(58, 28, 90) 0px 2px 0px, rgb(58, 28, 90) -2px 0px 0px'), [{ color: 'rgb(58, 28, 90)', x: 0, y: 2 }, { color: 'rgb(58, 28, 90)', x: -2, y: 0 }])
  assert.deepEqual(readShadows('none'), [])
})

test('a fade to transparent keeps its color, as CSS blends it', async () => {
  const { canvasStops } = await import('./record.ts')
  assert.deepEqual(canvasStops([{ color: 'rgb(255, 247, 176)', at: 0.06 }, { color: 'rgba(0, 0, 0, 0)', at: 0.07 }]).map((s) => s.color), ['rgb(255, 247, 176)', 'rgba(255, 247, 176, 0)'])
  assert.deepEqual(canvasStops([{ color: 'rgba(0, 0, 0, 0.5)', at: 0 }, { color: 'red', at: 1 }]).map((s) => s.color), ['rgba(0, 0, 0, 0.5)', 'red'])
})
