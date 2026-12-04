import { keepWaiting } from './pace.ts'
import { CONE_GAIN, CONE_LOOKS, CONE_NEAR, CONE_SPILL, NO_CONE, coneEdges } from './cone.ts'
import { SCREEN_COLORS, SCREEN_FRAG, SCREEN_INTS, screenData, screenUniforms, type ScreenLook } from './screens.ts'
import { FLAG, KIND, MAX_IDS, MAX_PIXEL_MORPH_TARGETS, MAX_STAND_INS, MORPH_FLOATS, SKIN_FLOATS, SURFEL_FLOATS, type DistanceField, type WaterInfo } from './surfels.ts'
import type { Basis, Vec3 } from './camera.ts'
import { PAINT_GLSL, PAINT_WIDTH, type PaintTable } from './paint.ts'
import { MELT_GLSL, MELT_FLOATS, MELT_RADII, MELT_WOBBLE, MAX_MELT_SHAPES, type PixelMelt } from './melt.ts'
import { CAUSTIC_LEAST, CAUSTIC_MOST, CAUSTIC_REFLECT } from '../caustics.ts'
import { MAX_STRETCH } from '../rig.ts'
import { RUSTLE_BEAT, RUSTLE_BEATS, RUSTLE_UP, RUSTLE_WAY } from '../rustle.ts'

/** How much more the ripples bend the lamps' light than their heights say: the swells are a hair high beside a cell, and by their true curve the light is hardly gathered at all. */
export const GLINT_GAIN = 12
/** How much brighter the thrown light is drawn than the engine's falloff leaves it: under the lamps' own light and on dark, damp stone it is otherwise lost. */
export const GLINT_BRIGHT = 8

/**
 * The spike's renderer: a bare WebGL 2 context that draws surfels (surfelData.ts) as hard-edged discs with a depth
 * test into buffers the size of the art (each pixel's paint and glow, the way it faces, its depth), then works the
 * light out once a pixel. No sorting and no blending: the nearest surfel under a pixel's middle is that pixel, whole.
 * It is a throwaway for judging the look; the real one is to be the engine's.
 *
 * A surfel smaller than a pixel is drawn as exactly one pixel (a square a pixel across lands on one pixel's middle),
 * and one seen nearly edge on as a line a pixel wide, so nothing fine is lost between pixel middles.
 *
 * Light (`Lighting`; left out, the surfels' own colors are the picture, as step 1 drew a cut with its light baked in):
 * each pixel is put back in the world from its depth and takes the sky's light, the sun where the sun's own depth map
 * (the same surfels drawn from the sun, about the world's origin so it never swims) says it reaches, and each lamp by
 * distance and facing, less what the scene's distance field (surfelData.ts) finds standing between. Corners are
 * darkened from the depths round each pixel, and a fourth buffer holds each pixel's part, material and flags, which
 * the lines between things are drawn from. A surface seen must face the eye, so a normal is turned to: the cutter's sign is not relied on.
 */
export interface Finish {
  /**
   * The view's perspective (camera.ts `Perspective.persp`): how much wider an art pixel is in the world a unit further
   * along the view, `unit / distance`. Left out or 0, the view is flat.
   */
  persp?: number
  /** Steps a channel is rounded to (2 to 256); under 2, colors are left as they are. */
  levels: number
  /** How much of a step the ordered dither moves a color, 0 to 1. */
  dither: number
  /** How far a disc reaches, in its standard deviations. */
  reach: number
  /** How far a disc is pushed back at its edge, a share of its reach there (stage.ts `settle`); left out, none. */
  settle?: number
  /** In a view with perspective, the shares of the eye's distance between which discs thin out toward the eye (stage.ts `thin`); left out, none do. */
  thin?: [number, number]
  /** The backdrop, top and bottom, sRGB 0 to 1. */
  sky: [Vec3, Vec3]
  /** The lines drawn on the picture, of four kinds; left out, none. */
  lines?: LineLook
  /** How strong the halo round what glows is, 0 (none) and up. */
  halo?: number
  /** How much of the palette's grade (`setGrade`) is laid on, 0 to 1. */
  grade?: number
  /** False draws every surfel in the one color it was cut with; otherwise parts whose paint the table holds are painted a pixel at a time. */
  paint?: boolean
  /** Flat paint: each pattern drawn as its commonest color alone (it needs paint worked out a pixel at a time). */
  flat?: boolean
  /** Shadows between layers, as cut paper casts, and paper grain; left out, none. */
  cutout?: PixelCutoutLook
  /** The picture as ink on paper, in marks attached to the surfaces; left out, the picture as it is lit. */
  engraving?: EngravingLook
  /** Paint laid in brush strokes along each surface; left out, paint a pixel at a time. */
  strokes?: StrokeLook
  /**
   * A style that is a pass over the finished picture at the screen's own size (screens.ts): the look, the device pixels
   * an art pixel covers (the canvas is then that many times the art's size), the device pixels a CSS pixel covers, and the time.
   */
  screen?: { look: ScreenLook; scale: number; ratio: number; time: number }
  /** How the scene's water is drawn, where it has some. */
  water?: PixelWaterLook
  /** How the scene's glass is drawn, where it has some; left out, glass is not drawn at all. */
  glass?: PixelGlassLook
  /** A melt (melt.ts): soft shapes marched a pixel at a time and written into the picture's buffers beside the surfels. */
  melt?: PixelMelt
  /**
   * The aurora behind the scene (aurora.ts): each curtain's foot and brightness a point round the sky, how many curtains
   * and points, how much of it is out (0 to 1), how far round the sky the view has turned (turns), the share of its loop
   * gone by, and its colors from foot to top (sRGB 0 to 1). Drawn softly on the backdrop only.
   */
  aurora?: { rows: Float32Array; bands: number; points: number; out: number; turn: number; share: number; colors: [Vec3, Vec3, Vec3] }
  /**
   * The meteors in the sky (meteors.ts `meteorsAt`): six numbers each (the head's place round the sky in turns and up
   * the picture in shares of its height, the far end of its train's, how bright the head is and the train), how many,
   * how much of the shower is out and how far round the sky the view has turned. Drawn on the backdrop only.
   */
  meteors?: { streaks: Float32Array; count: number; out: number; turn: number }
  /**
   * The clouds over the scene (cloudField.ts): how much cloud stands over each cell of a square grid and how tall it heaps there (two bytes a cell),
   * the level cloud stands over, where the grid lies (its middle x and z, half its side), the height of the clouds' flat
   * undersides, how tall the tallest heap is, their colors underneath and on top (sRGB 0 to 1) and the share of the loop
   * gone by. Marched into a picture of their own and laid softly over the finished one, where the scene is not in front;
   * `scale` is the device pixels an art pixel covers, and with no screen style the canvas is then that many times the
   * art's size, so the clouds are smooth where the art is in pixels.
   */
  clouds?: { scale: number; cells: Uint8Array; size: number; level: number; at: [number, number]; half: number; base: number; thick: number; under: Vec3; top: Vec3; share: number; shadow?: number; flash?: { at: [number, number]; much: number } }
  /**
   * What falls, simulated (fallSim.ts `Fall.write`): eight numbers a particle (where it is, where its tail ends, which
   * it is and its own number) and how many.
   */
  falling?: { rows: Float32Array; count: number }
  /** What falls: rain or snow, how many of them, the wind's push across x and z as a share of the fall, and the time in seconds. */
  fall?: { kind: 'rain' | 'snow'; count: number; wind: [number, number]; time: number }
}

/** A lamp the pixel stage lights the scene by: where, its color times its strength (linear), and its reach, the shape of the engine's `PointLight`. (Not the main entry's `Lamp`, a lamp whose shadows the cutter bakes.) */
export interface PixelLamp {
  /** Where it stands, in the scene's units. */
  position: readonly number[]
  /** Its color times its strength, linear. */
  color: readonly number[]
  /** How far its light reaches, in the scene's units. */
  range: number
  /** It shines one way only (the engine's `LightCone`): what is outside the cone gets `CONE_SPILL` of it, and the air inside shows it. */
  cone?: { toward: readonly number[]; angle: number; soft: number; air: number }
}

export interface Lighting {
  /** The way to the sun (any length). */
  sun: Vec3
  /** The sun's color times its strength, linear. */
  sunColor: Vec3
  /** The light from all round, linear. */
  ambient: Vec3
  /** How hard the sun's shadows are: 1 keeps all of the sun out of them. */
  shadow: number
  lamps: PixelLamp[]
  /** How much thicker than clear air the air is for the light of lamps that shine in a cone (rain, snow and fog show a beam more): 1 left out. */
  lampAir?: number
  /** How many times its own color a glowing thing is drawn. */
  glow: number
  /** How much of a lamp's light what stands in its way takes, 0 to 1 (it needs the scene's distance field). */
  lampShadow: number
  /** How dark corners and creases go, 0 to 1. */
  corners: number
  /** Steps the light's strength is moved onto (2 and up); under 2 it is smooth. */
  steps: number
  /** How much of a step the ordered pattern mixes between two steps, 0 to 1. */
  stepDither: number
  /** How far shade leans cool and full light warm, 0 to 1. */
  shift: number
  /** How far a part with a ramp of its own leans to its shade and light colors, 0 to 1: 1 when left out. */
  ramps?: number
  /** How strongly the sun's beams through the scene's windows show in the air: 0 for none. */
  shafts: number
  /** Ground mist: how thick (0 for none), and the height of its top. */
  mist: number
  mistTop: number
  /** Haze: what lies far off fades into its color (linear), from `from` to `to` units past the plane through `at` (a depth along the way the view looks). */
  haze?: { color: Vec3; from: number; to: number; at: number }
  /** The point the sun's shadow map is laid about (moved onto its own texels, so shadows do not swim); left out, the world's origin. */
  sunAt?: Vec3
  /** How many texels the sun's shadow map is across (2048 left out): fewer costs a slow graphics card less and gives coarser shadows. */
  sunSize?: number
  /** The sun's shadow map is drawn afresh once in this many frames (1 left out); between, the last one is read where it was laid. */
  sunEvery?: number
}

/** A window the sun comes in through (a description's `air.windows`): its middle, half its width and height, the way its wall faces, the floor its beams land on, their color (linear) and how much they are seen. */
export interface WindowBeam {
  /** The window's middle. */
  at: readonly number[]
  /** Half its width and half its height. */
  half: readonly [number, number]
  /** The way its wall faces. */
  facing: 'x' | 'z'
  /** The height of the floor its beams land on. */
  floor: number
  /** The beams' color, linear. */
  color: readonly number[]
  /** How much the beams are seen in the air, 0 to 1. */
  seen: number
}

/** How the pixel stage draws the scene's water; every amount is 0 for none. Lengths are in art pixels. (Not the main entry's `WaterLook`, which colors the blob stage's water surface.) */
export interface PixelWaterLook {
  /** How far a ripple bends what is seen through it, in art pixels a unit of slope and of depth. */
  refract: number
  /** How fast the water takes the color of what is under it, a unit of the way through it. */
  murk: number
  /** How much more than a real surface it mirrors (a real one seen from above mirrors a few parts in a hundred). */
  mirror: number
  /** How deep the water is where foam still lies along a shore, in the scene's units. */
  foam: number
  /** How strongly ripples gather the sun on the bed. */
  caustics: number
}

/**
 * The lines every style draws through: four kinds found from the picture's own buffers, each with its own strength
 * (0 for none, 1 for a full line), a pixel wide on the art's grid, so they ride with the scene as the view slides.
 */
export interface LineLook {
  /** Where a thing ends in front of something further off, or of the backdrop: drawn on the near thing's last pixel. */
  outline: number
  /** Where a surface turns sharply (two neighbors' facings further apart than `creaseAngle`). */
  creases: number
  /** Where two parts meet at one depth: drawn on the lower-numbered part's side, so the line keeps its side. */
  parts: number
  /** Along the edge of a shadow, on its dark side. */
  shadows: number
  /** Degrees two facings must differ by for a crease: 40 when left out. */
  creaseAngle?: number
  /** The ink, sRGB 0 to 1; left out, each line is a darker shade of what it is drawn on. */
  ink?: readonly number[]
}

/**
 * Brush strokes: each surface is ruled into strokes that run along it, and a stroke is one color, the paint found at
 * its middle, so paint gathers into masses as a painter lays it.
 */
export interface StrokeLook {
  /** Gouache: matte, flat strokes that break up toward their ends. Oil: a ridge down each stroke and a bead along its edges. */
  kind: 'gouache' | 'oil'
  /** A stroke's length, in art pixels. */
  length: number
  /** A stroke's width, in art pixels. */
  width: number
  /** How much one stroke differs from the next in lightness and warmth, 0 to 1. */
  vary: number
  /** How strong oil's ridges are, 0 to 1. */
  ridges: number
}

/** The kinds of engraving, in the order the surfel pass numbers them from 1. */
export const ENGRAVINGS = ['hatching', 'crosshatching', 'stipple', 'woodcut'] as const

/**
 * Ink on paper: the lit picture's brightness decides, pixel by pixel, whether a mark attached to the surface there
 * takes ink. Darker light brings more of each mark out, so tone is carried by how much ink lies on the paper.
 */
export interface EngravingLook {
  /** Lines round the form, lines crossed by a second set in deep shade, dots, or white lines cut out of black. */
  kind: (typeof ENGRAVINGS)[number]
  /** How far apart the lines (or how big the dots' cells) are, in art pixels. */
  spacing: number
  /** The ink's color, sRGB 0 to 1. */
  ink: readonly number[]
  /** The paper's color, sRGB 0 to 1. */
  paper: readonly number[]
  /** How much of each thing's own color shows in its ink and on its paper, 0 (two colors only) to 1. */
  color: number
  /** How much ink there is overall: 1 as it comes, more for a darker print. */
  weight: number
}

/**
 * Layers of cut paper (the pixel stage's; the main entry's `CutoutLook` is the blob stage's filter, sized in CSS
 * pixels, where this one is in art pixels): whatever stands nearer than a pixel, a little way toward the light on the picture, lays a
 * shadow on it, as one sheet of paper does on the sheet behind. The backdrop takes shadows too.
 */
export interface PixelCutoutLook {
  /** How far a shadow reaches, in art pixels (up to 16). */
  shadow: number
  /** How dark it is, 0 to 1. */
  strength: number
  /** How soft its far edge is, 0 (one flat shadow) to 1 (fading out). */
  soft: number
  /** The way the light comes from on the picture, in degrees: 0 from the right, 90 from above. */
  from: number
  /** How much paper grain shows, 0 to 1. */
  grain: number
}

/** How the pixel stage draws glass; every amount is 0 for none. Lengths are in art pixels. (Not the main entry's `GlassLook`, the stained glass look.) */
export interface PixelGlassLook {
  /** How far a tilted pane bends what is seen through it, in art pixels. */
  bend: number
  /** How much of its own color the glass lays on what is behind it: 1 as its parts say. */
  tint: number
  /** How bright the sun's and the lamps' glints on it are. */
  shine: number
  /** How bright the line along its edges is. */
  rim: number
  /** How much the glass colors the sun's light that passes through it, 0 to 1: 1 when left out. */
  shade?: number
}

/** A ball pressing on the water: where its ring cuts the surface (x, z), the ring's radius and how far it stands over it. */
export interface WaterBody { x: number; z: number; r: number; over: number }
/** A drop landing: where, its half width and its depth. */
export interface WaterDrop { x: number; z: number; r: number; depth: number }

/** How many frames may be with the graphics card, unfinished, when another is drawn. */
const IN_FLIGHT = 2
/** A card that takes longer than this (ms) over a frame is given one at a time, as before `IN_FLIGHT`. */
const SLOW_FRAME = 150
/** Surfels a row of the loose things' table. */
export const LOOSE_ROW = 256
export const MAX_LAMPS = 16
export const MAX_BODIES = 16
export const MAX_DROPS = 8
/** The water's clock: it is stepped by this much however fast frames come, so the same taps make the same rings. */
export const WATER_TICK = 1 / 60
const SHADOW_SIZE = 2048
/** The side of the sun's map of glass: coarser, since a tinted shadow's edge is soft anyway. */
const GLASS_SHADOW_SIZE = 1024
/**
 * With perspective, a disc whose middle is nearer the eye than this share of the way from the eye to the target's plane
 * is not drawn (a fern brushing the lens would fill the picture).
 */
const NEAR_SHARE = 0.06

const BAYER = `
uniform ivec2 uCell;
const float BAYER[16] = float[16](0., 8., 2., 10., 12., 4., 14., 6., 3., 11., 1., 9., 15., 7., 13., 5.);
// the ordered pattern, laid on the world's grid of pixels (\`cell\` is the picture's corner on it), not the screen's, so
// it rides with the scene as the view slides
float bayerAt(ivec2 cell) {
  ivec2 p = (ivec2(gl_FragCoord.xy) + cell) & 3;
  return (BAYER[p.y * 4 + p.x] + 0.5) / 16. - 0.5;
}`

const FINISH = `
uniform float uLevels, uDither;
vec3 finish(vec3 c, ivec2 cell) {
  if (uLevels < 2.) return c;
  return clamp(floor(c * (uLevels - 1.) + bayerAt(cell) * uDither + 0.5) / (uLevels - 1.), 0., 1.);
}`

// The view's arithmetic for a flat view and one with perspective alike (camera.ts \`projectView\`, \`unprojectView\` and
// \`sightOf\` are the twins: change both). A point \`along\` past the target's plane is drawn \`unit + uPersp · along\`
// world units an art pixel; uPersp is 0 for a flat view. The depth buffer holds \`along\` (evenly) for both. Needs
// uRight, uUp, uFwd and uOrigin declared before it.
const VIEW_GLSL = `
uniform float uPersp;
// how wide an art pixel is in the world at \`along\` past the target's plane
float pixelAt(float along, float unit) { return max(unit + uPersp * along, unit * 1e-3); }
// where a world point is drawn: art pixels across and up from the middle, and how far along the view it lies
vec3 viewOf(vec3 p, float unit) { vec3 q = p - uOrigin; float a = dot(q, uFwd); return vec3(vec2(dot(q, uRight), dot(q, uUp)) / pixelAt(a, unit), a); }
// the way a pixel's line of sight runs (\`s\` from the middle), one unit along the view for each unit it is followed
vec3 sightOf(vec2 s) { return uFwd + (uRight * s.x + uUp * s.y) * uPersp; }
// the world point drawn at \`s\` whose depth is \`along\`
vec3 worldOf(vec2 s, float along, float unit) { return uOrigin + uFwd * along + (uRight * s.x + uUp * s.y) * (unit + uPersp * along); }
`

