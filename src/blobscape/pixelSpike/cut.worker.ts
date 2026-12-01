import { DIORAMAS } from '../diorama/scenes.ts'
import { Skeleton, type Bone } from '../../splat-engine/rig.ts'
import { compileScene, litFor } from '../../splat-engine/sceneDoc.ts'
import { unlit, type Shape } from '../../splat-engine/voxel.ts'
import { distanceField, surfelsOf, type DistanceField } from './surfelData.ts'

/** `plain` cuts the scene with no light baked into its colors, for the view to light itself. */
export interface SpikeJob { id: number; scene: string; spacing: number; plain?: boolean }
export interface SpikeCut { id: number; count: number; data: Float32Array; reach: number; bones: Bone[]; seconds: number; field?: DistanceField }

/** Moments of the loop a bone is looked at to see whether it ever moves. */
const LOOKS = 12

/**
 * The shapes that stay put and stand in light's way: parts that neither glow nor are marked as casting no shadow, on
 * bones the scene's own pose never moves. Only a scene written as a description has its shapes to hand.
 */
function stillShapes(d: (typeof DIORAMAS)[number], spacing: number, bones: Bone[]): Shape[] {
  if (!d.doc) return []
  const parts = compileScene(d.byDay ? litFor(d.doc, false, 'always') : d.doc).spec(spacing).parts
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
  return parts.filter((p) => !p.glow && !p.noShadow && (p.opacity ?? 1) >= 0.9 && !moves[at.get(p.bone) ?? 0]).map((p) => p.shape)
}

// The cutting: a scene at a spacing, answered as surfels with the job's number so the page drops stale answers
self.onmessage = (ev: MessageEvent<SpikeJob>) => {
  const { id, scene, spacing, plain } = ev.data
  try {
    const d = DIORAMAS.find((x) => x.id === scene)
    if (!d) throw new Error(`no scene called ${scene}`)
    const from = performance.now()
    const built = plain ? unlit(() => d.make(spacing)) : d.make(spacing)
    const s = surfelsOf(built)
    const bones = built.skeleton.bones.map((b) => ({ ...b, head: [...b.head] as Bone['head'] }))
    const field = plain ? distanceField(stillShapes(d, spacing, bones)) : undefined
    const out: SpikeCut = { id, count: s.count, data: s.data, reach: s.reach, bones, seconds: (performance.now() - from) / 1000, field }
    ;(self as unknown as Worker).postMessage(out, [s.data.buffer as ArrayBuffer, ...(field ? [field.data.buffer as ArrayBuffer] : [])])
  } catch (e) {
    ;(self as unknown as Worker).postMessage({ id, error: e instanceof Error ? e.message : String(e) })
  }
}
