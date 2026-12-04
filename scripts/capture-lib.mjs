/**
 * What the picture-taking scripts share (capture.mjs, record-props.mjs, record-loops.mjs): serving the build,
 * the browser, opening a scene or a description on Diorama's page on the new pixel renderer
 * (/experiments/diorama/?engine=new), taking one moment of it in whole pixels, framing a library prop on its own
 * box, drawing a creature on Splat Creatures, and fitting a picture to a card.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { serveDist, launch, dist, root } from './verify/lib.mjs'

export { launch, dist, root }

/** Serves the build on the first free port from `from`; resolves to `{ server, base, close }`. */
export async function startServer(from = 4300) {
  for (let port = from; port < from + 20; port++) {
    const served = await serveDist(port).catch(() => undefined)
    if (served) return { ...served, close: () => served.server.close() }
  }
  throw new Error('No free port to serve the built site on.')
}

/** Card pictures are this size (4:3), whatever the view was. */
export const CARD = [320, 240]

/** When in its loop a card is drawn, as a share of it: a tenth in, unless the thing is only there later. */
// the cornucopia's visitors are drawn halfway in, where they stand as written (a visit's `go` bone is at rest a quarter of the way through it)
export const MOMENT = { 'white-witch-sparks': 0.5, 'passing-wagon': 0.4, 'visiting-squirrel': 0.09, 'visiting-cardinal': 0.41, 'visiting-fox': 0.73 }
export const momentOf = (id) => MOMENT[id] ?? 0.1

/** A prop's description with the view on it alone: its box in the middle, from a little above and to the side. */
export function framed(prop, boxOf) {
  const { lo, hi } = boxOf(prop.doc)
  const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2])
  const target = [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2]
  return { ...prop.doc, camera: { target, distance: Math.max(0.8, size * 2.1), azimuth: 28, elevation: 16 } }
}

/** Hides everything drawn over a view (buttons, zoom bar, hints), keeping the canvas and the backdrop behind it. */
export async function bare(page, testid) {
  await page.evaluate((id) => {
    const cv = document.querySelector(`[data-testid=${id}]`)
    for (let el = cv; el?.parentElement && el !== document.body; el = el.parentElement)
      for (const sib of el.parentElement.children)
        if (sib !== el && sib.dataset.testid !== 'diorama-ground') sib.style.visibility = 'hidden'
  }, testid)
}

/** Waits until the new Diorama page has cut and played what it shows, throwing its own failure if it has one. */
export function readyNew(page, timeout = 300000) {
  return page.waitForFunction(() => {
    const d = window.__dioramaNext, failed = document.querySelector('[data-testid=diorama-next-failed]')
    if (failed) throw new Error(failed.textContent)
    return !!d?.ready && !document.querySelector('[data-testid=diorama-next-loading]') && d.stage.info.art[0] > 2
  }, null, { timeout, polling: 500 })
}

/**
 * Opens the new Diorama page at `address` (its own settings: `scene=`, `style=`, `detail=`, `px=` …) and, given
 * `doc`, opens that description through its Open a file input; resolves once it is ready to draw.
 */
export async function openNew(page, base, address, { doc, tmp, name = 'opened' } = {}) {
  const a = new URLSearchParams(address)
  a.set('engine', 'new')
  a.set('offscreen', '1')
  await page.goto(`${base}/experiments/diorama/?${a}`)
  await readyNew(page)
  if (!doc) return
  // the page's own scene first, so its `ready` is not mistaken for the opened one's
  const json = join(tmp, `${name}.json`)
  writeFileSync(json, JSON.stringify(doc))
  await page.evaluate(() => { window.__dioramaNext.ready = false })
  await page.getByTestId('diorama-next-open').setInputFiles(json)
  await page.waitForFunction(() => /^(Opened|Not opened)/.test(document.querySelector('[data-testid=diorama-next-open-note]')?.textContent ?? ''), null, { timeout: 120000 })
  const note = await page.getByTestId('diorama-next-open-note').innerText()
  if (!note.startsWith('Opened')) throw new Error(note)
  await readyNew(page)
}

