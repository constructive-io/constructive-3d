import { type Part, type Props, tiled } from '@constructive-3d/kit';

import { cityBuilt, cityChoices, cityColors, cityKinds } from './city.js';

/** What each number of a city is. Lengths are in scene units, which are metres. */
export const cityNotes: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'c3d::city': {
    width: 'The land from side to side, along x.', depth: 'The land from front to back, along z.',
    fall: 'How much higher the land is at its back (−z) than at its front. 0: no slope but its hills.', rise: 'How far its hills stand above and below the slope.', long: 'From one hill\'s crest to the next.',
    runs: 'For a `switchback`: how many long runs the road climbs in. For a `grid`: how many streets go up the hill.', run: 'For a `switchback`: the straight part of each run. For a `grid`: from one cross street to the next.',
    apart: 'For a `switchback`: from one run to the next; a bend is half of this across. For a `grid`: from one street up the hill to the next; twice a lot\'s depth and a street, and the lots of two streets stand back to back.',
    bow: 'For a `crescent` and a `climb`: how far the road swings from side to side. 0: straight.',
    road: 'The road that is driven on: its lanes, without the cars parked beside them.', park: 'A row of parked cars: the street is this much wider from curb to curb for each side that is parked on (`parking`).', walk: 'Each sidewalk. 0: none.', curb: 'How far a sidewalk stands above the road.',
    grade: 'The steepest the road may be: 0.13 climbs 13 in 100. Where the land is steeper the road is cut into it or carried on fill.',
    bank: 'How far from the road and the lots the land is cut or filled before it is the hill again.',
    cross: 'A cross street at each end of the street: how wide this street\'s half of it is. The sidewalk turns the corner and a crosswalk is painted. Two streets set end to end make a whole one. 0: none.',
    lot: 'The width of each lot along the street.', plot: 'The depth of each lot, from the back of the sidewalk.', house: 'How deep each house is, front wall to back.', gap: 'The slot left between two neighbours.',
    variety: 'How many different houses are made. Each is drawn on every lot it is given to, and no two neighbours are the same one.', floors: 'Floors above the ground floor for every house. 0: as each kind has them.',
    cell: 'The land has a height every this far.', trees: 'How far apart the places for street trees are. 0: none.', lamps: 'How far apart the places for lamps are on each side. 0: none.', mains: 'How many of the streets are main streets, 0 to 0.5: a main street has a lamp twice as often and, where the town has `shops`, runs of them along it, and as many streets again are quiet ones with lamps down one side only. 0: every street alike.',
    crown: 'How much a road falls from its middle to each curb, as a share of half its width: 0.018 is a fall of 2 cm in a metre on average, and twice that at the gutter. 0: flat across. A road flattens toward a junction.',
    neat: 'How neatly its cars are parked, from 1 (each in the middle of its space, in a line along the curb) to 0 (as people park: some close to the curb and some well off it, a little askew, the gaps between them uneven). No car leaves its space or stands over the curb.',
    cars: 'The share of the spaces along the curbs that have a car in them, from 0 to 1. The spaces are what fits in the curb that is free: clear of driveways, hydrants and the approach to a junction.',
    worn: 'How worn the paint on the road is, from 0, new, to 1: paler in one stretch than the next.',
    vacant: 'The share of lots with nothing built on them, from 0.', shops: 'The share of corner lots that are a shop with flats over it. Along a main street (`mains`, `ranks`) shops also come in runs between the corners, twice this share of its frontage.', flats: 'The share of corner lots that are a block of flats, a floor or two taller than the houses.',
    families: 'How much one side of a block keeps to one kind of house, from 0, every house as it comes, to 1, all of a kind: a builder put up a row at a time.',
    gardens: 'The share of back yards with a place for a tree in them (`gardenTrees`).',
    outskirts: 'With `around`: how far the town goes on past the land\'s edge. Every street that runs off the land runs on over the country, with lots along it that thin out, and a tree behind some. They are lots as the land\'s are (each says `outskirt`), so the houses on them are the same houses at every distance. 0: open country.',
    around: 'How far the land goes on past its edge, as open country: the same slope, easing level, in long hills, ending at one distance all round. Far enough (30000) it ends in the haze of the horizon. 0: the land ends at its edge in a wall of earth, as a piece cut from a country.',
    districts: 'How many districts the town is of. Each has a kind of house most of it was built in, more or fewer shops and flats at its corners (some are districts of flats), and a tone its paint is of, warmer or paler than the next; each side of a block has a little tone of its own within it. A lot says its `district`, and its `tint` for the row. 0: one neighbourhood throughout.',
    hills: 'With `around`: how high the far hills stand, in ranges some kilometres long with level valleys between, beginning past the town and wooded where they are high. 0: none.',
    near: 'With `detail lod`: from here, houses are drawn as flat panels.', far: 'With `detail lod`: from here, as plain boxes.', seed: 'Another city: other hills, other houses in another order, other cars.',
  },
};

