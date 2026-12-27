# Realism engineering notes

The [release plan](REALISM.md) owns scheduling and scope. The earlier investigations use develop at `7444f4f` as the baseline. Sprint 3 uses `a18f9c6`. Hardware measurements remain open.

## Progress on develop

- R0 now has a reference runner. Run `node tools/dev/reflections.mjs` for wet Tidal at sunset or add `--all` for all 12 combinations of view, cue and rain. Add `--software` for Chromium with SwiftShader. The JSON buckets group pixels by minimum reference luminance and report the sums of rendered and reference luminance.
- R4 keeps each guest’s mesh stable within 6% on either side of each size threshold. The three crowd detail shaders also use the pearl’s position for rim light at Tidal. Sprint 4 disables the quarter-second transition by default after three of four software comparisons exceeded the timing limit.
- The table below records separate R1 experiments on SwiftShader at 320 × 180, quality 1, gold, wet, 48 reference samples and 31 additional frames. The reference mean was 0.1846 over 21,548 pixels.

| Experiment | Mean | Error | Flicker |
| --- | ---: | ---: | ---: |
| Unchanged renderer | 0.1431 | 0.6030 | 0.0325 |
| Trace static shell hits directly | 0.1424 | 0.5901 | 0.0329 |
| Double history bounds as samples settle | 0.1489 | 0.6622 | 0.0286 |

Both experiments were reverted. Direct hits reduced error but lost slightly more light. Wider bounds raised the mean mostly in dark regions and increased error. Next isolate neighbour reuse and half-resolution reconstruction. The harness uses simplified puddles, so confirm any improvement in the game as well.

## 1. What holds realism back

