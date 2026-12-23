---
name: constructive-3d-plants
description: Grow trees, shrubs, flowers, grass, lawns, hedges and planted beds in Constructive3D scenes with @constructive-3d/plants. Use for choosing a kind of plant, its seed and its size, making a tree look right near and far, standing trees along a street or over ground with no two alike, covering ground with grass, or writing a plant of your own.
---

# Plants in Constructive3D

A plant is grown from a kind, a few numbers and a seed when the scene is
evaluated: no photographs, textures or scanned models. The scene holds the
recipe and not the triangles. Write scenes as the
[scene skill](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-scenes/SKILL.md)
describes.

How to decide what to build, find the rule behind a shape and drive it with expressions is in
[`constructive-3d-procedural-assets`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-procedural-assets/SKILL.md).

## Choose the smallest thing that does the job

| Want | Node | Read |
| --- | --- | --- |
| One tree, bush, flower or tuft | `plant` | [references/trees-and-plants.md](references/trees-and-plants.md) |
| One kind of tree at many places, no two alike | `stand` | [references/placing.md](references/placing.md) |
| One bush or small plant drawn at many points | `copy` with `instances on` | [references/placing.md](references/placing.md#copy-one-plant-drawn-at-many-points) |
| What each kind weighs, and how far off each is drawn | | [references/placing.md](references/placing.md#what-each-kind-weighs) |
| A lawn, a hedge, a planted bed | `lawn`, `hedge`, `plantBed` | [references/ground-cover.md](references/ground-cover.md) |
| Grass and weeds on ground with paths, bare earth and hills | `sward`, `herbs` | [references/sward-and-herbs.md](references/sward-and-herbs.md) |
| One leaf, flower or fruit | `leaf`, `flower`, `fruit` | [references/parts.md](references/parts.md) |
| A plant there is no kind of | a `definition`, or `branchTube` and `plantStamp` | [references/your-own.md](references/your-own.md) |

Read only the reference the task needs. Each asset family has one file; a
new family gets a new file in `references/` and a row here.

## The shortest scene that works

A place and a time for the light, a camera that stands back, one plant, one
object, one `connect`.

```text
use @constructive-3d/patterns
use @constructive-3d/plants

world origin 37.7749 -122.4194 10
world timezone America/Los_Angeles
world datetime 2026-06-18T16:20:00-07:00
include skies/fair.c3d

s Cam0
position 0 5 26
camera lookat 0 4.5 0
fovy 36

add /geo/tree plant
set kind oak
set seed 7
set height 10
set realism fine
add geo
name tree
connect /geo/tree/geometry /obj/tree/geometry
```

## Rules that keep plants looking right

Go through these before drawing any tree. Each names the setting that
decides how good it looks.

1. **Do set `realism fine` on a tree that is looked at.** As it comes
   (`plain`), a `tree`, `oak` or `citrus` has a few large leaves built one by
   one. At `fine` it comes into full leaf: sprays of small leaves at every
   shoot, for fewer triangles, with its bark drawn as an image. Set it on the
   `plant`, or on the `stand`, which hands it to every tree. It shows in the
   Constructive3D viewer and `render`; other renderers draw `fine` as `plain`.
2. **Do not copy one tree along a row.** A tree copied to several places is
   seen at once for what it is: the same bough at the same angle on each.
   Use `stand`. It grows `sorts` trees of the kind, each from its own seed
   and of its own size, and stands one at every point, turned its own way and
   never the one its neighbour is. Connect a street's `trees` output to the
   stand's `points`: see
   [references/placing.md](references/placing.md#along-a-street).
3. **Do choose the kind for what it is.** `oak` is the tree to stand near:
   an uneven, open crown, a trunk that leans, buttressed roots, no two alike
   and none a ball. `tree` is a plain branching tree, and what the streets
   catalogue stands in a street's pits. A bush is a bush kind (`boxwood`,
   `shrub`, …), not a tree made small. The table is in
   [references/trees-and-plants.md](references/trees-and-plants.md#choosing-a-kind).
4. **Do set `height` and `spread` together, in metres.** A plant is stretched
   to stand `height` tall and `spread` wide. A `tree` raised to `height 12`
   with `spread` left at its 4.5 is a thin one. Give `thickness` (the trunk's
   radius at the ground) its share as well: it is 0.2 on a `tree` 6 tall. A
   `stand` sizes all three together for you.
5. **Do not go outside a kind's limits.** A value outside them is held to
   them with no error, so `height 30` on a `shrub` is a shrub 6 tall. The
   limits are in the kinds table.
6. **Do not use `age` as a size.** It is how far the plant has grown: fewer
   steps are fewer boughs, fronds or blades. Lower it only for a young plant.
7. **Do change `seed` for another plant of the same kind.** No two seeds
   grow the same plant. Two of one kind side by side are two nodes with two
   seeds, not one node on two objects.
8. **Do set `detail image` on the other kinds, and on plants seen from far.**
   Each leaf is then a short strip with the leaf drawn on it, outline, veins
   and colours, and bark is drawn on the stem. It cuts a tree's leaf
   triangles by about six times (a `tree`: 91,360 to 17,850).
   `@constructive-3d/threejs` draws these images and keeps a far tree's
   cover, so it does not stand bare across a field.
9. **Do leave the object plain.** A plant's mesh has a colour at every
   corner, so its object needs only `add geo`, `name` and the `connect`, as
   in every scene of the catalogue. A built-in kind has no colour settings;
   for other colours write a definition
   ([references/your-own.md](references/your-own.md)).
10. **Do stand it on the ground and let the ground answer.** On hills, take
    the places from `drape` or `scatter` so each tree is at the ground's
    height. Connect the trees to a `ground`'s `on` and each has its shade,
    its fallen leaves and bare earth at its roots.
11. **Do light it with a sky and a time of day**, as the
    [sky skill](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-sky/SKILL.md)
    describes. At `fine` a leaf turned from the sun is lit by what falls on
    its far side.

Near and far:

| The plant is | Use |
| --- | --- |
| Close, at a walker's height | `oak`, `tree` or `citrus` with `realism fine`. Bark is then drawn as an image 512 across, and an oak's leaves are a hand long. |
| One of a row or a group | `stand` with `realism fine`. `vary` is how much the trees differ in size. |
| Far off, in numbers | `stand` on `scatter` points. What the renderer adds at `fine` fades as a thing gets small on the screen. A `plant` has no distance setting of its own: choose its weight by kind and `detail`. |
| Grass and planting | `far` on `lawn`, `hedge` and `plantBed`; `near`, `middle`, `far` on `sward`. |

## Check it

```sh
constructive-3d check scene.c3d
constructive-3d render scene.c3d --frames 0-0 --out out --size 1600x1000
```

`check` compiles the scene. It does not grow the plants, so a kind there is
none of, a `params` name the kind lacks, or a setting of a lawn, hedge, bed
or stand out of its range passes it. Those are reported when the scene is
evaluated, as `invalid-plant` or `invalid-planting` with the node and the
setting: `constructive-3d eval scene.c3d --frame 0 -o frame.json`. A scene
of many trees can be too large to write out, and `eval` then stops at
`Invalid string length`: the plants had grown without error by then.

Look at the picture at full size. On every tree: leaves the right size for
the tree, a crown that is not its neighbour's, a trunk that meets the
ground, and a height that suits what stands beside it.

Every kind and part, with its picture and numbers, is in
[the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/plants/README.md).
How a plant is grown is in the
[specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#plants).
