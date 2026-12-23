import { buildings, buildingsLibrary } from '@constructive-3d/buildings';
import { cities, citiesLibrary, cityParts } from '@constructive-3d/cities';
import * as core from '@constructive-3d/core';
import { type CompileOptions, type ExtensionContextDefinition, fromLibrary, type OperatorLibrary,operatorNamed } from '@constructive-3d/core';
import * as kit from '@constructive-3d/kit';
import { type HostKinds } from '@constructive-3d/kit';
import { parkParts, parks, parksLibrary } from '@constructive-3d/parks';
import { patterns, patternsLibrary } from '@constructive-3d/patterns';
import { people, peopleLibrary,personParts } from '@constructive-3d/people';
import { plants, plantsLibrary } from '@constructive-3d/plants';
import { streetParts, streets, streetsLibrary } from '@constructive-3d/streets';
import { structureParts, structures, structuresLibrary } from '@constructive-3d/structures';
import { vehicleParts, vehicles, vehiclesLibrary } from '@constructive-3d/vehicles';

export const name = '@constructive-3d/assets';
export { withSkies } from '@constructive-3d/patterns';

/** A package of assets: its name, what it holds, its catalogue page in the repository, and the function that adds its nodes. */
export interface AssetPackage {
  readonly name: string;
  readonly about: string;
  readonly page: string;
  /** The node types it has that take kinds of a host's own. */
  readonly kinded: readonly string[];
  /** The package as a library: its release and what it provides, for a scene's `use` and a host's allowlist. */
  readonly library: OperatorLibrary;
  readonly install: (base: readonly ExtensionContextDefinition[], kinds?: HostKinds) => readonly ExtensionContextDefinition[];
}

const kinded = (parts: readonly { type: string; kinds?: unknown; fixed?: boolean }[]): string[] => parts.filter(part => part.kinds && !part.fixed).map(part => part.type);

/** Every package of assets, in the order they are installed. A new category is one more line here. */
export const assetPackages: readonly AssetPackage[] = [
  { name: '@constructive-3d/patterns', about: 'Skies, clouds, water and surfaces.', page: 'docs/patterns/README.md', kinded: [], library: patternsLibrary, install: base => patterns(base) },
  { name: '@constructive-3d/vehicles', about: 'Cars, vans, a bus, motorcycles and trams.', page: 'docs/vehicles/README.md', kinded: kinded(vehicleParts), library: vehiclesLibrary, install: (base, kinds) => vehicles(base, { kinds }) },
  { name: '@constructive-3d/people', about: 'People by kind, with builds, clothes, hair, hats, bags and poses.', page: 'docs/people/README.md', kinded: kinded(personParts), library: peopleLibrary, install: (base, kinds) => people(base, { kinds }) },
  { name: '@constructive-3d/streets', about: 'Streets, junctions and grids of blocks, and everything that lies or stands in a street.', page: 'docs/streets/README.md', kinded: kinded(streetParts), library: streetsLibrary, install: (base, kinds) => streets(base, { parts: kinds }) },
  { name: '@constructive-3d/structures', about: 'Suspension bridges and viaducts.', page: 'docs/structures/README.md', kinded: kinded(structureParts), library: structuresLibrary, install: (base, kinds) => structures(base, { kinds }) },
  { name: '@constructive-3d/parks', about: 'Playgrounds and what is in them, fountains, monuments, steps and paved squares.', page: 'docs/parks/README.md', kinded: kinded(parkParts), library: parksLibrary, install: (base, kinds) => parks(base, { kinds }) },
  { name: '@constructive-3d/plants', about: 'Trees, palms, shrubs, flowers, lawns, hedges and beds.', page: 'docs/plants/README.md', kinded: [], library: plantsLibrary, install: base => plants(base) },
  { name: '@constructive-3d/buildings', about: 'Buildings, rows of houses, and their windows, doors, roofs and ornament.', page: 'docs/buildings/README.md', kinded: [], library: buildingsLibrary, install: base => buildings(base) },
  { name: '@constructive-3d/cities', about: 'A city on a hill: land, a road graded over it, lots along the road and a house on every lot.', page: 'docs/cities/README.md', kinded: kinded(cityParts), library: citiesLibrary, install: (base, kinds) => cities(base, { kinds }) },
];

/**
 * The libraries a scene may name with `use`: every host passes these as `libraries`, so `use @constructive-3d/buildings`
 * means the same in the command-line tool, the viewer, the Blender exporter, a photo match and Blocks.
 */
export const assetLibraries: readonly OperatorLibrary[] = assetPackages.map(one => one.library);

