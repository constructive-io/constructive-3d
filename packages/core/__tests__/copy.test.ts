import { evaluate as evaluateGraph, type NodeDefinitionWithImpl } from '@fbp/evaluator';
import type { Graph, Node } from '@fbp/spec';

import {
  compileScene,   type ContextValue, type ContextValues, createContextRegistry, evaluateFrame, freeze, fromStorageGraph, isDeferredGeometry, isNumberList,
  resolveDeferredGeometry, type Result, serializeStorageGraph, settledGeometry, toStorageGraph,
} from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

const compile = (...lines: string[]) => compileScene({ path: 'copy.c3d', text: lines.join('\n') });
const node = 'add /geo/copy copy';
const box = 'add /geo/box box';
const wire = 'connect /geo/box/geometry /geo/copy/geometry';
const points = [[1, 2, 3], [4, 5, 6], [-5, 2, 1]];
const set = (key: string, data: unknown) => 'set ' + key + ' ' + JSON.stringify(data);
const geometry = (scene: ReturnType<typeof evaluateFrame>) =>
  value(scene).contexts.geo.find(entry => entry.path === '/geo/copy').outputs.geometry;
const copies = (result: ContextValue) =>
  (result as { geometries: { geometry: ContextValue; translate: number[]; rotate?: number[] }[] }).geometries;

test.each([[points], [{ points }], [{ samples: points }]])('copies one wired immutable descriptor at the authored points: %j', samples => {
  const scene = value(compile(box, node, set('points', samples), wire));
  const frame = evaluateFrame(scene, 0);
  const output = geometry(frame);
  const template = value(frame).contexts.geo.find(entry => entry.path === '/geo/box').outputs.geometry;
  expect(output).toEqual({ kind: 'merge', geometries: points.map(translate => ({
    kind: 'transform', geometry: template, translate, scale: [1, 1, 1],
  })) });
  expect(Object.isFrozen(output)).toBe(true);
  expect(Object.isFrozen(copies(output))).toBe(true);
  for (const entry of copies(output)) {
    expect(entry.geometry).toBe(template);
    expect(Object.isFrozen(entry)).toBe(true);
    expect(Object.isFrozen(entry.translate)).toBe(true);
  }
  const stored = JSON.parse(serializeStorageGraph(toStorageGraph(scene)));
  expect(geometry(evaluateFrame(value(fromStorageGraph(stored)), 0))).toEqual(output);
});

const geoNodes = createContextRegistry().get('geo').nodeTypes;
const geoNode = (type: string, props: ContextValues = {}) => (inputs: ContextValues) =>
  geoNodes.find(entry => entry.type === type).evaluate({ path: '/geo/' + type, frame: 0, time: 0, fps: 24, inputs, props });
const definition = (name: string, inputs: string[], props: string[], impl: NodeDefinitionWithImpl['impl']): NodeDefinitionWithImpl => ({
  context: 'geo', category: 'geo', name, inputs: inputs.map(name => ({ name })), outputs: [{ name: 'geometry' }],
  props: props.map(name => ({ name })), impl,
});
const definitions: NodeDefinitionWithImpl[] = [
  definition('value', [], ['value'], (_inputs, props) => ({ geometry: props.value })),
  definition('box', [], [], () => geoNode('c3d::box', { width: 1, height: 1, depth: 1 })({})),
  definition('transform', ['geometry', 'sy'], [], inputs => geoNode('c3d::transform')(inputs)),
  definition('place', ['geometry', 'point'], ['orient'], (inputs, props) => geoNode('c3d::place', props)(inputs)),
  definition('merge', ['items'], [], inputs => geoNode('c3d::merge')(inputs)),
];
const fbpNode = (name: string, type: string, props: Record<string, unknown> = {}): Node =>
  ({ name, type, props: Object.entries(props).map(([name, value]) => ({ name, value })) });
const edge = (node: string, port: string, to: string, input: string) => ({ src: { node, port }, dst: { node: to, port: input } });

