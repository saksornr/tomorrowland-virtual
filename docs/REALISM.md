# The Last Set • Four weeks to a Steam release candidate

Working title and production proposal for `develop`. Four consecutive Monday–Friday sprints, 20 working days. The target is a paid, offline, single-player Windows x64 game. Week four ends with a release decision. The actual sale date depends on clearance, testing and Steam approval.

## What the player buys

Club Nimbus plans to cut the festival's last song and ferry the crowd to its own party. Start as a runner at the gate. Find a crew, earn access to the five stages, outwit security and keep the island powered. When the lights go out, the friends you made and the evidence you collected determine who answers the radio.

The open-world reference is player freedom. A player can take a job, steal away by boat, draw a pursuit, lose witnesses in the crowd, spend winnings on gear and return to a changed venue. Keep the island, cast, dialogue, missions and art original. Stay on the existing island. Build density through connected systems.

- **Act I · Gate shift.** Open with a playable arrival. Complete any two introductory jobs to access the crew room. Keep all three threads available. Give the player a first choice within ten minutes.
- **Act II · Take back the island.** Work Sound, Colours and Street in any order. Move the existing street1 prerequisite for sound4 to an optional assistance check. Each thread has a signature job with three routes that rejoin at a checkpoint. Six new optional jobs supply allies and shortcuts.
- **Act III · Blackout.** Restore the generator, handle the crowd and confront Vance. Three outcomes change the closing show, messages and post-game patrols. Resume Free Roam after credits. Allow replay without overwriting the original ending.

Target 12 expanded story jobs, six new contracts, six repeatable encounters, five reactive venues and three endings. Target 90–150 minutes for a first campaign and four hours with optional content. Existing job par times total about 32 minutes. Record actual playtests before making any duration claim. No multiplayer, additional city, licensed celebrity appearances or online music dependency in this release.

## Staffing, dependencies and deadlines

Assume five full-time owners plus part-time production, art, audio and QA support. Each table cell is one work package with a one-person-day budget, including tests. Each row's ID plus column identifies the ticket, for example W2.3-S. The fifth day each week is for integration, playtesting and fixes. That gives 80 task-days and 20 integration days. This is an aggressive capacity assumption. Re-estimate after the first packaged build and move the sale date if staffing or content production falls short.

| Code | Owner | Primary code and responsibility |
| --- | --- | --- |
| C | Campaign | missions.js, jobs.js, job-run.js, job-steps.js, dialogue and endings |
| S | Simulation | sandbox.js, job-rules.js, vehicles, heat, games, cast and economy |
| P | Platform | New desktop package, app.js, saves, Steam integration and build pipeline |
| W | World | Island art, lighting, rendering, soundscape, asset provenance and performance |
| Q | UX and test engineering | Controls, phone, HUD, accessibility, harnesses and player tests |

**Order of work.** Agree on save and event formats on day one. Persistent facts unlock world reactions and mission variants. The desktop shell unlocks hardware profiling and depot testing. Original assets unlock store capture. A playable ending, an audited build and an approved store checklist unlock build review. Keep a nightly installable build and record commit, build ID, settings, test machine and failed checks.

### Start the Steam clock before production

