import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';

import { gradientNoise, isLand, type Land, landAt, patterns, reliefAt, type ReliefGrid, reliefGrid, scatterPoints, strewKinds } from '../dist/index.js';

const contexts = patterns();
function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const build = (text: string) => value(evaluateFrame(value(compileScene({ path: 'r.c3d', text }, { contexts })), 0)).contexts.geo;
const refused = (text: string): string => {
  const made = evaluateFrame(value(compileScene({ path: 'r.c3d', text }, { contexts })), 0);
  return 'diagnostics' in made ? made.diagnostics[0].message : 'built';
};
const output = (text: string, path: string, name: string) => build(text).find(node => node.path === path)!.outputs[name] as unknown;
type Mesh = { positions: number[]; normals: number[]; uvs: number[]; indices: number[]; colors: number[]; blend?: unknown };
type Instances = { kind: string; matrices: number[]; cell: number; levels: { distance: number; geometry: null | { positions: number[]; indices: number[]; colors: number[]; normals: number[]; shade?: boolean } }[] };

test('gradient noise is smooth, about zero, and the same for the same place', () => {
  const noise = gradientNoise(4);
  let sum = 0, most = 0;
  for (let i = 0; i < 4000; i++) { const n = noise(i * 0.137 + 0.21, i * 0.071 + 3.3); sum += n; most = Math.max(most, Math.abs(n)); }
  expect(Math.abs(sum / 4000)).toBeLessThan(0.03);
  expect(most).toBeGreaterThan(0.4);
  expect(most).toBeLessThan(0.75);
  // It is zero at every whole place, and near a place it is near what it is there.
  expect(noise(3, 7)).toBeCloseTo(0, 12);
  expect(Math.abs(noise(2.501, 6.3) - noise(2.5, 6.3))).toBeLessThan(0.004);
  expect(noise(2.5, 6.3)).toBe(gradientNoise(4)(2.5, 6.3));
  expect(noise(2.5, 6.3)).not.toBe(gradientNoise(5)(2.5, 6.3));
});

test('a relief is ground of three sizes of wave, each as high as it is told to be', () => {
  const grid = reliefGrid({ width: 60, depth: 80, cell: 0.5 });
  expect([grid.columns, grid.rows, grid.heights.length]).toEqual([121, 161, 121 * 161]);
  expect(grid.extent).toEqual([-30, -40, 30, 40]);
  const span = (one: ReliefGrid): number => Math.max(...one.heights) - Math.min(...one.heights);
  // The lie of the land: under a metre and a half from its lowest to its highest, and more than a hand.
  expect(span(grid)).toBeGreaterThan(0.25);
  expect(span(grid)).toBeLessThan(1.5);
  // Each size alone is as high as its number, and nothing is left when all three are nought.
  expect(span(reliefGrid({ width: 60, depth: 80, rise: 0, roll: 0, rough: 0 }))).toBe(0);
  const swell = span(reliefGrid({ width: 60, depth: 80, rise: 0, rough: 0 })), foot = span(reliefGrid({ width: 60, depth: 80, rise: 0, roll: 0 }));
  expect(swell).toBeGreaterThan(0.08);
  expect(swell).toBeLessThan(0.2);
  expect(foot).toBeLessThan(0.05);
  // No step from one sample to the next is a cliff: the steepest of the long waves is a gentle slope.
  const long = reliefGrid({ width: 60, depth: 80, roll: 0, rough: 0 });
  let steepest = 0;
  for (let j = 0; j < long.rows; j++) for (let i = 1; i < long.columns; i++) steepest = Math.max(steepest, Math.abs(long.heights[j * long.columns + i] - long.heights[j * long.columns + i - 1]) / 0.5);
  expect(steepest).toBeLessThan(0.12);
  // The same again is the same; another seed is other ground. A height between samples is between them.
  expect(reliefGrid({ width: 60, depth: 80 }).heights).toEqual(grid.heights);
  expect(reliefGrid({ width: 60, depth: 80, seed: 2 }).heights).not.toEqual(grid.heights);
  expect(reliefAt(grid, -30, -40)).toBe(grid.heights[0]);
  expect(reliefAt(grid, -29.75, -40)).toBeCloseTo((grid.heights[0] + grid.heights[1]) / 2, 9);
  expect(reliefAt(grid, -500, -500)).toBe(grid.heights[0]);
});

