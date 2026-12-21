# Planting that covers ground: `lawn`, `hedge`, `plantBed`

`use @constructive-3d/plants`. A lawn, a hedge and a bed are each one node.
What repeats in them (a tuft of grass, a spray of leaves, a plant) is made
a few times and drawn at every place it stands, so a lawn of a hundred
thousand triangles is stored as a few hundred. From further off than `far`
only the ground or the body under it is drawn. Pictures of every kind:
[the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/plants/README.md#planting-that-covers-ground).

A garden: a lawn, a hedge round three sides of it, a bed and a tree.

```text
use @constructive-3d/plants

add /geo/lawn lawn
set kind lawn
set width 12
set depth 8
add geo
name lawn
connect /geo/lawn/geometry /obj/lawn/geometry

add /geo/hedge hedge
set kind box
set path [[-6.4, 4.2], [-6.4, -4.4], [6.4, -4.4], [6.4, 4.2]]
add geo
name hedge
connect /geo/hedge/geometry /obj/hedge/geometry

add /geo/roses plantBed
set kind roses
set outline [[3.2, 0.2], [5.6, 0.2], [5.6, 3.4], [4.4, 3.8], [3.2, 3]]
add geo
name roses
connect /geo/roses/geometry /obj/roses/geometry

add /geo/tree plant
set kind blossom
set height 4.5
set detail image
add geo
name tree
position -3.6 0 0.6
connect /geo/tree/geometry /obj/tree/geometry
```

## Rules for all three

- Set `kind` first. A number or colour left alone is the kind's own. The
  tables below give each kind's numbers; its colours are in the catalogue.
- A lawn and a bed cover `width` by `depth` about the origin, or the ground
  inside `outline`: 3 to 256 corners `[x, z]`, either way round, that must
  not cross. A hedge runs `length` along x, or through `path`.
- Places are `[x, z]`, on the node's own ground. Move the whole with the
  object's `position`.
- Do not put one through `copy` with `instances on`. It is drawn that way
  already, and the copy reports `invalid-copy`.
- A setting out of its range, a kind there is none of, or an outline or
  path that is not a list of places is an `invalid-planting` error that
  names the node and the setting. `check` does not find it; evaluating the
  scene does.
- For grass that follows paths, bare earth and hills, use `sward` on a
  `ground`: [sward-and-herbs.md](sward-and-herbs.md).

## `lawn`

Ground under grass. The ground is one sheet, a little above y = 0 so that
it can lie on other ground. The grass is four tufts, each drawn at
thousands of places. A lawn that would be more than 60,000 tufts is thinned
to that many.

| Kind | What it is | It sets |
| --- | --- | --- |
| `lawn` | A mown lawn: short, even grass, cut in stripes that lie one way and then the other. | `height` 0.06, `density` 36, `blades` 5, `stripes` 0.9, `flowers` 0 |
| `rough` | Rough grass: left to grow a hand high, uneven, a little paler at the tips. | `height` 0.16, `density` 26, `blades` 7, `stripes` 0, `flowers` 0 |
| `meadow` | Long grass that leans, with flowers standing in it. | `height` 0.42, `density` 14, `blades` 9, `stripes` 0, `flowers` 1.6 |
| `dry` | The gold of a hillside late in summer, thin and tall over pale ground. | `height` 0.3, `density` 12, `blades` 7, `stripes` 0, `flowers` 0 |
| `clover` | A clover lawn: low and dense, a deeper green, dotted with white flowers. | `height` 0.05, `density` 40, `blades` 6, `stripes` 0, `flowers` 5 |

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | `lawn` | `lawn`, `rough`, `meadow`, `dry`, `clover`. |
| `width` | 10 | How wide the ground is, along x, about the origin. |
| `depth` | 10 | How deep, along z. |
| `outline` | | A list of corners, each `[x, z]`: ground of any shape, in place of `width` and `depth`. |
| `height` | the kind's | How tall the grass stands. |
| `density` | the kind's | Tufts to a square unit of ground. 0: bare ground. |
| `blades` | the kind's | Blades in a tuft. |
| `stripes` | the kind's | The width of each mown stripe, on a rectangle. 0: none. |
| `flowers` | the kind's | Flowers to a square unit. 0: none. |
| `far` | 60 | From further off than this only the ground is drawn. 0: the grass always. |
| `seed` | 0 | Another scattering. |
| `color`, `tipColor`, `ground`, `flowerColor` | the kind's | Colours, such as `"#3f7a2c"`. |

```text
add /geo/field lawn
set kind meadow
set outline [[-9, -6], [8, -7], [11, 2], [3, 8], [-8, 5]]
set height 0.5
set flowers 3
set flowerColor "#f2d640"
set far 80
set seed 4
add geo
name field
connect /geo/field/geometry /obj/field/geometry
```

## `hedge`

A hedge along a path. Its body is one mesh standing on y = 0 that swells
and dips. Its leaves are three sprays, each drawn all over it.

| Kind | What it is | It sets |
| --- | --- | --- |
| `box` | A clipped box hedge: square shoulders and a flat top, dense and dark. | `height` 1.1, `width` 0.6, `round` 0.15, `bumps` 0.03, `leaf` 0.045, `leaves` 90 |
| `low` | A low edging hedge, knee high, to run round a bed or along a path. | `height` 0.4, `width` 0.35, `round` 0.4, `bumps` 0.04, `leaf` 0.035, `leaves` 110 |
| `round` | Clipped to a rounded top, a little wider at its foot. | `height` 1.3, `width` 0.9, `round` 1, `bumps` 0.05, `leaf` 0.05, `leaves` 80 |
| `tall` | A screen hedge, above head height, to close a garden from the street. | `height` 2.2, `width` 0.8, `round` 0.25, `bumps` 0.05, `leaf` 0.06, `leaves` 60 |
| `loose` | Unclipped: shrubs grown into each other, swelling and dipping along its length. | `height` 1.5, `width` 1.2, `round` 0.8, `bumps` 0.22, `leaf` 0.07, `leaves` 55 |

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | `box` | `box`, `low`, `round`, `tall`, `loose`. |
| `length` | 6 | How long it is, along x, about the origin. |
| `path` | | A list of 2 to 512 places, each `[x, z]`, in place of `length`. The hedge runs through them and keeps its width round corners. A path that ends where it began is a ring. |
| `height` | the kind's | How tall. |
| `width` | the kind's | How wide. |
| `round` | the kind's | How far its top edges are rounded off, from 0 (square) to 1. |
| `bumps` | the kind's | How far its surface swells and dips, as a share of its width. |
| `leaf` | the kind's | How long each leaf is. |
| `leaves` | the kind's | Sprays of leaves to a square unit of its surface. 0: none. |
| `far` | 40 | From further off than this only its body is drawn. 0: its leaves always. |
| `seed` | 0 | Another shape and scattering. |
| `color`, `tipColor` | the kind's | Colours, such as `"#3f7a2c"`. |

```text
add /geo/ring hedge
set kind low
set path [[-3, -2], [3, -2], [3, 2], [-3, 2], [-3, -2]]
set height 0.5
set round 0.6
set seed 2
add geo
name ring
connect /geo/ring/geometry /obj/ring/geometry
```

## `plantBed`

A planted bed: soil, an edging, and plants. Each kind of plant is grown a
few times over and each is drawn wherever one stands.

| Kind | What it is | It sets |
| --- | --- | --- |
| `border` | A garden border: lavender with balls of boxwood among it, in dark mulch behind a stone edge. | plants `lavender` ×3, `boxwood`; `spacing` 0.75, `edge` 0.1 |
| `roses` | A rose bed: bushes in rows of bare soil, edged in brick. | plants `rose`; `spacing` 1, `edge` 0.1 |
| `shade` | A shady bed: ferns under hydrangeas, in leaf mould. | plants `fern` ×2, `hydrangea`; `spacing` 1, `edge` 0 |
| `dry` | A dry garden: agaves and fountain grass standing apart in gravel, behind a steel edge. | plants `agave`, `fountain`; `spacing` 1.2, `edge` 0.06 |
| `flowers` | A flower bed: flowers close together with tufts of grass between, in dark soil. | plants `flower` ×3, `grass`; `spacing` 0.5, `edge` 0.08 |

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | `border` | `border`, `roses`, `shade`, `dry`, `flowers`. |
| `width` | 4 | How wide the bed is, along x, about the origin. |
| `depth` | 1.5 | How deep, along z. |
| `outline` | | A list of corners, each `[x, z]`: a bed of any shape, in place of `width` and `depth`. |
| `spacing` | the kind's | How far apart its plants stand. |
| `edge` | the kind's | How high the edging round it stands. 0: none. |
| `sorts` | 2 | How many different plants of each kind are grown, from 1 to 8. Each is drawn at every place one of it stands. |
| `plants` | the kind's | A list, in place of the kind's own. Each is a kind of plant by name, or `{ "kind", "share", "props" }`: `share` (1) is how much of the bed is its, and `props` are settings for its `plant`. |
| `detail` | | `mesh` or `image`, for every plant in it. |
| `far` | 0 | From further off than this only the soil and edging are drawn. 0: the plants always. |
| `seed` | 0 | Another planting. |
| `soil`, `edgeColor` | the kind's | Colours, such as `"#3f7a2c"`. |

Besides `geometry` a bed gives `points`: where each plant is, and its kind.
A bed of more than 5,000 plants is an error.

```text
add /geo/bed plantBed
set kind dry
set width 6
set depth 2
set plants ["agave", {"kind": "lavender", "share": 2, "props": {"height": 0.5}}]
set sorts 3
set detail image
set far 50
add geo
name bed
connect /geo/bed/geometry /obj/bed/geometry
```

## What they weigh

Triangles for the kind as the catalogue pictures it (a lawn 3 by 3, a hedge
3 long, a bed 3 by 2). Stored is what is kept; drawn is what the picture
costs.

| Node | Stored | Drawn |
| --- | --- | --- |
| `lawn` | 128 to 246 | 4,622 (`dry`) to 13,656 (`clover`) |
| `hedge` | 206 to 380 | 6,108 (`low`) to 15,178 (`tall`) |
| `plantBed` | 5,174 (`dry`) to 58,154 (`border`) | 5,174 (`dry`) to 118,244 (`border`) |

A bed is by far the heaviest for its size. Give a bed that is not looked at
closely `detail image` and a `far`: as it comes its `far` is 0, so its
plants are drawn at any distance.
