# Handoff

Work on two goals: a realistic WebGPU renderer, and an open-world Free Roam with
vehicles, fights, water guns, a wanted level, jobs and games. Everything is on
branch `claude/happy-goldberg-4dvhpe`. `main` (the live site) is unchanged.

## What the owner decided

- Renderer: full WebGPU, with ray-traced reflections, wet ground, soft shadows,
  volumetric light, temporal anti-aliasing and GPU particles. Browsers without
  WebGPU keep the WebGL version.
- World: keep the current island, with small vehicles and more to do.
- Play: fist fights, vehicles, races, stunts, deliveries, cash, security chases
  with stars where being caught costs money, and several water guns with places
  to refill. Cartoon knockdowns. No firearms or blood.
- Release: merge to `main` once, when everything is finished and tested. Vercel
  deploys `main` to https://tomorrowland.saksorn.com/. It is not finished yet.

Tone rules are in `docs/sandbox.md`, the renderer design in `docs/gpu.md`.

## State

| Part | State |
| --- | --- |
| WebGPU backend (`dist/gpu/glsl.js`, `device.js`) | Runs the game with `?renderer=webgpu`. Same look as WebGL, no better yet, so WebGL stays the default |
| Reflections (`dist/gpu/rays.js`) | Runs on its own test page only. Not connected to the game |
| Post-processing (`dist/gpu/post.js`) | Runs on captured frames only. Not connected to the game |
| Material outputs, puddles, traced water (`#ifdef GPU` in the shaders) | Written, never run. Off while `renderer.surfaces` is false |
| Vehicles | Cart driven in the browser. Other kinds only in Node tests |
| Heat and security | Stars seen in the browser. Chase, arrest and fine pass Node tests |
| Fist fights | Node tests pass; one knockdown seen in the browser. Ring is a stub, tents have no models |
| Water guns | Connected; the pump equips in the browser. No spray seen in a screenshot yet, no tests. Shops missing, so only the pistol can be obtained in play |
| HUD, phone, controls, sounds | Seen in the browser. No HUD test |
| Jobs | 12 jobs and their engine are written. `dist/jobs.js` is a stub, so none can be played |
| Races, mini-games, shop, collectibles | Not started. `dist/games.js` is a stub |

The README and the in-game guide already describe jobs, games and shops. Correct
them if those parts are not finished before release.

## Next steps

1. **Traced WebGPU frame.** Write `dist/gpu/scene.js` and use it in `view.js` in
   place of `lens` when the renderer is WebGPU. Order per frame:
   `renderSurface` (G-buffer) → `post.ambient` → `rays.encode` → light beams at half
   size (layer 2) → `renderOver` for transparent objects → `post.encode` to the
   canvas → `nextFrame`.
   - Set `renderer.surfaces=true` before the first draw and `hdr` to 1. Pass
     `linear`, `now` and `last` (this and the previous unjittered
     view-projection) in the pass options; `device.js` reads them, and nothing
     sets them yet.
   - `renderSurface` and `renderOver` have never been run. Expect shader errors.
   - Materials now write motion themselves through `gWorld` for sky and sea.
   - Multiply-blended decals (`underfoot.js`, `puppet.js`) need squaring in linear light.
   - `post` wants `pov:1` in Free Roam. Read `post.history` again every frame.
   - Rays are 5-11% darker than the reference, and sharp puddles blur at quality 1.
   - Then make WebGPU the default on real GPUs in `chooseDevice()` (`app.js`), with
     a fallback to WebGL if the first frames fail. No real GPU has been tried.
2. **Jobs.** Write `jobs.js` around `Run` in `job-run.js`, with givers, rewards and
   saving, then a scripted player test.
3. **Games.** Races, slalom, ramps, collectibles, boxing ring (`brawl-ring.js`).
4. **Water guns.** Soaker Shack, Fizz Bar, Splash Zone and `tools/tests/soakers.mjs`.
   Heat calls `confiscate()` on arrest, which soakers does not have.
   There are 7 tools but keys 1-6.
5. **Look at everything in the browser:** guards' arm poses and tent, drone, jet ski,
   every vehicle, first person, touch sizes, gamepad (RT/LT do not drive yet),
   frame rate. Nonstop fighting reaches 4-5 stars in about 15 s, which may be harsh.
6. **Release.** Run all tests and `node tools/portable.mjs` (not confirmed since the
   changes), then merge to `main` once and check the live site.

## Tools

- `node tools/test.mjs [suites]`: all suites side by side, about 30 s.
- `OUT=/tmp node tools/dev/smoke.mjs`: plays the gun, cart and heat systems in Chromium.
- `OUT=/tmp node tools/dev/compare.mjs '#roam/day' name 480x270 '' gpu`: a screenshot in
  one renderer (`gl`, `gpu`, or both when left out).
- `tools/gpu/*.html`: test pages for reflections and post-processing.
- `tools/dev/dawn/`: scratch scripts that ran the reflections in Node (npm `webgpu`).
  They may contain paths from the old session and need editing.
- `?debug` exposes `tmr` (with `tmr.world.byId`) in the console.