test('a relief can rise to hills a long way off, and is the same ground near by with them or without', () => {
  const country = { seed: 3, hills: 55, beyond: 170, ridge: 520 };
  // Near by there are no hills: what is built stands on the ground it stood on.
  const near = reliefGrid({ width: 60, depth: 60, ...country });
  expect(near.heights).toEqual(reliefGrid({ width: 60, depth: 60, seed: 3 }).heights);
  // Wide and coarse, it is the same ground under the fine one, and rises beyond it: nothing of the hills within
  // `beyond`, land tens of metres high far out, as high as `hills` at its highest, and gaps between the hills.
  const wide = reliefGrid({ width: 2400, depth: 2400, cell: 8, ...country });
  expect(reliefAt(wide, 16, -24)).toBeCloseTo(reliefAt(near, 16, -24), 9);
  let within = 0, most = 0, low = 0;
  const far: number[] = [];
  for (let row = 0; row < wide.rows; row++) for (let column = 0; column < wide.columns; column++) {
    const height = wide.heights[row * wide.columns + column], out = Math.hypot(-1200 + 8 * column, -1200 + 8 * row);
    most = Math.max(most, height);
    if (out < 170) within = Math.max(within, Math.abs(height));
    if (out > 600) { far.push(height); if (height < 1) low++; }
  }
  expect(within).toBeLessThan(0.75);
  expect(most).toBeGreaterThan(40);
  expect(most).toBeLessThan(55 * 1.25);
  far.sort((a, b) => a - b);
  expect(far[far.length >> 1]).toBeGreaterThan(10);
  expect(low).toBeGreaterThan(0);
  // No cliff in it: the steepest step is a hillside, and nothing is steeper than one in one.
  let steepest = 0;
  for (let row = 0; row < wide.rows; row++) for (let column = 1; column < wide.columns; column++) steepest = Math.max(steepest, Math.abs(wide.heights[row * wide.columns + column] - wide.heights[row * wide.columns + column - 1]) / 8);
  expect(steepest).toBeLessThan(1);
  const codes = (text: string) => { const compiled = compileScene({ path: 'r.c3d', text }, { contexts: patterns() }); const result = 'diagnostics' in compiled ? compiled : evaluateFrame(compiled.value, 0); return 'diagnostics' in result ? result.diagnostics!.map(one => one.code) : []; };
  expect(codes('add /geo/r relief\nset hills -1')).toEqual(['invalid-relief']);
  expect(codes('add /geo/r relief\nset hills 20\nset ridge 0')).toEqual(['invalid-relief']);
  expect(codes('add /geo/r relief\nset hills 20')).toEqual([]);
});

