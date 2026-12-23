import { DIPPED_CUT, measureGeometry } from '@constructive-3d/core';
import { chance, type Made, type PartKinds, type Places, type Props, shade, type Solid, type Vec3 } from '@constructive-3d/kit';
import { hipHeight, personKinds, personMesh } from '@constructive-3d/people';

import { baked, finishOf, paintFinish, sculptedFinishOf } from './bake.js';
import { type Body, buildBike, buildCar, carAxles, type Spec } from './cars/build.js';
import { buildSculpted, type Mounts } from './cars/sculpt/index.js';
import { setUp } from './set-up.js';

/** What a car is asked for by name. The first of each is what a car has unless its kind or the scene says otherwise. */
export const carChoices = {
  body: ['car', 'open', 'fastback', 'cargo', 'coach'],
  windows: ['full', 'coupe', 'panel', 'row', 'one', 'three'],
  wheels: ['steel', 'wire', 'mag', 'whitewall', 'turbine', 'split-spoke', 'mesh', 'hubcap', 'off-road', 'truck'],
  livery: ['none', 'stripes', 'pinstripe', 'two-tone', 'checker', 'band', 'doors', 'rails'],
  top: ['none', 'sign', 'rack', 'vinyl', 'lightbar'],
  spoiler: ['none', 'ducktail', 'wing'],
  sensors: ['none', 'dome', 'pods', 'bar'],
  glass: ['tinted', 'clear'],
  shape: ['faceted', 'sculpted'],
  lamps: ['block', 'slim', 'round'],
  grille: ['bars', 'mesh', 'none'],
  bumper: ['body', 'chrome', 'guard'],
  paint: ['solid', 'metallic', 'gloss', 'matte'],
  load: ['none', 'box', 'flatbed', 'tipper', 'tank', 'ladder', 'camper', 'utility'],
  detail: ['high', 'fine', 'medium', 'low'],
  rearWheels: ['same', 'steel', 'wire', 'mag', 'whitewall', 'turbine', 'split-spoke', 'mesh', 'hubcap', 'off-road', 'truck'],
  lights: ['off', 'on'],
  brake: ['off', 'on'],
  signal: ['none', 'left', 'right', 'both'],
} as const;
/** The wheel of the first cars that is nearest to each of the later ones: a car of flat faces has only the first five. */
const plainWheels: Readonly<Record<string, string>> = { 'split-spoke': 'mag', mesh: 'mag', hubcap: 'whitewall', 'off-road': 'steel', truck: 'steel' };
const details: Readonly<Record<string, number>> = { low: 0, medium: 1, high: 2, fine: 3 };
const liveries: Readonly<Record<string, string>> = { stripes: 'racing-stripes', band: 'side-band' };
const tops: Readonly<Record<string, string>> = { sign: 'taxi-sign' };
const rigs: Readonly<Record<string, string>> = { dome: 'lidar-dome', pods: 'corner-pods', bar: 'lidar-bar' };

/** The sizes of a body: its length, width and height, its wheels, the heights of its bonnet, belt and boot, where its cabin stands and how it narrows. */
const sized = (length: number, width: number, height: number, wheelbase: number, wheel: number, tyre: number, clearance: number, hood: number, belt: number, deck: number,
  [cabinBack, roofBack, roofFront, cabinFront]: number[], nose: number, tail: number, roof: number, more: Record<string, number> = {}): Record<string, number> => ({
  length, width, height, wheelbase, wheel, tyre, clearance, hood, belt, deck, cabinBack, roofBack, roofFront, cabinFront, nose, tail, roof,
  ride: 0, steer: 0, scoop: 0, rearWheel: 1, rim: 0, noseLength: 0, bed: 0, board: 0, people: 0, seed: 0,
  crown: 0.35, fall: 0.03, drop: 0.03, corner: 0.3, flare: 0.012, axles: 1, spare: 0, loadHeight: 0, wheelSeed: 0, explode: 0, dome: 0, bays: 0,
  screenRake: 0, backRake: 0, wedge: 0, shoulder: 0, bow: 0, track: 0, frontOverhang: 0, roll: 0, rollFrontLeft: 0, rollFrontRight: 0, rollBackLeft: 0, rollBackRight: 0, lean: 0, pitch: 0, mark: 0, braking: 0, indicating: 0, stopArm: 0, warning: 0, door: 0, steerLimit: 38, travel: 0.08, ...more,
});
const saloon = sized(4.7, 1.82, 1.42, 2.75, 0.33, 0.23, 0.2, 0.92, 0.98, 0.96, [0.2, 0.31, 0.6, 0.71], 0.9, 0.92, 0.8);
const fastback = sized(4.75, 1.93, 1.66, 2.9, 0.43, 0.29, 0.27, 1, 0.95, 1.12, [0.025, 0.203, 0.59, 0.81], 0.93, 0.96, 0.84, { rim: 0.2794 });
const fastbackColors = { trimColor: '#191a1c', vinylColor: '#22252d', hubColor: '#626268', tailColor: '#ed4034', lightColor: '#fff8e6' };

