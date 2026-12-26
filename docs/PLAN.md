# Tidal at sunset

This local preview builds on release `b61fad0`. [Thomas Ricouard’s post](https://x.com/Dimillian/status/2131676819099361417) and [Afterlight](https://afterlight-piscine-des-ormes.openai.chatgpt.site/) inspired the review method. Hold the light cue and camera still for comparisons, then walk through the scene to judge motion and sound.

## 1. Repeat the approach

Start beside Tidal Taps. Walk across the open promenade past the security post, enter the crowd, look up at the pearl, then turn back toward the tents. The post has no access requirement. These coordinates are player targets in world units. The replay records the positions reached after movement and collision.

| Time | Position x, z | What to check |
| --- | --- | --- |
| 0–1 s | 16.05, 2.85 | Hear the stage beside Tidal Taps. Check the wet stones on the turn. |
| 4.5–6 s | 14.75, 3.42 | Look past the security post. At close quarters a guard's cap could fill the lens. |
| 9.7 s | 13.15, 3.90 | The back of Marigold Road used to block the stage. The mural now faces the path beside the tents. |
| 13–15 s | 12.135, 3.40 | Compare the light on shoulders and clothing from the middle of the crowd. |
| 17–19 s | 12.38, 2.71 | Inspect the moving water behind the glass and the light on the shell. |
| 21–30 s | Back to Tidal Taps | Watch the glow fade on the turn and listen for abrupt changes in the mix. |

With Playwright available to Node and Chrome installed, run the following from the repository root. Use a separate output directory per run. Set `TIDAL_DIST` to a baseline `dist/` directory to repeat the same tests there.

```sh
node tools/dev/tidal-stills.mjs /tmp/tidal/photos
node tools/dev/tidal.mjs /tmp/tidal/recording --wet --clip --hd
node tools/dev/tidal.mjs /tmp/tidal/timing --wet --bench
node tools/dev/tidal.mjs /tmp/tidal/gl --gl
node tools/dev/tidal.mjs /tmp/tidal/portrait --portrait
node tools/dev/tidal.mjs /tmp/tidal/landscape --landscape --third --wet
```

The first command captures four 1440 × 810 views with a fixed show clock of 11.24 and exposure of 1.0. The overrides run only in the test browser. The video uses live exposure, first-person movement, the game's own audio mix and a 30 fps canvas stream. The timing run keeps recording off. The other runs save six frames and a JSON record. Touch runs open More actions, toggle camera and audio, then refill a water pistol at the taps before starting the walk.

## 2. Changes and checks

- The pearl has a compass rose in the glass and moving water behind it. The LED blades carry the same wave across the shell. The in-game album, gallery and guests' phone screens now show the revised stage.
- Visible surfaces and off-screen reflection hits share the functions in `dist/tidal.js`. Tidal's type 8 panels already contribute to the RGB bake. The separate alpha term belongs to the type 13 MainStage screens. All 36,889 Tidal vertices matched the existing lighting data. The largest blue-channel packing error was 0.0118 on a 0–1 scale. No geometry or bake precision change was needed.
- A local blue wash reaches all three crowd detail levels. Warm lantern light remains on faces. Stone joints fill first in wet weather. Emissive panels skip stochastic contact shadows.
- Two raised speakers replace the single audio source inside Tidal's deck. At 100 equal intervals per route segment, the largest step in the internal clarity parameter fell from 0.364 to 0.004. Footfalls use advancing strides and actual landings.
- Free Roam now unwinds systems in reverse order when entering a concert. This removes the job and security pose callbacks in the correct order. Previously a second visit could invoke a pose recursively, causing WebGPU fallback or a stopped frame in WebGL 2.

## 3. Measurements

Chrome 131 on the Apple common-3 hardware adapter, first person, wet WebGPU, 960 × 540, quality 1. Each build ran three warmed 30-second passes. The intervals measure time between scene draw calls. The cold figure includes launching Chrome, loading the island and waiting for the lighting and tracing data.

| Measure | Release | Tidal preview |
| --- | ---: | ---: |
| Cold startup | 4,314 ms | 4,309 ms |
| Median frame interval by run | 8.2 / 8.2 / 8.2 ms | 8.2 / 8.3 / 8.2 ms |
| 95th percentile by run | 9.9 / 9.7 / 9.7 ms | 10.0 / 9.8 / 9.7 ms |
| Asset bytes | 106,325,093 | 106,397,893 |

The median of the three 95th percentiles rose about 1%, within the 5% target. The gallery and screen updates added 72,800 bytes. These timings cover a continuous walk. They exclude the later fix to leaving Free Roam.

The reflection harness now includes `harness.places.tidal`. Run `tools/gpu/rays.html` from a local server rooted at the repository. For the comparison use 320 × 180, quality 1, the gold cue, rain on, a 48-sample reference and 31 additional frames. Across 21,556 traced pixels, the harness error changed from 0.592 to 0.591 and flicker from 0.0367 to 0.0361. The wet view still underestimates mean reflected luminance (0.143 against 0.184 in the reference). Check that difference before changing the global reflection filter.

## 4. Release scope

The [release checks](HANDOFF.md#release-checks) passed locally for all 21 suites, WebGPU device recovery, dry WebGL 2, Tidal day and midnight, the MainStage control and the portable build. Touch coverage uses Chrome emulation at 390 × 844 and 844 × 390. Physical phones remain untested. Production is unchanged. Keep the stage design specific to Tidal and measure each venue separately before extending the lighting work.
