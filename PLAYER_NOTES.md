# Notes for CLAUDE.md: the scene player in the pixel entry (#531, first two items)

Suggested text, to fold into the bullet "The pixel renderer in the package" (and the "scene player" bullet):

- The pixel entry plays scenes (#531's first two items): `pixel/play.ts` (public, tested in `play.test.ts`) has
  `playableScene(doc, { time, lamps, tags })` (a description compiled and made a `PlayedScene`, with `source` for
  `cutPixelScene`, `sun` and `light` for the stage; with `time` it is set in that time of day as Diorama's `timed` does:
  `litFor`, the time's sky, at night what glows only to keep its color lit like the rest, `ambient` the time's light),
  `pixelPlayerFor(stage, scene, bones, { sky, weather, overhead, skyEffect, calm, offscreen, glow, steps })` (one
  `PixelPlayer` wired to one `ScenePlayer`: what DioramaNext's player effect did, moved into the engine; the new Diorama
  page now calls it), `ScenePlay` (keeps a `SkyEase`, `show(cut)`, `setSky`; makes the players again only when the
  weather comes or goes, overhead or the sky effect changes; keeps to the scene's `exposure`), `pixelView(orbit)` (a
  `PixelPlayer`'s view framed by the engine's own `STAGE_FOV`, so no page's field of view is needed), `backdropOf`,
  `sunAngles`. The entry also exports `ScenePlayer` and its types, `PlayedScene`, `PlayedWeather`, `SceneSkyEffect`,
  `underSky`, `SkyEase`, `skyState`, `isClear`, `WEATHERS`, `CLOUD_COVERS`, `WINDS`, `SKY_EFFECTS`, `TIMES`, `timeOf`
  (also in the main entry, so they are among the names in both).
- `STAGE_FOV`'s number lives in `splat-core/fov.ts` (three-free); orbit.ts declares `STAGE_FOV` from it, so the docs are
  unchanged. skyRecipes.ts imports it from fov.ts: through orbit.ts it pulled three.js into anything that used the
  weather, which would have put `import 'three'` into the pixel bundle. Anything the pixel entry reaches must not import
  orbit.ts at run time.
- `dist/pixel.js` went from 297 kB to 767 kB (about 89 to 232 kB gzipped): mostly the scene compiler (sceneDoc.ts), the
  cutter (voxel.ts), water, fire and weather, which the scene player needs. All of it is also in `dist/index.js`, so a
  page using both entries carries it twice (#531's third item).
