import { type CatalogPart, catalogPart, type CatalogPicture, type Part, partMarkdown, sceneHeader } from '@constructive-3d/kit';

import { cityNotes, cityParts } from './parts.js';

/**
 * The catalogue: every kind of city the package knows, described as data, each with a scene that shows it.
 * `docs/cities/README.md` is written from this, so a host can list the same things.
 */
export type CityPicture = CatalogPicture;
export type CatalogCity = CatalogPart;

/** How each picture is taken: the camera, the hour, and what is set for the picture alone. */
const views: Readonly<Record<string, { eye: readonly number[]; look: readonly number[]; fovy: number; when?: string; set?: string; labels: readonly string[]; note: string; stamped?: boolean }>> = {
  'city-switchback': { eye: [30, 92, 236], look: [4, 9, 6], fovy: 38, set: 'set kind switchback\nset near 400\nset far 900\n', labels: ['switchback'], note: 'c3d::city, the kind switchback' },
  'city-crescent': { eye: [16, 62, 150], look: [0, 6, 2], fovy: 40, set: 'set kind crescent\nset near 400\nset far 900\n', labels: ['crescent'], note: 'c3d::city, the kind crescent' },
  'city-climb': { eye: [78, 58, 168], look: [0, 15, 0], fovy: 40, set: 'set kind climb\nset near 400\nset far 900\n', labels: ['climb'], note: 'c3d::city, the kind climb' },
  'city-street': { eye: [-40, 11.3, 55], look: [40, 9.6, 57], fovy: 60, when: '16:30', set: 'set kind switchback\n', labels: ['a switchback, from the middle of its first run'], note: 'c3d::city, the kind switchback, from its road' },
  'city-bend': { eye: [24, 30, 78], look: [66, 9, 30], fovy: 48, when: '16:30', set: 'set kind switchback\n', labels: ['a switchback, over its first bend'], note: 'c3d::city, the kind switchback, over a bend' },
  'city-stamped': { eye: [24, 30, 78], look: [66, 9, 30], fovy: 48, when: '16:30', set: 'set kind switchback\n', stamped: true, labels: ['the same bend, its houses, cars and trees each stamped from the data of its place'], note: 'c3d::city with what stands in it made by stamp from data on its points' },
  'city-shops': { eye: [-34, 9.4, 12.6], look: [40, 8.4, -2], fovy: 58, when: '16:30', set: 'set kind crescent\nset houses ["edwardian"]\nset params {"shop": 1, "awning": 1.1}\nset floors 3\n', labels: ['a crescent of shops with flats over them'], note: 'c3d::city, the kind crescent, with houses ["edwardian"] and a shop under every bay' },
  'city-modern': { eye: [62, 46, 150], look: [0, 16, 20], fovy: 42, set: 'set kind climb\nset houses ["contemporary", "modern"]\nset lot 12\nset plot 24\nset house 16\nset near 400\nset far 900\n', labels: ['a climb of flats on lots 12 wide'], note: 'c3d::city, the kind climb, with houses ["contemporary", "modern"] on wider lots' },
};

/** What stands at the places a city gives: a stand of street trees, no two neighbours alike, and a lamp and a car, each made once. */
const furnished = (node: string): string => `
add /geo/trees stand
set realism fine
set kind oak
set seed 3
set props {"height": 7.5, "spread": 5.5, "thickness": 0.14, "bend": 0.02, "rootReach": 3}
connect /geo/${node}/trees /geo/trees/points
add geo
name trees
connect /geo/trees/geometry /obj/trees/geometry

add /geo/lamp streetLamp
set realism fine
set kind crook
add /geo/lamps copy
set orient horizontal
set instances on
connect /geo/${node}/lamps /geo/lamps/points
connect /geo/lamp/geometry /geo/lamps/geometry
add geo
name lamps
connect /geo/lamps/geometry /obj/lamps/geometry

add /geo/car car
set realism fine
set kind sedan
add /geo/cars copy
set instances on
connect /geo/${node}/parking /geo/cars/points
connect /geo/car/geometry /geo/cars/geometry
add geo
name cars
connect /geo/cars/geometry /obj/cars/geometry
`;