const VERT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
layout(location = 0) in vec2 corner;
uniform sampler2D uSurfels, uBones, uSkin, uMorph;
uniform int uPerRow, uFirst, uSkinned, uMorphs, uMorphRows;
uniform float uMorphW[${MAX_PIXEL_MORPH_TARGETS}];
uniform vec3 uRight, uUp, uFwd, uOrigin;
uniform float uInvUnit, uDepth, uReach, uGlass, uSettle;
uniform vec2 uThin;
uniform vec2 uHalf;
${VIEW_GLSL}
out vec2 vQ;
out float vAlong;
flat out float vSettle;
flat out float vTie;
out vec4 vColor;
out vec3 vNormal;
flat out float vWhole, vBack;
flat out vec4 vIds;
flat out int vMaterial;
flat out vec2 vDress;
flat out vec3 vRestFacing;
out vec3 vRest;
mat4 bone(int j) { return mat4(texelFetch(uBones, ivec2(0, j), 0), texelFetch(uBones, ivec2(1, j), 0), texelFetch(uBones, ivec2(2, j), 0), texelFetch(uBones, ivec2(3, j), 0)); }
// lod.ts \`lodRank\`, and rustle.ts \`rustled\`: the twins (change them together)
float rankOf(uint i) {
  uint h = (i ^ 61u) ^ (i >> 16);
  h *= 9u; h ^= h >> 4; h *= 0x27d4eb2du; h ^= h >> 15;
  return float(h >> 8) / 16777216.;
}
vec3 rustleOf(uint i, float by, float beat) {
  float turn = rankOf(i ^ ${RUSTLE_WAY}u) * 6.2831853, h = rankOf(i ^ ${RUSTLE_BEAT}u);
  float beats = 1. + floor(h * ${RUSTLE_BEATS.toFixed(1)});
  float s = sin((beat * beats + h) * 6.2831853) * by;
  return vec3(cos(turn) * s, sin(turn * 2.) * ${RUSTLE_UP.toFixed(3)} * s, sin(turn) * s);
}
void main() {
  // a surfel is four texels of the table (surfelData.ts)
  int id = gl_InstanceID + uFirst;
  ivec2 at = ivec2((id % uPerRow) * 4, id / uPerRow);
  vec4 a = texelFetch(uSurfels, at, 0), b = texelFetch(uSurfels, at + ivec2(1, 0), 0), c4 = texelFetch(uSurfels, at + ivec2(2, 0), 0), d = texelFetch(uSurfels, at + ivec2(3, 0), 0);
  // whole numbers, exact in a float: nothing is added before the cast, since half added to a number this size rounds to its even neighbor
  int bones = int(a.w), paint = int(b.w), ids = int(c4.w), kind = int(d.x);
  mat4 B;
  vec3 c, u0, v0;
  if (uSkinned == 1) {
    // a creature's surfel (creature.ts \`skinnedSurfel\` is the twin): its morphs, then all four of its bones, then
    // the stretch between them (rig.ts \`skinBlob\`), so skin pulled out between two bones is pulled out with them
    vec3 rest = a.xyz, ru0 = b.xyz, rv0 = c4.xyz;
    if (uMorphs > 0) {
      // the blob's thin axis, which the surfel drops but a morph may grow (creature.ts \`keptAxes\` is the twin)
      ivec2 m0 = ivec2((id % uPerRow) * 4, id / uPerRow);
      vec3 rw0 = normalize(cross(ru0, rv0)) * texelFetch(uMorph, m0, 0).w;
      for (int k = 0; k < ${MAX_PIXEL_MORPH_TARGETS}; k++) {
        if (k >= uMorphs) break;
        float mw = uMorphW[k];
        if (mw == 0.) continue;
        ivec2 m = m0 + ivec2(0, k * uMorphRows);
        rest += mw * texelFetch(uMorph, m, 0).xyz;
        ru0 += mw * texelFetch(uMorph, m + ivec2(1, 0), 0).xyz;
        rv0 += mw * texelFetch(uMorph, m + ivec2(2, 0), 0).xyz;
        rw0 += mw * texelFetch(uMorph, m + ivec2(3, 0), 0).xyz;
      }
      // the flat disc that best fits the three morphed axes (creature.ts \`fittedAxes\` is the twin): its facing is the
      // thinnest way of the blob they make (the longest of their cross products), its two axes the blob's spread in
      // the plane across that. Taking the two longest of the three gave slivers where two of them ran nearly together
      // (a pufferfish's spike as it grows: gaps between slices, and tips that never closed)
      bool moved = false;
      for (int k = 0; k < ${MAX_PIXEL_MORPH_TARGETS}; k++) { if (k >= uMorphs) break; if (uMorphW[k] != 0.) moved = true; }
      vec3 c1 = cross(ru0, rv0), c2 = cross(rv0, rw0), c3 = cross(rw0, ru0);
      vec3 fn = c1;
      if (dot(c2, c2) > dot(fn, fn)) fn = c2;
      if (dot(c3, c3) > dot(fn, fn)) fn = c3;
      if (moved && dot(fn, fn) > 0.) {
        fn = normalize(fn);
        if (dot(fn, c1) < 0.) fn = -fn;
        vec3 pu = ru0 - fn * dot(fn, ru0), pv = rv0 - fn * dot(fn, rv0), pw = rw0 - fn * dot(fn, rw0);
        vec3 e1 = pu;
        if (dot(pv, pv) > dot(e1, e1)) e1 = pv;
        if (dot(pw, pw) > dot(e1, e1)) e1 = pw;
        e1 = normalize(e1);
        vec3 e2 = cross(fn, e1);
        vec3 x1 = vec3(dot(e1, pu), dot(e1, pv), dot(e1, pw)), x2 = vec3(dot(e2, pu), dot(e2, pv), dot(e2, pw));
        float fa = dot(x1, x1), fb = dot(x1, x2), fc = dot(x2, x2);
        float half_ = (fa + fc) * .5, fd = sqrt((fa - fc) * (fa - fc) * .25 + fb * fb);
        float th = .5 * atan(2. * fb, fa - fc);
        vec3 p1 = cos(th) * e1 + sin(th) * e2;
        if (dot(p1, ru0) < 0.) p1 = -p1;
        ru0 = p1 * sqrt(half_ + fd);
        rv0 = cross(fn, p1) * sqrt(max(half_ - fd, 0.));
      }
    }
    vec4 s0 = texelFetch(uSkin, at, 0), s1 = texelFetch(uSkin, at + ivec2(1, 0), 0), s2 = texelFetch(uSkin, at + ivec2(2, 0), 0), s3 = texelFetch(uSkin, at + ivec2(3, 0), 0);
    ivec4 j = ivec4(s0);
    vec4 w = vec4(1. - s1.x - s1.y - s1.z, s1.xyz);
    mat4 M0 = bone(j.x), M1 = bone(j.y), M2 = bone(j.z), M3 = bone(j.w);
    B = M0 * w.x + M1 * w.y + M2 * w.z + M3 * w.w;
    c = (B * vec4(rest, 1.)).xyz;
    u0 = mat3(B) * ru0; v0 = mat3(B) * rv0;
    vec3 g1 = vec3(s1.w, s2.xy), g2 = vec3(s2.zw, s3.x), g3 = s3.yzw, g0 = -(g1 + g2 + g3);
    if (dot(g1, g1) + dot(g2, g2) + dot(g3, g3) > 0.) {
      vec3 p0 = (M0 * vec4(rest, 1.)).xyz - c, p1 = (M1 * vec4(rest, 1.)).xyz - c, p2 = (M2 * vec4(rest, 1.)).xyz - c, p3 = (M3 * vec4(rest, 1.)).xyz - c;
      vec3 au = p0 * dot(g0, ru0) + p1 * dot(g1, ru0) + p2 * dot(g2, ru0) + p3 * dot(g3, ru0);
      vec3 av = p0 * dot(g0, rv0) + p1 * dot(g1, rv0) + p2 * dot(g2, rv0) + p3 * dot(g3, rv0);
      float lu = length(au), lv = length(av), ou = length(u0) * ${MAX_STRETCH.toFixed(1)}, ov = length(v0) * ${MAX_STRETCH.toFixed(1)};
      u0 += au * (lu > ou ? ou / lu : 1.);
      v0 += av * (lv > ov ? ov / lv : 1.);
    }
    c -= uOrigin;
  } else {
    float share = float(bones >> 16) / 255.;
    B = bone(bones & 255);
    if (share < 0.999) B = B * share + bone((bones >> 8) & 255) * (1. - share);
    c = (B * vec4(a.xyz, 1.)).xyz - uOrigin;
    u0 = mat3(B) * b.xyz; v0 = mat3(B) * c4.xyz;
  }
  // a bone sized to nothing (a wall cut away, a spark not out) draws nothing
  if (dot(B[0].xyz, B[0].xyz) < 1e-8) { gl_Position = vec4(2., 2., 2., 1.); return; }
  // a rustling bone (rustle.ts) carries how far its blobs tremble, as minus that, and where in its beat it is in its
  // spare row: each surfel trembles on its own way and beat, from a hash of its number, so leaves never move in step
  if (B[0].w < 0.) c += rustleOf(uint(id), -B[0].w, B[1].w);
  // a cube's face is a square as big as its axes say, and only its outside is ever seen
  bool face = (kind & 15) == ${KIND.face};
  float reach = face ? 1. : uReach;
  vec3 u = u0 * reach, v = v0 * reach;
  // the same two axes in the rest pose: where on the part each corner lies, for paint worked out a pixel at a time
  vec3 ru = b.xyz * reach, rv = c4.xyz * reach;
  // With perspective a disc is drawn the size its middle's distance makes it, whole (each disc is small beside its
  // distance, so its own foreshortening is left out): its corners keep a depth even in the world, which is what every
  // later pass reads back. One too near the eye, or behind it, is not drawn.
  float ac = dot(c, uFwd), k = 1.;
  if (uPersp > 0.) {
    k = 1. + uPersp * uInvUnit * ac;
    if (k < ${NEAR_SHARE.toFixed(3)}) { gl_Position = vec4(2., 2., 2., 1.); return; }
    // what stands between the eye and what it follows thins out toward the eye, a disc at a time by its number, so the
    // same discs are gone every frame (a screen door, not a fade); square faces (floors, walls) stay whole
    if (uThin.y > 0. && !face && k < uThin.y && fract(float(gl_InstanceID) * 0.7548776662) > smoothstep(uThin.x, uThin.y, k)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  }
  vec2 sc = vec2(dot(c, uRight), dot(c, uUp)) * uInvUnit / k;
  vec2 su = vec2(dot(u, uRight), dot(u, uUp)) * uInvUnit / k, sv = vec2(dot(v, uRight), dot(v, uUp)) * uInvUnit / k;
  // the way from the eye to the disc: the view's own way when it is flat
  vec3 look = uPersp > 0. ? normalize(c + uFwd / (uPersp * uInvUnit)) : uFwd;
  float zu = dot(u, uFwd), zv = dot(v, uFwd);
  float lu = length(su), lv = length(sv);
  // (the two axes in the world go with their places on the picture, for a disc drawn with true perspective)
  vec3 wu = u, wv = v;
  if (lv > lu) { vec2 t = su; su = sv; sv = t; float z = zu; zu = zv; zv = z; lu = lv; vec3 r = ru; ru = rv; rv = r; r = wu; wu = wv; wv = r; }
  float whole = 0.;
  if (face) {
    // a face is drawn as it projects, however thin
  } else if (lu < 0.5) {
    // smaller than a pixel: one pixel
    su = vec2(0.5, 0.); sv = vec2(0., 0.5); zu = 0.; zv = 0.; whole = 1.; ru = vec3(0.); rv = vec3(0.);
  } else {
    // seen nearly edge on: a line a pixel wide
    vec2 n = vec2(-su.y, su.x) / lu;
    if (abs(dot(sv, n)) < 0.5) { sv = n * 0.5; zv = 0.; rv = vec3(0.); whole = 1.; }
  }
  // With perspective a face, and a disc not widened to a pixel, is drawn with true perspective, a corner at a time: a
  // big square of floor near the eye is far bigger at its near edge than at its far one, and drawn whole at the size of
  // its middle its edges left gaps to the sky. A disc widened to a pixel keeps the size its middle's distance gives it.
  bool exact = uPersp > 0. && (face || whole < 0.5);
  // it faces along the cross of its axes, and what is seen faces the eye
  vec3 n = normalize(cross(u0, v0));
  if (face) { if (dot(n, look) > 0.) { gl_Position = vec4(2., 2., 2., 1.); return; } whole = 1.; }
  // glass whose outside is known is drawn only where that side faces the eye: the front of the near wall and the
  // inside of the far one, never the two skins of one wall
  if (uGlass > 0.5 && ((kind >> 4) & ${FLAG.outward}) != 0 && dot(n, look) > 0.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vNormal = dot(n, look) > 0. ? -n : n;
  vQ = corner;
  // beside its paint a solid surfel says how much it glows; a glass one how much shows through it, and how much it mirrors
  vColor = vec4(vec3(float(paint & 255), float((paint >> 8) & 255), float(paint >> 16)) / 255., uGlass > 0.5 ? d.z : d.y);
  vBack = uGlass > 0.5 ? d.w : 1.;
  int part = ids % ${MAX_IDS}, material = ids / ${MAX_IDS};
  // part in two bytes, the material's low byte, and the flags over a 1 that says something is here, under the material's three high bits
  // (for glass the third is how much it glows, since its paint's fourth number says how much shows through)
  vIds = vec4(float(part & 255), float(part >> 8), uGlass > 0.5 ? d.y * 255. : float(material & 255), float((((kind >> 4) & 15) << 1) | 1 | (((material >> 8) & 7) << 5))) / 255.;
  vWhole = whole;
  vMaterial = material;
  // a solid surfel's own color kept over its paint, and its side of a near paint (a glass surfel's two numbers are its see and mirror)
  vDress = uGlass > 0.5 ? vec2(0.) : d.zw;
  vRestFacing = normalize(cross(b.xyz, c4.xyz));
  vRest = a.xyz + ru * corner.x + rv * corner.y;
  // how far back (in depth) the disc is pushed at its edge: see the fragment stage. Not a long thin one (a strand of fur,
  // a blade): strands lie over one another, not side by side on a surface, and pushed back a coat read as scales
  float lu0 = length(u0), lv0 = length(v0);
  vSettle = whole > 0.5 || max(lu0, lv0) > 1.6 * min(lu0, lv0) ? 0. : uSettle * max(length(u), length(v)) * uDepth * 0.5;
  // a disc that does not settle (a strand, a long leaf) lying in one plane with another is at the very same depth as it,
  // and which showed was chance a pixel a frame: each stands back by a hair of its own (up to a thousandth of a unit), so one always wins
  vTie = uSettle > 0. && vSettle == 0. && whole < 0.5 ? fract(float(gl_InstanceID) * 0.6180339887) * 0.001 * uDepth * 0.5 : 0.;
  // how far along the view each corner is: the depth written, even in the world for both kinds of view
  vAlong = ac + zu * corner.x + zv * corner.y;
  if (exact) {
    vec3 pc = c + wu * corner.x + wv * corner.y;
    float kp = 1. + uPersp * uInvUnit * vAlong;
    gl_Position = vec4(vec2(dot(pc, uRight), dot(pc, uUp)) * uInvUnit / uHalf, vAlong * uDepth * kp, kp);
  } else gl_Position = vec4((sc + su * corner.x + sv * corner.y) / uHalf, vAlong * uDepth, 1.);
}`

const FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uSolid, uPeel;
uniform float uGlass, uPeelGap, uPersp, uDepth;
in vec2 vQ;
in float vAlong;
in vec4 vColor;
in vec3 vNormal;
flat in float vWhole, vBack;
flat in vec4 vIds;
flat in int vMaterial;
flat in vec2 vDress;
flat in float vSettle;
flat in float vTie;
flat in vec3 vRestFacing;
in vec3 vRest;
${PAINT_GLSL}
layout(location = 0) out vec4 oPaint;
layout(location = 1) out vec4 oFacing;
layout(location = 2) out vec4 oIds;
uniform float uMark, uMarkSize, uStroke, uStrokeVary, uStrokeRidge;
uniform vec2 uStrokeSize;
// Marks attached to the surface: how dark the light must fall here before this pixel takes ink, 0 (never) to 1 (at
// once), worked out from where the pixel lies on its part in the rest pose, so the marks ride with what moves and
// stay put as the view slides. Hatching runs as level lines round an upright form and slantwise over a top; a line is
// widest in its middle, so it thickens as the light falls. Cross-hatching adds a second set across the first that only
// deep shade brings out. Stipple gives each small cell of the surface its own moment.
float markAt(vec3 q, vec3 n) {
  bool top = abs(n.y) > 0.7;
  if (uMark > 2.5 && uMark < 3.5) { ivec3 g = ivec3(floor(q / uMarkSize)); return hash3(g.x, g.y, g.z); }
  float along = top ? (q.x + q.z) * 0.7071 : q.y;
  float m = 1. - abs(fract(along / uMarkSize) * 2. - 1.);
  if (uMark > 1.5 && uMark < 2.5) {
    float across = top ? (q.x - q.z) * 0.7071 : (abs(n.x) > abs(n.z) ? q.z : q.x);
    m = max(m, (1. - abs(fract(across / uMarkSize) * 2. - 1.)) * 0.55);
  }
  return m;
}
// A surfel's paint with what the cutter laid over it: its own color kept by its share (the scene's cover: snow, moss),
// or, past 1, an ink mark, which is the paint found here a shade darker (never the cutter's near black: a mark is a
// surfel across, and seen close a black one reads as a speck of dirt)
vec3 dressedPaint(vec3 p) { return vDress.x > 1. ? p * (vDress.x - 1.) : mix(p, vColor.rgb, vDress.x); }
void main() {
  if (vWhole < 0.5 && dot(vQ, vQ) > 1.) discard;
  // the depth: with perspective worked out from how far along the view this point of the disc is (the rasterizer's own
  // would be laid evenly across the picture, which a disc drawn with perspective is not)
  float z = uPersp > 0. ? vAlong * uDepth * 0.5 + 0.5 : gl_FragCoord.z;
  // glass is drawn into a layer of its own, and only where nothing solid stands in front of it
  if (uGlass > 0.5 && uGlass < 1.5 && z >= texelFetch(uSolid, ivec2(gl_FragCoord.xy), 0).r) discard;
  // the second layer of glass: the nearest that lies behind the first
  if (uPeelGap > 0. && z <= texelFetch(uPeel, ivec2(gl_FragCoord.xy), 0).r + uPeelGap) discard;
  // A disc is drawn on its own plane, which on a rounded surface stands further out the further from its middle: where
  // two overlap, the one whose middle is further would show, and colors that change between neighbors interleave in
  // teeth. Pushed back by the square of the distance from its middle, the nearer middle shows, as if each pixel took
  // the disc it lies most in. Only the order of overlaps changes: what is covered stays covered.
  gl_FragDepth = z + dot(vQ, vQ) * vSettle + vTie;
  oPaint = vColor;
  // a creature's paint may say \`own\`: the surfel's own color
  paintOwn = vColor.rgb;
  // a part whose paint the table holds is painted here, a pixel at a time; the rest keep their surfels' own colors
  // Brush strokes laid on the surface: the surface is ruled into strokes that run along it (round an upright form, slantwise
  // over a top), rows set off from one another, and every pixel of a stroke takes the paint found at the stroke's middle,
  // so paint gathers into masses of one color. Each stroke is a little lighter or darker and warmer or cooler than the
  // next, and oil's has a ridge down its middle that catches the light and a darker bead along its edges.
  vec3 at = vRest;
  float tone = 1., warm = 0., dry = 0.;
  if (uStroke > 0.5 && uPaintCell > 0.) {
    vec3 n = vRestFacing;
    bool top = abs(n.y) > 0.7;
    vec3 du = top ? vec3(0.7071, 0., 0.7071) : normalize(vec3(-n.z, 0., n.x) + vec3(1e-5, 0., 0.)), dv = top ? vec3(0.7071, 0., -0.7071) : vec3(0., 1., 0.);
    float u = dot(vRest, du), v = dot(vRest, dv);
    float row = floor(v / uStrokeSize.y), along = u / uStrokeSize.x + hash3(int(row), 7, 3), col = floor(along);
    float fu = along - col, fv = v / uStrokeSize.y - row;
    // the stroke's middle, back on the surface
    at = vRest + du * ((0.5 - fu) * uStrokeSize.x) + dv * ((0.5 - fv) * uStrokeSize.y);
    float h = hash3(int(row), int(col), 21), h2 = hash3(int(col), int(row), 22);
    tone = 1. + (h - 0.5) * 0.32 * uStrokeVary;
    warm = (h2 - 0.5) * 0.12 * uStrokeVary;
    // a ridge down the middle and a bead at the edges (oil); a dry brush breaking up toward a stroke's ends (gouache)
    tone *= 1. + uStrokeRidge * (0.14 * cos((fv - 0.5) * 6.2831853) - 0.1 * step(0.86, abs(fv - 0.5) * 2.));
    if (uStroke < 1.5) {
      // gouache: the brush runs dry toward a stroke's end, in streaks a bristle wide that let the paint under it show
      // (the paint of the place itself), and where one stroke laps the next the paint lies double, a shade darker
      float bristle = hash3(int(floor(fv * uStrokeSize.y / uPaintCell)), int(col), int(row) + 40);
      dry = smoothstep(0.3, 0.5, abs(fu - 0.5)) * step(0.62, bristle);
      tone *= 1. - 0.09 * step(fv, 0.16) - 0.06 * step(fu, 0.08);
    }
  }
  if (uStroke > 0.5 && uPaintCell > 0.) {
    bool table = vMaterial > 0 && (vDress.x < 0.999 || vDress.x > 1.) && px(vMaterial * 4).x >= 0.;
    vec3 c = table ? dressedPaint(paintAt(vMaterial, at, vRestFacing, vDress.y)) : vColor.rgb;
    c = clamp(c * tone * vec3(1. + warm, 1., 1. - warm), 0., 1.);
    if (uStroke < 1.5) {
      // matte and a little chalky; under a dry streak, the place's own paint, lighter
      c = mix(c, vec3(dot(c, vec3(0.2126, 0.7152, 0.0722))) * 0.9 + 0.1, 0.14);
      vec3 under = table ? dressedPaint(paintAt(vMaterial, vRest, vRestFacing, vDress.y)) : vColor.rgb;
      c = mix(c, min(under * 1.1 + 0.02, 1.), dry * 0.55);
    }
    oPaint.rgb = c;
  } else if (uPaintCell > 0. && vMaterial > 0 && (vDress.x < 0.999 || vDress.x > 1.) && px(vMaterial * 4).x >= 0.) oPaint.rgb = dressedPaint(paintAt(vMaterial, vRest, vRestFacing, vDress.y));
  vec3 facing = normalize(vNormal);
  oFacing = vec4(facing * 0.5 + 0.5, uGlass > 0.5 ? vBack : uMark > 0.5 ? markAt(vRest, vRestFacing) : 1.);
  oIds = vIds;
}`

// Loose things over the lit picture: each a disc in its own color, hidden by what the scene has in front of it. What
// glows is soft toward its edge and adds its light; the rest is laid over, dimmed by the light of the moment. With
// \`uOnlyGlow\` only how much each pixel glows is written (the picture's fourth number, which the halo is made from).
const LOOSE_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uSolid;
uniform vec3 uTint;
uniform float uOnlyGlow, uGlowGain, uPersp, uDepth;
in vec2 vQ;
in float vAlong;
in vec4 vColor;
in vec3 vNormal;
flat in float vWhole, vBack;
flat in vec4 vIds;
flat in int vMaterial;
flat in vec2 vDress;
flat in vec3 vRestFacing;
in vec3 vRest;
out vec4 color;
void main() {
  float r2 = dot(vQ, vQ);
  if (vWhole < 0.5 && r2 > 1.) discard;
  if ((uPersp > 0. ? vAlong * uDepth * 0.5 + 0.5 : gl_FragCoord.z) >= texelFetch(uSolid, ivec2(gl_FragCoord.xy), 0).r) discard;
  float glow = vColor.a, a = vDress.x * mix(1., vWhole > 0.5 ? 1. : 1. - r2 * 0.75, glow);
  if (uOnlyGlow > 0.5) { color = vec4(0., 0., 0., glow * a); return; }
  // premultiplied: what glows covers less than it adds
  color = vec4(vColor.rgb * mix(mix(uTint, vec3(1.), vDress.y), vec3(uGlowGain), glow) * a, a * (1. - 0.6 * glow));
}`

// The aurora, on the backdrop alone: curtains hanging round the sky, the part of it the view faces laid across the
// picture. A curtain's foot and brightness come from the simulation, a point round the sky, read smoothly between
// points. Up from its foot a curtain comes on quickly and fades slowly; under it, it is gone within a few pixels. Fine
// rays run up it and drift along it. Laid on as light (it only brightens), and it glows, so the halo softens it more.
const AURORA_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uDepthMap, uRows;
uniform vec2 uSize;
uniform int uBands, uPoints;
uniform float uOut, uTurn, uShare;
uniform vec3 uFoot, uBody, uCrown;
out vec4 color;
vec2 point(int band, int i) { return texelFetch(uRows, ivec2((i % uPoints + uPoints) % uPoints, band), 0).rg; }
// between points, a curve through four of them
vec2 along(int band, float u) {
  float x = fract(u) * float(uPoints), f = fract(x);
  int i = int(floor(x));
  vec2 a = point(band, i - 1), b = point(band, i), c = point(band, i + 1), d = point(band, i + 2);
  return b + 0.5 * f * (c - a + f * (2. * a - 5. * b + 4. * c - d + f * (3. * (b - c) + d - a)));
}
float hash1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
// smooth noise that comes round again after 'period' cells
float rays(float x, float period) {
  float i = floor(x), f = fract(x);
  f = f * f * (3. - 2. * f);
  return mix(hash1(mod(i, period)), hash1(mod(i + 1., period)), f);
}
void main() {
  if (texelFetch(uDepthMap, ivec2(gl_FragCoord.xy), 0).r < 1.) discard;
  vec2 s = gl_FragCoord.xy / uSize;
  vec3 sum = vec3(0.);
  float glow = 0.;
  for (int b = 0; b < uBands; b++) {
    float fb = float(b), way = (b % 2 == 0) ? 1. : -1.;
    // the picture is about a third of the way round the sky; curtains further off are set round a little
    float u = uTurn - (s.x - 0.5) * (0.3 - 0.03 * fb) + fb * 0.37;
    vec2 at = along(b, u);
    float bright = clamp(at.y, 0., 1.);
    float foot = 0.5 + 0.1 * fb + 0.13 * at.x, tall = (0.07 + 0.3 * bright) * (1. - 0.12 * fb);
    float h = s.y - foot;
    // under the foot gone in a few pixels, up from it on quickly and off slowly
    float edge = 2.5 / uSize.y;
    float shape = h < 0. ? exp(-(h * h) / (edge * edge)) : exp(-h / tall) * (0.55 + 0.45 * exp(-h / (tall * 0.12)));
    // rays: fine ones that drift along the curtain and wider ones under them, weaker toward the foot's bright line
    float drift = way * uShare;
    float fine = rays(u * 420. + drift * 6., 420.), wide = rays(u * 96. - drift * 3., 96.);
    float ray = mix(1., 0.45 + 0.55 * fine, clamp(h / (tall * 0.25), 0., 1.) * 0.7) * (0.7 + 0.3 * wide);
    float much = uOut * 1.5 * (0.1 + 0.9 * bright) * shape * ray * (1. - 0.2 * fb);
    float k = clamp(h / (tall * 1.6), 0., 1.);
    vec3 c = mix(mix(uFoot, uBody, smoothstep(0., 0.12, k)), uCrown, smoothstep(0.3, 1., k));
    sum += c * much;
    glow += much;
  }
  sum = min(sum, vec3(1.));
  color = vec4(sum, min(1., glow) * 0.5);
}`

// The clouds, marched into a picture of their own: each pixel's line of sight is walked through the slab the clouds
// stand in, from their tops down to their flat undersides, whatever of the scene is in the way. Cloud stands over a
// spot where the field is over its level and heaps higher the further over it is; how much cloud there is at a point
// falls away gently toward a heap's top and its sides and is broken up by noise that rides with the world, so an edge
// is a thinning veil, not a line. Each step is lit by how high in its heap it is and how much cloud lies toward the sun.
// Beside the picture goes how far along the slab the cloud a pixel sees lies, for hiding it behind the scene later.
const CLOUD_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uCells;
uniform vec3 uRight, uUp, uFwd, uOrigin, uUnder, uTop, uSunWay;
uniform vec2 uHalf;
uniform vec4 uBox;
uniform float uUnit, uLevel, uBase, uThick, uShare;
uniform vec3 uFlash;
${VIEW_GLSL}
layout(location = 0) out vec4 color;
layout(location = 1) out vec4 where;
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 x) {
  vec3 i = floor(x), f = fract(x);
  f = f * f * (3. - 2. * f);
  return mix(mix(mix(hash3(i), hash3(i + vec3(1., 0., 0.)), f.x), mix(hash3(i + vec3(0., 1., 0.)), hash3(i + vec3(1., 1., 0.)), f.x), f.y),
             mix(mix(hash3(i + vec3(0., 0., 1.)), hash3(i + vec3(1., 0., 1.)), f.x), mix(hash3(i + vec3(0., 1., 1.)), hash3(i + vec3(1., 1., 1.)), f.x), f.y), f.z);
}
// how much cloud there is at a point, 0 to 1
float cloud(vec3 q) {
  float y = (q.y - uBase) / uThick;
  if (y < -0.04 || y > 1.15) return 0.;
  vec2 u = (q.xz - uBox.xy) / uBox.z;
  float edge = 1. - smoothstep(0.75, 1., length(u));
  vec2 cell = texture(uCells, u * 0.5 + 0.5).rg;
  float over = (cell.r - uLevel) / (1. - uLevel) * edge;
  if (over <= 0.) return 0.;
  // a heap's height: quick to stand up, round on top, as tall as the clouds that stand here heap
  float tall = (1. - pow(1. - min(1., over * 1.7), 2.4)) * cell.g;
  // billows, three sizes of them, drifting a little round and back once a loop
  vec3 p = q * (1.7 / uThick) + 0.3 * vec3(sin(uShare * 6.2831853), 0., cos(uShare * 6.2831853));
  float n = 0.62 * noise(p) + 0.3 * noise(p * 2.3 + 7.) + 0.08 * noise(p * 5.1 + 13.);
  // more cloud the deeper inside the heap, thinning to nothing at its top and sides; its underside is soft too
  // (a low heap is eaten into less, or the noise would take all of it)
  float inside = tall - y + (n - 0.5) * 1.1 * (0.3 + y) * min(1., cell.g * 1.7);
  return clamp(inside * 2.8, 0., 1.) * smoothstep(-0.04, 0.1, y) * smoothstep(0., 0.3, over);
}
void main() {
  color = vec4(0.);
  where = vec4(0.);
  vec2 s = gl_FragCoord.xy - uHalf;
  // each pixel's own line of sight (with perspective they fan out from the eye), from the target's plane
  vec3 o = worldOf(s, 0., uUnit), way = sightOf(s);
  if (abs(way.y) < 0.02) return;
  float a = (uBase + uThick * 1.15 - o.y) / way.y, b = (uBase - uThick * 0.04 - o.y) / way.y;
  float from = min(a, b), to = max(a, b);
  // not behind the eye
  if (uPersp > 0.) { float eye = -uUnit / uPersp; from = max(from, eye); if (to <= from) return; }
  const int STEPS = 48;
  float dl = (to - from) / float(STEPS);
  // each pixel starts a different share of a step in, so the steps do not show as bands (the grain that leaves is
  // smoothed away where the picture is laid over)
  float start = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 sum = vec3(0.);
  float through = 1., along = 0.;
  for (int i = 0; i < STEPS; i++) {
    float t = (float(i) + start) / float(STEPS);
    vec3 q = o + way * (from + t * (to - from));
    float d = cloud(q);
    if (d <= 0.001) continue;
    float cover = 1. - exp(-d * 9. * dl / uThick);
    float y = clamp((q.y - uBase) / uThick, 0., 1.);
    // lit from the sun's side: less where cloud lies that way, near and a little further off
    float shadowed = 0.6 * cloud(q + uSunWay * uThick * 0.14) + 0.4 * cloud(q + uSunWay * uThick * 0.34);
    float lit = (0.35 + 0.65 * smoothstep(0., 0.4, y)) * (1. - 0.8 * shadowed);
    vec3 c = mix(uUnder, uTop, lit);
    // lightning inside the cloud: a bluish white glow round the bolt's spot, strongest in the thick of it, and a
    // fainter lift through the whole sky
    if (uFlash.z > 0.) {
      vec2 off = (q.xz - uFlash.xy) / (uBox.z * 0.42);
      float glow = uFlash.z * (exp(-dot(off, off)) * (0.55 + 0.45 * d) + 0.12);
      c = mix(c, vec3(0.9, 0.95, 1.), clamp(glow, 0., 1.)) + vec3(0.5, 0.56, 0.7) * glow * glow;
    }
    sum += through * cover * c;
    along += through * cover * t;
    through *= 1. - cover;
    if (through < 0.02) break;
  }
  float alpha = 1. - through;
  if (alpha < 0.002) return;
  color = vec4(min(sum, vec3(alpha)), alpha);
  where = vec4(along / alpha, 0., 0., 1.);
}`

// The clouds laid over a finished picture, at whatever size that picture is drawn: the clouds' own picture is read
// smoothly between its pixels, so on a canvas the size of the screen they are soft where the art under them is in
// pixels. A cloud is hidden where the scene stands in front of it.
const CLOUD_OVER_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uClouds, uWhere, uDepthMap;
uniform vec3 uRight, uUp, uFwd, uOrigin;
uniform vec2 uHalf;
uniform float uUnit, uDepth, uBase, uThick, uScale;
${VIEW_GLSL}
out vec4 color;
void main() {
  vec2 art = gl_FragCoord.xy / uScale, uv = art / (uHalf * 2.);
  // read softly: the pixel and the four a pixel off, which takes the marching's grain out
  vec2 px = 1. / (uHalf * 2.);
  vec4 c = texture(uClouds, uv) * 0.36 + (texture(uClouds, uv + vec2(px.x, 0.)) + texture(uClouds, uv - vec2(px.x, 0.)) + texture(uClouds, uv + vec2(0., px.y)) + texture(uClouds, uv - vec2(0., px.y))) * 0.16;
  if (c.a < 0.003) discard;
  vec2 s = art - uHalf;
  vec3 o = worldOf(s, 0., uUnit), way = sightOf(s);
  float a = (uBase + uThick * 1.15 - o.y) / way.y, b = (uBase - uThick * 0.04 - o.y) / way.y;
  float from = min(a, b), to = max(a, b);
  if (uPersp > 0.) from = max(from, -uUnit / uPersp);
  float front = from + texture(uWhere, uv).r * max(to - from, 0.);
  float z = texelFetch(uDepthMap, ivec2(art), 0).r;
  float reach = z >= 1. ? 1e6 : (z * 2. - 1.) / uDepth;
  // the scene in front of the cloud hides it; a thing standing in the cloud goes into it over a little way
  float seen = clamp((reach - front) / (uThick * 0.25) + 0.5, 0., 1.);
  color = c * seen;
}`

// A picture copied to a bigger one in whole pixels.
const COPY_FRAG = `#version 300 es
precision highp float;
precision highp sampler2D;
uniform sampler2D uArt;
uniform float uScale;
out vec4 color;
void main() { color = texelFetch(uArt, ivec2(gl_FragCoord.xy / uScale), 0); }`

// Meteors, on the backdrop alone: each a head, a small round light, and a train behind it that narrows and fades
// toward its far end. Laid on as light, and the head glows.
const METEOR_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uDepthMap;
uniform int uCount;
uniform vec4 uEnds[8];
uniform vec2 uLit[8];
uniform float uOut;
out vec4 color;
void main() {
  if (texelFetch(uDepthMap, ivec2(gl_FragCoord.xy), 0).r < 1.) discard;
  vec2 p = gl_FragCoord.xy;
  vec3 sum = vec3(0.);
  float glow = 0.;
  for (int i = 0; i < uCount; i++) {
    vec2 head = uEnds[i].xy, tail = uEnds[i].zw, run = head - tail;
    float far = max(1e-3, dot(run, run)), h = clamp(dot(p - tail, run) / far, 0., 1.);
    float d = length(p - tail - run * h), wide = mix(0.45, 0.85, h);
    float train = uLit[i].y * h * h * exp(-(d * d) / (wide * wide));
    vec2 q = p - head;
    float spot = uLit[i].x * exp(-dot(q, q) / mix(0.8, 2.6, uLit[i].x));
    sum += vec3(1., 0.96, 0.85) * spot + mix(vec3(0.66, 0.85, 1.), vec3(1., 0.91, 0.66), h) * train;
    glow += spot + train * 0.4;
  }
  sum = min(sum * uOut, vec3(1.));
  if (max(sum.r, max(sum.g, sum.b)) < 0.004) discard;
  color = vec4(sum, min(1., glow * uOut) * 0.6);
}`

// What falls, simulated: a row of the table a particle. A raindrop is a streak a pixel wide from where it is to where
// it was a moment ago; a flake is a pixel, or two by two for the bigger ones; a splash droplet a pixel that fades.
const FELL_VERT = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
layout(location = 0) in vec2 corner;
uniform sampler2D uRows;
uniform vec3 uRight, uUp, uFwd, uOrigin;
uniform float uInvUnit, uDepth;
uniform vec2 uHalf;
${VIEW_GLSL}
flat out vec2 vKind;
flat out float vAlong;
void main() {
  ivec2 at = ivec2((gl_InstanceID % 128) * 2, gl_InstanceID / 128);
  vec4 r0 = texelFetch(uRows, at, 0), r1 = texelFetch(uRows, at + ivec2(1, 0), 0);
  vec3 here = r0.xyz, tail = vec3(r0.w, r1.xy);
  vKind = r1.zw;
  vec3 ha = viewOf(here, 1. / uInvUnit), ta = viewOf(tail, 1. / uInvUnit);
  // with perspective, none behind or right by the eye
  if (uPersp > 0. && min(ha.z, ta.z) < -(1. - ${NEAR_SHARE.toFixed(3)}) / (uPersp * uInvUnit)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 a = ha.xy, b = ta.xy;
  vec2 px;
  if (r1.z < 0.5) {
    vec2 along = b - a;
    float l = length(along);
    vec2 dir = l > 1e-4 ? along / l : vec2(0., 1.), side = vec2(-dir.y, dir.x);
    px = mix(a, a + dir * max(l, 1.5), corner.y * 0.5 + 0.5) + side * 0.5 * corner.x;
  } else {
    // on the art's own pixels
    float wide = r1.z < 1.5 && r1.w > 0.62 ? 1. : 0.5;
    px = floor(a) + 0.5 + corner * wide;
  }
  vAlong = dot(here - uOrigin, uFwd);
  gl_Position = vec4(px / uHalf, vAlong * uDepth, 1.);
}`

const FELL_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uDepthMap;
uniform vec3 uDim;
flat in vec2 vKind;
out vec4 color;
void main() {
  if (gl_FragCoord.z > texelFetch(uDepthMap, ivec2(gl_FragCoord.xy), 0).r) discard;
  vec4 c = vKind.x < 0.5 ? vec4(0.78, 0.85, 0.93, 0.42 + 0.2 * vKind.y) : vKind.x < 1.5 ? vec4(0.97, 0.98, 1., 0.9) : vec4(0.86, 0.91, 0.97, 0.7 * vKind.y);
  color = vec4(c.rgb * uDim, c.a);
}`

// What falls, once more over the clouds where it is nearer than they are: the clouds are laid over the finished
// picture, which already has it under them, so a drop in front of a cloud is drawn again over the cloud by as much as
// the cloud covered it (the picture under is the clouds over the drop over the scene; this makes it, near enough, the
// drop over the clouds over the scene). Read the clouds as their pass laid them (the same soft read and the same hiding
// behind the scene), at whatever size the finished picture is (\`uScale\` canvas pixels an art pixel).
const FELL_OVER_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uDepthMap, uClouds, uWhere;
uniform vec3 uDim, uRight, uUp, uFwd, uOrigin;
uniform vec2 uHalf;
uniform float uUnit, uDepth, uBase, uThick, uScale;
${VIEW_GLSL}
flat in vec2 vKind;
flat in float vAlong;
out vec4 color;
void main() {
  vec2 art = gl_FragCoord.xy / uScale, uv = art / (uHalf * 2.);
  float z = texelFetch(uDepthMap, ivec2(art), 0).r;
  if (gl_FragCoord.z > z) discard;
  vec2 px = 1. / (uHalf * 2.);
  float cover = texture(uClouds, uv).a * 0.36 + (texture(uClouds, uv + vec2(px.x, 0.)).a + texture(uClouds, uv - vec2(px.x, 0.)).a + texture(uClouds, uv + vec2(0., px.y)).a + texture(uClouds, uv - vec2(0., px.y)).a) * 0.16;
  if (cover < 0.003) discard;
  vec2 s = art - uHalf;
  vec3 o = worldOf(s, 0., uUnit), way = sightOf(s);
  float a = (uBase + uThick * 1.15 - o.y) / way.y, b = (uBase - uThick * 0.04 - o.y) / way.y;
  float from = min(a, b), to = max(a, b);
  if (uPersp > 0.) from = max(from, -uUnit / uPersp);
  float front = from + texture(uWhere, uv).r * max(to - from, 0.);
  float reach = z >= 1. ? 1e6 : (z * 2. - 1.) / uDepth;
  cover *= clamp((reach - front) / (uThick * 0.25) + 0.5, 0., 1.);
  // only where it is nearer than the cloud it is seen against, going into it over a little way
  float nearer = clamp((front - vAlong) / (uThick * 0.25) + 0.5, 0., 1.);
  vec4 c = vKind.x < 0.5 ? vec4(0.78, 0.85, 0.93, 0.42 + 0.2 * vKind.y) : vKind.x < 1.5 ? vec4(0.97, 0.98, 1., 0.9) : vec4(0.86, 0.91, 0.97, 0.7 * vKind.y);
  float k = cover * nearer, alpha = c.a * k / max(1e-3, 1. - (1. - k) * c.a);
  if (alpha < 0.003) discard;
  color = vec4(c.rgb * uDim, alpha);
}`

// A melt (melt.ts): each pixel's line of sight is marched through the melt's distance inside the upright container's
// bounds, and where it meets the surface the pixel is written as a surfel's would be (paint and glow, facing, part,
// depth), so the light, the glass and every style take it as they take any surface. How hot it is there sets its color
// and its glow: the nearest shape's heat, more where the line runs through a thick core and low down over the bulb.
/** The material a melt's pixels carry (the most the ids buffer holds): the light pass leaves it in smooth light, with no steps and no ramp. */
const SMOOTH_MATERIAL = 2047

const MELT_FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform vec3 uRight, uUp, uFwd, uOrigin, uMeltAt, uCool, uHot;
uniform float uUnit, uDepth, uMeltGlow, uCore, uShine, uRim, uFlatPaint, uMark, uMarkSize, uPart;
uniform vec2 uHalf;
${VIEW_GLSL}
${MELT_GLSL}
layout(location = 0) out vec4 oPaint;
layout(location = 1) out vec4 oFacing;
layout(location = 2) out vec4 oIds;
float hashAt(ivec3 g) { uint h = uint(g.x) * 73856093u ^ uint(g.y) * 19349663u ^ uint(g.z) * 83492791u; h ^= h >> 13; h *= 0x5bd1e995u; h ^= h >> 15; return float(h & 65535u) / 65535.; }
void main() {
  vec2 s = gl_FragCoord.xy - uHalf;
  vec3 eye = worldOf(s, 0., uUnit) - uMeltAt, way = sightOf(s);
  // the container's bounds: an upright cylinder as wide as its widest, from its floor to its top
  float R = 0.;
  for (int i = 0; i < ${MELT_RADII}; i++) R = max(R, uRadii[i]);
  float t0 = -1e6, t1 = 1e6;
  vec2 o = eye.xz, d2 = way.xz;
  float A = dot(d2, d2), B = dot(o, d2), C = dot(o, o) - R * R;
  if (A < 1e-10) { if (C > 0.) discard; }
  else { float disc = B * B - A * C; if (disc <= 0.) discard; float r = sqrt(disc); t0 = (-B - r) / A; t1 = (-B + r) / A; }
  if (abs(way.y) < 1e-8) { if (eye.y < 0. || eye.y > uMeltHeight) discard; }
  else { float ya = -eye.y / way.y, yb = (uMeltHeight - eye.y) / way.y; t0 = max(t0, min(ya, yb)); t1 = min(t1, max(ya, yb)); }
  if (uPersp > 0.) t0 = max(t0, -uUnit / uPersp * 0.95);
  if (t1 <= t0) discard;
  float L = length(way);
  vec3 dir = way / L;
  float at = t0 * L, end = t1 * L, hit = 0.;
  bool found = false;
  for (int i = 0; i < 96; i++) {
    float dist = meltAt(eye + dir * at);
    float eps = 0.25 * pixelAt(at / L, uUnit);
    if (dist < eps) { hit = at; found = true; break; }
    at += max(dist * 0.8, eps * 0.5);
    if (at > end) break;
  }
  if (!found) discard;
  vec3 p = eye + dir * hit;
  float heat = gHeat;
  float e = 0.35 * pixelAt(hit / L, uUnit);
  vec3 n = normalize(vec3(1, -1, -1) * meltAt(p + vec3(e, -e, -e)) + vec3(-1, -1, 1) * meltAt(p + vec3(-e, -e, e)) + vec3(-1, 1, -1) * meltAt(p + vec3(-e, e, -e)) + vec3(1) * meltAt(p + vec3(e)));
  // how thick it is along the line of sight: marched on inside until it comes out (or far enough to count as all core)
  float inner = e * 2.;
  for (int i = 0; i < 20; i++) {
    float dist = meltAt(p + dir * inner);
    if (dist > 0. || inner > uCore * 1.5) break;
    inner += max(-dist, e);
  }
  float core = clamp(inner / uCore, 0., 1.);
  // hot where its own heat says, more through a thick core, low down over the bulb and on its underside
  float hot = clamp(heat * (0.3 + 0.8 * core) + 0.16 * (1. - clamp(p.y / uMeltHeight, 0., 1.)) + 0.12 * max(-n.y, 0.), 0., 1.);
  if (uFlatPaint > 0.5) hot = floor(hot * 3. + 0.5) / 3.;
  vec3 c = mix(uCool, uHot, smoothstep(0., 1., hot));
  c = mix(c, min(uHot * 1.12 + 0.1, vec3(1.)), uShine * core * core * hot * (1. - uFlatPaint));
  // seen at a slant its skin is thin and cooler, so its edge darkens round the hot middle: it reads as round
  c *= mix(1., mix(1. - uRim, 1., sqrt(max(dot(n, -dir), 0.))), 1. - uFlatPaint);
  float along = hit / L;
  gl_FragDepth = along * uDepth * 0.5 + 0.5;
  oPaint = vec4(c, clamp(uMeltGlow * hot * core * core, 0., 1.));
  // an engraving's marks, laid on it as on any surface: level lines round it, or a dot a small cell
  float m = 1.;
  if (uMark > 0.5) {
    vec3 w = p + uMeltAt;
    if (uMark > 2.5 && uMark < 3.5) m = hashAt(ivec3(floor(w / uMarkSize)));
    else {
      m = 1. - abs(fract(w.y / uMarkSize) * 2. - 1.);
      if (uMark > 1.5 && uMark < 2.5) m = max(m, (1. - abs(fract((w.x + w.z) * 0.7071 / uMarkSize) * 2. - 1.)) * 0.55);
    }
  }
  oFacing = vec4(n * 0.5 + 0.5, m);
  int part = int(uPart);
  // its material is the one the light leaves smooth: a melt shades as soft as it is, whatever steps a style lays on
  oIds = vec4(float(part & 255), float(part >> 8), 255., float(1 | (7 << 5))) / vec4(255.);
}`

const FULL_VERT = `#version 300 es
void main() { gl_Position = vec4(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1., 0., 1.); }`

// A lamp that shines one way (cone.ts is the CPU twin: change both): its way and the cosine of its edge (`NO_CONE` for
// a lamp that shines all round), then the cosine where its light is whole and how much the air shows of it.
/** A lamp's cone as the light pass takes it: its way and its edge's cosine; then where its light is whole and how much the air shows. */
const coneWay = (l: PixelLamp): number[] => (l.cone ? [l.cone.toward[0], l.cone.toward[1], l.cone.toward[2], coneEdges(l.cone.angle, l.cone.soft)[0]] : [0, -1, 0, NO_CONE])
const coneBeam = (l: PixelLamp): number[] => (l.cone ? [coneEdges(l.cone.angle, l.cone.soft)[1], l.cone.air] : [1, 0])
const CONE_GLSL = `
uniform vec4 uLampCone[${MAX_LAMPS}];
uniform vec2 uLampBeam[${MAX_LAMPS}];
// how much of lamp i reaches a point, \`to\` being the way from the point to the lamp
float inCone(int i, vec3 to, float d2) {
  if (uLampCone[i].w < -1.5) return 1.;
  return mix(${CONE_SPILL.toFixed(3)}, 1., smoothstep(uLampCone[i].w, uLampBeam[i].x, -dot(to, uLampCone[i].xyz) * inversesqrt(max(d2, 1e-8))));
}`

const LIGHT_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
uniform sampler2D uPaint, uFacing, uDepthMap, uShadow, uIds, uSunGlass, uSunGlassDepth, uPaints;
uniform sampler2D uCloudCells;
uniform vec4 uCloudBox;
uniform vec3 uCloudAt;
uniform float uRamps;
uniform float uGlassShade;
uniform sampler3D uField;
uniform vec3 uFieldMin, uFieldSpan;
uniform float uFieldReach, uFieldCell, uLampShadow, uCorners, uFieldSkin;
// the moving things' stand-ins where they stand now: each a capsule, its two ends and its radius
uniform int uStandIns;
uniform vec4 uStandA[${MAX_STAND_INS}], uStandB[${MAX_STAND_INS}];
uniform vec3 uRight, uUp, uFwd, uOrigin;
uniform float uUnit, uDepth;
uniform vec2 uHalf;
${VIEW_GLSL}
// how wide an art pixel is in the world at the pixel being lit, and the way its line of sight runs (set first in main)
float gPx;
vec3 gWay;
uniform vec3 uSunRight, uSunUp, uSunFwd, uSunWay, uSunColor, uAmbient, uSunAt;
uniform float uSunUnit, uSunDepth, uSunHalf, uShade, uLive, uGlow;
uniform int uLamps;
uniform vec4 uLampAt[${MAX_LAMPS}];
uniform vec3 uLampColor[${MAX_LAMPS}];
${CONE_GLSL}
uniform float uLampAir;
uniform vec3 uTop, uBottom;
uniform float uSteps, uStepDither, uShift, uShafts, uAirReach, uMist, uMistTop;
uniform vec4 uHaze;
uniform vec3 uHazeRange;
uniform int uWindows;
uniform vec4 uWinAt[4], uWinHalf[4];
uniform vec3 uWinColor[4];
uniform sampler2D uSim, uBase;
uniform float uHasBase, uIced;
// how frozen the water is at a place on its grid (ice.ts), where the scene's own water is handed in with its ice
float iceAt(vec2 uv) { return uIced > 0. ? texture(uBase, uv).a : 0.; }
// the water's height in a cell: what the stage stepped itself (a tap's rings, stilled by ice), over what the scene's
// own water was worked out to be (which comes stilled already)
float waterH(vec2 uv) { return texture(uSim, uv).r * (1. - iceAt(uv)) + texture(uBase, uv).r * uHasBase; }
uniform vec4 uWaterGrid;
uniform vec2 uWaterCells;
uniform float uWaterLevel, uCaustics, uRipple;
// the lamps' light thrown back off the water (caustics.ts): how strong (0 for none) and how far from the water it lands
uniform vec2 uGlints;
out vec4 color;
${BAYER}
vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 toDisplay(vec3 c) { return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
// strong light rolls off toward full instead of stopping dead at it, by the brightest channel, so a thing lit hard
// keeps its hue and its shading (a fire a few steps from a wall is several times what the wall can show)
vec3 rolledOff(vec3 c) {
  const float KNEE = 0.6;
  float top = max(c.r, max(c.g, c.b));
  if (top <= KNEE) return c;
  return c * ((KNEE + (1. - KNEE) * (1. - exp(-(top - KNEE) / (1. - KNEE)))) / top);
}
// how much of the sun reaches a point: nine looks at the sun's depth map, from a little off the surface
// how much of the sun the clouds let through to a point: its way to the sun is followed up to the clouds' height, and
// where cloud stands there it is in their shadow, darker under a tall heap than under a wisp
float underCloud(vec3 w) {
  if (uCloudAt.z <= 0. || uSunWay.y < 0.08 || w.y > uCloudAt.y) return 1.;
  vec2 u = (w.xz + uSunWay.xz * ((uCloudAt.y - w.y) / uSunWay.y) - uCloudBox.xy) / uCloudBox.z;
  float edge = 1. - smoothstep(0.75, 1., length(u));
  vec2 cell = texture(uCloudCells, u * 0.5 + 0.5).rg;
  float over = (cell.r - uCloudBox.w) / (1. - uCloudBox.w) * edge;
  return 1. - uCloudAt.z * smoothstep(0., 0.4, over) * min(1., cell.g * 1.8);
}
float sunReaches(vec3 w, vec3 n) {
  vec3 q = w + n * (uSunUnit * 2. + gPx) - uSunAt;
  vec2 s = vec2(dot(q, uSunRight), dot(q, uSunUp)) / uSunUnit + uSunHalf;
  float z = dot(q, uSunFwd) * uSunDepth * 0.5 + 0.5 - 0.0006;
  // past the map's edge (a map fitted to a creature on a wide floor) nothing stands in the sun's way
  if (any(lessThan(s, vec2(0.))) || any(greaterThanEqual(s, vec2(uSunHalf * 2.)))) return 1.;
  // three by three texels' worth of looks, shared between the sixteen texels round the point by where it lies among
  // them, so a shadow's edge moves evenly as the point does: whole texels each look, the edge jumped a texel at a
  // time as the view moved and the ground's shadows flickered
  vec2 c = s - 0.5;
  ivec2 at = ivec2(floor(c));
  vec2 f = c - vec2(at);
  float sum = 0.;
  for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
    ivec2 p = clamp(at + ivec2(x, y), ivec2(0), ivec2(int(uSunHalf) * 2 - 1));
    float wx = x == -1 ? 1. - f.x : x == 2 ? f.x : 1.;
    float wy = y == -1 ? 1. - f.y : y == 2 ? f.y : 1.;
    sum += texelFetch(uShadow, p, 0).r < z ? 0. : wx * wy;
  }
  return sum / 9.;
}
// the color the sun's light has left when it reaches a point through glass (white where no glass is in its way): each
// pane keeps its own color's share, and a hollow thing is two panes
vec3 throughGlass(vec3 w, vec3 n) {
  vec3 q = w + n * (uSunUnit * 4. + gPx) - uSunAt;
  float scale = float(textureSize(uSunGlass, 0).x) / (uSunHalf * 2.);
  ivec2 at = ivec2(floor((vec2(dot(q, uSunRight), dot(q, uSunUp)) / uSunUnit + uSunHalf) * scale));
  at = clamp(at, ivec2(0), textureSize(uSunGlass, 0) - 1);
  float z = dot(q, uSunFwd) * uSunDepth * 0.5 + 0.5 - 0.002;
  if (texelFetch(uSunGlassDepth, at, 0).r >= z) return vec3(1.);
  vec4 g = texelFetch(uSunGlass, at, 0);
  vec3 keep = mix(toLinear(g.rgb) * 1.3, vec3(1.), g.a * 0.6);
  return mix(vec3(1.), keep * keep * 0.85, uGlassShade);
}
// how far the nearest still shape is from a point, no further than the field's reach
float nearest(vec3 q) {
  vec3 t = (q - uFieldMin) / uFieldSpan;
  if (any(lessThan(t, vec3(0.))) || any(greaterThan(t, vec3(1.)))) return uFieldReach;
  return texture(uField, t).r * uFieldReach;
}
// how much of a lamp reaches a point: a march through the distance field toward it, softer the nearer it passes things
float lampReaches(vec3 w, vec3 n, vec3 lamp) {
  vec3 from = w + n * uFieldCell * 1.5;
  vec3 to = lamp - from;
  float far = length(to);
  vec3 way = to / max(far, 1e-5);
  // a lamp's own housing does not put it out
  float end = far - uFieldCell * 2.5, t = uFieldCell, open = 1.;
  for (int i = 0; i < 28; i++) {
    if (t >= end) break;
    float d = nearest(from + way * t);
    // a field made from surfels: what lies within its skin of the surface being lit (measured off the surface, so a ray
    // grazing a rough floor does not shade the floor with its own ridges) is that surface
    if (uFieldSkin > 0. && (t < uFieldSkin * uFieldCell || dot(way, n) * t + uFieldCell * 1.5 < uFieldSkin * uFieldCell)) { t += uFieldCell * 0.6; continue; }
    if (d < uFieldCell * 0.3) return 0.;
    // a field made from surfels reads a little short near anything (its discs are marked whole): its soft edge starts
    // half a cell further off, or a rough floor grazed by the march dims in stripes
    open = min(open, 5. * (uFieldSkin > 0. ? d + uFieldCell * 0.5 : d) / t);
    t += max(d, uFieldCell * 0.6);
  }
  return clamp(open, 0., 1.);
}
// how much of a lamp the moving things' stand-ins leave a point: for each capsule, how near the line to the lamp passes
// its axis (the closest points of two segments), softer the further along the line it is. A capsule the point lies on
// or in (the thing being lit is that thing) or that holds the lamp (a lantern carried on a bone) is passed over.
float standInsLeave(vec3 w, vec3 n, vec3 lamp) {
  vec3 from = w + n * uFieldCell * 1.5, d1 = lamp - from;
  float far = length(d1), open = 1.;
  for (int i = 0; i < uStandIns; i++) {
    vec3 a = uStandA[i].xyz, d2 = uStandB[i].xyz - a;
    float r = uStandA[i].w;
    if (r <= 0.) continue;
    // how far the point and the lamp are from the capsule's axis
    float l2 = dot(d2, d2);
    vec3 pw = a + d2 * (l2 > 1e-10 ? clamp(dot(w - a, d2) / l2, 0., 1.) : 0.), pl = a + d2 * (l2 > 1e-10 ? clamp(dot(lamp - a, d2) / l2, 0., 1.) : 0.);
    if (distance(w, pw) < r * 1.6 + uFieldCell * 2. || distance(lamp, pl) < r * 1.2 + uFieldCell) continue;
    // closest points of the line to the lamp and the axis
    vec3 rr = from - a;
    float a1 = dot(d1, d1), e = l2, f = dot(d2, rr), c = dot(d1, rr), b = dot(d1, d2), den = a1 * e - b * b;
    float s = den > 1e-10 ? clamp((b * f - c * e) / den, 0., 1.) : 0.;
    float t = e > 1e-10 ? (b * s + f) / e : 0.;
    if (t < 0.) { t = 0.; s = clamp(-c / a1, 0., 1.); } else if (t > 1.) { t = 1.; s = clamp((b - c) / a1, 0., 1.); }
    float gap = distance(from + d1 * s, a + d2 * t) - r, along = s * far;
    // the shadow's edge softens with distance from what casts it, as the field's march does
    open = min(open, clamp(gap / max(0.12 * along * (1. - s) + uFieldCell, 1e-4), 0., 1.));
  }
  return open;
}
// Sunbeams: light in the air behind each of the scene's windows. A beam is the window's opening carried along the
// sun's way down to the floor; where a pixel's line of sight runs through it, a short walk counts how much of that
// stretch the sun really reaches (by its own depth map, so the wall round the window and the furniture in the beam
// shape it). The walk starts a different share of a step in on each pixel of the pattern, which hides its steps.
vec3 beamsAlong(vec3 from, float until) {
  vec3 sum = vec3(0.), go = -uSunWay;
  for (int i = 0; i < uWindows; i++) {
    vec3 c = uWinAt[i].xyz;
    bool alongX = uWinAt[i].w > 0.5;
    // the wall's way out, and the way its width runs
    vec3 n = alongX ? vec3(1., 0., 0.) : vec3(0., 0., 1.), a = alongX ? vec3(0., 0., 1.) : vec3(1., 0., 0.);
    float through = dot(go, n);
    if (abs(through) < 0.05) continue;
    // a point's place in the beam: how far the light has come since the window, and where on the opening it came in
    // (all three change evenly along a line of sight, so two readings give the whole line)
    vec3 p0 = from - c, p1 = p0 + gWay;
    float t0 = dot(p0, n) / through, t1 = dot(p1, n) / through;
    vec3 q0 = p0 - go * t0, q1 = p1 - go * t1;
    vec3 at0 = vec3(dot(q0, a), q0.y, t0), by = vec3(dot(q1, a), q1.y, t1) - at0;
    vec3 low = vec3(-uWinHalf[i].x, -uWinHalf[i].y, 0.), high = vec3(uWinHalf[i].x, uWinHalf[i].y, 1e4);
    float enter = 0., leave = until;
    for (int k = 0; k < 3; k++) {
      if (abs(by[k]) < 1e-6) { if (at0[k] < low[k] || at0[k] > high[k]) leave = -1.; continue; }
      float x = (low[k] - at0[k]) / by[k], y = (high[k] - at0[k]) / by[k];
      enter = max(enter, min(x, y)); leave = min(leave, max(x, y));
    }
    // and no lower than the floor it lands on
    if (gWay.y < -1e-4) leave = min(leave, (uWinHalf[i].z - from.y) / gWay.y);
    if (leave <= enter) continue;
    float step = (leave - enter) / 10., lit = 0.;
    for (int k = 0; k < 10; k++) {
      vec3 q = from + gWay * (enter + (float(k) + 0.5 + bayerAt(uCell)) * step);
      vec3 qs = q - uSunAt;
      ivec2 px = ivec2(floor(vec2(dot(qs, uSunRight), dot(qs, uSunUp)) / uSunUnit + uSunHalf));
      lit += texelFetch(uShadow, clamp(px, ivec2(0), ivec2(int(uSunHalf) * 2 - 1)), 0).r < dot(qs, uSunFwd) * uSunDepth * 0.5 + 0.5 ? 0. : 1.;
    }
    sum += uWinColor[i] * (lit / 10.) * (leave - enter) * uWinHalf[i].w;
  }
  return sum;
}
// how much of a lamp reaches a point in the air: the lamps' march through the distance field, with no surface to start off
float airReaches(vec3 q, vec3 lamp) {
  vec3 to = lamp - q;
  float far = length(to);
  vec3 way = to / max(far, 1e-5);
  float end = far - uFieldCell * 2.5, t = 0., open = 1.;
  for (int i = 0; i < 16; i++) {
    if (t >= end) break;
    float d = nearest(q + way * t);
    if (d < uFieldCell * 0.3) return 0.;
    open = min(open, 6. * d / (t + uFieldCell * 2.));
    t += max(d, uFieldCell * 0.6);
  }
  return clamp(open, 0., 1.);
}
// Cones of light: the light of each lamp that shines one way, seen in the air it passes through. The stretch of a
// pixel's line of sight inside the lamp's reach and its cone is found outright (a ball and a cone are both convex, so
// it is one stretch: cone.ts \`coneStretch\` is the twin), and a few looks along it add up the light there: the lamp's
// own falloff, eased at the cone's edge, less what stands between the look and the lamp (the distance field and the
// moving things' stand-ins, so a post or a car passing through cuts a shadow in the beam). Each pixel of the pattern
// starts a different share of a step in, which hides the steps.
vec3 conesAlong(vec3 from, float until) {
  vec3 sum = vec3(0.);
  float ww = dot(gWay, gWay);
  for (int i = 0; i < uLamps; i++) {
    float air = uLampBeam[i].y;
    if (uLampCone[i].w < -1.5 || air <= 0.) continue;
    vec3 tip = uLampAt[i].xyz, v = uLampCone[i].xyz, co = from - tip;
    float far = uLampAt[i].w * 2., r2 = uLampAt[i].w * uLampAt[i].w;
    float b = dot(co, gWay) / ww, c = (dot(co, co) - far * far) / ww, disc = b * b - c;
    if (disc <= 0.) continue;
    float root = sqrt(disc), enter = -b - root, leave = min(-b + root, until);
    if (uPersp > 0.) enter = max(enter, -uUnit / uPersp);
    float c2 = uLampCone[i].w * uLampCone[i].w, wv = dot(gWay, v), cv = dot(co, v);
    float A = wv * wv - c2 * ww, B = wv * cv - c2 * dot(gWay, co), C = cv * cv - c2 * dot(co, co);
    if (abs(A) > 1e-9) {
      float dd = B * B - A * C;
      if (dd <= 0. && A < 0.) continue;
      float r = sqrt(max(dd, 0.)), r1 = (-B - r) / A, r2x = (-B + r) / A, lo = min(r1, r2x), hi = max(r1, r2x);
      if (A < 0.) {
        if (cv + wv * (lo + hi) * 0.5 <= 0.) continue;
        enter = max(enter, lo); leave = min(leave, hi);
      } else if (wv > 0.) enter = max(enter, hi);
      else leave = min(leave, lo);
    }
    if (leave <= enter) continue;
    float step = (leave - enter) / ${CONE_LOOKS}., got = 0., near2 = r2 * ${(CONE_NEAR * CONE_NEAR).toFixed(4)};
    for (int k = 0; k < ${CONE_LOOKS}; k++) {
      vec3 q = from + gWay * (enter + (float(k) + 0.5 + bayerAt(uCell)) * step);
      vec3 to = tip - q;
      float d2 = dot(to, to), fade = max(1. - d2 / (r2 * 4.), 0.);
      float g = fade * fade / (1. + d2 / near2) * smoothstep(uLampCone[i].w, uLampBeam[i].x, -dot(to, v) * inversesqrt(max(d2, 1e-8)));
      if (g > 0.002 && uLampShadow > 0.) g *= mix(1., (uFieldReach > 0. ? airReaches(q, tip) : 1.) * (uStandIns > 0 ? standInsLeave(q, vec3(0.), tip) : 1.), uLampShadow);
      got += g;
    }
    // (by the cone's width at its near reach, so a lamp of any reach shows as much of itself)
    sum += uLampColor[i] * got * step * sqrt(ww) * air * ${CONE_GAIN.toFixed(3)} / (uLampAt[i].w * ${CONE_NEAR.toFixed(3)});
  }
  return sum * uLampAir;
}
// Ground mist: how much of a pixel's line of sight, inside the scene's ball, runs under the mist's top
float mistAlong(vec3 from, float until) {
  // (the line's way need not be of unit length: with perspective it goes one unit along the view a unit)
  float ww = dot(gWay, gWay), along = dot(from, gWay) / ww, c = (dot(from, from) - uAirReach * uAirReach) / ww, disc = along * along - c;
  if (disc <= 0.) return 0.;
  float root = sqrt(disc), t0 = -along - root, t1 = min(-along + root, until);
  if (uPersp > 0.) t0 = max(t0, -uUnit / uPersp);
  // the stretch of it under the top
  if (gWay.y < -1e-4) t0 = max(t0, (uMistTop - from.y) / gWay.y);
  else if (gWay.y > 1e-4) t1 = min(t1, (uMistTop - from.y) / gWay.y);
  else if (from.y > uMistTop) return 0.;
  return max(t1 - t0, 0.) * sqrt(ww);
}
vec3 placeOf(ivec2 p, float depth) { return worldOf(vec2(p) + 0.5 - uHalf, (depth * 2. - 1.) / uDepth, uUnit); }
// how shut in a pixel is by what is drawn round it: eight looks at fixed places, so it holds still
const ivec2 ROUND[8] = ivec2[8](ivec2(2, 0), ivec2(-2, 1), ivec2(1, 2), ivec2(-1, -2), ivec2(4, 3), ivec2(-3, 4), ivec2(-4, -3), ivec2(3, -4));
float shutIn(ivec2 p, vec3 w, vec3 n) {
  ivec2 most = ivec2(uHalf * 2.) - 1;
  float sum = 0.;
  for (int i = 0; i < 8; i++) {
    ivec2 q = clamp(p + ROUND[i], ivec2(0), most);
    float z = texelFetch(uDepthMap, q, 0).r;
    if (z >= 1.) continue;
    vec3 v = placeOf(q, z) - w;
    float l = length(v);
    // only what is close counts, and only as far as it stands over this pixel's own surface
    sum += max(dot(n, v) / max(l, 1e-5) - 0.2, 0.) * smoothstep(gPx * 14., gPx * 5., l);
  }
  return sum / 8.;
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float depth = texelFetch(uDepthMap, p, 0).r;
  vec3 beams = vec3(0.);
  vec2 s0 = gl_FragCoord.xy - uHalf;
  // the line of sight from the target's plane (eye), and how far along it this pixel's surface lies
  vec3 eye = worldOf(s0, 0., uUnit);
  gWay = sightOf(s0);
  float reach = depth >= 1. ? 1e4 : (depth * 2. - 1.) / uDepth;
  gPx = pixelAt(depth >= 1. ? 0. : reach, uUnit);
  if (uLive > 0.5 && uShafts > 0. && uWindows > 0) beams = uSunColor * uShafts * beamsAlong(eye, reach);
  vec3 cones = uLive > 0.5 && uLamps > 0 ? conesAlong(eye, reach) : vec3(0.);
  // a beam is seen against the backdrop too, where a line of sight passes through it and out the other side
  if (depth >= 1.) { color = vec4(1. - (1. - mix(uBottom, uTop, clamp(gl_FragCoord.y / (uHalf.y * 2.), 0., 1.))) * (1. - clamp(beams + cones, 0., 1.)), 0.); return; }
  vec4 paint = texelFetch(uPaint, p, 0);
  const float line = 1.;
  if (uLive < 0.5) { color = vec4(paint.rgb * line, paint.a); return; }
  vec3 n = normalize(texelFetch(uFacing, p, 0).xyz * 2. - 1.);
  vec3 w = placeOf(p, depth);
  float open = uCorners > 0. ? 1. - uCorners * min(1., shutIn(p, w, n) * 2.2) : 1.;
  // the sky's light, a little less on what faces down, and less in corners
  vec3 light = uAmbient * (0.75 + 0.25 * n.y) * open;
  float facing = dot(n, uSunWay);
  if (facing > 0.) {
    float sun = facing * mix(1., sunReaches(w, n), uShade) * underCloud(w);
    // under water, the sun that reaches the bed came through the surface where its ray went in: ripples there gather
    // it into bright lines and spread it into dim patches, by how the surface curves
    if (uCaustics > 0. && w.y < uWaterLevel && uSunWay.y > 0.05) {
      vec2 at = (w.xz + uSunWay.xz * ((uWaterLevel - w.y) / uSunWay.y) - uWaterGrid.xy) / uWaterGrid.z;
      if (all(greaterThan(at, vec2(1.))) && all(lessThan(at, uWaterCells - 1.))) {
        vec2 uv = at / uWaterCells, e = 1. / uWaterCells;
        float h = waterH(uv);
        float curve = waterH(uv + vec2(e.x, 0.)) + waterH(uv - vec2(e.x, 0.)) + waterH(uv + vec2(0., e.y)) + waterH(uv - vec2(0., e.y)) - 4. * h;
        // (ice gathers no light on the bed)
        sun *= mix(clamp(1. - curve * uRipple * uCaustics / uWaterGrid.z, 0.35, 3.), 1., iceAt(uv));
      }
    }
    if (uGlassShade > 0. && sun > 0.) light += uSunColor * sun * throughGlass(w, n);
    else light += uSunColor * sun;
  }
  for (int i = 0; i < uLamps; i++) {
    vec3 to = uLampAt[i].xyz - w;
    float d2 = dot(to, to), r2 = uLampAt[i].w * uLampAt[i].w;
    float fade = max(1. - d2 / (r2 * 4.), 0.);
    // the engine's falloff; facing wrapped a little, since a lamp is not a point
    float got = (fade * fade / (1. + d2 / r2)) * max(dot(n, to) * inversesqrt(max(d2, 1e-6)) * 0.8 + 0.2, 0.) * inCone(i, to, d2);
    if (got > 0.004 && uLampShadow > 0.) got *= mix(1., (uFieldReach > 0. ? lampReaches(w, n, uLampAt[i].xyz) : 1.) * (uStandIns > 0 ? standInsLeave(w, n, uLampAt[i].xyz) : 1.), uLampShadow);
    light += uLampColor[i] * got * mix(1., open, 0.5);
    // the same lamp seen in the water: its light thrown back up off the surface onto quay walls, posts and the underside
    // of a bridge, gathered into bright lines and spread into dim patches by how the ripples curve where it bounces
    // (the pixel twin of caustics.ts: a lens of focal length 1/(2·curvature), so 1/|1 + 2·throw·curvature|)
    if (uGlints.x > 0. && uLampAt[i].y > uWaterLevel && w.y > uWaterLevel - uWaterGrid.z) {
      vec3 seen = vec3(uLampAt[i].x, 2. * uWaterLevel - uLampAt[i].y, uLampAt[i].z) - w;
      float s = (uWaterLevel - w.y) / min(seen.y, -1e-4);
      vec3 hit = w + seen * clamp(s, 0., 1.);
      float thrown = length(hit - w);
      vec2 at = (hit.xz - uWaterGrid.xy) / uWaterGrid.z;
      if (seen.y < -1e-4 && s > 0. && s < 1. && thrown < uGlints.y && all(greaterThan(at, vec2(1.))) && all(lessThan(at, uWaterCells - 1.))) {
        vec2 uv = at / uWaterCells, e = 1. / uWaterCells;
        float h = waterH(uv), hx0 = waterH(uv - vec2(e.x, 0.)), hx1 = waterH(uv + vec2(e.x, 0.)), hz0 = waterH(uv - vec2(0., e.y)), hz1 = waterH(uv + vec2(0., e.y));
        // the sim leaves dry cells at exactly nothing: no bounce off a bank
        if (h != 0. && hx0 != 0. && hx1 != 0. && hz0 != 0. && hz1 != 0.) {
          float bend = (hx0 + hx1 + hz0 + hz1 - 4. * h) * uRipple / (uWaterGrid.z * uWaterGrid.z);
          float focus = clamp(1. / max(abs(1. + 2. * thrown * bend * ${GLINT_GAIN.toFixed(3)}), 1e-3), ${CAUSTIC_LEAST.toFixed(3)}, ${CAUSTIC_MOST.toFixed(3)});
          // as bright as the lamp is on the water where it bounces, fading over the reach: by the whole way there and
          // back the engine's falloff leaves a lamp's reflection too faint to see on a wall a hand above the water
          vec3 down = uLampAt[i].xyz - hit;
          float g2 = dot(down, down), fade2 = max(1. - g2 / (r2 * 4.), 0.), near = 1. - thrown / uGlints.y;
          float came = inCone(i, down, g2) * (fade2 * fade2 / (1. + g2 / r2)) * max(dot(n, seen) * inversesqrt(max(dot(seen, seen), 1e-6)) * 0.8 + 0.2, 0.);
          // (ice is matte: it throws no lines of light back)
          light += uLampColor[i] * came * ${CAUSTIC_REFLECT.toFixed(3)} * uGlints.x * focus * near * near * ${GLINT_BRIGHT.toFixed(3)} * (1. - iceAt(uv));
        }
      }
    }
  }
  // light in steps: its strength is moved onto one of a few even steps (even to the eye, so by its root), with the
  // pattern between two steps if asked; and shade leans cool while full light leans warm, as a painted ramp does
  float level = dot(light, vec3(0.2126, 0.7152, 0.0722)), seen = sqrt(max(level, 0.));
  vec4 ids = texelFetch(uIds, p, 0);
  int material = int(ids.b * 255. + 0.5) | ((int(ids.a * 255. + 0.5) >> 5) << 8);
  bool unstepped = material == ${SMOOTH_MATERIAL};
  if (uSteps >= 2. && !unstepped) {
    // never more steps than asked for: by a lamp the light would otherwise climb through band after band
    float to = min(max(floor(seen * uSteps / 1.2 + 0.5 + bayerAt(uCell) * uStepDither), 0.6), uSteps) * 1.2 / uSteps;
    light *= to * to / max(level, 1e-4);
    // hard steps want hard changes of color too: where a lamp's warmth meets the sky's light the hue is moved onto steps
    // of its own, or each band fades from one to the other across its width
    if (uStepDither < 0.01) { vec3 hue = light / max(dot(light, vec3(0.2126, 0.7152, 0.0722)), 1e-4); light *= (floor(hue * 4. + 0.5) / 4.) / max(hue, vec3(1e-4)); }
    seen = to;
  }
  // the part's own ramp, if its description gave it one: its material's first texel in the paints' table
  vec4 ramp = uRamps > 0. && material > 0 && !unstepped ? texelFetch(uPaints, ivec2((material * 4) & ${PAINT_WIDTH - 1}, (material * 4) / ${PAINT_WIDTH}), 0) : vec4(0.);
  bool ramped = ramp.w > 0.5;
  if (!ramped) light *= mix(vec3(1.), mix(vec3(0.84, 0.92, 1.12), vec3(1.07, 1., 0.9), clamp(seen, 0., 1.)), uShift);
  vec3 base = toLinear(paint.rgb);
  vec3 lit = base * light;
  if (ramped && paint.a < 0.5) {
    // the light says how bright the pixel is; the ramp says what color that brightness is, in shade and in full light
    const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
    int si = int(ramp.y), hi = int(ramp.z);
    vec3 shade = toLinear(vec3(float(si & 255), float((si >> 8) & 255), float(si >> 16)) / 255.), high = toLinear(vec3(float(hi & 255), float((hi >> 8) & 255), float(hi >> 16)) / 255.);
    float lum = dot(lit, LUMA);
    lit = mix(lit, shade * (lum / max(dot(shade, LUMA), 1e-3)), uRamps * (1. - smoothstep(0.15, 0.55, seen)));
    lit = mix(lit, high * (lum / max(dot(high, LUMA), 1e-3)), uRamps * 0.8 * smoothstep(0.8, 1.15, seen));
  }
  // what glows gives its own light whatever falls on it
  lit = mix(lit, max(lit, base * uGlow), paint.a);
  lit += beams;
  // mist takes the color of the light it stands in
  if (uMist > 0.) lit = mix(lit, (uAmbient + uSunColor * 0.25) * 0.85, 1. - exp(-uMist * mistAlong(eye, reach)));
  // haze: what is far off fades into the air's color, by how far past the view's target it lies (never what glows)
  if (uHaze.a > 0. && depth < 1.) lit = mix(lit, uHaze.rgb, uHaze.a * smoothstep(uHazeRange.x, uHazeRange.y, dot(eye, uFwd) + reach - uHazeRange.z) * (1. - paint.a));
  // the lamps' cones are light in the air this side of the surface: the haze over the surface does not take them
  lit += cones;
  color = vec4(toDisplay(rolledOff(lit)) * line, paint.a);
}`

// One tick of the water: heights and how fast they are changing, a cell a texel. A cell is pulled toward the mean of its
// wet neighbors (a dry one counts as the cell itself, so banks and stones send waves back), loses a little of its motion,
// and is pressed down under a body and by a landing drop (a crater with a rim, which adds no water).
const SIM_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uSim, uWet;
uniform float uPull, uKeep, uDt, uSettle;
uniform int uBodies, uDrops;
uniform vec4 uBody[${MAX_BODIES}];
uniform vec4 uDrop[${MAX_DROPS}];
out vec4 color;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), most = textureSize(uSim, 0) - 1;
  if (texelFetch(uWet, p, 0).r < 0.5) { color = vec4(0.); return; }
  vec2 hv = texelFetch(uSim, p, 0).rg;
  float h = hv.r, v = hv.g, sum = 0.;
  for (int i = 0; i < 4; i++) {
    ivec2 q = p + ivec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0);
    bool wet = q.x >= 0 && q.y >= 0 && q.x <= most.x && q.y <= most.y && texelFetch(uWet, q, 0).r > 0.5;
    sum += wet ? texelFetch(uSim, q, 0).r : h;
  }
  v = (v + uPull * (sum - 4. * h)) * uKeep;
  h = (h + v * uDt) * uSettle;
  vec2 c = vec2(p) + 0.5;
  for (int i = 0; i < uBodies; i++) {
    float d = distance(c, uBody[i].xy) / max(uBody[i].z, 0.5);
    if (d < 1.) h = mix(h, -uBody[i].w * (1. - d * d), 0.2);
  }
  for (int i = 0; i < uDrops; i++) {
    vec2 to = (c - uDrop[i].xy) / max(uDrop[i].z, 0.5);
    float d2 = dot(to, to);
    h -= uDrop[i].w * (1. - d2) * exp(-d2);
  }
  color = vec4(h, v, 0., 1.);
}`

// The water, drawn over the lit picture a pixel at a time: where a pixel's line of sight meets the water's level before
// it meets the scene, the pixel is water. What is under it is read a little aside (a ripple bends the line), takes the
// water's color by how far the line runs through it, and the surface mirrors the sky or whatever stands over it.
const WATER_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uLit, uDepthMap, uSim, uWet, uBase;
uniform float uHasBase, uIced;
// the light from all round and the sun together, for ice (which is lit, where water mirrors)
uniform vec3 uLightAll;
// (the light pass's twins: a tap's rings are stilled by ice)
float iceAt(vec2 uv) { return uIced > 0. ? texture(uBase, uv).a : 0.; }
float waterH(vec2 uv) { return texture(uSim, uv).r * (1. - iceAt(uv)) + texture(uBase, uv).r * uHasBase; }
float foamHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float foamNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(foamHash(i), foamHash(i + vec2(1., 0.)), f.x), mix(foamHash(i + vec2(0., 1.)), foamHash(i + vec2(1., 1.)), f.x), f.y);
}
uniform vec3 uRight, uUp, uFwd, uOrigin, uSunWay, uSunColor, uBody, uSkyUp, uSkyLow;
uniform float uUnit, uDepth, uWaterLevel, uWaterFloor, uRipple, uRefract, uMurk, uMirror, uMirrorReach, uFoam, uTime;
uniform vec2 uHalf, uWaterCells;
${VIEW_GLSL}
uniform vec4 uWaterGrid;
// a pool of lava (1) or potion (2) in place of water: its colors from cold to hot (or deep, own, second, froth), sRGB,
// how much it glows, how curved its deepest hollow is, the light from all round and how bright what glows is drawn
uniform int uMolten;
uniform vec3 uRamp[4];
uniform float uMoltenGlow, uFull, uGlow;
uniform vec3 uAmbient;
out vec4 color;
vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 toDisplay(vec3 c) { return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
// how far along its line of sight a pixel's own surface lies, from the picture's plane (far off where nothing is)
float reachOf(ivec2 q) { float z = texelFetch(uDepthMap, q, 0).r; return z >= 1. ? 1e6 : (z * 2. - 1.) / uDepth; }
// lava.ts \`lavaColor\`, the twin (change both): crust to 0.3, dull red to 0.62, orange to 1, white-hot at 1
vec3 lavaColor(float g) {
  float x = clamp(g, 0., 1.);
  if (x <= 0.3) return mix(uRamp[0], uRamp[1], x / 0.3);
  if (x <= 0.62) return mix(uRamp[1], uRamp[2], (x - 0.3) / 0.32);
  return mix(uRamp[2], uRamp[3], (x - 0.62) / 0.38);
}
// potion.ts \`potionColor\`, the twin (change both)
vec3 potionColor(float dye, float shade, float fizz) {
  float m = smoothstep(0.25, 0.75, dye), deep = max(0., -shade), lit = max(0., shade) * 0.55, f = clamp(fizz, 0., 1.);
  vec3 v = mix(uRamp[1], uRamp[2], m);
  v += (uRamp[0] - v) * deep;
  v += (uRamp[3] - v) * lit;
  v += (uRamp[3] - v) * f * 0.85;
  return clamp(v, 0., 1.);
}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), most = ivec2(uHalf * 2.) - 1;
  vec4 lit = texelFetch(uLit, p, 0);
  color = lit;
  vec2 s = gl_FragCoord.xy - uHalf;
  // this pixel's own line of sight (with perspective they fan out from the eye), from the target's plane
  vec3 from = worldOf(s, 0., uUnit), way = sightOf(s), look = normalize(way);
  bool down = way.y < -0.02;
  float top = down ? (uWaterLevel - from.y) / way.y : 0., bed = reachOf(p);
  // the water's surface must be in front of the eye
  if (uPersp > 0. && top < -uUnit / uPersp) down = false;
  vec3 at = from + way * top;
  // how wide an art pixel is in the world where the line meets the surface
  float px = pixelAt(top, uUnit);
  vec2 g = (at.xz - uWaterGrid.xy) / uWaterGrid.z;
  bool off = !down || bed <= top || any(lessThan(g, vec2(0.))) || any(greaterThanEqual(g, uWaterCells)) || texelFetch(uWet, ivec2(g), 0).r < 0.5;
  if (uMolten > 0) {
    // lava or a potion: an opaque surface, colored a pixel at a time from its fields, glowing by its own light
    if (off) return;
    vec2 uv = g / uWaterCells, e = 1. / uWaterCells;
    vec4 f = texture(uBase, uv);
    float h = waterH(uv);
    float hx = waterH(uv + vec2(e.x, 0.)) - waterH(uv - vec2(e.x, 0.)), hz = waterH(uv + vec2(0., e.y)) - waterH(uv - vec2(0., e.y));
    vec3 n = normalize(vec3(-hx, 2. * uWaterGrid.z / uRipple, -hz));
    // grain fixed on the pool, finer than a cell, so the crust is not one smooth color
    float grain = foamNoise(at.xz / uWaterGrid.z * 2.7) - 0.5, fine = foamHash(floor(at.xz / max(px, 1e-5)) + 0.5) - 0.5;
    vec3 own;
    float shine;
    if (uMolten == 1) {
      // the glow a cell, read smoothly, then pulled apart a little so the cracks between plates run as lines and the
      // crust stays dark: the same ramp the blob pages color it with
      float g0 = f.b + grain * 0.09 + fine * 0.03;
      float gl = g0 < 0.3 ? g0 * mix(0.75, 1., smoothstep(0.12, 0.3, g0)) : g0;
      own = toLinear(lavaColor(gl));
      shine = smoothstep(0.26, 0.55, gl);
    } else {
      float curve = (waterH(uv + vec2(e.x, 0.)) + waterH(uv - vec2(e.x, 0.)) + waterH(uv + vec2(0., e.y)) + waterH(uv - vec2(0., e.y)) - 4. * h) / (uWaterGrid.z * uWaterGrid.z);
      float shade = clamp(curve / -max(uFull, 1e-6), -1., 1.) + grain * 0.05 + f.g * 0.6;
      own = toLinear(potionColor(f.b, shade, f.a + f.g * 0.35));
      shine = uMoltenGlow;
    }
    // what does not glow takes the light of the scene like any surface
    vec3 light = uAmbient * (0.75 + 0.25 * n.y) + uSunColor * max(dot(n, uSunWay), 0.);
    // what glows gives its own light: lava by its heat, at the stage's glow, a potion softly (its marbling washes out
    // to white at full strength)
    float gain = uMolten == 1 ? max(uGlow, 1.) : mix(1., max(uGlow, 1.), 0.35);
    vec3 c = mix(own * light, own * gain, shine);
    // a glint off the molten skin where it tips the sun into the eye
    c += uSunColor * pow(max(dot(reflect(look, n), uSunWay), 0.), 120.) * 0.4 * (1. - shine);
    // how much of it feeds the halo: a pool is wide, and all of it glowing at full blurred into a cloud of light
    color = vec4(toDisplay(c), shine * (uMolten == 1 ? 0.6 : 0.3));
    return;
  }
  if (off) {
    // Not through the surface: the water may still be in the line's way from the side, as through the wall of a tank.
    // The stretch of the line that is under the level and over the water's grid is walked, and what lies behind takes
    // the water's color by how much of that stretch is water.
    float enter = -1e6, leave = bed;
    // between the water's level and its lowest bed
    if (abs(way.y) > 1e-4) {
      float a = (uWaterLevel - from.y) / way.y, b = (uWaterFloor - from.y) / way.y;
      enter = max(enter, min(a, b)); leave = min(leave, max(a, b));
    } else if (from.y > uWaterLevel || from.y < uWaterFloor) return;
    // with perspective nothing behind the eye is in the line's way (a line looking up met water behind it)
    if (uPersp > 0.) enter = max(enter, -uUnit / uPersp);
    vec2 lo = uWaterGrid.xy, hi = lo + uWaterCells * uWaterGrid.z;
    for (int k = 0; k < 2; k++) {
      float o = k == 0 ? from.x : from.z, d = k == 0 ? way.x : way.z;
      if (abs(d) < 1e-5) { if (o < lo[k] || o > hi[k]) return; continue; }
      float a = (lo[k] - o) / d, b = (hi[k] - o) / d;
      enter = max(enter, min(a, b)); leave = min(leave, max(a, b));
    }
    if (leave <= enter) return;
    float step = (leave - enter) / 12., wet = 0.;
    for (int k = 0; k < 12; k++) {
      vec3 q = from + way * (enter + (float(k) + 0.5) * step);
      ivec2 c = clamp(ivec2((q.xz - lo) / uWaterGrid.z), ivec2(0), ivec2(uWaterCells) - 1);
      if (texelFetch(uWet, c, 0).r > 0.5) wet += step;
    }
    if (wet < 2. * px) return;
    // water in a vessel is looked through sideways further than a pond is looked down into: it is taken as clearer
    float keep = exp(-uMurk * 0.15 * wet);
    vec3 c = toLinear(lit.rgb) * mix(uBody * 3.5, vec3(1.), keep) * keep + uBody * (1. - keep);
    color = vec4(toDisplay(c), lit.a * mix(1., keep, 0.5));
    return;
  }
  vec2 uv = g / uWaterCells, e = 1. / uWaterCells;
  float h = waterH(uv);
  float hx = waterH(uv + vec2(e.x, 0.)) - waterH(uv - vec2(e.x, 0.)), hz = waterH(uv + vec2(0., e.y)) - waterH(uv - vec2(0., e.y));
  vec3 n = normalize(vec3(-hx, 2. * uWaterGrid.z / uRipple, -hz));
  float through = min(bed - top, 4.);
  // what is under, read a whole number of pixels aside by the ripple's slope and the water's depth
  ivec2 aside = clamp(p + ivec2(round(vec2(dot(n, uRight), dot(n, uUp)) * uRefract * min(through / px, 12.))), ivec2(0), most);
  float bedThere = reachOf(aside);
  if (bedThere <= top) { aside = p; bedThere = bed; }
  through = min(bedThere - top, 4.);
  float keep = exp(-uMurk * through);
  vec3 under = toLinear(texelFetch(uLit, aside, 0).rgb) * mix(uBody * 3.5, vec3(1.), keep) * keep + uBody * (1. - keep);
  // the mirror: a walk from the surface along the mirrored line, looking for something drawn that stands in it
  vec3 r = reflect(look, n);
  vec3 seen = mix(uSkyLow, uSkyUp, clamp(r.y, 0., 1.));
  // (40 looks, or as many times that as the scene's water asks to look further: WaterInfo.mirror.reach)
  int looks = int(40. * uMirrorReach + 0.5);
  for (int i = 1; i <= 160; i++) {
    if (i > looks) break;
    vec3 v = viewOf(at + r * (float(i) * 2.5 * px), uUnit);
    ivec2 q = ivec2(floor(v.xy + uHalf));
    if (q.x < 0 || q.y < 0 || q.x > most.x || q.y > most.y || (uPersp > 0. && v.z < -uUnit / uPersp)) break;
    float there = reachOf(q), here = v.z;
    if (there < here && here - there < 10. * pixelAt(here, uUnit) && there < 1e5) { seen = toLinear(texelFetch(uLit, q, 0).rgb); break; }
  }
  float glance = 1. - max(dot(n, -look), 0.);
  float mirror = clamp((0.03 + 0.97 * glance * glance * glance * glance * glance) * uMirror, 0., 0.9);
  vec3 c = mix(under, seen, mirror);
  // the sun's glint where the surface tips the mirrored line onto it
  c += uSunColor * pow(max(dot(r, uSunWay), 0.), 260.) * 2.;
  // foam where the water is shallow against a bank or a stone, coming and going with the ripples
  if (uFoam > 0.) {
    float deep = (bed - top) * -way.y;
    float edge = 1. - smoothstep(0., uFoam * (1. + clamp(h / max(uFoam, 1e-4) * 4., -0.6, 1.5)), deep);
    c = mix(c, vec3(0.86, 0.92, 0.94), edge * 0.7);
  }
  // foam the scene's own water gathered where waves break on what stands in it: laid in lace, not as a flat white
  if (uHasBase > 0.) {
    float froth = texture(uBase, uv).g;
    if (froth > 0.01) {
      // lace: smooth noise at two sizes, fixed on the water, thins the foam into strands and holes; its edge is soft,
      // since the foam itself is known only a cell at a time and a hard edge showed the cells as splotches
      vec2 q = g * 2.3;
      float lace = 0.65 * foamNoise(q) + 0.35 * foamNoise(q * 2.7 + 11.);
      c = mix(c, vec3(0.9, 0.95, 0.96), 0.9 * smoothstep(0.25, 0.85, froth * (0.45 + 1.1 * lace)));
    }
  }
  // Ice (ice.ts): where the cell has frozen the surface is a pale matte sheet. Its edge is ragged, not a fade (the
  // ice is known a cell at a time; smooth noise fixed on the water breaks the line up); what is under shows through
  // dimly, hardly anything is mirrored in it, and cracks fixed in the world run through it. It has no light of its
  // own to go by here, so it takes the light that reaches the bed under it, paled, and the light from all round.
  float sheet = 0.;
  float ice = iceAt(uv);
  if (ice > 0.003) {
    sheet = smoothstep(0.42, 0.58, ice + (foamNoise(g * 0.9 + 3.) - 0.5) * 0.35);
    if (sheet > 0.) {
      vec3 bedLit = toLinear(lit.rgb);
      float most = max(bedLit.r, max(bedLit.g, bedLit.b));
      vec3 reached = mix(vec3(most), bedLit, 0.6);
      vec3 frozen = vec3(0.74, 0.84, 0.92) * (reached * 1.5 + uLightAll * 0.42) + bedLit * 0.25;
      // thicker ice is whiter
      frozen = mix(frozen, vec3(0.86, 0.92, 0.97) * (reached * 1.2 + uLightAll * 0.6), 0.35 * smoothstep(0.6, 1., ice));
      // cracks: the borders between cells of points scattered over the ice
      vec2 q = at.xz / (uWaterGrid.z * 7.), qi = floor(q), qf = fract(q);
      float d1 = 9., d2 = 9.;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 o = vec2(float(i), float(j)), pt = o + vec2(foamHash(qi + o), foamHash(qi + o + 17.3)) - qf;
        float d = dot(pt, pt);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      float crack = 1. - smoothstep(0., max(1.2 * px / (uWaterGrid.z * 7.), 0.03), sqrt(d2) - sqrt(d1));
      frozen *= 1. - 0.2 * crack;
      // a dull sheen: a tenth of what the water mirrored
      frozen = mix(frozen, seen, mirror * 0.12);
      c = mix(c, frozen, sheet);
    }
  }
  // what glows under the water is seen through it: little of its halo comes up (and less through ice)
  color = vec4(toDisplay(c), lit.a * keep * 0.25 * (1. - 0.7 * sheet));
}`

