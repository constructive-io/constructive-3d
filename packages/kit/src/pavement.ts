import type { PavementOf } from './mesh.js';
import type { PartKinds } from './part.js';

/**
 * What the ground of a street is made of, as numbers. Three materials: asphalt, concrete and road paint. Each has
 * kinds, and every number of a kind is a setting. A mesh that is such ground carries the numbers (`pavement`), and
 * a renderer draws the material from them, from where each place is, and from what each corner says of itself
 * (`lays`: how far along and across its road or its slab it is, how many years it has lain, and a seed of its own).
 *
 * The order of the names here is the order of the numbers a mesh carries.
 */
export const asphaltNumbers = {
  age: ['How many years it has lain. Everything that comes with age (grey, bare stone, cracks, loose stone) is as much of its own number as the age gives: all of it at 25 years.', 0, 60],
  stone: ['How large its crushed stone is, in metres: 0.008 is an 8 mm mix.', 0.003, 0.03],
  stones: ['How much of the surface is stone showing through the tar when it is old, 0 to 1.', 0, 1],
  fines: ['How much fine stone and sand lies between the larger stones, 0 to 1.', 0, 1],
  relief: ['How deep its texture is: how much each stone and pore turns the light, 0 to 2.', 0, 2],
  binder: ['How dark its tar is when new, 0 (grey) to 1 (black).', 0, 1],
  oxidation: ['How grey the sun makes it with age, 0 to 1.', 0, 1],
  warmth: ['Its cast, -1 (blue-grey) to 1 (brown-grey).', -1, 1],
  contrast: ['How far one stone differs in colour from the next and from the tar, 0 (all one colour; only relief and sheen tell them apart) to 1.', 0, 1],
  mottle: ['How uneven it is from hand to hand (2 to 15 cm): how the roller packed it, 0 to 1.', 0, 1],
  patchy: ['How uneven it is from stride to stride (half a metre to three), 0 to 1.', 0, 1],
  lifts: ['How much one load of asphalt differs from the next (3 to 20 m), 0 to 1.', 0, 1],
  cracks: ['How cracked it is when old, 0 to 1.', 0, 1],
  sealed: ['How many of its cracks have been sealed with tar, 0 to 1.', 0, 1],
  crack: ['How wide a crack is, in metres.', 0.001, 0.03],
  stains: ['How much oil has dripped on it where cars stand, and a little where they run, 0 to 1.', 0, 1],
  polish: ['How much tyres have polished it along the wheel paths, 0 to 1.', 0, 1],
  ravel: ['How much stone has come loose with age, 0 to 1.', 0, 1],
  seams: ['How plainly the seams between passes of the paver show, along the road, 0 to 1.', 0, 1],
  repairs: ['How much of it has been cut out and mended with newer asphalt, in rectangles, 0 to 1.', 0, 1],
  trenches: ['How many narrow trenches have been cut across or along it for pipes and mended, 0 to 1.', 0, 1],
  gloss: ['How smooth its tar is to the light where it is not worn, 0 (dull) to 1.', 0, 1],
  dust: ['How much pale dust and grit lies on it, more toward the gutter, 0 to 1.', 0, 1],
  lane: ['How wide a lane of traffic is on it, in metres: where its wheel paths run.', 2, 6],
  parked: ['How wide the row of standing cars along each curb is, in metres: where oil drips. 0: none.', 0, 4],
  seed: ['Which street of all those with these numbers it is.', 0, 1e9],
} as const satisfies Record<string, readonly [string, number, number]>;

export const concreteNumbers = {
  age: ['How many years since it was poured: what it is unless a slab says otherwise.', 0, 100],
  warmth: ['Its cast, -1 (cool grey) to 1 (warm, sandy).', -1, 1],
  vary: ['How much one slab differs from the next in colour, 0 to 1.', 0, 1],
  cure: ['How clouded each slab is from how it dried, 0 to 1.', 0, 1],
  broom: ['How plainly the lines of the broom that finished it show, 0 to 1.', 0, 1],
  pores: ['How many air holes it has, 0 to 1.', 0, 1],
  grains: ['How much sand and stone shows where the paste has worn off, 0 to 1.', 0, 1],
  stains: ['How stained it is by water and what water carries, 0 to 1.', 0, 1],
  rust: ['How many rust stains it has, 0 to 1.', 0, 1],
  grime: ['How dark it is where dirt gathers: at the foot of a wall or a curb, and in corners, 0 to 1.', 0, 1],
  chips: ['How chipped its edges and corners are, 0 to 1.', 0, 1],
  joints: ['How much dirt lies in its joints and darkens the edges of each slab, 0 to 1.', 0, 1],
  scuffs: ['How marked the face of a curb is by tyres, 0 to 1.', 0, 1],
  cracks: ['How cracked its older slabs are, 0 to 1.', 0, 1],
  relief: ['How deep its texture is, 0 to 2.', 0, 2],
  gloss: ['How smooth it is to the light, 0 (dull) to 1.', 0, 1],
  renewed: ['How many of its slabs have been replaced, and are newer and paler, 0 to 1.', 0, 1],
  margin: ['How wide the smooth band round each slab is, which the edging tool left and the broom did not reach, in metres. 0: none.', 0, 0.15],
  stone: ['How large the stone of its mix is, which shows where the paste has worn off, in metres.', 0.003, 0.03],
  seed: ['Which walk of all those with these numbers it is.', 0, 1e9],
} as const satisfies Record<string, readonly [string, number, number]>;

