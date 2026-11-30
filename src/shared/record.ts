import { askRedraw, isDrawnTo, watchDraws } from '../splat-core/drawn.ts'

/**
 * Records a preview as a video: the Record button on every experiment's view (Workbench). Only what is drawn is
 * recorded: every canvas in the view, laid over the colors behind them (flat, or gradients in layers), as they stand
 * on the page. Buttons, hints and anything else that is HTML stay out, except what a page marks `data-record`. It records what happens while it runs (a turned view, a changed look, a new
 * season), each frame at its own time, so a slow moment is slow in the video and nothing speeds up.
 *
 * The file is an MP4 (the browser's own H.264 through WebCodecs, as the sandbox's camera path) where the browser
 * can make one, and otherwise whatever its MediaRecorder writes (WebM in most).
 */

/** Frames a second, at most: a frame is taken only when the page has drawn one. */
export const RECORD_FPS = 30
/** A recording stops by itself after this many seconds: the file is built in memory. */
export const RECORD_MOST = 180
/** The video's long side, at most, in pixels. */
const SIDE = 1920

export interface Box { x: number; y: number; w: number; h: number }

/** Where a box of the view lands in the video: the view fitted whole into `W` by `H` and centered (a view that changes shape mid-recording keeps its proportions). */
export function fitInto(view: Box, part: Box, W: number, H: number): Box {
  let kx = Math.min(W / view.w, H / view.h), ky = kx
  // the video's sides are whole even numbers, so a view of the same shape can miss an edge by a pixel: fill it
  if (Math.abs(W - view.w * kx) < 2 && Math.abs(H - view.h * ky) < 2) { kx = W / view.w; ky = H / view.h }
  const ox = (W - view.w * kx) / 2, oy = (H - view.h * ky) / 2
  return { x: ox + (part.x - view.x) * kx, y: oy + (part.y - view.y) * ky, w: part.w * kx, h: part.h * ky }
}

/** The video's size for a view `w` by `h` CSS pixels on a screen of `dpr` device pixels each: even numbers, the long side at most `side`. */
export function recordSize(w: number, h: number, dpr: number, side = SIDE): [number, number] {
  const k = Math.min(dpr, side / Math.max(w, h))
  return [Math.max(2, Math.round((w * k) / 2) * 2), Math.max(2, Math.round((h * k) / 2) * 2)]
}

/** Splits `text` on the commas outside brackets. */
export function splitTop(text: string): string[] {
  const parts: string[] = []
  let depth = 0, from = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === '(') depth++
    else if (c === ')') depth--
    else if (c === ',' && depth === 0) { parts.push(text.slice(from, i).trim()); from = i + 1 }
  }
  parts.push(text.slice(from).trim())
  return parts
}

export interface Stop { color: string; at: number }

/**
 * A gradient's color stops as the browser reports them, placed from 0 to 1 along a gradient line `length` CSS pixels
 * long (stops given in pixels need it). A stop with two places is two stops; stops with no place are spread evenly
 * between the ones that have one, and a stop never comes before the one before it. Undefined if one can't be read.
 */
export function placeStops(parts: string[], length = NaN): Stop[] | undefined {
  const stops: { color: string; at: number }[] = []
  for (const p of parts) {
    const places: number[] = []
    let rest = p.trim()
    for (;;) {
      const m = /\s(-?[\d.]+)(%|px)$/.exec(rest)
      if (!m) break
      places.unshift(m[2] === '%' ? Number(m[1]) / 100 : Number(m[1]) / length)
      rest = rest.slice(0, m.index).trim()
    }
    if (!rest || places.some((v) => Number.isNaN(v))) return
    if (!places.length) stops.push({ color: rest, at: NaN })
    for (const at of places) stops.push({ color: rest, at })
  }
  if (stops.length < 2) return
  if (Number.isNaN(stops[0].at)) stops[0].at = 0
  if (Number.isNaN(stops[stops.length - 1].at)) stops[stops.length - 1].at = 1
  for (let i = 1; i < stops.length - 1; i++) {
    if (!Number.isNaN(stops[i].at)) continue
    let j = i
    while (Number.isNaN(stops[j].at)) j++
    for (let k = i; k < j; k++) stops[k].at = stops[i - 1].at + ((stops[j].at - stops[i - 1].at) * (k - i + 1)) / (j - i + 1)
    i = j
  }
  for (let i = 1; i < stops.length; i++) stops[i].at = Math.max(stops[i].at, stops[i - 1].at)
  return stops.map((s) => ({ color: s.color, at: Math.min(1, Math.max(0, s.at)) }))
}

