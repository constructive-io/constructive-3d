# Grass on ground that says what it is: `sward`, `herbs`

`use @constructive-3d/patterns` for the ground and `use @constructive-3d/plants`
for what grows on it. A `ground` works out where a path runs, where it is
bare, where leaves lie, how well its cover grows and its heights, and hands
that on as `land`. `sward` plants grass by it, blade by blade. `herbs`
plants what grows in grass that is not grass. Pictures:
[the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/plants/README.md#c3dsward).
The ground itself:
[the patterns catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#ground-that-answers).

Use `lawn` for a lawn that is one node on its own
([ground-cover.md](ground-cover.md)). Use `sward` when the ground has a
path, worn places, trees or hills.

```text
use @constructive-3d/patterns
use @constructive-3d/plants

add /geo/hills relief
set width 30
set depth 40
add /geo/walk path
set points [[-2, 0, 20], [1, 0, -20]]
set width 1.8
add /geo/corner groundMark
set points [[3.2, 0, 9.5]]
set radius 1.5
set soft 0.9
add /geo/land ground
set width 30
set depth 40
set seed 4
connect /geo/walk/geometry /geo/land/paths
connect /geo/corner/geometry /geo/land/marks
connect /geo/hills/grid /geo/land/relief
add geo
name land
connect /geo/land/geometry /obj/land/geometry

add /geo/grass sward
set height 0.09
connect /geo/land/land /geo/grass/land
add geo
name grass
connect /geo/grass/geometry /obj/grass/geometry

add /geo/herbs herbs
set height 0.09
connect /geo/land/land /geo/herbs/land
add geo
name herbs
connect /geo/herbs/geometry /obj/herbs/geometry
```

## Rules

- Draw the ground as well as the grass. From `far` the grass is not drawn,
  and the ground's own image is the grass.
- Connect the ground's `land` output, not its `geometry`, to `sward` and
  `herbs`.
- Give `herbs` the sward's `height`.
- Trees connected to the ground's `on` thin the grass under them: the
  sward is thin through bare earth and under fallen leaves. See
  [placing.md](placing.md#over-ground).
- On a large ground, keep the grass to where the eye is with `around` and
  `reach`.
- Grass takes shadow but casts none.

## `sward`

Blades stand in sods a third of a metre square, laid edge to edge: whole
where the cover is whole, thin through bare earth, under leaves and along
the side of a path, none on the path. It is pale and short where the cover
grows poorly, deep and long where it grows well, in patches with no edge.

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | `lawn` | `lawn`, `rough`, `meadow`, `dry`, `clover`: a kind of lawn, for its height and colours. |
| `height` | the kind's | How tall the grass is, in metres. |
| `blades` | 1500 | Blades to the square metre, near the eye. 0: none. |
| `near`, `middle`, `far` | 9, 22, 45 | How far off a sod is drawn with a third of its blades, with a ninth, and not at all. They must be in that order. |
| `fade` | 0.4 | Grass does not stop at a line: over this share of `far` it sinks into the ground before it stops being drawn, and over this share of `reach` it grows shorter to nothing. 0: it stops. |
| `around`, `reach` | | A place, `[x, z]` or `[x, y, z]`, and a distance: grass only so far about that place. `reach` 0: everywhere. |
| `edge` | 0 | Over so many metres from the edge of its land the grass grows shorter to nothing, for land with a country going on beyond it. 0: grass to the edge. |
| `most` | 90000 | The most sods: a larger ground is given larger ones. |
| `seed` | 0 | Another sward. |
| `color`, `tipColor`, `straw` | the kind's | Colours, such as `"#3f7a2c"`: a blade's root, its tip, and a dead blade. |

Near the eye a sod is all its blades. From `near` it is a third as many,
each twice as wide; from `middle` a ninth; from `far` nothing. A line of
sight that meets a lawn at a low angle runs a long way through the blades,
so far off a few wide blades hide as much as many narrow ones do close to.

## `herbs`

Each thing stands where the ground suits it:

- **Clover**, in patches a couple of strides across with soft edges, where
  the cover grows middling or better. Some clumps carry a white flower.
- **Rosettes**, the flat weeds of trodden ground: the worse the cover grows
  the more of them, most along a path and round bare earth. Some carry a
  yellow flower on a stalk.
- **Seed heads**, where the grass grows well and has been left: thin
  leaning stalks three times the height of the grass.

None stands on a path or on bare earth.

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `clover` | 70 | Clumps of clover to the square metre, in the thick of a patch. 0: none. |
| `weeds` | 2.4 | Rosettes to the square metre where the cover does worst. 0: none. |
| `heads` | 5 | Seed heads to the square metre where the grass is left long. 0: none. |
| `flowers` | 0.25 | The share of rosettes in flower; clover flowers a little over half as often. |
| `height` | 0.085 | How tall the grass they stand in is, in metres. |
| `far` | 30 | How far off they are drawn. 0: at any distance. |
| `fade` | 0.4 | Over this share of `far` they sink into the ground before they stop being drawn. 0: they stop at a line. |
| `around`, `reach` | | As on `sward`. |
| `most` | 60000 | The most plants: more are thinned evenly. |
| `seed` | 0 | Other patches. |
| `cloverColor`, `weedColor`, `headColor`, `flowerColor`, `cloverFlower` | | Colours, such as `"#44904a"`. |
