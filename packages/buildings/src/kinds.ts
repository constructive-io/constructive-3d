/**
 * The building kinds: each a set of rules, the numbers they read, and the parts and colours that finish them.
 *
 * A number is fixed (`3`) or a range (`[2.9, 3.3]`) the seed picks from. `palettes` are sets of colours that go
 * together; the seed picks one. A part's colour can name one of those colours with `@`, as in `"@Wall"`.
 */
export interface BuildingKind {
  readonly width: number | readonly [number, number];
  readonly depth: number | readonly [number, number];
  /** A whole number of floors above the ground floor. */
  readonly floors: number | readonly [number, number];
  readonly params: Readonly<Record<string, number | readonly [number, number]>>;
  readonly rules: readonly string[];
  /** Sets of colours that go together, each with a name. The seed picks one; a building's `paint` names one. */
  readonly palettes: Readonly<Record<string, Readonly<Record<string, string>>>> | readonly Readonly<Record<string, string>>[];
  readonly parts: Readonly<Record<string, Readonly<Record<string, string | number>>>>;
  /** What the kind is, in a sentence or two: where and when, and what marks it. */
  readonly about?: string;
  /** What each of `params` changes, by name. */
  readonly notes?: Readonly<Record<string, string>>;
  /**
   * The `params` that are not how the house was built but what was done to it since: what stands at its back, a
   * garage cut in under the bay. A building's `history` draws these, and its paint, apart from the rest.
   */
  readonly later?: readonly string[];
}

/** What the numbers that several kinds share change. A number that is an option is on from 0.5. */
const said = {
  base: 'The height of the ground floor.',
  storey: 'The height of each floor above the ground floor.',
  crown: 'The height of the cornice across the top.',
  out: 'How far the bay stands out from the wall.',
  cant: 'How much narrower the bay\'s front is at each end than its foot: the slant of its sides.',
  balusters: 'From 0.5, a rail on balusters each side of the steps; below it, plain walls.',
  garage: 'From 0.5, a garage door under the bay; below it, a small window.',
} as const;

/** An opening in a run of wall: a window of a given size with wall round it. */
const hole = (name: string, part: string, width: number, sill: number, height: number) => [
  `${name} = split(x) { ~1: Wall | ${width}: ${name}Up | ~1: Wall }`,
  `${name}Up = split(y) { ${sill}: Wall | ${height}: ${part} | ~1: Wall }`,
];
/** What every painted house has besides its paint. */
const common = { Glass: '#566b78', Tile: '#57493d', Lead: '#5b5e5d', Tin: '#a4a6a2', Footing: '#9a978f', Paving: '#a7a49c', Cell: '#182338', Brick: '#8a4f3d', Step: '#b3aea4' };
const painted = (paint: Record<string, string>): Record<string, string> => ({ ...common, Side: paint.Wall, Shingle: paint.Wall, ...paint });

/**
 * Paint schemes for San Francisco's wooden houses, after the "painted ladies": a body colour (`Wall`), a trim, two
 * accents that pick out panels and brackets, the sashes, and gold for the small things: capitals, finials, discs.
 */
export const paintedLadies: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  teal: painted({ Wall: '#2f6b73', Trim: '#efe6cf', Accent: '#1f4a57', Accent2: '#2e5fa3', Sash: '#7b2d3a', Gold: '#d9a441', Door: '#3a3352', Base: '#2a5a62' }),
  sage: painted({ Wall: '#9aa88a', Trim: '#f1ead6', Accent: '#b5483c', Accent2: '#3f6f7a', Sash: '#5a2a2a', Gold: '#d6a03c', Door: '#6b2f2a', Base: '#8a977c' }),
  terracotta: painted({ Wall: '#b5533c', Trim: '#4a5b7a', Accent: '#c9a24a', Accent2: '#8a9a5b', Sash: '#7a2a2a', Gold: '#d9b25a', Door: '#2f3a4f', Base: '#7a3a2e', Shingle: '#b85f45' }),
  cream: painted({ Wall: '#d9d3a6', Trim: '#f3ecd2', Accent: '#e8dfbd', Accent2: '#c9c08f', Sash: '#3a2a2a', Gold: '#d4af37', Door: '#3a2f2a', Base: '#cfc89b' }),
  dove: painted({ Wall: '#e6e6e2', Trim: '#7d8794', Accent: '#b84a4f', Accent2: '#4f6f9a', Sash: '#b84a4f', Gold: '#b84a4f', Door: '#5f6a78', Base: '#8a929c' }),
  lavender: painted({ Wall: '#b8a5c2', Trim: '#f4f0f2', Accent: '#7a5a8c', Accent2: '#d9b8c9', Sash: '#5c3a6e', Gold: '#e3c56a', Door: '#4a3458', Base: '#a593b0' }),
  olive: painted({ Wall: '#a3a58c', Trim: '#f0ecdd', Accent: '#8a8c74', Accent2: '#6f7a5a', Sash: '#2f2a26', Gold: '#c9b36a', Door: '#3a332c', Base: '#93957e' }),
  butter: painted({ Wall: '#e6cf7a', Trim: '#f7f2e2', Accent: '#b5483c', Accent2: '#7a8a5a', Sash: '#5a2a2a', Gold: '#d9a441', Door: '#2f4a3a', Base: '#b9a765' }),
  sky: painted({ Wall: '#9db7cf', Trim: '#f5f3ec', Accent: '#3f5f8a', Accent2: '#c9d6e3', Sash: '#2f3f5a', Gold: '#d9b25a', Door: '#7a2f2f', Base: '#8a9db0' }),
  plum: painted({ Wall: '#6a4a5e', Trim: '#e9dcc8', Accent: '#a8552f', Accent2: '#3f6f6a', Sash: '#2a1f2a', Gold: '#d9a441', Door: '#2f3f3a', Base: '#573d4d' }),
  midnight: painted({ Wall: '#2f3a52', Trim: '#e8e2d0', Accent: '#8a2f3a', Accent2: '#c9a24a', Sash: '#1f1f26', Gold: '#d9b25a', Door: '#8a2f3a', Base: '#283247' }),
  rose: painted({ Wall: '#c98a8a', Trim: '#f6efe6', Accent: '#7a3a4a', Accent2: '#8fa9a0', Sash: '#4a2a32', Gold: '#e0bf6a', Door: '#3a3352', Base: '#b07a7a' }),
};

/** The quieter paint of the houses built after 1906: a body, a pale trim and one accent. */
export const edwardianPaints: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  ivory: painted({ Wall: '#e3d9c3', Trim: '#f7f3ea', Accent: '#cfc3a8', Accent2: '#b9ad92', Sash: '#3f3a36', Gold: '#cfc3a8', Door: '#3f3a36', Base: '#b9b2a2' }),
  fog: painted({ Wall: '#c3cbc0', Trim: '#f4f2ea', Accent: '#a9b4a6', Accent2: '#8f9a8c', Sash: '#2f3a34', Gold: '#a9b4a6', Door: '#5a2f2a', Base: '#9da39a' }),
  sand: painted({ Wall: '#d5bfa8', Trim: '#f6efe4', Accent: '#bfa58a', Accent2: '#8a5a44', Sash: '#5a2f2a', Gold: '#bfa58a', Door: '#2f3f4a', Base: '#a99a88' }),
  slate: painted({ Wall: '#8f9db0', Trim: '#f3f3ee', Accent: '#6f7d92', Accent2: '#c9a24a', Sash: '#1f2a3a', Gold: '#c9a24a', Door: '#3a2f2f', Base: '#7a8696' }),
  mint: painted({ Wall: '#bcd2c0', Trim: '#fbf9f2', Accent: '#8a9a8c', Accent2: '#5f7f6a', Sash: '#274a3a', Gold: '#8a9a8c', Door: '#274a3a', Base: '#a3b5a6' }),
  brick: painted({ Wall: '#a65f4a', Trim: '#f1e9d8', Accent: '#8a4a3a', Accent2: '#d9c9a8', Sash: '#2a2422', Gold: '#d9c9a8', Door: '#2a2422', Base: '#8a4f3d' }),
  white: painted({ Wall: '#eeeae0', Trim: '#fbf9f4', Accent: '#dcd6c8', Accent2: '#b5b0a4', Sash: '#26282c', Gold: '#dcd6c8', Door: '#26282c', Base: '#cfcabd' }),
};

/** The rules the three Victorian kinds share: the stoop and the door behind a porch, the garage under the bay. */
const stoop = (sideFloor = 'split(y) { 0.18: Belt | ~1: SideHole }') => [
  'Belt = extrude(0.07) Trim',
  'EntrySide = split(y) { base: Stoop | storey: EntryFloor | ~storey: SideFloor * | crown: Crown }',
  'Stoop = split(x) { ~1: Base | 1.9: Stairs | ~1: Base }',
  'EntryFloor = split(y) { 0.18: Belt | ~1: EntryWall }',
  'EntryWall = split(x) { ~1: Wall | 1.9: EntryBay | ~1: Wall }',
  'EntryBay = split(y) { 3.15: Porch | ~1: Wall }',
  'Porch = Portico split(x) { 0.32: Wall | ~1: DoorUp | 0.32: Wall }',
  'DoorUp = split(y) { 2.75: Door | ~1: Wall }',
  'SideFloor = ' + sideFloor,
  // Under the bay, a garage door, or where there is none a small window.
  'GarageWall ? garage > 0.5 = split(x) { ~1: Base | 2.5: GarageUp | ~1: Base }',
  'GarageWall = split(x) { ~1: Base | 1: CellarUp | ~1: Base }',
  'GarageUp = split(y) { 2.1: Garage | ~1: Base }',
  'CellarUp = split(y) { 1: Base | 0.9: Cellar | ~1: Base }',
];
/**
 * The back of a painted house. Nothing of the front's ornament is here, and nothing of its order either: the back
 * is what a century of owners built on, and each thing built on has a use. The house stops short of the back of
 * its lot, and behind it stands one of four things, by `rear`:
 *
 * - flats: a service wing narrower than the house and a floor lower, under a flat roof with a cap; in the court
 *   beside it a landing at the first floor, a glazed door onto it and a flight of steps down to the yard;
 * - an enclosed porch the width of the house, one floor up on a boarded base, under a lean-to roof: the posts of
 *   the porch it was still stand, with windows in groups between them over a sill, and one end boarded in;
 * - a kitchen built out over part of the width under a lean-to roof, with a pair of windows to the yard, and in
 *   the recess beside it the back door, a small landing and steps;
 * - nothing built on: glazed doors at the first floor onto a deck, and from the deck's end a flight down along
 *   the house's own wall.
 *
 * Every one has a door at the level of the yard. The windows over what is built on stand clear of its roof.
 * `hand` says which side the wing, the steps and the downpipe are on. `height` is the house's height, as its own
 * rules reckon it, `top` what its rules call its roof, and `gable` whether that roof ends in a gable at the back.
 */
