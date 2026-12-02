import type { PropDoc, SceneProject } from '../../splat-engine/project.ts'
import type { MaterialDoc } from '../../splat-engine/materials.ts'
import type { MadeProp } from './garden.ts'

/**
 * The sunrise window (Diorama's window scene) as a land and props (docs/scenes-from-props.md): the library's last wall
 * is the land, and the rose window, the desk and candle, the shelves, the books, the tree and the ferns are library
 * props set down on it, each where it stood in the scene.
 * Data only, as a scene description is: see docs/scene-descriptions.md.
 */

/**
 * What the library is made of (named materials, docs/scene-descriptions.md rule 18), shared by the props that use them.
 * Each paint is as it was; `ramp` is the shade and full-light color the new pixel renderer leans it to, for a room at
 * dawn: violet shade and a warm low sun. The flagstones, the tree's blossoming crown, the books and the glass have none:
 * a ramp takes one hue, and the moss between the flags would go brown.
 */
const STONE_RAMP: [string, string] = ['#2a2448', '#f4caa0']
const GREEN_RAMP: [string, string] = ['#14363e', '#c4d478']
const WOOD_RAMP: [string, string] = ['#3e1a2c', '#f0a868']
const FLAGSTONE: MaterialDoc = { paint: { kind: 'faces', top: { kind: 'bricks', size: [0.34, 0.3], colors: ['#5a5668', '#888294', '#5a5668', '#383444', '#225044'], line: '#14302c' }, side: { kind: 'bands', axis: 'y', size: 0.07, colors: ['#383444', '#5a5668', '#1a1824'] } } }
const RUIN_WALL: MaterialDoc = { paint: { kind: 'faces', top: { kind: 'patches', size: 0.1, colors: ['#3a7c5c', '#888294'] }, side: { kind: 'bricks', size: [0.2, 0.1], colors: ['#888294', '#5a5668', '#888294', '#b8b0bc'], line: '#383444' } }, ramp: STONE_RAMP }
const OLD_WALL: MaterialDoc = { paint: { kind: 'faces', top: { kind: 'patches', size: 0.12, colors: ['#3a7c5c', '#888294', '#225044'] }, side: { kind: 'bricks', size: [0.24, 0.12], colors: ['#5a5668', '#888294', '#5a5668', '#383444'], line: '#1a1824' }, under: '#1a1824' }, ramp: STONE_RAMP }
const FALLEN_STONE: MaterialDoc = { paint: { kind: 'faces', top: { kind: 'patches', size: 0.08, colors: ['#888294', '#b8b0bc', '#3a7c5c'] }, side: '#5a5668', under: '#1a1824' }, ramp: STONE_RAMP }
const IVY: MaterialDoc = { paint: { kind: 'speckle', size: 0.06, colors: ['#225044', '#3a7c5c', '#225044', '#72b47c'] }, ramp: GREEN_RAMP }
const ROOT: MaterialDoc = { paint: { kind: 'faces', top: { kind: 'patches', size: 0.1, colors: ['#3a7c5c', '#684028'] }, side: { kind: 'patches', size: 0.12, colors: ['#684028', '#684028', '#38221a', '#9c6c3c'] }, under: '#38221a' }, ramp: WOOD_RAMP }
const FERN: MaterialDoc = { paint: '#3a7c5c', ramp: GREEN_RAMP }
const PALE_FERN: MaterialDoc = { paint: '#72b47c', ramp: GREEN_RAMP }
const SHELF_WOOD: MaterialDoc = { paint: { kind: 'faces', top: '#9c6c3c', side: { kind: 'bands', axis: 'y', size: 0.06, colors: ['#684028', '#38221a'] }, under: '#38221a' }, ramp: WOOD_RAMP }

