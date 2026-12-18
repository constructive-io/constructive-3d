import { formatTypeReference, isLibraryName, parseTypeReference, parseUse } from '@constructive-3d/parser';

import {
  type ExtensionContextDefinition, type ExtensionNodeType, fail, type LibraryRelease, type OperatorCompletion,
  type OperatorIdentity, type OperatorLibrary, type SourceLocation,
} from './types.js';

/** The namespace of the operators Constructive3D ships, and the library its built-in operators come from. */
export const CORE_NAMESPACE = 'c3d';
export const CORE_LIBRARY = '@constructive-3d/core';

const segment = /^[a-zA-Z][a-zA-Z0-9_-]*$/;

/** A definition with its identity resolved: what the registry indexes and the resolver returns. */
export interface OperatorDefinition extends OperatorIdentity {
  /** `ns::name`: the operator without its context or version. */
  readonly type: string;
  /** `context/ns::name::ver`: the whole identity. */
  readonly id: string;
  readonly library?: LibraryRelease;
  readonly label: string;
  readonly menu?: string;
  readonly description?: string;
  readonly icon?: string;
  readonly node: ExtensionNodeType;
}

/** What a scene's `use NS::NAME ...` lines bind: short names, and operators pinned to one library. */
export interface OperatorBindings {
  readonly aliases: ReadonlyMap<string, { namespace: string; name: string; version?: number; library?: string }>;
  readonly pins: ReadonlyMap<string, { readonly library: string; readonly version?: number }>;
}

export const operatorId = ({ context, namespace, name, version }: OperatorIdentity): string =>
  context + '/' + namespace + '::' + name + '::' + version;

const labelOf = (name: string): string => name.replace(/[-_]+/g, ' ').replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  .replace(/^./, first => first.toUpperCase());

/**
 * A node type with its identity written out: `type` as `ns::name`, and `namespace`, `name`, `version` and `label` set.
 * A built-in operator is in the `c3d` namespace of the core library; any other names its namespace.
 */
export function normalizeNodeType(context: string, node: ExtensionNodeType, builtin = false): ExtensionNodeType {
  const invalid = (why: string) => fail('invalid-extension-definition', 'Invalid node type in /' + context + ': ' + String(node?.type) + ' (' + why + ')');
  const reference = parseTypeReference(node?.type);
  if (!reference) return invalid('expected [ctx:]ns::name[::ver]');
  if (reference.context && reference.context !== context) return invalid('it names the context /' + reference.context);
  const namespace = node.namespace ?? reference.namespace ?? (builtin ? CORE_NAMESPACE : undefined);
  const name = node.name ?? reference.name, version = node.version ?? reference.version ?? 1;
  if (namespace === undefined) return invalid('an operator needs a namespace: ns::' + reference.name);
  if (typeof namespace !== 'string' || !segment.test(namespace) || typeof name !== 'string' || !segment.test(name)) return invalid('expected ns::name');
  if (!Number.isSafeInteger(version) || version < 1) return invalid('a version is a whole number from 1');
  if ((reference.namespace && reference.namespace !== namespace) || reference.name !== name || (reference.version && reference.version !== version)) {
    return invalid('its type and its namespace, name and version disagree');
  }
  const library = node.library ?? (builtin ? { name: CORE_LIBRARY } : undefined);
  if (library !== undefined && (!isLibraryName(library?.name) || (library.version !== undefined && typeof library.version !== 'string'))) {
    return invalid('expected a library { name, version }');
  }
  for (const key of ['label', 'menu', 'description', 'icon'] as const) {
    if (node[key] !== undefined && typeof node[key] !== 'string') return invalid(key + ' must be text');
  }
  return { ...node, type: namespace + '::' + name, namespace, name, version, label: node.label ?? labelOf(name), ...(library && { library }) };
}

const numbers = (version: string): number[] => version.split(/[.+-]/).slice(0, 3).map(part => Number(part) || 0);

/** Whether an installed release can stand in for the one a scene was saved with: the same major, and not older. */
export function releaseSatisfies(installed: string | undefined, saved: string | undefined): boolean {
  if (saved === undefined || installed === undefined) return true;
  const have = numbers(installed), want = numbers(saved);
  if (have[0] !== want[0]) return false;
  for (let at = 1; at < 3; at++) if (have[at] !== want[at]) return have[at] > want[at];
  return true;
}

const installHint = ({ name, version }: LibraryRelease): string => name + (version ? '@^' + version : '');

/** Every operator a registry holds, by context, and the one resolver that compiling, loading and completion share. */
export class OperatorIndex {
  private readonly contexts = new Map<string, Map<string, OperatorDefinition[]>>();

