// The pages on the new pixel renderer (#507, #508): Diorama and Scene Creator, at their own addresses.
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { root } from '../lib.mjs'
import { deskSplat } from './creator.mjs'

/** Scene descriptions with a file of their own: a change to one runs just that scene (the rest are made from props). */
const SCENE_FILES = readdirSync(join(root, 'src/blobscape/diorama/scenes')).filter((f) => /^[a-z-]+\.ts$/.test(f)).map((f) => f.slice(0, -3))
/** Every scene in a few lanes, dealt by their place in the page's own list, so a new scene is checked with no change here. */
const LANES = 3

/** In the page: draw the moment `t`, keep the picture as `window.__last`, and say how much of it is scene and how bright it is. */
function grabIn({ t, hook, view }) {
  {
    const h = window[hook]
    h.draw(t)
    const px = h.read ? h.read() : h.stage.read()
    const c = document.querySelector(`[data-testid=${view}] canvas`)
    const w = c.width, hh = c.height
    window.__last = { w, h: hh, px }
    // the backdrop is a gradient top to bottom: a pixel unlike both ends of its own row is scene
    let scene = 0, light = 0
    const colors = new Set()
    for (let y = 0; y < hh; y++) {
      const l = y * w * 4, r = (y * w + w - 1) * 4
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        const dl = Math.abs(px[i] - px[l]) + Math.abs(px[i + 1] - px[l + 1]) + Math.abs(px[i + 2] - px[l + 2])
        const dr = Math.abs(px[i] - px[r]) + Math.abs(px[i + 1] - px[r + 1]) + Math.abs(px[i + 2] - px[r + 2])
        if (dl > 40 && dr > 40) scene++
        light += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
        if (colors.size < 5000) colors.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2])
      }
    }
    return { w, h: hh, scene: scene / (w * hh), light: light / (w * hh * 255), colors: colors.size }
  }
}

/** In the page: the share of pixels where `window.__last` differs from the picture kept as `window[name]` (all of them when the sizes differ). */
function differIn(name) {
  {
    const a = window.__last, b = window[name]
    if (!a || !b) return -1
    if (a.w !== b.w || a.h !== b.h) return 1
    let n = 0
    for (let i = 0; i < a.px.length; i += 4) if (Math.abs(a.px[i] - b.px[i]) + Math.abs(a.px[i + 1] - b.px[i + 1]) + Math.abs(a.px[i + 2] - b.px[i + 2]) > 12) n++
    return n / (a.w * a.h)
  }
}

const pct = (x) => `${(x * 100).toFixed(1)}%`

/**
 * Scrolls a picker's list to its end a wheel step at a time and says whether its scrollTop ever went back to 0 after it
 * had left the top (the list once jumped back up each time more cards came in), how far it got and how many cards it drew.
 */
async function scrollPicker(page, testid) {
  const list = page.locator(`[data-testid=${testid}] [role=group]`)
  await list.waitFor()
  const box = await list.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  let left = false, jumped = false, top = 0
  for (let i = 0; i < 60; i++) {
    await page.mouse.wheel(0, 600)
    await page.waitForTimeout(120)
    const [now, end] = await list.evaluate((e) => [e.scrollTop, e.scrollTop + e.clientHeight >= e.scrollHeight - 2])
    if (now > 0) left = true
    else if (left) jumped = true
    top = now
    if (end && i > 3 && !(await page.locator(`[data-testid=${testid}] [role=group] > div[aria-hidden]`).count())) break
  }
  const cards = await list.locator('[role=option]').count()
  return { jumped, top: Math.round(top), cards }
}

/** Remembers a failure in the tab before the page loads, as the page does when its graphics are lost. */
const crashed = (page) => page.addInitScript(() => { try { if (!sessionStorage.getItem('blobscape-test-crash-set')) { sessionStorage.setItem('blobscape-crashed', JSON.stringify({ page: location.pathname.startsWith('/scene-creator') ? 'creator' : 'diorama', detail: 'finest', weather: 'heavy-snow' })); sessionStorage.setItem('blobscape-test-crash-set', '1') } } catch { /* none */ } })

