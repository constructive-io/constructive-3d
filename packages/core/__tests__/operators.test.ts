import schema from '@fbp/spec/graph.schema.json';
import Ajv from 'ajv';

import {
  compileScene, createContextRegistry, type ExtensionContextDefinition, type ExtensionNodeType, fromLibrary, fromStorageGraph,
  operatorLibrary, operatorNamed, type Result, toStorageGraph,
} from '../dist/index.js';

const node = (type: string, made: string, more: Partial<ExtensionNodeType> = {}): ExtensionNodeType => ({
  type, inputs: [], props: [], outputs: [{ name: 'value', type: 'object' }], evaluate: () => ({ value: { made } }), ...more,
});
const adds = (context: string, ...nodes: ExtensionNodeType[]) => (base: readonly ExtensionContextDefinition[]): ExtensionContextDefinition[] => {
  const held = base.find(one => one.name === context);
  return held
    ? base.map(one => one === held ? { ...one, nodeTypes: [...one.nodeTypes, ...nodes] } : one)
    : [...base, { name: context, stage: 'geo' as const, nodeTypes: nodes }];
};
const acme = operatorLibrary('@acme/kit', '1.4.0', adds('geo', node('acme::lamp', 'acme', { menu: 'Street/Lighting', description: 'A lamp by Acme.' })));
const bolt = operatorLibrary('@bolt/kit', '2.0.1', adds('geo', node('bolt::lamp', 'bolt'), node('bolt::crate', 'bolt')));
const both = [(base: readonly ExtensionContextDefinition[]) => bolt.install(acme.install(base)), (base: readonly ExtensionContextDefinition[]) => acme.install(bolt.install(base))];
const orders = [['acme, then bolt', both[0]([])], ['bolt, then acme', both[1]([])]] as const;

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const compile = (text: string, options: Parameters<typeof compileScene>[1] = {}) => compileScene({ path: 'scene.c3d', text: 'c3d 2\n' + text }, options);
const refused = (text: string, options?: Parameters<typeof compileScene>[1]) => {
  const result = compile(text, options);
  if (!('diagnostics' in result)) throw new Error('Expected a diagnostic for: ' + text);
  return result.diagnostics.map(one => `[${one.code}] ${one.message}`).join('\n');
};
type Stored = { name: string; type: string; props?: { name: string; value?: unknown }[]; nodes?: Stored[] };
type Data = Record<string, unknown> & { identity?: string; library?: unknown };
/** What a stored node keeps in `/data`. */
/** Every node of a stored graph, at any depth. */
const every = (graph: { nodes?: unknown }): Stored[] => ((graph.nodes ?? []) as Stored[]).flatMap(one => [one, ...every(one)]);
/** The identities a scene saves, by node name. */
const added = (scene: Parameters<typeof toStorageGraph>[0]): { type: string; version: number; id: string }[] =>
  every(toStorageGraph(scene)).map(one => ({ at: one.name, ...dataOf(one) })).filter(one => one.identity).sort((a, b) => a.at < b.at ? -1 : 1)
    .map(one => ({ id: one.identity!, type: one.namespace + '::' + one.name, version: one.operatorVersion as number }));
const dataOf = (one: Stored): Data => (one.props?.find(prop => prop.name === '/data')?.value ?? {}) as Data;

