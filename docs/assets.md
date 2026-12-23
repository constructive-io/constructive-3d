# Digital assets

A digital asset is a node that builds something whole (a street, a car, a person, a house, a tree, a sky) from a few
settings, when the scene is read. Nothing is a stored model. What a node builds is written down as data, a
**definition**, and the definitions a package comes with are its **kinds**.

This page says how that works for every asset, and how to add your own. Each package has a page of its own that
pictures every kind it has:

| Package | What it holds | Its page |
| --- | --- | --- |
| `@constructive-3d/streets` | Streets, junctions and grids of blocks, and everything that lies or stands in a street. | [streets](streets/README.md) |
| `@constructive-3d/vehicles` | Cars, vans, a bus, motorcycles and trams. | [vehicles](vehicles/README.md) |
| `@constructive-3d/people` | People by kind, with builds, clothes, hair, hats, bags and poses. | [people](people/README.md) |
| `@constructive-3d/buildings` | Buildings, rows of houses, and their windows, doors, roofs and ornament. | [buildings](buildings/README.md) |
| `@constructive-3d/structures` | Suspension bridges and viaducts. | [structures](structures/README.md) |
| `@constructive-3d/parks` | Playgrounds and what is in them, fountains, monuments, steps and paved squares. | [parks](parks/README.md) |
| `@constructive-3d/plants` | Trees, palms, shrubs, flowers, lawns, hedges and beds. | [plants](plants/README.md) |
| `@constructive-3d/patterns` | Skies, clouds, water and surfaces. | [patterns](patterns/README.md) |
| `@constructive-3d/cities` | A city on a hill: land, a road graded over it, lots along the road and a house on every lot. | [cities](cities/README.md) |

`@constructive-3d/assets` is all of them in one call, and the `constructive-3d` commands have it built in: a scene uses any of these
nodes with nothing to import. The [starter](../starter/README.md) is ten scenes that do.

## Four ways to say what you want

Each is a step further from what the package comes with. All four give the same thing for the same words, and the
same `seed` always gives the same result.

### 1. A kind

    add /geo/cab car
    set kind taxi

A kind is a whole thing: every number, choice and colour it needs. A node with no `kind` set is its first kind, so
a node with nothing set still builds.

### 2. A kind, with settings changed

    add /geo/cab car
    set kind taxi
    set length 5.2
    set wheels wire
    set color "#2c4a78"

Every number, choice and colour of a kind is a setting of the node, by the same name. One that is set is used in
place of the kind's. Each package's page lists them, with what each means and the range it may be in.

### 3. A definition, written in the scene

    add /geo/cab car
    set definition {"from": "sedan", "numbers": {"length": 5.2, "ride": 0.1}, "choices": {"top": "sign", "livery": "checker"}, "colors": {"color": "#e3ad1f"}}

