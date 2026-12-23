# Patterns: the catalogue

Every texture `@constructive-3d/patterns` knows by name: 22 kinds. Each is a few expressions over a place on a
surface, baked to images, and `surfacePattern` puts one on a mesh. A scene can change a kind's numbers and colours,
or write a pattern of its own in the same words.

This page is written by the package from its own data (`patternsCatalog()`), so it lists what the code holds:
`node packages/patterns/scripts/catalog.mts` writes it again, and `--render` makes the pictures. What a
definition can hold is in the specification under [Patterns](../SPEC.md#patterns).

- [Kinds](#kinds): [`brick`](#brick), [`stone`](#stone), [`concrete`](#concrete), [`plaster`](#plaster), [`wood`](#wood), [`marble`](#marble), [`tiles`](#tiles), [`shingles`](#shingles), [`asphalt`](#asphalt), [`sand`](#sand), [`grass`](#grass), [`rust`](#rust), [`fabric`](#fabric), [`rock`](#rock), [`bark`](#bark), [`gravel`](#gravel), [`granite`](#granite), [`cobbles`](#cobbles), [`siding`](#siding), [`earth`](#earth), [`litter`](#litter), [`checker`](#checker)
- [Changing a kind](#changing-a-kind)
- [Writing your own](#writing-your-own)
- [Clouds](#clouds): [`cumulus`](#cumulus), [`stratocumulus`](#stratocumulus), [`altocumulus`](#altocumulus), [`cirrus`](#cirrus), [`stratus`](#stratus), [`overcast`](#overcast), [`towering`](#towering), [`puffs`](#puffs), [`nimbus`](#nimbus)
- [Water](#water): [`pond`](#pond), [`pool`](#pool), [`lake`](#lake), [`river`](#river), [`harbour`](#harbour), [`sea`](#sea)
- [Skies](#skies): [`clear`](#sky-clear), [`fair`](#sky-fair), [`hazy`](#sky-hazy), [`mackerel`](#sky-mackerel), [`broken`](#sky-broken), [`overcast`](#sky-overcast), [`fog`](#sky-fog), [`marine`](#sky-marine), [`mist`](#sky-mist), [`damp`](#sky-damp), [`storm`](#sky-storm), [`rain`](#sky-rain), [`rainfall`](#sky-rainfall), [`clearing`](#sky-clearing)

## Using one

A mesh or a box connected to the node comes out wearing the pattern, at its true size on every face: a brick is as
long on a short wall as on a long one.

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

With nothing connected, the node gives a piece of surface `width` by `depth`, lying `flat` or standing
`upright` (`lie`): a floor, a path, a panel. `resolution` is how many pixels a tile of the image is across
(128), and `size` how far one tile reaches.

Ground does not meet other ground along a ruled line. `ragged` gives a flat piece an edge that wanders: it is
how far in from the outline the edge may run, in metres. The piece is whole inside that margin, and across it the
edge goes in and out in bays with a finer tooth on them, a different edge for every `seed`. Its corners are
rounded by as much, so a piece that is nearly all margin is a patch of no particular shape.

    add /geo/lawn surfacePattern
    set kind grass
    set width 12
    set depth 8
    set ragged 0.4

### No repeats

A pattern is written to repeat every tile, so that its image can be laid edge to edge. Laid over a quay or a wall
many tiles wide, one tile repeated is seen at once: the same light stone, every two metres, in rows. So a surface
wider than a tile is given an image of several tiles, no two alike: every noise in the pattern then repeats over
all of them and not over one. `tiles` says how many each way; left at 0 it is as many as the surface is across, up
to 8 (and no more than keeps the image to 1024 pixels). A kind can use the room: `stone` is weathered in patches
wider than a tile, which only an image of several tiles shows.

An image is worked out when it is first drawn. A scene that is only checked, or written out as text, makes none.

## Kinds

![brick, stone, concrete, plaster, wood](../gallery/catalog/patterns/patterns-1.jpg)

Left to right:

1. `brick`
2. `stone`
3. `concrete`
4. `plaster`
5. `wood`

![marble, tiles, shingles, asphalt, sand](../gallery/catalog/patterns/patterns-2.jpg)

Left to right:

1. `marble`
2. `tiles`
3. `shingles`
4. `asphalt`
5. `sand`

![grass, rust, fabric, rock, bark](../gallery/catalog/patterns/patterns-3.jpg)

Left to right:

1. `grass`
2. `rust`
3. `fabric`
4. `rock`
5. `bark`

![gravel, granite, cobbles, siding, earth](../gallery/catalog/patterns/patterns-4.jpg)

Left to right:

1. `gravel`
2. `granite`
3. `cobbles`
4. `siding`
5. `earth`

![litter, checker](../gallery/catalog/patterns/patterns-5.jpg)

Left to right:

1. `litter`
2. `checker`

### `brick`

A brick wall in running bond: courses of bricks, each half a brick along from the one below, no two bricks quite the same shade, with joints set back.

A tile is 1.2 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `across` | 5 | 1 | 40 | How many bricks a tile holds along a course. |
| `courses` | 16 | 2 | 80 | How many courses a tile holds (an even number). |
| `mortar` | 0.012 | 0 | 0.05 | The width of a joint. |
| `vary` | 0.6 | 0 | 1 | How much one brick differs from the next. |

Colours: `dark` #6e3324, `brick` #99472f, `light` #b8674a, `mortar` #b9b2a4.

<details><summary>Its definition</summary>

```json
{
  "size": 1.2,
  "params": {
    "across": {
      "default": 5,
      "min": 1,
      "max": 40
    },
    "courses": {
      "default": 16,
      "min": 2,
      "max": 80
    },
    "mortar": {
      "default": 0.012,
      "min": 0,
      "max": 0.05
    },
    "vary": {
      "default": 0.6,
      "min": 0,
      "max": 1
    }
  },
  "colors": {
    "dark": "#6e3324",
    "brick": "#99472f",
    "light": "#b8674a",
    "mortar": "#b9b2a4"
  },
  "let": {
    "n": "max(1, round(@across))",
    "m": "2 * max(1, round(@courses / 2))",
    "l": "@size / @n",
    "h": "@size / @m",
    "d": "brick(@x, @y, @l, @h, @mortar)",
    "face": "smoothstep(0, 0.004, @d)",
    "id": "brickid(@x, @y, @l, @h, 0, @n, @m)",
    "grain": "fbm(@u * 40, @v * 40, 3, 0.5, 0, 40)"
  },
  "color": {
    "mix": [
      "@mortar",
      {
        "ramp": "0.5 + (@id - 0.5) * @vary + @grain * 0.12",
        "stops": [
          [
            0,
            "@dark"
          ],
          [
            0.5,
            "@brick"
          ],
          [
            1,
            "@light"
          ]
        ]
      }
    ],
    "by": "@face"
  },
  "height": "@face * 0.006 + @grain * 0.0008",
  "roughness": "0.92 - 0.08 * @face"
}
```

</details>

### `stone`

Flagstones: irregular stones of several greys fitted together, large and small, with a dark joint between them, and weathered lighter in some places than in others.

A tile is 2 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `stones` | 5 | 1 | 30 | How many stones a tile holds each way. |
| `joint` | 0.06 | 0 | 0.3 | The width of a joint, as a share of a stone. |
| `vary` | 0.75 | 0 | 1.5 | How much the stones differ in size: at 0 they are all much alike. |

Colours: `dark` #6b665e, `stone` #8f8a80, `light` #aaa598, `joint` #4a463f.

<details><summary>Its definition</summary>

```json
{
  "size": 2,
  "params": {
    "stones": {
      "default": 5,
      "min": 1,
      "max": 30
    },
    "joint": {
      "default": 0.06,
      "min": 0,
      "max": 0.3
    },
    "vary": {
      "default": 0.75,
      "min": 0,
      "max": 1.5
    }
  },
  "colors": {
    "dark": "#6b665e",
    "stone": "#8f8a80",
    "light": "#aaa598",
    "joint": "#4a463f"
  },
  "let": {
    "n": "max(1, round(@stones))",
    "px": "@u * @n + fbm(@u * 2, @v * 2, 2, 0.5, 11, 2) * @vary",
    "py": "@v * @n + fbm(@u * 2, @v * 2, 2, 0.5, 12, 2) * @vary",
    "edge": "worley2(@px, @py, 0, @n)",
    "face": "smoothstep(@joint * 0.5, @joint, @edge)",
    "id": "cell(@px, @py, 0, @n)",
    "grain": "fbm(@u * 24, @v * 24, 4, 0.55, 5, 24)",
    "weather": "fbm(@u, @v, 3, 0.5, 9, 1)"
  },
  "color": {
    "mix": [
      "@joint",
      {
        "ramp": "0.5 + (@id - 0.5) * 0.75 + @grain * 0.25 + @weather * 0.45",
        "stops": [
          [
            0,
            "@dark"
          ],
          [
            0.5,
            "@stone"
          ],
          [
            1,
            "@light"
          ]
        ]
      }
    ],
    "by": "@face"
  },
  "height": "@face * 0.012 + @grain * 0.002",
  "roughness": "0.9 - 0.15 * @face"
}
```

</details>

### `concrete`

Poured concrete: pale grey in soft blotches, with fine speckle and a few pinholes.

A tile is 2 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `blotch` | 0.5 | 0 | 1 | How strong the blotches are. |

Colours: `dark` #8a8882, `light` #bcb9b0.

<details><summary>Its definition</summary>

```json
{
  "size": 2,
  "params": {
    "blotch": {
      "default": 0.5,
      "min": 0,
      "max": 1
    }
  },
  "colors": {
    "dark": "#8a8882",
    "light": "#bcb9b0"
  },
  "let": {
    "a": "fbm(@u * 3, @v * 3, 5, 0.5, 0, 3)",
    "s": "noise2(@u * 96, @v * 96, 1, 96)",
    "pit": "(1 - smoothstep(0.02, 0.12, worley(@u * 30, @v * 30, 2, 30))) * step(0.9, cell(@u * 30, @v * 30, 2, 30))"
  },
  "color": {
    "ramp": "0.5 + @a * @blotch + @s * 0.08 - @pit * 0.4",
    "stops": [
      [
        0,
        "@dark"
      ],
      [
        1,
        "@light"
      ]
    ]
  },
  "height": "@s * 0.0005 - @pit * 0.002",
  "roughness": "0.88"
}
```

</details>

### `plaster`

Rendered wall: one colour, thrown on rough, with soft swells of light and shade.

A tile is 1.5 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `rough` | 0.6 | 0 | 1 | How rough the surface is thrown. |

Colours: `shade` #c9bfa8, `wall` #ded5bf.

<details><summary>Its definition</summary>

```json
{
  "size": 1.5,
  "params": {
    "rough": {
      "default": 0.6,
      "min": 0,
      "max": 1
    }
  },
  "colors": {
    "shade": "#c9bfa8",
    "wall": "#ded5bf"
  },
  "let": {
    "a": "billow(@u * 12, @v * 12, 4, 0.6, 0, 12)",
    "b": "fbm(@u * 2, @v * 2, 3, 0.5, 4, 2)"
  },
  "color": {
    "ramp": "0.55 + @b * 0.35 - @a * 0.25 * @rough",
    "stops": [
      [
        0,
        "@shade"
      ],
      [
        1,
        "@wall"
      ]
    ]
  },
  "height": "@a * 0.004 * @rough",
  "roughness": "0.95"
}
```

</details>

### `wood`

Boards laid side by side: each its own tone, with the grain running along it and a dark line between boards.

A tile is 1.2 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `boards` | 6 | 1 | 40 | How many boards a tile holds. |
| `grain` | 0.6 | 0 | 1 | How strong the grain is. |

Colours: `dark` #5c4129, `wood` #8a6540, `light` #a98253, `gap` #2e2117.

<details><summary>Its definition</summary>

```json
{
  "size": 1.2,
  "params": {
    "boards": {
      "default": 6,
      "min": 1,
      "max": 40
    },
    "grain": {
      "default": 0.6,
      "min": 0,
      "max": 1
    }
  },
  "colors": {
    "dark": "#5c4129",
    "wood": "#8a6540",
    "light": "#a98253",
    "gap": "#2e2117"
  },
  "let": {
    "n": "max(1, round(@boards))",
    "row": "floor(@v * @n)",
    "f": "fract(@v * @n)",
    "gap": "smoothstep(0, 0.035, min(@f, 1 - @f))",
    "wave": "fbm(@u * 2, @v * @n * 3, 4, 0.55, @row * 13, 2, @n * 3)",
    "ring": "abs(fract(@f * 5 + @wave * 1.6 + rand(@row + 7)) - 0.5) * 2",
    "tone": "rand(@row * 3 + 1 + @seed)"
  },
  "color": {
    "mix": [
      "@gap",
      {
        "ramp": "0.2 + @tone * 0.6 + (@ring - 0.5) * 0.5 * @grain",
        "stops": [
          [
            0,
            "@dark"
          ],
          [
            0.5,
            "@wood"
          ],
          [
            1,
            "@light"
          ]
        ]
      }
    ],
    "by": "@gap"
  },
  "height": "@gap * 0.003 + @ring * 0.0004 * @grain",
  "roughness": "0.6 + 0.15 * @ring"
}
```

</details>

### `marble`

Polished marble: pale, with dark veins that wander and fork, and a faint cloud between them.

A tile is 2 across. It gives its colours and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `veins` | 2 | 1 | 12 | How many veins cross a tile. |
| `wander` | 1.1 | 0 | 4 | How far the veins wander from straight. |

Colours: `vein` #4c4b55, `cloud` #cdc8c0, `marble` #f1eee7.

<details><summary>Its definition</summary>

```json
{
  "size": 2,
  "params": {
    "veins": {
      "default": 2,
      "min": 1,
      "max": 12
    },
    "wander": {
      "default": 1.1,
      "min": 0,
      "max": 4
    }
  },
  "colors": {
    "vein": "#4c4b55",
    "cloud": "#cdc8c0",
    "marble": "#f1eee7"
  },
  "let": {
    "w": "fbm(@u * 3, @v * 3, 5, 0.55, 0, 3)",
    "fine": "fbm(@u * 9, @v * 9, 4, 0.5, 2, 9)",
    "line": "abs(sin((@u * max(1, round(@veins)) + @v + @w * @wander) * $PI))",
    "vein": "pow(@line, 0.35) * (0.85 + 0.15 * @fine)"
  },
  "color": {
    "ramp": "@vein",
    "stops": [
      [
        0,
        "@vein"
      ],
      [
        0.55,
        "@cloud"
      ],
      [
        1,
        "@marble"
      ]
    ]
  },
  "roughness": "0.12 + 0.25 * (1 - @vein)"
}
```

</details>

### `tiles`

Square tiles in two colours laid as a board, with grout between and a slight shine.

A tile is 1.2 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `count` | 4 | 2 | 40 | How many tiles a tile of the pattern holds each way (an even number). |
| `grout` | 0.03 | 0 | 0.2 | The width of the grout, as a share of a tile. |

Colours: `one` #e9e4d8, `two` #3e5a66, `grout` #8f8b82.

<details><summary>Its definition</summary>

```json
{
  "size": 1.2,
  "params": {
    "count": {
      "default": 4,
      "min": 2,
      "max": 40
    },
    "grout": {
      "default": 0.03,
      "min": 0,
      "max": 0.2
    }
  },
  "colors": {
    "one": "#e9e4d8",
    "two": "#3e5a66",
    "grout": "#8f8b82"
  },
  "let": {
    "n": "2 * max(1, round(@count / 2))",
    "fx": "fract(@u * @n)",
    "fy": "fract(@v * @n)",
    "face": "smoothstep(@grout * 0.5, @grout, min(min(@fx, 1 - @fx), min(@fy, 1 - @fy)))",
    "which": "checker(@u * @n, @v * @n)",
    "shade": "rand(floor(@u * @n) * 31 + floor(@v * @n) * 17 + @seed) * 0.08"
  },
  "color": {
    "mix": [
      "@grout",
      {
        "mix": [
          "@one",
          "@two"
        ],
        "by": "@which"
      }
    ],
    "by": "@face * (1 - @shade)"
  },
  "height": "@face * 0.003",
  "roughness": "0.75 - 0.5 * @face"
}
```

</details>

### `shingles`

Roof shingles: rows of tabs that overlap the row below, each darker under the row above and a little different from its neighbour.

A tile is 1.2 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `across` | 6 | 1 | 40 | How many tabs a tile holds along a row. |
| `rows` | 8 | 2 | 60 | How many rows a tile holds (an even number). |
| `vary` | 0.5 | 0 | 1 | How much one tab differs from the next. |

Colours: `dark` #3c3f45, `shingle` #5a5e66, `light` #787c84, `gap` #1f2023.

<details><summary>Its definition</summary>

```json
{
  "size": 1.2,
  "params": {
    "across": {
      "default": 6,
      "min": 1,
      "max": 40
    },
    "rows": {
      "default": 8,
      "min": 2,
      "max": 60
    },
    "vary": {
      "default": 0.5,
      "min": 0,
      "max": 1
    }
  },
  "colors": {
    "dark": "#3c3f45",
    "shingle": "#5a5e66",
    "light": "#787c84",
    "gap": "#1f2023"
  },
  "let": {
    "n": "max(1, round(@across))",
    "m": "2 * max(1, round(@rows / 2))",
    "l": "@size / @n",
    "h": "@size / @m",
    "slot": "smoothstep(0, 0.006, brick(@x, @y, @l, @h, 0.012))",
    "lap": "fract(@y / @h)",
    "id": "brickid(@x, @y, @l, @h, 0, @n, @m)",
    "grit": "noise2(@u * 80, @v * 80, 3, 80)"
  },
  "color": {
    "mix": [
      "@gap",
      {
        "ramp": "0.5 + (@id - 0.5) * @vary + @grit * 0.15 - smoothstep(0.75, 1, @lap) * 0.5",
        "stops": [
          [
            0,
            "@dark"
          ],
          [
            0.5,
            "@shingle"
          ],
          [
            1,
            "@light"
          ]
        ]
      }
    ],
    "by": "@slot"
  },
  "height": "(1 - @lap) * 0.008 * @slot",
  "roughness": "0.9"
}
```

</details>

### `asphalt`

Road surface: near black, made of small stones of slightly different greys, worn paler in patches.

A tile is 2 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `wear` | 0.4 | 0 | 1 | How much of it is worn paler. |

Colours: `tar` #2b2b2d, `stone` #4a4a4c, `worn` #6a6965.

<details><summary>Its definition</summary>

```json
{
  "size": 2,
  "params": {
    "wear": {
      "default": 0.4,
      "min": 0,
      "max": 1
    }
  },
  "colors": {
    "tar": "#2b2b2d",
    "stone": "#4a4a4c",
    "worn": "#6a6965"
  },
  "let": {
    "id": "cell(@u * 70, @v * 70, 0, 70)",
    "d": "worley(@u * 70, @v * 70, 0, 70)",
    "patch": "smoothstep(0.1, 0.5, 0.5 + fbm(@u * 3, @v * 3, 4, 0.5, 6, 3)) * @wear"
  },
  "color": {
    "ramp": "@id * 0.6 + @patch * 0.5 + (0.5 - @d) * 0.2",
    "stops": [
      [
        0,
        "@tar"
      ],
      [
        0.5,
        "@stone"
      ],
      [
        1,
        "@worn"
      ]
    ]
  },
  "height": "(0.5 - @d) * 0.0015",
  "roughness": "0.95"
}
```

</details>

### `sand`

Sand blown into ripples: pale, with long low ridges that wander, and darker in the hollows.

A tile is 3 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `ripples` | 9 | 1 | 40 | How many ripples cross a tile. |
| `rippled` | 1 | 0 | 1 | How strongly it is rippled: 1 is sand the wind has worked, 0 sand trodden or washed smooth. |

Colours: `hollow` #b79a6c, `sand` #d6bd8c, `crest` #e8d6ab.

<details><summary>Its definition</summary>

```json
{
  "size": 3,
  "params": {
    "ripples": {
      "default": 9,
      "min": 1,
      "max": 40
    },
    "rippled": {
      "default": 1,
      "min": 0,
      "max": 1
    }
  },
  "colors": {
    "hollow": "#b79a6c",
    "sand": "#d6bd8c",
    "crest": "#e8d6ab"
  },
  "let": {
    "w": "fbm(@u * 3, @v * 3, 4, 0.5, 0, 3)",
    "r": "0.5 + 0.5 * sin((@v * max(1, round(@ripples)) + @w * 1.4) * $TAU)",
    "s": "noise2(@u * 120, @v * 120, 4, 120)",
    "a": "@rippled * (0.3 + 0.7 * smoothstep(0.35, 0.7, fbm(@u * 2, @v * 2, 3, 0.5, 5, 2)))"
  },
  "color": {
    "ramp": "0.5 + (@r - 0.5) * 0.8 * @a + (@w - 0.5) * 0.3 + @s * 0.08",
    "stops": [
      [
        0,
        "@hollow"
      ],
      [
        0.5,
        "@sand"
      ],
      [
        1,
        "@crest"
      ]
    ]
  },
  "height": "@r * 0.02 * @a",
  "roughness": "0.97"
}
```

</details>

### `grass`

A mown lawn seen from standing height: greens in soft patches, with fine blades of lighter and darker green.

A tile is 3 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `patchy` | 0.5 | 0 | 1 | How uneven the lawn is. |
| `dry` | 0 | 0 | 1 | How parched the lawn is: 0 is watered, 0.5 has gone to straw in patches, 1 is straw nearly all over. |

Colours: `dark` #2f5a26, `grass` #4a7a34, `light` #6f9a45, `sere` #8a8a4a, `straw` #b5a268, `pale` #cdbb84.

<details><summary>Its definition</summary>

```json
{
  "size": 3,
  "params": {
    "patchy": {
      "default": 0.5,
      "min": 0,
      "max": 1
    },
    "dry": {
      "default": 0,
      "min": 0,
      "max": 1
    }
  },
  "colors": {
    "dark": "#2f5a26",
    "grass": "#4a7a34",
    "light": "#6f9a45",
    "sere": "#8a8a4a",
    "straw": "#b5a268",
    "pale": "#cdbb84"
  },
  "let": {
    "a": "fbm(@u * 4, @v * 4, 4, 0.55, 0, 4)",
    "blade": "ridged(@u * 60, @v * 20, 3, 0.6, 2, 60, 20)",
    "thin": "smoothstep(0.55, 0.8, 0.5 + fbm(@u * 2, @v * 2, 3, 0.5, 9, 2)) * @patchy",
    "parched": "smoothstep(1.15 - @dry * 1.3, 1.45 - @dry * 1.3, 0.5 + 0.5 * fbm(@u * 3, @v * 3, 4, 0.55, 5, 3) + (@blade - 0.6) * 0.25)"
  },
  "color": {
    "mix": [
      {
        "mix": [
          {
            "ramp": "0.5 + @a * 0.5 * @patchy + (@blade - 0.6) * 0.7",
            "stops": [
              [
                0,
                "@dark"
              ],
              [
                0.5,
                "@grass"
              ],
              [
                1,
                "@light"
              ]
            ]
          },
          "@sere"
        ],
        "by": "@thin * 0.6"
      },
      {
        "ramp": "0.5 + @a * 0.4 + (@blade - 0.6) * 0.9",
        "stops": [
          [
            0,
            "@sere"
          ],
          [
            0.5,
            "@straw"
          ],
          [
            1,
            "@pale"
          ]
        ]
      }
    ],
    "by": "@parched * 0.94"
  },
  "height": "@blade * 0.004",
  "roughness": "0.95"
}
```

</details>

### `rust`

Painted steel going to rust: smooth paint, eaten through in patches that are rough, orange at the edges and dark in the middle.

A tile is 1.5 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `eaten` | 0.45 | 0 | 1 | How much of the paint has gone. |

Colours: `paint` #5f7d86, `edge` #b5622b, `rust` #6b3a1e, `pit` #3a241a.

<details><summary>Its definition</summary>

```json
{
  "size": 1.5,
  "params": {
    "eaten": {
      "default": 0.45,
      "min": 0,
      "max": 1
    }
  },
  "colors": {
    "paint": "#5f7d86",
    "edge": "#b5622b",
    "rust": "#6b3a1e",
    "pit": "#3a241a"
  },
  "let": {
    "a": "0.5 + 0.5 * fbm(@u * 4, @v * 4, 5, 0.6, 0, 4)",
    "gone": "smoothstep(1 - @eaten - 0.05, 1 - @eaten + 0.05, @a)",
    "deep": "smoothstep(1 - @eaten, 1 - @eaten + 0.35, @a)",
    "pit": "billow(@u * 30, @v * 30, 3, 0.5, 3, 30)"
  },
  "color": {
    "mix": [
      "@paint",
      {
        "ramp": "@deep + (@pit - 0.3) * 0.4",
        "stops": [
          [
            0,
            "@edge"
          ],
          [
            0.5,
            "@rust"
          ],
          [
            1,
            "@pit"
          ]
        ]
      }
    ],
    "by": "@gone"
  },
  "height": "0 - @gone * (0.001 + @pit * 0.002)",
  "roughness": "0.3 + 0.65 * @gone"
}
```

</details>

### `fabric`

Woven cloth: threads over and under each other, in two colours for warp and weft.

A tile is 0.3 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `threads` | 24 | 2 | 120 | How many threads cross a tile each way. |

Colours: `warp` #7a8aa0, `weft` #c9c3b4, `shade` #3c4350.

<details><summary>Its definition</summary>

```json
{
  "size": 0.3,
  "params": {
    "threads": {
      "default": 24,
      "min": 2,
      "max": 120
    }
  },
  "colors": {
    "warp": "#7a8aa0",
    "weft": "#c9c3b4",
    "shade": "#3c4350"
  },
  "let": {
    "n": "max(1, round(@threads / 2)) * 2",
    "over": "checker(@u * @n, @v * @n)",
    "fx": "fract(@u * @n)",
    "fy": "fract(@v * @n)",
    "round": "mix(sin(@fx * $PI), sin(@fy * $PI), @over)",
    "fuzz": "noise2(@u * @n * 4, @v * @n * 4, 1, @n * 4)"
  },
  "color": {
    "mix": [
      "@shade",
      {
        "mix": [
          "@warp",
          "@weft"
        ],
        "by": "@over"
      }
    ],
    "by": "0.35 + 0.65 * @round + @fuzz * 0.1"
  },
  "height": "@round * 0.0006",
  "roughness": "0.98"
}
```

</details>

### `rock`

A face of rock: split by cracks into blocks, no two of one grey, rough all over, with lichen growing on it in patches.

A tile is 3 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `blocks` | 4 | 1 | 20 | How many blocks the cracks split a tile into, each way. |
| `growth` | 0.35 | 0 | 1 | How much of it lichen has taken. |

Colours: `dark` #4d4a45, `rock` #7d7a72, `light` #a5a195, `lichen` #8d8f4e.

<details><summary>Its definition</summary>

```json
{
  "size": 3,
  "params": {
    "blocks": {
      "default": 4,
      "min": 1,
      "max": 20
    },
    "growth": {
      "default": 0.35,
      "min": 0,
      "max": 1
    }
  },
  "colors": {
    "dark": "#4d4a45",
    "rock": "#7d7a72",
    "light": "#a5a195",
    "lichen": "#8d8f4e"
  },
  "let": {
    "n": "max(1, round(@blocks))",
    "px": "@u * @n + fbm(@u * 2, @v * 2, 2, 0.5, 21, 2) * 0.9",
    "py": "@v * @n + fbm(@u * 2, @v * 2, 2, 0.5, 22, 2) * 0.9",
    "crack": "smoothstep(0, 0.07, worley2(@px, @py, 3, @n))",
    "id": "cell(@px, @py, 3, @n)",
    "rough": "ridged(@u * 8, @v * 8, 5, 0.55, 4, 8)",
    "grain": "fbm(@u * 32, @v * 32, 3, 0.5, 6, 32)",
    "moss": "smoothstep(0.55, 0.75, 0.5 + fbm(@u * 3, @v * 3, 4, 0.5, 15, 3)) * @growth"
  },
  "color": {
    "mix": [
      {
        "ramp": "0.45 + (@id - 0.5) * 0.5 + (@rough - 0.5) * 0.5 + @grain * 0.2 - (1 - @crack) * 0.6",
        "stops": [
          [
            0,
            "@dark"
          ],
          [
            0.5,
            "@rock"
          ],
          [
            1,
            "@light"
          ]
        ]
      },
      "@lichen"
    ],
    "by": "@moss * 0.7"
  },
  "height": "@crack * 0.03 + @rough * 0.04 + (@id - 0.5) * 0.03",
  "roughness": "0.93"
}
```

</details>

### `bark`

The bark of a tree: ridges that run up the trunk, parting and joining, with deep furrows between them.

A tile is 0.8 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `ridges` | 7 | 1 | 40 | How many ridges a tile holds across. |

Colours: `furrow` #2a211a, `bark` #5a4636, `light` #857059.

<details><summary>Its definition</summary>

```json
{
  "size": 0.8,
  "params": {
    "ridges": {
      "default": 7,
      "min": 1,
      "max": 40
    }
  },
  "colors": {
    "furrow": "#2a211a",
    "bark": "#5a4636",
    "light": "#857059"
  },
  "let": {
    "n": "max(1, round(@ridges))",
    "w": "fbm(@u * 3, @v * 2, 3, 0.5, 2, 3, 2)",
    "ridge": "ridged(@u * @n + @w * 1.2, @v * 2, 4, 0.55, 5, @n, 2)",
    "flake": "fbm(@u * @n * 2, @v * 10, 3, 0.5, 8, @n * 2, 10)"
  },
  "color": {
    "ramp": "@ridge * 0.9 + @flake * 0.15",
    "stops": [
      [
        0,
        "@furrow"
      ],
      [
        0.5,
        "@bark"
      ],
      [
        1,
        "@light"
      ]
    ]
  },
  "height": "@ridge * 0.012",
  "roughness": "0.96"
}
```

</details>

### `gravel`

Loose gravel: small stones of many greys and browns lying on one another, dark in the gaps between them.

A tile is 1 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `stones` | 28 | 2 | 120 | How many stones a tile holds each way. |

Colours: `gap` #3a352e, `stone` #8c857a, `light` #b9b2a4, `warm` #9a7a58.

<details><summary>Its definition</summary>

```json
{
  "size": 1,
  "params": {
    "stones": {
      "default": 28,
      "min": 2,
      "max": 120
    }
  },
  "colors": {
    "gap": "#3a352e",
    "stone": "#8c857a",
    "light": "#b9b2a4",
    "warm": "#9a7a58"
  },
  "let": {
    "n": "max(2, round(@stones))",
    "d": "worley(@u * @n, @v * @n, 1, @n)",
    "id": "cell(@u * @n, @v * @n, 1, @n)",
    "top": "1 - smoothstep(0, 0.5, @d)"
  },
  "color": {
    "mix": [
      {
        "ramp": "@id * 0.75 + 0.15 - smoothstep(0.25, 0.55, @d) * 0.6",
        "stops": [
          [
            0,
            "@gap"
          ],
          [
            0.5,
            "@stone"
          ],
          [
            1,
            "@light"
          ]
        ]
      },
      "@warm"
    ],
    "by": "step(0.7, rand(@id * 91 + 3)) * 0.5 * @top"
  },
  "height": "@top * 0.012",
  "roughness": "0.9"
}
```

</details>

### `granite`

A path of decomposed granite, rolled: fine tan grit packed firm, with the coarser pieces of the same rock lying in it and on it, a few as big as a thumbnail.

A tile is 1.2 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `loose` | 0.5 | 0 | 1 | How much loose grit lies on the packed surface: 0 is swept and rolled hard, 1 freshly laid. |
| `pieces` | 1 | 0 | 3 | How many of the coarser pieces show, as a share of what is usual. |

Colours: `damp` #9c8560, `fines` #c4aa80, `pale` #dcc8a0, `stone` #cfc3ad, `quartz` #e8e2d4, `rust` #b07c52.

<details><summary>Its definition</summary>

```json
{
  "size": 1.2,
  "params": {
    "loose": {
      "default": 0.5,
      "min": 0,
      "max": 1
    },
    "pieces": {
      "default": 1,
      "min": 0,
      "max": 3
    }
  },
  "colors": {
    "damp": "#9c8560",
    "fines": "#c4aa80",
    "pale": "#dcc8a0",
    "stone": "#cfc3ad",
    "quartz": "#e8e2d4",
    "rust": "#b07c52"
  },
  "let": {
    "drift": "fbm(@u * 2, @v * 2, 4, 0.5, 0, 2)",
    "patch": "fbm(@u * 7, @v * 7, 3, 0.5, 5, 7)",
    "speck": "noise2(@u * 128, @v * 128, 1, 128)",
    "fine": "noise2(@u * 53, @v * 53, 2, 53)",
    "lying": "@loose * smoothstep(-0.2, 0.2, @patch + @drift * 0.4)",
    "dm": "worley(@u * 64, @v * 64, 3, 64)",
    "im": "cell(@u * 64, @v * 64, 3, 64)",
    "rm": "0.18 + 0.2 * rand(@im * 13 + 2)",
    "m": "(1 - smoothstep(@rm - 0.07, @rm + 0.03, @dm)) * step(1 - 0.42 * @pieces * (0.35 + 1.3 * @lying), @im)",
    "dl": "worley(@u * 22, @v * 22, 7, 22)",
    "il": "cell(@u * 22, @v * 22, 7, 22)",
    "rl": "0.15 + 0.13 * rand(@il * 29 + 5)",
    "l": "(1 - smoothstep(@rl - 0.05, @rl + 0.02, @dl)) * step(1 - 0.12 * @pieces, @il)",
    "piece": "max(@m, @l)",
    "big": "step(0.01, @l)",
    "tone": "rand(@im * 57 + 1) * (1 - @big) + rand(@il * 57 + 1) * @big"
  },
  "color": {
    "mix": [
      {
        "ramp": "0.47 + @drift * 0.55 + @speck * 0.09 + @fine * 0.07 + @lying * 0.16",
        "stops": [
          [
            0,
            "@damp"
          ],
          [
            0.5,
            "@fines"
          ],
          [
            1,
            "@pale"
          ]
        ]
      },
      {
        "ramp": "@tone + @speck * 0.04",
        "stops": [
          [
            0,
            "@rust"
          ],
          [
            0.12,
            "@rust"
          ],
          [
            0.2,
            "@stone"
          ],
          [
            0.8,
            "@stone"
          ],
          [
            0.9,
            "@quartz"
          ],
          [
            1,
            "@quartz"
          ]
        ]
      }
    ],
    "by": "@piece * 0.72"
  },
  "height": "@drift * 0.004 + @speck * 0.0004 + @lying * (0.5 + 0.5 * @fine) * 0.0012 + @m * 0.003 + @l * 0.007",
  "roughness": "0.96 - 0.1 * @piece"
}
```

</details>

### `cobbles`

Setts: small squared stones laid in rows, rounded on top and worn smooth there, with sand in the joints.

A tile is 2.4 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `across` | 16 | 1 | 80 | How many setts a tile holds along a row. |
| `rows` | 24 | 2 | 160 | How many rows a tile holds (an even number). |
| `vary` | 0.45 | 0 | 1 | How much one sett differs from the next. |

Colours: `dark` #55524d, `stone` #7b7870, `light` #9c988c, `sand` #6a5d48.

<details><summary>Its definition</summary>

```json
{
  "size": 2.4,
  "params": {
    "across": {
      "default": 16,
      "min": 1,
      "max": 80
    },
    "rows": {
      "default": 24,
      "min": 2,
      "max": 160
    },
    "vary": {
      "default": 0.45,
      "min": 0,
      "max": 1
    }
  },
  "colors": {
    "dark": "#55524d",
    "stone": "#7b7870",
    "light": "#9c988c",
    "sand": "#6a5d48"
  },
  "let": {
    "n": "max(1, round(@across))",
    "m": "2 * max(1, round(@rows / 2))",
    "l": "@size / @n",
    "h": "@size / @m",
    "d": "brick(@x, @y, @l, @h, 0.014)",
    "face": "smoothstep(0, 0.006, @d)",
    "top": "smoothstep(0, 0.035, @d)",
    "id": "rand(brickid(@x, @y, @l, @h, 0, @n, @m) * 91.7 + 3)",
    "grain": "fbm(@u * 96, @v * 96, 3, 0.5, 0, 96)",
    "load": "fbm(@u * 3, @v * 3, 2, 0.5, 9, 3)"
  },
  "color": {
    "mix": [
      "@sand",
      {
        "ramp": "0.4 + (@id - 0.5) * @vary + (@load - 0.5) * 0.22 + @grain * 0.2 + @top * 0.15",
        "stops": [
          [
            0,
            "@dark"
          ],
          [
            0.5,
            "@stone"
          ],
          [
            1,
            "@light"
          ]
        ]
      }
    ],
    "by": "@face"
  },
  "height": "@top * 0.014 + @grain * 0.0006",
  "roughness": "0.88 - 0.28 * @top"
}
```

</details>

### `siding`

Painted weatherboard: boards lapped one over the next, each casting a line of shadow on the one below, the paint gone a little chalky and the grain showing through it.

A tile is 1.2 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `boards` | 8 | 1 | 40 | How many boards a tile holds, one above another. |
| `wear` | 0.3 | 0 | 1 | How much the grain shows through the paint. |

Colours: `shade` #8f8a7c, `paint` #d9d4c4, `light` #ece8da.

<details><summary>Its definition</summary>

```json
{
  "size": 1.2,
  "params": {
    "boards": {
      "default": 8,
      "min": 1,
      "max": 40
    },
    "wear": {
      "default": 0.3,
      "min": 0,
      "max": 1
    }
  },
  "colors": {
    "shade": "#8f8a7c",
    "paint": "#d9d4c4",
    "light": "#ece8da"
  },
  "let": {
    "n": "max(1, round(@boards))",
    "row": "floor(@v * @n)",
    "f": "fract(@v * @n)",
    "grain": "fbm(@u * 2, @v * @n * 4, 3, 0.5, @row * 7, 2, @n * 4)",
    "chalk": "fbm(@u * 5, @v * 5, 3, 0.5, 3, 5)"
  },
  "color": {
    "ramp": "0.6 + @grain * 0.25 * @wear + @chalk * 0.2 - smoothstep(0.88, 1, @f) * 0.7 + rand(@row + @seed) * 0.08",
    "stops": [
      [
        0,
        "@shade"
      ],
      [
        0.6,
        "@paint"
      ],
      [
        1,
        "@light"
      ]
    ]
  },
  "height": "(1 - @f) * 0.012 + @grain * 0.0004 * @wear",
  "roughness": "0.7"
}
```

</details>

### `earth`

The floor of a wood: dark soil with last year's leaves lying on it, brown and ochre.

A tile is 2 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `leaves` | 0.65 | 0 | 1 | How much of the soil has a leaf on it. |

Colours: `soil` #2c241b, `loam` #4a3b2a, `brown` #6b4a26, `leaf` #a0763a, `ochre` #c2a05a.

<details><summary>Its definition</summary>

```json
{
  "size": 2,
  "params": {
    "leaves": {
      "default": 0.65,
      "min": 0,
      "max": 1
    }
  },
  "colors": {
    "soil": "#2c241b",
    "loam": "#4a3b2a",
    "brown": "#6b4a26",
    "leaf": "#a0763a",
    "ochre": "#c2a05a"
  },
  "let": {
    "s": "fbm(@u * 6, @v * 6, 5, 0.55, 1, 6)",
    "d": "worley(@u * 17, @v * 17, 4, 17)",
    "id": "cell(@u * 17, @v * 17, 4, 17)",
    "drift": "fbm(@u * 3, @v * 3, 3, 0.5, 21, 3)",
    "ragged": "fbm(@u * 40, @v * 40, 3, 0.55, 13, 40)",
    "r": "0.1 + 0.3 * rand(@id * 13 + 2)",
    "lying": "(1 - smoothstep(@r - 0.05, @r + 0.05, @d + (@ragged - 0.5) * 0.3)) * step(1 - @leaves * (0.35 + 1.2 * @drift), @id)",
    "tone": "rand(@id * 57 + 1)"
  },
  "color": {
    "mix": [
      {
        "ramp": "0.5 + @s * 0.6",
        "stops": [
          [
            0,
            "@soil"
          ],
          [
            1,
            "@loam"
          ]
        ]
      },
      {
        "ramp": "@tone * 0.8 + @ragged * 0.3 - 0.05",
        "stops": [
          [
            0,
            "@loam"
          ],
          [
            0.3,
            "@brown"
          ],
          [
            0.7,
            "@leaf"
          ],
          [
            1,
            "@ochre"
          ]
        ]
      }
    ],
    "by": "@lying * (0.55 + 0.45 * @tone)"
  },
  "height": "@lying * 0.004 + @s * 0.004",
  "roughness": "0.95"
}
```

</details>

### `litter`

Fallen leaves lying thick, this year's over last year's: ochre and brown, curled and half rotted, with dark earth in the gaps.

A tile is 1.6 across. It gives its colours, its relief and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `cover` | 0.85 | 0 | 1 | How much of the ground has a leaf on it. |

Colours: `soil` #3a2e22, `old` #5d4526, `brown` #7d5a2e, `leaf` #a87c3e, `ochre` #c9a45c.

<details><summary>Its definition</summary>

```json
{
  "size": 1.6,
  "params": {
    "cover": {
      "default": 0.85,
      "min": 0,
      "max": 1
    }
  },
  "colors": {
    "soil": "#3a2e22",
    "old": "#5d4526",
    "brown": "#7d5a2e",
    "leaf": "#a87c3e",
    "ochre": "#c9a45c"
  },
  "let": {
    "s": "fbm(@u * 6, @v * 6, 4, 0.55, 1, 6)",
    "ragged": "fbm(@u * 36, @v * 36, 3, 0.55, 13, 36)",
    "id1": "cell(@u * 13, @v * 13, 4, 13)",
    "id2": "cell(@u * 19, @v * 19, 9, 19)",
    "a1": "rand(@id1 * 91 + 3) * $TAU",
    "a2": "rand(@id2 * 67 + 6) * $TAU",
    "x1": "cellx(@u * 13, @v * 13, 4, 13)",
    "y1": "celly(@u * 13, @v * 13, 4, 13)",
    "x2": "cellx(@u * 19, @v * 19, 9, 19)",
    "y2": "celly(@u * 19, @v * 19, 9, 19)",
    "r1": "0.44 + 0.2 * rand(@id1 * 13 + 2)",
    "r2": "0.4 + 0.2 * rand(@id2 * 7 + 5)",
    "n1": "(@x1 * cos(@a1) + @y1 * sin(@a1)) / @r1",
    "c1": "abs(@y1 * cos(@a1) - @x1 * sin(@a1))",
    "n2": "(@x2 * cos(@a2) + @y2 * sin(@a2)) / @r2",
    "c2": "abs(@y2 * cos(@a2) - @x2 * sin(@a2))",
    "w1": "@r1 * 0.5 * pow(max(0, 1 - @n1 * @n1), 0.75) * (1 + 0.22 * sin(@n1 * 9 + @id1 * 40))",
    "w2": "@r2 * 0.5 * pow(max(0, 1 - @n2 * @n2), 0.75) * (1 + 0.22 * sin(@n2 * 9 + @id2 * 40))",
    "f1": "@c1 / max(0.001, @w1) + (@ragged - 0.5) * 0.4",
    "f2": "@c2 / max(0.001, @w2) + (@ragged - 0.5) * 0.4",
    "under": "(1 - smoothstep(0.85, 1.05, @f1)) * step(1 - @cover, rand(@id1 * 3 + 1))",
    "over": "(1 - smoothstep(0.85, 1.05, @f2)) * step(1 - @cover * 0.8, rand(@id2 * 5 + 4))",
    "rib1": "1 - smoothstep(0.012, 0.04, @c1)",
    "rib2": "1 - smoothstep(0.012, 0.04, @c2)",
    "t1": "rand(@id1 * 57 + 1)",
    "t2": "rand(@id2 * 31 + 8)"
  },
  "color": {
    "mix": [
      {
        "mix": [
          {
            "ramp": "0.5 + @s * 0.6",
            "stops": [
              [
                0,
                "@soil"
              ],
              [
                1,
                "@old"
              ]
            ]
          },
          {
            "ramp": "@t1 * 0.7 + @ragged * 0.25 - @rib1 * 0.2 + min(1, @f1) * 0.08",
            "stops": [
              [
                0,
                "@old"
              ],
              [
                0.5,
                "@brown"
              ],
              [
                1,
                "@leaf"
              ]
            ]
          }
        ],
        "by": "@under"
      },
      {
        "ramp": "@t2 * 0.8 + @ragged * 0.3 - @rib2 * 0.22 + min(1, @f2) * 0.08",
        "stops": [
          [
            0,
            "@brown"
          ],
          [
            0.5,
            "@leaf"
          ],
          [
            1,
            "@ochre"
          ]
        ]
      }
    ],
    "by": "@over"
  },
  "height": "@under * 0.004 * (0.45 + 0.55 * min(1, @f1)) + @over * 0.007 * (0.45 + 0.55 * min(1, @f2)) + @s * 0.003",
  "roughness": "0.93"
}
```

</details>

### `checker`

Squares of two colours: the plainest pattern there is, and the one to start a new pattern from.

A tile is 1 across. It gives its colours and its roughness.

| Number | As it comes | From | To | What it changes |
| --- | ---: | ---: | ---: | --- |
| `count` | 4 | 2 | 64 | How many squares a tile holds each way (an even number). |

Colours: `one` #e8e4da, `two` #2c2f36.

<details><summary>Its definition</summary>

```json
{
  "size": 1,
  "params": {
    "count": {
      "default": 4,
      "min": 2,
      "max": 64
    }
  },
  "colors": {
    "one": "#e8e4da",
    "two": "#2c2f36"
  },
  "color": {
    "mix": [
      "@one",
      "@two"
    ],
    "by": "checker(@u * 2 * max(1, round(@count / 2)), @v * 2 * max(1, round(@count / 2)))"
  },
  "roughness": "0.6"
}
```

</details>

## Changing a kind

`params` changes its numbers and `colors` its colours, each by name; `seed` gives another of the same.

![brick as it comes, another seed, longer bricks, wider joints, other colours, all alike](../gallery/catalog/patterns/pattern-changed.jpg)

Left to right:

1. brick as it comes: `set kind "brick"`
2. another seed: `set kind "brick"`, `set seed 7`
3. longer bricks, wider joints: `set kind "brick"`, `set params {"across":3,"courses":10,"mortar":0.025}`
4. other colours: `set kind "brick"`, `set colors {"dark":"#7d745f","brick":"#a39a80","light":"#c2b99c","mortar":"#5a564c"}`
5. all alike: `set kind "brick"`, `set params {"vary":0}`, `set colors {"mortar":"#e9e5da"}`

## Writing your own

Set `definition` instead of `kind`. Open any definition above for a start: each is what a scene would write.

    add /geo/veined surfacePattern
    set definition {"size": 2, "let": {"w": "fbm(@u * 3, @v * 3, 5, 0.55, 0, 3)", "vein": "pow(abs(sin((@u * 2 + @v + @w) * $PI)), 0.35)"}, "color": {"ramp": "@vein", "stops": [[0, "#4c4b55"], [0.55, "#cdc8c0"], [1, "#f1eee7"]]}, "roughness": "0.12 + 0.25 * (1 - @vein)"}

An expression reads the place (`@u`, `@v` from 0 to 1 across a tile; `@x`, `@y` the same in scene units),
`@size`, `@seed`, `@t`, each of `params`, and each value named in `let`, in the order written. It can call:

| Function | Gives |
| --- | --- |
| `noise2(x, y)` | Smooth noise, from −1 to 1. |
| `fbm(x, y, octaves, gain)` | Noise summed over several scales, each finer and fainter: from −1 to 1. Clouds, blotches, grain. |
| `ridged(…)`, `billow(…)` | The same sum with sharp ridges, or with rounded billows: from 0 to 1. |
| `worley(x, y)` | The distance to the nearest of a scatter of points: round cells, pebbles, pits. |
| `worley2(x, y)` | 0 along the lines where two cells meet: joints, cracks, veins. |
| `cell(x, y)` | A number from 0 to 1 for the cell a place is in: a different shade for every stone. |
| `brick(x, y, length, height, mortar)` | How far a place is into its brick: 0 in a joint. |
| `brickid(x, y, length, height)` | A number from 0 to 1 for the brick a place is in. |
| `checker(x, y)` | 0 or 1, in squares. |
| `smoothstep(a, b, x)`, `step(edge, x)` | A soft or a hard edge at a value. |
| `mix(a, b, u)`, `clamp`, `fit`, `bias`, `gain` | Shaping a value. |
| `fract(x)`, `floor(x)`, `modulo(a, b)` | Repeating: stripes, rows, boards. |
| `rand(seed)` | A number from 0 to 1 for a whole number: a tone for each row or board. |

Each noise also takes a seed and a period. For a tile that repeats with no seam, give the period: the number of
units the tile holds, as in `fbm(@u * 8, @v * 8, 5, 0.5, 0, 8)`. The whole list, with every argument, is in the
specification under [Expressions](../SPEC.md#3-expressions).

## Ground that answers

![Rolling ground with a path, a worn corner, fallen leaves and stones](../gallery/catalog/patterns/ground.jpg)

A lawn with a strip of gravel laid on it is two pictures side by side. On real ground each thing leaves its trace:
a path is trodden to earth along its sides, in lengths; the grass beside it is yellowed and has the path's stones
in it; where feet cut a corner the grass is worn through with no edge at all; under a tree there is shade, bare
earth among the roots, and the tree's own leaves.

`ground` is land that reads what is on it. Things say what they do to the ground as **marks**, carried with
their geometry, and the ground works out from them what it is at every place: its cover, bare earth, a path's
surface or fallen leaves, and how well the cover grows. Where two kinds meet they are chosen grain by grain, the
higher grain of each showing first, so that no edge is a line.

    add /geo/hills relief
    set width 60
    set depth 90
    add /geo/walk path
    set points [[-3, 0, 30], [2, 0, -40]]
    set width 2.4
    add /geo/corner groundMark
    set points [[-6.5, 0, 9]]
    set radius 2.4
    set soft 0.9
    add /geo/fall groundMark
    set field litter
    set points [[5, 0, 8], [8, 0, 3]]
    set radius 4.5
    set strength 0.72
    set soft 1
    add /geo/land ground
    set width 60
    set depth 90
    set seed 4
    connect /geo/walk/geometry /geo/land/paths
    connect /geo/corner/geometry /geo/land/marks
    connect /geo/fall/geometry /geo/land/on
    connect /geo/hills/grid /geo/land/relief
    add /geo/stones strew
    connect /geo/land/land /geo/stones/land
    add /geo/leaves strew
    set kind leaves
    connect /geo/land/land /geo/leaves/land

| Node | What it is | Settings |
| --- | --- | --- |
| `ground` | The land. Inputs `on`, `paths` and `marks` are all read for marks; the three names are for the scene's reader. Input `relief` is a grid of heights for it to lie on. | `kind` (grass), `width`, `depth`, `seed`, `params`, `colors` as on `surfacePattern`; `bare` (earth), `litter` (litter), `path` (granite): the kinds laid over the cover; `response` (1): how much notice the ground takes, 0 for none; `uneven` (0.75 on grass, 0 on any other cover): how unevenly the cover grows of itself, in patches from a metre to tens of metres across; `cell` (0.5): how fine its mesh is on a relief; `sink` (0.04): how far a path is trodden below its verges. |
| `relief` | Ground that is not a plane: a grid of heights, three sizes of wave on one another. Output `grid`. | `width`, `depth`, `seed`, `cell` (0.5); `rise` (0.5), `roll` (0.08), `rough` (0.02): how far the long, the middle and the short waves go above and below the level; `long` (45), `middle` (6), `short` (0.9): from crest to crest; `hills` (0): how high the country far off stands, none of it within `beyond` (150) of the middle, its crests `ridge` (600) apart; `ranges` (0 to 1): how far those hills are a range, long ridges that join, with spurs and saddles and one steep side; `erosion` (0 to 1): how much rain has cut them into valleys. |
| `scatter` | Places for things to stand, in groups. Input `relief` stands them on its heights. Output `points`. | `count` (40), `width`, `depth`, `seed`; `clear` (0): none this near the middle; `apart` (0): no two nearer than this; `gather` (0.5): from anywhere at 0 to only in groups at 1; `group` (60): how far across a group is. |
| `cityLights` | A town as it is seen at night from outside it: its lights, laid out as a town is, and nothing built. Houses along streets, a middle of tall buildings, shops along main roads, works, roads out as chains of lamps, outlying groups. Input `relief` stands it on the land. Outputs `lights` (for a geometry object: far lights), `points` (each with `color`, `intensity`, a window's `normal`, and `district`), `geometry` (its tall buildings as plain dark boxes), `towers`. | `seed`; `size` (4000): how far across; `centre` (0.5): 0 a village, 1 a city of towers; `suburbs` (0.5), `works` (0.5), `roads` (5): how many roads go out; `lit` (0.4): the share of houses with someone up; `fill` (0): 0 a town that thins from its middle, 1 one built up evenly to its edge; `most` (20000): no more lights than this; `x`, `z`: where its middle is on the land; `clear`, `clearX`, `clearZ`: no lights this near a place the scene has built; `steep` (0.3): nothing on ground steeper. |
| `strew` | Small things lying where the land says they belong. Input `land`. | `kind`: `stones`, `leaves`, `twigs`; `density`, `size` (the kind's), `seed`, `far` (24): drawn no further off; `around`, `reach`: only so far about a place; `most` (60000); `sunk` (the kind's): how far a stone is in the ground, as a share of its height, no two as far; `shade` (the kind's): how dark the ground is under each stone or twig, 0 for none; `colors`: a list, in place of the kind's. |
| `path` | A path along `points`. It has no mesh: the ground it crosses draws it. | `width` (1.6), `kind` (granite), `edge` (0.5): the strip its side wanders in; `verge` (1): how far beside it the ground is trodden and stones lie. |
| `groundMark` | Any effect at a place, or along a line of places. | `field`: one of `shade`, `litter`, `roots`, `wear`, `surface`, `spill`; `points`, `radius` (1), `strength` (1), `soft` (0.6): how much of the radius it fades over. |

| Field | Left by | What the ground makes of it |
| --- | --- | --- |
| `shade` | a tree, as far as its crown | Deeper green; in the deepest of it the grass gives out, in patches. |
| `litter` | a tree, a little wider than its crown | Fallen leaves, thick in drifts and one here and there beyond them. |
| `roots` | a tree, close about its trunk | Bare earth. |
| `wear` | `groundMark` | Thin yellowed grass, worn through to earth toward the middle. |
| `surface` | `path` | The path's surface, its side wandering. |
| `spill` | `path`, a verge wider than its surface | Earth trodden in lengths, yellowed grass, stones out in the grass. |

A tree of `@constructive-3d/plants` leaves its marks by itself, and they go with it through `copy`,
`merge` and `transform`: connect the trees to the ground's `on` and each has its shade, its leaves and its
bare roots where it stands. The ground and what stands on it are placed together: marks are in the ground's own
space. Any node can leave marks: a geometry with `marks`, a list of `{ field, at: [x, z] | line: [[x, z], …],
radius, strength, soft }`. The `mask` output is the image the ground worked out (red: earth, green: path, blue:
leaves, alpha: how well the cover grows, a half being as it is).

### Ground that is not a plane

No ground is flat at any size. `relief` is a grid of heights made of three sizes of wave: the lie of the land
(`long`, tens of metres from crest to crest, `rise` high), the swell a mower rides over (`middle`, `roll`), and
the unevenness underfoot (`short`, `rough`). Each is gradient noise in two octaves, turned to an angle of its own.
Connect its `grid` to a ground's `relief` and the ground lies on it, and is shaped by what is on it as well as
coloured: under a path it is smoothed over a few strides and sunk by `sink`, so a path is level across and a
little below its verges; a worn place is a shallow hollow; the earth is heaped a little about a tree's foot.

What stands on the ground is stood on the same heights with `drape`, which takes a grid as its `heightfield`:

    add /geo/hills relief
    add /geo/stand drape
    set points [[-8, 0, 12], [9, 0, 4]]
    connect /geo/hills/grid /geo/stand/heightfield
    add /geo/post box
    add /geo/posts copy
    connect /geo/stand/points /geo/posts/points
    connect /geo/post/geometry /geo/posts/geometry
    add /geo/land ground
    connect /geo/hills/grid /geo/land/relief

The ground's `grid` output is its heights as it ended with them (a path sunk into them), for anything stood on
it afterwards.

Ground does not end where a scene does, and it is by the country far off, standing a little above the horizon
and paler for the air between, that a place is seen to be somewhere. A relief with `hills` is level country
near by and rises to hills beyond; it is the same ground at any size and fineness, so the country is a second,
coarse ground round the first, set a little lower. With `ranges` the hills are long ridges that join, each
steep on one side and long-backed on the other, and with `erosion` rain has cut valleys down their sides and
left spurs between: a ridge that goes down into fog is seen to come up out of it further on. `scatter` gives places on it in groups, for a `stand` (of
`@constructive-3d/plants`) to put a tree at each. Haze does the rest:

    world haze density 0.0009
    world haze height 260
    world haze color 0.72 0.8 0.92

    add /geo/country relief
    set width 2400
    set depth 2400
    set cell 8
    set hills 55
    add /geo/far ground
    set width 2400
    set depth 2400
    set cell 8
    connect /geo/country/grid /geo/far/relief
    add /geo/afield scatter
    set count 700
    set width 1700
    set depth 1700
    set clear 110
    set apart 7
    set gather 0.9
    set group 240
    connect /geo/country/grid /geo/afield/relief

The `points` of `/geo/afield` are then the `points` of a `stand`.

### What lies and grows on it

A ground hands on what it worked out as `land`: its rectangle, the image of what it is at every place, and its
heights. Anything can read it, and so a new thing on the ground needs no change to the ground.

`strew` reads it to lay small things down as shapes, not as an image: from a walker's height the eye expects a
stone to stand up from a path and a leaf to lie on the grass.

| Kind | What it is | Where it lies |
| --- | --- | --- |
| `stones` | Stones: on a path the larger ones that stand proud of it, and beside it the ones kicked out into the grass. 30 to the square metre where thickest, 3 cm. | On a path: few down its middle, where it is walked, and most along its edges; beside it wherever it has spilled. |
| `leaves` | Fallen leaves, curled and lying every way: thick where they have drifted and one by one beyond. 46 to the square metre where thickest, 7.5 cm. | Where leaves have fallen: thick in the drifts, one by one beyond; fewer on a path. |
| `twigs` | Twigs under trees: short dead sticks, some forked, lying among the leaves. 2.6 to the square metre where thickest, 24 cm. | Where leaves lie thick, off the path. |

Each kind is a few shapes in a few colours, drawn at every place one lies and no further off than `far`. A host
adds kinds with `patterns([], { strewn: { cones: { shape: 'stone', density: 3, size: 0.06, colors: [...], about: '...' } } })`.

`sward`, from `@constructive-3d/plants`, reads the same land to plant the grass itself, blade by blade: none
on a path, thin through bare earth, pale and short where the ground says its cover grows poorly. See
[the plants catalogue](../plants/README.md#c3dsward).

## Clouds

`clouds` is a layer of cloud: a pattern again, whose `alpha` is where there is cloud, seen from below. It is
drawn in the sky, behind everything else, lit by the time of day, and casts no shadow. A layer has depth: it is
drawn as a volume, with level bases, heaped tops and sides, and it shades itself.

    add /geo/sky clouds
    set kind cumulus
    set coverage 0.5
    add geo
    name clouds
    connect /geo/sky/geometry /obj/clouds/geometry

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | `cumulus` | `cumulus`, `stratocumulus`, `altocumulus`, `cirrus`, `stratus`, `overcast`, `towering`, `puffs`, `nimbus`, or `definition` for a pattern of your own with an `alpha`. |
| `coverage` | the kind's own | How much of the sky it fills, from 0 to 1. |
| `softness` | the kind's own | How far its edges fade, from 0 to 1. |
| `height` | the kind's own | How high it floats, in scene units. |
| `scale` | 1 | Larger makes every cloud larger. |
| `seed` | 0 | Another sky of the same kind. |
| `wind`, `speed` | 270, 0 | Where the wind blows from, as a compass bearing, and how fast, in scene units a second: the layer drifts with the node's `time` input. |
| `depth` | the kind's own | How deep the layer is, base to top, in scene units. At 0 it is a sheet with no depth, as `cirrus` is. |
| `heap` | the kind's own | From 0 to 1: how heaped. At 1 each cloud is a dome on a level base, as tall as it is broad; at 0 the layer is as wide at its top as at its base. |
| `density` | the kind's own | How much light it stops: under 1 it is thinner and softer, over 1 firmer and darker beneath. 1, and 0.7 for `cirrus`, which is thin ice: sky shows through its strands. |
| `fuzz` | the kind's own | From 0 to 1: how far a cloud thins away from its middle. At 0 it has a firm skin, as a heap has; toward 1 no firm edge anywhere, as the cloudlets of `altocumulus` (0.8) have. |
| `roll` | the kind's own | From 0 to 1, for a layer with depth: how much its top rolls. At 0 it is level; toward 1 it is a sea, in long low swells with billows on them, as `stratus` (0.6) is seen from above. |
| `mist` | the kind's own | For a layer with depth: the height, in scene units, over which it thins into the air over its top. At 0 that air is clear at once. With it, looking along the layer from just over it, the far cloud pales into the sky and a hill standing in it has no waterline: its foot is lost by degrees. |
| `wisps` | 0 | For a layer with depth, from 0 to 1: how much the cloud is banks and thin air inside, as fog in a street is. Banks some tens of metres across to a couple of hundred, nearly clear air between them, and a top that is humps and hollows. They ride with the layer and turn over as it drifts (`wind`, `speed`, `time`). At 0 the layer is even inside. |
| `glow` | 1 | For a layer with depth that is given `lights`: how strongly the lamps under it light it, from 0, not at all. See [A town under cloud](#a-town-under-cloud). |
| `fall`, `shear`, `veer` | the kind's own | For a layer with no depth: how far ice falls from where it forms, how much faster the wind is for each unit higher, and how many degrees the wind turns over the fall. With a fall the layer is falling ice: each cell of it is a tuft with a tail `shear × fall² / 2` long, lying upwind and hooked. `cirrus` is 1800, 0.004 and 18; no shear hangs the ice straight down. |
| `opacity` | 1 | Thinner cloud, from 0 to 1. |
| `horizon` | the kind's own | From 0 to 1: how much of the layer holds to the horizon. At 0 it thins to nothing there, as scattered cloud does; at 1 it meets the horizon as one grey, as `stratus` and `overcast` do. |
| `reach` | 40 | How far the layer goes, in heights: at 40 it comes down to a degree and a half above the horizon, where the haze takes it. |
| `resolution` | the kind's own | The size of its image: 256, and 512 for `cirrus`, whose cells of ice are small. |
| `colors` | | `lit` and `base`: the cloud in the light, and under its thick middle. |

### A town under cloud

A layer with depth takes `lights`: points, where the lamps under it are. A street's `lamps` are such points, and
so is any scatter of places. After dark their light is on the layer's base, and soaks up through it as the sun's
soaks down. From the street the fog over a town is a dim ceiling the colour of its lamps, where with no town it is
black. From over the fog there is a soft patch where the town is, dimmer the thicker the fog, as wide as the town
and the fog's height together; where there are no lamps, over the sea, it stays dark. `glow` is how strong.

    add /geo/lamps attributeSet
    set points [[0,0,0],[40,0,0],[80,0,0],[0,0,60],[40,0,60],[80,0,60]]
    set attributes [{"name":"color","value":[1,0.74,0.46]}]
    add /geo/fog clouds
    set kind stratus
    set height 170
    connect /geo/lamps/points /geo/fog/lights

With a town it is one line, `connect /geo/town/lamps /geo/fog/lights`: the lamps that light its streets light its fog.

A lamp lights the base as a small patch of lit ground under it does: a place `d` to the side of straight over it
and `h` above it has `1 / (pi h^2) / (1 + (d / h)^2)^2` of what the lamp sends up, which adds up over the whole
base to all of it. What a lamp sends up stands for the town about it as well: its own light off the street, and
the windows, signs and cars near it. A point may say its `color`; one that does not is the warm white of a
street lamp. The lights come on as windows do, by how dark it is out.

### How the clouds are worked out

A cloud is water in drops too small to fall, and light does not stop at its surface: it goes in and is scattered
from drop to drop. So a cloud is drawn as what it is, a volume. The line of sight is walked through the layer, a
few dozen steps from its base to its top, or a couple of hundred where it looks toward the horizon and is longest, and at each step three things are asked.

*How much cloud is here.* The layer's image says where there is cloud, seen from below. Read blurred, it says how
far inside a cloud a place is, and a heap is that: widest at its level base, where rising air first cools enough to
make cloud, and narrower the higher. Only the middle of a broad cloud reaches the top of the layer; a small puff is
low. Its top is not one dome but several, of different heights: each is the head of a thermal of its own, some
hundreds of metres across, and they do not all rise as far. (Heaps all cut off level at the top of their layer are
a stack of plates.) Each head is itself turrets, domes a hundred metres and more across with a crease where one
meets the next: the top of a heap is a cauliflower. Its foot is the image's own outline, and above that its sides
lean in. Billows push the skin out in one place and in at another, rounded with creases between, at three sizes, more
of them toward the top; they turn over slowly as the layer drifts (Schneider, *The Real-time Volumetric Cloudscapes
of Horizon Zero Dawn*, 2015).

A heap is shaped by how far inside the cloud a place is, and that has to be smooth and round: it is the image
blurred, by a true blur (a Gaussian) made once when the layer is, over a quarter of the layer's depth and over most
of it. Read coarsely instead, an image is squares, and clouds shaped by squares have straight sides. A knob is drawn
taller than it is broad, as rising air is: the skin of a cloud is pushed sideways far more easily than up, and knobs
as low as they are broad are drawn out into shelves, one above another.

*No two alike.* The image repeats, and looked along, toward the horizon, its repeats would stand in rows and a gap
in it would be a lane of clear sky. Three things stop that. A place is read from the image a little way off, by an
amount that wanders over two or three repeats. Over one stretch the image is read as it lies and over the next
turned a third of a right angle. And a sky of heaps is not even: there is more cloud over one stretch of country
than the next, by tens of kilometres, which is laid over all of it.

*How much light reaches it.* Cloud is water and takes up no light: all that goes in comes out. What matters is how
much cloud lies between a place and the sun, and how much beyond it, and both are found by walking a few steps
toward the sun and a few away, in strides that differ from one place to the next (with the same strides everywhere
each would leave the cloud at its own height, and the shade would come in terraces). A heap stops a thirtieth of
the light in a metre.
Light scattered once goes mostly straight on, so the thin edge of a cloud with the sun behind it is silver (Henyey
and Greenstein's phase function). Light scattered a few times goes further and still knows where the sun is: it is
what makes a knob in the sun stand out from the crease beside it (Wrenninge, Kulla and Lundqvist, *Oz: The Great
and Volumetric*, 2013). Light scattered many times has no direction left and soaks through the cloud as heat does
through a wall: of what falls on a cloud `1 / (1 + k tau)` comes out of the far side, `tau` being how much cloud
there is to cross (the two-stream solution for a scatterer that absorbs nothing). That is all that lights a base,
which is why a heap is white above and grey beneath, and the thicker it is, the darker beneath. The sky lights the
top of a cloud most, and the sunlit ground its base.

*How much of it gets out.* What a place sends toward the eye is dimmed by the cloud between, and once nothing more
would get through, the walk stops. Clear air is walked in long steps; where a step finds cloud it is taken back and
the cloud is walked in steps a third as long, since the face of a cloud is where the length of a step would show.
A deeper layer is walked in more steps, up to twice and a half as many, so that a tower three kilometres tall has as
firm an edge as a low heap. And a billow that would be smaller than a few pixels is left out, and its size's
average put in its place: drawn, it would be a bristle on the cloud's edge that crawled as the eye moved.

So the shading is never painted: a heap is bright on its sunward side at noon, lit from beneath at dusk, and dark
all through under a storm. A layer far off, or thinner than a pixel, costs no more than a near one.

### `cumulus`

![cumulus](../gallery/catalog/patterns/clouds-cumulus.jpg)

Fair-weather heaps: separate white clouds with firm edges and grey bases, with blue between them. They come in every size, a few broad ones where several have run together and many small ones round them, and gather over one stretch of country and leave the next clear.

It floats at 1500, is 1100 deep (heaped 1), covers 0.4 of the sky and a tile of it is 6000 across. Colours: `lit` #ffffff, `base` #9aa2b0.

<details><summary>Its definition</summary>

```json
{
  "size": 6000,
  "layer": {
    "height": 1500,
    "depth": 1100,
    "heap": 1
  },
  "params": {
    "coverage": {
      "default": 0.4,
      "min": 0,
      "max": 1
    },
    "softness": {
      "default": 0.07,
      "min": 0.01,
      "max": 1
    }
  },
  "colors": {
    "lit": "#ffffff",
    "base": "#9aa2b0"
  },
  "let": {
    "big": "0.5 + 0.5 * fbm(@u * 3, @v * 3, 5, 0.55, 0, 3)",
    "mass": "fbm(@u * 1, @v * 1, 3, 0.5, 11, 1)",
    "few": "1 - worley(@u * 3, @v * 3, 7, 3)",
    "many": "1 - worley(@u * 10, @v * 10, 3, 10)",
    "sort": "smoothstep(0.02, 0.22, fbm(@u * 2, @v * 2, 2, 0.5, 13, 2))",
    "puff": "@few + (@many - @few) * @sort",
    "d": "@big * 0.7 + @puff * 0.3 + @mass * 0.16 + 0.08 * fbm(@u * 24, @v * 24, 3, 0.5, 5, 24)",
    "edge": "0.86 - @coverage * 0.6",
    "thick": "smoothstep(@edge + 0.02, @edge + 0.2, @d)"
  },
  "color": {
    "mix": [
      "@lit",
      "@base"
    ],
    "by": "@thick * 0.85"
  },
  "alpha": "smoothstep(@edge - @softness, @edge + @softness * 0.3, @d)"
}
```

</details>

### `stratocumulus`

![stratocumulus](../gallery/catalog/patterns/clouds-stratocumulus.jpg)

A low deck broken into pads a kilometre or two across, each a rounded pillow: thick and grey in its middle and thinning all the way to its edge, above and below. Between them are channels where the air sinks: cracks of light over most of the deck, opening in some stretches into lanes and breaks of clear sky.

It floats at 1800, is 450 deep (heaped 0.45), covers 0.7 of the sky and a tile of it is 9000 across. Colours: `lit` #f4f5f7, `base` #8e96a3.

<details><summary>Its definition</summary>

```json
{
  "size": 9000,
  "layer": {
    "height": 1800,
    "depth": 450,
    "heap": 0.45,
    "density": 2,
    "fuzz": 0.2,
    "lens": 1
  },
  "params": {
    "coverage": {
      "default": 0.7,
      "min": 0,
      "max": 1
    },
    "softness": {
      "default": 0.2,
      "min": 0.01,
      "max": 1
    }
  },
  "colors": {
    "lit": "#f4f5f7",
    "base": "#8e96a3"
  },
  "let": {
    "du": "@u + 0.035 * fbm(@u * 3, @v * 3, 3, 0.5, 31, 3) + 0.014 * fbm(@u * 16, @v * 16, 3, 0.55, 33, 16)",
    "dv": "@v + 0.035 * fbm(@u * 3, @v * 3, 3, 0.5, 32, 3) + 0.014 * fbm(@u * 16, @v * 16, 3, 0.55, 34, 16)",
    "between": "worley2(@du * 7, @dv * 7, 1, 7)",
    "broken": "0.5 + 0.5 * fbm(@u * 2, @v * 2, 3, 0.5, 4, 2)",
    "lanes": "smoothstep(0.16 + @coverage * 0.4, 0.5 + @coverage * 0.4, @broken)",
    "gone": "step(cell(@du * 7, @dv * 7, 1, 7), @lanes * 0.6 + (0.7 - @coverage) * 0.5)",
    "lump": "0.5 + 0.5 * fbm(@u * 14, @v * 14, 4, 0.55, 2, 14)",
    "ragged": "0.5 + 0.5 * fbm(@u * 6, @v * 6, 2, 0.5, 12, 6)",
    "width": "lerp(0.03, 0.42, @lanes) + (0.7 - @coverage) * 0.3",
    "joined": "0.62 * smoothstep(0.38, 0.66, 0.5 + 0.5 * fbm(@u * 10, @v * 10, 2, 0.5, 17, 10)) * (1 - @lanes)",
    "pad": "smoothstep(@width - 0.1, @width + 0.26 + 0.3 * @ragged, @between + 0.16 * (@lump - 0.5))",
    "d": "max(@pad, @joined) * (1 - @gone) * (0.7 + 0.3 * @lump)",
    "thick": "smoothstep(0.35, 0.9, @d)"
  },
  "color": {
    "mix": [
      "@lit",
      "@base"
    ],
    "by": "@thick * 0.9"
  },
  "alpha": "smoothstep(0.02, 0.5 + 2.5 * @softness, @d)"
}
```

</details>

### `altocumulus`

![altocumulus](../gallery/catalog/patterns/clouds-altocumulus.jpg)

A high field of small rounded cloudlets in banks: packed and all but touching in the middle of a bank, smaller and further apart toward its edge, ranked in rows in one stretch and scattered in the next, with clear sky between the banks. A mackerel sky.

It floats at 4500, is 300 deep (heaped 0.75), covers 0.55 of the sky and a tile of it is 9000 across. Colours: `lit` #ffffff, `base` #c3c9d3.

<details><summary>Its definition</summary>

```json
{
  "size": 9000,
  "layer": {
    "height": 4500,
    "depth": 300,
    "heap": 0.75,
    "density": 1.6,
    "fuzz": 0.8
  },
  "params": {
    "coverage": {
      "default": 0.55,
      "min": 0,
      "max": 1
    },
    "softness": {
      "default": 0.18,
      "min": 0.01,
      "max": 1
    }
  },
  "colors": {
    "lit": "#ffffff",
    "base": "#c3c9d3"
  },
  "let": {
    "bank": "0.5 + 0.5 * fbm(@u * 2, @v * 2, 3, 0.45, 1, 2)",
    "deep": "smoothstep(0.72 - @coverage * 0.6, 0.9 - @coverage * 0.6, @bank)",
    "du": "@u + 0.03 * fbm(@u * 3, @v * 3, 3, 0.5, 21, 3)",
    "dv": "@v + 0.03 * fbm(@u * 3, @v * 3, 3, 0.5, 22, 3)",
    "near": "worley(@du * 18, @dv * 18, 4, 18)",
    "between": "worley2(@du * 18, @dv * 18, 4, 18)",
    "middle": "exp(-5 * @near * @near)",
    "wall": "exp(-26 * @between * @between)",
    "open": "smoothstep(0.66, 0.8, 0.5 + 0.5 * fbm(@u * 2, @v * 2, 2, 0.5, 9, 2))",
    "wave": "0.5 + 0.5 * sin((@u * 9 + @v * 3 + 1.5 * fbm(@u * 2, @v * 2, 3, 0.5, 6, 2)) * $TAU)",
    "ranked": "smoothstep(0.4, 0.7, 0.5 + 0.5 * fbm(@u * 2, @v * 2, 2, 0.5, 14, 2))",
    "d": "lerp(@middle, @wall, @open) - 0.3 * @ranked * (1 - @wave) + lerp(-0.62, 0.34, @deep) + 0.05 * fbm(@u * 60, @v * 60, 2, 0.5, 5, 60)",
    "thick": "smoothstep(0.5, 0.95, @d)"
  },
  "color": {
    "mix": [
      "@lit",
      "@base"
    ],
    "by": "@thick * 0.25"
  },
  "alpha": "smoothstep(0.5 - @softness, 0.5 + @softness, @d) * 0.94"
}
```

</details>

### `cirrus`

![cirrus](../gallery/catalog/patterns/clouds-cirrus.jpg)

High thin streaks of ice. It forms in small tufts and falls from them into slower wind, which draws each one out into a strand: white tufts with long tails that all lie one way, gently hooked, in sheaves, with sky showing through and between them.

It floats at 9000, is a sheet with no depth, covers 0.5 of the sky and a tile of it is 14000 across. Colours: `lit` #ffffff, `base` #e6eaf0.

<details><summary>Its definition</summary>

```json
{
  "size": 14000,
  "layer": {
    "height": 9000,
    "depth": 0,
    "heap": 0,
    "density": 0.7,
    "resolution": 512,
    "fall": 1800,
    "shear": 0.004,
    "veer": 18
  },
  "params": {
    "coverage": {
      "default": 0.5,
      "min": 0,
      "max": 1
    },
    "softness": {
      "default": 0.3,
      "min": 0.01,
      "max": 1
    }
  },
  "colors": {
    "lit": "#ffffff",
    "base": "#e6eaf0"
  },
  "let": {
    "moist": "0.5 + 0.5 * fbm(@u * 2, @v * 2, 4, 0.55, 7, 2)",
    "patch": "smoothstep(0.58 - @coverage / 3, 0.92 - @coverage / 3, @moist)",
    "group": "0.5 + 0.5 * fbm(@u * 6, @v * 6, 3, 0.5, 3, 6)",
    "tuft": "1 - worley(@u * 56, @v * 56, 5, 56)",
    "strong": "cell(@u * 56, @v * 56, 5, 56)",
    "d": "@tuft * (0.45 + 0.55 * @strong) * smoothstep(0.3, 0.7, @group) * @patch",
    "veil": "smoothstep(0.5, 1, @patch) * smoothstep(0.35, 0.8, @group) * 0.2"
  },
  "color": {
    "mix": [
      "@lit",
      "@base"
    ],
    "by": "@d * 0.6"
  },
  "alpha": "max(smoothstep(0.36 - @softness * 0.3, 0.36 + @softness, @d), @veil)"
}
```

</details>

### `stratus`

![stratus](../gallery/catalog/patterns/clouds-stratus.jpg)

A low even sheet: grey and featureless from beneath, thinning here and there to let a paler patch through. From above its top rolls in long swells, which a low sun lights along their crests.

It floats at 700, is 380 deep (heaped 0.1), covers 0.9 of the sky and a tile of it is 12000 across. Colours: `lit` #dfe3e8, `base` #9aa1ac.

<details><summary>Its definition</summary>

```json
{
  "size": 12000,
  "layer": {
    "height": 700,
    "depth": 380,
    "heap": 0.1,
    "horizon": 1,
    "roll": 0.6
  },
  "params": {
    "coverage": {
      "default": 0.9,
      "min": 0,
      "max": 1
    },
    "softness": {
      "default": 0.35,
      "min": 0.01,
      "max": 1
    }
  },
  "colors": {
    "lit": "#dfe3e8",
    "base": "#9aa1ac"
  },
  "let": {
    "d": "0.5 + 0.5 * fbm(@u * 3, @v * 3, 5, 0.5, 0, 3)",
    "edge": "0.85 - @coverage * 0.7",
    "thick": "smoothstep(@edge, @edge + 0.4, @d)"
  },
  "color": {
    "mix": [
      "@lit",
      "@base"
    ],
    "by": "@thick"
  },
  "alpha": "smoothstep(@edge - @softness, @edge + @softness * 0.5, @d)"
}
```

</details>

### `overcast`

![overcast](../gallery/catalog/patterns/clouds-overcast.jpg)

A whole sky of cloud with no breaks: darker and lighter greys in slow swells.

It floats at 1200, is 800 deep (heaped 0.15), covers 1 of the sky and a tile of it is 12000 across. Colours: `lit` #c4c9d1, `base` #7e8591.

<details><summary>Its definition</summary>

```json
{
  "size": 12000,
  "layer": {
    "height": 1200,
    "depth": 800,
    "heap": 0.15,
    "horizon": 1
  },
  "params": {
    "coverage": {
      "default": 1,
      "min": 0,
      "max": 1
    },
    "softness": {
      "default": 0.3,
      "min": 0.01,
      "max": 1
    }
  },
  "colors": {
    "lit": "#c4c9d1",
    "base": "#7e8591"
  },
  "let": {
    "d": "0.5 + 0.5 * fbm(@u * 4, @v * 4, 5, 0.55, 0, 4)",
    "low": "0.5 + 0.5 * fbm(@u * 2, @v * 2, 3, 0.5, 8, 2)"
  },
  "color": {
    "mix": [
      "@lit",
      "@base"
    ],
    "by": "smoothstep(0.25, 0.8, @d * 0.6 + @low * 0.4)"
  },
  "alpha": "mix(smoothstep(0.85 - @coverage * 0.7 - @softness, 0.85 - @coverage * 0.7, @d), 1, step(0.999, @coverage))"
}
```

</details>

### `towering`

![towering](../gallery/catalog/patterns/clouds-towering.jpg)

Towering cumulus: great heaps several times as tall as a fair-weather cloud, each on a strong updraft with smaller ones round it for shoulders, some further grown than others, leaning as they climb. They stand in groups over the warmest, dampest country with clear sky between. Dazzling on the side the sun is on and dark beneath: the sky of an afternoon that will end in showers.

It floats at 1300, is 5200 deep (heaped 1), covers 0.3 of the sky and a tile of it is 15000 across. Colours: `lit` #ffffff, `base` #7f8794.

<details><summary>Its definition</summary>

```json
{
  "size": 15000,
  "layer": {
    "height": 1300,
    "depth": 5200,
    "heap": 1
  },
  "params": {
    "coverage": {
      "default": 0.3,
      "min": 0,
      "max": 1
    },
    "softness": {
      "default": 0.07,
      "min": 0.01,
      "max": 1
    }
  },
  "colors": {
    "lit": "#ffffff",
    "base": "#7f8794"
  },
  "let": {
    "warm": "0.5 + 0.5 * fbm(@u * 2, @v * 2, 3, 0.5, 4, 2)",
    "rising": "smoothstep(0.78 - @coverage, 1.02 - @coverage, @warm)",
    "core": "1 - worley(@u * 4, @v * 4, 7, 4)",
    "strong": "cell(@u * 4, @v * 4, 7, 4)",
    "main": "@core * (0.55 + 0.45 * @strong)",
    "child": "1 - worley(@u * 11, @v * 11, 9, 11)",
    "beside": "@child * 0.92 * smoothstep(0.3, 0.55, @main)",
    "d": "max(@main, @beside) * (0.62 + 0.38 * @rising) * step(0.02, @rising) + 0.035 * fbm(@u * 24, @v * 24, 3, 0.5, 5, 24)",
    "thick": "smoothstep(0.5, 0.64, @d)"
  },
  "color": {
    "mix": [
      "@lit",
      "@base"
    ],
    "by": "@thick * 0.9"
  },
  "alpha": "smoothstep(0.47 - @softness, 0.47 + @softness * 0.3, @d)"
}
```

</details>

### `puffs`

![puffs](../gallery/catalog/patterns/clouds-puffs.jpg)

Small fair-weather puffs, low and wider than they are tall. They stand in loose groups over the warmest ground, a few of some size among more that are small and some that are no more than shreds, with wide lanes of clear sky between the groups: the sky of a settled afternoon.

It floats at 1200, is 380 deep (heaped 1), covers 0.25 of the sky and a tile of it is 7000 across. Colours: `lit` #ffffff, `base` #a9b0bc.

<details><summary>Its definition</summary>

```json
{
  "size": 7000,
  "layer": {
    "height": 1200,
    "depth": 380,
    "heap": 1
  },
  "params": {
    "coverage": {
      "default": 0.25,
      "min": 0,
      "max": 1
    },
    "softness": {
      "default": 0.06,
      "min": 0.01,
      "max": 1
    }
  },
  "colors": {
    "lit": "#ffffff",
    "base": "#a9b0bc"
  },
  "let": {
    "warm": "0.5 + 0.5 * fbm(@u * 3, @v * 3, 3, 0.5, 2, 3)",
    "rising": "smoothstep(0.65 - @coverage * 0.6, 0.85 - @coverage * 0.6, @warm)",
    "puff": "1 - worley(@u * 15, @v * 15, 5, 15)",
    "strong": "cell(@u * 15, @v * 15, 5, 15)",
    "reach": "0.5 + 0.5 * @strong",
    "d": "@puff * @reach * (0.55 + 0.45 * @rising) * step(0.02, @rising) + 0.05 * fbm(@u * 42, @v * 42, 3, 0.5, 7, 42)",
    "old": "step(cell(@u * 15, @v * 15, 23, 15), 0.2)",
    "thick": "smoothstep(0.49, 0.67, @d)"
  },
  "color": {
    "mix": [
      "@lit",
      "@base"
    ],
    "by": "@thick * 0.7"
  },
  "alpha": "smoothstep(0.47 - @softness, 0.47 + @softness * 0.3, @d) * (1 - 0.6 * @old)"
}
```

</details>

### `nimbus`

![nimbus](../gallery/catalog/patterns/clouds-nimbus.jpg)

Rain cloud: a deep, dark layer, its underside lighter where it thins and darker in broad masses, with ragged scud under it.

It floats at 600, is 1800 deep (heaped 0.3), covers 0.95 of the sky and a tile of it is 12000 across. Colours: `lit` #a9adb5, `base` #2b2e35.

<details><summary>Its definition</summary>

```json
{
  "size": 12000,
  "layer": {
    "height": 600,
    "depth": 1800,
    "heap": 0.3,
    "horizon": 1
  },
  "params": {
    "coverage": {
      "default": 0.95,
      "min": 0,
      "max": 1
    },
    "softness": {
      "default": 0.3,
      "min": 0.01,
      "max": 1
    }
  },
  "colors": {
    "lit": "#a9adb5",
    "base": "#2b2e35"
  },
  "let": {
    "d": "0.5 + 0.5 * fbm(@u * 4, @v * 4, 5, 0.55, 3, 4)",
    "edge": "0.85 - @coverage * 0.75",
    "thick": "smoothstep(0.34, 0.66, 0.5 + 0.5 * fbm(@u * 3, @v * 3, 4, 0.5, 12, 3))",
    "scud": "smoothstep(0.5, 0.78, 0.5 + 0.5 * fbm(@u * 7, @v * 7, 5, 0.6, 21, 7))"
  },
  "color": {
    "mix": [
      "@lit",
      "@base"
    ],
    "by": "smoothstep(0, 1, 0.08 + @thick * 0.62 + @scud * 0.36)"
  },
  "alpha": "smoothstep(@edge - @softness * 0.5, @edge, @d)"
}
```

</details>

### Through the day

The same clouds at dawn, noon, dusk and night: `set kind cumulus`, `set coverage 0.5`.

![cumulus at dawn](../gallery/catalog/patterns/clouds-at-dawn.jpg)

![cumulus at noon](../gallery/catalog/patterns/clouds-at-noon.jpg)

![cumulus at dusk](../gallery/catalog/patterns/clouds-at-dusk.jpg)

![cumulus at night](../gallery/catalog/patterns/clouds-at-night.jpg)

## Water

`water` is a surface of water: a kind's waves move it, and a pattern is its colour and its ripples. It mirrors
the sky as sharply as the kind says.

    add /geo/bay water
    set kind harbour
    set width 200
    set depth 120
    add geo
    name bay
    connect /geo/bay/geometry /obj/bay/geometry

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `kind` | `lake` | `pond`, `pool`, `lake`, `river`, `harbour`, `sea`, or `definition` for water of your own. |
| `width`, `depth` | 40, 40 | How much water, about the origin. |
| `level` | 0 | How high its surface lies. |
| `calm` | 1 | Multiplies the height of every wave: 0 is flat, 2 is rough. |
| `wind` | 0 | Turns the waves and the flow by so many degrees. |
| `windSpeed` | 0 | How hard the wind blows, in metres a second. Above 0 the kind's own waves are set aside for the sea that wind raises: its waves, how rough its ripples are and how much it breaks. 3 is a light breeze, 9 a fresh one, 18 a gale. |
| `fetch` | 0 | How many metres of water the wind has crossed. 0 is open sea; a lake or a harbour a few hundred metres across has shorter, steeper waves under the same wind. |
| `shore` | `none` | `north`, `south`, `east` or `west`: that edge of the water is a beach. The bed rises to it, and the waves come in over the bed: see [A shore](#a-shore). |
| `slope` | 0.03 | How steeply the bed rises to the shore: 0.03 is one in thirty-three, a flat sandy beach; 0.1 is steep shingle. |
| `rain` | 0 | How hard it is raining on it, from 0 to 1: rings where the drops fall, and far off a duller mirror. See [Rain](#rain). |
| `mirror` | `sky` | What the water mirrors. `sky`: the sky and its clouds, which costs nothing. `scene`: what stands on and over it as well (houses, lamps, boats, a bridge), each drawn out toward the eye by the ripples. The scene is then drawn twice a frame. |
| `cuts` | 64 | How finely the surface is cut along its longer side, to follow the waves. A wave is built in full where five of the squares the water is cut into span it, and not at all under three and a third (it would come out in blotches and facets): on a wide water only the long waves are built, and the rest is left to the ripples a renderer draws. |
| `seed`, `resolution`, `params`, `colors` | | As for a pattern. A kind's colours are `deep` and `shallow`. |

The waves run with the node's `time` input. The edge of the water stays at its level, to meet a bank.

### How the water is worked out

Water waves add. The surface is the sum of trains of waves, each of one length, and on deep water a train whose
crests are L apart runs at the speed sqrt(g L / 2 pi): long waves outrun short ones, which is why a sea never looks
the same twice (the linear theory of waves; Tessendorf, *Simulating Ocean Water*, 2001). Each train here is
trochoidal: the water is drawn toward the crest as well as lifted, so crests are narrow and troughs wide (Gerstner).

A train is not one height from edge to edge. Real waves come in groups, and a group travels at half the speed of the
waves in it, so waves are born at the back of a group, run through it and die at its front. A kind's `groups`
(0 to 1) says how much its waves do this. It is what keeps crests from running in ruled lines.

The long waves are built into the surface. What is too short to build is drawn by the renderer as ripples, and they
are the same thing at a smaller size: packets of ripples that bear a little off the wind, most of them near it and
the short ones straying furthest (`spread`: 0 is all one way, 1 from every side), each there in about half of
all places and absent between, so that which ripples cross differs from place to place. Gusts ruffle the water in
patches and leave it slick between. Nothing is laid over the water in tiles, so nothing in it repeats.

What is too small for a pixel is not drawn, or it would flicker as the eye moves. Its effect on the light is kept, as
roughness: the slopes of a sea are spread about the mean in a bell curve (Cox and Munk, 1954), and many slopes too
small to see are a rougher mirror (Bruneton, Neyret and Holzschuch, *Real-time Realistic Ocean Lighting*, 2010).
A pixel on water seen along is many times longer than it is wide, so "too small" is asked of each ripple by how far
the pixel reaches the way that ripple runs (Heckbert, *Fundamentals of Texture Mapping and Image Warping*, 1989):
ripples that run across the line of sight are still drawn where those that run along it are long gone. They are the
fine streaks water is seen by from low down.

The back of a wave, turned away from the eye, would mirror what is under the horizon. Over water that is more water:
the face of the next wave, which is dark, as any water looked down into is. So the steeper a back, the darker it is,
and a sea is graded from the bright of its level places to the dark of its faces, not two flat tones.
That is why far water is a soft band of the sky's colour and the sun's road on it is long and unbroken.


### `pond`

![pond](../gallery/catalog/patterns/water-pond.jpg)

Still water in a garden: dark and green, nearly a mirror, with the faintest ripple.

It has no waves.

Colours: `deep` #1f3a33, `shallow` #3b5a4a. Its ripples slide toward 90° at 0.03 a second.

### `pool`

![pool](../gallery/catalog/patterns/water-pool.jpg)

A swimming pool: clear pale blue over a light floor, with small quick ripples.

| Wave | Crest to crest | Height | Runs toward |
| ---: | ---: | ---: | ---: |
| 1 | 1.6 | 0.012 | 70° |
| 2 | 0.9 | 0.007 | 200° |

Colours: `deep` #3aa0c0, `shallow` #7fd0e0. Its ripples slide toward 70° at 0.08 a second.

### `lake`

![lake](../gallery/catalog/patterns/water-lake.jpg)

Open fresh water under a light wind: blue-grey, with low waves a few steps apart.

| Wave | Crest to crest | Height | Runs toward |
| ---: | ---: | ---: | ---: |
| 1 | 6 | 0.07 | 80° |
| 2 | 3.4 | 0.04 | 115° |
| 3 | 1.9 | 0.02 | 50° |

Colours: `deep` #20435a, `shallow` #3c6f86. Its ripples slide toward 85° at 0.25 a second.

### `river`

![river](../gallery/catalog/patterns/water-river.jpg)

A river: brown-green water sliding one way, its surface drawn out along the current.

| Wave | Crest to crest | Height | Runs toward |
| ---: | ---: | ---: | ---: |
| 1 | 4 | 0.03 | 90° |
| 2 | 1.7 | 0.015 | 70° |

Colours: `deep` #3a4a35, `shallow` #66754f. Its ripples slide toward 90° at 1.2 a second.

### `harbour`

![harbour](../gallery/catalog/patterns/water-harbour.jpg)

Sheltered salt water: grey-green, in short steep chop from every side.

| Wave | Crest to crest | Height | Runs toward |
| ---: | ---: | ---: | ---: |
| 1 | 5 | 0.1 | 60° |
| 2 | 3.2 | 0.07 | 140° |
| 3 | 2.1 | 0.045 | 20° |
| 4 | 7.5 | 0.08 | 100° |

Colours: `deep` #1e3d44, `shallow` #3f6a68. Its ripples slide toward 75° at 0.35 a second.

### `sea`

![sea](../gallery/catalog/patterns/water-sea.jpg)

Open sea: deep blue, in a long swell with smaller waves crossing it.

| Wave | Crest to crest | Height | Runs toward |
| ---: | ---: | ---: | ---: |
| 1 | 46 | 0.8 | 95° |
| 2 | 27 | 0.42 | 70° |
| 3 | 15 | 0.22 | 125° |
| 4 | 8.5 | 0.12 | 55° |
| 5 | 5 | 0.07 | 150° |

Colours: `deep` #0f2f4c, `shallow` #2b607c. Its ripples slide toward 90° at 0.6 a second.

### The sea a wind raises

With `windSpeed` the waves are not written out: they are the sea that a steady wind of that speed raises. How much
energy the waves of each length carry is known from measurements at sea (Pierson and Moskowitz, 1964): a wind of U
metres a second, blowing long and far enough, raises waves whose highest third average 0.21 U² / g from trough to
crest, with the most energy in waves 7.2 U / g seconds apart. That spectrum is cut into bands and each band is one
train of waves with the band's energy, the long ones running near the wind and the short ones well to either side.
With a `fetch` the sea is young: shorter and steeper, its energy gathered about one length (JONSWAP; Hasselmann and
others, 1973). Ripples roughen with the wind as Cox and Munk measured from the sun's glitter, and crests break as
whitecaps were counted to (Monahan and O'Muircheartaigh, 1980): none in a light breeze, a few in a hundred of the
surface in a gale.

    add /geo/sea water
    set kind sea
    set windSpeed 9

| Wind | Metres a second | Waves, trough to crest | Seconds apart | Crest to crest | Rough | Foam |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| a light breeze | 3 | 0.19 | 2.191 | 7.495 | 0.34 | 0 |
| a fresh breeze | 9 | 1.713 | 6.573 | 67.452 | 0.909 | 0.415 |
| a gale | 18 | 6.85 | 13.146 | 269.809 | 1 | 1 |

![The sea in a light breeze](../gallery/catalog/patterns/water-sea-wind-3.jpg)

![The sea in a fresh breeze](../gallery/catalog/patterns/water-sea-wind-9.jpg)

![The sea in a gale](../gallery/catalog/patterns/water-sea-wind-18.jpg)

### A shore

![The sea coming in to a beach](../gallery/catalog/patterns/water-shore.jpg)

With `shore` one edge of the water is a beach, and the waves are not the same all the way in.

A wave keeps its period as the water shoals, so it has to shorten, and a shorter wave is a slower one. The end of a
crest nearer the beach falls behind, and the crest swings round to lie along the beach, whatever way it came from
(the dispersion of waves on water of a depth, and Snell's law). The energy it carries in is kept while it travels
slower, so it grows, and its crests sharpen. It cannot grow for ever: a wave breaks when it is about four fifths as
high as the water is deep (McCowan, 1894), and from there in it is a bore that falls with the depth. Up the beach
from the waterline the water runs a distance that goes with the root of the wave's height times its length (Hunt,
1959), and drains back before the next.

So there is foam where the waves have broken, thickest on the crest that is breaking and lace between; shallow
water is clear, with the bed showing through it, green and then blue as it deepens, because water takes red light
first; the swash runs up the sand with a line of foam at its front, a little out of step from one stretch of beach
to the next; and the sand it has left is dark and mirrors the sky.

    add /geo/sea water
    set kind sea
    set windSpeed 7
    set wind 80
    set shore south
    set slope 0.04

The waves run the way the kind's water runs, turned by `wind`: turn them toward the beach. The sand of the beach is
the scene's own. It should lie just under the water's level and stop near the waterline: the water does not hide
ground that stands above its troughs.

### Rain

![A pond in the rain](../gallery/catalog/patterns/water-rain.jpg)

With `rain` above 0, drops fall on the water. A drop sets off waves of every length, and the slowest waves water has
are 1.7 centimetres long and travel at 23 centimetres a second: shorter ones are drawn by surface tension, longer
ones by gravity, and both are quicker. So the ring a drop makes is a packet a few centimetres long that runs out at
about 30 centimetres a second, calm again inside it, lower as it widens, and gone in a second or so. `rain` is how
many of the places a drop can fall have one at a time: 0.2 is a shower, 1 a downpour. Further off than a ring can be
seen the water is a duller mirror, as water in rain is.

    add /geo/pond water
    set kind pond
    set rain 0.6

## Skies

A sky by name is the weather in one line: how strong the sun is, how thick the air, and the cloud overhead.

    world origin 37.7749 -122.4194 10
    world datetime 2026-06-18T16:30:00-07:00
    include skies/broken.c3d

The time of day stays the scene's own, from `world datetime`, so every sky has its dawn, noon, dusk and night.

Each sky is a small scene file, listed with it below: `world` lines for the sun, the light of the sky and the
haze, then a `clouds` node and an object for each layer of cloud. `constructive-3d` and `constructive-3d-blender` know them by
name, so the file need not be there. To change a sky, write `world` lines after the include (the last one of a
kind wins), set its clouds (they are `/geo/sky-NAME`, or `/geo/sky-NAME-1` and `-2` where there are two layers),
or copy its file beside your scene as `skies/NAME.c3d` and edit it: a file that is there is used first.

| Sky | Sun | Light of the sky | Haze | Wet | Cloud |
| --- | ---: | ---: | --- | ---: | --- |
| [`clear`](#sky-clear) | 1 | 1 | none | 0 | none |
| [`fair`](#sky-fair) | 1 | 1 | none | 0 | `cumulus` 0.3, `cirrus` 0.26 |
| [`hazy`](#sky-hazy) | 0.75 | 1.1 | 0.0012 a unit, thinning over 400 | 0 | `cirrus` 0.55 |
| [`mackerel`](#sky-mackerel) | 0.85 | 1 | none | 0 | `altocumulus` 0.6 |
| [`broken`](#sky-broken) | 0.55 | 0.95 | none | 0 | `stratocumulus` 0.7 |
| [`overcast`](#sky-overcast) | 0.12 | 0.85 | 0.0004 a unit, thinning over 600 | 0 | `overcast` |
| [`fog`](#sky-fog) | 1 | 1 | 0.05 a unit, thinning over 9 | 0 | `cirrus` 0.3 |
| [`marine`](#sky-marine) | 1 | 1 | 0.00006 a unit, thinning over 1500 | 0 | `stratus`, `stratus` 0.22, `cirrus` 0.55 |
| [`mist`](#sky-mist) | 0.18 | 0.8 | 0.012 a unit, thinning over 60 | 0 | `stratus` 0.9 |
| [`damp`](#sky-damp) | 1 | 1 | 0.02 a unit, thinning over 80 | 0.85 | `overcast` |
| [`storm`](#sky-storm) | 0.05 | 0.5 | 0.0008 a unit, thinning over 150 | 0 | `nimbus`, `stratocumulus` 0.6 |
| [`rain`](#sky-rain) | 0.6 | 0.95 | none | 1 | `stratocumulus` 0.62 |
| [`rainfall`](#sky-rainfall) | 0.08 | 0.7 | 0.0006 a unit, thinning over 300 | 0 | `nimbus` |
| [`clearing`](#sky-clearing) | 0.7 | 0.95 | none | 0.9 | `cumulus` 0.26, `stratocumulus` 0.46, `altocumulus` 0.38 |

Sun and light multiply the scene's own (`world sun intensity`, `world sky intensity`); wet is `world wet`, how wet
the ground is, which shows on what is drawn at `realism fine`; the number after a cloud is its coverage.

### Sky: `clear`

![clear](../gallery/catalog/patterns/sky-clear.jpg)

Not a cloud: a strong sun, hard shadows and clear air to the horizon. [`skies/clear.c3d`](skies/clear.c3d):

    # clear: Not a cloud: a strong sun, hard shadows and clear air to the horizon.
    world sky on
    world sky lighting on
    world sun on
    world sun intensity 1
    world sky intensity 1
    world environment nishita
    world environment intensity 1
    world environment dust 1
    world haze density 0
    world haze height 0
    world haze color 1 1 1
    world haze patches 0
    world haze banks 0
    world haze wisps 0
    world wet 0

### Sky: `fair`

![fair](../gallery/catalog/patterns/sky-fair.jpg)

A fine day: scattered cumulus under a few wisps of cirrus, and a sun that is seldom covered. [`skies/fair.c3d`](skies/fair.c3d):

    # fair: A fine day: scattered cumulus under a few wisps of cirrus, and a sun that is seldom covered.
    world sky on
    world sky lighting on
    world sun on
    world sun intensity 1
    world sky intensity 1
    world environment nishita
    world environment intensity 1
    world environment dust 1
    world haze density 0
    world haze height 0
    world haze color 1 1 1
    world haze patches 0
    world haze banks 0
    world haze wisps 0
    world wet 0
    
    add /geo/sky-fair-1 clouds
    set kind cumulus
    set coverage 0.3
    add geo
    name sky-fair-1
    connect /geo/sky-fair-1/geometry /obj/sky-fair-1/geometry
    
    add /geo/sky-fair-2 clouds
    set kind cirrus
    set coverage 0.26
    set opacity 0.7
    add geo
    name sky-fair-2
    connect /geo/sky-fair-2/geometry /obj/sky-fair-2/geometry

### Sky: `hazy`

![hazy](../gallery/catalog/patterns/sky-hazy.jpg)

Warm, still air: the distance pales into haze, the sun is softened and the sky is milky with high cloud. [`skies/hazy.c3d`](skies/hazy.c3d):

    # hazy: Warm, still air: the distance pales into haze, the sun is softened and the sky is milky with high cloud.
    world sky on
    world sky lighting on
    world sun on
    world sun intensity 0.75
    world sky intensity 1.1
    world environment nishita
    world environment intensity 1.1
    world environment dust 5
    world haze density 0.0012
    world haze height 400
    world haze color 0.86 0.87 0.88
    world haze patches 0
    world haze banks 0
    world haze wisps 0
    world wet 0
    
    add /geo/sky-hazy clouds
    set kind cirrus
    set coverage 0.55
    set opacity 0.8
    add geo
    name sky-hazy
    connect /geo/sky-hazy/geometry /obj/sky-hazy/geometry

### Sky: `mackerel`

![mackerel](../gallery/catalog/patterns/sky-mackerel.jpg)

A mackerel sky: rows of small high cloud from one side to the other, with the sun coming through them. [`skies/mackerel.c3d`](skies/mackerel.c3d):

    # mackerel: A mackerel sky: rows of small high cloud from one side to the other, with the sun coming through them.
    world sky on
    world sky lighting on
    world sun on
    world sun intensity 0.85
    world sky intensity 1
    world environment nishita
    world environment intensity 1
    world environment dust 1
    world haze density 0
    world haze height 0
    world haze color 1 1 1
    world haze patches 0
    world haze banks 0
    world haze wisps 0
    world wet 0
    
    add /geo/sky-mackerel clouds
    set kind altocumulus
    set coverage 0.6
    add geo
    name sky-mackerel
    connect /geo/sky-mackerel/geometry /obj/sky-mackerel/geometry

### Sky: `broken`

![broken](../gallery/catalog/patterns/sky-broken.jpg)

More cloud than sky: lumpy stratocumulus with gaps of blue, and a sun that is in and out. [`skies/broken.c3d`](skies/broken.c3d):

    # broken: More cloud than sky: lumpy stratocumulus with gaps of blue, and a sun that is in and out.
    world sky on
    world sky lighting on
    world sun on
    world sun intensity 0.55
    world sky intensity 0.95
    world environment nishita
    world environment intensity 0.95
    world environment dust 1.5
    world haze density 0
    world haze height 0
    world haze color 1 1 1
    world haze patches 0
    world haze banks 0
    world haze wisps 0
    world wet 0
    
    add /geo/sky-broken clouds
    set kind stratocumulus
    set coverage 0.7
    add geo
    name sky-broken
    connect /geo/sky-broken/geometry /obj/sky-broken/geometry

### Sky: `overcast`

![overcast](../gallery/catalog/patterns/sky-overcast.jpg)

Grey from edge to edge: flat, even light with barely a shadow. [`skies/overcast.c3d`](skies/overcast.c3d):

    # overcast: Grey from edge to edge: flat, even light with barely a shadow.
    world sky on
    world sky lighting on
    world sun on
    world sun intensity 0.12
    world sky intensity 0.85
    world environment nishita
    world environment intensity 0.85
    world environment dust 3
    world haze density 0.0004
    world haze height 600
    world haze color 0.38 0.4 0.42
    world haze patches 0
    world haze banks 0
    world haze wisps 0
    world wet 0
    
    add /geo/sky-overcast clouds
    set kind overcast
    add geo
    name sky-overcast
    connect /geo/sky-overcast/geometry /obj/sky-overcast/geometry

### Sky: `fog`

![fog](../gallery/catalog/patterns/sky-fog.jpg)

A low fog lying on the ground under a clear sky, thick in one place and thin in the next: the street is in it, and roofs and towers stand out of it into the sun. [`skies/fog.c3d`](skies/fog.c3d):

    # fog: A low fog lying on the ground under a clear sky, thick in one place and thin in the next: the street is in it, and roofs and towers stand out of it into the sun.
    world sky on
    world sky lighting on
    world sun on
    world sun intensity 1
    world sky intensity 1
    world environment nishita
    world environment intensity 1
    world environment dust 1
    world haze density 0.05
    world haze height 9
    world haze color 1 1 1
    world haze patches 0.5
    world haze banks 0
    world haze wisps 0
    world wet 0
    
    add /geo/sky-fog clouds
    set kind cirrus
    set coverage 0.3
    set opacity 0.6
    add geo
    name sky-fog
    connect /geo/sky-fog/geometry /obj/sky-fog/geometry

### Sky: `marine`

![marine](../gallery/catalog/patterns/sky-marine.jpg)

A marine layer: fog come in off the sea, three hundred metres deep, under broken sheets of middle cloud and wisps of ice. Under it the day is grey. From a hill or a tower that stands out of it, it is a floor of cloud billowing away to the horizon like a sea, rose where a low sun reaches it and lavender in its hollows, with the sun itself a soft light in the haze over it. [`skies/marine.c3d`](skies/marine.c3d):

    # marine: A marine layer: fog come in off the sea, three hundred metres deep, under broken sheets of middle cloud and wisps of ice. Under it the day is grey. From a hill or a tower that stands out of it, it is a floor of cloud billowing away to the horizon like a sea, rose where a low sun reaches it and lavender in its hollows, with the sun itself a soft light in the haze over it.
    world sky on
    world sky lighting on
    world sun on
    world sun intensity 1
    world sky intensity 1
    world environment nishita
    world environment intensity 1
    world environment dust 1
    world haze density 0.00006
    world haze height 1500
    world haze color 1 1 1
    world haze patches 0
    world haze banks 0
    world haze wisps 0
    world wet 0
    
    add /geo/sky-marine-1 clouds
    set kind stratus
    set height 170
    set depth 300
    set density 1.5
    set roll 0.6
    set mist 40
    add geo
    name sky-marine-1
    connect /geo/sky-marine-1/geometry /obj/sky-marine-1/geometry
    
    add /geo/sky-marine-2 clouds
    set kind stratus
    set height 2700
    set depth 0
    set coverage 0.22
    set softness 0.35
    set scale 2.5
    set seed 5
    add geo
    name sky-marine-2
    connect /geo/sky-marine-2/geometry /obj/sky-marine-2/geometry
    
    add /geo/sky-marine-3 clouds
    set kind cirrus
    set coverage 0.55
    set opacity 0.7
    add geo
    name sky-marine-3
    connect /geo/sky-marine-3/geometry /obj/sky-marine-3/geometry

### Sky: `mist`

![mist](../gallery/catalog/patterns/sky-mist.jpg)

Low cloud down to the rooftops and mist under it: things a street away are pale, and further off are gone. [`skies/mist.c3d`](skies/mist.c3d):

    # mist: Low cloud down to the rooftops and mist under it: things a street away are pale, and further off are gone.
    world sky on
    world sky lighting on
    world sun on
    world sun intensity 0.18
    world sky intensity 0.8
    world environment nishita
    world environment intensity 0.8
    world environment dust 8
    world haze density 0.012
    world haze height 60
    world haze color 0.36 0.38 0.4
    world haze patches 0
    world haze banks 0
    world haze wisps 0
    world wet 0
    
    add /geo/sky-mist clouds
    set kind stratus
    set coverage 0.9
    add geo
    name sky-mist
    connect /geo/sky-mist/geometry /obj/sky-mist/geometry

### Sky: `damp`

![damp](../gallery/catalog/patterns/sky-damp.jpg)

Damp fog: fog in the streets under a low overcast, thick in one block and thin in the next, and the ground wet. By day a grey murk with no shadows. At night the fog is lit by the town: near lamps have halos, each row of houses is paler than the one before it, and the end of the street is gone into the glow. [`skies/damp.c3d`](skies/damp.c3d):

    # damp: Damp fog: fog in the streets under a low overcast, thick in one block and thin in the next, and the ground wet. By day a grey murk with no shadows. At night the fog is lit by the town: near lamps have halos, each row of houses is paler than the one before it, and the end of the street is gone into the glow.
    world sky on
    world sky lighting on
    world sun on
    world sun intensity 1
    world sky intensity 1
    world environment nishita
    world environment intensity 1
    world environment dust 1
    world haze density 0.02
    world haze height 80
    world haze color 1 1 1
    world haze patches 0.8
    world haze banks 0
    world haze wisps 0
    world wet 0.85
    
    add /geo/sky-damp clouds
    set kind overcast
    set height 1200
    set depth 500
    add geo
    name sky-damp
    connect /geo/sky-damp/geometry /obj/sky-damp/geometry

### Sky: `storm`

![storm](../gallery/catalog/patterns/sky-storm.jpg)

Before the rain: a low, dark ceiling of cloud, and the day turned almost to dusk. [`skies/storm.c3d`](skies/storm.c3d):

    # storm: Before the rain: a low, dark ceiling of cloud, and the day turned almost to dusk.
    world sky on
    world sky lighting on
    world sun on
    world sun intensity 0.05
    world sky intensity 0.5
    world environment nishita
    world environment intensity 0.5
    world environment dust 3
    world haze density 0.0008
    world haze height 150
    world haze color 0.1 0.11 0.13
    world haze patches 0
    world haze banks 0
    world haze wisps 0
    world wet 0
    
    add /geo/sky-storm-1 clouds
    set kind nimbus
    set height 1100
    add geo
    name sky-storm-1
    connect /geo/sky-storm-1/geometry /obj/sky-storm-1/geometry
    
    add /geo/sky-storm-2 clouds
    set kind stratocumulus
    set coverage 0.6
    set height 700
    set horizon 1
    set colors {"lit":"#5f646d","base":"#2c3037"}
    add geo
    name sky-storm-2
    connect /geo/sky-storm-2/geometry /obj/sky-storm-2/geometry

### Sky: `rain`

![rain](../gallery/catalog/patterns/sky-rain.jpg)

After the rain: the cloud breaking up, the air washed clear, and the ground still wet. What is drawn at `realism fine` shows it: roads and pavements darker, with a sheen, and water standing in them. [`skies/rain.c3d`](skies/rain.c3d):

    # rain: After the rain: the cloud breaking up, the air washed clear, and the ground still wet. What is drawn at `realism fine` shows it: roads and pavements darker, with a sheen, and water standing in them.
    world sky on
    world sky lighting on
    world sun on
    world sun intensity 0.6
    world sky intensity 0.95
    world environment nishita
    world environment intensity 0.95
    world environment dust 0.6
    world haze density 0
    world haze height 0
    world haze color 1 1 1
    world haze patches 0
    world haze banks 0
    world haze wisps 0
    world wet 1
    
    add /geo/sky-rain clouds
    set kind stratocumulus
    set coverage 0.62
    set colors {"lit":"#e6e8ec","base":"#6f7580"}
    add geo
    name sky-rain
    connect /geo/sky-rain/geometry /obj/sky-rain/geometry

### Sky: `rainfall`

![rainfall](../gallery/catalog/patterns/sky-rainfall.jpg)

Rain falling: a low grey ceiling from edge to edge, the air thick with rain, and the ground wet and ringed with it. At night it is seen where a lamp or a headlight shines through it. [`skies/rainfall.c3d`](skies/rainfall.c3d):

    # rainfall: Rain falling: a low grey ceiling from edge to edge, the air thick with rain, and the ground wet and ringed with it. At night it is seen where a lamp or a headlight shines through it.
    world sky on
    world sky lighting on
    world sun on
    world sun intensity 0.08
    world sky intensity 0.7
    world environment nishita
    world environment intensity 0.7
    world environment dust 3
    world haze density 0.0006
    world haze height 300
    world haze color 0.3 0.32 0.35
    world haze patches 0
    world haze banks 0
    world haze wisps 0
    world wet 0
    world rain 0.7
    
    add /geo/sky-rainfall clouds
    set kind nimbus
    set height 900
    add geo
    name sky-rainfall
    connect /geo/sky-rainfall/geometry /obj/sky-rainfall/geometry

### Sky: `clearing`

![clearing](../gallery/catalog/patterns/sky-clearing.jpg)

Just after the rain: the ceiling gone and what is left of it in pieces of every size, at three heights. Ragged shreds hang low, thin enough to see through; a broken deck over them is thick in one place and thin in the next; and high over both is a field of small cloud. The ground is still wet. Over a town at night every piece is lit from beneath. [`skies/clearing.c3d`](skies/clearing.c3d):

    # clearing: Just after the rain: the ceiling gone and what is left of it in pieces of every size, at three heights. Ragged shreds hang low, thin enough to see through; a broken deck over them is thick in one place and thin in the next; and high over both is a field of small cloud. The ground is still wet. Over a town at night every piece is lit from beneath.
    world sky on
    world sky lighting on
    world sun on
    world sun intensity 0.7
    world sky intensity 0.95
    world environment nishita
    world environment intensity 0.95
    world environment dust 0.6
    world haze density 0
    world haze height 0
    world haze color 1 1 1
    world haze patches 0
    world haze banks 0
    world haze wisps 0
    world wet 0.9
    
    add /geo/sky-clearing-1 clouds
    set kind cumulus
    set coverage 0.26
    set height 650
    set depth 320
    set heap 0.3
    set density 0.55
    set fuzz 0.9
    set softness 0.5
    set scale 0.6
    set seed 11
    set colors {"lit":"#dfe2e7","base":"#7a808a"}
    add geo
    name sky-clearing-1
    connect /geo/sky-clearing-1/geometry /obj/sky-clearing-1/geometry
    
    add /geo/sky-clearing-2 clouds
    set kind stratocumulus
    set coverage 0.46
    set softness 0.5
    set fuzz 0.65
    set density 1.1
    set scale 1.5
    set seed 3
    set colors {"lit":"#e6e8ec","base":"#6f7580"}
    add geo
    name sky-clearing-2
    connect /geo/sky-clearing-2/geometry /obj/sky-clearing-2/geometry
    
    add /geo/sky-clearing-3 clouds
    set kind altocumulus
    set coverage 0.38
    set softness 0.45
    set opacity 0.45
    set seed 5
    add geo
    name sky-clearing-3
    connect /geo/sky-clearing-3/geometry /obj/sky-clearing-3/geometry

### At other times of day, and from above

![broken at dawn](../gallery/catalog/patterns/sky-broken-at-dawn.jpg)

![mackerel at dusk](../gallery/catalog/patterns/sky-mackerel-at-dusk.jpg)

![fair at night](../gallery/catalog/patterns/sky-fair-at-night.jpg)

![marine from above at sunset](../gallery/catalog/patterns/sky-marine-from-above-at-sunset.jpg)
