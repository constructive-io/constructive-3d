# Bridges and viaducts: `bridge`, `viaduct`

`use @constructive-3d/structures`. The catalogue, with a picture of every kind:
[docs/structures](https://github.com/constructive-io/constructive-3d/blob/main/docs/structures/README.md). The
rules: [specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#structures).

A structure lies along x, centred on the origin, with the water or the ground at y = 0 and the top of its deck
at `height`, flat from end to end. Each node takes a `kind`, or a `definition` (see
[your-own.md](your-own.md)). Every number, choice and colour below is a setting of the node by that name. A
kind's value is used unless one is set.

## `bridge`

A suspension bridge: two towers `span` apart, a side span of `side` beyond each, and a deck hung from two
cables. The middle of its main span is at the origin, so its towers are at x = `span` / 2 each way and its
ends `side` beyond them. With no `kind` it is `suspension`.

```constructive-3d
use @constructive-3d/structures

add /geo/bridge bridge
set kind grand
set far 1500
add geo
name bridge
connect /geo/bridge/geometry /obj/bridge/geometry
add light
name tower-lights
light point
light intensity 60
connect /geo/bridge/lamps /obj/tower-lights/points
```

Change `kind` for another bridge, or set any number: `set span 900` is the same bridge over wider water, with
as many more hangers as it needs.

| Kind | What it is | `span` | `side` | `width` | `height` | `tower` | `clear` | `lanes` | `lane` | `walk` |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `suspension` | A steel suspension bridge over a strait: a road of two lanes each way, a walkway each side. | 420 | 130 | 21 | 34 | 62 | 3 | 2 | 3.5 | 2.2 |
| `grand` | A great bridge at a harbour mouth: tall stepped towers, three lanes each way, painted red. | 760 | 210 | 27 | 60 | 132 | 4 | 3 | 3.5 | 3 |
| `footbridge` | A light bridge for people over a river or a road: no cars, a deck of boards. | 64 | 16 | 3.4 | 7 | 11 | 1.3 | 0 | 3.5 | 1.7 |

| Kind | `depth` | `leg` | `tiers` | `crossbars` | `cable` | `hanger` | `hangers` | `far` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `suspension` | 3.2 | 4.6 | 3 | 3 | 0.42 | 0.09 | 12 | 0 |
| `grand` | 7 | 7.5 | 4 | 4 | 0.9 | 0.14 | 15 | 0 |
| `footbridge` | 0.5 | 0.6 | 1 | 1 | 0.07 | 0.025 | 2.5 | 0 |

| Number | Meaning |
| --- | --- |
| `span` | The main span, from tower to tower. |
| `side` | Each side span, from a tower to the end of the bridge. 0: none. |
| `width` | The deck from edge to edge: its lanes and its walkways. |
| `height` | From the water, at y = 0, to the top of the deck. |
| `tower` | How far the towers rise above the deck. |
| `clear` | How far above the deck the cables hang at the middle of the main span. |
| `lanes` | Lanes of road each way. 0: no road, and the whole deck is walkway. |
| `lane` | How wide a lane is. |
| `walk` | How wide each walkway is, at the least: the walkways take what the road leaves. |
| `depth` | How deep the deck is, or its truss. |
| `leg` | How wide a leg of a tower is at its foot. |
| `tiers` | How many tiers a leg rises in, each a little narrower. |
| `crossbars` | How many bars join the two legs of a tower above the deck. |
| `cable` | How thick a main cable is. |
| `hanger` | How thick a hanger is. |
| `hangers` | How far apart the hangers are along the deck. |
| `far` | From further off than this, the hangers, the posts of the railings and the lines on the road are not drawn. 0: everything, always. |

Choices. Each is the first of its list unless the kind has its own:

| Choice | One of | Kinds with their own |
| --- | --- | --- |
| `deck` | `girder`, `truss` | `grand` `truss` |
| `ends` | `blocks` (a block of concrete holds each cable at each end), `open` | `footbridge` `open` |
| `railing` | `bars`, `none` | |

Colours: `color` #8f979c, `slab` #5b5f63, `road` #464344, `line` #e6dfcc, `center` #e0b34b, `paving` #a79587,
`pier` #a8a39a. `grand` comes with `color` #b3452c and `pier` #8d8377; `footbridge` with `color` #e9e6df,
`paving` #9a7b55 and `slab` #6f6a63.

Outputs: `geometry`, and `lamps`: a place at the top of each leg of each tower, for a light. `lamps` is places,
not a mesh. Connected to the `points` of a point light, as above, it is a light at each.

The deck must hold its road and its walkways: `width` at least `lanes` times `lane` times 2, and `walk` twice.
A deck too narrow is an `invalid-structure` error that says how wide it must be.

## `viaduct`

A deck on piers set evenly along it. With `form beams` each pier is a column with a head. With `arches` the
piers are walls and a round arch spans each opening. With no `kind` it is `road`.

| Kind | What it is | `length` | `width` | `height` | `piers` | `pier` | `depth` | `lanes` | `lane` | `tracks` | `far` |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `road` | A concrete road viaduct on piers: a lane each way between low walls. | 120 | 10.5 | 9 | 24 | 1.6 | 1.3 | 1 | 3.5 | 0 | 0 |
| `rail` | A railway viaduct on piers: two tracks on a bed of stone. | 120 | 9.6 | 10.5 | 24 | 1.8 | 1.35 | 0 | 3.5 | 2 | 0 |
| `arches` | A viaduct of stone arches, a path along its top. | 120 | 6 | 14 | 15 | 2.4 | 1 | 0 | 3.5 | 0 | 0 |

| Number | Meaning |
| --- | --- |
| `length` | From end to end. |
| `width` | The deck from edge to edge. |
| `height` | From the ground, at y = 0, to the top of the deck. |
| `piers` | How far apart its piers are, about: they are set evenly along it. |
| `pier` | How thick a pier is along the viaduct. |
| `depth` | How deep the deck is. |
| `lanes` | Lanes of road each way. 0: none. |
| `lane` | How wide a lane is. |
| `tracks` | Railway tracks. 0: none. With no lanes and no tracks it carries a path. |
| `far` | From further off than this, sleepers, posts, lines and footings are not drawn. 0: everything, always. |

Choices. Each is the first of its list unless the kind has its own:

| Choice | One of | Kinds with their own |
| --- | --- | --- |
| `form` | `beams`, `arches` | `arches` `arches` |
| `parapet` | `wall`, `bars`, `none` | `rail` `bars` |

Colours: `color` #b4b0a8, `road` #464344, `line` #e6dfcc, `center` #e0b34b, `paving` #9c958a, `ballast`
#6e675f, `rail` #5a5550, `sleeper` #4a3f36. `arches` comes with `color` #a59a88 and `paving` #8f8676.

Output: `geometry`.

A viaduct carries lanes or tracks, not both: set one of them to 0. Its `width` must hold them. `depth` must be
less than `height`, and `pier` less than `piers`.

A viaduct can carry a road on from the end of a bridge. Give it the bridge's `width`, `height` and `lanes`, and
put its middle half its `length` beyond the bridge's end. The `suspension` bridge ends at x = 340 each way
(half its `span` of 420, and its `side` of 130):

```constructive-3d
use @constructive-3d/structures

add /geo/bridge bridge
set kind suspension
add geo
name bridge
connect /geo/bridge/geometry /obj/bridge/geometry

add /geo/approach viaduct
set length 200
set width 21
set height 34
set lanes 2
add geo
name approach-west
position -440 0 0
connect /geo/approach/geometry /obj/approach-west/geometry
add geo
name approach-east
position 440 0 0
connect /geo/approach/geometry /obj/approach-east/geometry
```

One node can be drawn by two objects, as the approach is here.

## Something on the deck

The top of a deck is at `height`, flat from end to end. Anything that stands on the ground stands on a deck
when its object is moved up by that much. A car on the `suspension` bridge, whose deck is at 34:

```constructive-3d
use @constructive-3d/structures
use @constructive-3d/vehicles

add /geo/bridge bridge
set kind suspension
add geo
name bridge
connect /geo/bridge/geometry /obj/bridge/geometry

add /geo/car car
add geo
name car
position 40 34 5.25
connect /geo/car/geometry /obj/car/geometry
```

- The lanes lie each side of the middle of the deck, each `lane` wide. With lanes 3.5 wide their middles are at
  z = 1.75 and 5.25 on one side, and -1.75 and -5.25 on the other.
- A car's front is toward +x. A car that goes toward +x keeps to the +z side. For the other way, put it on the
  -z side and turn its object with `rotate 180 0 1 0`.
- The walkways are outside the road, to the edges of the deck.
- With `lanes 0` and `walk 0` a bridge has a bare deck, to lay a `road` of your own on.
- Cars and people are in the
  [`constructive-3d-people-and-vehicles`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-people-and-vehicles/SKILL.md)
  skill.

## From far off

`far` is a distance. From further off than that, what is too fine to see is not drawn: hangers, the posts of
railings, lines on the road, sleepers, footings. A `grand` bridge is about 17,000 triangles whole and 2,500
from far off. Write `set far 1500` on the node, as the first scene above does.

## What goes wrong

A setting out of its range, a colour that is not a colour, or a kind or a choice there is none of, is an
`invalid-structure` error that names the node.