test('the far hills can be a range: long ridges that join, with low land between them', () => {
  const country = { width: 12000, depth: 12000, cell: 60, rise: 0, roll: 0, rough: 0, hills: 300, beyond: 600, ridge: 3000, seed: 5 };
  const rounded = reliefGrid(country), range = reliefGrid({ ...country, ranges: 1 });
  const far = (grid: typeof range) => grid.heights.filter((_, at) => Math.hypot(-6000 + 60 * (at % grid.columns), -6000 + 60 * Math.floor(at / grid.columns)) > 1800).sort((a, b) => a - b);
  const hills = far(rounded), ridges = far(range);
  // As high as hills at its highest, but most of it far lower than rounded hills are: land lies low between ridges.
  expect(ridges.at(-1)!).toBeGreaterThan(200);
  expect(ridges.at(-1)!).toBeLessThan(300 * 1.25);
  expect(ridges[ridges.length >> 1]).toBeLessThan(0.75 * hills[hills.length >> 1]);
  expect(ridges[Math.floor(ridges.length / 10)]).toBeLessThan(25);
  expect(Math.min(...range.heights)).toBeGreaterThanOrEqual(0);
  // The high ground is long and narrow: for its area it has far more edge than rounded hills have, and there is
  // far less of it that is nearly as high as the highest.
  const shape = (grid: typeof range) => {
    let area = 0, edge = 0, high = 0;
    for (let row = 1; row < grid.rows - 1; row++) for (let column = 1; column < grid.columns - 1; column++) {
      const at = row * grid.columns + column, over = (place: number): boolean => grid.heights[place] > 150;
      if (grid.heights[at] > 225) high++;
      if (!over(at)) continue;
      area++;
      if (!over(at - 1) || !over(at + 1) || !over(at - grid.columns) || !over(at + grid.columns)) edge++;
    }
    return { narrow: edge / area, high };
  };
  expect(shape(range).narrow).toBeGreaterThan(1.4 * shape(rounded).narrow);
  expect(shape(range).high).toBeGreaterThan(50);
  expect(shape(range).high).toBeLessThan(0.5 * shape(rounded).high);
  // A ridge leans: its steepest fall is far steeper than its slopes are on the whole, and still no cliff.
  const falls: number[] = [];
  for (let row = 0; row < range.rows; row++) for (let column = 1; column < range.columns; column++) { const at = row * range.columns + column; if (range.heights[at] > 100) falls.push(Math.abs(range.heights[at] - range.heights[at - 1]) / 60); }
  falls.sort((a, b) => a - b);
  expect(falls.at(-1)!).toBeGreaterThan(3 * falls[falls.length >> 1]);
  expect(falls.at(-1)!).toBeLessThan(1.5);
  // Part of the way, it is part of each. Near by the ground is the same ground. The same numbers, the same range.
  const half = reliefGrid({ ...country, ranges: 0.5 });
  expect(half.heights[40 * half.columns + 30]).toBeCloseTo((rounded.heights[40 * half.columns + 30] + range.heights[40 * half.columns + 30]) / 2, 3);
  expect(reliefGrid({ width: 60, depth: 60, seed: 5, hills: 300, beyond: 600, ridge: 3000, ranges: 1 }).heights).toEqual(reliefGrid({ width: 60, depth: 60, seed: 5 }).heights);
  expect(reliefGrid({ ...country, ranges: 1 }).heights).toEqual(range.heights);
  const codes = (text: string) => { const compiled = compileScene({ path: 'r.c3d', text }, { contexts: patterns() }); const result = 'diagnostics' in compiled ? compiled : evaluateFrame(compiled.value, 0); return 'diagnostics' in result ? result.diagnostics.map(diagnostic => diagnostic.code) : []; };
  expect(codes('add /geo/r relief\nset hills 20\nset ranges 1.5')).toEqual(['invalid-relief']);
  expect(codes('add /geo/r relief\nset hills 20\nset ranges 1')).toEqual([]);
});

