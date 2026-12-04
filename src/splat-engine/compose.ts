import { withMaterials } from './materials.ts'
import type { Vec3 } from '../splat-core/blobs.ts'
import { placer, type Placer } from './place.ts'
import { AUTUMN, LEAVES_EACH, joinPalettes, leafFall, litLand, refit, type Placed, type PropDoc, type PropRef, type SceneProject } from './project.ts'
import { MAX_FIRES, moveAxis, type SpeckDoc, type BoneDoc, type FireDoc, type LightDoc, type MoveAxis, type MoveDoc, type PartDoc, type SceneDoc } from './sceneDoc.ts'

/**
 * A scene written as a land and props set down on it (a `SceneProject`, the same thing Scene Creator saves) made into
 * one ordinary description, so Diorama, every style, the weather and the water draw it as they draw any scene.
 *
 * The props are named, not copied: a scene that sets down the library's stone lantern gets the lantern as the library
 * has it today, so a change to a prop (its light, its sway) reaches every scene that uses it (Matt, 2026-11-21).
 *
 * The land comes as it is (its sky, air, water, light, look and camera are the scene's). Each prop's parts keep their
 * shapes and paint as written and say where they were set down (`PartDoc.placed`); its bones, moves and lights are
 * moved, turned and sized here, and its bones renamed `<prop><i>/<bone>` so two of one prop never share a name.
 */
export function composeScene(project: SceneProject, find: (id: string) => PropDoc | undefined): SceneDoc {
  const get = (ref: PropRef, at: string): PropDoc => {
    const p = typeof ref === 'string' ? find(ref) : ref
    if (!p) throw new Error(`${project.name}: ${at} names "${String(ref)}", which is not a prop`)
    return p
  }
  const land = get(project.land, 'land')
  // materials are written out onto the parts first, so the land's and each prop's go with their own parts
  const ground = litLand(refit(withMaterials(land.doc), project.loop), project.light)
  const bones: BoneDoc[] = [...(ground.bones ?? [])]
  const parts: PartDoc[] = [...ground.parts]
  const moves: MoveDoc[] = [...(ground.moves ?? [])]
  const lights: LightDoc[] = [...(ground.lights ?? [])]
  const fires: FireDoc[] = [...(ground.fires ?? [])]
  // a scene has one pool: the land's water or lava, or else the first potion a prop brings (a cauldron's), where it was set down
  let potion = ground.water || ground.lava ? undefined : ground.potion
  const palettes = [ground.palette]
  // what rides the land's water or pushes through it, from the props set down in it
  const floats = [...(ground.water?.floats ?? [])], bodies = [...(ground.water?.bodies ?? [])]
  // falling leaves come down from under each leafy prop's crown, onto whatever is under it
  const leaves: SpeckDoc[] = []
  // and what hangs in each prop's own air
  const carried: SpeckDoc[] = []
  project.props.forEach((placed, i) => {
    const prop = get(placed.prop, `props[${i}]`)
    const doc = refit(withMaterials(prop.doc), project.loop)
    palettes.push(doc.palette)
    const prefix = `${slug(prop.name)}${i}/`
    // a speck's bone keeps its ~ first, which is how it is told apart
    const name = (b: string) => (b.startsWith('~') ? `~${prefix}${b.slice(1)}` : prefix + b)
    const t = placer(prop.foot, placed)
    const fall = project.light?.weather === 'leaves' ? leafFall(prop) : undefined
    if (fall) {
      const corners = [0, 1, 2, 3].map((k) => t.point([k & 1 ? fall.to[0] : fall.from[0], fall.to[1], k & 2 ? fall.to[2] : fall.from[2]]))
      const lo = [0, 2].map((a) => Math.min(...corners.map((c) => c[a]))), hi = [0, 2].map((a) => Math.max(...corners.map((c) => c[a])))
      const bottom = t.point(fall.from)[1]
      leaves.push({ kind: 'leaves', count: LEAVES_EACH, colors: AUTUMN, size: fall.size * placed.size, land: true, from: [lo[0], bottom, lo[1]], to: [hi[0], corners[0][1], hi[1]] })
    }
    // what hangs in its own air (a chimney's smoke) comes with it, its box set down where it was (a turned box is the box round it)
    for (const sp of doc.air?.specks ?? []) {
      const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => t.point([k & 1 ? sp.to[0] : sp.from[0], k & 4 ? sp.to[1] : sp.from[1], k & 2 ? sp.to[2] : sp.from[2]]))
      const lo = [0, 1, 2].map((a) => Math.min(...corners.map((c) => c[a]))) as Vec3, hi = [0, 1, 2].map((a) => Math.max(...corners.map((c) => c[a]))) as Vec3
      carried.push({ ...sp, from: lo, to: hi, ...(sp.size !== undefined ? { size: sp.size * t.size } : {}), ...(sp.long !== undefined ? { long: sp.long * t.size } : {}), ...(sp.wind ? { wind: [sp.wind[0] * t.size, sp.wind[1] * t.size] as [number, number] } : {}), ...(lampsAlways(placed) && sp.lit === 'dark' ? { lit: 'always' as const } : {}) })
    }
    const at = t.same ? undefined : { foot: [...prop.foot] as Vec3, at: [...placed.at] as Vec3, turn: placed.turn, size: placed.size }
    for (const b of doc.bones ?? []) bones.push({ name: name(b.name), at: t.point(b.at), ...(b.parent ? { parent: name(b.parent) } : {}) })
    for (const p of doc.parts) {
      if (p.placed) throw new Error(`${project.name}: ${prop.name} is made of placed parts itself, which cannot be set down again`)
      parts.push({ ...p, ...(p.bone ? { bone: name(p.bone) } : {}), ...(at ? { placed: at } : {}), ...(lampsAlways(placed) && p.lit === 'dark' ? { lit: 'always' as const } : {}) })
    }
    if (ground.water && prop.water) {
      for (const f of prop.water.rides ?? []) floats.push({ bone: name(f.bone), at: t.point(f.at), size: f.size * t.size })
      for (const b of prop.water.wakes ?? []) bodies.push({ bone: name(b.bone), at: t.point(b.at), r: b.r * t.size, ...(b.draft !== undefined ? { draft: b.draft * t.size } : {}) })
    }
    if (doc.potion && !potion && !ground.water && !ground.lava) {
      const p = doc.potion, c = t.point([p.at[0], p.level, p.at[1]])
      potion = { ...p, at: [c[0], c[2]], level: c[1], r: p.r * t.size, ...(p.pop !== undefined ? { pop: p.pop * t.size } : {}), ...(p.cell !== undefined ? { cell: Math.min(0.1, Math.max(0.012, p.cell * t.size)) } : {}) }
    }
    if (!placed.still) for (const m of doc.moves ?? []) moves.push(placedMove({ ...m, bone: name(m.bone) }, t, placed.phase ?? 0))
    // its fires come with it, as far as the scene has room, and its lights that name them follow them to their places in the scene's list
    const firesFrom = fires.length
    for (const f of doc.fires ?? []) fires.push({ ...f, at: t.point(f.at), r: f.r * t.size, ...(f.height !== undefined ? { height: f.height * t.size } : {}), ...(lampsAlways(placed) && f.lit === 'dark' ? { lit: 'always' as const } : {}) })
    for (const l of doc.lights ?? []) {
      const { fire, ...light } = l
      lights.push({
        ...light, at: t.point(l.at), range: l.range * t.size,
        ...(l.bone ? { bone: name(l.bone) } : {}),
        ...(fire !== undefined && firesFrom + fire < MAX_FIRES ? { fire: firesFrom + fire } : {}),
        ...(l.clear !== undefined ? { clear: l.clear * t.size } : {}),
        ...(l.circle ? { circle: { ...l.circle, r: l.circle.r * t.size } } : {}),
        ...(l.cone ? { cone: { ...l.cone, toward: t.dir(l.cone.toward) } } : {}),
        ...(lampsAlways(placed) && l.lit === 'dark' ? { lit: 'always' as const } : {}),
      })
    }
  })
  const palette = joinPalettes(palettes).map(([r, g, b]) => `#${[r, g, b].map((c) => c.toString(16).padStart(2, '0')).join('')}`)
  return {
    ...ground,
    name: project.name,
    loop: project.loop,
    palette,
    camera: project.camera ? { ...ground.camera, ...project.camera } : ground.camera,
    bones,
    parts,
    moves,
    lights,
    ...(fires.length ? { fires: fires.slice(0, MAX_FIRES) } : {}),
    ...(potion ? { potion } : {}),
    ...(ground.water ? { water: { ...ground.water, floats: floats.slice(0, 12), bodies: bodies.slice(0, 12) } } : {}),
    ...(leaves.length || carried.length ? { air: { ...ground.air, specks: withSpecks([...(ground.air?.specks ?? []), ...carried], leaves) } } : {}),
  }
}

