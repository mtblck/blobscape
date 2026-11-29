/**
 * Veggie Slayer's music: a slow, warm lo-fi loop made in the browser, written here as notes and played through Web
 * Audio (no files, nothing anyone else wrote). Soft electric piano chords over a round bass, a lazy kick, a brushed
 * snare, swung hats, a little bell tune in the second half and the hiss and crackle of an old record.
 *
 * The loop is drawn once into a buffer with an OfflineAudioContext and played on repeat, so it joins with no seam:
 * whatever rings past the loop's end (a chord's tail, a reverb) is folded back over its start (`foldTail`). The notes
 * and the noise come from a seed, so it is the same loop every time.
 */

/** Beats a minute. */
export const BPM = 72
/** Bars in the loop, four beats each. */
export const BARS = 8
/** The loop's length in seconds. */
export const LOOP = (BARS * 4 * 60) / BPM
/** Seconds rendered past the loop's end, then folded back over its start. */
export const TAIL = 3
/** How late the off sixteenths come, as a share of a sixteenth (swing). */
const SWING = 0.28

export type Voice = 'keys' | 'bass' | 'bell' | 'kick' | 'snare' | 'hat' | 'crackle'

export interface Note {
  voice: Voice
  /** When it starts, in seconds from the loop's start. */
  at: number
  /** How long it is held, in seconds. */
  long: number
  /** MIDI note (60 is middle C); 0 for drums and noise. */
  midi: number
  /** How hard, 0 to 1. */
  loud: number
}

/** The chords, a bar each, as MIDI notes: Fmaj9, Em7, Dm9, Cmaj7 (a slow walk down in C), twice. */
const CHORDS = [
  [53, 57, 60, 64, 67],
  [52, 55, 59, 62],
  [50, 53, 57, 60, 64],
  [48, 52, 55, 59],
]
const ROOTS = [41, 40, 38, 36]

/** The bell tune over the second time round: [bar, beat, beats held, MIDI]. Notes of C major's pentatonic, resting on chord notes. */
const TUNE: [number, number, number, number][] = [
  [4, 0.5, 1, 69], [4, 1.5, 0.5, 72], [4, 2, 1.5, 69],
  [5, 0, 1, 67], [5, 1.5, 2, 64],
  [6, 0.5, 1, 65], [6, 1.5, 1, 69], [6, 2.5, 1.5, 72],
  [7, 0, 1, 71], [7, 1.5, 0.5, 69], [7, 2, 2, 67],
]

/** A small seeded random: the same numbers every time. */
export function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Every note of the loop, in time order. */
export function loopNotes(seed = 7): Note[] {
  const rand = seeded(seed)
  const beat = 60 / BPM, bar = beat * 4, six = beat / 4
  /** A sixteenth's time in a bar, the off ones swung late. */
  const step = (b: number, i: number) => b * bar + i * six + (i % 2 ? SWING * six : 0)
  const notes: Note[] = []
  for (let b = 0; b < BARS; b++) {
    const chord = CHORDS[b % 4], root = ROOTS[b % 4]
    // the chord on the one, rolled a little from the bottom up, and touched again softer before the bar ends
    chord.forEach((m, i) => notes.push({ voice: 'keys', at: b * bar + i * 0.018, long: bar * 0.62, midi: m, loud: 0.5 - i * 0.04 }))
    chord.slice(1).forEach((m, i) => notes.push({ voice: 'keys', at: step(b, 10) + i * 0.012, long: bar * 0.32, midi: m, loud: 0.3 }))
    // the bass: the root held, and the fifth below to lead into the next bar
    notes.push({ voice: 'bass', at: b * bar, long: beat * 2.6, midi: root, loud: 0.8 })
    notes.push({ voice: 'bass', at: step(b, 11), long: beat * 1.1, midi: root + (b % 2 ? 7 : 12), loud: 0.5 })
    // drums: a lazy kick on the one and the and of three, a brushed snare on two and four, hats on the eighths
    notes.push({ voice: 'kick', at: b * bar, long: 0.4, midi: 0, loud: 0.9 })
    notes.push({ voice: 'kick', at: step(b, 9), long: 0.4, midi: 0, loud: 0.55 })
    if (b % 2) notes.push({ voice: 'kick', at: step(b, 14), long: 0.4, midi: 0, loud: 0.35 })
    notes.push({ voice: 'snare', at: step(b, 4), long: 0.3, midi: 0, loud: 0.6 })
    notes.push({ voice: 'snare', at: step(b, 12), long: 0.3, midi: 0, loud: 0.6 })
    for (let i = 0; i < 16; i += 2) notes.push({ voice: 'hat', at: step(b, i), long: 0.06, midi: 0, loud: (i % 4 ? 0.35 : 0.6) * (0.75 + 0.25 * rand()) })
    // now and then a ghost hat on a swung sixteenth
    for (let i = 1; i < 16; i += 2) if (rand() < 0.18) notes.push({ voice: 'hat', at: step(b, i), long: 0.04, midi: 0, loud: 0.18 })
  }
  for (const [b, at, held, m] of TUNE) notes.push({ voice: 'bell', at: b * bar + at * beat + (at % 1 ? SWING * six : 0), long: held * beat, midi: m, loud: 0.5 })
  // the record's crackle: sparse clicks anywhere in the loop
  const clicks = Math.round(LOOP * 9)
  for (let i = 0; i < clicks; i++) notes.push({ voice: 'crackle', at: rand() * LOOP, long: 0.003, midi: 0, loud: 0.2 + 0.8 * rand() ** 3 })
  return notes.sort((a, b) => a.at - b.at)
}