test('rain cuts the far hills into valleys that run down their slopes, and leaves the ground near by alone', () => {
  const country = { width: 9000, depth: 9000, cell: 60, rise: 0, roll: 0, rough: 0, hills: 300, beyond: 600, ridge: 3000, ranges: 1, seed: 5 };
  const dry = reliefGrid(country), worn = reliefGrid({ ...country, erosion: 1 }), { columns, rows } = dry;
  // Soil is taken from the slopes and left lower down: more is cut than is filled, tens of metres at the deepest, and
  // hardly any of it is lost. No ground goes below the level of the plain.
  let cut = 0, filled = 0, deepest = 0, near = 0;
  for (let at = 0; at < dry.heights.length; at++) {
    const change = worn.heights[at] - dry.heights[at], out = Math.hypot(-4500 + 60 * (at % columns), -4500 + 60 * Math.floor(at / columns));
    if (out <= 600) near = Math.max(near, Math.abs(change));
    if (change < 0) cut -= change; else filled += change;
    deepest = Math.min(deepest, change);
  }
  expect(near).toBe(0);
  expect(deepest).toBeLessThan(-20);
  expect(deepest).toBeGreaterThan(-200);
  expect(cut).toBeGreaterThan(filled);
  expect(filled).toBeGreaterThan(0.3 * cut);
  expect(Math.min(...worn.heights)).toBeGreaterThanOrEqual(0);
  // The slopes are rougher for it: along a line across the hills the ground bends more from each place to the next.
  const bends = (grid: typeof dry) => {
    let sum = 0;
    for (let row = 0; row < rows; row++) for (let column = 1; column < columns - 1; column++) {
      const at = row * columns + column;
      if (dry.heights[at] > 60) sum += Math.abs(grid.heights[at - 1] + grid.heights[at + 1] - 2 * grid.heights[at]);
    }
    return sum;
  };
  expect(bends(worn)).toBeGreaterThan(1.05 * bends(dry));
  // Less rain, less cut; none, none. The same numbers, the same valleys.
  const light = reliefGrid({ ...country, erosion: 0.25 });
  let lightly = 0;
  for (let at = 0; at < dry.heights.length; at++) lightly += Math.max(0, dry.heights[at] - light.heights[at]);
  expect(lightly).toBeGreaterThan(0);
  expect(lightly).toBeLessThan(0.6 * cut);
  expect(reliefGrid({ ...country, erosion: 0 }).heights).toEqual(dry.heights);
  expect(reliefGrid({ ...country, erosion: 1 }).heights).toEqual(worn.heights);
  // Level ground has nothing for rain to cut.
  expect(reliefGrid({ width: 60, depth: 60, seed: 5, erosion: 1 }).heights).toEqual(reliefGrid({ width: 60, depth: 60, seed: 5 }).heights);
  const codes = (text: string) => { const compiled = compileScene({ path: 'r.c3d', text }, { contexts: patterns() }); const result = 'diagnostics' in compiled ? compiled : evaluateFrame(compiled.value, 0); return 'diagnostics' in result ? result.diagnostics.map(diagnostic => diagnostic.code) : []; };
  expect(codes('add /geo/r relief\nset hills 20\nset erosion -0.1')).toEqual(['invalid-relief']);
  expect(codes('add /geo/r relief\nset width 600\nset depth 600\nset cell 20\nset hills 20\nset beyond 60\nset ridge 200\nset ranges 1\nset erosion 0.5')).toEqual([]);
});

