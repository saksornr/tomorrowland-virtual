# WebGPU renderer

The game has two backends that share every mesh, texture and shader. `gpu/device.js` implements the part of three.js's `WebGLRenderer` that the game uses. `gpu/glsl.js` translates the GLSL in each `T.ShaderMaterial` into WGSL when the material is first drawn. A browser without WebGPU uses WebGL 2 as before.

`?renderer=webgpu` or `?renderer=webgl` forces a backend.

## Writing GLSL that both backends accept

- `attribute`, `varying`, `uniform`, `texture2D`, `textureLod`, `textureGrad`, `texelFetch`, `dFdx`, `gl_FragColor`, `gl_FragDepth`, `gl_FragCoord`, `gl_FrontFacing`, `gl_PointSize`, `gl_PointCoord`, `discard`.
- `#define`, `#ifdef`, `#if defined()`, `#else`, `#endif`. No `#include`, no structs, no `switch`, no `while`.
- Types are explicit, as in GLSL ES. `out` and `inout` parameters work. Uniform arrays need a constant size.
- `#ifdef GPU` selects code for the WebGPU backend.

## Frame

1. Shadow and occluder maps, as in WebGL.
2. The scene, one sample per pixel with a sub-pixel jitter, into the G-buffer below.
3. `gpu/rays.js` traces reflections (screen space first, then a BVH of the whole island) and filters them.
4. `gpu/post.js` adds ambient occlusion, light shafts and fog, resolves temporal anti-aliasing, then applies depth of field, motion blur, bloom, exposure and the film curve.

| Target | Format | Content |
| --- | --- | --- |
| `color` | rgba16float | Scene-linear radiance. Alpha is 1. |
| `normal` | rgb10a2unorm | rg octahedral world normal, b perceptual roughness, a class: 0 sky or unlit, 1 opaque, 2 water or glass, 3 skin and foliage |
| `specular` | rgba8unorm | rgb specular colour at normal incidence (F0), a how much traced reflection the surface accepts |
| `velocity` | rg16float | Current minus previous uv, without jitter |
| `depth` | depth32float | 0 near, 1 far. Not reversed. |

`gpu/frame.js` has the uniform block with cameras, sun and time, plus the WGSL helpers for the encodings.
