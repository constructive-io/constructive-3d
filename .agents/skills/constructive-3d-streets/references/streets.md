# A whole street: `street`

`use @constructive-3d/streets`. A picture of every kind, with all it stands along itself:
[the catalogue, A street in three lines](https://github.com/constructive-io/constructive-3d/blob/main/docs/streets/README.md#a-street-in-three-lines).

```constructive-3d
use @constructive-3d/streets

add /geo/street street
set kind avenue
set length 120
set trees 12
set seed 3
add geo
name street
connect /geo/street/geometry /obj/street/geometry
```

The street runs along x, `length` long about the origin, with the middle of its road at z = 0 and the road's
surface at y = 0. The sidewalks stand at the edges of the road, however wide its lanes make it.

## Kinds

| Kind | What it is | Road | Sidewalk each side |
| --- | --- | --- | --- |
| `residential` | A street of houses: parked cars, an old lamp now and then, poles and wires along one side. | 11 wide, 2 lanes, no middle line | 3 wide, a tree pit every 9 |
| `main` | A shopping street: lamps, benches, bins, meters, bike racks, signals and a crossing at each end. | 14 wide, 2 lanes, double middle line | 4.5 wide, a pit every 8, grates |
| `avenue` | Two lanes each way and parking, a planted island down the middle, tall lights over the road. | 21 wide, 4 lanes, island 2.6 wide | 4 wide, a pit every 10 |
| `bikeway` | A green bike lane along each curb, behind a low curb and a row of parked cars. | the road kind `protected` | 3.5 wide, a pit every 9, grates |
| `transit` | A red bus lane each way, dark paving, a shelter and a sign at each stop. | the road kind `transit` | 4 wide, a pit every 10, grates |
| `cable` | A cable car line: rails and slot in the two lanes, parked cars, old lamps. | the road kind `cable` | 3.2 wide, a pit every 12 |
| `streetcar` | Streetcar tracks down the middle lanes, traffic and parked cars outside them, shelters. | the road kind `streetcar` | 4 wide, a pit every 10, grates |
| `alley` | One narrow lane behind the houses: bollards at its mouth, bins, poles with cables and a light. | 5 wide, 1 lane, no paint | none |
| `path` | A gravel path through a park: benches, round lamps, low lights and a bin. | 2.4 wide, no paint | none |

The road kinds are in [surface.md](surface.md).

## Settings

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | `residential` | One of the kinds above. |
| `definition` | | A street written in the scene, used in place of `kind`. See [your-own.md](your-own.md). |
| `length` | 60 | How long it is, from 2 to 5000. |
| `trees` | -1 | How far apart its tree pits are. 0: none. -1: as the kind has them. |
| `road`, `walk` | | Settings for its `road` and for the `sidewalk` each side, laid over the kind's own. |
| `furniture` | | A list to stand along it in place of the kind's own. |
| `cars`, `traffic`, `people` | the kind's own | From 0 to 1. See [life.md](life.md). |
| `glass` | `clear` | The windows of its cars: `clear` or `tinted`. See [life.md](life.md). |
| `time` | 0 | How many seconds have gone by. See [life.md](life.md). |
| `far` | 0 | From further off than this, only the ground, lamps, signals and signs are drawn. 0: everything, always. |
| `seed` | 0 | Another shading of the paving, and other cars and people. |

## Changing the road and the sidewalks

A setting of the road or the sidewalk is laid over the kind's own. Every setting of each is in
[surface.md](surface.md).

```constructive-3d
use @constructive-3d/streets

add /geo/street street
set kind residential
set road {"width": 9, "parking": 0, "centre": "dashed"}
set walk {"width": 4, "strip": 1.2, "drives": [-12, 4, 20]}
add geo
name street
connect /geo/street/geometry /obj/street/geometry
```

A `road` that has a `kind` or a `section` takes the place of the kind's lanes and width. A section is the road's
lanes from the left curb to the right, each a few words:

```constructive-3d
use @constructive-3d/streets

add /geo/street street
set kind main
set road {"section": ["parking", "bike green", "buffer posts", "drive", "yellow solid-dashed", "drive", "bike", "parking angle 5"]}
add geo
name street
connect /geo/street/geometry /obj/street/geometry
```

The words a lane can be are in [surface.md](surface.md#a-road-by-its-lanes).

## Changing what stands along it

`furniture` is a list used in place of the kind's. Each thing in it is a part and where it stands.

```constructive-3d
use @constructive-3d/streets

add /geo/street street
set kind residential
set furniture [{"type": "c3d::streetLamp", "props": {"kind": "globe"}, "every": 20, "start": 5, "sides": "alternate", "back": 0.5}, {"type": "c3d::bench", "props": {"kind": "backless"}, "every": 30, "start": 12, "face": "walk"}, {"type": "c3d::streetSign", "props": {"kind": "stop"}, "every": 100000, "start": 1.3, "from": "end", "sides": "right", "face": "traffic"}]
add geo
name street
connect /geo/street/geometry /obj/street/geometry
```

| Member | As it comes | Meaning |
| --- | --- | --- |
| `type` | required | A part's node type, such as `"c3d::bench"`. The parts are in [furniture.md](furniture.md). |
| `props` | | The part's settings, as the node takes them. |
| `every` | required | How far apart they stand, from 0.5. A number longer than the street stands one only. |
| `start` | 0 | How far along the first one is. |
| `sides` | `both` | `both`, `left` (z below 0), `right`, `alternate` (one side, then the other), or `middle` (on the line z = 0). |
| `back` | 0.6 | How far behind the face of the curb. |
| `face` | `road` | Which way its +z is turned: to the `road`, to the `walk`, `along` the street, or to the `traffic` that drives on its side, so a sign is read by those it is for. |
| `from` | `start` | `end` measures `start` from the end that traffic on that side leaves by, where a stop sign stands. |

- The first on the right stands at x = `start` - `length` / 2 and the rest follow toward +x. The left side is
  the right side turned half way round about the origin.
- One that would stand in a tree pit is moved along to clear it.
- `utilityPole` is joined to the next by its wires, so poles are stood evenly from one end of the street to the
  other, as near `every` apart as divides its length.

## What a street gives

| Output | What it is |
| --- | --- |
| `geometry` | The ground and everything that stands on it. Each part is made once and drawn at every place it stands. |
| `lanterns` | The lit part of every lamp and signal, at the same places. |
| `trees` | Points: one for each tree pit, on the soil. See [life.md](life.md#trees). |
| `lamps` | Points: where each light of each lamp and signal is, each with the colour of its lantern. |

## Lamps after dark

A lamp's post and its lantern come out apart, so that a scene can make the lantern glow. A street gives two
things for this:

- `lanterns`, the lit part of every lamp and signal. Draw it on an object of its own and give that object an
  `emission` of about `2 1.7 1.05 1`. The lamps glow in that colour; a signal glows green, amber or red, the
  colour of its lens, whatever the emission's colour is. The lamps glow from dusk to dawn by the scene's clock;
  the signals all day.
- `fittings`, what light each lamp is, where it stands. One light object connected to `fittings` is every lamp
  of the street: a pool and a spill at each lantern, which come on at dusk with it. Use this.
- `signals`, the same for its signals: at each lit lens a light of the lens's colour, thrown the way it faces,
  lit all day. A second light object, so that a crossing's signals do not take the lamps' share of the lights
  that shine at once. It is what puts a signal's colour in a wet road.
- `lamps`, the bare place of each light, with its colour: for standing something else at every lamp.

```constructive-3d
use @constructive-3d/streets

add /geo/street street
set kind main
add geo
name street
connect /geo/street/geometry /obj/street/geometry

add geo
name lanterns
emission 2 1.7 1.05 1
connect /geo/street/lanterns /obj/lanterns/geometry

add light
name lamps
light point
light shadow on
connect /geo/street/fittings /obj/lamps/points

add light
name signals
light point
connect /geo/street/signals /obj/signals/points
```

The lighting recipe lives in the sky skill's
[town light reference](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-sky/references/town-light.md):
how strong to make the light, how many lamps shine at once, and how a town's lamps light the fog over it. Take
the `light intensity` from there.

A `junction` and a `streetGrid` give `lanterns` and `lamps` the same way, for all their streets together. A
single `streetLamp` gives `lantern` and `points`: see [furniture.md](furniture.md#streetlamp).
