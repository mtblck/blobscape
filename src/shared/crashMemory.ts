/**
 * A page that lost its graphics remembers what it had on show, for this tab only (sessionStorage), so the next load
 * opens lighter instead of cutting the same heavy scene and losing the graphics again. Pure but for the storage, which
 * is handed in; every read and write is wrapped, since storage can be missing or refused.
 */

import { stepDown } from './device.ts'

/** Where the failure happened, and what was on show then. */
export interface Crash {
  page: string
  /** The detail on show (an id such as 'finest'). */
  detail?: string
  /** The weather or cloud cover on show, if any. */
  weather?: string
  /** What the stage said. */
  message?: string
}

export const CRASH_KEY = 'blobscape-crashed'

/** The tab's sessionStorage, or undefined where it can't be had. Call it in an effect or a handler, never while rendering. */
export function sessionStore(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined {
  try { return typeof sessionStorage === 'undefined' ? undefined : sessionStorage } catch { return undefined }
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | undefined

export function rememberCrash(store: Store, crash: Crash) {
  try { store?.setItem(CRASH_KEY, JSON.stringify(crash)) } catch { /* nothing kept */ }
  // and the device starts a class lighter from now on (device.ts)
  stepDown()
}

/** The failure remembered for `page`, if there is one. */
export function crashRemembered(store: Store, page: string): Crash | undefined {
  try {
    const text = store?.getItem(CRASH_KEY)
    if (!text) return undefined
    const c = JSON.parse(text) as Crash
    return c && typeof c === 'object' && c.page === page ? c : undefined
  } catch { return undefined }
}

export function forgetCrash(store: Store) {
  try { store?.removeItem(CRASH_KEY) } catch { /* nothing to forget */ }
}

/** Frames a scene must draw by itself before the remembered failure is forgotten. */
export const FRAMES_TO_FORGET = 30

/**
 * The address to open a page lighter at: the lightest detail and no weather (no cloud cover or wind either), and no
 * view from a shared link. `detail` is written only where the page keeps its detail in the address.
 */
export function lighterAddress(href: string, detail?: string): string {
  const url = new URL(href)
  for (const k of ['clouds', 'wind', 'view']) url.searchParams.delete(k)
  url.searchParams.set('weather', 'none')
  if (detail) url.searchParams.set('detail', detail)
  else url.searchParams.delete('detail')
  return url.href
}

/**
 * Whether the browser gives this page no WebGL 2 at all, as when it has switched graphics off for a site after the
 * graphics process crashed (Chrome does until the tab is closed). A context it hands back is given up again at once.
 */
export function graphicsOff(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    if (!gl) return true
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return false
  } catch { return true }
}