/**
 * Stops ready for a canvas gradient: a see-through stop takes its neighbor's color with no alpha, as CSS blends
 * gradients (premultiplied), or a fade to `transparent` would pass through a dark fringe (it is black with no alpha).
 */
export function canvasStops(stops: Stop[]): Stop[] {
  const rgba = (c: string) => /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/.exec(c)
  return stops.map((s, i) => {
    const m = rgba(s.color)
    if (!m || m[4] === undefined || Number(m[4]) > 0) return s
    // the nearest stop that shows, before or after
    for (let d = 1; d < stops.length; d++) {
      for (const j of [i - d, i + d]) {
        const n = j >= 0 && j < stops.length ? rgba(stops[j].color) : null
        if (n && (n[4] === undefined || Number(n[4]) > 0)) return { at: s.at, color: `rgba(${n[1]}, ${n[2]}, ${n[3]}, 0)` }
      }
    }
    return s
  })
}

/** A `linear-gradient(…)`'s angle in degrees (0 is up) and its stops as written, before they are placed. Undefined for anything else. */
function linearParts(image: string): { angle: number; parts: string[] } | undefined {
  const m = /^linear-gradient\((.*)\)$/s.exec(image.trim())
  if (!m) return
  const parts = splitTop(m[1])
  let angle = 180
  const first = parts[0]
  const deg = /^(-?[\d.]+)deg$/.exec(first)
  const SIDES: Record<string, number> = { 'to top': 0, 'to right': 90, 'to bottom': 180, 'to left': 270 }
  if (deg) { angle = Number(deg[1]); parts.shift() } else if (first in SIDES) { angle = SIDES[first]; parts.shift() } else if (first.startsWith('to ')) return
  return { angle, parts }
}

/** A `linear-gradient(…)` as the browser reports it (computed style): its angle in degrees and its colors with their places from 0 to 1. Undefined for anything else. */
export function readGradient(image: string, length = NaN): { angle: number; stops: Stop[] } | undefined {
  const l = linearParts(image)
  const stops = l && placeStops(l.parts, length)
  return l && stops && { angle: l.angle, stops }
}

export interface Radial {
  circle: boolean
  /** How far it reaches: a keyword, or radii in CSS pixels or shares of the box. */
  size: 'closest-side' | 'closest-corner' | 'farthest-side' | 'farthest-corner' | { x: Length; y: Length }
  /** Its middle. */
  at: { x: Length; y: Length }
  parts: string[]
}
export interface Length { v: number; unit: 'px' | '%' }

const KEYWORD_AT: Record<string, number> = { left: 0, top: 0, center: 50, right: 100, bottom: 100 }
const lengthOf = (t: string): Length | undefined => {
  if (t in KEYWORD_AT) return { v: KEYWORD_AT[t], unit: '%' }
  const m = /^(-?[\d.]+)(px|%)$/.exec(t)
  return m ? { v: Number(m[1]), unit: m[2] as 'px' | '%' } : t === '0' ? { v: 0, unit: 'px' } : undefined
}