/** The last wall of a ruined library, with ivy, broken stones, loose pages, birds and dust in the window light. */
export const RUINED_LIBRARY: PropDoc = {
  name: 'Ruined library',
  foot: [0, 0, 0],
  doc: {
    name: 'Ruined library',
    loop: 14,
    // cut a little coarser than the shared grid: with the cabin's bookshelves the scene passed the blobs a scene may have at Finest
    grid: 1.05,
    light: { from: [0.35, 1, 0.75], ambient: 0.48, shadow: 0.5, bounce: 0.5 },
    palette: [
      '#1a1824', '#383444', '#5a5668', '#888294', '#b8b0bc', '#38221a', '#684028', '#9c6c3c',
      '#14302c', '#225044', '#3a7c5c', '#72b47c', '#3c1c78', '#6a34b4', '#c8327c', '#f0603c',
      '#f89428', '#ffc83c', '#ffe9a0', '#28788c', '#a83838', '#e8d8b0', '#34509c', '#241c48',
      '#7a3470', '#ff9cb0',
    ],
    sky: ['#241c48', '#f0603c'],
    skyReach: 1,
    look: { dither: 0.5, glow: 1.12, outline: true, edges: true },
    camera: { target: [0, 1.408, 0], distance: 5.544, azimuth: 14, elevation: 9, swing: 14 },
    air: { haze: { color: '#241c48', from: 0.5, to: 6 }, shafts: [{ from: [0, 1.54, -0.1], to: [-0.3, 0, 1.1], r: 0.22, color: '#ffc83c', strength: 0.6 }, { from: [0.1, 1.6, -0.1], to: [0.35, 0, 1], r: 0.18, color: '#ff9cb0', strength: 0.5 }, { from: [-0.05, 1.45, -0.1], to: [0.05, 0, 1.3], r: 0.16, color: '#f89428', strength: 0.5 }], specks: [{ kind: 'dust', count: 50, from: [-0.6, 0.2, -0.1], to: [0.7, 1.7, 1.3], colors: ['#ffe9a0', '#ffc83c'], glow: true }] },
    cover: { kind: 'moss', color: '#3a7c5c', amount: 0.55 },
    bones: [
      { name: 'page0', at: [-0.572, 0.693, 1.036] },
      { name: 'page1', at: [-1.048, 0.496, 0.749] },
      { name: 'page2', at: [-0.915, 0.564, 0.665] },
      { name: 'page3', at: [-0.868, 0.413, 0.652] },
      { name: 'page4', at: [-0.875, 0.478, 1.038] },
      { name: 'page5', at: [-0.618, 0.594, 0.727] },
      { name: 'page6', at: [-1.075, 0.312, 0.952] },
      { name: 'bird0', at: [0.176, 2.904, -0.176] },
      { name: 'bird1', at: [0.176, 3.08, -0.176] },
      { name: 'bird2', at: [0.176, 3.256, -0.176] },
      { name: 'mote0', at: [-0.082, 2.009, -0.07] },
      { name: 'mote1', at: [0.228, 1.77, -0.07] },
      { name: 'mote2', at: [-0.042, 1.797, -0.07] },
      { name: 'mote3', at: [0.207, 1.465, -0.07] },
      { name: 'mote4', at: [-0.219, 1.078, -0.07] },
      { name: 'mote5', at: [0.158, 1.702, -0.07] },
      { name: 'mote6', at: [0.286, 1.595, -0.07] },
      { name: 'mote7', at: [-0.447, 1.199, -0.07] },
      { name: 'mote8', at: [0.359, 1.945, -0.07] },
      { name: 'mote9', at: [-0.189, 1.382, -0.07] },
      { name: 'mote10', at: [-0.018, 1.272, -0.07] },
      { name: 'mote11', at: [0.23, 1.145, -0.07] },
      { name: 'mote12', at: [-0.59, 1.683, -0.07] },
      { name: 'mote13', at: [0.344, 1.604, -0.07] },
      { name: 'mote14', at: [0.133, 1.749, -0.07] },
      { name: 'mote15', at: [0.1, 1.627, -0.07] },
      { name: 'mote16', at: [-0.018, 1.904, -0.07] },
      { name: 'mote17', at: [-0.268, 1.453, -0.07] },
      { name: 'mote18', at: [-0.517, 1.282, -0.07] },
      { name: 'mote19', at: [0.566, 1.462, -0.07] },
      { name: 'mote20', at: [-0.216, 1.98, -0.07] },
      { name: 'mote21', at: [-0.099, 1.033, -0.07] },
      { name: 'mote22', at: [-0.174, 1.834, -0.07] },
      { name: 'mote23', at: [0.437, 1.672, -0.07] },
      { name: 'mote24', at: [0.245, 1.547, -0.07] },
      { name: 'mote25', at: [0.536, 1.341, -0.07] },
      { name: 'mote26', at: [0.153, 2.123, -0.07] },
      { name: 'mote27', at: [0.465, 1.228, -0.07] },
      { name: 'mote28', at: [0.29, 1.815, -0.07] },
      { name: 'mote29', at: [0.343, 1.128, -0.07] },
      { name: 'mote30', at: [0.422, 1.833, -0.07] },
      { name: 'mote31', at: [0.476, 1.486, -0.07] },
      { name: 'mote32', at: [-0.118, 1.151, -0.07] },
      { name: 'mote33', at: [0.362, 1.323, -0.07] },
      { name: 'mote34', at: [-0.329, 1.633, -0.07] },
      { name: 'mote35', at: [-0.54, 1.366, -0.07] },
      { name: 'mote36', at: [-0.149, 1.217, -0.07] },
      { name: 'mote37', at: [0.242, 1.254, -0.07] },
      { name: 'mote38', at: [0.285, 1.197, -0.07] },
      { name: 'mote39', at: [0.253, 1.564, -0.07] },
    ],
    materials: { flagstone: FLAGSTONE, ruinWall: RUIN_WALL, oldWall: OLD_WALL, fallenStone: FALLEN_STONE, ivy: IVY },
    parts: [
      { shape: { kind: 'rough', shape: { kind: 'cylinder', at: [0, -0.246, 0.176], height: 0.246, r: 1.628 }, by: 0.026, scale: 0.352 }, material: 'flagstone' },
      { shape: { kind: 'cut', shape: { kind: 'rough', shape: { kind: 'join', shapes: [{ kind: 'box', at: [0, 0.88, -0.176], half: [1.364, 0.88, 0.114] }, { kind: 'box', at: [0.106, 2.086, -0.176], half: [0.986, 0.334, 0.114] }, { kind: 'box', at: [0.088, 2.578, -0.176], half: [0.598, 0.176, 0.114] }, { kind: 'box', at: [0.66, 2.508, -0.176], half: [0.264, 0.106, 0.114] }, { kind: 'box', at: [-1.1, 1.866, -0.176], half: [0.176, 0.123, 0.114] }, { kind: 'box', at: [1.214, 1.936, -0.176], half: [0.15, 0.194, 0.114] }, { kind: 'box', at: [-0.264, 2.816, -0.176], half: [0.176, 0.079, 0.114] }] }, by: 0.026, scale: 0.264 }, hole: { kind: 'cone', from: [0, 1.54, -0.44], to: [0, 1.54, 0.088], r: 0.704 } }, material: 'oldWall', ink: { kind: 'cracks', amount: 0.55 } },
      { shape: { kind: 'rough', shape: { kind: 'box', at: [-1.408, 0.418, -0.088], half: [0.132, 0.418, 0.211] }, by: 0.018, scale: 0.22 }, material: 'ruinWall', ink: { kind: 'cracks', amount: 0.55 } },
      { shape: { kind: 'rough', shape: { kind: 'box', at: [1.426, 0.836, -0.088], half: [0.132, 0.836, 0.211] }, by: 0.018, scale: 0.22 }, material: 'ruinWall', ink: { kind: 'cracks', amount: 0.55 } },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [0.73, 1.54, -0.07], to: [0.7, 1.746, -0.07], r: 0.057 }, { kind: 'cone', from: [0.7, 1.746, -0.07], to: [0.614, 1.935, -0.07], r: 0.057 }, { kind: 'cone', from: [0.614, 1.935, -0.07], to: [0.479, 2.092, -0.07], r: 0.057 }, { kind: 'cone', from: [0.479, 2.092, -0.07], to: [0.304, 2.204, -0.07], r: 0.057 }, { kind: 'cone', from: [0.304, 2.204, -0.07], to: [0.104, 2.263, -0.07], r: 0.057 }, { kind: 'cone', from: [0.104, 2.263, -0.07], to: [-0.104, 2.263, -0.07], r: 0.057 }, { kind: 'cone', from: [-0.104, 2.263, -0.07], to: [-0.304, 2.204, -0.07], r: 0.057 }, { kind: 'cone', from: [-0.304, 2.204, -0.07], to: [-0.479, 2.092, -0.07], r: 0.057 }, { kind: 'cone', from: [-0.479, 2.092, -0.07], to: [-0.614, 1.935, -0.07], r: 0.057 }, { kind: 'cone', from: [-0.614, 1.935, -0.07], to: [-0.7, 1.746, -0.07], r: 0.057 }, { kind: 'cone', from: [-0.7, 1.746, -0.07], to: [-0.73, 1.54, -0.07], r: 0.057 }, { kind: 'cone', from: [-0.73, 1.54, -0.07], to: [-0.7, 1.334, -0.07], r: 0.057 }, { kind: 'cone', from: [-0.7, 1.334, -0.07], to: [-0.614, 1.145, -0.07], r: 0.057 }, { kind: 'cone', from: [-0.614, 1.145, -0.07], to: [-0.479, 0.988, -0.07], r: 0.057 }, { kind: 'cone', from: [-0.479, 0.988, -0.07], to: [-0.304, 0.876, -0.07], r: 0.057 }, { kind: 'cone', from: [-0.304, 0.876, -0.07], to: [-0.104, 0.817, -0.07], r: 0.057 }, { kind: 'cone', from: [-0.104, 0.817, -0.07], to: [0.104, 0.817, -0.07], r: 0.057 }, { kind: 'cone', from: [0.104, 0.817, -0.07], to: [0.304, 0.876, -0.07], r: 0.057 }, { kind: 'cone', from: [0.304, 0.876, -0.07], to: [0.479, 0.988, -0.07], r: 0.057 }, { kind: 'cone', from: [0.479, 0.988, -0.07], to: [0.614, 1.145, -0.07], r: 0.057 }, { kind: 'cone', from: [0.614, 1.145, -0.07], to: [0.7, 1.334, -0.07], r: 0.057 }, { kind: 'cone', from: [0.7, 1.334, -0.07], to: [0.73, 1.54, -0.07], r: 0.057 }] }, paint: { kind: 'bands', axis: 'x', size: 0.1, colors: ['#b8b0bc', '#888294'] }, noShadow: true },
      { shape: { kind: 'ball', at: [0, 1.54, -0.176], r: [0.722, 0.722, 0.031] }, paint: { kind: 'patches', size: 0.2, colors: ['#3c1c78', '#3c1c78', '#6a34b4'] }, noShadow: true },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [-0.792, 1.804, -0.053], r: [0.264, 0.141, 0.053] }, by: 0.026, scale: 0.123 }, material: 'ivy', noShadow: true },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [-1.188, 1.32, -0.053], r: [0.141, 0.352, 0.053] }, by: 0.026, scale: 0.123 }, material: 'ivy', noShadow: true },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [0.836, 0.968, -0.053], r: [0.106, 0.264, 0.044] }, by: 0.026, scale: 0.123 }, material: 'ivy', noShadow: true },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [1.144, 1.76, -0.053], r: [0.176, 0.264, 0.053] }, by: 0.026, scale: 0.123 }, material: 'ivy', noShadow: true },
      // a short ladder leaned on the wall right under the window (Matt, 2026-12-02: the taller one ran through the low bookshelf and into the window)
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [-0.17, 0.0, 0.36], to: [-0.13, 0.84, -0.035], r: 0.019 }, { kind: 'cone', from: [0.11, 0.0, 0.36], to: [0.15, 0.84, -0.035], r: 0.019 }, { kind: 'cone', from: [-0.164, 0.126, 0.301], to: [0.116, 0.126, 0.301], r: 0.014 }, { kind: 'cone', from: [-0.155, 0.319, 0.21], to: [0.125, 0.319, 0.21], r: 0.014 }, { kind: 'cone', from: [-0.146, 0.512, 0.119], to: [0.134, 0.512, 0.119], r: 0.014 }, { kind: 'cone', from: [-0.136, 0.706, 0.028], to: [0.144, 0.706, 0.028], r: 0.014 }] }, paint: '#9c6c3c', noShadow: true },
      { shape: { kind: 'cylinder', at: [-0.44, 0, 1.232], height: 0.229, r: 0.123 }, paint: { kind: 'faces', top: '#a83838', side: { kind: 'bands', axis: 'y', size: 0.05, colors: ['#684028', '#38221a'] } } },
      { shape: { kind: 'rough', shape: { kind: 'box', at: [-0.66, 0.079, 0.352], half: [0.15, 0.079, 0.106], round: 0.018 }, by: 0.013, scale: 0.132 }, material: 'fallenStone' },
      { shape: { kind: 'rough', shape: { kind: 'box', at: [0.836, 0.062, 0.396], half: [0.106, 0.062, 0.088], round: 0.018 }, by: 0.013, scale: 0.132 }, material: 'fallenStone' },
      { shape: { kind: 'rough', shape: { kind: 'box', at: [-1.32, 0.07, 0.88], half: [0.123, 0.07, 0.097], round: 0.018 }, by: 0.013, scale: 0.132 }, material: 'fallenStone' },
      { shape: { kind: 'rough', shape: { kind: 'box', at: [1.32, 0.088, 0.836], half: [0.114, 0.088, 0.123], round: 0.018 }, by: 0.013, scale: 0.132 }, material: 'fallenStone' },
      { shape: { kind: 'box', at: [-0.572, 0.693, 1.036], half: [0.062, 0.005, 0.044] }, paint: '#e8d8b0', bone: 'page0', noShadow: true },
      { shape: { kind: 'box', at: [-1.048, 0.496, 0.749], half: [0.062, 0.005, 0.044] }, paint: '#ffe9a0', bone: 'page1', noShadow: true },
      { shape: { kind: 'box', at: [-0.915, 0.564, 0.665], half: [0.062, 0.005, 0.044] }, paint: '#e8d8b0', bone: 'page2', noShadow: true },
      { shape: { kind: 'box', at: [-0.868, 0.413, 0.652], half: [0.062, 0.005, 0.044] }, paint: '#ffe9a0', bone: 'page3', noShadow: true },
      { shape: { kind: 'box', at: [-0.875, 0.478, 1.038], half: [0.062, 0.005, 0.044] }, paint: '#e8d8b0', bone: 'page4', noShadow: true },
      { shape: { kind: 'box', at: [-0.618, 0.594, 0.727], half: [0.062, 0.005, 0.044] }, paint: '#ffe9a0', bone: 'page5', noShadow: true },
      { shape: { kind: 'box', at: [-1.075, 0.312, 0.952], half: [0.062, 0.005, 0.044] }, paint: '#e8d8b0', bone: 'page6', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'ball', at: [1.144, 2.904, -0.176], r: [0.044, 0.026, 0.044] }, { kind: 'ball', at: [1.144, 2.904, -0.176], r: [0.026, 0.011, 0.123] }] }, paint: '#1a1824', bone: 'bird0', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'ball', at: [-0.523, 3.08, 0.784], r: [0.044, 0.026, 0.044] }, { kind: 'ball', at: [-0.523, 3.08, 0.784], r: [0.026, 0.011, 0.123] }] }, paint: '#1a1824', bone: 'bird1', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'ball', at: [-0.257, 3.256, -1.516], r: [0.044, 0.026, 0.044] }, { kind: 'ball', at: [-0.257, 3.256, -1.516], r: [0.026, 0.011, 0.123] }] }, paint: '#1a1824', bone: 'bird2', noShadow: true },
      { shape: { kind: 'sphere', at: [-0.082, 2.009, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote0', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.228, 1.77, -0.07], r: 0.011 }, paint: '#c8327c', bone: 'mote1', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.042, 1.797, -0.07], r: 0.011 }, paint: '#f89428', bone: 'mote2', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.207, 1.465, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote3', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.219, 1.078, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote4', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.158, 1.702, -0.07], r: 0.011 }, paint: '#c8327c', bone: 'mote5', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.286, 1.595, -0.07], r: 0.011 }, paint: '#f89428', bone: 'mote6', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.447, 1.199, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote7', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.359, 1.945, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote8', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.189, 1.382, -0.07], r: 0.011 }, paint: '#c8327c', bone: 'mote9', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.018, 1.272, -0.07], r: 0.011 }, paint: '#f89428', bone: 'mote10', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.23, 1.145, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote11', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.59, 1.683, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote12', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.344, 1.604, -0.07], r: 0.011 }, paint: '#c8327c', bone: 'mote13', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.133, 1.749, -0.07], r: 0.011 }, paint: '#f89428', bone: 'mote14', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.1, 1.627, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote15', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.018, 1.904, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote16', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.268, 1.453, -0.07], r: 0.011 }, paint: '#c8327c', bone: 'mote17', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.517, 1.282, -0.07], r: 0.011 }, paint: '#f89428', bone: 'mote18', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.566, 1.462, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote19', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.216, 1.98, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote20', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.099, 1.033, -0.07], r: 0.011 }, paint: '#c8327c', bone: 'mote21', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.174, 1.834, -0.07], r: 0.011 }, paint: '#f89428', bone: 'mote22', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.437, 1.672, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote23', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.245, 1.547, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote24', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.536, 1.341, -0.07], r: 0.011 }, paint: '#c8327c', bone: 'mote25', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.153, 2.123, -0.07], r: 0.011 }, paint: '#f89428', bone: 'mote26', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.465, 1.228, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote27', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.29, 1.815, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote28', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.343, 1.128, -0.07], r: 0.011 }, paint: '#c8327c', bone: 'mote29', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.422, 1.833, -0.07], r: 0.011 }, paint: '#f89428', bone: 'mote30', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.476, 1.486, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote31', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.118, 1.151, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote32', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.362, 1.323, -0.07], r: 0.011 }, paint: '#c8327c', bone: 'mote33', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.329, 1.633, -0.07], r: 0.011 }, paint: '#f89428', bone: 'mote34', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.54, 1.366, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote35', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [-0.149, 1.217, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote36', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.242, 1.254, -0.07], r: 0.011 }, paint: '#c8327c', bone: 'mote37', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.285, 1.197, -0.07], r: 0.011 }, paint: '#f89428', bone: 'mote38', glow: true, noShadow: true },
      { shape: { kind: 'sphere', at: [0.253, 1.564, -0.07], r: 0.011 }, paint: '#ffc83c', bone: 'mote39', glow: true, noShadow: true },
    ],
    moves: [
      { kind: 'drift', bone: 'page0', by: [1.819, 0.88, 0.115], times: 1, phase: 0.627 },
      { kind: 'spin', bone: 'page0', axis: 'z', times: 2, phase: 0.804 },
      { kind: 'drift', bone: 'page1', by: [1.987, 0.656, 0.246], times: 1, phase: 0.278 },
      { kind: 'spin', bone: 'page1', axis: 'z', times: 3, phase: 0.018 },
      { kind: 'drift', bone: 'page2', by: [2.145, 0.723, -0.104], times: 1, phase: 0.597 },
      { kind: 'spin', bone: 'page2', axis: 'z', times: 4, phase: 0.903 },
      { kind: 'drift', bone: 'page3', by: [1.817, 0.693, -0.143], times: 1, phase: 0.125 },
      { kind: 'spin', bone: 'page3', axis: 'z', times: 2, phase: 0.03 },
      { kind: 'drift', bone: 'page4', by: [1.835, 0.918, -0.152], times: 1, phase: 0.883 },
      { kind: 'spin', bone: 'page4', axis: 'z', times: 3, phase: 0.524 },
      { kind: 'drift', bone: 'page5', by: [1.766, 0.813, 0.013], times: 1, phase: 0.276 },
      { kind: 'spin', bone: 'page5', axis: 'z', times: 4, phase: 0.224 },
      { kind: 'drift', bone: 'page6', by: [2.149, 0.92, 0.092], times: 1, phase: 0.018 },
      { kind: 'spin', bone: 'page6', axis: 'z', times: 2, phase: 0.255 },
      { kind: 'spin', bone: 'bird0', axis: 'y', times: 1, phase: 0 },
      { kind: 'bob', bone: 'bird0', by: [0, 0.106, 0], times: 3, phase: 0 },
      { kind: 'spin', bone: 'bird1', axis: 'y', times: -1, phase: 0.3 },
      { kind: 'bob', bone: 'bird1', by: [0, 0.106, 0], times: 4, phase: 0.2 },
      { kind: 'spin', bone: 'bird2', axis: 'y', times: 2, phase: 0.6 },
      { kind: 'bob', bone: 'bird2', by: [0, 0.106, 0], times: 5, phase: 0.4 },
      { kind: 'drift', bone: 'mote0', by: [0.035, -1.784, 1.162], times: 1, grow: [1.1, 0.5], phase: 0.309 },
      { kind: 'drift', bone: 'mote1', by: [0.286, -1.564, 1.17], times: 2, grow: [1.1, 0.5], phase: 0.518 },
      { kind: 'drift', bone: 'mote2', by: [0.085, -1.588, 1.463], times: 1, grow: [1.1, 0.5], phase: 0.143 },
      { kind: 'drift', bone: 'mote3', by: [0.194, -1.283, 1.436], times: 2, grow: [1.1, 0.5], phase: 0.728 },
      { kind: 'drift', bone: 'mote4', by: [-0.111, -0.927, 1.34], times: 1, grow: [1.1, 0.5], phase: 0.448 },
      { kind: 'drift', bone: 'mote5', by: [0.086, -1.501, 1.214], times: 2, grow: [1.1, 0.5], phase: 0.621 },
      { kind: 'drift', bone: 'mote6', by: [0.107, -1.402, 1.38], times: 1, grow: [1.1, 0.5], phase: 0.508 },
      { kind: 'drift', bone: 'mote7', by: [-0.364, -1.038, 1.357], times: 2, grow: [1.1, 0.5], phase: 0.152 },
      { kind: 'drift', bone: 'mote8', by: [0.267, -1.725, 1.435], times: 1, grow: [1.1, 0.5], phase: 0.442 },
      { kind: 'drift', bone: 'mote9', by: [-0.127, -1.207, 1.412], times: 2, grow: [1.1, 0.5], phase: 0.388 },
      { kind: 'drift', bone: 'mote10', by: [0.07, -1.105, 1.42], times: 1, grow: [1.1, 0.5], phase: 0.462 },
      { kind: 'drift', bone: 'mote11', by: [0.263, -0.988, 1.177], times: 2, grow: [1.1, 0.5], phase: 0.666 },
      { kind: 'drift', bone: 'mote12', by: [-0.338, -1.483, 1.421], times: 1, grow: [1.1, 0.5], phase: 0.459 },
      { kind: 'drift', bone: 'mote13', by: [0.07, -1.412, 1.431], times: 2, grow: [1.1, 0.5], phase: 0.84 },
      { kind: 'drift', bone: 'mote14', by: [0.165, -1.544, 1.479], times: 1, grow: [1.1, 0.5], phase: 0.95 },
      { kind: 'drift', bone: 'mote15', by: [0.082, -1.432, 1.522], times: 2, grow: [1.1, 0.5], phase: 0.929 },
      { kind: 'drift', bone: 'mote16', by: [0.062, -1.687, 1.409], times: 1, grow: [1.1, 0.5], phase: 0.404 },
      { kind: 'drift', bone: 'mote17', by: [-0.182, -1.272, 1.483], times: 2, grow: [1.1, 0.5], phase: 0.337 },
      { kind: 'drift', bone: 'mote18', by: [-0.084, -1.115, 1.373], times: 1, grow: [1.1, 0.5], phase: 0.546 },
      { kind: 'drift', bone: 'mote19', by: [0.339, -1.28, 1.29], times: 2, grow: [1.1, 0.5], phase: 0.272 },
      { kind: 'drift', bone: 'mote20', by: [-0.023, -1.756, 1.159], times: 1, grow: [1.1, 0.5], phase: 0.901 },
      { kind: 'drift', bone: 'mote21', by: [-0.205, -0.885, 1.468], times: 2, grow: [1.1, 0.5], phase: 0.943 },
      { kind: 'drift', bone: 'mote22', by: [-0.085, -1.623, 1.261], times: 1, grow: [1.1, 0.5], phase: 0.168 },
      { kind: 'drift', bone: 'mote23', by: [0.188, -1.473, 1.527], times: 2, grow: [1.1, 0.5], phase: 0.331 },
      { kind: 'drift', bone: 'mote24', by: [0.035, -1.359, 1.537], times: 1, grow: [1.1, 0.5], phase: 0.917 },
      { kind: 'drift', bone: 'mote25', by: [0.405, -1.169, 1.478], times: 2, grow: [1.1, 0.5], phase: 0.334 },
      { kind: 'drift', bone: 'mote26', by: [0.092, -1.888, 1.441], times: 1, grow: [1.1, 0.5], phase: 0.044 },
      { kind: 'drift', bone: 'mote27', by: [0.297, -1.065, 1.2], times: 2, grow: [1.1, 0.5], phase: 0.281 },
      { kind: 'drift', bone: 'mote28', by: [0.106, -1.604, 1.315], times: 1, grow: [1.1, 0.5], phase: 0.457 },
      { kind: 'drift', bone: 'mote29', by: [0.325, -0.973, 1.314], times: 2, grow: [1.1, 0.5], phase: 0.388 },
      { kind: 'drift', bone: 'mote30', by: [0.051, -1.622, 1.244], times: 1, grow: [1.1, 0.5], phase: 0.537 },
      { kind: 'drift', bone: 'mote31', by: [0.272, -1.302, 1.519], times: 2, grow: [1.1, 0.5], phase: 0.561 },
      { kind: 'drift', bone: 'mote32', by: [-0.233, -0.994, 1.28], times: 1, grow: [1.1, 0.5], phase: 0.86 },
      { kind: 'drift', bone: 'mote33', by: [0.064, -1.152, 1.353], times: 2, grow: [1.1, 0.5], phase: 0.806 },
      { kind: 'drift', bone: 'mote34', by: [-0.051, -1.438, 1.412], times: 1, grow: [1.1, 0.5], phase: 0.527 },
      { kind: 'drift', bone: 'mote35', by: [-0.141, -1.192, 1.486], times: 2, grow: [1.1, 0.5], phase: 0.492 },
      { kind: 'drift', bone: 'mote36', by: [-0.033, -1.055, 1.17], times: 1, grow: [1.1, 0.5], phase: 0.586 },
      { kind: 'drift', bone: 'mote37', by: [0.215, -1.089, 1.218], times: 2, grow: [1.1, 0.5], phase: 0.98 },
      { kind: 'drift', bone: 'mote38', by: [0.303, -1.037, 1.338], times: 1, grow: [1.1, 0.5], phase: 0.778 },
      { kind: 'drift', bone: 'mote39', by: [-0.033, -1.374, 1.11], times: 2, grow: [1.1, 0.5], phase: 0.927 },
    ],
  },
}

