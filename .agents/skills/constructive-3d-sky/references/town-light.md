# Town light: windows, lamps, and the fog over them

Three things light a town after dark, and each is a line or two.

## Windows

A row of houses gives its glass as an output of its own. Draw it, and the
windows of lived-in rooms come on as it gets dark, some warm, some cool,
some left dark. Not drawn, the windows are open holes.

```text
add /geo/blocks buildingRow
connect /geo/town/lots /geo/blocks/points
add geo
name blocks
connect /geo/blocks/geometry /obj/blocks/geometry
add geo
name glass
roughness 0.1
connect /geo/blocks/glass /obj/glass/geometry
```

Draw the glass by day as well. `building` and `city` give `glass` the same
way.

## Street lamps

A street gives `lanterns`, the lit part of every lamp, and `lamps`, the
place of each light with its colour.

```text
add geo
name lanterns
emission 2 1.7 1.05 1
connect /geo/town/lanterns /obj/lanterns/geometry

add light
name pools
light spot 0 -1 0
light cone 88
light penumbra 1
light intensity 22
connect /geo/town/lamps /obj/pools/points

add light
name spill
light point
light intensity 4
connect /geo/town/lamps /obj/spill/points
```

A lamp is two lights at the same places, because a lantern has a cap: most
of its light goes down and out over the pavement, and a little goes every
way.

- `pools` is a spot looking straight down, as wide as it can be
  (`light cone 88`) and fading from its middle to its edge
  (`light penumbra 1`). It makes the pool across the sidewalk and curb and
  a wash low on a wall beside it. A narrower cone puts a hard-edged tent
  of light on that wall.
- `spill` is a weak point light for what the lantern throws on the walls
  about it. Keep it a fifth or less of the pool.
- Do not use one strong point light for a lamp. A wall beside the lamp is
  nearer than the pavement under it, comes out brighter than the pavement
  and burns to white: at `light intensity 60` a pale wall two metres off
  loses its colour and its boards.
- `emission` is how bright the lantern itself looks. About 2 leaves its
  cap and post readable; 5 burns it out to a ball.
- A light object connected to `lamps` puts a light at every lamp. The
  template may be a point or a spot; a spot's aim does not move the
  places. A point may give its own `color` and `intensity`.
- A town has hundreds of lamps. Of each light object the sixteen nearest
  the camera are lights and the furthest of those are dimmed, so none
  goes out all at once as the camera moves. A lamp further off is seen by
  its lantern.
- Lamps cast no shadow unless given `light shadow on`, and that is too
  much for a whole town: a lamp's light passes through a wall to what is
  behind it. The downward pool keeps most of it on the ground.

## Lamps lighting the cloud from beneath

A layer with depth takes `lights`: points where the lamps under it are.

```text
connect /geo/town/lamps /geo/fog/lights
```

With a sky by name the fog is `/geo/sky-marine-1`:

```text
include skies/marine.c3d
connect /geo/town/lamps /geo/sky-marine-1/lights
```

- From the street the fog over a town is a dim ceiling the colour of its
  lamps. With no town it is black.
- From over the fog there is a soft patch where the town is: dimmer the
  thicker the fog, as wide as the town and the fog's height together.
  Where there are no lamps, over the sea, it stays dark. Streets are not
  seen through thick fog.
- It comes on as windows do, by how dark it is out.
- `glow` on the layer is how strong, 1 as it comes and 0 for none. At 1
  the patch shows on a night with a thin moon or none. Under a full moon
  the fog top is far brighter, and it takes about 10 to show beside it.

Any points will do, so a city wider than the streets you draw can still
light its fog. Give places by hand or from a scatter, each with a colour:

```text
add /geo/districts attributeSet
set points [[0,0,0],[400,0,-300],[900,0,200]]
set attributes [{"name":"color","value":[1,0.74,0.46]}]
connect /geo/districts/points /geo/fog/lights
```

Points may be a list, a thing with `points` or `samples`, or a points
primitive. One that gives no `color` is the warm white of a street lamp.
Each point stands for the town about it as well as its own lamp: light off
the street, and the windows, signs and cars near it. Many points close
together make one broad patch; separate clusters make separate pools.

How it is worked out:
[A town under cloud](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#a-town-under-cloud).
