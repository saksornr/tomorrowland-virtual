# Free Roam campaign

Open the phone with **K** and select Jobs, or go to a gold marker and speak to the giver. At a decision, use the numbered options, choose on the phone or turn and use the interaction prompt. Gate friends can stand in for the player’s own character.

Any two of CJ’s cable, Mali’s crystals and Noi’s soup earn the crew room key. Bex calls when it opens. The Dispatch desk adds 25% to timed deliveries, including the race against the fake amp. Finishing Soup’s On first also gives the amp extra padding and more time. The three threads can be played in any order.

## Story jobs

The [job list](../dist/missions.js) defines prerequisites, first payments in coins and the choice flags below. Each row gives the routes for one job. The crew room ledger counts the individual answers, including those finished on replays.

| ID | Job | Requires | Coins | Unlock | Routes |
| --- | --- | --- | ---: | --- | --- |
| sound1 | One Two, One Two | — | 250 | crew_badge | cable → drum / spare · feed → live / local |
| sound2 | Wrong Drum | sound1 | 280 | — | drum → pursuit / badge / diversion · debt → tips / duel |
| sound3 | Clean Shot | sound2 | 235 | — | vance → poster / security · source → cover / witness |
| sound4 | Night Run | sound3 | 245 | radio_amp | valve → archive / band |
| style1 | Something Blue | — | 255 | crystal_charm | gems → race / steady · pattern → sky / sea |
| style2 | Petal Rush | style1 | 230 | — | garden → roots / cuttings |
| style3 | Eight Counts | style2 | 250 | — | floor → dance / fight · class → rain / new |
| style4 | Wet Paint | style3 | 405 | festival_colours | paint → disguise / dance / lane · colour → show / wear |
| street1 | Soup’s On | — | 260 | noodle_card | soup → scooter / walk · fare → bait / line |
| street2 | The Long Echo | street1 | 340 | — | broadcast → raw / edit |
| street3 | Ramp Season | street2 | 370 | spare_generator | generator → road / waterfront / crew · load → cart / flags |
| finale | The Last Set | sound4, style4, street3 | 1,000 | island_hero | backup → crowd / guards / solo · end → tape / fight |

Completing a thread grants `thread_sound`, `thread_style` or `thread_street`. Wrong Drum pays once. Story replays pay 60%, the finale 400 coins and contracts 40%, rounded to whole coins with a minimum of 15. The phone shows the amount for the current attempt.

### The sound

- **One Two, One Two** starts with the runaway cable drum at Lantern Row or the spare at security. Patch the tower, walk the monitor rings and catch the wiring plan. Bo’s ferry call is coming through the stage. Split the channels and give him a live count-in at Grove, or trace the line and set up a local speaker. Bring June to the sound desk.
- **Wrong Drum** starts west of the fountain if you tail the trolley. Stop when the thief looks round, retrieve the drum and lose security. Alternatively, sign it out with the crew badge or draw a crowd with a dance. Bring the drum back intact. The tuning key leads to Ploy. Slip past the lookouts to recover her tips or win back her kit in a drum battle. Keep the agents off her and lead the band to Grove.
- **Clean Shot** puts Vance’s picture on the noticeboard or in the hands of security. Trace the cloned press pager. Wear Vera’s vest and photograph her contact, or take her to identify him. Tidal’s crew opens the press lane if the venue is free. Shadow the mobile printer to discover what the counterfeit exit arrows cover up.
- **Night Run** pits the real amp against a fake. Take the loan cart or go on foot. The warmed-up valves pick up Dao’s old broadcast. Decide whether to rescue the recording or turn the studio over to Ploy’s band. The station remembers who got the room.

### The colours

- **Something Blue** starts with eight crystals. Race the sweepers or have Mali distract them for an untimed search. The crystals reveal a plan to hide Bloom. Cut the curtain for a canopy or make pennants for the ferry.
- **Petal Rush** leads to a salt leak at the nursery. Flush the roots or move the cuttings. Keep the hose clear of earlier stitches and watch where the rubber duck goes.
- **Eight Counts** lets you dance or fight for the floor. Mirror June’s footwork, expose the audition scam and give the first Bloom showcase to The Drizzle or the beginners.
- **Wet Paint** offers a cleaner’s coat and five panels to wash, a dance while Mali clears three panels, or three sprinkler valves and a pump. Use a cup up close if out of spray. Defend the rack from balloon throwers. Project the exit map or put it on the stewards’ backs, then get the models through to Afterglow. A free Tidal provides cover on the way.

### The street

