# @constructive-3d/blender

Render Constructive3D scenes headless with Blender Cycles. Constructive3D compiles and evaluates the
scene; this package tessellates it exactly as `@constructive-3d/threejs` does, resolves the
[specification lighting fields](../../docs/SPEC.md#lighting) (light kinds and units, shadows and softness, sky and sun,
environment fill, ambient occlusion) and hands Blender a small JSON scene that
`python/constructive3d_cycles.py` builds and renders.

```sh
constructive-3d-blender scene.c3d -o frame.png --frame 0 --samples 128
```

Options: `--width`, `--height`, `--samples`, `--no-denoise`, `--gpu`, `--blender PATH`
(default `$BLENDER` or `blender` on `PATH`), `--scene FILE` to keep the exported
JSON, and for beams `--beam-power N` (spot W/sr per unit `beam intensity`, default
1000), `--beam-glow N` (shaft radiance per unit intensity, default 1),
`--lens-glow N` (lens emission per unit intensity, default 20, 0 = off),
`--view-transform standard|agx`, `--bloom 0..1` (glare about bright light, in
place of the scene's `view glare` amount) and `--passes A,B` (the passes of an
`.exr` output, in place of the scene's `view pass`). Blender 4.2 LTS or newer.

The scene's `view` exposure, look, grade and glare are applied to a PNG. An
output name ending in `.exr` holds scene-linear light and the passes instead;
see [rendering in Blender](../../docs/blender.md).

```ts
import { compileScene, evaluateFrame } from '@constructive-3d/core';
import { renderWithBlender, toRenderScene } from '@constructive-3d/blender';

await renderWithBlender(toRenderScene(scene, snapshot), 'frame.png', { samples: 64 });
```

Light units match the Three.js viewer: a surface of albedo `a` lit by irradiance `E`
reflects `a × E / π`. The computed sky of `world environment nishita` is scaled to
the same units. Environment fill (ambient, hemisphere and sky lights) is added
per material and darkened only by the scene's `ao` settings; direct lights cast
traced shadows and bounce light.

`world haze` becomes a Principled Volume box around the scene (density per metre,
falling off with height). Beams are additive shafts the camera sees; in haze each
also casts a narrow spot light that only the haze sees, so the air glows along it,
and `beam light on` lets that spot light and shadow the surfaces it hits. Without
haze, shafts fade by their own `beam haze`. A beam that starts inside a solid (a
fixture head) starts where it leaves it, and its lens there glows in the beam colour.

Curves and line geometry render as beveled polylines with unlit color and
opacity, matching the viewer, and a fixed world-space diameter of 0.1 m
(Constructive3D lines have no authored width).