describe.each(orders)('two libraries with the same short name (%s)', (_, contexts) => {
  test('a short name two namespaces share is an error that lists how to qualify it', () => {
    const message = refused('add /geo/l lamp', { contexts });
    expect(message).toContain('[ambiguous-type]');
    expect(message).toContain('acme::lamp or bolt::lamp');
  });

  test('a qualified name, with or without the context or the version, resolves', () => {
    for (const type of ['acme::lamp', 'geo:acme::lamp', 'acme::lamp::1', 'geo:acme::lamp::1']) {
      const scene = value(compile('add /geo/l ' + type, { contexts }));
      expect(added(scene)[0]).toMatchObject({ type: 'acme::lamp', version: 1 });
    }
    expect(added(value(compile('add /geo/l bolt::lamp', { contexts })))[0].type).toBe('bolt::lamp');
  });

  test('use NS::NAME as ALIAS binds a short name, and may bind the shared one', () => {
    const scene = value(compile('use bolt::lamp as lamp\nuse acme::lamp as glow\nadd /geo/a lamp\nadd /geo/b glow', { contexts }));
    expect(added(scene).map(one => one.type)).toEqual(['bolt::lamp', 'acme::lamp']);
  });

  test('a short name only one namespace has needs no qualifying', () => {
    expect(added(value(compile('add /geo/c crate', { contexts })))[0].type).toBe('bolt::crate');
  });

  test('completion offers each operator once, qualified where its short name would not resolve', () => {
    const { operators } = createContextRegistry(contexts);
    expect(operators.complete('geo', 'la').map(one => one.insert)).toEqual(['acme::lamp', 'bolt::lamp']);
    expect(operators.complete('geo', 'cr').map(one => [one.insert, one.qualified, one.library])).toEqual([['crate', false, '@bolt/kit']]);
    expect(operators.complete('geo', 'acme::')).toEqual([{
      insert: 'acme::lamp', qualified: true, context: 'geo', namespace: 'acme', name: 'lamp', version: 1, label: 'Lamp',
      menu: 'Street/Lighting', description: 'A lamp by Acme.', library: '@acme/kit',
    }]);
    expect(operators.complete('geo', 'geo:bolt::c').map(one => one.insert)).toEqual(['geo:bolt::crate']);
    expect(operators.complete('ch', 'geo:la')).toEqual([]);
  });
});

test('completion lists what a context can add, and nothing of another context', () => {
  const { operators } = createContextRegistry(acme.install([]));
  const geo = operators.complete('geo'), ch = operators.complete('ch');
  expect(geo.map(one => one.insert)).toEqual(expect.arrayContaining(['box', 'lamp', 'transform']));
  expect(geo.find(one => one.insert === 'box')).toMatchObject({ namespace: 'c3d', library: '@constructive-3d/core', qualified: false });
  expect(ch.map(one => one.insert)).toEqual(expect.arrayContaining(['lag', 'spring']));
  expect(ch.map(one => one.insert)).not.toContain('box');
  expect(geo.map(one => one.insert)).not.toContain('lag');
  // What it offers is what compiles.
  for (const { insert } of geo.filter(one => !one.qualified)) expect([insert, operators.resolve('geo', insert).name]).toEqual([insert, insert]);
});

test('the path decides the context: a prefix only asserts it, and an operator of another context is refused', () => {
  expect(added(value(compile('add /geo/b geo:box')))[0].id).toBe('geo/c3d::box::1');
  expect(refused('add /geo/b ch:box')).toContain('[wrong-context] ch:box names the context /ch, but the node is in /geo');
  expect(refused('add /ch/b box')).toContain('[wrong-context] box is not an operator of /ch: it belongs to /geo');
  expect(refused('add /ch/b c3d::box')).toContain('[wrong-context]');
  expect(refused('add /geo/b nope')).toContain('[unknown-extension-type] Unknown node type in /geo: nope');
});

test('a definition is refused without a namespace, and the same identity twice is a duplicate whatever the order', () => {
  expect(() => createContextRegistry(adds('geo', node('lamp', 'none'))([]))).toThrow('an operator needs a namespace: ns::lamp');
  expect(() => createContextRegistry(adds('geo', node('geo:acme::lamp', 'a'))([]))).not.toThrow();
  expect(() => createContextRegistry(adds('geo', node('ch:acme::lamp', 'a'))([]))).toThrow('it names the context /ch');
  const twice = adds('geo', node('acme::lamp', 'host'));
  for (const contexts of [twice(twice([]))]) expect(() => createContextRegistry(contexts)).toThrow('Duplicate node type in /geo: acme::lamp::1');
});

