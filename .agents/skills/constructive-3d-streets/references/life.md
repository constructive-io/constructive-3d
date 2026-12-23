# Life in a street: cars, trams, people and trees

A street puts its own cars and people in. Trees it leaves to the scene: it gives the places. The vehicles,
people and plants are packages of their own, and this file only says how a street uses them.

## Cars, people and how many

| Setting | Meaning |
| --- | --- |
| `cars` | The share of the spaces along its curbs that have a car in them, from 0 to 1. |
| `traffic` | How busy its lanes are, from 0, empty, to 1. |
| `people` | How many people are on its sidewalks, from 0, none, to 1, crowded. |
| `glass` | The windows of its cars. `clear`, as it comes: seen through, with the seats behind them and someone at the wheel of what drives. `tinted`: dark, with nothing drawn inside. |
| `lights` | Whether what drives has its lights on. `off`, as it comes. `dusk`: from dusk to dawn by the scene's clock. `on`: always. See [Lights on what drives](#lights-on-what-drives). |
| `seed` | Other cars and people. |

On a `street`, each left alone is the kind's own. On a `junction` or a `streetGrid` it is -1, as the kinds have
them, and a number sets it for all its streets.

| Kind | `cars` | `traffic` | `people` |
| --- | ---: | ---: | ---: |
| `residential` | 0.65 | 0 | 0.2 |
| `main` | 0.75 | 0.35 | 0.6 |
| `avenue` | 0.6 | 0.4 | 0.35 |
| `bikeway` | 0.7 | 0.25 | 0.4 |
| `transit` | 0.6 | 0.35 | 0.5 |
| `cable` | 0.7 | 0.6 | 0.5 |
| `streetcar` | 0.65 | 0.5 | 0.5 |
| `alley` | 0 | 0 | 0.1 |
| `path` | 0 | 0 | 0.3 |

- Cars stand in the parking spaces that lie parallel to the curb, each facing the way of its side of the road,
  and drive in the lanes, each going the way of its lane. No car stands on a crossing or past a stop line.
- A bus lane has buses. Now and then a space has a motorcycle.
- People stand on the sidewalk clear of its curb. Some walk one way or the other along the street and some
  stand. A street with no sidewalk and no cars, a path or a quiet alley, has them on the road itself.
- A few different cars and people are made, and each is drawn at every place one of it stands. A street full
  of cars costs little more than a street with one of each.
- From beyond `far`, cars and people are not drawn.

Every kind of car, motorcycle and tram:
[the vehicles catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/vehicles/README.md).
Every kind of person:
[the people catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/people/README.md).

## Lights on what drives

A street at night whose cars drive with their lamps off is the first thing an eye catches. Say `lights dusk` and
wire four outputs; nothing is lit unless you do both.

```constructive-3d
add /geo/town streetGrid
set street main
set cross residential
set control signals
set cycle 40
set traffic 0.8
set lights dusk
expr /geo/town/time "$T"
add geo
name headlamps
emission 6 5.6 4.4 1
connect /geo/town/headlights /obj/headlamps/geometry
add geo
name taillamps
emission 0.9 0.05 0.03 1
connect /geo/town/tailLights /obj/taillamps/geometry
add geo
name brakelamps
emission 4 0.2 0.1 1
connect /geo/town/brakeLights /obj/brakelamps/geometry
add light
name carbeams
light spot
light shadow on
connect /geo/town/beams /obj/carbeams/points
```

| Output | What it is |
| --- | --- |
| `headlights` | The lit faces of the headlamps of every car and bus that drives, where each is at `time`. |
| `tailLights` | Their tail lamps. |
| `brakeLights` | The tail lamps of what is braking, which are its brake lamps then. |
| `beams` | The light they throw, as places for one `light`: a dipped beam ahead of each car, and a little red on the road behind one that brakes. |

- **`dusk` or `on`.** With `dusk` the headlamps, the tail lamps and the beams come on at dusk by the scene's
  clock, all the lamps of a car together and with the first of the street's lamps, and are nothing by day. Brake
  lamps glow whenever a car brakes, at noon too. With `on` everything is lit at any hour: a scene with no clock,
  or a tunnel.
- **Wire all four or none.** With lights on, a car's lamps are no longer faces of its body: they are in these
  outputs. A scene that says `lights dusk` and leaves `headlights` unwired has cars with holes where their lamps
  were.
- **Who brakes.** A street's own traffic drives on at one speed and never brakes. What drives by the signals of
  a `junction` or a `streetGrid` (`control signals` with a `cycle`) brakes as it comes up to a red light, waits
  with its brake lamps lit, and puts them out one car after another as the row moves off on green.
- **What the beams are.** One dipped beam for each car's pair of headlamps, a pace ahead of its lamps: nothing
  above a level line, so it does not light the houses' upper floors or dazzle whoever is coming, even on the road
  for ten units and fading beyond. It lights the road, the parked cars it passes, people on a crossing and the
  fronts across a junction as the car turns toward them. The nearest two to the eye cast shadows; the nearest
  thirty-two are lights; those further off are seen by their lamps alone.
- **Parked cars, trams and motorcycles** have no lights from this. A parked car is dark, as it should be.
- **A dry road and a wet one.** A dry road shows a beam as a soft pool, brighter toward the car, and a faint
  red behind a car that brakes. It does not show a white patch: asphalt scatters a glancing light. A wet road
  mirrors the lamps themselves, as long streaks: say `rain` or `wet` on the scene's sky as for any wet street.