/** copy written out as the pattern it is a shortcut for: core:forEach(items = points) ending in place, then merge. */
function stamp(samples: unknown, orient: string, inner: { nodes: Node[]; edges: Graph['edges']; geometry: string }): Graph {
  return {
    name: 'copy', context: 'geo',
    nodes: [
      fbpNode('points', 'geo:value', { value: { literal: samples } }),
      fbpNode('box', 'geo:box'),
      { name: 'each', type: 'core:forEach', nodes: [
        fbpNode('item', 'core:graphInput', { portName: 'item' }),
        fbpNode('geometry', 'core:graphInput', { portName: 'geometry' }),
        ...inner.nodes,
        fbpNode('place', 'geo:place', { orient }),
        fbpNode('placed', 'core:graphOutput', { portName: 'placed' }),
      ], edges: [
        ...inner.edges,
        edge(inner.geometry, inner.geometry === 'geometry' ? 'value' : 'geometry', 'place', 'geometry'),
        edge('item', 'value', 'place', 'point'),
        edge('place', 'geometry', 'placed', 'value'),
      ] },
      fbpNode('merge', 'geo:merge'),
    ],
    edges: [
      edge('points', 'geometry', 'each', 'items'), edge('box', 'geometry', 'each', 'geometry'),
      edge('each', 'placed', 'merge', 'items'),
    ],
  };
}
const run = (graph: Graph) => evaluateGraph(graph as never, { definitions, outputNode: 'merge', outputPort: 'geometry' });

test.each(['full', 'horizontal', 'none'])('equals core:forEach + place + merge in @fbp/evaluator (%s)', async orient => {
  const samples = { samples: [
    { position: [1, 2, 3], tangent: [0, 1, 1], side: [-1, 0, 0], scale: 2 },
    { position: [4, 0, 0], tangent: [1, 0, 0] }, [-5, 2, 1],
  ] };
  const scene = value(compile(box, node, set('orient', orient), set('points', samples), wire));
  const expanded = await run(stamp(samples.samples, orient, { nodes: [], edges: [], geometry: 'geometry' }));
  expect(geometry(evaluateFrame(scene, 0))).toEqual(expanded);
});

test('per-point attributes drive the stamped geometry through core:forEach parameters', async () => {
  const samples = [{ position: [0, 0, 0], floors: 3 }, { position: [5, 0, 0], attributes: { floors: 4 } }, [10, 0, 0]];
  const result = await run(stamp(samples, 'full', {
    nodes: [fbpNode('floors', 'core:graphProp', { propName: 'floors', dataType: 'number', default: 2 }),
      fbpNode('tall', 'geo:transform', { sy: { ref: './floors' } })],
    edges: [edge('geometry', 'value', 'tall', 'geometry')],
    geometry: 'tall',
  })) as { geometries: { translate: number[]; geometry: { scale: number[] } }[] };
  expect(result.geometries.map(item => [item.translate, item.geometry.scale[1]])).toEqual([
    [[0, 0, 0], 3], [[5, 0, 0], 4], [[10, 0, 0], 2],
  ]);
});

test('accepts point wrappers from object wires', () => {
  const scene = value(compile(
    box, 'add /geo/ground heightfield', 'set grid {"columns":2,"rows":2,"origin":[0,0],"spacing":[1,1],"heights":[0,0,0,0]}',
    'add /geo/samples drape', set('feature', { kind: 'point', position: [0, 0, 0], points }),
    'connect /geo/ground/heightfield /geo/samples/heightfield',
    node, 'connect /geo/samples/feature /geo/copy/points', wire,
  ));
  expect(copies(geometry(evaluateFrame(scene, 0))).map(item => item.translate)).toEqual(points);
});

test.each(['full', 'horizontal', 'none'])('applies scale and the %s orientation mode', orient => {
  const samples = [{ position: [1, 2, 3], tangent: [0, 1, 1], side: [-1, 0, 0], scale: 2 }];
  const scene = value(compile(box, node, set('orient', orient), set('points', samples), wire));
  const [item] = copies(geometry(evaluateFrame(scene, 0)));
  expect(item).toMatchObject({ translate: [1, 2, 3], scale: [2, 2, 2] });
  if (orient === 'full') expect(item.rotate).toEqual([-45, -90, 0]);
  if (orient === 'horizontal') expect(item.rotate).toEqual([0, -90, 0]);
  if (orient === 'none') expect(item.rotate).toBeUndefined();
});

test('allows an empty set of samples', () => {
  const scene = value(compile(box, node, 'set points []', wire));
  expect(geometry(evaluateFrame(scene, 0))).toEqual({ kind: 'merge', geometries: [] });
});

test.each(['set seed 1', 'set graph {"nodes":[],"edges":[]}'])('has no seed or graph prop: %s', line => {
  expect(compile(box, node, 'set points []', line, wire)).toMatchObject({
    diagnostics: [{ code: 'unknown-extension-prop' }],
  });
});

