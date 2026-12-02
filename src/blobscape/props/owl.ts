import type { PropDoc, SceneProject } from '../../splat-engine/project.ts'
import type { MadeProp } from './garden.ts'

/**
 * The owl and its cauldron (Diorama's owl scene) as a land and props (docs/scenes-from-props.md): the floor, its
 * bottles, toadstools and stones are the land, and the cauldron, the owl, the candles and the books are library props
 * set down on it. Each was written where it stood in the scene, so its foot is where it stood.
 * Data only, as a scene description is: see docs/scene-descriptions.md.
 */

/** A round of mossy stone floor with potion bottles, toadstools and stones. */
export const WIZARD_FLOOR: PropDoc = {
  name: 'Wizard floor',
  foot: [0, 0, 0],
  doc: {
    name: 'Wizard floor',
    loop: 12,
    light: { from: [0.35, 1, 0.6], ambient: 0.42, shadow: 0.5 },
    palette: [
      '#0a0a14', '#1a1a2a', '#2c2c40', '#4a4a60', '#1f4a34', '#3a7a4c', '#2a1a12', '#4a2e1c',
      '#7a4a28', '#b07a40', '#e0b878', '#f4e4c0', '#6a1050', '#c0208a', '#ff5ac0', '#ffb0e0',
      '#c8401c', '#ff8a2a', '#ffd24a', '#1c2a6a', '#3a4ab0', '#7a8ae0',
    ],
    look: { dither: 0.5, glow: 1.2, outline: true, edges: true },
    camera: { target: [0, 1.2, 0], distance: 5.6, azimuth: 14, elevation: 9, swing: 16 },
    air: { haze: { color: '#1a1a2a', from: 0.5, to: 6 }, specks: [{ kind: 'embers', lit: 'dark', count: 18, from: [0.82, 0.1, 0.2], to: [1.02, 1, 0.4], colors: ['#ff8a2a', '#ffd24a'] }, { kind: 'dust', count: 30, from: [-1.4, 0.4, -0.8], to: [1.4, 2.6, 1], colors: ['#ffb0e0', '#f4e4c0'], glow: true }] },
    parts: [
      { shape: { kind: 'rough', shape: { kind: 'cylinder', at: [0, -0.28, 0], height: 0.28, r: 1.6 }, by: 0.04, scale: 0.3 }, paint: { kind: 'faces', top: { kind: 'hex', size: 0.24, colors: ['#2c2c40', '#4a4a60', '#2c2c40', '#1f4a34', '#2c2c40'], line: '#1a1a2a' }, side: { kind: 'bands', axis: 'y', size: 0.07, colors: ['#1a1a2a', '#2c2c40', '#0a0a14'] } } },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [0.907, 0.02, 1.114], r: [0.16, 0.07, 0.14] }, by: 0.02, scale: 0.1 }, paint: { kind: 'patches', size: 0.08, colors: ['#1f4a34', '#3a7a4c', '#1f4a34'] }, noShadow: true },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [0.677, 0.02, 1.051], r: [0.16, 0.07, 0.14] }, by: 0.02, scale: 0.1 }, paint: { kind: 'patches', size: 0.08, colors: ['#1f4a34', '#3a7a4c', '#1f4a34'] }, noShadow: true },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [0.546, 0.02, -1.064], r: [0.16, 0.07, 0.14] }, by: 0.02, scale: 0.1 }, paint: { kind: 'patches', size: 0.08, colors: ['#1f4a34', '#3a7a4c', '#1f4a34'] }, noShadow: true },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [0.103, 0.02, -1.183], r: [0.16, 0.07, 0.14] }, by: 0.02, scale: 0.1 }, paint: { kind: 'patches', size: 0.08, colors: ['#1f4a34', '#3a7a4c', '#1f4a34'] }, noShadow: true },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [-1.377, 0.02, -0.413], r: [0.16, 0.07, 0.14] }, by: 0.02, scale: 0.1 }, paint: { kind: 'patches', size: 0.08, colors: ['#1f4a34', '#3a7a4c', '#1f4a34'] }, noShadow: true },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [-0.076, 0.02, 1.234], r: [0.16, 0.07, 0.14] }, by: 0.02, scale: 0.1 }, paint: { kind: 'patches', size: 0.08, colors: ['#1f4a34', '#3a7a4c', '#1f4a34'] }, noShadow: true },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [-0.907, 0.02, -1.043], r: [0.16, 0.07, 0.14] }, by: 0.02, scale: 0.1 }, paint: { kind: 'patches', size: 0.08, colors: ['#1f4a34', '#3a7a4c', '#1f4a34'] }, noShadow: true },
      { shape: { kind: 'cylinder', at: [-0.05, 0, 1.15], height: 0.22, r: 0.085 }, glass: { see: 0.45, mirror: 0.4 }, paint: '#3a7a4c', glow: true, noShadow: true },
      { shape: { kind: 'cylinder', at: [-0.05, 0.22, 1.15], height: 0.1, r: 0.035 }, paint: '#4a4a60', noShadow: true },
      { shape: { kind: 'sphere', at: [-0.05, 0.34, 1.15], r: 0.035 }, paint: '#b07a40', noShadow: true },
      { shape: { kind: 'cylinder', at: [0.2, 0, 1.25], height: 0.16, r: 0.085 }, glass: { see: 0.45, mirror: 0.4 }, paint: '#c0208a', glow: true, noShadow: true },
      { shape: { kind: 'cylinder', at: [0.2, 0.16, 1.25], height: 0.1, r: 0.035 }, paint: '#4a4a60', noShadow: true },
      { shape: { kind: 'sphere', at: [0.2, 0.28, 1.25], r: 0.035 }, paint: '#b07a40', noShadow: true },
      { shape: { kind: 'cylinder', at: [-1.2, 0, 0.75], height: 0.2, r: 0.085 }, glass: { see: 0.45, mirror: 0.4 }, paint: '#3a4ab0', glow: true, noShadow: true },
      { shape: { kind: 'cylinder', at: [-1.2, 0.2, 0.75], height: 0.1, r: 0.035 }, paint: '#4a4a60', noShadow: true },
      { shape: { kind: 'sphere', at: [-1.2, 0.32, 0.75], r: 0.035 }, paint: '#b07a40', noShadow: true },
      { shape: { kind: 'cylinder', at: [1.3, 0, -0.55], height: 0.18, r: 0.085 }, glass: { see: 0.45, mirror: 0.4 }, paint: '#ff8a2a', glow: true, noShadow: true },
      { shape: { kind: 'cylinder', at: [1.3, 0.18, -0.55], height: 0.1, r: 0.035 }, paint: '#4a4a60', noShadow: true },
      { shape: { kind: 'sphere', at: [1.3, 0.3, -0.55], r: 0.035 }, paint: '#b07a40', noShadow: true },
      { shape: { kind: 'cylinder', at: [-0.435, 0, -1.37], height: 0.142, r: 0.025 }, paint: '#f4e4c0', noShadow: true },
      { shape: { kind: 'ball', at: [-0.435, 0.142, -1.37], r: [0.075, 0.045, 0.075] }, paint: '#c0208a', noShadow: true },
      { shape: { kind: 'cylinder', at: [-0.72, 0, 0.977], height: 0.099, r: 0.025 }, paint: '#f4e4c0', noShadow: true },
      { shape: { kind: 'ball', at: [-0.72, 0.099, 0.977], r: [0.075, 0.045, 0.075] }, paint: '#c8401c', noShadow: true },
      { shape: { kind: 'cylinder', at: [-0.246, 0, -1.268], height: 0.149, r: 0.025 }, paint: '#f4e4c0', noShadow: true },
      { shape: { kind: 'ball', at: [-0.246, 0.149, -1.268], r: [0.075, 0.045, 0.075] }, paint: '#ff5ac0', noShadow: true },
      { shape: { kind: 'cylinder', at: [0.734, 0, 0.845], height: 0.13, r: 0.025 }, paint: '#f4e4c0', noShadow: true },
      { shape: { kind: 'ball', at: [0.734, 0.13, 0.845], r: [0.075, 0.045, 0.075] }, paint: '#c0208a', noShadow: true },
      { shape: { kind: 'cylinder', at: [0.604, 0, -1.029], height: 0.132, r: 0.025 }, paint: '#f4e4c0', noShadow: true },
      { shape: { kind: 'ball', at: [0.604, 0.132, -1.029], r: [0.075, 0.045, 0.075] }, paint: '#c8401c', noShadow: true },
      { shape: { kind: 'cylinder', at: [0.824, 0, 1.037], height: 0.137, r: 0.025 }, paint: '#f4e4c0', noShadow: true },
      { shape: { kind: 'ball', at: [0.824, 0.137, 1.037], r: [0.075, 0.045, 0.075] }, paint: '#ff5ac0', noShadow: true },
      { shape: { kind: 'cylinder', at: [0.795, 0, 0.615], height: 0.095, r: 0.025 }, paint: '#f4e4c0', noShadow: true },
      { shape: { kind: 'ball', at: [0.795, 0.095, 0.615], r: [0.075, 0.045, 0.075] }, paint: '#c0208a', noShadow: true },
      { shape: { kind: 'cylinder', at: [-0.042, 0, -0.969], height: 0.131, r: 0.025 }, paint: '#f4e4c0', noShadow: true },
      { shape: { kind: 'ball', at: [-0.042, 0.131, -0.969], r: [0.075, 0.045, 0.075] }, paint: '#c8401c', noShadow: true },
    ],
  },
}