const back = (height: string, top: string, gable = false, hidden = false) => [
  // A lot that is not a rectangle is built on whole, with a plain wall for a back.
  `Lot ? outlined > 0 = extrude(${height}) Whole`,
  `Whole = comp { front: Front | side: Side | top: ${top} }`,
  'Lot ? rear < 1 = split(y) { ~1: MainLot | tail: TailLot }',
  'Lot ? rear < 2 = split(y) { ~1: MainLot | tail * 0.62: SunLot }',
  'Lot ? rear < 3 = split(y) { ~1: MainLot | tail * 0.72: KitchenTail }',
  'Lot = split(y) { ~1: MainLot | tail * 0.5: Nil }',
  // A square front can hide a roof of two slopes: the front is a wall as high as its cornice, and behind it the
  // house is lower, under a long ridge running back, with the roof's own end to the yard.
  ...(hidden ? [
    `MainLot ? ridge < 0.55 = extrude(${height}) Mass`,
    'MainLot = split(y) { 0.45: FaceLot | ~1: BodyLot }',
    `FaceLot = extrude(${height}) Face`,
    'Face = comp { front: Front | back: Rear | side: Side | top: Coping }',
    'Coping = extrude(0.05) Tin',
    `BodyLot = extrude(${height} - crown + 0.1) Body`,
    // At a street corner the lower house behind the front has its windows to the cross street too.
    'Body ? corner > 1.5 = comp { back: BodyBack | left: Side | right: BodyFlank | top: LowTop }',
    'Body ? corner > 0.5 = comp { back: BodyBack | left: BodyFlank | right: Side | top: LowTop }',
    'BodyFlank = split(y) { base: Base | ~storey: FlankFloor * }',
    'Body = comp { back: BodyBack | side: Side | top: LowTop }',
    // Mostly the roof ends in a gable at the back; now and then it is hipped, and the back wall is level.
    'BodyBack ? ridge > 0.84 = BackBody',
    'BodyBack = BackBody [ move(0, h, 0.02) size(w, 3, 0) LowEnd ]',
    'LowTop ? ridge > 0.84 = LowHip [ place(w * 0.62, h * 0.3, 0.75, 0.6) Stack ]',
    'LowTop = LowGable [ place(w * 0.62, h * 0.3, 0.75, 0.6) Stack ]',
  ] : [`MainLot = extrude(${height}) Mass`]),
  // A board up each corner, as the front has.
  // Under a roof of two slopes the back has the roof's own end: boards, a small window, a plain board up each slope.
  gable ? 'Back = BackBody [ move(0, h, 0.02) size(w, 3, 0) BackGable ]' : 'Back = BackBody',
  // Along the foot of every wall at the back, the top of the foundation: a sill under each door.
  'BackBody = split(x) { 0.12: BackCorner | ~1: BackWall | 0.12: BackCorner } [ size(w, 0.24, 0) extrude(0.035) Footing ]',
  'BackCorner = extrude(0.03) Trim',
  'BackWall ? rear < 1 = WingSide',
  'BackWall ? rear < 2 = Floors',
  'BackWall ? rear < 3 = KitchenSide',
  'BackWall = Open',
  // The wall over something built on: blind as high as the floor above it, then a window or two at every floor.
  // A sill is 0.95 over its floor, so it is clear of any roof that stops near the floor.
  ...(hidden ? [
    'Floors ? ridge < 0.55 = split(y) { base + storey: Rear | ~storey: BackFloor * | crown: Rear }',
    'Floors = split(y) { base + storey: Rear | ~storey: BackFloor * | 0.1: Rear }',
  ] : [
    'Floors = split(y) { base + storey: Rear | ~storey: BackFloor * | crown: Rear }',
  ]),
  'BackFloor = split(x) { ~3.4: BackBay * }',
  'BackBay = split(x) { ~1: Rear | 1: BackWindowUp | ~1: Rear }',
  'BackWindowUp = split(y) { 0.95: Rear | 1.7: BackWindow | ~1: Rear }',
  'SmallWindowUp = split(y) { 1.25: Rear | 1.1: BackWindow | ~1: Rear }',
  'BackDoorUp = split(y) { 2.05: BackDoor | ~1: Rear }',
  // A door to the yard has a slab of paving outside it.
  'YardDoorUp = split(y) { 2.05: BackDoor | ~1: Rear } [ move(0 - 0.2, 0, 0) size(w + 0.4, 0.05, 0) extrude(1.1) Paving ]',
  'GlazedUp = split(y) { 2.3: GlazedDoors | ~1: Rear }',
  // A downpipe: a box at the roof's edge that the water falls into, a pipe standing off the wall under it, and a
  // shoe at its foot that turns the water out onto the ground. Under
  // a roof of two slopes the water goes to the sides, and the back has none.
  ...(gable ? ['Pipe = Rear'] : ['Pipe = Rear [ split(y) { 0.1: Shoe | ~1: Down | 0.3: Hopper } ]', 'Down = move(0.02, 0, 0.03) size(0.08, h, 0) extrude(0.08) Lead', 'Shoe = move(0.02, 0, 0.03) size(0.08, h, 0) extrude(0.24) Lead', 'Hopper = extrude(0.17) Lead']),
  'Board = extrude(0.03) Trim',
  'Sill = extrude(0.07) Trim',
  'Post = extrude(0.1) Trim',
  'Beam = extrude(0.12) Trim',

  // Flats: the service wing, and the court beside it.
  'TailLot ? hand < 0.5 = move(w * (1 - wing), 0, 0) size(w * wing, h, 0) WingLot',
  'TailLot = size(w * wing, h, 0) WingLot',
  'WingLot = extrude(base + storey * (floors - 1) + 0.3) Wing',
  // The wall on the lot line is blind; the one to the court has a window at each floor.
  'Wing ? hand < 0.5 = comp { back: WingBack | left: WingIn | right: Rear | top: WingRoof }',
  'Wing = comp { back: WingBack | left: Rear | right: WingIn | top: WingRoof }',
  'WingBack = split(x) { 0.1: Board | ~1: WingWall | 0.1: Board } [ size(w, 0.24, 0) extrude(0.035) Footing ]',
  'WingWall = split(y) { base: WingLow | ~storey: BackFloor * | 0.3: Cap }',
  'Cap = extrude(0.06) Trim',
  'WingLow = split(x) { ~1: Rear | 0.95: YardDoorUp | ~1.4: Rear }',
  'WingIn = split(y) { base: Rear | ~storey: WingFloor * | 0.3: Cap }',
  'WingFloor = split(x) { ~1: Rear | 0.8: SmallWindowUp | ~1: Rear }',
  'WingSide ? hand < 0.5 = split(x) { width * wing - 0.12: Hidden | 0.12: Pipe | ~1: Court }',
  'WingSide = split(x) { ~1: Court | 0.12: Pipe | width * wing - 0.12: Hidden }',
  ...(hidden ? [
    'Hidden ? ridge < 0.55 = split(y) { base + storey * (floors - 1): Rear | ~storey: BackFloor * | crown: Rear }',
    'Hidden = split(y) { base + storey * (floors - 1): Rear | ~storey: BackFloor * | 0.1: Rear }',
  ] : [
    'Hidden = split(y) { base + storey * (floors - 1): Rear | ~storey: BackFloor * | crown: Rear }',
  ]),
  ...(hidden ? [
    'Court ? ridge < 0.55 = split(y) { base: CourtLow | storey: CourtFloor | ~storey: BackFloor * | crown: Rear }',
    'Court = split(y) { base: CourtLow | storey: CourtFloor | ~storey: BackFloor * | 0.1: Rear }',
  ] : [
    'Court = split(y) { base: CourtLow | storey: CourtFloor | ~storey: BackFloor * | crown: Rear }',
  ]),
  'CourtLow = Rear CourtDeck',
  'CourtFloor = split(x) { ~1: Rear | 1.1: GlazedUp | ~1: Rear }',

  // The enclosed porch.
  'SunLot = extrude(base + storey * 0.9) Sun',
  'Sun = comp { back: SunBack | side: SunEnd | top: SunRoof }',
  'SunBack = split(y) { base: SunLow | 0.16: Board | 0.7: SunApron | 0.07: Sill | ~1: SunUpper | 0.26: Beam }',
  'SunLow ? hand < 0.5 = split(x) { ~1: Rear | 0.95: YardDoorUp | ~2.4: Rear }',
  'SunLow = split(x) { ~2.4: Rear | 0.95: YardDoorUp | ~1: Rear }',
  // The boards under the glass, the old posts carried down through them.
  'SunApron ? hand < 0.5 = split(x) { 0.2: Post | 1.5: Rear | 0.2: Post | ~2.3: ApronBay * }',
  'SunApron = split(x) { 0.2: Post | ~2.3: ApronBay * | 1.5: Rear | 0.2: Post }',
  'ApronBay = split(x) { ~1: Rear | 0.2: Post }',
  // Windows in groups between the posts; one end boarded in, for a cupboard or the side of a wash house.
  'SunUpper ? hand < 0.5 = split(x) { 0.2: Post | 1.5: Rear | 0.2: Post | ~2.3: SunBay * }',
  'SunUpper = split(x) { 0.2: Post | ~2.3: SunBay * | 1.5: Rear | 0.2: Post }',
  'SunBay = split(x) { ~0.72: SunWindow * | 0.2: Post }',
  'SunEnd = split(y) { base + 0.86: Rear | 0.07: Sill | ~1: SunEndBand | 0.26: Beam }',
  'SunEndBand = split(x) { 0.2: Post | ~0.72: SunWindow * | 0.2: Post }',

  // The kitchen built out, and the recess beside it.
  'KitchenTail ? hand < 0.5 = move(w * (1 - wing), 0, 0) size(w * wing, h, 0) KitchenLot',
  'KitchenTail = size(w * wing, h, 0) KitchenLot',
  'KitchenLot = extrude(base + storey * 0.88) Kitchen',
  'Kitchen ? hand < 0.5 = comp { back: KitchenBack | left: KitchenIn | right: Rear | top: SunRoof }',
  'Kitchen = comp { back: KitchenBack | left: Rear | right: KitchenIn | top: SunRoof }',
  'KitchenBack = split(x) { 0.1: Board | ~1: KitchenWall | 0.1: Board } [ size(w, 0.24, 0) extrude(0.035) Footing ]',
  'KitchenWall = split(y) { base: KitchenLow | 0.14: Board | 0.8: Rear | 0.07: Sill | 1.45: KitchenRow | ~1: Rear }',
  'KitchenLow = split(x) { ~1: Rear | 0.95: YardDoorUp | ~1: Rear }',
  // A pair of windows, as one opening with a post between.
  'KitchenRow = split(x) { ~1: Rear | 0.95: BackWindow | 0.1: Post | 0.95: BackWindow | ~1: Rear }',
  'KitchenIn = split(y) { base + 0.94: Rear | 1.2: KitchenInRow | ~1: Rear }',
  'KitchenInRow = split(x) { ~1: Rear | 0.7: BackWindow | ~1: Rear }',
  'KitchenSide ? hand < 0.5 = split(x) { width * wing - 0.12: Floors | 0.12: Pipe | ~1: Recess }',
  'KitchenSide = split(x) { ~1: Recess | 0.12: Pipe | width * wing - 0.12: Floors }',
  ...(hidden ? [
    'Recess ? ridge < 0.55 = split(y) { base: RecessLow | storey: RecessFloor | ~storey: BackFloor * | crown: Rear }',
    'Recess = split(y) { base: RecessLow | storey: RecessFloor | ~storey: BackFloor * | 0.1: Rear }',
  ] : [
    'Recess = split(y) { base: RecessLow | storey: RecessFloor | ~storey: BackFloor * | crown: Rear }',
  ]),
  'RecessLow = Rear StepDeck',
  'RecessFloor = split(x) { ~1: Rear | 0.95: BackDoorUp | ~1: Rear }',

  // Nothing built on: a deck, and its flight down along the house's own wall.
  'Open ? hand < 0.5 = split(x) { 0.15: Rear | 2.8: DeckWall | ~1: StairWall | 0.12: Pipe | 0.15: Rear }',
  'Open = split(x) { 0.15: Rear | 0.12: Pipe | ~1: StairWallLeft | 2.8: DeckWallLeft | 0.15: Rear }',
  ...(hidden ? [
    'DeckWall ? ridge < 0.55 = split(y) { base: DeckLow | storey: DeckFloor | ~storey: TierFloor * | crown: Rear } TierPosts',
    'DeckWall = split(y) { base: DeckLow | storey: DeckFloor | ~storey: TierFloor * | 0.1: Rear } TierPosts',
  ] : [
    'DeckWall = split(y) { base: DeckLow | storey: DeckFloor | ~storey: TierFloor * | crown: Rear } TierPosts',
  ]),
  ...(hidden ? [
    'DeckWallLeft ? ridge < 0.55 = split(y) { base: DeckLowLeft | storey: DeckFloor | ~storey: TierFloor * | crown: Rear } TierPosts',
    'DeckWallLeft = split(y) { base: DeckLowLeft | storey: DeckFloor | ~storey: TierFloor * | 0.1: Rear } TierPosts',
  ] : [
    'DeckWallLeft = split(y) { base: DeckLowLeft | storey: DeckFloor | ~storey: TierFloor * | crown: Rear } TierPosts',
  ]),
  // Some decks have had a screen put up on the neighbour's side.
  'DeckLow ? screen > 0.62 = Rear DeckRightScreen',
  'DeckLow = Rear DeckRight',
  'DeckLowLeft ? screen > 0.62 = Rear DeckLeftScreen',
  'DeckLowLeft = Rear DeckLeft',
  'DeckFloor = split(x) { ~1: Rear | 1.7: GlazedUp | ~1: Rear }',
  // Flats: every floor has its own door at the back, a landing outside it, and a flight of two halves down to the
  // landing below. Posts from the ground carry the landings.
  'TierFloor ? tier < 0.4 = BackFloor',
  // (The ground floor and the first floor are the first two pieces of this wall.)
  'TierFloor ? index < 3 = TierDoor [ move(0, 0 - 0.2, 0) size(w, 0.2, 0) TierDeck ] [ move(1.12, 0 - storey, 1.5) size(0.82, storey, 0) TierStair ]',
  'TierFloor ? index < 4 = TierDoor [ move(0, 0 - 0.2, 0) size(w, 0.2, 0) TierDeck ] [ move(1.12, 0 - storey, 1.5) size(0.82, storey, 0) TierStairTwo ]',
  'TierFloor = TierDoor [ move(0, 0 - 0.2, 0) size(w, 0.2, 0) TierDeck ] [ move(1.12, 0 - storey, 1.5) size(0.82, storey, 0) TierStairThree ]',
  // The door is at one side of its landing and the flights come up at the other, so nothing crosses it.
  'TierDoor = split(x) { 0.12: Rear | 0.95: BackDoorUp | ~1: Rear }',
  'TierPosts ? tier < 0.4 = Nil',
  // The posts run from the ground past every landing to a beam over the top one, and a roof on it.
  'TierPosts = [ move(0, 0, 1.38) size(0.12, h - crown - storey + 2.3, 0) extrude(0.12) Trim ] [ move(w - 0.12, 0, 1.38) size(0.12, h - crown - storey + 2.3, 0) extrude(0.12) Trim ]'
    + ' [ move(0, h - crown - storey + 2.3, 1.38) size(w, 0.16, 0) extrude(0.12) Trim ] [ move(0 - 0.12, h - crown - storey + 2.46, 0) size(w + 0.24, 0.05, 0) extrude(1.7) Tile ]',
  ...(hidden ? [
    'StairWall ? ridge < 0.55 = split(y) { base: StairLow | ~storey: BackFloor * | crown: Rear }',
    'StairWall = split(y) { base: StairLow | ~storey: BackFloor * | 0.1: Rear }',
  ] : [
    'StairWall = split(y) { base: StairLow | ~storey: BackFloor * | crown: Rear }',
  ]),
  ...(hidden ? [
    'StairWallLeft ? ridge < 0.55 = split(y) { base: StairLowLeft | ~storey: BackFloor * | crown: Rear }',
    'StairWallLeft = split(y) { base: StairLowLeft | ~storey: BackFloor * | 0.1: Rear }',
  ] : [
    'StairWallLeft = split(y) { base: StairLowLeft | ~storey: BackFloor * | crown: Rear }',
  ]),
  // The door to the yard is by the deck, where the flight overhead is highest.
  'StairLow = split(x) { 0.4: Rear | 0.95: YardDoorUp | ~1: Rear }',
  'StairLowLeft = split(x) { ~1: Rear | 0.95: YardDoorUp | 0.4: Rear }',
  // At a street corner one side is to the cross street: a window at each floor along it, over the same base.
  'Mass ? corner > 1.5 = comp { front: Front | back: Back | left: Side | right: Flank | top: ' + top + ' }',
  'Mass ? corner > 0.5 = comp { front: Front | back: Back | left: Flank | right: Side | top: ' + top + ' }',
  'Flank = split(y) { base: Base | ~storey: FlankFloor * | crown: Side }',
  'FlankFloor = split(y) { 0.18: FlankBelt | ~1: FlankWall }',
  'FlankBelt = extrude(0.07) Trim',
  'FlankWall = split(x) { ~3: SideHole * }',
];
/** What is built on at the back, as settings of the house. */
const rear = { rear: [0, 4], hand: [0, 1], tail: [3.6, 4.8], wing: [0.5, 0.62], flip: [0, 1], stack: [0, 3], light: [0, 1], reroof: [0, 1], ridge: [0, 1], roofdeck: [0, 1], solar: [0, 1], dish: [0, 1], unit: [0, 1], escape: [0, 1], screen: [0, 1], tier: 0 } as const;
/** What an owner changes: the back, the garage, the rail of the steps. The builder chose the rest. */
const later = ['rear', 'hand', 'tail', 'wing', 'garage', 'balusters', 'stack', 'reroof', 'entry', 'roofdeck', 'solar', 'dish', 'unit', 'escape', 'screen'] as const;
const rearNotes = {
  rear: 'What is built on at the back. Below 1, flats: a service wing with a landing and steps in the court beside it. Below 2, an enclosed porch under a lean-to roof. Below 3, a kitchen built out over part of the width, with the back door in the recess. From 3, a deck with steps down along the wall.',
  corner: 'A house at a street corner has a side to the cross street, with a window at each floor along it: 1, its left side; 2, its right. 0: a wall on each lot line, as in a row.',
  hand: 'Below 0.5, the wing, the steps and the downpipe at the back are on the other side.',
  tail: 'How much of the depth of the lot the wing at the back takes; a kitchen or a porch takes less, and a deck less again.',
  wing: 'The width of the wing or the kitchen at the back, as a share of the house.',
  stack: 'What became of the chimneys. Below 0.7 the parlour\'s stands as built; below 1.3 it has a metal cap over its flues; below 2.2 it was cut down and capped; above that it is gone. Below 0.9 the kitchen\'s still stands; above, a metal flue took its place.',
  ridge: 'From 0.55, in the kinds with a square front, the front hides a roof of two slopes: a long low ridge runs back behind the cornice, and the back of the house is that roof\'s end.',
  reroof: 'What a flat roof is covered with, oldest to newest. Below 0.3, stones in tar, patched and stained; below 0.6, rolls with a mineral face; below 0.85, a grey sheet; above that a white one under a new cap.',
  roofdeck: 'From 0.6, a hatch onto the roof; from 0.84, a small house over the head of the stair and a railed deck.',
  solar: 'From 0.7, rows of panels at the front of a flat roof, if the roof is not an old one.',
  escape: 'A fire escape on the front, an iron platform at each floor over the door and ladders between: from 0.9, on Edwardian flats of three floors or more. Most rows have none. (A house has its back stairs for a second way out.)',
  tier: 'From 0.4, in flats, every upper floor has a door at the back, a landing, and stairs down to the landing below.',
  screen: 'From 0.62, a deck at the back has a screen of boards on the neighbour\'s side.',
  dish: 'From 0.78, a dish on a pole at the back of a flat roof.',
  unit: 'From 0.72, the outside box of a heater on a flat roof, if the roof is not an old one.',
  light: 'What lights the stair. From 0.35, a skylight; from 0.7 it is the old kind, a small glazed roof of two slopes.',
  flip: 'Below 0.5, the door is on one side of the front and the bay on the other; from 0.5, the other way round. A builder\'s pair of houses are each other\'s mirror.',
} as const;
/** What stands on a roof: the chimney as its history left it, a skylight over the stair, and the vents of the drains and the furnace. */
const roofRules = [
  // A bay has a top and a bottom: a lid of metal that throws a line of shadow, and a moulding hanging under it.
  'BayCap = extrude(0.06) Lead',
  'BayFoot = extrude(0.1) Trim',
  // Where a cornice ends at the corner of the house it ends in a block, deeper at its top, and not in a sawn edge.
  'CrownEnd = Crown EndBlock',
  'EndBlock = split(y) { ~1: extrude(0.3) Trim | 0.22: extrude(0.7) Trim }',
  // The covering: where the water leaves it is the house's hand, and what it is made of is the house's history.
  'RoofCover ? hand < 0.5 = CoverL',
  'RoofCover = CoverR',
  ...['L', 'R'].flatMap(side => [
    `Cover${side} ? reroof < 0.3 = Gravel${side}`, `Cover${side} ? reroof < 0.6 = Mineral${side}`,
    `Cover${side} ? reroof < 0.85 = Membrane${side}`, `Cover${side} = White${side}`,
  ]),
  // The stair is behind the front door, and the light over it; the parlour's fireplace is on the other wall.
  'StairSide ? flip < 0.5 = [ place(0.45, h * 0.36, 1.1, 1.9) Sky ] [ place(0.4, h * 0.6, 1.5, 2.5) Access ] [ place(w - 1.3, h * 0.2, 0.75, 0.6) Stack ]',
  'StairSide = [ place(w - 1.55, h * 0.36, 1.1, 1.9) Sky ] [ place(w - 1.9, h * 0.6, 1.5, 2.5) Access ] [ place(0.55, h * 0.2, 0.75, 0.6) Stack ]',
  // The kitchen and the bathroom are at the back, on the side the wing is: their drains' vents, the fan's outlet,
  // and the flue of the range, or of the heater that took its place.
  'WetSide ? hand < 0.5 = [ place(w - 1.1, h * 0.84, 0.1, 0.1) Vent ] [ place(w - 1.8, h * 0.9, 0.1, 0.1) Vent ] [ place(w - 1.2, h * 0.94, 0.3, 0.3) Fan ] [ place(w - 1, h * 0.8, 0.5, 0.5) KitchenStack ]',
  'WetSide = [ place(1, h * 0.84, 0.1, 0.1) Vent ] [ place(1.7, h * 0.9, 0.1, 0.1) Vent ] [ place(0.9, h * 0.94, 0.3, 0.3) Fan ] [ place(0.5, h * 0.8, 0.5, 0.5) KitchenStack ]',
  // Whoever paid for a new roof had the old chimney taken down to a stub while the roofers were there.
  'Stack ? stack < 0.7 = OldStack',
  'OldStack ? reroof > 0.85 = Stub',
  'OldStack = Chimney',
  'Stack ? stack < 1.3 = CappedChimney',
  'Stack ? stack < 2.2 = Stub',
  'Stack = Nil',
  'KitchenStack ? stack < 0.9 = SmallChimney',
  'KitchenStack = Flue',
  'Fan ? reroof < 0.45 = Mushroom',
  'Fan = Cowl',
  // A skylight: flashing round its foot, a box standing at the opening, a metal frame on that, and the glass in it.
  // Or the old kind, a small glazed roof of two slopes on the box, its panes between bars.
  'Sky ? light < 0.35 = Nil',
  'Sky ? light < 0.7 = [ extrude(0.025) Lead ] [ inset(0.1) extrude(0.24) SkyBox ]',
  'Sky = [ extrude(0.025) Lead ] [ inset(0.1) extrude(0.3) LanternBox ]',
  'SkyBox = comp { side: Trim | top: SkyTop }',
  'SkyTop = [ extrude(0.03) Tin ] [ inset(0.06) extrude(0.035) slope(0, 0.3) Glass ]',
  'LanternBox = comp { side: Trim | top: Lantern }',
  // The way up: nothing, a hatch, or a small house over the head of the stair with a door onto a deck.
  'Access ? roofdeck > 0.84 = extrude(2.2) Pent',
  'Access ? roofdeck > 0.6 = inset(0.32) extrude(0.3) HatchBox',
  'Access = Nil',
  'HatchBox = comp { side: Tin | top: Lead }',
  'Pent = comp { back: PentDoor | front: Rear | side: Rear | top: PentRoof }',
  'PentDoor = split(x) { ~1: Rear | 0.85: BackDoorUp | ~1: Rear }',
  'Terrace ? roofdeck > 0.84 = extrude(0.14) TerraceSlab',
  'Terrace = Nil',
  'TerraceSlab = comp { side: TerraceEdge | top: Step }',
  'TerraceEdge = Lead [ size(w, 1.1, 0) TerraceRail ]',
  // Panels, in rows, tilted to the sun, on a roof someone has lately spent money on.
  // Nobody puts them on a roof that is about to be replaced.
  'Solar ? solar > 0.7 = SolarOn',
  'Solar = Nil',
  'SolarOn ? reroof > 0.45 = split(y) { ~1.75: SolarRow * }',
  'SolarOn = Nil',
  'DishSpot ? dish > 0.78 = Dish',
  'DishSpot = Nil',
  // The outside half of a heater: with a newer roof, as a rule.
  'UnitSpot ? unit > 0.72 = UnitOn',
  'UnitSpot = Nil',
  'UnitOn ? reroof > 0.4 = Unit',
  'UnitOn = Nil',
  'SolarRow = split(x) { ~1.05: SolarPanel * }',
  'SolarPanel = inset(0.04) extrude(0.05) slope(0, 0.5) Cell',
] as const;
/** A flat roof and everything on it: each thing where the rooms under it put it. */
const flatTop = 'RoofCover StairSide WetSide [ place(1.9, h * 0.05, w - 3.8, h * 0.24) Solar ] [ place(1.9, h * 0.6, w - 3.8, h * 0.22) Terrace ] [ place(w * 0.5 - 0.3, h * 0.92, 0.6, 0.6) DishSpot ] [ place(w * 0.5 - 0.45, h * 0.44, 0.9, 0.65) UnitSpot ]';
/** What a roof is covered with and what stands on it. */
const roofParts = (brick: string, parapet: number) => {
  const cover = (drain: number) => ({
    // Stones in tar, the oldest; rolls with a mineral face; a grey sheet; a white one, the newest.
    Gravel: { type: 'c3d::roof', kind: 'flat', finish: 'gravel', parapet, fall: 0.14, drain, age: 1, color: '#6e6150', wallColor: '@Wall', capColor: '#7f807a' },
    Mineral: { type: 'c3d::roof', kind: 'flat', finish: 'mineral', parapet, fall: 0.14, drain, age: 0.5, color: '@Tile', wallColor: '@Wall', capColor: '#8e8f8a' },
    Membrane: { type: 'c3d::roof', kind: 'flat', finish: 'membrane', parapet, fall: 0.14, drain, age: 0.25, color: '#8f9695', wallColor: '@Wall', capColor: '#c9cbc8', liningColor: '#6f7574' },
    White: { type: 'c3d::roof', kind: 'flat', finish: 'membrane', parapet, fall: 0.14, drain, age: 0, color: '#d6d9d3', wallColor: '@Wall', capColor: '#dfe1dd', liningColor: '#b4b8b3' },
  });
  const sided = (side: string, drain: number) => Object.fromEntries(Object.entries(cover(drain)).map(([name, part]) => [name + side, part]));
  return {
    ...sided('L', 0.06), ...sided('R', 0.94),
    Chimney: { type: 'c3d::chimney', height: 2.5, color: brick },
    CappedChimney: { type: 'c3d::chimney', height: 2.5, cap: 1, color: brick, potColor: '#6d6f6e' },
    SmallChimney: { type: 'c3d::chimney', height: 1.7, cap: 1, color: brick, potColor: '#6d6f6e' },
    Stub: { type: 'c3d::chimney', kind: 'stub', height: 0.9, color: brick, potColor: '#77797a' },
    Vent: { type: 'c3d::chimney', kind: 'flue', height: 0.55, color: '#3a3b3c' },
    Flue: { type: 'c3d::chimney', kind: 'flue', height: 1.2, color: '#8d8f8e' },
    Mushroom: { type: 'c3d::chimney', kind: 'mushroom', height: 0.42, color: '#93958f' },
    Iron: { type: 'c3d::deck', iron: 1, out: 0.85, rail: 0.95, ladder: '$storey', color: '#2a2b2d', frameColor: '#3a3b3d', railColor: '#2a2b2d', balusterColor: '#2a2b2d' },
    IronLow: { type: 'c3d::deck', iron: 1, out: 0.85, rail: 0.95, ladder: 1.5, color: '#2a2b2d', frameColor: '#3a3b3d', railColor: '#2a2b2d', balusterColor: '#2a2b2d' },
    Dish: { type: 'c3d::chimney', kind: 'dish', height: 1.15, color: '#b9bbb8' },
    Unit: { type: 'c3d::chimney', kind: 'unit', height: 0.85, color: '#b3b5b0' },
    Cowl: { type: 'c3d::chimney', kind: 'cowl', height: 0.5, color: '#a3a5a1' },
    Lantern: { type: 'c3d::roof', kind: 'gable', ridge: 'y', pitch: 30, overhang: 0.03, bars: 4, color: '@Glass', wallColor: '@Trim', gableColor: '@Glass', trimColor: '@Tin' },
    PentRoof: { type: 'c3d::roof', kind: 'shed', low: 'back', pitch: 7, overhang: 0.12, color: '@Tile', wallColor: '@Side' },
    TerraceRail: { type: 'c3d::balustrade', kind: 'square', height: 1.05, spacing: 0.13, color: '@Trim' },
  };
};
/** The parts of a back. */
const backParts = {
  // The boards of the back: plainer and wider than the front's.
  Rear: { type: 'c3d::siding', board: 0.19, color: '@Side' },
  // The side of a house that stands free of its neighbour is boarded as its back is, in wider boards.
  Side: { type: 'c3d::siding', board: 0.24, color: '@Side' },
  BackWindow: { type: 'c3d::window', trim: 0.09, sill: 0.07, depth: 0.08, glassColor: '@Glass', wallColor: '@Side', frameColor: '@Trim', sashColor: '@Sash' },
  SunWindow: { type: 'c3d::window', rows: 2, trim: 0.04, sill: 0.05, depth: 0.06, glassColor: '@Glass', wallColor: '@Trim', frameColor: '@Trim', sashColor: '@Trim' },
  BackDoor: { type: 'c3d::door', panels: 2, trim: 0.09, depth: 0.1, color: '@Door', wallColor: '@Side', frameColor: '@Trim' },
  GlazedDoors: { type: 'c3d::door', panels: 1, columns: 2, glazed: 1, trim: 0.09, frame: 0.07, depth: 0.1, color: '@Trim', glassColor: '@Glass', wallColor: '@Side', frameColor: '@Trim' },
  CourtDeck: { type: 'c3d::deck', out: 1.5, stairs: 'front', steps: 1, turn: 1, rail: 1, color: '@Step', frameColor: '@Base', postColor: '@Trim', railColor: '@Trim', balusterColor: '@Trim' },
  StepDeck: { type: 'c3d::deck', out: 1.3, stairs: 'front', steps: 1, turn: 1, rail: 1, color: '@Step', frameColor: '@Base', postColor: '@Trim', railColor: '@Trim', balusterColor: '@Trim' },
  DeckRight: { type: 'c3d::deck', out: 2.4, stairs: 'right', steps: 1, turn: 1, rail: 1, color: '@Step', frameColor: '@Base', postColor: '@Trim', railColor: '@Trim', balusterColor: '@Trim' },
  TierDeck: { type: 'c3d::deck', out: 1.5, stairs: 'front', steps: 1.64, at: 1.12, open: 1, rail: 1, color: '@Step', frameColor: '@Base', postColor: '@Trim', railColor: '@Trim', balusterColor: '@Trim' },
  TierStair: { type: 'c3d::stairs', timber: 1, under: '$base', turn: 'right', landing: 0, balusters: 1, wall: 0.09, color: '@Step', wallColor: '@Base', trimColor: '@Trim', balusterColor: '@Trim', postColor: '@Trim' },
  TierStairTwo: { type: 'c3d::stairs', timber: 1, under: '$base', lifts: 1, lift: '$storey', turn: 'right', landing: 0, balusters: 1, wall: 0.09, color: '@Step', wallColor: '@Base', trimColor: '@Trim', balusterColor: '@Trim', postColor: '@Trim' },
  TierStairThree: { type: 'c3d::stairs', timber: 1, under: '$base', lifts: 2, lift: '$storey', turn: 'right', landing: 0, balusters: 1, wall: 0.09, color: '@Step', wallColor: '@Base', trimColor: '@Trim', balusterColor: '@Trim', postColor: '@Trim' },
  DeckLeft: { type: 'c3d::deck', out: 2.4, stairs: 'left', steps: 1, turn: 1, rail: 1, color: '@Step', frameColor: '@Base', postColor: '@Trim', railColor: '@Trim', balusterColor: '@Trim' },
  DeckRightScreen: { type: 'c3d::deck', out: 2.4, stairs: 'right', steps: 1, turn: 1, rail: 1, screen: 1.8, skirtColor: '@Wall', color: '@Step', frameColor: '@Base', postColor: '@Trim', railColor: '@Trim', balusterColor: '@Trim' },
  DeckLeftScreen: { type: 'c3d::deck', out: 2.4, stairs: 'left', steps: 1, turn: 1, rail: 1, screen: 1.8, skirtColor: '@Wall', color: '@Step', frameColor: '@Base', postColor: '@Trim', railColor: '@Trim', balusterColor: '@Trim' },
  WingRoof: { type: 'c3d::roof', kind: 'flat', parapet: 0.12, color: '@Tile', wallColor: '@Side' },
  LowGable: { type: 'c3d::roof', kind: 'gable', ridge: 'y', pitch: 11, overhang: 0.1, courses: 0.32, gutter: 1, capColor: '#77797a', color: '@Tile', wallColor: '@Side', gableColor: '@Side' },
  LowHip: { type: 'c3d::roof', kind: 'hip', ridge: 'y', pitch: 11, overhang: 0.1, color: '@Tile', wallColor: '@Side' },
  LowEnd: { type: 'c3d::pediment', pitch: 11, field: 'boards', sunburst: 0, truss: 0, scrolls: 0, finial: 0, barge: 0.13, out: 0.14, returns: 0.4, window: 0, color: '@Side', trimColor: '@Trim', bargeColor: '@Trim', roofColor: '@Tile' },
  SunRoof: { type: 'c3d::roof', kind: 'shed', low: 'back', pitch: 14, overhang: 0.25, color: '@Tile', wallColor: '@Side' },
} as const;
/** The parts they share. */
const ladyParts = {
  ...backParts,
  Wall: { type: 'c3d::siding', board: 0.15, color: '@Wall' },
  // The raised basement is rendered and scored in courses as cut stone is, as San Francisco's are.
  Base: { type: 'c3d::siding', board: 0.34, bond: 0.78, color: '@Base' },
  Panel: { type: 'c3d::wallPanel', color: '@Accent', frameColor: '@Trim', motifColor: '@Accent2' },
  Stairs: { type: 'c3d::stairs', balusters: '$balusters', color: '@Step', wallColor: '@Base', trimColor: '@Trim', balusterColor: '@Trim', postColor: '@Trim', accentColor: '@Accent' },
  Garage: { type: 'c3d::door', panels: 3, columns: 4, trim: 0.09, frame: 0.05, depth: 0.36, color: '@Accent', wallColor: '@Base', frameColor: '@Trim' },
  Cellar: { type: 'c3d::window', rows: 1, columns: 2, trim: 0.08, sill: 0.06, glassColor: '@Glass', wallColor: '@Base', frameColor: '@Trim', sashColor: '@Sash' },
  ...roofParts('@Brick', 0.28),
} as const;

