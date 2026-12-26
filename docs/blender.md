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

See the [Blender package guide](../packages/blender/README.md) for render
options, scene lighting and the JavaScript API.
