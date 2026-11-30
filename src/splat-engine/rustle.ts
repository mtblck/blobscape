/**
 * Rustling: every blob on a bone trembles on its own, as the leaves of a plant do in moving air, while the bone itself
 * holds still or sways. A sway moves a whole plant as one; this is the small motion inside it that a sway can't give,
 * and it costs nothing per bone: a blob's way and beat come from a hash of its index.
 *
 * A bone carries it in the same two spare slots as dissolving (dissolve.ts), told apart by the sign: `Skeleton.gone`
 * below 0 is how far its blobs tremble (world units, as minus that), and `Skeleton.lift` is then where in its beat the
 * bone is (0 to 1, the share of a beat gone by). A blob takes the blend of its bones', as for dissolving.
 *
 * The GPU (`deformBlob` in engine.ts), `SplatWorld.deformCPU` and `skinCenters` all follow `rustled`; change them
 * together.
 */
import { lodRank } from './lod.ts'

/** Mixed into a blob's index for the way it trembles. */
export const RUSTLE_WAY = 0x68e31da4
/** Mixed into a blob's index for where in its beat it starts, and how many of its own beats it makes in one of the bone's. */
export const RUSTLE_BEAT = 0x1b56c4e9
/** Most beats of its own a blob makes in one of the bone's: each makes 1 to this many, so neighbors never move in step. */
export const RUSTLE_BEATS = 3
/** How far up or down a blob trembles, as a share of how far it trembles across: leaves mostly flutter sideways. */
export const RUSTLE_UP = 0.35

/** How a bone sets itself rustling: `by` (world units) is how far its blobs tremble, `beat` (0 to 1) where in its beat it is. */
export function setRustle(gone: Float32Array, lift: Float32Array, b: number, by: number, beat: number) {
  gone[b] = -Math.max(0, by)
  lift[b] = ((beat % 1) + 1) % 1
}

/**
 * How far blob `i` has moved when its bones' blend of `gone` is below 0 (rustling by `-gone`) and of `lift` is `beat`:
 * writes the move (x, y, z) into `out` and returns it; nothing when `gone` is 0 or over (whole, or dissolving).
 */
export function rustled(i: number, gone: number, beat: number, out: Float32Array | number[] = [0, 0, 0]) {
  if (!(gone < 0)) { out[0] = out[1] = out[2] = 0; return out }
  const by = -gone
  const turn = lodRank((i ^ RUSTLE_WAY) >>> 0) * Math.PI * 2, h = lodRank((i ^ RUSTLE_BEAT) >>> 0)
  const beats = 1 + Math.floor(h * RUSTLE_BEATS)
  const s = Math.sin((beat * beats + h) * Math.PI * 2) * by
  out[0] = Math.cos(turn) * s
  out[1] = Math.sin(turn * 2) * RUSTLE_UP * s
  out[2] = Math.sin(turn) * s
  return out
}
