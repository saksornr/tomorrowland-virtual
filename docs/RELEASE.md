# Releasing the TMR Lands browser game

The repository root contains this guide under `docs/`, tests under `tools/`, and the complete site under `dist/`. Vercel publishes the production domain from `main` according to the [handoff](HANDOFF.md). Work on `develop`. **Only the owner decides to publish.** Merging to `main` can make the change public immediately. No build, asset regeneration or package installation is needed to serve the site.

## Start locally

Use Git, Node 22.16 or newer and Python 3. Run commands in the repository root. This loopback server exposes only the game.

```sh
python3 -m http.server 8586 --bind 127.0.0.1 --directory dist
```

Open [the map](http://127.0.0.1:8586/) in a current browser. Choose **Start story** or press **R** for Free Roam. Move with **W A S D**, look with the arrow keys, interact with **E**, open the phone with **K** and go back with **Escape**. On a phone use the left stick, drag to look and tap the prompt. Stop the server with Ctrl+C. Saves are local to this browser, profile and origin. Switching ports or hosts starts a separate save.

## Prepare a candidate

1. Record the current production commit and deployment ID. Verify a previous working deployment is available. See the rollback warning below before testing any real saves.
2. Read [the asset inventory and owner questions](ASSETS.md). Resolve outstanding permissions and attribution questions before public distribution.
3. This candidate uses `/festival-r7/` after Sprint 6’s `/festival-r6/`. Pick a **new, unique release path** for every different set of published bytes. Change the matching prefix in [index.html](../dist/index.html) and [vercel.json](../vercel.json) together. Never reuse a path for different files, including a hotfix. Keep the old root asset URLs blocked with HTTP 410. Update the expected prefix in [the release test](../tools/tests/release.mjs). A byte-identical promotion can keep its tested path.
4. Test the final committed candidate. A clean working tree has no output from the status command. Store the evidence outside the repository. These shell commands require tar, cmp and mktemp.

```sh
git status --porcelain
git rev-parse HEAD
node tools/test.mjs
out=$(mktemp -d)
echo "$out"
git archive HEAD dist | tar -x -C "$out"
node tools/dev/release.mjs manifest > "$out/working.tsv"
node tools/dev/release.mjs manifest "$out/dist" > "$out/export.tsv"
cmp "$out/working.tsv" "$out/export.tsv"
```

Stop on any failure or difference. Each manifest line gives SHA-256, byte length and path under `dist`, separated by tabs. This comparison catches stray local files as well as changed or missing bytes. Check the exported tree independently with the local server above, replacing `--directory dist` with `--directory "$out/dist"`.

## Rehearse in Chromium

The browser checks need Playwright, its matching full Chromium build and the browser’s system libraries. The headless shell alone cannot test the back/forward cache. The update test needs the old commit in local Git history. Use an existing installation or set up a disposable one outside the checkout. Keep the same shell and `out` from the previous step.

```sh
npm install --prefix "$out/browser" playwright
"$out/browser/node_modules/.bin/playwright" install chromium
export NODE_PATH="$out/browser/node_modules"
git rev-parse --verify b61fad0^{commit}
git rev-parse --verify e5665c1^{commit}
node tools/dev/opening.mjs load "$out/dist"
node tools/dev/opening.mjs ui "$out"
node tools/dev/opening.mjs ui "$out" --short
mkdir -p "$out/readout" "$out/compact" "$out/map"
node tools/dev/opening.mjs ui "$out/readout" --meter
node tools/dev/opening.mjs ui "$out/readout" --short --meter
node tools/dev/compact.mjs "$out/compact"
node tools/dev/compact.mjs "$out/compact" --touch
node tools/dev/map-layout.mjs "$out/map"
node tools/dev/map-layout.mjs "$out/map" --touch
node tools/dev/passport-layout.mjs
node tools/dev/passport.mjs
node tools/dev/passport.mjs --gpu
node tools/dev/loader.mjs
node tools/dev/lineup.mjs
node tools/dev/shadow-filter.mjs
node tools/dev/recovery.mjs "$out/recovery"
node tools/dev/pause.mjs
node tools/dev/pause.mjs --gpu
node tools/tests/story-file.mjs --browser "$out/stories"
node tools/tests/settings.mjs --browser "$out"
node tools/tests/tidal.mjs --browser
node tools/tests/tidal.mjs --quality
node tools/dev/opening.mjs audio
node tools/dev/encounters.mjs keys
node tools/dev/encounters.mjs pad
node tools/dev/encounters.mjs portrait
node tools/dev/encounters.mjs landscape --gpu
node tools/dev/fairground.mjs keys "$out/fairground"
node tools/dev/fairground.mjs pad "$out/fairground"
node tools/dev/fairground.mjs portrait "$out/fairground"
node tools/dev/fairground.mjs landscape "$out/fairground" --gpu
node tools/dev/fairground.mjs portrait "$out/small" --small --large-text
node tools/dev/fairground.mjs landscape "$out/small" --small --large-text
node tools/dev/fairground.mjs portrait "$out/eyes" --first --small --large-text --full
node tools/dev/fairground.mjs landscape "$out/eyes" --first --small --large-text --full
node tools/dev/settle.mjs
node tools/dev/release.mjs platform "$out"
node tools/dev/release.mjs update "$out/legacy"
node tools/dev/release.mjs update "$out/previous" --previous
node tools/portable.mjs "$out/TMR-Lands.html"
node tools/dev/offline.mjs "$out/TMR-Lands.html" --out "$out/offline"
node tools/dev/offline.mjs "$out/TMR-Lands.html" --gpu --out "$out/offline"
```

The browser launcher shares two software 3D slots and a separate slot for lightweight layout, menu and audio checks across runs. Allow several minutes per 3D check. Inspect the captures. Verify legible subtitles, choices, all endings and the five notice links in **Settings → Guide**. The encounter runs meet Kit in third person, make a friend and return from the Friends list. The [WebGPU cut test](RENDERING.md#settling-after-a-cut) checks the first image and the next few frames of movement. The platform run checks a delayed scene, failed downloads, retry, history navigation, save contention, storage failures, offline play after loading and suspended audio. Check the reported page-cache result. An ordinary history reload alone cannot prove a cached page resumed.

The layout audit tests 14 viewports at five text sizes. The separate `--short` run adds 420 × 240 and 480 × 270 at the same sizes. Add `--meter` to reserve space for a two-line performance readout. It checks caption clearance, choices, the recorder, all nine switchboards in both HUD modes, the phone, settings and credits. It checks focus and cancels each story action with Escape, including loading a file. At 320 × 568 and 568 × 320 with 200% text, it taps the visible controls with the full HUD and with **More** open. The fixture covers Friends, the last switch puzzle on backup power and Ring the Bell.

The map test projects all five pins with the opening camera. It checks the start, continue and missing-path prompts with the readout on and off, then uses the gallery coordinates for the 3D retry. Each action must remain reachable without covering a stage, another action or the music player. The shop and Crew room checks keep the current balance, item, price and Buy button in view together.

In Free Roam, check that the passport button announces the current stamp count. The passport layout test uses a damaged layer preference and checks all nine controls at 17 viewport sizes. Repeat it with `firefox` and `webkit` as the first argument. The live test uses Phone → Map and the M key, changes a layer, pins a destination and checks the return from the album. On a short screen, the phone should cover the other controls completely so taps near the corners cannot activate them. With long credits, Tab and Shift+Tab move between the text and the exit button. Test scrolling the text with the keyboard and D-pad.

The loader test holds the main module, checks both recovery actions at 320 px and opens the gallery without requesting a graphics context. **Try 3D** must remove the `gallery` query parameter and preserve the renderer choice and Free Roam address. Repeat the gallery check in the standalone file with networking disabled.

The web build starts five scene downloads as the page loads. The loader test waits 15 seconds before reading their bodies, then checks the HTTP server for duplicate transfers. It also verifies that the 3D modules begin downloading before the main script finishes. A direct gallery visit skips both the scene files and the 3D modules. The desktop and single-file builds read the files on demand.

The lineup check runs at desktop and short landscape sizes and at 320 × 480 with 200% text without contacting a media provider. It compares visible and accessible button names, changes an artist’s time slot, checks keyboard focus and verifies overlap warnings after saving and reloading My Plan.

For broader compatibility checks, install Playwright’s matching Firefox and WebKit. Repeat the `compact.mjs`, `map-layout.mjs` and short UI runs with `--engine=firefox` or `--engine=webkit`. Run `node tools/dev/loader.mjs firefox`, `node tools/dev/lineup.mjs firefox` and `node tools/dev/compat.mjs firefox "$out"`, then repeat with `webkit`. Record whether the browser actually started WebGL 2 or used the gallery. A gallery pass alone cannot establish 3D support.

If headless Firefox lacks a WebGL adapter, run `node tools/dev/compat.mjs firefox "$out" --headed --require-gl` on a display with WebGL 2. Linux hosts with Xvfb and Mesa can also run it under `xvfb-run -a` for a software rendering check. The 3D path tests movement, phone navigation and loading a downloaded story up to Cancel.

Add `--file="$out/TMR-Lands.html"` to the same compatibility command to open the standalone file with the browser offline. Repeat with WebKit. The test fails if the game attempts any HTTP requests. A browser without WebGL 2 can exercise the embedded gallery by omitting `--require-gl`.

To check contact shadows, run `node tools/dev/shadow-filter.mjs firefox --headed` or `node tools/dev/shadow-filter.mjs webkit`. The test renders 897 samples of a known depth pattern through the game’s shader and compares them with a CPU reference. Softpipe and the generic renderer label it can expose in Firefox use explicit texel weights. On the other tested adapters the hardware combines the weights in four lookups. Allow one level of rounding in the 8-bit result.

The story test downloads live progress, rejects damaged and oversized files, checks cancellation, imports a checkpoint and restores the previous game. The loader test stalls the main script and exercises Reload before the game can start. The recovery test delays both lighting files, removes the walk mesh and forces WebGL context loss during a New Game confirmation. The pause tests count self-scheduled frames and check that taking a photo still works. The portable tests open the generated file with networking disabled and fail if any HTTP requests occur.

The booth checks project the hoop and the crown of the bell through the actual camera. Inspect the release strip and score at 320 × 568 and 568 × 320. The entire gold zone should stay visible during a swing. The touch runs open and close **More** before a swing, finish the round and check that the replay button clears the medal. The `--full` runs enable the full HUD and toggle sprint.

Run each job independently. The following loop writes a log and captures for each. Stop at the first failure and read the last step in its log.

```sh
for run in sound1-pad sound2-pad sound3-pad sound4-keys style1-touch style2-keys \
  style3-keys style4-keys street1-keys street2-keys street3-keys finale-pad \
  sound5-swap sound6-pad style5-touch style6-keys street4-keys street5-pad
do
  node tools/dev/release.mjs "${run%-*}" "${run#*-}" "$out" > "$out/$run.log" 2>&1 || break
  grep '^PASS' "$out/$run.log" || break
done
```

For example, rerun `node tools/dev/release.mjs sound6 pad "$out"`. Add `--resume` to use that run’s most recent checkpoint, or `--realtime` for the wall clock. Each starts at a briefing with prerequisites saved. Inputs use the keyboard, touch or a simulated standard gamepad. The driver reads state and advances the browser clock between inputs. The swap run disconnects the controller, resumes by keyboard and finishes on touch. Verify 18 passes, zero skipped steps and no browser errors. Check that completed jobs release their controls immediately. The muted `street2` run captures the countdown at the fountain, waterfall and Sky Wheel. Check each label, progress bar and remaining time. Check the **On** and **Goal** labels in every switchboard capture for contrast, clipping and a legible instruction. The driver compares each row with the game state and follows the radar to solve the circuit. Add `--portrait` for a 390 × 844 viewport or `--gpu` to require WebGPU. The [campaign tests](CAMPAIGN.md) cover alternate routes and old saves. Also run the [rendering checks](RENDERING.md) on target hardware.

## How updates work

The default rehearsal starts from the unversioned site at `b61fad0`. The `--previous` rehearsal starts from `e5665c1`, including its immutable release paths. Both switch to the local candidate on the same loopback origin and back again. A running older page may reuse an already cached worker. A request for a retired path that reaches the server must return HTTP 410. It uses [Vercel’s default browser cache policy](https://vercel.com/docs/caching/cache-control-headers) of `public, max-age=0, must-revalidate`, content-based test ETags and the project’s [static routing rules](https://vercel.com/docs/project-configuration/vercel-json). The local test models browser revalidation and a deployment switch. It cannot validate account settings, real CDN propagation or the host’s routing implementation.

| Situation | Old unversioned paths | Candidate |
| --- | --- | --- |
| A running tab starts Island Radio after the switch | The old page can load a new worker. | The old worker URL returns 410. The loaded radio can synthesize locally. Reload for current assets. |
| Reload or returning visit | The browser revalidates files separately. Both visits loaded the current game in the stable-host test. | Current HTML selects one release path for modules, styles, fonts, artwork and workers. Bookmarks stay on the document URL. |
| Publication between old HTML and scripts | The old HTML can execute new modules. | Unversioned scripts fail closed. Manually reload a stuck legacy tab. |
| Rollback between new HTML and scripts | A mixed page is possible. | The missing release path trips the **Reload** prompt. Retrying opens the previous build. |

HTTP on loopback serves plain files. The update rehearsal opts into the hosted path with `?hosted`. HTTPS hosting requires the matching routes. For a negative control run `node tools/dev/release.mjs update "$out/before" --baseline`. This disables the protection locally and **should fail** at the mixed-release assertion. The normal command must pass. Keep the per-phase JSON request logs.

## Publish and verify

1. The owner reviews the exact candidate, clean-export comparison, automated results, asset questions, hardware checks and playtest notes. Stop for lost saves, mixed code, a blocked story, missing files, unreadable controls or an unresolved release decision.
2. Verify that the intended Vercel project tracks this repository’s `main`, uses the root configuration and publishes `dist/`. Review the deployment preview if available, including a cold visit, a deep link, loading errors and scripts under the selected prefix.
3. Only after approval, merge the reviewed candidate into `main`. Confirm the production deployment succeeded and its source matches the reviewed tree. Record the resulting commit, deployment ID, prefix and manifest.
4. In a fresh profile, open production and check the map, **Start story**, movement, a choice, reload and **Settings → Guide**. Repeat from a tab open across the switch. Inspect the document headers and module URLs in the Network panel. Confirm a legacy module cannot return the new script. Test stable audio and a real phone and controller. If a check fails, stop rollout and assess rollback.

## Roll back safely

**An old build can permanently discard newer progress on its next save.** For `b61fad0`, [Story’s round trip](CAMPAIGN.md) kept cash, completed story jobs, times, medals, unlocks, flags, statistics and seed. It dropped all 19 tested active checkpoints, contract records, route history, the explicit ending and newer crew, incident and island data. A backup choice recovered one solo ending on re-upgrade. Replaying in the old build can overwrite first choices. Do not count on recovering discarded data.

1. Prefer a tested forward fix if the old writer would destroy progress. Before opening the old game, ask players to finish a step, use **Settings → Story → Download story** if available and close other tabs. A legacy build may have no import command. Keep the file for a compatible build. For a private recovery copy, use the browser’s developer tools, Storage or Application, Local Storage for the exact production origin. Copy the full raw values of `tmr.sandbox` and, if present, `tmr.sandbox-before-ending` and `tmr.storyBackup` to private files. Never send them with a report. The server has no copy.
2. The authorized operator uses Vercel’s [Instant Rollback](https://vercel.com/docs/instant-rollback) to select the recorded working production deployment. Confirm its commit and domain. If the deployment is unavailable, prepare a reviewed revert restoring the known working site **and configuration** on `main`. Use a fresh path for any changed bytes.
3. Verify that a clean visit and a normal reload run the old game. Retest the map, movement, audio and a disposable save. Notify players to reload stale tabs. Record what changed and when.
4. Correct `main` through review. Instant Rollback pauses automatic production-domain assignment. Promote a verified replacement to resume it. After a compatible release is back, restore private copies only on the original origin with other tabs closed. Preserve the current values first, replace the saved values in browser storage and reload before playing. Verify the ledger and checkpoint.

## Known limits

- **High** — A legacy tab cannot receive new save protection retroactively. Close old tabs before continuing. Two simultaneous writes can still race between reading and writing browser storage. Keep one active tab.
- **High** — Blocked or full storage can prevent saving. Use **Download story** while the tab is open. Free space or allow site storage before leaving. Clearing site data can remove all local progress. A running tab may still save its in-memory story again.
- **Medium** — Offline play covers resources already loaded. Reloads, unseen areas, guest voice banks and optional external players may need a connection. A failed download can leave an old page waiting until a manual reload.
- **Medium** — Software Chromium and simulated controls do not establish frame rate, audio quality, accessibility or compatibility on real hardware. Test supported browsers, mobile orientations, audio interruptions and a physical controller before sign-off.

## First-time playtest · 10–15 minutes

Give a new player a fresh browser profile and one input device. Avoid explaining the controls. Ask them to start the story, find the first person, make a choice and tell you what they expect next. Ask them to open the phone, locate their current job, enlarge the text and find the credits. Have them switch away, return and reload once. Ask what they kept and how they would continue. Record the device type, browser, elapsed time to first movement and first decision, missed lines, blocked actions and where they needed help. Omit personal details and save contents.
