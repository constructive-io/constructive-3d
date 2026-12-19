# @constructive-3d/plants

Plants for [Constructive3D](https://github.com/constructive-io/constructive-3d) scenes: trees, leaves, bark, flowers and fruit, grown from a few numbers.

The package installs nine geometry nodes:

| Node | Makes |
| --- | --- |
| `plant` | A whole plant from a kind (`tree`, `oak`, `conifer`, `palm`, `shrub`, `willow`, `blossom`, `citrus`, `flower`, `grass`, `tropical`, `bamboo`, and the bushes `boxwood`, `lavender`, `hydrangea`, `fern`, `agave`, `rose`, `fountain`) or from a definition written in the scene. |
| `branchTube` | A tube round each curve, at the curve's own radii, with bark. |
| `leaf`, `flower`, `fruit` | One leaf, flower or fruit. |
| `plantStamp` | A copy of a node type at every point, each copy taking its numbers from its point. |
| `lawn` | Ground under grass: `lawn`, `rough`, `meadow`, `dry`, `clover`. A few tufts, each drawn at thousands of places. |
| `sward` | The grass itself, blade by blade, on a `ground` of `@constructive-3d/patterns`: none on its path, thin through bare earth, pale where the ground says it grows poorly. Three levels of detail. |
| `herbs` | What grows in grass that is not grass, from the same `land`: clover in soft-edged patches where the cover does well enough, flat rosettes of weeds where it is trodden thin, and seed heads where it is left long. Some of the clover and the rosettes are in flower. |
| `stand` | One kind of tree at many places, and no two alike: a few trees grown, each from its own seed and of its own size, one stood at every point and turned its own way. |
| `hedge` | A hedge along a path: `box`, `low`, `round`, `tall`, `loose`. |
| `plantBed` | A planted bed with soil and an edging: `border`, `roses`, `shade`, `dry`, `flowers`, or your own list of plants. |

Every kind and part is pictured, with its numbers and choices, in [the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/plants/README.md).
`plantsCatalog()` gives the same as data, for a host that lists them.

```
add /geo/tree plant
set kind oak
set height 8
set detail image
add geo
name tree
connect /geo/tree/geometry /obj/tree/geometry
```

A tree says what it does to the ground under it: its geometry carries marks for its shade, its fallen leaves and the
bare earth among its roots. Connect trees to a `ground` of `@constructive-3d/patterns` and the lawn answers to each.
Low plants leave none.

## Installing the nodes

Pass `plants()` as the `contexts` of whatever compiles the scene:

```ts
import { compileScene } from '@constructive-3d/core';
import { plants } from '@constructive-3d/plants';

const scene = compileScene({ path: 'garden.c3d', text }, { contexts: plants() });
```

A host with extension contexts of its own passes them in, and gets them back with the plant nodes added to the
geometry context: `plants(otherContexts)`. The Constructive3D command line installs the plant nodes for every scene.

A host can add plants of its own by name:

```ts
plants([], { kinds: { reed: { params: { ... }, skeleton: { ... }, stems: { ... }, leaves: { ... } } } })
```

A definition is described under "Plants" in the [specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md).

## What the nodes need from a renderer

The nodes make ordinary meshes with a colour at every corner, which every Constructive3D renderer draws. With `detail image`
a mesh also carries `image: { width, height, pixels, repeat? }`: RGBA bytes in sRGB, to be multiplied by the mesh's
colours and cut out where the alpha is 0. `@constructive-3d/threejs` draws these; a renderer that does not shows the plain mesh.