  constructor(contexts: readonly { readonly name: string; readonly nodeTypes: readonly ExtensionNodeType[] }[], builtin: (context: string, node: ExtensionNodeType) => boolean = () => false) {
    for (const { name: context, nodeTypes } of contexts) {
      const names = new Map<string, OperatorDefinition[]>();
      this.contexts.set(context, names);
      for (const raw of nodeTypes) {
        const node = normalizeNodeType(context, raw, builtin(context, raw));
        const { namespace, name, version, library, label, menu, description, icon } = node;
        const identity = { context, namespace, name, version };
        const held = names.get(name) ?? [];
        if (held.some(other => other.namespace === namespace && other.version === version && other.library?.name === library?.name)) {
          fail('duplicate-extension-type', 'Duplicate node type in /' + context + ': ' + formatTypeReference(identity) +
            (library ? ' from ' + library.name : ''));
        }
        held.push({ ...identity, type: node.type, id: operatorId(identity), label, node,
          ...(library && { library }), ...(menu && { menu }), ...(description && { description }), ...(icon && { icon }) });
        names.set(name, held);
      }
    }
  }

  /** Every operator, or those of one context. */
  list(context?: string): OperatorDefinition[] {
    const from = context === undefined ? [...this.contexts.values()] : [this.contexts.get(context) ?? new Map<string, OperatorDefinition[]>()];
    return from.flatMap(names => [...names.values()].flat());
  }

  /** Releases of the libraries installed, by name. */
  libraries(): Map<string, string | undefined> {
    return new Map(this.list().filter(({ library }) => library).map(({ library }) => [library.name, library.version]));
  }

  private elsewhere(context: string, namespace: string | undefined, name: string): string[] {
    return [...this.contexts].filter(([other, names]) => other !== context &&
      names.get(name)?.some(held => namespace === undefined || held.namespace === namespace)).map(([other]) => '/' + other).sort();
  }

  private one(found: OperatorDefinition[], library: string | undefined, source?: SourceLocation): OperatorDefinition {
    const [first] = found;
    const from = library === undefined ? found : found.filter(held => held.library?.name === library);
    if (!from.length) {
      fail('missing-library', 'Library ' + library + ' does not provide ' + first.id + ': it comes from ' +
        found.map(held => held.library?.name ?? 'the host').join(', '), source);
    }
    if (from.length > 1) {
      fail('ambiguous-library', first.id + ' is provided by ' + from.map(held => held.library?.name ?? 'the host').sort().join(' and ') +
        ': pin one with use ' + first.type + ' from LIBRARY', source);
    }
    return from[0];
  }

  /** The operator a reference written in a context means. Which library was installed first never decides. */
  resolve(context: string, text: string, source?: SourceLocation, bindings?: OperatorBindings): OperatorDefinition {
    const reference = parseTypeReference(text);
    if (!reference) fail('invalid-type-reference', 'Expected a node type [ctx:][ns::]name[::ver]: ' + text, source);
    if (reference.context && reference.context !== context) {
      fail('wrong-context', text + ' names the context /' + reference.context + ', but the node is in /' + context, source);
    }
    const alias = reference.namespace ? undefined : bindings?.aliases.get(reference.name);
    const namespace = reference.namespace ?? alias?.namespace, name = alias?.name ?? reference.name;
    const named = (this.contexts.get(context)?.get(name) ?? []).filter(held => namespace === undefined || held.namespace === namespace);
    const shown = formatTypeReference({ namespace, name });
    if (!named.length) {
      const others = this.elsewhere(context, namespace, name);
      if (others.length) fail('wrong-context', shown + ' is not an operator of /' + context + ': it belongs to ' + others.join(', '), source);
      fail('unknown-extension-type', 'Unknown node type in /' + context + ': ' + text, source);
    }
    const owners = [...new Set(named.map(held => held.type))].sort();
    if (owners.length > 1) {
      fail('ambiguous-type', 'Ambiguous node type in /' + context + ': ' + name + ' is ' + owners.join(' or ') +
        '; write one of them, or bind the name with use ' + owners[0] + ' as ' + name, source);
    }
    const held = bindings?.pins.get(owners[0]), pin = alias?.library && alias.library !== held?.library ? undefined : held;
    const library = alias?.library ?? pin?.library;
    const offered = library === undefined ? named : named.filter(held => held.library?.name === library);
    if (!offered.length) return this.one(named, library, source);
    const version = reference.version ?? alias?.version ?? pin?.version;
    const wanted = version ?? Math.max(...offered.map(held => held.version));
    const exact = offered.filter(held => held.version === wanted);
    if (!exact.length) {
      fail('unknown-extension-version', owners[0] + ' has no version ::' + wanted + ' in /' + context + ': it has ' +
        [...new Set(offered.map(held => '::' + held.version))].sort().join(', '), source);
    }
    return this.one(exact, library, source);
  }

