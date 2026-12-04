import { Blobs, type Vec3 } from '../../splat-core/blobs.ts'
import { mix } from '../body.ts'
import { COATS, foxBones, makeCreature, poseIdle, poseWalk, type Coat } from '../creature.ts'
import { axisAngle, emptySkin, type Skeleton } from '../rig.ts'
import { growFur, quatFromAxes, type FurryPart } from '../fur.ts'
import { flatten, joinBuilt, sculptToCount, smooth, type SculptSpec, type Sculpted } from '../sculpt.ts'
import { cone, ellipsoid } from '../voxel.ts'
import type { SwingSpec } from '../swing.ts'
import type { Species } from './species.ts'

const LABELS: Record<keyof typeof COATS, string> = { red: 'Red', arctic: 'Arctic', silver: 'Silver' }

/** The share of the fox's blobs that are its skin; the rest are strands of fur (fur.ts). */
const SKIN = 0.36

/**
 * The fox of the Creature page, on the bones and moves of the first creature
 * (creature.ts, which the rig lessons still use as it was), its tail hung a
 * little lower and longer. A slim body on long dark legs, a deep chest under
 * a white ruff, a narrow muzzle, big ears dark behind and pale within, amber
 * eyes, and a full brush of a tail tipped in white. The skin is cut the way
 * the pixel scenes are (sculpt.ts) and furred with strands that lie the way
 * a fox's coat runs: back along the body and head, down the legs and chest,
 * out from the cheeks, and out along the tail.
 */
