// How the solids of a vehicle become a mesh of the scene, and what each part of one is made of.
import { type Made, made, Mesh, type Rgb, type Solid, type Vec3 } from '@constructive-3d/kit';

import { type Smooth } from './cars/sculpt/surface.js';

/**
 * What the parts of a vehicle are made of, where it is not paint, as the numbers a mesh carries in `finishes`, one
 * for each corner: 1 plated metal, 2 the lens of a lamp, 3 a coloured lens, 4 rubber, 5 moulded plastic, 6 paint
 * whatever its colour (a clear coat even on black), 7 a cast and machined alloy, 8 cast iron, 9 paint with flakes of
 * metal in it, 10 paint under a deep polished coat, 11 paint with no shine. A renderer that draws paint with a clear coat draws these as what they are; any other ignores them.
 */
export const finishOf: Readonly<Record<string, number>> = { chrome: 1, light: 2, tail: 3, signal: 3, beaconLeft: 3, beaconRight: 3, tire: 4 };

/** A sculpted car says more: what is inside it, and under it, is dull. */
export const sculptedFinishOf: Readonly<Record<string, number>> = {
  ...finishOf, interior: 4, shadow: 4, seat: 4, seatLight: 4, trim: 5, paint: 6, paintShade: 6, accent: 6, rim: 6, hub: 6, caliper: 6, vinyl: 5, alloy: 7, rotor: 8, frame: 5, seal: 4, gloss: 6, tailDark: 6,
};

/**
 * The solids of a vehicle as meshes of the scene. They are drawn with their front toward +z and their left toward
 * +x: turned here to face +x, wheels on the ground. `apart` is the colour that is given as a mesh of its own.
 */
export function baked(solids: readonly (readonly [string, Solid])[], colors: Readonly<Record<string, Rgb>>, apart = '', aboard?: (mesh: Mesh, floor: number) => void, finish = finishOf, ground?: number): { geometry: Made; glass: Made } {
  // It stands on its lowest point, or on `ground` where that is said: a car whose wheels another node makes has none of its own to stand on.
  let floor = ground ?? Infinity;
  // Only corners that are part of a face count: a solid may carry some that are not.
  if (ground === undefined) for (const [, solid] of solids) for (const index of solid.indices) floor = Math.min(floor, solid.positions[index * 3 + 1]);
  const geometry = new Mesh(), glass = new Mesh(), finishes: number[] = [];
  for (const [slot, solid] of solids) {
    // The clear cover of a lamp is glass too, and goes with the windows where they are a mesh of their own.
    const into = slot === apart || (apart !== '' && (slot === 'cover' || slot === apart + 'Side')) ? glass : geometry, color = colors[slot] ?? colors.paint, first = geometry.positions.length / 3;
    const at = (index: number): Vec3 => [solid.positions[index * 3 + 2], solid.positions[index * 3 + 1] - floor, -solid.positions[index * 3]];
    // A curved surface comes with a normal at every corner, and keeps them.
    const curved = (solid as Smooth).normals;
    if (curved) {
      const base = into.positions.length / 3;
      for (let i = 0; i < solid.positions.length / 3; i++) {
        into.positions.push(...at(i));
        into.normals.push(curved[i * 3 + 2], curved[i * 3 + 1], -curved[i * 3]);
        into.colors.push(...color);
      }
      for (const index of solid.indices) into.indices.push(base + index);
    }
    for (let i = 0; i < (curved ? 0 : solid.indices.length); i += 3) {
      const a = at(solid.indices[i]), b = at(solid.indices[i + 1]), c = at(solid.indices[i + 2]);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      into.face([a, b, c], color, [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]);
    }
    for (let i = first; i < geometry.positions.length / 3; i++) finishes[i] = finish[slot] ?? 0;
    // Plated metal is never truly flat: a bumper is pressed to a curve and a hubcap is domed, and that is why chrome
    // shows the sky over the ground with the horizon between. So each face of it leans a little away from the
    // middle of its part, and what it mirrors sweeps across it.
    if (slot === 'chrome' && !curved && into === geometry && geometry.positions.length / 3 > first) {
      const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
      for (let i = first * 3; i < geometry.positions.length; i++) { low[i % 3] = Math.min(low[i % 3], geometry.positions[i]); high[i % 3] = Math.max(high[i % 3], geometry.positions[i]); }
      for (let i = first * 3; i < geometry.positions.length; i += 3) {
        const lean = [0, 1, 2].map(axis => high[axis] - low[axis] > 1e-6 ? (geometry.positions[i + axis] - (low[axis] + high[axis]) / 2) / (high[axis] - low[axis]) : 0);
        const bent = [0, 1, 2].map(axis => geometry.normals[i + axis] + 0.9 * lean[axis]), size = Math.hypot(bent[0], bent[1], bent[2]) || 1;
        for (let axis = 0; axis < 3; axis++) geometry.normals[i + axis] = bent[axis] / size;
      }
    }
  }
  aboard?.(geometry, floor);
  while (finishes.length < geometry.positions.length / 3) finishes.push(0);
  // What each corner is made of goes with the mesh, where any of it is not paint.
  return { geometry: finishes.some(Boolean) ? { ...made(geometry), finishes } as Made : made(geometry), glass: made(glass) };
}


/** The number each kind of paintwork is marked with. */
export const paintFinish: Readonly<Record<string, number>> = { solid: 6, metallic: 9, gloss: 10, matte: 11 };
