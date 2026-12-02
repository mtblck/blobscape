/**
 * The pixel renderer's public API: sharp pixel art from splats, drawn as hard surfels through a camera snapped to the
 * art's pixels and lit a pixel at a time.
 *
 * Public (this file): `cutPixelScene` makes a `PixelScene` from a scene's blobs (in a worker), `PixelStage` draws
 * it, and a page sets the view, the light (`PixelLight`), the finish (`PixelLook`) and a themed palette on the stage.
 * The camera's arithmetic is here too for pages that lay things over the picture.
 *
 * Private (the other files, imported by path inside the engine only): the surfel table and its packing (surfels.ts),
 * the passes and shaders (renderer.ts `SurfelView`), the grade's arithmetic (grade.ts). A `PixelScene`'s fields marked
 * internal are theirs, and are left out of the package's types. Features are added there and reach pages only as settings on the stage.
 *
 * In the package it is its own entry, `@blobscape/engine/pixel` (one file, no three.js), apart from the main entry
 * (`splat-engine/index.ts`): new in this release, and likely to change.
 */
export { PixelStage, DEFAULT_LIGHT, DEFAULT_LOOK, type PixelAurora, type PixelClouds, type PixelFalling, type PixelInfo, type PixelLight, type PixelLook, type PixelPlayer, type PixelView, type PixelWeather } from './stage.ts'
export { PIXEL_STYLES, pixelStyle, type PixelStyle } from './styles.ts'
export { pixelSettingStart, pixelStyleSettings, settingFromText, settingText, soundSetting, styleWith, type PixelSetting, type PixelSettingValue, type PixelStyleValues } from './styleSettings.ts'
export { cutPixelScene, pixelSceneBuffers, type PixelCutOptions, type PixelCutSource, type PixelScene } from './cut.ts'
export { joinPixelScenes, type JoinedScene } from './join.ts'
export { placePixelScene } from './place.ts'
export { basisOf, eyeOf, panned, pixelOf, snapped, turnStep, type Basis, type IsoView, type Vec3 } from './camera.ts'
export { ENGRAVINGS } from './renderer.ts'
export type { CutoutLook, EngravingLook, GlassLook, StrokeLook, Lamp, LineLook, WaterLook, WindowBeam } from './renderer.ts'
export type { Rgb } from './grade.ts'
export { SCREENS } from './screens.ts'
export type { StainedGlassScreen, AnaglyphScreen, BlueprintScreen, ChalkScreen, CrossStitchScreen, CrtScreen, LinoScreen, PencilScreen, RisoScreen, GlitchScreen, HalftoneScreen, KnitScreen, MosaicScreen, NeonScreen, ScreenLook, TextScreen, ThermalScreen, WashScreen } from './screens.ts'
export type { LooseActor } from './surfels.ts'
