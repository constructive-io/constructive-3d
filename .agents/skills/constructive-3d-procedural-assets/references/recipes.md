# Finding the rule behind a shape

Before building anything, say in a sentence how the thing is made in the world, and which numbers a maker would
change. That sentence is the recipe and those numbers are the settings. Then pick the rule below that fits.
Each is one already used by the packages, so there is working code to read.

| The thing is | The rule | Its numbers | Where it is used |
| --- | --- | --- | --- |
| Round about an axis | **A lathe**: a profile of `[radius, height]` turned about a line | the profile's few points, `sides` | A tyre and a rim (crown, shoulder, bulging wall, flange, barrel); a whitewall is a band of that profile |
| The same piece many times round or along | **Repeat**: make one, stand it at equal angles or spacings | a count, a first place, a spacing | Spokes, wheel nuts, tread blocks; street lamps (`every`, `start`); a bay of bus windows for every row of seats |
| A skin over changing cross-sections | **A loft**: sections at stations along a line, joined | a few points of each guiding line | A car body: shoulder, half-width and centre line are monotone cubic curves through a few points, so a line never overshoots |
| A profile carried along a path | **A sweep** | the profile, the path | A spoke: a crowned strip along a logarithmic spiral, so `twist` bends it by the same angle at every radius; curbs and cornices |
| A corner or an edge that turns | **An arc of a known curve** | one radius or exponent | A car's nose turned by quarter circles of radius `corner`; a cabin ring as a superellipse; a wheel arch as a circle about the axle |
| A box cut into smaller boxes | **A grammar**: a rule replaces a named shape by others | the rules, and ranges for their draws | `buildingGrammar`: every house kind is a short list of rules, and a part stands in each final piece |
| Something that branches | **A rewriting system** (`lsystem`), or growth toward points | an axiom, rules, generations; or a crown's outline | Plants; a wheel's `spoke` string (`F[+F][-F]` splits a spoke in two) |
| A surface's colour, relief and gloss | **A field**: an expression of the place | `params`, `colors`, noise periods | `surfacePattern`, `clouds`, `water`: brick, stone, tar and waves with no image stored |
| A width that follows from others | **A law** | one exponent | A stem's radius to the power `exponent` is the sum of its forks' |
| A layout over ground | **A path, then places along it** | the path's few points, a seed | `city`: a `route`, lots along it, and a house for each lot from the lot's `seed` |

## How to choose

1. **Look for symmetry first.** Anything turned, mirrored or repeated is one piece and a count.
2. **Then for a guiding curve.** If the eye follows a line along the thing (a belt line, a roof line, a road),
   store that line as a few points and an interpolation that cannot overshoot.
3. **Then for a hierarchy.** If the thing is made of parts that are themselves things (a car's wheels, a
   building's windows, a street's lamps), make each a part of its own and have the whole give the places.
4. **Then for a law.** Where a size depends on another (a tyre's contact patch, an arch that clears its tyre by a
   share of the radius, a cross street as wide as the lots are deep), write the dependence and drop the number.
5. **Only what is left is chance**, and chance is a `seed`.

## Worked examples, by what is stored

| Thing | Stored | Not stored |
| --- | --- | --- |
| A wheel | A kind, a spoke count, a twist, a profile | A triangle of any spoke |
| A sculpted car | About thirty numbers of its curves (`crown`, `fall`, `corner`, `belt`, `wedge`, …) | Its 14,000 to 56,000 triangles |
| A street of two hundred houses | `variety` different houses (eight), a seed, the lots | Two hundred houses |
| A hill town | A route, a seed, a few counts | Its land, its lots, its lamps |
| A suspension cable | `40 + 105 * pow(abs(sin(x * $PI / 700)), 1.4)` | A point of the cable |
| A brick wall | `brick(@x, @y, length, height, mortar)` and three colours | An image |

## A shape of your own from nodes there are

A path by rule, a tube round it, and a part at each mark. Three nodes and one rule make a whole plant:

```constructive-3d
use @constructive-3d/plants

add /geo/shoots lsystem
set axiom "^(90)!(0.06)A(6)"
set rules ["A(n) ? n > 0 = F(0.45)!(n*0.008)[+(48)F(0.3)K(n)]/(137.5)A(n-1)"]
set generations 7
set marks K
set seed 1
add /geo/wood branchTube
connect /geo/shoots/polylines /geo/wood/paths
add geo
name wood
connect /geo/wood/geometry /obj/wood/geometry
```

`137.5` is the golden angle: each shoot leaves the stem where it shades the ones below it least. The number is
the botany; the scene does not need the result written out.

## When to bake after all

Keep geometry only where there is no rule to keep: a surveyed footprint, a measured terrain, a path someone
drew. Even then store the least (an outline, not walls; heights, not a mesh), fetch it rather than commit it
(see [`constructive-3d-public-data`](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-public-data/SKILL.md)),
and let a rule build on it: `extrude` on a footprint, `buildingRow` on lots, `drape` on a heightfield.
