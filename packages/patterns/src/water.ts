import { type ContextValues, type ExtensionNodeType, fail, freeze } from '@constructive-3d/core';

import { type Baked, bakePattern } from './pattern.js';
import { seaState } from './sea-state.js';
import { type WaterDefinition, type WaterKinds, waterKinds, type Wave } from './water-kinds.js';

export const waterDefaults = { width: 40, depth: 40, level: 0, cuts: 64, calm: 1, seed: 0, resolution: 256, wind: 0, windSpeed: 0, fetch: 0, slope: 0.03, rain: 0 };

// Held once: looked up for every corner, the global is many times slower where globals are wrapped, as under a test runner.
const math = Math;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const bakes = new WeakMap<WaterKinds, Map<string, Baked>>();
const gravity = 9.81;
/** 0 below `from`, 1 above `to`, and a smooth rise between. */
const smooth = (from: number, to: number, value: number): number => { const t = math.min(1, math.max(0, (value - from) / (to - from))); return t * t * (3 - 2 * t); };

/** How steep a set of waves is: the root mean square of the surface's slope under them. A train of height h and wave number k has slopes of mean square (k h)^2 / 2. */
const steepness = (waves: readonly Wave[], calm: number): number => math.sqrt(waves.reduce((sum, wave) => sum + (math.PI * 2 / wave.length * wave.height * calm) ** 2 / 2, 0));

/** A smooth number from 0 to 1 that differs from place to place, and is the same for the same place and `seed`. */
function drift(x: number, y: number, seed: number): number {
  const hash = (i: number, j: number): number => { const s = math.sin(i * 127.1 + j * 311.7 + seed * 74.7) * 43758.5453; return s - math.floor(s); };
  const i = math.floor(x), j = math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v;
}

/**
 * Where a corner of the level surface is carried by the waves at a time, and which way the surface faces there.
 *
 * The surface is a sum of trains of waves (the linear theory of water waves: each train runs on its own, and on deep
 * water a train of wave number k runs at the speed sqrt(g / k), so long waves outrun short ones). Each train is
 * trochoidal: the water is drawn toward the crest as well as lifted, which is what makes crests narrow and troughs
 * wide (Gerstner's wave). With `groups` a train is not one height everywhere: it is higher in some places than in
 * others, and those places travel at half the wave's own speed, which is the speed a group of deep-water waves
 * travels at. That is what keeps the crests from running in ruled lines from edge to edge.
 */
export function waveAt(waves: readonly Wave[], x: number, z: number, time: number, calm = 1, turn = 0, groups = 0): { position: [number, number, number]; normal: [number, number, number] } {
  let px = x, py = 0, pz = z, nx = 0, ny = 1, nz = 0, index = 0;
  for (const wave of waves) {
    const k = math.PI * 2 / wave.length, bearing = (wave.toward + turn) * math.PI / 180;
    // A compass bearing: north is -z and east is +x.
    const dx = math.sin(bearing), dz = -math.cos(bearing);
    // Deep water: a longer wave runs faster.
    const speed = math.sqrt(gravity / k) * (wave.speed ?? 1), phase = k * (dx * x + dz * z - speed * time);
    // A group is some five waves long and eight wide.
    const group = groups > 0 ? 1 + groups * 0.8 * (2 * drift((dx * x + dz * z - speed * 0.5 * time) / (wave.length * 5), (dx * z - dz * x) / (wave.length * 8), index) - 1) : 1;
    const height = wave.height * calm * group;
    index++;
    // How far the water is drawn toward each crest, as a share of the wave's height, which sharpens the crest: never
    // so far that the surface folds over.
    const steep = math.min(wave.steep ?? 0.7, 1 / (k * math.max(height, 1e-9) * waves.length)), sin = math.sin(phase), cos = math.cos(phase);
    px += steep * height * dx * cos; pz += steep * height * dz * cos; py += height * sin;
    nx -= dx * k * height * cos; nz -= dz * k * height * cos; ny -= steep * k * height * sin;
  }
  const length = math.hypot(nx, ny, nz);
  return { position: [px, py, pz], normal: [nx / length, ny / length, nz / length] };
}

/** The edges of a water that can be a shore, by the compass (north is -z, east is +x). */
export const shoreSides = ['none', 'north', 'south', 'east', 'west'] as const;

