# `clouds`: one layer of cloud or fog

A layer is a pattern whose `alpha` is where there is cloud. It is drawn in
the sky behind everything else, lit by the time of day, and casts no
shadow. A layer with depth is walked as a volume: level bases, heaped or
rolling tops, sides, and it shades itself.

```text
use @constructive-3d/patterns
add /geo/sky clouds
set kind cumulus
set coverage 0.5
add geo
name clouds
connect /geo/sky/geometry /obj/clouds/geometry
```

## Settings

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | `cumulus` | `cumulus`, `stratocumulus`, `altocumulus`, `cirrus`, `stratus`, `overcast`, `towering`, `puffs`, `nimbus`, or `definition` for a pattern of your own with an `alpha`. |
| `coverage` | the kind's own | How much of the sky it fills, 0 to 1. |
| `softness` | the kind's own | How far its edges fade, 0 to 1. |
| `height` | the kind's own | Height of its base, in metres. |
| `depth` | the kind's own | Base to top, in metres. 0 is a sheet with no depth, as `cirrus` is. |
| `scale` | 1 | Larger makes every cloud larger. |
| `seed` | 0 | Another sky of the same kind. |
| `wind`, `speed` | 270, 0 | Where the wind blows from, as a compass bearing, and how fast in metres a second. The layer drifts with the node's `time` input. |
| `heap` | the kind's own | 0 to 1: how heaped. 1 is a dome on a level base. |
| `density` | the kind's own | How much light it stops. Under 1 thinner and softer; over 1 firmer, darker beneath. |
| `fuzz` | the kind's own | 0 to 1: how far a cloud thins away from its middle. 0 is a firm skin. |
| `roll` | the kind's own | 0 to 1, with depth: how much the top rolls. 0 level; toward 1 a sea in long swells with billows on them (`stratus` is 0.6). |
| `mist` | the kind's own | With depth: the height in metres over which the top thins into the air. With it far cloud pales into the sky and a hill in fog has no waterline. |
| `wisps` | 0 | 0 to 1, with depth: how much the cloud is banks and thin air inside, tens of metres across, with a humped top. For fog among houses: see "Fog in a street" below. |
| `glow` | 1 | With depth and `lights`: how strongly the lamps under it light it. 0 is not at all. See [town-light.md](town-light.md). |
| `fall`, `shear`, `veer` | the kind's own | With no depth: falling ice, each cell a tuft with a hooked tail (`cirrus` is 1800, 0.004, 18). |
| `opacity` | 1 | Thinner cloud, 0 to 1. |
| `horizon` | the kind's own | 0 to 1: how much of the layer holds to the horizon. 1 meets it as one grey, as `stratus` does. |
| `reach` | 40 | How far the layer goes, in heights. |
| `resolution` | the kind's own | Size of its image: 256, and 512 for `cirrus`. |
| `colors` | | `lit` and `base`: the cloud in the light, and under its thick middle. |

Inputs: `time` (for drift) and `lights` (points under it, see
[town-light.md](town-light.md)). Output: `geometry`.