/** A MIDI note's pitch in hertz. */
export const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

/**
 * Folds what rang past the loop's end back over its start, in place, and gives the loop alone: `samples` is the loop
 * and its tail; the loop is the first `length` of them. Played on repeat it then joins with no seam, since each
 * moment of the start also hears the end of the loop before it.
 */
export function foldTail(samples: Float32Array, length: number): Float32Array {
  for (let i = length; i < samples.length; i++) samples[i - length] += samples[i]
  return samples.subarray(0, length)
}

/** Draws the loop into a stereo buffer of `ctx`'s rate. Browser only. */
export async function renderLoop(ctx: BaseAudioContext, seed = 7): Promise<AudioBuffer> {
  const rate = ctx.sampleRate, length = Math.round(LOOP * rate)
  const off = new OfflineAudioContext(2, length + Math.round(TAIL * rate), rate)
  const rand = seeded(seed * 31 + 1)

  // everything goes through a warm low pass and a soft room; the room's echo lands on the beat's dotted eighth
  const out = off.createGain()
  out.gain.value = 0.9
  const warm = off.createBiquadFilter()
  warm.type = 'lowpass'
  warm.frequency.value = 3200
  warm.Q.value = 0.4
  warm.connect(out).connect(off.destination)
  const echo = off.createDelay(1)
  echo.delayTime.value = (60 / BPM) * 0.75
  const back = off.createGain()
  back.gain.value = 0.28
  const echoTone = off.createBiquadFilter()
  echoTone.type = 'lowpass'
  echoTone.frequency.value = 1400
  echo.connect(echoTone).connect(back).connect(echo)
  echoTone.connect(warm)
  const send = off.createGain()
  send.gain.value = 0.22
  send.connect(echo)

  // tape wobble: a slow drift in pitch, a whole number of times a loop so it joins
  const wobble = off.createOscillator()
  wobble.frequency.value = 11 / LOOP
  const wobbleBy = off.createGain()
  wobbleBy.gain.value = 7
  wobble.connect(wobbleBy)
  wobble.start(0)

  const noise = off.createBuffer(1, rate, rate)
  const nd = noise.getChannelData(0)
  for (let i = 0; i < nd.length; i++) nd[i] = rand() * 2 - 1
  const pan = (p: number) => { const n = off.createStereoPanner(); n.pan.value = p; return n }

  const voice = (n: Note) => {
    const t = n.at
    switch (n.voice) {
      case 'keys': case 'bell': {
        // an electric piano: a sine with a quieter octave and a touch of bell on the strike, fading slowly
        const bell = n.voice === 'bell'
        const g = off.createGain(), p = pan(bell ? 0.25 : ((n.midi % 5) - 2) * 0.12)
        const peak = n.loud * (bell ? 0.2 : 0.17)
        g.gain.setValueAtTime(0, t)
        g.gain.linearRampToValueAtTime(peak, t + (bell ? 0.006 : 0.012))
        g.gain.setTargetAtTime(peak * (bell ? 0.2 : 0.45), t + 0.02, bell ? 0.25 : 0.5)
        g.gain.setTargetAtTime(0, t + n.long, bell ? 0.35 : 0.45)
        g.connect(p).connect(warm)
        p.connect(send)
        const partials: [number, number, OscillatorType][] = bell ? [[1, 1, 'sine'], [2, 0.25, 'sine'], [3.01, 0.12, 'sine']] : [[1, 1, 'sine'], [2, 0.18, 'triangle'], [7.02, 0.025, 'sine']]
        for (const [mul, amp, type] of partials) {
          const o = off.createOscillator(), a = off.createGain()
          o.type = type
          o.frequency.value = hertz(n.midi + (bell ? 12 : 0)) * mul
          wobbleBy.connect(o.detune)
          a.gain.value = amp
          o.connect(a).connect(g)
          o.start(t)
          o.stop(t + n.long + 3)
        }
        break
      }
      case 'bass': {
        const o = off.createOscillator(), g = off.createGain(), f = off.createBiquadFilter()
        o.type = 'triangle'
        o.frequency.value = hertz(n.midi)
        f.type = 'lowpass'
        f.frequency.value = 420
        g.gain.setValueAtTime(0, t)
        g.gain.linearRampToValueAtTime(n.loud * 0.2, t + 0.02)
        g.gain.setTargetAtTime(n.loud * 0.12, t + 0.05, 0.4)
        g.gain.setTargetAtTime(0, t + n.long, 0.12)
        o.connect(f).connect(g).connect(warm)
        o.start(t)
        o.stop(t + n.long + 1)
        break
      }
      case 'kick': {
        const o = off.createOscillator(), g = off.createGain()
        o.frequency.setValueAtTime(110, t)
        o.frequency.exponentialRampToValueAtTime(42, t + 0.12)
        g.gain.setValueAtTime(n.loud * 0.35, t)
        g.gain.exponentialRampToValueAtTime(0.001, t + n.long)
        o.connect(g).connect(warm)
        o.start(t)
        o.stop(t + n.long + 0.05)
        break
      }
      case 'snare': case 'hat': case 'crackle': {
        const s = off.createBufferSource(), f = off.createBiquadFilter(), g = off.createGain()
        s.buffer = noise
        f.type = n.voice === 'snare' ? 'bandpass' : n.voice === 'hat' ? 'highpass' : 'bandpass'
        f.frequency.value = n.voice === 'snare' ? 1800 : n.voice === 'hat' ? 7000 : 2500 + rand() * 3000
        f.Q.value = n.voice === 'snare' ? 0.7 : 0.9
        const peak = n.loud * (n.voice === 'snare' ? 0.2 : n.voice === 'hat' ? 0.07 : 0.05)
        g.gain.setValueAtTime(peak, t)
        g.gain.exponentialRampToValueAtTime(0.0005, t + n.long)
        const p = pan(n.voice === 'hat' ? -0.3 : n.voice === 'crackle' ? rand() * 1.2 - 0.6 : 0)
        s.connect(f).connect(g).connect(p).connect(warm)
        if (n.voice === 'snare') p.connect(send)
        s.start(t, rand() * 0.4)
        s.stop(t + n.long + 0.02)
        break
      }
    }
  }
  for (const n of loopNotes(seed)) voice(n)

  // the record's hiss under it all, the whole loop and its tail
  const hiss = off.createBufferSource(), hf = off.createBiquadFilter(), hg = off.createGain()
  hiss.buffer = noise
  hiss.loop = true
  hf.type = 'bandpass'
  hf.frequency.value = 3500
  hf.Q.value = 0.3
  hg.gain.value = 0.006
  hiss.connect(hf).connect(hg).connect(off.destination)
  // stopped at the loop's end, not folded over its start, or the start would hiss twice as loud
  hiss.start(0)
  hiss.stop(length / rate)

  const drawn = await off.startRendering()
  const loop = ctx.createBuffer(2, length, rate)
  for (let c = 0; c < 2; c++) loop.copyToChannel(foldTail(drawn.getChannelData(c), length) as Float32Array<ArrayBuffer>, c)
  return loop
}