// The lines: one pass over the lit picture that reads the depths, facings and ids round each pixel and decides which
// of four kinds of line, if any, runs through it. A depth jump is judged against the slope the surface already has
// (the pixel on the other side says how fast depth was changing), so a floor running away from the eye is not an edge.
// A surfel flagged as taking no lines, and anything that glows, is left clean.
const INK_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uLit, uPaint, uFacing, uIds, uDepthMap;
uniform float uUnit, uDepth, uCreaseCos, uOwn, uEngrave, uKeep, uWeight, uPersp;
// the haze (the light pass's): how strong, where it starts and is whole along the view, and how far past the target's
// plane the picture's own plane is; a line fades into it as what it is drawn on does
uniform float uHazeOn, uHazeShift;
uniform vec2 uHazeRange;
uniform vec4 uStrength;
uniform vec3 uInk, uPen, uPaper;
uniform vec2 uHalf;
out vec4 color;
vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// how much light a pixel stands in: its lit color over its paint
float lightAt(ivec2 q) { return lum(toLinear(texelFetch(uLit, q, 0).rgb)) / max(lum(toLinear(texelFetch(uPaint, q, 0).rgb)), 0.02); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), most = ivec2(uHalf * 2.) - 1;
  vec4 lit = texelFetch(uLit, p, 0);
  color = lit;
  float z = texelFetch(uDepthMap, p, 0).r;
  // an engraving is ink on paper: the backdrop is bare paper, and each pixel of the scene takes ink when the light on it
  // is darker than its mark's own moment (a woodcut the other way: white is cut where the light is brighter)
  if (uEngrave > 0.5) {
    if (z >= 1.) { color = vec4(uPaper, 0.); return; }
    // the picture's brightness, opened up so a dim room still has paper showing; more weight is a darker print
    float tone = clamp(lum(lit.rgb) * 1.9 / uWeight, 0., 1.), m = texelFetch(uFacing, p, 0).a;
    bool inked = uEngrave > 3.5 ? tone < 1. - m * 0.92 + 0.08 && tone < 0.92 : tone < m * 0.9;
    vec3 own = lit.rgb / max(max(lit.r, max(lit.g, lit.b)), 0.05);
    lit.rgb = inked ? mix(uPen, uPen + own * 0.25, uKeep) : mix(uPaper, uPaper * mix(vec3(1.), own, 0.6), uKeep);
    color = lit;
  }
  if (z >= 1. || lit.a > 0.5) return;
  vec4 id = texelFetch(uIds, p, 0);
  int flags = (int(id.a * 255. + 0.5) >> 1) & 15;
  if ((flags & ${FLAG.noOutline}) != 0) return;
  int part = int(id.r * 255. + 0.5) | (int(id.g * 255. + 0.5) << 8);
  vec3 n = normalize(texelFetch(uFacing, p, 0).xyz * 2. - 1.);
  float step = 4. * max(uUnit + uPersp * (z * 2. - 1.) / uDepth, uUnit * 1e-3) * uDepth, mine = uStrength.w > 0. ? lightAt(p) : 0., line = 0.;
  for (int i = 0; i < 4; i++) {
    ivec2 d = ivec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0);
    ivec2 q = p + d, o = clamp(p - d, ivec2(0), most);
    if (q.x < 0 || q.y < 0 || q.x > most.x || q.y > most.y) continue;
    float zq = texelFetch(uDepthMap, q, 0).r, zo = texelFetch(uDepthMap, o, 0).r;
    // further off than this surface's own slope carries it: this thing ends here
    float slope = zo < 1. ? clamp(z - zo, -step, step) : 0.;
    if (zq >= 1. || zq - z - slope > step) { line = max(line, uStrength.x); continue; }
    // nearer by as much: the neighbor is the one in front, and the line is its
    if (z - zq + slope > step) continue;
    vec4 idq = texelFetch(uIds, q, 0);
    int other = int(idq.r * 255. + 0.5) | (int(idq.g * 255. + 0.5) << 8);
    if (other != part) { if (part < other) line = max(line, uStrength.z); continue; }
    // on one surface: a crease is looked for to the right and above only, so it is one pixel wide
    // and only where two even faces meet (each agrees with the pixel beyond it), so grass and leaves are not all creases
    if ((i == 0 || i == 2) && uStrength.y > 0.) {
      vec3 nq = normalize(texelFetch(uFacing, q, 0).xyz * 2. - 1.);
      if (dot(n, nq) < uCreaseCos && dot(n, normalize(texelFetch(uFacing, o, 0).xyz * 2. - 1.)) > 0.94 && dot(nq, normalize(texelFetch(uFacing, clamp(q + d, ivec2(0), most), 0).xyz * 2. - 1.)) > 0.94) line = max(line, uStrength.y);
    }
    // a shadow's edge, on the dark side: a clear step down in light where the paint and the facing are the same
    if (uStrength.w > 0.) { float there = lightAt(q); if (mine < there * 0.72 && there - mine > 0.12 && dot(n, normalize(texelFetch(uFacing, q, 0).xyz * 2. - 1.)) > 0.9) line = max(line, uStrength.w); }
  }
  if (uHazeOn > 0.) line *= 1. - uHazeOn * smoothstep(uHazeRange.x, uHazeRange.y, (z * 2. - 1.) / uDepth + uHazeShift);
  if (line <= 0.) return;
  color = vec4(mix(lit.rgb, uOwn > 0.5 ? lit.rgb * vec3(0.3, 0.28, 0.36) : uInk, line), lit.a);
}`

// Cut paper: a pixel is in shadow when something clearly nearer stands a few pixels toward the light on the picture.
// The grain is laid on the world's grid of pixels, so it rides with the scene.
const CUT_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uLit, uDepthMap;
uniform vec2 uWay, uHalf;
uniform float uReach, uSoft, uStrength, uGrain, uUnit, uDepth, uPersp;
uniform ivec2 uCell;
out vec4 color;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), most = ivec2(uHalf * 2.) - 1;
  vec4 lit = texelFetch(uLit, p, 0);
  float z = texelFetch(uDepthMap, p, 0).r, gap = 3. * max(uUnit + uPersp * (z * 2. - 1.) / uDepth, uUnit * 1e-3) * uDepth, shade = 0.;
  int n = int(min(uReach, 16.));
  for (int k = 1; k <= n; k++) {
    ivec2 q = p + ivec2(round(uWay * float(k)));
    if (q.x < 0 || q.y < 0 || q.x > most.x || q.y > most.y) break;
    if (texelFetch(uDepthMap, q, 0).r < z - gap) { shade = max(shade, 1. - uSoft * float(k - 1) / float(n)); break; }
  }
  vec3 c = lit.rgb * (1. - uStrength * shade * (1. - lit.a));
  ivec2 w = p + uCell;
  uint h = uint(w.x) * 0x8da6b343u ^ uint(w.y) * 0xd8163841u;
  h ^= h >> 15; h *= 0x2c1b3c6du; h ^= h >> 12;
  c *= 1. + uGrain * (float(h >> 8) / 16777216. - 0.5) * 0.09;
  color = vec4(c, lit.a);
}`

