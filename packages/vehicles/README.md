# @constructive-3d/vehicles

Vehicles for Constructive3D scenes: cars, vans, trucks, buses, motorcycles and trams. Each is a node with kinds, numbers, choices and
colours, and nothing is a stored model.

    add /geo/cab car
    set kind taxi
    add geo
    name cab
    connect /geo/cab/geometry /obj/cab/geometry

| Node | What it makes |
| --- | --- |
| `car` | A car, a van, a pickup, a truck or a bus, by `kind`: 34 kinds, of flat faces or sculpted in curved surfaces (`shape`), with livery, wheels, lamps, bumpers and what it carries as choices. |
| `wheel` | A wheel alone: a tyre, a rim, a face of spokes, steel, a cover or wires, a hub and a brake. A sculpted car is fitted with these and takes one of yours. |
| `carLamp` | A headlamp, a tail lamp or an indicator alone: housing, reflector, lens and cover. |
| `cargoBody` | What a truck carries: a box, a deck, a tipping body, a tank, lockers, a fire engine's body or a house. One chassis takes any. |
| `motorcycle` | A motorcycle, by `kind`. |
| `tram` | A car that runs on rails in the street: a streetcar or a cable car. |

Every kind, with pictures and every setting, is in [the catalogue](../../docs/vehicles/README.md).

## In a program

```ts
import { compileScene } from '@constructive-3d/core';
import { vehicles } from '@constructive-3d/vehicles';

const scene = compileScene(source, { contexts: vehicles() });
```

`vehicles(base)` adds the nodes to contexts another package made, so packages are stacked:
`streets(vehicles())`. The Constructive3D command-line tool has them built in. A setting a vehicle cannot take is an
`invalid-vehicle` error that names the node.

`vehicleParts` is the same vehicles as data (kinds, numbers, choices, colours, and the function that makes each), and
`vehicleCatalog()` is that with a scene that pictures each. `@constructive-3d/streets` uses `vehicleParts` to park and drive
them.

## Where they came from

The cars and the motorcycle were first written for
[the San Francisco starter](../../readme.md#credits) and carried over here as nodes by their
author. Like the rest of Constructive3D they are BSD-3-Clause.
