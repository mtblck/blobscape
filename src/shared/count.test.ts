import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ROUTES, savedAs } from './count.ts'
import { LESSONS, href } from '../blobscape/routes.ts'

/**
 * The page kind peepless sends for a path: the first pattern it matches, `/_other` for none. A copy of the
 * client's own matcher (mtblck/peepless src/internal/routes.ts), which the package stopped exporting in 0.2.
 */
function routeOf(path: string, routes: readonly string[]): string {
  const clean = (p: string) => (p.length > 1 ? p.replace(/\/+$/, '') : p)
  const p = clean(path)
  const parts = p.split('/')
  for (const pattern of routes) {
    if (pattern.endsWith('/*')) {
      const base = clean(pattern.slice(0, -2) || '/')
      if (base === '/' || p === base || p.startsWith(`${base}/`)) return pattern
      continue
    }
    const want = clean(pattern).split('/')
    if (want.length === parts.length && want.every((w, i) => (/^\[[^\]/]+\]$/.test(w) ? parts[i] !== '' : w === parts[i]))) return pattern
  }
  return '/_other'
}

test('a saved file counts by its type, and a scene file only where it says so', () => {
  assert.equal(savedAs('video/mp4'), 'video_saved')
  assert.equal(savedAs('video/webm'), 'video_saved')
  assert.equal(savedAs('image/png'), 'image_saved')
  assert.equal(savedAs('model/gltf-binary'), 'model_saved')
  assert.equal(savedAs('application/octet-stream'), 'model_saved')
  assert.equal(savedAs('application/json'), null)
})

test('every page is sent as its kind, never its address', () => {
  const kinds: [string, string][] = [
    [href({ page: 'home' }), '/'],
    [href({ page: 'lessons' }), '/lessons/*'],
    [href({ page: 'lesson', id: LESSONS[0].id }), '/lessons/*'],
    [href({ page: 'experiments' }), '/experiments/*'],
    [href({ page: 'sandbox' }), '/experiments/*'],
    ['/experiments/fit-a-picture/', '/experiments/*'],
    [href({ page: 'creator' }), '/scene-creator/*'],
    [href({ page: 'engine' }), '/engine/*'],
    [href({ page: 'api' }), '/engine/*'],
    [href({ page: 'news' }), '/whats-new/*'],
    [href({ page: 'contact' }), '/contact/*'],
    ['/engine-lab/', '/_other'],
  ]
  for (const [path, kind] of kinds) assert.equal(routeOf(path, ROUTES), kind, path)
})