/**
 * One moment of the new page as its Export draws it (`__dioramaNext.picture`), drawn twice so what settles against
 * the frame before has had one, as a PNG. With `fit` ([w, h]) the picture fills exactly that: enlarged by the
 * smallest whole number that covers it, never smoothed, and cut to it about the middle; a picture already bigger
 * (finer than the art, as clouds or a screen style make it) is shrunk smoothly to cover it instead. With `times`
 * it is only enlarged that many times.
 */
export async function pictureNew(page, t, { fit, times = 1 } = {}) {
  return Buffer.from(await page.evaluate(([t, fit, times]) => {
    const d = window.__dioramaNext
    d.picture(t)
    const pic = d.picture(t)
    const one = document.createElement('canvas')
    one.width = pic.width; one.height = pic.height
    one.getContext('2d').putImageData(pic, 0, 0)
    let w = pic.width * times, h = pic.height * times, k = times
    if (fit) {
      const cover = Math.max(fit[0] / pic.width, fit[1] / pic.height)
      k = cover <= 1 ? cover : Math.ceil(cover - 1e-9)
      ;[w, h] = fit
    }
    const cv = document.createElement('canvas')
    cv.width = w; cv.height = h
    const g = cv.getContext('2d')
    g.imageSmoothingEnabled = k < 1
    const sw = pic.width * k, sh = pic.height * k
    g.drawImage(one, Math.round((w - sw) / 2), Math.round((h - sh) / 2), sw, sh)
    return cv.toDataURL('image/png').split(',')[1]
  }, [t, fit ?? null, times]), 'base64')
}

/** How much of a card's fitting side a prop's own drawn extent takes. */
export const FILL = 0.8

/**
 * A prop's or land's card from the new page, framed on what is drawn: the picture is drawn once over a flat magenta
 * backdrop (the stage's sky held to it for that draw), the box of everything that is not backdrop is measured, and the
 * view is slid to put that box in the middle and zoomed so it takes `FILL` of the card's fitting side (tall things by
 * their height, wide ones by their width), twice over so the snapped camera settles. The card is then the art itself,
 * one art pixel a card pixel, cut about the box's middle: nothing is smoothed or enlarged unevenly. The view is the
 * page's own, at `px` device pixels an art pixel (the art must be at least the card's size).
 */
export async function framedCard(page, t, [cw, ch] = CARD) {
  const card = await page.evaluate(([t, cw, ch, fill]) => {
    const d = window.__dioramaNext, st = d.stage
    const art = () => { d.picture(t); return d.picture(t) }
    const k = Math.max(1, Math.round(art().width / Math.max(1, st.info.art[0] - 2)))
    // the box of what is drawn, in picture pixels, over a magenta backdrop
    const measure = () => {
      const p = st.player, pose = p.pose
      p.pose = function (sk, tt) { pose.call(this, sk, tt); this.sky = [[1, 0, 1], [1, 0, 1]] }
      let pic
      try { pic = art() } finally { p.pose = pose }
      const { width: w, height: h, data } = pic
      const r0 = data[0], g0 = data[1], b0 = data[2]
      let x0 = w, y0 = h, x1 = -1, y1 = -1
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        if (Math.abs(data[i] - r0) + Math.abs(data[i + 1] - g0) + Math.abs(data[i + 2] - b0) <= 24) continue
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y
      }
      return { w, h, x0, y0, x1, y1, empty: x1 < 0 }
    }
    for (let round = 0; round < 4; round++) {
      const m = measure()
      if (m.empty) throw new Error('nothing drawn to frame')
      const touches = m.x0 <= 0 || m.y0 <= 0 || m.x1 >= m.w - 1 || m.y1 >= m.h - 1
      const bw = (m.x1 - m.x0 + 1) / k, bh = (m.y1 - m.y0 + 1) / k
      const s = touches ? 0.6 : Math.min(fill * cw / bw, fill * ch / bh)
      // to the middle first (in CSS pixels, which are the picture's here), then zoomed about it
      st.pan(m.w / 2 - (m.x0 + m.x1 + 1) / 2, m.h / 2 - (m.y0 + m.y1 + 1) / 2)
      if (!touches && Math.abs(s - 1) < 0.02 && round) break
      st.setView({ zoom: st.view.zoom * s })
    }
    const m = measure()
    const pic = art()
    // the card about the box's middle, on whole art pixels, one art pixel a card pixel
    const ax = Math.round(((m.x0 + m.x1 + 1) / 2) / k - cw / 2), ay = Math.round(((m.y0 + m.y1 + 1) / 2) / k - ch / 2)
    const aw = Math.floor(pic.width / k), ah = Math.floor(pic.height / k)
    const ox = Math.max(0, Math.min(aw - cw, ax)), oy = Math.max(0, Math.min(ah - ch, ay))
    const cv = document.createElement('canvas')
    cv.width = cw; cv.height = ch
    const g = cv.getContext('2d')
    const out = g.createImageData(cw, ch)
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      const sx = Math.min(pic.width - 1, (ox + x) * k + (k >> 1)), sy = Math.min(pic.height - 1, (oy + y) * k + (k >> 1))
      const i = (sy * pic.width + sx) * 4, o = (y * cw + x) * 4
      out.data[o] = pic.data[i]; out.data[o + 1] = pic.data[i + 1]; out.data[o + 2] = pic.data[i + 2]; out.data[o + 3] = 255
    }
    g.putImageData(out, 0, 0)
    return cv.toDataURL('image/png').split(',')[1]
  }, [t, cw, ch, FILL])
  return Buffer.from(card, 'base64')
}

