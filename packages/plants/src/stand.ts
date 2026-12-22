import { type ContextValue, type ContextValues, fail, type GroundMark, groundMarks, placeMarks } from '@constructive-3d/core';

import { type PlantKinds } from './plant.js';

/**
 * A stand: one kind of tree at many places, and no two of them alike.
 *
 * A tree copied to several places is seen at once for what it is: the same bough at the same angle on each. In a
 * wood no two trees are one tree, and they differ in three ways that the eye reads apart. In build: each grew from
 * its own seed, so its boughs go their own way. In size: one is taller, one broader, one both. And in how it
 * stands: each is turned its own way about, so that even two of the same build show different sides.
 *
 * So a stand grows `sorts` trees of the kind, each from its own seed and of its own size (the kind's height and
 * spread, or those given, both larger or smaller together by up to the share `vary`, and then one against the other
 * by a third as much: a tree is big or small before it is tall or broad, and its trunk is as much thicker or
 * thinner as it is larger or smaller), and stands one at every point: which, by the seed, and
 * never the one its neighbour in the list is; turned by the seed; and a little larger or smaller again. What is
 * stored is the few trees grown. What each tree does to the ground it stands on (its shade, its fallen leaves, the
 * bare earth at its roots) goes with it to every place.
 */
export const standDefaults = { sorts: 5, vary: 0.25, cell: 64, seed: 1 };

