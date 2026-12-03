import { KNIT_PATTERNS } from '../styles/knitLooks.ts'
import { DEFAULT_PIXEL_LIGHT, DEFAULT_PIXEL_LOOK } from './stage.ts'
import type { PixelStyle } from './styles.ts'

/**
 * Each style's own settings, as data. A style is the light's and the finish's settings (styles.ts); a setting names one
 * of those numbers by where it is in the style (`at`: 'look.screen.dot', 'light.steps'), with a label and its limits.
 * So a page draws a style's controls from this list, keeps what a visitor changed as plain values by `at`, and
 * `styleWith` lays them on the style before it goes to `PixelStage.setStyle`. Nothing here draws.
 */
export type PixelSetting = { /** Where in the style the value is: a path of names from the style itself. */ at: string; label: string; hint?: string } & (
  | { kind: 'range'; min: number; max: number; step: number; /** How a page writes the value: a share as a percent, a size in pixels, or the number itself. */ unit?: 'share' | 'px' | 'degrees' }
  | { kind: 'choice'; options: readonly { id: string; label: string }[] }
  | { kind: 'toggle' }
  | { kind: 'color' }
  | { kind: 'text'; most: number }
)

/** What a setting holds: a number, a choice's id or some words, a switch, or a color as red, green and blue from 0 to 1. */
export type PixelSettingValue = number | string | boolean | readonly [number, number, number]

/** What a visitor has changed in one style, by each setting's `at`. */
export type PixelStyleValues = Record<string, PixelSettingValue>

const share = (at: string, label: string, max = 1, hint?: string): PixelSetting => ({ at, label, hint, kind: 'range', min: 0, max, step: 0.05, unit: 'share' })
const px = (at: string, label: string, min: number, max: number, step = 1, hint?: string): PixelSetting => ({ at, label, hint, kind: 'range', min, max, step, unit: 'px' })
const count = (at: string, label: string, min: number, max: number, step = 1, hint?: string): PixelSetting => ({ at, label, hint, kind: 'range', min, max, step })
const color = (at: string, label: string): PixelSetting => ({ at, label, kind: 'color' })
const toggle = (at: string, label: string): PixelSetting => ({ at, label, kind: 'toggle' })

const LINES: PixelSetting[] = [
  share('look.lines.outline', 'Outlines'), share('look.lines.creases', 'Creases'), share('look.lines.parts', 'Where things meet'), share('look.lines.shadows', 'Shadow edges'),
]
const GLOW = share('look.halo', 'Glow', 1.5, 'The halo round what gives its own light.')
const TONES = count('light.steps', 'Tones', 2, 6, 1, 'How many flat steps the light falls in.')

