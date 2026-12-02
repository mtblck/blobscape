// The old Diorama (`?engine=old`, PixelDiorama.tsx) and its screen transitions: the legacy tier. They run only when
// asked (`npm run verify -- legacy`, `--legacy`) or when `--changed` finds the old page's own files changed
// (tiers.mjs). The new Diorama's checks are in next.mjs.

export default [
  {
    name: 'diorama',
    about: 'Diorama on WebGPU and WebGL: pixel art in palette, the GPU pass matches its CPU twin, motion, steady pixels, layout',
    entries: ['src/blobscape/PixelDiorama.tsx'],
    async run({ shots, join, fails, ok, open, tabClick, axe }) {
      for (const q of ['', '&webgl=1']) {
        const d = await open(`/experiments/diorama/?engine=old&offscreen=1&style=pixel&parts=1&pixel.palette=own${q}`, { viewport: { width: 1280, height: 900 } })
        await d.page.waitForFunction(() => window.__diorama, null, { timeout: 90000 }).catch(() => {})
        const shot = (t) => d.page.evaluate(async (t) => {
          const { stage, look } = window.__diorama
          await stage.frame(t)
          const f = await stage.pixelFrames()
          const pal = new Set([...look().palette, look().outline].map((c) => (c[0] << 16) | (c[1] << 8) | c[2]))
          let solid = 0, off = 0, soft = 0
          for (let i = 0; i < f.art.data.length; i += 4) {
            const a = f.art.data[i + 3]
            if (a !== 0 && a !== 255) soft++
            if (!a) continue
            solid++
            if (!pal.has((f.art.data[i] << 16) | (f.art.data[i + 1] << 8) | f.art.data[i + 2])) off++
          }
          return { backend: stage.backend, w: f.art.width, h: f.art.height, solid, off, soft, small: Array.from(f.small.data), art: Array.from(f.art.data), before: f.before && Array.from(f.before.data), parts: f.parts && Array.from(f.parts.data), ranks: f.ranks && Array.from(f.ranks.data), time: f.time, fine: f.fine && { small: Array.from(f.fine.small.data), parts: Array.from(f.fine.parts.data), solid: f.fine.solid && Array.from(f.fine.solid.data) }, look: look() }
        }, t)
        const a = await shot(2), b = await shot(5)
        // the same frame through the CPU twin (the page's own module isn't reachable from a production build, so it runs here)
        const { pixelArt, resolveFine } = await import('../../../src/splat-core/pixel.ts')
        const frame = (data) => data && { width: a.w, height: a.h, data: Uint8ClampedArray.from(data) }
        // four samples a pixel: the pass settled each pixel from its 2×2 samples as the twin does (a near tie between two samples can fall either way after rounding)
        if (!a.look.fine || !a.fine) fails.push(`${`blobscape pixel diorama (${a.backend})`}: four samples a pixel is not on`)
        else {
          const big = (data) => ({ width: a.w * 2, height: a.h * 2, data: Uint8ClampedArray.from(data) })
          const settled = resolveFine(big(a.fine.small), big(a.fine.parts), a.fine.solid && big(a.fine.solid))
          let solid = 0, cover = 0, tone = 0, part = 0
          for (let i = 0; i < settled.small.data.length; i += 4) {
            if (settled.small.data[i + 3] >= 128) solid++
            if ((settled.small.data[i + 3] >= 128) !== (a.small[i + 3] >= 128)) cover++
            else if (Math.abs(settled.small.data[i] - a.small[i]) + Math.abs(settled.small.data[i + 1] - a.small[i + 1]) + Math.abs(settled.small.data[i + 2] - a.small[i + 2]) > 6) tone++
            if (settled.parts.data[i] !== a.parts[i] || settled.parts.data[i + 1] !== a.parts[i + 1] || settled.parts.data[i + 2] !== a.parts[i + 2] || settled.parts.data[i + 3] !== a.parts[i + 3]) part++
          }
          if (!(solid > 3000 && cover === 0 && part === 0 && tone < solid * 0.02)) fails.push(`blobscape pixel diorama (${a.backend}): four samples a pixel differs from its twin: ${JSON.stringify({ solid, cover, part, tone })}`)
          else ok(`blobscape pixel diorama (${a.backend}): four samples a pixel: ${solid} pixels settled as the CPU twin settles them (which thing shows: all; which sample: all but ${tone})`)
        }
        const want = pixelArt(frame(a.small), a.look, frame(a.before), frame(a.parts), frame(a.ranks), a.time)
        let alpha = 0, color = 0, moved = 0
        for (let i = 0; i < want.data.length; i += 4) {
          if (want.data[i + 3] !== a.art[i + 3]) alpha++
          else if (Math.abs(want.data[i] - a.art[i]) + Math.abs(want.data[i + 1] - a.art[i + 1]) + Math.abs(want.data[i + 2] - a.art[i + 2]) > 6) color++
          if (a.art[i] !== b.art[i] || a.art[i + 1] !== b.art[i + 1] || a.art[i + 3] !== b.art[i + 3]) moved++
        }
        const label = `blobscape pixel diorama (${a.backend})`
        if ((q ? 'webgl' : 'webgpu') !== a.backend) fails.push(`${label}: wanted the ${q ? 'webgl' : 'webgpu'} backend`)
        if (!(a.solid > 3000 && a.off === 0 && a.soft === 0)) fails.push(`${label}: ${JSON.stringify({ solid: a.solid, offPalette: a.off, soft: a.soft })}`)
        else ok(`${label}: ${a.w}×${a.h} art, ${a.solid} solid pixels, every one a palette color, none half transparent`)
        // dither sits pixels on the line between two colors, where 8-bit rounding can tip them either way
        if (!(alpha === 0 && color < a.solid * 0.05)) fails.push(`${label}: the pixel pass and its CPU twin differ (${alpha} in shape, ${color} of ${a.solid} in color)`)
        else ok(`${label}: the pixel pass matches its CPU twin (same shape, ${color} of ${a.solid} pixels a neighboring color)`)
        // lines between parts: the pass drew a map of the scene's parts beside the picture, and the lines it adds are the ones the twin adds
        {
          const none = pixelArt(frame(a.small), { ...a.look, parts: false }, frame(a.before), undefined, frame(a.ranks), a.time)
          const ids = new Set()
          let lines = 0
          for (let i = 0; i < want.data.length; i += 4) {
            if (a.parts?.[i + 3]) ids.add(a.parts[i] | (a.parts[i + 1] << 8) | (a.parts[i + 2] << 16))
            if (want.data[i] !== none.data[i] || want.data[i + 1] !== none.data[i + 1] || want.data[i + 2] !== none.data[i + 2]) lines++
          }
          if (!(a.look.parts && ids.size > 20 && lines > 200)) fails.push(`${label}: lines between parts: ${JSON.stringify({ on: a.look.parts, parts: ids.size, lines })}`)
          else ok(`${label}: lines between parts: a map of ${ids.size} parts, ${lines} pixels of line that color alone would not draw`)
        }
        // calmer pixels (in place of the lone-pixel cleanup): the pass calmed some, and (above) the same ones its twin does
      {
        const untidy = pixelArt(frame(a.small), { ...a.look, tidy: false, calm: false }, frame(a.before), frame(a.parts), frame(a.ranks), a.time)
        let cleaned = 0
        for (let i = 0; i < want.data.length; i += 4) if (want.data[i] !== untidy.data[i] || want.data[i + 1] !== untidy.data[i + 1] || want.data[i + 2] !== untidy.data[i + 2]) cleaned++
        if (!(a.look.calm && cleaned > 0 && cleaned < a.solid * 0.3)) fails.push(`${label}: calmer pixels: ${JSON.stringify({ on: a.look.calm, cleaned })}`)
        else ok(`${label}: calmer pixels changed ${cleaned} of ${a.solid} pixels`)
      }
      if (!(moved > 150)) fails.push(`${label}: only ${moved} pixels change in a few seconds`)
        else ok(`${label}: ${moved} pixels change in a few seconds`)
        // steady pixels: the frame after is drawn against this one, as the CPU twin does given the same two; and fewer pixels flip there and back than with it off
        {
          const c = await shot(5 + 1 / 60)
          const again = pixelArt(frame(c.small), c.look, frame(c.before), frame(c.parts), frame(c.ranks), c.time)
          let held = 0, differ = 0
          const plain = pixelArt(frame(c.small), { ...c.look, steady: 0 }, undefined, frame(c.parts), frame(c.ranks), c.time)
          for (let i = 0; i < again.data.length; i += 4) {
            if (Math.abs(again.data[i] - c.art[i]) + Math.abs(again.data[i + 1] - c.art[i + 1]) + Math.abs(again.data[i + 2] - c.art[i + 2]) > 6 || again.data[i + 3] !== c.art[i + 3]) differ++
            if (plain.data[i] !== again.data[i] || plain.data[i + 1] !== again.data[i + 1] || plain.data[i + 2] !== again.data[i + 2]) held++
          }
          if (!(c.look.steady > 0 && c.before && differ < a.solid * 0.05 && held > 20)) fails.push(`${label}: steady pixels: ${JSON.stringify({ steady: c.look.steady, before: !!c.before, differ, held })}`)
          else ok(`${label}: steady pixels: drawn against the frame before as the CPU twin is (${differ} pixels a neighboring color), ${held} pixels keep their color that would have flipped`)
        }
        // art-pixel effects: glow in rings, heat haze and softer lit outlines on, drawn as the CPU twin draws them at the same time
        {
          await d.page.evaluate(() => window.__diorama.finish({ bands: 2, heat: 1, selout: true }))
          await d.page.waitForFunction(() => { const l = window.__diorama.look(); return l.bands > 0 && l.heat && l.selout }, null, { timeout: 10000 }).catch(() => {})
          const e = await shot(2.3)
          const fx = pixelArt(frame(e.small), e.look, frame(e.before), frame(e.parts), frame(e.ranks), e.time)
          const bare = pixelArt(frame(e.small), { ...e.look, bands: 0, heat: undefined, selout: false }, frame(e.before), frame(e.parts), frame(e.ranks), e.time)
          let differ = 0, shape = 0, made = 0
          for (let i = 0; i < fx.data.length; i += 4) {
            if (fx.data[i + 3] !== e.art[i + 3]) shape++
            else if (Math.abs(fx.data[i] - e.art[i]) + Math.abs(fx.data[i + 1] - e.art[i + 1]) + Math.abs(fx.data[i + 2] - e.art[i + 2]) > 6) differ++
            if (fx.data[i] !== bare.data[i] || fx.data[i + 1] !== bare.data[i + 1] || fx.data[i + 2] !== bare.data[i + 2]) made++
          }
          await d.page.evaluate(() => window.__diorama.finish({ bands: 0, heat: 0, selout: false }))
          if (!(e.look.bands > 0 && e.look.heat && e.look.selout && shape === 0 && differ < e.solid * 0.05 && made > 20)) fails.push(`${label}: art-pixel effects: ${JSON.stringify({ bands: e.look.bands, heat: e.look.heat, selout: e.look.selout, shape, differ, made })}`)
          else ok(`${label}: art-pixel effects: rings, haze and softer lit outlines change ${made} pixels, as the CPU twin draws them (${differ} a neighboring color)`)
        }
        // Exact sort: the stage swaps in the radix sort and the art still draws, every pixel a palette color
        {
          await d.page.evaluate(() => window.__diorama.finish({ exact: true }))
          await d.page.waitForFunction(() => window.__diorama.stage.world?.sortKind === 'radix', null, { timeout: 30000 }).catch(() => {})
          const ex = await shot(2)
          const sort = await d.page.evaluate(() => window.__diorama.stage.world?.sortKind)
          await d.page.evaluate(() => window.__diorama.finish({ exact: false }))
          await d.page.waitForFunction(() => window.__diorama.stage.world?.sortKind === 'bins', null, { timeout: 30000 }).catch(() => {})
          if (!(sort === 'radix' && ex.solid > a.solid * 0.9 && ex.off === 0)) fails.push(`${label}: exact sort: ${JSON.stringify({ sort, solid: ex.solid, before: a.solid, off: ex.off })}`)
          else ok(`${label}: Exact sort draws on the radix sort (${ex.solid} solid pixels, ${a.solid} before)`)
        }
        // held frames: with a step, the scene only moves on every step, so two moments inside one step are one picture
        {
          const held = await d.page.evaluate(async () => {
            const { stage } = window.__diorama
            const grab = async (t) => { await stage.frame(t); return (await stage.pixelFrames()).art.data }
            stage.step = 1 / 8
            const x = await grab(3.01), y = await grab(3.1), z = await grab(3.26)
            const at = stage.time
            stage.step = 0
            const differ = (p, q) => { let n = 0; for (let i = 0; i < p.length; i += 4) if (p[i] !== q[i] || p[i + 1] !== q[i + 1] || p[i + 2] !== q[i + 2]) n++; return n }
            return { same: differ(x, y), next: differ(x, z), at }
          })
          if (!(held.same === 0 && held.next > 20 && Math.abs(held.at - 3.25) < 1e-6)) fails.push(`${label}: held frames: ${JSON.stringify(held)}`)
          else ok(`${label}: held frames: two moments inside one eighth of a second are the same picture, the next eighth moves ${held.next} pixels`)
        }
        // the same moment drawn twice is the same picture: blobs at one depth keep one order, so edges (a window in its frame) do not flicker
        const twice = await d.page.evaluate(async () => {
          const { stage } = window.__diorama
          const grab = async () => { await stage.frame(2); return (await stage.pixelFrames()).small.data }
          const x = await grab(), y = await grab()
          let n = 0
          for (let i = 0; i < x.length; i += 4) if (x[i] !== y[i] || x[i + 1] !== y[i + 1] || x[i + 2] !== y[i + 2]) n++
          return n
        })
        if (twice > 40) fails.push(`${label}: one moment drawn twice differs in ${twice} pixels (blobs at one depth are changing order)`)
        else ok(`${label}: one moment drawn twice is the same picture (${twice} pixels differ)`)
        if (!q) {
          // pixels off: the same scene as blobs, in far more colors
          await tabClick(d.page.getByRole('button', { name: 'Blobs', exact: true }))
          await d.page.waitForFunction(() => !window.__diorama.stage.artSize)
          const colors = await d.page.evaluate(async () => {
            await window.__diorama.stage.frame(2)
            const cv = document.querySelector('[data-testid=diorama-view]')
            const px = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data
            const s = new Set()
            for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 200) s.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2])
            return s.size
          })
          if (!(colors > 500)) fails.push(`${label}: as blobs it shows only ${colors} colors`)
          else ok(`${label}: with pixels off it draws the blobs (${colors} colors)`)
          await tabClick(d.page.getByRole('button', { name: 'Pixel art', exact: true }))
          // offscreen draws only when asked: draw until pixel mode is back on
          await d.page.waitForFunction(async () => { await window.__diorama.stage.frame(4.5); return !!window.__diorama.stage.artSize })
          await d.page.screenshot({ path: join(shots, 'blobscape-pixel-diorama.png') })
          await axe(d.page, 'blobscape pixel diorama')
          // the shared layout: options in tabs beside the preview, which stays in sight on scroll and can fill the screen
          const tabNames = await d.page.getByRole('tab').allTextContents()
          await d.page.getByRole('tab', { name: 'Export' }).click()
          const finishShown = await d.page.getByRole('button', { name: 'Save this frame' }).isVisible()
          await d.page.setViewportSize({ width: 390, height: 700 })
          await d.page.evaluate(() => window.scrollTo(0, 500))
          const stuck = await d.page.getByTestId('diorama-view').evaluate((c) => { const r = c.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.height > 200 })
          await d.page.getByTestId('full-screen').click()
          const filled = await d.page.waitForFunction(() => { const c = document.querySelector('[data-testid=diorama-view]'); return !!document.querySelector('[data-full]') && c.clientWidth >= innerWidth - 2 && c.clientHeight > innerHeight * 0.8 }, null, { timeout: 5000 }).then(() => true, () => false)
          await d.page.getByTestId('full-screen').click()
          const back = await d.page.waitForFunction(() => !document.querySelector('[data-full]'), null, { timeout: 5000 }).then(() => true, () => false)
          if (tabNames.join() !== 'Scene,Style,Finish,Export' || !finishShown || !stuck || !filled || !back) fails.push(`${label} layout: ${JSON.stringify({ tabNames, finishShown, stuck, filled, back })}`)
          else ok(`${label} layout: options in ${tabNames.length} tabs, the preview stays in sight on a phone as the page scrolls, and it fills the screen and comes back`)
        }
        await d.ctx.close()
      }
    },
  },
  {
    name: 'diorama-water',
    about: 'Diorama, the koi pond on WebGPU and WebGL: the water moves with the weather\'s rain, a moment drawn twice is the same, and the loop joins',
    entries: ['src/blobscape/PixelDiorama.tsx'],
    files: ['src/splat-engine/sceneWater.ts', 'src/splat-engine/water.ts', 'src/splat-engine/mirror.ts', 'src/blobscape/diorama/scenes/koi.ts'],
    async run({ shots, join, fails, ok, open }) {
      for (const q of ['', '&webgl=1']) {
        const d = await open(`/experiments/diorama/?engine=old&offscreen=1&style=pixel&scene=koi${q}`, { viewport: { width: 1280, height: 900 } })
        // an off-screen scene draws nothing until it is asked for a frame, so ask until its art is there
        const ready = () => d.page.waitForFunction(async () => {
          const s = window.__diorama
          if (!s || !s.blobs() || !s.water()) return false
          await s.stage.frame(0)
          return !document.querySelector('[data-testid=diorama-loading]') && !!s.stage.artSize
        }, null, { timeout: 240000, polling: 1000 }).catch(() => {})
        await ready(); await d.page.waitForTimeout(1500); await ready()
        // the pond's heights and the picture at a time: drawn twice, so the mirror's picture is that moment's too
        const at = (t) => d.page.evaluate(async (t) => {
          // the page takes its hook away and puts it back as its state settles, so wait for it
          while (!window.__diorama) await new Promise((r) => setTimeout(r, 50))
          const { stage, water } = window.__diorama
          await stage.frame(t); await stage.frame(t)
          const f = await stage.pixelFrames()
          const pond = water()
          let most = 0
          for (const h of pond.water.h) most = Math.max(most, Math.abs(h))
          return { art: Array.from(f.art.data), h: Array.from(pond.water.h), most, wet: pond.water.wetCount, rain: pond.rain, bands: pond.bands.length, bodies: pond.plan.bodies.length, backend: stage.backend, mirrored: window.__diorama.mirrored, cell: pond.plan.cell }
        }, t)
        const differ = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2] || a[i + 3] !== b[i + 3]) n++; return n / (a.length / 4) }
        // steady pixels remember the frame before, so the moment and the same moment a loop later are each drawn after the same other one
        const a = await at(2), again = await at(2), later = await at(4.5), back = await at(2)
        await at(4.5)
        const round = await at(14)
        const label = `blobscape pixel diorama water on ${a?.backend}`
        await d.page.getByTestId('diorama-view').screenshot({ path: join(shots, `diorama-water-${q ? 'webgl' : 'webgpu'}.png`) }).catch(() => {})
        let moved = 0
        for (let k = 0; k < a.h.length; k++) moved = Math.max(moved, Math.abs(a.h[k] - later.h[k]))
        let joined = 0
        for (let k = 0; k < a.h.length; k++) joined = Math.max(joined, Math.abs(a.h[k] - round.h[k]))
        const m = { wet: a.wet, rain: a.rain, bands: a.bands, bodies: a.bodies, most: a.most, moved, joined, same: differ(a.art, again.art), changed: differ(a.art, later.art), looped: differ(back.art, round.art), mirrored: a.mirrored }
        // the pond's rain is the shared weather's (light rain), worked out on the water in bands of its swarm, not drops of
        // the scene's own; ripples are a few thousandths of a unit high: under a tenth of a cell, or something is pouring water in
        const sound = m.wet > 2000 && m.rain > 0 && m.bands > 0 && m.bodies > 0 && m.most > 2e-4 && m.most < a.cell && m.moved > 1e-4 && m.joined < 1e-9
          && m.same < 0.002 && m.changed > 0.01 && m.looped < 0.01 && m.mirrored === (a.backend === 'webgpu')
        if (!sound) fails.push(`${label}: ${JSON.stringify(m)}`)
        else ok(`${label}: ${m.wet} cells of water take the weather's rain (${m.bands} bands, ${Math.round(m.rain * 100)}% falling) and ${m.bodies} swimming bodies, rings up to ${(m.most * 1000).toFixed(1)} thousandths high, ${(m.changed * 100).toFixed(0)}% of the picture changes in 2.5 s, a moment drawn twice differs in ${(m.same * 100).toFixed(2)}% and a loop later in ${(m.looped * 100).toFixed(2)}%${m.mirrored ? ', with the mirror on' : ''}`)
        await d.ctx.close()
      }
    },
  },
  {
    name: 'diorama-glow',
    about: 'Diorama: Glow turns up the light a fire casts on what stands round it, not only the shine round bright pixels',
    entries: ['src/blobscape/PixelDiorama.tsx'],
    async run({ fails, ok, open, tabClick }) {
      const d = await open('/experiments/diorama/?engine=old&offscreen=1&style=pixel&scene=campfire', { viewport: { width: 1280, height: 900 } })
      await d.page.waitForFunction(() => window.__diorama, null, { timeout: 90000 }).catch(() => {})
      // the scene as it is drawn small, before the pixel pass adds any shine of its own: how bright its solid pixels are
      const lit = () => d.page.evaluate(async () => {
        while (!window.__diorama) await new Promise((r) => setTimeout(r, 50))
        const { stage } = window.__diorama
        await stage.frame(2); await stage.frame(2)
        const { small } = await stage.pixelFrames()
        let sum = 0, n = 0
        for (let i = 0; i < small.data.length; i += 4) if (small.data[i + 3] > 128) { sum += small.data[i] + small.data[i + 1] + small.data[i + 2]; n++ }
        return n ? sum / n / 3 : 0
      })
      const own = await lit()
      const slider = d.page.getByRole('slider', { name: 'Glow' })
      await tabClick(slider)
      await slider.fill('3')
      await d.page.waitForTimeout(300)
      const more = await lit()
      await slider.fill('0')
      await d.page.waitForTimeout(300)
      const none = await lit()
      if (!(own > 0 && more > own * 1.04 && none < own * 0.98)) fails.push(`blobscape pixel diorama glow: the scene should brighten with more glow and dim with none: ${JSON.stringify({ own, more, none })}`)
      else ok(`blobscape pixel diorama: Glow lights the scene round the fire (mean ${own.toFixed(1)} at its own, ${more.toFixed(1)} at 3×, ${none.toFixed(1)} with it off)`)
      await d.ctx.close()
    },
  },
  {
    name: 'diorama-model',
    about: 'Diorama: Save as a 3D model writes a rigged .glb of blocks (or a smooth surface) with the loop as an animation',
    entries: ['src/blobscape/PixelDiorama.tsx', 'src/splat-engine/blockMesh.ts'],
    async run({ fails, ok, open, tabClick }) {
      const d = await open('/experiments/diorama/?engine=old&offscreen=1&style=pixel&scene=campfire&detail=chunky', { viewport: { width: 1280, height: 900 } })
      await d.page.waitForFunction(() => window.__diorama, null, { timeout: 90000 }).catch(() => {})
      await d.page.evaluate(async () => { await window.__diorama.stage.frame(0.5) })
      for (const shape of ['Blocks', 'Smooth']) {
        await tabClick(d.page.getByTestId('diorama-glb').getByRole('button', { name: shape, exact: true }))
        const [dl] = await Promise.all([d.page.waitForEvent('download', { timeout: 120000 }), tabClick(d.page.getByTestId('diorama-glb-save'))])
        const bytes = await (await import('node:fs/promises')).readFile(await dl.path())
        const len = bytes.readUInt32LE(12), json = JSON.parse(bytes.subarray(20, 20 + len).toString())
        const prim = json.meshes?.[0]?.primitives?.[0]
        const tris = prim ? json.accessors[prim.indices].count / 3 : 0
        const anim = json.animations?.[0]?.channels?.length ?? 0
        if (bytes.readUInt32LE(0) !== 0x46546c67 || !(tris > 1000) || !(anim > 0) || !json.skins?.length || !prim.attributes.COLOR_0) fails.push(`diorama model (${shape}): ${tris} triangles, ${anim} animated channels, skins ${json.skins?.length}`)
        else ok(`diorama model (${shape}): a rigged .glb of ${tris} triangles with ${anim} animated channels (the engine lab checks three.js opens this kind of file)`)
      }
      await d.ctx.close()
    },
  },
  {
    name: 'diorama-picker',
    about: "Diorama: details dialog, How it's made, picking a scene swaps the palette on arrival, the scene picker (search, keys, previous and next, a phone), opening a description",
    entries: ['src/blobscape/PixelDiorama.tsx'],
    files: ['public/loops/'],
    async run({ shots, join, fails, ok, open, tabClick, axe }) {
      // in the scene's own palette (pixel art starts in Full color, which has no strip to change): picking another scene
      // then goes to Full color, so the strip still changes only once the new scene arrives
      const d = await open('/experiments/diorama/?engine=old&offscreen=1&style=pixel&scene=campfire&pixel.palette=own', { viewport: { width: 1280, height: 900 } })
      await d.page.waitForFunction(() => window.__diorama, null, { timeout: 90000 }).catch(() => {})
      // the details panel: one short line under the view, and Full details opens a dialog with the scene's numbers that Escape closes
      {
        await d.page.evaluate(async () => { await window.__diorama.stage.frame(0.5) })
        await d.page.waitForSelector('[data-testid=diorama-png-size]', { timeout: 30000 }).catch(() => {})
        const line = await d.page.locator('[data-testid=diorama-blobs]').locator('xpath=ancestor::div[1]').innerText().catch(() => '')
        await d.page.locator('[data-testid=diorama-details-open]').click()
        const dialog = d.page.locator('[data-testid=diorama-details]')
        const shown = await dialog.evaluate((el) => el.open && el.matches(':modal')).catch(() => false)
        const sizes = await Promise.all(['description', 'picture', 'splats'].map((k) => d.page.locator(`[data-testid=details-${k}]`).innerText().catch(() => '')))
        const tiles = await dialog.locator('dt').allInnerTexts()
        if (shown) await axe(d.page, 'blobscape pixel diorama details')
        await d.page.keyboard.press('Escape')
        const closed = await dialog.evaluate((el) => !el.open)
        const back = await d.page.evaluate(() => document.activeElement?.getAttribute('data-testid'))
        const kb = (t) => parseFloat(t.replace(/,/g, ''))
        if (!(/blobs, drawn at \d+ × \d+, [\d.,]+\sKB a frame/.test(line) && shown && sizes.every((t) => /KB$/.test(t)) && kb(sizes[0]) < kb(sizes[2]) && kb(sizes[1]) < kb(sizes[2]) && tiles.length >= 10 && closed && back === 'diorama-details-open')) fails.push(`blobscape pixel diorama details: ${JSON.stringify({ line, shown, sizes, tiles, closed, back })}`)
        else ok(`blobscape pixel diorama: Full details opens a panel of ${tiles.length} readouts (description ${sizes[0]}, picture ${sizes[1]}, splats ${sizes[2]}), and Escape closes it and gives focus back`)
      }
      // How it's made: five steps under the view, each drawing the scene its own way; Done puts the page back as it was
      {
        const draw = () => d.page.evaluate(async () => { const s = window.__diorama.stage; await s.frame(2); await s.frame(2) })
        // how much of the picture is drawn, and how far its colors are from gray
        const seen = () => d.page.evaluate(async () => {
          const s = window.__diorama.stage
          await s.frame(2)
          const c = document.querySelector('[data-testid=diorama-view]')
          const t = document.createElement('canvas'); t.width = 160; t.height = 120
          const g = t.getContext('2d', { willReadFrequently: true }); g.drawImage(c, 0, 0, 160, 120)
          const px = g.getImageData(0, 0, 160, 120).data
          let lit = 0, hue = 0
          for (let i = 0; i < px.length; i += 4) { if (px[i] + px[i + 1] + px[i + 2] > 90) { lit++; hue += Math.max(px[i], px[i + 1], px[i + 2]) - Math.min(px[i], px[i + 1], px[i + 2]) } }
          return { lit, hue: lit ? hue / lit : 0, art: !!s.artSize }
        })
        await d.page.getByTestId('diorama-tour-open').click()
        const tour = d.page.getByTestId('diorama-tour')
        const steps = []
        for (let i = 0; i < 5; i++) {
          await d.page.waitForFunction((n) => document.querySelector('[data-testid=diorama-tour] p')?.textContent.startsWith(`${n} of 5`), i + 1, { timeout: 10000 }).catch(() => {})
          await d.page.waitForTimeout(250)
          await draw()
          const words = await tour.locator('p').innerText().catch(() => '')
          let spot = ''
          if (i === 3) {
            spot = await d.page.waitForFunction(() => document.querySelector('[data-testid=diorama-magnifier]')?.dataset.spot, null, { timeout: 30000 }).then((h) => h.jsonValue(), () => '')
            await d.page.screenshot({ path: join(shots, 'blobscape-pixel-diorama-tour.png') })
            await axe(d.page, 'blobscape pixel diorama how it is made')
          }
          steps.push({ words, spot, focus: await d.page.evaluate(() => document.activeElement?.textContent), ...await seen() })
          if (i < 4) await d.page.getByRole('button', { name: 'Next', exact: true }).click()
        }
        await d.page.getByRole('button', { name: 'Done' }).click()
        const back = await d.page.waitForFunction(() => document.activeElement?.getAttribute('data-testid') === 'diorama-tour-open', null, { timeout: 5000 }).then(() => true, () => false)
        const after = await seen()
        const [shapes, blobs, paint, samples, finish] = steps
        const good = steps.every((s, i) => s.words.startsWith(`${i + 1} of 5`)) && !shapes.art && !blobs.art && !paint.art && samples.art && finish.art
          && shapes.hue < 25 && blobs.lit < shapes.lit * 0.95 && blobs.lit > 200 && paint.hue > shapes.hue * 1.5 && /^\d+,\d+$/.test(samples.spot)
          && steps.slice(0, 4).every((s) => s.focus === 'Next') && finish.focus === 'Done' && back && after.art
        if (!good) fails.push(`blobscape pixel diorama how it's made: ${JSON.stringify({ steps, back, after })}`)
        else ok(`blobscape pixel diorama: How it's made walks five steps (clay, one blob in eight at ${Math.round((blobs.lit / shapes.lit) * 100)}% of the clay's cover, paint, four samples with its magnifier, the finish), keeps the keyboard on the way forward, and Done puts the picture and focus back`)
      }
      const strip = () => [...document.querySelectorAll('[data-testid=palette-strip] span')].map((e) => e.style.background).join()
      const before = await d.page.evaluate(strip)
      // through the picker: its search finds the windmill, which is further down the list than the cards drawn at first
      await d.page.getByTestId('diorama-picker-open').click()
      await d.page.getByTestId('scene-search').fill('windm')
      await d.page.waitForSelector('[data-testid=scene-picker] [data-scene=windmill]', { timeout: 10000 }).catch(() => {})
      const justAfter = await d.page.evaluate(() => {
        document.querySelector('[data-testid=scene-picker] [data-scene=windmill]').click()
        return [...document.querySelectorAll('[data-testid=palette-strip] span')].map((e) => e.style.background).join()
      }).catch(() => '')
      const changed = await d.page.waitForFunction((was) => { const now = [...document.querySelectorAll('[data-testid=palette-strip] span')].map((e) => e.style.background).join(); return !!window.__diorama && now !== was }, before, { timeout: 90000 }).then(() => true, () => false)
      if (!before || justAfter !== before || !changed) fails.push(`blobscape pixel diorama: on picking another scene the palette ${justAfter !== before ? 'changed before the scene did' : 'never changed'}`)
      else ok('blobscape pixel diorama: a newly picked scene brings its palette only when it reaches the view')
      // the scene picker: a modal of every scene's card that opens on the playing one with the search ready, loads still
      // pictures only for the cards near the screen, and is worked from the search box by typing, the arrows and Enter
      {
        const picker = d.page.getByTestId('scene-picker')
        const current = () => d.page.getByTestId('diorama-current').innerText().catch(() => '')
        const marked = () => d.page.evaluate(() => document.querySelector('[data-testid=scene-picker] [data-marked]')?.dataset.scene)
        const gallery = await d.page.locator('[data-testid=diorama-loops], [data-testid=diorama-gallery]').count()
        const chips = await d.page.getByRole('button', { name: 'Lighthouse', exact: true }).count()
        await d.page.getByTestId('diorama-picker-open').click()
        const opened = await picker.evaluate((el) => el.open && el.matches(':modal')).catch(() => false)
        const focused = await d.page.evaluate(() => document.activeElement?.dataset.testid === 'scene-search')
        const first = await d.page.evaluate(() => {
          const cards = [...document.querySelectorAll('[data-testid=scene-picker] [role=option]')]
          const playing = cards.filter((c) => c.getAttribute('aria-selected') === 'true').map((c) => c.dataset.scene)
          return { cards: cards.length, playing, lazy: cards.every((c) => c.querySelector('img')?.loading === 'lazy') }
        })
        const loaded = await d.page.waitForFunction(() => { const im = [...document.querySelectorAll('[data-testid=scene-picker] img')].slice(0, 4); return im.length === 4 && im.every((i) => i.complete && i.naturalWidth) }, null, { timeout: 30000 }).then(() => true, () => false)
        await d.page.screenshot({ path: join(shots, 'blobscape-pixel-diorama-picker.png') })
        if (opened) await axe(d.page, 'blobscape pixel diorama scene picker')
        // scrolling to the end brings the rest of the cards (the playing scene's own batch may already be the last: scenes are listed newest first)
        await d.page.evaluate(() => { const l = document.querySelector('[data-testid=scene-picker] [role=listbox]').parentElement; l.scrollTo(0, l.scrollHeight) })
        const total = await d.page.waitForFunction((was) => { const l = document.querySelector('[data-testid=scene-picker] [role=listbox]'); l.parentElement.scrollTo(0, l.parentElement.scrollHeight); const n = l.children.length; return n >= was && !l.nextElementSibling ? n : 0 }, first.cards, { timeout: 15000 }).then((h) => h.jsonValue(), () => 0)
        // the arrows move the mark from the playing scene, typing narrows the list, Enter opens the one marked
        const from = await marked()
        await d.page.keyboard.press('ArrowDown')
        const down = await marked()
        await d.page.keyboard.press('ArrowUp')
        const up = await marked()
        await d.page.keyboard.type('zzzz')
        const none = await d.page.getByTestId('scene-count').innerText()
        await d.page.getByTestId('scene-search').fill('snail')
        const narrowed = await picker.locator('[role=option]').count()
        const said = await d.page.getByTestId('scene-count').innerText()
        await d.page.keyboard.press('Enter')
        const picked = await d.page.waitForFunction(() => location.search.includes('scene=snail') && !document.querySelector('[data-testid=scene-picker]').open && document.activeElement?.dataset.testid === 'diorama-picker-open', null, { timeout: 20000 }).then(() => true, () => false)
        const named = await current()
        // previous and next step through the list beside the button
        await d.page.getByTestId('diorama-next').click()
        const next = [await current(), await d.page.evaluate(() => new URL(location.href).searchParams.get('scene'))]
        await d.page.getByTestId('diorama-previous').click()
        const prev = [await current(), await d.page.evaluate(() => new URL(location.href).searchParams.get('scene'))]
        // on a phone the picker is the whole screen, and Escape closes it
        await d.page.setViewportSize({ width: 390, height: 780 })
        await tabClick(d.page.getByTestId('diorama-picker-open'))
        const phone = await picker.evaluate((el) => { const r = el.getBoundingClientRect(); return el.open && Math.round(r.width) === innerWidth && Math.round(r.height) === innerHeight })
        await d.page.screenshot({ path: join(shots, 'blobscape-pixel-diorama-picker-phone.png') })
        await d.page.keyboard.press('Escape')
        const closed = await picker.evaluate((el) => !el.open)
        await d.page.setViewportSize({ width: 1280, height: 900 })
        const good = !gallery && !chips && opened && focused && first.cards >= 12 && first.cards <= total && first.lazy && first.playing.join() === 'windmill' && loaded
          && from === 'windmill' && down && down !== from && up === from && /^No scene matches/.test(none) && narrowed === 1 && /^1 of \d+ scenes/.test(said)
          && picked && named === 'Snail house' && next[1] && next[1] !== 'snail' && next[0] !== named && prev.join() === 'Snail house,snail' && phone && closed
        if (!good) fails.push(`blobscape pixel diorama scene picker: ${JSON.stringify({ gallery, chips, opened, focused, first, loaded, total, from, down, up, none, narrowed, said, picked, named, next, prev, phone, closed })}`)
        else ok(`blobscape pixel diorama: Select a Scene opens a modal of ${total} cards (${first.cards} at first, any others as it scrolls) on the playing scene with the search ready; arrows, typing and Enter pick one, previous and next step through, and on a phone it fills the screen`)
      }
      // a scene description opened from a file is drawn as one more scene, and a broken one says where it is broken
      {
        const { BEE } = await import('../../../src/blobscape/diorama/scenes/bee.ts')
        const input = d.page.getByTestId('diorama-model'), note = d.page.getByTestId('diorama-model-note')
        const said = (re) => d.page.waitForFunction((src) => new RegExp(src).test(document.querySelector('[data-testid=diorama-model-note]')?.textContent ?? ''), re.source, { timeout: 30000 }).then(() => note.innerText(), () => note.innerText())
        await d.page.evaluate(() => scrollTo(0, 0))
        await input.setInputFiles({ name: 'broken.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...BEE, loop: 'long', parts: [{ ...BEE.parts[0], shape: { kind: 'cloud' } }, ...BEE.parts.slice(1)] })) })
        const refused = await said(/^Could not open broken\.json/)
        const still = await d.page.evaluate(() => location.search.includes('scene=snail'))
        await input.setInputFiles({ name: 'bee.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ ...BEE, name: 'Opened bee' })) })
        const opened = await said(/^Opened bee\.json/)
        const drawn = await d.page.waitForFunction(() => document.querySelector('[data-testid=diorama-view]')?.getAttribute('aria-label')?.startsWith('Opened bee') && window.__diorama?.blobs() > 5000, null, { timeout: 120000 }).then(() => true, () => false)
        const chip = (await d.page.getByTestId('diorama-current').innerText().catch(() => '')) === 'Opened bee' ? 1 : 0
        if (!(/loop: /.test(refused) && /parts\[0\]/.test(refused) && still && /224 parts/.test(opened) && drawn && chip === 1)) fails.push(`blobscape pixel diorama open a description: ${JSON.stringify({ refused, still, opened, drawn, chip })}`)
        else ok('blobscape pixel diorama: a broken description is turned away with where it is broken, and a sound one opens as one more scene')
      }
      await d.ctx.close()
    },
  },
  {
    name: 'diorama-transition',
    about: 'Diorama: changing scenes with a wipe lays the old picture over the new scene and wipes it away left to right; a cut lays nothing',
    entries: ['src/blobscape/PixelDiorama.tsx', 'src/blobscape/diorama/transitionOverlay.ts', 'src/splat-core/transition.ts'],
    async run({ shots, join, fails, ok, open }) {
      for (const kind of ['wipe', 'cut']) {
        const d = await open(`/experiments/diorama/?engine=old&offscreen=1&style=pixel&scene=campfire&detail=chunky&transition=${kind}`, { viewport: { width: 1280, height: 900 } })
        const p = d.page
        await p.waitForFunction(() => window.__diorama, null, { timeout: 90000 }).catch(() => {})
        await p.evaluate(async () => { const s = window.__diorama.stage; window.__stageKept = s; await s.frame(0.5); await s.frame(0.6) })
        const first = await p.evaluate(() => window.__stageKept.time)
        await p.getByTestId('diorama-next').click()
        // the overlay at each moment: hidden, or how much of its left and right quarters is covered. It is read before
        // the stage's clock is moved on: off screen the transition keeps that clock, and the overlay is drawn on the
        // next animation frame, which may or may not come while a slow frame is drawn. Read after the clock moved, the
        // first look saw the wipe already begun on some runs and never the view wholly covered.
        const look = () => p.evaluate(async () => {
          const s = window.__stageKept
          const el = document.querySelector('[data-testid=diorama-transition]')
          let o = null
          if (el && !el.hidden) {
            const t = document.createElement('canvas'); t.width = 64; t.height = 48
            const g = t.getContext('2d', { willReadFrequently: true }); g.drawImage(el, 0, 0, 64, 48)
            const px = g.getImageData(0, 0, 64, 48).data
            const share = (x0, x1) => { let n = 0, on = 0; for (let y = 0; y < 48; y++) for (let x = x0; x < x1; x++) { n++; if (px[(y * 64 + x) * 4 + 3] > 128) on++ } return on / n }
            o = { left: share(0, 16), right: share(48, 64) }
          }
          await s.frame(s.time + 0.08)
          return o
        })
        const seen = []
        let ended = false
        const until = Date.now() + 300000
        while (Date.now() < until) {
          const o = await look()
          if (o) seen.push(o)
          else if (seen.length) { ended = true; break }
          if (kind === 'cut' && await p.evaluate(() => window.__stageKept.time) > first + 1.6) break
          await p.waitForTimeout(40)
        }
        if (kind === 'cut') {
          if (seen.length) fails.push(`blobscape diorama transition: a cut laid an overlay ${JSON.stringify(seen.slice(0, 3))}`)
          else ok('blobscape diorama transition: a cut lays nothing over the view')
          continue
        }
        const whole = seen.some((o) => o.left > 0.95 && o.right > 0.95)
        const wiping = seen.some((o) => o.left < 0.05 && o.right > 0.95)
        if (whole && wiping && ended) ok(`blobscape diorama transition: the wipe covered the view with the old picture, cleared it left to right and went (${seen.length} looks)`)
        else fails.push(`blobscape diorama transition: wipe ${JSON.stringify({ whole, wiping, ended, looks: seen.length, some: seen.filter((_, i) => i % Math.max(1, Math.floor(seen.length / 6)) === 0) })}`)
        await p.screenshot({ path: join(shots, 'blobscape-diorama-transition.png') })
      }
    },
  },
].map((c) => ({ ...c, legacy: true }))