// Glass, drawn over the lit picture a pixel at a time, from the layer the glass surfels were drawn into (the nearest
// glass at each pixel: its paint, how much shows through, its facing, how much it mirrors). What is behind is read a
// whole number of pixels aside, as a curved or tilted pane bends it, and takes the glass's color, more of it where the
// line of sight runs through the glass at a slant. Over that: the sky mirrored (more at a glancing look), the sun's and
// the lamps' glints, and a lighter line where the glass ends, since an edge of glass catches the light.
const GLASS_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uLit, uPaint, uFacing, uGlassDepth, uDepthMap, uWet, uIds;
uniform vec4 uWaterGrid;
uniform vec2 uWaterCells;
uniform float uWaterLevel, uSide;
uniform vec3 uRight, uUp, uFwd, uOrigin, uTop, uBottom, uSunWay, uSunColor, uAmbient;
uniform float uUnit, uDepth, uBend, uRim, uShine, uTint;
uniform vec2 uHalf;
${VIEW_GLSL}
uniform int uLamps;
uniform vec4 uLampAt[${MAX_LAMPS}];
uniform vec3 uLampColor[${MAX_LAMPS}];
${CONE_GLSL}
out vec4 color;
vec3 toLinear(vec3 c) { return pow(c, vec3(2.2)); }
vec3 toDisplay(vec3 c) { return pow(clamp(c, 0., 1.), vec3(1. / 2.2)); }
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy), most = ivec2(uHalf * 2.) - 1;
  vec4 lit = texelFetch(uLit, p, 0);
  color = lit;
  float z = texelFetch(uGlassDepth, p, 0).r;
  if (z >= 1.) return;
  vec4 paint = texelFetch(uPaint, p, 0), facing = texelFetch(uFacing, p, 0);
  vec3 n = normalize(facing.xyz * 2. - 1.), tint = toLinear(paint.rgb);
  vec2 s = vec2(p) + 0.5 - uHalf;
  vec3 look = normalize(sightOf(s));
  float see = paint.a, cosv = max(dot(n, -look), 0.), glance = 1. - cosv;
  float along = (z * 2. - 1.) / uDepth;
  vec3 w = worldOf(s, along, uUnit);
  // glass under the water is laid on before the water is, glass over it after: this pass draws one side or the other
  if (uSide != 0.) {
    vec2 g = (w.xz - uWaterGrid.xy) / uWaterGrid.z;
    bool under = w.y < uWaterLevel && all(greaterThanEqual(g, vec2(0.))) && all(lessThan(g, uWaterCells)) && texelFetch(uWet, ivec2(g), 0).r > 0.5;
    if (under != (uSide < 0.)) return;
  }
  // what is behind, read aside by how the glass is tilted; never from something that stands in front of the glass
  ivec2 aside = clamp(p + ivec2(round(vec2(dot(n, uRight), dot(n, uUp)) * uBend)), ivec2(0), most);
  if (texelFetch(uDepthMap, aside, 0).r < z) aside = p;
  vec4 behind = texelFetch(uLit, aside, 0);
  // the glass's own color: the line runs through more of it at a slant
  float body = clamp((1. - see) * (1. + glance * 1.5) * uTint, 0., 1.);
  vec3 light = uAmbient * (0.75 + 0.25 * n.y) + uSunColor * max(dot(n, uSunWay), 0.) * 0.6;
  vec3 r = reflect(look, n);
  vec3 glint = uSunColor * pow(max(dot(r, uSunWay), 0.), 90.) * 1.5;
  for (int i = 0; i < uLamps; i++) {
    vec3 to = uLampAt[i].xyz - w;
    float d2 = dot(to, to), r2 = uLampAt[i].w * uLampAt[i].w, fade = max(1. - d2 / (r2 * 4.), 0.);
    float got = fade * fade / (1. + d2 / r2) * inCone(i, to, d2);
    vec3 way = to * inversesqrt(max(d2, 1e-6));
    light += uLampColor[i] * got * max(dot(n, way) * 0.8 + 0.2, 0.);
    glint += uLampColor[i] * min(got * 3., 1.5) * pow(max(dot(r, way), 0.), 40.);
  }
  // seen through colored glass a thing keeps only the glass's share of each color
  vec3 c = toLinear(behind.rgb) * mix(vec3(1.), tint * 1.6, clamp(body * 1.4, 0., 1.)) * (1. - body * 0.45) + tint * light * body * 0.45;
  float mirror = clamp(facing.a * (0.25 + 0.75 * glance * glance * glance), 0., 0.9);
  c = mix(c, mix(uBottom, uTop, clamp(r.y * 0.5 + 0.5, 0., 1.)) + uAmbient * 0.15, mirror);
  c += glint * uShine;
  // the edge of the glass: beside a pixel with no glass, or with glass a step nearer or further
  if (uRim > 0.) {
    float edge = 0.;
    for (int i = 0; i < 4; i++) {
      ivec2 d = ivec2(i == 0 ? 1 : i == 1 ? -1 : 0, i == 2 ? 1 : i == 3 ? -1 : 0), q = p + d, q2 = clamp(q + d, ivec2(0), most);
      if (q.x < 0 || q.y < 0 || q.x > most.x || q.y > most.y) continue;
      // the glass ends here only if it is gone two pixels on as well: a one-pixel gap between discs is not an edge
      float there = texelFetch(uGlassDepth, q, 0).r, beyond = texelFetch(uGlassDepth, q2, 0).r, far = z + 5. * pixelAt(along, uUnit) * uDepth;
      if ((there >= 1. || there > far) && (beyond >= 1. || beyond > far)) edge = 1.;
    }
    c += (tint * 0.5 + 0.2) * light * edge * uRim;
  }
  // glass that gives its own light (a lamp's chimney, a lit pane, a jar of something bright) shines in its own color
  float glow = texelFetch(uIds, p, 0).b;
  c += tint * glow * 1.4;
  // what glows behind glass still glows, a little less
  color = vec4(toDisplay(c), max(behind.a * (1. - body * 0.5), glow));
}`

// What falls: rain as streaks and snow as flakes, a line or a dot an instance, placed from the time alone (a hash of
// its number says where over the scene it comes down, how fast and when), so nothing is kept between frames. Drawn over
// the lit picture and hidden by whatever is nearer, by the scene's own depths.
const FALL_VERT = `#version 300 es
precision highp float;
precision highp int;
layout(location = 0) in vec2 corner;
uniform vec3 uRight, uUp, uFwd, uOrigin, uBoxMin, uBoxSpan;
uniform float uInvUnit, uDepth, uTime, uSnow;
uniform vec2 uHalf, uWind;
${VIEW_GLSL}
float hash(float n) { return fract(sin(n * 127.1 + 311.7) * 43758.5453); }
void main() {
  float i = float(gl_InstanceID);
  float speed = mix(uBoxSpan.y * 1.6, uBoxSpan.y * 0.22, uSnow) * (0.8 + 0.4 * hash(i * 3.1));
  float fallen = mod(uTime * speed + hash(i * 7.3) * uBoxSpan.y, uBoxSpan.y);
  vec3 way = normalize(vec3(uWind.x, -1., uWind.y));
  // where it would land with no wind, carried back up its slanted way by how far it has still to fall
  vec3 foot = uBoxMin + vec3(hash(i) * uBoxSpan.x, 0., hash(i * 1.7 + 4.) * uBoxSpan.z);
  vec3 at = foot - way * ((uBoxSpan.y - fallen) / -way.y);
  // a flake wanders a little as it comes down
  at.xz += uSnow * 0.02 * uBoxSpan.y * vec2(sin(uTime * 1.3 + i), cos(uTime * 1.1 + i * 1.9));
  vec3 tail = at - way * mix(uBoxSpan.y * 0.05, 0., uSnow);
  vec3 ha = viewOf(at, 1. / uInvUnit), ta = viewOf(tail, 1. / uInvUnit);
  if (uPersp > 0. && min(ha.z, ta.z) < -(1. - ${NEAR_SHARE.toFixed(3)}) / (uPersp * uInvUnit)) { gl_Position = vec4(2., 2., 2., 1.); return; }
  vec2 a = ha.xy, b = ta.xy;
  vec2 along = b - a;
  float l = length(along);
  vec2 dir = l > 1e-4 ? along / l : vec2(0., 1.), side = vec2(-dir.y, dir.x);
  // a pixel wide and at least a pixel long
  vec2 px = mix(a - dir * 0.5, a + dir * max(l, 0.5), corner.y * 0.5 + 0.5) + side * 0.5 * corner.x;
  gl_Position = vec4(px / uHalf, dot(at - uOrigin, uFwd) * uDepth, 1.);
}`

const FALL_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
uniform sampler2D uDepthMap;
uniform vec4 uTint;
out vec4 color;
void main() {
  if (gl_FragCoord.z > texelFetch(uDepthMap, ivec2(gl_FragCoord.xy), 0).r) discard;
  color = uTint;
}`

