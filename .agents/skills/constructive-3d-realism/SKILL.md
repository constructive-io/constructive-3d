---
name: constructive-3d-realism
description: Tune photorealism in Constructive3D scenes (.c3d). Use when a user asks for more natural lighting, convincing materials or wet surfaces, a photographic camera or look, or Blender previews, final frames and EXR passes.
---

# Tune a scene for realism

Pick a reference and the intended renderer. Keep the camera, frame, resolution
and exposure fixed while comparing changes. Start with one representative shot
and one hero material; fix scale, contact and lighting before adding detail or
post effects. Use the [scene skill](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-scenes/SKILL.md)
for authoring and validation. When adding repeated objects, stamp a source onto
points with `copy` rather than placing each by hand.

## Realism checklist

1. **Materials.** Inspect `diffuse` (linear RGBA), `roughness` (0 mirror,
   1 matte) and `metalness` (0 for paint, plastic and stone; 1 for bare metal).
   For glass, start with low roughness, high `transmission` and `ior` near 1.5;
   check that the geometry has plausible thickness. Add only the lobe the
   reference calls for: `clearcoat` and `clearcoat roughness` for varnish or
   paint, `sheen` and `sheen roughness` for fibres, `anisotropy` for brushed
   metal, or `subsurface` for wax or skin (judge it in Blender). Use
   `texture roughness ASSET`, `texture normal ASSET` or `texture bump ASSET`
   with `bump N` for small-scale variation. Match `texture repeat U V` to the
   real feature size; bump does not change the silhouette.
   Use `world wet N` for damp ground or `world rain N` for active rain.
   Use object `wetness N` when a wall or prop should be wet regardless of slope.
   Moisture darkens the base, smooths it and adds a glossy coat; compare it
   against a dry frame rather than making every material a mirror. Blender's
   world film favors upward-facing surfaces and does not draw rain streaks or
   standing-water ripples. See [land and materials](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-land-and-materials/SKILL.md).
2. **Lighting and world.** Use `world environment nishita` with a place and
   time (`world origin`, `world datetime`) for daylight, or
   `world environment hdr ASSET` for a suitable HDR environment. Adjust
   `world environment intensity` for illumination and reflections and
   `world environment rotation` to position highlights from the HDRI.
   Give local lights a visible or implied source. Set `light intensity`,
   enable `light shadow on`, and size an area source with `light area W H`;
   for point and spot lights, `light softness` sets the emitter radius in
   metres. Check that objects meet the ground and cast believable contact
   shadows; try `ao on` if the preview lacks contact. Use `emission` for the
   luminous surface, a light when nearby objects need controlled illumination,
   and glare only for the optical glow. See the [sky skill](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-sky/SKILL.md).
3. **Renderer.** Use Three.js to check framing and animation, or Blender
   `--engine eevee --samples 32 --report preview.json` for a quick Blender
   preview. Read the report: EEVEE approximates transmission and haze and
   ignores `pathtrace` controls. Use Cycles for final bounced light, reflections,
   glass and shutter-critical shots. Raise `--samples` for noise; leave the
   Cycles denoiser on unless diagnosing noise or lost detail. Inspect
   `pathtrace bounces diffuse|glossy|transmission|volume N` and
   `pathtrace bounces max N` when light paths end too early. Use
   `pathtrace clamp indirect N` only for persistent fireflies; it can dim
   legitimate highlights. Neither more samples nor a grade corrects bad light.
4. **Camera.** Frame at a believable height and distance first. On the shot
   camera, set either `fovy DEG` or `focal MM` with `sensor W H` (mm); a
   later `fovy` overrides the focal length. Check at the delivery aspect ratio
   because the frame crops the sensor. With a 36 × 24 mm sensor, try 35 mm
   for context, 50 mm for general framing or 85 mm for a portrait. Set `focus D`
   to the subject's distance along the view axis in metres and `fstop N` for
   depth of field (lower is shallower, `off` disables it). Use
   `bokeh BLADES [ROTATION [RATIO]]` only for a specific highlight shape.
   `shutter 180` opens for half a frame from its start; compare moving
   frames in Cycles, not a static or last frame. Three.js approximates depth
   of field from screen depth and does not draw shutter blur. Aperture and
   shutter affect blur, not brightness.
