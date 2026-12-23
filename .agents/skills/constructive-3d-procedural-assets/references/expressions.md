# Expressions: a number that follows from something

An expression replaces a stored value with the reason for it. There are four places one is written, each
reading different names. Using a name where it is not read is an error. The grammar and every function:
[Expressions](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#3-expressions).

| Where | Written as | Reads | Does not read |
| --- | --- | --- | --- |
| A setting through time | `expr /abs/path "…"` | `$F`, `$T`, `$FPS`, `$NFRAMES`, `ch()`, `chf()`, `cht()`, `chramp()`, the maths functions | `@names` |
| A value for every point | `attributeSet` `{"name", "expression"}` | `@attribute`, `@position.x`, `@index`, `@total`, constants | time, channels |
| A surface | a pattern `definition`: `color`, `height`, `roughness`, `alpha`, `let` | `@u`, `@v`, `@x`, `@y`, `@seed`, `@t`, its `params`, the noise functions | channels, `$F` |
| A rule of growth | `lsystem` rules, a plant's `derive` | the rule's own arguments, arithmetic, conditions | everything else |

## Through time: `expr` and channels

`expr TARGET "EXPRESSION"` drives one number of an object (`/obj/name/tx`), a channel (`/ch/name/value`) or a
setting of a geometry node (`/geo/car/roll`). The whole expression is one word in double quotes; a path inside
it goes in single quotes.

What assets leave open to be driven, so that motion is a formula:

| Asset | Driven setting | Formula |
| --- | --- | --- |
| `street`, `junction`, `trafficSignal` | `time` | `"$T"`: cars drive, people walk, signals go round |
| `person` | `travel` | `"$T * 1.3"`: metres along its path at walking pace |
| `wheel`, `car` | `roll` | `"deg(distance / radius)"`: rolling without slipping. On a car it turns the car's own wheels, each the right way; a wheel wired in is fitted as made |
| `car` | `steer`, `lean`, `pitch`, `ride`, `braking`, `indicating`, `door` | from speed and heading: a car of wheelbase L at speed v turning at w radians a second steers `deg(atan(L * w / v))` |
| `swings` | `swing` | `"sin($T * 2.4) * 30"` |
| a pattern, `water` | `phase`, `time` | `"$F / 360"` |

A channel is a number with a name. Make one where several things follow the same cause:

```constructive-3d
add /ch/speed lag
set lagUp 1.5
expr /ch/speed/input/value "fit($T, 1, 2, 0, 8)"
add /ch/sway spring
set stiffness 90
set damping 5
expr /ch/sway/input/value "ch('/ch/speed') * 0.1"
```

| Channel | Use |
| --- | --- |
| a `.chan` table, `load channel FILE` | measured or recorded values |
| `ramp` with `stops`, read with `chramp(path, u)` | a curve drawn by hand, for easing or a profile |
| `lag` | a value that takes time to catch up: speed, a lamp warming |
| `spring` | a value that overshoots and settles: a body leaning out of a turn |
| `filter` | smoothing a noisy source |
| `limit` | clamp, loop, zigzag or quantize |

- `ch('/ch/x')` reads now; `chf('/ch/x', $F - 2 * i)` reads another frame, so one pulse runs down a row of
  things each a little later. `ch('tx')` in an object's own expression reads that object's own parameter.
- A difference between two frames is a rate: `(ch(p) - chf(p, $F - 1)) * $FPS`.
- `range /abs/path MIN MAX` holds a driven value within bounds, and `error` in place of clamping reports it.
- A channel may read channels and audio, never objects. No loops: a value may not depend on itself.

A shape written as a formula over many objects, in place of their coordinates:

```constructive-3d
repeat 8
add cube
name post-$i
expr /obj/post-$i/tx "4 * $i - 14"
expr /obj/post-$i/sy "1 + 3 * pow(abs(sin(ch('tx') * $PI / 28)), 1.4)"
end
```

Use this for a handful of things that move. For hundreds that stand still, give points an attribute and `copy`
them ([many.md](many.md)).

## For every point: attributes

`attributeRandom` draws a value for each point from the seed; `attributeSet` works one out from the others.
The draw depends only on the seed, the point's index and the attribute's name, so adding an attribute leaves
the others as they were.

```constructive-3d
add /geo/line resample
set curve {"kind":"curve","vertices":[[0,0,0],[40,0,0]]}
set count 8
add /geo/lots attributeRandom
set seed 7
set attributes [{"name":"floors","type":"integer","min":2,"max":6}]
connect /geo/line/points /geo/lots/points
add /geo/sized attributeSet
set attributes [{"name":"height","expression":"@floors * 3 + sin(@index / @total * $PI) * 4"}]
connect /geo/lots/points /geo/sized/points
```

A `copy` then binds a node's setting to `height` by name: [stamping.md](stamping.md).

A choice may be held to what fits: `"sizes"` with `"within": "length"` draws a car no longer than its parking
space. An expression with few values (`"@seed % 6 + 1"`) keeps a whole city to a handful of stored makings.

## For every place on a surface: patterns

A pattern is expressions of `@u` and `@v`. Give every noise its period so tiles meet, vary it at more than one
size, give it `height` and `roughness` as well as colour, and name its numbers in `params`. The full account:
[a pattern of your own](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-land-and-materials/references/your-own.md).

## What goes wrong

- **`check` passes and the picture is wrong or missing.** `check` compiles; `constructive-3d eval scene.c3d
  --frames 0:24` evaluates, and reports division by zero, a value that is not finite and a bad definition.
- **An `@name` in `expr`, or `$T` in a point expression.** Each is read only where the table above says.
- **Two drivers on one setting.** One `expr` per target; combine them in a channel.
- **A driven angle jumps.** `expr` writes the whole angle; keep it continuous (`deg(distance / radius)`, not a
  value wrapped to 360) or lag it.
