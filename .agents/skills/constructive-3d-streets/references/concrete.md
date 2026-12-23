# `concrete`: what sidewalks, curbs and gutters are made of

`use @constructive-3d/streets`. A `concrete` node is the material as a digital asset: every property a setting,
kinds, and any number driven by an expression. It shows a piece of paving, and gives `pavement` to wire to a
`sidewalk` or a `curb`.

```constructive-3d
use @constructive-3d/streets

add /geo/paving concrete
set kind sidewalk
set broom 0.7
set margin 0.06

add /geo/walk sidewalk
connect /geo/paving/pavement /geo/walk/concrete
add geo
name walk
connect /geo/walk/geometry /obj/walk/geometry
```

Without a wire, `set concrete worn` on a `sidewalk` or a `curb` names a kind.

| Kind | What it is |
| --- | --- |
| `sidewalk` | A city sidewalk of some age: broomed, slab by slab a little different, dirt in its joints. The usual one. |
| `new` | Poured this year: pale, even, the broom lines crisp, a smooth band round every slab. |
| `worn` | Sixty years old: the paste worn off its sand and stone, stained, cracked, chipped. |

The numbers that matter most: `age`; `broom` (how plain the broom's furrows are); `margin` (the smooth band the
edging tool left round each slab, metres); `grains` and `stone` (how much of the mix shows where the paste has
worn, and how large its stone is); `pores`; `cure` (clouding); `vary` (slab to slab); `stains`, `rust`, `grime`,
`scuffs`, `chips`, `joints`, `cracks`; `relief`, `gloss`. Colour: `sandColor`.

## How it is drawn

`c3dPavePaved` and `c3dPaveCast` in
[`street-ground.ts`](https://github.com/constructive-io/constructive-3d/blob/main/packages/threejs/src/street-ground.ts).

- **A height field** (`c3dPaveCast`): cement paste, with furrows across the way people walk (value noise drawn
  out fifteen to one along the broom, wavering, thresholded so a furrow breaks off), sand (fine value noise), air
  holes (a sparse scatter), and where the paste has worn below them the stones of the mix (the same lumps as
  asphalt, two sizes). Slope gives the normal; depth darkens; a second height toward the sun gives the shadow in
  a furrow.
- **A slab knows itself.** Each corner carries where it is in its slab and how large the slab is (`lays`), so:
  the edge is rounded and leans toward its joint (one side of a joint lit, the other dark); inside it is the
  smooth band of the edging tool with a scored line where it ended; dirt lies along the joint; a chip is the
  mix laid bare, not a black hole.
- **A curb is one piece** from its foot up a face that leans back, round an edge of 3 cm, and across its top
  (`curbInto` in [`ground.ts`](https://github.com/constructive-io/constructive-3d/blob/main/packages/streets/src/ground.ts)).
  Only its foot, its back and its ends are edges.
- **A standing face is lit by the ground at its foot.** A curb's face looks down on a pale gutter that fills
  about 0.4 of its view and returns about 0.4 of the sun, so it gets 0.16 of the sun's light on level ground on
  top of the sky's, less when the curb's own shadow covers the gutter. Without it the face is ten times darker
  than the top; with it, five.
- **Far off**: the same rule as asphalt. Furrows and stones go to their average, and grain fixed to the ground
  stands in for the sand a pixel holds.

## Judging it

Against photographs. New concrete from above shows the furrows as short dark dashes and the tooled band plainly;
old concrete is gravel of many colours in a sand-coloured matrix. From three metres a sidewalk in a photograph
still has contrast of 0.05 to 0.1 at two to eight pixels: one that measures 0.02 looks like tile.

Broom marks are ridges side by side the whole way across a slab, a few millimetres apart and never evenly, each
running on unbroken and shallower where the bristles pressed less (a sine of a warped measure across the broom's
way, its depth by slow noise along it). Scattered dashes of thresholded noise were tried first and read as
streaks from standing height.
