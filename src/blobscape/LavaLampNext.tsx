import { byStrength, deviceStarts } from '../shared/device.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { PHONE_STEPPED, overPhone } from './diorama/phoneBudget.ts'
import { LoadingMark } from '../shared/BlobLoader.tsx'
import { Button, Field, Select, Slider, Toggle } from '../shared/ui.tsx'
import { ResetViewButton, useViewGestures, ViewButtons, type DragKind } from './diorama/viewGestures.tsx'
import { TAB_SECTIONS, Workbench } from '../shared/Workbench.tsx'
import { Crumbs, useFocusHeading } from './Shell.tsx'
import { href } from './routes.ts'
import type { Orbit } from '../splat-core/view.ts'
import { DEFAULT_PIXEL_LOOK, PIXEL_STYLES, PixelStage, pixelStyleSettings, pixelView, settingFromText, settingText, styleWith, type PixelPlayer, type PixelScene, type PixelStyleValues, type Vec3 } from '../splat-engine/pixel/index.ts'
import { PIXEL_SIZES, PixelStyleControls, calmScreen, paletteAsked, paletteColors, startingStyle } from './styles/PixelStyleControls.tsx'
import { LAMP_STYLES, type WaxColor } from './lavalamp/lamp.ts'
import { LAMP_COLORS, LampWax, glassPaint, glassRows, lampLamps, waxMelt, type LampCutJob, type WaxShapes } from './lavalamp/pixelLamp.ts'
import type { FromLampWax, ToLampWax } from './lavalamp/pixelWax.worker.ts'
import type { WaxKnobs } from './lavalamp/wax.ts'

/**
 * Lava Lamp on the pixel renderer (the default; the old blob page is `?engine=old`): the base and cap cut crisp, the glass a hollow shell of real glass
 * tinted by the liquid and glowing low over the bulb, and the wax as a melt the stage marches a pixel at a time
 * (pixel/melt.ts): round to the pixel, opaque and lit, warmest in the pool over the bulb, with nothing cut again
 * as it moves. The wax is its own (lavalamp/waxFlow.ts): a few big masses that creep, born as columns out of the pool
 * that neck and pinch off, rising as eggs, resting under the cap and coming down the middle as pears, joining at once
 * where they meet.
 */

declare global {
  interface Window {
    __lavaNext?: {
      ready: boolean
      stage: PixelStage
      /** Draws the moment `seconds` after the page's warm start, the wax moved on by the stage's clock (off screen). */
      frame(seconds: number): void
      /** The wax as last drawn: how many blobs are up and what has happened. */
      wax(): WaxShapes | undefined
      read(): Uint8Array
      /** Picks a wax color by id. */
      color(id: string): void
    }
  }
}

/** Detail: the grid the base, cap and glass are cut on. The wax is marched a pixel at a time at any detail. */
const DETAILS = [
  { id: 'standard', label: 'Standard', spacing: 0.005 },
  { id: 'fine', label: 'Fine', spacing: 0.0035 },
  { id: 'finest', label: 'Finest', spacing: 0.0026 },
] as const
type DetailId = (typeof DETAILS)[number]['id']

/** The dim room it stands in, top and bottom (sRGB 0 to 1). */
const ROOM: [Vec3, Vec3] = [[0.075, 0.07, 0.12], [0.2, 0.15, 0.2]]
/** The room's light: dim, from the upper left, so the lamp's own light counts. */
const ROOM_LIGHT = { sunTurn: 315, sunHeight: 40, sunPower: 0.32, skyLight: 0.32, lamps: 1.2, lampShadow: 1, corners: 0.45 }
/**
 * How much the glass shines: none, since every light here is inside the glass and its glints off the far wall's
 * inside read as faint pink arcs (the room's dim sun gives next to none); and how much the liquid tints what is seen
 * through it, a little less than other glass so the wax keeps its own vivid color.
 */
const GLASS_SHINE = 0, GLASS_TINT = 0.7
/** How long the wax has been warming when the page opens, so blobs are already on their way. */
const WARM = 40
const START: Orbit = { target: [0, 0.74, 0], distance: 2.35, azimuth: 0, elevation: 8 }
/** Styles the lamp leaves out: blocks would make the base cubes and leave the wax and glass smooth beside them. Kept: see the report. */
const WITHOUT: string[] = []

const hex = (c: readonly number[]) => `#${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, '0')).join('')}`

