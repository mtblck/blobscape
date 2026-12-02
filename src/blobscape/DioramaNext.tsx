import { OPEN } from '../splat-engine/setting.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { LoadingMark } from '../shared/BlobLoader.tsx'
import { Button, Chip, Field, Select, Slider, Toggle } from '../shared/ui.tsx'
import { TAB_SECTIONS, ViewPopup, Workbench } from '../shared/Workbench.tsx'
import { Crumbs, useFocusHeading } from './Shell.tsx'
import { href } from './routes.ts'
import { ScenePicker } from './diorama/ScenePicker.tsx'
import { stepped } from './diorama/pick.ts'
import { ShareDialog } from './diorama/ShareDialog.tsx'
import { download, flightOf, frameOf, loopOf, pictureOf, type NextExportChoice } from './diorama/exportNext.ts'
import { PathControls } from './diorama/PathControls.tsx'
import { EXPORT_RATES, exportName } from './diorama/exportLoop.ts'
import { PALETTES } from './diorama/scene.ts'
import { DIORAMAS, described, type Diorama } from './diorama/scenes.ts'
import { OPENED, meshScene, type OpenedMesh, type PixelCutDone, type PixelCutJob, type PixelModelDone } from './diorama/pixelCut.ts'
import { TransitionOverlay } from './diorama/transitionOverlay.ts'
import { TRANSITIONS, type TransitionKind } from '../splat-core/transition.ts'
import type { SceneDoc } from '../splat-engine/sceneDoc.ts'
import { TimeControls, WeatherControls } from './styles/SceneControls.tsx'
import { timeOf, type TimeId } from './timeOfDay.ts'
import { TIMES } from '../splat-engine/timeOfDay.ts'
import { SCENE_DETAIL } from '../splat-engine/styles/detail.ts'
import { Skeleton } from '../splat-engine/rig.ts'
import { ScenePlayer } from '../splat-engine/scenePlayer.ts'
import { underSky } from '../splat-engine/playedScene.ts'
import { SKY_EFFECTS, skyEffectAsked, type SkyEffectId } from '../splat-engine/skyEffects.ts'
import { CLOUD_COVERS, SkyEase, WEATHERS, WINDS, gloomy, isClear, skyState, type CloudId, type WeatherId, type WindId } from '../splat-engine/skyRecipes.ts'
import { DEFAULT_LIGHT, PIXEL_STYLES, PixelStage, eyeOf, pixelSettingStart, pixelStyle, pixelStyleSettings, settingFromText, settingText, styleWith, type PixelPlayer, type PixelSetting, type PixelSettingValue, type PixelStyle, type PixelStyleValues, type Vec3 } from '../splat-engine/pixel/index.ts'

declare global {
  interface Window { __dioramaNext?: { ready: boolean; stage: PixelStage; surfels: number; draw(t?: number): void; read(): Uint8Array } }
}

/**
 * Diorama on the new pixel renderer (`/experiments/diorama/?engine=new`; issue #507): the same scenes, picker and scene
 * settings as today's page, drawn by the engine's `PixelStage` in its styles (`PIXEL_STYLES`), with everything that
 * plays over a scene (fires, weather, snow lying, the moon and stars, sky effects) from the engine's `ScenePlayer`.
 * It stands beside today's page until it does all that page does, and then takes its place.
 *
 * Still today's page only: export, share, how it's made, changing-scenes transitions, save as a model, opening a file,
 * each style's own settings, haze, and the scene player's water (the stage has its own, so floats do not ride it yet).
 */
const FINEST = SCENE_DETAIL[SCENE_DETAIL.length - 1].spacing
/** Detail: how many times finer than the old page's Finest the scene is cut, each way. */
const DETAILS = [{ id: 'standard', label: 'Standard', by: 1 }, { id: 'fine', label: 'Fine', by: 2 }, { id: 'finest', label: 'Finest', by: 3 }] as const
const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 3, 4]
/** What a transition closes onto on its way through: near black, a little to the blue. */
const COVER: [number, number, number] = [0.04, 0.06, 0.15]

/**
 * How it's made, on the new renderer: each step is the stage's own settings laid over the style on show, so the live
 * scene is what is looked at, from the bare cut to the finished picture.
 */
const MADE: { title: string; about: string; style: (s: PixelStyle) => PixelStyle }[] = [
  { title: 'Cut into surfels', about: 'The scene is a description: shapes, paints and moves. It is cut into small flat discs, a few to every pixel of the art, each drawn hard with nothing blended. Here each disc shows the one color it was cut with, and no light.', style: () => ({ id: 'made-cut', label: '', about: '', light: null, look: { paint: false, dither: 0, levels: 256, halo: 0 } }) },
  { title: 'Paint, a pixel at a time', about: 'A disc knows which part it belongs to, and the part knows its paint: bricks, boards, speckle, bands. The paint is worked out afresh at every pixel, so a mortar line is a pixel wide however coarse the cut.', style: () => ({ id: 'made-paint', label: '', about: '', light: null, look: { paint: true, dither: 0, levels: 256, halo: 0 } }) },
  { title: 'Light, a pixel at a time', about: 'The sun through its own shadow map, the sky, every lamp and fire, and the dark where surfaces meet, worked out once for each pixel of the art.', style: () => ({ id: 'made-light', label: '', about: '', look: { dither: 0, levels: 256, halo: 0 } }) },
  { title: 'What glows, and what is see-through', about: 'A halo round whatever gives its own light, then water, glass, fire, weather and sunbeams laid over the lit picture.', style: () => ({ id: 'made-glow', label: '', about: '', look: { dither: 0, levels: 256 } }) },
  { title: 'The finish', about: 'The style you picked: its steps of color, its lines, its marks or its screen. A style is settings on these same passes and nothing more.', style: (s) => s },
]

/** A wheel's scroll for one step of zoom, the least time between two steps (ms), and how many times its size a trackpad pinch's scroll counts. */
const WHEEL_STEP = 100, WHEEL_REST = 160, WHEEL_PINCH = 6
/** How much further apart (or nearer) two fingers come for one step of zoom. */
const PINCH_STEP = 1.4
/** Half the field of view the old page's camera has, so a scene starts framed as it does there. */
const HALF_FOV = (20 * Math.PI) / 180
/** The styles in the order the tab lists them, under a heading each. */
const GROUPS: { label: string; ids: string[] }[] = [
  { label: 'Pixel art', ids: ['pixel', 'blocks', 'inked', 'crt', 'glitch'] },
  { label: 'Drawn and painted', ids: ['cel', 'cutout', 'oil', 'gouache', 'watercolor', 'inkwash', 'pencil', 'colorpencil', 'charcoal', 'chalk'] },
  { label: 'Printed', ids: ['engraving', 'woodcut', 'stipple', 'linocut', 'linocut2', 'halftone', 'newsprint', 'riso', 'blueprint'] },
  { label: 'Made of things', ids: ['text', 'words', 'typewriter', 'braille', 'boxart', 'mosaic', 'knit', 'crossstitch'] },
  { label: 'Seen through something', ids: ['neon', 'thermal', 'anaglyph'] },
]
/** Frames a second a scene may be held on, as stop motion; 0 is smooth. */
const MOTIONS = [0, 12, 8, 6]
const srgb = (c: readonly number[]): Vec3 => (Math.max(c[0], c[1], c[2]) > 1 ? [c[0] / 255, c[1] / 255, c[2] / 255] : [c[0], c[1], c[2]])
/** A way toward the sun as a turn round the upright and a height, in degrees. */
const turned = ([x, y, z]: readonly number[]) => ({ turn: ((Math.atan2(x, z) * 180) / Math.PI + 360) % 360, height: (Math.asin(y / Math.hypot(x, y, z)) * 180) / Math.PI })
const one = <T extends { id: string }>(list: readonly T[], q: string | null): T['id'] | undefined => list.find((x) => x.id === q)?.id

