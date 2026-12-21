# Ground that answers: `ground`, `path`, `groundMark`, `strew`

A lawn with a strip of gravel laid on it is two pictures side by side. On
real ground each thing leaves its trace: a path is trodden to earth along
its sides, the grass beside it is yellowed and has the path's stones in
it, a corner that feet cut is worn through with no edge at all, and under
a tree there is shade, bare earth at the roots and the tree's own leaves.

`ground` is land that reads what is on it. Things say what they do to the
ground as **marks**, carried with their geometry. The ground works out
from them what it is at every place: its cover, bare earth, a path's
surface or fallen leaves, and how well the cover grows. Where two meet
they are chosen grain by grain, so no edge is a line.

```text
use @constructive-3d/patterns

add /geo/walk path
set points [[-3, 0, 30], [2, 0, -40]]
set width 2.4
add /geo/corner groundMark
set points [[-6.5, 0, 9]]
set radius 2.4
set soft 0.9
add /geo/fall groundMark
set field litter
set points [[5, 0, 8], [8, 0, 3]]
set radius 4.5
set strength 0.72
set soft 1

add /geo/land ground
set width 60
set depth 90
set seed 4
connect /geo/walk/geometry /geo/land/paths
connect /geo/corner/geometry /geo/land/marks
connect /geo/fall/geometry /geo/land/on
add geo
name land
roughness 0.9
connect /geo/land/geometry /obj/land/geometry

add /geo/stones strew
connect /geo/land/land /geo/stones/land
add geo
name stones
connect /geo/stones/geometry /obj/stones/geometry

add /geo/leaves strew
set kind leaves
connect /geo/land/land /geo/leaves/land
add geo
name leaves
connect /geo/leaves/geometry /obj/leaves/geometry
```

That is a lawn with a path across it, a worn corner, a drift of leaves,
and stones and leaves lying on it as shapes. To make it roll, connect a
`relief`: see [terrain.md](terrain.md).

## `ground`

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | `grass` | The cover: any pattern kind from [materials.md](materials.md). |
| `params`, `colors`, `seed`, `resolution` | | The cover's, as on `surfacePattern`. |
| `width`, `depth` | 40, 40 | A piece of land about the origin. |
| `bare` | `earth` | The pattern kind shown where the ground is bare. |
| `litter` | `litter` | The pattern kind shown where leaves have fallen. |
| `path` | `granite` | A path's surface, where the path does not say its own. |
| `response` | 1 | 0 to 1: how much notice the ground takes of its marks. 0 is none. It scales every effect but a path's surface. |
| `uneven` | 0.75 on grass, 0 on any other cover | 0 to 1: how unevenly the cover grows of itself, in patches from a metre to tens of metres across. |
| `cell` | 0.5 | On a relief: how fine its mesh is, in metres. 0.05 or more. |
| `sink` | 0.04 | On a relief: how far a path is trodden below its verges, in metres. |

Inputs: `on`, `paths` and `marks` are all read for marks alike; the three
names are for whoever reads the scene. `relief` is a grid of heights to
lie on.

| Output | What it is | Goes to |
| --- | --- | --- |
| `geometry` | The land, with its cover and the layers over it. | An object. |
| `land` | What the ground worked out: its rectangle, what it is at every place, its heights. | `strew`, and `sward` and `herbs` of `@constructive-3d/plants`. |
| `grid` | Its heights as it ended with them, a path sunk into them. Level with no relief. | `drape`, for anything stood on it. |
| `mask` | The image it worked out: red earth, green path, blue leaves, alpha how well the cover grows (a half is as it is). | A scene or host that wants to read it. |

A ground with no marks and `uneven` 0 is its cover and no more.

## What leaves a mark

| Node | What it is | Settings |
| --- | --- | --- |
| `path` | A path along `points` (two or more, each `[x, z]` or `[x, y, z]`). It has no mesh: the ground it crosses draws it. | `width` (1.6); `kind` (`granite`), any pattern kind; `edge` (0.5): the strip its side wanders in, from 0 to the width; `verge` (1): how far beside it the ground is trodden and stones lie. |
| `groundMark` | One effect at a place, or along a line of places. No mesh. | `field` (`wear`); `points`; `radius` (1); `strength` (1), 0 to 1; `soft` (0.6), 0 to 1: how much of the radius it fades over. |
| A tree of `@constructive-3d/plants` | Leaves its marks by itself. | Connect the trees to the ground's `on`. |

