import { type ContextValue, type ExtensionNodeType, fail } from '@constructive-3d/core';

import { isLand, type Land, landAt } from './ground.js';

/**
 * Small things lying on the ground: stones, fallen leaves, twigs.
 *
 * An image of gravel is flat, and so is an image of leaves: from a walker's height, a few strides off, the eye
 * expects some of the stones to stand up from the path and throw a shadow, and a leaf on the grass to lie on the
 * grass and not in it. `strew` puts the things themselves where a `ground` says they belong (its `land`): stones
 * on a path, a larger one here and there, and out in the grass beside it where the path has spilled; leaves where
 * leaves have fallen, thick in the drifts and one by one beyond them; twigs under the trees with them.
 *
 * Each kind is a few shapes in a few colours, drawn at every place one lies and only as far as `far`: beyond it
 * the ground's own images are the stones and the leaves.
 *
 * A thing lying on the ground has weight by two things: some of it is in the ground, and the ground about it is
 * darker for it. A stone is sunk (`sunk`), no two as far, and under every stone and twig lies its shade (`shade`):
 * a flat mesh marked `shade`, which a renderer draws as shade, darkening the ground there by its colours.
 */
export interface StrewKind {
  readonly about: string;
  /** What one is shaped as. */
  readonly shape: 'stone' | 'leaf' | 'twig';
  /** How many lie on a square metre where they lie thickest. */
  readonly density: number;
  /** How large one is, in metres: a stone across, a leaf or a twig along. */
  readonly size: number;
  /** Their colours: each thing is one of them. */
  readonly colors: readonly string[];
  /** How far one is in the ground, as a share of its height (stones only: no two are as far). 0.42, left out. */
  readonly sunk?: number;
  /** How dark the ground is under one, from 0 (as it was) to 1 (black). Left out: 0.38 under a stone, 0.4 under a twig, none under a leaf. */
  readonly shade?: number;
}
export const strewKinds: Readonly<Record<string, StrewKind>> = {
  stones: {
    about: 'Stones: on a path the larger ones that stand proud of it, and beside it the ones kicked out into the grass.',
    shape: 'stone', density: 30, size: 0.03, colors: ['#b0a48e', '#c2b69f', '#9a8e7a', '#d1c9b8', '#8d8474', '#a98a66'], sunk: 0.42, shade: 0.38,
  },
  leaves: {
    about: 'Fallen leaves, curled and lying every way: thick where they have drifted and one by one beyond.',
    shape: 'leaf', density: 46, size: 0.075, colors: ['#a87c3e', '#c9a45c', '#7d5a2e', '#b8863a', '#5d4526', '#94702f'], sunk: 0, shade: 0,
  },
  twigs: {
    about: 'Twigs under trees: short dead sticks, some forked, lying among the leaves.',
    shape: 'twig', density: 2.6, size: 0.24, colors: ['#4a3a2a', '#5d4a36', '#3a2d22'], sunk: 0, shade: 0.4,
  },
};
export const strewDefaults = { density: -1, size: -1, seed: 0, far: 24, reach: 0, most: 60000, sunk: -1, shade: -1 } as const;

type Vec3 = [number, number, number];
type Rgb = Vec3;
type Mesh = { primitive: 'mesh'; positions: number[]; normals: number[]; colors: number[]; indices: number[]; shade?: true; castShadow?: false };

/** How much of a stone's height is in the ground as its shape is made: the rest is by where it is set down. */
/** How far a stone's normals are leant toward the upright: as far as its own width is across. */
const stoneLift = 1;
const stoneSunk = 0.3;
/** A stone's height over its width, about: each is flatter or rounder than this. */
const stoneFlat = 0.6;

/**
 * The shade under a thing one unit across, lying at the ground: rings about its middle, each `[how far out along
 * x, how far out along z, how much of the shade]`, the last of them none of it. Its colours are what the ground is
 * to be multiplied by. It faces up.
 */
