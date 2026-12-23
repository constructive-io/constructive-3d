import { type ContextValues, type ExtensionContextDefinition, type ExtensionNodeType, freeze, fromLibrary, type OperatorLibrary, operatorLibrary } from '@constructive-3d/core';
import { type HostKinds, partNodeTypes, withKinds, withNodes } from '@constructive-3d/kit';
import { personParts } from '@constructive-3d/people';
import { vehicleParts } from '@constructive-3d/vehicles';

import { gridChoices, gridDefaults, gridOf, junctionChoices, junctionDefaults, junctionOf } from './junction.js';
import { groundNames } from './pavement.js';
import { libraryRelease } from './library.js';
import { streetParts } from './parts.js';
import { type StreetKinds, streetKinds, streetOf } from './street.js';

export { libraryRelease } from './library.js';
export const name = '@constructive-3d/streets';
export { type CatalogPart, type StreetCatalog, streetCatalog, streetCatalogMarkdown, type StreetPicture, type StreetWeight } from './catalog.js';
export { type PartKind, type PartKinds, signKinds } from './furniture.js';
export { curbPaints, type PavingKind, pavingKinds, pavingMost } from './ground.js';
export { type Arm, armNames, gridChoices, gridDefaults, gridMost, gridNotes, gridOf, junctionChoices, junctionDefaults, junctionKinds, junctionNotes, junctionOf, type Network, signalTraffic, TRAFFIC_BRAKE, TRAFFIC_PULL, trafficBraking, trafficGone } from './junction.js';
export { arc, type Made, type Places, tube } from './kit.js';
export { LAMP_BOUNCE, LAMP_CONE, LAMP_HANGS, LAMP_POOL, LAMP_REACH, LAMP_SPILL, LAMP_VARY, LAMP_WIDE, lampFittings, lampKinds, lampsAndSignals, SIGNAL_AMBER, SIGNAL_BEZEL, SIGNAL_BULGE, SIGNAL_CLEAR, SIGNAL_CONE, SIGNAL_GLOW, SIGNAL_HOOD, SIGNAL_PURE, SIGNAL_REACH, SIGNAL_ROUND, signalAt, signalKinds } from './lights.js';
export { aside, type Flat, lettering, type LineKind, lineKinds, type MarkingKind, markingKinds, paints, stroke, written } from './paint.js';
export { partColors, partNotes, partNumbers, standingParts, type StreetPart, streetParts } from './parts.js';
export { laneTypes, type RoadKind, roadKinds, type RoadLane, roadTraffic, roadWidth } from './road.js';
export { barrierKinds, coneKinds, newsboxKinds, poleKinds, shelterKinds } from './roadside.js';
export { BRAKE_ON_ROAD, type BuiltStreet, type CarLights, carLights, type Drawn, streetBuilt, type StreetDefinition, type StreetFurniture, type StreetKinds, streetKinds, streetLights, streetOf } from './street.js';
export { coverKinds, patchKinds } from './wear.js';

export interface StreetsOptions {
  /** Streets to add to the built-in kinds of street, by name. */
  readonly kinds?: StreetKinds;
  /** Kinds of a host's own for the parts of a street, by node type and name: each a definition laid over the kind it is `from`. */
  readonly parts?: HostKinds;
}

/** `time` is an input as well as a setting: an expression drives it, and people walk and cars drive as it goes. */
const clock = [{ name: 'time', type: 'number' as const }];
/** What the ground is made of can be wired as well as named: the `pavement` of an `asphalt`, a `concrete` or a `roadPaint` node, in place of a kind by name. */
const ground = groundNames.map(name => ({ name, type: 'object' as const })), groundWords = groundNames.map(name => ({ name, type: 'string' as const }));
const timed = (props: ContextValues, inputs: ContextValues): ContextValues => {
  const wired = Object.fromEntries(groundNames.filter(name => typeof inputs[name] === 'object' && inputs[name] !== null).map(name => [name, inputs[name]]));
  return { ...props, ...wired, ...(typeof inputs.time === 'number' && { time: inputs.time }) } as ContextValues;
};
/** What the lights of what drives are given as (`carLights`). */
const driven = ['headlights', 'tailLights', 'brakeLights', 'beams'];
const object = (names: readonly string[]) => names.map(output => ({ name: output, type: 'object' as const }));

