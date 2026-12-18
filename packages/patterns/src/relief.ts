import { type ContextValue, type ExtensionNodeType, fail } from '@constructive-3d/core';

/**
 * Ground that is not a plane.
 *
 * No ground is flat at any size: a park that looks level rises and falls a hand's depth in a few strides and half a
 * metre in a street's length, and it is by this that the eye knows it for ground and not for a floor. Light falls
 * across it unevenly, a path's far end is a little above or below its near one, and the horizon is not ruled.
 *
 * `relief` is such ground as a grid of heights: three sizes of wave laid on one another, each a noise of its own.
 * The long one (tens of metres from crest to crest) is the lie of the land, the middle one (a few strides) is the
 * swell and hollow a mower rides over, and the short one (a pace or less) is the unevenness underfoot. Each is
 * gradient noise (Perlin, 1985; with the fifth-order fade of his 2002 revision, whose slope is continuous, which a
 * height that will be lit needs), in two octaves, and each is turned to a different angle so that no two share
 * the lattice's directions.
 *
 * And ground does not end where a scene does. Past what is built there is more country, and it is by the country
 * far off, standing a little above the horizon and paler for the air between, that a place is seen to be somewhere.
 * `hills` is how high that country stands: none within `beyond` of the middle, so what is built stands on the same
 * ground with or without them, rising over the next two `beyond`s to hills whose crests are `ridge` apart. A
 * relief with hills, made wide and coarse, lies round a fine one of the same seed and is the same ground under it.
 */
export const reliefDefaults = { width: 40, depth: 40, seed: 0, cell: 0.5, rise: 0.5, roll: 0.08, rough: 0.02, long: 45, middle: 6, short: 0.9, hills: 0, beyond: 150, ridge: 600 } as const;

/** A grid of heights, as `heightfield` and `drape` read one. */
export interface ReliefGrid { readonly extent: readonly [number, number, number, number]; readonly columns: number; readonly rows: number; readonly heights: readonly number[] }

/** Gradient noise over the plane, about zero: the same for the same place and seed. Within about ±0.7. */
export function gradientNoise(seed: number): (x: number, y: number) => number {
  const turn = (i: number, j: number): number => {
    let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296 * Math.PI * 2;
  };
  const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = fade(f), v = fade(g);
    const corner = (di: number, dj: number): number => { const a = turn(i + di, j + dj); return Math.cos(a) * (f - di) + Math.sin(a) * (g - dj); };
    return (corner(0, 0) * (1 - u) + corner(1, 0) * u) * (1 - v) + (corner(0, 1) * (1 - u) + corner(1, 1) * u) * v;
  };
}

/** One size of wave: noise whose crests are `length` apart, with a finer octave on it, turned by `angle`. From about −1 to 1. */
function waves(seed: number, length: number, angle: number): (x: number, z: number) => number {
  const one = gradientNoise(seed), two = gradientNoise(seed + 101), c = Math.cos(angle), s = Math.sin(angle);
  // A lattice cell is half a wave: a crest and a trough take two.
  const per = 2 / length;
  return (x, z) => {
    const p = (x * c - z * s) * per, q = (x * s + z * c) * per;
    return (one(p, q) + two(p * 2.03 + 17.3, q * 2.03 + 5.9) * 0.45) * 1.25;
  };
}

/**
 * The heights of a piece of ground `width` by `depth` about the origin, one every `cell`: `rise`, `roll` and `rough`
 * are how far the long, the middle and the short waves go above and below the level, in metres.
 */
