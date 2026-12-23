# Many things from one making

A scene with a thousand things in it should store a handful. There are three ways, in order of how much each
place may differ.

| Each place has | Use | Stored |
| --- | --- | --- |
| The same thing | `copy` with `set instances on`, the thing wired to `geometry` | One mesh and a matrix for each place |
| A thing of the same node with its own settings | `copy` with `set type`, `set bind`, `set instances on` | One mesh for each different set of values |
| A whole arrangement | a node that lays out its own: `street`, `streetGrid`, `buildingRow`, `city`, `stand` | A seed and a few counts |

## The same thing at every place

```constructive-3d
add /geo/post box
set height 3
add /geo/posts copy
set points [[0,0,0],[5,0,0],[10,0,0]]
set instances on
connect /geo/post/geometry /geo/posts/geometry
add geo
name posts
connect /geo/posts/geometry /obj/posts/geometry
```

The points should come from a rule too, not a written list: an asset's own output of places (a street's `trees`
and `lamps`, a city's `lots` and `parking`, a plant's marks), `resample` along a curve, `scatter` over ground.

## A different thing at each place

Write what differs on the points and bind it to the node's settings. Points that give the same values share
one making, so keep what is bound to few values.

```constructive-3d
use @constructive-3d/buildings

add /geo/line resample
set curve {"kind":"curve","vertices":[[0,0,0],[60,0,0]]}
set count 6
add /geo/sites attributeRandom
set seed 3
set attributes [{"name":"n","type":"integer","min":1,"max":4}]
connect /geo/line/points /geo/sites/points
add /geo/houses copy
set type building
set bind {"seed": "n"}
set instances on
connect /geo/sites/points /geo/houses/points
add geo
name houses
connect /geo/houses/geometry /obj/houses/geometry
```

Six lots and at most four houses stored. [stamping.md](stamping.md) has everything a point carries, every
form of `bind`, settings worked out from attributes, and what goes wrong. A program may write the attributes in place of `attributeRandom`: a
height from a survey, a kind from zoning. The scene then holds the data that was measured and the rule, and
no building.

## Plainer far off

`levels` on such a `copy` say what to make from each distance outward: other settings, the same thing in fewer
triangles, or nothing.

```text
set type car
set instances on
set levels [{"distance": 140, "plainer": 0.12}, {"distance": 300, "plainer": 0.25}, {"distance": 700, "plainer": 0.5}]

set type plant
set instances on
set levels [{"distance": 120, "props": {"detail": "image"}}, {"distance": 600, "props": null}]
```

Many assets have a plainer making of their own to name in `props` (`detail`, `realism`, a car without its
`interior`), and long things take `far`. Prefer the asset's own; `plainer` is for one that has none.

## Let the whole lay out its parts

Where places follow from the thing itself, the whole gives them and the parts are wired in:

- A car gives `wheelPlaces` and `loadPlace`; a wheel, a headlamp or a load of your own is wired to its
  `wheel`, `lamp` or `load` and stood there, made the size of the place.
- A street gives `trees`, `lamps` and `fittings`; a grid of streets gives `lots` and `blocks`; a city gives
  `lots`, `sites`, `trees`, `lamps` and `parking`.
- A building grammar ends in named pieces, and a part of your own may stand in any of them.

So a new part never needs to know the whole it goes on, and a new whole takes every part there is.

## Counting

Count the triangles and the makings of a scene (`constructive-3d eval scene.c3d --frames 0:0 -o frame.json`
writes every mesh and every `instances` value). If either
grows with the number of places and not with the number of different things, something is being copied that
should be instanced. A person is about 1,500 triangles and a sculpted car up to 56,000: both are fine once, and
neither is fine four hundred times.
