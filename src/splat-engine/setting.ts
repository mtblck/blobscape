/**
 * Where a scene is, and so how the sky reaches it (issue #527). A description says it once with `setting`; every rule
 * that follows from it is one row of one table here, which the scene player, the weather and a page's controls all
 * ask, so no page decides for itself whether rain falls in a cave.
 *
 * - `open`: under the sky. Everything reaches it.
 * - `enclosed`: a room or a cave. With no opening nothing of the weather is seen, so there is none; with an opening
 *   (`SceneDoc.outdoors`, the square seen through a window or a hole) it is `sheltered`: weather passes outside the
 *   opening and never comes indoors.
 * - `underwater`: under a surface that is never looked up at. Nothing falls and no wind blows, but the day still comes
 *   down from above, and weather dims and grays it.
 * - `space`: no sky at all.
 */
export type SceneSetting = 'open' | 'enclosed' | 'underwater' | 'space'

/** The settings a description may name. */
export const SCENE_SETTINGS: readonly SceneSetting[] = ['open', 'enclosed', 'underwater', 'space']

/** How the sky reaches a scene: one row of the table. */
export interface Exposure {
  /** The row: a setting, or `sheltered` for an enclosed scene with an opening. */
  kind: SceneSetting | 'sheltered'
  /** Whether it can be set in a time of day. */
  time: boolean
  /** Whether a weather can be picked for it at all. */
  weather: boolean
  /** Where rain and snow fall and snow lies: everywhere, only in its square of outdoors, or nowhere. */
  falls: 'everywhere' | 'outdoors' | 'none'
  /** Whether clouds float over it. */
  clouds: boolean
  /** Whether the wind moves the scene's own things wherever they stand (what sways, turns and falls in it). Where it is false and weather still falls outdoors, only what stands in the square of outdoors is blown. */
  wind: boolean
  /** Whether a wind can be picked: where weather falls outside an opening it still slants, though nothing indoors stirs. */
  windPicked: boolean
  /** Whether its fires and its water answer the weather (rain on a pond, a fire put out by a storm). */
  answers: boolean
  /** Whether a sky effect (an aurora, meteors) can be behind it. A room with an opening has them over it as any scene does: they are high in the sky, and the view never looks up and out through the window (Matt, 2026-12-02). */
  skyEffects: boolean
  /** One line for a page to say what the visitor will and will not find, where something is missing. */
  why: string
}

const ROWS: Record<Exposure['kind'], Exposure> = {
  open: { kind: 'open', time: true, weather: true, falls: 'everywhere', clouds: true, wind: true, windPicked: true, answers: true, skyEffects: true, why: '' },
  sheltered: { kind: 'sheltered', time: true, weather: true, falls: 'outdoors', clouds: false, wind: false, windPicked: true, answers: false, skyEffects: true, why: 'Seen from indoors: the weather passes outside the opening, where the sky grays with it, rain and snow fall and lie, and the wind blows what stands out there. Nothing indoors is rained on or blown about.' },
  enclosed: { kind: 'enclosed', time: false, weather: false, falls: 'none', clouds: false, wind: false, windPicked: false, answers: false, skyEffects: false, why: 'This place is shut in, with no window or opening to the sky: there is no time of day, weather, wind or sky effect to see from here, and it keeps its own light.' },
  underwater: { kind: 'underwater', time: true, weather: true, falls: 'none', clouds: false, wind: false, windPicked: false, answers: false, skyEffects: false, why: 'Under water: nothing falls here and no wind blows, but the day comes down from above, so a time of day and the weather over the surface dim and gray the light.' },
  space: { kind: 'space', time: false, weather: false, falls: 'none', clouds: false, wind: false, windPicked: false, answers: false, skyEffects: false, why: 'Out in space there is no time of day, weather, wind or sky effect: the scene keeps its own sky.' },
}

/** What a description (or a land) needs for its setting to be read: the setting it names, its tags and its opening. */
export interface Settled {
  /** The setting it names. */
  setting?: SceneSetting
  /** Its tags, whose older `space` and `indoor` still say where it is. */
  tags?: readonly string[]
  /** Its opening to the sky, if any (`SceneDoc.outdoors`). */
  outdoors?: unknown
}

/** A scene's setting: the one it names, else what its land's older tags say (`space`, `indoor`), else open. */
export function settingOf(doc: Settled, tags: readonly string[] | undefined = doc.tags): SceneSetting {
  if (doc.setting) return doc.setting
  if (tags?.includes('space')) return 'space'
  if (tags?.includes('indoor')) return 'enclosed'
  return 'open'
}

/** How the sky reaches a scene. */
export function exposureOf(doc: Settled, tags?: readonly string[]): Exposure {
  const s = settingOf(doc, tags ?? doc.tags)
  return ROWS[s === 'enclosed' && doc.outdoors ? 'sheltered' : s]
}

/** The row for a setting by name (`sheltered` for an enclosed scene with an opening). */
export const exposure = (kind: Exposure['kind']): Exposure => ROWS[kind]

/** A scene under the open sky: what a scene with nothing said is taken to be. */
export const OPEN: Exposure = ROWS.open