A `definition` is a kind written where it is used. It is the way to keep one thing's settings together, to copy
from scene to scene, or to make with a program. For the nodes below it is laid over the kind it is `from` (left
out: the node's `kind`, or its first), so it says only what differs:

| In a definition | What it is |
| --- | --- |
| `from` | The kind it starts as. |
| `numbers` | Numbers of that kind, by name. A name the kind does not have is an error. |
| `choices` | Words the node takes from a few (`top`, `hat`, `pose`), by name. |
| `colors` | Colours, by name, as `"#rrggbb"`. |
| `words` | What is written on it (a sign's `text`), by name. |

A setting of the node is still laid over the definition, and what is wrong in one is an error that names the node
and the setting.

These nodes take a definition of this shape: `city`, `car`, `wheel`, `carLamp`, `cargoBody`, `motorcycle`, `tram`, `person`, `bridge`, `viaduct`, `playground`, `swings`, `slide`, `climber`, `fountain`, `monument`, `parkSteps`, `plaza`, and the things
that stand in a street: `bench`, `streetLamp`, `trafficSignal`, `bollard`, `litterBin`, `hydrant`,
`bikeRack`, `planter`, `parkingMeter`, `streetSign`, `mailbox`, `treeGrate`, `busShelter`,
`utilityPole`, `trafficCone`, `barrier`, `newsbox`, `utilityCover` and `roadPatch`.

What a street's ground is made of is three nodes that take one too: `asphalt`, `concrete` and `roadPaint`. Each
gives `pavement`, which a `road`, a `sidewalk` or a `curb` is laid with, and a `street`, a `junction`, a
`streetGrid` or a `city` hands on to the ones it lays.

The larger assets have definitions of their own shape, because they are made of more than numbers. Each is
described on its package's page and in [the specification](SPEC.md):

| Node | Its definition is |
| --- | --- |
| `street` | A road, a sidewalk, and a list of what stands along it and how often. |
| `road` | Its `section`: its lanes from curb to curb, each a few words. |
| `building` | Rules that divide a facade into floors and bays, and the parts that go in them. |
| `plant` | A skeleton of stems that branch, and what grows on them. |
| `surfacePattern`, `clouds`, `water` | Expressions for the colour, height and gloss of every point of a surface. |

### 4. Kinds of your own, by name

A program that reads scenes (a host) gives definitions names, and they are then kinds like any other:

```ts
import { assets, withSkies } from '@constructive-3d/assets';
import { compileScene } from '@constructive-3d/core';

const contexts = assets([], {
  kinds: {
    'c3d::car': { patrol: { from: 'sedan', choices: { top: 'sign' }, colors: { color: '#101820' } } },
    'c3d::person': { guard: { from: 'professional', choices: { hat: 'cap' } } },
    'c3d::bench': { long: { from: 'park', numbers: { length: 4 } } },
  },
});
const scene = compileScene(source, { contexts, readFile: withSkies() });
```

    add /geo/car car
    set kind patrol

A street can stand a kind of yours along itself (`"props": {"kind": "long"}` in its furniture). The packages for
streets, buildings, plants and patterns take whole definitions of their own the same way: `streets(base, { kinds })`,
`buildings(base, { kinds })`, `plants(base, { kinds })`, `patterns(base, { kinds })`.

## Pictures and example scenes

The pictures on these pages are in the [documentation gallery](gallery/catalog/).
A package's script regenerates its catalog page and, with `--render`, its pictures:

```sh
node packages/people/scripts/catalog.mts --render
```

The script writes pictures and their source scenes under `docs/gallery` by default.
Set `CONSTRUCTIVE3D_GALLERY` to use another gallery directory.

## Many of one thing

An asset is made once and drawn at many places. A street does this for you: it makes each lamp, bench, car and
person once and draws it wherever one stands, so a street of a hundred cars costs little more than a street of
sixteen. To do it yourself, connect an asset and a list of places to `copy` with `set instances on`. A street
gives the places of its trees and its lamps for this.

From far off, less is drawn: `far` on a street, a junction or a grid leaves out what is small, and `detail` on a
row of houses draws them as panels or plain masses.

## How real it looks: `realism`

Every asset takes `realism`: `plain` (as it comes) or `fine`.

    add /geo/row buildingRow
    set realism fine

| `plain` | `fine` |
|---|---|
| ![The scene as it comes](gallery/readme/realism-plain.jpg) | ![The same scene at realism fine](gallery/readme/realism-fine.jpg) |

`plain` is shapes with a colour each. `fine` lays the detail of real surfaces over them, drawn by the renderer and
not built: walls weathered in patches and streaked where rain runs down them, a grain that catches the light,
roads of pale stones in dark tar, laid at different times, cracked where they are old and worn to a sheen that
catches a lamp or a low sky (and wet after rain, under the sky `rain` or with `world wet 1`: darker, with every
lamp drawn out along them, and a mirror where water stands), lawns and hedges that are never one green, grass that grows thick in one place and thin and dry in another, in tufts that a low sun lights on one side, leaves that move in the wind and glow with the sun behind them, window
glass that is dark with the room behind it and mirrors the sky, each pane a little out of true, and car paint under
a clear coat, with bumpers and trim of plated metal that mirror the street, lamps that are lenses over a faceted
reflector, and tyres of dull rubber. A car and a person are drawn rounded: where two of their faces meet at a shallow angle the light
runs across the join, and a sharp edge of a car is turned over a radius, so it catches the light as the edge of a
pressed panel does. The body of a car is built again of more faces, with every edge turned over a radius and the
same size as before, and what is round on it, its wheels and wheel arches, is built with twice the sides. A tree (`plant` kinds `tree`,
`oak`, `citrus`) comes into full leaf: at each shoot, sprays of small leaves drawn by the code as one image each, in
place of a few large leaves built one by one, for fewer triangles than before. Otherwise none of it is an
image and none of it adds geometry. All of it fades out as the thing gets small on
the screen, so it is a level of detail: a far house at `fine` costs what a plain one does.

A street at `fine` knows its cars are paint and its people are not walls. Clouds and water have no `realism`: they
are drawn in ways of their own already. Water has settings of its own for what it is doing: `windSpeed` and `fetch` raise
the sea that wind would, and `shore` makes one edge of it a beach, where the waves shorten, turn, grow and break and
the swash runs up the sand ([patterns](patterns/README.md#a-shore)). And `mirror scene` has it mirror what stands on and over it, houses and
lamps and boats, where left alone it mirrors the sky. It shows in the Constructive3D viewer and `render`; other renderers draw
`fine` as `plain`.

A package of your own gets it the same way (`tools.kit.withRealism`, or `realistic` for one node), and can say what
a part is made of by giving its geometry a `surface`: `glass`, `paint`, or `soft` for cloth and skin. A body built
with the kit's `loftPoints` is made round at `fine` with `roundedLoft` in its place: the same rings, with their
corners, the bends between them and the edges round both ends turned over a radius.

## A package of your own

A package is a list of parts, each written as data: its kinds, its choices, its colours, and one function that
turns settings into a mesh. [`@constructive-3d/kit`](../packages/kit/README.md) has what that function is written with
and makes the nodes from the list:

```ts
import { type ExtensionContextDefinition } from '@constructive-3d/core';
import { type Made, made, type Part, type PartKinds, partNodeTypes, type Props, setUp, withNodes } from '@constructive-3d/kit';

const crateKinds: PartKinds = {
  small: { about: 'A small crate.', numbers: { size: 0.4 } },
  large: { about: 'A large crate with its lid off.', numbers: { size: 0.9 }, choices: { lid: 'open' } },
};
const crateColors = { color: '#9a7b4f' };

function crate(props: Props, node: string): Made {
  const { read, tone, pick, mesh } = setUp(props, node, crateKinds, crateColors, 'invalid-crate');
  const size = read('size', 0.1, 5), open = pick('lid', ['shut', 'open']) === 'open';
  mesh.box([-size / 2, 0, -size / 2], [size / 2, size, size / 2], tone('color'), false, open ? 't' : '');
  return made(mesh);
}

export const crateParts: readonly Part[] = [{
  type: 'own::crate', group: 'boxes', about: 'A wooden crate, standing on the ground about the origin.',
  kinds: crateKinds, choices: { lid: ['shut', 'open'] }, colors: crateColors,
  make: (props, node) => ({ geometry: crate(props, node) }),
}];

export const crates = (base: readonly ExtensionContextDefinition[] = []) => withNodes(base, partNodeTypes(crateParts));
```

That is a whole package. `crate` takes `kind`, `size`, `lid`, `color` and a `definition`; a setting out of
range is an `invalid-crate` error that names the node; and `compileScene(source, { contexts: crates(assets()) })`
adds it to the rest. `catalogPart`, `pictureRow` and `partMarkdown` from the kit write its page, the way the
vehicles and people pages are written.

### Using it from the command line

A project does not need to publish a package or change Constructive3D to have nodes of its own. Write the package as
one module whose default export takes the contexts and Constructive3D's tools, and name it to the tool:

```sh
constructive-3d check scenes/quay.c3d --use assets/crates.mjs
constructive-3d view scenes/quay.c3d --use assets/crates.mjs
```

```js
// assets/crates.mjs: the same package, with nothing to import
export default function crates(base, { kit }) {
  const { made, partNodeTypes, setUp, withNodes } = kit;
  // ... crateKinds, crateColors, crate and crateParts as above ...
  return withNodes(base, partNodeTypes(crateParts));
}
```

`tools` is `{ core, kit }`. The module is given them, so the one file runs in the tool and in the browser, and
`constructive-3d view` draws the scene again whenever the module is saved. `--use` may be given more than once.
[`starter/own`](../starter/own) has this package whole, with a scene that uses it.

![Crates from a project's own package](gallery/starter/crates.jpg)

What makes an asset a good one, as the packages here hold to:

- **Kinds are data.** A kind is numbers, choices and colours, never a branch in code that a scene cannot reach.
- **Every number has a name, a meaning and a range**, and the page says all three.
- **The same settings give the same thing**, on any machine: what varies comes from `seed`.
- **It stands on the ground about the origin**, in metres, so that it can be put anywhere.
- **It is light enough to draw by the hundred**, and made once however many are drawn.
- **A test holds its page to its code**, so the page cannot go out of date.