/** A creature's card picture: drawn on Splat Creatures (the old renderer), its view bare, as a PNG. */
export async function creaturePicture(page, base, creature, look) {
  await page.goto(`${base}/experiments/creature/?creature=${creature}&look=${look}&offscreen=1`)
  await page.waitForFunction(() => window.__creature?.blobs() > 0, null, { timeout: 240000 })
  await page.evaluate(async () => { const s = window.__creature.stage; await s.frame(1); await s.frame(1) })
  await bare(page, 'creature-view')
  return page.getByTestId('creature-view').screenshot()
}

/**
 * Shrinks a picture to a card (`CARD`) in the page, covering it about the middle; pixel art keeps its own few
 * colors (each card pixel goes to the nearest color the picture held), so the file stays small.
 */
export async function toCard(page, png, [w, h] = CARD) {
  const card = await page.evaluate(async ([data, w, h]) => {
    const img = new Image()
    img.src = `data:image/png;base64,${data}`
    await img.decode()
    const cv = document.createElement('canvas')
    cv.width = w; cv.height = h
    const g = cv.getContext('2d')
    g.imageSmoothingEnabled = true
    const k = Math.max(w / img.width, h / img.height)
    g.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k)
    const src = document.createElement('canvas')
    src.width = img.width; src.height = img.height
    const sg = src.getContext('2d')
    sg.drawImage(img, 0, 0)
    const all = sg.getImageData(0, 0, img.width, img.height).data
    const seen = new Map()
    for (let i = 0; i < all.length && seen.size <= 256; i += 4) seen.set((all[i] << 16) | (all[i + 1] << 8) | all[i + 2], [all[i], all[i + 1], all[i + 2]])
    if (seen.size <= 256) {
      const colors = [...seen.values()]
      const out = g.getImageData(0, 0, w, h)
      const d = out.data
      for (let i = 0; i < d.length; i += 4) {
        let best = colors[0], far = Infinity
        for (const c of colors) {
          const f = (c[0] - d[i]) ** 2 + (c[1] - d[i + 1]) ** 2 + (c[2] - d[i + 2]) ** 2
          if (f < far) { far = f; best = c }
        }
        d[i] = best[0]; d[i + 1] = best[1]; d[i + 2] = best[2]; d[i + 3] = 255
      }
      g.putImageData(out, 0, 0)
    }
    return cv.toDataURL('image/png').split(',')[1]
  }, [png.toString('base64'), w, h])
  return Buffer.from(card, 'base64')
}