function shadeUnder(rings: readonly (readonly [number, number, number])[], shade: number): Mesh {
  const around = 12, positions: number[] = [0, 0, 0], normals: number[] = [0, 1, 0], colors: number[] = [1 - shade, 1 - shade, 1 - shade], indices: number[] = [];
  rings.forEach(([x, z, share], ring) => {
    for (let k = 0; k < around; k++) {
      const turn = k / around * Math.PI * 2;
      positions.push(Math.cos(turn) * x, 0, Math.sin(turn) * z);
      normals.push(0, 1, 0);
      colors.push(1 - shade * share, 1 - shade * share, 1 - shade * share);
    }
    for (let k = 0; k < around; k++) {
      const a = 1 + ring * around + k, b = 1 + ring * around + (k + 1) % around;
      if (ring === 0) indices.push(0, b, a);
      else indices.push(a - around, b, a, a - around, b - around, b);
    }
  });
  return { primitive: 'mesh', positions, normals, colors, indices, shade: true };
}
/**
 * Under a stone: darkest at its foot, and gone by half as far again. (No wider and no darker: from a few strides
 * off a stone is a pixel or two, and shade wider than the stone itself is then a dark dot with no stone in it, a
 * hole in the path.) Under a twig: long and narrow.
 */
const shades = {
  stone: [[0.4, 0.4, 1], [0.52, 0.52, 0.55], [0.78, 0.78, 0]],
  twig: [[0.5, 0.035, 1], [0.56, 0.1, 0]],
  leaf: [],
} as const;

const linear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const rgb = (hex: string): Rgb => [1, 3, 5].map(i => linear(parseInt(hex.slice(i, i + 2), 16) / 255)) as Rgb;
/** A number from 0 up to 1 that is the same every time for the same whole numbers. */
function chance(a: number, b: number, seed: number): number {
  let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 15), 2246822519 | 0);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * A stone one unit across: a ball of thirty-two faces, pushed in and out by chance at every corner, lower than it
 * is wide, and sunk a third into the ground. Its foot is darker, as what lies on the ground is.
 */
function stone(color: Rgb, seed: number): Mesh {
  // An octahedron, each face cut in four.
  const corners: Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const faces = [[0, 2, 4], [4, 2, 1], [1, 2, 5], [5, 2, 0], [0, 4, 3], [4, 1, 3], [1, 5, 3], [5, 0, 3]], between = new Map<string, number>(), indices: number[] = [];
  const mid = (a: number, b: number): number => {
    const key = a < b ? a + ' ' + b : b + ' ' + a;
    if (!between.has(key)) {
      const p: Vec3 = [corners[a][0] + corners[b][0], corners[a][1] + corners[b][1], corners[a][2] + corners[b][2]], long = Math.hypot(...p);
      between.set(key, corners.push([p[0] / long, p[1] / long, p[2] / long]) - 1);
    }
    return between.get(key)!;
  };
  for (const [a, b, c] of faces) { const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a); indices.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca); }
  const flat = 0.45 + 0.3 * chance(1, 2, seed), long = 0.8 + 0.5 * chance(1, 3, seed), positions: number[] = [], normals: number[] = [], colors: number[] = [];
  corners.forEach(([x, y, z], i) => {
    const out = 0.5 * (0.78 + 0.36 * chance(i, 7, seed));
    const p: Vec3 = [x * out * long, y * out * flat, z * out];
    positions.push(p[0], p[1] + 0.5 * flat * 0.3, p[2]);
    // Its sides are lit from the ground round it, which is in the sun and an arm's length from none of them. A light
    // from the sky alone leaves the side turned from the sun black, and a stone a few strides off is then a black
    // dot. So its normals are leant toward the upright (`stoneLift`), which lights a side as ground beside it is
    // lit, and it is darker only at its very foot.
    const n: Vec3 = [x / long, y / flat + stoneLift, z], size = Math.hypot(...n);
    normals.push(n[0] / size, n[1] / size, n[2] / size);
    const lit = (0.74 + 0.26 * Math.min(1, Math.max(0, y * 1.4 + 0.5))) * (0.88 + 0.24 * chance(i, 9, seed));
    colors.push(color[0] * lit, color[1] * lit, color[2] * lit);
  });
  return { primitive: 'mesh', positions, normals, colors, indices };
}

/**
 * A leaf one unit long, lying on its back: a pointed oval of six pieces about its midrib, folded a little along
 * it and curled up at the ends.
 */
