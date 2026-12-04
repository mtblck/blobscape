/**
 * A melt (pure): soft shapes joined smoothly into one surface that changes every frame, such as the wax of a lava lamp,
 * drawn by the pixel renderer by marching each art pixel's line of sight through its distance (renderer.ts
 * `MELT_FRAG`), so it is round to the pixel with no surfels to cut again. It is written into the picture's buffers
 * before the light, as any surface is: lit a pixel at a time, behind glass and tinted by it, and glowing where it is
 * hot. `meltDistance` is the CPU twin of the shader's distance (change both).
 *
 * Shapes are `MELT_FLOATS` numbers each, in the melt's own frame (`PixelMelt.at` is its origin in the scene):
 *
 *   ellipsoid (kind 0): middle xyz, kind | the way it is drawn out xyz (unit), its radius that way |
 *                       its radius across, how far its join reaches, its heat (0 to 1), its wobble's phase
 *   tube (kind 1):      one end xyz, kind | the other end xyz, its radius at the first |
 *                       its radius at the second, how far its join reaches, its heat, 0
 *
 * Every shape is joined to those before it by a smooth minimum over its own reach (the pool first; a cubic one, so the
 * surface's curvature runs on smoothly across a join and no band of light shows where the join starts), and the whole
 * is kept inside an upright container (a radius a height, `container`).
 */

type Vec3 = [number, number, number]

/** The most shapes a melt has. */
export const MAX_MELT_SHAPES = 32
/** Numbers a shape. */
export const MELT_FLOATS = 12
/** How many radii the container's profile is given as, evenly from its floor to its top. */
export const MELT_RADII = 24
/** How deep a shape's wobble runs, as a share of its radius across, and how fine it is (waves a unit). */
export const MELT_WOBBLE = 0.07

/** A melt as it stands at a moment (`PixelStage.setMelt`). Lengths are in the scene's units, in the melt's own frame. */
export interface PixelMelt {
  /** Where the melt's own frame stands in the scene (its floor's middle). */
  at: Vec3
  /** The shapes, `MELT_FLOATS` numbers each (see melt.ts). */
  shapes: Float32Array
  /** How many shapes there are, at most `MAX_MELT_SHAPES`. */
  count: number
  /**
   * A layer of it on the container's floor: how deep it lies, how hot it is (0 to 1), how much its top swells, and how
   * far in from the wall its top rounds down to meet the wall (left out or 0, it meets it square). Left out, none.
   */
  pool?: { depth: number; heat: number; swell: number; edge?: number }
  /** The upright container it is kept in: its height, its radius at `MELT_RADII` even heights from its floor to its top, and how far in from the wall the melt stops. */
  container: { height: number; radii: ArrayLike<number>; inset: number }
  /** Its color where it is cold (sRGB, 0 to 1). */
  cool: Vec3
  /** Its color where it is hottest (sRGB, 0 to 1). */
  hot: Vec3
  /** How much of its own light its hottest part gives, 0 to 1. */
  glow: number
  /** How thick (the scene's units) it must be along a line of sight for that line to see its hot core. */
  core: number
  /** The seconds its skin's wobble and the pool's swell are at. */
  time: number
  /** The part number its pixels carry, for the lines drawn between things. Left out, one no scene uses. */
  part?: number
  /** How deep its skin's wobble runs, as a share of a shape's radius across. Left out, `MELT_WOBBLE`. */
  wobble?: number
  /** How far its hot core whitens it where a line of sight runs through it thickly, 0 to 1. Left out, 0.45. */
  shine?: number
  /** How much darker it is where its skin is seen at a slant, 0 to 1. Left out, 0.3. */
  rim?: number
}

/** How far a pool's top comes down where it meets the wall, as a share of its `edge`. */
const POOL_DROP = 0.6

const smin = (a: number, b: number, k: number) => {
  if (k <= 0) return Math.min(a, b)
  const h = Math.max(k - Math.abs(a - b), 0) / k
  return Math.min(a, b) - h * h * h * k * (1 / 6)
}

/** The container's radius at a height over its floor. */
export function meltRadius(m: PixelMelt, y: number) {
  const r = m.container.radii, n = r.length
  const u = Math.max(0, Math.min(1, y / m.container.height)) * (n - 1), i = Math.min(n - 2, Math.floor(u)), f = u - i
  return r[i] + (r[i + 1] - r[i]) * f
}

