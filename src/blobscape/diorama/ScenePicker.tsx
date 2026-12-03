import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Loop } from './Gallery.tsx'
import { matching, type Pickable } from './pick.ts'

/**
 * A scene in the picker: `loop` is false for one with no recorded loop (a file the visitor opened); `picture` is a card
 * picture of its own (a land's, 4:3) in place of the scene's still.
 */
export type PickerScene = Pickable & { loop?: boolean; picture?: string }

/** What the picker calls what it lists, so one picker serves scenes and lands. */
export interface PickerWords {
  /** Its heading. */
  title: string
  /** One of them and several, as words in a sentence. */
  one: string
  many: string
  /** Said on the card that is open now. */
  current: string
}
const SCENE_WORDS: PickerWords = { title: 'Select a scene', one: 'scene', many: 'scenes', current: 'Playing now' }
const upper = (s: string) => s[0].toUpperCase() + s.slice(1)

/** Cards drawn at first, and added each time the end of the list nears the screen. */
const BATCH = 12

/**
 * Every scene as a card with its recorded loop, in a large modal (the whole screen on a phone)
 * with a search box that stays put above the list (focused as it opens, except on a touchscreen,
 * where the keyboard would cover the cards). The keyboard stays in the search box: typing
 * narrows the list, the up and down arrows move through it and Enter opens the scene marked. Cards
 * are added as the list is scrolled, and a card's loop is only fetched as it nears the screen, so
 * a long list costs no more to open than a short one.
 */