// A blur one way, nine looks: with \`uGlowOnly\` it reads only what glows (the lit picture's color times its glow)
const BLUR_FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uSrc;
uniform vec2 uInv, uWay, uShift;
uniform float uGlowOnly;
out vec4 color;
vec3 take(vec2 uv) { vec4 t = texture(uSrc, uv); return uGlowOnly > 0.5 ? t.rgb * t.a : t.rgb; }
void main() {
  // (shifted so a texel of the smaller picture always gathers the same pixels of the world's grid, wherever the view has slid)
  vec2 uv = gl_FragCoord.xy * uInv + uShift;
  vec3 sum = take(uv) * 0.227;
  sum += (take(uv + uWay * 1.) + take(uv - uWay * 1.)) * 0.194;
  sum += (take(uv + uWay * 2.) + take(uv - uWay * 2.)) * 0.121;
  sum += (take(uv + uWay * 3.) + take(uv - uWay * 3.)) * 0.054;
  sum += (take(uv + uWay * 4.) + take(uv - uWay * 4.)) * 0.016;
  color = vec4(sum, 1.);
}`

// The last pass: the lit picture, the halo of what glows laid over it, the palette's grade, then each channel rounded
const LAST_FRAG = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler3D;
uniform sampler2D uLit, uDepthMap, uHaloNear, uHaloFar;
uniform sampler3D uGrade;
uniform vec2 uInv;
uniform float uHalo, uGradeBy, uKeepGlow;
uniform vec4 uHaloAt;
out vec4 color;
${BAYER}
${FINISH}
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  vec4 lit = texelFetch(uLit, p, 0);
  vec3 c = lit.rgb;
  if (uHalo > 0.) {
    // where this pixel lies in the smaller pictures, which are laid on the world's grid (uHaloAt: the shift at half size, then at a quarter)
    vec2 hp = (gl_FragCoord.xy + uHaloAt.xy) * 0.5, qp = (hp + uHaloAt.zw) * 0.5;
    vec3 h = clamp((texture(uHaloNear, hp / vec2(textureSize(uHaloNear, 0))).rgb * 0.7 + texture(uHaloFar, qp / vec2(textureSize(uHaloFar, 0))).rgb) * uHalo, 0., 1.);
    // laid over as light is: it only ever brightens
    c = 1. - (1. - c) * (1. - h);
  }
  if (uGradeBy > 0.) c = mix(c, texture(uGrade, c * (31. / 32.) + 0.5 / 32.).rgb, uGradeBy);
  // the backdrop's pattern stays on the screen, the scene's rides with the scene
  // a screen that reads the art wants to know what glows: it rides in the fourth number
  color = vec4(finish(c, texelFetch(uDepthMap, p, 0).r >= 1. ? ivec2(0) : uCell), uKeepGlow > 0.5 ? lit.a : 1.);
}`

function program(gl: WebGL2RenderingContext, vert: string, frag: string): WebGLProgram {
  const p = gl.createProgram()!
  for (const [type, src] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]] as const) {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`shader: ${gl.getShaderInfoLog(s)}`)
    gl.attachShader(p, s)
  }
  gl.linkProgram(p)
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`program: ${gl.getProgramInfoLog(p)}`)
  return p
}

const norm = (v: readonly number[]): Vec3 => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l] }
const cross = (a: readonly number[], b: readonly number[]): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]

/** A point moved onto the sun map's whole texels (along its right, up and the way it looks), so a map laid about it as it moves keeps its texels on the world. */
export function onTexels(p: readonly number[], b: Basis, unit: number): Vec3 {
  const r = Math.round((p[0] * b.right[0] + p[1] * b.right[1] + p[2] * b.right[2]) / unit) * unit
  const u = Math.round((p[0] * b.up[0] + p[1] * b.up[1] + p[2] * b.up[2]) / unit) * unit
  const f = Math.round((p[0] * b.fwd[0] + p[1] * b.fwd[1] + p[2] * b.fwd[2]) / unit) * unit
  return [0, 1, 2].map((i) => b.right[i] * r + b.up[i] * u + b.fwd[i] * f) as Vec3
}

/** The sun's own view of the scene: looking down its light, across and up any way at right angles to it. */
export function sunBasis(sun: readonly number[]): Basis {
  const way = norm(sun), fwd: Vec3 = [-way[0], -way[1], -way[2]]
  const right = norm(cross(Math.abs(fwd[1]) > 0.99 ? [1, 0, 0] : [0, 1, 0], fwd))
  return { right, up: cross(fwd, right), fwd }
}

interface Target { fbo: WebGLFramebuffer; tex: WebGLTexture; width: number; height: number }

