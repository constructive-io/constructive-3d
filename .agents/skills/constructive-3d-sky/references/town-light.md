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
name lamps
light point
light intensity 20
connect /geo/town/lamps /obj/lamps/points
```

- `emission` is how bright the lantern itself looks. About 2 leaves its
  shape readable; 5 burns it out to a ball.
- One light object connected to `lamps` puts a light at every lamp. A
  point may give its own `color` and `intensity`.
- A town has hundreds of lamps. The sixteen nearest the camera are lights
  and the furthest of those are dimmed, so none goes out all at once as
  the camera moves. A lamp further off is seen by its lantern.
- A lamp here is a bare point light: it shines the same in every direction
  and casts no shadow unless given `light shadow on`. A wall beside a lamp
  is nearer than the pavement under it and comes out brighter. Keep
  `light intensity` low enough that the wall keeps its colour: about 20.
  At 60 a pale wall two metres from a lamp burns out to white.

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
