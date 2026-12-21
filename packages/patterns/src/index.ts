import { type ContextValues, type ExtensionContextDefinition, type ExtensionNodeEvalContext, type ExtensionNodeType, fail, freeze, fromLibrary, type OperatorLibrary, operatorLibrary } from '@constructive-3d/core';

import { type PatternCatalog, patternCatalog } from './catalog.js';
import { type CloudKinds, cloudKinds } from './cloud-kinds.js';
import { cloudNodeTypes } from './clouds.js';
import { groundNodeTypes } from './ground.js';
import { libraryRelease } from './library.js';
import { type Baked, bakePattern, type PatternDefinition, type PatternImage, type PatternKinds } from './pattern.js';
import { patternKinds } from './pattern-kinds.js';
import { cityLightsNodeTypes } from './city-lights.js';
import { reliefNodeTypes } from './relief.js';
import { type SkyKinds, skyKinds } from './sky-kinds.js';
import { type StrewKind, strewKinds, strewNodeTypes } from './strew.js';
import { waterNodeTypes } from './water.js';
import { type WaterKinds, waterKinds } from './water-kinds.js';
import { wear } from './wear.js';

export { libraryRelease } from './library.js';
export const name = '@constructive-3d/patterns';
export { type CatalogPattern, type PatternCatalog, patternCatalogMarkdown, type PatternPicture, type PatternShown } from './catalog.js';
export { type CloudDefinition, type CloudKinds, cloudKinds, type CloudLayer, cloudLayer, cloudLayerLimits } from './cloud-kinds.js';
export { CLOUD_RINGS, cloudDefaults, cloudDensities, cloudDepths, type CloudGlow, cloudGlow, cloudHeaps, cloudHeights, cloudHorizons, cloudResolutions, ICE_STOPS, iceDrawn, iceLeft, iceTrails, LAMP_UP } from './clouds.js';
export { groundAnswer, groundDefaults, groundFields, groundFieldsOf, groundNodeTypes, groundUneven, isLand, type Land, landAt } from './ground.js';
export { type Baked, type BakeOptions, bakePattern, type PatternColor, type PatternDefinition, type PatternImage, type PatternKinds } from './pattern.js';
export { patternKinds } from './pattern-kinds.js';
export { type CityLight, cityLights, cityLightsDefaults, cityLightsNodeTypes, type CityTower, type District, towerMesh } from './city-lights.js';
export { gradientNoise, isReliefGrid, reliefAt, reliefDefaults, type ReliefGrid, reliefGrid, reliefNodeTypes, scatterDefaults, scatterPoints } from './relief.js';
export { type SeaState, seaState } from './sea-state.js';
export { skyFile, skyScene, withSkies } from './skies.js';
export { type SkyClouds, type SkyDefinition, type SkyKinds, skyKinds } from './sky-kinds.js';
export { strewDefaults, type StrewKind, strewKinds, strewNodeTypes, strewOf } from './strew.js';
export { type Shore, shoreAt, shoreOf, shoreSides, waterDefaults, waveAt } from './water.js';
export { type WaterDefinition, type WaterKinds, waterKinds, type Wave } from './water-kinds.js';

export interface PatternsOptions {
  /** Pattern definitions to add to the built-in kinds, by name. One with a built-in's name takes its place. */
  readonly kinds?: PatternKinds;
  /** Cloud definitions to add to the built-in kinds of cloud, by name. */
  readonly clouds?: CloudKinds;
  /** Water definitions to add to the built-in kinds of water, by name. */
  readonly waters?: WaterKinds;
  /** Kinds of thing to strew on the ground, to add to the built-in ones, by name. */
  readonly strewn?: Readonly<Record<string, StrewKind>>;
  /** Skies to add to the catalogue's built-in skies, by name. A scene includes one through `withSkies`, which takes them too. */
  readonly skies?: SkyKinds;
}
export const swatchLies = ['flat', 'upright'] as const;

const flat = (pixels: number[]): PatternImage => ({ width: 1, height: 1, pixels, repeat: true });
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
// A pattern is a function of its props alone, so one made before is handed back as it was.
const made = new WeakMap<PatternKinds, Map<string, ContextValues>>();
// And its images are a function of fewer: two surfaces of one pattern share them.
const bakes = new WeakMap<PatternKinds, Map<string, Baked>>();

