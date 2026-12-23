# A town's lights from far off: `cityLights`

A town across a valley at night is read at a glance, and not one house of
it is made out: where its middle is and how tall, which way its roads go
out, where people live and where they work. All of that is in how its
lights lie. `cityLights` (in `@constructive-3d/patterns`) gives a town's
lights laid out that way, from a seed. Nothing is built, and thousands of
lights are one thing to draw.

```text
use @constructive-3d/patterns

add /geo/land relief
set width 24000
set depth 24000
set cell 40
set hills 1100
set beyond 2800
add /geo/floor ground
set width 24000
set depth 24000
connect /geo/land/grid /geo/floor/relief
add geo
name floor
connect /geo/floor/geometry /obj/floor/geometry

add /geo/city cityLights
set seed 3
set size 4400
set centre 0.8
set roads 6
connect /geo/land/grid /geo/city/relief
# Its lights: a geometry object draws them. No `emission` is wanted: each light has its own strength.
add geo
name city
connect /geo/city/lights /obj/city/geometry
# Its tall buildings as plain dark boxes, so the lights behind them are hidden and a skyline is seen.
add geo
name towers
diffuse 0.03 0.03 0.035 1
connect /geo/city/geometry /obj/towers/geometry
```

## What is in it

| District | What its lights are |
| --- | --- |
| `homes` | Windows along streets, one or two to a house and most houses dark; warm, a few white, a few the blue of a screen; each a different strength. A dim lamp here and there along each street. One neighbourhood's streets lie one way and the next's another, one has sodium lamps and the next white, and more people are up in one than another. Gaps where nothing is built. Thinning toward the edge, and further out along a road than between two. Near the middle they are flats, lit several floors up. |
| `centre` | Buildings that stand up, tallest toward the middle. Each is lit a floor at a time up its faces, in one colour of light through the building; shops at its foot, brighter and some of them signs; some with a lit crown; the tall ones with a red lamp on top. |
| `shops` | Along the main roads in town: at ground level, brighter than a house, some coloured signs. A brighter group every few hundred metres, where a road crosses. |
| `works` | A few yards, each a tight group of strong lights on masts in one colour, with wide dark ground between. No houses among them. A chimney with red lamps up it. |
| `roads` | The main roads out from the middle: an unbroken chain of lamps through the town, one in three beyond it, and on into the dark to twice the town's radius. A road part of the way round a large town. |
| `outlying` | Groups of houses out along the roads, with dark land between them and the town and a lane of lamps joining each to its road. Single houses further out, a lit window and sometimes a yard lamp. |

Every place carries `district` in its `attributes`.

## Settings

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `seed` | 0 | Another town. |
| `size` | 4000 | How far across the built land is, in metres (200 to 20,000). Roads and outlying houses go out as far again. |
| `centre` | 0.5 | 0 to 1. At 0 a village with no tall building. At 1 a city: towers to 280 metres in a town five kilometres across. |
| `suburbs` | 0.5 | 0 to 1: how many outlying groups and single houses. |
| `works` | 0.5 | 0 to 1: how many works. |
| `roads` | 5 | How many main roads go out (0 to 12). With none there are no shops along them. |
| `lit` | 0.4 | The share of houses with someone up. Lower it for late at night. |
| `fill` | 0 | 0 to 1. At 0 the town thins from its middle on, and most of its land is dark. At 1 it is built up evenly out to its edge, every street lit along its length: a city that has filled its valley. Use 0.7 to 1 for anything seen from the air. |
| `most` | 20000 | No more lights than this (to 60,000). A town that would have more is thinned, every district alike. |
| `x`, `z` | 0, 0 | Where the town's middle is on the land. The places given are the land's. |
| `clear`, `clearX`, `clearZ` | 0 | No lights within `clear` of that place: where a scene has built streets of its own. |
| `steep` | 0.3 | Nothing stands on ground steeper than this (a rise over a run). 0 is no limit. |

Input `relief`: the land's grid. Lights stand at its heights, and hills
hide the ones behind them.

**The grid must be the land that is drawn.** Round a `city`, wire the
city's `country` output (all its land, out to `around`), not its `grid`:

```text
connect /geo/city/country /geo/valley/relief
```