- **Soup’s On** lends a scooter or lets you carry soup on foot. Slow down at the stops. Bogus ferry tickets lead to the wheel. Pose as a buyer or follow the queue to the seller. The old tab matters later.
- **The Long Echo** takes you from a taped call to the switchboard. Keep the whole call or edit out Vera’s voice. Freeing Grove removes the listeners guarding the radio booth. Carry the aerial alongside Bo and keep the span taut.
- **Ramp Season** starts with three ramp jumps and an escape. Bring the generator by road, take the launch from East Pier to Sunrise Pier, or ask Noi’s crew to move it. A day pass is free and the crew badge saves a trip. Drive the test cart and sound its horn at the microphone, or use the backup mic on foot. Follow the battery thief. Use the cart battery or signal with flags, then defend the load test. A free Afterglow supplies overalls for the battery run.

## The Last Set

Find out who sat in the third chair at Noi’s table. Recover the signed receipt, make a copy at Bloom and get the flag party to the only witness. Island Radio changes hands if Dao can finish the song she started nineteen years ago. Escort her to the wings. When Vance cuts the power, the first Clean Shot decision determines who answers the call.

| Evidence | Helper | Blackout | Afterglow | Last beat |
| --- | --- | --- | --- | --- |
| Noticeboard | Crowd | Cool one unit, throw four breakers | Lead the front row’s turn | The crowd takes the first verse |
| Security | Guards | Cool three units, throw one breaker | Sprint through Lek’s cordon | The stewards join the dance |
| Either or no evidence | Solo | Cool three units, throw four breakers | Wire the runway stars | Dao sings to the courier |

You can always decline help. Backup lights come on after cooling. The shorter objectives apply even if allies cannot spawn. Trace the stolen live feed, reverse the delay box at Tidal and bring Dao the real mic. Read the receipt before choosing a track. Play Kit’s tape or fight Vance’s crew, then throw the main switch.

## Optional contracts

[Side work](../dist/missions-contracts.js) has separate progress, medals and replay payments. The thread rewards and the finale require only story jobs.

| ID | Job | Requires | Coins | Choice and consequence |
| --- | --- | --- | ---: | --- |
| sound5 | Dead Air | sound1 | 85 | Follow the meter to the pirate transmitter. `transmitter` → `weather` races a fuse to security, `ferry` rewires the switches to share the hour. |
| sound6 | Ship to Shore | sound2 | 105 | Pilot the launch through the relay buoy. `relay` → `east` opens with the deckhands’ dance, `sunrise` gives the night crew a cover photo. |
| style5 | Lost Property | style1 | 80 | Identify the person carrying the hat at Bloom. `costume` → `mend` delivers a fragile brim to the wheel, `lend` chases the market’s hat in the wind. |
| style6 | Light Feet | style2 | 90 | Lead both lantern bearers clear of the red sprinkler rings. `parade` → `arch` opens the Afterglow dance, `pool` frames their reflection at the fountain. |
| street4 | All Ashore | street1 | 95 | Signal the dry lane on Sunrise Pier. `evacuation` → `porters` clears two workers, `vendor` also protects Ploy from salesmen on the way out. Lek takes the other party. |
| street5 | Closing Time | street2 | 115 | Lift fallen crates ahead of the moving convoy. `convoy` → `market` keeps the traders’ kitchen open, `stage` takes the final bowls to the stage crew. |

## Recovery and replays

All 18 jobs save named step boundaries in `sandbox.jobs.checkpoint`. Reloading rebuilds the objective, cast, cargo, listeners, power phase and any active pursuit. Progress within the step resets. A nearby owned vehicle can be remounted by slot. Missing loans have a fallback. Arrest and knockout restart the step after custody or first aid. After three failures the phone offers retry or skip once the player is free and standing. Giving up clears the checkpoint. Leaving Free Roam clears lighting and actors while preserving the checkpoint.

A player can answer the phone or finish a conversation far from a departing group. Convoys, processions and steps marked `retryAt` use their starting point on retry or reload if the saved position is over three world units away. The first attempt still starts where the player stands. If the receipt dialogue was missed, a wrong answer at the record player repeats the key wording.

First clears commit choices to `sandbox.jobs.flags`. The 58 distinct answers in `sandbox.jobs.routes` accumulate across completed runs. Sprint 2 saves retain their original first decisions. Those answers seed the ledger. A retired step name restarts the job at its briefing with a notice. All original named steps still exist.