describe('versions', () => {
  const versions = operatorLibrary('@acme/kit', '2.0.0', adds('geo', node('acme::lamp', 'one'), node('acme::lamp::2', 'two'), node('acme::lamp', 'three', { version: 3 })));
  const contexts = versions.install([]), reversed = contexts.map(one => ({ ...one, nodeTypes: [...one.nodeTypes].reverse() }));

  test.each([['as installed', contexts], ['reversed', reversed]])('a reference without a version takes the highest, and the scene saves which (%s)', (_, installed) => {
    const scene = value(compile('add /geo/a lamp\nadd /geo/b acme::lamp::2\nadd /geo/c lamp::1', { contexts: installed }));
    expect(added(scene).map(one => one.version)).toEqual([3, 2, 1]);
    const graph = toStorageGraph(scene);
    const identities = every(graph).map(one => dataOf(one).identity).filter(Boolean);
    expect(identities.sort()).toEqual(['geo/acme::lamp::1', 'geo/acme::lamp::2', 'geo/acme::lamp::3']);
  });

  test('a version that is not installed is refused with the ones that are', () => {
    expect(refused('add /geo/l acme::lamp::7', { contexts })).toContain('[unknown-extension-version] acme::lamp has no version ::7 in /geo: it has ::1, ::2, ::3');
  });

  test('a saved scene keeps its version when a higher one is installed later', () => {
    const graph = toStorageGraph(value(compile('add /geo/l lamp', { contexts: acme.install([]) })));
    const later = operatorLibrary('@acme/kit', '1.9.0', adds('geo', node('acme::lamp', 'one'), node('acme::lamp::2', 'two')));
    const loaded = value(fromStorageGraph(graph, { libraries: [later] }));
    expect(added(value(compile('use @acme/kit\nadd /geo/l lamp', { libraries: [later] })))[0].version).toBe(2);
    expect(added(loaded)[0]).toMatchObject({ type: 'acme::lamp', version: 1 });
  });
});

