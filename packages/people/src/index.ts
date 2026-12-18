import { type ExtensionContextDefinition, type ExtensionNodeType, fromLibrary, type OperatorLibrary, operatorLibrary } from '@constructive-3d/core';
import { type HostKinds, partNodeTypes, withKinds, withNodes } from '@constructive-3d/kit';

import { personParts } from './parts.js';

import { libraryRelease } from './library.js';

export { libraryRelease } from './library.js';
export const name = '@constructive-3d/people';
export { type CatalogPerson, type PeopleCatalog, peopleCatalog, peopleCatalogMarkdown, type PersonPicture } from './catalog.js';
export { type Figure, figureSolids, hipHeight, joints, type Pose } from './figure.js';
export { personNotes, personParts } from './parts.js';
export { gaits, personChoices, personColors, personKinds, personMesh } from './person.js';
export { poses } from './poses.js';

export interface PeopleOptions {
  /** Kinds of a host's own, by node type and name: each a definition laid over the kind it is `from`. */
  readonly kinds?: HostKinds;
}

/** The node types of the package: `person`. */
export const peopleNodeTypes = (options: PeopleOptions = {}): ExtensionNodeType[] => partNodeTypes(withKinds(personParts, options.kinds));

/**
 * Adds the people nodes to a host's contexts:
 *
 *     compileScene(source, { contexts: people() })
 *
 * With `kinds`, a host adds people of its own: `people([], { kinds: { 'c3d::person': { guard: { from: 'professional', choices: { hat: 'cap' } } } } })`.
 */
export function people(base: readonly ExtensionContextDefinition[] = [], options: PeopleOptions = {}): readonly ExtensionContextDefinition[] {
  return fromLibrary(libraryRelease, base, withNodes(base, peopleNodeTypes(options)));
}

/** The package as a library a host allows, for a scene's `use @constructive-3d/people`. */
export const peopleLibrary: OperatorLibrary = operatorLibrary(libraryRelease.name, libraryRelease.version, base => people(base));
