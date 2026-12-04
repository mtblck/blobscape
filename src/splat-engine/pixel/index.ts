/**
 * The pixel renderer's public API: sharp pixel art from splats, drawn as hard surfels through a camera snapped to the
 * art's pixels and lit a pixel at a time.
 *
 * Public (this file): `cutPixelScene` makes a `PixelScene` from a scene's blobs (in a worker), and `cutPixelCreature`
 * one from a rigged creature whose surfels bend with all four of their bones, stretch and take morphs; `PixelStage` draws
 * it, and a page sets the view, the light (`PixelLight`), the finish (`PixelStageLook`) and a themed palette on the stage.
 * The camera's arithmetic is here too for pages that lay things over the picture. A scene's water, fires, weather,
 * clouds, moon and stars and sky effects are worked out by the engine's `ScenePlayer`, also here: `playableScene` makes a
 * description ready to cut and play, and `ScenePlay` (or `pixelPlayerFor`, for a page that eases the sky itself) hands
 * all of it to a stage each frame.
 *
 * Private (the other files, imported by path inside the engine only): the surfel table and its packing (surfels.ts),
 * the passes and shaders (renderer.ts `SurfelView`), the grade's arithmetic (grade.ts). A `PixelScene`'s fields marked
 * internal are theirs, and are left out of the package's types. Features are added there and reach pages only as settings on the stage.
 *
 * In the package it is its own entry, `@blobscape/engine/pixel` (no three.js; the code it shares with the main entry is built into shared chunks), apart from the main entry
 * (`splat-engine/index.ts`): new in this release, and likely to change.
 */
export { PixelStage, DEFAULT_PIXEL_LIGHT, DEFAULT_PIXEL_LOOK, type PixelAurora, type PixelClouds, type PixelFalling, type PixelInfo, type PixelLight, type PixelStageLook, type PixelPlayer, type PixelView, type PixelWeather } from './stage.ts'
export { PIXEL_STYLES, pixelStyle, type PixelStyle } from './styles.ts'
export { pixelSettingStart, pixelStyleSettings, settingFromText, settingText, soundSetting, styleWith, type PixelSetting, type PixelSettingValue, type PixelStyleValues } from './styleSettings.ts'
export { cutPixelScene, pixelSceneBuffers, withPixelWater, type PixelCutOptions, type PixelCutSource, type PixelPond, type PixelScene } from './cut.ts'
export { BAKED_MAGIC, inMortonOrder, packPixelScene, roundedCut, unpackPixelScene } from './bake.ts'
export { cutPixelCreature, morphTargetWeights, MAX_PIXEL_MORPH_TARGETS, type PixelCreature, type PixelCreatureOptions, type PixelFace, type PixelFloor } from './creature.ts'
export { joinPixelScenes, type JoinedScene } from './join.ts'
export { MAX_MELT_SHAPES, MELT_FLOATS, MELT_RADII, MELT_WOBBLE, meltDistance, meltRadius, type PixelMelt } from './melt.ts'
export { placePixelScene } from './place.ts'
export { basisOf, eyeOf, panned, perspectiveOf, pixelOf, projectView, sightOf, snapped, turnStep, unprojectView, type Basis, type IsoView, type Perspective, type Vec3 } from './camera.ts'
export { ENGRAVINGS } from './renderer.ts'
export type { PixelCutoutLook, EngravingLook, PixelGlassLook, StrokeLook, PixelLamp, LineLook, PixelWaterLook, WindowBeam } from './renderer.ts'
export type { Rgb } from '../../splat-core/pixel.ts'
export { SCREENS } from './screens.ts'
export type { StainedGlassScreen, AnaglyphScreen, BlueprintScreen, ChalkScreen, CrossStitchScreen, CrtScreen, LinoScreen, PencilScreen, RisoScreen, GlitchScreen, HalftoneScreen, KnitScreen, MosaicScreen, NeonScreen, ScreenLook, TextScreen, ThermalScreen, WashScreen } from './screens.ts'
export type { LooseActor } from './surfels.ts'
// playing a scene with its water, fires, weather and sky effects (the engine's scene player, and what hands it to a stage)
export { ScenePlay, backdropOf, pixelPlayerFor, pixelView, playableScene, sunAngles, type EasedSky, type PixelPlayOptions, type PixelPlaying, type PlayableOptions, type PlayableScene, type ScenePlayOptions, type ScenePlaySky } from './play.ts'
export { ScenePlayer, type PlayerFrame, type PlayerHost, type PlayerOptions, type PlayerSteps, type StepFacts } from '../scenePlayer.ts'
export { PlayedWeather, SceneSkyEffect, underSky, type PlayedScene } from '../playedScene.ts'
export { CLOUD_COVERS, SkyEase, WEATHERS, WINDS, isClear, skyState, type CloudId, type SkyState, type WeatherId, type WindId } from '../skyRecipes.ts'
export { SKY_EFFECTS, type SkyEffectId } from '../skyEffects.ts'
export { TIMES, timeOf, type TimeId, type TimeOfDay } from '../timeOfDay.ts'

// Names this entry had in 0.7.0 that the main entry uses for other things, kept for one release under the old name.
import type { PixelCutoutLook, PixelGlassLook, PixelLamp, PixelWaterLook } from './renderer.ts'
import { DEFAULT_PIXEL_LIGHT, DEFAULT_PIXEL_LOOK, type PixelStageLook } from './stage.ts'
/** Old name of `PixelStageLook`, kept for one release: the main entry's `PixelLook` is the blob stage's pixel pass, another thing. @deprecated Use `PixelStageLook`. */
export type PixelLook = PixelStageLook
/** Old name of `DEFAULT_PIXEL_LIGHT`, kept for one release: the main entry's `DEFAULT_LIGHT` is the cutter's baked light. @deprecated Use `DEFAULT_PIXEL_LIGHT`. */
export const DEFAULT_LIGHT = DEFAULT_PIXEL_LIGHT
/** Old name of `DEFAULT_PIXEL_LOOK`, kept for one release, renamed with `PixelStageLook`. @deprecated Use `DEFAULT_PIXEL_LOOK`. */
export const DEFAULT_LOOK = DEFAULT_PIXEL_LOOK
/** Old name of `PixelLamp`, kept for one release: the main entry's `Lamp` is a lamp whose shadows the cutter bakes. @deprecated Use `PixelLamp`. */
export type Lamp = PixelLamp
/** Old name of `PixelWaterLook`, kept for one release: the main entry's `WaterLook` is how the blob stage colors a water surface. @deprecated Use `PixelWaterLook`. */
export type WaterLook = PixelWaterLook
/** Old name of `PixelGlassLook`, kept for one release: the main entry's `GlassLook` is the stained glass look. @deprecated Use `PixelGlassLook`. */
export type GlassLook = PixelGlassLook
/** Old name of `PixelCutoutLook`, kept for one release: the main entry's `CutoutLook` is the paper cutout filter. @deprecated Use `PixelCutoutLook`. */
export type CutoutLook = PixelCutoutLook
