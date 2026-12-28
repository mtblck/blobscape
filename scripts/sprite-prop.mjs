/**
 * Turns a flat picture (a pixel-art sprite seen from the side) into a rigged splat .glb, by a recipe that says how
 * thick each part is, where the bones are and how they move (src/splat-engine/spriteLift.ts, docs/sprite-props.md).
 * Needs no browser and no build.
 *
 *   npm run sprite -- fish.png fish.recipe.json             writes fish.glb beside the recipe
 *   npm run sprite -- fish.png fish.recipe.json out.glb     somewhere else
 *   npm run sprite -- fish.png fish.recipe.json --map       also fish.parts.png: the sprite at 6 times its size, each
 *                                                           part tinted its own color and each bone a dot, to check
 *                                                           the recipe's outlines against the picture
 *
 * The .glb opens on Splat Creatures (Open a rigged .glb: every move plays, and sprite sheets are baked from it)
 * and in Scene Creator (Props, Open a model).
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { artPixels, liftSprite, spriteMask, spriteParts } from '../src/splat-engine/spriteLift.ts'
import { writeRiggedGlb } from '../src/splat-engine/glb.ts'
import { readPng, writePng } from './png.mjs'

const args = process.argv.slice(2)
const files = args.filter((a) => !a.startsWith('--'))
if (files.length < 2) { console.error('usage: npm run sprite -- <picture.png> <recipe.json> [out.glb] [--map]'); process.exit(1) }
const picture = readPng(readFileSync(files[0]))
const recipe = JSON.parse(readFileSync(files[1], 'utf8'))
const out = files[2] ?? files[1].replace(/(\.recipe)?\.json$/, '') + '.glb'

if (args.includes('--map')) {
  const art = recipe.grid ? artPixels(picture, recipe.grid[0], recipe.grid[1]) : picture
  const mask = spriteMask(art, recipe)
  const { owner } = spriteParts(art, mask, recipe.parts)
  const TINTS = [[230, 60, 60], [60, 160, 240], [250, 200, 40], [80, 200, 90], [200, 90, 220], [240, 140, 40], [60, 210, 200], [150, 150, 150], [240, 120, 170], [140, 110, 240]]
  const K = 6, W = art.width * K, H = art.height * K
  const data = new Uint8ClampedArray(W * H * 4)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = Math.floor(y / K) * art.width + Math.floor(x / K), p = owner[i], t = TINTS[p % TINTS.length]
    for (let k = 0; k < 3; k++) data[(y * W + x) * 4 + k] = p < 0 ? 20 : art.data[i * 4 + k] * 0.45 + t[k] * 0.55
    data[(y * W + x) * 4 + 3] = 255
  }
  for (const b of recipe.bones) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const x = Math.round(b.at[0] * K) + dx, y = Math.round(b.at[1] * K) + dy
    if (x >= 0 && y >= 0 && x < W && y < H && dx * dx + dy * dy <= 16) data.set(dx * dx + dy * dy <= 6 ? [255, 255, 255, 255] : [0, 0, 0, 255], (y * W + x) * 4)
  }
  const map = out.replace(/\.glb$/, '.parts.png')
  writeFileSync(map, writePng({ width: W, height: H, data }))
  console.log(`${map}: ${recipe.parts.map((p, i) => `${p.name} ${owner.reduce((n, o) => n + (o === i), 0)} px`).join(', ')}`)
}

const rigged = liftSprite(picture, recipe)
const bytes = writeRiggedGlb(rigged)
writeFileSync(out, bytes)
console.log(`${out}: ${rigged.blobs.count} blobs, ${rigged.skeleton.count} bones, ${rigged.clips.map((c) => c.name).join(', ') || 'no moves'}, ${(bytes.length / 1e6).toFixed(1)} MB`)
