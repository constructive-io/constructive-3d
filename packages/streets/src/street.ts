import { fail, operatorNamed } from '@constructive-3d/core';
import { personKinds } from '@constructive-3d/people';
import { carPaints } from '@constructive-3d/vehicles';

import { chance, type Invalid, type Made, made, Mesh, type Places, type Props, type Vec3 } from './kit.js';
import { lampsAndSignals } from './lights.js';
import { standingParts, type StreetPart } from './parts.js';
import { type RoadLane, roadTraffic, roadWidth } from './road.js';
import { laidWith } from './pavement.js';

/** Something set out along a street, again and again. */
export interface StreetFurniture {
  /** The part: `streetLamp`, `bench` and so on. */
  readonly type: string;
  /** Its settings, as the node takes them. */
  readonly props?: Props;
  /** How far apart they stand, along the street. */
  readonly every: number;
  /** How far along the first one is. */
  readonly start?: number;
  /** Which side or sides: `both`, `left` (z below 0), `right`, `alternate` (one side then the other), or the `middle` of the road. */
  readonly sides?: 'both' | 'left' | 'right' | 'alternate' | 'middle';
  /** How far behind the face of the curb it stands (or the edge of the road, where there is no curb). */
  readonly back?: number;
  /** Which way its front is turned: to the `road`, away from it to the `walk`, or `along` the street. */
  readonly face?: 'road' | 'walk' | 'along' | 'traffic';
  /** Which end of its side `start` is measured from: the end traffic on that side comes in at, or the `end` it leaves by. */
  readonly from?: 'start' | 'end';
}

/** A kind of street: its road, the sidewalk each side, what stands along it, and an island down the middle. */
export interface StreetDefinition {
  readonly about?: string;
  /** Settings for `road`. */
  readonly road?: Props;
  /** Settings for the `sidewalk` each side. Left out: no sidewalk and no curb. */
  readonly walk?: Props;
  /** The width of a planted island down the middle. */
  readonly median?: number;
  /** An iron grate in each tree pit. */
  readonly grates?: boolean;
  /** The share of the spaces along its curbs that have a car in them, from 0 to 1. */
  readonly cars?: number;
  /** How busy its lanes are, from 0 (empty) to 1 (a car every 16, nose to tail at the lights). */
  readonly traffic?: number;
  /** How many people are on its sidewalks, from 0 (none) to 1 (crowded). */
  readonly people?: number;
  readonly furniture?: readonly StreetFurniture[];
}
export type StreetKinds = Readonly<Record<string, StreetDefinition>>;

/** The cars a street has: each a kind of `car` and one of the paints cars come in (-1: the kind's own). */
const parkedCars: readonly (readonly [string, number])[] = [
  ['sedan', 0], ['hatchback', 4], ['suv', 2], ['sedan', 3], ['crossover', 1], ['pickup', 5], ['suv', 7], ['sedan', 8], ['van', -1], ['hatchback', 6], ['sedan', 9], ['crossover', 3],
  ['lowrider', -1], ['muscle', -1], ['convertible', -1], ['hatchback', 0], ['moto:cruiser', -1], ['moto:standard', -1],
];
const movingCars: readonly (readonly [string, number])[] = [...parkedCars.filter(([kind]) => !kind.startsWith('moto:')), ['cargo-van', 1], ['taxi', -1], ['taxi', -1], ['robotaxi', -1], ['robotaxi', -1], ['shuttle', -1]];

/**
 * The people a street has on its sidewalks: each a kind of `person`, one of the colours coats come in (-1: the
 * kind's own) and a pose ('': the kind's own).
 */
const coats = ['#7a2e2e', '#2f6fb0', '#4c6e50', '#c48629', '#5b4a6b', '#d8d2c4', '#22262d', '#8a5a3c'];
const walkers: readonly (readonly [string, number, string])[] = [
  ['commuter', -1, ''], ['professional', -1, ''], ['tourist', -1, ''], ['shopper', -1, ''], ['courier', -1, ''], ['jogger', -1, ''], ['child', -1, ''], ['skater', -1, ''],
  ['commuter', 1, 'walk'], ['professional', 0, 'stroll'], ['shopper', 2, 'walk'], ['tourist', 4, 'stroll'], ['jogger', 1, ''], ['courier', 5, 'walk'], ['professional', 6, ''], ['shopper', 7, 'stroll'],
];
/** The poses of someone who stands where they are: they face any way, and those who walk face the way they go. */
const standingPoses = ['', 'idle', 'look-up', 'wave'];
const stands = (kind: string, pose: string): boolean => pose === '' ? ['shopper', 'courier', 'child'].includes(kind) : standingPoses.includes(pose);

