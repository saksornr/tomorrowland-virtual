# Free Roam sandbox

How the open-world part of the game fits together. Read this before you add a system.

## Units and space

- One world unit is 8 metres. A person is about .222 units tall. Walking is .222 units/s and sprinting .652 units/s. 40 km/h is 1.39 units/s.
- `y` is up. A heading of 0 faces -z. Forward is `(-sin(heading), -cos(heading))`. Left is a larger heading.
- `world.field` is the walk mesh: `floor(x,z)` (0 means sea), `top(x,z)` including obstacles, `valid(x,z,y)`, `advance(body,dx,dz)` (moves with collision, returns distance), `boom(...)`, `nearest(x,z,limit)`, `surface(x,z)` (0 stone, 1 timber, 2 grass, 3 sand).
- `water(x,z,radius)` in `navigation.js` is true over open sea. `floatOnSea` in `swell.js` gives heave, pitch and roll. `routes.js` has the piers, paths, stairs and 16 stops. `directions.js` finds paths.
- The main island spans about 40 by 30 units. The gate is at `(-.44, 11.52)`.

## Systems

`systems.js` lists every system. Each module exports a factory, `export const heat=world=>({id:'heat', ...})`. Every member except `id` is optional.

| Member | Called |
| --- | --- |
| `load(saved)` / `save()` | Once at creation, with what `save()` last returned. Keep it small and validate it. |
| `enter()` / `leave()` | Systems enter in registration order and leave in reverse order. Each system restores the hooks and removes the objects it installed on entry. |
| `afterEnter()` | After all systems have entered. Restored jobs can safely send cues or dispatch allies here. |
| `update(dt,journey)` | Every simulation step, `dt` up to .34 s. Substep anything stiff. |
| `warm()` | Once after the first Free Roam frame. Prepare hidden materials, optionally returning a detached group to compile. |
| `frame(camera,quality)` | Once per displayed frame, for visuals only. Quality is 0, 1 or 2. |
| `command(name,down)` | A button changed. Return `true` to consume it. |
| `offer(journey)` | Return `{label,distance,use(),priority?}` for the E prompt, or null. |
| `prompt(journey)` / `use(journey)` | Override the prompt and E entirely, for example while riding. |
| `blips()` | `[{x,z,color,size?,area?,label?}]` for the radar and the map. |
| `busy` | `true` while something moves that must keep rendering in reduced motion. |

Systems never import each other. Look up another with `world.byId.heat` and treat it as optional, or use events. Everything must also work in Node without a renderer: `world.guests`, `world.sounds` and `world.people()` can be null.

`world` also has `journey`, `field`, `parent` (add meshes here), `U`, `lights`, `material`, `guests`, `puppets`, `player`, `lens`, `held`, `cash`, `time`, `clock`, `reduced`, `toast(text)`, `pay()`, `spend()`, `save()`, `shake()`, `on()`, `emit()`.

