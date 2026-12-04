import { useEffect, useMemo, useRef, useState } from 'react'
import { byStrength, deviceStarts } from '../shared/device.ts'
import { PHONE_STEPPED, overPhone } from './diorama/phoneBudget.ts'
import { LoadingMark } from '../shared/BlobLoader.tsx'
import { Button, Field, Select, Slider, Toggle } from '../shared/ui.tsx'
import { TAB_SECTIONS, Workbench } from '../shared/Workbench.tsx'
import { Crumbs, useFocusHeading } from './Shell.tsx'
import { href } from './routes.ts'
import { Stick } from './Stick.tsx'
import { detailAsked, labelNames, writeDetail } from '../shared/detail.ts'
import { ZOOMS } from './diorama/viewGestures.tsx'
import { DEFAULT_PIXEL_LOOK, PIXEL_STYLES, PixelStage, pixelStyleSettings, settingFromText, settingText, styleWith, sunAngles, type LooseActor, type PixelPlayer, type PixelScene, type PixelStyleValues, type Vec3 } from '../splat-engine/pixel/index.ts'
import { PixelStyleControls, calmScreen, paletteAsked, paletteColors, startingStyle } from './styles/PixelStyleControls.tsx'
import { CHASE_FOV, CHASE_FOV_NARROW, chaseView, chased, followed, steerChase, type Chase, type Push } from './forest/pixelForest.ts'
import { Pond, RIPPLE, WATER_LEVEL } from './pond/pond.ts'
import { POND_SCENE } from './pond/scene.ts'
import { steer, type Input } from './pond/wade.ts'
import { benchStage, type BenchCase } from './pixelBench.ts'
import { POND_DETAIL, copyPondPose, pondLamps, pondLookAt, waterStir, withPond, type PondCutJob, type PondDetailId } from './pond/pixelPond.ts'

/**
 * Wading Pond on the pixel renderer (`?engine=new`): the ruin cut from its description into hard surfels with paint
 * worked out a pixel at a time, and the elf cut as a creature whose surfels bend with all four of their bones, joined
 * into one scene (pond/pixelPond.ts) and drawn by a `PixelStage`. The water is the pond's own (water.ts `Water`,
 * stepped here, pushed about by the elf's shins and feet, rung by taps and rain), handed to the stage each frame with
 * `setWaterField`; the candles' flames are loose glowing blobs and their light the stage's lamps, with the lamps'
 * shadows. The view follows the elf, flat and snapped to the art's pixels, or (Camera: Chase, `?camera=chase`) rides
 * behind her with perspective. The page on the blob engine (WadingPond.tsx) is still the default.
 */

declare global {
  interface Window {
    __pondNext?: {
      ready: boolean
      stage: PixelStage
      surfels: number
      bones: number
      /** Wades `seconds` with `input` (the walk's own forward and turn, or a push in the picture) in steps of a thirtieth, then draws. */
      frame(seconds?: number, input?: Input | Push): void
      /** Wades as `frame` does without drawing. */
      step(seconds: number, input?: Input | Push): void
      read(): Uint8Array
      pond: Pond
      /** Where the elf's middle is in the view box, 0 to 1 across and down. */
      elfOnScreen(): [number, number] | undefined
      /** The water: the largest height of any wet cell over its level (meters), and whether it is at rest. */
      water(): { stir: number; still: boolean }
      /** Lets a drop fall on the water at (x, z). */
      drip(x: number, z: number): void
    }
  }
}