function spec(c: Coat, s: number): SculptSpec & { parts: FurryPart[] } {
  const fat = (r: number) => Math.max(r, s * 0.6)
  // a shade brighter than the lessons' coat, as the old Creature-page fox was: the undercoat and strands darken it
  const fur: Vec3 = [Math.min(1, c.fur[0] * 1.12), Math.min(1, c.fur[1] * 1.12), Math.min(1, c.fur[2] * 1.12)]
  const deep: Vec3 = mix(c.fur, c.dark, 0.28)
  const bones = foxBones()
  const bone = (name: string) => bones.find((b) => b.name === name)!
  // a fox's brush hangs low behind it
  bone('tail1').head = [0, 0.84, -0.58]
  bone('tail1').tail = [0, 0.8, -1.04]
  bone('tail2').head = [0, 0.8, -1.04]
  bone('tail2').tail = [0, 0.7, -1.62]

  // the coat: darker along the spine, pale underneath
  const coat = (_p: Vec3, n: Vec3): Vec3 => {
    if (n[1] < -0.45) return c.pale
    if (n[1] < -0.1) return mix(fur, c.pale, (-0.1 - n[1]) / 0.35)
    return n[1] > 0.7 ? mix(fur, deep, (n[1] - 0.7) / 0.3) : fur
  }
  // the white of the throat and chest, from the chin down between the front legs
  const bib = (p: Vec3, n: Vec3) => n[2] > 0.1 && n[1] < 0.35 && p[1] < 1.02 && Math.abs(p[0]) < 0.14 - (1.1 - p[1]) * 0.04 && p[1] > 0.52 && p[2] > 0.3

  const parts: FurryPart[] = [
    // the body: haunches, a long back and a deep chest
    {
      shape: smooth(0.12, cone([0, 0.8, -0.48], [0, 0.82, 0.3], 0.18, 0.2), ellipsoid([0, 0.8, 0.32], [0.19, 0.25, 0.21]), ellipsoid([0, 0.82, -0.42], [0.17, 0.19, 0.19])),
      color: (p, n) => (bib(p, n) ? c.pale : coat(p, n)), bones: ['hips', 'chest'],
      fur: { length: 0.055, flow: [0, -0.25, -1], lift: 0.3, long: (p, n) => (bib(p, n) ? 1.6 : n[1] < -0.4 ? 0.7 : 1) },
    },
    // the neck under its ruff, running up into the head
    {
      shape: smooth(0.08, cone([0, 0.88, 0.48], [0, 1.12, 0.8], 0.17, 0.12), ellipsoid([0, 0.92, 0.55], [0.18, 0.2, 0.17])),
      color: (p, n) => (bib(p, n) ? c.pale : coat(p, n)), bones: ['chest', 'neck', 'head'],
      // the ruff hangs down the front and lies back along the sides
      fur: { length: 0.08, flow: (_p, n) => (n[2] > 0.2 ? [0, -1, 0.15] : [0, -0.2, -1]), lift: 0.4, wild: 0.5, density: 1.4 },
    },
    // the head: a rounded skull and a long, narrow muzzle
    {
      shape: HEAD,
      color: (p, n) => {
        // the lip line, a shade under the coat (in black it read as a streak across the face, as the line from the eye did)
        if (p[2] > 1.12 && Math.abs(p[1] - (1.125 - (p[2] - 1.04) * 0.12)) < 0.006 && n[1] < 0.2) return deep
        if (n[1] < -0.15 || (p[2] > 1.04 && n[1] < 0.35)) return c.pale
        return coat(p, n)
      },
      bones: ['head'],
      fur: { length: 0.02, flow: (p) => [0, 0.15, p[2] > 1.05 ? 1 : -1], lift: 0.15, wild: 0.25, under: 0.85 },
    },
    // the nose
    { shape: ellipsoid([0, 1.122, 1.33], [0.028, 0.022, 0.024]), color: [0.08, 0.06, 0.06], bones: ['head'] },
    // the brush: full in the middle, tipped white
    {
      shape: smooth(0.1, cone([0, 0.84, -0.58], [0, 0.8, -1.04], 0.07, 0.15), cone([0, 0.8, -1.04], [0, 0.72, -1.52], 0.15, 0.06)),
      color: (p) => (p[2] < -1.46 ? c.pale : fur), bones: ['hips', 'tail1', 'tail2'],
      fur: {
        length: 0.14, flow: [0, -0.12, -1], lift: 0.38, wild: 0.5, density: 1.3,
        long: (p) => 0.6 + 0.5 * Math.min(1, (-0.58 - p[2]) / 0.35),
        color: (p) => (p[2] < -1.5 ? c.pale : p[2] < -1.4 ? mix(fur, c.pale, (-1.4 - p[2]) / 0.1) : fur),
      },
    },
  ]
  for (const x of [1, -1]) {
    const at = (p: Vec3): Vec3 => [p[0] * x, p[1], p[2]]
    const eye = at([0.078, 1.228, 1.035])
    parts.push(
      // cheek ruffs: white tufts that stand out and back under the ears
      {
        shape: ellipsoid(at([0.1, 1.13, 0.9]), [0.07, 0.065, 0.085]), color: c.pale, bones: ['head'],
        fur: { length: 0.065, flow: at([1, -0.45, -0.7]), lift: 0.45, wild: 0.45, density: 1.4 },
      },
      // big ears: dark behind and at the tip, pale within
      {
        shape: flatten(cone(at([0.085, 1.29, 0.87]), at([0.17, 1.57, 0.85]), 0.095, fat(0.014)), 0.42, 0.87),
        color: (p, n) => (p[1] > 1.47 || n[2] < -0.25 ? c.dark : n[2] > 0.3 && p[1] > 1.31 ? c.pale : fur), bones: ['head'],
        // short fur, and pale tufts standing up out of the ear
        fur: { length: 0.018, flow: [0, 1, 0], lift: 0.25, wild: 0.3, long: (p, n) => (n[2] > 0.3 && p[1] < 1.42 ? 2.2 : 1), under: 0.9 },
      },
      // the eye's socket, set into the head: it keeps the head's fur off the eye, and its own discs are left out
      // (`makeFox`), since the eye itself is a few discs laid on by hand (`eyes`)
      { shape: flatten(ellipsoid(eye, [0.026, 0.02, 0.03]), 0.7, eye[2]), color: EYE.amber, bones: ['head'], group: 'eyes' },
    )
  }
  // Legs as a fox's are: in front, a shoulder down to the elbow, a straight forearm and a short pastern that folds
  // back at the wrist; behind, a thigh forward to the knee, a shank slanting back to a high hock, and a long foot
  // slanting forward to the paw. Thigh and shoulder ride the body; the two bones of each leg start at the elbow or
  // the knee, so the wrist and hock are the joints that fold.
  for (const leg of ['fl', 'fr', 'bl', 'br'] as const) {
    const front = leg[0] === 'f'
    const x = (leg[1] === 'l' ? 1 : -1) * (front ? 0.15 : 0.16)
    const top: Vec3 = front ? [x * 0.9, 0.84, 0.44] : [x * 0.9, 0.8, -0.44]
    const j1: Vec3 = front ? [x, 0.6, 0.33] : [x, 0.5, -0.28]
    const j2: Vec3 = front ? [x, 0.13, 0.37] : [x, 0.22, -0.52]
    const foot: Vec3 = front ? [x, 0.0, 0.41] : [x, 0.0, -0.45]
    const upper = bone(`${leg}Upper`), lower = bone(`${leg}Lower`)
    upper.head = j1
    upper.tail = j2
    lower.head = [...j2]
    lower.tail = foot
    // the black stockings reach the elbow in front, the hock behind
    const dark = front ? 0.48 : 0.3
    parts.push(
      {
        shape: smooth(0.05,
          front ? ellipsoid([top[0], 0.72, 0.38], [0.085, 0.15, 0.1]) : ellipsoid([top[0] * 1.05, 0.68, -0.36], [0.1, 0.18, 0.15]),
          cone(top, j1, front ? 0.07 : 0.085, front ? 0.055 : 0.06), cone(j1, j2, front ? 0.045 : 0.05, front ? 0.038 : 0.042), cone(j2, [foot[0], foot[1] + 0.04, foot[2] - (front ? 0.01 : 0.02)], front ? 0.036 : 0.04, 0.035)),
        color: (p, n) => (p[1] < dark ? c.dark : p[1] < dark + 0.06 ? mix(c.dark, coat(p, n), (p[1] - dark) / 0.06) : coat(p, n)), bones: [front ? 'chest' : 'hips', `${leg}Upper`, `${leg}Lower`],
        blend: 0.06,
        fur: { length: 0.025, flow: [0, -1, 0], lift: 0.2, wild: 0.3, long: (p) => (p[1] > dark + 0.05 ? 1.6 : 1) },
      },
      { shape: flatten(ellipsoid([foot[0], 0.035, foot[2] + 0.035], [0.05, 0.04, 0.08]), 1), color: c.dark, bones: [`${leg}Lower`] },
    )
  }
  return { bones, parts, blend: 0.1, skirt: Math.max(0.03, s * 2), light: { ambient: 0.62, shadow: 0.45 } }
}