/** A cauldron of glowing pink potion over a log fire, stirring itself with a ladle, its brew swirling, bubbling and popping, and throwing sparks. */
export const CAULDRON: PropDoc = {
  name: 'Cauldron',
  foot: [0.607, -0.06, 0.294],
  doc: {
    name: 'Cauldron',
    loop: 12,
    light: { from: [0.35, 1, 0.6], ambient: 0.42, shadow: 0.5 },
    palette: [
      '#0a0a14', '#1a1a2a', '#2c2c40', '#4a4a60', '#1f4a34', '#3a7a4c', '#2a1a12', '#4a2e1c',
      '#7a4a28', '#b07a40', '#e0b878', '#f4e4c0', '#6a1050', '#c0208a', '#ff5ac0', '#ffb0e0',
      '#c8401c', '#ff8a2a', '#ffd24a', '#1c2a6a', '#3a4ab0', '#7a8ae0',
    ],
    look: { dither: 0.5, glow: 1.2, outline: true, edges: true },
    camera: { target: [0, 1.2, 0], distance: 5.6, azimuth: 14, elevation: 9, swing: 16 },
    bones: [
      { name: 'ladle', at: [0.62, 0.84, 0.3] },
      { name: 'bub0', at: [0.657, 0.88, 0.197] },
      { name: 'bub1', at: [0.559, 0.88, 0.429] },
      { name: 'bub2', at: [0.496, 0.88, 0.276] },
      { name: 'bub3', at: [0.618, 0.88, 0.034] },
      { name: 'bub4', at: [0.422, 0.88, 0.551] },
      { name: 'bub5', at: [0.79, 0.88, 0.466] },
      { name: 'bub6', at: [0.5, 0.88, 0.317] },
      { name: 'bub7', at: [0.464, 0.88, 0.487] },
      { name: 'bub8', at: [0.628, 0.88, 0.135] },
      { name: 'bub9', at: [0.717, 0.88, 0.216] },
      { name: 'spark0', at: [0.62, 1.361, 0.3] },
      { name: 'spark1', at: [0.62, 1.163, 0.3] },
      { name: 'spark2', at: [0.62, 1.358, 0.3] },
      { name: 'spark3', at: [0.62, 2.229, 0.3] },
      { name: 'spark4', at: [0.62, 1.883, 0.3] },
      { name: 'spark5', at: [0.62, 1.166, 0.3] },
      { name: 'spark6', at: [0.62, 1.039, 0.3] },
      { name: 'spark7', at: [0.62, 1.785, 0.3] },
    ],
    parts: [
      // the pot is hollowed under its rim, so the potion has a bowl to lie in
      { shape: { kind: 'cut', shape: { kind: 'cut', shape: { kind: 'sphere', at: [0.62, 0.62, 0.3], r: 0.52 }, hole: { kind: 'box', at: [0.62, 1.2, 0.3], half: [0.7, 0.34, 0.7] } }, hole: { kind: 'ball', at: [0.62, 0.86, 0.3], r: [0.42, 0.13, 0.42] } }, paint: { kind: 'bands', axis: 'y', size: 0.09, colors: ['#1a1a2a', '#2c2c40', '#1a1a2a', '#0a0a14'] } },
      { shape: { kind: 'ring', at: [0.62, 0.86, 0.3], r: 0.44, tube: 0.06 }, paint: '#4a4a60' },
      { shape: { kind: 'cone', from: [0.936, 0.28, 0.473], to: [1.059, 0, 0.54], r: 0.06, rTo: 0.045 }, paint: '#1a1a2a', noShadow: true },
      { shape: { kind: 'cone', from: [0.313, 0.28, 0.487], to: [0.193, 0, 0.56], r: 0.06, rTo: 0.045 }, paint: '#1a1a2a', noShadow: true },
      { shape: { kind: 'cone', from: [0.612, 0.28, -0.06], to: [0.608, 0, -0.2], r: 0.06, rTo: 0.045 }, paint: '#1a1a2a', noShadow: true },
      { shape: { kind: 'ring', at: [0.12, 0.72, 0.3], r: 0.09, tube: 0.025 }, paint: '#4a4a60', noShadow: true },
      { shape: { kind: 'ring', at: [1.12, 0.72, 0.3], r: 0.09, tube: 0.025 }, paint: '#4a4a60', noShadow: true },
      { shape: { kind: 'cone', from: [1.159, 0.05, 0.409], to: [0.424, 0.07, 0.26], r: 0.06, rTo: 0.05 }, paint: { kind: 'bands', axis: 'x', size: 0.06, colors: ['#4a2e1c', '#2a1a12', '#7a4a28'] }, noShadow: true },
      { shape: { kind: 'cone', from: [0.511, 0.05, 0.839], to: [0.66, 0.07, 0.104], r: 0.06, rTo: 0.05 }, paint: { kind: 'bands', axis: 'x', size: 0.06, colors: ['#4a2e1c', '#2a1a12', '#7a4a28'] }, noShadow: true },
      { shape: { kind: 'cone', from: [0.081, 0.05, 0.191], to: [0.816, 0.07, 0.34], r: 0.06, rTo: 0.05 }, paint: { kind: 'bands', axis: 'x', size: 0.06, colors: ['#4a2e1c', '#2a1a12', '#7a4a28'] }, noShadow: true },
      { shape: { kind: 'cone', from: [0.729, 0.05, -0.239], to: [0.58, 0.07, 0.496], r: 0.06, rTo: 0.05 }, paint: { kind: 'bands', axis: 'x', size: 0.06, colors: ['#4a2e1c', '#2a1a12', '#7a4a28'] }, noShadow: true },
      { shape: { kind: 'cone', from: [0.82, 0.8, 0.3], to: [0.96, 1.55, 0.35], r: 0.03, rTo: 0.025 }, paint: { kind: 'bands', axis: 'y', size: 0.1, colors: ['#b07a40', '#7a4a28'] }, bone: 'ladle', noShadow: true },
      { shape: { kind: 'sphere', at: [0.96, 1.58, 0.35], r: 0.05 }, paint: '#e0b878', bone: 'ladle', noShadow: true },
      { shape: { kind: 'sphere', at: [0.657, 0.88, 0.197], r: 0.052 }, paint: '#ffb0e0', bone: 'bub0', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.559, 0.88, 0.429], r: 0.04 }, paint: '#ff5ac0', bone: 'bub1', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.496, 0.88, 0.276], r: 0.051 }, paint: '#ffb0e0', bone: 'bub2', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.618, 0.88, 0.034], r: 0.034 }, paint: '#ffb0e0', bone: 'bub3', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.422, 0.88, 0.551], r: 0.061 }, paint: '#ff5ac0', bone: 'bub4', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.79, 0.88, 0.466], r: 0.04 }, paint: '#ffb0e0', bone: 'bub5', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.5, 0.88, 0.317], r: 0.031 }, paint: '#ffb0e0', bone: 'bub6', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.464, 0.88, 0.487], r: 0.063 }, paint: '#ff5ac0', bone: 'bub7', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.628, 0.88, 0.135], r: 0.036 }, paint: '#ffb0e0', bone: 'bub8', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.717, 0.88, 0.216], r: 0.054 }, paint: '#ffb0e0', bone: 'bub9', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [1.399, 1.361, 0.3], r: 0.022 }, paint: '#ffb0e0', bone: 'spark0', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [1.096, 1.163, 0.79], r: 0.022 }, paint: '#ffd24a', bone: 'spark1', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.601, 1.358, 0.953], r: 0.022 }, paint: '#ffb0e0', bone: 'spark2', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.149, 2.229, 0.731], r: 0.022 }, paint: '#ffd24a', bone: 'spark3', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.185, 1.883, 0.253], r: 0.022 }, paint: '#ffb0e0', bone: 'spark4', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.201, 1.166, -0.185], r: 0.022 }, paint: '#ffd24a', bone: 'spark5', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.678, 1.039, -0.365], r: 0.022 }, paint: '#ffb0e0', bone: 'spark6', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [1.279, 1.785, -0.237], r: 0.022 }, paint: '#ffd24a', bone: 'spark7', glow: true, noShadow: true },
    ],
    moves: [
      { kind: 'spin', bone: 'ladle', axis: 'y', times: 3 },
      { kind: 'drift', bone: 'bub0', by: [-0.11, 1.103, 0.1], times: 2, grow: [0.4, 1.5], phase: 0.278 },
      { kind: 'drift', bone: 'bub1', by: [-0.052, 1.584, -0.028], times: 3, grow: [0.4, 1.5], phase: 0.597 },
      { kind: 'drift', bone: 'bub2', by: [0.083, 1.469, 0.011], times: 4, grow: [0.4, 1.5], phase: 0.895 },
      { kind: 'drift', bone: 'bub3', by: [0.004, 1.118, -0.006], times: 2, grow: [0.4, 1.5], phase: 0.276 },
      { kind: 'drift', bone: 'bub4', by: [0.192, 1.548, 0.122], times: 3, grow: [0.4, 1.5], phase: 0.309 },
      { kind: 'drift', bone: 'bub5', by: [0.015, 1.57, 0.062], times: 4, grow: [0.4, 1.5], phase: 0.179 },
      { kind: 'drift', bone: 'bub6', by: [0.039, 0.914, 0.123], times: 2, grow: [0.4, 1.5], phase: 0.903 },
      { kind: 'drift', bone: 'bub7', by: [0.17, 1.475, 0.118], times: 3, grow: [0.4, 1.5], phase: 0.128 },
      { kind: 'drift', bone: 'bub8', by: [-0.134, 1.754, -0.131], times: 4, grow: [0.4, 1.5], phase: 0.485 },
      { kind: 'drift', bone: 'bub9', by: [0.18, 1.247, -0.122], times: 2, grow: [0.4, 1.5], phase: 0.688 },
      { kind: 'spin', bone: 'spark0', axis: 'y', times: 1, phase: 0 },
      { kind: 'bob', bone: 'spark0', by: [0, 0.15, 0], times: 3, phase: 0 },
      { kind: 'spin', bone: 'spark1', axis: 'y', times: 2, phase: 0.13 },
      { kind: 'bob', bone: 'spark1', by: [0, 0.15, 0], times: 3, phase: 0.2 },
      { kind: 'spin', bone: 'spark2', axis: 'y', times: 1, phase: 0.26 },
      { kind: 'bob', bone: 'spark2', by: [0, 0.15, 0], times: 3, phase: 0.4 },
      { kind: 'spin', bone: 'spark3', axis: 'y', times: 2, phase: 0.39 },
      { kind: 'bob', bone: 'spark3', by: [0, 0.15, 0], times: 3, phase: 0.6 },
      { kind: 'spin', bone: 'spark4', axis: 'y', times: 1, phase: 0.52 },
      { kind: 'bob', bone: 'spark4', by: [0, 0.15, 0], times: 3, phase: 0.8 },
      { kind: 'spin', bone: 'spark5', axis: 'y', times: 2, phase: 0.65 },
      { kind: 'bob', bone: 'spark5', by: [0, 0.15, 0], times: 3, phase: 0 },
      { kind: 'spin', bone: 'spark6', axis: 'y', times: 1, phase: 0.78 },
      { kind: 'bob', bone: 'spark6', by: [0, 0.15, 0], times: 3, phase: 0.2 },
      { kind: 'spin', bone: 'spark7', axis: 'y', times: 2, phase: 0.91 },
      { kind: 'bob', bone: 'spark7', by: [0, 0.15, 0], times: 3, phase: 0.4 },
    ],
    // the brew itself: stirred round as the ladle goes, marbled in two pinks, bubbling and popping (potion.ts)
    potion: { at: [0.62, 0.3], r: 0.38, level: 0.82, colors: ['#3a0830', '#8a1468', '#e05ab8', '#ffd8f0'], stir: 2, bubbles: 26, pop: 0.075, dome: 0.7, froth: 1.6 },
    // the log fire under the pot is the shared fire recipe (fire.ts): five small beds round it, licking up its sides
    fires: [
      { at: [0.92, 0.07, 0.3], r: 0.07, height: 0.3, sparks: 1, colors: ['#c8401c', '#ff8a2a', '#ffd24a', '#f4e4c0'], lit: 'dark', seed: 5 },
      { at: [0.713, 0.07, 0.585], r: 0.07, height: 0.3, sparks: 1, colors: ['#c8401c', '#ff8a2a', '#ffd24a', '#f4e4c0'], lit: 'dark', seed: 6 },
      { at: [0.377, 0.07, 0.476], r: 0.07, height: 0.3, sparks: 1, colors: ['#c8401c', '#ff8a2a', '#ffd24a', '#f4e4c0'], lit: 'dark', seed: 7 },
      { at: [0.377, 0.07, 0.124], r: 0.07, height: 0.3, sparks: 1, colors: ['#c8401c', '#ff8a2a', '#ffd24a', '#f4e4c0'], lit: 'dark', seed: 8 },
      { at: [0.713, 0.07, 0.015], r: 0.07, height: 0.3, sparks: 1, colors: ['#c8401c', '#ff8a2a', '#ffd24a', '#f4e4c0'], lit: 'dark', seed: 9 },
    ],
    lights: [
      { at: [0.62, 1.1, 0.3], color: '#ff5ac0', strength: 2.4, range: 2.2, lit: 'always', flicker: { by: 0.2, times: 6 } },
      { at: [0.62, 0.15, 0.4], color: '#ff8a2a', strength: 1.8, range: 1.6, lit: 'dark', flicker: { by: 0.35, times: 9 }, fire: 0 },
    ],
  },
}

