/**
 * A cut kept as a file (a "baked" cut): `packPixelScene` writes a `PixelScene` as bytes and `unpackPixelScene` reads
 * one back exactly, so a scene cut once offline, finer than a page would wait for, is fetched in place of being cut.
 *
 * The file: `BAKED_MAGIC`, the header's length (a u32, little end first), the header as JSON, then every typed array of the
 * scene one after another, deflated. The header is the scene itself with each typed array replaced by where its bytes
 * are (`{ $a: kind, at, length, stride }`), so a field added to a `PixelScene` later is kept with no change here.
 * Before deflating, each array's bytes are laid out a byte plane at a time across its records (`stride` bytes a
 * record: a surfel's 64): the first byte of every record, then the second, and so on. Floats that are alike differ
 * mostly in their low bytes, so planes of high bytes are long runs, and the file comes out a third to a half the size.
 *
 * `inMortonOrder` (a bake's choice, not the file's) puts the solid surfels, and then the glass ones, in order along a
 * space-filling curve, so neighbors in the table are neighbors in the scene, which is what a renderer needs to cull a
 * stretch of the table at a time. It does not make the file smaller (the windmill's came out a tenth larger: the
 * cutter's own order, a part at a time, already keeps like with like). A cut with a skin, morphs or a record of where
 * its surfels came from is left as it is, since those name surfels by their place in the table.
 */
import type { PixelScene } from './cut.ts'
import { SURFEL_FLOATS } from './surfels.ts'

/** What a baked cut's bytes begin with; the digit is the file's version. */
export const BAKED_MAGIC = 'BPIX1\n'

const KINDS = { Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, Int16Array, Int8Array, Uint8ClampedArray, Float64Array } as const
type Kind = keyof typeof KINDS
type Typed = InstanceType<(typeof KINDS)[Kind]>
interface Ref { $a: Kind; at: number; length: number; stride: number }
const kindOf = (v: unknown): Kind | undefined => (Object.keys(KINDS) as Kind[]).find((k) => v instanceof KINDS[k] && v.constructor === KINDS[k])

/** Bytes laid out a plane at a time: byte 0 of every `stride`-byte record, then byte 1, and so on (what is left over at the end stays as it is). */
export function shuffled(bytes: Uint8Array, stride: number): Uint8Array {
  const n = Math.floor(bytes.length / stride), out = new Uint8Array(bytes.length)
  for (let b = 0, o = 0; b < stride; b++) for (let i = 0, k = b; i < n; i++, k += stride) out[o++] = bytes[k]
  out.set(bytes.subarray(n * stride), n * stride)
  return out
}
/** `shuffled` undone. */
export function unshuffled(bytes: Uint8Array, stride: number): Uint8Array {
  const n = Math.floor(bytes.length / stride), out = new Uint8Array(bytes.length)
  for (let b = 0, o = 0; b < stride; b++) for (let i = 0, k = b; i < n; i++, k += stride) out[k] = bytes[o++]
  out.set(bytes.subarray(n * stride), n * stride)
  return out
}

async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  return new Uint8Array(await new Response(new Blob([bytes as BlobPart]).stream().pipeThrough(stream)).arrayBuffer())
}

/** A cut as a baked file's bytes. Reading them back with `unpackPixelScene` gives the same cut, number for number. */
export async function packPixelScene(scene: PixelScene): Promise<Uint8Array> {
  const parts: Uint8Array[] = []
  let at = 0
  const walk = (v: unknown, key: string): unknown => {
    const kind = kindOf(v)
    if (kind) {
      const a = v as Typed
      // a surfel table's record (and a skin's, laid out the same way) is `SURFEL_FLOATS` floats; anything else is shuffled a number at a time
      const stride = a.BYTES_PER_ELEMENT * ((key === 'data' || key === 'skin') && kind === 'Float32Array' && a.length % SURFEL_FLOATS === 0 ? SURFEL_FLOATS : 1)
      const ref: Ref = { $a: kind, at, length: a.length, stride }
      parts.push(shuffled(new Uint8Array(a.buffer, a.byteOffset, a.byteLength), stride))
      at += a.byteLength
      return ref
    }
    if (Array.isArray(v)) return v.map((x) => walk(x, key))
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && typeof x !== 'function').map(([k, x]) => [k, walk(x, k)]))
    return v
  }
  const header = new TextEncoder().encode(JSON.stringify(walk(scene, '')))
  const raw = new Uint8Array(at)
  let o = 0
  for (const p of parts) { raw.set(p, o); o += p.length }
  const body = await through(raw, new CompressionStream('deflate-raw'))
  const magic = new TextEncoder().encode(BAKED_MAGIC)
  const out = new Uint8Array(magic.length + 4 + header.length + body.length)
  out.set(magic)
  new DataView(out.buffer).setUint32(magic.length, header.length, true)
  out.set(header, magic.length + 4)
  out.set(body, magic.length + 4 + header.length)
  return out
}

