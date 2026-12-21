// The cabin of a sculpted car: rings of pillar and glass that narrow as they rise, turned over into a crowned
// roof. Each ring is a rounded rectangle in plan (a superellipse), so the windscreen and the back window bow and
// the pillars are the corners. Glass is the patches of it between the pillars: it is cut out of the same surface.
import { box, type P, strut } from '@constructive-3d/kit';

import { type Shape } from './shape.js';
import { mix, type Paint, sheet } from './surface.js';

interface Column { arc: 'rear' | 'side' | 'front'; c: number }

/** Where the panes of a side stand, as shares of its length from the back pillar to the front one. */
function panesOf(windows: string, length: number): number[][] {
  const count = Math.max(2, Math.round(length / 1.15));
  return ({
    full: [[0.05, 0.47], [0.52, 1]],
    coupe: [[0.14, 0.4], [0.45, 1]],
    three: [[0.03, 0.26], [0.31, 0.63], [0.68, 1]],
    panel: [[0.76, 1]],
    row: Array.from({ length: count }, (_, i) => [(i + 0.07) / count, (i + (i === count - 1 ? 1 : 0.93)) / count]),
    one: [[0.05, 1]],
  } as Record<string, number[][]>)[windows] ?? [[0.05, 1]];
}

/** Builds the cabin, and gives back how high its roof is at a place, for what lies on it. */
export function buildCabin(add: Paint, s: Shape, floorY: number): (x: number, z: number) => number {
  const { spec, b, open, clear, truck, belt, top, W, railY, roofRound } = s, m = s.plan, d = 2 ** (-1 / m);
  const base = s.ring(0), rail = s.ring(1), glassRear = d * (truck ? 0.7 : 0.88), glassFront = d * 0.9, sideBack = -d * (truck ? 0.86 : 0.9), sideFront = d * 0.93;
  const windows = b.windows === 'open' || b.windows === 'cargo' ? 'one' : b.windows ?? 'full';
  const panes = panesOf(windows, base.zf - base.zr).map(([from, to]) => [mix(sideBack, sideFront, from), mix(sideBack, sideFront, to)]);

  // The points round half a ring, from the middle of the back to the middle of the front.
  const columns: Column[] = [0, 0.3, 0.56, glassRear / d * 0.999, 0.96].map(w => ({ arc: 'rear', c: w * d }));
  const side: number[] = [];
  for (const t of [-d, ...panes.flat(), d].sort((x, y) => x - y)) {
    const before = side[side.length - 1];
    if (before !== undefined && t - before < 0.012) continue;
    // A long pane is built of several faces, so that it bows with the side.
    if (before !== undefined) for (let k = 1, parts = Math.ceil((t - before) / 0.3); k < parts; k++) side.push(mix(before, t, k / parts));
    side.push(t);
  }
  for (const t of side) columns.push({ arc: 'side', c: t });
  for (const w of [0.97, glassFront / d * 0.999, 0.56, 0.3, 0]) columns.push({ arc: 'front', c: w * d });
  const pointOn = ({ a, zf, zr, y }: { a: number; zf: number; zr: number; y: number }, { arc, c }: Column): P => {
    const cz = (zf + zr) / 2, bz = Math.max(1e-4, (zf - zr) / 2), far = (1 - Math.abs(c) ** m) ** (1 / m);
    return arc === 'side' ? [a * far, y, cz + bz * c] : [a * c, y, cz + (arc === 'front' ? 1 : -1) * bz * far];
  };

  // The rows, from a skirt inside the body's shoulder up the glass, over the turn and across the roof to its middle.
  const heights = open ? [-0.1, 0, 0.06, 0.5, 0.92, 1] : [-0.16, 0, 0.07, 0.36, 0.66, 0.94, 1];
  const rings = heights.map(v => s.ring(v));
  let roofCrown = s.roofCrown;
  if (!open) {
    const perHeight = roofRound / Math.max(1e-6, railY - belt), length = rail.zf - rail.zr;
    const pullA = Math.min(roofRound * 1.25, rail.a * 0.3), pullF = Math.min(roofRound * 2.4, length * 0.2), pullR = Math.min(roofRound * 1.8, length * 0.2);
    let crest = rail;
    for (const degrees of [18, 36, 54, 72, 90]) {
      const sin = Math.sin(degrees * Math.PI / 180), gone = 1 - Math.cos(degrees * Math.PI / 180), line = s.ring(1 + perHeight * sin);
      crest = { a: line.a - pullA * gone, zf: line.zf - pullF * gone, zr: line.zr + pullR * gone, y: railY + roofRound * sin };
      rings.push(crest);
    }
    const cz = (crest.zf + crest.zr) / 2, bz = (crest.zf - crest.zr) / 2;
    // A short roof is crowned less, or it would come to a point.
    roofCrown = s.roofCrown * Math.min(1, bz / 0.55, crest.a / 0.45);
    for (const share of [0.8, 0.56, 0.3, 0]) rings.push({ a: crest.a * share, zf: cz + bz * share, zr: cz - bz * share, y: crest.y + roofCrown * (1 - share * share) });
  }
  // The cabin stands as tall as the car is said to be, whatever its crown came to.
  if (!open) {
    const peak = rings[rings.length - 1].y, grow = (top - belt) / Math.max(1e-6, peak - belt);
    for (const ring of rings) if (ring.y > belt) ring.y = belt + (ring.y - belt) * grow;
  }
  const crest = rings[open ? rings.length - 1 : rings.length - 5], crestZ = (crest.zf + crest.zr) / 2, crestB = Math.max(1e-4, (crest.zf - crest.zr) / 2);
  const roofY = (x: number, z: number): number => crest.y + (open ? 0 : roofCrown * (1 - Math.min(1, (Math.abs(x) / crest.a) ** m + (Math.abs(z - crestZ) / crestB) ** m) ** (2 / m)));
  const rows = rings.map(ring => columns.map(column => pointOn(ring, column)));
  const glassBand = (i: number): boolean => i >= 2 && i < heights.length - 2;
  const roofSlot = spec.roof === 'vinyl' ? 'vinyl' : 'paint', frame = open ? 'chrome' : 'paint';
  const columnIs = (j: number): 'glass' | 'post' | 'pillar' => {
    const one = columns[j], next = columns[j + 1];
    if (one.arc === 'rear' && next.arc === 'rear' && next.c <= glassRear) return 'glass';
    if (one.arc === 'front' && next.arc === 'front' && one.c <= glassFront) return 'glass';
    if (one.arc === 'side' && next.arc === 'side') {
      const t = (one.c + next.c) / 2;
      if (panes.some(([from, to]) => t > from && t < to)) return 'glass';
      if (t > panes[0][0] && t < panes[panes.length - 1][1]) return 'post';
    }
    return 'pillar';
  };
  const slotOf = (i: number, j: number): string => {
    const is = columnIs(j), back = columns[j].arc === 'rear';
    if (open && (back || (columns[j].arc === 'side' && columns[j].c < sideFront - 1e-6))) return '';
    if (i >= heights.length - 1) return roofSlot;
    if (i === 0) return frame;
    if (is === 'glass') {
      // A van's back doors, and the back of a cab, have small windows high up.
      if (back && (windows === 'panel' || truck) && i < 3) return 'paint';
      return i === 1 ? (open ? 'chrome' : 'trim') : glassBand(i) ? 'glass' : frame;
    }
    return is === 'post' && glassBand(i) ? 'trim' : frame;
  };
  const centre = (base.zf + base.zr) / 2, toward = (p: P): P => [p[0], Math.max(0, p[1] - belt) * 0.9, (p[2] - centre) * 0.35];
  sheet(add, rows, { slotOf, toward, mirror: true });
  // Seen through its glass, a cabin has an inside to its pillars and its roof.
  if (clear || open) sheet(add, rows, { slotOf: (i, j) => { const slot = slotOf(i, j); return slot === 'glass' || slot === '' || i === 0 ? '' : open ? 'chrome' : 'interior'; }, toward, mirror: true, offset: -0.016, inside: true });
  if (!(clear || open)) return roofY;

  // What shows through the glass: a dashboard, seats with headrests, and a wheel.
  const { rearBase, rearTop, frontTop, frontBase } = b.cabin, L = s.L;
  const frontRow = open ? rearBase + (frontBase - rearBase) * 0.45 + 0.045 / L : frontTop - Math.min(0.09, (frontTop - rearTop) * 0.21), rearRow = rearTop + Math.min(0.06, (frontTop - rearTop) * 0.2);
  const hip = open ? floorY + (belt - floorY) * 0.39 + 0.1 : belt - 0.24, backTop = open ? belt + 0.12 : belt + (top - belt) * 0.6;
  const seatRows = open || b.windows === 'cargo' || b.bed || truck || windows === 'panel' ? [frontRow] : [frontRow, rearRow];
  add('trim', box(base.a * 1.8, 0.2, 0.3, [0, belt - 0.1, s.zf0 - 0.2]));
  for (const row of seatRows) {
    // A seat stands inside the glass: its back clear of the back window.
    const z = Math.max(s.zR + row * L, s.ring(0.6).zr + 0.42);
    for (const sideOf of [1, -1]) {
      const x = sideOf * W * 0.45, wide = Math.min(0.5, W * 0.52);
      add('seat', box(wide, 0.13, 0.5, [x, hip - 0.1, z + 0.07]));
      add('seat', box(wide, Math.max(0.2, backTop - 0.16 - hip + 0.1), 0.11, [x, (backTop - 0.16 + hip - 0.1) / 2, z - 0.24], [-10, 0, 0]));
      add('seatLight', box(wide * 0.55, 0.15, 0.09, [x, backTop - 0.08, z - 0.3]));
    }
  }
  if (spec.sensors === 'none') {
    const x = W * 0.45, y = hip + 0.3, z = s.zR + frontRow * L + 0.42;
    const rim = Array.from({ length: 12 }, (_, i): P => [x + 0.17 * Math.cos(i * Math.PI / 6), y + 0.16 * Math.sin(i * Math.PI / 6), z - 0.05 * Math.sin(i * Math.PI / 6)]);
    rim.forEach((p, i) => add('trim', strut(p, rim[(i + 1) % rim.length], 0.014, 4)));
    add('trim', strut([x, y, z], [x, y - 0.12, z + 0.2], 0.02, 5));
    for (const i of [0, 6]) add('trim', strut([x, y, z], rim[i], 0.012, 4));
  }
  return roofY;
}
