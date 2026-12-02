/**
 * Facts about the site that the menu, footer, front page, page titles and the
 * prerendered pages share.
 */
export const SITE = {
  name: 'Blobscape',
  tagline: 'Learn 3D Gaussian splats by taking them apart',
  /** The canonical address, no trailing slash: page paths start with one. */
  origin: 'https://blobscape.dev',
  /** Who makes it. `profiles` are the same person elsewhere (the Person's `sameAs` in each page's JSON-LD). */
  author: { name: 'Matt Black', url: 'https://mattblack.space/', profiles: ['https://github.com/mtblck'] },
  tip: 'https://ko-fi.com/mtblck',
  /** The site's and the engine's source. */
  repo: 'https://github.com/mtblck/blobscape',
} as const

/** The Get in touch page's intro, shared with its prerendered HTML. */
export const CONTACT_INTRO = 'A question about splats, a bug, an idea for a lesson or an experiment, or just a hello: send a note and it comes straight to me.'

/** The Experiments page's intro, shared with its prerendered HTML so the page doesn't shift when the app takes over. */
export const EXPERIMENTS_INTRO = "Small tools built from the same blobs as the lessons: creatures that move on our own splat engine, a forest that grows as you walk it, a dungeon full of slimes, a watch that keeps time, the training loop that makes a splat, and a way to turn one into pixel art. New ones land here as they're made."

/**
 * The splat experiments, newest first: the Experiments page, the front page and the menu (the footer lists only `NEWEST_EXPERIMENTS`).
 * `needs` is what the browser must have, `tags` the kinds it is (`TAGS`, the Experiments page's filter; every experiment has at least one). `published` is the day it first went live and `updated` the day it last changed in a way a
 * visitor would see (a new scene, a new feature), both as YYYY-MM-DD; site-wide work such as a new layout is not an update. A new
 * experiment goes first, with both dates the same.
 */
