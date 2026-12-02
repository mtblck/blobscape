/**
 * The engine's camera's field of view, apart from orbit.ts so that what needs only the number (the weather's placing,
 * the pixel renderer's starting view) does not bring three.js with it. orbit.ts hands it on as `STAGE_FOV`.
 */

/** The vertical field of view of the engine's `Stage` camera, in degrees: a scene's own view (`CompiledScene.orbit`) is framed for it. */
export const STAGE_FOV = 40
