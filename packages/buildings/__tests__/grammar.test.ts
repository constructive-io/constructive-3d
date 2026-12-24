import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';

import { buildingKinds, buildings, skeleton, tidy, triangulate } from '../dist/index.js';

const contexts = buildings();
function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
type Point = { position: number[]; tangent: number[]; up: number[]; normal: number[]; size: number[]; symbol: string; index: number; count: number };
type Mesh = { positions: number[]; indices: number[]; normals: number[]; colors: number[] };
const scene = (rules: string[], ...props: string[]) => ['add /geo/g buildingGrammar', 'set rules ' + JSON.stringify(rules), ...props].join('\n');
const evaluate = (text: string) => evaluateFrame(value(compileScene({ path: 'g.c3d', text }, { contexts })), 0);
const grow = (rules: string[], ...props: string[]) => {
  const outputs = value(evaluate(scene(rules, ...props))).contexts.geo[0].outputs;
  return { points: outputs.points as unknown as Point[], mesh: outputs.geometry as unknown as Mesh };
};
const message = (rules: string[], ...props: string[]) => {
  const result = evaluate(scene(rules, ...props));
  return 'diagnostics' in result ? result.diagnostics[0].message : '';
};
const round = (n: number) => Number(n.toFixed(6)) || 0;
const box = ['set width 10', 'set height 6', 'set depth 4'];

test('a split gives fixed parts their size and shares what is left among the flexible ones', () => {
  const { points } = grow(['Box = split(x) { 1: A | ~1: B | ~3: C | 2: D }'], ...box);
  expect(points.map(point => point.symbol)).toEqual(['A', 'B', 'C', 'D']);
  // 10 wide, 3 fixed, 7 left to share 1 to 3.
  expect(points.map(point => round(point.size[0]))).toEqual([1, 1.75, 5.25, 2]);
  expect(points.map(point => round(point.position[0]))).toEqual([-5, -4, -2.25, 3]);
  expect(points.map(point => [point.index, point.count])).toEqual([[0, 4], [1, 4], [2, 4], [3, 4]]);
  // The other two sizes are untouched, and the pieces are boxes: six faces of two triangles each.
  expect(points[1].size.slice(1)).toEqual([6, 4]);
  expect(grow(['Box = split(x) { 1: A | ~1: B }'], ...box).mesh.indices).toHaveLength(2 * 6 * 2 * 3);
  // Along y and z too.
  expect(grow(['Box = split(y) { ~1: A | ~2: B }'], ...box).points.map(point => round(point.size[1]))).toEqual([2, 4]);
  expect(grow(['Box = split(z) { 1: A | ~1: B }'], ...box).points.map(point => round(point.position[2]))).toEqual([-2, -1]);
  // Fixed parts that do not fit all shrink alike.
  expect(grow(['Box = split(x) { 15: A | 5: B }'], ...box).points.map(point => round(point.size[0]))).toEqual([7.5, 2.5]);
});

test('a repeated part is copied as often as comes nearest its size, and always fills the length', () => {
  const widths = (width: number) => grow(['Box = split(x) { 0.5: Edge | ~2: Bay * | 0.5: Edge }'], `set width ${width}`, 'set height 3', 'set depth 1')
    .points.filter(point => point.symbol === 'Bay').map(point => round(point.size[0]));
  // 9 to fill: round(9 / 2) = 5 copies of 1.8. (4.5 rounds up.)
  expect(widths(10)).toEqual([1.8, 1.8, 1.8, 1.8, 1.8]);
  expect(widths(7)).toEqual([2, 2, 2]);
  // Never none, however narrow.
  expect(widths(1.6)).toEqual([0.6]);
  // Repeated parts that stand together repeat together.
  const rhythm = grow(['Box = split(x) { ~1: A * | ~3: B * }'], 'set width 12', 'set height 3', 'set depth 1').points;
  expect(rhythm.map(point => point.symbol).join('')).toBe('ABABAB');
  expect(rhythm.map(point => round(point.size[0]))).toEqual([1, 3, 1, 3, 1, 3]);
  // A piece knows its place in the row, so a rule can treat the ends or every other one differently.
  const ends = grow(['Box = split(x) { ~2: Bay * }', 'Bay ? index == 0 || index == count - 1 = End', 'Bay ? index % 2 == 1 = Odd', 'Bay = Even'],
    ...box).points.map(point => point.symbol);
  expect(ends).toEqual(['End', 'Odd', 'Even', 'Odd', 'End']);
});

test('comp gives a solid\'s faces, each a flat shape facing out with y up', () => {
  const { points, mesh } = grow(['Box = comp { front: F | back: B | left: L | right: R | top: T | bottom: U }'], ...box);
  const face = (symbol: string) => points.find(point => point.symbol === symbol)!;
  expect(points).toHaveLength(6);
  expect(face('F')).toMatchObject({ position: [-5, 0, 2], normal: [0, 0, 1], size: [10, 6, 0], up: [0, 1, 0] });
  expect(face('B')).toMatchObject({ position: [5, 0, -2], normal: [0, 0, -1], size: [10, 6, 0], tangent: [-1, 0, 0] });
  expect(face('R')).toMatchObject({ position: [5, 0, 2], normal: [1, 0, 0], size: [4, 6, 0] });
  expect(face('L')).toMatchObject({ position: [-5, 0, -2], normal: [-1, 0, 0], size: [4, 6, 0] });
  expect(face('T')).toMatchObject({ position: [-5, 6, 2], normal: [0, 1, 0], size: [10, 4, 0] });
  // On every face, x across y is the way it faces.
  for (const { tangent: [a, b, c], up: [d, e, f], normal } of points) {
    expect([b * f - c * e, c * d - a * f, a * e - b * d].map(round)).toEqual(normal.map(round));
  }
  // Flat pieces are one quad each, with that normal.
  expect(mesh.indices).toHaveLength(6 * 6);
  expect(mesh.normals.slice(0, 3)).toEqual([0, 0, 1]);
  // `side` is every upright face without an entry of its own; a face with no entry is left out.
  expect(grow(['Box = comp { front: F | side: S }'], ...box).points.map(point => point.symbol)).toEqual(['F', 'S', 'S', 'S']);
});

test('a lot is extruded into a mass standing on it, and a face out of or into its wall', () => {
  const lot = grow(['Lot = extrude(7) Mass'], 'set width 8', 'set depth 5').points[0];
  expect(lot).toMatchObject({ position: [-4, 0, -2.5], size: [8, 7, 5], up: [0, 1, 0], normal: [0, 0, 1] });
  expect(grow(['Lot = Lot2'], 'set width 8', 'set depth 5').points[0]).toMatchObject({ size: [8, 5, 0], normal: [0, 1, 0] });
  const out = grow(['Box = comp { front: extrude(0.5) Sill }'], ...box).points[0];
  expect(out).toMatchObject({ position: [-5, 0, 2], size: [10, 6, 0.5] });
  const into = grow(['Box = comp { front: extrude(-0.5) Recess }'], ...box).points[0];
  expect(into).toMatchObject({ position: [-5, 0, 1.5], size: [10, 6, 0.5] });
  expect(message(['Box = extrude(1) A'], ...box)).toContain('extrude needs a flat shape');
});

test('rules read the scope, the node\'s parameters and chance', () => {
  // w, h and d are the shape's own sizes; `floors` comes from params.
  const { points } = grow(['Box = split(y) { ~h / floors: Floor * }', 'Floor ? w > 8 = Wide', 'Floor = Narrow'], ...box, 'set params {"floors": 4}');
  expect(points.map(point => [point.symbol, round(point.size[1])])).toEqual([['Wide', 1.5], ['Wide', 1.5], ['Wide', 1.5], ['Wide', 1.5]]);
  // The node's own width, height and depth can be named too.
  expect(grow(['Box = split(x) { width / 4: A | ~1: B }'], ...box).points[0].size[0]).toBe(2.5);
  // Weights choose between rules, the same way for the same seed.
  const chance = ['Box = split(x) { ~1: Bay * }', 'Bay = Plain : 0.5', 'Bay = Fancy : 0.5'];
  const symbols = (seed: number) => grow(chance, ...box, `set seed ${seed}`).points.map(point => point.symbol).join();
  expect(symbols(3)).toBe(symbols(3));
  expect(new Set([1, 2, 3, 4, 5, 6].map(symbols)).size).toBeGreaterThan(1);
  // Move and size change the scope; brackets put it back; Nil is nothing.
  const moved = grow(['Box = [ move(1, 2, 0) size(2, 2, 1) A ] B Nil'], ...box).points;
  expect(moved[0]).toMatchObject({ symbol: 'A', position: [-4, 2, -2], size: [2, 2, 1] });
  expect(moved[1]).toMatchObject({ symbol: 'B', position: [-5, 0, -2], size: [10, 6, 4] });
  expect(moved).toHaveLength(2);
});

test('pieces are coloured by name', () => {
  const { mesh } = grow(['Box = comp { front: Wall }'], ...box, 'set colors {"Wall": "#ffffff"}');
  expect(mesh.colors.slice(0, 3)).toEqual([1, 1, 1]);
  const plain = grow(['Box = comp { front: Wall | back: Trim }'], ...box).mesh.colors;
  expect(plain.slice(0, 3)).not.toEqual(plain.slice(12, 15));
  expect(message(['Box = A'], ...box, 'set colors {"A": "red"}')).toContain('colors.A must be a colour');
});

test.each([
  [['Box split(x)'], "invalid rule 'Box split(x)'"],
  [['Box = split(q) { 1: A }'], 'split takes x, y or z'],
  [['Box = split(x) { A | B }'], 'a part needs a size and a colon'],
  [['Box = comp { roof: A }'], 'a face is one of'],
  [['Box = split(x) { 1: A '], 'expected }'],
  [['Box = split(x) { wide: A }'], "'wide' is not a parameter"],
  [['Box = Box'], 'rules nest more than 64 deep at Box'],
  [['Box = ] A'], 'unmatched ]'],
  [['Box = A : 2'], 'rule weight must be between 0 and 1'],
])('rejects %j', (rules, text) => {
  expect(message(rules, ...box)).toContain(text);
});

test('the node is installed beside a host\'s own, and the example evaluates', () => {
  expect(compileScene({ path: 'g.c3d', text: scene(['A = B']) })).toHaveProperty('diagnostics');
  expect(() => buildings(contexts)).toThrow('Duplicate node type: c3d::building is already installed');
  const text = readFileSync(resolve(__dirname, '../../../docs/examples/buildings.c3d'), 'utf8');
  const geo = value(evaluateFrame(value(compileScene({ path: 'buildings.c3d', text }, { contexts })), 0)).contexts.geo;
  const made = geo.filter(entry => entry.type === 'c3d::buildingGrammar');
  expect(made).toHaveLength(3);
  // More floors and a wider lot give more windows from the same rules.
  const windows = made.map(entry => (entry.outputs.points as unknown as Point[]).filter(point => point.symbol === 'Window').length);
  expect(windows[0]).toBeLessThan(windows[1]);
  expect(windows[2]).toBeGreaterThan(0);
  // Each has its own roof, so the three stand to different heights.
  const tops = made.map(entry => Math.max(...(entry.outputs.geometry as unknown as Mesh).positions.filter((_, i) => i % 3 === 1)));
  expect(new Set(tops.map(top => top.toFixed(2))).size).toBe(3);
});

const part = (type: string, ...props: string[]) => value(evaluate([`add /geo/p ${type}`, ...props].join('\n'))).contexts.geo[0].outputs.geometry as unknown as Mesh;
const extent = (mesh: Mesh, axis: number) => {
  let low = Infinity, high = -Infinity;
  for (let i = axis; i < mesh.positions.length; i += 3) { low = Math.min(low, mesh.positions[i]); high = Math.max(high, mesh.positions[i]); }
  return [round(low), round(high)];
};

test('a window is an opening set back into the wall, with glass, bars and a surround', () => {
  const plain = part('c3d::window', 'set width 1', 'set height 2', 'set depth 0.2', 'set trim 0', 'set sill 0', 'set glassColor "#0000ff"');
  // It fills its opening and goes back as deep as asked, and nothing stands out of the wall.
  expect(extent(plain, 0)).toEqual([0, 1]);
  expect(extent(plain, 1)).toEqual([0, 2]);
  expect(extent(plain, 2)).toEqual([-0.2, 0]);
  expect(plain.normals.every(Number.isFinite)).toBe(true);
  expect(plain.positions.length).toBe(plain.normals.length);
  expect(plain.positions.length).toBe(plain.colors.length);
  // The glass is at the back, facing out.
  const glassAt = plain.colors.findIndex((c, i) => i % 3 === 2 && c === 1 && plain.colors[i - 2] === 0) - 2;
  expect(plain.positions[glassAt + 2]).toBe(-0.2);
  expect(plain.normals.slice(glassAt, glassAt + 3)).toEqual([0, 0, 1]);
  // Trim, sill and hood stand out of the wall and past the opening; more panes are more bars.
  const dressed = part('c3d::window', 'set width 1', 'set height 2', 'set trim 0.1', 'set sill 0.08', 'set hood 0.2');
  expect(extent(dressed, 2)[1]).toBe(0.2);
  expect(extent(dressed, 0)[0]).toBeLessThan(-0.1);
  // (Under the sill is a board that closes its joint with the wall.)
  expect(extent(dressed, 1)).toEqual([-0.15, 2.19]);
  expect(part('c3d::window', 'set columns 3', 'set rows 4').indices.length).toBeGreaterThan(part('c3d::window', 'set rows 3').indices.length);
  expect(part('c3d::window', 'set columns 3').indices.length).toBeGreaterThan(part('c3d::window').indices.length);
  // An arch keeps the same opening and adds the wall left above it.
  const arched = part('c3d::window', 'set width 1', 'set height 2', 'set arch 1', 'set rows 1', 'set trim 0', 'set sill 0');
  expect(extent(arched, 1)).toEqual([0, 2]);
  expect(arched.indices.length).toBeGreaterThan(part('c3d::window', 'set width 1', 'set height 2', 'set rows 1', 'set trim 0', 'set sill 0').indices.length);
  expect(codes(part, 'c3d::window', 'set arch 2')).toBe('invalid-geometry');
  expect(codes(part, 'c3d::window', 'set glassColor "blue"')).toBe('invalid-geometry');
});

function codes(make: typeof part, type: string, ...props: string[]): string {
  void make;
  const result = evaluate([`add /geo/p ${type}`, ...props].join('\n'));
  return 'diagnostics' in result ? result.diagnostics[0].code : '';
}

test('a door has a leaf, panels, and a light over it when asked', () => {
  const door = part('c3d::door', 'set width 1', 'set height 2.2', 'set trim 0', 'set color "#ff0000"');
  expect(extent(door, 0)).toEqual([0, 1]);
  expect(extent(door, 1)).toEqual([0, 2.2]);
  // The leaf is the full height without a light, and stops short with one.
  const leafTop = (mesh: Mesh) => Math.max(...mesh.positions.filter((_, i) => i % 3 === 1 && mesh.colors[i - 1] === 1 && mesh.colors[i] === 0));
  expect(leafTop(door)).toBeCloseTo(2.2);
  expect(leafTop(part('c3d::door', 'set width 1', 'set height 2.2', 'set transom 0.25', 'set color "#ff0000"'))).toBeCloseTo(1.65);
  expect(part('c3d::door', 'set panels 4').indices.length).toBeGreaterThan(part('c3d::door', 'set panels 1').indices.length);
});

test('roofs over a rectangle: flat, hip, gable, shed and mansard', () => {
  const roof = (kind: string, ...props: string[]) => part('c3d::roof', `set kind ${kind}`, 'set width 8', 'set depth 6', 'set overhang 0', ...props);
  // A hip's ridge is as high as its slope climbs over half the shorter side, and runs along the longer one.
  const hip = roof('hip', 'set pitch 45');
  expect(extent(hip, 2)).toEqual([0, 3]);
  const ridge = hip.positions.map((_, i) => i).filter(i => i % 3 === 2 && Math.abs(hip.positions[i] - 3) < 1e-9).map(i => round(hip.positions[i - 2]));
  expect([Math.min(...ridge), Math.max(...ridge)]).toEqual([3, 5]);
  // A gable's ridge runs the whole length, and can be turned.
  const gable = roof('gable', 'set pitch 45');
  const top = (mesh: Mesh, axis: number) => mesh.positions.map((_, i) => i).filter(i => i % 3 === 2 && Math.abs(mesh.positions[i] - Math.max(...extent(mesh, 2))) < 1e-9)
    .map(i => round(mesh.positions[i - 2 + axis]));
  expect([Math.min(...top(gable, 0)), Math.max(...top(gable, 0))]).toEqual([0, 8]);
  const turned = roof('gable', 'set pitch 45', 'set ridge y');
  expect(extent(turned, 2)).toEqual([0, 4]);
  expect([Math.min(...top(turned, 1)), Math.max(...top(turned, 1))]).toEqual([0, 6]);
  // A shed rises across the depth; a mansard is as high as asked; a flat roof has a low wall round it.
  expect(extent(roof('shed', 'set pitch 45'), 2)).toEqual([0, 6]);
  expect(extent(roof('mansard', 'set rise 2'), 2)).toEqual([0, 2]);
  // A flat roof's low wall, and the fold of its metal cap over it, its lip past the wall all round.
  expect(extent(roof('flat', 'set parapet 0.4'), 2)).toEqual([0, 0.435]);
  // Every sloping face looks up, so the roof is lit from above.
  for (const kind of ['hip', 'gable', 'shed', 'mansard']) {
    const mesh = roof(kind);
    const slopes = mesh.normals.filter((_, i) => i % 3 === 2).filter(z => Math.abs(z) > 1e-6);
    expect(slopes.every(z => z > 0)).toBe(true);
  }
  // An overhang carries the eaves past the walls and below their top.
  const eaves = part('c3d::roof', 'set kind hip', 'set width 8', 'set depth 6', 'set overhang 0.5', 'set pitch 45');
  expect(extent(eaves, 0)).toEqual([-0.5, 8.5]);
  expect(extent(eaves, 2)[0]).toBe(-0.5);
  expect(codes(part, 'c3d::roof', 'set kind dome')).toBe('invalid-geometry');
});

