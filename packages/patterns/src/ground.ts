import { type ContextValue, type ContextValues, type ExtensionNodeType, fail, type GroundMark, groundMarks, isRecord } from '@constructive-3d/core';

import { isReliefGrid, reliefAt, type ReliefGrid } from './relief.js';

/**
 * Ground that answers to what stands on it.
 *
 * A lawn drawn by itself is a green sheet, and a tree and a path set down on it are things on a sheet. On real
 * ground each leaves its trace. Under a tree the grass is in shade: deeper green at the edge of the crown, thin
 * further in, and bare among the roots; and the tree's leaves lie under it. Along a path the ground is trodden to
 * earth in a strip of no fixed width, the grass beside that is yellowed, stones from the path lie out in it, and
 * the path's own edge wanders. Where feet cut a corner there is a worn place with no edge at all.
 *
 * The things say what they do (`marks`, left with their geometry: see `GroundMark` in the core). `ground` is handed
 * them, works out from the marks how much of each effect there is at every place on it (fields: shade, litter,
 * roots, wear, a path's surface, its spill), and from the fields what the ground is there: its cover (grass), bare
 * earth, the path's surface or fallen leaves, and how well the cover grows. That is written into one image the
 * size of the whole ground, and the renderer chooses between the kinds grain by grain where they meet.
 *
 * The ground need not be a plane. Given a `relief` (a grid of heights) it lies on it, and what is on it shapes it
 * in turn: a path is trodden smooth and a little below the grass beside it, a worn place is a shallow hollow, and
 * the earth is heaped a little about a tree's foot. What the ground worked out is handed on as `land` (its fields
 * as the image, and its heights), for whatever grows or lies on it to read: grass, stones, fallen leaves.
 */
export const groundDefaults = { kind: 'grass', width: 40, depth: 40, seed: 0, resolution: 128, bare: 'earth', litter: 'litter', path: 'granite', response: 1, uneven: -1, cell: 0.5, sink: 0.04 } as const;
/** How unevenly a cover grows of itself, where `uneven` is left as it comes: grass does, and nothing laid or dead. */
export const groundUneven: Readonly<Record<string, number>> = { grass: 0.75 };

/** What a ground hands on to whatever grows or lies on it: where it is, what it is at every place, and how high. */
export interface Land {
  /** `[x, z, width, depth]`: the ground, in its own space. */
  readonly rect: readonly [number, number, number, number];
  /** What the ground is at every place: red earth, green path, blue fallen leaves, alpha how well the cover grows. */
  readonly mask: { readonly width: number; readonly height: number; readonly pixels: readonly number[] };
  /** Its heights, where it is not a plane. */
  readonly grid?: ReliefGrid;
}

/** Whether a value is what a ground hands on. */
export function isLand(value: unknown): value is Land {
  const land = value as Land;
  return isRecord(land) && Array.isArray(land.rect) && land.rect.length === 4 && land.rect.every(Number.isFinite) && isRecord(land.mask)
    && Array.isArray(land.mask.pixels) && land.mask.pixels.length === land.mask.width * land.mask.height * 4 && (land.grid === undefined || isReliefGrid(land.grid));
}

/** What a land is at a place, each from 0 to 1 (`grows`: a half is as it is), and its height there. Off the land it is plain cover at level. */
export function landAt(land: Land, x: number, z: number): { earth: number; path: number; leaves: number; grows: number; height: number; on: boolean } {
  const [x0, z0, width, depth] = land.rect, { mask } = land, u = (x - x0) / width, v = (z - z0) / depth;
  if (u < 0 || u > 1 || v < 0 || v > 1) return { earth: 0, path: 0, leaves: 0, grows: 0.5, height: 0, on: false };
  const at = (Math.min(mask.height - 1, Math.floor(v * mask.height)) * mask.width + Math.min(mask.width - 1, Math.floor(u * mask.width))) * 4;
  return { earth: mask.pixels[at] / 255, path: mask.pixels[at + 1] / 255, leaves: mask.pixels[at + 2] / 255, grows: mask.pixels[at + 3] / 255, height: land.grid ? reliefAt(land.grid, x, z) : 0, on: true };
}

