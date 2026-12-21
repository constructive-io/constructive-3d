// What a truck carries on its frame: a box, a flat deck, a tipping body, a tank, a body of lockers, a fire engine's
// body, a house. Each is a part of its own that knows nothing of the truck under it but the size it was given, so
// one chassis takes any of them.
//
// A body is built about the middle of its floor: x to its left, y up from the top of the frame, z to its front.
import { box, type P, strut } from '@constructive-3d/kit';

import { pad, type Paint, type Smooth, spun } from '../cars/sculpt/surface.js';

export type CargoKind = 'box' | 'flatbed' | 'tipper' | 'tank' | 'utility' | 'fire' | 'camper';
export interface CargoSpec {
  kind: CargoKind;
  length: number; width: number; height: number;
  /** How far a house reaches forward over the cab. */
  over: number;
  /** A stripe along each side. */
  stripe: boolean;
  /** How much of it is built: 0 a shape for far off, 3 everything. */
  detail: number;
}

/** The lid of a manhole: a low drum with a domed top, standing at a place. */
function lid(at: P): Smooth {
  const mesh = spun([[0, 0.27], [0.07, 0.27], [0.1, 0.2], [0.11, 0]], 14, [0, 0, 0], 50);
  // Turned about the line fore and aft; a lid stands upright, so it is tipped up.
  for (const list of [mesh.positions, mesh.normals]) for (let i = 0; i < list.length; i += 3) [list[i + 1], list[i + 2]] = [list[i + 2], -list[i + 1]];
  for (let i = 0; i < mesh.positions.length; i += 3) { mesh.positions[i] += at[0]; mesh.positions[i + 1] += at[1]; mesh.positions[i + 2] += at[2]; }
  return mesh;
}

