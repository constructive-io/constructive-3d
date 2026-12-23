# @constructive-3d/patterns

Textures, clouds, water and skies for [Constructive3D](https://github.com/constructive-io/constructive-3d) scenes, written as expressions: brick, stone, wood, marble, a sky of cumulus, a harbour, and your own.

A pattern is a few expressions over a place on a surface that give its colour there, its height (for relief) and
its roughness. The package bakes one to images, the same on every machine and in every renderer, and puts it on a
mesh.

```
add /geo/wall box
set width 6
set height 3
set depth 0.3
add /geo/brick surfacePattern
set kind brick
connect /geo/wall/geometry /geo/brick/geometry
add geo
name wall
connect /geo/brick/geometry /obj/wall/geometry
```

The kinds are `brick`, `stone`, `concrete`, `plaster`, `wood`, `marble`, `tiles`, `shingles`, `asphalt`, `sand`,
`grass`, `rust`, `fabric` and `checker`. Each is pictured, with its numbers and colours, in
[the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md); `patternsCatalog()`
gives the same as data.

A kind's numbers and colours are changed by name, and `seed` gives another of the same:

```
set kind brick
set params {"across": 4, "mortar": 0.02}
set colors {"brick": "#8a7a5c", "mortar": "#e6e0d2"}
set seed 7
```

## Writing a pattern

A scene can write its own, as a definition:

```
add /geo/veined surfacePattern
set definition {"size": 2, "let": {"w": "fbm(@u * 3, @v * 3, 5, 0.55, 0, 3)", "vein": "pow(abs(sin((@u * 2 + @v + @w) * $PI)), 0.35)"}, "color": {"ramp": "@vein", "stops": [[0, "#4c4b55"], [0.55, "#cdc8c0"], [1, "#f1eee7"]]}, "roughness": "0.12 + 0.25 * (1 - @vein)"}
```

An expression is Constructive3D's own, with the functions for patterns (`noise2`, `fbm`, `ridged`, `billow`, `worley`,
`worley2`, `cell`, `checker`, `brick`, `brickid`, `fract`, `step`, `mix`, `bias`, `gain`). It reads `@u`, `@v`
(0 to 1 across a tile), `@x`, `@y` (the same in scene units), `@size`, `@seed`, `@t`, each of the pattern's
`params` and each value named in `let`. A colour is `"#rrggbb"`, `"@name"` for one of the pattern's `colors`, a
`ramp` over an expression, a `mix` of two colours by an expression, or `r`, `g` and `b`. A definition is described
in full under "Patterns" in the [specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md).

For the image to repeat with no seam, give each noise the number of units a tile holds as its period:
`fbm(@u * 8, @v * 8, 5, 0.5, 0, 8)`.

## Clouds

`clouds` is a layer of cloud. A kind of cloud is a pattern too: its `alpha` is where there is cloud. Beside the pattern a kind
says its `layer` (how high it floats, how deep and how heaped it is, how much light it stops), so the whole of a kind is one
definition, and a scene that names a kind and a seed has said a whole sky.

```
add /geo/sky clouds
set kind cumulus
set coverage 0.5
add geo
name clouds
connect /geo/sky/geometry /obj/clouds/geometry
```

