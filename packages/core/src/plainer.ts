/**
 * A plainer mesh of the same thing, for when it is far off.
 *
 * The corners of a mesh are gathered by cubes of space `size` across, and all the corners in a cube become one, at
 * their middle, with the mean of their colours and of the ways they face. A triangle with two corners in one cube
 * is gone, and so is one that is the same as another. So a thing keeps its place, its bulk and its colours, and
 * loses whatever of it is smaller than the cube: what it would not show from far off anyway. Nothing is chosen at
 * random, so the same mesh and size is always the same plainer mesh.
 *
 * Corners of different finishes (see a mesh's `finishes`) or of colours far apart are put in the same place but
 * keep their own colour, so glass stays glass and a dark window is not smeared into the wall round it.
 */
import { settledGeometry } from './deferred.js';

type Numbers = number[] | Float32Array | Uint32Array | Uint16Array;
const isNumbers = (value: unknown): value is Numbers => (Array.isArray(value) && (value.length === 0 || typeof value[0] === 'number')) || value instanceof Float32Array || value instanceof Uint32Array || value instanceof Uint16Array;

function plainerMesh(mesh: Record<string, unknown>, size: number): Record<string, unknown> {
  const positions = mesh.positions as Numbers, indices = mesh.indices as Numbers, count = positions.length / 3;
  const finishes = isNumbers(mesh.finishes) && mesh.finishes.length === count ? mesh.finishes : undefined;
  const colors = isNumbers(mesh.colors) && mesh.colors.length === count * 3 ? mesh.colors : undefined;
  // Which cube each corner is in; and which corner of the plainer mesh it is, one for each finish and each colour
  // (to a sixth of the way from black to full) in each cube, in the order they are met.
  const cubes = new Map<string, number>(), kinds = new Map<string, number>(), where = new Uint32Array(count), into = new Uint32Array(count), members: number[] = [], inside: number[] = [];
  for (let i = 0; i < count; i++) {
    const place = `${Math.floor(positions[i * 3] / size)},${Math.floor(positions[i * 3 + 1] / size)},${Math.floor(positions[i * 3 + 2] / size)}`;
    let cube = cubes.get(place);
    if (cube === undefined) { cubes.set(place, cube = inside.length); inside.push(0); }
    where[i] = cube;
    inside[cube]++;
    const key = `${cube},${finishes ? finishes[i] : 0},${colors ? `${Math.round(colors[i * 3] * 6)},${Math.round(colors[i * 3 + 1] * 6)},${Math.round(colors[i * 3 + 2] * 6)}` : ''}`;
    let kind = kinds.get(key);
    if (kind === undefined) { kinds.set(key, kind = members.length); members.push(0); }
    into[i] = kind;
    members[kind]++;
  }
  const triangles: number[] = [], seen = new Set<string>(), cubeOf: number[] = [];
  for (let i = 0; i < count; i++) cubeOf[into[i]] = where[i];
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const a = into[indices[i]], b = into[indices[i + 1]], c = into[indices[i + 2]];
    if (cubeOf[a] === cubeOf[b] || cubeOf[b] === cubeOf[c] || cubeOf[a] === cubeOf[c]) continue;
    const key = [a, b, c].sort((x, y) => x - y).join(',');
    if (seen.has(key)) continue;
    seen.add(key);
    triangles.push(a, b, c);
  }
  // Each triangle left has corners of its own and faces one way, as a flat piece of the thing: corners shared between
  // triangles that face apart would be lit as if the thing were round there, and it would shine where it should not.
  const corners = triangles.length, next: Record<string, unknown> = { ...mesh, indices: triangles.map((_, at) => at) };
  // (Where a corner is, is the middle of all the corners of its cube, whatever their colours: so there is no gap between two colours.)
  const centres = new Float64Array(inside.length * 3), middles = new Float64Array(members.length * 3);
  for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) centres[where[i] * 3 + k] += positions[i * 3 + k] / inside[where[i]];
  for (let kind = 0; kind < members.length; kind++) for (let k = 0; k < 3; k++) middles[kind * 3 + k] = centres[cubeOf[kind] * 3 + k];
  for (const [name, value] of Object.entries(mesh)) {
    if (name === 'indices' || !isNumbers(value) || value.length === 0 || value.length % count !== 0) continue;
    const each = value.length / count, made = new Array<number>(corners * each);
    if (name === 'normals' && each === 3) {
      for (let t = 0; t < corners; t += 3) {
        const [a, b, c] = [triangles[t] * 3, triangles[t + 1] * 3, triangles[t + 2] * 3];
        const ux = middles[b] - middles[a], uy = middles[b + 1] - middles[a + 1], uz = middles[b + 2] - middles[a + 2], vx = middles[c] - middles[a], vy = middles[c + 1] - middles[a + 1], vz = middles[c + 2] - middles[a + 2];
        const face = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], length = Math.hypot(face[0], face[1], face[2]) || 1;
        for (let corner = 0; corner < 3; corner++) for (let k = 0; k < 3; k++) made[(t + corner) * 3 + k] = Math.round(face[k] / length * 1e4) / 1e4;
      }
    } else if (name === 'positions') {
      for (let t = 0; t < corners; t++) for (let k = 0; k < 3; k++) made[t * 3 + k] = Math.round(middles[triangles[t] * 3 + k] * 1e4) / 1e4;
    } else {
      const sums = new Float64Array(members.length * each);
      for (let i = 0; i < count; i++) {
        if (name === 'finishes') sums[into[i]] = value[i];
        else for (let k = 0; k < each; k++) sums[into[i] * each + k] += value[i * each + k] / members[into[i]];
      }
      for (let t = 0; t < corners; t++) for (let k = 0; k < each; k++) made[t * each + k] = Math.round(sums[triangles[t] * each + k] * 1e4) / 1e4;
    }
    next[name] = made;
  }
  return next;
}

/** A geometry with every mesh in it made plainer: its corners gathered by cubes `size` across. Whatever is not a mesh is as it was. */
export function plainerGeometry(value: unknown, size: number): unknown {
  const whole = settledGeometry(value);
  if (Array.isArray(whole)) return whole.map(one => plainerGeometry(one, size));
  if (typeof whole !== 'object' || whole === null || ArrayBuffer.isView(whole)) return whole;
  const record = whole as Record<string, unknown>;
  if (record.kind === 'merge' && Array.isArray(record.geometries)) return { ...record, geometries: record.geometries.map(one => plainerGeometry(one, size)) };
  if (record.kind === undefined && isNumbers(record.positions) && isNumbers(record.indices) && record.indices.length >= 3 && (record.primitive === undefined || record.primitive === 'mesh')) return plainerMesh(record, size);
  return record;
}