export function buildCargo(add: Paint, { kind, length, width, height, over, stripe, detail }: CargoSpec): void {
  const W = width / 2, from = -length / 2, to = length / 2, fine = detail >= 1, close = detail >= 2;
  // Every body stands on bearers that lie along the frame, with sills across them.
  const bearers = (): void => {
    for (const side of [1, -1]) add('trim', box(0.09, 0.1, length - 0.1, [side * 0.43, 0.05, 0]));
    if (fine) for (let k = 0, count = Math.max(2, Math.round(length / 0.9)); k <= count; k++) add('trim', box(width - 0.06, 0.06, 0.06, [0, 0.07, from + 0.08 + k * (length - 0.16) / count]));
  };
  // Small lamps at the top corners of a tall body: amber toward the front, red toward the back.
  const markers = (top: number): void => {
    if (!close) return;
    for (const side of [1, -1]) {
      add('signal', pad([side * (W - 0.12), top - 0.05, to + 0.006], [0.05, 0.02, 0.008], 0, 4, 6, 4));
      add('tail', pad([side * (W - 0.12), top - 0.05, from - 0.006], [0.05, 0.02, 0.008], 0, 4, 6, 4));
    }
  };
  const floor = 0.1;
  if (kind === 'box' || kind === 'camper') {
    const tall = height - floor;
    bearers();
    add('accent', box(width, tall, length, [0, floor + tall / 2, 0]));
    // Rails along the foot and the top of each wall, posts at the corners, and ribs between them.
    add('trim', box(width + 0.024, 0.07, length + 0.024, [0, floor + 0.035, 0]));
    add('chrome', box(width + 0.02, 0.05, length + 0.02, [0, height - 0.025, 0]));
    for (const side of [1, -1]) for (const end of [from + 0.03, to - 0.03]) add('chrome', box(0.06, tall, 0.06, [side * (W - 0.02), floor + tall / 2, end]));
    if (fine && kind === 'box') for (const side of [1, -1]) for (let k = 1, count = Math.max(2, Math.round(length / 0.62)); k < count; k++) add('accent', box(0.018, tall - 0.14, 0.03, [side * (W + 0.006), floor + tall / 2, from + k * length / count]));
    if (stripe) for (const side of [1, -1]) add('tail', box(0.022, tall * 0.1, length * 0.98, [side * (W + 0.012), floor + tall * 0.42, 0]));
    markers(height);
    if (kind === 'box') {
      // A door at the back that rolls up: slats across it, a frame round it, a handle, and a step under.
      add('trim', box(width - 0.14, tall - 0.16, 0.02, [0, floor + tall / 2 - 0.01, from - 0.004]));
      if (fine) for (let k = 0, count = Math.max(4, Math.round(tall / 0.2)); k < count; k++) add('accent', box(width - 0.18, (tall - 0.2) / count - 0.016, 0.012, [0, floor + 0.1 + (k + 0.5) * (tall - 0.2) / count - 0.01, from - 0.018]));
      add('chrome', box(0.3, 0.04, 0.04, [0, floor + 0.2, from - 0.04]));
      add('trim', box(width * 0.7, 0.04, 0.22, [0, -0.2, from - 0.1]));
    } else {
      // A house on the frame: a room over the cab, a door and windows in its sides, a vent and a cooler on its roof.
      const room = Math.min(1.6, over);
      add('accent', box(width, tall * 0.42, room, [0, floor + tall * 0.79, to + room / 2 - 0.02]));
      add('chrome', box(width + 0.02, 0.05, room, [0, height - 0.025, to + room / 2]));
      for (const side of [1, -1]) {
        for (const [wide, high, y, z] of [[length * 0.3, tall * 0.26, tall * 0.6, -length * 0.12], [room * 0.6, tall * 0.2, tall * 0.8, to + room * 0.45]]) {
          add('trim', box(0.024, high + 0.05, wide + 0.05, [side * (W + 0.004), floor + y, z]));
          add('glass', box(0.03, high, wide, [side * (W + 0.006), floor + y, z]));
        }
        add('paint', box(0.025, 0.09, length * 0.96, [side * (W + 0.005), floor + tall * 0.3, 0]));
      }
      add('trim', box(0.03, tall * 0.74, 0.62, [-(W + 0.004), floor + tall * 0.4, length * 0.28]));
      add('accent', box(0.036, tall * 0.7, 0.56, [-(W + 0.006), floor + tall * 0.4, length * 0.28]));
      add('chrome', box(0.04, 0.03, 0.1, [-(W + 0.02), floor + tall * 0.42, length * 0.28 - 0.2]));
      add('trim', box(0.5, 0.1, 0.7, [0, height + 0.05, 0]));
      add('accent', pad([0, height + 0.1, -length * 0.25], [0.36, 0.11, 0.42], 0, 5, 10, 6));
    }
  } else if (kind === 'flatbed') {
    const board = Math.max(0.9, height - floor);
    bearers();
    add('accent', box(width, 0.06, length, [0, floor + 0.03, 0]));
    add('trim', box(width + 0.03, 0.09, length + 0.03, [0, floor + 0.005, 0]));
    // Boards laid along it, a board at its head with a frame over, and pockets along each side with stakes in them.
    if (fine) for (let k = 1; k < 8; k++) add('shadow', box(0.012, 0.004, length - 0.06, [-W + k * width / 8, floor + 0.062, 0]));
    add('accent', box(width, 0.55, 0.05, [0, floor + 0.33, to - 0.03]));
    for (const side of [1, -1]) add('trim', box(0.06, board, 0.06, [side * (W - 0.03), floor + board / 2, to - 0.03]));
    add('trim', box(width, 0.06, 0.06, [0, floor + board - 0.03, to - 0.03]));
    if (fine) for (let k = 1; k < 4; k++) add('trim', box(0.03, board - 0.55, 0.03, [-W + k * width / 4, floor + 0.55 + (board - 0.55) / 2, to - 0.03]));
    for (const side of [1, -1]) for (let k = 0, count = Math.max(3, Math.round(length)); k < count; k++) {
      const z = from + 0.25 + k * (length - 0.6) / (count - 1);
      add('trim', box(0.05, 0.34, 0.07, [side * (W - 0.03), floor + 0.2, z]));
      if (close) add('chrome', box(0.07, 0.07, 0.1, [side * (W + 0.01), floor - 0.01, z]));
    }
  } else if (kind === 'tipper') {
    const walls = Math.min(height - floor, 1.15), y = floor + 0.04, hood = Math.min(1, over + 0.5);
    bearers();
    add('accent', box(width, 0.08, length, [0, y, 0]));
    for (const side of [1, -1]) add('accent', box(0.07, walls, length, [side * (W - 0.035), y + walls / 2, 0]));
    add('accent', box(width, walls + 0.22, 0.07, [0, y + walls / 2 + 0.11, to - 0.035]));
    // A gate at the back hung from its top, a hood over the cab, ribs down the sides, a rail along their tops, and the ram that lifts it.
    add('accent', box(width - 0.02, walls - 0.04, 0.05, [0, y + walls / 2, from + 0.03]));
    for (const side of [1, -1]) add('chrome', strut([side * (W - 0.035), y + walls - 0.03, from + 0.03], [side * (W + 0.02), y + walls - 0.03, from + 0.03], 0.025, 6));
    add('accent', box(width * 0.94, 0.06, hood, [0, y + walls + 0.22, to + hood / 2 - 0.04]));
    for (const side of [1, -1]) {
      for (let k = 0, count = Math.max(3, Math.round(length / 0.75)); k <= count; k++) add('accent', box(0.05, walls, 0.09, [side * (W + 0.02), y + walls / 2, from + 0.12 + k * (length - 0.24) / count]));
      add('accent', box(0.1, 0.08, length, [side * (W + 0.01), y + walls - 0.02, 0]));
    }
    add('shadow', box(width - 0.16, 0.02, length - 0.16, [0, y + walls * 0.7, 0]));
    if (fine) add('chrome', strut([0, -0.12, to - 0.5], [0, y - 0.02, to - 0.25], 0.06, 8));
  } else if (kind === 'tank') {
    const radius = Math.min(W * 0.94, (height - 0.16) / 2), y = 0.16 + radius, dish = Math.min(0.22, radius * 0.3), round = close ? 28 : 16;
    bearers();
    // The tank: a long barrel with dished ends, hoops round it, on saddles that carry it on the frame.
    add('accent', spun([[from, 0], [from + dish * 0.15, radius * 0.5], [from + dish * 0.6, radius * 0.88], [from + dish, radius], [to - dish, radius], [to - dish * 0.6, radius * 0.88], [to - dish * 0.15, radius * 0.5], [to, 0]], round, [0, y, 0], 30));
    const saddles = Math.max(3, Math.round(length / 1.6));
    for (let k = 0; k < saddles; k++) {
      const z = from + 0.5 + k * (length - 1) / (saddles - 1);
      add('trim', box(width * 0.74, 0.16 + radius * 0.3, 0.12, [0, (0.16 + radius * 0.3) / 2 + 0.04, z]));
      if (fine) add('chrome', spun([[z - 0.03, radius + 0.008], [z + 0.03, radius + 0.008]], round, [0, y, 0]));
    }
    // Manholes along the top with a walkway and a rail beside them, a ladder up the back, and pipes along the foot to the valves.
    for (let k = 0, count = Math.max(2, Math.round(length / 2.2)); k < count; k++) add('chrome', lid([0, y + radius - 0.02, from + (k + 0.5) * length / count]));
    add('trim', box(0.5, 0.03, length * 0.8, [0, y + radius + 0.015, 0]));
    for (const side of [1, -1]) {
      add('chrome', strut([side * 0.34, y + radius + 0.28, from + length * 0.12], [side * 0.34, y + radius + 0.28, to - length * 0.12], 0.016, 6));
      if (fine) for (let k = 0; k <= 4; k++) { const z = from + length * (0.12 + 0.19 * k); add('chrome', strut([side * 0.34, y + radius, z], [side * 0.34, y + radius + 0.28, z], 0.012, 5)); }
      add('chrome', strut([side * (W * 0.72), 0.2, from + 0.4], [side * (W * 0.72), 0.2, to - 0.6], 0.04, 8));
      if (fine) for (const z of [from + 0.4, 0, to - 0.6]) add('tail', spun([[z - 0.04, 0.07], [z + 0.04, 0.07]], 10, [side * (W * 0.72), 0.2, 0]));
      add('chrome', strut([side * 0.2, 0.1, from - 0.03], [side * 0.2, y + radius * 0.9, from + 0.02], 0.014, 5));
    }
    if (fine) for (let k = 0; k < 6; k++) { const up = 0.25 + k * (y + radius * 0.8 - 0.25) / 5; add('chrome', strut([-0.2, up, from - 0.03 + 0.01 * k], [0.2, up, from - 0.03 + 0.01 * k], 0.012, 5)); }
  } else {
    // A body of lockers down each side: a service truck's, with an open well between them, or a fire engine's, with its pump and its ladder.
    const fire = kind === 'fire', lockers = Math.min((height - floor) * (fire ? 0.66 : 0.5), fire ? 1.35 : 0.95), deep = fire ? W : 0.52, top = floor + lockers;
    const pump = fire ? Math.min(0.9, length * 0.2) : 0, run = length - pump, count = Math.max(3, Math.round(run / 1.05));
    bearers();
    add('accent', box(width, 0.1, length, [0, floor + 0.05, 0]));
    for (const side of [1, -1]) {
      add('accent', box(deep, lockers, run, [side * (W - deep / 2), floor + lockers / 2, from + run / 2]));
      for (let k = 0; k < count; k++) {
        const wide = run / count - 0.1, z = from + (k + 0.5) * run / count, x = side * (W + 0.004);
        // Each locker has a door: one that rolls up, in slats, on a fire engine; a plain one with a handle otherwise.
        add(fire ? 'chrome' : 'accent', box(0.02, lockers * 0.78, wide, [x, floor + lockers * 0.5, z]));
        add('trim', box(0.012, lockers * 0.78 + 0.04, wide + 0.04, [x - side * 0.006, floor + lockers * 0.5, z]));
        if (close && fire) for (let n = 1; n < 7; n++) add('shadow', box(0.022, 0.005, wide - 0.02, [x + side * 0.001, floor + lockers * (0.11 + 0.78 * n / 7), z]));
        if (close) add(fire ? 'trim' : 'chrome', box(0.03, 0.03, 0.14, [x + side * 0.012, floor + lockers * (fire ? 0.16 : 0.72), z]));
      }
      add('chrome', box(0.05, 0.04, run, [side * (W - 0.02), top + 0.02, from + run / 2]));
    }
    if (fire) {
      // The pump, between the cab and the lockers: a panel of dials and valves on each side, and the mouths the hoses screw to.
      add('accent', box(width - 0.04, lockers + 0.25, pump, [0, floor + (lockers + 0.25) / 2, to - pump / 2]));
      for (const side of [1, -1]) {
        add('chrome', box(0.02, lockers * 0.86, pump - 0.14, [side * (W - 0.012), floor + lockers * 0.52, to - pump / 2]));
        for (const [dz, dy, r, slot] of [[-0.2, 0.74, 0.05, 'trim'], [0, 0.74, 0.05, 'trim'], [0.2, 0.74, 0.05, 'trim'], [-0.16, 0.3, 0.075, 'chrome'], [0.14, 0.3, 0.075, 'chrome'], [0, 0.52, 0.04, 'tail']] as [number, number, number, string][]) {
          add(slot, strut([side * (W - 0.01), floor + lockers * dy, to - pump / 2 + dz], [side * (W + (slot === 'chrome' ? 0.09 : 0.02)), floor + lockers * dy, to - pump / 2 + dz], r, 10));
        }
      }
      // A bed of hose folded between the lockers, the lid of its tank, and the ladder on its rack over them.
      add('signal', box(width - 0.72, 0.14, run * 0.5, [0, top + 0.07, from + run * 0.3]));
      add('trim', box(width - 0.5, 0.1, run * 0.34, [0, top + 0.05, from + run * 0.78]));
      const rail = top + 0.42, reach = run + pump + Math.min(1.3, over + 0.9), start = from + 0.1;
      for (const side of [1, -1]) {
        for (const z of [start + 0.3, start + reach * 0.55]) add('trim', strut([side * 0.42, top, z], [side * 0.34, rail - 0.02, z], 0.025, 5));
        add('chrome', strut([side * 0.32, rail, start], [side * 0.32, rail + 0.1, start + reach], 0.034, 6));
        add('chrome', strut([side * 0.32, rail + 0.24, start], [side * 0.32, rail + 0.34, start + reach], 0.024, 6));
        for (let k = 0; k <= 10; k++) { const z = start + k * reach / 10, up = rail + 0.1 * k / 10; add('chrome', strut([side * 0.32, up, z], [side * 0.32, up + 0.24, z + (k < 10 ? reach / 20 : 0)], 0.013, 4)); }
      }
      for (let k = 0; k <= 16; k++) add('chrome', strut([-0.32, rail + 0.1 * k / 16, start + k * reach / 16], [0.32, rail + 0.1 * k / 16, start + k * reach / 16], 0.015, 5));
      // Lamps that flash, at the top of the back.
      for (const side of [1, -1]) add(side > 0 ? 'beaconLeft' : 'beaconRight', pad([side * (W - 0.16), top + 0.1, from + 0.05], [0.1, 0.06, 0.05], 0, 4, 8, 6));
    } else {
      // A rack over the well for ladders and pipe, and a board across the back to stand on.
      add('shadow', box(width - 2 * deep, 0.02, length - 0.1, [0, floor + 0.11, 0]));
      for (const z of [from + 0.15, to - 0.15]) {
        for (const side of [1, -1]) add('trim', strut([side * (W - 0.06), top, z], [side * (W - 0.06), top + 0.8, z], 0.022, 5));
        add('trim', strut([-(W - 0.06), top + 0.8, z], [W - 0.06, top + 0.8, z], 0.022, 5));
      }
      for (const side of [1, -1]) add('trim', strut([side * (W - 0.06), top + 0.8, from + 0.15], [side * (W - 0.06), top + 0.8, to - 0.15], 0.022, 5));
      add('chrome', box(width, 0.04, 0.24, [0, floor - 0.12, from - 0.1]));
    }
    markers(top + 0.02);
  }
}
