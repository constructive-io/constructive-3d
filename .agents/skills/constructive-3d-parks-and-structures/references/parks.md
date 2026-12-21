# Parks: play, squares, swinging, water

`use @constructive-3d/parks`. The catalogue, with a picture of every kind:
[docs/parks](https://github.com/constructive-io/constructive-3d/blob/main/docs/parks/README.md). The rules:
[specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#parks).

Everything stands on the ground, at y = 0, about the origin. Each node takes a `kind`, or a `definition` (see
[your-own.md](your-own.md)). Every number, choice and colour below is a setting of the node by that name. A
kind's value is used unless one is set.

## Play

### `playground`

A floor with a fence round it and a gate in the middle of its front, toward +z. On it stand its swings, slides
and climbers, each on a round pad, set out from left to right, with stepping pods along the front.

```constructive-3d
use @constructive-3d/parks

add /geo/play playground
set kind adventure
set seed 3
set surface sand
set fence 0
add geo
name play
connect /geo/play/geometry /obj/play/geometry
```

| Kind | What it is | `width` | `depth` | `swings` | `slides` | `climbers` | `pods` | `fence` | `gate` | `seed` |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `neighbourhood` | A playground for a block: swings, a slide, something to climb and a few stepping pods. | 22 | 15 | 1 | 1 | 1 | 5 | 1 | 1.6 | 0 |
| `pocket` | A small playground in a corner of a park: swings and a slide. | 12 | 9 | 1 | 1 | 0 | 3 | 1 | 1.4 | 0 |
| `adventure` | A large playground with two of everything and room to run. | 34 | 22 | 2 | 2 | 3 | 9 | 1.1 | 2.4 | 0 |

`width`: from side to side, along x. `depth`: from back to front, along z. `swings`, `slides`, `climbers`: how
many sets of swings, slides and things to climb. `pods`: how many stepping pods are scattered along the front.
`fence`: how high the fence round it is; 0 is none. `gate`: how wide the gate is. `seed`: another order and
another setting out of what is in it.

`surface` is one of `rubber`, `sand`, `bark`. It is `rubber` unless the kind has its own: `adventure` has
`bark`.

Colours: `floor` #758660, `track` #728f9e, `podColor` #c7b996, `color` #bac2bf, `fenceColor` #626763.

What does not fit on the floor is an `invalid-park` error. Each thing needs about 2.5 by 2.5.

### `swings`, `slide`, `climber`

Each thing a playground holds is a node of its own, to put where you want it.

```constructive-3d
use @constructive-3d/parks

add /geo/swings swings
set kind row
add geo
name swings
position -8 0 0
connect /geo/swings/geometry /obj/swings/geometry

add /geo/slide slide
set kind wave
add geo
name slide
connect /geo/slide/geometry /obj/slide/geometry

add /geo/climber climber
set kind net
add geo
name climber
position 10 0 0
connect /geo/climber/geometry /obj/climber/geometry
```

**`swings`**: the beam along x and the seats swinging toward +z.

| Kind | What it is | `seats` | `height` | `bay` | `swing` |
| --- | --- | ---: | ---: | ---: | ---: |
| `pair` | Two swings on a steel frame, as in most playgrounds. | 2 | 2.4 | 1.5 | 0 |
| `row` | A long frame of four swings, with a frame in the middle too. | 4 | 2.5 | 1.5 | 0 |
| `tot` | A low frame of two bucket seats for small children. | 2 | 1.9 | 1.3 | 0 |

`seats`: how many swings hang from it. `height`: how high the beam is. `bay`: how much of the beam each swing
has. `swing`: how far the seats have swung, in degrees forward of straight down. `seat` is one of `belt`,
`bucket`: `belt` unless the kind has its own, and `tot` has `bucket`. Colours: `color` #bac2bf, `seatColor`
#2f3a44, `chain` #6d7478.

**`slide`**: its platform at the origin, a ladder behind, and its chute down toward +x.

| Kind | What it is | `height` | `length` | `width` | `bumps` |
| --- | --- | ---: | ---: | ---: | ---: |
| `straight` | A straight slide from a platform, with a ladder behind. | 1.8 | 3.4 | 0.6 | 0 |
| `wave` | A long slide with a bump halfway down. | 2.2 | 4.6 | 0.6 | 1 |
| `tot` | A low, wide slide for small children. | 0.9 | 1.8 | 0.8 | 0 |

`height`: how high its platform is. `length`: how far the chute reaches from the platform. `width`: how wide
the chute is. `bumps`: how many rises the chute has on the way down. Colours: `color` #bac2bf, `chute` #d8a03a,
`deck` #aaa999.

**`climber`**: something to climb, standing about the origin.

| Kind | What it is | `radius` | `height` | `bars` | `rings` |
| --- | --- | ---: | ---: | ---: | ---: |
| `dome` | A dome of steel bars to climb over, open underneath. | 2 | 1.8 | 10 | 3 |
| `net` | A mast with a net of rope from its top to the ground all round. | 2.6 | 4.2 | 8 | 4 |
| `helix` | Two rails that wind upward round an open middle, with rungs between them. | 2.2 | 2.2 | 24 | 1 |

`radius`: how far it reaches from its middle. `height`: how high it is. `bars`: how many bars, ropes or rungs
go round it. `rings`: how many rings of bars or rope it has between the ground and the top. `form` is one of
`dome`, `net`, `helix`: `dome` unless the kind has its own, and `net` and `helix` each have theirs. Colours:
`color` #bac2bf, `net` #417185; the kind `net` comes with `net` #c2452f.

## Squares

A square is a `plaza` and what stands on it, each a node and an object of its own.

```constructive-3d
use @constructive-3d/parks

add /geo/square plaza
set kind terrace
add geo
name square
connect /geo/square/geometry /obj/square/geometry

add /geo/statue monument
set kind statue
set pose wave
add geo
name statue
position 0 0.97 -2
connect /geo/statue/geometry /obj/statue/geometry

add /geo/steps parkSteps
set kind flight
add geo
name steps
position 22 0 0
connect /geo/steps/geometry /obj/steps/geometry
```

The top of a plaza's paving is 0.07 above `raised`. The statue above stands on the terrace, which is raised
0.9.

### `fountain`

A pool about the origin, with a rim to sit on.

| Kind | What it is | `radius` | `rim` | `wall` | `tiers` | `jets` | `spray` |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| `basin` | A round pool with a low rim to sit on and one jet in the middle. | 3.2 | 0.45 | 0.4 | 0 | 1 | 2.4 |
| `tiered` | A pool with a stem that carries two bowls, water falling from each to the next. | 2.6 | 0.5 | 0.35 | 2 | 1 | 0.6 |
| `square` | A square pool in a plaza, a row of jets along it. | 4 | 0.4 | 0.5 | 0 | 5 | 1.5 |

`radius`: from the middle to the outside of the rim; for a square pool, half its side. `rim`: how high the rim
is. `wall`: how thick the rim is. `tiers`: how many bowls stand on a stem in the middle; 0 is none. `jets`: how
many jets of water rise from it. `spray`: how high the jets rise; 0 is still water.

`plan` is one of `round`, `square`: `round` unless the kind has its own, and `square` has `square`. Colours:
`color` #a8a195, `water` #3f7f95, `sprayColor` #dfeef2.

Besides `geometry` it gives `stone`, its stone alone, and `water`, its water alone: the pool, what lies in the
bowls and what rises and falls. See [water](#water-with-a-look-of-its-own).

### `monument`

Steps round a base that carries a figure, a column with a figure on top, or an obelisk. The figure faces +z.

| Kind | What it is | `height` | `base` | `width` | `steps` | `figure` |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| `statue` | A bronze figure, larger than life, on a block of stone with steps round it. | 6 | 2.6 | 2.2 | 2 | 3 |
| `column` | A tall column on a stepped base, a figure at its top. | 24 | 3.4 | 4.2 | 3 | 3.4 |
| `obelisk` | A four-sided needle of stone that comes to a point, on a square base. | 16 | 2.2 | 2.6 | 2 | 0 |

`height`: from the ground to its top. `base`: how high the block it stands on is. `width`: how wide the base
is. `steps`: how many steps go round the base. `figure`: how tall the figure is; 0 is none.

`form` is one of `block`, `column`, `obelisk`: `block` unless the kind has its own, and `column` and `obelisk`
each have theirs. `pose` is one of `idle`, `wave`, `look-up`, `stroll`, and is `idle` as it comes. Colours:
`color` #aaa39b, `bronze` #343e35. The figure is a person, every part of it the colour `bronze`.

### `parkSteps`

Steps, their foot along x at the origin, climbing toward -z.

| Kind | What it is | `width` | `rise` | `steps` | `tread` |
| --- | --- | ---: | ---: | ---: | ---: |
| `flight` | A flight of steps up to a door or a terrace, a low wall each side. | 3 | 1.2 | 7 | 0.32 |
| `terrace` | Wide, shallow steps across the front of a plaza, to sit on as much as to climb. | 16 | 0.9 | 5 | 0.6 |
| `ramp` | A ramp beside steps, for wheels. | 1.6 | 0.9 | 1 | 10 |

`width`: from side to side. `rise`: how far up they go. `steps`: how many there are; 1 is a ramp. `tread`: how
deep each is, from front to back; for a ramp, its length.

`sides` is one of `walls`, `open`, `rails`: `walls` unless the kind has its own, and `terrace` has `open` and
`ramp` has `rails`. Colours: `color` #b0a99c, `rail` #3b4144.

### `plaza`

A paved place on the ground about the origin.

| Kind | What it is | `width` | `depth` | `panel` | `band` | `border` | `raised` | `seed` |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `square` | A paved square: panels of stone between darker bands, a border all round. | 30 | 24 | 3 | 0.25 | 0.6 | 0 | 0 |
| `court` | A court paved in two stones, like a chessboard. | 18 | 18 | 1.5 | 0 | 0.5 | 0 | 0 |
| `terrace` | A terrace raised above the ground, steps down across its whole front. | 30 | 16 | 2.4 | 0.2 | 0.5 | 0.9 | 0 |

`width`: from side to side, along x. `depth`: from back to front, along z. `panel`: about how large a panel of
its paving is; they are fitted evenly. `band`: how wide the band between panels is. `border`: how wide the
border round it is. `raised`: how far above the ground it is; raised, it has steps down across its front,
toward +z. `seed`: another shading of its panels.

`paving` is one of `panels`, `checker`, `plain`: `panels` unless the kind has its own, and `court` has
`checker`. Colours: `color` #b9b2a4, `bandColor` #7d776c, `borderColor` #8f897d.

## Swinging

`swing` is how far the seats of a `swings` have swung, in degrees. It is an input as well as a setting, so an
expression drives it through time. `$T` is the scene's time in seconds. `swing` may be from -80 to 80.

```constructive-3d
use @constructive-3d/parks

add /geo/swings swings
expr /geo/swings/swing "sin($T * 2.4) * 30"
add geo
name swings
connect /geo/swings/geometry /obj/swings/geometry
```

Draw a range of frames to see them go: `constructive-3d render scene.c3d --frames 0-60 --out out`.

## Water with a look of its own

A fountain gives its `stone` and its `water` apart as well as together. Draw them as two objects and give the
water a low `roughness` to make it shine.

```constructive-3d
use @constructive-3d/parks

add /geo/fountain fountain
set kind tiered
add geo
name stone
connect /geo/fountain/stone /obj/stone/geometry
add geo
name water
roughness 0.08
connect /geo/fountain/water /obj/water/geometry
```

- Draw `geometry`, or `stone` and `water`. `geometry` is both, so all three would draw the fountain twice.
- Put both objects at the same place.
- `set spray 0` is still water. `set jets 0` is a pool with no jets.

## What goes wrong

A number out of its range, a colour that is not a colour, or a kind or a choice there is none of, is an
`invalid-park` error that names the node.
