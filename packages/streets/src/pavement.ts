import { fail } from '@constructive-3d/core';
import {
  asphaltColors, asphaltKinds, asphaltNumbers, colorOf, concreteColors, concreteKinds, concreteNumbers, groundOf, type Invalid, type Made, made, Mesh, type Part, type PartKinds, type Pavement,
  type PavementMaterial, pavementMaterials, type PavementOf, pavementOf, pavementSettings, type Props, type Rgb, roadPaintKinds, roadPaintNumbers, setUp,
} from '@constructive-3d/kit';

import { paints } from './paint.js';

const materials = pavementMaterials, settingsOf = pavementSettings;
export type Material = PavementMaterial;
export { groundOf };

/** The names a street, a junction and a grid of streets say what their ground is made of by. */
export const groundNames = ['asphalt', 'concrete', 'paint'] as const;
/**
 * Of what a node was told its ground is made of, the part some of its ground is laid with: for each name asked,
 * the kind it names (a word, to set on the node that lays it) or the pavement wired there (to hand to it as taken).
 */
export function laidWith(props: Props, names: readonly string[]): { words: Record<string, string>; wires?: Record<string, unknown> } {
  const words: Record<string, string> = {}, wires: Record<string, unknown> = {};
  for (const name of names) {
    const value = props[name];
    if (typeof value === 'string' && value !== '') words[name] = value;
    else if (typeof value === 'object' && value !== null) wires[name] = value;
  }
  return { words, ...(Object.keys(wires).length && { wires }) };
}

/** A flat piece of ground of one material about the origin, to see it on: `length` along x, `width` along z. */
function swatch(material: Material, props: Props, node: string): { geometry: Made; pavement: Pavement } {
  const own = settingsOf(material, props, node), read = setUp(props, node, patched[material], materials[material].colors, 'invalid-street').read;
  const length = read('length', 0.2, 500), width = read('width', 0.2, 100), mesh = new Mesh(), x0 = -length / 2, x1 = length / 2, z0 = -width / 2, z1 = width / 2;
  const invalid: Invalid = message => fail('invalid-street', `${node}: ${message}`);
  const flat = (a: number, b: number, c: number, d: number, y: number, color: Rgb, places: (x: number, z: number) => readonly [number, number, number, number]): void => {
    mesh.face([[a, y, c], [b, y, c], [b, y, d], [a, y, d]], color, [0, 1, 0]);
    mesh.on([places(a, c), places(b, c), places(b, d), places(a, d)]);
  };
  const tar: Rgb = [0.045, 0.047, 0.052];
  if (material === 'concrete') {
    // Slabs a stride and a half square, each its own.
    const base = colorOf(props, 'color', '#bcb9b0', invalid), size = 1.5, joint = 0.008;
    mesh.face([[x0, -0.004, z0], [x1, -0.004, z0], [x1, -0.004, z1], [x0, -0.004, z1]], [0.05, 0.047, 0.042], [0, 1, 0]);
    mesh.finish(13);
    for (let i = 0; x0 + i * size < x1 - 1e-6; i++) for (let j = 0; z0 + j * size < z1 - 1e-6; j++) {
      const a = x0 + i * size + joint / 2, b = Math.min(x1, x0 + (i + 1) * size) - joint / 2, c = z0 + j * size + joint / 2, d = Math.min(z1, z0 + (j + 1) * size) - joint / 2;
      if (b - a < 0.05 || d - c < 0.05) continue;
      mesh.lay(0, i * 131 + j * 17 + 1);
      flat(a, b, c, d, 0, base, (x, z) => [x - a, z - c, b - a, d - c]);
    }
  } else {
    // A road: its middle along x, a curb each side.
    mesh.finish(12);
    for (const [c, d] of [[z0, 0], [0, z1]] as const) flat(x0, x1, c, d, 0, tar, (x, z) => [x, z, width / 2 - Math.abs(z), 1]);
    if (material === 'paint') {
      // A double yellow line down the middle and a white line a stride from one edge.
      mesh.finish(14);
      const yellow = colorOf(props, 'color', paints.yellow, invalid), white = colorOf(props, 'color2', paints.white, invalid);
      for (const [c, d, color] of [[-0.21, -0.09, yellow], [0.09, 0.21, yellow], [z1 - 1.06, z1 - 0.94, white]] as const) {
        flat(x0, x1, c, d, 0.012, color, (x, z) => [x, z, width / 2 - Math.abs(z), 1]);
        mesh.across([0, 0, 1, 1]);
      }
    }
  }
  const pavement: Pavement = { [material]: own };
  mesh.pavement = pavement;
  return { geometry: made(mesh), pavement };
}

/** Each material's kinds with the size of the piece of ground a node of it shows. */
const patched = Object.fromEntries(Object.entries(materials).map(([material, { kinds }]) =>
  [material, Object.fromEntries(Object.entries(kinds).map(([name, kind]) => [name, { ...kind, numbers: { length: 6, width: 4, ...kind.numbers } }]))])) as unknown as Record<Material, PartKinds>;

const part = (type: string, material: Material, about: string, colors: Readonly<Record<string, string>>): Part => ({
  type, group: 'ground', about, kinds: patched[material], colors,
  // Every number of it can be driven by an expression or a channel: `expr /geo/tar/age "$T * 2"`.
  driven: Object.keys(materials[material].numbers),
  gives: { pavement: 'What it is made of, as numbers. Wire it to a `road`, a `sidewalk` or a `curb` to lay that ground with it.' },
  make: (props, node) => swatch(material, props, node),
});

/** The materials as nodes: each a piece of ground to see it on, and what it is made of to wire to whatever lays ground. */
export const pavementParts: readonly Part[] = [
  part('c3d::asphalt', 'asphalt', 'Asphalt: crushed stone in tar, of an age, with its wear and its mends. Every number of it is a setting. It is a piece of road to see it on, and its `pavement` is wired to what lays roads.', asphaltColors),
  part('c3d::concrete', 'concrete', 'Concrete, as sidewalks, curbs and gutters are made of: slabs each a little different, broomed, stained, chipped. It is a piece of paving to see it on, and its `pavement` is wired to what lays sidewalks.', { ...concreteColors, color: '#bcb9b0' }),
  part('c3d::roadPaint', 'paint', 'The paint on a road: how faded, how worn off the stones, how chipped at its edges. It is a piece of road with lines on it, and its `pavement` is wired to what paints roads.', { color: paints.yellow, color2: paints.white }),
];

/** What each number of each material is. */
export const pavementNotes: Readonly<Record<string, Readonly<Record<string, string>>>> = Object.fromEntries(
  ([['c3d::asphalt', 'asphalt'], ['c3d::concrete', 'concrete'], ['c3d::roadPaint', 'paint']] as const).map(([type, material]) =>
    [type, { length: 'How long the piece of ground is, along x.', width: 'How wide it is, along z.', ...Object.fromEntries(Object.entries(materials[material].numbers).map(([name, [what]]) => [name, what])) }]));
