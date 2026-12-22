import { type Made, type PartKinds, type Props, type Solid } from '@constructive-3d/kit';

import { baked } from './bake.js';
import { placed, type Smooth } from './cars/sculpt/surface.js';
import { setUp } from './set-up.js';
import { buildWheel, type WheelSpec } from './wheels/build.js';

/** What a wheel is asked for by name. The first of each is what it has unless its kind or the scene says otherwise. */
export const wheelChoices = {
  face: ['spokes', 'disc', 'cover', 'wire'],
  metal: ['alloy', 'chrome', 'painted', 'black'],
  tread: ['road', 'rib', 'block', 'slick'],
  brake: ['disc', 'drilled', 'drum', 'none'],
  detail: ['high', 'fine', 'medium', 'low'],
} as const;

/** The sizes of a wheel: to its tread, across its tyre, the radius of its rim, and what else differs. */
const sized = (radius: number, width: number, rim: number, more: Record<string, number> = {}): Record<string, number> => ({
  radius, width, rim, dish: 0.02, offset: 0.012, sidewall: 0.4, spokes: 5, twist: 0, fork: 14, spokeWidth: 0.3, branching: 0, holes: 0, cap: 0.16, bolts: 5, boltCircle: 0.057,
  treadDepth: 0.008, whitewall: 0, rotor: 0.8, twin: 0, wear: 0, roll: 0, explode: 0, squash: 0.4, mark: 0, ...more,
});

