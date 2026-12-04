/**
 * What this device can likely draw, and the richest settings a page starts at for it (Matt, 2026-12-04: "default to
 * the best settings available based on what a user's browser can likely handle ... the smallest pixel/block size
 * available and finest level of detail when possible").
 *
 * A quick look, once a device: whether it is a touchscreen, its memory and cores where the browser says, which graphics
 * card (a software one is always the lightest), and a short timed draw on WebGL 2. From those a `DeviceClass` (how
 * strong, and whether a phone) and its `DeviceStarts`: which of a page's details, the pixel size and the block size it
 * opens at. Every page on the pixel renderer starts from these; an address (`?detail=`, `?px=`, `?look.blocks.size=`)
 * or the visitor's own pick still wins, and a kept scene keeps its own look.
 *
 * The result is kept in localStorage (`blobscape-device`), so the draw runs once. A page that loses its graphics steps
 * the device down a class for good (`stepDown`, called by `rememberCrash`). `?device=high|mid|low` stands in a class
 * for trying; automated browsers (the checks) get `CHECK_STARTS`, the starts the pages had before this, so a check
 * sees the same picture on any machine. Nothing here is sent anywhere.
 */

export type Strength = 'high' | 'mid' | 'low'

export interface DeviceFacts {
  /** A touchscreen first (`pointer: coarse`): a phone or a tablet. */
  phone: boolean
  /** Gigabytes, as the browser rounds them (Chrome only; at most 8). */
  memory?: number
  cores?: number
  /** The graphics card's name as WebGL gives it. */
  gpu?: string
  /** Milliseconds for `probe`'s fixed draw, the least of a few tries; undefined without WebGL 2, Infinity on a software card. */
  probe?: number
}

export interface DeviceClass {
  strength: Strength
  phone: boolean
}

/** Where a page opens: a step of its own list of details, the pixel size, and Blocks' block size. */
export interface DeviceStarts {
  /** 'high' is the page's finest detail, 'mid' the one it has always started desktops at, 'low' its lightest. */
  detail: Strength
  /** Pixel size, CSS pixels an art pixel. */
  px: number
  /** Blocks' block size, cells of the cut a cube is across. */
  blocks: number
}

/** A graphics card drawn on the processor: as slow as it gets, whatever the draw says. */
export const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i

/**
 * Probe times, milliseconds, a class must come in under (the draw is about a hundred million shader steps). Guesses
 * from the cards' sizes, not measured on many devices: change them here as reports come in.
 */
export const PROBE_HIGH = { desktop: 4, phone: 8 }
export const PROBE_MID = { desktop: 15, phone: 25 }

export function classOf(f: DeviceFacts): DeviceClass {
  const phone = f.phone
  const low = { strength: 'low' as const, phone }
  if (typeof f.probe !== 'number' || !Number.isFinite(f.probe) || (f.gpu && SOFTWARE.test(f.gpu))) return low
  if (f.memory !== undefined && f.memory <= 2) return low
  if (f.cores !== undefined && f.cores <= 2) return low
  const kind = phone ? 'phone' : 'desktop'
  let strength: Strength = f.probe <= PROBE_HIGH[kind] ? 'high' : f.probe <= PROBE_MID[kind] ? 'mid' : 'low'
  // little memory holds less, however quick the card
  if (strength === 'high' && f.memory !== undefined && f.memory < (phone ? 6 : 8)) strength = 'mid'
  if (strength === 'high' && f.cores !== undefined && f.cores < 4) strength = 'mid'
  return { strength, phone }
}

/**
 * What each class opens at. A strong phone gets the middle detail, not the finest: on a phone the finest is cut only
 * to be held to the phone budget again (diorama/phoneBudget.ts), and its pixel size 1 is what Matt plays at on his
 * Pixel 8 Pro (2026-12-03). A middling desktop keeps pixel size 2, since its picture can be four times a phone's.
 */
export function startsOf(c: DeviceClass): DeviceStarts {
  if (c.phone) {
    return c.strength === 'high' ? { detail: 'mid', px: 1, blocks: 3 } : c.strength === 'mid' ? { detail: 'low', px: 1, blocks: 3 } : { detail: 'low', px: 2, blocks: 4 }
  }
  return c.strength === 'high' ? { detail: 'high', px: 1, blocks: 2 } : c.strength === 'mid' ? { detail: 'mid', px: 2, blocks: 3 } : { detail: 'low', px: 2, blocks: 4 }
}

/** The starts every page had before this: a desktop's for automated browsers, so the checks draw what they always did. */
export const CHECK_STARTS: DeviceStarts = { detail: 'mid', px: 2, blocks: 4 }

/** One class lighter (a phone stays a phone). */
export const lighter = (c: DeviceClass): DeviceClass => ({ ...c, strength: c.strength === 'high' ? 'mid' : 'low' })

/** The page's own value for a strength: its finest, the one it has always started desktops at, or its lightest. */
export const byStrength = <T>(s: Strength, values: { high: T; mid: T; low: T }): T => values[s]

// ---------------------------------------------------------------------------------------------------------------------
// In the browser

export const DEVICE_KEY = 'blobscape-device'
/** Bump when the probe or the classes change, so a kept class is measured again. */
const VERSION = 1
/** Days a kept class lasts: browsers and drivers change. */
const KEEP_DAYS = 30

interface Kept { v: number; at: number; facts: DeviceFacts; strength: Strength; phone: boolean; stepped?: number; steppedAt?: number }

const STRENGTHS: Strength[] = ['high', 'mid', 'low']

function local(): Storage | undefined {
  try { return typeof localStorage === 'undefined' ? undefined : localStorage } catch { return undefined }
}