test('scatter gives places for things to stand: gathered in groups, none too near another, on the ground', () => {
  const asked = { count: 200, width: 600, depth: 600, seed: 2, group: 120, apart: 4, clear: 50 };
  const nearest = (points: number[][]) => points.map(point => Math.min(...points.filter(other => other !== point).map(other => Math.hypot(point[0] - other[0], point[2] - other[2]))));
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const spread = scatterPoints({ ...asked, gather: 0 }), grouped = scatterPoints({ ...asked, gather: 1 });
  for (const points of [spread, grouped]) {
    expect(points).toHaveLength(200);
    expect(points.every(point => Math.abs(point[0]) <= 300 && Math.abs(point[2]) <= 300 && point[1] === 0)).toBe(true);
    // None in the middle, where the scene itself is, and no two closer than they are let.
    expect(Math.min(...points.map(point => Math.hypot(point[0], point[2])))).toBeGreaterThanOrEqual(50);
    expect(Math.min(...nearest(points))).toBeGreaterThanOrEqual(4);
  }
  // Gathered, each has a neighbour nearer than it would have by chance.
  expect(mean(nearest(grouped))).toBeLessThan(mean(nearest(spread)) * 0.9);
  // The same numbers give the same places, and another seed others.
  expect(scatterPoints({ ...asked, gather: 1 })).toEqual(grouped);
  expect(scatterPoints({ ...asked, gather: 1, seed: 3 })).not.toEqual(grouped);
  // Places too close to all fit are as many as do: it gives up, and does not hang.
  expect(scatterPoints({ count: 500, width: 20, depth: 20, apart: 5 }).length).toBeLessThan(40);
  // Given a relief, each stands at the ground's height there. As a node, its points are what a stand takes.
  const hills = reliefGrid({ width: 600, depth: 600, cell: 4, rise: 6 });
  const stood = scatterPoints({ ...asked, gather: 1 }, hills);
  expect(stood.map(point => [point[0], point[2]])).toEqual(grouped.map(point => [point[0], point[2]]));
  expect(stood.every(point => Math.abs(point[1] - reliefAt(hills, point[0], point[2])) < 1e-3)).toBe(true);
  expect(Math.max(...stood.map(point => Math.abs(point[1])))).toBeGreaterThan(1);
  const run = (text: string) => { const compiled = compileScene({ path: 's.c3d', text }, { contexts: patterns() }); return 'diagnostics' in compiled ? compiled : evaluateFrame(compiled.value, 0); };
  const made = run('add /geo/r relief\nset width 600\nset depth 600\nset cell 4\nset rise 6\nadd /geo/s scatter\nset count 200\nset width 600\nset depth 600\nset seed 2\nset group 120\nset apart 4\nset clear 50\nset gather 1\nconnect /geo/r/grid /geo/s/relief');
  if ('diagnostics' in made) throw new Error(JSON.stringify(made.diagnostics));
  expect(made.value.contexts.geo.find(entry => entry.path === '/geo/s')!.outputs.points).toEqual(stood);
  for (const refused of ['set count 2001', 'set count 1.5', 'set gather 2', 'set apart -1', 'set width 0']) {
    const failed = run('add /geo/s scatter\n' + refused);
    expect('diagnostics' in failed ? failed.diagnostics!.map(one => one.code) : []).toEqual(['invalid-scatter']);
  }
});

const scene = [
  'add /geo/hills relief', 'set width 40', 'set depth 40', 'set seed 3',
  'add /geo/walk path', 'set points [[0, 0, 30], [0, 0, -30]]', 'set width 3',
  'add /geo/fall groundMark', 'set field litter', 'set points [[10, 0, 8]]', 'set radius 5',
  'add /geo/land ground', 'set resolution 16', 'set width 40', 'set depth 40',
  'connect /geo/walk/geometry /geo/land/paths', 'connect /geo/fall/geometry /geo/land/marks', 'connect /geo/hills/grid /geo/land/relief',
].join('\n');