- `world.player` is `{health,max,down}`. `down` is seconds left on the ground. The brawl system owns it. Others call `world.byId.brawl?.hurt(amount,{x,z,force,by})`.
- `world.lens` is `{aim,shake,kick,fov,focus}`. `aim` (0 to 1) moves the camera over the shoulder and slows the walk. The soakers system owns `aim` and `kick`. Vehicles own `fov`.
- `world.conversation` publishes `lens.focus` as a world point `{x,y,z}` while framing nearby job speakers. The HUD can step back while it is set. Moving, looking, changing view or ending the conversation clears it immediately, even while the camera eases back. Radio calls and moving objectives keep the ordinary camera.
- On approach the follow camera can lift to see past the player's shoulder. During a briefing it chooses a clear angle for the whole group, rechecks it when the aspect ratio changes and holds it while the player answers. The player's movement heading and input angles stay independent of this framing. The caption clock drives speech gestures. With reduced motion the shot is steady.
- Ordinary guest conversations use `canMeet(journey)` in `encounter.js`. In follow view, reach is measured from the walker. Both the walker and camera need a clear line to the guest. A job, game, pursuit, fight or held weapon action takes priority. A reunion checks the saved guest location before resetting the walker. Leaving a normal conversation preserves the selected camera and position.
- Blocked cells can mark a trunk with bit 14. The soft follow camera can look past those trunks while the normal height, movement, sight and navigation queries still use the physical obstacles. Only a trunk in the line between the follow camera and the player fades.
- `directions.js` selects water routes for the launch and jet skis. A route across land and water returns `transfer` and the next pier in `gate`. Its field is rebuilt when the travel mode, island, destination coordinates, type or interaction range changes. The radar clips the last visible segment to the rim.
- An in-person start within .48 units starts the briefing with the same press. Phone starts and restored checkpoints wait for an interaction at the giver. The same range applies to that interaction.
- A briefing can start during the last step of a sprint. After movement input stops, the camera waits up to .45 seconds for speed to fall below .035. Dialogue and input keep running. Turning or walking away cancels the pending shot.
- In an `identify` step, the closest eligible person gets the prompt. After the first clue, the route, ring and interaction all use the person named by `who`. The clue lasts until the step ends or restarts.
- `world.byId.jobs.current.recording` is `{name,rolling,left}` inside one of Kit’s recording circles, otherwise null. The recorder reads the hold step’s timer and never requests microphone access. Time left rounds up to whole seconds. The HUD announces changes of state and keeps the countdown separate from deadline alarms.
- `landmarkLevels(journey)` locates the fountain, the garden waterfalls and the Sky Wheel loading platform. Terrain samples along each path reduce sound behind a bank. The wheel triggers one roller per cabin crossing. These sounds use the existing ambience bus.
- `world.pace` optionally scales walking speed. Each source of slowdown keeps its own `paceFactor(world)` from `island-pace.js`. Call the returned function with the factor and call it with no argument on release or exit. The product stays zero while any source holds the player still.
- `journey.push` is an external velocity `{x,z}` that fades out. Use it for shoves.

## Island and security

`world.byId.island.venues` lists the five audience entrances as `{id,name,x,z,control}`. The map and the 3D standards use the same coordinates. `control(id)` reads the current state. Both signs start under Nimbus. The standards straddle the approach on level ground, before the MainStage stairs and clear of the stall at Grove. The first milestone replaces one with bunting and the handover replaces the other.

| Entrance | Contested | Free |
| --- | --- | --- |
| sunspire | sound1 | finale |
| grove | sound2 | sound4 |
| tidal | street1 | street3 |
| bloom | style1 | style3 |
| afterglow | style2 | style4 |

A completed finale frees every venue. Finished jobs take precedence over the saved control table, including when loading an older save. Rewards can trigger a save before the completion event, so save derives the same table independently.

`island.power` starts at `main`. A `dark` or `backup` cue changes the local lighting. A `show` cue restores mains and sets the closing look for the chosen ending. The `credits` cue arms a 30-second encore. Its clock advances only during simulation, so dialogue, the credits overlay and other pauses do not consume it. Over the last five seconds `closingMix` eases from 1 to 0. Then `closing` returns to null. Each replay starts its own clock. A `clear` cue or leaving Free Roam immediately restores ordinary lights. Only an active job can reapply its cue on resume. `dispatch('crowd')` and `dispatch('guards')` return true when a party sets out. `dismiss()` sends them back along the walk mesh. Dismissed allies release their guest loans on arrival or after 35 seconds, even when knocked down. Leaving releases all loans immediately.

`heat.conceal(seconds,reason)` returns whether a disguise took effect. It lasts up to 30 seconds before the crew bonus. A witnessed offence or 2.4 seconds under close guard observation breaks it. Witnesses remember the same look for up to 55 seconds. Hiding or changing before they finish calling weakens identification.

