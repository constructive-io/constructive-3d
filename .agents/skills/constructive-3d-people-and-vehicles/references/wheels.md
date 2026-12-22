# Wheels: `wheel`

`use @constructive-3d/vehicles`. Every kind with a picture:
[docs/vehicles, Parts](https://github.com/constructive-io/constructive-3d/blob/main/docs/vehicles/README.md#parts).

A wheel is a part of its own: a tyre, a rim, a face, a hub with its nuts, and a brake behind. It stands on the
ground with its outer face toward +z. A sculpted `car` is fitted with these, and takes one of yours in their place.

```constructive-3d
use @constructive-3d/vehicles

add /geo/rim wheel
set kind split-spoke
set realism fine
add geo
name rim
connect /geo/rim/geometry /obj/rim/geometry
```

## Kinds

`five-spoke`, `split-spoke`, `mesh`, `turbine` (alloys); `steel` (a pressed disc with holes); `hubcap` (a chrome
cover); `whitewall`; `wire`; `off-road` (a tall tyre with blocks); `truck`; `dual` (two tyres on one hub).

## What can be set

- Size: `radius` (to the tread), `width`, `rim` (the rim's share of the radius), `dish`, `offset`, `sidewall`.
- The face, `face`: `spokes`, `disc`, `cover` or `wire`, in a `metal`: `alloy`, `chrome`, `painted` or `black`.
  Of spokes: `spokes` (how many), `twist`, `fork`, `spokeWidth`. Of a disc: `holes`. `cap`, `bolts`, `boltCircle`.
- The tyre: `tread` (`road`, `rib`, `block`, `slick`), `treadDepth`, `whitewall`, `wear`, `twin` (a second tyre inboard).
- The brake, `brake`: `disc`, `drilled`, `drum` or `none`; `rotor`.
- `roll` turns it on its axle. `detail`: `low`, `medium`, `high`, `fine`.
- Colours: `tyreColor`, `rimColor`, `hubColor`, `chromeColor`, `whitewallColor`, `caliperColor`, `rotorColor`.

## How it is made

- **A lathe.** The tyre and the rim are profiles turned about the axle: crown, shoulder, a wall that bulges, the
  rim's flange, lip and barrel. A whitewall is a band of that profile.
- **Repeated round the hub.** One spoke, one hole, one nut or one tread block is made and stood at equal angles.
- **Swept paths.** A spoke is a crowned strip swept along a path from hub to rim. The paths are logarithmic
  spirals, so `twist` bends every spoke by the same angle at every radius.
- **A rule for the path.** `spoke` is a bracketed string, as branching plants are drawn: `F` goes on, `+` and `-`
  turn, `[` and `]` branch and come back. `rule` rewrites every `F`, `branching` times. `F[+F][-F]` is a spoke
  that splits in two; `[+FF][-FF]` crossed many times is a mesh.

```constructive-3d
add /geo/mine wheel
set kind five-spoke
set spoke "F[+F][-F]"
set spokes 7
set metal black
set brake drilled
```

## On a car

`set wheels` on a sculpted `car` picks a kind (`steel`, `wire`, `mag`, `whitewall`, `turbine`, `split-spoke`,
`mesh`, `hubcap`, `off-road`, `truck`) at the car's own size. For any other wheel, wire it in: the car leaves its
own out and stands yours at each of its `wheelPlaces`, scaled to the radius there and turned to face out.

```constructive-3d
add /geo/rim wheel
set kind mesh
set rimColor "#b98a2c"
add /geo/mine car
set kind sedan
set shape sculpted
connect /geo/rim/geometry /geo/mine/wheel
```

`wheelPlaces` is also an output: each place has a `radius` and a `width`, for `copy` or for a part of your own.
Changing the wheels, or `wheelSeed` (which turns each on its axle), moves nothing of the body or the seats.

`set rearWheels <kind>` on the car gives every axle but the front one another kind of wheel; unset, they are
the same as the front.

`squash` (0 to 1, 0.4 unless set) is how far the tyre gives where it meets the road. The model is a flat
contact patch: the tyre is cut level `0.045 × radius × squash` above its lowest point, its walls bow out
beside the patch, and the whole wheel sits lower by that much, so the patch is on the ground and the axle is
that much nearer the road. 0 is a round tyre touching at a line.

## Taken apart, and turning

`explode` (0 to 1) stands a wheel's pieces apart along its axle in the order they go together: the inner wheel
of a pair, the caliper, the brake, the tyre, the rim, the face, and the hub's nuts and cap. The pieces keep
those names (`twin`, `caliper`, `brake`, `tire`, `rim`, `face`, `hub`) inside a car too, where the car's own
`explode` moves them.

`roll` turns a wheel on its axle, and an expression may drive it: `expr /geo/rim/roll "$T * 360"`.

## What goes wrong

- **Nothing changes on a faceted car.** Only `shape sculpted` is fitted with `wheel`s; a faceted car keeps its five plain styles.
- **Tread blocks are missing.** They are built at `detail fine` only.
- **Finishes look flat.** Alloy, chrome, rubber and cast iron are drawn as such at `realism fine`.
