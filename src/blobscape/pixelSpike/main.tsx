/**
 * The pixel renderer's test page (`/dev/pixel-spike/`; dev server and preview deploys only, never the site). It began as
 * the sharpness spike (Matt, 2026-12-01) and is now a page of controls over the engine's public API
 * (`splat-engine/pixel/index.ts`): a worker calls `cutPixelScene`, and everything on the page is a setting handed to a
 * `PixelStage`. Nothing here reaches the renderer's own files. Today's Diorama pixel art can be mounted beside it.
 */
import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import '../../shared/theme.css'
import { Chip, Slider, Toggle } from '../../shared/ui.tsx'
import { LoadingMark } from '../../shared/BlobLoader.tsx'
import { DIORAMAS } from '../diorama/scenes.ts'
import { SPIKE_SCENES } from './scenes.ts'
import { SCENE_DETAIL } from '../../splat-engine/styles/detail.ts'
import { PixelDiorama } from '../PixelDiorama.tsx'
import { DEFAULT_LIGHT, DEFAULT_LOOK, ENGRAVINGS, PIXEL_STYLES, PixelStage, pixelStyle, type IsoView, type PixelPlayer, type Vec3 } from '../../splat-engine/pixel/index.ts'
import { PALETTES } from '../diorama/scene.ts'
import type { SpikeCut, SpikeJob } from './cut.worker.ts'

declare global {
  interface Window {
    __spike?: { ready: boolean; count: number; art: [number, number]; view: IsoView; shift: [number, number]; set(v: Partial<IsoView>): void; pan(across: number, up: number): void; read(): Uint8Array; draw(t?: number): void; water(seconds: number, drops?: number): void }
  }
}

const params = new URLSearchParams(location.search)
// Diorama reads its scene and style from the address, as on its own page
if (!params.has('scene')) { params.set('scene', 'living-room'); params.set('style', 'pixel'); history.replaceState(null, '', `?${params}`) }
/** A scene only the spike draws (scenes.ts): today's Diorama has nothing to show beside it. */
const OWN = SPIKE_SCENES.find((d) => d.id === params.get('scene'))
const SCENE = OWN ?? DIORAMAS.find((d) => d.id === params.get('scene')) ?? DIORAMAS.find((d) => d.id === 'living-room')!
const OFFSCREEN = params.get('offscreen') === '1'
const FINEST = SCENE_DETAIL[SCENE_DETAIL.length - 1].spacing
/** How many times finer than Finest the cut is, each way. */
const DENSITIES = [1, 2, 3, 4]
const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 3, 4]
/** About how long each detail's cut of the cabin room took on a desktop, in seconds: what the waiting line measures against. */
const EXPECTED: Record<number, number> = { 1: 3, 2: 13, 3: 32, 4: 80 }
/** A cut this many times over its expected time has most likely been stopped by the device for want of memory. */
const OVERDUE = 5
/** Half the field of view Diorama's camera has, so the spike starts framed as Diorama does. */
const HALF_FOV = (20 * Math.PI) / 180
const num = (name: string, start: number) => { const v = Number(params.get(name)); return params.has(name) && Number.isFinite(v) ? v : start }
/** The scene's own sun as a turn round the upright and a height, in degrees. */
const SUN = (() => { const [x, y, z] = SCENE.sun ?? [-0.45, 0.75, 0.5]; return { turn: ((Math.atan2(x, z) * 180) / Math.PI + 360) % 360, height: (Math.asin(y / Math.hypot(x, y, z)) * 180) / Math.PI } })()
/** The share of its light the scene's description gives to the sky (the rest is the sun's); the page starts no higher than 45%, since a room lit mostly from all round shows little of its shadows. */
const SHADE = SCENE.shade ?? 0.35
const srgb = (c: readonly number[]): Vec3 => (Math.max(c[0], c[1], c[2]) > 1 ? [c[0] / 255, c[1] / 255, c[2] / 255] : [c[0], c[1], c[2]])
const START = SCENE.views[0].orbit
/** The Diorama scene as the engine's stage plays it: its pose, its lamps, its sky, and its starting view as an orthographic one. */
const PLAYER: PixelPlayer = {
  loop: SCENE.loop,
  pose: (sk, t) => SCENE.pose(sk, t),
  cutAway: SCENE.cutAway ? (sk, eye) => SCENE.cutAway!(sk, eye) : undefined,
  lights: (t) => SCENE.lights(t),
  sky: [srgb(SCENE.sky[0]), srgb(SCENE.sky[1])],
  view: { target: [...START.target] as Vec3, azimuth: num('azimuth', START.azimuth), elevation: num('elevation', START.elevation), distance: START.distance, height: 2 * START.distance * Math.tan(HALF_FOV) },
}

