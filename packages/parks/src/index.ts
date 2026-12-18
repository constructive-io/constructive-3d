import { type ExtensionContextDefinition, type ExtensionNodeType, fromLibrary, type OperatorLibrary, operatorLibrary } from '@constructive-3d/core';
import { type HostKinds, partNodeTypes, withKinds, withNodes } from '@constructive-3d/kit';

import { parkParts } from './parts.js';

import { libraryRelease } from './library.js';

export { libraryRelease } from './library.js';
export const name = '@constructive-3d/parks';
export { type CatalogPark, parkCatalog, parkCatalogMarkdown, type ParkPicture, type ParksCatalog } from './catalog.js';
export {
  fountain, fountainChoices, fountainColors, fountainKinds, monument, monumentChoices, monumentColors, monumentKinds, playground, playgroundChoices, playgroundColors, playgroundKinds,
  plaza, plazaChoices, plazaColors, plazaKinds, steps, stepsChoices, stepsColors, stepsKinds,
} from './grounds.js';
export { parkNotes, parkParts } from './parts.js';
export { climber, climberChoices, climberColors, climberKinds, slide, slideColors, slideKinds, swingChoices, swingColors, swingKinds, swings } from './play.js';

export interface ParksOptions {
  /** Kinds of a host's own, by node type and name: each a definition laid over the kind it is `from`. */
  readonly kinds?: HostKinds;
}

/** The node types of the package: a playground and what is in it, fountains, monuments, steps and plazas. */
export const parkNodeTypes = (options: ParksOptions = {}): ExtensionNodeType[] => partNodeTypes(withKinds(parkParts, options.kinds));

/**
 * Adds the park nodes to a host's contexts:
 *
 *     compileScene(source, { contexts: parks() })
 *
 * With `kinds`, a host adds its own: `parks([], { kinds: { 'c3d::fountain': { pond: { from: 'basin', numbers: { radius: 8, jets: 0 } } } } })`.
 */
export function parks(base: readonly ExtensionContextDefinition[] = [], options: ParksOptions = {}): readonly ExtensionContextDefinition[] {
  return fromLibrary(libraryRelease, base, withNodes(base, parkNodeTypes(options)));
}

/** The package as a library a host allows, for a scene's `use @constructive-3d/parks`. */
export const parksLibrary: OperatorLibrary = operatorLibrary(libraryRelease.name, libraryRelease.version, base => parks(base));