  /** The operator a saved node names: its exact identity from the library it was saved with. Nothing is resolved again. */
  exact(identity: OperatorIdentity, library: LibraryRelease | undefined, source?: SourceLocation): OperatorDefinition {
    const id = operatorId(identity);
    const named = (this.contexts.get(identity.context)?.get(identity.name) ?? []).filter(held => held.namespace === identity.namespace);
    const found = named.filter(held => held.version === identity.version && (library === undefined || held.library?.name === library.name));
    if (!found.length) {
      if (library && !this.libraries().has(library.name)) {
        fail('missing-library', 'Library ' + library.name + ' is not installed, and ' + id + ' comes from it: install ' + installHint(library), source);
      }
      if (named.length) {
        fail('unknown-extension-version', id + ' is not installed' + (library ? ' from ' + library.name : '') + ': there is ' +
          named.map(held => '::' + held.version).sort().join(', ') + (library ? '; install ' + installHint(library) : ''), source);
      }
      fail('unknown-extension-type', 'Unknown node type: ' + id, source);
    }
    return this.one(found, library?.name, source);
  }

  /**
   * The node types that can be added in a context, for an editor: those whose name or qualified name begins with what
   * is typed. Each inserts its short name where that resolves to it, and its qualified name where it would not.
   */
  complete(context: string, typed = '', bindings?: OperatorBindings): OperatorCompletion[] {
    let partial = typed;
    const asserted = /^([a-z][a-z0-9_-]*):(?!:)(.*)$/.exec(typed);
    if (asserted) {
      if (asserted[1] !== context) return [];
      partial = asserted[2];
    }
    const prefix = asserted ? context + ':' : '', lower = partial.toLowerCase();
    const newest = new Map<string, OperatorDefinition>();
    for (const held of this.list(context)) {
      if (!(newest.get(held.type)?.version >= held.version)) newest.set(held.type, held);
    }
    const short = (held: OperatorDefinition): boolean => {
      try { return this.resolve(context, held.name, undefined, bindings).type === held.type; } catch { return false; }
    };
    const out: OperatorCompletion[] = [];
    const entry = (held: OperatorDefinition, insert: string, qualified: boolean): void => {
      out.push({ insert: prefix + insert, qualified, context, namespace: held.namespace, name: held.name, version: held.version, label: held.label,
        ...(held.menu && { menu: held.menu }), ...(held.description && { description: held.description }),
        ...(held.icon && { icon: held.icon }), ...(held.library && { library: held.library.name }) });
    };
    for (const [alias, bound] of bindings?.aliases ?? []) {
      const held = newest.get(bound.namespace + '::' + bound.name);
      if (held && alias !== held.name && alias.toLowerCase().startsWith(lower)) entry(held, alias, false);
    }
    for (const held of newest.values()) {
      const byName = held.name.toLowerCase().startsWith(lower), byOwner = held.type.toLowerCase().startsWith(lower);
      if (!byName && !byOwner) continue;
      const qualified = !short(held) || (!byName && byOwner) || partial.includes('::');
      entry(held, qualified ? held.type : held.name, qualified);
    }
    return out.sort((a, b) => a.insert < b.insert ? -1 : a.insert > b.insert ? 1 : 0);
  }
}

/** What a scene's `use` lines ask for: the libraries it depends on, and its bindings. */
export interface SceneUses {
  readonly libraries: readonly { readonly name: string; readonly source: SourceLocation }[];
  readonly bindings: OperatorBindings;
}

export function readUses(lines: readonly { readonly words: readonly string[]; readonly file: string; readonly line: number }[]): SceneUses {
  const libraries: { name: string; source: SourceLocation }[] = [];
  const aliases = new Map<string, { namespace: string; name: string; version?: number; library?: string }>();
  const pins = new Map<string, { library: string; version?: number }>();
  for (const { words, file, line } of lines) {
    if (words[0] !== 'use') continue;
    const source = { file, line }, parsed = parseUse(words);
    if (typeof parsed === 'string') fail('invalid-use', parsed, source);
    if (parsed.kind === 'library') {
      if (!libraries.some(({ name }) => name === parsed.library)) libraries.push({ name: parsed.library, source });
      continue;
    }
    const { namespace, name, version, library, alias } = parsed, type = namespace + '::' + name;
    if (alias !== undefined) {
      const held = aliases.get(alias);
      if (held && (held.namespace !== namespace || held.name !== name || held.version !== version || held.library !== library)) {
        fail('duplicate-use', 'use: ' + alias + ' is already bound to ' + formatTypeReference(held), source);
      }
      aliases.set(alias, { namespace, name, ...(version && { version }), ...(library && { library }) });
    } else if (library !== undefined) {
      const held = pins.get(type);
      if (held && (held.library !== library || held.version !== version)) {
        fail('duplicate-use', 'use: ' + type + ' is already pinned to ' + formatTypeReference({ namespace, name, version: held.version }) + ' from ' + held.library, source);
      }
      pins.set(type, { library, ...(version && { version }) });
    }
  }
  return { libraries, bindings: { aliases, pins } };
}

