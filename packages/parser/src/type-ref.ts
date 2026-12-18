/** A reference to an operator type as a scene writes it: `[ctx:][ns::]name[::ver]`. */
export interface TypeReference {
  /** A context the author asserts; the node's path decides the context. */
  context?: string;
  namespace?: string;
  name: string;
  version?: number;
}

/** A `use` line: a library the scene depends on, or an operator bound to a short name or pinned to one library. */
export type UseDirective =
  | { kind: 'library'; library: string }
  | { kind: 'operator'; namespace: string; name: string; version?: number; library?: string; alias?: string };

const reference = /^(?:([a-z][a-z0-9_-]*):(?!:))?(?:([a-zA-Z][a-zA-Z0-9_-]*)::)?([a-zA-Z][a-zA-Z0-9_-]*)(?:::([1-9][0-9]*))?$/;
const library = /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/;
const alias = /^[a-zA-Z][a-zA-Z0-9_-]*$/;

export function parseTypeReference(text: string): TypeReference | null {
  const match = typeof text === 'string' ? reference.exec(text) : null;
  if (!match) return null;
  const [, context, namespace, name, version] = match;
  if (version !== undefined && !Number.isSafeInteger(Number(version))) return null;
  return { ...(context && { context }), ...(namespace && { namespace }), name, ...(version && { version: Number(version) }) };
}

/** `ns::name`, with `::ver` when a version is given. */
export function formatTypeReference({ namespace, name, version }: Omit<TypeReference, 'context'>): string {
  return (namespace ? namespace + '::' : '') + name + (version === undefined ? '' : '::' + version);
}

export function isLibraryName(text: string): boolean {
  return typeof text === 'string' && text.length <= 214 && library.test(text);
}

export const useForms = 'use LIBRARY | use NS::NAME[::VER] [from LIBRARY] [as ALIAS]';

/** The words of a `use` line, `use` included, as a directive; or what is wrong with them. */
export function parseUse(words: readonly string[]): UseDirective | string {
  const [, subject, ...rest] = words;
  const expected = 'Expected ' + useForms;
  if (!subject) return expected;
  if (!rest.length) {
    if (isLibraryName(subject)) return { kind: 'library', library: subject };
    return subject.includes('::') ? expected
      : `use: '${subject}' is not a library name; a scene names an installed library such as @constructive-3d/buildings, never a file`;
  }
  const parsed = parseTypeReference(subject);
  if (!parsed || parsed.context || !parsed.namespace) return `use: '${subject}' is not a qualified operator (NS::NAME[::VER])`;
  const directive: UseDirective = { kind: 'operator', namespace: parsed.namespace, name: parsed.name, ...(parsed.version && { version: parsed.version }) };
  for (let at = 0; at < rest.length; at += 2) {
    const word = rest[at], value = rest[at + 1];
    if (word === 'from' && directive.library === undefined && directive.alias === undefined && value && isLibraryName(value)) directive.library = value;
    else if (word === 'as' && directive.alias === undefined && value && alias.test(value)) directive.alias = value;
    else return expected;
  }
  return directive;
}
