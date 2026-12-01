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
import { SPIKE_SCENES } from './scenes.ts'
import { SCENE_DETAIL } from '../../splat-engine/styles/detail.ts'
import { Skeleton } from '../../splat-engine/rig.ts'
import { PixelDiorama } from '../PixelDiorama.tsx'
import { basisOf, eyeOf, panned, snapped, turnStep, type IsoView, type Vec3 } from './camera.ts'
import { SurfelView, type Lighting, type WaterBody, type WaterDrop } from './surfelView.ts'
import type { WaterInfo } from './surfelData.ts'
import { gradeLut } from './grade.ts'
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
/** A color written as #rrggbb, as linear light. */
const hexLinear = (h: string): Vec3 => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2) as Vec3
const srgb = (c: readonly number[]): Vec3 => (Math.max(c[0], c[1], c[2]) > 1 ? [c[0] / 255, c[1] / 255, c[2] / 255] : [c[0], c[1], c[2]])

/** What the page says while a cut is on its way: which one, how long so far, and what to do when it is long overdue. */
function waiting(c: { density: number; seconds: number }): string {
  const about = EXPECTED[c.density] ?? 30
  const what = c.density === 1 ? 'at Finest' : `${c.density}× finer than Finest`
  if (c.seconds > about * OVERDUE) return `Still cutting ${what} after ${c.seconds} s. That is far longer than it should take: this device has probably run out of memory for it. Pick a lower detail.`
  return `Cutting the scene ${what}: ${c.seconds} s so far (about ${about} s on a desktop, longer on a phone)`
}

/** The light of the moment: the sky's share from all round, the sun for the rest, and the scene's own lamps. */
function lighting(o: { sunTurn: number; sunHeight: number; sunPower: number; shadows: number; lamps: number; skyLight: number; lampShadow: number; corners: number; steps: number; shift: number; shafts: number; mist: number; mistTop: number }, t: number): Lighting {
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
    shafts: o.shafts,
    mist: o.mist,
    mistTop: o.mistTop,
  }
}

/** Where the balls that ride the scene's bones cut the water's surface just now, and how far each stands over it. */
function pressing(w: WaterInfo, sk: Skeleton): WaterBody[] {
  const out: WaterBody[] = [], m = sk.matrix
  for (const b of w.bodies) {
    const o = b.bone * 16, [x, y, z] = b.at
    const cx = m[o] * x + m[o + 4] * y + m[o + 8] * z + m[o + 12], cy = m[o + 1] * x + m[o + 5] * y + m[o + 9] * z + m[o + 13], cz = m[o + 2] * x + m[o + 6] * y + m[o + 10] * z + m[o + 14]
    const off = Math.abs(w.level - cy)
    if (off < b.r) out.push({ x: cx, z: cz, r: Math.sqrt(b.r * b.r - off * off), over: 0.5 * (b.r - off) })
  }
  return out
}

