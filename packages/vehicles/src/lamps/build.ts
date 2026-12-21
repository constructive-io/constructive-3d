// The lamps of a car, each built of what a real one is built of: a housing, a reflector that gathers the light, the
// bulb or the lens it comes from, and a cover over the front. Built that way a lamp looks like a lamp when it is
// off: the bowl of a reflector mirrors the day, and a projector is a dark eye in a bright ring.
//
// A lamp is built about the middle of its opening: x to its right, y up, and its face toward +z.
import { type P } from '@constructive-3d/kit';

import { blob, mix, pad, type Paint, sheet, type Smooth, turned } from '../cars/sculpt/surface.js';

export type LampKind = 'round' | 'rectangular' | 'projector' | 'led' | 'tail' | 'tail-round' | 'indicator';
export interface LampSpec {
  kind: LampKind;
  /** Across its opening, its height, and how deep its housing is. */
  width: number; height: number; depth: number;
  /** Built with its housing and the frame round its opening: a lamp on its own. Without, only what is inside, for a body that has an opening of its own. */
  housing: boolean;
  /** Built with the clear cover over its front, in `glass`. */
  cover: boolean;
  /** How much of it is built: 0 a shape for far off, 3 everything. */
  detail: number;
}

/** A shape turned about the line through the middle of the lamp: `profile` lists [z, radius], walked with the side that is seen on the left. */
function spun(profile: P[], sides: number, at: P = [0, 0, 0], crease = 40): Smooth {
  const mesh = turned(profile, sides, crease);
  for (const list of [mesh.positions, mesh.normals]) for (let i = 0; i < list.length; i += 3) [list[i], list[i + 1], list[i + 2]] = [list[i + 1], list[i + 2], list[i]];
  for (let i = 0; i < mesh.positions.length; i += 3) { mesh.positions[i] += at[0]; mesh.positions[i + 1] += at[1]; mesh.positions[i + 2] += at[2]; }
  return mesh;
}

/** The points round a rectangle with round corners (a superellipse), at a depth. */
const ring = (a: number, b: number, z: number, count = 24, square = 5): P[] => Array.from({ length: count + 1 }, (_, i) => {
  const t = 2 * Math.PI * i / count, c = Math.cos(t), s = Math.sin(t);
  return [a * Math.sign(c) * Math.abs(c) ** (2 / square), b * Math.sign(s) * Math.abs(s) ** (2 / square), z];
});

