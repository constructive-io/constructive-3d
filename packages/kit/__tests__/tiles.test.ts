import { resolveDeferredGeometry, withDeferredGeometry } from '@constructive-3d/core';

import { tiled } from '../dist/index.js';

/** A flat sheet of `across` by `across` squares of ground, each `step` wide: two triangles a square. */
function sheet(across: number, step: number): { primitive: 'mesh'; positions: number[]; indices: number[]; normals: number[]; colors: number[]; surface: string } {
  const positions: number[] = [], indices: number[] = [], normals: number[] = [], colors: number[] = [];
  for (let j = 0; j <= across; j++) for (let i = 0; i <= across; i++) { positions.push(i * step - 300, (i + j) % 3, j * step - 300); normals.push(0, 1, 0); colors.push(i / across, j / across, 0.5); }
  for (let j = 0; j < across; j++) for (let i = 0; i < across; i++) { const a = j * (across + 1) + i; indices.push(a, a + across + 1, a + 1, a + 1, a + across + 1, a + across + 2); }
  return { primitive: 'mesh', positions, indices, normals, colors, surface: 'grass' };
}

describe('a big mesh by squares of ground', () => {
  const mesh = sheet(200, 3);

  test('is given whole where geometry is not made when wanted, and when it is small', () => {
    expect(tiled(mesh, 'sheet')).toBe(mesh);
    const small = sheet(4, 5);
    expect(withDeferredGeometry(true, () => tiled(small, 'small'))).toBe(small);
  });

  test('is given as squares that together are every triangle, each where it was', () => {
    const made = withDeferredGeometry(true, () => tiled(mesh, 'sheet')) as { kind: string; geometries: { kind: string; matrices: number[]; levels: { distance: number; geometry: { kind: string; key: string } }[] }[] };
    expect(made.kind).toBe('merge');
    expect(made.geometries.length).toBeGreaterThan(4);
    const corners = (positions: number[], indices: number[], shift: number[]): string[] => {
      const all: string[] = [];
      for (let t = 0; t < indices.length; t += 3) all.push([0, 1, 2].map(k => [0, 1, 2].map(axis => (positions[indices[t + k] * 3 + axis] + shift[axis]).toFixed(4)).join(',')).join(' '));
      return all;
    };
    const found: string[] = [], keys = new Set<string>();
    for (const square of made.geometries) {
      expect(square.kind).toBe('instances');
      expect(square.levels).toHaveLength(1);
      expect(square.levels[0].geometry.kind).toBe('deferred');
      keys.add(square.levels[0].geometry.key);
      const cut = resolveDeferredGeometry(square.levels[0].geometry.key) as { positions: number[]; indices: number[]; normals: number[]; colors: number[]; surface: string };
      expect(cut.surface).toBe('grass');
      expect(cut.normals).toHaveLength(cut.positions.length);
      expect(cut.colors).toHaveLength(cut.positions.length);
      found.push(...corners(cut.positions, cut.indices, square.matrices.slice(12, 15)));
    }
    expect(keys.size).toBe(made.geometries.length);
    expect(found.sort()).toEqual(corners(mesh.positions, mesh.indices, [0, 0, 0]).sort());
  });

  test('has other squares when it is made from other things', () => {
    const key = (from: string): string => (withDeferredGeometry(true, () => tiled(mesh, from)) as { geometries: { levels: { geometry: { key: string } }[] }[] }).geometries[0].levels[0].geometry.key;
    expect(key('sheet')).not.toBe(key('sheeu'));
    expect(key('sheet').length).toBeLessThan(80);
  });

  test('is the same squares however often it is asked', () => {
    const once = withDeferredGeometry(true, () => tiled(mesh, 'sheet')), again = withDeferredGeometry(true, () => tiled(mesh, 'sheet'));
    expect(JSON.stringify(again)).toBe(JSON.stringify(once));
  });

  test('has plainer levels of each square where they are asked for: the same square in fewer triangles, made when wanted', () => {
    type Level = { distance: number; geometry: { kind: string; key: string } };
    const made = withDeferredGeometry(true, () => tiled(mesh, 'sheet', 128, [{ distance: 200, size: 12 }, { distance: 600, size: 40 }])) as { geometries: { levels: Level[] }[] };
    const plain = withDeferredGeometry(true, () => tiled(mesh, 'sheet')) as { geometries: { levels: Level[] }[] };
    expect(plain.geometries.every(one => one.levels.length === 1)).toBe(true);
    for (const [k, one] of made.geometries.entries()) {
      expect(one.levels.map(level => level.distance)).toEqual([0, 200, 600]);
      expect(one.levels[0].geometry.key).toBe(plain.geometries[k].levels[0].geometry.key);
      expect(new Set(one.levels.map(level => level.geometry.key)).size).toBe(3);
    }
    const count = (value: unknown): number => { const m = value as { positions: number[]; indices?: number[] }; return m.indices ? m.indices.length / 3 : m.positions.length / 9; };
    const [whole, nearer, further] = made.geometries[0].levels.map(level => count(resolveDeferredGeometry(level.geometry.key)));
    expect(nearer).toBeLessThan(whole / 2);
    expect(further).toBeLessThan(nearer);
    expect(further).toBeGreaterThan(0);
    expect(resolveDeferredGeometry(made.geometries[0].levels[1].geometry.key)).toEqual(resolveDeferredGeometry(made.geometries[0].levels[1].geometry.key));
  });
  test('far country of a few great triangles is given in few squares', () => {
    // Sixty kilometres of country, a great triangle pair every two kilometres: nine hundred pairs, and far more than `worth`
    // only with a town in the middle of it.
    const positions: number[] = [], indices: number[] = [], normals: number[] = [], colors: number[] = [];
    const quad = (x: number, z: number, wide: number): void => {
      const at = positions.length / 3;
      positions.push(x, 0, z, x + wide, 0, z, x + wide, 0, z + wide, x, 0, z + wide);
      for (let k = 0; k < 4; k++) { normals.push(0, 1, 0); colors.push(0.3, 0.5, 0.2); }
      indices.push(at, at + 2, at + 1, at, at + 3, at + 2);
    };
    for (let i = -15; i < 15; i++) for (let j = -15; j < 15; j++) if (i < -1 || i > 0 || j < -1 || j > 0) quad(i * 2000, j * 2000, 2000);
    for (let i = 0; i < 160; i++) for (let j = 0; j < 160; j++) quad(-2000 + i * 25, -2000 + j * 25, 25);
    const made = withDeferredGeometry(true, () => tiled({ positions, indices, normals, colors }, 'country')) as { geometries: { cell: number }[] };
    const cells = (wide: number): number => made.geometries.filter(one => one.cell === wide).length;
    // The country is in squares eight kilometres wide, and only the town in smaller ones: not nine hundred squares of a kilometre.
    expect(cells(8192)).toBeGreaterThan(40);
    expect(cells(8192)).toBeLessThan(70);
    expect(made.geometries.length - cells(8192)).toBeLessThan(300);
  });
});
