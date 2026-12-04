import { useEffect, useMemo, useRef, useState } from 'react'
import { byStrength, deviceStarts } from '../shared/device.ts'
import { LoadingMark } from '../shared/BlobLoader.tsx'
import { Button, Field, Select, Toggle } from '../shared/ui.tsx'
import { TAB_SECTIONS, Workbench } from '../shared/Workbench.tsx'
import { Crumbs, useFocusHeading } from './Shell.tsx'
import { href } from './routes.ts'
import { Stick } from './Stick.tsx'
import { detailAsked, labelNames, writeDetail } from '../shared/detail.ts'
import { ZOOMS } from './diorama/viewGestures.tsx'
import { PHONE_DISCS } from './diorama/phoneBudget.ts'
import { PIXEL_STYLES, PixelStage, pixelStyleSettings, settingFromText, settingText, styleWith, type PixelPlayer, type PixelStyleValues, type Vec3 } from '../splat-engine/pixel/index.ts'
import { PixelStyleControls, calmScreen, paletteAsked, paletteColors, startingStyle } from './styles/PixelStyleControls.tsx'
import { CHASE_FOV, CHASE_FOV_NARROW, chaseView, chased, followed, steerChase, steerForest, type Chase, type Push } from './forest/pixelForest.ts'
import { Dungeon } from './dungeon/dungeon.ts'
import { GOLD_HEAL, MAX_HP, MAX_MP, SPELL_COST, type Difficulty, type GameEvent, type Input } from './dungeon/game.ts'
import { DUNGEON_DETAIL, DungeonClock, copyDungeonPose, cutAway, dungeonLamps, firstBones, FOLLOW, FOLLOW_STILL, FloorTiles, heroLookAt, keptInside, looseOf, mortarOf, WallTiles, paintColors, pillarMap, propCasting, type Act, type DungeonCut, type DungeonCutJob, type DungeonDetailId } from './dungeon/pixelDungeon.ts'
import { ActionButton, Bars, Overlay, say } from './DungeonRun.tsx'

/**
 * Dungeon Run on the pixel renderer (`?engine=new`): the hall, the hero, every pooled slime and every crate, urn and
 * barrel cut once into hard surfels on some 450 bones (dungeon/pixelDungeon.ts) and posed each frame from the game; the
 * torches' flames, the bolts, the fire and ice on the floor, flames on burning bodies and steam drawn loose over them; the
 * torches, the orb, the bolts, bursts and fire as the stage's lamps, with their shadows marched through the hall's walls
 * and pillars. The floor and walls take new colors as they burn and freeze. The view follows the hero from above with the
 * near walls taken away, or (Camera: Chase) rides behind it with perspective. The page on the blob engine (DungeonRun.tsx)
 * is still the default.
 */

declare global {
  interface Window {
    __dungeonNext?: {
      ready: boolean
      stage: PixelStage
      surfels: number
      bones: number
      dungeon: Dungeon
      /** Plays `seconds` with `input` (the game's own forward and turn, or a push in the picture, with any buttons held) in steps of a thirtieth, then draws. */
      frame(seconds?: number, input?: Held): void
      /** Plays as `frame` does without drawing. */
      step(seconds: number, input?: Held): void
      read(): Uint8Array
      /** Where the hero's middle is in the view box, 0 to 1 across and down. */
      heroOnScreen(): [number, number] | undefined
      /** How many swings, hits and bursts there have been since the page came up. */
      count(): { swings: number; hits: number; bursts: number }
    }
  }
}

/** How much faster than the old page's the hero runs and turns here (Matt, 2026-12-03: walking and turning were very slow). */
const PACE = { run: 1.7, turn: 3 }
/** In the chase view the whole picture turns with the hero, so it turns less fast there. */
const CHASE_PACE = { run: 1.7, turn: 1.6 }

/** The chase view's `thin`: the hero stands about 0.6 of the way from the eye to what it looks at. */
const CHASE_THIN: [number, number] = [0.22, 0.5]

/** What is held: a push in the picture or the game's own forward and turn, and any of the buttons. */
type Held = (Push | { forward: number; turn: number }) & Partial<Record<Act, boolean>>