/** The fields a ground knows, and so the names a mark can use. */
export const groundFields = ['shade', 'litter', 'roots', 'wear', 'surface', 'spill'] as const;
type Field = typeof groundFields[number];

type Image = { width: number; height: number; pixels: number[]; repeat?: boolean };
type Made = (path: string, props: Record<string, unknown>) => ContextValues;

/** Chance that is the same for the same place: noise from 0 to 1, at one size. */
function noise(seed: number): (x: number, y: number) => number {
  const hash = (i: number, j: number): number => { const s = Math.sin(i * 127.1 + j * 311.7 + seed * 74.7 + 0.5) * 43758.5453; return s - Math.floor(s); };
  return (x, y) => {
    const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
    return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
  };
}
/** The same at three sizes, each half the last: 0 to 1, about a half. */
function drifts(seed: number): (x: number, y: number) => number {
  const one = noise(seed), two = noise(seed + 17), three = noise(seed + 43);
  return (x, y) => one(x, y) * 0.55 + two(x * 2.1 + 3.1, y * 2.1 + 1.7) * 0.3 + three(x * 4.3 + 7.9, y * 4.3 + 5.3) * 0.15;
}

const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * How much of each effect there is over a ground `width` by `depth` about its middle, on a grid `across` by `down`:
 * every mark drawn into the field it names. Where two marks of a field overlap there is more of it, never more than all.
 */
export function groundFieldsOf(marks: readonly GroundMark[], width: number, depth: number, across: number, down: number): Record<Field, Float32Array> {
  const fields = Object.fromEntries(groundFields.map(name => [name, new Float32Array(across * down)])) as Record<Field, Float32Array>;
  const perX = across / width, perZ = down / depth;
  for (const mark of marks) {
    const field = fields[mark.field as Field];
    if (!field) continue;
    const { radius } = mark, strength = mark.strength ?? 1, soft = mark.soft ?? 0.5, full = radius * (1 - soft);
    const line = mark.line ?? [mark.at!, mark.at!];
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const [x, z] of line) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const i0 = Math.max(0, Math.floor((x0 - radius + width / 2) * perX)), i1 = Math.min(across - 1, Math.ceil((x1 + radius + width / 2) * perX));
    const j0 = Math.max(0, Math.floor((z0 - radius + depth / 2) * perZ)), j1 = Math.min(down - 1, Math.ceil((z1 + radius + depth / 2) * perZ));
    for (let j = j0; j <= j1; j++) {
      const z = (j + 0.5) / perZ - depth / 2;
      for (let i = i0; i <= i1; i++) {
        const x = (i + 0.5) / perX - width / 2;
        let near = Infinity;
        for (let k = 0; k + 1 < line.length; k++) {
          const [ax, az] = line[k], [bx, bz] = line[k + 1], dx = bx - ax, dz = bz - az, long = dx * dx + dz * dz;
          const t = long > 0 ? Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / long)) : 0;
          near = Math.min(near, Math.hypot(x - ax - dx * t, z - az - dz * t));
        }
        if (near >= radius) continue;
        const here = strength * (1 - smooth(full, radius, near)), at = j * across + i;
        field[at] = 1 - (1 - field[at]) * (1 - here);
      }
    }
  }
  return fields;
}

/**
 * What the ground is at every place, from the fields: an image of four numbers. Red is how much of it is bare
 * earth, green the surface of a path, blue fallen leaves; a half is where one kind gives way to another. The
 * fourth is how well the cover grows: a half as it is, less where it is trodden or starved, more in damp shade.
 */
