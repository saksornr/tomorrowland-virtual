# Character assets

The game ships its finished assets in `dist/assets`. These tools are for rebuilding the clothed meshes, motion library and phone displays. To run the game, serve `dist` directly.

## Rebuild the mesh and motion stream

The inputs are [MakeHuman core data](https://github.com/makehumancommunity/makehuman/blob/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/LICENSE.md) and the [2020 position fit](https://github.com/google-deepmind/dm_control/blob/main/dm_control/locomotion/mocap/cmu_mocap_data.py) of the [CMU Graphics Lab Motion Capture Database](http://mocap.cs.cmu.edu/). See [character credits](../../dist/vendor/Characters.LICENSE.txt) for acknowledgements and take numbers. Keep the source data and dependencies in a scratch directory outside the site.

These commands start in the project root. The build was tested on Linux with Python 3.10.12.

```sh
project="$PWD"
work="$(mktemp -d)"
cd "$work"
python3 -m pip install --target py numpy==1.26.4 scipy==1.13.1 fast-simplification==0.1.12 h5py==3.11.0
git clone --filter=blob:none --no-checkout https://github.com/makehumancommunity/makehuman.git core
git -C core checkout a8bc2d54ff0ac92e78ff71431b1023eda42bf482 -- \
  makehuman/data/3dobjs/base.obj makehuman/data/rigs/default_weights.mhw \
  'makehuman/data/targets/macrodetails/*young*.target' makehuman/data/targets/expression/units
curl --fail --location https://storage.googleapis.com/dm_control/cmu_2020_dfe3e9e0.h5 --output cmu.h5
echo 'dfe3e9e0b08d32960bdafbf89e541339ca8908a9a5e7f4a2c986362890d72863  cmu.h5' | sha256sum --check
OPENBLAS_NUM_THREADS=1 PYTHONPATH="$work/py" python3 -B "$project/tools/people/build.py" core --mocap cmu.h5
cd "$project"
node tools/people.mjs
```

## What gets packed

- `mesh.py` and `build.py` fit ten adult builds. `geometry.py` reduces the source weights to the 19 frames used by the player and crowd. `anatomy.py` retains exposed skin, builds a phone grip and two finger curls, and refines the hands at the closest distance. The index finger can point while the other fingers close.
- `cj.py` sculpts the sound engineer and fits a ribbed tank, relaxed jeans, pockets and belt loops. See [CJ](CJ.md) for the materials, crew and portrait texture.
- `mali.py` fits the costume designer’s face, halter, skirt, shorts and embellishments. See [Mali](Mali.md) for the materials and portrait texture.
- `head.py` builds the expressions, eye surfaces, lashes and teeth. `loops.py` and `contours.py` preserve the boundaries around the eyes, mouth and neck. `scalp.py` samples the head at the roots of the hair.
- `tailor.py` and `sewing.py` cut and drape the clothing, including hems, collars and cuffs. `rows.py` simplifies the dressed figure for the middle rows. Hair, jewellery, lanyards, passes and phones are generated in the browser and shared across instances.
- `phrases.py` uses only the position channels of the ten selected takes. It resamples each cycle into 96 frames with 31 signed channels. The character solver plants the feet, adds individual upper-body movement and aims the wrists and palms for gestures.
- `build.py` writes a gzip stream. A little-endian length precedes the padded JSON header, which holds the version, joint markers, scalp samples and vertex and index counts. Each level of each figure uses 40-byte vertices and 16-bit triangle indices. The motion samples follow the last index buffer. Update `decodePeople` in `dist/ensemble.js` if the format changes.

## Textures and previews

`faces.webp` and `faces2.webp` are original generated 4 × 4 portrait sheets of fictional adults. `dist/faces.js` records the eye, nose and lip positions in each 1254-pixel sheet. The same charts supply fine features as the eyelids and mouth move. `prints.webp` and `prints-woven.webp` contain 16 independent graphics and 16 repeating fabrics. The game keeps these source sheets in the deployed assets.

After updating the tall gallery views, run `node tools/people/monitors.cjs` with sharp available. It packs the five stages at three lighting cues into one 640 × 768 WebP. The phone shader selects the stage and blends the lighting cues. It uses saved stage views with animated screen details, so each phone avoids a second scene render.

Run `node tools/check.mjs` to test the game and character assets. To check just the characters, use `node tools/people.mjs`. It checks mesh integrity, expressions, planted feet, turns and crossing paths, hand contact, song changes, audience response, directional sound and all three graphics presets. A walk through the back rows at 24 and 60 simulation steps per second checks clearance and foot placement while the crowd makes room. The test also runs `steps.mjs` against the visitor’s shoes, CJ’s trainers and Mali’s boots during walks and runs up and down all six flights, including diagonal approaches.
