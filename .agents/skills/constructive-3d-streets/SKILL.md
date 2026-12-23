---
name: constructive-3d-streets
description: Lay streets in Constructive3D scenes with @constructive-3d/streets. Use for a street by kind, a junction, a grid of blocks with lots to build on, a road by its lanes, sidewalks, paint, covers and wear, and the lamps, signals, signs, benches and other things that stand in a street.
---

# Streets in Constructive3D

Everything here is the ground between buildings. A whole street is one node, and so is each thing that stands
in it. Nothing is a stored model: each is built from a few numbers and a seed when the scene is read. Write
scenes as the
[`constructive-3d-scenes`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-scenes/SKILL.md)
skill describes.

How to decide what to build, find the rule behind a shape and drive it with expressions is in
[`constructive-3d-procedural-assets`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-procedural-assets/SKILL.md).

## Choose the smallest thing that does the job

| Want | Node | Read |
| --- | --- | --- |
| A whole street: road, sidewalks, lamps, signs, tree pits, cars and people | `street` | [references/streets.md](references/streets.md) |
| Streets that meet, or blocks of streets with lots to build on | `junction`, `streetGrid` | [references/junctions-and-grids.md](references/junctions-and-grids.md) |
| A road, a curb or a sidewalk alone; one line, painted sign, iron cover or mend | `road`, `curb`, `sidewalk`, `roadLine`, `roadMarking`, `utilityCover`, `roadPatch` | [references/surface.md](references/surface.md) |
| What the ground is made of: asphalt, concrete, road paint, with every property a setting | `asphalt`, `concrete`, `roadPaint` | [references/asphalt.md](references/asphalt.md), [references/concrete.md](references/concrete.md), [references/road-paint.md](references/road-paint.md) |
| One lamp, signal, sign, bench or other thing that stands in a street | a part, such as `streetLamp` | [references/furniture.md](references/furniture.md) |
| A bench, a lamp or a whole street that is not among the kinds | `definition` | [references/your-own.md](references/your-own.md) |
| Cars, trams, people and trees in a street, and all of it moving | settings of the street | [references/life.md](references/life.md) |
| Traffic signals: their light, signals that go round, and traffic that goes by them | `trafficSignal`, `cycle` on a `junction` or a `streetGrid` | [references/signals.md](references/signals.md) |

Read only the reference the task needs. Each asset family has one file.

## The shortest street that works

A street by kind, its lanterns lit, a sky and a camera to see it by.

```constructive-3d
use @constructive-3d/streets
use @constructive-3d/patterns

world origin 37.7749 -122.4194 10
world datetime 2026-06-18T15:30:00-07:00
include skies/fair.c3d

s Cam0
position -34 9 22
camera lookat 2 1.5 0
fovy 40
zfar 4000

add /geo/street street
set kind main
set length 90
add geo
name street
connect /geo/street/geometry /obj/street/geometry
add geo
name lanterns
emission 2 1.7 1.05 1
connect /geo/street/lanterns /obj/lanterns/geometry
```

Try `set kind residential` (or `avenue`, `bikeway`, `transit`, `cable`, `streetcar`, `alley`, `path`),
`set length 120`, `set seed 3`.

## Rules that keep a street right

1. **One unit is a metre.** A street runs along x, `length` long about the origin, with the middle of its road
   at z = 0 and the road's surface at y = 0. A junction and a grid are about the origin too: `street` is the
   kind along x and `cross` the kind along z. Move or turn one with the object it is drawn on.
2. **Draw `geometry`, and draw `lanterns` apart.** `lanterns` is the lit part of every lamp and signal. Give it
   an object of its own with an `emission`.
3. **`trees`, `lamps`, `lots` and `blocks` are places, not things to draw.** Connect them to the `points` of a
   `copy`, a `buildingRow` or a light. See [life.md](references/life.md) for trees and
   [junctions-and-grids.md](references/junctions-and-grids.md) for lots.
4. **Light the lamps with one light.** One light object connected to `lamps` puts a light at every lamp. The
   recipe is in the sky skill's
   [town light reference](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-sky/references/town-light.md).
5. **Start from a kind.** Lay `road` and `walk` over it, then `furniture`. Write a `definition` only when no
   kind is near.
6. **Use one node for many streets.** A `streetGrid` makes each street, each junction and each lamp once and
   draws it at every place it stands. Do not lay a grid out of single streets by hand.
7. **Houses come from the buildings skill.** A `buildingRow` takes a grid's `lots` and stands a different house
   on each. See
   [`constructive-3d-buildings-cities`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-buildings-cities/SKILL.md).
   A street here is level. For a road graded over a hill with a house on every lot, use that skill's `city`
   node.
8. **Set `far` in a large scene.** From further off than `far`, only the ground, lamps, signals and signs are
   drawn. 0, as it comes, draws everything always. `street`, `junction` and `streetGrid` all take it.
9. **`cars`, `traffic` and `people` run from 0 to 1.** Left alone, each kind has its own. Set 0 for an empty
   street.

## Check it

```sh
constructive-3d check scene.c3d
constructive-3d eval scene.c3d --frame 0 -o scene.json
constructive-3d render scene.c3d --frames 0-0 --out out --size 1600x900
```

`check` reads the commands: it reports a setting a node does not have, but it does not build the street. `eval`
builds it, so a kind there is none of, or a number out of its range, shows there as an `invalid-street` error
that names the node and the setting. Its output is large; write it to a file with `-o`.

Look at the picture at full size. Compare it with the picture of the same kind in
[the streets catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/streets/README.md),
which shows every street, part and kind with its numbers. The rules are in
[the specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#streets).
