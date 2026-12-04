import { byStrength, deviceStarts } from '../shared/device.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { LoadingMark } from '../shared/BlobLoader.tsx'
import { Button, Field, Select, Toggle } from '../shared/ui.tsx'
import { TAB_SECTIONS, Workbench } from '../shared/Workbench.tsx'
import { FRAMES_TO_FORGET, crashRemembered, forgetCrash, graphicsOff, rememberCrash, sessionStore } from '../shared/crashMemory.ts'
import { Crumbs, useFocusHeading } from './Shell.tsx'
import { href } from './routes.ts'
import { ResetViewButton, ViewButtons, useViewGestures, type DragKind } from './diorama/viewGestures.tsx'
import { PHONE_STEPPED, densityOf, heldSpacing, overPhone } from './diorama/phoneBudget.ts'
import { PixelStyleControls, calmScreen, paletteAsked, paletteColors, startingStyle } from './styles/PixelStyleControls.tsx'
import { TimeControls } from './styles/SceneControls.tsx'
import { TIMES, type TimeId } from '../splat-engine/timeOfDay.ts'
import { SkyEase } from '../splat-engine/skyRecipes.ts'
import { PIXEL_STYLES, PixelStage, pixelPlayerFor, pixelStyleSettings, playableScene, settingFromText, settingText, styleWith, type LooseActor, type PixelGlassLook, type PixelStyleValues, type Vec3 } from '../splat-engine/pixel/index.ts'
import { GLOBE_SCENES } from './globe/globeScene.ts'
import { GLOBE_DETAILS, type GlobeCutDone, type GlobeCutJob, type GlobeDetail } from './globe/pixelGlobe.ts'
import { Flurry } from './globe/flurry.ts'
import { flakeBlobs, placeFlakes, stillActor, type Globe } from './globe/snow.ts'
import type { Blobs } from '../splat-core/blobs.ts'

declare global {
  interface Window {
    __globeNext?: { ready: boolean; stage: PixelStage; snow: Flurry; globe: Globe; surfels: number; shake: (strength?: number) => void; tilt: (degrees: number) => void; frame: (seconds?: number) => void; read: () => Uint8Array; onScreen: (p: readonly number[]) => [number, number] | undefined }
  }
}

/**
 * Snow Globe on the pixel renderer (`/experiments/snow-globe/?engine=new`; the old page stays the default): a Diorama
 * scene cut sharp under a dome of real glass on a turned wooden plinth, its land fitted to the dome's floor
 * (globe/globeScene.ts), and snow that a shake stirs evenly through the water (globe/flurry.ts).
 */

/** How much snow, in flakes. */
const AMOUNTS = [{ id: 'flurry', label: 'A flurry', count: 1500 }, { id: 'snow', label: 'Snow', count: 3500 }, { id: 'blizzard', label: 'Blizzard', count: 7000 }] as const
/** A flake's radius, as a share of the dome's: about an art pixel across at the starting view. */
const FLAKE = 0.0055
/** How much of its own white a flake keeps whatever the light (a byte): enough to read as snow at night. */
const FLAKE_KEEP = 90
/** How far the globe is tipped to each side when it is shaken by hand, in degrees. */
const TILT = 45
/** How much of the globe's turning the water does not follow (all of it: 1), which is how fast it turns as the globe sees it. */
const WATER_LAG = 0.85
/**
 * How the globe is moved in the hand, as moments (seconds) and how far it is tipped then (shares of `TILT`, toward the
 * side the shake goes first): a hard shake goes to one side, the other, and both again; a tap once each way; a gentle
 * tilt goes over slowly, waits and comes back.
 */
