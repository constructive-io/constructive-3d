# Terrain: `relief`, `drape`, `scatter`

No ground is flat at any size. `relief` is a grid of heights. A `ground`
lies on it, things are stood on it with `drape`, and `scatter` chooses
places on it.

```text
use @constructive-3d/patterns

add /geo/hills relief
set width 60
set depth 90
set seed 2
set rise 0.8

add /geo/land ground
set width 60
set depth 90
connect /geo/hills/grid /geo/land/relief
add geo
name land
roughness 0.9
connect /geo/land/geometry /obj/land/geometry

# Posts stood on the same heights.
add /geo/places drape
set points [[-8, 0, 12], [9, 0, 4]]
connect /geo/land/grid /geo/places/heightfield
add /geo/post box
set width 0.15
set height 1.2
set depth 0.15
add /geo/posts copy
connect /geo/places/points /geo/posts/points
connect /geo/post/geometry /geo/posts/geometry
add geo
name posts
connect /geo/posts/geometry /obj/posts/geometry
```

## `relief`

Near by it is three sizes of wave on one another. Far off it can rise to
hills.

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `width`, `depth` | 40, 40 | The land, about the origin, in metres. |
| `cell` | 0.5 | A height every this many metres. 0.05 or more, and at most a million heights in all. |
| `seed` | 0 | The same seed is the same land. |
| `rise`, `long` | 0.5, 45 | The lie of the land: how far it goes above and below the level, and how far from crest to crest. |
| `roll`, `middle` | 0.08, 6 | The swell a mower rides over: height, and crest to crest. |
| `rough`, `short` | 0.02, 0.9 | The unevenness underfoot: height, and crest to crest. |
| `hills` | 0 | How high the country far off stands, in metres. 0 is none. |
| `beyond` | 150 | No hills within this many metres of the origin. They rise over the next two `beyond`s. |
| `ridge` | 600 | How far apart the hills' crests are. |
| `ranges` | 0 | 0 to 1: how far the hills are a range. Long ridges that join, each with high points and saddles, steep on one side and long-backed on the other, with spurs and low land between. At 0 hills are rounded and each stands by itself. |
| `erosion` | 0 | 0 to 1: how much rain has cut the far country into valleys that run down the slopes and join, with spurs left between. |

It has no inputs. Its one output, `grid`, goes to a ground's `relief`, a
`drape`'s `heightfield` and a `scatter`'s `relief`.

- The heights are of places, not of samples. A wide, coarse relief and a
  fine one of the same `seed` are the same ground where they overlap.
- `ranges` and `erosion` do not touch the ground within `beyond`.
- `erosion` is worked out on the grid asked for: a finer grid of the same
  country has finer valleys. It takes a second or two on a grid of a few
  hundred each way.

## A ground on a relief

The ground's mesh is squares `cell` across (made coarser if need be, to
keep to 250,000 squares). It is shaped by what is on it as well as
coloured:

- Under a path it is smoothed over a few strides and sunk by `sink`, so a
  path is level across and a little below its verges.
- A worn place is a shallow hollow.
- The earth is heaped a little about a tree's foot.

So the ground's own `grid` output is the heights as they ended, for
anything stood on it afterwards. The scene above stands its posts on that.

## `drape`: stand things on the heights

`drape` is a core node. For places, give it `points` and a grid as its
`heightfield`; its `points` output is the same list with each height
replaced. Feed that to `copy`, or to a `stand` of
`@constructive-3d/plants`.

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `points` | | A list of `[x, y, z]` places. |
| `offset` | 0 | Added to every height. |
| `footprintRadius` | 0 | Above 0: the lowest height within this radius of the point is used, in place of the height at the point. |

A point off the grid fails with `missing-height`. `drape` also follows
curves and ribbons: see
[the specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#heightfields-and-draping).

## `scatter`: places in groups

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `count` | 40 | How many places, to 2000. If they cannot all be fitted it gives as many as can. |
| `width`, `depth` | 40, 40 | The rectangle they fall in, about the origin. |
| `seed` | 0 | The same seed is the same places. |
| `clear` | 0 | None within this of the origin. |
| `apart` | 0 | No two nearer than this. |
| `gather` | 0.5 | 0 to 1: at 0 they fall anywhere, at 1 only in groups, as trees in open country stand in clumps. |
| `group` | 60 | How far across a group is, in metres. |

Input: `relief`, a grid, which stands each place at the ground's height
there. Output: `points`, each `[x, y, z]`.

## Country far off

Ground does not end where a scene does. A place is seen to be somewhere
by the country beyond it, a little above the horizon and paler for the
air between. Make it a second, coarse ground round the first, of the same
`seed` and `hills`, set a little lower. Haze does the rest.

```text
use @constructive-3d/patterns
use @constructive-3d/plants

world haze density 0.0009
world haze height 260
world haze color 0.72 0.8 0.92

# The ground near by: fine.
add /geo/near relief
set width 120
set depth 120
set hills 55
set seed 5
add /geo/land ground
set width 120
set depth 120
connect /geo/near/grid /geo/land/relief
add geo
name land
roughness 0.9
connect /geo/land/geometry /obj/land/geometry

# The same ground, wide and coarse: the country round it.
add /geo/country relief
set width 2400
set depth 2400
set cell 8
set hills 55
set seed 5
add /geo/far ground
set width 2400
set depth 2400
set cell 8
connect /geo/country/grid /geo/far/relief
add geo
name far
# A little lower than the near ground.
position 0 -0.2 0
roughness 0.9
connect /geo/far/geometry /obj/far/geometry

# Trees in groups, on the country's heights.
add /geo/afield scatter
set count 700
set width 1700
set depth 1700
set clear 110
set apart 7
set gather 0.9
set group 240
connect /geo/country/grid /geo/afield/relief
add /geo/trees stand
set kind oak
connect /geo/afield/points /geo/trees/points
add geo
name trees
connect /geo/trees/geometry /obj/trees/geometry
```

## A range that rain has cut

High country needs a wide land and a coarse `cell`. With `ranges` and
`erosion` a ridge that goes down into fog is seen to come up out of it
further on.

```text
use @constructive-3d/patterns

add /geo/range relief
set width 30000
set depth 30000
set cell 40
set hills 850
set ridge 9000
set ranges 1
set erosion 1
set seed 9
add /geo/country ground
set width 30000
set depth 30000
connect /geo/range/grid /geo/country/relief
add geo
name country
roughness 0.9
connect /geo/country/geometry /obj/country/geometry
```

For the fog such a ridge stands in, see the sky skill's
[clouds reference](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-sky/references/clouds.md).

## What to know

- A `city` of `@constructive-3d/cities` gives a `grid` of the same form,
  so a ground, a `drape` and a `scatter` take it too.
- Every setting, with the pictures:
  [the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#ground-that-is-not-a-plane).
  The rules:
  [the specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#ground-that-answers).
