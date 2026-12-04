import { described } from '../diorama/scenes.ts'
import type { SceneDoc } from '../../splat-engine/sceneDoc.ts'

/**
 * Scenes only the sharpness spike draws: subjects for what the new renderer does and the scenes on the site do not ask
 * for yet. The fish tank is here for glass: a tank, bottles and a dome over a crystal, each a hollow shell marked `glass`,
 * which the old renderer bakes as a painting and the new one draws see-through.
 */
const P = {
  night: '#0c1020', dusk: '#1c2440', wall: '#39405e', wallLight: '#535c80', wood: '#6a4630', woodDark: '#43291c', woodLight: '#93643f',
  sand: '#d8c08a', sandDark: '#a88c5c', rock: '#5c6470', rockLight: '#8c96a4', leaf: '#2f8c4c', leafLight: '#62c46a', leafDark: '#1c5a34',
  fish: '#f08030', fishLight: '#ffd8a0', fishBlue: '#48a8e8', white: '#f4f0e4', tank: '#7ccfc8', amber: '#c8782c', green: '#4c9c5c', blue: '#4c78c8',
  crystal: '#e060d0', crystalLight: '#ffb0f0', lamp: '#ffd890', metal: '#2a2e3c', bubble: '#c8f4ff',
}

const FISH: [string, number, number, number, string, number][] = [
  ['fish0', -0.42, 0.86, 0.06, P.fish, 1], ['fish1', 0.3, 0.98, -0.08, P.fishBlue, 2], ['fish2', 0.08, 0.76, 0.1, P.fish, 3], ['fish3', -0.2, 1.04, -0.05, P.white, 2],
]
const BOTTLES: [number, number, number, string][] = [[-1.22, 0.1, 0.3, P.amber], [-0.98, 0.075, 0.38, P.green], [-0.76, 0.09, 0.24, P.blue]]