test('a grammar puts parts at its final pieces, made to each piece\'s size', () => {
  const rules = ['Box = comp { front: Front | top: Roof }', 'Front = split(x) { ~1: Wall | 1.2: Hole | ~1: Wall }', 'Hole = split(y) { 1: Wall | 1.5: Window | ~1: Wall }'];
  const plain = grow(rules, ...box);
  const fitted = grow(rules, ...box, 'set parts {"Window": {"type": "c3d::window", "depth": 0.25, "trim": 0, "sill": 0}, "Roof": {"type": "c3d::roof", "kind": "hip", "pitch": 45, "overhang": 0}}');
  // The points are the same; the geometry has a window in place of a panel and a roof in place of a flat top.
  expect(fitted.points).toEqual(plain.points);
  expect(fitted.mesh.indices.length).toBeGreaterThan(plain.mesh.indices.length);
  // The window is set back from the front wall (z 2) and the roof rises over the box (6 high, 4 deep).
  const zs = fitted.mesh.positions.filter((_, i) => i % 3 === 2), ys = fitted.mesh.positions.filter((_, i) => i % 3 === 1);
  expect(zs.some(z => Math.abs(z - 1.75) < 1e-9)).toBe(true);
  expect(round(Math.max(...zs))).toBe(2);
  expect(round(Math.max(...ys))).toBe(8);
  // The window sits in its piece: x from -0.6 to 0.6, y from 1 to 2.5.
  const glass = fitted.mesh.positions.map((_, i) => i).filter(i => i % 3 === 2 && Math.abs(fitted.mesh.positions[i] - 1.75) < 1e-9);
  expect([Math.min(...glass.map(i => fitted.mesh.positions[i - 2])), Math.max(...glass.map(i => fitted.mesh.positions[i - 2]))].map(round)).toEqual([-0.6, 0.6]);
  expect([Math.min(...glass.map(i => fitted.mesh.positions[i - 1])), Math.max(...glass.map(i => fitted.mesh.positions[i - 1]))].map(round)).toEqual([1, 2.5]);
  expect(message(rules, ...box, 'set parts {"Window": {"type": "own::spire"}}')).toContain('parts.Window needs a type');
});

const build = (...props: string[]) => {
  const outputs = value(evaluate(['add /geo/b building', ...props].join('\n'))).contexts.geo[0].outputs;
  return { points: outputs.points as unknown as Point[], mesh: outputs.geometry as unknown as Mesh };
};

test.each(['italianate', 'victorian', 'queenanne', 'edwardian'])('the back of the %s kind is built on: flats with a wing, an enclosed porch, a kitchen built out, or a deck', kind => {
  const backOf = (rear: number, hand = 0.2) => build(`set kind ${kind}`, 'set seed 4', 'set width 8', 'set depth 14', `set params {"rear": ${rear}, "hand": ${hand}}`);
  const named = (points: Point[]) => new Set(points.map(point => point.symbol));
  const wing = named(backOf(0.5).points), porch = named(backOf(1.5).points), kitchen = named(backOf(2.5).points), deck = named(backOf(3.5).points);
  // Each has what the others have not.
  expect(['WingRoof', 'CourtDeck', 'SunWindow', 'StepDeck', 'DeckRight'].map(name => [wing.has(name), porch.has(name), kitchen.has(name), deck.has(name)])).toEqual([
    [true, false, false, false], [true, false, false, false], [false, true, false, false], [false, false, true, false], [false, false, false, true],
  ]);
  expect(named(backOf(3.5, 0.8).points).has('DeckLeft')).toBe(true);
  // Every one has windows and a door at the level of the yard; a porch and a kitchen have a lean-to roof.
  for (const names of [wing, porch, kitchen, deck]) expect(names.has('BackWindow') && names.has('BackDoor')).toBe(true);
  expect([wing, porch, kitchen, deck].map(names => names.has('SunRoof'))).toEqual([false, true, true, false]);
  expect(wing.has('GlazedDoors') && deck.has('GlazedDoors')).toBe(true);
  // What is built on is within the lot: nothing stands behind it but a deck and its steps.
  const behind = (mesh: Mesh) => { let far = Infinity; for (let i = 2; i < mesh.positions.length; i += 3) far = Math.min(far, mesh.positions[i]); return far; };
  expect(behind(backOf(0.5).mesh)).toBeGreaterThan(-14 - 0.6);
  expect(behind(backOf(1.5).mesh)).toBeGreaterThan(-14 - 0.6);
  // The flight from a deck runs along the house's own wall: it does not pass the house's sides by much.
  const across = (mesh: Mesh) => { let most = 0; for (let i = 0; i < mesh.positions.length; i += 3) most = Math.max(most, Math.abs(mesh.positions[i])); return most; };
  expect(across(backOf(3.5).mesh)).toBeLessThan(across(backOf(1.5).mesh) + 1.2);
  // The other hand is the same back turned round.
  expect(backOf(0.5, 0.8).mesh.positions).not.toEqual(backOf(0.5).mesh.positions);
});

test.each(Object.keys(buildingKinds))('the %s kind builds, the same for the same seed and differently for another', kind => {
  const one = build(`set kind ${kind}`, 'set seed 4');
  expect(one.mesh.indices.length).toBeGreaterThan(300);
  expect(one.mesh.indices.length / 3).toBeLessThan(40_000);
  expect(one.mesh.positions.every(Number.isFinite)).toBe(true);
  expect(one.mesh.normals.every(Number.isFinite)).toBe(true);
  expect(Math.max(...one.mesh.indices)).toBeLessThan(one.mesh.positions.length / 3);
  // It stands on the ground.
  expect(round(Math.min(...one.mesh.positions.filter((_, i) => i % 3 === 1)))).toBe(0);
  expect(build(`set kind ${kind}`, 'set seed 4').mesh.positions).toEqual(one.mesh.positions);
  const others = [5, 6, 7].map(seed => JSON.stringify(build(`set kind ${kind}`, `set seed ${seed}`).mesh.positions));
  expect(new Set([JSON.stringify(one.mesh.positions), ...others]).size).toBeGreaterThan(1);
});

test('a building takes its size, floors, numbers and colours from the node when given', () => {
  const height = (mesh: Mesh) => Math.max(...mesh.positions.filter((_, i) => i % 3 === 1));
  const two = build('set kind georgian', 'set floors 1', 'set width 12', 'set depth 10', 'set seed 2');
  const four = build('set kind georgian', 'set floors 3', 'set width 12', 'set depth 10', 'set seed 2');
  expect(height(four.mesh)).toBeGreaterThan(height(two.mesh) + 5);
  expect(extent(two.mesh, 2)[0]).toBeGreaterThanOrEqual(-5.5);
  // Giving one number leaves the others the seed chose: the same widths of bay, so the same count of pieces a floor.
  const windows = (points: Point[]) => points.filter(point => point.symbol === 'Window').length;
  expect(windows(four.points) - windows(two.points)).toBe(2 * 5);
  // A colour of the node replaces the palette's, in the walls and in the parts that name it.
  const red = build('set kind georgian', 'set seed 2', 'set colors {"Brick": "#ff0000"}').mesh.colors;
  expect(red.some((c, i) => i % 3 === 0 && c === 1 && red[i + 1] === 0 && red[i + 2] === 0)).toBe(true);
  // A definition changes a named kind, or is a whole one.
  const tall = build('set definition {"kind": "modern", "floors": 4, "params": {"storey": 4}}', 'set seed 1');
  expect(height(tall.mesh)).toBeGreaterThan(18);
  const own = build('set definition {"width": 4, "depth": 4, "floors": 2, "rules": ["Lot = extrude(floors * 3) Box"], "palettes": [{"Box": "#00ff00"}]}');
  expect(own.points).toHaveLength(1);
  expect(own.points[0].size).toEqual([4, 6, 4]);
  expect(own.mesh.colors.slice(0, 3)).toEqual([0, 1, 0]);
  const bad = evaluate('add /geo/b building\nset kind castle');
  expect('diagnostics' in bad && bad.diagnostics[0].message).toContain('kind must be one of italianate, victorian, queenanne, edwardian, georgian, modern, contemporary, warehouse, tower');
});

test('the painted houses example evaluates', () => {
  const text = readFileSync(resolve(__dirname, '../../../docs/examples/painted-houses.c3d'), 'utf8');
  const geo = value(evaluateFrame(value(compileScene({ path: 'painted-houses.c3d', text }, { contexts })), 0)).contexts.geo;
  const houses = geo.filter(entry => entry.type === 'c3d::building');
  expect(houses).toHaveLength(13);
  // Every house has glass, and the row is not more than a browser draws without thought.
  expect(houses.every(house => (house.outputs.glass as unknown as Mesh).indices.length > 0)).toBe(true);
  expect(houses.reduce((sum, house) => sum + (house.outputs.geometry as unknown as Mesh).indices.length / 3, 0)).toBeLessThan(255_000);
});

test('the lots example evaluates', () => {
  const text = readFileSync(resolve(__dirname, '../../../docs/examples/lots.c3d'), 'utf8');
  const geo = value(evaluateFrame(value(compileScene({ path: 'lots.c3d', text }, { contexts })), 0)).contexts.geo;
  // Four kinds on lots that are not rectangles, and the five roofs over two outlines.
  expect(geo.filter(entry => entry.type === 'c3d::building')).toHaveLength(4);
  const roofed = geo.filter(entry => entry.type === 'c3d::buildingGrammar');
  expect(roofed).toHaveLength(10);
  expect(roofed.every(entry => (entry.outputs.geometry as unknown as Mesh).indices.length > 0)).toBe(true);
});

test('the street example evaluates', () => {
  const text = readFileSync(resolve(__dirname, '../../../docs/examples/street.c3d'), 'utf8');
  const geo = value(evaluateFrame(value(compileScene({ path: 'street.c3d', text }, { contexts })), 0)).contexts.geo;
  expect(geo.filter(entry => entry.type === 'c3d::building')).toHaveLength(11);
});

test('siding keeps its boards in line whatever height a piece starts at', () => {
  const lines = (offset: number) => {
    const mesh = part('c3d::siding', 'set width 2', 'set height 1', 'set board 0.2', `set offset ${offset}`, 'set color "#ff0000"');
    // The lower edge of every red board, as a height above the ground.
    const ys = mesh.positions.filter((_, i) => i % 3 === 1 && mesh.colors[i - 1] === 1 && mesh.colors[i] === 0);
    return [...new Set(ys.map(y => round(y + offset)))].sort((a, b) => a - b);
  };
  const whole = (y: number) => Math.abs((y + 0.0132) / 0.2 - Math.round((y + 0.0132) / 0.2)) < 1e-6 || Math.abs(y / 0.2 - Math.round(y / 0.2)) < 1e-6;
  // Away from the cut ends of the piece, every edge is a whole number of boards up, or the line of shade under one.
  for (const offset of [0, 0.07, 3.33]) expect(lines(offset).slice(1, -1).every(whole)).toBe(true);
  const mesh = part('c3d::siding', 'set width 2', 'set height 1', 'set board 0.2');
  expect(extent(mesh, 1)).toEqual([0, 1]);
  // Each board's foot stands out over the head of the one below: a board, the shade along its head, and the underside of its foot.
  expect(extent(mesh, 2)).toEqual([0, 0.012]);
  expect(mesh.indices).toHaveLength((5 * 2 + 4) * 6);
  expect(extent(part('c3d::siding', 'set width 2', 'set height 1', 'set board 0.2', 'set lip 0'), 2)).toEqual([0, 0]);
  expect(extent(part('c3d::siding', 'set width 2', 'set height 1', 'set board 0.2', 'set bond 0.2'), 2)).toEqual([0, 0]);
  // A very tall wall gets taller boards, never more than 400 of them.
  expect(part('c3d::siding', 'set height 100', 'set board 0.02').indices.length).toBeLessThanOrEqual(400 * 18);
});

test('detail: panels drops the parts and mass is one box of the same size', () => {
  const full = build('set kind contemporary', 'set seed 1'), panels = build('set kind contemporary', 'set seed 1', 'set detail panels');
  const mass = build('set kind contemporary', 'set seed 1', 'set detail mass');
  expect(panels.mesh.indices.length).toBeLessThan(full.mesh.indices.length / 4);
  expect(mass.mesh.indices).toHaveLength(36);
  // The same pieces at every level, so anything placed at them stays put.
  expect(panels.points).toEqual(full.points);
  expect(mass.points).toEqual(full.points);
  // The box is as tall as the walls and as wide as the lot with everything that stands out of it.
  expect(extent(mass.mesh, 1)[0]).toBe(0);
  expect(extent(mass.mesh, 0)).toEqual(extent(panels.mesh, 0));
  expect(extent(mass.mesh, 2)).toEqual(extent(panels.mesh, 2));
  // A window without its part is a panel the colour of its glass.
  const glass = build('set kind georgian', 'set seed 2', 'set detail panels', 'set definition {"kind": "georgian", "parts": {"Window": {"type": "c3d::window", "glassColor": "#0000ff"}}}').mesh.colors;
  expect(glass.some((c, i) => i % 3 === 2 && c === 1 && glass[i - 1] === 0 && glass[i - 2] === 0)).toBe(true);
  const bad = evaluate('add /geo/b building\nset detail tiny');
  expect('diagnostics' in bad && bad.diagnostics[0].message).toContain('detail must be full, panels, mass, auto or lod');
});

test('bay makes an angled bay on a face: a front standing out, a slanted face each side, and caps', () => {
  const rules = ['Box = comp { front: Face }', 'Face = bay(1, 1) { front: F | left: L | right: R | top: T | bottom: U }'];
  const { points, mesh } = grow(rules, ...box);
  const face = (symbol: string) => points.find(point => point.symbol === symbol)!;
  // The front is narrower by the two cut corners and stands 1 out from the wall (z 2).
  expect(face('F')).toMatchObject({ position: [-4, 0, 3], size: [8, 6, 0], normal: [0, 0, 1] });
  // The sides run from the wall to the front at 45 degrees and face half out, half sideways.
  const half = Math.SQRT1_2;
  expect(face('L').position).toEqual([-5, 0, 2]);
  expect(face('L').size.map(round)).toEqual([round(Math.SQRT2), 6, 0]);
  expect(face('L').normal.map(round)).toEqual([-half, 0, half].map(round));
  expect(face('R').normal.map(round)).toEqual([half, 0, half].map(round));
  expect(face('R').position).toEqual([4, 0, 3]);
  // Each cap is one four-cornered face: 2 triangles. With three flat faces that is 10 triangles in all.
  expect(mesh.indices).toHaveLength(10 * 3);
  expect(face('T').normal).toEqual([0, 1, 0]);
  expect(face('U').normal.map(round)).toEqual([0, -1, 0]);
  // Faces of a bay are cut like any other, so one rule can serve the front and the sides.
  const cut = grow(['Box = comp { front: Face }', 'Face = bay(1, 1) { front: Side | side: Side }', 'Side = split(y) { ~1: A | 1: B }'], ...box).points;
  expect(cut.map(point => point.symbol).join('')).toBe('ABABAB');
  // With no cut the bay is square.
  expect(grow(['Box = comp { front: Face }', 'Face = bay(1, 0) { left: L }'], ...box).points[0].normal.map(round)).toEqual([-1, 0, 0]);
  expect(message(['Box = bay(1, 1) { front: F }'], ...box)).toContain('bay needs a flat face');
});

test('glass comes out as a mesh of its own', () => {
  const outputs = value(evaluate('add /geo/p window\nset glassColor "#0000ff"')).contexts.geo[0].outputs;
  const glass = outputs.glass as unknown as Mesh, rest = outputs.geometry as unknown as Mesh;
  // Two sashes, a pane each: four corners apiece, all blue, the upper sash's a sash's thickness in front of the
  // lower's. None of the blue is left in the frame's mesh's triangles.
  expect(glass.positions).toHaveLength(24);
  expect(glass.indices).toHaveLength(12);
  expect(round(glass.positions[14] - glass.positions[2])).toBe(0.04);
  expect(glass.colors.slice(0, 3)).toEqual([0, 0, 1]);
  expect(rest.indices.some(index => rest.colors[index * 3 + 2] === 1 && rest.colors[index * 3] === 0)).toBe(false);
  // A building gathers the glass of all its windows, and pieces named in `glass`.
  const house = value(evaluate('add /geo/b building\nset kind georgian\nset seed 2')).contexts.geo[0].outputs;
  const windows = (house.points as unknown as Point[]).filter(point => point.symbol === 'Window').length;
  expect((house.glass as unknown as Mesh).indices.length).toBeGreaterThanOrEqual(windows * 6);
  const named = value(evaluate(scene(['Box = comp { front: Pane | back: Wall }'], ...box, 'set glass ["Pane"]'))).contexts.geo[0].outputs;
  expect((named.glass as unknown as Mesh).indices).toHaveLength(6);
  expect((named.geometry as unknown as Mesh).indices).toHaveLength(6);
});

test.each([
  ['c3d::cornice', ['set width 4', 'set height 1', 'set out 0.4'], [0, 4], [0, 1], [0, 0.448]],
  ['c3d::wallPanel', ['set width 1', 'set height 0.7'], [0, 1], [0, 0.7], [0, 0.035]],
  // A post stands at the foot of each side wall, a little wider than the wall.
  ['c3d::stairs', ['set width 1.6', 'set height 1.8', 'set tread 0.3', 'set landing 1'], [-0.08, 1.68], [0, 2.6], [0, 4.28]],
  ['c3d::portico', ['set width 2', 'set height 3', 'set out 1', 'set pediment 0'], [-0.14, 2.14], [0, 3], [0, 1.14]],
])('%s fills the space it is given', (type, props, x, y, z) => {
  const mesh = part(type, ...props);
  expect(extent(mesh, 0)).toEqual(x);
  expect(extent(mesh, 1)).toEqual(y);
  expect(extent(mesh, 2).map(v => Number(v.toFixed(3)))).toEqual(z);
  expect(mesh.normals.every(Number.isFinite)).toBe(true);
  expect(Math.max(...mesh.indices)).toBeLessThan(mesh.positions.length / 3);
});

test('stairs have a step for about every 18 cm, a chimney stands up from its rectangle, a pediment tops a hood', () => {
  // Ten risers of 0.18: a landing and nine more treads.
  expect(extent(part('c3d::stairs', 'set height 1.8', 'set tread 0.3', 'set landing 1', 'set wall 0'), 2)).toEqual([0, 4]);
  const chimney = part('c3d::chimney', 'set width 0.7', 'set depth 0.6', 'set height 2');
  expect(extent(chimney, 2)).toEqual([0, 2.36]);
  // Cut down and capped, it is a metre high; a flue is a pipe as high as it is given, under a cone.
  expect(extent(part('c3d::chimney', 'set kind stub', 'set height 2'), 2)).toEqual([0, 1.04]);
  expect(extent(part('c3d::chimney', 'set kind flue', 'set width 0.2', 'set depth 0.2', 'set height 1'), 2)).toEqual([0, 1.05]);
  expect(() => part('c3d::chimney', 'set kind tall')).toThrow('kind must be one of brick, stub, flue');
  // A timber flight that turns: half the way down to a landing, and back beside itself. It reaches half as far out,
  // is twice as wide, and ends near the wall it left.
  const straight = part('c3d::stairs', 'set timber 1', 'set landing 0', 'set width 1', 'set height 2.88', 'set wall 0');
  const turned = part('c3d::stairs', 'set timber 1', 'set landing 0', 'set width 1', 'set height 2.88', 'set wall 0', 'set turn right');
  expect(extent(straight, 2)[1]).toBeGreaterThan(4.4);
  expect(extent(turned, 2)[1]).toBeLessThan(3.3);
  expect(extent(turned, 0).map(v => +v.toFixed(2))).toEqual([0, 2]);
  expect(extent(part('c3d::stairs', 'set timber 1', 'set landing 0', 'set width 1', 'set height 2.88', 'set wall 0', 'set turn left'), 0).map(v => +v.toFixed(2))).toEqual([-1, 1]);
  expect(extent(turned, 1).map(v => +v.toFixed(2))).toEqual([0, 2.94]);
  expect(() => part('c3d::stairs', 'set turn back')).toThrow('turn must be one of none, left, right');
  expect(extent(chimney, 0)).toEqual([-0.09, 0.79]);
  const plain = part('c3d::window', 'set width 1', 'set height 2', 'set hood 0.2');
  const topped = part('c3d::window', 'set width 1', 'set height 2', 'set hood 0.2', 'set pediment 1');
  expect(extent(topped, 1)[1]).toBeGreaterThan(extent(plain, 1)[1] + 0.3);
});

