import { type CatalogPart, catalogPart, type CatalogPicture, type Part, partMarkdown, pictureRow, pictureRows, type View } from '@constructive-3d/kit';

import { vehicleNotes, vehicleParts } from './parts.js';

/**
 * The catalogue: every vehicle the package knows, described as data, each with scenes that show it.
 * `docs/vehicles/README.md` is written from this, so a host can list the same things.
 */
export type VehiclePicture = CatalogPicture;
export type CatalogVehicle = CatalogPart;

/** Trucks stand further apart, and are seen from further off and a little higher. */
const TRUCKS: Partial<View> = { gap: 10.5, eye: [0.8, 3.6, 27], look: [0.8, 1.2, 0] };

const views: Readonly<Record<string, View>> = {
  // Cars are shown the way they are best looked at: near, on a pale floor, their glass clear so that the seats show.
  'c3d::car': {
    gap: 6.6, eye: [0, 2.5, 15.5], look: [0, 0.65, 0], fovy: 21, turn: -38, per: 3, ground: 'concrete', size: [1200, 340], set: 'set glass clear\n',
    // The long ones stand further apart and are seen from further off.
    rows: {
      bus: { gap: 13.5, eye: [1.5, 3.2, 22.5], look: [1.5, 1, 0] }, limousine: { gap: 7.8, eye: [0, 2.6, 18.5] },
      'box-truck': TRUCKS, flatbed: TRUCKS, 'fire-engine': TRUCKS, camper: TRUCKS,
    },
  },
  'c3d::motorcycle': { gap: 3.2, eye: [0, 1.7, 8], look: [0, 0.6, 0], fovy: 26, turn: -36, ground: 'concrete', size: [1200, 340] },
  'c3d::tram': { gap: 1, eye: [0, 4.4, 25], look: [0, 1.7, 0], fovy: 26, turn: -32, per: 1, ground: 'asphalt', size: [1200, 380] },
};

function pictures(part: Part): VehiclePicture[] {
  const name = part.type.split('::')[1], view = views[part.type], kinds = Object.keys(part.kinds ?? {});
  const all = pictureRows(name, kinds, view.per ?? 99, (called, labels) =>
    pictureRow(called, part.type, { ...view, ...labels.map(label => view.rows?.[label]).find(Boolean) }, labels, kind => `set kind ${kind}\n`, part.type, false, part.type === 'c3d::car'));
  if (part.type === 'c3d::car') {
    // What is painted on a car, and a few of them as they come: glass tinted, nothing drawn behind it.
    const near: View = { ...view, gap: 5, eye: [0, 3, 19], look: [0, 0.7, 0], size: [1200, 340] }, dark: View = { ...near, gap: 7.2, eye: [0, 3, 17.5], set: '' };
    all.push(pictureRow(`${name}-livery`, part.type, near, part.choices?.livery ?? [], livery => `set livery ${livery}\nset color "#a8352b"\nset bandColor "#efe9da"\n`, `${part.type}, a sedan by livery`, false, true));
    // The first kinds again, sculpted; and the faces a sculpted car can have.
    all.push(pictureRow(`${name}-sculpted`, part.type, view, ['sedan', 'hatchback', 'pickup'], kind => `set kind ${kind}\nset shape sculpted\n`, `${part.type} with \`shape sculpted\`: the first kinds in curved surfaces`, false, true));
    const faces: Readonly<Record<string, string>> = {
      'round-chrome': 'set lamps round\nset bumper chrome\nset wheels whitewall\n', 'slim-plain': 'set lamps slim\nset grille none\nset wheels turbine\n', 'mesh-guard': 'set grille mesh\nset bumper guard\nset wheels mag\n',
    };
    all.push(pictureRow(`${name}-faces`, part.type, { ...view, turn: -58 }, Object.keys(faces), face => `set kind sedan\nset shape sculpted\nset color "#7c2f2a"\n${faces[face]}`, `${part.type}, a sculpted sedan by \`lamps\`, \`grille\` and \`bumper\``, false, true));
    all.push(pictureRow(`${name}-people`, part.type, near, ['convertible', 'sedan', 'taxi', 'pickup'], kind => `set kind ${kind}\nset people 4\nset seed 3\n`, `${part.type} with \`people 4\`: a driver and who else there are seats for`, false, true));
    all.push(pictureRow(`${name}-tinted`, part.type, dark, ['sedan', 'crossover', 'cargo-van', 'shuttle'], kind => `set kind ${kind}\n`, `${part.type} as it comes, its glass tinted and nothing drawn behind it`));
  }
  return all;
}

export interface VehicleCatalog { readonly parts: readonly CatalogVehicle[] }

