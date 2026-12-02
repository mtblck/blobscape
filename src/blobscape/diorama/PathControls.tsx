import { useEffect, useState } from 'react'
import { Button, Chip, Slider } from '../../shared/ui.tsx'
import type { PixelStage, Vec3 } from '../../splat-engine/pixel/index.ts'
import type { Orbit } from '../../splat-core/orbit.ts'
import { MAX_STOPS, pathAt, pathSeconds } from '../cameraPath.ts'

/**
 * A camera path on the new pixel renderer's pages (Diorama and Scene Creator): views kept as stops, flown through
 * smoothly (cameraPath.ts), played on the page and handed to the page to export. The stage's view is a zoom on an
 * orthographic camera; a stop keeps it as a distance from `distance`, the scene's own starting distance, so a zoom on
 * the path feels even. The page does the export itself (`onExport`, through exportNext.ts `flightOf`), since how it
 * holds the scene and shows progress is its own.
 */
export function PathControls({ stage, distance, ready, busy, resetKey, prefix, onExport }: {
  /** The stage now (it may not be made yet). */
  stage: () => PixelStage | undefined
  /** The distance a zoom of 1 stands for. */
  distance: number
  /** Whether a scene is on show to take views of. */
  ready: boolean
  /** An export is running. */
  busy: boolean
  /** The stops are cleared whenever this changes (another scene). */
  resetKey: unknown
  /** The start of each control's test id. */
  prefix: string
  /** Export the flight: `seconds` long, `view(u)` setting the stage's view for `u` of the way along. */
  onExport: (seconds: number, view: (u: number) => void) => void
}) {
  const [stops, setStops] = useState<Orbit[]>([])
  const [leg, setLeg] = useState(3)
  const [flying, setFlying] = useState(false)
  const seconds = pathSeconds(stops.length, leg)
  const orbitNow = (): Orbit | undefined => {
    const v = stage()?.view
    return v && { target: [...v.target] as Vec3, azimuth: v.azimuth, elevation: v.elevation, distance: distance / v.zoom }
  }
  const show = (o: Orbit) => stage()?.setView({ target: [...o.target] as Vec3, azimuth: o.azimuth, elevation: o.elevation, zoom: distance / o.distance })
  useEffect(() => { setStops([]); setFlying(false) }, [resetKey])
  useEffect(() => {
    if (!flying || stops.length < 2) return
    const start = performance.now()
    let raf = 0
    const tick = () => {
      const u = (performance.now() - start) / 1000 / seconds
      show(pathAt(stops, Math.min(1, u)))
      if (u >= 1) { setFlying(false); return }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [flying, stops, seconds])
  return (
    <div className="grid gap-2" data-testid={`${prefix}-path`}>
      <h2 className="text-sm font-semibold text-ink">Camera path</h2>
      <p className="text-xs text-ink-faint">Keep views as stops; the camera flies smoothly from one to the next while the scene plays.</p>
      {stops.length > 0 && (
        <ol className="flex flex-wrap gap-1.5" data-testid={`${prefix}-stops`}>
          {stops.map((o, i) => (
            <li key={i} className="flex items-center gap-1">
              <Chip small onClick={() => { setFlying(false); show(o) }}>Stop {i + 1}</Chip>
              <Button small aria-label={`Remove stop ${i + 1}`} title={`Remove stop ${i + 1}`} disabled={busy} onClick={() => setStops((all) => all.filter((_, k) => k !== i))}>×</Button>
            </li>
          ))}
        </ol>
      )}
      <div className="flex flex-wrap gap-2">
        <Button small disabled={stops.length >= MAX_STOPS || busy || !ready} onClick={() => { const o = orbitNow(); if (o) setStops((all) => [...all, o]) }} data-testid={`${prefix}-add-stop`}>Add this view</Button>
        <Button small disabled={stops.length < 2 || busy} onClick={() => setFlying((f) => !f)} data-testid={`${prefix}-play-path`}>{flying ? 'Stop' : 'Play the path'}</Button>
        <Button small disabled={stops.length < 2 || busy || !ready} onClick={() => { setFlying(false); onExport(seconds, (u) => show(pathAt(stops, u))) }} data-testid={`${prefix}-save-path`}>Export the path</Button>
      </div>
      {stops.length >= 2 && <Slider label="Between stops" value={leg} min={1} max={8} step={0.5} format={(v) => `${v} s`} hint={`The whole path takes ${seconds} seconds.`} onChange={setLeg} />}
    </div>
  )
}
