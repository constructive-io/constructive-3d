# The surface: road, curb, sidewalk, paint, covers and wear

`use @constructive-3d/streets`. A `street` lays all of this itself. These nodes are the same things one at a
time, for ground of your own. Pictures of every kind:
[the catalogue, The ground](https://github.com/constructive-io/constructive-3d/blob/main/docs/streets/README.md#the-ground)
and [Paint, covers and wear](https://github.com/constructive-io/constructive-3d/blob/main/docs/streets/README.md#paint-covers-and-wear).

## `road`

Asphalt along x from curb to curb about z = 0, with its paint. It is a `kind`, or a `section` of your own.

```constructive-3d
use @constructive-3d/streets

add /geo/road road
set kind turn-lane
set length 80
set crosswalks both
set crossing ladder
set stops both
set drains 30
add geo
name road
connect /geo/road/geometry /obj/road/geometry
```

| Kind | What it is | Its lanes |
| --- | --- | --- |
| `two-way` | One lane each way, with cars parked along both curbs. Built from `width`, `lanes`, `parking` and `centre`. | |
| `one-way` | Two lanes the same way, between parked cars. | `parking` `drive` `drive` `parking` |
| `four-lane` | Two lanes each way, a double yellow line down the middle. | `drive` `drive` `drive` `drive` |
| `turn-lane` | One lane each way and a middle lane for turning left. | `parking` `drive` `turn` `drive` `parking` |
| `country` | A road out of town: a dashed yellow middle, a white line and a shoulder each edge. | `shoulder 1.2` `drive 3.5` `yellow dashed` `drive 3.5` `shoulder 1.2` |
| `bike-lanes` | A painted bike lane each way, between the traffic and the parked cars. | `parking` `bike` `drive` `drive` `bike` `parking` |
| `green-lanes` | Green bike lanes along each curb, with hatched paint and posts. | `bike green` `buffer posts` `drive` `drive` `buffer posts` `bike green` |
| `protected` | Green bike lanes along each curb, behind a low curb and parked cars. | `bike green 1.8` `buffer curb` `parking` `drive` `drive` `parking` `buffer curb` `bike green 1.8` |
| `transit` | A red bus lane each way, beside a lane of traffic. | `parking` `bus red` `drive` `drive` `bus red` `parking` |
| `boulevard` | Two lanes each way, either side of a planted island. | `parking` `drive` `drive` `median planted 3` `drive` `drive` `parking` |
| `cable` | A cable car line each way, rails and slot in the lanes the traffic shares. | `parking` `drive cable` `drive cable` `parking` |
| `streetcar` | Streetcar tracks down the two middle lanes, a lane of traffic outside each. | `parking` `drive` `drive tracks` `drive tracks` `drive` `parking` |

| Setting | As it comes | Meaning |
| --- | ---: | --- |
| `length` | 40 | How long it is, along x. |
| `width` | 11 | From curb to curb. With a section, the lanes of traffic are widened or narrowed to make it up. |
| `lanes` | 2 | With no section: how many lanes of traffic, shared between the two ways. An odd count is one-way and has no middle line. |
| `parking` | 2.2 | With no section: the width of the lane for standing cars along each curb. 0: none. |
| `centre` | `double` | The middle line: `double`, `solid`, `dashed`, `solid-dashed`, `dashed-solid`, `none`. |
| `ways` | `two` | `two` or `one`. With `one`, every lane goes forward. |
| `traffic` | `right` | Which side traffic keeps to: `right` or `left`. |
| `line` | 0.12 | How wide a painted line is. 0: no paint. |
| `dash`, `gap` | 3, 6 | How long each dash of a dashed line is, and the gap between dashes. |
| `stall` | 6 | How long each parking space is, from tick to tick. |
| `crosswalks` | `none` | Which ends have a crossing: `none`, `start`, `end`, `both`. |
| `crossing` | `zebra` | The kind of crossing: `zebra`, `ladder`, `lines`. |
| `crosswalk` | 3 | How wide a crossing is, along the road. |
| `stops` | `none` | Which ends have a stop line: `none`, `start`, `end`, `both`. |
| `symbols` | 30 | How far apart the bicycles of a bike lane and the arrows of a turning lane are painted. 0: none. |
| `covers` | 0 | How far apart manholes are, each in a lane of traffic. 0: none. |
| `drains` | 0 | How far apart the storm drains in each gutter are. 0: none. |
| `wear` | 0 | From 0, a new road, to 1, an old one: mends, sealed cracks, stains and potholes. |
| `seed` | 0 | Another scattering of covers and wear. |
| `section` | | Its lanes, as below. |

Colours: `color`, `lineColor`, `centreColor`, `crossingColor`, `bikeColor`, `busColor`, `curbColor`,
`plantedColor`, `coverColor`, `railColor`, `bedColor`.

### A road by its lanes

A `section` is the lanes from the left curb (z below 0) to the right. Each lane is a few words: what it is,
then, as wanted, its width, its direction (`forward` is along +x, `back`, `both`) and its kind.

```constructive-3d
use @constructive-3d/streets

add /geo/road road
set section ["white solid", "shoulder", "drive back", "yellow double", "drive", "drive", "white solid"]
set length 60
set covers 25
set wear 0.6
add geo
name road
connect /geo/road/geometry /obj/road/geometry
```

| Lane | As wide as | Kinds (the first unless told) |
| --- | ---: | --- |
| `drive` | 3.3 | `plain`; `straight`, `left`, `right`, `left-straight`, `straight-right` paint an arrow where the lane ends; `sharrow` marks it as shared with bicycles; `tracks` lays rails for a streetcar; `cable` lays rails with the slot of a cable between them. |
| `parking` | 2.4 | `parallel` (a tick at each space), `angle`, `unmarked`. |
| `bike` | 1.6 | `painted` between white lines, or `green` all over. |
| `bus` | 3.5 | `red` all over, or `painted` with the words alone. |
| `turn` | 3.3 | A middle lane for turning left out of either direction. |
| `buffer` | 0.9 | Room kept clear between two lanes: `hatched`, `posts`, `curb` (a low island), `planted`. |
| `median` | 2 | An island down the road: `planted`, `paved`, `painted`. |
| `shoulder` | 1.5 | Bare road outside the lanes, behind a white line. |

- A lane with no direction goes the way of its side of the road.
- The lines between lanes follow from the lanes: yellow between opposite ways, white dashes between lanes that
  go the same way, an unbroken white line beside a bike lane, a bus lane or a shoulder.
- Where another line is wanted, name it between the two lanes: its paint (`white`, `yellow`, `green`, `red`,
  `blue`, `black`), then the kind of line, then if wanted its width. `none` is no line. One before the first
  lane or after the last runs along that edge of the road.
- With a section the road is as wide as its lanes. A `width` set as well is made up by widening or narrowing
  the `drive` lanes.

## `curb`

A curb along x, its face to the road at z = 0, with a gutter at its foot.

| Setting | As it comes | Meaning |
| --- | ---: | --- |
| `length` | 40 | How long it is, along x. |
| `height` | 0.15 | How high its top is above the road. |
| `width` | 0.15 | How wide its top is. |
| `gutter` | 0.45 | The width of the gutter at its foot. 0: none. |
| `paint` | `none` | `none`, `red`, `yellow`, `white`, `green`, `blue`. |

Colours: `color`, `gutterColor`.

## `sidewalk`

A curb with its face at z = 0 and paving behind it, toward +z, with a planted strip, tree pits, driveways and
painted curbs as asked.

```constructive-3d
use @constructive-3d/streets

add /geo/walk sidewalk
set length 50
set width 4
set paving herringbone
set strip 1.2
set pits 9
set drives [-12, 4, 20]
set zones [[-25, -18, "red"], [8, 14, "yellow"]]
add geo
name walk
connect /geo/walk/geometry /obj/walk/geometry
```

| Setting | As it comes | Meaning |
| --- | ---: | --- |
| `length` | 40 | How long it is, along x. |
| `width` | 3 | From the face of the curb to the back of the paving. |
| `curb`, `curbWidth` | 0.15, 0.15 | How high the curb is, and how wide its top is. |
| `gutter` | 0.45 | The width of the gutter. 0: none. |
| `paving` | `slabs` | How it is paved, as below. |
| `slab` | 0 | How large each piece of paving is, along the walk. 0: the size the paving comes in. |
| `joint` | -1 | The width of the joints between pieces. -1: the width the paving comes with. |
| `strip` | 0 | The width of a planted strip between the curb and the paving. 0: none. |
| `pits`, `pit` | 0, 1.2 | How far apart tree pits are (0: none), and how large each is. |
| `drives` | | Where along it each driveway crosses: a list of places along x. There the curb drops and the paving ramps. |
| `drive`, `ramp` | 3, 0.9 | How wide each driveway is, and how far back it slopes up to the paving. |
| `zones` | | Lengths of curb that are painted, each `[from, to, paint]`. |
| `seed` | 0 | Another shading of the slabs. |

| Paving | What it is |
| --- | --- |
| `slabs` | Square slabs of concrete, each a little lighter or darker than the next. |
| `scored` | Concrete poured in place and scored into squares. |
| `plain` | Brushed concrete in long pours. |
| `tinted` | Scored concrete darkened, as in the middle of a city. |
| `brick` | Brick laid in rows along the walk. |
| `herringbone` | Brick laid in a zigzag. |
| `basket` | Brick laid in pairs, each pair turned against the next. |
| `flags` | Stone flags in rows, of differing lengths. |
| `setts` | Small blocks of granite. |
| `checker` | Square pavers of two colours by turns. |

Colours: `color`, `jointColor`, `curbColor`, `gutterColor`, `stripColor`, `pitColor`, `edgeColor`. A paving that
has colours of its own keeps them unless `color` or `jointColor` is set.

Besides `geometry` it gives `trees`: a place for a tree in each pit, or along the planted strip.

## Paint, covers and wear, one at a time

A road paints its own lines and signs, and scatters its own covers and wear. These are the same things singly,
to put where you want them. Each lies at the origin, just above y = 0. Place it with its object.

```constructive-3d
use @constructive-3d/streets

add /geo/words roadMarking
set kind word
set text "SLOW SCHOOL"
set color yellow
add geo
name words
connect /geo/words/geometry /obj/words/geometry

add /geo/edge roadLine
set kind double
set color yellow
set path [[-20, 4], [0, 4], [10, 8], [30, 8]]
add geo
name edge
connect /geo/edge/geometry /obj/edge/geometry

add /geo/lid utilityCover
set kind vault
add geo
name lid
position 6 0 -2
connect /geo/lid/geometry /obj/lid/geometry

add /geo/mend roadPatch
set kind trench
set seed 4
add geo
name mend
position -8 0 -2
connect /geo/mend/geometry /obj/mend/geometry
```

A paint is one of `white`, `yellow`, `green`, `red`, `blue`, `black`, or any colour.

| Node | Kinds | Settings |
| --- | --- | --- |
| `roadLine` | `solid`, `dashed`, `dotted`, `double`, `solid-dashed`, `dashed-solid`, `double-dashed`, `wide` | `length` (24), `width` of one stripe (0.12; `wide` 0.24), `dash` (3), `gap` (6), `color` (white), `path` |
| `roadMarking` | `arrow`, `left`, `right`, `left-straight`, `straight-right`, `bike`, `bike-lane`, `sharrow`, `diamond`, `stop-bar`, `yield`, `zebra`, `ladder`, `lines`, `hatch`, `word` | `length`, `width`, `color` (white), `text` |
| `utilityCover` | `manhole`, `drain`, `utility`, `valve`, `vault` | `length`, `width`, `bars`; colours `color`, `frameColor`, `holeColor` |
| `roadPatch` | `patch`, `trench`, `crack`, `pothole`, `stain` | `length`, `width`, `seed`; colours `color`, `sealColor`, `rubbleColor`, `roadColor` |

- **`roadLine`** runs along x for its `length`, or through `path`, a list of 2 to 512 places `[x, z]`. It keeps
  its width round corners. A path that ends where it began goes all the way round.
- **`roadMarking`** has its middle at the origin and is drawn to be read by traffic that travels along +x.
  `length` is from its foot to its head and `width` across the lane. `word` writes `text` (`STOP` unless told)
  in tall letters, each word on a row of its own, the first nearest the reader. It has the letters A to Z, the
  digits and a hyphen.
- **`utilityCover`** is iron in a road or a sidewalk, its length along x. `bars` is how many bars a grate has,
  rings a manhole has, or squares a lid has.
- **`roadPatch`** is wear with its length along x. Another `seed` is another shape of it. A pothole is drawn on
  the road and is not a hollow in it.

`utilityCover` and `roadPatch` take a `definition`: see [your-own.md](your-own.md). The size each kind comes in
is in [the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/streets/README.md#paint-covers-and-wear).

Paint lies above the road in layers, so that no two surfaces share a height: wear at 0.004, a lane painted all
over at 0.008, lines and markings at 0.012, covers at 0.016.

## Materials through a street, a junction, a grid and a city

The three materials are nodes ([asphalt](asphalt.md), [concrete](concrete.md), [road paint](road-paint.md)). A
`road`, a `sidewalk` and a `curb` take them, and so does everything that lays those:

| Node | By name | By wire |
| --- | --- | --- |
| `street`, `junction`, `streetGrid` | `set asphalt old`, `set concrete worn`, `set paint faded` | `connect /geo/tar/pavement /geo/street/asphalt` (and `concrete`, `paint`) |
| `city` | `set roadAsphalt old`, `set walkConcrete worn`, `set roadPaint faded` | `connect /geo/tar/pavement /geo/city/roadAsphalt` (and `walkConcrete`, `roadPaint`) |

(`asphalt` and `paint` are already a colour and the houses' paint on a `city`, hence its longer names.)

How it gets there, for whoever builds ground:

- A mesh carries `finishes` (12, 13, 14), `lays` (where each corner lies) and `pavement` (the settings). When a
  mesh is set in another with `Mesh.place` or `Mesh.add` all three go with it; of each material the first
  brought is the one the whole is drawn with. Before this a `street` dropped them, and drew plain colours.
- A builder that lays a long run of sidewalk need not cut it into slabs: it places each corner along and across
  the run (`Mesh.on([along, across, slabLong, slabWide])`) and the renderer cuts the run where a place passes a
  slab's size, each slab with its own seed. The city does this from how far along its street each corner is.
- Flat concrete with no slab said (a junction's corner, a paved yard) is drawn in slabs 1.5 m square as the
  ground lies.
- Asphalt needs no place to be drawn (its stones are fixed to the world), but only a road that says how far each
  corner is from its curb has wheel paths and a dirty gutter line.

## What the ground is drawn as

A city's streets say, corner by corner, what the ground is made of, and a renderer draws the material from that
and from where each place is in the world. Nothing is a picture: the same seed gives the same street.

| Finish | Material | What is in it |
| --- | --- | --- |
| 12 | asphalt | When it was laid and how grey the sun has made it (tens of metres); stains, tyre polish, loose stone (metres); cracks that run and stop, some sealed with tar (decimetres); crushed stone of three sizes sunk in tar, drawn from one height field (millimetres). |
| 13 | concrete | The colour of each pour; water and rust stains; grime at the foot of a curb; the furrows of the broom, sand, air holes and the stone of the mix where the paste has worn, from one height field; tooled edges and a smooth band round each slab. |
| 14 | road paint | Asphalt with paint over it: gone from the tops of the stones first, thin where it is old, with ragged and chipped edges. Under a lamp it sends light back toward the lamp. |

Each material is a node whose every property is a setting: [`asphalt`](asphalt.md), [`concrete`](concrete.md),
[`roadPaint`](road-paint.md). Wire one's `pavement` to a `road`, a `sidewalk` or a `curb`, or name a kind there
(`set asphalt old`, `set concrete worn`, `set paint faded`).

The models, by name: an integer hash (PCG) for every random number, so nothing drifts far from the origin; value
noise; fractal noise (octaves each turned from the last); scattered lumps over a jittered grid for stones;
domain warping; normals by finite differences of a height field; a second height sample toward the sun for
shadow. What is finer than a pixel goes to its mean and leaves its statistics as grain fixed to the ground.

To give ground of your own these materials, write the number for each corner in the mesh's `finishes` (with the
kit: `mesh.finish(12)` before the faces, and for a stripe of paint `mesh.across([0, 1, 1, 0])` after each face,
0 at one edge of the stripe and 1 at the other). The mesh must be `fine`. Source:
[street-ground.ts](https://github.com/constructive-io/constructive-3d/blob/main/packages/threejs/src/street-ground.ts).

A city's road also falls from its middle to each gutter: see `crown` in the
[cities reference](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-buildings-cities/references/cities.md).
