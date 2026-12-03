import type { PixelLight, PixelStageLook } from './stage.ts'

/**
 * Styles for the pixel renderer. A style is data: the settings of the light and of the finish that make its look, laid
 * over a stage's defaults by `PixelStage.setStyle`. Nothing here draws; a style that needs something the renderer
 * cannot yet do gets that added to the renderer as a setting first, which every other style can then use.
 */
export interface PixelStyle {
  /** Its name in an address or a saved scene. */
  id: string
  /** What a person calls it. */
  label: string
  /** One line on what it looks like. */
  about: string
  /** The light's settings it changes; `null` for no light worked out at all (the cut's own colors). */
  light?: Partial<PixelLight> | null
  /** The finish's settings it changes. */
  look?: Partial<PixelStageLook>
}

/** The styles, the first the one a stage starts in. */
export const PIXEL_STYLES: PixelStyle[] = [
  { id: 'pixel', label: 'Pixel art', about: 'Paint a pixel at a time under soft light, rounded to a few steps a color with a pattern between them.' },
  {
    id: 'cel', label: 'Cel shading', about: 'Flat fills in two tones with a hard shadow edge and an outline, as an animation cel is painted.',
    light: { steps: 2, stepDither: 0, corners: 0, shift: 0.7, lampShadow: 1, lamps: 0.45 },
    look: { flat: true, dither: 0, levels: 256, halo: 0.35, lines: { outline: 1, creases: 0.45, parts: 0.6, shadows: 0 } },
  },
  {
    id: 'cutout', label: 'Paper cutout', about: 'Flat sheets of colored paper laid one over another, each casting a shadow on the sheet behind.',
    // paper is lit evenly: the picture's depth comes from the shadows between its layers
    light: { skyLight: 1, sunPower: 0, shadows: 0, lamps: 0.15, lampShadow: 0, corners: 0, steps: 0, shift: 0, beams: 0 },
    look: { flat: true, dither: 0, levels: 256, halo: 0.25, lines: { outline: 0, creases: 0, parts: 0, shadows: 0 }, cutout: { shadow: 5, strength: 0.5, soft: 0.5, from: 90, grain: 1 } },
  },
  {
    id: 'oil', label: 'Painted: oil', about: 'Thick strokes laid along each form, each a color of its own with a ridge that catches the light.',
    light: { steps: 5, stepDither: 0, shift: 0.9, corners: 0.5 },
    look: { dither: 0, levels: 256, halo: 0.5, strokes: { kind: 'oil', length: 9, width: 3, vary: 0.8, ridges: 0.8 } },
  },
  {
    id: 'gouache', label: 'Painted: gouache', about: 'Short flat strokes of matte paint, a little chalky, breaking up at their ends as a dry brush does.',
    light: { steps: 3, stepDither: 0, shift: 0.5, corners: 0.3 },
    look: { dither: 0, levels: 256, halo: 0.3, strokes: { kind: 'gouache', length: 8, width: 3, vary: 0.8, ridges: 0 } },
  },
  {
    id: 'engraving', label: 'Engraving', about: 'Ink on paper: lines that run round each form and thicken as the light falls, with a second set across them in deep shade.',
    light: { steps: 0, shift: 0, corners: 0.8 },
    look: { dither: 0, levels: 256, halo: 0, lines: { outline: 1, creases: 0.7, parts: 0.5, shadows: 0 }, engraving: { kind: 'crosshatching', spacing: 4, ink: [0.1, 0.09, 0.12], paper: [0.94, 0.91, 0.84], color: 0, weight: 1 } },
  },
  {
    id: 'woodcut', label: 'Woodcut', about: 'A black print with the light cut out of it in white lines that follow each form.',
    light: { steps: 0, shift: 0, corners: 0.8 },
    look: { dither: 0, levels: 256, halo: 0, lines: { outline: 1, creases: 0.5, parts: 0.4, shadows: 0 }, engraving: { kind: 'woodcut', spacing: 4, ink: [0.07, 0.06, 0.08], paper: [0.95, 0.92, 0.85], color: 0, weight: 1 } },
  },
  {
    id: 'stipple', label: 'Stipple', about: 'Dots of ink on paper, more of them where the light is darker, each fixed to its place on the surface.',
    light: { steps: 0, shift: 0, corners: 0.8 },
    look: { dither: 0, levels: 256, halo: 0, lines: { outline: 0.9, creases: 0, parts: 0, shadows: 0 }, engraving: { kind: 'stipple', spacing: 1, ink: [0.1, 0.09, 0.12], paper: [0.94, 0.91, 0.84], color: 0, weight: 1 } },
  },
  {
    id: 'blocks', label: 'Blocks', about: 'The scene built of cubes on a grid, each in one flat color, lit in a few hard steps with a line along every edge.',
    light: { steps: 3, stepDither: 0, shift: 0.35, corners: 0.8 },
    look: { blocks: { size: 4 }, dither: 0, levels: 256, lines: { outline: 0.6, creases: 0.55, parts: 0, shadows: 0 } },
  },
  {
    id: 'inked', label: 'Inked', about: 'The pixel art picture drawn over in one dark ink: outlines, creases, where things meet and the edges of shadows.',
    look: { lines: { outline: 1, creases: 0.8, parts: 0.7, shadows: 0.6, ink: [0.08, 0.07, 0.1] } },
  },
  {
    id: 'unstyled', label: 'Unstyled', about: 'The scene as it is: paint a pixel at a time under plain smooth light, with nothing laid on it.',
    light: { steps: 0 },
    look: { dither: 0, levels: 256 },
  },
  {
    id: 'glass', label: 'Stained glass', about: 'A window of colored glass held in lead: each pane one rich color fixed to its surface, lit from behind.',
    light: { steps: 0, shift: 0.3, corners: 0.4, skyLight: 0.7 },
    look: { flat: true, dither: 0, levels: 256, halo: 0.5, screen: { kind: 'glass', pane: 0.07, lead: 2.5, behind: 0.6, vary: 0.6, sky: 90, leadColor: [0.13, 0.12, 0.13] } },
  },
  {
    id: 'halftone', label: 'Halftone print', about: 'Printed in dots of four inks on paper, each ink on a screen at its own angle, the plates a little off true.',
    light: { steps: 0, corners: 0.5 },
    look: { dither: 0, levels: 256, halo: 0.4, screen: { kind: 'halftone', dot: 3.5, inks: 'cmyk', ink: [0.1, 0.1, 0.14], paper: [0.96, 0.95, 0.9], shift: 0.6 } },
  },
  {
    id: 'newsprint', label: 'Newsprint', about: 'One black ink in dots on gray paper, as a newspaper prints a photograph.',
    light: { steps: 0, corners: 0.5 },
    look: { dither: 0, levels: 256, halo: 0.4, screen: { kind: 'halftone', dot: 3, inks: 'mono', ink: [0.12, 0.12, 0.13], paper: [0.87, 0.86, 0.82], shift: 0 } },
  },
  {
    id: 'text', label: 'Text', about: 'The picture typed in rows of characters, each chosen by how much ink it lays down, in the colors of what it stands for.',
    look: { dither: 0, levels: 256, halo: 0.6, screen: { kind: 'text', set: 'ascii', strokes: true, size: 1, color: 1, ink: [0.85, 0.9, 0.85], ground: [0.04, 0.05, 0.07] } },
  },
  {
    id: 'braille', label: 'Text: braille', about: 'Braille cells, eight dots each, a dot on wherever its own part of the picture is light.',
    look: { dither: 0, levels: 256, halo: 0.6, screen: { kind: 'text', set: 'braille', size: 1, color: 0.6, ink: [0.9, 0.92, 0.88], ground: [0.04, 0.05, 0.07] } },
  },
  {
    id: 'words', label: 'Text: words', about: 'A few words written over and over along every row, each letter as bright as the picture under it.',
    look: { dither: 0, levels: 256, halo: 0.6, screen: { kind: 'text', set: 'words', words: 'BLOBSCAPE', size: 1, color: 1, ink: [0.85, 0.9, 0.85], ground: [0.04, 0.05, 0.07] } },
  },
  {
    id: 'typewriter', label: 'Text: typewriter', about: 'Typed on paper: one key or two struck over one another, a little off line, on a worn ribbon.',
    look: { dither: 0, levels: 256, halo: 0.4, screen: { kind: 'text', set: 'typed', size: 1, color: 0, ink: [0.13, 0.12, 0.16], ground: [0.93, 0.91, 0.85] } },
  },
  {
    id: 'boxart', label: 'Box art', about: 'Quarter blocks and even patterns of them, the squarest characters a terminal has.',
    look: { dither: 0, levels: 256, halo: 0.6, screen: { kind: 'text', set: 'blocks', size: 1, color: 1, ink: [0.85, 0.9, 0.85], ground: [0.04, 0.05, 0.07] } },
  },
  {
    id: 'mosaic', label: 'Mosaic', about: 'Small tiles set in grout, each one color, a little uneven and beveled.',
    light: { steps: 4, stepDither: 0, corners: 0.4 },
    look: { flat: true, dither: 0, levels: 256, halo: 0.2, screen: { kind: 'mosaic', tile: 6, grout: 1, groutColor: [0.84, 0.82, 0.77], vary: 0.6, bevel: 0.7, brick: false } },
  },
  {
    id: 'crt', label: 'CRT', about: 'Pixel art on an old picture tube: curved glass, scanlines, smeared color, noise and a band of bad tracking rolling by.',
    look: { halo: 1, screen: { kind: 'crt', curve: 1, scan: 0.6, bleed: 0.7, noise: 0.5, wobble: 0.4 } },
  },
  {
    id: 'thermal', label: 'Thermal camera', about: 'A heat camera: what the light falls on is warm, what gives its own light is hot, the sky is cold.',
    light: { steps: 0, shift: 0, corners: 0.3 },
    look: { dither: 0, levels: 256, halo: 0, lines: { outline: 0, creases: 0, parts: 0, shadows: 0 }, screen: { kind: 'thermal', ramp: 'iron', spread: 3, noise: 0.6 } },
  },
  {
    id: 'blueprint', label: 'Blueprint', about: 'A drawing on blueprint paper: white lines where things end and meet, over a ruled grid.',
    light: { steps: 0, shift: 0, corners: 0.6 },
    look: { flat: true, dither: 0, levels: 256, halo: 0, screen: { kind: 'blueprint', paper: [0.11, 0.29, 0.56], ink: [0.93, 0.96, 1], grid: 12, fill: 0.6 } },
  },
  {
    id: 'watercolor', label: 'Watercolor', about: 'Thin paint on rough paper: washes that run past their edges and dry darker there, the lights left as bare paper.',
    light: { steps: 0, corners: 0.3, shift: 0.8, skyLight: 0.85, lamps: 0.4 },
    look: { dither: 0, levels: 256, halo: 0.3, screen: { kind: 'wash', bleed: 3, edges: 0.5, grain: 0.7, strength: 0.6, pencil: 0.35, paper: [0.97, 0.95, 0.9], line: [0.3, 0.28, 0.3] } },
  },
  {
    id: 'inkwash', label: 'Ink and wash', about: 'A pen drawing with pale washes of color laid loosely under it.',
    light: { steps: 0, corners: 0.3, shift: 0.5, skyLight: 0.7 },
    look: { flat: true, dither: 0, levels: 256, halo: 0.2, screen: { kind: 'wash', bleed: 4, edges: 0.3, grain: 0.5, strength: 0.4, pencil: 1, paper: [0.96, 0.94, 0.88], line: [0.1, 0.09, 0.12] } },
  },
  {
    id: 'neon', label: 'Neon', about: 'Tubes of light round every thing, each in its own color, glowing onto dark bodies as a brightness runs along them.',
    light: { steps: 0, corners: 0.4 },
    look: { flat: true, dither: 0, levels: 256, halo: 1, screen: { kind: 'neon', reach: 9, glow: 1, body: 0.22, pace: 1, ground: [0.02, 0.02, 0.05] } },
  },
  {
    id: 'knit', label: 'Ugly sweater', about: 'The picture knitted into a sweater, a stitch at a time.',
    light: { steps: 3, stepDither: 0, corners: 0.2, skyLight: 1, lamps: 0.3 },
    look: { flat: true, dither: 0, levels: 256, halo: 0, screen: { kind: 'knit', stitch: 7, snow: true, pattern: 'nordic', bands: ['line', 'checks', 'line', 'star', 'zigzag'], yarns: [[0.765, 0.133, 0.176], [0.957, 0.925, 0.859], [0.122, 0.51, 0.263], [0.059, 0.302, 0.169], [0.89, 0.678, 0.184], [0.435, 0.259, 0.133], [0.541, 0.086, 0.133], [0.149, 0.149, 0.173], [0.455, 0.702, 0.847], [0.788, 0.573, 0.353]] } },
  },
  {
    id: 'glitch', label: 'Tech glitch', about: 'Pixel art with a bad signal: bursts of rows slid sideways, colors split apart and blocks read from elsewhere.',
    look: { screen: { kind: 'glitch', bursts: 0.35, strength: 0.6, split: 1, blocks: 0.6, pace: 8 } },
  },
  {
    id: 'anaglyph', label: '3D glasses', about: 'Red and cyan pictures slid apart by depth, which come together through 3D glasses.',
    look: { dither: 0, levels: 256, screen: { kind: 'anaglyph', depth: 10, pop: 0.3, colors: 'balanced' } },
  },
  {
    id: 'riso', label: 'Risograph', about: 'Printed in three bright inks, pink, blue and yellow, each a grainy layer a little off true over the others.',
    light: { steps: 0, corners: 0.4, skyLight: 0.7 },
    look: { dither: 0, levels: 256, halo: 0.3, screen: { kind: 'riso', inks: [[1, 0.28, 0.55], [0, 0.35, 0.72], [1, 0.86, 0.1]], paper: [0.96, 0.94, 0.88], grain: 0.8, shift: 1, strength: 1 } },
  },
  {
    id: 'linocut', label: 'Linocut', about: 'Cut in lino and printed in one ink: the lights gouged away, white lines cut round every thing, flecks left where the cutter skipped.',
    light: { steps: 0, shift: 0, corners: 0.7 },
    look: { flat: true, dither: 0, levels: 256, halo: 0, screen: { kind: 'lino', ink: [0.08, 0.09, 0.14], paper: [0.95, 0.92, 0.85], cut: 0.5, gouge: 5, chatter: 0.6, under: 0, underInk: [0.85, 0.42, 0.25] } },
  },
  {
    id: 'linocut2', label: 'Linocut: two blocks', about: 'A linocut with a second block printed under the first in a warm ink for the middle tones.',
    light: { steps: 0, shift: 0, corners: 0.7 },
    look: { flat: true, dither: 0, levels: 256, halo: 0, screen: { kind: 'lino', ink: [0.08, 0.09, 0.14], paper: [0.95, 0.92, 0.85], cut: 0.36, gouge: 5, chatter: 0.5, under: 0.62, underInk: [0.87, 0.5, 0.3] } },
  },
  {
    id: 'pencil', label: 'Pencil', about: 'A pencil drawing: hatching that comes in set by set as the picture darkens, catching on the paper.',
    light: { steps: 0, shift: 0, corners: 0.7 },
    look: { dither: 0, levels: 256, halo: 0, screen: { kind: 'pencil', spacing: 4, soft: 0, lines: 0.9, color: 0, lead: [0.2, 0.2, 0.23], paper: [0.96, 0.95, 0.91] } },
  },
  {
    id: 'colorpencil', label: 'Colored pencil', about: 'The same hatching in the color of each thing drawn.',
    light: { steps: 0, shift: 0.4, corners: 0.5, skyLight: 0.7 },
    look: { dither: 0, levels: 256, halo: 0, screen: { kind: 'pencil', spacing: 3, soft: 0.25, lines: 0.6, color: 1, lead: [0.2, 0.2, 0.23], paper: [0.97, 0.96, 0.92] } },
  },
  {
    id: 'charcoal', label: 'Charcoal', about: 'Broad smudged tone rubbed into rough paper, with heavy lines.',
    light: { steps: 0, shift: 0, corners: 0.8 },
    look: { dither: 0, levels: 256, halo: 0, screen: { kind: 'pencil', spacing: 6, soft: 1, lines: 1, color: 0, lead: [0.09, 0.09, 0.1], paper: [0.93, 0.91, 0.86] } },
  },
  {
    id: 'crossstitch', label: 'Cross-stitch', about: 'Embroidered on cloth: a cross of thread a square, in a few shades a color.',
    light: { steps: 3, stepDither: 0, corners: 0.2, skyLight: 0.9, lamps: 0.3 },
    look: { flat: true, dither: 0, levels: 256, halo: 0, screen: { kind: 'crossstitch', stitch: 6, shades: 5, cloth: [0.93, 0.9, 0.82], fill: false } },
  },
  {
    id: 'chalk', label: 'Chalkboard', about: 'Drawn in chalk on a board: dusty lines round every thing, the lights rubbed in with the side of the stick.',
    light: { steps: 0, shift: 0, corners: 0.5 },
    look: { flat: true, dither: 0, levels: 256, halo: 0, screen: { kind: 'chalk', board: [0.13, 0.2, 0.17], width: 1.5, fill: 0.8, color: 0.6 } },
  },
]

/** The style called `id`, or the first. */
export const pixelStyle = (id: string | null | undefined): PixelStyle => PIXEL_STYLES.find((s) => s.id === id) ?? PIXEL_STYLES[0]