/** A city whose houses, cars and trees are each made from the data of its place. */
const stamped = (node: string): string => `
# The lots: what kind of house each is to be, and which of six of that kind, from the lot's own seed.
add /geo/lots attributeRandom
set seed 3
set attributes [{"name": "kind", "type": "choice", "choices": ["italianate", "victorian", "queenanne", "edwardian"], "weights": [2, 3, 3, 2]}]
connect /geo/${node}/sites /geo/lots/points
add /geo/sorted attributeSet
set attributes [{"name": "sort", "expression": "@seed % 6 + 1"}]
connect /geo/lots/points /geo/sorted/points
add /geo/houses copy
set instances on
set type building
set props {"realism": "fine"}
set bind {"seed": "sort", "kind": "kind", "width": "width", "depth": "depth"}
connect /geo/sorted/points /geo/houses/points
add geo
name houses
roughness 0.85
connect /geo/houses/geometry /obj/houses/geometry
add geo
name glass
roughness 0.08
metalness 0.35
connect /geo/houses/glass /obj/glass/geometry

# The cars: a make and a colour for each space.
add /geo/spaces attributeRandom
set seed 5
set attributes [{"name": "kind", "type": "choice", "choices": ["sedan", "hatchback", "suv", "pickup", "van", "taxi"], "weights": [5, 4, 2, 2, 1, 1]}, {"name": "color", "type": "choice", "choices": ["#8e2f2a", "#2f4a6e", "#d9d6cf", "#2c2d30", "#8d9296", "#3f5f4a", "#b9a57a"]}]
connect /geo/${node}/parking /geo/spaces/points
add /geo/cars copy
set instances on
set type car
set props {"realism": "fine"}
set bind {"kind": "kind", "color": "color"}
connect /geo/spaces/points /geo/cars/points
add geo
name cars
connect /geo/cars/geometry /obj/cars/geometry

# The trees: three heights, and four trees of each.
add /geo/pits attributeRandom
set seed 9
set attributes [{"name": "height", "type": "choice", "choices": [4.6, 5.6, 6.6]}, {"name": "sort", "type": "integer", "min": 1, "max": 4}]
connect /geo/${node}/trees /geo/pits/points
add /geo/trees copy
set instances on
set type plant
set orient none
set props {"kind": "tree", "spread": 3.6, "realism": "fine"}
set bind {"seed": "sort", "height": "height"}
connect /geo/pits/points /geo/trees/points
add geo
name trees
connect /geo/trees/geometry /obj/trees/geometry
`;

function picture(name: string): CityPicture {
  const view = views[name], node = 'city';
  // The land is a piece of country: the ground round it lies below its foot.
  let scene = 'use @constructive-3d/cities\nuse @constructive-3d/patterns\nuse @constructive-3d/plants\nuse @constructive-3d/streets\nuse @constructive-3d/vehicles\n\n'
    + sceneHeader(view.when ?? '15:30', view.eye, view.look, view.fovy, 'grass', view.note).replace('zfar 4000', 'zfar 20000').replaceAll('600', '6000').replace('position 0 -0.03 0', 'position 0 -14 0');
  // Stamped: the city draws its land and its street, and what stands on them is made from its points.
  if (view.stamped) {
    scene = scene.replace('use @constructive-3d/cities', 'use @constructive-3d/buildings\nuse @constructive-3d/cities');
    scene += `\nadd /geo/${node} city\nset realism fine\n${view.set ?? ''}add geo\nname land\nroughness 0.9\nconnect /geo/${node}/land /obj/land/geometry\n`
      + `add geo\nname streets\nroughness 0.9\nconnect /geo/${node}/streets /obj/streets/geometry\n`
      + `add geo\nname yards\nroughness 0.9\nconnect /geo/${node}/yards /obj/yards/geometry\n` + stamped(node);
  } else {
    scene += `\nadd /geo/${node} city\nset realism fine\n${view.set ?? ''}add geo\nname ${node}\nroughness 0.9\nconnect /geo/${node}/geometry /obj/${node}/geometry\n`
      + `add geo\nname glass\nroughness 0.08\nmetalness 0.35\nconnect /geo/${node}/glass /obj/glass/geometry\n` + furnished(node);
  }
  return { name, labels: view.labels, scene, size: [1200, 600] };
}

export interface CitiesCatalog { readonly parts: readonly CatalogCity[] }

