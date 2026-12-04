import { CELL_H, CELL_W, RAMP_INK, STROKE_FROM, TYPED, TYPED_INK, glyphAtlas, wordGlyphs } from '../../splat-core/glyphs.ts'
import { SPOT_FIT } from '../../splat-core/halftone.ts'
import { knitChart } from '../../splat-core/knit.ts'
import { KNIT_PATTERNS } from '../styles/knitLooks.ts'

/**
 * Screens: styles that are a pass over the finished picture, drawn at the screen's own size (private; pages reach
 * them as `PixelStageLook.screen`). The art is finished as ever (light, lines, water, glass, halo, grade, levels) into a
 * target the size of the art, and one more pass draws the canvas, which for these is as many device pixels across as
 * the art's pixels cover, so a dot, a letter or a tile can be finer than an art pixel. Each pixel of that pass reads
 * the art, the depths and the ids. Sizes a look gives are in CSS pixels. A screen's grid is laid on the canvas, so the
 * picture slides under it as the view moves.
 *
 * Every screen shares one set of uniforms (`uA`, `uB`, two colors, a mode), filled by `screenUniforms`, and is
 * compiled the first time it is asked for, so a phone pays only for the one on show.
 */
type Rgb1 = readonly [number, number, number]

/** A printed picture: dots of ink on paper, a screen an ink, each at its own angle. */
export interface HalftoneScreen {
  /** Which screen this is. */
  kind: 'halftone'
  /** A dot's cell, in CSS pixels. */
  dot: number
  /** Four process inks, or one ink alone. */
  inks: 'cmyk' | 'mono'
  /** The one ink's color, sRGB 0 to 1 (with `mono`). */
  ink: Rgb1
  /** The paper's color, sRGB 0 to 1. */
  paper: Rgb1
  /** How far each plate is off true, in CSS pixels. */
  shift: number
}

/** The picture as characters in rows: letters by how much ink each lays down, braille dots, or quarter blocks. */
export interface TextScreen {
  /** Which screen this is. */
  kind: 'text'
  /** Letters by how much ink each lays down; braille dots; quarter blocks; `words` written along every row; a typewriter's strikes, one key or two over one another, a little off line. */
  set: 'ascii' | 'braille' | 'blocks' | 'words' | 'typed'
  /** With `ascii`: a cell an edge runs through takes | _ / or \\ instead. */
  strokes?: boolean
  /** With `words`: what is written (capitals, digits and a few signs; at most 64 characters). */
  words?: string
  /** A font pixel, in CSS pixels (a character is 6 by 8 of them). */
  size: number
  /** How much of each thing's own color its characters take, 0 (all in `ink`) to 1. */
  color: number
  /** The characters' own color, sRGB 0 to 1. */
  ink: Rgb1
  /** The color behind the characters, sRGB 0 to 1. */
  ground: Rgb1
}

/** The picture as small tiles set in grout. */
export interface MosaicScreen {
  /** Which screen this is. */
  kind: 'mosaic'
  /** A tile's side, in CSS pixels. */
  tile: number
  /** The grout's width between tiles, in CSS pixels. */
  grout: number
  /** The grout's color, sRGB 0 to 1. */
  groutColor: Rgb1
  /** How much tiles differ from one another, 0 to 1. */
  vary: number
  /** How deep each tile's bevel is, 0 (flat) to 1. */
  bevel: number
  /** Rows set off by half a tile, as bricks are laid. */
  brick: boolean
}

/** The picture on a picture tube: curved glass, scanlines, color smeared along each line, noise and a rolling band. */
export interface CrtScreen {
  /** Which screen this is. */
  kind: 'crt'
  /** How much the glass curves the picture at its corners, 0 (flat) to 1. */
  curve: number
  /** How dark the gaps between scanlines are, 0 to 1. */
  scan: number
  /** How far color smears along each line, 0 to 1. */
  bleed: number
  /** How much tape noise there is, 0 to 1. */
  noise: number
  /** How much rows wander sideways, 0 to 1; 0 holds still. */
  wobble: number
}

/** The picture as a heat camera shows it: what is brightly lit or glows is hot. */
export interface ThermalScreen {
  /** Which screen this is. */
  kind: 'thermal'
  /** The colors heat is shown in, coolest to hottest: a camera's iron ramp, a rainbow, or black to white. */
  ramp: 'iron' | 'rainbow' | 'white'
  /** How far heat spreads round a thing, in CSS pixels. */
  spread: number
  /** How much sensor noise there is, 0 to 1. */
  noise: number
}

/** The picture as a drawing on blueprint paper: lines where things end and meet, over a ruled grid. */
export interface BlueprintScreen {
  /** Which screen this is. */
  kind: 'blueprint'
  /** The paper's color, sRGB 0 to 1. */
  paper: Rgb1
  /** The lines' color, sRGB 0 to 1. */
  ink: Rgb1
  /** The grid's squares, in CSS pixels (every fifth line is heavier); 0 for none. */
  grid: number
  /** How much of each thing's own light and dark is washed in under the lines, 0 to 1. */
  fill: number
}

/** The picture as watercolor: thin paint that runs, pools at its edges and gathers in the paper's tooth, bare paper for the lights. */
export interface WashScreen {
  /** Which screen this is. */
  kind: 'wash'
  /** How far paint runs, in CSS pixels. */
  bleed: number
  /** How much darker paint dries where a wash ends, 0 to 1. */
  edges: number
  /** How much the paper's tooth shows, 0 to 1. */
  grain: number
  /** How strong the paint is: 1 as it comes, more for deeper color. */
  strength: number
  /** A drawn line where things end and meet, 0 (none) to 1, in `line`. */
  pencil: number
  /** The paper's color, sRGB 0 to 1. */
  paper: Rgb1
  /** The drawn line's color, sRGB 0 to 1. */
  line: Rgb1
}

/** The picture as tubes of light round every thing, glowing onto dark bodies, a brightness running along them. */
export interface NeonScreen {
  /** Which screen this is. */
  kind: 'neon'
  /** How far the tubes' light reaches, in CSS pixels. */
  reach: number
  /** How strong the tubes' light is: 1 as it comes. */
  glow: number
  /** How much of each body's own color shows, 0 to 1. */
  body: number
  /** How fast the brightness runs along the tubes; 0 holds still. */
  pace: number
  /** The color behind the scene, sRGB 0 to 1. */
  ground: Rgb1
}

/** The picture knitted: a stitch a cell, each a V of yarn lying over the one below. */
export interface KnitScreen {
  /** Which screen this is. */
  kind: 'knit'
  /** A stitch's width, in CSS pixels. */
  stitch: number
  /** The yarns, at most 10: the sweater's body, the pattern's main yarn and its second, then the rest. The picture is knitted in the nearest of every yarn but the body's. */
  yarns: readonly Rgb1[]
  /** The bands of pattern from the top and bottom edges inward, ids of splat-core/knit.ts `MOTIFS`; none for a plain body. */
  bands: readonly string[]
  /** One of the named patterns (`KNIT_PATTERNS`: nordic, forest, reindeer, hearts, none), whose bands are knitted in place of `bands`. */
  pattern?: string
  /** Small dots of the pattern's yarn over the plain body. */
  snow: boolean
}

/** Pixel art with a bad signal: rows slid sideways, colors split apart, blocks read from elsewhere, in bursts. */
export interface GlitchScreen {
  /** Which screen this is. */
  kind: 'glitch'
  /** The share of the time a burst is on, 0 to 1. */
  bursts: number
  /** How strong a burst is, 0 to 1. */
  strength: number
  /** How far red and blue part, in art pixels. */
  split: number
  /** How many blocks break in a burst, 0 to 1. */
  blocks: number
  /** Steps a second. */
  pace: number
}

/** The picture for red and cyan glasses: each eye's view slid apart by how far a thing is from the screen's own depth. */
export interface AnaglyphScreen {
  /** Which screen this is. */
  kind: 'anaglyph'
  /** How far apart the eyes' pictures slide at most, in CSS pixels. */
  depth: number
  /** How much of the scene comes out of the screen toward the eye, 0 (all behind it) to 1. */
  pop: number
  /** How the two eyes' pictures are mixed into red and cyan: Dubois's least squares (`balanced`), full color, half color, or gray. */
  colors: 'balanced' | 'full' | 'half' | 'gray'
}

/** A risograph print: a few bright spot inks, each laid as grain and a little off true, one over another on paper. */
export interface RisoScreen {
  /** Which screen this is. */
  kind: 'riso'
  /** The inks, at most three, sRGB 0 to 1: each takes the share of the picture's dark that it can make. */
  inks: readonly Rgb1[]
  /** The paper's color, sRGB 0 to 1. */
  paper: Rgb1
  /** How grainy the ink lies, 0 (an even tint) to 1. */
  grain: number
  /** How far each drum is off true, in CSS pixels. */
  shift: number
  /** How strong the inks are: 1 as they come. */
  strength: number
}

/** A linocut: one ink where the picture is dark, the lights carved away in gouges, with flecks of ink left where the cutter skipped. */
export interface LinoScreen {
  /** Which screen this is. */
  kind: 'lino'
  /** The ink's color, sRGB 0 to 1. */
  ink: Rgb1
  /** The paper's color, sRGB 0 to 1. */
  paper: Rgb1
  /** How dark a place must be to be left uncut, 0 to 1. */
  cut: number
  /** The gouges' spacing, in CSS pixels. */
  gouge: number
  /** How many flecks of ink are left in what was cut away, 0 to 1. */
  chatter: number
  /** A second block printed under the first: how dark a place must be for it, 0 (no second block) to 1. */
  under: number
  /** The second block's ink, sRGB 0 to 1. */
  underInk: Rgb1
}