export function reliefGrid(options: Partial<Record<keyof typeof reliefDefaults, number>> = {}): ReliefGrid {
  const { width, depth, seed, cell, rise, roll, rough, long, middle, short, hills, beyond, ridge } = { ...reliefDefaults, ...options };
  const columns = Math.max(2, Math.round(width / cell) + 1), rows = Math.max(2, Math.round(depth / cell) + 1);
  const lie = waves(seed + 1, long, 0.5), swell = waves(seed + 2, middle, 1.9), foot = waves(seed + 3, short, 3.6);
  // The country far off: higher land all round, in ridges and gaps, and none of it near.
  const range = waves(seed + 4, ridge, 2.7), spur = waves(seed + 5, ridge * 0.31, 0.9);
  const far = (x: number, z: number): number => {
    if (!(hills > 0)) return 0;
    const t = Math.min(1, Math.max(0, (Math.hypot(x, z) - beyond) / (2 * beyond)));
    return t > 0 ? hills * t * t * (3 - 2 * t) * Math.max(0, 0.4 + 0.6 * range(x, z) + 0.18 * spur(x, z)) : 0;
  };
  const heights = new Array<number>(columns * rows);
  for (let row = 0; row < rows; row++) {
    const z = -depth / 2 + depth * row / (rows - 1);
    for (let col = 0; col < columns; col++) {
      const x = -width / 2 + width * col / (columns - 1);
      heights[row * columns + col] = Math.round((lie(x, z) * rise + swell(x, z) * roll + foot(x, z) * rough + far(x, z)) * 1e4) / 1e4;
    }
  }
  return Object.freeze({ extent: Object.freeze([-width / 2, -depth / 2, width / 2, depth / 2] as const), columns, rows, heights: Object.freeze(heights) });
}

/** Whether a value is a grid of heights by its extent. */
export function isReliefGrid(value: unknown): value is ReliefGrid {
  const grid = value as ReliefGrid;
  return typeof grid === 'object' && grid !== null && Array.isArray(grid.extent) && grid.extent.length === 4 && grid.extent.every(Number.isFinite)
    && Number.isInteger(grid.columns) && Number.isInteger(grid.rows) && grid.columns >= 2 && grid.rows >= 2
    && Array.isArray(grid.heights) && grid.heights.length === grid.columns * grid.rows && grid.extent[2] > grid.extent[0] && grid.extent[3] > grid.extent[1];
}

/** The height of a grid at a place, between its four nearest samples; at its edge beyond it. */
export function reliefAt(grid: ReliefGrid, x: number, z: number): number {
  const [x0, z0, x1, z1] = grid.extent, { columns, rows, heights } = grid;
  const u = Math.min(columns - 1, Math.max(0, (x - x0) / (x1 - x0) * (columns - 1))), v = Math.min(rows - 1, Math.max(0, (z - z0) / (z1 - z0) * (rows - 1)));
  const i = Math.min(columns - 2, Math.floor(u)), j = Math.min(rows - 2, Math.floor(v)), f = u - i, g = v - j, at = j * columns + i;
  return (heights[at] * (1 - f) + heights[at + 1] * f) * (1 - g) + (heights[at + columns] * (1 - f) + heights[at + columns + 1] * f) * g;
}

/**
 * Places for things to stand, scattered over ground.
 *
 * Trees in open country are neither in rows nor evenly spread: they stand in groups with open ground between, and
 * no two closer than their crowns allow. `scatter` gives `count` such places in a rectangle `width` by `depth` about
 * the origin, none within `clear` of the middle (where the scene itself is), none nearer another than `apart`, and
 * gathered by `gather`: at 0 they fall anywhere, at 1 only where a slow noise, `group` across, is high. Given a
 * relief, each stands at the ground's height there. The same numbers give the same places.
 */
export const scatterDefaults = { count: 40, width: 40, depth: 40, seed: 0, clear: 0, apart: 0, gather: 0.5, group: 60 } as const;

