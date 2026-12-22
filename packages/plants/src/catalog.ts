import { type ContextValues, measureGeometry, sceneValue, showcase, type ShowcaseOptions } from '@constructive-3d/core';

import { barkPatterns } from './bark-image.js';
import { crownShapes } from './crown.js';
import {
  bedDefaults, type BedKind, bedKinds, hedgeDefaults, type HedgeKind, hedgeKinds, herbsDefaults, lawnDefaults, type LawnKind, lawnKinds, swardDefaults,
} from './grounds.js';
import { venations } from './leaf-image.js';
import { flowerDefaults, fruitDefaults, leafDefaults, leafShapes, type PlantKinds } from './plant.js';
import { plantKinds } from './plant-kinds.js';
import { standDefaults } from './stand.js';

/**
 * The catalogue: every plant the package grows by name and every part it makes, described as data. Each comes with
 * what it is, the numbers and choices it takes, and scenes that show it. `docs/plants/README.md` is written from
 * this, so a host can list the same things.
 */
type Values = Record<string, unknown>;
/** One thing in a picture: what the caption says of it, and the props that make it. */
export interface PlantShown { readonly label: string; readonly props: Readonly<Values> }
/** A picture: a scene with its things in a row from left to right, and the size to render it at. */
export interface PlantPicture { readonly name: string; readonly shown: readonly PlantShown[]; readonly scene: string; readonly size: readonly [number, number] }

export interface CatalogPlant {
  readonly name: string;
  readonly about: string;
  /** Its numbers: what each is as it comes, the least and the most it can be, and what it changes. */
  readonly params: readonly { readonly name: string; readonly value: number; readonly min: number; readonly max: number; readonly note: string }[];
  /** Triangles for seed 1 with every leaf and ridge of bark built, and with them drawn as images. */
  readonly weight: { readonly mesh: number; readonly image: number };
  readonly pictures: readonly PlantPicture[];
}

export interface CatalogPlantPart {
  readonly type: string;
  readonly about: string;
  readonly numbers: readonly { readonly name: string; readonly value: number }[];
  readonly choices: readonly { readonly name: string; readonly values: readonly string[] }[];
  readonly colors: readonly string[];
  readonly pictures: readonly PlantPicture[];
}

/** Planting that covers ground: a lawn, a hedge or a bed, with its kinds. */
export interface CatalogPlanting {
  readonly type: string;
  readonly about: string;
  /** Each kind: what it is, what it sets, and its triangles: as stored, and as drawn when each part stands at every place. */
  readonly kinds: readonly { readonly name: string; readonly about: string; readonly sets: string; readonly weight: { readonly stored: number; readonly drawn: number } }[];
  /** The node's numbers. -1 as it comes: the kind's own. */
  readonly numbers: readonly { readonly name: string; readonly value: number; readonly note: string }[];
  readonly others: readonly { readonly name: string; readonly note: string }[];
  readonly colors: readonly string[];
  readonly pictures: readonly PlantPicture[];
}
/** The kinds of lawn, hedge and bed a catalogue lists. */
export interface PlantingKinds {
  readonly lawns: Readonly<Record<string, LawnKind>>;
  readonly hedges: Readonly<Record<string, HedgeKind>>;
  readonly beds: Readonly<Record<string, BedKind>>;
}

export interface PlantCatalog {
  readonly kinds: readonly CatalogPlant[];
  readonly parts: readonly CatalogPlantPart[];
  readonly plantings: readonly CatalogPlanting[];
  /** A garden: a lawn, a hedge round it, beds and a tree, each a node. */
  readonly garden: PlantPicture;
  /** A stand: one kind of tree at many places, each its own tree. */
  readonly stand: PlantPicture;
  /** A sward: grass planted by what the ground under it is. The scene also needs `@constructive-3d/patterns`, for the ground. */
  readonly sward: PlantPicture;
  /** Choices that belong to no one part: the bark a stem can have, and the shapes a grown crown can fill. */
  readonly lists: readonly { readonly name: string; readonly where: string; readonly values: readonly string[] }[];
}

/** What the numbers a kind takes change: four that every kind has, and those of a crown grown into a shape. */
const notes: Readonly<Record<string, string>> = {
  height: 'How tall it stands.',
  spread: 'How wide it reaches.',
  age: 'How far it has grown: more steps of growth, and so more boughs, fronds, canes or blades.',
  thickness: 'The radius of its trunk or stem at the ground.',
  uneven: 'How far from round its crown is: further out on one side than another, lower on one side, leaning as it rises. 0: the shape itself.',
  open: 'How much of its crown is gaps between its boughs. 0: foliage all through.',
  bend: 'How far its trunk leans and swings on the way up, as a share of its height. 0: straight.',
  rootReach: 'How far its roots run out over the ground before they go under, in trunk widths. 0: none run out, as for a tree in a well in a sidewalk, whose roots go under the paving.',
};

