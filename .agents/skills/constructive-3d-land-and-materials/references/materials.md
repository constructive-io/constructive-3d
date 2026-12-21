# Materials: `surfacePattern`

A pattern is a texture written as expressions and baked to images: its
colours, its relief and its roughness. The same kind, seed and resolution
give the same images on every machine and in every renderer.

## Put one on an object

Connect a box or a mesh to the node. It comes out wearing the pattern at
its true size on every face, with courses running level round a corner.

```text
use @constructive-3d/patterns

add /geo/wall box
set width 8
set height 3
set depth 0.3
add /geo/brick surfacePattern
set kind brick
set seed 7
set params {"across": 3, "courses": 10, "mortar": 0.025}
set colors {"dark": "#7d745f", "brick": "#a39a80", "light": "#c2b99c", "mortar": "#5a564c"}
connect /geo/wall/geometry /geo/brick/geometry
add geo
name wall
roughness 0.9
connect /geo/brick/geometry /obj/wall/geometry
```

It goes on a mesh, a box, or a `merge`, `transform`, instances or levels
of detail of those. Anything else is an error that names it. A mesh keeps
its own colours, which tint the pattern.

With nothing connected, the node makes a piece of surface itself: a
floor, a path, a panel.

```text
use @constructive-3d/patterns

add /geo/lawn surfacePattern
set kind grass
set width 12
set depth 8
set ragged 0.4
set seed 3
add geo
name lawn
position 0 0.01 0
roughness 0.9
connect /geo/lawn/geometry /obj/lawn/geometry

add /geo/panel surfacePattern
set kind siding
set width 4
set depth 2.6
set lie upright
add geo
name panel
position 0 0 -4
roughness 0.8
connect /geo/panel/geometry /obj/panel/geometry
```

## Settings

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | | A pattern by name, from the table below. |
| `definition` | | A pattern written in the scene, used instead of `kind`. See [your-own.md](your-own.md). |
| `params`, `colors` | | Objects that change the kind's numbers and colours by name. |
| `seed` | 0 | A whole number: another of the same pattern. |
| `size` | the kind's own | How far one tile reaches, in metres. |
| `resolution` | 128 | Pixels across one tile: a whole number from 4 to 1024. |
| `tiles` | 0 | How many tiles the image holds each way, no two alike. 0 is as many as the surface is across, up to 8, and no more than keeps the image to 1024 pixels. 1 is one tile, repeated. |
| `width`, `depth` | 2, 2 | With nothing connected: the size of the piece the node makes. |
| `lie` | `flat` | With nothing connected: `flat` on the ground about the origin, or `upright`, standing on it and facing +z. |
| `ragged` | 0 | For a flat piece: how far in from its outline its edge wanders, in metres, up to half the lesser of `width` and `depth`. Its corners are rounded by as much, and each `seed` gives a different edge. Lay the piece a little above the ground it lies on. |
| `time` | 0 | `@t`, for a pattern that changes. |
| `realism` | `plain` | `fine` lets a renderer lay the detail of a real surface over it. See below. |

Input: `geometry` (optional). Outputs: `geometry`, and the images alone
as `image`, `normal` and `roughness`. Connect `geometry` to an object: it
carries the images.

## Kinds

