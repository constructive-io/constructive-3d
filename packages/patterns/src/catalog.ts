import { type ContextValues, sceneValue, showcase } from '@constructive-3d/core';

import { type CloudDefinition, type CloudKinds, cloudKinds, cloudLayer } from './cloud-kinds.js';
import { groundFields } from './ground.js';
import type { PatternDefinition, PatternKinds } from './pattern.js';
import { patternKinds } from './pattern-kinds.js';
import { type SeaState, seaState } from './sea-state.js';
import { skyFile, skyScene } from './skies.js';
import { type SkyDefinition, type SkyKinds, skyKinds } from './sky-kinds.js';
import { strewKinds } from './strew.js';
import { type WaterKinds, waterKinds, type Wave } from './water-kinds.js';

/**
 * The catalogue: every pattern the package knows by name, described as data. Each comes with what it is, its
 * numbers and colours, the definition itself, and scenes that show it. `docs/patterns/README.md` is written from
 * this, so a host can list the same things.
 */
type Values = Record<string, unknown>;
/** One thing in a picture: what the caption says of it, and the props that make it. */
export interface PatternShown { readonly label: string; readonly props: Readonly<Values> }
/** A picture: a scene with its things in a row from left to right, and the size to render it at. */
export interface PatternPicture { readonly name: string; readonly shown: readonly PatternShown[]; readonly scene: string; readonly size: readonly [number, number] }

export interface CatalogPattern {
  readonly name: string;
  readonly about: string;
  /** How far one tile reaches, in scene units. */
  readonly size: number;
  /** Its numbers: what each is as it comes, the least and the most it can be, and what it changes. */
  readonly params: readonly { readonly name: string; readonly value: number; readonly min?: number; readonly max?: number; readonly note: string }[];
  readonly colors: readonly { readonly name: string; readonly value: string }[];
  /** Which images it gives besides its colours. */
  readonly relief: boolean;
  readonly roughness: boolean;
  /** The definition, as a scene would write it. */
  readonly definition: PatternDefinition;
}

export interface PatternCatalog {
  readonly kinds: readonly CatalogPattern[];
  /** Every kind as a panel, a few to a picture; then one kind changed by its numbers, colours and seed. */
  readonly pictures: readonly PatternPicture[];
  readonly changed: PatternPicture;
  /** Every kind of cloud, each with a picture of the sky it makes, and one kind at four times of day. */
  readonly clouds: readonly (CatalogPattern & { readonly height: number; readonly picture: PatternPicture })[];
  readonly cloudsByDay: readonly PatternPicture[];
  /** Every kind of water: what it is, its waves, its surface as a pattern, and a picture. */
  readonly waters: readonly {
    readonly name: string; readonly about: string; readonly waves: readonly Wave[]; readonly flow?: { readonly speed: number; readonly toward: number };
    readonly surface: CatalogPattern; readonly picture: PatternPicture;
  }[];
  /** The sea under winds of several strengths: the wind, what it raises, and a picture. */
  readonly waterWinds: readonly { readonly name: string; readonly speed: number; readonly sea: SeaState; readonly picture: PatternPicture }[];
  /** The sea coming in to a beach. */
  readonly shore?: PatternPicture;
  /** Ground that answers to what is on it: a lawn with a path, a worn corner and fallen leaves. */
  readonly ground: PatternPicture;
  /** A pond in the rain. */
  readonly rain?: PatternPicture;
  /** Every sky by name: what it is, what it sets, the file a scene includes it by, and a picture. */
  readonly skies: readonly { readonly name: string; readonly about: string; readonly sky: SkyDefinition; readonly file: string; readonly text: string; readonly picture: PatternPicture }[];
  /** A few skies at other times of day. */
  readonly skiesByDay: readonly PatternPicture[];
  /** The functions an expression can call, for the page. */
  readonly functions: readonly { readonly name: string; readonly gives: string }[];
}

type Evaluate = (type: string, props: Values) => ContextValues;
// Each is shown lying flat, from above, where the sun reaches it.
const panel = { width: 2.4, depth: 2.4, resolution: 256 };

function picture(name: string, shown: readonly PatternShown[], evaluate: Evaluate): PatternPicture {
  const things = shown.map(one => ({ type: 'c3d::surfacePattern', props: one.props, outputs: { geometry: evaluate('c3d::surfacePattern', { ...one.props }).geometry } as ContextValues }));
  return { name, shown, ...showcase(name, shown.map(one => one.label), things, 0.3, { from: [0, 1, 0.5], rest: true, at: '13:00' }) };
}

const functions: PatternCatalog['functions'] = [
  { name: 'noise2(x, y)', gives: 'Smooth noise, from −1 to 1.' },
  { name: 'fbm(x, y, octaves, gain)', gives: 'Noise summed over several scales, each finer and fainter: from −1 to 1. Clouds, blotches, grain.' },
  { name: 'ridged(…)`, `billow(…)', gives: 'The same sum with sharp ridges, or with rounded billows: from 0 to 1.' },
  { name: 'worley(x, y)', gives: 'The distance to the nearest of a scatter of points: round cells, pebbles, pits.' },
  { name: 'worley2(x, y)', gives: '0 along the lines where two cells meet: joints, cracks, veins.' },
  { name: 'cell(x, y)', gives: 'A number from 0 to 1 for the cell a place is in: a different shade for every stone.' },
  { name: 'brick(x, y, length, height, mortar)', gives: 'How far a place is into its brick: 0 in a joint.' },
  { name: 'brickid(x, y, length, height)', gives: 'A number from 0 to 1 for the brick a place is in.' },
  { name: 'checker(x, y)', gives: '0 or 1, in squares.' },
  { name: 'smoothstep(a, b, x)`, `step(edge, x)', gives: 'A soft or a hard edge at a value.' },
  { name: 'mix(a, b, u)`, `clamp`, `fit`, `bias`, `gain', gives: 'Shaping a value.' },
  { name: 'fract(x)`, `floor(x)`, `modulo(a, b)', gives: 'Repeating: stripes, rows, boards.' },
  { name: 'rand(seed)', gives: 'A number from 0 to 1 for a whole number: a tone for each row or board.' },
];

/** A sky seen from the ground: someone standing in a field, looking up and ahead. */
/** A night with a moon to see by: six days after the 18th of June the others are drawn on, the moon is four fifths lit and high in the south. */
const MOONLIT = '2026-06-24T23:00';

function skyPicture(name: string, shown: PatternShown, when = '15:30'): PatternPicture {
  const settings = Object.entries(shown.props).map(([key, value]) => `set ${key} ${sceneValue(value)}\n`).join('');
  const scene = `world origin 37.7749 -122.4194 10
world timezone America/Los_Angeles
world datetime ${when.includes('T') ? when : '2026-06-18T' + when}:00-07:00
world sky on
world sky lighting on
world environment nishita
world sun on
view transform agx
display none

# ${name}: ${shown.label}.

s Cam0
position 0 1.7 0
camera lookat 0 42 -100
fovy 62

add /geo/ground box
set width 4000
set height 0.1
set depth 4000
add geo
name ground
position 0 -0.05 0
diffuse 0.36 0.46 0.3 1
connect /geo/ground/geometry /obj/ground/geometry

add /geo/sky clouds
${settings}add geo
name clouds
connect /geo/sky/geometry /obj/clouds/geometry
`;
  return { name, shown: [shown], scene, size: [1200, 460] };
}

