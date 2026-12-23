import { type ExtensionContextDefinition, type ExtensionNodeType, fromLibrary, type OperatorLibrary, operatorLibrary } from '@constructive-3d/core';
import { type HostKinds, partNodeTypes, withKinds, withNodes } from '@constructive-3d/kit';

import { libraryRelease } from './library.js';
import { vehicleParts } from './parts.js';

export { libraryRelease } from './library.js';
export const name = '@constructive-3d/vehicles';
export { cargoChoices, cargoColors, cargoKinds, cargoParts } from './cargo.js';
export { buildCargo, type CargoKind, type CargoSpec } from './cargo/build.js';
export { BRAKE_GLOW, carChoices, carKinds, carPaints, carParts, HEAD_CONE, HEAD_DIP, HEAD_DROP, TAIL_CONE, TAIL_GLOW, motorcycleChoices, motorcycleKinds, motorcycleMesh } from './cars.js';
export { type CatalogVehicle, vehicleCatalog, vehicleCatalogMarkdown, type VehiclePicture } from './catalog.js';
export { lampChoices, lampColors, lampKinds, lampParts } from './lamps.js';
export { buildLamp, type LampKind, type LampSpec } from './lamps/build.js';
export { vehicleNotes, vehicleParts } from './parts.js';
export { tramKinds, tramMesh } from './trams.js';
export { fittedWheel, wheelChoices, wheelColors, wheelKinds, wheelParts } from './wheels.js';
export { buildWheel, type WheelSpec } from './wheels/build.js';

export interface VehiclesOptions {
  /** Kinds of a host's own, by node type and name: each a definition laid over the kind it is `from`. */
  readonly kinds?: HostKinds;
}

/** The node types of the package: `car`, `motorcycle` and `tram`. */
export const vehicleNodeTypes = (options: VehiclesOptions = {}): ExtensionNodeType[] => partNodeTypes(withKinds(vehicleParts, options.kinds));

/**
 * Adds the vehicle nodes to a host's contexts:
 *
 *     compileScene(source, { contexts: vehicles() })
 *
 * With `kinds`, a host adds vehicles of its own: `vehicles([], { kinds: { 'c3d::car': { patrol: { from: 'sedan', colors: { color: '#101820' } } } } })`.
 */
export function vehicles(base: readonly ExtensionContextDefinition[] = [], options: VehiclesOptions = {}): readonly ExtensionContextDefinition[] {
  return fromLibrary(libraryRelease, base, withNodes(base, vehicleNodeTypes(options)));
}

/** The package as a library a host allows, for a scene's `use @constructive-3d/vehicles`. */
export const vehiclesLibrary: OperatorLibrary = operatorLibrary(libraryRelease.name, libraryRelease.version, base => vehicles(base));