/** The streets `street` knows by name. Each is a definition a scene could have written itself. */
export const streetKinds: StreetKinds = {
  residential: {
    about: 'A street of houses: two lanes with cars parked each side, a sidewalk with a tree every few houses, an old lamp now and then, and poles along one side with their wires overhead.',
    people: 0.2,
    cars: 0.65,
    road: { width: 11, lanes: 2, parking: 2.2, centre: 'none', covers: 45, drains: 45, wear: 0.35 },
    walk: { width: 3, pits: 9, paving: 'scored' },
    furniture: [
      { type: 'c3d::streetLamp', props: { kind: 'lantern', height: 3.8 }, every: 27, start: 4.5, sides: 'alternate', back: 0.55 },
      { type: 'c3d::hydrant', every: 90, start: 22, sides: 'right', back: 0.6, face: 'road' },
      { type: 'c3d::streetSign', props: { kind: 'stop' }, every: 100000, start: 1.3, from: 'end', sides: 'right', back: 0.5, face: 'traffic' },
      { type: 'c3d::utilityPole', props: { kind: 'wood' }, every: 30, start: 15, sides: 'left', back: 0.45, face: 'road' },
      { type: 'c3d::streetSign', props: { kind: 'name' }, every: 100000, start: 0.8, sides: 'left', back: 0.5 },
    ],
  },
  main: {
    about: 'A shopping street: wide sidewalks with a tree in a grate every few steps, lamps, benches, bins, meters and racks for bicycles, and a crossing at each end.',
    people: 0.6,
    cars: 0.75, traffic: 0.35,
    road: { width: 14, lanes: 2, parking: 2.4, centre: 'double', crosswalks: 'both', crossing: 'ladder', stops: 'both', covers: 35, drains: 30, wear: 0.2 },
    walk: { width: 4.5, pits: 8, paving: 'scored' },
    grates: true,
    furniture: [
      { type: 'c3d::streetLamp', props: { kind: 'twin' }, every: 16, start: 8, sides: 'both', back: 0.5, face: 'along' },
      { type: 'c3d::parkingMeter', props: { kind: 'double' }, every: 12, start: 13, sides: 'both', back: 0.45, face: 'walk' },
      { type: 'c3d::bench', props: { kind: 'park' }, every: 24, start: 14.6, sides: 'both', back: 0.95, face: 'walk' },
      { type: 'c3d::litterBin', props: { kind: 'drum' }, every: 32, start: 17, sides: 'both', back: 0.6, face: 'walk' },
      { type: 'c3d::bikeRack', props: { kind: 'hoop', count: 3 }, every: 40, start: 26, sides: 'both', back: 1.2, face: 'along' },
      { type: 'c3d::mailbox', every: 120, start: 30.5, sides: 'right', back: 0.7, face: 'walk' },
      { type: 'c3d::hydrant', every: 90, start: 21.5, sides: 'left', back: 0.6, face: 'road' },
      { type: 'c3d::streetSign', props: { kind: 'panel' }, every: 36, start: 10, sides: 'both', back: 0.45, face: 'traffic' },
      { type: 'c3d::newsbox', props: { kind: 'rack' }, every: 70, start: 19.5, sides: 'both', back: 0.75, face: 'walk' },
      { type: 'c3d::trafficSignal', props: { kind: 'mast', arm: 5.5 }, every: 100000, start: 0.9, sides: 'both', back: 0.6, face: 'road' },
      { type: 'c3d::trafficSignal', props: { kind: 'walk' }, every: 100000, start: 2.2, sides: 'both', back: 0.5, face: 'along' },
    ],
  },
  avenue: {
    about: 'An avenue: two lanes each way and parking, with a planted island down the middle and tall lights reaching over the road.',
    people: 0.35,
    cars: 0.6, traffic: 0.4,
    road: { width: 21, lanes: 4, parking: 2.4, centre: 'none', covers: 40, drains: 40, wear: 0.15 },
    walk: { width: 4, pits: 10 },
    median: 2.6,
    furniture: [
      { type: 'c3d::streetLamp', props: { kind: 'cobra', arms: 2, arm: 2.6 }, every: 30, start: 14, sides: 'middle' },
      { type: 'c3d::streetLamp', props: { kind: 'acorn' }, every: 20, start: 5, sides: 'both', back: 0.55 },
      { type: 'c3d::bench', props: { kind: 'modern' }, every: 40, start: 16, sides: 'both', back: 0.9, face: 'walk' },
      { type: 'c3d::litterBin', props: { kind: 'box' }, every: 40, start: 18.5, sides: 'both', back: 0.6, face: 'walk' },
      { type: 'c3d::hydrant', every: 100, start: 33, sides: 'right', back: 0.6, face: 'road' },
      { type: 'c3d::streetSign', props: { kind: 'speed', text: 'SPEED/LIMIT/30' }, every: 120, start: 24, sides: 'both', back: 0.5, face: 'traffic' },
    ],
  },
  bikeway: {
    about: 'A street made over for bicycles: a green lane along each curb, kept from the traffic by a low curb and a row of parked cars, with racks to lock up at and a crossing at each end.',
    people: 0.4,
    cars: 0.7, traffic: 0.25,
    road: { kind: 'protected', crosswalks: 'both', stops: 'both', covers: 40, drains: 30, wear: 0.15 },
    walk: { width: 3.5, pits: 9, paving: 'scored' },
    grates: true,
    furniture: [
      { type: 'c3d::streetLamp', props: { kind: 'modern' }, every: 24, start: 9, sides: 'both', back: 0.5, face: 'road' },
      { type: 'c3d::bikeRack', props: { kind: 'hoop', count: 4 }, every: 27, start: 14, sides: 'both', back: 1.1, face: 'along' },
      { type: 'c3d::litterBin', props: { kind: 'slatted' }, every: 36, start: 20.5, sides: 'both', back: 0.6, face: 'walk' },
      { type: 'c3d::bench', props: { kind: 'modern' }, every: 36, start: 23.5, sides: 'both', back: 0.9, face: 'walk' },
      { type: 'c3d::streetSign', props: { kind: 'panel' }, every: 45, start: 5, sides: 'both', back: 0.45, face: 'traffic' },
      { type: 'c3d::trafficSignal', props: { kind: 'post' }, every: 100000, start: 0.9, sides: 'both', back: 0.6, face: 'road' },
    ],
  },
  transit: {
    about: 'A street that buses run down: a red lane for them each way beside the traffic, dark paving, tall lights, and a shelter and a sign at each stop.',
    people: 0.5,
    cars: 0.6, traffic: 0.35,
    road: { kind: 'transit', crosswalks: 'both', crossing: 'ladder', stops: 'both', covers: 35, drains: 30, wear: 0.25 },
    walk: { width: 4, pits: 10, paving: 'tinted' },
    grates: true,
    furniture: [
      { type: 'c3d::streetLamp', props: { kind: 'cobra' }, every: 30, start: 12, sides: 'both', back: 0.5, face: 'road' },
      { type: 'c3d::busShelter', props: { kind: 'glass' }, every: 60, start: 26, sides: 'both', back: 2.6, face: 'road' },
      { type: 'c3d::streetSign', props: { kind: 'bus' }, every: 60, start: 29.5, sides: 'both', back: 0.45, face: 'traffic' },
      { type: 'c3d::litterBin', props: { kind: 'box' }, every: 60, start: 24, sides: 'both', back: 0.6, face: 'walk' },
      { type: 'c3d::hydrant', every: 90, start: 37, sides: 'right', back: 0.6, face: 'road' },
      { type: 'c3d::trafficSignal', props: { kind: 'mast', arm: 6 }, every: 100000, start: 0.9, sides: 'both', back: 0.6, face: 'road' },
      { type: 'c3d::trafficSignal', props: { kind: 'walk' }, every: 100000, start: 2.2, sides: 'both', back: 0.5, face: 'along' },
    ],
  },
  cable: {
    about: 'A street a cable car climbs: its rails and slot in the two lanes, cars parked each side, old lamps, and a stop marked by a sign.',
    people: 0.5,
    cars: 0.7, traffic: 0.6,
    road: { kind: 'cable', covers: 40, drains: 40, wear: 0.3 },
    walk: { width: 3.2, pits: 12, paving: 'scored' },
    furniture: [
      { type: 'c3d::streetLamp', props: { kind: 'acorn' }, every: 24, start: 6, sides: 'alternate', back: 0.55 },
      { type: 'c3d::streetSign', props: { kind: 'bus', text: 'CABLE/CAR/STOP', color: '#6b2a1f', size: 0.55 }, every: 80, start: 9, sides: 'both', back: 0.45, face: 'traffic' },
      { type: 'c3d::hydrant', every: 90, start: 26, sides: 'right', back: 0.6, face: 'road' },
      { type: 'c3d::streetSign', props: { kind: 'stop' }, every: 100000, start: 1.3, from: 'end', sides: 'right', back: 0.5, face: 'traffic' },
    ],
  },
  streetcar: {
    about: 'A wide street with streetcar tracks down its middle lanes, a lane of traffic and parked cars outside them, and a shelter at each stop.',
    people: 0.5,
    cars: 0.65, traffic: 0.5,
    road: { kind: 'streetcar', crosswalks: 'both', crossing: 'ladder', stops: 'both', covers: 35, drains: 30, wear: 0.2 },
    walk: { width: 4, pits: 10, paving: 'scored' },
    grates: true,
    furniture: [
      { type: 'c3d::streetLamp', props: { kind: 'twin' }, every: 24, start: 10, sides: 'both', back: 0.5, face: 'along' },
      { type: 'c3d::busShelter', props: { kind: 'classic' }, every: 70, start: 30, sides: 'both', back: 2.4, face: 'road' },
      { type: 'c3d::litterBin', props: { kind: 'drum' }, every: 35, start: 20, sides: 'both', back: 0.6, face: 'walk' },
      { type: 'c3d::newsbox', props: { kind: 'box' }, every: 70, start: 34.5, sides: 'both', back: 0.75, face: 'walk' },
      { type: 'c3d::trafficSignal', props: { kind: 'mast', arm: 6 }, every: 100000, start: 0.9, sides: 'both', back: 0.6, face: 'road' },
    ],
  },
  alley: {
    about: 'An alley behind the houses: one narrow lane with no sidewalk, a bollard each side of its mouth, bins along one wall, and poles that carry cables and a light.',
    people: 0.1,
    road: { width: 5, lanes: 1, parking: 0, line: 0, color: '#34363a', covers: 25, wear: 0.8 },
    furniture: [
      { type: 'c3d::bollard', props: { kind: 'post' }, every: 100000, start: 0.6, sides: 'both', back: -0.35 },
      { type: 'c3d::litterBin', props: { kind: 'box' }, every: 14, start: 7, sides: 'left', back: -0.4, face: 'road' },
      { type: 'c3d::utilityPole', props: { kind: 'service' }, every: 30, start: 15, sides: 'right', back: -0.2, face: 'road' },
    ],
  },
  path: {
    about: 'A path through a park: gravel, with a bench every so often on one side and the other, round lamps and a bin.',
    people: 0.3,
    road: { width: 2.4, lanes: 1, parking: 0, line: 0, color: '#b3a384' },
    furniture: [
      { type: 'c3d::bench', props: { kind: 'park' }, every: 18, start: 6, sides: 'alternate', back: 0.5, face: 'road' },
      { type: 'c3d::streetLamp', props: { kind: 'globe' }, every: 22, start: 11, sides: 'alternate', back: 0.35 },
      { type: 'c3d::streetLamp', props: { kind: 'path' }, every: 22, start: 0.5, sides: 'alternate', back: 0.3 },
      { type: 'c3d::litterBin', props: { kind: 'slatted' }, every: 54, start: 8, sides: 'right', back: 0.5, face: 'road' },
    ],
  },
};

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const sidesOf = ['both', 'left', 'right', 'alternate', 'middle'], faces = ['road', 'walk', 'along', 'traffic'];