Each kind's own values and a picture of each are in
[the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#clouds).

## Choosing a kind

| Want | Kind | Notes |
| --- | --- | --- |
| Fair-weather heaps | `cumulus`, `puffs` | `coverage` 0.3 to 0.5. |
| A tall heap | `towering` | Seen best from the side at a distance. |
| A lumpy low sheet | `stratocumulus` | `coverage` 0.6 to 0.7 is a broken sky. |
| Small high cells | `altocumulus` | A mackerel sky. |
| Ice wisps | `cirrus` | A sheet with no depth; keep `coverage` near 0.3 to 0.55. |
| Fog or a grey lid | `stratus`, `overcast` | `stratus` with `depth` is fog you can stand in or over. |
| Rain cloud | `nimbus` | Dark and deep. The `storm` sky uses it. |

## Layers

Give each layer its own node, object, `height` and `seed`. Low to high is
the usual order: fog or heaps, a middle sheet, cirrus. Two layers of one
kind need different seeds or they line up.

## A fog sea, with land standing in it

Fog is `stratus` with depth. Base at 170 m and 300 m deep puts its top at
470 m. A camera over the top sees a floor of cloud; one under the base
stands in clear air under a grey lid.

```text
add /geo/fog clouds
set kind stratus
set height 170
set depth 300
set density 1.5
set roll 0.6
set mist 40
add geo
name fog
connect /geo/fog/geometry /obj/fog/geometry

# A ridge that stands out of the fog.
add /geo/land relief
set width 30000
set depth 30000
set cell 40
set hills 850
set ridge 9000
set ranges 1
set erosion 1
set seed 9
add /geo/country ground
set width 30000
set depth 30000
connect /geo/land/grid /geo/country/relief
add geo
name country
connect /geo/country/geometry /obj/country/geometry
```

- `mist` is what loses the foot of a hill by degrees. At 0 the fog meets
  land in a hard line, like water.
- `roll` gives the top its swells. `density` over 1 makes the top firmer
  and the street beneath darker.
- A little `world haze` (`density 0.00006`, `height 1500`) lets the far fog
  pale into the air. The `marine` sky sets it.

## Fog in a street

A kind's layer is even inside: right for a deck seen from the air, and a
grey slab when it lies among houses. `wisps` makes it banks and thin
air, and with `speed` and the scene's clock the banks come through.

```text
add /geo/fog clouds
set kind stratus
set height 26
set depth 50
set density 1.5
set roll 0.5
set mist 12
set coverage 0.6
set scale 0.3
set wisps 1
set wind 250
set speed 8
expr /geo/fog/time "$T"
add geo
name fog
connect /geo/fog/geometry /obj/fog/geometry

# The street's own lamps light it from inside.
connect /geo/city/lamps /geo/fog/lights
set /geo/fog/glow 2
```

- Put the layer's base and top across the heights the streets stand at:
  the streets over its top are clear, those under its base have a lit
  ceiling, and between them the fog is on the ground.
- From a little over the roofs it reads best: humps and hollows, a
  lower street's lamps showing through a thin place, back gardens
  filled. In twelve seconds at `speed 8` a hollow closes and a bank
  comes over the next street.
- `glow 2` with the street's `lamps` is enough at dusk. More makes the
  fog one cream sheet with nothing in it.
- At the blue hour the fog's own shape shows by the sky's light. Later
  only what the lamps light of it shows.
- Draw films of it with `--fps` the same as the film's, or the clock and
  the drift do not agree with the camera's.

## A camera inside a layer, or over it

A camera may fly through a layer with depth: down through a fog onto a
lit town, or between heaps. Nothing is set for it. What to know:

- Near things are clear and far things are lost, by how much cloud lies
  before each. Lamps under the fog show through its lowest metres first.
- From under a layer with depth, what stands up into it goes into it: a
  hill behind the town with its head in the fog pales from the fog's base
  up, and a far ridge behind the fog is not drawn against it. So coming
  down out of a fog nothing appears all at once. Check it at the two
  pictures either side of the fog's base: the far land should be the same
  in both. (Nothing reaching the base, nothing more is drawn: a street
  under heaps is as it was.)
- It is the most work a picture asks of a graphics card: every pixel that
  looks at the layer walks it. A layer with depth is drawn a band of the
  picture at a time and each band is waited for (`LAYER_BAND` and what
  follows it in `packages/threejs/src/geometry.ts`), and an eye that is
  itself in cloud walks it in longer steps. Without the bands a card was
  given seconds of work in one piece, gave it up, and every picture after
  was black. That is so from under a layer too: a lid of overcast over a
  town seen from the air costs as much to draw as the town.
- Of each band a sixteenth of the pixels is drawn first, spread evenly
  over it, and timed. The rest is drawn whole if that is quick, and
  otherwise in pieces of as many rows as take a tenth of a second; after
  each piece the card is left alone for half the time it took. All of it
  matters. How much work a band is cannot be told from the band before:
  the rows that look along a fog toward the horizon are many times the
  work of the rows under them, and a band sized by the last one's time
  made a card give up at the horizon of a thin fog. And a card gives up
  after about two seconds in which it did nothing but one page's work,
  whether that was one piece or twenty short ones sent back to back: a
  film down through a fog over a town stopped for good at the one picture
  where the town's near buildings arrived while the eye was in the fog
  (their windows mirror the street, which is the scene drawn six more
  times, fog and all), and drew once the bands were rested between. A
  picture from inside a fog takes about half as long again for it.
  Nothing is set.
- A card may still give up now and then when another program is drawing
  a long film on it at the same time. `render
  --gpu` then says `the graphics card stopped drawing at picture N of M:
  drawing it again`, starts its browser afresh and goes on from that
  picture. Nothing is to be done, and the pictures are the same. If it
  stops after four more tries at one picture, wait for the other program
  or draw smaller; `--frames N-...` takes a film up from picture N.
- Two renders on one card at once are what makes it give up: a film
  through a layer lost the same run four times while stills were drawn
  beside it. Draw one thing at a time, and check a finished film for
  black frames all the same (the mean level of each frame, and the
  largest step between two).
- Draw a long film through a layer in runs of fifty or sixty pictures
  (`--frames 1-60`, `61-120`, each to its own folder). `render` writes
  its pictures when a run ends, so a run that fails keeps none of them.
- A black picture is never a dark one. Check the largest value in it: a
  night inside fog is about 20 of 255 all over, not 0.
- To check a change to the walk, compare a picture from inside before
  and after, and the pictures from under and from over a layer too:
  those must not change at all.
- A layer is behind the light that is in the air before it, as a hill
  is: the glow of the scene's far towns, and the glow of the lamps near
  the camera in a haze. Nothing is set. By day and in clear air it is
  nothing. (Without it a lid of cloud over a lit, hazy street was a dark
  ceiling ruled off above the pale far ground.)

## What to expect of the light

- A low sun is where a fog top shows its form: from about 35 degrees of
  sun down, every swell has a lit side. At sunset the top is rose and the
  hollows lavender.
- Under a high sun a fog top is a smooth white sea. That is how it is
  drawn now, not a setting to fix: light travels further in this fog than
  its swells are deep.
- A cloud keeps the sun after the ground has lost it. High cloud stays
  pink over fog that has already gone blue.
- By night a layer is lit by the moon if there is one, and from beneath by
  a town if it is given the town's lamps.
