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

## Known limits

Said plainly so they are not taken for settings:

- Under a high sun a fog top seen from just over it is a smooth white sea
  with little form. Form shows from about 35 degrees of sun down, and
  from high up at any hour.
- From about 1,800 m a thin ragged strip can show where the far fog meets
  the sky.
- Under a full moon a fog top is bright and even; its swells show less
  than at sunset.
- A street lamp casts no shadow, so its light passes through walls. See
  [town-light.md](town-light.md) for how to make one that does not burn
  the wall beside it.
- Bright stars are a pixel or two across, so they are lost in small
  copies sooner than they would be in a photograph.
