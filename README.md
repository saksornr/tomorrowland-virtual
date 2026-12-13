# TMR Lands

An independent 3D festival island with a photo-based interpretation of the Consciencia MainStage at Tomorrowland Thailand 2026. The four other stages, island, acts, schedule and radio are original to this experience. The design is an approximation based on the [Thailand press photographs](https://press.thailand.tomorrowland.com/media/album/32d39b78-2562-47e8-a7a6-cf5155c94144). Exact construction dimensions, unseen surfaces, show-control files and calibrated camera data were unavailable.

## Run locally

The deployable directory is `dist`. The HTML, modules, fonts, art, geometry data and optional fallback images are served directly. No application build or runtime dependency installation is required. From the folder containing this README, run

```sh
python3 -m http.server 8586 --bind 127.0.0.1 --directory dist
```

Open [the island](http://127.0.0.1:8586/) or one of the MainStage views. JavaScript modules and the binary lighting and sculpture files require HTTP.

| View | Local link |
| --- | --- |
| Golden hour | [Front](http://127.0.0.1:8586/#mainstage/sunset) |
| Daylight at audience height | [Crowd](http://127.0.0.1:8586/#mainstage/daylight/crowd) |
| Gold fans and procession | [Wide](http://127.0.0.1:8586/#mainstage/sunset/wide) |
| Fireworks | [Midnight](http://127.0.0.1:8586/#mainstage/midnight) |
| Stage and island | [Aerial](http://127.0.0.1:8586/#mainstage/sunset/aerial) |

## Explore

- Drag to orbit, scroll or pinch to zoom. Shift-drag or use two fingers to pan. Select a venue on the map or switch from the venue menu. The address keeps the selected stage, lighting preset and camera.
- Use the arrow keys to orbit, W A S D to pan, + and − to zoom, and Home or 0 to reset. At a stage, keys 1 through 4 switch cameras. H hides the controls. Space toggles the radio, F requests full screen, and Escape closes a panel or leaves the stage.
- Start Island Radio to hear a different synthesized track for each venue. With Music sync and Motion enabled, the MainStage sunset show follows the arrangement and switches to blue during the drops. Midnight holds the blue show. The audio clock drives the cue sheet, including after seeking.
- Filter Lineup by day or venue and use the heart to save a set. My Plan marks overlapping picks. The planner and display preferences use this browser's local storage. Clearing site data removes them.
- Auto selects a graphics preset. Lite caches stationary color and depth, cuts the pixel budget and keeps a moving subset of the crowd. High and Ultra redraw the full scene. All modes select actor detail from the height in screen pixels and keep the same number of people in the scene. Motion can be disabled independently and defaults to the device's reduced-motion preference.
- WebGL 2 is required for free camera movement. A responsive gallery covers initial loading and browsers without WebGL, including context loss. A fresh page load retries the renderer. Stage switching, camera presets, lighting presets, radio and planner remain available in gallery mode.

## Ray tracing

Open Settings to change **Ray tracing**. It starts enabled and the browser remembers the selection. For the sharpest image, select Ultra. Auto can step down a level if the device repeatedly misses its frame budget. Lite caches the stationary part of the view until the camera or lighting changes. High and Ultra use a floating-point HDR pass where supported.

The renderer is hybrid. WebGL 2 rasterizes the primary surfaces, then shaders trace selected reflection, refraction and shadow rays through the scene. Water can reflect a boat outside the camera frame. Move around the Tidal stage to see the deck and equipment through the glass. The lighting of the MainStage stonework follows the show cues.

- `tracing.js` traverses a world-space grid for the island and a finer one for the concert bowl. Grid cells approximate distant geometry and its lighting. The audience and most moving rides are outside the live triangle pass.
- `precision.js` traces triangles for the MainStage canopy, Tidal deck and equipment, and seven boats. Each boat's transform follows the animation. The renderer reuses the acceleration structure when an instance moves.
- `tools/bounce.cpp` computes two diffuse bounces on the original static meshes. The separate LED contribution changes color with the show. These precomputed contributions stay active when live ray tracing is switched off.
- `lens.js` uses the depth buffer to add contact shadows and scatters the brightest lights before exposure. Devices without the required render targets keep the direct rendering path.
- The viewer streams the active ray grid and indirect lighting independently. Slow downloads update the current view when ready. Missing ray data leaves the camera and other lighting controls available.

## Scene

- `consciencia.js`, `reliefs.js`, `arena.js` and `production.js` build the masonry, seven sculptural volumes, canopy, trusses, festival floor, procession and stage hardware. The first three MainStage views use a larger audience bowl. The aerial view returns to the compact island.
- `model.js`, `geography.js`, `island.js`, `vegetation.js`, `rides.js` and `venues.js` generate the rest of the world. `lighting.js`, `effects.js`, `ocean.js` and `cache.js` handle shading, particles, water, sky and the optional static pass.
- `crowd.js` uses articulated instanced meshes with individual proportions, clothing, hair, arm poses, accessories and timing. The visible set is recomputed when the camera changes.
- `app.js`, `view.js`, `preview.js`, `controls.js`, `data.js`, `radio.js` and `schedule.js` contain navigation, preset lenses, user input, audio and planning. All normal assets load from the site itself. The About link opens the official photographs on request.

## Check or rebuild assets

Node 22.16 or newer can run the integrity checks directly. The released binaries and gallery are already generated.

```sh
node tools/check.mjs
```

For developers making changes, regenerate the relevant assets in this order.

1. After replacing either sculpture texture, regenerate the relief grids with `node tools/reliefs.cjs /path/to/onnx/model_quantized.onnx`. This optional offline step uses sharp 0.34, onnxruntime-node 1.20 and [Depth Anything V2 Small](https://huggingface.co/onnx-community/depth-anything-v2-small). The site only needs the finished grids.
2. After changing static scene geometry, run `node tools/bake.mjs 208` with a C++17 compiler named g++ and OpenMP available. The first pass covers the island and stage. The second computes visibility for the extended audience space. A per-mesh signature prevents a stale light field being applied to changed geometry.
3. Run `node tools/bounce.mjs 512` and `node tools/volumes.mjs` to generate the indirect lighting and the two ray grids. The first script uses the same compiler as the visibility pass. Run `node tools/bounce.mjs --test` to check emitter color, indirect light and occlusion against controlled scenes.
4. With the preview running, use `node tools/gallery.cjs` with Playwright Chromium and sharp available. Override the base URL with `FESTIVAL_URL` if needed. To regenerate a subset, pass names such as `tall`, `mainstage-blue-0` or `wide/island`. The fallback plates and four of the album covers are captured from the live scene.
5. Run `node tools/check.mjs` again and check the foreground, aerial and portrait views in a browser. The Sites manifest serves `dist` only.

## Credits

The reconstruction uses original meshes, generated texture artwork, and original Web Audio music. The full press photographs are external references. The local vendor directory includes Three.js r170 under the MIT license and Cinzel and DM Sans under the SIL Open Font License, with license texts beside the files.