/** The cut a baked file holds. Throws when the bytes are not a baked cut this version reads, or are cut short. */
export async function unpackPixelScene(bytes: Uint8Array): Promise<PixelScene> {
  const magic = new TextEncoder().encode(BAKED_MAGIC)
  if (bytes.length < magic.length + 4 || magic.some((b, i) => bytes[i] !== b)) throw new Error('not a baked cut (or one from another version)')
  const length = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(magic.length, true)
  const from = magic.length + 4
  if (from + length > bytes.length) throw new Error('the baked cut is cut short')
  const header: unknown = JSON.parse(new TextDecoder().decode(bytes.subarray(from, from + length)))
  const raw = await through(bytes.subarray(from + length), new DecompressionStream('deflate-raw'))
  const walk = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(walk)
    if (v && typeof v === 'object') {
      const r = v as Partial<Ref>
      if (typeof r.$a === 'string') {
        const K = KINDS[r.$a as Kind]
        if (!K || !(r.at! >= 0) || !(r.length! >= 0) || r.at! + r.length! * K.BYTES_PER_ELEMENT > raw.length) throw new Error('the baked cut is cut short')
        // a copy on its own buffer, so it starts where its numbers need it to and can be handed to a worker or the card
        const own = unshuffled(raw.subarray(r.at!, r.at! + r.length! * K.BYTES_PER_ELEMENT), r.stride || K.BYTES_PER_ELEMENT)
        return new K(own.buffer as ArrayBuffer, 0, r.length)
      }
      return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]))
    }
    return v
  }
  const scene = walk(header) as PixelScene
  if (!(scene.count >= 0) || !(scene.data instanceof Float32Array) || scene.data.length !== scene.count * SURFEL_FLOATS || !Array.isArray(scene.bones)) throw new Error('the baked cut does not hold a scene')
  return scene
}

/** A place's Morton code on a grid 1024 cells a side: the bits of x, y and z taken in turn. */
function morton(x: number, y: number, z: number): number {
  const spread = (v: number) => { v = (v | (v << 16)) & 0x030000ff; v = (v | (v << 8)) & 0x0300f00f; v = (v | (v << 4)) & 0x030c30c3; return (v | (v << 2)) & 0x09249249 }
  return (spread(x) | (spread(y) << 1) | (spread(z) << 2)) >>> 0
}

/**
 * The same cut with its solid surfels, and then its glass ones, in order along a space-filling curve through their
 * middles. A cut that names surfels by their place (a skin, morphs, `from`) is handed back as it is.
 */
export function inMortonOrder(scene: PixelScene): PixelScene {
  if (scene.skin || scene.morphs || scene.from || !scene.count) return scene
  const d = scene.data, n = scene.count, r = scene.reach || 1
  const code = new Uint32Array(n)
  const cell = (v: number) => Math.max(0, Math.min(1023, Math.floor(((v / r) * 0.5 + 0.5) * 1024)))
  for (let i = 0; i < n; i++) code[i] = morton(cell(d[i * SURFEL_FLOATS]), cell(d[i * SURFEL_FLOATS + 1]), cell(d[i * SURFEL_FLOATS + 2]))
  const order = new Uint32Array(n)
  for (let i = 0; i < n; i++) order[i] = i
  // each stretch by itself, ties in the order they were cut, so the same cut always bakes to the same bytes
  const by = (a: number, b: number) => code[a] - code[b] || a - b
  order.subarray(0, scene.solid).sort(by)
  order.subarray(scene.solid).sort(by)
  const data = new Float32Array(d.length)
  for (let i = 0; i < n; i++) data.set(d.subarray(order[i] * SURFEL_FLOATS, (order[i] + 1) * SURFEL_FLOATS), i * SURFEL_FLOATS)
  return { ...scene, data }
}

/**
 * The same cut with its numbers rounded to steps far finer than can be seen: each middle to a 64th of the cut's spacing
 * or finer, each half-axis to a 256th, glow and a surfel's two own numbers to a 256th. The steps are powers of two, so
 * the low bits of every such float are zero and a baked file of it is a third to a quarter the size (the lighthouse at
 * three times Standard: 30 MB exact, 6.9 MB rounded). A cut with no `spacing` is rounded by a 3,000th of its reach.
 * Whole numbers in the record (bones, paint, ids, kind) are never touched, nor is a skin or a morph.
 */
export function roundedCut(scene: PixelScene): PixelScene {
  const spacing = scene.spacing ?? (scene.reach || 1) / 3000
  const step = (per: number) => 2 ** Math.floor(Math.log2(spacing / per))
  const middle = step(64), axis = step(256), share = 1 / 256
  const data = new Float32Array(scene.data)
  for (let i = 0; i < data.length; i += SURFEL_FLOATS) {
    for (let k = 0; k < 3; k++) data[i + k] = Math.round(data[i + k] / middle) * middle
    for (let k = 4; k < 7; k++) data[i + k] = Math.round(data[i + k] / axis) * axis
    for (let k = 8; k < 11; k++) data[i + k] = Math.round(data[i + k] / axis) * axis
    for (let k = 13; k < 16; k++) data[i + k] = Math.round(data[i + k] / share) * share
  }
  return { ...scene, data }
}
