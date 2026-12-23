# Copying with point data: one node, a different making at each place

Whenever a scene has the same sort of thing more than twice (posts, windows of a kind, houses, cars, trees,
lamps, people), write it once and `copy` it. Never write the node again for each place, and never `repeat` an
`add` for things that stand still. This is what other tools call copy stamping, or copy to points with point
attributes: the places are points, each point carries data, and the settings of what is made there are read
from that data.

There are three steps, each a node, and the scene stores only them:

| Step | Node | It says |
| --- | --- | --- |
| 1. Where | anything that gives `points` | the places, by a rule |
| 2. What differs | `attributeRandom`, `attributeSet`, or data written on the points | a few named values on every point |
| 3. What is made | `copy` with `type`, `props`, `bind` | which node, what every making shares, and which setting reads which value |

## The whole of it in one scene

A fence whose posts are taller toward the middle, every third one a thick one, in one of two woods.

```constructive-3d
add /geo/line resample
set curve {"kind":"curve","vertices":[[0,0,0],[24,0,0]]}
set count 12

add /geo/drawn attributeRandom
set seed 4
set attributes [{"name":"wood","type":"choice","choices":["#8a5a34","#b08a5a"],"weights":[3,1]}]
connect /geo/line/points /geo/drawn/points

add /geo/sized attributeSet
set attributes [{"name":"middle","expression":"1 - abs(@index / (@total - 1) * 2 - 1)"},{"name":"tall","expression":"1.2 + round(@middle * 4) * 0.2"},{"name":"thick","expression":"mix(0.12, 0.3, step(@index % 3, 0))"}]
connect /geo/drawn/points /geo/sized/points

add /geo/posts copy
set type box
set props {"depth": 0.12}
set bind {"height": "tall", "width": "thick"}
set instances on
connect /geo/sized/points /geo/posts/points

add geo
name posts
connect /geo/posts/geometry /obj/posts/geometry
```

Thirteen places, and five boxes stored: `tall` has five values and `thick` two, and only five pairs of them
occur. `wood` is on the points for a node that has a colour to take it.

## 1. A point and what it carries

A point is `[x, y, z]`, or a sample: `{"position": [x, y, z], …}`. A list of them may be wrapped as
`{"points": […]}` or `{"samples": […]}`.

| Field of a sample | Used for |
| --- | --- |
| `position` | where the copy stands |
| `tangent`, `side`, `normal`, `up` | which way it faces, by the copy's `orient`: `full` (as it comes), `horizontal` (kept upright, +x along the tangent), `none` |
| `scale` | a number or `[x, y, z]`: the copy's size, without a new making |
| `attributes` | `{"name": value, …}`: the data of the place |
| anything else at the top (`distance`, `index`, `length`, `kind`) | data too, written by the node that gave the point |

A value is looked for by name on the point itself and then in its `attributes`. That is so for `bind`, for
`where` and for `@name` in a point expression.

Get points from a rule, not a written list:

| Points | From |
| --- | --- |
| Along a line | `resample` (`count` 12 gives 13 points, both ends; each has `distance` and `index`) |
| Over ground | `scatter`, then `pointFilter` to keep them off a road |
| Where an asset says its parts go | a street's `trees`, `lamps`, `fittings`; a city's `lots`, `sites`, `parking`; a grid's `lots`; a plant's marks |
| Measured | a program writes `{"position", "attributes"}` from a survey or a public dataset |

A city's and a street's points carry data already: `seed`, `station`, `way`, and on `sites` `width`, `depth` and
`height`. Bind those before drawing more.

## 2. Writing what differs

`attributeRandom` draws a value for each point. The draw depends only on `seed`, the point's index and the
attribute's name, so adding an attribute or reordering them changes no other.

| Entry | Gives |
| --- | --- |
| `{"name", "type": "number", "min", "max"}` | a number between the two |
| `{"name", "type": "integer", "min", "max"}` | a whole number, both ends included |
| `{"name", "type": "choice", "choices", "weights"}` | one of the choices: words, numbers or any JSON. `weights` may be left out |
| `{"name", "type": "choice", "choices", "sizes", "within"}` | a choice that fits: only those whose size is no more than the number the point holds under `within` |

`attributeSet` works a value out. `{"name", "value"}` writes the same on every point;
`{"name", "expression"}` is a formula for each point.

| In a point expression | Reads |
| --- | --- |
| `@name` | a number on the point, or in its `attributes` |
| `@position.x`, `@tangent.z` | one part of a vector |
| `@index`, `@total` | the point's number from 0, and how many there are |
| `$PI`, `$TAU`, `$E` and every function of an expression | `floor`, `round`, `clamp`, `fit`, `mix`, `step`, `smoothstep`, `rand(@index)`, `noise`, `%` |

Entries run in order, so a later one reads what an earlier one wrote, and an `attributeSet` after an
`attributeRandom` reads its draws. There is no `if`: a choice between two numbers is `mix(a, b, step(edge, x))`,
which is `a` below the edge and `b` from it. Time (`$T`, `$F`) and channels are not read here.

Names are letters, digits and `_`. `position`, `attributes`, `index` and `total` are taken, and so is the name
of any field the points already have at the top.

## 3. Binding settings to the data

On a `copy`, `type` names the node made at each point and takes the place of a wired `geometry`.