/**
 * The trot: the first fox's (creature.ts), with legs that fold the way a fox's do. Diagonal pairs swing together;
 * a paw pushes back while it is down and comes forward lifted, the front paw folded back at the wrist and the
 * hind one tucked up at the hock.
 */
export function trot(sk: Skeleton, t: number) {
  poseWalk(sk, t)
  const ph = t * Math.PI * 2 * 1.4
  const X: Vec3 = [1, 0, 0]
  for (const [leg, off] of [['fl', 0], ['br', 0], ['fr', Math.PI], ['bl', Math.PI]] as const) {
    // the swing: the paw goes back while down (sin rising, cos above 0) and forward while lifted
    const swing = Math.sin(ph + off), lift = Math.max(0, -Math.cos(ph + off))
    if (leg[0] === 'f') {
      sk.setRotation(sk.index(`${leg}Upper`), axisAngle(X, 0.4 * swing - 0.25 * lift))
      sk.setRotation(sk.index(`${leg}Lower`), axisAngle(X, 1.5 * lift))
    } else {
      sk.setRotation(sk.index(`${leg}Upper`), axisAngle(X, 0.35 * swing + 0.25 * lift))
      sk.setRotation(sk.index(`${leg}Lower`), axisAngle(X, -0.8 * lift))
    }
  }
  sk.update()
}

/** The head: a rounded skull and a long, narrow muzzle. */
const HEAD = smooth(0.06, ellipsoid([0, 1.2, 0.9], [0.125, 0.115, 0.135]), cone([0, 1.17, 1.0], [0, 1.115, 1.31], 0.075, 0.026))

/**
 * Both discs are black now (Matt, 2026-12-03: amber and black together read muddy at the size an eye is drawn).
 * The eyes, laid on by hand as the whiskers are: an amber disc on the side of the head, facing out of it, with an
 * upright dark pupil just in front. Cut from the head as a part, an eye was two or three discs at the fox's usual
 * detail, lying across the eye's top and bottom: blended, they read as an amber eye with a dark middle, but drawn as
 * hard discs (the pixel renderer) the dark one covered the amber, and the far eye's stood out past the head.
 */
const EYE = { at: [0.078, 1.228, 1.035] as Vec3, iris: [0.013, 0.011] as const, pupil: [0.0028, 0.0075] as const, amber: [0.95, 0.62, 0.12] as Vec3, dark: [0.04, 0.03, 0.03] as Vec3 }
/** Blobs a side: the amber and the pupil. */
const EYE_BLOBS = 2