/** The nodes of a ground that answers: rolling land, a path across a lawn, a corner cut by feet, a drift of leaves, and stones and leaves lying on it. */
const groundNodes = `add /geo/hills relief
set width 60
set depth 90
add /geo/walk path
set points [[-3, 0, 30], [2, 0, -40]]
set width 2.4
add /geo/corner groundMark
set points [[-6.5, 0, 9]]
set radius 2.4
set soft 0.9
add /geo/fall groundMark
set field litter
set points [[5, 0, 8], [8, 0, 3]]
set radius 4.5
set strength 0.72
set soft 1
add /geo/land ground
set width 60
set depth 90
set seed 4
connect /geo/walk/geometry /geo/land/paths
connect /geo/corner/geometry /geo/land/marks
connect /geo/fall/geometry /geo/land/on
connect /geo/hills/grid /geo/land/relief
add /geo/stones strew
connect /geo/land/land /geo/stones/land
add /geo/leaves strew
set kind leaves
connect /geo/land/land /geo/leaves/land
`;

/** A lawn with a path across it, seen from a man's height on the path. */
function groundPicture(): PatternPicture {
  const scene = `world origin 37.7749 -122.4194 10
world timezone America/Los_Angeles
world datetime 2026-06-18T15:30:00-07:00
world sky on
world sky lighting on
world environment nishita
world sun on
view transform agx
display none

# ground: a lawn that answers to a path, a worn corner and a drift of leaves.

s Cam0
position -1.2 1.5 17
camera lookat 0.6 0 8
fovy 46
zfar 6000

${groundNodes}add geo
name land
connect /geo/land/geometry /obj/land/geometry
add geo
name stones
connect /geo/stones/geometry /obj/stones/geometry
add geo
name leaves
connect /geo/leaves/geometry /obj/leaves/geometry

add /geo/sky clouds
set kind cumulus
add geo
name clouds
connect /geo/sky/geometry /obj/clouds/geometry
`;
  return { name: 'ground', shown: [{ label: 'rolling ground with a path, a worn corner, fallen leaves and stones', props: {} }], scene, size: [1200, 460] };
}

/** A pond in the rain, seen from its edge, close enough to see the rings. */
function rainPicture(): PatternPicture {
  const shown = { label: 'pond, in the rain', props: { kind: 'pond', rain: 0.6 } };
  const scene = `world origin 37.7749 -122.4194 10
world timezone America/Los_Angeles
world datetime 2026-06-18T16:30:00-07:00
world sky on
world sky lighting on
world environment nishita
world sun on
view transform agx
display none

# water-rain: ${shown.label}.

s Cam0
position 0 1.1 5
camera lookat 0 0 -1
fovy 46
zfar 6000

add /geo/water water
${Object.entries(shown.props).map(([key, value]) => `set ${key} ${sceneValue(value)}\n`).join('')}set width 160
set depth 160
set cuts 96
add geo
name water
connect /geo/water/geometry /obj/water/geometry

add /geo/sky clouds
set kind stratocumulus
add geo
name clouds
connect /geo/sky/geometry /obj/clouds/geometry
`;
  return { name: 'water-rain', shown: [shown], scene, size: [1200, 460] };
}

/** A beach: the sea coming in to a shore along its south edge, seen from the sand. */
function shorePicture(): PatternPicture {
  const shown = { label: 'sea, a shore to the south', props: { kind: 'sea', windSpeed: 7, wind: 80, shore: 'south', slope: 0.04 } };
  const scene = `world origin 37.7749 -122.4194 10
world timezone America/Los_Angeles
world datetime 2026-06-18T17:30:00-07:00
world sky on
world sky lighting on
world environment nishita
world sun on
view transform agx
display none

# water-shore: ${shown.label}. The sand is the scene's: it lies just under the water's level and stops at the waterline.

s Cam0
position -38 7 118
camera lookat 10 0 60
fovy 45
zfar 6000

add /geo/sand surfacePattern
set kind sand
set params {"rippled": 0.35, "ripples": 14}
set width 900
set depth 252
add geo
name sand
position 0 -0.05 220
connect /geo/sand/geometry /obj/sand/geometry

add /geo/water water
${Object.entries(shown.props).map(([key, value]) => `set ${key} ${sceneValue(value)}\n`).join('')}set width 600
set depth 600
set cuts 256
add geo
name water
position 0 0 -200
connect /geo/water/geometry /obj/water/geometry

add /geo/sky clouds
set kind cumulus
add geo
name clouds
connect /geo/sky/geometry /obj/clouds/geometry
`;
  return { name: 'water-shore', shown: [shown], scene, size: [1200, 460] };
}

/** Water seen from its bank, under a sky of cloud for it to mirror. `across` is how much of it there is. */
function waterPicture(name: string, shown: PatternShown, across: number): PatternPicture {
  const settings = Object.entries(shown.props).map(([key, value]) => `set ${key} ${sceneValue(value)}\n`).join('');
  const eye = Math.max(1.5, across * 0.018);
  const scene = `world origin 37.7749 -122.4194 10
world timezone America/Los_Angeles
world datetime 2026-06-18T16:30:00-07:00
world sky on
world sky lighting on
world environment nishita
world sun on
view transform agx
display none

# ${name}: ${shown.label}.

s Cam0
position 0 ${eye} ${+(across * 0.1).toFixed(2)}
camera lookat 0 0 ${+(-across * 0.08).toFixed(2)}
fovy 50
zfar 6000

add /geo/water water
${settings}set width ${across}
set depth ${across}
set cuts 160
add geo
name water
connect /geo/water/geometry /obj/water/geometry

add /geo/sky clouds
set kind cumulus
add geo
name clouds
connect /geo/sky/geometry /obj/clouds/geometry
`;
  return { name, shown: [shown], scene, size: [1200, 460] };
}
/** A sky over a few plain buildings on a lawn, to show its light and its shadows as well as its cloud. */
function weatherPicture(name: string, sky: string, label: string, when = '16:30', above = false): PatternPicture {
  // From above: an eye over the cloud, looking along it toward where the sun sets. The country round is a relief
  // whose far hills are a range that rain has cut: one ridge of it stands out of the cloud, in dry grass.
  const country = `
add /geo/country-grid relief
set width 30000
set depth 30000
set cell 75
set rise 0
set roll 0
set rough 0
set hills 850
set beyond 3000
set ridge 9000
set ranges 1
set erosion 1
set seed 9
add /geo/country ground
set params {"dry": 0.9}
set width 30000
set depth 30000
connect /geo/country-grid/grid /geo/country/relief
add geo
name country
position 0 -1 0
rotate 60 0 1 0
connect /geo/country/geometry /obj/country/geometry
`;
  const block = (id: string, kind: string, size: readonly number[], at: readonly number[]): string => `
add /geo/${id} box
set width ${size[0]}
set height ${size[1]}
set depth ${size[2]}
add /geo/${id}-wall surfacePattern
set kind ${kind}
connect /geo/${id}/geometry /geo/${id}-wall/geometry
add geo
name ${id}
position ${at[0]} ${size[1] / 2} ${at[1]}
connect /geo/${id}-wall/geometry /obj/${id}/geometry
`;
  const scene = `world origin 37.7749 -122.4194 10
world timezone America/Los_Angeles
world datetime ${when.includes('T') ? when : '2026-06-18T' + when}:00-07:00
include ${skyFile(sky)}
${above ? 'view transform standard\nview look film' : 'view transform agx'}
display none

# ${name}: ${label}.

s Cam0
${above ? 'position 0 560 0\ncamera lookat -7290 -70 -6845\nfovy 45\nznear 20\nzfar 120000' : 'position 4 1.7 50\ncamera lookat -4 10 0\nfovy 40\nzfar 6000'}
${above ? country : ''}
add /geo/lawn surfacePattern
set kind grass
set width 1600
set depth 1600
add geo
name lawn
connect /geo/lawn/geometry /obj/lawn/geometry
${block('hall', 'plaster', [9, 12, 9], [-16, 6])}${block('shed', 'brick', [7, 7, 12], [6, 12])}${block('tower', 'concrete', [10, 22, 10], [-2, -34])}${block('store', 'plaster', [14, 8, 10], [26, -12])}${block('barn', 'wood', [12, 6, 8], [-42, -18])}`;
  return { name, shown: [{ label, props: {} }], scene, size: above ? [1200, 750] : [1200, 460] };
}
/** How much water each kind is pictured with. */
const waterViews: Readonly<Record<string, number>> = { pond: 40, pool: 24, lake: 200, river: 120, harbour: 160, sea: 400 };

