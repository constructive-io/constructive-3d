# A kind of your own

Every node of these two packages takes a `definition`: `playground`, `swings`, `slide`, `climber`, `fountain`,
`monument`, `parkSteps`, `plaza`, `bridge` and `viaduct`. The full account:
[digital assets](https://github.com/constructive-io/constructive-3d/blob/main/docs/assets.md) and the
[specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#kinds-and-definitions).

Try the cheaper ways first. They give the same thing for the same words.

1. **A kind**: `set kind column`.
2. **A kind with settings changed**: `set kind column`, then `set height 40`.
3. **A definition**, when the settings should stay together, be copied from scene to scene, or be made by a
   program.

## A definition in the scene

A `definition` is a kind written where it is used. It is laid over the kind it is `from` and says only what
differs.

| In a definition | What it is |
| --- | --- |
| `from` | The kind it starts as. Left out: the node's `kind`, or its first kind. |
| `numbers` | Numbers of that kind, by name. A name the kind does not have is an error. |
| `choices` | Words the node takes from a few (`deck`, `pose`, `surface`), by name. |
| `colors` | Colours, by name, as `"#rrggbb"`. |

The names are the ones in the tables of [parks.md](parks.md) and [bridges.md](bridges.md).

A monument and a bridge of your own:

```constructive-3d
use @constructive-3d/parks
use @constructive-3d/structures

add /geo/hero monument
set definition {"from": "column", "numbers": {"height": 40, "figure": 5}, "choices": {"pose": "wave"}, "colors": {"bronze": "#6b5a2e"}}
add geo
name hero
connect /geo/hero/geometry /obj/hero/geometry

add /geo/crossing bridge
set definition {"from": "suspension", "numbers": {"span": 240, "tower": 40, "crossbars": 2}, "choices": {"deck": "truss"}, "colors": {"color": "#2f5d50"}}
add geo
name crossing
position 0 0 200
connect /geo/crossing/geometry /obj/crossing/geometry
```

## What wins

What is used for each setting is, in order: the setting of the node, the definition's, the kind's. So a
setting can still be laid over a definition, and a definition with no `from` is laid over the node's `kind`.

```constructive-3d
use @constructive-3d/parks
use @constructive-3d/structures

add /geo/pond fountain
set definition {"from": "basin", "numbers": {"radius": 8, "jets": 0}}
set rim 0.3
add geo
name pond
connect /geo/pond/geometry /obj/pond/geometry

add /geo/creek bridge
set kind footbridge
set definition {"numbers": {"span": 30}}
add geo
name creek
position 0 0 40
connect /geo/creek/geometry /obj/creek/geometry
```

The pond is a `basin` 8 in radius with no jets and a rim 0.3 high. The creek bridge is a `footbridge` with a
span of 30.

## Kinds by name

A program that reads scenes can give definitions names. They are then kinds like the ones in the catalogues,
asked for with `set kind`:

```ts
parks([], { kinds: { 'c3d::fountain': { pond: { from: 'basin', numbers: { radius: 8, jets: 0 } } } } })
structures([], { kinds: { 'c3d::bridge': { creek: { from: 'footbridge', numbers: { span: 30 } } } } })
```

Each call adds its package's nodes to a program's contexts, with those kinds among them. A scene then writes
`set kind pond` or `set kind creek`. `assets([], { kinds })` from `@constructive-3d/assets` takes kinds for
every package in one call. A name a node already has, or a `from` there is no kind of, is an error when the
contexts are made.

## What goes wrong

A `definition` that is not an object, a `from` there is no kind of, a number the kind does not have, or a
value of the wrong type is an `invalid-park` or `invalid-structure` error that names the node and the setting.
A number out of its range, a colour that is not a colour and a choice there is none of are errors as they are
when set on the node.
