# Vehicles: `car`, `motorcycle`, `tram`

`use @constructive-3d/vehicles`. The catalogue, with a picture of every kind, livery and choice:
[docs/vehicles](https://github.com/constructive-io/constructive-3d/blob/main/docs/vehicles/README.md). The rules:
[specification](https://github.com/constructive-io/constructive-3d/blob/main/docs/SPEC.md#streets) (its Cars
and Rails paragraphs).

A vehicle stands on the ground about the origin with its front toward +x. A kind is a whole vehicle. Anything
about it can then be changed by name.

```constructive-3d
use @constructive-3d/vehicles

add /geo/mine car
set kind sedan
set livery stripes
set wheels wire
set top rack
set color "#2c4a78"
set length 5.2
add geo
name mine
connect /geo/mine/geometry /obj/mine/geometry
```

## Cars

`car` is a car, a van, a truck or a bus. With no `kind` it is a `sedan`. It gives `geometry` and `glass`.

There are 34 kinds. The first 14 are `faceted`: light bodies of flat faces, made to be parked by the hundred.
The 20 after them are `sculpted`: bodies of curved surfaces, for a car that is looked at. `shape` is a choice,
so any kind can be had either way. [Sculpted cars](#sculpted-cars) says how they are made.

| Kind | What it is | `length` | `width` | `height` | `wheelbase` | `wheel` | `tyre` | `clearance` |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `sedan` | A saloon car of four doors: a bonnet, a cabin and a boot, chrome bumpers and a grille between its lamps. | 4.7 | 1.82 | 1.42 | 2.75 | 0.33 | 0.23 | 0.2 |
| `taxi` | A saloon car in a cab's yellow, a band of checkers along each side and a lit sign on its roof. | 4.7 | 1.82 | 1.42 | 2.75 | 0.33 | 0.23 | 0.2 |
| `hatchback` | A small car with a short bonnet, its roof carried to an upright back. | 4.16 | 1.78 | 1.59 | 2.6 | 0.32 | 0.23 | 0.19 |
| `suv` | A tall car on large wheels, with a rack on its roof. | 4.75 | 1.9 | 1.72 | 2.85 | 0.37 | 0.25 | 0.24 |
| `crossover` | An electric car: a tall body on large wheels whose roof falls away to the tail, with a thin line of light for lamps. | 4.75 | 1.93 | 1.66 | 2.9 | 0.43 | 0.29 | 0.27 |
| `robotaxi` | An electric car that drives itself: a dome on its roof that turns to see, and smaller eyes at its nose, tail and sides. | 4.75 | 1.93 | 1.66 | 2.9 | 0.43 | 0.29 | 0.27 |
| `shuttle` | A small car that drives itself and has no front or back to speak of: a glass box in two colours, a pod at each corner of its roof to see with. | 3.63 | 1.91 | 1.94 | 2.52 | 0.31 | 0.24 | 0.18 |
| `convertible` | A long open car: two seats and a wheel in a tub, behind a windscreen in a chrome frame. | 5.25 | 1.98 | 1.43 | 3.03 | 0.32 | 0.23 | 0.18 |
| `lowrider` | A long low saloon near the road on wire wheels with white walls, pinstriped, its roof covered. | 5.45 | 1.98 | 1.3 | 3.02 | 0.3 | 0.2 | 0.11 |
| `muscle` | A two-door car with a long bonnet and a scoop on it, wide wheels behind, two stripes from nose to tail and a lip on its boot. | 4.85 | 1.94 | 1.31 | 2.8 | 0.35 | 0.28 | 0.19 |
| `pickup` | A pickup truck: a cab, and an open bed behind it. | 5.4 | 1.98 | 1.8 | 3.4 | 0.38 | 0.26 | 0.26 |
| `van` | A van: a short nose, glass for the driver, a box behind with a band along it and a rack on its roof. | 4.95 | 1.96 | 2 | 3 | 0.35 | 0.24 | 0.26 |
| `cargo-van` | A tall delivery van, one hull from its wrapped nose to its doors, its windows cut out of it. | 6.95 | 2.05 | 2.65 | 4.32 | 0.36 | 0.24 | 0.25 |
| `bus` | A city bus: a long box with a row of windows and a band under them, flat in front. | 12 | 2.55 | 3.05 | 6.1 | 0.48 | 0.3 | 0.3 |
| `coupe` | A low two-door car: a long bonnet, a short cabin whose roof runs down to a high tail, slim lamps. | 4.55 | 1.86 | 1.31 | 2.66 | 0.34 | 0.25 | 0.14 |
| `sports` | A sports car with its engine behind the seats: very low and wide, a wedge of a nose, a wing on its tail. | 4.5 | 1.98 | 1.15 | 2.65 | 0.35 | 0.3 | 0.11 |
| `roadster` | A small open two-seater of the old kind: round lamps in plated rims, plated bumpers, wire wheels. | 4 | 1.62 | 1.22 | 2.32 | 0.31 | 0.19 | 0.14 |
| `wagon` | An estate car: a saloon with its roof carried to the tail, three windows a side and rails on its roof. | 4.85 | 1.84 | 1.48 | 2.82 | 0.33 | 0.23 | 0.17 |
| `compact` | A small town car: a short nose, an upright back, room for four. | 3.95 | 1.72 | 1.49 | 2.52 | 0.3 | 0.2 | 0.15 |
| `microcar` | A car for two, hardly longer than it is tall: a wheel at each corner, in two colours. | 2.7 | 1.6 | 1.55 | 1.8 | 0.28 | 0.18 | 0.15 |
| `minivan` | A people carrier: one long volume from a short sloping nose to an upright tail, three windows a side. | 5.1 | 1.98 | 1.78 | 3.05 | 0.34 | 0.23 | 0.17 |
| `offroader` | A square four-wheel-drive: upright glass, high off the road on big wheels, guards for bumpers, a spare wheel on its back. | 4.6 | 1.88 | 1.9 | 2.75 | 0.41 | 0.27 | 0.27 |
| `limousine` | A saloon stretched to twice its cabin: a row of windows a side, plated bumpers, white walls. | 7.2 | 1.9 | 1.47 | 5.2 | 0.34 | 0.23 | 0.17 |
| `classic` | A round car of the nineteen-fifties: fenders that swell, a roof like an upturned bowl, a tail that falls away, plated bumpers and white walls. | 4.3 | 1.64 | 1.55 | 2.5 | 0.33 | 0.17 | 0.2 |
| `police` | A patrol car: a large saloon, its doors in a second colour, a bar of lights across its roof and a guard for a front bumper. | 5 | 1.9 | 1.47 | 2.95 | 0.35 | 0.24 | 0.17 |
| `rally` | A small hatchback made to race: wide arches, a scoop, stripes over it and a wing on its roof's edge. | 4.05 | 1.8 | 1.42 | 2.55 | 0.33 | 0.24 | 0.13 |
| `box-truck` | A delivery truck: a cab over its front wheels and a tall box on the frame behind it. | 7.2 | 2.3 | 2.5 | 4.2 | 0.42 | 0.25 | 0.32 |
| `flatbed` | A truck with a flat deck behind its cab, a board at its head and stakes along its sides. | 6.6 | 2.2 | 2.35 | 3.9 | 0.4 | 0.24 | 0.3 |
| `tipper` | A dump truck: two axles behind, and a steel body that tips, with a hood over the cab. | 7.4 | 2.5 | 2.95 | 4.3 | 0.5 | 0.3 | 0.36 |
| `tanker` | A tank truck: two axles behind, and a long round tank with hatches along its top. | 8.4 | 2.5 | 3 | 5 | 0.5 | 0.3 | 0.36 |
| `fire-engine` | A fire engine: a long cab for its crew, lockers along each side, a ladder over the top and a bar of lights. | 8 | 2.5 | 3 | 4.6 | 0.5 | 0.3 | 0.34 |
| `ambulance` | An ambulance: a van's cab, a box behind it with a stripe along it, and a bar of lights. | 6 | 2.2 | 2.3 | 3.6 | 0.36 | 0.24 | 0.24 |
| `school-bus` | A school bus: a bonnet in front, a long body of small windows, yellow with black lines along it. | 9.6 | 2.45 | 3 | 5.6 | 0.48 | 0.28 | 0.32 |
| `camper` | A motor home: a van's cab with a house on the frame behind it, a room over the cab, a door and windows in its sides. | 6.6 | 2.25 | 2.4 | 3.8 | 0.36 | 0.24 | 0.25 |

The heights of the body, where the cabin stands, and how the body narrows:

| Kind | `hood` | `belt` | `deck` | `cabinBack` | `roofBack` | `roofFront` | `cabinFront` | `nose` | `tail` | `roof` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `sedan` | 0.92 | 0.98 | 0.96 | 0.2 | 0.31 | 0.6 | 0.71 | 0.9 | 0.92 | 0.8 |
| `taxi` | 0.92 | 0.98 | 0.96 | 0.2 | 0.31 | 0.6 | 0.71 | 0.9 | 0.92 | 0.8 |
| `hatchback` | 0.89 | 1.01 | 1.02 | 0.055 | 0.18 | 0.64 | 0.79 | 0.9 | 0.94 | 0.8 |
| `suv` | 1.04 | 1.1 | 1.1 | 0.03 | 0.09 | 0.62 | 0.75 | 0.92 | 0.96 | 0.84 |
| `crossover` | 1 | 0.95 | 1.12 | 0.025 | 0.203 | 0.59 | 0.81 | 0.93 | 0.96 | 0.84 |
| `robotaxi` | 1 | 0.95 | 1.12 | 0.025 | 0.203 | 0.59 | 0.81 | 0.93 | 0.96 | 0.84 |
| `shuttle` | 0.99 | 1.01 | 0.99 | 0.025 | 0.1 | 0.9 | 0.975 | 0.93 | 0.93 | 0.94 |
| `convertible` | 0.87 | 0.92 | 0.94 | 0.28 | 0.36 | 0.59 | 0.67 | 0.94 | 0.97 | 0.88 |
| `lowrider` | 0.84 | 0.88 | 0.86 | 0.27 | 0.35 | 0.56 | 0.64 | 0.96 | 0.97 | 0.8 |
| `muscle` | 0.88 | 0.95 | 0.99 | 0.13 | 0.3 | 0.5 | 0.61 | 0.93 | 0.95 | 0.78 |
| `pickup` | 1.1 | 1.16 | 1.08 | 0.4 | 0.43 | 0.6 | 0.72 | 0.94 | 0.98 | 0.86 |
| `van` | 1.08 | 1.18 | 1.18 | 0.012 | 0.03 | 0.74 | 0.86 | 0.93 | 0.97 | 0.9 |
| `cargo-van` | 1.2 | 1.25 | 1.25 | 0.01 | 0.025 | 0.77 | 0.88 | 0.89 | 0.98 | 0.94 |
| `bus` | 1.3 | 1.38 | 1.38 | 0.004 | 0.012 | 0.965 | 0.978 | 0.97 | 0.98 | 0.95 |
| `coupe` | 0.8 | 0.88 | 0.92 | 0.1 | 0.3 | 0.5 | 0.65 | 0.9 | 0.9 | 0.78 |
| `sports` | 0.68 | 0.78 | 0.88 | 0.22 | 0.38 | 0.55 | 0.74 | 0.86 | 0.94 | 0.74 |
| `roadster` | 0.76 | 0.82 | 0.8 | 0.3 | 0.38 | 0.6 | 0.68 | 0.86 | 0.84 | 0.86 |
| `wagon` | 0.9 | 0.98 | 1 | 0.03 | 0.1 | 0.6 | 0.72 | 0.9 | 0.94 | 0.82 |
| `compact` | 0.88 | 0.98 | 1 | 0.04 | 0.14 | 0.62 | 0.78 | 0.9 | 0.94 | 0.82 |
| `microcar` | 0.94 | 1 | 1 | 0.03 | 0.1 | 0.68 | 0.9 | 0.92 | 0.95 | 0.85 |
| `minivan` | 1 | 1.08 | 1.1 | 0.02 | 0.07 | 0.7 | 0.9 | 0.92 | 0.96 | 0.86 |
| `offroader` | 1.16 | 1.2 | 1.2 | 0.02 | 0.04 | 0.6 | 0.66 | 0.97 | 0.98 | 0.92 |
| `limousine` | 0.93 | 1 | 0.97 | 0.14 | 0.2 | 0.74 | 0.81 | 0.9 | 0.92 | 0.82 |
| `classic` | 0.95 | 1.02 | 0.9 | 0.12 | 0.31 | 0.6 | 0.69 | 0.76 | 0.74 | 0.8 |
| `police` | 0.95 | 1 | 0.98 | 0.18 | 0.28 | 0.6 | 0.72 | 0.9 | 0.92 | 0.82 |
| `rally` | 0.86 | 0.96 | 1 | 0.04 | 0.16 | 0.6 | 0.76 | 0.9 | 0.94 | 0.8 |
| `box-truck` | 1.3 | 1.5 | 1.05 | 0.76 | 0.77 | 0.93 | 0.975 | 0.97 | 1 | 0.92 |
| `flatbed` | 1.25 | 1.45 | 1 | 0.74 | 0.75 | 0.92 | 0.97 | 0.97 | 1 | 0.92 |
| `tipper` | 1.55 | 1.8 | 1.25 | 0.74 | 0.75 | 0.93 | 0.975 | 0.97 | 1 | 0.92 |
| `tanker` | 1.55 | 1.8 | 1.25 | 0.78 | 0.79 | 0.94 | 0.98 | 0.97 | 1 | 0.92 |
| `fire-engine` | 1.5 | 1.75 | 1.2 | 0.64 | 0.65 | 0.93 | 0.975 | 0.97 | 1 | 0.92 |
| `ambulance` | 1.15 | 1.35 | 0.9 | 0.64 | 0.65 | 0.8 | 0.91 | 0.94 | 1 | 0.9 |
| `school-bus` | 1.45 | 1.6 | 1.5 | 0.01 | 0.02 | 0.8 | 0.84 | 0.86 | 0.98 | 0.94 |
| `camper` | 1.15 | 1.4 | 0.9 | 0.64 | 0.65 | 0.8 | 0.91 | 0.94 | 1 | 0.9 |

| Number | Meaning |
| --- | --- |
| `length`, `width`, `height` | From bumper to bumper; across, without its mirrors; to its roof. |
| `wheelbase` | From the front axle to the back one. |
| `wheel`, `tyre` | The radius of a wheel, and its width. |
| `clearance` | How far its floor is above the road. |
| `hood`, `belt`, `deck` | The height of the bonnet; of the line where the body ends and the glass begins; of the boot, or of the floor of a pickup's bed. |
| `cabinBack`, `roofBack` | Where the cabin begins and where the roof begins, each as a share of the length from the back bumper. The back window leans from one to the other. |
| `roofFront`, `cabinFront` | Where the roof ends, and where the cabin ends at the foot of the windscreen, likewise. The windscreen leans from one to the other. |
| `nose`, `tail` | How wide the front and the back are, as a share of the width. Less than 1 and the body narrows. |
| `roof` | How wide the roof is, as a share of the width at the belt. |

The rest are the same in almost every kind:

| Number | As it comes | Meaning |
| --- | --- | --- |
| `ride` | 0; `lowrider` -0.03 | Raises the body on its wheels, or with less than 0 lowers it. |
| `steer` | 0 | How far the front wheels are turned, in degrees: to the left with more than 0. |
| `scoop` | 0; `muscle` 1 | From 0.5, a scoop on the bonnet. |
| `rearWheel` | 1; `muscle` 1.07 | How much larger the back wheels are than the front. |
| `rim` | 0; `crossover` and `robotaxi` 0.2794 | The radius of the rim of a wheel. 0: as its `wheels` have it. |
| `noseLength` | 0; `bus` 0.2 | How long the nose is ahead of the bonnet. 0: 6% of the length. |
| `bed` | 0; `pickup` 1 | From 0.5, the deck behind the cabin is an open bed. |
| `board` | 0 | From 0.5, an open car carries a surfboard in its other seat. |
| `people` | 0 | How many people are aboard, the driver first. See [people aboard](#people-aboard). |
| `crown` | 0.35 | Of a sculpted body: how round it is across, from 0, a box with soft edges, to 1. It turns the shoulders, the roof and the nose alike. |
| `fall` | 0.03 | Of a sculpted body: how far the bonnet falls from the foot of the windscreen to the nose, beyond what `hood` and `belt` say. |
| `drop` | 0.03 | Of a sculpted body: how far the tail falls away below `deck` at the back bumper. |
| `corner` | 0.3 | Of a sculpted body: the radius the nose and the tail are turned with, seen from above and from the side. |
| `flare` | 0.012 | Of a sculpted body: how far the lip of a wheel arch stands out from the wall. |
| `axles` | 1 | Of a truck with a `load`: how many axles it has behind, 1 or 2. Each has twin wheels. |
| `spare` | 0; `offroader` 1 | From 0.5, a spare wheel on its back. |
| `loadHeight` | 0 | Of a truck: how high the top of what it carries is above the road. 0: a little above its cab. |
| `seed` | 0 | Who they are: another number, other people. |

Choices. Each is the first of its list unless the kind has its own:

| Choice | One of | Kinds with their own |
| --- | --- | --- |
| `body` | `car`, `open` (no roof, two seats and a wheel in a tub), `fastback` (a roof that falls to the tail), `cargo` (a tall van in one hull) | `crossover` and `robotaxi` `fastback`; `convertible` `open`; `cargo-van` `cargo` |
| `windows` | `full`, `coupe`, `panel`, `row`, `one`, `three` (three windows a side) | `muscle`, `coupe`, `classic` `coupe`; `pickup`, `sports`, `microcar`, `box-truck`, `flatbed`, `tipper`, `tanker`, `ambulance`, `camper` `one`; `van` `panel`; `bus`, `limousine`, `school-bus` `row`; `wagon`, `minivan`, `offroader` `three` |
| `wheels` | `steel`, `wire`, `mag`, `whitewall`, `turbine` | `hatchback`, `suv`, `crossover`, `robotaxi`, `convertible`, `muscle`, `coupe`, `wagon`, `microcar`, `minivan`, `rally` `mag`; `lowrider`, `roadster` `wire`; `sports` `turbine`; `limousine`, `classic` `whitewall` |
| `livery` | `none`, `stripes`, `pinstripe`, `two-tone`, `checker`, `band`, `doors` (the doors in `bandColor`) | `taxi` `checker`; `shuttle`, `cargo-van`, `microcar` `two-tone`; `lowrider` `pinstripe`; `muscle`, `rally` `stripes`; `van`, `bus`, `ambulance`, `school-bus` `band`; `police` `doors` |
| `top` | `none`, `sign`, `rack`, `vinyl`, `lightbar` (a bar of lights, `tailColor` to one side and `beaconColor` to the other) | `taxi` `sign`; `suv`, `van`, `cargo-van`, `wagon`, `offroader` `rack`; `robotaxi`, `lowrider` `vinyl`; `police`, `fire-engine`, `ambulance` `lightbar` |
| `spoiler` | `none`, `ducktail`, `wing` | `muscle` `ducktail`; `sports`, `rally` `wing` |
| `sensors` | `none`, `dome`, `pods`, `bar`: what a car that drives itself sees with | `robotaxi` `dome`; `shuttle` `pods` |
| `glass` | `tinted`, `clear` | |
| `shape` | `faceted` (flat faces), `sculpted` (curved surfaces) | the 20 kinds from `coupe` to `camper` `sculpted` |
| `lamps` | `block`, `slim`, `round` (in plated rims): of a sculpted car | `coupe`, `sports`, `microcar`, `minivan` `slim`; `roadster`, `offroader`, `classic`, `school-bus` `round` |
| `grille` | `bars`, `mesh`, `none`: of a sculpted car | `coupe`, `rally` `mesh`; `sports`, `microcar` `none` |
| `bumper` | `body` (painted, a line where it meets the body), `chrome` (plated bars), `guard` (dark, with the sills and arches): of a sculpted car | `roadster`, `limousine`, `classic`, `fire-engine` `chrome`; `offroader`, `police`, `box-truck`, `flatbed`, `tipper`, `tanker`, `school-bus` `guard` |
| `load` | `none`, `box`, `flatbed`, `tipper`, `tank`, `ladder`, `camper`: what a sculpted truck carries on a frame behind its cab | `box-truck`, `ambulance` `box`; `flatbed` `flatbed`; `tipper` `tipper`; `tanker` `tank`; `fire-engine` `ladder`; `camper` `camper` |

Colours, each a setting as `"#rrggbb"`. As a `sedan` comes: `color` #6f8291 (its paint), `bandColor` #3d4852
(what is painted on it), `trimColor` #2b2e33, `chromeColor` #a9adb2, `glassColor` #1a232d (tinted glass),
`clearColor` #73869b (clear glass), `tyreColor` #19191c, `hubColor` #9a9ea3, `whitewallColor` #d9d4c7,
`lightColor` #f0e9c4, `tailColor` #a8261f, `signalColor` #d98628, `plateColor` #e3dfd2, `interiorColor`
#4a4a4e, `seatColor` #5a5560, `signColor` #f0e3a0, `shadowColor` #1d1d21, `vinylColor` #e6dfcf, `sensorColor`
#c7cfd1, `lensColor` #263741, `boardColor` #f0deb1, `beaconColor` #2456c9. Most kinds have a paint of their own, listed under
[`c3d::car`](https://github.com/constructive-io/constructive-3d/blob/main/docs/vehicles/README.md#c3dcar) in
the catalogue.

### Sculpted cars

A sculpted car is put together of parts. The car says where things go; a part of its own builds each: its wheels
are [`wheel`](wheels.md)s, its lamps [`carLamp`](car-lamps.md)s, and a truck's load a [`cargoBody`](cargo-bodies.md).

- `explode` (0 to 1) moves the parts apart, to show them.
- `detail` (`low`, `medium`, `high`, `fine`) says how much is built. About 14,000 to 26,000 triangles at `low`,
  28,000 to 52,000 at `high`; a faceted car is under 2,400, and is the one to park by the hundred.
- `wheelSeed` turns each wheel on its axle. Neither it nor `wheels` moves a corner of the body or the seats.
- Outputs `wheelPlaces`, `lampPlaces` and, of a truck, `loadPlace` say where the parts go and how big they may be.
  Geometry wired to the inputs `wheel`, `lamp` or `load` takes the place of the car's own there.
- A school bus is `body coach`: upright walls behind a narrower bonnet, a roof turned over by `dome`, and a bay of
  windows for every row of seats. `set bays 14` makes it as long as fourteen bays. `livery rails` is its rub rails.
- `paint` says what the paintwork is: `solid` (a colour under a soft clear coat), `metallic` (flakes of metal
  under the coat: rougher, and brighter where the light comes off it), `gloss` (a deep polished coat that mirrors
  the sky sharply), `matte` (no coat and no shine). The renderer draws these as finishes 6, 9, 10 and 11
  (`packages/threejs/src/surface-detail.ts`). A street of cars reads as real when they are not all one.
- At `realism fine` paint keeps its coat whatever its colour, so a black car still shows its shape; plastic, rubber,
  alloy, chrome and cast iron are each drawn as what they are.

`set shape sculpted` on any kind, or one of the 20 kinds that come so. The same numbers say the same things:
a sculpted `sedan` is as long, wide and tall as a faceted one, with its cabin in the same place.

```constructive-3d
use @constructive-3d/vehicles

add /geo/old car
set kind classic
set color "#7c2f2a"
add geo
name old
connect /geo/old/geometry /obj/old/geometry

add /geo/mine car
set kind sedan
set shape sculpted
set lamps round
set bumper chrome
set wheels whitewall
add geo
name mine
position 0 0 4
connect /geo/mine/geometry /obj/mine/geometry

add /geo/hauler car
set kind flatbed
set load tank
set axles 2
set loadHeight 3.2
add geo
name hauler
position 0 0 9
connect /geo/hauler/geometry /obj/hauler/geometry
```

Pictures: [the 20 kinds](https://github.com/constructive-io/constructive-3d/blob/main/docs/vehicles/README.md#c3dcar),
[the first kinds sculpted](https://github.com/constructive-io/constructive-3d/blob/main/docs/gallery/catalog/vehicles/car-sculpted.jpg),
[lamps, grilles and bumpers](https://github.com/constructive-io/constructive-3d/blob/main/docs/gallery/catalog/vehicles/car-faces.jpg).

What the surface numbers are, kind by kind:

| Kind | `crown` | `fall` | `drop` | `corner` | `flare` | `axles` | `spare` | `loadHeight` |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `coupe` | 0.5 | 0.07 | 0.03 | 0.38 | 0.012 | 1 | 0 | 0 |
| `sports` | 0.55 | 0.1 | 0.03 | 0.42 | 0.03 | 1 | 0 | 0 |
| `roadster` | 0.7 | 0.03 | 0.1 | 0.34 | 0.02 | 1 | 0 | 0 |
| `wagon` | 0.35 | 0.03 | 0.03 | 0.3 | 0.012 | 1 | 0 | 0 |
| `compact` | 0.5 | 0.03 | 0.03 | 0.28 | 0.012 | 1 | 0 | 0 |
| `microcar` | 0.6 | 0.03 | 0.03 | 0.22 | 0.012 | 1 | 0 | 0 |
| `minivan` | 0.4 | 0.03 | 0.03 | 0.3 | 0.012 | 1 | 0 | 0 |
| `offroader` | 0.06 | 0.03 | 0.03 | 0.12 | 0.05 | 1 | 1 | 0 |
| `limousine` | 0.3 | 0.03 | 0.03 | 0.3 | 0.012 | 1 | 0 | 0 |
| `classic` | 0.8 | 0.1 | 0.2 | 0.5 | 0.04 | 1 | 0 | 0 |
| `police` | 0.3 | 0.03 | 0.03 | 0.3 | 0.012 | 1 | 0 | 0 |
| `rally` | 0.4 | 0.03 | 0.03 | 0.3 | 0.045 | 1 | 0 | 0 |
| `box-truck` | 0.15 | 0.03 | 0.03 | 0.14 | 0.012 | 1 | 0 | 3.3 |
| `flatbed` | 0.15 | 0.03 | 0.03 | 0.14 | 0.012 | 1 | 0 | 0 |
| `tipper` | 0.12 | 0.03 | 0.03 | 0.14 | 0.012 | 2 | 0 | 2.75 |
| `tanker` | 0.12 | 0.03 | 0.03 | 0.14 | 0.012 | 2 | 0 | 3.3 |
| `fire-engine` | 0.12 | 0.03 | 0.03 | 0.14 | 0.012 | 1 | 0 | 2.9 |
| `ambulance` | 0.3 | 0.12 | 0.03 | 0.22 | 0.012 | 1 | 0 | 2.75 |
| `school-bus` | 0.2 | 0.12 | 0.03 | 0.2 | 0.012 | 1 | 0 | 0 |
| `camper` | 0.3 | 0.12 | 0.03 | 0.22 | 0.012 | 1 | 0 | 3 |

How the body is made (`packages/vehicles/src/cars/sculpt/`), for whoever changes it:

- **A loft of sections.** The body is cross-sections at stations along its length, joined into one skin
  (`shape.ts`, `body.ts`). A section is a wall that tucks in at the sill and leans in to the shoulder, a turn
  over the shoulder that is a quadratic Bezier curve tangent to both, and a top crowned as a parabola. `crown`
  sets the lean, the radius of the turn and the height of the crown together.
- **Lines along the car** (the shoulder, the half-width, the centre line) are monotone cubic interpolants
  through a few points (the Fritsch-Carlson method), so a line never overshoots the points it is given: no
  bulge between the belt and the bonnet. The nose and the tail are turned by quarter circles of radius
  `corner`, in plan and in side view at once, with stations at equal angles round the turn.
- **Wheel arches** are cut by raising the bottom of each section to a circle about the axle; the stations fall
  on equal angles of that circle, so an arch is round. Where the body is lower than its wheels, the fender
  rises over the arch (a smooth maximum of the shoulder line and a parabola over each axle).
- **The cabin** (`cabin.ts`) is rings in plan, each a superellipse of exponent 4.6 (a rectangle with round
  corners), that narrow as they rise by `roof`; the windscreen and back window lean by the cabin numbers; the
  roof turns over on a quarter circle and is crowned. Glass, posts and seals are regions of that one surface,
  so there is no step between glass and pillar.
- **Lamps, grille openings, two-tone paint and door colours** are regions of the skin, not parts laid on it.
  Mirrors, handles, plated bumpers, round lamps, arch lips, seams and what is on the roof are parts (`trim.ts`).
  Wheels are lathed: a tyre with round shoulders, a rim, and a face by `wheels` (`wheel.ts`). What a truck
  carries is in `loads.ts`.
- **Normals** are the surface's own: each corner's is the mean of the faces about it, weighted by their area,
  so the body shades as a curve. The faceted cars have one normal to a face.
- **Weight.** A sculpted car is 14,000 to 56,000 triangles by `detail`; a faceted one 1,300 to 2,100. A street parks the
  faceted kinds. Put a sculpted car where it is looked at.

To add a kind: add it to `carKinds` in `packages/vehicles/src/cars.ts` with `shape: 'sculpted'`, render it close
(`set realism fine`, from the front quarter, the side and the back), add it to the lists in
`packages/vehicles/__tests__/vehicles.test.ts`, then write the catalogue and its picture with
`node packages/vehicles/scripts/catalog.mts --render car-`.

### Shaping a sculpted body

A body is a loft through sections taken along the car, each joined to the next by curves through its side view
(the shoulder, the middle of the bonnet and boot, the underside) and its plan. These numbers move those curves,
and everything fitted to the body (grille, lamps, bumpers, the opening under the bumper, mirrors, handles) is
placed from the surface that results, so it follows.

| To change | Set |
| --- | --- |
| How the windscreen and the back window lean | `screenRake`, `backRake`: degrees from upright. 0 leaves them where `cabinFront`/`roofFront` and `cabinBack`/`roofBack` put them. |
| The roof's curve | `crown` (all of the body), `dome` (the roof alone). |
| The line under the glass | `belt` (its height), `wedge` (its slope, metres a metre: it rises to the back, the bonnet falls and the boot rises with it). |
| The arches | `flare` (how far they stand out). They clear the tyre by 7% of its radius and 28 mm. |
| The shoulder | `shoulder`: how much rounder (or, below 0, sharper) the turn from side to top is. |
| Bonnet and boot | `hood`, `deck` (heights), `fall`, `drop` (how they fall to each end), `bow` (how their middles stand above their edges), `corner` (how round the ends are in plan). |
| Overhangs | `frontOverhang`: nose to front axle. With `length` and `wheelbase` it fixes the back one. |
| Wheelbase and track | `wheelbase`; `track`: the way between the middles of the two wheels of an axle. |
| Ground clearance | `clearance`, and `ride` to raise or lower the whole body on its wheels. |

The wedge is a shear of the body between the tops of its wheels and its roof (`shape.warp`), so the glass, the
doors and what is on them stay together; the wheels and arches do not move.

### What meets what
- A lamp let into the corner of the body lies between two named rails of the wall (`LAMP_RAILS` in `shape.ts`):
  the skin opens between them and the lamp is built to the same heights, so its edges are level lines.
- The rails of the wall keep their heights along the car. Over a wheel only the rails the arch reaches are
  pushed up, close together along its edge: a line along the wall never climbs over a wheel.
- The underside of an arch lip is dark and the liner comes out to it: a lit strip that thin shows the steps of
  the sun's shadow map as teeth.
- A block headlamp is a reflector all through: a bright bowl round each lens, a strip of light along the foot,
  and an amber lens that follows the corner round. A block tail lamp is three lenses on dark glass (white, amber,
  red) between two bright strips, and the red goes on round the corner.
- A lens is pressed in even rows of cushions (the renderer draws them), not speckled.
- A car's grille has depth: a plated frame standing out of the face, dark fins upright behind, bars in front.
- A truck and a bus have wipers on their windscreens.
- A truck's cab has a peak over its windscreen and a rail behind each door to climb in by.
- Every kind has its own steering. `steerLimit` is the most its inner front wheel turns (38 degrees for a
  car, 34 to 36 for a low sports car, 42 to 45 for a truck, 52 for a bus), and a `steer` that asks for more is
  held to it. `limits` (below) says what `steer` that is and how tight a turn it makes.
- With a wheel at the end of its `travel` (the body half its travel down and leaning the rest) and the steering
  at its own full lock, the front tyre of every sculpted kind clears the painted skin: a test holds all of them
  to it. The least is 7 mm (the roadster); a sedan has 31 mm, the school bus 41 mm.
- A long vehicle turns a corner by swinging wide, but only once it is over the stop line: it comes to the
  junction in its own lane, and goes wide into the street it turns into, then back to its lane (see "A way
  round a corner").

- A mirror stands on a foot on the door, just under the glass. A school bus's stand on pads on its bonnet.
- A car's mirror is a squared housing with its glass in the back of it, on a short arm from that foot.
- A door handle is a bar over a sunk pocket, and both keep to the wall along their length: over a back wheel
  the wall swells, and a handle set at one point of it would be half buried.
- A tyre's outer wall stands 12 mm inside the body over it, so no wheel shows outside its fender from in
  front. `track` sets the wheels out by hand instead.
- A number plate is a white tablet in a dark frame with seven characters, drawn from the car's own size, so
  two cars of one kind and size carry the same plate.
- Every arch has a liner: a dark shell over the wheel and a wall behind it. Nothing is seen through an arch.
- The exhaust is a silencer under the floor and a pipe that keeps to the floor to a plated end under the bumper.
- A headlamp is a black bowl behind a lightly smoked cover (slot `cover`, drawn with the windows where the
  glass is a mesh of its own). In it stand the lamp on its bright plate and, where the cover turns the corner,
  an amber lamp to be seen from the side.
- A truck's cab carries each mirror on two arms, one from the door and one from the pillar: a tall head with
  a round mirror under it, held out past what the truck carries (up to 0.4 m beyond its width).
- A truck's front bumper is a steel beam across the frame with its indicators, two hooks and the plate on it,
  inside the truck's stated length. Five amber lamps stand along the front of its roof.

### Lamps that come on

`lights on`, `brake on` and `signal left|right|both` light a car. It gives the lit faces as meshes of
their own, for a scene to make glow, and its lights as places that each say what light they are (see Lighting
in the spec, "A place may say what its own light is"). A sculpted car has all of them. A car of flat faces
(any kind without `shape sculpted`) has `headlights`, `tailLights` and `brakeLights`, which are the faces of
its body that are its lamps, and `beams`: a dipped beam for the headlamps of each side and the red behind. Its
tail lamps are its brake lamps while it brakes, and it has no lamps that signal.

```constructive-3d
add /geo/car car
set kind sedan
set shape sculpted
set lights on
set brake on
set signal left
add geo
name car
connect /geo/car/geometry /obj/car/geometry
add geo
name head
emission 9 8.4 7 1
connect /geo/car/headlights /obj/head/geometry
add geo
name tail
emission 5 0.25 0.15 1
connect /geo/car/tailLights /obj/tail/geometry
add geo
name flash
emission 7 3.2 0.3 1
connect /geo/car/indicators /obj/flash/geometry
add light
name beams
light point
connect /geo/car/beams /obj/beams/points
```

`beams` holds a dipped beam for each headlamp, a red light behind each tail lamp (stronger with the brakes
on), and an amber one at each corner that signals. Copy them with the car (`copy` turns each aim) to light
every car of a row. To flash an indicator, drive the object's emission or switch `signal` by frame.

For the traffic of a `street`, a `junction` or a `streetGrid`, do none of this by hand: say `lights dusk` on
the street and wire its `headlights`, `tailLights`, `brakeLights` and `beams`
([the streets skill, Lights on what drives](../../constructive-3d-streets/references/life.md#lights-on-what-drives)).

**The red behind.** A tail lamp shines back and level, as its lens throws it, so little of it reaches the
road: a faint red a pace or two behind the car, a soft red wash of some paces with the brakes on, and none
under the bumper. Its place says `eye` 0: it is a lamp to be seen, and the picture does not darken for
whoever follows when the car brakes. That is a dry road. On a wet one the lamps themselves are mirrored as long red streaks,
which is the wet road's doing and needs nothing set on the car.

**The dipped beam.** Each headlamp is a spot 48 degrees to its edge that shines in the pattern `dipped`
(the spec, "A dipped beam"). It needs no shadow and no texture, so any number of cars may have one. The model is the one a real headlamp is designed to: the road a distance `d`
ahead of a lamp `h` up receives `I sin³(a) / h²`, so the beam is strongest just under a level line and falls
off toward the car as `sin³`, which lights the first ten metres of road evenly; above the line there is next
to nothing. What you see:

- Two pools that lie over each other in the road ahead, soft at every edge, wide near the car and narrower far
  off, fading by degrees to about 40 m. No hard-edged cone, and no line under the bumper: the road is lit from
  a pace ahead of the lamps.
- On a dry road, a soft pool that is brighter toward the car when the car is coming toward the eye, in the
  lamp's own warm white. Not a patch of pure white: if you see one, the road is not being drawn as road
  (its colour is not asphalt's, or it is wet).
- A level top: on a parked car or a wall ahead the light climbs no higher than the lamps are, with a soft edge.
  The line is 0.6 degrees below level (`HEAD_DROP`), so on a level road it meets the road far ahead.
- Light on what stands beside the road: curbs, parked cars, the foot of a house.
- Shadows. The beams cast them (`light shadow on` on the light object), so a car ahead keeps the light off
  the road beyond it.
- The beams are on the body. Under braking the nose dips and the pools shorten; pulling away they lengthen.
  Nothing need be driven for this: it comes with `pitch`.

Brake lamps are a mesh of their own (`brakeLights`), to be drawn about four times as bright as the running
lamps (`emission 16 0.7 0.4 1` against `4 0.2 0.12 1`): they must read at once, in daylight too.

### What moves

The assembly keeps its parts and where each turns, so a scene can move them:

| Part | How it is moved now | Where it turns |
| --- | --- | --- |
| Wheels, rolling | `roll` (degrees; an expression may drive it: `expr /geo/car/roll "$T * 5 / 0.33 * 180 / $PI"` for 5 m/s on a 0.33 m wheel) | each wheel's own axle, at its place in `wheelPlaces` |
| Front wheels, steering | `steer` (degrees, driven the same way): the angle of a wheel at the middle of the front axle | a vertical line through each front wheel's place |
| Suspension | `ride` (driven) raises and lowers the body on its wheels; `lean` and `pitch` (degrees, driven) lean it to its left and tip it nose down | the wheels stay on the road; the body turns about a line at axle height, along the car for `lean` and across it midway between the axles for `pitch` |
| Brake lamps, indicators | `braking` (from 0.5, lit) and `indicating` (from 0.5 left, to -0.5 right), both driven | the lit faces in `tailLights`, `brakeLights` and `indicators` |
| Each wheel's own rolling | `rollFrontLeft`, `rollFrontRight`, `rollBackLeft`, `rollBackRight` (degrees, driven), each added to `roll` for that wheel | the same axles: in a turn the outer wheels go further than the inner, and the front further than the back |
| A school bus's stop arm and warning lamps | `stopArm` (0 folded to 1 out) and `warning` (0, 1 the left pair of red lamps, 2 the right), both driven | the arm about a pin at its front end on the left wall; the lit faces are in `tailLights` |
| A school bus's way in | `door` (0 shut to 1 open, driven) | each of its two leaves about its own post, until it stands square to the wall; the way in shows dark between them |
| Doors, bonnet, boot | not moved yet | groups `body` panels are cut by shut lines at `doors` (body.ts); a hinge is the front edge of each door |
| Steering wheel, wipers | not moved yet | built in `cabin.ts`, about the top of the column and the foot of each wiper |
| Truck bed | not moved yet | the `load` group, about the back of the frame (`loadPlace`) |

Steering is the geometry of a car turning about one point (the Ackermann condition): that point lies on the
line of the back axle, `wheelbase / tan(steer)` from the middle of the car, and each front wheel is turned to
roll about it, `atan(wheelbase / (wheelbase / tan(steer) - x))` for a wheel `x` to the left of the middle. So the
inner wheel is turned further than the outer, and neither scrubs.

A film that turns leads the middle of the front axle along the lane and draws the back axle after it on a bar as
long as the wheelbase (a tractrix): the back wheels then move only the way the car points, and cut inside the
front ones. Each wheel's distance is added up along the way that wheel rolls, and given as `roll` plus its own
number. Checked on the neighbourhood drive: every wheel's turning matched its distance to within 2 mm over 70 m,
the back wheels moved 2 mm sideways in all, the front 5 cm.

With the brakes on, `brakeLights` is the brighter part of each tail lamp and a third lamp high on the tail, as a
mesh of its own: give it three or four times the `emission` of `tailLights` and braking is seen at night among
lamps that are only on.

Whoever sits in a car leans and tips with it: they are turned about the same lines as the body.

Where it meets the road: `contact` is a mesh of dark layered patches under each tyre and under the body, for a
scene to draw nearly clear (`diffuse 0 0 0 0.3`) with the car. It is a blob shadow, as games draw one: it holds
the car to the road where the sun's own shadow falls elsewhere.

Rolling without slipping is `roll = distance / radius` (in radians): `set mark 1` chalks every tyre, and in a
film the mark must come down to the road once for every `2 π radius` the car goes.

A body leans out of a turn and tips under braking in proportion to the pull on it (v² κ sideways, the braking
itself forward), and swings before it settles: a film works `lean` and `pitch` out as a damped spring chasing
those (1.5 Hz, damping 0.4, about 0.85° and 0.75° for each m/s²) and drives them.

A car that drives is its `geometry` moved by the object (`tx`, `tz`, `ry`) with `roll` and `steer` driven
to match: a car of wheelbase L going at v whose heading turns at w radians a second steers L w / v radians.

### What a vehicle can do: `limits`

`limits` is one place, at the car's middle on the road, that carries what whoever plans its way needs:

| On it | Meaning |
| --- | --- |
| `wheelbase`, `track`, `length`, `width` | Its sizes, as built. |
| `frontOverhang`, `rearOverhang` | From each axle to the end of the body. The back one swings out of a turn. |
| `steerLimit` | The most its inner front wheel turns, in degrees. |
| `steerMost` | The `steer` that is: the angle at the middle of the axle, less than the inner wheel's. |
| `turnRadius` | The circle its outer front tyre goes round at full lock (curb to curb, as a radius). |
| `sweepRadius` | The circle the outer corner of its nose goes round then (wall to wall). |
| `travel` | How far its springs let a wheel move from where it rides. Keep `ride` plus what `lean` asks of a wheel within it. |
| `clearance` | How far its floor is above the road. |

A sedan turns in 5.8 m (curb to curb), a box truck in 7.5 m, a tanker in 9.2 m, a school bus in 9.9 m.

### A way round a corner

Lead the middle of the front axle and let the back follow (see above). On an arc of radius R the steering
settles at `asin(wheelbase / R)`, so the tightest arc a vehicle can hold is `wheelbase / sin(steerMost)`; a short
arc never brings the steering that far, so trace the way and read the steering off it. Then find the way that
keeps the body off the curb and off what is parked and goes least over the middle line:

- along its lane to the stop line, never wide before it;
- over the line, straight on a little or out to the left, then the arc;
- into the new street as far to the left of its lane as the arc needs, and back to the lane over the next 15 to 25 m.

Measure the whole body, not the wheels: the front corner on the outside of the turn goes widest, the back
wheel on the inside comes nearest the curb, and the back overhang swings the other way as the turn begins.
Measured on the neighbourhood corner (a turn of 115 degrees to the right, from a street 10 m wide into one
like it): a sedan stays in its lanes throughout; a school bus stays in its lane to the line, uses 44 of its
46.7 degrees, passes 2.0 m from the curb and 0.5 m from a parked car, and is 3.2 m over the middle of the
street it turns into before it comes back. That street must be clear of oncoming traffic for it to turn.

### What its paint and glass show

Paint and glass are judged by what is seen in them. In the three.js renderer a sculpted car's clearcoat, its
chrome and its clear glass mirror the street round it: the same cube of the street, drawn from the eye, that
house windows mirror. So as a car passes a row of houses their colours slide along its flank, the sky lies on
its bonnet and roof, and a tree goes by in its windscreen. Nothing is set for this, and nothing is brighter
overall: the mirrored share follows Fresnel (Schlick, 4% at the normal for clearcoat and glass), so it is faint
face on and strong at a grazing angle, which is what makes a curved panel read as curved.

- `paint solid` (the default) is base colour under a clearcoat. `metallic` has flake under the same coat,
  `gloss` a smoother, deeper coat that mirrors sharply, and `matte` no coat: it mirrors nothing.
- The clearcoat's mirror is blurred by its roughness, so worn paint shows soft colour and new paint shows shapes.
- Glass: the windscreen and back light are the lightest; the side glass is a shade darker (the slot
  `glassSide`, 0.62 of `clearColor`), as on a real car. Both go to the `glass` output. Through them the pillars,
  dashboard, wheel and seats are seen, and the mirrored street lies over them.
- At night the mirror is of the night street, and a lamp's glint on paint or glass is held to what a camera
  would keep, so a wet-looking white speck does not burn out on every panel. This holds whenever a lamp is lit,
  at dusk as at midnight: it is the lamps' glint that is cut (`LAMP_GLINT` on paint and plate, `GLASS_GLINT` on
  glass), as the last lamp is counted, and the sun's glint is left as it is. If a windscreen or a bonnet flashes
  white for a frame as a car passes a lamp, look for a material that is not `paint` or glass.

### The small things

At `detail medium` and up a sculpted car has two wipers parked on the foot of its windscreen, a filler flap on its
left flank over the back wheel, shut lines round its doors, bonnet and boot lid (6 mm wide), and door handles.
Trucks and buses have their own wipers. None of these are in a car made for the distance (`detail low`).

Tyres are dark grey rubber, not black (no darker than 0.17 unless the scene says `tyreColor`), so their round
is still seen in shade, and each is pressed flat where it stands by about a centimetre, its walls bowed out
over the flat. Under the car the `contact` mesh shades the road at three scales: darkest and tightest where
each tyre is pressed to the road, a wider soft shade round each tyre, and a broad soft one under the body that
is deeper the lower the car rides. Draw it black at about 0.3 (`diffuse 0 0 0 0.3`). It rides with the car, so
it holds under braking and on a hill. The sun's own cast shadow is the renderer's.

### A school bus

`school-bus` is as long as its `bays` (6 for a short one, 10, 13 for a long one): a bonnet 1.6 m long with a
tall grille between large lamps, its name above the windscreen and the back windows, STOP on its arm, a framed
way in with a tread and steps, a seam under every window post, lamps that mark its length, reflectors, and
flaps and a black lip at its two-wheeled back axle. The lettering is the kit's stroke letters (`lettering`).

### Glass you can see through

As it comes a car's glass is `tinted`: it is part of `geometry`, and a closed car is drawn without its seats.
With `set glass clear` the seats are drawn and the windows are the `glass` output, a mesh of their own in
`clearColor`. Connect it to an object of its own that is partly solid.

### People aboard

`people` seats that many in a car, the driver first with hands on the wheel: up to 4, or 2 in an open car, a
van, a cargo van, a truck with a `load` or a car with a `bed`. A car with `sensors` has no driver: all are passengers. `seed` says who
they are. They are part of the car's `geometry`, and they are made only where they show: in an open car, or
with `glass clear`.

```constructive-3d
use @constructive-3d/vehicles

add /geo/cab car
set kind taxi
set glass clear
set people 3
set seed 5
add geo
name cab
connect /geo/cab/geometry /obj/cab/geometry
add geo
name cab-glass
diffuse 1 1 1 0.25
roughness 0.2
connect /geo/cab/glass /obj/cab-glass/geometry

add /geo/open car
set kind convertible
set people 2
add geo
name open
position 0 0 4
connect /geo/open/geometry /obj/open/geometry
```

## Motorcycles

`motorcycle` stands on its two wheels. With no `kind` it is a `cruiser`. It gives `geometry`.

| Kind | What it is | `wheelbase` | `wheel` | `tyre` | `rake` | `seat` | `bars` | `steer` |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `cruiser` | A cruiser: a raked fork, a tank and a low seat over the engine, chrome pipes along each side. | 1.62 | 0.32 | 0.13 | 34 | 0.7 | 0.2 | 0 |
| `chopper` | A chopper: its fork far out in front, its seat near the road, its bars high. | 1.85 | 0.33 | 0.12 | 44 | 0.62 | 0.38 | 0 |
| `standard` | An upright motorcycle: a steep fork, a short wheelbase, low bars. | 1.45 | 0.31 | 0.12 | 26 | 0.78 | 0.1 | 0 |

`wheelbase`: from the front axle to the back one. `wheel`: the radius of a wheel. `tyre`: the width of a wheel.
`rake`: how far its fork leans back, in degrees. `seat`: the height of its seat. `bars`: how far its handlebars
rise above the head of the fork. `steer`: how far the front wheel is turned, in degrees, to the left with more
than 0.

`wheels` is one of `wire`, `steel`, `mag`, `whitewall`, `turbine`. `livery` is one of `pinstripe`, `none`.
Each is the first of these, but `standard` has `wheels mag` and `livery none`.

Colours: `color` #1f4f8a, `bandColor` #d2a03a, `trimColor` #232428, `chromeColor` #b9bcc0, `tyreColor`
#161618, `hubColor` #a6aaaf, `whitewallColor` #d9d4c7, `lightColor` #f3ecc8, `tailColor` #b0241c, `plateColor`
#e3dfd2, `seatColor` #2b2622. `chopper` comes with `color` #1b1c1f and `bandColor` #b3261e; `standard` with
`color` #a8261f.

```constructive-3d
use @constructive-3d/vehicles

add /geo/bike motorcycle
set kind chopper
set steer 20
set color "#2f5d50"
add geo
name bike
connect /geo/bike/geometry /obj/bike/geometry
```

## Trams

`tram` is a car that runs on rails in the street. With no `kind` it is a `cablecar`. It gives `geometry`.

| Kind | What it is | `length` | `width` | `height` | `floor` | `open` | `windows` | `clerestory` | `pole` | `taper` |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `cablecar` | A cable car: open at the front, with benches that face the street and a running board to stand on, a closed cabin behind, and a raised strip of small windows along its roof. | 8.4 | 2.4 | 3.2 | 0.75 | 0.48 | 4 | 1 | 0 | 0 |
| `streetcar` | An old streetcar, closed from end to end and rounded at both: two colours of paint, a row of windows, a pole to the wire. | 14 | 2.6 | 3.1 | 0.85 | 0 | 11 | 0 | 1 | 1.3 |
| `tram` | A modern tram: a long low car of glass, square at its ends, with an arm folded up to the wire. | 22 | 2.65 | 3.4 | 0.4 | 0 | 14 | 0 | 2 | 0.5 |

`length`: from end to end. `width`: across. `height`: to the top of its roof. `floor`: how high its floor is
above the rails. `open`: the share of its length, at the front, that has no walls: posts, benches that face the
street, and a board to stand on. `windows`: how many windows each side of its closed part has. `clerestory`:
from 0.5, a raised strip with small windows along its roof. `pole`: what reaches the wire: 0 nothing, 1 a pole
that trails behind, 2 an arm that folds. `taper`: how far from each end it begins to narrow, for a rounded end;
0 is square.

`text` is what is written on it: capital letters, figures and hyphens, and a `/` starts a new line. As they
come: `cablecar` `HILL ST`, `streetcar` `MARKET`, `tram` `CENTRAL`.

Colours: `color` #7a1f24, `trimColor` #e9dfc4, `roofColor` #b9a98a, `glassColor` #1a232d, `frameColor`
#26282b, `seatColor` #7b5433, `lightColor` #f4f0dc, `signColor` #17181a, `textColor` #f2e9c9. `streetcar` comes
with `color` #2f6b4f, `trimColor` #e9dfc4 and `roofColor` #c9c6bd; `tram` with `color` #d9dcdf, `trimColor`
#b3382c and `roofColor` #5c6166.

```constructive-3d
use @constructive-3d/vehicles

add /geo/line tram
set kind cablecar
set text "PARK ST/DEPOT"
add geo
name line
connect /geo/line/geometry /obj/line/geometry
```

## A kind of your own

A `definition` is a kind written in the scene. It is laid over the kind it is `from` and says only what
differs, as `numbers`, `choices`, `colors` and `words`. A setting of the node is laid over it in turn.

```constructive-3d
use @constructive-3d/vehicles

add /geo/mine car
set definition {"from": "sedan", "numbers": {"length": 5.2, "ride": 0.1}, "choices": {"top": "sign", "livery": "checker"}, "colors": {"color": "#e3ad1f"}}
add geo
name mine
connect /geo/mine/geometry /obj/mine/geometry
```

A program that reads scenes can give such definitions names, and they are then kinds like the ones above:
`vehicles(contexts, { kinds })`.
[Digital assets](https://github.com/constructive-io/constructive-3d/blob/main/docs/assets.md#4-kinds-of-your-own-by-name)
says how.

## What goes wrong

A number out of its range, a colour that is not a colour, or a kind or a choice there is none of, is an
`invalid-vehicle` error that names the node and the setting.