/** A round stained glass window whose rings of panes turn against each other, throwing colored light. */
export const ROSE_WINDOW: PropDoc = {
  name: 'Rose window',
  foot: [0, 0.885, -0.176],
  doc: {
    name: 'Rose window',
    loop: 14,
    light: { from: [0.35, 1, 0.75], ambient: 0.48, shadow: 0.5, bounce: 0.5 },
    palette: [
      '#1a1824', '#383444', '#5a5668', '#888294', '#b8b0bc', '#38221a', '#684028', '#9c6c3c',
      '#14302c', '#225044', '#3a7c5c', '#72b47c', '#3c1c78', '#6a34b4', '#c8327c', '#f0603c',
      '#f89428', '#ffc83c', '#ffe9a0', '#28788c', '#a83838', '#e8d8b0', '#34509c', '#241c48',
      '#7a3470', '#ff9cb0',
    ],
    sky: ['#241c48', '#f0603c'],
    skyReach: 1,
    look: { dither: 0.5, glow: 1.12, outline: true, edges: true },
    camera: { target: [0, 1.408, 0], distance: 5.544, azimuth: 14, elevation: 9, swing: 14 },
    bones: [
      { name: 'roseIn', at: [0, 1.54, -0.176] },
      { name: 'roseOut', at: [0, 1.54, -0.176] },
      { name: 'roseHeart', at: [0, 1.54, -0.176] },
    ],
    parts: [
      { shape: { kind: 'ball', at: [0, 1.54, -0.176], r: [0.141, 0.141, 0.062] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#ffc83c', bone: 'roseHeart', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [0.29, 1.54, -0.176], r: [0.132, 0.132, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#f89428', bone: 'roseIn', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [0.145, 1.792, -0.176], r: [0.132, 0.132, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#f0603c', bone: 'roseIn', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [-0.145, 1.792, -0.176], r: [0.132, 0.132, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#f89428', bone: 'roseIn', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [-0.29, 1.54, -0.176], r: [0.132, 0.132, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#f0603c', bone: 'roseIn', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [-0.145, 1.288, -0.176], r: [0.132, 0.132, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#f89428', bone: 'roseIn', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [0.145, 1.288, -0.176], r: [0.132, 0.132, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#f0603c', bone: 'roseIn', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [0.536, 1.683, -0.176], r: [0.119, 0.119, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#c8327c', bone: 'roseOut', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [0.392, 1.932, -0.176], r: [0.119, 0.119, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#f89428', bone: 'roseOut', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [0.143, 2.076, -0.176], r: [0.119, 0.119, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#f0603c', bone: 'roseOut', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [-0.143, 2.076, -0.176], r: [0.119, 0.119, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#c8327c', bone: 'roseOut', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [-0.392, 1.932, -0.176], r: [0.119, 0.119, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#ffc83c', bone: 'roseOut', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [-0.536, 1.683, -0.176], r: [0.119, 0.119, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#f0603c', bone: 'roseOut', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [-0.536, 1.397, -0.176], r: [0.119, 0.119, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#c8327c', bone: 'roseOut', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [-0.392, 1.148, -0.176], r: [0.119, 0.119, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#f89428', bone: 'roseOut', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [-0.143, 1.004, -0.176], r: [0.119, 0.119, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#f0603c', bone: 'roseOut', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [0.143, 1.004, -0.176], r: [0.119, 0.119, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#c8327c', bone: 'roseOut', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [0.392, 1.148, -0.176], r: [0.119, 0.119, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#ffc83c', bone: 'roseOut', glow: true, noShadow: true },
      { shape: { kind: 'ball', at: [0.536, 1.397, -0.176], r: [0.119, 0.119, 0.057] }, glass: { see: 0.5, mirror: 0.3 }, paint: '#f0603c', bone: 'roseOut', glow: true, noShadow: true },
    ],
    moves: [
      { kind: 'pulse', bone: 'roseHeart', size: [0.9, 1.12], times: 4 },
      { kind: 'spin', bone: 'roseIn', axis: 'z', times: 1 },
      { kind: 'spin', bone: 'roseOut', axis: 'z', times: -1 },
    ],
    lights: [
      { at: [-0.484, 0.616, 0.396], color: '#c8327c', strength: 1.8, range: 1.584, lit: 'always' },
      { at: [0.484, 0.616, 0.396], color: '#f89428', strength: 1.8, range: 1.584, lit: 'always' },
      { at: [0, 1.54, 0.44], color: '#ffc83c', strength: 1.4, range: 1.584, lit: 'always' },
    ],
  },
}

/** A writing desk with an open book and a lit candle, and a stool. */
export const DESK_AND_CANDLE: PropDoc = {
  name: 'Desk and candle',
  foot: [-0.484, -0.06, 0.836],
  doc: {
    name: 'Desk and candle',
    loop: 14,
    light: { from: [0.35, 1, 0.75], ambient: 0.48, shadow: 0.5, bounce: 0.5 },
    palette: [
      '#1a1824', '#383444', '#5a5668', '#888294', '#b8b0bc', '#38221a', '#684028', '#9c6c3c',
      '#14302c', '#225044', '#3a7c5c', '#72b47c', '#3c1c78', '#6a34b4', '#c8327c', '#f0603c',
      '#f89428', '#ffc83c', '#ffe9a0', '#28788c', '#a83838', '#e8d8b0', '#34509c', '#241c48',
      '#7a3470', '#ff9cb0',
    ],
    sky: ['#241c48', '#f0603c'],
    skyReach: 1,
    look: { dither: 0.5, glow: 1.12, outline: true, edges: true },
    camera: { target: [0, 1.408, 0], distance: 5.544, azimuth: 14, elevation: 9, swing: 14 },
    bones: [
      { name: 'flame', at: [-0.273, 0.51, 0.748] },
    ],
    parts: [
      { shape: { kind: 'box', at: [-0.484, 0.37, 0.836], half: [0.299, 0.026, 0.194] }, paint: { kind: 'faces', top: { kind: 'bands', axis: 'z', size: 0.07, colors: ['#9c6c3c', '#684028'] }, side: '#684028', under: '#38221a' }, ink: { kind: 'grain', amount: 0.7 } },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [-0.739, 0, 0.686], to: [-0.739, 0.352, 0.686], r: 0.025 }, { kind: 'cone', from: [-0.739, 0, 0.986], to: [-0.739, 0.352, 0.986], r: 0.025 }, { kind: 'cone', from: [-0.229, 0, 0.686], to: [-0.229, 0.352, 0.686], r: 0.025 }, { kind: 'cone', from: [-0.229, 0, 0.986], to: [-0.229, 0.352, 0.986], r: 0.025 }] }, paint: '#38221a', noShadow: true },
      { shape: { kind: 'box', at: [-0.502, 0.409, 0.836], half: [0.132, 0.013, 0.097] }, paint: { kind: 'split', axis: 'x', at: -0.502, below: '#e8d8b0', above: '#ffe9a0' }, noShadow: true },
      { shape: { kind: 'box', at: [-0.502, 0.414, 0.836], half: [0.011, 0.018, 0.097] }, paint: '#a83838', noShadow: true },
      { shape: { kind: 'cylinder', at: [-0.273, 0.396, 0.748], height: 0.114, r: 0.026 }, paint: '#e8d8b0', noShadow: true },
      { shape: { kind: 'cone', from: [-0.273, 0.51, 0.748], to: [-0.273, 0.616, 0.748], r: 0.028, rTo: 0.005 }, paint: '#ffc83c', bone: 'flame', glow: true, lit: 'dark', unlit: 'gone', noShadow: true },
    ],
    moves: [
      { kind: 'pulse', bone: 'flame', size: [0.8, 1.2], times: 11 },
      { kind: 'sway', bone: 'flame', axis: 'z', degrees: 8, times: 7 },
    ],
    lights: [
      { at: [-0.273, 0.66, 0.748], color: '#ffc83c', strength: 1.5, range: 0.88, lit: 'dark', flicker: { by: 0.2, times: 9 }, shadows: true },
    ],
  },
}