/** A drawing in pencil or charcoal: hatching that comes in set by set as the picture darkens, catching on the paper's tooth. */
export interface PencilScreen {
  /** Which screen this is. */
  kind: 'pencil'
  /** The hatching's spacing, in CSS pixels. */
  spacing: number
  /** 0 a sharp pencil's lines, 1 charcoal: broad smudged tone. */
  soft: number
  /** How strong the drawn outlines are, 0 to 1. */
  lines: number
  /** How much of each thing's own color the marks take, 0 (all in `lead`) to 1. */
  color: number
  /** The pencil's or charcoal's color, sRGB 0 to 1. */
  lead: Rgb1
  /** The paper's color, sRGB 0 to 1. */
  paper: Rgb1
}

/** Cross-stitch: a cross of thread a square of cloth, in a few shades a color. */
export interface CrossStitchScreen {
  /** Which screen this is. */
  kind: 'crossstitch'
  /** A stitch's square, in CSS pixels. */
  stitch: number
  /** Shades of thread a color channel (2 and up). */
  shades: number
  /** The cloth's color, sRGB 0 to 1. */
  cloth: Rgb1
  /** Whether the backdrop is stitched too, or left as bare cloth. */
  fill: boolean
}

/** A chalk drawing on a board: dusty lines round every thing, the lights rubbed in with the side of the stick. */
export interface ChalkScreen {
  /** Which screen this is. */
  kind: 'chalk'
  /** The board's color, sRGB 0 to 1. */
  board: Rgb1
  /** How wide the lines are, in CSS pixels. */
  width: number
  /** How much of the lights is rubbed in with the side of the stick, 0 to 1. */
  fill: number
  /** How much of each thing's own color the chalk takes, 0 (white chalk) to 1. */
  color: number
}

/**
 * A stained glass window: the picture cut into panes of colored glass held in lead. The panes are cells fixed in the
 * world (a Voronoi of a jittered grid, measured along each surface rather than through it), so they stay on their
 * surfaces as the view turns and slides; each is one color, the picture's at the pane's own middle, made richer and
 * lit from behind. The backdrop is glass too, in larger panes fixed on the screen.
 */
export interface StainedGlassScreen {
  /** Which screen this is. */
  kind: 'glass'
  /** A pane's size, as a share of how far the scene reaches. */
  pane: number
  /** The lead's width, in CSS pixels. */
  lead: number
  /** How bright the light behind the window is toward its middle, 0 to 1. */
  behind: number
  /** How much panes differ from one another and how uneven the glass inside each one is, 0 to 1. */
  vary: number
  /** The backdrop's panes, in CSS pixels. */
  sky: number
  /** The lead's color, sRGB 0 to 1. */
  leadColor: Rgb1
}

/** A style that is a pass over the finished picture at the screen's own size. */
export type ScreenLook = StainedGlassScreen | RisoScreen | LinoScreen | PencilScreen | CrossStitchScreen | ChalkScreen | HalftoneScreen | TextScreen | MosaicScreen | CrtScreen | ThermalScreen | BlueprintScreen | WashScreen | NeonScreen | KnitScreen | GlitchScreen | AnaglyphScreen

/** The kinds of screen there are. */
export const SCREENS = ['halftone', 'text', 'mosaic', 'crt', 'thermal', 'blueprint', 'wash', 'neon', 'knit', 'glitch', 'anaglyph', 'riso', 'lino', 'pencil', 'crossstitch', 'chalk', 'glass'] as const

/** What a screen's shader is handed: two sets of four numbers, two colors and a whole number. */
export interface ScreenUniforms { a: number[]; b: number[]; c0: Rgb1; c1: Rgb1; mode: number; /** Up to `SCREEN_COLORS` more colors, and up to `SCREEN_INTS` whole numbers. */ colors?: readonly Rgb1[]; ints?: readonly number[] }
/** The most colors and whole numbers a screen can be handed beside the rest. */
export const SCREEN_COLORS = 10, SCREEN_INTS = 64

const ZERO: Rgb1 = [0, 0, 0]

/** A look's settings as its shader's uniforms. */
export function screenUniforms(s: ScreenLook): ScreenUniforms {
  switch (s.kind) {
    case 'halftone': return { a: [s.dot, s.shift, 0, 0], b: [0, 0, 0, 0], c0: s.paper, c1: s.ink, mode: s.inks === 'mono' ? 1 : 0 }
    case 'text': return { a: [s.size, s.color, 0, 0], b: [s.strokes ? 1 : 0, 0, 0, 0], c0: s.ground, c1: s.ink, mode: ['ascii', 'braille', 'blocks', 'words', 'typed'].indexOf(s.set), ints: s.set === 'words' ? wordGlyphs(s.words ?? 'BLOBSCAPE').slice(0, SCREEN_INTS) : undefined }
    case 'mosaic': return { a: [s.tile, s.grout, s.vary, s.bevel], b: [0, 0, 0, 0], c0: s.groutColor, c1: ZERO, mode: s.brick ? 1 : 0 }
    case 'crt': return { a: [s.curve, s.scan, s.bleed, s.noise], b: [s.wobble, 0, 0, 0], c0: ZERO, c1: ZERO, mode: 0 }
    case 'thermal': return { a: [s.spread, s.noise, 0, 0], b: [0, 0, 0, 0], c0: ZERO, c1: ZERO, mode: s.ramp === 'iron' ? 0 : s.ramp === 'rainbow' ? 1 : 2 }
    case 'blueprint': return { a: [s.grid, s.fill, 0, 0], b: [0, 0, 0, 0], c0: s.paper, c1: s.ink, mode: 0 }
    case 'wash': return { a: [s.bleed, s.edges, s.grain, s.strength], b: [s.pencil, 0, 0, 0], c0: s.paper, c1: s.line, mode: 0 }
    case 'neon': return { a: [s.reach, s.glow, s.body, s.pace], b: [0, 0, 0, 0], c0: s.ground, c1: ZERO, mode: 0 }
    case 'knit': return { a: [s.stitch, 0, 0, 0], b: [0, 0, 0, 0], c0: ZERO, c1: ZERO, mode: 0, colors: s.yarns.slice(0, SCREEN_COLORS) }
    case 'glitch': return { a: [s.bursts, s.strength, s.split, s.blocks], b: [s.pace, 0, 0, 0], c0: ZERO, c1: ZERO, mode: 0 }
    case 'riso': return { a: [s.grain, s.shift, 0, s.strength], b: [0, 0, 0, 0], c0: s.paper, c1: ZERO, mode: 0, colors: s.inks.slice(0, 3) }
    case 'lino': return { a: [s.cut, s.gouge, s.chatter, 0], b: [s.under, 0, 0, 0], c0: s.paper, c1: s.ink, mode: 0, colors: [s.underInk] }
    case 'pencil': return { a: [s.spacing, s.soft, s.lines, s.color], b: [0, 0, 0, 0], c0: s.paper, c1: s.lead, mode: 0 }
    case 'crossstitch': return { a: [s.stitch, s.shades, 0, 0], b: [0, 0, 0, 0], c0: s.cloth, c1: ZERO, mode: s.fill ? 1 : 0 }
    case 'chalk': return { a: [s.width, s.fill, s.color, 0], b: [0, 0, 0, 0], c0: s.board, c1: ZERO, mode: 0 }
    case 'glass': return { a: [s.pane, s.lead, s.behind, s.vary], b: [s.sky, 0, 0, 0], c0: s.leadColor, c1: ZERO, mode: 0 }
    case 'anaglyph': return { a: [s.depth, s.pop, 0, 0], b: [0, 0, 0, 0], c0: ZERO, c1: ZERO, mode: ['balanced', 'full', 'half', 'gray'].indexOf(s.colors) }
  }
}

/** The font a text screen reads, as one strip of bytes. */
export const screenFont = glyphAtlas

/** A stitch's width and height in device pixels, as the knitting's shader works them out. */
export function stitchPixels(stitch: number, ratio: number): [number, number] {
  const w = Math.max(4, Math.floor(stitch * ratio + 0.5))
  return [w, Math.max(3, Math.floor(w * 0.8 + 0.5))]
}

/**
 * The bytes a screen reads beside the art (`uData`), for a canvas `across` by `down` device pixels: the font for text,
 * the sweater's chart for knitting (a stitch a byte: 0 the body, 1 and 2 the pattern's yarns), nothing for the rest.
 * `key` says when it must be made again.
 */
export function screenData(s: ScreenLook, across: number, down: number, ratio: number): { key: string; width: number; height: number; make: () => Uint8Array } | undefined {
  if (s.kind === 'text') { const f = glyphAtlas(); return { key: 'font', width: f.width, height: f.height, make: () => f.data } }
  if (s.kind === 'knit') {
    const [w, h] = stitchPixels(s.stitch, ratio), cols = Math.ceil(across / w), rows = Math.ceil(down / h)
    const bands = KNIT_PATTERNS.find((p) => p.id === s.pattern)?.bands ?? s.bands
    return { key: `knit ${cols} ${rows} ${bands.join(',')} ${s.snow}`, width: cols, height: rows, make: () => knitChart(cols, rows, { bands, snow: s.snow }) }
  }
  return undefined
}