The first finale takes a pre-payment snapshot under `sandbox-before-ending` and commits `jobs.ending`. A finished save missing the ending uses the saved backup choice, then the photograph, defaulting to solo. After the first finale, finishing both photo routes unlocks both calls on replay. A replay can change the scene, local ending and medal while preserving the first decisions and ending. The ending event follows the save and precedes credits.

### Release checks

The [golden saves](../tools/tests/golden/) are complete sandbox writes from clean `git archive` copies. Each copy ran its own world and test harness. The two oldest builds used an adapted Sprint 2 input driver, including direct travel and a scooter for ramps. Each set covers arrival, the second introductory job, both photos, all eleven jobs before the finale and each available finish.

| Build | Saves | Mid-job progress | Finishes |
| --- | ---: | --- | --- |
| `b61fad0` | 10 | Wrong Drum and The Last Set stored only completed jobs | Tape, fight |
| `9e40179` | 10 | Wrong Drum at the tail and handoff | Tape, fight |
| `a18f9c6` | 13 | Wrong Drum, Wet Paint, Ramp Season, The Last Set | Crowd, guards, solo |
| `46d1cac` | 29 | All 18 jobs, with two finale checkpoints and a separate all-contracts save | Crowd, guards, solo |

The live build stored cargo condition and dance scores alongside choices. Only real choices for completed jobs seed the ledger. Its two finishes have no named helper. The noticeboard photo maps to crowd and the security photo maps to guards.

**Rollback can lose progress.** Keep a copy of `tmr.sandbox` and, if present, `tmr.sandbox-before-ending` before opening the old game. All 29 Sprint 3 samples loaded and saved in the current build and then in `b61fad0`. The old writer kept cash, completed story jobs, their times and medals, unlocks, flags, statistics and seed. It dropped all 19 active checkpoints, contract records, route history, the named ending and the newer crew, incident and island data. On upgrading again the solo ending in [the rollback sample](../tools/tests/golden/rollback.json) survives through its backup choice. The all-contracts sample lost eight routes, including two replay answers. Replaying in the old game can overwrite the original choices.

- `node tools/test.mjs golden campaign switching playthrough` loads all 63 saves with every system and uses the fast jobs player for the remaining story. The ending check covers all six combinations on a fresh campaign and each archived generation, then changes the photo, helper and resolution on replay.
- `FULL_GOLDEN=1 node tools/tests/golden.mjs` keeps every system running through credits for all 63 saves.
- `FULL_RECOVERY=1 node tools/tests/switching.mjs` adds a real escort from the grab and a real first aid trip at each of the 355 steps to the normal checks for reload, arrest, walking away, giving up and knockout. The normal checks play the branches to earn checkpoints, simulate custody and injury, and move directly between targets.
- Shard 0 compares [the seed 47 trace](../tools/tests/golden/playthrough.json) from the gate to credits. Job and step order, 21 choices and payouts must match exactly. Each of 253 step times may vary by 5% or half a second, whichever is larger. The trace matched `46d1cac` byte for byte.

## Full-system measurements

Run `node tools/test.mjs playthrough` for all orders or `SHARD=0/6 TRACE=1 node tools/tests/playthrough.mjs` for one detailed run. Use shard indices 0 through 5. Run `node tools/test.mjs jobs campaign finale sandbox saves contracts` for progression, replay, checkpoint and side work checks.

Each order starts at the gate with empty storage and every system on the shipped walk mesh. The simulation calls jobs and picks branches by phone, follows the pathfinder, walks untimed legs, sprints deadlines and chases, and lets dialogue advance at its own reading time. It drives loans, jumps on foot, takes the launch on the waterfront, uses the pistol and cups, and runs at balloon throwers. It knows the route and puzzle answers, turns instantly, follows the silent beat clock and reacts to attack wind-ups. No renderer or audience mesh runs. First-time human duration remains unmeasured.

The clock includes travel to givers and stops at the credits cue. Optional contracts, failed attempts, custody and recovery between jobs are excluded. The same six orders averaged **35.65 minutes** in Sprint 2.

| Job | Mean minutes | Range across orders |
| --- | ---: | ---: |
| One Two, One Two | 6.59 | 6.16–6.93 |
| Wrong Drum | 7.09 | 5.90–7.78 |
| Clean Shot | 6.97 | 6.86–7.13 |
| Night Run | 6.72 | 6.58–6.97 |
| Something Blue | 6.39 | 5.90–6.90 |
| Petal Rush | 6.44 | 6.43–6.46 |
| Eight Counts | 7.59 | 7.36–7.85 |
| Wet Paint | 8.97 | 7.87–10.44 |
| Soup’s On | 6.69 | 6.43–7.06 |
| The Long Echo | 9.36 | 9.28–9.61 |
| Ramp Season | 8.38 | 7.00–9.23 |
| The Last Set | 11.98 | 11.66–12.17 |
| **Gate to credits** | 93.19 | 91.69–96.28 |

