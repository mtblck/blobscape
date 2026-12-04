/**
 * Counts for mattblack.space's dashboard, through the peepless package (mtblck/peepless; mtblck/dashboard
 * docs/events.md and its ADR 0033). Daily totals only: a page view sends the page's kind (a pattern from
 * `ROUTES`, never the address) and the referring site's hostname, and an action sends its name. Nothing about the
 * visitor, the files they open or what they make. Same-origin: vercel.json rewrites /_mb/events/ to the counter, so
 * the CSP stays connect-src 'self'. peepless sends nothing off blobscape.dev, in automated browsers (so verify
 * sends nothing), while a page is prerendered, or from a device opted out with ?mb-ignore.
 */
import { start, track as send } from 'peepless'

/**
 * The actions Blobscape counts; each must be listed for "blobscape" in the dashboard's projects.json.
 * `lesson_done`: every goal of a lesson ticked, once a lesson. `video_saved`, `image_saved`, `model_saved`: a video,
 * a picture (a frame or a loop's strip), or a model or scene file (.glb, .ply, a scene's .json) saved from any page.
 * `sprite_sheet`: a sprite sheet saved, once per sheet. `shared`: a link to a scene or a score copied, or handed to a
 * site's sharing page. `code_copied`: engine code copied (a lesson's take-away, the install line, the creature tag).
 * `file_opened`: the visitor's own file opened (a splat, a model, a picture or a scene). `support_opened`: Ko-fi or Star on GitHub followed from a support link.
 * `contact_sent`: a note sent from Get in touch.
 */
export type Action =
  | 'lesson_done' | 'video_saved' | 'image_saved' | 'model_saved' | 'sprite_sheet'
  | 'shared' | 'code_copied' | 'file_opened' | 'support_opened' | 'contact_sent'

/** Page kinds, the same as projects.json's `pageTypes` for "blobscape". Only the matching pattern is sent. */
export const ROUTES = ['/', '/lessons/*', '/experiments/*', '/scene-creator/*', '/engine/*', '/whats-new/*', '/contact/*']

/** Ko-fi and the support menu's links (the footer's and header's Support Blobscape, the floating button's two). */
const SUPPORT = 'a[href^="https://ko-fi.com/"], #support-menu a'

/** Page views and engaged visits, and support links followed. Call once per page load, in the browser only. */
export function startCounting() {
  // Matt's counter and opt-out name, not peepless's defaults (/api/peepless, ?peepless-ignore). The slash at the
  // end matters: with trailingSlash on, Vercel would redirect a POST to /_mb/events.
  start({ project: 'blobscape', host: 'blobscape.dev', endpoint: '/_mb/events/', ignoreParam: 'mb-ignore', routes: ROUTES })
  document.addEventListener('click', (ev) => {
    if (ev.target instanceof Element && ev.target.closest(SUPPORT)) track('support_opened')
  }, { capture: true })
}

/** @param key Count this action once per key per page load, e.g. once per lesson. */
export const track = (action: Action, key?: string) => send(action, key)

/** What saving a file of this type counts as: a video, a picture or a model. Scene files (.json) say so where they are saved. */
export function savedAs(type: string): Action | null {
  if (type.startsWith('video/')) return 'video_saved'
  if (type.startsWith('image/')) return 'image_saved'
  if (type === 'model/gltf-binary' || type === 'application/octet-stream') return 'model_saved'
  return null
}
