# What a truck carries: `cargoBody`, and the chassis under it

`use @constructive-3d/vehicles`. Pictures:
[docs/vehicles, Parts](https://github.com/constructive-io/constructive-3d/blob/main/docs/vehicles/README.md#parts).

A truck is three things: a cab, a chassis and a load. The load is a part of its own that knows only its size, so
one chassis carries any of them.

| Kind | What it is |
| --- | --- |
| `box` | Ribbed walls, corner posts, a door at the back that rolls up, lamps at the top corners. |
| `flatbed` | A deck of boards, a headboard with a frame over it, stakes in pockets. |
| `tipper` | A steel body with ribs, a gate hung from its top, a hood over the cab, a ram. |
| `tank` | A barrel with dished ends on saddles, hoops, manholes, a walkway and rail, a ladder, pipes and valves. |
| `utility` | Lockers down each side, a well between them, a rack over it. |
| `fire` | Lockers with roll-up doors, a pump panel with its outlets, a bed of hose, a ladder on a rack. |
| `camper` | A house with a room over the cab, a door, windows, a vent and a cooler. |

Set `length`, `width`, `height`, `over` (how far it reaches over the cab), `livery` (`none`, `band`), `detail` and
colours (`color`, `stripeColor`, ...). It stands on the ground about its middle with its front toward +x.

## On a truck

`set load` on a truck (`box-truck`, `flatbed`, `tipper`, `tanker`, `fire-engine`, `ambulance`, `camper`, or any
kind with a `load`) picks one, sized to the room on the frame: `box`, `flatbed`, `tipper`, `tank`, `ladder` (the
fire body), `camper`, `utility`. `loadHeight` is how tall the truck stands with it, and `axles` 1 or 2.

```constructive-3d
add /geo/hauler car
set kind box-truck
set load tank
```

For a body of your own, wire it to `load`. The truck leaves its own out and sets yours on the frame as it is;
`loadPlace` says how much room there is (`length`, `width`, `height`).

```constructive-3d
add /geo/body cargoBody
set kind utility
set length 4.2
add /geo/hauler car
set kind box-truck
connect /geo/body/geometry /geo/hauler/load
```

## The chassis

Behind the cab the truck builds: two rails, axles (a tube with a gear case at its middle) on leaf springs, a drive
shaft, a fuel tank strapped on one side and a battery box on the other, steps to the cab, a guard over the rear
wheels with a flap behind, twin rear tyres, a bar across the back that a car cannot run under, tail lamps and a
plate, and on a heavy truck an exhaust stack.

## What goes wrong

- **A load of your own floats or sinks.** It is set down with its own ground on the top of the frame: build it from 0 up.
- **It overhangs.** It is not scaled: read `loadPlace` and size it to that.
