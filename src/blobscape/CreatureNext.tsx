import { byStrength, deviceStarts } from '../shared/device.ts'
import { useEffect, useMemo, useRef, useState } from 'react'
import { PHONE_STEPPED, overPhone } from './diorama/phoneBudget.ts'
import { LoadingMark } from '../shared/BlobLoader.tsx'
import { Button, Field, Select, Slider, Toggle } from '../shared/ui.tsx'
import { ResetViewButton, useViewGestures, ViewButtons, type DragKind } from './diorama/viewGestures.tsx'
import { TAB_SECTIONS, Workbench } from '../shared/Workbench.tsx'
import { Crumbs, useFocusHeading } from './Shell.tsx'
import { href } from './routes.ts'
import { Swing } from '../splat-engine/swing.ts'
import type { Skeleton } from '../splat-engine/rig.ts'
import { PIXEL_STYLES, PixelStage, pixelStyleSettings, pixelView, settingFromText, settingText, styleWith, type PixelPlayer, type PixelScene, type PixelStyleValues, type Vec3 } from '../splat-engine/pixel/index.ts'
import { DEFAULT, ENTRIES, MAX_SEED, STILL, fromSpecies, monsterSpecies, newSeed, type CreatureCutJob, type Entry } from './creature/nextEntries.ts'
import { PIXEL_SIZES, PixelStyleControls, calmScreen, paletteAsked, paletteColors, startingStyle } from './styles/PixelStyleControls.tsx'

/**
 * Splat Creatures on the pixel renderer (`?engine=new`): the same creatures, cut into hard surfels that bend with all
 * four of their bones, stretch between them and take their morphs (pixel/creature.ts `cutPixelCreature`), drawn by a
 * `PixelStage` in any of its styles. The page on the blob engine (Creature.tsx) is still the default; this one has no
 * sprite sheets, files, lit-up bones or dragon's breath show yet.
 */

declare global {
  interface Window { __creatureNext?: { ready: boolean; stage: PixelStage; surfels: number; bones: string[]; draw(t?: number): void; read(): Uint8Array; creatures: string[]; show(id: string, look?: string): void; move(name: string): void; moves(): string[]; detail(i: number): void; weights?: (w: number[]) => void } }
}

/** The entry an address asks for: one of the list, or a monster from its seed (`?creature=monster&seed=123`). */
function entryOf(params: URLSearchParams): Entry {
  const id = params.get('creature')
  if (id === 'monster') {
    const seed = Number(params.get('seed'))
    return fromSpecies(monsterSpecies(Number.isInteger(seed) && seed >= 1 && seed <= MAX_SEED ? seed : newSeed()))
  }
  return ENTRIES.find((e) => e.id === id) ?? ENTRIES.find((e) => e.id === DEFAULT)!
}