const described = (kinds: PatternKinds): CatalogPattern[] => Object.entries(kinds).map(([name, kind]): CatalogPattern => ({
  name, about: kind.about ?? '', size: kind.size ?? 1,
  params: Object.entries(kind.params ?? {}).map(([param, range]) => ({
    name: param, ...(typeof range === 'number' ? { value: range } : { value: range.default, ...(range.min !== undefined && { min: range.min }), ...(range.max !== undefined && { max: range.max }) }),
    note: kind.notes?.[param] ?? '',
  })),
  colors: Object.entries(kind.colors ?? {}).map(([color, value]) => ({ name: color, value })),
  relief: kind.height !== undefined, roughness: kind.roughness !== undefined,
  definition: kind,
}));

/** Everything the package makes, described. `evaluate` builds a node of a type from its props. */
export function patternCatalog(evaluate: Evaluate, kinds: PatternKinds = patternKinds, skies: CloudKinds = cloudKinds, waters: WaterKinds = waterKinds,
  weathers: SkyKinds = skyKinds): PatternCatalog {
  const named = Object.entries(weathers).map(([name, sky]) => ({
    name, about: sky.about ?? '', sky, file: skyFile(name), text: skyScene(name, sky), picture: weatherPicture('sky-' + name, name, name),
  }));
  const skiesByDay = ([['broken', 'dawn', '05:50'], ['mackerel', 'dusk', '20:25'], ['fair', 'night', MOONLIT]] as const).filter(([name]) => Object.hasOwn(weathers, name))
    .map(([name, label, when]) => weatherPicture(`sky-${name}-at-${label}`, name, `${name} at ${label}`, when))
    .concat(Object.hasOwn(weathers, 'marine') ? [weatherPicture('sky-marine-from-above-at-sunset', 'marine', 'marine from above at sunset', '20:26', true)] : []);
  const water = Object.entries(waters).map(([name, kind]) => ({
    name, about: kind.about ?? '', waves: kind.waves ?? [], ...(kind.flow && { flow: kind.flow }), surface: described({ [name]: kind.surface })[0],
    picture: waterPicture('water-' + name, { label: name, props: { kind: name } }, waterViews[name] ?? 100),
  }));
  const waterWinds = Object.hasOwn(waters, 'sea') ? ([['a light breeze', 3], ['a fresh breeze', 9], ['a gale', 18]] as const).map(([name, speed]) => ({
    name, speed, sea: seaState(speed, 0, waters.sea.flow?.toward ?? 90), picture: waterPicture(`water-sea-wind-${speed}`, { label: `sea, ${name}`, props: { kind: 'sea', windSpeed: speed } }, 400),
  })) : [];
  const clouds = described(skies).map(cloud => ({ ...cloud, height: skies[cloud.name].layer?.height ?? cloudLayer.height, picture: skyPicture('clouds-' + cloud.name, { label: cloud.name, props: { kind: cloud.name } }) }));
  const cloudsByDay = [['dawn', '05:50'], ['noon', '13:00'], ['dusk', '20:25'], ['night', MOONLIT]].map(([label, when]) => skyPicture('clouds-at-' + label, { label: 'cumulus at ' + label, props: { kind: 'cumulus', coverage: 0.5 } }, when));
  const entries = described(kinds);
  const shown = entries.map(entry => ({ label: entry.name, props: { kind: entry.name, ...panel } })), each = 5, pictures: PatternPicture[] = [];
  for (let i = 0; i < shown.length; i += each) pictures.push(picture(`patterns-${i / each + 1}`, shown.slice(i, i + each), evaluate));
  const changed = picture('pattern-changed', [
    { label: 'brick as it comes', props: { kind: 'brick', ...panel } },
    { label: 'another seed', props: { kind: 'brick', seed: 7, ...panel } },
    { label: 'longer bricks, wider joints', props: { kind: 'brick', params: { across: 3, courses: 10, mortar: 0.025 }, ...panel } },
    { label: 'other colours', props: { kind: 'brick', colors: { dark: '#7d745f', brick: '#a39a80', light: '#c2b99c', mortar: '#5a564c' }, ...panel } },
    { label: 'all alike', props: { kind: 'brick', params: { vary: 0 }, colors: { mortar: '#e9e5da' }, ...panel } },
  ], evaluate);
  return { kinds: entries, pictures, changed, ground: groundPicture(), clouds, cloudsByDay, waters: water, waterWinds, ...(Object.hasOwn(waters, 'sea') && { shore: shorePicture() }), ...(Object.hasOwn(waters, 'pond') && { rain: rainPicture() }), skies: named, skiesByDay, functions };
}

/** A picture and, under it, what each thing in it is and the settings that make it. */
function shownAs(one: PatternPicture, images: string): string {
  const made = (props: Readonly<Values>): string => Object.entries(props).filter(([name]) => !(name in panel)).map(([name, value]) => `\`set ${name} ${sceneValue(value)}\``).join(', ');
  return `![${one.shown.map(each => each.label).join(', ')}](${images}/${one.name}.jpg)\n\n`
    + `Left to right:\n\n${one.shown.map((each, i) => `${i + 1}. ${each.label === each.props.kind ? `\`${each.label}\`` : `${each.label}: ${made(each.props)}`}`).join('\n')}\n\n`;
}

/** A definition without what the page says of it in words. */
const definitionOf = (kind: CatalogPattern) => Object.fromEntries(Object.entries(kind.definition as PatternDefinition & Values).filter(([key]) => key !== 'about' && key !== 'notes'));