test('detail auto picks a level from the distance', () => {
  const size = (...props: string[]) => build('set kind edwardian', 'set seed 1', 'set detail auto', ...props).mesh.indices.length;
  const full = build('set kind edwardian', 'set seed 1').mesh.indices.length;
  const panels = build('set kind edwardian', 'set seed 1', 'set detail panels').mesh.indices.length;
  expect(size()).toBe(full);
  expect(size('set distance 79')).toBe(full);
  expect(size('set distance 80')).toBe(panels);
  expect(size('set distance 399')).toBe(panels);
  expect(size('set distance 400')).toBe(36);
  // The two limits can be moved.
  expect(size('set distance 50', 'set near 40')).toBe(panels);
  expect(size('set distance 50', 'set near 10', 'set far 20')).toBe(36);
  const bad = evaluate('add /geo/b building\nset detail auto\nset distance -1');
  expect('diagnostics' in bad && bad.diagnostics[0].message).toContain('distance must be a number, 0 or more');
});

// Every kind, many seeds, every level, and lots and floor counts well outside what the kind expects: nothing may
// fail, give a number that is not finite, point at a corner that is not there, or come out heavier than a scene of
// many buildings could carry.
describe.each(Object.keys(buildingKinds))('the %s kind holds up', kind => {
  const sound = (mesh: Mesh, most: number) => {
    expect(mesh.positions.every(Number.isFinite)).toBe(true);
    expect(mesh.normals.every(Number.isFinite)).toBe(true);
    expect(mesh.colors.every(c => c >= 0 && c <= 1.2)).toBe(true);
    expect(mesh.positions.length).toBe(mesh.normals.length);
    expect(mesh.indices.length % 3).toBe(0);
    const corners = mesh.positions.length / 3;
    for (const index of mesh.indices) if (!(index >= 0 && index < corners)) throw new Error(`index ${index} of ${corners} corners`);
    expect(mesh.indices.length / 3).toBeLessThan(most);
    for (let i = 0; i < mesh.normals.length; i += 3) {
      const length = Math.hypot(mesh.normals[i], mesh.normals[i + 1], mesh.normals[i + 2]);
      if (Math.abs(length - 1) > 1e-6) throw new Error(`normal ${i / 3} has length ${length}`);
    }
  };
  const all = (...props: string[]) => {
    const outputs = value(evaluate(['add /geo/b building', `set kind ${kind}`, ...props].join('\n'))).contexts.geo[0].outputs;
    return { mesh: outputs.geometry as unknown as Mesh, glass: outputs.glass as unknown as Mesh, points: outputs.points as unknown as Point[] };
  };

  test('for twelve seeds at every level', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const full = all(`set seed ${seed}`), panels = all(`set seed ${seed}`, 'set detail panels'), mass = all(`set seed ${seed}`, 'set detail mass');
      sound(full.mesh, 60_000);
      sound(full.glass, 20_000);
      sound(panels.mesh, 30_000);
      // Every building has glass, and it stays glass without the parts.
      expect(full.glass.indices.length).toBeGreaterThan(0);
      expect(panels.glass.indices.length).toBeGreaterThan(0);
      expect(panels.mesh.indices.length).toBeLessThan(full.mesh.indices.length);
      expect(mass.mesh.indices).toHaveLength(36);
      // From far off its glass is a sheet over each of its four walls, and says how far apart the windows on it are.
      expect(mass.glass.indices).toHaveLength(24);
      expect((mass.glass as unknown as { grid: number[] }).grid[0]).toBe(3.4);
      expect((mass.glass as unknown as { grid: number[] }).grid[1]).toBeGreaterThan(2.4);
      expect((full.glass as unknown as { grid?: number[] }).grid).toBeUndefined();
      // Nothing is below the ground, and the box of the far level holds the near one.
      const low = (mesh: Mesh, axis: number) => mesh.positions.reduce((least, v, i) => (i % 3 === axis && v < least ? v : least), Infinity);
      const high = (mesh: Mesh, axis: number) => mesh.positions.reduce((most, v, i) => (i % 3 === axis && v > most ? v : most), -Infinity);
      expect(low(full.mesh, 1)).toBeGreaterThan(-0.2);
      expect(low(mass.mesh, 1)).toBeCloseTo(0);
      expect(high(mass.mesh, 1)).toBeGreaterThan(high(panels.mesh, 1) * 0.7);
    }
  });

  test('on lots and floor counts it was not written for', () => {
    for (const props of [
      ['set width 4', 'set depth 4'], ['set width 60', 'set depth 8'], ['set width 9', 'set depth 60'], ['set floors 1'], ['set floors 9'],
      ['set width 5', 'set depth 5', 'set floors 6'], ['set params {"storey": 2.2}'], ['set params {"storey": 6, "base": 7}'],
    ]) sound(all('set seed 3', ...props).mesh, 400_000);
  });
});

test('the lighter levels leave no hole where a part stood', () => {
  // Front-facing area at the wall's own plane is the same with and without the parts, give or take the openings.
  for (const kind of Object.keys(buildingKinds)) {
    const panels = build(`set kind ${kind}`, 'set seed 2', 'set detail panels');
    const pieces = panels.points.filter(point => point.size[2] === 0 && point.size[0] > 0 && point.size[1] > 0);
    // Every flat piece but a porch or a chimney is drawn: two triangles or more each (more for a bay's cap).
    expect(panels.mesh.indices.length / 3 + (value(evaluate(`add /geo/b building\nset kind ${kind}\nset seed 2\nset detail panels`)).contexts.geo[0].outputs.glass as unknown as Mesh).indices.length / 3)
      .toBeGreaterThanOrEqual((pieces.length - 6) * 2);
  }
});

const partMessage = (type: string, ...props: string[]) => {
  const result = evaluate([`add /geo/p ${type}`, ...props].join('\n'));
  return 'diagnostics' in result ? result.diagnostics[0].message : '';
};
const triangles = (mesh: Mesh) => mesh.indices.length / 3;
/** How many corners of a mesh have this colour, given as linear red, green and blue. */
const painted = (mesh: Mesh, [r, g, b]: number[]) => mesh.colors.filter((c, i) => i % 3 === 0 && Math.abs(c - r) < 1e-6 && Math.abs(mesh.colors[i + 1] - g) < 1e-6 && Math.abs(mesh.colors[i + 2] - b) < 1e-6).length;

test('a bracket hangs below its top and stands out, scrolled or plain', () => {
  const scrolled = part('c3d::bracket', 'set width 0.1', 'set height 0.5', 'set out 0.3');
  expect(extent(scrolled, 0)).toEqual([0, 0.1]);
  expect(extent(scrolled, 1)).toEqual([0, 0.5]);
  expect(extent(scrolled, 2)).toEqual([0, 0.3]);
  // It is deepest at its head.
  const deepest = scrolled.positions.findIndex((z, i) => i % 3 === 2 && Math.abs(z - 0.3) < 1e-9);
  expect(round(scrolled.positions[deepest - 1])).toBe(0.5);
  const plain = part('c3d::bracket', 'set width 0.1', 'set height 0.5', 'set out 0.3', 'set scroll 0');
  // Two blocks, without the faces against the wall and under the shelf.
  expect(triangles(plain)).toBe(16);
  expect(triangles(scrolled)).toBeGreaterThan(16);
});

test('a cornice takes its brackets singly or in pairs, and a motif in its frieze', () => {
  const size = (...props: string[]) => triangles(part('c3d::cornice', 'set width 4', 'set height 1', ...props));
  expect(size('set pairs 1')).toBeGreaterThan(size());
  expect(size('set brackets 0')).toBeLessThan(size());
  expect(size('set dentils 0')).toBeLessThan(size());
  expect(size('set scroll 0')).toBeLessThan(size());
  expect(size('set frieze "plain"')).toBeLessThan(size());
  expect(size('set frieze "swags"')).toBeGreaterThan(size('set frieze "plain"'));
  // Brackets, panels and small blocks can each have a colour of their own.
  const mesh = part('c3d::cornice', 'set color "#ffffff"', 'set bracketColor "#ff0000"', 'set accentColor "#00ff00"', 'set dentilColor "#0000ff"');
  for (const tone of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) expect(painted(mesh, tone)).toBeGreaterThan(0);
  expect(extent(mesh, 0)).toEqual([0, 4]);
  expect(partMessage('c3d::cornice', 'set frieze "roses"')).toContain('frieze must be one of plain, panels, discs, swags, dentils, scallops, diamonds');
});

test('a frieze repeats its motif along the band', () => {
  const count = (spacing: number) => painted(part('c3d::frieze', 'set width 4', 'set height 0.4', 'set motif "diamonds"', `set spacing ${spacing}`, 'set motifColor "#ff0000"'), [1, 0, 0]);
  // A diamond has four corners; there are as many as fit.
  expect(count(0.5)).toBe(8 * 4);
  expect(count(1)).toBe(4 * 4);
  for (const motif of ['plain', 'panels', 'discs', 'swags', 'dentils', 'scallops', 'diamonds']) {
    const mesh = part('c3d::frieze', 'set width 3', 'set height 0.5', `set motif "${motif}"`);
    expect(extent(mesh, 0)).toEqual([0, 3]);
    expect(extent(mesh, 1)).toEqual([0, 0.5]);
  }
  expect(partMessage('c3d::frieze', 'set motif "roses"')).toContain('motif must be one of');
});

test('a balustrade has a post at each end and balusters between two rails', () => {
  const mesh = part('c3d::balustrade', 'set width 2', 'set height 0.9', 'set spacing 0.2', 'set color "#ff0000"', 'set railColor "#00ff00"');
  const bare = part('c3d::balustrade', 'set width 2', 'set height 0.9', 'set spacing 0.2', 'set posts 0');
  const sparse = part('c3d::balustrade', 'set width 2', 'set height 0.9', 'set spacing 0.4', 'set posts 0');
  expect(extent(mesh, 0).map(x => Number(x.toFixed(2)))).toEqual([-0.04, 2.04]);
  expect(triangles(bare)).toBeLessThan(triangles(mesh));
  expect(triangles(sparse)).toBeLessThan(triangles(bare));
  // Square balusters are lighter than turned ones.
  expect(triangles(part('c3d::balustrade', 'set kind "square"'))).toBeLessThan(triangles(part('c3d::balustrade')));
  expect(partMessage('c3d::balustrade', 'set kind "wavy"')).toContain('kind must be one of turned, square, spindle');
});

test('a column stands the height of its piece on a base and under a capital', () => {
  for (const capital of ['plain', 'doric', 'ionic', 'corinthian']) {
    const mesh = part('c3d::column', 'set width 0.4', 'set height 3', `set capital "${capital}"`, 'set capitalColor "#ff0000"');
    expect(extent(mesh, 1).map(round)).toEqual([0, 3]);
    expect(painted(mesh, [1, 0, 0])).toBeGreaterThan(0);
    // The base fills the piece's width, and the column stands clear of the wall.
    expect(extent(mesh, 0).map(round)[0]).toBeLessThanOrEqual(0.001);
    expect(extent(mesh, 2)[0]).toBeGreaterThanOrEqual(-0.2);
  }
  const plain = part('c3d::column', 'set color "#808080"'), fluted = part('c3d::column', 'set color "#808080"', 'set flutes 1');
  // Flutes are stripes of shade.
  expect(new Set(fluted.colors.map(c => c.toFixed(4))).size).toBeGreaterThan(new Set(plain.colors.map(c => c.toFixed(4))).size);
  expect(partMessage('c3d::column', 'set capital "tuscan"')).toContain('capital must be one of plain, doric, ionic, corinthian');
});

test('shingles come in rows of shaped butts, odd rows in a second colour', () => {
  const mesh = part('c3d::shingles', 'set width 2', 'set height 1', 'set size 0.2', 'set color "#ff0000"', 'set altColor "#00ff00"');
  expect(extent(mesh, 0)).toEqual([0, 2]);
  expect(extent(mesh, 1)).toEqual([0, 1]);
  expect(painted(mesh, [1, 0, 0])).toBeGreaterThan(0);
  expect(painted(mesh, [0, 1, 0])).toBeGreaterThan(0);
  const size = (pattern: string) => triangles(part('c3d::shingles', `set pattern "${pattern}"`));
  expect(size('fishscale')).toBeGreaterThan(size('diamond'));
  expect(size('diamond')).toBeGreaterThan(size('square'));
  // A whole wall of them never runs away: the shingles are made bigger.
  expect(triangles(part('c3d::shingles', 'set width 60', 'set height 40', 'set size 0.1'))).toBeLessThan(40000);
  expect(partMessage('c3d::shingles', 'set pattern "feather"')).toContain('pattern must be one of fishscale, diamond, square, sawtooth, hexagon');
});

test('a pediment is as high as its pitch makes it, with a sunburst, a window and a finial as asked', () => {
  const plain = ['set width 6', 'set pitch 45', 'set finial 0', 'set barge 0', 'set sunburst 0', 'set window 0'];
  const bare = part('c3d::pediment', ...plain, 'set field "plain"');
  // 6 wide at 45 degrees: 3 high.
  expect(extent(bare, 1).map(round)).toEqual([0, 3]);
  expect(triangles(bare)).toBe(1);
  expect(triangles(part('c3d::pediment', ...plain))).toBeGreaterThan(100);
  const sun = part('c3d::pediment', ...plain.filter(line => !line.includes('sunburst')), 'set field "plain"', 'set sunburst 0.5', 'set sunColor "#ff0000"', 'set sunAltColor "#0000ff"');
  expect(painted(sun, [1, 0, 0])).toBe(6 * 3);
  expect(painted(sun, [0, 0, 1])).toBe(6 * 3);
  const spiked = part('c3d::pediment', ...plain.filter(line => !line.includes('finial')), 'set field "plain"', 'set finial 1');
  expect(extent(spiked, 1)[1]).toBeGreaterThan(3.9);
  // Boards along the slopes reach past the wall each side, by the eave.
  const boarded = part('c3d::pediment', ...plain.filter(line => !line.includes('barge')), 'set field "plain"', 'set eave 0.5', 'set scrolls 0');
  expect(extent(boarded, 0).map(round)).toEqual([-0.5, 6.5]);
  // The window has glass, which comes out on its own.
  const outputs = value(evaluate('add /geo/p pediment\nset width 7\nset glassColor "#0000ff"')).contexts.geo[0].outputs;
  expect((outputs.glass as unknown as Mesh).indices.length).toBeGreaterThan(0);
  // Too narrow a gable for its window has none.
  const narrow = value(evaluate('add /geo/p pediment\nset width 2')).contexts.geo[0].outputs;
  expect((narrow.glass as unknown as Mesh).indices).toHaveLength(0);
  expect(partMessage('c3d::pediment', 'set field "tiles"')).toContain('field must be one of shingles, boards, plain');
});

test('a turret is a round drum under a pointed roof, with windows facing out', () => {
  const outputs = value(evaluate('add /geo/p turret\nset width 2\nset height 6\nset cone 3\nset finial 0')).contexts.geo[0].outputs;
  const mesh = outputs.geometry as unknown as Mesh, glass = outputs.glass as unknown as Mesh;
  expect(extent(mesh, 1).map(round)).toEqual([0, 9]);
  // Its roof flares past the drum.
  expect(extent(mesh, 0)[0]).toBeLessThan(0);
  // Two storeys of three windows, each two triangles, all facing out of the wall.
  expect(glass.indices).toHaveLength(2 * 3 * 2 * 3);
  expect(glass.normals.filter((_, i) => i % 3 === 2).every(z => z > 0)).toBe(true);
  expect(triangles(part('c3d::turret', 'set windows 0', 'set bands 0'))).toBeLessThan(triangles(part('c3d::turret')));
});

test('a window takes sashes of their own colour, a keystone, slim columns, and a casing that follows its arch', () => {
  const size = (...props: string[]) => triangles(part('c3d::window', ...props));
  expect(size('set keystone 0.2')).toBeGreaterThan(size());
  expect(size('set colonnettes 0.1')).toBeGreaterThan(size());
  expect(size('set hood 0.2', 'set scroll 1')).toBeGreaterThan(size('set hood 0.2'));
  const sashed = part('c3d::window', 'set sashColor "#ff0000"', 'set frameColor "#ffffff"');
  expect(painted(sashed, [1, 0, 0])).toBeGreaterThan(0);
  expect(painted(part('c3d::window', 'set frameColor "#ffffff"'), [1, 0, 0])).toBe(0);
  // Over an arch the casing rises with it: above the top of the opening by the casing's width.
  const arched = part('c3d::window', 'set width 1', 'set height 2', 'set arch 1', 'set trim 0.1', 'set sill 0');
  expect(round(extent(arched, 1)[1])).toBe(2.1);
});

test('a panel takes a motif, steps take balusters, and a porch an arch, round columns or a balustrade', () => {
  const size = (type: string, ...props: string[]) => triangles(part(type, ...props));
  for (const motif of ['diamond', 'sunburst', 'disc', 'cross']) {
    expect(painted(part('c3d::wallPanel', `set motif "${motif}"`, 'set motifColor "#ff0000"'), [1, 0, 0])).toBeGreaterThan(0);
  }
  expect(partMessage('c3d::wallPanel', 'set motif "star"')).toContain('motif must be one of plain, diamond, sunburst, disc, cross');
  expect(size('c3d::stairs', 'set balusters 1')).toBeGreaterThan(size('c3d::stairs') * 2);
  expect(size('c3d::portico', 'set arch 1')).toBeGreaterThan(size('c3d::portico'));
  expect(size('c3d::portico', 'set round 1')).toBeGreaterThan(size('c3d::portico'));
  expect(size('c3d::portico', 'set spindles 0.3')).toBeGreaterThan(size('c3d::portico'));
  // A balustrade stands on a flat top only, above the porch.
  const flat = part('c3d::portico', 'set height 3', 'set pediment 0'), railed = part('c3d::portico', 'set height 3', 'set pediment 0', 'set balcony 0.8');
  expect(round(extent(flat, 1)[1])).toBe(3);
  expect(extent(railed, 1)[1]).toBeGreaterThan(3.8);
  expect(size('c3d::portico', 'set balcony 0.8')).toBe(size('c3d::portico'));
});

