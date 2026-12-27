# WebGPU renderer

The game has two backends that share every mesh, texture and shader. `gpu/device.js` implements the part of three.js's `WebGLRenderer` that the game uses. `gpu/glsl.js` translates the GLSL in each `T.ShaderMaterial` into WGSL when the material is first drawn. A browser without WebGPU uses WebGL 2 as before.

`?renderer=webgpu` or `?renderer=webgl` forces a backend.

## Sprint 4 · Browser fault checks

Run `node tools/tests/tidal.mjs --browser` with Playwright available to `tools/browser.mjs`. It runs one Chromium instance with SwiftShader, a 320 × 180 viewport, Lite, reduced motion, tracing off and seed 8118. Each successful start must accept movement. Each gallery transition must clear the loader and show “3D is unavailable”.

WebGL can lose shader handles before the queued loss event reaches the page. Both drawing and idle compilation check the live context. For WebGPU, a device destroyed outside the renderer counts as a loss. The renderer ignores only its own deliberate disposal.

| Chromium case | Observed result |
| --- | --- |
| No `navigator.gpu` | WebGL 2 accepted input |
| No WebGL 2 and no WebGPU, or the island canvas lacks `getContext` with no WebGPU | Gallery with message |
| `WEBGL_lose_context.loseContext()` with a redraw pending | Gallery with message, no uncaught render error |
| Forced WebGPU with no WebGL 2, then `device.destroy()` | Playable until destruction, then gallery with message |
| Automatic WebGPU selection, then `device.destroy()` | Replaced canvas, moved in WebGL 2 |
| Trusted hidden event during navigation, then Back | Pause dialog opened, held block released and controls worked on return |

The automatic loss check overrides just the first read of the software flag to let the selector accept SwiftShader. The device and loss promise are real. Headless Chromium kept a second tab visible, so the hidden test uses navigation. It does not measure a long background suspension.

Each forced renderer resumed three finale saves at the show checkpoint, drew the show, played the last dialogue through credits and returned to Free Roam. Both saved the expected ending, paid 1,000 tokens and produced the same titles and lighting cues. The test decodes canvas PNGs and checks that the image has contrast. The last columns show one run's mean luma over the full frame using Rec. 709 weights on 8-bit RGB. The checks allow the two lighting implementations to differ.

| Ending | Last step | Light index | Palette | WebGL 2 | WebGPU |
| --- | --- | ---: | ---: | ---: | ---: |
| Crowd | chorus | 1 | 0.43 | 92.0 | 87.1 |
| Guards | salute | 2 | 1 | 99.6 | 93.9 |
| Solo | encore | 3 | 0 | 100.9 | 93.8 |

## Writing GLSL that both backends accept

- `attribute`, `varying`, `uniform`, `texture2D`, `textureLod`, `textureGrad`, `texelFetch`, `dFdx`, `gl_FragColor`, `gl_FragDepth`, `gl_FragCoord`, `gl_FrontFacing`, `gl_PointSize`, `gl_PointCoord`, `discard`.
- `#define`, `#ifdef`, `#if defined()`, `#else`, `#endif`. No `#include`, no structs, no `switch`, no `while`.
- Types are explicit, as in GLSL ES. `out` and `inout` parameters work. Uniform arrays need a constant size.
- `#ifdef GPU` selects code for the WebGPU backend.

## Frame

1. Shadow and occluder maps, as in WebGL.
2. The scene, one sample per pixel with a sub-pixel jitter, into the G-buffer below.
3. `gpu/rays.js` traces reflections (screen space first, then a BVH of the whole island) and filters them.
4. `gpu/post.js` adds ambient occlusion, light shafts and fog, resolves temporal anti-aliasing, then applies depth of field, motion blur, bloom, exposure and the film curve.

The first sample after a cut is centred. A large projection-scale change or an instant change into or out of a conversation in reduced motion also invalidates history. The resolve pass keeps the centre detail where the surrounding samples agree. For rough paving and brushed surfaces with fewer than three samples of history, the ray filter estimates local brightness and spread with the centre sample removed. It scales an isolated bright return down without changing its hue and preserves highlights supported by earlier frames. The limit fades as the sample count grows. Both steps reuse samples already fetched by the filters.

On High and Ultra the conversation camera projects the faces into the current view and passes their nearest and farthest depths to the lens. The in-focus interval follows the camera blend, so a listener in the foreground can stay sharp along with the speaker. The optional near value uses `post.valid.z`. A single-distance focus request still works.

| Target | Format | Content |
| --- | --- | --- |
| `color` | rgba16float | Scene-linear radiance. Alpha is 1. |
| `normal` | rgb10a2unorm | rg octahedral world normal, b perceptual roughness, a class: 0 sky or unlit, 1 opaque, 2 water or glass, 3 skin and foliage |
| `specular` | rgba8unorm | rgb specular colour at normal incidence (F0), a how much traced reflection the surface accepts |
| `velocity` | rg16float | Current minus previous uv, without jitter |
| `depth` | depth32float | 0 near, 1 far. Not reversed. |

`gpu/frame.js` has the uniform block with cameras, sun and time, plus the WGSL helpers for the encodings.

## Resolution and frame pacing

`view.graphics(choice,custom)` uses the same values as `options.graphics={choice,custom}` at mount. `view.quality(id)` chooses a preset and clears individual effect overrides. The controls for tracing, rain, resolution and frame cap remain separate. The full set of levels and switches lives in [graphics.js](../dist/graphics.js).

The preset's pixel budget sets the output size. At a lower render scale, WebGPU draws the G-buffer, occlusion, air, beams and reflections on a smaller grid. The resolve places jittered samples on the output grid, with 8 to 32 phases depending on the ratio of output to input area. The lens and film run at output size. A cut starts with a centred sample. Reduced motion keeps samples centred at full resolution. Below output resolution, later frames still use jitter to recover thin detail. WebGL 2 with the HDR lens reconstructs in the existing final pass, limiting sharpening across strong edges. Direct WebGL 2 rendering scales the canvas. The DOM overlay is independent of both grids.

The occlusion pass and its histories store only visibility and contact shadow, in RG8 and RG16F respectively. At 1920 × 1080 on High these three textures together use 5,184,000 bytes, down from 10,368,000. The full map omits both air passes, and a camera cut omits the three motion blur passes. Only reflections that can hit island geometry start the acceleration structure build. Turning tracing off releases the ray targets. A previously built tree stays available for a live switch back on.

Auto or an explicit dynamic override enables [governor.js](../dist/governor.js). Its default budget is 60 fps, bounded by the observed refresh rate. A frame cap supplies the target when set. It moves resolution in sixteenths, then lowers the preset. Sustained CPU pressure bypasses the resolution steps. Recovery requires several windows of spare capacity, with longer waits after failed upgrades. Individual overrides remain in force. Idle Lite, High and Ultra run at up to 20, 30 and 60 fps respectively, with the existing 10 fps software-renderer limit. Input wakes an idle view subject to the player's cap.

`view.stats()` reports the inner and output sizes, active preset, scale, frame interval, JS submission time and draw counts. On timestamp-capable WebGPU devices, `gpuMs` measures from the surface pass through film, including ray work and excluding the earlier separate shadow submissions. WebGL 2 uses the optional disjoint timer query extension around shadows through lens. Readback is asynchronous. The value is null while waiting for a sample or when timestamps are unavailable. Run `node tools/test.mjs governor frame` for synthetic timing, shadow invalidation, beam visibility and jitter checks.
