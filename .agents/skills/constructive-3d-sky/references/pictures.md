# Pictures of a sky: cameras, drawing, checking

## Cameras that show it

One unit is a metre and +Y is up. -Z is north and +X east.

| View | Camera | For |
| --- | --- | --- |
| Just over a fog top | `position 0 560 0`, `camera lookat -7290 -70 -6845`, `fovy 45`, `znear 20` | The floor of cloud to the horizon, land standing in it. |
| From high up | `position 0 1800 0`, `camera lookat -7290 -500 -6845`, `fovy 45`, `znear 20` | The fog's billows as texture, the shape of the land. |
| Straight down on a town | `position 0 1800 0`, `camera lookat -700 0 -700` | Town light through fog. |
| On the street | `position 0 1.7 0`, `camera lookat -200 14 -180`, `fovy 45`, `znear 0.5` | The underside of cloud, lamps, windows. |
| Looking up from the street | the same, `camera lookat -200 60 -180` | The cloud overhead. |

Always `zfar 120000`. Look toward the sun for a sunset and away from it
for cool, even light. Tilt up for stars: most of a level view is horizon,
where the air hides them.

## Drawing

```sh
constructive-3d check scene.c3d
constructive-3d render scene.c3d --frames 0-0 --out out --size 1600x1000
```

A sky picture with fog takes a minute or two. To see where a layer's
cloud is, draw a cut through it in place of the picture (white is thick
cloud, black none):

```sh
constructive-3d render scene.c3d --frames 0-0 --out cut --cloud-cut "400 0 0 3000"
```

That is a level cut at 400 m, centred on the origin, 3,000 m each way.
`"x1 z1 x2 z2 low high"` is an upright cut between two places.

`--gpu` draws on the machine's graphics card, hundreds of times faster, and
draws the same sky: the same clouds in the same places, the same shadows
under them, the same patches of fog. That holds because every piece of
noise takes its numbers from `gridNumberShader` (whole-number arithmetic,
`packages/threejs/src/grid-number.ts`). The sine of a large number gives
different digits on different cards: do not use it for noise. To check a
change, draw one frame both ways and compare:

```sh
constructive-3d render scene.c3d --frames 0-0 --out soft
constructive-3d render scene.c3d --frames 0-0 --out card --gpu
```

The two should differ only along edges, a pixel wide. (One thing is still
on the old noise: the colour of the floorboards seen through a window.)

To move through a day, set `world timescale` and draw a range of frames,
or draw the same scene at several `world datetime` values with everything
else held.

## Checking a picture

Open it at full size. Then:

- **Edges.** Where fog meets land there should be no hard line. If there
  is, the layer's `mist` is 0.
- **Repeats.** No pattern should be seen twice. Change `seed` or `scale`.
- **White and black.** Midday cloud is white with a little form in it.
  Night land without a moon is nearly black. Neither is a fault.
- **Colour at dusk.** Low fog cools before high cloud does. Both the same
  colour means the time is before sunset or well after it.
- **Stars** are small. A copy of a night picture made smaller loses most
  of them unless it is averaged in linear light, and compressed sheets
  lose more. Show a crop at full size beside any small copy.
- **Compare like with like.** Same camera, seed, weather and exposure,
  one thing changed.
- **A film: look for jumps.** Measure how much each frame differs from
  the one before, and open the frames either side of the largest steps.
  A walk changes every frame a little; a step three times the usual is
  something switching (a level of detail, a lamp, a shadow), and it
  repeats exactly when the two frames are drawn by themselves.
  `render --report` says how the exposure went, and its largest step:
  [exposure-and-look.md](exposure-and-look.md), "Exposure through a film".
- **A street at night is judged from the sidewalk,** at a walk: see the
  streets skill, [life.md](../../constructive-3d-streets/references/life.md),
  "Walking down it".

## The reference sunset

One picture is kept to hold every change to the sky against:
`docs/examples/sky-sunset-over-fog.c3d`, drawn at 1600x1000 as
`docs/gallery/reference/sky-sunset-over-fog.jpg`. It is the sun going
down behind a ridge on 18 June 2026 at 20:26, from 1,800 m over a fog
170 to 470 m deep.