/** One train of waves as it comes in over a bed that shelves: what it is at each of a row of stations from deep water to the waterline. */
interface Shoaling {
  readonly wave: Wave; readonly k0: number; readonly turns: number; readonly along: number; readonly inward: number;
  /** At each station: its wave number, the part of that toward the shore, its phase gained from the far edge, and how its height has grown. */
  readonly k: Float64Array; readonly toward: Float64Array; readonly phase: Float64Array; readonly grown: Float64Array;
}
/** A water's shore: which way it lies, how its bed shelves, how far the swash runs, and its waves as they come in. */
export interface Shore {
  /** Toward the shore, in x and z. */
  readonly to: readonly [number, number];
  /** From the shore's edge of the water to the far edge. */
  readonly reach: number;
  /** How steeply the bed rises: 0.03 is one in thirty-three. */
  readonly slope: number;
  /** How far up the beach the water runs, from the still waterline to the edge of the water. */
  readonly swash: number;
  /** The seconds between one wave and the next. */
  readonly period: number;
  readonly trains: readonly Shoaling[];
}
const stations = 64, shallowest = 0.03;

/**
 * The waves of a water as they come in to a shore along one of its edges, over a bed that rises evenly to it.
 *
 * A wave keeps its period as the water shoals, and so it must shorten: its wave number k answers
 * (2 pi / T)^2 = g k tanh(k d) at depth d (the dispersion of the linear theory; here by Eckart's approximation of
 * 1952, k = k0 / sqrt(tanh(k0 d)), within a twentieth). A shorter wave is a slower one, so the end of a crest nearer
 * the shore falls behind and the crest swings round to lie along the beach: the part of k along the shore stays
 * what it was (Snell's law). The energy a wave carries toward the shore is kept, and it travels slower in the
 * shallows, so the wave grows: by the square root of how much slower its groups travel (shoaling) and of how much it
 * has turned (refraction). It cannot grow for ever: a wave breaks when it is about 0.78 of the depth high (McCowan,
 * 1894), and from there in it is a bore that falls with the depth. Up the beach from the waterline the water runs a
 * distance that goes with the root of the wave's height times its length (Hunt, 1959).
 */
export function shoreOf(waves: readonly Wave[], side: string, width: number, depth: number, slope: number, calm = 1, turn = 0): Shore {
  const to: [number, number] = side === 'north' ? [0, -1] : side === 'south' ? [0, 1] : side === 'east' ? [1, 0] : [-1, 0];
  const reach = to[0] ? width : depth;
  let squares = 0, highest: Wave | undefined;
  for (const wave of waves) { squares += (wave.height * calm) ** 2; if (!highest || wave.height > highest.height) highest = wave; }
  const swash = highest ? math.min(math.max(math.sqrt(2 * math.sqrt(squares) * highest.length), 0.3), reach * 0.3) : 0;
  const trains = waves.map((wave): Shoaling => {
    const k0 = math.PI * 2 / wave.length, bearing = (wave.toward + turn) * math.PI / 180, dx = math.sin(bearing), dz = -math.cos(bearing);
    const turns = math.sqrt(gravity * k0) * (wave.speed ?? 1), inward = dx * to[0] + dz * to[1], along = k0 * (-dx * to[1] + dz * to[0]);
    const k = new Float64Array(stations + 1), toward = new Float64Array(stations + 1), phase = new Float64Array(stations + 1), grown = new Float64Array(stations + 1);
    const out = (i: number): number => swash + (reach - swash) * (i / stations) ** 2;
    for (let i = stations; i >= 0; i--) {
      const deep = math.max(slope * (out(i) - swash), shallowest);
      k[i] = k0 / math.sqrt(math.tanh(k0 * deep));
      toward[i] = (inward < 0 ? -1 : 1) * math.sqrt(math.max(k[i] * k[i] - along * along, (0.1 * k[i]) ** 2));
      phase[i] = i === stations ? 0 : phase[i + 1] + 0.5 * (toward[i] + toward[i + 1]) * (out(i + 1) - out(i));
      // How fast its groups travel here, against deep water: half the wave's speed there, the wave's own in the shallows.
      const twice = 2 * k[i] * deep, groups = (turns / k[i]) * 0.5 * (1 + (twice > 30 ? 0 : twice / math.sinh(twice)));
      const shoaled = math.min(2.5, math.max(0.5, math.sqrt(turns / (2 * k0) / groups)));
      const turned = math.sqrt(math.min(1, math.abs(inward) / math.max(math.abs(toward[i]) / k[i], 0.05)));
      // A wave that runs out to sea was never raised by this beach: it is let go as the water shoals.
      grown[i] = inward < 0 ? math.tanh(k0 * deep) : shoaled * turned;
    }
    return { wave, k0, turns, along, inward, k, toward, phase, grown };
  });
  return { to, reach, slope, swash, period: highest ? math.PI * 2 / (math.sqrt(gravity * math.PI * 2 / highest.length) * (highest.speed ?? 1)) : 0, trains };
}