/** The wheels `wheel` knows by name. Each is its numbers, its choices and its colours: change any of them and it is another wheel. */
export const wheelKinds: PartKinds = {
  'five-spoke': { about: 'A cast alloy wheel of five broad spokes, a brake disc and its caliper behind them.', numbers: sized(0.33, 0.225, 0.216) },
  'split-spoke': {
    about: 'An alloy wheel whose five spokes each part in two on the way to the rim.', words: { spoke: 'F[+F][-F]' },
    numbers: sized(0.34, 0.235, 0.235, { spokeWidth: 0.19, fork: 12, sidewall: 0.25, cap: 0.14 }), choices: { brake: 'drilled' }, colors: { rimColor: '#8f9398' },
  },
  mesh: {
    about: 'A racing wheel: a lattice of thin spokes that cross, set deep behind a polished lip.', words: { spoke: '[+FF][-FF]' },
    numbers: sized(0.33, 0.245, 0.222, { spokes: 16, spokeWidth: 0.06, fork: 33, dish: 0.05, offset: -0.006, sidewall: 0.25, cap: 0.2, bolts: 0 }), choices: { brake: 'drilled' },
    colors: { rimColor: '#b99a45', hubColor: '#b99a45' },
  },
  turbine: {
    about: 'An alloy wheel of ten narrow blades that lean the way it turns.', numbers: sized(0.33, 0.225, 0.224, { spokes: 10, spokeWidth: 0.11, twist: 24, sidewall: 0.3, cap: 0.2 }), colors: { rimColor: '#2c2d31' },
  },
  steel: {
    about: 'A pressed steel wheel, painted: a dished disc with holes round it, and a small plated cap over its nuts.',
    numbers: sized(0.32, 0.2, 0.19, { holes: 10, cap: 0.3, sidewall: 0.6, dish: 0.012, offset: 0.02 }), choices: { face: 'disc', metal: 'painted', brake: 'drum' }, colors: { rimColor: '#2b2e33' },
  },
  hubcap: {
    about: 'A plated cover over the whole wheel, as cars of the nineteen-sixties had: rings pressed into it and a dome in its middle.',
    numbers: sized(0.33, 0.2, 0.19, { sidewall: 0.7, whitewall: 0.16, dish: 0.012, offset: 0.012, cap: 0 }), choices: { face: 'cover', metal: 'chrome', tread: 'rib', brake: 'none' },
  },
  whitewall: {
    about: 'A wide white band on a tall tyre, a wheel painted the colour of the car, and a plated dome over its middle.',
    numbers: sized(0.34, 0.19, 0.19, { sidewall: 0.85, whitewall: 0.55, cap: 0.56, dish: 0.012, offset: 0.016 }), choices: { face: 'disc', metal: 'painted', tread: 'rib', brake: 'none' }, colors: { rimColor: '#a9c7c2' },
  },
  wire: {
    about: 'A wire wheel: forty-eight plated spokes laced across each other from the hub to the rim, held on by one nut with two ears.',
    numbers: sized(0.33, 0.185, 0.2, { spokes: 48, sidewall: 0.7, dish: 0.014, offset: 0.03, whitewall: 0.12, bolts: 0 }), choices: { face: 'wire', metal: 'chrome', tread: 'rib', brake: 'drum' },
  },
  'off-road': {
    about: 'A wheel for rough ground: a tall tyre with deep blocks of tread that wrap its shoulders, on a small black steel wheel.',
    numbers: sized(0.41, 0.29, 0.215, { holes: 8, cap: 0.24, sidewall: 0.75, treadDepth: 0.017, dish: 0.04, offset: 0.01, bolts: 6, boltCircle: 0.07 }),
    choices: { face: 'disc', metal: 'black', tread: 'block', brake: 'disc' },
  },
  truck: {
    about: 'A heavy truck\'s front wheel: a steel disc whose hub stands out, ten nuts round it, and hand holes.',
    numbers: sized(0.5, 0.28, 0.29, { holes: 8, cap: 0.3, sidewall: 0.5, treadDepth: 0.012, dish: 0.02, offset: 0.07, bolts: 10, boltCircle: 0.135 }),
    choices: { face: 'disc', metal: 'painted', tread: 'rib', brake: 'drum' }, colors: { rimColor: '#d9d9d6' },
  },
  dual: {
    about: 'A heavy truck\'s back wheels: two side by side, the outer one dished deep to its hub.',
    numbers: sized(0.5, 0.28, 0.29, { holes: 8, cap: 0.34, sidewall: 0.5, treadDepth: 0.012, dish: 0.015, offset: -0.12, bolts: 10, boltCircle: 0.135, twin: 1 }),
    choices: { face: 'disc', metal: 'painted', tread: 'rib', brake: 'drum' }, colors: { rimColor: '#d9d9d6' },
  },
};
export const wheelColors = {
  tyreColor: '#2b2b2d', rimColor: '#b4b8bd', hubColor: '#26282c', chromeColor: '#a9adb2', whitewallColor: '#e4dfd0', caliperColor: '#b3261e', rotorColor: '#84878c', trimColor: '#232428', shadowColor: '#121214',
};

/** The colour slot a wheel's face is painted in, by what it is made of. */
const metals: Readonly<Record<string, string>> = { alloy: 'alloy', chrome: 'chrome', painted: 'rim', black: 'trim' };
const details: Readonly<Record<string, number>> = { low: 0, medium: 1, high: 2, fine: 3 };

/**
 * A wheel of a kind fitted to a car: the kind's own proportions at the car's size. `rim`, more than 0, is the radius
 * of its rim; otherwise the kind's rim is scaled with the wheel.
 */
export function fittedWheel(kind: string, radius: number, width: number, rim = 0, detail = 2): WheelSpec {
  const own = wheelKinds[kind], n = own.numbers, k = radius / n.radius, choice = { face: 'spokes', metal: 'alloy', tread: 'road', brake: 'disc', ...own.choices };
  return {
    radius, width, rim: rim > 0 ? rim : n.rim * k, dish: n.dish * k, offset: n.offset * k, sidewall: n.sidewall, face: choice.face as WheelSpec['face'], metal: metals[choice.metal], spokes: n.spokes, twist: n.twist, fork: n.fork,
    spokeWidth: n.spokeWidth, spoke: own.words?.spoke ?? 'F', rule: own.words?.rule ?? 'F', branching: n.branching, holes: n.holes, cap: n.cap, bolts: n.bolts, boltCircle: n.boltCircle * k, tread: choice.tread as WheelSpec['tread'],
    treadDepth: n.treadDepth, whitewall: n.whitewall, brake: choice.brake as WheelSpec['brake'], rotor: n.rotor, twin: n.twin >= 0.5, wear: 0, roll: 0, squash: n.squash, detail,
  };
}

