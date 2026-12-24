# Cities

Everything here is made by `@constructive-3d/cities`: a hill, a road that climbs it, lots along the road and a house on every
lot are one node. Nothing is a stored model: all of it is worked out from a kind and a few numbers when the scene is
read, and any number, choice or colour can be set. The same `seed` is always the same city.

This page is written by `packages/cities/scripts/catalog.mts` from the package's own data. Lengths are in scene
units, which are metres. A city is centred on the origin, with the low side of its land toward +z.

- [A city in three lines](#a-city-in-three-lines)
- [`c3d::city`](#c3dcity)
- [How it is worked out](#how-it-is-worked-out)
- [Streets that meet](#streets-that-meet), [houses from lots](#houses-from-lots), [cars in the free curb](#cars-in-the-free-curb)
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

![grid: blocks on a hill, a junction wherever two streets cross](../gallery/catalog/cities/city-grid.jpg)

![quarter: a curved avenue, a street across it, one that ends on it and one that joins them](../gallery/catalog/cities/city-quarter.jpg)

![a junction of the grid, from its road: ramps, crossings, stop signs, the streets' names, a hydrant and cars in the free curb](../gallery/catalog/cities/city-junction.jpg)

![a crescent of shops with flats over them](../gallery/catalog/cities/city-shops.jpg)

![a climb of flats on lots 12 wide](../gallery/catalog/cities/city-modern.jpg)

A city on a hill: land with a slope and hills of its own, streets graded over it with a sidewalk each side, a junction wherever two streets meet, level lots along the streets and a house on every lot. It is centred on the origin, with the low side of the land toward +z.

| Kind | What it is | `width` | `depth` | `fall` | `rise` | `long` | `runs` | `run` | `apart` | `bow` | `road` | `park` | `walk` | `curb` | `grade` | `bank` | `cross` | `lot` | `plot` | `house` | `gap` | `variety` | `floors` | `cell` | `trees` | `lamps` | `cars` | `neat` | `crown` | `worn` | `mains` | `around` | `hills` | `districts` | `outskirts` | `vacant` | `shops` | `flats` | `families` | `gardens` | `near` | `far` | `seed` |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| `switchback` | A road that climbs a hill in long runs joined by hairpin bends, with houses along both sides of every run and round the outside of every bend. | 250 | 230 | 26 | 7 | 150 | 3 | 92 | 66 | 0 | 6.4 | 2.3 | 2.6 | 0.15 | 0.13 | 9 | 0 | 8 | 25 | 13 | 0.3 | 8 | 0 | 2 | 16 | 32 | 0.5 | 1 | 0.018 | 0.35 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 120 | 420 | 1 |
| `crescent` | A street that crosses a slope in one long curve, houses on both sides. | 240 | 150 | 14 | 5 | 130 | 1 | 0 | 0 | 34 | 6.4 | 2.3 | 2.6 | 0.15 | 0.13 | 9 | 0 | 8 | 28 | 13 | 0.3 | 8 | 0 | 2 | 16 | 32 | 0.5 | 1 | 0.018 | 0.35 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 120 | 420 | 1 |
| `climb` | A street straight up a steep hill, each house a step above the one below it. | 150 | 220 | 34 | 4 | 150 | 1 | 0 | 0 | 0 | 6.4 | 2.3 | 2.6 | 0.15 | 0.18 | 9 | 0 | 8 | 28 | 13 | 0 | 8 | 0 | 2 | 16 | 32 | 0.5 | 1 | 0.018 | 0.35 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 120 | 420 | 1 |
| `grid` | Blocks of houses on a hill: streets straight up it, `apart` from one to the next, and cross streets every `run`, with a junction wherever two meet. | 240 | 298 | 36 | 3 | 160 | 3 | 112.2 | 72.2 | 0 | 6.4 | 2.3 | 2.6 | 0.15 | 0.18 | 9 | 0 | 8 | 28 | 13 | 0 | 8 | 0 | 2 | 16 | 32 | 0.5 | 1 | 0.018 | 0.35 | 0 | 4000 | 0 | 0 | 340 | 0.02 | 0.3 | 0.3 | 0.7 | 0.45 | 120 | 420 | 1 |
| `quarter` | A quarter of a town that grew: a curving avenue across the slope, a street that crosses it, one that ends at it, and a curved street that joins those two. | 300 | 280 | 22 | 4 | 150 | 1 | 0 | 0 | 0 | 6.4 | 2.3 | 2.6 | 0.15 | 0.16 | 9 | 0 | 8 | 28 | 13 | 0 | 8 | 0 | 2 | 16 | 32 | 0.5 | 1 | 0.018 | 0.35 | 0 | 4000 | 0 | 0 | 340 | 0.02 | 0.3 | 0.3 | 0.7 | 0.45 | 120 | 420 | 1 |

`width`: The land from side to side, along x. `depth`: The land from front to back, along z. `fall`: How much higher the land is at its back (−z) than at its front. 0: no slope but its hills. `rise`: How far its hills stand above and below the slope. `long`: From one hill's crest to the next. `runs`: For a `switchback`: how many long runs the road climbs in. For a `grid`: how many streets go up the hill. `run`: For a `switchback`: the straight part of each run. For a `grid`: from one cross street to the next. `apart`: For a `switchback`: from one run to the next; a bend is half of this across. For a `grid`: from one street up the hill to the next; twice a lot's depth and a street, and the lots of two streets stand back to back. `bow`: For a `crescent` and a `climb`: how far the road swings from side to side. 0: straight. `road`: The road that is driven on: its lanes, without the cars parked beside them. `park`: A row of parked cars: the street is this much wider from curb to curb for each side that is parked on (`parking`). `walk`: Each sidewalk. 0: none. `curb`: How far a sidewalk stands above the road. `grade`: The steepest the road may be: 0.13 climbs 13 in 100. Where the land is steeper the road is cut into it or carried on fill. `bank`: How far from the road and the lots the land is cut or filled before it is the hill again. `cross`: A cross street at each end of the street: how wide this street's half of it is. The sidewalk turns the corner and a crosswalk is painted. Two streets set end to end make a whole one. 0: none. `lot`: The width of each lot along the street. `plot`: The depth of each lot, from the back of the sidewalk. `house`: How deep each house is, front wall to back. `gap`: The slot left between two neighbours. `variety`: How many different houses are made. Each is drawn on every lot it is given to, and no two neighbours are the same one. `floors`: Floors above the ground floor for every house. 0: as each kind has them. `cell`: The land has a height every this far. `trees`: How far apart the places for street trees are. 0: none. `lamps`: How far apart the places for lamps are on each side. 0: none. `cars`: The share of the spaces along the curbs that have a car in them, from 0 to 1. The spaces are what fits in the curb that is free: clear of driveways, hydrants and the approach to a junction. `neat`: How neatly its cars are parked, from 1 (each in the middle of its space, in a line along the curb) to 0 (as people park: some close to the curb and some well off it, a little askew, the gaps between them uneven). No car leaves its space or stands over the curb. `crown`: How much a road falls from its middle to each curb, as a share of half its width: 0.018 is a fall of 2 cm in a metre on average, and twice that at the gutter. 0: flat across. A road flattens toward a junction. `worn`: How worn the paint on the road is, from 0, new, to 1: paler in one stretch than the next. `mains`: How many of the streets are main streets, 0 to 0.5: a main street has a lamp twice as often and, where the town has `shops`, runs of them along it, and as many streets again are quiet ones with lamps down one side only. 0: every street alike. `around`: How far the land goes on past its edge, as open country: the same slope, easing level, in long hills, ending at one distance all round. Far enough (30000) it ends in the haze of the horizon. 0: the land ends at its edge in a wall of earth, as a piece cut from a country. `hills`: With `around`: how high the far hills stand, in ranges some kilometres long with level valleys between, beginning past the town and wooded where they are high. 0: none. `districts`: How many districts the town is of. Each has a kind of house most of it was built in, more or fewer shops and flats at its corners (some are districts of flats), and a tone its paint is of, warmer or paler than the next; each side of a block has a little tone of its own within it. A lot says its `district`, and its `tint` for the row. 0: one neighbourhood throughout. `outskirts`: With `around`: how far the town goes on past the land's edge. Every street that runs off the land runs on over the country, with lots along it that thin out, and a tree behind some. They are lots as the land's are (each says `outskirt`), so the houses on them are the same houses at every distance. 0: open country. `vacant`: The share of lots with nothing built on them, from 0. `shops`: The share of corner lots that are a shop with flats over it. Along a main street (`mains`, `ranks`) shops also come in runs between the corners, twice this share of its frontage. `flats`: The share of corner lots that are a block of flats, a floor or two taller than the houses. `families`: How much one side of a block keeps to one kind of house, from 0, every house as it comes, to 1, all of a kind: a builder put up a row at a time. `gardens`: The share of back yards with a place for a tree in them (`gardenTrees`). `near`: With `detail lod`: from here, houses are drawn as flat panels. `far`: With `detail lod`: from here, as plain boxes. `seed`: Another city: other hills, other houses in another order, other cars.

`plan` is one of `switchback`, `crescent`, `climb`, `grid`, `quarter`. `sides` is one of `both`, `left`, `right`. `lines` is one of `double`, `dashed`, `none`. `parking` is one of `both`, `left`, `right`, `none`. `detail` is one of `lod`, `full`, `panels`, `mass`. `land` is one of `hill`, `none`. `planting` is one of `wells`, `strip`. `build` is one of `houses`, `lots`. `crossing` is one of `lines`, `ladder`, `bars`, `none`. `control` is one of `stops`, `signals`, `mains`, `none`. `signalSide` is one of `far`, `near`.

Each is the first of these unless the kind has its own: `switchback` plan `switchback`; `crescent` plan `crescent`; `climb` plan `climb`; `grid` plan `grid`; `quarter` plan `quarter`.

`paint`, `roadAsphalt`, `walkConcrete`, `roadPaint` are what is written on it, in capital letters, figures and hyphens; a `/` starts a new line. As it comes: ``, `residential`, `sidewalk`, `weathered`.

`route`: A road of your own in place of the kind's plan: places `[x, z]` along it, whose corners are rounded. `routes`: Streets of your own, as many as wanted, in place of the kind's plan: each a list of places `[x, z]`, or `{"path": [[x, z], …], "road": 9, "walk": 3, "name": "MAIN ST", "rank": "main"}` for a street with a width, a name and a rank (`main`, `plain` or `quiet`) of its own. Where two cross there is a junction with four ways in; where one ends on another, one with three. The streets come in order: the lots along the first are set out first, and a later street has the frontage they leave. `ranks`: What a street is, said outright where the lot drawn by `mains` is not wanted: each `[which street, "main" | "plain" | "quiet" | "arterial" | "downtown"]`, the street by its number among the streets (from 0) or by its name. A street of `routes` can say it there instead, as `"rank"`. Everything along the street answers together: its lamps, its shops, how tall it is built, its signals. A main street is a neighbourhood's shopping street; an arterial has taller buildings with flats between its shops; downtown is shops in every lot under four to six floors, and its lamps closest of all. `classes`: What a rank of street comes to, where the town's own is not wanted: for any rank, any of `lamps` (how far apart, as a share of the town's `lamps`), `shops` and `most` (the share of its runs of lots that are shops: `shops` times the town's, no more than `most`), `floors` (the least and the most of its shops and flats), `flats` (the share of its other lots that are flats that tall) and `signals` (1: `control mains` lights its junctions). Such as `{"main": {"floors": [4, 5]}, "plain": {"lamps": 1.5}}`. `treePlaces`: Where its street trees stand, in place of one every `trees`: each `[how far along the road, 1 or -1 for its side]`, and a third number if wanted for what it has done to the paving: 0 nothing, 1 the corner of the next slab lifted by a root, 2 that lip ground down, 3 the slab laid again. The sidewalk opens a well of soil round each, and a tree that is moved takes its well and its damage with it. `houses`: The kinds of building its houses are, by turns: any of `building`'s. Left out: `italianate`, `victorian`, `queenanne`, `edwardian`. `params`: Options given to every house, as `building` takes them: `{"shop": 1, "awning": 1.1}`. `parts`: Changes to the parts of every house, as `building` takes them. `houseColors`: Colours given to every house, as `building` takes `colors`.

Every place a city gives carries data in its `attributes`, for `copy` to bind a setting to and `attributeSet` to reckon with:

| Data | What it is |
| --- | --- |
| `seed` | A whole number of its own, the same for the same city: bind it to a node's `seed` and no two copies are alike. |
| `station` | How far along the road it is, from the road's start. |
| `way` | 1 on the left of the road, -1 on its right. |
| `street` | Where there is more than one street: which piece of street it is on, counted from 0. A street is in pieces from one junction to the next. |
| `length` | On `parking`: how long the space is. On `curbs`: how long the free stretch of curb is. |
| `junction, arms` | On what stands at a junction: which junction it is; and on `junctions`, how many ways in it has. |
| `lot, order` | On `lots`: the lot's own number, from where it is along the road and on which side, and its place in the order the lots are built on. |
| `height` | On `lots` and `sites`: the height the lot is level at. |
| `slope` | On `lots`, `sites` and `parking`: how steeply the road climbs there. |
| `steer` | On `parking`: how a car left there has its front wheels turned, in degrees, for a car's `steer`: toward the curb where it faces down a hill, away from it where it faces up one, and straight on the level. |
| `width, depth` | On `sites`: the size of the house that fits the lot. |
| `wear, root` | On `trees`: what the tree has done to the paving by it (0 nothing, 1 a slab's corner lifted, 2 that lip ground down, 3 the slab laid again), and which way along the road its root runs (1 or -1); and where it has worn the paving, `heading`: the way that root runs, as an angle from +x toward +z, which a `stand` turns its tree to. |

Colours: `grass` #6f8552, `dry` #9a9460, `earth` #7d6a52, `asphalt` #3d3f43, `paving` #b4b0a6, `curbstone` #9d9a92, `line` #e0a92a, `base` #a39d92, `yard` #aaa59b, `stripe` #cccbc6, `tactile` #c9a534.

Besides `geometry` it gives `glass`: The windows of its houses, for an object with low `roughness`. `land`: The land alone. `streets`: The road, its sidewalks and the slab under each lot. `houses`: The houses alone, without their glass. `yards`: The ground of each lot: the paving in front of each house with its driveway, the yard behind it, and the fences between yards. `lots`: The lots as places: each its middle, the way its front looks (`side`) and its width and depth (`lot`), and with `build lots` how the city would build on them (`row`): `buildingRow` then stands the city's own houses from them. `copy` takes them too. `sites`: Where each house stands: the middle of the house, the way its front looks (`side`), and its `width` and `depth` as data. `copy` with `type building` makes one at each. `grid`: The heights of the land as it was left, for `ground`'s `relief`, `drape`'s `heightfield` and `scatter`. `country`: The heights of all of it, the land and the country `around` it: for the `relief` of what a scene stands out there itself, as `cityLights` is. With no `around` it is the land's own heights. `route`: The middle of the road as a curve, at the road's height: of the first piece of street, where there are several. `pieces`: Every piece of street, from one junction or the edge of the land to the next, each the middle of its road as a curve. A place's `street` is its piece's number in this list. `trees`: Places for street trees: each in the soil of its own well in the sidewalk, by the curb. `lamps`: Places for lamps, each turned to the road, and clear of the crowns of the street trees on its side where the trees leave room. Each corner of a crossing has one, which says `corner`; one on a main street says `main` and one on a quiet street `quiet`. `parking`: Places for cars at the curb, each along the road and tilted as it is, in a space of its own `length`: a car no longer than that fits. `curbs`: Each stretch of curb that is free to stand at, as a place at its middle with its `length`: what driveways, hydrants and the approach to a junction leave. `parking` is these, filled. `gardenTrees`: Places for a tree in some back yards, each with a `height` for it. `outskirts`: The roads of the town beyond the land's edge. Its houses are in `houses`, and its lots and trees among the places. `junctions`: The middle of each junction, with how many ways in it has (`arms`). `signs`: With `control stops`, and with `control mains` at the junctions no main street comes to: a place for a stop sign on the right of each way into a junction, facing who drives up. Each carries `kind`: `stop`. `names`: A place for a post with the names of the two streets at a corner of each junction: each carries `text`, the name of the street it is turned along, and `cross`, the other's. `shoplights`: A light for each shop that is open, over the pavement before it: cast down and out from the head of its window, in its trade's colour and strength (a grocery's and a laundromat's white tubes, a cafe's warm bulbs, a bar's dim red), with its `trade`. They are fittings, as a lamp's are: connect them to the `points` of a `light`. A shop that is shut gives none. `signals`: With `control signals`, and with `control mains` at the junctions a main street comes to (`mains`, `ranks`): a place for a traffic signal for each way into a junction, on the right of who drives up, its lights to them and its arm over the road. It stands across the junction from them (`signalSide far`), where one who waits looks; at their own corner where no street carries on across, or with `signalSide near`. The city plants no street tree of its own within 5 of one. Each carries `phase`: 0 for the widest street of its junction, 1 for the street across it. `hydrants`: A place for a fire hydrant by one corner of each junction, its outlet to the road. No car stands by it. `drains`: Places for a storm drain in each gutter where a street runs down to a junction, lying as the road lies. `covers`: A place for a manhole cover in the middle of each junction.

Wired to it from another node, it takes `roadAsphalt`: What the asphalt of its streets is made of: the `pavement` of an `asphalt` node. Without it, `roadAsphalt` names a kind of asphalt. `walkConcrete`: What its sidewalks and curbs are made of: the `pavement` of a `concrete` node. Without it, `walkConcrete` names a kind of concrete. `roadPaint`: What the paint on its roads is like: the `pavement` of a `roadPaint` node. Without it, `roadPaint` names a kind of road paint.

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

## Streets that meet

A city is as many streets as wanted. `routes` is a list of them, each a list of places `[x, z]`, or an object
with its `path` and, where it differs from the rest, its `road`, `walk` and `name`. Two kinds are plans of
streets already: `grid`, blocks on a hill, and `quarter`, a curved avenue with streets across it and ending on it.

    add /geo/town city
    set routes [[[0, 120], [0, -120]], {"path": [[-120, 0], [120, 0]], "name": "MAIN ST", "road": 9}, [[60, 0], [60, 120]]]
    set width 240
    set depth 240

Which streets are main streets and which quiet ones is drawn by lot (`mains`). Where a scene needs a street to
be one thing, it says so: `"rank": "main"` on a street of `routes`, or for a plan's streets
`set ranks [[3, "plain"], ["OAK ST", "main"]]`, each street by its number from 0 or by its name. A house a film
ends at can so be kept on an ordinary street whatever the seed makes of the rest.

What a street is sets everything along it together. A `main` street is a neighbourhood's shopping street: lamps
twice as often, runs of shops under three floors, signals where it crosses (`control mains`). An `arterial`
is taller, three and four floors, with flats between its shops. `downtown` is a shop in every lot under four to
six floors, its lamps closest of all. `plain` is where people live, and `quiet` has lamps down one side only.
Change one street's rank and its buildings, shops, lamps and signals change with it. And what a rank comes to is
the scene's to change, any number of it for any rank:

    set ranks [["OAK ST", "downtown"]]
    set classes {"main": {"floors": [4, 5], "flats": 0.5}, "plain": {"lamps": 1.5}}

`lamps` is how far apart, as a share of the town's; `shops` times the town's `shops`, and no more than
`most`, is the share of its runs of lots that are shops; `floors` the least and the most of its shops and
flats; `flats` the share of its other lots that are flats that tall; `signals` 1 where `control mains`
lights its junctions.

Nothing is said about junctions: wherever two streets cross, or one ends on another, there is one. A junction is
level, and every street comes to it level, at its height; between junctions a street is held to `grade` as one
street is. Streets may be straight or curved and may meet at any angle from about thirty degrees. Each corner of
sidewalk is rounded, with a ramp down to the road and a strip of yellow domes at its foot; each way in has a crossing
(`crossing`: `lines`, `ladder`, `bars`, `none`) and a line to stop at. Paint is a little worn (`worn`).

A street is cut into pieces at its junctions, and `pieces` is their curves. Every place the city gives says which
piece it is on (`street`). Each street sets out its own lots; one given later fills what frontage the earlier
streets leave, so the first streets of the list are the ones fronted by houses where two meet, and a lot beside a
corner of sidewalk is a corner lot.

| Gives | What is at each place |
| --- | --- |
| `junctions` | The middle of a junction, with how many streets meet there (`arms`). |
| `signs` | A stop sign for each way in, on the right of those arriving (`control stops`, or `control mains` where no main street comes to the junction). `copy` a `streetSign` of kind `stop`. |
| `signals` | With `control signals`, or `control mains` at the junctions of a main street: a traffic signal for each way in, facing who drives up by it, on their right. It stands across the junction from them, where one who waits looks (`signalSide far`); on their own corner where no street carries on across, or with `signalSide near`. No street tree of the city's own planting stands within 5 of one, where its crown would hide the lights. Each place carries `phase`: 0 for the widest street of its junction and 1 for the street across it, for signals that go round (`copy` with `where`, and a `trafficSignal` with a `cycle` for each). |
| `names` | Two corners of each junction, with the two streets' names as `text` and `cross`: bind them to a `streetSign` of kind `name`. |
| `shoplights` | A light over the pavement before each shop that is open, in its trade's colour and strength, with its `trade`: fittings for the `points` of a `light`. A shop that is shut gives none. |
| `hydrants`, `drains`, `covers` | A hydrant on one corner, a drain in the gutter where a street arrives, a cover in the middle. |
| `curbs` | Every stretch of curb free for parking, with its `length`. |
| `gardenTrees` | A place for a tree in some back yards (`gardens`), with a `height` for it. |

`around` carries the land on past its edge, falling away and rolling on, so a city seen from the air
lies in country and not on a table: it ends at one distance all round, and far enough (30000) that is the haze
of the horizon. `hills` stands ranges of far hills on it, some kilometres long, with level valleys between. `outskirts` carries the town on too: every street that runs
off the land runs on, with lots along it that thin out the further they are, and a tree behind some. They are lots as the land's are, so the houses on them are the same houses. Open ground comes up to the side of a lot or the back of a sidewalk in a bank
of grass where the step is a low one, and stands as a wall where it is a tall one.

A neighbourhood is not all of a piece, nor all at random. With `families` most houses of one side of a block are
of one kind, as a builder put them up. `shops` and `flats` are the share of corner lots that are a shop with
flats over it or a taller block of flats; `vacant` leaves a lot empty here and there. A lot says these of itself
(`kind`, `floors`, `params`), and a `buildingRow` builds what its lots say. `grid` and `quarter` have some of
each as they come; a single street has none unless it is set.

## Houses from lots

The city generates lots, and a building asset consumes them: that is the way to write a neighbourhood.

    add /geo/town city
    set kind grid
    set build lots
    add /geo/row buildingRow
    set realism fine
    connect /geo/town/lots /geo/row/points

Draw the city's `geometry`, and the row's `geometry`, `glass` and `ground`. `realism` is set on the row, on
the trees, on the cars: on each asset for itself, and nothing hands it down. A city that is not told `build lots`
still stands its own houses, so a scene written before this is the same scene.

## Cars in the free curb

A street works out where a car may stand: the curb, less the way up to each junction, each driveway and the room
about a hydrant. What is left is `curbs`, each stretch with its `length`. `parking` is the spaces that fit in
those stretches, each with its own `length` (3.2, 4.6, 5.2 or 5.9), kept with the chance `cars`. A car is then
chosen to fit its space: an `attributeRandom` choice with `sizes` and `within` draws only from the kinds no
longer than the space.

    add /geo/spaces attributeRandom
    set attributes [{"name": "kind", "type": "choice", "choices": ["microcar", "hatchback", "sedan", "pickup"], "sizes": [3.2, 4.7, 5.25, 5.95], "within": "length"}]
    connect /geo/town/parking /geo/spaces/points
    add /geo/cars copy
    set instances on
    set type car
    set bind {"kind": "kind"}
    connect /geo/spaces/points /geo/cars/points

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
