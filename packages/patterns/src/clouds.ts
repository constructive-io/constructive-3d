import { type ContextValues, type ExtensionNodeType, fail, freeze } from '@constructive-3d/core';

import { type CloudKinds, cloudKinds, type CloudLayer, cloudLayer, cloudLayerLimits } from './cloud-kinds.js';
import { type Baked, bakePattern, type PatternDefinition, type PatternImage } from './pattern.js';

/** One of a layer's numbers for each of the kinds that says it: read from the kinds, which are where it is written. */
const said = (name: keyof CloudLayer): Readonly<Record<string, number>> =>
  Object.freeze(Object.fromEntries(Object.entries(cloudKinds).flatMap(([kind, { layer }]) => layer?.[name] === undefined ? [] : [[kind, layer[name]!]])));
/** How high each kind of cloud floats, in scene units, where `height` is left as it comes. */
export const cloudHeights = said('height');
/** How much of each kind holds to the horizon, where `horizon` is left as it comes. */
export const cloudHorizons = said('horizon');
/** How deep each kind is, base to top, in scene units, where `depth` is left as it comes. */
export const cloudDepths = said('depth');
/** How much light a kind stops, against the common run of cloud, where that is not 1. */
export const cloudDensities = said('density');
/** How many pixels across a kind's image is, where 256 is too few. */
export const cloudResolutions = said('resolution');
/** How heaped each kind is, where `heap` is left as it comes. */
export const cloudHeaps = said('heap');
export const cloudDefaults = { height: -1, reach: 40, softness: -1, coverage: -1, scale: 1, seed: 0, resolution: -1, wind: 270, speed: 0, opacity: 1, horizon: -1, depth: -1, heap: -1, density: -1, fall: -1, shear: -1, veer: -1, fuzz: -1, lens: -1, roll: -1, mist: -1, glow: 1, wisps: 0 };
/**
 * Past its reach a layer that holds to the horizon goes on, level, by these multiples of its reach; then it drops
 * below the horizon. (As far as that: looked down on from a height, a layer's edge lies under the horizon by that
 * height over how far off the edge is. A fog that ended a thousand kilometres out left a row of sky between its
 * edge and the horizon from 1,800 m up, and two or three from an aeroplane's height.)
 */
export const CLOUD_RINGS = [1.6, 2.5, 12, 150, 2000, 25000];

/** How many places along its fall a trail of ice is worked out at. */
const AGES = 96;
/**
 * How much ice there is, by how far it has fallen (0 where it forms, 1 where it is gone): the crystals grow as they
 * fall through the moist air under the cell that made them, and waste away in the dry air under that.
 */
export const iceLeft = (fallen: number): number => Math.sqrt(fallen) * (1 - fallen) ** 0.7;
/**
 * Where ice that has fallen a share of its whole fall lies from the cell it fell from, as a share of the whole
 * trail. The wind it falls into is slower by so much for each unit it falls, so it is left behind by the square
 * of its fall; and the wind turns, so the trail hooks.
 */
export function iceDrawn(fallen: number, trail: readonly [number, number], veer: number): [number, number] {
  const turn = -veer * fallen, c = Math.cos(turn), s = Math.sin(turn), far = fallen * fallen;
  return [(c * trail[0] - s * trail[1]) * far, (s * trail[0] + c * trail[1]) * far];
}
const trails = new WeakMap<PatternImage, Map<string, PatternImage>>();
/**
 * A sheet of falling ice seen from straight underneath: `sources` is where the ice forms, and each place of what
 * is returned looks up through every height of the fall at the ice drawn out to there. `trail` is the whole
 * trail on the image, in tiles (u, v); `veer` in radians.
 */