/** The level the halftone's spot function is cut at for a dot of an area: `spotLevel` in splat-core/halftone.ts, here for the test that holds the two in step. */
export function spotCut(area: number): number {
  const b = 1 - 2 * Math.min(1, Math.max(0, area))
  return SPOT_FIT[0] * b + SPOT_FIT[1] * b ** 3 + SPOT_FIT[2] * b ** 5 + SPOT_FIT[3] * b ** 7
}

const f = (n: number) => (Number.isInteger(n) ? `${n}.` : `${n}`)

const HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uArt, uDepthMap, uIds, uData, uPane;
// whether the scene has glass drawn this frame (uPane is then the nearest glass's depth, 1 where there is none)
uniform float uHasPane;
// the canvas in device pixels, the device pixels an art pixel covers, the device pixels a CSS pixel covers, the time
uniform vec2 uSize;
uniform float uScale, uRatio, uTime;
uniform vec4 uA, uB;
uniform vec3 uC0, uC1;
uniform int uMode, uColorCount, uIntCount;
uniform vec3 uColors[${SCREEN_COLORS}];
uniform int uInts[${SCREEN_INTS}];
// the camera the art was drawn through, and how far the scene reaches from the world's origin
uniform vec3 uOrigin, uRight, uUp, uFwd;
uniform float uUnit, uDepth, uReach;
// 0 for a flat view; with perspective how much wider an art pixel is a unit further along the view (camera.ts)
uniform float uPersp;
out vec4 color;
ivec2 artCell(vec2 d) { return clamp(ivec2(floor(d / uScale)), ivec2(0), textureSize(uArt, 0) - 1); }
// the finished art at a place on the canvas (device pixels from the bottom left); its fourth number is how much it glows
vec4 artAt(vec2 d) { return texelFetch(uArt, artCell(d), 0); }
vec3 artSmooth(vec2 d) { return texture(uArt, d / uSize).rgb; }
bool sceneAt(vec2 d) { return texelFetch(uDepthMap, artCell(d), 0).r < 1.; }
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// where in the world the scene's surface at a place on the canvas is
vec3 worldAt(vec2 d) {
  ivec2 p = artCell(d);
  vec2 s = vec2(p) + 0.5 - vec2(textureSize(uArt, 0)) * 0.5;
  float along = (texelFetch(uDepthMap, p, 0).r * 2. - 1.) / uDepth;
  // (camera.ts \`unprojectView\` is the twin)
  return uOrigin + uFwd * along + (uRight * s.x + uUp * s.y) * (uUnit + uPersp * along);
}
float hash(vec2 p) { uvec2 q = uvec2(ivec2(floor(p))) * uvec2(1597334673u, 3812015801u); uint n = (q.x ^ q.y) * 1597334673u; return float(n >> 8) / 16777216.; }
`

// Where lines run on the art: between two art pixels, and at one (looked for right and up, so a line is a pixel wide)
const EDGES = `
int partAt(ivec2 p) { vec2 i = texelFetch(uIds, p, 0).rg; return int(i.r * 255. + 0.5) + int(i.g * 255. + 0.5) * 256; }
float depthAt(ivec2 p) { return texelFetch(uDepthMap, p, 0).r; }
// whether a line runs between two art pixels: one is scene and the other not, they are parts apart, or one is clearly nearer
float between(ivec2 a, ivec2 b) {
  float da = depthAt(a), db = depthAt(b);
  if ((da < 1.) != (db < 1.)) return 1.;
  if (da >= 1.) return 0.;
  if (abs(da - db) > 0.004) return 1.;
  return partAt(a) != partAt(b) ? 0.6 : 0.;
}
bool glassAt(ivec2 p) { return uHasPane > 0.5 && texelFetch(uPane, p, 0).r < 1.; }
// where glass ends, on the glass's own side: glass is in none of the scene's own buffers, so its outline is looked for here
float rimAt(ivec2 p, ivec2 top) {
  if (!glassAt(p)) return 0.;
  return glassAt(max(p - ivec2(1, 0), ivec2(0))) && glassAt(min(p + ivec2(1, 0), top)) && glassAt(max(p - ivec2(0, 1), ivec2(0))) && glassAt(min(p + ivec2(0, 1), top)) ? 0. : 1.;
}
float lineAt(ivec2 p) {
  ivec2 top = textureSize(uArt, 0) - 1;
  p = clamp(p, ivec2(0), top);
  float rim = rimAt(p, top);
  if (depthAt(p) >= 1.) return rim;
  if (depthAt(max(p - ivec2(1, 0), ivec2(0))) >= 1. || depthAt(max(p - ivec2(0, 1), ivec2(0))) >= 1.) return 1.;
  return max(rim, max(between(p, min(p + ivec2(1, 0), top)), between(p, min(p + ivec2(0, 1), top))));
}
// smooth noise, 0 to 1
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}`

const HALFTONE = `${HEAD}
const float PI = 3.14159265;
float cut(float area) {
  float b = 1. - 2. * clamp(area, 0., 1.), b2 = b * b;
  return b * (${f(SPOT_FIT[0])} + b2 * (${f(SPOT_FIT[1])} + b2 * (${f(SPOT_FIT[2])} + b2 * ${f(SPOT_FIT[3])})));
}
// how much of an ink a color asks for: cyan, magenta, yellow with the gray they share handed to black
vec4 inksOf(vec3 c) {
  vec3 cmy = 1. - c;
  float k = min(cmy.x, min(cmy.y, cmy.z)) * 0.85;
  return vec4((cmy - k) / max(1. - k, 1e-3), k);
}
// an ink's dot at this pixel: its screen turned by \`angle\`, its plate \`off\` true, the ink its cell's middle asks for
float dotOf(vec2 d, float angle, vec2 off, int ink) {
  float cell = max(2., uA.x * uRatio), s = sin(angle), c = cos(angle);
  vec2 o = d - uSize * 0.5 - off, q = vec2(c * o.x + s * o.y, -s * o.x + c * o.y) / cell;
  vec2 m = (floor(q) + 0.5) * cell, mid = vec2(c * m.x - s * m.y, s * m.x + c * m.y) + uSize * 0.5 + off;
  vec3 at = artAt(mid).rgb;
  float want = uMode == 1 ? 1. - lum(at) : inksOf(at)[ink];
  vec2 uv = fract(q) - 0.5;
  float spot = (cos(2. * PI * uv.x) + cos(2. * PI * uv.y)) * 0.5, soft = 2.2 / cell;
  return smoothstep(-soft, soft, spot - cut(want));
}
void main() {
  vec2 d = gl_FragCoord.xy;
  float shift = uA.y * uRatio;
  vec3 c = uC0;
  if (uMode == 1) c *= mix(vec3(1.), uC1, dotOf(d, 0.7854, vec2(0.), 3));
  else {
    c *= mix(vec3(1.), vec3(0., 0.68, 0.94), dotOf(d, 0.2618, shift * vec2(0.92, 0.39), 0));
    c *= mix(vec3(1.), vec3(0.93, 0., 0.55), dotOf(d, 1.309, shift * vec2(-0.86, 0.52), 1));
    c *= mix(vec3(1.), vec3(1., 0.93, 0.), dotOf(d, 0., shift * vec2(-0.4, -0.92), 2));
    c *= mix(vec3(1.), vec3(0.1, 0.1, 0.12), dotOf(d, 0.7854, vec2(0.), 3));
  }
  // the paper takes ink a little unevenly
  c *= 0.97 + 0.03 * hash(d / max(1., uRatio));
  color = vec4(c, 1.);
}`

const TEXT = `${HEAD}
${EDGES}
const float RAMP[${RAMP_INK.length}] = float[${RAMP_INK.length}](${RAMP_INK.map(f).join(', ')});
const float DOT[8] = float[8](0.0625, 0.5625, 0.8125, 0.3125, 0.4375, 0.9375, 0.6875, 0.1875);
const float TYPED_INK[${TYPED_INK.length}] = float[${TYPED_INK.length}](${TYPED_INK.map(f).join(', ')});
const ivec2 TYPED[${TYPED.length}] = ivec2[${TYPED.length}](${TYPED.map((k) => `ivec2(${k[0]}, ${k[1]})`).join(', ')});
// rooms are dim: a tone is opened up so the whole ramp of characters is used
float toned(float l) { return clamp((l - 0.04) * 2.1, 0., 1.); }
// a part of a cell's tone and color: the art at the middle of the box from \`lo\` to \`hi\`, nothing where the scene is not
vec4 part(vec2 lo, vec2 hi) {
  vec2 m = (lo + hi) * 0.5, q = (hi - lo) * 0.25;
  vec3 sum = vec3(0.); float n = 0.;
  for (int i = 0; i < 4; i++) {
    vec2 at = m + q * vec2(i % 2 == 0 ? -1. : 1., i < 2 ? -1. : 1.);
    if (sceneAt(at)) { sum += artAt(at).rgb; n += 1.; }
  }
  return n > 0. ? vec4(sum / n, n / 4.) : vec4(0.);
}
bool font(int glyph, ivec2 at) { return at.x >= 0 && at.y >= 0 && at.x < ${CELL_W} && at.y < ${CELL_H} && texelFetch(uData, ivec2(glyph * ${CELL_W} + at.x, at.y), 0).r > 0.5; }
// whether an edge runs between two places: one is scene and the other not, or one is clearly nearer
// (a clear step only: a floor running away from the eye is no edge, and neither are two books side by side)
bool apart(vec2 a, vec2 b) {
  float da = depthAt(artCell(a)), db = depthAt(artCell(b));
  return (da < 1.) != (db < 1.) || (da < 1. && abs(da - db) > 0.02);
}
void main() {
  float px = max(1., floor(uA.x * uRatio + 0.5));
  vec2 size = vec2(${CELL_W}., ${CELL_H}.) * px;
  // rows of text count down from the top
  vec2 d = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y), cell = floor(d / size), lo = cell * size;
  ivec2 in_ = ivec2(floor((d - lo) / px));
  // back to the canvas's own way up to read the art
  #define FLIP(v) vec2((v).x, uSize.y - (v).y)
  vec4 whole = part(FLIP(lo), FLIP(lo + size));
  bool dark = lum(uC0) < lum(uC1);
  float tone = toned(lum(whole.rgb)) * whole.a;
  if (!dark) tone = whole.a > 0. ? (1. - toned(lum(whole.rgb))) * whole.a : 0.;
  bool on = false;
  float strength = 1.;
  if (uMode == 0) {
    int best = 0; float off = 9.;
    for (int i = 0; i < ${RAMP_INK.length}; i++) { float o = abs(RAMP[i] - tone); if (o < off) { off = o; best = i; } }
    if (uB.x > 0.5 && whole.a > 0.) {
      // a cell an edge runs through takes the stroke that lies along it: probes left and right, above and below, and at the corners
      vec2 m = lo + size * 0.5, e = size * 0.32;
      bool lr = apart(FLIP(m - vec2(e.x, 0.)), FLIP(m + vec2(e.x, 0.))), tb = apart(FLIP(m - vec2(0., e.y)), FLIP(m + vec2(0., e.y)));
      bool fall = apart(FLIP(m - e), FLIP(m + e)), rise = apart(FLIP(m + vec2(e.x, -e.y)), FLIP(m + vec2(-e.x, e.y)));
      if (lr && !tb) best = ${STROKE_FROM}, tone = 1.;
      else if (tb && !lr) best = ${STROKE_FROM + 1}, tone = 1.;
      else if (fall && !rise) best = ${STROKE_FROM + 2}, tone = 1.;
      else if (rise && !fall) best = ${STROKE_FROM + 3}, tone = 1.;
    }
    on = font(best, in_);
  } else if (uMode == 1) {
    // braille: eight dots, two across and four down, each on where its own eighth of the cell is light enough
    int c = in_.x / 3, r = in_.y / 2;
    vec2 e = size * vec2(0.5, 0.25), el = lo + vec2(float(c), float(r)) * e;
    vec4 t = part(FLIP(el), FLIP(el + e));
    float tt = dark ? toned(lum(t.rgb)) * t.a : (t.a > 0. ? (1. - toned(lum(t.rgb))) * t.a : 0.);
    on = tt >= DOT[r < 3 ? r + 3 * c : 6 + c] && in_.x % 3 != 2 && in_.y % 2 == 0;
  } else if (uMode == 2) {
    // blocks: the quarters lighter than the middle of the cell's tones, or one even pattern where they are all alike
    float q[4]; float least = 9., most = -9.;
    for (int i = 0; i < 4; i++) {
      vec2 e = size * 0.5, el = lo + vec2(float(i % 2), float(i / 2)) * e;
      vec4 t = part(FLIP(el), FLIP(el + e));
      q[i] = dark ? toned(lum(t.rgb)) * t.a : (t.a > 0. ? (1. - toned(lum(t.rgb))) * t.a : 0.);
      least = min(least, q[i]); most = max(most, q[i]);
    }
    int mine = (in_.x >= ${CELL_W / 2} ? 1 : 0) + (in_.y >= ${CELL_H / 2} ? 2 : 0);
    if (most - least > 0.25) on = q[mine] > (most + least) * 0.5;
    else on = tone > 0.85 || (tone > 0.6 ? (in_.x + in_.y) % 2 == 0 || in_.x % 2 == 0 : tone > 0.35 ? (in_.x + in_.y) % 2 == 0 : tone > 0.12 && in_.x % 2 == 0 && (in_.y + in_.x / 2) % 2 == 0);
  } else if (uMode == 3) {
    // words: written along every row without a break, each letter as bright as its cell (splat-core/glyphs.ts \`wordFor\`)
    int columns = int(ceil(uSize.x / size.x)), g = uInts[(int(cell.y) * columns + int(cell.x)) % max(uIntCount, 1)];
    on = tone >= 0.06 && g > 0 && font(g, in_);
    strength = tone < 0.25 ? 0.3 : tone < 0.5 ? 0.5 : tone < 0.75 ? 0.75 : 1.;
  } else {
    // a typewriter: the strike, or two over one another, whose ink is nearest the tone; each lands a little off line,
    // the ribbon misses a pixel now and then and inks one cell more faintly than the next
    int best = 0; float off = 9.;
    for (int i = 0; i < ${TYPED_INK.length}; i++) { float o = abs(TYPED_INK[i] - tone); if (o < off) { off = o; best = i; } }
    ivec2 keys = TYPED[best];
    ivec2 s0 = ivec2(hash(cell + 3.) < 0.2 ? 1 : 0, hash(cell + 7.) < 0.15 ? 1 : 0), s1 = ivec2(hash(cell + 13.) < 0.5 ? 1 : 0, hash(cell + 17.) < 0.15 ? 1 : 0);
    on = (font(keys.x, in_ - s0) || (keys.y >= 0 && font(keys.y, in_ - s1))) && hash(cell * vec2(${CELL_W}., ${CELL_H}.) + vec2(in_) + 31.) >= 0.12;
    strength = 0.65 + 0.35 * hash(cell + 23.);
  }
  // a thing's own color, lifted to full strength (never more than four times)
  vec3 own = whole.rgb / max(max(whole.r, max(whole.g, whole.b)), 0.25);
  vec3 ink = mix(uC1, dark ? own : own * 0.6, uA.y);
  color = vec4(on ? mix(uC0, ink, strength) : uC0, 1.);
}`

const MOSAIC = `${HEAD}
void main() {
  vec2 d = gl_FragCoord.xy;
  float side = max(3., floor(uA.x * uRatio + 0.5));
  float row = floor(d.y / side);
  float x = d.x + (uMode == 1 && mod(row, 2.) > 0.5 ? side * 0.5 : 0.);
  vec2 cell = vec2(floor(x / side), row), in_ = vec2(x, d.y) - cell * side;
  vec2 mid = (cell + 0.5) * side - vec2(x - d.x, 0.);
  vec3 c = artAt(mid).rgb;
  // each tile a little lighter or darker and warmer or cooler than the next
  float h = hash(cell), h2 = hash(cell + 91.7);
  c *= 1. + (h - 0.5) * 0.5 * uA.z;
  c += vec3(h2 - 0.5, 0., 0.5 - h2) * 0.12 * uA.z;
  // a bevel: the two edges toward the light a little lighter, the two away darker
  float edge = side * 0.22;
  float lit = smoothstep(edge, 0., in_.x) + smoothstep(edge, 0., side - in_.y), shade = smoothstep(edge, 0., side - in_.x) + smoothstep(edge, 0., in_.y);
  c *= 1. + (lit - shade) * 0.22 * uA.w;
  // the grout, each tile's edge a little uneven
  float g = uA.y * uRatio * (0.8 + 0.4 * h), near = min(min(in_.x, side - in_.x), min(in_.y, side - in_.y));
  color = vec4(clamp(near < g * 0.5 ? uC0 * (0.94 + 0.06 * hash(d)) : c, 0., 1.), 1.);
}`

const CRT = `${HEAD}
vec3 yiq(vec3 c) { return vec3(dot(c, vec3(0.299, 0.587, 0.114)), dot(c, vec3(0.596, -0.274, -0.322)), dot(c, vec3(0.211, -0.523, 0.312))); }
vec3 rgb(vec3 c) { return vec3(c.x + 0.956 * c.y + 0.621 * c.z, c.x - 0.272 * c.y - 0.647 * c.z, c.x - 1.106 * c.y + 1.703 * c.z); }
void main() {
  // the tube's glass bulges: places toward the corners are read from further out
  vec2 u = gl_FragCoord.xy / uSize * 2. - 1.;
  u *= 1. + uA.x * 0.12 * vec2(u.y * u.y, u.x * u.x);
  if (abs(u.x) > 1. || abs(u.y) > 1.) { color = vec4(0.02, 0.02, 0.03, 1.); return; }
  vec2 d = (u * 0.5 + 0.5) * uSize;
  float line = floor(d.y / uScale), frame = floor(uTime * 30.);
  // rows wander sideways, and a band of bad tracking rolls up the picture
  float band = smoothstep(0.06, 0., abs(fract(d.y / uSize.y - uTime * 0.17) - 0.5));
  d.x += (hash(vec2(line, frame)) - 0.5) * uB.x * uScale * (1.5 + 5. * band);
  // color is carried at less detail than light and dark, and smears along the line
  vec3 here = yiq(artSmooth(d)), smear = vec3(0.);
  for (int i = 1; i <= 5; i++) smear += yiq(artSmooth(d - vec2(float(i) * 1.5 * uRatio, 0.)));
  here.yz = mix(here.yz, smear.yz / 5., clamp(uA.z, 0., 1.));
  here.x = mix(here.x, smear.x / 5., 0.25 * uA.z);
  vec3 c = rgb(here);
  // a line of the tube an art pixel: bright along its middle
  c *= 1. + (0.35 + 0.9 * sin(3.14159 * fract(d.y / uScale)) - 1.) * uA.y;
  c += (hash(gl_FragCoord.xy + frame * 17.) - 0.5) * 0.16 * uA.w + band * 0.05 * uB.x;
  // darker toward the corners
  c *= 1. - 0.25 * dot(u, u) * uA.x;
  color = vec4(clamp(c, 0., 1.), 1.);
}`

const THERMAL = `${HEAD}
// how hot a place is: what is brightly lit is warm, what gives its own light is hot, the sky is cold
float heatAt(vec2 d) {
  if (!sceneAt(d)) return 0.05;
  vec4 a = artAt(d);
  return clamp(pow(lum(a.rgb), 0.8) * 1.15 + a.a * 0.7, 0., 1.);
}
vec3 ramp(float h) {
  if (uMode == 2) return vec3(h);
  if (uMode == 1) return clamp(vec3(1.5 - abs(4. * h - 3.), 1.5 - abs(4. * h - 2.), 1.5 - abs(4. * h - 1.)), 0., 1.);
  vec3 a = vec3(0.01, 0.0, 0.08), b = vec3(0.36, 0.0, 0.55), c = vec3(0.86, 0.16, 0.2), e = vec3(1., 0.62, 0.05), g = vec3(1., 0.97, 0.75);
  return h < 0.25 ? mix(a, b, h * 4.) : h < 0.5 ? mix(b, c, h * 4. - 1.) : h < 0.75 ? mix(c, e, h * 4. - 2.) : mix(e, g, h * 4. - 3.);
}
void main() {
  vec2 d = gl_FragCoord.xy;
  float r = uA.x * uRatio, h = heatAt(d), round_ = 0.;
  // heat spreads: the warmth of what stands round a place reaches it
  for (int i = 0; i < 8; i++) { float t = float(i) * 0.7854; round_ += heatAt(d + r * vec2(cos(t), sin(t))) + heatAt(d + r * 0.5 * vec2(cos(t + 0.39), sin(t + 0.39))); }
  h = max(h, mix(h, round_ / 16., 0.6));
  h += (hash(floor(d / uScale) + floor(uTime * 15.) * 13.) - 0.5) * 0.06 * uA.y;
  color = vec4(ramp(clamp(h, 0., 1.)), 1.);
}`

const BLUEPRINT = `${HEAD}
${EDGES}
float gridLine(float v, float every) { float m = mod(v, every); return m < max(1., floor(uRatio + 0.5)) ? 1. : 0.; }
void main() {
  vec2 d = gl_FragCoord.xy;
  ivec2 p = artCell(d);
  vec3 c = uC0;
  // a wash of each thing's own light and dark under the lines
  if (depthAt(p) < 1.) c = mix(c, uC1, uA.y * 0.35 * lum(texelFetch(uArt, p, 0).rgb));
  if (uA.x > 0.) {
    float e = max(4., floor(uA.x * uRatio + 0.5));
    float minor = max(gridLine(d.x, e), gridLine(d.y, e)), major = max(gridLine(d.x, e * 5.), gridLine(d.y, e * 5.));
    c = mix(c, uC1, max(minor * 0.16, major * 0.32));
  }
  float l = lineAt(p);
  c = mix(c, uC1, l);
  color = vec4(c, 1.);
}`

const WASH = `${HEAD}
${EDGES}
void main() {
  vec2 d = gl_FragCoord.xy, css = d / uRatio;
  float r = uA.x * uRatio;
  // a wash's edge runs unevenly: the picture is read a little to one side, by a slow wander fixed on the paper
  vec2 at = d + (vec2(noise(css / 19.), noise(css / 19. + 40.)) - 0.5) * r * 2.4;
  vec3 near = artSmooth(at), far = vec3(0.);
  for (int i = 0; i < 8; i++) {
    float t = float(i) * 0.7854;
    vec2 way = vec2(cos(t), sin(t));
    near += artSmooth(at + way * r * 0.7);
    far += artSmooth(at + way * r * 2.4);
  }
  near /= 9.; far /= 8.;
  float tooth = noise(css * 1.4) * 0.6 + noise(css * 0.5 + 9.) * 0.4;
  // how much paint lies here: thinner and thicker as the water carried it, more where a wash ends, gathered in the tooth
  float lay = uA.w * (0.75 + 0.5 * noise(css / 55. + 7.)) * (1. + uA.y * 7. * length(near - far)) * (1. + (tooth - 0.5) * uA.z);
  // the lightest places are bare paper
  float white = (max(near.r, max(near.g, near.b)) + min(near.r, min(near.g, near.b))) * 0.5;
  lay *= 1. - smoothstep(0.8, 0.96, white);
  // see-through paint only darkens the paper
  vec3 c = uC0 * pow(max(near, vec3(0.03)), vec3(lay));
  c *= 1. - (1. - tooth) * 0.07 * uA.z;
  if (uB.x > 0.) c = mix(c, uC1, lineAt(artCell(d)) * uB.x * (0.45 + 0.55 * tooth));
  color = vec4(c, 1.);
}`

const NEON = `${HEAD}
${EDGES}
vec3 full(vec3 c) { return c / max(max(c.r, max(c.g, c.b)), 0.12); }
void main() {
  vec2 d = gl_FragCoord.xy;
  vec3 own = artAt(d).rgb;
  float r = uA.x * uRatio;
  // the tubes' light that reaches here: tubes looked for round about, each in its own color
  vec3 light = vec3(0.);
  for (int i = 0; i < 12; i++) {
    float t = float(i) * 0.5236;
    vec2 way = vec2(cos(t), sin(t));
    for (int k = 1; k <= 3; k++) {
      vec2 q = d + way * r * float(k) / 3.;
      light += lineAt(artCell(q)) * full(artAt(q).rgb) / float(k);
    }
  }
  light *= uA.y / 14.;
  // a brightness runs along the tubes by where they are in the world, two ways through the scene, each part set off
  // from the next by its own number: a bright head with a tail behind it, never quite dark
  vec3 w = worldAt(d);
  float mine = float(partAt(artCell(d)) % 17) / 17.;
  float one = fract(dot(w, vec3(0.74, 0.2, 0.64)) / (uReach * 0.9) - uTime * uA.w * 0.2 + mine);
  float two = fract(dot(w, vec3(-0.5, 0.62, 0.6)) / (uReach * 1.3) - uTime * uA.w * 0.13 + mine * 0.5);
  float shine = 0.45 + 0.55 * max(pow(1. - one, 3.), pow(1. - two, 4.));
  vec3 c = sceneAt(d) ? own * (uA.z + light * 1.6) : uC0 + light * 0.35;
  c += light * 0.5;
  float tube = lineAt(artCell(d));
  c = mix(c, mix(full(own), vec3(1.), 0.4) * shine, tube);
  color = vec4(clamp(c, 0., 1.), 1.);
}`

const KNIT = `${HEAD}
// the distance to the nearer leg of a stitch's V (splat-core/knit.ts \`stitchAt\`)
float leg(vec2 p) {
  vec2 q = vec2(abs(p.x - 0.5), p.y * 0.8), a = vec2(0.37, -0.064), b = vec2(0.1, 1.016), ab = b - a;
  return length(q - a - ab * clamp(dot(q - a, ab) / dot(ab, ab), 0., 1.));
}
vec3 oklab(vec3 c) {
  c = pow(max(c, 0.), vec3(2.2));
  vec3 lms = pow(max(mat3(0.4122, 0.2119, 0.0883, 0.5363, 0.6807, 0.2817, 0.0514, 0.1074, 0.63) * c, 0.), vec3(1. / 3.));
  return mat3(0.2105, 1.978, 0.0259, 0.7936, -2.4286, 0.7828, -0.0041, 0.4506, -0.8087) * lms;
}
// a stitch's yarn: where its middle shows the scene, the yarn nearest the picture there (never the body's; lightness
// counts half, so a thing in shade keeps its hue); elsewhere what the sweater's own chart says
vec3 yarn(vec2 cell, vec2 size) {
  vec2 mid = (cell + 0.5) * size, at = vec2(mid.x, uSize.y - mid.y);
  int pick = int(texelFetch(uData, clamp(ivec2(cell), ivec2(0), textureSize(uData, 0) - 1), 0).r * 255. + 0.5);
  if (sceneAt(at)) {
    // a room is dim and yarn is not: the picture is lifted before its yarn is looked for
    vec3 want = oklab(min(artAt(at).rgb * 1.7 + 0.03, 1.));
    float best = 1e9;
    for (int i = 1; i < uColorCount; i++) { vec3 o = oklab(uColors[i]) - want; float far = dot(o * vec3(0.5, 1., 1.), o * vec3(0.5, 1., 1.)); if (far < best) { best = far; pick = i; } }
  }
  return uColors[min(pick, uColorCount - 1)] * (0.93 + 0.14 * hash(cell + 31.));
}
void main() {
  float w = max(4., floor(uA.x * uRatio + 0.5)), h = max(3., floor(w * 0.8 + 0.5));
  vec2 size = vec2(w, h), d = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y), cell = floor(d / size), in_ = d / size - cell;
  // the tip of the stitch above lies over this one
  float over = leg(in_ + vec2(0., 1.)), mine = leg(in_);
  bool above = over < 0.2;
  float t = (above ? over : mine) / 0.2;
  vec3 y = yarn(above ? cell - vec2(0., 1.) : cell, size);
  float shade = t >= 1. ? 0.42 : mix(0.42, 1. - 0.4 * t * t, min(1., (1. - t) / 0.18));
  color = vec4(y * shade, 1.);
}`

const GLITCH = `${HEAD}
vec3 at(ivec2 p) { ivec2 s = textureSize(uArt, 0); return texelFetch(uArt, ivec2((p.x % s.x + s.x) % s.x, clamp(p.y, 0, s.y - 1)), 0).rgb; }
void main() {
  ivec2 p = artCell(gl_FragCoord.xy);
  float step_ = floor(uTime * uB.x);
  if (hash(vec2(step_, 3.)) >= uA.x) { color = vec4(at(p), 1.); return; }
  // bands of rows slide sideways, and wrap
  float band = floor(float(p.y) / (3. + 9. * hash(vec2(step_, 11.))));
  int slide = hash(vec2(band, step_ + 5.)) < 0.4 ? int((hash(vec2(band, step_)) - 0.5) * 60. * uA.y) : 0;
  int split = int(uA.z * (1. + 3. * hash(vec2(step_, 23.))) + 0.5);
  ivec2 q = p + ivec2(slide, 0);
  vec3 c = vec3(at(q + ivec2(split, 0)).r, at(q).g, at(q - ivec2(split, 0)).b);
  // blocks read from somewhere else, some with their channels turned
  vec2 block = floor(vec2(p) / vec2(28., 9.));
  if (hash(block + step_ * 7.) < uA.w * 0.1) {
    c = at(p + ivec2(int((hash(block + 3.) - 0.5) * 90.), int((hash(block + 9.) - 0.5) * 30.)));
    if (hash(block + 17.) < 0.5) c = c.gbr;
  }
  color = vec4(c, 1.);
}`

const ANAGLYPH = `${HEAD}
float depthAt(vec2 d) { return texelFetch(uDepthMap, artCell(d), 0).r; }
// What one eye sees at a place. Each thing in the art is slid sideways by how far it is from the screen's own depth,
// so every art pixel of the row within the furthest slide is asked where it lands, and the nearest that lands here (within
// an art pixel, since a surface running away from the eye is stretched as it slides) is
// what this eye sees: a near thing covers a far one as it would. Where nothing lands (what the other eye could not
// see either), the picture is stepped to instead.
vec3 eye(vec2 d, float way, float screen, float far) {
  float most = uA.x * uRatio, best = 2., from = d.x;
  int n = min(int(ceil(most * 1.5 / uScale)) + 1, 24);
  for (int k = -24; k <= 24; k++) {
    if (k < -n || k > n) continue;
    float x = (floor(d.x / uScale) + float(k) + 0.5) * uScale;
    float z = min(texelFetch(uDepthMap, artCell(vec2(x, d.y)), 0).r, far);
    float land = x + way * most * clamp((z - screen) / max(far - screen, 1e-4), -1.5, 1.);
    if (abs(land - d.x) <= uScale && z < best) { best = z; from = x; }
  }
  if (best > 1.5) for (int i = 0; i < 5; i++) from = d.x - way * most * clamp((min(depthAt(vec2(from, d.y)), far) - screen) / max(far - screen, 1e-4), -1.5, 1.);
  return artAt(vec2(from, d.y)).rgb;
}
void main() {
  vec2 d = gl_FragCoord.xy;
  // the scene's nearest and furthest depths, from looks spread over the picture
  float near = 1., far = 0.;
  for (int i = 0; i < 36; i++) {
    float z = depthAt(uSize * (vec2(float(i % 6), float(i / 6)) + 0.5) / 6.);
    if (z < 1.) { near = min(near, z); far = max(far, z); }
  }
  if (far <= near) { near = 0.4; far = 0.6; }
  float screen = mix(far, near, 1. - uA.y);
  vec3 l = eye(d, 1., screen, far), r = eye(d, -1., screen, far);
  vec3 c;
  if (uMode == 1) c = vec3(l.r, r.g, r.b);
  else if (uMode == 2) c = vec3(lum(l), r.g, r.b);
  else if (uMode == 3) c = vec3(lum(l), lum(r), lum(r));
  else c = vec3(
    dot(l, vec3(0.456, 0.5, 0.176)) + dot(r, vec3(-0.043, -0.088, -0.002)),
    dot(l, vec3(-0.04, -0.038, -0.016)) + dot(r, vec3(0.378, 0.734, -0.018)),
    dot(l, vec3(-0.015, -0.021, -0.005)) + dot(r, vec3(-0.072, -0.113, 1.226)));
  color = vec4(clamp(c, 0., 1.), 1.);
}`

const RISO = `${HEAD}
${EDGES}
void main() {
  vec2 d = gl_FragCoord.xy, css = d / uRatio;
  vec3 c = uC0;
  for (int i = 0; i < 3; i++) {
    if (i >= uColorCount) break;
    // each drum is a little off true
    float turn = float(i) * 2.1 + 0.5;
    vec2 at = d + uA.y * uRatio * vec2(cos(turn), sin(turn));
    // how much of this ink the picture (lifted, since rooms are dim and these inks are bright) asks for: the dark it
    // shows in what this ink soaks up
    vec3 soaks = 1. - uColors[i];
    float want = pow(clamp(dot(1. - min(artSmooth(at) * 1.7 + 0.04, 1.), soaks) / max(soaks.r + soaks.g + soaks.b, 1e-3), 0., 1.), 1.15) * uA.w;
    // soy ink through a stencil lies as grain, not as a flat tint, and the drum inks unevenly
    float grain = hash(floor(at / max(1., floor(uRatio + 0.5))) + float(i) * 31.) * 0.75 + noise(css * 0.3 + float(i) * 9.) * 0.25;
    float cover = mix(want, smoothstep(grain - 0.3, grain + 0.3, want * 1.1 - 0.05), uA.x) * (0.9 + 0.1 * noise(css / 70. + float(i) * 4.));
    c *= mix(vec3(1.), uColors[i], clamp(cover, 0., 1.));
  }
  color = vec4(c, 1.);
}`

const LINO = `${HEAD}
${EDGES}
void main() {
  vec2 d = gl_FragCoord.xy, css = d / uRatio;
  // a cutter does not follow an edge exactly
  vec2 at = d + (vec2(noise(css / 6.), noise(css / 6. + 30.)) - 0.5) * 2.5 * uRatio;
  bool scene = sceneAt(at);
  float l = scene ? clamp(lum(artSmooth(at)) * 1.2, 0., 1.) : 1.;
  bool ink = l < uA.x;
  // an edge is a white line cut into the black, and a black line left standing in the white
  float line = lineAt(artCell(at));
  if (ink && line > 0.5) ink = false;
  else if (!ink && line >= 1.) ink = true;
  // toward the light the black is opened up with gouges, wider as it gets lighter
  float g = fract((css.x * 0.6 + css.y * 0.8 + noise(css / 14.) * 5.) / max(uA.y, 1.));
  if (ink && l > uA.x * 0.6 && abs(g - 0.5) < 0.4 * (l - uA.x * 0.6) / (uA.x * 0.4)) ink = false;
  // and where the cutter cleared the lights away it skipped: flecks of ink left standing, lying along its way
  if (!ink && uA.z > 0. && noise(vec2(css.x * 0.6 + css.y * 0.8, css.x * 0.8 - css.y * 0.6) / vec2(7., 1.6) + 50.) > 0.95 - 0.1 * uA.z * (scene ? 1. : 0.4)) ink = true;
  vec3 c = uC0;
  // a second block under the first, for the middle tones
  if (uB.x > 0. && scene && l < uB.x) c *= mix(vec3(1.), uColors[0], 0.85 + 0.15 * noise(css / 3.));
  // the roller leaves the ink a little uneven, with specks of paper showing through
  if (ink) c = hash(floor(css)) > 0.985 ? c : mix(c, uC1, 0.9 + 0.1 * noise(css / 5.));
  color = vec4(c, 1.);
}`

const PENCIL = `${HEAD}
${EDGES}
void main() {
  vec2 d = gl_FragCoord.xy, css = d / uRatio;
  float tooth = noise(css * 1.6) * 0.6 + noise(css * 0.6 + 9.) * 0.4;
  // charcoal is laid broad and smudged: the picture is read softened
  vec3 a = artSmooth(d);
  if (uA.y > 0.) {
    vec3 round_ = vec3(0.);
    for (int i = 0; i < 8; i++) { float t = float(i) * 0.7854; round_ += artSmooth(d + vec2(cos(t), sin(t)) * 3. * uRatio * uA.y); }
    a = mix(a, round_ / 8., 0.7 * uA.y);
  }
  float dark = sceneAt(d) ? clamp(1. - lum(a) * 1.7, 0., 1.) : 0.;
  // a colored pencil lays pigment wherever a thing has a color of its own, however light it is: by its least channel,
  // which is how far it stands from the paper's white (by lightness alone a sunlit yellow thing was left bare paper)
  if (sceneAt(d)) dark = mix(dark, max(dark, clamp(1. - min(a.r, min(a.g, a.b)) * 1.5, 0., 0.75)), uA.w);
  // three sets of hatching, each at its own slant, each coming in as the picture darkens; the hand wavers
  float mark = 0.;
  for (int k = 0; k < 3; k++) {
    float turn = 0.6 + float(k) * 1.05, from = 0.08 + float(k) * 0.27;
    float along = dot(css, vec2(cos(turn), sin(turn))) + noise(css / 22. + float(k) * 7.) * 3.;
    float across = abs(fract(along / max(uA.x, 1.)) - 0.5);
    // a stroke presses harder in places
    float press = 0.55 + 0.45 * noise(vec2(along, dot(css, vec2(-sin(turn), cos(turn))) / 18.) + float(k) * 3.);
    if (dark > from) mark = max(mark, (1. - smoothstep(0.16, 0.34, across)) * min(1., (dark - from) * 3. + 0.35) * press);
  }
  float sharp = mark * (0.45 + 0.8 * tooth);
  float smudge = dark * (0.35 + 0.65 * smoothstep(0.3, 0.75, tooth + dark * 0.5));
  vec2 wander = (vec2(noise(css / 9.), noise(css / 9. + 20.)) - 0.5) * 2. * uRatio;
  float line = lineAt(artCell(d + wander)) * (0.55 + 0.45 * tooth) * uA.z;
  float lay = clamp(max(mix(sharp, max(smudge, sharp * 0.6), uA.y), line), 0., 1.);
  vec3 own = a / max(max(a.r, max(a.g, a.b)), 0.2);
  // (a light thing's pigment is its own color at nearly full strength, a dark thing's a deeper shade of it)
  vec3 c = mix(uC0, mix(uC1, own * mix(0.55, 0.9, smoothstep(0.25, 0.7, lum(a))), uA.w), lay);
  color = vec4(c * (1. - (1. - tooth) * 0.05), 1.);
}`

const CROSS = `${HEAD}
void main() {
  vec2 d = gl_FragCoord.xy;
  float side = max(4., floor(uA.x * uRatio + 0.5));
  vec2 cell = floor(d / side), in_ = d / side - cell, mid = (cell + 0.5) * side;
  // the cloth: woven, with a hole at every corner for the needle
  vec3 cloth = uC0 * (0.95 + 0.05 * sin(in_.x * 25.13) * sin(in_.y * 25.13));
  vec2 corner = in_ - floor(in_ + 0.5);
  if (dot(corner, corner) < 0.012) cloth *= 0.72;
  if (!sceneAt(mid) && uMode == 0) { color = vec4(cloth, 1.); return; }
  // the thread: the picture at the square's middle, lifted, in a few shades a color
  float shades = max(uA.y, 2.) - 1.;
  vec3 thread = floor(min(artAt(mid).rgb * 1.5 + 0.03, 1.) * shades + 0.5) / shades;
  // two strands crossed, the one that rises to the right lying over the other
  float over = abs(in_.x + in_.y - 1.) * 0.7071, under = abs(in_.x - in_.y) * 0.7071, half_ = 0.17;
  vec3 c = cloth;
  if (under < half_) c = thread * (1. - 0.4 * pow(under / half_, 2.)) * 0.84;
  if (over < half_) c = thread * (1. - 0.4 * pow(over / half_, 2.));
  // a thread is twisted
  if (over < half_ || under < half_) c *= 0.93 + 0.07 * sin((in_.x * (over < half_ ? 1. : -1.) + in_.y) * 38.);
  color = vec4(c, 1.);
}`

const CHALK = `${HEAD}
${EDGES}
float toned(float l) { return clamp((l - 0.04) * 1.9, 0., 1.); }
void main() {
  vec2 d = gl_FragCoord.xy, css = d / uRatio;
  // the board: wiped, with old chalk left in it
  vec3 board = uC0 * (0.86 + 0.28 * noise(css / 45.)) + 0.035 * noise(css / 11. + 5.);
  float tooth = noise(css * 1.1) * 0.55 + noise(css * 0.4 + 9.) * 0.45;
  vec3 a = artSmooth(d);
  // the lights are rubbed in with the side of the stick: it catches only the board's high places, in streaks
  float streak = 0.6 + 0.4 * noise(vec2(css.x * 0.8 + css.y * 0.6, (css.x * 0.6 - css.y * 0.8) / 14.));
  float fill = sceneAt(d) ? smoothstep(0., 0.22, toned(lum(a)) * 1.05 * streak - (1. - tooth)) * uA.y : 0.;
  // the lines: an edge looked for round about, as wide as the stick's end, wandering as a hand does
  vec2 at = d + (vec2(noise(css / 10.), noise(css / 10. + 20.)) - 0.5) * 2.4 * uRatio;
  float r = max(uA.x * uRatio * 0.5, 0.5), line = lineAt(artCell(at));
  for (int i = 0; i < 4; i++) { float t = float(i) * 1.5708 + 0.4; line = max(line, lineAt(artCell(at + vec2(cos(t), sin(t)) * r))); }
  line *= 0.5 + 0.5 * smoothstep(0.2, 0.6, tooth);
  vec3 own = a / max(max(a.r, max(a.g, a.b)), 0.2);
  vec3 stick = mix(vec3(0.95, 0.95, 0.92), mix(own, vec3(1.), 0.35), uA.z);
  color = vec4(mix(board, stick, clamp(max(fill * 0.8, line), 0., 1.)), 1.);
}`

const GLASS = `${HEAD}
uniform sampler2D uFacing;
// how much less a step along the surface's facing counts than one along it, so panes on a wall are cut across the wall
// and not sliced at a slant by seeds lying in front of it or behind
const float THROUGH = 0.12;
uint mixed(uint n) { n ^= n >> 16; n *= 0x7feb352du; n ^= n >> 15; n *= 0x846ca68bu; n ^= n >> 16; return n; }
vec3 hash3i(ivec3 c) {
  uint n = mixed(uint(c.x) * 1597334673u ^ uint(c.y) * 3812015801u ^ uint(c.z) * 2798796415u);
  return vec3(float(n & 1023u), float((n >> 10) & 1023u), float((n >> 20) & 1023u)) / 1023.;
}
vec2 hash2i(ivec2 c) { vec3 h = hash3i(ivec3(c, 7)); return h.xy; }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
}
int partOf(ivec2 p) { vec2 i = texelFetch(uIds, p, 0).rg; return int(i.r * 255. + 0.5) + int(i.g * 255. + 0.5) * 256; }
float zOf(ivec2 p) { return texelFetch(uDepthMap, p, 0).r; }
// whether the picture at \`b\` is another thing than at \`a\`: the backdrop beside the scene, another part, or the same
// part clearly in front or behind (\`expect\` is how far in front, in the world, the surface at \`a\` would be there)
bool another(ivec2 a, ivec2 b, float expect, float gap) {
  float za = zOf(a), zb = zOf(b);
  if ((za < 1.) != (zb < 1.)) return true;
  if (za >= 1.) return false;
  if (partOf(a) != partOf(b)) return true;
  return abs((zb - za) * 2. / uDepth - expect) > gap;
}
// the art pixel a place in the world is drawn at, and whether it is that place that shows there (not something in front)
bool seenAt(vec3 w, int part, float near, out ivec2 cell) {
  vec2 art = vec2(textureSize(uArt, 0));
  vec3 c = w - uOrigin;
  vec2 s = vec2(dot(c, uRight), dot(c, uUp)) / uUnit + art * 0.5;
  cell = ivec2(floor(s));
  if (any(lessThan(s, vec2(0.))) || any(greaterThanEqual(s, art))) return false;
  float z = zOf(cell);
  if (z >= 1. || partOf(cell) != part) return false;
  return abs((z * 2. - 1.) / uDepth - dot(c, uFwd)) < near;
}
// a color as colored glass: richer, its lightness drawn toward the light coming through, a little different pane to pane
vec3 jewel(vec3 c, vec3 h, float vary) {
  float l = lum(c);
  vec3 rich = max(mix(vec3(l), c, 1.65), 0.);
  float most = max(rich.r, max(rich.g, rich.b));
  // dark glass stays dark but is never black, and light glass is never white: light comes through color
  float want = mix(most, 0.18 + 0.72 * smoothstep(0., 0.85, most), 0.6);
  rich = most > 1e-3 ? rich / most * want : vec3(want);
  rich = mix(rich, vec3(dot(rich, vec3(0.3333))), smoothstep(0.75, 1., want) * 0.25);
  // each pane a little warmer or cooler, lighter or darker
  rich *= 1. + (h.x - 0.5) * 0.28 * vary;
  rich *= vec3(1. + (h.y - 0.5) * 0.16 * vary, 1., 1. + (h.z - 0.5) * 0.16 * vary);
  return rich;
}
void main() {
  vec2 d = gl_FragCoord.xy, art = vec2(textureSize(uArt, 0)), css = d / uRatio;
  float half_ = max(uA.y * uRatio, 1.) * 0.5;
  ivec2 cell = artCell(d), top = ivec2(art) - 1;
  // a speck of another thing a pixel or two across (a gap between discs, a small part among leaves) is taken as part
  // of what is round it, or it would be a dot of lead
  int differ = 0; ivec2 other_ = cell;
  for (int i = 0; i < 8; i++) {
    ivec2 q = clamp(cell + ivec2(i < 3 ? -1 : i < 5 ? 0 : 1, i == 0 || i == 3 || i == 5 ? -1 : i == 2 || i == 4 || i == 7 ? 1 : 0), ivec2(0), top);
    if (another(cell, q, 0., 1e6)) { differ++; other_ = q; }
  }
  if (differ >= 5) cell = other_;
  float z = zOf(cell);
  vec3 glass, h;
  // device pixels to the nearest lead between panes, the way from that lead toward this pixel, and how much glows here
  float toLead = 1e6, glow = 0.;
  vec2 away = vec2(0.);
  // how the surface's depth changes a step across and up the screen, and the step in depth that counts as another thing
  vec2 slope = vec2(0.);
  float gap = 6. * uUnit;
  if (z < 1.) {
    int part = partOf(cell);
    // the surface's facing smoothed over a few art pixels of the same thing, so a bumpy crown of leaves is cut into
    // panes as the form it makes, not leaf by leaf
    vec3 n = texelFetch(uFacing, cell, 0).xyz * 2. - 1.;
    for (int i = 0; i < 8; i++) {
      ivec2 q = clamp(cell + ivec2(round(vec2(cos(float(i) * 0.7854), sin(float(i) * 0.7854)) * 3.)), ivec2(0), ivec2(art) - 1);
      if (zOf(q) < 1. && partOf(q) == part) n += texelFetch(uFacing, q, 0).xyz * 2. - 1.;
    }
    n = dot(n, n) > 1e-6 ? normalize(n) : -uFwd;
    // the surface through this art pixel's own point, met by this device pixel's line of sight, so panes are cut finer
    // than the art's pixels
    vec2 s = d / uScale - art * 0.5;
    vec2 sc = vec2(cell) + 0.5 - art * 0.5;
    vec3 o = uOrigin + (uRight * s.x + uUp * s.y) * uUnit, w0 = uOrigin + (uRight * sc.x + uUp * sc.y) * uUnit + uFwd * ((z * 2. - 1.) / uDepth);
    float fn = dot(uFwd, n);
    fn = fn < 0. ? min(fn, -0.25) : max(fn, 0.25);
    vec3 x = o + uFwd * (dot(w0 - o, n) / fn);
    if (distance(x, w0) > 2. * uUnit) x = w0;
    // the world moved by one art pixel across and up the screen, along the surface
    vec3 ax = uUnit * (uRight - uFwd * (dot(uRight, n) / fn)), ay = uUnit * (uUp - uFwd * (dot(uUp, n) / fn));
    float S = max(uA.x * uReach, 1e-4);
    slope = vec2(dot(ax, uFwd), dot(ay, uFwd));
    gap = max(gap, S * 0.25);
    mat3 M = mat3(1.) - (1. - THROUGH) * outerProduct(n, n);
    ivec3 gc = ivec3(floor(x / S));
    vec3 seeds[27];
    float best = 1e30; int at = 0;
    for (int i = 0; i < 27; i++) {
      ivec3 c = gc + ivec3(i % 3 - 1, (i / 3) % 3 - 1, i / 9 - 1);
      vec3 sd = (vec3(c) + 0.5 + (hash3i(c) - 0.5) * 0.9) * S, v = x - sd;
      seeds[i] = sd;
      float e = dot(v, M * v);
      if (e < best) { best = e; at = i; }
    }
    vec3 a = seeds[at];
    // the lead: how far, on the screen, to the nearest plane halfway to another pane's seed
    for (int i = 0; i < 27; i++) {
      if (i == at) continue;
      vec3 b = seeds[i], va = x - a, vb = x - b, g = 2. * (M * (b - a));
      float F = dot(va, M * va) - dot(vb, M * vb);
      vec2 gs = vec2(dot(g, ax), dot(g, ay));
      float len = length(gs);
      if (len < 1e-9) continue;
      float px = -F / len * uScale;
      if (px < toLead) { toLead = px; away = -gs / len; }
    }
    ivec3 ac = gc + ivec3(at % 3 - 1, (at / 3) % 3 - 1, at / 9 - 1);
    h = hash3i(ac + ivec3(31, 17, 5));
    // the pane's color: the picture at its seed set down on this surface, if that is what shows there; else round here
    vec3 on = a - n * dot(a - x, n), sum = vec3(0.);
    float count = 0.;
    vec3 t1 = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0., 1., 0.)) : cross(n, vec3(1., 0., 0.))), t2 = cross(n, t1);
    for (int i = 0; i < 7; i++) {
      float ang = float(i) * 0.8976, r = i == 0 ? 0. : S * 0.16;
      ivec2 q;
      if (seenAt(on + (t1 * cos(ang) + t2 * sin(ang)) * r, part, max(4. * uUnit, S * 0.6), q)) { vec4 t = texelFetch(uArt, q, 0); sum += t.rgb; glow += t.a; count += 1.; }
    }
    if (count < 1.) {
      // its middle is hidden or on another thing: the picture round about here on the same thing, broadly
      for (int i = 0; i < 9; i++) {
        float ang = float(i) * 0.6981, r = i == 0 ? 0. : 6.;
        ivec2 q = clamp(cell + ivec2(round(vec2(cos(ang), sin(ang)) * r)), ivec2(0), ivec2(art) - 1);
        if (zOf(q) < 1. && partOf(q) == part) { vec4 t = texelFetch(uArt, q, 0); sum += t.rgb; glow += t.a; count += 1.; }
      }
    }
    count = max(count, 1.);
    vec3 c = sum / count;
    glow /= count;
    glass = jewel(c, h, uA.w);
    // the glass is uneven: streaks and ripples that run along the pane, fixed to it
    vec2 uv = vec2(dot(x - a, t1), dot(x - a, t2)) / S;
    float turn = h.z * 6.283;
    vec2 r = vec2(cos(turn) * uv.x + sin(turn) * uv.y, -sin(turn) * uv.x + cos(turn) * uv.y);
    float streak = vnoise(vec2(r.x * 9., r.y * 2.) + h.xy * 40.) * 0.65 + vnoise(r * 22. + h.yz * 40.) * 0.35;
    glass *= 1. + (streak - 0.5) * 0.4 * uA.w;
  } else {
    // the backdrop: larger panes fixed on the screen, in the sky's own colors
    float S = max(uB.x, 8.);
    vec2 p = css / S;
    ivec2 gc = ivec2(floor(p));
    vec2 seeds[9];
    float best = 1e30; int at = 0;
    for (int i = 0; i < 9; i++) {
      ivec2 c = gc + ivec2(i % 3 - 1, i / 3 - 1);
      vec2 sd = vec2(c) + 0.5 + (hash2i(c) - 0.5) * 0.85;
      seeds[i] = sd;
      float e = dot(p - sd, p - sd);
      if (e < best) { best = e; at = i; }
    }
    vec2 a = seeds[at];
    for (int i = 0; i < 9; i++) {
      if (i == at) continue;
      vec2 b = seeds[i], m = (a + b) * 0.5, k = normalize(b - a);
      float px = dot(m - p, k) * S * uRatio;
      if (px < toLead) { toLead = px; away = -k; }
    }
    ivec2 ac = gc + ivec2(at % 3 - 1, at / 3 - 1);
    h = hash3i(ivec3(ac, 3));
    // the sky at the seed's own height; where the scene stands there, at this pixel's
    vec2 sd = clamp(a * S * uRatio, vec2(0.), uSize - 1.);
    vec2 take = sceneAt(sd) ? (sceneAt(vec2(d.x, sd.y)) ? d : vec2(d.x, sd.y)) : sd;
    vec4 t = artAt(take);
    glow = t.a;
    glass = jewel(t.rgb, h, uA.w * 1.4);
    // sky glass is deeper than the sky: a pale blue is cut from blue glass
    glass = max(mix(vec3(lum(glass)), glass, 1.4) * 0.9, 0.);
    vec2 r = (p - a) * vec2(1., 5.) + h.xy * 30.;
    glass *= 1. + (vnoise(r * 3.) - 0.5) * 0.3 * uA.w;
  }
  // light from behind the window, brightest toward its middle and a little above
  vec2 m = (d / uSize - vec2(0.5, 0.6)) * vec2(uSize.x / uSize.y, 1.);
  float behind = 1. + uA.z * (0.55 * exp(-dot(m, m) * 2.2) - 0.18);
  glass *= behind;
  // what gives its own light shines through brighter, toward white
  glass = mix(glass, min(glass * 1.6 + 0.25, 1.), clamp(glow, 0., 1.) * 0.8);
  // a thin bright bevel on the lit side of each lead, a shade on the other
  float bev = toLead - half_;
  if (bev > 0. && bev < 2.2 * uRatio) {
    float side = dot(away, normalize(vec2(-0.6, 0.8)));
    glass *= 1. + (side > 0. ? 0.35 * side : 0.18 * side) * (1. - bev / (2.2 * uRatio));
  }
  // the lead round things: where the picture changes from one thing to another. The share of a small ring of looks round
  // this pixel that land on another thing is about how near the change is, smoothed over the art's own steps, so the
  // lead runs evenly round a thing and not along every stair of its pixels
  float R = half_ + uScale * 0.9, other = 0.;
  for (int i = 0; i < 16; i++) {
    float ang = float(i) * 0.7854 + (i < 8 ? 0. : 0.3927);
    vec2 step = vec2(cos(ang), sin(ang)) * (i < 8 ? R : R * 0.5);
    // (a speck a pixel across is no other thing: the look one art pixel further on must find it too)
    vec2 on = step + normalize(step) * uScale;
    if (another(cell, artCell(d + step), dot(slope, step / uScale), gap) && another(cell, artCell(d + on), dot(slope, on / uScale), gap)) other += i < 8 ? 1. : 1.5;
  }
  float round_ = smoothstep(1.6, 2.6, other);
  float came = max(round_, 1. - smoothstep(half_ - 0.6, half_ + 0.6, toLead));
  // the lead itself: dark, with a dull shine down its middle
  float mid = mix(clamp(1. - toLead / max(half_, 1.), 0., 1.), 0.5, round_);
  vec3 lead = uC0 * (0.75 + 0.6 * mid);
  color = vec4(mix(clamp(glass, 0., 1.), lead, came), 1.);
}`

/** Each screen's fragment shader. */
export const SCREEN_FRAG: Record<ScreenLook['kind'], string> = { halftone: HALFTONE, text: TEXT, mosaic: MOSAIC, crt: CRT, thermal: THERMAL, blueprint: BLUEPRINT, wash: WASH, neon: NEON, knit: KNIT, glitch: GLITCH, anaglyph: ANAGLYPH, riso: RISO, lino: LINO, pencil: PENCIL, crossstitch: CROSS, chalk: CHALK, glass: GLASS }