/** Both eyes on the head's bone: each laid on the head's surface where the socket meets it, facing out. */
function eyes(head: number) {
  const blobs = new Blobs(EYE_BLOBS * 2), skin = emptySkin(EYE_BLOBS * 2)
  const sdf = (p: Vec3) => HEAD.sdf(p[0], p[1], p[2]), e = 0.002
  for (const side of [1, -1]) {
    const c: Vec3 = [EYE.at[0] * side, EYE.at[1], EYE.at[2]]
    const g: Vec3 = [sdf([c[0] + e, c[1], c[2]]) - sdf([c[0] - e, c[1], c[2]]), sdf([c[0], c[1] + e, c[2]]) - sdf([c[0], c[1] - e, c[2]]), sdf([c[0], c[1], c[2] + e]) - sdf([c[0], c[1], c[2] - e])]
    const gl = Math.hypot(...g), n: Vec3 = [g[0] / gl, g[1] / gl, g[2] / gl]
    // out from the socket's middle to the head's surface
    let t = 0
    while (sdf([c[0] + n[0] * t, c[1] + n[1] * t, c[2] + n[2] * t]) < 0 && t < 0.1) t += 0.001
    // the eye's width runs along the head, its height upright across it
    const up0: Vec3 = [0, 1, 0], d = up0[0] * n[0] + up0[1] * n[1] + up0[2] * n[2]
    const ul = Math.hypot(up0[0] - d * n[0], up0[1] - d * n[1], up0[2] - d * n[2])
    const up: Vec3 = [(up0[0] - d * n[0]) / ul, (up0[1] - d * n[1]) / ul, (up0[2] - d * n[2]) / ul]
    const along: Vec3 = [up[1] * n[2] - up[2] * n[1], up[2] * n[0] - up[0] * n[2], up[0] * n[1] - up[1] * n[0]]
    const quat = quatFromAxes(along, up, n)
    for (const [lift, size, color] of [[0.002, EYE.iris, EYE.dark], [0.004, EYE.pupil, EYE.dark]] as const) {
      const at = blobs.push({ center: [c[0] + n[0] * (t + lift), c[1] + n[1] * (t + lift), c[2] + n[2] * (t + lift)], scale: [size[0], size[1], 0.0015], quat, color: [...color], opacity: 1 })
      skin.joints[at * 4] = head
      skin.weights[at * 4] = 1
    }
  }
  return { blobs, skin }
}

/** Whiskers a side, how long they are, and how thick unless `makeFox` is told (a small fox in pixel art needs them thicker to show at all). */
export const WHISKERS = 4
const WHISKER = { length: 0.17, width: 0.0035, color: [0.93, 0.9, 0.84] as Vec3 }

/** The whiskers: one long thin blob each, fanned out and a little back from the sides of the muzzle, on the head's bone. */
function whiskers(head: number, width: number) {
  const blobs = new Blobs(WHISKERS * 2), skin = emptySkin(WHISKERS * 2)
  for (const side of [1, -1]) for (let k = 0; k < WHISKERS; k++) {
    const fan = k / (WHISKERS - 1) - 0.5
    const way: Vec3 = [side, 0.1 - 0.75 * fan, -0.3 + 0.25 * Math.abs(fan)]
    const l = Math.hypot(...way), d: Vec3 = [way[0] / l, way[1] / l, way[2] / l]
    const len = WHISKER.length * (1 - 0.35 * Math.abs(fan))
    const root: Vec3 = [side * 0.036, 1.133 - 0.012 * fan, 1.2 + 0.015 * fan]
    // any two axes square to the whisker
    const x: Vec3 = [0, d[2], -d[1]], xl = Math.hypot(...x)
    const xn: Vec3 = [0, x[1] / xl, x[2] / xl], y: Vec3 = [d[1] * xn[2] - d[2] * xn[1], d[2] * xn[0] - d[0] * xn[2], d[0] * xn[1] - d[1] * xn[0]]
    const at = blobs.push({
      center: [root[0] + d[0] * len * 0.5, root[1] + d[1] * len * 0.5, root[2] + d[2] * len * 0.5],
      scale: [width, width, len * 0.3], quat: quatFromAxes(xn, y, d), color: WHISKER.color, opacity: 1,
    })
    skin.joints[at * 4] = head
    skin.weights[at * 4] = 1
  }
  return { blobs, skin }
}

