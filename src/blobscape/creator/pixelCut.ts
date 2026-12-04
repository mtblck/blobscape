import { compileProject, type SceneProject } from '../../splat-engine/project.ts'
import { buildVoxels } from '../../splat-engine/voxel.ts'
import { cutPixelCreature, cutPixelScene, type PixelScene } from '../../splat-engine/pixel/index.ts'
import { cut, placedCreature, type CutJob } from './cut.ts'
import { creatureLook, isCreature, libraryCreature, libraryProp } from './library.ts'
import { isModel, type ModelJob } from './models.ts'

/**
 * What Scene Creator asks to have cut for the pixel renderer: a project's land or one of its props, on a grid of
 * `spacing`. A prop written as a description is cut where it was written, at the grid its size where it stands asks
 * for, and the page sets it down (`placePixelScene`), so turning or moving it cuts nothing; a creature is cut standing
 * where it is placed with its whole skin (`cutPixelCreature`), and a model of the visitor's own as the old cut makes it.
 */
export type PixelPieceJob =
  | { kind: 'land'; project: SceneProject; spacing: number; model?: ModelJob }
  | { kind: 'prop'; project: SceneProject; i: number; spacing: number; model?: ModelJob }

/** A piece cut: the cut, and whether it already stands where its prop is placed. */
export interface PixelPiece { scene: PixelScene; placed: boolean }

/** What the worker is sent and what it answers. */
export interface PixelPieceAsk { id: number; job: PixelPieceJob }
export type PixelPieceDone = { id: number; piece: PixelPiece } | { id: number; error: string }

// one project is compiled once and kept while the jobs that follow ask for its pieces
let kept: { key: string; cp: ReturnType<typeof compileProject> } | undefined
const compiled = (project: SceneProject) => {
  const key = JSON.stringify(project)
  if (kept?.key !== key) kept = { key, cp: compileProject(project, libraryProp) }
  return kept.cp
}

/** Whether a job's piece is written as a description (and so is cut where it was written, with its paint a pixel at a time). */
export function described(job: PixelPieceJob): boolean {
  const ref = job.kind === 'land' ? job.project.land : job.project.props[job.i].prop
  return !(typeof ref === 'string' && (isCreature(ref) || isModel(ref)))
}

/** Cuts one piece. */
export function cutPiece(job: PixelPieceJob): PixelPiece {
  if (job.kind === 'prop') {
    // a creature bends on all four of its bones and stretches between them (pixel/creature.ts), cut with no light in
    // it for the stage to light, standing where it is placed
    const placed = job.project.props[job.i], c = isCreature(placed.prop) ? libraryCreature(placed.prop) : undefined
    if (c) return { scene: cutPixelCreature(() => placedCreature(c, placed, job.spacing, creatureLook(placed.prop as string))), placed: true }
  }
  if (!described(job)) {
    // the old cut's blobs, with no light in them and no stand-in shadow, as surfels in their own colors
    const built = cut({ ...job, plain: true, bare: true } as CutJob)
    return { scene: cutPixelScene({ make: () => built }, { spacing: job.spacing, live: true }), placed: true }
  }
  const cp = compiled(job.project)
  const c = job.kind === 'land' ? cp.land.c : cp.props[job.i].c
  // a prop is cut at the size it was written, so its grid where it stands is the land's
  const spacing = job.kind === 'land' ? job.spacing : job.spacing / cp.props[job.i].placed.size
  const scene = cutPixelScene({ make: (s) => buildVoxels(c.spec(s)), compiled: c, pose: (sk, t) => c.pose(sk, t), loop: cp.loop }, { spacing, live: true })
  return { scene, placed: job.kind === 'land' }
}