/** The settings of each kind of screen, the styles that are a pass over the finished picture. */
const SCREEN: Record<string, PixelSetting[]> = {
  halftone: [px('look.screen.dot', 'Dot size', 2, 10, 0.5), share('look.screen.shift', 'Off register', 2), color('look.screen.paper', 'Paper'), color('look.screen.ink', 'Black ink')],
  text: [count('look.screen.size', 'Character size', 1, 3), share('look.screen.color', 'Their own colors'), color('look.screen.ink', 'Ink'), color('look.screen.ground', 'Behind')],
  mosaic: [px('look.screen.tile', 'Tile size', 3, 16), px('look.screen.grout', 'Grout width', 0, 3, 0.5), share('look.screen.vary', 'Tiles vary'), share('look.screen.bevel', 'Bevel'), toggle('look.screen.brick', 'Laid as bricks'), color('look.screen.groutColor', 'Grout')],
  crt: [share('look.screen.curve', 'Curved glass'), share('look.screen.scan', 'Scanlines'), share('look.screen.bleed', 'Color smear'), share('look.screen.noise', 'Noise'), share('look.screen.wobble', 'Bad tracking')],
  thermal: [
    { at: 'look.screen.ramp', label: 'Colors', kind: 'choice', options: [{ id: 'iron', label: 'Iron' }, { id: 'rainbow', label: 'Rainbow' }, { id: 'white', label: 'White hot' }] },
    px('look.screen.spread', 'Heat spreads', 0, 8, 0.5), share('look.screen.noise', 'Sensor noise'),
  ],
  blueprint: [px('look.screen.grid', 'Grid', 6, 30), share('look.screen.fill', 'Light and dark wash'), color('look.screen.paper', 'Paper'), color('look.screen.ink', 'Lines')],
  wash: [px('look.screen.bleed', 'Edges run', 0, 8, 0.5), share('look.screen.edges', 'Dark edges'), share('look.screen.grain', 'Paper grain'), share('look.screen.strength', 'Paint strength'), share('look.screen.pencil', 'Pen line'), color('look.screen.paper', 'Paper'), color('look.screen.line', 'Line')],
  neon: [px('look.screen.reach', 'Light reaches', 3, 20), share('look.screen.glow', 'Glow', 2), share('look.screen.body', 'Bodies', 0.6), count('look.screen.pace', 'Light runs', 0, 3, 0.25, 'How fast the brightness runs along the tubes; 0 holds it still.'), color('look.screen.ground', 'Behind')],
  knit: [{ at: 'look.screen.pattern', label: 'Pattern', kind: 'choice', options: KNIT_PATTERNS.map((p) => ({ id: p.id, label: p.label })) }, px('look.screen.stitch', 'Stitch size', 4, 14), toggle('look.screen.snow', 'Snow dots'), color('look.screen.yarns.0', 'Body yarn'), color('look.screen.yarns.1', 'Pattern yarn'), color('look.screen.yarns.2', 'Second pattern yarn')],
  glitch: [share('look.screen.bursts', 'Bursts'), share('look.screen.strength', 'Strength'), px('look.screen.split', 'Color split', 0, 3, 0.25), share('look.screen.blocks', 'Broken blocks'), count('look.screen.pace', 'Steps a second', 2, 16, 1)],
  anaglyph: [
    px('look.screen.depth', 'Depth', 0, 24), share('look.screen.pop', 'Comes out of the screen'),
    { at: 'look.screen.colors', label: 'Colors', kind: 'choice', options: [{ id: 'balanced', label: 'Balanced' }, { id: 'full', label: 'Full color' }, { id: 'half', label: 'Half color' }, { id: 'gray', label: 'Gray' }] },
  ],
  riso: [share('look.screen.grain', 'Grain'), share('look.screen.shift', 'Off register', 3), share('look.screen.strength', 'Ink strength'), color('look.screen.inks.0', 'First ink'), color('look.screen.inks.1', 'Second ink'), color('look.screen.inks.2', 'Third ink'), color('look.screen.paper', 'Paper')],
  lino: [share('look.screen.cut', 'How much is cut away'), px('look.screen.gouge', 'Gouge width', 2, 12), share('look.screen.chatter', 'Flecks left'), color('look.screen.ink', 'Ink'), color('look.screen.paper', 'Paper')],
  pencil: [px('look.screen.spacing', 'Line spacing', 2, 10), share('look.screen.soft', 'Smudged'), share('look.screen.lines', 'Outlines'), share('look.screen.color', 'Their own colors'), color('look.screen.lead', 'Lead'), color('look.screen.paper', 'Paper')],
  crossstitch: [px('look.screen.stitch', 'Stitch size', 4, 14), count('look.screen.shades', 'Shades a color', 2, 8), toggle('look.screen.fill', 'Stitch the sky too'), color('look.screen.cloth', 'Cloth')],
  glass: [
    { at: 'look.screen.pane', label: 'Pane size', kind: 'range', min: 0.02, max: 0.2, step: 0.01, unit: 'share', hint: 'As a share of how far the scene reaches.' },
    px('look.screen.lead', 'Lead width', 1, 6, 0.5), share('look.screen.behind', 'Light behind'), share('look.screen.vary', 'Glass varies'),
    px('look.screen.sky', 'Sky panes', 30, 200, 5), color('look.screen.leadColor', 'Lead'),
  ],
  chalk: [px('look.screen.width', 'Chalk width', 0.5, 4, 0.25), share('look.screen.fill', 'Rubbed in'), share('look.screen.color', 'Colored chalk'), color('look.screen.board', 'Board')],
}

/** Where a path leads in a style, over what a stage starts with (a style only says what it changes). A name that is a number picks from a list (`look.screen.inks.0`). */
function read(style: PixelStyle, at: string): unknown {
  const [top, ...rest] = at.split('.')
  let v: unknown = top === 'light' ? { ...DEFAULT_PIXEL_LIGHT, ...(style.light ?? {}) } : { ...DEFAULT_PIXEL_LOOK, ...(style.look ?? {}) }
  for (const k of rest) v = v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined
  return v
}

