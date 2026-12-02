import test from 'node:test'
import assert from 'node:assert/strict'
import { PIXEL_STYLES, pixelStyle } from './styles.ts'
import { pixelSettingStart, pixelStyleSettings, settingFromText, settingText, soundSetting, styleWith } from './styleSettings.ts'

test('every style has settings, each sound where it starts and named once', () => {
  for (const style of PIXEL_STYLES) {
    const list = pixelStyleSettings(style)
    assert.ok(list.length > 0, `${style.id} offers nothing`)
    assert.equal(new Set(list.map((s) => s.at)).size, list.length, `${style.id} names a setting twice`)
    for (const s of list) {
      const start = pixelSettingStart(style, s)
      const sound = soundSetting(s, start)
      if (s.kind === 'range') assert.ok((start as number) >= s.min && (start as number) <= s.max, `${style.id} ${s.at} starts at ${start}, outside ${s.min} to ${s.max}`)
      assert.deepEqual(sound, start, `${style.id} ${s.at} starts at a value it does not allow`)
      const back = settingFromText(s, settingText(s, start))
      // a color in an address is a byte a channel
      if (s.kind === 'color') assert.ok((back as readonly number[]).every((c, i) => Math.abs(c - (start as readonly number[])[i]) < 1 / 255), `${style.id} ${s.at} does not come back from text`)
      else assert.deepEqual(back, s.kind === 'range' ? Math.round((start as number) * 1000) / 1000 : start, `${style.id} ${s.at} does not come back from text`)
    }
  }
})

test('a value is laid on the style where its setting says, and the style itself is left alone', () => {
  const halftone = pixelStyle('halftone'), before = JSON.stringify(halftone)
  const out = styleWith(halftone, { 'look.screen.dot': 7, 'look.halo': 1.2, 'look.screen.nothing': 3, 'look.screen.paper': [1, 0, 0] })
  assert.equal((out.look!.screen as { dot: number }).dot, 7)
  assert.deepEqual((out.look!.screen as { paper: readonly number[] }).paper, [1, 0, 0])
  assert.equal(out.look!.halo, 1.2)
  assert.equal(JSON.stringify(halftone), before)
  assert.equal(styleWith(halftone, {}), halftone)
  // a branch the style leaves to the stage: plain pixel art has no lines of its own
  const pixel = styleWith(pixelStyle('pixel'), { 'look.lines.outline': 1 })
  assert.deepEqual(pixel.look!.lines, { outline: 1, creases: 0, parts: 0, shadows: 0 })
  // out of range is held to the range; nonsense is left out
  assert.equal((styleWith(halftone, { 'look.screen.dot': 99 }).look!.screen as { dot: number }).dot, 10)
  assert.equal(styleWith(halftone, { 'look.screen.dot': 'big' }), halftone)
})

test('a color in a list is changed alone, and the list stays a list', () => {
  const riso = pixelStyle('riso'), before = JSON.stringify(riso)
  const at = pixelStyleSettings(riso).map((s) => s.at)
  assert.ok(at.includes('look.screen.inks.0') && at.includes('look.screen.inks.2'))
  const out = styleWith(riso, { 'look.screen.inks.1': [0, 1, 0] })
  const inks = (out.look!.screen as unknown as { inks: readonly number[][] }).inks
  assert.ok(Array.isArray(inks))
  assert.deepEqual(inks[1], [0, 1, 0])
  assert.deepEqual(inks[0], (riso.look!.screen as unknown as { inks: readonly number[][] }).inks[0])
  assert.equal(inks.length, 3)
  assert.equal(JSON.stringify(riso), before)
  const knit = pixelStyleSettings(pixelStyle('knit')).map((s) => s.at)
  assert.ok(knit.includes('look.screen.yarns.0') && knit.includes('look.screen.yarns.2'))
  // Inked names its one ink; plain pixel art does not
  assert.ok(pixelStyleSettings(pixelStyle('inked')).some((s) => s.at === 'look.lines.ink'))
  assert.ok(!pixelStyleSettings(pixelStyle('pixel')).some((s) => s.at === 'look.lines.ink'))
  assert.deepEqual(styleWith(pixelStyle('inked'), { 'look.lines.ink': [1, 0, 0] }).look!.lines!.ink, [1, 0, 0])
})
