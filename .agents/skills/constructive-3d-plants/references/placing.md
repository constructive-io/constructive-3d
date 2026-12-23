# Many plants: `stand`, `copy`, and what each kind weighs

`use @constructive-3d/plants`. A plant is made once and drawn at many
places. Which node does it decides whether the trees look alike.

| Want | Use |
| --- | --- |
| Trees of one kind, no two alike | `stand` |
| One bush, tuft or small plant at many points | `copy` with `instances on` |
| A different plant at each point, from that point's data | `copy` with `type plant` and `bind` ([Copying with point data](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-procedural-assets/references/stamping.md)) |
| Two or three plants set by hand | a `plant` node and a `seed` each |

## `stand`: one kind of tree, no two alike

A tree copied to several places is seen at once for what it is: the same
bough at the same angle on each. A stand grows a few trees of the kind,
each from its own seed and of its own size, and stands one at every point:
never the one its neighbour in the list is, turned its own way, and a
little larger or smaller again. What is stored is the few trees grown.

```text
use @constructive-3d/plants

add /geo/trees stand
set kind oak
set points [[-13, 0, -2], [-3, 0, 3], [8, 0, -1], [19, 0, 4], [-9, 0, -19], [5, 0, -22], [17, 0, -17]]
set props {"height": 12, "params": {"open": 0.7}}
set realism fine
add geo
name trees
connect /geo/trees/geometry /obj/trees/geometry
```

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | `oak` | Any kind of plant. |
| `sorts` | 5 | How many different trees are grown, from 1 to 12, and no more than there are places. Each is drawn at every place one of it stands. |
| `vary` | 0.25 | How much the trees differ in size, as a share, from 0 to 0.6: larger or smaller together, and taller or broader by a third as much. The trunk follows. |
| `seed` | 1 | Another stand. |
| `points` | | Where they stand: a list of `[x, z]` or `[x, y, z]`, at most 2000. As an input, the `points` another node gives. |
| `props` | | Settings for every tree, as on `plant`: `{ "height": 12, "params": { "open": 0.7 } }`. Sizes vary about these. |
| `detail` | | `mesh` or `image`, for every tree. |
| `realism` | `plain` | `fine` for every tree. |

It gives `geometry` and `points` (each `{ "position", "kind" }`). Its
geometry carries every tree's ground marks, moved to where the tree stands.

## Along a street

A `street` gives `trees`: a place for a tree in every pit. Connect it to a
stand's `points`.

```text
use @constructive-3d/streets
use @constructive-3d/plants

add /geo/street street
set kind residential
set realism fine
add geo
name street
connect /geo/street/geometry /obj/street/geometry

add /geo/trees stand
set kind tree
set sorts 4
set vary 0.15
set props {"height": 7}
set realism fine
connect /geo/street/trees /geo/trees/points
add geo
name trees
connect /geo/trees/geometry /obj/trees/geometry
```

