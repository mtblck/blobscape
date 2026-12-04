/**
 * How long a stage holds its next frame back for the graphics card (private to the pixel renderer; tested).
 *
 * A frame is only handed over once the card has finished the last one, or frames and what each sends up pile up behind
 * it until the browser drops the context, or on a phone the whole device runs out of graphics memory. A card that has
 * answered before is waited for by the clock: coming back to a tab a phone had put away, it can take seconds to bring
 * the scene's textures back, and frames pushed at it meanwhile are what froze a phone. A card that has never answered
 * (some never say) is waited for a few frames only, as before.
 */

/** Frames to wait for a card that has never said it finished one. */
export const WAIT_FRAMES = 30
/** Milliseconds to wait for a card that has answered before; after it one frame is let through and the wait starts again. */
export const WAIT_MS = 4000
/** Milliseconds a stage stays still after its tab comes back, while the browser brings the page's surfaces back. */
export const RETURN_REST = 400

/** Whether to go on waiting: `answered` is whether the card ever finished a mark, `frames` and `ms` how long this wait has run. */
export function keepWaiting(answered: boolean, frames: number, ms: number): boolean {
  return answered ? ms < WAIT_MS : frames < WAIT_FRAMES
}

/**
 * The stage's clocks after `away` milliseconds out of sight: the scene goes on from the moment it was left at
 * (`began` moves on by the time away), and the frame before is taken as just drawn, so nothing steps over the gap.
 */
export function clocksAfter(began: number, away: number, now: number): { began: number; lastDrawn: number } {
  return { began: began + Math.max(0, away), lastDrawn: now }
}
