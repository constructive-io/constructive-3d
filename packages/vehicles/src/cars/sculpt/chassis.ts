// The chassis of a truck, behind its cab: the frame every body is carried on, and what hangs from it. Its rails are
// the narrow part of the body's own skin; built here are the axles and their springs, the shaft that drives them,
// a tank for fuel and a box for batteries, steps up to the cab, guards over the back wheels with flaps behind them,
// a bar across the back that a car cannot run under, the lamps on it, and a pipe for the exhaust.
import { box, type P, strut } from '@constructive-3d/kit';

import { buildLamp } from '../../lamps/build.js';
import { type Shape } from './shape.js';
import { blob, mix, type Paint, placed, sheet, type Smooth, spun } from './surface.js';

/** Where a truck's load goes, in the frame the car is built in: the middle of the top of its frame, and the room there is for it. */
export interface LoadMount { center: P; length: number; width: number; height: number; over: number }

export function buildChassis(add: Paint, s: Shape): LoadMount {
  const { spec, W, deck, zR, zCab, zr0, zf0, zf1, top } = s, detail = spec.detail ?? 2, fine = detail >= 1, close = detail >= 2;
  const rails = W * 0.44, rear = s.axles.filter(one => !one.steer), front = s.axles.find(one => one.steer), first = rear[0], last = rear[rear.length - 1];
  const from = zR + 0.04, to = zCab - 0.12, high = (spec.loadHeightM ?? 0) > 0 ? (spec.loadHeightM ?? 0) + s.lift : top + 0.3;
  const mount: LoadMount = { center: [0, deck, (from + to) / 2], length: to - from, width: W * 2, height: high - deck, over: zf1 - zCab + 0.2 };

  // Axles: a beam between the front wheels; behind, a tube with the gears in a round case at its middle, hung on leaf springs.
  if (front && fine) add('frame', strut([-(W - 0.3), front.r, front.z], [W - 0.3, front.r, front.z], 0.05, 6));
  for (const axle of rear) {
    add('frame', strut([-(W - 0.3), axle.r, axle.z], [W - 0.3, axle.r, axle.z], 0.065, 8));
    if (fine) for (const half of [[0, 0.5], [0.5, 1]]) add('frame', blob([0, axle.r, axle.z], [0.2, 0.2, 0.22], 10, 6, half[0], half[1]));
    if (fine) for (const side of [1, -1]) {
      const x = side * (rails + 0.07), reach = Math.min(0.62, axle.r * 1.25);
      // A spring is a stack of leaves, bowed: longest on top, held to the frame at each end.
      for (const [share, sag] of [[1, 0], [0.74, 0.03], [0.5, 0.06]]) {
        const rows: P[][] = [];
        for (let k = -4; k <= 4; k++) { const t = k / 4, z = axle.z + t * reach * share, y = axle.r + 0.1 + 0.14 * t * t * share * share - sag; rows.push([[x - 0.035, y, z], [x + 0.035, y, z]]); }
        sheet(add, rows, { slot: 'frame', toward: () => [0, 1, 0] });
      }
      for (const way of [1, -1]) add('frame', strut([x, axle.r + 0.24, axle.z + way * reach], [x, deck - 0.2, axle.z + way * reach], 0.022, 5));
    }
  }
  if (fine && first) add('frame', strut([0, first.r + 0.02, first.z + 0.2], [0, Math.max(first.r, deck - 0.34), zCab + 0.3], 0.04, 6));

  // Between the cab and the back wheels: a tank on one side, strapped to the frame, and a box on the other.
  const room = first ? (zCab - 0.12) - (first.z + first.r + 0.16) : 0;
  if (fine && first && room > 0.7) {
    const long = Math.min(1.25, room - 0.08), radius = Math.min(0.27, (deck - s.y0) * 0.36), z = zCab - 0.14 - long / 2, y = deck - 0.2 - radius, x = Math.min(W - radius - 0.03, rails + radius + 0.05);
    add('chrome', spun([[z - long / 2, 0], [z - long / 2 + 0.01, radius * 0.9], [z - long / 2 + 0.05, radius], [z + long / 2 - 0.05, radius], [z + long / 2 - 0.01, radius * 0.9], [z + long / 2, 0]], close ? 20 : 12, [x, y, 0], 50));
    for (const share of [-0.28, 0.28]) add('frame', spun([[z + share * long - 0.025, radius + 0.006], [z + share * long + 0.025, radius + 0.006]], close ? 20 : 12, [x, y, 0]));
    if (close) add('frame', strut([x, y + radius - 0.01, z + long * 0.3], [x, y + radius + 0.05, z + long * 0.3], 0.045, 8));
    const wide = Math.min(0.62, long * 0.6);
    add('frame', box(0.44, 0.42, wide, [-x, y + 0.04, z + (long - wide) / 2]));
    add('chrome', box(0.47, 0.03, wide + 0.03, [-x, y + 0.26, z + (long - wide) / 2]));
  }
  // Steps up to each door of the cab.
  const doorZ = mix(zr0, zf0, 0.46), stepY = Math.max(0.3, s.bottom(doorZ) - 0.16);
  if (s.bottom(doorZ) > 0.42) for (const side of [1, -1]) {
    add('frame', box(0.24, 0.05, 0.56, [side * (W - 0.1), stepY, doorZ]));
    add('chrome', box(0.2, 0.012, 0.5, [side * (W - 0.1), stepY + 0.03, doorZ]));
    for (const way of [1, -1]) add('frame', strut([side * (W - 0.14), stepY, doorZ + way * 0.24], [side * (W - 0.2), s.bottom(doorZ) + 0.02, doorZ + way * 0.24], 0.014, 4));
  }

  // A guard over the back wheels: up behind the last of them, over their tops and down in front of the first, with a flap hung behind.
  if (first && last) {
    const R = first.r + 0.075, path: P[] = [], inner = W - first.width * 2 - 0.07;
    for (let k = 0; k <= 5; k++) { const a = Math.PI * (1.08 - 0.58 * k / 5); path.push([last.z + R * Math.cos(a), last.r + R * Math.sin(a)]); }
    for (let k = 0; k <= 5; k++) { const a = Math.PI * (0.5 - 0.58 * k / 5); path.push([first.z + R * Math.cos(a), first.r + R * Math.sin(a)]); }
    const low = Math.min(deck - 0.02, first.r + R);
    sheet(add, path.map(([z, y]) => { const up = Math.min(y, low); return [[inner, up, z], [W + 0.02, up, z], [W + 0.02, up - 0.06, z]]; }), { slot: 'frame', toward: p => [0.4, p[1] - first.r, 0], mirror: true });
    for (const side of [1, -1]) add('seal', box(first.width * 2 + 0.04, first.r * 0.95, 0.014, [side * (W - first.width - 0.02), first.r * 0.72, last.z - R - 0.02]));
  }

  // The bar at the back: hung low from the frame, so that a car that runs into the truck meets it. The lamps are on a board above it.
  const barY = Math.min(0.56, deck - 0.36);
  add('frame', box(W * 1.86, 0.1, 0.08, [0, barY, zR + 0.05]));
  for (const side of [1, -1]) add('frame', strut([side * rails * 0.86, barY, zR + 0.06], [side * rails * 0.86, deck - 0.2, zR + 0.16], 0.03, 5));
  if (close) for (const side of [1, -1]) add('tail', box(W * 0.5, 0.035, 0.006, [side * W * 0.55, barY, zR + 0.008]));
  add('frame', box(W * 1.96, 0.16, 0.05, [0, deck - 0.2, zR + 0.03]));
  for (const side of [1, -1]) {
    buildLamp((slot, solid) => add(slot, placed(solid as Smooth, [side * W * 0.7, deck - 0.2, zR - 0.004], 180, side > 0)), { kind: 'tail', width: Math.min(0.44, W * 0.4), height: 0.11, depth: -0.02, housing: false, cover: false, detail });
    add('tailDark', box(Math.min(0.46, W * 0.42), 0.12, 0.012, [side * W * 0.7, deck - 0.2, zR + 0.002]));
  }
  add('plate', box(0.32, 0.12, 0.014, [0, deck - 0.2, zR - 0.004]));

  // A heavy truck breathes out through a pipe that stands behind its cab.
  if (fine && (first?.r ?? 0) >= 0.47) {
    const x = -(W - 0.16), z = zCab - 0.07;
    add('chrome', strut([x, deck - 0.1, z], [x, top + 0.22, z], 0.05, 8));
    add('frame', strut([x, deck + 0.3, z], [x, deck + 1.1, z], 0.068, 8));
  }
  return mount;
}
