# Sprint 3 · A longer story, side work and polish, on the web

Scope for the browser game served from `dist/`. No Windows, Electron, Steam or other packaged builds, so the Steam, depot, Cloud and store tasks in [REALISM.md](REALISM.md) are out. Achievements become milestones in the ledger. `desktop/` and `tools/edition/` stay as they are.

Sprint 2 left a complete story that takes about 36 simulated minutes. The first goal is a story worth 90 minutes. The second is an island with something to do between jobs. Length must come from new decisions, places, scenes and twists. Longer walks, longer holds, larger item counts and repeated steps do not count.

## Ownership

Three people work in the same checkout at the same time. Edit only your own files. If you need a change elsewhere, use the contract below or report it. New files go to whoever creates them, using the prefixes here.

| Owner | Files |
| --- | --- |
| Campaign | `missions.js`, new `missions-*.js`, `jobs.js`, `job-*.js`, `sandbox.js`, `tools/finale-play.mjs`, `tools/dev/finale.mjs`, `tools/tests/{jobs,campaign,finale,playthrough,sandbox,saves}.mjs`, new `tools/tests/contracts.mjs`, `docs/CAMPAIGN.md` |
| Island | `incidents.js`, new `incident-*.js`, `island-*.js`, `systems.js`, `heat*.js`, `guards.js`, `pursuit.js`, `brawl*.js`, `vehicles.js`, `garage.js`, `ride-*.js`, `game-*.js`, `games.js`, `soak*.js`, `arsenal.js`, `view.js`, `lighting.js`, `crowd.js`, `gpu/`, `tools/tests/{heat,vehicles,island,games,soakers,brawl,tidal}.mjs`, new `tools/tests/incidents.mjs`, `docs/sandbox.md`, `docs/RENDERING.md` |
| Player | `crew-room.js`, new `crew-*.js`, `app.js`, `index.html`, `style.css`, `hud.*`, `phone.js`, `roam-ui.js`, `actions.js`, `controls.js`, `gamepad.js`, `radio.js`, `soundscape.js`, `effects-audio.js`, `settings.js`, `credits.js`, `tools/dev/opening.mjs`, `tools/tests/{hud,controls,settings}.mjs`, new `tools/tests/crew.mjs`, `README.md` |

`tools/test.mjs` finds new suites in `tools/tests/` by itself. Nobody edits it. `docs/SPRINT3.md` belongs to the lead.

## Work

**Campaign**

1. Deepen the eleven thread jobs and the finale until the measured critical path averages at least 90 simulated minutes in `tools/tests/playthrough.mjs`. Report the real number if it falls short, and never slow the simulated player to reach it.
2. Six optional contracts, two per thread: pirate transmitter search and ferry relay (Sound), costume recovery and lantern parade (Colours), pier evacuation and night market convoy (Street). Each has its own mechanic, at least one choice with a consequence, checkpoints and a replay.
3. A crew room beat in the story: any two finished introductory jobs open it.

**Island**

1. Six repeatable incidents in Free Roam: stalled cart, runaway soundcheck, missing dancer, mural rescue, broken generator, diverted ferry. One at a time, with cooldowns, a clear ending whether the player helps, fails or walks away, and full clean-up of people, props and hooks.
2. A balanced economy: payouts, repair costs, discounts and replay farming, measured in coins per minute for every source.
3. Rendering: compile shaders before they are first seen, cross-fade crowd detail, then R6 or the R1 follow-up from [RENDERING.md](RENDERING.md) if time remains. Nothing ships without a before and after measurement.

**Player**

1. The crew room: a place on the island with upgrades that cost coins and change play, messages from allies that react to what happened, and a completion ledger with 15 milestones.
2. Distinct sound at the tent, pier, plaza and stage from bounded early reflections or a short reverb (R5), with a dry fallback.
3. First load: gallery art loads when it is opened. Measure requests and bytes before the player can move.
4. The whole interface with only a controller and with only a keyboard, including shops, map, phone, crew room and ending. Legible at 720p, ultrawide, 4K and 125–200% text.

## Contract

