# Parts: the pieces a building is made of

Every part is a node of its own and a piece of every kind. Pictures and every number of each:
[docs/buildings, Parts](https://github.com/constructive-io/constructive-3d/blob/main/docs/buildings/README.md#parts).

`c3d::window`, `c3d::door`, `c3d::roof`, `c3d::siding`, `c3d::cornice`, `c3d::frieze`, `c3d::bracket`,
`c3d::wallPanel`, `c3d::fence`, `c3d::deck`, `c3d::stairs`, `c3d::balustrade`, `c3d::portico`, `c3d::column`,
`c3d::shingles`, `c3d::pediment`, `c3d::turret`, `c3d::chimney`, `c3d::storefront`.

Set a part's numbers on a building with `parts`, by the name the kind gives the piece (the catalogue lists them):

```constructive-3d
use @constructive-3d/buildings

add /geo/house building
set kind edwardian
set parts {"Door": {"bell": 1, "number": 541}}
add geo
name house
connect /geo/house/geometry /obj/house/geometry
```

- A window with two rows of panes is a double-hung sash: jambs, a sloped sill with an apron, two sashes each with
  glass of its own, the upper one outermost.
- A door takes `bell` and `number`; `'$number'` in a kind is the house's own number, drawn from its seed. A deep
  doorway has a lamp in its ceiling.
- Surfaces carry a finish (paint, satin boards, metal, masonry) that the renderer lights differently; a kind
  chooses it with the part, not the scene.
