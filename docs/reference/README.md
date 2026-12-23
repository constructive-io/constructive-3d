# The reference street

One town and five cameras that every picture in a visual review is drawn from, so that two pictures side by
side differ only in the work being judged. [`street.c3d`](street.c3d) is the scene: a `city` of the `quarter`
kind with signals, its houses, parked cars, trees and lamps stamped from the city's own points, under the
`fair` sky at half past three on a June afternoon, with the film look.

| Camera | What it is for |
| --- | --- |
| `street` | Down a residential street from standing height: road, paint, parked cars, houses, trees and sky together. |
| `sidewalk` | Across a sidewalk to the curb and the road: slabs, a tree pit, the curb's face, a lamp post. |
| `junction` | A signalled junction from its corner: stop lines, signals, a lawn, long side walls. |
| `driver` | Up the hill to the junction from a driver's eye: the road's surface at a low angle and the signal ahead. |
| `over` | Over the whole town: the horizon, the land, the roofs and the clouds. |

## Before a visual comparison

1. Bring your branch up to the newest `main` and build (`pnpm -r build`). A picture from an older build
   compares your change with work that has since been replaced.
2. Draw the pictures: `sh docs/reference/render.sh`. Each is named for its camera and the commit it was drawn
   from, in a folder `reference-<commit>`. A second word sets the time of day (`sh docs/reference/render.sh out 19:45`).
   `BROWSER=<path to Chrome>` names the browser where it is not found; `SIZE=960x540` draws smaller.
3. Draw the same from `main` itself, at the commit your branch started from. Before on the left, after on
   the right, the same camera, time and seed: nothing else may differ.
4. Say which commit each picture is from. Keep the pictures as drawn (PNG) beside any that are scaled or joined.

Change the scene only to add what a review has no camera for, and then in a pull request of its own: every
earlier picture stops being comparable when the town or a camera moves. Pictures are not kept in this repository.