- **Emission.** The numbers above are a start: headlamps about three times a street lantern's `emission`,
  tail lamps under 1 in red, brake lamps four or five times the tail lamps.

## Trams and cable cars

A lane of traffic of the kind `tracks` has rails for a streetcar. One of the kind `cable` has rails with the
slot of a cable between them. With `traffic`, a street runs streetcars in its `tracks` lanes and cable cars in
its `cable` lanes, and no other traffic in them. The street kinds `streetcar` and `cable` have such lanes. For
lanes of your own, see [surface.md](surface.md#a-road-by-its-lanes).

## Through time

`time` on a street, a junction or a grid is how many seconds have gone by. An expression drives it:

```constructive-3d
use @constructive-3d/streets

add /geo/street street
set kind streetcar
set length 120
set cars 0.8
set traffic 0.5
set people 0.7
expr /geo/street/time "$T"
add geo
name street
connect /geo/street/geometry /obj/street/geometry
```

- Those who walk have walked on, in step. What drives has driven on. Each goes along its own stretch of street
  and comes in again at the other end.
- Those who stand, and cars at the curb, stay.
- The street itself is built once. Only its people and cars are placed again at each frame.
- With `time` 0 a street is exactly as it is without it.
- At a `junction` or in a `streetGrid` with `control signals` and a `cycle`, what drives goes by the signals
  instead: it waits at red, moves off on green and drives on to the next crossing. See [signals.md](signals.md).

## Walking down it

A street is judged from where people see it: on the sidewalk, at eye height, at a walk. A camera in the middle
of the road that covers a block in twelve seconds is a bicycle, and shows a different street.

```constructive-3d
s Cam0
position -78 1.75 9
fovy 58
add null
name Aim
position -53 1.55 7.6
lookat Cam0 Aim
expr /obj/Cam0/tx "-78 + 1.4 * $F / 24"
expr /obj/Cam0/ty "1.75 + 0.015 * sin(6.2832 * 1.867 * $F / 24)"
expr /obj/Cam0/tz "9 + 0.012 * sin(6.2832 * 0.933 * $F / 24)"
expr /obj/Aim/tx "-53 + 1.4 * $F / 24"
```

- **Where.** The sidewalk runs from half the road's `width` out to that plus the walk's `width`, each side of
  the street's middle line: on a `main` street, from 7 to 11.5. Lamps, meters, benches and tree pits stand in
  the first 1.2 units behind the curb, and steps and porches take the last unit. Walk between them, about 2
  units behind the curb. People walk there too.
- **How high.** Eyes are 1.6 above the pavement, and the pavement is a curb (0.15) above the road: 1.75.
- **How fast.** 1.4 units a second. At 24 pictures a second that is 0.058 a picture, and twenty seconds is 28
  units: a few houses and past two lamps.
- **The step.** A step is 0.75 units, so there are 1.87 a second. The head rises and falls 1.5 hundredths with
  each step and sways 1.2 hundredths with each pair of steps. With none the camera glides; with much more it is
  a toy. `sin` takes radians: 6.2832 times the steps a second times the seconds.
- **Where it looks.** At a point that goes with it, 25 units ahead, a little below the eyes and a little toward
  the road, so the curb, the parked cars and the house fronts are all in the picture.
- **Before the film,** draw one picture a second, small (`--frames 0-480:24 --size 640x360`), and look along
  the row: nobody is walked through, no post or trunk fills the picture, and the stretch has a lamp, a dark
  part and something happening in it. Move the line a little toward the curb or the houses if not.
- **Trees by the path stay at one level.** A `stand` with `levels` shows each square of ground (`cell`, 64
  units as it comes) at the level for how far the eye is from the square's middle. A level nearer than that
  square is wide turns a tree beside the walker coarse in one frame, and the shadow it casts changes with it.
  For a walk give the stand no `levels`, or first distances well past its `cell` (120 and more, as in
  `many.md`).
- At night the two lamps nearest the eye cast shadows, soft by how far they fall, and the leaves by a lantern
  are lit leaf by leaf (the sky skill's `town-light.md`): a walk is where both are seen.

## An empty street

Set all three to 0. `trees 0` leaves out the tree pits as well.

```constructive-3d
use @constructive-3d/streets

add /geo/town streetGrid
set cars 0
set traffic 0
set people 0
set trees 0
add geo
name town
connect /geo/town/geometry /obj/town/geometry
```

## Trees

A street makes the pits, not the trees. `trees` is a place for a tree in every pit. With
`@constructive-3d/plants`, one tree is made and drawn at each:

```constructive-3d
use @constructive-3d/streets
use @constructive-3d/plants

add /geo/street street
set kind residential
add geo
name street
connect /geo/street/geometry /obj/street/geometry

add /geo/tree plant
set kind tree
set height 7
add /geo/trees copy
set orient none
set instances on
connect /geo/street/trees /geo/trees/points
connect /geo/tree/geometry /geo/trees/geometry
add geo
name trees
connect /geo/trees/geometry /obj/trees/geometry
```

- The street's `trees` setting is how far apart the pits are. 0: none.
- A `junction` and a `streetGrid` give `trees` the same way, for all their streets. A `sidewalk` on its own
  gives `trees` too.
- Every kind of plant:
  [the plants catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/plants/README.md).
