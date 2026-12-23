---
name: constructive-3d-people-and-vehicles
description: Put people, cars, motorcycles and trams in Constructive3D scenes with @constructive-3d/people and @constructive-3d/vehicles. Use for choosing a kind of person or vehicle, changing a pose, clothes, paint or wheels, car glass you can see through with people aboard, walking someone along a path, a crowd, or the cars and people of a street.
---

# People and vehicles in Constructive3D

A person is one node, and so is a car, a motorcycle and a tram. Nothing is a stored model: each is built from
a kind and a few numbers when the scene is read, and any number, choice or colour can be set. Write scenes as
the
[`constructive-3d-scenes`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-scenes/SKILL.md)
skill describes.

How to decide what to build, find the rule behind a shape and drive it with expressions is in
[`constructive-3d-procedural-assets`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-procedural-assets/SKILL.md).

## Choose the smallest thing that does the job

| Want | Use | Read |
| --- | --- | --- |
| A person: a kind, a build, a pose, clothes, hair, a hat, a bag | `person` | [references/people.md](references/people.md) |
| Someone walking along a path, or wandering about | `person` with `path` or `wander`, and `travel` | [references/people.md](references/people.md#walking) |
| A car, a van or a bus; glass you can see through; people aboard | `car` | [references/vehicles.md](references/vehicles.md) |
| A wheel alone, or wheels of your own on a car | `wheel` | [references/wheels.md](references/wheels.md) |
| A headlamp or tail lamp alone, or lamps of your own on a car | `carLamp` | [references/car-lamps.md](references/car-lamps.md) |
| A truck's box, deck, tank or other body; one chassis under several | `cargoBody`, `car` with `load` | [references/cargo-bodies.md](references/cargo-bodies.md) |
| A motorcycle | `motorcycle` | [references/vehicles.md](references/vehicles.md#motorcycles) |
| A cable car, a streetcar or a tram | `tram` | [references/vehicles.md](references/vehicles.md#trams) |
| A street with cars at its curbs, traffic in its lanes and people on its sidewalks | `street` with `cars`, `traffic` and `people` | [references/in-a-street.md](references/in-a-street.md) |
| A crowd, or many cars | a few nodes, each drawn at many places with `copy` | [references/in-a-street.md](references/in-a-street.md#a-crowd) |

Read only the reference the task needs. Each asset family has one file.

## The shortest scene that works

A person. It stands on the ground about the origin and faces +z.

```constructive-3d
use @constructive-3d/people

add /geo/someone person
set kind commuter
add geo
name someone
connect /geo/someone/geometry /obj/someone/geometry
```

A car, its front toward +x. With `glass clear` its windows are a second output, `glass`. Draw it on an object
of its own that is partly solid, so the seats show through.

```constructive-3d
use @constructive-3d/vehicles

add /geo/cab car
set kind taxi
set glass clear
add geo
name cab
connect /geo/cab/geometry /obj/cab/geometry
add geo
name cab-glass
diffuse 1 1 1 0.25
roughness 0.2
connect /geo/cab/glass /obj/cab-glass/geometry
```

A motorcycle and a tram give `geometry` only.

```constructive-3d
use @constructive-3d/vehicles

add /geo/bike motorcycle
set kind cruiser
add geo
name bike
position 0 0 4
connect /geo/bike/geometry /obj/bike/geometry

add /geo/line tram
set kind streetcar
add geo
name line
connect /geo/line/geometry /obj/line/geometry
```

## Rules that keep them right

1. **Lengths are metres.** A person is about 1.8 tall, a car about 4.7 long. Each stands on the ground at
   y = 0, about the origin.
2. **Know which way each faces.** A person faces +z, with the left hand toward +x. A vehicle's front is toward
   +x. Turn the object, not the node: `rotate 90 0 1 0` turns a person to face +x, and `rotate 180 0 1 0`
   turns a car to face -x.
3. **Start from a kind.** A kind is a whole person or a whole vehicle. A node with no `kind` is its first:
   `commuter`, `sedan`, `cruiser`, `cablecar`. Then change only what differs, by name.
4. **Draw a car's `glass` when it is clear.** A car by itself comes with `glass tinted`: its windows are part
   of `geometry` and nothing more is drawn. With `glass clear`, connect `glass` to a second object at the same
   place and turn as the body, or the car has no windows.
5. **People aboard show only where they can be seen.** `people` seats them in an open car, or in any car with
   `glass clear`. In a closed car with tinted glass none is made.
6. **Drive walking with `travel`.** Give a person a `path`, or a `wander`, and an expression on `travel`. The
   step follows the distance, so the feet do not slide. Only the poses `walk`, `stroll`, `swagger`, `jog` and
   `carry-board` step.
7. **Let a street fill itself.** A `street` makes its own cars, trams and people: set `cars`, `traffic` and
   `people`, from 0 to 1. Place one by hand only for the few a picture is about.
8. **Make a few, draw them many times.** For a crowd, make a few people and give each to a `copy` with
   `set instances on`. A person who walks is made again at each frame: tens of those, not thousands.
9. **Use only the kinds and settings in the reference tables.** Every kind and every setting is there, with
   the value it comes with, as the catalogue gives it. A setting that is not there is an error.

## Check it

```sh
constructive-3d check scene.c3d
constructive-3d eval scene.c3d -o scene.json
constructive-3d render scene.c3d --frames 0-0 --out out --size 1600x900
```

`check` reads the scene and reports a setting a node does not have. A value that is wrong (a kind there is none
of, a number out of its range, a colour that is not a colour) is reported when the scene is built, by `eval` or
`render`, as `invalid-person` or `invalid-vehicle` with the node and the setting. For someone walking, draw a
range of frames (`--frames 0-120`) and watch the feet. Look at every picture at full size.

The full reference is the [people catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/people/README.md)
and the [vehicles catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/vehicles/README.md),
each with a picture of every kind and every choice, and the
[specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#people).