export function LavaLampNext() {
  const h1 = useFocusHeading()
  const params = useMemo(() => new URLSearchParams(typeof location === 'undefined' ? '' : location.search), [])
  const calm = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const coarse = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, [])
  const offscreen = params.get('offscreen') === '1'
  const [colorId, setColorId] = useState(() => LAMP_COLORS.find((c) => c.id === params.get('wax'))?.id ?? LAMP_COLORS[0].id)
  const [baseId, setBaseId] = useState(() => LAMP_STYLES.find((s) => s.id === params.get('base'))?.id ?? LAMP_STYLES[0].id)
  const [knobs, setKnobs] = useState<WaxKnobs>(() => {
    const h = Number(params.get('heat')), p = Number(params.get('pace'))
    return { heat: h >= 0.5 && h <= 1.5 ? h : 1, pace: p >= 0.25 && p <= 3 ? p : 1 }
  })
  const [on, setOn] = useState(params.get('bulb') !== '0')
  const [glass, setGlass] = useState(params.get('glass') !== '0')
  const [stepped, setStepped] = useState(false)
  // where this device opens: its detail, pixel size and block size (shared/device.ts)
  const starts = useMemo(deviceStarts, [])
  const [detail, setDetail] = useState<DetailId>(() => DETAILS.find((d) => d.id === params.get('detail'))?.id ?? byStrength(starts.detail, { high: 'finest', mid: 'fine', low: 'standard' }))
  const [styleId, setStyleId] = useState(() => startingStyle(params.get('style')).id)
  const [styleValues, setStyleValues] = useState<Record<string, PixelStyleValues>>(() => {
    const of = startingStyle(params.get('style')), got: PixelStyleValues = {}
    for (const s of pixelStyleSettings(of)) { const text = params.get(s.at), v = text === null ? undefined : settingFromText(s, text); if (v !== undefined) got[s.at] = v }
    return { [of.id]: got }
  })
  const [size, setSize] = useState(() => { const v = Number(params.get('px')); return PIXEL_SIZES.includes(v) ? v : starts.px })
  const [motion, setMotion] = useState(0)
  const [theme, setTheme] = useState(() => paletteAsked(params.get('palette')))
  const [themeBy, setThemeBy] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [drag, setDrag] = useState<DragKind>('turn')
  const [playing, setPlaying] = useState(!offscreen && !calm)
  const [cutting, setCutting] = useState(true)
  const [cut, setCut] = useState<{ scene: PixelScene; key: string }>()
  const [failed, setFailed] = useState<string>()
  const [note, setNote] = useState('')
  const [line, setLine] = useState('')
  const [seconds, setSeconds] = useState(0)
  const color = LAMP_COLORS.find((c) => c.id === colorId)!
  const base = LAMP_STYLES.find((s) => s.id === baseId)!

  const canvas = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<PixelStage | undefined>(undefined)
  /** The newest wax from the worker (or the page's own off screen), and the one last handed to the stage. */
  const latest = useRef<(WaxShapes & { clock: number }) | undefined>(undefined)
  const shown = useRef<WaxShapes | undefined>(undefined)
  const local = useRef<LampWax | undefined>(undefined)
  const worker = useRef<Worker | undefined>(undefined)
  const now = useRef({ color, base, knobs, on })
  now.current = { color, base, knobs, on }

  // the address keeps what is on show
  useEffect(() => {
    const url = new URL(location.href), put = (k: string, v: string | undefined) => { if (v) url.searchParams.set(k, v); else url.searchParams.delete(k) }
    put('wax', colorId); put('base', baseId)
    put('heat', knobs.heat !== 1 ? String(knobs.heat) : undefined); put('pace', knobs.pace !== 1 ? String(knobs.pace) : undefined)
    put('bulb', on ? undefined : '0'); put('glass', glass ? undefined : '0')
    put('style', styleId === PIXEL_STYLES[0].id ? undefined : styleId); put('palette', theme === 'none' ? undefined : theme)
    put('px', size === 2 ? undefined : String(size))
    for (const k of [...url.searchParams.keys()]) if (k.startsWith('look.') || k.startsWith('light.')) url.searchParams.delete(k)
    const mine = styleValues[styleId] ?? {}
    for (const s of pixelStyleSettings(startingStyle(styleId))) if (mine[s.at] !== undefined) url.searchParams.set(s.at, settingText(s, mine[s.at]))
    history.replaceState(null, '', url)
  }, [colorId, baseId, knobs, on, glass, styleId, theme, styleValues, size])

  // the stage
  useEffect(() => {
    let st: PixelStage
    try { st = stage.current = new PixelStage(canvas.current!) } catch (e) { setFailed((e as Error).message); return }
    st.onFrame = (info) => setNote(`${info.surfels.toLocaleString('en-US')} surfels and the wax marched a pixel at a time${info.fps ? `, ${info.fps.toFixed(0)} frames a second` : ''}`)
    st.onError = (message) => setFailed(message)
    const seen = new ResizeObserver(() => st.invalidate())
    seen.observe(box.current!)
    return () => { seen.disconnect(); st.dispose(); stage.current = undefined; delete window.__lavaNext }
  }, [])

  // The base, cap and glass, cut in a worker (lavalamp/pixelLamp.worker.ts) a few seconds at fine detail; a new
  // color only repaints the glass, never cuts it again
  const cutKey = `${baseId}|${detail}`
  useEffect(() => {
    setCutting(true)
    setSeconds(0)
    const w = new Worker(new URL('./lavalamp/pixelLamp.worker.ts', import.meta.url), { type: 'module' })
    const began = performance.now()
    const clock = setInterval(() => setSeconds(Math.round((performance.now() - began) / 1000)), 1000)
    const stop = () => { clearInterval(clock); setCutting(false) }
    w.onerror = (e) => { stop(); setFailed(`the cut stopped (${e.message || 'no reason given'}). This device may not have the memory for this detail: try a lower one`) }
    w.onmessage = (ev: MessageEvent<{ id: number; scene: PixelScene } | { id: number; error: string }>) => {
      const m = ev.data
      stop()
      if ('error' in m) { setFailed(m.error); return }
      // more discs than a phone is handed (diorama/phoneBudget.ts): never sent to the card, the next detail down is cut
      const at = DETAILS.findIndex((d) => d.id === detail)
      if (coarse && overPhone(m.scene.count) && at > 0) { setStepped(true); setDetail(DETAILS[at - 1].id); return }
      setCut({ scene: m.scene, key: cutKey })
      setFailed(undefined)
    }
    w.postMessage({ id: 0, base: baseId, liquid: now.current.color.liquid, spacing: DETAILS.find((d) => d.id === detail)!.spacing } satisfies LampCutJob)
    return () => { clearInterval(clock); w.terminate() }
  }, [cutKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // the wax: in a worker on the wall clock, or off screen run here on the stage's clock so a moment drawn twice is the same
  useEffect(() => {
    if (offscreen) {
      local.current = new LampWax(7, now.current.knobs, WARM)
      latest.current = { ...local.current.shapes(0), clock: 0 }
      return () => { local.current = undefined }
    }
    const w = new Worker(new URL('./lavalamp/pixelWax.worker.ts', import.meta.url), { type: 'module' })
    const id = Math.floor(Math.random() * 1e9)
    w.onmessage = (e: MessageEvent<FromLampWax>) => { if (e.data.id === id) { latest.current = e.data; stage.current?.invalidate() } }
    w.postMessage({ type: 'start', id, seed: 7, knobs: now.current.knobs, warm: WARM } satisfies ToLampWax)
    worker.current = w
    return () => { w.terminate(); worker.current = undefined }
  }, [offscreen])
  useEffect(() => { worker.current?.postMessage({ type: 'set', knobs } satisfies ToLampWax); if (local.current) local.current.wax.knobs = { ...knobs } }, [knobs])
  useEffect(() => { worker.current?.postMessage({ type: 'play', playing } satisfies ToLampWax) }, [playing])

  // what plays the lamp: the newest wax handed to the stage as a melt, and the lamps (the bulb, and the hottest blobs)
  const glassOf = useRef<ReturnType<typeof glassRows> | undefined>(undefined)
  useEffect(() => {
    const st = stage.current
    if (!st || !cut) return
    const melt = (f: WaxShapes & { clock: number }, c: WaxColor) => st.setMelt(waxMelt(f, c, f.clock))
    const player: PixelPlayer = {
      loop: 1e6,
      sky: ROOM,
      view: pixelView(START),
      pose: () => {
        const f = latest.current
        if (f && f !== shown.current) { shown.current = f; melt(f, now.current.color) }
      },
      lights: () => { const n = now.current; return lampLamps(n.base, n.knobs.heat, n.on, latest.current, n.color) },
    }
    const fresh = !window.__lavaNext
    try { st.setScene(cut.scene, player, !fresh) } catch (e) { setFailed((e as Error).message); return }
    glassOf.current = glassRows(cut.scene)
    paintGlass()
    if (fresh) setZoom(1)
    if (offscreen) st.frame(0)
    window.__lavaNext = {
      ready: true, stage: st, read: () => st.read(), wax: () => latest.current,
      color: (id) => { if (LAMP_COLORS.some((c) => c.id === id)) setColorId(id) },
      frame: (s) => {
        const run = local.current
        if (run) {
          // the wax cuts a long gap short, so a jump ahead goes in steps
          for (let gap = s - (run.wax.time - WARM) / run.wax.knobs.pace; gap > 1e-6; gap -= 0.5) run.advance(Math.min(gap, 0.5))
          latest.current = { ...run.shapes(s), clock: s }
        }
        st.frame(s)
      },
    }
  }, [cut, offscreen]) // eslint-disable-line react-hooks/exhaustive-deps

  // the glass: the liquid's tint, glowing low over the bulb by its heat; a new color repaints it and the wax as they stand
  const paintGlass = () => {
    const st = stage.current, g = glassOf.current
    if (!st || !g || !g.rows.length) return
    const n = now.current, p = glassPaint(g.height, n.color.liquid, n.on ? 0.6 + 0.4 * n.knobs.heat : 0)
    st.recolorSurfels(g.rows, p.colors, p.glow)
  }
  useEffect(() => {
    paintGlass()
    const st = stage.current, f = latest.current
    if (st && f) st.setMelt(waxMelt(f, color, f.clock))
    if (offscreen && cut) st?.frame(st.time)
    else st?.invalidate()
  }, [colorId, on, knobs]) // eslint-disable-line react-hooks/exhaustive-deps

  // the style and the finish, with the room's dim light laid under the style's own; the glass shown or not
  const plain = startingStyle(styleId), mine = styleValues[styleId]
  const style = useMemo(() => styleWith(plain, mine), [plain, mine])
  useEffect(() => {
    const st = stage.current
    if (!st) return
    st.setStyle(style)
    if (style.light !== null) st.setLight({ ...ROOM_LIGHT, ...style.light })
    st.setLook(motion ? { size, hold: motion } : { size })
    st.setLook({ glass: glass ? { ...DEFAULT_PIXEL_LOOK.glass, shine: GLASS_SHINE, tint: GLASS_TINT } : undefined })
    if (calm) st.setLook({ hold: 0, screen: calmScreen(style) })
    if (offscreen && cut) st.frame(st.time)
  }, [style, size, motion, cut, glass]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { stage.current?.setPalette(paletteColors(theme), themeBy) }, [theme, themeBy])
  useEffect(() => { stage.current?.setView({ zoom }); if (offscreen && cut) stage.current?.frame(stage.current.time) }, [zoom, cut]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!offscreen) { if (playing) stage.current?.play(); else stage.current?.pause() } }, [playing, cut, offscreen])

  // the status line: what the wax is doing
  useEffect(() => {
    const say = () => {
      const f = latest.current
      if (!f) return
      setLine(`${f.blobs === 0 ? 'No wax is up' : f.blobs === 1 ? 'One blob is up' : `${f.blobs} blobs are up`}; ${f.events.buds} risen, ${f.events.joins} joined (${f.events.parts} parted again), ${f.events.landed} sunk back so far.`)
    }
    say()
    const id = setInterval(say, 1000)
    return () => clearInterval(id)
  }, [cut])

  const reset = () => { stage.current?.setView({ target: [...START.target] as Vec3, azimuth: START.azimuth, elevation: START.elevation }); setZoom(1) }
  const { zoomBy, handlers } = useViewGestures(stage, box, { zoom, setZoom, drag })
  const waiting = cutting || !cut
  return (
    <div className="pb-4">
      <Crumbs here="Lava Lamp" parent={{ label: 'Experiments', href: href({ page: 'experiments' }) }} />
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2 pt-4 pb-6">
        <h1 ref={h1} tabIndex={-1} className="font-display text-4xl outline-none sm:text-5xl">Lava Lamp</h1>
        <p className="max-w-xl text-lg text-ink-muted">
          Wax warms on the bottom of the glass until a column of it swells up, necks and pinches off, and the head rises.
          Under the cap it cools, then comes down the middle and runs back in, joining whatever it meets on the way. This is the new renderer, still being built; the page you know is{' '}
          <a href="/experiments/lava-lamp/" className="underline decoration-rule underline-offset-2 hover:text-accent">here</a>.
        </p>
      </header>
      <Workbench
        viewLabel="The lava lamp"
        view={
          <div ref={box} data-testid="lava-next-view" className="absolute inset-0 touch-none overflow-hidden" style={{ cursor: 'grab', background: hex(ROOM[1]) }} {...handlers} onContextMenu={(e) => e.preventDefault()}>
            <canvas ref={canvas} className="absolute block max-w-none" style={{ imageRendering: 'pixelated' }} role="img"
              aria-label={`A lava lamp, ${color.label.toLowerCase()} wax on a ${base.label.toLowerCase()} base. Drag to turn it, scroll or pinch to zoom.`} />
            <ResetViewButton onClick={reset} testId="lava-next-reset" />
            {failed && <p role="alert" className="absolute inset-x-3 top-3 rounded-lg bg-paper/90 px-3 py-2 text-sm text-ink" data-testid="lava-next-failed">Could not draw the lamp: {failed}. <button type="button" className="underline" onClick={() => location.reload()}>Load the page again</button></p>}
            {waiting && !failed && <LoadingMark testid="lava-next-loading" />}
          </div>
        }
        status={<>
          <span role="status" data-testid="lava-next-status">{failed ? `Could not draw: ${failed}` : waiting ? `Making the lamp…${seconds ? ` ${seconds} s` : ''}` : line || 'Warming up…'}</span>
          <span>{note}</span>
        </>}
        tabsLabel="Options"
        tabs={[
          {
            id: 'lamp', label: 'Lamp', content: (
              <div className={TAB_SECTIONS}>
                <div className="grid gap-3">
                  <Field label="Wax and liquid">
                    <Select testId="lava-next-colors" value={colorId} onChange={setColorId} options={LAMP_COLORS.map((c) => ({ id: c.id, label: c.label }))} />
                  </Field>
                  <Field label="Base and cap">
                    <Select testId="lava-next-bases" value={baseId} onChange={setBaseId} options={LAMP_STYLES.map((s) => ({ id: s.id, label: s.label }))} />
                  </Field>
                </div>
                <div className="space-y-2">
                  <Toggle label="Bulb on" checked={on} onChange={setOn} />
                  <Toggle label="Glass" checked={glass} onChange={setGlass} />
                  <p className="text-xs text-ink-faint">With the bulb off the wax still moves, for a while, as a lamp's does once it is warm.</p>
                </div>
              </div>
            ),
          },
          {
            id: 'wax', label: 'Wax', content: (
              <div className={TAB_SECTIONS}>
                <div>
                  <Slider label="Bulb heat" min={0.5} max={1.5} step={0.05} value={knobs.heat} onChange={(v) => setKnobs((k) => ({ ...k, heat: v }))} format={(v) => `${Math.round(v * 100)}%`} />
                  <p className="mt-1.5 text-xs text-ink-faint">Hotter, the pool buds sooner and blobs stay up longer before they cool enough to sink.</p>
                </div>
                <Slider label="Speed" min={0.25} max={3} step={0.25} value={knobs.pace} onChange={(v) => setKnobs((k) => ({ ...k, pace: v }))} format={(v) => `${v}×`} />
                <div className="flex flex-wrap gap-1.5">
                  <Button small disabled={calm && !playing} onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</Button>
                </div>
                {calm && <p className="text-xs text-ink-faint">Your device asks for less motion, so the lamp starts paused.</p>}
              </div>
            ),
          },
          {
            id: 'style', label: 'Style', content: (
              <div className={TAB_SECTIONS}>
                <PixelStyleControls prefix="lava-next" styleId={styleId} onStyle={setStyleId} values={styleValues} onValues={setStyleValues} size={size} onSize={setSize}
                  palette={theme} onPalette={setTheme} strength={themeBy} onStrength={setThemeBy} motion={motion} onMotion={setMotion} calm={calm} without={WITHOUT} />
              </div>
            ),
          },
          {
            id: 'view', label: 'View', content: (
              <div className={TAB_SECTIONS}>
                <ViewButtons stage={stage} zoomBy={zoomBy} reset={reset} drag={drag} onDrag={setDrag} />
                <Field label="Detail">
                  <Select testId="lava-next-detail" value={detail} onChange={(v) => { setStepped(false); setDetail(v as DetailId) }} options={DETAILS.map((d) => ({ id: d.id, label: d.label }))} />
                  {stepped && <p className="mt-1.5 text-xs text-ink-faint" data-testid="lava-next-detail-held">{PHONE_STEPPED}</p>}
                  <p className="mt-1.5 text-xs text-ink-faint">How finely the base, cap and glass are cut. The wax is worked out a pixel at a time at any detail.</p>
                </Field>
              </div>
            ),
          },
        ]}
      />
    </div>
  )
}
