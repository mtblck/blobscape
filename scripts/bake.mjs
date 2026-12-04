/**
 * Cuts scenes ahead of time for the pixel renderer, finer than a page would wait for, and keeps each cut as a file
 * (a "baked" cut: src/splat-engine/pixel/bake.ts). Needs no browser and no build.
 *
 *   npm run bake -- windmill                    the windmill at 3 times Standard, into baked/ (not in the repo)
 *   npm run bake -- windmill canal --detail 4   several scenes, 4 times Standard each way (1 to 8)
 *   npm run bake -- lighthouse --time morning   set in a time of day (left out: the time the scene starts in, if any)
 *   npm run bake -- campfire --lamps            with lamps lit whatever the hour (what a page asks under a gloomy sky)
 *   npm run bake -- windmill --out some/dir     somewhere else
 *   npm run bake -- windmill --site             into public/baked/, where the site serves them: Diorama then fetches
 *                                               the file in place of cutting when a visitor asks for exactly that
 *                                               scene, time and detail (`?detailx=3`), and the scene has not changed since
 *   npm run bake -- windmill --exact           every number as it was cut (three to four times the size: by default numbers
 *                                               are rounded to steps far finer than can be seen, `roundedCut`)
 *   npm run bake -- windmill --morton           surfels in order along a space-filling curve (for culling later; a little larger)
 *   npm run bake -- --list                      what public/baked/ holds, and which are stale (their scene edited since)
 *
 * Each folder written to has an index.json listing its cuts (src/blobscape/diorama/baked.ts).
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { compileScene } from '../src/splat-engine/sceneDoc.ts'
import { cutPixelScene, inMortonOrder, packPixelScene, roundedCut, unpackPixelScene } from '../src/splat-engine/pixel/index.ts'
import { cutFrom } from '../src/blobscape/diorama/pixelCut.ts'
import { DIORAMAS } from '../src/blobscape/diorama/scenes.ts'
import { BAKED_LIST, bakedName, docKey, readBakedList, withBaked } from '../src/blobscape/diorama/baked.ts'
import { TIMES } from '../src/splat-engine/timeOfDay.ts'
import { FINEST_BY, MOST_DISCS, STANDARD_SPACING, densityOf, finestBy } from '../src/blobscape/diorama/phoneBudget.ts'

const FINEST = STANDARD_SPACING

const args = process.argv.slice(2)
const flag = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1] ?? '' }
const valued = ['--detail', '--time', '--out']
const ids = args.filter((a, i) => !a.startsWith('--') && !valued.includes(args[i - 1]))
const say = (s = '') => process.stdout.write(`${s}\n`)
const mb = (n) => `${(n / 1e6).toFixed(1)} MB`
const site = resolve(new URL('../public/baked/', import.meta.url).pathname)
const listIn = (dir) => { try { return readBakedList(JSON.parse(readFileSync(join(dir, BAKED_LIST), 'utf8'))) } catch { return [] } }

if (args.includes('--list')) {
  const list = listIn(site)
  if (!list.length) say('public/baked/ holds no baked cuts.')
  for (const e of list) {
    let now = '?'
    try { now = docKey(cutFrom(e).doc) } catch { /* a scene the site no longer has */ }
    say(`${e.file.padEnd(36)} ${e.count.toLocaleString('en-US').padStart(10)} discs ${mb(e.bytes).padStart(9)}${now === e.key ? '' : '  STALE: the scene has changed, bake it again'}`)
  }
  process.exit(0)
}

const by = Number(flag('--detail') ?? 3)
const time = flag('--time')
if (!ids.length) { console.error('Which scenes? npm run bake -- <scene id…> [--detail 1-8] [--time morning|afternoon|night] [--lamps] [--out dir | --site] [--exact] [--morton]'); process.exit(2) }
if (!(by >= 1 && by <= FINEST_BY)) { console.error('--detail is 1 to 8 (times Standard each way)'); process.exit(2) }
if (time && !TIMES.some((t) => t.id === time)) { console.error(`--time is one of: ${TIMES.map((t) => t.id).join(', ')}`); process.exit(2) }
for (const id of ids) if (!DIORAMAS.some((d) => d.id === id)) { console.error(`No scene '${id}'. npm run scene -- --list shows them.`); process.exit(2) }

const out = args.includes('--site') ? site : resolve(flag('--out') || 'baked')
mkdirSync(out, { recursive: true })
let list = listIn(out)

for (const id of ids) {
  const starts = DIORAMAS.find((d) => d.id === id).startsAt
  const job = { scene: id, time: time ?? starts, lamps: args.includes('--lamps') ? 'always' : undefined }
  const began = performance.now()
  const { set, doc } = cutFrom(job)
  let cut = cutPixelScene({ make: (s) => set.make(s), compiled: doc ? compileScene(doc) : undefined, pose: set.pose, loop: set.loop }, { spacing: FINEST / by, live: true })
  // the budget for a baked cut (diorama/phoneBudget.ts): more discs than some devices' textures hold is no use to anyone
  if (cut.count > MOST_DISCS) { console.error(`${id}: ${cut.count.toLocaleString('en-US')} discs at ${by}x is more than a baked cut may have (${MOST_DISCS.toLocaleString('en-US')}). It fits to ${(Math.floor(finestBy(densityOf(cut.count, FINEST / by), MOST_DISCS) * 10) / 10).toFixed(1)}x. Nothing written.`); process.exit(1) }
  if (!args.includes('--exact')) cut = roundedCut(cut)
  if (args.includes('--morton')) cut = inMortonOrder(cut)
  const cutSeconds = (performance.now() - began) / 1000
  const bytes = await packPixelScene(cut)
  // read it back before it is kept: a file that does not hold the cut is worse than none
  const back = await unpackPixelScene(bytes)
  if (back.count !== cut.count || back.data.some((v, i) => v !== cut.data[i] && !(Number.isNaN(v) && Number.isNaN(cut.data[i])))) { console.error(`${id}: the file did not read back as the cut. Nothing written.`); process.exit(1) }
  const entry = { scene: id, ...(job.time ? { time: job.time } : {}), ...(job.lamps ? { lamps: job.lamps } : {}), by, key: docKey(doc), file: '', count: cut.count, bytes: bytes.length }
  entry.file = bakedName(entry)
  writeFileSync(join(out, entry.file), bytes)
  list = withBaked(list, entry)
  writeFileSync(join(out, BAKED_LIST), `${JSON.stringify(list, null, 1)}\n`)
  say(`${entry.file}: ${cut.count.toLocaleString('en-US')} discs at ${by}x, cut in ${cutSeconds.toFixed(1)} s, ${mb(cut.data.byteLength)} as cut, ${mb(bytes.length)} baked`)
}
say(`Written to ${out}${args.includes('--site') ? ' (served by the site: commit the files with index.json)' : ''}`)