/** A tall bookshelf of four full shelves. */
export const TALL_BOOKSHELF: PropDoc = {
  name: 'Tall bookshelf',
  foot: [-0.924, 0, 0.084],
  doc: {
    name: 'Tall bookshelf',
    loop: 14,
    light: { from: [0.35, 1, 0.75], ambient: 0.48, shadow: 0.5, bounce: 0.5 },
    palette: [
      '#1a1824', '#383444', '#5a5668', '#888294', '#b8b0bc', '#38221a', '#684028', '#9c6c3c',
      '#14302c', '#225044', '#3a7c5c', '#72b47c', '#3c1c78', '#6a34b4', '#c8327c', '#f0603c',
      '#f89428', '#ffc83c', '#ffe9a0', '#28788c', '#a83838', '#e8d8b0', '#34509c', '#241c48',
      '#7a3470', '#ff9cb0',
    ],
    sky: ['#241c48', '#f0603c'],
    skyReach: 1,
    look: { dither: 0.5, glow: 1.12, outline: true, edges: true },
    camera: { target: [0, 1.408, 0], distance: 5.544, azimuth: 14, elevation: 9, swing: 14 },
    materials: { shelfWood: SHELF_WOOD },
    parts: [
      { shape: { kind: 'box', at: [-0.924, 0.722, 0.07], half: [0.317, 0.722, 0.114] }, material: 'shelfWood' },
      { shape: { kind: 'box', at: [-0.977, 0.264, 0.15], half: [0.167, 0.114, 0.062] }, paint: { kind: 'bands', axis: 'x', size: 0.045, colors: ['#a83838', '#28788c', '#e8d8b0', '#34509c', '#a83838', '#9c6c3c', '#28788c', '#34509c'] }, noShadow: true },
      { shape: { kind: 'box', at: [-0.924, 0.581, 0.15], half: [0.273, 0.114, 0.062] }, paint: { kind: 'bands', axis: 'x', size: 0.045, colors: ['#a83838', '#28788c', '#e8d8b0', '#34509c', '#a83838', '#9c6c3c', '#28788c', '#34509c'] }, noShadow: true },
      { shape: { kind: 'box', at: [-0.924, 0.898, 0.15], half: [0.273, 0.114, 0.062] }, paint: { kind: 'bands', axis: 'x', size: 0.045, colors: ['#a83838', '#28788c', '#e8d8b0', '#34509c', '#a83838', '#9c6c3c', '#28788c', '#34509c'] }, noShadow: true },
      { shape: { kind: 'box', at: [-0.977, 1.214, 0.15], half: [0.167, 0.114, 0.062] }, paint: { kind: 'bands', axis: 'x', size: 0.045, colors: ['#a83838', '#28788c', '#e8d8b0', '#34509c', '#a83838', '#9c6c3c', '#28788c', '#34509c'] }, noShadow: true },
    ],
  },
}

