# Parts: `leaf`, `flower`, `fruit`

`use @constructive-3d/plants`. Each part is a node of its own, and a plant
puts one at every mark of its skeleton. Use a part alone for a close study,
or name one in a plant of your own ([your-own.md](your-own.md)). Sizes are
in scene units. Pictures of each:
[the catalogue's Parts](https://github.com/constructive-io/constructive-3d/blob/main/docs/plants/README.md#parts).

```text
use @constructive-3d/plants

add /geo/leaf leaf
set shape ovate
set length 0.12
set width 0.06
set teeth 14
set veins 7
set arch 8
set detail image
set color "#3f7a34"
set tipColor "#6f9a3c"
add geo
name leaf
connect /geo/leaf/geometry /obj/leaf/geometry

add /geo/bloom flower
set petals 8
set layers 2
set width 0.03
set color "#e9c9d8"
set tipColor "#c9698a"
set centerColor "#d9a441"
add geo
name bloom
position 0.3 0 0
connect /geo/bloom/geometry /obj/bloom/geometry

add /geo/lemon fruit
set length 1.7
set color "#e9d23a"
set tipColor "#9aa83a"
add geo
name lemon
position 0.6 0 0
connect /geo/lemon/geometry /obj/lemon/geometry
```

## `leaf`

One leaf: a blade of a given shape along a midrib. It grows from the origin
along +x, lies across z, and bends toward −y. As a mesh the blade is built;
with `detail image` it is a short strip with the leaf drawn on it.

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `length`, `width` | 1, 0.25 | Its size. |
| `shape` | `lance` | `strap`, `sword`, `lance`, `ovate`, `heart`, `round`, `needle`, `spoon`. `taper` gives the outline by `baseTaper` and `tipTaper` instead. |
| `baseTaper`, `tipTaper` | 0.6, 1 | With `shape taper`. Equal values put the widest point in the middle; a larger `baseTaper` moves it toward the tip. |
| `arch` | 30 | How far it bends over by its tip, in degrees. |
| `twist` | 0 | How far it turns about its midrib, in degrees. |
| `fold` | 0.2 | Lifts the edges into a V. 0 is flat. |
| `stalk` | 0 | A bare stalk before the blade. |
| `segments` | 5 | How many pieces the blade is built of along its length. |
| `lobes`, `lobeDepth` | 0, 0.5 | Slits cut into each edge, and how far toward the midrib, for a split leaf. |
| `wave` | 0 | Ruffles the edges. |
| `veins` | 0 | Side veins on each side. |
| `venation` | `pinnate` | How the veins run: `pinnate`, `palmate`, `parallel`, `open`, `none`. |
| `teeth`, `toothDepth` | 0, 0.15 | Saw teeth cut into each edge, and how deep. |
| `holes` | 0 | 0 to 1: holes midway between the main veins. |
| `shade` | 1 | Multiplies every colour. |
| `detail` | `mesh` | `mesh` or `image`. |
| `resolution` | 128 | The image's width in pixels; it is twice as long. |
| `spray`, `sprayLength` | 0, 2.2 | `spray` 2 to 24 draws a twig with up to that many leaves as one image, on a strip `sprayLength` leaf lengths long. A spray is an image whatever `detail` says. |
| `seed` | 0 | Scatters the fine veins, and how each leaf of a spray lies. |
| Colours | | `color` runs to `tipColor` along the leaf. `edgeColor` tints the edges, `ribColor` the midrib and veins, `veinColor` the veins alone, `twigColor` a spray's twig. |

- A tree in leaf is tens of thousands of leaves. A spray carries a handful
  for the cost of one, and each of its leaves takes the light its own way.
- Leaves with the same numbers share one image.
- With no `veinColor` or `ribColor`, the veins of a drawn leaf are a little
  paler than the blade: at any distance a leaf is its colour, not its veins.

## `flower`

One flower at the end of a stem that runs along +x: petals in one or more
rings round a centre. A petal is a leaf, so `shape`, `fold` and the colours
mean what they do there.

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `petals` | 5 | Petals in each ring. |
| `layers` | 1 | Rings. |
| `length`, `width` | 0.1, 0.05 | A petal's size. |
| `open` | 65 | How far the petals lean away from the stem's line, in degrees. 90 is flat. |
| `curl` | 25 | Bends them back. |
| `center` | 0.02 | The radius of the centre. |
| `fold`, `shade` | 0.15, 1 | As on a leaf. |
| `shape` | `spoon` | A leaf shape by name. |
| Colours | | `color`, `tipColor`, `edgeColor`, `centerColor`. |

## `fruit`

One fruit hanging from the origin toward −y on a stalk: round, or longer
than it is wide.

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `size` | 0.08 | How far across. |
| `length` | 1 | How many times as long as it is wide. |
| `stalk` | 0.02 | The stalk's length. |
| `sides` | 8 | Sides round it, 4 to 32. |
| `shade` | 1 | Multiplies its colours. |
| Colours | | `color` runs to `tipColor` at its lower end. |