export function vehicleCatalog(parts: readonly Part[] = vehicleParts): VehicleCatalog {
  return { parts: parts.map(part => catalogPart(part, vehicleNotes, pictures(part))) };
}

/** The catalogue as a page of Markdown, with its pictures in the documentation gallery, or in `images`. */
export function vehicleCatalogMarkdown(catalog: VehicleCatalog, images = '../gallery/catalog/vehicles'): string {
  const link = (part: CatalogVehicle): string => `[\`${part.type}\`](#${part.type.replaceAll(':', '')})`;
  const road = catalog.parts.filter(part => part.group === 'road'), rails = catalog.parts.filter(part => part.group === 'rails');
  return `# Vehicles

Everything here is made by \`@constructive-3d/vehicles\`: what drives, parks and runs on rails. Each is one node. Nothing is a
stored model: a vehicle is built from its kind and a few numbers when the scene is read, and any number, choice or
colour of it can be set.

This page is written by \`packages/vehicles/scripts/catalog.mts\` from the package's own data. Lengths are in
scene units, which are metres. A vehicle stands on the ground about the origin with its front toward +x.

- [A car in three lines](#a-car-in-three-lines)
- [Sculpted cars](#sculpted-cars)
- [On the road](#on-the-road): ${road.map(link).join(', ')}
- [On rails](#on-rails): ${rails.map(link).join(', ')}
- [People aboard](#people-aboard)
- [A kind of your own](#a-kind-of-your-own)
- [In a street](#in-a-street)

## A car in three lines

    add /geo/cab car
    set kind taxi
    add geo
    name cab
    connect /geo/cab/geometry /obj/cab/geometry

A kind is a whole vehicle. Anything about it can then be changed by name:

    add /geo/mine car
    set kind sedan
    set livery stripes
    set wheels wire
    set top rack
    set color "#2c4a78"
    set length 5.2

## Glass you can see through

As it comes a car's glass is tinted and part of its \`geometry\`, and a closed car is drawn without its seats. With
\`set glass clear\` the seats are drawn and the windows are the \`glass\` output, a mesh of their own in \`clearColor\`,
which is drawn as glass: seen through, a tint that mirrors more the more it is seen aslant. A street's cars are
made so unless it says \`glass tinted\`.
Connect it to an object of its own:

    add /geo/cab car
    set kind taxi
    set glass clear
    add geo
    name cab
    connect /geo/cab/geometry /obj/cab/geometry
    add geo
    name cab-glass
    connect /geo/cab/glass /obj/cab-glass/geometry

The pictures of the kinds below are made this way.

## Sculpted cars

The first kinds of \`car\` are of flat faces: light, made to be parked by the hundred. The kinds from \`coupe\` on are
sculpted: one skin of curved surfaces with normals of its own, the lamps and the grille regions of that skin, lathed
wheels, and for a truck a \`load\` on a frame behind its cab. \`shape\` is a choice, so any kind can be had either way,
and the same numbers say the same things:

    add /geo/mine car
    set kind sedan
    set shape sculpted
    set lamps round
    set bumper chrome

A sculpted car is 9,000 to 16,000 triangles where a faceted one is under 2,400: put it where it is looked at.

## On the road

${road.map(part => partMarkdown(part, images)).join('')}## On rails

${rails.map(part => partMarkdown(part, images)).join('')}## People aboard

\`people\` on \`car\` seats that many in it, the driver first, hands on the wheel: up to 4, or 2 in an open car, a van or a pickup. \`seed\` says who they are. They are \`person\`s from \`@constructive-3d/people\`, part of the car's own mesh, and they are made only where they show: in an open car, or with \`glass clear\`.

    add /geo/cab car
    set kind taxi
    set glass clear
    set people 3
    set seed 5

## A kind of your own

A \`definition\` is a kind written in the scene: laid over the kind it is \`from\`, it says only what differs, as \`numbers\`, \`choices\`, \`colors\` and \`words\`. A setting of the node is laid over it in turn.

    add /geo/mine car
    set definition {"from": "sedan", "numbers": {"length": 5.2, "ride": 0.1}, "choices": {"top": "sign", "livery": "checker"}, "colors": {"color": "#e3ad1f"}}

A program that reads scenes gives such definitions names, and they are then kinds like the ones on this page. [Digital assets](../assets.md) says how.

## In a street

A street from \`@constructive-3d/streets\` parks these along its curbs and drives them in its lanes, and runs trams in the
lanes that have \`tracks\` or a \`cable\`. It makes each kind once and draws it at every place one stands. See
[the streets page](../streets/README.md).
`.trimEnd() + '\n';
}
