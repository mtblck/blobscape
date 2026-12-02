/**
 * Records each Diorama scene's loop as pixel art, one art pixel per
 * image pixel, from the production build in headless Chromium. The frames
 * are the engine's own art (`stage.pixelFrames().art`), stepped through
 * `stage.frame(t)`, so a loop is the same every run and joins up end to end.
 * Run `npm run build` first.
 *   npm run loops -- [out] [ids…] [--lanes=N] [--site] [--settings=style=blocks&detail=finest&block=1]
 *   (default out: loops/; all scenes)
 * Writes <out>/<id>.webp (lossless, looping), <id>.mp4 (3× for posting), <id>.png (the first
 * frame) and <id>.json ({ width, height, fps, frames, loop }). Needs ffmpeg. PORT and KEEP_RAW=1 are optional.
 *
 * `--settings` is Diorama's own address (any setting a share link carries: `style=`, `detail=`, `block=`,
 * `palette=`, `time=` …), laid on every scene; the style is pixel art unless it names another. A style other
 * than pixel art is recorded as the view draws it (`__diorama.picture`, Export's painter), `SMOOTH_SIDE`
 * wide as a lossy WebP and a 1× MP4; the gallery draws a loop that wide smoothly, and pixel art's loops
 * (at most `LOOP_SIZE` wide) with square pixels.
 *
 * Several scenes are recorded at once, each in its own page: `--lanes=N` says how many (by default one
 * for every processor but one, at most four; a scene is cut and drawn on the CPU here, so more lanes
 * than processors only slows each one). `--site` also copies each scene's .webp and .png into
 * public/loops/, where the gallery reads them. A scene that fails is named at the end and the run
 * exits with an error, after the others have finished.
 *
 * `--engine=new` records from the page on the new pixel renderer (/experiments/diorama/?engine=new, its hook
 * `__dioramaNext`) instead, with `--settings` in that page's own address (`style=`, `time=`, `weather=`, `px=`,
 * `detail=`, a style's `look.…` settings). Each frame is the page's own Export picture (`__dioramaNext.picture`:
 * the stage's water moved on a frame's time, the moment drawn on demand and copied at once), over the same moments
 * Export draws (`loopTimes`), after the loop's last half second (`leadIn`). `offscreen=1` makes everything the wall
 * clock moves (the sky easing to the weather, snow lying, a fire answering the weather) arrive at once and the
 * clouds drift by the scene's time. A picture at the art's own size is written as pixel art is (lossless, a 3×
 * MP4); one finer than the art (a screen style, or clouds drawn smooth over the art) as another style is.
 * What falls is stepped, not posed, so rain and snow do not join at the loop's end.
 *
 * .github/workflows/loops.yml runs this on GitHub, a scene a job, for brand new scenes a push to
 * main left with no loop (scripts/loops-missing.mjs) or the ones asked for by hand, and opens a pull request
 * with the new loops.
 */
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readFileSync, existsSync, mkdirSync, statSync, writeFileSync, openSync, writeSync, closeSync, copyFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join, extname, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import { DIORAMAS } from '../src/blobscape/diorama/scenes.ts'
import { loopTimes, leadIn } from '../src/blobscape/diorama/exportLoop.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const args = process.argv.slice(2)
const flags = args.filter((a) => a.startsWith('--'))
const [outArg, ...picked] = args.filter((a) => !a.startsWith('--'))
for (const f of flags) if (!/^--(site|lanes=\d+|settings=.*|engine=(old|new))$/.test(f)) throw new Error(`unknown option ${f}`)
/** Diorama's address for every scene: the page's own settings, pixel art unless they name a style. */
const settings = new URLSearchParams(flags.find((f) => f.startsWith('--settings='))?.slice(11) ?? '')
/** Which page draws: the old Diorama, or the one on the new pixel renderer. */
const engineNew = flags.includes('--engine=new')
for (const key of ['scene', 'offscreen', 'engine']) if (settings.has(key)) throw new Error(`--settings can't set ${key}`)
// the new page starts in pixel art with no style in its address
if (!settings.has('style') && !engineNew) settings.set('style', 'pixel')
const pixelArt = engineNew || ['pixel', 'glitch'].includes(settings.get('style'))
const toSite = flags.includes('--site')
const asked = flags.find((f) => f.startsWith('--lanes='))
const out = resolve(root, outArg ?? 'loops')
mkdirSync(out, { recursive: true })
/** Frames a second: 12 is one of the page's Motion choices and keeps a loop small. */
const FPS = 12
/** The page's width: the preview is two thirds of it, so the art comes out near 210 × 158. */
const VIEW = { width: 1280, height: 900 }
/** Another style is drawn on a wider page, so its view is cut down to this long side rather than blown up. */
const SMOOTH_VIEW = { width: 1600, height: 1100 }
/** A loop in another style: twice the gallery card's 410, so a card is sharp on a fine screen. */
const SMOOTH_SIDE = 820

