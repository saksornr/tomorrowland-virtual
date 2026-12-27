# Sprint 6 · Fast in the browser

Goal: the same picture for less work per frame, a quicker start, and graphics settings a player can tune. Baseline: `bb54741`, exported to `~/.cache/tmr-baseline-bb54741`. Web only.

## Todo

### Lane 1 · Frame (GPU cost)
- [x] F1 Give each graphics value its own path through the renderer instead of one `quality` number
- [x] F2 Render below output resolution and rebuild full resolution in the temporal pass (WebGPU), sharpened upscale in WebGL 2
- [x] F3 Auto: change resolution in small steps against a real frame target, then change preset, and recover afterwards without flicker
- [x] F4 Skip shadow, occlusion, beam, ray and lens work whose result cannot have changed or cannot be seen
- [x] F5 Even frame pacing on 60 and 120 Hz displays, standing still and walking

### Lane 2 · World (CPU cost, draws and triangles)
- [x] W1 Profile a frame at the gate, MainStage, Tidal and in a chase. Rank the costs before changing any
- [x] W2 Fewer draws and triangles: tighter culling, merged or instanced static parts, detail by size on screen
- [x] W3 Cheaper crowd, neighbour and puppet updates with no visible pops
- [x] W4 No avoidable allocation or repeated uniform, buffer and DOM writes per frame
- [x] W5 WebGPU encoding: fewer state changes, bind groups and uploads

### Lane 3 · Settings, loading and proof
- [x] S1 `tools/dev/perf.mjs`: counters, CPU time, frame time and image difference against the baseline
- [x] S2 Graphics settings: presets, resolution, frame cap and a value for each effect, live, saved and explained
- [x] S3 Optional performance readout
- [x] S4 Faster start: smaller critical path, deferred work, no stall on first movement
- [x] S5 Tests, player guide and phone layouts for the new settings

### Integration
- [x] Review all three lanes together
- [x] Image comparison at fixed views, all presets, WebGL 2 and WebGPU
- [x] All suites, story replay and archived saves
- [x] Offline build

### Release
- [x] Astra: independent review of the whole difference, fix real defects, no new features
- [x] Astra: all 18 story and contract routes played in Chromium
- [x] Astra: final suites, manifest and offline build
- [ ] Commit, push `develop`, merge into `main`
- [ ] Verify production: commit, release path, headers, map, story start, movement, settings

## Results

Software Chromium on a shared machine. No frame rate has been measured on real graphics hardware.

| Check | Result |
| --- | --- |
| Image difference from Sprint 5, Lite, High and Ultra, 4 places at sunset | Worst mean 0.0013/255 in WebGL 2 and 0.58/255 in WebGPU |
| Draws, 15 views | 29% fewer in WebGL 2, 28% fewer in WebGPU |
| Triangles, 15 views | 8% fewer |
| Buffer uploads with a still camera | 99% less in WebGL 2, 61% less in WebGPU |
| Pixels shaded at 75% resolution | 44% fewer |
| First movement, one throttled cold start | 27.7 s to 15.4 s |
| Chromium release routes, WebGL 2 | 12 story and 6 contract passes, zero skipped steps, zero browser errors |
| Seed 47 story replay | All 253 steps matched the golden file byte for byte |
| Cold Free Roam load, WebGPU | One request per preload across 12 modules, 5 data files and 2 fonts |
| Renderer loss and recovery | All three endings passed in both renderers. Automatic WebGPU fallback restored movement and the phone in WebGL 2 |
| Local update from `b61fad0` | No candidate scripts reached the old document. The old worker returned 410. Reload, retry and rollback passed |
| Platform | Back and Forward used the page cache. Save contention, blocked storage, quota, offline movement and audio recovery passed |
| Final automated run | All 43 suites passed |
| Pre-commit manifest | 522 files, 109,872,032 bytes. The working tree matched a separate export including the new files. Repeat with the committed archive before publication |
| Offline HTML | 145,413,660 bytes. Map, movement, phone, Balanced preset and photo capture passed in both renderers with networking disabled and zero HTTP requests or browser errors |

Fixed presets stay at full resolution. Auto lowers it in small steps and rebuilds the picture at output size. Automatic resolution on a chosen preset never changes that preset.

Integration changed three things. Reduced motion now jitters the image below output resolution, because without it thin detail turned into blocks. The carnival check reads the result card as it appears instead of a slow frame later. Security has the same number of guards on every preset, using the High roster.

Release review fixed two phone navigation errors. Back, Move and Focus are safe before the first phone open. Losing WebGPU in Free Roam dismisses the current panel before replacing the HUD, so Escape cannot reach a discarded phone. The live swap check exercised the phone, passport, album, photos and graphics changes in both renderers with malformed `tmr.graphics` data.

Chromium warned about five unused preloads during slow WebGPU startup after WebGL context loss. A trace showed the game fetched all five at 7.52 seconds, about 140 ms after the warning. The fault test now checks that the game requested each preloaded data file and that Chromium issued exactly one request per file before accepting that warning.

## Contract

`dist/graphics.js` owns the values. `resolveGraphics(choice,custom,rung)` returns them.

| Value | Used by |
| --- | --- |
| `tier` | Pixel budget and anything not listed below |
| `shadows` | `projectSun`, `projectCast` |
| `crowd` | `guests(...)`, neighbours |
| `reflections` | `rays` size and sampling. The separate ray tracing switch still turns them off |
| `effects` | `post`, the WebGL lens, `U.fx` |
| `detail` | `world.frame`, `trail`, distances for props and vehicles |
| `dynamic` | Automatic resolution. On in Auto |
| `blur`, `focus` | Motion blur, depth of field |

The view gains `graphics(choice,custom)`, applied live and also accepted as `options.graphics={choice,custom}` at mount, and `stats()` returning `{fps,frameMs,cpuMs,gpuMs,width,height,outputWidth,outputHeight,scale,preset,auto,draws,triangles,renderer}`. `gpuMs` is null without timestamps. `quality(v)`, `renderScale(v)` and `frameLimit(v)` keep working. `renderScale` lowers the rendered size, and the canvas stays at output resolution where a sharpening or temporal pass can rebuild it.

## Limits

- At 420 × 240 in landscape with keyboard controls, the interaction prompt can overlap the objective. The Sprint 5 layout reproduced this with the same prompt text. Both were legible at 568 × 320 and 854 × 480 in both offline renderers.
- Presets Lite, High and Ultra keep their picture. At equal resolution, a pinned frame differs from the baseline by a mean of at most 1/255 per channel, unless the change is an agreed improvement shown side by side.
- The simulation never depends on graphics. The golden story replay stays byte for byte identical.
- WebGL 2 and WebGPU both work, and losing the device still falls back.
- Old saved settings keep their meaning.
