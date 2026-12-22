// A sculpted car: a body of curved surfaces in place of flat faces, with the same sizes, choices and colours.
// It is an assembly. The body says where each wheel goes and how large it may be, where a load sits on the frame and
// where something stands on the roof; the wheel, the load and what is on the roof are each built by a part of
// their own, which knows nothing of the car but the place it was given.
import { type P } from '@constructive-3d/kit';

import { buildCargo, type CargoKind } from '../../cargo/build.js';
import { fittedWheel } from '../../wheels.js';
import { buildWheel, type WheelSpec } from '../../wheels/build.js';
import { type Add, type Spec } from '../build.js';
import { buildBody } from './body.js';
import { buildCabin } from './cabin.js';
import { buildChassis, type LoadMount } from './chassis.js';
import { shapeOf } from './shape.js';
import { type Paint, placed, shifted, type Smooth } from './surface.js';
import { type Beam, buildTrim, type LampMount } from './trim.js';

export { type Smooth } from './surface.js';

/** Where a wheel goes, in the frame the car is built in (x to its left, y up, z to its front): the middle of its outer tyre, and how large it is. */
export interface WheelMount { center: P; radius: number; width: number; side: number; steer: number; twin: boolean; front: boolean }
/** Where the parts of a car that are made by other parts go. */
export interface Mounts { wheels: WheelMount[]; lamps: LampMount[]; load?: LoadMount; beams?: Beam[] }

/** The body a truck's `load` asks for. */
const cargoOf: Readonly<Record<string, CargoKind>> = { ladder: 'fire', tank: 'tank', box: 'box', flatbed: 'flatbed', tipper: 'tipper', camper: 'camper', utility: 'utility' };

/** How far a tyre is pressed flat under the weight of a car, as a wheel's `squash`: about a centimetre on a car's wheel, with its walls bowed out over the flat. */
const LOADED = 0.7;
/** The kind of wheel a car's `wheels` asks for. */
const wheelKindOf: Readonly<Record<string, string>> = { mag: 'five-spoke' };
const hash = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7 + 0.5) * 43758.5453; return v - Math.floor(v); };

/**
 * A car of four wheels or more, about the origin: its front toward +z, its left toward +x, its wheels on the ground.
 * `without` names the parts another node supplies, which are then left out: their places are given back all the same.
 */
export function buildSculpted(add: Add, spec: Spec, without: readonly string[] = []): Mounts {
  const shape = shapeOf(spec), b = spec.body, detail = spec.detail ?? 2;
  const sloped = !!(b.sculpt?.wedge) && !shape.truck && !shape.coach;
  const as = (group: string): Paint => (slot, solid, part) => {
    if (sloped) for (let i = 0; i < solid.positions.length; i += 3) solid.positions[i + 1] = shape.warp([solid.positions[i], solid.positions[i + 1], solid.positions[i + 2]])[1];
    add(slot, solid, part ?? group);
  };
  const body = buildBody(as('body'), shape);
  const roofY = buildCabin(as('cabin'), shape, body.floorY);
  const trim = buildTrim(as('trim'), shape, body, roofY, without), lamps = trim.lamps.map(lamp => ({ ...lamp, center: shape.warp(lamp.center) })), beams = trim.beams.map(beam => ({ ...beam, at: shape.warp(beam.at) }));
  // A truck has a chassis behind its cab, and on it whatever it carries: a part of its own, given only the room there is.
  let load: LoadMount | undefined;
  if (shape.truck) {
    load = buildChassis(as('chassis'), shape);
    const { center, length, width, height, over } = load;
    if (!without.includes('load')) buildCargo((slot, solid) => add(slot, shifted(solid, center), 'load'), { kind: cargoOf[spec.load ?? 'box'] ?? 'box', length, width, height, over, stripe: spec.livery === 'side-band', detail });
  }
  const wheels: WheelMount[] = [];
  for (const axle of shape.axles) {
    // A truck's back wheels are two side by side.
    const twin = (shape.truck || shape.coach) && !axle.steer;
    // A tyre's outer wall stands just inside the body over it, unless a track is asked for: never outside the fender.
    const fender = shape.wallX(axle.z, Math.min(axle.r * 2 + 0.04, shape.shoulder(axle.z) - 0.03));
    const outer = b.wheelOutsetM === undefined ? Math.min(b.widthM / 2 + 0.03, fender - 0.012) : b.widthM / 2 + b.wheelOutsetM;
    // Steered, each front wheel is turned to roll about the one point the car turns round: on the line of the back
    // axles, the wheelbase over the tangent of the steering angle from the middle of the car. The inner wheel turns more.
    const steerOf = (x: number): number => {
      const angle = spec.steerDeg * Math.PI / 180;
      if (!axle.steer || Math.abs(angle) < 1e-4) return axle.steer ? spec.steerDeg : 0;
      const back = shape.axles.filter(one => !one.steer), backZ = back.reduce((sum, one) => sum + one.z, 0) / Math.max(1, back.length);
      return Math.atan((axle.z - backZ) / ((axle.z - backZ) / Math.tan(angle) - x)) * 180 / Math.PI;
    };
    for (const side of [1, -1]) {
      wheels.push({ center: [side * (outer - axle.width / 2 - (twin ? 0.02 : 0)), axle.r, axle.z], radius: axle.r, width: axle.width, side, steer: steerOf(side * (outer - axle.width / 2)), twin, front: axle.steer });
    }
  }
  if (!without.includes('wheel')) {
    wheels.forEach((mount, i) => {
      // The back wheels may be of another kind than the front.
      const kind = !mount.front && spec.rearWheels && spec.rearWheels !== 'same' ? spec.rearWheels : spec.wheels;
      const fitted: WheelSpec = { ...fittedWheel(wheelKindOf[kind] ?? kind, mount.radius, mount.width, b.rimRadiusM ?? 0, detail), roll: Math.floor(hash(spec.wheelSeed ?? 0, i) * 360) + ((spec.rollDeg ?? 0) + (spec.rollMore?.[(mount.front ? 0 : 2) + (mount.side < 0 ? 1 : 0)] ?? 0)) * (mount.side < 0 ? -1 : 1), mark: !!spec.wheelMark, squash: LOADED };
      // The outer of two is dished in to its hub, where a single wheel's hub stands out.
      const made: WheelSpec = mount.twin ? { ...fitted, twin: true, offset: -0.22 * mount.radius, dish: 0.03 * mount.radius, cap: Math.max(fitted.cap, 0.3) } : fitted;
      buildWheel((slot, solid, part) => add(slot, placed(solid as Smooth, mount.center, mount.steer, mount.side < 0), `wheel ${part} ${mount.side}`), made);
    });
  }
  return { wheels, lamps, load, beams };
}