/** The vehicles `car` knows by name. Each is its numbers, its choices and its colours: change any of them and it is another car. */
export const carKinds: PartKinds = {
  sedan: { about: 'A saloon car of four doors: a bonnet, a cabin and a boot, chrome bumpers and a grille between its lamps.', numbers: saloon },
  taxi: {
    about: 'A saloon car in a cab\'s yellow, a band of checkers along each side and a lit sign on its roof.', numbers: saloon, choices: { livery: 'checker', top: 'sign' },
    colors: { color: '#e3ad1f', bandColor: '#1f1f22', trimColor: '#2a2a2e', hubColor: '#8f9398', whitewallColor: '#e4dfd0', interiorColor: '#3a3a3e', signColor: '#f4ecd0' },
  },
  hatchback: {
    about: 'A small car with a short bonnet, its roof carried to an upright back.', choices: { wheels: 'mag' }, colors: { color: '#b9bcc0' },
    numbers: sized(4.16, 1.78, 1.59, 2.6, 0.32, 0.23, 0.19, 0.89, 1.01, 1.02, [0.055, 0.18, 0.64, 0.79], 0.9, 0.94, 0.8),
  },
  suv: {
    about: 'A tall car on large wheels, with a rack on its roof.', choices: { wheels: 'mag', top: 'rack' }, colors: { color: '#2d473a', interiorColor: '#3a3a3e' },
    numbers: sized(4.75, 1.9, 1.72, 2.85, 0.37, 0.25, 0.24, 1.04, 1.1, 1.1, [0.03, 0.09, 0.62, 0.75], 0.92, 0.96, 0.84),
  },
  crossover: {
    about: 'An electric car: a tall body on large wheels whose roof falls away to the tail, with a thin line of light for lamps.', numbers: fastback,
    choices: { body: 'fastback', wheels: 'mag' }, colors: { color: '#7d8a94', ...fastbackColors },
  },
  robotaxi: {
    about: 'An electric car that drives itself: a dome on its roof that turns to see, and smaller eyes at its nose, tail and sides.', numbers: fastback,
    choices: { body: 'fastback', wheels: 'mag', top: 'vinyl', sensors: 'dome' }, colors: { color: '#efe6d6', bandColor: '#35d1b5', sensorColor: '#252932', lensColor: '#344d64', seatColor: '#805083', ...fastbackColors },
  },
  shuttle: {
    about: 'A small car that drives itself and has no front or back to speak of: a glass box in two colours, a pod at each corner of its roof to see with.',
    choices: { livery: 'two-tone', sensors: 'pods' }, colors: { color: '#75cfc2', bandColor: '#324855', sensorColor: '#2a3e47', lensColor: '#b1f1df' },
    numbers: sized(3.63, 1.91, 1.94, 2.52, 0.31, 0.24, 0.18, 0.99, 1.01, 0.99, [0.025, 0.1, 0.9, 0.975], 0.93, 0.93, 0.94),
  },
  convertible: {
    about: 'A long open car: two seats and a wheel in a tub, behind a windscreen in a chrome frame.', choices: { body: 'open', wheels: 'mag' },
    numbers: sized(5.25, 1.98, 1.43, 3.03, 0.32, 0.23, 0.18, 0.87, 0.92, 0.94, [0.28, 0.36, 0.59, 0.67], 0.94, 0.97, 0.88),
    colors: { color: '#438cbb', bandColor: '#739cb1', trimColor: '#2a3036', chromeColor: '#b4bbbe', tailColor: '#bc2f25', interiorColor: '#a2a5a0' },
  },
  lowrider: {
    about: 'A long low saloon near the road on wire wheels with white walls, pinstriped, its roof covered.', choices: { wheels: 'wire', livery: 'pinstripe', top: 'vinyl' },
    numbers: sized(5.45, 1.98, 1.3, 3.02, 0.3, 0.2, 0.11, 0.84, 0.88, 0.86, [0.27, 0.35, 0.56, 0.64], 0.96, 0.97, 0.8, { ride: -0.03, steerLimit: 34, travel: 0.05 }),
    colors: {
      color: '#7a2a8c', bandColor: '#d9a441', trimColor: '#2a2530', chromeColor: '#b9bcc0', tyreColor: '#18181b', hubColor: '#c9c4b4', whitewallColor: '#e8e2d2', lightColor: '#f2e8b8',
      tailColor: '#b3261e', signalColor: '#e08a24', plateColor: '#e6e1d3', interiorColor: '#c9b89a',
    },
  },
  muscle: {
    about: 'A two-door car with a long bonnet and a scoop on it, wide wheels behind, two stripes from nose to tail and a lip on its boot.',
    choices: { windows: 'coupe', wheels: 'mag', livery: 'stripes', spoiler: 'ducktail' },
    numbers: sized(4.85, 1.94, 1.31, 2.8, 0.35, 0.28, 0.19, 0.88, 0.95, 0.99, [0.13, 0.3, 0.5, 0.61], 0.93, 0.95, 0.78, { rearWheel: 1.07, scoop: 1, steerLimit: 36, travel: 0.06 }),
    colors: { color: '#c2481f', bandColor: '#1e1d1f', trimColor: '#222225', chromeColor: '#b4b7bb', tyreColor: '#161618', hubColor: '#8d9197', lightColor: '#f3ecc8', tailColor: '#b0241c', signalColor: '#dc8a2a', interiorColor: '#2a2a2d' },
  },
  pickup: {
    about: 'A pickup truck: a cab, and an open bed behind it.', choices: { windows: 'one' }, colors: { color: '#8a2727', interiorColor: '#3a3a3e' },
    numbers: sized(5.4, 1.98, 1.8, 3.4, 0.38, 0.26, 0.26, 1.1, 1.16, 1.08, [0.4, 0.43, 0.6, 0.72], 0.94, 0.98, 0.86, { bed: 1, steerLimit: 38, travel: 0.11 }),
  },
  van: {
    about: 'A van: a short nose, glass for the driver, a box behind with a band along it and a rack on its roof.', choices: { windows: 'panel', livery: 'band', top: 'rack' },
    numbers: sized(4.95, 1.96, 2, 3, 0.35, 0.24, 0.26, 1.08, 1.18, 1.18, [0.012, 0.03, 0.74, 0.86], 0.93, 0.97, 0.9, { steerLimit: 40, travel: 0.09 }),
    colors: { color: '#d8d2c2', bandColor: '#2f6e6a', trimColor: '#33363b', chromeColor: '#9da1a6', hubColor: '#b9bbb8', interiorColor: '#55504a' },
  },
  'cargo-van': {
    about: 'A tall delivery van, one hull from its wrapped nose to its doors, its windows cut out of it.', choices: { body: 'cargo', livery: 'two-tone', top: 'rack' },
    numbers: sized(6.95, 2.05, 2.65, 4.32, 0.36, 0.24, 0.25, 1.2, 1.25, 1.25, [0.01, 0.025, 0.77, 0.88], 0.89, 0.98, 0.94, { steerLimit: 42, travel: 0.1 }),
  },
  bus: {
    about: 'A city bus: a long box with a row of windows and a band under them, flat in front.', choices: { windows: 'row', livery: 'band' }, colors: { color: '#d9d6cc', bandColor: '#b3382c', interiorColor: '#3d4a5c' },
    numbers: sized(12, 2.55, 3.05, 6.1, 0.48, 0.3, 0.3, 1.3, 1.38, 1.38, [0.004, 0.012, 0.965, 0.978], 0.97, 0.98, 0.95, { noseLength: 0.2, steerLimit: 52, travel: 0.11 }),
  },
  // The kinds below are sculpted: bodies of curved surfaces, with lamps, grilles and bumpers by choice.
  coupe: {
    about: 'A low two-door car: a long bonnet, a short cabin whose roof runs down to a high tail, slim lamps.', choices: { shape: 'sculpted', windows: 'coupe', wheels: 'mag', lamps: 'slim', grille: 'mesh' },
    numbers: sized(4.55, 1.86, 1.31, 2.66, 0.34, 0.25, 0.14, 0.8, 0.88, 0.92, [0.1, 0.3, 0.5, 0.65], 0.9, 0.9, 0.78, { crown: 0.5, corner: 0.38, fall: 0.07, steerLimit: 36, travel: 0.06 }), colors: { color: '#8e1b22', interiorColor: '#2a2a2d' },
  },
  sports: {
    about: 'A sports car with its engine behind the seats: very low and wide, a wedge of a nose, a wing on its tail.', choices: { shape: 'sculpted', windows: 'one', wheels: 'turbine', lamps: 'slim', grille: 'none', spoiler: 'wing' },
    numbers: sized(4.5, 1.98, 1.15, 2.65, 0.35, 0.3, 0.11, 0.68, 0.78, 0.88, [0.22, 0.38, 0.55, 0.74], 0.86, 0.94, 0.74, { crown: 0.55, corner: 0.42, fall: 0.1, rearWheel: 1.06, flare: 0.03, steerLimit: 34, travel: 0.04 }),
    colors: { color: '#e2b714', trimColor: '#1c1d20', hubColor: '#2c2d31', interiorColor: '#232326' },
  },
  roadster: {
    about: 'A small open two-seater of the old kind: round lamps in plated rims, plated bumpers, wire wheels.', choices: { shape: 'sculpted', body: 'open', wheels: 'wire', lamps: 'round', bumper: 'chrome' },
    numbers: sized(4, 1.62, 1.22, 2.32, 0.31, 0.19, 0.14, 0.76, 0.82, 0.8, [0.3, 0.38, 0.6, 0.68], 0.86, 0.84, 0.86, { crown: 0.7, corner: 0.34, drop: 0.1, flare: 0.02, steerLimit: 36, travel: 0.04 }),
    colors: { color: '#1f5a3a', bandColor: '#c9ccd0', interiorColor: '#8a5a3a', seatColor: '#8a5a3a' },
  },
  wagon: {
    about: 'An estate car: a saloon with its roof carried to the tail, three windows a side and rails on its roof.', choices: { shape: 'sculpted', windows: 'three', wheels: 'mag', top: 'rack' },
    numbers: sized(4.85, 1.84, 1.48, 2.82, 0.33, 0.23, 0.17, 0.9, 0.98, 1, [0.03, 0.1, 0.6, 0.72], 0.9, 0.94, 0.82), colors: { color: '#54606b' },
  },
  compact: {
    about: 'A small town car: a short nose, an upright back, room for four.', choices: { shape: 'sculpted', wheels: 'steel' },
    numbers: sized(3.95, 1.72, 1.49, 2.52, 0.3, 0.2, 0.15, 0.88, 0.98, 1, [0.04, 0.14, 0.62, 0.78], 0.9, 0.94, 0.82, { crown: 0.5, corner: 0.28, steerLimit: 40, travel: 0.08 }), colors: { color: '#c9452c' },
  },
  microcar: {
    about: 'A car for two, hardly longer than it is tall: a wheel at each corner, in two colours.', choices: { shape: 'sculpted', windows: 'one', wheels: 'mag', livery: 'two-tone', lamps: 'slim', grille: 'none' },
    numbers: sized(2.7, 1.6, 1.55, 1.8, 0.28, 0.18, 0.15, 0.94, 1, 1, [0.03, 0.1, 0.68, 0.9], 0.92, 0.95, 0.85, { crown: 0.6, corner: 0.22, steerLimit: 42, travel: 0.07 }), colors: { color: '#e9e6dc', bandColor: '#2f7f86' },
  },
  minivan: {
    about: 'A people carrier: one long volume from a short sloping nose to an upright tail, three windows a side.', choices: { shape: 'sculpted', windows: 'three', wheels: 'mag', lamps: 'slim' },
    numbers: sized(5.1, 1.98, 1.78, 3.05, 0.34, 0.23, 0.17, 1, 1.08, 1.1, [0.02, 0.07, 0.7, 0.9], 0.92, 0.96, 0.86, { crown: 0.4, steerLimit: 38, travel: 0.09 }), colors: { color: '#7a8b93' },
  },
  offroader: {
    about: 'A square four-wheel-drive: upright glass, high off the road on big wheels, guards for bumpers, a spare wheel on its back.',
    choices: { shape: 'sculpted', windows: 'three', wheels: 'steel', lamps: 'round', bumper: 'guard', top: 'rack' },
    numbers: sized(4.6, 1.88, 1.9, 2.75, 0.41, 0.27, 0.27, 1.16, 1.2, 1.2, [0.02, 0.04, 0.6, 0.66], 0.97, 0.98, 0.92, { crown: 0.06, corner: 0.12, flare: 0.05, spare: 1, steerLimit: 38, travel: 0.14 }), colors: { color: '#6b6f4e', hubColor: '#d7d3c4' },
  },
  limousine: {
    about: 'A saloon stretched to twice its cabin: a row of windows a side, plated bumpers, white walls.', choices: { shape: 'sculpted', windows: 'row', wheels: 'whitewall', bumper: 'chrome' },
    numbers: sized(7.2, 1.9, 1.47, 5.2, 0.34, 0.23, 0.17, 0.93, 1, 0.97, [0.14, 0.2, 0.74, 0.81], 0.9, 0.92, 0.82, { crown: 0.3, steerLimit: 40, travel: 0.08 }), colors: { color: '#17181b', interiorColor: '#3a3632' },
  },
  classic: {
    about: 'A round car of the nineteen-fifties: fenders that swell, a roof like an upturned bowl, a tail that falls away, plated bumpers and white walls.',
    choices: { shape: 'sculpted', windows: 'coupe', wheels: 'whitewall', lamps: 'round', bumper: 'chrome' },
    numbers: sized(4.3, 1.64, 1.55, 2.5, 0.33, 0.17, 0.2, 0.95, 1.02, 0.9, [0.12, 0.31, 0.6, 0.69], 0.76, 0.74, 0.8, { crown: 0.8, corner: 0.5, fall: 0.1, drop: 0.2, flare: 0.04 }),
    colors: { color: '#a9c7c2', hubColor: '#a9c7c2', interiorColor: '#d9d2c0' },
  },
  police: {
    about: 'A patrol car: a large saloon, its doors in a second colour, a bar of lights across its roof and a guard for a front bumper.', choices: { shape: 'sculpted', wheels: 'steel', livery: 'doors', top: 'lightbar', bumper: 'guard' },
    numbers: sized(5, 1.9, 1.47, 2.95, 0.35, 0.24, 0.17, 0.95, 1, 0.98, [0.18, 0.28, 0.6, 0.72], 0.9, 0.92, 0.82, { crown: 0.3 }), colors: { color: '#16181c', bandColor: '#f2f2ef', hubColor: '#2a2c30' },
  },
  rally: {
    about: 'A small hatchback made to race: wide arches, a scoop, stripes over it and a wing on its roof\'s edge.', choices: { shape: 'sculpted', wheels: 'mag', livery: 'stripes', spoiler: 'wing', grille: 'mesh' },
    numbers: sized(4.05, 1.8, 1.42, 2.55, 0.33, 0.24, 0.13, 0.86, 0.96, 1, [0.04, 0.16, 0.6, 0.76], 0.9, 0.94, 0.8, { crown: 0.4, flare: 0.045, scoop: 1 }), colors: { color: '#1d4f9c', bandColor: '#f2f2ef', hubColor: '#e8e8e6' },
  },
  'box-truck': {
    about: 'A delivery truck: a cab over its front wheels and a tall box on the frame behind it.', choices: { shape: 'sculpted', windows: 'one', wheels: 'truck', load: 'box', bumper: 'guard' },
    numbers: sized(7.2, 2.3, 2.5, 4.2, 0.42, 0.25, 0.32, 1.3, 1.38, 1.05, [0.76, 0.77, 0.93, 0.975], 0.97, 1, 0.92, { crown: 0.15, corner: 0.14, loadHeight: 3.3, steerLimit: 45, travel: 0.1 }), colors: { color: '#eceae4', bandColor: '#eceae4' },
  },
  flatbed: {
    about: 'A truck with a flat deck behind its cab, a board at its head and stakes along its sides.', choices: { shape: 'sculpted', windows: 'one', wheels: 'truck', load: 'flatbed', bumper: 'guard' },
    numbers: sized(6.6, 2.2, 2.35, 3.9, 0.4, 0.24, 0.3, 1.25, 1.34, 1, [0.74, 0.75, 0.92, 0.97], 0.97, 1, 0.92, { crown: 0.15, corner: 0.14, steerLimit: 45, travel: 0.1 }), colors: { color: '#2f5d8a', bandColor: '#8a6a45' },
  },
  tipper: {
    about: 'A dump truck: two axles behind, and a steel body that tips, with a hood over the cab.', choices: { shape: 'sculpted', windows: 'one', wheels: 'truck', load: 'tipper', bumper: 'guard' },
    numbers: sized(7.4, 2.5, 2.95, 4.3, 0.5, 0.3, 0.36, 1.55, 1.64, 1.25, [0.74, 0.75, 0.93, 0.975], 0.97, 1, 0.92, { crown: 0.12, corner: 0.14, axles: 2, loadHeight: 2.75, steerLimit: 42, travel: 0.11 }), colors: { color: '#e08a1e', bandColor: '#e08a1e' },
  },
  tanker: {
    about: 'A tank truck: two axles behind, and a long round tank with hatches along its top.', choices: { shape: 'sculpted', windows: 'one', wheels: 'truck', load: 'tank', bumper: 'guard' },
    numbers: sized(8.4, 2.5, 3, 5, 0.5, 0.3, 0.36, 1.55, 1.64, 1.25, [0.78, 0.79, 0.94, 0.98], 0.97, 1, 0.92, { crown: 0.12, corner: 0.14, axles: 2, loadHeight: 3.3, steerLimit: 42, travel: 0.11 }), colors: { color: '#b3261e', bandColor: '#c8cdd2' },
  },
  'fire-engine': {
    about: 'A fire engine: a long cab for its crew, lockers along each side, a ladder over the top and a bar of lights.', choices: { shape: 'sculpted', wheels: 'truck', load: 'ladder', bumper: 'chrome', top: 'lightbar' },
    numbers: sized(8, 2.5, 3, 4.6, 0.5, 0.3, 0.34, 1.5, 1.62, 1.2, [0.64, 0.65, 0.93, 0.975], 0.97, 1, 0.92, { crown: 0.12, corner: 0.14, loadHeight: 2.9, steerLimit: 42, travel: 0.1 }), colors: { color: '#c21f1a', bandColor: '#c21f1a', hubColor: '#d9d9d6' },
  },
  ambulance: {
    about: 'An ambulance: a van\'s cab, a box behind it with a stripe along it, and a bar of lights.', choices: { shape: 'sculpted', windows: 'one', wheels: 'steel', load: 'box', livery: 'band', top: 'lightbar' },
    numbers: sized(6, 2.2, 2.3, 3.6, 0.36, 0.24, 0.24, 1.15, 1.35, 0.9, [0.64, 0.65, 0.8, 0.91], 0.94, 1, 0.9, { crown: 0.3, corner: 0.22, fall: 0.12, loadHeight: 2.75, steerLimit: 42, travel: 0.09 }), colors: { color: '#f4f4f0', bandColor: '#f4f4f0' },
  },
  'school-bus': {
    about: 'A school bus: a bonnet in front of a tall body with a round roof, a bay of windows for every row of seats, a door of two leaves, black rails along it, lamps that warn at each top corner and an arm with a sign.',
    choices: { shape: 'sculpted', body: 'coach', windows: 'row', wheels: 'truck', livery: 'rails', lamps: 'round', bumper: 'guard' },
    numbers: sized(10.72, 2.44, 3.1, 6.65, 0.5, 0.28, 0.44, 1.6, 1.8, 1.8, [0.004, 0.02, 0.837, 0.849], 0.8, 0.99, 0.97, { crown: 0.1, corner: 0.16, fall: 0.2, dome: 0.26, bays: 10, flare: 0.02, steerLimit: 52, travel: 0.11 }),
    colors: { color: '#f2b21a', bandColor: '#1b1c1f', hubColor: '#1b1c1f', interiorColor: '#5a6a4a', seatColor: '#3f5a3c' },
  },
  camper: {
    about: 'A motor home: a van\'s cab with a house on the frame behind it, a room over the cab, a door and windows in its sides.', choices: { shape: 'sculpted', windows: 'one', wheels: 'steel', load: 'camper' },
    numbers: sized(6.6, 2.25, 2.4, 3.8, 0.36, 0.24, 0.25, 1.15, 1.4, 0.9, [0.64, 0.65, 0.8, 0.91], 0.94, 1, 0.9, { crown: 0.3, corner: 0.22, fall: 0.12, loadHeight: 3, steerLimit: 42, travel: 0.09 }), colors: { color: '#3e7a8c', bandColor: '#efece2' },
  },
  saloon: {
    about: 'A saloon of today: a steep windscreen, a long sloping back window over a short high tail, slim lamps and no chrome.',
    choices: { shape: 'sculpted', wheels: 'split-spoke', lamps: 'slim', grille: 'mesh' },
    numbers: sized(4.82, 1.86, 1.45, 2.86, 0.35, 0.22, 0.16, 0.93, 1.02, 1.07, [0.1, 0.33, 0.6, 0.8], 0.9, 0.93, 0.8, { crown: 0.5, corner: 0.36, fall: 0.07, drop: 0.01, wedge: 0.015, shoulder: 0.02, bow: 0.02, steerLimit: 38, travel: 0.08 }),
    colors: { color: '#3b4654', hubColor: '#7d8187' },
  },
  electric: {
    about: 'A small electric car: no grille, a short falling nose, a long cabin over a long wheelbase and a wheel at each corner.',
    choices: { shape: 'sculpted', windows: 'three', wheels: 'turbine', lamps: 'slim', grille: 'none' },
    numbers: sized(4.12, 1.79, 1.57, 2.72, 0.33, 0.21, 0.16, 0.9, 1.01, 1.05, [0.03, 0.13, 0.6, 0.85], 0.9, 0.95, 0.82, { crown: 0.6, corner: 0.38, fall: 0.09, shoulder: 0.02, steerLimit: 40, travel: 0.08 }),
    colors: { color: '#dfe3e6', hubColor: '#c9ccd0' },
  },
};
export const carColors = {
  color: '#6f8291', bandColor: '#3d4852', trimColor: '#2b2e33', chromeColor: '#a9adb2', glassColor: '#1a232d', clearColor: '#73869b', tyreColor: '#19191c', hubColor: '#9a9ea3', whitewallColor: '#d9d4c7',
  lightColor: '#f0e9c4', tailColor: '#a8261f', signalColor: '#d98628', plateColor: '#e3dfd2', interiorColor: '#4a4a4e', seatColor: '#5a5560', signColor: '#f0e3a0', shadowColor: '#1d1d21',
  vinylColor: '#e6dfcf', sensorColor: '#c7cfd1', lensColor: '#263741', boardColor: '#f0deb1', beaconColor: '#2456c9', caliperColor: '#8d2a22',
};
/** Paints that cars come in, for a street to share out among its cars. */
export const carPaints: readonly string[] = ['#b9bcc0', '#e6e6e3', '#1d1e21', '#676c73', '#2c4a78', '#8a2727', '#2d473a', '#c6bca3', '#4a5560', '#7d8a94'];