/** How far a geometry reaches along its longest side, as near as can be told without placing it: 0 where it cannot. */
function extent(value: unknown): number {
  if (!isRecord(value)) return 0;
  const { kind, primitive, args, geometries, geometry, levels, positions } = value;
  if (kind === 'merge' && Array.isArray(geometries)) return Math.max(0, ...geometries.map(extent));
  if (kind === 'instances' || kind === 'transform') return extent(geometry);
  if (kind === 'lod' && Array.isArray(levels)) return Math.max(0, ...levels.map(level => (isRecord(level) ? extent(level.geometry) : 0)));
  if (primitive === 'box' && Array.isArray(args)) return Math.max(0, ...(args as number[]).slice(0, 3).filter(Number.isFinite));
  if (primitive !== 'mesh' || !Array.isArray(positions)) return 0;
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (let at = 0; at + 2 < positions.length; at += 3) {
    for (let axis = 0; axis < 3; axis++) {
      const value = positions[at + axis] as number;
      if (value < low[axis]) low[axis] = value;
      if (value > high[axis]) high[axis] = value;
    }
  }
  return Math.max(0, high[0] - low[0], high[1] - low[1], high[2] - low[2]);
}

function evaluatePattern(path: string, props: ContextValues, kinds: PatternKinds, worn?: unknown): ContextValues {
  const invalid = (message: string): never => fail('invalid-pattern', `${path}: ${message}`);
  let before = made.get(kinds);
  if (!before) made.set(kinds, before = new Map());
  const memo = JSON.stringify(props), found = worn === undefined ? before.get(memo) : undefined;
  if (found) return found;
  const { kind, definition, seed = 0, resolution = 128, time = 0, width = 2, depth = 2, lie = 'flat', ragged = 0 } = props;
  if (kind !== undefined && (typeof kind !== 'string' || !Object.hasOwn(kinds, kind))) return invalid('kind must be one of ' + Object.keys(kinds).join(', '));
  const chosen = definition ?? (kind === undefined ? undefined : kinds[kind as string]);
  if (!isRecord(chosen)) return invalid('set kind to a built-in pattern, or definition to an object (see the specification)');
  if (typeof width !== 'number' || typeof depth !== 'number' || !(width > 0 && depth > 0)) return invalid('width and depth must be numbers above 0');
  if (lie !== 'flat' && lie !== 'upright') return invalid('lie must be flat or upright');
  if (typeof ragged !== 'number' || !(ragged >= 0) || ragged > Math.min(width, depth) / 2) return invalid('ragged must be a number from 0 to half the lesser of width and depth');
  let kept = bakes.get(kinds);
  if (!kept) bakes.set(kinds, kept = new Map());
  // A surface wider than one tile is given an image of several tiles, no two alike, so that nothing on it is seen
  // to repeat: as many as it is across, up to eight, and no more than keeps the image to 1024 pixels.
  const tile = typeof props.size === 'number' ? props.size : typeof chosen.size === 'number' ? chosen.size : 1;
  const most = Math.max(1, Math.min(8, Math.floor(1024 / (typeof resolution === 'number' && resolution >= 4 ? resolution : 128))));
  const reach = worn !== undefined && worn !== null ? extent(worn) : Math.max(width, depth);
  if (props.tiles !== undefined && (typeof props.tiles !== 'number' || !Number.isInteger(props.tiles) || props.tiles < 0)) return invalid('tiles must be a whole number, or 0 for as many as the surface is across');
  const tiles = props.tiles ? props.tiles as number : Math.max(1, Math.min(most, tile > 0 ? Math.ceil(reach / tile - 1e-9) : 1));
  const which = JSON.stringify([kind, definition, seed, resolution, time, props.size, props.params, props.colors, tiles]);
  let baked = kept.get(which);
  if (!baked) {
    baked = bakePattern(chosen as unknown as PatternDefinition, {
      resolution: resolution as number, seed: seed as number, time: time as number, tiles, ...(props.size !== undefined && { size: props.size as number }),
      ...(props.params !== undefined && { params: props.params as Record<string, unknown> }), ...(props.colors !== undefined && { colors: props.colors as Record<string, unknown> }),
    }, path);
    if (kept.size >= 16) kept.delete(kept.keys().next().value!);
    kept.set(which, baked);
  }
  // A pattern with no relief gives a flat one, and with no roughness of its own leaves the surface's as it is.
  const images = { image: baked.image, normal: baked.normal ?? flat([128, 128, 255, 255]), roughness: baked.roughness ?? flat([255, 255, 255, 255]) };
  // Given a mesh, that mesh wearing it.
  if (worn !== undefined && worn !== null) {
    const dressed = wear(worn, baked, what => invalid(`a pattern goes on a mesh or a box, and the geometry given is ${what}`));
    // Grass says that it is grass: a renderer draws its sward whatever colour it has dried to.
    const lawn = kind === 'grass' && (dressed as { primitive?: unknown; surface?: unknown }).primitive === 'mesh' && (dressed as { surface?: unknown }).surface === undefined;
    return freeze({ geometry: lawn ? { ...(dressed as Record<string, unknown>), surface: 'grass' } : dressed, ...images }) as unknown as ContextValues;
  }
  // Or a piece of surface to see it on: lying on the ground, or standing as a wall, the image repeating over it.
  const w = width / 2, across = width / baked.size, up = depth / baked.size;
  const positions = lie === 'flat' ? [-w, 0, depth / 2, w, 0, depth / 2, w, 0, -depth / 2, -w, 0, -depth / 2] : [-w, 0, 0, w, 0, 0, w, depth, 0, -w, depth, 0];
  const normal = lie === 'flat' ? [0, 1, 0] : [0, 0, 1];
  const indices = [0, 1, 2, 0, 2, 3], uvs = [0, 0, across, 0, across, up, 0, up];
  // A ragged edge, for ground lying on other ground: the piece is whole inside, and between there and its outline
  // its edge wanders in and out, in bays a few times as long as they are deep with a finer tooth on them, and no
  // stretch of it like another. Grass does not meet a path along a ruled line. The outline is everywhere as far
  // from the whole inside, so its corners are rounded: a piece that is nearly all margin is a patch, not a mat.
  if (lie === 'flat' && (ragged as number) > 0) {
    const reach = ragged as number, d = depth / 2, quarter = Math.PI / 2 * reach, round = 2 * (width + depth) - 8 * reach + 4 * quarter;
    const inner = [[-w + reach, d - reach], [w - reach, d - reach], [w - reach, -d + reach], [-w + reach, -d + reach]], outward = [[0, 1], [1, 0], [0, -1], [-1, 0]];
    const hash = (n: number, of: number): number => { const s = Math.sin(n * 127.1 + of * 269.5 + (seed as number) * 311.7 + 74.7) * 43758.5453; return s - Math.floor(s); };
    // Noise along the outline that comes back to where it began, so the edge closes on itself.
    const noise = (s: number, long: number, of: number): number => {
      const cells = Math.max(3, Math.round(round / long)), x = s / round * cells, i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
      return hash(i % cells, of) * (1 - u) + hash((i + 1) % cells, of) * u;
    };
    const put = (x: number, z: number): number => { positions.push(x, 0, z); uvs.push((x + w) / baked.size, (d - z) / baked.size); return positions.length / 3 - 1; };
    positions.length = 0; uvs.length = 0; indices.length = 0;
    const corners = inner.map(([x, z]) => put(x, z));
    indices.push(corners[0], corners[1], corners[2], corners[0], corners[2], corners[3]);
    const fine = reach * 0.2;
    let along = 0, beforeOut = -1, beforeIn = -1;
    // One place on the edge: out from a place on the whole inside, toward the outline, less its bite here.
    const edge = (s: number, x: number, z: number, nx: number, nz: number, within: number): void => {
      const bite = Math.min(0.96, Math.max(0, 0.5 * noise(s, reach * 5, 1) + 0.3 * noise(s, reach * 1.6, 2) + 0.2 * noise(s, reach * 0.55, 3) + 0.7 * (noise(s, reach * 17, 4) - 0.5)));
      const out = put(x + nx * reach * (1 - bite), z + nz * reach * (1 - bite));
      if (beforeOut >= 0) {
        indices.push(beforeOut, out, within);
        if (within !== beforeIn) indices.push(beforeOut, within, beforeIn);
      }
      beforeOut = out; beforeIn = within;
    };
    for (let side = 0; side < 4; side++) {
      const [ix, iz] = inner[side], [jx, jz] = inner[(side + 1) % 4], [nx, nz] = outward[side], [mx, mz] = outward[(side + 1) % 4];
      // Along the side, then round the corner at its end.
      const length = Math.hypot(jx - ix, jz - iz), steps = Math.max(1, Math.min(1600, Math.ceil(length / fine)));
      for (let k = side === 0 ? 0 : 1; k <= steps; k++) {
        const t = k / steps, x = ix + (jx - ix) * t, z = iz + (jz - iz) * t;
        edge(along + t * length, x, z, nx, nz, k === 0 ? corners[side] : k === steps ? corners[(side + 1) % 4] : put(x, z));
      }
      along += length;
      const turns = Math.max(3, Math.ceil(quarter / fine));
      for (let k = 1; k <= turns; k++) {
        const angle = k / turns * Math.PI / 2;
        edge(along + k / turns * quarter, jx, jz, nx * Math.cos(angle) + mx * Math.sin(angle), nz * Math.cos(angle) + mz * Math.sin(angle), corners[(side + 1) % 4]);
      }
      along += quarter;
    }
    // The last place is the first again, a whole turn on, so the edge is closed.
  }
  const count = positions.length / 3;
  const geometry = {
    primitive: 'mesh', positions, indices, normals: Array.from({ length: count }, () => normal).flat(),
    colors: new Array<number>(count * 3).fill(1), uvs, image: baked.image,
    ...(baked.normal && { normalImage: baked.normal }), ...(baked.roughness && { roughnessImage: baked.roughness }), ...(kind === 'grass' && { surface: 'grass' }),
  };
  const result = freeze({ geometry, ...images }) as unknown as ContextValues;
  if (before.size >= 32) before.delete(before.keys().next().value!);
  before.set(memo, result);
  return result;
}

