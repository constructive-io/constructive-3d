# A kind of your own: `definition`

A kind is data. A `definition` is a kind written in the scene. There are two shapes of it: one for a part, one
for a whole street. The catalogue's note:
[A kind of your own](https://github.com/constructive-io/constructive-3d/blob/main/docs/streets/README.md#a-kind-of-your-own).
How it works for every asset:
[Digital assets](https://github.com/constructive-io/constructive-3d/blob/main/docs/assets.md).

## A part of your own

Each thing that stands in a street takes a `definition`, and so do `utilityCover` and `roadPatch`. Laid over
the kind it is `from`, it says only what differs.

```constructive-3d
use @constructive-3d/streets

add /geo/seat bench
set definition {"from": "park", "numbers": {"length": 4}, "colors": {"color": "#2f5d3a"}}
add geo
name seat
connect /geo/seat/geometry /obj/seat/geometry
```

| In a definition | Meaning |
| --- | --- |
| `from` | The kind it is laid over. Left out: the node's `kind`, or its first kind. |
| `numbers` | Numbers of that kind, by name. A name the kind lacks is an error. |
| `choices` | The words the node takes from a few, by name: a signal's `lit`. |
| `colors` | Colours, by name, each `"#rrggbb"`. |
| `words` | What is written on it, by name: a sign's `text`. |

What is used for each setting is, in order: the setting of the node, the definition's, the kind's. So a `set`
after a definition still wins:

```constructive-3d
use @constructive-3d/streets

add /geo/sign streetSign
set definition {"from": "warning", "numbers": {"size": 1}, "words": {"text": "SLOW/CHILDREN"}}
add geo
name sign
connect /geo/sign/geometry /obj/sign/geometry

add /geo/signal trafficSignal
set definition {"from": "post", "choices": {"lit": "amber"}}
add geo
name signal
position 3 0 0
connect /geo/signal/geometry /obj/signal/geometry

add /geo/lid utilityCover
set definition {"from": "manhole", "numbers": {"width": 0.9, "length": 0.9}}
set bars 4
add geo
name lid
position 6 0 0
connect /geo/lid/geometry /obj/lid/geometry
```

The names a part has are in [furniture.md](furniture.md) and, for covers and patches, in
[surface.md](surface.md).

`road`, `roadLine` and `roadMarking` take no definition. A road of your own is a `section`: see
[surface.md](surface.md#a-road-by-its-lanes).

## A street of your own

A street's `definition` has its own shape, and is used in place of `kind`.

| Member | Meaning |
| --- | --- |
| `road` | Settings for its `road`. See [surface.md](surface.md). |
| `walk` | Settings for the `sidewalk` each side. Left out: no sidewalk, and what stands along the street stands on the ground. |
| `median` | The width of an island down the middle, on a road longer than 20. |
| `grates` | `true` for a `treeGrate` in every pit. |
| `cars`, `traffic`, `people` | As the settings of those names, from 0 to 1. |
| `furniture` | A list of parts and where each stands. See [streets.md](streets.md#changing-what-stands-along-it). |
| `about` | A line that says what it is. |

```constructive-3d
use @constructive-3d/streets

add /geo/street street
set length 60
set definition {"road": {"kind": "bike-lanes"}, "walk": {"width": 3, "pits": 10, "paving": "flags"}, "grates": true, "cars": 0.5, "people": 0.3, "furniture": [{"type": "c3d::streetLamp", "props": {"kind": "globe"}, "every": 18, "start": 6, "sides": "both", "back": 0.5}, {"type": "c3d::bench", "props": {"definition": {"from": "park", "numbers": {"length": 4}}}, "every": 30, "start": 15, "back": 0.9, "face": "walk"}]}
add geo
name street
connect /geo/street/geometry /obj/street/geometry
```

The bench there is a part of your own, written in its `props`. A setting of the street (`length`, `trees`,
`cars`, `seed`) is still laid over the definition.

To change a kind a little, do not write a definition: set `road`, `walk` or `furniture` on the street. See
[streets.md](streets.md).

## Kinds by name

A program that reads scenes gives definitions names, and they are then kinds like any other, for a street to
stand along itself: `streets(contexts, { parts })` for the parts, `streets(contexts, { kinds })` for whole
streets. The [Digital assets](https://github.com/constructive-io/constructive-3d/blob/main/docs/assets.md)
guide shows how.

## When one is wrong

A definition that is not an object, a `from` there is no kind of, a number the kind lacks, a number out of its
range, a colour that is not a colour or a part there is none of is an `invalid-street` error that names the node
and the setting. `constructive-3d eval` reports it; `check` alone does not build the street.