export const roadPaintNumbers = {
  age: ['How many years since it was painted.', 0, 30],
  fade: ['How much it fades and dulls with age, 0 to 1.', 0, 1],
  wear: ['How much of it is worn off the tops of the stones with age, 0 to 1.', 0, 1],
  crossed: ['How much more it is worn where wheels cross it, 0 to 1.', 0, 1],
  chips: ['How ragged and chipped its edges are, 0 to 1.', 0, 1],
  thick: ['How thick it lies: how much of the asphalt\'s texture it fills, 0 to 1.', 0, 1],
  uneven: ['How uneven its thickness is along the stripe, 0 to 1.', 0, 1],
  beads: ['How much light its glass beads send back toward a lamp, 0 to 1.', 0, 1],
  ghost: ['How plainly an older line shows beside it, a little off where it was repainted, 0 to 1.', 0, 1],
  dirt: ['How much dirt lies on it, 0 to 1.', 0, 1],
  seed: ['Which line of all those with these numbers it is.', 0, 1e9],
} as const satisfies Record<string, readonly [string, number, number]>;

const numbers = <T extends Record<string, number>>(given: T): T => given;

/** The asphalts known by name. The first is what a road is unless told. */
export const asphaltKinds: PartKinds = {
  residential: {
    about: 'A residential street some years after it was last resurfaced: charcoal going grey, a few sealed cracks, light wheel paths.',
    numbers: numbers({ age: 9, stone: 0.008, stones: 0.7, fines: 0.7, relief: 1, binder: 0.82, oxidation: 0.6, warmth: 0.1, contrast: 1, mottle: 0.45, patchy: 0.4, lifts: 0.35, cracks: 0.3, sealed: 0.5, crack: 0.004, stains: 0.35, polish: 0.4, ravel: 0.25, seams: 0.3, repairs: 0.12, trenches: 0.1, gloss: 0.35, dust: 0.3, lane: 3.2, parked: 2.3, seed: 1 }),
    colors: { stoneColor: '#8d8a84', stoneColor2: '#585756', tarColor: '#322f2e' },
  },
  fresh: {
    about: 'Laid this year: near black, even, its stones still coated with tar, a sheen where the roller passed.',
    numbers: numbers({ age: 0.5, stone: 0.008, stones: 0.7, fines: 0.7, relief: 0.9, binder: 0.92, oxidation: 0.6, warmth: -0.1, contrast: 1, mottle: 0.3, patchy: 0.2, lifts: 0.25, cracks: 0.3, sealed: 0.5, crack: 0.004, stains: 0.2, polish: 0.3, ravel: 0.2, seams: 0.45, repairs: 0, trenches: 0, gloss: 0.55, dust: 0.1, lane: 3.2, parked: 2.3, seed: 2 }),
    colors: { stoneColor: '#8d8a84', stoneColor2: '#585756', tarColor: '#2c2928' },
  },
  aged: {
    about: 'Fifteen years old: grey, stone showing everywhere, cracked and sealed, mended in places.',
    numbers: numbers({ age: 16, stone: 0.009, stones: 0.8, fines: 0.65, relief: 1.15, binder: 0.8, oxidation: 0.75, warmth: 0.2, contrast: 1, mottle: 0.55, patchy: 0.55, lifts: 0.4, cracks: 0.5, sealed: 0.6, crack: 0.005, stains: 0.45, polish: 0.55, ravel: 0.4, seams: 0.35, repairs: 0.3, trenches: 0.25, gloss: 0.25, dust: 0.4, lane: 3.2, parked: 2.3, seed: 3 }),
    colors: { stoneColor: '#96938c', stoneColor2: '#585756', tarColor: '#343130' },
  },
  old: {
    about: 'Thirty years without resurfacing: pale grey, the stone standing proud, cracked across, loose at the edges of its many mends.',
    numbers: numbers({ age: 30, stone: 0.01, stones: 0.9, fines: 0.55, relief: 1.4, binder: 0.78, oxidation: 0.9, warmth: 0.3, contrast: 1, mottle: 0.65, patchy: 0.7, lifts: 0.45, cracks: 0.8, sealed: 0.45, crack: 0.007, stains: 0.5, polish: 0.6, ravel: 0.7, seams: 0.4, repairs: 0.5, trenches: 0.4, gloss: 0.15, dust: 0.55, lane: 3.2, parked: 2.3, seed: 4 }),
    colors: { stoneColor: '#9d9a92', stoneColor2: '#585756', tarColor: '#363433' },
  },
  repaired: {
    about: 'A street of middling age that has been dug up often: rectangles and trenches of newer asphalt, their edges sealed.',
    numbers: numbers({ age: 12, stone: 0.008, stones: 0.75, fines: 0.7, relief: 1.05, binder: 0.82, oxidation: 0.7, warmth: 0.1, contrast: 1, mottle: 0.5, patchy: 0.5, lifts: 0.35, cracks: 0.4, sealed: 0.8, crack: 0.004, stains: 0.4, polish: 0.45, ravel: 0.3, seams: 0.3, repairs: 0.8, trenches: 0.8, gloss: 0.3, dust: 0.35, lane: 3.2, parked: 2.3, seed: 5 }),
    colors: { stoneColor: '#8d8a84', stoneColor2: '#585756', tarColor: '#322f2e' },
  },
};
export const asphaltColors = { stoneColor: '#8d8a84', stoneColor2: '#585756', tarColor: '#322f2e' };

