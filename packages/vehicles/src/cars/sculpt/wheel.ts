// The wheels of a sculpted car: a tyre with shoulders, a rim with a lip and a barrel behind it, and a face by style.
import { applyMat4, mat4FromTRS, type P, quadSlab, type Solid, strut } from '@constructive-3d/kit';

import { type Spec } from '../build.js';
import { type Paint, placed, type Smooth, turned } from './surface.js';

export interface WheelAt { radius: number; width: number; side: number; x: number; z: number; steer: number }

/** A wheel standing on the ground at a place, its outer face away from the car. */
export function buildWheel(add: Paint, spec: Spec, { radius: R, width: w, side, x, z, steer }: WheelAt): void {
  const style = spec.wheels, sides = 20 * Math.min(2, spec.round ?? 1) - (spec.round ? 8 : 0);
  const rim = spec.body.rimRadiusM ?? R * ({ steel: 0.6, wire: 0.66, mag: 0.7, whitewall: 0.6, turbine: 0.68 } as Record<string, number>)[style];
  const out = w / 2, smoothParts: [string, Smooth][] = [], flatParts: [string, Solid][] = [];
  const lathe = (slot: string, profile: P[], crease?: number): void => { smoothParts.push([slot, turned(profile, sides, crease)]); };

  lathe('tire', [[-out, rim], [-out, R * 0.87], [-out * 0.82, R * 0.955], [-out * 0.6, R], [out * 0.6, R], [out * 0.82, R * 0.955], [out, R * 0.87], [out, rim]], 50);
  if (style === 'whitewall' || style === 'wire') lathe('whitewall', [[out + 0.003, rim + (R - rim) * 0.62], [out + 0.003, rim + (R - rim) * 0.2]]);
  // The lip of the rim, and the barrel that falls away behind its face.
  lathe(style === 'mag' || style === 'turbine' ? 'hub' : 'chrome', [[out, rim], [out + 0.006, rim * 0.97], [out - 0.012, rim * 0.93]]);
  lathe('shadow', [[out - 0.012, rim * 0.93], [out - 0.075, rim * 0.88], [out - 0.075, 0]]);

  const spoke = (slot: string, angle: number, from: number, to: number, wide: number, narrow: number, depth: number, sweep = 0): void => {
    const at = (r: number, across: number, a: number): P => [out - depth, r * Math.cos(a) - across * Math.sin(a), r * Math.sin(a) + across * Math.cos(a)];
    flatParts.push([slot, quadSlab([at(from, -wide / 2, angle), at(from, wide / 2, angle), at(to, narrow / 2, angle + sweep), at(to, -narrow / 2, angle + sweep)], [1, 0, 0], { thickness: 0.022 })]);
  };
  if (style === 'mag') {
    lathe('chrome', [[out - 0.06, rim * 0.72], [out - 0.06, rim * 0.2]]);
    for (let i = 0; i < 5; i++) spoke('hub', i * 2 * Math.PI / 5, rim * 0.16, rim * 0.95, rim * 0.34, rim * 0.2, 0.03);
    lathe('trim', [[out - 0.008, rim * 0.22], [out + 0.004, rim * 0.16], [out + 0.008, 0]]);
  } else if (style === 'turbine') {
    lathe('trim', [[out - 0.03, rim * 0.93], [out - 0.03, 0]]);
    for (let i = 0; i < 10; i++) spoke('hub', i * Math.PI / 5, rim * 0.26, rim * 0.93, rim * 0.1, rim * 0.2, 0.024, 0.22);
    lathe('chrome', [[out - 0.006, rim * 0.28], [out + 0.006, rim * 0.2], [out + 0.01, 0]]);
  } else if (style === 'wire') {
    for (let i = 0; i < 18; i++) {
      const a = i * Math.PI / 9, lean = i % 2 ? 0.3 : -0.3;
      flatParts.push(['chrome', strut([out - 0.05, rim * 0.14 * Math.cos(a), rim * 0.14 * Math.sin(a)], [out - 0.016, rim * 0.92 * Math.cos(a + lean), rim * 0.92 * Math.sin(a + lean)], 0.006, 4)]);
    }
    lathe('accent', [[out - 0.03, rim * 0.2], [out - 0.004, rim * 0.16], [out + 0.006, 0]]);
  } else {
    // A pressed steel wheel: a dished face, and a domed cap over its middle.
    const cap = style === 'whitewall' ? 0.58 : 0.46;
    lathe('hub', [[out - 0.012, rim * 0.93], [out - 0.04, rim * 0.82], [out - 0.022, rim * 0.62], [out - 0.016, rim * cap]]);
    lathe('chrome', [[out - 0.016, rim * cap], [out + 0.006, rim * cap * 0.8], [out + 0.016, rim * cap * 0.4], [out + 0.018, 0]], 60);
  }
  const center: P = [x, R, z], flip = side < 0;
  for (const [slot, mesh] of smoothParts) add(slot, placed(mesh, center, steer, flip), 'wheels');
  const matrix = mat4FromTRS({ translate: center, rotate: [0, steer, 0], scale: [flip ? -1 : 1, 1, 1] });
  for (const [slot, mesh] of flatParts) add(slot, applyMat4(mesh, matrix), 'wheels');
}