`heat.awareness` gives the HUD `{state,suspicion,area,disguised,exits}`. State is `clear`, `noticed`, `searching` or `chase`. Suspicion runs from 0 to 1, area is `{x,z,r}` or null, and disguised is seconds remaining. Up to three `{x,z,label}` exits point down clear, connected walking lanes. Patrols read the committed ending even during a replay.

The Soaker Shack and Fizz Bar change staff with daylight, dusk and nightfall. An extra runner joins the evening shift. The crew wears coral shirts with a mint chevron and dark green trousers. Volunteers also wear broad woven hats. Borrowed guests get their original appearance back on return. Service and phone purchases work independently of the staff models.

On either renderer, `view.frameLimit(fps)` caps submitted frames, with 0 removing the user's cap. `view.renderScale(value)` multiplies the current quality and travel pixel ratios by a factor from .5 to 1. Auto quality still adapts to slow frames.

## Vehicles

Hard impacts reduce throttle by up to 32 percent. Parking repairs a ride within 25 seconds, or 12.5 with the tool bench. Calling an available ride repairs it immediately. After arrest, a recently used fleet vehicle nearby can be impounded for 45 seconds. `vehicles.recover(vehicle)` returns it to its stand for free. `recover(vehicle,true)` releases it in place for 12 coins. The prompt offers a free return when short of cash, and waiting out the timer is always free.


