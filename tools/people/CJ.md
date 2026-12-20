# Curtis James at the festival gate

CJ is a fictional 30-year-old live sound engineer from Long Beach. The design adapts the short hair, athletic frame, white tank and jeans of a supplied game screenshot into an original adult character. He carries a watch from his dad and works with Dre, a drummer, and Toni, a photographer. Their [stories](../../dist/cj.js) connect at a sidewalk show and an early recording session.

[Neckwear](../../dist/neckwear.js) fits Dre’s headphones and Toni’s camera to each person’s shirt. The padded cups and camera lens use turned profiles, with smaller details reserved for close range. During [Toni’s portrait session](../../dist/social.js) the wrists follow the case as the viewfinder rises to eye level. [The arm solver](../../dist/skeleton.js) preserves both bone lengths. The strap stays attached at the shoulders and bends as it goes slack. The [portrait lens](../../dist/encounter.js) and [traveller rig](../../dist/visitor.js) keep the player on the same patch of ground and leave room for raised hands when dancing.

[Dre’s rhythms](../../dist/rhythm.js) share their note positions between the hand animation and Web Audio. The claps follow the actual track position through tempo changes. The second pair of hands has its own articulation, pitch and slight delay. The arms swing a shorter distance on quick notes. [The first-person rig](../../dist/skeleton.js) adjusts to the horizontal field of view and rolls the wrists at contact to keep the thumbs clear.

## Body, clothing and movement

- [cj.py](cj.py) shapes CJ’s jaw, brows, cheeks and shoulders on an adult MakeHuman base and preserves the eyelid and mouth movements. Follow the [character build guide](README.md) to rebuild the three mesh resolutions.
- The skin and tank share a cut along the neck and armholes. The ribbed binding rolls from the outer fabric back onto the skin with the same skinning weights. The hem hangs free over the jeans. The pocket corners, copper rivets, loops and patch use the weights of their local denim triangles.
- [streetwear.js](../../dist/streetwear.js) shades the cotton ribs, stitched bindings, folds, denim twill and leather. [groom.js](../../dist/groom.js) follows the head shape from the temples to the crown. Each wave picks up light along the local direction of the hair.
- [visitor.js](../../dist/visitor.js) uses the same body and outfit when walking, resting or dancing as CJ. [acting.js](../../dist/acting.js) handles his gestures as a guest, including his glance at the watch.

## Portrait and expression

Built-in ImageGen used the supplied screenshot and the following prompt to create an original [face texture](../../dist/assets/cj.webp), encoded as WebP. The face shader in [faces.js](../../dist/faces.js) maps it onto the animated geometry. The eyes, eyelids, teeth and tongue move separately. The [passport portrait](../../dist/assets/cj-portrait.webp) is a crop of the actual game running at the gate.

### ImageGen prompt

> Adapt the supplied low-poly video game screenshot as a broad style reference for the face of an original fictional adult festival character, Curtis James, in a new 3D game. Render ONE SQUARE photorealistic facial albedo reference photograph. No pixel graphics or video game render. A charismatic, handsome 30-year-old Black man, deep warm brown skin, athletic square jaw with a slight taper to a strong chin, pronounced high cheekbones, broad nose and a blunt rounded tip, defined lips, a narrow neat pencil moustache and short tight stubble along the chin and jaw, an individual tiny notch through the outer end of his left eyebrow. Extremely short close cropped black waves with a lined-up haircut. Warm dark-brown eyes with visible irises, naturally heavy brows, calm confident direct gaze, lips lightly touching and relaxed neutral expression with just the hint of a smile. True adult male human skin detail, capillaries, fine pores and tiny bumps, very short stubble hairs. Classic straight-on passport photo at eye level with no perspective distortion or head tilt. Both ears fully visible, pupils perfectly level, face centered and fills square from just above hairline to below chin, no clothing in frame, no necklace, no jewelry. Broad soft flat even white cross-polarized light from all sides as for a VFX head scan, real natural color, no dramatic shadows, no shiny hotspots, warm neutral gray backdrop. No text, no logos, no border, no stylization. True to life high definition 120mm casting photograph.

## Dialogue

CJ, Toni and Dre have separate synthetic voices and their own memories. When CJ is the player, his friends address him directly. He can ask recorded [questions](../../dist/player-lines.js) or let the player type or dictate one. See the [voice build](../voices/README.md) for the recording process and synchronization with the rig.
