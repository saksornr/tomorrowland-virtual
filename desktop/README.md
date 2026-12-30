# The Last Set desktop prototype

The Windows x64 build runs a local, single-player client with Electron. This is an unsigned development depot. Steamworks integration, content clearance and native Windows acceptance testing remain separate release tasks.

## Build and test

Use Node.js 22.12 or newer and npm. Run these commands from this directory. The first install and build need internet access for pinned packages and Electron releases.

```sh
npm ci
npm test
npm run smoke
npm run build
npm run verify
npm run test:edition
```

- `npm test` checks origin handling, permissions on save keys and values, interrupted writes and the inventory.
- `npm run smoke` runs a small sandbox fixture against a temporary user profile, including the module worker, preload bridge, local storage and Quit.
- `npm run build` stages the shell and invokes [the edition generator](../tools/dev/edition.mjs). It replaces the previous staging folder and Windows build. Distribute the entire `build/The Last Set-win32-x64/` directory. Its launch executable is `The Last Set.exe`.
- `npm run verify` checks every depot file against `build/manifest.json` using byte counts and SHA-256. Retain the manifest separately with the build revision.
- `npm run test:edition` loads the packaged ASAR in the build host's Electron using a temporary profile, selects New game and checks Free Roam, character loading, the first on-disk save and a story download in that profile. It requires a working graphical runtime. On a headless Linux host with Electron system libraries, use `node_modules/.bin/electron --ozone-platform=headless --use-angle=swiftshader --ignore-gpu-blocklist test/edition.cjs` for software WebGL.
- `npm start` stages and runs the client locally without rebuilding the Windows depot. Use a test OS account to keep development saves separate from playthroughs.

## Runtime

The secure origin is `island://game`. The renderer runs sandboxed with context isolation and no Node integration. It can request mouse capture or fullscreen. The shell blocks remote requests, new windows and off-origin navigation. The preload exposes only quit, readSave and writeSave. Only the top-level game document can call these handlers. See [Electron security guidance](https://www.electronjs.org/docs/latest/tutorial/security) and [protocol registration](https://www.electronjs.org/docs/latest/api/protocol).

Windows saves live in the Electron user data folder under `%APPDATA%\\The Last Set\\saves`. The client owns each slot's checksum and backup generation. The shell accepts slots 1–3 and their backups, limits each UTF-8 payload to 16 MiB, flushes a temporary file and renames it in place. An interrupted pending file is ignored. The shell keeps startup and process diagnostics in `logs/desktop.log` and rotates the log after 1 MiB. Crash reporting is local only.

Before a release, install the exact depot on a clean Windows PC with networking disabled. Verify first launch, controller focus, mouse capture, fullscreen, audio, scene travel and Quit. Start each Wrong Drum route, force-close at each checkpoint, relaunch and inspect the saved objective and payout. Test a damaged primary in a disposable profile. Keep copies of the depot manifest, GPU model, driver, timing results and any crash logs.

## Sprint 1 playtest

Extract the entire x64 package into a writable folder and launch The Last Set.exe. Choose New game and a slot. Open the phone with K and find Jobs. Complete One Two, One Two, then meet Dre for [Wrong Drum](../docs/CAMPAIGN.md). Use Escape or Start to pause. Continue selects a save on the title screen. Wrong Drum restarts at the beginning of the current objective.

The browser release still has its existing launch flow. Legacy progress is copied once from the same origin when slot one is empty. The installed application cannot read the public site's browser profile. Graphics and audio preferences are shared across slots. Photo albums live separately in local storage.

Use **Settings → Story → Download story** to carry a campaign between the browser and desktop editions. Open a destination slot, choose **Load story file**, check the progress and confirm. From the title screen choose **Continue** and the same slot. **Restore backup** swaps that slot’s previous story with the current one. The other slots, photos, friends and settings stay in place.

For the following checks, make Playwright available to Node and run from the repository root after building.

```sh
node tools/dev/desktop-menu.mjs
node tools/dev/desktop-smoke.mjs desktop/build/app/client
node tools/dev/desktop-smoke.mjs desktop/build/app/client --gpu
node tools/dev/desktop-profile.mjs desktop/build/app/client --software
```

The last command checks GPU timing readback using software rendering. Omit `--software` to profile the staged client in installed Chrome on a Windows GPU at 1280 × 720. Check the detector and driver on the test machine. The startup figure includes the automated menu selection. This test does not measure startup of the installed executable.

Each build writes an unpacked asset inventory to `build/asset-review.json`. It includes hashes and references to available notices. Inventory generation does not grant commercial clearance. Keep permissions and sign-off evidence outside the generated build folder.
