---
name: constructive-3d-parks-and-structures
description: Make playgrounds, swings, slides, climbers, fountains, monuments, steps and paved squares with @constructive-3d/parks, and suspension bridges and viaducts with @constructive-3d/structures, in Constructive3D scenes. Use for choosing a kind, setting its size or colours, swings that swing, fountain water with a look of its own, standing something on a bridge deck, or writing a kind of your own.
---

# Parks and structures in Constructive3D

A playground, each thing in it, a fountain, a monument, steps, a paved square, a bridge and a viaduct are each
one node. Nothing is a stored model: each is built from a kind and a few numbers when the scene is read, and
any number, choice or colour can be set. Write scenes as the
[`constructive-3d-scenes`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-scenes/SKILL.md)
skill describes.

How to decide what to build, find the rule behind a shape and drive it with expressions is in
[`constructive-3d-procedural-assets`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-procedural-assets/SKILL.md).

## Choose the smallest thing that does the job

| Want | Node | Read |
| --- | --- | --- |
| A whole playground, fenced, with what stands in it | `playground` | [references/parks.md](references/parks.md#play) |
| One thing to play on, where you want it | `swings`, `slide`, `climber` | [references/parks.md](references/parks.md#play) |
| A fountain, a monument, steps or a paved square | `fountain`, `monument`, `parkSteps`, `plaza` | [references/parks.md](references/parks.md#squares) |
| Swings that swing; water that shines | `swing` driven by an expression; `stone` and `water` drawn apart | [references/parks.md](references/parks.md#swinging) |
| A suspension bridge over water | `bridge` | [references/bridges.md](references/bridges.md) |
| A road, a railway or a path carried on piers or arches | `viaduct` | [references/bridges.md](references/bridges.md#viaduct) |
| A car on a deck; a bridge seen from far off | `position` by the deck's `height`; `far` | [references/bridges.md](references/bridges.md#something-on-the-deck) |
| One that is not among the kinds | `definition` | [references/your-own.md](references/your-own.md) |

Read only the reference the task needs. Each asset family has one file.

## The shortest scene that works

A playground, on the ground about the origin, its gate toward +z.

```constructive-3d
use @constructive-3d/parks

add /geo/play playground
set kind neighbourhood
add geo
name play
connect /geo/play/geometry /obj/play/geometry
```

A fountain. Its `stone` and its `water` are drawn as two objects, so the water can shine.

```constructive-3d
use @constructive-3d/parks

add /geo/fountain fountain
set kind basin
add geo
name stone
connect /geo/fountain/stone /obj/stone/geometry
add geo
name water
roughness 0.08
connect /geo/fountain/water /obj/water/geometry
```

A bridge, along x, with the water at y = 0.

```constructive-3d
use @constructive-3d/structures

add /geo/bridge bridge
set kind suspension
add geo
name bridge
connect /geo/bridge/geometry /obj/bridge/geometry
```

A viaduct, along x, with the ground at y = 0.

```constructive-3d
use @constructive-3d/structures

add /geo/line viaduct
set kind rail
add geo
name line
connect /geo/line/geometry /obj/line/geometry
```

`swings`, `slide`, `climber`, `monument`, `parkSteps` and `plaza` are written as the playground is, with
`geometry` alone.

## Rules that keep them right

1. **Lengths are metres.** Everything in a park stands on the ground at y = 0, about the origin. A bridge or a
   viaduct lies along x, centred on the origin, with the water or the ground at y = 0 and the top of its deck
   at `height`.
2. **Know which way each faces.** A playground's gate is toward +z. A swing's beam is along x and its seats
   swing toward +z. A slide's chute runs down toward +x. A monument's figure faces +z. Steps have their foot
   at the origin and climb toward -z. Turn the object with `rotate`.
3. **Draw the right outputs.** Every node gives `geometry`. A fountain also gives `stone` and `water`:
   draw `geometry` alone, or `stone` and `water` as two objects, never all three, since `geometry` is both. A
   bridge also gives `lamps`, which is places and not a mesh: connect it to the `points` of a point light.
4. **Start from a kind.** A node with no `kind` is its first: `neighbourhood`, `pair`, `straight`, `dome`,
   `basin`, `statue`, `flight`, `square`, `suspension`, `road`. Then change only what differs, by name.
5. **A playground has its own swings, slides and climbers.** Set how many with `swings`, `slides` and
   `climbers`, and `seed` for another setting out. Do not add them again inside it. What does not fit is an
   error: make the playground wider or ask for less.
6. **Stand things on a deck by its `height`.** The top of a deck is flat from end to end. Move an object up by
   `height` and it stands on the deck. Change `height`, and move what stands there too.
7. **Set `far` for a bridge seen from far off.** From further than that, what is too fine to see is not drawn.
8. **Use only the kinds and settings in the reference tables.** Every kind and every setting is there, with
   the value it comes with, as the catalogue gives it. A setting that is not there is an error.

## Check it

```sh
constructive-3d check scene.c3d
constructive-3d eval scene.c3d -o scene.json
constructive-3d render scene.c3d --frames 0-0 --out out --size 1600x900
```

`check` reads the scene and reports a setting a node does not have. A value that is wrong (a kind there is none
of, a number out of its range, a deck too narrow for its lanes, a playground too small for what is in it) is
reported when the scene is built, by `eval` or `render`, as `invalid-park` or `invalid-structure` with the
node. A bridge is hundreds of metres long: give the camera a `zfar` that reaches past it. Look at every
picture at full size.

The full reference is the [parks catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/parks/README.md)
and the [structures catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/structures/README.md),
each with a picture of every kind, and the
[specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#parks).