Every kind has a picture, its numbers with their ranges, its colours and
its whole definition in
[the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#kinds).
A tile is in metres. Numbers go in `params`, colours in `colors`.

| Kind | What it is | Tile | Numbers | Colours |
| --- | --- | ---: | --- | --- |
| **Walls** | | | | |
| `brick` | A brick wall in running bond, no two bricks one shade, joints set back. | 1.2 | `across`, `courses`, `mortar`, `vary` | `dark`, `brick`, `light`, `mortar` |
| `concrete` | Poured concrete: soft blotches, fine speckle, a few pinholes. | 2 | `blotch` | `dark`, `light` |
| `plaster` | A rendered wall, one colour, thrown on rough. | 1.5 | `rough` | `shade`, `wall` |
| `siding` | Painted weatherboard, each board shading the one below. | 1.2 | `boards`, `wear` | `shade`, `paint`, `light` |
| `tiles` | Square tiles in two colours, with grout and a slight shine. | 1.2 | `count`, `grout` | `one`, `two`, `grout` |
| **Paving and roads** | | | | |
| `stone` | Flagstones of several greys, large and small, weathered in patches. | 2 | `stones`, `joint`, `vary` | `dark`, `stone`, `light`, `joint` |
| `cobbles` | Setts: small squared stones in rows, worn smooth on top, sand in the joints. | 2.4 | `across`, `rows`, `vary` | `dark`, `stone`, `light`, `sand` |
| `asphalt` | Road surface: near black, small stones, worn paler in patches. | 2 | `wear` | `tar`, `stone`, `worn` |
| `granite` | A rolled path of decomposed granite: tan grit with coarser pieces in it. | 1.2 | `loose`, `pieces` | `damp`, `fines`, `pale`, `stone`, `quartz`, `rust` |
| `gravel` | Loose gravel: small stones of greys and browns, dark in the gaps. | 1 | `stones` | `gap`, `stone`, `light`, `warm` |
| **Ground** | | | | |
| `grass` | A mown lawn from standing height. `dry` takes it from watered to straw. | 3 | `patchy`, `dry` | `dark`, `grass`, `light`, `sere`, `straw`, `pale` |
| `earth` | The floor of a wood: dark soil with last year's leaves on it. | 2 | `leaves` | `soil`, `loam`, `brown`, `leaf`, `ochre` |
| `litter` | Fallen leaves lying thick, with dark earth in the gaps. | 1.6 | `cover` | `soil`, `old`, `brown`, `leaf`, `ochre` |
| `sand` | Sand blown into ripples. `rippled` 0 is trodden or washed smooth. | 3 | `ripples`, `rippled` | `hollow`, `sand`, `crest` |
| **Rock and stone** | | | | |
| `rock` | A rock face split by cracks into blocks, with lichen in patches. | 3 | `blocks`, `growth` | `dark`, `rock`, `light`, `lichen` |
| `marble` | Polished marble: pale, with dark veins that wander and fork. No relief. | 2 | `veins`, `wander` | `vein`, `cloud`, `marble` |
| **Wood** | | | | |
| `wood` | Boards side by side, each its own tone, grain along it. | 1.2 | `boards`, `grain` | `dark`, `wood`, `light`, `gap` |
| `bark` | The bark of a tree: ridges up the trunk with deep furrows between. | 0.8 | `ridges` | `furrow`, `bark`, `light` |
| **Roofs** | | | | |
| `shingles` | Rows of tabs overlapping the row below. | 1.2 | `across`, `rows`, `vary` | `dark`, `shingle`, `light`, `gap` |
| **Metal** | | | | |
| `rust` | Painted steel going to rust in rough patches. | 1.5 | `eaten` | `paint`, `edge`, `rust`, `pit` |
| **Cloth** | | | | |
| `fabric` | Woven cloth: threads over and under, two colours. | 0.3 | `threads` | `warp`, `weft`, `shade` |
| **Plain** | | | | |
| `checker` | Squares of two colours. The one to start a new pattern from. No relief. | 1 | `count` | `one`, `two` |

Each kind's page in the catalogue has an anchor of its own name, such as
[`#bark`](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#bark).

## Change a kind

Cheapest first:

1. **`seed`** gives another of the same.
2. **`params`** sets its numbers: `set params {"across": 3, "mortar": 0.025}`.
   A number outside the kind's range is brought to the nearest end.
3. **`colors`** sets its colours: `set colors {"mortar": "#e9e5da"}`.
4. **`size`** makes one tile reach further.

A name the kind does not have is an error that lists those it has. For
something no kind gives, write a [pattern of your own](your-own.md).
[The catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#changing-a-kind)
shows one brick changed five ways.

## No repeats

A pattern is written to repeat every tile. Laid many tiles wide, one tile
repeated is seen at once: the same light stone every two metres, in rows.
So a surface wider than a tile gets an image of several tiles, and every
noise in the pattern repeats over all of them and not over one. Leave
`tiles` at 0 for this. Set a number only to fix it: from 1 to 16, with
`resolution` times `tiles` at most 1024.

## Roughness and `realism`

- The relief is drawn on any object. The roughness is drawn on an object
  with a physical material: one that sets `roughness`, `metalness`,
  `transmission` or `ior`, or any object under sky lighting or an
  environment. The pattern's roughness is then the roughness; the
  object's own number does not scale it.
- `set realism fine` marks the surface for the renderer, which may draw it
  with the detail of a real surface: weathering, grain, the wet of
  `world wet`. Grass says that it is grass, so its sward is drawn whatever
  colour it has dried to. It adds no geometry and fades with distance. It
  shows in the Constructive3D viewer and `render`; other renderers draw
  `fine` as `plain`.

```text
use @constructive-3d/patterns

add /geo/quay surfacePattern
set kind stone
set width 30
set depth 12
set realism fine
add geo
name quay
roughness 0.9
connect /geo/quay/geometry /obj/quay/geometry
```

An image is worked out when it is first drawn. A scene that is only
checked makes none.