interface Hud { hp: number; mp: number; wave: number; score: number; alive: number; banner: string | null; down: boolean }
const START: Hud = { hp: MAX_HP, mp: MAX_MP, wave: 1, score: 0, alive: 0, banner: null, down: false }

const LOOKS = [{ id: 'forest', label: 'Forest' }, { id: 'dusk', label: 'Dusk' }, { id: 'autumn', label: 'Autumn' }]
const DIFFICULTY: { id: Difficulty; label: string }[] = [{ id: 'gentle', label: 'Gentle' }, { id: 'normal', label: 'Normal' }, { id: 'hard', label: 'Hard' }]
/** How high the view looks down from, degrees. */
const HEIGHTS = [{ id: 40, label: 'Low' }, { id: 52, label: 'Middle' }, { id: 70, label: 'High' }]
/** How much of the hall the picture's height shows, meters, at zoom 1. */
const VIEW_HEIGHT = 9
const CAMERAS = [{ id: 'flat', label: 'Flat' }, { id: 'chase', label: 'Chase' }] as const
type CameraId = (typeof CAMERAS)[number]['id']
/** The gloom behind and round the hall (sRGB), and the same in linear light for the haze the far side fades into. */
const GLOOM: Vec3 = [0.051, 0.043, 0.071]
const GLOOM_LINEAR: Vec3 = [0.004, 0.003, 0.006]
/** The hall's light: no sun, a little light from all round (about the old page's live ambient), the lamps at full. */
const HALL = { skyLight: 0.22, lamps: 1.1, corners: 0.6 }
const SUNLESS = { sunPower: 0, shadows: 0 }
/** The shadow map's size on a touchscreen (with no sun it is not drawn at all; kept for a style that lights one). */
const PHONE_SHADOW = 1024

const KEYS: Record<string, string> = {
  ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
  KeyJ: 'swing', Space: 'dodge', KeyK: 'cast', KeyE: 'cast', KeyL: 'frost', KeyQ: 'frost',
}