export const EXPERIMENTS = [
  {
    id: 'jelly',
    title: 'Glass Jellyfish',
    url: '/experiments/glass-jellyfish/',
    cover: '/covers/glass-jellyfish.webp',
    tags: ['creatures', 'watch'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-26',
    updated: '2026-11-26',
    body: 'A moon jelly made of blobs that are nearly all clear, drifting through space so you see the stars through its bell. Each beat sends light down its canals and out along its tentacles, in one color or a rainbow, a hue to each.',
  },
  {
    id: 'lava',
    title: 'Lava Lamp',
    url: '/experiments/lava-lamp/',
    cover: '/covers/lava-lamp.webp',
    tags: ['watch'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-26',
    updated: '2026-11-26',
    body: 'A lava lamp whose wax is simulated: buds swell off the warm pool, rise, press together and run into each other, then cool at the top and sink back. Eight wax colors, and a pulp rocket, a light bulb, a volcano and a coffee cup to stand it in.',
  },
  {
    id: 'veggies',
    title: 'Veggie Slayer',
    url: '/experiments/veggie-slayer/',
    cover: '/covers/veggie-slayer.webp',
    tags: ['game'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-26',
    updated: '2026-11-26',
    body: 'A mini game for everyone who was ever told to finish their vegetables. Grumpy carrots, pumpkins and broccoli made of blocks fly up faster and faster: tap or swipe to burst them into showers of cubes, and leave the treats alone.',
  },
  {
    id: 'globe',
    title: 'Snow Globe',
    url: '/experiments/snow-globe/',
    cover: '/covers/snow-globe.webp',
    tags: ['watch'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-25',
    updated: '2026-11-25',
    body: 'A little scene sealed under a glass dome of water and snow. Tap it, or shake your phone, and the snow swirls up and drifts back down over a quarter of a minute, settling on the snowman\'s hat, the cabin\'s roof and the presents.',
  },
  {
    id: 'bouquet',
    title: 'Seasonal Bouquets',
    url: '/experiments/seasonal-bouquets/',
    cover: '/covers/seasonal-bouquets.webp',
    tags: ['watch'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-19',
    updated: '2026-11-19',
    body: 'A florist that never makes the same bouquet twice. Pick a season and it grows every flower petal by petal, arranges them the way florists do, and stands them in a vase, a bucket, a pumpkin, a rain boot or a ceramic snowman. The stems sway and now and then a petal falls.',
  },
  {
    id: 'fourways',
    title: 'One Scene, Four Ways',
    url: '/experiments/four-ways/',
    cover: '/covers/four-ways.webp',
    tags: ['pixel', 'watch'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-18',
    updated: '2026-11-18',
    body: 'A fox in tall grass under a circling light, or a campfire, drawn at the same moment by a plain shader, three.js meshes, Spark splats and Blobscape. Turn it, dim the light, and see what each one is made of and what it can do.',
  },
  {
    id: 'daynight',
    title: 'Day and Night',
    url: '/experiments/day-and-night/',
    cover: '/covers/day-and-night.webp',
    tags: ['watch'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-18',
    updated: '2026-11-18',
    body: 'A cabin in a clearing, or a few city blocks, through a whole day. Drag the time: the sun crosses the sky, shadows turn and stretch, the windows come on at dusk and fireflies and stars come out under the moon. Pick a season and the trees blossom, turn, or stand bare in falling snow.',
  },
  {
    id: 'pond',
    title: 'Wading Pond',
    url: '/experiments/wading-pond/',
    cover: '/covers/wading-pond.webp',
    tags: ['game', 'creatures'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-18',
    updated: '2026-11-18',
    body: 'Wade the elf through a shallow pond in a ruin by candlelight. Each footfall raises a real ring on the water, which spreads and bounces off the banks, and the water mirrors the ruin and the candle flames.',
  },
  {
    id: 'brush',
    title: 'Brush and Ink',
    url: '/experiments/brush-and-ink/',
    cover: '/covers/brush-and-ink.webp',
    tags: ['watch', 'tool'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-18',
    updated: '2026-11-23',
    body: 'A windmill, a fox and a scanned mug drawn as brush marks or pen strokes in place of soft dots. Every mark belongs to one blob, so the painting holds still as you turn it.',
  },
  {
    id: 'flow',
    title: 'Sand, Snow and Goo',
    url: '/experiments/sand-snow-goo/',
    cover: '/covers/sand-snow-goo.webp',
    tags: ['tool', 'watch'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-17',
    updated: '2026-11-18',
    body: 'Blobs that flow. Pour sand, snow or goo onto a block, steps or into a bowl, drop a ball, cube or rock into a pile of it, or let a column go, and change how each one behaves as it runs.',
  },
  {
    id: 'shift',
    title: 'Shape Shifter',
    url: '/experiments/shape-shifter/',
    cover: '/covers/shape-shifter.webp',
    tags: ['creatures', 'watch'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-16',
    updated: '2026-11-16',
    body: 'One creature turns into another: a frog into a dragon, an owl into a crocodile. Every blob finds a partner and travels to it, straight, in a swirl, through a puddle or out in a burst.',
  },
  {
    id: 'diorama',
    title: 'Diorama',
    url: '/experiments/diorama/',
    cover: '/covers/pixel-diorama.webp',
    tags: ['pixel', 'tool'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-15',
    updated: '2026-12-02',
    body: 'A lighthouse, a dragon over lava, a bee in a forest and more, built from shapes and drawn as sharp, moving pixel art lit a pixel at a time, or in over thirty other styles, from cel shading and engraving to halftone, watercolor and neon. It is real 3D underneath, so you can turn it and change the time of day and the weather.',
  },
  {
    id: 'scan',
    title: 'Scan Studio',
    url: '/experiments/scan-studio/',
    cover: '/covers/scan-studio.webp',
    tags: ['tool'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-12',
    updated: '2026-11-12',
    body: 'Bring in a splat scan of an object from your phone, cut away the table and the stray floaters, relight it with live lamps, and take it into the sandbox.',
  },
  {
    id: 'dungeon',
    title: 'Dungeon Run',
    url: '/experiments/dungeon-run/',
    cover: '/covers/dungeon-run.webp',
    tags: ['game', 'creatures'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-12',
    updated: '2026-11-17',
    body: 'The elf takes a sword and a hand full of fire and frost into a torchlit dungeon. Both spread across the floor, and crates, urns and barrels break. Slimes in five colors hop in, wave after wave, and burst into splats.',
  },
  {
    id: 'clockwork',
    title: 'Clockwork',
    url: '/experiments/clockwork/',
    cover: '/covers/clockwork.webp',
    tags: ['watch'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-12',
    updated: '2026-11-12',
    body: 'A watch movement made of blobs, keeping the real time: every wheel turns by a real watch\'s ratios and the balance ticks five times a second. Slow it down to see one tick.',
  },
  {
    id: 'forest',
    title: 'Forest Walk',
    url: '/experiments/forest-walk/',
    cover: '/covers/forest-walk.webp',
    tags: ['game', 'creatures'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-11',
    updated: '2026-11-17',
    body: 'Walk the elf down a forest path that never ends, a fox at its side, while trees, ferns, flowers and mushrooms made of blobs grow out of the ground as you come.',
  },
  {
    id: 'creature',
    title: 'Splat Creatures',
    url: '/experiments/creature/',
    cover: '/covers/splat-creatures.webp',
    tags: ['creatures', 'tool', 'pixel'],
    needs: 'WebGPU or WebGL 2',
    published: '2026-11-11',
    updated: '2026-11-18',
    body: 'A crocodile, a jellyfish, an owl, a fox, an elf and a dragon that breathes fire, frost or venom, made of blobs and moving on our own splat engine. See their bones, then take one away as a rigged 3D model for Blender or a game engine, or as a pixel-art sprite sheet.',
  },
  {
    id: 'sandbox',
    title: 'Sandbox',
    url: '/experiments/sandbox/',
    cover: '/covers/sandbox.webp',
    tags: ['tool', 'creatures'],
    needs: 'WebGL 2',
    published: '2026-11-11',
    updated: '2026-11-18',
    body: 'Every tool from the lessons on a whole scene: spray, select, move, recolor and blow up blobs, paint grass and fur, add creatures that walk about, turn a photo into a scene you can walk round, or open your own capture.',
  },
  {
    id: 'fit',
    title: 'Fit a Picture',
    url: '/experiments/fit-a-picture/',
    cover: '/covers/fit-a-picture.webp',
    tags: ['watch'],
    needs: 'any modern browser',
    published: '2026-11-10',
    updated: '2026-11-10',
    body: 'Watch a few hundred blobs start as noise and train themselves into a picture, live in your browser. It is the same loop that turns photos into a splat, in 2D.',
  },
  {
    id: 'sprite',
    title: 'Splat to Sprite',
    url: '/experiments/splat-to-sprite/',
    cover: '/covers/splat-to-sprite.webp',
    tags: ['pixel', 'tool'],
    needs: 'WebGL 2',
    published: '2026-11-10',
    updated: '2026-11-10',
    body: 'Frame a splat like a game camera and bake it into palette-locked pixel-art sprite sheets, walking in four directions.',
  },
] as const

export type Experiment = (typeof EXPERIMENTS)[number]

/** The kinds of experiment, in the order the Experiments page's filter offers them. */
export const TAGS = [
  { id: 'game', label: 'Games' },
  { id: 'creatures', label: 'Creatures' },
  { id: 'pixel', label: 'Pixel art' },
  { id: 'tool', label: 'Tools' },
  { id: 'watch', label: 'To watch' },
] as const
export type Tag = (typeof TAGS)[number]['id']
export const isTag = (s: string | null): s is Tag => TAGS.some((t) => t.id === s)
/** The experiments of one kind, or all of them, in the list's order. */
export const tagged = (list: readonly Experiment[], tag: Tag | null): Experiment[] => (tag ? list.filter((e) => (e.tags as readonly string[]).includes(tag)) : [...list])

/** A card's title link on the Experiments page (shared with its prerendered HTML): it covers the whole card, and the focus ring goes round the card with it. */
export const CARD_LINK = '-mt-2 font-display text-2xl text-ink no-underline after:absolute after:inset-0 after:rounded-2xl hover:text-accent focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-accent'

/** Experiments by the day they were published. Ones from the same day keep the list's order (newest first), turned round with the rest. */
export function byPublished(order: 'newest' | 'oldest'): Experiment[] {
  const newest = EXPERIMENTS.map((e, i) => ({ e, i })).sort((a, b) => (a.e.published < b.e.published ? 1 : a.e.published > b.e.published ? -1 : a.i - b.i)).map((x) => x.e)
  return order === 'newest' ? newest : newest.reverse()
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** "Nov 15, 2026" for "2026-11-15": written out by hand so the prerendered page and every browser agree. */
export function longDate(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  return `${MONTHS[m - 1]} ${d}, ${y}`
}

/** The experiment that lives at a path, if one does. */
export const experimentAt = (path: string): Experiment | undefined => EXPERIMENTS.find((e) => e.url === path)

/** The footer's short list: the three newest. The rest are one click away on the Experiments page (and in the menu and the sitemap), so the column stays the same length. */
export const NEWEST_EXPERIMENTS = byPublished('newest').slice(0, 3)
