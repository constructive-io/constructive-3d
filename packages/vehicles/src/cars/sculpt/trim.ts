// What is fitted to a sculpted body: mirrors, the lines of its doors and their handles, lips round its arches,
// bumpers and lamps that are parts of their own, number plates, what it carries on its roof, and what is painted on.
import { box, type P, strut } from '@constructive-3d/kit';

import { SENSOR_RIGS } from '../sensors.js';
import { type BodyMade } from './body.js';
import { type Shape } from './shape.js';
import { blob, clamp, mix, type Paint, placed, sheet, turned } from './surface.js';

export function buildTrim(add: Paint, s: Shape, body: BodyMade, roofY: (x: number, z: number) => number): void {
  const { spec, b, W, zR, zF, zr0, zr1, zf0, zf1, cF, cR, belt, top, truck, open, bed, hood, deck } = s;
  const lamps = spec.lamps ?? 'block', grille = spec.grille ?? 'bars', bumper = spec.bumper ?? 'body', livery = spec.livery;
  const base = s.ring(0), rail = s.ring(1);
  /** A height on the wall at a station: 0 at the sill, 1 at the shoulder. */
  const up = (z: number, v: number): number => mix(Math.min(s.bottom(z), s.shoulder(z) - 0.12), s.shoulder(z), v);
  const noseY = (v: number): number => up(zF, v), tailY = (v: number): number => up(zR, v);
  const noseW = s.half(zF), tailW = s.half(zR);

  // Mirrors: a shell on a stalk at the foot of each front pillar.
  const mirrorZ = zf0 - 0.2, mirrorX = s.wallX(mirrorZ, belt - 0.05), tall = truck || top > 2.2;
  for (const side of [1, -1]) {
    add('trim', strut([side * (mirrorX - 0.02), belt + 0.06, mirrorZ], [side * (mirrorX + 0.1), belt + (tall ? 0.22 : 0.09), mirrorZ + 0.02], 0.018, 5));
    add('paint', blob([side * (mirrorX + 0.13), belt + (tall ? 0.3 : 0.11), mirrorZ + 0.02], tall ? [0.05, 0.16, 0.05] : [0.095, 0.062, 0.05], 10, 6, 0, 0.5));
    add('paint', blob([side * (mirrorX + 0.13), belt + (tall ? 0.3 : 0.11), mirrorZ + 0.02], tall ? [0.05, 0.16, 0.05] : [0.095, 0.062, 0.05], 10, 6, 0.5, 1));
    add('chrome', box(tall ? 0.075 : 0.13, tall ? 0.26 : 0.078, 0.008, [side * (mirrorX + 0.13), belt + (tall ? 0.3 : 0.11), mirrorZ - 0.03]));
  }

  // A line laid on the wall from one height to another at a station: the gap round a door.
  const seam = (z: number, from: number, to: number): void => {
    const low = Math.max(up(z, from), Number.isFinite(s.arch(z)) ? s.arch(z) + 0.015 : -Infinity), high = up(z, to);
    if (high - low < 0.08) return;
    const rows = [0, 0.25, 0.5, 0.75, 1].map(t => { const y = mix(low, high, t), x = s.wallX(z, y) + 0.0035; return [[x, y, z - 0.006], [x, y, z + 0.006]] as P[]; });
    sheet(add, rows, { slot: 'shadow', toward: () => [1, 0, 0], mirror: true });
  };
  const doors = open || b.windows === 'coupe' || b.windows === 'one' || b.windows === 'panel' || truck ? [zf0 - 0.05, mix(zr0, zf0, truck ? 0.08 : 0.42)] : [zf0 - 0.05, mix(zr0, zf0, 0.5), zr0 + 0.07];
  if (b.windows !== 'row') {
    for (const z of doors) seam(z, 0.08, 0.985);
    for (let i = 1; i < doors.length; i++) {
      const z = doors[i] + 0.16, y = belt - 0.11;
      for (const side of [1, -1]) add(bumper === 'chrome' ? 'chrome' : 'paintShade', box(0.03, 0.028, 0.17, [side * (s.wallX(z, y) + 0.012), y, z]));
    }
    // The lines of the bonnet and of the boot, across the top.
    for (const [z, wide] of [[zf0 + 0.12, 0.92], ...(zr0 - zR > 0.6 && !bed && !truck ? [[zr0 - 0.1, 0.9]] : [])]) {
      const reach = (s.half(z) - 0.06) * wide, rows = [-1, -0.6, -0.2, 0.2, 0.6, 1].map(t => [[t * reach, s.topY(z, t * reach) + 0.003, z - 0.006], [t * reach, s.topY(z, t * reach) + 0.003, z + 0.006]] as P[]);
      sheet(add, rows, { slot: 'shadow', toward: () => [0, 1, 0] });
    }
  }

  // A lip round each arch, standing out of the wall by the flare.
  const flare = b.sculpt.flare;
  for (const axle of s.axles) {
    if (!Number.isFinite(s.arch(axle.z))) continue;
    const reach = s.archRadius(axle.r), rows: P[][] = [];
    const lip = (z: number, y: number, outBy: number): P => [s.wallX(z, clamp(y, s.bottom(z), s.shoulder(z) - 0.02)) + outBy, y, z];
    // Across the lip: from inside the arch, over its edge, and back down on to the wall.
    const across = [[0, -0.05], [0, flare + 0.004], [0.022 + flare * 0.8, flare * 0.85 + 0.003], [0.05 + flare * 1.6, 0.0015]];
    // Its legs, from the sill up to the height of the axle, and the half circle over the wheel between them.
    for (const [way, heights] of [[1, [0, 0.5]], [-1, [0.5, 0]]] as [number, number[]][]) {
      if (way < 0) for (let k = 0; k <= 12; k++) {
        const angle = Math.PI * k / 12;
        rows.push(across.map(([more, outBy]) => lip(axle.z + (reach + more) * Math.cos(angle), axle.r + (reach + more) * Math.sin(angle), outBy)));
      }
      for (const share of heights) {
        const edge = axle.z + way * reach, low = s.bottom(edge) + 0.003;
        rows.push(across.map(([more, outBy]) => lip(edge + way * more, mix(low, axle.r, share) - (share ? 0.01 : 0), outBy)));
      }
    }
    sheet(add, rows, { slot: bumper === 'guard' ? 'trim' : 'paint', toward: p => [1, (p[1] - axle.r) * 0.3, (p[2] - axle.z) * 0.3], mirror: true });
  }

  // A bumper of its own: a plated bar that bows with the face and turns the corners.
  if (bumper === 'chrome') {
    for (const end of truck ? [1] : [1, -1]) {
      const wide = (end > 0 ? noseW : tailW) + 0.035, y = end > 0 ? noseY(0.3) : tailY(0.3), corner = (end > 0 ? cF : cR) * 0.75, rows: P[][] = [];
      for (let k = 0; k <= 16; k++) {
        const angle = -Math.PI / 2 + Math.PI * k / 16, x = wide * Math.sin(angle) ** 3 * 0.25 + wide * Math.sin(angle) * 0.75;
        const zc = body.faceZ(end, clamp(x, -wide + 0.04, wide - 0.04), y) - end * corner * (1 - Math.cos(angle)) ** 2, out: P = [Math.sin(angle) ** 5, 0, end * (1 - Math.abs(Math.sin(angle)) ** 5)];
        rows.push([[-0.07, 0], [-0.05, 0.04], [0, 0.058], [0.05, 0.04], [0.07, 0]].map(([dy, far]): P => [x + out[0] * far, y + dy, zc + out[2] * far]));
      }
      sheet(add, rows, { slot: 'chrome', toward: () => [0, 0, end] });
    }
  }

  // The line where a painted bumper meets the body: along the wall from the arch, round the corner and across the face.
  const cut = (end: number, v: number): void => {
    const zEnd = end > 0 ? zF : zR, c = end > 0 ? cF : cR, path: P[] = [];
    for (const far of [c + 0.22, c + 0.1]) { const z = zEnd - end * far; path.push([s.wallX(z, up(z, v)), up(z, v), z]); }
    for (let k = 0; k <= 6; k++) { const z = zEnd - end * c * (1 - Math.sin(k * Math.PI / 12)), y = up(z, v); path.push([s.wallX(z, y), y, z]); }
    const corner = path[path.length - 1];
    for (const share of [0.9, 0.7, 0.45, 0.2, 0]) path.push([corner[0] * share, corner[1], body.faceZ(end, corner[0] * share, corner[1])]);
    const rows = path.map((p, i) => {
      const before = path[Math.max(0, i - 1)], after = path[Math.min(path.length - 1, i + 1)], along = [after[0] - before[0], after[2] - before[2]], long = Math.hypot(along[0], along[1]) || 1;
      // Out of the surface: across the path, away from the middle of the car.
      const out = [-end * along[1] / long, end * along[0] / long], side = out[0] * p[0] + out[1] * (p[2] - (zEnd - end * c)) < 0 && i < path.length - 3 ? -1 : 1;
      const q: P = [p[0] + side * out[0] * 0.004, p[1], p[2] + side * out[1] * 0.004];
      return [[q[0], q[1] - 0.007, q[2]], [q[0], q[1] + 0.007, q[2]]] as P[];
    });
    sheet(add, rows, { slot: 'shadow', toward: p => [p[0] * 0.6, 0, end], mirror: true });
  };
  if (bumper === 'body') { cut(1, 0.37); if (!truck) cut(-1, 0.34); }

  // Lamps that are parts of their own: round ones in plated rims.
  const round = (end: number, x: number, y: number, radius: number, slot: string): void => {
    const z = body.faceZ(end, x, y) - end * 0.012, turnBy = end > 0 ? -90 : 90;
    add('chrome', placed(turned([[0, radius * 1.14], [0.03, radius * 1.14], [0.036, radius]], 14), [x, y, z], turnBy));
    add(slot, placed(turned([[0.03, radius], [0.048, radius * 0.7], [0.056, 0]], 14, 60), [x, y, z], turnBy));
  };
  if (lamps === 'round') {
    for (const side of [1, -1]) {
      round(1, side * noseW * 0.7, noseY(0.76), Math.min(0.1, noseW * 0.13), 'light');
      add('signal', box(0.12, 0.045, 0.02, [side * noseW * 0.7, noseY(0.52), body.faceZ(1, side * noseW * 0.7, noseY(0.52)) + 0.008]));
      if (!truck) for (const [share, slot] of [[0.78, 'tail'], [0.56, 'signal']] as [number, string][]) round(-1, side * tailW * share, tailY(0.76), Math.min(0.07, tailW * 0.09), slot);
    }
  }
  // The bars of a grille, a badge, the plates, and a pipe under the tail.
  if (grille === 'bars') {
    const [low, high] = lamps === 'slim' ? [0.38, 0.6] : [0.52, 0.84];
    for (let k = 0; k < 4; k++) { const y = noseY(mix(low, high, (k + 0.5) / 4)); add('chrome', box(noseW * 0.94, 0.014, 0.014, [0, y, body.faceZ(1, 0, y) + 0.006])); }
  }
  const plateF = noseY(bumper === 'chrome' ? 0.3 : 0.2);
  add('plate', box(0.32, 0.11, 0.014, [0, plateF, body.faceZ(1, 0, plateF) + (bumper === 'chrome' ? 0.07 : 0.008)]));
  if (!truck) {
    const plateR = tailY(lamps === 'slim' ? 0.56 : 0.72);
    add('plate', box(0.32, 0.11, 0.014, [0, plateR, body.faceZ(-1, 0, plateR) - 0.008]));
    add('chrome', strut([W * 0.5, s.bottom(zR + cR) + 0.01, zR + cR + 0.25], [W * 0.5, s.bottom(zR + cR) + 0.01, zR + 0.02], 0.03, 6));
  }

  // A spare wheel on the back.
  if (spec.spare && !truck) {
    const y = tailY(0.62), z = body.faceZ(-1, 0, y) - 0.13, R = s.r * 0.98;
    add('tire', placed(turned([[-0.11, R * 0.6], [-0.11, R * 0.9], [-0.07, R], [0.07, R], [0.11, R * 0.9], [0.11, R * 0.6]], 18, 50), [0.1, y, z], 90));
    add('paint', placed(turned([[0.11, R * 0.62], [0.13, R * 0.4], [0.135, 0]], 18, 60), [0.1, y, z], 90));
  }

  // What is painted on: lines along the wall, kept clear of the arches, and stripes over the top.
  const along = (slot: string, low: number, high: number, from: number, to: number): void => {
    let run: P[][] = [];
    const end = (): void => { if (run.length > 1) sheet(add, run, { slot, toward: () => [1, 0, 0], mirror: true }); run = []; };
    for (let k = 0, count = Math.max(2, Math.ceil((to - from) / 0.11)); k <= count; k++) {
      const z = mix(from, to, k / count), y0 = up(z, low), y1 = up(z, high);
      if (Number.isFinite(s.arch(z)) && s.arch(z) + 0.02 > y0) { end(); continue; }
      run.push([[s.wallX(z, y0) + 0.004, y0, z], [s.wallX(z, (y0 + y1) / 2) + 0.004, (y0 + y1) / 2, z], [s.wallX(z, y1) + 0.004, y1, z]]);
    }
    end();
  };
  const sideFrom = zR + cR * 0.6, sideTo = zF - cF * 0.6;
  if (livery === 'pinstripe') { along('accent', 0.7, 0.735, sideFrom, sideTo); along('accent', 0.61, 0.625, sideFrom + 0.2, sideTo - 0.2); }
  else if (livery === 'side-band') { along('accent', 0.66, 0.86, sideFrom, sideTo); along('accent', 0.56, 0.61, sideFrom, sideTo); }
  else if (livery === 'checker') {
    for (let k = 0, count = Math.floor((zf0 - zr0) / 0.2), start = (zf0 + zr0) / 2 - count * 0.1; k < count; k++) along('accent', k % 2 ? 0.66 : 0.76, k % 2 ? 0.76 : 0.86, start + k * 0.2, start + (k + 1) * 0.2);
  } else if (livery === 'racing-stripes') {
    const over = (from: number, to: number, y: (x: number, z: number) => number): void => {
      for (const [x0, x1] of [[0.06, 0.3], [-0.3, -0.06]]) {
        const rows: P[][] = [];
        for (let k = 0, count = Math.max(2, Math.ceil((to - from) / 0.1)); k <= count; k++) { const z = mix(from, to, k / count); rows.push([[x0, y(x0, z) + 0.004, z], [x1, y(x1, z) + 0.004, z]]); }
        sheet(add, rows, { slot: 'accent', toward: () => [0, 1, 0] });
      }
    };
    over(zf0 + 0.05, zF - cF * 0.5, (x, z) => s.topY(z, x));
    if (zr0 - zR > 0.5 && !bed) over(zR + cR * 0.5, zr0 - 0.05, (x, z) => s.topY(z, x));
    if (!open) over(mix(zr1, zf1, 0.1), mix(zr1, zf1, 0.9), roofY);
  }

  if (spec.hoodScoop) add('accent', blob([0, s.topY((zf0 + zF) / 2, 0) + 0.005, (zf0 + zF) / 2 - 0.05], [0.24, 0.085, 0.36], 10, 5, 0, 0.25));
  if (spec.spoiler === 'ducktail') add('paint', box(tailW * 1.8, 0.045, 0.24, [0, s.centre(zR + 0.16) + 0.03, zR + 0.14], [14, 0, 0]));
  else if (spec.spoiler === 'wing') {
    const y = Math.max(s.centre(zR + 0.2), b.cabin.fastback ? deck : 0);
    for (const side of [1, -1]) add('trim', box(0.035, 0.22, 0.1, [side * tailW * 0.7, y + 0.11, zR + 0.2]));
    add('paint', box(tailW * 2, 0.03, 0.24, [0, y + 0.23, zR + 0.18], [8, 0, 0]));
  }
  if (open) return;

  // On the roof.
  const roofZ = (zr1 + zf1) / 2, tx = rail.a * 0.9, crest = roofY(0, roofZ);
  if (spec.sensors !== 'none') {
    SENSOR_RIGS[spec.sensors](add, { top: crest, roofZ: b.cabin.fastback ? zf1 - 0.25 : roofZ, tx, bx: base.a, belt, zr0, zr1, zf0, zf1, deck, hood, zR, zF, tailW, frontZ: s.frontZ, halfW: W, fastback: false });
  }
  if (spec.roof === 'taxi-sign') {
    add('trim', box(0.5, 0.03, 0.2, [0, crest + 0.012, roofZ + 0.1]));
    add('sign', box(0.44, 0.14, 0.15, [0, crest + 0.095, roofZ + 0.1]));
    add('accent', box(0.3, 0.05, 0.16, [0, crest + 0.095, roofZ + 0.1]));
  } else if (spec.roof === 'rack') {
    const span = (zf1 - zr1) * 0.7, y = roofY(tx * 0.8, roofZ);
    for (const side of [1, -1]) add('trim', strut([side * tx * 0.8, y + 0.09, roofZ - span / 2], [side * tx * 0.8, y + 0.09, roofZ + span / 2], 0.016, 6));
    for (const k of [-0.5, 0, 0.5]) {
      add('trim', box(tx * 1.7, 0.028, 0.04, [0, y + 0.09, roofZ + k * span]));
      for (const side of [1, -1]) add('trim', box(0.03, 0.1, 0.04, [side * tx * 0.8, y + 0.045, roofZ + k * span]));
    }
  } else if (spec.roof === 'lightbar') {
    const wide = tx * 1.5, z = roofZ + (zf1 - zr1) * 0.18;
    add('trim', box(wide, 0.03, 0.3, [0, crest + 0.03, z]));
    for (const side of [1, -1]) {
      add('trim', box(0.04, 0.06, 0.06, [side * wide * 0.42, crest + 0.0, z]));
      add(side > 0 ? 'beaconLeft' : 'beaconRight', box(wide * 0.36, 0.1, 0.26, [side * wide * 0.3, crest + 0.095, z]));
    }
    add('sign', box(wide * 0.2, 0.09, 0.24, [0, crest + 0.09, z]));
  }
}
