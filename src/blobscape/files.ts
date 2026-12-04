import { type Action, savedAs, track } from '../shared/count.ts'

/** File sizes the way people read them. */
export const kb = (bytes: number) => (bytes < 1e6 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`)

/**
 * Saves bytes as a file on the visitor's device, through a temporary link. Nothing is uploaded. Counted by its type
 * (`savedAs`: a video, a picture or a 3D file), or as `as` says (null counts nothing; the name is never sent).
 */
export function download(bytes: Uint8Array | Blob, name: string, type = 'model/gltf-binary', as: Action | null = savedAs(type)) {
  const url = URL.createObjectURL(bytes instanceof Blob ? bytes : new Blob([bytes as BlobPart], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
  if (as) track(as)
}