export function buildLamp(add: Paint, { kind, width, height, depth, housing, cover, detail }: LampSpec): void {
  const a = width / 2, b = height / 2, sides = detail >= 2 ? 20 : 12, inward = (p: P): P => [-p[0], -p[1], 1];
  if (kind === 'round' || kind === 'tail-round') {
    const R = Math.min(a, b), deep = Math.min(depth, R * 0.75);
    // A plated rim, and behind it a bowl: a mirror curved to throw the light of the bulb forward.
    add('chrome', spun([[-0.004, R * 1.13], [0.012, R * 1.13], [0.02, R * 1.05], [0.012, R * 0.97]], sides));
    if (kind === 'round') {
      add('chrome', spun([0.97, 0.85, 0.7, 0.52, 0.34, 0.16].map((share): P => [0.012 - deep * (1 - share * share), R * share]), sides, [0, 0, 0], 60));
      add('light', blob([0, 0, 0.012 - deep * 0.6], [R * 0.16, R * 0.16, R * 0.22], 8, 6, 0, 0.5));
      add('light', blob([0, 0, 0.012 - deep * 0.6], [R * 0.16, R * 0.16, R * 0.22], 8, 6, 0.5, 1));
      add('trim', spun([[0.012 - deep, R * 0.16], [0.012 - deep, 0]], sides));
      if (cover) add('glass', spun([[0.012, R * 0.97], [0.022, R * 0.74], [0.028, R * 0.4], [0.03, 0]], sides, [0, 0, 0], 60));
    } else {
      // A lens of red glass, pressed in rings that each catch the light, with the light for reversing in its middle.
      add('tail', spun([[0.012, R * 0.97], [0.022, R * 0.9], [0.016, R * 0.78], [0.026, R * 0.7], [0.02, R * 0.56], [0.03, R * 0.48], [0.026, R * 0.36]], sides, [0, 0, 0], 30));
      add('light', spun([[0.026, R * 0.36], [0.034, R * 0.24], [0.036, 0]], sides, [0, 0, 0], 60));
    }
    return;
  }
  if (kind === 'indicator') {
    if (housing) add('chrome', pad([0, 0, -0.004], [a * 1.1, b * 1.18, 0.008], 0, 5, 12, 6));
    add('signal', pad([0, 0, 0], [a, b, Math.min(0.016, b * 0.6)], 0, 4, 12, 6));
    return;
  }
  const dark = kind === 'tail' ? 'tailDark' : 'gloss';
  if (housing) {
    // The housing: a frame round the opening, walls that fall back from it, and a back.
    sheet(add, [ring(a + 0.014, b + 0.014, -0.004), ring(a + 0.012, b + 0.012, 0.008), ring(a, b, 0.008)], { slot: kind === 'rectangular' ? 'chrome' : 'trim', toward: () => [0, 0, 1] });
    sheet(add, [ring(a + 0.014, b + 0.014, -0.004), ring(a + 0.014, b + 0.014, -depth - 0.01), ring(0, 0, -depth - 0.01)], { slot: 'trim', toward: p => [p[0], p[1], -0.2] });
  }
  if (kind === 'rectangular') {
    // A reflector pressed to a bowl with square shoulders, and the bulb in front of its middle.
    sheet(add, [1, 0.9, 0.76, 0.58, 0.38, 0.16].map(share => ring(a * share, b * share, 0.008 - depth * (1 - share * share))), { slot: 'chrome', toward: inward });
    add('light', blob([0, 0, 0.008 - depth * 0.62], [b * 0.2, b * 0.2, b * 0.3], 8, 6, 0, 0.5));
    add('light', blob([0, 0, 0.008 - depth * 0.62], [b * 0.2, b * 0.2, b * 0.3], 8, 6, 0.5, 1));
    add('trim', pad([0, 0, 0.008 - depth], [a * 0.18, b * 0.18, 0.004], 0, 4, 8, 4));
    if (cover) add('glass', pad([0, 0, 0.008], [a, b, 0.008], 0, 5, 14, 6));
    return;
  }
  if (housing || kind === 'tail') sheet(add, [ring(a, b, housing ? 0.008 : 0), ring(a * 0.97, b * 0.95, -depth), ring(0, 0, -depth)], { slot: dark, toward: inward });
  if (kind === 'projector') {
    // One or two projectors, each a lens in a plated barrel; a strip of light along the foot; an amber lamp at the outer end.
    const eyes = width / height > 2.1 ? 2 : 1, r = Math.min(b * 0.8, a * 0.32), back = -depth, front = -depth * 0.2;
    // Behind them a plate of bright metal, bowed, that fills the housing with the light of the day.
    add('chrome', pad([-a * 0.12, b * 0.1, back + 0.004], [a * 0.84, b * 0.86, 0.02], 0, 5, 12, 6));
    for (let i = 0; i < eyes; i++) {
      const x = eyes === 1 ? -a * 0.1 : mix(-a * 0.52, a * 0.16, i), at: P = [x, b * 0.14, 0];
      add('chrome', spun([[back, r * 1.12], [front, r * 1.12], [front + 0.008, r * 1.02], [front, r * 0.92]], sides, at));
      add('light', spun([[front, r * 0.92], [front + r * 0.3, r * 0.72], [front + r * 0.46, r * 0.4], [front + r * 0.5, 0]], sides, at, 60));
    }
    add('light', pad([-a * 0.08, -b * 0.76, front], [a * 0.8, Math.max(0.006, b * 0.1), 0.008], 0, 5, 10, 4));
    add('signal', pad([a * 0.72, b * 0.1, front], [a * 0.16, b * 0.5, 0.012], 0, 4, 8, 6));
  } else if (kind === 'led') {
    // A row of small lights, each a lens in a square cell, over a thin line of light.
    const count = Math.max(3, Math.round(width / Math.max(0.03, height * 0.9))), cell = (width * 0.86) / count;
    for (let i = 0; i < count; i++) add('light', pad([-a * 0.86 + cell * (i + 0.5), b * 0.15, -depth * 0.4], [cell * 0.36, Math.min(b * 0.5, cell * 0.36), 0.01], 0, 4, 8, 4));
    add('signal', pad([0, -b * 0.72, -depth * 0.4], [a * 0.86, Math.max(0.004, b * 0.12), 0.006], 0, 5, 10, 4));
  } else {
    // A tail lamp: a loop of red light round its edge and a block within it, an amber lamp to turn by and a white one to reverse by.
    const loop = ring(a * 0.84, b * 0.74, -depth * 0.35, 20), tube = (p: P, out: number): P => [p[0] * (1 + out / a), p[1] * (1 + out / b), p[2]];
    sheet(add, loop.map(p => [tube(p, -0.012), [p[0], p[1], p[2] + 0.012], tube(p, 0.012)]), { slot: 'tail', toward: () => [0, 0, 1] });
    add('tail', pad([-a * 0.32, 0, -depth * 0.5], [a * 0.36, b * 0.36, 0.012], 0, 4, 10, 6));
    add('signal', pad([a * 0.3, b * 0.24, -depth * 0.5], [a * 0.3, b * 0.2, 0.012], 0, 4, 8, 6));
    add('light', pad([a * 0.3, -b * 0.26, -depth * 0.5], [a * 0.3, b * 0.2, 0.012], 0, 4, 8, 6));
  }
  if (cover && housing) add('glass', pad([0, 0, 0.008], [a, b, 0.008], 0, 5, 14, 6));
}