export const motorcycleChoices = { wheels: ['wire', 'steel', 'mag', 'whitewall', 'turbine'], livery: ['pinstripe', 'none'] } as const;
/** The motorcycles `motorcycle` knows by name. */
export const motorcycleKinds: PartKinds = {
  cruiser: {
    about: 'A cruiser: a raked fork, a tank and a low seat over the engine, chrome pipes along each side.',
    numbers: { wheelbase: 1.62, wheel: 0.32, tyre: 0.13, rake: 34, seat: 0.7, bars: 0.2, steer: 0 },
  },
  chopper: {
    about: 'A chopper: its fork far out in front, its seat near the road, its bars high.', colors: { color: '#1b1c1f', bandColor: '#b3261e' },
    numbers: { wheelbase: 1.85, wheel: 0.33, tyre: 0.12, rake: 44, seat: 0.62, bars: 0.38, steer: 0 },
  },
  standard: {
    about: 'An upright motorcycle: a steep fork, a short wheelbase, low bars.', choices: { wheels: 'mag', livery: 'none' }, colors: { color: '#a8261f' },
    numbers: { wheelbase: 1.45, wheel: 0.31, tyre: 0.12, rake: 26, seat: 0.78, bars: 0.1, steer: 0 },
  },
};
export const motorcycleColors = {
  color: '#1f4f8a', bandColor: '#d2a03a', trimColor: '#232428', chromeColor: '#b9bcc0', tyreColor: '#161618', hubColor: '#a6aaaf', whitewallColor: '#d9d4c7', lightColor: '#f3ecc8',
  tailColor: '#b0241c', plateColor: '#e3dfd2', seatColor: '#2b2622',
};