/** A raindrop somewhere on the water, or none if the place tried is dry. */
function rainDrop(w: WaterInfo, rnd: () => number): WaterDrop | undefined {
  const x = Math.floor(rnd() * w.nx), z = Math.floor(rnd() * w.nz)
  return w.wet[z * w.nx + x] ? { x: w.x0 + (x + 0.5) * w.cell, z: w.z0 + (z + 0.5) * w.cell, r: w.splash.r, depth: w.splash.depth } : undefined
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
  const [skyLight, setSkyLight] = useState(() => num('skylight', Math.min(SHADE, 0.45)))
  const [playing, setPlaying] = useState(!OFFSCREEN)
  const [note, setNote] = useState('Starting…')
  const [failed, setFailed] = useState<string>()
  // the cut being waited for: its detail and how long so far, counted up each second so the page is seen to be working
  const [cutting, setCutting] = useState<{ density: number; seconds: number }>()
  const start = SCENE.views[0].orbit
  const view = useRef<Omit<IsoView, 'unit'>>({ target: [...start.target] as Vec3, azimuth: num('azimuth', start.azimuth), elevation: num('elevation', start.elevation) })
  const [facing, setFacing] = useState({ azimuth: view.current.azimuth, elevation: view.current.elevation })
  const opts = useRef({ size, zoom, levels, dither, reach, playing, drag, live, sunTurn, sunHeight, sunPower, shadows, lamps, skyLight, lampShadow, corners, lines, halo, steps, shift, theme, themeBy, falling, fallBy, wind, refract, murk, mirror, foam, caustics, shafts, mist, mistTop, bend, glassTint, shine, rim })
  opts.current = { size, zoom, levels, dither, reach, playing, drag, live, sunTurn, sunHeight, sunPower, shadows, lamps, skyLight, lampShadow, corners, lines, halo, steps, shift, theme, themeBy, falling, fallBy, wind, refract, murk, mirror, foam, caustics, shafts, mist, mistTop, bend, glassTint, shine, rim }
  // the light of the cut on show: a cut made for the other kind of light waits to be replaced
  const cutLive = useRef(live)
  const dirty = useRef(true)
  const cut = useRef<{ count: number; seconds: number } | undefined>(undefined)
  const surfels = useRef<SurfelView | undefined>(undefined)
  const skeleton = useRef<Skeleton | undefined>(undefined)
  const water = useRef<WaterInfo | undefined>(undefined)
  // drops waiting to land: taps on the water, and the rain's
  const drops = useRef<WaterDrop[]>([])

  useEffect(() => { dirty.current = true }, [size, zoom, levels, dither, reach, playing, sunTurn, sunHeight, sunPower, shadows, lamps, skyLight, lampShadow, corners, lines, halo, steps, shift, theme, themeBy, refract, murk, mirror, foam, caustics, shafts, mist, mistTop, falling, fallBy, wind, bend, glassTint, shine, rim])

  // the renderer and its frame loop
  useEffect(() => {
    let v: SurfelView
    try { v = surfels.current = new SurfelView(canvas.current!) } catch (e) { setFailed((e as Error).message); return }
    let raf = 0, frames = 0, since = performance.now(), fps = 0, lastDrawn = performance.now()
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
        // a wall the view has taken away still stands in the sun's way: the light is worked out with every wall in place
        let whole: Float32Array | undefined
        if (SCENE.cutAway) {
          sk.update()
          whole = sk.matrix.slice()
          SCENE.pose(sk, t)
          SCENE.cutAway(sk, eyeOf(iso, start.distance))
        }
        sk.update()
        v.setBones(sk.matrix, sk.bones.length, whole)
      }
      // the water moves on by the real time since the last frame while the scene plays (a check steps it itself)
      const wi = water.current, now = performance.now()
      if (wi && at === undefined && o.playing) {
        const dt = Math.min(0.1, (now - lastDrawn) / 1000)
        // rain: drops a second over the whole pond, landing on wet cells
        for (let n = (o.falling === 'rain' ? o.fallBy * 30 : 0) * dt + Math.random(); n >= 1; n--) { const d = rainDrop(wi, Math.random); if (d) drops.current.push(d) }
        v.stepWater(dt, sk ? pressing(wi, sk) : [], drops.current.splice(0))
      }
      lastDrawn = now
      v.draw(w, h, s.origin, b, unit, { levels: o.levels, dither: o.dither, reach: o.reach, sky: [srgb(SCENE.sky[0]), srgb(SCENE.sky[1])], lines: o.lines, halo: o.halo, grade: o.theme === 'none' ? 0 : o.themeBy, water: { refract: o.refract, murk: o.murk, mirror: o.mirror, foam: o.foam, caustics: o.caustics }, glass: { bend: o.bend, tint: o.glassTint, shine: o.shine, rim: o.rim }, fall: o.falling === 'none' ? undefined : { kind: o.falling, count: o.fallBy * (o.falling === 'snow' ? 900 : 700), wind: [o.wind, o.wind * 0.4], time: at ?? (now - from) / 1000 } }, s.cell, cutLive.current ? lighting(o, t) : undefined)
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
      // for checks: the water moved on by `seconds` in ticks, with `drops` seeded drops landing as it starts
      water: (seconds, n = 0) => {
        const wi = water.current, sk = skeleton.current
        if (!wi) return
        let seed = 12345
        const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
        const first: WaterDrop[] = []
        for (let i = 0; i < n; i++) { const d = rainDrop(wi, rnd); if (d) first.push(d) }
        for (let t = 0, k = 0; t < seconds; t += 1 / 60, k++) v.stepWater(1 / 60, sk ? pressing(wi, sk) : [], k === 0 ? first : [])
      },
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
      try { surfels.current?.setSurfels(m.data, m.count, m.reach, m.solid); surfels.current?.setField(m.field); surfels.current?.setWater(m.water); surfels.current?.setWindows((m.windows ?? []).map((w) => ({ ...w, color: hexLinear(w.color) }))) } catch (e) { setFailed((e as Error).message); return }
      skeleton.current = new Skeleton(m.bones)
      water.current = m.water
      setHasWindows(!!m.windows?.length)
      setPanes(m.count - m.solid)
      setPond(m.water ? { waves: !!surfels.current?.hasWater.waves } : undefined)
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
  const pressed = useRef<{ x: number; y: number; moved: number } | undefined>(undefined)
  const held = useRef<{ x: number; y: number } | undefined>(undefined)
  const onMove = (e: React.PointerEvent) => {
    if (!held.current) return
    const dx = e.clientX - held.current.x, dy = e.clientY - held.current.y
    held.current = { x: e.clientX, y: e.clientY }
    if (pressed.current) pressed.current.moved += Math.abs(dx) + Math.abs(dy)
    const u = window.__spike?.view.unit ?? 1, px = Math.max(1, Math.round(opts.current.size * devicePixelRatio)) / devicePixelRatio
    if (opts.current.drag === 'pan') view.current = { ...view.current, target: panned({ ...view.current, unit: u }, -dx / px, dy / px).target }
    else {
      view.current = { ...view.current, azimuth: (view.current.azimuth - dx * 0.4 + 360) % 360, elevation: Math.max(5, Math.min(85, view.current.elevation + dy * 0.3)) }
      setFacing({ azimuth: view.current.azimuth, elevation: view.current.elevation })
    }
    dirty.current = true
  }
  // a tap that hardly moved lands a drop where its line of sight meets the water
  const tap = (e: React.PointerEvent) => {
    const wi = water.current, iso = window.__spike?.view, el = box.current
    if (!wi || !iso || !el) return
    const r = el.getBoundingClientRect(), px = Math.max(1, Math.round(opts.current.size * devicePixelRatio)) / devicePixelRatio
    const b = basisOf(iso.azimuth, iso.elevation)
    if (b.fwd[1] > -0.02) return
    const across = (e.clientX - r.left - r.width / 2) / px, up = -(e.clientY - r.top - r.height / 2) / px
    const from = [0, 1, 2].map((i) => iso.target[i] + (b.right[i] * across + b.up[i] * up) * iso.unit)
    const t = (wi.level - from[1]) / b.fwd[1]
    drops.current.push({ x: from[0] + b.fwd[0] * t, z: from[2] + b.fwd[2] * t, r: wi.splash.r * 1.6, depth: wi.splash.depth * 2 })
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
        onPointerDown={(e) => { held.current = { x: e.clientX, y: e.clientY }; pressed.current = { x: e.clientX, y: e.clientY, moved: 0 }; e.currentTarget.setPointerCapture(e.pointerId) }}
        onPointerMove={onMove}
        onPointerUp={(e) => { held.current = undefined; if (pressed.current && pressed.current.moved < 5) tap(e) }}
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
          {hasWindows && <Slider label="Sunbeams through windows" value={shafts} min={0} max={3} step={0.05} onChange={setShafts} format={(v) => (v ? `${Math.round(v * 100)}%` : 'None')} hint="Light in the air behind each window, shaped by the wall round it and whatever stands in the beam. Turn the sun to move them." />}
          <Slider label="Ground mist" value={mist} min={0} max={3} step={0.05} onChange={setMist} format={(v) => (v ? v.toFixed(2) : 'None')} />
          {mist > 0 && <Slider label="Mist reaches up to" value={mistTop} min={-0.5} max={2} step={0.05} onChange={setMistTop} format={(v) => v.toFixed(2)} />}
          <Slider label="Sky light" value={skyLight} min={0} max={1} step={0.05} onChange={setSkyLight} format={(v) => `${Math.round(v * 100)}%`} hint="The light from all round. The sun has the rest, so less sky is deeper shadows." />
          <Slider label="Lamps and fire" value={lamps} min={0} max={2} step={0.05} onChange={setLamps} format={(v) => `${Math.round(v * 100)}%`} hint="The scene's own lamps, lighting each art pixel by distance and facing. Shadows from them are found by a march through the scene's own shapes." />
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