| Finding | Evidence | Item |
| --- | --- | --- |
| Wet reflections are too dark. | The Tidal reference comparison gives a mean of 0.143 against 0.184, so 22% of the light is missing ([PLAN.md](PLAN.md#3-measurements)). | R1 |
| Frame timing cannot show the cost of new work. | The medians of 8.2–8.3 ms match a 120 Hz refresh (8.33 ms). The bench times the interval between draws, not GPU work, so spare capacity and regressions below the refresh limit are both hidden. | R0 |
| Rain only exists on surfaces the camera sees. | `wetness` is read in `dist/lighting.js` and never reaches `dist/gpu/rays.wgsl.js`. A wet path seen in a reflection is dry. | R2 |
| Rain only affects the ground. | The wet branch at `dist/lighting.js:535` covers stone, rock, grass, sand and the dance floor. Timber piers, walls and props stay dry. | R2 |
| People vanish from reflections at the screen edge. | Guests are not in the ray tracing tree (`dist/gpu/rays.wgsl.js:730`). Only guests already on screen can be reflected. | R3 |
| Guests can pop between levels of detail. | `dist/crowd.js:1037` picks a level from fixed pixel heights, with no hysteresis or cross-fade. | R4 |
| Every place sounds equally open. | Music, footsteps and effects have panning and filters but no reverberation. Only speech has early reflections (`dist/speech.js`). | R5 |
| The local light response exists at one stage. | `tidalReturn`, `tidalFloor` and `tidalWash` are fixed to Tidal's position. | R6 |

The Free Roam gallery stills date from 20 December, before the WebGPU renderer. They show gold speckles on dry paving at sunset. Check whether the current renderer still does this during R0. If it does, it belongs in R1.

### R0. Measurements and phone baseline

1. Add GPU time to the Tidal bench. `rays.profile` and `post.timings` already measure their own passes. Add timestamps to the Surfaces, Transparent and Beams passes in `dist/gpu/device.js`, off unless profiling.
2. Commit a repeatable runner for the reference comparison. Cover Tidal, gate and square, in gold and blue, dry and wet.
3. Turn the fixed views in `tools/dev/tidal-stills.mjs` into a list. Add the gate, the fountain square, Afterglow, a pier and the MainStage crowd.
4. Try one iPhone and one mid-range Android phone. Record renderer, quality chosen, frame rate, heat after 10 minutes and any fault.

**Accept when**

- Three consecutive runs agree within 3% on median GPU time.
- One command writes the stills and one writes the reference figures as JSON.
- The two phones have a written result. Phone checks apply to the web edition.

### R1. Reflection energy

**Likely cause.** The temporal pass in `dist/gpu/rays.wgsl.js:1078` limits history to a box around the last few frames of a 3 × 3 patch. A small lamp hit by few rays is missing from most of those frames, so the box keeps cutting its light away.

A throwaway CPU model of that step, with one grey patch at roughness 0.05, gives the same kind of loss. "Energy" is the share of true brightness kept. "Lag" is the number of frames to settle after the light goes out.

| Rays that hit the lamp | Current: energy, lag | Box ×2 once settled | Box ×4 once settled | No box |
| --- | --- | --- | --- | --- |
| 1 in 10 | 0.98, 13 | 0.99, 15 | 1.00, 17 | 1.00, 46 |
| 3 in 100 | 0.85, 14 | 0.92, 15 | 0.95, 18 | 1.00, 42 |
| 1 in 100 | 0.71, 13 | 0.79, 14 | 0.83, 15 | 1.00, 35 |

Flicker did not rise in any of these cases. Computing the box in linear light instead of compressed light made no difference, so skip that idea. The model leaves out the neighbour sharing and smoothing passes, camera motion and real geometry. It supports the hypothesis and does not prove it.

**Steps**

1. In the harness, turn off one stage at a time and record the mean, split by reference brightness: on-screen hits (`marchWGSL`), history box, neighbour sharing (`resolveWGSL`), smoothing (`filterWGSL`), then half resolution (quality 2). On-screen hits are the other main suspect at Tidal, because one screen pixel averages several thin LED ribs.
2. If the box accounts for most of the loss, widen it as `settled` rises. Start at ×2 and stop at ×4. Keep today's box for young history, moving surfaces and water (`kind==2`).
3. If another stage is responsible, fix that one. Do not multiply the result by a constant to match the mean.
4. Compare the fixed views, then walk the Tidal route and look for trails behind people and lamps.

**Accept when**

| Tidal, gold, wet, 320 × 180, 48 samples | Today | Target |
| --- | ---: | ---: |
| Mean against reference | 0.143 / 0.184 (78%) | 90–105% |
| Harness error | 0.591 | No higher |
| Flicker | 0.0361 | At most 0.038 |

- The mean at the gate and square moves towards the reference or stays within 2%.
- After the harness switches from gold to blue, reflections settle within 5 frames of today's count.
- Fixed views of dry paving at sunset show no isolated bright pixels that the reference lacks.

**Stop rule.** If the mean is below 85% at the end of the investigation, ship the best variant that passes the other limits, write down the ablation figures and continue with R2. R6 then keeps its reflections as they are and changes direct light only.

### R2. One wet world

1. Move the puddle and film calculation into one shared shader file, following `dist/tidal.js`. Use it for visible surfaces, ray hits and the reference harness. The harness has its own puddle pattern today.
2. Pass `wetness` and `rain` to the ray shaders. The uniform block in `dist/gpu/rays.js` is a fixed 240 bytes and has to grow.
3. Extend the film to timber and exposed rock. Darken the lowest part of walls. Use the baked sky access so that ground under canopies stays dry.
4. Add a wet layer to footsteps on puddles.
5. In WebGL 2, consider a darker film without puddles. Leave it out if it costs more than 2% there. Settings must keep describing what each renderer does.

**Accept when**

- At 200 fixed ground points the visible surface and a ray hit agree on pool depth within 0.02.
- With wetness at 0, the fixed views meet the dry image limit below.
- Ground under one covered stall is visibly drier than the open path beside it.
- A suite in `tools/tests/` checks that the surface and ray shaders contain the same function and that wet footsteps play only on puddles.
- The new reference figures are recorded as a new baseline, not compared with R1.

### R3. People in reflections

1. Represent the nearest guests, named characters and the player as two or three capsules each. Start with 48 people. Use shirt, trouser and skin colours and the local light already computed for each guest.
2. Put them in their own buffer. The 64 mover slots belong to boats and vehicles.
3. Test capsules only for rays that miss on screen, inside one bounding sphere around the group.
4. Prefer the on-screen picture where it exists and fade between the two at the edge.

Capsules are enough here because puddles are small and rippled. Do not add skinned people to the tree.

**Accept when**

- In a puddle view with heads outside the frame, the reflected silhouettes stay complete while the camera pitches down by 15°.
- No visible double image where the capsule meets the on-screen reflection, checked at five fixed views.
- GPU time stays within the item limit with 48 people at the Tidal crowd position. Reduce to 24 before giving up quality 1.

### R4. Steady crowd detail

1. Give each level a 12% dead zone so that a guest does not switch back and forth.
2. Cross-fade level changes over about 0.25 s with a dither pattern that the temporal anti-aliasing can resolve. Switch at once on camera cuts and in Lite.
3. Match average colour and brightness between levels at the switching distance, by day, at sunset and under the blue cue.

**Accept when**

- On the Tidal walk and a MainStage pan, no guest changes level twice within one second.
- Average brightness of a guest differs by less than 5% across a switch.
- At most 10% more guests are drawn during a normal walk.
- The `people` suite covers the dead zone. Friends, borrowed guests and photos still find the right person.

### R5. Sound of a place

1. Add one shared reverb send to the Island sounds mix in `dist/soundscape.js`. Synthesise three short stereo responses in code: open plaza, stage bowl and covered stall. No audio files.
2. Estimate enclosure from the existing walk mesh by comparing `field.top` with ear height in eight directions. Update it a few times a second and smooth the change.
3. Send stage sound, footsteps, claps and effects at separate levels. Leave speech on its own early reflections.
4. Keep the direct sound at its current level, so that directions stay clear.

**Accept when**

- On the Tidal route sampled at 100 points per segment, no send level changes by more than 0.02 between points.
- The covered stall, open plaza and stage bowl can be told apart in a blind listen by at least four of five people.
- Peak output rises by less than 1 dB on the loudest scene and never clips.
- The switch, volume, dialogue ducking and hidden page silence the reverb tail as well.

### R6. Afterglow light response

Afterglow is second because its violet crystals are visible across the main plaza and share Tidal's crystal and panel materials.

1. Compare the shipped bake at Afterglow with the new response before changing art, as was done for Tidal.
2. Separate the shared calculation (light position, reach, colour, pulse) from Tidal's shell artwork. Leave the artwork local to Tidal.
3. Give Afterglow a slow violet pulse on nearby stone, a crowd wash at all three detail levels, and the same result in reflections.
4. Keep warm lantern light on faces.

**Accept when**

- Tidal's fixed views meet the dry image limit below after the calculation is shared.
- The Afterglow pulse on the ground, in the crystals and in reflections shares one clock. No visible lag in the walk recording.
- Reflection mean at Afterglow is within 10 percentage points of Tidal's.
- Afterglow meets the limits below on its own recorded walk.

### R7. Waterline on the beach

Let the wet band on sand rise and fall with the wave front already computed in `dist/ocean.js`. Sand darkens as the water arrives and dries over about 20 seconds. Boats, collision and wave heights stay as they are.

**Accept when** foam and wet sand meet without a gap at three shore views, the motion does not repeat visibly within one minute, and reduced motion shows a still band.

## Comparison limits

Pin clock, exposure, jitter and camera. Dry views after wet-only changes may vary by at most 1/255 per channel. Keep the median of three warmed p95 frame intervals within 5% of the same-device baseline, capture GPU timestamps separately and confirm fallback rendering.

## Sprint 2 · Free Roam

The five stages share batches of glints and beams. `island-lights.js` indexes their interleaved attributes by venue at mount. A change of control restores that range from its original values and applies one of three programmes. Nimbus keeps one cold, fixed head in three. Contested venues return alternate banks of three to the original rig. Free venues use the full local palette, sweep and pulse. Leaving Free Roam restores the concert look. There are no new light draws, shader loops or animation clocks. The programmes use the existing motion setting and introduce no flashing. The closing wash uses the existing desk weight, with the stationary scenery cache refreshed during the five-second fade.

The Nimbus, contested and free standards use 408, 576 and 432 triangles respectively, down from 1,616, 1,452 and 768. Flat lettering on each face avoids four hidden sides and a back per stroke. All five entrances share the same three geometries.

### CPU measurements

The baseline was a separate `git archive 7444f4f` export. Both builds ran in Node 24 with the shipped walk mesh, all systems, decoded character meshes and a quality 0 camera. The harness alternated baseline-first and working-tree-first runs with the same random seed (8118), reset the player, entered Free Roam and asserted the requested heat on every tick. Six warm-up runs preceded 48 paired runs per row. Each run discarded 20 steps and averaged the next 60 at 1/60 s. The table shows median / p95 of those run means, in microseconds of main-thread CPU time from `process.threadCpuUsage()`. Each pair reads baseline → working tree. The frame column covers `world.frame(camera,0)`, including puppet animation. The two calls exclude Journey, the DOM, rendering and driver submission.

| Location | Stars | Update µs | Frame µs | Update + frame µs |
| --- | ---: | ---: | ---: | ---: |
| Gate | 0 | 49.8 / 92.8 → 50.0 / 107.5 | 50.0 / 108.7 → 50.0 / 97.4 | 104.8 / 185.2 → 109.6 / 181.7 |
| Gate | 5 | 143.2 / 231.4 → 136.5 / 216.7 | 96.9 / 184.3 → 99.5 / 170.6 | 244.5 / 340.3 → 237.5 / 353.5 |
| MainStage | 0 | 83.1 / 151.2 → 76.4 / 132.2 | 165.0 / 251.5 → 170.1 / 263.9 | 248.8 / 346.0 → 258.6 / 377.1 |
| MainStage | 5 | 187.9 / 259.3 → 173.9 / 241.8 | 205.6 / 304.0 → 213.8 / 381.3 | 402.1 / 558.6 → 400.2 / 557.5 |
| Grove | 0 | 38.7 / 83.7 → 54.5 / 94.1 | 43.1 / 89.0 → 39.3 / 90.2 | 88.1 / 158.3 → 94.4 / 163.1 |
| Grove | 5 | 130.2 / 234.6 → 126.6 / 191.3 | 103.2 / 218.3 → 124.4 / 230.9 | 254.5 / 413.6 → 247.8 / 391.6 |

Median combined cost changed by −7.0 to +9.8 µs. The busiest case was the MainStage chase. Its frame p95 rose by 77.3 µs while its combined p95 was nearly unchanged. Small differences varied across runs on the shared host. Positive heap deltas over the same batches suggested 0.2–0.8 kB more per step at the median. This is a rough allocation proxy affected by garbage collection. Software rendering says nothing about frame rate on a real graphics card.

### Draw counts

One complete WebGL 2 submission per case in Chromium with SwiftShader, 320 × 180, sunset, quality 0. Renderer counters were reset before a forced redraw with all passes counted. Each scenario used the same seed and 40 simulation ticks. The camera starts at the gate, at (0, 2) facing MainStage or at (−11.7, 2.72) facing Grove, snapped to walkable terrain. The extra calls match the visible Nimbus standards exactly.

| Location | Stars | Draws, baseline → current | Triangles, baseline → current |
| --- | ---: | ---: | ---: |
| Gate | 0 | 440 → 442 | 1,866,996 → 1,867,812 |
| Gate | 5 | 447 → 449 | 1,885,130 → 1,885,946 |
| MainStage | 0 | 373 → 374 | 1,805,735 → 1,806,143 |
| MainStage | 5 | 381 → 382 | 1,824,230 → 1,824,638 |
| Grove | 0 | 247 → 248 | 927,580 → 927,988 |
| Grove | 5 | 258 → 259 | 950,271 → 950,679 |

## Sprint 3 · Browser Island

Tests here compare a separate `git archive a18f9c6` export with a copy carrying the Island changes, the new system registrations and the crew provider. Campaign and the browser shell stay at the baseline for those comparisons. The long mixed soak and incident captures use the shared checkout. All browser figures are Chromium with SwiftShader via `tools/browser.mjs`. Host load varied substantially. These are software results only.

### First use of a shader

Free Roam queues hidden scene materials and reusable effect samples in idle callbacks after the first draw. It submits one new variant per callback. WebGL 2 compiles against the same linear target type as the HDR lens. The earlier canvas-only attempt still linked ten programs on the route and was dropped. WebGPU uses asynchronous pipeline creation with the same layout, render targets and depth state as live draws. A draw that arrives first can still build a pipeline synchronously.

The cold run intercepted `linkProgram` or both render pipeline creation methods. Seed 8118 started at the gate at sunset, quality 1, 320 × 180, reduced motion, tracing off. After people loaded, the paused view had four frames and 3.4 s to prepare. The test then moved to Tidal, Grove and MainStage, started a west race, fired a pistol with sparks and raised a five-star alarm. Counts in route order are requests during the first draw of each step. The warm count includes all requests since navigation, including 31 WebGPU post-processing requests.

| Renderer | First world draw | Requests before route | Late requests before → after | Median navigation to ready, s |
| --- | ---: | ---: | --- | ---: |
| WebGL 2 | 34 → 34 | 37 → 59 | 1, 0, 0, 1, 4, 4 → all 0 | 8.549 → 8.894 |
| WebGPU | 35 → 35 | 68 → 92 | 1, 0, 0, 1, 4, 4 → all 0 | 10.119 → 9.892 |

The route and two additional cold launches per build completed without browser or validation errors. Preparation shifted work off the measured route and requested some variants the route never used. First-draw request counts were unchanged across all launches. Median time to the ready class rose by 345 ms on WebGL and fell by 227 ms on WebGPU. The ranges overlapped on each backend. Three loads under variable contention cannot establish how noticeable the difference will be. Other cameras, rare effects and immediate travel before idle work finishes can still compile on demand.

After the alarm, 12 small turns gave the following wall times in ms, median / p95. Draw callback time includes driver backpressure. Intervals are between successive draw starts. With only 11 intervals the p95 is the maximum.

| Renderer | Draw callback before → after | Interval before → after |
| --- | ---: | ---: |
| WebGL 2 | 10.8 / 37.0 → 11.7 / 27.2 | 4,700 / 9,659 → 5,391 / 10,544 |
| WebGPU | 11.2 / 28.4 → 16.9 / 36.0 | 1,621 / 1,764 → 2,099 / 2,251 |

Long stalls remain on this software renderer even with zero late links. The first WebGL race draw took 7.64 s. Pipeline counts alone cannot establish smooth frame delivery.

### R4 · Changing crowd detail

The five instanced shapes retain the 6% hysteresis on either side of a threshold. Visible guests keep their selection for at least one second. For 0.25 seconds after a change the old and new meshes draw with opposite tests against the same screen-space noise. Only those two small batches need the discard shader. They write ordinary opaque depth and use the same lighting as the steady crowd. There is no translucent sorting. A first version put discard in every crowd fragment, including stationary guests. It was removed after high software frame intervals.

The 36-float source rows, guest IDs and social lookups stay unchanged. The transition upload adds one signed coverage value. A guest must be visible in the instanced pass on successive draws to participate. Guests moving to individual animation, conversations, photos or borrowed puppet slots have just one owner. Lite, reduced motion, missing animation clocks, explicit camera cuts, changes of mode, eye jumps over two world units and turns over 60° switch immediately. The static concert camera keeps updating until the last fade ends.

The Node comparison loaded the shipped walk mesh and decoded people, used a 65° lens at 16:9, a 720-pixel virtual height and quality 1. After 20 warm frames each path ran for 360 frames at 30 Hz. Tidal walked from (11.8, 7) to (11.8, 3). MainStage turned from −0.6 to +0.6 radians at (0, 2). Counts include the five instanced detail levels. The comparison follows consecutive visible rows by their stored seed, height and style. It excludes the separately animated neighbours.

| Walk | Mean instances before → after | Extra mean / maximum | Changes before → after | Reversals in under 1 s |
| --- | ---: | ---: | ---: | ---: |
| Tidal | 1,412.3 → 1,429.6 | 1.20% / 2.73% | 829 → 829 | 0 → 0 |
| MainStage | 2,625.3 → 2,660.8 | 1.35% / 2.10% | 1,559 → 1,629 | 0 → 0 |

For brightness, an isolated WebGL 2 pass rendered 24 real crowd rows with evenly spaced headings and a fixed pose against transparent black. The 160 × 160 target used a 565-pixel focal length. The camera put each guest at the nominal switch height. Each guest contributed the mean Rec.709-weighted RGB of its covered pixels. The table shows the relative change in the sample mean from the coarser to the finer silhouette. The two builds agreed at the endpoints, so no gain adjustment was applied. This measures average lit colour, not individual outliers, silhouette area, temporal reconstruction or post-processing. WebGPU colour equivalence remains unmeasured.

| Boundary | Day | Sunset | Blue |
| --- | ---: | ---: | ---: |
| 14 px | +0.21% | +0.33% | +0.29% |
| 23 px | +1.79% | +1.45% | +2.32% |
| 46 px | −0.62% | −1.39% | −1.84% |
| 101 px | −2.65% | −4.02% | −3.50% |

An isolated Tidal walk alternated which build drew first for each paired frame in one browser. Both drew the crowd at quality 1 without individual neighbours or post-processing. Each build warmed for six frames, then ran three sets of 20 frames. The camera moved 1/90 unit per frame at 30 Hz. Timing includes submission through a one-pixel readback on WebGL or queue completion on WebGPU. Both targets were 320 × 180. The native lens started at z = 3.8. The stress pass used a 565-pixel focal length for detail selection and started at z = 5.2. Fades ran on 63 and 59 of the 66 frames respectively.

| Lens | Renderer | Median of three p95 times, ms | Change |
| --- | --- | ---: | ---: |
| Native | WebGL 2 | 156.1 → 166.7 | +6.8% |
| Native | WebGPU | 194.8 → 198.4 | +1.8% |
| Stress | WebGL 2 | 301.3 → 326.2 | +8.3% |
| Stress | WebGPU | 347.5 → 367.6 | +5.8% |

Three of four isolated comparisons exceed the 5% timing budget. Baseline native WebGL p95 ranged from 138.2 to 383.4 ms. The instance and brightness limits passed on the sampled paths. Timing still needs a controlled hardware run with GPU timestamps. R6 and the next reflection experiment remain open.

### Simulation cost

The same Node 24 method used above ran six warm pairs and 48 measured pairs per location and heat level, alternating order with seed 8118. Each run discarded 20 ticks, then averaged 60 at 1/60 s. Entries are median / p95 microseconds of main-thread CPU from `process.threadCpuUsage()`. The frame column covers `world.frame(camera,0)` with decoded people. Journey, DOM and rendering are excluded.

| Place | Stars | Step before → after | Frame before → after | Combined before → after |
| --- | ---: | ---: | ---: | ---: |
| Gate | 0 | 33.4 / 100.0 → 50.0 / 83.3 | 38.7 / 66.7 → 43.5 / 82.8 | 83.3 / 150.0 → 83.3 / 149.9 |
| Gate | 5 | 116.6 / 216.6 → 108.2 / 230.6 | 64.0 / 150.1 → 50.1 / 116.6 | 166.6 / 297.7 → 166.7 / 333.0 |
| MainStage | 0 | 50.0 / 87.2 → 50.0 / 83.3 | 97.6 / 133.4 → 84.8 / 150.0 | 133.3 / 183.3 → 133.4 / 183.4 |
| MainStage | 5 | 116.7 / 200.1 → 116.7 / 199.9 | 92.2 / 165.7 → 100.0 / 200.1 | 208.0 / 365.8 → 216.7 / 350.0 |
| Grove | 0 | 16.7 / 50.0 → 33.3 / 59.9 | 16.7 / 66.7 → 33.3 / 50.0 | 50.0 / 66.7 → 50.0 / 83.3 |
| Grove | 5 | 98.3 / 166.7 → 83.3 / 200.0 | 50.0 / 100.0 → 65.9 / 113.3 | 133.1 / 216.6 → 133.4 / 250.0 |

Combined medians increased by 0–8.7 µs. The largest combined p95 increase was 35.3 µs at the gate during pursuit. The short samples show coarse timer steps of about 16.7 µs per mean on this host.

### Long mixed soak

Seed 8118 ran 53,939 simulation ticks at 10 Hz for 5,393.9 s, about 90 minutes. A second run on the updated checkout produced an identical log. Every second the test ran a quality 0 puppet frame with decoded meshes, checked finite player, actor, ride, cash and lens values and sampled population, scene children, listeners and vehicle count. The 48 cycles alternated reduced motion and changed time of day. They included 48 mounts and dismounts, 48 boxing starts, 977 punches, 409 hits, 25 KOs, 44 arrests, four escapes and ten venue changes driven by loading milestones and issuing completion events. The harness scripted approaches and reset the player between activities. A security escort put the player back near the gate for one additional call. Walking away ended it normally.

Of 49 calls, 31 finished, 17 were abandoned and one failed. Across the last ten rests the world held 19–20 puppets depending on shift, 199 scene children, 59 listeners including the observer and 24 rides. Peaks were 23, 207, 65 and 26. Reusable visual pools filled during the first 24 cycles. Leaving removed all puppets. No non-finite value or stuck activity was observed. The separate incident suite checks exact object identity and guest return on all seven exit paths.

## Sprint 4 · Crowd detail

The Sprint 3 WebGL 2 comparisons cost 6.8% and 8.3% and the WebGPU comparisons cost 1.8% and 5.8% on SwiftShader. The limit was 5%. The browser now skips all five transition batches, their extra shader and the second copy of each changing guest. The 6% hysteresis and one-second hold remain. The old transition can still be exercised by the last argument of `audience` in the instance-buffer test. A mesh switch can be visible.

`node tools/tests/island.mjs` counts visible instanced rows with the shipped walk mesh and decoded neighbours. Seed 8118, 65° lens, 16:9, 720 virtual pixels high, motion on, 20 warm frames followed by 360 frames at 30 Hz per path. MainStage pans from −0.6 to +0.6 radians at (0, 2). Tidal walks from (11.8, 7) to (11.8, 3). Entries show mean submissions per frame with the transition enabled and with the new default. Individually animated neighbours are excluded.

| Preset | MainStage on → off | Tidal on → off | Frames fading on → off, both paths |
| --- | ---: | ---: | ---: |
| Lite | 2,625.3 → 2,625.3 | 1,464.2 → 1,464.2 | 0 → 0 |
| High | 2,659.4 → 2,625.6 | 1,427.3 → 1,410.8 | 665 → 0 |
| Ultra | 2,653.9 → 2,624.8 | 1,357.3 → 1,342.6 | 679 → 0 |

No duplicate transition rows were submitted in the 2,160 measured frames with the default settings. This checks work submitted by the CPU. No new frame-time or hardware performance claim follows from these counts.

`node tools/tests/tidal.mjs --quality` captures the game at sunset with `tools/browser.mjs`, SwiftShader, seed 8118, reduced motion and tracing off. The two first-person cameras face MainStage from (0, 2) and Tidal from (11.8, 3.8), snapped to walkable terrain. All 12 photos decoded, matched the selected resolution and had a luma range of at least 227 on a 0–255 scale. Neither backend installed a transition shader. Mean luma for this run uses Rec. 709 weights on the captured RGB values.

| Preset | Canvas | MainStage WebGL 2 / WebGPU | Tidal WebGL 2 / WebGPU |
| --- | --- | ---: | ---: |
| Lite | 320 × 180 | 79.0 / 73.4 | 82.5 / 80.4 |
| High | 320 × 180 | 76.0 / 72.0 | 83.0 / 81.6 |
| Ultra | 428 × 241 | 76.1 / 72.0 | 84.2 / 82.2 |

## Sprint 5 · Paving and path scenery

### Why the stones glittered

The polishing mask on material 6 is active even with weather wetness at zero. The stone's pore, tile and joint heights go through derivative-based embossing. A tiny change of viewpoint can send the reflected ray of a whole derivative quad from a dark voxel to a lamp. Widening the roughness lobe still leaves WebGL 2 with a single ray direction. WebGPU already filters many of these outliers through stochastic sampling and temporal reconstruction.

At the sunset gate on High, a 154 × 52 paving patch starting at (474, 240) in a 640 × 360 WebGL 2 capture had 204 isolated bright pixels. Each row changes one term from that baseline.

| Diagnostic change | Isolated pixels |
| --- | ---: |
| Remove the reflected contribution | 0 |
| Turn off tracing | 0 |
| Zero the paving height | 6 |
| Steer only the ray with the geometry normal | 8 |
| Use the geometry normal for Fresnel only | 194 |
| Set reflection coverage to 0.37 | 197 |
| Remove direct sky specular | 204 |
| Replace the per-tile hash with 0.5 | 215 |

The paving now has a separate film normal. One filtered world-space noise sample bends the reflection gently while direct light still picks out the original grit and joints. WebGPU stores that normal for its rays and blends back to the animated surface in puddles. On WebGL 2, the projected distance from the ray to the bright voxel's centre softens the edges of a lamp hit against the sky lobe. This adds arithmetic to the existing hit and keeps the same ray count. With these shader changes alone the patch had 8 isolated pixels. Its mean luma was 118.96, against 123.52 originally and 103.87 with reflection removed.

The comparison uses Rec. 709 weights on 8-bit photo RGB. An isolated pixel has luma above 150 and exceeds the mean of the other 24 pixels in its 5 × 5 neighbourhood by more than 35. At most three neighbours may be brighter than the centre minus 28. This catches small bright clusters while excluding most broad highlights.

### Ground contact and shape

The 52 garden pool stones share normals over 42 welded vertices per stone, with a weathered surface and a darker damp foot. A continuous tapered sweep replaces the five stacked rods on each of 23 path palms. The bark scars fade with pixel footprint and distance. At 107 broadleaf trees the branches now start inside the shaft, with open ends hidden by trunk and foliage. The 119 short path lights have a flared enamel foot, brass collar and four guards around the diffuser.

The rear cliffs and shore use seven variations of a limestone mesh. Adjacent faces share normals along each shelf, with creases at the shoulder and foot. The tall inland columns vary in width above head height. The planted tops retain their original heights and the coastal vertices retain their original positions. Nearby rocks blend three projections of the existing limestone swatch to keep pores from stretching around a bend. The grain contributes mostly colour, with just enough relief for the surface to catch light.

| Full-detail landscape | Triangles before → after | Vertices before → after | Draw groups before → after |
| --- | ---: | ---: | ---: |
| Ground | 219,656 → 234,592 | 256,318 → 259,210 | 104 → 104 |
| Planting | 108,952 → 106,054 | 109,145 → 97,185 | 27 → 27 |
| Rear and coast | 122,104 → 122,104 | 185,591 → 122,159 | 138 → 138 |

Compared with `0dfada8`, the landscape gains 12,038 triangles, saves 72,500 vertices and adds no pass, light, draw group or texture asset. Actual submissions depend on culling and distance. Near stone uses two additional atlas samples for the three projections. The palm bands use arithmetic and derivatives.

The first-aid tents use a separate shared mesh. The cloth, fitted blanket, shaded groundsheet and kit take the tent from 3,912 to 4,416 triangles and from 4,232 to 4,364 vertices. The doors face the two recovery positions. Lawn generation skips tufts under the mats. Tent and market canvas reuse the two surface bytes for UVs. The hammock still uses a zero in the last byte. The entrance stonework and collars use their existing cylinders. No extra texture downloads or draw calls are needed.

The walk bake calls `landscape({collision:true})`. Both modes consume the same seeded draws. The game, lighting bakes and ray grids use the visible shapes. Bit 14 on blocked cells identifies thin trunks that the follow camera can see past. The physical grid is identical across all 4,423,680 cells once this flag is masked. `node tools/tests/island.mjs` pins both the flagged grid and the original physical grid and collision mesh digest. It checks canopy positions, lamps, placement records, draw groups, geometry budget, stone normals and palm seams. `node tools/check.mjs` checks the baked attributes and ray fields.

Projections along 2,048 sphere directions and the six axes bound the **sampled** change in silhouette. Inward / outward maxima in world units were 0.0015 / 0.0017 for bollards, 0.0329 / 0.0306 for palms and 0.0024 / 0.0047 for combined tree shafts and branches. Palm extrema include the high crown. The broadleaf shafts match exactly. Measured separately, the branch pieces move up to 0.0456 inward and 0.0539 outward at joins now buried inside the trunk. Sampling the surfaces at half-cell spacing between 0.049 and 0.257 units above ground found no newly occupied walkable cells. These are finite samples of the surfaces and grid. They cannot exclude every possible pose clipping scenery.

### Equipment at arm’s length

The same positions in metres drive the model and the grip. The arm solver uses the character’s height and a wrist-to-palm offset. The cast wear props on a spine attachment, so the solver removes the spine motion already present in that attachment. The player’s model goes directly into world space. A gentle warm and cool fill uses the existing baked light attribute.

| Mesh | Triangles before the hand poses | Triangles now |
| --- | ---: | ---: |
| Recorder | 444 | 872 |
| Speaker | 1,244 | 1,688 |
| Generator | 1,112 | 2,604 |
| Cable | 2,792 | 4,140 |
| Bowl | 1,464 | 2,532 |
| Switch | 220 | 928 to 1,168 by letter |

Each prop remains a single mesh. At rest a switch shares geometry with posts of the same letter, handle position and lamp state. The 16 combinations are built on demand. During the 160 ms swing, the post uses a temporary copy with 69,597 to 91,197 bytes of vertex and index data. After the first upload, each update marks only the positions and normals of 215 handle vertices as changed (5,160 bytes). Reversing a switch starts from its current angle. Settling or leaving the job releases the copy. Reduced motion goes straight to the stop.

The held recorder gets a private copy on the first displayed frame. Only the indicator and two meter bars move. The meters sample at up to 12 Hz, with an immediate update on a change of recording state. Dropping the item disposes of the copy.

A booth extends its mesh on first use. It updates the moving positions and normals and limits the draw range to the pieces on screen. The mallet adds 288 triangles, the gallery blaster 1,116, each basketball 2,064 and each throwing ball 804. At most two balls are in flight alongside the one in hand. Leaving restores the original stand. These pieces need no extra draw call. A borrowed water jet adds 18 triangles per strand in the existing translucent water batch. This can activate one draw on a dry frame. There is no additional render pass or idle draw.

The camera checks the market eaves separately from the collision grid. The roof, nearby stand and lettering share a corridor that clears the view of the player. A single footprint table keeps grass and passers-by out of the stalls and off the throwing lines. Nearby people and their contact shadows move together around a generator cart or switch post. The [island test](../tools/tests/island.mjs) follows a minute of pedestrian traffic, samples every switch position and orbits a crowded post at 48 Hz.

The [camera test](../tools/tests/camera.mjs) approaches each switch from 24 directions at eight distances, two pitches and two aspect ratios. It skips blocked cells. Across 21,632 valid cases it checks the projected positions of the player and handle and the line of sight above or beside the player's head. Use the finale checkpoint to inspect the moving crowd and the handle in both renderers.

### The waterfall paths

The original front banks hid most of each waterfall from a visitor on the path. Lowering the stones towards the centre of each bank preserves their footprints. Six clumps of ground cover follow the new heights. The island test samples a 9 × 9 grid on the falling water from visitor eye height, checking the foreground stone and leaf triangles. All 81 samples are clear from each central path and the angled eastern approach. At the recording spot, 74 are clear even when the entire leaf card counts as solid.

Each pool is a single water surface inside a stone rim. The inner bevel covers every vertex along the edge of the water disk. The previous three stacked cylinders left a vertical slice of blue water above the wall. The new shape saves 42 triangles per pool. A separate check of 913,910 points on the pool stones and 545,832 on the rims found no overlap with walkable cells between 0.049 and 0.257 units above the ground.

The two large sheets follow ballistic paths with a drop of 1.207 scene units. The flow texture moves in flight time and stretches as the water accelerates. The spray and ripples originate along the same curve. The change keeps the mesh, particle and pass counts fixed. Reduced motion freezes the flow. For a fixed camera test, move the visitor to the test site too. The follow camera uses the line to the visitor to remove obstructing leaves and retain peripheral vegetation.

### Reproducing the terrain and lighting

Run `node tools/walk.mjs`, `node tools/bake.mjs 208`, `node tools/bounce.mjs 512` and `node tools/volumes.mjs` in that order. The four packed lighting files total 7,012,428 bytes. Together with the camera flags in the walk mesh, the five files save 173,879 bytes compared with `0dfada8`.

| Packed file | Before, bytes | After, bytes |
| --- | ---: | ---: |
| `visibility.bin` | 1,274,963 | 1,207,012 |
| `bounce.bin` | 3,503,057 | 3,397,270 |
| `island.rays` | 1,119,092 | 1,114,909 |
| `hall.rays` | 1,293,183 | 1,293,237 |
| `island.walk` | 182,459 | 186,447 |
| Total | 7,372,754 | 7,198,875 |

### Settling after a cut

Run `node tools/dev/settle.mjs` in software Chromium. To measure another build with the same camera, run `TMR_DIST=/path/to/other/dist/ node tools/dev/settle.mjs --report`. The test holds exposure and the ray sequence fixed at the sunset gate. It uses High, reduced motion and the production photo path. A 154 × 52 crop starts at (474, 240) in each 640 × 360 image. Luma uses Rec. 709 weights on 8-bit RGB.

The first WebGPU sample after a cut lands on the pixel centre. The resolve filter preserves detail where the neighbourhood supports it. On rough surfaces the ray filter uses neighbours and valid history to limit isolated bright returns during the first three samples. Both changes reuse texture reads and add no passes.

The still test compares frames one and two, then one and ten. A pan advances yaw by 0.0015 radians per frame and includes genuine motion. A large change exceeds 35 luma units in either direction. Detail is the mean of the summed absolute luma differences to the left and upper neighbours. The still must retain at least 78% of the settled detail, with mean change below 4 between frames one and ten. The mean change for every adjacent pair must stay below 2.5 in the still and 5 in the pans. The test allows 16 large changes across all the pairs of each capture.

The comparison starts from the initial Sprint 5 build and includes the later camera, shading and landscape changes. Each first pair contains 8,008 pixels. The rightmost column counts all adjacent pairs in the final build.

| WebGPU view | Frames | Mean absolute change, first pair | Large changes, first pair | Large changes, whole run |
| --- | ---: | ---: | ---: | ---: |
| Wet, fixed | 10 | 3.836 → 1.434 | 12 → 5 | 5 |
| Wet, turning | 6 | 4.533 → 3.608 | 13 → 4 | 4 |
| Dry, turning | 5 | 4.535 → 3.966 | 3 → 0 | 1 |

In the fixed view the first frame retained 95% of the final frame’s detail, up from 57%. Its mean difference from frame ten fell from 5.041 to 2.387. The wet and dry pans both move several pixels before the last frame, so their first-to-last differences include displaced edges. These short measurements describe this patch of ground on SwiftShader.

### Initial Sprint 5 capture method and limits

Chromium used SwiftShader via `tools/browser.mjs`. To isolate the work from concurrent changes, the baseline and comparison both ran the `0dfada8` game with only the World modules and bakes exchanged. Seed 8118, reduced motion, tracing ready, sunset at time zero, a fixed 59° gate camera at (−0.39531, 1.20400, 11.98501), tilt −0.036, yaw −0.034, no jitter. WebGPU exposure was held at one and sample indices at 8 plus the frame number. The pan starts with a camera cut, then advances yaw by 0.0015 radians per frame without resetting history. In the 480 × 270 photos the crop starts at (356, 180) and spans 115 × 39 pixels. Mean absolute change compares the same screen pixels in successive frames, so it includes real camera motion and history warm-up. Large changes exceed 35 in either direction.

Counts below sum the isolated pixels over all frames and the large changes over all adjacent frame pairs. Each row compares equal-length continuous captures within a backend. The WebGL 2 run stopped after five frames to release the shared browser slot.

| Gate on High | Frames | Isolated before → after | Mean absolute change | Large changes | Mean luma |
| --- | ---: | ---: | ---: | ---: | ---: |
| WebGL 2, dry | 5 | 651 → 64 | 6.968 → 3.198 | 875 → 63 | 124.16 → 117.07 |
| WebGPU, dry | 6 | 0 → 0 | 2.486 → 2.435 | 3 → 3 | 107.41 → 107.73 |
| WebGPU, rain | 6 | 1 → 0 | 2.508 → 2.432 | 23 → 21 | 84.74 → 86.19 |

All 21 large changes on the new wet pan occurred between the cut and the next frame, up from 11 in that pair originally. The following four pairs had none, down from 12. The weather control affects WebGPU only. Both renderers polish the paving in dry weather, so this change intentionally alters dry images. The 1/255 dry limit applies to wet-only changes. These short pans test local stability. They do not measure the Tidal reference error, device GPU time or the 5% warmed p95 limit.

The fixed gate stills include the complete rebake. Lite and High used 480 × 270. Ultra used 643 × 361 with a 154 × 52 crop at (476, 241). Draw counts include all passes and are unchanged at each preset. The gate submitted 11,895 extra triangles in each comparison. The one-pixel increase on WebGPU Ultra is visible in the count. The WebGPU sample is too sparse to claim a reduction in isolated dry highlights.

| Preset | Isolated WebGL 2 | Isolated WebGPU | Draws WebGL 2 / WebGPU |
| --- | ---: | ---: | ---: |
| Lite | 157 → 9 | 0 → 0 | 441 / 441 |
| High | 145 → 12 | 0 → 0 | 464 / 458 |
| Ultra | 203 → 8 | 1 → 2 | 530 / 524 |

The High garden, lamp and tree views had the same draw counts on each backend before and after, with 11,409, 11,153 and 11,137 more submitted triangles respectively. The 480 × 270 map still used 399 WebGL 2 and 393 WebGPU draws, with 12,122 more triangles on both. Mean absolute map luma difference was 0.206 on WebGL 2 and 0.126 on WebGPU. Stage lighting, sky and map framing were unchanged in visual inspection.

### Light bars at the gate

The glint shader maps point coordinates to −1…1. At the horizontal sprite edge the streak contributes `0.3 × exp(−6) = 0.000744` and all lobes together contribute 0.002015 before tint. Disabling all glints left the bright paving bars in place. Disabling the paving reflection removed them. A separate straight amber edge across guests disappeared when the job marker columns alone were hidden. In the 480 × 270 WebGL 2 gate image, the 10 × 16 patch at (440, 155) changed by 42.95 mean absolute luma with columns hidden and 2.77 with glints hidden. The lamp sprite was left unchanged.

### World submission and guest updates, Sprint 6

All arrows compare `bb54741` with the world and WebGPU device changes. The browser comparison held view, resolution policy and post-processing at the baseline. The first Lite gate profile submitted 458 draws and 1,925,702 triangles on WebGL 2. Island geometry accounted for about a million triangles and the instanced audience for about 429,000. Guest selection and packing dominated CPU work in most views. Tidal on Ultra spent most of its time animating nearby guests.

The static test uses a 59° first-person camera with the island, rides, stages and reliefs, excluding the concert deck. Its budgets live in `tools/tests/render-work.mjs`. Packing same-material index ranges and trimming the invisible ends of dense cells leaves vertex data and bake order intact. Each camera chooses its own ranges, including the sun. Travel detail keeps its size thresholds with a 6% return margin. No extra occlusion queries or mesh simplification were used. Animated silhouettes, cutouts and reflections need conservative coverage. Persistent render bundles would need invalidation on changing camera ranges, geometry streaming and uniform offsets.

| Static view | Draws | Triangles |
| --- | --- | --- |
| Gate | 221 → 52 | 1,027,845 → 964,441 |
| MainStage | 144 → 50 | 701,332 → 592,424 |
| Tidal | 95 → 41 | 314,534 → 172,220 |
| Grove | 107 → 42 | 471,090 → 284,872 |

#### Browser counters

Chromium with SwiftShader via `tools/browser.mjs`, 320 × 180 CSS pixels, seed 8118, first person, sunset, paused, reduced motion, tracing off. The route started at the gate, then visited MainStage (0, 2, yaw 0), Tidal (11.7, 3.4, −0.43), Grove (−11.7, 2.72, 0.14) and MainStage again at five stars. Each stop advanced 40 ticks at 60 Hz and cycled through Lite, High and Ultra. Counts cover the 15th forced submission per preset to allow incremental vehicle builds to settle. Counts can vary from the first frame.

WebGL 2 used renderer totals across passes and intercepted program changes and buffer writes. WebGPU counted encoder draws including post-processing and two triangles per point billboard. Buffer bytes include buffer allocation uploads and subrange writes, excluding textures. The counter run intercepted draws before rasterization and skipped WebGPU submission. A separate image run completed real draws. These figures measure work submitted by JS and give no hardware frame rate.

Summing one submission from each of the 15 cases, WebGL 2 sent 29.3% fewer draws and 8.1% fewer triangles. The number of program changes stayed the same. Stationary crowd data accounts for much of the 99.1% reduction in WebGL buffer traffic. A moving camera can change many more rows.

##### WebGL 2

| View | Draws | Triangles | Program sets | Buffer bytes |
| --- | --- | --- | --- | --- |
| Gate Lite | 472 → 285 | 1,939,742 → 1,860,711 | 37 → 37 | 617,186 → 23,010 |
| Gate High | 523 → 336 | 2,074,523 → 1,995,516 | 54 → 54 | 599,745 → 5,857 |
| Gate Ultra | 567 → 380 | 2,203,887 → 2,124,892 | 66 → 66 | 594,720 → 1,872 |
| MainStage Lite | 378 → 245 | 1,706,282 → 1,608,331 | 56 → 56 | 410,440 → 840 |
| MainStage High | 406 → 273 | 1,773,658 → 1,675,731 | 69 → 69 | 410,216 → 904 |
| MainStage Ultra | 425 → 292 | 1,966,420 → 1,868,505 | 78 → 78 | 409,176 → 904 |
| Tidal Lite | 376 → 309 | 1,281,507 → 1,136,836 | 79 → 79 | 70,976 → 0 |
| Tidal High | 416 → 349 | 1,440,359 → 1,295,808 | 100 → 100 | 70,432 → 0 |
| Tidal Ultra | 551 → 484 | 2,363,958 → 2,219,983 | 167 → 167 | 71,528 → 840 |
| Grove Lite | 272 → 190 | 1,157,170 → 883,429 | 36 → 36 | 141,904 → 64 |
| Grove High | 282 → 200 | 1,186,016 → 912,275 | 38 → 38 | 141,904 → 64 |
| Grove Ultra | 285 → 203 | 1,277,492 → 1,003,751 | 38 → 38 | 141,904 → 64 |
| Chase Lite | 379 → 246 | 1,649,506 → 1,551,555 | 57 → 57 | 412,972 → 3,372 |
| Chase High | 403 → 270 | 1,702,578 → 1,604,651 | 68 → 68 | 412,748 → 3,436 |
| Chase Ultra | 425 → 292 | 1,828,016 → 1,730,101 | 77 → 77 | 411,708 → 3,436 |

##### WebGPU

Across the same cases WebGPU sent 28.0% fewer draws, 7.9% fewer triangles and 61.0% fewer buffer bytes. Pipeline, bind group and vertex buffer sets fell by 14.4%, 23.0% and 49.3% respectively. For every case, the difference between encoder counts and the device renderer totals matched the fullscreen draws, each one triangle.

| View | Draws | Triangles | Pipeline sets | Buffer bytes | Group sets | Vertex buffer sets |
| --- | --- | --- | --- | --- | --- | --- |
| Gate Lite | 492 → 305 | 1,991,380 → 1,912,349 | 63 → 62 | 813,896 → 160,840 | 662 → 445 | 2,402 → 1,021 |
| Gate High | 542 → 355 | 2,126,228 → 2,047,221 | 91 → 83 | 851,108 → 198,340 | 755 → 538 | 2,547 → 1,168 |
| Gate Ultra | 586 → 399 | 2,255,640 → 2,176,645 | 111 → 97 | 898,704 → 246,976 | 831 → 614 | 2,706 → 1,326 |
| MainStage Lite | 398 → 265 | 1,752,912 → 1,654,961 | 97 → 84 | 644,280 → 192,696 | 596 → 438 | 1,770 → 775 |
| MainStage High | 425 → 292 | 1,820,411 → 1,722,484 | 117 → 99 | 675,032 → 223,736 | 649 → 492 | 1,843 → 851 |
| MainStage Ultra | 444 → 311 | 2,013,211 → 1,915,296 | 130 → 108 | 702,664 → 252,408 | 684 → 527 | 1,913 → 921 |
| Tidal Lite | 396 → 329 | 1,328,157 → 1,183,486 | 143 → 117 | 387,760 → 287,856 | 637 → 533 | 1,666 → 1,081 |
| Tidal High | 435 → 368 | 1,487,024 → 1,342,473 | 179 → 144 | 453,776 → 354,416 | 714 → 610 | 1,809 → 1,228 |
| Tidal Ultra | 570 → 503 | 2,410,699 → 2,266,724 | 293 → 225 | 702,680 → 603,064 | 971 → 867 | 2,383 → 1,794 |
| Grove Lite | 292 → 210 | 1,203,778 → 930,037 | 66 → 64 | 284,864 → 111,536 | 453 → 335 | 1,169 → 505 |
| Grove High | 301 → 219 | 1,232,675 → 958,934 | 71 → 69 | 286,912 → 113,584 | 471 → 354 | 1,176 → 515 |
| Grove Ultra | 304 → 222 | 1,324,191 → 1,050,450 | 71 → 69 | 288,192 → 114,864 | 476 → 359 | 1,182 → 521 |
| Chase Lite | 399 → 266 | 1,696,156 → 1,598,205 | 98 → 87 | 638,620 → 187,036 | 597 → 439 | 1,771 → 776 |
| Chase High | 422 → 289 | 1,749,331 → 1,651,404 | 116 → 101 | 667,324 → 216,028 | 643 → 486 | 1,833 → 841 |
| Chase Ultra | 444 → 311 | 1,874,847 → 1,776,932 | 129 → 110 | 696,492 → 246,236 | 684 → 527 | 1,905 → 913 |

#### World CPU and allocation

Node 24, shipped walk mesh and decoded cast, 59° lens, motion on. A single process alternated the first build for each of eight pairs of 25 ticks at 60 Hz after 30 warm ticks per preset and view. The chase held five stars by suppressing custody. Columns give median batch means from thread CPU time in microseconds per tick. Update includes journey and world simulation. Frame covers world presentation, including puppets. Audience includes selection, neighbouring guest assignment and instance packing. Animation covers the separate guest rig pass. Heap growth sums positive changes in V8 used heap per tick. This is an allocation proxy sensitive to garbage collection. No browser, renderer or GPU time is included.

Summing the 15 medians, audience selection and packing took 33% less CPU time. The heap growth estimate fell by 45%. Nearby rig animation changed little overall and went up at Tidal on Lite and High. These timings exclude the cost of traversing and submitting the static geometry.

| View | Update µs | Frame µs | Audience µs | Animation µs | Heap bytes |
| --- | --- | --- | --- | --- | --- |
| Gate Lite | 392 → 368 | 283 → 304 | 1,275 → 732 | 168 → 139 | 1,005,341 → 424,596 |
| Gate High | 314 → 382 | 374 → 317 | 1,309 → 705 | 117 → 139 | 1,043,786 → 339,408 |
| Gate Ultra | 407 → 343 | 484 → 424 | 1,527 → 735 | 188 → 182 | 1,055,336 → 342,518 |
| MainStage Lite | 335 → 334 | 100 → 100 | 1,205 → 743 | 218 → 223 | 669,976 → 279,925 |
| MainStage High | 335 → 335 | 159 → 152 | 1,023 → 617 | 189 → 171 | 782,123 → 265,647 |
| MainStage Ultra | 306 → 329 | 292 → 315 | 1,428 → 949 | 274 → 234 | 746,659 → 269,949 |
| Tidal Lite | 243 → 280 | 102 → 82 | 729 → 649 | 525 → 575 | 577,670 → 546,977 |
| Tidal High | 320 → 306 | 100 → 97 | 832 → 757 | 498 → 612 | 510,823 → 454,769 |
| Tidal Ultra | 340 → 411 | 140 → 80 | 874 → 845 | 1,391 → 1,314 | 745,778 → 672,936 |
| Grove Lite | 314 → 354 | 40 → 45 | 637 → 448 | 60 → 40 | 290,829 → 182,642 |
| Grove High | 332 → 279 | 113 → 3 | 669 → 645 | 40 → 40 | 265,281 → 166,041 |
| Grove Ultra | 323 → 187 | 126 → 111 | 686 → 498 | 40 → 34 | 237,431 → 142,578 |
| Chase Lite | 685 → 609 | 110 → 116 | 1,230 → 792 | 176 → 223 | 852,254 → 452,546 |
| Chase High | 995 → 852 | 460 → 503 | 1,327 → 799 | 213 → 171 | 922,837 → 670,041 |
| Chase Ultra | 728 → 616 | 553 → 474 | 1,298 → 846 | 218 → 121 | 671,810 → 472,418 |

For the image check, each preset drew one pinned frame at the same stops. WebGPU exposure was fixed to 1 and the temporal history reset. The largest mean absolute difference in any one RGB channel across the 30 pairs was 0.028 on WebGL 2 and 0.444 on WebGPU, both on the 0–255 scale in the Ultra chase. The comparison covers reduced motion at sunset, with equal output dimensions for each pair.
