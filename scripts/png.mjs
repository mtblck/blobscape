/**
 * Reads and writes plain PNG pictures in Node with nothing but zlib: 8 bits a channel, gray, RGB, palette or RGBA,
 * not interlaced, which is what screenshots and pixel-art tools save.
 */
import { inflateSync, deflateSync, crc32 } from 'node:zlib'

/** A PNG's pixels as RGBA bytes. */
export function readPng(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (view.getUint32(0) !== 0x89504e47) throw new Error('not a PNG picture')
  let at = 8, width = 0, height = 0, kind = 0, palette, clear
  const packed = []
  while (at < bytes.length) {
    const size = view.getUint32(at), name = String.fromCharCode(...bytes.subarray(at + 4, at + 8)), body = bytes.subarray(at + 8, at + 8 + size)
    if (name === 'IHDR') {
      width = view.getUint32(at + 8); height = view.getUint32(at + 12); kind = body[9]
      if (body[8] !== 8 || body[12] !== 0) throw new Error('only PNGs with 8 bits a channel and no interlacing are read: save it again as a plain PNG')
    } else if (name === 'PLTE') palette = body
    else if (name === 'tRNS') clear = body
    else if (name === 'IDAT') packed.push(body)
    at += 12 + size
  }
  const n = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[kind]
  if (!n) throw new Error('a PNG color type this reader does not know')
  const raw = inflateSync(Buffer.concat(packed)), stride = width * n
  const px = new Uint8Array(height * stride)
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)), o = y * stride
    for (let x = 0; x < stride; x++) {
      const a = x >= n ? px[o + x - n] : 0, b = y ? px[o + x - stride] : 0, c = x >= n && y ? px[o + x - stride - n] : 0
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c)
      px[o + x] = line[x] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter]
    }
  }
  const data = new Uint8ClampedArray(width * height * 4)
  for (let i = 0; i < width * height; i++) {
    const s = px.subarray(i * n, i * n + n)
    const rgba = kind === 0 ? [s[0], s[0], s[0], 255] : kind === 2 ? [s[0], s[1], s[2], 255] : kind === 3 ? [palette[s[0] * 3], palette[s[0] * 3 + 1], palette[s[0] * 3 + 2], clear?.[s[0]] ?? 255] : kind === 4 ? [s[0], s[0], s[0], s[1]] : s
    data.set(rgba, i * 4)
  }
  return { width, height, data }
}

/** RGBA bytes as a PNG. */
export function writePng({ width, height, data }) {
  const raw = Buffer.alloc(height * (width * 4 + 1))
  for (let y = 0; y < height; y++) raw.set(data.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1)
  const chunk = (name, body) => {
    const out = Buffer.alloc(12 + body.length)
    out.writeUInt32BE(body.length, 0); out.write(name, 4, 'latin1'); out.set(body, 8)
    out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length)
    return out
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 6, 0, 0, 0], 8)
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
