---
name: constructive-3d-procedural-assets
description: How to build a digital asset in Constructive3D as a recipe and not as stored geometry. Use before making or changing any asset (a wheel, a car, a street, a building, a city, a plant, a surface), when choosing between a kind, a definition, an expression, a point attribute or a new part, when driving an asset with channel expressions, when a scene holds long lists of coordinates or many near-identical objects, when anything repeats (posts, windows, houses, cars, trees) and should be copied to points with its settings bound to point attributes, and when reviewing an asset someone else made.
---

# Procedural assets: keep the recipe, not the cake

A Constructive3D asset is a few settings and the rule that turns them into a thing when the scene is read. A
wheel is a profile turned about an axle and one spoke repeated; a car body is a few curves lofted; a house is a
grammar run from a seed; a city is a road, the lots along it and a house made for each lot. None is a stored
model. Build every new thing the same way: find the rule that makes it, give its numbers names, and store those.

Write scenes as the
[`constructive-3d-scenes`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-scenes/SKILL.md)
skill describes. This skill says how to decide what to build; the family skills say what each node takes.

## Go down this ladder and stop at the first step that does the job

| Step | Write | When |
| --- | --- | --- |
| 1. A kind | `set kind taxi` | Something the package has already. |
| 2. A kind with settings changed | `set length 5.2`, `set seed 7`, `set params {…}` | It differs by a few numbers, choices or colours. |
| 3. A definition | `set definition {"from": "sedan", …}` | The changes belong together, are reused, or a program writes them. |
| 4. Nodes wired together | `lsystem`, `sweep`, `copy`, `attributeSet`, a part wired to a car's `wheel` | The thing is an arrangement of things there are already. |
| 5. An expression | `expr`, a pattern's `height`, a point attribute's `expression` | A number follows from time, a channel, a place or another number. |
| 6. A kind by name, from the host | `assets(contexts, { kinds })` | Many scenes need the definition under one name. |
| 7. A new part, in TypeScript | a `Part` made with `@constructive-3d/kit` | There is a new rule for a shape, which no node has. |

A step further down costs more to write, to test and to keep. A general ability belongs on the node there is
(stamping is a setting of `copy`), not on a new node.

## Anything that repeats is copied

If a thing appears more than twice, write it once and `copy` it to points with `instances on`. If the copies
differ, do not write a node for each: put what differs on the points as attributes (`attributeRandom`,
`attributeSet`, or data a program wrote) and `bind` the node's settings to them. A setting that follows from
the data is an `attributeSet` expression (`@floors * 3`), bound by name.
[references/stamping.md](references/stamping.md) is the whole of it.

## What to read

| Task | Read |
| --- | --- |
| Find the rule behind a shape: lathe, loft, sweep, repeat, grammar, growth, a field | [references/recipes.md](references/recipes.md) |
| Drive a setting from time, a channel, another object or a point's data; which expression language is read where | [references/expressions.md](references/expressions.md) |
| Stand one thing at many places, a different thing at each place, and plainer things far off | [references/many.md](references/many.md) |
| Copy with point data: point attributes, `bind`, a setting worked out from an attribute, `where`, and what goes wrong | [references/stamping.md](references/stamping.md) |
| Write a part or a package of your own, and what a good one holds to | [references/writing-a-part.md](references/writing-a-part.md) |
| Check an asset before calling it done | [references/review.md](references/review.md) |

The families, each with its own skill:
[buildings and cities](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-buildings-cities/SKILL.md),
[streets](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-streets/SKILL.md),
[people and vehicles](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-people-and-vehicles/SKILL.md),
[plants](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-plants/SKILL.md),
[land and materials](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-land-and-materials/SKILL.md),
[parks and structures](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-parks-and-structures/SKILL.md),
[sky](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-sky/SKILL.md).
[Digital assets](https://github.com/constructive-io/constructive-3d/blob/main/docs/assets.md) is the guide to
kinds and definitions across all of them.

## The whole idea in one scene

A car that is a kind with two settings changed, moving, its wheels turning as far as it has gone and its body
tipping as it gathers speed. Nothing here is geometry: a kind, two numbers and three formulas.

```constructive-3d
use @constructive-3d/vehicles

add /ch/along lag
set lagUp 1.5
set lagDown 1.5
expr /ch/along/input/value "fit($T, 1, 5, 0, 30)"

add /geo/mine car
set kind sedan
set shape sculpted
set wheel 0.36
expr /geo/mine/roll "deg(ch('/ch/along') / 0.36)"
expr /geo/mine/pitch "-0.75 * (ch('/ch/along') - 2 * chf('/ch/along', $F - 1) + chf('/ch/along', $F - 2)) * $FPS * $FPS"

add geo
name mine
connect /geo/mine/geometry /obj/mine/geometry
expr /obj/mine/tx "ch('/ch/along')"
```

`/ch/along` is how far the car has gone, toward +x, the way a car faces. `roll` is that distance over the
wheel's radius, and `pitch` follows the car's acceleration, the same channel's second difference. One cause,
three effects, no keyframes.

A wheel of your own (`add /geo/rim wheel`, `set spoke "F[+F][-F]"`) may be wired to the car's `wheel`. It is
then fitted as it is made, turned about for the far side, so leave such a wheel unrolled: `roll` on the car
turns only the car's own wheels.

Check with `constructive-3d check scene.c3d`, then `constructive-3d eval scene.c3d --frames 0:60`: a broken
definition or expression is found when the scene is evaluated, not by `check` alone.

## Rules that hold for every asset

- **Store what was decided, not what came of it.** A count, a spacing and a seed, never the list of places they give.
- **The same settings give the same thing** on any machine. What varies comes from `seed`, never from a clock or `Math.random`.
- **Every number has a name, a meaning and a range**, in the units of the thing (metres, degrees, a share from 0 to 1).
- **Setting one thing leaves the rest as it was.** A new draw is derived from the seed on its own, never added in the middle of a sequence.
- **Parts meet by places.** A whole says where its parts go and how big they may be (`wheelPlaces`, `loadPlace`, `lots`, `lamps`); a part knows only its own size.
- **Made once, drawn many times.** `copy` with `instances on`; points that give the same values share one making.
- **Work out the physical rule before the shape.** Rolling without slipping, the Ackermann condition, a catenary, a branching law: the formula is shorter than the geometry and is right at every size.
- **Render it and look**, near and far, by day and after dark, before calling it done.
