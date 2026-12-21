// What a truck carries on its frame behind the cab: a box, a flat deck, a tipping body, a tank, a ladder, a house.
import { box, type P, strut, transformMesh } from '@constructive-3d/kit';

import { type Shape } from './shape.js';
import { type Paint, turned } from './surface.js';

export function buildLoad(add: Paint, s: Shape): void {
  const { spec, W, deck, zR, zCab, top } = s, load = spec.load, from = zR + 0.04, to = zCab - 0.12, length = to - from, mid = (from + to) / 2;
  const high = (spec.loadHeightM ?? 0) > 0 ? spec.loadHeightM + s.lift : top + 0.3, tall = high - deck, wide = W * 2;
  // Mudguards over the wheels that stand outside the frame, and a bar across the back with its lamps.
  for (const axle of s.axles.filter(one => !one.steer)) {
    for (const side of [1, -1]) add('trim', box(axle.width + 0.08, 0.04, axle.r * 2.3, [side * (W - axle.width / 2 - 0.02), Math.min(deck - 0.03, axle.r * 2 + 0.06), axle.z]));
  }
  add('trim', box(wide * 0.98, 0.12, 0.08, [0, deck - 0.18, zR + 0.02]));
  for (const side of [1, -1]) {
    add('tail', box(0.2, 0.09, 0.03, [side * W * 0.78, deck - 0.18, zR - 0.025]));
    add('signal', box(0.1, 0.09, 0.03, [side * W * 0.55, deck - 0.18, zR - 0.025]));
  }
  add('plate', box(0.32, 0.12, 0.02, [0, deck - 0.18, zR - 0.025]));
  if (load === 'box' || load === 'camper') {
    add('accent', box(wide, tall, length, [0, deck + tall / 2, mid]));
    add('trim', box(wide + 0.02, 0.06, length + 0.02, [0, deck + 0.03, mid]));
    add('trim', box(wide + 0.02, 0.05, length + 0.02, [0, deck + tall - 0.025, mid]));
    for (const side of [1, -1]) add('trim', box(0.05, tall, 0.05, [side * (W - 0.02), deck + tall / 2, from + 0.02]));
    add('trim', box(0.02, tall - 0.2, 0.02, [0, deck + tall / 2, from - 0.005]));
    // A stripe along the box, where the truck has a band.
    if (spec.livery === 'side-band') for (const side of [1, -1]) add('tail', box(0.02, tall * 0.1, length * 0.98, [side * (W + 0.004), deck + tall * 0.42, mid]));
    if (load === 'camper') {
      // A house on the frame: a room over the cab, a door and windows in its sides.
      const over = Math.min(1.5, s.zf1 - zCab + 0.2);
      add('accent', box(wide, tall * 0.42, over, [0, deck + tall * 0.79, to + over / 2 - 0.02]));
      for (const side of [1, -1]) {
        add('glass', box(0.03, tall * 0.26, length * 0.3, [side * (W + 0.005), deck + tall * 0.6, mid - length * 0.12]));
        add('glass', box(0.03, tall * 0.2, over * 0.6, [side * (W + 0.005), deck + tall * 0.8, to + over * 0.45]));
        add('paint', box(0.025, 0.09, length * 0.96, [side * (W + 0.005), deck + tall * 0.3, mid]));
      }
      add('trim', box(0.03, tall * 0.74, 0.62, [-(W + 0.004), deck + tall * 0.4, mid + length * 0.28]));
      add('trim', box(0.5, 0.1, 0.7, [0, deck + tall + 0.05, mid]));
    }
  } else if (load === 'flatbed') {
    add('accent', box(wide, 0.1, length, [0, deck + 0.05, mid]));
    add('trim', box(wide, 0.7, 0.06, [0, deck + 0.4, to - 0.03]));
    for (const side of [1, -1]) for (let k = 0; k < 4; k++) add('trim', box(0.05, 0.3, 0.05, [side * (W - 0.03), deck + 0.2, from + 0.2 + k * (length - 0.4) / 3]));
  } else if (load === 'tipper') {
    const walls = Math.min(tall, 1.1);
    add('accent', box(wide, 0.1, length, [0, deck + 0.05, mid]));
    for (const side of [1, -1]) add('accent', box(0.08, walls, length, [side * (W - 0.04), deck + walls / 2, mid]));
    add('accent', box(wide, walls, 0.08, [0, deck + walls / 2, from + 0.04]));
    add('accent', box(wide, walls + 0.2, 0.08, [0, deck + walls / 2 + 0.1, to - 0.04]));
    // A hood over the cab, and ribs down the sides.
    add('accent', box(wide * 0.9, 0.06, 0.8, [0, deck + walls + 0.2, to + 0.36]));
    for (const side of [1, -1]) for (let k = 0; k < 5; k++) add('trim', box(0.04, walls, 0.08, [side * (W + 0.01), deck + walls / 2, from + 0.3 + k * (length - 0.6) / 4]));
    add('shadow', box(wide - 0.2, 0.02, length - 0.2, [0, deck + walls * 0.75, mid]));
  } else if (load === 'tank') {
    const radius = Math.min(W * 0.92, tall / 2), tank = turned([[-length / 2, 0], [-length / 2, radius * 0.7], [-length / 2 + 0.16, radius], [length / 2 - 0.16, radius], [length / 2, radius * 0.7], [length / 2, 0]], 20, 55);
    // The tank lies along the truck: turned about its own axle, then laid from back to front.
    const laid = { positions: [] as number[], normals: [] as number[], indices: tank.indices };
    for (let i = 0; i < tank.positions.length; i += 3) {
      laid.positions.push(tank.positions[i + 2], tank.positions[i + 1] + deck + radius + 0.08, mid + tank.positions[i]);
      laid.normals.push(tank.normals[i + 2], tank.normals[i + 1], tank.normals[i]);
    }
    for (let i = 0; i < laid.indices.length; i += 3) [laid.indices[i + 1], laid.indices[i + 2]] = [laid.indices[i + 2], laid.indices[i + 1]];
    add('accent', laid);
    for (const k of [-0.32, 0, 0.32]) add('trim', box(wide * 0.86, 0.12, 0.12, [0, deck + 0.06, mid + k * length]));
    for (const k of [-0.25, 0.2]) add('chrome', transformMesh(box(0.5, 0.08, 0.5, [0, 0, 0]), { translate: [0, deck + radius * 2 + 0.1, mid + k * length] }));
    for (const side of [1, -1]) add('chrome', strut([side * radius * 0.8, deck + radius * 1.72, from + 0.3], [side * radius * 0.8, deck + radius * 1.72, to - 0.3], 0.025, 6));
  } else if (load === 'ladder') {
    // A fire engine: lockers along each side, a pump panel, and a ladder laid over the top.
    const lockers = Math.min(tall * 0.62, 1.3);
    add('accent', box(wide, lockers, length, [0, deck + lockers / 2, mid]));
    for (const side of [1, -1]) {
      for (let k = 0; k < 4; k++) add('chrome', box(0.02, lockers * 0.72, length / 4 - 0.12, [side * (W + 0.006), deck + lockers * 0.5, from + (k + 0.5) * length / 4]));
      add('trim', box(0.05, 0.05, length, [side * (W - 0.03), deck + lockers + 0.025, mid]));
    }
    const rail = deck + lockers + 0.32, reach = length + 1.4, start = from + 0.1;
    for (const side of [1, -1]) {
      add('chrome', strut([side * 0.32, rail, start], [side * 0.32, rail + 0.12, start + reach], 0.035, 6));
      add('chrome', strut([side * 0.32, rail + 0.22, start], [side * 0.32, rail + 0.34, start + reach], 0.025, 6));
      for (let k = 0; k <= 10; k++) {
        const z = start + k * reach / 10, y = rail + 0.12 * k / 10;
        add('chrome', strut([side * 0.32, y, z], [side * 0.32, y + 0.22, z + (k < 10 ? reach / 20 : 0)], 0.014, 4));
      }
    }
    for (let k = 0; k <= 14; k++) add('chrome', strut([-0.32, rail + 0.12 * k / 14, start + k * reach / 14], [0.32, rail + 0.12 * k / 14, start + k * reach / 14], 0.016, 5));
    add('trim', box(0.9, 0.3, 0.9, [0, deck + lockers + 0.15, from + 0.6]));
    for (const p of [[-1, 0.3], [1, 0.3]] as P[]) add('chrome', strut([p[0] * (W + 0.01), deck + 0.25, to - 0.5], [p[0] * (W + 0.07), deck + 0.25, to - 0.5], 0.06, 8));
  }
}