export const sanFrancisco: Readonly<Record<string, BuildingKind>> = {
  // San Francisco, the 1870s. A flat false front under a deep cornice on scrolled brackets; a slanted bay the full
  // height, its tall windows arched, with slim columns between them; an arched window with a hood and a keystone
  // over the door; a porch on fluted columns; blocks or a panelled board up each corner.
  italianate: {
    about: 'San Francisco, the 1870s. A flat false front under a deep cornice on scrolled brackets; a slanted bay the full height, its tall windows arched with slim columns between them; an arched window with a hood and a keystone over the door; a porch on fluted columns; a long flight of steps; boarded walls.',
    notes: { ...rearNotes, base: said.base, storey: said.storey, bay: 'The width of the bay.', out: said.out, cant: said.cant, crown: said.crown, edge: 'The width of the board up each corner.', quoins: 'From 0.5, blocks up the corners in place of a panelled board.', pairs: 'From 0.5, the cornice\'s brackets in pairs.', balusters: said.balusters, garage: said.garage },
    width: [7.4, 8.2], depth: [14, 18], floors: [2, 2],
    params: {
      ...rear,
      base: [2.4, 2.8], storey: [3.7, 4], bay: [3.3, 3.6], out: [0.7, 0.85], cant: [0.8, 0.9], crown: [1.3, 1.5], edge: 0.36,
      quoins: [0, 1], pairs: [0, 1.4], balusters: [0.2, 1], garage: [0.2, 1], corner: 0,
    },
    later,
    rules: [
      ...back('base + floors * storey + crown', 'Top', false, true),
      'Mass = comp { front: Front | back: Back | side: Side | top: Top }',
      'Front ? flip < 0.5 = split(x) { edge: Corner | ~1: EntrySide | bay: BaySide | edge: Corner }',
      'Front = split(x) { edge: Corner | bay: BaySide | ~1: EntrySide | edge: Corner }',
      'Corner ? quoins > 0.5 = split(y) { base: Base | ~0.4: Quoin * | crown: CrownEnd }',
      'Corner = split(y) { base: Base | ~1: extrude(0.05) Trim [ move(0.09, 0.3, 0.056) size(w - 0.18, h - 0.6, 0) Accent ] | crown: CrownEnd }',
      'Quoin ? index % 2 == 1 = extrude(0.07) Trim',
      'Quoin = split(x) { 0.05: Wall | ~1: extrude(0.04) Trim | 0.05: Wall }',
      'Crown = Cornice',
      ...stoop(),
      ...hole('SideHole', 'Window', 0.95, 0.7, 2.25),
      'BaySide = split(y) { base: GarageWall | ~1: BayUp }',
      'BayUp = bay(out, cant) { front: BayFace | side: BayFace | top: BayCap | bottom: BayFoot }',
      'BayFace = split(y) { ~storey: BayFloor * | crown: Crown }',
      'BayFloor = split(y) { 0.18: Belt | 0.66: Apron | ~1: BayWin | 0.3: BayHead }',
      'Apron = split(x) { 0.08: Trim | ~1: Panel | 0.08: Trim }',
      'BayWin = split(x) { 0.14: Trim | ~1: BayWindow | 0.14: Trim }',
      `Top = ${flatTop}`,
      ...roofRules,
    ],
    palettes: paintedLadies,
    parts: {
      ...ladyParts,
      Window: { type: 'c3d::window', arch: 0.5, hood: 0.22, keystone: 0.2, trim: 0.12, sill: 0.1, depth: 0.14, glassColor: '@Glass', wallColor: '@Wall', frameColor: '@Trim', trimColor: '@Trim', sashColor: '@Sash', keyColor: '@Accent' },
      BayWindow: { type: 'c3d::window', arch: 0.4, trim: 0.03, sill: 0.07, depth: 0.1, frame: 0.07, colonnettes: 0.12, keystone: 0.15, glassColor: '@Glass', wallColor: '@Trim', frameColor: '@Trim', sashColor: '@Sash', keyColor: '@Accent', capitalColor: '@Gold' },
      BayHead: { type: 'c3d::frieze', motif: 'dentils', spacing: 0.13, color: '@Trim', motifColor: '@Accent' },
      Cornice: { type: 'c3d::cornice', out: 0.55, spacing: 0.72, pairs: '$pairs', scroll: 1, frieze: 'panels', color: '@Trim', accentColor: '@Accent', bracketColor: '@Trim', dentilColor: '@Accent2' },
      Portico: { type: 'c3d::portico', out: 1, column: 0.26, pediment: 0, round: 1, flutes: 1, capital: 'corinthian', dentils: 1, color: '@Trim', accentColor: '@Accent', capitalColor: '@Gold' },
      Door: { type: 'c3d::door', bell: 1, number: '$number', transom: 0.2, arch: 0.3, panels: 3, columns: 2, trim: 0.1, depth: 0.2, color: '@Door', glassColor: '@Glass', wallColor: '@Wall', frameColor: '@Trim' },
    },
  },
  // San Francisco, the 1880s: the Stick house. A square bay the full height, with upright boards at its corners
  // that run up into the brackets; panels with sunbursts under the windows and a band of discs over them; a porch
  // on square posts with a row of spindles and a balustrade on top; and often a small gable standing over the bay.
  victorian: {
    about: 'San Francisco, the 1880s: the Stick house. A square bay the full height with upright boards at its corners; panels with sunbursts under the windows and a band of discs over them; a porch on square posts with a row of spindles and a balustrade on top; a bracketed cornice that follows the bay.',
    notes: { ...rearNotes, base: said.base, storey: said.storey, bay: 'The width of the bay.', out: said.out, crown: said.crown, gablet: 'From 0.5, a small gable with a sunburst standing over the bay.', balusters: said.balusters, garage: said.garage },
    width: [7.4, 8.4], depth: [14, 18], floors: [2, 2],
    params: {
      ...rear,
      base: [2.5, 2.9], storey: [3.5, 3.9], bay: [2.7, 3], out: [0.55, 0.7], crown: [1.1, 1.25],
      gablet: [0, 1.2], balusters: [0.2, 1], garage: [0.2, 1], corner: 0,
    },
    later,
    rules: [
      ...back('base + floors * storey + crown', 'Top', false, true),
      'Mass = comp { front: Front | back: Back | side: Side | top: Top }',
      'Front ? flip < 0.5 = split(x) { 0.2: Corner | ~1: EntrySide | bay: BaySide | 0.2: Corner }',
      'Front = split(x) { 0.2: Corner | bay: BaySide | ~1: EntrySide | 0.2: Corner }',
      'Corner = split(y) { base: Base | ~1: extrude(0.06) Trim | crown: CrownEnd }',
      'Crown = Cornice',
      ...stoop(),
      ...hole('SideHole', 'Window', 0.95, 0.72, 2.05),
      'BaySide = split(y) { base: GarageWall | ~1: BayUp }',
      'BayUp = bay(out, 0) { front: BayFace | side: BayCheek | top: BayCap | bottom: BayFoot }',
      'BayFace = split(y) { ~storey: BayFloor * | crown: BayCrown }',
      // A small gable standing over the bay, on some.
      'BayCrown ? gablet > 0.5 = Cornice [ move(0, h, 0.02) size(w, 2, 0) Gablet ]',
      'BayCrown = Cornice',
      'BayFloor = split(y) { 0.18: Belt | 0.7: Apron | ~1: BayWin | 0.36: BayHead }',
      'Stick = extrude(0.07) Trim',
      'Apron = split(x) { 0.14: Stick | ~1: Panel | 0.12: Stick | ~1: Panel | 0.14: Stick }',
      'BayWin = split(x) { 0.14: Stick | ~1: BayWindow | 0.12: Stick | ~1: BayWindow | 0.14: Stick }',
      'BayCheek = split(y) { ~storey: CheekFloor * | crown: Crown }',
      'CheekFloor = split(y) { 0.18: Belt | ~1: Wall | 0.36: BayHead }',
      `Top = ${flatTop}`,
      ...roofRules,
    ],
    palettes: paintedLadies,
    parts: {
      ...ladyParts,
      Panel: { type: 'c3d::wallPanel', motif: 'sunburst', color: '@Accent', frameColor: '@Trim', motifColor: '@Gold' },
      Window: { type: 'c3d::window', hood: 0.24, scroll: 1, pediment: 0.8, trim: 0.13, sill: 0.11, depth: 0.14, glassColor: '@Glass', wallColor: '@Wall', frameColor: '@Trim', trimColor: '@Trim', sashColor: '@Sash' },
      BayWindow: { type: 'c3d::window', trim: 0, sill: 0.07, depth: 0.1, frame: 0.07, glassColor: '@Glass', wallColor: '@Wall', frameColor: '@Trim', sillColor: '@Trim', sashColor: '@Sash' },
      BayHead: { type: 'c3d::frieze', motif: 'discs', spacing: 0.4, color: '@Trim', motifColor: '@Accent2' },
      Cornice: { type: 'c3d::cornice', out: 0.46, spacing: 0.6, scroll: 1, frieze: 'panels', color: '@Trim', accentColor: '@Accent', bracketColor: '@Accent2', dentilColor: '@Accent' },
      Gablet: { type: 'c3d::pediment', pitch: 38, field: 'plain', sunburst: 1, window: 0, barge: 0.16, out: 0.22, eave: 0.12, finial: 0.55, deep: '$out', roofColor: '@Tile', color: '@Accent', sunColor: '@Gold', sunAltColor: '@Accent', trimColor: '@Trim', finialColor: '@Gold' },
      Portico: { type: 'c3d::portico', out: 0.95, column: 0.16, pediment: 0, spindles: 0.32, balcony: 0.8, color: '@Trim', accentColor: '@Accent', capitalColor: '@Accent2', balusterColor: '@Trim' },
      Door: { type: 'c3d::door', bell: 1, number: '$number', transom: 0.2, panels: 3, trim: 0.1, depth: 0.2, color: '@Door', glassColor: '@Glass', wallColor: '@Wall', frameColor: '@Trim' },
    },
  },
  // San Francisco, the 1890s: the Queen Anne. A gable to the street, its field in fish-scale shingles under a
  // sunburst, with boards along the slopes and a finial; a slanted bay under it; a band of shingles between the
  // floors; an arched porch on round columns with a balustrade on top; and on some a round turret at the corner.
  queenanne: {
    about: 'San Francisco, the 1890s. A gable to the street, its field in fish-scale shingles under a sunburst, with boards along the slopes and a finial; a slanted bay under it; a band of shingles between the floors; an arched porch on round columns with a balustrade on top.',
    notes: { ...rearNotes, base: said.base, storey: said.storey, bay: 'The width of the bay.', out: said.out, cant: said.cant, crown: 'The height of the band under the gable.', cross: 'From 0.62, a cross gable: a smaller roof running out of one slope over a wall of its own, with a valley each side.', dormers: 'How many dormers on each slope of the roof.', pitch: 'The slope of the roof and the gable, in degrees.', sunburst: 'The share of the gable\'s height, from the top, that the sunburst fills.', turret: 'From 0.5, a round turret at the corner by the door.', truss: 'From 0.5, a truss across the gable\'s peak.', balusters: said.balusters, garage: said.garage, },
    width: [7.6, 8.6], depth: [14, 18], floors: [2, 2],
    params: {
      ...rear,
      base: [2.5, 2.8], storey: [3.3, 3.6], bay: [3.3, 3.6], out: [0.65, 0.8], cant: [0.8, 0.9], crown: 0.5, pitch: [40, 46], sunburst: [0.3, 0.5],
      turret: [0, 1], truss: [0, 1], balusters: [0.4, 1], garage: [0.2, 1], dormers: [0, 0.75], cross: [0, 1], corner: 0,
    },
    later,
    rules: [
      ...back('base + floors * storey + crown', 'Top', true),
      'Mass = comp { front: Front | back: Back | side: Side | top: Top }',
      'Front ? flip < 0.5 = EntryLeft [ move(0, h, 0.02) size(w, 3, 0) Gable ]',
      'Front = EntryRight [ move(0, h, 0.02) size(w, 3, 0) Gable ]',
      'EntryLeft = split(x) { 0.2: Corner | ~1: EntrySide | bay: BaySide | 0.2: Corner } TowerLeft',
      'EntryRight = split(x) { 0.2: Corner | bay: BaySide | ~1: EntrySide | 0.2: Corner } TowerRight',
      'TowerLeft ? turret > 0.8 = move(0, base + storey, 0) size(2.1, h - base - storey + 1.5, 0) Turret',
      'TowerRight ? turret > 0.8 = move(w - 2.1, base + storey, 0) size(2.1, h - base - storey + 1.5, 0) Turret',
      'Corner = split(y) { base: Base | ~1: extrude(0.06) Trim | crown: Crown }',
      'Crown = Eave',
      ...stoop('split(y) { 0.8: Shingles | 0.1: Belt | ~1: SideHole }'),
      ...hole('SideHole', 'Window', 1, 0.5, 1.9),
      'BaySide = split(y) { base: GarageWall | ~1: BayUp | crown: Crown }',
      'BayUp = bay(out, cant) { front: BayFace | side: BayFace | top: BayCap | bottom: BayFoot }',
      'BayFace = split(y) { ~storey: BayFloor * }',
      'BayFloor ? index == 0 = split(y) { 0.18: Belt | 0.68: Apron | ~1: BayWin | 0.32: BayHead }',
      'BayFloor = split(y) { 0.8: Shingles | 0.1: Belt | ~1: BayWin | 0.32: BayHead }',
      'Apron = split(x) { 0.08: Trim | ~1: Panel | 0.08: Trim }',
      'BayWin = split(x) { 0.12: extrude(0.07) Trim | ~1: BayWindow | 0.12: extrude(0.07) Trim }',
      // Now and then a second roof runs out of one slope, over a wall of its own: a cross gable.
      'Top ? cross > 0.62 = CrossRoof [ place(w * 0.14, h * 0.24, 0.75, 0.6) Stack ]',
      'Top = Roof [ place(w * 0.14, h * 0.55, 0.75, 0.6) Stack ]',
      ...roofRules,
    ],
    palettes: paintedLadies,
    parts: {
      ...ladyParts,
      Window: { type: 'c3d::window', hood: 0.18, scroll: 1, trim: 0.12, sill: 0.1, depth: 0.14, glassColor: '@Glass', wallColor: '@Wall', frameColor: '@Trim', trimColor: '@Trim', sashColor: '@Sash' },
      BayWindow: { type: 'c3d::window', trim: 0, sill: 0.07, depth: 0.1, frame: 0.07, glassColor: '@Glass', wallColor: '@Wall', frameColor: '@Trim', sillColor: '@Trim', sashColor: '@Sash' },
      BayHead: { type: 'c3d::frieze', motif: 'dentils', spacing: 0.12, color: '@Trim', motifColor: '@Accent' },
      Eave: { type: 'c3d::frieze', motif: 'dentils', spacing: 0.16, mould: 0.08, out: 0.12, color: '@Trim', motifColor: '@Accent2' },
      Shingles: { type: 'c3d::shingles', pattern: 'fishscale', size: 0.17, color: '@Shingle', altColor: '@Shingle' },
      BackGable: { type: 'c3d::pediment', pitch: '$pitch', field: 'boards', sunburst: 0, truss: 0, scrolls: 0, finial: 0, barge: 0.16, out: 0.12, returns: 0.45, window: 0.7, windowHeight: 0.95, color: '@Side', trimColor: '@Trim', bargeColor: '@Trim', roofColor: '@Tile', glassColor: '@Glass', sashColor: '@Sash' },
      // The boards along the slopes stop at the house's own two sides, where the next house's begin, and at each
      // foot the eave turns level and runs in along the wall.
      Gable: { type: 'c3d::pediment', pitch: '$pitch', sunburst: '$sunburst', truss: '$truss', eave: 0, scrolls: 0, returns: 0.55, window: 0.9, windowHeight: 1.15, color: '@Shingle', sunColor: '@Gold', sunAltColor: '@Accent', trimColor: '@Trim', bargeColor: '@Trim', roofColor: '@Tile', finialColor: '@Gold', glassColor: '@Glass', sashColor: '@Sash' },
      Turret: { type: 'c3d::turret', cone: 2.9, bands: 2, windows: 3, color: '@Wall', bandColor: '@Accent', roofColor: '@Tile', trimColor: '@Trim', glassColor: '@Glass', finialColor: '@Gold' },
      Portico: { type: 'c3d::portico', out: 1, column: 0.24, pediment: 0, round: 1, capital: 'doric', arch: 0.9, balcony: 0.8, color: '@Trim', accentColor: '@Accent', capitalColor: '@Gold', balusterColor: '@Trim' },
      Door: { type: 'c3d::door', bell: 1, number: '$number', glazed: 0.34, panels: 3, trim: 0.1, depth: 0.2, color: '@Door', glassColor: '@Glass', wallColor: '@Wall', frameColor: '@Trim' },
      Roof: { type: 'c3d::roof', kind: 'gable', ridge: 'y', pitch: '$pitch', overhang: 0.16, courses: 0.3, gutter: 1, capColor: '#77797a', dormers: '$dormers', color: '@Tile', wallColor: '@Wall', gableColor: '@Shingle', glassColor: '@Glass' },
      CrossRoof: { type: 'c3d::roof', kind: 'gable', ridge: 'y', pitch: '$pitch', overhang: 0.16, courses: 0.3, gutter: 1, capColor: '#77797a', dormers: 0, cross: 4.4, crossSide: '$flip', crossAt: 0.62, color: '@Tile', wallColor: '@Wall', gableColor: '@Shingle', glassColor: '@Glass' },
    },
  },
  // San Francisco after 1906: the Edwardian. A flat, classical front in two or three colours. A slanted bay over
  // the garage with two windows on its face; the door set back behind two round columns; a band of small blocks
  // over the ground floor; a deep cornice straight across on plain blocks, with garlands in its frieze on some.
  edwardian: {
    about: 'San Francisco after 1906: a flat classical front in two or three colours, of two or three floors. A slanted bay over the garage with two windows on its face and panels under them; the door set back behind two round columns up two steps; a band of small blocks over the ground floor; a deep cornice straight across.',
    notes: { ...rearNotes, base: said.base, storey: said.storey, wide: 'The width of the bay.', out: said.out, cut: said.cant, crown: said.crown, garage: 'What the ground floor under the bay became. Below 0.5 it is the raised basement still, a small door and a short window; to 0.95 a garage with one wide door; above that an early garage, a pair of doors under a deep beam.', entry: 'From 0.55 the porch is gone: two doors side by side deep in the wall, a light over them, under a plain hood.', garlands: 'From 0.5, garlands in the cornice\'s frieze on scrolled brackets set wide, in place of plain blocks set close.', shop: 'From 0.5, a shop front under the bay in place of either, with the flats\' own door beside it.', awning: 'How far the shop\'s awning reaches out; 0 is none.', trade: 'What the shop sells: 0 does not say, 1 a cafe, 2 a grocery, 3 a restaurant, 4 a laundromat, 5 a bookstore, 6 a bar, 7 one that is shut, its shutter down.', sign: 'Which of its trade\'s names is over the door.' },
    width: [7.6, 8.8], depth: [14, 18], floors: [2, 3],
    params: {
      ...rear,
      base: [2.9, 3.2], storey: [3.2, 3.5], wide: [3.9, 4.3], out: [0.6, 0.75], cut: [0.55, 0.7], crown: [1, 1.15],
      garlands: [0, 1], garage: [0, 1.3], entry: [0, 1], tier: [0, 1], shop: 0, awning: 0, trade: 0, sign: [0, 96], corner: 0,
    },
    later,
    rules: [
      ...back('base + 0.3 + floors * storey + crown', 'Top'),
      'Mass = comp { front: Front | back: Back | side: Side | top: Top }',
      `Top = ${flatTop}`,
      ...roofRules,
      'Front = split(y) { ~1: Body | crown: Crown }',
      'Crown ? garlands > 0.5 = Garlands',
      'Crown = Cornice',
      'Body ? flip < 0.5 = split(x) { 0.28: Corner | ~1: EntrySide | wide: BaySide | 0.28: Corner }',
      'Body = split(x) { 0.28: Corner | wide: BaySide | ~1: EntrySide | 0.28: Corner }',
      'Corner = split(y) { base: Base | ~1: extrude(0.06) Trim }',
      'EntrySide = split(y) { base: EntryGround | 0.3: Band | ~storey: SideFloor * }',
      'EntryGround = split(x) { ~1: Base | 1.9: Porch | ~1: Base }',
      'Porch ? entry < 0.55 = Portico [ size(w, 0.36, 0) Steps ] split(x) { 0.34: Base | ~1: DoorUp | 0.34: Base }',
      // Or the porch is gone: the doors of the two flats side by side, deep in the wall under a light over them
      // and a plain hood on the wall.
      'Porch = [ size(w, 0.36, 0) Steps ] split(x) { 0.18: Base | ~1: DeepUp | 0.18: Base }',
      'DeepUp = split(y) { 0.36: Base | 2.62: DeepDoor | 0.16: Hood | ~1: Base }',
      'Hood = extrude(0.3) Trim',
      'DoorUp = split(y) { 0.36: Base | 2.3: Door | ~1: Base }',
      // Flats were made to have a second way out: an iron platform at each floor's window over the door, and a
      // ladder from each to the one below. The lowest hangs short of the ground.
      // Iron on the front is for a tall house of flats, and for few of those.
      'SideFloor ? escape < 0.9 = SideHole',
      'SideFloor ? floors < 3 = SideHole',
      // (The ground floor and the band over it are the first two pieces of this wall; the lowest floor is the third.)
      'SideFloor ? index < 3 = SideHole [ size(w, 0.45, 0) IronLow ]',
      'SideFloor = SideHole [ size(w, 0.45, 0) Iron ]',
      ...hole('SideHole', 'Window', 1.05, 0.8, 1.85),
      'BaySide = split(y) { base: GarageGround | 0.3: Band | ~1: BayUp }',
      // With a shop, the ground floor under the bay is a shop front; the flats keep their own door beside it.
      'GarageGround ? shop > 0.5 = Shop',
      // An early conversion: a pair of doors under a deep beam. A later one: one wide door. Never converted: the
      // raised basement as it was, a door for the dustbins and a short window.
      'GarageGround ? garage > 0.95 = split(x) { ~1: Base | 2.45: OldUp | ~1: Base }',
      'GarageGround ? garage > 0.5 = split(x) { ~1: Base | 2.6: GarageUp | ~1: Base }',
      'GarageGround = split(x) { ~0.7: Base | 0.9: ServiceUp | ~0.5: Base | 1.15: LowUp | ~0.7: Base }',
      'OldUp = split(y) { 2.05: OldGarage | 0.3: Lintel | ~1: Base }',
      'Lintel = extrude(0.09) Trim',
      'ServiceUp = split(y) { 2.02: Service | ~1: Base }',
      'LowUp = split(y) { 1.2: Base | 0.8: Cellar | ~1: Base }',
      // The opening was cut in the old basement wall: its door stands well back in it, under a plain header.
      'GarageUp = split(y) { 2.2: Garage | 0.2: Header | ~1: Base }',
      'Header = extrude(0.05) Trim',
      'ShopUp = split(y) { 0.9: Base | 1.5: Window | ~1: Base }',
      'BayUp = bay(out, cut) { front: BayFront | side: BayCheek | top: BayCap | bottom: BayFoot }',
      'BayFront = split(y) { ~storey: BayFloor * }',
      'BayFloor = split(y) { 0.72: Apron | ~1: BayPair | 0.42: BayHead }',
      'Apron = split(x) { 0.1: Wall | ~1: Panel * | 0.1: Wall }',
      'BayPair = split(x) { 0.14: extrude(0.07) Trim | ~1: BayWindow | 0.14: extrude(0.07) Trim | ~1: BayWindow | 0.14: extrude(0.07) Trim }',
      'BayCheek = split(y) { ~storey: CheekFloor * }',
      'CheekFloor = split(y) { 0.72: Wall | ~1: CheekPair | 0.42: BayHead }',
      'CheekPair = split(x) { 0.1: extrude(0.07) Trim | ~1: BayWindow | 0.1: extrude(0.07) Trim }',
    ],
    palettes: edwardianPaints,
    parts: {
      ...backParts,
      ...roofParts('#8a5a48', 0.3),
      Wall: { type: 'c3d::siding', board: 0.15, color: '@Wall' },
      Base: { type: 'c3d::siding', board: 0.36, bond: 0.84, color: '@Base' },
      Window: { type: 'c3d::window', hood: 0.16, keystone: 0.16, trim: 0.11, sill: 0.1, depth: 0.14, glassColor: '@Glass', wallColor: '@Wall', frameColor: '@Trim', sashColor: '@Sash', keyColor: '@Accent' },
      BayWindow: { type: 'c3d::window', trim: 0, sill: 0.07, depth: 0.1, frame: 0.07, glassColor: '@Glass', wallColor: '@Wall', frameColor: '@Trim', sashColor: '@Sash' },
      Panel: { type: 'c3d::wallPanel', color: '@Accent', frameColor: '@Trim' },
      Band: { type: 'c3d::frieze', motif: 'dentils', spacing: 0.15, mould: 0.07, out: 0.1, color: '@Trim', motifColor: '@Accent' },
      BayHead: { type: 'c3d::frieze', motif: 'plain', mould: 0.08, out: 0.08, color: '@Trim' },
      Cornice: { type: 'c3d::cornice', out: 0.6, spacing: 0.45, scroll: 0, frieze: 'plain', color: '@Trim', accentColor: '@Accent', bracketColor: '@Trim', dentilColor: '@Accent' },
      Garlands: { type: 'c3d::cornice', out: 0.6, spacing: 1.3, scroll: 1, frieze: 'swags', color: '@Trim', accentColor: '@Accent2', bracketColor: '@Trim', dentilColor: '@Accent' },
      Portico: { type: 'c3d::portico', out: 0.5, column: 0.24, pediment: 0, round: 1, capital: 'ionic', dentils: 1, color: '@Trim', accentColor: '@Accent', capitalColor: '@Trim' },
      Steps: { type: 'c3d::stairs', landing: 0.5, tread: 0.3, wall: 0, color: '#d8d4cc' },
      Door: { type: 'c3d::door', bell: 1, number: '$number', glazed: 0.34, panels: 3, columns: 1, trim: 0.08, depth: 0.5, glassColor: '@Glass', color: '@Door', wallColor: '@Base', frameColor: '@Trim' },
      Garage: { type: 'c3d::door', panels: 4, columns: 4, trim: 0.08, frame: 0.05, depth: 0.42, color: '@Accent', wallColor: '@Base', frameColor: '@Trim' },
      OldGarage: { type: 'c3d::door', panels: 3, columns: 4, glazed: 0.22, trim: 0, frame: 0.07, depth: 0.42, color: '@Door', glassColor: '@Glass', wallColor: '@Base', frameColor: '@Trim' },
      Service: { type: 'c3d::door', panels: 2, columns: 1, trim: 0.07, depth: 0.22, color: '@Door', wallColor: '@Base', frameColor: '@Trim' },
      Cellar: { type: 'c3d::window', rows: 1, columns: 2, trim: 0.07, sill: 0.06, depth: 0.16, glassColor: '@Glass', wallColor: '@Base', frameColor: '@Trim', sashColor: '@Sash' },
      DeepDoor: { type: 'c3d::door', bell: 1, number: '$number', transom: 0.2, glazed: 0.45, panels: 2, columns: 2, doors: 2, trim: 0.09, depth: 1.0, glassColor: '@Glass', color: '@Door', wallColor: '@Base', frameColor: '@Trim' },
      Shop: { type: 'c3d::storefront', awning: '$awning', trade: '$trade', sign: '$sign', blade: '$trade', bays: 3, color: '@Accent', fasciaColor: '@Trim', bulkheadColor: '@Accent', glassColor: '@Glass', wallColor: '@Base', doorColor: '@Door', awningColor: '@Accent', awningAltColor: '@Trim' },
    },
  },
};

