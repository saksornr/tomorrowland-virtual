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
| `update(dt,journey)` | Every simulation step, `dt` up to .34 s. Substep anything stiff. |
| `frame(camera,quality)` | Once per displayed frame, for visuals only. Quality is 0, 1 or 2. |
| `command(name,down)` | A button changed. Return `true` to consume it. |
| `offer(journey)` | Return `{label,distance,use(),priority?}` for the E prompt, or null. |
| `prompt(journey)` / `use(journey)` | Override the prompt and E entirely, for example while riding. |
| `blips()` | `[{x,z,color,size?,area?,label?}]` for the radar and the map. |
| `busy` | `true` while something moves that must keep rendering in reduced motion. |

Systems never import each other. Look up another with `world.byId.heat` and treat it as optional, or use events. Everything must also work in Node without a renderer: `world.guests`, `world.sounds` and `world.people()` can be null.

`world` also has `journey`, `field`, `parent` (add meshes here), `U`, `lights`, `material`, `guests`, `puppets`, `player`, `lens`, `held`, `cash`, `time`, `clock`, `reduced`, `toast(text)`, `pay()`, `spend()`, `save()`, `shake()`, `on()`, `emit()`.

- `world.player` is `{health,max,down}`. `down` is seconds left on the ground. The brawl system owns it. Others call `world.byId.brawl?.hurt(amount,{x,z,force,by})`.
- `world.lens` is `{aim,shake,kick,fov}`. `aim` (0 to 1) moves the camera over the shoulder and slows the walk. The soakers system owns `aim` and `kick`. Vehicles own `fov`.
- `world.pace` optionally scales walking speed.
- `journey.push` is an external velocity `{x,z}` that fades out. Use it for shoves.

## Vehicles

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

## Tone

Mischief, water and cartoon fist fights. Nobody is seriously hurt: people sit up, laugh it off or shake a fist. No blood, no firearms. Children are never shown or involved. Security escort and fine you. Names and artwork are original. Do not use names, logos, characters or music from other games.

## Style

Match the existing modules: ES modules without dependencies, two-space indents, short comments that explain why. Meshes come from `Batch` in `model.js` and are lit with `lightField(b.lights).illuminate(b.finish())`, then `new T.Mesh(b.geometry,world.material)`. Reuse geometry between instances. Custom shaders are GLSL in `T.ShaderMaterial` and must stay within what `docs/gpu.md` lists, because the WebGPU backend translates them.

Imports are relative with a `./` prefix and must not form a cycle. The offline edition cannot bundle one.

## Tests

`node tools/test.mjs` runs all suites side by side in about 20 seconds. Name suites to run a selection. Add yours as `tools/tests/<name>.mjs`. `tools/tests/harness.mjs` creates a world in Node with the shipped walk mesh. `tools/browser.mjs` opens the real game: `globalThis.tmr` has `journey`, `world`, `command()`, `camera`. Two browsers may run at once on a machine. Others wait for their turn, so check several things per session.
