import { fromOklab, toOklab } from '../../splat-core/color.ts'

/**
 * A themed palette as a grade, not a limit (Matt, 2026-12-01: keep Ember, Pico, Pocket and the rest, with no limit on
 * their size). Each palette color stands for a whole ramp: its own hue from dark to light, strongest at its own
 * lightness. A color is graded by moving it toward the ramps it lies nearest, keeping its own lightness within the
 * palette's range, so the picture takes the theme's hues with as many steps between them as it needs, and a color
 * that is in the palette comes back as itself.
 *
 * `gradeLut` works it out once for a cube of colors (a byte each of red, green and blue, red fastest), which the
 * renderer reads as a 3D texture after lighting and before the colors are rounded.
 */
export type Rgb = readonly [number, number, number]

/** How much lightness counts beside hue when a color looks for its ramp: little, so a dark brown finds the browns. */
const LIGHT_WEIGHT = 0.12
/** How sharply a color keeps to its nearest ramp rather than mixing neighbors. */
const KEEP = 3
/** The most a ramp's strength of color grows away from its own lightness. */
const MOST_GROWTH = 1.5

/** How strong a color can be at a lightness: nothing at black and at white, most in between. */
const room = (l: number) => Math.sin(Math.PI * Math.min(1, Math.max(0, l))) ** 0.6

/** A grader for a palette given as sRGB bytes: sRGB 0 to 1 in, sRGB 0 to 1 out. An empty palette changes nothing. */
export function grader(palette: readonly Rgb[]): (c: Rgb) => [number, number, number] {
  if (!palette.length) return (c) => [c[0], c[1], c[2]]
  const labs = palette.map((p) => toOklab([p[0] / 255, p[1] / 255, p[2] / 255]))
  const low = Math.min(...labs.map((p) => p[0])), high = Math.max(...labs.map((p) => p[0]))
  return (c) => {
    const [l0, a, b] = toOklab(c)
    const l = Math.min(high, Math.max(low, l0))
    let wa = 0, wb = 0, sum = 0
    for (const p of labs) {
      // this palette color's ramp at the color's lightness
      const k = Math.min(MOST_GROWTH, room(l) / Math.max(1e-3, room(p[0])))
      const qa = p[1] * k, qb = p[2] * k
      const d = (a - qa) ** 2 + (b - qb) ** 2 + LIGHT_WEIGHT * (l - p[0]) ** 2
      const w = 1 / (d + 1e-6) ** KEEP
      wa += w * qa; wb += w * qb; sum += w
    }
    return fromOklab([l, wa / sum, wb / sum])
  }
}

/** The grade as a cube `size` a side: RGBA bytes, red fastest, then green, then blue. */
export function gradeLut(palette: readonly Rgb[], size = 32): Uint8Array {
  const grade = grader(palette), out = new Uint8Array(size ** 3 * 4)
  let at = 0
  for (let b = 0; b < size; b++) for (let g = 0; g < size; g++) for (let r = 0; r < size; r++) {
    const c = grade([r / (size - 1), g / (size - 1), b / (size - 1)])
    out[at++] = Math.round(c[0] * 255); out[at++] = Math.round(c[1] * 255); out[at++] = Math.round(c[2] * 255); out[at++] = 255
  }
  return out
}