export function cityCatalog(parts: readonly Part[] = cityParts): CitiesCatalog {
  return { parts: parts.map(part => catalogPart(part, cityNotes, Object.keys(views).map(picture))) };
}

/** The catalogue as a page of Markdown, with its pictures in the documentation gallery, or in `images`. */
export function cityCatalogMarkdown(catalog: CitiesCatalog, images = '../gallery/catalog/cities'): string {
  return `# Cities

Everything here is made by \`@constructive-3d/cities\`: a hill, a road that climbs it, lots along the road and a house on every
lot are one node. Nothing is a stored model: all of it is worked out from a kind and a few numbers when the scene is
read, and any number, choice or colour can be set. The same \`seed\` is always the same city.

This page is written by \`packages/cities/scripts/catalog.mts\` from the package's own data. Lengths are in scene
units, which are metres. A city is centred on the origin, with the low side of its land toward +z.

- [A city in three lines](#a-city-in-three-lines)
${catalog.parts.map(part => `- [\`${part.type}\`](#${part.type.replaceAll(':', '')})`).join('\n')}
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

Change \`set kind\` for another plan of road, \`set seed\` for other hills and other houses, or set any number below:
\`set runs 5\` with \`set depth 340\` is the same road climbing two runs higher.

${catalog.parts.map(part => partMarkdown(part, images).replace(/^### /, '## ')).join('')}## How it is worked out

Four things, each answering the one before it.

1. **The land.** A slope that climbs \`fall\` from front to back, with hills on it of gradient noise, \`rise\` high and
   \`long\` from crest to crest.
2. **The road.** Its route is the kind's plan, or a \`route\` of your own. Its heights are the land's along the route,
   evened out, and then held to \`grade\`: where the land is steeper than a road may be, the road is cut into the hill
   or carried on fill. It is level from curb to curb.
3. **The lots.** One every \`lot\` along the back of each sidewalk, \`plot\` deep. A lot is level, at the height of the
   sidewalk at its middle, so on a street that climbs each is a step above the one below it, with a slab under it
   down into the hill. A lot that would lie in the road (inside a bend), over another lot or off the land is left
   out.
4. **The land again.** It is cut and filled to the road and to every lot, and runs back into the hill over \`bank\`.
   \`grid\` is its heights as they were left.

Then a house is stood on every lot by \`buildingRow\`: \`variety\` different houses are made, and each is drawn on every
lot it is given to, so a city of a hundred and thirty houses stores eight.

## Stamped from data

\`copy\` puts one finished thing at many places, and every copy is the same. Given a \`type\` in place of a geometry,
it makes that node afresh at every point, and each point sets the node's settings from its own data: \`bind\` names,
for a setting, the field of the point to take it from. Points that give the same values share one making.

Every place a city gives carries data (the table above), and \`attributeRandom\` and \`attributeSet\` write more: a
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

Draw \`land\`, \`streets\` and \`yards\` of the city, and \`geometry\` and \`glass\` of the copy. With \`seed\` bound to the lot's own
seed every house is a house of its own, which is a great deal to make and to store for a whole city; an attribute
with a few values (\`"expression": "@seed % 6 + 1"\`) makes six of each kind and draws them many times.

| Setting of \`copy\` | Meaning |
| --- | --- |
| \`type\` | The node to make at each point: any the host has installed, but \`copy\`. |
| \`props\` | Settings every copy shares. |
| \`bind\` | Settings taken from each point: \`{"seed": "seed"}\`, or for a number \`{"length": {"from": "value", "scale": 0.1, "offset": 0.3}}\`. A field is the point's own, or one of its \`attributes\`; a word is given as it is. |
| \`points\`, \`orient\`, \`instances\` | As \`copy\` always takes them. With \`instances on\` each different making is stored once and drawn at its points. |

It gives \`geometry\`, and \`glass\` where the node has glass of its own (a building's windows).

## Its houses

\`houses\` names the kinds of building, as [\`building\`](../buildings/README.md) has them; left out, they are the four
painted houses of San Francisco. \`params\`, \`parts\`, \`paint\`, \`houseColors\` and \`floors\` are given to every house.

    add /geo/hill city
    set kind crescent
    set houses ["edwardian"]
    set params {"shop": 1, "awning": 1.1}

\`detail\` is \`lod\` as it comes: every part nearer than \`near\`, flat panels to \`far\`, and plain boxes beyond.

With \`set build lots\` the city stands no houses of its own and leaves them to a row of the scene's: connect
\`lots\` to a \`buildingRow\` and draw its \`geometry\`, \`glass\` and \`ground\`. The lots say how they are to be
built on (the city's \`houses\`, \`house\`, \`variety\`, \`detail\`, \`seed\` and the rest, carried as \`row\`), and
each lot has its number (\`lot\`) and its place in the order of building (\`order\`). So the row stands the very
houses the city would have, each on its own lot, in whatever order the lots reach it, and every driveway still
meets its dropped curb. Change the houses at the city, not at the row.

    add /geo/hill city
    set build lots
    add /geo/row buildingRow
    connect /geo/hill/lots /geo/row/points

For other houses altogether, leave \`build\` as it comes, connect \`lots\` to a row or a node of your own and draw
\`land\` and \`streets\` without \`houses\`: the row is then built as the row itself is set. Every lot carries its
\`slope\`, so a row with \`ground lots\` lays its own lots to meet the sidewalk: draw its \`ground\` too.

    add /geo/row buildingRow
    set kinds ["georgian"]
    set ground lots
    connect /geo/hill/lots /geo/row/points

## A road of your own

\`route\` is a list of places \`[x, z]\` the road goes through, in place of the kind's plan. Its corners are rounded.

    add /geo/hill city
    set route [[-110, 60], [-20, 60], [30, 10], [30, -50], [110, -70]]

## What stands along the street

A city gives places, and other nodes stand things at them: \`trees\`, each in a well of soil the sidewalk opens
for it by the curb, \`lamps\` in the sidewalk, and \`parking\`, the spaces along the curbs that have a car in them
(\`cars\` is the share that do). The city lays the ground and says where; what stands there is its own asset.

Street trees are a \`stand\` of \`@constructive-3d/plants\`: a few different trees of a kind, each from its own
seed, and each place keeps its tree when another is moved. A slim, straight trunk suits a well in a sidewalk, and roots that stay
in its soil (\`rootReach\` 3): a street tree's roots go under the paving, and show there only in what they do to a
slab. Where one has lifted a corner the tree is turned so that its strongest root runs that way.

    add /geo/trees stand
    set kind oak
    set props {"height": 7.5, "spread": 5.5, "thickness": 0.14, "bend": 0.02, "rootReach": 3}
    connect /geo/hill/trees /geo/trees/points

\`set planting strip\` gives one bed of soil all along the curb in place of a well for each tree, broken where a
driveway crosses; it wants a wider sidewalk (\`walk\` 3.5 or so), and the walking surface stays whole beside it.

\`treePlaces\` on the city stands the trees where you say, each \`[how far along the road, 1 or -1 for its side]\`:
the well goes where the tree goes. A lamp whose place falls in a tree's well stands a step past it instead (1.45 m
along the road), and goes back to its own place when the tree is moved away; no other lamp, tree or house moves.

    add /geo/car car
    add /geo/cars copy
    set instances on
    connect /geo/hill/parking /geo/cars/points
    connect /geo/car/geometry /geo/cars/geometry

A lamp is stood with \`orient horizontal\`, which turns its arm to the road.

## Ground of your own

With \`land none\` a city draws its road, its lots and its houses and leaves the land to the scene. \`grid\` is the
land's heights, in the form \`ground\`, \`drape\` and \`scatter\` take:

    add /geo/hill city
    set land none
    add /geo/earth ground
    set width 250
    set depth 230
    connect /geo/hill/grid /geo/earth/relief

## A kind of your own

A \`definition\` is a kind written in the scene: laid over the kind it is \`from\`, it says only what differs, as \`numbers\`, \`choices\` and \`colors\`. A setting of the node is laid over that in turn.

    add /geo/mine city
    set definition {"from": "switchback", "numbers": {"runs": 4, "depth": 290, "fall": 34, "road": 9}, "choices": {"lines": "dashed"}}

A program that reads scenes gives such definitions names, and they are then kinds like the ones on this page. [Digital assets](../assets.md) says how.
`.trimEnd() + '\n';
}
