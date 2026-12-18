import { type ContextValues, type ExtensionContextDefinition, type ExtensionNodeEvalContext, type ExtensionNodeType, fail, freeze, fromLibrary, type OperatorLibrary, operatorLibrary } from '@constructive-3d/core';

import { type PatternCatalog, patternCatalog } from './catalog.js';
import { cloudKinds } from './cloud-kinds.js';
import { cloudNodeTypes } from './clouds.js';
import { type Baked, bakePattern, type PatternDefinition, type PatternImage, type PatternKinds } from './pattern.js';
import { patternKinds } from './pattern-kinds.js';
import { type SkyKinds, skyKinds } from './sky-kinds.js';
import { waterNodeTypes } from './water.js';
import { type WaterKinds, waterKinds } from './water-kinds.js';
import { wear } from './wear.js';

import { libraryRelease } from './library.js';

export { libraryRelease } from './library.js';
export const name = '@constructive-3d/patterns';
export { type CatalogPattern, type PatternCatalog, patternCatalogMarkdown, type PatternPicture, type PatternShown } from './catalog.js';
export { cloudKinds } from './cloud-kinds.js';
export { cloudDefaults, cloudDensities, cloudDepths, cloudHeaps, cloudHeights, cloudHorizons, cloudResolutions } from './clouds.js';
export { type Baked, type BakeOptions, bakePattern, type PatternColor, type PatternDefinition, type PatternImage, type PatternKinds } from './pattern.js';
export { patternKinds } from './pattern-kinds.js';
export { skyFile, skyScene, withSkies } from './skies.js';
export { type SkyClouds, type SkyDefinition, type SkyKinds, skyKinds } from './sky-kinds.js';
export { type SeaState, seaState } from './sea-state.js';
export { type Shore, shoreAt, shoreOf, shoreSides, waterDefaults, waveAt } from './water.js';
export { type WaterDefinition, type WaterKinds, waterKinds, type Wave } from './water-kinds.js';

export interface PatternsOptions {
  /** Pattern definitions to add to the built-in kinds, by name. One with a built-in's name takes its place. */
  readonly kinds?: PatternKinds;
  /** Cloud definitions to add to the built-in kinds of cloud, by name. */
  readonly clouds?: PatternKinds;
  /** Water definitions to add to the built-in kinds of water, by name. */
  readonly waters?: WaterKinds;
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
  const { kind, definition, seed = 0, resolution = 128, time = 0, width = 2, depth = 2, lie = 'flat' } = props;
  if (kind !== undefined && (typeof kind !== 'string' || !Object.hasOwn(kinds, kind))) return invalid('kind must be one of ' + Object.keys(kinds).join(', '));
  const chosen = definition ?? (kind === undefined ? undefined : kinds[kind as string]);
  if (!isRecord(chosen)) return invalid('set kind to a built-in pattern, or definition to an object (see the specification)');
  if (typeof width !== 'number' || typeof depth !== 'number' || !(width > 0 && depth > 0)) return invalid('width and depth must be numbers above 0');
  if (lie !== 'flat' && lie !== 'upright') return invalid('lie must be flat or upright');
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
  const geometry = {
    primitive: 'mesh', positions, indices: [0, 1, 2, 0, 2, 3], normals: [...normal, ...normal, ...normal, ...normal],
    colors: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], uvs: [0, 0, across, 0, across, up, 0, up], image: baked.image,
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
    ],
    evaluate: ({ path, props, inputs }) => evaluatePattern(path, props, kinds, inputs.geometry),
  }, ...cloudNodeTypes(options.clouds ? { ...cloudKinds, ...options.clouds } : cloudKinds), ...waterNodeTypes(options.waters ? { ...waterKinds, ...options.waters } : waterKinds)];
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