/** How loud the music plays for the volume slider's `v` (0 to 1): an ear hears loudness on a curve. */
export const musicGain = (v: number) => 2 * Math.max(0, Math.min(1, v)) ** 2

/** The music on a page's audio: drawn once when first asked for, then played on repeat into `out`. */
export class Music {
  private buffer?: Promise<AudioBuffer | undefined>
  private source?: AudioBufferSourceNode
  private gain?: GainNode
  private ctx?: AudioContext
  private level = musicGain(0.5)
  private wanted = false

  /** How loud, 0 to 1 (the slider). */
  set volume(v: number) {
    this.level = musicGain(v)
    if (this.gain && this.ctx && this.wanted) this.gain.gain.setTargetAtTime(this.level, this.ctx.currentTime, 0.08)
  }

  /** Starts it (fading in) on `ctx` into `out`; it keeps playing until `stop`. Draws the loop the first time. */
  play(ctx: AudioContext, out: AudioNode) {
    this.wanted = true
    if (this.source) { this.gain!.gain.setTargetAtTime(this.level, ctx.currentTime, 0.4); return }
    if (this.ctx !== ctx) { this.ctx = ctx; this.buffer = undefined }
    this.buffer ??= renderLoop(ctx).catch((e: unknown) => { console.warn(e); return undefined })
    void this.buffer.then((b) => {
      if (!b || !this.wanted || this.source || this.ctx !== ctx || ctx.state === 'closed') return
      const g = ctx.createGain(), s = ctx.createBufferSource()
      g.gain.setValueAtTime(0, ctx.currentTime)
      g.gain.setTargetAtTime(this.level, ctx.currentTime, 0.8)
      s.buffer = b
      s.loop = true
      s.connect(g).connect(out)
      s.start()
      this.source = s
      this.gain = g
    })
  }

  /** Fades it out and stops it. */
  stop() {
    this.wanted = false
    const s = this.source, g = this.gain, c = this.ctx
    this.source = this.gain = undefined
    if (!s || !g || !c || c.state === 'closed') return
    g.gain.setTargetAtTime(0, c.currentTime, 0.25)
    try { s.stop(c.currentTime + 1.5) } catch { /* already stopped */ }
  }
}