test('a building is painted by name, and any part of it can be changed', () => {
  // linear value of an 8-bit channel
  const linear = (hex: string) => [1, 3, 5].map(at => { const c = parseInt(hex.slice(at, at + 2), 16) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const teal = build('set kind victorian', 'set seed 3', 'set paint "teal"'), plum = build('set kind victorian', 'set seed 3', 'set paint "plum"');
  expect(painted(teal.mesh, linear('#2f6b73'))).toBeGreaterThan(0);
  expect(painted(plum.mesh, linear('#2f6b73'))).toBe(0);
  expect(painted(plum.mesh, linear('#6a4a5e'))).toBeGreaterThan(0);
  // The paint changes nothing else: the same pieces in the same places.
  expect(teal.points).toEqual(plum.points);
  // One colour of a scheme can still be changed.
  expect(painted(build('set kind victorian', 'set seed 3', 'set paint "teal"', 'set colors {"Wall": "#ff0000"}').mesh, [1, 0, 0])).toBeGreaterThan(0);
  const fails = (...props: string[]) => {
    const result = evaluate(['add /geo/b building', ...props].join('\n'));
    return 'diagnostics' in result ? result.diagnostics[0].message : '';
  };
  expect(fails('set kind victorian', 'set paint "tartan"')).toContain('paint must be one of teal, sage, terracotta');
  // A part's numbers and colours are changed a part at a time; the rest of the part stays.
  const paired = build('set kind italianate', 'set seed 2', 'set params {"pairs": 0}', 'set parts {"Cornice": {"pairs": 1}}');
  const single = build('set kind italianate', 'set seed 2', 'set params {"pairs": 0}');
  expect(triangles(paired.mesh)).toBeGreaterThan(triangles(single.mesh));
  expect(paired.points).toEqual(single.points);
  expect(fails('set kind italianate', 'set parts {"Cornice": {"pairs": "$twins"}}')).toContain('parts.Cornice.pairs names $twins, which is not a number of the building');
  expect(fails('set kind italianate', 'set parts {"Cornice": {"color": "@Tartan"}}')).toContain('which is not a colour of the building');
});

test('the San Francisco kinds take their ornament as options', () => {
  const options = (kind: string, params: string) => build(`set kind ${kind}`, 'set seed 4', `set params ${params}`);
  // A Queen Anne with a turret at its corner, or without.
  const towered = options('queenanne', '{"turret": 1}'), plain = options('queenanne', '{"turret": 0}');
  expect(triangles(towered.mesh)).toBeGreaterThan(triangles(plain.mesh) + 100);
  expect(towered.points.some(point => point.symbol === 'Turret')).toBe(true);
  expect(plain.points.some(point => point.symbol === 'Turret')).toBe(false);
  expect(triangles(options('queenanne', '{"turret": 0, "truss": 1}').mesh)).toBeGreaterThan(triangles(options('queenanne', '{"turret": 0, "truss": 0}').mesh));
  // A Stick house with a small gable over its bay.
  expect(options('victorian', '{"gablet": 1}').points.some(point => point.symbol === 'Gablet')).toBe(true);
  expect(options('victorian', '{"gablet": 0}').points.some(point => point.symbol === 'Gablet')).toBe(false);
  // An Italianate with blocks up its corners, paired brackets, and no garage.
  expect(options('italianate', '{"quoins": 1}').points.filter(point => point.symbol === 'Trim').length)
    .toBeGreaterThan(options('italianate', '{"quoins": 0}').points.filter(point => point.symbol === 'Trim').length);
  expect(triangles(options('italianate', '{"pairs": 1}').mesh)).toBeGreaterThan(triangles(options('italianate', '{"pairs": 0}').mesh));
  expect(options('italianate', '{"garage": 0}').points.some(point => point.symbol === 'Garage')).toBe(false);
  expect(options('italianate', '{"garage": 1}').points.some(point => point.symbol === 'Garage')).toBe(true);
  // Steps with balusters or with plain walls.
  expect(triangles(options('victorian', '{"balusters": 1, "gablet": 0}').mesh)).toBeGreaterThan(triangles(options('victorian', '{"balusters": 0, "gablet": 0}').mesh));
  // An Edwardian with garlands in its cornice.
  expect(options('edwardian', '{"garlands": 1}').points.some(point => point.symbol === 'Garlands')).toBe(true);
  expect(options('edwardian', '{"garlands": 0}').points.some(point => point.symbol === 'Cornice')).toBe(true);
});

test('a wall can be one flat piece with an image that repeats, in place of a strip for every board', () => {
  type Imaged = Mesh & { uvs: number[]; image: { width: number; height: number; pixels: number[]; repeat: boolean } };
  const boards = part('c3d::siding', 'set width 2', 'set height 1.9', 'set board 0.19', 'set surface "image"', 'set color "#ff0000"', 'set lineColor "#000000"') as Imaged;
  expect(triangles(boards)).toBe(2);
  expect(triangles(part('c3d::siding', 'set width 2', 'set height 1.9', 'set board 0.19'))).toBe(58);
  // The image repeats once for each board up the wall, and its first rows are the line under a board.
  expect(boards.uvs.map(round)).toEqual([0, 0, 2, 0, 2, 10, 0, 10]);
  expect(boards.image.repeat).toBe(true);
  expect(boards.image.pixels).toHaveLength(boards.image.width * boards.image.height * 4);
  expect(boards.image.pixels.slice(0, 4)).toEqual([0, 0, 0, 255]);
  expect(boards.image.pixels.slice(-4)).toEqual([255, 0, 0, 255]);
  // The piece is white: the image has the colours.
  expect(boards.colors.every(c => c === 1)).toBe(true);
  // A piece that starts higher up starts further up the image, so boards stay in line from piece to piece.
  const raised = part('c3d::siding', 'set width 2', 'set height 1.9', 'set board 0.19', 'set surface "image"', 'set offset 0.38') as Imaged;
  expect(raised.uvs.map(round)).toEqual([0, 2, 2, 2, 2, 12, 0, 12]);
  // Brick: four courses up the image and four bricks along it, with upright joints.
  const brick = part('c3d::siding', 'set width 0.88', 'set height 0.4', 'set board 0.1', 'set bond 0.22', 'set surface "image"', 'set color "#ff0000"', 'set lineColor "#ffffff"') as Imaged;
  expect(brick.uvs.map(round)).toEqual([0, 0, 1, 0, 1, 1, 0, 1]);
  expect([brick.image.width, brick.image.height]).toEqual([128, 64]);
  const pixel = (x: number, y: number) => brick.image.pixels.slice((y * 128 + x) * 4, (y * 128 + x) * 4 + 3);
  // A joint at the start of the first course, and half a brick along in the second.
  expect(pixel(0, 8)).toEqual([255, 255, 255]);
  expect(pixel(16, 8)[1]).toBe(0);
  expect(pixel(16, 24)).toEqual([255, 255, 255]);
  expect(partMessage('c3d::siding', 'set surface "paint"')).toContain('surface must be one of mesh, image');
});

test('a building with image walls is the same building in far fewer triangles', () => {
  type Merged = { kind: string; geometries: (Mesh & { image?: unknown; uvs?: number[] })[] };
  const outputs = (...props: string[]) => value(evaluate(['add /geo/b building', 'set kind georgian', 'set seed 1', ...props].join('\n'))).contexts.geo[0].outputs;
  const plain = outputs(), imaged = outputs('set surfaces "image"');
  const merged = imaged.geometry as unknown as Merged;
  expect(merged.kind).toBe('merge');
  // The first mesh has no image; each other is the walls of one image.
  expect(merged.geometries[0].image).toBeUndefined();
  expect(merged.geometries.slice(1).every(mesh => mesh.image !== undefined && mesh.uvs!.length === mesh.positions.length / 3 * 2)).toBe(true);
  const all = merged.geometries.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0);
  expect(all).toBeLessThan(triangles(plain.geometry as unknown as Mesh) / 2);
  expect(imaged.points).toEqual(plain.points);
  expect(imaged.glass).toEqual(plain.glass);
  // Lighter levels have no parts, so no images either.
  expect((outputs('set surfaces "image"', 'set detail panels').geometry as unknown as Merged).kind).toBeUndefined();
  const bad = evaluate('add /geo/b building\nset surfaces "paint"');
  expect('diagnostics' in bad && bad.diagnostics[0].message).toContain('surfaces must be mesh or image');
});

test('pieces pushed out of a wall leave out the face against it', () => {
  // A box pushed out of a wall: five faces. Moved away from the wall it has all six.
  expect(grow(['Box = comp { front: Face }', 'Face = extrude(0.5) Pier'], ...box).mesh.indices).toHaveLength(5 * 2 * 3);
  expect(grow(['Box = comp { front: Face }', 'Face = extrude(0.5) move(0, 0, 1) Pier'], ...box).mesh.indices).toHaveLength(6 * 2 * 3);
});

test('with instances on, a part put in many places is made once and placed', () => {
  type Placed = { kind: string; matrices: number[]; geometry: Mesh };
  type Merged = { kind: string; geometries: (Mesh | Placed)[] };
  const outputs = (...props: string[]) => value(evaluate(['add /geo/b building', 'set kind edwardian', 'set seed 2', ...props].join('\n'))).contexts.geo[0].outputs;
  const plain = outputs(), light = outputs('set instances "on"');
  const merged = light.geometry as unknown as Merged;
  expect(merged.kind).toBe('merge');
  const placed = merged.geometries.filter((entry): entry is Placed => 'kind' in entry && entry.kind === 'instances');
  expect(placed.length).toBeGreaterThan(0);
  // Each is in three places or more, sixteen numbers a place, ending in a 1.
  for (const entry of placed) {
    expect(entry.matrices.length % 16).toBe(0);
    expect(entry.matrices.length / 16).toBeGreaterThanOrEqual(3);
    expect(entry.matrices[15]).toBe(1);
  }
  // Drawn out, it is the same triangles as the one mesh; stored, it is fewer.
  const stored = merged.geometries.reduce((sum, entry) => sum + ('kind' in entry ? entry.geometry.indices.length : entry.indices.length), 0);
  const drawn = merged.geometries.reduce((sum, entry) => sum + ('kind' in entry ? entry.geometry.indices.length * entry.matrices.length / 16 : entry.indices.length), 0);
  expect(drawn).toBe((plain.geometry as unknown as Mesh).indices.length);
  // (The back of a house is its own, with little that repeats, so the saving is in the front.)
  expect(stored).toBeLessThan(drawn * 0.93);
  // A placed part lands where the one mesh has it: the highest point is the same.
  const top = Math.max(...placed.flatMap(entry => {
    const ys: number[] = [];
    for (let place = 0; place < entry.matrices.length; place += 16) {
      const m = entry.matrices.slice(place, place + 16);
      for (let i = 0; i < entry.geometry.positions.length; i += 3) {
        const [x, y, z] = entry.geometry.positions.slice(i, i + 3);
        ys.push(m[1] * x + m[5] * y + m[9] * z + m[13]);
      }
    }
    return ys;
  }));
  expect(top).toBeLessThanOrEqual(extent(plain.geometry as unknown as Mesh, 1)[1] + 1e-9);
  // Only what stands on the roof is higher than that, and a chimney with its pots is under three metres.
  expect(top).toBeGreaterThan(extent(plain.geometry as unknown as Mesh, 1)[1] - 3.2);
  // The glass and the points are the same.
  expect((light.glass as unknown as Mesh).indices).toHaveLength((plain.glass as unknown as Mesh).indices.length);
  expect(light.points).toEqual(plain.points);
  const bad = evaluate('add /geo/b building\nset instances "many"');
  expect('diagnostics' in bad && bad.diagnostics[0].message).toContain('instances must be on or off');
});

test('detail lod gives every level, each from its distance', () => {
  type Levels = { kind: string; levels: { distance: number; geometry: Mesh | null }[] };
  const outputs = (...props: string[]) => value(evaluate(['add /geo/b building', 'set kind victorian', 'set seed 2', ...props].join('\n'))).contexts.geo[0].outputs;
  const lod = outputs('set detail lod'), geometry = lod.geometry as unknown as Levels, glass = lod.glass as unknown as Levels;
  expect(geometry.kind).toBe('lod');
  expect(geometry.levels.map(level => level.distance)).toEqual([0, 80, 400]);
  // The levels are the ones the node makes when asked for each by name.
  for (const [i, detail] of ['full', 'panels', 'mass'].entries()) expect(geometry.levels[i].geometry).toEqual(outputs(`set detail ${detail}`).geometry);
  expect(triangles(geometry.levels[2].geometry!)).toBe(12);
  // Glass has its three levels too: past the far distance it is a sheet over each wall, for windows to be drawn on.
  expect(glass.levels[0].geometry).toEqual(outputs().glass);
  expect(glass.levels[2].geometry).toEqual(outputs('set detail mass').glass);
  expect(lod.points).toEqual(outputs().points);
  expect((outputs('set detail lod', 'set near 30', 'set far 90').geometry as unknown as Levels).levels.map(level => level.distance)).toEqual([0, 30, 90]);
  const bad = evaluate('add /geo/b building\nset detail lod\nset near 100\nset far 50');
  expect('diagnostics' in bad && bad.diagnostics[0].message).toContain('near must be more than 0 and far more than near');
});

/** True when every triangle of a mesh is wound the way its corners' normals face. */
const facesOut = (mesh: Mesh) => {
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => mesh.positions.slice(mesh.indices[i + k] * 3, mesh.indices[i + k] * 3 + 3));
    const u = b.map((v, k) => v - a[k]), v = c.map((w, k) => w - a[k]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const given = mesh.normals.slice(mesh.indices[i] * 3, mesh.indices[i] * 3 + 3);
    if (Math.hypot(...n) > 1e-9 && n[0] * given[0] + n[1] * given[1] + n[2] * given[2] <= 0) return false;
  }
  return true;
};

test('slope tilts the top of a solid', () => {
  const lot = ['set width 4', 'set depth 2'];
  const flat = grow(['Lot = extrude(3) Block'], ...lot).mesh;
  // One metre higher at the far side across x: the top runs from 3 up to 4, on six faces still.
  const across = grow(['Lot = extrude(3) slope(1) Block'], ...lot).mesh;
  expect(across.indices).toHaveLength(flat.indices.length);
  expect(extent(across, 1).map(round)).toEqual([0, 4]);
  const high = (mesh: Mesh, where: (x: number, z: number) => boolean) => Math.max(...mesh.positions.flatMap((y, i) => (i % 3 === 1 && where(mesh.positions[i - 1], mesh.positions[i + 1]) ? [y] : [])));
  expect(round(high(across, x => x < 0))).toBe(3);
  expect(round(high(across, x => x > 0))).toBe(4);
  // Along z as well, and down: lower at the front, and the footprint is the same.
  const down = grow(['Lot = extrude(3) slope(0, 0 - 1) Block'], ...lot).mesh;
  expect(extent(down, 1).map(round)).toEqual([0, 3]);
  expect(round(high(down, (x, z) => z > 0))).toBe(2);
  expect(extent(down, 0).map(round)).toEqual(extent(flat, 0).map(round));
  expect(facesOut(across) && facesOut(down)).toBe(true);
  // A slope steeper than the solid is tall stops at the ground, and no slope at all is the plain box.
  expect(extent(grow(['Lot = extrude(3) slope(0 - 9) Block'], ...lot).mesh, 1)[0]).toBeCloseTo(0);
  expect(grow(['Lot = extrude(3) slope(0, 0) Block'], ...lot).mesh).toEqual(flat);
  expect(message(['Lot = slope(1) Block'], ...lot)).toContain('slope needs a solid shape');
  expect(message(['Lot = extrude(3) slope(1, 2, 3) Block'], ...lot)).toContain('slope takes one or two lengths');
  // It comes last: a sloped shape is not cut up.
  expect(message(['Lot = extrude(3) slope(1) Block', 'Block = split(x) { ~1: A | ~1: B }'], ...lot)).toContain('a shape with a slope cannot be split');
  expect(message(['Lot = extrude(3) slope(1) Block', 'Block = comp { side: A }'], ...lot)).toContain('a shape with a slope cannot be taken apart');
});

test('a roof takes dormers: windows in small gabled boxes on its slopes', () => {
  const roof = (...props: string[]) => {
    const outputs = value(evaluate(['add /geo/p roof', 'set width 18', 'set depth 9', ...props].join('\n'))).contexts.geo[0].outputs;
    return { mesh: outputs.geometry as unknown as Mesh, glass: outputs.glass as unknown as Mesh };
  };
  for (const kind of ['hip', 'gable', 'mansard']) {
    const plain = roof('set kind ' + kind), two = roof('set kind ' + kind, 'set dormers 2'), three = roof('set kind ' + kind, 'set dormers 3');
    expect(plain.glass.indices).toHaveLength(0);
    // The same on each of the two long slopes, so twice as many as asked for; glass in every one.
    expect(triangles(two.mesh) - triangles(plain.mesh)).toBeGreaterThan(0);
    expect((triangles(three.mesh) - triangles(plain.mesh)) / 3).toBe((triangles(two.mesh) - triangles(plain.mesh)) / 2);
    expect(three.glass.indices.length / 3).toBe(two.glass.indices.length / 2);
    // They stay over the building and under the top of the roof.
    expect(extent(two.mesh, 0)).toEqual(extent(plain.mesh, 0));
    expect(extent(two.mesh, 2)[1]).toBeCloseTo(extent(plain.mesh, 2)[1]);
    expect(facesOut(two.mesh) && facesOut(two.glass)).toBe(true);
  }
  // Turned to run front to back, they are still the right way out.
  const turned = roof('set kind gable', 'set ridge y', 'set dormers 2');
  expect(turned.glass.indices.length).toBeGreaterThan(0);
  expect(facesOut(turned.mesh) && facesOut(turned.glass)).toBe(true);
  // As many as fit: a short roof holds fewer than asked for, and one too low holds none.
  expect(triangles(roof('set kind hip', 'set dormers 40').mesh)).toBe(triangles(roof('set kind hip', 'set dormers 20').mesh));
  expect(roof('set kind hip', 'set pitch 8', 'set dormers 2').mesh).toEqual(roof('set kind hip', 'set pitch 8').mesh);
  // The other kinds of roof have none.
  expect(roof('set kind flat', 'set dormers 2').mesh).toEqual(roof('set kind flat').mesh);
  const bad = evaluate('add /geo/p roof\nset dormers -1');
  expect('diagnostics' in bad && bad.diagnostics[0].message).toContain('dormers must be a number from 0 to 40');
});

test('a storefront has show windows, a set-back door and an awning', () => {
  const shop = (...props: string[]) => {
    const outputs = value(evaluate(['add /geo/p storefront', ...props].join('\n'))).contexts.geo[0].outputs;
    return { mesh: outputs.geometry as unknown as Mesh, glass: outputs.glass as unknown as Mesh };
  };
  const plain = shop();
  expect(extent(plain.mesh, 0).map(round)).toEqual([0, 5]);
  expect(extent(plain.mesh, 1).map(round)).toEqual([0, 3.4]);
  // The door is set back by `recess`; with no door nothing is.
  expect(round(extent(plain.mesh, 2)[0])).toBe(-0.9);
  expect(round(extent(shop('set recess 1.5').mesh, 2)[0])).toBe(-1.5);
  expect(round(extent(shop('set door 0').mesh, 2)[0])).toBe(-0.06);
  // Glass: a show window each side of the door, the two returns beside it and the door's own.
  expect(plain.glass.indices.length).toBeGreaterThan(shop('set door 0').glass.indices.length);
  expect(shop('set door 0').glass.indices).toHaveLength(2 * 3);
  expect(facesOut(plain.mesh) && facesOut(plain.glass)).toBe(true);
  // The door moves along the front, and stays between the piers.
  const doorAt = (at: number) => Math.min(...shop('set doorAt ' + at).mesh.positions.flatMap((z, i, all) => (i % 3 === 2 && z < -0.5 ? [all[i - 2]] : [])));
  expect(doorAt(0)).toBeLessThan(doorAt(1));
  expect(doorAt(0)).toBeGreaterThanOrEqual(0.22 - 1e-9);
  // An awning reaches out over the pavement.
  expect(round(extent(shop('set awning 1.2').mesh, 2)[1])).toBe(1.2);
  expect(triangles(shop('set bays 4').mesh)).toBeGreaterThan(triangles(shop('set bays 1').mesh));
  const bad = evaluate('add /geo/p storefront\nset color "nope"');
  expect('diagnostics' in bad).toBe(true);
});