`journey.mode==='ride'` with `journey.ride` set to the vehicle. The vehicle implements `step(journey,dt)` (owns `x,y,z,heading,speed`; reads `journey.forward`, `right`, `running`), `settle(journey,elapsed,seaTime)`, `viewpoint(journey,aspect)` (returns `{x,y,z,tilt,yaw,roll,hero,fov}`), `pose(matrices,pivot,body,phase)`, `seat(body,mesh)` (sets the rider's position and quaternion) and `vacate(journey)`. `journey.reset()` calls `vacate`.

## People

`world.puppets.spawn(look)` returns a `Puppet` with `place(x,z,heading)`, `move(dx,dz,pace,dt)`, `face(target,dt)`, `act`, `orientation`, `lift`, `props` and `visible`. `puppets.remove(p)` frees it. A look is `{face:0-36,hair,seed,height,shirt,trousers,accent,print,shades,tone,roots}`.

`act(matrices,pivot,body,phase)` poses the 16-bone travel rig after walking has been applied. `pivot(bone,parent,x,y,z,rx,ry,rz)` rotates a bone about a bind-space point:

| Bone | Parent | Pivot (s is -1 left, 1 right; m is 0 left, 1 right) |
| --- | --- | --- |
| 0 pelvis | | `matrices[0].makeTranslation(...)` |
| 1 chest | 0 | `0,.503,0` |
| 2 head | 1 | `0,.819,0` |
| 3+6m upper arm | 1 | `.129s,.749,0` |
| 4+6m forearm | 3+6m | `.131s,.59,0` |
| 5+6m hand | 4+6m | `.131s,.419,-.017` |
| 6+6m thigh | 0 | `.055s,.508,0` |
| 7+6m shin | 6+6m | `.055s,.278,0` |
| 8+6m foot | 7+6m | `.055s,.052,0` |
| 15 bag | 1 | `-.006,.663,.092` |

Bind space faces -z, and 1 unit is the person's height. A positive `rx` on an arm raises it forward. The player uses the same hook: set `journey.act`. Chain rather than replace: several systems share it.

The job system fits carried items in `job-carry.js`. Set the grip height and half span on the model in metres. A zero span leaves the left arm free. `reach` moves each wrist to the same grip in bind space for the player and the cast. A cast attachment divides out the spine transform because the puppet applies it after posing. The generator uses floor height at the cart. The recorder tips towards the source so the player can see the display. Aiming or firing puts cargo away until the hands are free. The generator follows the floor at the axle and receives a contact shadow. Nearby guests clear a path around the cart.

During a recording the hand model gets its own display. The two channels use the same source positions, panning and obstruction as Island sounds. They work without an audio context. A stop, pause or end of take updates the lamp immediately. The display releases its geometry on drop. A waiting pickup and the runner’s prop keep their shared model.

`world.guests.around(x,z,radius,y)` lists crowd members near a point. `guests.borrow(id)` hides one and returns a look plus position to pass to `spawn`. `guests.giveBack(id)` restores them. Give people back only when their spot is out of view, or walk them home first.

## Events

| Event | Detail | Sent by |
| --- | --- | --- |
| `cash` | `amount,reason` | core |
| `crime` | `kind,severity (0-3),x,z,victim?` | anyone who misbehaves |
| `punch`, `hit`, `block` | `x,y,z,by,target,power` | brawl |
| `knockout` | `x,z,target,by` | brawl |
| `down`, `recovered` | `x,z,cause` | brawl, for the player |
| `spray`, `soak`, `refill`, `dry`, `burst` | `x,y,z,weapon,target?,amount?` | soakers |
| `tool` | `id,name` | soakers, on a change of tool |
| `mount`, `dismount` | `vehicle,kind,stolen` | vehicles |
| `crash`, `bump`, `stunt`, `horn`, `skid`, `splash` | `x,z,speed,vehicle,target?` plus `air,spin,score` for stunts | vehicles |
| `heat` | `stars,previous` | heat |
| `busted`, `evaded` | `x,z,fine?` | heat |
| `job` | `id,state (offered,started,step,done,failed),title,objective,reward` | jobs |
| `switch` | `x,z` of the handle pressed | jobs |
| `cue` | `id (dark,backup,show,credits,clear),job,ending?,end?` | jobs |
| `ending` | `id,first` | jobs |
| `incident` | `id,state (started,step,done,failed,gone),title,objective,reward?` | incidents |
| `venue` | `id,control,previous,reason` | island |
| `power` | `state,previous` | island |
| `disguise` | `seconds,reason` | heat |
| `game` | `id,state,score,best,reward` | games |
| `collect` | `id,kind,count,total` | games |

## Controls

`actions.js` turns keys, mouse, touch and pad buttons into names. Systems see only the names.

| Name | Keyboard and mouse | Pad | Meaning |
| --- | --- | --- | --- |
| `attack` | F, left button while the mouse is captured | RT on foot | Punch, spray or throw. Held for a stream. |
| `aim` | X, right button | LT on foot | Aim over the shoulder |
| `block` | Q | LB | Block, or dodge while moving |
| `next`, `prev` | Mouse wheel while captured, Z for next | D-pad left and right (Free Roam, not talking) | Change tool |
| `slot1` to `slot7` | 1 to 7 | | Pick a tool |
| `reload` | R | D-pad down | Pump, or refill at a water point |
| `horn` | H while driving | L3 | Horn |
| `handbrake` | Space while riding | A | Handbrake, trick |
| `jobs` | K | View | Phone with jobs, games and vehicles |

E stays the one button for using, entering and leaving. Existing keys keep working on foot: Space jump, G dance, C camera, M passport, V sounds, P photo, T talk, J friends, Escape.

### Switch puzzles

Each bit of a circuit represents a lamp. Pressing a post toggles the outputs in its `links` mask and moves only that handle. `current.circuit` supplies the letters, live lamps, goal and short instruction for the HUD. Both the board and screen reader describe the change. Starting at the goal, a breadth-first search computes the fewest flips needed from each reachable configuration. The radar points to one switch that reduces this distance. The nearest post in reach still gets the prompt. On the last flip the route clears before another input can arrive.

Stage entrances in Free Roam wait for the job to finish. This prevents an interaction near a stage switch from taking the player out of the mission. The music controls are still available.

### Carnival booths

The five booths use the throwing lines and footprints in `routes.js`. Starting a round faces the player towards the target. The camera keeps the board in view until the player looks around, zooms, aims or switches perspective. The interaction button leaves the game. An old prompt can only close the round that created it.

Throwing games allow 0.3 seconds to release the approach stick. Stepping away releases the borrowed equipment. The water gallery lends a blaster to someone with empty hands or an empty tank. Players with water can move and aim within the gallery. Dance-Off reads the four movement directions as steps and restores the previous pace when it ends.

Scoring and payment happen on the input, independently of frame rate. `game-throws.js` advances the shot and schedules the impact sound. The results card waits for the final throw to finish. Leaving, starting a new round or being knocked down clears the camera and the active equipment.

## Tone

Mischief, water and cartoon fist fights. Nobody is seriously hurt: people sit up, laugh it off or shake a fist. No blood, no firearms. Children are never shown or involved. Security escort and fine you. Names and artwork are original. Do not use names, logos, characters or music from other games.

## Style

Match the existing modules: ES modules without dependencies, two-space indents, short comments that explain why. Meshes come from `Batch` in `model.js` and are lit with `lightField(b.lights).illuminate(b.finish())`, then `new T.Mesh(b.geometry,world.material)`. Reuse geometry between instances. Custom shaders are GLSL in `T.ShaderMaterial` and must stay within what `docs/gpu.md` lists, because the WebGPU backend translates them.

Imports are relative with a `./` prefix and must not form a cycle. The offline edition cannot bundle one.

## Tests

`node tools/test.mjs` runs all suites side by side in about 20 seconds. Name suites to run a selection. Add yours as `tools/tests/<name>.mjs`. `tools/tests/harness.mjs` creates a world in Node with the shipped walk mesh. `tools/browser.mjs` opens the real game: `globalThis.tmr` has `journey`, `world`, `command()`, `camera`. Two browsers may run at once on a machine. Others wait for their turn, so check several things per session.

## Calls for help

Walk within 2.85 units on the same level after the first 12 seconds. The nearest eligible site gets a pink radar mark, a helper, a sound cue and an objective. A call cannot start during a job, chase, arrest, fight, conversation, game, trial or boat trip. Finishing or abandoning one starts a shared 60-second cooldown. Leave the 3.6-unit area before repeating that site. The clock, previous site, seed and completion counts survive saving. An interrupted scene never respawns its cast on load.

| ID and location (x, z) | How to help | Base deadline | Coins | Solve time | Coins/min |
| --- | --- | ---: | ---: | ---: | ---: |
| cart (−0.49, 9.81) | Release the brake and push toward the flag | 38 s | 40 | 5.2 s | 36.8 |
| soundcheck (−0.70, 1.58) | Mute one speaker in each quiet gap. A loud press ends the show | 38 s | 42 | 2.6 s | 40.3 |
| dancer (−11, 2.30) | Read the card and dance beside the guest in pink for 1.6 s | 46 s | 45 | 7.2 s | 40.2 |
| mural (−10.60, 9.20) | Wash the three splashes with a jet or wipe them by hand | 40 s | 44 | 2.2 s | 42.5 |
| generator (11.56, 4.75) | Combine 1, 2 and 4 units. A wrong switch trips the breaker | 46 s | 48 | 2.2 s | 46.3 |
| ferry (0.26, 14.72) | Lead both passengers to the flag. Getting too far ahead loses them | 52 s | 52 | 8.7 s | 45.4 |

Contested venues give four extra seconds, free venues eight. Night changes the soundcheck rhythm and circuit request. Every call can time out. Walking away, accepting another activity or leaving Free Roam ends it. Arrest and knockdown interrupt it. The system releases borrowed guests, wet targets, interactions, scene objects and event subscriptions together. `incidents.active` has `id,title,objective,x,z,state` while helping and is otherwise null. `ledger()` counts every success by ID in `finished` and sums them in `total`.

The incident suite ran 120 calls twice with seed 8118, 5 Hz between calls and 20 Hz for walking and actions. Both runs took 7,667 simulated seconds, paid 83 successes and returned to zero puppets, zero scene children and one test listener after each call. The table uses mean successful solve time plus the full cooldown, assuming the next site is reached in that minute. It excludes failures and time spent looking for a call.

## Coin economy

New visitors get 250 coins. A player at zero can start a stall or race for free, use the free pistol with plain water, take a call, walk to a pickup or recover a vehicle at its stand. A failed stall pays nothing. Players can never owe money for first aid or a fine. Crew discounts apply to goods and property. Fines, impound, care and crew upgrades have their own prices.

### Purchases

Both columns follow the order of the names in each row. The 20% market pass rounds each price to the nearest coin. Phone, proximity offers, affordability, charges and receipts use the same quote.

| Purchase | Coins | With pass |
| --- | --- | --- |
| Tee, hat, vinyl, lanyard | 45, 60, 85, 120 | 36, 48, 68, 96 |
| Coral, teal, gold, plum resprays | 35, 35, 40, 40 | 28, 28, 32, 32 |
| Noodles, merch stall, beach club, sponsor board | 220, 300, 450, 600 | 176, 240, 360, 480 |
| Pistol, pump, triple, cannon, balloon, bubbles | 0, 120, 220, 480, 340, 260 | 0, 96, 176, 384, 272, 208 |
| Tank levels 1–3 | 90, 170, 290 | 72, 136, 232 |
| Quick-fill levels 1–3 | 60, 120, 210 | 48, 96, 168 |
| Nozzle levels 1–3 | 110, 200, 330 | 88, 160, 264 |
| Plain, glow, foam, fizz refills | 0, 18, 22, 28 | 0, 14, 18, 22 |
| Market pass, tool bench, costume rack, dispatch desk, medic bag | 260, 175, 145, 220, 110 | Same |
| Park, call or tow home. Release in place | 0, 0, 0, 12 | Same |
| First aid after knockout | 25 or remaining balance | 13 with medic bag, capped at cash |
| Security, one through five stars | 15, 40, 80, 150, 240 | Same, capped at cash |

A respray bought before the first ride waits for the next mount, including after reload. Only one can be pending. The bench halves the 25-second parked repair time. The rack extends disguise time by 30% after the 30-second base cap, up to 39 seconds. The desk grants 25% longer timed deliveries in Campaign. All perks default to zero.

### Repeatable earnings

These are simulated gross rates. They exclude fines, travel between games and purchases. The time basis matters for short games. A prize fund starts full, refills during simulation and is saved with the activity. It can pay only whole coins, up to the amount available. Fast retries, leaving and reloading cannot create a fresh fund.

| Activity | Payout | Measured coins/min | Method |
| --- | --- | ---: | --- |
| Bell, cans | 5, 6 at bronze | 42.5, 42.2 | 299 and 256 repeat gold finishes, earning 127 in 179.4 s and 126 in 179.2 s after the opening win. Shared 10-coin fund refills at 42/min |
| Hoops, ducks | 20, 20 at bronze | 60, 60 | Five further gold finishes at 30 s each |
| Dance-Off | 10 at bronze | 63.6 | 11 further 15-coin wins in 155.65 s on the silent clock |
| Boxing, six tiers | Up to 60, 64, 67, 70, 72, 75 | 65.0 | 44 forced KOs, 191 coins in 176.3 s after the first win. 75 available, refills at 60/min |
| Splash Zone | Win 30, draw 15, play 6, record +5, no score 0 | 53.9 | 90 scripted two-second victories, 160 coins in 178 s after the opener. Normal 45 s win pays 40/min |
| Water fight | 6 per won duel | 36 | 18 scripted guest duels at ten-second intervals, 108 coins in 180 s. Shares the 35-coin Splash Zone fund at 54/min |
| Vehicle stunts | Score / 45 rounded, 1–12 | 27.3 | 90 two-second close calls, 81 coins in 178 s after the opener. All tricks share 12 coins at 24/min |
| Evade security at 3, 4, 5 stars | 16, 23, 30 | 62.3, 67.3, 70.6 | First escapes in 15.4, 20.5, 25.5 s with a move to the far shore after 0.5 s. Shared 30 at 54/min limits repeat escapes with cover |
| Noodles, merch, club, board | 25, 35, 55, 80 | 3.125, 4.375, 6.875, 10 | One shared settlement after the first minute of ownership, then every 480 s. All four together sustain 24.375/min, down from 195 |

Stall runs use 20 Hz scripted inputs and exclude pickups. Bronze, silver and gold pay 1, 1.2 and 1.5 times base, rounded to the nearest coin. Race finishers outside bronze get half base. Race payouts are bounded by elapsed seconds × 1.25 rounded up. Gate playback below places the rider on each checkpoint at equal intervals for the medal time. It measures payouts at par. Clean lap difficulty was outside this test.

| Race | Bronze / silver / gold seconds | Coins | Coins/min |
| --- | --- | --- | --- |
| Grand Island | 75 / 56 / 42 | 32 / 38 / 48 | 25.6 / 40.7 / 68.6 |
| East Coast | 58 / 42 / 30 | 23 / 28 / 35 | 23.8 / 40.0 / 70.0 |
| West Garden | 50 / 36 / 26 | 20 / 24 / 30 | 24.0 / 40.0 / 69.2 |
| Bay slalom | 48 / 34 / 24 | 18 / 22 / 27 | 22.5 / 38.8 / 67.5 |

Single-use collections pay only for known IDs. The walking model starts each set at the gate, chooses the nearest remaining item by straight-line distance, measures paths on the shipped pursuit mesh, walks at 0.222 units/s and adds 0.3 s per pickup. Picking up items on the way to another job can be much faster.

| Set | Item × count + completion bonus | Total | Seconds | Coins/min |
| --- | --- | ---: | ---: | ---: |
| Murals | 9 × 10 + 45 | 135 | 426.4 | 19.0 |
| Tokens | 6 × 12 + 35 | 107 | 318.9 | 20.1 |
| Vinyl | 10 × 8 + 40 | 120 | 317.9 | 22.6 |
| Posters | 9 × 6 + 30 | 84 | 165.6 | 30.4 |

### Jobs and replays

Snapshot of the shared checkout while Campaign was extending the routes. Each run starts at the gate with prerequisites already complete. The harness uses `tools/finale-play.mjs` with seed 47 for story jobs and 99 plus the contract index for contracts. Story choices include the drum, steady route, walking delivery, dance, disguise, posters, waterfront, crowd and tape. Contracts take the first choice on a new run and the second on replay. The table excludes failed attempts and counts only the completion payout. Passive income, pickups and stunts remain separate. The Paid columns show the payouts when measured. Since then the story jobs pay the first amount in the last column and 60% of it on a replay. The finale and contracts keep their measured pay, and Wrong Drum still pays once.

| Job | First / replay seconds | Paid | Coins/min | Target first / replay |
| --- | --- | --- | --- | --- |
| sound1 | 377.6 / 377.6 | 60 / 24 | 10 / 4 | 250 / 150 |
| sound2 | 417.4 / 417.4 | 120 / 0 | 17 / 0 | 280 / 165 |
| sound3 | 353.7 / 353.7 | 150 / 60 | 25 / 10 | 235 / 140 |
| sound4 | 363.8 / 363.4 | 220 / 88 | 36 / 15 | 245 / 145 |
| style1 | 386.4 / 386.4 | 60 / 24 | 9 / 4 | 255 / 155 |
| style2 | 345.9 / 345.9 | 110 / 44 | 19 / 8 | 230 / 140 |
| style3 | 378.9 / 378.9 | 150 / 60 | 24 / 10 | 250 / 150 |
| style4 | 611.8 / 611.5 | 200 / 80 | 20 / 8 | 405 / 245 |
| street1 | 392.9 / 392.9 | 70 / 28 | 11 / 4 | 260 / 155 |
| street2 | 510.7 / 510.7 | 140 / 56 | 16 / 7 | 340 / 205 |
| street3 | 557.4 / 557.4 | 180 / 72 | 19 / 8 | 370 / 225 |
| finale | 760.7 / 760.7 | 1,000 / 400 | 79 / 32 | 1,000 / 400 |
| sound5 | 86.4 / 78.2 | 85 / 34 | 59 / 26 | 75 / 35 |
| sound6 | 75.1 / 147.5 | 105 / 42 | 84 / 17 | 75 / 45 |
| style5 | 176.5 / 67.5 | 80 / 32 | 27 / 28 | 80 / 32 |
| style6 | 61.4 / 55.9 | 90 / 36 | 88 / 39 | 60 / 30 |
| street4 | 183.6 / 200.4 | 95 / 38 | 31 / 11 | 125 / 75 |
| street5 | 114.7 / 117.9 | 115 / 46 | 60 / 23 | 100 / 50 |

This targets roughly 40/min for ordinary first story clears and 24/min for replays. The finale keeps its one-time premium. Short contract branches set the upper bound on replay rewards.

## Sprint 4 · World checks

`node tools/tests/stress.mjs` shuffles 24 actions twice for each seed from 8118 through 8213. The actions include stale prompts, phone games, a job, Coastal Run, travel, arrest, fighting, street events and exits. A failure prints the seed and the actions with their following tick counts. Replay one shuffle with `node tools/tests/stress.mjs 8126`.

The control is a fresh world after entry and exit without any activity. Each exit must match it, including hidden props. There are 89 top-level prop objects, none visible, 36 listener registrations including the harness, 19 parked vehicles, one player fighter and no other people, loans or attack targets. Separate checks build the jet ski and sea patrol with their wakes, then check removal and disposal of the patrol's private resources.

`node --expose-gc tools/dev/soak.mjs` keeps one world for two simulated hours at 10 Hz. Seed 8118 drives 60 two-minute trips across the five venues. Each trip dispatches crew, takes a boat, raises four stars, passes through custody, boxes, plays Splash Zone and rides a scooter. The harness advances venue milestones directly. Once per simulated second it places and animates the crowd with the shipped character meshes and checks positions, rides and player state. Quality rotates through the three presets. No browser or graphics driver is involved.

Node 24 measured the main thread with `process.threadCpuUsage()`. Each reading averages ten Journey and Sandbox updates, excluding scripted inputs and the crowd frame. The median and p95 use the previous 600 readings. Memory in MiB was sampled after explicit garbage collection. The host was shared.

| Simulated time | Heap | Array buffers | RSS | People | Props | Listeners | Rides | Loans | Step µs, median / p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Entry | 15.74 | 47.80 | 229.33 | 20 | 96 | 60 | 24 | 0 | — |
| 10 min | 42.40 | 141.25 | 401.48 | 29 | 207 | 60 | 24 | 9 | 596.4 / 1,093.5 |
| 60 min | 43.60 | 147.67 | 421.06 | 27 | 218 | 60 | 24 | 8 | 399.7 / 962.5 |
| 120 min | 43.93 | 147.70 | 423.06 | 26 | 222 | 60 | 24 | 7 | 300.8 / 899.8 |

The 72,000 updates covered 5,761 crowd members, 8,178 loans, 766 punches, 405 hits, 60 arrests and releases and ten venue changes. Peaks were 35 puppets, 230 props, 66 listeners, 24 rides and 12 active loans. After exit there were no puppets or loans, 36 listeners, 19 parked vehicles and 161 props including reusable visual pools. The rendered run builds pools on demand. The separate stress test compares like-for-like scene exits. These samples do not bound memory on longer runs.
