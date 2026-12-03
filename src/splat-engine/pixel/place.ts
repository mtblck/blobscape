import type { Bone } from '../rig.ts'
import type { Placer } from '../place.ts'
import type { PixelScene } from './cut.ts'
import { PAINT_WIDTH } from './paint.ts'
import { MORPH_FLOATS, SKIN_FLOATS, SURFEL_FLOATS, type DistanceField, type WaterInfo } from './surfels.ts'

/**
 * A cut set down somewhere else: every surfel and bone moved, turned and sized by a placement (`placer` in place.ts),
 * and every paint's map back to where it was written carried through it, so paint worked out a pixel at a time stays
 * on the thing. Nothing is cut again, so a prop cut once where it was written is set down, turned and moved for the
 * cost of a copy; a creature's skin and morphs (creature.ts) go with it. The cut handed in is left as it was. What belongs to a place and not to a thing (the distance field,
 * water, windows) is kept only by a placement that changes nothing; a stage that joins placed pieces makes a field of their surfels (`joinPixelScenes`). Its grid's spacing is sized with it, so blocks
 * stay whole cells of the cut.
 *
 * With `whole` the cut is a whole place (a scene written at one size and stood larger, say) that is only moved and sized,
 * not turned: its distance field, water and windows are moved and sized with it and kept. A placement that turns it
 * keeps none of them, whole or not, since the field's grid and the water's lie along the world's axes.
 */
export function placePixelScene(scene: PixelScene, t: Placer, { whole = false }: { whole?: boolean } = {}): PixelScene {
  if (t.same) return scene
  const data = new Float32Array(scene.data)
  let reach = 0
  for (let k = 0; k < scene.count; k++) {
    const o = k * SURFEL_FLOATS
    const c = t.point(data.subarray(o, o + 3))
    data.set(c, o)
    for (const a of [4, 8]) { const v = t.dir(data.subarray(o + a, o + a + 3)); data[o + a] = v[0] * t.size; data[o + a + 1] = v[1] * t.size; data[o + a + 2] = v[2] * t.size }
    reach = Math.max(reach, Math.hypot(c[0], c[1], c[2]))
  }
  const bones: Bone[] = scene.bones.map((b) => ({ ...b, head: t.point(b.head), tail: b.tail && t.point(b.tail) }))
  let paints = scene.paints
  if (paints) {
    // a material's three rows take a point of the scene to where its paint was written: now by way of the placement's way back
    const table = new Float32Array(paints.data)
    const o = t.back([0, 0, 0])
    const cols = [0, 1, 2].map((k) => { const e = [0, 0, 0]; e[k] = 1; const b = t.back(e); return [b[0] - o[0], b[1] - o[1], b[2] - o[2]] })
    for (let m = 1; m <= paints.materials; m++) {
      for (let r = 0; r < 3; r++) {
        const at = (m * 4 + 1 + r) * 4, row = [paints.data[at], paints.data[at + 1], paints.data[at + 2], paints.data[at + 3]]
        for (let k = 0; k < 3; k++) table[at + k] = row[0] * cols[k][0] + row[1] * cols[k][1] + row[2] * cols[k][2]
        table[at + 3] = row[0] * o[0] + row[1] * o[1] + row[2] * o[2] + row[3]
      }
    }
    if (table.length % (PAINT_WIDTH * 4) !== 0) throw new Error('a paint table is whole rows')
    paints = { data: table, rows: paints.rows, materials: paints.materials }
  }
  // the stand-ins ride the same bones, set down with the thing; which bones are still does not change
  const standIns = scene.standIns?.map((c) => ({ bone: c.bone, a: t.point(c.a) as [number, number, number], b: t.point(c.b) as [number, number, number], r: c.r * t.size }))
  // A creature's skin keeps its bones; how its weights change across the skin is a gradient, which turns with the
  // placement and shrinks as it grows (the same change over a longer way). Its morphs' moves and shape changes are
  // ways in the thing, turned and sized as its axes are.
  let skin = scene.skin
  if (skin) {
    skin = new Float32Array(skin)
    for (let k = 0; k < scene.count; k++) for (let g = 7; g < SKIN_FLOATS; g += 3) {
      const o = k * SKIN_FLOATS + g, v = t.dir(skin.subarray(o, o + 3))
      for (let r = 0; r < 3; r++) skin[o + r] = v[r] / t.size
    }
  }
  let morphs = scene.morphs
  if (morphs) {
    const m = new Float32Array(morphs.data)
    for (let o = 0; o < m.length; o += MORPH_FLOATS) {
      for (const a of [0, 4, 8, 12]) { const v = t.dir(m.subarray(o + a, o + a + 3)); for (let r = 0; r < 3; r++) m[o + a + r] = v[r] * t.size }
      m[o + 3] *= t.size
    }
    morphs = { ...morphs, data: m }
  }
  const kept = whole && Math.abs(t.q[0]) + Math.abs(t.q[1]) + Math.abs(t.q[2]) < 1e-9
  return {
    count: scene.count, solid: scene.solid, data, reach, bones, paints, seconds: scene.seconds, spacing: scene.spacing === undefined ? undefined : scene.spacing * t.size, still: scene.still, standIns, skin, morphs,
    windows: kept ? scene.windows.map((w) => ({ ...w, at: t.point(w.at), half: [w.half[0] * t.size, w.half[1] * t.size] as [number, number], floor: t.point([0, w.floor, 0])[1] })) : [],
    ...(kept && scene.field ? { field: placedField(scene.field, t) } : {}),
    ...(kept && scene.water ? { water: placedWater(scene.water, t) } : {}),
    sunReach: kept && scene.sunReach !== undefined ? scene.sunReach * t.size : undefined,
  }
}

/** A distance field moved and sized with its place (no turn): its corner moved, its cells and the distance a byte stands for sized. */
function placedField(f: DistanceField, t: Placer): DistanceField {
  const min = t.point(f.min)
  return { ...f, min: [min[0], min[1], min[2]], cell: f.cell * t.size, reach: f.reach * t.size }
}

/** A scene's water moved and sized with its place (no turn): its grid, levels, speed and what rides on it. */
function placedWater(w: WaterInfo, t: Placer): WaterInfo {
  const o = t.point([w.x0, w.level, w.z0]), s = t.size
  return {
    ...w, x0: o[0], z0: o[2], level: o[1], floor: t.point([0, w.floor, 0])[1], cell: w.cell * s, speed: w.speed * s,
    splash: { r: w.splash.r * s, depth: w.splash.depth * s },
    bodies: w.bodies.map((b) => ({ ...b, at: t.point(b.at) as [number, number, number], r: b.r * s })),
    ...(w.glints ? { glints: { ...w.glints, reach: w.glints.reach * s } } : {}),
  }
}