/** A great owl in a starry wizard hat on a stump, blinking and stretching its wings. */
export const WIZARD_OWL: PropDoc = {
  name: 'Wizard owl',
  foot: [-0.62, -0.09, -0.15],
  doc: {
    name: 'Wizard owl',
    loop: 12,
    light: { from: [0.35, 1, 0.6], ambient: 0.42, shadow: 0.5 },
    palette: [
      '#0a0a14', '#1a1a2a', '#2c2c40', '#4a4a60', '#1f4a34', '#3a7a4c', '#2a1a12', '#4a2e1c',
      '#7a4a28', '#b07a40', '#e0b878', '#f4e4c0', '#6a1050', '#c0208a', '#ff5ac0', '#ffb0e0',
      '#c8401c', '#ff8a2a', '#ffd24a', '#1c2a6a', '#3a4ab0', '#7a8ae0',
    ],
    look: { dither: 0.5, glow: 1.2, outline: true, edges: true },
    camera: { target: [0, 1.2, 0], distance: 5.6, azimuth: 14, elevation: 9, swing: 16 },
    bones: [
      { name: 'body', at: [-0.62, 0.55, -0.05] },
      { name: 'bodyin', at: [-0.62, 0.55, -0.05] },
      { name: 'wingL', at: [-1.04, 1.55, -0.05], parent: 'body' },
      { name: 'wingR', at: [-0.2, 1.55, -0.05], parent: 'body' },
      { name: 'head', at: [-0.62, 1.8, -0.05], parent: 'body' },
    ],
    parts: [
      { shape: { kind: 'rough', shape: { kind: 'cylinder', at: [-0.62, 0, -0.05], height: 0.55, r: 0.4, rTop: 0.33 }, by: 0.025, scale: 0.12 }, paint: { kind: 'faces', top: { kind: 'bands', axis: 'x', size: 0.06, colors: ['#e0b878', '#b07a40'] }, side: { kind: 'bands', axis: 'x', size: 0.07, colors: ['#4a2e1c', '#2a1a12', '#4a2e1c', '#7a4a28'] } } },
      { shape: { kind: 'cone', from: [-0.391, 0.12, 0.143], to: [-0.146, 0, 0.349], r: 0.09, rTo: 0.04 }, paint: { kind: 'bands', axis: 'x', size: 0.07, colors: ['#4a2e1c', '#2a1a12'] }, noShadow: true },
      { shape: { kind: 'cone', from: [-0.813, 0.12, 0.179], to: [-1.019, 0, 0.424], r: 0.09, rTo: 0.04 }, paint: { kind: 'bands', axis: 'x', size: 0.07, colors: ['#4a2e1c', '#2a1a12'] }, noShadow: true },
      { shape: { kind: 'cone', from: [-0.849, 0.12, -0.243], to: [-1.094, 0, -0.449], r: 0.09, rTo: 0.04 }, paint: { kind: 'bands', axis: 'x', size: 0.07, colors: ['#4a2e1c', '#2a1a12'] }, noShadow: true },
      { shape: { kind: 'cone', from: [-0.427, 0.12, -0.279], to: [-0.221, 0, -0.524], r: 0.09, rTo: 0.04 }, paint: { kind: 'bands', axis: 'x', size: 0.07, colors: ['#4a2e1c', '#2a1a12'] }, noShadow: true },
      { shape: { kind: 'ball', at: [-0.62, 1.2, -0.05], r: [0.5, 0.68, 0.46] }, paint: { kind: 'split', axis: 'z', at: 0.15, below: { kind: 'speckle', size: 0.045, colors: ['#7a4a28', '#b07a40', '#7a4a28', '#4a2e1c'] }, above: { kind: 'speckle', size: 0.045, colors: ['#e0b878', '#f4e4c0', '#e0b878', '#b07a40'] } }, bone: 'body' },
      { shape: { kind: 'ball', at: [-0.62, 1.2, -0.05], r: [0.42, 0.6, 0.38] }, paint: '#2a1a12', bone: 'bodyin', noShadow: true },
      { shape: { kind: 'cone', from: [-0.62, 0.75, -0.35], to: [-0.62, 0.5, -0.67], r: 0.16, rTo: 0.08 }, paint: { kind: 'speckle', size: 0.045, colors: ['#7a4a28', '#b07a40', '#7a4a28', '#4a2e1c'] }, bone: 'body', noShadow: true },
      { shape: { kind: 'cone', from: [-0.85, 0.6, 0.17], to: [-0.88, 0.56, 0.37], r: 0.035, rTo: 0.02 }, paint: '#ff8a2a', bone: 'body', noShadow: true },
      { shape: { kind: 'cone', from: [-0.78, 0.6, 0.17], to: [-0.78, 0.56, 0.37], r: 0.035, rTo: 0.02 }, paint: '#ff8a2a', bone: 'body', noShadow: true },
      { shape: { kind: 'cone', from: [-0.71, 0.6, 0.17], to: [-0.68, 0.56, 0.37], r: 0.035, rTo: 0.02 }, paint: '#ff8a2a', bone: 'body', noShadow: true },
      { shape: { kind: 'ball', at: [-1.12, 1.12, -0.09], r: [0.14, 0.55, 0.34] }, paint: { kind: 'speckle', size: 0.045, colors: ['#4a2e1c', '#7a4a28', '#4a2e1c', '#2a1a12'] }, bone: 'wingL' },
      { shape: { kind: 'cone', from: [-0.53, 0.6, 0.17], to: [-0.56, 0.56, 0.37], r: 0.035, rTo: 0.02 }, paint: '#ff8a2a', bone: 'body', noShadow: true },
      { shape: { kind: 'cone', from: [-0.46, 0.6, 0.17], to: [-0.46, 0.56, 0.37], r: 0.035, rTo: 0.02 }, paint: '#ff8a2a', bone: 'body', noShadow: true },
      { shape: { kind: 'cone', from: [-0.39, 0.6, 0.17], to: [-0.36, 0.56, 0.37], r: 0.035, rTo: 0.02 }, paint: '#ff8a2a', bone: 'body', noShadow: true },
      { shape: { kind: 'ball', at: [-0.12, 1.12, -0.09], r: [0.14, 0.55, 0.34] }, paint: { kind: 'speckle', size: 0.045, colors: ['#4a2e1c', '#7a4a28', '#4a2e1c', '#2a1a12'] }, bone: 'wingR' },
      { shape: { kind: 'ball', at: [-0.62, 2.05, -0.05], r: [0.47, 0.4, 0.42] }, paint: { kind: 'speckle', size: 0.045, colors: ['#7a4a28', '#b07a40', '#7a4a28', '#4a2e1c'] }, bone: 'head' },
      { shape: { kind: 'ball', at: [-0.82, 2.06, 0.25], r: [0.22, 0.22, 0.14] }, paint: '#f4e4c0', bone: 'head', noShadow: true },
      { shape: { kind: 'sphere', at: [-0.82, 2.07, 0.35], r: 0.11 }, paint: '#ffd24a', bone: 'head', glow: true, keeps: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.82, 2.07, 0.435], r: 0.05 }, paint: '#0a0a14', bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [-0.92, 2.3, 0], to: [-1.08, 2.62, -0.05], r: 0.1, rTo: 0.02 }, paint: '#4a2e1c', bone: 'head', noShadow: true },
      { shape: { kind: 'ball', at: [-0.42, 2.06, 0.25], r: [0.22, 0.22, 0.14] }, paint: '#f4e4c0', bone: 'head', noShadow: true },
      { shape: { kind: 'sphere', at: [-0.42, 2.07, 0.35], r: 0.11 }, paint: '#ffd24a', bone: 'head', glow: true, keeps: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.42, 2.07, 0.435], r: 0.05 }, paint: '#0a0a14', bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [-0.32, 2.3, 0], to: [-0.16, 2.62, -0.05], r: 0.1, rTo: 0.02 }, paint: '#4a2e1c', bone: 'head', noShadow: true },
      { shape: { kind: 'cone', from: [-0.62, 2, 0.35], to: [-0.62, 1.88, 0.47], r: 0.055, rTo: 0.02 }, paint: '#ff8a2a', bone: 'head', noShadow: true },
      { shape: { kind: 'cylinder', at: [-0.62, 2.36, -0.05], height: 0.05, r: 0.5 }, paint: { kind: 'bands', axis: 'x', size: 0.1, colors: ['#3a4ab0', '#1c2a6a'] }, bone: 'head' },
      { shape: { kind: 'cylinder', at: [-0.62, 2.4, -0.05], height: 0.75, r: 0.3, rTop: 0.03 }, paint: { kind: 'speckle', size: 0.09, colors: ['#3a4ab0', '#3a4ab0', '#1c2a6a', '#3a4ab0'] }, bone: 'head' },
      { shape: { kind: 'join', shapes: [{ kind: 'sphere', at: [-0.538, 2.6, 0.176], r: 0.031 }, { kind: 'cone', from: [-0.538, 2.6, 0.176], to: [-0.458, 2.6, 0.146], r: 0.026, rTo: 0.004 }, { kind: 'cone', from: [-0.538, 2.6, 0.176], to: [-0.618, 2.6, 0.205], r: 0.026, rTo: 0.004 }, { kind: 'cone', from: [-0.538, 2.6, 0.176], to: [-0.55, 2.7, 0.142], r: 0.026, rTo: 0.004 }, { kind: 'cone', from: [-0.538, 2.6, 0.176], to: [-0.526, 2.5, 0.209], r: 0.026, rTo: 0.004 }] }, paint: '#ffd24a', bone: 'head', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'sphere', at: [-0.76, 2.76, 0.067], r: 0.023 }, { kind: 'cone', from: [-0.76, 2.76, 0.067], to: [-0.718, 2.76, 0.117], r: 0.019, rTo: 0.004 }, { kind: 'cone', from: [-0.76, 2.76, 0.067], to: [-0.802, 2.76, 0.017], r: 0.019, rTo: 0.004 }, { kind: 'cone', from: [-0.76, 2.76, 0.067], to: [-0.739, 2.836, 0.05], r: 0.019, rTo: 0.004 }, { kind: 'cone', from: [-0.76, 2.76, 0.067], to: [-0.781, 2.684, 0.085], r: 0.019, rTo: 0.004 }] }, paint: '#ffd24a', bone: 'head', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'sphere', at: [-0.391, 2.62, -0.09], r: 0.025 }, { kind: 'cone', from: [-0.391, 2.62, -0.09], to: [-0.403, 2.62, -0.159], r: 0.021, rTo: 0.004 }, { kind: 'cone', from: [-0.391, 2.62, -0.09], to: [-0.379, 2.62, -0.021], r: 0.021, rTo: 0.004 }, { kind: 'cone', from: [-0.391, 2.62, -0.09], to: [-0.42, 2.702, -0.085], r: 0.021, rTo: 0.004 }, { kind: 'cone', from: [-0.391, 2.62, -0.09], to: [-0.362, 2.538, -0.096], r: 0.021, rTo: 0.004 }] }, paint: '#ffd24a', bone: 'head', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'sphere', at: [-0.817, 2.6, -0.188], r: 0.029 }, { kind: 'cone', from: [-0.817, 2.6, -0.188], to: [-0.862, 2.6, -0.122], r: 0.024, rTo: 0.004 }, { kind: 'cone', from: [-0.817, 2.6, -0.188], to: [-0.771, 2.6, -0.253], r: 0.024, rTo: 0.004 }, { kind: 'cone', from: [-0.817, 2.6, -0.188], to: [-0.789, 2.694, -0.168], r: 0.024, rTo: 0.004 }, { kind: 'cone', from: [-0.817, 2.6, -0.188], to: [-0.844, 2.506, -0.207], r: 0.024, rTo: 0.004 }] }, paint: '#ffd24a', bone: 'head', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'sphere', at: [-0.59, 2.78, -0.223], r: 0.025 }, { kind: 'cone', from: [-0.59, 2.78, -0.223], to: [-0.659, 2.78, -0.235], r: 0.021, rTo: 0.004 }, { kind: 'cone', from: [-0.59, 2.78, -0.223], to: [-0.521, 2.78, -0.21], r: 0.021, rTo: 0.004 }, { kind: 'cone', from: [-0.59, 2.78, -0.223], to: [-0.595, 2.862, -0.193], r: 0.021, rTo: 0.004 }, { kind: 'cone', from: [-0.59, 2.78, -0.223], to: [-0.584, 2.698, -0.252], r: 0.021, rTo: 0.004 }] }, paint: '#ffd24a', bone: 'head', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'sphere', at: [-0.503, 2.9, 0.012], r: 0.02 }, { kind: 'cone', from: [-0.503, 2.9, 0.012], to: [-0.478, 2.9, -0.037], r: 0.017, rTo: 0.004 }, { kind: 'cone', from: [-0.503, 2.9, 0.012], to: [-0.529, 2.9, 0.061], r: 0.017, rTo: 0.004 }, { kind: 'cone', from: [-0.503, 2.9, 0.012], to: [-0.524, 2.965, 0.001], r: 0.017, rTo: 0.004 }, { kind: 'cone', from: [-0.503, 2.9, 0.012], to: [-0.483, 2.835, 0.023], r: 0.017, rTo: 0.004 }] }, paint: '#ffd24a', bone: 'head', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'sphere', at: [-0.645, 2.93, 0.069], r: 0.018 }, { kind: 'cone', from: [-0.645, 2.93, 0.069], to: [-0.596, 2.93, 0.079], r: 0.015, rTo: 0.004 }, { kind: 'cone', from: [-0.645, 2.93, 0.069], to: [-0.694, 2.93, 0.058], r: 0.015, rTo: 0.004 }, { kind: 'cone', from: [-0.645, 2.93, 0.069], to: [-0.641, 2.989, 0.048], r: 0.015, rTo: 0.004 }, { kind: 'cone', from: [-0.645, 2.93, 0.069], to: [-0.65, 2.871, 0.089], r: 0.015, rTo: 0.004 }] }, paint: '#ffd24a', bone: 'head', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'sphere', at: [-0.895, 2.5, -0.026], r: 0.018 }, { kind: 'cone', from: [-0.895, 2.5, -0.026], to: [-0.891, 2.5, 0.024], r: 0.015, rTo: 0.004 }, { kind: 'cone', from: [-0.895, 2.5, -0.026], to: [-0.899, 2.5, -0.076], r: 0.015, rTo: 0.004 }, { kind: 'cone', from: [-0.895, 2.5, -0.026], to: [-0.874, 2.559, -0.028], r: 0.015, rTo: 0.004 }, { kind: 'cone', from: [-0.895, 2.5, -0.026], to: [-0.916, 2.441, -0.024], r: 0.015, rTo: 0.004 }] }, paint: '#ffd24a', bone: 'head', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'sphere', at: [-0.486, 2.52, -0.283], r: 0.02 }, { kind: 'cone', from: [-0.486, 2.52, -0.283], to: [-0.533, 2.52, -0.31], r: 0.017, rTo: 0.004 }, { kind: 'cone', from: [-0.486, 2.52, -0.283], to: [-0.438, 2.52, -0.255], r: 0.017, rTo: 0.004 }, { kind: 'cone', from: [-0.486, 2.52, -0.283], to: [-0.497, 2.585, -0.263], r: 0.017, rTo: 0.004 }, { kind: 'cone', from: [-0.486, 2.52, -0.283], to: [-0.474, 2.455, -0.303], r: 0.017, rTo: 0.004 }] }, paint: '#ffd24a', bone: 'head', noShadow: true },
      { shape: { kind: 'ring', at: [-0.62, 2.44, -0.05], r: 0.3, tube: 0.035 }, paint: '#ffd24a', bone: 'head', noShadow: true },
    ],
    moves: [
      { kind: 'pulse', bone: 'body', size: [0.99, 1.025], times: 3 },
      { kind: 'sway', bone: 'wingL', axis: 'z', degrees: 5, times: 3, phase: 0 },
      { kind: 'sway', bone: 'wingR', axis: 'z', degrees: 5, times: 3, phase: 0.5 },
      { kind: 'sway', bone: 'head', axis: 'y', degrees: 28, times: 1, phase: 0.1 },
      { kind: 'sway', bone: 'head', axis: 'z', degrees: 6, times: 2 },
    ],
  },
}