const leaf = '#3f7a34', tip = '#6f9a3c';
type PartSpec = { about: string; defaults: Readonly<Record<string, number>>; colors: string[]; choices?: Record<string, readonly string[]>; view: ShowcaseOptions; shown: [string, Values][] };
const partSpecs: Readonly<Record<string, PartSpec>> = {
  'c3d::leaf': {
    about: 'One leaf: a blade of a given shape along a midrib, arched, folded and twisted, with lobes, teeth, a wavy edge, veins and holes. As a mesh the blade is built; as an image it is a short strip with the leaf drawn on it.',
    defaults: leafDefaults, colors: ['color', 'tipColor', 'ribColor', 'edgeColor', 'veinColor', 'twigColor'], choices: { shape: leafShapes, venation: venations, detail: ['mesh', 'image'] },
    view: { from: [0, 1, 0.45], rest: true },
    shown: [
      ...leafShapes.map((shape): [string, Values] => [shape, { shape, width: shape === 'needle' || shape === 'strap' || shape === 'sword' ? 0.14 : 0.5, arch: 8, color: leaf, tipColor: tip }]),
      ['lobed, with veins from one point', { shape: 'round', width: 0.9, lobes: 5, lobeDepth: 0.5, veins: 5, venation: 'palmate', arch: 8, detail: 'image', color: leaf, tipColor: tip }],
      ['toothed, with veins off the midrib', { shape: 'ovate', width: 0.5, teeth: 14, veins: 7, arch: 8, detail: 'image', color: leaf, tipColor: tip }],
      ['with holes between the veins', { shape: 'heart', width: 0.8, holes: 0.7, veins: 6, arch: 8, detail: 'image', color: '#2f6b3a', tipColor: '#3f7a34' }],
    ],
  },
  'c3d::flower': {
    about: 'One flower at the end of a stem: petals in one or more rings round a centre, opened and curled by so much.',
    defaults: flowerDefaults, colors: ['color', 'tipColor', 'edgeColor', 'centerColor'], choices: { shape: leafShapes },
    view: { from: [-0.3, 0.3, 1], rest: true, turn: -90 },
    shown: [
      ['as it comes, tipped with pink', { tipColor: '#e6a8bf', centerColor: '#d9a441' }],
      ['eight narrow petals in two rings', { petals: 8, layers: 2, width: 0.03, color: '#e9c9d8', tipColor: '#c9698a', centerColor: '#d9a441' }],
      ['a cup, hardly open', { petals: 6, open: 25, curl: 5, width: 0.07, shape: 'ovate', color: '#d94f3a', tipColor: '#e9a23a', centerColor: '#3a2c20' }],
      ['wide open and curled back', { petals: 5, open: 95, curl: 60, shape: 'heart', width: 0.08, color: '#f2e9a0', tipColor: '#e9c23a', centerColor: '#8a5a2a' }],
    ],
  },
  'c3d::fruit': {
    about: 'One fruit hanging from a stalk: round, or longer than it is wide.',
    defaults: fruitDefaults, colors: ['color', 'tipColor'],
    view: { from: [-0.3, 0.35, 1], rest: true },
    shown: [['as it comes', { color: '#e08a2a' }], ['long', { length: 1.7, color: '#e9d23a', tipColor: '#9aa83a' }], ['flat', { length: 0.7, size: 0.1, color: '#b5332a' }]],
  },
};

type Evaluate = (type: string, props: Values) => ContextValues;

const plantingNotes: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  'c3d::lawn': {
    width: 'How wide the ground is, along x, about the origin.', depth: 'How deep, along z.', height: 'How tall the grass stands.',
    density: 'Tufts to a square unit of ground. 0: bare ground.', blades: 'Blades in a tuft.', stripes: 'The width of each mown stripe, on a rectangle. 0: none.',
    flowers: 'Flowers to a square unit. 0: none.', far: 'From further off than this only the ground is drawn. 0: the grass always.', seed: 'Another scattering.',
  },
  'c3d::hedge': {
    length: 'How long it is, along x, about the origin.', height: 'How tall.', width: 'How wide.', round: 'How far its top edges are rounded off, from 0 (square) to 1.',
    bumps: 'How far its surface swells and dips, as a share of its width.', leaf: 'How long each leaf is.', leaves: 'Sprays of leaves to a square unit of its surface. 0: none.',
    far: 'From further off than this only its body is drawn. 0: its leaves always.', seed: 'Another shape and scattering.',
  },
  'c3d::plantBed': {
    width: 'How wide the bed is, along x, about the origin.', depth: 'How deep, along z.', spacing: 'How far apart its plants stand.', edge: 'How high the edging round it stands. 0: none.',
    sorts: 'How many different plants of each kind are grown, from 1 to 8. Each is drawn at every place one of it stands.',
    far: 'From further off than this only the soil and edging are drawn. 0: the plants always.', seed: 'Another planting.',
  },
};
const plantingSpecs: readonly { type: string; about: string; defaults: Readonly<Record<string, number>>; from: keyof PlantingKinds; shown: Values; others: Readonly<Record<string, string>> }[] = [
  {
    type: 'c3d::lawn', from: 'lawns', defaults: lawnDefaults, shown: { width: 3, depth: 3 },
    about: 'Ground under grass. The ground is one sheet; the grass is four tufts, each drawn at thousands of places. A lawn that would be more than 60,000 tufts is thinned to that many.',
    others: { outline: 'A list of corners, each `[x, z]`: ground of any shape, in place of `width` and `depth`.' },
  },
  {
    type: 'c3d::hedge', from: 'hedges', defaults: hedgeDefaults, shown: { length: 3 },
    about: 'A hedge along a path. Its body is one mesh that swells and dips; its leaves are three sprays, each drawn all over it.',
    others: { path: 'A list of places, each `[x, z]`, in place of `length`: the hedge runs through them, keeping its width round corners. A path that ends where it began is a ring.' },
  },
  {
    type: 'c3d::plantBed', from: 'beds', defaults: bedDefaults, shown: { width: 3, depth: 2 },
    about: 'A planted bed: soil, an edging, and plants. Each kind of plant is grown a few times over and each is drawn wherever one stands. It also gives `points`: where each plant is, and its kind.',
    others: {
      outline: 'A list of corners, each `[x, z]`: a bed of any shape, in place of `width` and `depth`.',
      plants: 'A list, in place of the kind\'s own: each a kind of plant, or `{ "kind", "share", "props" }` with how much of the bed is its and settings for its `plant`.',
      detail: '`mesh` or `image`, for every plant in it.',
    },
  },
];
/** The library these scenes say they use. */
const library = '@constructive-3d/plants';

