# Water: `water`

`water` is a surface of water. A kind's waves move it, and a pattern is
its colour and its ripples. It mirrors the sky as sharply as the kind
says.

```text
use @constructive-3d/patterns

add /geo/bay water
set kind harbour
set width 200
set depth 120
expr /geo/bay/time "$T"
add geo
name bay
connect /geo/bay/geometry /obj/bay/geometry
```

The waves run with the node's `time` input, which is 0 with nothing
driving it. The `expr` line runs them with the scene. The edge of the
water stays at its level, to meet a bank.

## Settings

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | `lake` | `pond`, `pool`, `lake`, `river`, `harbour`, `sea`. |
| `definition` | | Water written in the scene, used instead of `kind`. See below. |
| `width`, `depth` | 40, 40 | How much water, about the origin, in metres. |
| `level` | 0 | How high its surface lies. |
| `calm` | 1 | Multiplies the height of every wave: 0 is flat, 2 is rough. To 10. |
| `wind` | 0 | Turns the waves and the flow by so many degrees. |
| `windSpeed` | 0 | How hard the wind blows, 0 to 40 metres a second. Above 0 the kind's own waves are set aside for the sea that wind raises. 3 is a light breeze, 9 a fresh one, 18 a gale. |
| `fetch` | 0 | With `windSpeed`: how many metres of water the wind has crossed. 0 is open sea. A lake or harbour a few hundred metres across has shorter, steeper waves under the same wind. |
| `shore` | `none` | `north`, `south`, `east` or `west`: that edge of the water is a beach. |
| `slope` | 0.03 | With `shore`: how steeply the bed rises to it, 0.002 to 1. 0.03 is a flat sandy beach, 0.1 steep shingle. |
| `rain` | 0 | How hard it is raining on it, 0 to 1. |
| `mirror` | `sky` | `sky`: the sky and its clouds, which costs nothing. `scene`: what stands on and over it as well. The scene is then drawn twice a frame. |
| `cuts` | 64 | How finely the surface is cut along its longer side, 1 to 256. |
| `seed`, `params`, `colors` | | As for a pattern. A kind's colours are `deep` and `shallow`. |
| `resolution` | 256 | Pixels across one tile of its surface pattern. |

Input: `time`. Outputs: `geometry`, `image`, `normal`. A compass bearing
is in degrees: north is −z and east is +x.

`water` does not take `realism`.

## Kinds

| Kind | What it is | Waves |
| --- | --- | --- |
| `pond` | Still water in a garden: dark and green, nearly a mirror. | None. |
| `pool` | A swimming pool: clear pale blue, small quick ripples. | 2, up to 1.6 m apart and 0.012 high. |
| `lake` | Open fresh water under a light wind: blue-grey, low waves. | 3, up to 6 m apart and 0.07 high. |
| `river` | Brown-green water sliding one way, its ripples at 1.2 m a second. | 2, up to 4 m apart and 0.03 high. |
| `harbour` | Sheltered salt water: grey-green, short steep chop from every side. | 4, up to 7.5 m apart and 0.1 high. |
| `sea` | Open sea: deep blue, a long swell with smaller waves crossing it. | 5, up to 46 m apart and 0.8 high. |

