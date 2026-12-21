// A sculpted car: a body of curved surfaces in place of flat faces, with the same sizes, choices and colours.
import { type Add, type Spec } from '../build.js';
import { buildBody } from './body.js';
import { buildCabin } from './cabin.js';
import { buildLoad } from './loads.js';
import { shapeOf } from './shape.js';
import { buildTrim } from './trim.js';
import { buildWheel } from './wheel.js';

export { type Smooth } from './surface.js';

/** A car of four wheels or more, about the origin: its front toward +z, its left toward +x, its wheels on the ground. */
export function buildSculpted(add: Add, spec: Spec): void {
  const shape = shapeOf(spec), b = spec.body;
  const body = buildBody(add, shape);
  const roofY = buildCabin(add, shape, body.floorY);
  buildTrim(add, shape, body, roofY);
  if (shape.truck) buildLoad(add, shape);
  for (const axle of shape.axles) {
    // A truck's back wheels are two side by side.
    const twin = shape.truck && !axle.steer ? 1.9 : 1, width = axle.width * twin;
    for (const side of [1, -1]) {
      buildWheel(add, spec, { radius: axle.r, width, side, x: side * (b.widthM / 2 - width / 2 + (b.wheelOutsetM ?? 0.03) - (twin > 1 ? 0.03 : 0)), z: axle.z, steer: axle.steer ? spec.steerDeg : 0 });
    }
  }
}