test.each([
  [['set points []'], 'geometry must be a descriptor object'],
  [[wire], 'points must be an array'],
  [['set orient unknown', 'set points []', wire], 'orient must be'],
  [['set instances many', 'set points []', wire], 'instances must be off or on'],
  [['set points [[1,2]]', wire], 'point 0: point must be a finite XYZ vector'],
  [['set points [{"position":[0,0,0],"tangent":[1,0,0],"side":[2,0,0]}]', wire], 'degenerate frame'],
  [['set points [[0,0,0],{"position":[0,0,0],"tangent":[0,0,0]}]', wire], 'point 1: degenerate frame'],
])('reports invalid copy inputs: %j', (lines, message) => {
  const scene = value(compile(box, node, ...lines));
  expect(evaluateFrame(scene, 0)).toMatchObject({ diagnostics: [{ code: 'invalid-copy', message: expect.stringContaining(message) }] });
});

test('with instances on, each mesh is there once with a matrix for each point', () => {
  const samples = [[1, 2, 3], { position: [4, 5, 6], scale: 2 }, { position: [0, 0, 0], tangent: [0, 0, -1], scale: [1, 2, 3] }];
  const frame = evaluateFrame(value(compile(box, node, set('points', samples), 'set instances on', wire)), 0);
  const template = value(frame).contexts.geo.find(entry => entry.path === '/geo/box').outputs.geometry;
  const output = geometry(frame) as unknown as { kind: string; geometries: { kind: string; geometry: unknown; matrices: number[] }[] };
  expect(output.geometries).toHaveLength(1);
  expect(output.geometries[0].geometry).toBe(template);
  expect(output.geometries[0].kind).toBe('instances');
  // Moved; moved and scaled; and turned so that +x is the tangent (a quarter turn about y), each axis scaled.
  expect(output.geometries[0].matrices.map(v => Math.round(v * 1e9) / 1e9 + 0)).toEqual([
    1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1,
    2, 0, 0, 0, 0, 2, 0, 0, 0, 0, 2, 0, 4, 5, 6, 1,
    0, 0, -1, 0, 0, 2, 0, 0, 3, 0, 0, 0, 0, 0, 0, 1,
  ]);
  // A merge of meshes is each of them at the same places; anything else is refused; no points, nothing.
  const merged = ['add /geo/a box', 'add /geo/b box', 'add /geo/both merge', 'connect /geo/a/geometry /geo/both/a', 'connect /geo/b/geometry /geo/both/b',
    node, 'set instances on', 'connect /geo/both/geometry /geo/copy/geometry'];
  const two = geometry(evaluateFrame(value(compile(...merged, set('points', points))), 0)) as unknown as typeof output;
  expect(two.geometries.map(one => [one.kind, one.matrices.length])).toEqual([['instances', 48], ['instances', 48]]);
  expect(two.geometries[0].matrices).toBe(two.geometries[1].matrices);
  expect(geometry(evaluateFrame(value(compile(...merged, 'set points []')), 0))).toEqual({ kind: 'merge', geometries: [] });
  const nested = ['add /geo/inner copy', set('points', [[0, 0, 0]]), 'connect /geo/box/geometry /geo/inner/geometry', node, 'set instances on', set('points', points),
    'connect /geo/inner/geometry /geo/copy/geometry'];
  expect(evaluateFrame(value(compile(box, ...nested)), 0)).toMatchObject({ diagnostics: [{ code: 'invalid-copy', message: expect.stringContaining('geometry must be a mesh or a merge of meshes') }] });
});

test('normalization shares plugin output branches but still rejects cycles', () => {
  const leaf = { array: [1, 2, 3] };
  const cyclic: Record<string, unknown> = {};
  cyclic.self = cyclic;
  const scene = value(compileScene({ path: 'dag.c3d', text: 'add /test/value test::value' }, { contexts: [{
    name: 'test', stage: 'evaluate', nodeTypes: [{
      type: 'test::value', inputs: [], props: [], outputs: [{ name: 'value', type: 'object' }],
      evaluate: ({ frame }) => ({ value: frame ? cyclic as ContextValue : { a: leaf, b: leaf } }),
    }],
  }] }));
  const output = value(evaluateFrame(scene, 0)).contexts.test[0].outputs.value as { a: object; b: object };
  expect(output.a).toBe(output.b);
  expect(output.a).not.toBe(leaf);
  expect(Object.isFrozen(output.a)).toBe(true);
  expect(Object.isFrozen(leaf)).toBe(false);
  expect(evaluateFrame(scene, 1)).toMatchObject({ diagnostics: [{ code: 'invalid-extension-output' }] });
});