function leaf(color: Rgb, seed: number): Mesh {
  const wide = 0.26 + 0.16 * chance(2, 1, seed), fold = 0.1 + 0.25 * chance(2, 2, seed), curl = 0.05 + 0.3 * chance(2, 3, seed), twist = (chance(2, 4, seed) - 0.5) * 0.4;
  const positions: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = [];
  const along = [-0.5, -0.2, 0.15, 0.5], halves = [0, wide * 0.85, wide, 0];
  const point = (x: number, z: number, light: number): number => {
    const y = curl * (x * 2) ** 2 * 0.25 + fold * Math.abs(z) + twist * x * z * 4;
    positions.push(x, y, z);
    normals.push(-curl * x * 1.2, 1, -Math.sign(z) * fold);
    const tone = light * (0.82 + 0.3 * chance(positions.length, 5, seed));
    colors.push(color[0] * tone, color[1] * tone, color[2] * tone);
    return positions.length / 3 - 1;
  };
  // The midrib, and an edge to either side of it.
  const rib = along.map(x => point(x, 0, 0.8)), left = [1, 2].map(k => point(along[k], halves[k], 1)), right = [1, 2].map(k => point(along[k], -halves[k], 1));
  for (const [edge, flip] of [[left, false], [right, true]] as const) {
    // Each piece once, its upper side outward: a renderer draws a thin thing from both sides, and lights its
    // underside as an underside.
    const tri = (a: number, b: number, c: number): void => void (flip ? indices.push(a, c, b) : indices.push(a, b, c));
    tri(rib[0], edge[0], rib[1]); tri(rib[1], edge[0], edge[1]); tri(rib[1], edge[1], rib[2]); tri(rib[2], edge[1], rib[3]);
  }
  for (let i = 0; i < normals.length; i += 3) { const size = Math.hypot(normals[i], normals[i + 1], normals[i + 2]); normals[i] /= size; normals[i + 1] /= size; normals[i + 2] /= size; }
  return { primitive: 'mesh', positions, normals, colors, indices };
}

/** A twig one unit long, lying along x: a three-sided stick with a kink in it, and on some a short fork. */
function twig(color: Rgb, seed: number): Mesh {
  const positions: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = [];
  const stick = (from: Vec3, to: Vec3, thick: number, thin: number): void => {
    const base = positions.length / 3;
    for (const [p, r] of [[from, thick], [to, thin]] as const) for (let k = 0; k < 3; k++) {
      const turn = k / 3 * Math.PI * 2 + 0.5, ny = Math.cos(turn), nz = Math.sin(turn), tone = (0.6 + 0.4 * Math.max(0, ny)) * (0.85 + 0.3 * chance(positions.length, 3, seed));
      positions.push(p[0], p[1] + ny * r + thick, p[2] + nz * r);
      normals.push(0, ny, nz);
      colors.push(color[0] * tone, color[1] * tone, color[2] * tone);
    }
    for (let k = 0; k < 3; k++) { const a = base + k, b = base + (k + 1) % 3; indices.push(a, b, a + 3, b, b + 3, a + 3); }
  };
  const thick = 0.012 + 0.012 * chance(3, 1, seed), kink: Vec3 = [0.05 + 0.2 * (chance(3, 2, seed) - 0.5), 0, (chance(3, 3, seed) - 0.5) * 0.16];
  stick([-0.5, 0, 0], kink, thick, thick * 0.8);
  stick(kink, [0.5, 0.01, (chance(3, 4, seed) - 0.5) * 0.12], thick * 0.8, thick * 0.45);
  if (chance(3, 5, seed) < 0.6) stick(kink, [kink[0] + 0.22, 0.02, kink[2] + (chance(3, 6, seed) < 0.5 ? 0.2 : -0.2)], thick * 0.6, thick * 0.3);
  return { primitive: 'mesh', positions, normals, colors, indices };
}

/** A place as a matrix: turned about the upright, then tipped, scaled, and set down. */
function laid(x: number, y: number, z: number, turn: number, tip: number, size: number): number[] {
  const c = Math.cos(turn), s = Math.sin(turn), ct = Math.cos(tip), st = Math.sin(tip);
  // Turn about y, after a tip about x: columns of Ry(turn) · Rx(tip), each times the size.
  return [c * size, 0, -s * size, 0, s * st * size, ct * size, c * st * size, 0, s * ct * size, -st * size, c * ct * size, 0, x, y, z, 1];
}

/** How thick a kind lies on a place of the land, from 0 to 1. */
function lies(shape: StrewKind['shape'], here: ReturnType<typeof landAt>, luck: number): number {
  // A path is walked down its middle, and what is loose on it is kicked to its sides: few stones in the middle,
  // most along the edge, and beside it wherever it has spilled.
  if (shape === 'stone') return here.path >= 0.5 ? 0.1 + 0.5 * (1 - smooth(0.6, 0.97, here.path)) : smooth(0.04, 0.5, here.path) * (0.4 + 0.6 * luck);
  if (shape === 'twig') return here.path >= 0.5 ? 0 : smooth(0.2, 0.7, here.leaves);
  // Leaves: fewer on a path, which is swept and walked.
  return smooth(0.03, 0.62, here.leaves) * (here.path >= 0.5 ? 0.35 : 1);
}

