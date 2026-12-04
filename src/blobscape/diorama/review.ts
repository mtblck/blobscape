import { checkScene, compileScene, type SceneDoc } from '../../splat-engine/sceneDoc.ts'
import { MAX_MUD, MIN_VALUE_RANGE, loopSnaps, partClashes, valuesOf } from '../../splat-engine/sceneChecks.ts'
import { buildVoxels } from '../../splat-engine/voxel.ts'
import { outsideProps } from '../../splat-engine/project.ts'
import { DETAIL } from './scene.ts'
import { PHONE_DISCS, budgetLine, budgetOf } from './phoneBudget.ts'

/**
 * A scene description looked over before anyone looks at it: everything that can be told without a picture, as lines
 * a person or an assistant can act on. The same checks the site's own scenes must pass (`scenes.test.ts`), for a
 * description that isn't in the site: the page's Open a description and `npm run scene` both use it.
 */
export interface Review {
  /** What must be fixed, each as `where: what`. With any of these the scene isn't shown. */
  problems: string[]
  /** What will probably look wrong, but still draws. */
  warnings: string[]
  /** What was measured, when the description was sound enough to cut. */
  facts?: { name: string; parts: number; bones: number; blobs: number; /** Its size against what draws it (diorama/phoneBudget.ts `budgetLine`). */ budget: string; loop: number; colors: number; dark: number; light: number; mud: number; seconds: number }
}

/** The largest description read, in bytes: the site's biggest is under a tenth of this. */
export const MOST_BYTES = 1_000_000

const where = (doc: SceneDoc, i: number) => {
  const p = doc.parts[i]
  return `parts[${i}] (${p?.shape.kind ?? 'part'}${p?.bone ? ` on bone '${p.bone}'` : ''})`
}

/** Reads a description from text: the scene, or why it can't be one. */
export function readScene(text: string): { doc?: SceneDoc; problems: string[] } {
  if (text.length > MOST_BYTES) return { problems: [`file: over ${MOST_BYTES / 1000} KB, which no scene needs`] }
  let doc: unknown
  try { doc = JSON.parse(text) } catch (e) { return { problems: [`file: not JSON (${e instanceof Error ? e.message : String(e)})`] } }
  let problems: string[]
  // shapes nested thousands deep run the checker out of stack: no scene is, so it is turned away like any other mistake
  try { problems = checkScene(doc) } catch (e) { return { problems: [`file: could not be checked (${e instanceof Error ? e.message : String(e)})`] } }
  return problems.length ? { problems } : { doc: doc as SceneDoc, problems }
}

/**
 * Checks a description, cuts it at `spacing` (the coarsest detail unless given) and measures what was cut: parts
 * that caught no blobs, values that read as one tone, gray mud, anything that snaps as it loops, and parts that pass
 * through each other as it plays.
 */
/** With `composed`, the description was made from props (compose.ts), which are their own components already. */
export function reviewScene(doc: unknown, spacing: number = DETAIL[0].spacing, { composed = false }: { composed?: boolean } = {}): Review {
  let problems: string[]
  try { problems = checkScene(doc) } catch (e) { return { problems: [`file: could not be checked (${e instanceof Error ? e.message : String(e)})`], warnings: [] } }
  if (problems.length) return { problems, warnings: [] }
  const scene = doc as SceneDoc
  const warnings: string[] = []
  const started = Date.now()
  let c, built
  try {
    c = compileScene(scene)
    built = buildVoxels(c.spec(spacing))
  } catch (e) {
    return { problems: [`build: ${e instanceof Error ? e.message : String(e)}`], warnings }
  }
  const seconds = (Date.now() - started) / 1000
  for (const i of c.empty(built)) problems.push(`${where(scene, i)}: caught no blobs. It is thinner than the grid, sits inside another part on the same bone, or a cut swallows it`)
  const v = valuesOf(built.blobs)
  if (v.light - v.dark < MIN_VALUE_RANGE) problems.push(`palette: the scene's lightest and darkest blobs are too close (${v.dark.toFixed(2)} to ${v.light.toFixed(2)}, need ${MIN_VALUE_RANGE} apart): it reads as one tone. Add darker shade steps or a lighter subject`)
  if (v.mud > MAX_MUD) problems.push(`palette: ${Math.round(v.mud * 100)}% of the blobs are colorless mid-gray (at most ${Math.round(MAX_MUD * 100)}%). Give the grays a hue or move them lighter or darker`)
  for (const s of loopSnaps(built.skeleton, c.pose, c.loop)) problems.push(`moves: bone '${s.bone}' jumps at ${s.at.toFixed(2)} s. Every move must fit a whole number of times into the loop and end where it began`)
  for (const k of partClashes(built, c.pose, c.loop, spacing)) if (!c.touching.includes(k.part) && !c.touching.includes(k.into)) problems.push(`${where(scene, k.part)}: passes through ${where(scene, k.into)} at ${k.at.toFixed(2)} s (${k.blobs} blobs inside). Move it clear, shorten it, make its swing smaller, or mark it touches if they are meant to meet`)
  const [l0, l1] = [c.lights(0.9), c.lights(0.9 + c.loop)]
  if (l0.some((l, i) => [...l.position, ...l.color].some((x, j) => Math.abs(x - [...l1[i].position, ...l1[i].color][j]) > 1e-6))) problems.push('lights: a light is not where it started when the loop comes round')
  // size is a budget a target, not a cap: a scene may be as dense as its subject wants, and a device is handed it only as
  // fine as it holds. Only a scene a phone cannot hold even at Standard is worth a word
  const budget = budgetOf(built.blobs.count, spacing)
  if (budget.holds.phone < 1) warnings.push(`size: ${budget.discs[0].toLocaleString('en-US')} discs at Standard detail, more than a phone is handed (${PHONE_DISCS.toLocaleString('en-US')}), so a phone draws it coarser than Standard. That is fine for a scene meant for big screens; for one meant for phones, spend the detail on the subject rather than on open ground or water`)
  if (seconds > 20) warnings.push(`build: took ${seconds.toFixed(0)} s. Mark small parts noShadow, and keep far-apart shapes in separate parts rather than one join`)
  // what the site's own new scenes must have (rules 13 and 14 of the guide), as advice for one from outside
  ;(scene.lights ?? []).forEach((l, i) => { if (!l.lit) warnings.push(`lights[${i}].lit: say when it shines: 'dark' for a lamp, a candle, a lit window or a campfire, 'always' for magic, lava or a crystal, 'night' for moonlight, 'day' for a sun. Give the lamp's glowing parts the same lit, and unlit: 'gone' to a flame`) })
  if ((scene.lights ?? []).some((l) => l.lit === 'dark') && !scene.parts.some((p) => p.lit === 'dark')) warnings.push("parts: a light waits for the dark but no glowing part does. Give the lamp's glass, pane or flame lit: 'dark' too, or it glows by day with its light out")
  if (!composed) for (const o of outsideProps(scene)) warnings.push(o)
  if (!scene.bones?.length) warnings.push('bones: nothing moves. Give the things people would poke (trees, creatures, lamps) a bone and a small move')
  return {
    problems, warnings,
    facts: {
      name: c.name, parts: scene.parts.length, bones: scene.bones?.length ?? 0, blobs: built.blobs.count, budget: budgetLine(built.blobs.count, spacing), loop: c.loop, colors: c.palette.length,
      dark: v.dark, light: v.light, mud: v.mud, seconds,
    },
  }
}