test('a storefront says what it sells: a name, an awning of its trade, a board hung out, and a shutter when it is shut', () => {
  const shop = (...props: string[]) => {
    const outputs = value(evaluate(['add /geo/p storefront', ...props].join('\n'))).contexts.geo[0].outputs;
    return { mesh: outputs.geometry as unknown as Mesh, glass: outputs.glass as unknown as Mesh };
  };
  const plain = shop('set awning 1.2'), cafe = shop('set awning 1.2', 'set trade 1'), laundry = shop('set awning 1.2', 'set trade 4'), shut = shop('set awning 1.2', 'set trade 7');
  // A name is written on the sign band, and which name is the draw of `sign`; the same draw is the same shop.
  expect(cafe.mesh.indices.length).toBeGreaterThan(plain.mesh.indices.length);
  expect(shop('set trade 1', 'set sign 3').mesh.positions).toEqual(shop('set trade 1', 'set sign 3').mesh.positions);
  expect(shop('set trade 1', 'set sign 3').mesh.indices.length).not.toBe(shop('set trade 1', 'set sign 4').mesh.indices.length);
  // A laundromat has no awning whatever is asked, and one that is shut has slats in place of its glass.
  expect(round(extent(cafe.mesh, 2)[1])).toBe(1.2);
  expect(extent(laundry.mesh, 2)[1]).toBeLessThan(0.3);
  expect(shut.glass.indices.length).toBeLessThan(plain.glass.indices.length);
  // A board hung out reaches over the pavement.
  expect(extent(shop('set trade 4', 'set blade 1').mesh, 2)[1]).toBeGreaterThan(0.8);
});

test('kinds take the new parts as options: a shop, dormers, raked fins', () => {
  const made = (kind: string, params: Record<string, number>) => {
    const outputs = value(evaluate(['add /geo/b building', 'set kind ' + kind, 'set seed 3', 'set params ' + JSON.stringify(params)].join('\n'))).contexts.geo[0].outputs;
    return { mesh: outputs.geometry as unknown as Mesh, glass: outputs.glass as unknown as Mesh, points: outputs.points as unknown as Point[] };
  };
  // A shop takes the place of the garage, and its awning reaches further out than the bay does.
  const flats = made('edwardian', {}), shop = made('edwardian', { shop: 1 }), shaded = made('edwardian', { shop: 1, awning: 1.5 });
  expect(flats.points.some(point => point.symbol === 'Shop')).toBe(false);
  expect(shop.points.filter(point => point.symbol === 'Shop')).toHaveLength(1);
  expect(shop.points.some(point => point.symbol === 'Garage')).toBe(false);
  expect(extent(shaded.mesh, 2)[1]).toBeGreaterThan(extent(shop.mesh, 2)[1]);
  // Dormers on the roof, more glass with more of them, and none when turned off.
  expect(made('georgian', { dormers: 0 }).glass.indices.length).toBeLessThan(made('georgian', {}).glass.indices.length);
  // (A roof with a cross gable has no dormers beside it.)
  expect(made('queenanne', { dormers: 2, cross: 0 }).glass.indices.length).toBeGreaterThan(made('queenanne', { dormers: 0, cross: 0 }).glass.indices.length);
  // A fin's top is cut on a slope: with no rake it is the same building with level tops.
  const raked = made('contemporary', {}), level = made('contemporary', { rake: 0 });
  expect(triangles(raked.mesh)).toBe(triangles(level.mesh));
  expect(raked.mesh.positions).not.toEqual(level.mesh.positions);
  expect(extent(raked.mesh, 1)).toEqual(extent(level.mesh, 1));
});

type Pt = readonly [number, number];
const flatArea = (points: readonly (readonly number[])[]) => points.reduce((sum, a, i) => sum + a[0] * points[(i + 1) % points.length][1] - points[(i + 1) % points.length][0] * a[1], 0) / 2;
const outlines: Record<string, Pt[]> = {
  rect: [[0, 0], [10, 0], [10, 6], [0, 6]],
  square: [[0, 0], [6, 0], [6, 6], [0, 6]],
  L: [[0, 0], [10, 0], [10, 4], [4, 4], [4, 9], [0, 9]],
  T: [[0, 0], [12, 0], [12, 4], [8, 4], [8, 10], [4, 10], [4, 4], [0, 4]],
  U: [[0, 0], [12, 0], [12, 10], [8, 10], [8, 4], [4, 4], [4, 10], [0, 10]],
  plus: [[2, 0], [4, 0], [4, 2], [6, 2], [6, 4], [4, 4], [4, 6], [2, 6], [2, 4], [0, 4], [0, 2], [2, 2]],
  H: [[0, 0], [3, 0], [3, 4], [7, 4], [7, 0], [10, 0], [10, 11], [7, 11], [7, 7], [3, 7], [3, 11], [0, 11]],
  comb: [[0, 0], [14, 0], [14, 8], [12, 8], [12, 3], [9, 3], [9, 8], [7, 8], [7, 3], [5, 3], [5, 8], [2, 8], [2, 3], [0, 3]],
  bump: [[0, 0], [3, 0], [3, -1], [5, -1], [5, 0], [8, 0], [8, 5], [0, 5]],
  neck: [[4, 0], [4, 1], [6, 1], [6, 2], [5, 2], [5, 3], [4, 3], [4, 5], [6, 5], [6, 6], [1, 6], [1, 5], [3, 5], [3, 4], [2, 4], [2, 3], [1, 3], [1, 2], [0, 2], [0, 0]],
  skew: [[0, 0], [11, 1], [13, 6], [7, 9], [6, 5], [1, 7]],
  arrow: [[0, 0], [6, 2], [12, 0], [10, 7], [6, 4], [2, 7]],
};

test('the straight skeleton sweeps every outline exactly once, each point at its distance from its edge', () => {
  for (const [name, points] of Object.entries(outlines)) {
    const made = skeleton([points]);
    // The faces tile the outline: their areas add up to its own, and nothing is left.
    expect([name, round(made.faces.reduce((sum, face) => sum + flatArea(face.corners), 0))]).toEqual([name, round(flatArea(points))]);
    expect(made.loops).toHaveLength(0);
    // A corner's time is how far it is from the line of the edge that swept it: that is what makes each face flat.
    for (const face of made.faces) {
      const a = points[face.edge], b = points[(face.edge + 1) % points.length], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (const [x, y, time] of face.corners) expect(Math.abs((-(b[1] - a[1]) * (x - a[0]) + (b[0] - a[0]) * (y - a[1])) / length - time)).toBeLessThan(1e-9);
    }
  }
  // A rectangle: two triangles and two four-sided faces, gone at half its shorter side. A square: four triangles.
  expect(skeleton([outlines.rect]).faces.map(face => face.corners.length).sort()).toEqual([3, 3, 4, 4]);
  expect(skeleton([outlines.rect]).end).toBeCloseTo(3);
  expect(skeleton([outlines.square]).faces.map(face => face.corners.length)).toEqual([3, 3, 3, 3]);
  // An L's two arms close at the same moment, each two wide a side.
  expect(skeleton([outlines.L]).end).toBeCloseTo(2);
});

test('the skeleton stops part way, takes holes, and lets edges stand still', () => {
  // Stopped early: what was swept and what is left make the whole. A U drawn in by one is still one piece.
  for (const name of ['L', 'U', 'H', 'skew']) {
    const made = skeleton([outlines[name]], { until: 0.8 });
    const swept = made.faces.reduce((sum, face) => sum + flatArea(face.corners), 0), left = made.loops.reduce((sum, loop) => sum + flatArea(loop), 0);
    expect(round(swept + left)).toBe(round(flatArea(outlines[name])));
    expect(made.loops).toHaveLength(1);
  }
  // An H whose bar is thinner than its legs, drawn in until the bar closes, is its two legs.
  const thin: Pt[] = [[0, 0], [4, 0], [4, 4], [8, 4], [8, 0], [12, 0], [12, 10], [8, 10], [8, 6], [4, 6], [4, 10], [0, 10]];
  expect(skeleton([thin], { until: 1.5 }).loops).toHaveLength(2);
  // A courtyard: the second loop runs clockwise. The ring round it closes at half its width.
  const court = skeleton([[[0, 0], [12, 0], [12, 12], [0, 12]], [[4, 4], [4, 8], [8, 8], [8, 4]]]);
  expect(round(court.faces.reduce((sum, face) => sum + flatArea(face.corners), 0))).toBe(144 - 16);
  expect(court.end).toBeCloseTo(2);
  // Two edges standing still are gable ends: the other two sweep the whole rectangle, and the ends sweep no ground.
  const gabled = skeleton([outlines.rect], { weights: [[1, 0, 1, 0]] });
  expect(round(gabled.faces.filter(face => face.edge % 2 === 0).reduce((sum, face) => sum + flatArea(face.corners), 0))).toBe(60);
  expect(gabled.faces.filter(face => face.edge % 2 === 1).every(face => Math.abs(flatArea(face.corners)) < 1e-9)).toBe(true);
  // Started outside, for eaves: the same faces, larger.
  expect(round(skeleton([outlines.rect], { from: -0.5 }).faces.reduce((sum, face) => sum + flatArea(face.corners), 0))).toBe(11 * 7);
  // Many outlines made by chance, some on a grid where everything happens at once.
  let seed = 7;
  const chance = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
  for (let k = 0; k < 400; k++) {
    let points: Pt[];
    if (k % 2) {
      const count = 3 + Math.floor(chance() * 20);
      points = Array.from({ length: count }, (_, i): Pt => { const r = 2 + chance() * 10; return [r * Math.cos(i * 2 * Math.PI / count), r * Math.sin(i * 2 * Math.PI / count)]; });
    } else {
      // Rows of squares, each row one run that overlaps the one below.
      const left: Pt[] = [], right: Pt[] = [];
      let low = Math.floor(chance() * 4), high = low + 1 + Math.floor(chance() * 5);
      for (let row = 0; row < 1 + Math.floor(chance() * 6); row++) {
        left.push([low, row], [low, row + 1]);
        right.push([high, row], [high, row + 1]);
        const next = Math.max(0, Math.min(high - 1, low + Math.floor(chance() * 5) - 2));
        high = Math.max(next + 1, low + 1, high + Math.floor(chance() * 5) - 2);
        low = next;
      }
      points = [...right, ...left.reverse()];
    }
    const clean = tidy(points)!;
    const made = skeleton([clean]);
    expect([k, round(made.faces.reduce((sum, face) => sum + flatArea(face.corners), 0) / flatArea(clean)), made.loops.length]).toEqual([k, 1, 0]);
  }
  // Tidying drops repeated corners and corners on a straight run, and turns a clockwise outline round.
  expect(tidy([[0, 0], [0, 4], [0, 4], [3, 4], [6, 4], [6, 0], [3, 0]])).toEqual([[6, 0], [6, 4], [0, 4], [0, 0]]);
  expect(tidy([[0, 0], [1, 1], [2, 2]])).toBeUndefined();
  // Cut into triangles, an outline keeps its area.
  for (const points of Object.values(outlines)) {
    const cut = triangulate(points);
    expect(cut).toHaveLength((points.length - 2) * 3);
    let sum = 0;
    for (let i = 0; i < cut.length; i += 3) sum += flatArea([points[cut[i]], points[cut[i + 1]], points[cut[i + 2]]]);
    expect(round(sum)).toBe(round(flatArea(points)));
  }
});

test('a roof covers any outline: hip, gable, mansard, shed and flat', () => {
  const roof = (points: Pt[], ...props: string[]) => {
    const outputs = value(evaluate(['add /geo/p roof', 'set footprint ' + JSON.stringify(points), 'set overhang 0', ...props].join('\n'))).contexts.geo[0].outputs;
    return outputs.geometry as unknown as Mesh;
  };
  /** The ground a mesh covers, from above: of its faces that look up. */
  const covered = (mesh: Mesh, tone?: number[]) => {
    let sum = 0;
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => mesh.positions.slice(mesh.indices[i + k] * 3, mesh.indices[i + k] * 3 + 3));
      const same = !tone || tone.every((part, k) => Math.abs(mesh.colors[mesh.indices[i] * 3 + k] - part) < 1e-6);
      if (same) sum += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
    }
    return round(sum);
  };
  const tan = Math.tan(30 * Math.PI / 180);
  for (const [name, points] of Object.entries(outlines)) {
    const hip = roof(points, 'set kind hip');
    // Every part of the outline is under the roof once, the roof stays over it, and every face looks out.
    expect([name, covered(hip)]).toEqual([name, round(flatArea(points))]);
    expect(extent(hip, 0)).toEqual([Math.min(...points.map(p => p[0])), Math.max(...points.map(p => p[0]))]);
    expect(facesOut(hip)).toBe(true);
    expect(extent(hip, 2)[0]).toBe(0);
    // A shed is one plane, as high at the back as the outline is deep.
    const shed = roof(points, 'set kind shed', 'set color "#ff0000"', 'set wallColor "#00ff00"');
    expect([name, covered(shed, [1, 0, 0])]).toEqual([name, round(flatArea(points))]);
    expect(facesOut(shed)).toBe(true);
    for (const kind of ['gable', 'mansard', 'flat']) expect([name, kind, facesOut(roof(points, 'set kind ' + kind))]).toEqual([name, kind, true]);
  }
  // Over a rectangle it is the roof the plain node makes: as high, and as wide.
  expect(extent(roof(outlines.rect, 'set kind hip'), 2)[1]).toBeCloseTo(3 * tan, 5);
  expect(extent(roof(outlines.L, 'set kind hip'), 2)[1]).toBeCloseTo(2 * tan, 5);
  expect(extent(roof(outlines.rect, 'set kind shed'), 2)[1]).toBeCloseTo(6 * tan, 5);
  // Eaves hang past the walls and below their tops.
  const eaves = roof(outlines.L, 'set kind hip', 'set overhang 0.4');
  expect(extent(eaves, 0)).toEqual([-0.4, 10.4]);
  expect(extent(eaves, 2)[0]).toBeCloseTo(-0.4 * tan, 5);
  // A gable's ends are the short ends of its wings, upright and in their own colour: an L has two.
  const gable = roof(outlines.L, 'set kind gable', 'set color "#ff0000"', 'set gableColor "#0000ff"');
  expect(covered(gable, [1, 0, 0])).toBe(60);
  expect(covered(gable, [0, 0, 1])).toBe(0);
  expect(painted(gable, [0, 0, 1])).toBe(6);
  // A square has no shorter side: its ridge runs along x, or the way it is told.
  expect(painted(roof(outlines.square, 'set kind gable', 'set gableColor "#0000ff"'), [0, 0, 1])).toBe(6);
  const along = (ridge: string) => extent(roof(outlines.square, 'set kind gable', 'set ridge ' + ridge, 'set color "#ff0000"', 'set gableColor "#0000ff"'), 2)[1];
  expect(along('x')).toBeCloseTo(along('y'), 5);
  // A mansard stops at its rise under a flat top; a flat roof has a low wall round it that follows the outline.
  expect(extent(roof(outlines.U, 'set kind mansard', 'set rise 1.2'), 2)).toEqual([0, 1.2]);
  expect(extent(roof(outlines.U, 'set kind flat', 'set parapet 0.6'), 2)).toEqual([0, 0.6]);
  expect(triangles(roof(outlines.U, 'set kind flat', 'set parapet 0'))).toBe(6);
  for (const [points, wrong] of [[[[0, 0], [4, 0]], 'three or more'], [[[0, 0], [4, 0], [1, 3], [3, 3]], 'crosses itself'], [[[0, 0], [1, 1], [2, 2]], 'encloses no area']] as const) {
    const bad = evaluate('add /geo/p roof\nset footprint ' + JSON.stringify(points));
    expect('diagnostics' in bad && bad.diagnostics[0].message).toContain(wrong);
  }
});

test('a lot can be any outline: a wall for each edge, and a top with its shape', () => {
  const lot = ['set footprint ' + JSON.stringify(outlines.L)];
  const rules = ['Lot = extrude(6) Mass', 'Mass = comp { front: Front | back: Back | left: Left | right: Right | top: Top }'];
  const { points, mesh } = grow(rules, ...lot);
  // Six walls, named by the way each faces, each as long as its edge and as high as the mass. The wall in the
  // L's corner faces forward as the front one does.
  expect(points.map(point => point.symbol).sort()).toEqual(['Back', 'Front', 'Front', 'Left', 'Right', 'Right', 'Top']);
  expect(points.filter(point => point.symbol !== 'Top').map(point => round(point.size[0])).sort((a, b) => a - b)).toEqual([4, 4, 5, 6, 9, 10]);
  expect(points.filter(point => point.symbol !== 'Top').every(point => point.size[1] === 6 && point.normal[1] === 0)).toBe(true);
  // It stands where its corners are, not centred: z runs from 0 to 9, and the front is the edge at the greatest z.
  expect(extent(mesh, 0)).toEqual([0, 10]);
  expect(extent(mesh, 2)).toEqual([0, 9]);
  expect(points.filter(point => point.symbol === 'Front').map(point => point.position.map(round)).sort()).toEqual([[0, 0, 9], [4, 0, 4]]);
  // Six walls of two triangles, and a top of four.
  expect(triangles(mesh)).toBe(6 * 2 + 4);
  expect(facesOut(mesh)).toBe(true);
  // Which walls are fronts: those that face forward, every one, or only the one that faces forward most.
  const fronts = (choice: string) => grow(['Lot = extrude(6) Mass', 'Mass = comp { front: Front | side: Side }'], 'set footprint ' + JSON.stringify(outlines.T), 'set fronts ' + choice)
    .points.filter(point => point.symbol === 'Front').length;
  expect([fronts('facing'), fronts('all'), fronts('one')]).toEqual([3, 8, 1]);
  // A roof on the top is made to the outline; the walls can be split as any wall is.
  const house = grow(['Lot = extrude(6) Mass', 'Mass = comp { side: Wall | top: Roof }', 'Wall = split(y) { ~3: Floor * }', 'Floor = split(x) { ~2: Bay * }'], ...lot,
    'set parts {"Roof": {"type": "c3d::roof", "kind": "hip", "pitch": 30, "overhang": 0}}');
  // Bays about two wide: as many as fit each wall, to the nearest whole one, on each of two floors.
  expect(house.points.filter(point => point.symbol === 'Bay')).toHaveLength(2 * [10, 4, 6, 5, 4, 9].reduce((sum, wall) => sum + Math.round(wall / 2), 0));
  expect(extent(house.mesh, 1)[1]).toBeCloseTo(6 + 2 * Math.tan(30 * Math.PI / 180), 5);
  // A solid with an outline is cut into floors, and left whole it is drawn with its shape: walls, top and underside.
  const floors = grow(['Lot = extrude(6) Mass', 'Mass = split(y) { ~3: Storey * }'], ...lot);
  expect(floors.points.map(point => point.symbol)).toEqual(['Storey', 'Storey']);
  expect(triangles(floors.mesh)).toBe(2 * (6 * 2 + 4 + 4));
  expect(facesOut(floors.mesh)).toBe(true);
  expect(message(['Lot = extrude(6) Mass', 'Mass = split(x) { ~1: A | ~1: B }'], ...lot)).toContain('a shape with an outline is split along y only');
  expect(message(['Lot = extrude(6) slope(1) Mass'], ...lot)).toContain('slope needs a box');
  // With a height the start is the solid itself.
  expect(grow(['Mass = comp { side: Wall }'], ...lot, 'set height 5').points).toHaveLength(6);
  // One shape for the whole of it is the outline standing: not the box round it.
  const mass = grow(rules, ...lot, 'set detail mass').mesh;
  expect(triangles(mass)).toBe(6 * 2 + 4 + 4);
  expect(extent(mass, 1)).toEqual([0, 6]);
  // Either way round, the same.
  expect(grow(rules, 'set footprint ' + JSON.stringify([...outlines.L].reverse())).points.map(point => point.symbol).sort()).toEqual(points.map(point => point.symbol).sort());
  for (const [given, wrong] of [['[[0,0],[4,0]]', '3 to 200'], ['[[0,0],[4,0],[1,3],[3,3]]', 'crosses itself'], ['[[0,0],[4,0],["a",1]]', '3 to 200']] as const) {
    expect(message(rules, 'set footprint ' + given)).toContain(wrong);
  }
  expect(message(rules, ...lot, 'set fronts some')).toContain('fronts must be one of facing, all, one');
});

