/**
 * The sharpness spike (`/dev/pixel-spike/`; dev server and preview deploys only, never the site): step 1 of the plan to
 * rebuild pixel art (Matt, 2026-12-01). One Diorama scene cut several times finer than Finest and drawn as hard,
 * depth-tested surfels through an orthographic camera snapped to the art's pixels, one sample a pixel, with nothing
 * after it but rounding each channel with an ordered dither. Today's Diorama pixel art of the same scene is mounted
 * beside it. It is here to answer one question, go or no-go on the look, before any of the real renderer is built.
 *
 * Left out on purpose: everything see-through (mist, glass), the scene's fire, water, weather and sunbeams (they are
 * extras of Diorama's stage), live lights (the cut's baked light is what is drawn) and themed palettes.
 */
import { createRoot } from 'react-dom/client'
import { useEffect, useRef, useState } from 'react'
import '../../shared/theme.css'
import { Chip, Slider, Toggle } from '../../shared/ui.tsx'
import { LoadingMark } from '../../shared/BlobLoader.tsx'
import { DIORAMAS } from '../diorama/scenes.ts'
import { SCENE_DETAIL } from '../../splat-engine/styles/detail.ts'
import { Skeleton } from '../../splat-engine/rig.ts'
import { PixelDiorama } from '../PixelDiorama.tsx'
import { basisOf, eyeOf, panned, snapped, turnStep, type IsoView, type Vec3 } from './camera.ts'
import { SurfelView, type Lighting } from './surfelView.ts'
import { gradeLut } from './grade.ts'
import { PALETTES } from '../diorama/scene.ts'
import type { SpikeCut, SpikeJob } from './cut.worker.ts'

declare global {
  interface Window {
    __spike?: { ready: boolean; count: number; art: [number, number]; view: IsoView; shift: [number, number]; set(v: Partial<IsoView>): void; pan(across: number, up: number): void; read(): Uint8Array; draw(t?: number): void }
  }
}

const params = new URLSearchParams(location.search)
// Diorama reads its scene and style from the address, as on its own page
if (!params.has('scene')) { params.set('scene', 'living-room'); params.set('style', 'pixel'); history.replaceState(null, '', `?${params}`) }
const SCENE = DIORAMAS.find((d) => d.id === params.get('scene')) ?? DIORAMAS.find((d) => d.id === 'living-room')!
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

/** What the page says while a cut is on its way: which one, how long so far, and what to do when it is long overdue. */
function waiting(c: { density: number; seconds: number }): string {
  const about = EXPECTED[c.density] ?? 30
  const what = c.density === 1 ? 'at Finest' : `${c.density}× finer than Finest`
  if (c.seconds > about * OVERDUE) return `Still cutting ${what} after ${c.seconds} s. That is far longer than it should take: this device has probably run out of memory for it. Pick a lower detail.`
  return `Cutting the scene ${what}: ${c.seconds} s so far (about ${about} s on a desktop, longer on a phone)`
}

/** The light of the moment: the sky's share from all round, the sun for the rest, and the scene's own lamps. */
function lighting(o: { sunTurn: number; sunHeight: number; sunPower: number; shadows: number; lamps: number; skyLight: number; lampShadow: number; corners: number; steps: number; shift: number }, t: number): Lighting {
  const a = (o.sunTurn * Math.PI) / 180, h = (o.sunHeight * Math.PI) / 180
  const sky = srgb(SCENE.sky[0]).map((c) => 0.6 + 0.4 * c ** 2.2) as Vec3
  return {
    sun: [Math.sin(a) * Math.cos(h), Math.sin(h), Math.cos(a) * Math.cos(h)],
    // a warm sun over a sky a little its own color; together about what the description's baked light adds up to
    sunColor: [1, 0.95, 0.85].map((c) => c * (1 - o.skyLight) * 1.5 * o.sunPower) as Vec3,
    ambient: sky.map((c) => c * o.skyLight) as Vec3,
    shadow: o.shadows,
    lamps: o.lamps > 0 ? SCENE.lights(t).map((l) => ({ ...l, color: l.color.map((c) => c * o.lamps) })) : [],
    glow: 1.6,
    lampShadow: o.lampShadow,
    corners: o.corners,
    steps: o.steps,
    stepDither: 0.5,
    shift: o.shift,
  }
}