export function groundAnswer(fields: Record<Field, Float32Array>, width: number, depth: number, across: number, down: number, seed: number, response = 1, uneven = 0): Image {
  const pixels = new Array<number>(across * down * 4);
  // Nothing on real ground has an even edge: every threshold is moved about by chance at the size of a stride and
  // at the size of a hand. (The renderer adds the grain finer than that.)
  const stride = drifts(seed + 1), hand = drifts(seed + 2), patch = drifts(seed + 3), fall = drifts(seed + 4), length = drifts(seed + 5), breadth = drifts(seed + 6);
  // No cover grows evenly of itself, either. The soil under it is deep and damp in one place and thin and dry in
  // another, some tens of strides across; within that it does well or badly in patches a few strides across; and
  // within those, turf by turf. Each is laid over the last, so no place is quite like the next and none is alone
  // in what it is. (The places are read a little aside, by chance some strides across, so no patch is round.)
  const soil = drifts(seed + 7), health = drifts(seed + 8), turf = drifts(seed + 9), aside = drifts(seed + 10), astray = drifts(seed + 11);
  const byte = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 255);
  for (let j = 0; j < down; j++) {
    const z = (j + 0.5) / down * depth - depth / 2;
    for (let i = 0; i < across; i++) {
      const x = (i + 0.5) / across * width - width / 2, at = j * across + i;
      const shade = fields.shade[at] * response, litter = fields.litter[at] * response, roots = fields.roots[at] * response, wear = fields.wear[at] * response;
      // A path is not walked evenly along its length. For some strides its verge is trodden wide, for the next the
      // grass stands right up to it; and it is a little broader in one place than in another.
      const worn = Math.min(1.2, Math.max(0, (length(x / 6.5 + 3.3, z / 6.5 + 8.8) - 0.3) * 3.2));
      const surface = fields.surface[at], spill = Math.min(1, fields.spill[at] * response * worn);
      const a = stride(x / 1.7, z / 1.7), b = hand(x / 0.42, z / 0.42), c = patch(x / 3.1 + 9.2, z / 3.1 + 4.4), d = fall(x / 1.1 + 2.7, z / 1.1 + 8.1);
      // A path's surface: all of it inside, and its edge wandering across the strip where the mark fades.
      const band = 4 * surface * (1 - surface);
      let path = Math.min(1, Math.max(0, (surface + (a - 0.5) * 1.1 * band + (b - 0.5) * 0.35 * band + (breadth(x / 9 + 1.9, z / 9 + 6.1) - 0.5) * 0.9 * band - 0.5) * 2.6 + 0.5));
      // Its stones lie out in the grass beside it: never enough to cover it, enough for one here and there.
      const beside = spill * (1 - path);
      path = Math.max(path, beside * (0.24 + 0.24 * b));
      // Bare earth: the verge trodden beside a path, in lengths; a worn place; among the roots; in the deepest shade.
      const verge = beside * (0.25 + 0.95 * a) * (0.7 + 0.6 * c);
      const hollow = wear * (0.38 + 0.9 * a) * (0.75 + 0.5 * b);
      const starved = smooth(0.3, 0.95, shade) * (0.18 + 0.85 * c) * (0.8 + 0.4 * b);
      const rooted = roots * (0.65 + 0.6 * b);
      const bare = Math.max(verge, hollow, starved, rooted);
      // Leaves lie in drifts, thick in one place and none in the next.
      // (And far wider than they lie thick: below a half only a leaf here and there shows, which the renderer picks.)
      const thick = litter * (0.4 + 1.05 * d) * (0.8 + 0.4 * b);
      const leaves = thick < 0.5 ? thick : 0.5 + (thick - 0.5) * 0.7;
      // The cover: deeper green in shade, thin and yellow where it is trodden and beside the path.
      const wx = x + (aside(x / 13 + 4.1, z / 13 + 7.7) - 0.5) * 9, wz = z + (astray(x / 13 + 8.3, z / 13 + 2.9) - 0.5) * 9;
      const natural = uneven * ((soil(wx / 26 + 5.3, wz / 26 + 1.1) - 0.5) * 0.62 + (health(wx / 6.1 + 2.2, wz / 6.1 + 9.4) - 0.5) * 0.5 + (turf(x / 1.3 + 6.6, z / 1.3 + 3.8) - 0.5) * 0.22);
      const vigour = 0.5 + 0.4 * shade - 0.85 * wear * (0.6 + 0.8 * a) - 0.7 * beside * (0.5 + a) + (c - 0.5) * 0.14 + natural;
      pixels[at * 4] = byte(bare);
      pixels[at * 4 + 1] = byte(path);
      pixels[at * 4 + 2] = byte(leaves);
      pixels[at * 4 + 3] = byte(vigour);
    }
  }
  return { width: across, height: down, pixels };
}

