// What is fitted to a sculpted body: mirrors, the lines of its doors and their handles, lips round its arches,
// bumpers and lamps that are parts of their own, number plates, what it carries on its roof, and what is painted on.
import { box, lettering, type P, strut } from '@constructive-3d/kit';

import { buildLamp, type LampKind } from '../../lamps/build.js';
import { SENSOR_RIGS } from '../sensors.js';
import { type BodyMade } from './body.js';
import { LAMP_RAILS, type Shape } from './shape.js';
import { blob, clamp, mix, pad, type Paint, placed, sheet, type Smooth, smooth, tri, turned } from './surface.js';

/** Where a headlamp is, in the frame the car is built in: the middle of its opening, and the size of it. */
export interface LampMount { center: P; width: number; height: number; side: number }
/** A lamp that is on: where its light comes from, which lamp it is, and the end of the car it is at (1 the front, -1 the back). */
export interface Beam { at: P; kind: 'head' | 'tail' | 'brake' | 'signal'; end: number }

export function buildTrim(add: Paint, s: Shape, body: BodyMade, roofY: (x: number, z: number) => number, without: readonly string[] = []): { lamps: LampMount[]; beams: Beam[] } {
  const fine = (s.spec.detail ?? 2) >= 1, detail = s.spec.detail ?? 2, headlamps: LampMount[] = [];
  /** Words on a flat face, about a middle: `right` and `up` are the face's own directions, and it is read from the side they turn toward. */
  const words = (text: string, middle: P, right: P, up: P, tall: number, most: number): Smooth => {
    const { strokes, wide } = lettering(text), unit = tall / 6, across = Math.min(unit, most / Math.max(1, wide)), half = tall * 0.085, out = smooth();
    const n: P = [right[1] * up[2] - right[2] * up[1], right[2] * up[0] - right[0] * up[2], right[0] * up[1] - right[1] * up[0]];
    const at = (p: readonly number[], dx: number, dy: number): P => { const a = (p[0] - wide / 2) * across + dx, b = (p[1] - 3) * unit + dy; return [middle[0] + right[0] * a + up[0] * b, middle[1] + right[1] * a + up[1] * b, middle[2] + right[2] * a + up[2] * b]; };
    for (const run of strokes) for (let i = 0; i < run.length - 1; i++) {
      const a = run[i], b = run[i + 1], x = (b[0] - a[0]) * across, y = (b[1] - a[1]) * unit, size = Math.hypot(x, y);
      if (!(size > 0)) continue;
      const ux = x / size * half, uy = y / size * half, first = out.positions.length / 3;
      for (const p of [at(a, -ux + uy, -uy - ux), at(b, ux + uy, uy - ux), at(b, ux - uy, uy + ux), at(a, -ux - uy, -uy + ux)]) { out.positions.push(...p); out.normals.push(...n); }
      out.indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    return out;
  };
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
    // It swings out about a pin at the front end of the arm (`stopArm` 1: square to the wall, out in the road).
    const signZ = zf0 - 1.35, signY = belt - 0.36, wallAt = s.wallX(signZ, signY), pin: P = [wallAt + 0.02, signY, signZ + 0.47];
    const out = clamp(spec.stopArm ?? 0) * Math.PI / 2, co = Math.cos(out), si = Math.sin(out);
    const swung = <T extends { positions: number[] }>(solid: T): T => {
      const turn = (list: number[], about: P): number[] => { const made = [...list]; for (let i = 0; i < made.length; i += 3) { const x = list[i] - about[0], z = list[i + 2] - about[2]; made[i] = about[0] + x * co - z * si; made[i + 2] = about[2] + x * si + z * co; } return made; };
      const normals = (solid as unknown as Smooth).normals;
      return { ...solid, positions: turn(solid.positions, pin), ...(normals && { normals: turn(normals, [0, 0, 0]) }) };
    };
    add('tail', swung(placed(turned([[0, 0.25], [0.014, 0.25], [0.014, 0]], 8, 30), [wallAt + 0.035, signY, signZ], 0)));
    add('plate', swung(placed(turned([[0.014, 0.21], [0.017, 0.21], [0.017, 0.17], [0.014, 0.17]], 8, 30), [wallAt + 0.035, signY, signZ], 0)));
    add('trim', swung(box(0.03, 0.08, 0.34, [wallAt + 0.02, signY, signZ + 0.3])));
    add('plate', swung(words('STOP', [wallAt + 0.0535, signY, signZ], [0, 0, -1], [0, 1, 0], 0.11, 0.3)));
    // The bracket it turns on stays on the wall, with two red lamps on the sign that flash with the ones on the roof.
    add('trim', box(0.045, 0.12, 0.06, [wallAt + 0.012, signY, signZ + 0.47]));
    // What it is, written above the windscreen and above the back windows, between the lamps that warn.
    for (const end of [1, -1]) {
      const low = s.ring(0.8), mid = s.ring(0.87), up2 = s.ring(0.94), zOf = (one: typeof low): number => end > 0 ? one.zf : one.zr;
      const lean = Math.hypot(up2.y - low.y, zOf(up2) - zOf(low)), up: P = [0, (up2.y - low.y) / lean, (zOf(up2) - zOf(low)) / lean];
      add('accent', words('SCHOOL BUS', [0, mid.y, zOf(mid) + end * 0.02], [end, 0, 0], up, 0.15, mid.a * 0.9 - 0.2));
    }
    // The way in, on the right behind the bonnet: a frame round its two leaves, a rubber edge where they meet, a tread under it and the steps within.
    const doorA = zf0 - 1.08, doorB = zf0 - 0.16, doorZ = (doorA + doorB) / 2, sill = s.bottom(doorZ), head = belt + (s.railY - belt) * 0.9;
    const onWall = (y: number, z: number, proud = 0.006): number => -((y > belt ? s.ring((y - belt) / Math.max(1e-6, s.railY - belt)).a : s.wallX(z, y)) + proud);
    for (const z of [doorA, doorB]) for (const [y0, y1] of [[sill + 0.03, belt], [belt, head]]) add('accent', box(0.02, y1 - y0, 0.05, [onWall((y0 + y1) / 2, z), (y0 + y1) / 2, z]));
    add('accent', box(0.02, 0.05, doorB - doorA + 0.05, [onWall(head, doorZ), head, doorZ]));
    for (const [y0, y1] of [[sill + 0.05, belt], [belt, head - 0.02]]) add('shadow', box(0.014, y1 - y0, 0.03, [onWall((y0 + y1) / 2, doorZ, 0.004), (y0 + y1) / 2, doorZ]));
    add('accent', box(0.09, 0.03, doorB - doorA, [onWall(sill + 0.03, doorZ, 0.03), sill + 0.03, doorZ]));
    add('plate', box(0.012, 0.012, doorB - doorA - 0.04, [onWall(sill + 0.046, doorZ, 0.07), sill + 0.046, doorZ]));
    for (let k = 1; k <= 2; k++) {
      const y = mix(sill + 0.05, body.floorY, k / 3);
      add('accent', box(0.3, 0.03, doorB - doorA - 0.08, [-(W - 0.2 - 0.26 * k), y, doorZ]));
      add('plate', box(0.02, 0.032, doorB - doorA - 0.08, [-(W - 0.06 - 0.26 * k), y, doorZ]));
    }
    for (const z of [doorA + 0.16, doorB - 0.16]) add('chrome', strut([-(W - 0.1), sill + 0.5, z], [-(W - 0.55), body.floorY + 0.75, z], 0.014, 6));
    // Open (`door` over 0), each leaf swings out about its own post until it stands square to the wall, and the way in shows dark between them, with the edge of the first step.
    const ajar = clamp(spec.door ?? 0);
    if (ajar > 0) {
      const turn = ajar * 88 * Math.PI / 180, wide = (doorB - doorA) / 2 - 0.012, y0 = sill + 0.06, y1 = head - 0.03, wallX = -onWall((y0 + belt) / 2, doorZ, 0.012);
      for (const [post, way] of [[doorA + 0.012, 1], [doorB - 0.012, -1]]) {
        const c = Math.cos(turn), d = way * Math.sin(turn);
        // A panel of a leaf, made flat on the wall and then turned about the leaf's post.
        const pane = (slot: string, low: number, high: number, a0: number, a1: number, thick: number): void => {
          const made = box(thick, high - low, a1 - a0, [-(wallX + thick / 2), (low + high) / 2, post + way * (a0 + a1) / 2]) as Smooth;
          const about = (list: number[], from: boolean): void => { for (let k = 0; k < list.length; k += 3) { const x = list[k] - (from ? -wallX : 0), z = list[k + 2] - (from ? post : 0); list[k] = c * x - d * z + (from ? -wallX : 0); list[k + 2] = d * x + c * z + (from ? post : 0); } };
          about(made.positions, true); if (made.normals) about(made.normals, false);
          add(slot, made);
        };
        pane('paint', y0, belt - 0.02, 0, wide, 0.03); pane('accent', belt - 0.02, y1, 0, wide, 0.03); pane('glass', belt + 0.05, y1 - 0.07, 0.06, wide - 0.06, 0.034);
      }
      const gap = wide * (1 - Math.cos(turn)) + 0.012;
      if (gap > 0.02) {
        add('shadow', box(0.012, y1 - y0, 2 * gap, [-(wallX + 0.002), (y0 + y1) / 2, doorZ]));
        add('plate', box(0.014, 0.03, 2 * gap, [-(wallX + 0.004), y0 + 0.015, doorZ]));
      }
    }
    // The seams of its panels, one under each post of its windows; lamps that mark its length, and reflectors low down.
    const sideFrom = zR + 0.5, sideTo2 = zf0 - 1.3, bays = Math.max(2, Math.round((sideTo2 - sideFrom) / 0.74)), markY = belt + (s.railY - belt) * 0.97;
    for (const side of [1, -1]) {
      for (let k = 0; k <= bays; k++) {
        const z = mix(sideFrom, sideTo2, k / bays), y0 = s.bottom(z) + 0.04, y1 = belt - 0.03;
        add('shadow', box(0.004, y1 - y0, 0.007, [side * (s.wallX(z, (y0 + y1) / 2) + 0.0012), (y0 + y1) / 2, z]));
      }
      for (const [z, slot] of [[zf0 - 0.5, 'signal'], [(zR + zf0) / 2, 'signal'], [zR + 0.35, 'tail']] as [number, string][]) {
        add(slot, box(0.016, 0.05, 0.12, [side * (s.ring(0.97).a + 0.004), markY, z]));
        add(slot, box(0.012, 0.07, 0.07, [side * (s.wallX(z, s.bottom(z) + 0.22) + 0.004), s.bottom(z) + 0.22, z]));
      }
      // A flap behind the two wheels at the back, and a black lip round their arch.
      for (const axle of s.axles.filter(one => !one.steer)) {
        add('accent', box(axle.width * 2 + 0.08, axle.r * 0.95, 0.02, [side * (W - axle.width - 0.06), axle.r * 0.62, axle.z - s.archRadius(axle.r) - 0.05]));
        const reach = s.archRadius(axle.r) + 0.012, lip: P[][] = [];
        for (let k = 0; k <= 12; k++) { const a = Math.PI * (1 - k / 12), z = axle.z + reach * Math.cos(a), y = axle.r + reach * Math.sin(a); lip.push([[W - 0.004, y - 0.03 * Math.sin(a), z - 0.03 * Math.cos(a)], [W + 0.016, y, z], [W + 0.016, y + 0.035 * Math.sin(a), z + 0.035 * Math.cos(a)], [W - 0.004, y + 0.06 * Math.sin(a), z + 0.06 * Math.cos(a)]]); }
        if (side > 0) sheet(add, lip, { slot: 'accent', toward: () => [1, 0, 0], mirror: true });
      }
    }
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
    // It opens on three hinges, and says what it is for; a red reflector stands at each side of it.
    for (const share of [0.15, 0.5, 0.85]) { const y = mix(doorY0, belt - 0.05, share); add('chrome', box(0.035, 0.09, 0.02, [-0.42, y, tz(y) - 0.008])); }
    const over = s.ring(0.74);
    add('accent', words('EMERGENCY DOOR', [0, over.y, over.zr - 0.014], [-1, 0, 0], [0, 1, 0], 0.07, 0.8));
    for (const x of [-0.75, 0.75]) add('tail', box(0.1, 0.1, 0.012, [x, belt - 0.5, body.faceZ(-1, x, belt - 0.5) - 0.006]));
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
  // A truck's mirrors are tall glasses held out on two arms, one from the door and one from the pillar above, with a
  // round one under each that shows the road beside the wheel.
  if (truck) for (const side of [1, -1]) {
    const up = (y: number): number => clamp((y - belt) / Math.max(1e-6, s.railY - belt)), high = belt + Math.min(0.62, (s.railY - belt) * 0.72);
    const low: P = [side * (s.wallX(mirrorZ, belt - 0.04) - 0.006), belt - 0.04, mirrorZ], upper: P = [side * (s.ring(up(high)).a - 0.012), high, mirrorZ - 0.1];
    const out = mirrorX + 0.27, top0: P = [side * out, high - 0.04, mirrorZ + 0.02], foot0: P = [side * out, belt + 0.12, mirrorZ + 0.02];
    for (const at of [low, upper]) for (const half of [[0, 0.5], [0.5, 1]]) add('trim', blob(at, [0.022, 0.035, 0.05], 8, 6, half[0], half[1]));
    add('trim', strut(low, foot0, 0.018, 6));
    add('trim', strut(upper, top0, 0.018, 6));
    add('trim', strut([foot0[0], foot0[1] - 0.14, foot0[2]], top0, 0.016, 6));
    const mid: P = [side * (out + 0.035), (top0[1] + foot0[1]) / 2 + 0.03, mirrorZ + 0.02], tallOf = (top0[1] - foot0[1]) * 0.5;
    for (const half of [[0, 0.5], [0.5, 1]]) add('trim', blob(mid, [0.085, tallOf, 0.04], 10, 6, half[0], half[1]));
    add('chrome', box(0.15, tallOf * 1.75, 0.008, [mid[0], mid[1], mid[2] - 0.04]));
    for (const half of [[0, 0.5], [0.5, 1]]) add('chrome', blob([side * (out + 0.03), foot0[1] - 0.1, mirrorZ - 0.005], [0.075, 0.075, 0.035], 10, 6, half[0], half[1]));
  }
  for (const side of truck ? [] : [1, -1]) {
    // Its foot is on the door, under the glass: a pad on the wall that the stalk grows out of.
    const footY = belt - (tall ? 0.05 : 0.03), foot: P = [side * (s.wallX(mirrorZ, footY) - 0.006), footY, mirrorZ];
    for (const half of [[0, 0.5], [0.5, 1]]) add('trim', blob(foot, [0.022, 0.03, 0.05], 8, 6, half[0], half[1]));
    // A car's mirror is a housing at the foot of the glass, on a short arm from the door; a truck's stands tall on its arm.
    const head: P = tall ? [side * (mirrorX + 0.13), belt + 0.3, mirrorZ + 0.02] : [side * (mirrorX + 0.105), belt + 0.035, mirrorZ + 0.01];
    const size: P = tall ? [0.05, 0.16, 0.05] : [0.092, 0.062, 0.042];
    add('trim', strut(foot, tall ? [side * (mirrorX + 0.1), belt + 0.22, mirrorZ + 0.02] : [head[0] - side * 0.03, head[1] - 0.02, head[2]], tall ? 0.02 : 0.024, 6));
    for (const half of [[0, 0.5], [0.5, 1]]) add('paint', blob(head, size, 12, 8, half[0], half[1], tall ? 2 : 4));
    add('chrome', box(tall ? 0.075 : 0.15, tall ? 0.26 : 0.094, 0.008, [head[0], head[1], head[2] - (tall ? 0.05 : 0.04)]));
  }

  // A handle on each door, in a pocket sunk for the hand.
  if (b.windows !== 'row') {
    for (let i = 1; i < body.doors.length; i++) {
      const z = body.doors[i] + 0.17, y = belt - 0.115;
      // The wall swells over a back wheel, so the pocket and the bar keep to the wall along their length.
      const wall = (dz: number): number => s.wallX(z + dz, y);
      for (const side of [1, -1]) {
        sheet(add, [-0.105, -0.09, -0.045, 0, 0.045, 0.09, 0.105].map((dz, k) => { const tall = k === 0 || k === 6 ? 0.012 : 0.024; return [[side * (wall(dz) + 0.007), y - tall, z + dz], [side * (wall(dz) + 0.007), y + tall, z + dz]] as P[]; }), { slot: 'shadow', toward: () => [side, 0, 0] });
        const slot = bumper === 'chrome' ? 'chrome' : 'paint', ends = [-0.07, 0.09].map(dz => [side * (wall(dz) + 0.021), y + 0.004, z + dz] as P);
        add(slot, strut(ends[0], ends[1], 0.011, 8));
        for (const end of ends) for (const half of [[0, 0.5], [0.5, 1]]) add(slot, blob(end, [0.011, 0.011, 0.011], 8, 4, half[0], half[1]));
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
      if (way < 0) for (let k = 0; k <= 28; k++) {
        const angle = Math.PI * k / 28;
        rows.push(across.map(([more, outBy]) => lip(axle.z + (reach + more) * Math.cos(angle), axle.r + (reach + more) * Math.sin(angle), outBy)));
      }
      for (const share of heights) {
        const edge = axle.z + way * reach, low = s.bottom(edge) + 0.003;
        rows.push(across.map(([more, outBy]) => lip(edge + way * more, mix(low, axle.r, share) - (share ? 0.01 : 0), outBy)));
      }
    }
    // The underside of the lip, facing the wheel, is as dark as the liner it meets: an arch ends in one clean edge.
    sheet(add, rows, { slotOf: (_, j) => (j === 0 ? 'shadow' : bumper === 'guard' ? 'trim' : 'paint'), toward: p => [1, (p[1] - axle.r) * 0.3, (p[2] - axle.z) * 0.3], mirror: true });
  }

  // Inside each arch, a liner: a dark shell over the wheel from the wall in to behind the tyre, and a wall that
  // closes it, so that nothing is seen through an arch but the wheel.
  for (const axle of s.axles) {
    if (!Number.isFinite(s.arch(axle.z))) continue;
    // The shell is a little smaller than the arch and comes out as far as the lip, so the edge of the body is covered all the way round.
    const reach = s.archRadius(axle.r) - 0.007, inner = Math.max(0.15, W - axle.width - 0.16), shell: P[][] = [], wall: P[][] = [];
    const low = (z: number): number => s.bottom(z) + 0.004;
    for (const way of [-1, 1]) {
      const legs: P[][] = [[[inner, low(axle.z + way * reach), axle.z + way * reach], [s.wallX(axle.z + way * reach, low(axle.z + way * reach)) + flare * 0.5, low(axle.z + way * reach), axle.z + way * reach]]];
      if (way < 0) shell.push(...legs);
      if (way < 0) for (let k = 0; k <= 28; k++) {
        const angle = Math.PI * (1 - k / 28), z = axle.z + reach * Math.cos(angle), y = axle.r + reach * Math.sin(angle);
        shell.push([[inner, y, z], [s.wallX(z, clamp(y, s.bottom(z), s.shoulder(z) - 0.02)) + flare * 0.5, y, z]]);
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
  // The rails of the wall a lamp is let in between, and how high each is at a station: the opening in the skin ends at them.
  const lampRails = LAMP_RAILS[lamps === 'slim' ? 'slim' : 'block'], railY = (z: number, j: number): number => s.section(z).points[j][1];
  if (lamps === 'round') {
    // Round ones stand out of the body in pods, an amber lamp under each.
    for (const side of [1, -1]) {
      const x = side * noseW * 0.7, y = noseY(coach ? 0.7 : 0.76), R = coach ? Math.min(0.15, noseW * 0.17) : Math.min(0.1, noseW * 0.13), deep = R * 0.75, z = body.faceZ(1, x, y) + deep - 0.022;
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
    const inner = (lamps === 'slim' ? 0.3 : 0.56) * noseW, back = zF - cF * 0.72 - 0.006, low = Math.min(railY(back, lampRails[0]), railY(zF, lampRails[0])) - 0.004, high = Math.max(railY(back, lampRails[1]), railY(zF, lampRails[1])) + 0.004, mid = (low + high) / 2;
    const outline: P[] = [];
    for (let k = 0; k <= 6; k++) { const z = mix(back, zF, Math.sin(k * Math.PI / 12)); outline.push([s.wallX(z, mid) - 0.005, z]); }
    const corner = outline[outline.length - 1][0];
    for (const share of [0.7, 0.4, 0]) { const x = mix(inner, corner, share); outline.push([x, body.faceZ(1, x, mid) - 0.005]); }
    const bucket = smooth(), origin: P = [inner, 0, back];
    for (const [y, facing] of [[low, 1], [high, -1]]) for (let k = 0; k < outline.length - 1; k++) tri(bucket, [origin[0], y, origin[2]], [outline[k][0], y, outline[k][1]], [outline[k + 1][0], y, outline[k + 1][1]], [0, facing, 0], [0, facing, 0], [0, facing, 0]);
    const wallOf = (a: P, c: P, toward: P): void => { tri(bucket, [a[0], low, a[1]], [c[0], low, c[1]], [c[0], high, c[1]], toward, toward, toward); tri(bucket, [a[0], low, a[1]], [c[0], high, c[1]], [a[0], high, a[1]], toward, toward, toward); };
    wallOf([inner, back], outline[0], [0, 0, 1]);
    wallOf([inner, back], outline[outline.length - 1], [1, 0, 0]);
    const wide = (corner - inner) * 0.94, tall = (high - low - 0.008) * 0.9, cx = (inner + corner) / 2;
    // Where the cover turns the corner an amber lens stands inside it, following the corner round, to be seen from the side.
    sheet(add, outline.slice(0, 3).map(([x, z]): P[] => [mid - tall * 0.4, mid - tall * 0.18, mid + tall * 0.18, mid + tall * 0.4].map((y, k): P => { const draw = k === 0 || k === 3 ? 0.13 : 0.07; return [mix(x, inner, draw), y, mix(z, back, draw)]; })), { slot: 'signal', toward: () => [1, 0, 0.5], mirror: true });
    for (const side of [1, -1]) {
      // The bowl of the lamp is bright metal all through, as a reflector is, and the barrels of the lamp stand in it.
      add('chrome', placed(bucket, [0, 0, 0], 0, side < 0));
      headlamps.push({ center: [side * cx, mid, body.faceZ(1, cx, mid)], width: wide, height: tall, side });
      if (own) lamp(lamps === 'slim' ? 'led' : 'projector', [side * cx, mid, body.faceZ(1, cx, mid) - 0.012], wide, tall, 0.09, side);
    }
    // The red lens of a tail lamp turns the corner with the body, to be seen from the side.
    if (!truck && lamps !== 'slim') {
      const yl = railY(zR, lampRails[0]), yh = railY(zR, lampRails[1]), far = zR + cR * 0.72, round: P[][] = [];
      for (let k = 0; k <= 6; k++) { const z = mix(far - 0.01, zR + 0.012, Math.sin(k * Math.PI / 12)), x = s.wallX(z, (yl + yh) / 2) + 0.005; round.push([mix(yl, yh, 0.12), mix(yl, yh, 0.36), mix(yl, yh, 0.64), mix(yl, yh, 0.88)].map((y, j): P => [x - (j === 0 || j === 3 ? 0.006 : 0), y, z])); }
      sheet(add, round, { slot: 'tail', toward: () => [1, 0, -0.4], mirror: true });
    }
    // In the dark glass of a tail lamp its lights stand: a loop and a block, or one line across.
    if (!truck) for (const side of [1, -1]) {
      const y = (railY(zR, lampRails[0]) + railY(zR, lampRails[1])) / 2, tall = (railY(zR, lampRails[1]) - railY(zR, lampRails[0])) * 0.86;
      if (lamps === 'slim') {
        const x = side * tailW * 0.5;
        add('tail', pad([x, y, body.faceZ(-1, x, y) - 0.004], [tailW * 0.46, Math.max(0.008, tall * 0.22), 0.008], 0, 5, 10, 4));
      } else {
        // Three lenses side by side on the dark glass, each standing a little out of it: white to reverse by
        // nearest the middle, amber to turn by, and the red of the tail lamp, which goes on round the corner.
        const from = tailW * 0.52, span = tailW * 0.95 - from, half = tall / 2;
        const lens = (slot: string, a: number, b: number): void => { const x = side * (from + span * (a + b) / 2); add(slot, pad([x, y, body.faceZ(-1, x, y) - 0.005], [span * (b - a) / 2 - 0.005, half, 0.007], 0, 4, 10, 4)); };
        lens('light', 0, 0.2); lens('signal', 0.2, 0.46); lens('tail', 0.46, 1);
        for (const edge of [-1, 1]) { const x = side * (from + span / 2); add('chrome', box(span, 0.007, 0.01, [x, y + edge * (half + 0.007), body.faceZ(-1, x, y) - 0.003])); }
      }
    }
  }
  // The bars of a grille, a badge, the plates, and a pipe under the tail.
  if (grille === 'bars') {
    const [low, high] = lamps === 'slim' ? [0.38, 0.6] : [0.52, 0.84];
    // A bus has a tall grille between its lamps: a dark opening, a frame round it and bars across.
    const [from, to] = coach ? [0.34, 0.93] : [low, high], bars = coach ? 8 : 4, wide = coach ? 2 * (noseW * 0.7 - Math.min(0.15, noseW * 0.17) - 0.05) : noseW * 0.94;
    if (coach) {
      const y = noseY((from + to) / 2), tall = noseY(to) - noseY(from);
      add('shadow', box(wide, tall, 0.012, [0, y, body.faceZ(1, 0, y) + 0.001]));
      for (const x of [-wide / 2, wide / 2]) add('chrome', box(0.022, tall + 0.02, 0.022, [x, y, body.faceZ(1, 0, y) + 0.008]));
    }
    if (coach) for (let k = 0; k < bars; k++) { const y = noseY(mix(from, to, (k + 0.5) / bars)); add('chrome', box(wide, 0.014, 0.014, [0, y, body.faceZ(1, 0, y) + 0.006])); }
    else {
      // A car's grille has depth: a plated frame standing out of the face, dark fins upright in the opening, and
      // the bars across in front of them, so that what is behind moves against what is in front as the car is passed.
      const yLow = noseY(from), yHigh = noseY(to), y = (yLow + yHigh) / 2, tall = yHigh - yLow, deep = 0.024;
      const faceAt = (x: number): number => Math.min(body.faceZ(1, x, yLow), body.faceZ(1, x, yHigh), body.faceZ(1, x, y));
      for (const edge of [yLow - 0.005, yHigh + 0.005]) add('chrome', box(wide + 0.034, 0.014, deep + 0.012, [0, edge, faceAt(wide / 2) + deep / 2 - 0.006]));
      for (const x of [-wide / 2 - 0.01, wide / 2 + 0.01]) add('chrome', box(0.014, tall + 0.024, deep + 0.012, [x, y, faceAt(wide / 2) + deep / 2 - 0.006]));
      const fins = Math.max(6, Math.round(wide / 0.055));
      for (let k = 1; k < fins; k++) { const x = mix(-wide / 2, wide / 2, k / fins); add('trim', box(0.007, tall, 0.016, [x, y, faceAt(x) + 0.008])); }
      for (let k = 0; k < bars; k++) { const at = noseY(mix(from, to, (k + 0.5) / bars)); add('chrome', box(wide, 0.013, 0.012, [0, at, faceAt(0) + deep - 0.004])); }
    }
  }
  // A truck's bumper is a steel beam of its own across its front, turned back at each end, with a lamp in each
  // end and a hook to be towed by; and five amber lamps stand along the front of its roof.
  const beam = truck && bumper !== 'chrome', beamY = noseY(0.13), beamZ = zF + 0.03;
  if (beam) {
    add('hub', box(noseW * 2 - 0.16, 0.2, 0.08, [0, beamY, beamZ]));
    for (const side of [1, -1]) {
      for (const half of [[0, 0.5], [0.5, 1]]) add('hub', blob([side * (noseW - 0.08), beamY, beamZ - 0.03], [0.1, 0.1, 0.075], 10, 6, half[0], half[1]));
      lamp('indicator', [side * noseW * 0.72, beamY, beamZ + 0.041], 0.16, 0.07, 0.02, side);
      add('frame', box(0.035, 0.06, 0.07, [side * noseW * 0.32, beamY - 0.11, beamZ + 0.02]));
    }
    add('shadow', box(noseW * 0.9, 0.012, 0.004, [0, beamY + 0.06, beamZ + 0.041]));
    for (const share of [-0.62, -0.31, 0, 0.31, 0.62]) {
      const x = share * s.ring(1).a, z = zf1 - 0.1;
      for (const half of [[0, 0.5], [0.5, 1]]) add('signal', blob([x, roofY(x, z) + 0.012, z], [0.045, 0.022, 0.03], 8, 6, half[0], half[1]));
    }
  }
  const plateF = beam ? beamY - 0.01 : noseY(bumper === 'chrome' ? 0.3 : 0.2);
  // A plate is a white tablet in a dark frame with seven characters on it, its own for every car.
  const plate = (y: number, z: number, end: number): void => {
    add('plate', box(0.32, 0.11, 0.014, [0, y, z]));
    if (!fine) return;
    add('gloss', box(0.336, 0.126, 0.008, [0, y, z - end * 0.002]));
    add('gloss', words(plateText, [0, y - 0.002, z + end * 0.0085], [end, 0, 0], [0, 1, 0], 0.062, 0.27));
  };
  let hash = Math.round(b.lengthM * 1000) * 2654435761 + Math.round(b.widthM * 1000) * 40503 + Math.round(b.heightM * 1000) * 97 >>> 0;
  const draw = (set: string): string => { hash = Math.imul(hash ^ (hash >>> 15), 2246822519) + 0x9e3779b9 >>> 0; return set[hash % set.length]; };
  const plateText = [1, 0, 0, 0, 1, 1, 1].map(digit => draw(digit ? '0123456789' : 'ABCDEFGHJKLMNPRSTUVWXYZ')).join('');
  plate(plateF, beam ? beamZ + 0.045 : body.faceZ(1, 0, plateF) + (bumper === 'chrome' ? 0.07 : 0.008), 1);
  if (!truck) {
    const plateR = tailY(lamps === 'slim' ? 0.56 : 0.72);
    plate(plateR, body.faceZ(-1, 0, plateR) - 0.008, -1);
    // The exhaust: a silencer hung under the floor, and its pipe out under the bumper, tucked up against it.
    // Under a low car they are tucked up into the floor: nothing hangs nearer the road than a hand's breadth.
    const pipeX = W * 0.4, hung = (z: number): number => Math.max(s.bottom(z) - 0.03, 0.19);
    const tipY = hung(zR + 0.05), tipZ = body.faceZ(-1, pipeX, tipY + 0.06) - 0.015, from = zR + cR + 0.4;
    add('frame', placed(turned([[-0.22, 0.03], [-0.19, 0.075], [0.19, 0.075], [0.22, 0.03]], 10, 40), [pipeX, hung(zR + cR + 0.62) - 0.01, zR + cR + 0.62], 0));
    // The pipe keeps to the floor as the tail rises, and its plated end stands just proud of the body.
    for (let k = 0; k < 6; k++) {
      const z0 = mix(from, tipZ + 0.1, k / 6), z1 = mix(from, tipZ + 0.1, (k + 1) / 6);
      add('frame', strut([pipeX, hung(z0), z0], [pipeX, hung(z1), z1], 0.022, 6));
    }
    add('chrome', strut([pipeX, hung(tipZ + 0.1), tipZ + 0.1], [pipeX, tipY, tipZ], 0.027, 8));
    add('shadow', strut([pipeX, tipY, tipZ + 0.001], [pipeX, tipY, tipZ - 0.0005], 0.02, 8));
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
  // What is on. The face of each lamp that is lit is a thin leaf over it, in a slot of its own, which the car gives
  // as a mesh for a scene to make glow; and where its light comes from is kept, for the lights of the scene.
  const lit = spec.lit, beams: Beam[] = [];
  if (lit && (lit.head || lit.brake || lit.signal !== 'none')) {
    const leaf = (slot: string, end: number, x0: number, x1: number, y0: number, y1: number, proud = 0.014): void => {
      const rows: P[][] = [];
      for (let i = 0; i <= 2; i++) { const y = mix(y0, y1, i / 2); rows.push([0, 1, 2, 3, 4].map((j): P => { const x = mix(x0, x1, j / 4); return [x, y, body.faceZ(end, x, y) + end * proud]; })); }
      sheet(add, rows, { slot, toward: () => [0, 0, end] });
    };
    const disc = (slot: string, end: number, at: P, r: number): void => add(slot, placed(turned([[0, r], [0.004, r], [0.004, 0]], 14, 30), at, end > 0 ? -90 : 90));
    const flashing = (side: number): boolean => lit.signal === 'both' || (lit.signal === 'left' && side > 0) || (lit.signal === 'right' && side < 0);
    if (lit.head) for (const { center, width, height, side } of headlamps) {
      if (lamps === 'round') disc('litHead', 1, [center[0], center[1], center[2] + 0.03], height * 0.38);
      else leaf('litHead', 1, center[0] - width * 0.36, center[0] + width * 0.36, center[1] - height * 0.3, center[1] + height * 0.3);
      beams.push({ at: [center[0], center[1], zF + 0.3], kind: 'head', end: 1 });
    }
    // The red lamps that warn at the top corners of a bus, one side at a time: `warning` 1 lights the left pair, 2 the right.
    if (coach && (spec.warning ?? 0) >= 0.5) { const high = s.ring(0.86), side = (spec.warning ?? 0) >= 1.5 ? -1 : 1; for (const end of [1, -1]) disc('litTail', end, [side * high.a * 0.8, high.y, end > 0 ? high.zf + 0.062 : high.zr - 0.062], 0.085); }
    for (const side of [1, -1]) {
      if (lit.head || lit.brake) {
        const y = tailY(truck ? 0.5 : 0.76);
        if (!truck && lamps === 'round') disc('litTail', -1, [side * tailW * 0.78, y, body.faceZ(-1, side * tailW * 0.78, y) - 0.05], Math.min(0.07, tailW * 0.09) * 0.8);
        else if (!truck) leaf('litTail', -1, side * tailW * 0.73, side * tailW * 0.94, mix(railY(zR, lampRails[0]), railY(zR, lampRails[1]), 0.14), mix(railY(zR, lampRails[0]), railY(zR, lampRails[1]), 0.86), 0.03);
        // With the brakes on, the inner part of each lamp burns brighter: a face of its own over the running lamp's, for a scene to make glow more.
        if (lit.brake && !truck && lamps === 'round') disc('litBrake', -1, [side * tailW * 0.78, y, body.faceZ(-1, side * tailW * 0.78, y) - 0.056], Math.min(0.07, tailW * 0.09) * 0.55);
        else if (lit.brake && !truck) leaf('litBrake', -1, side * tailW * 0.75, side * tailW * 0.92, mix(railY(zR, lampRails[0]), railY(zR, lampRails[1]), 0.3), mix(railY(zR, lampRails[0]), railY(zR, lampRails[1]), 0.7), 0.036);
        beams.push({ at: [side * tailW * 0.72, y, zR - 0.3], kind: lit.brake ? 'brake' : 'tail', end: -1 });
      }
      if (flashing(side)) {
        const low = lamps === 'round' ? 0.5 : lampF[0] - 0.1, back = lamps === 'round' ? 0.5 : lampR[0] - 0.11;
        leaf('litSignal', 1, side * noseW * 0.76, side * noseW * 0.92, noseY(low), noseY(low + 0.08));
        if (!truck) leaf('litSignal', -1, side * tailW * 0.76, side * tailW * 0.92, tailY(back), tailY(back + 0.08));
        beams.push({ at: [side * (noseW + 0.25), noseY(low), zF + 0.25], kind: 'signal', end: 1 }, { at: [side * (tailW + 0.25), tailY(back), zR - 0.25], kind: 'signal', end: -1 });
      }
    }
    // The third lamp of the brakes: a strip high on the tail, in the middle.
    if (lit.brake && !truck) leaf('litBrake', -1, -0.2, 0.2, tailY(0.93), tailY(0.975));
  }
  // A truck's cab has a peak over its windscreen to keep the sun off, and a rail to climb in by behind each door.
  if (truck) {
    const brow = s.ring(0.96), reach = 0.15, rows: P[][] = [];
    for (let k = 0; k <= 8; k++) { const x = brow.a * 0.94 * (k / 4 - 1), back = brow.zf - 0.03, drop = 0.012 * (x / brow.a) ** 2; rows.push([[x, brow.y + 0.035 - drop, back], [x, brow.y + 0.02 - drop, back + reach * 0.5], [x, brow.y - 0.03 - drop, back + reach], [x, brow.y - 0.055 - drop, back + reach], [x, brow.y - 0.02 - drop, back + reach * 0.5], [x, brow.y - 0.01 - drop, back]]); }
    sheet(add, rows, { slot: 'trim', toward: p => [0, p[1] - brow.y, 0.2] });
    for (const side of [1, -1]) {
      const z = s.ring(0.3).zr + 0.07, y0 = belt - 0.5, y1 = belt - 0.06, out = (y: number): number => side * (s.wallX(z, y) + 0.04);
      add('chrome', strut([out(y0), y0, z], [out(y1), y1, z], 0.011, 6));
      for (const y of [y0 + 0.02, y1 - 0.02]) add('chrome', strut([side * (s.wallX(z, y) - 0.005), y, z], [out(y), y, z], 0.009, 5));
    }
  }
  // A truck and a bus have wipers standing on their upright windscreens: an arm from a pin at the foot of the glass, and a blade across it.
  if (truck || coach) for (const side of [1, -1]) {
    const on = (x: number, t: number): P => { const r = s.ring(t); return [x, r.y, r.zf + 0.016]; }, wide = s.ring(0.1).a, px = side * wide * 0.46, lean = -wide * 0.2;
    for (const half of [[0, 0.5], [0.5, 1]]) add('trim', blob(on(px, 0.035), [0.02, 0.02, 0.014], 8, 4, half[0], half[1]));
    add('trim', strut(on(px, 0.035), on(px + lean, 0.36), 0.007, 5));
    add('trim', strut(on(px + lean * 0.4, 0.12), on(px + lean * 1.5, 0.58), 0.009, 5));
  }
  // A car's wipers lie parked along the foot of its windscreen, on the glass: an arm from a pin on each, and a blade.
  if (!truck && !coach && !open && fine) {
    const onGlass = (x: number, t: number): P => { const r = s.ring(t), cz = (r.zf + r.zr) / 2, bz = (r.zf - r.zr) / 2; return [x, r.y, cz + bz * Math.max(0, 1 - Math.abs(x / r.a) ** s.plan) ** (1 / s.plan) + 0.012]; };
    const wide = s.ring(0.05).a;
    for (const [pin, reach] of [[-0.12, 0.5], [0.42, 0.44]]) {
      const px = pin * wide, tip = px + reach * wide * 0.92;
      for (const half of [[0, 0.5], [0.5, 1]]) add('trim', blob(onGlass(px, 0.012), [0.016, 0.012, 0.016], 8, 4, half[0], half[1]));
      add('trim', strut(onGlass(px, 0.012), onGlass(mix(px, tip, 0.55), 0.075), 0.006, 5));
      add('trim', strut(onGlass(mix(px, tip, 0.12), 0.045), onGlass(tip, 0.1), 0.008, 5));
    }
  }
  // The flap over where it is filled: a seam round a rounded square on its left flank, over the back wheel.
  if (!truck && !coach && fine && !b.bed) {
    const axle = s.axles.find(one => !one.steer);
    if (axle) {
      const z = axle.z + 0.16, y = Math.min(belt - 0.1, axle.r * 2 + 0.2), w = 0.075, h = 0.065, at = (dz: number, dy: number): P => [s.wallX(z + dz, y + dy) + 0.0006, y + dy, z + dz];
      const ringOf: P[] = []; for (let k = 0; k <= 24; k++) { const a = k * Math.PI / 12, c = Math.cos(a), d = Math.sin(a); ringOf.push(at(Math.sign(c) * Math.abs(c) ** 0.45 * w, Math.sign(d) * Math.abs(d) ** 0.45 * h)); }
      for (let k = 0; k < 24; k++) add('shadow', strut(ringOf[k], ringOf[k + 1], 0.0028, 4));
    }
  }
  if (open) return { lamps: headlamps, beams };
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
  return { lamps: headlamps, beams };
}