export class SurfelView {
  /** The canvas it draws to. */
  readonly canvas: HTMLCanvasElement
  private readonly gl: WebGL2RenderingContext
  private readonly surfel: WebGLProgram
  private readonly light: WebGLProgram
  private readonly blur: WebGLProgram
  private readonly last: WebGLProgram
  private readonly grade: WebGLTexture
  /** The lit picture and the halo's blurs at a half and a quarter of the art's size, two each to blur across then up. */
  private lit: Target | undefined
  private halo: Target[] = []
  /** The lit picture with the water drawn over it, when the scene has water. */
  private wetLit: Target | undefined
  /** The finished art, where a screen reads it; the screens compiled so far; the font a text screen reads. */
  private shown: Target | undefined
  private readonly screens = new Map<string, WebGLProgram>()
  private font: WebGLTexture | undefined
  private fontKey = ''
  /** The two layers the glass surfels are drawn into: the nearest glass at each pixel, and the nearest behind that. */
  private readonly glassPass: WebGLProgram
  private readonly ink: WebGLProgram
  /** Loose things (fires, clouds, snow lying): their program, their surfels where they stand now, how many, and one bone that stands still. */
  private readonly loose: WebGLProgram
  private readonly looseTable: WebGLTexture
  private readonly still: WebGLTexture
  private looseCount = 0
  private readonly auroraPass: WebGLProgram
  /** The melt's pass, made the first time a melt is drawn. */
  private meltPass: WebGLProgram | undefined
  private readonly meltShapes = new Float32Array(MAX_MELT_SHAPES * MELT_FLOATS)
  private readonly cloudPass: WebGLProgram
  private readonly cloudOver: WebGLProgram
  private readonly copy: WebGLProgram
  /** The clouds' own picture and how far along their slab each pixel's cloud lies, the size of the art. */
  private cloudAt: { fbo: WebGLFramebuffer; color: WebGLTexture; where: WebGLTexture; width: number; height: number } | undefined
  private readonly meteorPass: WebGLProgram
  private readonly fell: WebGLProgram
  /** What falls drawn again over the clouds where it is nearer than they are. */
  private readonly fellOver: WebGLProgram
  private readonly fellRows: WebGLTexture
  private fellData = new Float32Array(0)
  private readonly cloudCells: WebGLTexture
  private readonly auroraRows: WebGLTexture
  private auroraData = new Float32Array(0)
  private marks: { sync: WebGLSync; at: number }[] = []
  /** How long the card lately took to finish a frame, in milliseconds as seen from animation frames. */
  private lag = 0
  private base!: WebGLTexture
  private hasBase = false
  /** Whether the base's fourth number is how frozen each cell is (plain water handed in with its ice). */
  private iced = false
  private baseData = new Float32Array(0)
  private baseSize = [0, 0]
  private waited = 0
  /** Whether the card has ever said it finished a frame: one that has is waited for by the clock (pace.ts). */
  private answered = false
  private looseRows = 0
  private readonly cut: WebGLProgram
  private readonly pane: { fbo: WebGLFramebuffer; paint: WebGLTexture; facing: WebGLTexture; ids: WebGLTexture; depth: WebGLTexture }
  private readonly pane2: { fbo: WebGLFramebuffer; paint: WebGLTexture; facing: WebGLTexture; ids: WebGLTexture; depth: WebGLTexture }
  /** Two more layers of glass, each the nearest behind the one before (a bottle in a tank is four walls in a row). */
  private readonly pane3: { fbo: WebGLFramebuffer; paint: WebGLTexture; facing: WebGLTexture; ids: WebGLTexture; depth: WebGLTexture }
  private readonly pane4: { fbo: WebGLFramebuffer; paint: WebGLTexture; facing: WebGLTexture; ids: WebGLTexture; depth: WebGLTexture }
  /**
   * Whether the second and third layers held any glass when last asked (an occlusion query each, read a frame or more
   * later, so nothing waits on the card): the layer behind one is drawn only while that one holds some, which keeps
   * scenes whose glass is one or two walls deep from paying for layers they never fill.
   */
  private readonly layerQuery: (WebGLQuery | null)[] = [null, null, null]
  private readonly layerHeld = [true, true, true]
  private solid = 0
  private readonly sim: WebGLProgram
  private readonly fall: WebGLProgram
  private readonly quad: WebGLVertexArrayObject
  private readonly waterPass: WebGLProgram
  private readonly wet: WebGLTexture
  /** The water's heights and their speeds, two to step between; undefined where the device cannot draw into float textures. */
  private simAt: Target[] = []
  private water: WaterInfo | undefined
  private windows: WindowBeam[] = []
  private waterOwed = 0
  private readonly vao: WebGLVertexArrayObject
  private readonly table: WebGLTexture
  /** A creature's skin records and morph targets, beside the surfel table (creature.ts); none for a scene. */
  private readonly skinTable: WebGLTexture
  private readonly morphTable: WebGLTexture
  private skinned = false
  private morphCount = 0
  private morphRows = 0
  private morphW = new Float32Array(MAX_PIXEL_MORPH_TARGETS)
  private readonly paints: WebGLTexture
  private hasPaints = false
  private flat = false
  /** How far the picture's discs are pushed back at their edge (Finish `settle`); the sun's maps are drawn with none. */
  private settle = 0
  private thin: [number, number] = [0, 0]
  private mark = { kind: 0, size: 4 }
  private stroke: StrokeLook | undefined
  private readonly field: WebGLTexture
  private perRow = 512
  private hasField: DistanceField | undefined
  private readonly bones: WebGLTexture
  private readonly bonesWhole: WebGLTexture
  private hasWhole = false
  private readonly at = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>()
  private readonly art: { fbo: WebGLFramebuffer; paint: WebGLTexture; facing: WebGLTexture; ids: WebGLTexture; depth: WebGLTexture; width: number; height: number }
  private readonly shadow: { fbo: WebGLFramebuffer; depth: WebGLTexture }
  /** The glass as the sun sees it: each pane's paint and how much shows through it, and its depth. */
  private readonly sunGlass: { fbo: WebGLFramebuffer; paint: WebGLTexture; depth: WebGLTexture }
  private count = 0
  private boneCount = 0
  private reach = 1
  /** How far about the origin the sun's map reaches, where the scene keeps it nearer than its reach (0: the reach). */
  private sunReach = 0

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: true })
    if (!gl) throw new Error('This browser has no WebGL 2')
    this.gl = gl
    this.surfel = program(gl, VERT, FRAG)
    this.light = program(gl, FULL_VERT, LIGHT_FRAG)
    this.blur = program(gl, FULL_VERT, BLUR_FRAG)
    this.last = program(gl, FULL_VERT, LAST_FRAG)
    this.sim = program(gl, FULL_VERT, SIM_FRAG)
    this.fall = program(gl, FALL_VERT, FALL_FRAG)
    this.quad = gl.createVertexArray()!
    gl.bindVertexArray(this.quad)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()!)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    this.waterPass = program(gl, FULL_VERT, WATER_FRAG)
    this.glassPass = program(gl, FULL_VERT, GLASS_FRAG)
    this.ink = program(gl, FULL_VERT, INK_FRAG)
    this.loose = program(gl, VERT, LOOSE_FRAG)
    this.auroraPass = program(gl, FULL_VERT, AURORA_FRAG)
    this.cloudPass = program(gl, FULL_VERT, CLOUD_FRAG)
    this.cloudOver = program(gl, FULL_VERT, CLOUD_OVER_FRAG)
    this.copy = program(gl, FULL_VERT, COPY_FRAG)
    this.meteorPass = program(gl, FULL_VERT, METEOR_FRAG)
    this.fell = program(gl, FELL_VERT, FELL_FRAG)
    this.fellOver = program(gl, FELL_VERT, FELL_OVER_FRAG)
    this.fellRows = gl.createTexture()!
    this.cloudCells = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, this.cloudCells)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, 1, 1, 0, gl.RG, gl.UNSIGNED_BYTE, new Uint8Array(2))
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR)
    this.auroraRows = gl.createTexture()!
    this.looseTable = this.texture()
    this.still = this.texture()
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 4, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]))
    // a second bone sized to nothing, for records that are not in use
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 4, 2, 0, gl.RGBA, gl.FLOAT, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]))
    this.cut = program(gl, FULL_VERT, CUT_FRAG)
    this.wet = this.texture()
    this.base = this.texture()
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array(4))
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([0]))
    this.vao = gl.createVertexArray()!
    gl.bindVertexArray(this.vao)
    const quad = gl.createBuffer()!
    gl.bindBuffer(gl.ARRAY_BUFFER, quad)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.bindVertexArray(null)
    this.bones = this.texture()
    this.bonesWhole = this.texture()
    this.table = this.texture()
    this.skinTable = this.texture()
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array(4))
    this.morphTable = this.texture()
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array(4))
    this.paints = this.texture()
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 1, 1, 0, gl.RGBA, gl.FLOAT, new Float32Array(4))
    // the distance field is read between cells, so it is the one texture here that is smoothed
    this.field = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_3D, this.field)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, 1, 1, 1, 0, gl.RED, gl.UNSIGNED_BYTE, new Uint8Array([255]))
    this.grade = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_3D, this.grade)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE)
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]))
    this.art = { fbo: gl.createFramebuffer()!, paint: this.texture(), facing: this.texture(), ids: this.texture(), depth: this.texture(), width: 0, height: 0 }
    this.pane = { fbo: gl.createFramebuffer()!, paint: this.texture(), facing: this.texture(), ids: this.texture(), depth: this.texture() }
    this.pane2 = { fbo: gl.createFramebuffer()!, paint: this.texture(), facing: this.texture(), ids: this.texture(), depth: this.texture() }
    this.pane3 = { fbo: gl.createFramebuffer()!, paint: this.texture(), facing: this.texture(), ids: this.texture(), depth: this.texture() }
    this.pane4 = { fbo: gl.createFramebuffer()!, paint: this.texture(), facing: this.texture(), ids: this.texture(), depth: this.texture() }
    this.shadow = { fbo: gl.createFramebuffer()!, depth: this.texture() }
    gl.bindTexture(gl.TEXTURE_2D, this.shadow.depth)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW_SIZE, SHADOW_SIZE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadow.depth, 0)
    gl.drawBuffers([gl.NONE])
    gl.readBuffer(gl.NONE)
    this.sunGlass = { fbo: gl.createFramebuffer()!, paint: this.texture(), depth: this.texture() }
    gl.bindTexture(gl.TEXTURE_2D, this.sunGlass.paint)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, GLASS_SHADOW_SIZE, GLASS_SHADOW_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindTexture(gl.TEXTURE_2D, this.sunGlass.depth)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, GLASS_SHADOW_SIZE, GLASS_SHADOW_SIZE, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sunGlass.fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sunGlass.paint, 0)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.sunGlass.depth, 0)
    gl.drawBuffers([gl.COLOR_ATTACHMENT0])
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  private texture(): WebGLTexture {
    const gl = this.gl, t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
    return t
  }

  private u(p: WebGLProgram, name: string) {
    let of = this.at.get(p)
    if (!of) this.at.set(p, of = new Map())
    if (!of.has(name)) of.set(name, this.gl.getUniformLocation(p, name))
    return of.get(name)!
  }

  /** A smoothed color target to draw into and read from: bytes, or half floats for the water's heights. */
  private target(width: number, height: number, floats = false): Target {
    const gl = this.gl, tex = gl.createTexture()!, fbo = gl.createFramebuffer()!
    gl.bindTexture(gl.TEXTURE_2D, tex)
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR)
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
    if (floats) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.HALF_FLOAT, null)
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    return { fbo, tex, width, height }
  }

  private sized(width: number, height: number) {
    const gl = this.gl, a = this.art
    if (a.width === width && a.height === height) return
    for (const t of [this.lit, this.wetLit, this.shown, ...this.halo]) if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo) }
    this.shown = this.target(width, height)
    this.lit = this.target(width, height)
    this.wetLit = this.target(width, height)
    const half = [Math.ceil(width / 2), Math.ceil(height / 2)], quarter = [Math.ceil(width / 4), Math.ceil(height / 4)]
    this.halo = [this.target(half[0], half[1]), this.target(half[0], half[1]), this.target(quarter[0], quarter[1]), this.target(quarter[0], quarter[1])]
    a.width = width; a.height = height
    // the picture's own buffers, and the same again for the glass layer
    for (const g of [a, this.pane, this.pane2, this.pane3, this.pane4]) {
      for (const t of [g.paint, g.facing, g.ids]) { gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null) }
      gl.bindTexture(gl.TEXTURE_2D, g.depth)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, width, height, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
      gl.bindFramebuffer(gl.FRAMEBUFFER, g.fbo)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, g.paint, 0)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, gl.TEXTURE_2D, g.facing, 0)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT2, gl.TEXTURE_2D, g.ids, 0)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, g.depth, 0)
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1, gl.COLOR_ATTACHMENT2])
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  /**
   * Takes a cut's surfels (`count` × `SURFEL_FLOATS` floats) and how far they reach from the origin. The first `solid`
   * of them are solid and the rest glass (all solid when left out).
   */
  setSurfels(data: Float32Array, count: number, reach: number, solid = count) {
    const gl = this.gl
    // four texels a surfel, as many surfels a row as the widest texture here allows (up to 1024)
    this.perRow = Math.min(1024, Math.floor(gl.getParameter(gl.MAX_TEXTURE_SIZE) / 4))
    const rows = Math.max(1, Math.ceil(count / this.perRow)), floats = rows * this.perRow * SURFEL_FLOATS
    if (rows > gl.getParameter(gl.MAX_TEXTURE_SIZE)) throw new Error(`${count.toLocaleString('en-US')} surfels are more than this device's textures hold`)
    const whole = data.length === floats ? data : (() => { const f = new Float32Array(floats); f.set(data.subarray(0, Math.min(data.length, floats))); return f })()
    gl.bindTexture(gl.TEXTURE_2D, this.table)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, this.perRow * 4, rows, 0, gl.RGBA, gl.FLOAT, whole)
    this.count = count
    this.solid = Math.min(solid, count)
    // another scene's glass may lie deeper: every layer is drawn again until its queries say otherwise
    this.layerHeld.fill(true)
    this.reach = Math.max(1, reach)
  }

  /** Fits the sun's shadow map to `reach` about the origin, or (left out) to the surfels' own reach. */
  setSunReach(reach?: number) { this.sunReach = reach && reach > 0 ? reach : 0 }

  /**
   * Takes a creature's skin records (`SKIN_FLOATS` a surfel, in the surfel table's order) and its morph targets
   * (`MORPH_FLOATS` a surfel a target, `targets` of them), or none: each surfel then rides its own two bones. Call after
   * `setSurfels`, whose rows these follow.
   */
  setSkin(skin?: Float32Array, morphs?: { data: Float32Array; count: number }) {
    const gl = this.gl
    this.skinned = !!skin
    this.morphCount = 0
    if (!skin) return
    const rows = Math.max(1, Math.ceil(this.count / this.perRow)), floats = rows * this.perRow * SKIN_FLOATS
    const whole = skin.length === floats ? skin : (() => { const f = new Float32Array(floats); f.set(skin.subarray(0, Math.min(skin.length, floats))); return f })()
    gl.bindTexture(gl.TEXTURE_2D, this.skinTable)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, this.perRow * 4, rows, 0, gl.RGBA, gl.FLOAT, whole)
    if (!morphs?.count) return
    // a target's records are rows of their own, four texels a surfel
    const each = this.count * MORPH_FLOATS, out = new Float32Array(rows * morphs.count * this.perRow * MORPH_FLOATS)
    if (rows * morphs.count > gl.getParameter(gl.MAX_TEXTURE_SIZE)) throw new Error('this creature has more morph targets than this device\'s textures hold')
    for (let t = 0; t < morphs.count; t++) out.set(morphs.data.subarray(t * each, (t + 1) * each), t * rows * this.perRow * MORPH_FLOATS)
    gl.bindTexture(gl.TEXTURE_2D, this.morphTable)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, this.perRow * 4, rows * morphs.count, 0, gl.RGBA, gl.FLOAT, out)
    this.morphCount = Math.min(MAX_PIXEL_MORPH_TARGETS, morphs.count)
    this.morphRows = rows
  }

  /** Each morph target's weight (creature.ts `morphTargetWeights`). */
  setMorphWeights(tw: ArrayLike<number>) {
    this.morphW.fill(0)
    for (let k = 0; k < Math.min(tw.length, MAX_PIXEL_MORPH_TARGETS); k++) this.morphW[k] = tw[k]
  }

  /** Takes the scene's paints as a table (paint.ts), or none: every surfel then keeps the color it was cut with. */
  setPaints(t?: Pick<PaintTable, 'data' | 'rows'>) {
    const gl = this.gl
    this.hasPaints = !!t
    if (!t) return
    gl.bindTexture(gl.TEXTURE_2D, this.paints)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, PAINT_WIDTH, t.rows, 0, gl.RGBA, gl.FLOAT, t.data)
  }

  /** How many of the surfels on show are glass. */
  get glassCount() { return this.count - this.solid }

  /** Sends rows of the table up again: `data` holds whole surfels from surfel `first` on. For edits and streaming. */
  updateSurfels(first: number, data: Float32Array) {
    const gl = this.gl, n = data.length / SURFEL_FLOATS
    gl.bindTexture(gl.TEXTURE_2D, this.table)
    for (let done = 0; done < n;) {
      const at = first + done, x = at % this.perRow, run = Math.min(n - done, this.perRow - x)
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x * 4, Math.floor(at / this.perRow), run * 4, 1, gl.RGBA, gl.FLOAT, data, done * SURFEL_FLOATS)
      done += run
    }
  }

  /** Takes the scene's windows, at most four: the sun's beams show in the air behind them. */
  setWindows(w: WindowBeam[]) { this.windows = w.slice(0, 4) }

  /** Takes the scene's water, or none. Its surface starts flat. */
  /**
   * The scene's own water at this moment, worked out elsewhere (`SceneWater`: its swells, the wind's waves, the rain's
   * rings, what swims in it), a height a cell and how much foam lies there: the surface drawn is this plus whatever the
   * stage stepped itself (a tap's ring). `undefined` for none. The grid must be the water's own.
   */
  setWaterBase(heights?: Float32Array, foam?: Float32Array, glow?: Float32Array, swell?: Float32Array, ice?: Float32Array) {
    const gl = this.gl, w = this.water
    this.hasBase = !!(heights && w && heights.length === w.nx * w.nz)
    if (!this.hasBase || !w || !heights) return
    const n = w.nx * w.nz
    if (this.baseData.length !== n * 4) this.baseData = new Float32Array(n * 4)
    const d = this.baseData
    // a cell: its height, its foam (a potion's swell under a bubble about to pop), and where the pool is molten its
    // glow (lava), or its dye and froth (a potion: `glow` holds the dye of every cell, then the froth of every cell)
    // (plain water has no glow: its fourth number is how frozen the cell is)
    const two = !!glow && glow.length >= n * 2, iced = !glow && !!ice && ice.length === n
    this.iced = iced
    for (let i = 0; i < n; i++) {
      d[i * 4] = heights[i]
      d[i * 4 + 1] = swell ? swell[i] : foam ? foam[i] : 0
      d[i * 4 + 2] = glow ? glow[i] : 0
      d[i * 4 + 3] = two ? glow![n + i] : iced ? ice![i] : 0
    }
    gl.bindTexture(gl.TEXTURE_2D, this.base)
    // half floats can be read smoothly between cells everywhere, which whole floats cannot
    if (this.baseSize[0] !== w.nx || this.baseSize[1] !== w.nz) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w.nx, w.nz, 0, gl.RGBA, gl.FLOAT, d)
      for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v)
      this.baseSize = [w.nx, w.nz]
    } else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, w.nx, w.nz, gl.RGBA, gl.FLOAT, d)
  }

  setWater(w?: WaterInfo) {
    const gl = this.gl
    this.hasBase = false
    for (const t of this.simAt) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fbo) }
    this.simAt = []
    this.water = w
    this.waterOwed = 0
    if (!w) return
    gl.bindTexture(gl.TEXTURE_2D, this.wet)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w.nx, w.nz, 0, gl.RED, gl.UNSIGNED_BYTE, w.wet)
    // heights are drawn into half floats, which a device may not allow: the water is then drawn flat
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float')) return
    this.simAt = [this.target(w.nx, w.nz, true), this.target(w.nx, w.nz, true)]
    for (const t of this.simAt) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo)
      if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) { this.simAt = []; break }
      gl.clearColor(0, 0, 0, 1)
      gl.clear(gl.COLOR_BUFFER_BIT)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  /** Whether the scene on show has water, and whether its waves are simulated here. */
  get hasWater() { return { water: !!this.water, waves: this.simAt.length === 2 } }

  /**
   * Moves the water on by `seconds`, in whole ticks (what is left over is kept for next time, at most a few ticks'
   * worth): `bodies` press on it throughout, `drops` land in the first tick.
   */
  stepWater(seconds: number, bodies: WaterBody[], drops: WaterDrop[]) {
    const gl = this.gl, w = this.water, p = this.sim
    if (!w || this.simAt.length !== 2) return
    this.waterOwed = Math.min(this.waterOwed + seconds, WATER_TICK * 6)
    let first = true
    while (this.waterOwed >= WATER_TICK) {
      this.waterOwed -= WATER_TICK
      // a ring must not cross more than half a cell a step, so a tick is cut into as many steps as that takes
      const steps = Math.max(1, Math.ceil((w.speed * WATER_TICK) / (w.cell * 0.5))), dt = WATER_TICK / steps
      for (let i = 0; i < steps; i++) {
        const [from, to] = this.simAt
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo)
        gl.viewport(0, 0, w.nx, w.nz)
        gl.disable(gl.DEPTH_TEST)
        gl.disable(gl.BLEND)
        gl.useProgram(p)
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, from.tex); gl.uniform1i(this.u(p, 'uSim'), 0)
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.wet); gl.uniform1i(this.u(p, 'uWet'), 1)
        gl.uniform1f(this.u(p, 'uPull'), (w.speed * w.speed * dt) / (w.cell * w.cell))
        gl.uniform1f(this.u(p, 'uKeep'), Math.exp(-w.damping * dt))
        gl.uniform1f(this.u(p, 'uDt'), dt)
        // the surface comes back to its level, slowly, so what bodies press out does not add up
        gl.uniform1f(this.u(p, 'uSettle'), Math.exp(-0.15 * dt))
        const bs = bodies.slice(0, MAX_BODIES), ds = first && i === 0 ? drops.slice(0, MAX_DROPS) : []
        gl.uniform1i(this.u(p, 'uBodies'), bs.length)
        if (bs.length) gl.uniform4fv(this.u(p, 'uBody'), bs.flatMap((b) => [(b.x - w.x0) / w.cell, (b.z - w.z0) / w.cell, b.r / w.cell, b.over]))
        gl.uniform1i(this.u(p, 'uDrops'), ds.length)
        if (ds.length) gl.uniform4fv(this.u(p, 'uDrop'), ds.flatMap((d) => [(d.x - w.x0) / w.cell, (d.z - w.z0) / w.cell, d.r / w.cell, d.depth]))
        gl.bindVertexArray(null)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        this.simAt = [to, from]
      }
      first = false
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }

  /**
   * Reads what the last query on glass layer `k` (0: the second layer) found, if it has come back, and starts a new one
   * when none is waiting: true when a query was begun (end it after the draw).
   */
  private askLayer(k: number): boolean {
    const gl = this.gl, q = this.layerQuery[k]
    if (q) {
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return false
      this.layerHeld[k] = !!gl.getQueryParameter(q, gl.QUERY_RESULT)
    } else this.layerQuery[k] = gl.createQuery()
    const nq = this.layerQuery[k]
    if (!nq) return false
    gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, nq)
    return true
  }

  /** Takes a palette's grade as a cube 32 a side (grade.ts `gradeLut`); `Finish.grade` says how much of it is laid on. */
  setGrade(lut: Uint8Array) {
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_3D, this.grade)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 32, 32, 32, 0, gl.RGBA, gl.UNSIGNED_BYTE, lut)
  }

  private standA = new Float32Array(MAX_STAND_INS * 4)
  private standB = new Float32Array(MAX_STAND_INS * 4)
  private standCount = 0
  /** How many texels across the sun's shadow map is just now. */
  private sunSize = SHADOW_SIZE
  /** The sun's map as last drawn: what it was drawn for and the point it was laid about, and how many frames have read it. */
  private sunKept: { key: string; at: readonly number[] } | undefined
  private sunAge = 0

  /**
   * The moving things' stand-ins where they stand now (surfels.ts `fitStandIns`, posed): `count` capsules, each its two
   * ends and its radius as eight numbers (a, r, b, 0). Tested in the lamps' shadows beside the distance field.
   */
  setStandIns(capsules: Float32Array, count: number) {
    this.standCount = Math.min(count, MAX_STAND_INS)
    for (let i = 0; i < this.standCount; i++) {
      this.standA.set(capsules.subarray(i * 8, i * 8 + 4), i * 4)
      this.standB.set(capsules.subarray(i * 8 + 4, i * 8 + 8), i * 4)
    }
  }

  /** Takes the scene's distance field, or none: lamps then cast no shadows. */
  setField(f?: DistanceField) {
    const gl = this.gl
    this.hasField = f
    if (!f) return
    gl.bindTexture(gl.TEXTURE_3D, this.field)
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
    gl.texImage3D(gl.TEXTURE_3D, 0, gl.R8, f.size[0], f.size[1], f.size[2], 0, gl.RED, gl.UNSIGNED_BYTE, f.data)
  }

  /**
   * Takes the posed skeleton's skin matrices: sixteen floats a bone, by columns. `whole` is the same pose with nothing
   * taken away for the view's sake (a room's cut-away walls): the sun's depth map is drawn with it, so a wall the view
   * hides still keeps the sun out. Left out, the sun sees what the view sees.
   */
  /**
   * Loose things where they stand now (surfels.ts `looseSurfels`): `count` records at the front of `data`, which must be
   * whole rows of the table long (`LOOSE_ROW` surfels a row); `sent` are the rows that changed, from and to (all of them
   * when left out). A record on bone 1 is hidden.
   */
  setLoose(data: Float32Array, count: number, sent?: readonly (readonly [number, number])[]) {
    const gl = this.gl, room = Math.floor(data.length / (LOOSE_ROW * SURFEL_FLOATS))
    this.looseCount = count
    if (!count) return
    gl.bindTexture(gl.TEXTURE_2D, this.looseTable)
    // the table is made once for all the room there is and only the rows that changed are sent up: making it again
    // whenever the count crossed a row (snow lying deeper every frame) churned graphics memory until a phone dropped the context
    const whole = room !== this.looseRows
    if (whole) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, LOOSE_ROW * 4, room, 0, gl.RGBA, gl.FLOAT, null); this.looseRows = room }
    for (const [from, to] of whole || !sent ? [[0, Math.ceil(count / LOOSE_ROW)]] : sent) {
      if (to > from) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, from, LOOSE_ROW * 4, to - from, gl.RGBA, gl.FLOAT, data.subarray(from * LOOSE_ROW * SURFEL_FLOATS, to * LOOSE_ROW * SURFEL_FLOATS))
    }
  }

  setBones(matrix: Float32Array, count: number, whole?: Float32Array) {
    const gl = this.gl
    for (const [t, m] of [[this.bones, matrix], [this.bonesWhole, whole]] as const) {
      if (!m) continue
      gl.bindTexture(gl.TEXTURE_2D, t)
      if (count !== this.boneCount || (t === this.bonesWhole && !this.hasWhole)) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 4, count, 0, gl.RGBA, gl.FLOAT, m, 0)
      else gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 4, count, gl.RGBA, gl.FLOAT, m, 0)
    }
    this.boneCount = count
    this.hasWhole = !!whole
  }

  /**
   * The surfels drawn into whatever is bound, seen along `b` about `origin`: the solid ones, or the glass ones. Glass
   * `behind` the solid ones' depths is only what nothing solid hides, and with `peel` (a nearer layer's depths) only
   * what lies behind that layer; `sun` draws every glass surfel that faces the view, for the sun's own map of glass.
   * `whole` poses with nothing taken away for the view's sake.
   */
  private surfels(width: number, height: number, origin: readonly number[], b: Basis, unit: number, depth: number, reach: number, { behind, whole = false, peel, sun = false, paintCell = 0, persp = 0 }: { behind?: WebGLTexture; whole?: boolean; peel?: WebGLTexture; sun?: boolean; paintCell?: number; persp?: number } = {}) {
    const gl = this.gl, p = this.surfel
    gl.viewport(0, 0, width, height)
    gl.disable(gl.BLEND)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LESS)
    gl.depthMask(true)
    gl.clearDepth(1)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    const glass = !!behind || sun
    const first = glass ? this.solid : 0, n = glass ? this.count - this.solid : this.solid
    if (!n || !this.boneCount) return
    gl.useProgram(p)
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, behind ?? this.wet)
    gl.uniform1i(this.u(p, 'uSolid'), 2)
    gl.uniform1f(this.u(p, 'uGlass'), sun ? 2 : behind ? 1 : 0)
    gl.uniform1i(this.u(p, 'uFirst'), first)
    gl.activeTexture(gl.TEXTURE3)
    gl.bindTexture(gl.TEXTURE_2D, peel ?? this.wet)
    gl.uniform1i(this.u(p, 'uPeel'), 3)
    // a layer counts as behind the first when it is a few pixels' width further off
    gl.uniform1f(this.u(p, 'uPeelGap'), peel ? 3 * unit * depth * 0.5 : 0)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, whole && this.hasWhole ? this.bonesWhole : this.bones)
    gl.uniform1i(this.u(p, 'uBones'), 0)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, this.table)
    gl.uniform1i(this.u(p, 'uSurfels'), 1)
    gl.uniform1i(this.u(p, 'uPerRow'), this.perRow)
    gl.uniform1i(this.u(p, 'uSkinned'), this.skinned ? 1 : 0)
    gl.activeTexture(gl.TEXTURE5)
    gl.bindTexture(gl.TEXTURE_2D, this.skinTable)
    gl.uniform1i(this.u(p, 'uSkin'), 5)
    gl.activeTexture(gl.TEXTURE6)
    gl.bindTexture(gl.TEXTURE_2D, this.morphTable)
    gl.uniform1i(this.u(p, 'uMorph'), 6)
    gl.uniform1i(this.u(p, 'uMorphs'), this.skinned ? this.morphCount : 0)
    gl.uniform1i(this.u(p, 'uMorphRows'), this.morphRows)
    gl.uniform1fv(this.u(p, 'uMorphW'), this.morphW)
    gl.activeTexture(gl.TEXTURE4)
    gl.bindTexture(gl.TEXTURE_2D, this.paints)
    gl.uniform1i(this.u(p, 'uPaints'), 4)
    gl.uniform1f(this.u(p, 'uPaintCell'), this.hasPaints ? paintCell : 0)
    gl.uniform1f(this.u(p, 'uPaintFlat'), this.flat ? 1 : 0)
    gl.uniform1f(this.u(p, 'uStroke'), paintCell > 0 && this.stroke ? (this.stroke.kind === 'oil' ? 2 : 1) : 0)
    if (this.stroke) {
      gl.uniform2f(this.u(p, 'uStrokeSize'), Math.max(this.stroke.length * paintCell, 1e-6), Math.max(this.stroke.width * paintCell, 1e-6))
      gl.uniform1f(this.u(p, 'uStrokeVary'), this.stroke.vary)
      gl.uniform1f(this.u(p, 'uStrokeRidge'), this.stroke.kind === 'oil' ? this.stroke.ridges : 0)
    }
    gl.uniform1f(this.u(p, 'uMark'), paintCell > 0 ? this.mark.kind : 0)
    gl.uniform1f(this.u(p, 'uMarkSize'), Math.max(this.mark.size * paintCell, 1e-6))
    gl.uniform3fv(this.u(p, 'uRight'), b.right)
    gl.uniform3fv(this.u(p, 'uUp'), b.up)
    gl.uniform3fv(this.u(p, 'uFwd'), b.fwd)
    gl.uniform3fv(this.u(p, 'uOrigin'), origin)
    gl.uniform1f(this.u(p, 'uInvUnit'), 1 / unit)
    gl.uniform1f(this.u(p, 'uPersp'), persp)
    gl.uniform1f(this.u(p, 'uDepth'), depth)
    // glass discs reach a little further, so no gaps open between them on a curved wall
    gl.uniform1f(this.u(p, 'uReach'), glass ? reach * 1.3 : reach)
    gl.uniform1f(this.u(p, 'uSettle'), glass ? 0 : this.settle)
    gl.uniform2f(this.u(p, 'uThin'), this.thin[0], this.thin[1])
    gl.uniform2f(this.u(p, 'uHalf'), width / 2, height / 2)
    gl.bindVertexArray(this.vao)
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n)
    gl.bindVertexArray(null)
  }

  /**
   * Draws the art: `width` × `height` art pixels about `origin` (the world grid's pixel `cell`), an art pixel `unit` of
   * the world across. With `lighting` the view lights it; without, the surfels' own colors are the picture.
   */
  /** Marches a melt into the picture's buffers (bound already), its depth tested against the surfels'. */
  private drawMelt(m: PixelMelt, width: number, height: number, origin: Vec3, b: Basis, unit: number, depth: number, persp: number, paintCell: number) {
    const gl = this.gl
    const p = this.meltPass ??= program(gl, FULL_VERT, MELT_FRAG)
    gl.viewport(0, 0, width, height)
    gl.enable(gl.DEPTH_TEST)
    gl.depthFunc(gl.LESS)
    gl.depthMask(true)
    gl.disable(gl.BLEND)
    gl.useProgram(p)
    gl.uniform3fv(this.u(p, 'uRight'), b.right)
    gl.uniform3fv(this.u(p, 'uUp'), b.up)
    gl.uniform3fv(this.u(p, 'uFwd'), b.fwd)
    gl.uniform3fv(this.u(p, 'uOrigin'), origin)
    gl.uniform1f(this.u(p, 'uUnit'), unit)
    gl.uniform1f(this.u(p, 'uPersp'), persp)
    gl.uniform1f(this.u(p, 'uDepth'), depth)
    gl.uniform2f(this.u(p, 'uHalf'), width / 2, height / 2)
    gl.uniform3fv(this.u(p, 'uMeltAt'), m.at)
    gl.uniform3fv(this.u(p, 'uCool'), m.cool)
    gl.uniform3fv(this.u(p, 'uHot'), m.hot)
    gl.uniform1f(this.u(p, 'uMeltGlow'), m.glow)
    gl.uniform1f(this.u(p, 'uCore'), Math.max(1e-4, m.core))
    gl.uniform1f(this.u(p, 'uShine'), m.shine ?? 0.45)
    gl.uniform1f(this.u(p, 'uRim'), m.rim ?? 0.3)
    gl.uniform1f(this.u(p, 'uWobble'), m.wobble ?? MELT_WOBBLE)
    gl.uniform1f(this.u(p, 'uFlatPaint'), this.flat ? 1 : 0)
    gl.uniform1f(this.u(p, 'uMark'), paintCell > 0 ? this.mark.kind : 0)
    gl.uniform1f(this.u(p, 'uMarkSize'), Math.max(this.mark.size * paintCell, 1e-6))
    gl.uniform1f(this.u(p, 'uPart'), m.part ?? MAX_IDS - 1)
    const n = Math.min(MAX_MELT_SHAPES, m.count)
    this.meltShapes.set(m.shapes.subarray(0, n * MELT_FLOATS))
    gl.uniform4fv(this.u(p, 'uMelt'), this.meltShapes)
    gl.uniform1i(this.u(p, 'uMeltCount'), n)
    gl.uniform4f(this.u(p, 'uPool'), m.pool?.depth ?? 0, m.pool?.heat ?? 0, m.pool?.swell ?? 0, m.pool ? 1 : 0)
    gl.uniform1f(this.u(p, 'uPoolEdge'), m.pool?.edge ?? 0)
    const radii = new Float32Array(MELT_RADII)
    for (let i = 0; i < MELT_RADII; i++) radii[i] = m.container.radii[Math.min(i, m.container.radii.length - 1)] ?? 0
    gl.uniform1fv(this.u(p, 'uRadii'), radii)
    gl.uniform1f(this.u(p, 'uMeltHeight'), m.container.height)
    gl.uniform1f(this.u(p, 'uMeltInset'), m.container.inset)
    gl.uniform1f(this.u(p, 'uMeltTime'), m.time)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  draw(width: number, height: number, origin: Vec3, b: Basis, unit: number, f: Finish, cell: readonly [number, number] = [0, 0], lighting?: Lighting) {
    const gl = this.gl, p = this.light
    // (soft clouds over pixel art want a canvas the size of the screen, as a screen style does)
    const sc = f.screen, big = sc ? sc.scale : f.clouds ? Math.max(1, Math.round(f.clouds.scale)) : 1, across = width * big, down = height * big
    if (this.canvas.width !== across || this.canvas.height !== down) { this.canvas.width = across; this.canvas.height = down }
    this.sized(width, height)
    // everything lies within the cut's reach of the world's origin (and with perspective, the eye stands its distance back)
    const persp = f.persp ?? 0
    const far = this.reach * 1.5 + 1
    const depth = 1 / (far + Math.hypot(origin[0], origin[1], origin[2]) + (persp > 0 ? unit / persp : 0))
    const sun = sunBasis(lighting?.sun ?? [0, 1, 0]), sunSize = Math.max(256, Math.min(SHADOW_SIZE, Math.round(lighting?.sunSize ?? SHADOW_SIZE))), sunUnit = ((this.sunReach || this.reach) * 2.1) / sunSize, sunDepth = 1 / far
    // the sun's map about a point moved onto whole texels of its own, so its shadows stay put as that point moves
    let sunAt: readonly number[] = lighting?.sunAt ? onTexels(lighting.sunAt, sun, sunUnit) : [0, 0, 0]
    // a map kept from an earlier frame is read where it was laid; another sun, size or reach draws it afresh at once
    const sunKey = lighting ? `${lighting.sun.join()}|${sunSize}|${sunUnit}|${this.count}` : ''
    const kept = lighting && this.sunKept && this.sunKept.key === sunKey && this.sunAge++ % Math.max(1, Math.round(lighting.sunEvery ?? 1)) !== 0 ? this.sunKept : undefined
    // no sun at all (a hall lit by its lamps alone): its map would light nothing, so it is not drawn
    const sunless = !!lighting && !(lighting.sunColor[0] > 0 || lighting.sunColor[1] > 0 || lighting.sunColor[2] > 0)
    if (kept) sunAt = kept.at
    else if (sunless) this.sunKept = undefined
    else if (lighting) {
      this.sunKept = { key: sunKey, at: sunAt }
      this.sunAge = 1
      if (sunSize !== this.sunSize) {
        this.sunSize = sunSize
        gl.bindTexture(gl.TEXTURE_2D, this.shadow.depth)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, sunSize, sunSize, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadow.fbo)
      this.surfels(sunSize, sunSize, sunAt, sun, sunUnit, sunDepth, f.reach, { whole: true })
      // the glass as the sun sees it: the nearest pane on each of its rays, which colors the light that goes on through
      if (this.count > this.solid) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.sunGlass.fbo)
        this.surfels(GLASS_SHADOW_SIZE, GLASS_SHADOW_SIZE, sunAt, sun, sunUnit * (sunSize / GLASS_SHADOW_SIZE), sunDepth, f.reach, { whole: true, sun: true, paintCell: f.paint === false ? 0 : sunUnit * (sunSize / GLASS_SHADOW_SIZE) })
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.art.fbo)
    // paint is worked out a pixel at a time wherever the picture itself is drawn (the sun's maps need no paint, bar the glass's)
    const paintCell = f.paint === false ? 0 : unit
    this.flat = !!f.flat
    this.stroke = f.strokes
    this.mark = { kind: f.engraving ? ENGRAVINGS.indexOf(f.engraving.kind) + 1 : 0, size: f.engraving?.spacing ?? 4 }
    this.settle = f.settle ?? 0
    this.thin = f.thin ?? [0, 0]
    this.surfels(width, height, origin, b, unit, depth, f.reach, { paintCell, persp })
    this.settle = 0
    // a melt (melt.ts) is marched into the same buffers, behind what stands in front of it by the depth test
    if (f.melt && f.melt.count + (f.melt.pool ? 1 : 0) > 0) this.drawMelt(f.melt, width, height, origin, b, unit, depth, persp, paintCell)
    const glass = f.glass && this.count > this.solid ? f.glass : undefined
    // the layers of glass drawn this frame, nearest first: each the nearest glass behind the one before
    const layers = [this.pane]
    if (glass) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.pane.fbo)
      this.surfels(width, height, origin, b, unit, depth, f.reach, { behind: this.art.depth, paintCell, persp })
      const more = [this.pane2, this.pane3, this.pane4]
      for (let k = 0; k < more.length; k++) {
        // a layer past the second only while the one before it held glass when last asked
        if (k > 0 && !this.layerHeld[k - 1]) break
        gl.bindFramebuffer(gl.FRAMEBUFFER, more[k].fbo)
        const q = this.askLayer(k)
        this.surfels(width, height, origin, b, unit, depth, f.reach, { behind: this.art.depth, peel: layers[layers.length - 1].depth, paintCell, persp })
        if (q) gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE)
        layers.push(more[k])
      }
    }

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.lit!.fbo)
    gl.viewport(0, 0, width, height)
    gl.disable(gl.DEPTH_TEST)
    gl.depthMask(false)
    gl.useProgram(p)
    for (const [i, name, t] of [[0, 'uPaint', this.art.paint], [1, 'uFacing', this.art.facing], [2, 'uDepthMap', this.art.depth], [3, 'uShadow', this.shadow.depth], [4, 'uIds', this.art.ids]] as const) {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.uniform1i(this.u(p, name), i)
    }
    gl.uniform3fv(this.u(p, 'uRight'), b.right)
    gl.uniform3fv(this.u(p, 'uUp'), b.up)
    gl.uniform3fv(this.u(p, 'uFwd'), b.fwd)
    gl.uniform3fv(this.u(p, 'uOrigin'), origin)
    gl.uniform1f(this.u(p, 'uUnit'), unit)
    gl.uniform1f(this.u(p, 'uPersp'), persp)
    gl.uniform1f(this.u(p, 'uDepth'), depth)
    gl.uniform2f(this.u(p, 'uHalf'), width / 2, height / 2)
    gl.uniform3fv(this.u(p, 'uTop'), f.sky[0])
    gl.uniform3fv(this.u(p, 'uBottom'), f.sky[1])
    // whole pixels from the world's grid to this picture's corner (the picture's middle is the origin)
    const corner = [((cell[0] - Math.floor(width / 2)) % 4 + 4) % 4, ((cell[1] - Math.floor(height / 2)) % 4 + 4) % 4]
    gl.uniform2i(this.u(p, 'uCell'), corner[0], corner[1])
    const w = this.water, look = f.water
    gl.activeTexture(gl.TEXTURE6)
    gl.bindTexture(gl.TEXTURE_2D, this.simAt[0]?.tex ?? this.wet)
    gl.uniform1i(this.u(p, 'uSim'), 6)
    gl.activeTexture(gl.TEXTURE14)
    gl.bindTexture(gl.TEXTURE_2D, this.base)
    gl.uniform1i(this.u(p, 'uBase'), 14)
    gl.uniform1f(this.u(p, 'uHasBase'), this.hasBase ? 1 : 0)
    gl.uniform1f(this.u(p, 'uIced'), this.hasBase && this.iced ? 1 : 0)
    gl.uniform1f(this.u(p, 'uCaustics'), w && !w.molten && look && this.simAt.length ? look.caustics : 0)
    gl.uniform2f(this.u(p, 'uGlints'), w?.glints && this.simAt.length ? w.glints.strength : 0, w?.glints?.reach ?? 1)
    if (w) {
      gl.uniform4f(this.u(p, 'uWaterGrid'), w.x0, w.z0, w.cell, 0)
      gl.uniform2f(this.u(p, 'uWaterCells'), w.nx, w.nz)
      gl.uniform1f(this.u(p, 'uWaterLevel'), w.level)
      gl.uniform1f(this.u(p, 'uRipple'), w.ripple)
    }
    for (const [i, name, t] of [[7, 'uSunGlass', this.sunGlass.paint], [8, 'uSunGlassDepth', this.sunGlass.depth]] as const) {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.uniform1i(this.u(p, name), i)
    }
    gl.uniform1f(this.u(p, 'uGlassShade'), lighting && this.count > this.solid ? (f.glass?.shade ?? 1) : 0)
    gl.activeTexture(gl.TEXTURE9)
    gl.bindTexture(gl.TEXTURE_2D, this.paints)
    gl.uniform1i(this.u(p, 'uPaints'), 9)
    // the clouds of the moment, sent up here since their shadows fall on the scene (the march reads them later)
    const shady = f.clouds
    gl.activeTexture(gl.TEXTURE10)
    gl.bindTexture(gl.TEXTURE_2D, this.cloudCells)
    if (shady) {
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG8, shady.size, shady.size, 0, gl.RG, gl.UNSIGNED_BYTE, shady.cells)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR)
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE)
      gl.uniform4f(this.u(p, 'uCloudBox'), shady.at[0], shady.at[1], shady.half, shady.level)
    }
    gl.uniform1i(this.u(p, 'uCloudCells'), 10)
    gl.uniform3f(this.u(p, 'uCloudAt'), 0, shady ? shady.base + shady.thick * 0.15 : 0, shady && lighting ? (shady.shadow ?? 0.55) : 0)
    gl.uniform1f(this.u(p, 'uRamps'), this.hasPaints && lighting ? (lighting.ramps ?? 1) : 0)
    gl.uniform1f(this.u(p, 'uSteps'), lighting?.steps ?? 0)
    gl.uniform1f(this.u(p, 'uShafts'), lighting?.shafts ?? 0)
    gl.uniform1f(this.u(p, 'uMist'), lighting?.mist ?? 0)
    gl.uniform1f(this.u(p, 'uMistTop'), lighting?.mistTop ?? 0)
    const hz = lighting?.haze
    gl.uniform4f(this.u(p, 'uHaze'), hz?.color[0] ?? 0, hz?.color[1] ?? 0, hz?.color[2] ?? 0, hz && hz.to > hz.from ? 1 : 0)
    gl.uniform3f(this.u(p, 'uHazeRange'), hz?.from ?? 0, hz?.to ?? 1, hz?.at ?? 0)
    gl.uniform1i(this.u(p, 'uWindows'), this.windows.length)
    if (this.windows.length) {
      gl.uniform4fv(this.u(p, 'uWinAt'), this.windows.flatMap((x) => [x.at[0], x.at[1], x.at[2], x.facing === 'x' ? 1 : 0]))
      gl.uniform4fv(this.u(p, 'uWinHalf'), this.windows.flatMap((x) => [x.half[0], x.half[1], x.floor, x.seen]))
      gl.uniform3fv(this.u(p, 'uWinColor'), this.windows.flatMap((x) => [x.color[0], x.color[1], x.color[2]]))
    }
    gl.uniform1f(this.u(p, 'uAirReach'), this.reach)
    gl.uniform1f(this.u(p, 'uStepDither'), lighting?.stepDither ?? 0)
    gl.uniform1f(this.u(p, 'uShift'), lighting?.shift ?? 0)
    gl.uniform1f(this.u(p, 'uLive'), lighting ? 1 : 0)
    gl.activeTexture(gl.TEXTURE5)
    gl.bindTexture(gl.TEXTURE_3D, this.field)
    gl.uniform1i(this.u(p, 'uField'), 5)
    const fd = this.hasField, stand = this.standCount
    gl.uniform1f(this.u(p, 'uLampShadow'), (fd || stand) && lighting ? lighting.lampShadow : 0)
    gl.uniform1f(this.u(p, 'uCorners'), lighting?.corners ?? 0)
    if (fd) {
      gl.uniform3fv(this.u(p, 'uFieldMin'), fd.min)
      gl.uniform3f(this.u(p, 'uFieldSpan'), fd.size[0] * fd.cell, fd.size[1] * fd.cell, fd.size[2] * fd.cell)
      gl.uniform1f(this.u(p, 'uFieldReach'), fd.reach)
      gl.uniform1f(this.u(p, 'uFieldCell'), fd.cell)
      gl.uniform1f(this.u(p, 'uFieldSkin'), fd.skin ?? 0)
    } else {
      // no field: the stand-ins alone, measured in cells of a share of the scene's reach
      gl.uniform1f(this.u(p, 'uFieldReach'), 0)
      gl.uniform1f(this.u(p, 'uFieldCell'), this.reach / 64)
    }
    gl.uniform1i(this.u(p, 'uStandIns'), stand)
    if (stand) {
      gl.uniform4fv(this.u(p, 'uStandA'), this.standA)
      gl.uniform4fv(this.u(p, 'uStandB'), this.standB)
    }
    if (lighting) {
      gl.uniform3fv(this.u(p, 'uSunRight'), sun.right)
      gl.uniform3fv(this.u(p, 'uSunUp'), sun.up)
      gl.uniform3fv(this.u(p, 'uSunFwd'), sun.fwd)
      gl.uniform3fv(this.u(p, 'uSunAt'), sunAt)
      gl.uniform3fv(this.u(p, 'uSunWay'), norm(lighting.sun))
      gl.uniform3fv(this.u(p, 'uSunColor'), lighting.sunColor)
      gl.uniform3fv(this.u(p, 'uAmbient'), lighting.ambient)
      gl.uniform1f(this.u(p, 'uSunUnit'), sunUnit)
      gl.uniform1f(this.u(p, 'uSunDepth'), sunDepth)
      gl.uniform1f(this.u(p, 'uSunHalf'), sunSize / 2)
      gl.uniform1f(this.u(p, 'uShade'), lighting.shadow)
      gl.uniform1f(this.u(p, 'uGlow'), lighting.glow)
      const lamps = lighting.lamps.slice(0, MAX_LAMPS)
      gl.uniform1i(this.u(p, 'uLamps'), lamps.length)
      if (lamps.length) {
        gl.uniform4fv(this.u(p, 'uLampAt'), lamps.flatMap((l) => [l.position[0], l.position[1], l.position[2], Math.max(1e-3, l.range)]))
        gl.uniform3fv(this.u(p, 'uLampColor'), lamps.flatMap((l) => [l.color[0], l.color[1], l.color[2]]))
        gl.uniform4fv(this.u(p, 'uLampCone'), lamps.flatMap(coneWay))
        gl.uniform2fv(this.u(p, 'uLampBeam'), lamps.flatMap(coneBeam))
        gl.uniform1f(this.u(p, 'uLampAir'), lighting.lampAir ?? 1)
      }
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3)

    // The picture so far, drawn back and forth between two targets as each thing is laid over it
    let lit = this.lit!
    const other = () => (lit === this.lit ? this.wetLit! : this.lit!)
    // the glass on one side of the water's surface (0: there is no water), the far layer first and the near one over it
    const layGlass = (side: number) => {
      if (!glass) return
      for (const layer of [...layers].reverse()) {
        const gp = this.glassPass
        const to = other()
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo)
        gl.viewport(0, 0, width, height)
        gl.disable(gl.DEPTH_TEST)
        gl.useProgram(gp)
        for (const [i, name, t] of [[0, 'uLit', lit.tex], [1, 'uPaint', layer.paint], [2, 'uFacing', layer.facing], [3, 'uGlassDepth', layer.depth], [4, 'uDepthMap', this.art.depth], [5, 'uWet', this.wet], [6, 'uIds', layer.ids]] as const) {
          gl.activeTexture(gl.TEXTURE0 + i)
          gl.bindTexture(gl.TEXTURE_2D, t)
          gl.uniform1i(this.u(gp, name), i)
        }
        gl.uniform3fv(this.u(gp, 'uRight'), b.right)
        gl.uniform3fv(this.u(gp, 'uUp'), b.up)
        gl.uniform3fv(this.u(gp, 'uFwd'), b.fwd)
        gl.uniform3fv(this.u(gp, 'uOrigin'), origin)
        gl.uniform1f(this.u(gp, 'uUnit'), unit)
        gl.uniform1f(this.u(gp, 'uPersp'), persp)
        gl.uniform1f(this.u(gp, 'uDepth'), depth)
        gl.uniform2f(this.u(gp, 'uHalf'), width / 2, height / 2)
        gl.uniform3fv(this.u(gp, 'uTop'), f.sky[0])
        gl.uniform3fv(this.u(gp, 'uBottom'), f.sky[1])
        gl.uniform1f(this.u(gp, 'uBend'), glass.bend)
        // the lit edge is the near layer's: the far one's edges are mostly gaps between its discs seen from inside
        gl.uniform1f(this.u(gp, 'uRim'), layer === this.pane ? glass.rim : 0)
        gl.uniform1f(this.u(gp, 'uShine'), glass.shine)
        gl.uniform1f(this.u(gp, 'uTint'), glass.tint)
        // with no light of the view's own, the glass stands in an even light
        gl.uniform3fv(this.u(gp, 'uSunWay'), norm(lighting?.sun ?? [0, 1, 0]))
        gl.uniform3fv(this.u(gp, 'uSunColor'), lighting ? lighting.sunColor : [0, 0, 0])
        gl.uniform3fv(this.u(gp, 'uAmbient'), lighting ? lighting.ambient : [0.8, 0.8, 0.8])
        const lamps = lighting ? lighting.lamps.slice(0, MAX_LAMPS) : []
        gl.uniform1i(this.u(gp, 'uLamps'), lamps.length)
        if (lamps.length) {
          gl.uniform4fv(this.u(gp, 'uLampAt'), lamps.flatMap((l) => [l.position[0], l.position[1], l.position[2], Math.max(1e-3, l.range)]))
          gl.uniform3fv(this.u(gp, 'uLampColor'), lamps.flatMap((l) => [l.color[0], l.color[1], l.color[2]]))
          gl.uniform4fv(this.u(gp, 'uLampCone'), lamps.flatMap(coneWay))
          gl.uniform2fv(this.u(gp, 'uLampBeam'), lamps.flatMap(coneBeam))
        }
        gl.uniform1f(this.u(gp, 'uSide'), side)
        if (w) {
          gl.uniform4f(this.u(gp, 'uWaterGrid'), w.x0, w.z0, w.cell, 0)
          gl.uniform2f(this.u(gp, 'uWaterCells'), w.nx, w.nz)
          gl.uniform1f(this.u(gp, 'uWaterLevel'), w.level)
        }
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        lit = to
      }
    }
    // the aurora, behind everything: on the backdrop's pixels alone, before the water mirrors the sky
    const au = f.aurora
    if (au && au.out > 0.003) {
      const ap = this.auroraPass, n = au.bands * au.points
      if (this.auroraData.length !== n * 4) this.auroraData = new Float32Array(n * 4)
      for (let i = 0; i < n; i++) { this.auroraData[i * 4] = au.rows[i * 2]; this.auroraData[i * 4 + 1] = au.rows[i * 2 + 1] }
      gl.bindFramebuffer(gl.FRAMEBUFFER, lit.fbo)
      gl.viewport(0, 0, width, height)
      gl.disable(gl.DEPTH_TEST)
      gl.useProgram(ap)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.art.depth)
      gl.uniform1i(this.u(ap, 'uDepthMap'), 0)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, this.auroraRows)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, au.points, au.bands, 0, gl.RGBA, gl.FLOAT, this.auroraData)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      gl.uniform1i(this.u(ap, 'uRows'), 1)
      gl.uniform2f(this.u(ap, 'uSize'), width, height)
      gl.uniform1i(this.u(ap, 'uBands'), au.bands)
      gl.uniform1i(this.u(ap, 'uPoints'), au.points)
      gl.uniform1f(this.u(ap, 'uOut'), au.out)
      gl.uniform1f(this.u(ap, 'uTurn'), au.turn)
      gl.uniform1f(this.u(ap, 'uShare'), au.share)
      gl.uniform3fv(this.u(ap, 'uFoot'), au.colors[0])
      gl.uniform3fv(this.u(ap, 'uBody'), au.colors[1])
      gl.uniform3fv(this.u(ap, 'uCrown'), au.colors[2])
      // as light: what is there is only brightened
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.disable(gl.BLEND)
    }
    // meteors, on the backdrop as the aurora is
    const me = f.meteors
    if (me && me.count > 0 && me.out > 0.003) {
      const mp = this.meteorPass, n = Math.min(8, me.count), ends = new Float32Array(32), lights = new Float32Array(16)
      // a place round the sky is across the picture by how far it is from where the view faces
      const round = (d: number) => { d %= 1; return d > 0.5 ? d - 1 : d < -0.5 ? d + 1 : d }
      const across = (d: number) => (0.5 - d / 0.3) * width
      for (let i = 0; i < n; i++) {
        const o = i * 6
        // the far end of its train is placed from its head, not by itself: a meteor right behind the view had its two
        // ends put off opposite sides of the picture, a streak straight across it (Matt saw it, 2026-12-02)
        const head = round(me.streaks[o] - me.turn), tail = head + round(me.streaks[o + 2] - me.streaks[o])
        ends.set([across(head), me.streaks[o + 1] * height, across(tail), me.streaks[o + 3] * height], i * 4)
        lights.set([me.streaks[o + 4], me.streaks[o + 5]], i * 2)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, lit.fbo)
      gl.viewport(0, 0, width, height)
      gl.disable(gl.DEPTH_TEST)
      gl.useProgram(mp)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.art.depth)
      gl.uniform1i(this.u(mp, 'uDepthMap'), 0)
      gl.uniform1i(this.u(mp, 'uCount'), n)
      gl.uniform4fv(this.u(mp, 'uEnds'), ends)
      gl.uniform2fv(this.u(mp, 'uLit'), lights)
      gl.uniform1f(this.u(mp, 'uOut'), me.out)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.disable(gl.BLEND)
    }
    // the lines, on the scene itself: before the water and the glass, which are then seen over them
    const ln = f.lines
    const eg = f.engraving
    // (an engraving is made of the whole picture, water and glass and all, so there it comes after them)
    const drawInk = () => {
      if (!(eg || (ln && (ln.outline > 0 || ln.creases > 0 || ln.parts > 0 || ln.shadows > 0)))) return
      {
      const ip = this.ink, to = other()
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo)
      gl.viewport(0, 0, width, height)
      gl.disable(gl.DEPTH_TEST)
      gl.useProgram(ip)
      for (const [i, name, t] of [[0, 'uLit', lit.tex], [1, 'uPaint', this.art.paint], [2, 'uFacing', this.art.facing], [3, 'uIds', this.art.ids], [4, 'uDepthMap', this.art.depth]] as const) {
        gl.activeTexture(gl.TEXTURE0 + i)
        gl.bindTexture(gl.TEXTURE_2D, t)
        gl.uniform1i(this.u(ip, name), i)
      }
      gl.uniform1f(this.u(ip, 'uUnit'), unit)
      gl.uniform1f(this.u(ip, 'uPersp'), persp)
      gl.uniform1f(this.u(ip, 'uDepth'), depth)
      gl.uniform2f(this.u(ip, 'uHalf'), width / 2, height / 2)
      gl.uniform4f(this.u(ip, 'uStrength'), ln?.outline ?? 0, ln?.creases ?? 0, ln?.parts ?? 0, lighting ? ln?.shadows ?? 0 : 0)
      gl.uniform1f(this.u(ip, 'uCreaseCos'), Math.cos(((ln?.creaseAngle ?? 40) * Math.PI) / 180))
      // an engraving's lines are drawn in its own ink
      const pen = eg ? eg.ink : ln?.ink
      gl.uniform1f(this.u(ip, 'uOwn'), pen ? 0 : 1)
      gl.uniform3fv(this.u(ip, 'uInk'), pen ? pen.slice(0, 3) : [0, 0, 0])
      gl.uniform1f(this.u(ip, 'uEngrave'), eg ? ENGRAVINGS.indexOf(eg.kind) + 1 : 0)
      gl.uniform3fv(this.u(ip, 'uPen'), eg ? eg.ink.slice(0, 3) : [0, 0, 0])
      gl.uniform3fv(this.u(ip, 'uPaper'), eg ? eg.paper.slice(0, 3) : [1, 1, 1])
      gl.uniform1f(this.u(ip, 'uKeep'), eg?.color ?? 0)
      gl.uniform1f(this.u(ip, 'uWeight'), eg?.weight ?? 1)
      const hz = lighting?.haze
      gl.uniform1f(this.u(ip, 'uHazeOn'), hz && hz.to > hz.from ? 1 : 0)
      gl.uniform2f(this.u(ip, 'uHazeRange'), hz?.from ?? 0, hz?.to ?? 1)
      gl.uniform1f(this.u(ip, 'uHazeShift'), (origin[0] * b.fwd[0] + origin[1] * b.fwd[1] + origin[2] * b.fwd[2]) - (hz?.at ?? 0))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      lit = to
      }
    }
    if (!eg) drawInk()
    // cut paper's shadows and grain, over the lines
    const co = f.cutout
    if (co && (co.strength > 0 || co.grain > 0)) {
      const cp = this.cut, to = other(), a = (co.from * Math.PI) / 180
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo)
      gl.viewport(0, 0, width, height)
      gl.disable(gl.DEPTH_TEST)
      gl.useProgram(cp)
      for (const [i, name, t] of [[0, 'uLit', lit.tex], [1, 'uDepthMap', this.art.depth]] as const) {
        gl.activeTexture(gl.TEXTURE0 + i)
        gl.bindTexture(gl.TEXTURE_2D, t)
        gl.uniform1i(this.u(cp, name), i)
      }
      gl.uniform2f(this.u(cp, 'uWay'), Math.cos(a), Math.sin(a))
      gl.uniform2f(this.u(cp, 'uHalf'), width / 2, height / 2)
      gl.uniform1f(this.u(cp, 'uReach'), co.strength > 0 ? co.shadow : 0)
      gl.uniform1f(this.u(cp, 'uSoft'), co.soft)
      gl.uniform1f(this.u(cp, 'uStrength'), co.strength)
      gl.uniform1f(this.u(cp, 'uGrain'), co.grain)
      gl.uniform1f(this.u(cp, 'uUnit'), unit)
      gl.uniform1f(this.u(cp, 'uPersp'), persp)
      gl.uniform1f(this.u(cp, 'uDepth'), depth)
      gl.uniform2i(this.u(cp, 'uCell'), corner[0], corner[1])
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      lit = to
    }
    const wet = !!(w && look)
    if (wet) layGlass(-1)
    // the water, over the lit picture
    if (w && look) {
      const wp = this.waterPass
      const to = other()
      gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo)
      gl.useProgram(wp)
      for (const [i, name, t] of [[0, 'uLit', lit.tex], [1, 'uDepthMap', this.art.depth], [2, 'uSim', this.simAt[0]?.tex ?? this.wet], [3, 'uWet', this.wet], [7, 'uBase', this.base]] as const) {
        gl.activeTexture(gl.TEXTURE0 + i)
        gl.bindTexture(gl.TEXTURE_2D, t)
        gl.uniform1i(this.u(wp, name), i)
      }
      gl.uniform3fv(this.u(wp, 'uRight'), b.right)
      gl.uniform3fv(this.u(wp, 'uUp'), b.up)
      gl.uniform3fv(this.u(wp, 'uFwd'), b.fwd)
      gl.uniform3fv(this.u(wp, 'uOrigin'), origin)
      gl.uniform1f(this.u(wp, 'uUnit'), unit)
      gl.uniform1f(this.u(wp, 'uPersp'), persp)
      gl.uniform1f(this.u(wp, 'uDepth'), depth)
      gl.uniform2f(this.u(wp, 'uHalf'), width / 2, height / 2)
      gl.uniform4f(this.u(wp, 'uWaterGrid'), w.x0, w.z0, w.cell, 0)
      gl.uniform2f(this.u(wp, 'uWaterCells'), w.nx, w.nz)
      gl.uniform1f(this.u(wp, 'uWaterLevel'), w.level)
      gl.uniform1f(this.u(wp, 'uWaterFloor'), w.floor)
      // with no waves to draw the surface is flat whatever the texture bound in their place holds
      gl.uniform1f(this.u(wp, 'uRipple'), this.simAt.length ? w.ripple : 1e-6)
      gl.uniform1f(this.u(wp, 'uRefract'), look.refract)
      gl.uniform1f(this.u(wp, 'uMurk'), look.murk)
      // a scene's water may say for itself how it mirrors and where its shore foam lies (a puddle: more, further, none)
      gl.uniform1f(this.u(wp, 'uMirror'), look.mirror * (w.mirror?.strength ?? 1))
      gl.uniform1f(this.u(wp, 'uMirrorReach'), w.mirror?.reach ?? 1)
      gl.uniform1f(this.u(wp, 'uFoam'), w.shore ?? look.foam)
      gl.uniform1f(this.u(wp, 'uHasBase'), this.hasBase ? 1 : 0)
      gl.uniform1f(this.u(wp, 'uIced'), this.hasBase && this.iced && !w.molten ? 1 : 0)
      gl.uniform3fv(this.u(wp, 'uLightAll'), lighting ? [lighting.ambient[0] + lighting.sunColor[0] * 0.6, lighting.ambient[1] + lighting.sunColor[1] * 0.6, lighting.ambient[2] + lighting.sunColor[2] * 0.6] : [1, 1, 1])
      gl.uniform3fv(this.u(wp, 'uBody'), w.body)
      gl.uniform3fv(this.u(wp, 'uSkyUp'), w.sky)
      gl.uniform3fv(this.u(wp, 'uSkyLow'), w.horizon)
      gl.uniform3fv(this.u(wp, 'uSunWay'), norm(lighting?.sun ?? [0, 1, 0]))
      gl.uniform3fv(this.u(wp, 'uSunColor'), lighting ? lighting.sunColor : [0, 0, 0])
      const mo = w.molten
      gl.uniform1i(this.u(wp, 'uMolten'), mo ? (mo.kind === 'lava' ? 1 : 2) : 0)
      if (mo) {
        gl.uniform3fv(this.u(wp, 'uRamp'), mo.ramp.flat())
        gl.uniform1f(this.u(wp, 'uMoltenGlow'), mo.glow)
        gl.uniform1f(this.u(wp, 'uFull'), mo.full)
        gl.uniform1f(this.u(wp, 'uGlow'), lighting ? lighting.glow : 1)
        gl.uniform3fv(this.u(wp, 'uAmbient'), lighting ? lighting.ambient : [1, 1, 1])
        // with no light of the view's own the pool stands in an even light, as glass does
        if (!lighting) gl.uniform3fv(this.u(wp, 'uSunColor'), [0, 0, 0])
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      lit = to
    }

    layGlass(wet ? 1 : 0)

    // loose things (fires, clouds, snow lying, the moon and stars), over the lit picture where the scene does not hide them
    if (this.looseCount) {
      const lp = this.loose
      gl.bindFramebuffer(gl.FRAMEBUFFER, lit.fbo)
      gl.viewport(0, 0, width, height)
      gl.useProgram(lp)
      gl.disable(gl.DEPTH_TEST)
      gl.enable(gl.BLEND)
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      for (const [i, name, t] of [[0, 'uBones', this.still], [1, 'uSurfels', this.looseTable], [2, 'uSolid', this.art.depth]] as const) {
        gl.activeTexture(gl.TEXTURE0 + i)
        gl.bindTexture(gl.TEXTURE_2D, t)
        gl.uniform1i(this.u(lp, name), i)
      }
      gl.uniform1i(this.u(lp, 'uPerRow'), LOOSE_ROW)
      gl.uniform1i(this.u(lp, 'uFirst'), 0)
      gl.uniform1f(this.u(lp, 'uGlass'), 0)
      gl.uniform3fv(this.u(lp, 'uRight'), b.right)
      gl.uniform3fv(this.u(lp, 'uUp'), b.up)
      gl.uniform3fv(this.u(lp, 'uFwd'), b.fwd)
      gl.uniform3fv(this.u(lp, 'uOrigin'), origin)
      gl.uniform1f(this.u(lp, 'uInvUnit'), 1 / unit)
      gl.uniform1f(this.u(lp, 'uPersp'), persp)
      gl.uniform1f(this.u(lp, 'uDepth'), depth)
      gl.uniform1f(this.u(lp, 'uReach'), f.reach)
      gl.uniform2f(this.u(lp, 'uHalf'), width / 2, height / 2)
      // what does not glow is as bright as the light of the moment leaves it
      gl.uniform3fv(this.u(lp, 'uTint'), lighting ? [0, 1, 2].map((k) => Math.min(1, Math.max(0, lighting.ambient[k] + 0.5 * lighting.sunColor[k])) ** (1 / 2.2)) : [1, 1, 1])
      gl.uniform1f(this.u(lp, 'uGlowGain'), 1.2)
      gl.bindVertexArray(this.vao)
      // the colors, then how much each pixel glows, which the halo is made from
      gl.colorMask(true, true, true, false)
      gl.uniform1f(this.u(lp, 'uOnlyGlow'), 0)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.looseCount)
      gl.colorMask(false, false, false, true)
      gl.uniform1f(this.u(lp, 'uOnlyGlow'), 1)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.looseCount)
      gl.colorMask(true, true, true, true)
      gl.bindVertexArray(null)
      gl.disable(gl.BLEND)
    }
    // the clouds over the scene, marched into a picture of their own (laid over the finished one at the end)
    const sky = f.clouds
    if (sky) {
      const cp = this.cloudPass
      if (!this.cloudAt || this.cloudAt.width !== width || this.cloudAt.height !== height) {
        if (this.cloudAt) { gl.deleteTexture(this.cloudAt.color); gl.deleteTexture(this.cloudAt.where); gl.deleteFramebuffer(this.cloudAt.fbo) }
        const fbo = gl.createFramebuffer()!, made = [0, 1].map((k) => {
          const tex = gl.createTexture()!
          gl.bindTexture(gl.TEXTURE_2D, tex)
          for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR)
          for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE)
          gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + k, gl.TEXTURE_2D, tex, 0)
          return tex
        })
        this.cloudAt = { fbo, color: made[0], where: made[1], width, height }
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.cloudAt.fbo)
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
      gl.viewport(0, 0, width, height)
      gl.disable(gl.DEPTH_TEST)
      gl.disable(gl.BLEND)
      gl.useProgram(cp)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.cloudCells)
      gl.uniform1i(this.u(cp, 'uCells'), 0)
      gl.uniform3fv(this.u(cp, 'uRight'), b.right)
      gl.uniform3fv(this.u(cp, 'uUp'), b.up)
      gl.uniform3fv(this.u(cp, 'uFwd'), b.fwd)
      gl.uniform3fv(this.u(cp, 'uOrigin'), origin)
      gl.uniform1f(this.u(cp, 'uUnit'), unit)
      gl.uniform1f(this.u(cp, 'uPersp'), persp)
      gl.uniform2f(this.u(cp, 'uHalf'), width / 2, height / 2)
      gl.uniform4f(this.u(cp, 'uBox'), sky.at[0], sky.at[1], sky.half, 0)
      gl.uniform1f(this.u(cp, 'uLevel'), sky.level)
      gl.uniform1f(this.u(cp, 'uBase'), sky.base)
      gl.uniform1f(this.u(cp, 'uThick'), sky.thick)
      gl.uniform1f(this.u(cp, 'uShare'), sky.share)
      gl.uniform3f(this.u(cp, 'uFlash'), sky.flash?.at[0] ?? 0, sky.flash?.at[1] ?? 0, sky.flash?.much ?? 0)
      // as bright as the light of the moment leaves them, as the loose things are
      const dim = lighting ? [0, 1, 2].map((k) => Math.min(1, Math.max(0, (lighting.ambient[k] + 0.5 * lighting.sunColor[k]) * 1.6)) ** (1 / 2.2)) : [1, 1, 1]
      gl.uniform3fv(this.u(cp, 'uUnder'), sky.under.map((v, k) => v * dim[k]))
      gl.uniform3fv(this.u(cp, 'uTop'), sky.top.map((v, k) => v * dim[k]))
      gl.uniform3fv(this.u(cp, 'uSunWay'), norm(lighting?.sun ?? [0.3, 1, 0.2]))
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.drawBuffers([gl.COLOR_ATTACHMENT0])
    }
    // an engraving is made of the whole picture, so its ink comes after the water, the glass and the loose things
    if (eg) drawInk()

    // what falls, simulated: over the lit picture, the water and the clouds, where the scene is not in front
    const fl = f.falling
    if (fl && fl.count > 0) {
      const fp = this.fell, high = Math.ceil(fl.count / 128)
      if (this.fellData.length < high * 128 * 8) this.fellData = new Float32Array(high * 128 * 8)
      this.fellData.set(fl.rows.subarray(0, fl.count * 8))
      gl.bindFramebuffer(gl.FRAMEBUFFER, lit.fbo)
      gl.viewport(0, 0, width, height)
      gl.disable(gl.DEPTH_TEST)
      gl.useProgram(fp)
      gl.enable(gl.BLEND)
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.art.depth)
      gl.uniform1i(this.u(fp, 'uDepthMap'), 0)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, this.fellRows)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 256, high, 0, gl.RGBA, gl.FLOAT, this.fellData.subarray(0, high * 128 * 8))
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST)
      gl.uniform1i(this.u(fp, 'uRows'), 1)
      gl.uniform3fv(this.u(fp, 'uRight'), b.right)
      gl.uniform3fv(this.u(fp, 'uUp'), b.up)
      gl.uniform3fv(this.u(fp, 'uFwd'), b.fwd)
      gl.uniform3fv(this.u(fp, 'uOrigin'), origin)
      gl.uniform1f(this.u(fp, 'uInvUnit'), 1 / unit)
      gl.uniform1f(this.u(fp, 'uPersp'), persp)
      gl.uniform1f(this.u(fp, 'uDepth'), depth)
      gl.uniform2f(this.u(fp, 'uHalf'), width / 2, height / 2)
      gl.uniform3fv(this.u(fp, 'uDim'), lighting ? [0, 1, 2].map((k) => Math.min(1, Math.max(0, (lighting.ambient[k] + 0.5 * lighting.sunColor[k]) * 1.6)) ** (1 / 2.2)) : [1, 1, 1])
      gl.bindVertexArray(this.quad)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, fl.count)
      gl.bindVertexArray(null)
      gl.disable(gl.BLEND)
    }
    // what falls, over the lit picture and the water
    if (f.fall && f.fall.count > 0) {
      const fp = this.fall, fd = this.hasField
      // over the scene's own box where it is known, else its ball
      const min = fd ? fd.min : [-this.reach, -this.reach * 0.3, -this.reach], span = fd ? [fd.size[0] * fd.cell, fd.size[1] * fd.cell * 1.3, fd.size[2] * fd.cell] : [this.reach * 2, this.reach * 1.6, this.reach * 2]
      gl.bindFramebuffer(gl.FRAMEBUFFER, lit.fbo)
      gl.viewport(0, 0, width, height)
      gl.useProgram(fp)
      gl.enable(gl.BLEND)
      // the picture's fourth number is how much a pixel glows: what falls leaves it be
      gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, this.art.depth)
      gl.uniform1i(this.u(fp, 'uDepthMap'), 0)
      gl.uniform3fv(this.u(fp, 'uRight'), b.right)
      gl.uniform3fv(this.u(fp, 'uUp'), b.up)
      gl.uniform3fv(this.u(fp, 'uFwd'), b.fwd)
      gl.uniform3fv(this.u(fp, 'uOrigin'), origin)
      gl.uniform3fv(this.u(fp, 'uBoxMin'), min)
      gl.uniform3fv(this.u(fp, 'uBoxSpan'), span)
      gl.uniform1f(this.u(fp, 'uInvUnit'), 1 / unit)
      gl.uniform1f(this.u(fp, 'uPersp'), persp)
      gl.uniform1f(this.u(fp, 'uDepth'), depth)
      gl.uniform2f(this.u(fp, 'uHalf'), width / 2, height / 2)
      gl.uniform2fv(this.u(fp, 'uWind'), f.fall.wind)
      gl.uniform1f(this.u(fp, 'uTime'), f.fall.time)
      gl.uniform1f(this.u(fp, 'uSnow'), f.fall.kind === 'snow' ? 1 : 0)
      gl.uniform4fv(this.u(fp, 'uTint'), f.fall.kind === 'snow' ? [0.97, 0.98, 1, 0.92] : [0.78, 0.85, 0.93, 0.5])
      gl.bindVertexArray(this.quad)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, Math.round(f.fall.count))
      gl.bindVertexArray(null)
      gl.disable(gl.BLEND)
    }

    // the halo: what glows, blurred across then up at a half of the art's size, and again at a quarter for its reach
    const haloOn = (f.halo ?? 0) > 0
    // the halo's smaller pictures are laid on the world's grid of pixels, not the screen's: a half-size texel gathers the
    // two by two pixels whose places in the world are even and odd, and a quarter-size one two by two of those, so the
    // glow holds still as the view slides (laid on the screen it changed a few pixels in a thousand at every odd step)
    const mod = (v: number, m: number) => ((Math.round(v) % m) + m) % m
    const haloS = [mod(cell[0], 2), mod(cell[1], 2)], haloT = [mod((Math.round(cell[0]) - haloS[0]) / 2, 2), mod((Math.round(cell[1]) - haloS[1]) / 2, 2)]
    if (haloOn) {
      const b = this.blur
      gl.useProgram(b)
      gl.activeTexture(gl.TEXTURE0)
      gl.uniform1i(this.u(b, 'uSrc'), 0)
      const pass = (from: Target, to: Target, across: boolean, glowOnly: boolean, shift: readonly number[] = [0, 0]) => {
        gl.bindFramebuffer(gl.FRAMEBUFFER, to.fbo)
        gl.viewport(0, 0, to.width, to.height)
        gl.bindTexture(gl.TEXTURE_2D, from.tex)
        gl.uniform2f(this.u(b, 'uInv'), 1 / to.width, 1 / to.height)
        gl.uniform2f(this.u(b, 'uWay'), across ? 1 / to.width : 0, across ? 0 : 1 / to.height)
        gl.uniform1f(this.u(b, 'uGlowOnly'), glowOnly ? 1 : 0)
        gl.uniform2f(this.u(b, 'uShift'), -shift[0] / from.width, -shift[1] / from.height)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      }
      const [h0, h1, q0, q1] = this.halo
      pass(lit, h0, true, true, haloS); pass(h0, h1, false, false)
      pass(h1, q0, true, false, haloT); pass(q0, q1, false, false)
    }

    const l = this.last
    gl.bindFramebuffer(gl.FRAMEBUFFER, sc || sky ? this.shown!.fbo : null)
    gl.viewport(0, 0, width, height)
    gl.useProgram(l)
    for (const [i, name, t] of [[0, 'uLit', lit.tex], [1, 'uDepthMap', this.art.depth], [2, 'uHaloNear', this.halo[1].tex], [3, 'uHaloFar', this.halo[3].tex]] as const) {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.uniform1i(this.u(l, name), i)
    }
    gl.activeTexture(gl.TEXTURE4)
    gl.bindTexture(gl.TEXTURE_3D, this.grade)
    gl.uniform1i(this.u(l, 'uGrade'), 4)
    gl.uniform2f(this.u(l, 'uInv'), 1 / width, 1 / height)
    gl.uniform1f(this.u(l, 'uHalo'), haloOn ? f.halo! : 0)
    gl.uniform4f(this.u(l, 'uHaloAt'), haloS[0], haloS[1], haloT[0], haloT[1])
    gl.uniform1f(this.u(l, 'uGradeBy'), f.grade ?? 0)
    gl.uniform1f(this.u(l, 'uLevels'), f.levels)
    gl.uniform1f(this.u(l, 'uDither'), f.dither)
    gl.uniform2i(this.u(l, 'uCell'), corner[0], corner[1])
    gl.uniform1f(this.u(l, 'uKeepGlow'), sc ? 1 : 0)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (sky && this.cloudAt) {
      // the clouds over the finished picture: over the art itself under a screen style, which then draws them as it
      // draws everything; otherwise over the art copied to a canvas the size of the screen, where they stay smooth
      const over = (scale: number) => {
        const op = this.cloudOver
        gl.useProgram(op)
        for (const [i, name, t] of [[0, 'uClouds', this.cloudAt!.color], [1, 'uWhere', this.cloudAt!.where], [2, 'uDepthMap', this.art.depth]] as const) {
          gl.activeTexture(gl.TEXTURE0 + i)
          gl.bindTexture(gl.TEXTURE_2D, t)
          gl.uniform1i(this.u(op, name), i)
        }
        gl.uniform3fv(this.u(op, 'uRight'), b.right)
        gl.uniform3fv(this.u(op, 'uUp'), b.up)
        gl.uniform3fv(this.u(op, 'uFwd'), b.fwd)
        gl.uniform3fv(this.u(op, 'uOrigin'), origin)
        gl.uniform1f(this.u(op, 'uUnit'), unit)
        gl.uniform1f(this.u(op, 'uPersp'), persp)
        gl.uniform1f(this.u(op, 'uDepth'), depth)
        gl.uniform2f(this.u(op, 'uHalf'), width / 2, height / 2)
        gl.uniform1f(this.u(op, 'uBase'), sky.base)
        gl.uniform1f(this.u(op, 'uThick'), sky.thick)
        gl.uniform1f(this.u(op, 'uScale'), scale)
        gl.enable(gl.BLEND)
        // (a screen style reads how much a pixel glows from the art's fourth number: under cloud it glows less)
        gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, sc ? gl.ONE_MINUS_SRC_ALPHA : gl.ONE)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        // what falls nearer than the cloud it is seen against goes over it again (its rows went up for the frame already)
        const fl = f.falling
        if (fl && fl.count > 0) {
          const fo = this.fellOver
          gl.useProgram(fo)
          for (const [i, name, t] of [[0, 'uDepthMap', this.art.depth], [1, 'uRows', this.fellRows], [2, 'uClouds', this.cloudAt!.color], [3, 'uWhere', this.cloudAt!.where]] as const) {
            gl.activeTexture(gl.TEXTURE0 + i)
            gl.bindTexture(gl.TEXTURE_2D, t)
            gl.uniform1i(this.u(fo, name), i)
          }
          gl.uniform3fv(this.u(fo, 'uRight'), b.right)
          gl.uniform3fv(this.u(fo, 'uUp'), b.up)
          gl.uniform3fv(this.u(fo, 'uFwd'), b.fwd)
          gl.uniform3fv(this.u(fo, 'uOrigin'), origin)
          gl.uniform1f(this.u(fo, 'uInvUnit'), 1 / unit)
          gl.uniform1f(this.u(fo, 'uUnit'), unit)
          gl.uniform1f(this.u(fo, 'uPersp'), persp)
          gl.uniform1f(this.u(fo, 'uDepth'), depth)
          gl.uniform2f(this.u(fo, 'uHalf'), width / 2, height / 2)
          gl.uniform1f(this.u(fo, 'uBase'), sky.base)
          gl.uniform1f(this.u(fo, 'uThick'), sky.thick)
          gl.uniform1f(this.u(fo, 'uScale'), scale)
          gl.uniform3fv(this.u(fo, 'uDim'), lighting ? [0, 1, 2].map((k) => Math.min(1, Math.max(0, (lighting.ambient[k] + 0.5 * lighting.sunColor[k]) * 1.6)) ** (1 / 2.2)) : [1, 1, 1])
          gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE)
          gl.bindVertexArray(this.quad)
          gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, fl.count)
          gl.bindVertexArray(null)
        }
        gl.disable(gl.BLEND)
      }
      if (sc) over(1)
      else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null)
        gl.viewport(0, 0, across, down)
        gl.useProgram(this.copy)
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, this.shown!.tex)
        gl.uniform1i(this.u(this.copy, 'uArt'), 0)
        gl.uniform1f(this.u(this.copy, 'uScale'), big)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
        over(big)
      }
    }
    if (!sc) { this.leaveMark(); return }

    // a screen: one more pass, at the canvas's own size, that reads the finished art
    let sp = this.screens.get(sc.look.kind)
    if (!sp) this.screens.set(sc.look.kind, sp = program(gl, FULL_VERT, SCREEN_FRAG[sc.look.kind]))
    // the bytes it reads beside the art (a font, a sweater's chart), made again only when they would differ
    this.font ??= this.texture()
    const sd = screenData(sc.look, across, down, sc.ratio)
    if (sd && sd.key !== this.fontKey) {
      this.fontKey = sd.key
      gl.bindTexture(gl.TEXTURE_2D, this.font)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, sd.width, sd.height, 0, gl.RED, gl.UNSIGNED_BYTE, sd.make())
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.viewport(0, 0, across, down)
    gl.useProgram(sp)
    for (const [i, name, t] of [[0, 'uArt', this.shown!.tex], [1, 'uDepthMap', this.art.depth], [2, 'uIds', this.art.ids], [3, 'uData', this.font], [4, 'uFacing', this.art.facing], [5, 'uPane', this.pane.depth]] as const) {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, t)
      gl.uniform1i(this.u(sp, name), i)
    }
    const su = screenUniforms(sc.look)
    gl.uniform1f(this.u(sp, 'uHasPane'), glass ? 1 : 0)
    gl.uniform2f(this.u(sp, 'uSize'), across, down)
    gl.uniform1f(this.u(sp, 'uScale'), sc.scale)
    gl.uniform1f(this.u(sp, 'uRatio'), sc.ratio)
    gl.uniform1f(this.u(sp, 'uTime'), sc.time)
    gl.uniform4fv(this.u(sp, 'uA'), su.a)
    gl.uniform4fv(this.u(sp, 'uB'), su.b)
    gl.uniform3fv(this.u(sp, 'uC0'), su.c0)
    gl.uniform3fv(this.u(sp, 'uC1'), su.c1)
    gl.uniform1i(this.u(sp, 'uMode'), su.mode)
    const cs = new Float32Array(SCREEN_COLORS * 3), is = new Int32Array(SCREEN_INTS)
    su.colors?.forEach((c, i) => cs.set(c, i * 3))
    su.ints?.forEach((v, i) => { is[i] = v })
    gl.uniform3fv(this.u(sp, 'uColors[0]'), cs)
    gl.uniform1iv(this.u(sp, 'uInts[0]'), is)
    gl.uniform1i(this.u(sp, 'uColorCount'), su.colors?.length ?? 0)
    gl.uniform1i(this.u(sp, 'uIntCount'), su.ints?.length ?? 0)
    gl.uniform3fv(this.u(sp, 'uOrigin'), origin)
    gl.uniform3fv(this.u(sp, 'uRight'), b.right)
    gl.uniform3fv(this.u(sp, 'uUp'), b.up)
    gl.uniform3fv(this.u(sp, 'uFwd'), b.fwd)
    gl.uniform1f(this.u(sp, 'uUnit'), unit)
    gl.uniform1f(this.u(sp, 'uPersp'), persp)
    gl.uniform1f(this.u(sp, 'uDepth'), depth)
    gl.uniform1f(this.u(sp, 'uReach'), this.reach)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    this.leaveMark()
  }

  private leaveMark() {
    const gl = this.gl
    const m = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (m) this.marks.push({ sync: m, at: performance.now() })
    this.waited = 0
    gl.flush()
  }

  /** The canvas as it was last drawn (the art, or under a screen the art times its scale): RGBA bytes, rows from the bottom. */
  read(): Uint8Array {
    const gl = this.gl, out = new Uint8Array(this.canvas.width * this.canvas.height * 4)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.readPixels(0, 0, this.canvas.width, this.canvas.height, gl.RGBA, gl.UNSIGNED_BYTE, out)
    return out
  }

  /**
   * What has gone wrong on this device, if anything: the context lost, a buffer the graphics card will not draw into, or
   * an error it reported since the last call. A phone's card can refuse what a desktop's takes without a word, and the
   * picture is then black with nothing thrown.
   */
  problem(): string | undefined {
    const gl = this.gl
    if (gl.isContextLost()) return 'the graphics context was lost (the device may be short of graphics memory)'
    const named: [string, WebGLFramebuffer | undefined][] = [['picture', this.art.fbo], ['glass', this.pane.fbo], ['sun', this.shadow.fbo], ['sun through glass', this.sunGlass.fbo], ['lit picture', this.lit?.fbo], ['finished art', this.shown?.fbo], ['halo', this.halo[0]?.fbo]]
    for (const [name, fbo] of named) {
      if (!fbo) continue
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo)
      const st = gl.checkFramebufferStatus(gl.FRAMEBUFFER)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      if (st !== gl.FRAMEBUFFER_COMPLETE) return `this device cannot draw into the ${name} buffer (status 0x${st.toString(16)})`
    }
    const e = gl.getError()
    if (e !== gl.NO_ERROR) return `the graphics card reported error 0x${e.toString(16)}`
    return undefined
  }

  /**
   * Whether the graphics card can take another frame. A page can hand frames over faster than a phone's card draws
   * them, and each brings what it sent up with it; the backlog grows until the browser drops the context. So a mark is
   * left after each frame, and a new one is drawn only while fewer than `IN_FLIGHT` are unfinished. Waiting for every
   * frame cost a phone about every other frame: a mark is seldom signalled by the very next animation frame, even when
   * the card took half a frame's time. For how long it waits is pace.ts's `keepWaiting`: by the clock for a card that
   * has answered before, a few frames for one that never says.
   */
  caughtUp(): boolean {
    const gl = this.gl
    while (this.marks.length && gl.clientWaitSync(this.marks[0].sync, 0, 0) !== gl.TIMEOUT_EXPIRED) {
      const m = this.marks.shift()!
      gl.deleteSync(m.sync)
      this.answered = true
      const took = performance.now() - m.at
      this.lag = this.lag ? this.lag + (took - this.lag) * 0.3 : took
    }
    // a card far behind (a heavy scene on a phone) gets one frame at a time: two of its frames at once is twice the memory
    const room = this.lag > SLOW_FRAME ? 1 : IN_FLIGHT
    if (this.marks.length < room) { this.waited = 0; return true }
    if (keepWaiting(this.answered, ++this.waited, performance.now() - this.marks[0].at)) return false
    for (const m of this.marks) gl.deleteSync(m.sync)
    this.marks = []
    this.waited = 0
    return true
  }

  /** What draws here, as the browser names it. */
  get card(): string {
    const gl = this.gl, ext = gl.getExtension('WEBGL_debug_renderer_info')
    return String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
  }

  dispose() { this.gl.getExtension('WEBGL_lose_context')?.loseContext() }
}