/** Points given in a scene: each `[x, z]` or `[x, y, z]`, or a point with a `position`. */
function places(value: unknown, invalid: (message: string) => never): [number, number][] {
  const list = isRecord(value) ? value.points ?? value.samples : value;
  if (!Array.isArray(list) || !list.length) return invalid('points must be a list of places: [x, z] or [x, y, z] each');
  return list.map((one, index) => {
    const at = isRecord(one) ? one.position : one;
    if (!Array.isArray(at) || (at.length !== 2 && at.length !== 3) || !at.every(Number.isFinite)) return invalid(`point ${index} must be [x, z] or [x, y, z]`);
    return [at[0], at[at.length - 1]] as [number, number];
  });
}

/** The marks a value holds, as a thing that can be handed on: a geometry of no meshes. */
const marked = (marks: GroundMark[]): ContextValues => ({ geometry: { kind: 'merge', geometries: [], marks } as unknown as ContextValue, marks: marks as unknown as ContextValue });

/**
 * A cover laid on a relief: a mesh of squares `cell` across over the cover's rectangle, each corner at the relief's
 * height there, with the cover's own image laid as it was. With `shaped`, the ground is shaped by what is on it:
 * under a path it is the relief smoothed over a few strides and sunk by `sink`, so a path is level across and a
 * little below its verges; a worn place is hollowed by half that; and about a tree's foot it is heaped a little.
 * Gives the mesh, and the heights it ended with as a grid for whatever stands on it.
 */
