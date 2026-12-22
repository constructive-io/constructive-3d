// The body of a sculpted car: one skin from tail to nose over the sections of its shape, cut away over the wheels
// and opened where there is a cabin or a bed, closed at each end by a face that bows. Lamps, the grille and the
// bumpers are patches of the skin itself, so they lie flush and turn the corner with it.
//
// A car is pressed in panels, and where two meet there is a gap a few millimetres wide. Those gaps are built: a
// groove sunk into the skin, dark at its floor. Round a door and across a bonnet it is a pair of stations close
// together with the skin between them pushed in; along the edge of a bonnet or the top of a bumper it is a pair of
// points close together in every section, pushed in where the line runs.
import { type P } from '@constructive-3d/kit';

import { LAMP_RAILS, RAILS, type Section, type Shape } from './shape.js';
import { clamp, mix, type Paint, sheet } from './surface.js';

export interface BodyMade {
  /** How far forward (or back) the face of an end is at a place on it: `end` 1 the nose, -1 the tail. */
  faceZ: (end: number, x: number, y: number) => number;
  /** How wide the opening in the top is at a station: the cabin's, or a bed's. */
  opening: (z: number) => number;
  /** The floor of the cabin. */
  floorY: number;
  /** Where the gaps round its doors are, from the front one back. */
  doors: number[];
}

/** Half the width of a gap between two panels, and how deep it is. */
const GAP = 0.0042, SUNK = 0.007;

/** Where across an end face its columns stand, as shares of its half-width. */
const ACROSS = [-1, -0.92, -0.76, -0.56, -0.5, -0.3, -0.1, 0.1, 0.3, 0.5, 0.56, 0.76, 0.92, 1];
const within = (value: number, [low, high]: number[]): boolean => value >= low && value < high;