export function DioramaNext() {
  const h1 = useFocusHeading()
  const params = useMemo(() => new URLSearchParams(typeof location === 'undefined' ? '' : location.search), [])
  const calm = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const coarse = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, [])
  const offscreen = params.get('offscreen') === '1'
  const [which, setWhich] = useState(() => DIORAMAS.find((d) => d.id === params.get('scene'))?.id ?? DIORAMAS[0].id)
  // a scene opened from a file (a description as .json): it stays in the page, never in the address
  const [opened, setOpened] = useState<{ doc?: SceneDoc; mesh?: OpenedMesh; scene: Diorama }>()
  const scenes = useMemo(() => (opened ? [...DIORAMAS, opened.scene] : DIORAMAS), [opened])
  const diorama = scenes.find((d) => d.id === which) ?? DIORAMAS[0]
  const openDoc = which === OPENED ? opened?.doc : undefined, openMesh = which === OPENED ? opened?.mesh : undefined
  // the view rocks to either side once a loop, where the scene asks for it and the visitor turns it on
  const [rock, setRock] = useState(() => params.get('rock') === '1')
  const [openNote, setOpenNote] = useState('')
  // how one scene gives way to the next (splat-core/transition.ts), or a plain cut; never under reduced motion
  const [transition, setTransition] = useState<TransitionKind | 'cut'>(() => { const q = params.get('transition'); return q === 'cut' ? 'cut' : TRANSITIONS.find((t) => t.id === q)?.id ?? TRANSITIONS[0].id })
  const overlayCanvas = useRef<HTMLCanvasElement>(null)
  const overlay = useRef<TransitionOverlay | null>(null)
  const leaving = useRef<{ cell: number; seed: number } | undefined>(undefined)
  // How it's made: the step on show (undefined when the tour is shut)
  const [tour, setTour] = useState<number>()
  const [model, setModel] = useState<{ shape: 'blocks' | 'smooth'; busy: boolean; note: string }>({ shape: 'blocks', busy: false, note: '' })
  const [styleId, setStyleId] = useState(() => pixelStyle(params.get('style')).id)
  // what the visitor has changed in each style, by style and then by the setting's place in it (the address holds the style on show's)
  const [styleValues, setStyleValues] = useState<Record<string, PixelStyleValues>>(() => {
    const of = pixelStyle(params.get('style')), got: PixelStyleValues = {}
    for (const s of pixelStyleSettings(of)) { const text = params.get(s.at), v = text === null ? undefined : settingFromText(s, text); if (v !== undefined) got[s.at] = v }
    return { [of.id]: got }
  })
  const [detail, setDetail] = useState(() => one(DETAILS, params.get('detail')) ?? (coarse ? 'standard' : 'fine'))
  const [size, setSize] = useState(() => { const v = Number(params.get('px')); return v >= 1 && v <= 4 ? Math.round(v) : 2 })
  // stop motion: the scene held on this many frames a second in any style (0 plays it smoothly)
  const [motion, setMotion] = useState(() => { const v = Number(params.get('motion')); return MOTIONS.includes(v) ? v : 0 })
  const [time, setTime] = useState<TimeId | undefined>(() => one(TIMES, params.get('time')))
  const [weather, setWeather] = useState<WeatherId | undefined>(() => (params.get('weather') === 'none' ? undefined : one(WEATHERS, params.get('weather')) ?? (params.has('clouds') ? undefined : diorama.weather)))
  const [clouds, setClouds] = useState<CloudId | undefined>(() => one(CLOUD_COVERS, params.get('clouds')))
  const [wind, setWind] = useState<WindId | undefined>(() => one(WINDS, params.get('wind')))
  const [overhead, setOverhead] = useState(() => (params.has('overhead') ? params.get('overhead') !== '0' : diorama.overhead !== false))
  const [skyEffect, setSkyEffect] = useState<SkyEffectId | undefined>(() => (params.get('sky') === 'none' ? undefined : skyEffectAsked(params.get('sky')) ?? diorama.skyEffect))
  const [theme, setTheme] = useState(() => PALETTES.find((x) => x.id === params.get('palette'))?.id ?? 'none')
  const [themeBy, setThemeBy] = useState(1)
  // a shared link's view: `?view=azimuth,elevation,zoom,x,y,z`, taken by the first cut and then dropped from the address
  const askedView = useRef<number[] | undefined>((() => { const v = (params.get('view') ?? '').split(',').map(Number); return v.length === 6 && v.every(Number.isFinite) ? v : undefined })())
  const [zoom, setZoom] = useState(() => (askedView.current ? Math.max(0.5, Math.min(4, askedView.current[2])) : 1))
  const [sharing, setSharing] = useState<string>()
  const [choice, setChoice] = useState<NextExportChoice>({ kind: 'mp4', fps: 24, side: 1080 })
  const [exporting, setExporting] = useState<{ share: number; what?: 'path' } | undefined>()
  const [exportNote, setExportNote] = useState('')
  const stopExport = useRef(false)
  const [drag, setDrag] = useState<'pan' | 'turn'>('turn')
  const [playing, setPlaying] = useState(!offscreen && !calm)
  const [picking, setPicking] = useState(false)
  // the light, as the visitor has changed it from what the style and the scene start it at
  const [sun, setSun] = useState<{ turn?: number; height?: number; power?: number; sky?: number; shadows?: number; lamps?: number; beams?: number }>({})
  const [cutting, setCutting] = useState<{ seconds: number } | undefined>({ seconds: 0 })
  const [failed, setFailed] = useState<string>()
  const [note, setNote] = useState('')
  const [shownId, setShownId] = useState<string>()

  const canvas = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<PixelStage | undefined>(undefined)
  const ease = useRef(new SkyEase())
  /** What plays the scene on show: made anew for each cut and each change of weather, clouds overhead or sky effect. */
  const playing_ = useRef<{ player: ScenePlayer; dressed: Diorama; pixel: PixelPlayer } | undefined>(undefined)
  const cutOf = useRef<{ scene: Diorama; bones: ConstructorParameters<typeof Skeleton>[0] } | undefined>(undefined)

  // how the sky reaches this scene (setting.ts): what of time, weather, wind and sky effects is offered
  const reach = diorama.exposure ?? OPEN
  const space = !reach.time && !reach.weather
  const timed = reach.time && !!diorama.timed
  // a scene with a time of its own to start in is set in it until another is picked
  const timeNow = timed ? time ?? diorama.startsAt : undefined
  const sky = useMemo(() => (!reach.weather ? skyState() : skyState(weather, clouds, reach.windPicked ? wind : undefined)), [reach, weather, clouds, wind])
  const weathered = !isClear(sky)
  // a gloomy sky by day lights the lamps that wait for the dark: the one thing weather cuts the scene again for
  const lampsOn = timeNow && !timeOf(timeNow).dark && gloomy(weather) ? 'always' as const : undefined
  const by = DETAILS.find((d) => d.id === detail)!.by

  // the address follows what is picked
  useEffect(() => {
    const url = new URL(location.href), put = (k: string, v: string | undefined) => { if (v) url.searchParams.set(k, v); else url.searchParams.delete(k) }
    put('scene', which === OPENED ? undefined : which); put('transition', transition === TRANSITIONS[0].id ? undefined : transition); put('style', styleId === PIXEL_STYLES[0].id ? undefined : styleId); put('time', timed ? time : undefined); put('motion', motion ? String(motion) : undefined)
    put('weather', weather ?? (diorama.weather && !clouds ? 'none' : undefined)); put('clouds', clouds); put('wind', wind)
    url.searchParams.delete('view')
    put('sky', skyEffect ?? (diorama.skyEffect ? 'none' : undefined)); put('palette', theme === 'none' ? undefined : theme)
    for (const k of [...url.searchParams.keys()]) if (k.startsWith('look.') || k.startsWith('light.')) url.searchParams.delete(k)
    const mine = styleValues[styleId] ?? {}
    for (const s of pixelStyleSettings(pixelStyle(styleId))) if (mine[s.at] !== undefined) url.searchParams.set(s.at, settingText(s, mine[s.at]))
    history.replaceState(null, '', url)
  }, [which, styleId, timeNow, motion, weather, clouds, wind, skyEffect, theme, styleValues, transition])

  // the stage
  useEffect(() => {
    let st: PixelStage
    try { st = stage.current = new PixelStage(canvas.current!) } catch (e) { setFailed((e as Error).message); return }
    st.onFrame = (info) => setNote(`${info.surfels.toLocaleString('en-US')} surfels, art ${info.art[0] - 2} × ${info.art[1] - 2}${info.fps ? `, ${info.fps.toFixed(0)} frames a second` : ''}`)
    st.onError = (message) => setFailed(message)
    window.__dioramaNext = { ready: false, stage: st, surfels: 0, draw: (t) => st.frame(t ?? 0), read: () => st.read() }
    const seen = new ResizeObserver(() => st.invalidate())
    seen.observe(box.current!)
    return () => { seen.disconnect(); st.dispose(); stage.current = undefined; delete window.__dioramaNext }
  }, [])

  // the cut, in a worker: the newest job's answer is the one kept
  useEffect(() => {
    const worker = new Worker(new URL('./diorama/pixelCut.worker.ts', import.meta.url), { type: 'module' })
    const job: PixelCutJob = { id: 0, scene: which, doc: openDoc, mesh: openMesh, spacing: FINEST / by, time: timeNow, lamps: lampsOn }
    const began = performance.now()
    setFailed(undefined)
    setCutting({ seconds: 0 })
    const clock = setInterval(() => setCutting({ seconds: Math.round((performance.now() - began) / 1000) }), 1000)
    const stop = () => { clearInterval(clock); setCutting(undefined) }
    worker.onerror = (e) => { stop(); setFailed(`the cut stopped (${e.message || 'no reason given'}). This device may not have the memory for this detail: try a lower one`) }
    worker.onmessage = (ev: MessageEvent<PixelCutDone | { id: number; error: string }>) => {
      const m = ev.data, st = stage.current
      stop()
      if ('error' in m) { setFailed(m.error); return }
      if (!st) return
      const of = diorama
      const scene = timeNow && of.timed ? of.timed(timeNow, lampsOn) : of
      const start = scene.views[0].orbit
      const pixel: PixelPlayer = {
        loop: scene.loop,
        pose: (sk, t) => scene.pose(sk, t),
        cutAway: scene.cutAway ? (sk, eye) => scene.cutAway!(sk, eye) : undefined,
        lights: (t) => scene.lights(t),
        sky: [srgb(scene.sky[0]), srgb(scene.sky[1])],
        view: { target: [...start.target] as Vec3, azimuth: start.azimuth, elevation: start.elevation, distance: start.distance, height: 2 * start.distance * Math.tan(HALF_FOV) },
      }
      const same = cutOf.current?.scene.id === scene.id || (cutOf.current?.scene.of ?? cutOf.current?.scene)?.id === of.id
      try { st.setScene(m.scene, pixel, same) } catch (e) { setFailed((e as Error).message); return }
      const asked = askedView.current
      askedView.current = undefined
      if (asked) st.setView({ azimuth: asked[0], elevation: asked[1], target: [asked[3], asked[4], asked[5]] })
      else if (!same) setZoom(1)
      cutOf.current = { scene, bones: m.scene.bones }
      setShownId(`${scene.id} ${timeNow ?? ''} ${performance.now()}`)
      if (window.__dioramaNext) Object.assign(window.__dioramaNext, { surfels: st.info.surfels })
    }
    worker.postMessage(job)
    return () => { clearInterval(clock); worker.terminate() }
  }, [which, openDoc, openMesh, by, timeNow, lampsOn])

  // the sky eases to the weather asked for (at once as the page opens, off screen and under reduced motion)
  const begun = useRef(false)
  useEffect(() => {
    ease.current.set(sky, begun.current && !offscreen && !calm ? performance.now() / 1000 : Infinity)
    begun.current = true
    stage.current?.invalidate()
  }, [sky])

  // what plays over the cut on show: the engine's scene player, with the stage as its host
  useEffect(() => {
    const st = stage.current, cut = cutOf.current
    if (!st || !cut || !shownId) return
    const scene = cut.scene
    const dressed = weathered ? underSky(scene, () => ease.current.at(offscreen ? Infinity : performance.now() / 1000), calm && !offscreen) : scene
    // the stage has its own water and its own sunbeams, and takes walls away itself so the sun still sees them
    const bare = (d: Diorama): Diorama => ({ ...d, cutAway: undefined })
    // Water is drawn by the stage itself from the scene's own heights; lava and a potion are not water to it, so their
    // surfaces stay blobs of their own, laid over the picture like any loose thing
    const pond0 = scene.water?.(), molten = !!(pond0 && (pond0.plan.lava || pond0.plan.potion))
    const player = new ScenePlayer(bare(scene), { skeleton: new Skeleton(cut.bones) }, { dressed: bare(dressed), weather: weathered && !space, overhead, effectDrawn: true, cloudsDrawn: true, fallsDrawn: true, skyEffect: space ? undefined : skyEffect, surface: molten, beams: null })
    const o = scene.views[0].orbit
    const pixel: PixelPlayer = {
      loop: scene.loop,
      cutAway: scene.cutAway ? (sk, eye) => scene.cutAway!(sk, eye) : undefined,
      sky: [srgb(scene.sky[0]), srgb(scene.sky[1])],
      view: { target: [...o.target] as Vec3, azimuth: o.azimuth, elevation: o.elevation, distance: o.distance, height: 2 * o.distance * Math.tan(HALF_FOV) },
      pose: (sk, t) => {
        const wall = performance.now() / 1000, v = st.view
        player.frame(sk, t, { sky: ease.current.at(offscreen ? Infinity : wall), target: ease.current.target, eye: eyeOf({ target: v.target, azimuth: v.azimuth, elevation: v.elevation, unit: st.info.unit }, pixel.view.distance), wall, glow: scene.finish.glow, offscreen }, st)
        // the backdrop is the sky of the moment
        const now = dressed.skyAt?.(t) ?? dressed.sky
        pixel.sky = [srgb(now[0]), srgb(now[1])]
        // and the air: a scene's own haze, or the weather's, measured from the view's target so it stays put on the scene
        st.setHaze(dressed.hazeAt ? dressed.hazeAt(pixel.view.distance) : dressed.haze)
        st.setAurora(player.aurora())
        st.setFalling(player.falling())
        st.setMeteors(player.meteors())
        st.setClouds(player.clouds(calm && !offscreen))
        // the scene's own water as it stands now: its swells, the wind's waves, the rain's rings, foam and spray. The stage
        // draws its surface from these heights (lava and potions, which are not water to it, keep their own)
        const pond = player.water
        if (pond) {
          const v = st.view
          player.wet(t, eyeOf({ target: v.target, azimuth: v.azimuth, elevation: v.elevation, unit: st.info.unit }, pixel.view.distance), st)
          if (!molten) st.setWaterField({ heights: pond.water.h, foam: pond.foam })
        }
      },
    }
    // the same cut, played anew: the view stays
    st.setPlayer(pixel)
    st.setExtras(player.extras)
    playing_.current = { player, dressed, pixel }
    if (window.__dioramaNext) Object.assign(window.__dioramaNext, { player })
    if (offscreen) st.frame(0)
    if (window.__dioramaNext) window.__dioramaNext.ready = true
  }, [shownId, weathered, overhead, skyEffect, space])

  // the style, the light and the finish: settings on the stage
  const plain = pixelStyle(styleId), mine = styleValues[styleId]
  const styled = useMemo(() => styleWith(plain, mine), [plain, mine])
  // How it's made lays a step's own settings over the stage in place of the style, and hands the style back at the end
  const style = useMemo(() => (tour === undefined ? styled : MADE[tour].style(styled)), [styled, tour])
  const setOne = (at: string, v: PixelSettingValue) => setStyleValues((all) => ({ ...all, [styleId]: { ...all[styleId], [at]: v } }))
  useEffect(() => {
    const st = stage.current
    if (!st) return
    st.setStyle(style)
    st.setLook(motion ? { size, hold: motion } : { size })
    // the scene's own sun (or the time of day's), under what the style and then the visitor say
    const way = (timeNow && timeOf(timeNow).sunWay) || diorama.sun || [-0.45, 0.75, 0.5]
    const from = turned(way), shade = Math.min(diorama.shade ?? 0.35, 0.45)
    const l = { ...DEFAULT_LIGHT, skyLight: shade, ...(style.light ?? {}) }
    st.setLight(style.light === null ? null : {
      ...l, sunTurn: sun.turn ?? from.turn, sunHeight: sun.height ?? from.height, sunPower: sun.power ?? l.sunPower, skyLight: sun.sky ?? l.skyLight,
      shadows: sun.shadows ?? l.shadows, lamps: sun.lamps ?? l.lamps, beams: sun.beams ?? l.beams,
    })
    if (calm) { const s = style.look?.screen; st.setLook({ hold: 0, screen: s?.kind === 'crt' ? { ...s, wobble: 0, noise: 0 } : s?.kind === 'glitch' ? { ...s, bursts: 0 } : s?.kind === 'neon' ? { ...s, pace: 0 } : s }) }
  }, [style, size, motion, sun, timeNow, which, shownId])
  useEffect(() => { stage.current?.setPalette(PALETTES.find((x) => x.id === theme)?.colors as [number, number, number][] | undefined, themeBy) }, [theme, themeBy])
  useEffect(() => { stage.current?.setView({ zoom }) }, [zoom, shownId])
  useEffect(() => { stage.current?.setSwing(rock && !calm ? diorama.swing : 0) }, [rock, diorama, shownId])
  useEffect(() => { if (!offscreen) { if (playing) stage.current?.play(); else stage.current?.pause() } }, [playing, shownId])

  // The picture on show is kept over the view while the next scene is cut, and gives way to it by the rule picked
  const keepPicture = () => {
    const st = stage.current, el = overlayCanvas.current
    if (transition === 'cut' || calm || !st || !canvas.current || !el || !shownId) return
    try {
      st.frame(st.time)
      const sheet = pictureOf(st, canvas.current, 1)
      const o = (overlay.current ??= new TransitionOverlay(el))
      o.setFrom(sheet)
      // a cell is an art pixel (several of the canvas's under a screen style), so a transition keeps to the art's own pixels
      leaving.current = { cell: Math.max(1, Math.round(sheet.width / Math.max(1, st.info.art[0] - 2))), seed: Math.floor(Math.random() * 1000) }
      const t = TRANSITIONS.find((x) => x.id === transition)!
      o.draw(t, 0, leaving.current.cell, COVER, leaving.current.seed)
      el.hidden = false
    } catch (e) { console.warn(e); leaving.current = undefined }
  }
  const show = (id: string, from: readonly Diorama[] = scenes) => {
    const d = from.find((x) => x.id === id)
    if (!d || (id === which && id !== OPENED)) return
    keepPicture()
    setWhich(id); setWeather(d.weather); setClouds(undefined); setWind(undefined); setOverhead(d.overhead !== false); setSkyEffect(d.skyEffect); setSun({})
  }
  const pickSky = (key: 'weather' | 'clouds' | 'wind', id: string | undefined) => {
    if (key === 'wind') setWind(id as WindId | undefined)
    else { setWeather(key === 'weather' ? (id as WeatherId | undefined) : undefined); setClouds(key === 'clouds' ? (id as CloudId | undefined) : undefined); setWind(undefined) }
  }

  // A drag turns the view freely (or slides it: the View tab's choice, and Shift or the right button does the other);
  // two fingers pinch to zoom and slide it; the wheel zooms; a tap lands a drop on the water.
  const fingers = useRef(new Map<number, { x: number; y: number }>())
  const held = useRef({ moved: 0, other: false, apart: 0 })
  const twoOf = () => { const [a, b] = [...fingers.current.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(a.x - b.x, a.y - b.y) } }
  const onDown = (e: React.PointerEvent) => {
    if (!fingers.current.size) held.current = { moved: 0, other: e.shiftKey || e.button === 2, apart: 0 }
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.current.size === 2) { held.current.apart = twoOf().apart; held.current.moved = 99 }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: React.PointerEvent) => {
    const st = stage.current, was = fingers.current.get(e.pointerId)
    if (!was || !st) return
    if (fingers.current.size >= 2) {
      const before = twoOf()
      fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      const now = twoOf()
      st.pan(now.x - before.x, now.y - before.y)
      // zoom goes in whole steps: one each time the fingers have come that much further apart, or nearer
      const by = now.apart / Math.max(1, held.current.apart)
      if (by > PINCH_STEP) { zoomBy(1, now); held.current.apart = now.apart } else if (by < 1 / PINCH_STEP) { zoomBy(-1, now); held.current.apart = now.apart }
      return
    }
    const dx = e.clientX - was.x, dy = e.clientY - was.y
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    held.current.moved += Math.abs(dx) + Math.abs(dy)
    if ((drag === 'pan') !== held.current.other) st.pan(dx, dy)
    else { const v = st.view; st.setView({ azimuth: (v.azimuth - dx * 0.4 + 360) % 360, elevation: Math.max(5, Math.min(85, v.elevation + dy * 0.3)) }) }
  }
  const onUp = (e: React.PointerEvent, tap: boolean) => {
    if (!fingers.current.delete(e.pointerId)) return
    if (tap && !fingers.current.size && held.current.moved < 5) stage.current?.drop(e.clientX, e.clientY)
  }
  // a step of zoom, about a point of the page where one is given (the cursor, the middle of a pinch), else the picture's middle
  const zoomBy = (way: 1 | -1, about?: { x: number; y: number }) => {
    const st = stage.current, z = st?.view.zoom ?? zoom
    const next = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.reduce((best, x, i) => (Math.abs(x - z) < Math.abs(ZOOMS[best] - z) ? i : best), 0) + way))]
    if (about && st) st.zoomAbout(next, about.x, about.y)
    setZoom(next)
  }
  useEffect(() => {
    const el = box.current
    if (!el) return
    // A wheel's click is one event of about 100; a trackpad sends dozens of small ones a second, and goes on sending
    // them as it coasts. So what is scrolled is added up, a step is taken each `WHEEL_STEP` of it, and never two within
    // `WHEEL_REST` (a trackpad's pinch comes as wheel events with Ctrl held, a few units each: those count for more)
    let owed = 0, last = 0
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const now = performance.now()
      owed += e.deltaY * (e.deltaMode === 1 ? 16 : 1) * (e.ctrlKey ? WHEEL_PINCH : 1)
      if (Math.abs(owed) < WHEEL_STEP) return
      // within the rest after a step, what coasts in is dropped, not saved up for a second step
      if (now - last < WHEEL_REST) { owed = 0; return }
      zoomRef.current(owed < 0 ? 1 : -1, { x: e.clientX, y: e.clientY })
      owed = 0; last = now
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [])
  const zoomRef = useRef(zoomBy)
  zoomRef.current = zoomBy
  const reset = () => { const o = diorama.views[0].orbit; stage.current?.setView({ target: [...o.target] as Vec3, azimuth: o.azimuth, elevation: o.elevation }); setZoom(1) }

  // the new scene is in the view: the old picture gives way to it
  useEffect(() => {
    const kept = leaving.current, o = overlay.current, el = overlayCanvas.current, st = stage.current
    if (!kept || !o || !el || !st || !shownId) return
    leaving.current = undefined
    const t = TRANSITIONS.find((x) => x.id === transition)
    if (!t) { el.hidden = true; return }
    // off screen it goes by the stage's clock, which moves only as a check draws, so a check sees it go by
    const now = () => (offscreen ? st.time : performance.now() / 1000)
    let start: number | undefined, raf = 0
    const step = () => {
      start ??= now()
      const p = Math.min(1, Math.max(0, now() - start) / t.seconds)
      o.draw(t, p, kept.cell, COVER, kept.seed)
      if (p < 1) raf = requestAnimationFrame(step)
      else el.hidden = true
    }
    // a frame's wait, so it opens onto the new scene drawn and not onto a blank view
    raf = requestAnimationFrame(() => { raf = requestAnimationFrame(step) })
    return () => { cancelAnimationFrame(raf); el.hidden = true }
  }, [shownId])
  useEffect(() => () => { overlay.current?.dispose(); overlay.current = null }, [])

  // Open a file: a scene description (.json), checked as the old page checks one, then cut like any scene
  const openFile = async (files: FileList | null) => {
    const all = [...(files ?? [])], f = all.find((x) => /\.(obj|glb|json)$/i.test(x.name)) ?? all[0]
    if (!f) return
    try {
      // a 3D model (.obj, with its .mtl if picked with it, or .glb): a scene of its own, turning on a plinth
      if (!/\.json$/i.test(f.name)) {
        setOpenNote(`Reading ${f.name}…`)
        const { readMeshFile } = await import('../splat-engine/meshFile.ts')
        const bytes = new Uint8Array(await f.arrayBuffer()), mtl = await all.find((x) => /\.mtl$/i.test(x.name))?.text()
        const file = readMeshFile(f.name, bytes, mtl)
        const images = await Promise.all(file.images.map((im) => decodeImage(im.bytes, im.mime).catch(() => ({ width: 1, height: 1, data: new Uint8ClampedArray([255, 255, 255, 255]) }))))
        const mesh: OpenedMesh = { name: f.name, bytes, mtl, images }
        const scene = meshScene(mesh)
        setOpened({ mesh, scene })
        setOpenNote(`Opened ${f.name}: ${(file.mesh.indices.length / 3).toLocaleString('en-US')} triangles. It stays on this device.`)
        show(OPENED, [...DIORAMAS, scene])
        return
      }
      const { readScene, MOST_BYTES } = await import('./diorama/review.ts')
      const read = f.size > MOST_BYTES ? { doc: undefined, problems: [`file: over ${MOST_BYTES / 1000} KB, which no scene needs`] } : readScene(await f.text())
      if (!read.doc) { setOpenNote(`Not opened. ${read.problems.slice(0, 4).join('; ')}${read.problems.length > 4 ? `; and ${read.problems.length - 4} more` : ''}.`); return }
      const scene = described(OPENED, read.doc, `${read.doc.name}, a scene opened from a file`)
      setOpened({ doc: read.doc, scene })
      setOpenNote(`Opened ${read.doc.name}. It stays on this device.`)
      show(OPENED, [...DIORAMAS, scene])
    } catch (e) { setOpenNote(`Not opened: ${(e as Error).message}.`) }
  }

  // Save as a 3D model: made in a worker from the scene's own blobs at the detail on show, on its bones, with its loop
  const saveModel = () => {
    if (model.busy) return
    setModel((m) => ({ ...m, busy: true, note: 'Making the model…' }))
    const worker = new Worker(new URL('./diorama/pixelCut.worker.ts', import.meta.url), { type: 'module' })
    const done = (note: string) => { worker.terminate(); setModel((m) => ({ ...m, busy: false, note })) }
    worker.onerror = (e) => done(`The model could not be made: ${e.message || 'the worker stopped'}.`)
    worker.onmessage = (ev: MessageEvent<PixelModelDone | { id: number; error: string }>) => {
      const m = ev.data
      if ('error' in m) { done(`The model could not be made: ${m.error}.`); return }
      download(m.glb, `${which}-${model.shape}.glb`, 'model/gltf-binary')
      done(`Saved ${m.triangles.toLocaleString('en-US')} triangles on ${m.bones} bones with its ${diorama.loop} second loop: ${(m.glb.length / 1e6).toFixed(1)} MB.`)
    }
    // a model is made from a cut a little coarser than the old Finest whatever the detail on show, in cubes two cells
    // across: at Finest itself the bee came to 300,000 triangles and 26 MB, more than a file wants
    const job: PixelCutJob = { id: 0, scene: which, doc: openDoc, mesh: openMesh, spacing: FINEST * 1.5, time: timeNow, lamps: lampsOn, model: { shape: model.shape, cell: FINEST * 3 } }
    worker.postMessage(job)
  }

  // Share: the address (scene, style and its settings, time, weather, palette) with the pixel size, the detail and the view as it stands
  const share = () => {
    const url = new URL(location.href), st = stage.current
    url.searchParams.delete('offscreen')
    url.searchParams.set('px', String(size)); url.searchParams.set('detail', detail)
    if (st) { const v = st.view, r = (x: number) => String(Math.round(x * 1000) / 1000); url.searchParams.set('view', [v.azimuth, v.elevation, v.zoom, ...v.target].map(r).join(',')) }
    setSharing(url.href)
  }
  // Export: the scene is held while its frames are drawn one by one, then handed back as it was
  const exportSide = style.look?.screen ? 0 : choice.side
  const saveFrame = async () => {
    const st = stage.current
    if (!st || !canvas.current) return
    try { download(await frameOf(st, canvas.current, st.time, exportSide || 1), exportName(which, styleId, 'frame', 'png'), 'image/png'); setExportNote('Saved this frame.') } catch (e) { setExportNote(`Not saved: ${(e as Error).message}.`) }
  }
  const saveLoop = async () => {
    const st = stage.current
    if (!st || !canvas.current || exporting) return
    const was = playing, at = st.time
    stopExport.current = false
    st.pause(); setExporting({ share: 0 }); setExportNote('')
    try {
      const bytes = await loopOf(st, canvas.current, diorama.loop, { ...choice, side: exportSide || 1 }, (share) => { setExporting({ share }); return !stopExport.current })
      if (bytes) { download(bytes, exportName(which, styleId, 'loop', choice.kind), choice.kind === 'mp4' ? 'video/mp4' : 'image/png'); setExportNote(`Saved the loop: ${(bytes.length / 1e6).toFixed(1)} MB.`) } else setExportNote('Stopped.')
    } catch (e) {
      setExportNote(`The loop could not be exported: ${(e as Error).message}.${choice.kind === 'mp4' ? ' An animated PNG may work where a video does not.' : ''}`)
    }
    setExporting(undefined)
    st.frame(at)
    if (was && !offscreen) st.play()
  }

  // a flight along the camera path (diorama/PathControls.tsx), the scene playing on as the camera flies
  const savePath = async (seconds: number, fly: (u: number) => void) => {
    const st = stage.current
    if (!st || !canvas.current || exporting) return
    const was = playing, at = st.time, view = st.view
    stopExport.current = false
    st.pause(); setExporting({ share: 0, what: 'path' }); setExportNote('')
    try {
      const bytes = await flightOf(st, canvas.current, seconds, at, { ...choice, side: exportSide || 1 }, fly, (share) => { setExporting({ share, what: 'path' }); return !stopExport.current })
      if (bytes) { download(bytes, exportName(which, styleId, 'path', choice.kind), choice.kind === 'mp4' ? 'video/mp4' : 'image/png'); setExportNote(`Saved the flight: ${(bytes.length / 1e6).toFixed(1)} MB.`) } else setExportNote('Stopped.')
    } catch (e) {
      setExportNote(`The flight could not be exported: ${(e as Error).message}.${choice.kind === 'mp4' ? ' An animated PNG may work where a video does not.' : ''}`)
    }
    setExporting(undefined)
    st.setView(view)
    st.frame(at)
    if (was && !offscreen) st.play()
  }

  const lit = style.light !== null
  const base = { ...DEFAULT_LIGHT, ...(style.light ?? {}) }
  const sunFrom = turned((timeNow && timeOf(timeNow).sunWay) || diorama.sun || [-0.45, 0.75, 0.5])
  const pct = (v: number) => `${Math.round(v * 100)}%`
  const waiting = cutting ? `Cutting ${diorama.label}: ${cutting.seconds} s` : ''

  return (
    <div className="pb-4">
      <Crumbs here="Diorama" parent={{ label: 'Experiments', href: href({ page: 'experiments' }) }} />
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2 pt-4 pb-6">
        <h1 ref={h1} tabIndex={-1} className="font-display text-4xl outline-none sm:text-5xl">Diorama</h1>
        <p className="max-w-xl text-lg text-ink-muted">
          Small scenes made of blobs, drawn sharp on the new pixel renderer. This page is being moved onto it:
          tap to poke is still on <a className="underline" href={href({ page: 'diorama' })}>today's Diorama</a>.
        </p>
      </header>
      <Workbench
        viewLabel="The scene"
        view={
          <div
            ref={box}
            data-testid="diorama-next-view"
            className="absolute inset-0 touch-none overflow-hidden bg-black"
            style={{ cursor: 'grab' }}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={(e) => onUp(e, true)}
            onPointerCancel={(e) => onUp(e, false)}
            onContextMenu={(e) => e.preventDefault()}
          >
            <canvas ref={canvas} className="absolute block max-w-none" style={{ imageRendering: 'pixelated' }} aria-label={diorama.about} role="img" />
            <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={reset} className="absolute right-3 bottom-3 z-10 cursor-pointer rounded-full bg-paper/85 px-3 py-1 text-xs text-ink shadow hover:bg-paper max-sm:right-2 max-sm:bottom-2" data-testid="diorama-next-reset">Reset view</button>
            <canvas ref={overlayCanvas} aria-hidden hidden className="pointer-events-none absolute inset-0 h-full w-full" style={{ imageRendering: 'pixelated' }} data-testid="diorama-next-transition" />
            {failed && (
              <p role="alert" className="absolute inset-x-3 top-3 rounded-lg bg-paper/90 px-3 py-2 text-sm text-ink" data-testid="diorama-next-failed">Could not draw this scene: {failed}. <button type="button" className="underline" onClick={() => location.reload()}>Load the page again</button></p>
            )}
            {cutting && !failed && <LoadingMark testid="diorama-next-loading" />}
            {cutting && cutting.seconds > 2 && (
              <p aria-hidden className="pointer-events-none absolute inset-x-0 bottom-3 text-center text-sm"><span className="rounded-full bg-paper/80 px-3 py-1 text-ink">{waiting}</span></p>
            )}
          </div>
        }
        status={<span role="status" data-testid="diorama-next-status">{failed ? `Could not draw: ${failed}` : cutting ? waiting : note}</span>}
        tabsLabel="Options"
        fullTools={
          <ViewPopup label="Export" title="Export" testId="diorama-next-full-export">
            <div className="grid gap-2">
              <div className="grid grid-cols-2 gap-1.5">
                <Select label="Saved as" value={choice.kind} onChange={(k) => setChoice(k === 'png' ? { ...choice, kind: 'png', side: Math.min(choice.side, 720) } : { ...choice, kind: 'mp4' })} options={[{ id: 'mp4', label: 'Video (MP4)' }, { id: 'png', label: 'Animated PNG' }]} />
                <Select label="Frames a second" value={String(choice.fps)} onChange={(f) => setChoice({ ...choice, fps: Number(f) as typeof choice.fps })} options={EXPORT_RATES.map((f) => ({ id: String(f), label: `${f} a second` }))} />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {exporting
                  ? <Button small onClick={() => { stopExport.current = true }}>Stop</Button>
                  : <Button small primary onClick={saveLoop} disabled={!shownId}>Export the loop</Button>}
                <Button small onClick={saveFrame} disabled={!!exporting || !shownId}>Save this frame</Button>
                <Button small onClick={share}>Share</Button>
              </div>
              <p role="status" className="text-xs text-ink-faint empty:hidden">{exporting ? `${exporting.what === 'path' ? 'Drawing the flight' : 'Drawing the loop'}: ${Math.round(exporting.share * 100)}%` : exportNote}</p>
            </div>
          </ViewPopup>
        }
        footer={tour === undefined
          ? <div className="flex flex-wrap items-center gap-3"><Button small onClick={() => setTour(0)} data-testid="diorama-next-tour">How it's made</Button><span className="text-xs text-ink-faint">Five steps, shown on this scene.</span></div>
          : (
            <div className="grid gap-2" data-testid="diorama-next-tour-step">
              <p className="text-sm"><span className="font-medium">{tour + 1} of {MADE.length}: {MADE[tour].title}.</span> <span className="text-ink-muted">{MADE[tour].about}</span></p>
              <div className="flex flex-wrap gap-2">
                <Button small onClick={() => setTour(Math.max(0, tour - 1))} disabled={tour === 0}>Back</Button>
                {tour < MADE.length - 1 ? <Button small primary onClick={() => setTour(tour + 1)}>Next</Button> : null}
                <Button small primary={tour === MADE.length - 1} onClick={() => setTour(undefined)}>Done</Button>
              </div>
            </div>
          )}
        tabs={[
          {
            id: 'scene', label: 'Scene', content: (
              <div className={TAB_SECTIONS}>
                <div className="grid gap-2">
                  <p className="text-sm text-ink-muted">Current scene selected: <span className="font-medium text-ink" data-testid="diorama-next-current">{diorama.label}</span></p>
                  <div className="flex items-stretch gap-1.5">
                    <Button aria-label="Previous scene" onClick={() => show(stepped(scenes, which, -1).id)}>‹</Button>
                    <Button primary className="flex-1" aria-haspopup="dialog" onClick={() => setPicking(true)} data-testid="diorama-next-picker">Select a Scene</Button>
                    <Button aria-label="Next scene" onClick={() => show(stepped(scenes, which, 1).id)}>›</Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="cursor-pointer rounded border border-rule px-3 py-1 text-xs hover:border-ink-faint hover:bg-paper-sunk">
                      Open a file
                      <input type="file" multiple accept=".json,.obj,.mtl,.glb,application/json,model/gltf-binary" className="sr-only" data-testid="diorama-next-open" onChange={(e) => { void openFile(e.target.files).then(() => { e.target.value = '' }) }} />
                    </label>
                    <span className="text-xs text-ink-faint" role="status" data-testid="diorama-next-open-note">{openNote || 'A scene description (.json), or a 3D model (.glb, or .obj with its .mtl) to stand on a plinth.'}</span>
                  </div>
                </div>
                <>
                    <TimeControls drop own={!diorama.startsAt} time={timeNow} onPick={setTime} timed={timed} prefix="diorama-next" why={reach.time ? undefined : reach.why} />
                    <WeatherControls drop weather={weather} clouds={clouds} wind={wind} overhead={overhead} onPick={pickSky} onOverhead={setOverhead} calm={calm} prefix="diorama-next" window={!!diorama.outdoors} exposure={reach} />
                    <Field label="Sky effect">
                      <Select testId="diorama-next-sky" value={reach.skyEffects && skyEffect ? skyEffect : ''} onChange={(id) => setSkyEffect(SKY_EFFECTS.find((e) => e.id === id)?.id)} options={[{ id: '', label: 'None' }, ...SKY_EFFECTS.map((e) => ({ id: e.id, label: e.label, disabled: !reach.skyEffects }))]} />
                    </Field>
                  </>
                {lit ? <div className="grid gap-4" data-testid="diorama-next-light">
                  <h2 className="text-sm font-semibold">Light</h2>
                <div className="grid gap-2">
                  <Slider label="Sun from" value={sun.turn ?? sunFrom.turn} min={0} max={360} step={5} onChange={(v) => setSun({ ...sun, turn: v })} format={(v) => `${Math.round(v)}°`} />
                  <Slider label="Sun height" value={sun.height ?? sunFrom.height} min={5} max={85} step={1} onChange={(v) => setSun({ ...sun, height: v })} format={(v) => `${Math.round(v)}°`} />
                  <Slider label="Sun strength" value={sun.power ?? base.sunPower} min={0} max={2} step={0.05} onChange={(v) => setSun({ ...sun, power: v })} format={pct} />
                  <Slider label="Sky light" value={sun.sky ?? (style.light?.skyLight ?? Math.min(diorama.shade ?? 0.35, 0.45))} min={0} max={1} step={0.05} onChange={(v) => setSun({ ...sun, sky: v })} format={pct} />
                </div>
                <div className="grid gap-2">
                  <Slider label="Shadows" value={sun.shadows ?? base.shadows} min={0} max={1} step={0.05} onChange={(v) => setSun({ ...sun, shadows: v })} format={pct} />
                  <Slider label="Lamps and fire" value={sun.lamps ?? base.lamps} min={0} max={2} step={0.05} onChange={(v) => setSun({ ...sun, lamps: v })} format={pct} />
                  <Slider label="Sunbeams" value={sun.beams ?? base.beams} min={0} max={2} step={0.05} onChange={(v) => setSun({ ...sun, beams: v })} format={pct} hint="Through a room's windows, where it has them." />
                </div>
                <div><Button small onClick={() => setSun({})}>The scene's own light</Button></div>
                </div> : <div className="grid gap-1.5"><h2 className="text-sm font-semibold">Light</h2><p className="text-sm text-ink-muted">This style works out no light.</p></div>}
                <Field label="Changing scenes">
                  <Select testId="diorama-next-transitions" value={calm ? 'cut' : transition} onChange={(id) => setTransition(id as typeof transition)} options={[{ id: 'cut', label: 'Cut' }, ...TRANSITIONS.map((t) => ({ id: t.id, label: t.name, disabled: calm }))]} />
                  <p className="mt-1.5 text-xs text-ink-faint">{calm ? 'Your device asks for less motion, so scenes change with a cut.' : 'How the last scene gives way to the next.'}</p>
                </Field>
              </div>
            ),
          },
          {
            id: 'style', label: 'Style', content: (
              <div className={TAB_SECTIONS}>
                <div className="grid gap-3">
                  <Field label="Drawn as">
                    <Select testId="diorama-next-styles" value={styleId} onChange={setStyleId} options={GROUPS.map((g) => ({ label: g.label, options: g.ids.map((id) => pixelStyle(id)).filter((x, i) => x.id === g.ids[i]).map((x) => ({ id: x.id, label: x.label })) }))} />
                  </Field>
                  <p className="text-xs text-ink-faint">{style.about}</p>
                  <Field label="Pixel size">
                    <Select value={String(size)} onChange={(p) => setSize(Number(p))} options={[1, 2, 3, 4].map((p) => ({ id: String(p), label: `${p}×` }))} />
                  </Field>
                </div>
                <div className="grid gap-2" data-testid="diorama-next-settings">
                  {pixelStyleSettings(plain).map((s) => <SettingControl key={`${styleId} ${s.at}`} setting={s} value={mine?.[s.at] ?? pixelSettingStart(plain, s)} onChange={(v) => setOne(s.at, v)} />)}
                  {mine && Object.keys(mine).length > 0 && <div><Button small onClick={() => setStyleValues((all) => ({ ...all, [styleId]: {} }))}>Back to how {plain.label} starts</Button></div>}
                </div>
                <div className="grid gap-2">
                  <Field label="Palette">
                    <Select testId="diorama-next-palette" value={theme} onChange={setTheme} options={[{ id: 'none', label: 'Full color' }, ...PALETTES.filter((x) => x.id !== 'none' && x.colors.length).map((x) => ({ id: x.id, label: x.label }))]} />
                  </Field>
                  {theme !== 'none' && <Slider label="Palette strength" value={themeBy} min={0} max={1} step={0.05} onChange={setThemeBy} format={pct} hint="A palette colors the picture without limiting its steps." />}
                </div>
              </div>
            ),
          },
          {
            id: 'export', label: 'Export', content: (
              <div className={TAB_SECTIONS}>
                <div className="grid gap-2">
                  <p className="text-sm text-ink-muted">A link opens this scene with your style, settings, weather and view.</p>
                  <div><Button small onClick={share} data-testid="diorama-next-share">Share</Button></div>
                </div>
                <div className="grid gap-2">
                  <Field label="Saved as">
                    <Select value={choice.kind} onChange={(k) => setChoice(k === 'png' ? { ...choice, kind: 'png', side: Math.min(choice.side, 720) } : { ...choice, kind: 'mp4' })} options={[{ id: 'mp4', label: 'Video (MP4)' }, { id: 'png', label: 'Animated PNG' }]} />
                  </Field>
                  <Field label="Frames a second">
                    <Select value={String(choice.fps)} onChange={(f) => setChoice({ ...choice, fps: Number(f) as typeof choice.fps })} options={EXPORT_RATES.map((f) => ({ id: String(f), label: String(f) }))} />
                  </Field>
                  {style.look?.screen
                    ? <p className="text-xs text-ink-faint">This style is saved at the size it is drawn on this screen.</p>
                    : <Field label="Longest side">
                        <Select value={String(choice.side)} onChange={(x) => setChoice({ ...choice, side: Number(x) })} options={[480, 720, 1080, 1920].filter((x) => choice.kind === 'mp4' || x <= 720).map((x) => ({ id: String(x), label: `${x} pixels` }))} />
                      </Field>}
                  <p className="text-xs text-ink-faint">Every art pixel is saved as a whole square of pixels, the biggest that fits the side picked, so nothing is smoothed.</p>
                </div>
                <div className="grid gap-2">
                  <div className="flex flex-wrap gap-2">
                    <Button small onClick={saveFrame} disabled={!!exporting || !shownId} data-testid="diorama-next-save-frame">Save this frame</Button>
                    {exporting
                      ? <Button small onClick={() => { stopExport.current = true }}>Stop</Button>
                      : <Button small primary onClick={saveLoop} disabled={!shownId} data-testid="diorama-next-save-loop">Export the loop</Button>}
                  </div>
                  <p className="text-xs text-ink-faint" role="status" data-testid="diorama-next-export-note">{exporting ? `${exporting.what === 'path' ? 'Drawing the flight' : 'Drawing the loop'}: ${Math.round(exporting.share * 100)}%` : exportNote}</p>
                </div>
                <PathControls stage={() => stage.current} distance={diorama.views[0].orbit.distance} ready={!!shownId} busy={!!exporting} resetKey={shownId} prefix="diorama-next" onExport={(seconds, fly) => void savePath(seconds, fly)} />
                <div className="grid gap-2">
                  <Field label="As a 3D model">
                    <Select value={model.shape} onChange={(v) => setModel({ ...model, shape: v as typeof model.shape })} options={[{ id: 'blocks', label: 'Blocks' }, { id: 'smooth', label: 'Smooth' }]} />
                  </Field>
                  <div><Button small onClick={saveModel} disabled={model.busy || !shownId} data-testid="diorama-next-save-model">Save as a 3D model (.glb)</Button></div>
                  <p className="text-xs text-ink-faint" role="status" data-testid="diorama-next-model-note">{model.note || 'The scene as a mesh on its bones, with its loop as one clip, for a game engine or a 3D program. Its lights, sky, water, weather and style are not in it.'}</p>
                </div>
              </div>
            ),
          },
          {
            id: 'view', label: 'View', content: (
              <div className={TAB_SECTIONS}>
                <Field label="Detail">
                  <Select testId="diorama-next-detail" value={detail} onChange={(id) => setDetail(id as typeof detail)} options={DETAILS.map((d) => ({ id: d.id, label: d.label }))} />
                </Field>
                <div className="grid gap-2">
                  <div className="flex flex-wrap gap-1.5">
                    <Chip small onClick={() => stage.current?.turn(-1)}>Turn left</Chip>
                    <Chip small onClick={() => stage.current?.turn(1)}>Turn right</Chip>
                    <Chip small onClick={() => zoomBy(-1)}>Zoom out</Chip>
                    <Chip small onClick={() => zoomBy(1)}>Zoom in</Chip>
                    <Chip small onClick={reset}>Reset</Chip>
                  </div>
                  <Field label="Dragging">
                    <Select value={drag} onChange={(v) => setDrag(v as typeof drag)} options={[{ id: 'turn', label: 'Turns it freely' }, { id: 'pan', label: 'Slides the view' }]} />
                  </Field>
                  <p className="text-xs text-ink-faint">Zooming goes toward the cursor or the pinch; Reset view on the picture puts it back. Two fingers pinch to zoom and slide the view; with a mouse, the wheel zooms and Shift or the right button does the other kind of drag. Fine detail shimmers while the view turns freely: sliding it and turning in steps hold still.</p>
                </div>
                <div className="grid gap-1.5">
                  <Field label="Motion">
                    <Select testId="diorama-next-motion" disabled={calm} value={String(calm ? 0 : motion)} onChange={(v) => setMotion(Number(v))} options={MOTIONS.map((m) => ({ id: String(m), label: m ? `Stop motion, ${m} frames a second` : 'Smooth' }))} />
                  </Field>
                  <p className="text-xs text-ink-faint">{calm ? 'Your device asks for less motion.' : 'Stop motion holds the scene on a few frames a second, in any style.'}</p>
                </div>
                <Toggle label="Play" checked={playing} onChange={setPlaying} />
                <div className="grid gap-1.5">
                  <Toggle label="Rock the view" checked={rock && !calm && diorama.swing > 0} onChange={setRock} disabled={calm || !(diorama.swing > 0)} />
                  <p className="text-xs text-ink-faint">{calm ? 'Your device asks for less motion, so the view holds still.' : diorama.swing > 0 ? 'The view rocks to either side once a loop, as the scene asks. Fine detail shimmers while it does: every surface lands on new pixels at each angle.' : 'This scene does not ask for a rocking view.'}</p>
                </div>
              </div>
            ),
          },
        ]}
      />
      <ShareDialog link={sharing} title={`${diorama.label} on Blobscape`} onClose={() => setSharing(undefined)} />
      <ScenePicker open={picking} onClose={() => setPicking(false)} scenes={DIORAMAS.map((d) => ({ id: d.id, label: d.label, about: d.about, loop: true }))} current={which} onPick={(id) => { show(id); setPicking(false) }} />
    </div>
  )
}

const hexOf = (c: readonly number[]) => `#${c.map((x) => Math.round(Math.max(0, Math.min(1, x)) * 255).toString(16).padStart(2, '0')).join('')}`

/** One of a style's own settings, drawn from the engine's list of them. */
function SettingControl({ setting: s, value, onChange }: { setting: PixelSetting; value: PixelSettingValue; onChange: (v: PixelSettingValue) => void }) {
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

/** A picture from a model file, decoded to its pixels (a worker can't decode one everywhere, so the page does and hands them over). */
async function decodeImage(bytes: Uint8Array, mime: string): Promise<{ width: number; height: number; data: Uint8ClampedArray }> {
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: mime }))
  const c = new OffscreenCanvas(bitmap.width, bitmap.height), g = c.getContext('2d')!
  g.drawImage(bitmap, 0, 0)
  const { data, width, height } = g.getImageData(0, 0, bitmap.width, bitmap.height)
  bitmap.close()
  return { width, height, data }
}

