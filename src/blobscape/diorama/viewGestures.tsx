import { useEffect, useRef } from 'react'
import { Chip, Field, Select } from '../../shared/ui.tsx'
import type { PixelStage } from '../../splat-engine/pixel/index.ts'

/**
 * How a visitor moves a `PixelStage`'s view, shared by the new Diorama and Scene Creator: the wheel and a trackpad's
 * pinch zoom in whole steps toward the cursor, two fingers pinch to zoom and slide the view, a drag turns it freely or
 * slides it (Shift or the right button does the other kind), and buttons turn in steps, zoom and put the view back.
 */

/** The steps of zoom, 1 as a scene starts. */
export const ZOOMS = [0.5, 0.75, 1, 1.5, 2, 3, 4]
/** A wheel's scroll for one step of zoom, the least time between two steps (ms), and how many times its size a trackpad pinch's scroll counts. */
export const WHEEL_STEP = 100, WHEEL_REST = 160, WHEEL_PINCH = 6
/** How much further apart (or nearer) two fingers come for one step of zoom. */
export const PINCH_STEP = 1.4
/** How far (CSS pixels, summed over the moves) a press may move and still be a tap. */
export const TAP_MOVE = 5

/** What a plain drag on the view does; Shift or the right button does the other. */
export type DragKind = 'turn' | 'pan'

type StageRef = { current: PixelStage | undefined }
type Point = { x: number; y: number }

export interface ViewGestures {
  /** A step of zoom, about a point of the page where one is given (the cursor, the middle of a pinch), else the picture's middle. */
  zoomBy: (way: 1 | -1, about?: Point) => void
  /** Moves the view by a drag of `dx`, `dy` CSS pixels: turns it or slides it as `drag` says, or the other way with `other`. */
  dragView: (dx: number, dy: number, other: boolean) => void
  /**
   * The fingers (and mouse) held on the view, for a page with pointer handling of its own: `down` says how many are
   * held now (two or more: a pinch has begun, and what the page was doing with the first should stop), `move` is true
   * when the move was a pinch's (zoomed and slid already), `up` says how many are left.
   */
  fingers: { down: (e: React.PointerEvent) => number; move: (e: React.PointerEvent) => boolean; up: (e: React.PointerEvent) => number; readonly count: number }
  /** Pointer handlers that do all of it: a drag moves the view, a tap that hardly moved calls `onTap`. */
  handlers: {
    onPointerDown: (e: React.PointerEvent) => void
    onPointerMove: (e: React.PointerEvent) => void
    onPointerUp: (e: React.PointerEvent) => void
    onPointerCancel: (e: React.PointerEvent) => void
  }
}

/**
 * Gestures on a view: `box` is the element the pointer handlers sit on (the wheel is heard there through a listener
 * that is not passive, so the page does not scroll under it), `zoom` is the page's zoom and `setZoom` sets it (the page
 * hands it to the stage).
 */
