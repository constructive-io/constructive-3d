# Traffic signals: `trafficSignal`, and signals that go round

A signal is a part like any other that stands in a street ([furniture.md](furniture.md)). This file is what is
its own: its light, how it goes round by the clock, and the traffic that goes by it.

## One signal

```constructive-3d
use @constructive-3d/streets

add /geo/signal trafficSignal
set kind mast
set lit red
add geo
name signal
connect /geo/signal/geometry /obj/signal/geometry
add geo
name lens
emission 2 1.7 1.05 1
connect /geo/signal/lantern /obj/lens/geometry
add light
name glow
light point
connect /geo/signal/fittings /obj/glow/points
```

| Setting | Left alone | Meaning |
| --- | --- | --- |
| `kind` | `post` | `post` (lights on a post at the roadside), `mast` (a pole with an arm over the lanes, and one more set on the pole), `walk` (one box, for people on foot). |
| `lit` | `green` | The light that is on: `green`, `amber`, `red`, `none`. |
| `height`, `arm`, `heads` | the kind's | How tall the post is, how far a mast's arm reaches, how many sets of lights. |
| `cycle` | 0 | How many seconds its crossing's signals take to go round. 0: the light that is on is `lit`, and stays. 24 or more. |
| `time` | 0 | How many seconds have gone by, for a signal that goes round: `expr /geo/signal/time "$T"`. |
| `phase` | 0 | Which street of its crossing it stands on: 0 has green first, 1 is the street across. |
| `housingColor`, `redColor`, `amberColor`, `greenColor` | | Its paints. The housing is a dull yellow. |

It gives `geometry` (post, housing and the lenses that are dark), `lantern` (the lens that is lit, a mesh of its
own), `points` (where each lit lens is) and `fittings` (what light each lit lens is).

- Its lights face +x. A mast's arm reaches toward +z, over the road.
- **The head.** Each lens is a shallow dome, brighter at its middle than at its rim, in a black ring. Over each
  is a hood: a tunnel open underneath, long over the top and cut back down its sides, black inside, so a lens is
  in shade by day and the lamp beside a signal does not light its face. The door has two hinges and a latch. A
  head over the road hangs from the arm by a clamp and a drop pipe. Seen from under the hoods the lit lens is
  whole; from high above a hood hides part of it, as it does on a street.
- **Its paint** is dull on purpose: a signal stands a pace from a street lamp, and a brighter yellow is a lit
  box there at night. Set `housingColor` for another.
- **The lens.** Draw `lantern` on an object of its own with an `emission`: the same `emission` as a street's
  lamps have will do, since a lens passes its lamp in its own colour, made purer, and stops most of it. A green
  lens is green, not mint, by day and by night, and a street lamp beside it does not wash it pale.
- **Its light.** `fittings` are places for a light: at the middle of each lit lens, in the lens's colour, thrown
  the way it faces. Join them to one `light`. The light is faint (a tenth of a lamp's pool): it puts a signal's
  colour on a wet road and on what is close in front of it.
- **One thing.** The lens, its glow and its light are all made from one place on the housing, so wherever the
  signal is copied or turned they stay together. Never place a light for a signal by hand.

## Signals that go round

With a `cycle` a signal is lit by the clock. Half the round is its street's: green, then amber for 4 seconds,
then red. For the last 2 seconds of each half every way is red. `phase` 0 is the street that has green first,
and 1 the street across it.

| Seconds into a round of 60 | Phase 0 | Phase 1 |
| --- | --- | --- |
| 0 to 24 | green | red |
| 24 to 28 | amber | red |
| 28 to 30 | red | red |
| 30 to 54 | red | green |
| 54 to 58 | red | amber |
| 58 to 60 | red | red |

A `junction` and a `streetGrid` with `control signals` do this for all their signals with one setting. Each
signal faces who arrives by its way in and stands across the crossing from them, to their right, its arm over
the lanes they leave by: one who waits at the line looks across at it, as on a real street. `set signalSide near`
stands each on the driver's own corner instead; a way in with no way out across from it (the stem of a tee) has
its own corner either way.

```constructive-3d
use @constructive-3d/streets

add /geo/town streetGrid
set street main
set cross residential
set control signals
set cycle 60
set traffic 0.8
expr /geo/town/time "$T"
add geo
name town
connect /geo/town/geometry /obj/town/geometry
add geo
name lanterns
emission 2 1.7 1.05 1
connect /geo/town/lanterns /obj/lanterns/geometry
add light
name signals
light point
connect /geo/town/signals /obj/signals/points
```

- The street along x has green first. In a grid each crossing is half a round after the next one along, both
  ways, so a car that leaves one crossing on green comes to the next while it is red and waits there.
- `cycle` 0, as it is left alone, keeps the signals as they always were: green along x, red along z.
- A round is 24 seconds or more. 40 to 90 looks like a town.

## Traffic that goes by them

With a `cycle`, what drives in a junction's or a grid's lanes is no longer each stretch's own. It goes by the
signals:

- It waits in a row behind the stop line while its light is red.
- On green it moves off, one after another from the front, and drives through the crossing.
- It drives along the street, each a little slower than the one ahead, and comes to a stand in the row at the
  next crossing, which is red by then.
- Nothing is in a crossing while the street across has green or amber.
- Each car is the same car from crossing to crossing. It comes in at one end of a street and leaves at the other.
- `traffic` is how full the rows are. A tram and a bus go by the signals too, one at a time.
- Those who walk, and the cars at the curb, are as they are without a `cycle` ([life.md](life.md)).

It is worked out from `time` alone, so any frame can be drawn on its own and is the same every time.

Limits, as it stands: nothing turns at a crossing. Where a street does not go on beyond a crossing (a `tee`, a
grid with `edges closed`) what drives comes into being and leaves at the crossing. People on foot do not wait
for a light.

## In a `city`

A `city` with `control signals` gives `signals`: a place for a signal for each way into each junction, across
the junction from who drives up (`signalSide far`; `near` for their own corner), turned to face them. Each
carries `phase`: 0 for the widest street of its junction and the way across from it, 1 for the street that
crosses them. Make one signal for each phase and copy each to its own places with `where`:

```constructive-3d
add /geo/go trafficSignal
set kind mast
set cycle 60
set phase 0
expr /geo/go/time "$T"
add /geo/cross trafficSignal
set kind mast
set cycle 60
set phase 1
expr /geo/cross/time "$T"

add /geo/posts0 copy
set orient horizontal
set where {"phase": 0}
connect /geo/city/signals /geo/posts0/points
connect /geo/go/geometry /geo/posts0/geometry
add /geo/lens0 copy
set orient horizontal
set where {"phase": 0}
connect /geo/city/signals /geo/lens0/points
connect /geo/go/lantern /geo/lens0/geometry
add /geo/glow0 copy
set orient horizontal
set where {"phase": 0}
connect /geo/city/signals /geo/glow0/points
connect /geo/go/fittings /geo/glow0/geometry
```

and the same three for phase 1 from `/geo/cross`. Draw the posts, draw the lenses on an object with an
`emission`, and join each `glow` copy's `points` to a `light`. For one who plans a drive outside the scene, the
package gives the same working: `signalAt(time, cycle, phase)` says `green`, `amber` or `red`.