const LOOKS = [{ id: 'forest', label: 'Forest' }, { id: 'dusk', label: 'Dusk' }, { id: 'autumn', label: 'Autumn' }]
const RAIN = [{ id: 0, label: 'None' }, { id: 30, label: 'A few drops' }, { id: 300, label: 'A shower' }]
/** How high the view looks down from, degrees. */
const HEIGHTS = [{ id: 25, label: 'Low' }, { id: 35, label: 'Middle' }, { id: 55, label: 'High' }]
/** How much of the world the picture's height shows, meters, at zoom 1. */
const VIEW_HEIGHT = 8
/** The view starts where the description's camera looks from: over the pond toward the ruin, behind the elf. */
const START_AZIMUTH = POND_SCENE.camera.azimuth
const CAMERAS = [{ id: 'flat', label: 'Flat' }, { id: 'chase', label: 'Chase' }] as const
type CameraId = (typeof CAMERAS)[number]['id']
/** The night behind the ruin, top and bottom (sRGB). */
const NIGHT: [Vec3, Vec3] = [[0.024, 0.035, 0.055], [0.07, 0.1, 0.13]]
/** The moon: the description's light, dimmed for a night where the candles count. */
const MOON = { ...sunAngles(POND_SCENE.light!.from!), sunPower: 0.55, skyLight: 0.32, lamps: 1.4 }
/**
 * The moon's shadow map on a touchscreen, in texels across (2048 elsewhere): the ruin fills the whole map, and drawing it
 * was about half of a frame in software.
 */
const PHONE_SHADOW = 1024
/**
 * How large a flame's blobs are drawn as loose things: they were made to be soft splats, and drawn whole and hard to
 * their full reach a niche of eleven flames was one peach-colored cloud.
 */
const FLAME_GROW = 0.45
/** A tap that moves less than this (CSS pixels) and lifts within this long (ms) lets a drop fall. */
const TAP_MOVE = 6, TAP_TIME = 350

const KEYS: Record<string, [number, number]> = { ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }

