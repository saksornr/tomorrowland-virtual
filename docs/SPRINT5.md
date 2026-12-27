# Sprint 5 · Look and feel, on the web

Scope for the browser game served from `dist/`. The story, jobs and places are finished. This sprint improves how the first 15 minutes look, read and feel. No new jobs, areas, downloads, dependencies or packaged builds. `desktop/` and `tools/edition/` stay as they are.

## What a new player saw at the start of the sprint

Captured on `0dfada8` at 1280 × 720, 960 × 540 and 844 × 390.

1. In a conversation the camera stays behind the player, who hides the person speaking.
2. Signs, trunks and guests close to the camera cover the player on foot, in fights and in vehicles.
3. The Free Roam screen reads as an app: a permanent music player, up to eleven buttons, and two prompts for the same key.
4. Pursuit messages read as debug output, such as `chase · 100% suspicion · Search radius 14 m`.
5. A collectible's prompt can cover a conversation.
6. The paving glitters with square, noisy highlights.
7. Rocks and bollards show large flat facets near the camera, and palm trunks show stepped seams.
8. The player stands stiffly, arms held away from the body.
9. Free Roam opens without pointing at the first job.
10. Starting a job beside its giver takes two presses of E, and near the edge of the ring the second prompt disappears.
11. The first choices tell the player to use the phone while the answers are already on screen.
12. A fight outside the boxing ring shows nothing about the opponent, and movement tips stay up during it.
13. Lamp flares end in hard vertical edges close to the camera.

Points 10 to 13 come from an independent critique and were confirmed in the code.

## Original work split

Three contributors shared a checkout for the initial implementation. The integration pass then crossed these boundaries to check the complete experience.

| Owner | Files |
| --- | --- |
| Feel | `journey.js`, `visitor.js`, `stances.js`, `gait.js`, `footwork.js`, `lens.js`, `terrain.js`, `driving.js`, `helm.js`, `ride-*.js`, `vehicles.js`, `brawl*.js`, `crowd.js`, `attendee.js`, `neighbors.js`, `puppet.js`, `job-*.js`, `jobs.js`, `sandbox.js`, `missions.js` (prompt wording only), new `camera-*.js`, `tools/tests/{jobs,switching,vehicles,brawl,sandbox,stress}.mjs`, new `tools/tests/camera.mjs`, `docs/sandbox.md` |
| World | `materials.js`, `lighting.js`, `grounding.js`, `underfoot.js`, `vegetation.js`, `palms.js`, `island.js`, `props.js`, `passages.js`, `signs.js`, `gate.js`, `terrace.js`, `model.js`, `view.js`, `game-prints.js`, `gpu/`, `assets/{visibility,bounce}.bin` and the baked volumes, `tools/tests/{island,tidal}.mjs`, `docs/{RENDERING,gpu}.md` |
| Player | `app.js`, `index.html`, `style.css`, `hud.*`, `roam-ui.js`, `directions.js`, `actions.js`, `phone.js`, `settings.js`, `controls.js`, `gamepad*.js`, `heat*.js`, `pursuit.js`, `game-world.js`, `icons.js`, `radio.js`, `credits.js`, `vercel.json`, `tools/dev/{opening,release}.mjs`, `tools/tests/{hud,controls,settings,crew,heat,release}.mjs`, `README.md`, `docs/RELEASE.md` |

`tools/test.mjs` discovers new suites in `tools/tests/`.

## Work

**Feel**

1. Frame conversations in jobs and with the people who give them. Speaker's face and the player both visible, on a side with a clear view, eased in and out. The player can still look around and leave. Cramped spots fall back to the normal camera. Reduced motion cuts instead of gliding.
2. Keep the player visible. Pull in or slide past solid obstacles without popping, and fade guests and thin scenery that come between the camera and the player. Applies on foot, in fights and in vehicles.
3. A natural idle, weight on starts, stops and turns, and a clear hit reaction. Input response must not get slower, and distances, speeds and timings in jobs must not change.

**World**

1. Remove the square glitter from paving while keeping it wet and reflective. It must be stable as the camera moves.
2. Rocks, bollards and trunks that hold up at the player's distance, with more shape only where it is seen.
3. Contact shadows and light on people so nobody seems to float, if measurement shows it is missing. Keep the current colour mood.

**Player**

