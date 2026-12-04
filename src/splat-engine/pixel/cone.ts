// A lamp that shines one way: a cone with its tip at the lamp. These are the CPU twins of the light pass's `inCone`
// and of the stretch `conesAlong` walks (renderer.ts): change both.

/** How much of a cone lamp's light surfaces outside its cone still get: a lamp's housing and the damp air spill a little. */
export const CONE_SPILL = 0.06
/** The cosine a lamp with no cone is sent with (below any real one). */
export const NO_CONE = -2
/** How near the lamp, in shares of its range, the light in the air stops growing: nearer than this the cone is as bright as it gets. */
export const CONE_NEAR = 0.18
/** How bright the light in the air of a cone is drawn beside the lamp's own color, for a cone that says `air: 1`. */
export const CONE_GAIN = 0.3
/** How many looks the light pass takes along a line of sight through a cone. */
export const CONE_LOOKS = 8

/** The cosines of a cone's edge and of where its light is whole: `angle` degrees from its middle, fading over the outer `soft` share. */
export function coneEdges(angle: number, soft: number): [edge: number, whole: number] {
  const a = (Math.max(1, Math.min(89, angle)) * Math.PI) / 180
  const edge = Math.cos(a)
  // never the same number: a smooth step between equal edges is not defined on a graphics card
  return [edge, Math.max(edge + 1e-4, Math.cos(a * (1 - Math.max(0, Math.min(1, soft)))))]
}

/** How much of a cone lamp reaches along `away`, the way from the lamp to a point (any length): 1 inside, `CONE_SPILL` outside, eased between its edges. */
export function inCone(away: ArrayLike<number>, toward: ArrayLike<number>, angle: number, soft: number): number {
  const l = Math.hypot(away[0], away[1], away[2])
  if (l < 1e-9) return 1
  const [edge, whole] = coneEdges(angle, soft)
  const k = Math.max(0, Math.min(1, ((away[0] * toward[0] + away[1] * toward[1] + away[2] * toward[2]) / l - edge) / (whole - edge)))
  return CONE_SPILL + (1 - CONE_SPILL) * k * k * (3 - 2 * k)
}

/**
 * The stretch of a line (`from` + `way` · t, `way` of any length) that lies inside a cone with its tip at `tip`, down
 * `toward` (length 1), `angle` degrees from middle to edge, and no further than `far` from the tip: [enter, leave] in
 * t, or nothing where the line misses it. A cone and a ball are both convex, so it is one stretch.
 */
export function coneStretch(from: ArrayLike<number>, way: ArrayLike<number>, tip: ArrayLike<number>, toward: ArrayLike<number>, angle: number, far: number): [number, number] | undefined {
  const dot = (a: ArrayLike<number>, b: ArrayLike<number>) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const co = [from[0] - tip[0], from[1] - tip[1], from[2] - tip[2]]
  const ww = dot(way, way)
  // inside the ball of its reach
  const b = dot(co, way) / ww, c = (dot(co, co) - far * far) / ww, disc = b * b - c
  if (disc <= 0) return undefined
  let enter = -b - Math.sqrt(disc), leave = -b + Math.sqrt(disc)
  // inside the cone: (p · toward)² ≥ cos² |p|² on the side `toward` points to
  const c2 = coneEdges(angle, 0)[0] ** 2
  const wv = dot(way, toward), cv = dot(co, toward)
  const A = wv * wv - c2 * ww, B = wv * cv - c2 * dot(way, co), C = cv * cv - c2 * dot(co, co)
  if (Math.abs(A) > 1e-9) {
    const dd = B * B - A * C
    // (a line along the cone's own way always crosses it: through the tip itself, both crossings are the tip)
    if (dd <= 0 && A < 0) return undefined
    const r = Math.sqrt(Math.max(0, dd)), r1 = (-B - r) / A, r2 = (-B + r) / A, lo = Math.min(r1, r2), hi = Math.max(r1, r2)
    if (A < 0) {
      // across the cone: in between the two crossings, if they are on the lit half
      if (cv + wv * (lo + hi) * 0.5 <= 0) return undefined
      enter = Math.max(enter, lo); leave = Math.min(leave, hi)
    } else if (wv > 0) enter = Math.max(enter, hi)
    else leave = Math.min(leave, lo)
  }
  return leave > enter ? [enter, leave] : undefined
}