export default [
  {
    name: 'diorama-next',
    core: true,
    smoke: true,
    about: 'Diorama on the new pixel renderer: draws, one moment twice is one picture, four tabs on a phone, styles change the picture (engraving, woodcut and stipple too), night is darker than morning, the lighthouse starts at night, weather goes in the address',
    entries: ['src/blobscape/DioramaNext.tsx'],
    async run({ shots, join, fails, ok, open, axe }) {
      // four tabs on one line on a phone (nothing needs to be drawn for this)
      {
        const m = await open('/experiments/diorama/?offscreen=1&scene=windmill&detail=standard', { viewport: { width: 412, height: 900 } })
        const tabs = m.page.locator('section[aria-label=Options] [role=tab]')
        await tabs.first().waitFor({ timeout: 60000 })
        const names = (await tabs.allTextContents()).map((s) => s.trim())
        const tops = await tabs.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)))
        const wide = await m.page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)
        if (names.join() !== 'Scene,Style,Export,View' || new Set(tops).size !== 1 || !wide) fails.push(`diorama-next: tabs at 412 px ${JSON.stringify({ names, tops, wide })}`)
        else ok('diorama-next: four tabs (Scene, Style, Export, View) on one line at 412 px, no sideways scroll')
        await m.ctx.close()
      }
      // the lighthouse opens at night, and offers no "Scene's own"
      {
        const l = await open('/experiments/diorama/?offscreen=1&scene=lighthouse&detail=standard', { viewport: { width: 1280, height: 900 } })
        const time = l.page.getByTestId('diorama-next-time')
        await time.waitFor({ state: 'attached', timeout: 60000 })
        const value = await time.inputValue()
        const labels = (await time.locator('option').allTextContents()).map((s) => s.trim())
        if (value !== 'night' || labels.includes("Scene's own")) fails.push(`diorama-next: the lighthouse's time ${JSON.stringify({ value, labels })}`)
        else ok(`diorama-next: the lighthouse starts at Night with no "Scene's own" (${labels.join(', ')})`)
        await l.ctx.close()
      }
      const d = await open('/experiments/diorama/?offscreen=1&scene=windmill&detail=standard', { viewport: { width: 1280, height: 900 } })
      const p = d.page
      const up = await p.waitForFunction(() => window.__dioramaNext?.ready, null, { timeout: 300000 }).then(() => true, () => false)
      if (!up) {
        fails.push(`diorama-next: never ready (status "${await p.getByTestId('diorama-next-status').innerText().catch(() => '')}")`)
        return
      }
      const grab = (t) => p.evaluate(grabIn, { t, hook: '__dioramaNext', view: 'diorama-next-view' })
      const keep = (name) => p.evaluate((name) => { window[name] = window.__last }, name)
      const differ = (name) => p.evaluate(differIn, name)
      // a new cut has arrived (a time of day cuts again): the player is made afresh for it
      const cutAgain = async (pick) => {
        await p.evaluate(() => { window.__oldPlayer = window.__dioramaNext.player })
        await pick()
        return p.waitForFunction(() => window.__dioramaNext.player && window.__dioramaNext.player !== window.__oldPlayer && !document.querySelector('[data-testid=diorama-next-loading]'), null, { timeout: 300000 }).then(() => true, () => false)
      }
      const settle = () => p.waitForTimeout(400)

      // drawn, and not blank
      const first = await grab(2)
      if (!(first.scene > 0.08 && first.colors > 16)) fails.push(`diorama-next: the windmill looks blank ${JSON.stringify(first)}`)
      else ok(`diorama-next: the windmill drawn at ${first.w} × ${first.h}, ${pct(first.scene)} of it scene, ${first.colors} colors`)
      await keep('__once')
      await grab(2)
      const twice = await differ('__once')
      if (twice !== 0) fails.push(`diorama-next: one moment drawn twice differs in ${pct(twice)} of pixels`)
      else ok('diorama-next: one moment drawn twice is the same picture')

      // styles: each changes the picture; the engravings regressed once to plain pixel art (their ink pass was dropped)
      await p.getByRole('tab', { name: 'Style' }).click()
      const styles = p.getByTestId('diorama-next-styles')
      await grab(2); await keep('__pixel')
      const byStyle = {}
      for (const id of ['cel', 'engraving', 'woodcut', 'stipple', 'halftone']) {
        await styles.selectOption(id)
        await settle()
        await grab(2)
        byStyle[id] = await differ('__pixel')
        if (id === 'engraving') await p.screenshot({ path: join(shots, 'blobscape-diorama-next-engraving.png') })
      }
      const flat = Object.entries(byStyle).filter(([, v]) => !(v > 0.1)).map(([k]) => k)
      if (flat.length) fails.push(`diorama-next: these styles hardly change the pixel art picture ${JSON.stringify(byStyle)}`)
      else ok(`diorama-next: every style tried changes the picture from pixel art (${Object.entries(byStyle).map(([k, v]) => `${k} ${pct(v)}`).join(', ')})`)
      const address = await p.evaluate(() => location.search)
      if (!/style=halftone/.test(address)) fails.push(`diorama-next: the style is not in the address (${address})`)
      await styles.selectOption('pixel')
      await settle()

      // night is darker than morning
      await p.getByRole('tab', { name: 'Scene' }).click()
      const time = p.getByTestId('diorama-next-time')
      const lightAt = async (id) => {
        const came = await cutAgain(() => time.selectOption(id))
        await settle()
        return came ? (await grab(2)).light : NaN
      }
      const morning = await lightAt('morning'), night = await lightAt('night')
      if (!(night < morning * 0.8)) fails.push(`diorama-next: night is not darker than morning ${JSON.stringify({ morning, night })}`)
      else ok(`diorama-next: night (${night.toFixed(3)}) is darker than morning (${morning.toFixed(3)})`)
      await cutAgain(() => time.selectOption(''))

      // a weather picked goes in the address, and the scene is drawn under it
      await p.getByTestId('diorama-next-weather').selectOption('weather:rain')
      const kept = await p.waitForFunction(() => /[?&]weather=rain\b/.test(location.search), null, { timeout: 30000 }).then(() => true, () => false)
      await settle()
      const rain = await grab(2)
      if (!kept) fails.push(`diorama-next: rain is not in the address (${await p.evaluate(() => location.search)})`)
      else if (!(rain.scene > 0.05)) fails.push(`diorama-next: under rain the picture looks blank ${JSON.stringify(rain)}`)
      else ok('diorama-next: rain picked goes in the address as weather=rain and the scene draws under it')

      await p.screenshot({ path: join(shots, 'blobscape-diorama-next.png') })
      await axe(p, 'diorama-next')
      await d.ctx.close()

      // the scene picker, on a phone: scrolled to its end it never jumps back to the top as more cards come in
      {
        const m = await open('/experiments/diorama/?offscreen=1&scene=windmill&detail=standard', { viewport: { width: 412, height: 915 }, isMobile: true, hasTouch: true })
        await m.page.getByTestId('diorama-next-picker').click()
        const r = await scrollPicker(m.page, 'scene-picker')
        if (r.jumped || !(r.top > 0) || !(r.cards > 12)) fails.push(`diorama-next: scrolling the scene picker ${JSON.stringify(r)}`)
        else ok(`diorama-next: the scene picker scrolls to its end (${r.cards} cards, at ${r.top} px) and never jumps back to the top`)
        await m.ctx.close()
      }

      // playing (not off screen): the scene holds still while the picker is open, and plays on when it closes
      {
        const l = await open('/experiments/diorama/?scene=windmill&detail=standard', { viewport: { width: 1280, height: 900 } })
        const lp = l.page
        await lp.waitForFunction(() => window.__dioramaNext?.ready, null, { timeout: 300000 }).catch(() => {})
        const playingNow = () => lp.evaluate(() => window.__dioramaNext.stage.playing)
        const before = await playingNow()
        await lp.getByTestId('diorama-next-picker').click()
        await lp.getByTestId('scene-picker').waitFor()
        await lp.waitForTimeout(300)
        const during = await playingNow()
        await lp.getByRole('button', { name: 'Close the scene list' }).click()
        await lp.waitForTimeout(300)
        const after = await playingNow()
        if (!(before === true && during === false && after === true)) fails.push(`diorama-next: playing round the picker ${JSON.stringify({ before, during, after })}`)
        else ok('diorama-next: the scene holds still while the picker is open and plays on when it closes')
        await l.ctx.close()
      }

      // a failure remembered in the tab: the page opens at Standard with no weather, and says so
      {
        const c = await open('/experiments/diorama/?offscreen=1&scene=windmill&detail=finest&weather=heavy-snow', { viewport: { width: 1280, height: 900 } })
        await crashed(c.page)
        await c.page.reload({ waitUntil: 'load' })
        const note = await c.page.getByTestId('diorama-next-lighter').waitFor({ timeout: 60000 }).then(() => true, () => false)
        await c.page.getByRole('tab', { name: 'View' }).click()
        const detail = await c.page.getByTestId('diorama-next-detail').inputValue().catch(() => '')
        const address = await c.page.evaluate(() => location.search)
        if (!(note && detail === 'standard' && !/detail=finest|heavy-snow/.test(address))) fails.push(`diorama-next: opened after a remembered failure ${JSON.stringify({ note, detail, address })}`)
        else ok('diorama-next: after a remembered failure the page opens at Standard with no weather, and a note says so')
        await axe(c.page, 'diorama-next opened lighter')
        await c.ctx.close()
      }
    },
  },
  {
    name: 'scene-creator-next',
    core: true,
    smoke: true,
    about: 'Scene Creator on the new pixel renderer: the koi pond opens joined and drawn, a prop added from Props and taken back by Undo, Turn changes the picture, a weather picked goes in the project, a splat scan opens as the land and a prop stands on its tabletop, and the scan scene comes back after a reload and from its saved file in a fresh browser',
    entries: ['src/blobscape/SceneCreatorNext.tsx', 'src/blobscape/creator/scanLand.ts', 'src/blobscape/creator/openModel.ts'],
    async run({ shots, join, fails, ok, open, axe }) {
      // a coarse pointer starts on Standard detail, which software rendering can manage
      const c = await open('/scene-creator/?offscreen=1&scene=koi', { viewport: { width: 1280, height: 900 }, isMobile: true, hasTouch: true })
      const p = c.page
      const up = await p.waitForFunction(() => window.__creatorNext?.ready, null, { timeout: 400000 }).then(() => true, () => false)
      if (!up) {
        fails.push(`scene-creator-next: never ready (status "${await p.getByTestId('creator-next-status').innerText().catch(() => '')}")`)
        return
      }
      const grab = (t) => p.evaluate(grabIn, { t, hook: '__creatorNext', view: 'creator-next-view' })
      const keep = (name) => p.evaluate((name) => { window[name] = window.__last }, name)
      const differ = (name) => p.evaluate(differIn, name)
      const count = () => p.evaluate(() => ({ props: window.__creatorNext.project()?.props.length ?? -1, pieces: window.__creatorNext.pieces }))
      const mode = (name) => p.getByRole('tablist', { name: 'Scene Creator modes' }).getByRole('tab', { name }).click()

      const first = await grab(1)
      const start = await count()
      if (!(first.scene > 0.08 && first.colors > 16 && start.props > 0 && start.pieces === start.props + 1)) fails.push(`scene-creator-next: the koi pond ${JSON.stringify({ ...first, ...start })}`)
      else ok(`scene-creator-next: the koi pond opens as its land and ${start.props} props joined into one scene and drawn (${pct(first.scene)} scene, ${first.colors} colors)`)

      // a prop from Props, then Undo takes it back
      await mode('Props')
      // the cards are drawn a batch at a time: a few at first, more as the panel is scrolled to its end
      {
        const cards = () => p.locator('[data-testid^=creator-next-card-]').count()
        const at = await cards()
        await p.locator('section[aria-label="Tools and settings"] > div').evaluate((e) => { e.scrollTop = e.scrollHeight })
        await p.waitForTimeout(400)
        const more = await cards()
        if (!(at > 0 && at <= 24 && more > at)) fails.push(`scene-creator-next: Props' cards in batches ${JSON.stringify({ at, more })}`)
        else ok(`scene-creator-next: Props draws ${at} cards at first and ${more} once scrolled down`)
      }
      const card = async (id, q) => {
        await p.getByTestId('creator-next-search').fill(q)
        await p.getByTestId(`creator-next-card-${id}`).click()
        await p.getByTestId('creator-next-search').fill('')
      }
      await card('kit-boulder', 'boulder')
      const added = await p.waitForFunction((n) => { const h = window.__creatorNext; return h.project()?.props.length === n + 1 && h.pieces === n + 2 }, start.props, { timeout: 300000 }).then(() => true, () => false)
      await p.getByTestId('creator-next-undo').click()
      const undone = await p.waitForFunction((n) => { const h = window.__creatorNext; return h.project()?.props.length === n && h.pieces === n + 1 }, start.props, { timeout: 120000 }).then(() => true, () => false)
      if (!(added && undone)) fails.push(`scene-creator-next: add and undo ${JSON.stringify({ added, undone, now: await count() })}`)
      else ok(`scene-creator-next: a boulder from Props makes ${start.props + 1} props, Undo takes it back to ${start.props}`)

      // a creature from Props is cut with its whole skin and plays its standing move: two moments differ
      await card('creature-fox', 'fox')
      const fox = await p.waitForFunction((n) => { const h = window.__creatorNext; return h.ready && h.project()?.props.length === n + 1 && h.pieces === n + 2 }, start.props, { timeout: 300000 }).then(() => true, () => false)
      if (!fox) fails.push(`scene-creator-next: the fox never came ${JSON.stringify(await count())}`)
      else {
        // its bones are the joined scene's last: how far they move between two moments of its standing move
        const at = (t) => p.evaluate((t) => { const h = window.__creatorNext; h.draw(t); return Array.from(h.stage.skeleton.matrix.slice(-14 * 16)) }, t)
        const skinned = await p.evaluate(() => !!window.__creatorNext.stage.scene?.skin)
        const [a, b] = [await at(0.5), await at(2.5)]
        const moved = Math.max(...a.map((v, k) => Math.abs(v - b[k])))
        await grab(2.5)
        await p.screenshot({ path: join(shots, 'blobscape-scene-creator-next-fox.png') })
        if (!(skinned && moved > 0.01)) fails.push(`scene-creator-next: a fox set down ${JSON.stringify({ skinned, moved })}`)
        else ok(`scene-creator-next: a fox set down bends on its whole skin and moves (its bones up to ${moved.toFixed(3)} apart between two moments)`)
        await p.getByTestId('creator-next-undo').click()
        await p.waitForFunction((n) => { const h = window.__creatorNext; return h.project()?.props.length === n && h.pieces === n + 1 }, start.props, { timeout: 120000 }).catch(() => {})
      }

      // Turn on a picked prop changes the picture
      await grab(1); await keep('__before')
      await p.evaluate(() => window.__creatorNext.pick(0))
      await mode('Arrange')
      const turn = p.getByTestId('creator-next-picked').getByRole('slider', { name: 'Turn' })
      await turn.waitFor({ timeout: 30000 })
      const was = Number(await turn.inputValue())
      await turn.fill(String(was > 0 ? was - 90 : was + 90))
      await p.waitForTimeout(400)
      await grab(1)
      const turned = await differ('__before')
      if (!(turned > 0.0005)) fails.push(`scene-creator-next: turning the first prop changed ${pct(turned)} of the picture`)
      else ok(`scene-creator-next: turning the first prop by 90° changes ${pct(turned)} of the picture`)
      await p.keyboard.press('Escape')

      // a weather picked in Light goes in the project
      await mode('Light')
      await p.getByTestId('creator-next-weather').selectOption('weather:rain')
      const rained = await p.waitForFunction(() => window.__creatorNext.project()?.light?.recipe?.weather === 'rain', null, { timeout: 30000 }).then(() => true, () => false)
      if (!rained) fails.push(`scene-creator-next: rain is not in the project ${JSON.stringify(await p.evaluate(() => window.__creatorNext.project()?.light))}`)
      else ok('scene-creator-next: rain picked in Light goes in the project')
      await p.waitForTimeout(400)
      const wet = await grab(1)
      if (!(wet.scene > 0.05)) fails.push(`scene-creator-next: under rain the picture looks blank ${JSON.stringify(wet)}`)

      await p.screenshot({ path: join(shots, 'blobscape-scene-creator-next.png') })
      await axe(p, 'scene-creator-next')

      // the wheel zooms the view in a whole step and Reset view puts it back
      {
        const box = await p.getByTestId('creator-next-view').boundingBox()
        await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
        await p.mouse.wheel(0, -240)
        const zoomed = await p.waitForFunction(() => window.__creatorNext.stage.view.zoom > 1, null, { timeout: 5000 }).then(() => true, () => false)
        await p.getByTestId('creator-next-reset').click()
        const back = await p.waitForFunction(() => window.__creatorNext.stage.view.zoom === 1, null, { timeout: 5000 }).then(() => true, () => false)
        if (!(zoomed && back)) fails.push(`scene-creator-next: wheel zoom and Reset view ${JSON.stringify({ zoomed, back })}`)
        else ok('scene-creator-next: the wheel zooms the view a step and Reset view puts it back')
      }

      // Scene mode's two pickers: the scenes (Diorama's picker) and the empty lands, each searched, with axe while open
      await mode('Scene')
      await p.getByTestId('creator-next-scene-picker').click()
      const scenesOpen = await p.getByTestId('scene-picker').evaluate((el) => el.open && el.matches(':modal')).catch(() => false)
      await p.getByTestId('scene-search').fill('koi')
      const koiFound = await p.waitForSelector('[data-testid=scene-picker] [data-scene=koi]', { timeout: 10000 }).then(() => true, () => false)
      await axe(p, 'scene-creator-next scene picker')
      await p.getByRole('button', { name: 'Close the scene list' }).click()
      if (!(scenesOpen && koiFound)) fails.push(`scene-creator-next: the scene picker ${JSON.stringify({ scenesOpen, koiFound })}`)
      else ok('scene-creator-next: Select a Scene opens the scene picker and its search finds the koi pond')
      await p.getByTestId('creator-next-land-picker').click()
      const landsOpen = await p.getByTestId('land-picker').evaluate((el) => el.open && el.matches(':modal')).catch(() => false)
      const lands = await p.evaluate(() => [...document.querySelectorAll('[data-testid=land-picker] [role=option]')].map((o) => o.dataset.scene))
      await p.getByTestId('land-search').fill('snow')
      await p.waitForTimeout(200)
      const snowy = await p.evaluate(() => [...document.querySelectorAll('[data-testid=land-picker] [role=option]')].map((o) => o.dataset.scene))
      await p.screenshot({ path: join(shots, 'blobscape-scene-creator-next-lands.png') })
      await axe(p, 'scene-creator-next land picker')
      const landId = snowy[0] ?? lands[0]
      await p.evaluate((id) => document.querySelector(`[data-testid=land-picker] [data-scene="${id}"]`).click(), landId)
      const onLand = await p.waitForFunction((id) => { const pr = window.__creatorNext.project(); return pr?.land === id && pr.props.length === 0 }, landId, { timeout: 120000 }).then(() => true, () => false)
      if (!(landsOpen && lands.length > 3 && snowy.length > 0 && snowy.length < lands.length && onLand)) fails.push(`scene-creator-next: the land picker ${JSON.stringify({ landsOpen, lands: lands.length, snowy, landId, onLand })}`)
      else ok(`scene-creator-next: Select a Land lists ${lands.length} lands, "snow" finds ${snowy.length}, and picking ${landId} starts an empty scene on it`)

      // a splat scan from Open a file is the land of a new scene (#381), and a prop set on it stands on its tabletop
      await mode('Export')
      await p.getByTestId('creator-next-open').setInputFiles({ name: 'desk.splat', mimeType: 'application/octet-stream', buffer: deskSplat() })
      const scanned = await p.waitForFunction(() => { const h = window.__creatorNext; return !!h.ready && /^model-/.test(String(h.project()?.land)) && h.project()?.props.length === 0 && h.pieces === 1 }, null, { timeout: 300000 }).then(() => true, () => false)
      const desk = scanned ? await grab(1) : undefined
      if (!(scanned && desk.scene > 0.02)) fails.push(`scene-creator-next: a splat scan did not open as the land ${JSON.stringify({ scanned, desk, note: await p.getByTestId('creator-next-export-note').innerText().catch(() => '') })}`)
      else {
        await mode('Props')
        await card('kit-boulder', 'boulder')
        const stood = await p.waitForFunction(() => { const h = window.__creatorNext; return h.project()?.props.length === 1 && h.pieces === 2 }, null, { timeout: 300000 }).then(() => true, () => false)
        // it stands on the scan's ground (the leveled tabletop at 0, or the block on it), never under it
        const y = await p.evaluate(() => window.__creatorNext.project()?.props[0]?.at[1] ?? -1)
        await grab(1)
        await p.screenshot({ path: join(shots, 'blobscape-scene-creator-next-scan.png') })
        if (!(stood && y > -0.005)) fails.push(`scene-creator-next: a boulder on the scan ${JSON.stringify({ stood, y })}`)
        else ok(`scene-creator-next: a splat scan opens as the land (${pct(desk.scene)} scene) and a boulder set on it stands on its ground at ${y.toFixed(2)}`)

        // kept in this browser: a reload opens the scan scene again, the scan read back from the shelf
        const scanScene = (props) => p.waitForFunction((n) => { const h = window.__creatorNext; return !!h?.ready && /^model-/.test(String(h.project()?.land)) && h.project()?.props.length === n && h.pieces === n + 1 }, props, { timeout: 300000 }).then(() => true, () => false)
        await p.waitForTimeout(1500)
        await p.reload({ waitUntil: 'load' })
        const reopened = await scanScene(1)
        const again = reopened ? await grab(1) : undefined
        if (!(reopened && again.scene > 0.02)) fails.push(`scene-creator-next: the scan scene after a reload ${JSON.stringify({ reopened, again, status: await p.getByTestId('creator-next-status').innerText().catch(() => '') })}`)
        else ok(`scene-creator-next: a reload opens the scan scene again from this browser (${pct(again.scene)} scene)`)

        // saved as a file and opened in a browser that has never seen the scan: the file carries it
        await mode('Export')
        const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button', { name: 'Save as a file' }).click()])
        const file = join(shots, 'scene-creator-next-scan.blobscape.json')
        await dl.saveAs(file)
        const f = await open('/scene-creator/?offscreen=1&scene=koi', { viewport: { width: 1280, height: 900 }, isMobile: true, hasTouch: true })
        const fresh = await f.page.waitForFunction(() => window.__creatorNext?.ready, null, { timeout: 400000 }).then(() => true, () => false)
        if (fresh) {
          await f.page.getByRole('tablist', { name: 'Scene Creator modes' }).getByRole('tab', { name: 'Export' }).click()
          await f.page.getByTestId('creator-next-open').setInputFiles(file)
        }
        const carried = fresh && await f.page.waitForFunction(() => { const h = window.__creatorNext; return !!h.ready && /^model-/.test(String(h.project()?.land)) && h.project()?.props.length === 1 && h.pieces === 2 }, null, { timeout: 300000 }).then(() => true, () => false)
        const opened = carried ? await f.page.evaluate(grabIn, { t: 1, hook: '__creatorNext', view: 'creator-next-view' }) : undefined
        if (!(carried && opened.scene > 0.02)) fails.push(`scene-creator-next: the scan scene's file in a fresh browser ${JSON.stringify({ fresh, carried, opened, note: await f.page.getByTestId('creator-next-export-note').innerText().catch(() => '') })}`)
        else ok(`scene-creator-next: the scan scene saved as a file opens in a fresh browser with its scan and its boulder (${pct(opened.scene)} scene)`)

        // a scene description (what Diorama opens) comes in as a project of its own land and its marked props
        if (fresh) {
          const posts = '{"name":"Two posts","loop":4,"palette":["#1f2d55","#4a6fae","#1b3a2a","#c79a63","#f4f1e4","#0a0f1e"],"camera":{"target":[0,0.3,0],"distance":3,"azimuth":18,"elevation":13},"bones":[{"name":"post","at":[-0.4,0,0],"prop":"Post"},{"name":"lamp","at":[0.4,0,0],"prop":"Lamp"}],"parts":[{"paint":"#1f2d55","shape":{"kind":"box","at":[0,-0.05,0],"half":[1,0.05,1]}},{"bone":"post","paint":"#4a6fae","shape":{"kind":"box","at":[-0.4,0.3,0],"half":[0.06,0.3,0.06]}},{"bone":"lamp","paint":"#1b3a2a","shape":{"kind":"sphere","at":[0.4,0.2,0],"r":0.2}}]}'
          await f.page.getByTestId('creator-next-open').setInputFiles({ name: 'two-posts.json', mimeType: 'application/json', buffer: Buffer.from(posts) })
          const described = await f.page.waitForFunction(() => { const h = window.__creatorNext, pr = h.project(); return !!h.ready && pr?.name === 'Two posts' && typeof pr.land === 'object' && pr.props.length === 2 && h.pieces === 3 }, null, { timeout: 200000 }).then(() => true, () => false)
          const drawn = described ? await f.page.evaluate(grabIn, { t: 1, hook: '__creatorNext', view: 'creator-next-view' }) : undefined
          if (!(described && drawn.scene > 0.02)) fails.push(`scene-creator-next: a scene description from Open a file ${JSON.stringify({ described, drawn, note: await f.page.getByTestId('creator-next-export-note').innerText().catch(() => '') })}`)
          else ok(`scene-creator-next: a scene description from Open a file opens as its land and its two marked props (${pct(drawn.scene)} scene)`)
        }
        await f.ctx.close()
      }
      await c.ctx.close()

      // playing, on a bare land: the scene holds still while the land picker is open or Props' cards scroll, and plays on after
      {
        const l = await open('/scene-creator/?land=snowy-knoll', { viewport: { width: 1280, height: 900 } })
        const lp = l.page
        await lp.waitForFunction(() => window.__creatorNext?.stage, null, { timeout: 120000 }).catch(() => {})
        const playingNow = () => lp.evaluate(() => window.__creatorNext.stage.playing)
        const before = await playingNow()
        await lp.getByTestId('creator-next-land-picker').click()
        await lp.getByTestId('land-picker').waitFor()
        await lp.waitForTimeout(300)
        const picking = await playingNow()
        await lp.getByRole('button', { name: 'Close the land list' }).click()
        await lp.waitForTimeout(300)
        const closed = await playingNow()
        await lp.getByRole('tablist', { name: 'Scene Creator modes' }).getByRole('tab', { name: 'Props' }).click()
        const panel = lp.locator('section[aria-label="Tools and settings"] > div')
        await panel.evaluate((e) => { e.scrollTop += 300 })
        await lp.waitForTimeout(100)
        const scrolling = await playingNow()
        await lp.waitForTimeout(700)
        const rested = await playingNow()
        const r = { before, picking, closed, scrolling, rested }
        if (!(before && !picking && closed && !scrolling && rested)) fails.push(`scene-creator-next: playing round the land picker and Props' scrolling ${JSON.stringify(r)}`)
        else ok('scene-creator-next: the scene holds still while the land picker is open and while Props\' cards scroll, and plays on after')
        await l.ctx.close()
      }

      // a failure remembered in the tab: the page opens at Standard detail, and says so
      {
        const f = await open('/scene-creator/?offscreen=1&scene=koi', { viewport: { width: 1280, height: 900 } })
        await crashed(f.page)
        await f.page.reload({ waitUntil: 'load' })
        const note = await f.page.getByTestId('creator-next-lighter').waitFor({ timeout: 60000 }).then(() => true, () => false)
        await f.page.getByRole('tablist', { name: 'Scene Creator modes' }).getByRole('tab', { name: 'Style' }).click()
        const detail = await f.page.getByTestId('creator-next-detail').inputValue().catch(() => '')
        if (!(note && detail === 'standard')) fails.push(`scene-creator-next: opened after a remembered failure ${JSON.stringify({ note, detail })}`)
        else ok('scene-creator-next: after a remembered failure the page opens at Standard detail, and a note says so')
        await f.ctx.close()
      }
    },
  },
  {
    name: 'lava-lamp-next',
    about: 'Lava Lamp on the new pixel renderer (?engine=new): the lamp and its wax drawn, one moment drawn twice alike, a later moment differs, columns risen and masses up after warming, another wax color changes the picture, axe',
    entries: ['src/blobscape/LavaLampNext.tsx', 'src/blobscape/lavalamp/pixelLamp.ts', 'src/blobscape/lavalamp/waxFlow.ts', 'src/splat-engine/pixel/melt.ts'],
    async run({ shots, join, fails, ok, open, axe }) {
      const c = await open('/experiments/lava-lamp/?engine=new&offscreen=1&detail=standard&wax=lava', { viewport: { width: 1280, height: 900 } })
      const p = c.page
      const up = await p.waitForFunction(() => window.__lavaNext?.ready && !document.querySelector('[data-testid=lava-next-loading]'), null, { timeout: 300000 }).then(() => true, () => false)
      if (!up) {
        fails.push(`lava-lamp-next: never ready (status "${await p.getByTestId('lava-next-status').innerText().catch(() => '')}")`)
        return
      }
      const look = (s) => p.evaluate((s) => {
        const h = window.__lavaNext
        h.frame(s)
        const px = h.read(), colors = new Set()
        let warm = 0
        for (let i = 0; i < px.length; i += 4) {
          if (px[i] > 150 && px[i] > px[i + 2] + 60) warm++
          if (colors.size < 5000) colors.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2])
        }
        const n = px.length / 4, w = h.wax()
        window.__last = { w: n, h: 1, px }
        return { colors: colors.size, warm: warm / n, blobs: w.blobs, events: w.events }
      }, s)
      const keep = (name) => p.evaluate((name) => { window[name] = window.__last }, name)
      const differ = (name) => p.evaluate(differIn, name)
      const first = await look(20)
      if (!(first.colors > 24 && first.warm > 0.01)) fails.push(`lava-lamp-next: the lamp looks blank ${JSON.stringify(first)}`)
      else ok(`lava-lamp-next: the lamp and its wax drawn (${first.colors} colors, ${pct(first.warm)} warm pixels)`)
      await keep('__once')
      await look(20)
      const twice = await differ('__once')
      if (twice !== 0) fails.push(`lava-lamp-next: one moment drawn twice differs in ${pct(twice)} of pixels`)
      else ok('lava-lamp-next: one moment drawn twice is the same picture')
      const later = await look(35)
      const moved = await differ('__once')
      if (!(moved > 0.002)) fails.push(`lava-lamp-next: the wax did not move between 20 s and 35 s (${pct(moved)})`)
      else ok(`lava-lamp-next: 15 s on the picture has moved (${pct(moved)} of pixels)`)
      if (!(later.blobs >= 1 && later.events.buds >= 3 && later.events.joins >= 1)) fails.push(`lava-lamp-next: ${later.blobs} masses up after warming ${JSON.stringify(later.events)}`)
      else ok(`lava-lamp-next: ${later.blobs} masses up after warming (${later.events.buds} columns pinched off, ${later.events.joins} joins)`)
      await p.screenshot({ path: join(shots, 'blobscape-lava-lamp-next.png') })
      await keep('__red')
      await p.evaluate(() => window.__lavaNext.color('acid'))
      await p.waitForTimeout(300)
      await look(35)
      const recolored = await differ('__red')
      if (!(recolored > 0.02)) fails.push(`lava-lamp-next: another wax color hardly changed the picture (${pct(recolored)})`)
      else ok(`lava-lamp-next: acid green changes ${pct(recolored)} of pixels`)
      if (await p.getByTestId('lava-next-failed').count()) fails.push(`lava-lamp-next: the failure line shows "${await p.getByTestId('lava-next-failed').innerText()}"`)
      await axe(p, 'lava-lamp-next')
      await c.ctx.close()
    },
  },
  {
    name: 'creature-next',
    about: 'Splat Creatures on the new pixel renderer (?engine=new): the fox drawn as surfels, one moment twice is one picture, another moment of its move and another move change the picture, the frog bends its legs, axe',
    entries: ['src/blobscape/CreatureNext.tsx'],
    async run({ shots, join, fails, ok, open, axe }) {
      const c = await open('/experiments/creature/?engine=new&offscreen=1&creature=fox', { viewport: { width: 1280, height: 900 } })
      const p = c.page
      const fresh = () => p.waitForFunction(() => window.__creatureNext?.ready && window.__creatureNext !== window.__oldHook && !document.querySelector('[data-testid=creature-next-loading]'), null, { timeout: 300000 }).then(() => true, () => false)
      if (!(await fresh())) {
        fails.push(`creature-next: never ready (status "${await p.getByTestId('creature-next-status').innerText().catch(() => '')}")`)
        return
      }
      const grab = (t) => p.evaluate(grabIn, { t, hook: '__creatureNext', view: 'creature-next-view' })
      const keep = (name) => p.evaluate((name) => { window[name] = window.__last }, name)
      const differ = (name) => p.evaluate(differIn, name)
      const swap = async (call) => {
        await p.evaluate(() => { window.__oldHook = window.__creatureNext })
        await p.evaluate(call)
        return fresh()
      }
      const info = await p.evaluate(() => ({ surfels: window.__creatureNext.surfels, bones: window.__creatureNext.bones.length, moves: window.__creatureNext.moves() }))
      const first = await grab(0.5)
      // the floor fills most of the view, so the share counted as scene says little: ask for many colors and a surfel count
      if (!(info.surfels > 10000 && first.colors > 24)) fails.push(`creature-next: the fox looks blank ${JSON.stringify({ ...first, ...info })}`)
      else ok(`creature-next: the fox drawn at ${first.w} × ${first.h} from ${info.surfels} surfels on ${info.bones} bones, ${first.colors} colors`)
      await keep('__once')
      await grab(0.5)
      const twice = await differ('__once')
      if (twice !== 0) fails.push(`creature-next: one moment drawn twice differs in ${pct(twice)} of pixels`)
      else ok('creature-next: one moment drawn twice is the same picture')
      await grab(0.85)
      const later = await differ('__once')
      if (!(later > 0.005)) fails.push(`creature-next: the fox's move hardly changes the picture (${pct(later)})`)
      else ok(`creature-next: a quarter second on in its move the fox has moved (${pct(later)} of pixels)`)
      const other = info.moves.find((m) => m !== info.moves[0])
      if (other) {
        await swap((m) => window.__creatureNext.move(m), other)
        await grab(0.5)
        const moved = await differ('__once')
        if (!(moved > 0.005)) fails.push(`creature-next: the move "${other}" draws as "${info.moves[0]}" did (${pct(moved)})`)
        else ok(`creature-next: the move "${other}" changes the picture (${pct(moved)} of pixels)`)
      }
      await p.screenshot({ path: join(shots, 'blobscape-creature-next.png') })
      // the frog: a creature with bent legs, whose skin stretches between its bones
      if (await swap(() => window.__creatureNext.show('frog'))) {
        const frog = await grab(0.5)
        if (!(frog.colors > 24)) fails.push(`creature-next: the frog looks blank ${JSON.stringify(frog)}`)
        else ok(`creature-next: the frog drawn (${frog.colors} colors)`)
        await p.screenshot({ path: join(shots, 'blobscape-creature-next-frog.png') })
      } else fails.push('creature-next: the frog never came')
      if (await p.getByTestId('creature-next-failed').count()) fails.push(`creature-next: the failure line shows "${await p.getByTestId('creature-next-failed').innerText()}"`)
      await axe(p, 'creature-next')
      await c.ctx.close()
    },
  },
  {
    name: 'forest-next',
    about: 'Forest Walk on the new pixel renderer (?engine=new): the forest drawn, one moment twice is one picture, walking moves the picture while the view keeps the elf near the middle, planted feet stay put, the chase view drawn alike twice with the elf below the middle after walking, axe',
    entries: ['src/blobscape/ForestNext.tsx'],
    async run({ shots, join, fails, ok, open, axe, tabClick }) {
      const c = await open('/experiments/forest-walk/?engine=new&offscreen=1&detail=light', { viewport: { width: 1280, height: 900 } })
      const p = c.page
      const up = await p.waitForFunction(() => window.__forestNext?.ready && !document.querySelector('[data-testid=forest-next-loading]'), null, { timeout: 300000 }).then(() => true, () => false)
      if (!up) {
        fails.push(`forest-next: never ready (status "${await p.getByTestId('forest-next-status').innerText().catch(() => '')}")`)
        return
      }
      // walk on (seconds, input), draw, keep the picture as `window.__last` and say how green and how varied it is
      const look = (s, input) => p.evaluate(([s, input]) => {
        const h = window.__forestNext
        h.frame(s, input)
        const px = h.read(), colors = new Set()
        let green = 0
        for (let i = 0; i < px.length; i += 4) {
          if (px[i + 1] > px[i] + 20 && px[i + 1] > px[i + 2] + 20) green++
          if (colors.size < 5000) colors.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2])
        }
        const n = px.length / 4
        window.__last = { w: n, h: 1, px }
        return { green: green / n, colors: colors.size, z: h.forest.walker.z, elf: h.elfOnScreen(), surfels: h.surfels, bones: h.bones }
      }, [s, input])
      const keep = (name) => p.evaluate((name) => { window[name] = window.__last }, name)
      const differ = (name) => p.evaluate(differIn, name)
      const first = await look(0.5, { forward: 0, turn: 0 })
      if (!(first.colors > 24 && first.green > 0.2 && first.bones > 256)) fails.push(`forest-next: the forest looks blank ${JSON.stringify(first)}`)
      else ok(`forest-next: the forest drawn from ${first.surfels} surfels on ${first.bones} bones (${pct(first.green)} green, ${first.colors} colors)`)
      await keep('__once')
      await look(0, { forward: 0, turn: 0 })
      const twice = await differ('__once')
      if (twice !== 0) fails.push(`forest-next: one moment drawn twice differs in ${pct(twice)} of pixels`)
      else ok('forest-next: one moment drawn twice is the same picture')
      const walked = await look(3, { forward: 1, turn: 0 })
      const moved = await differ('__once')
      const near = walked.elf && Math.abs(walked.elf[0] - 0.5) < 0.15 && Math.abs(walked.elf[1] - 0.5) < 0.2
      if (!(walked.z > 2.5 && moved > 0.2 && near)) fails.push(`forest-next: walking ${JSON.stringify({ ...walked, moved })}`)
      else ok(`forest-next: the elf walks ${walked.z.toFixed(1)} m, the picture moves (${pct(moved)} of pixels) and the view keeps the elf near the middle (${walked.elf.map((x) => x.toFixed(2)).join(', ')})`)
      // a push in the picture: to the right, the elf turns and walks that way
      const right = await p.evaluate(() => { const h = window.__forestNext, was = h.forest.walker.x; h.frame(2, { x: 1, y: 0 }); return h.forest.walker.x - was })
      // the view looks from behind (+z ahead), so the picture's right is −x
      if (!(right < -0.8)) fails.push(`forest-next: a push to the right moved the elf ${right.toFixed(2)} m along x`)
      else ok(`forest-next: a push to the right walks the elf ${(-right).toFixed(1)} m to the picture's right`)
      // footsteps: a foot that is down stays where it is from frame to frame
      const feet = await p.evaluate(() => {
        const h = window.__forestNext, taken = h.forest.elfSteps.taken
        let slid = 0
        for (let k = 0; k < 60; k++) {
          const was = h.feet()
          h.step(1 / 30, { forward: 1, turn: k > 30 ? 0.5 : 0 })
          h.feet().forEach((f, i) => { if (f.down && was[i].down) slid = Math.max(slid, Math.hypot(f.at[0] - was[i].at[0], f.at[1] - was[i].at[1], f.at[2] - was[i].at[2])) })
        }
        h.frame(0)
        return { slid, steps: h.forest.elfSteps.taken - taken }
      })
      if (!(feet.steps >= 3 && feet.slid < 0.03)) fails.push(`forest-next: footsteps ${JSON.stringify(feet)}`)
      else ok(`forest-next: ${feet.steps} steps in two seconds, and a planted foot slides at most ${(feet.slid * 100).toFixed(1)} cm a frame`)
      await p.screenshot({ path: join(shots, 'blobscape-forest-next.png') })
      // the chase view (Camera: Chase): drawn with perspective from behind the elf, one moment twice is one picture, and
      // after walking on and turning the elf is near the middle of the picture, below its middle
      await tabClick(p.getByTestId('forest-next-camera'))
      await p.getByTestId('forest-next-camera').selectOption('chase')
      const chased = await look(1, { forward: 0, turn: 0 })
      if (!(chased.colors > 24 && chased.green > 0.15)) fails.push(`forest-next: the chase view looks blank ${JSON.stringify({ ...chased, surfels: undefined })}`)
      else ok(`forest-next: the chase view drawn (${pct(chased.green)} green, ${chased.colors} colors)`)
      await keep('__chase')
      await look(0, { forward: 0, turn: 0 })
      const chaseTwice = await differ('__chase')
      if (chaseTwice !== 0) fails.push(`forest-next: in the chase view one moment drawn twice differs in ${pct(chaseTwice)} of pixels`)
      else ok('forest-next: in the chase view one moment drawn twice is the same picture')
      const z0 = await p.evaluate(() => window.__forestNext.forest.walker.z)
      await look(2, { forward: 1, turn: 0.4 })
      const after = await look(2, { forward: 1, turn: 0 })
      const behind = after.elf && Math.abs(after.elf[0] - 0.5) < 0.15 && after.elf[1] > 0.5 && after.elf[1] < 0.8
      if (!(Math.abs(after.z - z0) > 0.5 && behind)) fails.push(`forest-next: walking in the chase view ${JSON.stringify({ z0, z: after.z, elf: after.elf })}`)
      else ok(`forest-next: walking in the chase view keeps the elf near the middle, below it (${after.elf.map((x) => x.toFixed(2)).join(', ')})`)
      await p.screenshot({ path: join(shots, 'blobscape-forest-next-chase.png') })
      if (await p.getByTestId('forest-next-failed').count()) fails.push(`forest-next: the failure line shows "${await p.getByTestId('forest-next-failed').innerText()}"`)
      await axe(p, 'forest-next')
      await c.ctx.close()
    },
  },
  {
    name: 'pond-next',
    about: 'Wading Pond on the new pixel renderer (?engine=new): the ruin and the elf drawn, one moment twice is one picture, the pond flat before the elf wades and stirred by her legs after, wading moves the picture while the view keeps her near the middle, the chase view drawn alike twice, axe',
    entries: ['src/blobscape/PondNext.tsx'],
    async run({ shots, join, fails, ok, open, axe, tabClick }) {
      const c = await open('/experiments/wading-pond/?engine=new&offscreen=1&detail=light', { viewport: { width: 1280, height: 900 } })
      const p = c.page
      const up = await p.waitForFunction(() => window.__pondNext?.ready && !document.querySelector('[data-testid=pond-next-loading]'), null, { timeout: 300000 }).then(() => true, () => false)
      if (!up) {
        fails.push(`pond-next: never ready (status "${await p.getByTestId('pond-next-status').innerText().catch(() => '')}")`)
        return
      }
      // wade on (seconds, input), draw, keep the picture as `window.__last` and say how varied and how bright it is, where the elf is and how stirred the water
      const look = (s, input) => p.evaluate(([s, input]) => {
        const h = window.__pondNext
        h.frame(s, input)
        const px = h.read(), colors = new Set()
        let light = 0
        for (let i = 0; i < px.length; i += 4) {
          light += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
          if (colors.size < 5000) colors.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2])
        }
        const n = px.length / 4
        window.__last = { w: n, h: 1, px }
        return { light: light / n / 255, colors: colors.size, x: h.pond.walker.x, z: h.pond.walker.z, elf: h.elfOnScreen(), surfels: h.surfels, bones: h.bones, water: h.water() }
      }, [s, input])
      const keep = (name) => p.evaluate((name) => { window[name] = window.__last }, name)
      const differ = (name) => p.evaluate(differIn, name)
      const first = await look(0.5, { forward: 0, turn: 0 })
      if (!(first.colors > 24 && first.light > 0.02)) fails.push(`pond-next: the pond looks blank ${JSON.stringify(first)}`)
      else ok(`pond-next: the pond drawn from ${first.surfels} surfels on ${first.bones} bones (${first.colors} colors)`)
      if (!(first.water.stir < 5e-4)) fails.push(`pond-next: the water is not flat before the elf wades (${first.water.stir.toExponential(2)} m)`)
      else ok(`pond-next: the water stands flat before the elf wades (${(first.water.stir * 1000).toFixed(2)} mm at most)`)
      await keep('__once')
      await look(0, { forward: 0, turn: 0 })
      const twice = await differ('__once')
      if (twice !== 0) fails.push(`pond-next: one moment drawn twice differs in ${pct(twice)} of pixels`)
      else ok('pond-next: one moment drawn twice is the same picture')
      const waded = await look(2, { forward: 1, turn: 0 })
      const moved = await differ('__once')
      const near = waded.elf && Math.abs(waded.elf[0] - 0.5) < 0.15 && Math.abs(waded.elf[1] - 0.5) < 0.25
      const went = Math.hypot(waded.x - first.x, waded.z - first.z)
      if (!(went > 1 && moved > 0.05 && near)) fails.push(`pond-next: wading ${JSON.stringify({ went, moved, elf: waded.elf })}`)
      else ok(`pond-next: the elf wades ${went.toFixed(1)} m, the picture moves (${pct(moved)} of pixels) and the view keeps her near the middle (${waded.elf.map((x) => x.toFixed(2)).join(', ')})`)
      if (!(waded.water.stir > 2e-3)) fails.push(`pond-next: the water hardly moved as the elf waded (${waded.water.stir.toExponential(2)} m)`)
      else ok(`pond-next: her legs stir the water (${(waded.water.stir * 1000).toFixed(1)} mm at most)`)
      await p.screenshot({ path: join(shots, 'blobscape-pond-next.png') })
      // the chase view: drawn with perspective from behind the elf, one moment twice is one picture
      await tabClick(p.getByTestId('pond-next-camera'))
      await p.getByTestId('pond-next-camera').selectOption('chase')
      const chased = await look(1, { forward: 0, turn: 0 })
      if (!(chased.colors > 24 && chased.light > 0.02)) fails.push(`pond-next: the chase view looks blank ${JSON.stringify({ ...chased, surfels: undefined })}`)
      else ok(`pond-next: the chase view drawn (${chased.colors} colors)`)
      await keep('__chase')
      await look(0, { forward: 0, turn: 0 })
      const chaseTwice = await differ('__chase')
      if (chaseTwice !== 0) fails.push(`pond-next: in the chase view one moment drawn twice differs in ${pct(chaseTwice)} of pixels`)
      else ok('pond-next: in the chase view one moment drawn twice is the same picture')
      await p.screenshot({ path: join(shots, 'blobscape-pond-next-chase.png') })
      if (await p.getByTestId('pond-next-failed').count()) fails.push(`pond-next: the failure line shows "${await p.getByTestId('pond-next-failed').innerText()}"`)
      await axe(p, 'pond-next')
      await c.ctx.close()
    },
  },
  {
    name: 'snow-globe-next',
    about: 'Snow Globe on the new pixel renderer (?engine=new): the scene, its glass and its plinth drawn, one moment twice is one picture, a shake lifts the snow through the dome and it stays inside the glass, it settles again, axe',
    entries: ['src/blobscape/SnowGlobeNext.tsx'],
    async run({ shots, join, fails, ok, open, axe }) {
      const c = await open('/experiments/snow-globe/?engine=new&offscreen=1&detail=standard', { viewport: { width: 1280, height: 900 } })
      const p = c.page
      const up = await p.waitForFunction(() => window.__globeNext?.ready && !document.querySelector('[data-testid=globe-next-loading]'), null, { timeout: 300000 }).then(() => true, () => false)
      if (!up) {
        fails.push(`snow-globe-next: never ready (status "${await p.getByTestId('globe-next-status').innerText().catch(() => '')}")`)
        return
      }
      // move on `s` seconds, draw, keep the picture as `window.__last`, and say how varied it is and where the snow is
      const look = (s) => p.evaluate((s) => {
        const h = window.__globeNext
        h.frame(s)
        const px = h.read(), colors = new Set()
        for (let i = 0; i < px.length; i += 4) if (colors.size < 5000) colors.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2])
        window.__last = { w: px.length / 4, h: 1, px }
        const { snow, globe } = h, [cx, cy, cz] = globe.center
        let out = 0, high = 0
        for (let i = 0; i < snow.count; i++) {
          const x = snow.pos[i * 3], y = snow.pos[i * 3 + 1], z = snow.pos[i * 3 + 2]
          if (Math.hypot(x - cx, y - cy, z - cz) > globe.radius * 1.0001) out++
          if (y > cy) high++
        }
        return { colors: colors.size, surfels: h.surfels, count: snow.count, lying: snow.settled, out, high }
      }, s)
      const keep = (name) => p.evaluate((name) => { window[name] = window.__last }, name)
      const differ = (name) => p.evaluate(differIn, name)
      const first = await look(0)
      if (!(first.colors > 24)) fails.push(`snow-globe-next: the globe looks blank ${JSON.stringify(first)}`)
      else ok(`snow-globe-next: the globe drawn from ${first.surfels} surfels (${first.colors} colors), ${first.lying} of ${first.count} flakes lying`)
      await keep('__once')
      await look(0)
      const twice = await differ('__once')
      if (twice !== 0) fails.push(`snow-globe-next: one moment drawn twice differs in ${pct(twice)} of pixels`)
      else ok('snow-globe-next: one moment drawn twice is the same picture')
      await p.evaluate(() => window.__globeNext.shake(1))
      const shaken = await look(1.5)
      const moved = await differ('__once')
      if (!(shaken.lying < shaken.count * 0.3 && shaken.high > shaken.count * 0.2 && shaken.out === 0 && moved > 0.05)) fails.push(`snow-globe-next: a shake ${JSON.stringify({ ...shaken, moved })}`)
      else ok(`snow-globe-next: a shake lifts the snow (${shaken.lying} lying, ${shaken.high} over the dome's middle, none outside the glass) and changes ${pct(moved)} of pixels`)
      await p.screenshot({ path: join(shots, 'blobscape-snow-globe-next.png') })
      const settled = await look(90)
      if (!(settled.lying >= settled.count * 0.98 && settled.out === 0)) fails.push(`snow-globe-next: after a minute and a half ${settled.lying} of ${settled.count} flakes lie (${settled.out} outside the glass)`)
      else ok(`snow-globe-next: the snow settles again (${settled.lying} of ${settled.count} lying)`)
      if (await p.getByTestId('globe-next-failed').count()) fails.push(`snow-globe-next: the failure line shows "${await p.getByTestId('globe-next-failed').innerText()}"`)
      await axe(p, 'snow-globe-next')
      await c.ctx.close()
    },
  },
  {
    name: 'dungeon-next',
    about: 'Dungeon Run on the new pixel renderer (?engine=new): the hall, the hero and the slimes drawn, one moment twice is one picture, running moves the hero and the view keeps it near the middle, a sword swing and the game moving on, a fire bolt recoloring the floor, the chase view drawn alike twice, axe',
    entries: ['src/blobscape/DungeonNext.tsx'],
    async run({ shots, join, fails, ok, open, axe, tabClick }) {
      const c = await open('/experiments/dungeon-run/?engine=new&offscreen=1&detail=light', { viewport: { width: 1280, height: 900 } })
      const p = c.page
      const up = await p.waitForFunction(() => window.__dungeonNext?.ready && !document.querySelector('[data-testid=dungeon-next-loading]'), null, { timeout: 300000 }).then(() => true, () => false)
      if (!up) {
        fails.push(`dungeon-next: never ready (status "${await p.getByTestId('dungeon-next-status').innerText().catch(() => '')}")`)
        return
      }
      // play on (seconds, input), draw, keep the picture as `window.__last` and say how varied and how bright it is, where the hero is and how the game stands
      const look = (s, input) => p.evaluate(([s, input]) => {
        const h = window.__dungeonNext
        h.frame(s, input)
        const px = h.read(), colors = new Set()
        let light = 0
        for (let i = 0; i < px.length; i += 4) {
          light += 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
          if (colors.size < 5000) colors.add((px[i] << 16) | (px[i + 1] << 8) | px[i + 2])
        }
        const n = px.length / 4, g = h.dungeon.game
        window.__last = { w: n, h: 1, px }
        return { light: light / n / 255, colors: colors.size, x: g.hero.x, z: g.hero.z, hero: h.heroOnScreen(), time: g.time, stained: h.dungeon.stainedBlobs, count: h.count(), surfels: h.surfels, bones: h.bones }
      }, [s, input])
      const keep = (name) => p.evaluate((name) => { window[name] = window.__last }, name)
      const differ = (name) => p.evaluate(differIn, name)
      const first = await look(0.3, { forward: 0, turn: 0 })
      if (!(first.colors > 24 && first.light > 0.02)) fails.push(`dungeon-next: the hall looks blank ${JSON.stringify(first)}`)
      else ok(`dungeon-next: the hall drawn from ${first.surfels} surfels on ${first.bones} bones (${first.colors} colors)`)
      await keep('__once')
      await look(0, { forward: 0, turn: 0 })
      const twice = await differ('__once')
      if (twice !== 0) fails.push(`dungeon-next: one moment drawn twice differs in ${pct(twice)} of pixels`)
      else ok('dungeon-next: one moment drawn twice is the same picture')
      // up the picture runs the hero into it (the view looks along +z at first)
      const ran = await look(1.5, { x: 0, y: 1 })
      const moved = await differ('__once')
      const near = ran.hero && Math.abs(ran.hero[0] - 0.5) < 0.15 && Math.abs(ran.hero[1] - 0.5) < 0.25
      const went = Math.hypot(ran.x - first.x, ran.z - first.z)
      if (!(went > 1 && ran.z > first.z && moved > 0.05 && near)) fails.push(`dungeon-next: running ${JSON.stringify({ went, moved, hero: ran.hero })}`)
      else ok(`dungeon-next: the hero runs ${went.toFixed(1)} m up the picture, the picture moves (${pct(moved)} of pixels) and the view keeps it near the middle (${ran.hero.map((x) => x.toFixed(2)).join(', ')})`)
      // the sword: a swing starts, and the game's clock goes on
      const swung = await look(0.6, { forward: 0, turn: 0, swing: true })
      if (!(swung.count.swings > 0 && swung.time > ran.time)) fails.push(`dungeon-next: no swing ${JSON.stringify(swung.count)}`)
      else ok(`dungeon-next: the sword swings (${swung.count.swings} so far, ${swung.count.hits} hits) and the game runs on (${swung.time.toFixed(1)} s)`)
      // a fire bolt: it lands, the floor burns, and the floor's surfels take its colors
      await keep('__before')
      const burned = await look(1.5, { forward: 0, turn: 0, cast: true })
      const changed = await differ('__before')
      if (!(burned.stained > 50 && changed > 0.02)) fails.push(`dungeon-next: a fire bolt left no mark ${JSON.stringify({ stained: burned.stained, changed })}`)
      else ok(`dungeon-next: a fire bolt burns the floor (${burned.stained} blobs recolored, ${pct(changed)} of pixels changed)`)
      await p.screenshot({ path: join(shots, 'blobscape-dungeon-next.png') })
      // the chase view: drawn with perspective from behind the hero, one moment twice is one picture
      await tabClick(p.getByTestId('dungeon-next-camera'))
      await p.getByTestId('dungeon-next-camera').selectOption('chase')
      const chased = await look(0.5, { forward: 0, turn: 0 })
      if (!(chased.colors > 24 && chased.light > 0.02)) fails.push(`dungeon-next: the chase view looks blank ${JSON.stringify({ ...chased, surfels: undefined })}`)
      else ok(`dungeon-next: the chase view drawn (${chased.colors} colors)`)
      await keep('__chase')
      await look(0, { forward: 0, turn: 0 })
      const chaseTwice = await differ('__chase')
      if (chaseTwice !== 0) fails.push(`dungeon-next: in the chase view one moment drawn twice differs in ${pct(chaseTwice)} of pixels`)
      else ok('dungeon-next: in the chase view one moment drawn twice is the same picture')
      await p.screenshot({ path: join(shots, 'blobscape-dungeon-next-chase.png') })
      if (await p.getByTestId('dungeon-next-failed').count()) fails.push(`dungeon-next: the failure line shows "${await p.getByTestId('dungeon-next-failed').innerText()}"`)
      await axe(p, 'dungeon-next')
      await c.ctx.close()
    },
  },
  // every scene on the new page, a lane of them in one page each: opened through the page's own scene list (no
  // reload, no transition), drawn, and not blank, with nothing said in the console or the failure line
  ...Array.from({ length: LANES }, (_, lane) => ({
    name: `diorama-next-scenes-${lane + 1}`,
    about: `Diorama on the new pixel renderer, lane ${lane + 1} of ${LANES} of its scenes in turn: each is cut, drawn and not blank`,
    entries: ['src/blobscape/DioramaNext.tsx'],
    parts: Object.fromEntries(SCENE_FILES.map((id) => [id, [`src/blobscape/diorama/scenes/${id}.ts`]])),
    async run({ shots, join, fails, ok, open, wants }) {
      const d = await open('/experiments/diorama/?offscreen=1&detail=standard&transition=cut', { viewport: { width: 1024, height: 768 } })
      const p = d.page
      const up = await p.waitForFunction(() => window.__dioramaNext?.ready && window.__dioramaNext.show, null, { timeout: 300000 }).then(() => true, () => false)
      if (!up) { fails.push(`diorama-next-scenes-${lane + 1}: the page never came up (status "${await p.getByTestId('diorama-next-status').innerText().catch(() => '')}")`); return }
      const all = await p.evaluate(() => window.__dioramaNext.scenes())
      // a change to one scene's own file runs that scene; anything else runs every scene in the lane
      const some = SCENE_FILES.some((f) => !wants(f))
      const mine = all.filter((id, i) => i % LANES === lane && (!some || wants(id)))
      const first = await p.evaluate(() => new URL(location.href).searchParams.get('scene') ?? '')
      let drawn = 0
      for (const id of mine) {
        const t0 = Date.now()
        if (id !== first) {
          await p.evaluate(() => { window.__oldPlayer = window.__dioramaNext.player })
          await p.evaluate((id) => window.__dioramaNext.show(id), id)
          const came = await p.waitForFunction((id) => {
            const h = window.__dioramaNext
            if (document.querySelector('[data-testid=diorama-next-failed]')) return 'failed'
            return h.player && h.player !== window.__oldPlayer && new URL(location.href).searchParams.get('scene') === id && !document.querySelector('[data-testid=diorama-next-loading]') ? 'drawn' : false
          }, id, { timeout: 240000 }).then((h) => h.jsonValue(), () => 'timeout')
          if (came !== 'drawn') {
            fails.push(`diorama-next ${id}: ${came === 'failed' ? `the page says "${await p.getByTestId('diorama-next-failed').innerText().catch(() => '')}"` : 'never drawn in four minutes'}`)
            if (came === 'failed') break
            continue
          }
        }
        const g = await p.evaluate(grabIn, { t: 2, hook: '__dioramaNext', view: 'diorama-next-view' })
        const failed = await p.getByTestId('diorama-next-failed').count()
        if (failed || !(g.scene > 0.03 && g.colors > 12)) {
          fails.push(`diorama-next ${id}: ${failed ? 'the failure line shows' : `looks blank ${JSON.stringify(g)}`}`)
          await p.screenshot({ path: join(shots, `diorama-next-${id}.png`) })
        } else { drawn++; ok(`diorama-next ${id}: drawn at ${g.w} × ${g.h}, ${pct(g.scene)} of it scene, ${g.colors} colors (${((Date.now() - t0) / 1000).toFixed(1)} s)`) }
      }
      if (drawn === mine.length) ok(`diorama-next-scenes-${lane + 1}: all ${drawn} scenes drawn (${mine.join(', ')})`)
      await d.ctx.close()
    },
  })),
]