/** The concretes known by name. The first is what a sidewalk and a curb are unless told. */
export const concreteKinds: PartKinds = {
  sidewalk: {
    about: 'A city sidewalk of some age: broomed across the way people walk, slab by slab a little different, dirt in its joints.',
    numbers: numbers({ age: 25, warmth: 0.15, vary: 0.5, cure: 0.45, broom: 0.5, pores: 0.4, grains: 0.45, stains: 0.4, rust: 0.15, grime: 0.5, chips: 0.35, joints: 0.55, scuffs: 0.5, cracks: 0.3, relief: 1, gloss: 0.12, renewed: 0.12, margin: 0.05, stone: 0.008, seed: 1 }),
    colors: { sandColor: '#8c867a' },
  },
  new: {
    about: 'Poured this year: pale, even, sharp at its edges, the broom lines crisp.',
    numbers: numbers({ age: 0.5, warmth: 0, vary: 0.15, cure: 0.3, broom: 0.75, pores: 0.25, grains: 0.1, stains: 0.05, rust: 0, grime: 0.1, chips: 0.03, joints: 0.15, scuffs: 0.1, cracks: 0, relief: 0.9, gloss: 0.15, renewed: 0, margin: 0.05, stone: 0.008, seed: 2 }),
    colors: { sandColor: '#8c867a' },
  },
  worn: {
    about: 'Sixty years old: the paste worn off its sand and stone, stained, cracked, chipped at every corner, with slabs of every age since.',
    numbers: numbers({ age: 60, warmth: 0.3, vary: 0.75, cure: 0.55, broom: 0.15, pores: 0.55, grains: 0.85, stains: 0.7, rust: 0.3, grime: 0.75, chips: 0.7, joints: 0.8, scuffs: 0.7, cracks: 0.65, relief: 1.2, gloss: 0.08, renewed: 0.3, margin: 0.04, stone: 0.014, seed: 3 }),
    colors: { sandColor: '#8a7d6a' },
  },
};
export const concreteColors = { sandColor: '#8c867a' };

/** The road paints known by name. The first is what a painted line is unless told. */
export const roadPaintKinds: PartKinds = {
  weathered: {
    about: 'Five years on the road: duller, worn off the stone tops, chipped along its edges.',
    numbers: numbers({ age: 5, fade: 0.6, wear: 0.6, crossed: 0.5, chips: 0.5, thick: 0.45, uneven: 0.5, beads: 0.5, ghost: 0.25, dirt: 0.4, seed: 1 }),
  },
  new: {
    about: 'Painted this season: bright and whole, its edges a little ragged where the spray met the stone.',
    numbers: numbers({ age: 0.3, fade: 0.6, wear: 0.6, crossed: 0.5, chips: 0.2, thick: 0.6, uneven: 0.3, beads: 0.8, ghost: 0.35, dirt: 0.1, seed: 2 }),
  },
  faded: {
    about: 'Twelve years old and due for repainting: pale, half gone, the road showing through.',
    numbers: numbers({ age: 12, fade: 0.8, wear: 0.8, crossed: 0.7, chips: 0.8, thick: 0.3, uneven: 0.7, beads: 0.2, ghost: 0.15, dirt: 0.6, seed: 3 }),
  },
};

type Rgb = readonly [number, number, number];
/** A material's settings as a mesh carries them: every number by name as `read` gives it, and each colour as three numbers (linear). */
export const pavementOf = (names: Readonly<Record<string, unknown>>, read: (name: string) => number, colors: Readonly<Record<string, Rgb>> = {}): PavementOf =>
  ({ ...Object.fromEntries(Object.keys(names).map(name => [name, Math.round(read(name) * 1e5) / 1e5])), ...Object.fromEntries(Object.entries(colors).map(([name, [r, g, b]]) => [name, [r, g, b].map(n => Math.round(n * 1e4) / 1e4)])) });