| Field | Left by | What the ground makes of it |
| --- | --- | --- |
| `shade` | a tree, as far as its crown | Deeper green; in the deepest of it the grass gives out, in patches. |
| `litter` | a tree, a little wider than its crown | Fallen leaves, thick in drifts and one here and there beyond. |
| `roots` | a tree, close about its trunk | Bare earth. |
| `wear` | `groundMark` | Thin yellowed grass, worn through to earth toward the middle. |
| `surface` | `path` | The path's surface, its side wandering. |
| `spill` | `path`, a verge wider than its surface | Earth trodden in lengths, yellowed grass, stones out in the grass. |

- Marks are in the ground's own space. Place the ground and what stands
  on it together.
- Marks go with their geometry through `copy`, `merge` and `transform`.
- Where two marks of one field overlap there is more of it.
- A `groundMark` can leave any of the six fields, so a drift of leaves or
  a patch of shade needs no tree.

## Trees on it

A `stand` puts a tree at each of its points and carries every tree's
marks to where it stands.

```text
use @constructive-3d/patterns
use @constructive-3d/plants

add /geo/trees stand
set kind oak
set points [[-8, 0, 12], [9, 0, 4], [-2, 0, -15]]

add /geo/land ground
set width 60
set depth 60
connect /geo/trees/geometry /geo/land/on
add geo
name land
roughness 0.9
connect /geo/land/geometry /obj/land/geometry
add geo
name trees
connect /geo/trees/geometry /obj/trees/geometry

add /geo/leaves strew
set kind leaves
connect /geo/land/land /geo/leaves/land
add geo
name leaves
connect /geo/leaves/geometry /obj/leaves/geometry
```

## `strew`: small things lying on it

An image of gravel is flat. From a walker's height the eye expects a
stone to stand up from a path and a leaf to lie on the grass. `strew`
reads a ground's `land` and lays the things themselves where they belong.

| Kind | What it is | Where it lies |
| --- | --- | --- |
| `stones` | Stones, 3 cm, 30 to the square metre where thickest. | On a path: few down its middle, most along its edges; beside it wherever it has spilled. |
| `leaves` | Fallen leaves, 7.5 cm, 46 to the square metre where thickest. | Where leaves have fallen: thick in the drifts, one by one beyond; fewer on a path. |
| `twigs` | Short dead sticks, 24 cm, 2.6 to the square metre where thickest. | Where leaves lie thick, off the path. |

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | `stones` | `stones`, `leaves` or `twigs`. |
| `density`, `size` | the kind's own | How many to the square metre where thickest (0 to 2000), and how large one is in metres (to 2). |
| `seed` | 0 | Another laying of the same. |
| `far` | 24 | Drawn no further off than this, in metres. |
| `around`, `reach` | none, 0 | With `reach` above 0: only what is within `reach` of the place `around` (`[x, z]` or `[x, y, z]`). |
| `most` | 60000 | No more than this many, kept from all over the land. 1 to 400,000. |
| `sunk` | the kind's own | 0 to 1: how far a stone is in the ground, as a share of its height. No two are as far. 0.42 for `stones`. |
| `shade` | the kind's own | 0 to 1: how dark the ground is under each. 0.38 under a stone, 0.4 under a twig, none under a leaf. |
| `colors` | the kind's own | A list of colours, each `"#rrggbb"`. |

Input: `land`. Output: `geometry`.

## Other covers

`kind`, `bare`, `litter` and a path's `kind` each take any pattern kind,
so the same node is a dry yard with a gravel track:

```text
use @constructive-3d/patterns

add /geo/track path
set points [[0, 0, 20], [0, 0, -20]]
set kind gravel
set width 3
set verge 1.5

add /geo/yard ground
set kind grass
set params {"dry": 0.5}
set width 40
set depth 40
set uneven 0.4
set response 0.8
connect /geo/track/geometry /geo/yard/paths
add geo
name yard
roughness 0.9
connect /geo/yard/geometry /obj/yard/geometry
```

## What to know

- The grass itself, blade by blade, is `sward` of
  `@constructive-3d/plants`, which reads the same `land`: none on a path,
  thin through bare earth, pale and short where the cover grows poorly.
  See [the plants catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/plants/README.md#c3dsward).
- `@constructive-3d/threejs` draws the layers over the cover (earth, path,
  leaves). A renderer that does not know them draws the cover alone; the
  Blender exporter does so.
- Every picture and field:
  [the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#ground-that-answers).
  The rules:
  [the specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#ground-that-answers).
