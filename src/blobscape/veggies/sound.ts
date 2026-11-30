/**
 * Veggie Slayer's sounds, made on the spot with Web Audio (no files): a squelchy pop for a burst, a crack for a
 * pumpkin's side, a chime for the golden sprout, a sad honk for a treat, a thud for a heart lost and a fanfare that
 * falls flat at the end, and the music (music.ts). Nothing plays until the visitor has pressed Play (browsers start
 * audio only after a press). Everything goes through one output, which a recording can take a copy of (`stream`).
 */
import { Music } from './music.ts'

export type Cue = 'pop' | 'crack' | 'gold' | 'treat' | 'miss' | 'combo' | 'over'

type Ctx = AudioContext

export class Sounds {
  private ctx?: Ctx
  private out?: GainNode
  private tap?: MediaStreamAudioDestinationNode
  private music = new Music()
  private playing = false
  on = true

  /** Starts audio; call it from a press. */
  wake() {
    if (typeof window === 'undefined') return
    try {
      if (!this.ctx) {
        this.ctx = new AudioContext()
        this.out = this.ctx.createGain()
        this.out.connect(this.ctx.destination)
      }
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      if (this.playing) this.music.play(this.ctx, this.out!)
    } catch {
      this.ctx = this.out = undefined
    }
  }

  /** Whether the music plays (once audio has started). */
  set musicOn(on: boolean) {
    this.playing = on
    if (!on) this.music.stop()
    else if (this.ctx && this.out && this.ctx.state === 'running') this.music.play(this.ctx, this.out)
  }

  /** How loud the music is, 0 to 1. */
  set musicVolume(v: number) { this.music.volume = v }

  /** Holds every sound while the page is out of sight, and lets it go on when it is back. */
  set away(away: boolean) {
    const c = this.ctx
    if (!c || c.state === 'closed') return
    if (away && c.state === 'running') void c.suspend()
    else if (!away && c.state === 'suspended') void c.resume()
  }

  /** A stream of everything that plays, for a recording; none before audio has started. */
  stream(): MediaStream | undefined {
    const c = this.ctx
    if (!c || !this.out || c.state === 'closed' || typeof c.createMediaStreamDestination !== 'function') return
    if (!this.tap) { this.tap = c.createMediaStreamDestination(); this.out.connect(this.tap) }
    return this.tap.stream
  }

  play(cue: Cue, pitch = 1) {
    const c = this.ctx
    if (!this.on || !c || c.state !== 'running') return
    const t = c.currentTime
    switch (cue) {
      case 'pop': {
        this.tone(c, t, 'square', 520 * pitch, 140 * pitch, 0.12, 0.16)
        this.noise(c, t, 0.09, 0.22, 1800)
        break
      }
      case 'crack': this.noise(c, t, 0.12, 0.3, 900); this.tone(c, t, 'triangle', 180, 90, 0.12, 0.2); break
      case 'gold': [0, 0.07, 0.14, 0.21].forEach((d, i) => this.tone(c, t + d, 'triangle', 880 * 2 ** (i / 4), 880 * 2 ** (i / 4), 0.18, 0.12)); break
      case 'treat': this.tone(c, t, 'sawtooth', 330, 150, 0.4, 0.12); break
      case 'miss': this.tone(c, t, 'sine', 140, 60, 0.25, 0.3); break
      case 'combo': [0, 0.06, 0.12].forEach((d, i) => this.tone(c, t + d, 'square', 600 * 2 ** (i / 3) * pitch, 600 * 2 ** (i / 3) * pitch, 0.08, 0.08)); break
      case 'over': [0, 0.18, 0.36].forEach((d, i) => this.tone(c, t + d, 'triangle', 392 / 2 ** (i / 6), 392 / 2 ** ((i + 1) / 6), 0.22, 0.16)); break
    }
  }

  private tone(c: Ctx, at: number, type: OscillatorType, from: number, to: number, long: number, loud: number) {
    const o = c.createOscillator(), g = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(from, at)
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + long)
    g.gain.setValueAtTime(loud, at)
    g.gain.exponentialRampToValueAtTime(0.0001, at + long)
    o.connect(g).connect(this.out ?? c.destination)
    o.start(at)
    o.stop(at + long + 0.02)
  }

  private noise(c: Ctx, at: number, long: number, loud: number, cut: number) {
    const n = Math.ceil(c.sampleRate * long), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0)
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n)
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    s.buffer = buf
    f.type = 'lowpass'
    f.frequency.value = cut
    g.gain.value = loud
    s.connect(f).connect(g).connect(this.out ?? c.destination)
    s.start(at)
  }

  close() { this.music.stop(); void this.ctx?.close(); this.ctx = this.out = this.tap = undefined }
}
