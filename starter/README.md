# Constructive3D starter

A place to start with Constructive3D: thirteen scenes of a few lines each, and commands to check, look at and render
them. Nothing here is a model file. Every street, house, car, person, tree and sky is made by a node from one of Constructive3D's
packages of digital assets, from a kind, a few numbers and a seed.

| | |
|---|---|
| ![A main street](../docs/gallery/starter/street.jpg) `street` | ![A row of painted houses](../docs/gallery/starter/houses.jpg) `houses` |
| ![A neighbourhood](../docs/gallery/starter/neighbourhood.jpg) `neighbourhood` | ![A garden](../docs/gallery/starter/garden.jpg) `garden` |
| ![Cars](../docs/gallery/starter/cars.jpg) `cars` | ![The street after dark](../docs/gallery/starter/night.jpg) `night` |
| ![A street with a cable car](../docs/gallery/starter/cable-car.jpg) `cable-car` | ![A waterfront](../docs/gallery/starter/waterfront.jpg) `waterfront` |
| ![People on a sidewalk](../docs/gallery/starter/people.jpg) `people` | ![People walking](../docs/gallery/starter/walkers.gif) `walkers` |
| ![A bridge over a strait](../docs/gallery/starter/bridge.jpg) `bridge` | ![A park](../docs/gallery/starter/park.jpg) `park` |
| ![A town from outlines at dusk](../docs/gallery/starter/town.jpg) `town` | |

## The first five minutes

With Node.js 24 or newer, install the CLI globally and clone the example scenes:

```sh
npm install -g constructive-3d
git clone https://github.com/constructive-io/constructive-3d.git
cd constructive-3d/starter
constructive-3d check scenes/street.c3d
constructive-3d view scenes/street.c3d
```

The CLI has the asset packages built in, so you can copy this folder anywhere
and make it a project of its own.

To test a change to Constructive3D itself, build and run the local CLI from the repository root:

```sh
pnpm install --frozen-lockfile
pnpm --filter "constructive-3d..." -r build
node packages/cli/dist/cli.js check starter/scenes/street.c3d
```

`view` opens the scene in your browser. Open `scenes/street.c3d` in an editor, change `set kind main` to
`set kind avenue`, save, and the picture changes.

| Command | What it does |
|---|---|
| `constructive-3d check scenes/street.c3d` | Compiles the scene and reports any errors. |
| `constructive-3d view scenes/street.c3d` | Opens the scene in a browser. Drag to look around. It is drawn again when the file is saved. |
| `constructive-3d render scenes/street.c3d --frames 0-0 --out out/street --size 960x480` | Writes `out/street/shot-0001.png`. Use `--frames 0-48` to render an animation. |

Rendering needs Chrome or Chromium. If the executable is not named `google-chrome`,
pass `--browser /path/to/executable`. Choose an output directory without existing shots.

## How a scene is put together

A scene is a text file. This is all of `houses`, less its camera and ground:

```
add /geo/houses buildingRow
set count 7
set seed 4
add geo
name houses
connect /geo/houses/geometry /obj/houses/geometry
```

- `add /geo/houses buildingRow` makes a **node**: something that builds geometry. `buildingRow` builds a row of houses.
- `set count 7` is one of its settings. Every setting has a value already, so a node with none set still works.
- `add geo` adds an **object** to draw, and `connect` gives it the node's geometry.

Some nodes give more than geometry. A street gives the places of its trees and its lamps, so the scene can stand
any tree it likes at each and light each one. A row of houses gives its glass apart, so glass can shine: its
windows light themselves after dark, and with `realism fine` there is a room behind each. The scenes show each of these
once.

## What there is to build with

Each package has a page that shows every kind it has, with pictures and every setting:

| Package | Nodes | The page |
|---|---|---|
| `@constructive-3d/streets` | `street`, `junction`, `streetGrid`; roads by the lane, sidewalks, lamps, signals, signs, benches, shelters | [streets](../docs/streets/README.md) |
| `@constructive-3d/vehicles` | `car`, `motorcycle`, `tram`; fourteen kinds of car, van and bus, three motorcycles, three trams | [vehicles](../docs/vehicles/README.md) |
| `@constructive-3d/people` | `person`; eight kinds of person, eleven poses, and their clothes, hair, hats, bags and what they carry | [people](../docs/people/README.md) |
| `@constructive-3d/structures` | `bridge`, `viaduct`; three kinds of suspension bridge, and viaducts on piers or arches for a road, a railway or a path | [structures](../docs/structures/README.md) |
| `@constructive-3d/parks` | `playground`, `swings`, `slide`, `climber`, `fountain`, `monument`, `parkSteps`, `plaza` | [parks](../docs/parks/README.md) |
| `@constructive-3d/buildings` | `building`, `buildingRow`, `cityBlocks` (a building on every outline of a list), `windowLighting` (windows lit by hand); nine kinds of building, and their windows, doors, roofs and ornament as nodes of their own | [buildings](../docs/buildings/README.md) |
| `@constructive-3d/plants` | `plant`, `lawn`, `hedge`, `plantBed`; trees, palms, shrubs, flowers, grass | [plants](../docs/plants/README.md) |
| `@constructive-3d/cities` | `city` (a hill, a road graded over it, lots and a house on every lot; three plans of road), `stamp` (a node at every point, its settings from the point's data) | [cities](../docs/cities/README.md) |
| `@constructive-3d/patterns` | `surfacePattern`, `water`, `clouds`, and skies by name (`include skies/fair.c3d`) | [patterns](../docs/patterns/README.md) |

The command-line tool has all nine built in, through `@constructive-3d/assets`: a scene uses any of their nodes with nothing
to import. [Digital assets](../docs/assets.md) says how kinds, settings and definitions work for all of them, and
how to add your own. The whole
language is in [the specification](../docs/SPEC.md).

## Making it yours

Copy a scene to a new name in `scenes/` and it is in the list. Things to try are in the comment at the top of
each scene. Three that go a long way:

- **`set seed N`** on a street, a row, a house or a plant gives another one of the same kind.
- **`set kind NAME`** swaps the whole thing: a main street for an alley, an oak for a palm, a sedan for a bus, a
  commuter for a jogger.
- **`world datetime`** moves the sun, and `include skies/NAME.c3d` changes the weather: `clear`, `fair`, `hazy`,
  `mackerel`, `broken`, `overcast`, `mist`, `storm`.

## Nodes of your own

![Crates on a quay](../docs/gallery/starter/crates.jpg)

`own/crates.mjs` is a package that belongs to this project: forty lines that add one node, `crate`, with two
kinds. `own/crates.c3d` uses it beside Constructive3D's own nodes. The tool is told about it with `--use`:

```sh
constructive-3d check own/crates.c3d --use own/crates.mjs
constructive-3d view own/crates.c3d --use own/crates.mjs
```

Leave `view` open and change `crates.mjs`: the picture is drawn again when you save.
[Digital assets](../docs/assets.md) says how such a package is written.

For a city built from real map data, see
[the San Francisco starter](../readme.md#credits), which builds San Francisco on Constructive3D
from the city's public data.
