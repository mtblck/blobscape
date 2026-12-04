import { byStrength, deviceStarts } from '../shared/device.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { PHONE_STEPPED, overPhone } from './diorama/phoneBudget.ts'
import { LoadingMark } from '../shared/BlobLoader.tsx'
import { Button, Field, Select, Slider, Toggle } from '../shared/ui.tsx'
import { TAB_SECTIONS, Workbench } from '../shared/Workbench.tsx'
import { Crumbs, useFocusHeading } from './Shell.tsx'
import { href } from './routes.ts'
import { Stick } from './Stick.tsx'
import { detailAsked, labelNames, writeDetail } from '../shared/detail.ts'
import { ZOOMS } from './diorama/viewGestures.tsx'
import { PIXEL_STYLES, PixelStage, pixelStyleSettings, settingFromText, settingText, styleWith, type PixelPlayer, type PixelScene, type PixelStyleValues, type Vec3 } from '../splat-engine/pixel/index.ts'
import { PixelStyleControls, calmScreen, paletteAsked, paletteColors, startingStyle } from './styles/PixelStyleControls.tsx'
import { Forest } from './forest/forest.ts'
import { SEASONS, type Season } from './forest/plants.ts'
import { AIR, MIST_FAR, MIST_NEAR, type Input } from './forest/world.ts'
import { CHASE_FOV, CHASE_FOV_NARROW, chaseView, chased, copyPose, firstBones, followed, lookAt, steerChase, steerForest, type Chase, type ForestCutJob, type Push } from './forest/pixelForest.ts'

/**
 * Forest Walk on the pixel renderer (`?engine=new`): the elf, the fox and the whole forest cut into hard surfels that bend
 * with their bones (pixel/creature.ts `cutPixelCreature`, the forest's some 760 bones named in full), drawn by a
 * `PixelStage` through its flat view snapped to the art's pixels, which follows the elf, or (Camera: Chase, `?camera=chase`)
 * through the stage's view with perspective, behind the elf and swinging round after it as the blob engine's page's
 * camera does. The page on the blob engine (ForestWalk.tsx) is still the default; this one has no grass fire.
 */

declare global {
  interface Window {
    __forestNext?: {
      ready: boolean
      stage: PixelStage
      surfels: number
      bones: number
      /** Walks `seconds` with `input` (the walk's own forward and turn, or a push in the picture) in steps of a thirtieth, then draws. */
      frame(seconds?: number, input?: Input | Push): void
      /** Walks as `frame` does without drawing (a software GPU takes a second a frame). */
      step(seconds: number, input?: Input | Push): void
      read(): Uint8Array
      forest: Forest
      /** Where the elf's middle is in the view box, 0 to 1 across and down. */
      elfOnScreen(): [number, number] | undefined
      /** The elf's two ankles: where they are and whether each is down. */
      feet(): { at: Vec3; down: boolean }[]
    }
  }
}

/** Detail: how many blobs, relative (the page on the blob engine's). A phone starts on the lightest. */
const DETAIL = [{ id: 0.35, label: 'Light' }, { id: 1, label: 'Full' }, { id: 2, label: 'Lush' }]
const LOOKS = [{ id: 'forest', label: 'Forest' }, { id: 'dusk', label: 'Dusk' }, { id: 'autumn', label: 'Autumn' }]
/** How high the view looks down from, degrees. */
const HEIGHTS = [{ id: 25, label: 'Low' }, { id: 35, label: 'Middle' }, { id: 55, label: 'High' }]
/** How much of the world the picture's height shows, meters, at zoom 1. */
const VIEW_HEIGHT = 7
/** The view starts behind the elf, looking up the path (+z). */
const BEHIND = 180
/** The two cameras: flat, following the elf and turned only by the visitor, or chasing it with perspective. */
const CAMERAS = [{ id: 'flat', label: 'Flat' }, { id: 'chase', label: 'Chase' }] as const
type CameraId = (typeof CAMERAS)[number]['id']