const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json', '.wasm': 'application/wasm' }
const server = createServer((req, res) => {
  let file = join(dist, req.url.split('?')[0])
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
  if (!existsSync(file)) { res.statusCode = 404; return res.end() }
  res.setHeader('Content-Type', types[extname(file)] || 'application/octet-stream')
  res.end(readFileSync(file))
})
const PORT = Number(process.env.PORT ?? 4182)
await new Promise((r) => server.listen(PORT, r))
const base = `http://localhost:${PORT}`

const executablePath = process.env.CHROME_PATH || (existsSync('/opt/pw-browsers/chromium') ? '/opt/pw-browsers/chromium' : undefined)
const browser = await chromium.launch({ executablePath, args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu'] })

const scenes = new Map(DIORAMAS.map((d) => [d.id, d]))
const ids = picked.length ? picked : [...scenes.keys()]
for (const id of ids) if (!scenes.has(id)) throw new Error(`no scene ${id}`)
const lanes = Math.max(1, Math.min(ids.length, asked ? Number(asked.slice(8)) : Math.min(4, availableParallelism() - 1)))

async function record(id) {
  const started = Date.now()
  const ctx = await browser.newContext({ viewport: pixelArt ? VIEW : SMOOTH_VIEW, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.error(`${id}: ${e.message}`))
  const address = new URLSearchParams(settings)
  address.set('scene', id)
  address.set('offscreen', '1')
  await page.goto(`${base}/experiments/diorama/?${address}`)
  // ready once the scene is cut (no loading mark) and the art has a size; then hold still a moment for late effects
  const ready = () => page.waitForFunction(async () => { const d = window.__diorama; if (!d || document.querySelector('[data-testid=diorama-loading]')) return false; await d.stage.frame(0); return !!d.stage.artSize || !!d.stage.blockCount || d.style !== 'pixel' && d.style !== 'glitch' }, null, { timeout: 300000, polling: 1000 })
  await ready()
  await page.waitForTimeout(1500)
  await ready()
  // the page sets __diorama again whenever its look changes, so wait out the moment it is gone
  const style = await page.evaluate(async () => { while (!window.__diorama) await new Promise((r) => setTimeout(r, 50)); return window.__diorama.style })
  if (pixelArt !== ['pixel', 'glitch'].includes(style)) throw new Error(`${id}: asked for ${settings.get('style')} and the page drew ${style}`)
  const loop = scenes.get(id).loop
  const count = Math.round(loop * FPS)
  // play the last half second first, so steady pixels have the frame before frame 0, as they do on the page
  await page.evaluate(async ({ loop, FPS }) => {
    // the page sets this again whenever its look changes, so wait out the moment it is gone
      while (!window.__diorama) await new Promise((r) => setTimeout(r, 50))
      const { stage } = window.__diorama
    stage.playing = false
    for (let i = Math.round(FPS / 2); i > 0; i--) await stage.frame(loop - i / FPS)
  }, { loop, FPS })
  const raw = openSync(join(out, `${id}.rgba`), 'w')
  let size
  for (let f = 0; f < count; f++) {
    const frame = await page.evaluate(async ({ t, side }) => {
      // the page sets this again whenever its look changes, so wait out the moment it is gone
      while (!window.__diorama) await new Promise((r) => setTimeout(r, 50))
      const { stage, picture } = window.__diorama
      await stage.frame(t)
      let art
      if (side) {
        // the view in its style, cut down to `side` on its long side in even pixels
        const cv = document.querySelector('[data-testid=diorama-view]')
        const k = Math.min(1, side / Math.max(cv.clientWidth, cv.clientHeight))
        const w = Math.round((cv.clientWidth * k) / 2) * 2, h = Math.round((cv.clientHeight * k) / 2) * 2
        art = picture(w, h)
        if (!art) throw new Error('the view gave no picture')
      } else art = (await stage.pixelFrames()).art
      // base64 is the cheapest way across; a frame is ~130 KB
      let s = ''
      for (let i = 0; i < art.data.length; i += 0x8000) s += String.fromCharCode.apply(null, art.data.subarray(i, i + 0x8000))
      return { width: art.width, height: art.height, data: btoa(s) }
    }, { t: f / FPS, side: pixelArt ? 0 : SMOOTH_SIDE })
    if (size && (frame.width !== size.width || frame.height !== size.height)) throw new Error(`${id}: the art changed size mid-loop`)
    size = { width: frame.width, height: frame.height }
    writeSync(raw, Buffer.from(frame.data, 'base64'))
  }
  closeSync(raw)
  encode(id, size, count, loop, pixelArt)
  console.log(`${id}: ${count} frames at ${size.width} × ${size.height} in ${((Date.now() - started) / 1000).toFixed(0)} s`)
  await ctx.close()
}

/** The raw frames of a loop as the gallery's files: the WebP, the MP4 for posting and the first frame. */
function encode(id, size, count, loop, pixelArt) {
  // a lossless animated WebP for the page (pixel art keeps it small), and an MP4 scaled up 3× in whole pixels for posting
  const raw_ = ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${size.width}x${size.height}`, '-r', String(FPS), '-i', join(out, `${id}.rgba`)]
  // another style is a picture, not a few flat colors: lossy keeps it small
  execFileSync('ffmpeg', [...raw_, '-c:v', 'libwebp_anim', ...(pixelArt ? ['-lossless', '1'] : ['-lossless', '0', '-quality', '70', '-compression_level', '6']), '-loop', '0', join(out, `${id}.webp`)])
  execFileSync('ffmpeg', [...raw_, '-vf', pixelArt ? 'scale=iw*3:ih*3:flags=neighbor,pad=ceil(iw/2)*2:ceil(ih/2)*2' : 'pad=ceil(iw/2)*2:ceil(ih/2)*2', '-c:v', 'libx264', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(out, `${id}.mp4`)])
  execFileSync('ffmpeg', [...raw_, '-vf', 'select=eq(n\\,0)', '-frames:v', '1', join(out, `${id}.png`)])
  if (!process.env.KEEP_RAW) rmSync(join(out, `${id}.rgba`))
  writeFileSync(join(out, `${id}.json`), JSON.stringify({ id, ...size, fps: FPS, frames: count, loop, settings: String(settings), engine: engineNew ? 'new' : 'old' }))
  if (toSite) for (const ext of ['webp', 'png']) copyFileSync(join(out, `${id}.${ext}`), join(root, 'public', 'loops', `${id}.${ext}`))
}

/** A scene's loop from the page on the new pixel renderer, as its own Export draws it (exportNext.ts `loopOf`). */
async function recordNew(id) {
  const started = Date.now()
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: 1 })
  const page = await ctx.newPage()
  page.on('pageerror', (e) => console.error(`${id}: ${e.message}`))
  const address = new URLSearchParams(settings)
  address.set('engine', 'new')
  address.set('scene', id)
  address.set('offscreen', '1')
  await page.goto(`${base}/experiments/diorama/?${address}`)
  // ready once the scene is cut and played (no loading mark) and the art has a size; then hold still a moment for late effects
  const ready = () => page.waitForFunction(() => {
    const d = window.__dioramaNext, failed = document.querySelector('[data-testid=diorama-next-failed]')
    if (failed) throw new Error(failed.textContent)
    return !!d?.ready && !document.querySelector('[data-testid=diorama-next-loading]') && d.stage.info.art[0] > 2
  }, null, { timeout: 300000, polling: 1000 })
  await ready()
  await page.waitForTimeout(1500)
  await ready()
  const loop = scenes.get(id).loop
  const times = loopTimes(loop, FPS), step = loop / times.length
  // the loop's last half second first, so what is stepped rather than posed (the water, what falls) leads into frame 0
  await page.evaluate(({ lead, step }) => { for (const t of lead) window.__dioramaNext.picture(t, step) }, { lead: leadIn(loop, FPS), step })
  const raw = openSync(join(out, `${id}.rgba`), 'w')
  let size, art
  for (let f = 0; f < times.length; f++) {
    const frame = await page.evaluate(({ t, step }) => {
      const d = window.__dioramaNext, pic = d.picture(t, step)
      let s = ''
      for (let i = 0; i < pic.data.length; i += 0x8000) s += String.fromCharCode.apply(null, pic.data.subarray(i, i + 0x8000))
      return { width: pic.width, height: pic.height, art: d.stage.info.art[0] - 2, data: btoa(s) }
    }, { t: times[f], step })
    if (size && (frame.width !== size.width || frame.height !== size.height)) throw new Error(`${id}: the picture changed size mid-loop`)
    size = { width: frame.width, height: frame.height }
    art = frame.art
    writeSync(raw, Buffer.from(frame.data, 'base64'))
  }
  closeSync(raw)
  // at the art's own size it is pixel art; finer (a screen style, smooth clouds) it is a picture
  encode(id, size, times.length, loop, size.width === art)
  console.log(`${id}: ${times.length} frames at ${size.width} × ${size.height}${size.width === art ? '' : ` (art ${art} wide)`} in ${((Date.now() - started) / 1000).toFixed(0)} s`)
  await ctx.close()
}

// each lane takes the next scene not yet started, so a slow scene holds up only its own lane
const waiting = [...ids]
const failed = []
await Promise.all(Array.from({ length: lanes }, async () => {
  for (let id = waiting.shift(); id; id = waiting.shift()) {
    try { await (engineNew ? recordNew : record)(id) } catch (e) { failed.push(id); console.error(`${id}: ${e.message}`) }
  }
}))
await browser.close()
server.close()
if (failed.length) { console.error(`not recorded: ${failed.join(' ')}`); process.exit(1) }
