import { type Part, type Props } from '@constructive-3d/kit';

import { cityBuilt, cityChoices, cityColors, cityKinds } from './city.js';

/** What each number of a city is. Lengths are in scene units, which are metres. */
export const cityNotes: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'c3d::city': {
    width: 'The land from side to side, along x.', depth: 'The land from front to back, along z.',
    fall: 'How much higher the land is at its back (−z) than at its front. 0: no slope but its hills.', rise: 'How far its hills stand above and below the slope.', long: 'From one hill\'s crest to the next.',
    runs: 'For a `switchback`: how many long runs the road climbs in.', run: 'For a `switchback`: the straight part of each run.', apart: 'For a `switchback`: from one run to the next. A bend is half of this across.',
    bow: 'For a `crescent` and a `climb`: how far the road swings from side to side. 0: straight.',
    road: 'The road that is driven on: its lanes, without the cars parked beside them.', park: 'A row of parked cars: the street is this much wider from curb to curb for each side that is parked on (`parking`).', walk: 'Each sidewalk. 0: none.', curb: 'How far a sidewalk stands above the road.',
    grade: 'The steepest the road may be: 0.13 climbs 13 in 100. Where the land is steeper the road is cut into it or carried on fill.',
    bank: 'How far from the road and the lots the land is cut or filled before it is the hill again.',
    cross: 'A cross street at each end of the street: how wide this street\'s half of it is. The sidewalk turns the corner and a crosswalk is painted. Two streets set end to end make a whole one. 0: none.',
    lot: 'The width of each lot along the street.', plot: 'The depth of each lot, from the back of the sidewalk.', house: 'How deep each house is, front wall to back.', gap: 'The slot left between two neighbours.',
    variety: 'How many different houses are made. Each is drawn on every lot it is given to, and no two neighbours are the same one.', floors: 'Floors above the ground floor for every house. 0: as each kind has them.',
    cell: 'The land has a height every this far.', trees: 'How far apart the places for street trees are. 0: none.', lamps: 'How far apart the places for lamps are on each side. 0: none.',
    cars: 'The share of the spaces along the curbs that are places for a car, from 0 to 1.',
    near: 'With `detail lod`: from here, houses are drawn as flat panels.', far: 'With `detail lod`: from here, as plain boxes.', seed: 'Another city: other hills, other houses in another order, other cars.',
  },
};

/** The city, as a node. The node and the catalogue are both made from this. */
export const cityParts: readonly Part[] = [
  {
    type: 'c3d::city', group: 'cities',
    about: 'A city on a hill: land with a slope and hills of its own, a road graded over it with a sidewalk each side, level lots along the road and a house on every lot. It is centred on the origin, with the low side of the land toward +z.',
    kinds: cityKinds, choices: cityChoices, colors: cityColors,
    lists: {
      route: 'A road of your own in place of the kind\'s plan: places `[x, z]` along it, whose corners are rounded.',
      treePlaces: 'Where its street trees stand, in place of one every `trees`: each `[how far along the road, 1 or -1 for its side]`, and a third number if wanted for what it has done to the paving: 0 nothing, 1 the corner of the next slab lifted by a root, 2 that lip ground down, 3 the slab laid again. The sidewalk opens a well of soil round each, and a tree that is moved takes its well and its damage with it.',
      houses: 'The kinds of building its houses are, by turns: any of `building`\'s. Left out: `italianate`, `victorian`, `queenanne`, `edwardian`.',
      params: 'Options given to every house, as `building` takes them: `{"shop": 1, "awning": 1.1}`.', parts: 'Changes to the parts of every house, as `building` takes them.',
      houseColors: 'Colours given to every house, as `building` takes `colors`.',
    },
    words: { paint: '' },
    gives: {
      glass: 'The windows of its houses, for an object with low `roughness`.',
      land: 'The land alone.', streets: 'The road, its sidewalks and the slab under each lot.', houses: 'The houses alone, without their glass.', yards: 'The ground of each lot: the paving in front of each house with its driveway, the yard behind it, and the fences between yards.',
      lots: 'The lots as places: each its middle, the way its front looks (`side`) and its width and depth (`lot`), and with `build lots` how the city would build on them (`row`): `buildingRow` then stands the city\'s own houses from them. `copy` takes them too.',
      sites: 'Where each house stands: the middle of the house, the way its front looks (`side`), and its `width` and `depth` as data. `copy` with `type building` makes one at each.',
      grid: 'The heights of the land as it was left, for `ground`\'s `relief`, `drape`\'s `heightfield` and `scatter`.',
      route: 'The middle of the road as a curve, at the road\'s height.',
      trees: 'Places for street trees: each in the soil of its own well in the sidewalk, by the curb.', lamps: 'Places for lamps, each turned to the road.', parking: 'Places for cars at the curb, each along the road and tilted as it is.',
    },
    tables: [{
      title: 'Data', about: 'Every place a city gives carries data in its `attributes`, for `copy` to bind a setting to and `attributeSet` to reckon with:',
      rows: {
        seed: 'A whole number of its own, the same for the same city: bind it to a node\'s `seed` and no two copies are alike.',
        station: 'How far along the road it is, from the road\'s start.', way: '1 on the left of the road, -1 on its right.',
        'lot, order': 'On `lots`: the lot\'s own number, from where it is along the road and on which side, and its place in the order the lots are built on.',
        height: 'On `lots` and `sites`: the height the lot is level at.', slope: 'On `lots`, `sites` and `parking`: how steeply the road climbs there.',
        'width, depth': 'On `sites`: the size of the house that fits the lot.',
        'wear, root': 'On `trees`: what the tree has done to the paving by it (0 nothing, 1 a slab\'s corner lifted, 2 that lip ground down, 3 the slab laid again), and which way along the road its root runs (1 or -1); and where it has worn the paving, `heading`: the way that root runs, as an angle from +x toward +z, which a `stand` turns its tree to.',
      },
    }],
    make: (props: Props, node: string) => {
      const built = cityBuilt(props, node);
      const drawn = props.land === 'none' ? [built.streets, built.yards, built.houses] : [built.land, built.streets, built.yards, built.houses];
      return { ...built, geometry: { kind: 'merge', geometries: drawn } };
    },
  },
];