function lie(cover: Record<string, unknown>, relief: ReliefGrid, width: number, depth: number, cell: number,
  shaped?: { fields: Record<Field, Float32Array>; across: number; down: number; sink: number }): { geometry: Record<string, unknown>; grid: ReliefGrid } {
  // No finer than the ground can carry: a quarter of a million squares at most.
  const step = Math.max(cell, Math.sqrt(width * depth / 250000)), columns = Math.max(2, Math.round(width / step) + 1), rows = Math.max(2, Math.round(depth / step) + 1);
  const heights = new Array<number>(columns * rows), xs = Array.from({ length: columns }, (_, i) => -width / 2 + width * i / (columns - 1)), zs = Array.from({ length: rows }, (_, j) => -depth / 2 + depth * j / (rows - 1));
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) heights[j * columns + i] = reliefAt(relief, xs[i], zs[j]);
  if (shaped) {
    // The relief smoothed: each height the mean of those within a stride and a half, taken twice over (which is
    // nearly a bell's weighting), along and then across.
    const reach = Math.max(1, Math.round(1.5 / (width / (columns - 1)))), reachZ = Math.max(1, Math.round(1.5 / (depth / (rows - 1))));
    let even = Float64Array.from(heights);
    for (let pass = 0; pass < 2; pass++) {
      const along = new Float64Array(even.length);
      for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
        let sum = 0, count = 0;
        for (let k = Math.max(0, i - reach); k <= Math.min(columns - 1, i + reach); k++) { sum += even[j * columns + k]; count++; }
        along[j * columns + i] = sum / count;
      }
      even = new Float64Array(even.length);
      for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
        let sum = 0, count = 0;
        for (let k = Math.max(0, j - reachZ); k <= Math.min(rows - 1, j + reachZ); k++) { sum += along[k * columns + i]; count++; }
        even[j * columns + i] = sum / count;
      }
    }
    const { fields, across, down, sink } = shaped;
    for (let j = 0; j < rows; j++) {
      const row = Math.min(down - 1, Math.floor(j / (rows - 1) * down));
      for (let i = 0; i < columns; i++) {
        const at = j * columns + i, field = row * across + Math.min(across - 1, Math.floor(i / (columns - 1) * across));
        const path = smooth(0.15, 0.85, fields.surface[field]);
        heights[at] += (even[at] - sink - heights[at]) * path - sink * 0.5 * fields.wear[field] * (1 - path) + sink * 1.2 * fields.roots[field];
      }
    }
  }
  for (let k = 0; k < heights.length; k++) heights[k] = Math.round(heights[k] * 1e4) / 1e4;
  // The image is laid as on the flat piece: so many tiles across the width, from the near left corner.
  const flat = cover.uvs as number[], tiles = flat[2] / width;
  const positions = new Array<number>(columns * rows * 3), normals = new Array<number>(columns * rows * 3), uvs = new Array<number>(columns * rows * 2), indices: number[] = [];
  const dx = width / (columns - 1), dz = depth / (rows - 1);
  for (let j = 0; j < rows; j++) for (let i = 0; i < columns; i++) {
    const at = j * columns + i, here = heights[at];
    positions[at * 3] = xs[i]; positions[at * 3 + 1] = here; positions[at * 3 + 2] = zs[j];
    const slopeX = (heights[j * columns + Math.min(columns - 1, i + 1)] - heights[j * columns + Math.max(0, i - 1)]) / ((Math.min(columns - 1, i + 1) - Math.max(0, i - 1)) * dx);
    const slopeZ = (heights[Math.min(rows - 1, j + 1) * columns + i] - heights[Math.max(0, j - 1) * columns + i]) / ((Math.min(rows - 1, j + 1) - Math.max(0, j - 1)) * dz);
    const long = Math.hypot(slopeX, 1, slopeZ);
    normals[at * 3] = -slopeX / long; normals[at * 3 + 1] = 1 / long; normals[at * 3 + 2] = -slopeZ / long;
    uvs[at * 2] = (xs[i] + width / 2) * tiles; uvs[at * 2 + 1] = (depth / 2 - zs[j]) * tiles;
  }
  for (let j = 0; j + 1 < rows; j++) for (let i = 0; i + 1 < columns; i++) {
    const a = j * columns + i, b = a + 1, c = a + columns, d = c + 1;
    indices.push(a, c, d, a, d, b);
  }
  const grid: ReliefGrid = Object.freeze({ extent: Object.freeze([-width / 2, -depth / 2, width / 2, depth / 2] as const), columns, rows, heights: Object.freeze(heights) });
  return { geometry: { ...cover, positions, normals, uvs, indices, colors: new Array<number>(columns * rows * 3).fill(1) }, grid };
}

/**
 * The nodes: `ground`, the land; `path`, a path over it, which is drawn by the ground it crosses and not by
 * itself; and `groundMark`, any other effect at a place or along a line (a worn corner, a drift of leaves).
 */