export function iceTrails(sources: PatternImage, trail: readonly [number, number], veer: number): PatternImage {
  const key = [trail[0].toFixed(5), trail[1].toFixed(5), veer.toFixed(4)].join(' ');
  let kept = trails.get(sources);
  if (!kept) trails.set(sources, kept = new Map());
  const found = kept.get(key);
  if (found) return found;
  const { width, height } = sources, ages: [number, number, number][] = [];
  let whole = 0, done: number[] | undefined;
  // (At even steps along the trail, which are uneven steps down the fall: the trail is then drawn without gaps.)
  for (let i = 0; i < AGES; i++) {
    const fallen = Math.sqrt((i + 0.5) / AGES), [u, v] = iceDrawn(fallen, trail, veer), left = iceLeft(fallen) / (2 * fallen);
    ages.push([u * width, v * height, left]);
    whole += left;
  }
  const wrap = (at: number, size: number): number => ((at % size) + size) % size;
  // (Worked out when it is first drawn, as a pattern's own image is.)
  const run = (): number[] => {
    if (done) return done;
    const { pixels } = sources, out = new Array<number>(pixels.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0;
        for (const [du, dv, left] of ages) {
          const fx = x - du, fy = y - dv, x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
          const a = wrap(x0, width), b = wrap(x0 + 1, width), c = wrap(y0, height) * width, d = wrap(y0 + 1, height) * width;
          sum += left * ((pixels[(c + a) * 4 + 3] * (1 - tx) + pixels[(c + b) * 4 + 3] * tx) * (1 - ty) + (pixels[(d + a) * 4 + 3] * (1 - tx) + pixels[(d + b) * 4 + 3] * tx) * ty);
        }
        const at = (y * width + x) * 4;
        out[at] = pixels[at]; out[at + 1] = pixels[at + 1]; out[at + 2] = pixels[at + 2];
        // (Ice all the way up the fall would stop this share of the light: see the renderer's own sum.)
        out[at + 3] = Math.round(255 * (1 - Math.exp(-ICE_STOPS * sum / whole / 255)));
      }
    }
    return done = Object.freeze(out) as number[];
  };
  const made = Object.defineProperty({ width, height, repeat: true } as PatternImage, 'pixels', { get: run, enumerable: false });
  if (kept.size >= 4) kept.delete(kept.keys().next().value!);
  kept.set(key, made);
  return made;
}
/** How much light a fall full of ice stops, seen from underneath, for a layer of density 1: an optical depth. */
export const ICE_STOPS = 4.5;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const bakes = new WeakMap<CloudKinds, Map<string, Baked>>();
/** How finely the layer is cut: a renderer may bend it, and each piece of it must stay small. */
const cuts = 24;

/** The light a town sends up for each of its lamps, in a scene's units: the lamp's own off the street, and the windows, signs and cars about it. */
export const LAMP_UP = 250;
/** The colour of a lamp that does not say its own: sodium and warm white together. */
const LAMP_COLOUR = [1, 0.74, 0.46];
/** How many pixels across the picture of that light is, at most. */
const GLOW_SIZE = 128;

/** The light under a layer of cloud: a square picture of it, where the square is (its middle x and z, and how far it reaches each way), and what its brightest pixel stands for. */
export interface CloudGlow { readonly width: number; readonly height: number; readonly pixels: number[]; readonly region: readonly [number, number, number]; readonly peak: number }

/**
 * The light that lamps on the ground throw up on the base of a layer of cloud, as a picture of the base seen from
 * above (x to the right, z down). A lamp lights the base as a small patch of lit ground under it does: at a place
 * `d` to the side of straight over it and `h` above it, `flux / (pi h^2) / (1 + (d / h)^2)^2`, which adds up over
 * the whole base to all the light it sends up. So a town is a soft patch as wide as the town and the cloud's
 * height together, a lone lamp nearly nothing, and where there are no lamps (the sea) it is dark.
 *
 * `lights` is points in any form a set of points comes in: a street's `lamps`, or any scatter of places. A point
 * may say its `color`. The picture's
 * pixels are the square roots of the light, each against the brightest, so the dim edge of a patch is not in steps.
 */
