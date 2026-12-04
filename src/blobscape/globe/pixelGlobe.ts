import { cutPixelScene, joinPixelScenes, playableScene, type PixelScene, type TimeId } from '../../splat-engine/pixel/index.ts'
import type { SceneDoc } from '../../splat-engine/sceneDoc.ts'
import { globeScene } from './globeScene.ts'
import type { Globe } from './snow.ts'

// Snow Globe on the pixel renderer (SnowGlobeNext.tsx): what the page and its cut worker say to each other, and the cut.

/** Detail: the scene is cut on a grid this share of the dome's radius, so every globe has as many art pixels to a surfel. */
export const GLOBE_DETAILS = [{ id: 'standard', label: 'Standard', per: 72 }, { id: 'fine', label: 'Fine', per: 144 }, { id: 'finest', label: 'Finest', per: 216 }] as const
export type GlobeDetail = (typeof GLOBE_DETAILS)[number]['id']
/** The glass and the plinth are cut no finer than this share of the dome's radius: they are smooth, and their paint is worked out a pixel at a time. */
export const VESSEL_PER = 70

/** A scene to cut: which, how fine (`per`: the dome's radius over the grid's spacing, or a spacing of its own), in which time of day. */
export interface GlobeCutJob { id: number; scene: string; per: number; spacing?: number; time?: TimeId }
/** The cut: the scene and its vessel joined, the descriptions they were cut from and the dome. */
export interface GlobeCutDone { id: number; scene: PixelScene; doc: SceneDoc; globe: Globe; spacing: number }

/** Cuts a scene under its glass: the scene at the detail asked for, the plinth and the glass coarser, joined (the scene first, so its bones keep their names). */
export function cutGlobe(job: GlobeCutJob): Omit<GlobeCutDone, 'id'> {
  const { doc, vessel, globe } = globeScene(job.scene)
  const spacing = job.spacing ?? globe.radius / job.per
  const scene = cutPixelScene(playableScene(doc, { time: job.time }).source, { spacing, live: true })
  const glass = cutPixelScene(playableScene(vessel).source, { spacing: Math.max(spacing, globe.radius / VESSEL_PER), live: true })
  return { scene: joinPixelScenes([scene, glass]).scene, doc, globe, spacing }
}