`grid` ends at the town's own edge. A far town stood on it is at the
height of that edge wherever it is, and the drawn hills bury most of its
lights: only its towers show, a skyline floating over black land. If a
town across a valley shows towers and no houses, this is why.

Outputs: `lights` for a geometry object; `points`, the same places with
`color`, `intensity`, a window's `normal` and `district`; `geometry`, the
tall buildings as one mesh of plain boxes; `towers`, each building's
`position`, `turn`, `width`, `depth` and `height`.

## Three distances, one picture

- **Near**, where the camera stands: build it. A `city` with its houses,
  its glass and its lamps as real lights
  ([town-light.md](town-light.md)).
- **Further off**, where houses are still shapes: a `city` at
  `detail mass`, with window places copied to its `sites` and drawn as
  far lights ([town-light.md](town-light.md), "A town seen from far
  off").
- **Far**: `cityLights`, and the sky's glow over it.

Use `clear` to keep the generated town out of what is built, and `x` and
`z` to stand a second, smaller town where the built streets are, so the
slope under the camera is houses all the way down. A neighbourhood on a
hill over a valley city is two `cityLights`: the city (`size 4400`,
`centre 0.8`) and the slope (`size 1500`, `centre 0`, `works 0`).

## What draws them

- **Strengths** are in the units of a `light intensity`: about 8 for a
  window, 7 for a street's lamp, 20 for a main road's, 16 to 30 for a
  shop, 50 to 110 for a floodlight. At 1600 x 900 a window is seen to
  five kilometres through a 40° view.
- **Its light on the land** is worked out from the lights too
  (`townMap` in `packages/threejs/src/lamp-pools.ts`): a faint glow on
  the ground that goes on from one light to the next, brighter along
  the main roads and where shops stand, dark where nothing is built.
  Nothing is set. It shows from 150 units off the eye. The land has to
  be there: an object drawing the land the lights stand on.
- **The glow over it** is worked out from the lights, in their colours,
  and is brightest over the middle and low: the sky overhead stays
  dark. Set `world environment town` low (0.5 or less) and let the
  lights do it. More `world environment dust` is more glow.
- **The land beyond it** is seen through that glow, so the hills behind
  a town are paler than the ones before it.
- **The glow round a light** is the haze's: nothing in clear air, a soft
  light about the middle of town, most of the lamp in fog.
- **Near lights are larger, not brighter.** Nothing is a disc.
- A window is seen from in front. From high overhead a town of windows
  is dimmer than from the side, and its lamps and shops are what show.
- Dim far lights lose their colour under `view look film` at night, as
  everything dim does there. The bright ones keep it.

## A night sky over a town

The stars and a town in one picture is a matter of exposure, as it is
with a camera.

- `view look film` meters the picture as an eye in the dark has it. With
  a town in view it closes down for the town, the stars go faint, and
  the glow is silver, because it is dim.
- A fixed exposure is a long exposure: `view exposure 3` for a dark sky
  or a small town (the glow comes out warm, the sky blue-black, the
  Milky Way shows); `view exposure 1.5` for a city. A city at 3 is
  overexposed, as it would be.
- To compare a sky with and without a town, fix the exposure. The meter
  hides the difference.
- For the Milky Way over a town: no moon, the town small (`size` under
  2500, `lit 0.3`) and five kilometres or more off, the camera high,
  looking toward the galaxy's middle (south, a summer night after
  midnight, at this latitude), four fifths of the picture sky.

## Pictures to check it by

- From a hill over it, through a 40° to 50° view: the roads should read
  as lines, the middle as the brightest place, the edge as ragged.
- Through a long lens (13°) at the middle: a skyline, with dark shapes
  between lit floors.
- From above: roads as chains out from the middle, works as a few bright
  knots, outlying groups joined to their roads.
- From the air over a built town with far towns round it: the far town
  should be joined to the near one by lit roads and houses, with no
  black band between, and the ground under the lights faintly lit. A
  band of black land with towers beyond it is lights buried by the land
  (see `relief` above). Dots on black with wide gaps is a town that
  thins: raise `fill`.
- Tilted up, at one fixed exposure, with the lights and without: the top
  of the sky should be nearly the same in both, and the horizon over
  the town much brighter.

How the lights are drawn:
[Lights seen from far off](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#lights-seen-from-far-off).