/** The nodes of a sward: land with a path and a worn place on it, and the grass planted by what that land is. */
const swardNodes = `add /geo/hills relief
set width 30
set depth 40
add /geo/walk path
set points [[-2, 0, 20], [1, 0, -20]]
set width 1.8
add /geo/corner groundMark
set points [[3.2, 0, 9.5]]
set radius 1.5
set soft 0.9
add /geo/land ground
set width 30
set depth 40
set seed 4
connect /geo/walk/geometry /geo/land/paths
connect /geo/corner/geometry /geo/land/marks
connect /geo/hills/grid /geo/land/relief
add /geo/grass sward
set height 0.09
connect /geo/land/land /geo/grass/land
add /geo/herbs herbs
set height 0.09
connect /geo/land/land /geo/herbs/land
`;
const swardScene = `use ${library}

world origin 37.7749 -122.4194 10
world timezone America/Los_Angeles
world datetime 2026-06-18T16:30:00-07:00
world sky on
world sky lighting on
world sky intensity 0.7
world sun on
view transform agx
display none

# A sward: grass planted by what the ground under it is. The ground is from @constructive-3d/patterns.

s Cam0
position 1.4 1.1 15.5
camera lookat 0.6 0 9.5
fovy 44
zfar 6000

${swardNodes}add geo
name land
connect /geo/land/geometry /obj/land/geometry
add geo
name grass
connect /geo/grass/geometry /obj/grass/geometry
add geo
name herbs
connect /geo/herbs/geometry /obj/herbs/geometry
`;
/** The nodes of a stand: seven oaks, each its own tree. */
const standNodes = `add /geo/trees stand
set kind oak
set points [[-13, 0, -2], [-3, 0, 3], [8, 0, -1], [19, 0, 4], [-9, 0, -19], [5, 0, -22], [17, 0, -17]]
`;
const standScene = `use ${library}

world origin 37.7749 -122.4194 10
world timezone America/Los_Angeles
world datetime 2026-06-18T16:30:00-07:00
world sky on
world sky lighting on
world sky intensity 0.7
world sun on
view transform agx
display none

# A stand: one kind of tree at many places, and no two alike.

s Cam0
position 3 3.2 30
camera lookat 3 4.4 0
fovy 40
zfar 6000

add /geo/lawn lawn
set width 90
set depth 70
set density 0
add geo
name lawn
connect /geo/lawn/geometry /obj/lawn/geometry

${standNodes}add geo
name trees
connect /geo/trees/geometry /obj/trees/geometry
`;
const gardenScene = `use ${library}

world origin 37.7749 -122.4194 10
world timezone America/Los_Angeles
world datetime 2026-06-18T15:30:00-07:00
world sky on
world sky lighting on
world sky intensity 0.7
world sun on
view transform agx
display none

# A garden: a lawn, a hedge round three sides, two beds and a tree.

s Cam0
position -7.5 4.6 11
camera lookat 0.5 0.4 -1
fovy 36

add /geo/ground box
set width 60
set height 0.1
set depth 60
add geo
name ground
position 0 -0.06 0
diffuse 0.62 0.6 0.55 1
connect /geo/ground/geometry /obj/ground/geometry

add /geo/lawn lawn
set kind lawn
set width 12
set depth 8
add geo
name lawn
connect /geo/lawn/geometry /obj/lawn/geometry

add /geo/hedge hedge
set kind box
set path [[-6.4, 4.2], [-6.4, -4.4], [6.4, -4.4], [6.4, 4.2]]
add geo
name hedge
connect /geo/hedge/geometry /obj/hedge/geometry

add /geo/border plantBed
set kind border
set width 10
set depth 1.4
add geo
name border
position 0 0 -3.2
connect /geo/border/geometry /obj/border/geometry

add /geo/roses plantBed
set kind roses
set outline [[3.2, 0.2], [5.6, 0.2], [5.6, 3.4], [4.4, 3.8], [3.2, 3]]
add geo
name roses
connect /geo/roses/geometry /obj/roses/geometry

add /geo/tree plant
set kind blossom
set height 4.5
set detail image
add geo
name tree
position -3.6 0 0.6
connect /geo/tree/geometry /obj/tree/geometry
`;
/** Pictures of a list of things, a few to a picture. */
function pictures(name: string, shown: readonly PlantShown[], type: string, evaluate: Evaluate, each: number, gap: (box: readonly number[]) => number, options?: ShowcaseOptions): PlantPicture[] {
  const out: PlantPicture[] = [];
  for (let i = 0; i < shown.length; i += each) {
    const some = shown.slice(i, i + each), title = shown.length > each ? `${name}-${i / each + 1}` : name;
    const things = some.map(one => ({ type, props: one.props, outputs: { geometry: evaluate(type, { ...one.props }).geometry } as ContextValues }));
    const widest = Math.max(...things.map(thing => { const { box } = measureGeometry(thing.outputs.geometry); return Math.max(box[3] - box[0], options?.turn ? box[5] - box[2] : 0); }));
    out.push({ name: title, shown: some, ...showcase(title, some.map(one => one.label), things, gap([widest]), { ...options, library }) });
  }
  return out;
}

