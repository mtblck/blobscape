import type { PropDoc, SceneProject } from '../../splat-engine/project.ts'
import type { PaintDoc, SceneDoc } from '../../splat-engine/sceneDoc.ts'
import type { MadeProp } from './garden.ts'

/**
 * The lava dragon's cave (Diorama's dragon scene) as a land and props (docs/scenes-from-props.md): the land is the
 * cave floor with the pool of lava dug into it, and the dragon, the stalagmites and the rocks are library props set
 * down on it. The lava is the shared lava recipe (splat-engine/lava.ts), worked out as the water is: it wells up,
 * spreads, crusts over into plates with glowing cracks and bubbles, where it used to be painted patches and four
 * pulsing balls. The dragon was written where it stood in the scene, so its foot is where it stood.
 * Data only, as a scene description is: see docs/scene-descriptions.md.
 */

/** The cave's colors, which every piece carries so it can stand alone in Scene Creator. */
const PALETTE = [
  '#0a0608', '#1a0f12', '#2b181c', '#40242a', '#5a3438', '#5c0f14', '#8f1a1c', '#c22a22',
  '#e2492c', '#f07a4a', '#e8c9a0', '#fff1d6', '#ff8a1e', '#ffc93c', '#fff3a8',
]

/** A piece of the cave standing on the origin, framed for its card by how tall it is. */
const made = (name: string, tall: number, parts: SceneDoc['parts']): PropDoc => ({
  name,
  foot: [0, 0, 0],
  doc: {
    name, loop: 16, light: { from: [-0.35, 0.8, 0.5], ambient: 0.34, shadow: 0.75 }, palette: PALETTE, disc: 0.75,
    look: { dither: 0.5, glow: 1.5, outline: true, edges: true },
    camera: { target: [0, tall / 2, 0], distance: Math.max(0.8, tall * 2.6), azimuth: 28, elevation: 12 },
    parts,
  },
})

const STONE_BANDS: PaintDoc = { kind: 'bands', axis: 'y', size: 0.09, colors: ['#40242a', '#2b181c', '#5a3438'] }

/** A tall stalagmite of banded cave stone, a meter high. */
export const STALAGMITE = made('Stalagmite', 1, [
  { shape: { kind: 'cylinder', at: [0, -0.02, 0], height: 1, r: 0.17, rTop: 0.012 }, paint: STONE_BANDS },
])

/** A short, stout stalagmite, half a meter high. */
export const SHORT_STALAGMITE = made('Short stalagmite', 0.5, [
  { shape: { kind: 'cylinder', at: [0, -0.02, 0], height: 0.5, r: 0.12, rTop: 0.012 }, paint: STONE_BANDS },
])

/** A rough lump of dark rock, half sunk in the floor. */
export const CAVE_ROCK = made('Cave rock', 0.15, [
  { shape: { kind: 'rough', shape: { kind: 'ball', at: [0, 0.045, 0], r: [0.12, 0.084, 0.12] }, by: 0.015, scale: 0.08 }, paint: { kind: 'faces', top: '#5a3438', side: '#2b181c' } },
])

