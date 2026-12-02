import type { PixelStage } from '../../splat-engine/pixel/index.ts'
import { browserDeflate, startApng } from '../../splat-core/apng.ts'
import { loopTimes } from './exportLoop.ts'
import { startVideo } from './video.ts'

/**
 * Export from the new pixel renderer's stage: a frame as a PNG, a whole loop as an MP4 or an animated PNG. The stage
 * draws a moment on demand (`frame(t)`) and its canvas is copied in that same moment, before the browser clears it.
 * The picture is the art without the one pixel of border the stage keeps for sliding the view, each art pixel made a
 * whole number of pixels so nothing is smoothed; under a screen style (dots, characters, stitches) the canvas is
 * already as fine as the screen and is copied as it is.
 */
export interface NextExportChoice { kind: 'mp4' | 'png'; fps: number; side: number }

/** The canvas's picture now, cropped and enlarged so its long side is about `side` (never smoothed, never shrunk). */
export function pictureOf(stage: PixelStage, canvas: HTMLCanvasElement, side: number, even = false): HTMLCanvasElement {
  // the border is one art pixel, which under a screen is several of the canvas's
  const k = Math.max(1, Math.round(canvas.width / Math.max(1, stage.info.art[0])))
  let w = canvas.width - 2 * k, h = canvas.height - 2 * k
  const n = Math.max(1, Math.floor(side / Math.max(w, h)))
  if (even && n % 2) { w -= w % 2; h -= h % 2 }
  const out = document.createElement('canvas')
  out.width = w * n; out.height = h * n
  const ctx = out.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingEnabled = false
  ctx.fillStyle = '#000'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.drawImage(canvas, k, k, w, h, 0, 0, out.width, out.height)
  return out
}

/** Hands a file to the visitor. */
export function download(bytes: Uint8Array | Blob, name: string, type: string) {
  const url = URL.createObjectURL(bytes instanceof Blob ? bytes : new Blob([bytes as BlobPart], { type }))
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.append(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** The frame on show as a PNG. */
export async function frameOf(stage: PixelStage, canvas: HTMLCanvasElement, t: number, side: number): Promise<Blob> {
  stage.frame(t)
  const pic = pictureOf(stage, canvas, side)
  return new Promise((done, fail) => pic.toBlob((b) => (b ? done(b) : fail(new Error('the picture could not be saved'))), 'image/png'))
}

/**
 * One whole loop, a frame at a time: every moment drawn on demand, so the file joins where it ends. The water is
 * moved on by a frame's time between frames (it is stepped by the clock, not posed, so its own ripples do not join).
 * `going` is told how far along it is and may stop it by answering false.
 */
export async function loopOf(stage: PixelStage, canvas: HTMLCanvasElement, loop: number, choice: NextExportChoice, going: (share: number) => boolean): Promise<Uint8Array | undefined> {
  const times = loopTimes(loop, choice.fps), mp4 = choice.kind === 'mp4'
  stage.frame(times[0])
  const first = pictureOf(stage, canvas, choice.side, mp4)
  const video = mp4 ? await startVideo(first.width, first.height, choice.fps) : undefined
  const apng = mp4 ? undefined : startApng(first.width, first.height, times.length, choice.fps, browserDeflate)
  for (let i = 0; i < times.length; i++) {
    if (i) stage.stepWater(loop / times.length)
    stage.frame(times[i])
    const pic = pictureOf(stage, canvas, choice.side, mp4)
    if (pic.width !== first.width || pic.height !== first.height) throw new Error('the view changed size while it was exported')
    if (video) await video.add(pic)
    else await apng!.add({ width: pic.width, height: pic.height, data: pic.getContext('2d')!.getImageData(0, 0, pic.width, pic.height).data })
    if (!going((i + 1) / times.length)) return undefined
    // the page gets a turn, so its progress line moves
    await new Promise((r) => setTimeout(r, 0))
  }
  return video ? video.finish() : apng!.finish()
}

/**
 * A flight along a camera path, `seconds` long: before each frame `view(u)` sets the stage's view for `u` of the way
 * along (0 to 1), and the scene plays on from `from` as the camera flies. `going` is told how far along it is and may
 * stop it by answering false.
 */
export async function flightOf(stage: PixelStage, canvas: HTMLCanvasElement, seconds: number, from: number, choice: NextExportChoice, view: (u: number) => void, going: (share: number) => boolean): Promise<Uint8Array | undefined> {
  const n = Math.max(2, Math.round(seconds * choice.fps) + 1), mp4 = choice.kind === 'mp4'
  const at = (i: number) => { view(i / (n - 1)); stage.frame(from + i / choice.fps) }
  at(0)
  const first = pictureOf(stage, canvas, choice.side, mp4)
  const video = mp4 ? await startVideo(first.width, first.height, choice.fps) : undefined
  const apng = mp4 ? undefined : startApng(first.width, first.height, n, choice.fps, browserDeflate)
  for (let i = 0; i < n; i++) {
    if (i) { stage.stepWater(1 / choice.fps); at(i) }
    const pic = pictureOf(stage, canvas, choice.side, mp4)
    if (pic.width !== first.width || pic.height !== first.height) throw new Error('the view changed size while it was exported')
    if (video) await video.add(pic)
    else await apng!.add({ width: pic.width, height: pic.height, data: pic.getContext('2d')!.getImageData(0, 0, pic.width, pic.height).data })
    if (!going((i + 1) / n)) return undefined
    await new Promise((r) => setTimeout(r, 0))
  }
  return video ? video.finish() : apng!.finish()
}