/** One mesh, and where it is drawn: a matrix for each place. */
export interface Drawn { geometry: Made; matrices: number[] }
/** A street as it is built: its ground, what stands on it, and how it is laid out. */
export interface BuiltStreet {
  ground: Made;
  /** What stands along it, each made once. What stands `tall` is seen from far off. */
  standing: (Drawn & { tall: boolean })[];
  lanterns: Drawn[];
  trees: Places;
  lamps: Places;
  /** What light each lamp and signal is, where it stands: places that each say their light, for one `light`. */
  fittings: Places;
  /** The settings of its road and its sidewalks as they came to be, and the width of its road. */
  road: Props;
  walk?: Props;
  width: number;
  far: number;
  /**
   * Its cars for a number: each different car by name, with every place one of it stands. Another number, other
   * cars. With `moving` false it leaves out what drives in its lanes, for one who drives them otherwise.
   */
  fleet: (salt: number, time?: number, moving?: boolean) => Map<string, number[]>;
  /** How busy its lanes are, from 0 to 1, and the name of what drives in a lane, for a number from 0 to 1: a name `car` makes. */
  busy: number;
  drives: (lane: RoadLane, pick: number, braking?: boolean) => string;
  /** The lamps and beams of the car of that name, where the street says `lights` and it is one that drives with them on. */
  lit: (key: string) => CarLights | undefined;
  /** The car of a name `fleet` gave, and the person: at `time`, in the step of its walk it has got to. */
  car: (key: string, time?: number) => Made;
  /** The windows of the car of that name, where they are clear glass and so a mesh of their own, drawn where the car is. */
  glass: (key: string) => Made | undefined;
  /**
   * What is strung along it (poles and their wires), for a street that is a way in to a junction: `lead` is how far
   * before its start the middle of the junction is, and `flip` stands what is on one side on the other.
   */
  strings: (flip: boolean, lead: number) => Strung[];
}
/**
 * The lights of one car that drives: the lit faces of its headlamps and of its tail lamps (which are its brake lamps
 * while it brakes), each a mesh, and what light it throws, as places about the car: one dipped beam ahead for its
 * two headlamps, and behind it a little red light on the road while it brakes.
 */
