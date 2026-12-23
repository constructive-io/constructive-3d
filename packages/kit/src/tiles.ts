import { deferGeometry, deferringGeometry, plainerGeometry } from '@constructive-3d/core';

/** A short name for a long text: the same for the same text, and as good as never the same for another. */
function short(text: string): string {
  let a = 0x811c9dc5, b = 0x1b873593, c = 0x9e3779b9;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    a = Math.imul(a ^ code, 0x01000193);
    b = Math.imul(b ^ code, 0x85ebca6b) + (b << 13 | b >>> 19) | 0;
    c = Math.imul(c + code, 0xc2b2ae35) ^ (c >>> 15);
  }
  return [a, b, c, text.length].map(part => (part >>> 0).toString(36)).join('-');
}

/** A mesh this big or bigger is given in squares where the host makes geometry when it is wanted. */
const worth = 60000;
/** A great square with more triangles than this is given as the squares within it. */
const much = 8000;

/**
 * A big mesh given as the squares of ground it lies over, for a host that makes geometry when it is wanted: each
 * square is a thing at one place with one level, described and not made, so it is made when it is drawn and none
 * of it is one great list. A triangle belongs to the square its middle is in, and keeps its corners as they were,
 * so the squares meet exactly. `from` is everything the mesh is made from: it names the squares. Where the host wants geometry whole, or the mesh is small, it is given as it is.
 * From far off a square may be itself in fewer triangles (`plainer`: from each distance, its corners gathered into
 * cubes that many metres across), made from the square only when it is first seen from there.
 */
export function tiled<T extends { positions: number[]; indices: number[]; normals: number[]; colors: number[] }>(mesh: T, from: string, size = 128, plainer: readonly { distance: number; size: number }[] = []): unknown {
  const { positions, indices, normals, colors, ...marks } = mesh;
  // (Glass is marked by which triangles it is: a mesh with any is given whole.)
  if (!deferringGeometry() || indices.length < worth || Object.values(marks).some(mark => Array.isArray(mark) && mark.length > 0)) return mesh;
  const key = 'squares ' + short(from);
  // Squares eight times as wide first; one with much in it is given as the squares within it. (The country far out
  // is a few great triangles: it stays in great squares.)
  const within = (wide: number, of: Iterable<number>): Map<string, number[]> => {
    const found = new Map<string, number[]>();
    for (const t of of) {
      const a = indices[t] * 3, b = indices[t + 1] * 3, c = indices[t + 2] * 3;
      const name = wide + ' ' + Math.floor((positions[a] + positions[b] + positions[c]) / 3 / wide) + ' ' + Math.floor((positions[a + 2] + positions[b + 2] + positions[c + 2]) / 3 / wide);
      (found.get(name) ?? found.set(name, []).get(name)!).push(t);
    }
    return found;
  };
  const every = function* (): Iterable<number> { for (let t = 0; t < indices.length; t += 3) yield t; };
  const squares = new Map<string, number[]>();
  // (And squares sixty-four times as wide before those: the country round a town is tens of kilometres of a few
  // great triangles, and in squares a kilometre wide it would be thousands of things to draw with a handful of
  // triangles in each.)
  for (const [vast, most] of within(size * 64, every())) {
    if (most.length <= much) { squares.set(vast, most); continue; }
    for (const [name, triangles] of within(size * 8, most)) {
      if (triangles.length <= much) squares.set(name, triangles);
      else for (const [finer, some] of within(size, triangles)) squares.set(finer, some);
    }
  }
  const geometries = [...squares].map(([name, triangles]) => {
    // Each square is made about its own middle: where it is drawn from, and how far off it is taken to be.
    const [wide, i, j] = name.split(' ').map(Number), middle = [(i + 0.5) * wide, 0, (j + 0.5) * wide];
    for (const t of triangles) middle[1] += (positions[indices[t] * 3 + 1] + positions[indices[t + 1] * 3 + 1] + positions[indices[t + 2] * 3 + 1]) / 3 / triangles.length;
    const geometry = deferGeometry(`${key} ${name}`, () => {
      const own = new Map<number, number>(), cut = { ...marks, positions: [] as number[], indices: [] as number[], normals: [] as number[], colors: [] as number[] };
      for (const t of triangles) for (let k = 0; k < 3; k++) {
        const from = indices[t + k];
        let to = own.get(from);
        if (to === undefined) {
          own.set(from, to = own.size);
          for (let axis = 0; axis < 3; axis++) {
            cut.positions.push(positions[from * 3 + axis] - middle[axis]);
            cut.normals.push(normals[from * 3 + axis]);
            cut.colors.push(colors[from * 3 + axis]);
          }
        }
        cut.indices.push(to);
      }
      return cut;
    });
    const further = plainer.map(step => ({ distance: step.distance, geometry: deferGeometry(`${key} ${name} plainer ${step.size}`, () => plainerGeometry(geometry, step.size)) }));
    return { kind: 'instances', matrices: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, middle[0], middle[1], middle[2], 1], levels: [{ distance: 0, geometry }, ...further], cell: wide };
  });
  return { kind: 'merge', geometries };
}
