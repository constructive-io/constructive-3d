import { type ExtensionContextDefinition, type ExtensionNodeType, fromLibrary, type OperatorLibrary, operatorLibrary } from '@constructive-3d/core';
import { type HostKinds, partNodeTypes, withKinds, withNodes } from '@constructive-3d/kit';

import { structureParts } from './parts.js';

import { libraryRelease } from './library.js';

export { libraryRelease } from './library.js';
export const name = '@constructive-3d/structures';
export { bridgeBuilt, bridgeChoices, bridgeColors, bridgeKinds, type BuiltBridge } from './bridge.js';
export { type CatalogStructure, structureCatalog, structureCatalogMarkdown, type StructurePicture, type StructuresCatalog } from './catalog.js';
export { structureNotes, structureParts } from './parts.js';
export { type BuiltViaduct, viaductBuilt, viaductChoices, viaductColors, viaductKinds } from './viaduct.js';

export interface StructuresOptions {
  /** Kinds of a host's own, by node type and name: each a definition laid over the kind it is `from`. */
  readonly kinds?: HostKinds;
}

/** The node types of the package: `bridge` and `viaduct`. */
export const structureNodeTypes = (options: StructuresOptions = {}): ExtensionNodeType[] => partNodeTypes(withKinds(structureParts, options.kinds));

/**
 * Adds the structure nodes to a host's contexts:
 *
 *     compileScene(source, { contexts: structures() })
 *
 * With `kinds`, a host adds structures of its own: `structures([], { kinds: { 'c3d::bridge': { creek: { from: 'footbridge', numbers: { span: 30 } } } } })`.
 */
export function structures(base: readonly ExtensionContextDefinition[] = [], options: StructuresOptions = {}): readonly ExtensionContextDefinition[] {
  return fromLibrary(libraryRelease, base, withNodes(base, structureNodeTypes(options)));
}

/** The package as a library a host allows, for a scene's `use @constructive-3d/structures`. */
export const structuresLibrary: OperatorLibrary = operatorLibrary(libraryRelease.name, libraryRelease.version, base => structures(base));