export function DungeonNext() {
  const h1 = useFocusHeading()
  const params = useMemo(() => new URLSearchParams(typeof location === 'undefined' ? '' : location.search), [])
  const calm = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const coarse = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, [])
  const offscreen = params.get('offscreen') === '1'
  const [look, setLook] = useState(() => LOOKS.find((l) => l.id === params.get('look'))?.id ?? 'forest')
  // where this device opens: its detail, pixel size and block size (shared/device.ts)
  const starts = useMemo(deviceStarts, [])
  const [detail, setDetail] = useState<DungeonDetailId>(() => (detailAsked(DUNGEON_DETAIL as unknown as { id: string; label: string }[], labelNames)?.id as DungeonDetailId | undefined) ?? byStrength(starts.detail, { high: 'fine', mid: 'full', low: 'light' }))
  const [difficulty, setDifficulty] = useState<Difficulty>('normal')
  const [shadows, setShadows] = useState(true)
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
  const [height, setHeight] = useState(52)
  const [camera, setCamera] = useState<CameraId>(() => (params.get('camera') === 'chase' ? 'chase' : 'flat'))
  const cameraNow = useRef(camera)
  cameraNow.current = camera
  const [paused, setPaused] = useState(false)
  const pausedRef = useRef(paused)
  pausedRef.current = paused
  const [ready, setReady] = useState<DungeonCut & { clock: DungeonClock }>()
  const [cutting, setCutting] = useState(true)
  const [seconds, setSeconds] = useState(0)
  const [failed, setFailed] = useState<string>()
  const [note, setNote] = useState('')
  const [hud, setHud] = useState<Hud>(START)
  const [hurts, setHurts] = useState(0)
  const [said, setSaid] = useState('')
  const [best, setBest] = useState(0)

  const canvas = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<PixelStage | undefined>(undefined)
  const clock = useRef<DungeonClock | undefined>(undefined)
  const keys = useRef(new Set<string>())
  const stick = useRef<Push>({ x: 0, y: 0 })
  const held = useRef<Record<Act, boolean>>({ swing: false, cast: false, frost: false, dodge: false })
  const push = (): Push => {
    const k = keys.current
    const x = stick.current.x + (k.has('right') ? 1 : 0) - (k.has('left') ? 1 : 0), y = stick.current.y + (k.has('up') ? 1 : 0) - (k.has('down') ? 1 : 0)
    return { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) }
  }
  const acts = (): Record<Act, boolean> => {
    const k = keys.current, h = held.current
    return { swing: h.swing || k.has('swing'), cast: h.cast || k.has('cast'), frost: h.frost || k.has('frost'), dodge: h.dodge || k.has('dodge') }
  }
  // the same line twice is read twice: alternate an invisible mark on the end
  const said2 = useRef(0)
  const announce = (line: string) => { said2.current++; setSaid(line + (said2.current % 2 ? '​' : '')) }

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
    st.onFrame = (info) => setNote(`${info.surfels.toLocaleString('en-US')} surfels, ${info.loose.toLocaleString('en-US')} loose${info.fps ? `, ${info.fps.toFixed(0)} frames a second` : ''}`)
    st.onError = (message) => setFailed(message)
    const seen = new ResizeObserver(() => st.invalidate())
    seen.observe(box.current!)
    return () => { seen.disconnect(); st.dispose(); stage.current = undefined; delete window.__dungeonNext }
  }, [])

  // A cut takes a second or more: it is made in a worker (dungeon/pixelDungeon.worker.ts) while the page builds the same
  // dungeon for itself, which the game poses and whose floor it paints. A new look or detail keeps the game as it stands.
  useEffect(() => {
    setCutting(true)
    setSeconds(0)
    const began = performance.now()
    const timer = setInterval(() => setSeconds(Math.round((performance.now() - began) / 1000)), 1000)
    const worker = new Worker(new URL('./dungeon/pixelDungeon.worker.ts', import.meta.url), { type: 'module' })
    let gone = false
    const asked = DUNGEON_DETAIL.find((x) => x.id === detail)!.detail
    const cut = new Promise<DungeonCut>((resolve, reject) => {
      worker.onerror = (e) => reject(new Error(`the cut stopped (${e.message || 'no reason given'}). This device may not have the memory for this detail: try a lower one`))
      worker.onmessage = (ev: MessageEvent<({ id: number } & DungeonCut) | { id: number; error: string }>) => ('error' in ev.data ? reject(new Error(ev.data.error)) : resolve(ev.data))
    })
    // a phone is never handed more surfels than it holds (diorama/phoneBudget.ts)
    const job: DungeonCutJob = { id: 0, detail: asked, look, most: coarse ? PHONE_DISCS : undefined }
    worker.postMessage(job)
    const build = (at: number) => {
      const was = clock.current?.d
      return new Dungeon({ detail: at, look, difficulty, light: 'live' }, was?.game)
    }
    // the page's own dungeon, after a moment so the waiting mark is up first
    const built = new Promise<Dungeon>((resolve) => setTimeout(() => resolve(build(asked)), 30))
    Promise.all([cut, built]).then(([c, d]) => {
      if (gone) return
      clearInterval(timer)
      // the worker cut it lighter (a phone's budget): the page's own must match it blob for blob, for the floor's colors
      if (c.detail !== asked) d = build(c.detail)
      d.flicker = !calm
      const k = new DungeonClock(d, calm)
      clock.current = k
      setReady({ scene: c.scene, blobFirst: c.blobFirst, detail: c.detail, tiles: c.tiles, clock: k })
      setCutting(false)
      setFailed(undefined)
    }, (e: Error) => { if (!gone) { clearInterval(timer); setCutting(false); setFailed(e.message) } })
    return () => { gone = true; clearInterval(timer); worker.terminate() }
  }, [detail, look]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (clock.current) clock.current.d.game.difficulty = difficulty }, [difficulty, ready])

  // what plays the fight: the game stepped by the stage's own clock (unless paused), its pose copied onto the cut's
  // bones, the floor and walls recolored as they burn and freeze, and the view following the hero
  const counts = useRef({ swings: 0, hits: 0, bursts: 0 })
  useEffect(() => {
    const st = stage.current
    if (!st || !ready) return
    const k = ready.clock, d = k.d, first = firstBones(d)
    const pillars = pillarMap(ready.scene, ready.blobFirst, d.pillars.blobs.count)
    const floor = new FloorTiles(ready), walls = new WallTiles(ready, d.game.ground)
    const paint = (all: boolean) => {
      // the flagstones and the walls' bricks are the cut's own tiles, colored from the ground as it burns and freezes; burning ones glow
      const g = d.game.ground
      if (floor.paint(g, all)) st.recolorSurfels(floor.surfels, floor.blobs.color, floor.glow)
      if (walls.paint(g, all)) st.recolorSurfels(walls.surfels, walls.blobs.color, walls.glow)
      if (all || d.takeRepaint().includes(d.pillars)) st.recolorSurfels(pillars.surfels, paintColors(pillars, d.pillars.blobs.color, mortarOf(d.pillars.blobs)))
    }
    let last = NaN, cam = heroLookAt(d.game.hero), chase: Chase = keptInside(chased(undefined, d.game.hero, 0)), hudAt = 0
    const heard = (events: GameEvent[]) => {
      for (const e of events) {
        if (e.type === 'swing') counts.current.swings++
        if (e.type === 'hit') counts.current.hits++
        if (e.type === 'burst') counts.current.bursts++
        if (e.type === 'hurt') {
          setHurts((n) => n + 1)
          const hp = d.game.hero.hp
          if (hp > 0 && hp < 30 && hp + e.damage >= 30) announce('Health low.')
        }
        if (e.type === 'scorch') setHurts((n) => n + 1)
        const line = say(e)
        if (line) announce(line)
        if (e.type === 'cleared' || e.type === 'down') setBest((b) => Math.max(b, e.type === 'cleared' ? e.wave : e.wave - 1))
      }
    }
    const hudNow = () => {
      const g = d.game
      setHud({ hp: g.hero.hp, mp: g.hero.mp, wave: g.wave, score: g.score, alive: g.alive, banner: g.banner?.text ?? null, down: g.state === 'down' })
    }
    // a push in the flat view runs the hero that way across the picture; in the chase view it is the game's own: up runs on, sideways turns
    const steered = (h: Held): Input => {
      const base = 'x' in h ? (cameraNow.current === 'chase' ? steerChase(h) : steerForest(d.game.hero, h, st.view.azimuth)) : { forward: h.forward, turn: h.turn }
      return { forward: base.forward, turn: base.turn, swing: h.swing, cast: h.cast, frost: h.frost, dodge: h.dodge }
    }
    const advance = (dt: number, input: Input) => {
      d.game.pace = cameraNow.current === 'chase' ? CHASE_PACE : PACE
      heard(k.step(dt, input))
      paint(false)
      const want = heroLookAt(d.game.hero)
      if (Math.hypot(want[0] - cam[0], want[2] - cam[2]) > FOLLOW_STILL) cam = followed(cam, want, dt, FOLLOW)
      chase = keptInside(chased(chase, d.game.hero, dt))
      hudAt += dt
      if (hudAt > 0.1) { hudAt = 0; hudNow() }
    }
    const fov = () => { const b = box.current; return b && b.clientWidth < b.clientHeight ? CHASE_FOV_NARROW : CHASE_FOV }
    const broken = propCasting(d, first)
    const player: PixelPlayer = {
      // the fight never loops: its clock just runs on
      loop: 1e6,
      sky: [GLOOM, GLOOM],
      view: { target: cam, azimuth: 180, elevation: height, distance: 40, height: VIEW_HEIGHT },
      pose: (sk, t) => {
        if (!offscreen) {
          const dt = Number.isFinite(last) ? Math.max(0, Math.min(0.1, t - last)) : 0
          if (!pausedRef.current) advance(dt, steered({ ...push(), ...acts() }))
        }
        last = t
        copyDungeonPose(d, sk, first)
      },
      // from above the near walls are taken away; the chase view stands inside the hall and keeps them all
      cutAway: (sk, eye) => { cutAway(d, sk, first, cameraNow.current === 'chase' ? undefined : eye) },
      lights: () => dungeonLamps(d),
      // a crate, urn or barrel that has been broken casts no more shadow
      casts: (bone) => { const i = broken.get(bone); return i === undefined || d.game.props[i].phase === 'whole' },
      target: () => { const s = k.shake(); return [cam[0] + s[0], cam[1] + s[1], cam[2] + s[2]] },
      camera: () => (cameraNow.current === 'chase' ? { ...chaseView(chase), fov: fov() } : undefined),
    }
    const kept = !!window.__dungeonNext
    try { st.setScene(ready.scene, player, kept) } catch (e) { setFailed((e as Error).message); return }
    st.setExtras(looseOf(d))
    st.setHaze({ color: GLOOM_LINEAR, from: 5, to: 15 })
    paint(true)
    hudNow()
    let at = 0
    const step = (seconds: number, input: Held = { forward: 0, turn: 0 }) => {
      const steps = Math.ceil(seconds * 30)
      for (let s = 0; s < steps; s++) advance(seconds / steps, steered(input))
      at += seconds
      hudNow()
    }
    const frame = (seconds = 0, input: Held = { forward: 0, turn: 0 }) => { step(seconds, input); st.frame(at) }
    if (offscreen) frame(0)
    window.__dungeonNext = {
      ready: true, stage: st, surfels: ready.scene.count, bones: ready.scene.bones.length, dungeon: d, frame, step, read: () => st.read(),
      heroOnScreen: () => {
        const h = d.game.hero, q = st.screenAt([h.x, 0.8, h.z]), r = box.current?.getBoundingClientRect()
        return q && r ? [(q.x - r.left) / r.width, (q.y - r.top) / r.height] : undefined
      },
      count: () => ({ ...counts.current }),
    }
  }, [ready, offscreen]) // eslint-disable-line react-hooks/exhaustive-deps

  // the camera, the view's height and zoom. Back from the chase, the flat view looks the way the chase did, turned to the nearest whole step
  useEffect(() => {
    const st = stage.current
    if (!st || !ready) return
    if (camera === 'flat') st.setView({ fov: 0, distance: undefined, azimuth: st.view.fov ? (Math.round(st.view.azimuth / 45) * 45) % 360 : st.view.azimuth, elevation: height, zoom })
    else st.setView({ zoom })
    if (offscreen) st.frame(st.time)
  }, [height, zoom, ready, camera]) // eslint-disable-line react-hooks/exhaustive-deps

  // the style and the finish, with the hall's lamps laid under the style's own light (and never a sun)
  const plain = startingStyle(styleId), mine = styleValues[styleId]
  const style = useMemo(() => styleWith(plain, mine), [plain, mine])
  useEffect(() => {
    const st = stage.current
    if (!st) return
    st.setStyle(style)
    if (style.light !== null) st.setLight({ ...HALL, ...style.light, ...SUNLESS, lampShadow: shadows ? 1 : 0, shadowSize: coarse ? PHONE_SHADOW : 2048, shadowEvery: coarse && !offscreen ? 2 : 1 })
    st.setLook(motion ? { size, hold: motion } : { size })
    // in the chase view what comes between the eye and the hero (a slime close behind, a pillar) thins out
    st.setLook({ thin: camera === 'chase' ? CHASE_THIN : undefined })
    if (calm) st.setLook({ hold: 0, screen: calmScreen(style) })
    if (offscreen && ready) st.frame(st.time)
  }, [style, size, motion, ready, shadows, camera]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { stage.current?.setPalette(paletteColors(theme), themeBy) }, [theme, themeBy])
  // paused, the picture holds still too
  useEffect(() => { if (!offscreen) { if (paused) stage.current?.pause(); else stage.current?.play() } }, [paused, ready, offscreen])

  const resume = () => { setPaused(false); box.current?.focus({ preventScroll: true }) }
  const restart = () => {
    clock.current?.d.game.restart()
    resume()
    announce('Wave 1. Here they come.')
  }
  const restartRef = useRef(restart)
  restartRef.current = restart

  // keys play from anywhere on the page, except where they already mean something (typing, sliders, tabs, a focused button for Space)
  useEffect(() => {
    const mine = (e: KeyboardEvent) => {
      const t = e.target
      if (!(t instanceof HTMLElement)) return true
      if (t.isContentEditable || t.closest('input, textarea, select, [role=tab], [role=slider], nav, [role=dialog], footer')) return false
      return !((e.code === 'Space' || e.code === 'Enter') && t.closest('button, a'))
    }
    const playing = () => clock.current?.d.game.state === 'playing'
    const down = (e: KeyboardEvent) => {
      if (e.repeat && (e.code === 'Space' || e.code === 'Enter')) { e.preventDefault(); return }
      if (e.metaKey || e.ctrlKey || e.altKey || !mine(e)) return
      if (e.code === 'KeyP' || e.code === 'Escape') {
        if (clock.current?.d.game.state === 'down') return
        e.preventDefault()
        if (pausedRef.current) resume()
        else setPaused(true)
        return
      }
      if (e.code === 'KeyR' && clock.current?.d.game.state === 'down') { restartRef.current(); return }
      const k = KEYS[e.code]
      if (!k) return
      e.preventDefault()
      if (pausedRef.current) return
      if (k === 'swing' || k === 'cast' || k === 'frost' || k === 'dodge') clock.current?.tap(k)
      keys.current.add(k)
    }
    const up = (e: KeyboardEvent) => { const k = KEYS[e.code]; if (k) keys.current.delete(k) }
    const clear = () => { keys.current.clear(); stick.current = { x: 0, y: 0 }; held.current = { swing: false, cast: false, frost: false, dodge: false } }
    // leaving the tab or the window pauses, so the slimes don't win while you're away
    const leave = () => { clear(); if (playing() && !offscreen) setPaused(true) }
    const away = () => { clear(); if (document.hidden && playing() && !offscreen) setPaused(true) }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', leave)
    document.addEventListener('visibilitychange', away)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', leave)
      document.removeEventListener('visibilitychange', away)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const hold = (what: Act, on: boolean) => {
    held.current[what] = on
    if (on) clock.current?.tap(what)
  }
  const zoomBy = (way: 1 | -1) => setZoom((z) => ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(z) + way))])
  const waiting = cutting || !ready
  const loading = waiting && !failed
  return (
    <div className="pb-4">
      <Crumbs here="Dungeon Run" parent={{ label: 'Experiments', href: href({ page: 'experiments' }) }} />
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2 pt-4 pb-6">
        <h1 ref={h1} tabIndex={-1} className="font-display text-4xl outline-none sm:text-5xl">Dungeon Run</h1>
        <p className="max-w-xl text-lg text-ink-muted">
          The elf has a sword and a hand full of fire and frost, and the dungeon has slimes, drawn as sharp pixel art. This is
          the new renderer, still being built; the page you know is <a href="/experiments/dungeon-run/" className="underline decoration-rule underline-offset-2 hover:text-accent">here</a>.
        </p>
      </header>
      <Workbench
        viewLabel="Dungeon"
        fullScreenAt="top-[4.75rem] left-3"
        view={
          <div ref={box} data-testid="dungeon-next-view" className="absolute inset-0 touch-none overflow-hidden bg-black outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset"
            tabIndex={0} role="application" aria-roledescription="game"
            aria-label={camera === 'chase'
              ? 'The elf in a torchlit dungeon hall, seen from just behind. Up and down run on and back, left and right turn; J swings the sword, which also breaks crates, urns and barrels; Space dodges; K or E throws fire; L or Q throws frost; P pauses.'
              : 'The elf in a torchlit dungeon hall, seen from above with the near walls taken away. Arrow keys or W, A, S and D run the way they point on the screen; J swings the sword, which also breaks crates, urns and barrels; Space dodges; K or E throws fire; L or Q throws frost; P pauses.'}
          >
            <canvas ref={canvas} aria-hidden className="absolute block max-w-none" style={{ imageRendering: 'pixelated' }} />
            {hurts > 0 && <div key={hurts} aria-hidden className="dungeon-hurt pointer-events-none absolute inset-0" />}
            <Bars hp={hud.hp} mp={hud.mp} />
            <div className="pointer-events-none absolute top-3 right-3 text-right text-xs leading-tight text-white sm:text-sm" data-testid="dungeon-next-score">
              <p className="font-display text-base sm:text-lg">Wave {hud.wave}</p>
              <p className="text-white/75"><span className="tabular-nums text-white">{hud.score}</span> burst{best > 0 && <>, best wave <span className="tabular-nums text-white">{best}</span></>}</p>
            </div>
            {hud.banner && !hud.down && !loading && (
              <p aria-hidden key={hud.banner} className="dungeon-banner pointer-events-none absolute inset-x-0 top-[30%] text-center font-display text-4xl text-white drop-shadow-[0_2px_8px_rgba(0,0,0,0.7)] sm:text-5xl">{hud.banner}</p>
            )}
            {failed && <p role="alert" className="absolute inset-x-3 top-16 rounded-lg bg-paper/90 px-3 py-2 text-sm text-ink" data-testid="dungeon-next-failed">Could not draw the dungeon: {failed}. <button type="button" className="underline" onClick={() => location.reload()}>Load the page again</button></p>}
            {loading && <LoadingMark testid="dungeon-next-loading" />}
            <p role="status" className="sr-only">{loading ? 'Lighting the torches…' : said}</p>
            {!loading && !failed && (
              <>
                <div data-stick><Stick testid="dungeon-next-stick" onChange={(v) => { stick.current = { x: v.turn, y: v.forward } }} /></div>
                <div className="absolute right-3 bottom-3 flex items-end gap-2.5">
                  <div className="grid gap-2">
                    <ActionButton label="Frost" sub={`${SPELL_COST} magic`} tone="frost" onHold={(on) => hold('frost', on)} disabled={hud.mp < SPELL_COST}>
                      {[0, 60, 120].map((a) => <path key={a} transform={`rotate(${a} 12 12)`} d="M11 2h2v2.6l1.8-1.8 1.4 1.4L13 7.4v9.2l3.2 3.2-1.4 1.4-1.8-1.8V22h-2v-2.6l-1.8 1.8-1.4-1.4L11 16.6V7.4L7.8 4.2l1.4-1.4L11 4.6z" />)}
                    </ActionButton>
                    <ActionButton label="Fire" sub={`${SPELL_COST} magic`} tone="fire" onHold={(on) => hold('cast', on)} disabled={hud.mp < SPELL_COST}>
                      <path d="M12 2c1 4 6 6.5 6 12a6 6 0 0 1-12 0c0-2.5 1.2-4.3 2.5-5.8.3 1.7 1 2.6 2 3C10.3 8 10.8 5 12 2z" />
                    </ActionButton>
                  </div>
                  <div className="grid justify-items-center gap-2">
                    <ActionButton label="Dodge" tone="dodge" onHold={(on) => hold('dodge', on)}>
                      <path d="M12 4 4 11h5v9h6v-9h5z" transform="rotate(180 12 12)" />
                    </ActionButton>
                    <ActionButton label="Sword" tone="sword" big onHold={(on) => hold('swing', on)}>
                      <path d="M19 2h3v3L10.5 16.5l-3-3zM6.3 13.7l4 4-1.4 1.4-1.3-1.3-2.8 2.8-1.4-1.4 2.8-2.8-1.3-1.3z" />
                    </ActionButton>
                  </div>
                </div>
                {!coarse && (
                  <p aria-hidden className="pointer-events-none absolute bottom-3 left-1/2 hidden -translate-x-1/2 rounded-full bg-paper/80 px-2.5 py-0.5 text-xs text-ink backdrop-blur-sm md:block">
                    {camera === 'chase' ? 'WASD to run and turn' : 'WASD to run that way'} · J to swing · Space to dodge · K for fire · L for frost · P to pause
                  </p>
                )}
              </>
            )}
            {hud.down && !loading && (
              <Overlay title="You were slimed">
                <p className="text-sm text-ink-muted">You got to wave {hud.wave} and burst {hud.score} slime{hud.score === 1 ? '' : 's'}.</p>
                <Button primary onClick={restart} autoFocus>Try again</Button>
                <p className="text-xs text-ink-faint">or press R</p>
              </Overlay>
            )}
            {paused && !hud.down && !loading && (
              <Overlay title="Paused">
                <Button primary onClick={resume} autoFocus>Carry on</Button>
                <p className="text-xs text-ink-faint">or press P or Escape</p>
              </Overlay>
            )}
          </div>
        }
        status={<span data-testid="dungeon-next-status">{failed ? `Could not draw: ${failed}` : waiting ? `Lighting the torches…${seconds ? ` ${seconds} s` : ''}` : `${note || `${ready.scene.count.toLocaleString('en-US')} surfels`}, ${hud.alive} slime${hud.alive === 1 ? '' : 's'} in the hall`}</span>}
        tabsLabel="Options"
        tabs={[
          {
            id: 'game', label: 'Game', content: (
              <div className={TAB_SECTIONS}>
                <div className="grid gap-3">
                  <Field label="Difficulty">
                    <Select testId="dungeon-next-difficulty" value={difficulty} onChange={(v) => setDifficulty(v as Difficulty)} options={DIFFICULTY} />
                  </Field>
                  <Field label="Elf">
                    <Select testId="dungeon-next-look" value={look} onChange={setLook} options={LOOKS} />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    <Button small onClick={() => (paused ? resume() : setPaused(true))} disabled={hud.down}>{paused ? 'Carry on' : 'Pause'}</Button>
                    <Button small onClick={restart}>Start again</Button>
                  </div>
                </div>
                <p className="text-xs text-ink-faint">
                  Fire spreads over the floor for a moment and burns whatever stands in it, you included, then leaves the stone
                  scorched. Frost spreads further, lies longer and slows whatever crosses it. Where the two meet they cancel.
                  Crates have a little health in them, urns have magic, and a barrel is full of oil. Gold slimes are rare and
                  quick; bursting one gives back {GOLD_HEAL} health and some magic.
                </p>
              </div>
            ),
          },
          {
            id: 'style', label: 'Style', content: (
              <div className={TAB_SECTIONS}>
                <PixelStyleControls prefix="dungeon-next" styleId={styleId} onStyle={setStyleId} values={styleValues} onValues={setStyleValues} size={size} onSize={setSize}
                  palette={theme} onPalette={setTheme} strength={themeBy} onStrength={setThemeBy} motion={motion} onMotion={setMotion} calm={calm} without={['blocks']} />
              </div>
            ),
          },
          {
            id: 'view', label: 'View', content: (
              <div className={TAB_SECTIONS}>
                <div className="grid gap-3">
                  <Field label="Camera">
                    <Select testId="dungeon-next-camera" value={camera} onChange={(v) => setCamera(v as CameraId)} options={CAMERAS.map((c) => ({ id: c.id, label: c.label }))} />
                  </Field>
                  <Field label="Look down from">
                    <Select testId="dungeon-next-height" disabled={camera === 'chase'} value={String(height)} onChange={(v) => setHeight(Number(v))} options={HEIGHTS.map((h) => ({ id: String(h.id), label: h.label }))} />
                  </Field>
                  <div className="flex flex-wrap gap-1.5">
                    <Button small disabled={camera === 'chase'} onClick={() => { stage.current?.turn(-1); if (offscreen) stage.current?.frame(stage.current.time) }}>Turn left</Button>
                    <Button small disabled={camera === 'chase'} onClick={() => { stage.current?.turn(1); if (offscreen) stage.current?.frame(stage.current.time) }}>Turn right</Button>
                    <Button small onClick={() => zoomBy(-1)}>Zoom out</Button>
                    <Button small onClick={() => zoomBy(1)}>Zoom in</Button>
                  </div>
                  <p className="text-xs text-ink-faint">
                    {camera === 'chase'
                      ? 'The camera rides behind the elf with perspective and swings round after it: up runs on, down backs off, left and right turn. Fine detail shimmers as it moves.'
                      : 'The view follows the elf from above with the walls nearest you taken away, so a push on the keys or the stick runs the elf that way across the picture.'}
                  </p>
                </div>
                <Toggle label="Lamps cast shadows" checked={shadows} onChange={setShadows} />
                <Field label="Detail">
                  <Select testId="dungeon-next-detail" value={detail} onChange={(v) => { const d = DUNGEON_DETAIL.find((x) => x.id === v)!; setDetail(d.id); writeDetail(d.id) }} options={DUNGEON_DETAIL.map((d) => ({ id: d.id, label: d.label }))} />
                </Field>
                <p className="text-xs leading-relaxed text-ink-faint">
                  Not here yet, still on the page you know: shadows cast by the elf and the slimes, the stone glowing where it burns, and the exact sort.
                </p>
              </div>
            ),
          },
        ]}
      />
    </div>
  )
}