export function cloudGlow(lights: unknown, base: number, strength = 1): CloudGlow | undefined {
  // (Points come as a list, as a thing with a list of `points` or `samples`, or as a points primitive with
  // `vertices`; and each as three numbers or as a thing with a `position`, its colour beside it or in its `attributes`.)
  const points = Array.isArray(lights) ? lights : !isRecord(lights) ? [] : lights.primitive === 'points' && Array.isArray(lights.vertices) ? lights.vertices
    : Array.isArray(lights.points) ? lights.points : Array.isArray(lights.samples) ? lights.samples : [];
  const three = (value: unknown, least = -Infinity): value is number[] => Array.isArray(value) && value.length >= 3 && value.slice(0, 3).every(part => typeof part === 'number' && Number.isFinite(part) && part >= least);
  const lamps: { at: number[]; colour: number[] }[] = [];
  for (const point of points) {
    const at = isRecord(point) ? point.position : point;
    if (!three(at)) continue;
    const said = isRecord(point) ? point.color ?? (isRecord(point.attributes) ? point.attributes.color : undefined) : undefined;
    lamps.push({ at, colour: three(said, 0) ? said : LAMP_COLOUR });
  }
  if (!lamps.length || !(strength > 0)) return undefined;
  let west = Infinity, east = -Infinity, north = Infinity, south = -Infinity, ground = 0;
  for (const { at } of lamps) { west = Math.min(west, at[0]); east = Math.max(east, at[0]); north = Math.min(north, at[2]); south = Math.max(south, at[2]); ground += at[1] / lamps.length; }
  // The cloud is never taken to be nearer the lamps than a few storeys: a fog on the ground is lit as one just over the roofs.
  const over = Math.max(30, base - ground);
  const half = Math.max(east - west, south - north) / 2 + 4 * over, size = Math.min(GLOW_SIZE, Math.max(16, Math.ceil(4 * half / over))), pixel = 2 * half / size;
  // (Where a pixel is wider than the cloud is high, a lamp's patch is spread to a pixel: as much light, over more base.)
  const spread = Math.max(over, pixel), reach = Math.ceil(3 * spread / pixel);
  const x0 = (west + east) / 2 - half, z0 = (north + south) / 2 - half, light = new Float64Array(size * size * 3);
  for (const { at, colour } of lamps) {
    const column = (at[0] - x0) / pixel - 0.5, row = (at[2] - z0) / pixel - 0.5, flux = strength * LAMP_UP / (Math.PI * spread * spread);
    for (let j = Math.max(0, Math.floor(row) - reach); j <= Math.min(size - 1, Math.ceil(row) + reach); j++) {
      for (let i = Math.max(0, Math.floor(column) - reach); i <= Math.min(size - 1, Math.ceil(column) + reach); i++) {
        const aside = ((i - column) ** 2 + (j - row) ** 2) * pixel * pixel / (spread * spread), lit = flux / (1 + aside) ** 2, k = (j * size + i) * 3;
        light[k] += lit * colour[0];
        light[k + 1] += lit * colour[1];
        light[k + 2] += lit * colour[2];
      }
    }
  }
  let peak = 0;
  for (const value of light) peak = Math.max(peak, value);
  if (!(peak > 0)) return undefined;
  const pixels: number[] = [];
  for (let k = 0; k < size * size; k++) pixels.push(Math.round(255 * Math.sqrt(light[k * 3] / peak)), Math.round(255 * Math.sqrt(light[k * 3 + 1] / peak)), Math.round(255 * Math.sqrt(light[k * 3 + 2] / peak)), 255);
  return { width: size, height: size, pixels, region: [(west + east) / 2, (north + south) / 2, half], peak: +peak.toPrecision(6) };
}

