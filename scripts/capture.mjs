/**
 * Captures one still picture of each scene or library entry asked for, from the built site (`npm run build` first):
 *
 *   npm run capture                      everything with no picture yet (scripts/captures-missing.mjs)
 *   npm run capture -- windmill canal-lamp   named ones (an id that is both a scene and a library entry is both)
 *   npm run capture -- scene:windmill card:windmill   one of the two
 *   npm run capture -- --all             everything
 *   npm run capture -- … --out=<dir>     write into <dir>/loops/ and <dir>/props/ instead of public/
 *   npm run capture -- … --lanes=N       capture N at once, each in its own browser page
 *
 * A scene and a prop or land are drawn on Diorama's page on the new pixel renderer (/experiments/diorama/?engine=new)
 * in plain pixel art at its finest detail (`STILL`), a tenth into the loop (`momentOf`): a scene as it opens, into
 * public/loops/<id>.png at `SCENE_SIZE` (the art enlarged in whole pixels, never smoothed, and cut about the middle
 * to that size), a prop framed on its own box (a land as it is written) through the page's Open a file, then
 * framed again on what is drawn so it takes `FILL` of the card (capture-lib.mjs `framedCard`) and cut from the art
 * one art pixel a card pixel into public/props/<id>.png (`CARD`). A creature's card is drawn on Splat Creatures, as
 * scripts/record-props.mjs draws it.
 *
 * .github/workflows/captures.yml runs this on GitHub for what a push to main leaves with no picture, or for what is
 * asked for by hand, and opens a pull request with the pictures.
 */
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import { startServer, launch, dist, root, framed, momentOf, creaturePicture, openNew, pictureNew, toCard, framedCard } from './capture-lib.mjs'
import { captureTargets } from './captures-missing.mjs'

const { LIBRARY, libraryProp, libraryCreature, creatureLook } = await import('../src/blobscape/creator/library.ts')
const { DIORAMAS } = await import('../src/blobscape/diorama/scenes.ts')
const { boxOf } = await import('../src/splat-engine/project.ts')

/** The page's own settings for every still: plain pixel art, its finest detail, two device pixels an art pixel. */
const STILL = 'style=pixel&detail=finest&px=2'
/** A scene's still: the size the gallery's stills already are (the art at px=2 in this page is about 410 × 307, so twice). */
const SCENE_SIZE = [820, 614]
/** The page's size, as the other recorders use. */
const VIEW = { width: 1280, height: 900 }

const args = process.argv.slice(2)
for (const f of args.filter((a) => a.startsWith('--'))) if (!/^--(all|out=.+|lanes=\d+)$/.test(f)) throw new Error(`unknown option ${f}`)
const outArg = args.find((a) => a.startsWith('--out='))?.slice(6)
const out = outArg ? resolve(outArg) : join(root, 'public')
const lanes = Math.max(1, Number(args.find((a) => a.startsWith('--lanes='))?.slice(8) ?? 1))
const asked = args.filter((a) => !a.startsWith('--'))

const targets = captureTargets()
let todo
if (asked.length) {
  todo = []
  for (const a of asked) {
    const [kind, id] = a.includes(':') ? a.split(':') : [undefined, a]
    const found = targets.filter((t) => t.id === id && (!kind || t.kind === kind))
    if (!found.length) throw new Error(`nothing to capture called ${a}`)
    todo.push(...found)
  }
} else todo = args.includes('--all') ? targets : targets.filter((t) => !existsSync(join(root, t.path)))
if (!todo.length) { console.log('Every scene and library entry has its picture.'); process.exit(0) }
if (!existsSync(join(dist, 'experiments', 'diorama', 'index.html'))) { console.error('No built site to draw with: run `npm run build` first.'); process.exit(2) }

const scenes = new Map(DIORAMAS.map((d) => [d.id, d]))
const library = new Map(LIBRARY.map((e) => [e.id, e]))
const served = await startServer()
const browser = await launch()
const tmp = mkdtempSync(join(tmpdir(), 'capture-'))
const failed = []
try {
  // lanes take the next thing to capture as each finishes, each in a context of its own
  let next = 0
  const lane = async () => {
    const context = await browser.newContext({ deviceScaleFactor: 1, viewport: VIEW })
    for (let t = todo[next++]; t; t = todo[next++]) {
      const started = Date.now()
      const page = await context.newPage()
      try {
        let png
        if (t.kind === 'scene') {
          await openNew(page, served.base, `${STILL}&scene=${t.id}`)
          png = await pictureNew(page, scenes.get(t.id).loop * momentOf(t.id), { fit: SCENE_SIZE })
        } else {
          const e = library.get(t.id)
          if (e.kind === 'creature') png = await creaturePicture(page, served.base, libraryCreature(e.id).id, creatureLook(e.id))
          else {
            const prop = libraryProp(e.id)
            const doc = e.kind === 'land' ? prop.doc : framed(prop, boxOf)
            await openNew(page, served.base, STILL, { doc, tmp, name: e.id })
            // framed on what is drawn and cut from the art itself, one art pixel a card pixel
            png = await framedCard(page, doc.loop * momentOf(e.id))
          }
          if (e.kind === 'creature') png = await toCard(page, png)
        }
        const file = join(out, t.path.replace(/^public\//, ''))
        mkdirSync(join(file, '..'), { recursive: true })
        writeFileSync(file, png)
        console.log(`${t.kind} ${t.id}: ${file} in ${((Date.now() - started) / 1000).toFixed(0)} s`)
      } catch (err) {
        failed.push(`${t.kind}:${t.id}`)
        console.error(`could not capture ${t.kind}:${t.id}: ${err instanceof Error ? err.message : err}`)
      } finally {
        await page.close()
      }
    }
    await context.close()
  }
  await Promise.all(Array.from({ length: Math.min(lanes, todo.length) }, lane))
} finally {
  await browser.close()
  served.close()
}
if (failed.length) { console.error(`not captured: ${failed.join(' ')}`); process.exit(1) }
