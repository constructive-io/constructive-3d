import { compileScene, evaluateFrame, type Result } from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

const compile = (...lines: string[]) => value(compileScene({ path: 'attributes.c3d', text: lines.join('\n') }));
const geo = (lines: string[], path: string, frame = 0) =>
  value(evaluateFrame(compile(...lines), frame)).contexts.geo.find(node => node.path === path)!.outputs;
const json = (data: unknown) => JSON.stringify(data);

type Sample = { position: number[]; tangent?: number[]; side?: number[]; attributes: Record<string, unknown> };

function mix32(n: number): number {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}

function fnv1a(name: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < name.length; i++) hash = Math.imul(hash ^ name.charCodeAt(i), 0x01000193);
  return hash >>> 0;
}

const unitRandom = (seed: number, index: number, name: string) => {
  const key = (seed >>> 0) ^ Math.imul(Math.floor(seed / 0x100000000) >>> 0, 0x9e3779b1);
  return mix32(mix32(key + Math.imul(index, 0x9e3779b1)) ^ fnv1a(name)) / 4294967296;
};

const random = (seed: number, attributes: unknown, extra: string[] = []) => [
  'add /geo/sample resample',
  'set curve ' + json({ kind: 'curve', vertices: [[0, 0, 0], [40, 0, 0]] }),
  'set count 9',
  'add /geo/lots attributeRandom',
  'set seed ' + seed,
  'set attributes ' + json(attributes),
  'connect /geo/sample/geometry /geo/lots/points',
  ...extra,
];

const specs = [
  { name: 'height', type: 'number', min: 3, max: 5 },
  { name: 'floors', type: 'integer', min: 2, max: 8 },
  { name: 'style', type: 'choice', choices: ['brick', 'glass', 'never'], weights: [3, 1, 0] },
];

test('attributeRandom chooses what fits: a choice with sizes is drawn from those within a number on the point', () => {
  const lines = (attributes: unknown) => [
    'add /geo/spaces attributeRandom', 'set seed 7', 'set attributes ' + json(attributes),
    'set points ' + json([2.5, 3.2, 4.4, 4.8, 5.3, 6, 9].flatMap(length => Array.from({ length: 60 }, (_, i) => ({ position: [i, 0, length], attributes: { length } })))),
  ];
  const car = { name: 'kind', type: 'choice', choices: ['micro', 'small', 'saloon', 'pickup'], sizes: [3.1, 4.3, 5.1, 5.8], weights: [1, 4, 6, 2], within: 'length' };
  const { points } = geo(lines([car]), '/geo/spaces') as { points: Sample[] };
  const size: Record<string, number> = { micro: 3.1, small: 4.3, saloon: 5.1, pickup: 5.8 };
  const drawn = new Map<number, Set<string>>();
  for (const sample of points) {
    const room = sample.attributes.length as number, kind = sample.attributes.kind as string;
    // Nothing is larger than its room, but where nothing fits: then the smallest.
    if (room >= 3.1) expect(size[kind]).toBeLessThanOrEqual(room); else expect(kind).toBe('micro');
    drawn.set(room, (drawn.get(room) ?? new Set()).add(kind));
  }
  expect([...drawn.get(3.2)!]).toEqual(['micro']);
  expect([...drawn.get(4.8)!].sort()).toEqual(['micro', 'small']);
  expect(drawn.get(9)!.size).toBe(4);
  // The same seed draws the same again, and what is wrong is said.
  expect((geo(lines([car]), '/geo/spaces') as { points: Sample[] }).points).toEqual(points);
  const wrong = (spec: object) => { try { geo(lines([{ ...car, ...spec }]), '/geo/spaces'); } catch (error) { return String(error); } return ''; };
  expect(wrong({ sizes: [1, 2] })).toContain('sizes must be finite numbers, one per choice');
  expect(wrong({ within: undefined })).toContain('within must name the attribute');
  expect(wrong({ within: 'width' })).toContain('no number width');
});

test('attributeRandom writes seeded number, integer and weighted choice attributes per point', () => {
  const { points, geometry } = geo(random(42, specs), '/geo/lots') as { points: Sample[]; geometry: unknown };
  expect(points).toHaveLength(10);
  expect(geometry).toEqual({ primitive: 'points', vertices: points.map(sample => sample.position) });
  points.forEach((sample, index) => {
    expect(sample.position[0]).toBeCloseTo((index * 40) / 9);
    expect(sample.tangent).toEqual([1, 0, 0]);
    expect(sample.side).toEqual([0, 0, 1]);
    expect(sample.attributes.height).toBe(3 + unitRandom(42, index, 'height') * 2);
    expect(sample.attributes.floors).toBe(2 + Math.floor(unitRandom(42, index, 'floors') * 7));
    expect(sample.attributes.style).toBe(unitRandom(42, index, 'style') * 4 < 3 ? 'brick' : 'glass');
  });
  expect(new Set(points.map(sample => sample.attributes.style))).toEqual(new Set(['brick', 'glass']));
  expect(geo(random(42, [...specs].reverse()), '/geo/lots').points).toEqual(points);
  expect(geo(random(43, specs), '/geo/lots').points).not.toEqual(points);
  expect(geo(random(42, specs), '/geo/lots', 7).points).toEqual(points);
});

