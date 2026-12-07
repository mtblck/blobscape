// The smoke tier's own checks: every page that draws comes up and draws something that is not blank, with nothing
// said in its console. Deliberately shallow: each page's own check says whether what it draws is right. Together
// with `site`, `whats-new`, the desktop page sweeps (every page loads and passes axe), `layout` and the new Diorama
// and Scene Creator's checks, this is `npm run verify -- smoke` (tiers.mjs).

const B = 'src/blobscape/'
/**
 * Each page: its address (engine pages draw off screen here, at their lightest detail), what to wait for in the
 * page, what draws a frame, and the element that shows the picture. `wait` and `draw` run in the page (as functions:
 * the CSP forbids evaluating strings).
 */
const PAGES = [
  { id: 'creature', path: '/experiments/creature/?offscreen=1', wait: () => window.__creature?.blobs() > 0, draw: () => window.__creature.stage.frame(1), view: 'creature-view', entries: [`${B}Creature.tsx`] },
  { id: 'forest-walk', path: '/experiments/forest-walk/?offscreen=1', wait: () => !!window.__forest?.stage.forest, draw: () => window.__forest.stage.frame(0.5, { forward: 0, turn: 0 }), view: 'forest-view', entries: [`${B}ForestWalk.tsx`] },
  { id: 'wading-pond', path: '/experiments/wading-pond/?offscreen=1&detail=light', wait: () => !!window.__pond?.stage.pond, draw: () => window.__pond.stage.frame(0.5, { forward: 0, turn: 0 }), view: 'pond-view', entries: [`${B}WadingPond.tsx`] },
  { id: 'clockwork', path: '/experiments/clockwork/?offscreen=1', wait: () => window.__clock?.blobs() > 0, draw: () => window.__clock.stage.frame(1), view: 'clock-view', entries: [`${B}Clockwork.tsx`] },
  { id: 'shape-shifter', path: '/experiments/shape-shifter/?offscreen=1', wait: () => window.__shift?.blobs() > 0, draw: () => window.__shift.stage.frame(0.2), view: 'shift-view', entries: [`${B}ShapeShifter.tsx`] },
  { id: 'sand-snow-goo', path: '/experiments/sand-snow-goo/?offscreen=1&detail=light', wait: () => !!window.__flow && window.__flow.boxed(), draw: async () => { await window.__flow.run(1); return window.__flow.stage.frame(0) }, view: 'flow-view', entries: [`${B}SandSnowGoo.tsx`] },
  { id: 'brush-and-ink', path: '/experiments/brush-and-ink/?offscreen=1&subject=fox&detail=light', wait: () => window.__brush?.subject === 'fox', draw: () => window.__brush.stage.frame(0.4), view: 'brush-view', entries: [`${B}BrushInk.tsx`] },
  { id: 'four-ways', path: '/experiments/four-ways/?offscreen=1&only=blobscape', wait: () => !!window.__four?.stage && window.__four.ready().includes('blobscape'), draw: () => window.__four.stage.frame(1.5), view: 'four-view', entries: [`${B}FourWays.tsx`] },
  { id: 'day-and-night', path: '/experiments/day-and-night/?offscreen=1&hour=12&detail=chunky', wait: () => window.__daynight?.blobs() > 0, draw: () => window.__daynight.stage.frame(1), view: 'daynight-view', entries: [`${B}DayNight.tsx`] },
  { id: 'seasonal-bouquets', path: '/experiments/seasonal-bouquets/?offscreen=1&detail=light', wait: () => window.__bouquet?.blobs() > 0, draw: () => window.__bouquet.stage.frame(1).then(() => new Promise((r) => setTimeout(r, 400))).then(() => window.__bouquet.stage.frame(1)), view: 'bouquet-view', entries: [`${B}Bouquets.tsx`] },
  { id: 'dungeon-run', path: '/experiments/dungeon-run/?offscreen=1&detail=light', wait: () => !!window.__dungeon?.stage.dungeon, draw: () => window.__dungeon.stage.frame(0.2, { forward: 0, turn: 0 }), view: 'dungeon-view', entries: [`${B}DungeonRun.tsx`] },
  { id: 'scan-studio', path: '/experiments/scan-studio/?offscreen=1', wait: () => window.__scan?.kept() > 0, draw: () => window.__scan.stage.frame(0), view: 'scan-view', entries: [`${B}ScanStudio.tsx`] },
  { id: 'glass-jellyfish', path: '/experiments/glass-jellyfish/?offscreen=1&detail=60k', wait: () => window.__jelly?.stage.blobCount > 0, draw: () => window.__jelly.stage.frame(1), view: 'jelly-view', entries: [`${B}GlassJellyfish.tsx`] },
  { id: 'snow-globe', path: '/experiments/snow-globe/?offscreen=1&scene=snowman&detail=light', wait: () => window.__globe?.stage.blobCount > 0, draw: () => window.__globe.stage.frame(1), view: 'globe-view', entries: [`${B}SnowGlobe.tsx`] },
  { id: 'style-morph', path: '/experiments/style-morph/?offscreen=1&scene=windmill&detail=light', wait: () => window.__morph?.stage.blobCount > 0, draw: () => window.__morph.stage.frame(1), view: 'morph-view', entries: [`${B}StyleMorph.tsx`] },
  { id: 'time-lapse', path: '/experiments/time-lapse/?offscreen=1&scene=windmill&detail=light', wait: () => window.__timelapse?.stage.blobCount > 0, draw: () => window.__timelapse.stage.frame(1), view: 'timelapse-view', entries: [`${B}TimeLapse.tsx`] },
  { id: 'destructible-diorama', path: '/experiments/destructible-diorama/?offscreen=1&scene=windmill&detail=light', wait: () => window.__crumble?.stage.blobCount > 0, draw: () => window.__crumble.stage.frame(1), view: 'crumble-view', entries: [`${B}DestructibleDiorama.tsx`] },
  { id: 'veggie-slayer', path: '/experiments/veggie-slayer/?offscreen=1&sound=0', wait: () => window.__veggies?.stage.blobCount > 0, draw: () => window.__veggies.stage.frame(1), view: 'veggie-view', entries: [`${B}VeggieSlayer.tsx`] },
  { id: 'lava-lamp', path: '/experiments/lava-lamp/?offscreen=1&detail=standard', wait: () => !!window.__lavaNext?.ready && !document.querySelector('[data-testid=lava-next-loading]'), draw: () => window.__lavaNext.frame(1), view: 'lava-next-view', entries: [`${B}LavaLampNext.tsx`] },
  // drawn on screen: Spark (the sandbox, a lesson) and the two tools, read from a screenshot after a moment
  { id: 'sandbox', path: '/experiments/sandbox/', settle: 4000, view: 'main canvas', entries: [`${B}Sandbox.tsx`] },
  { id: 'paint', path: '/lessons/paint/', settle: 4000, view: 'main canvas', entries: [`${B}lessons/Paint.tsx`] },
  { id: 'fit-a-picture', path: '/experiments/fit-a-picture/', settle: 4000, view: 'main canvas', entries: ['src/fit-a-picture/main.tsx'] },
  { id: 'splat-to-sprite', path: '/experiments/splat-to-sprite/', settle: 6000, view: 'main canvas', entries: ['src/splat-to-sprite/main.tsx'] },
]

