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

Implemented on `develop`. All 26 suites pass with `node tools/test.mjs`.

- `tools/tests/finale.mjs` plays every ending from the first conversation to the credits in Node, with all real systems.
- `node tools/dev/finale.mjs crowd /tmp/out` does the same in Chrome, with a reload in the blackout and captures. Also `guards` and `solo`, and `--gpu` for WebGPU. Playwright is required.
- Mission fights now use `brawl.fighter` and `brawl.engage`. They used to call a function that did not exist, so nobody fought back.

Open: hardware frame times, physical phones and controllers, listening to each audio channel, and playtests with people who have not seen the game. No measured campaign length yet.