test('inset draws a shape in from its edges', () => {
  const lot = ['set footprint ' + JSON.stringify(outlines.L)];
  // A rectangle stays one, smaller all round.
  const plain = grow(['Lot = inset(1) Yard'], 'set width 10', 'set depth 6').points[0];
  expect(plain.size.map(round)).toEqual([8, 4, 0]);
  expect(plain.position.map(round)).toEqual([-4, 0, 2]);
  // An L drawn in by one: its arms two narrower, the box round it two smaller each way.
  const drawn = grow(['Lot = inset(1) extrude(3) Mass', 'Mass = comp { side: Wall | top: Top }'], ...lot);
  expect(drawn.points.filter(point => point.symbol === 'Wall').map(point => round(point.size[0])).sort((a, b) => a - b)).toEqual([2, 2, 5, 6, 7, 8]);
  expect(extent(drawn.mesh, 0)).toEqual([1, 9]);
  expect(extent(drawn.mesh, 2)).toEqual([1, 8]);
  // A tower in tiers: each standing on the one below, drawn in.
  const tiers = grow(['Lot = extrude(4) Tier', 'Tier = comp { side: Wall | top: Up }', 'Up ? w > 9 = inset(1) extrude(4) Tier', 'Up = Cap'], ...lot);
  expect(extent(tiers.mesh, 1)[1]).toBe(8);
  expect(tiers.points.filter(point => point.symbol === 'Cap')).toHaveLength(1);
  // Drawn in past its middle nothing is left, and no inset is the shape as it was.
  expect(grow(['Lot = inset(3) extrude(3) Mass'], ...lot).points).toHaveLength(0);
  expect(grow(['Lot = inset(0) extrude(3) Mass'], ...lot).mesh).toEqual(grow(['Lot = extrude(3) Mass'], ...lot).mesh);
  expect(message(['Lot = inset(0 - 1) Yard'], ...lot)).toContain('an inset cannot be below 0');
  expect(message(['Lot = inset(1, 2) Yard'], ...lot)).toContain('inset takes one length');
});

test('a building of a kind stands on a footprint, wired in or written out', () => {
  const corners = [[0, 0], [30, 0], [30, 12], [18, 12], [18, 24], [0, 24]];
  const made = (...props: string[]) => {
    const outputs = value(evaluate(['add /geo/b building', 'set kind warehouse', 'set seed 2', ...props].join('\n'))).contexts.geo[0].outputs;
    return { mesh: outputs.geometry as unknown as Mesh, points: outputs.points as unknown as Point[] };
  };
  const plain = made(), shaped = made('set footprint ' + JSON.stringify(corners), 'set fronts all');
  // It is as wide and as deep as the footprint, and stands on it.
  // It stands on the footprint, where its corners are: nothing but what stands out from a wall is past them.
  for (const [axis, far] of [[0, 30], [2, 24]] as const) {
    const [low, high] = extent(shaped.mesh, axis);
    expect(low <= 0 && low > -3 && high >= far && high < far + 3).toBe(true);
  }
  // The seed still picks the same colours and the same number of floors.
  expect(extent(shaped.mesh, 1)[1]).toBeCloseTo(extent(plain.mesh, 1)[1], 5);
  expect(shaped.mesh.colors.slice(0, 3)).toEqual(plain.mesh.colors.slice(0, 3));
  // With every wall a front there are more pieces than on the plain lot, whose sides are plainer.
  expect(shaped.points.length).toBeGreaterThan(plain.points.length);
  // Wired from a footprint node it is the same as written out.
  const wired = value(evaluate(['add /geo/lot footprint', 'set plan L', 'set width 30', 'set depth 24', 'set wingWidth 18', 'set wingDepth 12',
    'add /geo/b building', 'set kind warehouse', 'set seed 2', 'set fronts all', 'connect /geo/lot/footprint /geo/b/footprint'].join('\n'))).contexts.geo;
  const building = wired.find(node => node.path === '/geo/b')!.outputs.geometry as unknown as Mesh;
  expect(triangles(building)).toBe(triangles(shaped.mesh));
  // Every kind stands on an outline without complaint, at every level of detail.
  for (const kind of Object.keys(buildingKinds)) {
    for (const detail of ['full', 'panels', 'mass']) {
      const result = evaluate(['add /geo/b building', 'set kind ' + kind, 'set footprint ' + JSON.stringify(corners), 'set detail ' + detail].join('\n'));
      expect([kind, detail, 'diagnostics' in result ? result.diagnostics[0].message : '']).toEqual([kind, detail, '']);
    }
  }
});

const flatInside = (point: readonly number[], ring: readonly (readonly number[])[]) => {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    if ((ring[i][1] > point[1]) !== (ring[j][1] > point[1]) && point[0] < (ring[j][0] - ring[i][0]) * (point[1] - ring[i][1]) / (ring[j][1] - ring[i][1]) + ring[i][0]) inside = !inside;
  }
  return inside;
};
/** A square court in the middle of a square lot, and two courts in a long one. */
const courts = {
  one: [[[0, 0], [20, 0], [20, 20], [0, 20]], [[6, 6], [14, 6], [14, 14], [6, 14]]] as Pt[][],
  two: [[[0, 0], [40, 0], [40, 16], [0, 16]], [[5, 4], [15, 4], [15, 12], [5, 12]], [[24, 5], [34, 5], [34, 11], [24, 11]]] as Pt[][],
  // The court beside the notch of an L, where a cut to the outline has corners in its way.
  notch: [[[0, 0], [24, 0], [24, 10], [12, 10], [12, 24], [0, 24]], [[3, 13], [9, 13], [9, 20], [3, 20]]] as Pt[][],
};
const openArea = (loops: Pt[][]) => Math.abs(flatArea(loops[0])) - loops.slice(1).reduce((sum, hole) => sum + Math.abs(flatArea(hole)), 0);

test('triangulate fills an outline and leaves its holes empty', () => {
  const check = (name: string, loops: Pt[][]) => {
    const all = loops.flat(), cut = triangulate(loops[0], loops.slice(1));
    let sum = 0;
    for (let i = 0; i < cut.length; i += 3) {
      const [a, b, c] = [all[cut[i]], all[cut[i + 1]], all[cut[i + 2]]];
      const area = ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
      // Every triangle runs anticlockwise, and its middle is in no hole.
      expect([name, area > 1e-9]).toEqual([name, true]);
      const middle: Pt = [(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3];
      expect([name, loops.slice(1).some(hole => flatInside(middle, hole))]).toEqual([name, false]);
      sum += area;
    }
    expect([name, round(sum)]).toEqual([name, round(openArea(loops))]);
    // A hole of four corners joined to the outline adds two corners and so two triangles: n + 2h - 2 in all.
    expect([name, cut.length / 3]).toEqual([name, all.length + 2 * (loops.length - 1) - 2]);
  };
  for (const [name, loops] of Object.entries(courts)) check(name, loops);
  // Holes given either way round, and a hole with a slanted side.
  check('turned', [courts.one[0], [...courts.one[1]].reverse()]);
  check('slanted', [[[0, 0], [12, 0], [12, 12], [0, 12]], [[3, 3], [9, 4], [8, 9], [4, 8]]]);
  // By chance: a grid of holes of chance sizes in a rectangle, some left out.
  let state = 7;
  const chance = () => (state = (state * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let run = 0; run < 120; run++) {
    const across = 1 + Math.floor(chance() * 4), down = 1 + Math.floor(chance() * 3), holes: Pt[][] = [];
    for (let i = 0; i < across; i++) {
      for (let j = 0; j < down; j++) {
        if (chance() < 0.25) continue;
        const x = i * 10 + 1 + chance() * 3, y = j * 10 + 1 + chance() * 3, w = 1 + chance() * 4, h = 1 + chance() * 4, lean = chance() * 1.5;
        holes.push([[x, y], [x + w, y + lean], [x + w - lean, y + h], [x, y + h]]);
      }
    }
    check('chance ' + run, [[[0, 0], [across * 10, 0], [across * 10, down * 10], [0, down * 10]], ...holes]);
  }
});

test('a footprint can have courtyards: walls that face into each, and a top that leaves it open', () => {
  const rules = ['Lot = extrude(6) Mass', 'Mass = comp { front: Front | side: Side | court: Court | top: Top }'];
  const { points, mesh } = grow(rules, 'set footprint ' + JSON.stringify(courts.one));
  // Four walls outside and four round the court, each court wall 8 long and facing the court's middle.
  const walls = points.filter(point => point.symbol === 'Court');
  expect(points.map(point => point.symbol).sort()).toEqual(['Court', 'Court', 'Court', 'Court', 'Front', 'Side', 'Side', 'Side', 'Top']);
  expect(walls.map(point => round(point.size[0]))).toEqual([8, 8, 8, 8]);
  for (const wall of walls) {
    const middle = [0, 1, 2].map(k => wall.position[k] + wall.tangent[k] * 4);
    expect(round((10 - middle[0]) * wall.normal[0] + (10 - middle[2]) * wall.normal[2])).toBe(4);
  }
  // The top is the lot less the court, and so is the underside; every face looks out.
  const level = (y: number) => {
    let sum = 0;
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => mesh.positions.slice(mesh.indices[i + k] * 3, mesh.indices[i + k] * 3 + 3));
      if ([a, b, c].every(p => Math.abs(p[1] - y) < 1e-9)) sum += Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) / 2;
    }
    return round(sum);
  };
  expect(level(6)).toBe(400 - 64);
  expect(facesOut(mesh)).toBe(true);
  // Without a `court` rule the court's walls are sides. With two courts there are eight.
  expect(grow(['Lot = extrude(6) Mass', 'Mass = comp { front: Front | side: Side }'], 'set footprint ' + JSON.stringify(courts.one)).points.filter(point => point.symbol === 'Side')).toHaveLength(7);
  expect(grow(rules, 'set footprint ' + JSON.stringify(courts.two)).points.filter(point => point.symbol === 'Court')).toHaveLength(8);
  // Drawn in from its edges, the lot is smaller and the court wider.
  const drawn = grow(['Lot = inset(1) extrude(3) Mass', 'Mass = comp { side: Side | court: Court }'], 'set footprint ' + JSON.stringify(courts.one)).points;
  expect(drawn.filter(point => point.symbol === 'Side').map(point => round(point.size[0]))).toEqual([18, 18, 18, 18]);
  expect(drawn.filter(point => point.symbol === 'Court').map(point => round(point.size[0]))).toEqual([10, 10, 10, 10]);
  // As one mass it is the footprint standing, court and all: eight walls, and the two faces of sixteen corners.
  expect(triangles(grow(rules, 'set footprint ' + JSON.stringify(courts.one), 'set detail mass').mesh)).toBe(8 * 2 + 2 * 8);
  // A courtyard has to be inside the lot and clear of everything else.
  const wrong = (court: Pt[], ...more: Pt[][]) => message(rules, 'set footprint ' + JSON.stringify([courts.one[0], court, ...more]));
  expect(wrong([[15, 6], [25, 6], [25, 14], [15, 14]])).toContain('a courtyard must lie inside the footprint');
  expect(wrong([[0, 6], [8, 6], [8, 14], [0, 14]])).toContain('a courtyard must lie inside the footprint');
  expect(wrong([[2, 2], [8, 2], [8, 8], [2, 8]], [[6, 6], [12, 6], [12, 12], [6, 12]])).toContain('clear of its edge and of the other courtyards');
  expect(wrong([[2, 2], [18, 2], [18, 18], [2, 18]], [[6, 6], [12, 6], [12, 12], [6, 12]])).toContain('clear of its edge and of the other courtyards');
  expect(wrong([[6, 6], [14, 6], [10, 6]])).toContain('a courtyard of the footprint encloses no area');
});

test('a shed roof over an outline hangs past the walls, and into a courtyard, by its overhang', () => {
  const roof = (loops: Pt[][], over: number) => value(evaluate(['add /geo/p roof', 'set kind shed', 'set pitch 20', 'set color "#ff0000"',
    'set footprint ' + JSON.stringify(loops), 'set overhang ' + over].join('\n'))).contexts.geo[0].outputs.geometry as unknown as Mesh;
  const ell: Pt[] = [[0, 0], [10, 0], [10, 6], [6, 6], [6, 10], [0, 10]], yard: Pt[][] = [[[0, 0], [12, 0], [12, 10], [0, 10]], [[4, 3], [4, 7], [8, 7], [8, 3]]];
  const around = (loop: Pt[]) => loop.reduce((sum, a, i) => sum + Math.hypot(loop[(i + 1) % loop.length][0] - a[0], loop[(i + 1) % loop.length][1] - a[1]), 0);
  const tan = Math.tan(20 * Math.PI / 180);
  for (const loops of [[ell], yard]) {
    for (const over of [0, 0.4]) {
      const mesh = roof(loops, over);
      let covered = 0, low = Infinity;
      for (let i = 0; i < mesh.indices.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map(k => mesh.positions.slice(mesh.indices[i + k] * 3, mesh.indices[i + k] * 3 + 3));
        if (mesh.colors[mesh.indices[i] * 3] < 0.99 || mesh.colors[mesh.indices[i] * 3 + 1] > 0.01) continue;
        covered += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
        // Every corner of the roof is on the one plane, which climbs from the front edge of the eaves.
        for (const corner of [a, b, c]) { expect(corner[2]).toBeCloseTo((corner[1] + over) * tan, 6); low = Math.min(low, corner[2]); }
      }
      // Square corners: the outline grown by the overhang covers its own area and a strip along every wall, and a
      // courtyard loses a strip along each of its walls.
      expect(covered).toBeCloseTo(openArea(loops) + over * loops.reduce((sum, loop) => sum + around(loop), 0) + (loops.length > 1 ? 0 : 4 * over * over), 6);
      expect(low).toBeCloseTo(0, 6);
      // The walls go up to the roof and no further: the front wall by what the eaves climb before reaching it.
      const walls: number[] = [];
      for (let i = 0; i < mesh.positions.length; i += 3) if (mesh.colors[i + 1] > 0.01) walls.push(mesh.positions[i + 2] - (mesh.positions[i + 1] + over) * tan);
      expect(Math.max(...walls)).toBeCloseTo(0, 6);
      expect(facesOut(mesh)).toBe(true);
    }
  }
});

test('a deck stands against a wall: a floor on posts, a railing with a gap for its steps', () => {
  const deck = (...props: string[]) => part('c3d::deck', ...props);
  const box = (mesh: Mesh) => [0, 1, 2].map(axis => extent(mesh, axis).map(round));
  // As it comes: 4 wide, its floor 2.6 up and 2.6 out, the rail 1 above that, and posts to the ground.
  const plain = deck();
  expect(box(plain)).toEqual([[-0.03, 4.03], [0, 3.64], [0, 2.63]]);
  expect(facesOut(plain)).toBe(true);
  // The floor is boards: the faces that look up at floor height cover the deck, less the gaps between boards.
  const floor = (mesh: Mesh, height: number) => {
    let sum = 0;
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => mesh.positions.slice(mesh.indices[i + k] * 3, mesh.indices[i + k] * 3 + 3));
      if ([a, b, c].some(corner => Math.abs(corner[1] - height) > 1e-6)) continue;
      sum += Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) / 2;
    }
    return sum;
  };
  expect(floor(plain, 2.6)).toBeGreaterThan(4 * 2.6 * 0.9);
  expect(floor(plain, 2.6)).toBeLessThan(4.06 * 2.63);
  // Steps run down to the ground from the front or from a side, as far out as their treads take them.
  const front = deck('set stairs "front"'), left = deck('set stairs "left"'), right = deck('set stairs "right"');
  expect(extent(front, 2)[1]).toBeGreaterThan(2.6 + 13 * 0.28);
  expect(extent(left, 0)[0]).toBeLessThan(-13 * 0.28);
  expect(extent(right, 0)[1]).toBeGreaterThan(4 + 13 * 0.28);
  for (const mesh of [front, left, right]) { expect(facesOut(mesh)).toBe(true); expect(extent(mesh, 1)[0]).toBe(0); }
  // The railing leaves a gap where they come up: nothing stands above the floor across the middle of the front.
  const across = (mesh: Mesh) => {
    let n = 0;
    for (let i = 0; i < mesh.positions.length; i += 3) if (mesh.positions[i] > 1.5 && mesh.positions[i] < 2.5 && mesh.positions[i + 1] > 2.65 && mesh.positions[i + 2] < 2.59) n++;
    return n;
  };
  expect(across(plain)).toBeGreaterThan(0);
  expect(across(front)).toBe(0);
  // No rail, a low deck with no posts to the ground, a skirt, and other balusters.
  expect(round(extent(deck('set rail 0'), 1)[1])).toBe(2.6);
  expect(extent(deck('set height 0.4'), 1)[0]).toBeGreaterThan(0.1);
  expect(triangles(deck('set skirt 1'))).toBeGreaterThan(triangles(plain));
  expect(triangles(deck('set kind "turned"'))).toBeGreaterThan(triangles(plain));
  expect(painted(deck('set skirtColor "#ff0000"', 'set skirt 1'), [1, 0, 0])).toBeGreaterThan(0);
  expect(painted(deck('set color "#ff0000"', 'set frameColor "#00ff00"'), [1, 0, 0])).toBeGreaterThan(0);
  // More posts on a longer deck; and a wrong choice is refused by name.
  expect(triangles(deck('set width 12'))).toBeGreaterThan(triangles(plain));
  expect(message(['Lot = Part'], 'set parts {"Part": {"type": "c3d::deck", "stairs": "back"}}')).toContain('stairs must be one of none, front, left, right');
});