export const buildingKinds: Readonly<Record<string, BuildingKind>> = {
  italianate: sanFrancisco.italianate,
  victorian: sanFrancisco.victorian,
  queenanne: sanFrancisco.queenanne,
  edwardian: sanFrancisco.edwardian,
  // A Georgian house: brick laid in courses, an odd number of even bays of twelve-paned windows with shutters, the
  // door in the middle up three steps under a porch with a gable, stone blocks up the corners, a band between the
  // floors, a cornice under the eaves, a hipped roof with a chimney at each end.
  georgian: {
    about: 'A brick house: brick in courses, even bays of twelve-paned windows with shutters, the door in the middle up three steps under a porch with a gable, stone blocks up the corners, a band between the floors, a cornice, a hipped roof with a chimney at each end.',
    notes: { base: said.base, storey: said.storey, bay: 'The width one window takes; the front holds as many as fit, always an odd number.', crown: 'The height of the cornice under the eaves.', dormers: 'How many dormers on each long slope of the roof.' },
    width: [11.5, 13.5], depth: [9, 11], floors: [1, 2],
    params: { base: [3.5, 3.8], storey: [3.2, 3.5], bay: [2.2, 2.4], crown: [0.3, 0.4], dormers: 2 },
    rules: [
      'Lot = extrude(base + 0.22 + floors * storey + 0.6) Mass',
      'Mass = comp { front: Front | side: Flank | top: Top }',
      'Top = Roof [ place(0.5, h * 0.4, 0.9, 0.7) Chimney ] [ place(w - 1.4, h * 0.4, 0.9, 0.7) Chimney ]',
      'Front = split(x) { 0.45: QuoinsLeft | ~1: Face | 0.45: QuoinsRight }',
      'QuoinsLeft = split(y) { ~0.32: QuoinLeft * | 0.6: Cornice }',
      'QuoinsRight = split(y) { ~0.32: QuoinRight * | 0.6: Cornice }',
      'QuoinLeft ? index % 2 == 0 = extrude(0.05) Stone',
      'QuoinLeft = split(x) { ~1: extrude(0.05) Stone | 0.14: Brick }',
      'QuoinRight ? index % 2 == 0 = extrude(0.05) Stone',
      'QuoinRight = split(x) { 0.14: Brick | ~1: extrude(0.05) Stone }',
      'Face = split(y) { base: Ground | 0.22: extrude(0.07) Stone | ~storey: Floor * | 0.6: Cornice }',
      'Flank = split(y) { ~1: Brick | 0.6: Cornice }',
      'Floor = split(x) { ~bay: Bay * }',
      'Ground = split(x) { ~bay: GroundBay * }',
      'GroundBay ? index == floor(count / 2) = Entry',
      'GroundBay = split(x) { ~1: Brick | 0.4: ShutterUpLow | 1.1: GroundUp | 0.4: ShutterUpLow | ~1: Brick }',
      'GroundUp = split(y) { 0.95: Brick | 1.9: Window | ~1: Brick }',
      'ShutterUpLow = split(y) { 0.95: Brick | 1.9: Brick [ move(0, 0, 0.03) Shutter ] | ~1: Brick }',
      'Bay = split(x) { ~1: Brick | 0.4: ShutterUp | 1.1: BayUp | 0.4: ShutterUp | ~1: Brick }',
      'BayUp = split(y) { 0.85: Brick | 1.8: Window | ~1: Brick }',
      'ShutterUp = split(y) { 0.85: Brick | 1.8: Brick [ move(0, 0, 0.03) Shutter ] | ~1: Brick }',
      'Entry = split(x) { ~1: Brick | 1.9: Porch | ~1: Brick }',
      'Porch = split(y) { 3.3: Portico [ size(w, 0.54, 0) Steps ] PorchWall | ~1: Brick }',
      'PorchWall = split(x) { 0.35: Brick | ~1: DoorUp | 0.35: Brick }',
      'DoorUp = split(y) { 0.54: Stone | 2.5: Door | ~1: Brick }',
    ],
    palettes: {
      bottle: { Brick: '#93523f', Mortar: '#b08a78', Stone: '#e6dfd0', Trim: '#f2eee4', Shutter: '#1f3328', Door: '#1f3328', Glass: '#566b78', Tile: '#454a50' },
      navy: { Brick: '#a2634a', Mortar: '#bf9a86', Stone: '#eae4d6', Trim: '#f4f0e6', Shutter: '#1e2a45', Door: '#1e2a45', Glass: '#566b78', Tile: '#404448' },
      oxblood: { Brick: '#8a4a3c', Mortar: '#a88272', Stone: '#ddd6c6', Trim: '#f0ece2', Shutter: '#2a2a2c', Door: '#5a1f1f', Glass: '#566b78', Tile: '#4a4f55' },
      buff: { Brick: '#c4b496', Mortar: '#d6cab2', Stone: '#f0ece0', Trim: '#f7f4ec', Shutter: '#3f5a52', Door: '#5a1f1f', Glass: '#566b78', Tile: '#50545a' },
    },
    parts: {
      Brick: { type: 'c3d::siding', board: 0.085, bond: 0.22, color: '@Brick', lineColor: '@Mortar' },
      Shutter: { type: 'c3d::siding', board: 0.07, color: '@Shutter' },
      Window: { type: 'c3d::window', columns: 3, rows: 4, frame: 0.05, trim: 0.05, sill: 0.09, depth: 0.12, glassColor: '@Glass', wallColor: '@Brick', frameColor: '@Trim', sillColor: '@Stone' },
      Door: { type: 'c3d::door', panels: 3, transom: 0.16, trim: 0.1, depth: 0.25, glassColor: '@Glass', color: '@Door', wallColor: '@Brick', frameColor: '@Trim' },
      Portico: { type: 'c3d::portico', out: 1.1, column: 0.2, pediment: 1, color: '@Trim' },
      Steps: { type: 'c3d::stairs', landing: 1.15, tread: 0.3, wall: 0, color: '@Stone' },
      Cornice: { type: 'c3d::cornice', out: 0.35, spacing: 0.5, scroll: 0, frieze: 'plain', color: '@Trim', accentColor: '@Trim' },
      Chimney: { type: 'c3d::chimney', height: 4.2, color: '@Brick' },
      Roof: { type: 'c3d::roof', kind: 'hip', pitch: 32, overhang: 0.35, dormers: '$dormers', color: '@Tile', wallColor: '@Trim', trimColor: '@Trim', glassColor: '@Glass' },
    },
  },
  // A modern house: a rendered box that stands out over the ground floor with glass from floor to ceiling, beside it
  // a boarded wall set back with a balcony and a glass rail at every floor, a glass room on the roof.
  modern: {
    about: 'A rendered box that stands out over the ground floor, glazed from floor to ceiling; beside it a boarded wall set back with a balcony and a glass rail at every floor; a glass room under a flat slab on the roof.',
    notes: { base: said.base, storey: said.storey, pane: 'The width of one pane of the glazing; a wall holds as many as fit.', out: 'How far the box stands out over the ground floor.' },
    width: [9.5, 12], depth: [11, 15], floors: [1, 2],
    params: { base: [2.9, 3.1], storey: [3.1, 3.3], pane: [1.2, 1.5], out: [0.9, 1.3] },
    rules: [
      'Lot = extrude(base + floors * storey + 0.35) Mass',
      'Mass = comp { front: Front | side: Render | top: Top }',
      // The glass room stands on the roof, wherever the lot leaves room for it.
      'Top = Roof [ place(w * 0.42, h * 0.25, w * 0.5, h * 0.45) extrude(2.7) Room ]',
      'Room = comp { front: RoomGlass | side: Clad | top: Roof } [ move(-0.5, h, -0.5) size(w + 1, 0.14, d + 1.2) Slab ]',
      'RoomGlass = split(x) { 0.15: Frame | ~pane: Pane * | 0.15: Frame }',
      'Front = split(y) { base: Ground | ~1: Above | 0.35: Render }',
      'Above = split(x) { ~1.1: Back | ~2: Box } : 0.5',
      'Above = split(x) { ~2: Box | ~1.1: Back } : 0.5',
      // The box that stands out, open with glass across its front.
      'Box = [ extrude(out) BoxSolid ] Render',
      'BoxSolid = comp { front: BoxFront | left: Render | right: Render | top: Render | bottom: Soffit }',
      'BoxFront = split(y) { ~storey: BoxFloor * }',
      'BoxFloor = split(y) { 0.28: Render | ~1: BoxGlass | 0.28: Render }',
      'BoxGlass = split(x) { 0.28: Render | ~pane: Pane * | 0.28: Render }',
      // The wall set back, with a balcony at every floor: a slab, a rail of glass, and a glass door behind.
      'Back = split(y) { ~storey: BackFloor * }',
      'BackFloor = [ size(w, 0.13, 0) extrude(out) Slab ] [ move(0, 0.13, out - 0.03) size(w, 0.95, 0) Glass ] split(x) { 0.25: Clad | ~1: BackUp | 0.25: Clad }',
      'BackUp = split(y) { 0.13: Clad | ~1: Pane | 0.35: Clad }',
      'Ground = split(x) { 0.4: Render | 3: GarageUp | ~1: Clad | 1.25: EntryUp | 0.5: Render }',
      'GarageUp = split(y) { 2.3: Garage | ~1: Render }',
      'EntryUp = split(y) { 2.45: Door | ~1: Clad }',
    ],
    palettes: {
      white: { Render: '#eeeeea', Clad: '#8a6a4a', Frame: '#2a2a2c', Slab: '#dcdcd8', Soffit: '#8a6a4a', Door: '#6f5238', Garage: '#3a3a3c', Glass: '#5d7480', Deck: '#77787a' },
      charcoal: { Render: '#3c3f44', Clad: '#a98a62', Frame: '#18181a', Slab: '#2c2e32', Soffit: '#a98a62', Door: '#a98a62', Garage: '#2c2e32', Glass: '#607883', Deck: '#6a6b6e' },
      putty: { Render: '#d9d4c8', Clad: '#4a5a52', Frame: '#2a2a2c', Slab: '#c9c4b8', Soffit: '#4a5a52', Door: '#a8552f', Garage: '#55565a', Glass: '#5d7480', Deck: '#7a7873' },
      ink: { Render: '#f4f2ec', Clad: '#2f3336', Frame: '#1c1c1e', Slab: '#e2e0da', Soffit: '#b08a5a', Door: '#b08a5a', Garage: '#2f3336', Glass: '#5a7480', Deck: '#707274' },
    },
    parts: {
      Clad: { type: 'c3d::siding', board: 0.14, color: '@Clad' },
      Pane: { type: 'c3d::window', rows: 1, columns: 1, frame: 0.045, trim: 0, sill: 0, depth: 0.12, glassColor: '@Glass', wallColor: '@Render', frameColor: '@Frame' },
      Door: { type: 'c3d::door', panels: 1, columns: 1, trim: 0, frame: 0.04, depth: 0.4, color: '@Door', wallColor: '@Clad', frameColor: '@Frame' },
      Garage: { type: 'c3d::door', panels: 6, columns: 1, trim: 0, frame: 0.04, depth: 0.2, color: '@Garage', wallColor: '@Render', frameColor: '@Frame' },
      Roof: { type: 'c3d::roof', kind: 'flat', parapet: 0.2, color: '@Deck', wallColor: '@Render' },
    },
  },
  // A block of flats built since 2000, composed the way such fronts are: not even. Boarded walls; two glazed bays in
  // dark frames that stand well out, of different heights, with a band at every floor that reaches past the bay; a
  // pale fin beside one bay, taller than the wall; a stair tower between two fins at one end; a few windows, unevenly
  // placed, in the flat wall between; a concrete ground floor with the garage, the door and a slatted fence.
  contemporary: {
    about: 'A block of flats built since 2000, not even on purpose: boarded walls; two glazed bays in dark frames, of different heights, with a band at every floor that reaches past the bay; a pale fin taller than the wall; a stair tower between two fins; a few windows unevenly placed; a smaller box on the roof; a concrete ground floor with the garage and a slatted fence.',
    notes: { base: said.base, storey: said.storey, top: 'The height of wall above the top floor.', low: 'The width of the lower glazed bay.', high: 'The width of the taller glazed bay.', out: 'How far the two bays stand out.', fin: 'The width of the fin.', band: 'The height of the band at each floor of a bay.', tower: 'The width of the stair tower.', rake: 'How much lower the top of each fin is at its outer edge than at the wall; 0 is level.', deck: 'From 0.5, the back has a deck at the first floor, with a glazed door onto it and steps down to the yard.' },
    width: [19, 23], depth: [18, 24], floors: [2, 3],
    params: {
      base: [3.3, 3.7], storey: [3.15, 3.35], top: [0.6, 0.75], low: [2.5, 2.9], high: [2.6, 3], out: [0.85, 1.05],
      fin: [0.5, 0.65], band: [0.42, 0.5], tower: [2.5, 2.9], rake: 0.55, deck: 0,
    },
    rules: [
      'Lot = extrude(base + floors * storey + top) Mass',
      // A smaller box on the roof, set back, so the skyline is not one line.
      'Mass = comp { front: Front | back: Back | side: Boards | top: Top }',
      // With `deck`, the back has a deck at the first floor, a glazed door onto it, and steps down to the yard.
      'Back ? deck >= 0.5 = split(y) { base: BackLow | storey: BackFloor | ~1: Boards }',
      'Back = Boards',
      'BackLow = split(x) { ~1: Boards | 5.2: DeckPlace | ~1: Boards }',
      'DeckPlace = Boards BackDeck',
      'BackFloor = split(x) { ~1: Boards | 2: BackDoorUp | ~1: Boards }',
      'BackDoorUp = split(y) { 2.3: BackDoor | ~1: Boards }',
      // The smaller box stands on the roof, wherever the lot leaves room for it.
      'Top = Roof [ place(w * 0.3, h * 0.25, w * 0.45, h * 0.5) extrude(storey * 0.9) Upper ]',
      'Upper = comp { side: PaleBoards | top: Roof }',
      'Front = split(y) { base: Ground | ~1: Wall }',
      'Wall = split(x) { ~0.5: Boards | low: LowBay | 0.1: Boards | fin: FinPlace | ~3.2: Flat | high: HighBay | ~0.6: Boards | tower: Tower } : 0.5',
      'Wall = split(x) { tower: Tower | ~0.6: Boards | high: HighBay | ~3.2: Flat | fin: FinPlace | 0.1: Boards | low: LowBay | ~0.5: Boards } : 0.5',
      // One bay stops just over the parapet. The other goes a floor higher.
      'LowBay = [ size(w, h + 0.2, 0) extrude(out) Bay ] split(y) { ~1: Boards }',
      'HighBay = [ size(w, h + storey - top, 0) extrude(out) Bay ] split(y) { ~1: Boards }',
      'Bay = comp { front: BayFront | left: Dark | right: Dark | top: Dark | bottom: Dark } [ move(-0.12, h, 0) size(w + 0.24, 0.14, d + 0.12) Dark ]',
      'BayFront = split(y) { ~storey: BayFloor * | top + 0.2: Dark }',
      // The band under the lowest floor is dark, the ones between floors pale. Each wraps the bay and stands past it.
      'BayFloor ? index == 0 = split(y) { band: [ move(-0.33, 0, 0 - out) size(w + 0.66, h, out + 0.33) Dark ] | ~1: BayGlass }',
      'BayFloor = split(y) { band: [ move(-0.33, 0, 0 - out) size(w + 0.66, h, out + 0.33) Band ] | ~1: BayGlass }',
      'BayGlass = split(x) { 0.27: Dark | ~0.56: BayUp | 0.24: Dark | ~0.44: BayUp | 0.27: Dark }',
      'BayUp = split(y) { 0.14: Dark | ~1: BayWindow | 0.5: Dark }',
      // A fin's top is cut on a slope, `rake` lower at its outer edge than at the wall.
      'FinPlace = [ size(w, h + 0.67, 0) extrude(out + 0.25) slope(0, 0 - rake) Fin ] Boards',
      'Flat = split(y) { ~storey: FlatFloor * | top: Boards }',
      'FlatFloor ? index == count - 2 = split(x) { ~1: Boards | 1.1: FlatUp | ~0.9: Boards | 1.1: FlatUp | ~1.8: Boards | 1.1: FlatUp | ~0.4: Boards }',
      'FlatFloor = split(x) { ~1.4: Boards | 1.9: FlatUp | ~1: Boards } : 0.6',
      'FlatFloor = Boards : 0.4',
      'FlatUp = split(y) { 0.9: Boards | 1.5: Window | ~1: Boards }',
      // The stair: a pale tower higher than the roof, between two fins of different heights, a slot of glass a floor.
      'Tower = [ size(w, h + 2.3, 0) TowerFace ]',
      'TowerFace = split(x) { 0.8: TowerFin | ~1: TowerSlot | 0.8: TowerFin }',
      'TowerFin ? index == 0 = [ size(w, h - 0.6, 0) extrude(1.25) slope(0, 0 - rake) Fin ] Concrete',
      'TowerFin = extrude(1.25) slope(0, 0 - rake) Fin',
      'TowerSlot = split(y) { ~storey: SlotFloor * | 2.3: Concrete }',
      'SlotFloor = split(x) { ~1: Concrete | 0.42: SlotUp | ~1: Concrete }',
      'SlotUp = split(y) { 0.6: Concrete | 2: Slot | ~1: Concrete }',
      'Ground = split(x) { 0.4: Concrete | 3.3: GarageUp | 0.5: Concrete | 1.15: EntryUp | 0.4: Concrete | ~1: Yard | 0.4: Concrete }',
      'GarageUp = split(y) { 2.5: Garage | ~1: Concrete }',
      'EntryUp = split(y) { 2.3: Door | ~1: Concrete }',
      'Yard = split(y) { 1.7: Recess [ move(0, 0, 0.35) Slats ] | ~1: YardTop }',
      'YardTop = split(x) { ~2.6: YardBay * }',
      'YardBay = split(x) { ~1: Concrete | 1.6: YardUp | ~1: Concrete }',
      'YardUp = split(y) { ~1: Window | 0.35: Concrete }',
    ],
    palettes: {
      graphite: { Boards: '#6e7073', PaleBoards: '#b9a98c', Dark: '#262527', Band: '#dcdcd6', Fin: '#cbc6b8', Concrete: '#c6c4bc', Recess: '#6a6763', Slat: '#4d3d2e', Frame: '#222224', Door: '#4a5158', Garage: '#8fa3b0', Glass: '#5d7480', Deck: '#77787a' },
      sand: { Boards: '#b8a380', PaleBoards: '#6e7073', Dark: '#2c2b2d', Band: '#e4e2da', Fin: '#d6d2c6', Concrete: '#c2c0b8', Recess: '#6a6763', Slat: '#3f3a36', Frame: '#222224', Door: '#3f4347', Garage: '#8e9aa3', Glass: '#5d7480', Deck: '#7a7873' },
      steel: { Boards: '#4f5f66', PaleBoards: '#c9b48c', Dark: '#1f2225', Band: '#e2ded2', Fin: '#d9c9a8', Concrete: '#c8cac6', Recess: '#6a6763', Slat: '#5a4632', Frame: '#1c1e20', Door: '#a8552f', Garage: '#93a5ae', Glass: '#607883', Deck: '#6e7072' },
    },
    parts: {
      Boards: { type: 'c3d::siding', board: 0.19, color: '@Boards' },
      PaleBoards: { type: 'c3d::siding', board: 0.19, color: '@PaleBoards' },
      Slats: { type: 'c3d::siding', board: 0.21, color: '@Slat', lineColor: '@Frame' },
      BayWindow: { type: 'c3d::window', columns: 1, rows: 1, frame: 0.07, trim: 0, sill: 0, depth: 0.05, glassColor: '@Glass', wallColor: '@Dark', frameColor: '@Band' },
      Window: { type: 'c3d::window', columns: 2, rows: 1, frame: 0.06, trim: 0, sill: 0, depth: 0.08, glassColor: '@Glass', wallColor: '@Boards', frameColor: '@Frame' },
      Slot: { type: 'c3d::window', columns: 1, rows: 1, frame: 0.05, trim: 0, sill: 0, depth: 0.1, glassColor: '@Glass', wallColor: '@Concrete', frameColor: '@Frame' },
      Door: { type: 'c3d::door', panels: 1, columns: 1, trim: 0, frame: 0.05, depth: 0.3, color: '@Door', wallColor: '@Concrete', frameColor: '@Frame' },
      Garage: { type: 'c3d::door', panels: 5, columns: 1, glazed: 1, trim: 0, frame: 0.06, depth: 0.25, color: '@Garage', glassColor: '@Garage', wallColor: '@Concrete', frameColor: '@Frame' },
      Roof: { type: 'c3d::roof', kind: 'flat', parapet: 0.3, color: '@Deck', wallColor: '@Boards' },
      BackDeck: { type: 'c3d::deck', out: 3, stairs: 'right', steps: 1.2, color: '@Slat', frameColor: '@Frame', postColor: '@Frame', railColor: '@Frame', balusterColor: '@Frame' },
      BackDoor: { type: 'c3d::door', panels: 1, columns: 2, glazed: 1, trim: 0, frame: 0.06, depth: 0.12, color: '@Frame', glassColor: '@Glass', wallColor: '@Boards', frameColor: '@Frame' },
    },
  },
  // A brick warehouse of about 1910: brick in courses, piers between the bays rising to a corbelled top, wide arched
  // windows of many small panes with stone sills, a loading door under a canopy, a raised middle to the parapet.
  warehouse: {
    about: 'A brick warehouse of about 1910: brick in courses, piers between the bays, wide arched windows of small panes with stone sills, a loading door under a canopy, corbels under a stone coping, a raised middle to the parapet.',
    notes: { base: said.base, storey: said.storey, bay: 'The width of one bay, pier to pier; a wall holds as many as fit.', pier: 'The width of a pier.' },
    width: [15, 21], depth: [16, 24], floors: [1, 3],
    params: { base: [4.4, 5], storey: [3.9, 4.4], bay: [3.6, 4.2], pier: [0.5, 0.6] },
    rules: [
      'Lot = extrude(base + floors * storey + 1.3) Mass',
      'Mass = comp { front: Front | side: Flank | top: Roof }',
      'Front = split(y) { ~1: Bays | 1.3: Top }',
      'Flank = split(y) { ~1: FlankBays | 1.3: Brick }',
      'FlankBays = split(x) { ~bay: FlankBay * | pier: Pier }',
      'FlankBay = split(x) { pier: Pier | ~1: Between }',
      // The parapet: corbels under a stone coping, and a higher piece over the middle.
      'Top = split(y) { 0.55: Corbels | ~1: Brick | 0.14: extrude(0.1) Stone } [ move(w * 0.32, h, 0) size(w * 0.36, 0.8, 0) Crest ]',
      'Crest = split(y) { ~1: Brick | 0.14: extrude(0.1) Stone }',
      'Bays = split(x) { ~bay: Bay * | pier: Pier }',
      'Bay ? index == 1 = split(x) { pier: Pier | ~1: DockBay }',
      'Bay = split(x) { pier: Pier | ~1: Between }',
      'Pier = extrude(0.14) PierBrick',
      'Between = split(y) { base: GroundHole | ~storey: UpperHole * }',
      'UpperHole = split(y) { 0.95: Brick | ~1: Window | 0.55: Brick }',
      // The second bay of the ground floor is the loading door, under a canopy hung from the wall.
      'GroundHole = split(y) { 1.15: Brick | ~1: Window | 0.7: Brick }',
      'DockBay = split(y) { base: DockHole | ~storey: UpperHole * }',
      'DockHole = split(y) { 3.3: Dock [ move(-0.3, 3.3, 0) size(w + 0.6, 0.14, 0) extrude(1.6) Canopy ] | ~1: Brick }',
    ],
    palettes: {
      red: { Brick: '#8a4f3d', PierBrick: '#7f4838', Mortar: '#a57f6e', Stone: '#cfc6b4', Frame: '#8d9a94', Dock: '#3f5a52', Canopy: '#3a3f42', Glass: '#4f6470', Deck: '#5a5a58' },
      tan: { Brick: '#9c6a4c', PierBrick: '#916045', Mortar: '#b8937c', Stone: '#d6ccb8', Frame: '#b5ab98', Dock: '#6a3a2a', Canopy: '#40403e', Glass: '#506672', Deck: '#5f5d58' },
      buff: { Brick: '#b3a58c', PierBrick: '#a89a82', Mortar: '#cabfa8', Stone: '#e6dfd0', Frame: '#39424e', Dock: '#2c3440', Canopy: '#2c3440', Glass: '#4f6470', Deck: '#66645f' },
      dark: { Brick: '#6f4038', PierBrick: '#663a33', Mortar: '#8f6a60', Stone: '#c4bcac', Frame: '#d8d2c4', Dock: '#1f2a30', Canopy: '#2a2c2e', Glass: '#4f6470', Deck: '#555553' },
    },
    parts: {
      Brick: { type: 'c3d::siding', board: 0.085, bond: 0.22, color: '@Brick', lineColor: '@Mortar' },
      Corbels: { type: 'c3d::cornice', out: 0.22, spacing: 0.32, scroll: 0, dentils: 0, frieze: 'plain', color: '@Brick', accentColor: '@PierBrick' },
      Window: { type: 'c3d::window', columns: 5, rows: 5, arch: 0.28, frame: 0.05, trim: 0, sill: 0.12, depth: 0.22, glassColor: '@Glass', wallColor: '@Brick', frameColor: '@Frame', sillColor: '@Stone' },
      Dock: { type: 'c3d::door', panels: 6, columns: 1, trim: 0, frame: 0.07, depth: 0.25, color: '@Dock', wallColor: '@Brick', frameColor: '@Frame' },
      Roof: { type: 'c3d::roof', kind: 'flat', parapet: 0.1, color: '@Deck', wallColor: '@Brick' },
    },
  },
  // An office tower of the 1920s: a stone base with tall arched openings, a shaft of piers running unbroken past
  // dark panels and glass, three setbacks, corners of solid stone, a crown and a mast.
  tower: {
    about: 'An office tower of the 1920s: a stone base with tall arched openings, piers running unbroken past dark panels and glass, solid corners, three setbacks, a crown and a mast.',
    notes: { base: 'The height of the ground floor; the base is this and three floors.', storey: said.storey, bay: 'The width of one bay between piers.', inset: 'How far each setback steps in on every side.' },
    width: [20, 26], depth: [20, 26], floors: [18, 30],
    params: { base: [6, 7], storey: [3.6, 3.9], bay: [1.8, 2.1], inset: [1.6, 2.4] },
    rules: [
      'Lot = extrude(base + floors * storey) Mass',
      // Each setback is the lot drawn in from its edges, so it follows a lot of any shape.
      'Mass = split(y) { base + 3 * storey: Podium | ~5: [ inset(inset) Tier ] | ~2: [ inset(2 * inset) Tier ] | ~1: [ inset(3 * inset) Crown ] }',
      'Podium = comp { side: Street | top: Deck }',
      'Tier = comp { side: Facade | top: Deck }',
      'Crown = comp { side: CrownFace | top: CrownTop }',
      'CrownTop = Deck [ place(w * 0.3, h * 0.3, w * 0.4, h * 0.4) extrude(storey * 1.4) Cap ]',
      'Cap = comp { side: CapFace | top: CapTop }',
      'CapTop = Deck [ place(w * 0.425, h * 0.425, w * 0.15, h * 0.15) extrude(storey * 4) Mast ]',
      'CapFace = split(x) { ~0.9: CapFin * }',
      'CapFin ? index % 2 == 0 = extrude(0.15) Stone',
      'CapFin = Spandrel',
      'Street = split(y) { base: Arcade | 0.5: extrude(0.25) Stone | ~1: Shaft | 0.7: Band }',
      'Facade = split(y) { ~1: Shaft | 1: Band }',
      'CrownFace = split(y) { ~1: Shaft | 1.4: Band }',
      'Band = split(y) { ~1: Stone | 0.3: extrude(0.2) Stone }',
      'Arcade = split(x) { 1.6: Stone | ~bay * 2: Arch * | 1.6: Stone }',
      'Arch = split(x) { 0.55: extrude(0.2) Stone | ~1: ArchUp | 0.55: extrude(0.2) Stone }',
      'ArchUp = split(y) { ~1: Opening | 0.9: Stone }',
      // A shaft of floors: solid corners, and between them bays, each a strip of floors between two piers that run
      // its whole height. A floor is a dark panel under glass.
      'Shaft = split(x) { 1.6: Stone | ~bay: Bay * | 1.6: Stone }',
      'Bay = split(x) { 0.32: extrude(0.22) Stone | ~1: Strip | 0.32: extrude(0.22) Stone }',
      'Strip = split(y) { ~storey: BayUp * }',
      'BayUp = split(y) { 1.05: Spandrel | ~1: Glass }',
    ],
    palettes: {
      limestone: { Stone: '#cfc5b0', Spandrel: '#6f6a5c', Glass: '#3f5565', Deck: '#6a6862', Mast: '#9a958a', Frame: '#4a463e' },
      sandstone: { Stone: '#b9a48c', Spandrel: '#5f4a3a', Glass: '#3a4f5c', Deck: '#5f5a55', Mast: '#8a7a68', Frame: '#3f352c' },
      verdigris: { Stone: '#d6d3cb', Spandrel: '#3f5a56', Glass: '#415866', Deck: '#6e6e6c', Mast: '#a5a39c', Frame: '#2f4442' },
      granite: { Stone: '#a8a39a', Spandrel: '#2f3338', Glass: '#3c5262', Deck: '#5c5c5a', Mast: '#85827c', Frame: '#26282c' },
    },
    parts: {
      Deck: { type: 'c3d::roof', kind: 'flat', parapet: 0.6, color: '@Deck', wallColor: '@Stone' },
      Opening: { type: 'c3d::window', arch: 1, columns: 3, rows: 4, frame: 0.08, trim: 0, sill: 0, depth: 0.4, glassColor: '@Glass', wallColor: '@Stone', frameColor: '@Frame' },
    },
  },
};