5. **Colour and optics.** Use `view look none` and the same explicit
   `view exposure STOPS` across test frames. Start with `view transform agx`
   for bright highlights or `standard` for a direct display transform.
   Try `view look film` if you want metering, or choose `punchy`, `soft`,
   `warm`, `cool` or `mono` for a specific look. Tune
   `view grade contrast|saturation|temperature|tint|vignette N` only after
   lighting and exposure; specifying a key overrides that part of the look.
   Compare with `view glare 0`, then try a little
   `view glare AMOUNT [THRESHOLD]` for the halo around bright sources.
   Use camera `streaks STRENGTH [COUNT [ANGLE [THRESHOLD]]]` only for a
   star-filter effect. Both thresholds are scene-linear; raise the threshold
   if ordinary surfaces start glowing. Streaks come before glare, followed
   by exposure, grading and the display transform.
6. **Delivery.** Use PNG for the finished look and Blender EXR for
   compositing. EXR holds 32-bit scene-linear light without streaks, glare,
   exposure, look, grade or display transform. Add
   `view pass depth normal albedo ao` or ask for only the channels the
   composite needs, such as `emission` or `glossy-indirect`.
   `--passes depth,normal,albedo,ao` replaces the scene's list. With passes,
   Blender writes a multilayer EXR; EEVEE omits indirect and transmission
   passes (including the transmission component of `albedo`).
   Use Cycles if those channels matter, and check the render report.

## Compare a dry and damp surface

Save as `wet-swatch.c3d`. Render frame 0 twice: first as written, then with
both `world wet` and the panel's `wetness` set to zero. Inspect the ground
near the panel and the reflection on its vertical face under the same sky.

```c3d
select Cam0
position 3 1.7 4
camera lookat 0 0.6 0
focal 45

world environment nishita
world environment elevation 25
world environment rotation 120
world wet 0.65
view transform agx
view look none
view exposure 0

add grid 21 21 1 -10 -10
name paving
diffuse 0.4 0.4 0.4 1
texture builtin:asphalt
texture repeat 8 8
roughness 0.85

add cube
name paintedPanel
position -0.6 0 -0.15
scale 0.12 0.12 0.03
diffuse 0.05 0.18 0.25 1
metalness 0
roughness 0.42
clearcoat 0.2
clearcoat roughness 0.15
wetness 0.3
```

## Check focus, motion and the delivery image

Save as `studio.c3d`. Compare frame 0 with `shutter off`, then with
`fstop off`, changing one setting at a time. The painted ball moves between
frames 0 and 1; the small bright fixture behind it gives the lens a highlight.

```c3d
select Cam0
position 0 1.5 5
camera lookat 0 0.6 0
focal 50
sensor 36 24
focus 5.1
fstop 2.8
bokeh 7
shutter 180
streaks 0.1 4 15 2

view transform agx
view look soft
view exposure 0.25
view grade temperature 0.1
view glare 0.18 2
view pass depth normal albedo ao

add grid 11 11 1 -5 -5
name floor
diffuse 0.18 0.18 0.18 1
roughness 0.6

add sphere
name ball
position 0 0.6 0
scale 0.06 0.06 0.06
diffuse 0.35 0.06 0.025 1
roughness 0.3
clearcoat 0.4

add sphere
name fixture
position 1 1.4 -3
scale 0.008 0.008 0.008
emission 8 5 2 1

add light
name key
position 2 3 2
light area 2 1
light intensity 4
light shadow on
lookat key ball

at 1 select ball
at 1 position 0.35 0.6 0
```

With the CLI and Blender installed, run:

```sh
constructive-3d check wet-swatch.c3d
constructive-3d check studio.c3d
constructive-3d-blender wet-swatch.c3d -o wet-preview.png --engine eevee --samples 32 --report wet-preview.json
constructive-3d-blender studio.c3d -o studio.png --engine cycles --frame 0 --samples 128 --report studio.json
constructive-3d-blender studio.c3d -o studio.exr --engine cycles --frame 0 --samples 128
```

Inspect the rendered frames at delivery size; compilation does not check how
a frame looks. Report what changed, which renderer made each picture, and any
approximations the shot depends on.

References: [scene view and optics](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#scene-view),
[PBR materials](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#pbr-materials),
and [rendering in Blender](https://github.com/constructive-io/constructive-3d/blob/main/docs/blender.md).
