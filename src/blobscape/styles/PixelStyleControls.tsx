import { Button, Field, Select, Slider, Toggle } from '../../shared/ui.tsx'
import { PALETTES } from '../diorama/scene.ts'
import { deviceStarts } from '../../shared/device.ts'
import { pixelSettingStart, pixelStyle, pixelStyleSettings, type PixelSetting, type PixelSettingValue, type PixelStyle, type PixelStyleValues } from '../../splat-engine/pixel/index.ts'

/**
 * The Style tab of the pages on the new pixel renderer (the new Diorama and the new Scene Creator), written once so the
 * two cannot drift apart: Drawn as (the styles in named groups), the style's words, Pixel size, Motion, the style's own
 * settings from the engine's list of them (`pixelStyleSettings`), Back to how it starts, and a palette laid on as a
 * grade with its strength. It holds nothing of its own: a page keeps the values and lays them on its stage
 * (`styleWith`, `setLook({ size, hold })`, `setPalette`, `calmScreen` under reduced motion).
 */

/** The styles in the order the tab lists them, under a heading each. */
export const PIXEL_STYLE_GROUPS: { label: string; ids: string[] }[] = [
  { label: 'Pixel art', ids: ['pixel', 'blocks', 'inked', 'crt', 'glitch', 'unstyled'] },
  { label: 'Drawn and painted', ids: ['cel', 'cutout', 'oil', 'gouache', 'watercolor', 'inkwash', 'pencil', 'colorpencil', 'charcoal', 'chalk'] },
  { label: 'Printed', ids: ['engraving', 'woodcut', 'stipple', 'linocut', 'linocut2', 'halftone', 'newsprint', 'riso', 'blueprint'] },
  { label: 'Made of things', ids: ['text', 'words', 'typewriter', 'braille', 'boxart', 'mosaic', 'knit', 'crossstitch'] },
  { label: 'Seen through something', ids: ['glass', 'neon', 'thermal', 'anaglyph'] },
]
/** Frames a second a scene may be held on, as stop motion; 0 is smooth. */
export const MOTIONS = [0, 12, 8, 6]
/** The pixel sizes offered. */
export const PIXEL_SIZES = [1, 2, 3, 4]

const started = new Map<string, PixelStyle>()
/**
 * A style as it starts on this device: the engine's style (`pixelStyle`) with Blocks' block size the device's own
 * (device.ts `deviceStarts`), so the pages, Back to how it starts and the address all agree on where it starts. The
 * same object each time for one id, so a page's memos hold.
 */
export function startingStyle(id: string | null | undefined): PixelStyle {
  const s = pixelStyle(id), had = started.get(s.id)
  if (had) return had
  const blocks = s.look?.blocks
  const out = blocks ? { ...s, look: { ...s.look, blocks: { ...blocks, size: deviceStarts().blocks } } } : s
  started.set(s.id, out)
  return out
}

/** A palette's colors by its id, for `PixelStage.setPalette` (nothing for Full color or an id not known). */
export const paletteColors = (id: string): [number, number, number][] | undefined => PALETTES.find((x) => x.id === id)?.colors as [number, number, number][] | undefined
/** A palette id that is one of `PALETTES`, else Full color. */
export const paletteAsked = (id: string | null | undefined): string => PALETTES.find((x) => x.id === id)?.id ?? 'none'

/** A style's screen with what moves of itself held still, for a device that asks for less motion. */
export function calmScreen(style: PixelStyle): NonNullable<PixelStyle['look']>['screen'] {
  const s = style.look?.screen
  return s?.kind === 'crt' ? { ...s, wobble: 0, noise: 0 } : s?.kind === 'glitch' ? { ...s, bursts: 0 } : s?.kind === 'neon' ? { ...s, pace: 0 } : s
}

export interface PixelStyleControlsProps {
  /** Starts each `data-testid`: `<prefix>-styles`, `-size`, `-motion`, `-settings`, `-palette`, `-palette-strength`. */
  prefix: string
  styleId: string
  onStyle: (id: string) => void
  /** What the visitor has changed in each style, by style id and then by the setting's place in it. */
  values: Record<string, PixelStyleValues>
  onValues: (next: Record<string, PixelStyleValues>) => void
  size: number
  onSize: (size: number) => void
  palette: string
  onPalette: (id: string) => void
  strength: number
  onStrength: (v: number) => void
  motion: number
  onMotion: (fps: number) => void
  /** The device asks for less motion: Motion is held at Smooth. */
  calm: boolean
  /** Styles this page cannot draw, left out of Drawn as (Forest Walk's forest has too many bones for Blocks). */
  without?: readonly string[]
}