/**
 * The node types the package installs. `surfacePattern` makes the images of a pattern, a built-in kind or one written
 * in the scene: `image` (its colours), `normal` (its relief) and `roughness`, and `geometry`: the mesh connected to
 * its `geometry` input wearing the pattern, or with none a piece of surface `width` by `depth`.
 */
export function patternNodeTypes(options: PatternsOptions = {}): ExtensionNodeType[] {
  const kinds: PatternKinds = options.kinds ? { ...patternKinds, ...options.kinds } : patternKinds;
  return [{
    type: 'c3d::surfacePattern', inputs: [{ name: 'geometry', type: 'object' as const }], outputs: ['geometry', 'image', 'normal', 'roughness'].map(output => ({ name: output, type: 'object' as const })),
    props: [
      { name: 'kind', type: 'string' }, { name: 'definition', type: 'object' }, { name: 'params', type: 'object' }, { name: 'colors', type: 'object' },
      { name: 'seed', type: 'number', default: 0 }, { name: 'resolution', type: 'number', default: 128 }, { name: 'size', type: 'number' },
      { name: 'time', type: 'number', default: 0 }, { name: 'width', type: 'number', default: 2 }, { name: 'depth', type: 'number', default: 2 },
      { name: 'tiles', type: 'number', default: 0 },
      { name: 'lie', type: 'string', default: 'flat' },
      { name: 'ragged', type: 'number', default: 0 },
    ],
    evaluate: ({ path, props, inputs }) => evaluatePattern(path, props, kinds, inputs.geometry),
  }, ...cloudNodeTypes(options.clouds ? { ...cloudKinds, ...options.clouds } : cloudKinds), ...waterNodeTypes(options.waters ? { ...waterKinds, ...options.waters } : waterKinds),
  ...groundNodeTypes(kinds, (path, props) => evaluatePattern(path, props as ContextValues, kinds)), ...reliefNodeTypes(), ...cityLightsNodeTypes(),
  ...strewNodeTypes(options.strewn ? { ...strewKinds, ...options.strewn } : strewKinds)];
}

