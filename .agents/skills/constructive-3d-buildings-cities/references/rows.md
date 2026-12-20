# A street front: `buildingRow`

`use @constructive-3d/buildings`. Pictures and every setting: [docs/buildings, Rows](https://github.com/constructive-io/constructive-3d/blob/main/docs/buildings/README.md#rows).

`buildingRow` stands a building on every lot, each lot's front to its street and no two neighbours alike. It makes
a few different buildings (`variety`), each a kind and a seed of its own, and draws each at every lot it is given:
a street of two hundred houses stores eight.

```constructive-3d
use @constructive-3d/buildings

add /geo/row buildingRow
set count 7
set seed 4
add geo
name row
connect /geo/row/geometry /obj/row/geometry
add geo
name glass
roughness 0.08
connect /geo/row/glass /obj/glass/geometry
```

- `kinds ["edwardian"]` keeps the row to some kinds; left out, it is the four painted houses of San Francisco.
- `params` goes to every house: `{"shop": 1, "awning": 1.1}` is a street of shops with flats over them.
- Given `points` (a city's `lots`, or any points with a `side`), it stands a house at each in place of `count`.
  `set ground lots` lays each lot to meet the sidewalk on a slope: draw its `ground` too.
- The backs are finished: rear wings, wooden stairs, fences and yards come with the kinds.
