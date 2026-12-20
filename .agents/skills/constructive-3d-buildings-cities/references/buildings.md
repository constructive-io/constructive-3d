# One building: `building`

`use @constructive-3d/buildings`. The catalogue, with a picture of every kind, paint and option:
[docs/buildings](https://github.com/constructive-io/constructive-3d/blob/main/docs/buildings/README.md). The rules: [specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#buildings).

Kinds: `italianate`, `victorian`, `queenanne`, `edwardian` (the painted houses of San Francisco), `georgian`,
`modern`, `contemporary`, `warehouse`, `tower`.

```constructive-3d
use @constructive-3d/buildings

add /geo/house building
set kind queenanne
set seed 7
set paint "teal"
set params {"turret": 1}
add geo
name house
connect /geo/house/geometry /obj/house/geometry
add geo
name glass
roughness 0.08
connect /geo/house/glass /obj/glass/geometry
```

| Set | To |
| --- | --- |
| `kind`, `seed` | Which building. |
| `width`, `depth`, `floors` | Its lot and its height, in place of the seed's choice. |
| `params` | Any of the kind's numbers and options. |
| `paint`, `colors` | A paint by name; one colour. |
| `parts` | Any number or colour of any part: see [parts.md](parts.md). |
| `detail` | `full`, `panels`, `mass`, `auto` or `lod`. |
| `footprint`, `fronts` | A lot of any shape, and which of its walls are fronts. |
| `definition` | A kind written in the scene, or changes to a named one. |

## Change it the cheap way first

1. **`seed`** changes everything the kind leaves to chance. On a city it changes the hills and the houses.
2. **`params`** sets any number or option of the kind: `set params {"turret": 1, "shop": 1, "awning": 1.1}`.
   Options that come late in a building's life (`garage`, `rear`, `solar`, `dish`, `escape`, …) are thresholds on a
   0 to 1 draw: set the number to force one on or off. Fire escapes are off unless asked for.
3. **`paint`** names a scheme from the kind's chart; `colors` sets one colour.
4. **`parts`** sets a number or colour of any part (`c3d::window`, `c3d::door`, `c3d::roof`, `c3d::cornice`, …).
   A front door takes `bell` and `number`; `'$number'` is the house's own number, drawn from its seed.
5. **`detail`**: `lod` as it comes (full near, panels, then boxes); `full`, `panels` or `mass` to fix it.

Setting one thing must leave the rest of the house as it was. A kind's numbers are drawn in order from one
seeded generator, so when you write a kind, never add a number in the middle: derive a new value from the seed
separately.

## Light and time

Set `world datetime` and include a sky (`include skies/clear.c3d`, `marine`, `fog`, … from
`@constructive-3d/patterns`). Rooms light themselves by the hour; `windowLighting` is only for choosing lit
windows by hand. Give a lamp's `lantern` output an `emission` to make it glow.