export function CreatureNext() {
  const h1 = useFocusHeading()
  const params = useMemo(() => new URLSearchParams(typeof location === 'undefined' ? '' : location.search), [])
  const calm = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches, [])
  const coarse = useMemo(() => typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches, [])
  const offscreen = params.get('offscreen') === '1'
  const [entry, setEntry] = useState<Entry>(() => entryOf(params))
  const [look, setLook] = useState(() => entry.looks.find((l) => l.id === params.get('look'))?.id ?? entry.looks[0].id)
  // a phone starts on the lightest cut
  const [stepped, setStepped] = useState(false)
  // where this device opens: its detail, pixel size and block size (shared/device.ts)
  const starts = useMemo(deviceStarts, [])
  const startOf = (e: Entry) => byStrength(starts.detail, { high: e.details[e.details.length - 1].value, mid: e.start, low: e.details[0].value })
  const [detail, setDetail] = useState(() => startOf(entry))
  const moves = useMemo(() => entry.moves(look), [entry, look])
  const [move, setMove] = useState(() => moves.find((m) => m.name === params.get('move'))?.name ?? moves[0]?.name ?? STILL)
  const [speed, setSpeed] = useState(1)
  const [loose, setLoose] = useState(true)
  // a still pufferfish's morphs, set by hand
  const [still, setStill] = useState<number[]>([0, 0, 0, 0])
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
  const [cut, setCut] = useState<{ scene: PixelScene; entry: Entry } | undefined>()
  const [failed, setFailed] = useState<string>()
  const [note, setNote] = useState('')
  const [picked, setPicked] = useState('')

  const canvas = useRef<HTMLCanvasElement>(null)
  const box = useRef<HTMLDivElement>(null)
  const stage = useRef<PixelStage | undefined>(undefined)

  // the address follows what is picked
  useEffect(() => {
    const url = new URL(location.href), put = (k: string, v: string | undefined) => { if (v) url.searchParams.set(k, v); else url.searchParams.delete(k) }
    put('creature', entry.id === DEFAULT ? undefined : entry.id); put('seed', entry.seed ? String(entry.seed) : undefined)
    put('look', look === entry.looks[0].id ? undefined : look); put('move', move === moves[0]?.name ? undefined : move)
    put('style', styleId === PIXEL_STYLES[0].id ? undefined : styleId); put('palette', theme === 'none' ? undefined : theme)
    for (const k of [...url.searchParams.keys()]) if (k.startsWith('look.') || k.startsWith('light.')) url.searchParams.delete(k)
    const mine = styleValues[styleId] ?? {}
    for (const s of pixelStyleSettings(startingStyle(styleId))) if (mine[s.at] !== undefined) url.searchParams.set(s.at, settingText(s, mine[s.at]))
    history.replaceState(null, '', url)
  }, [entry, look, move, moves, styleId, theme, styleValues])

  // the stage
  useEffect(() => {
    let st: PixelStage
    try { st = stage.current = new PixelStage(canvas.current!) } catch (e) { setFailed((e as Error).message); return }
    st.onFrame = (info) => setNote(`${info.surfels.toLocaleString('en-US')} surfels, art ${info.art[0] - 2} × ${info.art[1] - 2}${info.fps ? `, ${info.fps.toFixed(0)} frames a second` : ''}`)
    st.onError = (message) => setFailed(message)
    const seen = new ResizeObserver(() => st.invalidate())
    seen.observe(box.current!)
    return () => { seen.disconnect(); st.dispose(); stage.current = undefined; delete window.__creatureNext }
  }, [])

  // The cut takes a few seconds at Fine detail: it is made in a worker (creature/pixelCreature.worker.ts), the waiting
  // mark moving and the status line counting meanwhile; the newest job's answer is the one kept
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    setCutting(true)
    setSeconds(0)
    const worker = new Worker(new URL('./creature/pixelCreature.worker.ts', import.meta.url), { type: 'module' })
    const job: CreatureCutJob = { id: 0, creature: entry.seed ? 'monster' : entry.id, seed: entry.seed, detail, look }
    const began = performance.now()
    const clock = setInterval(() => setSeconds(Math.round((performance.now() - began) / 1000)), 1000)
    const stop = () => { clearInterval(clock); setCutting(false) }
    worker.onerror = (e) => { stop(); setFailed(`the cut stopped (${e.message || 'no reason given'}). This device may not have the memory for this detail: try a lower one`) }
    worker.onmessage = (ev: MessageEvent<{ id: number; scene: PixelScene } | { id: number; error: string }>) => {
      const m = ev.data
      stop()
      if ('error' in m) { setFailed(m.error); return }
      // more discs than a phone is handed (diorama/phoneBudget.ts): never sent to the card, the next detail down is cut
      const at = entry.details.findIndex((d) => d.value === detail)
      if (coarse && overPhone(m.scene.count) && at > 0) { setStepped(true); setDetail(entry.details[at - 1].value); return }
      setCut({ scene: m.scene, entry })
      setFailed(undefined)
    }
    worker.postMessage(job)
    return () => { clearInterval(clock); worker.terminate() }
  }, [entry, detail, look])

  // what plays the cut: the move picked, the loose parts swinging after it, the morphs it keys
  const live = useRef({ move, speed, loose, still, moves })
  live.current = { move, speed, loose, still, moves }
  const framed = useRef<Entry | undefined>(undefined)
  useEffect(() => {
    const st = stage.current
    // a creature picked a moment ago has moves for bones the cut on show has not: wait for its own cut
    if (!st || !cut || cut.entry !== entry) return
    const play = moves.find((m) => m.name === move)
    let swing: Swing | undefined, swingOf: Skeleton | undefined, last = NaN
    const seconds = play ? play.seconds / speed : 1
    const player: PixelPlayer = {
      loop: seconds,
      sky: [[0.78, 0.85, 0.93], [0.95, 0.93, 0.89]],
      view: pixelView(cut.entry.view),
      pose: (sk, t) => {
        if (!play) { sk.reset(); return }
        play.pose(sk, (t * speed) % play.seconds)
        // tails, ears and cloaks swing after the body (swing.ts), on the move's own clock
        const spec = live.current.loose && !calm ? cut.entry.swing : undefined
        if (spec) {
          if (swingOf !== sk) { swing = new Swing(sk, spec); swingOf = sk }
          const dt = Number.isFinite(last) ? (t >= last ? t - last : t + seconds - last) : 0
          swing!.update(sk, Math.min(0.1, dt))
        }
        last = t
      },
      morphs: cut.scene.morphs ? (t) => (play?.morphs ? play.morphs((t * speed) % play.seconds) : live.current.still) : undefined,
    }
    const fresh = framed.current !== cut.entry
    try { st.setScene(cut.scene, player, !fresh) } catch (e) { setFailed((e as Error).message); return }
    if (fresh) { framed.current = cut.entry; setZoom(1) }
    if (offscreen) st.frame(0)
    window.__creatureNext = {
      ready: true, stage: st, surfels: cut.scene.count, bones: cut.scene.bones.map((b) => b.name), draw: (t) => st.frame(t ?? 0), read: () => st.read(),
      creatures: ENTRIES.map((e) => e.id), show: (id, l) => { const e = ENTRIES.find((x) => x.id === id); if (e) pick(e, l) },
      move: (name) => setMove(name), moves: () => moves.map((m) => m.name), detail: (i) => setDetail(entry.details[Math.min(i, entry.details.length - 1)].value),
      weights: (w) => setStill(w),
    }
  }, [cut, entry, move, speed, loose, calm, offscreen, moves]) // eslint-disable-line react-hooks/exhaustive-deps
  // a still pufferfish's sliders redraw it
  useEffect(() => { if (offscreen) stage.current?.frame(stage.current.time); else stage.current?.invalidate() }, [still, offscreen])

  // the style and the finish: settings on the stage
  const plain = startingStyle(styleId), mine = styleValues[styleId]
  const style = useMemo(() => styleWith(plain, mine), [plain, mine])
  useEffect(() => {
    const st = stage.current
    if (!st) return
    st.setStyle(style)
    st.setLook(motion ? { size, hold: motion } : { size })
    if (calm) st.setLook({ hold: 0, screen: calmScreen(style) })
    if (offscreen && cut) st.frame(st.time)
  }, [style, size, motion, cut]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { stage.current?.setPalette(paletteColors(theme), themeBy) }, [theme, themeBy])
  useEffect(() => { stage.current?.setView({ zoom }) }, [zoom, cut])
  useEffect(() => { if (!offscreen) { if (playing) stage.current?.play(); else stage.current?.pause() } }, [playing, cut, offscreen])

  const pick = (e: Entry, l?: string) => {
    setEntry(e)
    setLook(e.looks.find((x) => x.id === l)?.id ?? e.looks[0].id)
    const ms = e.moves(e.looks[0].id)
    setMove(ms[0]?.name ?? STILL)
    // the detail kept nearest the one on show (by ratio)
    setDetail((d) => (e.details.some((x) => x.value === d) ? d : startOf(e)))
    setPicked('')
  }

  const reset = () => { const o = entry.view; stage.current?.setView({ target: [...o.target] as Vec3, azimuth: o.azimuth, elevation: o.elevation }); setZoom(1) }
  // a tap names the bone under it (the one its surfel leans on most)
  const { zoomBy, handlers } = useViewGestures(stage, box, {
    zoom, setZoom, drag,
    onTap: (e) => { const hit = stage.current?.pick(e.clientX, e.clientY), b = hit && cut?.scene.bones[hit.bone]; setPicked(b && b.name !== 'floor' ? `That is the ${b.name.replace(/[._]/g, ' ')} bone.` : '') },
  })

  const play = moves.find((m) => m.name === move)
  const waiting = cutting || !cut
  return (
    <div className="pb-4">
      <Crumbs here="Splat Creatures" parent={{ label: 'Experiments', href: href({ page: 'experiments' }) }} />
      <header className="flex flex-wrap items-end justify-between gap-x-8 gap-y-2 pt-4 pb-6">
        <h1 ref={h1} tabIndex={-1} className="font-display text-4xl outline-none sm:text-5xl">Splat Creatures</h1>
        <p className="max-w-xl text-lg text-ink-muted">
          Creatures made of blobs, drawn as sharp pixel art while they move: every blob is a hard disc that bends with its
          bones and stretches between them. This is the new renderer, still being built; the page you know is{' '}
          <a href="/experiments/creature/" className="underline decoration-rule underline-offset-2 hover:text-accent">here</a>.
        </p>
      </header>
      <Workbench
        viewLabel="The creature"
        view={
          <div ref={box} data-testid="creature-next-view" className="absolute inset-0 touch-none overflow-hidden bg-black" style={{ cursor: 'grab' }} {...handlers} onContextMenu={(e) => e.preventDefault()}>
            <canvas ref={canvas} className="absolute block max-w-none" style={{ imageRendering: 'pixelated' }} role="img"
              aria-label={`A ${entry.name}${play ? `, ${play.label.toLowerCase()}` : ', standing still'}. Drag to turn it, scroll or pinch to zoom.`} />
            <ResetViewButton onClick={reset} testId="creature-next-reset" />
            {failed && <p role="alert" className="absolute inset-x-3 top-3 rounded-lg bg-paper/90 px-3 py-2 text-sm text-ink" data-testid="creature-next-failed">Could not draw the creature: {failed}. <button type="button" className="underline" onClick={() => location.reload()}>Load the page again</button></p>}
            {waiting && !failed && <LoadingMark testid="creature-next-loading" />}
          </div>
        }
        status={<span role="status" data-testid="creature-next-status">{failed ? `Could not draw: ${failed}` : waiting ? `Making the ${entry.name}…${seconds ? ` ${seconds} s` : ''}` : picked || note || (cut ? `${cut.scene.count.toLocaleString('en-US')} surfels` : '')}</span>}
        tabsLabel="Options"
        tabs={[
          {
            id: 'creature', label: 'Creature', content: (
              <div className={TAB_SECTIONS}>
                <div className="grid gap-3">
                  <Field label="Creature">
                    <Select testId="creature-next-type" value={entry.seed ? 'monster' : entry.id} onChange={(id) => pick(id === 'monster' ? fromSpecies(monsterSpecies(newSeed())) : ENTRIES.find((e) => e.id === id)!)}
                      options={[...ENTRIES.map((e) => ({ id: e.id, label: e.name[0].toUpperCase() + e.name.slice(1) })), { id: 'monster', label: 'Monster' }]} />
                  </Field>
                  {entry.seed
                    ? <div><Button small onClick={() => pick(fromSpecies(monsterSpecies(newSeed())))} data-testid="creature-next-monster">Generate a new monster</Button></div>
                    : entry.looks.length > 1 && (
                      <Field label="Look">
                        <Select testId="creature-next-look" value={look} onChange={(id) => { setLook(id); const ms = entry.moves(id); if (!ms.some((m) => m.name === move)) setMove(ms[0]?.name ?? STILL) }} options={entry.looks.map((l) => ({ id: l.id, label: l.label }))} />
                      </Field>
                    )}
                  <p className="text-xs leading-relaxed text-ink-faint">{entry.blurb}</p>
                </div>
                <Field label="Detail">
                  <Select testId="creature-next-detail" value={String(detail)} onChange={(v) => { setStepped(false); setDetail(Number(v)) }} options={entry.details.map((d) => ({ id: String(d.value), label: d.label }))} />
                  {stepped && <p className="mt-1.5 text-xs text-ink-faint" data-testid="creature-next-detail-held">{PHONE_STEPPED}</p>}
                </Field>
              </div>
            ),
          },
          {
            id: 'move', label: 'Movement', content: (
              <div className={TAB_SECTIONS}>
                <Field label="Move">
                  <Select testId="creature-next-move" value={move} onChange={setMove} options={[...moves.map((m) => ({ id: m.name, label: m.label })), { id: STILL, label: 'Still' }]} />
                </Field>
                <Slider label="Speed" value={speed} min={0.1} max={2} step={0.05} onChange={setSpeed} format={(v) => `×${v.toFixed(2)}`} />
                {entry.swing && (
                  <div className="grid gap-1.5">
                    <Toggle label={`Swing the ${entry.swing.parts} as it moves`} checked={loose && !calm} onChange={setLoose} disabled={calm} />
                    {calm && <p className="text-xs text-ink-faint">Your device asks for less motion, so nothing swings.</p>}
                  </div>
                )}
                {entry.id === 'puffer' && move === STILL && (
                  <div className="grid gap-2" data-testid="creature-next-morphs">
                    {['Puff', 'Spikes', 'Tail left', 'Tail right'].map((name, k) => (
                      <Slider key={name} label={name} value={still[k]} min={0} max={1} step={0.05} onChange={(v) => setStill(still.map((x, j) => (j === k ? v : x)))} format={(v) => `${Math.round(v * 100)}%`} />
                    ))}
                  </div>
                )}
              </div>
            ),
          },
          {
            id: 'style', label: 'Style', content: (
              <div className={TAB_SECTIONS}>
                <PixelStyleControls prefix="creature-next" styleId={styleId} onStyle={setStyleId} values={styleValues} onValues={setStyleValues} size={size} onSize={setSize}
                  palette={theme} onPalette={setTheme} strength={themeBy} onStrength={setThemeBy} motion={motion} onMotion={setMotion} calm={calm} />
              </div>
            ),
          },
          {
            id: 'view', label: 'View', content: (
              <div className={TAB_SECTIONS}>
                <ViewButtons stage={stage} zoomBy={zoomBy} reset={reset} drag={drag} onDrag={setDrag} />
                <Toggle label="Play" checked={playing} onChange={setPlaying} />
                <p className="text-xs leading-relaxed text-ink-faint">
                  Not here yet, still on the page you know: sprite sheets, saving and opening files, lighting up a bone and
                  the blobs it moves, and the dragon's breath setting its floor alight.
                </p>
              </div>
            ),
          },
        ]}
      />
    </div>
  )
}