const lampsAlways = (p: Placed) => p.lit === 'always'

/** The land's specks and the props' own, as far as the scene has room for them (eight swarms, 300 specks), then as many falls of leaves as fit. */
function withSpecks(own: SpeckDoc[], leaves: SpeckDoc[]): SpeckDoc[] {
  const kept: SpeckDoc[] = []
  let n = 0
  for (const sp of own) if (kept.length < 8 && n + sp.count <= 300) { kept.push(sp); n += sp.count }
  return [...kept, ...leaves.slice(0, Math.max(0, Math.min(8 - kept.length, Math.floor((300 - n) / LEAVES_EACH))))]
}

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'prop'

/** An axis turned with its prop: still a letter where it lands on one, with the sign moved into the move. */
function placedAxis(a: MoveAxis, t: Placer): { axis: MoveAxis; sign: number } {
  if (t.same) return { axis: a, sign: 1 }
  const v = t.dir(moveAxis(a))
  for (const [k, i] of [['x', 0], ['y', 1], ['z', 2]] as const) if (Math.abs(Math.abs(v[i]) - 1) < 1e-6) return { axis: k, sign: Math.sign(v[i]) }
  return { axis: v.map((c) => Math.round(c * 1e6) / 1e6) as Vec3, sign: 1 }
}

/** A move as its prop was set down: turns about the turned axis, slides along the turned way and as far times the size, `phase` of the loop later. */
function placedMove(m: MoveDoc, t: Placer, phase: number): MoveDoc {
  const later = phase ? { phase: (m.phase ?? 0) + phase * m.times - Math.floor((m.phase ?? 0) + phase * m.times) } : {}
  switch (m.kind) {
    case 'spin': { const { axis, sign } = placedAxis(m.axis, t); return { ...m, axis, times: m.times * sign, ...later } }
    case 'sway': { const { axis, sign } = placedAxis(m.axis, t); return { ...m, axis, degrees: m.degrees * sign, ...later } }
    case 'bob': case 'drift': case 'pass': return { ...m, by: t.dir(m.by).map((c) => c * t.size) as Vec3, ...later }
    case 'dissolve': return { ...m, ...(m.by !== undefined ? { by: m.by * t.size } : {}), ...later }
    case 'rustle': return { ...m, by: m.by * t.size, ...later }
    default: return { ...m, ...later }
  }
}