/** The settings a style offers, in the order a page lays them out. */
export function pixelStyleSettings(style: PixelStyle): PixelSetting[] {
  const look = style.look ?? {}, lit = style.light !== null, out: PixelSetting[] = []
  const s = look.screen
  // the art itself: its steps of color and the pattern between them, wherever the style leaves them on
  if ((look.levels ?? DEFAULT_PIXEL_LOOK.levels) < 256) out.push(count('look.levels', 'Steps a color', 4, 64, 4, 'How many steps each of red, green and blue is rounded to.'), share('look.dither', 'Dither'))
  if (lit && (style.light?.steps ?? 0) > 0) out.push(TONES)
  if (look.blocks) out.push(count('look.blocks.size', 'Block size', 2, 20, 1, 'How many cells of the cut a cube is across.'))
  if (look.cutout) out.push(px('look.cutout.shadow', 'Shadow length', 0, 12), share('look.cutout.strength', 'Shadow strength'), share('look.cutout.soft', 'Soft shadows'), { at: 'look.cutout.from', label: 'Light from', kind: 'range', min: 0, max: 345, step: 15, unit: 'degrees' }, share('look.cutout.grain', 'Paper grain'))
  if (look.strokes) {
    out.push(px('look.strokes.length', 'Stroke length', 4, 20), px('look.strokes.width', 'Stroke width', 2, 8), share('look.strokes.vary', 'Strokes differ'))
    if (look.strokes.kind === 'oil') out.push(share('look.strokes.ridges', 'Ridges'))
  }
  if (look.engraving) {
    out.push(look.engraving.kind === 'stipple' ? px('look.engraving.spacing', 'Dot spacing', 1, 4) : px('look.engraving.spacing', 'Line spacing', 2, 10))
    out.push({ at: 'look.engraving.weight', label: 'Ink weight', kind: 'range', min: 0.5, max: 1.5, step: 0.05, unit: 'share' }, share('look.engraving.color', 'Their own colors'), color('look.engraving.ink', 'Ink'), color('look.engraving.paper', 'Paper'))
  }
  if (s) {
    out.push(...(SCREEN[s.kind] ?? []).filter((x) => read(style, x.at) !== undefined))
    if (s.kind === 'text' && s.set === 'ascii') out.push(toggle('look.screen.strokes', 'Strokes along edges'))
    if (s.kind === 'text' && s.set === 'words') out.push({ at: 'look.screen.words', label: 'Words', kind: 'text', most: 40 })
    if (s.kind === 'lino' && s.under > 0) out.push(share('look.screen.under', 'Second block'), color('look.screen.underInk', 'Second ink'))
  }
  // lines, wherever the style draws through the shared line system and no screen draws its own
  if (!look.cutout && !(s && s.kind !== 'crt' && s.kind !== 'glitch')) {
    out.push(...LINES)
    // one ink for every line, where the style names one (Inked); otherwise lines are a darker shade of what they are on
    if (read(style, 'look.lines.ink') !== undefined) out.push(color('look.lines.ink', 'Line ink'))
  }
  if ((look.halo ?? DEFAULT_PIXEL_LOOK.halo) > 0) out.push(GLOW)
  return out
}

/** What a setting is at in a style before anyone changes it. */
export function pixelSettingStart(style: PixelStyle, setting: PixelSetting): PixelSettingValue {
  const v = read(style, setting.at)
  if (setting.kind === 'toggle') return !!v
  if (setting.kind === 'color') return Array.isArray(v) && v.length === 3 ? (v as [number, number, number]) : [0, 0, 0]
  if (setting.kind === 'range') return typeof v === 'number' ? v : setting.min
  return typeof v === 'string' ? v : ''
}

/** A value as its setting allows it, or `undefined` for one it does not (an old link, a kept scene from another version). */
export function soundSetting(setting: PixelSetting, v: unknown): PixelSettingValue | undefined {
  switch (setting.kind) {
    case 'range': return typeof v === 'number' && Number.isFinite(v) ? Math.max(setting.min, Math.min(setting.max, v)) : undefined
    case 'choice': return setting.options.some((o) => o.id === v) ? (v as string) : undefined
    case 'toggle': return typeof v === 'boolean' ? v : undefined
    case 'color': return Array.isArray(v) && v.length === 3 && v.every((c) => typeof c === 'number' && c >= 0 && c <= 1) ? (v as [number, number, number]) : undefined
    case 'text': return typeof v === 'string' ? v.slice(0, setting.most) : undefined
  }
}

/** A style with a visitor's values laid on it: what goes to `PixelStage.setStyle`. Values for settings the style lacks are left out. */
export function styleWith(style: PixelStyle, values: PixelStyleValues | undefined): PixelStyle {
  if (!values) return style
  let out: PixelStyle | undefined
  for (const setting of pixelStyleSettings(style)) {
    const v = soundSetting(setting, values[setting.at])
    if (v === undefined) continue
    out ??= { ...style, light: style.light && { ...style.light }, look: { ...style.look } }
    const path = setting.at.split('.'), top = path[0] === 'light' ? (out.light ??= {}) : (out.look ??= {})
    let o = top as Record<string, unknown>
    for (let i = 1; i < path.length - 1; i++) {
      // a branch the style leaves to the stage's defaults (the lines of plain pixel art) starts from those
      const from = o[path[i]] ?? (read(style, path.slice(0, i + 1).join('.')) as object | undefined) ?? {}
      // a list (a screen's inks or yarns) is copied as a list, so one of its colors can be changed
      o = o[path[i]] = (Array.isArray(from) ? [...from] : { ...(from as object) }) as Record<string, unknown>
    }
    o[path[path.length - 1]] = v
  }
  return out ?? style
}

/** A setting's value as text for an address, and back (`undefined` for text that is no value of it). */
export function settingText(setting: PixelSetting, v: PixelSettingValue): string {
  if (setting.kind === 'color') return (v as readonly number[]).map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('')
  if (setting.kind === 'toggle') return v ? '1' : '0'
  return String(typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)
}

/** Reads `settingText` back. */
export function settingFromText(setting: PixelSetting, text: string): PixelSettingValue | undefined {
  switch (setting.kind) {
    case 'range': return text.trim() === '' ? undefined : soundSetting(setting, Number(text))
    case 'toggle': return text === '1' ? true : text === '0' ? false : undefined
    case 'color': return /^[0-9a-f]{6}$/i.test(text) ? [0, 2, 4].map((i) => parseInt(text.slice(i, i + 2), 16) / 255) as unknown as [number, number, number] : undefined
    default: return soundSetting(setting, text)
  }
}
