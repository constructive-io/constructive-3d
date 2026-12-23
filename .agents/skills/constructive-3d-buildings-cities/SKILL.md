---
name: constructive-3d-buildings-cities
description: Make houses, rows of houses, streets on hills and whole procedural cities in Constructive3D scenes with @constructive-3d/buildings and @constructive-3d/cities. Use for choosing a building kind, seed, paint or part, laying a row or a city along a road, stamping a different house on every lot from point data, lighting windows and street lamps, or writing a new kind of building or city.
---

# Buildings and cities in Constructive3D

Everything here is generated from a seed: no photographs, textures or scanned models. Write scenes as the
[`constructive-3d-scenes`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-scenes/SKILL.md) skill describes.

How to decide what to build, find the rule behind a shape and drive it with expressions is in
[`constructive-3d-procedural-assets`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-procedural-assets/SKILL.md).

## Choose the smallest node that does the job

| Want | Node | Read |
| --- | --- | --- |
| One building | `building` | [references/buildings.md](references/buildings.md) |
| A street front, no two neighbours alike | `buildingRow` | [references/rows.md](references/rows.md) |
| A hill, a graded road, sidewalks, lots and a house on every lot | `city` | [references/cities.md](references/cities.md) |
| A different thing at every point, set from that point's data | `copy` with `type` and `bind` | [references/cities.md](references/cities.md#stamped-from-data) |
| One window, door, roof, cornice, stair or other piece, or a setting of one | a part, `c3d::…` | [references/parts.md](references/parts.md) |
| A new kind of building, part or city | rules and data | [references/extending.md](references/extending.md) |

Read only the reference the task needs. Each asset family has one file; a new family of assets gets a new file
in `references/` and a row here.

## Draw one

A building, a row and a city each give `geometry` and, apart from it, `glass`. Always draw both: the glass
object is what shows rooms by day, lit rooms after dark and the street in reflection.

```constructive-3d
use @constructive-3d/cities

add /geo/hill city
set kind climb
set seed 1
add geo
name hill
roughness 0.9
connect /geo/hill/geometry /obj/hill/geometry
add geo
name glass
roughness 0.08
metalness 0.35
connect /geo/hill/glass /obj/glass/geometry
```

Check it with `constructive-3d check scene.c3d` and look at it with `constructive-3d render scene.c3d --frames 0-0
--out out --size 1600x900 --ao`. A town is large: add `--gpu` where the machine has a graphics card, or each
picture takes minutes.

## Rules that hold for every asset

- Draw `glass` as well as `geometry`, on an object with low `roughness`.
- Change `seed` first, then `params`, then `paint`, then `parts`. Setting one thing leaves the rest as it was.
- Set `world datetime` and include a sky; rooms and the light follow the clock.
- A general ability belongs on the existing node, not a new one.
- Look at every picture at full size before calling it done.
