# `asphalt`: what a road is made of

`use @constructive-3d/streets`. An `asphalt` node is the material as a digital asset: every property of it is a
setting, a kind is a set of them, and any number can be driven by an expression. The node shows a piece of road
to look at it on, and gives `pavement`, which is wired to whatever lays road.

```constructive-3d
use @constructive-3d/streets

add /geo/tar asphalt
set kind aged
set stone 0.01
expr /geo/tar/age "($F - 1) * 14 + 1"

add /geo/road road
connect /geo/tar/pavement /geo/road/asphalt
add geo
name road
connect /geo/road/geometry /obj/road/geometry
```

Without a wire, `set asphalt old` on a `road` names a kind.

| Kind | What it is |
| --- | --- |
| `residential` | A residential street some years after it was last resurfaced. The usual one. |
| `fresh` | Laid this year: near black, its stones still coated with tar. |
| `aged` | Fifteen years old: grey, stone showing everywhere, cracked and sealed. |
| `old` | Thirty years without resurfacing: pale, the stone standing proud. |
| `repaired` | Middling age, dug up often: rectangles and trenches of newer asphalt. |

The numbers that matter most: `age` (years; everything that comes with age follows it), `stone` (the size of the
crushed stone, metres), `stones` (how much of the surface is bare stone when old), `relief` (how deep the texture
is), `contrast` (how far one stone differs in colour from the next: 0 leaves only relief and sheen), `binder` and
`oxidation` (how dark the tar starts and how grey the sun makes it), `mottle`, `patchy`, `lifts` (unevenness at a
hand, a stride and a truckload). Wear and mends: `cracks`, `sealed`, `polish`, `stains`, `ravel`, `repairs`,
`trenches`, `seams`. Colours: `stoneColor`, `stoneColor2`, `tarColor`. All of them, with their ranges, are in
[the catalogue](https://github.com/constructive-io/constructive-3d/blob/main/docs/streets/README.md).

## How it is drawn

One height field, and everything else from it. The source is `c3dPaveAsphalt` in
[`street-ground.ts`](https://github.com/constructive-io/constructive-3d/blob/main/packages/threejs/src/street-ground.ts).

- **Stone.** Lumps scattered on a jittered grid, each a five-sided blunt pyramid with its own size, height and
  tilt, in three sizes (1, 1/2.17 and 1/4.9 of `stone`). They overlap or stand clear: they are not the cells of a
  Voronoi diagram, which read as a mosaic. The ground is domain-warped before they are set.
- **Binder.** A level with value noise at four scales, set so that the share of surface standing out of it is
  what `stones` and `age` ask (fitted to a simulated distribution of lump heights).
- **Facing.** The slope of the height by finite differences, a pixel or more apart: a perturbed normal.
- **Colour.** Tar where the height is in the binder, darker the deeper and faster than the depth (the bottom of
  a pit is nearly black: it sees almost none of the sky); rock where it stands out, as far as the tar has worn
  off. Stones are a spread of greys, and the tar has worn off one further than off the next: measured against a
  photograph, two sorts of stone on flat tar gave pale chips on a dark ground, and the spread with dark pits
  gave the photograph's contrast at every size from one pixel to thirty-two. A second height a little way toward the sun says whether the place is in a stone's shadow.
- **Roughness.** Smooth tar, rough stone, polished stone in the wheel paths.
- **Far off.** A stone smaller than a pixel is not drawn; what replaces it is its average and its statistics.
  The average is the mix above, darkened by the measured loss to slopes and shadows. The statistics: a pixel
  that holds n stones differs from its neighbour as 1/√n, so noise fixed to the ground at every size from two
  stones up, each as strong as 1 over its size, each dropped when finer than a pixel. Only the sizes near a pixel
  bend the normal: the slopes of many stones together come to nothing.
- **Numbers.** An integer hash (PCG), exact however far from the origin. A piece's seed is rounded before it is
  hashed: interpolated across a triangle it is not quite whole, and unrounded it stipples the ground.

## Judging it

Against photographs of real roads, not against the last render. Look at a square metre from 0.75 m (`metre`
view), from standing, and along the road in a low sun; compare mean brightness against something white in the
same frame, contrast at 1 to 32 pixels, and skew. A clean, new, empty square metre has to hold up before cracks
and stains are added. A fresh road is told by relief and sheen alone; an old one by pale stone in a grey matrix.

**How bright a road is** is set against the sidewalk beside it, both measured in linear light in one picture from
straight above at noon (`view look none`): the sidewalk gives back about six times what a `fresh` road does, a
little over twice a `residential` one, and near twice an `aged` or `old` one. Published: asphalt new 0.04 to 0.06,
aged 0.10 to 0.15; concrete new 0.35 to 0.40, aged 0.20 to 0.30. Judge that ratio, not the grey of a photograph,
which its camera exposed as it liked.
