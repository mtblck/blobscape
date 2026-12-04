import { compileScene } from '../../splat-engine/sceneDoc.ts'
import { buildVoxels } from '../../splat-engine/voxel.ts'
import { placer } from '../../splat-engine/place.ts'
import type { Skeleton } from '../../splat-engine/rig.ts'
import { cutPixelCreature, cutPixelScene, joinPixelScenes, placePixelScene, withPixelWater, type JoinedScene, type PixelLamp, type PixelPond, type PixelScene, type Vec3 } from '../../splat-engine/pixel/index.ts'
import { WalkingElf } from '../walkingElf.ts'
import { LOOK, WADE_STEPS, WATER_LEVEL, type Pond } from './pond.ts'
import { POND_SCENE, SCALE } from './scene.ts'
import { WADE_SPEED } from './wade.ts'

/**
 * Wading Pond on the pixel renderer (PondNext.tsx), without the drawing: the ruin cut from its description at the
 * description's own size and stood `SCALE` times larger (`placePixelScene` with `whole`, so its distance field, which
 * the candles' shadows are marched through, comes with it), the elf cut as a creature whose surfels bend with all four
 * of their bones, both joined into one scene; how a frame's pose is copied onto that scene's bones from the pond's own
 * skeletons; and the pond's water (water.ts `Water`, stepped on the page, moved by the elf's legs) as the stage takes it.
 */

/** Detail: the grid the ruin is cut on (in the description's units, as the blob engine's page) and the elf's blobs. */
export const POND_DETAIL = [
  { id: 'light', label: 'Light', spacing: 0.034, elf: 12000 },
  { id: 'full', label: 'Full', spacing: 0.02, elf: 20000 },
  { id: 'fine', label: 'Fine', spacing: 0.014, elf: 30000 },
] as const
export type PondDetailId = (typeof POND_DETAIL)[number]['id']

/** What the cut worker is asked: a detail, the elf's look, and a number for the answer. */
export interface PondCutJob { id: number; detail: PondDetailId; look: string }

/** The ruin and the elf cut and joined, with where the elf's bones start among the scene's. */
export interface PondCut { scene: PixelScene; elfBone: number }

/** The ruin's description compiled as the pond's own simulation compiles it (pond.ts), so their bones are the same. */
const compiled = () => compileScene(POND_SCENE, { puffs: false })

/**
 * Cuts the pond for the pixel renderer: the ruin at the description's own size, stood `SCALE` times larger with its
 * distance field, and the elf (the one `Pond` makes, at the detail's blob count and in `look`), joined, ruin first.
 */
export function cutPond(detail: PondDetailId, look: string): PondCut {
  const d = POND_DETAIL.find((x) => x.id === detail) ?? POND_DETAIL[1]
  const c = compiled()
  const ruin = cutPixelScene({ make: (s) => buildVoxels(c.spec(s)), compiled: c, pose: c.pose, loop: c.loop }, { spacing: d.spacing })
  const stood = placePixelScene(ruin, placer([0, 0, 0], { at: [0, 0, 0], turn: 0, size: SCALE }), { whole: true })
  const elf = cutPixelCreature(() => new WalkingElf(d.elf, look, { x: 0, z: 0, heading: 0, speed: 0 }, { steps: WADE_STEPS, pace: WADE_SPEED }).elf)
  const joined: JoinedScene = joinPixelScenes([stood, elf])
  return { scene: joined.scene, elfBone: joined.pieces[1].bone }
}

/**
 * Copies the pond's pose onto the joined scene's skeleton: the ruin's bones as its moves pose them (their slides `SCALE`
 * times longer, since the ruin stands that much larger; its root scale is the placement's, not copied), then the
 * elf's as it wades, its `place` and root scale folded into its root bones (the scene has one place, its own).
 */
export function copyPondPose(p: Pond, sk: Skeleton, elfBone: number) {
  const r = p.scene.skeleton, n = r.bones.length
  sk.rotation.set(r.rotation.subarray(0, n * 4), 0)
  sk.size.set(r.size.subarray(0, n), 0)
  sk.gone.set(r.gone.subarray(0, n), 0)
  sk.lift.set(r.lift.subarray(0, n), 0)
  for (let i = 0; i < n * 3; i++) sk.offset[i] = r.offset[i] * SCALE
  for (let i = 0; i < n; i++) if (r.bones[i].parent < 0) for (let c = 0; c < 3; c++) sk.offset[i * 3 + c] += r.place[c] * SCALE
  const e = p.elf.skeleton, m = e.bones.length, base = elfBone
  sk.rotation.set(e.rotation.subarray(0, m * 4), base * 4)
  sk.offset.set(e.offset.subarray(0, m * 3), base * 3)
  sk.size.set(e.size.subarray(0, m), base)
  sk.gone.set(e.gone.subarray(0, m), base)
  sk.lift.set(e.lift.subarray(0, m), base)
  for (let i = 0; i < m; i++) {
    if (e.bones[i].parent >= 0) continue
    for (let c = 0; c < 3; c++) sk.offset[(base + i) * 3 + c] += e.place[c]
    if (i === 0) sk.size[base] *= e.rootScale
  }
  sk.rootScale = 1
  sk.place.fill(0)
}

/** The pond's water as the stage takes it: its grid and where it is wet, its lowest bed, and how it looks. */
export function pondWater(p: Pond, ripple: number): PixelPond {
  const w = p.water, s = w.spec
  let floor = WATER_LEVEL
  for (let k = 0; k < w.wet.length; k++) if (w.wet[k]) floor = Math.min(floor, p.bed[k])
  return {
    x0: s.x0, z0: s.z0, nx: s.nx, nz: s.nz, cell: s.cell, level: s.level, floor, wet: w.wet, speed: s.speed, damping: s.damping, ripple,
    splash: { r: 0.11, depth: 0.02 },
    body: [...LOOK.body] as Vec3, sky: [...LOOK.sky] as Vec3, horizon: [...(LOOK.horizon ?? LOOK.sky)] as Vec3,
  }
}

/** Lays the pond's water on a cut. */
export function withPond(scene: PixelScene, p: Pond, ripple: number): PixelScene {
  return withPixelWater(scene, pondWater(p, ripple))
}

/** The candles' light at the pond's time as the stage's lamps. */
export function pondLamps(p: Pond): PixelLamp[] {
  return p.lights().map((l) => ({ position: [l.position[0], l.position[1], l.position[2]], color: [l.color[0], l.color[1], l.color[2]], range: l.range }))
}

/** How far the water stands from still: the largest height over its level of any wet cell, in meters. */
export function waterStir(p: Pond): number {
  const { h, wet } = p.water
  let most = 0
  for (let k = 0; k < h.length; k++) if (wet[k]) most = Math.max(most, Math.abs(h[k]))
  return most
}

/** Where the flat view looks for an elf wading at `x`, `z` (and facing `heading`): a little ahead of it, about its middle. */
export const pondLookAt = (x: number, z: number, heading: number): Vec3 => [x + Math.sin(heading) * 0.6, WATER_LEVEL + 0.8, z + Math.cos(heading) * 0.6]