/** The catalogue as a page of Markdown, with its pictures in the documentation gallery, or in `images`. */
export function patternCatalogMarkdown(catalog: PatternCatalog, images = '../gallery/catalog/patterns'): string {
  let page = `# Patterns: the catalogue

Every texture \`@constructive-3d/patterns\` knows by name: ${catalog.kinds.length} kinds. Each is a few expressions over a place on a
surface, baked to images, and \`surfacePattern\` puts one on a mesh. A scene can change a kind's numbers and colours,
or write a pattern of its own in the same words.

This page is written by the package from its own data (\`patternsCatalog()\`), so it lists what the code holds:
\`node packages/patterns/scripts/catalog.mts\` writes it again, and \`--render\` makes the pictures. What a
definition can hold is in the specification under [Patterns](../SPEC.md#patterns).

- [Kinds](#kinds): ${catalog.kinds.map(kind => `[\`${kind.name}\`](#${kind.name})`).join(', ')}
- [Changing a kind](#changing-a-kind)
- [Writing your own](#writing-your-own)
- [Clouds](#clouds): ${catalog.clouds.map(cloud => `[\`${cloud.name}\`](#${cloud.name})`).join(', ')}
- [Water](#water): ${catalog.waters.map(water => `[\`${water.name}\`](#${water.name})`).join(', ')}
- [Skies](#skies): ${catalog.skies.map(sky => `[\`${sky.name}\`](#sky-${sky.name})`).join(', ')}

## Using one

A mesh or a box connected to the node comes out wearing the pattern, at its true size on every face: a brick is as
long on a short wall as on a long one.

    add /geo/wall box
    set width 6
    set height 3
    set depth 0.3
    add /geo/brick surfacePattern
    set kind brick
    connect /geo/wall/geometry /geo/brick/geometry
    add geo
    name wall
    connect /geo/brick/geometry /obj/wall/geometry

With nothing connected, the node gives a piece of surface \`width\` by \`depth\`, lying \`flat\` or standing
\`upright\` (\`lie\`): a floor, a path, a panel. \`resolution\` is how many pixels a tile of the image is across
(128), and \`size\` how far one tile reaches.

Ground does not meet other ground along a ruled line. \`ragged\` gives a flat piece an edge that wanders: it is
how far in from the outline the edge may run, in metres. The piece is whole inside that margin, and across it the
edge goes in and out in bays with a finer tooth on them, a different edge for every \`seed\`. Its corners are
rounded by as much, so a piece that is nearly all margin is a patch of no particular shape.

    add /geo/lawn surfacePattern
    set kind grass
    set width 12
    set depth 8
    set ragged 0.4

### No repeats

A pattern is written to repeat every tile, so that its image can be laid edge to edge. Laid over a quay or a wall
many tiles wide, one tile repeated is seen at once: the same light stone, every two metres, in rows. So a surface
wider than a tile is given an image of several tiles, no two alike: every noise in the pattern then repeats over
all of them and not over one. \`tiles\` says how many each way; left at 0 it is as many as the surface is across, up
to 8 (and no more than keeps the image to 1024 pixels). A kind can use the room: \`stone\` is weathered in patches
wider than a tile, which only an image of several tiles shows.

An image is worked out when it is first drawn. A scene that is only checked, or written out as text, makes none.

## Kinds

${catalog.pictures.map(one => shownAs(one, images)).join('')}`;
  for (const kind of catalog.kinds) {
    page += `### \`${kind.name}\`\n\n${kind.about}\n\nA tile is ${kind.size} across. It gives its colours${kind.relief ? ', its relief' : ''}${kind.roughness ? ' and its roughness' : ''}.\n\n`;
    if (kind.params.length) {
      page += '| Number | As it comes | From | To | What it changes |\n| --- | ---: | ---: | ---: | --- |\n'
        + kind.params.map(param => `| \`${param.name}\` | ${param.value} | ${param.min ?? ''} | ${param.max ?? ''} | ${param.note} |\n`).join('') + '\n';
    }
    if (kind.colors.length) page += `Colours: ${kind.colors.map(color => `\`${color.name}\` ${color.value}`).join(', ')}.\n\n`;
    page += `<details><summary>Its definition</summary>\n\n\`\`\`json\n${JSON.stringify(definitionOf(kind), null, 2)}\n\`\`\`\n\n</details>\n\n`;
  }
  page += `## Changing a kind

\`params\` changes its numbers and \`colors\` its colours, each by name; \`seed\` gives another of the same.

${shownAs(catalog.changed, images)}## Writing your own

Set \`definition\` instead of \`kind\`. Open any definition above for a start: each is what a scene would write.

    add /geo/veined surfacePattern
    set definition {"size": 2, "let": {"w": "fbm(@u * 3, @v * 3, 5, 0.55, 0, 3)", "vein": "pow(abs(sin((@u * 2 + @v + @w) * $PI)), 0.35)"}, "color": {"ramp": "@vein", "stops": [[0, "#4c4b55"], [0.55, "#cdc8c0"], [1, "#f1eee7"]]}, "roughness": "0.12 + 0.25 * (1 - @vein)"}

An expression reads the place (\`@u\`, \`@v\` from 0 to 1 across a tile; \`@x\`, \`@y\` the same in scene units),
\`@size\`, \`@seed\`, \`@t\`, each of \`params\`, and each value named in \`let\`, in the order written. It can call:

| Function | Gives |
| --- | --- |
${catalog.functions.map(one => `| \`${one.name}\` | ${one.gives} |\n`).join('')}
Each noise also takes a seed and a period. For a tile that repeats with no seam, give the period: the number of
units the tile holds, as in \`fbm(@u * 8, @v * 8, 5, 0.5, 0, 8)\`. The whole list, with every argument, is in the
specification under [Expressions](../SPEC.md#3-expressions).

## Ground that answers

![Rolling ground with a path, a worn corner, fallen leaves and stones](${images}/${catalog.ground.name}.jpg)

A lawn with a strip of gravel laid on it is two pictures side by side. On real ground each thing leaves its trace:
a path is trodden to earth along its sides, in lengths; the grass beside it is yellowed and has the path's stones
in it; where feet cut a corner the grass is worn through with no edge at all; under a tree there is shade, bare
earth among the roots, and the tree's own leaves.

\`ground\` is land that reads what is on it. Things say what they do to the ground as **marks**, carried with
their geometry, and the ground works out from them what it is at every place: its cover, bare earth, a path's
surface or fallen leaves, and how well the cover grows. Where two kinds meet they are chosen grain by grain, the
higher grain of each showing first, so that no edge is a line.

${groundNodes.trimEnd().split('\n').map(line => '    ' + line).join('\n')}

| Node | What it is | Settings |
| --- | --- | --- |
| \`ground\` | The land. Inputs \`on\`, \`paths\` and \`marks\` are all read for marks; the three names are for the scene's reader. Input \`relief\` is a grid of heights for it to lie on. | \`kind\` (grass), \`width\`, \`depth\`, \`seed\`, \`params\`, \`colors\` as on \`surfacePattern\`; \`bare\` (earth), \`litter\` (litter), \`path\` (granite): the kinds laid over the cover; \`response\` (1): how much notice the ground takes, 0 for none; \`uneven\` (0.75 on grass, 0 on any other cover): how unevenly the cover grows of itself, in patches from a metre to tens of metres across; \`cell\` (0.5): how fine its mesh is on a relief; \`sink\` (0.04): how far a path is trodden below its verges. |
| \`relief\` | Ground that is not a plane: a grid of heights, three sizes of wave on one another. Output \`grid\`. | \`width\`, \`depth\`, \`seed\`, \`cell\` (0.5); \`rise\` (0.5), \`roll\` (0.08), \`rough\` (0.02): how far the long, the middle and the short waves go above and below the level; \`long\` (45), \`middle\` (6), \`short\` (0.9): from crest to crest; \`hills\` (0): how high the country far off stands, none of it within \`beyond\` (150) of the middle, its crests \`ridge\` (600) apart; \`ranges\` (0 to 1): how far those hills are a range, long ridges that join, with spurs and saddles and one steep side; \`erosion\` (0 to 1): how much rain has cut them into valleys. |
| \`scatter\` | Places for things to stand, in groups. Input \`relief\` stands them on its heights. Output \`points\`. | \`count\` (40), \`width\`, \`depth\`, \`seed\`; \`clear\` (0): none this near the middle; \`apart\` (0): no two nearer than this; \`gather\` (0.5): from anywhere at 0 to only in groups at 1; \`group\` (60): how far across a group is. |
| \`cityLights\` | A town as it is seen at night from outside it: its lights, laid out as a town is, and nothing built. Houses along streets, a middle of tall buildings, shops along main roads, works, roads out as chains of lamps, outlying groups. Input \`relief\` stands it on the land. Outputs \`lights\` (for a geometry object: far lights), \`points\` (each with \`color\`, \`intensity\`, a window's \`normal\`, and \`district\`), \`geometry\` (its tall buildings as plain dark boxes), \`towers\`. | \`seed\`; \`size\` (4000): how far across; \`centre\` (0.5): 0 a village, 1 a city of towers; \`suburbs\` (0.5), \`works\` (0.5), \`roads\` (5): how many roads go out; \`lit\` (0.4): the share of houses with someone up; \`fill\` (0): 0 a town that thins from its middle, 1 one built up evenly to its edge; \`most\` (20000): no more lights than this; \`x\`, \`z\`: where its middle is on the land; \`clear\`, \`clearX\`, \`clearZ\`: no lights this near a place the scene has built; \`steep\` (0.3): nothing on ground steeper. |
| \`strew\` | Small things lying where the land says they belong. Input \`land\`. | \`kind\`: ${Object.keys(strewKinds).map(name => '`' + name + '`').join(', ')}; \`density\`, \`size\` (the kind's), \`seed\`, \`far\` (24): drawn no further off; \`around\`, \`reach\`: only so far about a place; \`most\` (60000); \`sunk\` (the kind's): how far a stone is in the ground, as a share of its height, no two as far; \`shade\` (the kind's): how dark the ground is under each stone or twig, 0 for none; \`colors\`: a list, in place of the kind's. |
| \`path\` | A path along \`points\`. It has no mesh: the ground it crosses draws it. | \`width\` (1.6), \`kind\` (granite), \`edge\` (0.5): the strip its side wanders in; \`verge\` (1): how far beside it the ground is trodden and stones lie. |
| \`groundMark\` | Any effect at a place, or along a line of places. | \`field\`: one of ${groundFields.map(name => '`' + name + '`').join(', ')}; \`points\`, \`radius\` (1), \`strength\` (1), \`soft\` (0.6): how much of the radius it fades over. |

| Field | Left by | What the ground makes of it |
| --- | --- | --- |
| \`shade\` | a tree, as far as its crown | Deeper green; in the deepest of it the grass gives out, in patches. |
| \`litter\` | a tree, a little wider than its crown | Fallen leaves, thick in drifts and one here and there beyond them. |
| \`roots\` | a tree, close about its trunk | Bare earth. |
| \`wear\` | \`groundMark\` | Thin yellowed grass, worn through to earth toward the middle. |
| \`surface\` | \`path\` | The path's surface, its side wandering. |
| \`spill\` | \`path\`, a verge wider than its surface | Earth trodden in lengths, yellowed grass, stones out in the grass. |

A tree of \`@constructive-3d/plants\` leaves its marks by itself, and they go with it through \`copy\`,
\`merge\` and \`transform\`: connect the trees to the ground's \`on\` and each has its shade, its leaves and its
bare roots where it stands. The ground and what stands on it are placed together: marks are in the ground's own
space. Any node can leave marks: a geometry with \`marks\`, a list of \`{ field, at: [x, z] | line: [[x, z], …],
radius, strength, soft }\`. The \`mask\` output is the image the ground worked out (red: earth, green: path, blue:
leaves, alpha: how well the cover grows, a half being as it is).

### Ground that is not a plane

No ground is flat at any size. \`relief\` is a grid of heights made of three sizes of wave: the lie of the land
(\`long\`, tens of metres from crest to crest, \`rise\` high), the swell a mower rides over (\`middle\`, \`roll\`), and
the unevenness underfoot (\`short\`, \`rough\`). Each is gradient noise in two octaves, turned to an angle of its own.
Connect its \`grid\` to a ground's \`relief\` and the ground lies on it, and is shaped by what is on it as well as
coloured: under a path it is smoothed over a few strides and sunk by \`sink\`, so a path is level across and a
little below its verges; a worn place is a shallow hollow; the earth is heaped a little about a tree's foot.

What stands on the ground is stood on the same heights with \`drape\`, which takes a grid as its \`heightfield\`:

    add /geo/hills relief
    add /geo/stand drape
    set points [[-8, 0, 12], [9, 0, 4]]
    connect /geo/hills/grid /geo/stand/heightfield
    add /geo/post box
    add /geo/posts copy
    connect /geo/stand/points /geo/posts/points
    connect /geo/post/geometry /geo/posts/geometry
    add /geo/land ground
    connect /geo/hills/grid /geo/land/relief

The ground's \`grid\` output is its heights as it ended with them (a path sunk into them), for anything stood on
it afterwards.

Ground does not end where a scene does, and it is by the country far off, standing a little above the horizon
and paler for the air between, that a place is seen to be somewhere. A relief with \`hills\` is level country
near by and rises to hills beyond; it is the same ground at any size and fineness, so the country is a second,
coarse ground round the first, set a little lower. With \`ranges\` the hills are long ridges that join, each
steep on one side and long-backed on the other, and with \`erosion\` rain has cut valleys down their sides and
left spurs between: a ridge that goes down into fog is seen to come up out of it further on. \`scatter\` gives places on it in groups, for a \`stand\` (of
\`@constructive-3d/plants\`) to put a tree at each. Haze does the rest:

    world haze density 0.0009
    world haze height 260
    world haze color 0.72 0.8 0.92

    add /geo/country relief
    set width 2400
    set depth 2400
    set cell 8
    set hills 55
    add /geo/far ground
    set width 2400
    set depth 2400
    set cell 8
    connect /geo/country/grid /geo/far/relief
    add /geo/afield scatter
    set count 700
    set width 1700
    set depth 1700
    set clear 110
    set apart 7
    set gather 0.9
    set group 240
    connect /geo/country/grid /geo/afield/relief

The \`points\` of \`/geo/afield\` are then the \`points\` of a \`stand\`.

### What lies and grows on it

A ground hands on what it worked out as \`land\`: its rectangle, the image of what it is at every place, and its
heights. Anything can read it, and so a new thing on the ground needs no change to the ground.

\`strew\` reads it to lay small things down as shapes, not as an image: from a walker's height the eye expects a
stone to stand up from a path and a leaf to lie on the grass.

| Kind | What it is | Where it lies |
| --- | --- | --- |
${Object.entries(strewKinds).map(([name, kind]) => `| \`${name}\` | ${kind.about} ${kind.density} to the square metre where thickest, ${kind.size * 100} cm. | ${kind.shape === 'stone' ? 'On a path: few down its middle, where it is walked, and most along its edges; beside it wherever it has spilled.' : kind.shape === 'twig' ? 'Where leaves lie thick, off the path.' : 'Where leaves have fallen: thick in the drifts, one by one beyond; fewer on a path.'} |
`).join('')}
Each kind is a few shapes in a few colours, drawn at every place one lies and no further off than \`far\`. A host
adds kinds with \`patterns([], { strewn: { cones: { shape: 'stone', density: 3, size: 0.06, colors: [...], about: '...' } } })\`.

\`sward\`, from \`@constructive-3d/plants\`, reads the same land to plant the grass itself, blade by blade: none
on a path, thin through bare earth, pale and short where the ground says its cover grows poorly. See
[the plants catalogue](../plants/README.md#c3dsward).

## Clouds

\`clouds\` is a layer of cloud: a pattern again, whose \`alpha\` is where there is cloud, seen from below. It is
drawn in the sky, behind everything else, lit by the time of day, and casts no shadow. A layer has depth: it is
drawn as a volume, with level bases, heaped tops and sides, and it shades itself.

    add /geo/sky clouds
    set kind cumulus
    set coverage 0.5
    add geo
    name clouds
    connect /geo/sky/geometry /obj/clouds/geometry

| Setting | As it comes | Meaning |
| --- | --- | --- |
| \`kind\` | \`cumulus\` | ${catalog.clouds.map(cloud => '`' + cloud.name + '`').join(', ')}, or \`definition\` for a pattern of your own with an \`alpha\`. |
| \`coverage\` | the kind's own | How much of the sky it fills, from 0 to 1. |
| \`softness\` | the kind's own | How far its edges fade, from 0 to 1. |
| \`height\` | the kind's own | How high it floats, in scene units. |
| \`scale\` | 1 | Larger makes every cloud larger. |
| \`seed\` | 0 | Another sky of the same kind. |
| \`wind\`, \`speed\` | 270, 0 | Where the wind blows from, as a compass bearing, and how fast, in scene units a second: the layer drifts with the node's \`time\` input. |
| \`depth\` | the kind's own | How deep the layer is, base to top, in scene units. At 0 it is a sheet with no depth, as \`cirrus\` is. |
| \`heap\` | the kind's own | From 0 to 1: how heaped. At 1 each cloud is a dome on a level base, as tall as it is broad; at 0 the layer is as wide at its top as at its base. |
| \`density\` | the kind's own | How much light it stops: under 1 it is thinner and softer, over 1 firmer and darker beneath. 1, and 0.7 for \`cirrus\`, which is thin ice: sky shows through its strands. |
| \`fuzz\` | the kind's own | From 0 to 1: how far a cloud thins away from its middle. At 0 it has a firm skin, as a heap has; toward 1 no firm edge anywhere, as the cloudlets of \`altocumulus\` (0.8) have. |
| \`roll\` | the kind's own | From 0 to 1, for a layer with depth: how much its top rolls. At 0 it is level; toward 1 it is a sea, in long low swells with billows on them, as \`stratus\` (0.6) is seen from above. |
| \`mist\` | the kind's own | For a layer with depth: the height, in scene units, over which it thins into the air over its top. At 0 that air is clear at once. With it, looking along the layer from just over it, the far cloud pales into the sky and a hill standing in it has no waterline: its foot is lost by degrees. |
| \`wisps\` | 0 | For a layer with depth, from 0 to 1: how much the cloud is banks and thin air inside, as fog in a street is. Banks some tens of metres across to a couple of hundred, nearly clear air between them, and a top that is humps and hollows. They ride with the layer and turn over as it drifts (\`wind\`, \`speed\`, \`time\`). At 0 the layer is even inside. |
| \`glow\` | 1 | For a layer with depth that is given \`lights\`: how strongly the lamps under it light it, from 0, not at all. See [A town under cloud](#a-town-under-cloud). |
| \`fall\`, \`shear\`, \`veer\` | the kind's own | For a layer with no depth: how far ice falls from where it forms, how much faster the wind is for each unit higher, and how many degrees the wind turns over the fall. With a fall the layer is falling ice: each cell of it is a tuft with a tail \`shear × fall² / 2\` long, lying upwind and hooked. \`cirrus\` is 1800, 0.004 and 18; no shear hangs the ice straight down. |
| \`opacity\` | 1 | Thinner cloud, from 0 to 1. |
| \`horizon\` | the kind's own | From 0 to 1: how much of the layer holds to the horizon. At 0 it thins to nothing there, as scattered cloud does; at 1 it meets the horizon as one grey, as \`stratus\` and \`overcast\` do. |
| \`reach\` | 40 | How far the layer goes, in heights: at 40 it comes down to a degree and a half above the horizon, where the haze takes it. |
| \`resolution\` | the kind's own | The size of its image: 256, and 512 for \`cirrus\`, whose cells of ice are small. |
| \`colors\` | | \`lit\` and \`base\`: the cloud in the light, and under its thick middle. |

### A town under cloud

A layer with depth takes \`lights\`: points, where the lamps under it are. A street's \`lamps\` are such points, and
so is any scatter of places. After dark their light is on the layer's base, and soaks up through it as the sun's
soaks down. From the street the fog over a town is a dim ceiling the colour of its lamps, where with no town it is
black. From over the fog there is a soft patch where the town is, dimmer the thicker the fog, as wide as the town
and the fog's height together; where there are no lamps, over the sea, it stays dark. \`glow\` is how strong.

    add /geo/lamps attributeSet
    set points [[0,0,0],[40,0,0],[80,0,0],[0,0,60],[40,0,60],[80,0,60]]
    set attributes [{"name":"color","value":[1,0.74,0.46]}]
    add /geo/fog clouds
    set kind stratus
    set height 170
    connect /geo/lamps/points /geo/fog/lights

With a town it is one line, \`connect /geo/town/lamps /geo/fog/lights\`: the lamps that light its streets light its fog.

A lamp lights the base as a small patch of lit ground under it does: a place \`d\` to the side of straight over it
and \`h\` above it has \`1 / (pi h^2) / (1 + (d / h)^2)^2\` of what the lamp sends up, which adds up over the whole
base to all of it. What a lamp sends up stands for the town about it as well: its own light off the street, and
the windows, signs and cars near it. A point may say its \`color\`; one that does not is the warm white of a
street lamp. The lights come on as windows do, by how dark it is out.

### How the clouds are worked out

A cloud is water in drops too small to fall, and light does not stop at its surface: it goes in and is scattered
from drop to drop. So a cloud is drawn as what it is, a volume. The line of sight is walked through the layer, a
few dozen steps from its base to its top, or a couple of hundred where it looks toward the horizon and is longest, and at each step three things are asked.

*How much cloud is here.* The layer's image says where there is cloud, seen from below. Read blurred, it says how
far inside a cloud a place is, and a heap is that: widest at its level base, where rising air first cools enough to
make cloud, and narrower the higher. Only the middle of a broad cloud reaches the top of the layer; a small puff is
low. Its top is not one dome but several, of different heights: each is the head of a thermal of its own, some
hundreds of metres across, and they do not all rise as far. (Heaps all cut off level at the top of their layer are
a stack of plates.) Each head is itself turrets, domes a hundred metres and more across with a crease where one
meets the next: the top of a heap is a cauliflower. Its foot is the image's own outline, and above that its sides
lean in. Billows push the skin out in one place and in at another, rounded with creases between, at three sizes, more
of them toward the top; they turn over slowly as the layer drifts (Schneider, *The Real-time Volumetric Cloudscapes
of Horizon Zero Dawn*, 2015).

A heap is shaped by how far inside the cloud a place is, and that has to be smooth and round: it is the image
blurred, by a true blur (a Gaussian) made once when the layer is, over a quarter of the layer's depth and over most
of it. Read coarsely instead, an image is squares, and clouds shaped by squares have straight sides. A knob is drawn
taller than it is broad, as rising air is: the skin of a cloud is pushed sideways far more easily than up, and knobs
as low as they are broad are drawn out into shelves, one above another.

*No two alike.* The image repeats, and looked along, toward the horizon, its repeats would stand in rows and a gap
in it would be a lane of clear sky. Three things stop that. A place is read from the image a little way off, by an
amount that wanders over two or three repeats. Over one stretch the image is read as it lies and over the next
turned a third of a right angle. And a sky of heaps is not even: there is more cloud over one stretch of country
than the next, by tens of kilometres, which is laid over all of it.

*How much light reaches it.* Cloud is water and takes up no light: all that goes in comes out. What matters is how
much cloud lies between a place and the sun, and how much beyond it, and both are found by walking a few steps
toward the sun and a few away, in strides that differ from one place to the next (with the same strides everywhere
each would leave the cloud at its own height, and the shade would come in terraces). A heap stops a thirtieth of
the light in a metre.
Light scattered once goes mostly straight on, so the thin edge of a cloud with the sun behind it is silver (Henyey
and Greenstein's phase function). Light scattered a few times goes further and still knows where the sun is: it is
what makes a knob in the sun stand out from the crease beside it (Wrenninge, Kulla and Lundqvist, *Oz: The Great
and Volumetric*, 2013). Light scattered many times has no direction left and soaks through the cloud as heat does
through a wall: of what falls on a cloud \`1 / (1 + k tau)\` comes out of the far side, \`tau\` being how much cloud
there is to cross (the two-stream solution for a scatterer that absorbs nothing). That is all that lights a base,
which is why a heap is white above and grey beneath, and the thicker it is, the darker beneath. The sky lights the
top of a cloud most, and the sunlit ground its base.

*How much of it gets out.* What a place sends toward the eye is dimmed by the cloud between, and once nothing more
would get through, the walk stops. Clear air is walked in long steps; where a step finds cloud it is taken back and
the cloud is walked in steps a third as long, since the face of a cloud is where the length of a step would show.
A deeper layer is walked in more steps, up to twice and a half as many, so that a tower three kilometres tall has as
firm an edge as a low heap. And a billow that would be smaller than a few pixels is left out, and its size's
average put in its place: drawn, it would be a bristle on the cloud's edge that crawled as the eye moved.

So the shading is never painted: a heap is bright on its sunward side at noon, lit from beneath at dusk, and dark
all through under a storm. A layer far off, or thinner than a pixel, costs no more than a near one.

`;
  for (const cloud of catalog.clouds) {
    const layer = { ...cloudLayer, ...(cloud.definition as CloudDefinition).layer };
    page += `### \`${cloud.name}\`\n\n![${cloud.name}](${images}/${cloud.picture.name}.jpg)\n\n${cloud.about}\n\n`
      + `It floats at ${cloud.height}, is ${layer.depth ? `${layer.depth} deep (heaped ${layer.heap})` : 'a sheet with no depth'}, covers ${cloud.params.find(param => param.name === 'coverage')?.value} of the sky and a tile of it is ${cloud.size} across. Colours: ${cloud.colors.map(color => `\`${color.name}\` ${color.value}`).join(', ')}.\n\n`
      + `<details><summary>Its definition</summary>\n\n\`\`\`json\n${JSON.stringify(definitionOf(cloud), null, 2)}\n\`\`\`\n\n</details>\n\n`;
  }
  page += `### Through the day

The same clouds at dawn, noon, dusk and night: \`set kind cumulus\`, \`set coverage 0.5\`.

${catalog.cloudsByDay.map(one => `![${one.shown[0].label}](${images}/${one.name}.jpg)\n`).join('\n')}
## Water

\`water\` is a surface of water: a kind's waves move it, and a pattern is its colour and its ripples. It mirrors
the sky as sharply as the kind says.

    add /geo/bay water
    set kind harbour
    set width 200
    set depth 120
    add geo
    name bay
    connect /geo/bay/geometry /obj/bay/geometry

| Setting | As it comes | Meaning |
| --- | --- | --- |
| \`kind\` | \`lake\` | ${catalog.waters.map(water => '`' + water.name + '`').join(', ')}, or \`definition\` for water of your own. |
| \`width\`, \`depth\` | 40, 40 | How much water, about the origin. |
| \`level\` | 0 | How high its surface lies. |
| \`calm\` | 1 | Multiplies the height of every wave: 0 is flat, 2 is rough. |
| \`wind\` | 0 | Turns the waves and the flow by so many degrees. |
| \`windSpeed\` | 0 | How hard the wind blows, in metres a second. Above 0 the kind's own waves are set aside for the sea that wind raises: its waves, how rough its ripples are and how much it breaks. 3 is a light breeze, 9 a fresh one, 18 a gale. |
| \`fetch\` | 0 | How many metres of water the wind has crossed. 0 is open sea; a lake or a harbour a few hundred metres across has shorter, steeper waves under the same wind. |
| \`shore\` | \`none\` | \`north\`, \`south\`, \`east\` or \`west\`: that edge of the water is a beach. The bed rises to it, and the waves come in over the bed: see [A shore](#a-shore). |
| \`slope\` | 0.03 | How steeply the bed rises to the shore: 0.03 is one in thirty-three, a flat sandy beach; 0.1 is steep shingle. |
| \`rain\` | 0 | How hard it is raining on it, from 0 to 1: rings where the drops fall, and far off a duller mirror. See [Rain](#rain). |
| \`mirror\` | \`sky\` | What the water mirrors. \`sky\`: the sky and its clouds, which costs nothing. \`scene\`: what stands on and over it as well (houses, lamps, boats, a bridge), each drawn out toward the eye by the ripples. The scene is then drawn twice a frame. |
| \`cuts\` | 64 | How finely the surface is cut along its longer side, to follow the waves. A wave is built in full where five of the squares the water is cut into span it, and not at all under three and a third (it would come out in blotches and facets): on a wide water only the long waves are built, and the rest is left to the ripples a renderer draws. |
| \`seed\`, \`resolution\`, \`params\`, \`colors\` | | As for a pattern. A kind's colours are \`deep\` and \`shallow\`. |

The waves run with the node's \`time\` input. The edge of the water stays at its level, to meet a bank.

### How the water is worked out

Water waves add. The surface is the sum of trains of waves, each of one length, and on deep water a train whose
crests are L apart runs at the speed sqrt(g L / 2 pi): long waves outrun short ones, which is why a sea never looks
the same twice (the linear theory of waves; Tessendorf, *Simulating Ocean Water*, 2001). Each train here is
trochoidal: the water is drawn toward the crest as well as lifted, so crests are narrow and troughs wide (Gerstner).

A train is not one height from edge to edge. Real waves come in groups, and a group travels at half the speed of the
waves in it, so waves are born at the back of a group, run through it and die at its front. A kind's \`groups\`
(0 to 1) says how much its waves do this. It is what keeps crests from running in ruled lines.

The long waves are built into the surface. What is too short to build is drawn by the renderer as ripples, and they
are the same thing at a smaller size: packets of ripples that bear a little off the wind, most of them near it and
the short ones straying furthest (\`spread\`: 0 is all one way, 1 from every side), each there in about half of
all places and absent between, so that which ripples cross differs from place to place. Gusts ruffle the water in
patches and leave it slick between. Nothing is laid over the water in tiles, so nothing in it repeats.

What is too small for a pixel is not drawn, or it would flicker as the eye moves. Its effect on the light is kept, as
roughness: the slopes of a sea are spread about the mean in a bell curve (Cox and Munk, 1954), and many slopes too
small to see are a rougher mirror (Bruneton, Neyret and Holzschuch, *Real-time Realistic Ocean Lighting*, 2010).
A pixel on water seen along is many times longer than it is wide, so "too small" is asked of each ripple by how far
the pixel reaches the way that ripple runs (Heckbert, *Fundamentals of Texture Mapping and Image Warping*, 1989):
ripples that run across the line of sight are still drawn where those that run along it are long gone. They are the
fine streaks water is seen by from low down.

The back of a wave, turned away from the eye, would mirror what is under the horizon. Over water that is more water:
the face of the next wave, which is dark, as any water looked down into is. So the steeper a back, the darker it is,
and a sea is graded from the bright of its level places to the dark of its faces, not two flat tones.
That is why far water is a soft band of the sky's colour and the sun's road on it is long and unbroken.


`;
  for (const water of catalog.waters) {
    page += `### \`${water.name}\`\n\n![${water.name}](${images}/${water.picture.name}.jpg)\n\n${water.about}\n\n`
      + (water.waves.length ? '| Wave | Crest to crest | Height | Runs toward |\n| ---: | ---: | ---: | ---: |\n' + water.waves.map((wave, i) => `| ${i + 1} | ${wave.length} | ${wave.height} | ${wave.toward}° |\n`).join('') + '\n' : 'It has no waves.\n\n')
      + `Colours: ${water.surface.colors.map(color => `\`${color.name}\` ${color.value}`).join(', ')}.${water.flow ? ` Its ripples slide toward ${water.flow.toward}° at ${water.flow.speed} a second.` : ''}\n\n`;
  }
  if (catalog.waterWinds.length) {
    page += `### The sea a wind raises