/** A `radial-gradient(…)` as the browser reports it: its shape, reach, middle and stops as written. Undefined for anything else. */
export function readRadial(image: string): Radial | undefined {
  const m = /^radial-gradient\((.*)\)$/s.exec(image.trim())
  if (!m) return
  const parts = splitTop(m[1])
  const r: Radial = { circle: false, size: 'farthest-corner', at: { x: { v: 50, unit: '%' }, y: { v: 50, unit: '%' } }, parts }
  // the first part describes the shape when it isn't a color stop
  const words = parts[0].split(/\s+/)
  const shaped = /^(circle|ellipse|closest-|farthest-|at$)/.test(words[0]) || (/^-?[\d.]+(px|%)$/.test(words[0]) && !/[a-z]+\(|#/i.test(parts[0]))
  if (!shaped) return r
  parts.shift()
  const at = words.indexOf('at')
  const before = at < 0 ? words : words.slice(0, at)
  const lens: Length[] = []
  for (const w of before) {
    if (w === 'circle') r.circle = true
    else if (w === 'ellipse') r.circle = false
    else if (/^(closest|farthest)-(side|corner)$/.test(w)) r.size = w as Radial['size']
    else { const l = lengthOf(w); if (!l) return; lens.push(l) }
  }
  if (lens.length) { r.size = { x: lens[0], y: lens[1] ?? lens[0] }; if (lens.length === 1) r.circle = true }
  if (at >= 0) {
    let pos = words.slice(at + 1)
    if (pos.length === 1) pos = /^(top|bottom)$/.test(pos[0]) ? ['center', pos[0]] : [pos[0], 'center']
    // keywords may come in either order (`top left`)
    if (pos.length === 2 && /^(top|bottom)$/.test(pos[0]) && /^(left|right|center)$/.test(pos[1])) pos = [pos[1], pos[0]]
    const x = pos[0] !== undefined ? lengthOf(pos[0]) : undefined, y = pos[1] !== undefined ? lengthOf(pos[1]) : undefined
    if (pos.length !== 2 || !x || !y) return
    r.at = { x, y }
  }
  return r.parts.length >= 2 ? r : undefined
}

const lengthIn = (l: Length, whole: number) => (l.unit === '%' ? (l.v / 100) * whole : l.v)

/** A radial gradient's radii in CSS pixels for a box `w` by `h` with its middle at `cx`, `cy` from the box's top left. */
export function radialReach(r: Radial, w: number, h: number, cx: number, cy: number): [number, number] {
  const sx = [cx, w - cx].map(Math.abs), sy = [cy, h - cy].map(Math.abs)
  if (typeof r.size === 'object') return [lengthIn(r.size.x, w), lengthIn(r.size.y, h)]
  const far = r.size.startsWith('farthest'), pick = far ? Math.max : Math.min
  const ax = pick(...sx), ay = pick(...sy)
  if (r.size.endsWith('side')) { const s = r.circle ? pick(ax, ay) : NaN; return r.circle ? [s, s] : [ax, ay] }
  // to a corner: a circle through it, or an ellipse of the sides' shape through it
  if (r.circle) { const d = Math.hypot(ax, ay); return [d, d] }
  return [ax * Math.SQRT2, ay * Math.SQRT2]
}

/** A file name for a recording made on the page at `path`, at `when`. */
export function recordName(path: string, when: Date, ext: string): string {
  const page = path.split('/').filter(Boolean).pop()?.replace(/[^\w-]+/g, '-') || 'blobscape'
  const two = (n: number) => String(n).padStart(2, '0')
  return `blobscape-${page}-${when.getFullYear()}${two(when.getMonth() + 1)}${two(when.getDate())}-${two(when.getHours())}${two(when.getMinutes())}${two(when.getSeconds())}.${ext}`
}

export interface Recorded { bytes: Blob; ext: 'mp4' | 'webm' }

export interface Recording {
  /** Seconds recorded so far. */
  readonly seconds: number
  /** Ends it and gives the file. */
  stop(): Promise<Recorded>
  /** Ends it and throws the frames away. */
  cancel(): void
}

const clear = (color: string) => !color || color === 'transparent' || /rgba\(.*,\s*0\)$/.test(color) || /\/\s*0\)$/.test(color)

/** The pieces of one background layer's size or place, as the browser reports them (`28px 28px`, `auto`, `0% 0%`). */
const pairOf = (text: string | undefined, fallback: string) => {
  const w = (text ?? fallback).trim().split(/\s+/)
  return [w[0], w[1] ?? (w[0] === 'auto' || w[0] === 'cover' || w[0] === 'contain' ? 'auto' : w[0])]
}

/** Fills `w` by `h` at `x`, `y` (CSS pixels times `k` on the sheet) with one gradient image. False when it can't be read. */
function fillImage(ctx: CanvasRenderingContext2D, image: string, x: number, y: number, w: number, h: number, k: number): boolean {
  const lin = linearParts(image)
  if (lin) {
    // CSS's gradient line: through the middle at the angle (0 is up), long enough that the corners take the end colors
    const a = (lin.angle * Math.PI) / 180, dx = Math.sin(a), dy = -Math.cos(a)
    const half = (Math.abs(w * dx) + Math.abs(h * dy)) / 2
    const stops = placeStops(lin.parts, (2 * half) / k)
    if (!stops) return false
    const cx = x + w / 2, cy = y + h / 2
    const fill = ctx.createLinearGradient(cx - dx * half, cy - dy * half, cx + dx * half, cy + dy * half)
    try { for (const s of canvasStops(stops)) fill.addColorStop(s.at, s.color) } catch { return false }
    ctx.fillStyle = fill
    ctx.fillRect(x, y, w, h)
    return true
  }
  const rad = readRadial(image)
  if (!rad) return false
  const cx = lengthIn(rad.at.x, w / k) * k, cy = lengthIn(rad.at.y, h / k) * k
  const [rx, ry] = radialReach(rad, w / k, h / k, cx / k, cy / k).map((v) => v * k)
  if (!(rx > 0) || !(ry > 0)) return true
  const stops = placeStops(rad.parts, rx / k)
  if (!stops) return false
  // a circle of radius rx, squeezed to the ellipse's height
  const fill = ctx.createRadialGradient(0, 0, 0, 0, 0, rx)
  try { for (const s of canvasStops(stops)) fill.addColorStop(s.at, s.color) } catch { return false }
  ctx.save()
  ctx.beginPath()
  ctx.rect(x, y, w, h)
  ctx.clip()
  ctx.translate(x + cx, y + cy)
  ctx.scale(1, ry / rx)
  ctx.fillStyle = fill
  const far = Math.hypot(w, h) * (rx / ry + 1) * 2
  ctx.fillRect(-far, -far, far * 2, far * 2)
  ctx.restore()
  return true
}

/** A box's rounded corners on the sheet: the top left's radius, in sheet pixels, at most half the shorter side. */
function cornerOf(style: CSSStyleDeclaration, at: Box, k: number) {
  const r = parseFloat(style.borderTopLeftRadius)
  return r > 0 ? Math.min(r * k, at.w / 2, at.h / 2) : 0
}

/**
 * Paints an element's own background into `at`: its color, then every gradient layer (linear or radial, sized,
 * placed and repeated as the page has them), last layer first as CSS lays them. `k` is sheet pixels a CSS pixel.
 */
function paintGround(ctx: CanvasRenderingContext2D, style: CSSStyleDeclaration, at: Box, k = 1) {
  const images = style.backgroundImage && style.backgroundImage !== 'none' ? splitTop(style.backgroundImage) : []
  if (clear(style.backgroundColor) && !images.length) return
  ctx.save()
  const round = cornerOf(style, at, k)
  ctx.beginPath()
  if (round && ctx.roundRect) ctx.roundRect(at.x, at.y, at.w, at.h, round)
  else ctx.rect(at.x, at.y, at.w, at.h)
  ctx.clip()
  if (!clear(style.backgroundColor)) {
    ctx.fillStyle = style.backgroundColor
    ctx.fillRect(at.x, at.y, at.w, at.h)
  }
  const sizes = splitTop(style.backgroundSize || 'auto'), places = splitTop(style.backgroundPosition || '0% 0%')
  for (let i = images.length - 1; i >= 0; i--) {
    const [sw, sh] = pairOf(sizes[i % sizes.length], 'auto'), [px, py] = pairOf(places[i % places.length], '0% 0%')
    const len = (t: string, whole: number) => { const l = lengthOf(t); return l ? lengthIn(l, whole / k) * k : whole }
    const tw = sw === 'auto' || sw === 'cover' || sw === 'contain' ? at.w : len(sw, at.w)
    const th = sh === 'auto' ? (sw === 'auto' || sw === 'cover' || sw === 'contain' ? at.h : tw) : len(sh, at.h)
    if (!(tw >= 0.5) || !(th >= 0.5)) continue
    // a place in % puts that share of the tile at that share of the box
    const place = (t: string, box: number, tile: number) => { const l = lengthOf(t); return !l ? 0 : l.unit === '%' ? (l.v / 100) * (box - tile) : l.v * k }
    const ox = place(px, at.w, tw), oy = place(py, at.h, th)
    if (tw >= at.w - 0.5 && th >= at.h - 0.5) { fillImage(ctx, images[i], at.x + ox, at.y + oy, tw, th, k); continue }
    // a smaller tile, repeated: drawn once on its own sheet, a little bigger for a sharp edge, and laid as a pattern
    const tile = document.createElement('canvas')
    tile.width = Math.max(1, Math.round(tw))
    tile.height = Math.max(1, Math.round(th))
    const tc = tile.getContext('2d')!
    if (!fillImage(tc, images[i], 0, 0, tile.width, tile.height, k * (tile.width / tw))) continue
    const pattern = ctx.createPattern(tile, 'repeat')
    if (!pattern) continue
    pattern.setTransform(new DOMMatrix().translate(at.x + ox, at.y + oy).scale(tw / tile.width, th / tile.height))
    ctx.fillStyle = pattern
    ctx.fillRect(at.x, at.y, at.w, at.h)
  }
  ctx.restore()
}

/** The nearest color behind an element: its own or the first ancestor's that has one. */
function colorBehind(el: Element): string {
  for (let e: Element | null = el; e; e = e.parentElement) {
    const c = getComputedStyle(e).backgroundColor
    if (!clear(c)) return c
  }
  return '#000'
}

const boxOf = (r: DOMRect): Box => ({ x: r.left, y: r.top, w: r.width, h: r.height })

/**
 * Draws `view` as it stands onto a `W` by `H` sheet: every canvas inside it, in page order, over the colors behind
 * them. HTML is left out, except what a page marks `data-record` (a game's score and hearts, the words that pop up):
 * its backgrounds, text and inline SVG are drawn too (`paintMarked`). `pictureOf` gives what to draw for a canvas (a
 * copy kept from its last draw, or the canvas itself straight after one); undefined leaves it out.
 */
export function paintView(ctx: CanvasRenderingContext2D, view: HTMLElement, W: number, H: number, pictureOf: (canvas: HTMLCanvasElement) => HTMLCanvasElement | undefined) {
  const whole = boxOf(view.getBoundingClientRect())
  if (whole.w < 2 || whole.h < 2) return
  ctx.globalAlpha = 1
  ctx.fillStyle = colorBehind(view)
  ctx.fillRect(0, 0, W, H)
  ctx.save()
  const frame = fitInto(whole, whole, W, H)
  ctx.beginPath()
  ctx.rect(frame.x, frame.y, frame.w, frame.h)
  ctx.clip()
  const k = frame.w / whole.w
  // in the page's own order: what comes later lies on top
  for (const el of view.querySelectorAll('*')) {
    const marked = el.closest('[data-record]')
    if (marked && view.contains(marked)) {
      if (marked === el) paintMarked(ctx, el as HTMLElement, whole, W, H, k)
      continue
    }
    const isCanvas = el instanceof HTMLCanvasElement
    // a ground is the color behind a canvas: something that holds one, or an empty box put behind them for show
    const holds = !isCanvas && !!el.querySelector('canvas')
    if (!isCanvas && !holds && !(el.getAttribute('aria-hidden') === 'true' && !el.firstElementChild && !el.textContent)) continue
    const r = el.getBoundingClientRect()
    if (r.width < 1 || r.height < 1) continue
    // an empty box is a backdrop only if it is a good part of the view (a button's dot is not)
    if (!isCanvas && !holds && r.width * r.height < 0.25 * whole.w * whole.h) continue
    const style = getComputedStyle(el)
    if (style.visibility === 'hidden' || style.display === 'none') continue
    const at = fitInto(whole, boxOf(r), W, H)
    if (!isCanvas) { paintGround(ctx, style, at, k); continue }
    const from = pictureOf(el)
    if (!from || !from.width || !from.height) continue
    paintGround(ctx, style, at, k)
    ctx.globalAlpha = Number(style.opacity) || (style.opacity === '0' ? 0 : 1)
    ctx.imageSmoothingEnabled = !/pixelated|crisp-edges/.test(style.imageRendering)
    ctx.imageSmoothingQuality = 'high'
    try { ctx.drawImage(from, at.x, at.y, at.w, at.h) } catch { /* a canvas that can't be read is left out */ }
    ctx.globalAlpha = 1
  }
  ctx.restore()
}

/** Inline SVGs made into pictures, by their markup: they load in a moment, and are drawn from the next frame on. */
const svgPictures = new Map<string, HTMLImageElement>()
function svgPicture(svg: SVGSVGElement, color: string): HTMLImageElement | undefined {
  const copy = svg.cloneNode(true) as SVGSVGElement
  copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
  copy.removeAttribute('class')
  const r = svg.getBoundingClientRect()
  copy.setAttribute('width', String(r.width))
  copy.setAttribute('height', String(r.height))
  const text = new XMLSerializer().serializeToString(copy).replaceAll('currentColor', color)
  let img = svgPictures.get(text)
  if (!img) {
    if (svgPictures.size > 200) svgPictures.clear()
    img = new Image()
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(text)}`
    svgPictures.set(text, img)
  }
  return img.complete && img.naturalWidth ? img : undefined
}

/** A text shadow as the browser reports it (`rgb(58, 28, 90) 0px 2px 0px, …`): each shadow's color and offset in CSS pixels. */
export function readShadows(text: string): { color: string; x: number; y: number }[] {
  if (!text || text === 'none') return []
  return splitTop(text).flatMap((one) => {
    const m = /^(.*?\))?\s*(-?[\d.]+)px\s+(-?[\d.]+)px(?:\s+[\d.]+px)?\s*(.*)$/.exec(one.trim())
    if (!m) return []
    const color = (m[1] ?? m[4] ?? '').trim()
    return color ? [{ color, x: Number(m[2]), y: Number(m[3]) }] : []
  })
}

/**
 * Draws a piece of HTML a page marked `data-record` onto the sheet, as it stands: each element's background (with
 * its rounded corners), its inline SVGs, and its text in its own font, color and text shadows, faded as the page
 * fades it. Text is drawn at the size it shows, so a word that grows as it pops grows in the video too. Borders,
 * box shadows and images are left out.
 */
function paintMarked(ctx: CanvasRenderingContext2D, root: HTMLElement, whole: Box, W: number, H: number, k: number) {
  const fade = (el: Element) => {
    let a = 1
    for (let e: Element | null = el; e && e !== root.parentElement; e = e.parentElement) a *= Number(getComputedStyle(e).opacity) || 0
    return a
  }
  const walk = (el: Element) => {
    const style = getComputedStyle(el)
    if (style.display === 'none') return
    const r = el.getBoundingClientRect()
    const shown = style.visibility !== 'hidden'
    if (el instanceof SVGSVGElement) {
      if (!shown || r.width < 1 || r.height < 1) return
      const img = svgPicture(el, style.color)
      if (!img) return
      const at = fitInto(whole, boxOf(r), W, H)
      ctx.globalAlpha = fade(el)
      ctx.drawImage(img, at.x, at.y, at.w, at.h)
      ctx.globalAlpha = 1
      return
    }
    if (shown && r.width >= 1 && r.height >= 1) {
      ctx.globalAlpha = fade(el)
      paintGround(ctx, style, fitInto(whole, boxOf(r), W, H), k)
      ctx.globalAlpha = 1
    }
    for (const node of el.childNodes) {
      if (node instanceof Element) { walk(node); continue }
      const text = node.nodeType === Node.TEXT_NODE ? node.textContent?.trim() : ''
      if (!text || !shown) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      const tr = range.getBoundingClientRect()
      if (tr.width < 1 || tr.height < 1) continue
      const at = fitInto(whole, boxOf(tr), W, H)
      const font = (px: number) => `${style.fontStyle} ${style.fontWeight} ${px}px ${style.fontFamily}`
      ctx.font = font(parseFloat(style.fontSize))
      // how much a transform has grown it: the width it shows over the width it would have
      const grown = tr.width / Math.max(1e-3, ctx.measureText(text).width)
      const scale = Number.isFinite(grown) && grown > 0.05 && grown < 20 ? grown : 1
      ctx.font = font(parseFloat(style.fontSize) * scale * k)
      ctx.textBaseline = 'middle'
      ctx.textAlign = 'left'
      ctx.globalAlpha = fade(el)
      const x = at.x, y = at.y + at.h / 2
      for (const sh of readShadows(style.textShadow)) {
        ctx.fillStyle = sh.color
        ctx.fillText(text, x + sh.x * scale * k, y + sh.y * scale * k)
      }
      ctx.fillStyle = style.color
      ctx.fillText(text, x, y)
      ctx.globalAlpha = 1
    }
  }
  walk(root)
}

/** Sound a page gives recordings, by the element it belongs to: a stream of what it plays, or none while it is silent. */
const sounds = new Map<Element, () => MediaStream | undefined>()

/**
 * Lets recordings of a view that holds `el` carry the page's sound (a game's music and effects): `stream` gives a
 * `MediaStream` of it (a `MediaStreamAudioDestinationNode`'s), or undefined while there is none. Returns a function
 * that takes it back.
 */
export function recordSound(el: Element, stream: () => MediaStream | undefined): () => void {
  sounds.set(el, stream)
  return () => { if (sounds.get(el) === stream) sounds.delete(el) }
}

/** The sound tracks for a recording of `view`. */
function soundIn(view: HTMLElement): MediaStreamTrack[] {
  const tracks: MediaStreamTrack[] = []
  for (const [el, stream] of sounds) if (view.contains(el)) tracks.push(...(stream()?.getAudioTracks() ?? []))
  return tracks
}

/**
 * Starts recording the canvases inside `view`, with the sound a page gave it (`recordSound`). `kind` forces the file type (the page's `?record=webm`, which the
 * browser checks use: headless Chromium claims H.264 and never delivers). `onEnd` is called if it stops by itself
 * (at `RECORD_MOST` seconds, or when the encoder fails), with the file or the error.
 */
export async function startRecording(view: HTMLElement, opts: { kind?: 'mp4' | 'webm'; onEnd?: (r: Recorded | Error) => void } = {}): Promise<Recording> {
  const first = view.getBoundingClientRect()
  if (first.width < 2 || first.height < 2) throw new Error('there is nothing to record yet')
  const [W, H] = recordSize(first.width, first.height, window.devicePixelRatio || 1)
  const sheet = document.createElement('canvas')
  sheet.width = W
  sheet.height = H
  const ctx = sheet.getContext('2d', { alpha: false })!

  // the last picture of every canvas a GPU draws to, copied in the moment after each draw (see drawn.ts)
  const kept = new Map<HTMLCanvasElement, HTMLCanvasElement>()
  const unwatch = watchDraws((canvas) => {
    if (!view.contains(canvas) || !canvas.width || !canvas.height) return
    let copy = kept.get(canvas)
    if (!copy) kept.set(canvas, (copy = document.createElement('canvas')))
    if (copy.width !== canvas.width || copy.height !== canvas.height) { copy.width = canvas.width; copy.height = canvas.height }
    const c = copy.getContext('2d')!
    c.globalCompositeOperation = 'copy'
    c.drawImage(canvas, 0, 0)
  })
  for (const canvas of view.querySelectorAll('canvas')) askRedraw(canvas)

  /** Draws the view as it stands onto the sheet. */
  const compose = () => paintView(ctx, view, W, H, (el) => (isDrawnTo(el) ? kept.get(el) : el))

  let writer: Awaited<ReturnType<typeof import('../blobscape/diorama/video.ts').startVideo>> | undefined
  let media: MediaRecorder | undefined
  const chunks: Blob[] = []
  // with sound, the browser's own recorder, which takes sound and pictures together as they come
  const audio = soundIn(view)
  if (opts.kind !== 'webm' && !audio.length) {
    try {
      const { startVideo } = await import('../blobscape/diorama/video.ts')
      writer = await startVideo(W, H, RECORD_FPS)
    } catch { /* no H.264 here: the browser's own recorder instead */ }
  }
  if (!writer) {
    if (typeof MediaRecorder === 'undefined' || !sheet.captureStream) { unwatch(); throw new Error('this browser cannot record video') }
    const types = audio.length
      ? (opts.kind === 'webm' ? [] : ['video/mp4;codecs=avc1.640034,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2']).concat(['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'])
      : (opts.kind === 'webm' ? [] : ['video/mp4;codecs=avc1.640034', 'video/mp4']).concat(['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'])
    const type = types.find((t) => MediaRecorder.isTypeSupported(t))
    const stream = sheet.captureStream(RECORD_FPS)
    // copies, so stopping the recording leaves the page's own sound playing
    for (const t of audio) stream.addTrack(t.clone())
    media = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: Math.min(40e6, W * H * RECORD_FPS * 0.15), audioBitsPerSecond: audio.length ? 160e3 : undefined })
    media.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data) }
  }

  let raf = 0, ended = false, busy = false, seconds = 0, failed: unknown
  // the first frame taken is the video's time 0
  let began: number | undefined
  let last = -Infinity
  const finish = async (): Promise<Recorded> => {
    ended = true
    cancelAnimationFrame(raf)
    unwatch()
    if (failed) throw failed
    if (writer) return { bytes: new Blob([(await writer.finish()) as Uint8Array<ArrayBuffer>], { type: 'video/mp4' }), ext: 'mp4' }
    const m = media!
    await new Promise<void>((done) => { m.onstop = () => done(); m.stop() })
    m.stream.getTracks().forEach((t) => t.stop())
    return { bytes: new Blob(chunks, { type: m.mimeType }), ext: m.mimeType.includes('mp4') ? 'mp4' : 'webm' }
  }
  const endByItself = () => { if (!ended) finish().then((r) => opts.onEnd?.(r), (e: unknown) => opts.onEnd?.(e instanceof Error ? e : new Error(String(e)))) }
  const tick = (now: number) => {
    if (ended) return
    raf = requestAnimationFrame(tick)
    const at = began === undefined ? 0 : (now - began) / 1000
    // a frame in hand is still being taken in by the encoder: this one is skipped, and the video keeps its time
    if (busy || now - last < 1000 / RECORD_FPS - 2) return
    if (at >= RECORD_MOST) { endByItself(); return }
    last = now
    began ??= now
    seconds = at
    compose()
    if (!writer) return
    busy = true
    writer.add(sheet, at).then(() => { busy = false }, (e: unknown) => { failed = e; endByItself() })
  }
  compose()
  media?.start(1000)
  // after the stages' own frame callbacks, which were asked for before this one
  raf = requestAnimationFrame(tick)

  return {
    get seconds() { return seconds },
    stop: finish,
    cancel() {
      ended = true
      cancelAnimationFrame(raf)
      unwatch()
      if (media && media.state !== 'inactive') { media.stop(); media.stream.getTracks().forEach((t) => t.stop()) }
      // the encoder is closed by finishing; what it made is dropped
      void writer?.finish().catch(() => {})
    },
  }
}