test('with a type, a node is made at each point from the point\'s data, and each different making once', () => {
  const sites = [
    { position: [0, 0, 0], attributes: { wide: 2, tall: 3 } }, { position: [5, 0, 0], attributes: { wide: 2, tall: 3 } },
    { position: [10, 0, 0], wide: 4, attributes: { wide: 9, tall: 1 } }, [15, 0, 0],
  ];
  const typed = (...more: string[]) => evaluateFrame(value(compile(node, 'set type box', set('points', sites), ...more)), 0);
  const made = geometry(typed(set('props', { depth: 7 }), set('bind', { width: 'wide', height: { from: 'tall', scale: 2, offset: 1 } }))) as { geometries: { geometry: { args: number[] }; translate: number[] }[] };
  // A field of the point itself comes before its attributes; a number is scaled and moved; a point with no data
  // leaves the node its own settings.
  expect(made.geometries.map(one => [one.translate[0], ...one.geometry.args])).toEqual([[0, 2, 7, 7], [5, 2, 7, 7], [10, 4, 3, 7], [15, 1, 1, 7]]);
  expect(made.geometries[0].geometry).toBe(made.geometries[1].geometry);
  const drawn = geometry(typed('set instances on', set('bind', { width: 'wide' }))) as { geometries: { kind: string; matrices: number[] }[] };
  expect(drawn.geometries.map(one => [one.kind, one.matrices.length / 16])).toEqual([['instances', 2], ['instances', 1], ['instances', 1]]);
  // A box has no glass, so the copy gives none.
  expect(value(typed()).contexts.geo[0].outputs.glass).toEqual({ kind: 'merge', geometries: [] });
  for (const [wrong, message] of [
    ['set type copy', 'type must name a node type'], ['set type nothing', 'type must name a node type'],
    [set('bind', { girth: 'wide' }), 'c3d::box has no setting girth'], [set('props', { girth: 1 }), 'c3d::box has no setting girth'],
    [set('bind', { width: 3 }), 'bind width must name a point field'],
  ]) expect(typed(wrong)).toMatchObject({ diagnostics: [{ code: 'invalid-copy', message: expect.stringContaining(message) }] });
});

test('places copied are places: each stands at every point, turned as a shape would be, and keeps what it carries', () => {
  // A lamp whose lantern hangs a unit out along its own +z, and two posts facing opposite ways across a street.
  const lantern = { points: [{ position: [0, 3.8, 1], side: [0, 0, 1] }] };
  const posts = [{ position: [-4, 0, 10], side: [1, 0, 0] }, { position: [4, 2, 20], side: [-1, 0, 0] }];
  const scene = value(compile(node, set('orient', 'horizontal'), set('points', posts),
    'add /geo/lamp attributeSet', set('points', lantern.points), set('attributes', [{ name: 'color', value: [1, 0.9, 0.7] }]),
    'connect /geo/lamp/points /geo/copy/geometry',
    'add light', 'name lights', 'light point', 'connect /geo/copy/points /obj/lights/points'));
  const frame = value(evaluateFrame(scene, 0));
  const { points: placed, geometry: seen } = frame.contexts.geo.find(entry => entry.path === '/geo/copy').outputs as
    { points: { points: { position: number[]; attributes: { color: number[] }; side: number[] }[] }; geometry: { primitive: string; vertices: number[][] } };
  const near = (a: number[], b: number[]) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i], 9));
  expect(placed.points).toHaveLength(2);
  // Each lantern hangs toward the street from its own post, and its own way out is turned with it.
  near(placed.points[0].position, [-3, 3.8, 10]);
  near(placed.points[1].position, [3, 5.8, 20]);
  near(placed.points[0].side, [1, 0, 0]);
  near(placed.points[1].side, [-1, 0, 0]);
  expect(placed.points[1].attributes.color).toEqual([1, 0.9, 0.7]);
  expect(seen.primitive).toBe('points');
  near(seen.vertices[1], [3, 5.8, 20]);
  // And a light of the scene stands at each, in the colour the place gives.
  const lights = frame.objects.find(object => object.path === '/obj/lights').lightInstances;
  near([...lights[0].position], [-3, 3.8, 10]);
  expect(lights[1].color).toEqual([1, 0.9, 0.7]);
  // A shape copied gives no places.
  const shape = value(evaluateFrame(value(compile(box, node, set('points', points), wire)), 0));
  expect(shape.contexts.geo.find(entry => entry.path === '/geo/copy').outputs.points).toEqual({ points: [] });
});

