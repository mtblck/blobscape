/**
 * Names what has no captured picture yet at a commit, for .github/workflows/captures.yml to capture:
 *   node --experimental-strip-types scripts/captures-missing.mjs [commit]
 * prints the targets on one line (`scene:<id>` for a scene with no public/loops/<id>.png, `card:<id>` for a
 * library entry with no public/props/<id>.png), or nothing.
 *
 * Only what is missing is captured by itself (Matt, 2026-11-21): a change to something that already has its
 * picture starts nothing, since capturing again on every edit opens pull requests of pictures that hardly
 * changed. Capture those by hand (Actions, Captures, Run workflow, with ids or `all`) when they really changed.
 */
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { LOOPS } from '../src/blobscape/diorama/loops.ts'
import { LIBRARY } from '../src/blobscape/creator/library.ts'

/** Every scene's still and every library entry's card, as `{ kind, id, path }` (`path` under the repository). */
export function captureTargets() {
  return [
    ...LOOPS.map((l) => ({ kind: 'scene', id: l.id, path: `public/loops/${l.id}.png` })),
    ...LIBRARY.map((e) => ({ kind: 'card', id: e.id, path: `public${e.picture}` })),
  ]
}

/** The targets, scenes in the gallery's order then cards in the library's, whose picture `has(path)` does not find, as `kind:id`. */
export function missingCaptures(has) {
  return captureTargets().filter((t) => !has(t.path)).map((t) => `${t.kind}:${t.id}`)
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const at = process.argv[2] ?? 'HEAD'
  const has = (path) => {
    try { execFileSync('git', ['cat-file', '-e', `${at}:${path}`], { stdio: 'ignore' }); return true } catch { return false }
  }
  console.log(missingCaptures(has).join(' '))
}