/** Who rides: the kinds of person that sit in a car, and how a driver holds the wheel. */
const riders = ['commuter', 'professional', 'tourist', 'shopper', 'courier', 'jogger'].filter(kind => Object.hasOwn(personKinds, kind));
const driving = { head: [0, 0, 0], shoulderL: [-52, 0, 4], shoulderR: [-52, 0, -4], elbowL: [-29, 0, 0], elbowR: [-29, 0, 0] };

/**
 * The seats of a car, the driver's first: each a side (1 is the left) and where it is along the car, as the
 * place a sitter's hips are, in the frame the car is built in (x to its left, y up, z to its front).
 */
function seats(body: Body, form: string, lift: number): Vec3[] {
  const { rearBase, rearTop, frontBase, frontTop } = body.cabin!, belt = body.beltM! + lift, open = form === 'open';
  const floor = Math.max(0.06, body.clearanceM + lift);
  const front = open ? rearBase + (frontBase - rearBase) * 0.45 + 0.045 / body.lengthM : frontTop - Math.min(0.09, (frontTop - rearTop) * 0.21);
  const rear = rearTop + Math.min(0.06, (frontTop - rearTop) * 0.2), y = open ? floor + (belt - floor) * 0.39 + 0.17 : belt - 0.24;
  // Behind a van's panels and over a pickup's bed there are no seats.
  const rows = open || form === 'cargo' || body.bed || body.windows === 'panel' || body.rearAxles !== undefined ? [front] : [front, rear];
  return rows.flatMap(row => [1, -1].map((side): Vec3 => [side * body.widthM * 0.225, y, (row - 0.5) * body.lengthM]));
}

/**
 * `car`: a vehicle of a kind, standing on the ground about the origin, its front toward +x. `glass` is its
 * windows when they are asked to be `clear`, for a scene to draw so that the seats show through.
 */