describe('use LIBRARY', () => {
  test('a scene names a library the host allows, and it is installed for that scene alone', () => {
    const scene = value(compile('use @acme/kit\nadd /geo/l lamp', { libraries: [acme, bolt] }));
    expect(added(scene)[0].type).toBe('acme::lamp');
    expect(refused('add /geo/l lamp', { libraries: [acme, bolt] })).toContain('[unknown-extension-type]');
    // Both, in either order, mean the same.
    for (const text of ['use @acme/kit\nuse @bolt/kit', 'use @bolt/kit\nuse @acme/kit']) {
      expect(refused(text + '\nadd /geo/l lamp', { libraries: [acme, bolt] })).toContain('acme::lamp or bolt::lamp');
      expect(added(value(compile(text + '\nadd /geo/l bolt::lamp', { libraries: [bolt, acme] })))[0].type).toBe('bolt::lamp');
    }
  });

  test('a library the host does not allow is refused with what to install, and a scene never names a file', () => {
    expect(refused('use @acme/kit\nadd /geo/l lamp', { libraries: [bolt] }))
      .toContain('[missing-library] Library @acme/kit is not installed: install @acme/kit and let the host allow it (it allows @bolt/kit)');
    for (const path of ['./lamp.mjs', '/etc/passwd', '../kit/index.js', 'file:///tmp/x.js', 'https://example.com/x.js']) {
      expect(refused('use ' + path, { libraries: [acme] })).toMatch(/^\[(expansion|invalid-use)\]/);
    }
  });

  test('the same operator from two libraries must be pinned to one', () => {
    const fork = operatorLibrary('@fork/kit', '0.1.0', adds('geo', node('acme::lamp', 'fork')));
    for (const libraries of [[acme, fork], [fork, acme]]) {
      const use = 'use @acme/kit\nuse @fork/kit\n';
      expect(refused(use + 'add /geo/l acme::lamp', { libraries })).toContain('[ambiguous-library] geo/acme::lamp::1 is provided by @acme/kit and @fork/kit');
      const scene = value(compile(use + 'use acme::lamp from @fork/kit\nadd /geo/l lamp', { libraries }));
      const graph = toStorageGraph(scene);
      expect(every(graph).map(one => dataOf(one)).filter(one => one.identity).map(one => one.library)).toEqual([{ name: '@fork/kit', version: '0.1.0' }]);
      const aliased = toStorageGraph(value(compile(use + 'use acme::lamp from @fork/kit\nuse acme::lamp as bulb\nadd /geo/l bulb', { libraries })));
      expect(every(aliased).map(one => dataOf(one)).filter(one => one.identity).map(one => one.library)).toEqual([{ name: '@fork/kit', version: '0.1.0' }]);
      expect(refused(use + 'use acme::lamp from @bolt/kit\nadd /geo/l lamp', { libraries })).toContain('[missing-library] Library @bolt/kit does not provide geo/acme::lamp::1');
    }
  });

  test('a pin keeps the version it names', () => {
    const later = operatorLibrary('@acme/kit', '1.9.0', adds('geo', node('acme::lamp', 'one'), node('acme::lamp::2', 'two')));
    const use = 'use @acme/kit\n', options = { libraries: [later] };
    expect(added(value(compile(use + 'use acme::lamp::1 from @acme/kit\nadd /geo/l lamp', options)))[0].version).toBe(1);
    expect(added(value(compile(use + 'use acme::lamp::1 from @acme/kit\nadd /geo/l lamp::2', options)))[0].version).toBe(2);
    expect(added(value(compile(use + 'use acme::lamp from @acme/kit\nadd /geo/l lamp', options)))[0].version).toBe(2);
    expect(refused(use + 'use acme::lamp::1 from @acme/kit\nuse acme::lamp::2 from @acme/kit', options)).toContain('[duplicate-use]');
    // An alias that names its own library takes nothing from a pin to another.
    const fork = operatorLibrary('@fork/kit', '0.1.0', adds('geo', node('acme::lamp::2', 'fork'), node('acme::lamp::3', 'fork')));
    const two = { libraries: [later, fork] }, uses = use + 'use @fork/kit\nuse acme::lamp::1 from @acme/kit\n';
    expect(added(value(compile(uses + 'use acme::lamp from @fork/kit as bulb\nadd /geo/l bulb', two)))[0].version).toBe(3);
    expect(added(value(compile(uses + 'use acme::lamp as bulb\nadd /geo/l bulb', two)))[0].version).toBe(1);
  });

  test('a saved scene lists its libraries in the order they were installed', () => {
    const graph = toStorageGraph(value(compile('use @bolt/kit\nuse @acme/kit\nadd /geo/l acme::lamp', { libraries: [acme, bolt] })));
    const scene = every(graph).find(one => one.name === '@scene')!;
    expect((dataOf(scene) as { libraries?: { name: string }[] }).libraries?.map(one => one.name)).toEqual(['@bolt/kit', '@acme/kit']);
    // A host that had them installed already decides the order, whatever order the scene names them in.
    const hosted = toStorageGraph(value(compile('use @bolt/kit\nuse @acme/kit\nadd /geo/l acme::lamp', { contexts: bolt.install(acme.install([])) })));
    expect((dataOf(every(hosted).find(one => one.name === '@scene')!) as { libraries?: { name: string }[] }).libraries?.map(one => one.name)).toEqual(['@acme/kit', '@bolt/kit']);
  });

  test('a scene that imports another names the libraries the imported scene uses', () => {
    const files: Record<string, string> = { 'part.c3d': 'c3d 2\nuse @acme/kit\nadd /geo/l lamp\n' };
    const options = { libraries: [acme], readFile: (file: string) => files[file] };
    expect(refused('import part.c3d as part', options)).toContain('[missing-library] The imported scene uses @acme/kit: add use @acme/kit to this scene as well');
    expect(added(value(compile('use @acme/kit\nimport part.c3d as part', options)))[0].type).toBe('acme::lamp');
  });

  test('a library says what it provides without running an operator', () => {
    expect(bolt.provides).toEqual([
      { context: 'geo', namespace: 'bolt', name: 'lamp', version: 1 }, { context: 'geo', namespace: 'bolt', name: 'crate', version: 1 },
    ]);
    expect(() => operatorLibrary('./kit.mjs', '1.0.0', base => base)).toThrow('Expected a library name and version');
  });
});