function readKept(): Kept | undefined {
  try {
    const k = JSON.parse(local()?.getItem(DEVICE_KEY) ?? 'null') as Kept | null
    if (!k || k.v !== VERSION || !STRENGTHS.includes(k.strength) || Date.now() - k.at > KEEP_DAYS * 864e5) return undefined
    return k
  } catch { return undefined }
}

function keep(k: Kept) {
  try { local()?.setItem(DEVICE_KEY, JSON.stringify(k)) } catch { /* not kept: measured again next time */ }
}

const VERT = `#version 300 es
in vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`
const FRAG = `#version 300 es
precision highp float;
uniform float uSeed; out vec4 o;
void main() {
  vec2 q = gl_FragCoord.xy * 0.013 + uSeed;
  float a = 0.0;
  for (int i = 0; i < 64; i++) { q = fract(q * 1.37 + vec2(sin(q.y * 5.1), cos(q.x * 4.3))); a += q.x * q.y; }
  o = vec4(fract(a), q, 1.0);
}`
const SIDE = 512, DRAWS = 6, TRIES = 3

/** The graphics card's name and how long a fixed draw takes on it, or nothing where there is no WebGL 2. `evenSoftware` draws on a software card too (for trying the draw itself). */
export function probe(evenSoftware = false): Pick<DeviceFacts, 'gpu' | 'probe'> {
  let gl: WebGL2RenderingContext | null = null
  try {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = SIDE
    gl = canvas.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'high-performance' })
    if (!gl) return {}
    const info = gl.getExtension('WEBGL_debug_renderer_info')
    const gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? '')
    // a software card would take seconds over the draw and is the lightest anyway
    if (SOFTWARE.test(gpu) && !evenSoftware) return { gpu, probe: Infinity }
    const shader = (kind: number, text: string) => { const s = gl!.createShader(kind)!; gl!.shaderSource(s, text); gl!.compileShader(s); return s }
    const prog = gl.createProgram()!
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG))
    gl.bindAttribLocation(prog, 0, 'p'); gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return { gpu }
    gl.useProgram(prog)
    const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.viewport(0, 0, SIDE, SIDE)
    const seed = gl.getUniformLocation(prog, 'uSeed'), px = new Uint8Array(4)
    const run = (draws: number) => {
      const t = performance.now()
      for (let i = 0; i < draws; i++) { gl!.uniform1f(seed, i * 0.17); gl!.drawArrays(gl!.TRIANGLES, 0, 3) }
      gl!.readPixels(0, 0, 1, 1, gl!.RGBA, gl!.UNSIGNED_BYTE, px)
      return performance.now() - t
    }
    run(1) // compiles and warms up
    let best = Infinity
    for (let i = 0; i < TRIES; i++) best = Math.min(best, run(DRAWS))
    return { gpu, probe: best }
  } catch { return {} } finally {
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

function measure(): Kept {
  const nav = navigator as Navigator & { deviceMemory?: number }
  const facts: DeviceFacts = {
    phone: window.matchMedia('(pointer: coarse)').matches,
    memory: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : undefined,
    cores: typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency > 0 ? nav.hardwareConcurrency : undefined,
    ...probe(),
  }
  const c = classOf(facts)
  return { v: VERSION, at: Date.now(), facts, strength: c.strength, phone: c.phone }
}

let known: DeviceClass | undefined

/** This device's class: from `?device=`, else kept, else measured now (a few tens of milliseconds) and kept. */
export function deviceClass(): DeviceClass {
  if (typeof window === 'undefined') return { strength: 'mid', phone: false }
  const asked = new URLSearchParams(location.search).get('device') as Strength | null
  const phone = window.matchMedia('(pointer: coarse)').matches
  if (asked && STRENGTHS.includes(asked)) return { strength: asked, phone }
  if (known) return known
  let k = readKept()
  if (!k) { k = measure(); keep(k) }
  known = { strength: k.strength, phone }
  return known
}

/** Where a page opens on this device. On the server and in automated browsers, `CHECK_STARTS`. */
export function deviceStarts(): DeviceStarts {
  if (typeof window === 'undefined') return CHECK_STARTS
  const asked = new URLSearchParams(location.search).has('device')
  if (!asked && navigator.webdriver) return CHECK_STARTS
  return startsOf(deviceClass())
}

/** What `deviceClass` measured, for a page that shows it. */
export const deviceFacts = (): DeviceFacts | undefined => readKept()?.facts

/** The page lost its graphics: this device is a class lighter from now on (until the kept class runs out). */
export function stepDown() {
  if (typeof window === 'undefined') return
  const k = readKept() ?? measure()
  // one failure can be reported more than once (the stage's error, then a throw): one step for it
  if (k.steppedAt && Date.now() - k.steppedAt < 60_000) return
  const next = lighter({ strength: k.strength, phone: k.phone })
  keep({ ...k, strength: next.strength, stepped: (k.stepped ?? 0) + 1, steppedAt: Date.now() })
  known = undefined
}

const STRENGTH_WORDS: Record<Strength, string> = { high: 'strong', mid: 'middling', low: 'light' }

/** A line saying what this device was taken for and why, for under a page's Detail. */
export function deviceSummary(): string {
  if (typeof window === 'undefined') return ''
  const c = deviceClass(), f = deviceFacts()
  const asked = new URLSearchParams(location.search).has('device')
  const what = `${c.phone ? 'phone or tablet' : 'computer'}, ${STRENGTH_WORDS[c.strength]}`
  if (asked) return `Started for a ${what} (set in the address).`
  if (navigator.webdriver) return 'Started at the usual settings (an automated browser).'
  const time = typeof f?.probe === 'number' && Number.isFinite(f.probe) ? `, a test draw took ${f.probe.toFixed(1)} ms` : ''
  return `Started for a ${what}${time}. Pick anything here to change it.`
}