/** A low bookshelf of two full shelves. */
export const LOW_BOOKSHELF: PropDoc = {
  name: 'Low bookshelf',
  foot: [0.95, 0, 0.084],
  doc: {
    name: 'Low bookshelf',
    loop: 14,
    light: { from: [0.35, 1, 0.75], ambient: 0.48, shadow: 0.5, bounce: 0.5 },
    palette: [
      '#1a1824', '#383444', '#5a5668', '#888294', '#b8b0bc', '#38221a', '#684028', '#9c6c3c',
      '#14302c', '#225044', '#3a7c5c', '#72b47c', '#3c1c78', '#6a34b4', '#c8327c', '#f0603c',
      '#f89428', '#ffc83c', '#ffe9a0', '#28788c', '#a83838', '#e8d8b0', '#34509c', '#241c48',
      '#7a3470', '#ff9cb0',
    ],
    sky: ['#241c48', '#f0603c'],
    skyReach: 1,
    look: { dither: 0.5, glow: 1.12, outline: true, edges: true },
    camera: { target: [0, 1.408, 0], distance: 5.544, azimuth: 14, elevation: 9, swing: 14 },
    materials: { shelfWood: SHELF_WOOD },
    parts: [
      { shape: { kind: 'box', at: [0.95, 0.405, 0.07], half: [0.264, 0.405, 0.114] }, material: 'shelfWood' },
      { shape: { kind: 'box', at: [0.898, 0.264, 0.15], half: [0.114, 0.114, 0.062] }, paint: { kind: 'bands', axis: 'x', size: 0.045, colors: ['#a83838', '#28788c', '#e8d8b0', '#34509c', '#a83838', '#9c6c3c', '#28788c', '#34509c'] }, noShadow: true },
      { shape: { kind: 'box', at: [0.95, 0.581, 0.15], half: [0.22, 0.114, 0.062] }, paint: { kind: 'bands', axis: 'x', size: 0.045, colors: ['#a83838', '#28788c', '#e8d8b0', '#34509c', '#a83838', '#9c6c3c', '#28788c', '#34509c'] }, noShadow: true },
    ],
  },
}