/** A candle whose flame flickers and lights what is round it when it is dark. */
export const LIT_CANDLE: PropDoc = {
  name: 'Lit candle',
  foot: [-0.9, 0, 0.95],
  doc: {
    name: 'Lit candle',
    loop: 12,
    light: { from: [0.35, 1, 0.6], ambient: 0.42, shadow: 0.5 },
    palette: [
      '#0a0a14', '#1a1a2a', '#2c2c40', '#4a4a60', '#1f4a34', '#3a7a4c', '#2a1a12', '#4a2e1c',
      '#7a4a28', '#b07a40', '#e0b878', '#f4e4c0', '#6a1050', '#c0208a', '#ff5ac0', '#ffb0e0',
      '#c8401c', '#ff8a2a', '#ffd24a', '#1c2a6a', '#3a4ab0', '#7a8ae0',
    ],
    look: { dither: 0.5, glow: 1.2, outline: true, edges: true },
    camera: { target: [0, 1.2, 0], distance: 5.6, azimuth: 14, elevation: 9, swing: 16 },
    parts: [
      { shape: { kind: 'cylinder', at: [-0.9, 0, 0.95], height: 0.3, r: 0.05 }, paint: { kind: 'bands', axis: 'y', size: 0.08, colors: ['#f4e4c0', '#e0b878'] }, noShadow: true },
    ],
    // its flame is the shared fire recipe (fire.ts), a small bed at the wick
    fires: [{ at: [-0.9, 0.312, 0.95], r: 0.022, height: 0.15, sparks: 0, colors: ['#c8401c', '#ff8a2a', '#ffd24a', '#f4e4c0'], lit: 'dark', seed: 1 }],
    lights: [
      { at: [-0.9, 0.42, 0.95], color: '#ffd24a', strength: 1, range: 1.2, lit: 'dark', flicker: { by: 0.3, times: 11 }, fire: 0 },
    ],
  },
}