/** A dark cave floor round a pool of molten rock that turns over, crusts and bubbles, with glowing channels running off it and embers rising. */
export const LAVA_CAVE: PropDoc = {
  name: 'Lava cave',
  foot: [0, 0, 0],
  doc: {
    name: 'Lava cave',
    // shut in: no weather, wind or time of day reaches a cave
    setting: 'enclosed',
    loop: 16,
    light: { from: [-0.35, 0.8, 0.5], ambient: 0.34, shadow: 0.75 },
    palette: [
      '#0a0608', '#1a0f12', '#2b181c', '#40242a', '#5a3438', '#5c0f14', '#8f1a1c', '#c22a22',
      '#e2492c', '#f07a4a', '#e8c9a0', '#fff1d6', '#ff8a1e', '#ffc93c', '#fff3a8',
    ],
    sky: ['#4a1216', '#0a0608'],
    skyReach: 0.5,
    look: { dither: 0.5, glow: 1.5, outline: true, edges: true },
    disc: 0.75,
    camera: { target: [0, 1.15, 0], distance: 5.4, azimuth: 28, elevation: 12, swing: 22 },
    // molten rock in the pool and the channels: it wells up at six vents, crusts over as it spreads and bubbles (the shared lava recipe, splat-engine/lava.ts)
    lava: {
      level: -0.045, from: [-1.6, -0.8], to: [1.6, 1.45], cell: 0.025, colors: ['#1a0f12', '#8f1a1c', '#ff8a1e', '#fff3a8'],
      cool: 2.2, flow: 0.05, plate: 0.08, bubbles: 10, pop: 0.05,
      vents: [
        { at: [-0.15, 0.5], r: 0.1, wander: 0.1, times: 1 },
        { at: [0.2, 0.72], r: 0.08, wander: 0.08, times: -1, phase: 0.5 },
        { at: [-0.95, 0.97], r: 0.12 },
        { at: [0.78, 1.08], r: 0.12 },
        { at: [-1.22, -0.42], r: 0.12 },
        { at: [1.22, -0.45], r: 0.12 },
      ],
    },
    air: { haze: { color: '#1a0f12', from: 0.5, to: 6 }, specks: [{ kind: 'embers', count: 50, from: [-0.7, 0.1, 0.2], to: [0.7, 2.6, 1.2], colors: ['#ff8a1e', '#ffc93c', '#e2492c'] }] },
    bones: [
      { name: 'ember0', at: [0.549, 0.267, 0.964] },
      { name: 'ember1', at: [-0.323, 0.316, 0.829] },
      { name: 'ember2', at: [0.054, 0.292, 0.693] },
      { name: 'ember3', at: [0.448, 0.503, 0.557] },
      { name: 'ember4', at: [-0.259, 0.584, 0.422] },
      { name: 'ember5', at: [-0.678, 0.46, 0.286] },
      { name: 'ember6', at: [-0.04, 0.284, 0.149] },
      { name: 'ember7', at: [-0.251, 0.469, 1.013] },
      { name: 'ember8', at: [0.464, 0.35, 0.876] },
      { name: 'ember9', at: [0.694, 0.295, 0.739] },
      { name: 'ember10', at: [0.281, 0.455, 0.602] },
      { name: 'ember11', at: [-0.866, 0.265, 0.465] },
      { name: 'ember12', at: [0.285, 0.544, 0.327] },
      { name: 'ember13', at: [-0.411, 0.184, 0.188] },
      { name: 'ember14', at: [-0.173, 0.242, 1.05] },
      { name: 'ember15', at: [0.688, 0.474, 0.91] },
    ],
    parts: [
      // the floor, with the pool and four channels dug into it for the lava
      { shape: { kind: 'cut', shape: { kind: 'rough', shape: { kind: 'cylinder', at: [0, -0.3, 0], height: 0.3, r: 1.7 }, by: 0.02, scale: 0.4 }, hole: { kind: 'join', shapes: [{ kind: 'ball', at: [0, -0.02, 0.6], r: [0.57, 0.14, 0.57] }, { kind: 'cone', from: [-0.48, -0.03, 0.76], to: [-1.35, -0.03, 1.15], r: 0.05, rTo: 0.035 }, { kind: 'cone', from: [0.44, -0.03, 0.8], to: [1.1, -0.03, 1.35], r: 0.05, rTo: 0.035 }, { kind: 'cone', from: [-0.95, -0.03, -0.3], to: [-1.5, -0.03, -0.55], r: 0.05, rTo: 0.035 }, { kind: 'cone', from: [1.0, -0.03, -0.2], to: [1.45, -0.03, -0.7], r: 0.05, rTo: 0.035 }] } }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.28, colors: ['#2b181c', '#40242a', '#2b181c', '#1a0f12'] }, side: { kind: 'bands', axis: 'y', size: 0.06, colors: ['#1a0f12', '#2b181c'] } } },
      { shape: { kind: 'rough', shape: { kind: 'ring', at: [0, 0.03, 0.6], r: 0.6, tube: 0.09 }, by: 0.03, scale: 0.12 }, paint: { kind: 'faces', top: '#5a3438', side: '#40242a', under: '#ff8a1e' } },
      { shape: { kind: 'sphere', at: [0.549, 0.267, 0.964], r: 0.016 }, paint: '#ffc93c', bone: 'ember0', glow: true },
      { shape: { kind: 'sphere', at: [-0.323, 0.316, 0.829], r: 0.016 }, paint: '#ff8a1e', bone: 'ember1', glow: true },
      { shape: { kind: 'sphere', at: [0.054, 0.292, 0.693], r: 0.016 }, paint: '#fff3a8', bone: 'ember2', glow: true },
      { shape: { kind: 'sphere', at: [0.448, 0.503, 0.557], r: 0.016 }, paint: '#ffc93c', bone: 'ember3', glow: true },
      { shape: { kind: 'sphere', at: [-0.259, 0.584, 0.422], r: 0.016 }, paint: '#ff8a1e', bone: 'ember4', glow: true },
      { shape: { kind: 'sphere', at: [-0.678, 0.46, 0.286], r: 0.016 }, paint: '#fff3a8', bone: 'ember5', glow: true },
      { shape: { kind: 'sphere', at: [-0.04, 0.284, 0.149], r: 0.016 }, paint: '#ffc93c', bone: 'ember6', glow: true },
      { shape: { kind: 'sphere', at: [-0.251, 0.469, 1.013], r: 0.016 }, paint: '#ff8a1e', bone: 'ember7', glow: true },
      { shape: { kind: 'sphere', at: [0.464, 0.35, 0.876], r: 0.016 }, paint: '#fff3a8', bone: 'ember8', glow: true },
      { shape: { kind: 'sphere', at: [0.694, 0.295, 0.739], r: 0.016 }, paint: '#ffc93c', bone: 'ember9', glow: true },
      { shape: { kind: 'sphere', at: [0.281, 0.455, 0.602], r: 0.016 }, paint: '#ff8a1e', bone: 'ember10', glow: true },
      { shape: { kind: 'sphere', at: [-0.866, 0.265, 0.465], r: 0.016 }, paint: '#fff3a8', bone: 'ember11', glow: true },
      { shape: { kind: 'sphere', at: [0.285, 0.544, 0.327], r: 0.016 }, paint: '#ffc93c', bone: 'ember12', glow: true },
      { shape: { kind: 'sphere', at: [-0.411, 0.184, 0.188], r: 0.016 }, paint: '#ff8a1e', bone: 'ember13', glow: true },
      { shape: { kind: 'sphere', at: [-0.173, 0.242, 1.05], r: 0.016 }, paint: '#fff3a8', bone: 'ember14', glow: true },
      { shape: { kind: 'sphere', at: [0.688, 0.474, 0.91], r: 0.016 }, paint: '#ffc93c', bone: 'ember15', glow: true },
    ],
    moves: [
      { kind: 'drift', bone: 'ember0', by: [-0.079, 1.205, -0.095], times: 2, grow: [1.3, 0.3], phase: 0.278 },
      { kind: 'drift', bone: 'ember1', by: [-0.001, 1.518, -0.005], times: 3, grow: [1.3, 0.3], phase: 0.597 },
      { kind: 'drift', bone: 'ember2', by: [-0.116, 1.44, -0.037], times: 4, grow: [1.3, 0.3], phase: 0.895 },
      { kind: 'drift', bone: 'ember3', by: [0.007, 1.486, 0.032], times: 2, grow: [1.3, 0.3], phase: 0.276 },
      { kind: 'drift', bone: 'ember4', by: [-0.148, 1.185, 0.003], times: 3, grow: [1.3, 0.3], phase: 0.309 },
      { kind: 'drift', bone: 'ember5', by: [-0.197, 1.599, -0.05], times: 4, grow: [1.3, 0.3], phase: 0.179 },
      { kind: 'drift', bone: 'ember6', by: [0.076, 1.446, 0.078], times: 2, grow: [1.3, 0.3], phase: 0.903 },
      { kind: 'drift', bone: 'ember7', by: [-0.071, 1.679, 0.092], times: 3, grow: [1.3, 0.3], phase: 0.128 },
      { kind: 'drift', bone: 'ember8', by: [-0.121, 1.354, -0.029], times: 4, grow: [1.3, 0.3], phase: 0.485 },
      { kind: 'drift', bone: 'ember9', by: [0.098, 1.158, -0.025], times: 2, grow: [1.3, 0.3], phase: 0.688 },
      { kind: 'drift', bone: 'ember10', by: [0.18, 1.655, -0.085], times: 3, grow: [1.3, 0.3], phase: 0.776 },
      { kind: 'drift', bone: 'ember11', by: [-0.197, 1.218, -0.067], times: 4, grow: [1.3, 0.3], phase: 0.134 },
      { kind: 'drift', bone: 'ember12', by: [0.169, 1.545, 0.038], times: 2, grow: [1.3, 0.3], phase: 0.533 },
      { kind: 'drift', bone: 'ember13', by: [-0.087, 1.401, -0.09], times: 3, grow: [1.3, 0.3], phase: 0.224 },
      { kind: 'drift', bone: 'ember14', by: [0.147, 1.635, -0.014], times: 4, grow: [1.3, 0.3], phase: 0.362 },
      { kind: 'drift', bone: 'ember15', by: [-0.038, 1.634, -0.085], times: 2, grow: [1.3, 0.3], phase: 0.834 },
    ],
    lights: [
      { at: [0, 0.5, 0.6], color: '#ff8a1e', strength: 2.2, range: 1.6, lit: 'always', flicker: { by: 0.2, times: 7 }, shadows: true },
      { at: [-1.2, 0.25, 1.1], color: '#ff8a1e', strength: 1, range: 0.6, lit: 'always', flicker: { by: 0.25, times: 9 } },
      { at: [0.9, 0.25, 1.15], color: '#ffc93c', strength: 1, range: 0.6, lit: 'always', flicker: { by: 0.25, times: 11 } },
    ],
  },
}

