import { type ContextValues, type ExtensionNodeType, fail, freeze } from '@constructive-3d/core';

import { type Baked, bakePattern } from './pattern.js';
import { seaState } from './sea-state.js';
import { type WaterDefinition, type WaterKinds, waterKinds, type Wave } from './water-kinds.js';

export const waterDefaults = { width: 40, depth: 40, level: 0, cuts: 64, calm: 1, seed: 0, resolution: 256, wind: 0, windSpeed: 0, fetch: 0 };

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
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], colors: number[] = [], indices: number[] = [];
  for (let j = 0; j <= along; j++) {
    for (let i = 0; i <= across; i++) {
      const x = (i / across - 0.5) * width, z = (j / along - 0.5) * depth;
      // The edge stays where it is, so the water meets its banks: the waves grow over the first cut in from it.
      const edge = (i === 0 || j === 0 || i === across || j === along) && built.length ? 0 : 1;
      const { position, normal } = waveAt(built, x, z, time, calm * edge, wind, groups);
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
      { name: 'kind', type: 'string', default: 'lake' }, { name: 'definition', type: 'object' }, { name: 'params', type: 'object' }, { name: 'colors', type: 'object' },
      ...Object.entries(waterDefaults).map(([name, value]) => ({ name, type: 'number' as const, default: value })),
    ],
    evaluate: ({ path, props, inputs }) => evaluateWater(path, props, typeof inputs.time === 'number' ? inputs.time : 0, kinds),
  }];
}