/** How strong a headlamp's beam is where it is strongest: the road eight metres on is lit by it about as a street lamp lights the pavement under it. */
const HEAD_BEAM = 520;
/**
 * A headlamp is dipped: a spot that shines through the pattern `dipped`, which a renderer that knows it draws as a
 * dipped beam is: nothing above a level line, strongest just under it, wide and soft to the sides, and less toward
 * the car, so that the road is lit evenly for the first ten metres and then by degrees less. `HEAD_CONE` is how wide
 * the spot is to its edge, in degrees. It is aimed down so that the pattern's level line is `HEAD_DROP` degrees below
 * level: the beam meets a level road, and climbs no wall higher than the lamp is. The two lamps' beams lie over each
 * other in the road ahead. A renderer that does not know the pattern draws a wide soft cone aimed at the road.
 */
/** A tail lamp's light: how wide it is to its edge, in degrees, and how strong, as a tail lamp and as a brake lamp. */
export const TAIL_CONE = 55, TAIL_GLOW = 0.8, BRAKE_GLOW = 10;
export const HEAD_CONE = 48, HEAD_DROP = 0.6, HEAD_DIP = Math.atan(DIPPED_CUT * Math.tan(HEAD_CONE * Math.PI / 180)) * 180 / Math.PI + HEAD_DROP;

