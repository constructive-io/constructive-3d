# Extending: new kinds, parts and plans

- A general ability belongs on the existing node (stamping is a setting of `copy`), not a new node.
- A new look is a new **kind** (rules, ranges, parts, paints as data) or a new option of a **part**, registered
  with `buildings(contexts, { kinds })`; a new plan of road is a kind of `city`.
- After changing a kind or a part, write the catalogue again (`node packages/buildings/scripts/catalog.mts`,
  `--render [name]` for pictures; the same in `packages/cities`) and look at the pictures at full size: no bright
  slits between houses, no trim crossing at valleys, every stair landing on its walk, curbs dropped at driveways.

A kind is a short list of rules run by `buildingGrammar`: a rule replaces a named shape by others, mostly by
cutting its box into parts; a name with no rule is a final piece, and a part stands in it.
[The specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#buildings) has every rule there is.

- A kind's numbers are drawn in order from one seeded generator. Never add a number in the middle of a kind:
  every later choice of every house would change. Derive a new value from the seed separately.
- Options that come late in a building's life are thresholds on a 0 to 1 draw, so a scene can force one on or off.
- Keep it procedural: photographs are reference only.