/** What the page says while a cut is on its way: which one, how long so far, and what to do when it is long overdue. */
function waiting(c: { density: number; seconds: number }): string {
  const about = EXPECTED[c.density] ?? 30
  const what = c.density === 1 ? 'at Finest' : `${c.density}× finer than Finest`
  if (c.seconds > about * OVERDUE) return `Still cutting ${what} after ${c.seconds} s. That is far longer than it should take: this device has probably run out of memory for it. Pick a lower detail.`
  return `Cutting the scene ${what}: ${c.seconds} s so far (about ${about} s on a desktop, longer on a phone)`
}

function Spike() {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [density, setDensity] = useState(() => num('density', typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches ? 1 : 2))
  const [size, setSize] = useState(() => num('px', 2))
  const [zoom, setZoom] = useState(() => num('zoom', 1))
  const [levels, setLevels] = useState(() => num('levels', 32))
  const [dither, setDither] = useState(() => num('dither', 0.5))
  const [reach, setReach] = useState(() => num('reach', 1.4))
  const [drag, setDrag] = useState<'pan' | 'turn'>('pan')
  // step 2: the view lights the scene itself (cut with no light in it), or draws the cut's baked light as step 1 did
  const [live, setLive] = useState(() => params.get('light') !== 'baked')
  const [sunTurn, setSunTurn] = useState(() => num('sun', Math.round(SUN.turn)))
  const [sunHeight, setSunHeight] = useState(() => num('sunheight', Math.round(SUN.height)))
  const [sunPower, setSunPower] = useState(() => num('sunpower', 1))
  const [shadows, setShadows] = useState(() => num('shadows', 1))
  const [lamps, setLamps] = useState(() => num('lamps', 0.6))
  const [lampShadow, setLampShadow] = useState(() => num('lampshadow', 1))
  const [corners, setCorners] = useState(() => num('corners', 0.6))
  const [lines, setLines] = useState(() => num('lines', 0))
  const [creases, setCreases] = useState(() => num('creases', 0))
  const [partLines, setPartLines] = useState(() => num('partlines', 0))
  const [shadowLines, setShadowLines] = useState(() => num('shadowlines', 0))
  const [inked, setInked] = useState(() => params.get('ink') === '1')
  const [flat, setFlat] = useState(() => params.get('flat') === '1')
  const [stepDither, setStepDither] = useState(() => num('stepdither', 0.5))
  const [cutout, setCutout] = useState(DEFAULT_LOOK.cutout)
  const [engraving, setEngraving] = useState(DEFAULT_LOOK.engraving)
  const [strokes, setStrokes] = useState(DEFAULT_LOOK.strokes)
  const [screen, setScreen] = useState(DEFAULT_LOOK.screen)
  const [clay, setClay] = useState(DEFAULT_LOOK.clay)
  const [hold, setHold] = useState(DEFAULT_LOOK.hold)
  const [styleId, setStyleId] = useState(() => pixelStyle(params.get('look')).id)
  /** A style is settings: picking one lays its light and finish over the stage's own, through the same controls as below. */
  const pickStyle = (id: string) => {
    const st = pixelStyle(id), l = { ...DEFAULT_LIGHT, ...(st.light ?? {}) }, k = { ...DEFAULT_LOOK, ...st.look }
    setStyleId(st.id)
    setSteps(l.steps); setStepDither(l.stepDither); setCorners(l.corners); setShift(l.shift); setLampShadow(l.lampShadow)
    setCutout(k.cutout); setEngraving(k.engraving); setStrokes(k.strokes); setScreen(k.screen); setClay(k.clay); setHold(k.hold); setSunPower(l.sunPower); setSkyLight(st.light?.skyLight ?? Math.min(SHADE, 0.45)); setShadows(l.shadows); setLamps(l.lamps); setShafts(l.beams)
    setFlat(k.flat); setDither(k.dither); setLevels(k.levels); setHalo(k.halo)
    setLines(k.lines.outline); setCreases(k.lines.creases); setPartLines(k.lines.parts); setShadowLines(k.lines.shadows); setInked(!!k.lines.ink)
  }
  // a style named in the address is put on as the page starts
  useEffect(() => { if (params.get('look')) pickStyle(params.get('look')!) }, [])
  const [halo, setHalo] = useState(() => num('halo', 0.8))
  const [steps, setSteps] = useState(() => num('steps', 0))
  const [shift, setShift] = useState(() => num('shift', 0.5))
  const [ramps, setRamps] = useState(() => num('ramps', 1))
  const [theme, setTheme] = useState(() => params.get('theme') ?? 'none')
  const [themeBy, setThemeBy] = useState(() => num('themeby', 1))
  const [shafts, setShafts] = useState(() => num('shafts', 1))
  const [mist, setMist] = useState(() => num('mist', 0))
  const [mistTop, setMistTop] = useState(() => num('misttop', 0.25))
  const [hasWindows, setHasWindows] = useState(false)
  const [falling, setFalling] = useState<'none' | 'rain' | 'snow'>(() => (params.get('falling') === 'rain' || params.get('falling') === 'snow' ? (params.get('falling') as 'rain' | 'snow') : 'none'))
  const [fallBy, setFallBy] = useState(() => num('fallby', 0.5))
  const [wind, setWind] = useState(() => num('wind', 0.15))
  const [refract, setRefract] = useState(() => num('refract', 0.5))
  const [murk, setMurk] = useState(() => num('murk', 4))
  const [mirror, setMirror] = useState(() => num('mirror', 2))
  const [foam, setFoam] = useState(() => num('foam', 0.012))
  const [caustics, setCaustics] = useState(() => num('caustics', 1.5))
  const [pond, setPond] = useState<{ waves: boolean }>()
  const [bend, setBend] = useState(() => num('bend', 2))
  const [glassTint, setGlassTint] = useState(() => num('glasstint', 1))
  const [shine, setShine] = useState(() => num('shine', 1))
  const [rim, setRim] = useState(() => num('rim', 0.6))
  const [panes, setPanes] = useState(0)
  const [perPixel, setPerPixel] = useState(() => params.get('paint') !== 'surfel')
  const [paints, setPaints] = useState(0)
  const [skyLight, setSkyLight] = useState(() => num('skylight', Math.min(SHADE, 0.45)))
  const [playing, setPlaying] = useState(!OFFSCREEN)
  const [note, setNote] = useState('Starting…')
  const [failed, setFailed] = useState<string>()
  // the cut being waited for: its detail and how long so far, counted up each second so the page is seen to be working
  const [cutting, setCutting] = useState<{ density: number; seconds: number }>()
  const [facing, setFacing] = useState({ azimuth: PLAYER.view.azimuth, elevation: PLAYER.view.elevation })
  const stage = useRef<PixelStage | undefined>(undefined)
  const dragRef = useRef(drag)
  dragRef.current = drag
  // the light of the cut on show: a cut made for the other kind of light waits to be replaced
  const cutLive = useRef(live)
  const cut = useRef<{ count: number; seconds: number } | undefined>(undefined)
  const faced = () => { const v = stage.current?.view; if (v) setFacing({ azimuth: v.azimuth, elevation: v.elevation }) }

  // the stage: everything below is settings handed to the engine's public API
  useEffect(() => {
    let st: PixelStage
    try { st = stage.current = new PixelStage(canvas.current!) } catch (e) { setFailed((e as Error).message); return }
    st.onError = (message) => setFailed(message)
    st.onFrame = (info) => {
      if (cut.current) setNote(`${cut.current.count.toLocaleString('en-US')} surfels (cut in ${cut.current.seconds.toFixed(1)} s), art ${info.art[0] - 2} × ${info.art[1] - 2}${info.fps ? `, ${info.fps.toFixed(0)} frames a second` : ''}`)
      if (window.__spike) Object.assign(window.__spike, { art: info.art, shift: info.shift, view: { ...st.view, unit: info.unit } })
    }
    const sync = () => { const info = st.info; if (window.__spike) Object.assign(window.__spike, { art: info.art, shift: info.shift, view: { ...st.view, unit: info.unit } }) }
    window.__spike = {
      ready: false, count: 0, art: [0, 0], view: { target: [0, 0, 0], azimuth: 0, elevation: 0, unit: 1 }, shift: [0, 0],
      set: (p) => { st.setView(p); faced() },
      pan: (across, up) => { const px = st.info.unit ? Math.max(1, Math.round(sizeRef.current * devicePixelRatio)) / devicePixelRatio : 1; st.pan(-across * px, up * px) },
      read: () => st.read(),
      draw: (t) => { st.frame(t ?? 0); sync() },
      water: (seconds, n = 0) => st.stepWater(seconds, n),
    }
    const seen = new ResizeObserver(() => st.invalidate())
    seen.observe(box.current!)
    return () => { seen.disconnect(); st.dispose(); stage.current = undefined }
  }, [])
  const sizeRef = useRef(size)
  const zoomRef = useRef(zoom)
  zoomRef.current = zoom
  sizeRef.current = size

  useEffect(() => { if (!OFFSCREEN) { if (playing) stage.current?.play(); else stage.current?.pause() } }, [playing])
  useEffect(() => { stage.current?.setView({ zoom }) }, [zoom])
  useEffect(() => {
    stage.current?.setLook({ size, paint: perPixel, flat, cutout, engraving, strokes, screen, clay, hold, levels, dither, reach, lines: { outline: lines, creases, parts: partLines, shadows: shadowLines, ink: inked ? [0.08, 0.07, 0.1] : undefined }, halo, water: { refract, murk, mirror, foam, caustics }, glass: { bend, tint: glassTint, shine, rim }, weather: falling === 'none' ? undefined : { kind: falling, amount: fallBy, wind } })
  }, [size, levels, dither, reach, lines, creases, partLines, shadowLines, inked, flat, cutout, engraving, strokes, screen, clay, hold, halo, refract, murk, mirror, foam, caustics, bend, glassTint, shine, rim, falling, fallBy, wind, perPixel])
  // the stage lights the cut on show itself only when that cut was made with no light in it
  const lightUp = () => stage.current?.setLight(cutLive.current ? { sunTurn, sunHeight, sunPower, skyLight, shadows, lamps, lampShadow, corners, steps, stepDither, shift, ramps, beams: shafts, mist, mistTop } : null)
  useEffect(() => { lightUp() }, [sunTurn, sunHeight, sunPower, skyLight, shadows, lamps, lampShadow, corners, steps, stepDither, shift, ramps, shafts, mist, mistTop])
  // a themed palette is a grade
  useEffect(() => {
    const pal = PALETTES.find((x) => x.id === theme)
    stage.current?.setPalette(pal?.colors as [number, number, number][] | undefined, themeBy)
  }, [theme, themeBy])

  // the cut, in a worker: the newest job's answer is the one kept
  const first = useRef(true)
  useEffect(() => {
    const worker = new Worker(new URL('./cut.worker.ts', import.meta.url), { type: 'module' })
    const job: SpikeJob = { id: density, scene: SCENE.id, spacing: FINEST / density, plain: live }
    const began = performance.now()
    setFailed(undefined)
    setCutting({ density, seconds: 0 })
    const clock = setInterval(() => setCutting({ density, seconds: Math.round((performance.now() - began) / 1000) }), 1000)
    const stop = () => { clearInterval(clock); setCutting(undefined) }
    // a worker the device stops for want of memory may say so, or may say nothing: the waiting line covers that case
    worker.onerror = (e) => { stop(); setFailed(`the cut stopped (${e.message || 'no reason given'}). This device may not have the memory for this detail: try a lower one`) }
    worker.onmessage = (ev: MessageEvent<SpikeCut | { id: number; error: string }>) => {
      const m = ev.data, st = stage.current
      stop()
      if ('error' in m) { setFailed(m.error); return }
      if (!st) return
      try { st.setScene(m.scene, PLAYER, !first.current) } catch (e) { setFailed((e as Error).message); return }
      // a new scene starts at its own view: the page's zoom is laid back on
      if (first.current) st.setView({ zoom: zoomRef.current })
      first.current = false
      cutLive.current = live
      lightUp()
      const info = st.info
      setHasWindows(info.windows)
      setPanes(info.glass)
      setPaints(info.paints)
      setPond(info.water ? { waves: info.waves } : undefined)
      cut.current = { count: info.surfels, seconds: m.scene.seconds }
      setNote(`${info.surfels.toLocaleString('en-US')} surfels (cut in ${m.scene.seconds.toFixed(1)} s)`)
      if (window.__spike) { window.__spike.count = info.surfels; if (OFFSCREEN) window.__spike.draw(0); window.__spike.ready = true }
    }
    worker.postMessage(job)
    return () => { clearInterval(clock); worker.terminate() }
  }, [density, live])

  // drag slides the view (or turns it), the wheel zooms in whole steps
  const pressed = useRef<{ x: number; y: number; moved: number } | undefined>(undefined)
  const held = useRef<{ x: number; y: number } | undefined>(undefined)
  const onMove = (e: React.PointerEvent) => {
    const st = stage.current
    if (!held.current || !st) return
    const dx = e.clientX - held.current.x, dy = e.clientY - held.current.y
    held.current = { x: e.clientX, y: e.clientY }
    if (pressed.current) pressed.current.moved += Math.abs(dx) + Math.abs(dy)
    if (dragRef.current === 'pan') st.pan(dx, dy)
    else {
      const v = st.view
      st.setView({ azimuth: (v.azimuth - dx * 0.4 + 360) % 360, elevation: Math.max(5, Math.min(85, v.elevation + dy * 0.3)) })
      faced()
    }
  }
  // a tap that hardly moved lands a drop where its line of sight meets the water
  const tap = (e: React.PointerEvent) => stage.current?.drop(e.clientX, e.clientY)
  const step = (way: 1 | -1) => { stage.current?.turn(way); faced() }
  const zoomBy = (way: 1 | -1) => setZoom((z) => ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.reduce((best, x, i) => (Math.abs(x - z) < Math.abs(ZOOMS[best] - z) ? i : best), 0) + way))])

  return (
    <section className="grid gap-3" aria-label="Hard surfels">
      <h2 className="font-display text-lg">New: hard surfels, snapped camera</h2>
      <div
        ref={box}
        data-testid="spike-view"
        className="relative aspect-[4/3] w-full touch-none overflow-hidden rounded border border-rule bg-black"
        style={{ cursor: drag === 'pan' ? 'grab' : 'ew-resize' }}
        onPointerDown={(e) => { held.current = { x: e.clientX, y: e.clientY }; pressed.current = { x: e.clientX, y: e.clientY, moved: 0 }; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={onMove}
        onPointerUp={(e) => { held.current = undefined; if (pressed.current && pressed.current.moved < 5) tap(e) }}
        onPointerCancel={() => { held.current = undefined }}
        onWheel={(e) => zoomBy(e.deltaY < 0 ? 1 : -1)}
      >
        <canvas ref={canvas} className="absolute block max-w-none" style={{ imageRendering: 'pixelated' }} />
        {failed && <p role="alert" className="absolute inset-x-3 top-3 rounded-lg bg-paper/90 px-3 py-2 text-sm text-ink">Could not draw: {failed}</p>}
        {cutting && <LoadingMark testid="spike-loading" />}
        {cutting && (
          <p aria-hidden className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-sm">
            <span className="rounded-full bg-paper/80 px-3 py-1 text-ink">Cutting {cutting.density === 1 ? 'Finest' : `${cutting.density}× finer`}: {cutting.seconds} s</span>
          </p>
        )}
      </div>
      <p role="status" className="text-xs text-ink-faint">{failed ? `Could not draw: ${failed}` : cutting ? waiting(cutting) : note}</p>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Detail">
        <span className="text-sm text-ink-muted">Detail</span>
        {DENSITIES.map((d) => <Chip key={d} small active={density === d} onClick={() => setDensity(d)}>{d === 1 ? 'Finest (today)' : `${d}× finer`}</Chip>)}
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Pixel size">
        <span className="text-sm text-ink-muted">Pixel size</span>
        {[1, 2, 3, 4].map((p) => <Chip key={p} small active={size === p} onClick={() => setSize(p)}>{p}</Chip>)}
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="View">
        <span className="text-sm text-ink-muted">View</span>
        <Chip small onClick={() => step(-1)}>Turn left 45°</Chip>
        <Chip small onClick={() => step(1)}>Turn right 45°</Chip>
        <Chip small onClick={() => zoomBy(-1)}>Zoom out</Chip>
        <Chip small onClick={() => zoomBy(1)}>Zoom in</Chip>
        <Chip small onClick={() => { stage.current?.setView({ target: [...START.target] as Vec3, azimuth: START.azimuth, elevation: START.elevation }); faced(); setZoom(1) }}>Reset</Chip>
        <span className="text-xs text-ink-faint">{Math.round(facing.azimuth)}° round, {Math.round(facing.elevation)}° up, zoom {zoom}×</span>
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Dragging">
        <span className="text-sm text-ink-muted">Dragging</span>
        <Chip small active={drag === 'pan'} onClick={() => setDrag('pan')}>Slides the view</Chip>
        <Chip small active={drag === 'turn'} onClick={() => setDrag('turn')}>Turns it freely</Chip>
      </div>
      {drag === 'turn' && <p className="text-xs text-ink-faint">Fine detail shimmers while the view turns freely: every surface lands on new pixels at each angle. Sliding the view and turning in steps hold still.</p>}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Light">
        <span className="text-sm text-ink-muted">Light</span>
        <Chip small active={live} onClick={() => setLive(true)}>Worked out each frame</Chip>
        <Chip small active={!live} onClick={() => setLive(false)}>Baked into the cut</Chip>
      </div>
      {live && (
        <>
          <Slider label="Sun from" value={sunTurn} min={0} max={360} step={1} onChange={setSunTurn} format={(v) => `${Math.round(v)}°`} hint="Shadows are worked out each frame from the sun's own view of the scene, one answer an art pixel." />
          <Slider label="Sun height" value={sunHeight} min={5} max={85} step={1} onChange={setSunHeight} format={(v) => `${Math.round(v)}°`} />
          <Slider label="Sun strength" value={sunPower} min={0} max={2} step={0.05} onChange={setSunPower} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="Shadows" value={shadows} min={0} max={1} step={0.05} onChange={setShadows} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="Light in steps" value={steps} min={0} max={8} step={1} onChange={setSteps} format={(v) => (v < 2 ? 'Smooth' : `${v} steps`)} hint="The light's strength moved onto a few even steps, as a painted ramp has." />
          <Slider label="Warm light, cool shade" value={shift} min={0} max={1} step={0.05} onChange={setShift} format={(v) => `${Math.round(v * 100)}%`} />
          {hasWindows && <Slider label="Sunbeams through windows" value={shafts} min={0} max={3} step={0.05} onChange={setShafts} format={(v) => (v ? `${Math.round(v * 100)}%` : 'None')} hint="Light in the air behind each window, shaped by the wall round it and whatever stands in the beam. Turn the sun to move them." />}
          <Slider label="Ground mist" value={mist} min={0} max={3} step={0.05} onChange={setMist} format={(v) => (v ? v.toFixed(2) : 'None')} />
          {mist > 0 && <Slider label="Mist reaches up to" value={mistTop} min={-0.5} max={2} step={0.05} onChange={setMistTop} format={(v) => v.toFixed(2)} />}
          <Slider label="Sky light" value={skyLight} min={0} max={1} step={0.05} onChange={setSkyLight} format={(v) => `${Math.round(v * 100)}%`} hint="The light from all round. The sun has the rest, so less sky is deeper shadows." />
          <Slider label="Lamps and fire" value={lamps} min={0} max={2} step={0.05} onChange={setLamps} format={(v) => `${Math.round(v * 100)}%`} hint="The scene's own lamps, lighting each art pixel by distance and facing. Shadows from them are found by a march through the scene's own shapes." />
          <Slider label="Parts' own ramps" value={ramps} min={0} max={1} step={0.05} onChange={setRamps} format={(v) => `${Math.round(v * 100)}%`} hint="Where a part's description gives a shade color and a light color, how far its shading leans to them." />
          <Slider label="Lamp shadows" value={lampShadow} min={0} max={1} step={0.05} onChange={setLampShadow} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="Dark corners" value={corners} min={0} max={1} step={0.05} onChange={setCorners} format={(v) => `${Math.round(v * 100)}%`} hint="Less of the sky's light where a pixel is shut in by what is drawn round it." />
        </>
      )}
      {pond && (
        <>
          <p className="text-xs text-ink-faint">{pond.waves ? 'This scene has water: its waves are worked out on the graphics card each frame. Tap the water to drop something in.' : 'This scene has water, but this device cannot work its waves out here, so it is drawn flat.'}</p>
          <Slider label="Ripples bend the view" value={refract} min={0} max={2} step={0.05} onChange={setRefract} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="Murk" value={murk} min={0} max={20} step={0.5} onChange={setMurk} format={(v) => v.toFixed(1)} hint="How fast what is under the water takes the water's own color with depth." />
          <Slider label="Mirror" value={mirror} min={0} max={12} step={0.5} onChange={setMirror} format={(v) => `${v.toFixed(1)}×`} hint="How much more than real water it mirrors the sky and what stands over it." />
          <Slider label="Foam at the banks" value={foam} min={0} max={0.05} step={0.002} onChange={setFoam} format={(v) => (v ? v.toFixed(3) : 'None')} />
          <Slider label="Light gathered on the bed" value={caustics} min={0} max={3} step={0.1} onChange={setCaustics} format={(v) => `${Math.round(v * 100)}%`} hint="Ripples gather the sun into bright lines on what lies under the water. It needs the light worked out each frame." />
        </>
      )}
      {paints > 0 && <Toggle label={`Paint worked out a pixel at a time (${paints} paints)`} checked={perPixel} onChange={setPerPixel} />}
      {panes > 0 && (
        <>
          <p className="text-xs text-ink-faint">This scene has glass ({panes.toLocaleString('en-US')} surfels of it): drawn as a layer of its own over the lit picture, so what is behind shows through in the glass's color.</p>
          <Slider label="Glass bends the view" value={bend} min={0} max={6} step={0.5} onChange={setBend} format={(v) => (v ? `${v} px` : 'None')} hint="How far a tilted or curved pane moves what is seen through it, in whole art pixels." />
          <Slider label="Glass color" value={glassTint} min={0} max={2} step={0.05} onChange={setGlassTint} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="Glints" value={shine} min={0} max={3} step={0.1} onChange={setShine} format={(v) => `${Math.round(v * 100)}%`} hint="The sun and the lamps mirrored in the glass." />
          <Slider label="Lit edges" value={rim} min={0} max={1.5} step={0.05} onChange={setRim} format={(v) => `${Math.round(v * 100)}%`} hint="A lighter line where the glass ends, as an edge of glass catches the light." />
        </>
      )}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Weather">
        <span className="text-sm text-ink-muted">Weather</span>
        {(['none', 'rain', 'snow'] as const).map((k) => <Chip key={k} small active={falling === k} onClick={() => setFalling(k)}>{k === 'none' ? 'None' : k === 'rain' ? 'Rain' : 'Snow'}</Chip>)}
      </div>
      {falling !== 'none' && (
        <>
          <Slider label="How much falls" value={fallBy} min={0.05} max={2} step={0.05} onChange={setFallBy} format={(v) => `${Math.round(v * 100)}%`} hint="Each drop or flake is placed from the time alone on the graphics card. Rain rings the water where the scene has some." />
          <Slider label="Wind" value={wind} min={-0.8} max={0.8} step={0.05} onChange={setWind} format={(v) => v.toFixed(2)} />
        </>
      )}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Palette">
        <span className="text-sm text-ink-muted">Palette</span>
        {PALETTES.map((x) => <Chip key={x.id} small active={theme === x.id} onClick={() => setTheme(x.id)}>{x.label}</Chip>)}
      </div>
      {theme !== 'none' && <Slider label="Palette strength" value={themeBy} min={0} max={1} step={0.05} onChange={setThemeBy} format={(v) => `${Math.round(v * 100)}%`} hint="A themed palette here is a grade, not a limit: the picture takes its hues, with as many steps between its colors as it needs." />}
      <Slider label="Glow round lights" value={halo} min={0} max={2} step={0.05} onChange={setHalo} format={(v) => (v ? `${Math.round(v * 100)}%` : 'None')} />
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Style">
        <span className="text-sm text-ink-soft">Style</span>
        {PIXEL_STYLES.map((st) => <Chip key={st.id} small active={styleId === st.id} onClick={() => pickStyle(st.id)}>{st.label}</Chip>)}
      </div>
      <p className="text-xs text-ink-faint">{pixelStyle(styleId).about} A style is settings of the light and the finish, so every control below still adjusts it.</p>
      <Toggle label="Flat paint (each pattern as its commonest color)" checked={flat} onChange={setFlat} />
      {strokes && (
        <>
          <Slider label="Stroke length" value={strokes.length} min={2} max={24} step={1} onChange={(v) => setStrokes({ ...strokes, length: v })} format={(v) => `${v} px`} />
          <Slider label="Stroke width" value={strokes.width} min={1} max={10} step={1} onChange={(v) => setStrokes({ ...strokes, width: v })} format={(v) => `${v} px`} />
          <Slider label="Strokes differ" value={strokes.vary} min={0} max={1} step={0.05} onChange={(v) => setStrokes({ ...strokes, vary: v })} format={(v) => `${Math.round(v * 100)}%`} />
          {strokes.kind === 'oil' && <Slider label="Ridges" value={strokes.ridges} min={0} max={1} step={0.05} onChange={(v) => setStrokes({ ...strokes, ridges: v })} format={(v) => `${Math.round(v * 100)}%`} />}
        </>
      )}
      {engraving && (
        <>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Marks">
            <span className="text-sm text-ink-soft">Marks</span>
            {ENGRAVINGS.map((k) => <Chip key={k} small active={engraving.kind === k} onClick={() => setEngraving({ ...engraving, kind: k })}>{k[0].toUpperCase() + k.slice(1)}</Chip>)}
          </div>
          <Slider label="Mark spacing" value={engraving.spacing} min={1} max={10} step={0.5} onChange={(v) => setEngraving({ ...engraving, spacing: v })} format={(v) => `${v} px`} />
          <Slider label="Ink weight" value={engraving.weight} min={0.5} max={1.6} step={0.05} onChange={(v) => setEngraving({ ...engraving, weight: v })} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="Their own colors" value={engraving.color} min={0} max={1} step={0.05} onChange={(v) => setEngraving({ ...engraving, color: v })} format={(v) => `${Math.round(v * 100)}%`} />
        </>
      )}
      {cutout && (
        <>
          <Slider label="Paper shadow" value={cutout.shadow} min={0} max={16} step={1} onChange={(v) => setCutout({ ...cutout, shadow: v })} format={(v) => `${v} px`} />
          <Slider label="Shadow strength" value={cutout.strength} min={0} max={1} step={0.05} onChange={(v) => setCutout({ ...cutout, strength: v })} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="Light from" value={cutout.from} min={0} max={359} step={5} onChange={(v) => setCutout({ ...cutout, from: v })} format={(v) => `${v}°`} />
          <Slider label="Paper grain" value={cutout.grain} min={0} max={1} step={0.05} onChange={(v) => setCutout({ ...cutout, grain: v })} format={(v) => `${Math.round(v * 100)}%`} />
        </>
      )}
      <p className="text-xs text-ink-faint">Lines, a pixel wide on the art's own grid: every style draws its lines through these four.</p>
      <Slider label="Outlines" value={lines} min={0} max={1} step={0.05} onChange={setLines} format={(v) => (v ? `${Math.round(v * 100)}%` : 'None')} hint="Where a thing ends in front of something further off." />
      <Slider label="Creases" value={creases} min={0} max={1} step={0.05} onChange={setCreases} format={(v) => (v ? `${Math.round(v * 100)}%` : 'None')} hint="Where a surface turns sharply." />
      <Slider label="Where parts meet" value={partLines} min={0} max={1} step={0.05} onChange={setPartLines} format={(v) => (v ? `${Math.round(v * 100)}%` : 'None')} />
      <Slider label="Shadow edges" value={shadowLines} min={0} max={1} step={0.05} onChange={setShadowLines} format={(v) => (v ? `${Math.round(v * 100)}%` : 'None')} hint="Along the dark side of a shadow's edge." />
      <Toggle label="One ink color for every line" checked={inked} onChange={setInked} />
      <Slider label="Colors a channel" value={levels} min={1} max={64} step={1} onChange={setLevels} format={(v) => (v < 2 ? 'All of them' : `${v} steps`)} />
      <Slider label="Dither" value={dither} min={0} max={1} step={0.05} onChange={setDither} format={(v) => `${Math.round(v * 100)}%`} />
      <Slider label="Disc reach" value={reach} min={0.8} max={2.4} step={0.05} onChange={setReach} format={(v) => `${v.toFixed(2)} σ`} hint="How far each hard disc reaches. Too small leaves holes at Finest; it stops mattering once discs are smaller than a pixel." />
      <Toggle label="Play the scene's own motion" checked={playing} onChange={setPlaying} />
    </section>
  )
}

function Page() {
  // on a phone today's Diorama starts hidden: two scenes cut and drawn at once is a slow start there
  const [beside, setBeside] = useState(() => (params.has('beside') ? params.get('beside') !== '0' : typeof matchMedia === 'undefined' || !matchMedia('(pointer: coarse)').matches) && !OFFSCREEN && !OWN)
  return (
    <main id="main" className="mx-auto grid max-w-[1800px] gap-4 p-4">
      <header className="grid gap-1">
        <h1 className="font-display text-2xl">Pixel art sharpness spike</h1>
        <p className="max-w-4xl text-sm text-ink-muted">
          A test page, never in the site. It asks one thing: does drawing a scene as many small hard discs, each pixel taking the nearest one whole, through a camera that
          only moves in whole pixels, give the sharp picture the plan says it will? The scene is {SCENE.label}, cut from the same description Diorama uses and lit by the
          same baked light. Not here yet: fire, water, weather, sunbeams, anything see-through, live lights and themed palettes.
        </p>
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Scene">
          <span className="text-sm text-ink-muted">Scene</span>
          {[['living-room', 'Cabin room'], ['koi', 'Koi pond (water)'], ['lighthouse', 'Lighthouse (sea)'], ['windmill', 'Windmill'], ['fish-tank', 'Fish tank (glass)']].map(([id, label]) => (
            <Chip key={id} small active={SCENE.id === id} onClick={() => { const q = new URLSearchParams(location.search); q.set('scene', id); location.search = q.toString() }}>{label}</Chip>
          ))}
        </div>
        <Toggle label="Show today's Diorama pixel art beside it" checked={beside} onChange={setBeside} />
      </header>
      <div className={`grid items-start gap-6 ${beside ? 'xl:grid-cols-2' : 'max-w-5xl'}`}>
        <Spike />
        {beside && (
          <section className="grid min-w-0 gap-3" aria-label="Today's pixel art">
            <h2 className="font-display text-lg">Today: Diorama&rsquo;s pixel art</h2>
            <PixelDiorama />
          </section>
        )}
      </div>
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<Page />)
