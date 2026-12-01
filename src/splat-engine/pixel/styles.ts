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
    light: { steps: 2, stepDither: 0, corners: 0, shift: 0.7, lampShadow: 1 },
    look: { flat: true, dither: 0, levels: 256, halo: 0.5, lines: { outline: 1, creases: 0.45, parts: 0.6, shadows: 0 } },
  },
  {
    id: 'inked', label: 'Inked', about: 'The pixel art picture drawn over in one dark ink: outlines, creases, where things meet and the edges of shadows.',
    look: { lines: { outline: 1, creases: 0.8, parts: 0.7, shadows: 0.6, ink: [0.08, 0.07, 0.1] } },
  },
]

/** The style called `id`, or the first. */
export const pixelStyle = (id: string | null | undefined): PixelStyle => PIXEL_STYLES.find((s) => s.id === id) ?? PIXEL_STYLES[0]