export function carParts(props: Props, node: string, taken: Readonly<Record<string, unknown>> = {}): { geometry: unknown; glass: Made; wheelPlaces: Places; lampPlaces: Places; loadPlace: Places; headlights: Made; tailLights: Made; indicators: Made; beams: Places; contact: Made; brakeLights: Made; limits: Places } {
  const { read, tone, pick, invalid } = setUp(props, node, carKinds, carColors);
  const form = pick('body', carChoices.body), clear = pick('glass', carChoices.glass) === 'clear';
  // A bus is as long as its bays of seats and windows make it, where it is told how many: a bonnet, a door, the bays, and its back.
  const bays = Math.round(read('bays', 0, 24)), byBays = form === 'coach' && bays > 0;
  const bonnet = 1.62, length = byBays ? bonnet + 1.25 + bays * 0.74 + 0.45 : read('length', 1.5, 30), wheelbase = byBays ? length * 0.62 : read('wheelbase', 0.6, 20), wheel = read('wheel', 0.15, 1);
  if (wheelbase + 2 * wheel > length) return invalid('wheelbase and two wheels must fit in length');
  const cabin = { rearBase: read('cabinBack', 0, 0.9), rearTop: read('roofBack', 0, 0.95), frontTop: read('roofFront', 0.05, 1), frontBase: read('cabinFront', 0.1, 1) };
  // A rake is how far a glass leans from upright: given, it sets where the glass meets the body, under where it meets the roof.
  const screenRake = read('screenRake', 0, 80), backRake = read('backRake', 0, 85), glassM = Math.max(0.1, read('height', 0.8, 5) - read('belt', 0.3, 4));
  if (screenRake > 0) cabin.frontBase = Math.min(0.97, cabin.frontTop + glassM * Math.tan(screenRake * Math.PI / 180) / length);
  if (backRake > 0) cabin.rearBase = Math.max(0.01, cabin.rearTop - glassM * Math.tan(backRake * Math.PI / 180) / length);
  const trackM = read('track', 0, 3.6), frontOverhang = read('frontOverhang', 0, 6);
  if (frontOverhang > 0 && (frontOverhang < wheel || frontOverhang + wheelbase + wheel > length)) return invalid('frontOverhang must leave room for both wheels in length');
  if (!(cabin.rearBase <= cabin.rearTop && cabin.rearTop < cabin.frontTop && cabin.frontTop <= cabin.frontBase)) return invalid('cabinBack, roofBack, roofFront and cabinFront must rise in that order');
  const rim = read('rim', 0, 1), nose = read('noseLength', 0, 3), windows = pick('windows', carChoices.windows);
  const body: Body = {
    kind: 'car', lengthM: length, widthM: read('width', 1, 4), heightM: read('height', 0.8, 5), wheelbaseM: wheelbase, wheelRadiusM: wheel, wheelWidthM: read('tyre', 0.05, 0.8), clearanceM: read('clearance', 0.05, 1),
    hoodM: read('hood', 0.3, 4), beltM: read('belt', 0.3, 4), deckM: read('deck', 0.3, 4), noseTaper: read('nose', 0.5, 1), tailTaper: read('tail', 0.5, 1), roofInset: read('roof', 0.5, 1),
    rearWheelScale: read('rearWheel', 0.6, 1.6), ...(rim > 0 && { rimRadiusM: rim }), ...(nose > 0 && { noseM: nose }), bed: read('bed', 0, 1) >= 0.5,
    windows: form === 'open' ? 'open' : form === 'cargo' ? 'cargo' : windows,
    // A fastback's roof: where it starts, a point on its way up and where it meets the windscreen.
    cabin: form === 'fastback' ? { ...cabin, fastback: [[cabin.rearTop, 0.59, 0.88], [cabin.rearTop + (cabin.frontTop - cabin.rearTop) * 0.4574, 0.92, 0.99], [cabin.frontTop, 1, 1]] } : cabin,
    ...(form === 'fastback' && { fascia: 'ev-fastback' }),
    sculpt: {
      crown: read('crown', 0, 1), fall: read('fall', 0, 0.6), drop: read('drop', 0, 0.5), corner: read('corner', 0.03, 1.2), flare: read('flare', 0, 0.12), dome: read('dome', 0, 0.6),
      wedge: read('wedge', -0.08, 0.08), shoulder: read('shoulder', -0.05, 0.2), bow: read('bow', -0.03, 0.12),
    },
    ...(frontOverhang > 0 && { frontOverhangM: frontOverhang }),
    coach: form === 'coach',
  };
  // A track is the way between the middles of the two wheels of an axle: given, the wheels stand that far apart whatever the body's width.
  if (trackM > 0) body.wheelOutsetM = trackM / 2 - (body.widthM / 2 - body.wheelWidthM / 2);
  const sculpted = pick('shape', carChoices.shape) === 'sculpted', load = pick('load', carChoices.load);
  // What its paint is: a plain colour under a coat, one with flakes of metal in it, one polished deep, or one with no shine.
  const coat = paintFinish[pick('paint', carChoices.paint)];
  // A truck seats two, and has one axle behind or two.
  body.rearAxles = load !== 'none' && sculpted ? Math.round(read('axles', 1, 2)) : undefined;
  // The cabin of a bus told how many bays it has begins a bonnet's length from its nose.
  if (byBays) { const front = 1 - bonnet / length; if (!frontOverhang) body.frontOverhangM = 0.98; body.cabin = { rearBase: 0.004, rearTop: 0.02, frontTop: front - 0.012, frontBase: front }; }
  if (!(body.beltM < body.heightM)) return invalid('belt must be less than height');
  const livery = pick('livery', carChoices.livery), top = pick('top', carChoices.top), sensors = form === 'open' ? 'none' : pick('sensors', carChoices.sensors);
  const spec: Spec = {
    ...(props.realism === 'fine' && { round: 2 }),
    body, wheels: sculpted ? pick('wheels', carChoices.wheels) : plainWheels[pick('wheels', carChoices.wheels)] ?? pick('wheels', carChoices.wheels), livery: !sculpted && livery === 'rails' ? liveries.pinstripe ?? 'pinstripe' : liveries[livery] ?? livery, roof: tops[top] ?? top, spoiler: pick('spoiler', carChoices.spoiler), sensors: rigs[sensors] ?? sensors,
    hoodScoop: read('scoop', 0, 1) >= 0.5, rideHeightM: read('ride', -0.3, 0.6), steerDeg: 0, rollDeg: read('roll', -1e6, 1e6), rollMore: [read('rollFrontLeft', -1e6, 1e6), read('rollFrontRight', -1e6, 1e6), read('rollBackLeft', -1e6, 1e6), read('rollBackRight', -1e6, 1e6)], stopArm: read('stopArm', 0, 1), door: read('door', 0, 1), warning: read('warning', 0, 2), leanDeg: read('lean', -12, 12), pitchDeg: read('pitch', -8, 8), wheelMark: read('mark', 0, 1) >= 0.5, surfboard: read('board', 0, 1) >= 0.5,
    lamps: pick('lamps', carChoices.lamps), grille: pick('grille', carChoices.grille), bumper: pick('bumper', carChoices.bumper), load: sculpted ? load : 'none', loadHeightM: read('loadHeight', 0, 6),
    rearWheels: pick('rearWheels', carChoices.rearWheels),
    lit: { head: pick('lights', carChoices.lights) === 'on', brake: pick('brake', carChoices.brake) === 'on' || read('braking', 0, 1) >= 0.5, signal: read('indicating', -1, 1) >= 0.5 ? 'left' : read('indicating', -1, 1) <= -0.5 ? 'right' : pick('signal', carChoices.signal) },
    clear, spare: read('spare', 0, 1) >= 0.5, detail: details[pick('detail', carChoices.detail)], wheelSeed: read('wheelSeed', 0, 1e9),
  };
  // How far it can steer. `steerLimit` is the most its inner front wheel turns; the wheel on the outside of the turn
  // turns less, and `steer`, the angle at the middle of the axle, lies between them. A `steer` past that is held to it.
  const steerLimit = read('steerLimit', 10, 60), halfTrack = trackM > 0 ? trackM / 2 : body.widthM / 2 - body.wheelWidthM / 2;
  const [axleFront, axleBack] = carAxles(body), base = Math.max(0.3, axleFront - axleBack);
  const turnInner = base / Math.tan(steerLimit * Math.PI / 180), steerMost = Math.atan(base / (turnInner + halfTrack)) * 180 / Math.PI;
  spec.steerDeg = Math.max(-steerMost, Math.min(steerMost, read('steer', -60, 60)));
  // Behind tinted glass nothing shows: a closed car is drawn without its seats.
  const unseen = !clear && form !== 'open' ? ['interior', 'seat', 'seatLight', 'cabinLight'] : [];
  const count = Math.floor(read('people', 0, 4)), seed = read('seed', 0, 1e9);
  const solids: [string, Solid][] = [], groups: string[] = [];
  const collect = (slot: string, solid: Solid, part = ''): void => { if (solid.indices.length && !unseen.includes(slot)) { solids.push([slot, solid]); groups.push(part); } };
  // A sculpted car is an assembly: a part that another node is wired in to make is left out of what is built here.
  let mounts: Mounts = { wheels: [], lamps: [] };
  if (sculpted) mounts = buildSculpted(collect, spec, Object.keys(taken));
  else buildCar(collect, spec);
  // A car of flat faces has its lamps as faces of its body. With its lights on, or its brakes, they are lit faces
  // of their own as a sculpted car's are (the headlamps; the tail lamps, which are its brake lamps while it brakes),
  // and it has a beam where each lamp or pair of lamps is.
  if (!sculpted && (spec.lit.head || spec.lit.brake)) {
    const beams: NonNullable<Mounts['beams']> = [], found = new Map<string, { sum: [number, number, number]; n: number; end: number }>();
    solids.forEach(([slot, solid], i) => {
      const at: [number, number, number] = [0, 0, 0], corners = solid.positions.length / 3;
      let front = -Infinity, back = Infinity;
      for (let k = 0; k < solid.positions.length; k += 3) {
        at[0] += solid.positions[k] / corners; at[1] += solid.positions[k + 1] / corners; at[2] += solid.positions[k + 2] / corners;
        front = Math.max(front, solid.positions[k + 2]); back = Math.min(back, solid.positions[k + 2]);
      }
      const kind = slot === 'light' && spec.lit.head && at[2] > 0 ? 'head' : slot === 'tail' && at[2] < 0 ? spec.lit.brake ? 'brake' : 'tail' : '';
      if (!kind) return;
      solids[i] = [kind === 'head' ? 'litHead' : kind === 'brake' ? 'litBrake' : 'litTail', solid];
      // One beam for the lamps of each side (a lamp across the middle of the tail is of neither, and has none).
      if (Math.abs(at[0]) < 0.05) return;
      const key = kind + (at[0] > 0 ? ' left' : ' right'), one = found.get(key) ?? { sum: [0, 0, 0], n: 0, end: kind === 'head' ? front : back };
      one.sum[0] += at[0]; one.sum[1] += at[1]; one.n++; one.end = kind === 'head' ? Math.max(one.end, front) : Math.min(one.end, back);
      found.set(key, one);
    });
    for (const [key, { sum, n, end }] of found) {
      const kind = key.split(' ')[0] as 'head' | 'tail' | 'brake', way = kind === 'head' ? 1 : -1;
      beams.push({ at: [sum[0] / n, sum[1] / n, end + way * 0.3], kind, end: way });
    }
    mounts.beams = beams;
  }
  const apart = read('explode', 0, 1);
  // On its springs the body leans and tips about the axles; the wheels stay where they stand on the road.
  const lean = (spec.leanDeg ?? 0) * Math.PI / 180, tip = (spec.pitchDeg ?? 0) * Math.PI / 180;
  const pivotY = body.wheelRadiusM, pivotZ = (axleFront + axleBack) / 2;
  const cl = Math.cos(lean), sl = Math.sin(lean), ct = Math.cos(tip), st = Math.sin(tip);
  const turn = (v: number[], k: number, about: boolean): void => {
    const x = v[k], y = v[k + 1] - (about ? pivotY : 0), z = v[k + 2] - (about ? pivotZ : 0);
    const y1 = y * ct - z * st, z1 = y * st + z * ct;
    v[k] = x * cl - y1 * sl; v[k + 1] = x * sl + y1 * cl + (about ? pivotY : 0); v[k + 2] = z1 + (about ? pivotZ : 0);
  };
  if (sculpted && (lean !== 0 || tip !== 0)) {
    solids.forEach(([, solid], i) => {
      if (groups[i].startsWith('wheel')) return;
      for (let k = 0; k < solid.positions.length; k += 3) turn(solid.positions, k, true);
      const normals = (solid as { normals?: number[] }).normals;
      if (normals) for (let k = 0; k < normals.length; k += 3) turn(normals, k, false);
    });
  }
  if (apart > 0 && sculpted) solids.forEach(([slot, solid], i) => { solids[i] = [slot, movedApart(solid, slot, groups[i], apart, body, spec.rideHeightM)]; });

  const paint = tone('color'), seat = tone('seatColor'), band = tone('bandColor'), light = tone('lightColor');
  // Rubber is dark grey, not black: a tyre throws back three hundredths of the light on it. A sculpted car's tyres
  // are no darker than that unless the scene says their colour, so their round is still seen in shade.
  const said = tone('tyreColor'), rubber = sculpted && props.tyreColor === undefined ? said.map(c => Math.max(c, 0.03)) as typeof said : said;
  // The faces of the lamps that are on are meshes of their own, for a scene to make glow.
  const glowing = (slot: string, color: Vec3): Made => baked(solids.filter(one => one[0] === slot), { paint: color }, '', undefined, undefined, 0).geometry;
  const headlights = glowing('litHead', light), tailLights = glowing('litTail', tone('tailColor')), indicators = glowing('litSignal', tone('signalColor')), brakeLights = glowing('litBrake', tone('tailColor'));
  const made = baked(solids.filter(one => !one[0].startsWith('lit')), {
    paint, paintShade: shade(paint, 0.68), accent: band, trim: tone('trimColor'), chrome: tone('chromeColor'), glass: tone(clear ? 'clearColor' : 'glassColor'), glassSide: shade(tone(clear ? 'clearColor' : 'glassColor'), clear ? 0.62 : 1), tire: rubber, hub: tone('hubColor'),
    whitewall: tone('whitewallColor'), light, tail: tone('tailColor'), signal: tone('signalColor'), plate: tone('plateColor'), interior: tone('interiorColor'), seat, seatLight: shade(seat, 1.25),
    cabinLight: light, sign: tone('signColor'), shadow: tone('shadowColor'), vinyl: tone('vinylColor'), sensorShell: tone('sensorColor'), sensorLens: tone('lensColor'), board: tone('boardColor'), stringer: band,
    beaconLeft: tone('tailColor'), beaconRight: tone('beaconColor'), alloy: tone('hubColor'), rim: tone('hubColor'), rotor: [0.2, 0.21, 0.22], caliper: tone('caliperColor'), mark: [0.95, 0.82, 0.12], seal: shade(tone('trimColor'), 0.55), gloss: [0.012, 0.012, 0.014], cover: [0.42, 0.47, 0.52], tailDark: shade(tone('tailColor'), 0.3), frame: [0.03, 0.031, 0.034],
  }, clear ? 'glass' : '', (mesh, ground) => {
    // People sit where they can be seen: in an open car, or behind clear glass. The driver is the first aboard.
    if (!count || (!clear && form !== 'open')) return;
    const top = body.heightM + spec.rideHeightM - 0.035, low = ground + 0.025, open = form === 'open';
    seats(body, form, spec.rideHeightM).slice(0, count).forEach(([x, y, z], seat) => {
      const kind = riders[Math.floor(chance(seat, 7, seed) * riders.length)], height = Number(personKinds[kind].numbers?.height ?? 1.75);
      const person = personMesh({ kind, pose: 'sit', bag: 'none', carries: 'none', ...(seat === 0 && sensors === 'none' && { turns: driving }) }, node);
      let tall = 0;
      for (let i = 1; i < person.positions.length; i += 3) tall = Math.max(tall, person.positions[i]);
      // A tall sitter is made shorter to clear the roof, and nobody sits through the floor.
      const scale = open ? 1 : Math.min(1, (top - low) / tall), base = Math.max(low, Math.min(y - hipHeight(height) * scale, open ? Infinity : top - tall * scale));
      const from = mesh.positions.length, pan = body.clearanceM + spec.rideHeightM + 0.05;
      mesh.place({ ...person, glass: [] }, [z, base - ground, -x], [0, 0, -1], [0, scale, 0], [1, 0, 0]);
      // A sitter made shorter has its normals turned to suit, and made a unit long again.
      for (let i = from; i < mesh.normals.length; i += 3) {
        const nx = mesh.normals[i], ny = mesh.normals[i + 1] / (scale * scale), nz = mesh.normals[i + 2], long = Math.hypot(nx, ny, nz) || 1;
        mesh.normals[i] = nx / long; mesh.normals[i + 1] = ny / long; mesh.normals[i + 2] = nz / long;
      }
      // Feet rest on the floor of the car, not under it.
      for (let i = from + 1; i < mesh.positions.length; i += 3) mesh.positions[i] = Math.max(mesh.positions[i], pan);
      // Whoever sits in it leans and tips with the body they sit in.
      if (sculpted && (lean !== 0 || tip !== 0)) for (const [list, about] of [[mesh.positions, true], [mesh.normals, false]] as [number[], boolean][]) for (let i = from; i < list.length; i += 3) {
        const v = [-list[i + 2], list[i + 1] + (about ? ground : 0), list[i]];
        turn(v, 0, about);
        list[i] = v[2]; list[i + 1] = v[1] - (about ? ground : 0); list[i + 2] = -v[0];
      }
    });
  }, sculpted ? { ...sculptedFinishOf, paint: coat, paintShade: coat, accent: coat } : finishOf, sculpted ? 0 : undefined);
  // Where its wheels go, for a wheel of another node's making: `copy` stands one at each, and a wheel wired to `wheel` is stood there by the car itself.
  const wheelPlaces: Places = {
    points: mounts.wheels.map(({ center, radius, width, side, steer }) => {
      const c = Math.cos(steer * Math.PI / 180), s = Math.sin(steer * Math.PI / 180), out = side * (apart > 0 ? apart * 1.2 : 0);
      return { position: [center[2], 0, -(center[0] + out)] as Vec3, tangent: [-side * c, 0, side * s] as Vec3, side: [-side * s, 0, -side * c] as Vec3, radius, width };
    }),
  };
  // Where its headlamps go, likewise: the middle of each opening, the way it faces, and its `width` and `radius` (half its height).
  const lampPlaces: Places = { points: mounts.lamps.map(({ center, width, height }) => ({ position: [center[2], center[1], -center[0]] as Vec3, tangent: [1, 0, 0] as Vec3, side: [0, 0, 1] as Vec3, radius: height / 2, width })) };
  // Where a truck's load goes: the middle of the top of its frame, with the `length`, `width` and `height` there is room for.
  const loadPlace: Places = { points: mounts.load ? [{ position: [mounts.load.center[2], mounts.load.center[1], 0] as Vec3, tangent: [1, 0, 0] as Vec3, side: [0, 0, 1] as Vec3, length: mounts.load.length, width: mounts.load.width, height: mounts.load.height }] : [] };
  const fitted: unknown[] = [];
  // A load of another node's making stands on the ground about its middle, its front toward +x. It is set on the frame as it is.
  if (taken.load !== undefined && mounts.load) fitted.push({ kind: 'transform', geometry: taken.load, translate: [mounts.load.center[2] - (apart > 0 ? apart * 0.5 : 0), mounts.load.center[1] + (apart > 0 ? apart * 1.3 : 0), 0], rotate: [0, 0, 0], scale: [1, 1, 1] });
  if (taken.wheel !== undefined) {
    // A wheel of another node's making stands on the ground with its face toward +z. It is made the size of the place it is given.
    const { box } = measureGeometry(taken.wheel), tall = box[4] - box[1];
    for (const { center, radius, side, steer } of mounts.wheels) {
      const size = Number.isFinite(tall) && tall > 1e-6 ? 2 * radius / tall : 1, out = side * (apart > 0 ? apart * 1.2 : 0);
      fitted.push({ kind: 'transform', geometry: taken.wheel, translate: [center[2], 0, -(center[0] + out)], rotate: [0, steer + (side > 0 ? 180 : 0), 0], scale: [size, size, size] });
    }
  }
  if (taken.lamp !== undefined) {
    // A lamp of another node's making stands on the ground with its face toward +x. It is made as tall as the opening, and the one on the right is its mirror.
    const { box } = measureGeometry(taken.lamp), tall = box[4] - box[1];
    for (const { center, height, side } of mounts.lamps) {
      const size = Number.isFinite(tall) && tall > 1e-6 ? height / tall : 1, back = Number.isFinite(box[3]) ? box[3] * size : 0;
      fitted.push({ kind: 'transform', geometry: taken.lamp, translate: [center[2] - back + 0.01 + (apart > 0 ? apart * 0.9 : 0), center[1] - height / 2, -center[0]], rotate: [0, 0, 0], scale: [size, size, side > 0 ? size : -size] });
    }
  }
  // Its lights, whole: each lamp that is on says what light it is, so one `light` joined to them lights them all, and a car that is copied or turned takes its beams with it.
  const dip = HEAD_DIP * Math.PI / 180;
  // The lamps are on the body, and lean and tip with it: under braking the beams dip, and pulling away they rise.
  const borne = (at: readonly number[], about: boolean): Vec3 => { const v = [...at]; if (sculpted && (lean !== 0 || tip !== 0)) turn(v, 0, about); return [v[2], v[1], -v[0]]; };
  const beams: Places = {
    points: (mounts.beams ?? []).flatMap(({ at, kind, end }) => {
      const position = borne(at, true);
      // A headlamp: its dipped beam.
      if (kind === 'head') return { position, color: light, kind: 'spot', aim: borne([0, -Math.sin(dip), Math.cos(dip)], false), cone: HEAD_CONE, penumbra: 0.25, pattern: 'dipped', intensity: HEAD_BEAM, range: 90, shadow: 1 };
      // An amber lamp is seen more than it lights: a little light, thrown out and away from the corner it is on.
      if (kind === 'signal') return { position, color: tone('signalColor'), kind: 'spot', aim: [end * 0.7, -0.15, at[0] > 0 ? -0.7 : 0.7], cone: 75, penumbra: 1, intensity: 1.2, range: 6, shadow: 0 };
      // A tail lamp shines back and level, as its lens throws it: little of it falls on the road, and that a pace or
      // two behind the car and not under its bumper. A dry road shows a faint red there, stronger while it brakes.
      return { position, color: tone('tailColor'), kind: 'spot', aim: [end, 0, 0], cone: TAIL_CONE, penumbra: 1, intensity: kind === 'brake' ? BRAKE_GLOW : TAIL_GLOW, range: kind === 'brake' ? 12 : 6, shadow: 0, eye: 0 };
    }) as unknown as Places['points'],
  };
  // Where it meets the road: a dark patch under each tyre and a wider one under the body, each of a few layers one
  // inside the next, so that drawn nearly clear they grow darker toward the middle. They lie just over the road.
  const contact: Made = { primitive: 'mesh', positions: [], indices: [], normals: [], colors: [] };
  const patch = (middle: Vec3, along: Vec3, long: number, wide: number, power: number): void => {
    const first = contact.positions.length / 3, around = 24;
    contact.positions.push(...middle); contact.normals.push(0, 1, 0); contact.colors.push(0, 0, 0);
    for (let k = 0; k < around; k++) {
      const a = k * 2 * Math.PI / around, c = Math.cos(a), d = Math.sin(a), u = Math.sign(c) * Math.abs(c) ** power * long, v = Math.sign(d) * Math.abs(d) ** power * wide;
      contact.positions.push(middle[0] + along[0] * u + along[2] * v, middle[1], middle[2] + along[2] * u - along[0] * v); contact.normals.push(0, 1, 0); contact.colors.push(0, 0, 0);
      contact.indices.push(first, first + 1 + k, first + 1 + (k + 1) % around);
    }
  };
  if (sculpted) {
    // Three scales of it. Under the body the road is shaded softly, more toward the middle and more the nearer the
    // floor is to the road; round each tyre closer and darker; and right where the rubber is pressed flat, darkest.
    const lowness = Math.max(0.35, Math.min(1, 0.2 / Math.max(0.08, body.clearanceM + spec.rideHeightM)));
    [0.97, 0.88, 0.78, 0.66, 0.52].slice(0, Math.round(2 + 3 * lowness)).forEach((share, k) => patch([0, 0.006 + k * 0.0008, 0], [1, 0, 0], body.lengthM / 2 * share, body.widthM / 2 * 0.94 * share, 0.5));
    for (const place of wheelPlaces.points) [1.35, 1, 0.74, 0.52, 0.36, 0.26].forEach((share, k) => patch([place.position[0], 0.002 + k * 0.0006, place.position[2]], place.tangent as Vec3, (place.radius as number) * (share > 1 ? 1.15 : 0.95 * share), (place.width as number) * (0.55 + 0.6 * share), 1));
  }
  // What it can do, for whoever plans its way: one place, at its middle on the road, that carries its sizes and limits.
  const outerFront = Math.hypot(turnInner + 2 * halfTrack, base), noseReach = Math.hypot(turnInner + halfTrack + body.widthM / 2, body.lengthM / 2 - axleBack);
  const limits: Places = { points: [{
    position: [0, 0, 0] as Vec3, tangent: [1, 0, 0] as Vec3, side: [0, 0, 1] as Vec3, wheelbase: base, track: 2 * halfTrack, steerLimit, steerMost, turnRadius: outerFront, sweepRadius: noseReach,
    frontOverhang: body.lengthM / 2 - axleFront, rearOverhang: body.lengthM / 2 + axleBack, travel: read('travel', 0, 0.4), clearance: body.clearanceM + spec.rideHeightM, length: body.lengthM, width: body.widthM,
  }] as unknown as Places['points'] };
  const all = { ...made, wheelPlaces, lampPlaces, loadPlace, headlights, tailLights, indicators, beams, contact, brakeLights, limits };
  if (!fitted.length) return all;
  return { ...all, geometry: { kind: 'merge', geometries: [made.geometry, ...fitted] } };
}

