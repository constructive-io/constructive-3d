// The body of a sculpted car: one skin from tail to nose over the sections of its shape, cut away over the wheels
// and opened where there is a cabin or a bed, closed at each end by a face that bows. Lamps, the grille and the
// bumpers are patches of the skin itself, so they lie flush and turn the corner with it.
import { type P } from '@constructive-3d/kit';

import { type Section, type Shape } from './shape.js';
import { clamp, type Paint, sheet } from './surface.js';

export interface BodyMade {
  /** How far forward (or back) the face of an end is at a place on it: `end` 1 the nose, -1 the tail. */
  faceZ: (end: number, x: number, y: number) => number;
  /** How wide the opening in the top is at a station: the cabin's, or a bed's. */
  opening: (z: number) => number;
  /** The floor of the cabin. */
  floorY: number;
}

/** Where across an end face its columns stand, as shares of its half-width. */
const ACROSS = [-1, -0.92, -0.76, -0.56, -0.5, -0.3, -0.1, 0.1, 0.3, 0.5, 0.56, 0.76, 0.92, 1];
const within = (value: number, [low, high]: number[]): boolean => value >= low && value < high;

export function buildBody(add: Paint, s: Shape): BodyMade {
  const { spec, zR, zF, zr0, zf0, cF, cR, W, belt, deck, y0, truck, bed, open, clear, zCab } = s;
  const lamps = spec.lamps ?? 'block', grille = spec.grille ?? 'bars', bumper = spec.bumper ?? 'body', livery = spec.livery;
  const floorY = y0 + 0.07;

  // Openings in the top: over the seats, where they are seen, and over a bed.
  const base = s.ring(0), cz = (base.zf + base.zr) / 2, bz = (base.zf - base.zr) / 2, cabinA = open ? base.a * 0.9 : base.a;
  const cabin = clear || open;
  const bedFrom = zR + cR + 0.1, bedTo = zr0 - 0.1;
  const opening = (z: number): number => {
    let wide = 0;
    if (cabin && Math.abs(z - cz) < bz) wide = Math.max(0, cabinA * (1 - Math.abs((z - cz) / bz) ** s.plan) ** (1 / s.plan) - 0.035);
    if (bed && z > bedFrom && z < bedTo) wide = Math.max(wide, s.half(z) - 0.11);
    return wide;
  };

  // Stations: close together where the body turns (its ends, the arches, the ends of an opening), apart where it runs straight.
  const hard: number[] = [], soft: number[] = [];
  const edge = (z: number): void => { if (z > zR + 1e-3 && z < zF - 1e-3) hard.push(z - 1e-5, z + 1e-5); };
  for (let k = 0; k <= 6; k++) {
    const u = Math.sin(k * Math.PI / 12);
    hard.push(zF - cF + cF * u);
    if (!truck) hard.push(zR + cR - cR * u);
  }
  if (truck) { hard.push(zR); edge(zCab); }
  for (const axle of s.axles) {
    const reach = s.archRadius(axle.r);
    if (!Number.isFinite(s.arch(axle.z))) continue;
    edge(axle.z - reach); edge(axle.z + reach);
    for (let k = 1; k < 12; k++) hard.push(axle.z + reach * Math.cos(k * Math.PI / 12));
  }
  if (cabin) for (const e of [0.0004, 0.004, 0.015, 0.04, 0.09, 0.17, 0.3]) hard.push(cz - bz * (1 - e), cz + bz * (1 - e));
  if (bed) { edge(bedFrom); edge(bedTo); }
  if (livery === 'doors') { edge(zf0 - 0.04); edge(zr0 + 0.06); }
  for (let z = zR; z <= zF; z += 0.19) soft.push(z);
  hard.sort((a, b) => a - b);
  const zs = [...hard, ...soft.filter(z => hard.every(h => Math.abs(h - z) > 0.07))].filter(z => z >= zR - 1e-9 && z <= zF + 1e-9).sort((a, b) => a - b)
    .filter((z, i, all) => i === 0 || z - all[i - 1] > 5e-6);

  const stations: Section[] = zs.map(z => s.section(z, s.arch(z), opening(z)));
  const rowOf = (station: Section): P[] => station.points.map(([x, y]) => [x, y, station.z]);
  const middle = (y0 + belt) / 2, outward = (p: P): P => [p[0], p[1] - middle, 0];

  // What a patch of the skin is painted as, by where it is: how high up the wall (0 at the sill, 1 at the shoulder) and how far along.
  const lampF = lamps === 'slim' ? [0.66, 0.84] : [0.62, 0.9], lampR = lamps === 'slim' ? [0.7, 0.84] : [0.64, 0.9];
  const heightOf = (station: Section, j: number): number => ((station.points[j][1] + station.points[j + 1][1]) / 2 - station.bottom) / Math.max(1e-6, station.shoulder - station.bottom);
  const skin = (from: number) => (i: number, j: number): string => {
    const a = stations[from + i], b = stations[from + i + 1], z = (a.z + b.z) / 2, wall = j + 1 < a.wall, v = heightOf(a, j);
    if (truck && z < zCab) return 'trim';
    if (wall && lamps !== 'round') {
      if (z > zF - cF * 0.72 && within(v, lampF)) return 'light';
      if (!truck && z < zR + cR * 0.72 && within(v, lampR)) return 'tail';
    }
    if (wall && bumper === 'guard' && (v < 0.14 || (v < 0.33 && (z > zF - cF - 0.14 || z < zR + cR + 0.14)))) return 'trim';
    if (wall && livery === 'two-tone' && v < 0.43) return 'accent';
    if (wall && livery === 'doors' && v > 0.1 && z > zr0 + 0.06 && z < zf0 - 0.04) return 'accent';
    return 'paint';
  };
  const last = stations.length - 1, breaks = truck ? [stations.findIndex(one => one.z > zCab)] : [];
  let from = 0;
  for (const to of [...breaks, last + 1]) {
    sheet(add, stations.slice(from, to).map(rowOf), {
      slotOf: skin(from), toward: outward, mirror: true,
      pin: i => (from + i === last ? [0, 0, 1] : from + i === 0 && !truck ? [0, 0, -1] : undefined) as P,
    });
    // The back wall of a cab, where the body steps in to the frame.
    if (to <= last) sheet(add, [rowOf(stations[to - 1]), rowOf(stations[to])], { toward: () => [0, 0, -1], mirror: true });
    from = to;
  }

  // The end faces. Each is the last section filled in, bowed out in the middle and meeting the skin without a crease.
  const face = (end: number): ((x: number, y: number) => number) => {
    const station = stations[end > 0 ? last : 0], rise = station.shoulder - station.bottom, wallTop = station.points[station.wall - 1][1];
    const bow = (truck && end < 0 ? 0 : 0.018 + 0.05 * s.crown) * clamp(station.half / (W * 0.8));
    const ease = (t: number): number => 1 - (1 - clamp(t)) ** 2;
    const tall = (y: number): number => ease((y - station.bottom) / (0.3 * rise)) * ease((wallTop - y) / (0.3 * rise));
    return (x, y) => station.z + end * bow * (1 - clamp(Math.abs(x) / Math.max(1e-6, s.wallX(station.z, clamp(y, station.bottom, wallTop)))) ** 2) ** 2 * tall(y);
  };
  const faces = { 1: face(1), '-1': face(-1) } as Record<string, (x: number, y: number) => number>;
  for (const end of [1, -1]) {
    const station = stations[end > 0 ? last : 0], at = faces[end];
    const rows = station.points.map(([x, y]) => ACROSS.map((a): P => [a * x, y, Math.abs(a) === 1 ? station.z : at(a * x, y)]));
    sheet(add, rows, {
      toward: () => [0, 0, end], pin: (_, j) => (j === 0 || j === ACROSS.length - 1 ? [0, 0, end] : undefined) as P,
      slotOf: (i, j) => {
        const v = heightOf(station, i), a = Math.abs(ACROSS[j] + ACROSS[j + 1]) / 2, wall = i + 1 < station.wall;
        if (truck && end < 0) return 'trim';
        if (!wall) return 'paint';
        if (end > 0) {
          if (lamps === 'block' && a > 0.56 && within(v, lampF)) return 'light';
          if (lamps === 'block' && a > 0.76 && within(v, [0.5, 0.62])) return 'signal';
          if (lamps === 'slim' && a > 0.3 && within(v, lampF)) return 'light';
          if (grille !== 'none' && a < 0.5 && within(v, lamps === 'slim' ? [0.36, 0.62] : [0.5, 0.86])) return 'trim';
          if (a < (grille === 'none' ? 0.5 : 0.56) && within(v, [0.08, grille === 'none' ? 0.3 : 0.33])) return 'trim';
        } else {
          if (lamps === 'block' && a > 0.5 && within(v, lampR)) return 'tail';
          if (lamps === 'block' && within(a, [0.3, 0.5]) && within(v, [0.72, 0.9])) return 'signal';
          if (lamps === 'slim' && within(v, lampR)) return 'tail';
          if (a < 0.56 && within(v, [0.06, 0.2])) return 'trim';
        }
        if (bumper === 'guard' && v < 0.33) return 'trim';
        return 'paint';
      },
    });
  }

  // Underneath: a floor from sill to sill, which rises over the wheels as the roof of their arches.
  // Between the wheels the floor keeps under the body's top, where a low bonnet passes below the top of an arch.
  sheet(add, stations.map(station => {
    const [x, y] = station.points[0], inner = (share: number): P => [x * share, Math.min(y, s.topY(station.z, Math.abs(x * share)) - 0.06), station.z];
    return [[-x, y, station.z], inner(-0.7), inner(0), inner(0.7), [x, y, station.z]] as P[];
  }), { slot: 'shadow', toward: () => [0, -1, 0] });

  // Inside an opening: walls down from its edge, and a floor.
  const lined = (inside: (z: number) => boolean, depth: (station: Section) => number, wallSlot: string, floorSlot: string): void => {
    const run = stations.filter(station => inside(station.z) && opening(station.z) > 0.03);
    if (run.length < 2) return;
    const rim = (station: Section): P => { const [x, y] = station.points[station.points.length - 1]; return [x, y, station.z]; };
    const foot = (station: Section): P => [rim(station)[0] - 0.015, depth(station), station.z];
    sheet(add, run.map(station => [rim(station), foot(station)]), { slot: wallSlot, toward: p => [-p[0], 0, 0], mirror: true });
    sheet(add, run.map(station => [[-foot(station)[0], foot(station)[1], station.z], foot(station)]), { slot: floorSlot, toward: () => [0, 1, 0] });
    for (const [station, way] of [[run[0], 1], [run[run.length - 1], -1]] as [Section, number][]) {
      const top = rim(station), low = foot(station);
      if (top[0] > 0.05) sheet(add, [[[-top[0], top[1], top[2]], top], [[-low[0], low[1], low[2]], low]], { slot: wallSlot, toward: () => [0, 0, way] });
    }
  };
  if (cabin) lined(z => Math.abs(z - cz) < bz, () => floorY, 'interior', 'interior');
  if (bed) lined(z => z > bedFrom && z < bedTo, () => deck, 'paint', 'paintShade');

  return { faceZ: (end, x, y) => faces[end > 0 ? '1' : '-1'](x, y), opening, floorY };
}
