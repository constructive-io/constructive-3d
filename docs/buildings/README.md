# Buildings: the catalogue

Everything `@constructive-3d/buildings` makes: 9 kinds of building, their paints, and the 19 parts they are built
from. Each is a node in a scene, and everything about it is an option.

This page is written by the package from its own data (`buildingCatalog()`), so it lists what the code holds:
`node packages/buildings/scripts/catalog.mts` writes it again, and `--render` makes the pictures. What each
number means, and the rules themselves, are in the specification under [Buildings](../SPEC.md#buildings).

- [Kinds](#kinds): [`italianate`](#italianate), [`victorian`](#victorian), [`queenanne`](#queenanne), [`edwardian`](#edwardian), [`georgian`](#georgian), [`modern`](#modern), [`contemporary`](#contemporary), [`warehouse`](#warehouse), [`tower`](#tower)
- [Paints](#paints)
- [Rows](#rows): a different building on every lot
- [Parts](#parts): [`c3d::window`](#c3dwindow), [`c3d::door`](#c3ddoor), [`c3d::roof`](#c3droof), [`c3d::siding`](#c3dsiding), [`c3d::cornice`](#c3dcornice), [`c3d::frieze`](#c3dfrieze), [`c3d::bracket`](#c3dbracket), [`c3d::wallPanel`](#c3dwallPanel), [`c3d::fence`](#c3dfence), [`c3d::deck`](#c3ddeck), [`c3d::stairs`](#c3dstairs), [`c3d::balustrade`](#c3dbalustrade), [`c3d::portico`](#c3dportico), [`c3d::column`](#c3dcolumn), [`c3d::shingles`](#c3dshingles), [`c3d::pediment`](#c3dpediment), [`c3d::turret`](#c3dturret), [`c3d::chimney`](#c3dchimney), [`c3d::storefront`](#c3dstorefront)
- [What every building takes](#what-every-building-takes)
- [How heavy each kind is](#how-heavy-each-kind-is)

## Kinds

A kind is a set of rules with its numbers as ranges. The seed picks within the ranges, between the rules that have
alternatives, and a paint. Anything the seed picks can be set instead.

    add /geo/house building
    set kind queenanne
    set seed 7
    set paint "teal"
    set params {"turret": 1}

### `italianate`

![seed 1, seed 2, seed 3, blocks up the corners and brackets in pairs, a board up the corners and single brackets](../gallery/catalog/buildings/kind-italianate.jpg)

Left to right:

1. seed 1
2. seed 2
3. seed 3
4. blocks up the corners and brackets in pairs: `seed 4`, `params {"quoins":1,"pairs":1}`
5. a board up the corners and single brackets: `seed 5`, `params {"quoins":0,"pairs":0}`

San Francisco, the 1870s. A flat false front under a deep cornice on scrolled brackets; a slanted bay the full height, its tall windows arched with slim columns between them; an arched window with a hood and a keystone over the door; a porch on fluted columns; a long flight of steps; boarded walls.

Its lot is 7.4 to 8.2 wide and 14 to 18 deep, with 2 floors above the ground floor; `width`, `depth` and `floors` set them.

| `params` | The seed picks | What it changes |
| --- | --- | --- |
| `rear` | 0 to 4 | What is built on at the back. Below 1, flats: a service wing with a landing and steps in the court beside it. Below 2, an enclosed porch under a lean-to roof. Below 3, a kitchen built out over part of the width, with the back door in the recess. From 3, a deck with steps down along the wall. |
| `hand` | 0 to 1 | Below 0.5, the wing, the steps and the downpipe at the back are on the other side. |
| `tail` | 3.6 to 4.8 | How much of the depth of the lot the wing at the back takes; a kitchen or a porch takes less, and a deck less again. |
| `wing` | 0.5 to 0.62 | The width of the wing or the kitchen at the back, as a share of the house. |
| `flip` | 0 to 1 | Below 0.5, the door is on one side of the front and the bay on the other; from 0.5, the other way round. A builder's pair of houses are each other's mirror. |
| `stack` | 0 to 3 | What became of the chimneys. Below 0.7 the parlour's stands as built; below 1.3 it has a metal cap over its flues; below 2.2 it was cut down and capped; above that it is gone. Below 0.9 the kitchen's still stands; above, a metal flue took its place. |
| `light` | 0 to 1 | What lights the stair. From 0.35, a skylight; from 0.7 it is the old kind, a small glazed roof of two slopes. |
| `reroof` | 0 to 1 | What a flat roof is covered with, oldest to newest. Below 0.3, stones in tar, patched and stained; below 0.6, rolls with a mineral face; below 0.85, a grey sheet; above that a white one under a new cap. |
| `ridge` | on or off | From 0.55, in the kinds with a square front, the front hides a roof of two slopes: a long low ridge runs back behind the cornice, and the back of the house is that roof's end. |
| `roofdeck` | 0 to 1 | From 0.6, a hatch onto the roof; from 0.84, a small house over the head of the stair and a railed deck. |
| `solar` | 0 to 1 | From 0.7, rows of panels at the front of a flat roof, if the roof is not an old one. |
| `dish` | 0 to 1 | From 0.78, a dish on a pole at the back of a flat roof. |
| `unit` | 0 to 1 | From 0.72, the outside box of a heater on a flat roof, if the roof is not an old one. |
| `escape` | 0 to 1 | A fire escape on the front, an iron platform at each floor over the door and ladders between: from 0.9, on Edwardian flats of three floors or more. Most rows have none. (A house has its back stairs for a second way out.) |
| `screen` | 0 to 1 | From 0.62, a deck at the back has a screen of boards on the neighbour's side. |
| `tier` | 0 | From 0.4, in flats, every upper floor has a door at the back, a landing, and stairs down to the landing below. |
| `base` | 2.4 to 2.8 | The height of the ground floor. |
| `storey` | 3.7 to 4 | The height of each floor above the ground floor. |
| `bay` | 3.3 to 3.6 | The width of the bay. |
| `out` | 0.7 to 0.85 | How far the bay stands out from the wall. |
| `cant` | 0.8 to 0.9 | How much narrower the bay's front is at each end than its foot: the slant of its sides. |
| `crown` | 1.3 to 1.5 | The height of the cornice across the top. |
| `edge` | 0.36 | The width of the board up each corner. |
| `quoins` | on or off | From 0.5, blocks up the corners in place of a panelled board. |
| `pairs` | on or off | From 0.5, the cornice's brackets in pairs. |
| `balusters` | on or off | From 0.5, a rail on balusters each side of the steps; below it, plain walls. |
| `garage` | on or off | From 0.5, a garage door under the bay; below it, a small window. |
| `corner` | 0 | A house at a street corner has a side to the cross street, with a window at each floor along it: 1, its left side; 2, its right. 0: a wall on each lot line, as in a row. |

**Paints** (`paint`): `teal`, `sage`, `terracotta`, `cream`, `dove`, `lavender`, `olive`, `butter`, `sky`, `plum`, `midnight`, `rose`.

**Colours** (`colors`): `Glass`, `Tile`, `Lead`, `Tin`, `Footing`, `Paving`, `Cell`, `Brick`, `Step`, `Side`, `Shingle`, `Wall`, `Trim`, `Accent`, `Accent2`, `Sash`, `Gold`, `Door`, `Base`.

**Parts** (`parts`): `Rear` a [`c3d::siding`](#c3dsiding), `Side` a [`c3d::siding`](#c3dsiding), `BackWindow` a [`c3d::window`](#c3dwindow), `SunWindow` a [`c3d::window`](#c3dwindow), `BackDoor` a [`c3d::door`](#c3ddoor), `GlazedDoors` a [`c3d::door`](#c3ddoor), `CourtDeck` a [`c3d::deck`](#c3ddeck), `StepDeck` a [`c3d::deck`](#c3ddeck), `DeckRight` a [`c3d::deck`](#c3ddeck), `TierDeck` a [`c3d::deck`](#c3ddeck), `TierStair` a [`c3d::stairs`](#c3dstairs), `TierStairTwo` a [`c3d::stairs`](#c3dstairs), `TierStairThree` a [`c3d::stairs`](#c3dstairs), `DeckLeft` a [`c3d::deck`](#c3ddeck), `DeckRightScreen` a [`c3d::deck`](#c3ddeck), `DeckLeftScreen` a [`c3d::deck`](#c3ddeck), `WingRoof` a [`c3d::roof`](#c3droof), `LowGable` a [`c3d::roof`](#c3droof), `LowHip` a [`c3d::roof`](#c3droof), `LowEnd` a [`c3d::pediment`](#c3dpediment), `SunRoof` a [`c3d::roof`](#c3droof), `Wall` a [`c3d::siding`](#c3dsiding), `Base` a [`c3d::siding`](#c3dsiding), `Panel` a [`c3d::wallPanel`](#c3dwallPanel), `Stairs` a [`c3d::stairs`](#c3dstairs), `Garage` a [`c3d::door`](#c3ddoor), `Cellar` a [`c3d::window`](#c3dwindow), `GravelL` a [`c3d::roof`](#c3droof), `MineralL` a [`c3d::roof`](#c3droof), `MembraneL` a [`c3d::roof`](#c3droof), `WhiteL` a [`c3d::roof`](#c3droof), `GravelR` a [`c3d::roof`](#c3droof), `MineralR` a [`c3d::roof`](#c3droof), `MembraneR` a [`c3d::roof`](#c3droof), `WhiteR` a [`c3d::roof`](#c3droof), `Chimney` a [`c3d::chimney`](#c3dchimney), `CappedChimney` a [`c3d::chimney`](#c3dchimney), `SmallChimney` a [`c3d::chimney`](#c3dchimney), `Stub` a [`c3d::chimney`](#c3dchimney), `Vent` a [`c3d::chimney`](#c3dchimney), `Flue` a [`c3d::chimney`](#c3dchimney), `Mushroom` a [`c3d::chimney`](#c3dchimney), `Iron` a [`c3d::deck`](#c3ddeck), `IronLow` a [`c3d::deck`](#c3ddeck), `Dish` a [`c3d::chimney`](#c3dchimney), `Unit` a [`c3d::chimney`](#c3dchimney), `Cowl` a [`c3d::chimney`](#c3dchimney), `Lantern` a [`c3d::roof`](#c3droof), `PentRoof` a [`c3d::roof`](#c3droof), `TerraceRail` a [`c3d::balustrade`](#c3dbalustrade), `Window` a [`c3d::window`](#c3dwindow), `BayWindow` a [`c3d::window`](#c3dwindow), `BayHead` a [`c3d::frieze`](#c3dfrieze), `Cornice` a [`c3d::cornice`](#c3dcornice), `Portico` a [`c3d::portico`](#c3dportico), `Door` a [`c3d::door`](#c3ddoor).

### `victorian`

![seed 1, seed 2, seed 3, a small gable over the bay, none](../gallery/catalog/buildings/kind-victorian.jpg)

Left to right:

1. seed 1
2. seed 2
3. seed 3
4. a small gable over the bay: `seed 4`, `params {"gablet":1}`
5. none: `seed 5`, `params {"gablet":0}`

San Francisco, the 1880s: the Stick house. A square bay the full height with upright boards at its corners; panels with sunbursts under the windows and a band of discs over them; a porch on square posts with a row of spindles and a balustrade on top; a bracketed cornice that follows the bay.

Its lot is 7.4 to 8.4 wide and 14 to 18 deep, with 2 floors above the ground floor; `width`, `depth` and `floors` set them.

| `params` | The seed picks | What it changes |
| --- | --- | --- |
| `rear` | 0 to 4 | What is built on at the back. Below 1, flats: a service wing with a landing and steps in the court beside it. Below 2, an enclosed porch under a lean-to roof. Below 3, a kitchen built out over part of the width, with the back door in the recess. From 3, a deck with steps down along the wall. |
| `hand` | 0 to 1 | Below 0.5, the wing, the steps and the downpipe at the back are on the other side. |
| `tail` | 3.6 to 4.8 | How much of the depth of the lot the wing at the back takes; a kitchen or a porch takes less, and a deck less again. |
| `wing` | 0.5 to 0.62 | The width of the wing or the kitchen at the back, as a share of the house. |
| `flip` | 0 to 1 | Below 0.5, the door is on one side of the front and the bay on the other; from 0.5, the other way round. A builder's pair of houses are each other's mirror. |
| `stack` | 0 to 3 | What became of the chimneys. Below 0.7 the parlour's stands as built; below 1.3 it has a metal cap over its flues; below 2.2 it was cut down and capped; above that it is gone. Below 0.9 the kitchen's still stands; above, a metal flue took its place. |
| `light` | 0 to 1 | What lights the stair. From 0.35, a skylight; from 0.7 it is the old kind, a small glazed roof of two slopes. |
| `reroof` | 0 to 1 | What a flat roof is covered with, oldest to newest. Below 0.3, stones in tar, patched and stained; below 0.6, rolls with a mineral face; below 0.85, a grey sheet; above that a white one under a new cap. |
| `ridge` | on or off | From 0.55, in the kinds with a square front, the front hides a roof of two slopes: a long low ridge runs back behind the cornice, and the back of the house is that roof's end. |
| `roofdeck` | 0 to 1 | From 0.6, a hatch onto the roof; from 0.84, a small house over the head of the stair and a railed deck. |
| `solar` | 0 to 1 | From 0.7, rows of panels at the front of a flat roof, if the roof is not an old one. |
| `dish` | 0 to 1 | From 0.78, a dish on a pole at the back of a flat roof. |
| `unit` | 0 to 1 | From 0.72, the outside box of a heater on a flat roof, if the roof is not an old one. |
| `escape` | 0 to 1 | A fire escape on the front, an iron platform at each floor over the door and ladders between: from 0.9, on Edwardian flats of three floors or more. Most rows have none. (A house has its back stairs for a second way out.) |
| `screen` | 0 to 1 | From 0.62, a deck at the back has a screen of boards on the neighbour's side. |
| `tier` | 0 | From 0.4, in flats, every upper floor has a door at the back, a landing, and stairs down to the landing below. |
| `base` | 2.5 to 2.9 | The height of the ground floor. |
| `storey` | 3.5 to 3.9 | The height of each floor above the ground floor. |
| `bay` | 2.7 to 3 | The width of the bay. |
| `out` | 0.55 to 0.7 | How far the bay stands out from the wall. |
| `crown` | 1.1 to 1.25 | The height of the cornice across the top. |
| `gablet` | on or off | From 0.5, a small gable with a sunburst standing over the bay. |
| `balusters` | on or off | From 0.5, a rail on balusters each side of the steps; below it, plain walls. |
| `garage` | on or off | From 0.5, a garage door under the bay; below it, a small window. |
| `corner` | 0 | A house at a street corner has a side to the cross street, with a window at each floor along it: 1, its left side; 2, its right. 0: a wall on each lot line, as in a row. |

**Paints** (`paint`): `teal`, `sage`, `terracotta`, `cream`, `dove`, `lavender`, `olive`, `butter`, `sky`, `plum`, `midnight`, `rose`.

**Colours** (`colors`): `Glass`, `Tile`, `Lead`, `Tin`, `Footing`, `Paving`, `Cell`, `Brick`, `Step`, `Side`, `Shingle`, `Wall`, `Trim`, `Accent`, `Accent2`, `Sash`, `Gold`, `Door`, `Base`.

**Parts** (`parts`): `Rear` a [`c3d::siding`](#c3dsiding), `Side` a [`c3d::siding`](#c3dsiding), `BackWindow` a [`c3d::window`](#c3dwindow), `SunWindow` a [`c3d::window`](#c3dwindow), `BackDoor` a [`c3d::door`](#c3ddoor), `GlazedDoors` a [`c3d::door`](#c3ddoor), `CourtDeck` a [`c3d::deck`](#c3ddeck), `StepDeck` a [`c3d::deck`](#c3ddeck), `DeckRight` a [`c3d::deck`](#c3ddeck), `TierDeck` a [`c3d::deck`](#c3ddeck), `TierStair` a [`c3d::stairs`](#c3dstairs), `TierStairTwo` a [`c3d::stairs`](#c3dstairs), `TierStairThree` a [`c3d::stairs`](#c3dstairs), `DeckLeft` a [`c3d::deck`](#c3ddeck), `DeckRightScreen` a [`c3d::deck`](#c3ddeck), `DeckLeftScreen` a [`c3d::deck`](#c3ddeck), `WingRoof` a [`c3d::roof`](#c3droof), `LowGable` a [`c3d::roof`](#c3droof), `LowHip` a [`c3d::roof`](#c3droof), `LowEnd` a [`c3d::pediment`](#c3dpediment), `SunRoof` a [`c3d::roof`](#c3droof), `Wall` a [`c3d::siding`](#c3dsiding), `Base` a [`c3d::siding`](#c3dsiding), `Panel` a [`c3d::wallPanel`](#c3dwallPanel), `Stairs` a [`c3d::stairs`](#c3dstairs), `Garage` a [`c3d::door`](#c3ddoor), `Cellar` a [`c3d::window`](#c3dwindow), `GravelL` a [`c3d::roof`](#c3droof), `MineralL` a [`c3d::roof`](#c3droof), `MembraneL` a [`c3d::roof`](#c3droof), `WhiteL` a [`c3d::roof`](#c3droof), `GravelR` a [`c3d::roof`](#c3droof), `MineralR` a [`c3d::roof`](#c3droof), `MembraneR` a [`c3d::roof`](#c3droof), `WhiteR` a [`c3d::roof`](#c3droof), `Chimney` a [`c3d::chimney`](#c3dchimney), `CappedChimney` a [`c3d::chimney`](#c3dchimney), `SmallChimney` a [`c3d::chimney`](#c3dchimney), `Stub` a [`c3d::chimney`](#c3dchimney), `Vent` a [`c3d::chimney`](#c3dchimney), `Flue` a [`c3d::chimney`](#c3dchimney), `Mushroom` a [`c3d::chimney`](#c3dchimney), `Iron` a [`c3d::deck`](#c3ddeck), `IronLow` a [`c3d::deck`](#c3ddeck), `Dish` a [`c3d::chimney`](#c3dchimney), `Unit` a [`c3d::chimney`](#c3dchimney), `Cowl` a [`c3d::chimney`](#c3dchimney), `Lantern` a [`c3d::roof`](#c3droof), `PentRoof` a [`c3d::roof`](#c3droof), `TerraceRail` a [`c3d::balustrade`](#c3dbalustrade), `Window` a [`c3d::window`](#c3dwindow), `BayWindow` a [`c3d::window`](#c3dwindow), `BayHead` a [`c3d::frieze`](#c3dfrieze), `Cornice` a [`c3d::cornice`](#c3dcornice), `Gablet` a [`c3d::pediment`](#c3dpediment), `Portico` a [`c3d::portico`](#c3dportico), `Door` a [`c3d::door`](#c3ddoor).

### `queenanne`

![seed 1, seed 2, seed 3, a turret, a truss in the gable and a dormer](../gallery/catalog/buildings/kind-queenanne.jpg)

Left to right:

1. seed 1
2. seed 2
3. seed 3
4. a turret: `seed 4`, `params {"turret":1}`
5. a truss in the gable and a dormer: `seed 5`, `params {"turret":0,"truss":1,"dormers":1}`

San Francisco, the 1890s. A gable to the street, its field in fish-scale shingles under a sunburst, with boards along the slopes and a finial; a slanted bay under it; a band of shingles between the floors; an arched porch on round columns with a balustrade on top.

Its lot is 7.6 to 8.6 wide and 14 to 18 deep, with 2 floors above the ground floor; `width`, `depth` and `floors` set them.

| `params` | The seed picks | What it changes |
| --- | --- | --- |
| `rear` | 0 to 4 | What is built on at the back. Below 1, flats: a service wing with a landing and steps in the court beside it. Below 2, an enclosed porch under a lean-to roof. Below 3, a kitchen built out over part of the width, with the back door in the recess. From 3, a deck with steps down along the wall. |
| `hand` | 0 to 1 | Below 0.5, the wing, the steps and the downpipe at the back are on the other side. |
| `tail` | 3.6 to 4.8 | How much of the depth of the lot the wing at the back takes; a kitchen or a porch takes less, and a deck less again. |
| `wing` | 0.5 to 0.62 | The width of the wing or the kitchen at the back, as a share of the house. |
| `flip` | 0 to 1 | Below 0.5, the door is on one side of the front and the bay on the other; from 0.5, the other way round. A builder's pair of houses are each other's mirror. |
| `stack` | 0 to 3 | What became of the chimneys. Below 0.7 the parlour's stands as built; below 1.3 it has a metal cap over its flues; below 2.2 it was cut down and capped; above that it is gone. Below 0.9 the kitchen's still stands; above, a metal flue took its place. |
| `light` | 0 to 1 | What lights the stair. From 0.35, a skylight; from 0.7 it is the old kind, a small glazed roof of two slopes. |
| `reroof` | 0 to 1 | What a flat roof is covered with, oldest to newest. Below 0.3, stones in tar, patched and stained; below 0.6, rolls with a mineral face; below 0.85, a grey sheet; above that a white one under a new cap. |
| `ridge` | on or off | From 0.55, in the kinds with a square front, the front hides a roof of two slopes: a long low ridge runs back behind the cornice, and the back of the house is that roof's end. |
| `roofdeck` | 0 to 1 | From 0.6, a hatch onto the roof; from 0.84, a small house over the head of the stair and a railed deck. |
| `solar` | 0 to 1 | From 0.7, rows of panels at the front of a flat roof, if the roof is not an old one. |
| `dish` | 0 to 1 | From 0.78, a dish on a pole at the back of a flat roof. |
| `unit` | 0 to 1 | From 0.72, the outside box of a heater on a flat roof, if the roof is not an old one. |
| `escape` | 0 to 1 | A fire escape on the front, an iron platform at each floor over the door and ladders between: from 0.9, on Edwardian flats of three floors or more. Most rows have none. (A house has its back stairs for a second way out.) |
| `screen` | 0 to 1 | From 0.62, a deck at the back has a screen of boards on the neighbour's side. |
| `tier` | 0 | From 0.4, in flats, every upper floor has a door at the back, a landing, and stairs down to the landing below. |
| `base` | 2.5 to 2.8 | The height of the ground floor. |
| `storey` | 3.3 to 3.6 | The height of each floor above the ground floor. |
| `bay` | 3.3 to 3.6 | The width of the bay. |
| `out` | 0.65 to 0.8 | How far the bay stands out from the wall. |
| `cant` | 0.8 to 0.9 | How much narrower the bay's front is at each end than its foot: the slant of its sides. |
| `crown` | 0.5 | The height of the band under the gable. |
| `pitch` | 40 to 46 | The slope of the roof and the gable, in degrees. |
| `sunburst` | 0.3 to 0.5 | The share of the gable's height, from the top, that the sunburst fills. |
| `turret` | on or off | From 0.5, a round turret at the corner by the door. |
| `truss` | on or off | From 0.5, a truss across the gable's peak. |
| `balusters` | on or off | From 0.5, a rail on balusters each side of the steps; below it, plain walls. |
| `garage` | on or off | From 0.5, a garage door under the bay; below it, a small window. |
| `dormers` | 0 to 0.75 | How many dormers on each slope of the roof. |
| `cross` | 0 to 1 | From 0.62, a cross gable: a smaller roof running out of one slope over a wall of its own, with a valley each side. |
| `corner` | 0 | A house at a street corner has a side to the cross street, with a window at each floor along it: 1, its left side; 2, its right. 0: a wall on each lot line, as in a row. |

**Paints** (`paint`): `teal`, `sage`, `terracotta`, `cream`, `dove`, `lavender`, `olive`, `butter`, `sky`, `plum`, `midnight`, `rose`.

**Colours** (`colors`): `Glass`, `Tile`, `Lead`, `Tin`, `Footing`, `Paving`, `Cell`, `Brick`, `Step`, `Side`, `Shingle`, `Wall`, `Trim`, `Accent`, `Accent2`, `Sash`, `Gold`, `Door`, `Base`.

**Parts** (`parts`): `Rear` a [`c3d::siding`](#c3dsiding), `Side` a [`c3d::siding`](#c3dsiding), `BackWindow` a [`c3d::window`](#c3dwindow), `SunWindow` a [`c3d::window`](#c3dwindow), `BackDoor` a [`c3d::door`](#c3ddoor), `GlazedDoors` a [`c3d::door`](#c3ddoor), `CourtDeck` a [`c3d::deck`](#c3ddeck), `StepDeck` a [`c3d::deck`](#c3ddeck), `DeckRight` a [`c3d::deck`](#c3ddeck), `TierDeck` a [`c3d::deck`](#c3ddeck), `TierStair` a [`c3d::stairs`](#c3dstairs), `TierStairTwo` a [`c3d::stairs`](#c3dstairs), `TierStairThree` a [`c3d::stairs`](#c3dstairs), `DeckLeft` a [`c3d::deck`](#c3ddeck), `DeckRightScreen` a [`c3d::deck`](#c3ddeck), `DeckLeftScreen` a [`c3d::deck`](#c3ddeck), `WingRoof` a [`c3d::roof`](#c3droof), `LowGable` a [`c3d::roof`](#c3droof), `LowHip` a [`c3d::roof`](#c3droof), `LowEnd` a [`c3d::pediment`](#c3dpediment), `SunRoof` a [`c3d::roof`](#c3droof), `Wall` a [`c3d::siding`](#c3dsiding), `Base` a [`c3d::siding`](#c3dsiding), `Panel` a [`c3d::wallPanel`](#c3dwallPanel), `Stairs` a [`c3d::stairs`](#c3dstairs), `Garage` a [`c3d::door`](#c3ddoor), `Cellar` a [`c3d::window`](#c3dwindow), `GravelL` a [`c3d::roof`](#c3droof), `MineralL` a [`c3d::roof`](#c3droof), `MembraneL` a [`c3d::roof`](#c3droof), `WhiteL` a [`c3d::roof`](#c3droof), `GravelR` a [`c3d::roof`](#c3droof), `MineralR` a [`c3d::roof`](#c3droof), `MembraneR` a [`c3d::roof`](#c3droof), `WhiteR` a [`c3d::roof`](#c3droof), `Chimney` a [`c3d::chimney`](#c3dchimney), `CappedChimney` a [`c3d::chimney`](#c3dchimney), `SmallChimney` a [`c3d::chimney`](#c3dchimney), `Stub` a [`c3d::chimney`](#c3dchimney), `Vent` a [`c3d::chimney`](#c3dchimney), `Flue` a [`c3d::chimney`](#c3dchimney), `Mushroom` a [`c3d::chimney`](#c3dchimney), `Iron` a [`c3d::deck`](#c3ddeck), `IronLow` a [`c3d::deck`](#c3ddeck), `Dish` a [`c3d::chimney`](#c3dchimney), `Unit` a [`c3d::chimney`](#c3dchimney), `Cowl` a [`c3d::chimney`](#c3dchimney), `Lantern` a [`c3d::roof`](#c3droof), `PentRoof` a [`c3d::roof`](#c3droof), `TerraceRail` a [`c3d::balustrade`](#c3dbalustrade), `Window` a [`c3d::window`](#c3dwindow), `BayWindow` a [`c3d::window`](#c3dwindow), `BayHead` a [`c3d::frieze`](#c3dfrieze), `Eave` a [`c3d::frieze`](#c3dfrieze), `Shingles` a [`c3d::shingles`](#c3dshingles), `BackGable` a [`c3d::pediment`](#c3dpediment), `Gable` a [`c3d::pediment`](#c3dpediment), `Turret` a [`c3d::turret`](#c3dturret), `Portico` a [`c3d::portico`](#c3dportico), `Door` a [`c3d::door`](#c3ddoor), `Roof` a [`c3d::roof`](#c3droof), `CrossRoof` a [`c3d::roof`](#c3droof).

### `edwardian`

![seed 1, seed 2, seed 3, garlands in the cornice, a shop with an awning](../gallery/catalog/buildings/kind-edwardian.jpg)

Left to right:

1. seed 1
2. seed 2
3. seed 3
4. garlands in the cornice: `seed 4`, `params {"garlands":1}`
5. a shop with an awning: `seed 5`, `params {"shop":1,"awning":1.2}`

San Francisco after 1906: a flat classical front in two or three colours, of two or three floors. A slanted bay over the garage with two windows on its face and panels under them; the door set back behind two round columns up two steps; a band of small blocks over the ground floor; a deep cornice straight across.

Its lot is 7.6 to 8.8 wide and 14 to 18 deep, with 2 to 3 floors above the ground floor; `width`, `depth` and `floors` set them.

| `params` | The seed picks | What it changes |
| --- | --- | --- |
| `rear` | 0 to 4 | What is built on at the back. Below 1, flats: a service wing with a landing and steps in the court beside it. Below 2, an enclosed porch under a lean-to roof. Below 3, a kitchen built out over part of the width, with the back door in the recess. From 3, a deck with steps down along the wall. |
| `hand` | 0 to 1 | Below 0.5, the wing, the steps and the downpipe at the back are on the other side. |
| `tail` | 3.6 to 4.8 | How much of the depth of the lot the wing at the back takes; a kitchen or a porch takes less, and a deck less again. |
| `wing` | 0.5 to 0.62 | The width of the wing or the kitchen at the back, as a share of the house. |
| `flip` | 0 to 1 | Below 0.5, the door is on one side of the front and the bay on the other; from 0.5, the other way round. A builder's pair of houses are each other's mirror. |
| `stack` | 0 to 3 | What became of the chimneys. Below 0.7 the parlour's stands as built; below 1.3 it has a metal cap over its flues; below 2.2 it was cut down and capped; above that it is gone. Below 0.9 the kitchen's still stands; above, a metal flue took its place. |
| `light` | 0 to 1 | What lights the stair. From 0.35, a skylight; from 0.7 it is the old kind, a small glazed roof of two slopes. |
| `reroof` | 0 to 1 | What a flat roof is covered with, oldest to newest. Below 0.3, stones in tar, patched and stained; below 0.6, rolls with a mineral face; below 0.85, a grey sheet; above that a white one under a new cap. |
| `ridge` | on or off | From 0.55, in the kinds with a square front, the front hides a roof of two slopes: a long low ridge runs back behind the cornice, and the back of the house is that roof's end. |
| `roofdeck` | 0 to 1 | From 0.6, a hatch onto the roof; from 0.84, a small house over the head of the stair and a railed deck. |
| `solar` | 0 to 1 | From 0.7, rows of panels at the front of a flat roof, if the roof is not an old one. |
| `dish` | 0 to 1 | From 0.78, a dish on a pole at the back of a flat roof. |
| `unit` | 0 to 1 | From 0.72, the outside box of a heater on a flat roof, if the roof is not an old one. |
| `escape` | 0 to 1 | A fire escape on the front, an iron platform at each floor over the door and ladders between: from 0.9, on Edwardian flats of three floors or more. Most rows have none. (A house has its back stairs for a second way out.) |
| `screen` | 0 to 1 | From 0.62, a deck at the back has a screen of boards on the neighbour's side. |
| `tier` | 0 to 1 | From 0.4, in flats, every upper floor has a door at the back, a landing, and stairs down to the landing below. |
| `base` | 2.9 to 3.2 | The height of the ground floor. |
| `storey` | 3.2 to 3.5 | The height of each floor above the ground floor. |
| `wide` | 3.9 to 4.3 | The width of the bay. |
| `out` | 0.6 to 0.75 | How far the bay stands out from the wall. |
| `cut` | 0.55 to 0.7 | How much narrower the bay's front is at each end than its foot: the slant of its sides. |
| `crown` | 1 to 1.15 | The height of the cornice across the top. |
| `garlands` | on or off | From 0.5, garlands in the cornice's frieze on scrolled brackets set wide, in place of plain blocks set close. |
| `garage` | 0 to 1.3 | What the ground floor under the bay became. Below 0.5 it is the raised basement still, a small door and a short window; to 0.95 a garage with one wide door; above that an early garage, a pair of doors under a deep beam. |
| `entry` | on or off | From 0.55 the porch is gone: two doors side by side deep in the wall, a light over them, under a plain hood. |
| `shop` | off | From 0.5, a shop front under the bay in place of either, with the flats' own door beside it. |
| `awning` | 0 | How far the shop's awning reaches out; 0 is none. |
| `trade` | 0 | What the shop sells: 0 does not say, 1 a cafe, 2 a grocery, 3 a restaurant, 4 a laundromat, 5 a bookstore, 6 a bar, 7 one that is shut, its shutter down. |
| `sign` | 0 to 96 | Which of its trade's names is over the door. |
| `corner` | 0 | A house at a street corner has a side to the cross street, with a window at each floor along it: 1, its left side; 2, its right. 0: a wall on each lot line, as in a row. |

**Paints** (`paint`): `ivory`, `fog`, `sand`, `slate`, `mint`, `brick`, `white`.

**Colours** (`colors`): `Glass`, `Tile`, `Lead`, `Tin`, `Footing`, `Paving`, `Cell`, `Brick`, `Step`, `Side`, `Shingle`, `Wall`, `Trim`, `Accent`, `Accent2`, `Sash`, `Gold`, `Door`, `Base`.

**Parts** (`parts`): `Rear` a [`c3d::siding`](#c3dsiding), `Side` a [`c3d::siding`](#c3dsiding), `BackWindow` a [`c3d::window`](#c3dwindow), `SunWindow` a [`c3d::window`](#c3dwindow), `BackDoor` a [`c3d::door`](#c3ddoor), `GlazedDoors` a [`c3d::door`](#c3ddoor), `CourtDeck` a [`c3d::deck`](#c3ddeck), `StepDeck` a [`c3d::deck`](#c3ddeck), `DeckRight` a [`c3d::deck`](#c3ddeck), `TierDeck` a [`c3d::deck`](#c3ddeck), `TierStair` a [`c3d::stairs`](#c3dstairs), `TierStairTwo` a [`c3d::stairs`](#c3dstairs), `TierStairThree` a [`c3d::stairs`](#c3dstairs), `DeckLeft` a [`c3d::deck`](#c3ddeck), `DeckRightScreen` a [`c3d::deck`](#c3ddeck), `DeckLeftScreen` a [`c3d::deck`](#c3ddeck), `WingRoof` a [`c3d::roof`](#c3droof), `LowGable` a [`c3d::roof`](#c3droof), `LowHip` a [`c3d::roof`](#c3droof), `LowEnd` a [`c3d::pediment`](#c3dpediment), `SunRoof` a [`c3d::roof`](#c3droof), `GravelL` a [`c3d::roof`](#c3droof), `MineralL` a [`c3d::roof`](#c3droof), `MembraneL` a [`c3d::roof`](#c3droof), `WhiteL` a [`c3d::roof`](#c3droof), `GravelR` a [`c3d::roof`](#c3droof), `MineralR` a [`c3d::roof`](#c3droof), `MembraneR` a [`c3d::roof`](#c3droof), `WhiteR` a [`c3d::roof`](#c3droof), `Chimney` a [`c3d::chimney`](#c3dchimney), `CappedChimney` a [`c3d::chimney`](#c3dchimney), `SmallChimney` a [`c3d::chimney`](#c3dchimney), `Stub` a [`c3d::chimney`](#c3dchimney), `Vent` a [`c3d::chimney`](#c3dchimney), `Flue` a [`c3d::chimney`](#c3dchimney), `Mushroom` a [`c3d::chimney`](#c3dchimney), `Iron` a [`c3d::deck`](#c3ddeck), `IronLow` a [`c3d::deck`](#c3ddeck), `Dish` a [`c3d::chimney`](#c3dchimney), `Unit` a [`c3d::chimney`](#c3dchimney), `Cowl` a [`c3d::chimney`](#c3dchimney), `Lantern` a [`c3d::roof`](#c3droof), `PentRoof` a [`c3d::roof`](#c3droof), `TerraceRail` a [`c3d::balustrade`](#c3dbalustrade), `Wall` a [`c3d::siding`](#c3dsiding), `Base` a [`c3d::siding`](#c3dsiding), `Window` a [`c3d::window`](#c3dwindow), `BayWindow` a [`c3d::window`](#c3dwindow), `Panel` a [`c3d::wallPanel`](#c3dwallPanel), `Band` a [`c3d::frieze`](#c3dfrieze), `BayHead` a [`c3d::frieze`](#c3dfrieze), `Cornice` a [`c3d::cornice`](#c3dcornice), `Garlands` a [`c3d::cornice`](#c3dcornice), `Portico` a [`c3d::portico`](#c3dportico), `Steps` a [`c3d::stairs`](#c3dstairs), `Door` a [`c3d::door`](#c3ddoor), `Garage` a [`c3d::door`](#c3ddoor), `OldGarage` a [`c3d::door`](#c3ddoor), `Service` a [`c3d::door`](#c3ddoor), `Cellar` a [`c3d::window`](#c3dwindow), `DeepDoor` a [`c3d::door`](#c3ddoor), `Shop` a [`c3d::storefront`](#c3dstorefront).

### `georgian`

![seed 1, seed 2, seed 3, no dormers](../gallery/catalog/buildings/kind-georgian.jpg)

Left to right:

1. seed 1
2. seed 2
3. seed 3
4. no dormers: `seed 4`, `params {"dormers":0}`

A brick house: brick in courses, even bays of twelve-paned windows with shutters, the door in the middle up three steps under a porch with a gable, stone blocks up the corners, a band between the floors, a cornice, a hipped roof with a chimney at each end.

Its lot is 11.5 to 13.5 wide and 9 to 11 deep, with 1 to 2 floors above the ground floor; `width`, `depth` and `floors` set them.

| `params` | The seed picks | What it changes |
| --- | --- | --- |
| `base` | 3.5 to 3.8 | The height of the ground floor. |
| `storey` | 3.2 to 3.5 | The height of each floor above the ground floor. |
| `bay` | 2.2 to 2.4 | The width one window takes; the front holds as many as fit, always an odd number. |
| `crown` | 0.3 to 0.4 | The height of the cornice under the eaves. |
| `dormers` | 2 | How many dormers on each long slope of the roof. |

**Paints** (`paint`): `bottle`, `navy`, `oxblood`, `buff`.

**Colours** (`colors`): `Brick`, `Mortar`, `Stone`, `Trim`, `Shutter`, `Door`, `Glass`, `Tile`.

**Parts** (`parts`): `Brick` a [`c3d::siding`](#c3dsiding), `Shutter` a [`c3d::siding`](#c3dsiding), `Window` a [`c3d::window`](#c3dwindow), `Door` a [`c3d::door`](#c3ddoor), `Portico` a [`c3d::portico`](#c3dportico), `Steps` a [`c3d::stairs`](#c3dstairs), `Cornice` a [`c3d::cornice`](#c3dcornice), `Chimney` a [`c3d::chimney`](#c3dchimney), `Roof` a [`c3d::roof`](#c3droof).

### `modern`

![seed 1, seed 2, seed 3](../gallery/catalog/buildings/kind-modern.jpg)

Left to right:

1. seed 1
2. seed 2
3. seed 3

A rendered box that stands out over the ground floor, glazed from floor to ceiling; beside it a boarded wall set back with a balcony and a glass rail at every floor; a glass room under a flat slab on the roof.

Its lot is 9.5 to 12 wide and 11 to 15 deep, with 1 to 2 floors above the ground floor; `width`, `depth` and `floors` set them.

| `params` | The seed picks | What it changes |
| --- | --- | --- |
| `base` | 2.9 to 3.1 | The height of the ground floor. |
| `storey` | 3.1 to 3.3 | The height of each floor above the ground floor. |
| `pane` | 1.2 to 1.5 | The width of one pane of the glazing; a wall holds as many as fit. |
| `out` | 0.9 to 1.3 | How far the box stands out over the ground floor. |

**Paints** (`paint`): `white`, `charcoal`, `putty`, `ink`.

**Colours** (`colors`): `Render`, `Clad`, `Frame`, `Slab`, `Soffit`, `Door`, `Garage`, `Glass`, `Deck`.

**Parts** (`parts`): `Clad` a [`c3d::siding`](#c3dsiding), `Pane` a [`c3d::window`](#c3dwindow), `Door` a [`c3d::door`](#c3ddoor), `Garage` a [`c3d::door`](#c3ddoor), `Roof` a [`c3d::roof`](#c3droof).

### `contemporary`

![seed 1, seed 2, the fins level](../gallery/catalog/buildings/kind-contemporary.jpg)

Left to right:

1. seed 1
2. seed 2
3. the fins level: `seed 3`, `params {"rake":0}`

A block of flats built since 2000, not even on purpose: boarded walls; two glazed bays in dark frames, of different heights, with a band at every floor that reaches past the bay; a pale fin taller than the wall; a stair tower between two fins; a few windows unevenly placed; a smaller box on the roof; a concrete ground floor with the garage and a slatted fence.

Its lot is 19 to 23 wide and 18 to 24 deep, with 2 to 3 floors above the ground floor; `width`, `depth` and `floors` set them.

| `params` | The seed picks | What it changes |
| --- | --- | --- |
| `base` | 3.3 to 3.7 | The height of the ground floor. |
| `storey` | 3.15 to 3.35 | The height of each floor above the ground floor. |
| `top` | 0.6 to 0.75 | The height of wall above the top floor. |
| `low` | 2.5 to 2.9 | The width of the lower glazed bay. |
| `high` | 2.6 to 3 | The width of the taller glazed bay. |
| `out` | 0.85 to 1.05 | How far the two bays stand out. |
| `fin` | 0.5 to 0.65 | The width of the fin. |
| `band` | 0.42 to 0.5 | The height of the band at each floor of a bay. |
| `tower` | 2.5 to 2.9 | The width of the stair tower. |
| `rake` | 0.55 | How much lower the top of each fin is at its outer edge than at the wall; 0 is level. |
| `deck` | off | From 0.5, the back has a deck at the first floor, with a glazed door onto it and steps down to the yard. |

**Paints** (`paint`): `graphite`, `sand`, `steel`.

**Colours** (`colors`): `Boards`, `PaleBoards`, `Dark`, `Band`, `Fin`, `Concrete`, `Recess`, `Slat`, `Frame`, `Door`, `Garage`, `Glass`, `Deck`.

**Parts** (`parts`): `Boards` a [`c3d::siding`](#c3dsiding), `PaleBoards` a [`c3d::siding`](#c3dsiding), `Slats` a [`c3d::siding`](#c3dsiding), `BayWindow` a [`c3d::window`](#c3dwindow), `Window` a [`c3d::window`](#c3dwindow), `Slot` a [`c3d::window`](#c3dwindow), `Door` a [`c3d::door`](#c3ddoor), `Garage` a [`c3d::door`](#c3ddoor), `Roof` a [`c3d::roof`](#c3droof), `BackDeck` a [`c3d::deck`](#c3ddeck), `BackDoor` a [`c3d::door`](#c3ddoor).

### `warehouse`

![seed 1, seed 2, seed 3](../gallery/catalog/buildings/kind-warehouse.jpg)

Left to right:

1. seed 1
2. seed 2
3. seed 3

A brick warehouse of about 1910: brick in courses, piers between the bays, wide arched windows of small panes with stone sills, a loading door under a canopy, corbels under a stone coping, a raised middle to the parapet.

Its lot is 15 to 21 wide and 16 to 24 deep, with 1 to 3 floors above the ground floor; `width`, `depth` and `floors` set them.

| `params` | The seed picks | What it changes |
| --- | --- | --- |
| `base` | 4.4 to 5 | The height of the ground floor. |
| `storey` | 3.9 to 4.4 | The height of each floor above the ground floor. |
| `bay` | 3.6 to 4.2 | The width of one bay, pier to pier; a wall holds as many as fit. |
| `pier` | 0.5 to 0.6 | The width of a pier. |

**Paints** (`paint`): `red`, `tan`, `buff`, `dark`.

**Colours** (`colors`): `Brick`, `PierBrick`, `Mortar`, `Stone`, `Frame`, `Dock`, `Canopy`, `Glass`, `Deck`.

**Parts** (`parts`): `Brick` a [`c3d::siding`](#c3dsiding), `Corbels` a [`c3d::cornice`](#c3dcornice), `Window` a [`c3d::window`](#c3dwindow), `Dock` a [`c3d::door`](#c3ddoor), `Roof` a [`c3d::roof`](#c3droof).

### `tower`

![seed 1, seed 2, seed 3](../gallery/catalog/buildings/kind-tower.jpg)

Left to right:

1. seed 1
2. seed 2
3. seed 3

An office tower of the 1920s: a stone base with tall arched openings, piers running unbroken past dark panels and glass, solid corners, three setbacks, a crown and a mast.

Its lot is 20 to 26 wide and 20 to 26 deep, with 18 to 30 floors above the ground floor; `width`, `depth` and `floors` set them.

| `params` | The seed picks | What it changes |
| --- | --- | --- |
| `base` | 6 to 7 | The height of the ground floor; the base is this and three floors. |
| `storey` | 3.6 to 3.9 | The height of each floor above the ground floor. |
| `bay` | 1.8 to 2.1 | The width of one bay between piers. |
| `inset` | 1.6 to 2.4 | How far each setback steps in on every side. |

**Paints** (`paint`): `limestone`, `sandstone`, `verdigris`, `granite`.

**Colours** (`colors`): `Stone`, `Spandrel`, `Glass`, `Deck`, `Mast`, `Frame`.

**Parts** (`parts`): `Deck` a [`c3d::roof`](#c3droof), `Opening` a [`c3d::window`](#c3dwindow).

## Paints

A paint is a set of colours that go together, by name. The seed picks one; `paint` names one; `colors` changes one
colour of it. A part's colour names one of them with `@`, as in `"@Trim"`.

### `italianate`, `victorian`, `queenanne`

![The paints of italianate, victorian, queenanne](../gallery/catalog/buildings/paints-painted.svg)

![teal, sage, terracotta, cream, dove, lavender](../gallery/catalog/buildings/paints-painted-1.jpg)

Left to right:

1. teal: `seed 2`, `paint "teal"`
2. sage: `seed 2`, `paint "sage"`
3. terracotta: `seed 2`, `paint "terracotta"`
4. cream: `seed 2`, `paint "cream"`
5. dove: `seed 2`, `paint "dove"`
6. lavender: `seed 2`, `paint "lavender"`

![olive, butter, sky, plum, midnight, rose](../gallery/catalog/buildings/paints-painted-2.jpg)

Left to right:

1. olive: `seed 2`, `paint "olive"`
2. butter: `seed 2`, `paint "butter"`
3. sky: `seed 2`, `paint "sky"`
4. plum: `seed 2`, `paint "plum"`
5. midnight: `seed 2`, `paint "midnight"`
6. rose: `seed 2`, `paint "rose"`

### `edwardian`

![The paints of edwardian](../gallery/catalog/buildings/paints-edwardian.svg)

![ivory, fog, sand, slate, mint, brick, white](../gallery/catalog/buildings/paints-edwardian.jpg)

Left to right:

1. ivory: `seed 2`, `paint "ivory"`
2. fog: `seed 2`, `paint "fog"`
3. sand: `seed 2`, `paint "sand"`
4. slate: `seed 2`, `paint "slate"`
5. mint: `seed 2`, `paint "mint"`
6. brick: `seed 2`, `paint "brick"`
7. white: `seed 2`, `paint "white"`

### `georgian`

![The paints of georgian](../gallery/catalog/buildings/paints-georgian.svg)

![bottle, navy, oxblood, buff](../gallery/catalog/buildings/paints-georgian.jpg)

Left to right:

1. bottle: `seed 2`, `paint "bottle"`
2. navy: `seed 2`, `paint "navy"`
3. oxblood: `seed 2`, `paint "oxblood"`
4. buff: `seed 2`, `paint "buff"`

### `modern`

![The paints of modern](../gallery/catalog/buildings/paints-modern.svg)

![white, charcoal, putty, ink](../gallery/catalog/buildings/paints-modern.jpg)

Left to right:

1. white: `seed 2`, `paint "white"`
2. charcoal: `seed 2`, `paint "charcoal"`
3. putty: `seed 2`, `paint "putty"`
4. ink: `seed 2`, `paint "ink"`

### `contemporary`

![The paints of contemporary](../gallery/catalog/buildings/paints-contemporary.svg)

![graphite, sand, steel](../gallery/catalog/buildings/paints-contemporary.jpg)

Left to right:

1. graphite: `seed 2`, `paint "graphite"`
2. sand: `seed 2`, `paint "sand"`
3. steel: `seed 2`, `paint "steel"`

### `warehouse`

![The paints of warehouse](../gallery/catalog/buildings/paints-warehouse.svg)

![red, tan, buff, dark](../gallery/catalog/buildings/paints-warehouse.jpg)

Left to right:

1. red: `seed 2`, `paint "red"`
2. tan: `seed 2`, `paint "tan"`
3. buff: `seed 2`, `paint "buff"`
4. dark: `seed 2`, `paint "dark"`

### `tower`

![The paints of tower](../gallery/catalog/buildings/paints-tower.svg)

![limestone, sandstone, verdigris, granite](../gallery/catalog/buildings/paints-tower.jpg)

Left to right:

1. limestone: `seed 2`, `paint "limestone"`
2. sandstone: `seed 2`, `paint "sandstone"`
3. verdigris: `seed 2`, `paint "verdigris"`
4. granite: `seed 2`, `paint "granite"`

## Rows

`buildingRow` stands a building on every lot, each lot's front to its street and no two neighbours alike. It makes a few
different buildings (`variety`), each a kind and a seed of its own, and draws each at every lot it is given to: a
street of two hundred houses stores eight.

    add /geo/row buildingRow
    set count 7
    set seed 4
    add geo
    name row
    connect /geo/row/geometry /obj/row/geometry
    add geo
    name glass
    roughness 0.08
    connect /geo/row/glass /obj/glass/geometry

![as it comes: the painted houses of San Francisco](../gallery/catalog/buildings/row.jpg)

As it comes: the painted houses of San Francisco: `count 7`, `seed 4`.

![one kind, eight different houses of it](../gallery/catalog/buildings/row-edwardian.jpg)

One kind, eight different houses of it: `kinds ["edwardian"]`, `count 7`, `seed 2`.

![a street of shops: a shop front and an awning under every bay, the flats over it](../gallery/catalog/buildings/row-shops.jpg)

A street of shops: a shop front and an awning under every bay, the flats over it: `kinds ["edwardian"]`, `count 7`, `seed 5`, `params {"shop":1,"awning":1.1}`.

![a terrace: wider lots, shallow houses](../gallery/catalog/buildings/row-georgian.jpg)

A terrace: wider lots, shallow houses: `kinds ["georgian"]`, `count 5`, `lot 12.5`, `depth 10`, `variety 5`.

![wide lots and two kinds by turns](../gallery/catalog/buildings/row-modern.jpg)

Wide lots and two kinds by turns: `kinds ["modern","edwardian"]`, `count 6`, `lot 10.5`, `depth 13`.

![a street of warehouses](../gallery/catalog/buildings/row-warehouse.jpg)

A street of warehouses: `kinds ["warehouse"]`, `count 4`, `lot 18`, `depth 20`, `variety 4`.

![the lots laid out: paving, driveways, gardens, yards and fences](../gallery/catalog/buildings/row-lots.jpg)

The lots laid out: paving, driveways, gardens, yards and fences: `count 6`, `seed 4`, `ground "lots"`, `yard 8`, `detail "full"`.

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `points` |  | The lots, wired in or written: each a place, or an object with a `position`, `side` (the way its front looks, +z left out), `lot` (its width and depth) and `slope` (how much the street rises in a metre along the lot's front, toward its right as you face it). A lot may say what is built on it: a `kind` of building, its `floors` and `params` of its own, as a corner shop does; a kind the row is made of is one of the row's own houses of that kind. A city gives them as `lots`. Left out: a row of `count` lots along x, their fronts on the x axis, looking toward +z. |
| `kinds` | `italianate`, `victorian`, `queenanne`, `edwardian` | The kinds of building in the row, taken by turns as the different buildings are made. |
| `count` | 6 | Without `points`: how many lots there are, side by side along x. |
| `lot` | 8 | The width of each lot, where a point does not give its own. |
| `depth` | 14 | How deep each building is, front wall to back. A shallow lot leaves less. |
| `yard` | 0 | Without `points`: how deep the open ground behind each building is. A point's lot has what its own depth leaves. |
| `gap` | 0 | The slot left between two neighbours. None, as a rule: the houses of a row stand wall to wall. |
| `setback` | -1 | How far the front wall stands back from the front of the lot, for the steps. -1: as far as the longest steps of the row reach, so that no step is on the sidewalk. |
| `variety` | 8 | How many different buildings are made. Each is drawn on every lot it is given to, and no two neighbours are the same one. |
| `run` | 3 | The most lots in a row that one builder built: houses to one plan, some as mirrored pairs. 1: every house to a plan of its own. |
| `histories` | 3 | How many lives a house of one plan can have had since: each its own paint and its own back. 1: houses of a plan are all alike. |
| `near` | 120 | With `detail lod`: from here, a group of buildings is drawn as flat panels. Nearer, each is itself: in full to two fifths of the way here, and from there in fewer triangles, with what is too small to see from so far left out. |
| `far` | 420 | With `detail lod`: from here, as plain boxes. |
| `cell` | 64 | With `detail lod`: buildings are grouped by squares of ground this wide, and each group changes its level by its own distance. |
| `porchLights` | 0.45 | How many of the houses leave a light on over the front door of an evening, from 0, none, to 1, all. About a fifth as many have one over the garage. They are in `lantern`, for a scene to make glow, and `fittings` says what light each is. |
| `seed` | 1 | Another row: other buildings, in another order. |
| `detail` | `lod` | `lod`, `full`, `panels`, `mass`. With `lod` every building has its three levels and each group of them shows the one for its distance. |
| `surfaces` | `mesh` | `mesh`, `image`, as a building takes it. |
| `ground` | `none` | `none`, `lots`. With `lots` the row gives the ground of every lot as `ground`, and where its garages are as `drives`. |
| `params`, `parts`, `colors`, `paint`, `floors` |  | Given to every building of the row, as `building` takes them. |

The buildings stand in one line: with `setback -1` their front walls are as far back from the front of the lots as
the longest steps among them reach. From `near` a group of them is drawn as flat panels and from `far` as boxes;
the groups are squares of ground `cell` wide, so the houses at the far end of a long street are light while the
near ones are whole.

Lots can say how they are to be built on: where what gives the `points` carries `row` (a city's `lots` do, with `build lots`),
those settings are the row's, whatever its own. And lots that are numbered (`order` in a point's `attributes`)
are built on in that order, whatever order they come in, so a lot keeps its house.

With `ground lots` a row lays out its lots, as `ground`: connect it to an object of its own. In front of each
house is paving from the lot's front to the wall, with a slab scored across for each garage and, on some lots, a bed
at the wall's foot; where the wall stands well back, most have a garden out to the lot's line instead, behind a kerb or
a low wall, that leaves the steps, the driveway and the way to a door clear. Behind is a paved place at the back wall and then what the owner made of the rest: grass, more
paving, gravel, a path of slabs, a bed along the back. A fence stands on each line between two yards and along the
back, from where both neighbours have left off building; each fence has its own height and its own wood, since a
fence belongs to its line and not to a house. Where a point has a `slope` the paving in front is level at the wall
and leans to meet the sidewalk at the lot's line, and steps have a footing down to it. `drives` gives a place at
the front of the lot for each garage, with its `width`: a street drops its curb there.

People leave lights on outside. `porchLights` of the houses have one over the front door, lit from dusk: a small
lantern on the wall, warm as a rule, no two quite as strong; and about a fifth as many have a whiter one over the
garage. Which house has what is its own, by its place in the row. The lanterns are `lantern`, for a scene to
make glow, and `fittings` says what light each is, thrown down from under a shade, for a `light` to take as its
`points`:

    add geo
    name porchLanterns
    emission 1.5 1.2 0.8 1
    connect /geo/row/lantern /obj/porchLanterns/geometry
    add light
    name porchLights
    connect /geo/row/fittings /obj/porchLights/points

## Blocks

`cityBlocks` stands a building on every outline in `lots`, as map data has them: each a footprint, or an object
with a `footprint` and what is known of the building: its `height` or its `floors`, and `base`, how high its
ground is. Every wall of every outline
is dressed as a wall of its kind, and a courtyard is left open.

![A town from outlines at dusk: houses, blocks and towers, some windows lit](../gallery/catalog/buildings/blocks.jpg)

    add /geo/town cityBlocks
    set lots [{"footprint": [[0, 0], [24, 0], [24, 22], [0, 22]], "height": 62}, {"footprint": [[30, 0], [37, 0], [37, 14], [30, 14]], "floors": 3}, [[44, 0], [70, 2], [66, 24], [44, 22]]]
    add geo
    name town
    connect /geo/town/geometry /obj/town/geometry
    add geo
    name glass
    roughness 0.08
    connect /geo/town/glass /obj/glass/geometry

A building of `tall` floors or more is one of `towers` (`modern`, `contemporary`); a lower one on an
outline the size of a house is one of `houses` (`italianate`, `victorian`, `queenanne`, `edwardian`); the rest are one of `kinds`
(`warehouse`, `contemporary`, `georgian`), whose walls repeat along any length. Each list can be any kinds of building. An
outline can name its own `kind` and `seed`.

| Setting | As it comes | What it is |
| --- | --- | --- |
| `floors` | 3 | How many floors a building has whose outline gives neither `floors` nor `height`. |
| `storey` | 3.3 | The height of a floor, to reckon how many floors an outline with a `height` has and so whether it is tall. Its building is then given the floors that bring it nearest that height, whatever the floors of its kind are. |
| `tall` | 7 | A building of this many floors or more is one of `towers`, and a lower one is one of `kinds` or of `houses`. |
| `house` | 10 | A lower building whose outline is no more than this across its shorter way, and no more than two and a half times this across its longer, is one of `houses`: a kind that is one house, and does not repeat along a long wall. 0: none are. |
| `base` | 0 | How high the ground is under a building whose outline does not give its own `base`: the building stands on it. |
| `near` | 120 | With `detail auto` or `lod`: from this far away, a building is flat panels. |
| `far` | 420 | With `detail auto` or `lod`: from this far away, a plain box. |
| `seed` | 1 | Another town on the same outlines: other kinds, and other buildings of each. |
| `detail` | `panels` | `panels`: every building as flat panels, light enough for a town. `full`: every part. `mass`: plain boxes. `auto`: whichever of the three suits how far each building is from `eye`, and only that one is made. `lod`: all three, for a renderer to change between. |
| `eye` | `[0, 0, 0]` | With `detail auto`: where the buildings are seen from. A setting or an input. |
| `fronts` | `all` | Which walls are fronts, as on `building`. |
| `params`, `parts`, `colors`, `paint` |  | Given to every building, as `building` takes them. |

A building is chosen by where its outline is and by `seed`, so it stays the same building when outlines are added
or taken away. Its glass goes to `windowLighting` like any other.

## Windows

A building's glass is its `glass` output, drawn as an object of its own, and it is drawn as windows. Nothing is
wired for it: after dark the lights come on by themselves.

![Houses after dark: lamps, walls, curtains and blinds seen through their windows](../gallery/catalog/buildings/windows-night.jpg)

![The same houses by day: the sky in the glass, curtains behind it, dim rooms beyond](../gallery/catalog/buildings/windows-day.jpg)

    add /geo/row buildingRow
    set realism fine
    add geo
    name row
    connect /geo/row/geometry /obj/row/geometry
    add geo
    name glass
    roughness 0.08
    connect /geo/row/glass /obj/glass/geometry

| Setting | As it comes | Meaning |
| --- | --- | --- |
| `realism` | `plain` | `plain`: each pane is flat, dark by day and the colour of a lamp where its window is lit. `fine`: there is a room behind each window. |
| `lights` | 0.62 | How many of the windows are lit in the evening, from 0, none at any hour, to 1. |

Every node with a `glass` output takes both: `building`, `buildingRow`, `cityBlocks`, `buildingGrammar`, and
the parts.

### How the windows are worked out

A window is not a dark rectangle. By day it is a mirror of the sky seen aslant and a view into a dim room seen head
on, with curtains just behind the glass in full daylight. After dark it is the other way about: the room is the
brightest thing in the street.

*The room is not built.* Panes in one plane with less than a hand's width of frame between them are one window, so
the two sashes of a window have one room behind them. For each pixel the line of sight is followed through the
glass into a box behind it, to whichever of its far wall, side walls, floor or ceiling it meets first (van Dongen,
*Interior Mapping*, 2008). The room is wider than its window and the window is not in the middle of its wall, so
moving past a house shows more of one side wall and then the other. Rooms differ: in size, in the paint of their
walls, a door, a picture and a cupboard on the far wall, shelves on a side wall, boards or a carpet.

*It is lit as a room is.* The lamp, hung from the ceiling or standing by a wall, lights each place by the square
of its distance and by the angle its light strikes at, and the rest of the light has come off the other walls and
is everywhere alike; so there is a pool of light near the lamp and the corners are dim. By day the window is the
lamp: a patch of sky of the window's own size. Most lamps are the warm light of a bulb, some whiter, a few the
cold white of a tube, and here and there a room is lit by a screen, which is never still.

*Cloth.* A quarter of windows have nothing at them; the rest have curtains tied back, curtains drawn, a blind
part of the way down, in one sheet or in slats, or net. It goes by the room: two windows of one room have
the same, as a rule, and a small window has a blind or net. Cloth is lit from outside like anything in the street,
and after dark the room's light comes through it.

*Glass.* It passes less and mirrors more the more it is seen aslant (Fresnel's law, by Schlick's approximation).

*The hour.* Each room has its own moment of dusk, from a sun six degrees up to one six degrees down, so a street
lights up a window at a time. All of an evening's lights are on until ten by the scene's own clock, three in ten
by half past midnight, one in ten from two until five, and more again before dawn.

*Far off.* A window a few pixels across is drawn as the one colour its room comes to, so there is nothing to
shimmer, and that is all a `plain` window ever is.

*Further off still.* A building drawn as one box (`detail mass`) has no panes at all.
Its `glass` is then a sheet over each wall that says how far apart windows are, and rows of them are drawn on it:
as many as fit the wall, dark by day with a little of the sky in them and some with curtains drawn, and lit after
dark by the same clock as near windows, each with its own lamp. Smaller than a pixel, they are the light of all of
them together, so a town on the far shore glows and does not twinkle.

A `buildingRow` at the far level of `lod` keeps each house's own panes instead: brought out onto the walls of
its box, with the glass saying by how much (`proud`), so the windows that are lit from far off are the ones that are lit
from the street.

![A row and a tower drawn as boxes, after dark and by day: windows drawn on their walls](../gallery/catalog/buildings/windows-far.jpg)

## Lit windows

`windowLighting` is for choosing by hand: which windows are lit does not then go by the hour.

`windowLighting` takes glass, of a building, a row or any part that gives it, and gives it back as windows that are lit and
windows that are dark. The lit ones come as `warm` and `cool` (and both together as `lit`), to draw with an
`emission` each; `dark` is the rest, as it was.

![A row of houses after dark, some windows lit warm and a few cool](../gallery/catalog/buildings/lit.jpg)

    add /geo/row buildingRow
    add /geo/lit windowLighting
    set share 0.45
    connect /geo/row/glass /geo/lit/glass
    add geo
    name windows-warm
    emission 1.7 0.95 0.35 1
    connect /geo/lit/warm /obj/windows-warm/geometry
    add geo
    name windows-cool
    emission 0.6 0.9 1.5 1
    connect /geo/lit/cool /obj/windows-cool/geometry
    add geo
    name windows-dark
    roughness 0.08
    connect /geo/lit/dark /obj/windows-dark/geometry

| Setting | As it comes | What it is |
| --- | --- | --- |
| `share` | 0.4 | How many of the windows are lit, from 0, none, to 1, all. |
| `cool` | 0.2 | How many of the lit windows are the cool white of a screen or a tube, and not the warm light of a lamp, from 0 to 1. |
| `reach` | 1 | Panes of glass whose middles are nearer than this, and that face the same way, are one window: lit or dark together. 0: each pane by itself. |
| `dim` | 0.45 | How much dimmer some lit windows are than others, from 0, all alike, to 1. |
| `seed` | 0 | Which windows are lit. |
| `warmColor`, `coolColor` | `#ffcf8a`, `#cfe3ff` | The colours of the two lights. |

A window is lit or dark by where it is and by `seed`, so the same windows are lit at every frame and when more
houses are added to the street.

## Parts

Each part is a node of its own, and a grammar builds one at every final piece that names it, to the piece's size:
`set parts {"Window": {"type": "c3d::window", "arch": 1}}`. A building's `parts` changes any number or colour of a
kind's part. Sizes are in metres.

### `c3d::window`

![as it comes, an arch, a hood and a keystone, a gabled hood on scrolled brackets, slim columns each side, many small panes](../gallery/catalog/buildings/part-window.jpg)

Left to right:

1. as it comes
2. an arch, a hood and a keystone: `height 2.2`, `arch 0.5`, `hood 0.22`, `keystone 0.14`, `trim 0.12`, `keyColor "#2f6b73"`
3. a gabled hood on scrolled brackets: `height 2`, `hood 0.2`, `pediment 1`, `scroll 1`
4. slim columns each side: `height 2.2`, `arch 0.4`, `colonnettes 0.12`, `keystone 0.15`, `trim 0.03`, `sashColor "#5a2a2a"`, `capitalColor "#d9a441"`
5. many small panes: `width 2.4`, `height 2.2`, `rows 4`, `columns 5`, `arch 0.25`, `trim 0`, `frame 0.04`

An opening set back into the wall: glass, a frame with glazing bars, and a surround of casing, sill, hood, keystone and slim columns.

| Numbers | |
| --- | --- |
| As it comes | `width` 1.1, `height` 1.5, `depth` 0.12, `frame` 0.06, `columns` 1, `rows` 2, `arch` 0, `trim` 0.1, `sill` 0.08, `hood` 0, `pediment` 0, `scroll` 0, `keystone` 0, `colonnettes` 0 |
| Colours | `frameColor`, `glassColor`, `trimColor`, `sillColor`, `wallColor`, `sashColor`, `keyColor`, `capitalColor` |
| Outputs | `geometry`, `glass` |

### `c3d::door`

![as it comes, glazed, with a light over it, an arch and a hood, a garage door](../gallery/catalog/buildings/part-door.jpg)

Left to right:

1. as it comes: `color "#2f6b73"`
2. glazed, with a light over it: `height 2.6`, `glazed 0.4`, `transom 0.18`, `color "#5a2a2a"`
3. an arch and a hood: `height 2.7`, `arch 0.6`, `transom 0.2`, `hood 0.2`, `color "#3a3352"`
4. a garage door: `width 2.5`, `height 2.1`, `panels 3`, `columns 4`, `trim 0.09`, `color "#7d8794"`

An opening with a leaf of raised panels, glass in its upper rows, a light over it, and a surround.

| Numbers | |
| --- | --- |
| As it comes | `width` 1.1, `height` 2.3, `depth` 0.15, `frame` 0.07, `panels` 3, `columns` 2, `transom` 0, `arch` 0, `trim` 0.12, `hood` 0, `glazed` 0, `doors` 1, `bell` 0, `number` 0 |
| Colours | `color`, `frameColor`, `glassColor`, `sillColor`, `trimColor`, `wallColor` |
| Outputs | `geometry`, `glass` |

### `c3d::roof`

![flat, hip, gable, shed, mansard, a hip with dormers](../gallery/catalog/buildings/part-roof.jpg)

Left to right:

1. flat
2. hip
3. gable
4. shed
5. mansard
6. a hip with dormers: `kind "hip"`, `dormers 2`, `pitch 38`, `width 12`

A roof over a rectangle, or over any outline given as `footprint`: flat with a parapet, hip, gable, shed or mansard, with dormers.

| Numbers | |
| --- | --- |
| As it comes | `width` 8, `depth` 10, `pitch` 30, `overhang` 0.3, `parapet` 0.5, `rise` 2.4, `dormers` 0, `dormerWidth` 1.3, `dormerHeight` 1.4, `fall` 0, `drain` -1, `age` 0, `courses` 0, `gutter` 0, `bars` 0, `cross` 0, `crossSide` 0, `crossAt` 0.5 |
| `kind` | `flat`, `hip`, `gable`, `shed`, `mansard` |
| `ridge` | `x`, `y` |
| `low` | `front`, `back` |
| `finish` | `plain`, `gravel`, `mineral`, `membrane` |
| Colours | `color`, `wallColor`, `gableColor`, `trimColor`, `glassColor`, `capColor`, `liningColor` |
| Outputs | `geometry`, `glass` |

### `c3d::siding`

![boards, narrow boards, brick, as an image](../gallery/catalog/buildings/part-siding.jpg)

Left to right:

1. boards: `color "#9aa88a"`
2. narrow boards: `board 0.1`, `color "#b8a5c2"`
3. brick, as an image: `board 0.085`, `bond 0.22`, `surface "image"`, `color "#8a4f3d"`, `lineColor "#a57f6e"`

A piece of wall in boards, or with `bond` in brick. As a mesh every board is a strip, its foot standing `lip` out over the head of the board below; brick lies flat. As an image the wall is one flat piece.

| Numbers | |
| --- | --- |
| As it comes | `width` 4, `height` 3, `board` 0.19, `offset` 0, `bond` 0, `lip` 0.012 |
| `surface` | `mesh`, `image` |
| Colours | `color`, `lineColor` |
| Outputs | `geometry` |

### `c3d::cornice`

![as it comes, brackets in pairs, garlands between, plain blocks, discs between, no brackets](../gallery/catalog/buildings/part-cornice.jpg)

Left to right:

1. as it comes: `color "#f3ecd2"`, `accentColor "#2f6b73"`
2. brackets in pairs, garlands between: `pairs 1`, `frieze "swags"`, `color "#f3ecd2"`, `accentColor "#b5483c"`
3. plain blocks, discs between: `scroll 0`, `frieze "discs"`, `color "#f3ecd2"`, `accentColor "#2f6b73"`
4. no brackets: `brackets 0`, `frieze "plain"`, `color "#f3ecd2"`

The top of a wall: a frieze, brackets with a motif between each two, a row of small blocks, and mouldings stepping out to the crown.

| Numbers | |
| --- | --- |
| As it comes | `width` 4, `height` 1, `out` 0.4, `spacing` 0.62, `brackets` 1, `pairs` 0, `scroll` 1, `dentils` 1 |
| `frieze` | `plain`, `panels`, `discs`, `swags`, `dentils`, `scallops`, `diamonds` |
| Colours | `color`, `accentColor`, `bracketColor`, `dentilColor`, `friezeColor`, `crownColor` |
| Outputs | `geometry` |

### `c3d::frieze`

![plain, panels, discs, swags, dentils, scallops, diamonds](../gallery/catalog/buildings/part-frieze.jpg)

Left to right:

1. plain: `motif "plain"`, `width 2.4`, `color "#f3ecd2"`, `motifColor "#2f6b73"`
2. panels: `motif "panels"`, `width 2.4`, `color "#f3ecd2"`, `motifColor "#2f6b73"`
3. discs: `motif "discs"`, `width 2.4`, `color "#f3ecd2"`, `motifColor "#2f6b73"`
4. swags: `motif "swags"`, `width 2.4`, `color "#f3ecd2"`, `motifColor "#2f6b73"`
5. dentils: `motif "dentils"`, `width 2.4`, `color "#f3ecd2"`, `motifColor "#2f6b73"`
6. scallops: `motif "scallops"`, `width 2.4`, `color "#f3ecd2"`, `motifColor "#2f6b73"`
7. diamonds: `motif "diamonds"`, `width 2.4`, `color "#f3ecd2"`, `motifColor "#2f6b73"`

A band across a wall with a moulding above and below and a motif repeated along it.

| Numbers | |
| --- | --- |
| As it comes | `width` 4, `height` 0.45, `spacing` 0.5, `mould` 0.06, `out` 0.05 |
| `motif` | `plain`, `panels`, `discs`, `swags`, `dentils`, `scallops`, `diamonds` |
| Colours | `color`, `motifColor`, `mouldColor` |
| Outputs | `geometry` |

### `c3d::bracket`

![scrolled, plain blocks](../gallery/catalog/buildings/part-bracket.jpg)

Left to right:

1. scrolled: `color "#f3ecd2"`
2. plain blocks: `scroll 0`, `color "#f3ecd2"`

One bracket: deep at the head, sweeping in, with a curl at the foot.

| Numbers | |
| --- | --- |
| As it comes | `width` 0.12, `height` 0.5, `out` 0.35, `scroll` 1 |
| Colours | `color` |
| Outputs | `geometry` |

### `c3d::wallPanel`

![plain, diamond, sunburst, disc, cross](../gallery/catalog/buildings/part-wallPanel.jpg)

Left to right:

1. plain: `motif "plain"`, `color "#2f6b73"`, `frameColor "#f3ecd2"`, `motifColor "#d9a441"`
2. diamond: `motif "diamond"`, `color "#2f6b73"`, `frameColor "#f3ecd2"`, `motifColor "#d9a441"`
3. sunburst: `motif "sunburst"`, `color "#2f6b73"`, `frameColor "#f3ecd2"`, `motifColor "#d9a441"`
4. disc: `motif "disc"`, `color "#2f6b73"`, `frameColor "#f3ecd2"`, `motifColor "#d9a441"`
5. cross: `motif "cross"`, `color "#2f6b73"`, `frameColor "#f3ecd2"`, `motifColor "#d9a441"`

A raised panel in a moulded frame, as under a window, with a figure on its field.

| Numbers | |
| --- | --- |
| As it comes | `width` 1, `height` 0.7, `border` 0.08 |
| `motif` | `plain`, `diamond`, `sunburst`, `disc`, `cross` |
| Colours | `color`, `frameColor`, `motifColor` |
| Outputs | `geometry` |

### `c3d::fence`

![pickets, with a gate, boards, taller, rails](../gallery/catalog/buildings/part-fence-1.jpg)

Left to right:

1. pickets, with a gate: `gate 1`
2. boards, taller: `kind "board"`, `height 1.8`, `color "#9a7a58"`
3. rails: `kind "rail"`, `height 1.2`, `bay 2`, `color "#8a6f52"`

![iron, with a gate, pickets far apart, on dark posts, boards with a gate in another colour](../gallery/catalog/buildings/part-fence-2.jpg)

Left to right:

1. iron, with a gate: `kind "iron"`, `height 1.4`, `gate 1.2`, `gateColor "#2f3a3a"`
2. pickets far apart, on dark posts: `spacing 0.16`, `picket 0.07`, `height 0.9`, `width 4`, `postColor "#5a2a2a"`
3. boards with a gate in another colour: `kind "board"`, `height 1.6`, `width 5`, `gate 1`, `color "#7b8a7a"`, `gateColor "#b5462f"`

A fence along its piece: posts, and between them pickets with pointed tops, boards edge to edge under a cap, three rails, or iron bars with spear points. A gate can hang in the middle between two taller posts.

| Numbers | |
| --- | --- |
| As it comes | `width` 6, `height` 1.1, `posts` 0.1, `bay` 2.4, `picket` 0.09, `spacing` 0.07, `gate` 0 |
| `kind` | `picket`, `board`, `rail`, `iron` |
| Colours | `color`, `postColor`, `gateColor` |
| Outputs | `geometry` |

### `c3d::deck`

![as it comes, steps from the front, low, wide, with steps from the side](../gallery/catalog/buildings/part-deck-1.jpg)

Left to right:

1. as it comes: `railColor "#f3ecd2"`, `postColor "#f3ecd2"`
2. steps from the front: `stairs "front"`, `railColor "#f3ecd2"`, `postColor "#f3ecd2"`
3. low, wide, with steps from the side: `width 6`, `height 0.9`, `stairs "right"`, `railColor "#f3ecd2"`, `postColor "#f3ecd2"`

![a skirt, turned balusters, steps from the left, low and narrow, on spindles, no rail: a platform with steps](../gallery/catalog/buildings/part-deck-2.jpg)

Left to right:

1. a skirt, turned balusters, steps from the left: `height 1.6`, `stairs "left"`, `skirt 1`, `kind "turned"`, `color "#8a8f8c"`, `frameColor "#f2efe6"`, `skirtColor "#f2efe6"`
2. low and narrow, on spindles: `width 3`, `out 1.2`, `height 0.4`, `bay 3`, `kind "spindle"`, `color "#6e5a48"`, `railColor "#2f3a3a"`
3. no rail: a platform with steps: `width 3`, `out 2`, `height 0.55`, `rail 0`, `stairs "front"`, `steps 1.6`

A deck against a wall: a floor of boards on a frame and posts, a railing round its three open sides, and a flight of steps down from the front or from one side. A skirt of upright boards can close it in underneath.

| Numbers | |
| --- | --- |
| As it comes | `width` 4, `height` 2.6, `out` 2.6, `board` 0.14, `rail` 1, `posts` 0.14, `spacing` 0.12, `bay` 2.4, `skirt` 0, `steps` 1.1, `tread` 0.28, `turn` 0, `iron` 0, `ladder` 0, `screen` 0, `open` 0, `at` -1 |
| `kind` | `turned`, `square`, `spindle` |
| `stairs` | `none`, `front`, `left`, `right` |
| Colours | `color`, `frameColor`, `postColor`, `railColor`, `balusterColor`, `skirtColor` |
| Outputs | `geometry` |

### `c3d::stairs`

![walls each side, timber, turning at a landing, turned balusters, square balusters](../gallery/catalog/buildings/part-stairs.jpg)

Left to right:

1. walls each side: `wallColor "#c2ae8e"`
2. timber, turning at a landing: `timber 1`, `turn "right"`, `balusters 1`, `kind "square"`, `wall 0.09`, `landing 0`, `width 1.1`, `color "#8d7a63"`, `wallColor "#f3ecd2"`, `balusterColor "#f3ecd2"`, `postColor "#f3ecd2"`
3. turned balusters: `balusters 1`, `wallColor "#c2ae8e"`, `balusterColor "#f3ecd2"`, `postColor "#f3ecd2"`
4. square balusters: `balusters 1`, `kind "square"`, `wallColor "#c2ae8e"`, `balusterColor "#f3ecd2"`, `postColor "#f3ecd2"`

Steps down from a door, out from the wall, between two walls that slope with them or two rails on balusters.

| Numbers | |
| --- | --- |
| As it comes | `width` 1.6, `height` 2.6, `tread` 0.28, `landing` 1, `wall` 0.16, `balusters` 0, `spacing` 0.15, `timber` 0, `pad` 0, `under` 0, `lifts` 0, `lift` 0 |
| `kind` | `turned`, `square`, `spindle` |
| `turn` | `none`, `left`, `right` |
| Colours | `padColor`, `color`, `wallColor`, `trimColor`, `balusterColor`, `postColor`, `accentColor` |
| Outputs | `geometry` |

### `c3d::balustrade`

![turned, square, spindle](../gallery/catalog/buildings/part-balustrade.jpg)

Left to right:

1. turned: `kind "turned"`, `color "#f3ecd2"`
2. square: `kind "square"`, `color "#f3ecd2"`
3. spindle: `kind "spindle"`, `color "#f3ecd2"`

Balusters between two rails, with a post at each end.

| Numbers | |
| --- | --- |
| As it comes | `width` 2, `height` 0.95, `spacing` 0.14, `baluster` 0.08, `rail` 0.07, `posts` 0.16, `out` 0 |
| `kind` | `turned`, `square`, `spindle` |
| Colours | `color`, `railColor`, `postColor`, `accentColor` |
| Outputs | `geometry` |

### `c3d::portico`

![as it comes, round fluted columns, small blocks under a flat top, an arch and a balustrade, a row of spindles and a balustrade](../gallery/catalog/buildings/part-portico.jpg)

Left to right:

1. as it comes: `color "#f3ecd2"`
2. round fluted columns, small blocks under a flat top: `round 1`, `flutes 1`, `capital "corinthian"`, `pediment 0`, `dentils 1`, `column 0.26`, `color "#f3ecd2"`, `capitalColor "#d9a441"`
3. an arch and a balustrade: `round 1`, `arch 1`, `pediment 0`, `balcony 0.8`, `capital "ionic"`, `color "#f3ecd2"`
4. a row of spindles and a balustrade: `spindles 0.4`, `pediment 0`, `balcony 0.8`, `color "#f3ecd2"`, `accentColor "#2f6b73"`

A porch over a door: two columns and two flat ones against the wall, a beam, and a small gable or a flat top with a balustrade.

| Numbers | |
| --- | --- |
| As it comes | `width` 1.7, `height` 3, `out` 0.9, `column` 0.17, `pediment` 1, `round` 0, `flutes` 0, `arch` 0, `spindles` 0, `balcony` 0, `dentils` 0 |
| `capital` | `plain`, `doric`, `ionic`, `corinthian` |
| Colours | `color`, `accentColor`, `capitalColor`, `balusterColor` |
| Outputs | `geometry` |

### `c3d::column`

![plain, doric, ionic, corinthian, corinthian, fluted, its head in gold](../gallery/catalog/buildings/part-column.jpg)

Left to right:

1. plain: `capital "plain"`, `color "#f3ecd2"`
2. doric: `capital "doric"`, `color "#f3ecd2"`
3. ionic: `capital "ionic"`, `color "#f3ecd2"`
4. corinthian: `capital "corinthian"`, `color "#f3ecd2"`
5. corinthian, fluted, its head in gold: `capital "corinthian"`, `flutes 1`, `color "#f3ecd2"`, `capitalColor "#d9a441"`

A round column with a base and a head, plain or fluted.

| Numbers | |
| --- | --- |
| As it comes | `width` 0.4, `height` 3, `sides` 12, `flutes` 0, `taper` 0.86 |
| `capital` | `plain`, `doric`, `ionic`, `corinthian` |
| Colours | `color`, `capitalColor` |
| Outputs | `geometry` |

### `c3d::shingles`

![fishscale, diamond, square, sawtooth, hexagon](../gallery/catalog/buildings/part-shingles.jpg)

Left to right:

1. fishscale: `pattern "fishscale"`, `width 2`, `height 1.2`, `color "#9db7cf"`, `altColor "#c9d6e3"`
2. diamond: `pattern "diamond"`, `width 2`, `height 1.2`, `color "#9db7cf"`, `altColor "#c9d6e3"`
3. square: `pattern "square"`, `width 2`, `height 1.2`, `color "#9db7cf"`, `altColor "#c9d6e3"`
4. sawtooth: `pattern "sawtooth"`, `width 2`, `height 1.2`, `color "#9db7cf"`, `altColor "#c9d6e3"`
5. hexagon: `pattern "hexagon"`, `width 2`, `height 1.2`, `color "#9db7cf"`, `altColor "#c9d6e3"`

A wall of shaped shingles in rows, each row half a shingle along from the one below.

| Numbers | |
| --- | --- |
| As it comes | `width` 3, `height` 1, `size` 0.16 |
| `pattern` | `fishscale`, `diamond`, `square`, `sawtooth`, `hexagon` |
| Colours | `color`, `altColor`, `lineColor` |
| Outputs | `geometry` |

### `c3d::pediment`

![shingles under a sunburst, boards, with a truss, plain, the sunburst over most of it](../gallery/catalog/buildings/part-pediment.jpg)

Left to right:

1. shingles under a sunburst: `color "#2f6b73"`, `altColor "#2e5fa3"`, `trimColor "#f3ecd2"`, `sunColor "#d9a441"`, `sunAltColor "#7b2d3a"`
2. boards, with a truss: `field "boards"`, `truss 1`, `sunburst 0`, `color "#b5533c"`, `trimColor "#4a5b7a"`
3. plain, the sunburst over most of it: `field "plain"`, `sunburst 0.75`, `window 0`, `color "#e6cf7a"`, `trimColor "#f3ecd2"`, `sunColor "#b5483c"`, `sunAltColor "#f3ecd2"`

The triangle of wall under a roof's two slopes: shingles, boards or plain, with a sunburst, a window, boards along the slopes, a truss and a finial.

| Numbers | |
| --- | --- |
| As it comes | `width` 7, `height` 3, `pitch` 40, `barge` 0.24, `out` 0.3, `eave` 0.3, `finial` 0.9, `sunburst` 0.4, `window` 0.8, `windowHeight` 1.1, `size` 0.17, `truss` 0, `scrolls` 1, `deep` 0, `returns` 0 |
| `field` | `shingles`, `boards`, `plain` |
| `pattern` | `fishscale`, `diamond`, `square`, `sawtooth`, `hexagon` |
| Colours | `color`, `altColor`, `lineColor`, `trimColor`, `bargeColor`, `sunColor`, `sunAltColor`, `finialColor`, `glassColor`, `sashColor`, `roofColor` |
| Outputs | `geometry`, `glass` |

### `c3d::turret`

![as it comes, taller, with three floors of windows](../gallery/catalog/buildings/part-turret.jpg)

Left to right:

1. as it comes: `color "#9db7cf"`, `bandColor "#f3ecd2"`, `trimColor "#f3ecd2"`
2. taller, with three floors of windows: `height 9.5`, `storey 3.1`, `bands 3`, `color "#b8a5c2"`, `bandColor "#f3ecd2"`, `trimColor "#f3ecd2"`

A round turret against a wall, with rings round it, windows facing out, a pointed roof and a spike.

| Numbers | |
| --- | --- |
| As it comes | `width` 2.2, `height` 6, `cone` 2.8, `sides` 12, `windows` 3, `bands` 2, `finial` 0.8, `storey` 3.4 |
| Colours | `color`, `bandColor`, `roofColor`, `trimColor`, `glassColor`, `finialColor` |
| Outputs | `geometry`, `glass` |

### `c3d::chimney`

![as it comes, wide, cut down, a flue](../gallery/catalog/buildings/part-chimney.jpg)

Left to right:

1. as it comes: `color "#8a4f3d"`
2. wide: `width 1.4`, `height 3`, `color "#8a4f3d"`
3. cut down: `kind "stub"`, `color "#8a4f3d"`, `potColor "#6e6f70"`
4. a flue: `kind "flue"`, `width 0.2`, `depth 0.2`, `height 1.1`, `color "#8c8d8a"`

What stands up from a roof, on a rectangle: a brick shaft with its courses stepped out and two pots; the same cut down and capped (`stub`); or a metal pipe under a cone (`flue`).

| Numbers | |
| --- | --- |
| As it comes | `width` 0.7, `depth` 0.7, `height` 2.4, `cap` 0 |
| `kind` | `brick`, `stub`, `flue`, `mushroom`, `cowl`, `dish`, `unit` |
| Colours | `color`, `potColor`, `flashingColor` |
| Outputs | `geometry` |

### `c3d::storefront`

![as it comes, three panes a window, a striped awning, the door at one end](../gallery/catalog/buildings/part-storefront.jpg)

Left to right:

1. as it comes
2. three panes a window, a striped awning: `width 6`, `bays 3`, `awning 1.2`, `color "#2f3a52"`, `awningColor "#8a2f3a"`
3. the door at one end: `doorAt 0.15`, `recess 0.5`, `color "#274a3a"`

A shop front: a pier each end, a sign band, show windows over a low solid base with a row of small lights above, a door set back, and an awning. With a `trade` it says what it sells (1 a cafe, 2 a grocery, 3 a restaurant, 4 a laundromat, 5 a bookstore, 6 a bar, 7 one that is shut): a name on the sign band (drawn by `sign`), its trade's awning and paint, a shutter down where it is shut, and with `blade` a board hung out over the pavement.

| Numbers | |
| --- | --- |
| As it comes | `width` 5, `height` 3.4, `bulkhead` 0.5, `transom` 0.55, `fascia` 0.5, `pier` 0.22, `bays` 2, `door` 1.05, `doorAt` 0.5, `recess` 0.9, `awning` 0, `trade` 0, `sign` 0, `blade` 0 |
| Colours | `color`, `bulkheadColor`, `fasciaColor`, `glassColor`, `wallColor`, `doorColor`, `awningColor`, `awningAltColor` |
| Outputs | `geometry`, `glass` |

## A building from rules

Every kind above is a short list of rules, run by `buildingGrammar`. A rule replaces a named shape by others, mostly by cutting its box into parts; a name with no rule is a final piece, and a part stands in it. `rules` is the list and `start` names the shape to begin with (the first rule's, left out). `params` are numbers the rules use.

    add /geo/house buildingGrammar
    set rules ["Lot = extrude(floors * 3 + 0.6) Mass", "Mass = comp { front: Front | side: Wall | top: Roof }", "Front = split(y) { ~3: Floor * | 0.6: Cornice }", "Floor = split(x) { 0.4: Wall | ~2.2: Bay * | 0.4: Wall }", "Bay = split(x) { ~1: Wall | 1.1: Opening | ~1: Wall }", "Opening = split(y) { 0.9: Wall | 1.5: Window | ~1: Wall }"]
    set width 9
    set depth 12
    set params {"floors": 3}

[The specification](../SPEC.md#buildings) has every rule there is. A `definition` on `building` is such rules with the numbers, parts and colours that finish them, and a program adds its own by name with `buildings(contexts, { kinds })`. [Digital assets](../assets.md) says how kinds and definitions work across every package.

## What every building takes

| Set | To |
| --- | --- |
| `kind`, `seed` | Which building. |
| `width`, `depth`, `floors` | Its lot and its height, in place of the seed's choice. |
| `params` | Any of the kind's numbers and options. |
| `paint`, `colors` | A paint by name; one colour. |
| `parts` | Any number or colour of any part. |
| `detail` | `full`, `panels`, `mass`, `auto` (from a `distance`) or `lod` (every level, for the renderer to change between). |
| `surfaces` | `mesh`, or `image`: brick and boards as small repeating images. |
| `instances` | `on`: each part made once and placed. |
| `footprint`, `fronts` | A lot of any shape, and which of its walls are fronts. |
| `definition` | A kind written in the scene, or changes to a named one. |

![full, panels, mass](../gallery/catalog/buildings/detail.jpg)

Left to right:

1. full: `seed 2`, `paint "sage"`, `detail "full"`
2. panels: `seed 2`, `paint "sage"`, `detail "panels"`
3. mass: `seed 2`, `paint "sage"`, `detail "mass"`

## How heavy each kind is

Triangles for seed 1, glass included. `surfaces "image"`, `detail "panels"` and `detail "mass"` each make a
building lighter; with `instances "on"` the same triangles are drawn but fewer are stored.

| Kind | Full | Walls as images | Panels | Mass | Stored with instances |
| --- | ---: | ---: | ---: | ---: | ---: |
| `italianate` | 21,555 | 17,213 | 454 | 20 | 19,111 |
| `victorian` | 20,338 | 15,668 | 524 | 20 | 19,400 |
| `queenanne` | 23,107 | 19,363 | 440 | 20 | 22,517 |
| `edwardian` | 16,698 | 10,988 | 578 | 20 | 13,896 |
| `georgian` | 26,359 | 8,601 | 1,160 | 20 | 10,969 |
| `modern` | 2,418 | 1,302 | 146 | 20 | 2,058 |
| `contemporary` | 6,640 | 1,834 | 456 | 20 | 5,900 |
| `warehouse` | 14,501 | 10,191 | 586 | 20 | 3,727 |
| `tower` | 7,884 | 7,884 | 5,598 | 20 | 6,316 |
