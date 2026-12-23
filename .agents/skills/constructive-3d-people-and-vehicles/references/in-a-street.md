# In a street, and in a crowd

There are three ways to put people and vehicles in a scene. Use the first that does the job.

| Want | Do |
| --- | --- |
| A street that looks lived in | Let the `street` make them: `cars`, `traffic`, `people`. |
| The few a picture is about | A node and an object for each, placed by hand. |
| Many of them, off a street | A few nodes, each drawn at many places with `copy`. |

## A street's own cars and people

A `street` from `@constructive-3d/streets` parks cars and motorcycles along its curbs, drives cars in its
lanes, runs trams in the lanes that have rails, and has people on its sidewalks. They are part of its
`geometry`: there is no second object to add, and no `use` line for people or vehicles is needed.

```constructive-3d
use @constructive-3d/streets

add /geo/street street
set kind main
set length 90
set cars 0.9
set traffic 0.5
set people 0.8
set seed 3
expr /geo/street/time "$T"
add geo
name street
connect /geo/street/geometry /obj/street/geometry
```

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `cars` | the kind's own | The share of the spaces along its curbs that have a car in them, from 0, none, to 1, every space full. |
| `traffic` | the kind's own | How busy its lanes are, from 0, empty, to 1. |
| `people` | the kind's own | How many people are on its sidewalks, from 0, none, to 1, crowded. |
| `glass` | `clear` | The windows of its cars: `clear`, seen through, with the seats behind them and someone at the wheel of what drives; or `tinted`, dark, with nothing drawn inside. |
| `lights` | `off` | Whether what drives has its lights on: `dusk`, from dusk to dawn, or `on`, always. Wire `headlights`, `tailLights`, `brakeLights` and `beams` with it: [the streets skill, Lights on what drives](../../constructive-3d-streets/references/life.md#lights-on-what-drives). |
| `time` | 0 | How many seconds have gone by. Those who walk have walked on, in step, and what drives has driven on. Also an input: `expr /geo/street/time "$T"`. |
| `seed` | 0 | Another shading of the paving, and other cars and people. |
| `far` | 0 | From further off than this, only the ground, lamps, signals and signs are drawn: no people. 0: everything, always. |

What each kind of street comes with:

| Street | `cars` | `traffic` | `people` |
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

What a street does with them:

- Cars stand in the parking spaces that lie parallel to the curb, each facing the way of its side of the road.
  Now and then a space has a motorcycle. No car stands on a crossing or past a stop line.
- Cars drive in the lanes of traffic, each going the way of its lane. A bus lane has buses. A lane with
  `cable` has cable cars and a lane with `tracks` has streetcars, and no other traffic.
- With `glass clear`, what drives has a driver, and one in three a passenger. A car that drives itself and a
  tram have none.
- People stand on the sidewalk clear of the curb. Some walk one way or the other along the street and some
  stand, facing any way. A street with no sidewalk and no cars, a path or a quiet alley, has them on the road.
- A few different cars are made and sixteen different people at most. Each is drawn at every place one of it
  stands, so a full street costs little more than a street with one of each.

A `junction` and a `streetGrid` take the same `cars`, `traffic`, `people`, `glass` and `time`, for all their
streets. There `cars`, `traffic` and `people` come as -1, which is as the kinds have them. Every stretch of
street has cars and people of its own.

```constructive-3d
use @constructive-3d/streets

add /geo/town streetGrid
set street main
set cross residential
set cars 0.4
set traffic 0.2
set people 1
set glass tinted
expr /geo/town/time "$T"
add geo
name town
connect /geo/town/geometry /obj/town/geometry
```

The streets themselves, their lanes and their rails are in the
[`constructive-3d-streets`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-streets/SKILL.md)
skill and [the streets catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/streets/README.md#cars-motorcycles-and-trams).

## Through time

`time` moves a street's people and traffic. Each goes along its own stretch of street and comes in again at the
other end. Those who stand, and cars at the curb, stay. With `time` 0 a street is exactly as it is without it.

| Who | Metres a second |
| --- | ---: |
| A person in the pose `walk` | 1.4 |
| `stroll` | 1.1 |
| `swagger` | 1.2 |
| `jog` | 3 |
| `carry-board` | 1.3 |
| A car | 9 |
| A bus | 7 |
| A tram | 6 |

The street itself is built once. At each frame only the people who walk are made again, one of each different
person, and placed with the cars.

## One by hand

For the people and cars a picture is about, switch the street's own off where they would be in the way, and
place yours. A street runs along x with the middle of its road at z = 0 and the road's surface at y = 0.

```constructive-3d
use @constructive-3d/streets
use @constructive-3d/people
use @constructive-3d/vehicles

add /geo/street street
set kind main
set length 90
set people 0
set traffic 0
add geo
name street
connect /geo/street/geometry /obj/street/geometry

add /geo/courier person
set kind courier
add geo
name courier
position 12.5 0.15 9.8
rotate 90 0 1 0
connect /geo/courier/geometry /obj/courier/geometry

add /geo/walker person
set kind commuter
set path [[-30, 10], [30, 10]]
expr /geo/walker/travel "$T * 1.1"
add geo
name walker
position 0 0.15 0
connect /geo/walker/geometry /obj/walker/geometry

add /geo/bus car
set kind bus
add geo
name bus
position -20 0 2.3
connect /geo/bus/geometry /obj/bus/geometry
```

- **On a sidewalk, lift a person by the curb.** A curb is 0.15 high as it comes. The `main` street's road is 14
  wide and its sidewalks 4.5, so a sidewalk runs from z = 7 to z = 11.5 on one side and from -7 to -11.5 on
  the other. Other kinds have other widths: see the streets catalogue.
- **Turn a person to walk along the street.** A person faces +z: `rotate 90 0 1 0` faces +x and
  `rotate -90 0 1 0` faces -x. A person on a `path` turns by itself.
- **Put a car in a lane, facing its way.** A car's front is toward +x, and what goes toward +x keeps to the +z
  side of the road. For the other way, put it on the -z side with `rotate 180 0 1 0`.
- **A car has no path of its own.** Only a street's `time` drives cars. A lone `car` stays where its object is.

## A crowd

A person is about 1,500 triangles. For many of them, make a few and draw each at many places with `copy` and
`set instances on`: the mesh is made once however many stand there.

```constructive-3d
use @constructive-3d/people

add /geo/shopper person
set kind shopper
add /geo/shoppers copy
set points [{"position": [-4, 0, 0], "tangent": [1, 0, 0]}, {"position": [-1.5, 0, 1.2], "tangent": [0, 0, -1]}, {"position": [2, 0, -0.6], "tangent": [-1, 0, 0]}, {"position": [5, 0, 0.8], "tangent": [1, 0, 1]}]
set orient horizontal
set instances on
connect /geo/shopper/geometry /geo/shoppers/geometry
add geo
name shoppers
connect /geo/shoppers/geometry /obj/shoppers/geometry

add /geo/tourist person
set kind tourist
set pose look-up
add /geo/tourists copy
set points [[-3, 0, 2.5], [0.5, 0, -2], [3.5, 0, 2.2]]
set orient none
set instances on
connect /geo/tourist/geometry /geo/tourists/geometry
add geo
name tourists
connect /geo/tourists/geometry /obj/tourists/geometry
```

- With `orient none` every copy faces as the person does, +z: the tourists above.
- With `orient horizontal` and a `tangent` on each point, the copy's +x is turned along the tangent. A person
  faces +z, so it then faces to the right of the tangent: to face one along `[dx, 0, dz]`, give the point the
  tangent `[dz, 0, -dx]`. The shoppers above face +z, +x, -z and one between.
- Points can come from another node in place of `set points`: connect its points to the copy's `points`.
- A crowd that stands still costs nothing each frame.

## Many cars, each its own kind

Give `copy` a `type` and it makes a node afresh for each point, with settings read from the point. `props` are
settings every car shares. `bind` maps a setting to a field of the point. Points that ask for the same thing
share one making ([Copying with point data](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-procedural-assets/references/stamping.md) has the whole of it). The copy gives `glass` as the car does, so draw both. With `orient horizontal` and a
`tangent` on each point, each car heads along its tangent.

```constructive-3d
use @constructive-3d/vehicles

add /geo/cars copy
set type car
set props {"glass": "clear"}
set points [{"position": [0, 0, 0], "attributes": {"kind": "taxi"}}, {"position": [0, 0, 3], "attributes": {"kind": "suv"}}, {"position": [0, 0, 6], "attributes": {"kind": "taxi"}}, {"position": [0, 0, 9], "attributes": {"kind": "pickup"}}]
set bind {"kind": "kind"}
set orient none
set instances on
add geo
name cars
connect /geo/cars/geometry /obj/cars/geometry
add geo
name cars-glass
diffuse 1 1 1 0.25
roughness 0.2
connect /geo/cars/glass /obj/cars-glass/geometry
```

Everything `copy` takes is in
[the specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#copy-to-points).

## On a hill

A vehicle is made standing on flat ground: its origin is on the road under its middle, and every tyre touches
y 0 (a sculpted car's `wheelPlaces` are those points of contact). So it stands right on any road if its object
is put at a point of the road's surface and pitched with the road. Do not place cars on a graded street by
hand at one height: they sink into the road uphill and float downhill.

A `city` gives `parking`: a place on the road's own surface at each kerb, whose `tangent` runs along the road
and up or down with it. `copy` with a `type` stands a car at each and leans it along the tangent, so all its
wheels are on the road on a 15% hill as on the flat. A city's street is as wide as the road driven on plus a
row for each side that is parked (`road`, `park`, `parking`), so cars at both kerbs leave two lanes between.

```constructive-3d
add /geo/city city
set kind climb
add /geo/cars copy
set type car
set props {"shape": "sculpted", "glass": "clear", "realism": "fine"}
connect /geo/city/parking /geo/cars/points
add geo
name cars
connect /geo/cars/geometry /obj/cars/geometry
add geo
name cars-glass
diffuse 1 1 1 0.25
roughness 0.2
connect /geo/cars/glass /obj/cars-glass/geometry
```

**As people park.** A city's `neat` (1 by default) says how neatly: at 0 each car stands up to 0.15 m off the
line, up to 2.5 degrees askew and a little along its space, and the gaps between cars are uneven. Every car
stays in the row and clear of the curb. Each `parking` place also says `steer`: on a hill, how its front
wheels were left, toward the curb facing down and away from it facing up (24 or 30 degrees; 0 on the level,
and for the one driver in five who forgot). Bind it to the car:

```constructive-3d
add /geo/city city
set kind climb
set neat 0
add /geo/cars copy
set type car
set props {"shape": "sculpted", "glass": "clear", "realism": "fine"}
set bind {"steer": "steer"}
connect /geo/city/parking /geo/cars/points
add geo
name cars
connect /geo/cars/geometry /obj/cars/geometry
```

Draw the glass. A car whose `glass` output is not drawn has holes for windows, and one made without
`glass clear` has black ones. On a house-lined street most cars are ordinary: weight a `kind` table toward
`sedan`, `compact`, `wagon` and `minivan`, and leave gaps (`cars` below 1).

## On a bridge

The top of a bridge's deck is flat, at the bridge's `height`. Anything that stands on the ground stands on the
deck when its object is moved up by that much. See the
[`constructive-3d-parks-and-structures`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-parks-and-structures/references/bridges.md#something-on-the-deck)
skill.
