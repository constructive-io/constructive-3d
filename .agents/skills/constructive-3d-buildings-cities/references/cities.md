# A city on a hill: `city`

`use @constructive-3d/cities`. Pictures, every number and how it is worked out:
[docs/cities](https://github.com/constructive-io/constructive-3d/blob/main/docs/cities/README.md). Street furniture: [docs/streets](https://github.com/constructive-io/constructive-3d/blob/main/docs/streets/README.md).

Land with a slope and hills of its own, a road graded over it with a sidewalk each side, level lots along the road
and a house on every lot. Centred on the origin, the low side toward +z. Kinds: `switchback` (long runs joined by
hairpin bends), `crescent` (one curve across the slope), `climb` (straight up a steep hill).

- `seed` changes the hills and the houses; `houses` names the kinds of building; `params`, `parts`, `paint` and
  `floors` go to every house.
- `set route [[x, z], …]` is a road of your own in place of the kind's plan.
- `crown` is how much a road falls from its middle to each curb, as a share of half its width (0.018 unless set;
  0 is flat across; up to 0.05). It flattens toward each junction. Parked cars and the lines of `pieces` follow it.
- `cars`, `trees`, `lamps` set how much stands along the street; `gap` the space between houses. `neat` (1 to 0)
  is how neatly the cars are parked: at 0 a little off the line, askew and unevenly apart, as people park. Each
  `parking` place says `steer`, how its wheels were left on a hill.
- `road` is what is driven on (6.4: two lanes). `parking` (`both`, `left`, `right`, `none`) says which sides are
  parked on, and the street is `park` (2.3) wider from curb to curb for each: 11 with both, 8.7 with one, 6.4 with
  none. So parked cars never take the lanes, and a street without them is not left too wide.

## Places, and what stands at them

`city` gives `land`, `streets`, `houses`, `yards`, and points: `lots` and `sites` (one per house, with `seed`,
`height`, `slope`, `width`, `depth`), `trees`, `lamps`, `parking`. The city lays the ground and says where; what stands there is its own asset.
Street trees are a `stand` (a few different trees; each place keeps its own when another is moved), each in the well of soil the
sidewalk opens for it; `treePlaces` on the city moves them, and the well goes with the tree. `set planting strip` (with a wider `walk`, 3.5 or so) gives one bed of
soil along the curb, broken at driveways, in place of wells. A third number in a `treePlaces` entry says what the
tree has done to the paving: 0 nothing, 1 a corner lifted, 2 that lip ground down, 3 the slab laid again. Lamps
and cars are one thing stood at each place with `copy`:

```constructive-3d
use @constructive-3d/plants
use @constructive-3d/streets

add /geo/trees stand
set kind oak
set props {"height": 7.5, "spread": 5.5, "thickness": 0.14, "bend": 0.02, "rootReach": 3}
connect /geo/hill/trees /geo/trees/points
add geo
name trees
connect /geo/trees/geometry /obj/trees/geometry

add /geo/lamp streetLamp
add /geo/lamps copy
set orient horizontal
set instances on
connect /geo/hill/lamps /geo/lamps/points
connect /geo/lamp/geometry /geo/lamps/geometry
add /geo/lampFittings copy
set orient horizontal
connect /geo/hill/lamps /geo/lampFittings/points
connect /geo/lamp/fittings /geo/lampFittings/geometry
add light
name lights
connect /geo/lampFittings/points /obj/lights/points
```

The light of a lamp is the lamp's own (`fittings`): a pool cast down from under its hood and a little all round,
of the strength its lantern has. Do not put a hand-made spot at each lamp in its place: a narrow one leaves the
road between lamps black, and a `light point` at the lantern lights the leaves of the tree over it and the tree
glows bright green. The nearest lamps are real lights; beyond them the ground is lit from a map of the whole
town's lamps, worked out once, so a far lamp has its pool under it too.

The city keeps each lamp clear of the crowns of the street trees on its side, and gives each corner of a crossing
a lamp of its own (its point says `corner`), so a crossing is the brightest place in a street.

With `set build lots` the city stands no houses and a `buildingRow` on its `lots` stands the same ones (see the
cities catalogue); give the row `set realism fine` of its own, or its windows have no rooms behind them.

## Stamped from data

To choose each house from data, write attributes on the points (`attributeRandom`, `attributeSet`, or a program)
and let `copy` make a `building` afresh at each: `set type building`, `set bind {"seed": "seed", "kind": "kind",
"width": "width", "depth": "depth"}`, `set instances on`, points from `/geo/hill/sites`. Then draw the city's
`land`, `streets` and `yards` and the copy's `geometry` and `glass`. A bound attribute with few values
(`"expression": "@seed % 6 + 1"`) keeps a whole city to a handful of stored houses.
[Copying with point data](https://github.com/constructive-io/constructive-3d/blob/main/.agents/skills/constructive-3d-procedural-assets/references/stamping.md) has every form of `bind` and what a point carries.

For a road of your own, `set route [[x, z], …]`. For another node's houses, connect `lots` to a `buildingRow`
with `set ground lots`, which lays each lot to meet the sidewalk on the slope.

## A street's ends, and a grid of streets

`set cross 6` ends the street in a cross street at each end: this street's half of it, level, with the sidewalk
turned round the corner, a crosswalk and a line to stop at. Nothing else about the city moves. Two cities set end to
end, each with the same `cross`, make one whole cross street between them; streets side by side, their lots back to
back (`set land none`, each `position`ed two lot depths and a road apart), make a neighbourhood. The cross street is
as wide as the lots are deep each side, so side-by-side streets' cross streets meet into one.

With `cross`, the last lot of each side at each end is a corner lot: its point carries `corner` (1: the left side
of the house, seen from the street, is to the cross street; 2: the right), and a row or the city's own houses give
that house a window at each floor along that side. A house takes the same as a setting: `set params {"corner": 1}`.

## Streets that meet: a network

The way to write a neighbourhood now. `set routes [...]` takes as many streets as wanted, each a list of `[x, z]`
or `{"path": [...], "name": "MAIN ST", "road": 9, "walk": 3}`; the kinds `grid` (blocks on a hill) and `quarter`
(a curved avenue, a street across it, one ending on it, one joining them) are plans already. Junctions are not
written: wherever two streets cross, or one ends within a metre or so of another, there is one, level, with rounded
corners, curb ramps with yellow domes, a crossing over each way in (`crossing lines|ladder|bars|none`) and a stop
line. Streets may curve and may meet at any angle from about thirty degrees; two junctions closer than a street's
width are refused with a message that says so. Do not write San Francisco into the node: a plan is a list of paths.

Places it gives besides the old ones: `junctions` (`arms`), `signs` (stop signs, `control stops`), `signals`
(`control signals`; each stands across its junction from the way in it faces, or with `signalSide near` on that
way's own corner; the city's own street trees keep 5 clear of them), `names` (`text`, `cross`: bind to a `streetSign` of kind `name`), `hydrants`, `drains`,
`covers`, `curbs` (free curb, each with `length`), `gardenTrees` (`height`), and `pieces`, the curve of every piece
of street. Every place says which piece it is on (`street`).

Houses: always `set build lots` and a `buildingRow` on `/geo/<city>/lots`, with `set realism fine` on the row
itself. A lot may say its own `kind`, `floors` and `params`, and the row builds what it says: the city writes these
for corner shops (`shops`), corner flats (`flats`) and one kind for most of a side of a block (`families`);
`vacant` leaves lots empty. A program may write them too. A city not told `build lots` still stands its own houses.

`districts` (0 to 24) makes the town several neighbourhoods, each round a middle of its own with a wandering
boundary: a kind of house most of it is built in, more or fewer corner shops and flats (some are districts of
flats), and a tone its paint is of. Each lot then says its `district` (an attribute) and a `tint`, which
`buildingRow` multiplies that house's colours by; each side of a block has a little tone of its own within it.
The houses themselves are the same ones: a tint draws no new geometry.

Cars: `parking` is spaces packed into the free curb, each with a `length`. Choose a car that fits with
`attributeRandom`: a choice with `sizes` (one per choice) and `"within": "length"` draws only from kinds no longer
than the space. Never put a car on a place of your own beside a driveway: take the city's.

Ask for the cars the vehicle skill says to (`constructive-3d-people-and-vehicles`, `references/in-a-street.md`):
`set props {"shape": "sculpted", "glass": "clear", "realism": "fine"}`, the same `shape` and `glass` in every
level's props, and draw the copy's `glass` output as an object of its own. Without `shape sculpted` the smaller
kinds are the old flat-faced bodies, and without the glass every windscreen is a black panel: beside finished houses
both show at once. Do not bind `steer` in a town: each steer angle is then another car to build for every kind and
colour, and a town of 1,100 cars that built in half a minute takes more than a quarter of an hour.

Land: `around` (4000 on the plans) carries the land past its edge into country; draw nothing under it. For a picture
from the air set it to 30000, so the land ends in the haze of the horizon and not at an edge, and give it far `hills`
(300 or so): do not hide an edge with more haze. `outskirts`
(340 on the plans) carries the town on along every street that leaves the land, as lots like the land's own (each says `outskirt`), so the row builds the same houses there and any of them can be flown down to: an aerial needs both. `worn`
fades the paint. Old single-street scenes are unchanged but for `parking`, which now leaves driveways, hydrants and
the way up to a junction clear.

A few hundred fine houses are several gigabytes: the command line gives itself the room, a test should not build
them (`build: 'lots'`, or `set detail mass`).

## Big scenes: what is made, and measuring it

- `render` makes a building, a parked car or a garden tree in full only when the camera is near enough to show it
  so (`near` on the city and the row; `levels` on a `copy`). Everything else is its plainer level.
- `render --report` writes `report.json` beside the pictures: time, bytes sent, draw calls, triangles, geometry
  made when wanted, and memory, for each picture. Use it before and after a change to a big scene.
- A film sends only the objects that changed since the frame before, so keep what moves (the camera, a car) in
  objects of its own and the town in others.
- The houses beyond the land's edge (`outskirts`) have windows drawn on their walls by the renderer, some lit
  after dark. They are in the city's `outskirts` output and need no wiring.
- A big city's land and streets go to `render` as squares of ground, each made when it is drawn (128 m squares
  where the mesh is dense, 1 km squares for the country far out). The `land` and `streets` outputs are still whole.
- A thing with no plainer making of its own gets far levels from `plainer` on a `copy` level, a size in metres
  (`{"distance": 300, "plainer": 0.25}`): the same thing in fewer triangles, never a stand-in and never `null`. The
  templates' cars use it at 140, 300 and 700 m. Cars were the most triangles in a picture from the air.
- `render --show-levels` colours each level of detail (green full, then yellow, orange, red); `mirrors` in the
  report is how often a picture redrew the street for window glass (it should be 1).
- Generating a city takes about 13 ms a lot at any size (10,000 lots: about two and a half minutes).

**Saying what a street is.** `mains` draws by lot which streets are main (lamps twice as often) and which quiet
(lamps down one side). Where a scene needs a particular street to be one thing, such as the ordinary street a film
ends on, say it: `set ranks [[3, "plain"], ["OAK ST", "main"]]`, each street by its number among the streets (from
0) or its name, or `"rank": "quiet"` on a street of `routes`. The ranks are `main`, `plain` and `quiet`; a street
that is said keeps its rank whatever the seed.

**Shops along main streets.** A main street is also where the shops are. Where the town has `shops`, lots along a
main street become shops with flats over them in runs of about 30 m (`SHOP_RUN`), twice the `shops` share of its
frontage, and not at corners only. Other streets keep shops at their corners. With no main street (`mains 0` and
no `ranks`) a town is as it was.

**Signals on main streets only.** `set control mains` gives traffic signals at the junctions a main street comes
to and stop signs at the rest, in the same `signals` and `signs` outputs. With no main street it is `control stops`.

**Shopfronts after dark.** The renderer lights a show window for the street and not for a household: glass at
least 2 m wide and 1.2 m high (`SHOW_WIDE`, `SHOW_HIGH`, each way from its middle) is lit four times in five of an
evening (`SHOW_LIT`), half of those all night, whiter and stronger than a room, with nothing hanging in it. Which
are lit goes by where the window stands, so it is the same near and far. A main street with shops is so the
brightest frontage in a town; nothing is set in the scene for it.

**What a shop sells.** Each shop a city gives has a `trade` and a `sign` in its lot's `params`, drawn for its own
lot: cafes, groceries and places to eat most often, then a laundromat, a bookstore, a bar, a shop that does not
say, and now and then one that is shut. The `storefront` part draws it: the trade's name on the sign band, its
awning (striped, plain or none), its paint, a board hung out from the pier, and slats down over a shut shop
(`storefrontTrades` in `packages/buildings/src/parts.ts`). Not yet: the name lit after dark, and what is seen
inside by trade; a show window is lit as any show window is.

**A shop after dark.** A storefront's glass says what trade is behind it: each corner of its panes carries 20 and the
trade's number in the glass mesh's `finishes` (the buildings' `glassRooms`; a part says it with `room` on its mesh).
The window shader (`packages/threejs/src/window-glass.ts`: `c3dWinTradeOf`, `c3dWinTradeLamp`, `c3dWinTradeOpen`)
lights every pane of a shop alike in its trade's light, keeps its hours (a cafe and a bookstore shut before a
restaurant; a grocery, a laundromat and a bar stay open into the small hours; shut, one lamp is left on) and draws
what is in it along the street, so one pane takes up where the last left off: a counter and a board, shelves of
packets or of books, two rows of machines with round doors, bottles behind a bar, tables or tiles on the floor. The
name over the door is lit from within: finish `lit` (16) on its letters where the band is dark, `panel` (17) on the
band where it is pale, and nothing where the shop is shut. A wall's shader shines them after dark
(`surface-detail.ts`: `LIT_FINISH`, `LIT_SHINES`, `LIT_PANEL`). Not yet: the light a shop throws on the pavement
(`window-spill.ts`) and the far wall of windows (`lattice`) do not know the trade.

**A shop's light on its pavement.** The city gives `shoplights`: for each shop that is open, a light fitting over
the front of its lot, cast down and out, in its trade's colour and strength, with its `trade`. Connect it to the
`points` of a `light` (`add light`, `connect /geo/city/shoplights /obj/<name>/points`), as a lamp's fittings are. A
shop that is shut gives none. At street level this is what makes a row of shops a lit stretch of pavement; from the
air it is not yet enough to pick the main street out.

**What a street is.** A street's rank (`ranks`, `"rank"` in `routes`, or the lot drawn by `mains`) is one property
that everything along the street answers to: `main`, `plain`, `quiet`, `arterial`, `downtown`. What each comes to is
`STREET_CLASSES` in `packages/cities/src/city.ts` (`lamps`, `shops`, `most`, `floors`, `flats`, `signals`), and a
scene changes any number of it for any rank with `set classes {"main": {"floors": [4, 5]}}`. Lamps, shop runs, the
floors of shops and flats, the flats between shops and `control mains` signals all read it. Not yet read by it:
parked cars, moving traffic, people, street furniture. (A lot says which stretch of a street it is on, between two
junctions, not which street: `attributes.street` is the stretch.) A town of many trades and heights makes more
different buildings: a row makes up to `rowMost` (192) at each level.
