// What is fitted to a sculpted body: mirrors, the lines of its doors and their handles, lips round its arches,
// bumpers and lamps that are parts of their own, number plates, what it carries on its roof, and what is painted on.
import { box, type P, strut } from '@constructive-3d/kit';

import { buildLamp, type LampKind } from '../../lamps/build.js';
import { SENSOR_RIGS } from '../sensors.js';
import { type BodyMade } from './body.js';
import { type Shape } from './shape.js';
import { blob, clamp, mix, pad, type Paint, placed, sheet, type Smooth, smooth, tri, turned } from './surface.js';

/** Where a headlamp is, in the frame the car is built in: the middle of its opening, and the size of it. */
export interface LampMount { center: P; width: number; height: number; side: number }

export function buildTrim(add: Paint, s: Shape, body: BodyMade, roofY: (x: number, z: number) => number, without: readonly string[] = []): LampMount[] {
  const fine = (s.spec.detail ?? 2) >= 1, detail = s.spec.detail ?? 2, headlamps: LampMount[] = [];
  /** What a school bus is fitted with: guards over its front wheels, mirrors that see across its nose, an arm with a sign, lamps that warn, and a door at its back. */
  const coachFittings = (): void => {
    const front = s.axles.find(one => one.steer), noseHalf = s.half(s.zCowl + 0.2);
    if (front) {
      const R = front.r + 0.08, rows: P[][] = [];
      for (let k = 0; k <= 10; k++) { const a = Math.PI * (1.02 - 1.0 * k / 10), z = front.z + R * Math.cos(a), y = front.r + R * Math.sin(a); rows.push([[noseHalf - 0.05, y + 0.03, z], [(noseHalf + W) / 2, y + 0.045, z], [W + 0.01, y, z], [W + 0.01, y - 0.07, z]]); }
      sheet(add, rows, { slot: 'paint', toward: p => [0.4, p[1] - front.r, 0], mirror: true });
    }
    for (const side of [1, -1]) {
      // A mirror on a long stalk at each front corner, round and bowed, that shows the ground in front of the bonnet.
      // Its two legs stand on the top of the wing, wherever that is: each foot is a pad on the bonnet itself.
      const onHood = (z: number): P => { const x = s.half(z) * 0.86; return [side * x, s.topY(z, x) - 0.004, z]; };
      const foot = onHood(zF - cF - 0.12), brace = onHood(zF - cF - 0.5), head: P = [side * (noseHalf + 0.16), hood + 0.42, zF - 0.02];
      for (const at of [foot, brace]) for (const half of [[0, 0.5], [0.5, 1]]) add('trim', blob(at, [0.035, 0.014, 0.035], 8, 6, half[0], half[1]));
      add('trim', strut(foot, head, 0.016, 5));
      add('trim', strut(brace, head, 0.012, 5));
      for (const half of [[0, 0.5], [0.5, 1]]) add('chrome', blob([head[0], head[1] + 0.02, head[2] - 0.03], [0.13, 0.13, 0.05], 10, 6, half[0], half[1]));
    }
    // The arm with the sign that stops the traffic, folded against the left side under the driver's window.
    const signZ = zf0 - 1.35, signY = belt - 0.36, wallAt = s.wallX(signZ, signY);
    add('tail', placed(turned([[0, 0.25], [0.014, 0.25], [0.014, 0]], 8, 30), [wallAt + 0.035, signY, signZ], 0));
    add('plate', placed(turned([[0.014, 0.21], [0.017, 0.21], [0.017, 0.17], [0.014, 0.17]], 8, 30), [wallAt + 0.035, signY, signZ], 0));
    add('trim', box(0.03, 0.08, 0.34, [wallAt + 0.02, signY, signZ + 0.3]));
    // Lamps that warn, in pairs at each top corner, front and back: red outermost, amber within.
    const high = s.ring(0.86), frontZ = high.zf + 0.012, backZ = high.zr - 0.012;
    for (const side of [1, -1]) for (const [share, kind] of [[0.8, 'tail-round'], [0.56, 'indicator']] as [number, LampKind][]) {
      const size = kind === 'indicator' ? 0.17 : 0.19;
      lamp(kind, [side * high.a * share, high.y, frontZ], size, size, 0.04, side);
      lamp(kind, [side * high.a * share, high.y, backZ], size, size, 0.04, side, -1);
    }
    // The door at the back, to get out by: its edges, its window's frame and a handle.
    const doorY0 = s.bottom(zR) + 0.25, doorY1 = belt + (s.railY - belt) * 0.7, tz = (y: number): number => body.faceZ(-1, 0.3, Math.min(y, belt - 0.02)) - 0.004;
    for (const x of [-0.42, 0.42]) add('shadow', box(0.012, doorY1 - doorY0, 0.006, [x, (doorY0 + doorY1) / 2, tz(belt * 0.6)]));
    add('shadow', box(0.85, 0.012, 0.006, [0, doorY0, tz(doorY0)]));
    add('chrome', box(0.05, 0.16, 0.03, [0.3, belt - 0.25, tz(belt - 0.25) - 0.012]));
  };
  /** A lamp of a kind stood at a place, facing the front or (`end` -1) the back; on the right of the car it is the mirror of the one on the left. */
  const lamp = (kind: LampKind, center: P, width: number, height: number, depth: number, side: number, end = 1): void => {
    buildLamp((slot, solid) => add(slot, placed(solid as Smooth, center, end > 0 ? 0 : 180, end > 0 ? side < 0 : side > 0)), { kind, width, height, depth, housing: false, cover: false, detail });
  };
  const { spec, b, W, zR, zF, zr0, zr1, zf0, zf1, cF, cR, belt, top, truck, open, bed, hood, deck, coach } = s;
  const lamps = spec.lamps ?? 'block', grille = spec.grille ?? 'bars', bumper = spec.bumper ?? 'body', livery = spec.livery;
  const base = s.ring(0), rail = s.ring(1);
  /** A height on the wall at a station: 0 at the sill, 1 at the shoulder. */
  const up = (z: number, v: number): number => mix(Math.min(s.bottom(z), s.shoulder(z) - 0.12), s.shoulder(z), v);
  const noseY = (v: number): number => up(zF, v), tailY = (v: number): number => up(zR, v);
  const noseW = s.half(zF), tailW = s.half(zR);

  // Mirrors: a shell on a stalk at the foot of each front pillar.
  const mirrorZ = zf0 - 0.2, mirrorX = s.wallX(mirrorZ, belt - 0.05), tall = truck || top > 2.2;
  for (const side of [1, -1]) {
    // Its foot is on the door, under the glass: a pad on the wall that the stalk grows out of.
    const footY = belt - 0.05, foot: P = [side * (s.wallX(mirrorZ, footY) - 0.006), footY, mirrorZ];
    for (const half of [[0, 0.5], [0.5, 1]]) add('trim', blob(foot, [0.022, 0.03, 0.05], 8, 6, half[0], half[1]));
    add('trim', strut(foot, [side * (mirrorX + 0.1), belt + (tall ? 0.22 : 0.09), mirrorZ + 0.02], 0.02, 6));
    add('paint', blob([side * (mirrorX + 0.13), belt + (tall ? 0.3 : 0.11), mirrorZ + 0.02], tall ? [0.05, 0.16, 0.05] : [0.095, 0.062, 0.05], 10, 6, 0, 0.5));
    add('paint', blob([side * (mirrorX + 0.13), belt + (tall ? 0.3 : 0.11), mirrorZ + 0.02], tall ? [0.05, 0.16, 0.05] : [0.095, 0.062, 0.05], 10, 6, 0.5, 1));
    add('chrome', box(tall ? 0.075 : 0.13, tall ? 0.26 : 0.078, 0.008, [side * (mirrorX + 0.13), belt + (tall ? 0.3 : 0.11), mirrorZ - 0.03]));
  }

  // A handle on each door, in a pocket sunk for the hand.
  if (b.windows !== 'row') {
    for (let i = 1; i < body.doors.length; i++) {
      const z = body.doors[i] + 0.17, y = belt - 0.115;
      for (const side of [1, -1]) {
        const x = s.wallX(z, y);
        sheet(add, [-0.105, -0.09, 0, 0.09, 0.105].map((dz, k) => { const tall = k === 0 || k === 4 ? 0.012 : 0.024; return [[side * (x + 0.0025), y - tall, z + dz], [side * (x + 0.0025), y + tall, z + dz]] as P[]; }), { slot: 'shadow', toward: () => [side, 0, 0] });
        add(bumper === 'chrome' ? 'chrome' : 'paint', blob([side * (x + 0.012), y + 0.004, z + 0.01], [0.012, 0.013, 0.085], 8, 6, 0, 0.5));
        add(bumper === 'chrome' ? 'chrome' : 'paint', blob([side * (x + 0.012), y + 0.004, z + 0.01], [0.012, 0.013, 0.085], 8, 6, 0.5, 1));
      }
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

  // Inside each arch, a liner: a dark shell over the wheel from the wall in to behind the tyre, and a wall that
  // closes it, so that nothing is seen through an arch but the wheel.
  for (const axle of s.axles) {
    if (!Number.isFinite(s.arch(axle.z))) continue;
    const reach = s.archRadius(axle.r) + 0.004, inner = Math.max(0.15, W - axle.width - 0.16), shell: P[][] = [], wall: P[][] = [];
    const low = (z: number): number => s.bottom(z) + 0.004;
    for (const way of [-1, 1]) {
      const legs: P[][] = [[[inner, low(axle.z + way * reach), axle.z + way * reach], [s.wallX(axle.z + way * reach, low(axle.z + way * reach)) - 0.004, low(axle.z + way * reach), axle.z + way * reach]]];
      if (way < 0) shell.push(...legs);
      if (way < 0) for (let k = 0; k <= 14; k++) {
        const angle = Math.PI * (1 - k / 14), z = axle.z + reach * Math.cos(angle), y = axle.r + reach * Math.sin(angle);
        shell.push([[inner, y, z], [s.wallX(z, clamp(y, s.bottom(z), s.shoulder(z) - 0.02)) - 0.004, y, z]]);
        wall.push([[inner, Math.min(low(z), y), z], [inner, y, z]]);
      }
      if (way > 0) shell.push(...legs);
    }
    sheet(add, shell, { slot: 'shadow', toward: p => [0, axle.r - p[1], axle.z - p[2]], mirror: true });
    sheet(add, wall, { slot: 'shadow', toward: () => [1, 0, 0], mirror: true });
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

  // Lamps. Each is a part of its own, built of a reflector, a bulb or a lens and what holds them, and stood in its place.
  const lampF = lamps === 'slim' ? [0.66, 0.84] : [0.55, 0.92], lampR = lamps === 'slim' ? [0.7, 0.84] : [0.64, 0.9], own = !without.includes('lamp');
  if (lamps === 'round') {
    // Round ones stand out of the body in pods, an amber lamp under each.
    for (const side of [1, -1]) {
      const x = side * noseW * 0.7, y = noseY(0.76), R = Math.min(0.1, noseW * 0.13), deep = R * 0.75, z = body.faceZ(1, x, y) + deep - 0.022;
      headlamps.push({ center: [x, y, z], width: R * 2, height: R * 2, side });
      add('paint', placed(turned([[-deep - 0.02, R * 0.7], [-deep * 0.5, R * 1.04], [-0.004, R * 1.13]], 16, 60), [x, y, z], -90));
      if (own) lamp('round', [x, y, z], R * 2, R * 2, deep, side);
      lamp('indicator', [x, noseY(0.52), body.faceZ(1, x, noseY(0.52)) + 0.004], 0.12, 0.045, 0.02, side);
      if (!truck) for (const [share, kind] of [[0.78, 'tail-round'], [0.56, 'indicator']] as [number, LampKind][]) {
        const tx = side * tailW * share, ty = tailY(0.76), r = Math.min(0.07, tailW * 0.09);
        lamp(kind, [tx, ty, body.faceZ(-1, tx, ty) - 0.006], kind === 'indicator' ? r * 1.5 : r * 2, kind === 'indicator' ? r * 1.5 : r * 2, 0.04, side, -1);
      }
    }
  } else if (fine) {
    // The others are set in the corner of the body, behind an opening in its skin that turns the corner with it.
    const inner = (lamps === 'slim' ? 0.3 : 0.56) * noseW, back = zF - cF * 0.72 - 0.006, low = Math.min(up(back, lampF[0]), noseY(lampF[0])) - 0.012, high = Math.max(up(back, lampF[1]), noseY(lampF[1])) + 0.012, mid = (low + high) / 2;
    const outline: P[] = [];
    for (let k = 0; k <= 6; k++) { const z = mix(back, zF, Math.sin(k * Math.PI / 12)); outline.push([s.wallX(z, mid) - 0.005, z]); }
    const corner = outline[outline.length - 1][0];
    for (const share of [0.7, 0.4, 0]) { const x = mix(inner, corner, share); outline.push([x, body.faceZ(1, x, mid) - 0.005]); }
    const bucket = smooth(), origin: P = [inner, 0, back];
    for (const [y, facing] of [[low, 1], [high, -1]]) for (let k = 0; k < outline.length - 1; k++) tri(bucket, [origin[0], y, origin[2]], [outline[k][0], y, outline[k][1]], [outline[k + 1][0], y, outline[k + 1][1]], [0, facing, 0], [0, facing, 0], [0, facing, 0]);
    const wallOf = (a: P, c: P, toward: P): void => { tri(bucket, [a[0], low, a[1]], [c[0], low, c[1]], [c[0], high, c[1]], toward, toward, toward); tri(bucket, [a[0], low, a[1]], [c[0], high, c[1]], [a[0], high, a[1]], toward, toward, toward); };
    wallOf([inner, back], outline[0], [0, 0, 1]);
    wallOf([inner, back], outline[outline.length - 1], [1, 0, 0]);
    const wide = (corner - inner) * 0.94, tall = (high - low - 0.024) * 0.86, cx = (inner + corner) / 2;
    for (const side of [1, -1]) {
      // The bowl of the lamp is bright metal: seen through the cover it is a lamp, not a hole in the body.
      add('chrome', placed(bucket, [0, 0, 0], 0, side < 0));
      headlamps.push({ center: [side * cx, mid, body.faceZ(1, cx, mid)], width: wide, height: tall, side });
      if (own) lamp(lamps === 'slim' ? 'led' : 'projector', [side * cx, mid, body.faceZ(1, cx, mid) - 0.012], wide, tall, 0.09, side);
    }
    // In the dark glass of a tail lamp its lights stand: a loop and a block, or one line across.
    if (!truck) for (const side of [1, -1]) {
      const y = tailY((lampR[0] + lampR[1]) / 2), tall = (tailY(lampR[1]) - tailY(lampR[0])) * 0.84;
      if (lamps === 'slim') {
        const x = side * tailW * 0.5;
        add('tail', pad([x, y, body.faceZ(-1, x, y) - 0.004], [tailW * 0.46, Math.max(0.008, tall * 0.22), 0.008], 0, 5, 10, 4));
      } else {
        const x = side * tailW * 0.74, wideR = tailW * 0.44;
        lamp('tail', [x, y, body.faceZ(-1, x, y) + 0.004], wideR, tall, -0.024, side, -1);
      }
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
    // The exhaust: a silencer hung under the floor, and its pipe out under the bumper, tucked up against it.
    // Under a low car they are tucked up into the floor: nothing hangs nearer the road than a hand's breadth.
    const pipeX = W * 0.52, under = (z: number): number => Math.max(s.bottom(z) - 0.012, 0.14);
    add('frame', placed(turned([[-0.22, 0.03], [-0.19, 0.075], [0.19, 0.075], [0.22, 0.03]], 10, 40), [pipeX, under(zR + cR + 0.62) - 0.02, zR + cR + 0.62], 0));
    add('frame', strut([pipeX, under(zR + cR + 0.4) - 0.02, zR + cR + 0.4], [pipeX, under(zR + 0.1) + 0.008, zR + 0.1], 0.022, 6));
    add('chrome', strut([pipeX, under(zR + 0.1) + 0.008, zR + 0.1], [pipeX, under(zR + 0.03) + 0.012, zR - 0.012], 0.027, 8));
    add('shadow', strut([pipeX, under(zR + 0.03) + 0.012, zR - 0.011], [pipeX, under(zR + 0.03) + 0.012, zR - 0.0125], 0.02, 8));
  }

  // A spare wheel on the back.
  if (spec.spare && !truck) {
    const y = tailY(0.62), z = body.faceZ(-1, 0, y) - 0.13, R = s.r * 0.98;
    add('tire', placed(turned([[-0.11, R * 0.6], [-0.11, R * 0.9], [-0.07, R], [0.07, R], [0.11, R * 0.9], [0.11, R * 0.6]], 18, 50), [0.1, y, z], 90));
    add('paint', placed(turned([[0.11, R * 0.62], [0.13, R * 0.4], [0.135, 0]], 18, 60), [0.1, y, z], 90));
  }

  // What is painted on: lines along the wall, kept clear of the arches, and stripes over the top.
  const along = (slot: string, low: number, high: number, from: number, to: number, proud = 0.004): void => {
    let run: P[][] = [];
    const end = (): void => { if (run.length > 1) sheet(add, run, { slot, toward: () => [1, 0, 0], mirror: true }); run = []; };
    for (let k = 0, count = Math.max(2, Math.ceil((to - from) / 0.11)); k <= count; k++) {
      const z = mix(from, to, k / count), y0 = up(z, low), y1 = up(z, high);
      if (Number.isFinite(s.arch(z)) && s.arch(z) + 0.02 > y0) { end(); continue; }
      run.push(proud > 0.006
        ? [[s.wallX(z, y0), y0 - 0.006, z], [s.wallX(z, y0) + proud, y0, z], [s.wallX(z, y1) + proud, y1, z], [s.wallX(z, y1), y1 + 0.006, z]]
        : [[s.wallX(z, y0) + proud, y0, z], [s.wallX(z, (y0 + y1) / 2) + proud, (y0 + y1) / 2, z], [s.wallX(z, y1) + proud, y1, z]]);
    }
    end();
  };
  const sideFrom = zR + cR * 0.6, sideTo = zF - cF * 0.6;
  // Rails along a bus, to take the rubs: three of them, standing out of the wall, from its back to its door.
  if (livery === 'rails') for (const [low, high] of [[0.2, 0.235], [0.5, 0.535], [0.78, 0.815]]) along('accent', low, high, zR + 0.08, coach ? zf0 - 1.12 : sideTo, 0.014);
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
  if (open) return headlamps;
  if (coach) coachFittings();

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
  return headlamps;
}
