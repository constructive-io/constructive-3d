import { type ExtensionContextDefinition, type ExtensionNodeType, fromLibrary, type OperatorLibrary, operatorLibrary } from '@constructive-3d/core';
import { type HostKinds, partNodeTypes, withKinds, withNodes } from '@constructive-3d/kit';

import { libraryRelease } from './library.js';
import { cityParts } from './parts.js';

export { type CatalogCity, type CitiesCatalog, cityCatalog, cityCatalogMarkdown, type CityPicture } from './catalog.js';
export { type BuiltCity, cityBuilt, cityChoices, cityColors, cityKinds, COUNTRY_FINE, COUNTRY_MOST, SIGNAL_CLEAR, STREET_FINISH } from './city.js';
export { libraryRelease } from './library.js';
export const name = '@constructive-3d/cities';
export { cityNotes, cityParts } from './parts.js';

export interface CitiesOptions {
  /** Kinds of a host's own, by node type and name: each a definition laid over the kind it is `from`. */
  readonly kinds?: HostKinds;
}

/** The node types of the package: `city`. */
export function cityNodeTypes(options: CitiesOptions = {}): ExtensionNodeType[] {
  return partNodeTypes(withKinds(cityParts, options.kinds));
}

/**
 * Adds the city node to a host's contexts:
 *
 *     compileScene(source, { contexts: cities() })
 *
 * With `kinds`, a host adds cities of its own: `cities([], { kinds: { 'c3d::city': { lane: { from: 'crescent', numbers: { road: 5 } } } } })`.
 */
export function cities(base: readonly ExtensionContextDefinition[] = [], options: CitiesOptions = {}): readonly ExtensionContextDefinition[] {
  return fromLibrary(libraryRelease, base, withNodes(base, cityNodeTypes(options)));
}

/** The package as a library a host allows, for a scene's `use @constructive-3d/cities`. */
export const citiesLibrary: OperatorLibrary = operatorLibrary(libraryRelease.name, libraryRelease.version, base => cities(base));