/** The things of a kind strewn over a land, as shapes drawn at many places. */
export function strewOf(land: Land, shape: StrewKind['shape'], options: { density: number; size: number; seed: number; far: number; reach: number; most: number; around?: readonly [number, number]; colors: readonly string[]; sunk?: number; shade?: number }): ContextValue {
  const { density, size, seed, far, reach, most, colors, sunk = 0, shade = 0 } = options, [x0, z0, width, depth] = land.rect;
  const middle = options.around ?? [x0 + width / 2, z0 + depth / 2], planted = reach > 0 ? Math.min(width * depth, Math.PI * reach * reach) : width * depth;
  const shapes = shape === 'twig' ? 3 : 4, make = shape === 'stone' ? stone : shape === 'twig' ? twig : leaf;
  const sorts = colors.flatMap((color, c) => Array.from({ length: shapes }, (_, shape) => ({ places: [] as number[], mesh: make(rgb(color), seed + c * 53 + shape * 17) })));
  if (!(density > 0)) return { kind: 'merge', geometries: [] } as unknown as ContextValue;
  // One may lie in each square of a grid, moved about in it (a land too large to look over square by square is
  // given larger squares). Each that does lie is kept with the chance it drew, so that if there are more than
  // `most` the ones kept are those that drew lowest, from all over the land and not from one end of it.
  const cell = Math.max(1 / Math.sqrt(density), Math.sqrt(planted / 4_000_000)), columns = Math.ceil(width / cell), rows = Math.ceil(depth / cell);
  const found: { drew: number; sort: number; place: number[]; under: number[] }[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const x = x0 + (i + chance(i, j, seed + 1)) * cell, z = z0 + (j + chance(i, j, seed + 2)) * cell;
    if (x > x0 + width || z > z0 + depth || (reach > 0 && Math.hypot(x - middle[0], z - middle[1]) > reach)) continue;
    const here = landAt(land, x, z);
    if (chance(i, j, seed + 3) >= lies(shape, here, chance(Math.floor(x / 1.3), Math.floor(z / 1.3), seed + 4))) continue;
    const big = chance(i, j, seed + 5), turn = chance(i, j, seed + 6) * Math.PI * 2;
    // Stones are of every size, most of them small; leaves and twigs are nearer one size. A leaf lies tipped, on
    // whatever is under it; a stone and a twig lie as they fell.
    const own = shape === 'stone' ? size * (0.55 + 1.5 * big ** 3) : size * (0.7 + 0.6 * big);
    const tip = shape === 'leaf' ? (chance(i, j, seed + 7) - 0.5) * 0.9 : shape === 'twig' ? (chance(i, j, seed + 7) - 0.5) * 0.12 : (chance(i, j, seed + 7) - 0.5) * 0.5;
    const lift = shape === 'leaf' ? 0.006 + 0.03 * chance(i, j, seed + 8) * (1 - here.earth) * (here.path >= 0.5 ? 0 : 1) : 0.002;
    // A stone is in the ground: some stand nearly clear of it and of some only the top shows. (Its shape is made
    // a part sunk already; the rest is in how low it is set down.) The deeper it is, the less of it there is to
    // keep the sky off the ground, and the smaller its shade.
    const deep = shape === 'stone' ? Math.min(0.85, sunk * (0.5 + chance(i, j, seed + 11))) : 0, down = shape === 'stone' ? own * stoneFlat * (deep - stoneSunk) : 0;
    const stands = shape === 'stone' ? Math.sqrt(Math.max(0.1, 1 - deep)) : 1;
    found.push({
      drew: chance(i, j, seed + 10), sort: Math.floor(chance(i, j, seed + 9) * sorts.length), place: laid(x, here.height + lift - down, z, turn, tip, own),
      // Its shade lies flat at the ground, turned as it is.
      under: laid(x, here.height + 0.004, z, turn, 0, own * stands),
    });
  }
  const lain: number[] = [];
  if (found.length > most) {
    const drawn = found.map(one => one.drew).sort((a, b) => a - b), highest = drawn[most - 1];
    let kept = 0;
    for (const one of found) if (one.drew <= highest && kept < most) { sorts[one.sort].places.push(...one.place); lain.push(...one.under); kept++; }
  } else for (const one of found) { sorts[one.sort].places.push(...one.place); lain.push(...one.under); }
  const drawn = (matrices: number[], mesh: Mesh) => ({ kind: 'instances', matrices, cell: 8, levels: [{ distance: 0, geometry: mesh }, { distance: far, geometry: null }] });
  return {
    kind: 'merge',
    geometries: [
      // What has shade under it casts no shadow of its own. A stone is smaller than one square of a shadow drawn
      // over a whole scene: its shadow there is that whole square, on the ground and on the stone itself, and from
      // a few strides off the stone is a black dot.
      ...sorts.filter(sort => sort.places.length).map(sort => drawn(sort.places, shade > 0 && shades[shape].length ? { ...sort.mesh, castShadow: false } : sort.mesh)),
      // The shade under them all, last: one shape, at every place one lies.
      ...(shade > 0 && shades[shape].length && lain.length ? [drawn(lain, shadeUnder(shades[shape], shade))] : []),
    ],
  } as unknown as ContextValue;
}

