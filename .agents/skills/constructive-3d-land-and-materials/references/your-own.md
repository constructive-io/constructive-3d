# A pattern of your own

Set `definition` instead of `kind`. A definition is what every built-in
kind is, so the quickest start is to open one in
[the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#kinds)
("Its definition" under each kind) and change it. `checker` is the
plainest.

```text
use @constructive-3d/patterns

add /geo/veined surfacePattern
set definition {"size": 2, "let": {"w": "fbm(@u * 3, @v * 3, 5, 0.55, 0, 3)", "vein": "pow(abs(sin((@u * 2 + @v + @w) * $PI)), 0.35)"}, "color": {"ramp": "@vein", "stops": [[0, "#4c4b55"], [0.55, "#cdc8c0"], [1, "#f1eee7"]]}, "roughness": "0.12 + 0.25 * (1 - @vein)"}
set width 4
set depth 4
add geo
name veined
roughness 0.3
connect /geo/veined/geometry /obj/veined/geometry
```

## What a definition holds

| Member | Meaning |
| --- | --- |
| `color` | Required. See "A colour" below. |
| `height` | An expression: how high the surface stands, in metres. Its slopes become the relief. |
| `relief` | A number (1) that multiplies those slopes. |
| `roughness` | An expression from 0 (a mirror) to 1. |
| `alpha` | An expression from 0 (nothing there) to 1. |
| `size` | How far one tile reaches, in metres (1). |
| `params` | Its numbers by name: each a number, or `{ "default", "min", "max" }`. A scene changes them with `params`. |
| `colors` | Its colours by name, each `"#rrggbb"`. A scene changes them with `colors`. |
| `let` | Values by name, each an expression, worked out in the order written. One can read those before it. |
| `about`, `notes` | What it is and what each number changes, for a catalogue. |

## What a pattern gives

| The definition's | Becomes the node's | Used for |
| --- | --- | --- |
| `color` | `image` | The surface's colours. |
| `height` | `normal` | Its relief. With no `height` the relief is level. |
| `roughness` | `roughness` | How sharply it mirrors. With none the surface's own roughness is left as it is. |
| `alpha` | | How solid it is. For `clouds` it is where there is cloud. |

## A colour

- `"#rrggbb"`, or `"@name"` for one of `colors`.
- `{ "ramp": EXPR, "stops": [[value, colour], ...] }`: the colour for each
  value of an expression, mixed between two stops and held past the ends.
- `{ "mix": [colour, colour], "by": EXPR }`: all the first at 0 and all
  the second at 1. Either colour can be any of these forms.
- `{ "r": EXPR, "g": EXPR, "b": EXPR }`, each from 0 to 1.

## What an expression reads

| Name | Is |
| --- | --- |
| `@u`, `@v` | The place, from 0 to 1 across a tile. |
| `@x`, `@y` | The same in metres: `@u` and `@v` times `@size`. |
| `@size`, `@seed`, `@t` | The tile's size, the node's `seed`, and its `time`. |
| `@name` | Each of `params` and each value of `let`. |
| `$PI`, `$TAU`, `$E` | The constants. |

It reads no channel and none of `$F`, `$FPS` or `$NFRAMES`. A value that
is not a finite number at some pixel is an error that names the place.
The node's `seed` is also added to the seed of every noise.

## Functions for patterns

| Function | Gives |
| --- | --- |
| `noise2(x, y[, seed[, period[, periody]]])` | Smooth noise, from −1 to 1. |
| `fbm(x, y[, octaves[, gain[, seed[, period[, periody]]]]])` | Noise summed over `octaves` scales (4), each twice as fine and `gain` (0.5) as strong: from −1 to 1. Clouds, blotches, grain. |
| `ridged(…)`, `billow(…)` | The same sum with sharp ridges, or with rounded billows: from 0 to 1. Arguments as `fbm`. |
| `worley(x, y[, seed[, period]])` | The distance to the nearest of a scatter of points, one to a unit square: round cells, pebbles, pits. |
| `worley2(x, y[, seed[, period]])` | 0 along the lines where two cells meet: joints, cracks, veins. |
| `cell(x, y[, seed[, period]])` | A number from 0 to 1 for the cell a place is in: a different shade for every stone. |
| `cellx(…)`, `celly(…)` | Where a place is in its cell, along x and along y. With `cell` for an angle, a shape can be drawn in every cell, each turned its own way. |
| `brick(x, y, length, height[, mortar])` | How far a place is into its brick: 0 in a joint. |
| `brickid(x, y, length, height[, seed[, columns[, rows]]])` | A number from 0 to 1 for the brick a place is in. |
| `checker(x, y)` | 0 or 1, in squares one unit across. |
| `smoothstep(a, b, x)`, `step(edge, x)` | A soft or a hard edge at a value. |
| `mix(a, b, u)`, `clamp`, `fit`, `bias(x, b)`, `gain(x, g)` | Shaping a value. |
| `fract(x)`, `floor(x)`, `modulo(a, b)` | Repeating: stripes, rows, boards. |
| `rand(seed)` | A number from 0 to 1 for a whole number: a tone for each row or board. |

The ordinary functions work too (`sin`, `abs`, `min`, `max`, `round`,
`pow`, `sqrt` and the rest). The whole list, with every argument:
[Expressions](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#3-expressions)
in the specification.

## Rules for a pattern that looks right

1. **Give every noise its period**, or the tile shows a seam. The period
   is the number of the noise's units one tile holds:
   `fbm(@u * 8, @v * 8, 5, 0.5, 0, 8)` repeats; `fbm(@u * 8, @v * 8, 5)`
   does not. `brickid` takes the number of bricks and courses a tile holds
   the same way.
2. **Vary it at more than one size.** `stone` has a shade for each stone
   (`cell`), a fine grain (`fbm(@u * 24, …)`), and weather in patches
   wider than a tile (`fbm(@u, @v, 3, 0.5, 9, 1)`). A wide surface gets an
   image of several tiles, and only there do the widest patches show.
3. **Give it `height` and `roughness`**, not colour alone, as `brick`
   does: its joints are set back and its faces are a little smoother than
   its mortar.
4. **Name its numbers and colours** in `params` and `colors`, with a
   `min` and `max`, so a scene can change them without rewriting it.

A pattern with all four:

```text
use @constructive-3d/patterns

add /geo/beach surfacePattern
set definition {"size": 1.5, "params": {"count": {"default": 12, "min": 2, "max": 60}, "vary": 0.7}, "colors": {"gap": "#3b362f", "dark": "#77736b", "light": "#c2bcae"}, "let": {"n": "max(2, round(@count))", "d": "worley(@u * @n, @v * @n, 0, @n)", "id": "cell(@u * @n, @v * @n, 0, @n)", "top": "1 - smoothstep(0.25, 0.5, @d)", "weather": "fbm(@u, @v, 3, 0.5, 9, 1)", "grain": "fbm(@u * 24, @v * 24, 3, 0.5, 5, 24)"}, "color": {"mix": ["@gap", {"ramp": "0.5 + (@id - 0.5) * @vary + @weather * 0.3 + @grain * 0.1", "stops": [[0, "@dark"], [1, "@light"]]}], "by": "@top"}, "height": "@top * 0.012 + @grain * 0.001", "roughness": "0.85 - 0.25 * @top"}
set params {"count": 18}
set colors {"light": "#d8d2c2"}
set seed 2
set width 6
set depth 6
add geo
name beach
roughness 0.8
connect /geo/beach/geometry /obj/beach/geometry
```

## Where a definition goes

- `surfacePattern`: `set definition {...}`.
- `water`: the `surface` of its definition. See [water.md](water.md).
- `clouds`: a pattern with an `alpha`. See the
  [sky skill](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-sky/references/clouds.md).
- `ground` and `path` take kinds by name only. A host adds a pattern by
  name with `patterns(contexts, { kinds })`, and it is then a `kind` like
  any other. `bakePattern(definition, options)` makes the images with no
  scene.

The rules in full:
[Patterns](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#patterns)
in the specification.
