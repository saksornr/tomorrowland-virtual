# Free Roam and WebGPU release

The six handoff workstreams are integrated. The site serves `dist/` directly.
Vercel builds production from `main` at [tomorrowland.saksorn.com](https://tomorrowland.saksorn.com/).

The [four-week Steam plan](REALISM.md) covers campaign development and release gates.
The [Sprint 2 notes](SPRINT2.md) cover the reactive island, endings and settings in the web game.
The [rendering notes](RENDERING.md) track the crowd and reflection work on `develop`.

## Local preview · Tidal at sunset

Production remains at `b61fad0`. The [Tidal plan and results](PLAN.md) cover
the local changes, camera positions, frame timings and remaining checks.
Serve `dist/` as described in the [README](../README.md). Open
`#roam/sunset/eyes/tidal` at eye level or `#tidal/sunset` for the full stage.
Press **V** for island sound and **H** to hide the controls. On WebGPU,
turn on **After the rain** to see the shell reflected in the paving.

- The glass centerpiece, animated LED blades, paving and crowd share the
  stage cue. The visible surface and secondary ray hits use the same
  functions from `dist/tidal.js`. The existing island bake still matches.
- Walk from Tidal Taps past the security post. The promenade is open.
  Marigold Road is beside the tents and retains its saved ID, `mural-7`.
  The two suspended speaker arrays now drive Tidal's sound on the island.
- Reproduce the 30-second approach with `node tools/dev/tidal.mjs /tmp/tidal --wet`.
  Use `--clip --hd` for video and sound or `--bench` for three timed passes.
  Chrome and Playwright are required. Keep recordings outside `dist/`.
- All 21 suites passed. Native Chrome passed WebGPU, WebGL 2 recovery
  and offline startup. The next device check is a physical phone.
  Keep the shell artwork local to Tidal. Review the remaining reflection
  error before extending the lighting treatment to another venue.

## Playing

- Open [Free Roam at sunset](https://tomorrowland.saksorn.com/#roam/sunset).
  Use **K** or the phone for the 12 jobs, games, garage, shops and stats.
  The passport map and radar share the same filters and objective route.
- Starting a circuit or water slalom puts you in the course vehicle.
  The race clock counts up. Timed challenges count down. For Hoops, Knock Em
  Down and Ring The Bell, use the attack button as the meter reaches gold.
- The West Gardens boxing ring has six ranked opponents. First Aid tents
  restore health. Security chases can end in a fine and confiscation.
- Keys **1–7** select hands and water toys. Visit the Soaker Shack for
  equipment, Fizz Bar for special water and Splash Zone for team matches.
- See the [controls and player guide](../README.md) and [sandbox design](sandbox.md).

## Rendering

Hardware WebGPU runs the frame in `dist/gpu/scene.js`. Opaque surfaces feed
ambient lighting and reflection tracing. Half-resolution beams and transparent
objects follow, then the post-processing pass resolves the canvas. Beam layers
must be assigned before the first surface pass collects the transparent list.

Settings remembers **Ray tracing** and, on WebGPU, **After the rain**. The
latter starts off. A quality change or a switch between wet and dry paths
invalidates the previous frame history.

Automatic selection falls back to WebGL 2 on a fresh canvas if the GPU fails.
For diagnosis use `?renderer=webgpu` or `?renderer=webgl` before the hash.
Use `?debug` to inspect `tmr.world.byId` in Free Roam. See the [GPU notes](gpu.md).

## Release checks

1. Run `node tools/test.mjs` for the scripted suites. The games suite tests
   race starts and stall input with every system installed.
2. With Playwright and hardware-accelerated Chrome available, run
   `node tools/dev/webgpu.mjs`. It checks automatic selection, traced frames,
   puddles, quality changes, simulated device loss and the phone after recovery.
3. Inspect `#roam/day`, `#roam/sunset` dry and wet, `#roam/midnight`,
   `#mainstage/sunset` and `#tidal/sunset`. Check both touch orientations.
   Serve the repository root locally to access `tools/gpu/rays.html` for
   reference comparisons. Serve only `dist/` for the public site.
4. Run `node tools/portable.mjs /tmp/TMR-Lands-final.html` to validate
   imports and assets and generate the self-contained build outside the repo.
5. Verify the production deployment SHA against `main` and load the public
   address in a fresh browser session.
