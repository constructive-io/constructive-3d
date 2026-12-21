# A plant of your own

`use @constructive-3d/plants`. A plant is three things: a skeleton (an
L-system, or a crown grown into a shape), stems (tubes round the skeleton's
lines) and leaves (a part made at each of the skeleton's marks). A kind is
a **definition** of the three over a few numbers. Reach for this only when
no kind, seed or size does the job. The full rules:
[the specification, Plants](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#plants).

## A definition in the scene

`definition` on `plant` gives one in place of a `kind`. `params` sets any of
its numbers that are not `height`, `spread`, `age` or `thickness`.

```text
use @constructive-3d/plants

add /geo/reed plant
set definition {"params": {"height": {"default": 1.2, "min": 0.2, "max": 4}, "lean": 12}, "derive": {"leaf": "height*0.5"}, "skeleton": {"axiom": "^(90)[&(${lean})S]/(120)[&(${lean})S]/(120)[&(${lean})S]", "rules": ["S = !(0.012)F(${height})L"], "generations": 1, "angle": 25, "step": 1}, "stems": {"radius": 1, "sides": 5, "color": "#6a7a3a"}, "leaves": {"L": {"length": "leaf", "width": "leaf*0.08", "shape": "lance", "color": "#5d8a34"}}, "fit": false}
set params {"lean": 20}
set seed 3
add geo
name reed
connect /geo/reed/geometry /obj/reed/geometry
```

| Key | Meaning |
| --- | --- |
| `params` | The numbers that can be set: `{"height": {"default": 6, "min": 0.5, "max": 40}}`, or just a number. |
| `derive` | Numbers worked out from the parameters, in order: `{"leaf": "clamp(height*0.05, 0.03, 0.5)"}`. |
| `skeleton` | `axiom`, `rules`, `generations`, `angle`, `step`, as on `lsystem`, with `gravity`, `sag` and `stiffness`. `${...}` in the axiom and rules is replaced by its value. Or `crown`, below. |
| `stems` | `radius`, `sides`, `color`, and `thinColor` for stems thinner than `thin`. Bark: `bark`, `ridges`, `barkColor`, `pattern`, `span`, `damp`, `collar`, `young`. At the ground: `flare`, `roots`, `rootReach`. Widths by one law: `exponent`, `base`, `tip`. |
| `leaves` | One entry for each marked letter, holding `leaf`'s settings ([parts.md](parts.md)). |
| `fit` | `true` (as it comes) stretches the skeleton to stand `height` tall and `spread` wide when the definition has both. |
| `about` | What the plant is. Nothing reads it but the catalogue. |

Numbers in `derive`, `skeleton`, `stems` and a leaf entry can be arithmetic
over the parameters and earlier derived values: `+ - * / % ^`, parentheses,
`pi`, `min`, `max`, `clamp`, `abs`, `round`, `floor`, `ceil`, `sqrt`, `sin`,
`cos`, `pow`. The plant's seed is `seed`.

## Leaves

A leaf entry is keyed by the one letter that marks it. Besides `leaf`'s own
settings it takes:

| In a leaf entry | Meaning |
| --- | --- |
| a mark's argument | Multiplies the leaf's `length`: a rule can write `L(0.6)` for a smaller leaf. |
| `vary` | Gives each leaf its own share of chance: `{"length": 0.25}` varies length by up to a quarter either way. `twist` takes degrees. |
| `droop` | `true` as it comes: bends leaves toward the ground whichever way their stem has rolled. |
| `tuft` | 1 to 12 (1): that many of the leaf at each mark, each leaning off the first a different way. |
| `shoot` | 0 to 1 (0): at 1 a tuft's leaves stand back along the twig one behind another and lie nearer level. |
| `inner` | 0 to 1 (0): how much leaves deep in the crown are darkened and those at its edge lightened. |
| `fine` | What changes at `realism fine`: an object of the same values, laid over the entry. `{"spray": 9, "tuft": 3}` is how `tree` comes into full leaf. |
| `type` | Puts that node at each mark in place of a leaf: `flower`, `fruit`, or any geometry node that gives coloured meshes, another `plant` included. Fruit hangs straight down. |
| `bind` | With `type`: takes a setting from each mark. `index` is the mark's number, so `{"seed": "index"}` makes every frond different. |

A tree in leaf is tens of thousands of leaves. Give a tree of your own a
`fine` entry with a `spray`, as the built-in trees have, so that at
`realism fine` it is in full leaf for fewer triangles.

## Stems and bark

- `bark` (0 to 1) is how deep the furrows are and `ridges` how many run
  round the stem, in `barkColor`. `pattern` is `furrowed`, `plates` (as on a
  pine), `bands` (as on a palm or bamboo) or `smooth` (as on a birch or
  cherry).
- With `detail image` the bark is drawn as an image with its own relief,
  and the tube stays plain, for fewer triangles.
- `span` is how much bark one image is across, so that a ridge is as wide
  on a trunk as on a bough. `damp` is how high the wet of the ground darkens
  the wood. `young` is the width under which wood has not cracked yet.
- `collar` (0 to 1) joins every stem to the one it grew from: a limb runs
  into its stem in a curve and is lit across the join. At 0 a limb is a
  plain tube standing in another.
- `flare` widens the first stem where it meets the ground. With `roots` (a
  whole number to 12) the flare stands out as that many buttresses, and
  roots run out over the ground as far as `rootReach` trunk radii.
- `exponent` (1 to 4; trees measure between 2 and 3) sets widths by a law
  in place of the `!` widths in the rules: where a stem forks, the stem's
  radius to that power is the sum of its forks' radii to that power. `tip`
  is the width of an end shoot and `base` the width at the ground (the
  plant's `thickness` if left out).
- `sag` (degrees) bends the grown skeleton under its own weight: a thin
  shoot hangs, a bough hardly moves, an upright stem does not bend.
  `stiffness` is 3 unless given (0 to 4).

## A crown grown into a shape

In place of an axiom and rules, `skeleton.crown` grows the skeleton by its
twigs competing for space. The branches fill the shape evenly and do not
cross. The definition needs `height` and `spread` parameters and
`stems.exponent`. `oak` is made this way.

| `crown` field | Meaning |
| --- | --- |
| `shape` | `round` (as it comes), `dome`, `cone`, `column`, `vase` or `weeping`: the outline the crown fills, `spread` wide, from the top of the bare trunk to `height`. |
| `trunk` | How far up the bare trunk runs, as a share of the height (0.3). |
| `points` | How many points are scattered for twigs to grow toward, 1 to 5000 (400). More make a denser, twiggier crown. |
| `step` | The length of each piece of stem (`height*0.035`). |
| `reach`, `clear` | How far a point pulls from (six steps), and how near a twig comes before the point is used up (two steps). |
| `lift` | Above 0 the shoots reach up, below 0 they droop (0). |
| `leaf` | The letter of the leaf entry put on the twigs (the first entry). |
| `uneven` | How far from round the crown is, 0 to 1 (0). |
| `open` | How much of the crown is not foliage, 0 to 0.8 (0): bare boughs going out to a shell of foliage in masses, with gaps through it. |
| `smooth` | How far the turns of each bough are eased, 0 to 1 (0). |
| `bend` | How far the trunk leans, as a share of the height, 0 to 0.5 (0). |

At most 6000 pieces of stem are grown.

## The pieces by hand

`branchTube` wraps a tube round each curve of its `paths`, at `radius`, with
`sides` sides. Its bark settings are `bark`, `ridges`, `barkColor`,
`pattern`, `span`, `damp`, `collar`, `young`, and `detail` with
`resolution`, as above. `plantStamp` makes a node
of `type` at every point: `props` are the settings every copy shares,
`bind` takes a setting from each point, and `orient` is how each copy is
turned. An `lsystem` gives both the curves and the points: `marks` names
the letters that leave a point.

```text
use @constructive-3d/plants

add /geo/shoots lsystem
set axiom "^(90)!(0.06)A(6)"
set rules ["A(n) ? n > 0 = F(0.45)!(n*0.008)[+(48)F(0.3)K(n)]/(137.5)A(n-1)"]
set generations 7
set marks K
set seed 1
add /geo/wood branchTube
set bark 0.3
set ridges 7
connect /geo/shoots/polylines /geo/wood/paths
add geo
name wood
connect /geo/wood/geometry /obj/wood/geometry
add /geo/foliage plantStamp
set type leaf
set props {"shape": "ovate", "width": 0.2, "color": "#2f6b2a", "tipColor": "#4f8a34"}
set bind {"length": {"from": "value", "scale": 0.16, "offset": 0.3}}
connect /geo/shoots/points /geo/foliage/points
add geo
name foliage
connect /geo/foliage/geometry /obj/foliage/geometry
```

- Points that give the same values share one copy, and the result is one
  mesh: a thousand leaves are one object to draw.
- A stamp cannot stamp `plantStamp` or `plant`. `copy` with a `type` makes
  any node ([placing.md](placing.md#copy-one-plant-drawn-at-many-points)).

## A kind by name

A program that reads scenes adds definitions by name, and they are then
kinds like the built-in ones: `plants(contexts, { kinds: { reed: { ... } } })`.
[Digital assets](https://github.com/constructive-io/constructive-3d/blob/main/docs/assets.md)
says how kinds and definitions work across every package. After adding a
kind, write the catalogue again (`node packages/plants/scripts/catalog.mts`,
`--render` for the pictures) and look at each picture at full size.

A broken definition, or a parameter it lacks, is an `invalid-plant` error
that `check` does not find; evaluating the scene does.
