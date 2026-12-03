import { CREATURES } from './fromScenes.ts'
import { MAX_SEED, monsterSpecies, newSeed } from '../../splat-engine/zoo/monster.ts'
import type { Species } from '../../splat-engine/zoo/index.ts'
import type { SwingSpec } from '../../splat-engine/swing.ts'
import type { Skeleton } from '../../splat-engine/rig.ts'
import type { Orbit } from '../../splat-core/orbit.ts'
import { PUFFER_MOVES, makePuffer, pufferMorphs, tailWeights } from '../../splat-engine/puffer.ts'
import { cutPixelCreature, type PixelCreature, type PixelScene } from '../../splat-engine/pixel/index.ts'

/**
 * The creatures Splat Creatures lists on the pixel renderer (CreatureNext.tsx), apart from the page so the cut worker
 * (`pixelCreature.worker.ts`) can make them too, and how one is cut.
 */

/** One of a creature's moves as this page plays it: a pose from the time, and its morphs' weights where it has any. */
export interface Play { name: string; label: string; seconds: number; pose(sk: Skeleton, t: number): void; morphs?(t: number): number[] }
/** A creature the page lists: a zoo species, a monster or the pufferfish (whose moves are morphs). */
export interface Entry { id: string; name: string; blurb: string; looks: { id: string; label: string }[]; details: { value: number; label: string }[]; start: number; make(detail: number, look: string): PixelCreature; moves(look: string): Play[]; view: Orbit; swing?: SwingSpec; seed?: number }

const kilo = (n: number) => (n >= 1000 ? `${n / 1000}k` : String(n))

/** A zoo species (or a monster) as an entry. */
export function fromSpecies(sp: Species): Entry {
  return {
    id: sp.seed ? 'monster' : sp.id, name: sp.name, blurb: sp.blurb, looks: sp.looks, seed: sp.seed, swing: sp.swing, view: sp.view,
    details: sp.detail.map((n) => ({ value: n, label: `${kilo(n)} blobs` })), start: sp.start,
    make: (n, look) => sp.make(n, look) as PixelCreature,
    moves: (look) => sp.moves.map((m) => ({ name: m.name, label: m.byLook?.[look]?.label ?? m.label, seconds: m.seconds, pose: m.pose })),
  }
}

/** The lesson's pufferfish: its bones only bob, and the rest is morphs (puff, spikes, the tail's two bends). */
export const PUFFER: Entry = {
  id: 'puffer', name: 'pufferfish', blurb: 'A pufferfish that swells and puts its spikes out: blend shapes (morphs), not bones, as in the Morphs lesson.',
  looks: [{ id: 'sand', label: 'Sandy' }], view: { target: [0, 1, 0], distance: 3.6, azimuth: 30, elevation: 14 },
  details: [{ value: 0.05, label: 'Light' }, { value: 0.035, label: 'Full' }, { value: 0.028, label: 'Fine' }], start: 0.035,
  make: (spacing) => { const fish = makePuffer(spacing); return { ...fish.body, morphs: pufferMorphs(fish), spacing } },
  moves: () => [
    ...PUFFER_MOVES.map((m) => ({
      name: m.name, label: m.name === 'swim' ? 'Swim' : 'Puff up', seconds: m.seconds,
      pose: (sk: Skeleton, t: number) => { sk.reset(); sk.offset[1] = m.bob * Math.sin((2 * Math.PI * t) / m.seconds) },
      morphs: m.weights,
    })),
    { name: 'wag', label: 'Wag the tail', seconds: 2, pose: (sk: Skeleton) => sk.reset(), morphs: (t: number) => [0, 0, ...tailWeights(Math.sin(Math.PI * t))] },
  ],
}

export const ENTRIES: Entry[] = [...CREATURES.map(fromSpecies), PUFFER]
export const DEFAULT = 'fox'
export const STILL = 'still'


/** Which creature to cut: one of the list by id, or a monster by its seed; its detail and look. */
export interface CreatureCutJob { id: number; creature: string; seed?: number; detail: number; look: string }

/** The entry a job names. */
export function entryNamed(creature: string, seed?: number): Entry | undefined {
  if (creature === 'monster' && seed) return fromSpecies(monsterSpecies(seed))
  return ENTRIES.find((e) => e.id === creature)
}

/** A creature cut for the page: on a floor of tiles a sixth of the view's distance, wide enough that its far edge is out of sight. */
export function cutCreature(e: Entry, detail: number, look: string): PixelScene {
  const half = Math.max(12, e.view.distance * 6)
  return cutPixelCreature(() => e.make(detail, look), { floor: { half, tile: e.view.distance / 6 } })
}

export { MAX_SEED, newSeed, monsterSpecies }
