# Realism engineering notes

The [release plan](REALISM.md) owns scheduling and scope. These investigations use develop at `7444f4f` as the baseline. Hardware measurements remain open.

## Progress on develop

- R0 now has a reference runner. Run `node tools/dev/reflections.mjs` for wet Tidal at sunset or add `--all` for all 12 combinations of view, cue and rain. Add `--software` for Chromium with SwiftShader. The JSON buckets group pixels by minimum reference luminance and report the sums of rendered and reference luminance.
- R4 now keeps each guest’s mesh stable within 6% on either side of each size threshold. The three crowd detail shaders also use the pearl’s position for rim light at Tidal. Cross-fades and brightness matching are still open.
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