export interface AssetsOptions {
  /**
   * Kinds of a host's own, by node type and name: `{ 'c3d::car': { patrol: { from: 'sedan', colors: { color: '#101820' } } } }`.
   * Each is a definition laid over the kind it is `from`, and is then a `kind` a scene asks for by name.
   */
  readonly kinds?: HostKinds;
}

/**
 * Adds every asset node to a host's contexts:
 *
 *     compileScene(source, { contexts: assets(), readFile: withSkies() })
 *
 * The Constructive3D command-line tool, its viewer and the Blender exporter all install the assets with this, so a scene
 * uses any of their nodes with nothing to import.
 */
export function assets(base: readonly ExtensionContextDefinition[] = [], options: AssetsOptions = {}): readonly ExtensionContextDefinition[] {
  const known = assetPackages.flatMap(one => one.kinded.map(type => ({ type })));
  const kinds = Object.fromEntries(Object.entries(options.kinds ?? {}).map(([type, own]) => {
    const part = operatorNamed(known, type);
    if (!part) throw new Error(`No asset ${type} that takes kinds: there are ${known.map(one => one.type).join(', ')}`);
    return [part.type, own];
  }));
  // Every asset takes `realism`. Clouds and water are drawn in ways of their own already.
  return kit.withRealism(assetPackages.reduce((contexts, one) => fromLibrary(one.library, contexts, one.install(contexts, Object.fromEntries(Object.entries(kinds).filter(([type]) => one.kinded.includes(type))))), base),
    ['c3d::clouds', 'c3d::water'], { 'c3d::car': 'paint', 'c3d::wheel': 'paint', 'c3d::carLamp': 'paint', 'c3d::cargoBody': 'paint', 'c3d::motorcycle': 'paint', 'c3d::tram': 'paint', 'c3d::person': 'soft', 'c3d::plant': 'plant', 'c3d::stand': 'plant', 'c3d::hedge': 'plant' });
}

type Contexts = readonly ExtensionContextDefinition[];

/**
 * What a project's own package is given to build with: the core and the kit, so that its module needs no imports of
 * its own and runs as it is in the tool and in the browser.
 */
export const usedTools = { core, kit } as const;

/**
 * Lays a host's own packages over the contexts there are. Each is a module the host itself named (the tool's `--use`),
 * whose default export is a function from the contexts and the tools to the contexts with its own nodes added. A module
 * that exports `library = { name, version }` is recorded as that library with every node of its own a scene saves.
 */
export function withUsed(base: Contexts, modules: readonly unknown[], names: readonly string[]): Contexts {
  return modules.reduce<Contexts>((contexts, module, index) => {
    const { default: add, library } = (module ?? {}) as { default?: unknown; library?: { name?: unknown; version?: unknown } };
    if (typeof add !== 'function') throw new Error(`${names[index]}: a package for --use must export a default function (base, tools) => contexts`);
    const next: unknown = add(contexts, usedTools);
    if (!Array.isArray(next)) throw new Error(`${names[index]}: its default function must return the contexts, with its nodes added (see tools.kit.withNodes)`);
    if (library === undefined) return next as Contexts;
    if (typeof library?.name !== 'string' || typeof library.version !== 'string') throw new Error(`${names[index]}: its library must be { name, version }`);
    return fromLibrary({ name: library.name, version: library.version }, contexts, next as Contexts);
  }, base);
}

export interface HostOptions extends AssetsOptions {
  /** The host's own packages, as modules it loaded itself, and what to call each in a message. */
  readonly modules?: readonly unknown[];
  readonly moduleNames?: readonly string[];
  /** More libraries a scene may name with `use`, beside the asset packages. */
  readonly libraries?: readonly OperatorLibrary[];
  /** The host's other contexts, laid over the rest: tile builders, elevation sources. */
  readonly extend?: (contexts: Contexts) => Contexts;
}

/**
 * How every host resolves operators: the default libraries installed, the host's own packages laid over them, and the
 * allowlist a scene's `use` is held to. The command-line tool, the Three.js viewer, Blocks, the Blender exporter and a
 * photo match all compile and load with this, so a scene means the same in each:
 *
 *     compileScene(source, { ...hostLibraries(), readFile: withSkies() })
 */
export function hostLibraries(options: HostOptions = {}): Required<Pick<CompileOptions, 'contexts' | 'libraries'>> {
  const { modules = [], moduleNames = [], libraries = [], extend = (contexts: Contexts) => contexts } = options;
  const taken = libraries.find(one => assetLibraries.some(own => own.name === one.name));
  if (taken) throw new Error('Library ' + taken.name + ' is already one of the asset packages');
  return { contexts: extend(withUsed(assets([], options), modules, moduleNames)), libraries: [...assetLibraries, ...libraries] };
}
