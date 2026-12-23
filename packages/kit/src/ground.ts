import { fail } from '@constructive-3d/core';

import type { PavementOf, Props } from './mesh.js';
import { setUp } from './part.js';
import { asphaltColors, asphaltKinds, asphaltNumbers, concreteColors, concreteKinds, concreteNumbers, pavementOf, roadPaintKinds, roadPaintNumbers } from './pavement.js';

/** The three materials the ground of a street is made of, each with its kinds, the range of each of its numbers, and its colours. */
export const pavementMaterials = {
  asphalt: { kinds: asphaltKinds, numbers: asphaltNumbers as Readonly<Record<string, readonly [string, number, number]>>, colors: asphaltColors as Readonly<Record<string, string>> },
  concrete: { kinds: concreteKinds, numbers: concreteNumbers as Readonly<Record<string, readonly [string, number, number]>>, colors: concreteColors as Readonly<Record<string, string>> },
  paint: { kinds: roadPaintKinds, numbers: roadPaintNumbers as Readonly<Record<string, readonly [string, number, number]>>, colors: {} as Readonly<Record<string, string>> },
} as const;
export type PavementMaterial = keyof typeof pavementMaterials;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A material's settings as a mesh carries them, from the settings of a node that is that material (`kind`, `definition`, and any number or colour by name). */
export function pavementSettings(material: PavementMaterial, props: Props, node: string, code = 'invalid-street'): PavementOf {
  const { kinds, numbers, colors } = pavementMaterials[material], { read, tone } = setUp(props, node, kinds, colors, code);
  return pavementOf(numbers, name => read(name, numbers[name][1], numbers[name][2]), Object.fromEntries(Object.keys(colors).map(name => [name, tone(name)])));
}

/**
 * What a piece of ground is made of, for a node that lays it: what is wired to the node under `name` (the
 * `pavement` of an `asphalt`, a `concrete` or a `roadPaint` node, with every setting of it to hand), or the kind
 * the node names there, or the material's first kind. `name` is the material's own unless the node calls it
 * something else.
 */
export function groundOf(material: PavementMaterial, props: Props, node: string, taken?: Readonly<Record<string, unknown>>, code = 'invalid-street', name: string = material): PavementOf {
  const wired = taken?.[name];
  if (isRecord(wired)) {
    const own = isRecord(wired[material]) ? wired[material] as Record<string, unknown> : wired;
    if (Object.values(own).every(value => typeof value === 'number' || (Array.isArray(value) && value.every(n => typeof n === 'number')))) return own as PavementOf;
    return fail(code, `${node}: ${name} must be wired to the pavement of a node that is ${material}`);
  }
  const kind = props[name];
  return pavementSettings(material, kind === undefined || kind === '' ? {} : { kind }, `${node}: ${name}`, code);
}