/** A short candle with a flickering flame when it is dark. */
export const SHORT_CANDLE: PropDoc = {
  name: 'Short candle',
  foot: [1.25, 0, 0.95],
  doc: {
    name: 'Short candle',
    loop: 12,
    light: { from: [0.35, 1, 0.6], ambient: 0.42, shadow: 0.5 },
    palette: [
      '#0a0a14', '#1a1a2a', '#2c2c40', '#4a4a60', '#1f4a34', '#3a7a4c', '#2a1a12', '#4a2e1c',
      '#7a4a28', '#b07a40', '#e0b878', '#f4e4c0', '#6a1050', '#c0208a', '#ff5ac0', '#ffb0e0',
      '#c8401c', '#ff8a2a', '#ffd24a', '#1c2a6a', '#3a4ab0', '#7a8ae0',
    ],
    look: { dither: 0.5, glow: 1.2, outline: true, edges: true },
    camera: { target: [0, 1.2, 0], distance: 5.6, azimuth: 14, elevation: 9, swing: 16 },
    parts: [
      { shape: { kind: 'cylinder', at: [1.25, 0, 0.95], height: 0.22, r: 0.05 }, paint: { kind: 'bands', axis: 'y', size: 0.08, colors: ['#f4e4c0', '#e0b878'] }, noShadow: true },
    ],
    // its flame is the shared fire recipe (fire.ts), a small bed at the wick
    fires: [{ at: [1.25, 0.232, 0.95], r: 0.022, height: 0.15, sparks: 0, colors: ['#c8401c', '#ff8a2a', '#ffd24a', '#f4e4c0'], lit: 'dark', seed: 2 }],
  },
}