const srgb = (hex: number): Vec3 => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((c) => c / 255) as Vec3
const linear = (c: Vec3): Vec3 => c.map((x) => x ** 2.2) as Vec3
/**
 * The season's mist as the stage's haze: in the flat view measured past the view's target, as before; in the chase view
 * from about where the blob engine's page starts it by distance from the eye (which stands some 5.5 m back).
 */
function hazeFor(mist: Vec3, camera: CameraId) {
  const back = 5.5
  return camera === 'chase' ? { color: linear(mist), from: MIST_NEAR - back, to: MIST_FAR - back } : { color: linear(mist), from: MIST_NEAR - 3, to: MIST_FAR - 6 }
}

const KEYS: Record<string, [number, number]> = { ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] }

export function ForestNext() {
  const h1 = useFocusHeading()
  const params = useMemo(() => new URLSearchParams(typeof location === 'undefined' ? '' : location.search), [])
  const calm = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const coarse = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, [])
  const offscreen = params.get('offscreen') === '1'
  const [season, setSeason] = useState<Season>(() => SEASONS.find((s) => s.id === params.get('season'))?.id ?? 'summer')
  const [look, setLook] = useState(() => LOOKS.find((l) => l.id === params.get('look'))?.id ?? 'forest')
  const [stepped, setStepped] = useState(false)
  // where this device opens: its detail, pixel size and block size (shared/device.ts)
  const starts = useMemo(deviceStarts, [])
  const [detail, setDetail] = useState(() => detailAsked(DETAIL, labelNames)?.id ?? byStrength(starts.detail, { high: 2, mid: 1, low: 0.35 }))
  // under reduced motion the forest stands grown and still; both can be turned back on
  const [sprout, setSprout] = useState(!calm)
  const [wind, setWind] = useState(calm ? 0 : 1)
  const [seed, setSeed] = useState(1)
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
  // read by what plays the forest each frame, so a change of camera needs no new player
  const cameraNow = useRef(camera)
  cameraNow.current = camera
  const [playing, setPlaying] = useState(!offscreen)
  const [ready, setReady] = useState<{ scene: PixelScene; forest: Forest } | undefined>()
  const [cutting, setCutting] = useState(true)
  const [seconds, setSeconds] = useState(0)
  const [failed, setFailed] = useState<string>()
  const [note, setNote] = useState('')

  const canvas = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<PixelStage | undefined>(undefined)
  const forest = useRef<Forest | undefined>(undefined)
  // what the keys and the stick push, in the picture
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
    put('season', season === 'summer' ? undefined : season); put('look', look === 'forest' ? undefined : look)
    put('style', styleId === PIXEL_STYLES[0].id ? undefined : styleId); put('palette', theme === 'none' ? undefined : theme)
    put('camera', camera === 'flat' ? undefined : camera)
    for (const k of [...url.searchParams.keys()]) if (k.startsWith('look.') || k.startsWith('light.')) url.searchParams.delete(k)
    const mine = styleValues[styleId] ?? {}
    for (const s of pixelStyleSettings(startingStyle(styleId))) if (mine[s.at] !== undefined) url.searchParams.set(s.at, settingText(s, mine[s.at]))
    history.replaceState(null, '', url)
  }, [season, look, styleId, theme, styleValues, camera])

  // the stage
  useEffect(() => {
    let st: PixelStage
    try { st = stage.current = new PixelStage(canvas.current!) } catch (e) { setFailed((e as Error).message); return }
    st.onFrame = (info) => {
      const f = forest.current
      setNote(`${info.surfels.toLocaleString('en-US')} surfels${f ? `, ${f.growing} plants up, ${Math.round(f.walked)} m walked` : ''}${info.fps ? `, ${info.fps.toFixed(0)} frames a second` : ''}`)
    }
    st.onError = (message) => setFailed(message)
    const seen = new ResizeObserver(() => st.invalidate())
    seen.observe(box.current!)
    return () => { seen.disconnect(); st.dispose(); stage.current = undefined; delete window.__forestNext }
  }, [])

  // A cut takes a second or two: it is made in a worker (forest/pixelForest.worker.ts) while the page grows the same
  // forest's rigs for itself, which the walk poses. A new season, look or detail keeps the elf and the fox where they stood.
  useEffect(() => {
    setCutting(true)
    setSeconds(0)
    const began = performance.now()
    const clock = setInterval(() => setSeconds(Math.round((performance.now() - began) / 1000)), 1000)
    const worker = new Worker(new URL('./forest/pixelForest.worker.ts', import.meta.url), { type: 'module' })
    let gone = false
    const cut = new Promise<PixelScene>((resolve, reject) => {
      worker.onerror = (e) => reject(new Error(`the cut stopped (${e.message || 'no reason given'}). This device may not have the memory for this detail: try a lower one`))
      worker.onmessage = (ev: MessageEvent<{ id: number; scene: PixelScene } | { id: number; error: string }>) => ('error' in ev.data ? reject(new Error(ev.data.error)) : resolve(ev.data.scene))
    })
    const job: ForestCutJob = { id: 0, detail, season, look }
    worker.postMessage(job)
    // the page's own forest, after a moment so the waiting mark is up first
    const grown = new Promise<Forest>((resolve) => setTimeout(() => {
      const was = forest.current
      const f = new Forest({ detail, season, look, seed: was?.seed ?? seed })
      if (was) { f.standAt(was.walker, was.foxWalker); f.sprout = was.sprout; f.wind = was.wind; f.walked = was.walked; f.update(0, { forward: 0, turn: 0 }) }
      resolve(f)
    }, 30))
    Promise.all([cut, grown]).then(([scene, f]) => {
      if (gone) return
      // more discs than a phone is handed (diorama/phoneBudget.ts): never sent to the card, the next detail down is cut
      const at = DETAIL.findIndex((d) => d.id === detail)
      if (coarse && overPhone(scene.count) && at > 0) { clearInterval(clock); setStepped(true); setDetail(DETAIL[at - 1].id); return }
      clearInterval(clock)
      forest.current = f
      setReady({ scene, forest: f })
      setCutting(false)
      setFailed(undefined)
    }, (e: Error) => { if (!gone) { clearInterval(clock); setCutting(false); setFailed(e.message) } })
    return () => { gone = true; clearInterval(clock); worker.terminate() }
  }, [detail, season, look]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (forest.current) forest.current.sprout = sprout }, [sprout, ready])
  useEffect(() => { if (forest.current) forest.current.wind = wind }, [wind, ready])
  useEffect(() => { if (forest.current && forest.current.seed !== seed) forest.current.reseed(seed) }, [seed, ready])

  // what plays the forest: the walk stepped by the stage's own clock, its pose copied onto the cut's bones, and the
  // view following the elf. Off screen (the checks), the walk is stepped by `frame` alone.
  useEffect(() => {
    const st = stage.current
    if (!st || !ready) return
    const f = ready.forest, first = firstBones(f)
    let last = NaN, cam = lookAt(f.walker), chase: Chase = chased(undefined, f.walker, 0)
    const advance = (dt: number, input: Input) => { f.update(dt, input); cam = followed(cam, lookAt(f.walker), dt); chase = chased(chase, f.walker, dt) }
    // a push in the flat view walks the elf that way across the picture; in the chase view it is the walk's own: up walks on, right turns right
    const steered = (p: Push) => (cameraNow.current === 'chase' ? steerChase(p) : steerForest(f.walker, p, st.view.azimuth))
    // a narrow (phone) view sees more by widening the lens a little, as on the blob engine's page
    const fov = () => { const b = box.current; return b && b.clientWidth < b.clientHeight ? CHASE_FOV_NARROW : CHASE_FOV }
    const mist = srgb(AIR[season].mist)
    const player: PixelPlayer = {
      // the walk never loops: its clock just runs on
      loop: 1e6,
      sky: [mist, mist],
      view: { target: cam, azimuth: BEHIND, elevation: height, distance: 40, height: VIEW_HEIGHT },
      pose: (sk, t) => {
        if (!offscreen) {
          const dt = Number.isFinite(last) ? Math.max(0, Math.min(0.1, t - last)) : 0
          advance(dt, steered(push()))
        }
        last = t
        copyPose(f, sk, first)
      },
      target: () => cam,
      // the chase view: the stage's view with perspective, behind the elf and swinging round after it
      camera: () => (cameraNow.current === 'chase' ? { ...chaseView(chase), fov: fov() } : undefined),
    }
    const kept = !!window.__forestNext
    try { st.setScene(ready.scene, player, kept) } catch (e) { setFailed((e as Error).message); return }
    // the far forest fades into the season's mist, as on the blob engine's page (set again with the camera, below)
    st.setHaze(hazeFor(mist, cameraNow.current))
    let at = 0
    const step = (seconds: number, input: Input | Push = { forward: 0, turn: 0 }) => {
      const steps = Math.ceil(seconds * 30)
      for (let k = 0; k < steps; k++) advance(seconds / steps, 'x' in input ? steered(input) : input)
      at += seconds
    }
    const frame = (seconds = 0, input: Input | Push = { forward: 0, turn: 0 }) => { step(seconds, input); st.frame(at) }
    if (offscreen) frame(0)
    const esk = f.elf.skeleton, ankles = ['lFoot', 'rFoot'].map((n) => esk.index(n))
    window.__forestNext = {
      ready: true, stage: st, surfels: ready.scene.count, bones: ready.scene.bones.length, frame, step, read: () => st.read(), forest: f,
      elfOnScreen: () => {
        const p = st.screenAt([f.walker.x, 0.8, f.walker.z]), r = box.current?.getBoundingClientRect()
        return p && r ? [(p.x - r.left) / r.width, (p.y - r.top) / r.height] : undefined
      },
      feet: () => ankles.map((b, i) => ({ at: [esk.posedHead[b * 3], esk.posedHead[b * 3 + 1], esk.posedHead[b * 3 + 2]] as Vec3, down: f.elfSteps.feet[i].t < 0 })),
    }
  }, [ready, offscreen]) // eslint-disable-line react-hooks/exhaustive-deps

  // the season's mist, the camera, the view's height and zoom. Back from the chase, the flat view looks the way the chase
  // did, turned to the nearest whole step
  useEffect(() => {
    const st = stage.current
    if (!st || !ready) return
    st.setHaze(hazeFor(srgb(AIR[season].mist), camera))
    if (camera === 'flat') st.setView({ fov: 0, distance: undefined, azimuth: st.view.fov ? (Math.round(st.view.azimuth / 45) * 45) % 360 : st.view.azimuth, elevation: height, zoom })
    else st.setView({ zoom })
    if (offscreen) st.frame(st.time)
  }, [height, zoom, ready, camera]) // eslint-disable-line react-hooks/exhaustive-deps

  // the style and the finish: settings on the stage
  const plain = startingStyle(styleId), mine = styleValues[styleId]
  const style = useMemo(() => styleWith(plain, mine), [plain, mine])
  useEffect(() => {
    const st = stage.current
    if (!st) return
    st.setStyle(style)
    st.setLook(motion ? { size, hold: motion } : { size })
    if (calm) st.setLook({ hold: 0, screen: calmScreen(style) })
    if (offscreen && ready) st.frame(st.time)
  }, [style, size, motion, ready]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { stage.current?.setPalette(paletteColors(theme), themeBy) }, [theme, themeBy])
  useEffect(() => { if (!offscreen) { if (playing) stage.current?.play(); else stage.current?.pause() } }, [playing, ready, offscreen])

  // the keys walk the elf from anywhere on the page, except where they already mean something (typing, a slider, tabs)
  useEffect(() => {
    const mine = (e: KeyboardEvent) => { const t = e.target; return !(t instanceof HTMLElement && (t.isContentEditable || t.closest('input, textarea, select, [role=tab], [role=slider]'))) }
    const down = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || !mine(e)) return
      if (e.code === 'KeyE') { forest.current?.wave(); return }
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

  const zoomBy = (way: 1 | -1) => setZoom((z) => ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.indexOf(z) + way))])
  const waiting = cutting || !ready
  return (
    <div className="pb-4">
      <Crumbs here="Forest Walk" parent={{ label: 'Experiments', href: href({ page: 'experiments' }) }} />
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2 pt-4 pb-6">
        <h1 ref={h1} tabIndex={-1} className="font-display text-4xl outline-none sm:text-5xl">Forest Walk</h1>
        <p className="max-w-xl text-lg text-ink-muted">
          Walk the elf down a forest path that never ends, with a fox at its side, drawn as sharp pixel art: every blob of the
          elf, the fox and the forest is a hard disc that bends with its bones. This is the new renderer, still being built;
          the page you know is <a href="/experiments/forest-walk/" className="underline decoration-rule underline-offset-2 hover:text-accent">here</a>.
        </p>
      </header>
      <Workbench
        viewLabel="Forest"
        fullScreenAt="top-3 left-3 max-sm:top-2 max-sm:left-2"
        view={
          <div ref={box} data-testid="forest-next-view" className="absolute inset-0 touch-none overflow-hidden bg-black">
            <canvas ref={canvas} className="absolute block max-w-none" style={{ imageRendering: 'pixelated' }} role="img"
              aria-label={camera === 'chase' ? 'An elf and a fox on a forest path, seen from just behind the elf. Up and down walk on and back, left and right turn; E waves.' : 'An elf and a fox on a forest path, seen from above and behind. Arrow keys or W, A, S and D walk the elf that way across the picture; E waves.'} />
            {failed && <p role="alert" className="absolute inset-x-3 top-3 rounded-lg bg-paper/90 px-3 py-2 text-sm text-ink" data-testid="forest-next-failed">Could not draw the forest: {failed}. <button type="button" className="underline" onClick={() => location.reload()}>Load the page again</button></p>}
            {waiting && !failed && <LoadingMark testid="forest-next-loading" />}
            <Stick testid="forest-next-stick" onChange={(v) => { stick.current = { x: v.turn, y: v.forward } }} />
            <div className="absolute right-3 bottom-3">
              <Button onClick={() => forest.current?.wave()} className="rounded-full bg-paper/85 font-medium text-ink shadow-sm backdrop-blur-sm hover:bg-paper">Wave</Button>
            </div>
            <p aria-hidden className="pointer-events-none absolute top-2 right-2 rounded-full bg-paper/80 px-2.5 py-0.5 text-xs text-ink backdrop-blur-sm">
              {camera === 'chase' ? (coarse ? 'up walks on, sideways turns' : 'up and down walk, left and right turn · E to wave') : coarse ? 'push the stick the way to walk' : 'arrow keys or WASD walk that way · E to wave'}
            </p>
          </div>
        }
        status={<span role="status" data-testid="forest-next-status">{failed ? `Could not draw: ${failed}` : waiting ? `Planting the forest…${seconds ? ` ${seconds} s` : ''}` : note || (ready ? `${ready.scene.count.toLocaleString('en-US')} surfels` : '')}</span>}
        tabsLabel="Options"
        tabs={[
          {
            id: 'forest', label: 'Forest', content: (
              <div className={TAB_SECTIONS}>
                <div className="grid gap-3">
                  <Field label="Season">
                    <Select testId="forest-next-season" value={season} onChange={(v) => setSeason(v as Season)} options={SEASONS.map((s) => ({ id: s.id, label: s.label }))} />
                  </Field>
                  <Field label="Elf">
                    <Select testId="forest-next-look" value={look} onChange={setLook} options={LOOKS} />
                  </Field>
                  <Field label="Plants">
                    <Select testId="forest-next-sprout" value={sprout ? 'grow' : 'grown'} onChange={(v) => setSprout(v === 'grow')} options={[{ id: 'grow', label: 'Grow as I come' }, { id: 'grown', label: 'Grown already' }]} />
                  </Field>
                </div>
                <Slider label="Wind" value={wind} min={0} max={3} step={0.1} onChange={setWind} format={(v) => (v === 0 ? 'still' : `×${v.toFixed(1)}`)} />
                <div><Button small onClick={() => setSeed((s) => s + 1)} data-testid="forest-next-reseed">Plant a new forest</Button></div>
              </div>
            ),
          },
          {
            id: 'style', label: 'Style', content: (
              <div className={TAB_SECTIONS}>
                <PixelStyleControls prefix="forest-next" styleId={styleId} onStyle={setStyleId} values={styleValues} onValues={setStyleValues} size={size} onSize={setSize}
                  palette={theme} onPalette={setTheme} strength={themeBy} onStrength={setThemeBy} motion={motion} onMotion={setMotion} calm={calm} without={['blocks']} />
              </div>
            ),
          },
          {
            id: 'view', label: 'View', content: (
              <div className={TAB_SECTIONS}>
                <div className="grid gap-3">
                  <Field label="Camera">
                    <Select testId="forest-next-camera" value={camera} onChange={(v) => setCamera(v as CameraId)} options={CAMERAS.map((c) => ({ id: c.id, label: c.label }))} />
                  </Field>
                  <Field label="Look down from">
                    <Select testId="forest-next-height" disabled={camera === 'chase'} value={String(height)} onChange={(v) => setHeight(Number(v))} options={HEIGHTS.map((h) => ({ id: String(h.id), label: h.label }))} />
                  </Field>
                  <div className="flex flex-wrap gap-1.5">
                    <Button small disabled={camera === 'chase'} onClick={() => { stage.current?.turn(-1); if (offscreen) stage.current?.frame(stage.current.time) }}>Turn left</Button>
                    <Button small disabled={camera === 'chase'} onClick={() => { stage.current?.turn(1); if (offscreen) stage.current?.frame(stage.current.time) }}>Turn right</Button>
                    <Button small onClick={() => zoomBy(-1)}>Zoom out</Button>
                    <Button small onClick={() => zoomBy(1)}>Zoom in</Button>
                  </div>
                  <p className="text-xs text-ink-faint">
                    {camera === 'chase'
                      ? 'The camera rides behind the elf with perspective and swings round after it: up walks on, down backs up, left and right turn. Fine detail shimmers as it moves, since a view with perspective cannot hold still on the art\'s pixels.'
                      : 'The view follows the elf and turns only when you turn it, so a push on the keys or the stick walks the elf that way across the picture.'}
                  </p>
                </div>
                <Field label="Detail">
                  <Select testId="forest-next-detail" value={String(detail)} onChange={(v) => { const d = DETAIL.find((x) => String(x.id) === v)!; setStepped(false); setDetail(d.id); writeDetail(d.label.toLowerCase()) }} options={DETAIL.map((d) => ({ id: String(d.id), label: d.label }))} />
                  {stepped && <p className="mt-1.5 text-xs text-ink-faint" data-testid="forest-next-detail-held">{PHONE_STEPPED}</p>}
                </Field>
                <Toggle label="Play" checked={playing} onChange={setPlaying} />
                <p className="text-xs leading-relaxed text-ink-faint">
                  Not here yet, still on the page you know: lighting the grass.
                </p>
              </div>
            ),
          },
        ]}
      />
    </div>
  )
}