test('a fence runs along its piece on posts, of four kinds, with a gate', () => {
  const fence = (...props: string[]) => part('c3d::fence', ...props);
  const plain = fence();
  // As it comes: pickets 6 long and 1.1 high, the posts a little higher, thin, and standing on the ground.
  expect(extent(plain, 0).map(round)).toEqual([0, 6]);
  expect(extent(plain, 1)[0]).toBe(0);
  expect(extent(plain, 1)[1]).toBeGreaterThan(1.1);
  expect(extent(plain, 1)[1]).toBeLessThan(1.3);
  expect(extent(plain, 2)[1] - extent(plain, 2)[0]).toBeLessThan(0.2);
  expect(facesOut(plain)).toBe(true);
  // Each kind is its own shape, and the same length whatever it is made of.
  const sizes = ['picket', 'board', 'rail', 'iron'].map(kind => {
    const mesh = fence(`set kind "${kind}"`);
    expect([kind, ...extent(mesh, 0).map(round)]).toEqual([kind, 0, 6]);
    expect([kind, facesOut(mesh)]).toEqual([kind, true]);
    return triangles(mesh);
  });
  expect(new Set(sizes).size).toBe(4);
  expect(sizes[2]).toBeLessThan(300);
  // Pickets closer together are more pickets; posts closer together are more posts.
  expect(triangles(fence('set spacing 0.02'))).toBeGreaterThan(triangles(plain));
  expect(triangles(fence('set kind "rail"', 'set bay 1'))).toBeGreaterThan(sizes[2]);
  // A gate hangs in the middle between two taller posts, clear of the fence each side, in its own colour.
  const gated = fence('set gate 1', 'set gateColor "#ff0000"', 'set postColor "#00ff00"');
  expect(extent(gated, 1)[1]).toBeGreaterThan(extent(plain, 1)[1] + 0.1);
  const red: number[] = [];
  for (let i = 0; i < gated.colors.length; i += 3) if (gated.colors[i] > 0.99 && gated.colors[i + 1] < 0.01) red.push(gated.positions[i]);
  expect(red.length).toBeGreaterThan(0);
  expect(Math.min(...red)).toBeGreaterThanOrEqual(2.5);
  expect(Math.max(...red)).toBeLessThanOrEqual(3.5);
  expect(painted(gated, [0, 1, 0])).toBeGreaterThan(0);
  // A gate wider than the fence has room for is fitted to it, and a wrong kind is refused by name.
  expect(extent(fence('set width 2', 'set gate 5'), 0).map(round)).toEqual([0, 2]);
  expect(message(['Lot = extrude(1) Mass', 'Mass = comp { front: Part }'], 'set parts {"Part": {"type": "c3d::fence", "kind": "hedge"}}')).toContain('kind must be one of picket, board, rail, iron');
});

test('the flats can have a deck at the back, as an option', () => {
  const flats = (params: string) => value(evaluate(['add /geo/b building', 'set kind "contemporary"', 'set seed 2', 'set params ' + params].join('\n')))
    .contexts.geo[0].outputs.geometry as unknown as Mesh;
  const without = flats('{}'), decked = flats('{"deck": 1}');
  // The deck stands out behind the building, which is otherwise the same size, and down to the ground.
  expect(extent(decked, 2)[0]).toBeLessThan(extent(without, 2)[0] - 2.5);
  expect(extent(decked, 2)[1]).toBe(extent(without, 2)[1]);
  expect(extent(decked, 1)).toEqual(extent(without, 1));
  expect(triangles(decked)).toBeGreaterThan(triangles(without) + 500);
  expect(triangles(flats('{"deck": 0}'))).toBe(triangles(without));
});

test('a roof over an outline has dormers on the slopes that look out, where there is room', () => {
  const roof = (shape: string, ...props: string[]) => value(evaluate(['add /geo/p roof', shape, 'set overhang 0', 'set pitch 40', ...props].join('\n')))
    .contexts.geo[0].outputs.geometry as unknown as Mesh;
  const outline = (loops: Pt[] | Pt[][]) => 'set footprint ' + JSON.stringify(loops);
  const added = (shape: string, kind: string, count: number, ...props: string[]) =>
    (roof(shape, 'set kind ' + kind, 'set dormers ' + count, ...props).indices.length - roof(shape, 'set kind ' + kind, ...props).indices.length) / 3;
  // A gable over a rectangle given as an outline: the two slopes get them and the ends that stand do not, as on
  // the rectangle itself.
  const one = added('set width 20\nset depth 8', 'gable', 1) / 2;
  expect(one).toBeGreaterThan(20);
  expect(added(outline([[0, 0], [20, 0], [20, 8], [0, 8]]), 'gable', 2, 'set ridge "x"')).toBe(4 * one);
  // A hip has them on its ends too where its ends are wide enough, and asking for more than fit gives what fits.
  expect(added(outline([[0, 0], [20, 0], [20, 12], [0, 12]]), 'hip', 2)).toBe(8 * one);
  expect(added(outline([[0, 0], [20, 0], [20, 6.5], [0, 6.5]]), 'hip', 2)).toBe(4 * one);
  expect(added(outline([[0, 0], [5, 0], [5, 4], [0, 4]]), 'hip', 40)).toBe(0);
  const most = added(outline([[0, 0], [20, 0], [20, 12], [0, 12]]), 'hip', 40) / one;
  expect(most).toBeGreaterThan(8);
  expect(most).toBeLessThan(40);
  const ell: Pt[] = [[0, 0], [12, 0], [12, 7], [7, 7], [7, 13], [0, 13]], yard: Pt[][] = [[[0, 0], [16, 0], [16, 14], [0, 14]], [[5, 5], [5, 9], [11, 9], [11, 5]]];
  for (const kind of ['hip', 'gable', 'mansard']) {
    for (const loops of [[ell], yard]) {
      const mesh = roof(outline(loops), 'set kind ' + kind, 'set dormers 3');
      expect(added(outline(loops), kind, 3) / one).toBeGreaterThanOrEqual(4);
      expect(facesOut(mesh)).toBe(true);
      // Every dormer stands on the roof: nothing of it is over the lot's edge by more than its own eaves, over
      // a notch, or over a courtyard.
      const grown = loops[0].map(([x, y]): Pt => [x + Math.sign(x - 6) * 0.2, y + Math.sign(y - 6) * 0.2]);
      for (let i = 0; i < mesh.positions.length; i += 3) {
        const at: Pt = [mesh.positions[i], mesh.positions[i + 1]];
        if (loops.length === 1 && at[0] > 7.2 && at[1] > 7.2) throw new Error(`${kind}: a corner over the notch at ${at}`);
        expect(loops.slice(1).some(hole => flatInside(at, hole.map(([x, y]): Pt => [x + Math.sign(8 - x) * 0.01, y + Math.sign(7 - y) * 0.01])))).toBe(false);
        expect(Math.min(at[0], at[1])).toBeGreaterThan(-0.2);
        expect(at[0]).toBeLessThan(Math.max(...grown.map(corner => corner[0])));
        expect(at[1]).toBeLessThan(Math.max(...grown.map(corner => corner[1])));
      }
    }
  }
});

test('a roof leaves a courtyard open, and a building of any kind stands round one', () => {
  const roof = (loops: Pt[][], ...props: string[]) => value(evaluate(['add /geo/p roof', 'set footprint ' + JSON.stringify(loops), 'set overhang 0', ...props].join('\n')))
    .contexts.geo[0].outputs.geometry as unknown as Mesh;
  /** The ground the faces that look up cover, and whether any of them lies over a court. */
  const over = (mesh: Mesh, loops: Pt[][], tone?: number[]) => {
    let sum = 0, court = false;
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => mesh.positions.slice(mesh.indices[i + k] * 3, mesh.indices[i + k] * 3 + 3));
      if (mesh.normals[mesh.indices[i] * 3 + 2] < 0.05) continue;
      if (tone && !tone.every((part, k) => Math.abs(mesh.colors[mesh.indices[i] * 3 + k] - part) < 1e-6)) continue;
      sum += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2;
      if (loops.slice(1).some(hole => flatInside([(a[0] + b[0] + c[0]) / 3, (a[1] + b[1] + c[1]) / 3], hole))) court = true;
    }
    return [round(sum), court];
  };
  for (const [name, loops] of Object.entries(courts)) {
    for (const kind of ['hip', 'gable', 'shed', 'mansard']) {
      const mesh = roof(loops, 'set kind ' + kind, 'set color "#ff0000"');
      // The roof covers the lot less its courts, once, and nothing of it is over a court.
      expect([name, kind, ...over(mesh, loops, kind === 'mansard' ? undefined : [1, 0, 0])]).toEqual([name, kind, round(openArea(loops)), false]);
      expect([name, kind, facesOut(mesh)]).toEqual([name, kind, true]);
    }
    // A flat roof's deck is the same, and its low wall runs round the court too, under its metal cap.
    const flat = roof(loops, 'set kind flat', 'set color "#ff0000"', 'set wallColor "#0000ff"', 'set capColor "#00ff00"');
    expect([name, ...over(flat, loops, [1, 0, 0])]).toEqual([name, round(openArea(loops)), false]);
    expect(over(flat, loops, [0, 1, 0])[0]).toBeGreaterThan(0.2 * loops.flat().length);
  }
  // A hip round a square court rises to a ridge half way between the wall and the court: 3 from each, at 30 degrees.
  expect(extent(roof(courts.one, 'set kind hip', 'set pitch 30'), 2)[1]).toBeCloseTo(3 * Math.tan(30 * Math.PI / 180), 6);
  // Every kind, at every level of detail.
  for (const kind of Object.keys(buildingKinds)) {
    for (const detail of ['full', 'panels', 'mass']) {
      const outputs = value(evaluate(['add /geo/b building', 'set kind ' + kind, 'set seed 2', 'set detail ' + detail,
        'set footprint ' + JSON.stringify([[[0, 0], [36, 0], [36, 30], [0, 30]], [[12, 10], [24, 10], [24, 20], [12, 20]]])].join('\n'))).contexts.geo[0].outputs;
      expect([kind, detail, (outputs.geometry as unknown as Mesh).indices.length > 0]).toEqual([kind, detail, true]);
    }
  }
});

test('the courtyards example evaluates', () => {
  const text = readFileSync(resolve(__dirname, '../../../docs/examples/courtyards.c3d'), 'utf8');
  const geo = value(evaluateFrame(value(compileScene({ path: 'courtyards.c3d', text }, { contexts })), 0)).contexts.geo;
  // Two kinds round courtyards, and one set of rules under four roofs.
  expect(geo.filter(entry => entry.type === 'c3d::building')).toHaveLength(2);
  const roofed = geo.filter(entry => entry.type === 'c3d::buildingGrammar');
  expect(roofed).toHaveLength(4);
  for (const entry of roofed) {
    // An arcade round the court: its four walls, two floors, each wall cut into arches with glass in them.
    const points = entry.outputs.points as unknown as Point[];
    expect(points.filter(point => point.symbol === 'Door').length).toBeGreaterThanOrEqual(2 * (2 * 5 + 2 * 5));
    expect((entry.outputs.glass as unknown as Mesh).indices.length).toBeGreaterThan(0);
  }
});

test('place puts a rectangle on a flat shape, and keeps it on a shape with an outline', () => {
  const top = (place: string, ...props: string[]) => grow(['Lot = extrude(4) Mass', 'Mass = comp { top: Top }', `Top = Roof [ ${place} Thing ]`], ...props)
    .points.filter(point => point.symbol === 'Thing').map(point => [...point.position, ...point.size].map(round));
  // On a rectangle it is what move and size make: its corner so far along, and so far back from the front.
  expect(top('place(2, 3, 1.5, 1)', 'set width 10', 'set depth 8')).toEqual(top('move(2, 3, 0) size(1.5, 1, 0)', 'set width 10', 'set depth 8'));
  expect(top('place(2, 3, 1.5, 1)', 'set width 10', 'set depth 8')).toEqual([[-3, 4, 1, 1.5, 1, 0]]);
  // On an L: where it is wholly on the shape it stays; in the notch it moves to the nearest place on the shape.
  const lot = 'set footprint ' + JSON.stringify(outlines.L), on = (x: number, z: number) => flatInside([x, z], outlines.L);
  expect(top('place(1, 1, 2, 2)', lot)).toEqual([[1, 4, 8, 2, 2, 0]]);
  const [moved] = top('place(6, 1, 2, 2)', lot);
  expect([moved[3], moved[4]]).toEqual([2, 2]);
  // Its four corners are on the L (the piece runs back from its corner, toward lesser z), and it went no further than it had to.
  expect([[0.01, -0.01], [1.99, -0.01], [1.99, -1.99], [0.01, -1.99]].every(([dx, dz]) => on(moved[0] + dx, moved[2] + dz))).toBe(true);
  expect(Math.hypot(moved[0] - 6, moved[2] - 8)).toBeLessThan(4.6);
  // Too big for any place, it is made smaller until it fits; with nowhere at all it is left out.
  const [shrunk] = top('place(0, 0, 9, 9)', lot);
  expect(shrunk[3]).toBeLessThan(9);
  expect(shrunk[3]).toBeGreaterThan(3);
  expect(top('place(0, 0, 0 - 1, 2)', lot)).toEqual([]);
  // It keeps clear of a courtyard.
  const [court] = top('place(9, 9, 2, 2)', 'set footprint ' + JSON.stringify(courts.one));
  expect(court[0] + 2 <= 6 + 1e-9 || court[0] >= 14 - 1e-9 || court[2] <= 6 + 1e-9 || court[2] - 2 >= 14 - 1e-9).toBe(true);
  // Extruded, it is a mass standing on the top, to be taken apart like any other.
  const stood = grow(['Lot = extrude(4) Mass', 'Mass = comp { top: Top }', 'Top = Roof [ place(1, 1, 2, 3) extrude(2.5) Box ]', 'Box = comp { front: BoxFront | side: BoxSide | top: BoxTop }'],
    'set width 10', 'set depth 8').points.filter(point => point.symbol.startsWith('Box'));
  expect(stood.map(point => [point.symbol, ...point.size.map(round)])).toEqual(expect.arrayContaining([['BoxFront', 2, 2.5, 0], ['BoxSide', 3, 2.5, 0], ['BoxTop', 2, 3, 0]]));
  expect(stood.find(point => point.symbol === 'BoxFront')!.normal.map(round)).toEqual([0, 0, 1]);
  expect(stood.find(point => point.symbol === 'BoxTop')!.position.map(round)).toEqual([-4, 6.5, 3]);
  expect(message(['Box = place(1, 1, 1, 1) A'], ...box)).toContain('place needs a flat shape');
  expect(message(['Box = place(1, 1) A'], ...box)).toContain('place takes a place and a size');
});

test('a square front can hide a ridge: one cornice to the street, a flat roof or a roof of two slopes behind it', () => {
  const house = (kind: string, ridge: number, more: Record<string, number> = {}) => value(evaluate(['add /geo/b building', 'set kind ' + kind, 'set seed 4', 'set params ' + JSON.stringify({ ridge, stack: 0, rear: 3.5, reroof: 0, ...more })].join('\n'))).contexts.geo[0].outputs;
  for (const kind of ['italianate', 'victorian']) {
    const flat = house(kind, 0), hidden = house(kind, 0.7);
    const names = (built: typeof flat) => new Set((built.points as unknown as Point[]).map(point => point.symbol));
    expect([kind, names(flat).has('LowGable'), [...names(flat)].some(name => /^Gravel[LR]$/.test(name))]).toEqual([kind, false, true]);
    expect([kind, names(hidden).has('LowGable'), names(hidden).has('LowEnd'), [...names(hidden)].some(name => /^Gravel[LR]$/.test(name))]).toEqual([kind, true, true, false]);
    // From the street they are as high as each other, to the top of the cornice; the ridge is below that.
    const top = (built: typeof flat, symbol: string) => Math.max(...(built.points as unknown as Point[]).filter(point => point.symbol === symbol).map(point => point.position[1] + point.size[1]));
    expect(top(hidden, 'Cornice')).toBeCloseTo(top(flat, 'Cornice'), 6);
    // With no chimney and nothing standing over the bay, nothing of the house with the ridge is higher than the
    // low wall round the flat roof of the other.
    const bare = { stack: 3, gablet: 0 };
    expect(extent(house(kind, 0.7, bare).geometry as unknown as Mesh, 1)[1]).toBeLessThanOrEqual(extent(house(kind, 0, bare).geometry as unknown as Mesh, 1)[1]);
  }
  // A recovered roof is another roof: a white sheet under a new cap.
  expect((house('italianate', 0, { reroof: 1 }).points as unknown as Point[]).some(point => /^White[LR]$/.test(point.symbol))).toBe(true);
});

test('a flat roof falls to a drain and has a covering; what stands on it is where the rooms under it are', () => {
  const roof = (...props: string[]) => value(evaluate(['add /geo/p roof', 'set kind flat', 'set width 8', 'set depth 12', 'set parapet 0.3', ...props].join('\n'))).contexts.geo[0].outputs.geometry as unknown as Mesh;
  const plain = roof(), count = (mesh: Mesh) => mesh.indices.length / 3;
  // The fall lifts the front edge; a drain is a spout past the back wall; every covering adds its laps or seams.
  expect(count(roof('set fall 0.14'))).toBe(count(plain));
  expect(extent(roof('set drain 0.1'), 1)[1]).toBeCloseTo(12.14, 6);
  for (const finish of ['gravel', 'mineral', 'membrane']) expect([finish, count(roof('set finish ' + finish)) > count(plain)]).toEqual([finish, true]);
  // Age is dirt at the low edge and patches: more of them the older it is. The same roof is the same roof.
  expect(count(roof('set finish mineral', 'set age 1'))).toBeGreaterThan(count(roof('set finish mineral', 'set age 0.3')));
  expect(roof('set finish mineral', 'set age 1')).toEqual(roof('set finish mineral', 'set age 1'));
  expect(() => roof('set finish thatch')).toThrow('finish must be one of plain, gravel, mineral, membrane');
  // A pitched roof's courses, gutters and glazing bars are more of it.
  const gable = (...props: string[]) => value(evaluate(['add /geo/p roof', 'set kind gable', ...props].join('\n'))).contexts.geo[0].outputs.geometry as unknown as Mesh;
  for (const more of ['set courses 0.3', 'set gutter 1', 'set bars 4']) expect([more, count(gable(more)) > count(gable())]).toEqual([more, true]);

  const house = (params: Record<string, number>) => (value(evaluate(['add /geo/b building', 'set kind edwardian', 'set seed 3', 'set width 8', 'set depth 15',
    'set params ' + JSON.stringify({ light: 1, stack: 0, roofdeck: 0, solar: 0, reroof: 0, rear: 3.5, ...params })].join('\n'))).contexts.geo[0].outputs.points as unknown as Point[]);
  const at = (points: Point[], symbol: string) => points.filter(point => point.symbol === symbol).map(point => point.position[0]);
  // The skylight is over the stair, on the side the door is; the parlour's chimney on the other. Mirror the house
  // and they change sides.
  const one = house({ flip: 0 }), other = house({ flip: 1 });
  expect(Math.sign(at(one, 'Lantern')[0])).toBe(-Math.sign(at(other, 'Lantern')[0]));
  expect(Math.sign(at(one, 'Chimney')[0])).toBe(-Math.sign(at(one, 'Lantern')[0]));
  // The vents are over the kitchen and the bathroom, at the back, on the side of the house's hand.
  expect(Math.sign(at(house({ hand: 0 }), 'Vent')[0])).toBe(-Math.sign(at(house({ hand: 1 }), 'Vent')[0]));
  // History: the covering, the chimney's fate, a way up, a deck, panels. An untouched roof has none of the last three.
  const names = (points: Point[]) => new Set(points.map(point => point.symbol));
  expect(['PentRoof', 'TerraceRail', 'Cell', 'HatchBox'].filter(name => names(one).has(name))).toEqual([]);
  expect(['PentRoof', 'TerraceRail', 'Cell'].filter(name => names(house({ roofdeck: 1, solar: 1, reroof: 0.7 })).has(name))).toEqual(['PentRoof', 'TerraceRail', 'Cell']);
  expect([...names(house({ reroof: 0.1 }))].some(name => /^Gravel/.test(name))).toBe(true);
  expect([...names(house({ reroof: 0.95, stack: 1.8 }))].filter(name => /^White|^Stub$|^Cowl$/.test(name)).length).toBe(3);
});

