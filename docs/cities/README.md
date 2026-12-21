# Cities

Everything here is made by `@constructive-3d/cities`: a hill, a road that climbs it, lots along the road and a house on every
lot are one node. Nothing is a stored model: all of it is worked out from a kind and a few numbers when the scene is
read, and any number, choice or colour can be set. The same `seed` is always the same city.

This page is written by `packages/cities/scripts/catalog.mts` from the package's own data. Lengths are in scene
units, which are metres. A city is centred on the origin, with the low side of its land toward +z.

- [A city in three lines](#a-city-in-three-lines)
- [`c3d::city`](#c3dcity)
- [How it is worked out](#how-it-is-worked-out)
- [Stamped from data](#stamped-from-data)
- [Its houses](#its-houses), [a road of your own](#a-road-of-your-own), [what stands along the street](#what-stands-along-the-street), [ground of your own](#ground-of-your-own), [a kind of your own](#a-kind-of-your-own)

## A city in three lines

    add /geo/hill city
    set kind switchback
    add geo
    name hill
    connect /geo/hill/geometry /obj/hill/geometry
    add geo
    name glass
    roughness 0.08
    connect /geo/hill/glass /obj/glass/geometry

Change `set kind` for another plan of road, `set seed` for other hills and other houses, or set any number below:
`set runs 5` with `set depth 340` is the same road climbing two runs higher.

## `c3d::city`

![switchback](../gallery/catalog/cities/city-switchback.jpg)

![crescent](../gallery/catalog/cities/city-crescent.jpg)

![climb](../gallery/catalog/cities/city-climb.jpg)

![a switchback, from the middle of its first run](../gallery/catalog/cities/city-street.jpg)

![a switchback, over its first bend](../gallery/catalog/cities/city-bend.jpg)

![the same bend, its houses, cars and trees each stamped from the data of its place](../gallery/catalog/cities/city-stamped.jpg)

![a crescent of shops with flats over them](../gallery/catalog/cities/city-shops.jpg)

![a climb of flats on lots 12 wide](../gallery/catalog/cities/city-modern.jpg)

A city on a hill: land with a slope and hills of its own, a road graded over it with a sidewalk each side, level lots along the road and a house on every lot. It is centred on the origin, with the low side of the land toward +z.

| Kind | What it is | `width` | `depth` | `fall` | `rise` | `long` | `runs` | `run` | `apart` | `bow` | `road` | `park` | `walk` | `curb` | `grade` | `bank` | `cross` | `lot` | `plot` | `house` | `gap` | `variety` | `floors` | `cell` | `trees` | `lamps` | `cars` | `near` | `far` | `seed` |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `switchback` | A road that climbs a hill in long runs joined by hairpin bends, with houses along both sides of every run and round the outside of every bend. | 250 | 230 | 26 | 7 | 150 | 3 | 92 | 66 | 0 | 6.4 | 2.3 | 2.6 | 0.15 | 0.13 | 9 | 0 | 8 | 25 | 13 | 0.3 | 8 | 0 | 2 | 16 | 32 | 0.5 | 120 | 420 | 1 |
| `crescent` | A street that crosses a slope in one long curve, houses on both sides. | 240 | 150 | 14 | 5 | 130 | 1 | 0 | 0 | 34 | 6.4 | 2.3 | 2.6 | 0.15 | 0.13 | 9 | 0 | 8 | 28 | 13 | 0.3 | 8 | 0 | 2 | 16 | 32 | 0.5 | 120 | 420 | 1 |
| `climb` | A street straight up a steep hill, each house a step above the one below it. | 150 | 220 | 34 | 4 | 150 | 1 | 0 | 0 | 0 | 6.4 | 2.3 | 2.6 | 0.15 | 0.18 | 9 | 0 | 8 | 28 | 13 | 0 | 8 | 0 | 2 | 16 | 32 | 0.5 | 120 | 420 | 1 |

`width`: The land from side to side, along x. `depth`: The land from front to back, along z. `fall`: How much higher the land is at its back (−z) than at its front. 0: no slope but its hills. `rise`: How far its hills stand above and below the slope. `long`: From one hill's crest to the next. `runs`: For a `switchback`: how many long runs the road climbs in. `run`: For a `switchback`: the straight part of each run. `apart`: For a `switchback`: from one run to the next. A bend is half of this across. `bow`: For a `crescent` and a `climb`: how far the road swings from side to side. 0: straight. `road`: The road that is driven on: its lanes, without the cars parked beside them. `park`: A row of parked cars: the street is this much wider from curb to curb for each side that is parked on (`parking`). `walk`: Each sidewalk. 0: none. `curb`: How far a sidewalk stands above the road. `grade`: The steepest the road may be: 0.13 climbs 13 in 100. Where the land is steeper the road is cut into it or carried on fill. `bank`: How far from the road and the lots the land is cut or filled before it is the hill again. `cross`: A cross street at each end of the street: how wide this street's half of it is. The sidewalk turns the corner and a crosswalk is painted. Two streets set end to end make a whole one. 0: none. `lot`: The width of each lot along the street. `plot`: The depth of each lot, from the back of the sidewalk. `house`: How deep each house is, front wall to back. `gap`: The slot left between two neighbours. `variety`: How many different houses are made. Each is drawn on every lot it is given to, and no two neighbours are the same one. `floors`: Floors above the ground floor for every house. 0: as each kind has them. `cell`: The land has a height every this far. `trees`: How far apart the places for street trees are. 0: none. `lamps`: How far apart the places for lamps are on each side. 0: none. `cars`: The share of the spaces along the curbs that are places for a car, from 0 to 1. `near`: With `detail lod`: from here, houses are drawn as flat panels. `far`: With `detail lod`: from here, as plain boxes. `seed`: Another city: other hills, other houses in another order, other cars.

`plan` is one of `switchback`, `crescent`, `climb`. `sides` is one of `both`, `left`, `right`. `lines` is one of `double`, `dashed`, `none`. `parking` is one of `both`, `left`, `right`, `none`. `detail` is one of `lod`, `full`, `panels`, `mass`. `land` is one of `hill`, `none`. `planting` is one of `wells`, `strip`. `build` is one of `houses`, `lots`.

Each is the first of these unless the kind has its own: `switchback` plan `switchback`; `crescent` plan `crescent`; `climb` plan `climb`.

`paint` is what is written on it, in capital letters, figures and hyphens; a `/` starts a new line. As it comes: ``.

`route`: A road of your own in place of the kind's plan: places `[x, z]` along it, whose corners are rounded. `treePlaces`: Where its street trees stand, in place of one every `trees`: each `[how far along the road, 1 or -1 for its side]`, and a third number if wanted for what it has done to the paving: 0 nothing, 1 the corner of the next slab lifted by a root, 2 that lip ground down, 3 the slab laid again. The sidewalk opens a well of soil round each, and a tree that is moved takes its well and its damage with it. `houses`: The kinds of building its houses are, by turns: any of `building`'s. Left out: `italianate`, `victorian`, `queenanne`, `edwardian`. `params`: Options given to every house, as `building` takes them: `{"shop": 1, "awning": 1.1}`. `parts`: Changes to the parts of every house, as `building` takes them. `houseColors`: Colours given to every house, as `building` takes `colors`.

Every place a city gives carries data in its `attributes`, for `copy` to bind a setting to and `attributeSet` to reckon with:

| Data | What it is |
| --- | --- |
| `seed` | A whole number of its own, the same for the same city: bind it to a node's `seed` and no two copies are alike. |
| `station` | How far along the road it is, from the road's start. |
| `way` | 1 on the left of the road, -1 on its right. |
| `lot, order` | On `lots`: the lot's own number, from where it is along the road and on which side, and its place in the order the lots are built on. |
| `height` | On `lots` and `sites`: the height the lot is level at. |
| `slope` | On `lots`, `sites` and `parking`: how steeply the road climbs there. |
| `width, depth` | On `sites`: the size of the house that fits the lot. |
| `wear, root` | On `trees`: what the tree has done to the paving by it (0 nothing, 1 a slab's corner lifted, 2 that lip ground down, 3 the slab laid again), and which way along the road its root runs (1 or -1); and where it has worn the paving, `heading`: the way that root runs, as an angle from +x toward +z, which a `stand` turns its tree to. |

Colours: `grass` #6f8552, `dry` #9a9460, `earth` #7d6a52, `asphalt` #3d3f43, `paving` #b4b0a6, `curbstone` #9d9a92, `line` #e0a92a, `base` #a39d92, `yard` #aaa59b.

Besides `geometry` it gives `glass`: The windows of its houses, for an object with low `roughness`. `land`: The land alone. `streets`: The road, its sidewalks and the slab under each lot. `houses`: The houses alone, without their glass. `yards`: The ground of each lot: the paving in front of each house with its driveway, the yard behind it, and the fences between yards. `lots`: The lots as places: each its middle, the way its front looks (`side`) and its width and depth (`lot`), and with `build lots` how the city would build on them (`row`): `buildingRow` then stands the city's own houses from them. `copy` takes them too. `sites`: Where each house stands: the middle of the house, the way its front looks (`side`), and its `width` and `depth` as data. `copy` with `type building` makes one at each. `grid`: The heights of the land as it was left, for `ground`'s `relief`, `drape`'s `heightfield` and `scatter`. `route`: The middle of the road as a curve, at the road's height. `trees`: Places for street trees: each in the soil of its own well in the sidewalk, by the curb. `lamps`: Places for lamps, each turned to the road. `parking`: Places for cars at the curb, each along the road and tilted as it is.

## How it is worked out

Four things, each answering the one before it.

1. **The land.** A slope that climbs `fall` from front to back, with hills on it of gradient noise, `rise` high and
   `long` from crest to crest.
2. **The road.** Its route is the kind's plan, or a `route` of your own. Its heights are the land's along the route,
   evened out, and then held to `grade`: where the land is steeper than a road may be, the road is cut into the hill
   or carried on fill. It is level from curb to curb.
3. **The lots.** One every `lot` along the back of each sidewalk, `plot` deep. A lot is level, at the height of the
   sidewalk at its middle, so on a street that climbs each is a step above the one below it, with a slab under it
   down into the hill. A lot that would lie in the road (inside a bend), over another lot or off the land is left
   out.
4. **The land again.** It is cut and filled to the road and to every lot, and runs back into the hill over `bank`.
   `grid` is its heights as they were left.

Then a house is stood on every lot by `buildingRow`: `variety` different houses are made, and each is drawn on every
lot it is given to, so a city of a hundred and thirty houses stores eight.

## Stamped from data

`copy` puts one finished thing at many places, and every copy is the same. Given a `type` in place of a geometry,
it makes that node afresh at every point, and each point sets the node's settings from its own data: `bind` names,
for a setting, the field of the point to take it from. Points that give the same values share one making.

Every place a city gives carries data (the table above), and `attributeRandom` and `attributeSet` write more: a
kind of house for each lot, a make and a colour for each car. So the points are a description of everything that
stands in the city, and can be changed, filtered or written by a program before anything is made.

    add /geo/hill city
    add /geo/lots attributeRandom
    set seed 3
    set attributes [{"name": "kind", "type": "choice", "choices": ["italianate", "victorian", "queenanne", "edwardian"]}]
    connect /geo/hill/sites /geo/lots/points
    add /geo/houses copy
    set instances on
    set type building
    set bind {"seed": "seed", "kind": "kind", "width": "width", "depth": "depth"}
    connect /geo/lots/points /geo/houses/points

Draw `land`, `streets` and `yards` of the city, and `geometry` and `glass` of the copy. With `seed` bound to the lot's own
seed every house is a house of its own, which is a great deal to make and to store for a whole city; an attribute
with a few values (`"expression": "@seed % 6 + 1"`) makes six of each kind and draws them many times.

| Setting of `copy` | Meaning |
| --- | --- |
| `type` | The node to make at each point: any the host has installed, but `copy`. |
| `props` | Settings every copy shares. |
| `bind` | Settings taken from each point: `{"seed": "seed"}`, or for a number `{"length": {"from": "value", "scale": 0.1, "offset": 0.3}}`. A field is the point's own, or one of its `attributes`; a word is given as it is. |
| `points`, `orient`, `instances` | As `copy` always takes them. With `instances on` each different making is stored once and drawn at its points. |

It gives `geometry`, and `glass` where the node has glass of its own (a building's windows).

## Its houses

`houses` names the kinds of building, as [`building`](../buildings/README.md) has them; left out, they are the four
painted houses of San Francisco. `params`, `parts`, `paint`, `houseColors` and `floors` are given to every house.

    add /geo/hill city
    set kind crescent
    set houses ["edwardian"]
    set params {"shop": 1, "awning": 1.1}

`detail` is `lod` as it comes: every part nearer than `near`, flat panels to `far`, and plain boxes beyond.

With `set build lots` the city stands no houses of its own and leaves them to a row of the scene's: connect
`lots` to a `buildingRow` and draw its `geometry`, `glass` and `ground`. The lots say how they are to be
built on (the city's `houses`, `house`, `variety`, `detail`, `seed` and the rest, carried as `row`), and
each lot has its number (`lot`) and its place in the order of building (`order`). So the row stands the very
houses the city would have, each on its own lot, in whatever order the lots reach it, and every driveway still
meets its dropped curb. Change the houses at the city, not at the row.

    add /geo/hill city
    set build lots
    add /geo/row buildingRow
    connect /geo/hill/lots /geo/row/points

For other houses altogether, leave `build` as it comes, connect `lots` to a row or a node of your own and draw
`land` and `streets` without `houses`: the row is then built as the row itself is set. Every lot carries its
`slope`, so a row with `ground lots` lays its own lots to meet the sidewalk: draw its `ground` too.

    add /geo/row buildingRow
    set kinds ["georgian"]
    set ground lots
    connect /geo/hill/lots /geo/row/points

## A road of your own

`route` is a list of places `[x, z]` the road goes through, in place of the kind's plan. Its corners are rounded.

    add /geo/hill city
    set route [[-110, 60], [-20, 60], [30, 10], [30, -50], [110, -70]]

## What stands along the street

A city gives places, and other nodes stand things at them: `trees`, each in a well of soil the sidewalk opens
for it by the curb, `lamps` in the sidewalk, and `parking`, the spaces along the curbs that have a car in them
(`cars` is the share that do). The city lays the ground and says where; what stands there is its own asset.

Street trees are a `stand` of `@constructive-3d/plants`: a few different trees of a kind, each from its own
seed, and each place keeps its tree when another is moved. A slim, straight trunk suits a well in a sidewalk, and roots that stay
in its soil (`rootReach` 3): a street tree's roots go under the paving, and show there only in what they do to a
slab. Where one has lifted a corner the tree is turned so that its strongest root runs that way.

    add /geo/trees stand
    set kind oak
    set props {"height": 7.5, "spread": 5.5, "thickness": 0.14, "bend": 0.02, "rootReach": 3}
    connect /geo/hill/trees /geo/trees/points

`set planting strip` gives one bed of soil all along the curb in place of a well for each tree, broken where a
driveway crosses; it wants a wider sidewalk (`walk` 3.5 or so), and the walking surface stays whole beside it.

`treePlaces` on the city stands the trees where you say, each `[how far along the road, 1 or -1 for its side]`:
the well goes where the tree goes. A lamp whose place falls in a tree's well stands a step past it instead (1.45 m
along the road), and goes back to its own place when the tree is moved away; no other lamp, tree or house moves.

    add /geo/car car
    add /geo/cars copy
    set instances on
    connect /geo/hill/parking /geo/cars/points
    connect /geo/car/geometry /geo/cars/geometry

A lamp is stood with `orient horizontal`, which turns its arm to the road.

## Ground of your own

With `land none` a city draws its road, its lots and its houses and leaves the land to the scene. `grid` is the
land's heights, in the form `ground`, `drape` and `scatter` take:

    add /geo/hill city
    set land none
    add /geo/earth ground
    set width 250
    set depth 230
    connect /geo/hill/grid /geo/earth/relief

## A kind of your own

A `definition` is a kind written in the scene: laid over the kind it is `from`, it says only what differs, as `numbers`, `choices` and `colors`. A setting of the node is laid over that in turn.

    add /geo/mine city
    set definition {"from": "switchback", "numbers": {"runs": 4, "depth": 290, "fall": 34, "road": 9}, "choices": {"lines": "dashed"}}

A program that reads scenes gives such definitions names, and they are then kinds like the ones on this page. [Digital assets](../assets.md) says how.