test('places are given as lights too: each with its colour, its strength and the way it faces', () => {
  const scene = value(compile(
    'add /geo/panes attributeSet', set('points', [{ position: [0, 3, 2], normal: [0, 0, 1] }, { position: [1, 6, 2], normal: [0, 0, 1], intensity: 0.5 }]),
    set('attributes', [{ name: 'color', value: [1, 0.6, 0.3] }]),
    node, set('orient', 'horizontal'), set('points', [{ position: [10, 0, 0], side: [1, 0, 0] }, { position: [-10, 1, 0], side: [-1, 0, 0] }]),
    'connect /geo/panes/points /geo/copy/geometry'));
  const frame = value(evaluateFrame(scene, 0));
  const of = (path: string) => frame.contexts.geo.find(entry => entry.path === path).outputs.lights as
    { primitive: string; vertices: number[][]; colors?: number[][]; intensities?: number[]; normals?: number[][] };
  // The panes as they are given: one says how strong it is, so each has a strength, 1 where it does not say.
  expect(of('/geo/panes')).toEqual({ primitive: 'lights', vertices: [[0, 3, 2], [1, 6, 2]], colors: [[1, 0.6, 0.3], [1, 0.6, 0.3]],
    intensities: [1, 0.5], normals: [[0, 0, 1], [0, 0, 1]] });
  // And copied to two houses that face each other: four panes, each facing out from its own house.
  const copied = of('/geo/copy');
  expect(copied.primitive).toBe('lights');
  expect(copied.vertices).toHaveLength(4);
  const near = (a: number[], b: number[]) => a.forEach((x, i) => expect(x).toBeCloseTo(b[i], 9));
  near(copied.vertices[0], [12, 3, 0]);
  near(copied.normals[0], [1, 0, 0]);
  near(copied.vertices[2], [-12, 4, 0]);
  near(copied.normals[2], [-1, 0, 0]);
  expect(copied.intensities).toEqual([1, 0.5, 1, 0.5]);
  // Places that say nothing are plain lights, and a shape copied gives none.
  const plain = value(evaluateFrame(value(compile('add /geo/panes attributeSet', set('points', [[0, 0, 0]]), set('attributes', [{ name: 'a', value: 1 }]))), 0));
  expect(plain.contexts.geo.find(entry => entry.path === '/geo/panes').outputs.lights).toEqual({ primitive: 'lights', vertices: [[0, 0, 0]] });
  const shape = value(evaluateFrame(value(compile(box, node, set('points', points), wire)), 0));
  expect(shape.contexts.geo.find(entry => entry.path === '/geo/copy').outputs.lights).toEqual({ primitive: 'lights', vertices: [] });
});

test('with levels, a thing copied is made with other settings from each distance outward, or not drawn', () => {
  const sites = [{ position: [0, 0, 0], attributes: { wide: 2 } }, { position: [5, 0, 0], attributes: { wide: 2 } }, { position: [10, 0, 0], attributes: { wide: 4 } }];
  const typed = (...more: string[]) => evaluateFrame(value(compile(node, 'set type box', set('points', sites), set('bind', { width: 'wide' }), 'set instances on', ...more)), 0);
  const leveled = geometry(typed(set('levels', [{ distance: 40, props: { height: 9 } }, { distance: 200, props: null }]), 'set cell 32')) as unknown as
    { geometries: { kind: string; cell: number; matrices: number[]; levels: { distance: number; geometry: { args: number[] } | null }[] }[] };
  // Each different making is one thing with its levels, at every place it stands.
  expect(leveled.geometries.map(one => [one.kind, one.cell, one.matrices.length / 16])).toEqual([['instances', 32, 2], ['instances', 32, 1]]);
  expect(leveled.geometries[0].levels.map(level => [level.distance, level.geometry?.args ?? null])).toEqual([[0, [2, 1, 1]], [40, [2, 9, 1]], [200, null]]);
  expect(leveled.geometries[1].levels[1].geometry?.args).toEqual([4, 9, 1]);
  for (const [lines, message] of [
    [[set('levels', [{ distance: 40, props: null }])], undefined],
    [[set('levels', { distance: 40 })], 'levels must be a list'],
    [[set('levels', [{ distance: 40, props: null }, { distance: 30, props: null }])], 'levels[1].distance must be a number, more than the one before it'],
    [[set('levels', [{ distance: 40, props: { tall: 1 } }])], 'has no setting tall'],
    [[set('levels', [{ distance: 40, props: 3 }])], 'levels[0].props must be settings'],
    [[set('levels', [{ distance: 40, plainer: 0.3 }, { distance: 90, props: { height: 9 }, plainer: 0.6 }])], undefined],
    [[set('levels', [{ distance: 40, plainer: 0 }])], 'levels[0].plainer must be a size in metres'],
    [[set('levels', [{ distance: 40 }])], 'levels[0].props must be settings'],
    [['set cell 0'], 'cell must be a number more than 0'],
  ] as const) {
    const result = typed(...lines);
    if (message === undefined) expect('value' in result).toBe(true);
    else expect(result).toMatchObject({ diagnostics: [{ code: 'invalid-copy', message: expect.stringContaining(message) }] });
  }
  expect(evaluateFrame(value(compile(node, 'set type box', set('points', sites), set('levels', [{ distance: 40, props: null }]))), 0))
    .toMatchObject({ diagnostics: [{ code: 'invalid-copy', message: expect.stringContaining('levels need instances on') }] });
});