/** A tall candle with a flickering flame when it is dark. */
export const TALL_CANDLE: PropDoc = {
  name: 'Tall candle',
  foot: [0.1, 0, -1.25],
  doc: {
    name: 'Tall candle',
    loop: 12,
    light: { from: [0.35, 1, 0.6], ambient: 0.42, shadow: 0.5 },
    palette: [
      '#0a0a14', '#1a1a2a', '#2c2c40', '#4a4a60', '#1f4a34', '#3a7a4c', '#2a1a12', '#4a2e1c',
      '#7a4a28', '#b07a40', '#e0b878', '#f4e4c0', '#6a1050', '#c0208a', '#ff5ac0', '#ffb0e0',
      '#c8401c', '#ff8a2a', '#ffd24a', '#1c2a6a', '#3a4ab0', '#7a8ae0',
    ],
    look: { dither: 0.5, glow: 1.2, outline: true, edges: true },
    camera: { target: [0, 1.2, 0], distance: 5.6, azimuth: 14, elevation: 9, swing: 16 },
    parts: [
      { shape: { kind: 'cylinder', at: [0.1, 0, -1.25], height: 0.36, r: 0.05 }, paint: { kind: 'bands', axis: 'y', size: 0.08, colors: ['#f4e4c0', '#e0b878'] }, noShadow: true },
    ],
    // its flame is the shared fire recipe (fire.ts), a small bed at the wick
    fires: [{ at: [0.1, 0.372, -1.25], r: 0.022, height: 0.15, sparks: 0, colors: ['#c8401c', '#ff8a2a', '#ffd24a', '#f4e4c0'], lit: 'dark', seed: 3 }],
  },
}