/** `b` without the blobs of the parts `drop` picks out. */
function withoutParts(b: Sculpted, drop: (part: number) => boolean): Sculpted {
  const keep: number[] = []
  for (let i = 0; i < b.blobs.count; i++) if (!drop(b.partOf[i])) keep.push(i)
  const blobs = new Blobs(keep.length), skin = emptySkin(keep.length), partOf = new Uint16Array(keep.length)
  keep.forEach((i, k) => {
    blobs.push(b.blobs.get(i))
    skin.joints.set(b.skin.joints.subarray(i * 4, i * 4 + 4), k * 4)
    skin.weights.set(b.skin.weights.subarray(i * 4, i * 4 + 4), k * 4)
    partOf[k] = b.partOf[i]
  })
  return { ...b, blobs, skin, partOf }
}

/**
 * Builds the fox with about `count` blobs: a sculpted skin under strands of fur, and whiskers. `look` picks its coat;
 * `whisker` is how thick a whisker is.
 */
export function makeFox(count = 20000, look = 'red', whisker = WHISKER.width) {
  const c = COATS[look as keyof typeof COATS] ?? COATS.red
  const cut = sculptToCount((s) => spec(c, s), count * SKIN, 0.05)
  // the sockets' own discs are left out: the eyes are laid on over them
  const parts = spec(c, cut.spacing).parts
  const skin = withoutParts(cut, (k) => parts[k]?.group === 'eyes')
  const b = growFur(skin, parts, count - WHISKERS * 2 - EYE_BLOBS * 2)
  const head = b.skeleton.index('head')
  const all = joinBuilt(joinBuilt(b, whiskers(head, whisker)), eyes(head))
  return { blobs: all.blobs, skin: all.skin, skeleton: b.skeleton }
}

/**
 * The brush, loose behind the trot (swing.ts): softer toward the tip, but stiff enough to swing well above the trot's
 * own beat, which a looser tail picked up and rang with.
 */
export const FOX_SWING: SwingSpec = { parts: 'tail', chains: [{ bones: ['tail1', 'tail2'], follow: [0.0015, 0.003], bend: 0.001 }], damping: 3 }

/** The fox as a `Species`: how to build it, its looks, its moves and where the camera starts. */
export const FOX: Species = {
  id: 'fox',
  name: 'fox',
  blurb: 'A fox of fourteen bones in a coat of blob strands, with a white ruff, dark stockings and a white-tipped brush, with a trot and a look round.',
  detail: [5000, 20000, 60000, 120000],
  start: 20000,
  looks: (Object.keys(COATS) as (keyof typeof COATS)[]).map((id) => ({ id, label: LABELS[id] })),
  make: makeFox,
  moves: [
    { name: 'trot', label: 'Trot', doing: 'trotting on the spot', seconds: 1 / 1.4, fps: 24, pose: trot },
    { name: 'idle', label: 'Stand', doing: 'standing and looking round', seconds: 4, fps: 12, pose: poseIdle },
  ],
  view: { target: [0, 0.72, 0], distance: 4.2, azimuth: 40, elevation: 12 },
  // the brush trails the trot and swings out on a turn
  swing: FOX_SWING,
}

/**
 * The first fox (creature.ts), as a `Species`: a body of eleven plain capsules with no fur, on the same fourteen bones.
 * It is the fox in `public/rigged-splats/fox.glb`, which the creature element shows on the engine page, and Matt asked
 * for it beside the detailed one. It trots with its own straight-legged trot, which is the one in that file.
 */
export const MINIMALIST_FOX: Species = {
  id: 'minimalist-fox',
  name: 'minimalist fox',
  blurb: 'The first fox made here: eleven plain capsules on fourteen bones, with no fur. It is the fox in the sample file that plays from one tag on the engine page.',
  detail: [1500, 4000, 12000, 40000],
  start: 4000,
  looks: FOX.looks,
  make: (count, look) => makeCreature(count, 7, COATS[look as keyof typeof COATS] ?? COATS.red),
  moves: [
    { name: 'trot', label: 'Trot', doing: 'trotting on the spot', seconds: 1 / 1.4, fps: 24, pose: (sk, t) => { sk.reset(); poseWalk(sk, t) } },
    { name: 'idle', label: 'Stand', doing: 'standing and looking round', seconds: 4, fps: 12, pose: poseIdle },
  ],
  view: FOX.view,
  swing: FOX_SWING,
}
