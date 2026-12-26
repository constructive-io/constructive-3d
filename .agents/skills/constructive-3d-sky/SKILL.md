---
name: constructive-3d-sky
description: Put a sky over a Constructive3D scene. Use for weather by name, layers of cloud and fog, a real time of day with its sun, moon and stars, dusk and night exposure, and a town's lamps lighting the cloud over it.
---

# Skies, cloud and the time of day

Everything here is worked out from a place, a date and a seed: no pictures
of skies, no HDRIs. Use it with the
[scene skill](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-scenes/SKILL.md),
which covers writing and checking a `.c3d` file.

Use the [realism skill](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-realism/SKILL.md)
to compare the sky's lighting, exposure and weather in the intended renderer.

Each asset has its own reference. Read the one you need:

| Asset | Reference | What it is |
| --- | --- | --- |
| A sky by name | [references/skies.md](references/skies.md) | The weather in one line: `include skies/marine.c3d`. |
| `clouds` | [references/clouds.md](references/clouds.md) | One layer of cloud or fog: every setting, layering, a fog sea. |
| Day and night | [references/day-and-night.md](references/day-and-night.md) | The clock, the sun, twilight, the moon, the stars. |
| The film look | [references/exposure-and-look.md](references/exposure-and-look.md) | Metering, a fixed exposure, the grade. |
| Town light | [references/town-light.md](references/town-light.md) | Windows, street lamps, headlights, the glow of lamps in fog, and lamps lighting the cloud from beneath. |
| `cityLights` | [references/city-lights.md](references/city-lights.md) | A whole town's lights from far off, by district, from a seed; its skyline, its glow, a night sky over it. |
| Three nights over a town | [references/night-weather.md](references/night-weather.md) | Clear, marine layer and damp fog over one lit town: the lines for each, and what each looks like from the air and from the street. |
| Rain and wet ground | [references/rain.md](references/rain.md) | `world rain`: rain falling through the lamps. `world wet`: the ground after it. `world wet mirror`: signals, headlamps and windows mirrored in a wet road. |
| Pictures | [references/pictures.md](references/pictures.md) | Cameras that show a sky, drawing it, checking it, known limits. |

## The shortest sky that works

A place, a date and time, and a sky by name. The time of day is the
scene's own, so the same file has its noon, sunset, dusk and night.

```text
use @constructive-3d/patterns

world origin 37.7749 -122.4194 10
world timezone America/Los_Angeles
world datetime 2026-06-18T20:26:00-07:00
include skies/marine.c3d
view transform standard
view look film

s Cam0
position 0 560 0
camera lookat -7290 -70 -6845
fovy 45
znear 20
zfar 120000
```

That is a fog sea at sunset seen from 560 m, over the fog's top at 470 m.
Change the time to `13:10` for midday, `21:45` for the end of dusk,
`01:00` on the 19th for a night with no moon, or the date to
`2026-06-29T23:45` for a full moon.

## Rules that keep a sky right

1. **Give the scene a place and a date.** `world origin` then
   `world datetime` with an offset. Only a scene with both has a real sun,
   a twilight, a moon with its phase and the stars in their places. A sun
   put up by hand (`world environment elevation`) never sets.
2. **Use the worked-out sky.** `world sky on`, `world sky lighting on`,
   `world environment nishita`, `world sun on`. A sky by name sets all four.
3. **Draw sky pictures with `view transform standard` and `view look film`.**
   The film look meters the picture and follows dusk down. Without it a
   night scene is shown as its light is, which is dark.
4. **A layer is a node and an object.** `add /geo/NAME clouds`, set it,
   then `add geo`, `name`, and `connect /geo/NAME/geometry /obj/NAME/geometry`.
   Several layers are several nodes.
5. **Keep the weather still when comparing moments.** Hold `seed`, `wind`,
   `speed` and the camera, and change only `world datetime`. For
   comparing light, fix the exposure with `view exposure STOPS`.
6. **Do not switch night on.** Nothing is: the moon, the stars and the glow
   of the air come out by their own strengths as the sun goes down. Do not
   add a light for the moon or raise `world sky intensity` to see by.
7. **Set a far `zfar` and a `znear` to suit the height.** `zfar 120000`
   reaches the horizon; `znear 20` from the air, `0.5` on a street.

## Check it

```sh
constructive-3d check scene.c3d
constructive-3d render scene.c3d --frames 0-0 --out out --size 1600x1000
```

Look at the picture at full size before trusting it. See
[references/pictures.md](references/pictures.md) for what to look for and
what is known not to be right yet.

The full reference is the [specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md)
(its World section) and the [patterns catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#clouds),
which has a picture of every kind of cloud and every sky.