/** The city, as a node. The node and the catalogue are both made from this. */
export const cityParts: readonly Part[] = [
  {
    type: 'c3d::city', group: 'cities',
    about: 'A city on a hill: land with a slope and hills of its own, streets graded over it with a sidewalk each side, a junction wherever two streets meet, level lots along the streets and a house on every lot. It is centred on the origin, with the low side of the land toward +z.',
    kinds: cityKinds, choices: cityChoices, colors: cityColors,
    lists: {
      route: 'A road of your own in place of the kind\'s plan: places `[x, z]` along it, whose corners are rounded.',
      routes: 'Streets of your own, as many as wanted, in place of the kind\'s plan: each a list of places `[x, z]`, or `{"path": [[x, z], …], "road": 9, "walk": 3, "name": "MAIN ST", "rank": "main"}` for a street with a width, a name and a rank (`main`, `plain` or `quiet`) of its own. Where two cross there is a junction with four ways in; where one ends on another, one with three. The streets come in order: the lots along the first are set out first, and a later street has the frontage they leave.',
      ranks: 'What a street is, said outright where the lot drawn by `mains` is not wanted: each `[which street, "main" | "plain" | "quiet" | "arterial" | "downtown"]`, the street by its number among the streets (from 0) or by its name. A street of `routes` can say it there instead, as `"rank"`. Everything along the street answers together: its lamps, its shops, how tall it is built, its signals. A main street is a neighbourhood\'s shopping street; an arterial has taller buildings with flats between its shops; downtown is shops in every lot under four to six floors, and its lamps closest of all.',
      classes: 'What a rank of street comes to, where the town\'s own is not wanted: for any rank, any of `lamps` (how far apart, as a share of the town\'s `lamps`), `shops` and `most` (the share of its runs of lots that are shops: `shops` times the town\'s, no more than `most`), `floors` (the least and the most of its shops and flats), `flats` (the share of its other lots that are flats that tall) and `signals` (1: `control mains` lights its junctions). Such as `{"main": {"floors": [4, 5]}, "plain": {"lamps": 1.5}}`.',
      treePlaces: 'Where its street trees stand, in place of one every `trees`: each `[how far along the road, 1 or -1 for its side]`, and a third number if wanted for what it has done to the paving: 0 nothing, 1 the corner of the next slab lifted by a root, 2 that lip ground down, 3 the slab laid again. The sidewalk opens a well of soil round each, and a tree that is moved takes its well and its damage with it.',
      houses: 'The kinds of building its houses are, by turns: any of `building`\'s. Left out: `italianate`, `victorian`, `queenanne`, `edwardian`.',
      params: 'Options given to every house, as `building` takes them: `{"shop": 1, "awning": 1.1}`.', parts: 'Changes to the parts of every house, as `building` takes them.',
      houseColors: 'Colours given to every house, as `building` takes `colors`.',
    },
    words: { paint: '', roadAsphalt: 'residential', walkConcrete: 'sidewalk', roadPaint: 'weathered' },
    takes: {
      roadAsphalt: 'What the asphalt of its streets is made of: the `pavement` of an `asphalt` node. Without it, `roadAsphalt` names a kind of asphalt.',
      walkConcrete: 'What its sidewalks and curbs are made of: the `pavement` of a `concrete` node. Without it, `walkConcrete` names a kind of concrete.',
      roadPaint: 'What the paint on its roads is like: the `pavement` of a `roadPaint` node. Without it, `roadPaint` names a kind of road paint.',
    },
    gives: {
      glass: 'The windows of its houses, for an object with low `roughness`.',
      land: 'The land alone.', streets: 'The road, its sidewalks and the slab under each lot.', houses: 'The houses alone, without their glass.', yards: 'The ground of each lot: the paving in front of each house with its driveway, the yard behind it, and the fences between yards.',
      lots: 'The lots as places: each its middle, the way its front looks (`side`) and its width and depth (`lot`), and with `build lots` how the city would build on them (`row`): `buildingRow` then stands the city\'s own houses from them. `copy` takes them too.',
      sites: 'Where each house stands: the middle of the house, the way its front looks (`side`), and its `width` and `depth` as data. `copy` with `type building` makes one at each.',
      grid: 'The heights of the land as it was left, for `ground`\'s `relief`, `drape`\'s `heightfield` and `scatter`.',
      country: 'The heights of all of it, the land and the country `around` it: for the `relief` of what a scene stands out there itself, as `cityLights` is. With no `around` it is the land\'s own heights.',
      route: 'The middle of the road as a curve, at the road\'s height: of the first piece of street, where there are several.',
      pieces: 'Every piece of street, from one junction or the edge of the land to the next, each the middle of its road as a curve. A place\'s `street` is its piece\'s number in this list.',
      trees: 'Places for street trees: each in the soil of its own well in the sidewalk, by the curb.', lamps: 'Places for lamps, each turned to the road, and clear of the crowns of the street trees on its side where the trees leave room. Each corner of a crossing has one, which says `corner`; one on a main street says `main` and one on a quiet street `quiet`.',
      parking: 'Places for cars at the curb, each along the road and tilted as it is, in a space of its own `length`: a car no longer than that fits.',
      curbs: 'Each stretch of curb that is free to stand at, as a place at its middle with its `length`: what driveways, hydrants and the approach to a junction leave. `parking` is these, filled.',
      gardenTrees: 'Places for a tree in some back yards, each with a `height` for it.',
      outskirts: 'The roads of the town beyond the land\'s edge. Its houses are in `houses`, and its lots and trees among the places.',
      junctions: 'The middle of each junction, with how many ways in it has (`arms`).',
      signs: 'With `control stops`, and with `control mains` at the junctions no main street comes to: a place for a stop sign on the right of each way into a junction, facing who drives up. Each carries `kind`: `stop`.',
      names: 'A place for a post with the names of the two streets at a corner of each junction: each carries `text`, the name of the street it is turned along, and `cross`, the other\'s.',
      shoplights: 'A light for each shop that is open, over the pavement before it: cast down and out from the head of its window, in its trade\'s colour and strength (a grocery\'s and a laundromat\'s white tubes, a cafe\'s warm bulbs, a bar\'s dim red), with its `trade`. They are fittings, as a lamp\'s are: connect them to the `points` of a `light`. A shop that is shut gives none.',
      signals: 'With `control signals`, and with `control mains` at the junctions a main street comes to (`mains`, `ranks`): a place for a traffic signal for each way into a junction, on the right of who drives up, its lights to them and its arm over the road. It stands across the junction from them (`signalSide far`), where one who waits looks; at their own corner where no street carries on across, or with `signalSide near`. The city plants no street tree of its own within 5 of one. Each carries `phase`: 0 for the widest street of its junction, 1 for the street across it.',
      hydrants: 'A place for a fire hydrant by one corner of each junction, its outlet to the road. No car stands by it.',
      drains: 'Places for a storm drain in each gutter where a street runs down to a junction, lying as the road lies.', covers: 'A place for a manhole cover in the middle of each junction.',
    },
    tables: [{
      title: 'Data', about: 'Every place a city gives carries data in its `attributes`, for `copy` to bind a setting to and `attributeSet` to reckon with:',
      rows: {
        seed: 'A whole number of its own, the same for the same city: bind it to a node\'s `seed` and no two copies are alike.',
        station: 'How far along the road it is, from the road\'s start.', way: '1 on the left of the road, -1 on its right.',
        street: 'Where there is more than one street: which piece of street it is on, counted from 0. A street is in pieces from one junction to the next.',
        length: 'On `parking`: how long the space is. On `curbs`: how long the free stretch of curb is.', 'junction, arms': 'On what stands at a junction: which junction it is; and on `junctions`, how many ways in it has.',
        'lot, order': 'On `lots`: the lot\'s own number, from where it is along the road and on which side, and its place in the order the lots are built on.',
        height: 'On `lots` and `sites`: the height the lot is level at.', slope: 'On `lots`, `sites` and `parking`: how steeply the road climbs there.', steer: 'On `parking`: how a car left there has its front wheels turned, in degrees, for a car\'s `steer`: toward the curb where it faces down a hill, away from it where it faces up one, and straight on the level.',
        'width, depth': 'On `sites`: the size of the house that fits the lot.',
        'wear, root': 'On `trees`: what the tree has done to the paving by it (0 nothing, 1 a slab\'s corner lifted, 2 that lip ground down, 3 the slab laid again), and which way along the road its root runs (1 or -1); and where it has worn the paving, `heading`: the way that root runs, as an angle from +x toward +z, which a `stand` turns its tree to.',
      },
    }],
    make: (given: Props, node: string, taken?: Readonly<Record<string, unknown>>) => {
      // (What is wired to it is read where the word would be.)
      const props: Props = taken ? { ...given, ...taken } : given;
      const { outskirtsWindows, ...built } = cityBuilt(props, node);
      // The town beyond the edge is its houses and, over their walls, the sheets a renderer draws their windows on:
      // one every 3.2 m along a wall and every 3 m up it, and some of them lit after dark.
      const beyond = outskirtsWindows.indices.length ? { kind: 'merge', geometries: [built.outskirts, { ...outskirtsWindows, surface: 'glass', grid: [3.2, 3] }] } : built.outskirts;
      // What is drawn of a big city's land and streets is given by squares of ground (see `tiled`): the outputs are whole.
      const key = `city ${node} ${JSON.stringify(props)}`, land = tiled(built.land, key + ' land'), streets = tiled(built.streets, key + ' streets');
      const drawn = props.land === 'none' ? [streets, built.yards, built.houses] : [land, streets, ...(built.outskirts.indices.length ? [beyond] : []), built.yards, built.houses];
      return { ...built, outskirts: beyond, geometry: { kind: 'merge', geometries: drawn } };
    },
  },
];