/**
 * Everything the package makes, described. `evaluate` builds a node of a type from its props: pass the `evaluate`
 * of the node types the package is installed with, as `scripts/catalog.mts` does.
 */
export function plantCatalog(
  evaluate: Evaluate, kinds: PlantKinds = plantKinds, grounds: PlantingKinds = { lawns: lawnKinds, hedges: hedgeKinds, beds: bedKinds },
): PlantCatalog {
  const within = (value: number, { min, max }: { min: number; max: number }) => +Math.min(max, Math.max(min, value)).toPrecision(3);
  const entries = Object.entries(kinds).map(([name, kind]): CatalogPlant => {
    const params = Object.entries((kind.params ?? {}) as Record<string, { default: number; min: number; max: number }>);
    const of = (param: string) => params.find(([key]) => key === param)?.[1];
    const height = of('height'), spread = of('spread'), age = of('age');
    const shown: PlantShown[] = [
      ...[1, 2, 3].map(seed => ({ label: 'seed ' + seed, props: { kind: name, seed } })),
      ...(height ? [{ label: 'shorter', props: { kind: name, seed: 1, height: within(height.default * 0.6, height) } }] : []),
      ...(spread ? [{ label: 'wider', props: { kind: name, seed: 1, spread: within(spread.default * 1.5, spread) } }] : []),
      ...(age ? [{ label: 'younger', props: { kind: name, seed: 1, age: within(Math.round(age.default * 0.6), age) } }] : []),
    ];
    const weigh = (detail: string) => measureGeometry(evaluate('c3d::plant', { kind: name, seed: 1, detail }).geometry).drawn;
    return {
      name, about: typeof kind.about === 'string' ? kind.about : '',
      params: params.map(([param, range]) => ({ name: param, value: range.default, min: range.min, max: range.max, note: notes[param] ?? '' })),
      weight: { mesh: weigh('mesh'), image: weigh('image') },
      pictures: pictures('plant-' + name, shown, 'c3d::plant', evaluate, 6, ([wide]) => wide * 0.12),
    };
  });
  const parts = Object.entries(partSpecs).map(([type, spec]): CatalogPlantPart => ({
    type, about: spec.about, colors: spec.colors,
    numbers: Object.entries(spec.defaults).map(([name, value]) => ({ name, value })),
    choices: Object.entries(spec.choices ?? {}).map(([name, values]) => ({ name, values })),
    pictures: pictures('part-' + type.split('::')[1], spec.shown.map(([label, props]) => ({ label, props })), type, evaluate, 6, ([wide]) => wide * (spec.view.turn ? 0.5 : 0.25), spec.view),
  }));
  const plantings = plantingSpecs.map((spec): CatalogPlanting => {
    const own = grounds[spec.from] as unknown as Readonly<Record<string, { about: string; colors: Readonly<Record<string, string>> } & Readonly<Record<string, unknown>>>>;
    const shown = Object.keys(own).map(name => ({ label: name, props: { kind: name, ...spec.shown } }));
    return {
      type: spec.type, about: spec.about, colors: Object.keys(Object.values(own)[0].colors),
      kinds: Object.entries(own).map(([name, kind]) => {
        const { stored, drawn } = measureGeometry(evaluate(spec.type, { kind: name, ...spec.shown }).geometry);
        const sets = Object.entries(kind).filter(([key]) => key !== 'about').map(([key, value]) => (key === 'colors'
          ? Object.entries(value as Record<string, string>).map(([color, hex]) => `\`${color}\` ${hex}`).join(', ')
          : key === 'plants' ? 'plants ' + (value as { kind: string; share?: number }[]).map(plant => `\`${plant.kind}\`${plant.share && plant.share !== 1 ? ' ×' + plant.share : ''}`).join(', ')
            : `\`${key}\` ${String(value)}`)).join(', ');
        return { name, about: kind.about, sets, weight: { stored, drawn } };
      }),
      numbers: Object.entries(spec.defaults).map(([name, value]) => ({ name, value, note: plantingNotes[spec.type][name] ?? '' })),
      others: Object.entries(spec.others).map(([name, note]) => ({ name, note })),
      pictures: pictures('planting-' + spec.type.split('::')[1], shown, spec.type, evaluate, 5, ([wide]) => wide * 0.12, { from: [-0.3, 0.42, 1], at: '15:00' }),
    };
  });
  return {
    kinds: entries, parts, plantings,
    garden: { name: 'planting-garden', shown: [{ label: 'a garden', props: {} }], scene: gardenScene, size: [1200, 520] },
    stand: { name: 'planting-stand', shown: [{ label: 'a stand of oaks', props: {} }], scene: standScene, size: [1200, 520] },
    sward: { name: 'planting-sward', shown: [{ label: 'a sward', props: {} }], scene: swardScene, size: [1200, 520] },
    lists: [
      { name: 'Bark', where: '`pattern` of `branchTube`, and `stems.pattern` of a plant\'s definition', values: barkPatterns },
      { name: 'Crown shapes', where: '`skeleton.crown.shape` of a plant\'s definition, for a crown grown by competing for space', values: crownShapes },
    ],
  };
}