Every wave of every kind, with a picture:
[the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#water).

## `cuts`: which waves are built

A wave is built into the surface in full where five of the squares the
water is cut into span it, and not at all under three and a third. So on
wide water only the long waves are built. The rest is left to the ripples
a renderer draws, which do not repeat. Raise `cuts` to build shorter
waves: the catalogue's beach uses 256 on 600 m of water.

## The sea a wind raises

With `windSpeed` the waves are not written out. They are the sea a steady
wind of that speed raises, long waves running near the wind and short
ones to either side. With a `fetch` the sea is young: shorter and
steeper.

| Wind | Metres a second | Waves, trough to crest | Crest to crest | Foam, 0 to 1 |
| --- | ---: | ---: | ---: | ---: |
| a light breeze | 3 | 0.19 m | 7.5 m | 0 |
| a fresh breeze | 9 | 1.7 m | 67 m | 0.415 |
| a gale | 18 | 6.85 m | 270 m | 1 |

There is no foam under 3.5 metres a second.

```text
use @constructive-3d/patterns

add /geo/sea water
set kind sea
set width 2000
set depth 2000
set cuts 256
set windSpeed 9
add geo
name sea
connect /geo/sea/geometry /obj/sea/geometry
```

## A shore

With `shore` one edge is a beach. The bed rises to it, and the waves
shorten, swing round to lie along the beach, grow and break. There is
foam where they have broken, the bed shows through the shallows, and the
swash runs up the sand and drains back.

```text
use @constructive-3d/patterns

# The sand is the scene's own: just under the water's level, stopping near the waterline.
add /geo/sand surfacePattern
set kind sand
set params {"rippled": 0.35, "ripples": 14}
set width 900
set depth 252
add geo
name sand
position 0 -0.05 220
connect /geo/sand/geometry /obj/sand/geometry

add /geo/sea water
set kind sea
set windSpeed 7
set wind 80
set shore south
set slope 0.04
set width 600
set depth 600
set cuts 256
add geo
name sea
position 0 0 -200
connect /geo/sea/geometry /obj/sea/geometry
```

- The waves run the way the kind's water runs, turned by `wind`. Turn
  them toward the beach.
- The water does not hide ground that stands above its troughs. Lay the
  sand just under the water's `level`, and stop it near the waterline or
  keep it deeper than the troughs under the water.

## Rain, and what it mirrors

With `rain` above 0, drops fall on the water: rings that run out and are
gone in a second or so, and far off a duller mirror. 0.2 is a shower, 1 a
downpour.

```text
use @constructive-3d/patterns

add /geo/pond water
set kind pond
set rain 0.6
set width 160
set depth 160
set cuts 96
set mirror scene
add geo
name pond
connect /geo/pond/geometry /obj/pond/geometry
```

`mirror scene` shows houses, lamps, boats or a bridge in the water, each
drawn out toward the eye by the ripples. A renderer that traces rays
mirrors the scene whatever this says.

Rain on the ground is not this node: it is `world wet`, which the `rain`
sky sets and which shows on what is drawn at `realism fine`. See the
[sky skill](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-sky/SKILL.md).

## Water of your own

Set `definition` instead of `kind`.

| Member | Meaning |
| --- | --- |
| `surface` | Required. A pattern, as in [your-own.md](your-own.md): its colour is the water's, its `height` its ripples, its `roughness` how sharply the water mirrors. |
| `waves` | A list of `{ "length", "height", "toward" }`: crest to crest, height above the level, and the bearing it runs toward. Each may add `steep` (0.7) and `speed` (1). None: the surface stays level. |
| `flow` | `{ "speed", "toward" }`: how fast the ripples slide, in metres a second, and the bearing. |
| `chop` | 0 to 1: how rough its small ripples are. 0 is a mirror, 1 open sea. 0.5 left out. |
| `foam` | 0 to 1: how much its crests break into foam. None left out. |
| `spread` | 0 to 1: how widely its ripples' bearings spread. 0 is all one way, as down a river; 1 from every side, as in a harbour. 0.5 left out. |
| `groups` | 0 to 1: how much its waves come in groups, which keeps crests from running in ruled lines. 0.6 left out. |
| `bed` | The colour of its bed at a shore, `"#rrggbb"`. Sand left out. |
| `about` | What it is. |

```text
use @constructive-3d/patterns

add /geo/tarn water
set definition {"about": "A peat tarn: brown, nearly still.", "surface": {"size": 4, "colors": {"deep": "#2a2118", "shallow": "#5a4630"}, "let": {"a": "fbm(@u * 6, @v * 6, 4, 0.55, 0, 6)", "tone": "0.5 + 0.5 * fbm(@u * 3, @v * 3, 3, 0.5, 9, 3)"}, "color": {"ramp": "@tone", "stops": [[0, "@deep"], [1, "@shallow"]]}, "height": "@a * 0.01", "roughness": "0.05"}, "waves": [{"length": 3, "height": 0.02, "toward": 80}], "flow": {"speed": 0.05, "toward": 80}}
set width 60
set depth 40
add geo
name tarn
connect /geo/tarn/geometry /obj/tarn/geometry
```

## What to know

- The water is opaque and does not know the ground under it.
- The Constructive3D viewer mirrors the sky in it; Cycles mirrors the
  scene.
- How the waves, the shore and the rain are worked out:
  [the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#how-the-water-is-worked-out)
  and [the specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#water).