function Spike() {
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [density, setDensity] = useState(() => num('density', 2))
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
  const [halo, setHalo] = useState(() => num('halo', 0.8))
  const [steps, setSteps] = useState(() => num('steps', 0))
  const [shift, setShift] = useState(() => num('shift', 0.5))
  const [theme, setTheme] = useState(() => params.get('theme') ?? 'none')
  const [themeBy, setThemeBy] = useState(() => num('themeby', 1))
  const [skyLight, setSkyLight] = useState(() => num('skylight', Math.min(SHADE, 0.45)))
  const [playing, setPlaying] = useState(!OFFSCREEN)
  const [note, setNote] = useState('Starting…')
  const [failed, setFailed] = useState<string>()
  // the cut being waited for: its detail and how long so far, counted up each second so the page is seen to be working
  const [cutting, setCutting] = useState<{ density: number; seconds: number }>()
  const start = SCENE.views[0].orbit
  const view = useRef<Omit<IsoView, 'unit'>>({ target: [...start.target] as Vec3, azimuth: num('azimuth', start.azimuth), elevation: num('elevation', start.elevation) })
  const [facing, setFacing] = useState({ azimuth: view.current.azimuth, elevation: view.current.elevation })
  const opts = useRef({ size, zoom, levels, dither, reach, playing, drag, live, sunTurn, sunHeight, sunPower, shadows, lamps, skyLight, lampShadow, corners, lines, halo, steps, shift, theme, themeBy })
  opts.current = { size, zoom, levels, dither, reach, playing, drag, live, sunTurn, sunHeight, sunPower, shadows, lamps, skyLight, lampShadow, corners, lines, halo, steps, shift, theme, themeBy }
  // the light of the cut on show: a cut made for the other kind of light waits to be replaced
  const cutLive = useRef(live)
  const dirty = useRef(true)
  const cut = useRef<{ count: number; seconds: number } | undefined>(undefined)
  const surfels = useRef<SurfelView | undefined>(undefined)
  const skeleton = useRef<Skeleton | undefined>(undefined)

  useEffect(() => { dirty.current = true }, [size, zoom, levels, dither, reach, playing, sunTurn, sunHeight, sunPower, shadows, lamps, skyLight, lampShadow, corners, lines, halo, steps, shift, theme, themeBy])

  // the renderer and its frame loop
  useEffect(() => {
    let v: SurfelView
    try { v = surfels.current = new SurfelView(canvas.current!) } catch (e) { setFailed((e as Error).message); return }
    let raf = 0, frames = 0, since = performance.now(), fps = 0
    const from = performance.now()
    const draw = (at?: number) => {
      const el = box.current!, o = opts.current
      // an art pixel is a whole number of device pixels
      const px = Math.max(1, Math.round(o.size * devicePixelRatio)) / devicePixelRatio
      const w = Math.ceil(el.clientWidth / px) + 2, h = Math.ceil(el.clientHeight / px) + 2
      const unit = (2 * start.distance * Math.tan(HALF_FOV)) / (el.clientHeight / px) / o.zoom
      const iso: IsoView = { ...view.current, unit }
      const b = basisOf(iso.azimuth, iso.elevation)
      const s = snapped(iso, b)
      const sk = skeleton.current
      const t = at ?? (o.playing ? ((performance.now() - from) / 1000) % SCENE.loop : 0)
      if (sk) {
        SCENE.pose(sk, t)
        SCENE.cutAway?.(sk, eyeOf(iso, start.distance))
        sk.update()
        v.setBones(sk.matrix, sk.bones.length)
      }
      v.draw(w, h, s.origin, b, unit, { levels: o.levels, dither: o.dither, reach: o.reach, sky: [srgb(SCENE.sky[0]), srgb(SCENE.sky[1])], lines: o.lines, halo: o.halo, grade: o.theme === 'none' ? 0 : o.themeBy }, s.cell, cutLive.current ? lighting(o, t) : undefined)
      const c = canvas.current!
      c.style.width = `${w * px}px`
      c.style.height = `${h * px}px`
      c.style.left = `${(el.clientWidth - w * px) / 2}px`
      c.style.top = `${(el.clientHeight - h * px) / 2}px`
      // the part of a pixel the snapped camera left over: the finished picture slides by it
      c.style.transform = `translate(${-s.shift[0] * px}px, ${s.shift[1] * px}px)`
      if (window.__spike) Object.assign(window.__spike, { art: [w, h], view: iso, shift: s.shift })
      return { w, h }
    }
    const tick = () => {
      raf = requestAnimationFrame(tick)
      if (!dirty.current && !(opts.current.playing && skeleton.current)) return
      dirty.current = false
      const { w, h } = draw()
      frames++
      const now = performance.now()
      if (now - since > 500) {
        fps = (frames * 1000) / (now - since); frames = 0; since = now
        if (cut.current) setNote(`${cut.current.count.toLocaleString('en-US')} surfels (cut in ${cut.current.seconds.toFixed(1)} s), art ${w - 2} × ${h - 2}${opts.current.playing ? `, ${fps.toFixed(0)} frames a second` : ''}`)
      }
    }
    window.__spike = {
      ready: false, count: 0, art: [0, 0], view: { ...view.current, unit: 1 }, shift: [0, 0],
      set: (p) => { Object.assign(view.current, p); setFacing({ azimuth: view.current.azimuth, elevation: view.current.elevation }); dirty.current = true },
      pan: (across, up) => { const u = window.__spike!.view.unit; view.current = { ...view.current, target: panned({ ...view.current, unit: u }, across, up).target }; dirty.current = true },
      read: () => v.read(),
      draw: (t) => { draw(t) },
    }
    if (!OFFSCREEN) tick()
    const seen = new ResizeObserver(() => { dirty.current = true })
    seen.observe(box.current!)
    return () => { cancelAnimationFrame(raf); seen.disconnect(); v.dispose(); surfels.current = undefined }
  }, [])

  // a themed palette is a grade: worked out once a palette as a cube of colors
  useEffect(() => {
    const pal = PALETTES.find((x) => x.id === theme)
    if (pal?.colors.length) surfels.current?.setGrade(gradeLut(pal.colors as [number, number, number][]))
    dirty.current = true
  }, [theme])

  // the cut, in a worker: the newest job's answer is the one kept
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
      const m = ev.data
      stop()
      if ('error' in m) { setFailed(m.error); return }
      try { surfels.current?.setSurfels(m.data, m.count, m.reach); surfels.current?.setField(m.field) } catch (e) { setFailed((e as Error).message); return }
      skeleton.current = new Skeleton(m.bones)
      cutLive.current = live
      cut.current = { count: m.count, seconds: m.seconds }
      setNote(`${m.count.toLocaleString('en-US')} surfels (cut in ${m.seconds.toFixed(1)} s)`)
      dirty.current = true
      if (window.__spike) { window.__spike.count = m.count; if (OFFSCREEN) window.__spike.draw(0); window.__spike.ready = true }
    }
    worker.postMessage(job)
    return () => { clearInterval(clock); worker.terminate() }
  }, [density, live])

  // drag slides the view (or turns it), the wheel zooms in whole steps
  const held = useRef<{ x: number; y: number } | undefined>(undefined)
  const onMove = (e: React.PointerEvent) => {
    if (!held.current) return
    const dx = e.clientX - held.current.x, dy = e.clientY - held.current.y
    held.current = { x: e.clientX, y: e.clientY }
    const u = window.__spike?.view.unit ?? 1, px = Math.max(1, Math.round(opts.current.size * devicePixelRatio)) / devicePixelRatio
    if (opts.current.drag === 'pan') view.current = { ...view.current, target: panned({ ...view.current, unit: u }, -dx / px, dy / px).target }
    else {
      view.current = { ...view.current, azimuth: (view.current.azimuth - dx * 0.4 + 360) % 360, elevation: Math.max(5, Math.min(85, view.current.elevation + dy * 0.3)) }
      setFacing({ azimuth: view.current.azimuth, elevation: view.current.elevation })
    }
    dirty.current = true
  }
  const step = (way: 1 | -1) => {
    view.current = { ...view.current, azimuth: turnStep(view.current.azimuth, way) }
    setFacing({ azimuth: view.current.azimuth, elevation: view.current.elevation })
    dirty.current = true
  }
  const zoomBy = (way: 1 | -1) => setZoom((z) => ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.reduce((best, x, i) => (Math.abs(x - z) < Math.abs(ZOOMS[best] - z) ? i : best), 0) + way))])

  return (
    <section className="grid gap-3" aria-label="Hard surfels">
      <h2 className="font-display text-lg">New: hard surfels, snapped camera</h2>
      <div
        ref={box}
        data-testid="spike-view"
        className="relative aspect-[4/3] w-full touch-none overflow-hidden rounded border border-rule bg-black"
        style={{ cursor: drag === 'pan' ? 'grab' : 'ew-resize' }}
        onPointerDown={(e) => { held.current = { x: e.clientX, y: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={onMove}
        onPointerUp={() => { held.current = undefined }}
        onPointerCancel={() => { held.current = undefined }}
        onWheel={(e) => zoomBy(e.deltaY < 0 ? 1 : -1)}
      >
        <canvas ref={canvas} className="absolute block max-w-none" style={{ imageRendering: 'pixelated' }} />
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
        <Chip small onClick={() => { view.current = { target: [...start.target] as Vec3, azimuth: start.azimuth, elevation: start.elevation }; setFacing({ azimuth: start.azimuth, elevation: start.elevation }); setZoom(1); dirty.current = true }}>Reset</Chip>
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
          <Slider label="Sky light" value={skyLight} min={0} max={1} step={0.05} onChange={setSkyLight} format={(v) => `${Math.round(v * 100)}%`} hint="The light from all round. The sun has the rest, so less sky is deeper shadows." />
          <Slider label="Lamps and fire" value={lamps} min={0} max={2} step={0.05} onChange={setLamps} format={(v) => `${Math.round(v * 100)}%`} hint="The scene's own lamps, lighting each art pixel by distance and facing. Shadows from them are found by a march through the scene's own shapes." />
          <Slider label="Lamp shadows" value={lampShadow} min={0} max={1} step={0.05} onChange={setLampShadow} format={(v) => `${Math.round(v * 100)}%`} />
          <Slider label="Dark corners" value={corners} min={0} max={1} step={0.05} onChange={setCorners} format={(v) => `${Math.round(v * 100)}%`} hint="Less of the sky's light where a pixel is shut in by what is drawn round it." />
        </>
      )}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Palette">
        <span className="text-sm text-ink-muted">Palette</span>
        {PALETTES.map((x) => <Chip key={x.id} small active={theme === x.id} onClick={() => setTheme(x.id)}>{x.label}</Chip>)}
      </div>
      {theme !== 'none' && <Slider label="Palette strength" value={themeBy} min={0} max={1} step={0.05} onChange={setThemeBy} format={(v) => `${Math.round(v * 100)}%`} hint="A themed palette here is a grade, not a limit: the picture takes its hues, with as many steps between its colors as it needs." />}
      <Slider label="Glow round lights" value={halo} min={0} max={2} step={0.05} onChange={setHalo} format={(v) => (v ? `${Math.round(v * 100)}%` : 'None')} />
      <Slider label="Lines between things" value={lines} min={0} max={1} step={0.05} onChange={setLines} format={(v) => (v ? `${Math.round(v * 100)}%` : 'None')} hint="Drawn from a buffer that says which part each pixel is: a line where one thing ends in front of another." />
      <Slider label="Colors a channel" value={levels} min={1} max={64} step={1} onChange={setLevels} format={(v) => (v < 2 ? 'All of them' : `${v} steps`)} />
      <Slider label="Dither" value={dither} min={0} max={1} step={0.05} onChange={setDither} format={(v) => `${Math.round(v * 100)}%`} />
      <Slider label="Disc reach" value={reach} min={0.8} max={2.4} step={0.05} onChange={setReach} format={(v) => `${v.toFixed(2)} σ`} hint="How far each hard disc reaches. Too small leaves holes at Finest; it stops mattering once discs are smaller than a pixel." />
      <Toggle label="Play the scene's own motion" checked={playing} onChange={setPlaying} />
    </section>
  )
}

function Page() {
  // on a phone today's Diorama starts hidden: two scenes cut and drawn at once is a slow start there
  const [beside, setBeside] = useState(() => (params.has('beside') ? params.get('beside') !== '0' : typeof matchMedia === 'undefined' || !matchMedia('(pointer: coarse)').matches) && !OFFSCREEN)
  return (
    <main id="main" className="mx-auto grid max-w-[1800px] gap-4 p-4">
      <header className="grid gap-1">
        <h1 className="font-display text-2xl">Pixel art sharpness spike</h1>
        <p className="max-w-4xl text-sm text-ink-muted">
          A test page, never in the site. It asks one thing: does drawing a scene as many small hard discs, each pixel taking the nearest one whole, through a camera that
          only moves in whole pixels, give the sharp picture the plan says it will? The scene is {SCENE.label}, cut from the same description Diorama uses and lit by the
          same baked light. Not here yet: fire, water, weather, sunbeams, anything see-through, live lights and themed palettes.
        </p>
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