/** Six piles of old books on the floor. */
export const BOOK_PILES: PropDoc = {
  name: 'Book piles',
  foot: [-0.087, -0.029, 0.5715],
  doc: {
    name: 'Book piles',
    loop: 14,
    light: { from: [0.35, 1, 0.75], ambient: 0.48, shadow: 0.5, bounce: 0.5 },
    palette: [
      '#1a1824', '#383444', '#5a5668', '#888294', '#b8b0bc', '#38221a', '#684028', '#9c6c3c',
      '#14302c', '#225044', '#3a7c5c', '#72b47c', '#3c1c78', '#6a34b4', '#c8327c', '#f0603c',
      '#f89428', '#ffc83c', '#ffe9a0', '#28788c', '#a83838', '#e8d8b0', '#34509c', '#241c48',
      '#7a3470', '#ff9cb0',
    ],
    sky: ['#241c48', '#f0603c'],
    skyReach: 1,
    look: { dither: 0.5, glow: 1.12, outline: true, edges: true },
    camera: { target: [0, 1.408, 0], distance: 5.544, azimuth: 14, elevation: 9, swing: 14 },
    parts: [
      { shape: { kind: 'box', at: [0.177, 0.031, 0.643], half: [0.114, 0.031, 0.075], round: 0.007 }, paint: { kind: 'faces', top: '#28788c', side: { kind: 'split', axis: 'z', at: 0.704, below: '#28788c', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [0.157, 0.092, 0.67], half: [0.097, 0.031, 0.088], round: 0.007 }, paint: { kind: 'faces', top: '#a83838', side: { kind: 'split', axis: 'z', at: 0.704, below: '#a83838', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [0.2, 0.154, 0.649], half: [0.114, 0.031, 0.075], round: 0.007 }, paint: { kind: 'faces', top: '#34509c', side: { kind: 'split', axis: 'z', at: 0.704, below: '#34509c', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [0.171, 0.216, 0.654], half: [0.097, 0.031, 0.088], round: 0.007 }, paint: { kind: 'faces', top: '#e8d8b0', side: { kind: 'split', axis: 'z', at: 0.704, below: '#e8d8b0', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [0.187, 0.277, 0.648], half: [0.114, 0.031, 0.075], round: 0.007 }, paint: { kind: 'faces', top: '#9c6c3c', side: { kind: 'split', axis: 'z', at: 0.704, below: '#9c6c3c', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [0.946, 0.031, 0.872], half: [0.114, 0.031, 0.075], round: 0.007 }, paint: { kind: 'faces', top: '#a83838', side: { kind: 'split', axis: 'z', at: 0.924, below: '#a83838', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [0.92, 0.092, 0.898], half: [0.097, 0.031, 0.088], round: 0.007 }, paint: { kind: 'faces', top: '#34509c', side: { kind: 'split', axis: 'z', at: 0.924, below: '#34509c', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [0.945, 0.154, 0.86], half: [0.114, 0.031, 0.075], round: 0.007 }, paint: { kind: 'faces', top: '#e8d8b0', side: { kind: 'split', axis: 'z', at: 0.924, below: '#e8d8b0', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [-1.095, 0.031, 0.674], half: [0.114, 0.031, 0.075], round: 0.007 }, paint: { kind: 'faces', top: '#34509c', side: { kind: 'split', axis: 'z', at: 0.704, below: '#34509c', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [-1.085, 0.092, 0.656], half: [0.097, 0.031, 0.088], round: 0.007 }, paint: { kind: 'faces', top: '#e8d8b0', side: { kind: 'split', axis: 'z', at: 0.704, below: '#e8d8b0', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [-1.12, 0.154, 0.64], half: [0.114, 0.031, 0.075], round: 0.007 }, paint: { kind: 'faces', top: '#9c6c3c', side: { kind: 'split', axis: 'z', at: 0.704, below: '#9c6c3c', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [-1.118, 0.216, 0.677], half: [0.097, 0.031, 0.088], round: 0.007 }, paint: { kind: 'faces', top: '#28788c', side: { kind: 'split', axis: 'z', at: 0.704, below: '#28788c', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [0.532, 0.031, 1.167], half: [0.114, 0.031, 0.075], round: 0.007 }, paint: { kind: 'faces', top: '#e8d8b0', side: { kind: 'split', axis: 'z', at: 1.232, below: '#e8d8b0', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [0.548, 0.092, 1.186], half: [0.097, 0.031, 0.088], round: 0.007 }, paint: { kind: 'faces', top: '#9c6c3c', side: { kind: 'split', axis: 'z', at: 1.232, below: '#9c6c3c', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [-0.15, 0.031, -0.033], half: [0.114, 0.031, 0.075], round: 0.007 }, paint: { kind: 'faces', top: '#9c6c3c', side: { kind: 'split', axis: 'z', at: 0.026, below: '#9c6c3c', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [-0.173, 0.092, -0.043], half: [0.097, 0.031, 0.088], round: 0.007 }, paint: { kind: 'faces', top: '#28788c', side: { kind: 'split', axis: 'z', at: 0.026, below: '#28788c', above: '#e8d8b0' } }, noShadow: true },
      { shape: { kind: 'box', at: [-0.196, 0.154, -0.007], half: [0.114, 0.031, 0.075], round: 0.007 }, paint: { kind: 'faces', top: '#a83838', side: { kind: 'split', axis: 'z', at: 0.026, below: '#a83838', above: '#e8d8b0' } }, noShadow: true },
    ],
  },
}

/** A tree grown over a wall, its roots down the stones and its crown swaying. */
export const WALL_TREE: PropDoc = {
  name: 'Wall tree',
  foot: [0.814, -0.194, -0.0844],
  doc: {
    name: 'Wall tree',
    loop: 14,
    light: { from: [0.35, 1, 0.75], ambient: 0.48, shadow: 0.5, bounce: 0.5 },
    palette: [
      '#1a1824', '#383444', '#5a5668', '#888294', '#b8b0bc', '#38221a', '#684028', '#9c6c3c',
      '#14302c', '#225044', '#3a7c5c', '#72b47c', '#3c1c78', '#6a34b4', '#c8327c', '#f0603c',
      '#f89428', '#ffc83c', '#ffe9a0', '#28788c', '#a83838', '#e8d8b0', '#34509c', '#241c48',
      '#7a3470', '#ff9cb0',
    ],
    sky: ['#241c48', '#f0603c'],
    skyReach: 1,
    look: { dither: 0.5, glow: 1.12, outline: true, edges: true },
    camera: { target: [0, 1.408, 0], distance: 5.544, azimuth: 14, elevation: 9, swing: 14 },
    bones: [
      { name: 'crown0', at: [0.88, 2.64, -0.132] },
      { name: 'crown1', at: [1.496, 2.42, 0] },
      { name: 'crown2', at: [0.176, 2.746, 0.132] },
      { name: 'crown3', at: [1.276, 2.816, -0.44] },
    ],
    materials: { root: ROOT },
    parts: [
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [1.276, 0, -0.616], to: [1.214, 0.968, -0.546], r: 0.194, rTo: 0.156 }, { kind: 'cone', from: [1.214, 0.968, -0.546], to: [1.056, 1.936, -0.44], r: 0.156, rTo: 0.117 }, { kind: 'cone', from: [1.056, 1.936, -0.44], to: [0.81, 2.596, -0.264], r: 0.117, rTo: 0.079 }] }, material: 'root', ink: { kind: 'grain', amount: 0.7 } },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [1.056, 1.936, -0.44], to: [1.452, 2.376, -0.176], r: 0.079, rTo: 0.053 }, { kind: 'cone', from: [1.452, 2.376, -0.176], to: [1.54, 2.728, 0.088], r: 0.053, rTo: 0.026 }] }, material: 'root', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [0.81, 2.596, -0.264], to: [0.396, 2.86, 0], r: 0.07, rTo: 0.048 }, { kind: 'cone', from: [0.396, 2.86, 0], to: [0, 2.904, 0.176], r: 0.048, rTo: 0.026 }] }, material: 'root', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [1.276, 0.044, -0.616], to: [1.32, 0.053, 0.176], r: 0.079, rTo: 0.053 }, { kind: 'cone', from: [1.32, 0.053, 0.176], to: [1.1, 0.026, 0.616], r: 0.053, rTo: 0.026 }] }, material: 'root', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [1.232, 0.264, -0.546], to: [0.968, 0.66, 0.088], r: 0.062, rTo: 0.044 }, { kind: 'cone', from: [0.968, 0.66, 0.088], to: [0.88, 0.792, 0.194], r: 0.044, rTo: 0.026 }] }, material: 'root', noShadow: true },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [0.88, 2.904, -0.132], r: [0.528, 0.352, 0.44] }, by: 0.044, scale: 0.194 }, paint: { kind: 'faces', top: { kind: 'speckle', size: 0.07, colors: ['#3a7c5c', '#72b47c', '#3a7c5c', '#c8327c'] }, side: { kind: 'speckle', size: 0.07, colors: ['#225044', '#3a7c5c', '#225044', '#14302c'] }, under: '#14302c' }, bone: 'crown0' },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [1.496, 2.684, 0], r: [0.352, 0.282, 0.352] }, by: 0.044, scale: 0.194 }, paint: { kind: 'faces', top: { kind: 'speckle', size: 0.07, colors: ['#3a7c5c', '#72b47c', '#3a7c5c', '#c8327c'] }, side: { kind: 'speckle', size: 0.07, colors: ['#225044', '#3a7c5c', '#225044', '#14302c'] }, under: '#14302c' }, bone: 'crown1' },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [0.176, 3.01, 0.132], r: [0.396, 0.246, 0.334] }, by: 0.044, scale: 0.194 }, paint: { kind: 'faces', top: { kind: 'speckle', size: 0.07, colors: ['#3a7c5c', '#72b47c', '#3a7c5c', '#c8327c'] }, side: { kind: 'speckle', size: 0.07, colors: ['#225044', '#3a7c5c', '#225044', '#14302c'] }, under: '#14302c' }, bone: 'crown2' },
      { shape: { kind: 'rough', shape: { kind: 'ball', at: [1.276, 3.08, -0.44], r: [0.37, 0.264, 0.352] }, by: 0.044, scale: 0.194 }, paint: { kind: 'faces', top: { kind: 'speckle', size: 0.07, colors: ['#3a7c5c', '#72b47c', '#3a7c5c', '#c8327c'] }, side: { kind: 'speckle', size: 0.07, colors: ['#225044', '#3a7c5c', '#225044', '#14302c'] }, under: '#14302c' }, bone: 'crown3' },
    ],
    moves: [
      { kind: 'sway', bone: 'crown0', axis: 'z', degrees: 3, times: 2, phase: 0, wind: 4 },
      { kind: 'sway', bone: 'crown1', axis: 'z', degrees: 3, times: 3, phase: 0.23, wind: 4 },
      { kind: 'sway', bone: 'crown2', axis: 'z', degrees: 3, times: 2, phase: 0.46, wind: 4 },
      { kind: 'sway', bone: 'crown3', axis: 'z', degrees: 3, times: 3, phase: 0.69, wind: 4 },
    ],
  },
}

