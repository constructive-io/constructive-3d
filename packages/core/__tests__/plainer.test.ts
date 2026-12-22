import { deferGeometry, plainerGeometry, withDeferredGeometry } from '../dist/index.js';

/** A box of two colours, every face of it cut into squares `step` across: the lower half dark, the upper light. */
function box(step: number): { primitive: string; positions: number[]; indices: number[]; normals: number[]; colors: number[]; finishes: number[]; surface: string } {
  const positions: number[] = [], indices: number[] = [], normals: number[] = [], colors: number[] = [], finishes: number[] = [];
  const count = Math.round(1 / step);
  for (const [axis, side] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) for (let i = 0; i < count; i++) for (let j = 0; j < count; j++) {
    const corner = (u: number, v: number): number[] => { const at = [0, 0, 0]; at[axis] = side > 0 ? 1 : 0; at[(axis + 1) % 3] = u * step; at[(axis + 2) % 3] = v * step; return at; };
    const quad = side > 0 ? [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)] : [corner(i, j), corner(i, j + 1), corner(i + 1, j + 1), corner(i + 1, j)];
    for (const k of [0, 1, 2, 0, 2, 3]) {
      indices.push(positions.length / 3);
      positions.push(...quad[k]);
      normals.push(...[0, 1, 2].map(n => (n === axis ? side : 0)));
      colors.push(...(quad[k][1] < 0.5 ? [0.1, 0.1, 0.1] : [0.9, 0.9, 0.9]));
      finishes.push(axis === 0 && side > 0 ? 2 : 0);
    }
  }
  return { primitive: 'mesh', positions, indices, normals, colors, finishes, surface: 'paint' };
}
const reach = (mesh: { positions: number[] }): number[] => [0, 1, 2].flatMap(k => { const all = mesh.positions.filter((_, i) => i % 3 === k); return [Math.min(...all), Math.max(...all)]; });

test('a plainer mesh is the same thing in fewer triangles: its bulk, its colours and its finishes kept', () => {
  const whole = box(0.05), plain = plainerGeometry(whole, 0.25) as ReturnType<typeof box>;
  expect(whole.indices.length / 3).toBe(4800);
  expect(plain.indices.length / 3).toBeLessThan(400);
  expect(plain.indices.length / 3).toBeGreaterThan(100);
  // Its bulk: it reaches nearly as far each way (a corner is the middle of the corners of its cube).
  reach(plain).forEach((most, k) => expect(Math.abs(most - reach(whole)[k])).toBeLessThan(0.13));
  // Every triangle has corners of its own, faces one way, and is no sliver of nothing.
  expect(plain.indices).toEqual(plain.indices.map((_, at) => at));
  expect(plain.positions).toHaveLength(plain.indices.length * 3);
  for (let t = 0; t < plain.normals.length; t += 9) {
    expect(plain.normals.slice(t + 3, t + 6)).toEqual(plain.normals.slice(t, t + 3));
    expect(Math.hypot(...plain.normals.slice(t, t + 3))).toBeCloseTo(1, 3);
  }
  // It faces outward still: from the middle of the box to a triangle is the way the triangle faces.
  let outward = 0;
  for (let t = 0; t < plain.positions.length; t += 9) outward += [0, 1, 2].reduce((sum, k) => sum + (plain.positions[t + k] - 0.5) * plain.normals[t + k], 0) > 0 ? 1 : 0;
  expect(outward).toBe(plain.indices.length / 3);
  // Colours far apart are not smeared into one another, and a finish stays what it was.
  expect(new Set(plain.colors.map(value => Math.round(value * 10)))).toEqual(new Set([1, 9]));
  expect(new Set(plain.finishes)).toEqual(new Set([0, 2]));
  expect(plain.finishes).toHaveLength(plain.indices.length);
  expect(plain.surface).toBe('paint');
  // The same mesh and size is the same plainer mesh, and a finer size keeps more.
  expect(plainerGeometry(whole, 0.25)).toEqual(plain);
  expect((plainerGeometry(whole, 0.1) as typeof plain).indices.length).toBeGreaterThan(plain.indices.length);
  // What is smaller than the cube is gone altogether.
  expect((plainerGeometry({ ...whole, positions: whole.positions.map(value => value * 0.1) }, 0.25) as typeof plain).indices).toHaveLength(0);
});

test('every mesh of a geometry is made plainer, what is not a mesh is as it was, and a description is made first', () => {
  const whole = box(0.1), lines = { primitive: 'lines', positions: [0, 0, 0, 1, 1, 1], indices: [0, 1] }, shape = { kind: 'box', args: [1, 2, 3] };
  const merged = plainerGeometry({ kind: 'merge', geometries: [whole, lines, shape, null] }, 0.25) as { kind: string; geometries: unknown[] };
  expect(merged.kind).toBe('merge');
  expect((merged.geometries[0] as typeof whole).indices.length).toBeLessThan(whole.indices.length);
  expect(merged.geometries.slice(1)).toEqual([lines, shape, null]);
  const later = withDeferredGeometry(true, () => deferGeometry('test plainer box', () => whole));
  expect(plainerGeometry(later, 0.25)).toEqual(merged.geometries[0]);
});
