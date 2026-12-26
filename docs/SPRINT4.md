# Sprint 4 · Release rehearsal, on the web

Scope for the browser game served from `dist/`. No Windows, Electron, Steam or other packaged builds, so the depot, overlay, store and second PC tasks in [REALISM.md](REALISM.md) are out. `desktop/` and `tools/edition/` stay as they are.

**Content is frozen.** No new jobs, incidents, places, upgrades or effects. Every change fixes a defect, makes a limit measurable, or helps somebody release and recover the game. A defect is only fixed when a test fails without the fix. Small, contained changes beat rewrites.

The sprint ends with a release candidate on `develop` and a written recommendation. Merging to `main` publishes the site and is the owner's decision. Nobody merges, tags or deploys.

## Ownership

Three people work in the same checkout at the same time. Edit only your own files. A defect elsewhere goes to its owner through your report, with a way to reproduce it. New files go to whoever creates them.

| Owner | Files |
| --- | --- |
| Story | `missions*.js`, `jobs.js`, `job-*.js`, `sandbox.js`, `tools/finale-play.mjs`, `tools/dev/finale.mjs`, `tools/tests/{jobs,campaign,finale,playthrough,contracts,switching,sandbox,saves}.mjs`, new `tools/tests/golden.mjs` and `tools/tests/golden/`, `docs/CAMPAIGN.md` |
| World | `incidents.js`, `incident-*.js`, `island*.js`, `systems.js`, `heat*.js`, `guards.js`, `pursuit.js`, `brawl*.js`, `vehicles.js`, `garage.js`, `ride-*.js`, `game*.js`, `soak*.js`, `arsenal.js`, `journey.js`, `view.js`, `lighting.js`, `crowd.js`, `gpu/`, `tools/tests/{heat,vehicles,island,incidents,games,soakers,brawl,tidal}.mjs`, new `tools/tests/stress.mjs`, new `tools/dev/soak.mjs`, `docs/{sandbox,RENDERING,gpu}.md` |
| Release | `crew-room.js`, `app.js`, `index.html`, `*.css`, `hud.js`, `phone.js`, `roam-ui.js`, `directions.js`, `actions.js`, `controls.js`, `gamepad*.js`, `radio.js`, `soundscape.js`, `effects-audio.js`, `settings.js`, `credits.js`, `vercel.json`, `tools/dev/opening.mjs`, new `tools/dev/release.mjs`, `tools/tests/{hud,controls,settings,crew}.mjs`, new `tools/tests/release.mjs`, `README.md`, new `docs/RELEASE.md`, new `docs/ASSETS.md` |

`tools/test.mjs` finds new suites by itself. Nobody edits it. This file belongs to the lead.

## Work

**Story**

1. Golden saves made by the real builds at `b61fad0` (live today), `9e40179`, `a18f9c6` and `46d1cac`: a new game, each act boundary, mid-job checkpoints and each ending. Every one loads in the current build, keeps its progress and can be played to the credits.
2. The ending matrix: three endings by both resolutions, on new and migrated saves, then a replay that changes neither the first ending nor the first choices.
3. Every step of every job and contract survives arrest, knockout, walking off, reload and giving up. No dead ends, no line of dialogue that can be missed and is needed to continue.
4. A seeded trace of a whole playthrough, compact enough to commit, so an accidental change of behaviour fails a test.

**World**

1. Stress: pursuit, arrest, race, fight, incident, job and scene exit started on top of each other in seeded random order. Afterwards the counts of people, props, listeners, vehicles and borrowed guests match a fresh world.
2. A two-hour simulated soak across crowds, boats, fights and venues, with memory, counts and step cost at the start and end.
3. Rendering faults: a lost WebGL context, a lost WebGPU device, no WebGPU, no WebGL 2, and a hidden tab, each ending in a playable game or a clear message. Compare endings on both renderers.
4. Bring the crowd cross-fade inside its 5% limit in software or switch it off by default. Check the three quality presets on the worst views.

**Release**

1. Play all twelve jobs and six contracts in a real browser with real input. Keyboard, touch and a simulated controller each cover the whole story between them, plus unplugging and swapping devices in the middle of a job.
2. The browser as a platform: reload, back and forward cache, two tabs on one save, blocked, full and cleared storage, slow and failed downloads, offline after loading, suspended audio.
3. Updating. A player with the live version open, or cached, when the new one is published must never run a mix of both. Check cache headers, module loading and recovery on a local server that behaves like the host.
4. A clean checkout serves the same files, and a script lists them with sizes and hashes. An asset list covers every image, sound, font, model and data file with source, licence and what is unknown.
5. Subtitles, credits, notices and text complete and legible at every size already supported.
6. `docs/RELEASE.md`: checks, how to publish, how to roll back, known issues, and a short script for a playtest with a new player.

## Contract

No new events or methods between owners. Existing ones in [SPRINT3.md](SPRINT3.md) keep their names and meaning. Saves stay readable by the build that is live today where possible, so a rollback does not lose progress. Where that is not possible, say what is lost.

## Status

Complete as a release candidate for `develop`. Not published.

**Checked on the combined tree.** All 39 Node suites pass, including saves from four earlier builds, the ending matrix and 355 job steps under five kinds of interruption. In Chromium with software graphics, the update and platform rehearsals, the crowd ending with a reload in the blackout, and Dead Air with a device swap pass without browser errors.

**Checked by the owners of each part.** All 18 jobs and contracts in Chromium with keyboard, touch and a simulated controller. A two-hour simulated soak. All three endings on WebGL 2 and WebGPU. 25 display and text combinations.

**Fixed at the end.** Retrying the timed fuse run in Dead Air starts beside Vera instead of across the island. The camera no longer keeps shaking when Free Roam is left during an arrest. Both have tests in `tools/tests/switching.mjs`.

**Recommendation: ready for `develop`, not yet for `main`.** Before publishing:

1. Answer the four rights questions in [ASSETS.md](ASSETS.md).
2. Open a Vercel preview and check that files under the release path load and the old root script addresses return 410. This routing has only been tested on a local imitation of the host.
3. Play on a real phone, with a real controller, on an ordinary graphics card, and in Safari and Firefox.
4. Run the short playtest in [RELEASE.md](RELEASE.md) with somebody new to the game.

**Known limits.** Rolling back to `b61fad0` discards active checkpoints, contracts and crew, incident and island progress on its next save. Tabs already open on the old version lack the new save protection. The 93 minute story length is a simulated walking player, 73 when sprinting. The crowd's level of detail can switch visibly because the cross-fade is off by default.