/** A picture and, under it, what each thing in it is and the settings that make it. */
function shownAs(picture: PlantPicture, images: string): string {
  const made = (props: Readonly<Values>): string => Object.entries(props).filter(([name]) => !('seed' in props && name === 'kind')).map(([name, value]) => `\`${name} ${sceneValue(value)}\``).join(', ');
  const lines = picture.shown.map(one => (made(one.props) && !/^seed \d+$/.test(one.label) ? `${one.label}: ${made(one.props)}` : one.label));
  return `![${picture.shown.map(one => one.label).join(', ')}](${images}/${picture.name}.jpg)\n\n`
    + (lines.length > 1 ? `Left to right:\n\n${lines.map((line, i) => `${i + 1}. ${line}`).join('\n')}\n\n` : '');
}
const count = (n: number): string => Math.round(n).toLocaleString('en-US');

/** The catalogue as a page of Markdown, with its pictures in the documentation gallery, or in `images`. */
export function plantCatalogMarkdown(catalog: PlantCatalog, images = '../gallery/catalog/plants'): string {
  let page = `# Plants: the catalogue

Everything \`@constructive-3d/plants\` grows by name: ${catalog.kinds.length} kinds of plant, and the parts they are made of. Each is a node in a
scene.

This page is written by the package from its own data (\`plantCatalog()\`), so it lists what the code holds:
\`node packages/plants/scripts/catalog.mts\` writes it again, and \`--render\` makes the pictures. How a plant
is grown, and how to write one of your own, is in the specification under [Plants](../SPEC.md#plants).

- [Kinds](#kinds): ${catalog.kinds.map(kind => `[\`${kind.name}\`](#${kind.name})`).join(', ')}
- [Parts](#parts): ${catalog.parts.map(part => `[\`${part.type}\`](#${part.type.replaceAll(':', '')})`).join(', ')}
- [Planting that covers ground](#planting-that-covers-ground): ${catalog.plantings.map(planting => `[\`${planting.type}\`](#${planting.type.replaceAll(':', '')})`).join(', ')}
- [A plant of your own](#a-plant-of-your-own): a \`definition\`, \`branchTube\` and \`plantStamp\`
- [How heavy each kind is](#how-heavy-each-kind-is)

## Kinds

A kind is a skeleton, stems and leaves over a few numbers. The seed varies it: no two seeds grow the same plant.

    add /geo/tree plant
    set kind oak
    set seed 7
    set height 10
    set detail image

`;
  for (const kind of catalog.kinds) {
    page += `### \`${kind.name}\`\n\n${kind.pictures.map(picture => shownAs(picture, images)).join('')}${kind.about}\n\n`
      + '| Number | As it comes | From | To | What it changes |\n| --- | ---: | ---: | ---: | --- |\n'
      + kind.params.map(param => `| \`${param.name}\` | ${param.value} | ${param.min} | ${param.max} | ${param.note} |\n`).join('') + '\n';
  }
  page += `## Parts

Each part is a node of its own, and a plant puts one at every mark of its skeleton. Sizes are in scene units.

`;
  for (const part of catalog.parts) {
    page += `### \`${part.type}\`\n\n${part.pictures.map(picture => shownAs(picture, images)).join('')}${part.about}\n\n`
      + '| Numbers | |\n| --- | --- |\n'
      + `| As it comes | ${part.numbers.map(number => `\`${number.name}\` ${number.value}`).join(', ')} |\n`
      + part.choices.map(choice => `| \`${choice.name}\` | ${choice.values.map(value => '`' + value + '`').join(', ')} |\n`).join('')
      + `| Colours | ${part.colors.map(color => '`' + color + '`').join(', ')} |\n\n`;
  }
  page += catalog.lists.map(list => `**${list.name}** (${list.where}): ${list.values.map(value => '`' + value + '`').join(', ')}.\n\n`).join('');
  page += `## A plant of your own

A kind is a **definition**: the numbers that can be set, a skeleton of stems that branch, and what grows at its marks. \`definition\` on \`plant\` gives one in the scene in place of a \`kind\`, and \`params\` sets any of its numbers that are not \`height\`, \`spread\`, \`age\` or \`thickness\`:

    add /geo/reed plant
    set definition {"params": {"height": {"default": 1.2, "min": 0.2, "max": 4}, "lean": 12}, "derive": {"leaf": "height*0.5"}, "skeleton": {"axiom": "^(90)[&(\${lean})S]/(120)[&(\${lean})S]/(120)[&(\${lean})S]", "rules": ["S = !(0.012)F(\${height})L"], "generations": 1, "angle": 25, "step": 1}, "stems": {"radius": 1, "sides": 5, "color": "#6a7a3a"}, "leaves": {"L": {"length": "leaf", "width": "leaf*0.08", "shape": "lance", "color": "#5d8a34"}}, "fit": false}
    set params {"lean": 20}
    set seed 3

[The specification](../SPEC.md#plants) says what each part of a definition means. A program that reads scenes adds definitions by name, and they are then kinds like the ones above: \`plants(contexts, { kinds: { reed: { ... } } })\`. [Digital assets](../assets.md) says how kinds and definitions work across every package.

Two more nodes are what a plant is made with, for a plant put together by hand. \`branchTube\` wraps a tube round each curve of its \`paths\`, at \`radius\`, with \`sides\` sides; \`bark\` (0 to 1) cuts furrows that deep and \`ridges\` is how many run round the stem, in \`barkColor\`. With \`detail image\` the bark is drawn instead, as an image of its shade and one of how it stands, \`resolution\` pixels across: ridges of their own height and tone, cracks that gape along the stem, and each ridge split and flaking. \`span\` is how much bark one image is across, so that a ridge is as wide on a trunk as on a bough, and \`damp\` is how high the wet of the ground darkens the wood. \`collar\` joins every stem to the one it grew from: a limb runs into its stem in a curve and is lit across the join, the limb that carries a stem on tapers out of it, and a stem's end is rounded over. \`young\` is the width under which wood has not cracked yet: a stem no wider has an eighth of the bark, one three times as wide all of it. \`plantStamp\` makes a node of \`type\` at every point: \`props\` are the settings every copy shares, \`bind\` takes a setting from each point, and \`orient\` is how each copy is turned.

    add /geo/shoots lsystem
    set axiom "^(90)!(0.06)A(6)"
    set rules ["A(n) ? n > 0 = F(0.45)!(n*0.008)[+(48)F(0.3)K(n)]/(137.5)A(n-1)"]
    set generations 7
    set marks K
    set seed 1
    add /geo/wood branchTube
    connect /geo/shoots/polylines /geo/wood/paths
    add /geo/foliage plantStamp
    set type leaf
    set bind {"length": {"from": "value", "scale": 0.16, "offset": 0.3}}
    connect /geo/shoots/points /geo/foliage/points

`;
  page += `## Planting that covers ground

A lawn, a hedge and a bed are each one node. What repeats in them (a tuft of grass, a spray of leaves, a plant) is
made a few times and drawn at every place it stands, so a lawn of a hundred thousand triangles is stored as a
few hundred; and from further off than \`far\` only the ground or the body under it is drawn.

![a garden](${images}/${catalog.garden.name}.jpg)

That garden is a lawn, a hedge round three sides of it, two beds and a tree:

    add /geo/lawn lawn
    set kind lawn
    set width 12
    set depth 8
    add geo
    name lawn
    connect /geo/lawn/geometry /obj/lawn/geometry

    add /geo/hedge hedge
    set kind box
    set path [[-6.4, 4.2], [-6.4, -4.4], [6.4, -4.4], [6.4, 4.2]]
    add geo
    name hedge
    connect /geo/hedge/geometry /obj/hedge/geometry

    add /geo/roses plantBed
    set kind roses
    set outline [[3.2, 0.2], [5.6, 0.2], [5.6, 3.4], [4.4, 3.8], [3.2, 3]]
    add geo
    name roses
    connect /geo/roses/geometry /obj/roses/geometry

A bush on its own is a plant (\`boxwood\`, \`lavender\`, \`hydrangea\`, \`rose\`, \`fern\`, \`agave\`, \`fountain\`, \`shrub\`),
and many of one are \`copy\` with \`instances "on"\`: the plant once, drawn at every point.

`;
  for (const planting of catalog.plantings) {
    page += `### \`${planting.type}\`\n\n${planting.pictures.map(picture => shownAs(picture, images)).join('')}${planting.about}\n\n`
      + '| Kind | What it is | It sets | Stored | Drawn |\n| --- | --- | --- | ---: | ---: |\n'
      + planting.kinds.map(kind => `| \`${kind.name}\` | ${kind.about} | ${kind.sets} | ${count(kind.weight.stored)} | ${count(kind.weight.drawn)} |\n`).join('')
      + '\nStored and drawn are triangles, for the one pictured.\n\n'
      + '| Setting | As it comes | Meaning |\n| --- | ---: | --- |\n'
      + `| \`kind\` | \`${planting.kinds[0].name}\` | ${planting.kinds.map(kind => '`' + kind.name + '`').join(', ')}. |\n`
      + planting.numbers.map(number => `| \`${number.name}\` | ${number.value === -1 ? 'the kind\'s' : number.value} | ${number.note} |\n`).join('')
      + planting.others.map(other => `| \`${other.name}\` | | ${other.note} |\n`).join('')
      + `| ${planting.colors.map(color => '`' + color + '`').join(', ')} | the kind's | Colours, such as \`"#3f7a2c"\`. |\n\n`;
  }
  const lawns = catalog.plantings.find(planting => planting.type === 'c3d::lawn')?.kinds.map(kind => kind.name) ?? Object.keys(lawnKinds);
  page += `### \`c3d::stand\`

![a stand of oaks](${images}/${catalog.stand.name}.jpg)

One kind of tree at many places, and no two alike. A tree copied to several places is seen at once for what it is:
the same bough at the same angle on each. A stand grows a few trees of the kind, each from its own seed and of its
own size, and stands one at every point: never the one its neighbour in the list is (or, where a point carries a
\`seed\` of its own as a city's do, the tree that seed picks, so it keeps its tree when other points move), turned its own way, and a
little larger or smaller again. What each tree does to the ground (shade, fallen leaves, bare earth at its roots)
goes with it, so a \`ground\` of \`@constructive-3d/patterns\` answers to every tree of the stand.

A street of trees seen from the air is most of what a picture draws: an oak is a hundred thousand triangles. So a
\`plant\` can be made \`coarse\` (a number from 1, the plant as it is, to 64; past 64 and up to 1024 its crown is the lumps its leaves fill, a few hundred faces, for a tree seen from the air): the same plant from the same seed,
with that many times fewer leaves, each larger so the crown is as full and set back so it is no wider, and wood
of fewer sides and turns without the twigs too thin to see. \`levels\` on a stand say from what distance each
tree is drawn so: at 6 an oak is a third of itself and at 24 a tenth, and from a street away neither is told
from the tree.

${standNodes.trimEnd().split('\n').map(line => '    ' + line).join('\n')}

| Setting | As it comes | Meaning |
| --- | ---: | --- |
| \`kind\` | \`oak\` | Any kind of plant. |
| \`sorts\` | ${standDefaults.sorts} | How many different trees are grown, from 1 to 12. Each is drawn at every place one of it stands. |
| \`vary\` | ${standDefaults.vary} | How much the trees differ in size, as a share, from 0 to 0.6: larger or smaller together, and taller or broader by a third as much. |
| \`seed\` | ${standDefaults.seed} | Another stand. |
| \`points\` | | Where they stand: a list of \`[x, z]\` or \`[x, y, z]\`. As an input, what \`drape\` or \`scatter\` gives. |
| \`props\` | | Settings for every tree, as on \`plant\`: \`{ "height": 12, "params": { "open": 0.7 } }\`. |
| \`detail\` | | \`mesh\` or \`image\`, for every tree. |
| \`levels\` | | The trees from each distance outward: \`[{ "distance": 90, "props": { "coarse": 6 } }, { "distance": 300, "props": { "coarse": 24 } }]\`. Each is the same tree grown with those settings over its own, or with \`"props": null\` not drawn. |
| \`cell\` | ${standDefaults.cell} | With \`levels\`: the trees are grouped by squares of ground this wide, and each group shows the tree for its distance. |

### \`c3d::sward\`

![a sward](${images}/${catalog.sward.name}.jpg)

The grass itself, on ground that says what it is. A \`ground\` of \`@constructive-3d/patterns\` hands on what it
worked out as \`land\`: where a path runs, where it is bare, where leaves lie, how well its cover grows, and its
heights. \`sward\` plants by that. Blades stand in sods a third of a metre square, laid edge to edge: whole where
the cover is whole, thin through bare earth and under leaves and along the side of a path, none on the path; pale
and short where the cover grows poorly, deep and long where it grows well, in patches with no edge to them.

No two stretches of it are alike, and each is like the stretch beside it. Every sod is tinted where it stands: by
how the ground says its cover grows there (so grass and ground are one lawn), by which of two sorts of grass it
is, a bluer and a yellower, in stands a stride or two across, and a little by chance. It is longer in one place
than another, and lies over the way the grass round it lies. Within a sod the blades stand in tufts, fine blades
and broad ones together.

${swardNodes.trimEnd().split('\n').map(line => '    ' + line).join('\n')}

How many blades it takes depends on how the grass is seen. A line of sight that meets a lawn at a low angle runs a
long way through the blades before it reaches the earth, so far off a few wide blades hide as much as very many
narrow ones do close to. Near the eye a sod is all its blades; from \`near\` a third as many, each twice as wide;
from \`middle\` a ninth; from \`far\` it is not drawn, and the ground's own image is the grass. A blade is one
sheet that draws in to its tip along a curve, lit as the ground is from whichever side it is seen, so a lawn is
not half in its own shade; and grass takes shadow but casts none.

| Setting | As it comes | Meaning |
| --- | ---: | --- |
| \`kind\` | \`${lawns[0]}\` | ${lawns.map(name => '`' + name + '`').join(', ')}: a kind of lawn, for its height and colours. |
| \`height\` | the kind's | How tall the grass is, in metres. |
| \`blades\` | ${swardDefaults.blades} | Blades to the square metre, near the eye. 0: none. |
| \`near\`, \`middle\`, \`far\` | ${swardDefaults.near}, ${swardDefaults.middle}, ${swardDefaults.far} | How far off a sod is drawn with a third of its blades, with a ninth, and not at all. |
| \`fade\` | ${swardDefaults.fade} | Grass does not stop at a line: over this share of \`far\` it sinks into the ground before it stops being drawn, and over this share of \`reach\` it grows shorter to nothing. 0: it stops. |
| \`around\`, \`reach\` | | A place, \`[x, z]\` or \`[x, y, z]\`, and a distance: grass only so far about that place (where the eye is, on a large ground). \`reach\` 0: everywhere. |
| \`edge\` | ${swardDefaults.edge} | Over so many metres from the edge of its land the grass grows shorter to nothing: for land with a country going on beyond it. 0: grass to the edge. |
| \`most\` | ${swardDefaults.most} | The most sods: a larger ground is given larger ones. |
| \`seed\` | 0 | Another sward. |
| \`color\`, \`tipColor\`, \`straw\` | the kind's | Colours, such as \`"#3f7a2c"\`: a blade's root, its tip, and a dead blade. |

### \`c3d::herbs\`

What grows in grass that is not grass, planted from the same \`land\` as the sward (the scene above has both). A
lawn that is all one plant is a carpet. Here each thing stands where the ground suits it:

- **Clover**, in patches a couple of strides across with soft edges, where the cover grows middling or better.
  A clump is a few stalks from one place, each holding three leaflets level at the top of the grass; some carry a
  white flower.
- **Rosettes**, the flat weeds of trodden ground: the worse the cover grows the more of them, most along a path and
  round bare earth, and one here and there anywhere. Some carry a yellow flower on a stalk.
- **Seed heads**, where the grass grows well and has been left, in stretches: thin leaning stalks three times the
  height of the grass.

None stands on a path or on bare earth. Each is a few shapes drawn at every place one stands, tinted one by one,
out to \`far\`.

| Setting | As it comes | Meaning |
| --- | ---: | --- |
| \`clover\` | ${herbsDefaults.clover} | Clumps of clover to the square metre, in the thick of a patch. 0: none. |
| \`weeds\` | ${herbsDefaults.weeds} | Rosettes to the square metre where the cover does worst. 0: none. |
| \`heads\` | ${herbsDefaults.heads} | Seed heads to the square metre where the grass is left long. 0: none. |
| \`flowers\` | ${herbsDefaults.flowers} | The share of rosettes in flower; clover flowers a little over half as often. |
| \`height\` | ${herbsDefaults.height} | How tall the grass they stand in is, in metres: give it the sward's. |
| \`far\` | ${herbsDefaults.far} | How far off they are drawn. 0: at any distance. |
| \`fade\` | ${herbsDefaults.fade} | Over this share of \`far\` they sink into the ground before they stop being drawn. 0: they stop at a line. |
| \`around\`, \`reach\` | | As on \`sward\`. |
| \`most\` | ${herbsDefaults.most} | The most plants: more are thinned evenly. |
| \`seed\` | 0 | Other patches. |
| \`cloverColor\`, \`weedColor\`, \`headColor\`, \`flowerColor\`, \`cloverFlower\` | | Colours, such as \`"#44904a"\`. |

## How heavy each kind is

Triangles for seed 1. With \`detail "image"\` each leaf is a short strip with the leaf drawn on it, and bark is
drawn on the stem.

| Kind | \`detail "mesh"\` | \`detail "image"\` |
| --- | ---: | ---: |
${catalog.kinds.map(kind => `| \`${kind.name}\` | ${count(kind.weight.mesh)} | ${count(kind.weight.image)} |\n`).join('')}`;
  return page;
}