test('attributeRandom keeps existing attributes and accepts sample arrays and wrappers', () => {
  const lines = (points: unknown) => [
    'add /geo/lots attributeRandom', 'set seed -5', 'set points ' + json(points),
    'set attributes ' + json([{ name: 'kind', type: 'choice', choices: [{ roof: 'gable' }] }]),
  ];
  const expected = [
    { position: [0, 0, 0], attributes: { kind: { roof: 'gable' } } },
    { position: [1, 2, 3], scale: 2, attributes: { style: 'brick', kind: { roof: 'gable' } } },
  ];
  const input = [[0, 0, 0], { position: [1, 2, 3], scale: 2, attributes: { style: 'brick' } }];
  expect(geo(lines(input), '/geo/lots').points).toEqual(expected);
  expect(geo(lines({ samples: input }), '/geo/lots').points).toEqual(expected);
  expect(geo(lines([]), '/geo/lots').points).toEqual([]);
  expect(geo(lines({ primitive: 'points', vertices: [[0, 0, 0], [1, 0, 0]], scales: [2, [1, 2, 3]] }), '/geo/lots').points).toEqual([
    { position: [0, 0, 0], scale: 2, attributes: { kind: { roof: 'gable' } } },
    { position: [1, 0, 0], scale: [1, 2, 3], attributes: { kind: { roof: 'gable' } } },
  ]);
});

test('attributeSet writes constants and point expressions that read earlier attributes', () => {
  const lines = random(7, [{ name: 'floors', type: 'integer', min: 2, max: 4 }], [
    'add /geo/set attributeSet',
    'set attributes ' + json([
      { name: 'zone', value: 'downtown' },
      { name: 'along', expression: '@index / (@total - 1)' },
      { name: 'far', expression: '@distance / 40' },
      { name: 'height', expression: '@floors * 3 + @position.x / 10 + fit01(@along, 0, 1) + $PI' },
      { name: 'facing', expression: 'atan2(@side.z, @side.x)' },
    ]),
    'connect /geo/lots/points /geo/set/points',
  ]);
  lines[lines.indexOf('connect /geo/sample/geometry /geo/lots/points')] = 'connect /geo/sample/points /geo/lots/points';
  const lots = geo(lines, '/geo/lots').points as Sample[];
  const points = geo(lines, '/geo/set', 2).points as Sample[];
  points.forEach((sample, index) => {
    const floors = lots[index].attributes.floors as number;
    const along = index / 9;
    expect(sample.attributes).toEqual({
      floors, zone: 'downtown', along, far: expect.closeTo(along), height: floors * 3 + sample.position[0] / 10 + along + Math.PI, facing: Math.PI / 2,
    });
  });
});

test.each([
  ['c3d::attributeRandom', [{ name: 'position', type: 'number', min: 0, max: 1 }], 'reserved attribute name'],
  ['c3d::attributeRandom', [{ name: 'tangent', type: 'number', min: 0, max: 1 }], 'shadowed by a sample field'],
  ['c3d::attributeRandom', [{ name: 'a', type: 'integer', min: 1.5, max: 2 }], 'safe integer min <= max'],
  ['c3d::attributeRandom', [{ name: 'a', type: 'choice', choices: [1, 2], weights: [0, 0] }], 'positive finite sum'],
  ['c3d::attributeRandom', [{ name: 'a', type: 'gaussian' }], 'number, integer or choice'],
  ['c3d::attributeSet', [{ name: 'a', value: 1, expression: '1' }], 'exactly one of value or expression'],
  ['c3d::attributeSet', [{ name: 'a', expression: '@missing + 1' }], 'point 0: missing attribute @missing'],
  ['c3d::attributeSet', [{ name: 'a', expression: '@tangent' }], 'use .x, .y or .z'],
  ['c3d::attributeSet', [{ name: 'a', expression: "ch('/ch/x/value')" }], 'channel references are not available'],
  ['c3d::attributeSet', [{ name: 'a', expression: '1 +' }], 'attributes[0]'],
  ['c3d::attributeSet', [{ name: 'a', expression: 'sin($T * 2)' }], '$T is not available'],
])('%s rejects %j', (type, attributes, message) => {
  const result = evaluateFrame(compile(
    'add /geo/sample resample', 'set curve ' + json({ kind: 'curve', vertices: [[0, 0, 0], [1, 0, 0]] }), 'set count 1',
    'add /geo/node ' + type, ...(type === 'c3d::attributeRandom' ? ['set seed 1'] : []), 'set attributes ' + json(attributes), 'connect /geo/sample/geometry /geo/node/points',
  ), 0);
  expect('diagnostics' in result && result.diagnostics[0]).toMatchObject({
    code: 'invalid-attribute', message: expect.stringContaining(message),
  });
});

test('point attributes are rejected in scene expressions', () => {
  const result = compileScene({ path: 'attributes.c3d', text: 'add sphere 1\nname s\nexpr /obj/s/tx "@index"' });
  expect('diagnostics' in result && result.diagnostics[0]).toMatchObject({ code: 'expression-syntax' });
});