function evaluateClouds(path: string, props: ContextValues, time: number, kinds: CloudKinds, lights?: unknown): ContextValues {
  const invalid = (message: string): never => fail('invalid-clouds', `${path}: ${message}`);
  const { kind = 'cumulus', definition } = props;
  if (definition === undefined && (typeof kind !== 'string' || !Object.hasOwn(kinds, kind))) return invalid('kind must be one of ' + Object.keys(kinds).join(', '));
  const whole = definition ?? kinds[kind as string];
  if (!isRecord(whole)) return invalid('definition must be an object: a pattern with an alpha (see the specification)');
  // A kind is a pattern and the layer it makes. What the node leaves as it comes is the kind's; what the kind does
  // not say is as any layer is.
  const { layer: its = {}, ...chosen } = whole;
  if (!isRecord(its)) return invalid('layer must be an object');
  const layer: Record<string, number> = { ...cloudLayer };
  for (const [name, value] of Object.entries(its)) {
    if (!Object.hasOwn(cloudLayerLimits, name)) return invalid(`a layer has no '${name}': it has ${Object.keys(cloudLayerLimits).join(', ')}`);
    const [least, most] = cloudLayerLimits[name as keyof CloudLayer];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < least || value > most) return invalid(`layer.${name} must be a number from ${least} to ${most}`);
    layer[name] = value;
  }
  const number = (name: keyof typeof cloudDefaults, least: number, most: number): number => {
    const value = props[name] ?? cloudDefaults[name];
    if (typeof value !== 'number' || !Number.isFinite(value) || value < least || value > most) return invalid(`${name} must be a number from ${least} to ${most}`);
    return value;
  };
  // -1 is "as the kind comes": each floats at its own height.
  const own = (name: keyof CloudLayer): number => (props[name] ?? -1) === -1 ? layer[name] : number(name, ...cloudLayerLimits[name]);
  const height = own('height');
  const reach = number('reach', 1, 60), scale = number('scale', 0.05, 20), opacity = number('opacity', 0, 1);
  const horizon = own('horizon'), depth = own('depth'), heap = own('heap'), density = own('density');
  const fall = own('fall'), shear = own('shear'), veer = own('veer'), fuzz = own('fuzz'), lens = own('lens'), roll = own('roll'), mist = own('mist');
  const wind = number('wind', -360, 720), speed = number('speed', 0, 1000), seed = number('seed', -2147483648, 2147483647);
  const wisps = number('wisps', 0, 1);
  const lit = depth > 0 ? cloudGlow(lights, height, number('glow', 0, 1000)) : undefined;
  const resolution = own('resolution');
  if (!Number.isFinite(time)) return invalid('time must be a number');
  // Coverage and softness are the pattern's own unless set: -1 is "as the kind comes".
  const has = isRecord(chosen.params) ? chosen.params : {}, params: Record<string, unknown> = isRecord(props.params) ? { ...props.params } : {};
  for (const name of ['coverage', 'softness'] as const) {
    const value = props[name] ?? -1;
    if (typeof value !== 'number' || (value !== -1 && !(value >= 0 && value <= 1))) return invalid(`${name} must be a number from 0 to 1`);
    if (value !== -1 && Object.hasOwn(has, name)) params[name] = value;
  }
  let kept = bakes.get(kinds);
  if (!kept) bakes.set(kinds, kept = new Map());
  const which = JSON.stringify([definition === undefined ? kind : definition, seed, resolution, params, props.colors]);
  let baked = kept.get(which);
  if (!baked) {
    baked = bakePattern(chosen as unknown as PatternDefinition, { resolution, seed, params, ...(props.colors !== undefined && { colors: props.colors as Record<string, unknown> }) }, path);
    if (kept.size >= 16) kept.delete(kept.keys().next().value!);
    kept.set(which, baked);
  }
  // A level sheet at its height, reaching `reach` heights each way, cut into squares. The wind is where it blows
  // from, as a compass bearing (north is -z, east is +x); the image slides downwind with time.
  const tile = baked.size * scale, half = reach * height, toward = (wind + 180) * Math.PI / 180;
  // A sheet of falling ice. Ice falls a unit a second: fallen `fall`, it has been falling that many seconds into
  // wind slower by `shear` for each unit, and lies half of shear times fall squared upwind of where it formed.
  // The pattern is where it forms; the image the sheet carries is its trails seen from underneath, and the sheet
  // says what they are so that a renderer can draw them at their heights, hooked, and finer than an image can hold.
  // (With no shear it falls straight down, and is still a sheet of falling ice.)
  const falls = depth === 0 && fall > 0, drawn = falls ? Math.min(0.5 * shear * fall * fall, tile * 4) : 0;
  const trail: [number, number] = [-Math.sin(toward) * drawn || 0, Math.cos(toward) * drawn || 0];
  const image = falls ? iceTrails(baked.image, [trail[0] / tile, -trail[1] / tile], veer * Math.PI / 180) : baked.image;
  const slideX = Math.sin(toward) * speed * time, slideZ = -Math.cos(toward) * speed * time;
  const positions: number[] = [], uvs: number[] = [], normals: number[] = [], colors: number[] = [], indices: number[] = [];
  for (let j = 0; j <= cuts; j++) {
    for (let i = 0; i <= cuts; i++) {
      // Finer near the middle, where the sheet is overhead and nearest.
      const a = i / cuts * 2 - 1, b = j / cuts * 2 - 1, x = a * Math.abs(a) * half, z = b * Math.abs(b) * half;
      positions.push(x, height, z);
      uvs.push((x - slideX) / tile, -(z - slideZ) / tile);
      normals.push(0, -1, 0);
      colors.push(1, 1, 1);
    }
  }
  for (let j = 0; j < cuts; j++) {
    for (let i = 0; i < cuts; i++) {
      const at = j * (cuts + 1) + i;
      indices.push(at, at + 1, at + cuts + 2, at, at + cuts + 2, at + cuts + 1);
    }
  }
  // What it is toward the horizon, where a renderer thins the image away: nothing, or the layer seen so far off
  // that it is one colour, as solid as the layer is on the whole.
  let veil: number[] | undefined;
  if (horizon > 0) {
    const { pixels } = image, sum = [0, 0, 0, 0];
    for (let at = 0; at < pixels.length; at += 4) {
      const alpha = pixels[at + 3] / 255;
      sum[0] += pixels[at] * alpha; sum[1] += pixels[at + 1] * alpha; sum[2] += pixels[at + 2] * alpha; sum[3] += alpha;
    }
    const solid = sum[3] / (pixels.length / 4);
    veil = [...sum.slice(0, 3).map(part => +(part / Math.max(sum[3], 1e-9) / 255).toFixed(4)), +(solid * horizon).toFixed(4)];
    // And it has to reach there: past its edge it goes on, level, then down below the horizon.
    const edge: number[] = [];
    for (let i = 0; i < cuts; i++) edge.push(i);
    for (let j = 0; j < cuts; j++) edge.push(j * (cuts + 1) + cuts);
    for (let i = cuts; i > 0; i--) edge.push(cuts * (cuts + 1) + i);
    for (let j = cuts; j > 0; j--) edge.push(j * (cuts + 1));
    let inner = edge;
    for (const [far, drop] of [...CLOUD_RINGS.map(ring => [ring, 0]), [CLOUD_RINGS[CLOUD_RINGS.length - 1], 0.06]]) {
      const outer = edge.map(at => {
        const x = positions[at * 3] * far, z = positions[at * 3 + 2] * far;
        positions.push(x, drop ? -drop * far * half : height, z);
        uvs.push((x - slideX) / tile, -(z - slideZ) / tile);
        normals.push(0, -1, 0);
        colors.push(1, 1, 1);
        return positions.length / 3 - 1;
      });
      for (let i = 0; i < edge.length; i++) {
        const next = (i + 1) % edge.length;
        indices.push(inner[i], inner[next], outer[next], inner[i], outer[next], outer[i]);
      }
      inner = outer;
    }
  }
  return freeze({
    geometry: { primitive: 'mesh', positions, indices, normals, colors, uvs, image, sky: true, ...(opacity < 1 && { opacity }), ...(veil && { horizon: veil }),
      // A layer with depth says how deep and how heaped: a renderer that can draws it as a volume.
      ...(depth > 0 && { depth, heap, drift: +(time * speed).toFixed(3), ...(fuzz > 0 && { fuzz }), ...(lens > 0 && { lens }), ...(roll > 0 && { roll }), ...(mist > 0 && { mist }), ...(wisps > 0 && { wisps }), ...(lit && { glow: lit }) }), ...(density !== 1 && { density }),
      ...(falls && { ice: { sources: baked.image, fall, trail: trail.map(part => +part.toFixed(3) || 0), veer } }) },
    image,
  }) as unknown as ContextValues;
}

/**
 * `clouds`: a layer of cloud at a height, of a kind or written as a pattern. Its `geometry` is a level sheet
 * that carries the cloud's image and is marked `sky`: a renderer draws it in the sky, lit by the time of day,
 * behind everything else, casting no shadow.
 */
export function cloudNodeTypes(kinds: CloudKinds = cloudKinds): ExtensionNodeType[] {
  return [{
    type: 'c3d::clouds', inputs: [{ name: 'time', type: 'number' as const }, { name: 'lights', type: 'object' as const }], outputs: ['geometry', 'image'].map(output => ({ name: output, type: 'object' as const })),
    props: [
      { name: 'kind', type: 'string', default: 'cumulus' }, { name: 'definition', type: 'object' }, { name: 'params', type: 'object' }, { name: 'colors', type: 'object' },
      ...Object.entries(cloudDefaults).map(([name, value]) => ({ name, type: 'number' as const, default: value })),
    ],
    evaluate: ({ path, props, inputs }) => evaluateClouds(path, props, typeof inputs.time === 'number' ? inputs.time : 0, kinds, inputs.lights),
  }];
}