/** A stack of three old books with a candle burning on top when it is dark. */
export const BOOKS_AND_CANDLE: PropDoc = {
  name: 'Books and candle',
  foot: [-1.05, -0.015, -0.75],
  doc: {
    name: 'Books and candle',
    loop: 12,
    light: { from: [0.35, 1, 0.6], ambient: 0.42, shadow: 0.5 },
    palette: [
      '#0a0a14', '#1a1a2a', '#2c2c40', '#4a4a60', '#1f4a34', '#3a7a4c', '#2a1a12', '#4a2e1c',
      '#7a4a28', '#b07a40', '#e0b878', '#f4e4c0', '#6a1050', '#c0208a', '#ff5ac0', '#ffb0e0',
      '#c8401c', '#ff8a2a', '#ffd24a', '#1c2a6a', '#3a4ab0', '#7a8ae0',
    ],
    look: { dither: 0.5, glow: 1.2, outline: true, edges: true },
    camera: { target: [0, 1.2, 0], distance: 5.6, azimuth: 14, elevation: 9, swing: 16 },
    parts: [
      { shape: { kind: 'box', at: [-1.05, 0.045, -0.75], half: [0.24, 0.04, 0.16] }, paint: { kind: 'faces', top: '#3a4ab0', side: { kind: 'bands', axis: 'y', size: 0.03, colors: ['#3a4ab0', '#f4e4c0'] } }, noShadow: true },
      { shape: { kind: 'box', at: [-1.05, 0.135, -0.75], half: [0.21, 0.04, 0.16] }, paint: { kind: 'faces', top: '#6a1050', side: { kind: 'bands', axis: 'y', size: 0.03, colors: ['#6a1050', '#f4e4c0'] } }, noShadow: true },
      { shape: { kind: 'box', at: [-1.05, 0.225, -0.75], half: [0.19, 0.04, 0.16] }, paint: { kind: 'faces', top: '#7a4a28', side: { kind: 'bands', axis: 'y', size: 0.03, colors: ['#7a4a28', '#f4e4c0'] } }, noShadow: true },
      { shape: { kind: 'cylinder', at: [-1.05, 0.27, -0.72], height: 0.18, r: 0.05 }, paint: { kind: 'bands', axis: 'y', size: 0.08, colors: ['#f4e4c0', '#e0b878'] }, noShadow: true },
    ],
    // its flame is the shared fire recipe (fire.ts), a small bed at the wick
    fires: [{ at: [-1.05, 0.462, -0.72], r: 0.022, height: 0.15, sparks: 0, colors: ['#c8401c', '#ff8a2a', '#ffd24a', '#f4e4c0'], lit: 'dark', seed: 4 }],
  },
}