test('a ground lies on its relief, a path on it is trodden level and low, and it hands on what it is', () => {
  const hills = output(scene, '/geo/hills', 'grid') as ReliefGrid, land = output(scene, '/geo/land', 'land') as Land;
  const mesh = output(scene, '/geo/land', 'geometry') as Mesh, grid = output(scene, '/geo/land', 'grid') as ReliefGrid;
  // A corner every half metre, each at the relief's height where no path is, with the image laid as on flat ground.
  expect([grid.columns, grid.rows]).toEqual([81, 81]);
  expect(mesh.positions).toHaveLength(81 * 81 * 3);
  expect(mesh.indices).toHaveLength(80 * 80 * 6);
  expect(mesh.blend).toBeDefined();
  const corner = (i: number, j: number): number[] => mesh.positions.slice((j * 81 + i) * 3, (j * 81 + i) * 3 + 3);
  expect(corner(70, 10)).toEqual([15, reliefAt(hills, 15, -15), -15]);
  expect(mesh.uvs.slice(0, 2)[0]).toBe(0);
  expect(mesh.uvs[(80 * 81 + 80) * 2 + 1]).toBeCloseTo(0, 9);
  expect(mesh.uvs[1]).toBeCloseTo(mesh.uvs[80 * 2], 9);
  for (let k = 0; k < mesh.normals.length; k += 3) {
    expect(Math.hypot(mesh.normals[k], mesh.normals[k + 1], mesh.normals[k + 2])).toBeCloseTo(1, 6);
    expect(mesh.normals[k + 1]).toBeGreaterThan(0.9);
  }
  // Across the path the ground is nearly level, though the relief under it is not; and it is below what it was.
  let rough = 0, trodden = 0, sunk = 0;
  for (let j = 5; j < 76; j++) {
    rough += Math.abs(reliefAt(hills, 0.5, -20 + j * 0.5) - reliefAt(hills, -0.5, -20 + j * 0.5));
    trodden += Math.abs(corner(41, j)[1] - corner(39, j)[1]);
    sunk += reliefAt(hills, 0, -20 + j * 0.5) - corner(40, j)[1];
  }
  expect(trodden).toBeLessThan(rough * 0.6);
  expect(sunk / 71).toBeGreaterThan(0.025);
  expect(sunk / 71).toBeLessThan(0.06);
  // What it hands on: where it is, what it is, how high.
  expect(isLand(land)).toBe(true);
  expect(land.rect).toEqual([-20, -20, 40, 40]);
  expect(land.grid).toEqual(grid);
  const onPath = landAt(land, 0, 3), onLawn = landAt(land, -14, -12), inLeaves = landAt(land, 10, 8);
  expect(onPath.path).toBe(1);
  expect(onPath.height).toBeCloseTo(corner(40, 46)[1], 9);
  expect([onLawn.path, onLawn.earth, onLawn.leaves]).toEqual([0, 0, 0]);
  expect(inLeaves.leaves).toBeGreaterThan(0.2);
  expect(landAt(land, 400, 0)).toEqual({ earth: 0, path: 0, leaves: 0, grows: 0.5, height: 0, on: false });
  // Flat ground hands on its fields with no heights; ground with nothing on it, its heights with plain fields.
  const flat = output(scene.replace('connect /geo/hills/grid /geo/land/relief', ''), '/geo/land', 'land') as Land;
  expect(flat.grid).toBeUndefined();
  expect(landAt(flat, 0, 3).path).toBe(1);
  const bare = 'add /geo/hills relief\nadd /geo/land ground\nset uneven 0\nconnect /geo/hills/grid /geo/land/relief';
  expect((output(bare, '/geo/land', 'geometry') as Mesh).blend).toBeUndefined();
  expect((output(bare, '/geo/land', 'geometry') as Mesh).positions).toHaveLength(81 * 81 * 3);
  expect(landAt(output(bare, '/geo/land', 'land') as Land, 3, 3).grows).toBeCloseTo(0.5, 2);
  expect(isLand({ rect: [0, 0, 1, 1] })).toBe(false);
});