/** Six ferns in two greens, swaying. */
export const LIBRARY_FERNS: PropDoc = {
  name: 'Library ferns',
  foot: [-0.0425, -0.06, 0.8],
  doc: {
    name: 'Library ferns',
    loop: 14,
    light: { from: [0.35, 1, 0.75], ambient: 0.48, shadow: 0.5, bounce: 0.5 },
    palette: [
      '#1a1824', '#383444', '#5a5668', '#888294', '#b8b0bc', '#38221a', '#684028', '#9c6c3c',
      '#14302c', '#225044', '#3a7c5c', '#72b47c', '#3c1c78', '#6a34b4', '#c8327c', '#f0603c',
      '#f89428', '#ffc83c', '#ffe9a0', '#28788c', '#a83838', '#e8d8b0', '#34509c', '#241c48',
      '#7a3470', '#ff9cb0',
    ],
    sky: ['#241c48', '#f0603c'],
    skyReach: 1,
    look: { dither: 0.5, glow: 1.12, outline: true, edges: true },
    camera: { target: [0, 1.408, 0], distance: 5.544, azimuth: 14, elevation: 9, swing: 14 },
    bones: [
      { name: 'fern0', at: [-0.818, 0, 1.254] },
      { name: 'fern1', at: [0.392, 0, 1.281] },
      { name: 'fern2', at: [-0.328, 0, 1.355] },
      { name: 'fern3', at: [0.886, 0, 1.29] },
      { name: 'fern4', at: [-1.245, 0, 0.528] },
      { name: 'fern5', at: [1.146, 0, 0.254] },
    ],
    materials: { fern: FERN, paleFern: PALE_FERN },
    parts: [
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [-0.818, 0, 1.254], to: [-0.642, 0.293, 1.254], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [-0.818, 0, 1.254], to: [-0.765, 0.238, 1.421], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [-0.818, 0, 1.254], to: [-0.961, 0.288, 1.358], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [-0.818, 0, 1.254], to: [-0.961, 0.214, 1.151], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [-0.818, 0, 1.254], to: [-0.765, 0.334, 1.087], r: 0.025, rTo: 0.007 }] }, material: 'fern', bone: 'fern0', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [0.392, 0, 1.281], to: [0.487, 0.238, 1.43], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [0.392, 0, 1.281], to: [0.281, 0.196, 1.418], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [0.392, 0, 1.281], to: [0.228, 0.343, 1.218], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [0.392, 0, 1.281], to: [0.402, 0.222, 1.106], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [0.392, 0, 1.281], to: [0.562, 0.301, 1.237], r: 0.025, rTo: 0.007 }] }, material: 'paleFern', bone: 'fern1', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [-0.328, 0, 1.355], to: [-0.401, 0.304, 1.515], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [-0.328, 0, 1.355], to: [-0.502, 0.214, 1.335], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [-0.328, 0, 1.355], to: [-0.363, 0.335, 1.183], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [-0.328, 0, 1.355], to: [-0.174, 0.198, 1.269], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [-0.328, 0, 1.355], to: [-0.198, 0.303, 1.474], r: 0.025, rTo: 0.007 }] }, material: 'fern', bone: 'fern2', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [0.886, 0, 1.29], to: [0.712, 0.29, 1.315], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [0.886, 0, 1.29], to: [0.809, 0.289, 1.132], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [0.886, 0, 1.29], to: [1.012, 0.215, 1.168], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [0.886, 0, 1.29], to: [1.041, 0.202, 1.372], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [0.886, 0, 1.29], to: [0.855, 0.29, 1.463], r: 0.025, rTo: 0.007 }] }, material: 'paleFern', bone: 'fern3', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [-1.245, 0, 0.528], to: [-1.36, 0.229, 0.394], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [-1.245, 0, 0.528], to: [-1.154, 0.311, 0.378], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [-1.245, 0, 0.528], to: [-1.074, 0.276, 0.568], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [-1.245, 0, 0.528], to: [-1.23, 0.326, 0.703], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [-1.245, 0, 0.528], to: [-1.407, 0.22, 0.596], r: 0.025, rTo: 0.007 }] }, material: 'fern', bone: 'fern4', noShadow: true },
      { shape: { kind: 'join', shapes: [{ kind: 'cone', from: [1.146, 0, 0.254], to: [1.196, 0.267, 0.085], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [1.146, 0, 0.254], to: [1.322, 0.316, 0.25], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [1.146, 0, 0.254], to: [1.205, 0.198, 0.42], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [1.146, 0, 0.254], to: [1.006, 0.336, 0.362], r: 0.025, rTo: 0.007 }, { kind: 'cone', from: [1.146, 0, 0.254], to: [1.001, 0.219, 0.155], r: 0.025, rTo: 0.007 }] }, material: 'paleFern', bone: 'fern5', noShadow: true },
    ],
    moves: [
      { kind: 'sway', bone: 'fern0', axis: 'z', degrees: 6, times: 2, phase: 0.938, wind: 8 },
      { kind: 'sway', bone: 'fern1', axis: 'x', degrees: 6, times: 3, phase: 0.627, wind: 8 },
      { kind: 'sway', bone: 'fern2', axis: 'z', degrees: 6, times: 2, phase: 0.278, wind: 8 },
      { kind: 'sway', bone: 'fern3', axis: 'x', degrees: 6, times: 3, phase: 0.278, wind: 8 },
      { kind: 'sway', bone: 'fern4', axis: 'z', degrees: 6, times: 2, phase: 0.582, wind: 8 },
      { kind: 'sway', bone: 'fern5', axis: 'x', degrees: 6, times: 3, phase: 0.597, wind: 8 },
    ],
  },
}