export const FISH_TANK: SceneDoc = {
  name: 'The fish tank',
  loop: 12,
  light: { from: [-0.4, 1, 0.6], ambient: 0.5, shadow: 0.55 },
  palette: Object.values(P),
  look: { dither: 0.5, glow: 1.1, outline: true },
  sky: [P.night, P.dusk],
  camera: { target: [0, 0.85, 0], distance: 6.2, azimuth: 18, elevation: 16, swing: 8 },
  // what things are made of, by name: one edit here changes every part of it
  materials: {
    floorboards: { paint: { kind: 'bands', axis: 'x', size: 0.22, colors: [P.wood, P.woodDark, P.wood, P.woodLight] }, ramp: ['#3a1c3c', '#ffc070'] },
    wood: { paint: { kind: 'faces', top: P.woodLight, side: P.wood, under: P.woodDark }, ramp: ['#3a1c3c', '#ffc070'] },
    plaster: { paint: { kind: 'bands', axis: 'y', size: 0.12, colors: [P.wall, P.wall, P.wallLight, P.wall, P.dusk] }, ramp: ['#141a44', '#b8c4e8'] },
    rock: { paint: { kind: 'patches', size: 0.07, colors: [P.rock, P.rockLight, P.rock] }, ramp: ['#20283c', '#d8dce0'] },
    clearGlass: { paint: P.white, glass: { see: 0.85, mirror: 0.6 } },
  },
  bones: [
    ...FISH.map(([name]) => ({ name, at: [0, 0.9, 0] as [number, number, number] })),
    { name: 'weed0', at: [-0.55, 0.61, -0.1] }, { name: 'weed1', at: [0.5, 0.61, -0.12] }, { name: 'weed2', at: [0.12, 0.61, -0.16] },
    { name: 'bub0', at: [0.62, 0.64, 0.05] }, { name: 'bub1', at: [0.62, 0.64, 0.05] }, { name: 'bub2', at: [0.62, 0.64, 0.05] },
    { name: 'spark', at: [-0.98, 1.66, -0.9] },
  ],
  parts: [
    // the room: a floor and a back wall
    { shape: { kind: 'box', at: [0, -0.1, 0], half: [1.7, 0.1, 1.2] }, material: 'floorboards' },
    { shape: { kind: 'box', at: [0, 1, -1.12], half: [1.7, 1, 0.08] }, material: 'plaster' },
    // the stand and the tank on it
    { shape: { kind: 'box', at: [0, 0.26, 0], half: [0.92, 0.26, 0.4] }, paint: { kind: 'faces', top: P.woodLight, side: { kind: 'bands', axis: 'x', size: 0.3, colors: [P.wood, P.woodDark] }, under: P.woodDark } },
    { shape: { kind: 'cut', shape: { kind: 'box', at: [0, 0.9, 0], half: [0.82, 0.38, 0.33] }, hole: { kind: 'box', at: [0, 0.95, 0], half: [0.78, 0.4, 0.29] } }, paint: P.tank, glass: { see: 0.72, mirror: 0.45 }, noShadow: true, bare: true },
    { shape: { kind: 'rough', shape: { kind: 'box', at: [0, 0.58, 0], half: [0.77, 0.04, 0.28] }, by: 0.012, scale: 0.15 }, paint: { kind: 'patches', size: 0.08, colors: [P.sand, P.sand, P.sandDark, P.sand] } },
    { shape: { kind: 'rough', shape: { kind: 'ball', at: [-0.3, 0.66, -0.08], r: [0.16, 0.1, 0.12] }, by: 0.02, scale: 0.12 }, material: 'rock' },
    { shape: { kind: 'rough', shape: { kind: 'ball', at: [0.34, 0.65, 0.06], r: [0.1, 0.07, 0.09] }, by: 0.015, scale: 0.1 }, material: 'rock' },
    ...[0, 1, 2].flatMap((i) => {
      const [x, z] = [[-0.55, -0.1], [0.5, -0.12], [0.12, -0.16]][i]
      return [-1, 0, 1].map((k) => ({ shape: { kind: 'cone' as const, from: [x + k * 0.03, 0.61, z] as [number, number, number], to: [x + k * 0.07, 0.9 + (k === 0 ? 0.16 : 0.04) + i * 0.03, z] as [number, number, number], r: 0.022, rTo: 0.008 }, paint: k === 0 ? P.leafLight : P.leaf, bone: `weed${i}`, noShadow: true }))
    }),
    ...FISH.flatMap(([bone, x, y, z, color]) => [
      { shape: { kind: 'ball' as const, at: [x, y, z] as [number, number, number], r: [0.07, 0.04, 0.025] as [number, number, number] }, paint: color, bone, noShadow: true },
      { shape: { kind: 'cone' as const, from: [x - 0.06, y, z] as [number, number, number], to: [x - 0.11, y, z] as [number, number, number], r: 0.008, rTo: 0.03 }, paint: P.fishLight, bone, noShadow: true },
    ]),
    ...[0, 1, 2].map((i) => ({ shape: { kind: 'sphere' as const, at: [0.62, 0.64, 0.05] as [number, number, number], r: 0.014 }, paint: P.bubble, bone: `bub${i}`, glow: true, keeps: true, noShadow: true })),
    // a glass float lying on the sand, under the water
    { shape: { kind: 'cut', shape: { kind: 'sphere', at: [-0.05, 0.7, 0.12], r: 0.075 }, hole: { kind: 'sphere', at: [-0.05, 0.7, 0.12], r: 0.05 } }, paint: P.green, glass: { see: 0.6, mirror: 0.5 }, noShadow: true, bare: true },
    // a bottle standing in the sand, under the water: seen through the tank, four walls of glass in a row
    { shape: { kind: 'cut', shape: { kind: 'join', shapes: [{ kind: 'cylinder', at: [0.2, 0.6, 0.1], height: 0.26, r: 0.07 }, { kind: 'cylinder', at: [0.2, 0.86, 0.1], height: 0.08, r: 0.03 }] }, hole: { kind: 'cylinder', at: [0.2, 0.63, 0.1], height: 0.3, r: 0.045 } }, paint: P.amber, glass: { see: 0.6, mirror: 0.5 }, noShadow: true, bare: true },
    // the hood over the tank, with its light
    { shape: { kind: 'box', at: [0, 1.31, 0], half: [0.84, 0.03, 0.35] }, paint: P.metal },
    { shape: { kind: 'box', at: [0, 1.275, 0], half: [0.6, 0.008, 0.05] }, paint: P.bubble, glow: true, noShadow: true, lit: 'always' },
    // a shelf of bottles, one with a spark in it
    { shape: { kind: 'box', at: [-0.98, 1.5, -0.94], half: [0.42, 0.025, 0.14] }, material: 'wood' },
    ...BOTTLES.flatMap(([x, r, h, color]) => [
      { shape: { kind: 'cut' as const, shape: { kind: 'join' as const, shapes: [{ kind: 'cylinder' as const, at: [x, 1.525, -0.92] as [number, number, number], height: h, r }, { kind: 'cylinder' as const, at: [x, 1.525 + h, -0.92] as [number, number, number], height: 0.09, r: r * 0.42 }] }, hole: { kind: 'cylinder' as const, at: [x, 1.55, -0.92] as [number, number, number], height: h - 0.05, r: r - 0.03 } }, paint: color, glass: { see: 0.55, mirror: 0.5 }, noShadow: true, bare: true },
    ]),
    { shape: { kind: 'sphere', at: [-0.98, 1.66, -0.92], r: 0.02 }, paint: P.lamp, bone: 'spark', glow: true, noShadow: true, lit: 'always' },
    // a side table with a glass dome over a crystal
    { shape: { kind: 'join', shapes: [{ kind: 'cylinder', at: [1.3, 0, 0.35], height: 0.5, r: 0.07 }, { kind: 'cylinder', at: [1.3, 0.5, 0.35], height: 0.05, r: 0.3 }, { kind: 'cylinder', at: [1.3, 0, 0.35], height: 0.04, r: 0.2 }] }, material: 'wood' },
    { shape: { kind: 'cut', shape: { kind: 'sphere', at: [1.3, 0.62, 0.35], r: 0.25 }, hole: { kind: 'join', shapes: [{ kind: 'sphere', at: [1.3, 0.62, 0.35], r: 0.215 }, { kind: 'box', at: [1.3, 0.3, 0.35], half: [0.3, 0.25, 0.3] }] } }, material: 'clearGlass', noShadow: true, bare: true },
    { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [1.3, 0.55, 0.35], to: [1.3, 0.76, 0.35], r: 0.045, rTo: 0.008 }, { kind: 'cone', from: [1.3, 0.55, 0.35], to: [1.38, 0.68, 0.38], r: 0.03, rTo: 0.006 }, { kind: 'cone', from: [1.3, 0.55, 0.35], to: [1.23, 0.66, 0.31], r: 0.03, rTo: 0.006 }] }, paint: { kind: 'bands', axis: 'y', size: 0.05, colors: [P.crystal, P.crystalLight] }, glow: true, noShadow: true, lit: 'always' },
  ],
  // the tank is filled nearly to the brim: real water, seen through the open top
  water: { level: 1.2, from: [-0.77, -0.28], to: [0.77, 0.28], color: '#1c6a70', sky: [P.dusk, P.wall], clear: 0.3, cell: 0.014, speed: 0.25, damping: 0.7, ripple: 6, bodies: [{ bone: 'bub0', at: [0.62, 1.2, 0.05], r: 0.03 }, { bone: 'bub1', at: [0.64, 1.2, 0.05], r: 0.03 }] },
  moves: [
    ...FISH.map(([bone, , , , , times], i) => ({ kind: 'sway' as const, bone, axis: 'y' as const, degrees: 22 + i * 6, times, phase: i * 0.27 })),
    ...[0, 1, 2].map((i) => ({ kind: 'sway' as const, bone: `weed${i}`, axis: 'z' as const, degrees: 6, times: 3, phase: i * 0.3 })),
    ...[0, 1, 2].map((i) => ({ kind: 'drift' as const, bone: `bub${i}`, by: [0.02 * (i - 1), 0.57, 0] as [number, number, number], times: 4 + i, grow: [0.6, 1.4] as [number, number], phase: i * 0.31 })),
    { kind: 'drift', bone: 'spark', by: [0, 0.03, 0], times: 6, grow: [0.8, 1.2], phase: 0 },
  ],
  lights: [
    { at: [0, 1.2, 0.1], color: '#a8ecff', strength: 1.5, range: 1.1, lit: 'always' },
    { at: [1.3, 0.7, 0.45], color: P.crystal, strength: 1.2, range: 0.8, lit: 'always' },
    { at: [-0.98, 1.7, -0.75], color: P.lamp, strength: 0.9, range: 0.7, lit: 'always' },
  ],
}

/** The spike's own scenes, drawn by the new renderer only. */
export const SPIKE_SCENES = [described('fish-tank', FISH_TANK, 'A fish tank on a stand at night, with bottles on a shelf and a crystal under a glass dome.')]