export function useViewGestures(stage: StageRef, box: { current: HTMLElement | null }, o: { zoom: number; setZoom: (z: number) => void; drag: DragKind; onTap?: (e: React.PointerEvent) => void }): ViewGestures {
  const fingers = useRef(new Map<number, Point>())
  const held = useRef({ moved: 0, other: false, apart: 0 })
  const opts = useRef(o)
  opts.current = o

  const zoomBy = (way: 1 | -1, about?: Point) => {
    const st = stage.current, z = st?.view.zoom ?? opts.current.zoom
    const next = ZOOMS[Math.max(0, Math.min(ZOOMS.length - 1, ZOOMS.reduce((best, x, i) => (Math.abs(x - z) < Math.abs(ZOOMS[best] - z) ? i : best), 0) + way))]
    if (about && st) st.zoomAbout(next, about.x, about.y)
    opts.current.setZoom(next)
  }
  const dragView = (dx: number, dy: number, other: boolean) => {
    const st = stage.current
    if (!st) return
    if ((opts.current.drag === 'pan') !== other) st.pan(dx, dy)
    else { const v = st.view; st.setView({ azimuth: (v.azimuth - dx * 0.4 + 360) % 360, elevation: Math.max(5, Math.min(85, v.elevation + dy * 0.3)) }) }
  }

  const twoOf = () => { const [a, b] = [...fingers.current.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, apart: Math.hypot(a.x - b.x, a.y - b.y) } }
  const down = (e: React.PointerEvent) => {
    if (!fingers.current.size) held.current = { moved: 0, other: e.shiftKey || e.button === 2, apart: 0 }
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (fingers.current.size === 2) { held.current.apart = twoOf().apart; held.current.moved = 99 }
    return fingers.current.size
  }
  const move = (e: React.PointerEvent) => {
    const st = stage.current
    if (!fingers.current.has(e.pointerId)) return false
    if (fingers.current.size < 2) { fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); return false }
    const before = twoOf()
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const now = twoOf()
    st?.pan(now.x - before.x, now.y - before.y)
    // zoom goes in whole steps: one each time the fingers have come that much further apart, or nearer
    const by = now.apart / Math.max(1, held.current.apart)
    if (by > PINCH_STEP) { zoomBy(1, now); held.current.apart = now.apart } else if (by < 1 / PINCH_STEP) { zoomBy(-1, now); held.current.apart = now.apart }
    return true
  }
  const up = (e: React.PointerEvent) => { fingers.current.delete(e.pointerId); return fingers.current.size }

  const handlers = {
    onPointerDown: (e: React.PointerEvent) => { down(e); e.currentTarget.setPointerCapture(e.pointerId) },
    onPointerMove: (e: React.PointerEvent) => {
      const was = fingers.current.get(e.pointerId)
      if (!was || !stage.current || move(e)) return
      const dx = e.clientX - was.x, dy = e.clientY - was.y
      held.current.moved += Math.abs(dx) + Math.abs(dy)
      dragView(dx, dy, held.current.other)
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (!fingers.current.delete(e.pointerId)) return
      if (!fingers.current.size && held.current.moved < TAP_MOVE) opts.current.onTap?.(e)
    },
    onPointerCancel: (e: React.PointerEvent) => { fingers.current.delete(e.pointerId) },
  }

  const zoomRef = useRef(zoomBy)
  zoomRef.current = zoomBy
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
  }, [box])

  return { zoomBy, dragView, fingers: { down, move, up, get count() { return fingers.current.size } }, handlers }
}

/** Reset view, on the picture at its bottom right. */
export function ResetViewButton({ onClick, testId }: { onClick: () => void; testId?: string }) {
  return (
    <button type="button" onPointerDown={(e) => e.stopPropagation()} onClick={onClick} className="absolute right-3 bottom-3 z-10 cursor-pointer rounded-full bg-paper/85 px-3 py-1 text-xs text-ink shadow hover:bg-paper max-sm:right-2 max-sm:bottom-2" data-testid={testId}>Reset view</button>
  )
}

/** The buttons that move the view (turn in steps, zoom, reset), the Dragging choice and a line on the gestures. */
export function ViewButtons({ stage, zoomBy, reset, drag, onDrag }: { stage: StageRef; zoomBy: (way: 1 | -1) => void; reset: () => void; drag: DragKind; onDrag: (d: DragKind) => void }) {
  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap gap-1.5">
        <Chip small onClick={() => stage.current?.turn(-1)}>Turn left</Chip>
        <Chip small onClick={() => stage.current?.turn(1)}>Turn right</Chip>
        <Chip small onClick={() => zoomBy(-1)}>Zoom out</Chip>
        <Chip small onClick={() => zoomBy(1)}>Zoom in</Chip>
        <Chip small onClick={reset}>Reset</Chip>
      </div>
      <Field label="Dragging">
        <Select value={drag} onChange={(v) => onDrag(v as DragKind)} options={[{ id: 'turn', label: 'Turns it freely' }, { id: 'pan', label: 'Slides the view' }]} />
      </Field>
      <p className="text-xs text-ink-faint">Zooming goes toward the cursor or the pinch; Reset view on the picture puts it back. Two fingers pinch to zoom and slide the view; with a mouse, the wheel zooms and Shift or the right button does the other kind of drag. Fine detail shimmers while the view turns freely: sliding it and turning in steps hold still.</p>
    </div>
  )
}