/** The one resolver every host shares: a scene names a library, and only one the host allows is installed. */
export function installLibraries(
  base: readonly ExtensionContextDefinition[] | undefined, allowed: readonly OperatorLibrary[] | undefined,
  wanted: readonly { readonly name: string; readonly version?: string; readonly source?: SourceLocation }[],
): readonly ExtensionContextDefinition[] | undefined {
  let contexts = base;
  const installed = () => new Set((contexts ?? []).flatMap(context => context.nodeTypes.map(node => node.library?.name)));
  for (const { name, version, source } of wanted) {
    if (name === CORE_LIBRARY || installed().has(name)) continue;
    const library = allowed?.find(one => one.name === name);
    if (!library) {
      fail('missing-library', 'Library ' + name + ' is not installed: install ' + installHint({ name, version }) +
        ' and let the host allow it' + (allowed?.length ? ' (it allows ' + allowed.map(one => one.name).join(', ') + ')' : ''), source);
    }
    contexts = library.install(contexts ?? []);
    if (!installed().has(name)) fail('invalid-library', 'Library ' + name + ' installed no operators of its own', source);
  }
  return contexts;
}

/** A library's manifest from its node types: what it provides, read without running any of it. */
export function libraryManifest(context: string, nodes: readonly ExtensionNodeType[]): OperatorIdentity[] {
  return nodes.map(node => {
    const { namespace, name, version } = normalizeNodeType(context, node);
    return { context, namespace, name, version };
  });
}

type Contexts = readonly ExtensionContextDefinition[];

/** `next` with every node type that `base` did not have marked as coming from a library release. */
export function fromLibrary(release: LibraryRelease, base: Contexts, next: Contexts): Contexts {
  return next.map(context => {
    const had = new Set(base.find(one => one.name === context.name)?.nodeTypes);
    const again = context.nodeTypes.find(node => !had.has(node) && !node.library &&
      [...had].some(held => held.library?.name === release.name && normalizeNodeType(context.name, held).type === normalizeNodeType(context.name, node).type &&
        (held.version ?? 1) === (node.version ?? 1)));
    if (again) throw new Error('Duplicate node type: ' + again.type + ' is already installed from ' + release.name);
    if (context.nodeTypes.every(node => had.has(node) || node.library)) return context;
    return { ...context, nodeTypes: context.nodeTypes.map(node => had.has(node) || node.library ? node : { ...node, library: release }) };
  });
}

/**
 * A library a host can allow: a package's name and version, and the function that adds its node types. What it
 * provides is read from the definitions alone; no operator runs.
 */
export function operatorLibrary(name: string, version: string, add: (base: Contexts) => Contexts): OperatorLibrary {
  if (!isLibraryName(name) || typeof version !== 'string' || !version) fail('invalid-library', 'Expected a library name and version: ' + name);
  const release = { name, version };
  const install = (base: Contexts): Contexts => fromLibrary(release, base, add(base));
  let provides: OperatorIdentity[] | undefined;
  return {
    name, version, install,
    get provides() {
      provides ??= install([]).flatMap(context => libraryManifest(context.name, context.nodeTypes.filter(node => node.library?.name === name)));
      return provides;
    },
  };
}

/** An operator's name without its namespace: `streetLamp` of `c3d::streetLamp`. */
export const operatorShortName = (type: string): string => type.slice(type.indexOf('::') + 1 || 0).replace(/^:/, '');

/**
 * The one of these a value in a scene names, as a node type is named: in full (`c3d::streetLamp`) or, where only one
 * has it, by its short name (`streetLamp`). A short name two of them share names neither.
 */
export function operatorNamed<T extends { readonly type: string }>(types: readonly T[], text: string): T | undefined {
  const exact = types.find(one => one.type === text);
  if (exact || text.includes(':')) return exact;
  const short = types.filter(one => one.type.includes('::') && operatorShortName(one.type) === text);
  return short.length === 1 ? short[0] : undefined;
}