export interface CarLights { head?: Made; tail?: Made; brake?: Made; beams: Places['points'] }
/** Whether what drives has its lights on: never, from dusk to dawn by the scene's clock, or always. */
export const streetLights = ['off', 'dusk', 'on'] as const;
/** How much of the red light a car throws on the road behind while it brakes a street's traffic throws: a dry road shows little of it. */
export const BRAKE_ON_ROAD = 0.6;

/**
 * The lights of every car that drives, at every place one is: `headlights`, `tailLights` and `brakeLights`, the lit
 * faces as meshes for a scene to make glow, and `beams`, the light they throw, as places for one `light`.
 */
export function carLights(cars: readonly (readonly [CarLights | undefined, readonly number[]])[]): { headlights: unknown; tailLights: unknown; brakeLights: unknown; beams: Places } {
  const head: unknown[] = [], tail: unknown[] = [], brake: unknown[] = [], beams: Places = { points: [] };
  for (const [lit, m] of cars) {
    if (!lit || !m.length) continue;
    for (const [mesh, into] of [[lit.head, head], [lit.tail, tail], [lit.brake, brake]] as const) if (mesh) into.push({ kind: 'instances', matrices: m, geometry: mesh });
    for (let i = 0; i < m.length; i += 16) {
      for (const light of lit.beams) {
        const [x, y, z] = light.position, aim = (light as { aim?: Vec3 }).aim ?? [1, 0, 0];
        beams.points.push({
          ...light, position: [m[i] * x + m[i + 4] * y + m[i + 8] * z + m[i + 12], m[i + 1] * x + m[i + 5] * y + m[i + 9] * z + m[i + 13], m[i + 2] * x + m[i + 6] * y + m[i + 10] * z + m[i + 14]],
          aim: [m[i] * aim[0] + m[i + 4] * aim[1] + m[i + 8] * aim[2], m[i + 1] * aim[0] + m[i + 5] * aim[1] + m[i + 9] * aim[2], m[i + 2] * aim[0] + m[i + 6] * aim[1] + m[i + 10] * aim[2]],
        } as Places['points'][number]);
      }
    }
  }
  const all = (geometries: unknown[]): unknown => ({ kind: 'merge', geometries });
  return { headlights: all(head), tailLights: all(tail), brakeLights: all(brake), beams };
}

/** A thing strung along a street: one mesh and every place it stands, with its lantern and lights where it has them. */
export interface Strung { key: string; geometry: Made; lantern?: Made; matrices: number[]; lights: Places['points']; points: Places['points']; fits: Places['points']; fittings: Places['points'] }

/** How fast those who walk go, by pose, and what drives or runs in a lane, in scene units a second. */
const paces: Readonly<Record<string, number>> = { walk: 1.4, stroll: 1.1, swagger: 1.2, jog: 3, 'carry-board': 1.3 };
const pace = (kind: string, pose: string): number => (stands(kind, pose) ? 0 : paces[pose || String(personKinds[kind]?.choices?.pose ?? '')] ?? 0);
const speeds = { car: 9, bus: 7, tram: 6 };
const round = (x: number, from: number, to: number): number => from + ((((x - from) % (to - from)) + (to - from)) % (to - from));

/**
 * Streets that have been built, by what they were built from. A street through time is the same street with its
 * people and cars somewhere else, so only they are made again at each frame.
 */
const builtBefore = new WeakMap<object, Map<string, BuiltStreet>>();

/** Builds a street: see `streetOf`. `once` set to false leaves out what stands only at its ends. `time` is not part of it: `fleet` and `car` take one. */
export function streetBuilt(props: Props, node: string, kinds: StreetKinds = streetKinds, parts: readonly StreetPart[] = standingParts, once = true): BuiltStreet {
  if (!builtBefore.has(kinds)) builtBefore.set(kinds, new Map());
  const kept = builtBefore.get(kinds)!, { time: _time, ...rest } = props, key = JSON.stringify([node, once, parts.length, rest]);
  void _time;
  if (!kept.has(key)) {
    if (kept.size >= 48) kept.delete(kept.keys().next().value!);
    kept.set(key, streetMade(rest, node, kinds, parts, once));
  }
  return kept.get(key)!;
}