| Shard | Thread order | Ending | Resolution | Seconds | Minutes | Recovery seconds excluded |
| ---: | --- | --- | --- | ---: | ---: | ---: |
| 0 | Sound → Colours → Street | Crowd | Tape | 5591.5 | 93.19 | 0.0 |
| 1 | Sound → Street → Colours | Guards | Fight | 5504.0 | 91.73 | 0.0 |
| 2 | Colours → Sound → Street | Solo | Tape | 5501.2 | 91.69 | 0.0 |
| 3 | Colours → Street → Sound | Crowd | Fight | 5776.5 | 96.28 | 0.0 |
| 4 | Street → Sound → Colours | Guards | Tape | 5636.4 | 93.94 | 0.0 |
| 5 | Street → Colours → Sound | Solo | Fight | 5537.3 | 92.29 | 0.0 |

Each order took at least 90 simulated minutes. No retries, skips or recovery time occurred during these six runs. The separate recovery cases raise a three-star alarm with `heat.add` and wait for real guards. Three arrests each interrupt the cable delivery, the poster wash and the dark generator step. The first fine empties a 30-coin wallet. The other cases start broke. On the third release the player chooses retry and finishes.

The Ramp Season recovery case drives the test cart, sounds the horn, abandons a moving scene and reloads both that scene and a later choice in fresh worlds. The contracts suite gives up on each job, then finishes both branches, reloading after the decision each time. Payouts, crew, listeners, vehicles and props are checked during recovery and completion.

For the Sprint 2 migration check, the unmodified game at `a18f9c6` produced 265 saves across the six orders. The set included 72 completed-job snapshots and 193 checkpoints in Wrong Drum, Wet Paint, Ramp Season and The Last Set. Loading each snapshot preserved cash and the complete saved jobs object, apart from the added route ledger. The permanent campaign test includes one of the original Wrong Drum snapshots and a version with a retired step name.

### Sprint 2 fight balance

The table holds the Sprint 2 results. On the Sprint 3 build the two average cells were measured again: 81% in Eight Counts and 64% in The Last Set. The careless and careful cells were not rerun. Run `BALANCE=style3/average node tools/tests/playthrough.mjs` with either `style3` or `finale` and one of the three profiles. Each cell covers 100 seeded starts. Eight Counts starts from the gate. The finale reloads a checkpoint earned through the crowd route. Both use real punches, knockdowns, first aid and retries. The careful player tracks the nearest attacker, blocks telegraphed swings and backs away to recover. The average player has moderate aim and timing errors and pauses when tired. The careless player has wider errors and keeps swinging. These are control profiles only.

| First-attempt wins | Careless | Average | Careful |
| --- | ---: | ---: | ---: |
| Eight Counts | 61% | 75% | 100% |
| The Last Set | 43% | 62% | 100% |

After a loss, opponents have less health, skill and power. One careless finale run took three attempts. All other runs finished within two, and none reached the skip offer.

### Fight recovery in r7

A mission can dismiss several opponents when the player goes down. Each simulation step now keeps its original turn order and skips fighters who have left. A knockdown cancels the attacker's combination and frees their turn. A short flinch keeps the turn until the reaction ends, giving the player time to recover between opponents.

Run `node tools/tests/brawl.mjs --study` for 850 seeded group fights. The regular suite includes four of these seeds and checks that first aid still works when an entire group disappears during a hit.

The same control profiles from the earlier study ran on r6 (`e5665c1`) and r7. Each row represents 100 fresh starts per build. The r6 comparison recorded an exception during a mission loss as a crash and continued with the next seed. The r7 tests ran with normal error handling. No r7 run reached the skip offer.

| Mission | Profile | r6 crashes | r7 crashes | r7 won first try | Second try | Third try |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| Eight Counts | Careless | 19 | 0 | 67 | 32 | 1 |
| Eight Counts | Average | 14 | 0 | 81 | 19 | 0 |
| Eight Counts | Careful | 0 | 0 | 100 | 0 | 0 |
| The Last Set | Careless | 65 | 0 | 28 | 72 | 0 |
| The Last Set | Average | 31 | 0 | 64 | 36 | 0 |
| The Last Set | Careful | 0 | 0 | 100 | 0 | 0 |