export function scatterPoints(options: Partial<Record<keyof typeof scatterDefaults, number>> = {}, relief?: ReliefGrid): number[][] {
  const { count, width, depth, seed, clear, apart, gather, group } = { ...scatterDefaults, ...options };
  let state = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0;
  const random = (): number => { state = (Math.imul(state ^ (state >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; const t = Math.imul(state ^ (state >>> 13), 3266489917); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
  const field = gradientNoise(seed + 7), points: number[][] = [];
  for (let tries = 0; points.length < count && tries < count * 60; tries++) {
    const x = (random() - 0.5) * width, z = (random() - 0.5) * depth, luck = random();
    if (Math.hypot(x, z) < clear) continue;
    // Where the noise is high there is a group, and between groups the ground is open.
    // (The noise is as often under nought as over it: a group is where it is well over.)
    const here = Math.min(1, Math.max(0, field(x * 2 / group, z * 2 / group) / 0.22));
    if (luck > 1 - gather + gather * here * here * (3 - 2 * here)) continue;
    if (apart > 0 && points.some(point => Math.hypot(point[0] - x, point[2] - z) < apart)) continue;
    points.push([Math.round(x * 1e3) / 1e3, relief ? Math.round(reliefAt(relief, x, z) * 1e3) / 1e3 : 0, Math.round(z * 1e3) / 1e3]);
  }
  return points;
}

/** The nodes: `relief`, a grid of heights for a `ground` to lie on and for `drape` to stand things on, and `scatter`. */
export function reliefNodeTypes(): ExtensionNodeType[] {
  const names = Object.keys(reliefDefaults) as (keyof typeof reliefDefaults)[];
  const scattered = Object.keys(scatterDefaults) as (keyof typeof scatterDefaults)[];
  return [{
    type: 'c3d::scatter', inputs: [{ name: 'relief', type: 'object' as const }], outputs: [{ name: 'points', type: 'object' as const }],
    props: scattered.map(name => ({ name, type: 'number' as const, default: scatterDefaults[name] })),
    evaluate: ({ path, props, inputs }) => {
      const invalid = (message: string): never => fail('invalid-scatter', `${path}: ${message}`);
      const read = { ...scatterDefaults, ...props } as Record<string, unknown>;
      for (const name of scattered) if (typeof read[name] !== 'number' || !Number.isFinite(read[name])) return invalid(`${name} must be a number`);
      const { count, width, depth, clear, apart, gather, group } = read as Record<string, number>;
      if (!Number.isInteger(count) || count < 0 || count > 2000) return invalid('count must be a whole number from 0 to 2000');
      if (!(width > 0 && depth > 0 && group > 0)) return invalid('width, depth and group must be numbers above 0');
      if (!(clear >= 0 && apart >= 0)) return invalid('clear and apart cannot be negative');
      if (!(gather >= 0 && gather <= 1)) return invalid('gather is from 0 to 1');
      if (inputs.relief !== undefined && !isReliefGrid(inputs.relief)) return invalid('relief must be a grid of heights, as `relief` gives');
      return { points: Object.freeze(scatterPoints(read as Record<keyof typeof scatterDefaults, number>, inputs.relief as unknown as ReliefGrid | undefined).map(point => Object.freeze(point))) as unknown as ContextValue };
    },
  }, {
    type: 'c3d::relief', inputs: [], outputs: [{ name: 'grid', type: 'object' as const }],
    props: names.map(name => ({ name, type: 'number' as const, default: reliefDefaults[name] })),
    evaluate: ({ path, props }) => {
      const invalid = (message: string): never => fail('invalid-relief', `${path}: ${message}`);
      const read = { ...reliefDefaults, ...props } as Record<string, unknown>;
      for (const name of names) if (typeof read[name] !== 'number' || !Number.isFinite(read[name])) return invalid(`${name} must be a number`);
      const { width, depth, cell, rise, roll, rough, long, middle, short, hills, beyond, ridge } = read as Record<string, number>;
      if (!(width > 0 && depth > 0)) return invalid('width and depth must be numbers above 0');
      if (!(cell >= 0.05) || width / cell * (depth / cell) > 1_000_000) return invalid('cell must be 0.05 or more, and no finer than a million cells over the ground');
      if (!(rise >= 0 && roll >= 0 && rough >= 0)) return invalid('rise, roll and rough cannot be negative');
      if (!(long > 0 && middle > 0 && short > 0)) return invalid('long, middle and short must be numbers above 0');
      if (!(hills >= 0 && beyond > 0 && ridge > 0)) return invalid('hills cannot be negative, and beyond and ridge must be numbers above 0');
      return { grid: reliefGrid(read as Record<keyof typeof reliefDefaults, number>) as unknown as ContextValue };
    },
  }];
}