type Vec3 = [number, number, number];
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** A number from 0 up to 1 that is the same every time for the same whole numbers. */
function chance(a: number, b: number, seed: number): number {
  let h = (Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(seed + 1, 1274126177)) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** The places given: a list, or what `drape` and `scatter` give, each `[x, z]`, `[x, y, z]` or with a `position`. */
function placesOf(value: unknown, invalid: (message: string) => never): { places: Vec3[]; keys: (number | undefined)[]; headings: (number | undefined)[] } {
  const list = isRecord(value) ? value.points ?? value.samples : value;
  if (!Array.isArray(list)) return invalid('points must be a list of places, or what a node gives as `points`');
  if (list.length > 100000) return invalid('points: at most 100000 places');
  // A place that carries a seed of its own keeps its tree when the places round it change.
  const keys = list.map(one => (isRecord(one) && isRecord(one.attributes) && typeof one.attributes.seed === 'number' && Number.isSafeInteger(one.attributes.seed) ? one.attributes.seed : undefined));
  const places = list.map((one, index) => {
    const at = isRecord(one) ? one.position : one;
    if (!Array.isArray(at) || (at.length !== 2 && at.length !== 3) || !at.every(Number.isFinite)) return invalid(`points[${index}] must be [x, z], [x, y, z] or have such a position`);
    return (at.length === 2 ? [at[0], 0, at[1]] : at) as Vec3;
  });
  // And one that carries a heading has its tree turned so that its longest root runs that way.
  const headings = list.map(one => (isRecord(one) && isRecord(one.attributes) && typeof one.attributes.heading === 'number' && Number.isFinite(one.attributes.heading) ? one.attributes.heading : undefined));
  return { places, keys, headings };
}

export function standOf(
  props: Readonly<Record<string, unknown>>, given: unknown, node: string, kinds: PlantKinds, grow: (props: Record<string, ContextValue>) => ContextValue,
): ContextValues {
  const invalid = (message: string): never => fail('invalid-planting', `${node}: ${message}`);
  const { kind = 'oak', detail, realism } = props, own = props.props ?? {};
  if (typeof kind !== 'string' || !Object.hasOwn(kinds, kind)) return invalid('kind must be one of ' + Object.keys(kinds).join(', '));
  if (!isRecord(own)) return invalid('props must be an object: settings for each tree');
  const read = { ...standDefaults, ...props } as Record<string, unknown>;
  for (const name of Object.keys(standDefaults)) if (typeof read[name] !== 'number' || !Number.isFinite(read[name])) return invalid(`${name} must be a number`);
  const sorts = read.sorts as number, vary = read.vary as number, seed = read.seed as number;
  if (!Number.isInteger(sorts) || sorts < 1 || sorts > 12) return invalid('sorts must be a whole number from 1 to 12');
  if (!(vary >= 0 && vary <= 0.6)) return invalid('vary must be a number from 0 to 0.6');
  if (!Number.isSafeInteger(seed)) return invalid('seed must be a whole number');
  const cell = read.cell as number;
  if (!(cell > 0)) return invalid('cell must be a number more than 0');
  // From each distance outward the trees are grown with other settings over their own (`{ "coarse": 8 }`: the
  // same tree of less), or with `"props": null` are not drawn.
  const levels: { distance: number; props: Record<string, ContextValue> | null }[] = [];
  if (props.levels !== undefined) {
    if (!Array.isArray(props.levels)) return invalid('levels must be a list of { distance, props }');
    for (const [index, level] of props.levels.entries()) {
      if (!isRecord(level) || typeof level.distance !== 'number' || !(level.distance > (levels[index - 1]?.distance ?? 0))) return invalid(`levels[${index}].distance must be a number, more than the one before it`);
      if (level.props !== null && !isRecord(level.props)) return invalid(`levels[${index}].props must be settings, or null for nothing`);
      levels.push({ distance: level.distance, props: level.props as Record<string, ContextValue> | null });
    }
  }
  const { places, keys, headings } = placesOf(given ?? props.points, invalid);

  // The trees grown: each from its own seed, and of its own height and spread, kept inside what the kind allows.
  const params = (kinds[kind] as { params?: Record<string, { default: number; min: number; max: number }> }).params ?? {};
  const sized = (name: string, sort: number, lean: number): Record<string, number> => {
    const range = params[name], from = typeof own[name] === 'number' ? own[name] as number : range?.default;
    if (from === undefined) return {};
    const moved = from * (1 + vary * (chance(sort, 1, seed) * 2 - 1)) * (1 + lean * vary / 3 * (chance(sort, 2, seed) * 2 - 1));
    return { [name]: range ? Math.min(range.max, Math.max(range.min, moved)) : moved };
  };
  // A number of the kind's own (how far its trunk leans, how far its roots run) is set by its name like the rest.
  const plain: Record<string, ContextValue> = {}, named: Record<string, ContextValue> = {};
  for (const [name, value] of Object.entries(own as Record<string, ContextValue>)) {
    if (Object.hasOwn(params, name) && !['height', 'spread', 'age', 'thickness'].includes(name)) named[name] = value;
    else plain[name] = value;
  }
  if (Object.keys(named).length) plain.params = { ...(isRecord(plain.params) ? plain.params as Record<string, ContextValue> : {}), ...named };
  const settings = Array.from({ length: Math.min(sorts, Math.max(1, places.length)) }, (_, sort): Record<string, ContextValue> => ({
    ...plain, kind, seed: seed * 101 + sort * 7 + 1, ...sized('height', sort, 1), ...sized('spread', sort, -1), ...sized('thickness', sort, 0),
    ...(detail !== undefined && { detail: detail as ContextValue }), ...(realism !== undefined && { realism: realism as ContextValue }),
  }));
  const trees = settings.map(one => grow(one));

  // Where each stands: which tree, by the seed, and never the one before it in the list (or, for a place with a
  // seed of its own, the tree that seed picks, whatever its neighbours are); turned; a little larger or smaller.
  // Which way a tree's longest root runs: the way to the farthest thing of it that is near the ground.
  const roots: (number | undefined)[] = [];
  const rootOf = (which: number): number => {
    if (roots[which] === undefined) {
      let far = 0, angle = 0;
      const look = (value: unknown): void => {
        const one = value as { kind?: unknown; geometries?: unknown[]; positions?: ArrayLike<number> } | null;
        if (one && one.kind === 'merge' && Array.isArray(one.geometries)) one.geometries.forEach(look);
        else if (one && one.positions) for (let i = 0; i + 2 < one.positions.length; i += 3) {
          const reach = Math.hypot(one.positions[i], one.positions[i + 2]);
          if (one.positions[i + 1] < 0.1 && reach > far) { far = reach; angle = Math.atan2(one.positions[i + 2], one.positions[i]); }
        }
      };
      look(trees[which]);
      roots[which] = angle;
    }
    return roots[which]!;
  };
  const stands = trees.map((): number[] => []), marks: GroundMark[] = [], left = trees.map(tree => groundMarks(tree));
  let last = -1;
  places.forEach(([x, y, z], index) => {
    const kept = keys[index], key = kept ?? index;
    let which = Math.floor(chance(key, 3, seed) * trees.length);
    if (kept === undefined && which === last && trees.length > 1) which = (which + 1 + Math.floor(chance(index, 4, seed) * (trees.length - 1))) % trees.length;
    last = which;
    const turn = headings[index] === undefined ? chance(key, 5, seed) * Math.PI * 2 : rootOf(which) - headings[index]!, size = 1 + vary * 0.4 * (chance(key, 6, seed) * 2 - 1);
    const c = Math.cos(turn) * size, s = Math.sin(turn) * size, matrix = [c, 0, -s, 0, 0, size, 0, 0, s, 0, c, 0, x, y, z, 1];
    stands[which].push(...matrix);
    marks.push(...placeMarks(left[which], matrix));
  });
  const standing: ContextValue[] = [];
  trees.forEach((tree, which) => {
    if (!stands[which].length) return;
    if (levels.length) {
      // With levels the whole tree is one thing at each: the places are grouped by squares of ground (`cell`), and
      // each group shows the tree for its distance.
      standing.push({ kind: 'instances', matrices: stands[which], cell, levels: [{ distance: 0, geometry: tree },
        ...levels.map(level => ({ distance: level.distance, geometry: level.props === null ? null : grow({ ...settings[which], ...level.props }) }))] } as unknown as ContextValue);
      return;
    }
    // A tree is a mesh or several: each is drawn at every place the tree stands.
    const gather = (value: unknown): void => {
      const one = value as { kind?: unknown; geometries?: unknown[]; indices?: unknown[] } | null;
      if (one && one.kind === 'merge' && Array.isArray(one.geometries)) one.geometries.forEach(gather);
      else if (one && one.kind === undefined && Array.isArray(one.indices) && one.indices.length) standing.push({ kind: 'instances', geometry: one, matrices: stands[which] } as unknown as ContextValue);
    };
    gather(tree);
  });
  return {
    geometry: { kind: 'merge', geometries: standing, ...(marks.length && { marks: marks as unknown as ContextValue }) } as unknown as ContextValue,
    points: { points: places.map(position => ({ position, kind })) } as unknown as ContextValue,
  };
}