/** In the page: a PNG (base64) decoded, and how much of it is not its commonest color, and in how many colors. */
async function measureIn(png) {
  const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob())
  const c = new OffscreenCanvas(bitmap.width, bitmap.height), g = c.getContext('2d')
  g.drawImage(bitmap, 0, 0)
  const d = g.getImageData(0, 0, c.width, c.height).data
  const count = new Map()
  for (let i = 0; i < d.length; i += 4) { const k = ((d[i] >> 2) << 12) | ((d[i + 1] >> 2) << 6) | (d[i + 2] >> 2); count.set(k, (count.get(k) ?? 0) + 1) }
  const most = Math.max(...count.values())
  return { w: c.width, h: c.height, drawn: 1 - most / (d.length / 4), colors: count.size }
}

const LANES = 2
export default Array.from({ length: LANES }, (_, lane) => {
  const pages = PAGES.filter((_, i) => i % LANES === lane)
  return {
    name: `smoke-draw-${lane + 1}`,
    smoke: true,
    about: `${pages.map((p) => p.id).join(', ')}: each comes up and draws something not blank, with nothing in its console`,
    entries: [],
    parts: Object.fromEntries(pages.map((p) => [p.id, p.entries])),
    async run({ fails, ok, open, wants, shots, join }) {
      for (const p of pages) {
        if (!wants(p.id)) continue
        const t0 = Date.now()
        const { page, ctx } = await open(p.path, { viewport: { width: 1280, height: 900 } })
        try {
          if (p.wait) {
            const up = await page.waitForFunction(p.wait, null, { timeout: 180000 }).then(() => true, () => false)
            if (!up) { fails.push(`smoke ${p.id}: never came up (waited for ${String(p.wait).slice(6)})`); continue }
            await page.evaluate(p.draw)
          } else await page.waitForTimeout(p.settle)
          const view = p.view.includes(' ') ? page.locator(p.view).first() : page.getByTestId(p.view)
          const png = (await view.screenshot()).toString('base64')
          const m = await page.evaluate(measureIn, png)
          if (!(m.drawn > 0.02 && m.colors > 8)) {
            fails.push(`smoke ${p.id}: the picture looks blank ${JSON.stringify(m)}`)
            await page.screenshot({ path: join(shots, `smoke-${p.id}.png`) })
          } else ok(`smoke ${p.id}: drawn (${(m.drawn * 100).toFixed(0)}% of ${m.w} × ${m.h} off its commonest color, ${m.colors} colors, ${((Date.now() - t0) / 1000).toFixed(1)} s)`)
        } finally { await ctx.close() }
      }
    },
  }
})