/** The pieces above as the library lists them. */
export const OWL_MADE: MadeProp[] = [
  { id: 'wizard-floor', tags: ['rocky', 'night'], kind: 'land', about: 'A round of mossy stone floor with potion bottles, toadstools and stones', prop: WIZARD_FLOOR },
  { id: 'cauldron', tags: ['magic', 'lamp'], kind: 'prop', group: 'buildings', about: 'A cauldron of glowing pink potion over a log fire, stirring itself with a ladle, its brew swirling, bubbling and popping, and throwing sparks', prop: CAULDRON },
  { id: 'wizard-owl', tags: ['animal', 'magic'], kind: 'prop', group: 'living', about: 'A great owl in a starry wizard hat on a stump, blinking and stretching its wings', prop: WIZARD_OWL },
  { id: 'lit-candle', tags: ['lamp', 'thing'], kind: 'prop', about: 'A candle whose flame flickers and lights what is round it when it is dark', prop: LIT_CANDLE },
  { id: 'short-candle', tags: ['thing'], kind: 'prop', about: 'A short candle with a flickering flame when it is dark', prop: SHORT_CANDLE },
  { id: 'tall-candle', tags: ['thing'], kind: 'prop', about: 'A tall candle with a flickering flame when it is dark', prop: TALL_CANDLE },
  { id: 'books-and-candle', tags: ['thing'], kind: 'prop', about: 'A stack of three old books with a candle burning on top when it is dark', prop: BOOKS_AND_CANDLE },
]

/** Owl and cauldron as a land and the props set down on it: what Diorama draws and what Scene Creator opens. */
export const OWL_PROJECT: SceneProject = {
  kind: 'blobscape-project',
  version: 1,
  name: 'Owl and cauldron',
  loop: 12,
  land: 'wizard-floor',
  props: [
    { prop: 'cauldron', at: [0.607, -0.06, 0.294], turn: 0, size: 1 },
    { prop: 'wizard-owl', at: [-0.62, -0.09, -0.15], turn: 0, size: 1 },
    { prop: 'lit-candle', at: [-0.9, 0, 0.95], turn: 0, size: 1 },
    { prop: 'short-candle', at: [1.25, 0, 0.95], turn: 0, size: 1 },
    { prop: 'tall-candle', at: [0.1, 0, -1.25], turn: 0, size: 1 },
    { prop: 'books-and-candle', at: [-1.05, -0.015, -0.75], turn: 0, size: 1 },
  ],
}