describe('what a scene saves', () => {
  const text = 'use @acme/kit\nuse acme::lamp as glow\nadd /geo/a glow\nadd /geo/b box';
  const scene = value(compile(text, { libraries: [acme] })), graph = toStorageGraph(scene);
  const data = every(graph).map(dataOf);

  test('the node type stays scene:extension-N, and the graph is a published FBP 2.2.1 graph', () => {
    const types = every(graph).filter(one => dataOf(one).identity).map(one => one.type);
    expect(types).toHaveLength(2);
    for (const type of types) expect(type).toMatch(/^scene:extension-\d+$/);
    expect(JSON.stringify(graph)).not.toMatch(/"type":"[^"]*::/);
    const validate = new Ajv({ allErrors: true }).addKeyword('x-spec-rules').compile(schema);
    expect([validate(graph), validate.errors]).toEqual([true, null]);
  });

  test('each node carries its whole identity and the release it came from, and @scene the releases', () => {
    const lamp = data.find(one => one.name === 'lamp'), box = data.find(one => one.name === 'box');
    expect(lamp).toMatchObject({
      identity: 'geo/acme::lamp::1', context: 'geo', namespace: 'acme', name: 'lamp', operatorVersion: 1, library: { name: '@acme/kit', version: '1.4.0' },
    });
    expect(box).toMatchObject({ identity: 'geo/c3d::box::1', context: 'geo', namespace: 'c3d', name: 'box', operatorVersion: 1, library: { name: '@constructive-3d/core' } });
    expect(lamp).not.toHaveProperty('type');
    expect(data.find(one => Array.isArray(one.libraries))!.libraries).toEqual([{ name: '@acme/kit', version: '1.4.0' }]);
  });

  test('it loads by the saved identity: no alias, short name or load order is consulted again', () => {
    for (const libraries of [[acme, bolt], [bolt, acme]]) {
      const loaded = value(fromStorageGraph(graph, { libraries }));
      expect(added(loaded).map(one => one.type)).toEqual(['acme::lamp', 'c3d::box']);
      expect(toStorageGraph(loaded)).toEqual(graph);
    }
    // A second library with the same short name, installed since, changes nothing.
    expect(added(value(fromStorageGraph(graph, { contexts: bolt.install([]), libraries: [acme] })))[0].type).toBe('acme::lamp');
  });

  test('a missing library, or another major release of it, is refused with what to install', () => {
    const none = fromStorageGraph(graph, { libraries: [bolt] });
    expect('diagnostics' in none && none.diagnostics[0]).toMatchObject({ code: 'missing-library' });
    expect('diagnostics' in none && none.diagnostics[0].message).toContain('install @acme/kit@^1.4.0');
    const next = operatorLibrary('@acme/kit', '2.0.0', adds('geo', node('acme::lamp', 'acme')));
    const other = fromStorageGraph(graph, { libraries: [next] });
    expect('diagnostics' in other && other.diagnostics[0]).toMatchObject({ code: 'library-mismatch' });
    expect('diagnostics' in other && other.diagnostics[0].message).toContain('@acme/kit@1.4.0');
    const patch = operatorLibrary('@acme/kit', '1.5.2', adds('geo', node('acme::lamp', 'acme')));
    expect(added(value(fromStorageGraph(graph, { libraries: [patch] })))[0].type).toBe('acme::lamp');
  });
});

test('a value in a scene names an operator as a node type does', () => {
  const types = [{ type: 'acme::lamp' }, { type: 'bolt::lamp' }, { type: 'bolt::crate' }];
  expect(operatorNamed(types, 'crate')).toBe(types[2]);
  expect(operatorNamed(types, 'bolt::lamp')).toBe(types[1]);
  expect(operatorNamed(types, 'lamp')).toBeUndefined();
  expect(fromLibrary({ name: '@x/y', version: '1.0.0' }, [], adds('geo', node('x::y', 'x'))([]))[0].nodeTypes[0].library).toEqual({ name: '@x/y', version: '1.0.0' });
});