The kinds are `cumulus`, `stratocumulus`, `altocumulus`, `cirrus`, `stratus`, `overcast`, `towering`, `puffs` and
`nimbus`. `cirrus` is falling ice: its pattern is only where the ice forms, and `fall`, `shear` and `veer` draw each
cell out into a hooked strand. `coverage`, `softness`,
`height`, `scale`, `seed` and `opacity` change one; `wind` and `speed` make it drift with the node's `time` input;
`horizon` says how much of it holds to the horizon (all of it, for `stratus` and `overcast`).
The layer is drawn in the sky, lit by the time of day (white at noon, pink at dusk, dark at night), casting no
shadow. It is one layer from any height: behind everything for an eye under it, in front of the ground for an eye
over it, and all round an eye that is inside it. Each kind is pictured in
[the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#clouds).

## Water

`water` is a surface of water. A kind of water is its waves, as numbers, and a pattern for its colour and ripples.

```
add /geo/bay water
set kind harbour
set width 200
set depth 120
add geo
name bay
connect /geo/bay/geometry /obj/bay/geometry
```

The kinds are `pond`, `pool`, `lake`, `river`, `harbour` and `sea`. `calm` scales the waves, `wind` turns them,
`level` is where the surface lies, and `colors` changes `deep` and `shallow`. The waves run with the node's `time`
input. The water mirrors the sky; Cycles mirrors everything else in it too. Each kind is pictured in
[the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#water).

## Ground that answers

`ground` is land that reads what is on it. A `path` across it is trodden to earth along its sides, yellows the grass
beside it and leaves its stones in it; a `groundMark` is a worn corner or a drift of leaves; a tree of
`@constructive-3d/plants` connected to it has shade, fallen leaves and bare earth at its roots. Each thing says what it
does as marks carried with its geometry, and the ground works out what it is at every place.

```
add /geo/walk path
set points [[0, 0, 30], [0, 0, -30]]
set width 2.4
add /geo/land ground
set width 60
set depth 80
connect /geo/walk/geometry /geo/land/paths
```

Ground need not be a plane, and what lies on it need not be painted on it. `relief` is a grid of heights (the lie
of the land, the swell of a lawn, the unevenness underfoot) for a ground to lie on: a path is then level across and
trodden a little below its verges. A ground hands on what it worked out as `land`, and `strew` reads that to lay
`stones`, `leaves` or `twigs` where they belong, each a shape and not a picture of one. A stone is part in the ground
(`sunk`), no two as far, and stones and twigs darken the ground under them (`shade`). `sward`, of
`@constructive-3d/plants`, reads the same land to plant the grass itself. A relief with `hills` rises to high
country far off, and `scatter` gives places on it, in groups, for trees to stand.

```
add /geo/hills relief
set width 60
set depth 80
add /geo/walk path
set points [[0, 0, 30], [0, 0, -30]]
add /geo/land ground
set width 60
set depth 80
connect /geo/walk/geometry /geo/land/paths
connect /geo/hills/grid /geo/land/relief
add /geo/stones strew
connect /geo/land/land /geo/stones/land
```

The [catalogue](../../docs/patterns/README.md#ground-that-answers) has every setting and every field.

## Skies

A sky by name is the weather in one line: the strength of the sun, the haze, and the cloud overhead.

```
world origin 37.7749 -122.4194 10
world datetime 2026-06-18T16:30:00-07:00
include skies/overcast.c3d
```

There are fourteen: `clear`, `fair`, `hazy`, `mackerel`, `broken`, `overcast`, `fog`, `marine`, `mist`, `damp`, `storm`, `rain`, `rainfall` and `clearing`. The time of day
stays the scene's own. Each is a small scene file of `world` lines and `clouds` nodes, pictured and listed in
[the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/patterns/README.md#skies); lines after the
include change it, and a copy beside the scene (`skies/overcast.c3d`) is used in place of the built-in one.

The `constructive-3d` and `constructive-3d-blender` commands know the skies. A host of its own lets a scene include them by reading
the scene's files through `withSkies`:

```ts
import { patterns, withSkies } from '@constructive-3d/patterns';

compileScene({ path, text }, { contexts: patterns(), readFile: withSkies(readMyFile) });
```

## Installing the nodes

Pass `patterns()` as the `contexts` of whatever compiles the scene:

```ts
import { compileScene } from '@constructive-3d/core';
import { patterns } from '@constructive-3d/patterns';

const scene = compileScene({ path: 'wall.c3d', text }, { contexts: patterns() });
```

A host with extension contexts of its own passes them in: `patterns(otherContexts)`. The Constructive3D command line
installs the nodes for every scene. A host can add patterns and clouds of its own by name:
`patterns([], { kinds: { slate: { color: ..., height: ... } }, clouds: { smoke: { layer: { height: 200, depth: 90 }, color: ..., alpha: ... } }, waters: { mud: { surface: { color: ... } } } })`. `bakePattern(definition, options)` makes the
images with no scene at all.

## What the nodes need from a renderer

`surfacePattern` makes ordinary meshes that carry their images (`image`, and where the pattern has them `normalImage` and
`roughnessImage`: each `{ width, height, pixels }`, RGBA bytes row by row from the bottom, repeating). `@constructive-3d/threejs`
draws all three; the roughness shows on an object drawn with the physical material (one that sets `roughness`, or
any geometry under sky lighting). `@constructive-3d/blender` sends the same images to Cycles, so both draw the same pixels.

`ground` makes its cover's mesh with a member `blend`: an image of weights over the whole ground and up to three
other repeating images to lay over the cover by it. `@constructive-3d/threejs` draws it; a renderer that does not
know `blend` draws the cover alone.

`clouds` makes a mesh marked `sky: true`, which `@constructive-3d/threejs` and `@constructive-3d/blender` draw in the sky. A renderer
that does not know the mark draws it as a mesh with an image, high overhead.

`water` makes a mesh with its colour and ripples as images and one `roughness` for the whole of it, which
`@constructive-3d/threejs` and `@constructive-3d/blender` use in place of the object's own.