export function buildBody(add: Paint, s: Shape): BodyMade {
  const { spec, b, zR, zF, zr0, zf0, cF, cR, W, belt, deck, y0, truck, bed, open, clear, zCab, coach, zCowl } = s;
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
  if (coach) edge(zCowl);
  for (const axle of s.axles) {
    const reach = s.archRadius(axle.r);
    if (!Number.isFinite(s.arch(axle.z))) continue;
    edge(axle.z - reach); edge(axle.z + reach);
    for (let k = 1; k < 12; k++) hard.push(axle.z + reach * Math.cos(k * Math.PI / 12));
  }
  if (cabin) for (const e of [0.0004, 0.004, 0.015, 0.04, 0.09, 0.17, 0.3]) hard.push(cz - bz * (1 - e), cz + bz * (1 - e));
  if (bed) { edge(bedFrom); edge(bedTo); }
  if (livery === 'doors') { edge(zf0 - 0.04); edge(zr0 + 0.06); }
  // The gaps that run across the body: round each door, down the wall; and at the back of the bonnet and the front of the boot, across the top.
  const fine = (spec.detail ?? 2) >= 1, two = open || b.windows === 'coupe' || b.windows === 'one' || b.windows === 'panel' || truck;
  // A bus has one door, of two leaves, behind its windscreen.
  const doors = coach ? [zf0 - 0.16, zf0 - 0.62, zf0 - 1.08] : b.windows === 'row' ? [] : two ? [zf0 - 0.05, mix(zr0, zf0, truck ? 0.08 : 0.42)] : [zf0 - 0.05, mix(zr0, zf0, 0.5), zr0 + 0.07];
  const lidF = [zf0 + 0.12, zF - cF * 0.62], lidR = zr0 - zR > 0.6 && !bed && !truck ? [zR + cR * 0.62, zr0 - 0.1] : undefined;
  const across: { z: number; top: boolean }[] = fine ? [...doors.map(z => ({ z, top: false })), ...(b.windows === 'row' ? [] : [...lidF, ...(lidR ?? [])].map(z => ({ z, top: true })))] : [];
  for (const { z } of across) hard.push(z - GAP, z - GAP * 0.45, z + GAP * 0.45, z + GAP);
  for (let z = zR; z <= zF; z += 0.19) soft.push(z);
  hard.sort((a, b) => a - b);
  const zs = [...hard, ...soft.filter(z => hard.every(h => Math.abs(h - z) > 0.07))].filter(z => z >= zR - 1e-9 && z <= zF + 1e-9).sort((a, b) => a - b)
    .filter((z, i, all) => i === 0 || z - all[i - 1] > 5e-6);

  const stations: Section[] = zs.map(z => s.section(z, s.arch(z), opening(z)));
  // Which gap a station is in the floor of, if any; and where the lines along the body run.
  const gapAt = stations.map(station => across.find(gap => Math.abs(station.z - gap.z) < GAP * 0.5));
  const clearOf = (z: number): boolean => !Number.isFinite(s.arch(z));
  const bumperRuns = (z: number): boolean => fine && bumper === 'body' && clearOf(z) && (z > zF - cF - 0.24 || (!truck && z < zR + cR + 0.24));
  const lidRuns = (z: number): boolean => fine && b.windows !== 'row' && ((z > lidF[0] && z < lidF[1]) || (!!lidR && z > lidR[0] && z < lidR[1]));
  const sunkAt = (i: number, j: number): boolean => {
    const station = stations[i], gap = gapAt[i];
    if (gap && opening(station.z) < 0.03 && (gap.top ? j >= RAILS.lid[0] : j >= 1 && j < station.turned)) return true;
    if (gap && !gap.top && j >= 1 && j < station.turned) return true;
    return (RAILS.bumper.includes(j) && bumperRuns(station.z)) || (RAILS.lid.includes(j) && lidRuns(station.z));
  };
  // Sunk points are moved in, across the skin: square to the section where they stand.
  stations.forEach((station, i) => {
    const before = station.points.map(point => [...point]);
    station.points.forEach((point, j) => {
      if (!sunkAt(i, j)) return;
      const a = before[Math.max(0, j - 1)], c = before[Math.min(before.length - 1, j + 1)], along = [c[0] - a[0], c[1] - a[1]], long = Math.hypot(along[0], along[1]) || 1;
      point[0] -= along[1] / long * SUNK;
      point[1] += along[0] / long * SUNK;
    });
  });
  const rowOf = (station: Section): P[] => station.points.map(([x, y]) => [x, y, station.z]);
  const middle = (y0 + belt) / 2, outward = (p: P): P => [p[0], p[1] - middle, 0];

  // What a patch of the skin is painted as, by where it is: how high up the wall (0 at the sill, 1 at the shoulder) and how far along.
  // A lamp is let in between two rails of the wall, so its edges run level with the lines of the body.
  const lampRails = LAMP_RAILS[lamps === 'slim' ? 'slim' : 'block'], lamped = (j: number): boolean => j >= lampRails[0] && j < lampRails[1];
  const heightOf = (station: Section, j: number): number => ((station.points[j][1] + station.points[j + 1][1]) / 2 - station.bottom) / Math.max(1e-6, station.shoulder - station.bottom);
  // Where a headlamp is, the skin is open, and the lamp is built in the opening behind a clear cover; a tail lamp is
  // dark red glass with its lights standing in it. A car built to be seen from far off has plain lenses in their place.
  const headlamp = fine ? (clear ? 'cover' : '') : 'light', tailLamp = fine ? 'tailDark' : 'tail';
  const skin = (from: number) => (i: number, j: number, side: number): string => {
    const a = stations[from + i], b = stations[from + i + 1], z = (a.z + b.z) / 2, wall = j + 1 < a.wall, v = heightOf(a, j);
    if (truck && z < zCab) return 'frame';
    // The door of a bus is on its right: two leaves of glass in dark frames, from the step up.
    if (coach && side < 0 && wall && z < zf0 - 0.2 && z > zf0 - 1.04 && Math.abs(z - (zf0 - 0.62)) > 0.04 && v > 0.16 && v < 0.96) return 'glass';
    if (coach && side < 0 && wall && z < zf0 - 0.16 && z > zf0 - 1.08 && v > 0.1) return 'trim';
    // The floor of a gap is dark: between the two stations of one that runs across, or the two points of one that runs along.
    if (sunkAt(from + i, j) && sunkAt(from + i, j + 1) && sunkAt(from + i + 1, j) && sunkAt(from + i + 1, j + 1)) return 'shadow';
    // The sill under the doors, and the skirt under each bumper, are of black plastic.
    if (fine && j === 0 && !Number.isFinite(s.arch(z))) return 'trim';
    if (wall && lamps !== 'round') {
      if (z > zF - cF * 0.72 && lamped(j)) return headlamp;
      if (!truck && z < zR + cR * 0.72 && lamped(j)) return tailLamp;
    }
    if (wall && bumper === 'guard' && (v < 0.14 || (v < 0.33 && (z > zF - cF - 0.14 || z < zR + cR + 0.14)))) return 'trim';
    if (wall && livery === 'two-tone' && v < 0.43) return 'accent';
    if (wall && livery === 'doors' && v > 0.1 && z > zr0 + 0.06 && z < zf0 - 0.04) return 'accent';
    return 'paint';
  };
  const last = stations.length - 1, breaks = truck ? [stations.findIndex(one => one.z > zCab)] : coach ? [stations.findIndex(one => one.z > zCowl)] : [];
  let from = 0;
  for (const to of [...breaks, last + 1]) {
    sheet(add, stations.slice(from, to).map(rowOf), {
      slotOf: skin(from), toward: outward, mirror: true,
      pin: i => (from + i === last ? [0, 0, 1] : from + i === 0 && !truck ? [0, 0, -1] : undefined) as P,
    });
    // The back wall of a cab, where the body steps in to the frame.
    // And the front wall of a bus, over its bonnet.
    if (to <= last) sheet(add, [rowOf(stations[to - 1]), rowOf(stations[to])], { toward: () => [0, 0, coach ? 1 : -1], mirror: true });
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
    // The line where a bumper ends goes on round the corner and across the face.
    const lined = fine && bumper === 'body' && !(truck && end < 0);
    const rows = station.points.map(([x, y], i) => ACROSS.map((a): P => [a * x, y, (Math.abs(a) === 1 ? station.z : at(a * x, y)) - (lined && RAILS.bumper.includes(i) ? end * SUNK : 0)]));
    sheet(add, rows, {
      toward: () => [0, 0, end], pin: (_, j) => (j === 0 || j === ACROSS.length - 1 ? [0, 0, end] : undefined) as P,
      slotOf: (i, j) => {
        const v = heightOf(station, i), a = Math.abs(ACROSS[j] + ACROSS[j + 1]) / 2, wall = i + 1 < station.wall;
        if (truck && end < 0) return 'frame';
        if (!wall) return 'paint';
        if (lined && i === RAILS.bumper[0]) return 'shadow';
        if (fine && i === 0) return 'trim';
        if (end > 0) {
          if (lamps === 'block' && a > 0.56 && lamped(i)) return headlamp;
          if (!fine && lamps === 'block' && a > 0.76 && within(v, [0.5, 0.62])) return 'signal';
          if (lamps === 'slim' && a > 0.3 && lamped(i)) return headlamp;
          if (grille !== 'none' && a < 0.5 && within(v, lamps === 'slim' ? [0.36, 0.62] : [0.5, 0.86])) return 'trim';
          if (a < (grille === 'none' ? 0.5 : 0.56) && within(v, [0.08, grille === 'none' ? 0.3 : 0.33])) return 'trim';
        } else {
          if (lamps === 'block' && a > 0.5 && lamped(i)) return tailLamp;
          if (!fine && lamps === 'block' && within(a, [0.3, 0.5]) && within(v, [0.72, 0.9])) return 'signal';
          if (lamps === 'slim' && lamped(i)) return tailLamp;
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
  // The floor inside keeps over the roof of a wheel's arch, so that none of it is seen from below.
  if (cabin) lined(z => Math.abs(z - cz) < bz, station => Math.max(floorY, station.points[0][1] + 0.03), 'interior', 'interior');
  if (bed) lined(z => z > bedFrom && z < bedTo, () => deck, 'paint', 'paintShade');

  return { faceZ: (end, x, y) => faces[end > 0 ? '1' : '-1'](x, y), opening, floorY, doors };
}
