// How finely a phone is asked to hold a scene. A cut's discs go with one over its spacing squared, so the stone hand
// is 197,000 discs at Standard, 786,000 at Fine and 1.75 million at Finest, and Matt's Pixel 8 Pro lost its graphics
// context on it at Fine (2026-12-03) while scenes of 200,000 to 450,000 play there. So on a touchscreen a cut is never
// finer than keeps it within a budget, whatever Detail says: a light scene still gets Fine and Finest whole.

/** The most discs a touchscreen is handed. */
export const PHONE_DISCS = 420_000

/** Whether a cut is more than a touchscreen is handed. */
export const overPhone = (count: number) => count > PHONE_DISCS

/** What a page says under Detail when it stepped down for a phone. */
export const PHONE_STEPPED = 'The detail picked was too heavy for a phone, so this is the finest it holds.'

/** A cut's discs times its spacing squared: about the same at any spacing, so one cut tells the count of another. */
export const densityOf = (count: number, spacing: number) => count * spacing * spacing

/** The discs a cut at `spacing` would have, by a `density` measured at another. */
export const discsAt = (density: number, spacing: number) => density / (spacing * spacing)

/** The spacing to cut at: the one asked for, or the finest that stays within `budget` where that would pass it. */
export function heldSpacing(asked: number, density: number | undefined, budget = PHONE_DISCS): number {
  if (!density || discsAt(density, asked) <= budget) return asked
  // a few percent to spare: the count does not follow the square exactly
  return Math.max(asked, Math.sqrt(density / (budget * 0.95)))
}

// Budgets by what draws a scene (2026-12-04), in place of the caps the old blob renderer needed (60,000 blobs at the
// coarsest detail, 240,000 at Finest): a scene may be as dense as its subject wants, and each target is handed it
// only as fine as it holds. A phone's is measured above. A laptop's is what Matt's has played without complaint (the
// stone hand at Finest, 1.75 million). The most there can be is what a surfel table holds where textures are 4,096
// across (1,024 surfels a row), which is also about what a cut in Node needs a gigabyte of memory for.

/** The most discs a laptop or desktop is handed by a page's own Detail choice. */
export const LAPTOP_DISCS = 2_000_000
/** The most discs any cut may have: more than this and some devices' textures cannot hold the table. */
export const MOST_DISCS = 4_000_000
/** The spacing Standard detail is cut at on the pixel renderer's pages; the others are whole multiples finer. */
export const STANDARD_SPACING = 0.017
/** The finest any page or command cuts: this many times Standard, each way. */
export const FINEST_BY = 8

/** What a scene is drawn or kept on, and the most discs each is handed. */
export const TARGETS = [
  { id: 'phone', label: 'a phone', discs: PHONE_DISCS },
  { id: 'laptop', label: 'a laptop', discs: LAPTOP_DISCS },
  { id: 'baked', label: 'a baked cut', discs: MOST_DISCS },
] as const
export type TargetId = (typeof TARGETS)[number]['id']

/** How many times finer than Standard, each way, a target holds a scene of this `density` (at most `FINEST_BY`; under 1: not even Standard). */
export const finestBy = (density: number, budget: number) => Math.min(FINEST_BY, STANDARD_SPACING / Math.sqrt(density / budget))

/** A scene's size against every target: its discs at Standard, Fine and Finest (1, 2 and 3 times), and how fine each target holds it. */
export function budgetOf(count: number, spacing: number): { discs: [number, number, number]; holds: Record<TargetId, number> } {
  const density = densityOf(count, spacing)
  const at = (by: number) => Math.round(discsAt(density, STANDARD_SPACING / by))
  return { discs: [at(1), at(2), at(3)], holds: Object.fromEntries(TARGETS.map((t) => [t.id, finestBy(density, t.discs)])) as Record<TargetId, number> }
}

/** That, in a line: `197,000 discs at Standard, 788,000 at Fine, 1,774,000 at Finest; a phone holds it to 1.4 times Standard, a laptop to 3.1, a baked cut to 4.5`. */
export function budgetLine(count: number, spacing: number): string {
  const b = budgetOf(count, spacing), n = (x: number) => (Math.round(x / 1000) * 1000).toLocaleString('en-US')
  const by = (x: number) => (x >= FINEST_BY ? `${FINEST_BY} or more` : (Math.floor(x * 10) / 10).toFixed(1))
  return `${n(b.discs[0])} discs at Standard, ${n(b.discs[1])} at Fine, ${n(b.discs[2])} at Finest; a phone holds it to ${by(b.holds.phone)} times Standard, a laptop to ${by(b.holds.laptop)}, a baked cut to ${by(b.holds.baked)}`
}
