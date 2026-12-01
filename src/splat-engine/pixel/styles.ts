import type { PixelLight, PixelLook } from './stage.ts'

/**
 * Styles for the pixel renderer. A style is data: the settings of the light and of the finish that make its look, laid
 * over a stage's defaults by `PixelStage.setStyle`. Nothing here draws; a style that needs something the renderer
 * cannot yet do gets that added to the renderer as a setting first, which every other style can then use.
 */
export interface PixelStyle {
  /** Its name in an address or a saved scene, and what a person calls it. */
  id: string
  label: string
  /** One line on what it looks like. */
  about: string
  /** The light's settings it changes; `null` for no light worked out at all (the cut's own colors). */
  light?: Partial<PixelLight> | null
  /** The finish's settings it changes. */
  look?: Partial<PixelLook>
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
    look: { dither: 0, levels: 256, halo: 0.3, strokes: { kind: 'gouache', length: 5, width: 3, vary: 0.5, ridges: 0 } },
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
    id: 'inked', label: 'Inked', about: 'The pixel art picture drawn over in one dark ink: outlines, creases, where things meet and the edges of shadows.',
    look: { lines: { outline: 1, creases: 0.8, parts: 0.7, shadows: 0.6, ink: [0.08, 0.07, 0.1] } },
  },
]

/** The style called `id`, or the first. */
export const pixelStyle = (id: string | null | undefined): PixelStyle => PIXEL_STYLES.find((s) => s.id === id) ?? PIXEL_STYLES[0]
