import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..', '..')
const imports = (file: string) => [...readFileSync(file, 'utf8').matchAll(/from '([^']+)'/g)].map((m) => m[1])

test('the pixel renderer reaches only the engine and the core, never site code or a framework', () => {
  for (const f of readdirSync(here).filter((x) => x.endsWith('.ts') && !x.endsWith('.test.ts'))) {
    for (const from of imports(join(here, f))) {
      const ok = from.startsWith('./') || /^\.\.\/(styles\/)?[a-zA-Z]+\.ts$/.test(from) || from.startsWith('../../splat-core/')
      if (!ok) assert.fail(`${f} imports ${from}`)
    }
  }
})

test('pages use the pixel renderer through its public entry alone', () => {
  const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [join(dir, e.name)] : []))
  for (const f of walk(join(root, 'blobscape'))) {
    for (const from of imports(f)) if (/splat-engine\/pixel\//.test(from) && !from.endsWith('splat-engine/pixel/index.ts')) assert.fail(`${f} imports ${from}`)
  }
})

test('every public name has its words', () => {
  // a line that exports something from the public files is preceded by a doc comment (or is a re-export, a default or a type's field)
  for (const f of ['stage.ts', 'cut.ts', 'play.ts', 'creature.ts']) {
    const lines = readFileSync(join(here, f), 'utf8').split('\n')
    lines.forEach((l, i) => {
      if (!/^export (interface|class|function|const) /.test(l)) return
      let k = i - 1
      while (k >= 0 && lines[k].trim() === '') k--
      if (!/\*\/\s*$/.test(lines[k] ?? '')) assert.fail(`${f}:${i + 1} has no doc comment: ${l.slice(0, 60)}`)
    })
  }
})
