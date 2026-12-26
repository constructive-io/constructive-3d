# Rendering Constructive3D scenes in Blender

Constructive3D evaluates a scene's geometry, animation, lights and camera at the
requested frame. Preview the scene in Three.js to tune its motion, use EEVEE
for quick Blender previews, and use Cycles for path-traced lighting and reflections.

With Blender 4.2 LTS or newer installed, run:

```sh
npx --package @constructive-3d/blender constructive-3d-blender scene.c3d -o frame.png --frame 0 --samples 128
npx --package @constructive-3d/blender constructive-3d-blender scene.c3d -o preview.png --engine eevee --samples 32 --report preview.json
```

Set `BLENDER` or pass `--blender PATH` if Blender is not on your path. Use
`--scene FILE` to keep the evaluated render scene as JSON. `--engine cycles`
is the default. `--report FILE` records the selected engine, Blender version,
device, sample count, resolution, and any scene features the engine approximates
or cannot reproduce. For example, EEVEE does not apply path-tracing bounce limits
and approximates transmission and haze.

Both engines read clearcoat, sheen, anisotropy, subsurface and height maps into
Principled BSDF. For a freshly rained-on street, set `world wet` or `world rain`:
the street gets a darker, smoother film in patches while vertical walls stay
mostly dry. Use `wetness` on an individual object for moisture that also affects
its vertical surfaces. Rain streaks and standing-water ripples are not drawn in Blender.

## Colour and looks

Both engines take their picture settings from the scene's
[`view` commands](SPEC.md#scene-view), as the Three.js viewer does:

```text
view transform agx
view look punchy
view exposure 0.5
view grade temperature 0.2
view glare 0.4
```

`view exposure` means the same in both renderers: lamps, fills and the computed
sky's sunlight come out at the same brightness for the same stops. `view look
film` meters the Blender picture as the viewer meters its own. Glare is added
only when the scene or `--bloom` asks for it.

## Linear EXR and render passes

An output name ending in `.exr` writes 32-bit scene-linear light, from before
exposure, glare, look, grade and display transform, for grading and compositing
elsewhere:

```sh
npx --package @constructive-3d/blender constructive-3d-blender scene.c3d -o frame.exr --passes depth,normal,albedo,ao
```

The passes are those of [`view pass`](SPEC.md#scene-view); `--passes` replaces
the scene's list. With passes the file is a multilayer EXR whose layer is
`ViewLayer` (`Combined`, `Depth`, `Normal`, `DiffCol`, `DiffDir`, `AO` and so
on; `albedo` is `DiffCol`, `GlossCol` and `TransCol`); without them it holds the picture alone.
EEVEE writes no indirect or transmission passes (`TransCol` included) and lists
the ones asked for by name in its render profile.

See the [Blender package guide](../packages/blender/README.md) for render
options, scene lighting and the JavaScript API.