test('where the host makes geometry when it is wanted, a copy gives descriptions and the same key is the same geometry', () => {
  const sites = [{ position: [0, 0, 0], attributes: { wide: 2 } }, { position: [5, 0, 0], attributes: { wide: 2 } }, { position: [10, 0, 0], attributes: { wide: 4 } }];
  const scene = value(compile(node, 'set type box', set('points', sites), set('bind', { width: 'wide' }), 'set instances on', set('levels', [{ distance: 40, props: { height: 9 } }])));
  const lazy = geometry(evaluateFrame(scene, 0, { deferGeometry: true })) as unknown as { geometries: { matrices: number[]; levels: { distance: number; geometry: unknown }[] }[] };
  const keys = lazy.geometries.flatMap(one => one.levels.map(level => level.geometry as { kind: string; key: string }));
  expect(keys.every(isDeferredGeometry)).toBe(true);
  expect(new Set(keys.map(one => one.key)).size).toBe(4);
  // What a key gives is what the host that waits for nothing is given, and the same every time it is asked.
  const whole = geometry(evaluateFrame(scene, 0)) as unknown as typeof lazy;
  lazy.geometries.forEach((one, i) => one.levels.forEach((level, k) => {
    const made = resolveDeferredGeometry((level.geometry as { key: string }).key);
    expect(made).toEqual(whole.geometries[i].levels[k].geometry);
    expect(resolveDeferredGeometry((level.geometry as { key: string }).key)).toEqual(made);
  }));
  expect(settledGeometry(lazy)).toEqual(whole);
  expect(resolveDeferredGeometry('no such key')).toBeUndefined();
  // A plainer level is a thing of its own: its key says its size, and with its own settings it says them too.
  const far = geometry(evaluateFrame(value(compile(node, 'set type box', set('points', sites.slice(0, 1)), 'set instances on', set('levels', [{ distance: 40, plainer: 0.3 }, { distance: 90, props: { height: 9 }, plainer: 0.6 }]))), 0, { deferGeometry: true })) as unknown as typeof lazy;
  const [near, mid, last] = far.geometries[0].levels.map(level => (level.geometry as { key: string }).key);
  expect(mid).toBe(near + ' plainer 0.3');
  expect(last).toMatch(/"height":9.* plainer 0\.6$/);
  expect(resolveDeferredGeometry(mid)).toEqual(resolveDeferredGeometry(near));
  // A copy with no levels is one level, made when wanted.
  const plain = geometry(evaluateFrame(value(compile(node, 'set type box', set('points', sites), 'set instances on')), 0, { deferGeometry: true })) as unknown as typeof lazy;
  expect(plain.geometries.map(one => one.levels.map(level => [level.distance, isDeferredGeometry(level.geometry)]))).toEqual([[[0, true]]]);
});

test('a long list of plain numbers is not frozen, and what holds it is', () => {
  const corners = Array.from({ length: 300 }, (_, i) => i * 0.5), mixed = [...corners.slice(0, 80), 'a'];
  const mesh = freeze({ primitive: 'mesh', positions: corners, few: [1, 2, 3], mixed });
  expect([Object.isFrozen(mesh), Object.isFrozen(mesh.positions), Object.isFrozen(mesh.few), Object.isFrozen(mesh.mixed)]).toEqual([true, false, true, true]);
  expect([isNumberList(corners), isNumberList([1, 2, 3]), isNumberList(mixed)]).toEqual([true, false, false]);
});