export function PondNext() {
  const h1 = useFocusHeading()
  const params = useMemo(() => new URLSearchParams(typeof location === 'undefined' ? '' : location.search), [])
  const calm = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const coarse = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, [])
  const offscreen = params.get('offscreen') === '1'
  const [look, setLook] = useState(() => LOOKS.find((l) => l.id === params.get('look'))?.id ?? 'forest')
  const [stepped, setStepped] = useState(false)
  // where this device opens: its detail, pixel size and block size (shared/device.ts)
  const starts = useMemo(deviceStarts, [])
  const [detail, setDetail] = useState<PondDetailId>(() => (detailAsked(POND_DETAIL as unknown as { id: string; label: string }[], labelNames)?.id as PondDetailId | undefined) ?? byStrength(starts.detail, { high: 'fine', mid: 'full', low: 'light' }))
  const [flicker, setFlicker] = useState(!calm)
  const [shadows, setShadows] = useState(true)
  const [rain, setRain] = useState(0)
  const [ripple, setRipple] = useState(RIPPLE)
  const [styleId, setStyleId] = useState(() => startingStyle(params.get('style')).id)
  const [styleValues, setStyleValues] = useState<Record<string, PixelStyleValues>>(() => {
    const of = startingStyle(params.get('style')), got: PixelStyleValues = {}
    for (const s of pixelStyleSettings(of)) { const text = params.get(s.at), v = text === null ? undefined : settingFromText(s, text); if (v !== undefined) got[s.at] = v }
    return { [of.id]: got }
  })
  const [size, setSize] = useState(starts.px)
  const [motion, setMotion] = useState(0)
  const [theme, setTheme] = useState(() => paletteAsked(params.get('palette')))
  const [themeBy, setThemeBy] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [height, setHeight] = useState(35)
  const [camera, setCamera] = useState<CameraId>(() => (params.get('camera') === 'chase' ? 'chase' : 'flat'))
  const cameraNow = useRef(camera)
  cameraNow.current = camera
  const [playing, setPlaying] = useState(!offscreen)
  const [ready, setReady] = useState<{ scene: PixelScene; elfBone: number; pond: Pond }>()
  const [cutting, setCutting] = useState(true)
  const [seconds, setSeconds] = useState(0)
  const [failed, setFailed] = useState<string>()
  const [note, setNote] = useState('')
  const [bench, setBench] = useState<string[]>()

  const canvas = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<PixelStage | undefined>(undefined)
  const pond = useRef<Pond | undefined>(undefined)
  const keys = useRef(new Set<string>())
  const stick = useRef<Push>({ x: 0, y: 0 })
  const push = (): Push => {
    let x = stick.current.x, y = stick.current.y
    for (const k of keys.current) { x += KEYS[k][0]; y += KEYS[k][1] }
    return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) }
  }

  // the address follows what is picked
  useEffect(() => {
    const url = new URL(location.href), put = (k: string, v: string | undefined) => { if (v) url.searchParams.set(k, v); else url.searchParams.delete(k) }
    put('look', look === 'forest' ? undefined : look)
    put('style', styleId === PIXEL_STYLES[0].id ? undefined : styleId); put('palette', theme === 'none' ? undefined : theme)
    put('camera', camera === 'flat' ? undefined : camera)
    for (const k of [...url.searchParams.keys()]) if (k.startsWith('look.') || k.startsWith('light.')) url.searchParams.delete(k)
    const mine = styleValues[styleId] ?? {}
    for (const s of pixelStyleSettings(startingStyle(styleId))) if (mine[s.at] !== undefined) url.searchParams.set(s.at, settingText(s, mine[s.at]))
    history.replaceState(null, '', url)
  }, [look, styleId, theme, styleValues, camera])

  // the stage
  useEffect(() => {
    let st: PixelStage
    try { st = stage.current = new PixelStage(canvas.current!) } catch (e) { setFailed((e as Error).message); return }
    st.onFrame = (info) => {
      const p = pond.current
      setNote(`${info.surfels.toLocaleString('en-US')} surfels${p ? `, ${Math.round(p.waded)} m waded, the water is ${p.water.still ? 'still' : 'moving'}` : ''}${info.fps ? `, ${info.fps.toFixed(0)} frames a second` : ''}`)
    }
    st.onError = (message) => setFailed(message)
    const seen = new ResizeObserver(() => st.invalidate())
    seen.observe(box.current!)
    return () => { seen.disconnect(); st.dispose(); stage.current = undefined; delete window.__pondNext }
  }, [])

  // The cut takes a few seconds: the ruin and the elf are cut in a worker (pond/pixelPond.worker.ts). The pond itself
  // (its water, the elf's walk and the candles) is made here once: neither the detail nor the elf's look changes it, so
  // the elf keeps wading where it was while the next cut is made.
  useEffect(() => {
    setCutting(true)
    setSeconds(0)
    const began = performance.now()
    const clock = setInterval(() => setSeconds(Math.round((performance.now() - began) / 1000)), 1000)
    const worker = new Worker(new URL('./pond/pixelPond.worker.ts', import.meta.url), { type: 'module' })
    let gone = false
    const cut = new Promise<{ scene: PixelScene; elfBone: number }>((resolve, reject) => {
      worker.onerror = (e) => reject(new Error(`the cut stopped (${e.message || 'no reason given'}). This device may not have the memory for this detail: try a lower one`))
      worker.onmessage = (ev: MessageEvent<{ id: number; scene: PixelScene; elfBone: number } | { id: number; error: string }>) => ('error' in ev.data ? reject(new Error(ev.data.error)) : resolve(ev.data))
    })
    const job: PondCutJob = { id: 0, detail, look }
    worker.postMessage(job)
    // the pond, after a moment so the waiting mark is up first (its elf only lends its bones: a few blobs will do)
    const made = new Promise<Pond>((resolve) => setTimeout(() => {
      const p = pond.current ?? new Pond({ spacing: 0.02, look, elfBlobs: 2000, ruin: false })
      p.falling.actor.skeleton.update()
      resolve(p)
    }, 30))
    Promise.all([cut, made]).then(([c, p]) => {
      if (gone) return
      // more discs than a phone is handed (diorama/phoneBudget.ts): never sent to the card, the next detail down is cut
      const at = POND_DETAIL.findIndex((d) => d.id === detail)
      if (coarse && overPhone(c.scene.count) && at > 0) { clearInterval(clock); setStepped(true); setDetail(POND_DETAIL[at - 1].id); return }
      clearInterval(clock)
      pond.current = p
      setReady({ ...c, pond: p })
      setCutting(false)
      setFailed(undefined)
    }, (e: Error) => { if (!gone) { clearInterval(clock); setCutting(false); setFailed(e.message) } })
    return () => { gone = true; clearInterval(clock); worker.terminate() }
  }, [detail, look])

  useEffect(() => { if (pond.current) pond.current.calm = !flicker }, [flicker, ready])
  useEffect(() => { if (pond.current) pond.current.rain = rain }, [rain, ready])

  // what plays the pond: the walk and the water stepped by the stage's own clock, the pose copied onto the cut's bones,
  // the water's heights handed over, and the view following the elf. Off screen (the checks), it is stepped by `frame` alone.
  useEffect(() => {
    const st = stage.current
    if (!st || !ready) return
    const p = ready.pond, elfBone = ready.elfBone
    const lookAt = () => pondLookAt(p.walker.x, p.walker.z, p.walker.heading)
    let last = NaN, cam = lookAt(), chase: Chase = chased(undefined, p.walker, 0)
    const advance = (dt: number, input: Input) => { p.update(dt, input); cam = followed(cam, lookAt(), dt); chase = chased(chase, p.walker, dt) }
    // a push in the flat view wades the elf that way across the picture; in the chase view it is the walk's own: up walks on, right turns right
    const steered = (q: Push): Input => {
      if (cameraNow.current === 'chase') return steerChase(q)
      const s = steer(q, (st.view.azimuth * Math.PI) / 180 + Math.PI)
      return s.go < 0.01 ? { forward: 0, turn: 0 } : { forward: 0, turn: 0, aim: s.aim, go: s.go }
    }
    const fov = () => { const b = box.current; return b && b.clientWidth < b.clientHeight ? CHASE_FOV_NARROW : CHASE_FOV }
    const player: PixelPlayer = {
      // the wading never loops: its clock just runs on
      loop: 1e6,
      sky: NIGHT,
      view: { target: cam, azimuth: START_AZIMUTH, elevation: height, distance: 40, height: VIEW_HEIGHT },
      pose: (sk, t) => {
        if (!offscreen) {
          const dt = Number.isFinite(last) ? Math.max(0, Math.min(0.1, t - last)) : 0
          advance(dt, steered(push()))
        }
        last = t
        copyPondPose(p, sk, elfBone)
      },
      lights: () => pondLamps(p),
      target: () => cam,
      camera: () => (cameraNow.current === 'chase' ? { ...chaseView(chase), fov: fov() } : undefined),
    }
    const kept = !!window.__pondNext
    try { st.setScene(withPond(ready.scene, p, ripple), player, kept) } catch (e) { setFailed((e as Error).message); return }
    // the water is the pond's own: the stage reads its heights each frame (the same array, stepped in place)
    st.setWaterField({ heights: p.water.h })
    // the flames and the rain are loose things drawn where their bones stand, in their own colors
    st.setExtras([{ ...(p.flames as LooseActor), grow: FLAME_GROW }, p.falling.actor as LooseActor])
    let at = 0
    const step = (seconds: number, input: Input | Push = { forward: 0, turn: 0 }) => {
      const steps = Math.ceil(seconds * 30)
      for (let k = 0; k < steps; k++) advance(seconds / steps, 'x' in input ? steered(input) : input)
      at += seconds
    }
    const frame = (seconds = 0, input: Input | Push = { forward: 0, turn: 0 }) => { step(seconds, input); st.frame(at) }
    if (offscreen) frame(0)
    window.__pondNext = {
      ready: true, stage: st, surfels: ready.scene.count, bones: ready.scene.bones.length, frame, step, read: () => st.read(), pond: p,
      elfOnScreen: () => {
        const q = st.screenAt([p.walker.x, WATER_LEVEL + 0.8, p.walker.z]), r = box.current?.getBoundingClientRect()
        return q && r ? [(q.x - r.left) / r.width, (q.y - r.top) / r.height] : undefined
      },
      water: () => ({ stir: waterStir(p), still: p.water.still }),
      drip: (x, z) => p.drip(x, z),
    }
    // `?bench=1`: times a frame with one thing switched off at a time, for a device that draws slowly (pixelBench.ts)
    if (params.get('bench') === '1' && !offscreen) {
      const light = { ...MOON, ...startingStyle('pixel').light, lampShadow: 1, shadowSize: 2048, shadowEvery: 1 }, extras = [{ ...(p.flames as LooseActor), grow: FLAME_GROW }, p.falling.actor as LooseActor]
      const lit = (name: string, l: Parameters<PixelStage['setLight']>[0]): BenchCase => ({ name, on: () => st.setLight(l), off: () => { st.setLight(null); st.setLight(light) } })
      const looked = (name: string, l: Partial<typeof DEFAULT_PIXEL_LOOK>): BenchCase => ({ name, on: () => st.setLook(l), off: () => st.setLook({ size: 2, paint: true, settle: DEFAULT_PIXEL_LOOK.settle, halo: DEFAULT_PIXEL_LOOK.halo, water: DEFAULT_PIXEL_LOOK.water }) })
      const cases: BenchCase[] = [
        { name: 'as it is', on: () => {}, off: () => {} },
        lit('lamps cast no shadows', { lampShadow: 0 }),
        lit('no lamps', { lamps: 0, lampShadow: 0 }),
        lit('no dark corners', { corners: 0 }),
        lit('moon shadow map 1024', { shadowSize: 1024 }),
        lit('moon shadow map 512', { shadowSize: 512 }),
        lit('moon shadow map 1024, every other frame', { shadowSize: 1024, shadowEvery: 2 }),
        lit('moon shadow map 1024, every fourth frame', { shadowSize: 1024, shadowEvery: 4 }),
        lit('no light at all (no shadow map)', null),
        looked('water: no mirror, no caustics', { water: { ...DEFAULT_PIXEL_LOOK.water, mirror: 0, caustics: 0 } }),
        looked('no water pass', { water: undefined as never }),
        looked('no glow halo', { halo: 0 }),
        looked('discs not settled', { settle: 0 }),
        looked('no paint a pixel at a time', { paint: false }),
        looked('pixel size 4', { size: 4 }),
        looked('pixel size 1', { size: 1 }),
        { name: 'no flames or rain', on: () => st.setExtras([]), off: () => st.setExtras(extras) },
      ]
      let bt = 0, held = false
      const timer = setTimeout(() => {
        st.pause()
        st.setLight(light)
        const said: string[] = [`${ready.scene.count.toLocaleString('en-US')} surfels, art ${st.info.art.join(' × ')}`]
        const t0 = performance.now()
        for (let i = 0; i < 60; i++) advance(1 / 30, { forward: 1, turn: 0 })
        said.push(`${((performance.now() - t0) / 60).toFixed(1).padStart(6)} ms          the page's own step (wading), no drawing`)
        setBench([...said])
        const still = { name: 'the scene held still (no step, same bones)', on: () => { held = true }, off: () => { held = false } }
        void benchStage(st, () => st.frame(held ? bt : (bt += 1 / 30)), [...cases, still], (line) => { said.push(line); setBench([...said]) }, Number(params.get('frames')) || 20).then(() => { said.push('done'); setBench([...said]) })
      }, 1500)
      return () => clearTimeout(timer)
    }
  }, [ready, offscreen, ripple]) // eslint-disable-line react-hooks/exhaustive-deps

  // the camera, the view's height and zoom. Back from the chase, the flat view looks the way the chase did, turned to the nearest whole step
  useEffect(() => {
    const st = stage.current
    if (!st || !ready) return
    if (camera === 'flat') st.setView({ fov: 0, distance: undefined, azimuth: st.view.fov ? (Math.round(st.view.azimuth / 45) * 45) % 360 : st.view.azimuth, elevation: height, zoom })
    else st.setView({ zoom })
    if (offscreen) st.frame(st.time)
  }, [height, zoom, ready, camera]) // eslint-disable-line react-hooks/exhaustive-deps

  // the style and the finish, with the moon and the candles laid under the style's own light
  const plain = startingStyle(styleId), mine = styleValues[styleId]
  const style = useMemo(() => styleWith(plain, mine), [plain, mine])
  useEffect(() => {
    const st = stage.current
    if (!st) return
    st.setStyle(style)
    if (style.light !== null) st.setLight({ ...MOON, ...style.light, lampShadow: shadows ? 1 : 0, shadowSize: coarse ? PHONE_SHADOW : 2048, shadowEvery: coarse && !offscreen ? 2 : 1 })
    st.setLook(motion ? { size, hold: motion } : { size })
    if (calm) st.setLook({ hold: 0, screen: calmScreen(style) })
    if (offscreen && ready) st.frame(st.time)
  }, [style, size, motion, ready, shadows]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { stage.current?.setPalette(paletteColors(theme), themeBy) }, [theme, themeBy])
  useEffect(() => { if (!offscreen) { if (playing) stage.current?.play(); else stage.current?.pause() } }, [playing, ready, offscreen])

  // the keys wade the elf from anywhere on the page, except where they already mean something (typing, a slider, tabs)
  useEffect(() => {
    const mine = (e: KeyboardEvent) => { const t = e.target; return !(t instanceof HTMLElement && (t.isContentEditable || t.closest('input, textarea, select, [role=tab], [role=slider]'))) }
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !mine(e)) return
      if (e.code === 'KeyE') { pond.current?.wave(); return }
      if (!KEYS[e.code]) return
      e.preventDefault()
      keys.current.add(e.code)
    }
    const up = (e: KeyboardEvent) => { keys.current.delete(e.code) }
    const clear = () => { keys.current.clear(); stick.current = { x: 0, y: 0 } }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', clear) }
  }, [])

  // a tap that hardly moves lets a drop fall where it meets the water
  const tap = useRef<{ x: number; y: number; t: number } | null>(null)
  const dropAt = (clientX: number, clientY: number) => {
    const ray = stage.current?.rayAt(clientX, clientY), p = pond.current
    if (!ray || !p || ray.dir[1] > -0.02) return
    const k = (WATER_LEVEL - ray.origin[1]) / ray.dir[1]
    if (stage.current!.view.fov && k < 0) return
    const x = ray.origin[0] + ray.dir[0] * k, z = ray.origin[2] + ray.dir[2] * k
    if (p.water.wetAt(x, z)) p.drip(x, z)
  }

  const zoomBy = (way: 1 | -1) => setZoom((z) => ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(z) + way))])
  const waiting = cutting || !ready
  return (
    <div className="pb-4">
      <Crumbs here="Wading Pond" parent={{ label: 'Experiments', href: href({ page: 'experiments' }) }} />
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2 pt-4 pb-6">
        <h1 ref={h1} tabIndex={-1} className="font-display text-4xl outline-none sm:text-5xl">Wading Pond</h1>
        <p className="max-w-xl text-lg text-ink-muted">
          Wade the elf through a shallow pond in a ruin by candlelight, drawn as sharp pixel art. Every ring on the water
          comes from a foot going in or a leg pushing through. This is the new renderer, still being built; the page you
          know is <a href="/experiments/wading-pond/" className="underline decoration-rule underline-offset-2 hover:text-accent">here</a>.
        </p>
      </header>
      <Workbench
        viewLabel="Pond"
        fullScreenAt="top-3 left-3 max-sm:top-2 max-sm:left-2"
        view={
          <div ref={box} data-testid="pond-next-view" className="absolute inset-0 touch-none overflow-hidden bg-black"
            tabIndex={0} role="group" aria-label="The pond: Enter lets a drop fall in front of the elf"
            onKeyDown={(ev) => {
              // the keyboard's tap: a drop a step ahead of the elf
              const p = pond.current
              if (ev.key !== 'Enter' || !p) return
              p.drip(p.walker.x + Math.sin(p.walker.heading) * 0.8, p.walker.z + Math.cos(p.walker.heading) * 0.8)
            }}
            onPointerDown={(ev) => { tap.current = { x: ev.clientX, y: ev.clientY, t: ev.timeStamp } }}
            onPointerUp={(ev) => {
              const t = tap.current
              tap.current = null
              if (!t || ev.timeStamp - t.t > TAP_TIME || Math.hypot(ev.clientX - t.x, ev.clientY - t.y) > TAP_MOVE) return
              if ((ev.target as HTMLElement).closest('button, [data-stick]')) return
              dropAt(ev.clientX, ev.clientY)
            }}
          >
            <canvas ref={canvas} className="absolute block max-w-none" style={{ imageRendering: 'pixelated' }} role="img"
              aria-label={camera === 'chase'
                ? 'An elf wading in a shallow pond in front of ruined arches, candles burning in a niche, seen from just behind her. Up and down wade on and back, left and right turn; E waves; a tap on the water, or Enter, lets a drop fall.'
                : 'An elf wading in a shallow pond in front of ruined arches, candles burning in a niche, seen from above. Arrow keys or W, A, S and D wade the way they point on the screen; E waves; a tap on the water, or Enter, lets a drop fall.'} />
            {failed && <p role="alert" className="absolute inset-x-3 top-3 rounded-lg bg-paper/90 px-3 py-2 text-sm text-ink" data-testid="pond-next-failed">Could not draw the pond: {failed}. <button type="button" className="underline" onClick={() => location.reload()}>Load the page again</button></p>}
            {waiting && !failed && <LoadingMark testid="pond-next-loading" />}
            {bench && <pre className="absolute inset-x-1 top-1 z-10 overflow-auto rounded bg-black/80 p-2 font-mono text-[10px] leading-tight text-white" data-testid="pond-next-bench">{bench.join('\n')}</pre>}
            <div data-stick><Stick testid="pond-next-stick" onChange={(v) => { stick.current = { x: v.turn, y: v.forward } }} /></div>
            <div className="absolute right-3 bottom-3">
              <Button onClick={() => pond.current?.wave()} className="rounded-full bg-paper/85 font-medium text-ink shadow-sm backdrop-blur-sm hover:bg-paper">Wave</Button>
            </div>
            <p aria-hidden className="pointer-events-none absolute top-2 right-2 rounded-full bg-paper/80 px-2.5 py-0.5 text-xs text-ink backdrop-blur-sm">
              {camera === 'chase' ? (coarse ? 'up wades on, sideways turns · tap the water' : 'up and down wade, left and right turn · click the water') : coarse ? 'push the stick the way to wade · tap the water' : 'arrow keys or WASD wade that way · click the water'}
            </p>
          </div>
        }
        status={<span role="status" data-testid="pond-next-status">{failed ? `Could not draw: ${failed}` : waiting ? `Filling the pond…${seconds ? ` ${seconds} s` : ''}` : note || (ready ? `${ready.scene.count.toLocaleString('en-US')} surfels` : '')}</span>}
        tabsLabel="Options"
        tabs={[
          {
            id: 'water', label: 'Water & Light', content: (
              <div className={TAB_SECTIONS}>
                <Field label="Rain">
                  <Select testId="pond-next-rain" value={String(rain)} onChange={(v) => setRain(Number(v))} options={RAIN.map((r) => ({ id: String(r.id), label: r.label }))} />
                </Field>
                <Slider label="Ripple strength" value={ripple} min={1} max={5} step={0.5} onChange={setRipple} format={(v) => `${v}×`} />
                <div className="grid gap-2">
                  <Toggle label="Candles flicker" checked={flicker} onChange={setFlicker} />
                  <Toggle label="Candles cast shadows" checked={shadows} onChange={setShadows} />
                </div>
                <div className="grid gap-3">
                  <Field label="Elf">
                    <Select testId="pond-next-look" value={look} onChange={setLook} options={LOOKS} />
                  </Field>
                </div>
                <p className="text-xs text-ink-faint">A click or tap on the water lets one drop fall there; Enter on the view drops one in front of the elf.</p>
              </div>
            ),
          },
          {
            id: 'style', label: 'Style', content: (
              <div className={TAB_SECTIONS}>
                <PixelStyleControls prefix="pond-next" styleId={styleId} onStyle={setStyleId} values={styleValues} onValues={setStyleValues} size={size} onSize={setSize}
                  palette={theme} onPalette={setTheme} strength={themeBy} onStrength={setThemeBy} motion={motion} onMotion={setMotion} calm={calm} />
              </div>
            ),
          },
          {
            id: 'view', label: 'View', content: (
              <div className={TAB_SECTIONS}>
                <div className="grid gap-3">
                  <Field label="Camera">
                    <Select testId="pond-next-camera" value={camera} onChange={(v) => setCamera(v as CameraId)} options={CAMERAS.map((c) => ({ id: c.id, label: c.label }))} />
                  </Field>
                  <Field label="Look down from">
                    <Select testId="pond-next-height" disabled={camera === 'chase'} value={String(height)} onChange={(v) => setHeight(Number(v))} options={HEIGHTS.map((h) => ({ id: String(h.id), label: h.label }))} />
                  </Field>
                  <div className="flex flex-wrap gap-1.5">
                    <Button small disabled={camera === 'chase'} onClick={() => { stage.current?.turn(-1); if (offscreen) stage.current?.frame(stage.current.time) }}>Turn left</Button>
                    <Button small disabled={camera === 'chase'} onClick={() => { stage.current?.turn(1); if (offscreen) stage.current?.frame(stage.current.time) }}>Turn right</Button>
                    <Button small onClick={() => zoomBy(-1)}>Zoom out</Button>
                    <Button small onClick={() => zoomBy(1)}>Zoom in</Button>
                  </div>
                  <p className="text-xs text-ink-faint">
                    {camera === 'chase'
                      ? 'The camera rides behind the elf with perspective and swings round after her: up wades on, down backs up, left and right turn. Fine detail shimmers as it moves, since a view with perspective cannot hold still on the art\'s pixels.'
                      : 'The view follows the elf and turns only when you turn it, so a push on the keys or the stick wades the elf that way across the picture.'}
                  </p>
                </div>
                <Field label="Detail">
                  <Select testId="pond-next-detail" value={detail} onChange={(v) => { const d = POND_DETAIL.find((x) => x.id === v)!; setStepped(false); setDetail(d.id); writeDetail(d.id) }} options={POND_DETAIL.map((d) => ({ id: d.id, label: d.label }))} />
                  {stepped && <p className="mt-1.5 text-xs text-ink-faint" data-testid="pond-next-detail-held">{PHONE_STEPPED}</p>}
                </Field>
                <Toggle label="Play" checked={playing} onChange={setPlaying} />
                <p className="text-xs leading-relaxed text-ink-faint">
                  Not here yet, still on the page you know: the moonbeams through the arches, and the lens's focus blur.
                </p>
              </div>
            ),
          },
        ]}
      />
    </div>
  )
}