Everything is optional to its readers: use `?.` and a default, so each part works before the others land. `incidents.js` and `crew-room.js` exist as empty registered systems.

**Campaign provides** on `world.byId.jobs`
- Contracts are ordinary entries in the job list with `contract:true` and ids `sound5`, `sound6`, `style5`, `style6`, `street4`, `street5` in the order listed above. They never count towards a thread reward or the finale's requirements. `isDone(id)`, `flags`, medals and the `job` event work the same.
- `running`: true from accepting a job until it is done, failed or given up.
- `ledger()`: `{story:{done,total},contracts:{done,total},medals:{gold,silver,bronze},routes:{done,total}}`. `routes` counts distinct committed choices ever finished, including on replays.
- `crewRoom`: true once any two of `sound1`, `style1`, `street1` are done. Event `crew` `{open:true}` once when this first happens.
- Event `payout` `{job,amount,first}` after a job pays.

**Island provides** on `world.byId.incidents`
- `active`: `null` or `{id,title,objective,x,z,state}`. `ledger()`: `{finished:{[id]:count},total}`.
- Event `incident` `{id,state,title,objective,reward?}` with `state` `started`, `step`, `done`, `failed` or `gone`.
- None starts while `jobs.running`, during a pursuit, in custody, aboard a boat, or within 60 s of the last. Starting a job ends one as `gone`.

**Player provides** on `world.byId.crew`
- `open`, `owns(id)`, and `perk(name)`, a number that defaults to 0 for unknown names. Readers write `world.byId.crew?.perk?.('repair')??0`.
- `discount` (0 to .2, all shops), `repair` (0 to .5, quicker vehicle repair), `cover` (0 to .3, longer disguise), `delivery` (0 to .25, more time on timed deliveries), `firstaid` (0 to .5, cheaper first aid). Island applies the first, second, third and fifth. Campaign applies `delivery`.
- Event `upgrade` `{id}`.

**Saves.** Every existing Sprint 2 save must load without loss: finished jobs, cash, choices, ending, checkpoint. A checkpoint in a step that no longer exists restarts that job from its briefing and says so. Each system keeps its own small validated object under its own id.

## Status

Implemented on `develop`. All 36 suites pass with `node tools/test.mjs`.

- **Story length.** Gate to credits averages 93 simulated minutes at walking pace, up from 36. A copy of the simulated player that sprints most free travel averages 73. Both know the route and every puzzle answer, and let each line play for its full reading time. In the browser, a script that sprints and skips every line finished One Two, One Two in 2.1 minutes of game time, against 6.6 in the table. No person has been timed yet.
- **Contracts and incidents.** Every incident ending and interruption is tested. Every contract is finished by both choices, reloaded after the choice and given up before it. A reviewer also ran one-off checks of 45 checkpoint reloads and 66 arrests and knockouts during contracts, all of which recovered.
- **Fights.** Measured again on this sprint's build with 100 seeded starts each, an average simulated player wins 81% of first attempts in Eight Counts and 64% in The Last Set.
- **Pay.** Story jobs now pay about 40 coins a minute the first time and 60% of that on a replay, so the story keeps pace with races and incidents.
- **Browser.** The three opening jobs finish with a keyboard and with touch in landscape. The `solo` ending passes on WebGPU and `crowd` on WebGL 2, each with a reload in the blackout.
- **Sprint 2 saves.** 265 saves made by the Sprint 2 build load without loss.

An independent review before release found nine issues, all fixed: outer-island checkpoints that trapped a timed delivery, a dance started under arrest that stopped the player walking, Coastal Run starting on top of other activities, replay credits describing the first ending, ferry routes pointing back to the pier, pins starting another job, paint lost on borrowed rides, property descriptions, and claims in these notes.

Open:

- The crowd cross-fade exceeds the 5% frame time limit in three of four software comparisons (5.8–8.3%). It needs a timing run on a real graphics card.
- R1 follow-up and R6 in [RENDERING.md](RENDERING.md) were not started.
- Every job and contract is played by script in Node. In a browser only the opening jobs and the finale have been played through.
- First-time players, physical phones and controllers, and a listening test for the location sound.
