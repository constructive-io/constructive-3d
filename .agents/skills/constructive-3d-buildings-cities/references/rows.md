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
- A town's yard fences are a few things to draw, not thousands: each is made in one of a few lengths (`FENCE_STEP`
  apart) at one height, unpainted, and drawn at its place as long and as high as it is and tinted its own wood.
  Do the same for anything that comes in many sizes and colours: one geometry, sized and tinted by its `instances`.

## After dark

A row is the same houses at night from every distance, and its light is its own.

- **Windows.** Which rooms are lit is each room's, by where it stands, so a house shows the same lit windows near
  and far. From furthest off its panes are brought out onto its plain shape and glow a little less each
  (`PANE_SHOWS`), since a flat pane is the whole window and near a fifth of that is frame and sash.
- **Households.** The rooms of a couple of strides of street go together, on every floor: one such in six is wholly
  dark, a quarter have a room or two lit, a few have every light on, and one lit room in five has only a small lamp.
  Nothing to set; it is the same at every distance and every time the street is drawn.
- **Window light on the street.** Nothing to set: after dark the renderer gives the lit windows nearest the eye to
  the walls, steps and ground outside them, each a patch of light of the window's size and colour. A dark window
  gives none. It reaches a few strides and casts no shadow.
- **Lights left on.** `porchLights` (0.45) of the houses have a lantern over the front door, and about a fifth as
  many a whiter one over the garage; `set porchLights 0` is a street with none. Draw `lantern` with an `emission`
  and join `fittings` to one light, as a street's lamps are:

```constructive-3d
add geo
name porchLanterns
emission 1.5 1.2 0.8 1
connect /geo/row/lantern /obj/porchLanterns/geometry
add light
name porchLights
connect /geo/row/fittings /obj/porchLights/points
```

Keep them weak. A light over a door is about a thirtieth of a street lamp's pool, and a street that is all porch
lights has lost its dark houses.
