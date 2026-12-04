/**
 * Looks over a pixel scene description without opening the site, and can take its pictures.
 *
 *   npm run scene -- my-scene.json                 check it, cut it, and say what is wrong
 *   npm run scene -- my-scene.json --shots out/    then draw it as pixel art on the site's renderer (needs `npm run build` first):
 *                                                  the front, above, a side, the back, the front's four quarters at twice
 *                                                  the size and a later moment (`--close x,y,z`: four times nearer at a point)
 *   npm run scene -- my-scene.json --shots out/ --detail 3   cut finer for the pictures (1 to 8 times Standard, 2 at first)
 *   npm run scene -- --example campfire            print one of the site's scenes as JSON, to start from
 *   npm run scene -- --list                        the site's scenes
 *   npm run scene -- --props                       the library's props and lands, by id, for a scene made from props
 *
 * The file is JSON, or a .ts/.mjs module (its default export, or its first export that is a scene). It may be a scene
 * made from props instead (a Scene Creator project, `.blobscape.json`, or a module exporting one or a `SceneBuilder`):
 * it is made into its description first (`composeScene`, docs/scenes-from-props.md). It ends with a
 * status of 1 when there is anything that must be fixed, so it can gate a loop: write, check, fix, look.
 * How to write a scene: docs/scene-descriptions.md.
 */
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, existsSync } from 'node:fs'
import { join, resolve, basename } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'

const args = process.argv.slice(2)
const flag = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1] ?? '' }
const file = args.find((a, i) => !a.startsWith('--') && !['--shots', '--example', '--detail', '--close'].includes(args[i - 1]))
const say = (s = '') => process.stdout.write(`${s}\n`)

if (args.includes('--list') || args.includes('--example')) {
  const { DIORAMAS } = await import('../src/blobscape/diorama/scenes.ts')
  const { readdirSync } = await import('node:fs')
  const dir = new URL('../src/blobscape/diorama/scenes/', import.meta.url)
  const ids = readdirSync(dir).filter((f) => f.endsWith('.ts')).map((f) => f.slice(0, -3))
  if (args.includes('--list')) {
    for (const id of ids) say(`${id.padEnd(10)} ${DIORAMAS.find((d) => d.id === id)?.about ?? ''}`)
    process.exit(0)
  }
  const id = flag('--example')
  if (!ids.includes(id)) { console.error(`No scene '${id}'. Try one of: ${ids.join(', ')}`); process.exit(2) }
  const mod = await import(new URL(`${id}.ts`, dir).href)
  say(JSON.stringify(Object.values(mod).find((v) => v && typeof v === 'object' && Array.isArray(v.parts)), null, 1))
  process.exit(0)
}

if (args.includes('--props')) {
  const { LIBRARY } = await import('../src/blobscape/creator/library.ts')
  for (const e of LIBRARY.filter((x) => x.kind !== 'creature')) say(`${e.kind.padEnd(5)} ${e.id.padEnd(28)} ${e.about}`)
  process.exit(0)
}

if (!file) {
  console.error('Which scene? npm run scene -- <file.json> [--shots <folder> [--detail <1-8>] [--close x,y,z]] | --example <id> | --list')
  process.exit(2)
}

const { readScene, reviewScene } = await import('../src/blobscape/diorama/review.ts')
const path = resolve(file)
let doc, problems = [], composedFrom = false
/** A scene made from props, from a project or a builder, made into its description. */
async function composed(x) {
  const { composeScene } = await import('../src/splat-engine/compose.ts')
  const { checkProject } = await import('../src/splat-engine/project.ts')
  const { LIBRARY, libraryProp } = await import('../src/blobscape/creator/library.ts')
  const project = typeof x.project === 'function' ? x.project() : x
  const errs = checkProject(project, (id) => LIBRARY.some((e) => e.id === id))
  if (errs.length) return { problems: errs }
  composedFrom = true
  try { return { doc: composeScene(project, libraryProp), problems: [] } } catch (e) { return { problems: [`project: ${e.message}`] } }
}
const isProject = (v) => v && typeof v === 'object' && (v.kind === 'blobscape-project' || typeof v.project === 'function')
if (/\.json$/i.test(path)) {
  const text = readFileSync(path, 'utf8')
  let parsed
  try { parsed = JSON.parse(text) } catch { /* readScene says why */ }
  ;({ doc, problems } = isProject(parsed) ? await composed(parsed) : readScene(text))
} else {
  const mod = await import(pathToFileURL(path).href)
  const found = mod.default ?? Object.values(mod).find((v) => isProject(v) || (v && typeof v === 'object' && Array.isArray(v.parts)))
  if (isProject(found)) ({ doc, problems } = await composed(found))
  else doc = found
  if (!doc && !problems.length) problems = ['file: no scene found in its exports']
}

