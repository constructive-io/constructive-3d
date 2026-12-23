# What stands in a street

`use @constructive-3d/streets`. Seventeen parts, each a node of its own. A picture of every kind of each, with
its numbers:
[the catalogue, What stands in a street](https://github.com/constructive-io/constructive-3d/blob/main/docs/streets/README.md#what-stands-in-a-street).

Each stands at the origin on the ground at y = 0. Place it with its object. To stand one all along a street, put
it in the street's `furniture` instead: see [streets.md](streets.md#changing-what-stands-along-it).

```constructive-3d
use @constructive-3d/streets

add /geo/seat bench
set kind park
set length 2.4
add geo
name seat
connect /geo/seat/geometry /obj/seat/geometry
```

A kind is the numbers it comes with. Set any of them and yours is used. A node with no `kind` set is its first
kind.

## Every part

| Part | Kinds | Numbers | Colours |
| --- | --- | --- | --- |
| `bench` | `park`, `backless`, `modern`, `slab` | `length`, `height` (of the seat), `depth`, `back` (0: no back), `slats` | `color`, `frameColor`, `stoneColor` |
| `streetLamp` | `acorn`, `lantern`, `globe`, `twin`, `triple`, `crook`, `cobra`, `modern`, `path` | `height`, `arm`, `arms`, `base`, `bounce` (0.25: how much of its pool the pavement gives back), `vary` (0.1: how far each lamp is unlike the next), `wide` (how wide its lantern is: shadows under it are soft by that; 0 for a pinpoint) | `color`, `lightColor` |
| `trafficSignal` | `post`, `mast`, `walk` | `height`, `arm`, `heads` | `color`, `housingColor`, `redColor`, `amberColor`, `greenColor`, `walkColor` |
| `bollard` | `post`, `dome`, `bell`, `stone` | `height`, `radius` | `color`, `bandColor` |
| `litterBin` | `drum`, `slatted`, `box` | `height`, `radius` | `color`, `slatColor`, `topColor` |
| `hydrant` | `pillar` | `height`, `radius` | `color`, `capColor` |
| `bikeRack` | `hoop`, `wave`, `ring` | `width`, `height`, `tube`, `count`, `spacing` | `color` |
| `planter` | `box`, `trough`, `round`, `timber` | `length`, `width`, `height` | `color`, `soilColor` |
| `parkingMeter` | `single`, `double` | `height`, `heads` | `color`, `headColor` |
| `streetSign` | `stop`, `yield`, `round`, `panel`, `name`, `speed`, `oneway`, `warning`, `bus` | `height` (of its lower edge), `size` | `color`, `borderColor`, `poleColor`, `textColor` |
| `mailbox` | `box` | `height`, `width`, `depth` | `color` |
| `treeGrate` | `square` | `size`, `hole`, `bars` | `color` |
| `busShelter` | `glass`, `canopy`, `classic` | `length`, `depth`, `height`, `bench`, `panel`, `back` | `color`, `roofColor`, `glassColor`, `seatColor`, `panelColor` |
| `utilityPole` | `wood`, `double`, `service` | `height`, `arms`, `arm`, `wires`, `lines`, `transformer`, `span`, `ahead`, `back`, `sag`, `light` | `color`, `armColor`, `wireColor`, `ironColor`, `insulatorColor` |
| `trafficCone` | `cone`, `tall`, `drum`, `post` | `height`, `radius`, `bands` | `color`, `bandColor`, `footColor` |
| `barrier` | `sawhorse`, `jersey`, `water`, `rail`, `fence` | `length`, `height`, `depth` | `color`, `stripeColor`, `footColor` |
| `newsbox` | `box`, `rack`, `cabinet` | `height`, `width`, `depth`, `count` | `color`, `color2`, `color3`, `glassColor`, `paperColor`, `textColor`, `footColor` |

In a street's `furniture` a part's `type` is written whole: `"c3d::bench"`.

Which way each faces:

- Toward +z: the front of a `bench`, the arm of a `streetLamp`, the arm of a `mast` signal, the large outlet of
  a `hydrant`, the face of a `parkingMeter`, a `streetSign`, the flap of a `mailbox`, the open side of a
  `busShelter`, the doors of a `newsbox`.
- Along x: the length of a `bench`, a `barrier` and a `busShelter`, and the wires of a `utilityPole`.
- Toward +x: the lights of a `trafficSignal`, and the arrow of a `oneway` sign.

## `streetLamp`

| Kind | What it is | `height` | `arm` | `arms` |
| --- | --- | ---: | ---: | ---: |
| `acorn` | An old street lamp: a fluted iron post with an acorn-shaped lantern on top. | 4.2 | 0 | 1 |
| `lantern` | A gas lamp: a four-sided glass lantern with a little roof, on an iron post. | 3.4 | 0 | 1 |
| `globe` | A post with a round white globe: a park or a promenade. | 3.6 | 0 | 1 |
| `twin` | An iron post with globes on curved brackets: two as it comes, or three or four round it. | 4.4 | 0.5 | 2 |
| `triple` | A tall ornate standard for a grand street: a lantern at its top and one on a bracket each side. | 7.6 | 0.6 | 2 |
| `crook` | A post that bends over at the top, with a lantern hanging from the end. | 5 | 1.1 | 1 |
| `cobra` | A highway light: a tall steel pole with an arm over the road and a flat head. With two arms it stands in the middle of a road. | 9 | 2.2 | 1 |
| `modern` | A square post with a flat head cantilevered from its top. | 6 | 0.9 | 1 |
| `path` | A low light beside a path: a short post with a lit band under its cap. | 1 | 0 | 1 |

`height` is to its top, `arm` how far an arm reaches from the post, `arms` how many arms or lanterns it has, from
1 to 4, set evenly round the post, and `base` the radius of its foot.

It gives its post as `geometry`, the part that is lit as `lantern`, and `points`, one where each light is:

```constructive-3d
use @constructive-3d/streets

add /geo/lamp streetLamp
set kind twin
set arms 3
add geo
name lamp
connect /geo/lamp/geometry /obj/lamp/geometry
add geo
name lantern
emission 2 1.7 1.05 1
connect /geo/lamp/lantern /obj/lantern/geometry
add light
name glow
light point
connect /geo/lamp/points /obj/glow/points
```

How strong to make the light is in the sky skill's
[town light reference](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-sky/references/town-light.md).
A street does all of this for its own lamps: see [streets.md](streets.md#lamps-after-dark).

## Signals, signs and the roadside

```constructive-3d
use @constructive-3d/streets

add /geo/signal trafficSignal
set kind mast
set lit red
add geo
name signal
connect /geo/signal/geometry /obj/signal/geometry
add geo
name signal-lit
emission 2 1.7 1.05 1
connect /geo/signal/lantern /obj/signal-lit/geometry

add /geo/corner streetSign
set kind name
set text "HILL ST"
set cross "FIRST AVE"
add geo
name corner
position 4 0 0
connect /geo/corner/geometry /obj/corner/geometry

add /geo/limit streetSign
set kind speed
set text "SPEED/LIMIT/15"
add geo
name limit
position 6 0 0
connect /geo/limit/geometry /obj/limit/geometry

add /geo/pole utilityPole
set kind service
set span 24
add geo
name pole
position 10 0 0
connect /geo/pole/geometry /obj/pole/geometry
add geo
name pole-lit
position 10 0 0
emission 2 1.7 1.05 1
connect /geo/pole/lantern /obj/pole-lit/geometry

add /geo/stop busShelter
set kind canopy
add geo
name stop
position 16 0 0
connect /geo/stop/geometry /obj/stop/geometry

add /geo/papers newsbox
set kind rack
set text "DAILY"
add geo
name papers
position 22 0 0
connect /geo/papers/geometry /obj/papers/geometry
```

- **`trafficSignal`**: `post` is a light on a post at the side of the road, `mast` a tall pole with an arm over
  the road, `walk` a signal for people on foot. `heads` is how many sets of lights it carries. `lit` chooses
  which light is on: `green` as it comes, `amber`, `red` or `none`. Only that one is in `lantern`. It gives
  `lantern` and `points` as a lamp does.
- **`streetSign`**: `text` is what is written on it, in capital letters, figures and hyphens. A `/` starts a new
  line. `name` has two blades, `text` and `cross`, one for each street. `speed` writes its last line, the
  number, large. Each kind comes with words of its own (`STOP`, `30`, `2 HOUR/PARKING/9AM-6PM`, `MAIN ST` and
  `OAK AVE`, `SPEED/LIMIT/25`, `ONE WAY`, `SLOW`, `BUS/STOP`). `text ""` leaves it blank.
- **`busShelter`**: its back wall is along x at z = 0. `bench` from 0.5 puts a bench inside, `panel` from 0.5
  closes one end with a lit panel, and `back` is its back and ends: 0 open, 1 glass, 2 solid.
- **`utilityPole`**: its wires reach half a `span` each way, so poles a `span` apart are joined by them. `span`
  0 is no wires. `ahead` and `back` are the span toward +x and toward -x where one differs (-1: as `span`).
  `arms` is how many cross arms, `wires` how many each carries, `lines` how many thicker cables hang lower
  down, `sag` how far a wire hangs at the middle. `transformer` from 0.5 hangs one under its arms. `light` from
  0.5 is a street light on an arm toward +z, and then it gives `lantern` and `points` as a lamp does.
- **`newsbox`**: `count` is how many boxes stand side by side. `text` is written on it: `NEWS` as it comes.
- **`planter`** gives `points` besides `geometry`: places on its soil for plants.
- **`bikeRack`**: `count` is how many hoops or rings stand one behind another, or how many bends a `wave` has.
  `spacing` is how far apart they stand.

A part takes a `definition` as well: a kind written in the scene. See [your-own.md](your-own.md).
