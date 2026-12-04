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
