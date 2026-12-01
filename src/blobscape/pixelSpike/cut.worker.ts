import { DIORAMAS } from '../diorama/scenes.ts'
import { SPIKE_SCENES } from './scenes.ts'
import { Skeleton, type Bone } from '../../splat-engine/rig.ts'
import { compileScene, litFor } from '../../splat-engine/sceneDoc.ts'
import { clearGlass, unlit, type Shape } from '../../splat-engine/voxel.ts'
import { distanceField, surfelsOf, type DistanceField, type GlassPart, type WaterInfo } from './surfelData.ts'

/** `plain` cuts the scene with no light baked into its colors, for the view to light itself. */
export interface SpikeJob { id: number; scene: string; spacing: number; plain?: boolean }
/** `solid` surfels come first; the rest are glass. */
export interface SpikeCut { id: number; count: number; solid: number; data: Float32Array; reach: number; bones: Bone[]; seconds: number; field?: DistanceField; water?: WaterInfo; windows?: { at: number[]; half: [number, number]; facing: 'x' | 'z'; floor: number; color: string; seen: number }[] }

/** Moments of the loop a bone is looked at to see whether it ever moves. */
const LOOKS = 12

/**
 * The shapes that stay put and stand in light's way: parts that neither glow nor are marked as casting no shadow, on
 * bones the scene's own pose never moves. Only a scene written as a description has its shapes to hand.
 */
type Compiled = ReturnType<typeof compileScene>

function stillShapes(d: (typeof DIORAMAS)[number], c: Compiled, spacing: number, bones: Bone[]): Shape[] {
  const parts = c.spec(spacing).parts
  const sk = new Skeleton(bones.map((b) => ({ ...b, head: [...b.head] as Bone['head'] })))
  const moves = new Uint8Array(bones.length)
  for (let i = 0; i < LOOKS; i++) {
    d.pose(sk, (i / LOOKS) * d.loop)
    sk.update()
    for (let j = 0; j < bones.length; j++) {
      // a bone at rest carries its blobs nowhere: its skin matrix is the identity
      for (let k = 0; k < 16 && !moves[j]; k++) if (Math.abs(sk.matrix[j * 16 + k] - (k % 5 === 0 ? 1 : 0)) > 1e-4) moves[j] = 1
    }
  }
  const at = new Map(bones.map((b, i) => [b.name, i]))
  return parts.filter((p) => !p.glow && !p.noShadow && !p.glass && (p.opacity ?? 1) >= 0.9 && !moves[at.get(p.bone) ?? 0]).map((p) => p.shape)
}

/** The scene's water for the renderer: its plan with the wet cells asked once each. Lava and potions are not water. */
function waterOf(c: Compiled): WaterInfo | undefined {
  const w = c.water
  if (!w || (w as { lava?: unknown }).lava || (w as { potion?: unknown }).potion) return undefined
  const wet = new Uint8Array(w.nx * w.nz)
  for (let z = 0; z < w.nz; z++) for (let x = 0; x < w.nx; x++) if (w.wet(w.x0 + (x + 0.5) * w.cell, w.z0 + (z + 0.5) * w.cell)) wet[z * w.nx + x] = 255
  return {
    level: w.level, x0: w.x0, z0: w.z0, nx: w.nx, nz: w.nz, cell: w.cell, speed: w.speed, damping: w.damping, ripple: w.ripple, splash: { ...w.splash },
    body: [...w.body] as WaterInfo['body'], sky: [...w.sky] as WaterInfo['sky'], horizon: [...w.horizon] as WaterInfo['horizon'], wet,
    bodies: w.bodies.map((b) => ({ bone: b.bone, at: [...b.at] as [number, number, number], r: b.r })),
  }
}

// The cutting: a scene at a spacing, answered as surfels with the job's number so the page drops stale answers
self.onmessage = (ev: MessageEvent<SpikeJob>) => {
  const { id, scene, spacing, plain } = ev.data
  try {
    const d = [...SPIKE_SCENES, ...DIORAMAS].find((x) => x.id === scene)
    if (!d) throw new Error(`no scene called ${scene}`)
    const from = performance.now()
    // only a scene written as a description has its shapes, its glass and its water's plan to hand
    const c = d.doc ? compileScene(d.byDay ? litFor(d.doc, false, 'always') : d.doc) : undefined
    // glass is drawn see-through by the view, under either light: its parts keep their own paint, and say which way is out
    const glass = new Map<number, GlassPart>()
    c?.spec(spacing).parts.forEach((p, i) => { if (p.glass) glass.set(i, { see: p.glass.see ?? 0.6, mirror: p.glass.mirror ?? 0.3, sdf: p.shape.sdf }) })
    const built = clearGlass(() => (plain ? unlit(() => d.make(spacing)) : d.make(spacing)))
    const s = surfelsOf(built, glass)
    const bones = built.skeleton.bones.map((b) => ({ ...b, head: [...b.head] as Bone['head'] }))
    const field = plain && c ? distanceField(stillShapes(d, c, spacing, bones)) : undefined
    const water = c ? waterOf(c) : undefined
    const windows = c?.windows.map((w) => ({ at: [...w.at], half: [...w.half] as [number, number], facing: w.facing, floor: w.floor ?? 0, color: w.color, seen: w.seen ?? 0.5 }))
    const out: SpikeCut = { id, count: s.count, solid: s.solid, data: s.data, reach: s.reach, bones, seconds: (performance.now() - from) / 1000, field, water, windows }
    ;(self as unknown as Worker).postMessage(out, [s.data.buffer as ArrayBuffer, ...(field ? [field.data.buffer as ArrayBuffer] : []), ...(water ? [water.wet.buffer as ArrayBuffer] : [])])
  } catch (e) {
    ;(self as unknown as Worker).postMessage({ id, error: e instanceof Error ? e.message : String(e) })
  }
}
