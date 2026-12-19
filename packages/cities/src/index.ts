import { BUILTIN_CONTEXTS, type ExtensionContextDefinition, type ExtensionNodeType, fromLibrary, type OperatorLibrary, operatorLibrary } from '@constructive-3d/core';
import { type HostKinds, partNodeTypes, withKinds, withNodes } from '@constructive-3d/kit';

import { libraryRelease } from './library.js';
import { cityParts } from './parts.js';
import { stampNodeType } from './stamp.js';

export { type CatalogCity, type CitiesCatalog, cityCatalog, cityCatalogMarkdown, type CityPicture } from './catalog.js';
export { type BuiltCity, cityBuilt, cityChoices, cityColors, cityKinds } from './city.js';
export { libraryRelease } from './library.js';
export const name = '@constructive-3d/cities';
export { cityNotes, cityParts } from './parts.js';
export { stampNodeType } from './stamp.js';

export interface CitiesOptions {
  /** Kinds of a host's own, by node type and name: each a definition laid over the kind it is `from`. */
  readonly kinds?: HostKinds;
}

/**
 * The node types of the package: `city` and `stamp`. `others` are the node types a stamp may make copies of besides
 * Constructive3D's own: those of every package a host installed before this one.
 */
export function cityNodeTypes(options: CitiesOptions = {}, others: readonly ExtensionNodeType[] = []): ExtensionNodeType[] {
  const nodes = partNodeTypes(withKinds(cityParts, options.kinds)), builtin = BUILTIN_CONTEXTS.find(context => context.name === 'geo')!.nodeTypes;
  return [...nodes, stampNodeType([...nodes, ...others, ...builtin])];
}

/**
 * Adds the city node and `stamp` to a host's contexts. A stamp makes copies of any node installed before it, so
 * install this package after those whose things are to stand in a city:
 *
 *     compileScene(source, { contexts: cities() })
 *
 * With `kinds`, a host adds cities of its own: `cities([], { kinds: { 'c3d::city': { lane: { from: 'crescent', numbers: { road: 5 } } } } })`.
 */
export function cities(base: readonly ExtensionContextDefinition[] = [], options: CitiesOptions = {}): readonly ExtensionContextDefinition[] {
  return fromLibrary(libraryRelease, base, withNodes(base, cityNodeTypes(options, base.find(context => context.name === 'geo' && context.stage === 'geo')?.nodeTypes ?? [])));
}

/** The package as a library a host allows, for a scene's `use @constructive-3d/cities`. */
export const citiesLibrary: OperatorLibrary = operatorLibrary(libraryRelease.name, libraryRelease.version, base => cities(base));
