# Web release inventory

Run `node tools/dev/release.mjs manifest` for the individual paths, byte counts and SHA-256 digests. The table covers `dist/` only. Each wildcard matches one part of a path. The release suite checks that every file matches one row. This is an evidence record. **Unknown** means the repository, notices and inspected metadata do not establish the answer. A tool or model licence alone does not document a licence for its output.

| Files relative to dist | Source evidence | Licence or missing record |
| --- | --- | --- |
| `mark.svg` | Vector paths first in b294e28. Designer and source unknown. | Unknown |
| `assets/gallery/tall/*.webp`, `assets/gallery/wide/*.webp`, `assets/gallery/square/*.webp`, `assets/album-*.webp` | Scene captures per [gallery tool](../tools/gallery.cjs) and [README](../README.md). 113 tall, 113 wide, two square, four album covers. | Unknown, including depicted material |
| `assets/monitors.webp` | [Phone atlas](../tools/people/monitors.cjs) made from tall stage views. | Unknown |
| `assets/cj.webp`, `assets/cj-portrait.webp` | [CJ notes](../tools/people/CJ.md) describe ImageGen with a supplied game screenshot and a crop of the rendered character. Screenshot origin and permissions unknown. | Unknown |
| `assets/mali.webp`, `assets/mali-portrait.webp` | [Mali notes](../tools/people/Mali.md) describe ImageGen, costume references and the passport image. | Unknown |
| `assets/faces.webp`, `assets/faces2.webp`, `assets/prints.webp`, `assets/prints-woven.webp` | [Character notes](../tools/people/README.md) describe generated face grids and fabric sheets. The character notice says these were made for the game. Exact source inputs unknown. | Unknown |
| `assets/visitors.webp`, `assets/kit-portrait.webp`, `assets/pim-portrait.webp`, `assets/nara-portrait.webp` | Added with the three playable guests in ebed526. Individual portrait sources unknown. | Unknown |
| `assets/botanical.webp`, `assets/day.webp`, `assets/dusk.webp`, `assets/expressions.webp`, `assets/fragment.webp`, `assets/limestone.webp`, `assets/record.webp`, `assets/sculptures.webp`, `assets/terrain.webp`, `assets/visions.webp` | README describes generated artwork generally. Individual creators, input references and processes unknown. | Unknown |
| `assets/people.bin` | [Character notice](../dist/vendor/Characters.LICENSE.txt) and [builder](../tools/people/README.md). MakeHuman core mesh, body and expression targets and weights. Ten CMU Graphics Lab Motion Capture Database walks and dances, retargeted from the dm_control 2020 position fit. Take IDs and NSF credit in the notice. | CC0 1.0 for the listed MakeHuman core data. Terms for CMU recordings, position fit and combined output unknown |
| `assets/voices/*.bin` | 23 named banks and sidecast. [Voice notes](../tools/voices/README.md) and [notice](../dist/vendor/Voices.LICENSE.txt) describe synthesized speech and timing data from mixed English vectors, Kokoro-82M v1.0 and ONNX Community conversion. No model bundled. | Notice reports Apache 2.0 for separate model and embeddings. Output licence unknown |
| `assets/reliefs.bin` | [Relief tool](../tools/reliefs.cjs) uses fragment and sculptures. README specifies Depth Anything V2 Small. | Model and output terms unknown here |
| `assets/visibility.bin`, `assets/bounce.bin`, `assets/hall.rays`, `assets/island.rays`, `assets/island.walk` | Offline scene data. See [visibility](../tools/bake.mjs), [bounce](../tools/bounce.mjs), [volumes](../tools/volumes.mjs) and [walk mesh](../tools/walk.mjs). | Unknown |
| `vendor/three.js` | Three.js r170 per README. | [MIT](../dist/vendor/three.LICENSE.txt) |
| `vendor/cinzel.woff2` | Cinzel, identified by font metadata. Notice names the Cinzel Project Authors. Exact download unknown. | [SIL OFL 1.1](../dist/vendor/Cinzel.LICENSE.txt) |
| `vendor/dm-sans.woff2` | DM Sans, identified by font metadata. Notice names Google Inc. Exact download unknown. | [SIL OFL 1.1](../dist/vendor/DM-Sans.LICENSE.txt) |
| `vendor/*.LICENSE.txt` | Five bundled notices linked above. | See each notice for the specified material |
| `index.html`, `*.css`, `*.js`, `gpu/*.js` | Interface, inline icons, code, shaders and embedded data in the source tree. See below. | Project licence and separate grants for the embedded material unknown |

All 255 WebP files have image chunks. Four also have extended headers and alpha. None carries an EXIF, XMP or ICC profile chunk. The repository does not identify a separate licence for the collection.

## Material in modules

- Geometry, rigs, costumes, textures and scenery are also constructed at runtime. The [README](../README.md) describes original meshes. The in-game Guide describes MainStage as modelled from photographs of Consciencia. The Guide links the official photo gallery. The source of each reference is unknown.
- Island Radio is identified as an original Web Audio score in [radio.js](../dist/radio.js) and the README. [Stage audio](../dist/stage-audio.js), [soundscape](../dist/soundscape.js) and [effects](../dist/effects-audio.js) implement local sound. Individual authors and licence grants are unknown.
- Story, dialogue, characters, place and activity data reside in modules including `missions*.js`, `cast.js`, `data.js` and `routes.js`. The notices describe fictional guests. Individual source records and licence grants are unknown.
- The README cites the festival lineup and an archived timetable for `timetable.js`. `videos.js`, `recordings.js`, `mixes.js` and `set-clock.js` contain catalogue and timing data. The README identifies a replay collection and SoundCloud mixes. External players request media on demand. Streaming permissions and metadata reuse terms are unknown.

## Questions for the owner before publication

1. Which names, likenesses, costumes, portraits, voice identities and supplied references are cleared for this use, including CJ and the artist list?
2. What covers event branding, logos, venue names, the stage design, photographs, timetable and promotional images?
3. Which publishers and platforms permit each linked or embedded performance, stream, thumbnail and alternative recording in this context?
4. Where are the source records and permissions for the remaining artwork, motion recordings, fitted data, speech output, music and generated assets? Are the bundled notices and credits complete for this distribution?
