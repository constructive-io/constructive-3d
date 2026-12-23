# Where streets meet: `junction` and `streetGrid`

`use @constructive-3d/streets`. Pictures of both:
[the catalogue, Where streets meet](https://github.com/constructive-io/constructive-3d/blob/main/docs/streets/README.md#where-streets-meet).

## `junction`

The ground where streets meet, about the origin: the asphalt where the roads cross, a sidewalk corner with a
rounded curb between each two ways in, a crossing over each, and a pad of studs where a crossing meets a corner.
With `length`, a street stands on each way in: `street` along x, `cross` along z.

```constructive-3d
use @constructive-3d/streets

add /geo/corner junction
set street main
set cross residential
set length 30
set control signals
add geo
name corner
connect /geo/corner/geometry /obj/corner/geometry
add geo
name corner-lit
emission 2 1.7 1.05 1
connect /geo/corner/lanterns /obj/corner-lit/geometry
```

| Kind | What it is | Its ways in |
| --- | --- | --- |
| `cross` | Two streets cross: four ways in, a rounded corner between each two. | `east`, `west`, `south`, `north` |
| `tee` | A street ends at another: three ways in, and an unbroken sidewalk across from the one that ends. | `east`, `west`, `south` |
| `bend` | A street turns a corner: two ways in, with the sidewalk carried round the outside. | `east`, `south` |

`east` is toward +x and `south` toward +z.

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | `cross` | `cross`, `tee`, `bend`. |
| `arms` | | Its ways in, in place of the kind's: a list of `east`, `west`, `south`, `north`. |
| `street` | `residential` | The kind of street that runs along x. Any kind of `street`: see [streets.md](streets.md#kinds). |
| `cross` | as `street` | The kind of street that runs along z. |
| `length` | 0 | How long the street on each way in along x is. 0: the junction alone, for streets of the scene to meet at. |
| `crossLength` | -1 | How long the street on each way in along z is. -1: as long as `length`. |
| `corner` | 1.5 | The radius of the curb at each corner. Never more than the sidewalks leave room for. |
| `crosswalk` | 3 | How long each crossing is, along the street it crosses. A narrow sidewalk leaves less. |
| `crossing` | `zebra` | The crossings over each way in: `zebra`, `ladder`, `lines`, `none`. |
| `control` | `none` | What stops traffic: `none`, `stop` (a stop sign on each way in), or `signals` (green along x, red along z). |
| `signalSide` | `far` | With `control signals`, where each way in's signal stands: `far`, on the corner across the crossing from who waits, to their right; `near`, on their own corner. A way in with no way out across from it has its own corner. |
| `cycle` | 0 | With `control signals`: how many seconds the signals take to go round, by `time`; what drives goes by them. 0: they stay as they are. See [signals.md](signals.md). |
| `trees` | -1 | How far apart the tree pits of its streets are. 0: none. -1: as the kinds have them. |
| `cars`, `traffic`, `people` | -1 | From 0 to 1, for all its streets. -1: as the kinds have them. See [life.md](life.md). |
| `glass` | `clear` | The windows of its cars: `clear` or `tinted`. |
| `time` | 0 | How many seconds have gone by. See [life.md](life.md#through-time). |
| `far` | 0 | From further off than this, only the ground, lamps, signals and signs are drawn. 0: everything, always. |
| `seed` | 0 | Another shading of the paving and scattering of wear. |

It gives `geometry`, `lanterns`, `trees` and `lamps`, as a street does, for all its streets together.

- Each street starts at the edge of the junction and runs outward.
- A street that comes to a junction paints no crossing of its own. With `control` set it has a stop bar at the
  junction and none at its far end.
- A stop sign or a signal stands on the corner to the right of those who arrive, facing them.
- A street with no sidewalk leaves its side of a corner bare, so an `alley` opens onto a street as a mouth of
  asphalt.
- The rails of a `cable` or `streetcar` street run on to the middle, to meet those of the way in opposite.

An alley that ends at an avenue, with a stop sign on each way in:

```constructive-3d
use @constructive-3d/streets

add /geo/end junction
set kind tee
set street avenue
set cross alley
set length 40
set crossLength 25
set crossing ladder
set control stop
add geo
name end
connect /geo/end/geometry /obj/end/geometry
```

## `streetGrid`

Blocks of streets, about the origin: streets of one kind along x and of another along z, a junction wherever two
meet, and the ground of each block between.

```constructive-3d
use @constructive-3d/streets
use @constructive-3d/buildings
use @constructive-3d/plants

add /geo/town streetGrid
set columns 3
set rows 2
set width 96
set depth 60
set control stop
add geo
name town
connect /geo/town/geometry /obj/town/geometry
add geo
name town-lit
emission 2 1.7 1.05 1
connect /geo/town/lanterns /obj/town-lit/geometry

add /geo/houses buildingRow
connect /geo/town/lots /geo/houses/points
add geo
name houses
connect /geo/houses/geometry /obj/houses/geometry
add geo
name glass
roughness 0.08
connect /geo/houses/glass /obj/glass/geometry

add /geo/tree plant
set kind tree
set height 7
set spread 5
add /geo/trees copy
set orient none
set instances on
connect /geo/town/trees /geo/trees/points
connect /geo/tree/geometry /geo/trees/geometry
add geo
name trees
connect /geo/trees/geometry /obj/trees/geometry
```

A grid takes every setting of a junction except `kind`, `arms`, `length` and `crossLength`, and these of its
own:

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `columns` | 2 | How many blocks there are along x. |
| `rows` | 2 | How many blocks there are along z. |
| `width` | 100 | From the middle of one junction to the middle of the next, along x. |
| `depth` | 60 | The same along z. |
| `lot` | 8 | About how wide each lot is, along its street. The lots of one side are all one width, which fills it. |
| `lotDepth` | 20 | How deep each lot is, back from the sidewalk. Never more than half the block. |
| `edges` | `open` | `open`: the streets run on half a block past the outermost junctions. `closed`: they stop there, with bends at the corners of the grid and tees along its sides. |
| `ground` | `paved` | `paved`: the ground of each block is drawn, level with the sidewalks. `none`: it is not. |
| `fronts` | `all` | Which streets the lots of a block face: `all`, with the lots at its two ends turned to the cross streets, or only those `along` x. |

A grid may have 400 junctions. Nothing is made twice: every street along x is one street drawn at all its
places, and so is every junction of one shape, so a large grid is made of as many triangles as a small one.

### What a grid gives

| Output | What it is |
| --- | --- |
| `geometry` | The streets, the junctions and the ground of the blocks. |
| `lanterns` | The lit part of every lamp and signal. |
| `lamps` | Points: where every light is, with its colour. See [streets.md](streets.md#lamps-after-dark). |
| `trees` | Points: a place for a tree in every pit. |
| `lots` | Points: places to build round the edge of each block. Each is the middle of a lot whose front is at the back of the sidewalk, with `side`, the way its front looks, and `lot`, its width and depth. |
| `blocks` | Points: the middle of each block. |

### Houses on the lots

A `buildingRow` of `@constructive-3d/buildings` given `lots` as its `points` stands a different house on each
lot, its front to its street. The scene above does this in two lines:

    add /geo/houses buildingRow
    connect /geo/town/lots /geo/houses/points

Draw its `geometry` and its `glass`. Kinds of house, paint and the rest are in the buildings skill's
[rows reference](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-buildings-cities/references/rows.md).

A `copy` with `orient horizontal` stands any one thing on each lot. With `blocks` it stands one in the middle of
each block:

```constructive-3d
use @constructive-3d/streets
use @constructive-3d/plants

add /geo/town streetGrid
set columns 1
set rows 1
add geo
name town
connect /geo/town/geometry /obj/town/geometry

add /geo/shed box
set width 5
set height 3
set depth 5
add /geo/sheds copy
set orient horizontal
set instances on
connect /geo/town/lots /geo/sheds/points
connect /geo/shed/geometry /geo/sheds/geometry
add geo
name sheds
connect /geo/sheds/geometry /obj/sheds/geometry

add /geo/oak plant
set kind oak
add /geo/oaks copy
set orient none
set instances on
connect /geo/town/blocks /geo/oaks/points
connect /geo/oak/geometry /geo/oaks/geometry
add geo
name oaks
connect /geo/oaks/geometry /obj/oaks/geometry
```

Land of your own under a grid (a wide `box` or `ground` for what lies beyond the streets) goes well below the
road: its top 0.4 under or more. A sheet kilometres wide a few centimetres under the road is drawn over it from
some views, and the road loses its markings. Measured: a box 4000 wide with its top 0.06 under the road hid the
road in a 1280 by 720 picture from 10 up and showed it at 960 by 540; with its top 0.4 under it never did.

A grid is level. For streets on a hill, use the `city` node of the
[buildings and cities skill](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-buildings-cities/SKILL.md).
