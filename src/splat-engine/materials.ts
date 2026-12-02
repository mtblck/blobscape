import type { PaintDoc, PartDoc, SceneDoc } from './sceneDoc.ts'

/** Named materials: a paint, its ramp and whether it is glass, written once in a description and named by its parts. */

/**
 * Named materials: a scene's description may list materials by name (`materials: { grass: { paint, ramp } }`) and give
 * a part `material: 'grass'` in place of a paint of its own. One edit to the material then changes every part of it.
 * A material holds what a surface is made of: its paint, the colors it leans to in shade and in full light (`ramp`), and
 * whether it is glass. What a part says for itself comes first.
 */
export interface MaterialDoc {
  /** Its paint. */
  paint: PaintDoc
  /** The color its paint leans to in shade, then in full light: see `PartDoc.ramp`. */
  ramp?: [string, string]
  /** Glass: see `PartDoc.glass`. */
  glass?: PartDoc['glass']
}

/** A part with its paint in hand: what every part is once its material has been written out. */
export type PaintedPart = PartDoc & { paint: PaintDoc }

/**
 * The description with every part's material written out onto the part (paint, ramp, glass; the part's own first) and
 * the names gone, so nothing after this needs to know materials exist: a prop cut out of the scene or set down in
 * another carries its paint with it. The same description comes back when it names no materials.
 */
export function withMaterials(doc: SceneDoc): SceneDoc {
  if (!doc.materials && !doc.parts.some((p) => p.material !== undefined)) return doc
  const { materials, ...rest } = doc
  return {
    ...rest,
    parts: doc.parts.map((p) => {
      if (p.material === undefined) return p
      const m = materials?.[p.material]
      if (!m) throw new Error(`${doc.name}: a part names the material "${p.material}", which the scene does not list`)
      const { material: _, ...own } = p
      return { ...own, paint: p.paint ?? m.paint, ...(p.ramp ?? m.ramp ? { ramp: p.ramp ?? m.ramp } : {}), ...(p.glass ?? m.glass ? { glass: p.glass ?? m.glass } : {}) }
    }),
  }
}

/** A part's paint: every part has one once `withMaterials` has run. */
export function paintOf(p: PartDoc): PaintDoc {
  if (p.paint === undefined) throw new Error('a part has neither a paint nor a material written out')
  return p.paint
}
