// Curved surfaces for a sculpted car: sheets of points with a normal at every corner, shapes turned about an axle,
// and curves through points. A flat-faced solid has one normal a face; these have one a corner, taken from the
// faces round it, so that a panel is lit as a curve and not as the flats it is built of.
import { type P, type Solid } from '@constructive-3d/kit';

/** A mesh of triangles with a normal at every corner. */
export interface Smooth extends Solid { normals: number[] }
/** Takes a solid, with the name of the colour it is painted in. */
export type Paint = (slot: string, mesh: Solid, part?: string) => void;

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: P, b: P): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a: P, otherwise: P = [0, 1, 0]): P => {
  const length = Math.hypot(a[0], a[1], a[2]);
  return length > 1e-12 ? [a[0] / length, a[1] / length, a[2] / length] : otherwise;
};
export const clamp = (value: number, low = 0, high = 1): number => Math.min(high, Math.max(low, value));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
/** How far a quarter turn of radius 1 has fallen away after `u` of its run: nothing at first, all of it at the end, where it stands upright. */
export const turn = (u: number): number => 1 - Math.sqrt(Math.max(0, 1 - clamp(u) ** 2));

/**
 * A curve through points of rising x, as a function of x: a cubic between each pair that never overshoots them
 * (the monotone interpolation of Fritsch and Carlson), so a level stretch stays level. Beyond its ends it is level.
 */
