# Free Roam campaign

The job list in Free Roam uses the prerequisites in [missions.js](../dist/missions.js). Open the phone with **K**, select Jobs, then find the giver using the radar. Gate friends can stand in for the player’s own character.

| ID | Job | Requires | First clear | Unlock | Choice |
| --- | --- | --- | ---: | --- | --- |
| sound1 | One Two, One Two | — | 60 | crew_badge | cable → drum or spare |
| sound2 | Wrong Drum | sound1 | 120 | — | drum → pursuit, badge or diversion |
| sound3 | Clean Shot | sound2 | 150 | — | vance → poster or security |
| sound4 | Night Run | sound3 | 220 | radio_amp | — |
| style1 | Something Blue | — | 60 | crystal_charm | gems → race or steady |
| style2 | Petal Rush | style1 | 110 | — | — |
| style3 | Eight Counts | style2 | 150 | — | floor → dance or fight |
| style4 | Wet Paint | style3 | 200 | festival_colours | paint → disguise, dance or lane |
| street1 | Soup’s On | — | 70 | noodle_card | soup → scooter or walk |
| street2 | The Long Echo | street1 | 140 | — | — |
| street3 | Ramp Season | street2 | 180 | spare_generator | generator → road, waterfront or crew |
| finale | The Last Set | sound4, style4, street3 | 1,000 | island_hero | backup → crowd, guards or solo, then end → tape or fight |

Finishing a thread also grants `thread_sound`, `thread_style` or `thread_street`. The phone reports the amount available on this attempt. Wrong Drum pays once. Other replays pay 40% rounded to whole coins with a minimum of 15.

## First jobs

Start at any gold job marker or use the phone. Each giver offers a decision after the first conversation. Turn and use the prompt, pick a numbered option or tap the choice on the phone.

- CJ needs a cable. Fetch the runaway drum near Lantern Row or borrow the spare at security. Follow the marker to the patch box and stand in the ring for the sound check.
- Mali needs eight crystals. Race the sweepers or ask her to distract them for an untimed search.
- Noi lends a scooter or lets you carry the soup on foot. Slow down at each stop and return for payment. Doing this before Night Run gives the amp extra padding and buys more delivery time. All three threads can be finished independently.

## Playing Wrong Drum

Speak to Dre after completing the cable repair. Select an approach using the numbered buttons, phone or by turning and using the on-screen interaction prompt.

- **Tail the thief** west of the fountain. Wait when the trolley stops and keep some distance. Retrieve the instrument at the end of the path, then escape security.
- **Use the crew badge** at the security tent. Talk to the steward and sign out the drum at the patch box.
- **Start a dance circle** at the fountain. Dance to the eight arrow prompts and pick up the unattended instrument.

Return the fragile drum to Dre at the gate and finish the conversation. On a clean slot the two missions take cash from 250 to 430 before spending, security fines or other rewards.

## Wet Paint and Ramp Season

For Wet Paint, pick up the cleaner’s coat at the tent for temporary concealment and wash five panels. Alternatively, hit six of twelve arrows at the dance floor while Mali clears three panels, or open three sprinkler valves along the west lane and run the pump. Get close to use a cup if you have no spray. All routes end at the same costume rack. Keep the balloon throwers away for 46 seconds.

In Ramp Season, jump three times at a ramp on wheels or on foot and lose security. The waterfront route takes the generator from East Pier to Sunrise Pier by launch or on foot, then inland to MainStage. On the crew route, show Noi a pass and carry the starter while her lunch crew moves the generator. The crew badge from One Two, One Two saves a trip to the tent. A day pass is free.

## The Last Set

Escort Dao to the wings. When Vance cuts the power, the first Clean Shot decision determines who answers the call.

| Evidence | Helper | Your work | Last beat |
| --- | --- | --- | --- |
| Noticeboard | Crowd | Cool one unit and throw four breakers | The front row takes the first verse |
| Security | Guards | Cool three units and throw one breaker | The stewards join the dance |
| Either, or missing evidence | Solo | Cool three units and throw four breakers | Dao sings to the courier |

You can always decline help. Backup lights come on after cooling. Play Kit’s tape or fight Vance’s crew, then throw the main switch. Allies are optional scene actors. The reduced objectives still apply if nobody can spawn.