With \`windSpeed\` the waves are not written out: they are the sea that a steady wind of that speed raises. How much
energy the waves of each length carry is known from measurements at sea (Pierson and Moskowitz, 1964): a wind of U
metres a second, blowing long and far enough, raises waves whose highest third average 0.21 U² / g from trough to
crest, with the most energy in waves 7.2 U / g seconds apart. That spectrum is cut into bands and each band is one
train of waves with the band's energy, the long ones running near the wind and the short ones well to either side.
With a \`fetch\` the sea is young: shorter and steeper, its energy gathered about one length (JONSWAP; Hasselmann and
others, 1973). Ripples roughen with the wind as Cox and Munk measured from the sun's glitter, and crests break as
whitecaps were counted to (Monahan and O'Muircheartaigh, 1980): none in a light breeze, a few in a hundred of the
surface in a gale.

    add /geo/sea water
    set kind sea
    set windSpeed 9

| Wind | Metres a second | Waves, trough to crest | Seconds apart | Crest to crest | Rough | Foam |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
${catalog.waterWinds.map(one => `| ${one.name} | ${one.speed} | ${one.sea.height} | ${one.sea.period} | ${one.sea.length} | ${one.sea.chop} | ${one.sea.foam} |\n`).join('')}
${catalog.waterWinds.map(one => `![The sea in ${one.name}](${images}/${one.picture.name}.jpg)\n\n`).join('')}`;
  }
  if (catalog.shore) {
    page += `### A shore

![The sea coming in to a beach](${images}/${catalog.shore.name}.jpg)

With \`shore\` one edge of the water is a beach, and the waves are not the same all the way in.

A wave keeps its period as the water shoals, so it has to shorten, and a shorter wave is a slower one. The end of a
crest nearer the beach falls behind, and the crest swings round to lie along the beach, whatever way it came from
(the dispersion of waves on water of a depth, and Snell's law). The energy it carries in is kept while it travels
slower, so it grows, and its crests sharpen. It cannot grow for ever: a wave breaks when it is about four fifths as
high as the water is deep (McCowan, 1894), and from there in it is a bore that falls with the depth. Up the beach
from the waterline the water runs a distance that goes with the root of the wave's height times its length (Hunt,
1959), and drains back before the next.

So there is foam where the waves have broken, thickest on the crest that is breaking and lace between; shallow
water is clear, with the bed showing through it, green and then blue as it deepens, because water takes red light
first; the swash runs up the sand with a line of foam at its front, a little out of step from one stretch of beach
to the next; and the sand it has left is dark and mirrors the sky.

    add /geo/sea water
    set kind sea
    set windSpeed 7
    set wind 80
    set shore south
    set slope 0.04

The waves run the way the kind's water runs, turned by \`wind\`: turn them toward the beach. The sand of the beach is
the scene's own. It should lie just under the water's level and stop near the waterline: the water does not hide
ground that stands above its troughs.

`;
  }
  if (catalog.rain) {
    page += `### Rain

![A pond in the rain](${images}/${catalog.rain.name}.jpg)

With \`rain\` above 0, drops fall on the water. A drop sets off waves of every length, and the slowest waves water has
are 1.7 centimetres long and travel at 23 centimetres a second: shorter ones are drawn by surface tension, longer
ones by gravity, and both are quicker. So the ring a drop makes is a packet a few centimetres long that runs out at
about 30 centimetres a second, calm again inside it, lower as it widens, and gone in a second or so. \`rain\` is how
many of the places a drop can fall have one at a time: 0.2 is a shower, 1 a downpour. Further off than a ring can be
seen the water is a duller mirror, as water in rain is.

    add /geo/pond water
    set kind pond
    set rain 0.6

`;
  }
  page += `## Skies

A sky by name is the weather in one line: how strong the sun is, how thick the air, and the cloud overhead.

    world origin 37.7749 -122.4194 10
    world datetime 2026-06-18T16:30:00-07:00
    include skies/broken.c3d

The time of day stays the scene's own, from \`world datetime\`, so every sky has its dawn, noon, dusk and night.

Each sky is a small scene file, listed with it below: \`world\` lines for the sun, the light of the sky and the
haze, then a \`clouds\` node and an object for each layer of cloud. \`constructive-3d\` and \`constructive-3d-blender\` know them by
name, so the file need not be there. To change a sky, write \`world\` lines after the include (the last one of a
kind wins), set its clouds (they are \`/geo/sky-NAME\`, or \`/geo/sky-NAME-1\` and \`-2\` where there are two layers),
or copy its file beside your scene as \`skies/NAME.c3d\` and edit it: a file that is there is used first.

| Sky | Sun | Light of the sky | Haze | Wet | Cloud |
| --- | ---: | ---: | --- | ---: | --- |
${catalog.skies.map(({ name, sky }) => `| [\`${name}\`](#sky-${name}) | ${sky.sun ?? 1} | ${sky.light ?? 1} | ${sky.haze ? `${sky.haze.density} a unit${sky.haze.height ? `, thinning over ${sky.haze.height}` : ''}` : 'none'} | ${sky.wet ?? 0} | ${(sky.clouds ?? []).map(layer => `\`${layer.kind}\`${layer.coverage === undefined ? '' : ' ' + layer.coverage}`).join(', ') || 'none'} |\n`).join('')}
Sun and light multiply the scene's own (\`world sun intensity\`, \`world sky intensity\`); wet is \`world wet\`, how wet
the ground is, which shows on what is drawn at \`realism fine\`; the number after a cloud is its coverage.

`;
  for (const sky of catalog.skies) {
    const lines = sky.text.trimEnd().split('\n');
    page += `### Sky: \`${sky.name}\`\n\n![${sky.name}](${images}/${sky.picture.name}.jpg)\n\n${sky.about} [\`${sky.file}\`](${sky.file}):\n\n${lines.map(line => '    ' + line).join('\n')}\n\n`;
  }
  page += `### At other times of day, and from above\n\n${catalog.skiesByDay.map(one => `![${one.shown[0].label}](${images}/${one.name}.jpg)\n`).join('\n')}`;
  return page;
}
