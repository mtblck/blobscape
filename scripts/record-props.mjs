/**
 * Records the card pictures of Scene Creator's library (src/blobscape/creator/library.ts) into public/props/:
 *
 *   npm run props                 every entry with no picture yet
 *   npm run props -- --all        every entry
 *   npm run props -- lighthouse duck creature-fox
 *
 * Needs the built site (`npm run build`). A prop or land is handed to Diorama as a scene description, as
 * `npm run scene -- --shots` does, framed on its own box, and its pixel art is shrunk to the card keeping only the colors it was drawn in (some tens of kB each).
 * A creature is drawn on Splat Creatures and its view shrunk to the same card size.
 *
 * `--engine=new` draws props and lands on the page on the new pixel renderer instead (/experiments/diorama/?engine=new):
 * the description is opened through its Open a file input and one moment is taken as its Export draws it
 * (`__dioramaNext.picture`), at the art's own size, enlarged in whole pixels and shrunk to the card as before.
 * Creatures stay on Splat Creatures (the old renderer) either way.
 */
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { startServer, launch, dist, root, framed as framedBy, bare, momentOf, creaturePicture, openNew, pictureNew, toCard } from './capture-lib.mjs'

const { LIBRARY, libraryProp, libraryCreature, creatureLook } = await import('../src/blobscape/creator/library.ts')
const { boxOf } = await import('../src/splat-engine/project.ts')
const framed = (prop) => framedBy(prop, boxOf)

const args = process.argv.slice(2)
for (const f of args.filter((a) => a.startsWith('--'))) if (!/^--(all|engine=(old|new))$/.test(f)) throw new Error(`unknown option ${f}`)
/** Which Diorama draws props and lands: the old one, or the page on the new pixel renderer. */
const engineNew = args.includes('--engine=new')
/** Where the cards go: public/props/, or OUT (for trying the recorder without touching the site). */
const OUT = process.env.OUT
const out = OUT ?? join(root, 'public', 'props')
mkdirSync(out, { recursive: true })
const wanted = args.filter((a) => !a.startsWith('--'))
const todo = LIBRARY.filter((e) => (wanted.length ? wanted.includes(e.id) : args.includes('--all') || !existsSync(join(root, 'public', e.picture))))
if (!todo.length) { console.log('Every entry has its picture.'); process.exit(0) }
if (!existsSync(join(dist, 'experiments', 'diorama', 'index.html'))) { console.error('No built site to draw with: run `npm run build` first.'); process.exit(2) }

const served = await startServer()
const browser = await launch()
const tmp = mkdtempSync(join(tmpdir(), 'props-'))
let failed = 0
try {
  const context = await browser.newContext({ deviceScaleFactor: 1, viewport: { width: 1280, height: 900 } })
  for (const e of todo) {
    const page = await context.newPage()
    try {
      let png
      if (e.kind === 'creature') {
        png = await creaturePicture(page, served.base, libraryCreature(e.id).id, creatureLook(e.id))
      } else if (engineNew) {
        const prop = libraryProp(e.id)
        const doc = e.kind === 'land' ? prop.doc : framed(prop)
        await openNew(page, served.base, '', { doc, tmp, name: e.id })
        // enlarged 4× in whole pixels, as the view shows it
        png = await pictureNew(page, doc.loop * momentOf(e.id), { times: 4 })
      } else {
        const prop = libraryProp(e.id)
        const doc = e.kind === 'land' ? prop.doc : framed(prop)
        const json = join(tmp, `${e.id}.json`)
        writeFileSync(json, JSON.stringify(doc))
        await page.goto(`${served.base}/experiments/diorama/?engine=old&offscreen=1&style=pixel`)
        await page.waitForFunction(() => window.__diorama, null, { timeout: 180000 })
        await page.getByTestId('diorama-model').setInputFiles(json)
        await page.waitForFunction(() => /^(Opened|Could not)/.test(document.querySelector('[data-testid=diorama-model-note]')?.textContent ?? ''), null, { timeout: 120000 })
        const note = await page.getByTestId('diorama-model-note').innerText()
        if (!note.startsWith('Opened')) throw new Error(note)
        await page.waitForFunction((n) => window.__diorama?.blobs() > 0 && document.querySelector('[data-testid=diorama-view]')?.getAttribute('aria-label')?.includes(n), doc.name, { timeout: 240000 })
        await page.evaluate(async (t) => { const s = window.__diorama.stage; await s.frame(t); await s.frame(t) }, doc.loop * momentOf(e.id))
        await bare(page, 'diorama-view')
        png = await page.getByTestId('diorama-view').screenshot()
      }
      const card = await toCard(page, png)
      const file = OUT ? join(OUT, e.picture.split('/').pop()) : join(root, 'public', e.picture)
      writeFileSync(file, card)
      console.log(`drew  ${file}`)
    } catch (err) {
      failed++
      console.error(`could not draw ${e.id}: ${err instanceof Error ? err.message : err}`)
    } finally {
      await page.close()
    }
  }
} finally {
  await browser.close()
  served.close()
}
process.exit(failed ? 1 : 0)
