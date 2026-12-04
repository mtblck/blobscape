import type { SceneDoc } from '../../splat-engine/sceneDoc.ts'
import type { TimeId } from '../timeOfDay.ts'

// Cuts made ahead of time (`npm run bake`, scripts/bake.mjs): a list of them the site serves, and which one, if any,
// stands for a cut a page asks for. Pure, so the bake command, the cut worker and the tests all read the same rules.

/** Where the site serves baked cuts from, and the list of them there. */
export const BAKED_DIR = '/baked/'
export const BAKED_LIST = 'index.json'

/**
 * One baked cut: the scene, the time of day it is set in (none: as the scene is written), whether its lamps are lit
 * whatever the hour, how many times finer than Standard it was cut each way, the description it was cut from (`key`,
 * so a scene edited since is cut afresh and never shown stale), its file beside the list, and its size.
 */
export interface BakedEntry { scene: string; time?: TimeId; lamps?: 'always'; by: number; key: string; file: string; count: number; bytes: number }

/** What a page asks for, as far as a baked cut goes. */
export interface BakedAsk { scene: string; time?: TimeId; lamps?: 'always'; by: number; key: string }

/** A description's key: a short hash of it as JSON ('' for a scene that has none). The same description, the same key. */
export function docKey(doc: SceneDoc | undefined): string {
  if (!doc) return ''
  const s = JSON.stringify(doc)
  // FNV-1a, twice over with different starts, as 16 hex digits
  let a = 0x811c9dc5, b = 0x01000193
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x85ebca6b) + 0x9e3779b9 | 0 }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0')
}

/** A baked cut's file name: `windmill-3x.bpix`, `lighthouse-night-lit-4x.bpix`. */
export const bakedName = (e: Pick<BakedEntry, 'scene' | 'time' | 'lamps' | 'by'>) => `${e.scene}${e.time ? `-${e.time}` : ''}${e.lamps ? '-lit' : ''}-${e.by}x.bpix`

const same = (e: BakedEntry, a: Omit<BakedAsk, 'key'>) => e.scene === a.scene && (e.time ?? '') === (a.time ?? '') && (e.lamps ?? '') === (a.lamps ?? '') && e.by === a.by

/** The baked cut that is exactly what was asked for (scene, time, lamps, detail, and cut from the description as it is now), if the list has one. */
export function bakedFor(list: readonly BakedEntry[], ask: BakedAsk): BakedEntry | undefined {
  return list.find((e) => same(e, ask) && e.key === ask.key)
}

/** The list with an entry added, in place of any for the same scene, time, lamps and detail; kept in order so the file changes little. */
export function withBaked(list: readonly BakedEntry[], entry: BakedEntry): BakedEntry[] {
  return [...list.filter((e) => !same(e, entry)), entry].sort((x, y) => bakedName(x).localeCompare(bakedName(y)))
}

/** A list read from JSON: only entries that are whole are kept, so a damaged list means cutting as ever, not a failure. */
export function readBakedList(json: unknown): BakedEntry[] {
  if (!Array.isArray(json)) return []
  return json.filter((e): e is BakedEntry => !!e && typeof e.scene === 'string' && typeof e.file === 'string' && /^[\w.-]+\.bpix$/.test(e.file) && typeof e.key === 'string' && e.by >= 1 && e.count >= 0)
}