export function through(given: readonly P[]): (x: number) => number {
  const points: P[] = [];
  for (const point of [...given].sort((a, b) => a[0] - b[0])) {
    if (!points.length || point[0] > points[points.length - 1][0] + 1e-6) points.push(point);
    else points[points.length - 1] = [points[points.length - 1][0], point[1]];
  }
  const n = points.length;
  if (n === 1) return () => points[0][1];
  const h = points.slice(1).map((p, i) => p[0] - points[i][0]), d = points.slice(1).map((p, i) => (p[1] - points[i][1]) / h[i]);
  const m = points.map((_, i) => {
    if (i === 0) return d[0];
    if (i === n - 1) return d[n - 2];
    if (d[i - 1] * d[i] <= 0) return 0;
    const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
    return (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  });
  return x => {
    if (x <= points[0][0]) return points[0][1];
    if (x >= points[n - 1][0]) return points[n - 1][1];
    let i = 0;
    while (x > points[i + 1][0]) i++;
    const t = (x - points[i][0]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * points[i][1] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * points[i + 1][1] + (t3 - t2) * h[i] * m[i + 1];
  };
}

export const smooth = (): Smooth => ({ positions: [], indices: [], normals: [] });

/** A triangle with a normal at each corner, turned to face the way its normals do. One with no area is left out. */
export function tri(mesh: Smooth, a: P, b: P, c: P, na: P, nb: P, nc: P): void {
  const face = cross(sub(b, a), sub(c, a));
  if (Math.hypot(face[0], face[1], face[2]) < 1e-9) return;
  const back = dot(face, [na[0] + nb[0] + nc[0], na[1] + nb[1] + nc[1], na[2] + nb[2] + nc[2]]) < 0, base = mesh.positions.length / 3;
  for (const [p, n] of back ? [[a, na], [c, nc], [b, nb]] : [[a, na], [b, nb], [c, nc]]) {
    mesh.positions.push(p[0], p[1], p[2]);
    mesh.normals.push(n[0], n[1], n[2]);
  }
  mesh.indices.push(base, base + 1, base + 2);
}

export interface SheetOptions {
  /** The colour all of it is painted in, where `slotOf` does not say. */
  slot?: string;
  /** The colour of the patch between rows `i` and `i + 1` and points `j` and `j + 1`: '' leaves a hole. `side` is -1 for the mirrored half. */
  slotOf?: (i: number, j: number, side: number) => string;
  /** A direction the outside faces, roughly, at a point. */
  toward: (p: P) => P;
  /** Also build the other half, mirrored across the middle of the car, the two joined where a point lies on the middle. */
  mirror?: boolean;
  /** A normal a corner must have, where the surface is to meet another without a crease. */
  pin?: (i: number, j: number) => P | undefined;
  part?: string;
  /** How far to move the sheet off its surface, along its normals: an inner face, or a stripe laid on a panel. */
  offset?: number;
  /** Face the other way: the inside of a shell. */
  inside?: boolean;
}

/**
 * A sheet: rows of points, each row of the same count, joined into a surface. The normal at each point is the
 * mean of the faces round it weighted by their size, so a point where the sheet closes to nothing takes its
 * normal from the faces that have some.
 */
export function sheet(add: Paint, rows: readonly P[][], { slot = 'paint', slotOf, toward, mirror = false, pin, part, offset = 0, inside = false }: SheetOptions): void {
  const count = rows[0]?.length ?? 0;
  if (rows.length < 2 || count < 2) return;
  const normals: P[][] = rows.map(row => row.map(() => [0, 0, 0]));
  let facing = 0;
  for (let i = 0; i < rows.length - 1; i++) {
    for (let j = 0; j < count - 1; j++) {
      const a = rows[i][j], b = rows[i + 1][j], c = rows[i + 1][j + 1], d = rows[i][j + 1];
      for (const [p, q, r, corners] of [[a, b, c, [[i, j], [i + 1, j], [i + 1, j + 1]]], [a, c, d, [[i, j], [i + 1, j + 1], [i, j + 1]]]] as [P, P, P, number[][]][]) {
        const face = cross(sub(q, p), sub(r, p));
        for (const [ci, cj] of corners) for (let k = 0; k < 3; k++) normals[ci][cj][k] += face[k];
        facing += dot(face, toward([(p[0] + q[0] + r[0]) / 3, (p[1] + q[1] + r[1]) / 3, (p[2] + q[2] + r[2]) / 3]));
      }
    }
  }
  const sign = (facing < 0 ? -1 : 1);
  for (let i = 0; i < rows.length; i++) {
    for (let j = 0; j < count; j++) {
      const fixed = pin?.(i, j), p = rows[i][j];
      let normal = fixed ?? normals[i][j].map(c => c * sign);
      // On the middle of the car the two halves meet: what leans across it cancels.
      if (mirror && Math.abs(p[0]) < 1e-9) normal = [0, normal[1], normal[2]];
      normals[i][j] = unit(normal, unit(toward(p)));
    }
  }
  const meshes = new Map<string, Smooth>();
  for (const side of mirror ? [1, -1] : [1]) {
    const at = (i: number, j: number): [P, P] => {
      const p = rows[i][j], n = normals[i][j];
      const moved = offset ? [p[0] + n[0] * offset, p[1] + n[1] * offset, p[2] + n[2] * offset] : p, turned = inside ? [-n[0], -n[1], -n[2]] : n;
      return [[side * moved[0], moved[1], moved[2]], [side * turned[0], turned[1], turned[2]]];
    };
    for (let i = 0; i < rows.length - 1; i++) {
      for (let j = 0; j < count - 1; j++) {
        const name = slotOf ? slotOf(i, j, side) : slot;
        if (!name) continue;
        // Each side is a mesh of its own, so that an assembly taken apart can move the two sides apart.
        const key = name + '|' + side;
        if (!meshes.has(key)) meshes.set(key, smooth());
        const mesh = meshes.get(key), [a, na] = at(i, j), [b, nb] = at(i + 1, j), [c, nc] = at(i + 1, j + 1), [d, nd] = at(i, j + 1);
        tri(mesh, a, b, c, na, nb, nc);
        tri(mesh, a, c, d, na, nc, nd);
      }
    }
  }
  for (const [key, mesh] of meshes) if (mesh.indices.length) add(key.slice(0, key.lastIndexOf('|')), mesh, part);
}

/**
 * A shape turned about the axle of a wheel (the x axis): `profile` lists [x, radius] along it, walked with the
 * outside on the left. It is smooth round the axle. Along it, a bend of less than `crease` degrees is smooth and
 * a sharper one is an edge.
 */
export function turned(profile: readonly P[], sides: number, crease = 40): Smooth {
  const mesh = smooth(), count = profile.length - 1;
  const across = profile.slice(1).map((p, i) => unit([-(p[1] - profile[i][1]), p[0] - profile[i][0], 0], [0, 1, 0]));
  const limit = Math.cos(crease * Math.PI / 180);
  const normalAt = (segment: number, end: number): P => {
    const other = segment + (end ? 1 : -1), own = across[segment];
    if (other < 0 || other >= count || dot(own, across[other]) < limit) return own;
    return unit([own[0] + across[other][0], own[1] + across[other][1], 0]);
  };
  for (let s = 0; s < count; s++) {
    const [x0, r0] = profile[s], [x1, r1] = profile[s + 1], n0 = normalAt(s, 0), n1 = normalAt(s, 1);
    for (let i = 0; i < sides; i++) {
      const corner = (x: number, r: number, n: P, k: number): [P, P] => {
        const angle = 2 * Math.PI * k / sides, c = Math.cos(angle), sn = Math.sin(angle);
        return [[x, r * c, r * sn], [n[0], n[1] * c, n[1] * sn]];
      };
      const [a, na] = corner(x0, r0, n0, i), [b, nb] = corner(x1, r1, n1, i), [c, nc] = corner(x1, r1, n1, i + 1), [d, nd] = corner(x0, r0, n0, i + 1);
      tri(mesh, a, b, c, na, nb, nc);
      tri(mesh, a, c, d, na, nc, nd);
    }
  }
  return mesh;
}

/** A smooth mesh turned about the upright by `degrees` and then moved; with `flip`, mirrored across the car first. */
export function placed(mesh: Smooth, translate: P, degrees = 0, flip = false): Smooth {
  const c = Math.cos(degrees * Math.PI / 180), s = Math.sin(degrees * Math.PI / 180), k = flip ? -1 : 1;
  const out = smooth();
  const spin = (x: number, y: number, z: number): P => [c * k * x + s * z, y, -s * k * x + c * z];
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const p = spin(mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]), n = spin(mesh.normals[i], mesh.normals[i + 1], mesh.normals[i + 2]);
    out.positions.push(p[0] + translate[0], p[1] + translate[1], p[2] + translate[2]);
    out.normals.push(n[0], n[1], n[2]);
  }
  for (let i = 0; i < mesh.indices.length; i += 3) out.indices.push(mesh.indices[i], mesh.indices[i + (flip ? 2 : 1)], mesh.indices[i + (flip ? 1 : 2)]);
  return out;
}

