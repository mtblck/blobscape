import { DIORAMAS } from '../diorama/scenes.ts'
import type { Bone } from '../../splat-engine/rig.ts'
import { unlit } from '../../splat-engine/voxel.ts'
import { surfelsOf } from './surfelData.ts'

/** `plain` cuts the scene with no light baked into its colors, for the view to light itself. */
export interface SpikeJob { id: number; scene: string; spacing: number; plain?: boolean }
export interface SpikeCut { id: number; count: number; data: ArrayBuffer; reach: number; bones: Bone[]; seconds: number }

// The spike's cutting: a scene at a spacing, answered as surfels with the job's number so the page drops stale answers
self.onmessage = (ev: MessageEvent<SpikeJob>) => {
  const { id, scene, spacing, plain } = ev.data
  try {
    const d = DIORAMAS.find((x) => x.id === scene)
    if (!d) throw new Error(`no scene called ${scene}`)
    const from = performance.now()
    const built = plain ? unlit(() => d.make(spacing)) : d.make(spacing)
    const s = surfelsOf(built)
    const out: SpikeCut = { id, count: s.count, data: s.data, reach: s.reach, bones: built.skeleton.bones.map((b) => ({ ...b, head: [...b.head] as Bone['head'] })), seconds: (performance.now() - from) / 1000 }
    ;(self as unknown as Worker).postMessage(out, [s.data])
  } catch (e) {
    ;(self as unknown as Worker).postMessage({ id, error: e instanceof Error ? e.message : String(e) })
  }
}
