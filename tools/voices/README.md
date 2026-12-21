# Festival dialogue

The player needs only the static site. All 3,176 clips are rendered.
Each of the 16 crowd voices has a bank of 97 lines, including eight
introductions and two three-part stories. Mali, CJ, Dre, Toni, Nara, Pim and Kit each
have their own bank. The 2,831 dialogue clips include 662 player lines
for five leads. A separate bank holds 345 short lines from
[sidecast.js](../../dist/sidecast.js), used for pairs of guests talking
nearby and friends calling out across the crowd. It loads on demand when
Island sounds, guest voices and Motion are on in first person.
Some names have explicit
pronunciations in `bake.py` so their vowels and stress remain consistent.
The original English scripts, guest names and performance variants are in
[cast.js](../../dist/cast.js), [cj.js](../../dist/cj.js),
[mali.js](../../dist/mali.js), [gate.js](../../dist/gate.js) and [player-lines.js](../../dist/player-lines.js). Questions and replies take the same paths in
[conversation.js](../../dist/conversation.js) whether the player picks a
button, types or uses optional browser dictation.

## Rebuild the sound banks

Use Python 3.10 or newer, Node 22, FFmpeg with libmp3lame and a local copy
of the [Kokoro 82M ONNX release](https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX).
Run these commands in Bash at the repository root. The model, voice vectors,
Python environment and intermediate recordings stay outside the website.

```sh
work=$(mktemp -d)
python3 -m venv "$work/env"
source "$work/env/bin/activate"
python -m pip install -r tools/voices/requirements.txt huggingface_hub
hf download onnx-community/Kokoro-82M-v1.0-ONNX \
  --revision 1939ad2a8e416c0acfeecc08a694d14ef25f2231 \
  --local-dir "$work/kokoro" onnx/model.onnx \
  voices/{am_michael,am_puck,am_fenrir,am_eric,am_echo,bm_george,bm_lewis,bm_fable,bm_daniel}.bin \
  voices/{af_heart,af_aoede,af_nicole,af_sarah,af_bella,af_nova,af_kore,bf_emma,bf_isabella,bf_lily}.bin
python tools/voices/bake.py "$work/kokoro"
node tools/social.mjs
node --test tools/voices/turns.mjs
```

To render just two banks, append `--cast maya leo` to the Python command.
Use `--cast cj dre toni` for the crew, `--cast cj mali nara pim kit` for all playable
guests including their questions, and `--cast sidecast` for the location recordings.
The cache hashes the line, performance and mixing version. Increment the
version in the cache key when changing the recording or mixing code.
Inference uses ONNX Runtime on CPU. The small extra output in the in-memory
graph exposes token durations so phonemes line up with the recording.

## Format

Every bank starts with a little-endian unsigned 32-bit JSON byte count,
then a UTF-8 object mapping line IDs to triples. A triple gives the byte
offset from the end of the index, the number of animation frames and the
MP3 length. At that offset are two bytes per 25 ms frame, followed by one
complete 24 kHz mono MP3. The low nibble of the first byte describes jaw
aperture. Its high nibble describes lip rounding. The second byte follows
syllable intensity. The runtime interpolates from the Web Audio playhead,
including each guest's individual rate and the device output latency.

The build script uses the tokenizer from kokoro-onnx and eSpeak NG via
phonemizer. Only the resulting audio and facial cues ship with the game.

## Two speakers

On an explicit dialogue choice, the game plays the local protagonist's
question in the centre of the stereo field. It schedules the spatial
guest reply on the same Web Audio clock. The facial tracks start at
the guest's first syllable. Choosing another line, muting voices or
leaving cancels both sources. The guest can reply immediately if the
player recording is unavailable. Typed input, dictation, automatic
follow-ups and the visitor outfit always use the guest voice alone.