const MOVES = {
  hard: [[0, 0], [0.24, 1], [0.62, -1], [1, 1], [1.38, -1], [1.74, 0]],
  tap: [[0, 0], [0.24, 0.8], [0.62, -0.8], [0.95, 0]],
  gentle: [[0, 0], [0.9, 1], [1.5, 1], [2.5, 0]],
} as const
type Move = keyof typeof MOVES
/** How far a move has the globe tipped `since` seconds after it began (eased between its moments), and which stretch it is in; undefined once it is over. */
function tippedAt(move: Move, since: number): { share: number; stretch: number } | undefined {
  const keys = MOVES[move]
  for (let i = 1; i < keys.length; i++) {
    if (since >= keys[i][0]) continue
    const u = (since - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]), e = u * u * (3 - 2 * u)
    return { share: keys[i - 1][1] + (keys[i][1] - keys[i - 1][1]) * e, stretch: i }
  }
  return undefined
}
/** The ways across, up and into a picture seen from `azimuth` and `elevation` and tipped `roll` (degrees): the stage's own. */
function waysOf(azimuth: number, elevation: number, roll: number): [Vec3, Vec3, Vec3] {
  const a = (azimuth * Math.PI) / 180, e = (elevation * Math.PI) / 180, r = (roll * Math.PI) / 180
  const fwd: Vec3 = [-Math.sin(a) * Math.cos(e), -Math.sin(e), -Math.cos(a) * Math.cos(e)], right: Vec3 = [Math.cos(a), 0, -Math.sin(a)]
  const up: Vec3 = [right[1] * fwd[2] - right[2] * fwd[1], right[2] * fwd[0] - right[0] * fwd[2], right[0] * fwd[1] - right[1] * fwd[0]]
  const c = Math.cos(r), n = Math.sin(r)
  return [[0, 1, 2].map((i) => right[i] * c + up[i] * n) as Vec3, [0, 1, 2].map((i) => up[i] * c - right[i] * n) as Vec3, fwd]
}
/** A phone's shake, in meters a second squared, past which it counts, and how much more makes the hardest shake. */
const MOTION_FROM = 13, MOTION_SPAN = 22
/** The room the globe stands in, behind it: top and bottom, sRGB 0 to 1. */
const ROOM: [Vec3, Vec3] = [[0.2, 0.18, 0.28], [0.06, 0.05, 0.09]]
/** How the dome's glass is drawn: a bright lit edge, strong glints, and only a little of the sun's light colored by it. */
const GLOBE_GLASS: PixelGlassLook = { bend: 2, tint: 0.6, shine: 1.4, rim: 1, shade: 0.4 }
/** The picture's height at the start, as a share of the dome's radius (the plinth under it included). */
const VIEW_SPAN = 2.75
/** A phone draws the sun's map at this size, every other frame. */
const PHONE_SHADOW = 1024

type Motion = { requestPermission?: () => Promise<'granted' | 'denied'> }
const one = <T extends { id: string }>(list: readonly T[], q: string | null): T['id'] | undefined => list.find((x) => x.id === q)?.id

