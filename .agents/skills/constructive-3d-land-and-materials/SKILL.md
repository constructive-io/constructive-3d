---
name: constructive-3d-land-and-materials
description: Give a Constructive3D scene its surfaces, land and water with @constructive-3d/patterns. Use for putting brick, stone, wood, bark, gravel, grass or another material on an object, making ground with paths, wear and fallen leaves, shaping terrain with hills, ranges and erosion, standing and scattering things on it, adding a pond, river, harbour, sea, beach or rain, or writing a pattern of your own.
---

# Materials, land and water

Everything here is worked out from a seed: no photographs, no scanned
textures. A material is a **pattern**, a few expressions that give a
surface its colour, relief and roughness. Land and water are built on
patterns. Use this with the
[scene skill](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-scenes/SKILL.md),
which covers writing and checking a `.c3d` file.

How to decide what to build, find the rule behind a shape and drive it with expressions is in
[`constructive-3d-procedural-assets`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-procedural-assets/SKILL.md).

## Choose the smallest thing that does the job

| Want | Node | Read |
| --- | --- | --- |
| A material on a wall, a roof, a floor or any mesh | `surfacePattern` with a `kind` | [references/materials.md](references/materials.md) |
| Ground with a path, worn places, shade and leaves under trees, stones lying on it | `ground`, `path`, `groundMark`, `strew` | [references/ground.md](references/ground.md) |
| Ground that rolls, far hills, ranges, valleys; things stood or scattered on it | `relief`, `drape`, `scatter` | [references/terrain.md](references/terrain.md) |
| A pond, pool, lake, river, harbour or sea; a beach; rain on water | `water` | [references/water.md](references/water.md) |
| A material that is not in the list | `surfacePattern` with a `definition` | [references/your-own.md](references/your-own.md) |

Read only the reference the task needs. Each family has one file; a new
family gets a new file in `references/` and a row here.

Cloud, fog, the sun and the weather come from the same package and have
a skill of their own:
[constructive-3d-sky](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-sky/SKILL.md).

## The shortest scene that works

Grass on rolling ground, and a box wearing brick. Each is a node, an
object, and a `connect` from the node's `geometry` to the object's.

```text
use @constructive-3d/patterns

# Land: grass lying on ground that rolls.
add /geo/hills relief
add /geo/land ground
connect /geo/hills/grid /geo/land/relief
add geo
name land
roughness 0.9
connect /geo/land/geometry /obj/land/geometry

# A material: a box wearing brick.
add /geo/wall box
set width 6
set height 4
set depth 0.3
add /geo/brick surfacePattern
set kind brick
connect /geo/wall/geometry /geo/brick/geometry
add geo
name wall
position 0 1.2 0
roughness 0.9
connect /geo/brick/geometry /obj/wall/geometry
```

Add a camera as the scene skill describes and a sky as the sky skill
describes.

## Rules that keep materials and land right

1. **Connect `geometry` to an object.** `surfacePattern`, `ground`,
   `strew` and `water` each give `geometry`. A pattern's, a ground's and
   a water's carries its images with it, so the object needs no `texture`.
   `relief` gives only `grid`, `scatter` only `points`, and `path` and
   `groundMark` have no mesh: they feed other nodes.
2. **Nothing should be seen to repeat.** Leave `tiles` at 0. A surface
   wider than one tile then gets an image of several tiles, no two alike.
   `tiles 1` is one tile repeated, which shows at once on a long wall.
3. **Let a pattern keep its true size.** A tile reaches so many metres
   (`size`), so a brick is as long on a short wall as on a long one. Change
   the kind's numbers in `params`, or `size`, to make its parts larger.
4. **`seed` is another of the same.** It is a whole number, and the same
   seed is the same surface on every machine. A near ground and the far
   country round it share one `seed`, so they are the same land.
5. **Change a kind by name.** `params` for its numbers, `colors` for its
   colours. A number out of range is brought to the nearest end. A name
   the kind does not have is an error.
6. **Give the object a `roughness`, or light the scene with a sky.** A
   pattern's own roughness is drawn only on an object with a physical
   material: one that sets a physically based property such as `roughness`
   or `clearcoat`, or any object under sky lighting. The pattern's roughness then
   replaces the object's number.
7. **Land is a `ground` on a `relief`.** No ground is flat. Connect the
   relief's `grid` to the ground's `relief`, stand things on the ground's
   own `grid` with `drape`, and give its `land` to whatever lies on it.
8. **Keep the ground and what stands on it together.** Marks (a path, a
   tree's shade) are in the ground's own space, and go with their
   geometry through `copy`, `merge` and `transform`. Place a tree with
   those, or with a `stand`'s `points`, and give the ground's object and
   the trees' object the same position.
9. **Ground does not meet ground along a ruled line.** On a `ground`,
   every edge is chosen grain by grain. For a loose piece of surface lying
   on other ground, set `ragged` and lay it a little above.
10. **Water does not know the ground under it.** It is opaque. A beach's
    sand is the scene's own: lay it just under the water's `level` and
    stop it near the waterline.
11. **`realism fine` is drawn by the renderer, not built.** On a pattern
    or a ground it lets the Constructive3D viewer and `render` lay the
    detail of a real surface over it, such as grass in tufts. `water`
    does not take it.

## Tune a material for realism

Use the [realism skill](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-realism/SKILL.md)
to judge the material under consistent lighting, exposure and camera settings.

- **Paint or varnish:** use `clearcoat` for gloss over the base, and
  `clearcoat roughness` to set the width of its highlight independently.
- **Fabrics and brushed metals:** use `sheen` and `sheen roughness` for
  cloth, and `anisotropy` to stretch reflections on brushed metal.
- **Depth:** use `texture bump ASSET` and `bump N` for fine height detail on
  a material. Try `subsurface` in Blender for wax, skin or leaves lit from behind.
- **Moisture:** start with `world wet` for damp ground or `world rain` for
  active rain. Add `wetness` only where an individual material should look wet
  independently, including vertical faces. Compare a dry and wet frame under
  the same lighting to judge the colour, roughness and coating together.
- Check quickly with Blender's `--engine eevee --report preview.json`;
  use Cycles when the report flags a feature the shot depends on.

## Check it

```sh
constructive-3d check scene.c3d
constructive-3d eval scene.c3d --frame 0 -o out.json
constructive-3d render scene.c3d --frames 0-0 --out out --size 1600x1000
```

`check` reads the scene and its wiring. It does not work the nodes out,
so a misspelt `kind`, or a number the kind does not have, passes it.
`eval` works them out and names the fault. Its file is the whole scene
as text and is large for land, so delete it; a scene with several large
grounds can be too large to write, and is evaluated a part at a time.

Then look at the picture at full size:

- No tile repeating in rows on a wall, a quay or a lawn.
- No edge between grass, earth and path that is a straight line.
- Posts, trees and stones standing on the ground, not over it or in it.
- Far hills paler than near ones. That is `world haze`.
- Water meeting its banks, and no ground showing through its troughs.

The full reference is the
[patterns catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md),
with a picture of every kind, and the
[specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#patterns).