export function ScenePicker({ open, onClose, scenes, current, onPick, words = SCENE_WORDS, prefix = 'scene' }: {
  open: boolean; onClose: () => void; scenes: readonly PickerScene[]; current: string; onPick: (id: string) => void
  /** What it lists, in words (scenes at first). */
  words?: PickerWords
  /** Starts its element ids and test ids, so two pickers can be on one page ('scene' at first: `scene-picker`, `scene-search`). */
  prefix?: string
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const more = useRef<HTMLDivElement>(null)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(current)
  const [count, setCount] = useState(BATCH)
  const found = useMemo(() => matching(scenes, query), [scenes, query])
  const at = Math.max(0, found.findIndex((s) => s.id === active))
  const shown = found.slice(0, Math.max(count, at + 1))

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      // opens on the scene that is playing, with the search box ready to type in
      setQuery('')
      setActive(current)
      setCount(BATCH * Math.ceil((scenes.findIndex((s) => s.id === current) + 2) / BATCH))
      d.showModal()
      // on a touchscreen the search waits for a tap, or the keyboard would come up over half the cards
      if (!window.matchMedia('(pointer: coarse)').matches) search.current?.focus()
    }
    if (!open && d.open) d.close()
    // only opening and closing: the scene playing is read as it opens
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  // the card marked stays in sight as the arrows move it (and as the picker opens on the playing scene). Only then:
  // run again as more cards came in, it scrolled the list back up to the marked card every time a batch was added.
  useEffect(() => {
    if (open) list.current?.querySelector(`[data-scene="${CSS.escape(active)}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  // more cards as the end of the list nears the screen
  const all = shown.length >= found.length
  useEffect(() => {
    const end = more.current
    if (!open || all || !end || typeof IntersectionObserver === 'undefined') return
    const seen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setCount((c) => c + BATCH) }, { root: list.current, rootMargin: '600px' })
    seen.observe(end)
    return () => seen.disconnect()
  }, [open, all, shown.length])

  const pick = (id: string) => { onPick(id); onClose() }
  const move = (by: number) => { if (found.length) setActive(found[Math.min(found.length - 1, Math.max(0, at + by))].id) }
  const marked = found[at]
  /** The search box's keys, and the list's when it is tabbed to: the arrows move the mark, Enter opens it. */
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1) }
    else if (e.key === 'Enter' && marked) { e.preventDefault(); pick(marked.id) }
  }

  return (
    <dialog
      ref={ref}
      aria-labelledby={`${prefix}-picker-title`}
      data-testid={`${prefix}-picker`}
      onClose={onClose}
      // a click on the dimmed page behind closes it: the dialog itself is the only thing a click there lands on
      onClick={(e) => { if (e.target === ref.current) onClose() }}
      className="m-auto h-[min(100%-2rem,56rem)] max-h-none w-[min(100%-2rem,72rem)] max-w-none overflow-hidden rounded-2xl border border-rule bg-paper p-0 text-ink shadow-2xl backdrop:bg-black/60 max-sm:h-full max-sm:w-full max-sm:rounded-none max-sm:border-0"
    >
      {open && (
        <div className="flex h-full flex-col">
          <header className="flex-none border-b border-rule p-3 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 id={`${prefix}-picker-title`} className="font-display text-2xl leading-tight sm:text-3xl">{words.title}</h2>
              <button type="button" onClick={onClose} aria-label={`Close the ${words.one} list`} className="grid size-9 flex-none cursor-pointer place-items-center rounded-full border border-rule text-ink hover:bg-paper-sunk">
                <svg aria-hidden viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
            <div className="relative mt-3">
              <svg aria-hidden viewBox="0 0 24 24" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
              <input
                ref={search}
                type="search"
                role="combobox"
                aria-label={`Search the ${words.many}`}
                aria-expanded="true"
                aria-controls={`${prefix}-picker-list`}
                aria-activedescendant={marked ? `${prefix}-option-${marked.id}` : undefined}
                aria-autocomplete="list"
                autoComplete="off"
                enterKeyHint="go"
                placeholder={`Search the ${words.many}`}
                value={query}
                data-testid={`${prefix}-search`}
                onChange={(e) => { setQuery(e.target.value); const first = matching(scenes, e.target.value)[0]; if (first) setActive(first.id); list.current?.scrollTo({ top: 0 }) }}
                onKeyDown={keys}
                className="w-full rounded-lg border border-ink-faint/50 bg-paper py-2.5 pr-3 pl-9 text-base text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
              />
            </div>
            <p role="status" className="mt-2 text-xs text-ink-muted" data-testid={`${prefix}-count`}>
              {found.length === 0 ? `No ${words.one} matches “${query.trim()}”.` : query.trim() ? `${found.length} of ${scenes.length} ${words.many}` : `${scenes.length} ${words.many}`}
              <span className="max-sm:hidden">{found.length > 0 && '. Arrow keys move through them, Enter opens one.'}</span>
            </p>
          </header>
          {/* it scrolls, so the keyboard must be able to reach it; there it takes the same keys as the search box */}
          <div ref={list} tabIndex={0} role="group" aria-label={`${upper(words.many)}, scrolling`} onKeyDown={keys} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent sm:p-5">
            <div id={`${prefix}-picker-list`} role="listbox" aria-label={upper(words.many)} className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4">
              {shown.map((s) => {
                const playing = s.id === current, on = marked?.id === s.id
                return (
                  <div
                    key={s.id}
                    id={`${prefix}-option-${s.id}`}
                    role="option"
                    aria-selected={playing}
                    data-scene={s.id}
                    data-marked={on || undefined}
                    onClick={() => pick(s.id)}
                    className={`relative flex scroll-m-3 cursor-pointer flex-col gap-2 rounded-2xl border bg-paper p-2.5 transition-colors hover:border-ink-faint ${playing ? 'border-accent bg-accent/10' : 'border-rule'} ${on ? 'outline-2 outline-offset-2 outline-accent' : ''}`}
                  >
                    {s.loop === false
                      ? <div className="case grid aspect-[410/307] w-full place-items-center rounded-xl bg-paper p-3 text-center text-sm text-ink-muted ring-1 ring-rule">Opened from a file</div>
                      : s.picture
                        ? <img src={s.picture} alt="" width={320} height={240} loading="lazy" decoding="async" className="case block aspect-[4/3] h-auto w-full rounded-xl bg-paper object-cover ring-1 ring-rule [image-rendering:pixelated]" />
                        : <Loop id={s.id} still />}
                    <span className="flex flex-wrap items-baseline justify-between gap-x-2 px-1">
                      <span className="font-display text-lg leading-tight text-ink">{s.label}</span>
                      {playing && <span className="text-xs font-medium text-accent-ink">{words.current}</span>}
                    </span>
                  </div>
                )
              })}
            </div>
            {!all && <div ref={more} aria-hidden className="h-px" />}
          </div>
        </div>
      )}
    </dialog>
  )
}
