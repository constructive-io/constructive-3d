---
name: constructive-3d-scenes
description: Author, edit, and check Constructive3D scenes (.c3d). Use for operator libraries, geometry graphs, cameras, materials, channels, timed animation, and preview or rendering.
---

# Use Constructive3D

Follow the [Constructive3D specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md).
Use [`constructive-3d`](https://github.com/constructive-io/constructive-3d/blob/main/packages/cli/README.md)
to check, evaluate, preview, or render a scene. Installing this skill does
not install the CLI.

## Write a scene

Write a UTF-8 `.c3d` file with one command per line. Start with a command,
a directive such as `include`, or a `#` comment.

1. **Create, name, and wire.** Use `add /ctx/name [ctx:][ns::]name[::ver]`
   to create an operator instance and `set` to configure it. Use `add geo` and `name NAME`
   for an object that owns placement and material, then `connect` an output
   such as `/geo/row/geometry` to the object's geometry input. Use
   `select NAME` to select an existing scene element; use an absolute path such as
   `/obj/hero` when a bare name is ambiguous.
2. **Set a view and light it.** Select `Cam0` or add a camera and choose it
   with `view camera NAME`. Position the camera before using `camera lookat`;
   add lights to show the geometry.
3. **Use the scene's coordinate frame.** +Y is up and one unit is one meter.
   `position` sets the translation; `translate` moves by a delta.
4. **Reuse setup.** Use `include FILE` for shared text, `repeat N` … `end`
   for repeated lines, and `define NAME PARAM …` … `end` for macros.
   Use `import PATH as NAME` to mount a separate scene at `/obj/NAME`.
5. **Animate with drivers or events.** Load a `.chan` file with
   `load channel FILE` and name it, then use `register` or an `expr` driver
   to connect it to an object property. For a discrete edit, use
   `at FRAME select OBJECT` followed by `at FRAME COMMAND`. Frame numbers
   start at zero, and edits persist until changed. Events cannot create
   or reparent objects.

## Declare libraries and resolve operators

- Use `use @constructive-3d/<pkg>` to declare a dependency on a library
  the host provides. The declaration names an npm package, never a file.
  On import, declare the imported scene's library dependencies in the
  importing scene too.
- Use `use ns::name as alias` to bind a qualified operator to a short name
  for the whole scene. The operator can include `::ver`. If more than one
  library provides the same operator, select the provider with
  `use ns::name[::ver] from LIBRARY` and optionally append `as alias`.
  Keep `use` declarations outside timed events.
- In `add /ctx/name [ctx:][ns::]name[::ver]`, the path sets the context;
  a `ctx:` prefix in the type only asserts it. Write operator names in
  camelCase, such as `buildingRow`. A short name resolves in that context;
  qualify it with `ns::` or bind an alias if namespaces share it. Unless
  pinned, an omitted `::ver` selects the highest installed operator version.

Example, `scene.c3d`, with a named binding and a geometry connection:

```constructive-3d
use @constructive-3d/buildings
use c3d::buildingRow as streetRow

select /obj/Cam0
position 13 10 24
camera lookat 0 3 0
fovy 40

add light
light directional
light intensity 3
rotate -35 1 0 0

add /geo/row streetRow
set count 2
set detail mass
set setback 0
add geo
name buildings
connect /geo/row/geometry /obj/buildings/geometry

at 24 select /obj/buildings
at 24 position 2 0 0
```

To name the same operator directly with its context, namespace and version,
use `add /geo/row geo:c3d::buildingRow::1` in place of the aliased `add`.

For textures, use `texture ASSET` with a built-in map such as
`builtin:brick` or a host-resolved asset. For camera-scoped terrain and
live GIS data, use the companion
[`constructive-3d-city-gis`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-city-gis/SKILL.md)
skill.

## Run and check it

- Run `constructive-3d check scene.c3d` and fix the reported diagnostics.
  This compiles the scene; the [command syntax checker](https://github.com/constructive-io/constructive-3d/blob/main/docs/commands.md)
  covers command signatures, not graph resolution.
- Use `constructive-3d eval scene.c3d --frames 0:24` to inspect snapshots and
  catch frame-time errors. Use `constructive-3d view scene.c3d` to preview.
- Render numbered PNGs with `constructive-3d render scene.c3d --frames 0-24 --out out`,
  or use [`constructive-3d-blender`](https://github.com/constructive-io/constructive-3d/blob/main/packages/blender/README.md)
  with `--engine eevee --report preview.json` for a quick Blender frame.
  Check the report for approximations and use the default Cycles engine
  when traced reflections or transmission matter.
- On a machine with a graphics card add `--gpu` to `render`. Without it Chrome draws in software, and a town
  that takes half a second a picture on the card takes minutes. Keep to software only where pictures are compared
  exactly.
- Inspect the resulting frames for framing, light, and motion. Report the
  output paths and anything you could not check.

## When the user asks for realism

Look at these before adding detail or lights, and change one at a time
between test frames. The [specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#scene-view)
gives each command's range.

1. **Light with a source.** A real place, date and time under
   `world environment nishita` (see the
   [sky skill](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-sky/SKILL.md)),
   or an HDR environment and lights that have a reason to be there. Turn
   on `ao` and keep shadows soft in proportion to the size of the source.
2. **Materials.** Set `metalness`, `roughness` and
   `transmission` (with `ior`) to what the surface is, with textures at real
   scale. Keep albedo plausible: nothing matte is pure black or pure white.
   Look at how each surface catches light: add `clearcoat` and
   `clearcoat roughness` for varnish or paint, `sheen` and `sheen roughness`
   for cloth, `anisotropy` for brushed metal, and `subsurface` for wax or
   skin in Blender. Use `texture bump ASSET` with `bump N` for relief that
   should not change the silhouette, `world wet` or `world rain` for a wet
   street, and `wetness` on specific objects, such as a soaked wall.
3. **Camera.** A height and `fovy` a photographer would use, in metres.
4. **Display transform.** `view transform agx` for bright lamps, glossy
   highlights and HDR environments; `view transform standard` with
   `view look film`.
5. **Exposure.** `view exposure STOPS` until the lit subject keeps detail in
   its brightest parts. Fix it when comparing two pictures.
6. **Look.** `view look film` for a photograph of the place; `punchy`,
   `soft`, `warm`, `cool` or `mono` for a stated mood. Adjust with
   `view grade contrast|saturation|temperature|tint|vignette N`, in small
   steps.
7. **Glare.** `view glare AMOUNT THRESHOLD` only where something is bright
   enough to glow: the sun on water, lamps at night. Start near 0.2.
8. **Renderer.** Render the final picture in Cycles for bounced light,
   reflections and glass. To grade or composite elsewhere, write
   `-o frame.exr` with `view pass depth normal albedo ao` (see
   [rendering in Blender](https://github.com/constructive-io/constructive-3d/blob/main/docs/blender.md)).

```text
view transform agx
view look punchy
view exposure 0.3
view grade temperature 0.15
view glare 0.2
```

## Pictures for a review

A before and after is drawn from the [reference street](../../../docs/reference/README.md): one town, five
named cameras, one time of day. Bring the branch up to the newest `main`, build, run
`sh docs/reference/render.sh`, and say which commit each picture is from. Pictures of a scene of your own
show the work; these show it among everyone else's.