const review = doc ? reviewScene(doc, undefined, { composed: composedFrom }) : { problems, warnings: [] }
const f = review.facts
if (f) say(`${f.name}: ${f.parts} parts, ${f.bones} bones, ${f.blobs.toLocaleString('en-US')} blobs at the coarsest detail, ${f.colors} colors, a ${f.loop} s loop; values ${f.dark.toFixed(2)} to ${f.light.toFixed(2)}, ${Math.round(f.mud * 100)}% gray; cut in ${f.seconds.toFixed(1)} s`)
if (f) say(`size  ${f.budget}`)
for (const p of review.problems) say(`fix   ${p}`)
for (const w of review.warnings) say(`look  ${w}`)
if (!review.problems.length) say(review.warnings.length ? 'Sound, with things to look at.' : 'Sound.')

const out = flag('--shots')
if (out !== undefined && doc && f) {
  const { startServer, launch, dist, openNew, pictureNew } = await import('./capture-lib.mjs')
  if (!existsSync(join(dist, 'experiments', 'diorama', 'index.html'))) { console.error('No built site to draw with: run `npm run build` first.'); process.exit(2) }
  // how many times finer than the page's Standard detail the scene is cut, each way (1 to 8; 2 is the page's Fine)
  const detail = Number(flag('--detail') ?? 2)
  if (!(detail >= 1 && detail <= 8)) { console.error('--detail is 1 to 8: how many times finer than Standard the scene is cut.'); process.exit(2) }
  const close = flag('--close')?.split(',').map(Number)
  if (close && !(close.length === 3 && close.every(Number.isFinite))) { console.error('--close is a point of the scene to look nearer at: x,y,z'); process.exit(2) }
  const folder = resolve(out || 'scene-shots')
  mkdirSync(folder, { recursive: true })
  let served
  try { served = await startServer() } catch (e) { console.error(e.message); process.exit(2) }
  const browser = await launch()
  try {
    const page = await (await browser.newContext({ deviceScaleFactor: 1, viewport: { width: 1280, height: 900 } })).newPage()
    // the page is handed a copy, kept out of the way of the file itself
    await openNew(page, served.base, `style=pixel&px=2&detailx=${detail}`, { doc, tmp: mkdtempSync(join(tmpdir(), 'scene-')), name: basename(path).replace(/\.[^.]+$/, '') })
    const start = await page.evaluate(() => { const v = window.__dioramaNext.stage.view; return { target: [...v.target], azimuth: v.azimuth, elevation: v.elevation, zoom: v.zoom } })
    say(`cut   ${(await page.evaluate(() => window.__dioramaNext.surfels)).toLocaleString('en-US')} discs at ${detail}x detail`)
    // each shot is a view laid over the scene's own and a share of the loop
    const SHOTS = [
      ['front', {}, 0.1],
      ['above', { elevation: 58 }, 0.1],
      ['side', { azimuth: start.azimuth + 90 }, 0.1],
      ['back', { azimuth: start.azimuth + 180 }, 0.1],
      // the front again at twice the size, a quarter of it a picture, so nothing in it goes unlooked at
      ...[['top-left', -1, -1], ['top-right', 1, -1], ['bottom-left', -1, 1], ['bottom-right', 1, 1]].map(([n, x, y]) => [`close-${n}`, { zoom: start.zoom * 2 }, 0.1, [x, y]]),
      ['later', {}, 0.6],
    ]
    // `--close x,y,z` looks four times nearer at one point of the scene
    if (close) SHOTS.push(['closer', { target: close, zoom: start.zoom * 4 }, 0.1])
    for (const [name, view, share, slid] of SHOTS) {
      await page.evaluate(([v, slid]) => {
        const d = window.__dioramaNext, cv = document.querySelector('[data-testid=diorama-next-view] canvas')
        d.stage.setView(v)
        if (!slid) return
        // drawn once so the stage knows its pixel's size at this zoom, then slid half a picture each way
        d.picture(0)
        d.stage.pan(-slid[0] * cv.clientWidth / 2, -slid[1] * cv.clientHeight / 2)
      }, [{ ...start, ...view }, slid ?? null])
      const to = join(folder, `${name}.png`)
      // each art pixel a square of two, so a picture can be read at its own size
      writeFileSync(to, await pictureNew(page, f.loop * share, { times: 2 }))
      say(`drew  ${to}`)
    }
  } catch (e) {
    console.error(`Could not draw it: ${e instanceof Error ? e.message : e}`)
    process.exitCode = 2
  } finally {
    await browser.close()
    served.close()
  }
}
if (review.problems.length) process.exitCode = 1