## Recovery and replays

Wrong Drum, Wet Paint, Ramp Season and The Last Set save a named step boundary in `sandbox.jobs.checkpoint`. Reloading rebuilds the objective, cast, load, listeners and power phase, including an active pursuit where appropriate. Progress within the step resets. Nearby owned vehicles can be remounted by slot. A missing vehicle leaves a route on foot. Arrest restarts the step after custody. After three failures the phone offers a retry or skip. Giving up clears the checkpoint. Leaving Free Roam clears the lighting and cast while preserving the checkpoint.

First clears commit choices to `sandbox.jobs.flags`. The first finale stores a pre-payment sandbox snapshot under `sandbox-before-ending` and commits `jobs.ending`. Old finished saves derive the ending from the photograph, defaulting to solo. A replay can change the scene, local ending and medal while preserving the first ending, choices and backup. The ending event follows the save and precedes credits.

Run `node tools/test.mjs jobs campaign sandbox saves` for route, recovery, migration, payment and six-order campaign coverage.

## Full-system measurements

Run `node tools/test.mjs playthrough` for all six orders or `SHARD=0/6 TRACE=1 node tools/tests/playthrough.mjs` for one detailed run. Each starts with empty storage and uses all systems on the shipped walk mesh. The separate custody cases raise a three-star alarm via `heat.add` and wait for real guards. Three arrests each interrupt the cable delivery, poster wash and dark generator step. The first fine empties a 30-coin wallet. The other cases start broke. On the third release the player chooses retry and finishes without skipping.

The simulation uses the phone to start jobs and choose branches, follows the pathfinder, walks untimed trips, sprints deadlines and chases, and lets dialogue advance at its own reading time. It drives the first stretch of each loan, jumps on foot at East Plaza, takes the launch between piers, uses the pistol and cups, and runs at balloon throwers. It knows the route, turns instantly, follows the silent dance clock and reacts to attack wind-ups. It has no renderer, audience mesh or human search time. These are simulated critical-path minutes from the gate through the credits cue, including travel to givers. Exclude failed attempts and custody from the timing, and keep them in the recovery tests.

| Job | Mean minutes | Range across orders |
| --- | ---: | ---: |
| One Two, One Two | 2.07 | 1.66–2.39 |
| Wrong Drum | 2.89 | 2.03–3.53 |
| Clean Shot | 1.88 | 1.82–1.94 |
| Night Run | 2.82 | 2.80–2.83 |
| Something Blue | 1.70 | 0.98–2.18 |
| Petal Rush | 1.53 | 1.53–1.53 |
| Eight Counts | 2.79 | 2.73–2.84 |
| Wet Paint | 3.61 | 2.51–4.91 |
| Soup’s On | 3.24 | 3.01–3.54 |
| The Long Echo | 5.69 | 5.62–5.79 |
| Ramp Season | 3.39 | 2.00–4.25 |
| The Last Set | 4.04 | 3.94–4.13 |
| **Gate to credits** | **35.65** | **34.08–37.07** |

The mean is about 54 minutes short of the 90–150 minute goal in [REALISM.md](REALISM.md). The style → street → sound run spent another 3.62 minutes on two failed escapes and custody. First-time human duration remains unmeasured.

### Fight balance

Run `BALANCE=style3/average node tools/tests/playthrough.mjs` with either `style3` or `finale` and one of the three profiles. Each cell covers 100 seeded starts. Eight Counts starts from the gate. The finale reloads a checkpoint earned through the crowd route. Both use real punches, knockdowns, first aid and retries. The careful player tracks the nearest attacker, blocks telegraphed swings and backs away to recover. The average player has moderate aim and timing errors and pauses when tired. The careless player has wider errors and keeps swinging. These profiles model controls, not population estimates.

| First-attempt wins | Careless | Average | Careful |
| --- | ---: | ---: | ---: |
| Eight Counts | 61% | 75% | 100% |
| The Last Set | 43% | 62% | 100% |

After a loss, opponents have less health, skill and power. One careless finale run took three attempts. All other runs finished within two, and none reached the skip offer.