- Producer records partner verification, App ID, fee date, earliest eligible release, tax and bank status. Valve's [Steam Direct page](https://partner.steamgames.com/steamdirect) and [onboarding documentation](https://partner.steamgames.com/doc/gettingstarted/onboarding) give different waiting periods. Budget 30 calendar days from payment and confirm the date in Steamworks. Allow at least two weeks of public Coming Soon visibility.
- Prepare original capsules, screenshots, gameplay footage, supported languages, pricing, system requirements and a contact address. Submit the store page before the sprint if possible. Valve [recommends at least seven business days](https://partner.steamgames.com/doc/store/Review_Process) for each review. Target build submission by day 12 if ready. A missed review window moves launch.
- Maintain a manifest covering source, creator, commercial permission, evidence and replacement status. Include the photo-derived MainStage, names, likenesses, voices, footage, fonts, mocap, music and gallery images. Review vendor notices and complete the [Steam content survey](https://partner.steamgames.com/doc/gettingstarted/contentsurvey) for shipped AI-assisted assets, including generated voices where applicable.
- Produce a separate commercial package from an allowlist. Preserve the browser project. Exclude unapproved festival branding, artist listings, embeds, personal URLs and hidden media from the depot. Block sale while any shipped item's status is unknown.

## Sprint 1 · A playable Windows campaign slice

Deliver a complete job that can be finished three ways, interrupted and resumed offline.

**Development status** · The [campaign implementation](CAMPAIGN.md) and [desktop prototype](../desktop/README.md) are available on `develop`. The packaged client launched in Linux Electron. Native Windows acceptance is open.

| Work | Evidence and remaining checks |
| --- | --- |
| Campaign and simulation | All three Wrong Drum routes and named checkpoints covered in the jobs suite. Verify forced termination on Windows. Only this job supports mid-job restart. |
| Platform | Three disk slots, checksums, previous-generation backups, title and pause menus, and unsigned Windows x64 package. Same-origin migration only. A web save from another origin needs a separate transfer tool. |
| World | Sunspire replaces the main structure in the desktop client. Local radio and 15 fictional performances replace streaming. Browser gallery and baked WebGL reflection grids are excluded. Lighting and navigation outside the new structure still use shared island data. Replace placeholder album art and regenerate stage-specific captures after clearance. |
| Testing | 22 game suites, four shell tests, simulated controller navigation, WebGL restart, WebGPU timing capture at three positions and packaged startup passed. Windows GPU timing, physical input and native crash recovery remain open. |
| Commercial release | 56 files pending provenance review in the prototype inventory. Review code-generated artwork and audio separately. No store media cleared or submitted. Steamworks status unknown. |

| Day | C | S | P | W | Q |
| --- | --- | --- | --- | --- | --- |
| W1.1 | Map all 12 jobs, prerequisites, choices and reward IDs | Define typed events for alarm, witness, delivery and venue change | Pin Electron x64, sandbox renderer, serve local assets and deny external navigation | Inventory assets and replace the highest-risk stage silhouette with an original blockout | Capture baseline startup, frame times, saves and 21 suite results |
| W1.2 | Separate committed story facts from temporary Run flags | Build route triggers for a staff pass, crowd diversion or pursuit | Add three versioned slots, checksums, atomic replacement and backup | Install fictional venue signs, local radio and a fictional timetable | Build New, Continue, slot selection, pause and Quit with controller focus |
| W1.3 | Rewrite Wrong Drum for three routes with one handoff | Make confiscation, abandonment and arrest unwind mission props | Import old saves once, validate fields and recover interrupted writes | Add GPU timestamps and measure Tidal, gate and square on Windows | Add tests for missing fields, corrupt slots, migration and duplicate rewards |
| W1.4 | Save stable checkpoint IDs, route, cast and objective before handoff | Restore vehicle and NPC state once after restart | Produce an offline depot build with crash logs and a file manifest | Capture cleared gameplay for the store and check all gallery thumbnails | Script three routes, forced quit, restart, fail, retry and cash reconciliation |

**Friday demonstration.** Install on a clean PC with networking disabled. Complete each route, force quit at each checkpoint and recover from a damaged primary file. Award the drum reward exactly once per first completion. Verify title to desktop with only a controller. Record the store review status and unresolved asset count.

## Sprint 2 · A reactive island and a complete story

**Scope change** · Sprint 2 is built for the browser only. See [SPRINT2.md](SPRINT2.md). The desktop and Steam items in column P are on hold.

Make actions visible across venues. Finish the entire critical path before expanding optional content.

| Day | C | S | P | W | Q |
| --- | --- | --- | --- | --- | --- |
| W2.1 | Convert opening jobs to teach phone, travel, cash and choice through play | Persist Nimbus, contested and free control for five venues | Add resolution, borderless mode, frame cap, audio buses and safe defaults | Change signage, light cues and ambience with venue control | Add remapping, conflict handling, subtitles, text scale and hold toggles |
| W2.2 | Give Wet Paint disguise, dance diversion and service-lane approaches | Add sight-based witness memory, reporting delay and disguise limits | Wire controller hot-plug, focus loss, overlay pause and input recovery | Schedule shop shifts and crew arrivals, with fallback spawns | Surface search area, suspicion and safe exits without colour alone |
| W2.3 | Give Ramp Season road, waterfront and crew-assisted generator routes | Tune vehicle damage, recovery, impound cost and a free return option | Configure a private Steam test branch and reproduce clean installation | Finish original main venue, costumes, icons and local stage programs | Enumerate six thread orders with arrest, reload and zero-cash cases |
| W2.4 | Connect poster or security evidence to the blackout and author three ending states | Add ally dispatch, emergency power and post-game patrol changes | Save the ending separately from replay state and back up before credits | Stage blackout, backup lights, three closing cues and credits | Automate endings, replay isolation, post-game travel and a 60-minute NPC soak |

**Friday demonstration.** A fresh player reaches credits without console commands. A noticeboard photo recruits the crowd, a security handoff brings guards, and a player who declines help can finish using backup power. All six thread orders work. Repeated arrest never strands a player. Five first-time players attempt Act I unassisted, with at least four succeeding. Log every point where they ask for help.

## Sprint 3 · Side stories, progression and polish

Lock the feature list on Monday. Submit only a representative, cleared build containing every advertised feature. Optional work that misses the review build stays out of launch promises.

| Day | C | S | P | W | Q |
| --- | --- | --- | --- | --- | --- |
| W3.1 | Build two Sound contracts, pirate transmitter search and ferry relay | Add stalled cart and runaway soundcheck events with cooldowns | Validate Steam launch, ownership flow, offline restart and exit codes | Prewarm shaders, lazy-load gallery art and profile first entry | Capture launch footage, audit store claims and verify content survey |
| W3.2 | Build two Colours contracts, costume recovery and lantern parade | Add missing dancer and mural rescue events with deterministic cleanup | Freeze depot manifest, verify redistributables and submit eligible build for review | Measure wet reflections by brightness and isolate half-resolution and neighbour reuse | Run a full controller campaign, including shops, map, phone and ending |
| W3.3 | Build two Street contracts, pier evacuation and night market convoy | Add broken generator and diverted ferry events, with a single active event limit | Test optional Steam Cloud across two PCs, conflicting saves and offline reconnect | Add bounded early reflections at the tent, pier and plaza with dry fallback | Check route legibility at 720p, ultrawide, 4K and 125–200% DPI |
| W3.4 | Add crew-room upgrades, ally messages and a completion ledger | Balance payouts, repair costs, discounts and replay farming | Bind 15 optional achievements to verified milestones and deduplicate unlocks | Tune crowd detail transitions, directional spill and material response at Tidal | Profile five-minute drives and crowds, record stutters and retest device loss |

**Friday demonstration.** Finish each contract, leave each event halfway and verify cleanup after reload. Record completion time and player choices. Two hours of play must show no blocked jobs, duplicate payouts or accumulating actors. Compare build against store copy. If a review build changes materially, check resubmission requirements before release.

## Sprint 4 · Release rehearsal and launch decision

Freeze content. Fix defects on a release branch, keep a rollback build and retest the exact packaged bits.

| Day | C | S | P | W | Q |
| --- | --- | --- | --- | --- | --- |
| W4.1 | Replay the ending matrix with new and migrated saves | Stress simultaneous race, pursuit, arrest and scene exit | Rehearse update, uninstall, reinstall and save recovery | Test WebGPU on NVIDIA and AMD, then Intel fallback | Run keyboard, mouse, Xbox-style controller and hot-plug passes |
| W4.2 | Fix objective dead ends and missed dialogue triggers | Soak two hours across crowds, boats, fights and venue transitions | Test overlay, alt-tab, suspend, device loss and crash restart | Repeat worst-case routes after thermal warmup, tune presets | Run blind campaign tests, collect completion times and blocker reports |
| W4.3 | Verify subtitles, ending recap, credits and replay restrictions | Confirm vehicle, prop, witness and event counts settle after resets | Rebuild from a clean checkout, archive hashes and rollback instructions | Audit every packaged asset, notice, screenshot and audio source | Rerun all suites and test an update from the earliest private build |
| W4.4 | Verify golden saves at every act boundary | Verify seeded world traces against the release candidate | Install exact Steam depot on a second PC and rehearse rollback | Confirm final minimum spec and capture matching gameplay | Reconcile approvals, price, support links, known issues and release checklist |

**Friday decision.** Reserve the day for failed checks, retests and producer sign-off. If approved, release through Steamworks and monitor launch failures, save errors and progression reports. If blocked, hold the private candidate and record the failed check, owner and next test date. No automatic switch to Early Access.

## Release scorecard

| Evidence | Required result |
| --- | --- |
| Campaign | Six thread orders, three endings, nine signature routes and all shipped optional jobs pass. No progression blocker or duplicate first-clear reward. |
| Save integrity | Each checkpoint survives forced quit. Invalid data restores a backup or offers recovery without silently destroying the original. |
| Performance targets | On proposed GTX 1660 and RX 6600 test PCs at 1080p medium, median ≥60 FPS and 1% low ≥45 FPS. On Iris Xe at 720p low, median ≥30 FPS. Record CPU, memory, driver and settings. Publish only measured support. |
| Stability | No crash, data loss, persistent soft lock or severe input failure. After warmup, comparable scene memory grows less than 10% over two hours. |
| Controls | Controller-only and keyboard-only menu navigation, focus recovery, readable prompts and accessible subtitles. Offline campaign playable with no external media requests. |
| Distribution | Approved store and build, elapsed waiting periods, cleared manifest, complete notices, accurate survey, rollback tested and explicit release authorization. |

**Cut order.** Cut achievements and Cloud together with their store claims first, then extra shader work, then reduce optional events and contracts in pairs. Protect the playable endings, save recovery, offline controls, rights review and QA time. With a solo developer, use these four weeks for the first packaged slice and reschedule the remaining work after measuring throughput.

**Evidence to retain.** Run `node tools/test.mjs` on every integration. Run `node tools/dev/reflections.mjs --all` for rendering comparisons and `node tools/portable.mjs /tmp/island.html` for the separate web edition. The [rendering investigations](RENDERING.md) preserve the prior experiments. The browser build cannot establish Windows depot readiness.
