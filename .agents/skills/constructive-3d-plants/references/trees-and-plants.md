# One plant: `plant`

`use @constructive-3d/plants`. A kind is a skeleton, stems and leaves over
a few numbers, and the seed varies it. A picture of every kind, at three
seeds and shorter, wider and younger:
[the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/plants/README.md#kinds).

```text
use @constructive-3d/plants

add /geo/oak plant
set kind oak
set seed 3
set height 12
set spread 14
set params {"uneven": 0.9, "open": 0.7, "bend": 0.1}
set realism fine
add geo
name oak
connect /geo/oak/geometry /obj/oak/geometry

add /geo/pine plant
set kind conifer
set seed 2
set height 14
set detail image
add geo
name pine
position 14 0 0
connect /geo/pine/geometry /obj/pine/geometry

add /geo/bush plant
set kind hydrangea
set seed 5
set detail image
add geo
name bush
position 6 0 5
connect /geo/bush/geometry /obj/bush/geometry
```

## Settings

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | | One of the nineteen kinds below. A plant must have a `kind` or a `definition`. |
| `seed` | 1 | Another plant of the same kind. The same kind, numbers and seed always give the same plant. |
| `height` | the kind's | How tall it stands. |
| `spread` | the kind's | How wide it reaches. |
| `age` | the kind's | How far it has grown: more steps of growth, and so more boughs, fronds, canes or blades. |
| `thickness` | the kind's | The radius of its trunk or stem at the ground. |
| `params` | | Any other number the kind has, as an object. Only `oak` has some: `uneven`, `open`, `bend`. |
| `detail` | | `mesh` builds every leaf. `image` draws each leaf on a short strip and the bark on the stem. |
| `realism` | `plain` | `fine` brings `tree`, `oak` and `citrus` into full leaf and draws bark as an image. |
| `definition` | | A plant written in the scene in place of a `kind`: see [your-own.md](your-own.md). |

Outputs: `geometry` (stems and leaves together), `stems` and `leaves`
apart, and the skeleton's `points` and `polylines`.

A plant with neither `kind` nor `definition`, and a `params` name the kind
lacks, are `invalid-plant` errors. A number outside its limits is held to
them and reports nothing.

## Kinds

Each number is as it comes, with its limits after it. Lengths are in scene
units, which are metres.

| Kind | What it is | `height` | `spread` | `age` | `thickness` |
| --- | --- | --- | --- | --- | --- |
| `tree` | A branching tree: a leader that carries on up, a pair of forking boughs at each step, in leaf to the tips. | 6 (0.5 to 40) | 4.5 (0.3 to 30) | 6 (2 to 7) | 0.2 (0.01 to 2) |
| `oak` | A broad crown on a short thick trunk that leans a little and stands on buttressed roots. | 8 (1 to 40) | 9 (1 to 40) | 6 (2 to 8) | 0.3 (0.02 to 3) |
| `conifer` | One straight leader with whorls of drooping boughs, shorter toward the top, in needles. | 8 (0.5 to 50) | 3 (0.2 to 20) | 9 (3 to 10) | 0.16 (0.01 to 2) |
| `palm` | A bare trunk with a crown of fronds, each a rib with leaflets down both sides. | 7 (0.4 to 30) | 4.5 (0.3 to 16) | 14 (4 to 16) | 0.16 (0.01 to 1) |
| `willow` | A weeping tree: boughs that reach out, then long thin withes that hang. | 8 (1 to 30) | 8 (0.5 to 30) | 5 (3 to 6) | 0.3 (0.02 to 2) |
| `blossom` | A tree in flower: blossom at every shoot and only a few young leaves. | 5 (0.5 to 20) | 5 (0.3 to 20) | 6 (2 to 7) | 0.16 (0.01 to 1.5) |
| `citrus` | A fruit tree: a short trunk, a round leafy head, and fruit hanging in it. | 3 (0.3 to 10) | 2.6 (0.2 to 10) | 5 (2 to 6) | 0.09 (0.008 to 0.8) |
| `bamboo` | A clump of jointed canes, bare below and leafy above, that lean a little. | 5 (0.3 to 20) | 1.8 (0.1 to 8) | 5 (1 to 6) | 0.035 (0.003 to 0.15) |
| `shrub` | Several stems from the ground, forking low, leafy all the way up. | 1.4 (0.1 to 6) | 1.6 (0.1 to 8) | 4 (1 to 6) | 0.03 (0.003 to 0.4) |
| `boxwood` | A small-leaved evergreen kept as a tight ball, dense to the ground. | 0.9 (0.1 to 4) | 1 (0.1 to 5) | 4 (2 to 5) | 0.02 (0.003 to 0.2) |
| `hydrangea` | A rounded shrub of big toothed leaves, a ball of small flowers at the end of every stem. | 1.2 (0.15 to 3) | 1.5 (0.15 to 4) | 3 (1 to 4) | 0.016 (0.003 to 0.1) |
| `rose` | Arching canes in leaf from the ground, a full flower at the end of each. | 1.1 (0.15 to 3) | 1.1 (0.15 to 4) | 3 (1 to 5) | 0.012 (0.002 to 0.08) |
| `lavender` | A grey-green mound of narrow leaves, a violet flower spike on every stalk. | 0.6 (0.08 to 1.5) | 0.7 (0.08 to 2) | 21 (6 to 40) | 0.005 (0.001 to 0.03) |
| `tropical` | Long stalks from the ground, each holding one big split leaf. | 1.4 (0.1 to 5) | 1.6 (0.1 to 6) | 8 (3 to 12) | 0.014 (0.002 to 0.1) |
| `fern` | Fronds from one crown that arch over, leaflets down both sides. | 0.7 (0.08 to 3) | 1.3 (0.1 to 5) | 11 (4 to 16) | 0.006 (0.001 to 0.04) |
| `agave` | A rosette of thick, stiff, blue-grey blades from the ground. | 0.8 (0.08 to 3) | 1.3 (0.1 to 5) | 26 (8 to 40) | 0.14 (0.01 to 0.6) |
| `fountain` | Fountain grass: a tall tuft of fine blades that arch over, with soft buff plumes above it. | 1.1 (0.1 to 3) | 1.2 (0.1 to 4) | 36 (9 to 45) | 0.009 (0.002 to 0.05) |
| `grass` | A tuft of blades from one point, each arching over. | 0.45 (0.03 to 3) | 0.5 (0.03 to 3) | 30 (6 to 45) | 0.012 (0.002 to 0.08) |
| `flower` | A flowering herb: a few leafy stalks, each ending in a flower. | 0.7 (0.05 to 3) | 0.5 (0.04 to 2) | 4 (1 to 9) | 0.008 (0.001 to 0.06) |

`oak` has three more numbers, set through `params`:

| Number | As it comes | Limits | What it changes |
| --- | --- | --- | --- |
| `uneven` | 0.7 | 0 to 1 | How far from round its crown is: further out on one side, lower on one side, leaning as it rises. 0 is the shape itself. |
| `open` | 0.55 | 0 to 0.8 | How much of its crown is gaps between its boughs. 0 is foliage all through. |
| `bend` | 0.05 | 0 to 0.5 | How far its trunk leans and swings on the way up, as a share of its height. 0 is straight. |

## Choosing a kind

| Want | Kind | Notes |
| --- | --- | --- |
| A tree to stand under or near | `oak` | Its crown is grown by its twigs competing for space, so no two are alike and none is a ball. The heaviest kind. |
| A street tree, a garden tree | `tree` | What the streets catalogue stands in a street's pits, at `height 7`. |
| A tree in needles | `conifer` | Narrow as it comes, and up to 50 tall. |
| A palm | `palm` | A bare trunk and a crown of fronds. |
| A weeping tree | `willow` | Withes that hang under their own weight. |
| A tree in flower, a fruit tree | `blossom`, `citrus` | |
| Canes | `bamboo` | Bare below and leafy above. |
| A bush on its own | `boxwood`, `lavender`, `hydrangea`, `rose`, `fern`, `agave`, `fountain`, `shrub` | Many of one are a `copy` with `instances on`; a bed of them is a `plantBed`. |
| Low planting | `flower`, `grass`, `tropical` | For ground that is all grass use `lawn` or `sward`. |

What each weighs in triangles is in
[placing.md](placing.md#what-each-kind-weighs).

## Changing one

1. **`seed`** first: another plant of the same kind and size.
2. **`height` and `spread`** together. The plant is stretched to stand that
   tall and that wide, so one changed alone changes its proportions: the
   catalogue's "shorter" and "wider" pictures are that.
3. **`thickness`** with them, for a trunk that suits the tree.
4. **`age`** only for a younger or older plant. Fewer steps are fewer
   boughs. The catalogue's "younger" picture of each kind shows it.
5. **`params`** on an oak. `open` 0 is a crown of foliage all through;
   toward 0.8 it is bare boughs going out to foliage in masses, with gaps.

## `detail` and `realism`

- `detail image` draws every leaf from an image and, where the kind has
  bark, the bark as well. All leaves of one sort share one image. It cuts a
  tree's leaf triangles by about six times.
- `realism fine` changes what three kinds are built of. `tree`, `oak` and
  `citrus` come into full leaf: sprays of small leaves, several to a shoot,
  each spray one image, for fewer triangles than their plain leaves. A spray
  is an image whatever `detail` says.
- At `realism fine` bark is drawn as an image 512 across unless `detail`
  says otherwise.
- At `fine` a renderer that knows it also draws leaves that move and let
  light through. It shows in the Constructive3D viewer and `render`.
- A tree's geometry carries marks for its shade, its fallen leaves and the
  bare earth at its roots, for a `ground` to read. Low plants leave none.
  See [placing.md](placing.md#over-ground).
