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