test('stones, leaves and twigs lie where the ground says they belong', () => {
  const strewn = (more: string) => output(scene + '\nadd /geo/s strew\n' + more + '\nconnect /geo/land/land /geo/s/land', '/geo/s', 'geometry') as { kind: string; geometries: Instances[] };
  const land = output(scene, '/geo/land', 'land') as Land;
  const all = (sorts: Instances[]): number[][] => sorts.flatMap(one => Array.from({ length: one.matrices.length / 16 }, (_, i) => one.matrices.slice(i * 16, i * 16 + 16)));
  // (The things themselves, and the shade that lies under them.)
  const places = (made: { geometries: Instances[] }): number[][] => all(made.geometries.filter(one => !one.levels[0].geometry!.shade));
  const shades = (made: { geometries: Instances[] }): Instances[] => made.geometries.filter(one => one.levels[0].geometry!.shade);
  const stones = strewn('set kind stones'), leaves = strewn('set kind leaves'), twigs = strewn('set kind twigs');
  // Each sort is one shape drawn at its places, near the eye only.
  for (const sort of [...stones.geometries, ...leaves.geometries, ...twigs.geometries]) {
    expect(sort.kind).toBe('instances');
    expect(sort.levels.map(level => level.distance)).toEqual([0, 24]);
    expect(sort.levels[1].geometry).toBeNull();
    const mesh = sort.levels[0].geometry!;
    expect(mesh.normals).toHaveLength(mesh.positions.length);
    expect(mesh.colors).toHaveLength(mesh.positions.length);
    expect(Math.max(...mesh.indices)).toBe(mesh.positions.length / 3 - 1);
  }
  expect(stones.geometries[0].levels[0].geometry!.indices).toHaveLength(32 * 3);
  // Stones are on the path or within its verge, and none out on the lawn.
  const lying = places(stones), size = (at: number[]): number => Math.hypot(at[0], at[1], at[2]);
  expect(lying.length).toBeGreaterThan(300);
  for (const at of lying) expect(Math.abs(at[12])).toBeLessThan(3.2);
  // They are in the ground, no two as far: by `sunk`, 0.42, each from half of that to half as much again of its
  // height (which is 0.6 of its width, about; its shape is made three tenths sunk, and it is set down by the rest).
  const down = lying.map(at => (landAt(land, at[12], at[14]).height + 0.002 - at[13]) / (size(at) * 0.6) + 0.3);
  expect(Math.min(...down)).toBeGreaterThanOrEqual(0.21 - 1e-6);
  expect(Math.max(...down)).toBeLessThanOrEqual(0.63 + 1e-6);
  expect(Math.max(...down) - Math.min(...down)).toBeGreaterThan(0.35);
  // With none of it every stone stands on the ground; with all of it none is deeper than 0.85 of its height.
  for (const at of places(strewn('set kind stones\nset sunk 0'))) expect(at[13]).toBeCloseTo(landAt(land, at[12], at[14]).height + 0.002 + size(at) * 0.6 * 0.3, 6);
  expect(Math.max(...places(strewn('set kind stones\nset sunk 1')).map(at => (landAt(land, at[12], at[14]).height + 0.002 - at[13]) / (size(at) * 0.6) + 0.3))).toBeCloseTo(0.85, 6);
  // Under them lies their shade: one flat shape, last, at every place a stone lies, at the ground and not tipped,
  // smaller under a stone that is deeper in. Its colours are what the ground is multiplied by: 0.62 at its middle
  // (the kind's `shade` is 0.38), nothing taken at its rim, which is no further out than half as far again as the
  // stone's foot: wider, a stone a few strides off is a dark dot with no stone in it.
  expect(shades(stones)).toHaveLength(1);
  expect(stones.geometries[stones.geometries.length - 1]).toBe(shades(stones)[0]);
  const under = shades(stones)[0].levels[0].geometry!, lain = all(shades(stones));
  expect(under.positions.filter((_, i) => i % 3 === 1).every(y => y === 0)).toBe(true);
  expect(under.colors.slice(0, 3)).toEqual([0.62, 0.62, 0.62]);
  expect(under.colors.slice(-3)).toEqual([1, 1, 1]);
  expect(Math.max(...under.positions.map(Math.abs))).toBeCloseTo(0.78, 6);
  expect(Math.max(...under.indices)).toBe(under.positions.length / 3 - 1);
  expect(lain).toHaveLength(lying.length);
  const where = new Map(lying.map((at, i) => [at[12] + ' ' + at[14], i]));
  for (const at of lain) {
    const stone = lying[where.get(at[12] + ' ' + at[14])!];
    expect(at[13]).toBeCloseTo(landAt(land, at[12], at[14]).height + 0.004, 6);
    expect(Math.hypot(at[4], at[6])).toBe(0);
    expect(at[5]).toBeCloseTo(size(stone) * Math.sqrt(1 - ((landAt(land, at[12], at[14]).height + 0.002 - stone[13]) / (size(stone) * 0.6) + 0.3)), 6);
  }
  // Twigs have theirs, long and narrow; leaves have none; and with `shade 0` nothing has.
  expect(shades(twigs)).toHaveLength(1);
  const long = shades(twigs)[0].levels[0].geometry!;
  expect(Math.max(...long.positions.filter((_, i) => i % 3 === 2))).toBeLessThan(Math.max(...long.positions.filter((_, i) => i % 3 === 0)) / 4);
  expect(long.colors.slice(0, 3)).toEqual([0.6, 0.6, 0.6]);
  expect(shades(leaves)).toHaveLength(0);
  expect(shades(strewn('set kind stones\nset shade 0'))).toHaveLength(0);
  expect(places(strewn('set kind stones\nset shade 0'))).toEqual(lying);
  expect(shades(strewn('set kind stones\nset shade 1'))[0].levels[0].geometry!.colors.slice(0, 3)).toEqual([0, 0, 0]);
  // What has shade under it casts no shadow of its own (a stone's is smaller than a shadow over a scene can hold,
  // and is drawn as a black square); what has none still does.
  const casts = (strew: typeof stones) => strew.geometries.filter(one => !shades(strew).includes(one)).map(one => (one.levels[0].geometry as { castShadow?: boolean }).castShadow);
  expect(new Set(casts(stones))).toEqual(new Set([false]));
  expect(new Set(casts(twigs))).toEqual(new Set([false]));
  expect(new Set(casts(leaves))).toEqual(new Set([undefined]));
  expect(new Set(casts(strewn('set kind stones\nset shade 0')))).toEqual(new Set([undefined]));
  expect(lying.filter(at => Math.abs(at[12]) > 1.6).length).toBeGreaterThan(20);
  // Leaves are where leaves fell, and most twigs where they lie thick. A leaf is larger than a stone.
  const fallen = places(leaves);
  expect(fallen.length).toBeGreaterThan(400);
  for (const at of fallen) expect(Math.hypot(at[12] - 10, at[14] - 8)).toBeLessThan(5.2);
  expect(places(twigs).length).toBeGreaterThan(8);
  expect(places(twigs).length).toBeLessThan(fallen.length / 8);
  const across = (at: number[]): number => Math.hypot(at[0], at[1], at[2]);
  expect(fallen.reduce((sum, at) => sum + across(at), 0) / fallen.length).toBeCloseTo(strewKinds.leaves.size, 2);
  // Their numbers follow `density`; `reach` keeps them to about a place; the same again is the same.
  expect(places(strewn('set kind leaves\nset density 12')).length).toBeLessThan(fallen.length / 2.5);
  for (const at of places(strewn('set kind leaves\nset around [10, 8]\nset reach 2'))) expect(Math.hypot(at[12] - 10, at[14] - 8)).toBeLessThanOrEqual(2);
  expect(places(strewn('set kind leaves\nset most 50')).length).toBe(50);
  expect(strewn('set kind stones')).toEqual(stones);
  expect(places(strewn('set kind stones\nset seed 5'))).not.toEqual(lying);
  expect(strewn('set kind leaves\nset density 0').geometries).toEqual([]);
  expect(refused('add /geo/s strew')).toContain('land must be what a ground hands on');
  expect(refused('add /geo/s strew\nset kind sand')).toContain('kind must be one of stones, leaves, twigs');
  expect(refused(scene + '\nadd /geo/s strew\nset far 0\nconnect /geo/land/land /geo/s/land')).toContain('far must be above 0');
  expect(refused(scene + '\nadd /geo/s strew\nset sunk 2\nconnect /geo/land/land /geo/s/land')).toContain('sunk and shade are from 0 to 1');
  expect(refused(scene + '\nadd /geo/s strew\nset shade -0.5\nconnect /geo/land/land /geo/s/land')).toContain('sunk and shade are from 0 to 1');
  expect(refused(scene + '\nadd /geo/s strew\nset colors ["green"]\nconnect /geo/land/land /geo/s/land')).toContain('colors must be a list of colours');
});

test('what a relief refuses', () => {
  expect(refused('add /geo/hills relief\nset width 0')).toContain('width and depth must be numbers above 0');
  expect(refused('add /geo/hills relief\nset cell 0.01')).toContain('cell must be 0.05 or more');
  expect(refused('add /geo/hills relief\nset rise -1')).toContain('rise, roll and rough cannot be negative');
  expect(refused('add /geo/hills relief\nset long 0')).toContain('long, middle and short must be numbers above 0');
  expect(refused('add /geo/land ground\nset cell 0')).toContain('cell must be a number, 0.05 or more');
  expect(refused('add /geo/land ground\nset sink 3')).toContain('sink must be a number from 0 to 1');
});
