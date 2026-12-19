# @constructive-3d/cities

A city on a hill for [Constructive3D](https://github.com/constructive-io/constructive-3d) scenes: land with a slope and hills of its own, a road
graded over it, level lots along the road and a house on every lot. One node, from a kind and a few numbers.

Install its nodes by passing `cities()` as the `contexts` of whatever compiles the scene. A city makes its houses
with `@constructive-3d/buildings` itself, so it needs nothing else installed:

```ts
import { compileScene } from '@constructive-3d/core';
import { cities } from '@constructive-3d/cities';

const scene = compileScene({ path: 'hill.c3d', text }, { contexts: cities() });
```

```constructive-3d
add /geo/hill city
set kind switchback
set seed 7
add geo
name hill
connect /geo/hill/geometry /obj/hill/geometry
add geo
name glass
roughness 0.08
connect /geo/hill/glass /obj/glass/geometry
```

- `kind`: the plan of the road. `switchback` climbs in long runs joined by hairpin bends, `crescent` crosses the
  slope in one curve, `climb` goes straight up it. A `route` of your own (`[[x, z], ...]`) takes the plan's place.
- The land: `width`, `depth`, `fall` (how much higher its back is than its front), `rise` and `long` (its hills).
- The road: `road`, `walk`, `curb`, and `grade`, the steepest it may be. Where the land is steeper the road is cut
  into the hill or carried on fill, and the land runs back into the hill over `bank`.
- The lots: `lot` wide and `plot` deep along both `sides`. Each is level, so each is a step above the one below it.
  A lot that would lie in the road, over another or off the land is left out.
- The houses: `houses` names the kinds of building (the four painted houses of San Francisco as it comes), and
  `params`, `parts`, `paint`, `houseColors` and `floors` are given to every house as `building` takes them.
- Besides `geometry` and `glass` it gives `land`, `streets` and `houses` apart, the `lots`, the `grid` of heights
  as they were left (for `ground`, `drape` and `scatter`), the `route`, and places for `trees`, `lamps` and
  `parking` for `copy` to stand things at.

- `stamp` makes a node of any type at every point, each with settings bound to the point's own data: every place
  a city gives has a `seed` and more in its `attributes`, and `attributeRandom` and `attributeSet` add to them. It
  makes any node installed before this package, so install `cities()` last: `cities(buildings(vehicles(plants())))`.

[The catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/cities/README.md) shows every kind with its numbers. The
Constructive3D command line installs the node for every scene.