/** The node types of the package: one for each part of a street, and `street` for a whole one. */
export function streetNodeTypes(options: StreetsOptions = {}): ExtensionNodeType[] {
  const kinds = options.kinds ? { ...streetKinds, ...options.kinds } : streetKinds;
  // A street stands its own parts, a host's kinds of them among them, and the vehicles and people of the other packages.
  const own = withKinds(streetParts, options.parts), parts = [...own, ...vehicleParts, ...personParts];
  const nodes = partNodeTypes(own);
  return [...nodes, {
    type: 'c3d::street', inputs: [...clock, ...ground], outputs: object(['geometry', 'lanterns', 'trees', 'lamps', 'fittings', 'signals', ...driven]),
    props: [
      ...groundWords,
      { name: 'kind', type: 'string', default: 'residential' }, { name: 'definition', type: 'object' }, { name: 'length', type: 'number', default: 60 },
      { name: 'trees', type: 'number', default: -1 }, { name: 'seed', type: 'number', default: 0 }, { name: 'far', type: 'number', default: 0 },
      { name: 'road', type: 'object' }, { name: 'walk', type: 'object' }, { name: 'furniture', type: 'object' }, { name: 'cars', type: 'number' }, { name: 'traffic', type: 'number' }, { name: 'people', type: 'number' }, { name: 'time', type: 'number', default: 0 },
      { name: 'glass', type: 'string', default: 'clear' }, { name: 'lights', type: 'string', default: 'off' },
    ],
    evaluate: ({ path, props, inputs }) => freeze(streetOf(timed(props, inputs), path, kinds, parts)) as unknown as ContextValues,
  }, {
    type: 'c3d::junction', inputs: [...clock, ...ground], outputs: object(['geometry', 'lanterns', 'trees', 'lamps', 'fittings', 'signals', ...driven]),
    props: [
      ...groundWords,
      { name: 'kind', type: 'string', default: 'cross' }, { name: 'arms', type: 'object' }, { name: 'street', type: 'string', default: 'residential' }, { name: 'cross', type: 'string' },
      ...Object.entries(junctionDefaults).map(([number, value]) => ({ name: number, type: 'number' as const, default: value })),
      ...Object.entries(junctionChoices).map(([choice, [first]]) => ({ name: choice, type: 'string' as const, default: first })),
    ],
    evaluate: ({ path, props, inputs }) => freeze(junctionOf(timed(props, inputs), path, kinds, parts)) as unknown as ContextValues,
  }, {
    type: 'c3d::streetGrid', inputs: [...clock, ...ground], outputs: object(['geometry', 'lanterns', 'trees', 'lamps', 'fittings', 'signals', ...driven, 'lots', 'blocks']),
    props: [
      ...groundWords,
      { name: 'street', type: 'string', default: 'residential' }, { name: 'cross', type: 'string' },
      ...Object.entries(gridDefaults).map(([number, value]) => ({ name: number, type: 'number' as const, default: value })),
      ...Object.entries(gridChoices).map(([choice, [first]]) => ({ name: choice, type: 'string' as const, default: first })),
    ],
    evaluate: ({ path, props, inputs }) => freeze(gridOf(timed(props, inputs), path, kinds, parts)) as unknown as ContextValues,
  }];
}

/**
 * Adds the street nodes to a host's contexts:
 *
 *     compileScene(source, { contexts: streets() })
 */
export function streets(base: readonly ExtensionContextDefinition[] = [], options: StreetsOptions = {}): readonly ExtensionContextDefinition[] {
  return fromLibrary(libraryRelease, base, withNodes(base, streetNodeTypes(options)));
}

/** The package as a library a host allows, for a scene's `use @constructive-3d/streets`. */
export const streetsLibrary: OperatorLibrary = operatorLibrary(libraryRelease.name, libraryRelease.version, base => streets(base));
