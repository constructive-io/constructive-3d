# `roadPaint`: the paint on a road

`use @constructive-3d/streets`. A `roadPaint` node is the paint as a digital asset: every property a setting,
kinds, any number driven by an expression. It shows a piece of road with a double yellow line and a white one,
and gives `pavement` to wire to a `road`.

```constructive-3d
use @constructive-3d/streets

add /geo/lines roadPaint
set kind weathered
expr /geo/lines/wear "0.2 + 0.6 * $F / 240"

add /geo/road road
connect /geo/lines/pavement /geo/road/paint
add geo
name road
connect /geo/road/geometry /obj/road/geometry
```

Without a wire, `set paint faded` on a `road` names a kind.

| Kind | What it is |
| --- | --- |
| `weathered` | Five years on the road: duller, worn off the stone tops, chipped along its edges. The usual one. |
| `new` | Painted this season: bright and whole. |
| `faded` | Twelve years old and due for repainting: pale, half gone. |

Numbers: `age`, `fade`, `wear` (worn off the tops of the stones), `crossed` (more where wheels cross), `chips`
(ragged edges), `thick` and `uneven` (how much of the road's texture it fills), `beads` (glass beads that send a
lamp's light back), `ghost` (an older line showing beside it), `dirt`.

## How it is drawn

`c3dPavePaint` in
[`street-ground.ts`](https://github.com/constructive-io/constructive-3d/blob/main/packages/threejs/src/street-ground.ts).
Paint lies on the asphalt under it and is worn by that asphalt's own height field: it goes first from the tops
of the stones and stays in the gaps, so the wear is the road's texture and not a pattern of its own. Its edge
wavers by millimetres and chips with age. Beads add a narrow return of light toward a lamp (a cosine power of
48), never toward the sun. Far off, worn paint is a mix of paint and road by the share worn.

## Judging it

Against photographs of lines of the same age: continuous paint with irregular abrasion, not a regular pattern of
holes. Check it at 20 cm, from standing, and under headlights at night.
