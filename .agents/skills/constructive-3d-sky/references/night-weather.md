# Three nights over a town: clear, marine layer, damp fog

One town, one clock, three weathers that read apart at a glance, from the
air and from the street. Each is a few lines after `include
skies/clear.c3d`. Nothing else in the scene changes: the same streets,
lamps and far lights.

All three want a town that goes on past the built streets, or there is
nothing for the weather to show or hide. See
[city-lights.md](city-lights.md): two or three `cityLights` (the slope
the camera is on, a city across the valley, a far town), each with the
land wired to its `relief`. Round a `city` that is the city's `country`
output, not its `grid`, or the far towns' lights are under the hills.

```text
world datetime 2026-06-18T21:45:00-07:00
include skies/clear.c3d
view transform standard
view look film
```

## Clear night

```text
world haze density 0.00002
world haze height 1500
```

- From the air: a navy sky with stars, every light a sharp point, the far
  city's towers bright at five kilometres.
- From the street: stars over the roofs, lamps with no halo, lights down
  the hill as far as the hill goes.

## Marine layer

A deck of fog over the town with clear air under it. From over it, a
sea of fog with the town showing where the fog is broken and glowing
where it is whole. From the street, a lit ceiling.

```text
world haze density 0.00006
world haze height 1500

add /geo/fog clouds
set kind stratus
set height 170
set depth 300
set density 1.5
set roll 0.6
set mist 40
set coverage 0.55
set seed 3
set scale 0.3
add geo
name fog
connect /geo/fog/geometry /obj/fog/geometry

# The city under the fog lights its base, and shows through it from over.
connect /geo/valley/points /geo/fog/lights
set /geo/fog/glow 16
```

- `coverage 0.55` with `scale 0.3` leaves gaps a few blocks wide:
  "neighbourhoods emerging". `coverage 1` is a whole sea.
- `glow 1` is the light a town really puts on a cloud, and from over the
  fog at a night exposure it does not show. `glow 16` is a strength
  chosen for the picture. Say so if asked: it is not a measured one.
- `height` is above the scene's zero. Put the base over the highest
  street the camera visits, or that street is in the fog.
- A camera may go down through it ([clouds.md](clouds.md), "A camera
  inside a layer, or over it").

## Damp fog

Fog in the streets, thick in one block and thin in the next, under a
low overcast. Near lamps have halos, far ones are soft glows, and the
fog itself is lit by the town: each block is paler than the one before
it and the end of the street is gone into the glow.

```text
include skies/damp.c3d
world environment town 3
# The town under the lid lights it.
connect /geo/valley/points /geo/sky-damp/lights
```

`skies/damp.c3d` is the whole weather: a fog of 0.02, 80 deep, in
patches, on wet ground, under a lid of overcast at 1200. Put it after
any other sky, in place of `skies/clear.c3d`.

- From the air: the town's plan in the fog. Its main roads are bright
  veins, its middle glows, the land between is dark, and no stars show
  under the lid. Add `world haze banks 0.8` for thin places where the
  lights are sharp ([town-light.md](town-light.md)).
- From the street: the sky is the lit fog, the colour of the lamps and
  with no stars, and the far end of the street is lost in it.
- The fog takes its light from the scene's lamps and far lights
  ([town-light.md](town-light.md), "The fog of a lit street"). The
  street's lamps have to be drawn as `lights` as well as lit, or the
  fog between them is black.
- `density 0.004` is a haze: it gives the blocks their distance and
  leaves the lamps without halos. From 0.012 lamps glow; 0.02 is fog.
- `height` is how deep the fog is. 80 hides the sky from the street;
  30 lets the lit overcast show over the roofs.
- `world haze wisps 0.7` for a film: the fog drifts through the lamps'
  light ([town-light.md](town-light.md)).
- `world wet` darkens and glosses what lies flat
  ([rain.md](rain.md)). How much a road shows it is the road's material.

## What to check

- Draw all three from one camera in the air and one in the street, and
  lay them side by side. If two of them could be mistaken for each
  other, the weather is too weak: change the weather, not the exposure.
- From the air, with no sky in the picture, clear and marine look the
  same under the fog's base. Aim high enough to have the horizon in.
- Look where a cloud meets the far ground. There should be no line. A
  layer is behind the same glow of lamps and far towns as the ground is.
- A lid of cloud over a town seen from the air is heavy to draw. If
  `render` says the graphics card stopped drawing at a picture, it draws
  that picture again by itself ([clouds.md](clouds.md)).
