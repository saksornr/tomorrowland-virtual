# Free Roam and WebGPU release

The six handoff workstreams are integrated. The site serves `dist/` directly.
Vercel builds production from `main` at [tomorrowland.saksorn.com](https://tomorrowland.saksorn.com/).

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
