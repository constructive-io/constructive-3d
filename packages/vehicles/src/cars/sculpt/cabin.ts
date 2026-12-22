// The cabin of a sculpted car: rings of pillar and glass that narrow as they rise, turned over into a crowned
// roof. Each ring is a rounded rectangle in plan (a superellipse), so the windscreen and the back window bow and
// the pillars are the corners. Glass is the patches of it between the pillars: it is cut out of the same surface.
import { type P, strut } from '@constructive-3d/kit';

import { type Shape } from './shape.js';
import { mix, pad, type Paint, sheet } from './surface.js';

interface Column { arc: 'rear' | 'side' | 'front'; c: number }

/** How wide the rubber round a pane is, and how far the pane is set in from the frame. */
const SEAL = 0.013, SET_IN = 0.006;

/** Where the panes of a side stand, as shares of its length from the back pillar to the front one. */
function panesOf(windows: string, length: number, bay = 1.15): number[][] {
  const count = Math.max(2, Math.round(length / bay));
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
  const coach = s.coach;
  const panes = panesOf(windows, base.zf - base.zr, coach ? 0.74 : 1.15).map(([from, to]) => [mix(sideBack, sideFront, from), mix(sideBack, sideFront, to)]);

  // Round every pane there is a seal of rubber: a narrow strip of the frame, between the pane and the paint.
  const halfLong = Math.max(0.2, (base.zf - base.zr) / 2), sealSide = SEAL / halfLong, sealEnd = SEAL / Math.max(0.2, base.a);
  const inner = panes.map(([from, to]) => [from + sealSide, to - sealSide]);
  // The points round half a ring, from the middle of the back to the middle of the front.
  const columns: Column[] = [0, 0.3, 0.56, (glassRear - sealEnd) / d * 0.999, glassRear / d * 0.999, 0.96].map(w => ({ arc: 'rear', c: w * d }));
  const side: number[] = [];
  for (const t of [-d, ...panes.flat(), ...inner.flat(), d].sort((x, y) => x - y)) {
    const before = side[side.length - 1];
    if (before !== undefined && t - before < 0.004) continue;
    // A long pane is built of several faces, so that it bows with the side.
    if (before !== undefined) for (let k = 1, parts = Math.ceil((t - before) / 0.3); k < parts; k++) side.push(mix(before, t, k / parts));
    side.push(t);
  }
  for (const t of side) columns.push({ arc: 'side', c: t });
  for (const w of [0.97, glassFront / d * 0.999, (glassFront - sealEnd) / d * 0.999, 0.56, 0.3, ...(coach ? [0.025] : []), 0]) columns.push({ arc: 'front', c: w * d });
  const pointOn = ({ a, zf, zr, y }: { a: number; zf: number; zr: number; y: number }, { arc, c }: Column): P => {
    const cz = (zf + zr) / 2, bz = Math.max(1e-4, (zf - zr) / 2), far = (1 - Math.abs(c) ** m) ** (1 / m);
    return arc === 'side' ? [a * far, y, cz + bz * c] : [a * c, y, cz + (arc === 'front' ? 1 : -1) * bz * far];
  };

  // The rows, from a skirt inside the body's shoulder up the glass, over the turn and across the roof to its middle.
  // The windows of a bus are low under a deep head, each in two sashes, one over the other.
  const heights = open ? [-0.1, 0, 0.06, 0.5, 0.89, 0.92, 1] : coach ? [-0.16, 0, 0.07, 0.38, 0.41, 0.7, 0.73, 1] : [-0.16, 0, 0.07, 0.36, 0.66, 0.91, 0.94, 1], sash = coach ? 3 : -1;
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
  const glassBand = (i: number): boolean => i >= 2 && i < heights.length - 3 && i !== sash, sealBand = (i: number): boolean => i === heights.length - 3;
  const roofSlot = spec.roof === 'vinyl' ? 'vinyl' : 'paint', frame = open ? 'chrome' : 'paint';
  const columnIs = (j: number): 'glass' | 'seal' | 'post' | 'pillar' => {
    const one = columns[j], next = columns[j + 1];
    if (one.arc === 'rear' && next.arc === 'rear' && next.c <= glassRear) return next.c <= glassRear - sealEnd + 1e-9 ? 'glass' : 'seal';
    if (coach && one.arc === 'front' && next.arc === 'front' && one.c <= 0.025 * d + 1e-9) return 'post';
    if (one.arc === 'front' && next.arc === 'front' && one.c <= glassFront) return one.c <= glassFront - sealEnd + 1e-9 ? 'glass' : 'seal';
    if (one.arc === 'side' && next.arc === 'side') {
      const t = (one.c + next.c) / 2;
      if (inner.some(([from, to]) => t > from && t < to)) return 'glass';
      if (panes.some(([from, to]) => t > from && t < to)) return 'seal';
      if (t > panes[0][0] && t < panes[panes.length - 1][1]) return 'post';
    }
    return 'pillar';
  };
  const slotOf = (i: number, j: number): string => {
    const is = columnIs(j), back = columns[j].arc === 'rear';
    if (open && (back || (columns[j].arc === 'side' && columns[j].c < sideFront - 1e-6))) return '';
    if (i >= heights.length - 1) return roofSlot;
    if (i === 0) return frame;
    if (is === 'glass' || is === 'seal') {
      // A van's back doors, and the back of a cab, have small windows high up.
      if (back && (windows === 'panel' || truck) && i < 3) return 'paint';
      if (i === 1) return open ? 'chrome' : 'seal';
      if (i === sash) return columns[j].arc === 'side' ? 'trim' : is === 'glass' ? 'glass' : 'seal';
      if (sealBand(i)) return open ? 'chrome' : 'seal';
      return glassBand(i) ? (is === 'glass' ? 'glass' : open ? 'chrome' : 'seal') : frame;
    }
    return is === 'post' && (glassBand(i) || sealBand(i) || i === sash) ? 'trim' : frame;
  };
  const centre = (base.zf + base.zr) / 2, toward = (p: P): P => [p[0], Math.max(0, p[1] - belt) * 0.9, (p[2] - centre) * 0.35];
  // The panes are set in from their frames; everything else of the cabin is one surface.
  sheet(add, rows, { slotOf: (i, j) => { const slot = slotOf(i, j); return slot === 'glass' ? '' : slot; }, toward, mirror: true });
  // The glass at the sides is a shade darker than the windscreen and the back light: it is tinted more.
  sheet(add, rows, { slotOf: (i, j) => (slotOf(i, j) === 'glass' ? (columns[j].arc === 'side' ? 'glassSide' : 'glass') : ''), toward, mirror: true, offset: open ? 0 : -SET_IN });
  // Seen through its glass, a cabin has an inside to its pillars and its roof.
  if (clear || open) sheet(add, rows, { slotOf: (i, j) => { const slot = slotOf(i, j); return slot === 'glass' || slot === '' || i === 0 ? '' : open ? 'chrome' : 'interior'; }, toward, mirror: true, offset: -0.016, inside: true, part: 'interior' });
  if (!(clear || open)) return roofY;

  // What shows through the glass: a dashboard, seats with headrests, and a wheel.
  const { rearBase, rearTop, frontTop, frontBase } = b.cabin, L = s.L;
  const frontRow = open ? rearBase + (frontBase - rearBase) * 0.45 + 0.045 / L : frontTop - Math.min(0.09, (frontTop - rearTop) * 0.21), rearRow = rearTop + Math.min(0.06, (frontTop - rearTop) * 0.2);
  const hip = open ? floorY + (belt - floorY) * 0.39 + 0.1 : belt - 0.24, backTop = open ? belt + 0.12 : belt + (top - belt) * 0.6;
  const seatRows = open || b.windows === 'cargo' || b.bed || truck || windows === 'panel' ? [frontRow] : [frontRow, rearRow];
  // The dashboard: a shelf under the windscreen with a hood over the dials, and a tunnel between the front seats.
  const inside = 'interior', dashZ = s.zf0 - 0.24;
  add('trim', pad([0, belt - 0.09, dashZ], [base.a * 0.93, 0.1, 0.19], 0, 5, 14, 8), inside);
  add('trim', pad([W * 0.45, belt + 0.012, dashZ - 0.05], [0.19, 0.045, 0.1], -12, 3, 10, 6), inside);
  // A bus has a seat for its driver, and benches in rows on each side of an aisle.
  if (coach) {
    const first = s.zf0 - 1.5, lastRow = s.ring(0.5).zr + 0.55, count = Math.max(1, Math.floor((first - lastRow) / 0.74));
    add('seat', pad([W * 0.5, hip + 0.02, s.zf0 - 0.75], [0.24, 0.07, 0.24], -4, 4, 8, 6), inside);
    add('seat', pad([W * 0.5, hip + 0.36, s.zf0 - 1.0], [0.23, 0.36, 0.06], 10, 4, 8, 6), inside);
    for (let k = 0; k <= count; k++) {
      const z = first - k * (first - lastRow) / count;
      for (const sideOf of [1, -1]) {
        if (sideOf < 0 && z > s.zf0 - 1.3) continue;
        add('seat', pad([sideOf * W * 0.54, hip - 0.02, z], [W * 0.34, 0.06, 0.2], 0, 4, 8, 4), inside);
        add('seat', pad([sideOf * W * 0.54, hip + 0.3, z - 0.2], [W * 0.34, 0.34, 0.045], 8, 4, 8, 6), inside);
      }
    }
  }
  (coach ? [] : seatRows).forEach((row, index) => {
    // A seat stands inside the glass: its back clear of the back window.
    const z = Math.max(s.zR + row * L, s.ring(0.6).zr + 0.42), tall = Math.max(0.24, backTop - 0.2 - hip), bench = index > 0;
    if (!index) add('trim', pad([0, hip - 0.1, z + 0.12], [0.085, 0.09, 0.42], 0, 4, 8, 6), inside);
    // The back seat is a bench from door to door; the front seats are two, with a headrest on stalks over each.
    for (const sideOf of bench ? [0] : [1, -1]) {
      const x = sideOf * W * 0.45, wide = bench ? base.a * 0.86 : Math.min(0.25, W * 0.27);
      add('seat', pad([x, hip - 0.08, z + 0.07], [wide, 0.075, 0.26], -4, 4, 12, 8), inside);
      add('seat', pad([x, hip + tall / 2, z - 0.22], [wide * (bench ? 1 : 0.94), tall / 2 + 0.05, 0.07], 13, 4, 12, 8), inside);
    }
    for (const sideOf of [1, -1]) {
      const x = sideOf * W * 0.45, y = hip + tall + 0.13, back = z - 0.22 - Math.tan(13 * Math.PI / 180) * (tall / 2 + 0.1);
      add('seatLight', pad([x, y, back], [0.105, 0.085, 0.05], 8, 3, 10, 6), inside);
      if ((spec.detail ?? 2) >= 2) for (const k of [-0.045, 0.045]) add('chrome', strut([x + k, y - 0.07, back + 0.005], [x + k, y - 0.16, back + 0.03], 0.005, 4), inside);
    }
  });
  // A mirror at the top of the windscreen.
  add('trim', pad([0, s.railY - 0.03, s.zf1 - 0.09], [0.11, 0.032, 0.014], -18, 4, 8, 6), inside);
  if (spec.sensors === 'none') {
    const x = W * 0.45, y = hip + 0.3, z = s.zR + frontRow * L + 0.42;
    const rim = Array.from({ length: 12 }, (_, i): P => [x + 0.17 * Math.cos(i * Math.PI / 6), y + 0.16 * Math.sin(i * Math.PI / 6), z - 0.05 * Math.sin(i * Math.PI / 6)]);
    rim.forEach((p, i) => add('trim', strut(p, rim[(i + 1) % rim.length], 0.014, 4), 'interior'));
    add('trim', strut([x, y, z], [x, y - 0.12, z + 0.2], 0.02, 5), 'interior');
    for (const i of [0, 6]) add('trim', strut([x, y, z], rim[i], 0.012, 4), 'interior');
  }
  return roofY;
}