- A street's `trees` setting is how far apart its pits are. 0 is none.
- A `city` gives `trees` the same way.
- `props` sizes the trees to the street. Keep `height` and `spread`
  together ([trees-and-plants.md](trees-and-plants.md#changing-one)).
- The streets catalogue draws one tree at every pit with `copy`
  ([its Trees section](https://github.com/constructive-io/constructive-3d/blob/main/docs/streets/README.md#trees)).
  That stores one tree in place of `sorts`, and every tree in the street is
  then the same tree, turned the same way. Use it only where the trees are
  not seen side by side.

## Over ground

Stand trees on the ground's own heights, and let the ground read them.
`scatter` gives places in groups on a `relief`; `drape` puts a list of your
own places on it. `relief`, `scatter` and `ground` are from
`@constructive-3d/patterns`.

```text
use @constructive-3d/patterns
use @constructive-3d/plants

add /geo/hills relief
set width 120
set depth 120
add /geo/places scatter
set count 16
set width 100
set depth 100
set apart 7
set seed 2
connect /geo/hills/grid /geo/places/relief

add /geo/trees stand
set kind oak
set realism fine
connect /geo/places/points /geo/trees/points
add geo
name trees
connect /geo/trees/geometry /obj/trees/geometry

add /geo/land ground
set width 120
set depth 120
connect /geo/hills/grid /geo/land/relief
connect /geo/trees/geometry /geo/land/on
add geo
name land
connect /geo/land/geometry /obj/land/geometry
```

- `connect /geo/trees/geometry /geo/land/on` is what gives each tree its
  shade, its fallen leaves and the bare earth among its roots. The marks go
  with a tree through `stand`, `copy`, `merge` and `transform`.
- Marks are in the ground's own space: place the ground and what stands on
  it together.
- `scatter` takes `count`, `width`, `depth`, `seed`, `apart` (no two nearer
  than this), `clear` (none this near the middle), `gather` (0: anywhere,
  1: only in groups) and `group` (how far across a group is).
- For your own places: `add /geo/places drape`, `set points [[x, 0, z], …]`,
  `connect /geo/hills/grid /geo/places/heightfield`.
- Low plants leave no marks.

## `copy`: one plant drawn at many points

`copy` with `instances on` stores the plant once and draws it at every
point. It is right for bushes and small plants, and for anything whose
copies are not compared: a planter's `points`, a row of boxwood.

```text
use @constructive-3d/plants

add /geo/bush plant
set kind boxwood
set detail image
add /geo/bushes copy
set orient none
set instances on
set points [[-3, 0, 0], [-1, 0, 0], [1, 0, 0], [3, 0, 0]]
connect /geo/bush/geometry /geo/bushes/geometry
add geo
name bushes
connect /geo/bushes/geometry /obj/bushes/geometry
```

- `orient none` ignores a point's directions: each copy is moved to its
  point and not turned. The streets catalogue sets it for trees.
- Points are a list, or another node's `points` connected to the copy's
  `points`: a street's `trees`, a `planter`'s `points` (places on its
  soil), a `scatter`.
- With `instances on` the geometry must be a mesh or a merge of meshes. A
  `plant` is. A `stand`, `lawn`, `hedge` or `plantBed` is not: it is drawn
  at many places already, and the copy reports `invalid-copy`.

**A plant made afresh at each point.** With a `type`, `copy` takes no
geometry. It makes a `plant` for each point, with settings from the point's
own data.

```text
add /geo/bushes copy
set type plant
set props {"kind": "boxwood", "detail": "image"}
set bind {"seed": "index"}
set instances on
set points [[0, 0, 0], [2, 0, 0], [4, 0, 0]]
add geo
name bushes
connect /geo/bushes/geometry /obj/bushes/geometry
```

`props` are the settings every plant shares. `bind` takes a setting from a
field of the point or from its `attributes`; `index` is the point's place
in the list. Points that give the same values share one plant, and every
different value is a plant grown and stored. For trees `stand` does this
with a few sorts.

## By hand

For two or three plants, give each a node and a seed, and place its object.

```text
use @constructive-3d/plants

add /geo/palm-a plant
set kind palm
set seed 1
set detail image
add geo
name palm-a
position -4 0 0
connect /geo/palm-a/geometry /obj/palm-a/geometry

add /geo/palm-b plant
set kind palm
set seed 2
set height 8.5
set detail image
add geo
name palm-b
position 4 0 1
rotate 70 0 1 0
connect /geo/palm-b/geometry /obj/palm-b/geometry
```

One node connected to several objects is the same plant at each: shared,
not grown again.

## What each kind weighs

Triangles for seed 1, as it comes (`plain`). With `detail image` each leaf
is a short strip with the leaf drawn on it, and bark is drawn on the stem.

| Kind | `detail mesh` | `detail image` |
| --- | ---: | ---: |
| `tree` | 91,360 | 17,850 |
| `oak` | 138,835 | 115,201 |
| `conifer` | 25,592 | 16,768 |
| `palm` | 11,548 | 6,908 |
| `shrub` | 10,175 | 5,575 |
| `willow` | 38,756 | 25,788 |
| `blossom` | 111,181 | 105,223 |
| `citrus` | 36,878 | 20,510 |
| `flower` | 4,536 | 4,136 |
| `grass` | 1,440 | 720 |
| `tropical` | 3,392 | 480 |
| `bamboo` | 10,670 | 6,710 |
| `boxwood` | 17,046 | 9,198 |
| `lavender` | 12,018 | 7,098 |
| `hydrangea` | 19,428 | 10,884 |
| `fern` | 4,504 | 2,816 |
| `agave` | 1,728 | 432 |
| `rose` | 12,740 | 11,660 |
| `fountain` | 1,692 | 924 |

- A `copy` with `instances on` stores one plant. A `stand` stores `sorts`
  of them. Both draw one at every point.
- `oak` and `blossom` are the heavy kinds, and `detail image` saves little
  on either. Lower `sorts` before standing many of them.
- At `realism fine`, `tree`, `oak` and `citrus` are built of sprays, for
  fewer triangles than their plain leaves.

## Distance

| Node | Setting | As it comes |
| --- | --- | --- |
| `plant`, `stand` | none: the same mesh at any distance | |
| `lawn` | `far`: beyond it only the ground | 60 |
| `hedge` | `far`: beyond it only its body | 40 |
| `plantBed` | `far`: beyond it only soil and edging | 0, the plants always |
| `sward` | `near`, `middle`, `far`: a third of the blades, a ninth, none | 9, 22, 45 |
| `herbs` | `far`: not drawn beyond it | 30 |

Leaves drawn from images keep a far tree's cover in `@constructive-3d/threejs`,
and the shade under it is as thick as the tree.