| Setting of `copy` | Meaning |
| --- | --- |
| `type` | any node but `copy`: `box`, `building`, `car`, `plant`, `streetLamp`, a part of your own |
| `props` | settings every making shares: `{"depth": 0.12}` |
| `bind` | `{"setting": source}`, one entry for each setting that differs |
| `where` | `{"field": value}`: only the points that say so are copied to |
| `instances` | `on`: each different making once, and a matrix for each place. Always set it |
| `levels`, `cell` | plainer makings from a distance ([many.md](many.md#plainer-far-off)) |
| `orient` | how each copy is turned |

A `bind` source is one of three things:

| Source | The setting gets |
| --- | --- |
| `"tall"` | the point's `tall`, as it is |
| `{"from": "value", "scale": 0.1, "offset": 0.3}` | `value * scale + offset`, for a number |
| `"index"` | the point's place in the list, from 0 |

- A value that is a word is given as it is, so a point may name a `kind` or a colour (`"#8a5a34"`).
- Only a number or a word is bound. A list (`[1, 0, 0]`) or an object on a point is passed over, and the
  setting keeps what `props` or the node gave it. Write a colour as a word, or bind its parts one by one.
- A point without the field leaves the setting as `props` or the node has it, and that is no error.
- `bind` and `props` must name settings the node has; a wrong name stops the scene with `invalid-copy`.
- The copy gives `geometry`, and `glass` where the node has glass. Draw both.
- A setting of a `copy` is not driven by `expr`: what is bound is read when the scene is made, not through
  time. What moves is a node of its own with an `expr`, or an asset with a `time` setting.

## A setting that follows from the data

Where a setting should not be the attribute itself but something worked out from it, work it out on the points
with `attributeSet` and bind the result. One attribute may so decide several settings, and a setting may depend
on several attributes.

```constructive-3d
use @constructive-3d/buildings

add /geo/line resample
set curve {"kind":"curve","vertices":[[0,0,0],[70,0,0]]}
set count 7
add /geo/zoned attributeSet
set attributes [{"name":"centre","expression":"1 - abs(@index / (@total - 1) * 2 - 1)"},{"name":"floors","expression":"2 + round(@centre * 3)"},{"name":"look","expression":"@floors * 7 + 1"}]
connect /geo/line/points /geo/zoned/points
add /geo/houses copy
set type building
set bind {"floors": "floors", "seed": "look"}
set instances on
connect /geo/zoned/points /geo/houses/points
add geo
name houses
connect /geo/houses/geometry /obj/houses/geometry
add geo
name glass
connect /geo/houses/glass /obj/glass/geometry
```

Houses rise toward the middle of the street. `floors` follows from where the lot is and `seed` from `floors`,
so houses of one height are one house: eight lots, four houses stored.

Use `{"from", "scale", "offset"}` where the setting is the attribute in other units (a mark's `value` to a
leaf's `length`), and an expression for anything more.

## Keep the makings few

Points that give the same bound values share one making, and only the bound values count. So:

- Bind what has few values. Round a number before binding it: `round(@x * 4) / 4`, `floor(@seed % 6) + 1`.
- Binding `index`, or a `seed` of each point's own, makes every place its own making. Do that for a dozen
  hero things, never for a thousand.
- What may differ freely at no cost is the place: `position`, the facing, and `scale`. Vary size with `scale`
  on the point and not with a bound setting, where a plain scaling will do.
- Count them: `constructive-3d eval scene.c3d --frames 0:0 -o frame.json` writes one `instances` value for
  each mesh of each different making, with a matrix for each place.

## One set of places, several copies

`where` keeps a share of the points, so one node gives the places and each copy takes its own:

```text
add /geo/oaks copy
set type plant
set props {"kind": "oak"}
set where {"sort": "oak"}
set instances on
connect /geo/sites/points /geo/oaks/points
```

A second copy with `set where {"sort": "bench"}` makes another node at the rest. Use this where the places
want different nodes; where they want one node with another `kind`, bind `kind`.

## The same on a plant

`plantStamp` is the same for leaves, flowers and fruit on a plant's marks, with `type`, `props` and `bind`,
and a `plant` definition's leaf entry takes `bind` too, with `index` as the mark's number:
[a plant of your own](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-plants/references/your-own.md).

## What goes wrong

| Seen | Cause |
| --- | --- |
| `invalid-copy … has no setting x` | `bind` or `props` names a setting the `type` does not have. The left side of `bind` is the node's setting, the right side the point's field |
| `invalid-copy … bind x must name a point field` | a source that is not a name or `{from, scale, offset}`. There are no expressions in `bind`: write one in `attributeSet` |
| `invalid-attribute … missing attribute @x` | an expression reads what no earlier node or entry wrote, or what is not a number |
| `invalid-attribute … $T is not available` | time in a point expression |
| `invalid-copy … levels need instances on` | `levels` without `set instances on` |
| `unknown-extension-port` on `expr /geo/copy/setting` | a copy's settings are not driven through time |
| Every copy looks the same | the field is missing or is a list, so nothing was bound; or the name is misspelt on the points |
| The scene is slow or huge | a bound value differs at every point; round it, or leave `seed` and `index` unbound |
| `check` passes and nothing is drawn | `check` compiles only; run `eval`, then render a frame |

Everything `copy` takes: [Copy to points](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#copy-to-points)
and [Point attributes](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#point-attributes).