/** How far a point (in the melt's own frame) is from the melt's surface, negative inside, and how hot the nearest shape is. */
export function meltDistance(m: PixelMelt, x: number, y: number, z: number): { distance: number; heat: number } {
  let d = 1e9, heat = 0, best = 1e9
  if (m.pool) {
    const p = m.pool
    const swell = Math.sin(x * 31 + m.time * 0.7) * Math.sin(z * 27 - m.time * 0.5) * p.depth * p.swell
    // near the wall its top rounds down to meet the glass, as wax that does not wet it does
    const edge = p.edge ?? 0
    let top = p.depth + swell, slope = 0
    if (edge > 0) {
      const w = Math.max(0, Math.hypot(x, z) - (meltRadius(m, p.depth) - m.container.inset - edge)) / edge
      top -= edge * POOL_DROP * w * w
      slope = 2 * POOL_DROP * w
    }
    d = best = (y - top) / Math.sqrt(1 + slope * slope)
    heat = p.heat
  }
  const s = m.shapes
  for (let i = 0; i < Math.min(m.count, MAX_MELT_SHAPES); i++) {
    const o = i * MELT_FLOATS
    let e: number
    const px = x - s[o], py = y - s[o + 1], pz = z - s[o + 2]
    if (s[o + 3] < 0.5) {
      const ux = s[o + 4], uy = s[o + 5], uz = s[o + 6], ra = s[o + 7], rc = s[o + 8]
      const l = px * ux + py * uy + pz * uz
      const qx = px - l * ux, qy = py - l * uy, qz = pz - l * uz
      const q = Math.sqrt(qx * qx + qy * qy + qz * qz)
      const k0 = Math.hypot(l / ra, q / rc), k1 = Math.hypot(l / (ra * ra), q / (rc * rc))
      e = k1 > 1e-12 ? (k0 * (k0 - 1)) / k1 : -Math.min(ra, rc)
      const w = s[o + 11]
      e += rc * (m.wobble ?? MELT_WOBBLE) * Math.sin(px * 40 + w) * Math.sin(py * 33 - w * 0.7) * Math.sin(pz * 37 + w * 1.3)
    } else {
      const bx = s[o + 4] - s[o], by = s[o + 5] - s[o + 1], bz = s[o + 6] - s[o + 2], len2 = bx * bx + by * by + bz * bz
      const t = len2 > 0 ? Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / len2)) : 0
      e = Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (s[o + 7] + (s[o + 8] - s[o + 7]) * t)
    }
    // its heat blends with what it joins across the same reach its surface does, so a join shows no seam of color
    const k = s[o + 9]
    if (d >= 1e8) heat = s[o + 10]
    else if (k > 0) heat += (s[o + 10] - heat) * Math.max(0, Math.min(1, 0.5 + (0.5 * (d - e)) / k))
    else if (e < d) heat = s[o + 10]
    best = Math.min(best, e)
    d = d >= 1e8 ? e : smin(d, e, k)
  }
  const wall = Math.hypot(x, z) - (meltRadius(m, Math.max(0, y)) - m.container.inset)
  return { distance: Math.max(d, wall), heat }
}

/** The shader's half: the melt's distance (twin of `meltDistance`), set up with the uniforms `meltUniforms` names. */
export const MELT_GLSL = `
uniform vec4 uMelt[${MAX_MELT_SHAPES * 3}];
uniform int uMeltCount;
uniform vec4 uPool;
uniform float uPoolEdge;
uniform float uRadii[${MELT_RADII}];
uniform float uMeltHeight, uMeltInset, uMeltTime, uWobble;
float gHeat;
float meltRadius(float y) {
  float u = clamp(y / uMeltHeight, 0., 1.) * ${(MELT_RADII - 1).toFixed(1)};
  int i = min(int(floor(u)), ${MELT_RADII - 2});
  float f = u - float(i);
  float a = uRadii[i], b = uRadii[i + 1];
  return a + (b - a) * f;
}
float smin(float a, float b, float k) {
  if (k <= 0.) return min(a, b);
  float h = max(k - abs(a - b), 0.) / k;
  return min(a, b) - h * h * h * k * (1. / 6.);
}
float meltAt(vec3 p) {
  float d = 1e9, best = 1e9;
  gHeat = 0.;
  if (uPool.w > 0.5) {
    float swell = sin(p.x * 31. + uMeltTime * 0.7) * sin(p.z * 27. - uMeltTime * 0.5) * uPool.x * uPool.z;
    float top = uPool.x + swell, slope = 0.;
    if (uPoolEdge > 0.) {
      float w = max(0., length(p.xz) - (meltRadius(uPool.x) - uMeltInset - uPoolEdge)) / uPoolEdge;
      top -= uPoolEdge * ${POOL_DROP} * w * w;
      slope = ${2 * POOL_DROP} * w;
    }
    d = best = (p.y - top) / sqrt(1. + slope * slope);
    gHeat = uPool.y;
  }
  for (int i = 0; i < uMeltCount; i++) {
    vec4 a = uMelt[i * 3], b = uMelt[i * 3 + 1], c = uMelt[i * 3 + 2];
    vec3 q = p - a.xyz;
    // far from this shape's reach it changes nothing: skip its distance
    float e;
    if (a.w < 0.5) {
      float bound = length(q) - max(b.w, c.x) * 1.2 - c.y;
      if (bound > d + c.y && bound > best) continue;
      float l = dot(q, b.xyz);
      float s = length(q - l * b.xyz);
      float k0 = length(vec2(l / b.w, s / c.x)), k1 = length(vec2(l / (b.w * b.w), s / (c.x * c.x)));
      e = k1 > 1e-12 ? k0 * (k0 - 1.) / k1 : -min(b.w, c.x);
      e += c.x * uWobble * sin(q.x * 40. + c.w) * sin(q.y * 33. - c.w * 0.7) * sin(q.z * 37. + c.w * 1.3);
    } else {
      vec3 ba = b.xyz - a.xyz;
      float len2 = dot(ba, ba), t = len2 > 0. ? clamp(dot(q, ba) / len2, 0., 1.) : 0.;
      e = length(q - ba * t) - mix(b.w, c.x, t);
    }
    if (d >= 1e8) gHeat = c.z;
    else if (c.y > 0.) gHeat = mix(gHeat, c.z, clamp(0.5 + 0.5 * (d - e) / c.y, 0., 1.));
    else if (e < d) gHeat = c.z;
    best = min(best, e);
    d = d >= 1e8 ? e : smin(d, e, c.y);
  }
  float wall = length(p.xz) - (meltRadius(max(0., p.y)) - uMeltInset);
  return max(d, wall);
}
`
