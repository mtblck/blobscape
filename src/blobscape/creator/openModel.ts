import { readRiggedGlb } from '../../splat-engine/glb.ts'
import { openGlb, readMeshGlb, readObj, type MeshFile } from '../../splat-engine/meshFile.ts'
import { meshBounds } from '../../splat-engine/meshShape.ts'
import { readSkinnedGlb } from '../../splat-engine/skinnedModel.ts'
import { MeshFileError } from '../../splat-engine/meshFile.ts'
import { readSplatFile } from '../../splat-core/importer.ts'
import { isMeshGlb, rigFromModel } from '../modelRig.ts'
import { stillActor } from '../scan/studio.ts'
import { landFromScan } from './scanLand.ts'
import { OPEN_MOST, SCATTERED, meshModelFrom, modelFrom, openShare, rawTexture, scatteredStill, type ModelProp, type RawImage, type SplatModel } from './models.ts'
import type { ModelFile } from './store.ts'

/**
 * A model of the visitor's own read from its file in the browser (Props mode's Open a model, #367 to #369): a rigged
 * splat .glb plays its moves; a rigged mesh .glb is covered in blobs on its bones; a still mesh (.obj with its .mtl
 * text, or a .glb) is cut on the scene's grid when it is closed and covered in blobs when it isn't (`open`); a splat
 * scan kept for a land (#381) is read as one (`scanModel`). Models of whole scenes (#380) are read elsewhere.
 */
export async function readModel(mf: ModelFile): Promise<{ model: ModelProp; open: boolean }> {
  const { file, bytes } = mf
  if (mf.scan) return { model: await scanModel(mf), open: false }
  let m: ModelProp
  if (/\.glb$/i.test(file)) {
    try {
      m = modelFrom(readRiggedGlb(bytes), file, bytes)
    } catch (e) {
      if (!isMeshGlb(e)) throw e
      m = isSkinned(bytes)
        ? { ...modelFrom(await rigFromModel(bytes, file, SCATTERED), file, bytes, skinnedTall(bytes)), scattered: true }
        : await meshModel(readMeshGlb(bytes), file, bytes)
    }
  } else m = await meshModel(readObj(new TextDecoder().decode(bytes), mf.mtl), file, bytes)
  if (m.kind === 'mesh' && openShare(m.mesh) > OPEN_MOST) return { model: { ...modelFrom(scatteredStill(m.mesh, m.name, m.images.map(rawTexture)), file, bytes, m.tall), scattered: true }, open: true }
  return { model: m, open: false }
}

/** A still mesh as a model, its textures decoded here (the cut worker takes their pixels). */
export async function meshModel(f: MeshFile, name: string, bytes: Uint8Array): Promise<ModelProp> {
  const images = await Promise.all(f.images.map((im) => decodeImage(im.bytes, im.mime).catch((): RawImage => ({ width: 1, height: 1, data: new Uint8ClampedArray([255, 255, 255, 255]) }))))
  return meshModelFrom(f.mesh, images, name, bytes)
}

/** A .glb's image as pixels. */
export async function decodeImage(bytes: Uint8Array, mime: string): Promise<RawImage> {
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: mime }))
  const c = new OffscreenCanvas(bitmap.width, bitmap.height)
  const g = c.getContext('2d')!
  g.drawImage(bitmap, 0, 0)
  const { data, width, height } = g.getImageData(0, 0, bitmap.width, bitmap.height)
  bitmap.close()
  return { width, height, data }
}

/** How tall a skinned .glb's mesh stands in its own units, before it is fitted. */
function skinnedTall(bytes: Uint8Array): number | undefined {
  try { const { min, max } = meshBounds(readSkinnedGlb(bytes, 'model').mesh); return max[1] - min[1] } catch { return undefined }
}

/** Whether a .glb's mesh has a skin (a rigged mesh, not a still one). */
function isSkinned(bytes: Uint8Array): boolean {
  try { return !!openGlb(bytes).json.skins?.length } catch { return false }
}

/** Most blobs a scan for a land is read with, on a phone and elsewhere: the rest of the room is for props. */
export const SCAN_MOST = { phone: 200_000, other: 400_000 }

/** A splat scan as a land (#381): read, leveled and cleaned, and kept as a model on one still bone. */
export async function scanModel(mf: ModelFile): Promise<SplatModel> {
  const phone = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
  const { blobs } = await readSplatFile(mf.bytes.slice().buffer, mf.file, phone ? SCAN_MOST.phone : SCAN_MOST.other)
  const land = landFromScan(blobs)
  if (!land.count) throw new MeshFileError('Nothing was left of the scan once it was cleaned')
  const name = mf.file.replace(/\.[^.]*$/, '')
  return { ...modelFrom({ name, ...stillActor(land), clips: [] }, mf.file, mf.bytes), scan: true }
}