/**
 * A part of a car moved away from where it is fitted, to show the car as the assembly it is: wheels out along their
 * axles (the tyre, the rim and the brake each a different way), the cabin and its glass up, what is fitted to the
 * body out from the side or the end it is on, and what is carried up and back. `by` is how far, from 0 to 1.
 */
function movedApart(solid: Solid, slot: string, group: string, by: number, body: Body, lift: number): Solid {
  let low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < solid.positions.length; i++) { low[i % 3] = Math.min(low[i % 3], solid.positions[i]); high[i % 3] = Math.max(high[i % 3], solid.positions[i]); }
  const at = [0, 1, 2].map(axis => (low[axis] + high[axis]) / 2), W = body.widthM / 2, L = body.lengthM, belt = body.beltM + lift;
  let move: Vec3 = [0, 0, 0];
  const [, piece, side] = group.split(' ');
  if (group.startsWith('wheel')) move = [Number(side) * by * ({ tire: 1.2, rim: 1.75, face: 2.3, hub: 2.8, brake: 0.7, caliper: 0.45, twin: 0.2 } as Record<string, number>)[piece], 0, 0];
  else if (group === 'cabin') move = [0, by * (slot === 'glass' || slot === 'glassSide' ? 1.7 : 1.05), 0];
  else if (group === 'interior') move = [0, by * 0.5, 0];
  else if (group === 'load') move = [0, by * 1.3, -by * 0.5];
  else if (group === 'chassis') move = [0, 0, 0];
  else if (group === 'trim') {
    // What is fitted to the body goes the way it faces: off the roof, off the nose or the tail, or off a side.
    if (low[1] > belt + 0.25) move = [0, by * 2.3, 0];
    else move = [low[0] > W * 0.3 ? by * 0.75 : high[0] < -W * 0.3 ? -by * 0.75 : 0, 0, at[2] > L * 0.36 ? by * 0.9 : at[2] < -L * 0.36 ? -by * 0.9 : 0];
  }
  if (!move[0] && !move[1] && !move[2]) return solid;
  const positions = solid.positions.slice();
  for (let i = 0; i < positions.length; i += 3) { positions[i] += move[0]; positions[i + 1] += move[1]; positions[i + 2] += move[2]; }
  return { ...solid, positions };
}

