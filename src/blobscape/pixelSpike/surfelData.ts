import type { Built } from '../../splat-engine/body.ts'

/**
 * A cut as surfels, the form the spike draws: each blob that is solid enough to be a surface becomes a flat disc,
 * given by its middle and its two half-axes in the rest pose, its color, the one bone it rides, the way it faces and how
 * much it glows. 44 bytes a surfel: nine floats (center, long half-axis, short half-axis, each a standard deviation
 * long), four bytes (red, green, blue as sRGB, and the bone), then three signed bytes (its normal: the blob's thinnest
 * axis, which the cutter lays along the surface's way out) and a byte of glow.
 *
 * What is left out, on purpose, for a spike about sharpness: blobs fainter than `SOLID_FROM` (mist, glass, loose
 * sparks: the see-through pass comes later), each blob's third and thinnest axis (a surfel is flat), and every bone
 * but a blob's heaviest (rigid parts are nearly all of a scene).
 */
export const SURFEL_BYTES = 44
/** Blobs under this opacity are not surfaces. */
export const SOLID_FROM = 0.5

export interface Surfels {
  count: number
  /** `count` × `SURFEL_BYTES`. */
  data: ArrayBuffer
  /** How far the furthest surfel's middle is from the origin: the depth range the view needs. */
  reach: number
}

export function surfelsOf(b: Built): Surfels {
  const n = b.blobs.count
  const { center, scale, quat, color, opacity } = b.blobs
  const { joints, weights } = b.skin
  const data = new ArrayBuffer(n * SURFEL_BYTES)
  const f = new Float32Array(data), u8 = new Uint8Array(data), i8 = new Int8Array(data)
  let count = 0, reach = 0
  for (let i = 0; i < n; i++) {
    if (opacity[i] < SOLID_FROM) continue
    const x = quat[i * 4], y = quat[i * 4 + 1], z = quat[i * 4 + 2], w = quat[i * 4 + 3]
    // the blob's own axes: the columns of its rotation
    const cols = [
      [1 - 2 * (y * y + z * z), 2 * (x * y + z * w), 2 * (x * z - y * w)],
      [2 * (x * y - z * w), 1 - 2 * (x * x + z * z), 2 * (y * z + x * w)],
      [2 * (x * z + y * w), 2 * (y * z - x * w), 1 - 2 * (x * x + y * y)],
    ]
    const s = [scale[i * 3], scale[i * 3 + 1], scale[i * 3 + 2]]
    // the two longest axes span the disc
    const thin = s[0] <= s[1] && s[0] <= s[2] ? 0 : s[1] <= s[2] ? 1 : 2
    let a = (thin + 1) % 3, c = (thin + 2) % 3
    if (s[c] > s[a]) [a, c] = [c, a]
    let joint = joints[i * 4], most = weights[i * 4]
    for (let k = 1; k < 4; k++) if (weights[i * 4 + k] > most) { most = weights[i * 4 + k]; joint = joints[i * 4 + k] }
    const o = (count * SURFEL_BYTES) / 4
    for (let k = 0; k < 3; k++) {
      f[o + k] = center[i * 3 + k]
      f[o + 3 + k] = cols[a][k] * s[a]
      f[o + 6 + k] = cols[c][k] * s[c]
    }
    const at = count * SURFEL_BYTES + 36
    for (let k = 0; k < 3; k++) u8[at + k] = Math.max(0, Math.min(255, Math.round(color[i * 3 + k] * 255)))
    u8[at + 3] = joint
    for (let k = 0; k < 3; k++) i8[at + 4 + k] = Math.round(cols[thin][k] * 127)
    u8[at + 7] = b.glow ? b.glow[i] : 0
    reach = Math.max(reach, Math.hypot(center[i * 3], center[i * 3 + 1], center[i * 3 + 2]))
    count++
  }
  return { count, data: count === n ? data : data.slice(0, count * SURFEL_BYTES), reach }
}
