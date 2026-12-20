# Mali at the festival gate

Mali is a fictional 29-year-old costume designer from Bangkok. The game uses the same rig and facial features when you meet her, invite her to a stage or play as her. Her profile, gate position and conversation script are in [mali.js](../../dist/mali.js).

## Costume

The outfit draws on silver festival looks with a [rhinestone halter](https://shopakira.com/products/dancing-in-the-desert-rhinestone-top), [chain fringe](https://shopakira.com/products/lookat-this-chain-top) and [draped floral headpiece](https://shopakira.com/products/iced-up-headpiece). All garments and details are original geometry. The fitted halter has an opaque lining, and the draped wrap sits over matching shorts.

- [mali.py](mali.py) fits the garment edges and folds to the clothed rig and sews strands of crystals along the edge. Build the three mesh resolutions with the [character build instructions](README.md).
- [silver.js](../../dist/silver.js) changes the sequin normals, roughness and reflections with the view and lighting. Small details blend into the fabric as the camera pulls back. The blue stone at the centre of the headpiece appears in her dialogue.
- [groom.js](../../dist/groom.js) constructs the centre part, long locks, two head chains and earrings. The lengths of the hair transfer from the head to the upper back as she turns. The tips, drops and fringe respond to her stride and dance.
- [accessories.js](../../dist/accessories.js) binds each boot sole to the foot and the cuff to the shin. [steps.mjs](../steps.mjs) checks both playable characters against the stair treads.

## Portrait and expression

The [facial texture](../../dist/assets/mali.webp) was generated with built-in ImageGen from the text below and encoded as WebP. It is a single fictional face. [faces.js](../../dist/faces.js) samples that texture in the neutral pose and masks out the eye openings. The pupils, corneas, eyelashes, teeth and tongue move separately. The [passport thumbnail](../../dist/assets/mali-portrait.webp) is a render of the clothed game model.

### ImageGen prompt

> Square albedo reference photograph for facial texturing of an original adult 3D festival character. Extreme close-up, straight-on passport angle, one fictional 29-year-old Thai woman with a glamorous mature heart-shaped face, high cheekbones, black-brown almond eyes, narrow soft nose, full rose lips closed with the faintest hint of a smile. Direct symmetrical gaze into camera, both irises fully visible, level pupils, no tilt, no turn. Flattering professional makeup, feathered dark brown brows, precise wispy separated lashes and elegant black cat eyeliner, champagne shimmer, warm peach blush, satin rose lipstick. Real smooth light golden skin with fine pores and life, tiny beauty mark below her left eye. Hair slicked straight back off the forehead, no flyaways, both ears visible, no jewelry. Face fills the square from just above her forehead hairline to just below her chin. Flat even white cross-polarized studio lighting from all sides, very soft shadows, neutral beige background. Telephoto 120mm casting beauty photography, true to life, high definition, unretouched texture. Head only, no text or graphics.

## Voice

The [voice build](../voices/README.md) renders Mali’s authored lines with an original mix of two English Kokoro voice vectors. The jaw, lip and emphasis tracks follow Web Audio playback. Dialogue, the synthetic voice and the model are included in the self-contained edition.