const pct = (v: number) => `${Math.round(v * 100)}%`

export function PixelStyleControls(p: PixelStyleControlsProps) {
  const plain = startingStyle(p.styleId), mine = p.values[p.styleId]
  const setOne = (at: string, v: PixelSettingValue) => p.onValues({ ...p.values, [p.styleId]: { ...p.values[p.styleId], [at]: v } })
  const groups = PIXEL_STYLE_GROUPS.map((g) => ({
    label: g.label,
    options: g.ids.map((id) => pixelStyle(id)).filter((x, i) => x.id === g.ids[i] && !p.without?.includes(x.id)).map((x) => ({ id: x.id, label: x.label })),
  })).filter((g) => g.options.length)
  return (
    <>
      <div className="grid gap-3">
        <Field label="Drawn as">
          <Select testId={`${p.prefix}-styles`} value={p.styleId} onChange={p.onStyle} options={groups} />
        </Field>
        <p className="text-xs text-ink-faint">{plain.about}</p>
        <Field label="Pixel size">
          <Select testId={`${p.prefix}-size`} value={String(p.size)} onChange={(v) => p.onSize(Number(v))} options={PIXEL_SIZES.map((v) => ({ id: String(v), label: `${v}×` }))} />
        </Field>
        <div className="grid gap-1.5">
          <Field label="Motion">
            <Select testId={`${p.prefix}-motion`} disabled={p.calm} value={String(p.calm ? 0 : p.motion)} onChange={(v) => p.onMotion(Number(v))} options={MOTIONS.map((m) => ({ id: String(m), label: m ? `Stop motion, ${m} frames a second` : 'Smooth' }))} />
          </Field>
          <p className="text-xs text-ink-faint">{p.calm ? 'Your device asks for less motion.' : 'Stop motion holds the scene on a few frames a second, in any style.'}</p>
        </div>
      </div>
      <div className="grid gap-2" data-testid={`${p.prefix}-settings`}>
        {pixelStyleSettings(plain).map((s) => <SettingControl key={`${p.styleId} ${s.at}`} setting={s} value={mine?.[s.at] ?? pixelSettingStart(plain, s)} onChange={(v) => setOne(s.at, v)} />)}
        {mine && Object.keys(mine).length > 0 && <div><Button small onClick={() => p.onValues({ ...p.values, [p.styleId]: {} })}>Back to how {plain.label} starts</Button></div>}
      </div>
      <div className="grid gap-2">
        <Field label="Palette">
          <Select testId={`${p.prefix}-palette`} value={p.palette} onChange={p.onPalette} options={[{ id: 'none', label: 'Full color' }, ...PALETTES.filter((x) => x.id !== 'none' && x.colors.length).map((x) => ({ id: x.id, label: x.label }))]} />
        </Field>
        {p.palette !== 'none' && <Slider label="Palette strength" value={p.strength} min={0} max={1} step={0.05} onChange={p.onStrength} format={pct} hint="A palette colors the picture without limiting its steps." />}
      </div>
    </>
  )
}

const hexOf = (c: readonly number[]) => `#${c.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join('')}`

/** One of a style's own settings, drawn from the engine's list of them. */
export function SettingControl({ setting: s, value, onChange }: { setting: PixelSetting; value: PixelSettingValue; onChange: (v: PixelSettingValue) => void }) {
  switch (s.kind) {
    case 'range': {
      const format = (v: number) => (s.unit === 'share' ? `${Math.round(v * 100)}%` : s.unit === 'px' ? `${v} px` : s.unit === 'degrees' ? `${v}°` : String(v))
      return <Slider label={s.label} value={value as number} min={s.min} max={s.max} step={s.step} onChange={onChange} format={format} hint={s.hint} />
    }
    case 'toggle': return <Toggle label={s.label} checked={value as boolean} onChange={onChange} />
    case 'choice': return <Field label={s.label}><Select value={String(value)} onChange={onChange} options={s.options.map((o) => ({ id: o.id, label: o.label }))} /></Field>
    case 'color': return (
      <label className="flex items-center justify-between gap-3 text-sm">
        <span>{s.label}</span>
        <input type="color" className="h-8 w-12 cursor-pointer rounded border border-rule bg-paper" value={hexOf(value as readonly number[])} onChange={(e) => onChange([1, 3, 5].map((i) => parseInt(e.target.value.slice(i, i + 2), 16) / 255) as unknown as [number, number, number])} />
      </label>
    )
    case 'text': return <Field label={s.label}><input type="text" maxLength={s.most} className="w-full rounded border border-rule bg-paper px-2 py-1 text-sm" value={value as string} onChange={(e) => onChange(e.target.value)} /></Field>
  }
}
