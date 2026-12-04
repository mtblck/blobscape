import { byStrength, deviceStarts, deviceSummary } from '../shared/device.ts'
import type React from 'react'
import { densityOf, heldSpacing, overPhone } from './diorama/phoneBudget.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { LoadingMark } from '../shared/BlobLoader.tsx'
import { Button, Field, Select, Slider } from '../shared/ui.tsx'
import { ResetViewButton, useViewGestures, ViewButtons, type DragKind } from './diorama/viewGestures.tsx'
import { ScenePicker } from './diorama/ScenePicker.tsx'
import { stepped } from './diorama/pick.ts'
import { TAB_SECTIONS } from '../shared/Workbench.tsx'
import { ModeBar, panelId, tabId, useWorkspaceScreen, type Mode } from './sandbox/modes.tsx'
import { useFocusHeading } from './Shell.tsx'
import { href } from './routes.ts'
import { SCENE_DETAIL } from '../splat-engine/styles/detail.ts'
import { placer, type Placement } from '../splat-engine/place.ts'
import { Skeleton, axisAngle, mulQ, rotate } from '../splat-engine/rig.ts'
import { compileScene, litFor } from '../splat-engine/sceneDoc.ts'
import { composeScene } from '../splat-engine/compose.ts'
import { daylight } from '../splat-engine/daylight.ts'
import { ScenePlayer } from '../splat-engine/scenePlayer.ts'
import { underSky } from '../splat-engine/playedScene.ts'
import { OPEN } from '../splat-engine/setting.ts'
import { SKY_EFFECTS, type SkyEffectId } from '../splat-engine/skyEffects.ts'
import { SkyEase, isClear, skyState, type CloudId, type WeatherId, type WindId } from '../splat-engine/skyRecipes.ts'
import { WeatherControls } from './styles/SceneControls.tsx'
import { described, type Diorama } from './diorama/scenes.ts'
import { download, flightOf, frameOf, loopOf, pictureOf, type NextExportChoice } from './diorama/exportNext.ts'
import { EXPORT_RATES, exportName } from './diorama/exportLoop.ts'
import { AUTOSAVE_MS, KEPT_LOOK, keptLook, type KeptLook, type ModelFile, cleanName, copyName, fileName, fileText, newId, newestFirst, openShelf, readFile, renamed, type SavedScene, type Shelf } from './creator/store.ts'
import { isLink, linkFor, readLink } from './creator/link.ts'
import { PACKS, packAdded } from './creator/packs.ts'
import { clock, lampAdded, lampChanged, lampLights, lampRemoved, lit, liveSkyColors, overheadPicked, rgbOf, sunNow, weatherPicked, windPicked } from './creator/lighting.ts'
import { MAX_PROJECT_LAMPS, PlacedPoser, SIZE_RANGE, compileProject, projectDark, type ProjectLight, type SceneProject } from '../splat-engine/project.ts'
import { PixelStage, eyeOf, joinPixelScenes, placePixelScene, styleWith, type JoinedScene, type PixelPlayer, type PixelStyleValues, type Vec3 } from '../splat-engine/pixel/index.ts'
import { MOTIONS, PIXEL_SIZES, PixelStyleControls, calmScreen, paletteAsked, paletteColors, startingStyle } from './styles/PixelStyleControls.tsx'
import { PALETTES } from './diorama/scene.ts'
import { CARDS, added, cardsFound, groundOf, heightAt, joinedRoom, landSwapped, liftOn, spanOf, whyNot } from './creator/adding.ts'
import { arrowWay, begin, copied, did, moved, onGround, redo, removed, sized, stepFor, turned, undo, wrapTurn, type History } from './creator/arrange.ts'
import { creatureMove, creatureSize, isCreature, libraryProp } from './creator/library.ts'
import { forgetKept, isModel, keepModel, keptModels, modelClip, modelId, modelJob, modelOf, modelSize, poseModel, type ModelProp } from './creator/models.ts'
import { readModel, scanModel } from './creator/openModel.ts'
import { SCAN_CELL, scanGround, scanProject, scanTall } from './creator/scanLand.ts'
import { takeScan } from './handoff.ts'
import { isDescription, readDescribed } from './creator/described.ts'
import { ImportError } from '../splat-core/importer.ts'
import { MeshFileError } from '../splat-engine/meshFile.ts'
import { track } from '../shared/count.ts'
import { sceneRig } from './creator/engineFile.ts'
import type { CutJob } from './creator/cut.ts'
import { unpack, type PackedCut } from './creator/pack.ts'
import { writeRiggedGlb } from '../splat-engine/glb.ts'
import type { Built } from '../splat-engine/body.ts'
import { PathControls } from './diorama/PathControls.tsx'
import type { PixelPiece, PixelPieceAsk, PixelPieceDone, PixelPieceJob } from './creator/pixelCut.ts'
import { FRAMES_TO_FORGET, crashRemembered, forgetCrash, graphicsOff, rememberCrash, sessionStore } from '../shared/crashMemory.ts'
import { START_LANDS, START_SCENES, nameFor, slug, openingAsked, openingLand, openingScene, queryFor, shownOf, type Opened } from './creator/shown.ts'

declare global {
  interface Window { __creatorNext?: { ready: boolean; stage: PixelStage; pieces: number; draw(t?: number): void; project(): SceneProject | undefined; pick(i: number | undefined): void } }
}

