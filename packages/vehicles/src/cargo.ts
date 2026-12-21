import { type Made, type PartKinds, type Props, type Solid } from '@constructive-3d/kit';

import { baked } from './bake.js';
import { buildCargo, type CargoKind } from './cargo/build.js';
import { setUp } from './set-up.js';

export const cargoChoices = { livery: ['none', 'band'], detail: ['high', 'fine', 'medium', 'low'] } as const;
const sized = (length: number, width: number, height: number, over = 0): Record<string, number> => ({ length, width, height, over });

/** The bodies `cargoBody` knows by name: what a truck carries on its frame. */
export const cargoKinds: PartKinds = {
  box: { about: 'A box for goods: ribbed walls, a door at the back that rolls up, lamps at its top corners.', numbers: sized(4.3, 2.3, 2.25), colors: { color: '#eceae4' } },
  flatbed: { about: 'A flat deck of boards, a board at its head with a frame over it, and stakes in pockets along its sides.', numbers: sized(4.2, 2.2, 1), colors: { color: '#8a6a45' } },
  tipper: { about: 'A steel body that tips: ribbed sides, a gate hung from its top, a hood over the cab and the ram that lifts it.', numbers: sized(4.4, 2.5, 1.5, 0.4), colors: { color: '#e08a1e' } },
  tank: { about: 'A tank: a long barrel with dished ends on saddles, manholes and a walkway along its top, a ladder up its back and pipes to its valves.', numbers: sized(5.6, 2.5, 2.05), colors: { color: '#c8cdd2' } },
  utility: { about: 'A service body: lockers down each side with a door to each, an open well between them and a rack over it.', numbers: sized(3.4, 2.2, 1.9), colors: { color: '#e6e3da' } },
  fire: { about: 'A fire engine\'s body: lockers with doors that roll up, a pump with its dials and the mouths its hoses screw to, a bed of hose, and a ladder on a rack over them.', numbers: sized(4.4, 2.5, 1.7, 0.6), colors: { color: '#c21f1a' } },
  camper: { about: 'A house: a room that reaches over the cab, a door and windows in its sides, a vent and a cooler on its roof.', numbers: sized(3.9, 2.25, 2.1, 1.3), colors: { color: '#efece2', stripeColor: '#3e7a8c' } },
};
export const cargoColors = {
  color: '#eceae4', stripeColor: '#b3261e', trimColor: '#2b2e33', chromeColor: '#a9adb2', glassColor: '#1a232d', tailColor: '#a8261f', signalColor: '#d98628', beaconColor: '#2456c9', shadowColor: '#1d1d21',
};
const details: Readonly<Record<string, number>> = { low: 0, medium: 1, high: 2, fine: 3 };
export const cargoFinishOf: Readonly<Record<string, number>> = { chrome: 1, tail: 3, signal: 3, beaconLeft: 3, beaconRight: 3, shadow: 4, trim: 5, accent: 6, paint: 6 };

/** `cargoBody`: what a truck carries, of a kind, standing on the ground about its middle with its front toward +x. A `car` that is a truck sets it on its frame. */
export function cargoParts(props: Props, node: string): { geometry: Made } {
  const { kind, read, tone, pick } = setUp(props, node, cargoKinds, cargoColors);
  const solids: [string, Solid][] = [];
  buildCargo((slot, solid) => { if (solid.indices.length) solids.push([slot, solid]); }, {
    kind: kind as CargoKind, length: read('length', 1, 16), width: read('width', 1, 4), height: read('height', 0.5, 4.5), over: read('over', 0, 3), stripe: pick('livery', cargoChoices.livery) === 'band', detail: details[pick('detail', cargoChoices.detail)],
  });
  const tail = tone('tailColor');
  return {
    geometry: baked(solids, {
      paint: tone('stripeColor'), accent: tone('color'), trim: tone('trimColor'), chrome: tone('chromeColor'), glass: tone('glassColor'), tail: kind === 'box' || kind === 'camper' ? tone('stripeColor') : tail, signal: tone('signalColor'),
      shadow: tone('shadowColor'), beaconLeft: tail, beaconRight: tone('beaconColor'),
    }, '', undefined, cargoFinishOf, 0).geometry,
  };
}
