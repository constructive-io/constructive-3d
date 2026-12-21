# Car lamps: `carLamp`

`use @constructive-3d/vehicles`. Every kind with a picture:
[docs/vehicles, Parts](https://github.com/constructive-io/constructive-3d/blob/main/docs/vehicles/README.md#parts).

A lamp of a car as a part of its own, standing with its face toward +x. It is built of what a lamp is built of, so
it reads as a lamp when it is off: a dark housing, a bright reflector, a bulb or a lens, and a clear cover.

| Kind | What it is |
| --- | --- |
| `round` | A bowl of a reflector with a bulb, behind a domed lens: an old car's headlamp. |
| `rectangular` | The same in a box with round corners. |
| `projector` | Two lens eyes on a bright backplate. |
| `led` | A thin bar of light with a row of elements. |
| `tail`, `tail-round` | Red glass with the brake, the turn and the reversing lights standing in it. |
| `indicator` | An amber lens. |

Set `width`, `height` and `depth`, `detail` (`low` to `fine`) and colours by name. `geometry` is the lamp; `glass`
is its clear cover, to connect to an object that is partly solid.

## On a car

A sculpted `car` builds its headlamps and tail lamps from these, by its `lamps` (`block`, `slim`, `round`). To use
one of yours for the headlamps, wire it to `lamp`: the car leaves its own out and stands yours in each opening,
scaled to the opening's height and mirrored on the right. `lampPlaces` gives the openings (`width`, and `radius`
for half the height).

```constructive-3d
add /geo/eye carLamp
set kind round
add /geo/mine car
set kind sedan
set shape sculpted
connect /geo/eye/geometry /geo/mine/lamp
```

## What goes wrong

- **The cover does not show.** On the car it is drawn with `glass clear`, as part of the car's `glass` output.
- **Lamps do not light the street.** They are lenses, not lights: put a `light` where one should shine.