export function groundNodeTypes(kinds: Readonly<Record<string, unknown>>, made: Made): ExtensionNodeType[] {
  const object = (name: string) => ({ name, type: 'object' as const });
  return [{
    type: 'c3d::ground', inputs: ['on', 'paths', 'marks', 'relief'].map(object), outputs: ['geometry', 'mask', 'land', 'grid'].map(object),
    props: [
      { name: 'kind', type: 'string', default: groundDefaults.kind }, { name: 'params', type: 'object' }, { name: 'colors', type: 'object' },
      { name: 'width', type: 'number', default: groundDefaults.width }, { name: 'depth', type: 'number', default: groundDefaults.depth },
      { name: 'seed', type: 'number', default: groundDefaults.seed }, { name: 'resolution', type: 'number', default: groundDefaults.resolution },
      { name: 'bare', type: 'string', default: groundDefaults.bare }, { name: 'litter', type: 'string', default: groundDefaults.litter },
      { name: 'path', type: 'string', default: groundDefaults.path }, { name: 'response', type: 'number', default: groundDefaults.response },
      { name: 'uneven', type: 'number', default: groundDefaults.uneven },
      { name: 'cell', type: 'number', default: groundDefaults.cell }, { name: 'sink', type: 'number', default: groundDefaults.sink },
    ],
    evaluate: ({ path, props, inputs }) => {
      const invalid = (message: string): never => fail('invalid-ground', `${path}: ${message}`);
      const { kind, params, colors, width, depth, seed, resolution, bare, litter, response, uneven: asked, cell, sink } = { ...groundDefaults, ...props } as Record<string, unknown>;
      if (typeof width !== 'number' || typeof depth !== 'number' || !(width > 0 && depth > 0)) return invalid('width and depth must be numbers above 0');
      if (typeof seed !== 'number' || !Number.isFinite(seed)) return invalid('seed must be a number');
      if (typeof response !== 'number' || !(response >= 0 && response <= 1)) return invalid('response must be a number from 0 to 1');
      if (typeof asked !== 'number' || !(asked === -1 || (asked >= 0 && asked <= 1))) return invalid('uneven must be a number from 0 to 1');
      const uneven = asked === -1 ? groundUneven[kind as string] ?? 0 : asked;
      if (typeof cell !== 'number' || !(cell >= 0.05)) return invalid('cell must be a number, 0.05 or more');
      if (typeof sink !== 'number' || !(sink >= 0 && sink <= 1)) return invalid('sink must be a number from 0 to 1');
      const relief = inputs.relief as unknown;
      if (relief !== undefined && relief !== null && !isReliefGrid(relief)) return invalid('relief must be a grid of heights: extent, columns, rows and heights');
      const named = (name: string, value: unknown): string => (typeof value === 'string' && Object.hasOwn(kinds, value) ? value : invalid(`${name} must be one of ${Object.keys(kinds).join(', ')}`));
      const piece = (which: string, more: Record<string, unknown>): Record<string, unknown> =>
        made(path, { kind: which, width, depth, seed, resolution, lie: 'flat', ...more }).geometry as unknown as Record<string, unknown>;
      const cover = piece(named('kind', kind), { ...(params !== undefined && { params }), ...(colors !== undefined && { colors }) });
      const marks = [inputs.on, inputs.paths, inputs.marks].flatMap(groundMarks).filter(mark => (groundFields as readonly string[]).includes(mark.field));
      const rect = [-width / 2, -depth / 2, width, depth] as const, plain = { width: 1, height: 1, pixels: [0, 0, 0, 128] };
      // Flat ground is a grid too, for whatever is stood on it by its heights: four corners at the level.
      const level = { extent: [-width / 2, -depth / 2, width / 2, depth / 2], columns: 2, rows: 2, heights: [0, 0, 0, 0] };
      // Land with nothing on it, and a cover that grows evenly, is its cover and no more: lying on its relief, where it has one.
      if ((!marks.length || response === 0) && uneven === 0) {
        const lain = relief ? lie(cover, relief as ReliefGrid, width, depth, cell) : undefined;
        return { geometry: (lain?.geometry ?? cover) as unknown as ContextValue, mask: plain, land: { rect, mask: plain, ...(lain && { grid: lain.grid }) } as unknown as ContextValue, grid: (lain?.grid ?? level) as unknown as ContextValue };
      }
      // The image of what the ground is: a hand's width to the pixel on a small ground, never more than 1024 across.
      const fine = Math.max(0.08, Math.max(width, depth) / 1024), across = Math.max(2, Math.round(width / fine)), down = Math.max(2, Math.round(depth / fine));
      const fields = groundFieldsOf(marks, width, depth, across, down);
      const mask = groundAnswer(fields, width, depth, across, down, seed, response, uneven);
      // A path is of what its mark says; with none said, of the ground's own choice.
      const surfaced = marks.find(mark => mark.field === 'surface' && mark.kind !== undefined)?.kind ?? (props.path as string | undefined) ?? groundDefaults.path;
      const layer = (which: string, more: Record<string, unknown>) => {
        const one = piece(which, more), uvs = one.uvs as number[];
        return { image: one.image, normalImage: one.normalImage, size: width / uvs[2], roughness: 0.92 };
      };
      const layers = [
        // (Earth that is trodden is dry and pale, not the dark soil of a wood.)
        layer(named('bare', bare), bare === 'earth' ? { params: { leaves: 0.03 }, colors: { soil: '#4d3f31', loam: '#77644c' } } : {}),
        layer(named('path', surfaced), {}),
        layer(named('litter', litter), {}),
      ];
      // On a relief the ground is shaped by what is on it, as well as coloured.
      const lain = relief ? lie(cover, relief as ReliefGrid, width, depth, cell, { fields, across, down, sink: sink * response }) : undefined;
      const geometry = { ...(lain?.geometry ?? cover), blend: { mask, rect, layers } };
      return {
        geometry: geometry as unknown as ContextValue, mask: mask as unknown as ContextValue,
        land: { rect, mask, ...(lain && { grid: lain.grid }) } as unknown as ContextValue, grid: (lain?.grid ?? level) as unknown as ContextValue,
      };
    },
  }, {
    type: 'c3d::path', inputs: [object('points')], outputs: ['geometry', 'marks'].map(object),
    props: [
      { name: 'points', type: 'object' }, { name: 'width', type: 'number', default: 1.6 }, { name: 'kind', type: 'string', default: groundDefaults.path },
      { name: 'edge', type: 'number', default: 0.5 }, { name: 'verge', type: 'number', default: 1 },
    ],
    evaluate: ({ path, props, inputs }) => {
      const invalid = (message: string): never => fail('invalid-path', `${path}: ${message}`);
      const { width = 1.6, kind = groundDefaults.path, edge = 0.5, verge = 1 } = props as Record<string, unknown>;
      if (typeof width !== 'number' || !(width > 0)) return invalid('width must be a number above 0');
      if (typeof edge !== 'number' || !(edge >= 0 && edge <= width)) return invalid('edge must be a number from 0 to the width');
      if (typeof verge !== 'number' || !(verge >= 0)) return invalid('verge must be a number, 0 or more');
      if (typeof kind !== 'string' || !Object.hasOwn(kinds, kind)) return invalid('kind must be one of ' + Object.keys(kinds).join(', '));
      const line = places(inputs.points ?? props.points, invalid);
      if (line.length < 2) return invalid('a path needs two points or more');
      // Its surface is whole to within half its edge of its side and gone half an edge beyond: the side is in the
      // middle of that strip, where the ground lets it wander.
      const reach = width / 2 + edge / 2;
      const marks: GroundMark[] = [{ field: 'surface', line, radius: reach, soft: Math.min(1, edge / reach), kind }];
      if (verge > 0) marks.push({ field: 'spill', line, radius: reach + verge, soft: Math.min(1, (verge + edge * 0.5) / (reach + verge)) });
      return marked(marks);
    },
  }, {
    type: 'c3d::groundMark', inputs: [object('points')], outputs: ['geometry', 'marks'].map(object),
    props: [
      { name: 'field', type: 'string', default: 'wear' }, { name: 'points', type: 'object' }, { name: 'radius', type: 'number', default: 1 },
      { name: 'strength', type: 'number', default: 1 }, { name: 'soft', type: 'number', default: 0.6 },
    ],
    evaluate: ({ path, props, inputs }) => {
      const invalid = (message: string): never => fail('invalid-ground-mark', `${path}: ${message}`);
      const { field = 'wear', radius = 1, strength = 1, soft = 0.6 } = props as Record<string, unknown>;
      if (typeof field !== 'string' || !(groundFields as readonly string[]).includes(field)) return invalid('field must be one of ' + groundFields.join(', '));
      if (typeof radius !== 'number' || !(radius > 0)) return invalid('radius must be a number above 0');
      if (typeof strength !== 'number' || !(strength >= 0 && strength <= 1)) return invalid('strength must be a number from 0 to 1');
      if (typeof soft !== 'number' || !(soft >= 0 && soft <= 1)) return invalid('soft must be a number from 0 to 1');
      const line = places(inputs.points ?? props.points, invalid);
      // One place is a round mark; several are a line it follows.
      return marked([line.length === 1 ? { field, at: line[0], radius, strength, soft } : { field, line, radius, strength, soft }]);
    },
  }];
}