1. A Free Roam screen that belongs to a game. Radar, objective and one prompt by default. Everything else stays one obvious step away by keyboard, touch and controller. Music controls remain easy to find. All current accessibility settings keep working.
2. One prompt at a time. Conversation and job actions come before collectibles.
3. Pursuit, suspicion and search shown in plain words and symbols. The information needed to escape stays.
4. A first minute that leads to Dre without blocking a player who wants to wander, and clear job start, objective change and result moments.
5. A new release path, `/festival-r5/`, in both `index.html` and `vercel.json`.

## Contract

- `world.lens` gains `focus`: `null`, or `{x,y,z}` for the point a conversation is framed on. Feel writes and clears it. While it is set, Player adds the class `talking` to `document.body` and the HUD steps back.
- Saves, the seeded playthrough trace, events and method names keep their meaning.
- WebGL 2 and WebGPU match. The original target for Low was no extra draw calls or passes. The later Duck Shoot changes can activate one existing water draw while firing. [Equipment costs](RENDERING.md#equipment-at-arms-length) list the triangle and upload costs. Frame times here are from software graphics.

## Acceptance

Every item has a before and after capture from the same position, and a test where behaviour can be tested. All suites pass. No browser errors in the opening job, a chase, a fight, a ride and a 844 × 390 touch session.

## Status

Sprint 5 targets `develop`. See the [release checklist](RELEASE.md#prepare-a-candidate) for publication steps.

**Result.** All 13 points above are addressed. An independent critic compared 0dfada8 with this version from captures and judged it clearly better for a new player. That comparison found an `E Next` prompt left on screen after the ending, a speedometer label touching the buttons, and a Jump button beside the subtitles on phones. All three are fixed.

**Fixed during the combined review.** The conversation shot now holds until the player answers. It used to end with the last line and hide the speaker during the decision. A buggy near the gate no longer starts partly inside a stall.

**Checked together.** All 40 Node suites and `tools/check.mjs`. In Chromium with software graphics: the three opening jobs by keyboard, all three endings, the interface at every supported size, the save and offline checks, and the update from the live version and back. The seeded playthrough trace is unchanged, and a simulated two-hour session stays steady.

## Follow-up work

### Meeting people

Approach Kit by the gate on foot with the camera behind the player. Use the named **Talk** prompt, share a story and choose **Be friends**. Leave, then press **J** or open **Friends** on the phone. The close-up returns to the same follow view, position and heading. A reunion takes the player to the saved meeting place. The game checks the ground and the view of the guest before leaving the current venue. A friend can still visit another stage if their old meeting spot is blocked.

The walker and camera both need a clear view of the person. Jobs, rides, fights and pursuits retain their inputs. As the player stops near a waiting speaker, the camera can lift to see past the player's head. If the player starts a briefing while slowing down from a sprint, dialogue starts immediately and the camera frames the group as the player comes to rest. Looking around or starting to walk cancels the shot.

The camera checks the group again after a screen rotation. Nearby bystanders count when choosing the angle. The lens keeps both speakers in focus on High and Ultra. Speech timing drives small mouth, brow and hand movements and the listener's nod. Reduced motion keeps the shot still.

In all seven scenes that ask the player to identify someone, the nearest person in reach gets the first prompt. After a wrong guess, the clue, route and marker lead to the right person. Pressing the action button again no longer repeats the same wrong guess.

### Exploring the island

The route line meets the edge of the radar even on a bend. The route updates as an objective moves and takes account of the pier when changing between a vehicle on land and a boat or jet ski. A target directly behind the player points down.

The follow camera sees past a narrow trunk between the lens and the player. The physical collision grid is unchanged. Leaves near the sides of the view stay visible. The first-aid tents open towards the recovery spots. Their canvas, bedding and equipment have more detail at walking distance. The shore and rear cliffs share a weathered limestone surface.

At the two garden pools the waterfall is visible from the paths. The rocks keep their footprints. The spray, ripples and accelerating sheets of water share the same landing curve. A stone rim surrounds each water surface. After a camera cut, WebGPU preserves detail on the first frame and limits isolated bright reflections on rough surfaces.

### The Long Echo

Kit’s recorder shows the place, the time left and a progress bar. Moving inside the circle changes the instruction to **Hold still**. The indicator works with sound off. With **Island sounds** on, turn on the spot to hear the fountain jets, the delayed second splash at the west waterfall and the roller under each passing Sky Wheel cabin. The sounds are synthesized locally. The game never opens a microphone for this job.

In first person, the recorder’s two meters respond to the same sources as the sound mix. The red light comes on when a take is running and goes out on movement or completion. Reduced motion keeps the meters steady for a fixed source and direction.

A job result clears the previous prompt, choices, beacon and route immediately, including when an input advances the story between rendered frames.

### Carrying equipment

Look down in first person or turn the camera to see the player carry the cable, speaker, bowl or recorder. Both the player and the people in the story reach for grips on the actual models. One-handed items leave the other arm free. Aiming or firing a water toy temporarily stows the item. The job keeps track of it.

On the waterfront route in Ramp Season the generator has four wheels, a push bar, gauges and a coiled lead. Its height follows the ground at the axle. Guests leave room for the player and cart, and the shadow turns with the wheels.

### Games on the promenade

Choose a booth on the phone or walk up to it. The camera faces the target and the controls show how to play. Looking around returns control to the player. A gold band marks the release window, and the game keeps the final throw in view until the impact. Use **Leave game** to stop at any point. The bell and Dance-Off moved about 4.5 and 4.7 metres respectively to give the player a clear view past the planting.

The Hoops ball leaves the hand and arcs through the rim or bounces away. Top cans tumble as the supports fall. A good strike sends the puck up to the brass bell. Water from the borrowed blaster travels to the moving targets. The gallery lends one if the player has no water. Dance-Off uses the movement directions without walking away from the platform.

### Switches and wayfinding

In the nine switch puzzles, **On** and **Goal** show which lamps have power and which need it. The prompt names the post and the lamps it changes. The route points to a useful next switch and the player can still try any of them.

Walk up to a post facing the handle. The follow camera lifts to see over the player's shoulder. Looking around takes back control. Flip the handle and reverse it mid-swing to see it turn about the pin. The lamp on each face responds immediately, even while the handle is moving. The game sends the new lamp state to the screen reader on the same input, including the last move that solves the puzzle.

The radar updates on the same input that flips the switch. The nearby **Join crowd** action waits until the job ends so a second press cannot take the player out of Free Roam. Music controls remain available. Passing guests and dancers leave room for the posts, including when the Motion setting is off.

### Small screens

The narrow layout works down to 320 × 568 in portrait and 568 × 320 in landscape. During a game, the score can use the space normally occupied by the radar. The result stays above the replay button so the medal and prize are readable. On the shortest phones, touch actions fit in two rows. At 200% text, the lamps and instructions take priority over the repeated job title. The marker waits for a visible playfield after loading a saved job.

The layout check covered 14 viewports at all five text sizes. It exercised the dialogue, choices, recorder, nine switchboards in both HUD modes, phone, settings, story confirmations and credits. It also checked touch targets with the full HUD and with **More** open. The first-person and follow cameras kept the hoop, bell and gold release zone clear on the two smallest screens.

### Cost and verification

The landscape has 12,038 more triangles and 72,500 fewer vertices than `0dfada8`, with the same draw groups. Each first-aid tent adds 504 triangles and uses the shared mesh. The four lighting files and walk mesh together save 173,879 bytes. No additional render pass, texture download or runtime dependency is required. See [rendering measurements](RENDERING.md#ground-contact-and-shape) for the capture methods and limits.

The 40 Node suites include checks for both conversation cameras, light and collision data, route changes, hand placement, throws, all 96 reachable switch configurations and story continuity. The seed 47 story trace matches byte for byte. All 63 archived saves reached the credits. The two-hour simulated session completed and returned all borrowed people.

The [browser checks](RELEASE.md#rehearse-in-chromium) used software graphics, keyboard input, touch emulation and a simulated controller. All 12 story jobs and six contracts finished from their briefings with zero skipped steps. Two runs resumed the same checkpoint at the last switch puzzle and reached the credits, one using the controller on WebGL 2 and one using portrait touch controls on WebGPU.

### Remaining checks

Test frame times on a real graphics card and play on a physical phone and controller. Wet surfaces can still show a little grain when history is empty. The [publication checklist](RELEASE.md#prepare-a-candidate) still applies, using the path `/festival-r5/`.