const FINEST = SCENE_DETAIL[SCENE_DETAIL.length - 1].spacing
const DETAILS = [{ id: 'standard', label: 'Standard', by: 1 }, { id: 'fine', label: 'Fine', by: 2 }] as const
/** Library cards drawn at first in Props, and added as the end of the list nears the screen. */
const CARD_BATCH = 24
/** How long after the cards stop scrolling the scene plays on. */
const SCROLL_REST = 300
/** What the Style panel offers, for reading a kept look back. */
const OFFERED = { sizes: PIXEL_SIZES, motions: MOTIONS, palettes: PALETTES.map((p) => p.id) }
const HALF_FOV = (20 * Math.PI) / 180
/** How far a press may move and still be a tap, in CSS pixels. */
const TAP = 6
/** The scenes Scene mode's picker offers (every scene Scene Creator can open), with their stills. */
const PICK_SCENES = START_SCENES.map((d) => ({ id: d.id, label: d.label, about: d.about, loop: true }))
/** The empty lands it offers, with their cards' pictures; search finds them by their tags too. */
const PICK_LANDS = START_LANDS.map((l) => ({ id: l.id, label: l.name, about: `${l.about} ${l.tags.join(' ')}`, picture: l.picture }))
const SCENE_WORDS = { title: 'Select a scene', one: 'scene', many: 'scenes', current: 'Open now' }
const LAND_WORDS = { title: 'Select a land', one: 'land', many: 'lands', current: 'Open now' }
type CreatorMode = 'scene' | 'props' | 'arrange' | 'light' | 'style' | 'export'
const MODES: Mode<CreatorMode>[] = [
  { id: 'scene', name: 'Scene', note: '', icon: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6' },
  { id: 'props', name: 'Props', note: '', icon: 'M4 7l8-4 8 4-8 4zM4 7v10l8 4 8-4V7M12 11v10' },
  { id: 'arrange', name: 'Arrange', note: '', icon: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3' },
  { id: 'light', name: 'Light', note: '', icon: 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 7a5 5 0 1 0 0 10 5 5 0 1 0 0-10z' },
  { id: 'style', name: 'Style', note: '', icon: 'M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.6 0-1.4-1-1.6-1-2.6 0-.8.6-1.3 1.5-1.3H16a5 5 0 0 0 5-5c0-4-4-7.5-9-7.5zM7.5 11h.01M10 7h.01M15 7h.01' },
  { id: 'export', name: 'Export', note: '', icon: 'M12 3v12M7 10l5 5 5-5M4 19h16' },
]
/** The hours the Light tab offers. */
const HOURS = [{ hour: 6.5, label: 'Dawn' }, { hour: 9, label: 'Morning' }, { hour: 12, label: 'Noon' }, { hour: 15, label: 'Afternoon' }, { hour: 18.5, label: 'Dusk' }, { hour: 22, label: 'Night' }]
const DEG = Math.PI / 180
const CARD_BY_ID = new Map(CARDS.map((e) => [e.id, e]))
/** What a library card carries when it is dragged onto the view (as on today's page). */
const DRAG_TYPE = 'application/x-blobscape-prop'
/** How far the turn handle stands out from the picked prop's foot on the picture, in CSS pixels. */
const HANDLE_OUT = 34
/** The splat files a scan for a land comes in (#381). */
const SCAN_FILE = /\.(ply|spz|splat|ksplat)$/i
const srgb = (c: readonly number[]): Vec3 => (Math.max(c[0], c[1], c[2]) > 1 ? [c[0] / 255, c[1] / 255, c[2] / 255] : [c[0], c[1], c[2]])

/** Whether a prop is written as a description: cut once where it was written and set down by the page. */
const describedRef = (ref: unknown) => !(typeof ref === 'string' && (isCreature(ref) || isModel(ref)))

/** What a piece's cut is kept under: what it is and what changes its cut, never where a described prop stands. */
function keyOf(project: SceneProject, i: number, spacing: number): string {
  // the stage lights everything itself, so of the project's light only what puts lamps out or on changes a cut
  const light = JSON.stringify([projectDark(project.light) ?? null, project.light?.lit ?? null])
  // a land that is a model of the visitor's own (a scan, #381) is cut again once the page has it
  if (i < 0) return `L|${JSON.stringify(project.land)}|${isModel(project.land) && !!modelOf(project.land)}|${light}|${spacing}`
  const p = project.props[i]
  return describedRef(p.prop)
    ? `P|${JSON.stringify([p.prop, p.size, p.lit ?? null])}|${light}|${spacing}`
    : `C|${JSON.stringify([p.prop, p.at, p.turn, p.size])}|${isModel(p.prop) && !!modelOf(p.prop)}|${light}|${spacing}`
}

/**
 * A piece of the joined scene drawn where `to` puts it though it was set down at `from`: its root bones turned, sized
 * and moved about its foot (`redrawn` in arrange.ts, for the bones `first` to `first + count` of a joined skeleton).
 */
function redrawnIn(sk: Skeleton, first: number, count: number, from: Placement, to: Placement) {
  const dt = to.turn - from.turn, k = to.size / from.size
  if (dt === 0 && k === 1 && to.at[0] === from.at[0] && to.at[1] === from.at[1] && to.at[2] === from.at[2]) return
  const q = axisAngle([0, 1, 0], dt * DEG)
  for (let i = first; i < first + count; i++) {
    const b = sk.bones[i]
    if (b.parent >= 0) continue
    const o = sk.offset.subarray(i * 3, i * 3 + 3)
    const r = rotate(q, [b.head[0] + o[0] - from.at[0], b.head[1] + o[1] - from.at[1], b.head[2] + o[2] - from.at[2]])
    o.set([to.at[0] + k * r[0] - b.head[0], to.at[1] + k * r[1] - b.head[1], to.at[2] + k * r[2] - b.head[2]])
    sk.setRotation(i, mulQ(q, sk.rotation.subarray(i * 4, i * 4 + 4)))
    sk.size[i] *= k
  }
}

/**
 * Scene Creator on the pixel renderer (`/scene-creator/`, the old page at `?engine=old`): a land and the props set
 * down on it, each cut apart in a worker (`creator/pixelCut.ts`), set down and joined into one scene for a
 * `PixelStage`, so a prop is moved, turned and sized without cutting anything again.
 */
export function SceneCreatorNext() {
  const heading = useFocusHeading()
  const params = useMemo(() => new URLSearchParams(typeof location === 'undefined' ? '' : location.search), [])
  const offscreen = params.has('offscreen')
  const coarse = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, [])
  const [opened, setOpened] = useState<Opened>(() => openingAsked(typeof location === 'undefined' ? '' : location.search))
  const [hist, setHist] = useState<History<SceneProject> | undefined>(() => (opened.kind === 'project' ? begin(opened.project) : undefined))
  const project = hist?.now
  const shown = useMemo(() => shownOf(opened.kind === 'project' && project ? { ...opened, project } : opened), [opened, project])
  const cp = shown.cp
  // where this device opens: its detail, pixel size and block size (shared/device.ts)
  const starts = useMemo(deviceStarts, [])
  const deviceLine = useMemo(deviceSummary, [])
  const [detail, setDetail] = useState<string>(() => byStrength(starts.detail, { high: 'fine', mid: 'fine', low: 'standard' }))
  // on a touchscreen a heavy scene is cut only as fine as the phone holds (diorama/phoneBudget.ts): once every piece's
  // cut is counted and they pass the budget together, all are cut again at a spacing that fits
  const [held, setHeld] = useState(0)
  // a phone: the sun's map a quarter the texels and drawn every other frame, as on the pond and Diorama
  const phoneSun = coarse ? { shadowSize: 1024, ...(offscreen ? {} : { shadowEvery: 2 }) } : {}
  const spacing = Math.max(FINEST / DETAILS.find((d) => d.id === detail)!.by, held)
  // another land is another scene: it is counted afresh
  const landKey = JSON.stringify(project?.land ?? null)
  useEffect(() => { setHeld(0) }, [landKey])
  // how it is drawn (the shared Style panel's values), kept with the scene on the shelf
  const [look, setLook] = useState<KeptLook>(() => ({ ...KEPT_LOOK, size: starts.px, style: startingStyle(params.get('style')).id, palette: paletteAsked(params.get('palette')) }))
  const style = look.style, size = look.size
  const lookWith = <K extends keyof KeptLook>(k: K) => (v: KeptLook[K]) => setLook((l) => ({ ...l, [k]: v }))
  const [zoom, setZoom] = useState(1)
  const [drag, setDrag] = useState<DragKind>('turn')
  const [picking, setPicking] = useState<'scene' | 'land'>()
  const [picked, setPicked] = useState<number>()
  const [waiting, setWaiting] = useState(0)
  const [failed, setFailed] = useState('')
  // After the graphics were lost in this tab the page opens lighter (shared/crashMemory.ts): Standard detail, and the
  // project's weather left off (not taken out of it) until a weather is picked again. Nothing is cut until it is read.
  const [checked, setChecked] = useState(false)
  const [lighter, setLighter] = useState(false)
  const [weatherOff, setWeatherOff] = useState(false)
  const [noGraphics, setNoGraphics] = useState(false)
  // the Props cards are being scrolled: the scene holds still meanwhile
  const [scrolling, setScrolling] = useState(false)
  const [note, setNote] = useState('')
  const [query, setQuery] = useState('')
  // the visitor's own models: a number that changes when one is opened or forgotten, and each one's own file
  const [modelsVersion, setModelsVersion] = useState(0)
  const [modelNote, setModelNote] = useState('')
  const modelFiles = useRef(new Map<string, ModelFile>())
  const modelInput = useRef<HTMLInputElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const work = useRef<HTMLDivElement>(null)
  useWorkspaceScreen(work)
  const [mode, setModeState] = useState<CreatorMode>(() => MODES.find((m) => m.id === params.get('mode'))?.id ?? 'scene')
  const setMode = (m: CreatorMode) => {
    setModeState(m)
    const url = new URL(location.href)
    if (m === 'scene') url.searchParams.delete('mode'); else url.searchParams.set('mode', m)
    history.replaceState(history.state, '', url.pathname + url.search + url.hash)
  }
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<PixelStage | undefined>(undefined)
  const worker = useRef<Worker | undefined>(undefined)
  const cuts = useRef(new Map<string, PixelPiece>())
  const asked = useRef(new Map<number, string>())
  const nextId = useRef(1)
  // what is on the stage: the joined scene's pieces and the project they were set down for
  const on = useRef<{ joined: JoinedScene; project: SceneProject; opened: Opened } | undefined>(undefined)
  // a prop drawn somewhere else than it was set down, while a drag or a slider is going
  const preview = useRef<{ i: number; at: Placement } | undefined>(undefined)
  const live = useRef({ project, shown, spacing, picked })
  live.current = { project, shown, spacing, picked }
  // a lamp being dragged, and the sun while its sliders are held
  const lampDraft = useRef<{ i: number; at: Vec3 } | undefined>(undefined)
  const [lampPicked, setLampPicked] = useState<number>()
  const [sunDraft, setSunDraft] = useState<{ turn: number; height: number }>()
  const lightNow = (): ProjectLight | undefined => {
    const l = live.current.project?.light, d = lampDraft.current
    return l && d && l.lamps ? { ...l, lamps: l.lamps.map((x, k) => (k === d.i ? { ...x, at: d.at } : x)) } : l
  }
  // the land's still shapes, for standing a prop on it; a scan for a land (#381) has none, so its ground is read from its blobs
  const landModel = project && isModel(project.land) ? modelOf(project.land as string) : undefined
  const ground = useMemo(() => {
    if (landModel?.kind === 'splats') return [scanGround(unpack(landModel.rest).blobs)]
    return cp ? groundOf(cp, spacing) : []
  }, [cp, spacing, landModel])
  // the weather over the scene: the shared recipes, eased from one to the next
  const calm = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  // kept in the project (`ProjectLight.recipe`), so it is undone and saved with it
  const recipe = project?.light?.recipe
  const weather = recipe?.weather, clouds = recipe?.clouds, wind = recipe?.wind, overhead = recipe?.overhead !== false
  const hour = project?.light?.live?.hour
  const skyEffect = project?.light?.skyEffect
  const reach = shown.exposure ?? OPEN
  const sky = useMemo(() => (!reach.weather || weatherOff ? skyState() : skyState(weather, clouds, reach.windPicked ? wind : undefined)), [reach, weather, clouds, wind, weatherOff])
  const weathered = !isClear(sky)
  const ease = useRef(new SkyEase())
  const begun = useRef(false)
  useEffect(() => {
    ease.current.set(sky, begun.current && !offscreen && !calm ? performance.now() / 1000 : Infinity)
    begun.current = true
    stage.current?.invalidate()
  }, [sky, offscreen, calm])
  const air = useRef({ weathered, overhead, hour, skyEffect })
  air.current = { weathered, overhead, hour, skyEffect }

  const edit = (next: SceneProject) => setHist((h) => (h ? did(h, next) : h))

  useEffect(() => {
    if (crashRemembered(sessionStore(), 'creator')) { setDetail('standard'); setWeatherOff(true); setLighter(true) }
    setChecked(true)
  }, [])
  // what is on show, kept for the failure to be remembered with
  const onShow = useRef({ detail, weather: weather ?? clouds })
  onShow.current = { detail, weather: weatherOff ? undefined : weather ?? clouds }
  const fail = (message: string) => {
    setFailed(message)
    rememberCrash(sessionStore(), { page: 'creator', ...onShow.current, message })
  }
  // frames drawn by themselves since the stage started: once a few have, the failure remembered is forgotten
  const drawn = useRef(0)

  // the stage
  useEffect(() => {
    let st: PixelStage
    try { st = new PixelStage(canvas.current!) } catch (e) { if (graphicsOff()) setNoGraphics(true); else setFailed((e as Error).message); return }
    st.onError = (m) => fail(m)
    st.onFrame = (info) => { if (info.surfels && ++drawn.current === FRAMES_TO_FORGET) forgetCrash(sessionStore()) }
    stage.current = st
    window.__creatorNext = { ready: false, stage: st, pieces: 0, draw: (t) => st.frame(t ?? 0), project: () => live.current.project, pick: (i) => setPicked(i) }
    if (!offscreen) st.play()
    return () => { st.dispose(); stage.current = undefined; delete window.__creatorNext }
  }, [offscreen])

  // sets the pieces down and joins them, once every one the project on show wants has been cut
  const assemble = () => {
    const st = stage.current, { project, shown, spacing } = live.current
    if (!st || !project || !shown.cp) return
    const cp = shown.cp
    const keys = [keyOf(project, -1, spacing), ...project.props.map((_, i) => keyOf(project, i, spacing))]
    const have = keys.map((k) => cuts.current.get(k))
    setWaiting(have.filter((h) => !h).length)
    if (have.some((h) => !h)) return
    const discs = have.reduce((n, h) => n + h!.scene.count, 0)
    if (coarse && overPhone(discs)) { setHeld(heldSpacing(spacing, densityOf(discs, spacing))); return }
    let joined: JoinedScene
    try {
      joined = joinPixelScenes(have.map((h, k) => (h!.placed || k === 0 ? h!.scene : placePixelScene(h!.scene, placer(cp.props[k - 1].prop.foot, cp.props[k - 1].placed)))))
    } catch (e) { setNote((e as Error).message); return }
    // a creature's own move, played on its cut's bones taken back to where they stood before it was placed
    const creatures: { poser: PlacedPoser; into: number[] }[] = []
    project.props.forEach((placed, i) => {
      if (typeof placed.prop !== 'string') return
      // a creature's move, or the clip of a rigged model of the visitor's own
      const model = isModel(placed.prop) ? modelOf(placed.prop) : undefined
      const move = isCreature(placed.prop) ? creatureMove(placed.prop, cp.loop) : undefined
      const posed = move ? (sk: Skeleton, time: number) => move.pose(sk, time)
        : model?.kind === 'splats' && modelClip(model) ? (sk: Skeleton, time: number) => poseModel(model, sk, cp.loop, time) : undefined
      if (!posed) return
      const piece = joined.pieces[i + 1], cut = have[i + 1]!.scene
      const t = placer([0, 0, 0], placed)
      const posable = { bones: cut.bones.map((x) => ({ ...x, head: t.back(x.head), tail: x.tail && t.back(x.tail) })), pose: posed, lights: () => [] }
      creatures.push({ poser: new PlacedPoser(posable, [0, 0, 0], placed, placed.still), into: Array.from({ length: piece.bones }, (_, j) => piece.bone + j) })
    })
    const o = shown.orbit
    const view = { target: [...o.target] as Vec3, azimuth: o.azimuth, elevation: o.elevation, distance: o.distance, height: 2 * o.distance * Math.tan(HALF_FOV) }
    // The whole project as one scene (the land and every prop where it stands) is what the engine's scene player plays:
    // its water, fires, weather, moon and stars. It is posed on bones of its own, and each frame its pose is copied
    // onto the joined cut's bones, found by name (a composed scene names a prop's bones `<prop><n>/<bone>`).
    let whole: Diorama | undefined, own: Skeleton | undefined, into: Int32Array | undefined
    try {
      // the project as one description, its lamps and fires lit or out as the hour has them, under that hour's sky
      const doc = composeScene({ ...project, light: undefined }, libraryProp), dark = projectDark(project.light)
      whole = described('creator', dark === undefined ? doc : litFor(doc, dark, project.light?.lit ?? doc.lamps), project.name)
      // a scan for a land (#381) has no shapes for the weather to land on: snow lies on the top of its blobs as they are
      // drawn (a surfel reaches about 2.1 standard deviations), or a table of blobs standing on edge hides it
      const scan = isModel(project.land) ? modelOf(project.land as string) : undefined
      if (scan?.kind === 'splats') {
        const top = scanGround(unpack(scan.rest).blobs, SCAN_CELL, 2.1)
        const under = (x: number, z: number, high: number, low: number) =>
          x < top.min[0] || x > top.max[0] || z < top.min[2] || z > top.max[2] ? low : Math.min(high, Math.max(low, -top.sdf(x, 0, z)))
        whole = { ...whole, ground: under, lying: (x, z, high, low) => ({ y: under(x, z, high, low), bone: 0 }) }
      }
      const h = air.current.hour
      if (h !== undefined) {
        const day = daylight(h), [top, low] = liveSkyColors(day)
        whole = { ...whole, sky: [rgbOf(top), rgbOf(low)] as unknown as Diorama['sky'], skyAt: undefined, ambient: 1 - 0.7 * day.dark, ambientAt: undefined }
      }
      if (whole.doc) {
        own = new Skeleton(compileScene(whole.doc).bones)
        const at = new Map(joined.scene.bones.map((b, i) => [b.name, i]))
        into = Int32Array.from(own.bones, (b) => {
          const m = /^.*?(\d+)\/(.*)$/.exec(b.name)
          return at.get(m ? `${+m[1] + 1}/${m[2]}` : b.name) ?? -1
        })
      }
    } catch (e) { console.warn(e); whole = undefined }
    const { weathered, overhead } = air.current
    const played = whole && own && into ? { whole, own, into } : undefined
    const bare = (d: Diorama): Diorama => ({ ...d, cutAway: undefined })
    const dressed = played && weathered ? underSky(played.whole, () => ease.current.at(offscreen ? Infinity : performance.now() / 1000), calm && !offscreen) : played?.whole
    // the stage draws a pool's surface itself from the cut's water (the land's): a pool a prop brought (a cauldron's
    // potion on a land with none) is not in the joined cut, so its surface stays blobs
    const poolOnStage = !!joined.scene.water
    const player = played && dressed ? new ScenePlayer(bare(played.whole), { skeleton: played.own }, { dressed: bare(dressed), weather: weathered, overhead, effectDrawn: true, cloudsDrawn: true, fallsDrawn: true, skyEffect: (played.whole.exposure ?? OPEN).skyEffects ? air.current.skyEffect : undefined, surface: !poolOnStage, beams: null }) : undefined
    const pixel: PixelPlayer = {
      loop: shown.loop,
      sky: [srgb((whole ?? shown).sky[0]), srgb((whole ?? shown).sky[1])],
      lights: (t) => [...shown.lights(t, false), ...lampLights(lightNow(), t, shown.loop)],
      view,
      // a room's near walls are the land's own bones, which come first in the joined cut as they do in the land's
      cutAway: (sk, eye) => cp.land.c.cutAway(sk, eye, st.view.target),
      pose: (sk, t) => {
        if (player && played && dressed) {
          const wall = performance.now() / 1000, v = st.view
          const eye = eyeOf({ target: v.target, azimuth: v.azimuth, elevation: v.elevation, unit: st.info.unit }, view.distance)
          // the visitor's own lamps shine with the scene's lights
          const host = { reshape: (a?: Parameters<typeof st.reshape>[0]) => st.reshape(a), setLights: (lights: Parameters<typeof st.setLights>[0], ambient?: Parameters<typeof st.setLights>[1]) => st.setLights([...lights, ...lampLights(lightNow(), t, shown.loop)], ambient) }
          player.frame(played.own, t, { sky: ease.current.at(offscreen ? Infinity : wall), target: ease.current.target, eye, wall, glow: played.whole.finish.glow, offscreen }, host)
          const now = dressed.skyAt?.(t) ?? dressed.sky
          pixel.sky = [srgb(now[0]), srgb(now[1])]
          st.setHaze(dressed.hazeAt ? dressed.hazeAt(view.distance) : dressed.haze)
          st.setAurora(player.aurora())
          st.setFalling(player.falling())
          st.setMeteors(player.meteors())
          st.setClouds(player.clouds(calm && !offscreen))
          if (player.water) {
            player.wet(t, eye, st)
            if (poolOnStage) st.setWaterField({ heights: player.water.water.h, foam: player.water.foam, glow: player.water.glowNow ?? undefined, swell: player.water.swell ?? undefined })
          }
          const from = played.own, map = played.into
          sk.reset()
          for (let i = 0; i < map.length; i++) {
            const j = map[i]
            if (j < 0) continue
            sk.setRotation(j, from.rotation.subarray(i * 4, i * 4 + 4))
            sk.offset.set(from.offset.subarray(i * 3, i * 3 + 3), j * 3)
            sk.size[j] = from.size[i]
          }
        } else {
          // no whole scene to play (a creature or a model among the props): the land's pose, then each prop's
          shown.poseLand(sk, t)
          joined.pieces.forEach((piece, k) => {
            if (k > 0 && describedRef(cp.props[k - 1].placed.prop)) cp.props[k - 1].poser.pose(sk, t, Array.from({ length: piece.bones }, (_, j) => piece.bone + j))
          })
        }
        for (const c of creatures) c.poser.pose(sk, t, c.into)
        const pv = preview.current
        if (pv) { const piece = joined.pieces[pv.i + 1]; if (piece) redrawnIn(sk, piece.bone, piece.bones, cp.props[pv.i].placed, pv.at) }
      },
    }
    const keep = !!on.current && !fresh.current
    try { st.setScene(joined.scene, pixel, keep) } catch (e) { fail((e as Error).message); return }
    // a scene set down afresh starts at its own view, zoom and all
    if (!keep) setZoom(1)
    st.setExtras(player ? player.extras : [])
    on.current = { joined, project, opened: openedRef.current }
    fresh.current = false
    preview.current = undefined
    setNote('')
    if (window.__creatorNext) Object.assign(window.__creatorNext, { ready: true, pieces: joined.pieces.length })
    if (offscreen) st.frame(0)
  }
  const fresh = useRef(true)
  const lastSig = useRef('')
  const openedRef = useRef(opened)
  openedRef.current = opened

  // the worker: a piece a job, each answer kept under what it is a cut of
  useEffect(() => {
    const w = new Worker(new URL('./creator/pixelCut.worker.ts', import.meta.url), { type: 'module' })
    worker.current = w
    w.onmessage = (ev: MessageEvent<PixelPieceDone>) => {
      const m = ev.data, key = asked.current.get(m.id)
      asked.current.delete(m.id)
      if ('error' in m) { setNote(`Could not cut a piece: ${m.error}`); return }
      if (key) cuts.current.set(key, m.piece)
      assemble()
    }
    return () => w.terminate()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ask for what the project on show has not been cut for yet
  useEffect(() => {
    const w = worker.current
    if (!w || !project || !checked) return
    const pending = new Set(asked.current.values())
    const want = (i: number, job: PixelPieceJob) => {
      const key = keyOf(project, i, spacing)
      if (cuts.current.has(key) || pending.has(key)) return
      pending.add(key)
      const id = nextId.current++
      asked.current.set(id, key)
      w.postMessage({ id, job } satisfies PixelPieceAsk)
    }
    // a scan for a land (#381) goes to the cutter with its job, as a model of the visitor's own does
    const lm = isModel(project.land) ? modelOf(project.land as string) : undefined
    want(-1, { kind: 'land', project, spacing, model: lm && modelJob(lm) })
    project.props.forEach((x, i) => {
      // a model of the visitor's own goes to the cutter with its job (one the page no longer has is cut as a speck)
      const m = isModel(x.prop) ? modelOf(x.prop) : undefined
      want(i, { kind: 'prop', project, i, spacing, model: m && modelJob(m) })
    })
    // a change to the light alone (a lamp, the sun's place, the weather) sets nothing down again: the stage lights the
    // scene itself, and the weather has its own effect
    const sig = JSON.stringify([{ ...project, light: undefined }, projectDark(project.light) ?? null, project.light?.lit ?? null, project.light?.live?.hour ?? null, spacing, modelsVersion])
    if (on.current && sig === lastSig.current) { stage.current?.invalidate(); return }
    lastSig.current = sig
    assemble()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, spacing, modelsVersion, checked])

  // other weather, played over the cuts on show
  useEffect(() => { if (on.current) assemble() }, [weathered, overhead, hour, skyEffect]) // eslint-disable-line react-hooks/exhaustive-deps

  // the sun: the land's own, the project's, or the sky's at the hour picked (the moon once the sun is down)
  useEffect(() => {
    const st = stage.current
    if (!st || !cp) return
    if (hour === undefined) { const sun = sunDraft ?? sunNow(cp, project?.light); st.setLight({ sunTurn: sun.turn, sunHeight: sun.height, sunPower: 1, ...phoneSun }); return }
    const day = daylight(hour), up = day.sunHeight > 0, way = up ? day.sun : day.moon
    st.setLight({ sunTurn: (Math.atan2(way[0], way[2]) * 180) / Math.PI, sunHeight: Math.max(8, (Math.asin(Math.max(-1, Math.min(1, way[1]))) * 180) / Math.PI), sunPower: up ? Math.max(0.35, Math.min(1, day.sunHeight / 25)) : 0.5, ...phoneSun })
  }, [hour, cp, project?.light, style, sunDraft])

  // the style, its settings, the pixel size and stop motion (held still where the device asks for less motion)
  const styled = useMemo(() => styleWith(startingStyle(look.style), look.values[look.style]), [look.style, look.values])
  useEffect(() => {
    const st = stage.current
    if (!st) return
    st.setStyle(styled)
    st.setLook(look.motion ? { size, hold: look.motion } : { size })
    if (calm) st.setLook({ hold: 0, screen: calmScreen(styled) })
  }, [styled, size, look.motion, calm])
  useEffect(() => { stage.current?.setView({ zoom }) }, [zoom])
  useEffect(() => { stage.current?.setPalette(paletteColors(look.palette), look.strength) }, [look.palette, look.strength])

  const open = (o: Opened, hash = '') => {
    fresh.current = true
    keptId.current = undefined
    setOpened(o)
    setHist(o.kind === 'project' ? begin(o.project) : undefined)
    setPicked(undefined)
    setZoom(1)
    const url = new URL(location.href)
    url.searchParams.delete('scene'); url.searchParams.delete('land'); url.searchParams.delete('project')
    const [k, v] = queryFor(o)
    url.searchParams.set(k, v)
    history.replaceState(history.state, '', url.pathname + url.search + hash)
  }

  // a ring on the picture at the picked prop's foot, where it stands or is being dragged to
  const marker = useRef<HTMLDivElement>(null)
  const handle = useRef<HTMLDivElement>(null)
  const handleLine = useRef<HTMLDivElement>(null)
  const dots = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let raf = 0
    const tick = () => {
      raf = requestAnimationFrame(tick)
      const el = marker.current, st = stage.current, { project, picked } = live.current, r = box.current?.getBoundingClientRect()
      if (!el) return
      const p = project && picked !== undefined ? project.props[picked] : undefined
      const pv = preview.current
      const at = p && (pv && pv.i === picked ? pv.at.at : p.at)
      const s = at && st && r ? st.screenAt(at) : undefined
      el.hidden = !s
      if (s && r) { el.style.left = `${s.x - r.left}px`; el.style.top = `${s.y - r.top}px` }
      // the turn handle stands out from the ring the way the prop faces, as the picture shows that way
      const hd = handle.current, ln = handleLine.current
      const turn = p && (pv && pv.i === picked ? pv.at.turn : p.turn)
      const f = s && at && st && turn !== undefined ? st.screenAt([at[0] + Math.sin(turn * DEG) * 0.1, at[1], at[2] + Math.cos(turn * DEG) * 0.1]) : undefined
      const len = s && f ? Math.hypot(f.x - s.x, f.y - s.y) : 0
      if (hd) hd.hidden = !(s && f && len > 1e-3)
      if (ln) ln.hidden = !!hd?.hidden
      if (s && f && r && len > 1e-3 && hd && ln) {
        const ux = (f.x - s.x) / len, uy = (f.y - s.y) / len
        hd.style.left = `${s.x - r.left + ux * HANDLE_OUT}px`; hd.style.top = `${s.y - r.top + uy * HANDLE_OUT}px`
        ln.style.left = `${s.x - r.left}px`; ln.style.top = `${s.y - r.top}px`
        ln.style.transform = `rotate(${Math.atan2(uy, ux)}rad)`
      }
      // and a dot on each of the visitor's lamps
      const lamps = lightNow()?.lamps ?? []
      dots.current?.querySelectorAll<HTMLElement>('[data-lamp]').forEach((dot) => {
        const l = lamps[+dot.dataset.lamp!], at = l && st && r ? st.screenAt(l.at) : undefined
        dot.hidden = !at
        if (at && r) { dot.style.left = `${at.x - r.left}px`; dot.style.top = `${at.y - r.top}px` }
      })
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [])

  // --- kept in the browser: a scene is kept from its first edit on, and again a moment after each change ---
  const [shelf, setShelf] = useState<Shelf | null>()
  const [savedList, setSavedList] = useState<SavedScene[]>([])
  const [exportNote, setExportNote] = useState('')
  const [exporting, setExporting] = useState<number>()
  // the scene holds still while a picker is open or the Props cards scroll, and plays on after; an export holds it
  // itself, and a stage that failed has stopped and is left so
  useEffect(() => {
    const st = stage.current
    if (!st || offscreen || failed || exporting !== undefined) return
    if (picking || scrolling) st.pause(); else st.play()
  }, [picking, scrolling, failed, exporting, offscreen])
  const scrollRest = useRef(0)
  const scrolled = () => {
    if (mode !== 'props') return
    setScrolling(true)
    clearTimeout(scrollRest.current)
    scrollRest.current = window.setTimeout(() => setScrolling(false), SCROLL_REST)
  }
  useEffect(() => () => clearTimeout(scrollRest.current), [])
  useEffect(() => { if (mode !== 'props') { clearTimeout(scrollRest.current); setScrolling(false) } }, [mode])
  const [choice, setChoice] = useState<NextExportChoice>({ kind: 'mp4', fps: 24, side: 1080 })
  const stopExport = useRef(false)
  const savedId = opened.kind === 'project' && 'saved' in opened.from ? opened.from.saved : undefined
  // the id the open scene is first kept under, until `opened` says so
  const keptId = useRef<string | undefined>(undefined)
  /**
   * Opens a scene shared as a link (#386): unkept, as an opened scene is, until its first edit keeps it here. The link
   * stays in the address until then, so a reload opens it again.
   */
  const openLink = async (hash: string) => {
    const { project: p, problems } = await readLink(hash)
    if (!p) { setNote(`That link does not hold a scene this page can open: ${problems.slice(0, 2).join('; ')}`); return false }
    open({ kind: 'project', from: { land: typeof p.land === 'string' ? p.land : START_LANDS[0].id }, project: p }, hash)
    setNote(`Opened ${p.name} from its link. Change anything and it is kept in this browser.`)
    return true
  }
  // a shared link pasted into the address while the page is open
  useEffect(() => {
    const on = () => { if (isLink(location.hash)) void openLink(location.hash) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // the shelf, once the page is in the browser; then what the address asks for, a shared link, or the scene open last
  useEffect(() => {
    let gone = false
    // a scan Scan Studio handed over (#385) opens as the land, in place of the scene open last or a shared link
    const handed = takeScan()
    const linked = !handed && isLink(location.hash) ? location.hash : undefined
    if (linked) void openLink(linked)
    openShelf().then(async (sh) => {
      if (gone) return
      setShelf(sh ?? null)
      if (handed) void openScanLand(handed, sh ?? null)
      if (!sh) return
      // the visitor's own models kept here, opened again in the background
      void sh.models().then((list) => takeModels(list, 'this browser')).catch(console.warn)
      setSavedList(newestFirst(await sh.list()))
      const q = new URLSearchParams(location.search), asked = q.get('project')
      const id = linked || handed ? undefined : asked ?? (q.has('scene') || q.has('land') ? undefined : await sh.last().catch(() => undefined))
      const kept = id ? await sh.get(id).catch(() => undefined) : undefined
      if (kept && !gone) openKept(kept)
      else if (asked && !gone) setNote('That saved scene is not in this browser.')
    }, () => setShelf(null))
    return () => { gone = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const refreshList = async () => { try { setSavedList(newestFirst((await shelf?.list()) ?? [])) } catch { /* the list stays as it was */ } }
  /** A kept scene opened with the look it was kept in (or the plain one, for a scene kept before looks were). */
  const openKept = (sv: SavedScene) => {
    open({ kind: 'project', from: { saved: sv.id }, project: sv.project })
    setLook(keptLook(sv.look, OFFERED))
  }
  const openSaved = (sv: SavedScene) => {
    openKept(sv)
    void shelf?.setLast(sv.id).catch(() => undefined)
  }
  /** Renames a kept scene: the open one as an edit (so it can be undone), another on the shelf. */
  const [renaming, setRenaming] = useState<string>()
  const renameSaved = async (sv: SavedScene, name: string) => {
    setRenaming(undefined)
    const n = cleanName(name)
    if (!n || n === sv.project.name) return
    if (sv.id === savedId && project) { edit(renamed(project, n)); setNote(`Renamed to ${n}.`); return }
    try { await shelf?.put({ ...sv, updated: Date.now(), project: renamed(sv.project, n) }); await refreshList(); setNote(`Renamed to ${n}.`) } catch { setNote('This browser would not keep the new name.') }
  }
  /** A copy of a kept scene, kept under a new id and a name of its own; the open one as it stands now. */
  const copySaved = async (sv: SavedScene) => {
    const from = sv.id === savedId && project ? project : sv.project
    const name = copyName(from.name, savedList.map((x) => x.project.name))
    try { await shelf?.put({ id: newId(), updated: Date.now(), project: { ...from, name }, picture: sv.picture, look: sv.id === savedId ? look : sv.look }); await refreshList(); setNote(`Copied as ${name}.`) } catch { setNote('This browser would not keep the copy.') }
  }
  // a link to the scene, packed into the address after `#`, so nothing is stored anywhere
  const [linking, setLinking] = useState<{ url?: string; why?: string }>()
  useEffect(() => setLinking(undefined), [project])
  const copyLink = async () => {
    if (!project) return
    const { hash, why } = await linkFor(project)
    if (!hash) { setLinking({ why }); setExportNote(why ?? ''); return }
    const url = `${location.origin}${location.pathname}${hash}`
    setLinking({ url })
    try { await navigator.clipboard.writeText(url); track('shared'); setExportNote('Copied a link to this scene. The link holds the whole scene, so nothing is stored anywhere.') } catch { setExportNote('Here is a link to this scene. The link holds the whole scene, so nothing is stored anywhere.') }
  }
  useEffect(() => {
    // nothing is kept until a scene has been changed
    if (!shelf || !project || !hist || (!savedId && !hist.past.length)) return
    const timer = setTimeout(async () => {
      // the id is taken before anything is awaited, so a second save while the first is under way keeps the same one
      const id = savedId ?? (keptId.current ??= newId())
      let picture: string | undefined = savedList.find((s) => s.id === id)?.picture
      // a picture only once this project is drawn (a scan opened as a land is kept before it is cut): it is kept again with one when its cut arrives
      const drawn = !waiting && on.current?.project.land === project.land && on.current.project.props.length === project.props.length
      try { const st = stage.current; if (st && canvas.current && drawn) picture = pictureOf(st, canvas.current, 240).toDataURL('image/jpeg', 0.7) } catch { /* no picture */ }
      try {
        await shelf.put({ id, updated: Date.now(), project, picture, look })
        await shelf.setLast(id)
        setSavedList(newestFirst(await shelf.list()))
      } catch { setNote('This browser would not keep the scene: save it as a file to keep it.'); return }
      if (!savedId) {
        setOpened((o) => (o.kind === 'project' ? { ...o, from: { saved: id } } : o))
        const url = new URL(location.href)
        url.searchParams.delete('scene'); url.searchParams.delete('land'); url.searchParams.set('project', id)
        history.replaceState(history.state, '', url.pathname + url.search)
      }
    }, AUTOSAVE_MS)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, shelf, look, waiting])
  /** A splat scan opened as the land of a new scene (#381): leveled and cleaned, its scanned light taken out so the scene's own lights it (#463). */
  const openScanLand = async (f: File, sh: Shelf | null | undefined = shelf) => {
    setExportNote(`Opening ${f.name}: leveling and cleaning it…`)
    setNote(`Opening ${f.name}: leveling and cleaning it…`)
    try {
      const bytes = new Uint8Array(await f.arrayBuffer())
      const mf: ModelFile = { id: modelId(bytes), file: f.name, bytes, scan: true, added: Date.now() }
      const m = await scanModel(mf)
      keepModel(m)
      modelFiles.current.set(mf.id, mf)
      setModelsVersion((v) => v + 1)
      sh?.putModel(mf).catch((e) => { console.warn(e); setNote(`This browser would not keep ${f.name}: save the scene as a file to keep it.`) })
      const bare = cleanName(f.name.replace(/\.[^.]*$/, ''))
      const project = scanProject(m.id, bare ? bare[0].toUpperCase() + bare.slice(1) : 'Your scan', scanTall(unpack(m.rest).blobs))
      const id = newId()
      try { await sh?.put({ id, updated: Date.now(), project }) } catch { /* opened all the same */ }
      open({ kind: 'project', from: { saved: id }, project })
      void sh?.setLast(id).catch(() => undefined)
      const said = `Opened ${f.name} as the land: ${m.rest.count.toLocaleString('en-US')} blobs. The light it was scanned in is taken out, so this scene's sun, moon and lamps light it.`
      setExportNote(said); setNote(said)
    } catch (e) {
      const said = `${f.name} could not be opened: ${e instanceof ImportError || e instanceof MeshFileError ? e.message : 'not a splat scan this page can read'}.`
      setExportNote(said); setNote(said)
    }
  }
  const openFile = async (f: File | undefined) => {
    if (!f) return
    if (SCAN_FILE.test(f.name)) { await openScanLand(f); return }
    const text = await f.text()
    // a scene description (what Diorama opens; Biome Islands saves one) comes in as a project of its own land and props (#379)
    const read = isDescription(text) ? { ...readDescribed(text), models: [] as ModelFile[] } : readFile(text)
    if (!read.project) { setExportNote(`Not opened: ${read.problems.slice(0, 3).join('; ') || 'not a Scene Creator file'}`); return }
    const id = newId()
    // the models it carries are kept as if opened here
    if (read.models.length) { await takeModels(read.models, f.name); for (const mf of read.models) shelf?.putModel(mf).catch(console.warn) }
    try { await shelf?.put({ id, updated: Date.now(), project: read.project }) } catch { /* opened all the same */ }
    open({ kind: 'project', from: { saved: id }, project: read.project })
    setExportNote(`Opened ${read.project.name}.`)
    track('file_opened')
  }
  // every file this page saves is named `scene-` and the project's name (Diorama's start `diorama-`)
  const fileBase = slug(project?.name ?? nameFor(opened))
  const saveFrame = async () => {
    const st = stage.current
    if (!st || !canvas.current) return
    try { download(await frameOf(st, canvas.current, st.time, choice.side), exportName(fileBase, style, 'frame', 'png', 'scene'), 'image/png'); setExportNote('Saved this frame.') } catch (e) { setExportNote(`Not saved: ${(e as Error).message}`) }
  }
  const saveLoop = async () => {
    const st = stage.current
    if (!st || !canvas.current || exporting !== undefined) return
    const at = st.time
    stopExport.current = false
    st.pause(); setExporting(0); setExportNote('')
    try {
      const bytes = await loopOf(st, canvas.current, shown.loop, choice, (share) => { setExporting(share); return !stopExport.current })
      if (bytes) { download(bytes, exportName(fileBase, style, 'loop', choice.kind, 'scene'), choice.kind === 'mp4' ? 'video/mp4' : 'image/png'); setExportNote(`Saved the loop: ${(bytes.length / 1e6).toFixed(1)} MB.`) } else setExportNote('Stopped.')
    } catch (e) { setExportNote(`The loop could not be exported: ${(e as Error).message}.${choice.kind === 'mp4' ? ' An animated PNG may work where a video does not.' : ''}`) }
    setExporting(undefined)
    st.frame(at)
    if (!offscreen) st.play()
  }

  // --- a camera path: views kept as stops, flown through smoothly (diorama/PathControls.tsx) ---
  const savePath = async (seconds: number, fly: (u: number) => void) => {
    const st = stage.current
    if (!st || !canvas.current || exporting !== undefined) return
    const at = st.time, view = st.view
    stopExport.current = false
    st.pause(); setExporting(0); setExportNote('')
    try {
      const bytes = await flightOf(st, canvas.current, seconds, at, choice, fly, (share) => { setExporting(share); return !stopExport.current })
      if (bytes) { download(bytes, exportName(fileBase, style, 'path', choice.kind, 'scene'), choice.kind === 'mp4' ? 'video/mp4' : 'image/png'); setExportNote(`Saved the flight: ${(bytes.length / 1e6).toFixed(1)} MB.`) } else setExportNote('Stopped.')
    } catch (e) { setExportNote(`The flight could not be exported: ${(e as Error).message}.${choice.kind === 'mp4' ? ' An animated PNG may work where a video does not.' : ''}`) }
    setExporting(undefined)
    st.setView(view)
    st.frame(at)
    if (!offscreen) st.play()
  }

  // --- the scene for the engine: every piece cut as blobs (today's cut, in a worker of its own) and joined into one
  // rigged splat .glb with a clip of the loop (creator/engineFile.ts) ---
  const [rigging, setRigging] = useState(false)
  const saveForEngine = async () => {
    if (!project || rigging) return
    const cp = compileProject(project, libraryProp), spacing = FINEST
    setRigging(true); setExportNote('Cutting the scene as blobs for the engine…')
    const w = new Worker(new URL('./creator/cut.worker.ts', import.meta.url), { type: 'module' })
    let next = 0
    const ask = (job: CutJob) => new Promise<PackedCut>((done, fail) => {
      const id = ++next
      const on = (ev: MessageEvent<{ id: number; cut?: PackedCut; error?: string }>) => {
        if (ev.data.id !== id) return
        w.removeEventListener('message', on)
        if (ev.data.cut) done(ev.data.cut); else fail(new Error(ev.data.error ?? 'the cut failed'))
      }
      w.addEventListener('message', on)
      w.postMessage({ id, job })
    })
    try {
      const pieces: Built[] = [unpack(await ask({ kind: 'land', project, spacing }))]
      for (let i = 0; i < project.props.length; i++) {
        const ref = project.props[i].prop, m = isModel(ref) ? modelOf(ref) : undefined
        pieces.push(unpack(await ask({ kind: 'prop', project, i, spacing, model: m && modelJob(m) })))
        setExportNote(`Cutting the scene as blobs for the engine: ${i + 1} of ${project.props.length} props…`)
      }
      // each prop plays its moves on its own bones (a creature its move, a rigged model its clip)
      const posers = project.props.map((placed, i) => {
        const bones = pieces[i + 1].skeleton.bones, p = cp.props[i], ref = placed.prop
        const t = placer([0, 0, 0], placed), back = bones.map((x) => ({ ...x, head: t.back(x.head), tail: x.tail && t.back(x.tail) }))
        const move = typeof ref === 'string' && isCreature(ref) ? creatureMove(ref, cp.loop) : undefined
        const m = isModel(ref) ? modelOf(ref) : undefined
        const own = move ? { bones: back, pose: (sk: Skeleton, time: number) => move.pose(sk, time), lights: () => [] }
          : m?.kind === 'splats' ? { bones: back, pose: (sk: Skeleton, time: number) => poseModel(m, sk, cp.loop, time), lights: () => [] } : undefined
        return new PlacedPoser(own ?? p.c, p.prop.foot, placed, placed.still)
      })
      const pose = (t: number) => {
        const land = pieces[0].skeleton
        land.reset(); cp.land.c.pose(land, t); land.update()
        posers.forEach((ps, i) => { const sk = pieces[i + 1].skeleton; ps.pose(sk, t); sk.update() })
      }
      const name = project.name
      const rig = sceneRig(name, pieces.map((b, i) => ({ name: i ? shown.items[i]?.name ?? 'prop' : 'land', blobs: b.blobs, skin: b.skin, skeleton: b.skeleton })), cp.loop, pose)
      download(writeRiggedGlb(rig), `scene-${slug(name)}.glb`, 'model/gltf-binary')
      setExportNote(`Saved scene-${slug(name)}.glb: ${rig.blobs.count.toLocaleString('en-US')} blobs on ${rig.skeleton.count} bones, with its ${cp.loop}-second loop.`)
    } catch (e) {
      setExportNote(e instanceof RangeError ? e.message : `The scene could not be saved for the engine: ${(e as Error).message}`)
      if (!(e instanceof RangeError)) console.warn(e)
    }
    w.terminate()
    setRigging(false)
  }

  // --- the view: a tap picks, a drag on the picked prop slides it along the land, any other drag turns the view ---
  const press = useRef<{ x: number; y: number; moved: number; other: boolean; grab?: { i: number; offset: [number, number]; lift: number }; lamp?: { i: number; lift: number }; turn?: { i: number; turn0: number; angle0: number } } | undefined>(undefined)
  const propAt = (x: number, y: number): number | undefined => {
    const hit = stage.current?.pick(x, y), j = on.current?.joined
    if (!hit || !j) return undefined
    const k = j.pieces.findIndex((p) => hit.bone >= p.bone && hit.bone < p.bone + p.bones)
    return k > 0 ? k - 1 : undefined
  }
  const groundAt = (x: number, y: number, level: number): Vec3 | undefined => {
    const ray = stage.current?.rayAt(x, y)
    if (!ray) return undefined
    const from: Vec3 = [ray.origin[0] - ray.dir[0] * 50, ray.origin[1] - ray.dir[1] * 50, ray.origin[2] - ray.dir[2] * 50]
    return onGround(ground, from, ray.dir, level)
  }
  const lampAt = (x: number, y: number): number | undefined => {
    const st = stage.current, lamps = live.current.project?.light?.lamps ?? []
    let best: number | undefined, near = 18
    lamps.forEach((l, i) => { const s = st?.screenAt(l.at); const d = s ? Math.hypot(s.x - x, s.y - y) : Infinity; if (d < near) { near = d; best = i } })
    return best
  }
  // where a new thing is set down: where the middle of the view meets the land, or over what the view looks at when
  // the middle of the picture is sky (a low view looks past the land's far edge)
  const dropSpot = (): Vec3 => {
    const r = box.current?.getBoundingClientRect(), t = stage.current?.view.target ?? [0, 0, 0]
    const g = r && groundAt(r.left + r.width / 2, r.top + r.height / 2, 0)
    const on = (x: number, z: number) => ground.some((sh) => x >= sh.min[0] && x <= sh.max[0] && z >= sh.min[2] && z <= sh.max[2])
    const [x, z] = g && on(g[0], g[2]) ? [g[0], g[2]] : [t[0], t[2]]
    return [x, heightAt(ground, x, z, 0), z]
  }
  /** Which way from the picked prop's foot a point on the view lies, over the land, in degrees as a prop's turn counts them. */
  const angleAt = (x: number, y: number, foot: Vec3): number | undefined => {
    const g = groundAt(x, y, foot[1])
    return g ? (Math.atan2(g[0] - foot[0], g[2] - foot[2]) * 180) / Math.PI : undefined
  }
  // the view's own gestures (diorama/viewGestures.tsx): the wheel zooms, two fingers pinch and slide, a drag turns or slides
  const gestures = useViewGestures(stage, box, { zoom, setZoom, drag })
  const reset = () => { const o = shown.orbit; stage.current?.setView({ target: [...o.target] as Vec3, azimuth: o.azimuth, elevation: o.elevation }); setZoom(1) }
  const letGo = () => { press.current = undefined; preview.current = undefined; lampDraft.current = undefined; stage.current?.invalidate() }
  const onDown = (e: React.PointerEvent) => {
    // a second finger makes it a pinch: whatever the first was doing (a drag of a prop, a lamp, the turn handle) stops
    if (gestures.fingers.down(e) >= 2) { letGo(); e.currentTarget.setPointerCapture(e.pointerId); return }
    press.current = { x: e.clientX, y: e.clientY, moved: 0, other: e.shiftKey || e.button === 2 }
    // the turn handle on the picked prop's ring turns it about its foot
    if ((e.target as HTMLElement).closest('[data-turn-handle]') && project && picked !== undefined) {
      const p = project.props[picked]
      press.current.turn = { i: picked, turn0: p.turn, angle0: angleAt(e.clientX, e.clientY, p.at) ?? p.turn }
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    const li = mode === 'light' ? lampAt(e.clientX, e.clientY) : undefined
    if (li !== undefined && project?.light?.lamps) {
      const l = project.light.lamps[li]
      setLampPicked(li)
      press.current.lamp = { i: li, lift: l.at[1] - heightAt(ground, l.at[0], l.at[2], l.at[1]) }
      e.currentTarget.setPointerCapture(e.pointerId)
      return
    }
    const i = propAt(e.clientX, e.clientY)
    if (project && i !== undefined && i === picked) {
      const p = project.props[i], g = groundAt(e.clientX, e.clientY, p.at[1])
      if (g) press.current.grab = { i, offset: [p.at[0] - g[0], p.at[2] - g[2]], lift: liftOn(ground, p) }
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: React.PointerEvent) => {
    if (gestures.fingers.move(e)) return
    const st = stage.current, pr = press.current
    if (!st || !pr) return
    const dx = e.clientX - pr.x, dy = e.clientY - pr.y
    pr.x = e.clientX; pr.y = e.clientY
    pr.moved += Math.abs(dx) + Math.abs(dy)
    if (pr.lamp) {
      // a lamp slides over the land at the height it hangs
      const g = groundAt(e.clientX, e.clientY, 0)
      if (g) { lampDraft.current = { i: pr.lamp.i, at: [g[0], heightAt(ground, g[0], g[2], g[1]) + pr.lamp.lift, g[2]] }; st.invalidate() }
      return
    }
    if (pr.turn && project) {
      const p = project.props[pr.turn.i], a = angleAt(e.clientX, e.clientY, p.at)
      if (a === undefined) return
      preview.current = { i: pr.turn.i, at: { ...p, turn: wrapTurn(pr.turn.turn0 + a - pr.turn.angle0) } }
      st.invalidate()
      return
    }
    if (pr.grab && project) {
      const p = project.props[pr.grab.i], g = groundAt(e.clientX, e.clientY, p.at[1])
      if (!g) return
      const x = g[0] + pr.grab.offset[0], z = g[2] + pr.grab.offset[1]
      preview.current = { i: pr.grab.i, at: { ...p, at: [x, heightAt(ground, x, z, p.at[1]) + pr.grab.lift, z] } }
      st.invalidate()
      return
    }
    if (pr.moved > TAP) gestures.dragView(dx, dy, pr.other)
  }
  const onUp = (e: React.PointerEvent) => {
    gestures.fingers.up(e)
    const pr = press.current
    press.current = undefined
    if (!pr || !project) return
    if (pr.lamp) {
      const d = lampDraft.current
      lampDraft.current = undefined
      if (d) edit(lampChanged(project, d.i, { at: d.at }))
      return
    }
    const pv = preview.current
    if (pr.turn) { if (pv) edit(turned(project, pv.i, pv.at.turn)); else preview.current = undefined; return }
    if (pr.grab && pv) { edit(moved(project, pv.i, pv.at.at)); return }
    if (pr.moved <= TAP) { const i = propAt(e.clientX, e.clientY); setPicked(i); if (i !== undefined && mode !== 'arrange') setMode('arrange') }
  }

  // a slider shows its change at once by posing the piece, and makes one undo step when let go
  const sliding = (i: number, at: Placement) => { preview.current = { i, at }; stage.current?.invalidate() }
  const [draft, setDraft] = useState<{ turn?: number; size?: number; lift?: number }>({})
  useEffect(() => setDraft({}), [picked, project])

  const addProp = (id: string, kind: string, at?: Vec3) => {
    if (kind === 'land') {
      // another land under everything: each prop keeps its place and its lift and settles onto the new ground
      if (!project) return
      try {
        const next = landSwapped(project, id, ground, groundOf(compileProject({ ...project, land: id }, libraryProp), spacing))
        fresh.current = true
        edit(next)
      } catch (e) { setNote(`That land could not be swapped in: ${(e as Error).message}`) }
      return
    }
    if (!project || !stage.current) return
    const next = added(project, id, at ?? dropSpot(), kind === 'creature' ? creatureSize(id) : 1)
    const why = whyNotIn(CARD_BY_ID.get(id)?.name ?? 'prop', project, next)
    setRefused(why ?? '')
    if (why) { setNote(why); return }
    edit(next)
    setPicked(next.props.length - 1)
  }
  /**
   * Why a project with something added would not fit, or undefined when it will: props, and the bones the joined cut
   * would hold (a piece already cut counts its own, one not cut yet its description's, a creature a guess).
   */
  const whyNotIn = (name: string, now: SceneProject, next: SceneProject): string | undefined => {
    const room = (q: SceneProject) => {
      const cp = compileProject(q, libraryProp)
      return joinedRoom(cp, (i) => {
        const cut = cuts.current.get(keyOf(q, i, spacing))
        if (cut) return cut.scene.bones.length
        const ref = i >= 0 ? q.props[i].prop : undefined, m = typeof ref === 'string' && isModel(ref) ? modelOf(ref) : undefined
        return m ? (m.kind === 'splats' ? m.rest.bones.length : 1) : undefined
      })
    }
    try {
      const before = room(now)
      if (next === now) return whyNot(name, before, before) ?? `A scene holds ${before.props[1]} props at most.`
      return whyNot(name, before, room(next))
    } catch { return undefined }
  }
  const [refused, setRefused] = useState('')
  /** Sets one of the visitor's own models down at the middle of the view, picked. */
  const addModel = (m: ModelProp) => {
    if (!project) return
    const next = added(project, m.id, dropSpot(), modelSize(m, spanOf(ground)))
    const why = whyNotIn(m.name, project, next)
    setRefused(why ?? '')
    if (why) { setModelNote(why); return }
    edit(next)
    setPicked(next.props.length - 1)
  }
  /**
   * Opens a model of the visitor's own and sets it down: a rigged splat .glb plays its moves; a still mesh (.obj, with
   * its .mtl picked beside it, or a .glb) is cut on the scene's grid when it is closed and covered in blobs when not.
   * It is kept in this browser, and a scene saved as a file carries the ones it uses.
   */
  const openModel = async (files: File[]) => {
    const file = files.find((f) => /\.(glb|obj)$/i.test(f.name))
    if (!file) { setModelNote('Pick a .glb or an .obj (with its .mtl beside it, if it has one).'); return }
    setModelNote(`Opening ${file.name}…`)
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      const mtlFile = files.find((f) => /\.mtl$/i.test(f.name))
      const mf: ModelFile = { id: modelId(bytes), file: file.name, bytes, mtl: mtlFile && /\.obj$/i.test(file.name) ? await mtlFile.text() : undefined, added: Date.now() }
      const { model: m, open } = await readModel(mf)
      keepModel(m)
      modelFiles.current.set(m.id, mf)
      setModelsVersion((v) => v + 1)
      if (shelf) shelf.putModel(mf).catch((e) => { console.warn(e); setModelNote(`${m.name} is in the scene, but this browser would not keep its file: save the scene as a file to keep it.`) })
      if (m.kind === 'splats') {
        const clip = modelClip(m)
        setModelNote(`Opened ${m.name}: ${m.rest.count.toLocaleString('en-US')} blobs${open ? ' over its surface, since it is not closed to cut as a solid' : ''}${clip ? `, playing ${clip.name}` : ', standing still'}.`)
      } else setModelNote(`Opened ${m.name}: ${(m.mesh.indices.length / 3).toLocaleString('en-US')} triangles, cut on the scene's grid.`)
      addModel(m)
    } catch (e) {
      console.warn(e)
      setModelNote(`Could not open ${file.name}: ${e instanceof Error && e.message ? e.message : 'it is not a model this page can read'}.`)
    }
  }
  /** Lets go of one of the visitor's models: off the shelf and out of the list. Scenes using it keep it while the page is open. */
  const forgetModel = async (m: ModelProp) => {
    try { await shelf?.removeModel(m.id) } catch { setModelNote(`This browser would not forget ${m.name}.`); return }
    forgetKept(m.id)
    modelFiles.current.delete(m.id)
    setModelsVersion((v) => v + 1)
    setModelNote(`Forgot ${m.name}. A scene using it shows it until the page is closed; open the file again to keep it.`)
  }
  /** Takes in models the shelf or a file brought, as they open: the scenes using them are cut again with them. */
  const takeModels = async (files: readonly ModelFile[], from: string) => {
    const failed: string[] = []
    for (const mf of files) {
      // models of whole scenes are opened by today's page only
      if (mf.scene) continue
      const had = modelOf(mf.id)
      if (had) { keepModel(had); modelFiles.current.set(mf.id, mf); continue }
      try { keepModel((await readModel(mf)).model); modelFiles.current.set(mf.id, mf) } catch (e) { console.warn(e); failed.push(mf.file) }
    }
    setModelsVersion((v) => v + 1)
    if (failed.length) setModelNote(`${failed.join(', ')} from ${from} could not be opened again.`)
  }
  // the visitor's models that can be set down (a scan opened as a land is not a prop)
  const yourProps = modelsVersion >= 0 ? keptModels().filter((m) => !(m.kind === 'splats' && m.scan)) : []

  const p = project && picked !== undefined ? project.props[picked] : undefined
  const items = shown.items
  const [pack, setPack] = useState<string>()
  const packOn = PACKS.find((k) => k.id === pack)
  const found = useMemo(() => cardsFound(query, packOn ? packOn.items.map((id) => CARD_BY_ID.get(id)!).filter(Boolean) : CARDS), [query, packOn])
  // the cards are drawn a batch at a time as the list is scrolled, as the scene picker's are, so the panel never holds hundreds at once
  const [cardCount, setCardCount] = useState(CARD_BATCH)
  useEffect(() => setCardCount(CARD_BATCH), [query, pack])
  const cardsIn = found.reduce((n, g) => n + g.cards.length, 0)
  const cardGroups = useMemo(() => {
    let left = cardCount
    return found.map((g) => { const cards = g.cards.slice(0, Math.max(0, left)); left -= cards.length; return { ...g, cards } }).filter((g) => g.cards.length)
  }, [found, cardCount])
  const panel = useRef<HTMLDivElement>(null)
  const moreCards = useRef<HTMLDivElement>(null)
  const allCards = cardCount >= cardsIn
  useEffect(() => {
    const end = moreCards.current
    if (mode !== 'props' || allCards || !end || typeof IntersectionObserver === 'undefined') return
    const seen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setCardCount((c) => c + CARD_BATCH) }, { root: panel.current, rootMargin: '600px' })
    seen.observe(end)
    return () => seen.disconnect()
  }, [mode, allCards, cardCount])
  /** Sets the whole of a pack down round the middle of the view, in one step to undo. */
  const addPack = () => {
    if (!project || !packOn) return
    const middle = dropSpot()
    const next = packAdded(project, packOn, middle, (x, z) => heightAt(ground, x, z, middle[1]))
    const why = next === project
      ? `The ${packOn.name.toLowerCase()} pack has ${packOn.items.length} props, more than this scene has room for: delete some first.`
      : whyNotIn(packOn.name, project, next)
    setRefused(why ?? '')
    if (why) { setNote(why); return }
    edit(next)
    setPicked(undefined)
    setNote(`Set down the ${packOn.name.toLowerCase()} pack: ${packOn.items.length} props.`)
  }
  // what the open scene started from, for the Scene mode's two pickers
  const fromScene = opened.kind === 'whole' ? opened.scene : 'scene' in opened.from ? opened.from.scene : undefined
  const fromLand = opened.kind === 'project' && 'land' in opened.from ? opened.from.land : undefined
  const openFrom = (id: string) => { const o = openingScene(id); if (o) open(o) }
  const status = noGraphics ? 'Graphics are switched off for this page' : failed ? `Could not draw: ${failed}` : opened.kind === 'whole' ? (shown.note ?? 'This scene opens whole.') : waiting ? `Cutting ${waiting} ${waiting === 1 ? 'piece' : 'pieces'}…` : note || `${items.length - 1} ${items.length === 2 ? 'prop' : 'props'} on ${items[0]?.name ?? 'the land'}`

  const view = (
          <div ref={box} tabIndex={0} data-testid="creator-next-view" className="absolute inset-0 touch-none overflow-hidden bg-black" style={{ cursor: picked === undefined ? 'grab' : 'move' }} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={(e) => { gestures.fingers.up(e); letGo() }} onContextMenu={(e) => e.preventDefault()}
            onDragOver={(ev) => { if (project && ev.dataTransfer.types.includes(DRAG_TYPE)) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy' } }}
            onDrop={(ev) => {
              const c = CARD_BY_ID.get(ev.dataTransfer.getData(DRAG_TYPE))
              if (!c || c.kind === 'land') return
              ev.preventDefault()
              // where the drop meets the land; off it, the middle of the view
              const g = groundAt(ev.clientX, ev.clientY, stage.current?.view.target[1] ?? 0)
              addProp(c.id, c.kind, g ? [g[0], heightAt(ground, g[0], g[2], g[1]), g[2]] : undefined)
            }}>
            <canvas ref={canvas} className="absolute block max-w-none" style={{ imageRendering: 'pixelated' }} aria-label={`${nameFor(opened)}, a scene being arranged`} role="img" />
            <div ref={handleLine} aria-hidden hidden className="pointer-events-none absolute z-10 h-0 border-t-2 border-white/70" style={{ width: HANDLE_OUT, transformOrigin: '0 0' }} />
            <div ref={handle} aria-hidden hidden data-turn-handle title="Drag to turn" className="absolute z-20 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full border-2 border-white bg-blob shadow" data-testid="creator-next-turn-handle" />
            <div ref={marker} aria-hidden hidden className="pointer-events-none absolute z-10 h-9 w-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-dashed border-white shadow-[0_0_0_1px_rgba(0,0,0,0.5)]" data-testid="creator-next-marker" />
            <div ref={dots} aria-hidden hidden={mode !== 'light'}>
              {(project?.light?.lamps ?? []).map((l, i) => <div key={i} data-lamp={i} hidden className={`pointer-events-none absolute z-10 h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 ${i === lampPicked ? 'border-blob' : 'border-white'} shadow`} style={{ background: l.color }} />)}
            </div>
            <ResetViewButton onClick={reset} testId="creator-next-reset" />
            {failed && (
              <p role="alert" className="absolute inset-x-3 top-3 rounded-lg bg-paper/90 px-3 py-2 text-sm text-ink" data-testid="creator-next-failed" onPointerDown={(e) => e.stopPropagation()}>
                Could not draw this scene: {failed}.{' '}
                <button type="button" className="cursor-pointer underline" onClick={() => location.reload()}>Load the page again</button>{' or '}
                <button type="button" className="cursor-pointer underline" data-testid="creator-next-lighter-button" onClick={() => { rememberCrash(sessionStore(), { page: 'creator', ...onShow.current, message: failed }); location.reload() }}>Open it lighter</button>
                {' '}(Standard detail, no weather). Your scene is kept in this browser.
              </p>
            )}
            {noGraphics && (
              <p role="alert" className="absolute inset-x-3 top-3 rounded-lg bg-paper/90 px-3 py-2 text-sm text-ink" data-testid="creator-next-no-graphics" onPointerDown={(e) => e.stopPropagation()}>
                Graphics are switched off for this page. After a crash a browser can turn them off for a site until the tab is closed: close this tab, or restart the browser, and open the page again.
              </p>
            )}
            {lighter && !failed && (
              <p role="status" className="absolute inset-x-3 top-3 z-30 flex items-start justify-between gap-3 rounded-lg bg-paper/90 px-3 py-2 text-sm text-ink" data-testid="creator-next-lighter" onPointerDown={(e) => e.stopPropagation()}>
                <span>The last view was too much for this device, so the page opened lighter: Standard detail and no weather. You can pick them again.</span>
                <button type="button" aria-label="Dismiss" className="grid size-6 flex-none cursor-pointer place-items-center rounded-full hover:bg-paper-sunk" onClick={() => setLighter(false)}>
                  <svg aria-hidden viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
              </p>
            )}
            {waiting > 0 && !on.current && !failed && !noGraphics && <LoadingMark testid="creator-next-loading" />}
            {opened.kind === 'whole' && <p className="absolute inset-x-3 top-3 rounded-lg bg-paper/90 px-3 py-2 text-sm text-ink">{shown.note} It can be seen on <a className="underline" href={`${href({ page: 'diorama' })}?scene=${opened.scene}`}>Diorama</a>.</p>}
          </div>
  )
  const tabs: { id: CreatorMode; label: string; content: React.ReactNode }[] = [
          {
            id: 'scene', label: 'Scene', content: (
              <div className={TAB_SECTIONS}>
                <div>
                  <p className="mb-2 text-sm text-ink-soft">Open: <strong className="text-ink">{nameFor(opened)}</strong></p>
                </div>
                <div>
                  <h2 className="mb-2 text-sm font-semibold text-ink">Your scenes</h2>
                  {shelf === null && <p className="text-sm text-ink-soft">This browser is not keeping scenes: save yours as a file from the Export tab.</p>}
                  {shelf !== null && !savedList.length && <p className="text-sm text-ink-soft">A scene is kept here, in this browser, from the first change you make to it.</p>}
                  <ul className="grid gap-1.5" data-testid="creator-next-saved">
                    {savedList.map((sv) => (
                      <li key={sv.id} className="flex items-center gap-2 text-sm">
                        {sv.picture && <img src={sv.picture} alt="" width={48} height={36} className="h-9 w-12 rounded object-cover" />}
                        {renaming === sv.id
                          ? <input type="text" autoFocus defaultValue={sv.project.name} maxLength={80} aria-label={`New name for ${sv.project.name}`} data-testid="creator-next-rename-input"
                              className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-2 py-1 text-sm text-ink"
                              onKeyDown={(ev) => { if (ev.key === 'Enter') void renameSaved(sv, ev.currentTarget.value); if (ev.key === 'Escape') { ev.stopPropagation(); setRenaming(undefined) } }}
                              onBlur={(ev) => void renameSaved(sv, ev.currentTarget.value)} />
                          : <button type="button" className={`min-w-0 flex-1 cursor-pointer truncate text-left underline ${sv.id === savedId ? 'font-semibold text-ink' : 'text-ink-soft'}`} onClick={() => openSaved(sv)}>{sv.project.name}</button>}
                        <Button small onClick={() => setRenaming(sv.id)}>Rename</Button>
                        <Button small onClick={() => void copySaved(sv)}>Copy</Button>
                        <Button small onClick={async () => { try { await shelf?.remove(sv.id); await refreshList() } catch { /* still listed */ } }}>Delete</Button>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="grid gap-2">
                  <h2 className="text-sm font-semibold text-ink">Start from a scene</h2>
                  <p className="text-sm text-ink-muted" data-testid="creator-next-from-scene">{fromScene
                    ? <>Started from: <span className="font-medium text-ink">{START_SCENES.find((d) => d.id === fromScene)?.label}</span></>
                    : opened.kind === 'project' && 'land' in opened.from ? 'This one started on an empty land, not from a scene.' : 'This one did not start from a scene: it was kept in this browser, opened from a file or a link.'}</p>
                  <div className="flex gap-2">
                    <Button aria-label="Previous scene" onClick={() => openFrom(stepped(START_SCENES, fromScene ?? '', -1).id)}>‹</Button>
                    <Button primary className="flex-1" aria-haspopup="dialog" onClick={() => setPicking('scene')} data-testid="creator-next-scene-picker">Select a Scene</Button>
                    <Button aria-label="Next scene" onClick={() => openFrom(stepped(START_SCENES, fromScene ?? '', 1).id)}>›</Button>
                  </div>
                  <p className="text-xs text-ink-faint">Opens one of Diorama's scenes as its land and props, to change as you like.</p>
                </div>
                <div className="grid gap-2">
                  <h2 className="text-sm font-semibold text-ink">Start on an empty land</h2>
                  <p className="text-sm text-ink-muted" data-testid="creator-next-from-land">{fromLand
                    ? <>Started on: <span className="font-medium text-ink">{START_LANDS.find((l) => l.id === fromLand)?.name}</span></>
                    : 'Begins a new scene with nothing on the land.'}</p>
                  <Button aria-haspopup="dialog" onClick={() => setPicking('land')} data-testid="creator-next-land-picker">Select a Land</Button>
                  <p className="text-xs text-ink-faint">To put another land under the props you have, use a land's card in Props.</p>
                </div>
              </div>
            ),
          },
          {
            id: 'props', label: 'Props', content: (
              <div className={TAB_SECTIONS}>
                <div>
                  <label className="text-sm text-ink">Find a prop
                    <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} className="mt-1 block w-full rounded-lg border border-line bg-paper px-3 py-1.5 text-sm text-ink" data-testid="creator-next-search" />
                  </label>
                  <p className="mt-1 text-xs text-ink-faint">A tap sets one down where the middle of the view meets the land{coarse ? '' : ', or drag a card onto the view'}. A land swaps what everything stands on.</p>
                  {refused && <p className="mt-2 text-sm text-ink" data-testid="creator-next-refused">{refused}</p>}
                </div>
                <div>
                  <h2 id="creator-next-models" className="mb-1 text-sm font-semibold text-ink">Your props</h2>
                  <p className="mb-2 text-xs text-ink-faint">A rigged .glb plays its moves: splats, such as one saved from Splat Creatures, or a mesh covered in blobs. A still model (.obj with its .mtl, or .glb) is cut into the scene. They are kept in this browser, and a scene saved as a file carries the ones it uses.</p>
                  <input ref={modelInput} type="file" accept=".glb,.obj,.mtl,model/gltf-binary" className="sr-only" tabIndex={-1} aria-hidden="true" data-testid="creator-next-model-file"
                    multiple onChange={(ev) => { const f = [...(ev.target.files ?? [])]; ev.target.value = ''; if (f.length) void openModel(f) }} />
                  <Button small disabled={!project} onClick={() => modelInput.current?.click()} data-testid="creator-next-model-open">Open a model…</Button>
                  <p role="status" className="mt-2 text-xs text-ink-faint empty:hidden" data-testid="creator-next-model-note">{modelNote}</p>
                  {yourProps.length > 0 && (
                    <ul aria-labelledby="creator-next-models" className="mt-2 flex flex-wrap gap-1.5">
                      {yourProps.map((m) => (
                        <li key={m.id} className="flex items-center gap-1">
                          <Button small disabled={!project} onClick={() => addModel(m)} data-testid={`creator-next-model-${m.id}`}>Add {m.name}</Button>
                          <Button small onClick={() => void forgetModel(m)} aria-label={`Forget ${m.name}`} title={`Forget ${m.name}`}>Forget</Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <div>
                  <h2 className="mb-2 text-sm font-semibold text-ink">Packs</h2>
                  <Field label="Show">
                    <Select testId="creator-next-packs" value={pack ?? ''} onChange={(id) => setPack(id || undefined)} options={[{ id: '', label: 'Everything' }, ...PACKS.map((k) => ({ id: k.id, label: k.name }))]} />
                  </Field>
                  {packOn && <p className="mt-1 text-xs text-ink-faint">{packOn.about}.</p>}
                  {packOn && <div className="mt-2"><Button small disabled={!project} onClick={addPack} data-testid="creator-next-pack-add">Set the whole pack down</Button></div>}
                </div>
                {!found.length && <p className="text-sm text-ink-soft">Nothing {packOn ? `in the ${packOn.name.toLowerCase()} pack` : 'in the library'} matches “{query}”.</p>}
                {cardGroups.map((g) => (
                  <div key={g.id}>
                    <h2 className="mb-2 text-sm font-semibold text-ink">{g.name}</h2>
                    <div className="grid grid-cols-3 gap-2">
                      {g.cards.map((c) => (
                        <button key={c.id} type="button" disabled={!project} onClick={() => addProp(c.id, c.kind)} title={c.about} draggable={!coarse && c.kind !== 'land'}
                          onDragStart={(ev) => { ev.dataTransfer.setData(DRAG_TYPE, c.id); ev.dataTransfer.effectAllowed = 'copy' }} className="cursor-pointer overflow-hidden rounded-lg border border-line bg-paper text-left text-xs text-ink hover:border-accent disabled:opacity-50" data-testid={`creator-next-card-${c.id}`}>
                          <img src={c.picture} alt="" loading="lazy" draggable={false} width={320} height={240} className="block aspect-[4/3] w-full bg-black object-cover" style={{ imageRendering: 'pixelated' }} />
                          <span className="block truncate px-1.5 py-1">{c.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
                {!allCards && <div ref={moreCards} aria-hidden className="h-px" data-testid="creator-next-more-cards" />}
              </div>
            ),
          },
          {
            id: 'arrange', label: 'Arrange', content: (
              <div className={TAB_SECTIONS}>
                <div>
                  <p className="mb-2 text-xs text-ink-faint">Tap a prop on the picture or in this list to pick it; drag the picked prop to slide it along the land.</p>
                  {items.length < 2
                    ? <p className="text-sm text-ink-soft" data-testid="creator-next-list">No props yet: add one from the Props tab.</p>
                    : <Field label="Picked prop">
                        <Select testId="creator-next-list" value={picked === undefined ? '' : String(picked)} onChange={(id) => setPicked(id === '' ? undefined : Number(id))}
                          options={[{ id: '', label: 'Nothing picked' }, ...items.slice(1).map((it, i) => ({ id: String(i), label: it.name }))]} />
                      </Field>}
                </div>
                {p && project && picked !== undefined && (
                  <div className="grid gap-3" data-testid="creator-next-picked">
                    <Slider label="Turn" value={draft.turn ?? p.turn} min={-180} max={180} step={5} format={(v) => `${Math.round(v)}°`}
                      onChange={(v) => { setDraft({ ...draft, turn: v }); if (describedRef(p.prop)) sliding(picked, { ...p, turn: v }); else edit(turned(project, picked, v)) }} />
                    <Slider label="Size" value={draft.size ?? p.size} min={SIZE_RANGE[0]} max={SIZE_RANGE[1]} step={0.05} format={(v) => `${v.toFixed(2)}×`}
                      onChange={(v) => { setDraft({ ...draft, size: v }); sliding(picked, { ...p, size: v }) }} />
                    <Slider label="Lift" value={draft.lift ?? liftOn(ground, p)} min={0} max={2} step={0.02} format={(v) => v.toFixed(2)}
                      onChange={(v) => { setDraft({ ...draft, lift: v }); sliding(picked, { ...p, at: [p.at[0], heightAt(ground, p.at[0], p.at[2], p.at[1]) + v, p.at[2]] }) }} />
                    <div className="flex flex-wrap gap-2">
                      <Button small primary disabled={draft.turn === undefined && draft.size === undefined && draft.lift === undefined} onClick={() => {
                        let next = project
                        if (draft.turn !== undefined) next = turned(next, picked, draft.turn)
                        if (draft.size !== undefined) next = sized(next, picked, draft.size)
                        if (draft.lift !== undefined) next = moved(next, picked, [p.at[0], heightAt(ground, p.at[0], p.at[2], p.at[1]) + draft.lift, p.at[2]])
                        edit(next)
                      }}>Keep</Button>
                      <Button small onClick={() => { const span = 0.3 * p.size; const next = copied(project, picked, [span, 0, span]); edit(next); if (next !== project) setPicked(next.props.length - 1) }}>Copy</Button>
                      <Button small onClick={() => { edit(removed(project, picked)); setPicked(undefined) }}>Delete</Button>
                    </div>
                  </div>
                )}
              </div>
            ),
          },
          {
            id: 'light', label: 'Light', content: (
              <div className={TAB_SECTIONS}>
                <div>
                  <Field label="Time of day">
                    <Select testId="creator-next-hours" disabled={!project} value={hour === undefined ? '' : String(hour)} onChange={(id) => project && edit(lit(project, { live: id === '' ? undefined : { hour: Number(id) } }))}
                      options={[{ id: '', label: "Scene's own" }, ...HOURS.map((h) => ({ id: String(h.hour), label: h.label, disabled: !reach.time }))]} />
                  </Field>
                  <p className="mt-1 text-xs text-ink-faint">{!reach.time ? reach.why : hour === undefined ? 'Lit as the land was written, with every lamp and fire on.' : `${clock(hour)}: the sun or the moon is where the sky has it then, and lamps and fires wait for the dark.`}</p>
                </div>
                <div>
                  <Field label="Sky effect">
                    <Select testId="creator-next-sky" disabled={!project} value={skyEffect ?? ''} onChange={(id) => project && edit(lit(project, { skyEffect: (id || undefined) as SkyEffectId | undefined }))}
                      options={[{ id: '', label: 'None' }, ...SKY_EFFECTS.map((e) => ({ id: e.id, label: e.label, disabled: !reach.skyEffects }))]} />
                  </Field>
                  <p className="mt-1 text-xs text-ink-faint">{reach.skyEffects ? 'Out at night, under a clear enough sky.' : reach.why}</p>
                </div>
                {hour === undefined && cp && project && (() => {
                  const sun = sunDraft ?? sunNow(cp, project.light)
                  const keep = () => { if (sunDraft) { edit(lit(project, { sun: sunDraft })); setSunDraft(undefined) } }
                  return (
                    <div className="grid gap-3" onPointerUp={keep} onKeyUp={keep} onBlur={keep}>
                      <Slider label="Sun from" value={sun.turn} min={-180} max={180} step={5} format={(v) => `${Math.round(v)}°`} onChange={(v) => setSunDraft({ ...sun, turn: v })} />
                      <Slider label="Sun height" value={sun.height} min={5} max={85} step={1} format={(v) => `${Math.round(v)}°`} onChange={(v) => setSunDraft({ ...sun, height: v })} />
                    </div>
                  )
                })()}
                {project && (() => {
                  const list = project.light?.lamps ?? [], l = lampPicked !== undefined ? list[lampPicked] : undefined
                  return (
                    <div className="grid gap-3" data-testid="creator-next-lamps">
                      <h2 className="text-sm font-semibold text-ink">Your lamps</h2>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {list.length > 0 && (
                          <div className="min-w-0 flex-1">
                            <Field label="Picked lamp">
                              <Select testId="creator-next-lamp" value={lampPicked === undefined ? '' : String(lampPicked)} onChange={(id) => setLampPicked(id === '' ? undefined : Number(id))}
                                options={[{ id: '', label: 'None' }, ...list.map((_, i) => ({ id: String(i), label: `Lamp ${i + 1}` }))]} />
                            </Field>
                          </div>
                        )}
                        <Button small disabled={list.length >= MAX_PROJECT_LAMPS} onClick={() => {
                          const g = dropSpot()
                          const next = lampAdded(project, [g[0], g[1] + 0.35, g[2]])
                          edit(next); setLampPicked((next.light?.lamps?.length ?? 1) - 1)
                        }}>Add a lamp</Button>
                      </div>
                      <p className="text-xs text-ink-faint">{list.length ? 'Drag a lamp\u2019s dot on the picture to slide it over the land.' : 'A lamp is a warm light set down in the scene. It lands at the middle of the view.'}</p>
                      {l && lampPicked !== undefined && (
                        <div className="grid gap-3">
                          <label className="flex items-center gap-2 text-sm text-ink">Color <input type="color" value={l.color} onChange={(e) => edit(lampChanged(project, lampPicked, { color: e.target.value }))} /></label>
                          <Slider label="Strength" value={l.strength} min={0.2} max={4} step={0.1} format={(v) => v.toFixed(1)} onChange={(v) => edit(lampChanged(project, lampPicked, { strength: v }))} />
                          <Slider label="Reach" value={l.range} min={0.2} max={3} step={0.05} format={(v) => v.toFixed(2)} onChange={(v) => edit(lampChanged(project, lampPicked, { range: v }))} />
                          <Slider label="Height" value={l.at[1] - heightAt(ground, l.at[0], l.at[2], l.at[1])} min={0.05} max={2} step={0.05} format={(v) => v.toFixed(2)} onChange={(v) => edit(lampChanged(project, lampPicked, { at: [l.at[0], heightAt(ground, l.at[0], l.at[2], l.at[1]) + v, l.at[2]] }))} />
                          <div><Button small onClick={() => { edit(lampRemoved(project, lampPicked)); setLampPicked(undefined) }}>Remove this lamp</Button></div>
                        </div>
                      )}
                    </div>
                  )
                })()}
                {weatherOff && (weather || clouds) && <p className="text-xs text-ink-faint" data-testid="creator-next-weather-off">The weather is left off for now, since the last view was too much for this device. Pick one again to bring it back.</p>}
                <WeatherControls drop weather={weather} clouds={clouds} wind={wind} overhead={overhead} onPick={(key, id) => {
                  if (!project) return
                  setWeatherOff(false)
                  const r = key === 'wind' ? (id ? windPicked(recipe, id as WindId) : recipe && { ...recipe, wind: undefined }) : weatherPicked(recipe, key, id as WeatherId | CloudId | undefined)
                  edit(lit(project, { recipe: r && Object.values(r).some((v) => v !== undefined) ? r : undefined }))
                }} onOverhead={(on) => project && edit(lit(project, { recipe: overheadPicked(recipe, on) }))} calm={calm} prefix="creator-next" exposure={reach} />
              </div>
            ),
          },
          {
            id: 'export', label: 'Export', content: (
              <div className={TAB_SECTIONS}>
                <div className="grid gap-2">
                  <Field label="Save as">
                    <Select testId="creator-next-kind" value={choice.kind} onChange={(k) => setChoice(k === 'png' ? { ...choice, kind: 'png', side: Math.min(choice.side, 720) } : { ...choice, kind: 'mp4' })}
                      options={[{ id: 'mp4', label: 'Video (MP4)' }, { id: 'png', label: 'Animated PNG' }]} />
                  </Field>
                  <Field label="Frames a second">
                    <Select testId="creator-next-rate" value={String(choice.fps)} onChange={(f) => setChoice({ ...choice, fps: Number(f) as typeof choice.fps })}
                      options={EXPORT_RATES.map((f) => ({ id: String(f), label: `${f} a second` }))} />
                  </Field>
                  <div className="flex flex-wrap gap-2">
                    {exporting !== undefined
                      ? <Button small onClick={() => { stopExport.current = true }}>Stop</Button>
                      : <Button small primary onClick={saveLoop} disabled={!on.current}>Export the loop</Button>}
                    <Button small onClick={saveFrame} disabled={exporting !== undefined || !on.current}>Save this frame</Button>
                  </div>
                </div>
                <PathControls stage={() => stage.current} distance={shown.orbit.distance} ready={!!on.current} busy={exporting !== undefined} resetKey={opened} prefix="creator-next" onExport={(seconds, fly) => void savePath(seconds, fly)} />
                <div className="grid gap-2">
                  <h2 className="text-sm font-semibold text-ink">For the engine</h2>
                  <div><Button small disabled={!project || rigging} onClick={() => void saveForEngine()} data-testid="creator-next-engine">{rigging ? 'Saving…' : 'Save for the engine'}</Button></div>
                  <p className="text-xs text-ink-faint">One rigged splat .glb of the land and every prop with a clip of the loop, for @blobscape/engine and the creature tag. Lights, the sky and the style are not in it.</p>
                </div>
                <div className="grid gap-2">
                  <h2 className="text-sm font-semibold text-ink">The scene as a file</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button small disabled={!project} onClick={() => project && download(new Blob([fileText(project, [...modelFiles.current.values()])], { type: 'application/json' }), fileName(project), 'application/json', 'model_saved')}>Save as a file</Button>
                    <label className="cursor-pointer rounded-lg border border-line px-3 py-1 text-sm text-ink hover:border-accent">Open a file
                      <input type="file" accept=".json,application/json,.ply,.spz,.splat,.ksplat" className="sr-only" data-testid="creator-next-open" onChange={(e) => { void openFile(e.target.files?.[0]); e.target.value = '' }} />
                    </label>
                  </div>
                  <p className="text-xs text-ink-faint">A file holds the land, the props and where they stand, the light and the weather. Open a file also takes a scene description (.json, as Diorama opens), its marked things as props, and a splat scan (.ply, .spz, .splat, .ksplat) as the land of a new scene, leveled and cleaned, with the light it was scanned in taken out so this scene's light falls on it.</p>
                </div>
                <div className="grid gap-2">
                  <h2 className="text-sm font-semibold text-ink">A link to the scene</h2>
                  <div><Button small disabled={!project} onClick={() => void copyLink()} data-testid="creator-next-link">Copy a link</Button></div>
                  {linking?.url && <input type="text" readOnly value={linking.url} aria-label="Link to this scene" onFocus={(e) => e.currentTarget.select()} data-testid="creator-next-link-url" className="block w-full rounded-lg border border-line bg-paper px-2 py-1 text-xs text-ink" />}
                  {linking?.why && <p className="text-xs text-ink-soft">{linking.why}</p>}
                  <p className="text-xs text-ink-faint">The link holds the whole scene in the address, so nothing is sent or stored anywhere. Your own models can only go in a file.</p>
                </div>
                <p role="status" className="text-xs text-ink-faint empty:hidden" data-testid="creator-next-export-note">{exporting !== undefined ? `Drawing the loop: ${Math.round(exporting * 100)}%` : exportNote}</p>
              </div>
            ),
          },
          {
            id: 'style', label: 'Style', content: (
              <div className={TAB_SECTIONS}>
                <PixelStyleControls prefix="creator-next" styleId={look.style} onStyle={lookWith('style')} values={look.values} onValues={(v: Record<string, PixelStyleValues>) => lookWith('values')(v)} size={look.size} onSize={lookWith('size')}
                  palette={look.palette} onPalette={lookWith('palette')} strength={look.strength} onStrength={lookWith('strength')} motion={look.motion} onMotion={lookWith('motion')} calm={calm} />
                <div className="grid gap-2">
                  <h2 className="text-sm font-semibold text-ink">View</h2>
                  <Field label="Detail">
                    <Select testId="creator-next-detail" value={detail} onChange={(d) => { setHeld(0); setDetail(d) }} options={DETAILS.map((d) => ({ id: d.id, label: d.label }))} />
                    {held > 0 && <p className="mt-1.5 text-xs text-ink-faint" data-testid="creator-next-detail-held">This scene is too heavy for a phone at this detail, so it is drawn as fine as a phone holds.</p>}
                    {coarse && !held && detail !== 'standard' && <p className="mt-1.5 text-xs text-ink-faint" data-testid="creator-next-detail-hint">Fine can be slow on a phone, or fail.</p>}
                  </Field>
                  <p className="text-xs text-ink-faint" data-testid="creator-next-device">{deviceLine}</p>
                  <ViewButtons stage={stage} zoomBy={gestures.zoomBy} reset={reset} drag={drag} onDrag={setDrag} />
                </div>
              </div>
            ),
          },
        ]

  return (
    <>
    <div ref={work} className="flex h-[calc(100svh-3.5rem-1px)] min-h-[34rem] flex-col bg-paper"
      onKeyDown={(ev) => {
        if ((ev.target as HTMLElement).closest('input[type=text], input[type=search], textarea')) return
        if ((ev.ctrlKey || ev.metaKey) && /^[zy]$/i.test(ev.key)) { ev.preventDefault(); setHist((h) => (h ? (ev.key.toLowerCase() === 'y' || ev.shiftKey ? redo(h) : undo(h)) : h)) }
        if (project && picked !== undefined && (ev.key === 'Delete' || ev.key === 'Backspace') && ev.target === box.current) { edit(removed(project, picked)); setPicked(undefined) }
        // arrows move the picked prop as the view looks, [ and ] turn it: a step to undo a press
        const st = stage.current, pp = project && picked !== undefined ? project.props[picked] : undefined
        if (st && pp && project && picked !== undefined && !ev.ctrlKey && !ev.metaKey && !ev.altKey && !(ev.target as HTMLElement).closest('input, select, textarea, [role=tab], [role=slider]')) {
          const v = st.view, o = { ...shown.orbit, target: v.target, azimuth: v.azimuth, elevation: v.elevation, distance: shown.orbit.distance / v.zoom }
          const way = arrowWay(ev.key, o)
          if (way) {
            ev.preventDefault()
            const step = stepFor(o, ev.shiftKey), x = pp.at[0] + way[0] * step, z = pp.at[2] + way[1] * step
            edit(moved(project, picked, [x, heightAt(ground, x, z, pp.at[1]) + liftOn(ground, pp), z]))
          } else if (ev.key === '[' || ev.key === ']') {
            ev.preventDefault()
            edit(turned(project, picked, wrapTurn(pp.turn + (ev.key === ']' ? 1 : -1) * (ev.shiftKey ? 5 : 15))))
          }
        }
        if (ev.key === 'Escape') setPicked(undefined)
      }}>
      <div className="flex min-w-0 flex-none items-center gap-x-4 px-4 py-1.5 lg:py-2.5">
        <h1 ref={heading} tabIndex={-1} className="flex-none font-display text-2xl outline-none lg:text-3xl">Scene Creator</h1>
        <p className="min-w-0 flex-1 truncate text-sm text-ink-muted"><span role="status" data-testid="creator-next-status">{status}</span></p>
        {hist && (
          <div className="flex flex-none gap-1.5">
            <button type="button" onClick={() => setHist((h) => (h ? undo(h) : h))} disabled={!hist.past.length} title="Undo (Ctrl+Z)" data-testid="creator-next-undo" className="min-h-9 cursor-pointer rounded-full border border-rule bg-paper px-3 text-sm font-semibold hover:border-ink-faint disabled:cursor-not-allowed disabled:opacity-50">Undo</button>
            <button type="button" onClick={() => setHist((h) => (h ? redo(h) : h))} disabled={!hist.future.length} title="Redo (Ctrl+Shift+Z)" data-testid="creator-next-redo" className="min-h-9 cursor-pointer rounded-full border border-rule bg-paper px-3 text-sm font-semibold hover:border-ink-faint disabled:cursor-not-allowed disabled:opacity-50">Redo</button>
          </div>
        )}
      </div>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row lg:gap-3 lg:px-4 lg:pb-4">
        <div className="order-3 flex-none lg:order-1 lg:flex lg:flex-col lg:gap-2">
          <ModeBar mode={mode} setMode={setMode} base="creator-next" modes={MODES} label="Scene Creator modes" />
        </div>
        <section aria-label="Tools and settings" className="order-2 flex h-[38%] min-h-0 flex-none flex-col border-t border-rule bg-paper-sunk lg:h-auto lg:w-[22rem] lg:rounded-2xl lg:border">
          <div ref={panel} onScroll={scrolled} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
            {tabs.map((t) => (
              <div key={t.id} role="tabpanel" id={panelId('creator-next', t.id)} aria-labelledby={tabId('creator-next', t.id)} hidden={t.id !== mode}>
                <h2 className="mb-3 font-display text-xl max-lg:sr-only">{t.label}</h2>
                {t.content}
              </div>
            ))}
          </div>
        </section>
        <section aria-label="Scene" className="relative order-1 min-h-0 flex-1 overflow-hidden bg-black lg:order-3 lg:rounded-2xl lg:border lg:border-rule">
          {view}
        </section>
      </div>
    </div>
    {/* outside the workspace, so its keys (arrows move a picked prop) are not heard inside the dialogs */}
    <ScenePicker open={picking === 'scene'} onClose={() => setPicking(undefined)} scenes={PICK_SCENES} current={fromScene ?? ''} words={SCENE_WORDS} onPick={(id) => { openFrom(id); setPicking(undefined) }} />
    <ScenePicker open={picking === 'land'} onClose={() => setPicking(undefined)} scenes={PICK_LANDS} current={fromLand ?? ''} prefix="land" words={LAND_WORDS}
      onPick={(id) => { const o = openingLand(id); if (o) open(o); setPicking(undefined) }} />
    </>
  )
}