/** `motorcycle`: a motorcycle of a kind, standing on its wheels about the origin, its front toward +x. */
export function motorcycleMesh(props: Props, node: string): Made {
  const { read, tone, pick, invalid } = setUp(props, node, motorcycleKinds, motorcycleColors);
  const wheelbase = read('wheelbase', 1, 2.6), wheel = read('wheel', 0.2, 0.5), seat = read('seat', 0.4, 1.2);
  if (seat < wheel + 0.2) return invalid('seat must be at least 0.2 above wheel');
  const body: Body = { kind: 'bike', lengthM: wheelbase + 2 * wheel, widthM: 0.82, heightM: 1.2, wheelbaseM: wheelbase, wheelRadiusM: wheel, wheelWidthM: read('tyre', 0.05, 0.4), clearanceM: 0.16,
    rakeDeg: read('rake', 15, 50), seatM: seat, barRiseM: read('bars', 0, 0.6) };
  const spec: Spec = { ...(props.realism === 'fine' && { round: 2 }), body, wheels: pick('wheels', motorcycleChoices.wheels), livery: pick('livery', motorcycleChoices.livery), roof: 'none', spoiler: 'none', sensors: 'none', hoodScoop: false, rideHeightM: 0, steerDeg: read('steer', -50, 50), surfboard: false };
  const solids: [string, Solid][] = [];
  buildBike((slot, solid) => { if (solid.indices.length) solids.push([slot, solid]); }, spec);
  return baked(solids, {
    paint: tone('color'), accent: tone('bandColor'), trim: tone('trimColor'), chrome: tone('chromeColor'), tire: tone('tyreColor'), hub: tone('hubColor'), whitewall: tone('whitewallColor'),
    light: tone('lightColor'), tail: tone('tailColor'), plate: tone('plateColor'), interior: tone('seatColor'),
  }).geometry;
}