test('a fire escape is iron platforms and ladders; a dish, a heater box and a hipped roof are there when the history says', () => {
  const part = (type: string, ...props: string[]) => value(evaluate(['add /geo/p ' + type, ...props].join('\n'))).contexts.geo[0].outputs.geometry as unknown as Mesh;
  // An iron platform stands on nothing: it is off the wall at its height, with its rail, and its ladder hangs below.
  const iron = part('deck', 'set iron 1', 'set width 2.4', 'set height 0.45', 'set out 0.85', 'set rail 0.95');
  expect(extent(iron, 1).map(v => +v.toFixed(2))).toEqual([-0.28, 1.4]);
  expect(extent(iron, 2).map(v => +v.toFixed(2))).toEqual([0, 0.85]);
  expect(extent(part('deck', 'set iron 1', 'set width 2.4', 'set height 0.45', 'set out 0.85', 'set ladder 3.4'), 1)[0]).toBeCloseTo(0.45 - 3.4, 6);
  for (const kind of ['dish', 'unit']) expect([kind, part('chimney', 'set kind ' + kind, 'set width 0.6', 'set depth 0.6', 'set height 1').indices.length > 30]).toEqual([kind, true]);
  const names = (kind: string, params: Record<string, number>, ...more: string[]) => new Set((value(evaluate(['add /geo/b building', 'set kind ' + kind, 'set seed 3', ...more,
    'set params ' + JSON.stringify(params)].join('\n'))).contexts.geo[0].outputs.points as unknown as Point[]).map(point => point.symbol));
  // One platform a floor, the lowest with the short ladder.
  const flats = names('edwardian', { escape: 1 }, 'set floors 3');
  expect([flats.has('Iron'), flats.has('IronLow'), names('edwardian', { escape: 0 }).has('Iron')]).toEqual([true, true, false]);
  // Panels and a heater's box go with a roof that is not an old one, and a new roof takes the chimney down.
  const roof = { rear: 3.5, solar: 1, unit: 1, dish: 1, stack: 0 };
  const old = names('edwardian', { ...roof, reroof: 0.1 }), late = names('edwardian', { ...roof, reroof: 0.95 });
  expect(['Cell', 'Unit', 'Dish', 'Chimney', 'Stub'].filter(name => old.has(name))).toEqual(['Dish', 'Chimney']);
  expect(['Cell', 'Unit', 'Dish', 'Chimney', 'Stub'].filter(name => late.has(name))).toEqual(['Cell', 'Unit', 'Dish', 'Stub']);
  // Behind a square front the roof is a gable, or now and then a hip, which has no end to show.
  const hip = names('italianate', { ridge: 0.9 }), gable = names('italianate', { ridge: 0.7 });
  expect([hip.has('LowHip'), hip.has('LowEnd'), gable.has('LowGable'), gable.has('LowEnd')]).toEqual([true, false, true, true]);
});

test('a cross gable, soffits, eave returns, paving and a bay\'s cap are there', () => {
  const part = (type: string, ...props: string[]) => value(evaluate(['add /geo/p ' + type, ...props].join('\n'))).contexts.geo[0].outputs.geometry as unknown as Mesh;
  const roof = (...more: string[]) => part('roof', 'set kind gable', 'set ridge y', 'set width 8', 'set depth 12', 'set pitch 40', 'set overhang 0.2', ...more);
  // A cross gable adds to the roof and stays under its ridge.
  const plain = roof(), cross = roof('set cross 5');
  expect(cross.indices.length).toBeGreaterThan(plain.indices.length);
  expect(extent(cross, 1)[1]).toBeCloseTo(extent(plain, 1)[1], 3);
  // Without an overhang there is nothing under the eave to close.
  expect(roof().indices.length).toBeGreaterThan(part('roof', 'set kind gable', 'set ridge y', 'set width 8', 'set depth 12', 'set pitch 40', 'set overhang 0').indices.length);
  // A return adds a level piece at each foot of a gable; a pad lies on the ground at the foot of a flight.
  expect(part('pediment', 'set width 6', 'set returns 0.4').indices.length).toBeGreaterThan(part('pediment', 'set width 6').indices.length);
  const flight = part('stairs', 'set height 1.2'), padded = part('stairs', 'set height 1.2', 'set pad 0.9');
  expect([extent(padded, 1)[0], extent(padded, 2)[1] - extent(flight, 2)[1] > 0.6]).toEqual([0, true]);
  const names = (kind: string, params: Record<string, number>) => new Set((value(evaluate(['add /geo/b building', 'set kind ' + kind, 'set seed 3',
    'set params ' + JSON.stringify(params)].join('\n'))).contexts.geo[0].outputs.points as unknown as Point[]).map(point => point.symbol));
  expect([names('queenanne', { cross: 1 }).has('CrossRoof'), names('queenanne', { cross: 0 }).has('CrossRoof')]).toEqual([true, false]);
  for (const kind of ['italianate', 'victorian', 'queenanne', 'edwardian']) expect([kind, names(kind, { rear: 1.5 }).has('Paving')]).toEqual([kind, true]);  // A screen stands higher than the deck's rail, and only when the history says.
  expect(extent(part('deck', 'set screen 1.8'), 1)[1] - extent(part('deck'), 1)[1]).toBeGreaterThan(0.7);
  expect([names('italianate', { rear: 3.5, screen: 1 }).has('DeckRightScreen') || names('italianate', { rear: 3.5, screen: 1 }).has('DeckLeftScreen'),
    names('italianate', { rear: 3.5, screen: 0 }).has('DeckRightScreen') || names('italianate', { rear: 3.5, screen: 0 }).has('DeckLeftScreen')]).toEqual([true, false]);
});

test('flats have a landing and stairs at the back of every floor; a cross gable has a wall of its own', () => {
  const built = (params: Record<string, number>) => value(evaluate(['add /geo/b building', 'set kind edwardian', 'set seed 5', 'set floors 3',
    'set params ' + JSON.stringify(params)].join('\n'))).contexts.geo[0].outputs;
  const count = (params: Record<string, number>, name: string) => (built(params).points as unknown as Point[]).filter(point => point.symbol === name).length;
  // Three floors: the ground deck serves the first, and each of the two above has its own landing and flight.
  expect([count({ rear: 3.5, tier: 1 }, 'TierDeck'), count({ rear: 3.5, tier: 1 }, 'TierStair'), count({ rear: 3.5, tier: 1 }, 'TierStairTwo'), count({ rear: 3.5, tier: 0 }, 'TierDeck')]).toEqual([2, 1, 1, 0]);
  // The posts of a landing go on down past the flight's foot when they are told how far the ground is.
  const flight = (...more: string[]) => value(evaluate(['add /geo/p stairs', 'set timber 1', 'set turn right', 'set height 3.8', ...more].join('\n'))).contexts.geo[0].outputs.geometry as unknown as Mesh;
  expect([extent(flight(), 1)[0], +extent(flight('set under 2.5', 'set lifts 1', 'set lift 3.8'), 1)[0].toFixed(3)]).toEqual([0, -6.3]);
  // The stairs stay behind the house and above the ground.
  const mesh = built({ rear: 3.5, tier: 1 }).geometry as unknown as Mesh, plain = built({ rear: 3.5, tier: 0 }).geometry as unknown as Mesh;
  expect(extent(mesh, 1)[0]).toBeCloseTo(extent(plain, 1)[0], 6);
  expect(extent(mesh, 2)[0]).toBeGreaterThan(extent(plain, 2)[0] - 3.5);
  // A deck left open has the gap in its rail and no flight of its own.
  const part = (...props: string[]) => value(evaluate(['add /geo/p deck', 'set height 0.2', 'set out 1.5', 'set stairs front', ...props].join('\n'))).contexts.geo[0].outputs.geometry as unknown as Mesh;
  expect(extent(part('set open 1'), 2)[1]).toBeLessThan(extent(part(), 2)[1]);
  // A cross gable stands on the roof, back from the eave: it adds to the roof and reaches past none of its edges.
  const roof = (...more: string[]) => value(evaluate(['add /geo/p roof', 'set kind gable', 'set ridge x', 'set width 12', 'set depth 8', 'set pitch 40', 'set overhang 0.2', ...more].join('\n'))).contexts.geo[0].outputs.geometry as unknown as Mesh;
  expect(roof('set cross 4').indices.length).toBeGreaterThan(roof().indices.length + 100);
  for (const axis of [0, 1, 2]) expect(extent(roof('set cross 4'), axis).map(v => +v.toFixed(3))).toEqual(extent(roof(), axis).map(v => +v.toFixed(3)));
  // A dark door still shows its panels, a wide one is two leaves with a handle each, and every door has a threshold.
  const door = (...more: string[]) => value(evaluate(['add /geo/p door', 'set color "#101010"', ...more].join('\n'))).contexts.geo[0].outputs.geometry as unknown as Mesh;
  const tones = (mesh: Mesh) => new Set(Array.from({ length: mesh.colors.length / 3 }, (_, i) => mesh.colors.slice(i * 3, i * 3 + 3).map(v => v.toFixed(3)).join()));
  expect(tones(door()).size).toBeGreaterThan(6);
  expect(door('set width 1.6').indices.length).toBeGreaterThan(door().indices.length);
  expect(door().indices.length).toBeGreaterThan(door('set panels 0').indices.length);
});

test('what a kind stands on its roof stays on the roof, whatever the lot', () => {
  const lots: Record<string, Pt[][]> = {
    L: [[[0, 0], [30, 0], [30, 9], [10, 9], [10, 26], [0, 26]]],
    court: [[[0, 0], [34, 0], [34, 30], [0, 30]], [[9, 8], [25, 8], [25, 22], [9, 22]]],
  };
  const standing: Record<string, string[]> = {
    italianate: ['Chimney'], victorian: ['Chimney'], queenanne: ['Chimney'], georgian: ['Chimney', 'Chimney'], modern: ['Slab'], contemporary: ['PaleBoards'], tower: ['Mast'],
  };
  for (const [name, plain] of Object.entries(lots)) {
    for (const [kind, symbols] of Object.entries(standing)) {
      // A tower needs a bigger lot to keep its crown: each setback draws it in from every edge. `stack 0` is a
      // chimney as it was built: a house's history may have cut it down or taken it away.
      const loops = plain.map(loop => loop.map(([x, z]): Pt => (kind === 'tower' ? [x * 3, z * 3] : [x, z])));
      const points = (value(evaluate(['add /geo/b building', 'set kind ' + kind, 'set seed 2', 'set params {"stack": 0}', 'set footprint ' + JSON.stringify(loops)].join('\n'))).contexts.geo[0].outputs.points as unknown as Point[])
        .filter(point => symbols.includes(point.symbol) && point.position[1] > 5);
      // They are there, and the middle of each is over the lot and over no courtyard.
      expect([name, kind, points.length >= symbols.length]).toEqual([name, kind, true]);
      for (const point of points) {
        const axes = [point.tangent, point.up, point.normal], middle = [0, 2].map(c => point.position[c] + axes.reduce((sum, axis, k) => sum + axis[c] * point.size[k] / 2, 0));
        expect([name, kind, flatInside(middle, loops[0]) && !loops.slice(1).some(hole => flatInside(middle, hole))]).toEqual([name, kind, true]);
      }
    }
  }
});

test('a fire escape, set or not, changes nothing else about a house', () => {
  type Point = { symbol: string; position: number[]; size: number[] };
  const pieces = (escape: number) => (value(evaluate(['add /geo/b building', 'set kind edwardian', 'set seed 3', 'set history 5', 'set floors 3', `set params {"escape": ${escape}}`].join('\n'))).contexts.geo[0].outputs.points as unknown as Point[]);
  // Where the escape hangs the wall is cut into floors for it; everything not on that strip of wall is the same piece in the same place.
  const rest = (points: Point[]) => points.filter(point => !/^(Iron|IronLow|Side|SideHole)/.test(point.symbol)).map(point => [point.symbol, ...point.position.map(v => +v.toFixed(3)), ...point.size.map(v => +v.toFixed(3))].join(' ')).sort();
  const on = pieces(1), off = pieces(0);
  expect(on.some(point => point.symbol === 'Iron')).toBe(true);
  expect(off.some(point => point.symbol === 'Iron')).toBe(false);
  const there = new Set(rest(on));
  expect(rest(off).filter(piece => !there.has(piece)).length).toBeLessThan(rest(off).length * 0.08);
  for (const name of ['Chimney', 'Dish', 'Unit', 'Stub', 'Cell', 'TierDeck', 'BackDoorUp']) expect([name, on.filter(point => point.symbol === name).length]).toEqual([name, off.filter(point => point.symbol === name).length]);
});

test('a house says what each of its pieces is made of', () => {
  type Made = { positions: number[]; finishes?: number[] };
  const house = (more: string[] = []) => value(evaluate(['add /geo/b building', 'set kind victorian', 'set seed 4', ...more].join('\n'))).contexts.geo[0].outputs.geometry as unknown as Made;
  const count = (mesh: Made) => { const all: Record<number, number> = {}; for (const one of mesh.finishes ?? []) all[one] = (all[one] ?? 0) + 1; return all; };
  const plain = house();
  expect(plain.finishes?.length).toBe(plain.positions.length / 3);
  // Joinery is paint (5), the sheet metal of gutters and flashing metal (6), the footing masonry (7), the wall's boards a flatter paint (8), and the rest whatever the scene says (0).
  expect(Object.keys(count(plain)).map(Number).sort()).toEqual([0, 5, 6, 7, 8]);
  // Saying otherwise for one name changes those corners and no others, and nothing about the shape.
  const said = house(['set finishes {"Trim": "plain"}']);
  expect(said.positions).toEqual(plain.positions);
  expect(count(said)[5]).toBeLessThan(count(plain)[5]);
  expect(count(said)[6]).toBe(count(plain)[6]);
  expect(() => house(['set finishes {"Trim": "velvet"}'])).toThrow(/finishes must be/);
});

test('a door has a bell and the number of its house when asked', () => {
  const plain = part('c3d::door'), belled = part('c3d::door', 'set bell 1'), numbered = part('c3d::door', 'set number 1417');
  // A bell is a plate and a button; a number is a plate and the strokes of its figures, on the wall past the casing.
  expect(belled.indices.length).toBe(plain.indices.length + 2 * 36);
  expect(numbered.indices.length).toBeGreaterThan(plain.indices.length + 36 + 4 * 2 * 6);
  expect(extent(part('c3d::door', 'set number 1417', 'set trim 0.05'), 0)[1]).toBeGreaterThan(extent(part('c3d::door', 'set trim 0.05'), 0)[1]);
  // Two doors: two bells, two numbers, the second the next but one.
  expect(part('c3d::door', 'set doors 2', 'set bell 1').indices.length).toBe(part('c3d::door', 'set doors 2').indices.length + 4 * 36);
  // A house has a number of its own, odd, the same each time, and takes one it is given.
  const house = (more: string[] = []) => value(evaluate(['add /geo/b building', 'set kind edwardian', 'set seed 4', ...more].join('\n'))).contexts.geo[0].outputs.geometry as unknown as Mesh;
  expect(house().positions).toEqual(house().positions);
  expect(house(['set params {"number": 8}']).positions).not.toEqual(house().positions);
});

test('the doors of two flats stand side by side in one tiled vestibule', () => {
  type Made = { positions: number[]; indices: number[] };
  const door = (more: string[] = []) => value(evaluate(['add /geo/d door', 'set width 1.54', 'set height 2.62', ...more].join('\n'))).contexts.geo[0].outputs.geometry as unknown as Made;
  const one = door(), two = door(['set doors 2']), deep = door(['set doors 2', 'set depth 1']);
  // A second door is a post, panels, a handle and a letter plate more.
  expect(two.indices.length).toBeGreaterThan(one.indices.length);
  // Deep enough, the opening has a floor of tiles and panelled sides; nothing of it comes out past the wall but the threshold's nose.
  expect(deep.indices.length).toBeGreaterThan(two.indices.length + 300);
  const zs = deep.positions.filter((_, i) => i % 3 === 2);
  expect(Math.min(...zs)).toBeCloseTo(-1, 5);
  expect(() => door(['set doors 9'])).toThrow(/doors/);
});

test('a shop\'s glass says what trade is behind it, and its name is lit from within', () => {
  const shop = (trade: number) => value(evaluate(['add /geo/b building', 'set kind edwardian', 'set seed 4', 'set floors 3', `set params {"shop": 1, "awning": 1.1, "trade": ${trade}}`].join('\n'))).contexts.geo[0].outputs as unknown as { geometry: { finishes?: number[] }; glass: { finishes?: number[]; positions: number[] } };
  // A laundromat: some of its glass carries 20 and the trade's number, the rest (the flats over it) nothing.
  const laundromat = shop(4);
  expect(laundromat.glass.finishes).toHaveLength(laundromat.glass.positions.length / 3);
  expect(new Set(laundromat.glass.finishes)).toEqual(new Set([0, 24]));
  // Its pale band is a panel of light; a cafe's dark band has letters of light.
  expect(laundromat.geometry.finishes).toContain(17);
  expect(shop(1).geometry.finishes).toContain(16);
  // A shop that does not say its trade says nothing on its glass; and neither it nor one that is shut lights a name.
  expect(shop(0).glass.finishes?.some(kind => kind > 20) ?? false).toBe(false);
  for (const trade of [0, 7]) expect(shop(trade).geometry.finishes?.some(kind => kind === 16 || kind === 17) ?? false).toBe(false);
});