/**
 * Installs the pattern nodes: returns `base` (a host's other extension contexts) with them added to its geometry
 * context. Pass the result as `contexts` when compiling a scene.
 *
 *     compileScene(source, { contexts: patterns() })
 */
export function patterns(base: readonly ExtensionContextDefinition[] = [], options: PatternsOptions = {}): readonly ExtensionContextDefinition[] {
  const geo = base.find(context => context.name === 'geo' && context.stage === 'geo'), nodes = patternNodeTypes(options);
  const extended: ExtensionContextDefinition = geo ? { ...geo, nodeTypes: [...geo.nodeTypes, ...nodes] } : { name: 'geo', stage: 'geo', nodeTypes: nodes };
  return fromLibrary(libraryRelease, base, geo ? base.map(context => (context === geo ? extended : context)) : [...base, extended]);
}

/** The package as a library a host allows, for a scene's `use @constructive-3d/patterns`. */
export const patternsLibrary: OperatorLibrary = operatorLibrary(libraryRelease.name, libraryRelease.version, base => patterns(base));

/** The catalogue of the patterns the package knows, as data: each kind with what it is, its numbers, its colours and its definition, and scenes that show them. */
export function patternsCatalog(options: PatternsOptions = {}): PatternCatalog {
  const [node] = patternNodeTypes(options);
  const defaults = Object.fromEntries((node.props ?? []).filter(prop => prop.default !== undefined).map(prop => [prop.name, prop.default]));
  return patternCatalog((type, props) => {
    const made = node.evaluate({ path: 'catalog', props: { ...defaults, ...props }, inputs: {} } as unknown as ExtensionNodeEvalContext);
    if (!made) throw new Error(type + ' gave nothing');
    return made;
  }, options.kinds ? { ...patternKinds, ...options.kinds } : patternKinds, options.clouds ? { ...cloudKinds, ...options.clouds } : cloudKinds, options.waters ? { ...waterKinds, ...options.waters } : waterKinds, options.skies ? { ...skyKinds, ...options.skies } : skyKinds);
}