/**
 * Where a corner of the surface is carried at a time by waves coming in to a shore, which way the surface faces
 * there, how deep the water is (less than 0 up the beach, where the surface is level) and how much of the waves'
 * height has been lost to breaking, 0 to 1. `square` is how big the squares of the surface are: a wave too short
 * for them is left out, as in `waveAt`.
 */
export function shoreAt(shore: Shore, x: number, z: number, time: number, calm = 1, square = 0, groups = 0): { position: [number, number, number]; normal: [number, number, number]; depth: number; broken: number } {
  const [sx, sz] = shore.to, out = shore.reach / 2 - (x * sx + z * sz), deep = shore.slope * (out - shore.swash);
  if (deep <= 0 || !shore.trains.length) return { position: [x, 0, z], normal: [0, 1, 0], depth: deep, broken: 0 };
  const at = math.sqrt((out - shore.swash) / (shore.reach - shore.swash)) * stations, i = math.min(stations - 1, math.floor(at)), f = at - i;
  const heights: number[] = [];
  let squares = 0, index = 0;
  for (const train of shore.trains) {
    const { wave } = train, k = train.k[i] + (train.k[i + 1] - train.k[i]) * f;
    // The way it ran in deep water: its groups are placed by that.
    const dx = -sz * train.along / train.k0 + sx * train.inward, dz = sx * train.along / train.k0 + sz * train.inward;
    const group = groups > 0 ? 1 + groups * 0.8 * (2 * drift((dx * x + dz * z - train.turns / train.k0 * 0.5 * time) / (wave.length * 5), (dx * z - dz * x) / (wave.length * 8), index) - 1) : 1;
    const height = wave.height * calm * group * (train.grown[i] + (train.grown[i + 1] - train.grown[i]) * f);
    // What breaks is the wave as it is; what is built is as much of it as the squares can carry.
    heights.push(height * (square > 0 ? 1 - smooth(0.2, 0.3, square * k / (math.PI * 2)) : 1));
    squares += height * height;
    index++;
  }
  // Together they are no higher than the depth lets a wave stand: what is over that has broken.
  const high = 2 * math.sqrt(squares), kept = high > 0 ? math.min(1, 0.78 * deep / high) : 1;
  let px = x, py = 0, pz = z, nx = 0, ny = 1, nz = 0;
  shore.trains.forEach((train, which) => {
    const height = heights[which] * kept;
    if (!(height > 0)) return;
    const k = train.k[i] + (train.k[i + 1] - train.k[i]) * f, toward = train.toward[i] + (train.toward[i + 1] - train.toward[i]) * f;
    const size = math.hypot(toward, train.along), dx = (toward * sx - train.along * sz) / size, dz = (toward * sz + train.along * sx) / size;
    const phase = train.along * (-x * sz + z * sx) + train.k0 * train.inward * -shore.reach / 2 + train.phase[i] + (train.phase[i + 1] - train.phase[i]) * f - train.turns * time;
    // In the shallows a crest is steeper and narrower still.
    const steep = math.min((train.wave.steep ?? 0.7) + 0.5 * (1 - math.tanh(train.k0 * deep)), 1 / (k * height * shore.trains.length)), sin = math.sin(phase), cos = math.cos(phase);
    px += steep * height * dx * cos; pz += steep * height * dz * cos; py += height * sin;
    nx -= dx * k * height * cos; nz -= dz * k * height * cos; ny -= steep * k * height * sin;
  });
  const length = math.hypot(nx, ny, nz);
  return { position: [px, py, pz], normal: [nx / length, ny / length, nz / length], depth: deep, broken: 1 - kept };
}

