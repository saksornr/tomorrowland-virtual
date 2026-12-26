# Sprint 2 · A reactive island, on the web

Scope for the browser game served from `dist/`. No Windows, Electron, Steam or other packaged builds. `desktop/` and `tools/edition/` stay as they are.

A fresh player must be able to go from the gate to the credits in a browser tab, in any thread order, with nothing but the game's own prompts. What they do changes the five stages, who helps in the blackout and how the island feels afterwards.

## Ownership

Three people work in the same checkout. Edit only your own files. If you need a change elsewhere, use the contract below or report it.

| Owner | Files |
| --- | --- |
| Campaign | `missions.js`, `jobs.js`, `job-*.js`, `sandbox.js`, `tools/tests/jobs.mjs`, new `tools/tests/campaign.mjs`, `docs/CAMPAIGN.md` |
| Island | new `island-control.js` and `island-*.js`, `systems.js`, `heat*.js`, `guards.js`, `pursuit.js`, `vehicles.js`, `garage.js`, `ride-*.js`, `soak-shop.js`, `show.js`, `view.js`, `lighting.js`, `gpu/`, `signs.js`, `tools/tests/heat.mjs`, `tools/tests/vehicles.mjs`, new `tools/tests/island.mjs`, `docs/sandbox.md` |
| Player | `app.js`, `index.html`, `style.css`, `hud.*`, `phone.js`, `roam-ui.js`, `actions.js`, `controls.js`, `gamepad.js`, `radio.js`, `soundscape.js`, `effects-audio.js`, new `settings*.js`, `credits.js`, `tools/tests/hud.mjs`, `tools/tests/controls.mjs`, new `tools/tests/settings.mjs`, `README.md` |

## Contract

Everything is optional to its readers: use `?.` and a default, so each part works before the others land.

**Campaign provides** on `world.byId.jobs`
- `flags`, `isDone(id)`: existing committed facts. `vance` is `poster` or `security`.
- `ending`: `null`, `'crowd'`, `'guards'` or `'solo'`. Set by the first finished finale and never changed by a replay. Old saves with a finished finale derive it from `flags.vance`, otherwise `solo`.
- Events: `cue` `{id,job,ending?}` with `id` `dark`, `backup`, `show`, `credits` or `clear`. `clear` is sent if a finale run ends early, so nobody stays in the dark. `ending` `{id,first}` once per finished finale, after it is saved.
- Existing `job` event on start, step, done and failed.

**Island provides** on `world.byId.island`
- `venues`: `[{id,name,x,z,control}]` for `sunspire`, `grove`, `tidal`, `bloom`, `afterglow`. `control(id)` returns `'nimbus'`, `'contested'` or `'free'`. Derived from finished jobs and saved.
- `power`: `'main'`, `'dark'` or `'backup'`. Not saved. Driven by `cue`.
- `dispatch(kind)` with `'crowd'` or `'guards'` sends allies to MainStage; returns whether it could. `dismiss()` sends them home.
- Events: `venue` `{id,control,previous,reason}` and `power` `{state,previous}`.

**Island provides** on `world.byId.heat`
- `conceal(seconds,reason)`: wear a disguise, capped. Crimes in view, or a guard close by for long, end it. Returns whether it worked.
- `awareness`: `{state,suspicion,area,disguised,exits}`. `state` is `'clear'`, `'noticed'`, `'searching'` or `'chase'`, `suspicion` 0 to 1, `area` `{x,z,r}` or null, `disguised` seconds left, `exits` up to three `{x,z,label}`.

**Island provides** on the view (`view.js`)
- `frameLimit(fps)` with 0 for none, and `renderScale(value)` from .5 to 1. Player calls both from settings.

**Player provides**
- Credits overlay on `cue` `credits`, always skippable, returning to Free Roam.
- Feedback for `awareness`, `venue` and `power` in the HUD and map, and the settings that call the view.


## Status

Implemented on `develop`. All 32 suites pass with `node tools/test.mjs`.

- `tools/tests/finale.mjs` plays every ending from the first conversation to the credits in Node, with all real systems.
- `node tools/dev/finale.mjs crowd /tmp/out` does the same in Chrome, with a reload in the blackout and captures. Also `guards` and `solo`, and `--gpu` for WebGPU. Playwright is required.
- Mission fights now use `brawl.fighter` and `brawl.engage`. They used to call a function that did not exist, so nobody fought back.

## Finishing pass

The first pass landed the features. This one proves the whole campaign with the real systems and closes what is left of the week 2 plan. File ownership and the contract above still apply. `tools/finale-play.mjs`, `tools/tests/finale.mjs` and `tools/dev/finale.mjs` belong to Campaign.

| Owner | To finish |
| --- | --- |
| Campaign | A fresh save to the credits in all six thread orders with every real system, moving at walking speed. Repeated arrest and zero cash with the real security. Fight balance. A measured campaign length. |
| Island | Control, light programmes and crew costumes at all five stages, seen in a browser. A closing show that ends. The finale on WebGPU. A measured cost per frame, with fixes for what this sprint made slower. |
| Player | A clear way to start or continue the story. The opening jobs played with real key, pad and touch events. Every audio channel measured. A visible warning when saving fails. |

Results:

- All six thread orders reach the credits with the real systems. Nine arrests along the way all recover.
- The critical path is about 36 minutes. The target was 90 to 150, so this is still open.
- The three opening jobs finish with keyboard and mouse, touch in both orientations and a simulated pad.
- The closing show ends 30 seconds after the credits. The `crowd` ending passes on WebGL and `guards` on WebGPU. `crowd` and `solo` have not been played on WebGPU.
- A damaged save is copied to `tmr.damagedStory`, and saving then carries on.

Needs people or hardware, so not part of this pass: first-time playtests, physical phones and controllers, and frame times on a consumer graphics card.