/** The node: `strew`, small things lying on a ground's land. */
export function strewNodeTypes(kinds: Readonly<Record<string, StrewKind>> = strewKinds): ExtensionNodeType[] {
  const numbers = Object.keys(strewDefaults) as (keyof typeof strewDefaults)[];
  return [{
    type: 'c3d::strew', inputs: [{ name: 'land', type: 'object' as const }], outputs: [{ name: 'geometry', type: 'object' as const }],
    props: [{ name: 'kind', type: 'string' as const, default: 'stones' }, ...numbers.map(name => ({ name, type: 'number' as const, default: strewDefaults[name] })),
      { name: 'around', type: 'object' as const }, { name: 'colors', type: 'object' as const }],
    evaluate: ({ path, props, inputs }) => {
      const invalid = (message: string): never => fail('invalid-strew', `${path}: ${message}`);
      const { kind = 'stones', around, colors } = props as Record<string, unknown>;
      if (typeof kind !== 'string' || !Object.hasOwn(kinds, kind)) return invalid('kind must be one of ' + Object.keys(kinds).join(', '));
      const read = { ...strewDefaults, ...props } as Record<string, unknown>, known = kinds[kind];
      for (const name of numbers) if (typeof read[name] !== 'number' || !Number.isFinite(read[name])) return invalid(`${name} must be a number`);
      const density = read.density === -1 ? known.density : read.density as number, size = read.size === -1 ? known.size : read.size as number;
      if (!(density >= 0 && density <= 2000)) return invalid('density must be a number from 0 to 2000');
      if (!(size > 0 && size <= 2)) return invalid('size must be a number above 0, to 2');
      if (!((read.far as number) > 0) || !((read.reach as number) >= 0)) return invalid('far must be above 0, and reach cannot be negative');
      if (!Number.isInteger(read.most) || !((read.most as number) >= 1 && (read.most as number) <= 400000)) return invalid('most must be a whole number from 1 to 400000');
      const sunk = read.sunk === -1 ? known.sunk ?? 0.42 : read.sunk as number;
      const shade = read.shade === -1 ? known.shade ?? (known.shape === 'stone' ? 0.38 : known.shape === 'twig' ? 0.4 : 0) : read.shade as number;
      if (!(sunk >= 0 && sunk <= 1) || !(shade >= 0 && shade <= 1)) return invalid('sunk and shade are from 0 to 1');
      if (around !== undefined && (!Array.isArray(around) || (around.length !== 2 && around.length !== 3) || !around.every(Number.isFinite))) return invalid('around must be a place: [x, z] or [x, y, z]');
      if (colors !== undefined && (!Array.isArray(colors) || !colors.length || !colors.every(one => typeof one === 'string' && /^#[0-9a-fA-F]{6}$/.test(one)))) return invalid('colors must be a list of colours such as "#8d8a84"');
      if (!isLand(inputs.land)) return invalid('land must be what a ground hands on: connect a ground\'s `land` output');
      return {
        geometry: strewOf(inputs.land, known.shape, {
          density, size, seed: read.seed as number, far: read.far as number, reach: read.reach as number, most: read.most as number, colors: (colors as string[] | undefined) ?? known.colors, sunk, shade,
          ...(around !== undefined && { around: [(around as number[])[0], (around as number[])[(around as number[]).length - 1]] as const }),
        }),
      };
    },
  }];
}