function streetMade(props: Props, node: string, kinds: StreetKinds, parts: readonly StreetPart[], once: boolean): BuiltStreet {
  const invalid: Invalid = message => fail('invalid-street', `${node}: ${message}`);
  const { kind = 'residential', definition } = props;
  if (definition === undefined && (typeof kind !== 'string' || !Object.hasOwn(kinds, kind))) return invalid('kind must be one of ' + Object.keys(kinds).join(', '));
  const chosen = (definition ?? kinds[kind as string]) as StreetDefinition;
  if (!isRecord(chosen)) return invalid('definition must be an object: a road, a walk and furniture (see the specification)');
  const number = (name: string, otherwise: number, least: number, most: number): number => {
    const value = props[name] ?? otherwise;
    return typeof value === 'number' && Number.isFinite(value) && value >= least && value <= most ? value : invalid(`${name} must be a number from ${least} to ${most}`);
  };
  const length = number('length', 60, 2, 5000), seed = number('seed', 0, -2147483648, 2147483647), trees = number('trees', -1, -1, 500), far = number('far', 0, 0, 100000);
  for (const name of ['road', 'walk'] as const) {
    if (props[name] !== undefined && !isRecord(props[name])) return invalid(`${name} must be an object of settings`);
    if (chosen[name] !== undefined && !isRecord(chosen[name])) return invalid(`definition: ${name} must be an object of settings`);
  }
  const part = (type: string): StreetPart => operatorNamed(parts, type) ?? invalid(`there is no part ${type}: there are ${parts.map(one => one.type).join(', ')}`);
  // A road given by its lanes or its kind takes the place of the kind's own lanes.
  const given = (props.road ?? {}) as Props, lanes = ['kind', 'section', 'width', 'lanes', 'parking'], another = given.kind !== undefined || given.section !== undefined;
  const road: Record<string, unknown> = { ...Object.fromEntries(Object.entries((chosen.road ?? {}) as Props).filter(([key]) => !(another && lanes.includes(key)))), ...given, length };
  const walked = chosen.walk !== undefined || props.walk !== undefined;
  const walk: Record<string, unknown> = { ...(chosen.walk ?? {}) as Props, ...(props.walk ?? {}) as Props, length, ...(trees >= 0 && { pits: trees }) };
  const width = roadWidth(road, node), half = width / 2, x0 = -length / 2;
  const all = new Mesh(), places: Places = { points: [] }, lamps: Places = { points: [] }, fittings: Places = { points: [] };
  const set = (mesh: unknown, origin: Vec3, x: Vec3, z: Vec3): void => all.place({ ...mesh as Made, glass: [] }, origin, x, [0, 1, 0], z);
  // A light that a part carries goes where the part goes and is turned as it is turned: its place, and the way it is aimed.
  const carried = (light: Places['points'][number], origin: Vec3, x: Vec3, z: Vec3): Places['points'][number] => {
    const aim = (light as { aim?: Vec3 }).aim;
    return { ...light, position: moved(light.position, origin, x, z), ...(aim && { aim: [x[0] * aim[0] + z[0] * aim[2], aim[1], x[2] * aim[0] + z[2] * aim[2]] }) } as Places['points'][number];
  };
  const moved = (point: Vec3, origin: Vec3, x: Vec3, z: Vec3): Vec3 => [origin[0] + x[0] * point[0] + z[0] * point[2], origin[1] + point[1], origin[2] + x[2] * point[0] + z[2] * point[2]];
  // What its ground is made of is handed on to what lays it: a kind by name, or the pavement of a node wired to the street.
  const tar = laidWith(props, ['asphalt', 'paint']), cast = laidWith(props, ['concrete']);
  set(part('c3d::road').make({ ...road, ...tar.words }, node, tar.wires).geometry, [0, 0, 0], [1, 0, 0], [0, 0, 1]);
  // A sidewalk each side: the one on the left is the same turned about.
  let curb = 0;
  const pits: number[] = [], grates: number[] = [];
  if (walked) {
    for (const side of [1, -1]) {
      const origin: Vec3 = [0, 0, side * half], x: Vec3 = [side, 0, 0], z: Vec3 = [0, 0, side];
      const built = part('c3d::sidewalk').make({ ...walk, ...cast.words, seed: seed + (side > 0 ? 0 : 7) }, node, cast.wires) as { geometry: Made; trees: Places };
      set(built.geometry, origin, x, z);
      for (const tree of built.trees.points) {
        const at = moved(tree.position, origin, x, z);
        places.points.push({ position: at });
        curb = Math.max(curb, tree.position[1]);
        if (side > 0) pits.push(at[0]);
        if (chosen.grates === true) grates.push(...x, 0, 0, 1, 0, 0, ...z, 0, ...at, 1);
      }
    }
    curb = typeof walk.curb === 'number' ? walk.curb : 0.15;
  }
  // An island down the middle, short of each end so that traffic can turn across.
  const median = chosen.median ?? 0;
  if (typeof median !== 'number' || median < 0 || (median > 0 && median > width - 4)) return invalid('definition: median must be a number that leaves the road room each side');
  if (median > 0 && length > 20) {
    const a = x0 + 8, b = -x0 - 8, rim = 0.15, edge = part('c3d::curb'), top = 0.15;
    for (const side of [1, -1]) set(edge.make({ length: b - a, gutter: 0, width: median / 2, height: top, ...cast.words }, node, cast.wires).geometry, [0, 0, -side * median / 2], [side, 0, 0], [0, 0, side]);
    const grass: Vec3[] = [[a + rim, top + 0.004, -median / 2 + rim], [b - rim, top + 0.004, -median / 2 + rim], [b - rim, top + 0.004, median / 2 - rim], [a + rim, top + 0.004, median / 2 - rim]];
    all.face(grass, [0.078, 0.158, 0.038], [0, 1, 0]);
    for (let x = a + 5; x < b - 2; x += 10) places.points.push({ position: [x, top, 0] });
  }
  // What stands along it. Each thing is made once and drawn at every place it stands.
  const furniture = props.furniture ?? chosen.furniture ?? [];
  if (!Array.isArray(furniture)) return invalid('furniture must be a list');
  const standing: BuiltStreet['standing'] = [], lanterns: Drawn[] = [], strung: ((flip: boolean, lead: number) => Strung[])[] = [];
  if (grates.length) standing.push({ geometry: part('c3d::treeGrate').make({ size: Math.max(0.5, (typeof walk.pit === 'number' ? walk.pit : 1.2) - 0.16) }, node).geometry as Made, matrices: grates, tall: false });
  for (const [index, item] of (furniture as StreetFurniture[]).entries()) {
    const wrong = (message: string): never => invalid(`furniture ${index + 1}: ${message}`);
    if (!isRecord(item) || typeof item.type !== 'string') return wrong('must be an object with a type, such as "c3d::bench"');
    const { every, start = 0, sides = 'both', back = 0.6, face = 'road', from = 'start' } = item;
    if (typeof every !== 'number' || !(every >= 0.5)) return wrong('every must be a number from 0.5 up: how far apart they stand');
    // What stands once only, at an end of the street, belongs to the junction there where there is one.
    if (!once && every >= 10000) continue;
    if (typeof start !== 'number' || !(start >= 0) || typeof back !== 'number' || !Number.isFinite(back)) return wrong('start and back must be numbers');
    if (!sidesOf.includes(sides) || !faces.includes(face)) return wrong(`sides must be one of ${sidesOf.join(', ')} and face one of ${faces.join(', ')}`);
    if (from !== 'start' && from !== 'end') return wrong('from must be start or end');
    if (item.type === 'c3d::street' || (item.props !== undefined && !isRecord(item.props))) return wrong('props must be an object of settings for a part');
    if (part(item.type).strung) {
      // What is joined to the next of its kind stands evenly from end to end, so that the last span ends where the
      // street does. On a way in to a junction the first stands at the corner, and its span that way reaches the
      // middle of the junction, to meet the one from the far side.
      const type = item.type, given = item.props ?? {}, memo = new Map<string, Strung[]>();
      strung.push((flip, lead) => {
        const before = memo.get(`${flip} ${lead}`);
        if (before) return before;
        const first = lead > 0 ? Math.min(1.2, length / 4) : 0, count = Math.max(1, Math.round(lead > 0 ? (length - first) / every + 0.5 : length / every));
        const span = lead > 0 ? (length - first) / (count - 0.5) : length / count, start = lead > 0 ? first : span / 2, out = new Map<string, Strung>();
        for (const side of sides === 'both' ? [1, -1] : sides === 'middle' ? [1] : [(sides === 'left' ? -1 : 1) * (flip ? -1 : 1)]) {
          const z: Vec3 = face === 'road' ? [0, 0, -side] : face === 'walk' ? [0, 0, side] : face === 'traffic' ? [-side, 0, 0] : [side, 0, 0], along: Vec3 = [z[2], 0, -z[0]];
          for (let k = 0; k < count; k++) {
            let x = x0 + start + k * span;
            const reach = (typeof walk.pit === 'number' ? walk.pit : 1.2) / 2 + 0.45;
            if (walked && sides !== 'middle' && back < reach * 2 + 0.3) {
              const pit = pits.find(place => Math.abs(place * side - x) < reach);
              if (pit !== undefined) x = pit * side + (x >= pit * side ? reach : -reach);
            }
            // The junction is toward -x: ahead of a part whose +x is turned that way, behind one whose +x is not.
            const corner = k === 0 && lead > 0 && along[0] !== 0, which = !corner ? '' : along[0] < 0 ? 'ahead' : 'back', key = `${index} ${which}`;
            if (!out.has(key)) {
              const made2 = part(type).make({ ...given, span, ...(corner && { [which]: 2 * (lead + first) }) }, node) as { geometry: Made; lantern?: Made; points?: Places; fittings?: Places };
              out.set(key, { key, geometry: made2.geometry, ...(made2.lantern?.indices.length && { lantern: made2.lantern }), matrices: [], lights: [], points: made2.points?.points ?? [], fits: [], fittings: made2.fittings?.points ?? [] });
            }
            const one = out.get(key)!, origin: Vec3 = sides === 'middle' ? [x, 0, 0] : [x, curb, side * (half + back)];
            one.matrices.push(...along, 0, 0, 1, 0, 0, ...z, 0, ...origin, 1);
            for (const light of one.points) one.lights.push({ ...light, position: moved(light.position, origin, along, z) });
            for (const light of one.fittings) one.fits.push(carried(light, origin, along, z));
          }
        }
        memo.set(`${flip} ${lead}`, [...out.values()]);
        return memo.get(`${flip} ${lead}`)!;
      });
      continue;
    }
    const built = part(item.type).make(item.props ?? {}, node) as { geometry: Made; lantern?: Made; points?: Places; fittings?: Places };
    const matrices: number[] = [];
    for (let count = 0, at = x0 + start; at < -x0 - 0.3 && count < 4000; count++, at += every) {
      for (const side of sides === 'both' ? [1, -1] : sides === 'right' || sides === 'middle' ? [1] : sides === 'left' ? [-1] : [count % 2 ? -1 : 1]) {
        // The street's own ends differ by side: what is at the start on the right is at the far end on the left.
        let x = (side > 0 ? at : -at) * (from === 'end' ? -1 : 1);
        // Clear of a tree pit.
        const reach = (typeof walk.pit === 'number' ? walk.pit : 1.2) / 2 + 0.45;
        if (walked && sides !== 'middle' && back < reach * 2 + 0.3) {
          const pit = pits.find(place => Math.abs(place * side - x) < reach);
          if (pit !== undefined) x = pit * side + (x >= pit * side ? reach : -reach);
        }
        const origin: Vec3 = sides === 'middle' ? [x, median > 0 && length > 20 && Math.abs(x) < -x0 - 8 ? 0.15 : 0, 0] : [x, curb, side * (half + back)];
        // Traffic on the right goes toward +x: what faces it looks back along the street.
        const z: Vec3 = face === 'road' ? [0, 0, -side] : face === 'walk' ? [0, 0, side] : face === 'traffic' ? [-side, 0, 0] : [side, 0, 0];
        const along: Vec3 = [z[2], 0, -z[0]];
        matrices.push(...along, 0, 0, 1, 0, 0, ...z, 0, ...origin, 1);
        if (built.lantern) for (const light of built.points?.points ?? []) lamps.points.push({ ...light, position: moved(light.position, origin, along, z) });
        if (built.lantern) for (const light of built.fittings?.points ?? []) fittings.points.push(carried(light, origin, along, z));
      }
    }
    if (!matrices.length) continue;
    // Lamps, signals and signs are seen from far off; the rest is not.
    standing.push({ geometry: built.geometry, matrices, tall: ['c3d::streetLamp', 'c3d::trafficSignal', 'c3d::streetSign'].includes(item.type) });
    if (built.lantern?.indices.length) lanterns.push({ geometry: built.lantern, matrices });
  }
  // Its cars: some standing along the curbs, some in its lanes, and buses in a lane of their own. A few different
  // ones are made, each in a paint of its own, and each is drawn wherever one of it stands.
  const parked = number('cars', typeof chosen.cars === 'number' ? chosen.cars : 0, 0, 1), busy = number('traffic', typeof chosen.traffic === 'number' ? chosen.traffic : 0, 0, 1);
  // Its people: some walking along its sidewalks and some standing there; where it has no sidewalk and no cars (a
  // path, a quiet alley) they walk on the road itself. A few are made, each drawn wherever one stands.
  const asked = number('people', typeof chosen.people === 'number' ? chosen.people : 0, 0, 1), crowd = walked || !(parked > 0 || busy > 0) ? asked : 0;
  let ways: ReturnType<typeof roadTraffic> | undefined;
  // What drives in a lane: a tram on rails, a bus in a bus lane, and a car elsewhere. What drives has someone at the
  // wheel, except what drives itself.
  // Where the street says `lights`, a car or a bus that drives has its lights on, and its name says so: `lit`, or
  // `braking` while it brakes, when its tail lamps are its brake lamps.
  const lights = props.lights ?? 'off';
  if (!(streetLights as readonly unknown[]).includes(lights)) return fail('invalid-street', `${node}: lights must be one of ${streetLights.join(', ')}`);
  const drives = (lane: RoadLane, pick: number, braking = false): string => {
    const rails = lane.type === 'drive' && (lane.kind === 'tracks' || lane.kind === 'cable');
    if (rails) return (lane.kind === 'cable' ? 'tram:cablecar' : 'tram:streetcar') + ' -1';
    const shown = lights === 'off' ? '' : braking ? ' braking' : ' lit';
    if (lane.type === 'bus') return 'bus -1 driven' + shown;
    const variant = movingCars[Math.min(movingCars.length - 1, Math.floor(Math.max(0, pick) * movingCars.length))];
    return (variant[0] === 'robotaxi' || variant[0].includes(':') ? variant : [...variant, 'driven']).join(' ') + (variant[0].includes(':') ? '' : shown);
  };
  const fleet = (salt: number, time = 0, moving = true): Map<string, number[]> => {
    const out = new Map<string, number[]>(), from = seed + salt * 7919;
    if (crowd > 0) {
      // A place every few steps along each sidewalk, clear of the curb and what stands by it where the sidewalk is wide enough.
      const wide = typeof walk.width === 'number' ? walk.width : 3, near = Math.min(1.9, wide * 0.5), far2 = Math.max(near, wide - 0.5);
      (walked ? [1, -1] : [0]).forEach((side, s) => {
        for (let x = x0 + 2, i = 0; x < -x0 - 2; x += 3.2, i++) {
          if (!(chance(i, 81 + s, from) < crowd * 0.55)) continue;
          const [kind, coat, pose] = walkers[Math.floor(chance(i, 83 + s, from) * walkers.length)], key = `person:${kind} ${coat} ${pose}`;
          // Those who walk go one way or the other along the street, a little off true; those who stand face any way.
          const way = chance(i, 85 + s, from) < 0.5 ? 0 : Math.PI, turn = stands(kind, pose) ? chance(i, 87 + s, from) * 2 * Math.PI : way + (chance(i, 87 + s, from) - 0.5) * 0.3;
          const fx = Math.cos(turn), fz = Math.sin(turn);
          if (!out.has(key)) out.set(key, []);
          // Those who walk have gone on by `time`, and come round again from the other end.
          const gone = pace(kind, pose) * time, at = x + (chance(i, 89 + s, from) - 0.5) * 2;
          out.get(key)!.push(fz, 0, -fx, 0, 0, 1, 0, 0, fx, 0, fz, 0, gone ? round(at + Math.cos(way) * gone, x0 + 1, -x0 - 1) : at, side ? curb : 0, side ? side * (half + near + chance(i, 90 + s, from) * (far2 - near)) : (chance(i, 90, from) - 0.5) * Math.max(0, width - 0.9), 1);
        }
      });
    }
    if (!(parked > 0 || busy > 0)) return out;
    const { lanes, stalls, from: a, to: b } = ways ??= roadTraffic(road, node);
    const put = (variant: readonly (string | number)[], x: number, z: number, way: number, gone = 0): void => {
      const key = variant.join(' ');
      if (!out.has(key)) out.set(key, []);
      out.get(key)!.push(way, 0, 0, 0, 0, 1, 0, 0, 0, 0, way, 0, gone ? round(x + way * gone, a, b) : x, 0, z, 1);
    };
    stalls.forEach((stall, i) => {
      if (chance(i, 91, from) < parked) put(parkedCars[Math.floor(chance(i, 92, from) * parkedCars.length)], stall.x + (chance(i, 93, from) - 0.5) * 0.3, stall.z, stall.way);
    });
    lanes.forEach((lane, l) => {
      const rails = lane.type === 'drive' && (lane.kind === 'tracks' || lane.kind === 'cable'), bus = lane.type === 'bus' || rails, every = rails ? 70 : bus ? 40 : 16;
      if (!(moving && lane.way && (lane.type === 'drive' || bus) && busy > 0)) return;
      for (let x = a + every / 2, i = 0; x < b - every / 2 + 1e-9; x += every, i++) {
        if (chance(i, 94 + l, from) < busy * (bus ? 0.6 : 1)) put(drives(lane, chance(i, 95 + l, from)).split(' '), x + (chance(i, 96 + l, from) - 0.5) * (every - (rails ? 24 : bus ? 13 : 6)), (lane.z0 + lane.z1) / 2, lane.way, (rails ? speeds.tram : bus ? speeds.bus : speeds.car) * time);
      }
    });
    return out;
  };
  // A car, and a person who stands, is the same whatever the time: each is made once.
  const madeBefore = new Map<string, Made>();
  const car = (key: string, time = 0): Made => {
    const [name, , pose] = key.split(' '), still = time === 0 || !name.startsWith('person:') || pace(name.slice(7), pose ?? '') === 0;
    if (still && !madeBefore.has(key)) madeBefore.set(key, carOf(key, 0));
    return still ? madeBefore.get(key)! : carOf(key, time);
  };
  // Each says what it is made of, for a renderer that draws a fine surface: a car is paint, a person is not a wall.
  // At `realism fine` what is round on a car is rounder.
  const fine = props.realism === 'fine' ? { realism: 'fine' } : {};
  const of = (geometry: unknown, surface: string): Made => Object.freeze({ ...(geometry as object), surface }) as unknown as Made;
  // Cars have glass that is seen through, their seats behind it, unless the street says `glass tinted`.
  const panes = props.glass ?? 'clear';
  if (panes !== 'clear' && panes !== 'tinted') return fail('invalid-street', `${node}: glass must be one of clear, tinted`);
  const windows = new Map<string, Made>(), lamps2 = new Map<string, CarLights>();
  const carOf = (key: string, time: number): Made => {
    const [name, paint, pose] = key.split(' ');
    if (name.startsWith('person:')) return of(part('c3d::person').make({ kind: name.slice(7), ...(+paint >= 0 && { color: coats[+paint] }), ...(pose && { pose }), ...(time !== 0 && pace(name.slice(7), pose ?? '') > 0 && { travel: pace(name.slice(7), pose ?? '') * time }) }, node).geometry, 'soft');
    if (name.startsWith('tram:')) return of(part('c3d::tram').make({ kind: name.slice(5) }, node).geometry, 'paint');
    if (name.startsWith('moto:')) return of(part('c3d::motorcycle').make({ kind: name.slice(5), ...fine }, node).geometry, 'paint');
    // Who is aboard is the same each time for the same car: its driver, and sometimes one more.
    let sum = 0;
    for (const letter of key) sum = (sum * 31 + letter.charCodeAt(0)) >>> 0;
    const shown = key.split(' ').slice(2).find(word => word === 'lit' || word === 'braking');
    const built = part('c3d::car').make({ kind: name, ...fine, ...(+paint >= 0 && { color: carPaints[+paint] }), ...(panes === 'clear' && { glass: 'clear' }),
      ...(pose === 'driven' && { people: sum % 3 ? 1 : 2, seed: sum % 1000 }), ...(shown && { lights: 'on' }), ...(shown === 'braking' && { brake: 'on' }) }, node) as { geometry: Made; glass?: Made; headlights?: Made; tailLights?: Made; brakeLights?: Made; beams?: Places };
    if (panes === 'clear' && built.glass && (built.glass as unknown as { positions: number[] }).positions.length) windows.set(key, of(built.glass, 'clear'));
    if (shown) {
      // From dusk, its lamps come on with the first of the street's and all together, wherever it has driven to
      // (`dusk` 0, and `chance` 0 of a light). Its brake lamps are lit whenever it brakes, at noon too.
      const dusk = lights === 'dusk', face = (mesh: Made | undefined, by: boolean): Made | undefined => (mesh?.indices.length ? by ? { ...mesh, dusk: 0 } : mesh : undefined);
      // One light for a pair of lamps: a street has many cars and a picture is lit by few lights, and a pace
      // ahead of the car the two beams of a pair lie over one another.
      const joined = (which: Places['points']): Places['points'] => (which.length ? [{
        ...which[0], position: [0, 1, 2].map(axis => which.reduce((sum, one) => sum + one.position[axis], 0) / which.length) as Vec3,
        intensity: which.reduce((sum, one) => sum + (one.intensity ?? 0), 0), ...(dusk && { dusk: 1, chance: 0 }),
      }] : []);
      const thrown = built.beams?.points ?? [], dipped = (one: Places['points'][number]): boolean => (one as { pattern?: string }).pattern === 'dipped';
      lamps2.set(key, {
        head: face(built.headlights, dusk), tail: face(built.tailLights, dusk), brake: face(built.brakeLights, false),
        beams: [...joined(thrown.filter(dipped)), ...(shown === 'braking' ? joined(thrown.filter(one => !dipped(one))).map(one => ({ ...one, intensity: (one.intensity ?? 0) * BRAKE_ON_ROAD })) : [])],
      });
    }
    return of(built.geometry, 'paint');
  };
  const glass = (key: string): Made | undefined => { car(key); return windows.get(key); };
  const lit = (key: string): CarLights | undefined => { car(key); return lamps2.get(key); };
  // A street of a junction has what is strung along it from the junction too, which knows which way each street lies.
  const strings = (flip: boolean, lead: number): Strung[] => strung.flatMap(one => one(flip, lead));
  if (once) {
    for (const one of strings(false, 0)) {
      standing.push({ geometry: one.geometry, matrices: one.matrices, tall: true });
      if (one.lantern) lanterns.push({ geometry: one.lantern, matrices: one.matrices });
      lamps.points.push(...one.lights);
      fittings.points.push(...one.fits);
    }
  }
  return { ground: made(all), standing, lanterns, trees: places, lamps, fittings, road, ...(walked && { walk }), width, far, fleet, busy, drives, car, glass, lit, strings };
}

