import { LOOP_SIZE, LOOPS, loopSrc } from './loops.ts'

/**
 * One recorded loop; anyone who asks for less motion gets its first frame, and `still` always shows that frame (the
 * scene picker's cards, too heavy as dozens of loops). Pixel art's loops (at most `LOOP_SIZE` wide) are scaled up
 * with no smoothing; a loop recorded wider is a style other than pixel art, drawn smoothly.
 */
export function Loop({ id, still = false }: { id: string; still?: boolean }) {
  return (
    <picture>
      {!still && <source media="(prefers-reduced-motion: reduce)" srcSet={loopSrc(id, true)} />}
      <img
        src={loopSrc(id, still)}
        alt=""
        width={LOOP_SIZE.width}
        height={LOOP_SIZE.height}
        loading="lazy"
        decoding="async"
        onLoad={(e) => { if (e.currentTarget.naturalWidth > LOOP_SIZE.width) e.currentTarget.style.imageRendering = 'auto' }}
        className="block aspect-[410/307] h-auto w-full case rounded-xl bg-paper ring-1 ring-rule [image-rendering:pixelated]"
      />
    </picture>
  )
}

const NAME = 'font-display text-lg text-ink no-underline after:absolute after:inset-0 after:rounded-2xl hover:text-accent focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent'

/** Some scenes as recorded loops, each a link to Diorama with that scene (the engine page). `ids` picks them, in that order. */
export function Gallery({ ids, testId }: { ids: readonly string[]; testId?: string }) {
  const loops = ids.map((id) => LOOPS.find((l) => l.id === id)!).filter(Boolean)
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3" data-testid={testId}>
      {loops.map((l) => (
        <li key={l.id} className="relative flex flex-col gap-2 rounded-2xl border border-rule bg-paper p-2.5 transition-colors hover:border-ink-faint">
          <Loop id={l.id} />
          <a href={`/experiments/diorama/${l.id === LOOPS[0].id ? '' : `?scene=${l.id}`}`} className={`${NAME} px-1`}>{l.label}</a>
        </li>
      ))}
    </ul>
  )
}