/** A red dragon with spread wings, swaying its neck and opening its jaw: written where it stood in the cave, its body sunk into the floor, so its foot is set at the floor under its chest. */
export const LAVA_DRAGON: PropDoc = {
  name: 'Lava dragon',
  foot: [0, 0, -0.6],
  doc: {
    name: 'Lava dragon',
    loop: 16,
    light: { from: [-0.35, 0.8, 0.5], ambient: 0.34, shadow: 0.75 },
    palette: [
      '#0a0608', '#1a0f12', '#2b181c', '#40242a', '#5a3438', '#5c0f14', '#8f1a1c', '#c22a22',
      '#e2492c', '#f07a4a', '#e8c9a0', '#fff1d6', '#ff8a1e', '#ffc93c', '#fff3a8',
    ],
    sky: ['#4a1216', '#0a0608'],
    skyReach: 0.5,
    look: { dither: 0.5, glow: 1.5, outline: true, edges: true },
    disc: 0.75,
    camera: { target: [0, 1.15, 0], distance: 5.4, azimuth: 28, elevation: 12, swing: 22 },
    bones: [
      { name: 'lining', at: [0, 0.3, -1.6] },
      { name: 'wingL', at: [-0.45, 1.1, -1.12] },
      { name: 'wingR', at: [0.45, 1.1, -1.12] },
      { name: 'neck0', at: [0, 0.75, -1.05] },
      { name: 'neck1', at: [0, 1.15, -1.05], parent: 'neck0' },
      { name: 'neck2', at: [0, 1.52, -0.92], parent: 'neck1' },
      { name: 'neck3', at: [0, 1.82, -0.68], parent: 'neck2' },
      { name: 'neck4', at: [0, 2, -0.36], parent: 'neck3' },
      { name: 'neck5', at: [0, 2.03, 0], parent: 'neck4' },
      { name: 'head', at: [0, 1.92, 0.32], parent: 'neck5' },
      { name: 'smoke0', at: [-0.06, 1.42, 1.224], parent: 'head' },
      { name: 'smoke1', at: [0.06, 1.42, 1.224], parent: 'head' },
      { name: 'jaw', at: [0, 1.638, 0.421], parent: 'head' },
    ],
    parts: [
      { shape: { kind: 'cone', from: [0, 0.62, -1.15], to: [0, -0.1, -2.15], r: 0.55, rTo: 0.42 }, paint: { kind: 'split', axis: 'z', at: -1.4, above: { kind: 'faces', top: { kind: 'hex', size: 0.09, colors: ['#e2492c', '#c22a22', '#e2492c', '#f07a4a'], line: '#8f1a1c' }, side: { kind: 'hex', size: 0.09, colors: ['#c22a22', '#8f1a1c', '#c22a22'], line: '#5c0f14' }, under: { kind: 'bands', axis: 'z', size: 0.07, colors: ['#e8c9a0', '#f07a4a'] } }, below: { kind: 'split', axis: 'z', at: -1.6, above: { kind: 'hex', size: 0.09, colors: ['#8f1a1c', '#5c0f14', '#8f1a1c'], line: '#5c0f14' }, below: { kind: 'split', axis: 'z', at: -1.8, above: { kind: 'hex', size: 0.09, colors: ['#5c0f14', '#2b181c', '#5c0f14'], line: '#1a0f12' }, below: { kind: 'split', axis: 'z', at: -2, above: { kind: 'patches', size: 0.12, colors: ['#1a0f12', '#2b181c', '#1a0f12', '#0a0608'] }, below: '#0a0608' } } } } },
      { shape: { kind: 'cone', from: [0, 0.62, -1.15], to: [0, -0.1, -2.15], r: 0.5, rTo: 0.37 }, paint: { kind: 'split', axis: 'z', at: -1.7, above: '#5c0f14', below: '#0a0608' }, bone: 'lining', noShadow: true },
      { shape: { kind: 'cone', from: [-0.5, 1, -0.9], to: [-1.1, 0.72, -0.25], r: 0.16, rTo: 0.12 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' } },
      { shape: { kind: 'cone', from: [-1.1, 0.72, -0.25], to: [-0.96, 0.22, 0.4], r: 0.12, rTo: 0.09 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' } },
      { shape: { kind: 'sphere', at: [-1.1, 0.72, -0.25], r: 0.14 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' } },
      { shape: { kind: 'sphere', at: [-0.96, 0.22, 0.4], r: 0.12 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' } },
      { shape: { kind: 'cone', from: [-0.96, 0.22, 0.4], to: [-0.904, 0.1, 0.793], r: 0.06, rTo: 0.05 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' } },
      { shape: { kind: 'cone', from: [-0.904, 0.1, 0.793], to: [-0.864, 0.04, 0.923], r: 0.045, rTo: 0.03 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' } },
      { shape: { kind: 'cone', from: [-0.96, 0.22, 0.4], to: [-0.8, 0.1, 0.8], r: 0.06, rTo: 0.05 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' } },
      { shape: { kind: 'cone', from: [-0.8, 0.1, 0.8], to: [-0.76, 0.04, 0.93], r: 0.045, rTo: 0.03 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' } },
      { shape: { kind: 'cone', from: [-0.96, 0.22, 0.4], to: [-0.696, 0.1, 0.793], r: 0.06, rTo: 0.05 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' } },
      { shape: { kind: 'cone', from: [-0.696, 0.1, 0.793], to: [-0.656, 0.04, 0.923], r: 0.045, rTo: 0.03 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' } },
      { shape: { kind: 'cone', from: [0.5, 1, -0.9], to: [1.1, 0.72, -0.25], r: 0.16, rTo: 0.12 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' } },
      { shape: { kind: 'cone', from: [1.1, 0.72, -0.25], to: [0.96, 0.22, 0.4], r: 0.12, rTo: 0.09 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' } },
      { shape: { kind: 'sphere', at: [1.1, 0.72, -0.25], r: 0.14 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' } },
      { shape: { kind: 'sphere', at: [0.96, 0.22, 0.4], r: 0.12 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' } },
      { shape: { kind: 'cone', from: [0.96, 0.22, 0.4], to: [0.696, 0.1, 0.793], r: 0.06, rTo: 0.05 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' } },
      { shape: { kind: 'cone', from: [0.696, 0.1, 0.793], to: [0.656, 0.04, 0.923], r: 0.045, rTo: 0.03 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' } },
      { shape: { kind: 'cone', from: [0.96, 0.22, 0.4], to: [0.8, 0.1, 0.8], r: 0.06, rTo: 0.05 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' } },
      { shape: { kind: 'cone', from: [0.8, 0.1, 0.8], to: [0.76, 0.04, 0.93], r: 0.045, rTo: 0.03 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' } },
      { shape: { kind: 'cone', from: [0.96, 0.22, 0.4], to: [0.904, 0.1, 0.793], r: 0.06, rTo: 0.05 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' } },
      { shape: { kind: 'cone', from: [0.904, 0.1, 0.793], to: [0.864, 0.04, 0.923], r: 0.045, rTo: 0.03 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' } },
      { shape: { kind: 'cone', from: [-0.45, 1.1, -1.12], to: [-1.2, 2.15, -1.2], r: 0.08, rTo: 0.055 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' }, bone: 'wingL' },
      { shape: { kind: 'cone', from: [-1.2, 2.15, -1.2], to: [-2.05, 1.6, -1.12], r: 0.045, rTo: 0.03 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' }, bone: 'wingL', noShadow: true },
      { shape: { kind: 'cone', from: [-1.2, 2.15, -1.2], to: [-1.8, 1.05, -1.15], r: 0.045, rTo: 0.03 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' }, bone: 'wingL', noShadow: true },
      { shape: { kind: 'cone', from: [-1.2, 2.15, -1.2], to: [-1.3, 0.82, -1.18], r: 0.045, rTo: 0.03 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' }, bone: 'wingL', noShadow: true },
      { shape: { kind: 'cone', from: [-1.2, 2.15, -1.2], to: [-1.26, 2.36, -1.2], r: 0.04, rTo: 0.03 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'wingL', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [-1.251, 2.117, -1.2], to: [-2.05, 1.6, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.248, 2.116, -1.2], to: [-1.995, 1.587, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.245, 2.116, -1.2], to: [-1.944, 1.576, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.242, 2.115, -1.2], to: [-1.897, 1.565, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.239, 2.114, -1.2], to: [-1.857, 1.553, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.237, 2.113, -1.2], to: [-1.824, 1.538, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.236, 2.112, -1.2], to: [-1.798, 1.517, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.235, 2.11, -1.2], to: [-1.78, 1.49, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.234, 2.108, -1.2], to: [-1.769, 1.454, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.234, 2.106, -1.2], to: [-1.765, 1.409, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.234, 2.102, -1.2], to: [-1.766, 1.355, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.234, 2.098, -1.2], to: [-1.772, 1.29, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.235, 2.094, -1.2], to: [-1.781, 1.217, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.235, 2.089, -1.2], to: [-1.79, 1.136, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.236, 2.084, -1.2], to: [-1.8, 1.05, -1.2], r: 0.04, rTo: 0.04 }] }, paint: { kind: 'faces', top: '#8f1a1c', side: '#8f1a1c', under: '#5c0f14' }, bone: 'wingL', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [-1.236, 2.084, -1.2], to: [-1.8, 1.05, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.232, 2.086, -1.2], to: [-1.739, 1.083, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.229, 2.088, -1.2], to: [-1.683, 1.115, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.226, 2.09, -1.2], to: [-1.631, 1.144, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.223, 2.091, -1.2], to: [-1.586, 1.167, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.221, 2.092, -1.2], to: [-1.545, 1.181, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.219, 2.092, -1.2], to: [-1.511, 1.185, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.217, 2.092, -1.2], to: [-1.48, 1.178, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.215, 2.091, -1.2], to: [-1.453, 1.159, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.214, 2.089, -1.2], to: [-1.428, 1.127, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.212, 2.086, -1.2], to: [-1.405, 1.083, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.211, 2.083, -1.2], to: [-1.381, 1.029, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.209, 2.079, -1.2], to: [-1.357, 0.965, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.208, 2.075, -1.2], to: [-1.33, 0.895, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.206, 2.07, -1.2], to: [-1.3, 0.82, -1.2], r: 0.04, rTo: 0.04 }] }, paint: { kind: 'faces', top: '#8f1a1c', side: '#8f1a1c', under: '#5c0f14' }, bone: 'wingL', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [-1.206, 2.07, -1.2], to: [-1.3, 0.82, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.203, 2.075, -1.2], to: [-1.244, 0.907, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.2, 2.08, -1.2], to: [-1.192, 0.988, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.197, 2.085, -1.2], to: [-1.145, 1.062, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.194, 2.089, -1.2], to: [-1.101, 1.126, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.192, 2.092, -1.2], to: [-1.059, 1.179, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.189, 2.094, -1.2], to: [-1.018, 1.219, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.187, 2.096, -1.2], to: [-0.976, 1.248, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.184, 2.097, -1.2], to: [-0.931, 1.266, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.181, 2.097, -1.2], to: [-0.881, 1.274, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.178, 2.097, -1.2], to: [-0.826, 1.273, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.174, 2.097, -1.2], to: [-0.765, 1.265, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.17, 2.096, -1.2], to: [-0.696, 1.253, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.165, 2.095, -1.2], to: [-0.621, 1.239, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [-1.16, 2.095, -1.2], to: [-0.54, 1.226, -1.2], r: 0.04, rTo: 0.04 }] }, paint: { kind: 'faces', top: '#8f1a1c', side: '#8f1a1c', under: '#5c0f14' }, bone: 'wingL', noShadow: true },
      { shape: { kind: 'cone', from: [0.45, 1.1, -1.12], to: [1.2, 2.15, -1.2], r: 0.08, rTo: 0.055 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' }, bone: 'wingR' },
      { shape: { kind: 'cone', from: [1.2, 2.15, -1.2], to: [2.05, 1.6, -1.12], r: 0.045, rTo: 0.03 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' }, bone: 'wingR', noShadow: true },
      { shape: { kind: 'cone', from: [1.2, 2.15, -1.2], to: [1.8, 1.05, -1.15], r: 0.045, rTo: 0.03 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' }, bone: 'wingR', noShadow: true },
      { shape: { kind: 'cone', from: [1.2, 2.15, -1.2], to: [1.3, 0.82, -1.18], r: 0.045, rTo: 0.03 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' }, bone: 'wingR', noShadow: true },
      { shape: { kind: 'cone', from: [1.2, 2.15, -1.2], to: [1.26, 2.36, -1.2], r: 0.04, rTo: 0.03 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'wingR', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [1.251, 2.117, -1.2], to: [2.05, 1.6, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.248, 2.116, -1.2], to: [1.995, 1.587, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.245, 2.116, -1.2], to: [1.944, 1.576, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.242, 2.115, -1.2], to: [1.897, 1.565, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.239, 2.114, -1.2], to: [1.857, 1.553, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.237, 2.113, -1.2], to: [1.824, 1.538, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.236, 2.112, -1.2], to: [1.798, 1.517, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.235, 2.11, -1.2], to: [1.78, 1.49, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.234, 2.108, -1.2], to: [1.769, 1.454, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.234, 2.106, -1.2], to: [1.765, 1.409, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.234, 2.102, -1.2], to: [1.766, 1.355, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.234, 2.098, -1.2], to: [1.772, 1.29, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.235, 2.094, -1.2], to: [1.781, 1.217, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.235, 2.089, -1.2], to: [1.79, 1.136, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.236, 2.084, -1.2], to: [1.8, 1.05, -1.2], r: 0.04, rTo: 0.04 }] }, paint: { kind: 'faces', top: '#8f1a1c', side: '#8f1a1c', under: '#5c0f14' }, bone: 'wingR', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [1.236, 2.084, -1.2], to: [1.8, 1.05, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.232, 2.086, -1.2], to: [1.739, 1.083, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.229, 2.088, -1.2], to: [1.683, 1.115, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.226, 2.09, -1.2], to: [1.631, 1.144, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.223, 2.091, -1.2], to: [1.586, 1.167, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.221, 2.092, -1.2], to: [1.545, 1.181, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.219, 2.092, -1.2], to: [1.511, 1.185, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.217, 2.092, -1.2], to: [1.48, 1.178, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.215, 2.091, -1.2], to: [1.453, 1.159, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.214, 2.089, -1.2], to: [1.428, 1.127, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.212, 2.086, -1.2], to: [1.405, 1.083, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.211, 2.083, -1.2], to: [1.381, 1.029, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.209, 2.079, -1.2], to: [1.357, 0.965, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.208, 2.075, -1.2], to: [1.33, 0.895, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.206, 2.07, -1.2], to: [1.3, 0.82, -1.2], r: 0.04, rTo: 0.04 }] }, paint: { kind: 'faces', top: '#8f1a1c', side: '#8f1a1c', under: '#5c0f14' }, bone: 'wingR', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [1.206, 2.07, -1.2], to: [1.3, 0.82, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.203, 2.075, -1.2], to: [1.244, 0.907, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.2, 2.08, -1.2], to: [1.192, 0.988, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.197, 2.085, -1.2], to: [1.145, 1.062, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.194, 2.089, -1.2], to: [1.101, 1.126, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.192, 2.092, -1.2], to: [1.059, 1.179, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.189, 2.094, -1.2], to: [1.018, 1.219, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.187, 2.096, -1.2], to: [0.976, 1.248, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.184, 2.097, -1.2], to: [0.931, 1.266, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.181, 2.097, -1.2], to: [0.881, 1.274, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.178, 2.097, -1.2], to: [0.826, 1.273, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.174, 2.097, -1.2], to: [0.765, 1.265, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.17, 2.096, -1.2], to: [0.696, 1.253, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.165, 2.095, -1.2], to: [0.621, 1.239, -1.2], r: 0.04, rTo: 0.04 }, { kind: 'cone', from: [1.16, 2.095, -1.2], to: [0.54, 1.226, -1.2], r: 0.04, rTo: 0.04 }] }, paint: { kind: 'faces', top: '#8f1a1c', side: '#8f1a1c', under: '#5c0f14' }, bone: 'wingR', noShadow: true },
      { shape: { kind: 'cone', from: [0, 0.75, -1.05], to: [0, 1.15, -1.05], r: 0.3, rTo: 0.275 }, paint: { kind: 'faces', top: { kind: 'hex', size: 0.09, colors: ['#e2492c', '#c22a22', '#e2492c', '#f07a4a'], line: '#8f1a1c' }, side: { kind: 'hex', size: 0.09, colors: ['#c22a22', '#8f1a1c', '#c22a22'], line: '#5c0f14' }, under: { kind: 'bands', axis: 'z', size: 0.07, colors: ['#e8c9a0', '#f07a4a'] } }, bone: 'neck0' },
      { shape: { kind: 'cone', from: [0, 0.786, -1.29], to: [0, 0.825, -1.55], r: 0.05, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'neck0', noShadow: true },
      { shape: { kind: 'cone', from: [0, 0.986, -1.29], to: [0, 1.025, -1.55], r: 0.05, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'neck0', noShadow: true },
      { shape: { kind: 'cone', from: [0, 1.15, -1.05], to: [0, 1.52, -0.92], r: 0.275, rTo: 0.25 }, paint: { kind: 'faces', top: { kind: 'hex', size: 0.09, colors: ['#e2492c', '#c22a22', '#e2492c', '#f07a4a'], line: '#8f1a1c' }, side: { kind: 'hex', size: 0.09, colors: ['#c22a22', '#8f1a1c', '#c22a22'], line: '#5c0f14' }, under: { kind: 'bands', axis: 'z', size: 0.07, colors: ['#e8c9a0', '#f07a4a'] } }, bone: 'neck1' },
      { shape: { kind: 'cone', from: [0, 1.246, -1.261], to: [0, 1.351, -1.491], r: 0.05, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'neck1', noShadow: true },
      { shape: { kind: 'cone', from: [0, 1.431, -1.196], to: [0, 1.536, -1.426], r: 0.05, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'neck1', noShadow: true },
      { shape: { kind: 'cone', from: [0, 1.52, -0.92], to: [0, 1.82, -0.68], r: 0.25, rTo: 0.225 }, paint: { kind: 'faces', top: { kind: 'hex', size: 0.09, colors: ['#e2492c', '#c22a22', '#e2492c', '#f07a4a'], line: '#8f1a1c' }, side: { kind: 'hex', size: 0.09, colors: ['#c22a22', '#8f1a1c', '#c22a22'], line: '#5c0f14' }, under: { kind: 'bands', axis: 'z', size: 0.07, colors: ['#e8c9a0', '#f07a4a'] } }, bone: 'neck2' },
      { shape: { kind: 'cone', from: [0, 1.66, -1.087], to: [0, 1.813, -1.271], r: 0.05, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'neck2', noShadow: true },
      { shape: { kind: 'cone', from: [0, 1.81, -0.967], to: [0, 1.963, -1.151], r: 0.05, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'neck2', noShadow: true },
      { shape: { kind: 'cone', from: [0, 1.82, -0.68], to: [0, 2, -0.36], r: 0.225, rTo: 0.2 }, paint: { kind: 'faces', top: { kind: 'hex', size: 0.09, colors: ['#e2492c', '#c22a22', '#e2492c', '#f07a4a'], line: '#8f1a1c' }, side: { kind: 'hex', size: 0.09, colors: ['#c22a22', '#8f1a1c', '#c22a22'], line: '#5c0f14' }, under: { kind: 'bands', axis: 'z', size: 0.07, colors: ['#e8c9a0', '#f07a4a'] } }, bone: 'neck3' },
      { shape: { kind: 'cone', from: [0, 1.985, -0.796], to: [0, 2.167, -0.925], r: 0.05, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'neck3', noShadow: true },
      { shape: { kind: 'cone', from: [0, 2.075, -0.636], to: [0, 2.257, -0.765], r: 0.05, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'neck3', noShadow: true },
      { shape: { kind: 'cone', from: [0, 2, -0.36], to: [0, 2.03, 0], r: 0.2, rTo: 0.175 }, paint: { kind: 'faces', top: { kind: 'hex', size: 0.09, colors: ['#e2492c', '#c22a22', '#e2492c', '#f07a4a'], line: '#8f1a1c' }, side: { kind: 'hex', size: 0.09, colors: ['#c22a22', '#8f1a1c', '#c22a22'], line: '#5c0f14' }, under: { kind: 'bands', axis: 'z', size: 0.07, colors: ['#e8c9a0', '#f07a4a'] } }, bone: 'neck4' },
      { shape: { kind: 'cone', from: [0, 2.171, -0.424], to: [0, 2.363, -0.496], r: 0.05, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'neck4', noShadow: true },
      { shape: { kind: 'cone', from: [0, 2.186, -0.244], to: [0, 2.378, -0.316], r: 0.05, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'neck4', noShadow: true },
      { shape: { kind: 'cone', from: [0, 2.03, 0], to: [0, 1.92, 0.32], r: 0.175, rTo: 0.15 }, paint: { kind: 'faces', top: { kind: 'hex', size: 0.09, colors: ['#e2492c', '#c22a22', '#e2492c', '#f07a4a'], line: '#8f1a1c' }, side: { kind: 'hex', size: 0.09, colors: ['#c22a22', '#8f1a1c', '#c22a22'], line: '#5c0f14' }, under: { kind: 'bands', axis: 'z', size: 0.07, colors: ['#e8c9a0', '#f07a4a'] } }, bone: 'neck5' },
      { shape: { kind: 'cone', from: [0, 2.19, -0.017], to: [0, 2.373, -0.036], r: 0.05, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'neck5', noShadow: true },
      { shape: { kind: 'cone', from: [0, 2.135, 0.143], to: [0, 2.318, 0.124], r: 0.05, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'neck5', noShadow: true },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [0, 1.843, 0.437], r: [0.3, 0.25, 0.3] }, by: 0.01, scale: 0.07 }, paint: { kind: 'faces', top: { kind: 'hex', size: 0.09, colors: ['#e2492c', '#c22a22', '#e2492c', '#f07a4a'], line: '#8f1a1c' }, side: { kind: 'hex', size: 0.09, colors: ['#c22a22', '#8f1a1c', '#c22a22'], line: '#5c0f14' }, under: { kind: 'bands', axis: 'z', size: 0.07, colors: ['#e8c9a0', '#f07a4a'] } }, bone: 'head' },
      { shape: { kind: 'cone', from: [0, 1.766, 0.554], to: [0, 1.397, 1.113], r: 0.22, rTo: 0.13 }, paint: { kind: 'faces', top: { kind: 'hex', size: 0.09, colors: ['#e2492c', '#c22a22', '#e2492c', '#f07a4a'], line: '#8f1a1c' }, side: { kind: 'hex', size: 0.09, colors: ['#c22a22', '#8f1a1c', '#c22a22'], line: '#5c0f14' }, under: { kind: 'bands', axis: 'z', size: 0.07, colors: ['#e8c9a0', '#f07a4a'] } }, bone: 'head' },
      { shape: { kind: 'ball', at: [0, 1.403, 1.141], r: [0.14, 0.1, 0.12] }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' }, bone: 'head' },
      { shape: { kind: 'cone', from: [-0.15, 1.927, 0.564], to: [-0.19, 1.734, 0.82], r: 0.075, rTo: 0.05 }, paint: { kind: 'faces', top: '#f07a4a', side: '#c22a22' }, bone: 'head' },
      { shape: { kind: 'sphere', at: [-0.215, 1.728, 0.648], r: 0.05 }, paint: '#ffc93c', bone: 'head', glow: true },
      { shape: { kind: 'sphere', at: [-0.255, 1.722, 0.657], r: 0.022 }, paint: '#0a0608', bone: 'head' },
      { shape: { kind: 'sphere', at: [-0.06, 1.437, 1.199], r: 0.028 }, paint: '#0a0608', bone: 'head' },
      { shape: { kind: 'cone', from: [-0.18, 1.992, 0.392], to: [-0.5, 2.612, 0.178], r: 0.09, rTo: 0.015 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [-0.27, 1.837, 0.409], to: [-0.6, 2.044, 0.222], r: 0.055, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [-0.26, 1.716, 0.449], to: [-0.52, 1.759, 0.238], r: 0.045, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [-0.16, 1.528, 0.661], to: [-0.16, 1.464, 0.63], r: 0.03, rTo: 0.008 }, paint: '#fff1d6', bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [-0.148, 1.473, 0.744], to: [-0.148, 1.388, 0.7], r: 0.03, rTo: 0.008 }, paint: '#fff1d6', bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [-0.136, 1.418, 0.827], to: [-0.136, 1.354, 0.797], r: 0.03, rTo: 0.008 }, paint: '#fff1d6', bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [-0.124, 1.363, 0.911], to: [-0.124, 1.278, 0.867], r: 0.03, rTo: 0.008 }, paint: '#fff1d6', bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [-0.112, 1.308, 0.994], to: [-0.112, 1.186, 0.926], r: 0.03, rTo: 0.008 }, paint: '#fff1d6', bone: 'head', noShadow: true },
      { shape: { kind: 'sphere', at: [-0.06, 1.42, 1.224], r: 0.035 }, paint: '#5a3438', bone: 'smoke0', noShadow: true },
      { shape: { kind: 'cone', from: [0.15, 1.927, 0.564], to: [0.19, 1.734, 0.82], r: 0.075, rTo: 0.05 }, paint: { kind: 'faces', top: '#f07a4a', side: '#c22a22' }, bone: 'head' },
      { shape: { kind: 'sphere', at: [0.215, 1.728, 0.648], r: 0.05 }, paint: '#ffc93c', bone: 'head', glow: true },
      { shape: { kind: 'sphere', at: [0.255, 1.722, 0.657], r: 0.022 }, paint: '#0a0608', bone: 'head' },
      { shape: { kind: 'sphere', at: [0.06, 1.437, 1.199], r: 0.028 }, paint: '#0a0608', bone: 'head' },
      { shape: { kind: 'cone', from: [0.18, 1.992, 0.392], to: [0.5, 2.612, 0.178], r: 0.09, rTo: 0.015 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [0.27, 1.837, 0.409], to: [0.6, 2.044, 0.222], r: 0.055, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [0.26, 1.716, 0.449], to: [0.52, 1.759, 0.238], r: 0.045, rTo: 0.012 }, paint: { kind: 'faces', top: '#fff1d6', side: '#e8c9a0', under: '#5a3438' }, bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [0.16, 1.528, 0.661], to: [0.16, 1.464, 0.63], r: 0.03, rTo: 0.008 }, paint: '#fff1d6', bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [0.148, 1.473, 0.744], to: [0.148, 1.388, 0.7], r: 0.03, rTo: 0.008 }, paint: '#fff1d6', bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [0.136, 1.418, 0.827], to: [0.136, 1.354, 0.797], r: 0.03, rTo: 0.008 }, paint: '#fff1d6', bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [0.124, 1.363, 0.911], to: [0.124, 1.278, 0.867], r: 0.03, rTo: 0.008 }, paint: '#fff1d6', bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [0.112, 1.308, 0.994], to: [0.112, 1.186, 0.926], r: 0.03, rTo: 0.008 }, paint: '#fff1d6', bone: 'head', noShadow: true },
      { shape: { kind: 'sphere', at: [0.06, 1.42, 1.224], r: 0.035 }, paint: '#5a3438', bone: 'smoke1', noShadow: true },
      { shape: { kind: 'cone', from: [0, 1.58, 0.427], to: [0, 1.096, 0.799], r: 0.17, rTo: 0.1 }, paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#e2492c', '#c22a22', '#e2492c'] }, side: { kind: 'patches', size: 0.08, colors: ['#c22a22', '#8f1a1c'] }, under: '#5c0f14' }, bone: 'jaw' },
      { shape: { kind: 'cone', from: [-0.13, 1.487, 0.621], to: [-0.13, 1.528, 0.677], r: 0.028, rTo: 0.008 }, paint: '#fff1d6', bone: 'jaw', noShadow: true },
      { shape: { kind: 'cone', from: [-0.116, 1.414, 0.674], to: [-0.116, 1.468, 0.747], r: 0.028, rTo: 0.008 }, paint: '#fff1d6', bone: 'jaw', noShadow: true },
      { shape: { kind: 'cone', from: [-0.102, 1.342, 0.728], to: [-0.102, 1.384, 0.784], r: 0.028, rTo: 0.008 }, paint: '#fff1d6', bone: 'jaw', noShadow: true },
      { shape: { kind: 'cone', from: [-0.088, 1.27, 0.782], to: [-0.088, 1.324, 0.854], r: 0.028, rTo: 0.008 }, paint: '#fff1d6', bone: 'jaw', noShadow: true },
      { shape: { kind: 'cone', from: [-0.074, 1.198, 0.835], to: [-0.074, 1.275, 0.94], r: 0.028, rTo: 0.008 }, paint: '#fff1d6', bone: 'jaw', noShadow: true },
      { shape: { kind: 'cone', from: [0.13, 1.487, 0.621], to: [0.13, 1.528, 0.677], r: 0.028, rTo: 0.008 }, paint: '#fff1d6', bone: 'jaw', noShadow: true },
      { shape: { kind: 'cone', from: [0.116, 1.414, 0.674], to: [0.116, 1.468, 0.747], r: 0.028, rTo: 0.008 }, paint: '#fff1d6', bone: 'jaw', noShadow: true },
      { shape: { kind: 'cone', from: [0.102, 1.342, 0.728], to: [0.102, 1.384, 0.784], r: 0.028, rTo: 0.008 }, paint: '#fff1d6', bone: 'jaw', noShadow: true },
      { shape: { kind: 'cone', from: [0.088, 1.27, 0.782], to: [0.088, 1.324, 0.854], r: 0.028, rTo: 0.008 }, paint: '#fff1d6', bone: 'jaw', noShadow: true },
      { shape: { kind: 'cone', from: [0.074, 1.198, 0.835], to: [0.074, 1.275, 0.94], r: 0.028, rTo: 0.008 }, paint: '#fff1d6', bone: 'jaw', noShadow: true },
      { shape: { kind: 'cone', from: [0, 1.611, 0.553], to: [0, 1.296, 0.8], r: 0.07, rTo: 0.03 }, paint: { kind: 'bands', axis: 'z', size: 0.08, colors: ['#ffc93c', '#ff8a1e'] }, bone: 'jaw', glow: true },
    ],
    moves: [
      { kind: 'sway', bone: 'wingL', axis: 'z', degrees: -6, times: 2, phase: 0.1 },
      { kind: 'sway', bone: 'wingL', axis: 'y', degrees: -4, times: 1 },
      { kind: 'sway', bone: 'wingR', axis: 'z', degrees: 6, times: 2, phase: 0.1 },
      { kind: 'sway', bone: 'wingR', axis: 'y', degrees: 4, times: 1 },
      { kind: 'sway', bone: 'neck0', axis: 'y', degrees: 9, times: 1, phase: 0 },
      { kind: 'sway', bone: 'neck1', axis: 'y', degrees: 7, times: 1, phase: 0.04 },
      { kind: 'sway', bone: 'neck1', axis: 'x', degrees: 3, times: 2, phase: 0.1 },
      { kind: 'sway', bone: 'neck2', axis: 'y', degrees: 7, times: 1, phase: 0.08 },
      { kind: 'sway', bone: 'neck3', axis: 'y', degrees: 7, times: 1, phase: 0.12 },
      { kind: 'sway', bone: 'neck3', axis: 'x', degrees: 3, times: 2, phase: 0.3 },
      { kind: 'sway', bone: 'neck4', axis: 'y', degrees: 7, times: 1, phase: 0.16 },
      { kind: 'sway', bone: 'neck5', axis: 'y', degrees: 7, times: 1, phase: 0.2 },
      { kind: 'drift', bone: 'smoke0', by: [-0.12, 0.5, 0.25], times: 4, grow: [0.6, 2.6], phase: 0 },
      { kind: 'drift', bone: 'smoke1', by: [0.12, 0.5, 0.25], times: 4, grow: [0.6, 2.6], phase: 0.5 },
      { kind: 'sway', bone: 'head', axis: 'y', degrees: 22, times: 1, phase: 0.25 },
      { kind: 'sway', bone: 'head', axis: 'x', degrees: 6, times: 2 },
      { kind: 'sway', bone: 'head', axis: 'z', degrees: 5, times: 1, phase: 0.4 },
      { kind: 'sway', bone: 'jaw', axis: 'x', degrees: 17, times: 2, phase: 0.15 },
    ],
  },
}

/** The pieces above as the library lists them. */
export const CAVE_MADE: MadeProp[] = [
  { id: 'lava-cave', tags: ['rocky', 'night'], kind: 'land', about: 'A dark cave floor round a pool of molten rock that turns over, crusts and bubbles, with glowing channels running off it and embers rising', prop: LAVA_CAVE },
  { id: 'lava-dragon', tags: ['animal', 'magic'], kind: 'prop', group: 'living', about: 'A red dragon with spread wings, swaying its neck and opening its jaw', prop: LAVA_DRAGON },
  { id: 'stalagmite', tags: ['rock'], kind: 'prop', about: 'A tall stalagmite of banded cave stone', prop: STALAGMITE },
  { id: 'short-stalagmite', tags: ['rock'], kind: 'prop', about: 'A short, stout stalagmite of banded cave stone', prop: SHORT_STALAGMITE },
  { id: 'cave-rock', tags: ['rock'], kind: 'prop', about: 'A rough lump of dark rock, half sunk in the floor', prop: CAVE_ROCK },
]

/** Lava dragon as a land and the props set down on it: what Diorama draws and what Scene Creator opens. */
export const DRAGON_PROJECT: SceneProject = {
  kind: 'blobscape-project',
  version: 1,
  name: 'Lava dragon',
  loop: 16,
  land: 'lava-cave',
  props: [
    { prop: 'lava-dragon', at: [0, 0, -0.6], turn: 0, size: 1 },
    // stalagmites round the cave, one of two set down at its own height
    { prop: 'stalagmite', at: [-1.3, 0, -0.5], turn: 0, size: 1 },
    { prop: 'stalagmite', at: [1.35, 0, -0.4], turn: 70, size: 1.15 },
    { prop: 'stalagmite', at: [-0.8, 0, -1.3], turn: 140, size: 1.3 },
    { prop: 'stalagmite', at: [0.85, 0, -1.35], turn: 210, size: 0.95 },
    { prop: 'short-stalagmite', at: [-1.45, 0, 0.2], turn: 0, size: 1.1 },
    { prop: 'short-stalagmite', at: [-1.1, 0, 0.95], turn: 60, size: 0.8 },
    { prop: 'short-stalagmite', at: [1.45, 0, 0.35], turn: 120, size: 1.2 },
    { prop: 'short-stalagmite', at: [1.15, 0, 1], turn: 180, size: 0.9 },
    { prop: 'short-stalagmite', at: [-0.45, 0, 1.45], turn: 240, size: 0.48 },
    { prop: 'short-stalagmite', at: [0.7, 0, 1.4], turn: 300, size: 0.6 },
    // and rocks
    { prop: 'cave-rock', at: [-0.75, 0, 1.25], turn: 0, size: 0.92 },
    { prop: 'cave-rock', at: [1.3, 0, -0.95], turn: 70, size: 1.25 },
    { prop: 'cave-rock', at: [-1.35, 0, -1], turn: 150, size: 1.08 },
    { prop: 'cave-rock', at: [1.5, 0, -0.1], turn: 220, size: 0.67 },
    { prop: 'cave-rock', at: [-1.55, 0, 0.65], turn: 290, size: 0.75 },
  ],
}
