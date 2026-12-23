# Before calling an asset done

## The recipe

- [ ] The scene holds no list of coordinates that a rule could give, and no object repeated by hand.
- [ ] The step of the ladder used is the first that does the job (a kind before a definition before a part).
- [ ] Each setting has a name a maker would use, a unit, and a range. Out of range is an error with a code, not a silent clamp to something odd.
- [ ] Sizes that depend on one another are derived, so changing one number never leaves a gap or an overlap.
- [ ] The same settings and seed give the same thing twice. Changing one setting leaves unrelated parts as they were.

## The making

- [ ] It stands on the ground about the origin, in metres, facing the way its family faces.
- [ ] Glass is on the `glass` output; places for parts are outputs.
- [ ] One making however many are drawn; a plainer making or `levels` for far off.
- [ ] Rounded where it is seen close, flat where it is not: sides and segments are settings or follow from size.

## Motion

- [ ] Whatever moves is a setting left to be driven, and the scene drives it by a formula with its physical reason (`roll` from distance and radius).
- [ ] Shared causes are channels. `constructive-3d eval scene.c3d --frames 0:48` reports nothing.

## Looking

- [ ] `constructive-3d check`, then render and open the picture: near, far, from above, by day and after dark.
- [ ] At the least and the greatest of each setting, and with three seeds.
- [ ] Where the package has a catalog, its pictures and tables are made again from the code, and its tests name the new kind.

## Signs that a recipe is missing

| Seen | Meaning |
| --- | --- |
| A long `set points [...]` typed by hand | The places have a rule: `resample`, `scatter`, an asset's output |
| The same block of lines many times with one number changed | `repeat`, or points with an attribute |
| A mesh file for something man-made and regular | It has a profile, a count or a grammar |
| A keyframe on every frame | A formula of `$T` or a channel |
| Two kinds that differ by one number | One kind and a setting |
| A new node that does what another does with one thing more | A setting on the other |
| A file that grows with the size of the scene | Something is stored that should be made |