/** The pieces above as the library lists them. */
export const WINDOW_MADE: MadeProp[] = [
  { id: 'ruined-library', tags: ['building', 'rocky'], kind: 'land', about: 'The last wall of a ruined library, with ivy, broken stones, loose pages, birds and dust in the window light', prop: RUINED_LIBRARY },
  { id: 'rose-window', tags: ['building', 'magic'], kind: 'prop', group: 'buildings', about: 'A round stained glass window whose rings of panes turn against each other, throwing colored light', prop: ROSE_WINDOW },
  { id: 'desk-and-candle', tags: ['thing', 'lamp'], kind: 'prop', about: 'A writing desk with an open book and a lit candle, and a stool', prop: DESK_AND_CANDLE },
  { id: 'tall-bookshelf', tags: ['thing'], kind: 'prop', about: 'A tall bookshelf of four full shelves', prop: TALL_BOOKSHELF },
  { id: 'low-bookshelf', tags: ['thing'], kind: 'prop', about: 'A low bookshelf of two full shelves', prop: LOW_BOOKSHELF },
  { id: 'book-piles', tags: ['thing'], kind: 'prop', about: 'Six piles of old books on the floor', prop: BOOK_PILES },
  { id: 'wall-tree', tags: ['tree', 'leafy'], kind: 'prop', about: 'A tree grown over a wall, its roots down the stones and its crown swaying', prop: WALL_TREE },
  { id: 'library-ferns', tags: ['plant'], kind: 'prop', about: 'Six ferns in two greens, swaying', prop: LIBRARY_FERNS },
]

/** Sunrise window as a land and the props set down on it: what Diorama draws and what Scene Creator opens. */
export const WINDOW_PROJECT: SceneProject = {
  kind: 'blobscape-project',
  version: 1,
  name: 'Sunrise window',
  loop: 14,
  land: 'ruined-library',
  props: [
    { prop: 'rose-window', at: [0, 0.885, -0.176], turn: 0, size: 1 },
    { prop: 'desk-and-candle', at: [-0.484, -0.06, 0.836], turn: 0, size: 1 },
    // the cabin's pine bookshelves, three quarters their size: a tall one and the low one (Matt, 2026-12-02; the two
    // plain ones this scene began with, `tall-bookshelf` and `low-bookshelf`, stay in the library for scenes that hold them)
    { prop: 'cabin-bookshelf', at: [-0.924, 0, 0.07], turn: 0, size: 0.76 },
    { prop: 'cabin-bookshelf-low', at: [0.95, 0, 0.07], turn: 0, size: 0.76 },
    { prop: 'book-piles', at: [-0.087, -0.029, 0.5715], turn: 0, size: 1 },
    { prop: 'wall-tree', at: [0.814, -0.194, -0.0844], turn: 0, size: 1 },
    { prop: 'library-ferns', at: [-0.0425, -0.06, 0.8], turn: 0, size: 1 },
  ],
}