export function SnowGlobeNext() {
  const h1 = useFocusHeading()
  const params = useMemo(() => new URLSearchParams(typeof location === 'undefined' ? '' : location.search), [])
  const calm = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const coarse = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, [])
  const offscreen = params.get('offscreen') === '1'
  const [scene, setScene] = useState(() => one(GLOBE_SCENES, params.get('scene')) ?? GLOBE_SCENES[0].id)
  const [time, setTime] = useState<TimeId | undefined>(() => one(TIMES, params.get('time')))
  // where this device opens: its detail, pixel size and block size (shared/device.ts)
  const starts = useMemo(deviceStarts, [])
  const [detail, setDetail] = useState<GlobeDetail>(() => one(GLOBE_DETAILS, params.get('detail')) ?? byStrength(starts.detail, { high: 'finest', mid: 'fine', low: 'standard' }))
  const [stepped, setStepped] = useState(false)
  // a phone's picture has fewer art pixels for the same dome, so it starts with fewer flakes
  const [amount, setAmount] = useState(() => one(AMOUNTS, params.get('snow')) ?? (coarse ? 'flurry' : 'snow'))
  const [glass, setGlass] = useState(() => params.get('glass') !== '0')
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
  const [drag, setDrag] = useState<DragKind>('turn')
  const [playing, setPlaying] = useState(!offscreen && !calm)
  const [cut, setCut] = useState<GlobeCutDone & { key: string }>()
  const [cutting, setCutting] = useState(true)
  const [seconds, setSeconds] = useState(0)
  const [failed, setFailed] = useState<string>()
  const [noGraphics, setNoGraphics] = useState(false)
  const [checked, setChecked] = useState(false)
  const [lighter, setLighter] = useState(false)
  const [note, setNote] = useState('')
  const [lying, setLying] = useState(0)
  const [devMotion, setDevMotion] = useState<'off' | 'on' | 'refused'>('off')
  const label = GLOBE_SCENES.find((s) => s.id === scene)!.label
  const flakes = AMOUNTS.find((a) => a.id === amount)!.count

  const canvas = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<PixelStage | undefined>(undefined)
  const snow = useRef<Flurry | undefined>(undefined)
  /** The flakes as a loose actor on the stage: their blobs follow the snow each frame. */
  const flakeActor = useRef<(LooseActor & { blobs: Blobs }) | undefined>(undefined)
  /** The move the globe is going through in the hand: which, when it began (on the wall clock, seconds), which side first and how hard. */
  const moved = useRef<{ move: Move; at: number; side: number; strength: number; stretch: number } | null>(null)
  /** For a check or a still: the globe held tipped this many degrees. */
  const held = useRef(0)
  const drawn = useRef(0)
  const onShow = useRef({ detail })
  onShow.current = { detail }
  const fail = (message: string) => { setFailed(message); rememberCrash(sessionStore(), { page: 'globe', ...onShow.current, message }) }

  // after the graphics were lost in this tab the page opens at the lightest detail (shared/crashMemory.ts)
  useEffect(() => {
    if (crashRemembered(sessionStore(), 'globe')) { setDetail('standard'); setLighter(true) }
    setChecked(true)
  }, [])

  // the address keeps what is on show
  useEffect(() => {
    const url = new URL(location.href), put = (k: string, v: string | undefined) => { if (v) url.searchParams.set(k, v); else url.searchParams.delete(k) }
    put('scene', scene); put('time', time); put('snow', amount); put('glass', glass ? undefined : '0')
    put('style', styleId === PIXEL_STYLES[0].id ? undefined : styleId); put('palette', theme === 'none' ? undefined : theme)
    for (const k of [...url.searchParams.keys()]) if (k.startsWith('look.') || k.startsWith('light.')) url.searchParams.delete(k)
    const mine = styleValues[styleId] ?? {}
    for (const s of pixelStyleSettings(startingStyle(styleId))) if (mine[s.at] !== undefined) url.searchParams.set(s.at, settingText(s, mine[s.at]))
    history.replaceState(null, '', url)
  }, [scene, time, amount, glass, styleId, theme, styleValues])

  // the stage
  useEffect(() => {
    let st: PixelStage
    try { st = stage.current = new PixelStage(canvas.current!) } catch (e) { if (graphicsOff()) setNoGraphics(true); else setFailed((e as Error).message); return }
    st.onFrame = (info) => {
      setNote(`${info.surfels.toLocaleString('en-US')} surfels${info.fps ? `, ${info.fps.toFixed(0)} frames a second` : ''}`)
      if (info.surfels && ++drawn.current === FRAMES_TO_FORGET) forgetCrash(sessionStore())
    }
    st.onError = (message) => fail(message)
    const seen = new ResizeObserver(() => st.invalidate())
    seen.observe(box.current!)
    return () => { seen.disconnect(); st.dispose(); stage.current = undefined; delete window.__globeNext }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // the cut, in a worker: the scene, its glass and its plinth (globe/pixelGlobe.worker.ts)
  useEffect(() => {
    if (!checked) return
    const per = GLOBE_DETAILS.find((d) => d.id === detail)!.per
    setCutting(true); setSeconds(0); setFailed(undefined); setStepped(false)
    const began = performance.now()
    const clock = setInterval(() => setSeconds(Math.round((performance.now() - began) / 1000)), 1000)
    const worker = new Worker(new URL('./globe/pixelGlobe.worker.ts', import.meta.url), { type: 'module' })
    const job: GlobeCutJob = { id: 0, scene, per, time }
    worker.onerror = (e) => { clearInterval(clock); setCutting(false); fail(`the cut stopped (${e.message || 'no reason given'}). This device may not have the memory for this detail: try a lower one`) }
    worker.onmessage = (ev: MessageEvent<GlobeCutDone | { id: number; error: string }>) => {
      const m = ev.data
      if ('error' in m) { clearInterval(clock); setCutting(false); setFailed(m.error); return }
      // more discs than a phone is handed (diorama/phoneBudget.ts): never sent to the card, cut again within the budget
      if (coarse && overPhone(m.scene.count)) {
        const lighter = heldSpacing(m.spacing, densityOf(m.scene.count, m.spacing))
        if (lighter > m.spacing * 1.01) { setStepped(true); worker.postMessage({ ...job, spacing: lighter }); return }
      }
      clearInterval(clock)
      setCutting(false)
      setCut({ ...m, key: `${scene} ${time ?? ''} ${detail}` })
    }
    worker.postMessage(job)
    return () => { clearInterval(clock); worker.terminate() }
  }, [scene, time, detail, checked]) // eslint-disable-line react-hooks/exhaustive-deps

  // the snow: made for each cut and amount, lying at first (or, unless the device asks for less motion, mid-shake)
  const [snowKey, setSnowKey] = useState('')
  useEffect(() => {
    if (!cut) return
    const { globe } = cut
    const c = playableScene(cut.doc, { time }).compiled
    const top = globe.center[1] + globe.radius, least = 0
    const s = new Flurry(globe, flakes, (x, z) => { const g = c.ground(x, z, top, globe.floor); return Number.isFinite(g) ? g : least }, globe.radius * FLAKE, 11, 96, least)
    snow.current = s
    // snow keeps some of its own white whatever the light, as weather does (no light of its own)
    const blobs = flakeBlobs(s)
    blobs.color.fill(1)
    const actor = { ...stillActor(blobs, 'snow'), weather: true, glow: new Uint8Array(s.count).fill(FLAKE_KEEP) } as LooseActor & { blobs: Blobs; skeleton: { update(): void } }
    actor.skeleton.update()
    flakeActor.current = actor
    if (!calm && !offscreen) s.shake(0.7, [1, 0])
    setSnowKey(`${cut.key} ${flakes} ${performance.now()}`)
  }, [cut, flakes]) // eslint-disable-line react-hooks/exhaustive-deps

  // what plays the scene: its own pose, lamps and fires (the engine's scene player), the snow moved on by the stage's
  // clock, and the globe rocking on its base after a shake
  useEffect(() => {
    const st = stage.current, s = snow.current, flakesOn = flakeActor.current
    if (!st || !cut || !s || !flakesOn) return
    const { globe } = cut
    const playable = playableScene(cut.doc, { time })
    const R = globe.radius, target: Vec3 = [globe.center[0], globe.floor + R * 0.38, globe.center[2]]
    const azimuth = playable.played.views[0].orbit.azimuth
    // the scene in the room: its own backdrop and its own sky's place are the room's, and the view the globe's
    const played = { ...playable.played, sky: [ROOM[0].map((c) => c * 255), ROOM[1].map((c) => c * 255)] as never, views: [{ orbit: { target, azimuth, elevation: 14, distance: R * 6 } }] }
    const ease = new SkyEase()
    const { player, scenePlayer } = pixelPlayerFor(st, played, cut.scene.bones, { sky: ease, weather: false, overhead: false, calm, offscreen })
    Object.assign(player.view, { height: R * VIEW_SPAN })
    const base = player.pose
    let last = NaN, roll = 0
    // where the globe is tipped about: a little over its floor, so it stays in the picture as a hand turns it
    const foot: Vec3 = [globe.center[0], globe.floor + R * 0.15, globe.center[2]]
    const advance = (dt: number) => {
      const before = s.moving > 0 || s.settled < s.count
      if (dt > 0) s.step(dt)
      if (before) { placeFlakes(s, flakesOn.blobs); st.reshape(flakesOn) }
    }
    player.pose = (sk, t) => {
      base(sk, t)
      if (!offscreen) {
        // the stage's clock runs round the loop: a step back past its start is the rest of a loop
        let dt = Number.isFinite(last) ? t - last : 0
        if (dt < 0) dt += player.loop
        advance(Math.min(dt, 0.1))
      }
      const turned = Number.isFinite(last) ? Math.min(Math.abs(t - last) || 1 / 60, 0.1) : 1 / 60
      last = t
      // shaken by hand, the globe is tipped to one side and the other about a point low in it: the view is tipped, that point kept
      // where it is in the picture, and the snow feels which way is down
      const m = moved.current
      let next = held.current
      if (m && !calm && !offscreen) {
        const now = tippedAt(m.move, performance.now() / 1000 - m.at)
        if (!now) moved.current = null
        else {
          next = now.share * TILT * m.side
          // each time the hand turns back the other way, the snow is thrown again
          if (m.move !== 'gentle' && now.stretch !== m.stretch && now.stretch < MOVES[m.move].length - 1) { s.shake(m.strength, [now.stretch % 2 ? m.side : -m.side, 0]); m.stretch = now.stretch }
        }
      }
      // the water stays as it was while the globe turns round it: to the globe, it turns the other way
      if (next === roll) { if (s.spin[0] || s.spin[1] || s.spin[2]) s.spin = [0, 0, 0] }
      if (next !== roll) {
        const v = st.view, [r0, u0, f0] = waysOf(v.azimuth, v.elevation, roll), [r1, u1] = waysOf(v.azimuth, v.elevation, next)
        const d = [0, 1, 2].map((i) => foot[i] - v.target[i]), dot = (w: Vec3) => d[0] * w[0] + d[1] * w[1] + d[2] * w[2]
        const across = dot(r0), up = dot(u0), into = dot(f0)
        st.setView({ roll: next, target: [0, 1, 2].map((i) => foot[i] - r1[i] * across - u1[i] * up - f0[i] * into) as Vec3 })
        const rate = (((next - roll) * Math.PI) / 180 / Math.max(turned, 1 / 120)) * WATER_LAG
        s.spin = [-f0[0] * rate, -f0[1] * rate, -f0[2] * rate]
        roll = next
        const lean = (next * Math.PI) / 180, a = (v.azimuth * Math.PI) / 180
        s.down = [Math.cos(a) * Math.sin(lean), -Math.cos(lean), -Math.sin(a) * Math.sin(lean)]
      }
    }
    const same = window.__globeNext?.globe === globe
    try { st.setScene(cut.scene, player, !!window.__globeNext && Math.abs(window.__globeNext.globe.radius - R) < 1e-6) } catch (e) { fail((e as Error).message); return }
    placeFlakes(s, flakesOn.blobs)
    st.setExtras([...scenePlayer.extras, flakesOn])
    drawn.current = 0
    if (!same) setZoom(1)
    let at = 0
    const frame = (seconds = 0) => { if (seconds > 0) advance(seconds); at += seconds; st.frame(at) }
    window.__globeNext = {
      ready: true, stage: st, snow: s, globe, surfels: cut.scene.count, frame, read: () => st.read(),
      shake: (strength = 1) => shakeNow.current(strength, [1, 0]),
      tilt: (degrees: number) => { held.current = degrees },
      onScreen: (p) => { const q = st.screenAt(p), b = box.current?.getBoundingClientRect(); return q && b ? [(q.x - b.left) / b.width, (q.y - b.top) / b.height] : undefined },
    }
    layLight.current()
    if (offscreen) st.frame(0)
  }, [snowKey]) // eslint-disable-line react-hooks/exhaustive-deps

  // the style, with the scene's own sun and shade laid under the style's light
  const plain = startingStyle(styleId), mine = styleValues[styleId]
  const style = useMemo(() => styleWith(plain, mine), [plain, mine])
  const layLight = useRef(() => {})
  layLight.current = () => {
    const st = stage.current
    if (!st) return
    st.setStyle(style)
    st.setLook({ ...(motion ? { size, hold: motion } : { size, hold: 0 }), glass: glass ? GLOBE_GLASS : undefined as unknown as PixelGlassLook })
    if (calm) st.setLook({ hold: 0, screen: calmScreen(style) })
    if (style.light !== null && cut) {
      const { sunTurn, sunHeight, ...shade } = playableScene(cut.doc, { time }).light
      st.setLight({ ...shade, ...style.light, sunTurn, sunHeight, ...(coarse ? { shadowSize: PHONE_SHADOW, ...(offscreen ? {} : { shadowEvery: 2 }) } : {}) })
    }
    if (offscreen && window.__globeNext) st.frame(st.time)
  }
  useEffect(() => { layLight.current() }, [style, size, motion, glass, cut])
  useEffect(() => { stage.current?.setPalette(paletteColors(theme), themeBy) }, [theme, themeBy])
  useEffect(() => { stage.current?.setView({ zoom }) }, [zoom, snowKey])
  useEffect(() => { if (!offscreen && !failed) { if (playing) stage.current?.play(); else stage.current?.pause() } }, [playing, snowKey, failed, offscreen])

  const shakeNow = useRef<(strength?: number, way?: [number, number], move?: Move) => void>(() => {})
  shakeNow.current = (strength = 1, way = [1, 0], move) => {
    const s = snow.current, st = stage.current
    if (!s || !st) return
    // a gentle tilt only leans it: the snow is carried by the water and falls toward the low side
    if (move !== 'gentle' || calm || offscreen) s.shake(strength, way)
    // a move already under way is left to finish
    if (move && !moved.current) moved.current = { move, at: performance.now() / 1000, side: way[0] < 0 ? -1 : 1, strength, stretch: 1 }
    if (!playing && !offscreen) setPlaying(true)
    st.invalidate()
  }

  // how much of the snow lies, said twice a second
  useEffect(() => {
    const id = setInterval(() => setLying(snow.current?.settled ?? 0), 500)
    return () => clearInterval(id)
  }, [])

  // a phone shaken in the hand shakes the globe, once the visitor has turned it on (iPhones ask first)
  useEffect(() => {
    if (devMotion !== 'on') return
    let lastAt = 0, grav: [number, number, number] | null = null
    const on = (e: DeviceMotionEvent) => {
      // some browsers give only the acceleration with gravity in it: take gravity out with a slow average
      const g = e.accelerationIncludingGravity
      let a = e.acceleration as { x: number | null; y: number | null; z: number | null } | null
      if ((!a || a.x == null) && g && g.x != null && g.y != null && g.z != null) {
        grav = grav ? [grav[0] * 0.9 + g.x * 0.1, grav[1] * 0.9 + g.y * 0.1, grav[2] * 0.9 + g.z * 0.1] : [g.x, g.y, g.z]
        a = { x: g.x - grav[0], y: g.y - grav[1], z: g.z - grav[2] }
      }
      if (!a || a.x == null || a.y == null || a.z == null) return
      const m = Math.hypot(a.x, a.y, a.z), now = performance.now()
      if (m < MOTION_FROM || now - lastAt < 250) return
      lastAt = now
      shakeNow.current(Math.min(1, (m - MOTION_FROM) / MOTION_SPAN + 0.35), [a.x >= 0 ? 1 : -1, Math.max(-1, Math.min(1, a.y / 20))])
    }
    window.addEventListener('devicemotion', on)
    return () => window.removeEventListener('devicemotion', on)
  }, [devMotion])
  const askMotion = async () => {
    if (devMotion === 'on') { setDevMotion('off'); return }
    const ask = (window.DeviceMotionEvent as unknown as Motion | undefined)?.requestPermission
    try { setDevMotion(!ask || (await ask()) === 'granted' ? 'on' : 'refused') } catch { setDevMotion('refused') }
  }

  // a drag turns the view (or slides it), two fingers pinch, the wheel zooms; a tap shakes the globe toward the side tapped
  const { zoomBy, handlers } = useViewGestures(stage, box, {
    zoom, setZoom, drag,
    onTap: (e) => {
      if ((e.target as HTMLElement).closest('button')) return
      const r = box.current!.getBoundingClientRect()
      shakeNow.current(0.75, [(e.clientX - r.left) / r.width < 0.5 ? -1 : 1, 0.5 - (e.clientY - r.top) / r.height], 'tap')
    },
  })
  const reset = () => {
    const st = stage.current, g = cut?.globe
    if (!st || !g) return
    st.setView({ target: [g.center[0], g.floor + g.radius * 0.38, g.center[2]], elevation: 14 })
    setZoom(1)
  }

  const waiting = !failed && (cutting || !cut)
  const ready = !!cut && !cutting
  return (
    <div className="pb-4">
      <Crumbs here="Snow Globe" parent={{ label: 'Experiments', href: href({ page: 'experiments' }) }} />
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2 pt-4 pb-6">
        <h1 ref={h1} tabIndex={-1} className="font-display text-4xl outline-none sm:text-5xl">Snow Globe</h1>
        <p className="max-w-xl text-lg text-ink-muted">
          A little scene sealed under a glass dome of water and snow, drawn as sharp pixel art. Shake it and the snow
          swirls up through the water and drifts back down onto the roofs, the hats and the ground. Tap the globe or press
          Shake; on a phone, shake the phone. This is the new renderer, still being built; the page you know
          is <a href="/experiments/snow-globe/" className="underline decoration-rule underline-offset-2 hover:text-accent">here</a>.
        </p>
      </header>
      <Workbench
        viewLabel="The snow globe"
        fullScreenAt="top-3 left-3 max-sm:top-2 max-sm:left-2"
        view={
          <div ref={box} data-testid="globe-next-view" className="absolute inset-0 touch-none overflow-hidden" style={{ background: 'linear-gradient(#332e47, #0f0d17)' }}
            tabIndex={0} role="application" aria-roledescription="3D view"
            aria-label={`A snow globe holding the ${label.toLowerCase()}. Press Space or Enter to shake it. Drag to turn it; scroll or pinch to zoom.`}
            onKeyDown={(ev) => { if (ev.key === ' ' || ev.key === 'Enter') { ev.preventDefault(); shakeNow.current(1, [Math.random() < 0.5 ? -1 : 1, 0], 'hard') } }}
            {...handlers}
          >
            <canvas ref={canvas} className="absolute block max-w-none" style={{ imageRendering: 'pixelated' }} aria-hidden />
            {waiting && <LoadingMark testid="globe-next-loading" />}
            {noGraphics && <p role="alert" className="absolute inset-x-3 top-3 rounded-lg bg-paper/90 px-3 py-2 text-sm text-ink">This browser gave the page no graphics. If it switched them off after a crash, closing the tab and opening the page again brings them back.</p>}
            {failed && <p role="alert" className="absolute inset-x-3 top-3 z-10 rounded-lg bg-paper/90 px-3 py-2 text-sm text-ink" data-testid="globe-next-failed">Could not draw the globe: {failed}. <button type="button" className="underline" onClick={() => location.reload()}>Load the page again</button></p>}
            {lighter && !failed && <p className="absolute inset-x-3 top-3 rounded-lg bg-paper/90 px-3 py-2 text-xs text-ink">The graphics were lost last time, so the globe opened at Standard detail. <button type="button" className="underline" onClick={() => setLighter(false)}>Dismiss</button></p>}
            {ready && <div className="absolute bottom-3 left-1/2 -translate-x-1/2"><Button primary small onPointerDown={(e: React.PointerEvent) => e.stopPropagation()} onClick={() => shakeNow.current(1, [Math.random() < 0.5 ? -1 : 1, 0.2], 'hard')} data-testid="globe-next-shake">Shake it</Button></div>}
            {ready && <ResetViewButton onClick={reset} testId="globe-next-reset" />}
          </div>
        }
        status={<>
          <span role="status" data-testid="globe-next-status">{failed ? `Could not draw: ${failed}` : waiting ? `Making the ${label.toLowerCase()} and its globe…${seconds ? ` ${seconds} s` : ''}` : `${note}. ${flakes.toLocaleString('en-US')} flakes, ${Math.round((lying / flakes) * 100)}% of them lying.`}</span>
        </>}
        tabsLabel="Options"
        tabs={[
          {
            id: 'globe', label: 'Globe', content: (
              <div className={TAB_SECTIONS}>
                <Field label="Inside the globe">
                  <Select testId="globe-next-scene" value={scene} onChange={setScene} options={GLOBE_SCENES.map((s) => ({ id: s.id, label: s.label }))} />
                  <p className="mt-1.5 text-xs text-ink-faint">Each is a scene in Diorama too, made of props from Scene Creator's library. The dome is fitted round the props, and the land is cut to the dome's floor.</p>
                </Field>
                <TimeControls time={time} onPick={setTime} each="part of the globe" prefix="globe-next" drop />
                <div>
                  <Toggle label="Glass" checked={glass} onChange={setGlass} />
                  <p className="mt-1.5 text-xs text-ink-faint">The dome is real glass to the renderer: it tints what is behind it, catches the light along its edge and glints where the lamps and the moon are.</p>
                </div>
              </div>
            ),
          },
          {
            id: 'snow', label: 'Snow', content: (
              <div className={TAB_SECTIONS}>
                <div className="flex flex-wrap gap-1.5">
                  <Button small onClick={() => shakeNow.current(1, [1, 0.3], 'hard')}>Shake hard</Button>
                  <Button small onClick={() => shakeNow.current(0.35, [-1, 0], 'gentle')}>Tilt gently</Button>
                  <Button small onClick={() => { snow.current?.lieDown(); const a = flakeActor.current; if (a && snow.current) { placeFlakes(snow.current as never, a.blobs); stage.current?.reshape(a) } stage.current?.invalidate() }} data-testid="globe-next-settle">Let it all settle</Button>
                </div>
                <Field label="How much snow">
                  <Select testId="globe-next-amount" value={amount} onChange={(v) => setAmount(v as typeof amount)} options={AMOUNTS.map((a) => ({ id: a.id, label: a.label }))} />
                </Field>
                {coarse && (
                  <div>
                    <Toggle label="Shake with the phone" checked={devMotion === 'on'} onChange={() => { void askMotion() }} />
                    <p className="mt-1.5 text-xs text-ink-faint">{devMotion === 'refused' ? 'The browser did not allow the motion of the phone to be read. The button and a tap on the globe still shake it.' : 'Reads how the phone moves while this page is open, here in the browser only, to shake the globe when you shake the phone.'}</p>
                  </div>
                )}
                <Toggle label="Play" checked={playing} onChange={setPlaying} />
              </div>
            ),
          },
          {
            id: 'style', label: 'Style', content: (
              <div className={TAB_SECTIONS}>
                <PixelStyleControls prefix="globe-next" styleId={styleId} onStyle={setStyleId} values={styleValues} onValues={setStyleValues} size={size} onSize={setSize}
                  palette={theme} onPalette={setTheme} strength={themeBy} onStrength={setThemeBy} motion={motion} onMotion={setMotion} calm={calm} />
              </div>
            ),
          },
          {
            id: 'view', label: 'View', content: (
              <div className={TAB_SECTIONS}>
                <ViewButtons stage={stage} zoomBy={(w) => zoomBy(w)} reset={reset} drag={drag} onDrag={setDrag} />
                <Field label="Detail">
                  <Select testId="globe-next-detail" value={detail} onChange={(v) => setDetail(v as GlobeDetail)} options={GLOBE_DETAILS.map((d) => ({ id: d.id, label: d.label }))} />
                  {stepped && <p className="mt-1.5 text-xs text-ink-faint" data-testid="globe-next-detail-held">{PHONE_STEPPED}</p>}
                  {coarse && !stepped && <p className="mt-1.5 text-xs text-ink-faint">Fine and Finest can be slow on a phone.</p>}
                </Field>
                <p className="text-xs text-ink-faint">A tap on the globe shakes it; a drag turns it.</p>
              </div>
            ),
          },
        ]}
      />

      <section aria-labelledby="how-title" className="mt-14 border-t border-rule pt-10 lg:grid lg:grid-cols-12 lg:gap-x-5 lg:pt-14">
        <div className="lg:col-span-5">
          <p className="text-sm text-ink-faint">How it works</p>
          <h2 id="how-title" className="mt-1 max-w-[16ch] font-display text-4xl leading-[1.05] text-balance sm:text-5xl">Water you can't see</h2>
        </div>
        <div className="mt-8 max-w-[36em] space-y-4 text-lg leading-relaxed text-ink-muted lg:col-span-7 lg:mt-0 lg:text-xl">
          <p>
            The scene is one of Diorama's, cut into small hard discs and lit a pixel at a time. The dome is the smallest
            sphere that holds every prop, and the scene's own land is cut to the circle where the glass meets the brass
            collar, over a disc of snow that fills it. The glass is a hollow shell the renderer draws as glass: it tints
            what is behind it, glints where the light catches it and brightens along its edge.
          </p>
          <p>
            The snow is a few thousand flakes in water nobody draws. A shake throws each flake toward a point of its own,
            dealt evenly through the water, and stirs the water into eddies of three sizes that drift and die away over a
            few seconds. The eddies are made so the water neither gathers nor thins anywhere and stands still at the glass,
            so the snow fills the dome as a flurry rather than gathering into streaks.
          </p>
          <p>
            Each flake falls at its own speed and flutters at its own beat. Where it reaches the scene's own ground while the
            water is still, it lies there, on the snowman's hat, the roof, the presents, until the next shake lifts it again.
          </p>
        </div>
      </section>
    </div>
  )
}