/** What each part of a wheel is made of, as the numbers a mesh carries in `finishes`. */
export const wheelFinishOf: Readonly<Record<string, number>> = { chrome: 1, tire: 4, shadow: 4, trim: 5, rim: 6, hub: 6, caliper: 6, alloy: 7, rotor: 8 };

/** `wheel`: a wheel of a kind, standing on the ground about the origin, its outer face toward +z. */
export function wheelParts(props: Props, node: string): { geometry: Made } {
  const { read, tone, pick, word, invalid } = setUp(props, node, wheelKinds, wheelColors);
  const radius = read('radius', 0.1, 1.5), rim = read('rim', 0.05, 1.4);
  if (rim > radius - 0.03) return invalid('rim must be at least 0.03 less than radius');
  const spoke = word('spoke', 'F'), rule = word('rule', 'F');
  for (const [name, text] of [['spoke', spoke], ['rule', rule]]) if (!/^[F+\-[\]]*$/.test(text)) return invalid(`${name} must be written in F, +, -, [ and ]`);
  const spec: WheelSpec = {
    radius, rim, width: read('width', 0.05, 1), dish: read('dish', 0, 0.3), offset: read('offset', -0.3, 0.3), sidewall: read('sidewall', 0, 1), face: pick('face', wheelChoices.face), metal: metals[pick('metal', wheelChoices.metal)],
    spokes: read('spokes', 1, 96), twist: read('twist', -60, 60), fork: read('fork', 0, 80), spokeWidth: read('spokeWidth', 0.02, 0.6), spoke, rule, branching: Math.round(read('branching', 0, 3)), holes: read('holes', 0, 24),
    cap: read('cap', 0, 0.9), bolts: Math.round(read('bolts', 0, 12)), boltCircle: read('boltCircle', 0.02, 0.6), tread: pick('tread', wheelChoices.tread), treadDepth: read('treadDepth', 0, 0.04), whitewall: read('whitewall', 0, 1),
    brake: pick('brake', wheelChoices.brake), rotor: read('rotor', 0.3, 0.92), twin: read('twin', 0, 1) >= 0.5, wear: read('wear', 0, 1), roll: read('roll', -1e6, 1e6), squash: read('squash', 0, 1), mark: read('mark', 0, 1) >= 0.5, detail: details[pick('detail', wheelChoices.detail)],
  };
  const solids: [string, Solid][] = [];
  // Built with its face toward the car's left: turned here to look at +z.
  // Taken apart, its pieces stand along the axle in the order they go together: the brake behind, then the tyre, the rim, the face and the hub's nuts and cap.
  const apart = read('explode', 0, 1) * radius * 1.5, along: Readonly<Record<string, number>> = { twin: -2.1, caliper: -1.45, brake: -0.85, tire: 0, rim: 0.75, face: 1.5, hub: 2.2 };
  buildWheel((slot, solid, group = 'rim') => { if (solid.indices.length) solids.push([slot, placed(solid as Smooth, [-apart * (along[group] ?? 0), 0, 0], 0, true)]); }, spec);
  const tyre = tone('tyreColor'), worn = 0.25 * spec.wear, rimColor = tone('rimColor');
  return {
    geometry: baked(solids, {
      paint: rimColor, tire: [tyre[0] + worn * 0.1, tyre[1] + worn * 0.1, tyre[2] + worn * 0.1], whitewall: tone('whitewallColor'), alloy: rimColor, rim: rimColor, chrome: tone('chromeColor'), hub: tone('hubColor'), trim: tone('trimColor'),
      shadow: tone('shadowColor'), rotor: tone('rotorColor'), caliper: tone('caliperColor'), mark: [0.95, 0.82, 0.12],
    }, '', undefined, wheelFinishOf).geometry,
  };
}