/**
 * A whole street of a kind, along x and `length` long, with the middle of its road at z = 0: the road, a sidewalk
 * each side, and what stands along it. `trees` are places for trees, `lamps` where its lights are, and `fittings`
 * and `signals` what light each of them is: join one `light` to `fittings` and every lamp of the street is lit as
 * itself from dusk, and another to `signals` and so is every signal, all day. With `lights` what drives has its
 * lights on (`carLights`): `headlights`, `tailLights` and `brakeLights` are meshes to make glow, and `beams` what
 * light they throw, for a third `light`.
 */
export function streetOf(props: Props, node: string, kinds: StreetKinds = streetKinds, parts: readonly StreetPart[] = standingParts): { geometry: unknown; lanterns: unknown; trees: Places; lamps: Places; fittings: Places; signals: Places; headlights: unknown; tailLights: unknown; brakeLights: unknown; beams: Places } {
  const built = streetBuilt(props, node, kinds, parts), { ground, lanterns, trees, lamps, far } = built;
  const time = props.time ?? 0;
  if (typeof time !== 'number' || !Number.isFinite(time)) return fail('invalid-street', `${node}: time must be a number of seconds`);
  // Its cars and its people, where they are at `time`.
  const fleet = [...built.fleet(0, time)];
  const standing = [...built.standing, ...fleet.map(([key, matrices]) => ({ geometry: built.car(key, time), matrices, tall: false })),
    ...fleet.flatMap(([key, matrices]) => { const glass = built.glass(key); return glass ? [{ geometry: glass, matrices, tall: false }] : []; })];
  const drawn = (which: readonly Drawn[]): unknown[] => which.map(({ geometry, matrices }) => ({ kind: 'instances', matrices, geometry }));
  const full = { kind: 'merge', geometries: [ground, ...drawn(standing)] };
  return {
    // From beyond `far` only the ground and what stands tall is drawn.
    geometry: far > 0 ? { kind: 'lod', levels: [{ distance: 0, geometry: full }, { distance: far, geometry: { kind: 'merge', geometries: [ground, ...drawn(standing.filter(one => one.tall))] } }] } : full,
    lanterns: { kind: 'merge', geometries: drawn(lanterns) },
    trees, lamps, ...lampsAndSignals(built.fittings), ...carLights(fleet.map(([key, matrices]) => [built.lit(key), matrices])),
  };
}
