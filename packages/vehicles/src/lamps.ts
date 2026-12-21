import { type Made, type PartKinds, type Props, type Solid } from '@constructive-3d/kit';

import { baked } from './bake.js';
import { buildLamp, type LampKind } from './lamps/build.js';
import { setUp } from './set-up.js';

export const lampChoices = { detail: ['high', 'fine', 'medium', 'low'] } as const;
const sized = (width: number, height: number, depth: number): Record<string, number> => ({ width, height, depth });

/** The lamps `carLamp` knows by name. */
export const lampKinds: PartKinds = {
  round: { about: 'A round headlamp of the old kind: a plated rim, a mirrored bowl with the bulb at its middle, and a domed glass over it.', numbers: sized(0.19, 0.19, 0.09) },
  rectangular: { about: 'A square-shouldered headlamp in a plated frame: a pressed reflector and a flat glass.', numbers: sized(0.26, 0.15, 0.09) },
  projector: { about: 'A headlamp of a car of today: two projectors in a dark housing, a strip of light along its foot and an amber lamp at its outer end.', numbers: sized(0.46, 0.15, 0.1) },
  led: { about: 'A slim headlamp: a row of small lights over a thin amber line.', numbers: sized(0.5, 0.07, 0.07) },
  tail: { about: 'A tail lamp: a loop of red light and a block within it, an amber lamp to turn by and a white one to reverse by.', numbers: sized(0.36, 0.16, 0.06) },
  'tail-round': { about: 'A round tail lamp in a plated rim: red glass pressed in rings, the reversing light in its middle.', numbers: sized(0.14, 0.14, 0.05) },
  indicator: { about: 'A small amber lamp to turn by.', numbers: sized(0.12, 0.045, 0.02) },
};
export const lampColors = { lightColor: '#f0e9c4', tailColor: '#a8261f', signalColor: '#d98628', chromeColor: '#a9adb2', trimColor: '#2b2e33' };
const details: Readonly<Record<string, number>> = { low: 0, medium: 1, high: 2, fine: 3 };

/** What each part of a lamp is made of, as the numbers a mesh carries in `finishes`. */
export const lampFinishOf: Readonly<Record<string, number>> = { chrome: 1, light: 2, tail: 3, signal: 3, trim: 5, gloss: 6, tailDark: 6 };

/** `carLamp`: a lamp of a kind, standing on the ground about the origin, its face toward +x. `glass` is the clear cover over its front. */
export function lampParts(props: Props, node: string): { geometry: Made; glass: Made } {
  const { kind, read, tone, pick } = setUp(props, node, lampKinds, lampColors);
  const solids: [string, Solid][] = [];
  buildLamp((slot, solid) => { if (solid.indices.length) solids.push([slot, solid]); }, {
    kind: kind as LampKind, width: read('width', 0.03, 1.5), height: read('height', 0.02, 1), depth: read('depth', 0.01, 0.5), housing: true, cover: true, detail: details[pick('detail', lampChoices.detail)],
  });
  const tail = tone('tailColor');
  return baked(solids, {
    paint: tone('trimColor'), chrome: tone('chromeColor'), light: tone('lightColor'), tail, signal: tone('signalColor'), trim: tone('trimColor'), gloss: [0.012, 0.012, 0.014], tailDark: [tail[0] * 0.3, tail[1] * 0.3, tail[2] * 0.3],
    glass: [0.75, 0.8, 0.84],
  }, 'glass', undefined, lampFinishOf);
}