/**
 * A ball pulled to three radii about a point: a mirror's shell, a lamp, a dome. `from` and `to` are how much of it,
 * in turns from its top. `square` is how square it is: 2 a ball, 4 a cushion, more a box with soft edges (it is the
 * surface where the three coordinates, each over its radius and raised to that power, add up to 1).
 */
export function blob(center: P, radii: P, sides = 10, bands = 6, from = 0, to = 0.5, square = 2): Smooth {
  const mesh = smooth();
  const at = (band: number, side: number): [P, P] => {
    const pitch = 2 * Math.PI * mix(from, to, band / bands), angle = 2 * Math.PI * side / sides;
    const d: P = [Math.sin(pitch) * Math.cos(angle), Math.cos(pitch), Math.sin(pitch) * Math.sin(angle)];
    const reach = (Math.abs(d[0]) ** square + Math.abs(d[1]) ** square + Math.abs(d[2]) ** square) ** (-1 / square), n: P = [d[0] * reach, d[1] * reach, d[2] * reach];
    const slope = (k: number): number => Math.sign(n[k]) * Math.abs(n[k]) ** (square - 1) / radii[k];
    return [[center[0] + radii[0] * n[0], center[1] + radii[1] * n[1], center[2] + radii[2] * n[2]], unit([slope(0), slope(1), slope(2)], unit(d))];
  };
  for (let band = 0; band < bands; band++) {
    for (let side = 0; side < sides; side++) {
      const [a, na] = at(band, side), [b, nb] = at(band + 1, side), [c, nc] = at(band + 1, side + 1), [d, nd] = at(band, side + 1);
      tri(mesh, a, b, c, na, nb, nc);
      tri(mesh, a, c, d, na, nc, nd);
    }
  }
  return mesh;
}

/** A cushion: a box with soft edges about a point, leant back by `lean` degrees about the line across the car through it. */
export function pad(center: P, radii: P, lean = 0, square = 4, sides = 12, bands = 8): Smooth {
  const mesh = blob([0, 0, 0], radii, sides, bands, 0, 0.5, square), c = Math.cos(lean * Math.PI / 180), s = Math.sin(lean * Math.PI / 180);
  for (const list of [mesh.positions, mesh.normals]) {
    for (let i = 0; i < list.length; i += 3) { const y = list[i + 1], z = list[i + 2]; list[i + 1] = c * y - s * z; list[i + 2] = s * y + c * z; }
  }
  for (let i = 0; i < mesh.positions.length; i += 3) { mesh.positions[i] += center[0]; mesh.positions[i + 1] += center[1]; mesh.positions[i + 2] += center[2]; }
  return mesh;
}

/** A shape turned about a line that runs fore and aft (z) through `at`: `profile` lists [z, radius], walked with the side that is seen on the left. */
export function spun(profile: P[], sides: number, at: P = [0, 0, 0], crease = 40): Smooth {
  const mesh = turned(profile, sides, crease);
  for (const list of [mesh.positions, mesh.normals]) for (let i = 0; i < list.length; i += 3) [list[i], list[i + 1], list[i + 2]] = [list[i + 1], list[i + 2], list[i]];
  for (let i = 0; i < mesh.positions.length; i += 3) { mesh.positions[i] += at[0]; mesh.positions[i + 1] += at[1]; mesh.positions[i + 2] += at[2]; }
  return mesh;
}


/** A solid moved by a way: a mesh that has normals keeps them. */
export function shifted<T extends Solid>(solid: T, by: P): T {
  const positions = solid.positions.slice();
  for (let i = 0; i < positions.length; i += 3) { positions[i] += by[0]; positions[i + 1] += by[1]; positions[i + 2] += by[2]; }
  return { ...solid, positions };
}