function evaluateWater(path: string, props: ContextValues, time: number, kinds: WaterKinds): ContextValues {
  const invalid = (message: string): never => fail('invalid-water', `${path}: ${message}`);
  const { kind = 'lake', definition } = props;
  if (definition === undefined && (typeof kind !== 'string' || !Object.hasOwn(kinds, kind))) return invalid('kind must be one of ' + Object.keys(kinds).join(', '));
  const chosen = (definition ?? kinds[kind as string]) as unknown as WaterDefinition;
  if (!isRecord(chosen) || !isRecord(chosen.surface)) return invalid('definition must be an object with a surface: a pattern (see the specification)');
  const number = (name: keyof typeof waterDefaults, least: number, most: number): number => {
    const value = props[name] ?? waterDefaults[name];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < least || value > most) return invalid(`${name} must be a number from ${least} to ${most}`);
    return value;
  };
  const width = number('width', 0.01, 100000), depth = number('depth', 0.01, 100000), level = number('level', -100000, 100000), calm = number('calm', 0, 10);
  const cuts = math.round(number('cuts', 1, 256)), seed = number('seed', -2147483648, 2147483647), resolution = number('resolution', 4, 1024), wind = number('wind', -360, 720);
  if (!Number.isFinite(time)) return invalid('time must be a number');
  // With a wind that blows (`windSpeed`), the waves, the roughness and the foam are the sea that wind raises, running
  // the way the kind's water runs; without, they are the kind's own.
  const blowing = number('windSpeed', 0, 40), fetch = number('fetch', 0, 1e7);
  const sea = blowing > 0 ? seaState(blowing, fetch, isRecord(chosen.flow) && Number.isFinite(chosen.flow.toward) ? chosen.flow.toward : 90) : undefined;
  const waves = sea ? sea.waves : chosen.waves ?? [];
  if (!Array.isArray(waves) || !waves.every(wave => isRecord(wave) && [wave.length, wave.height, wave.toward].every(Number.isFinite) && (wave.length as number) > 0 && (wave.height as number) >= 0)) {
    return invalid('waves must each have a length above 0, a height and a bearing they run toward');
  }
  let kept = bakes.get(kinds);
  if (!kept) bakes.set(kinds, kept = new Map());
  const which = JSON.stringify([definition === undefined ? kind : chosen.surface, seed, resolution, props.params, props.colors]);
  let baked = kept.get(which);
  if (!baked) {
    baked = bakePattern(chosen.surface, {
      resolution, seed, ...(props.params !== undefined && { params: props.params as Record<string, unknown> }), ...(props.colors !== undefined && { colors: props.colors as Record<string, unknown> }),
    }, path);
    if (kept.size >= 16) kept.delete(kept.keys().next().value!);
    kept.set(which, baked);
  }
  // The ripples slide with the flow; the waves run on their own bearings. `wind` turns both.
  const flow = chosen.flow ?? { speed: 0, toward: 0 }, bearing = (flow.toward + wind) * math.PI / 180;
  const slideX = math.sin(bearing) * flow.speed * time, slideZ = -math.cos(bearing) * flow.speed * time;
  const across = math.max(1, math.round(cuts * math.min(1, width / depth))), along = math.max(1, math.round(cuts * math.min(1, depth / width)));
  // The surface is built of squares, and a wave shorter than two of them cannot be built: its crests would fall
  // between the corners and come out as blotches, and one only three squares long is built in facets that show in
  // every highlight. A wave is built in full where five squares or more span it, less as it shortens, and not at all
  // under three and a third. What is left out is still there as the ripples a renderer draws, which take over from
  // the length the squares stop at (\`square\`), and as roughness (\`unbuilt\`).
  const square = math.max(width / across, depth / along), groups = math.min(1, math.max(0, chosen.groups ?? 0.6));
  const built = waves.map(wave => ({ ...wave, height: wave.height * (1 - smooth(0.2, 0.3, square / wave.length)) })).filter(wave => wave.height > 0);
  // How hard it is raining on it.
  const rain = number('rain', 0, 1);
  // What it mirrors: the sky, from the light the scene is lit by; or the scene, which a renderer then draws a second time.
  const mirror = props.mirror ?? 'sky';
  if (mirror !== 'sky' && mirror !== 'scene') return invalid('mirror must be one of sky, scene');
  // With a shore, one edge of the water is a beach: the bed rises to it, and the waves come in over the bed.
  const side = props.shore ?? 'none';
  if (typeof side !== 'string' || !(shoreSides as readonly string[]).includes(side)) return invalid('shore must be one of ' + shoreSides.join(', '));
  const bedSlope = number('slope', 0.002, 1);
  if (chosen.bed !== undefined && !(typeof chosen.bed === 'string' && /^#[0-9a-fA-F]{6}$/.test(chosen.bed))) return invalid('bed must be a colour as #rrggbb');
  const shore = side === 'none' ? undefined : shoreOf(waves, side, width, depth, bedSlope, calm, wind), shelving: number[] = [];
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], colors: number[] = [], indices: number[] = [];
  for (let j = 0; j <= along; j++) {
    for (let i = 0; i <= across; i++) {
      const x = (i / across - 0.5) * width, z = (j / along - 0.5) * depth;
      // The edge stays where it is, so the water meets its banks: the waves grow over the first cut in from it.
      const edge = (i === 0 || j === 0 || i === across || j === along) && built.length ? 0 : 1;
      const come = shore && shoreAt(shore, x, z, time, edge, square, groups);
      const { position, normal } = come ?? waveAt(built, x, z, time, calm * edge, wind, groups);
      if (come) shelving.push(+come.depth.toFixed(4), +come.broken.toFixed(4));
      positions.push(position[0], level + position[1], position[2]);
      normals.push(...normal);
      uvs.push((x - slideX) / baked.size, -(z - slideZ) / baked.size);
      colors.push(1, 1, 1);
    }
  }
  for (let j = 0; j < along; j++) {
    for (let i = 0; i < across; i++) {
      const at = j * (across + 1) + i;
      indices.push(at, at + across + 1, at + across + 2, at, at + across + 2, at + 1);
    }
  }
  const mean = baked.roughness ? baked.roughness.pixels[0] / 255 : 0.08;
  return freeze({
    geometry: {
      primitive: 'mesh', positions, indices, normals, colors, uvs, smooth: true, image: baked.image, ...(baked.normal && { normalImage: baked.normal }),
      // How sharply it mirrors: a number, since the whole surface is one.
      // A shore: for each corner how deep the water is there (less than 0 up the beach) and how much of the waves
      // has broken; and for the whole of it the bed's slope, how far the swash runs, the waves' period, the way the
      // shore lies in x and z, and the colour of the bed.
      ...(shore && { shore: shelving, beach: [shore.slope, +shore.swash.toFixed(4), +shore.period.toFixed(4), ...shore.to], bed: [1, 3, 5].map(at => +((parseInt((chosen.bed ?? '#c9b383').slice(at, at + 2), 16) / 255) ** 2.2).toFixed(4)) }),
      ...(mirror === 'scene' && { mirror }), ...(rain > 0 && { rain }),
      roughness: mean, water: true, level, square: +square.toFixed(6), slope: +steepness(built, calm).toFixed(6),
      // What was too short to build is not seen as shape anywhere, and is only ever a rougher mirror.
      unbuilt: +math.sqrt(math.max(0, steepness(waves, calm) ** 2 - steepness(built, calm) ** 2)).toFixed(6), toward: +((((flow.toward + wind) % 360) + 360) % 360).toFixed(3), spread: math.min(1, math.max(0, chosen.spread ?? 0.5)), swell: +(built.reduce((sum, wave) => sum + wave.height, 0) * calm).toFixed(6), chop: math.min(1, math.max(0, (sea ? sea.chop : chosen.chop ?? 0.5) * math.min(calm, 2))), ...((sea ? sea.foam : chosen.foam) && { foam: math.min(1, (sea ? sea.foam : chosen.foam!) * math.min(calm, 2)) }),
    },
    // Water with no ripples gives a level relief, as a pattern with none does.
    image: baked.image, normal: baked.normal ?? { width: 1, height: 1, pixels: [128, 128, 255, 255], repeat: true },
  }) as unknown as ContextValues;
}

/**
 * `water`: a surface of water of a kind, `width` by `depth` at `level`, moved by the kind's waves at the node's
 * `time`. Its geometry carries the water's colour and ripples as images and how sharply it mirrors as `roughness`.
 */
export function waterNodeTypes(kinds: WaterKinds = waterKinds): ExtensionNodeType[] {
  return [{
    type: 'c3d::water', inputs: [{ name: 'time', type: 'number' as const }], outputs: ['geometry', 'image', 'normal'].map(output => ({ name: output, type: 'object' as const })),
    props: [
      { name: 'kind', type: 'string', default: 'lake' }, { name: 'definition', type: 'object' }, { name: 'params', type: 'object' }, { name: 'colors', type: 'object' }, { name: 'shore', type: 'string', default: 'none' }, { name: 'mirror', type: 'string', default: 'sky' },
      ...Object.entries(waterDefaults).map(([name, value]) => ({ name, type: 'number' as const, default: value })),
    ],
    evaluate: ({ path, props, inputs }) => evaluateWater(path, props, typeof inputs.time === 'number' ? inputs.time : 0, kinds),
  }];
}