After a change to the sky, a cloud kind, fog, haze, mist or the look,
draw it again and compare:

```sh
constructive-3d render docs/examples/sky-sunset-over-fog.c3d --frames 0-0 --out out --size 1600x1000
```

```python
import numpy as np
from PIL import Image
new, kept = (np.asarray(Image.open(p).convert('RGB')).astype(float)
             for p in ('out/shot-0001.png', 'docs/gallery/reference/sky-sunset-over-fog.jpg'))
print(abs(new - kept).mean())                 # 0.6 when nothing has changed (the kept one is a JPEG)
luma = new @ np.array([0.2126, 0.7152, 0.0722])
thin = np.median((luma[:-2] + luma[2:]) / 2 - luma[1:-1], axis=1)
print(thin[212:232].max())                    # 1.0: no thin dark row where the fog meets the sky
line = np.median(np.minimum(luma[:-2], luma[2:]) - luma[1:-1], axis=1)
print(line[212:232].max())                    # 0: no row darker than both its neighbours
```

What it should keep, by eye at full size:

- The near slopes come out of the fog warm and sharp; the smaller peaks
  behind them go pale into the haze. That difference is what says how
  high the camera is.
- The sun's glow goes down into the far fog by degrees. No level line
  under the sun, no dark row at the horizon, no ragged strip.
- The fog's swells are lit from the sun's side and shaded on the other,
  with no pattern seen twice.
- High cloud is pink where the low fog has begun to cool.

A mean difference over 1.5, a thin row over 2, or a row darker than
both its neighbours by over 1, is a change to look at. (The first of the
two row measures reads half the height of a plain step as well, and the
fog does meet the sky in a step of a few levels: by day it is paler
than the sky at the horizon. The second reads only a line.) If the change is meant, draw the picture again, look at it at full
size, and replace the kept one in the same pull request, saying why.
The horizon is the place faults have shown: a pixel the horizon runs
through is only part fog, and tilting the camera a tenth of a degree
moves it to a different row, so check a few tilts as well
(`camera lookat -7290 -500 -6844`, then `-480`, `-520`). And check it
at 13:10 as well as at sunset: a fault that is lost in the sunset's glow
shows at noon. The five tilts kept as a check, with the scene's
`world datetime` set to `2026-06-18T13:10:00-07:00`, are the lookat
heights `-480`, `-493`, `-500`, `-507` and `-520`: the horizon then
falls on rows 224.8, 223.2, 222.3, 221.5 and 219.9 of 1000, so it is
tried in the middle of a row and on the line between two. The row
darker than both its neighbours (the `line` measure above, taken over
the twenty rows round each horizon) reads 0.00, 0.00, 0.00, 0.00 and
0.07. Two have been found there. A pixel the horizon runs
through was drawn with its direction turned round, which left a dark row
under a setting sun at some tilts. And a fog's sheet that stopped a
thousand kilometres out left a row of sky under the horizon from 1,800 m
up; it goes on now to 25,000 times its reach.

## Known limits

Said plainly so they are not taken for settings:

- Under a high sun a fog top seen from just over it is a smooth white sea
  with little form. Form shows from about 35 degrees of sun down, and
  from high up at any hour.
- Under a full moon a fog top is bright and even; its swells show less
  than at sunset.
- Only the two street lamps nearest the camera cast shadows, and only if
  their lights are told to; any other lamp's light passes through walls.
  See [town-light.md](town-light.md) for that, and for a lamp that does
  not burn the wall beside it.
- Bright stars are a pixel or two across, so they are lost in small
  copies sooner than they would be in a photograph.

## The reference night

`docs/examples/sky-milky-way.c3d`, drawn at 1600x1000 as
`docs/gallery/reference/sky-milky-way.jpg`: the Milky Way rising over a
dark plain in the Atacama on a moonless night, its centre 32 degrees up,
the exposure fixed four stops open. Draw it again after any change to the
stars, the night sky or the look. What to find in it: the band running up
from the horizon with a dark lane along its middle and a bright cloud
below the lane; the Scorpion with its orange chief star in the middle of
the picture; two bright stars close together at the upper right, each
with a soft glow; no patch of the band showing as squares.

