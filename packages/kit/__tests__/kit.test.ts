import { chamferedRectRing, facetedBox, facetedDome, facetedPrism, loftPoints, loftRings, type Made, made, Mesh, type Part, type PartKinds, partNodeTypes, type Props, roundedLoft, roundedRing, setUp, signedMeshVolume, strut, tube, withKinds, withNodes } from '../dist';

const crateKinds: PartKinds = {
  small: { about: 'A small crate.', numbers: { size: 0.4 } },
  large: { about: 'A large crate.', numbers: { size: 0.9 }, colors: { color: '#ff0000' }, choices: { lid: 'open' } },
};

function crate(props: Props, code?: string): Made & { lid: string } {
  const { read, tone, pick, mesh } = setUp(props, '/geo/crate', crateKinds, { color: '#9a7b4f' }, code);
  const size = read('size', 0.1, 5), lid = pick('lid', ['shut', 'open']);
  mesh.box([-size / 2, 0, -size / 2], [size / 2, size, size / 2], tone('color'), false, lid === 'open' ? 't' : '');
  return { ...made(mesh), lid };
}
const span = (mesh: { positions: number[] }, axis: number): number => {
  const all = mesh.positions.filter((_, i) => i % 3 === axis);
  return Math.max(...all) - Math.min(...all);
};

test('a part: a kind, its numbers, colours and choices, each as the kind has it unless set', () => {
  // The first kind unless one is named; a number set is used in place of the kind's.
  expect(span(crate({}), 0)).toBeCloseTo(0.4, 9);
  expect(span(crate({ kind: 'large' }), 0)).toBeCloseTo(0.9, 9);
  expect(span(crate({ kind: 'large', size: 2 }), 1)).toBeCloseTo(2, 9);
  // A box is six faces of four corners; with its lid open, five.
  expect(crate({}).positions).toHaveLength(6 * 4 * 3);
  expect(crate({ kind: 'large' }).positions).toHaveLength(5 * 4 * 3);
  expect(crate({ kind: 'large', lid: 'shut' }).lid).toBe('shut');
  // A colour is the part's, the kind's, or the scene's, as linear red, green and blue.
  expect(crate({ kind: 'large' }).colors.slice(0, 3)).toEqual([1, 0, 0]);
  expect(crate({ kind: 'large', color: '#000000' }).colors.slice(0, 3)).toEqual([0, 0, 0]);
  expect(crate({}).colors[0]).toBeCloseTo(((0x9a / 255 + 0.055) / 1.055) ** 2.4, 9);

  // What is wrong names the node and the setting, under the code the package gives.
  expect(() => crate({ kind: 'huge' })).toThrow('/geo/crate: kind must be one of small, large');
  expect(() => crate({ size: 9 })).toThrow('/geo/crate: size must be a number from 0.1 to 5');
  expect(() => crate({ color: 'red' })).toThrow('/geo/crate: color must be a colour such as "#a0522d"');
  expect(() => crate({ lid: 'ajar' })).toThrow('/geo/crate: lid must be one of shut, open');
  const coded = (props: Props, code?: string): unknown => {
    try { return crate(props, code); } catch (error) { return (error as { diagnostics?: { code: string }[]; code?: string }); }
  };
  expect(JSON.stringify(coded({ size: 9 }))).toContain('invalid-part');
  expect(JSON.stringify(coded({ size: 9 }, 'invalid-crate'))).toContain('invalid-crate');
});

test('a definition is a kind written where it is used, and a host adds kinds of its own that are definitions', () => {
  // Laid over the kind it is from (the node's kind, or the first), it says only what differs; a setting is laid over it.
  expect(span(crate({ definition: { numbers: { size: 1.5 } } }), 0)).toBeCloseTo(1.5, 9);
  expect(span(crate({ definition: { numbers: { size: 1.5 } }, size: 2 }), 0)).toBeCloseTo(2, 9);
  expect(crate({ definition: { from: 'large' } })).toEqual(crate({ kind: 'large' }));
  expect(crate({ kind: 'large', definition: { colors: { color: '#000000' } } }).colors.slice(0, 3)).toEqual([0, 0, 0]);
  expect(crate({ definition: { choices: { lid: 'open' } } }).lid).toBe('open');
  expect(crate({ definition: {} })).toEqual(crate({}));
  expect(() => crate({ definition: 'big' })).toThrow('/geo/crate: definition must be an object');
  expect(() => crate({ definition: { from: 'huge' } })).toThrow('/geo/crate: definition: from must be one of small, large');
  expect(() => crate({ definition: { numbers: { weight: 3 } } })).toThrow('/geo/crate: definition: small has no number weight: it has size');
  expect(() => crate({ definition: { numbers: { size: 'big' } } })).toThrow('/geo/crate: definition: numbers.size must be a number');
  expect(() => crate({ definition: { numbers: { size: 9 } } })).toThrow('/geo/crate: size must be a number from 0.1 to 5');
  expect(() => crate({ definition: { colors: { color: 4 } } })).toThrow('/geo/crate: definition: colors.color must be a colour');
  expect(() => crate({ definition: { choices: { lid: 'ajar' } } })).toThrow('/geo/crate: lid must be one of shut, open');

  // As a node, a part with kinds takes a definition; a host's kinds are asked for by name like any other.
  const parts: Part[] = [{ type: 'own::crate', about: 'A crate.', group: 'boxes', kinds: crateKinds, colors: { color: '#9a7b4f' }, choices: { lid: ['shut', 'open'] }, make: props => ({ geometry: crate(props) }) }];
  expect(partNodeTypes(parts)[0].props!.map(prop => prop.name)).toEqual(['kind', 'definition', 'size', 'lid', 'color']);
  const [hosted] = withKinds(parts, { 'own::crate': { tea: { from: 'large', about: 'A tea chest.', numbers: { size: 0.6 }, choices: { lid: 'shut' } }, plain: {} } });
  expect(Object.keys(hosted.kinds!)).toEqual(['small', 'large', 'tea', 'plain']);
  expect(hosted.kinds!.tea).toEqual({ about: 'A tea chest.', numbers: { size: 0.6 }, colors: { color: '#ff0000' }, choices: { lid: 'shut' }, words: {} });
  const make = (props: Props) => hosted.make(props, '/geo/crate').geometry as ReturnType<typeof crate>;
  expect(make({ kind: 'tea' })).toEqual(crate({ kind: 'large', size: 0.6, lid: 'shut' }));
  expect(make({ kind: 'tea', size: 1 })).toEqual(crate({ kind: 'large', size: 1, lid: 'shut' }));
  expect(make({ kind: 'tea', definition: { numbers: { size: 2 } } })).toEqual(crate({ kind: 'large', size: 2, lid: 'shut' }));
  expect(make({ kind: 'plain' })).toEqual(crate({}));
  expect(make({ kind: 'large' })).toEqual(crate({ kind: 'large' }));
  expect(() => make({ kind: 'coffee' })).toThrow('/geo/crate: kind must be one of small, large');
  expect(withKinds(parts)).toEqual(parts);
  expect(() => withKinds(parts, { 'own::crate': { small: {} } })).toThrow('Duplicate kind of own::crate: small');
  expect(() => withKinds(parts, { 'own::crate': { tea: { from: 'huge' } } })).toThrow('crate tea: from must be one of small, large');
  expect(() => withKinds(parts, { 'own::barrel': { oak: {} } })).toThrow('No part own::barrel that has kinds: there are own::crate');
  expect(withNodes([], partNodeTypes(parts))[0].nodeTypes.map(node => node.type)).toEqual(['own::crate']);

  // A driven number is an input as well as a setting: what drives it is used in place of the setting.
  const [node] = partNodeTypes([{ ...parts[0], driven: ['size'] }]);
  expect(node.inputs).toEqual([{ name: 'size', type: 'number' }]);
  const run = (props: Props, inputs: Record<string, unknown>) => (node.evaluate({ path: '/geo/crate', frame: 0, time: 0, fps: 24, props, inputs } as never) as unknown as { geometry: Made }).geometry;
  expect(span(run({ size: 1 }, {}), 0)).toBeCloseTo(1, 9);
  expect(span(run({ size: 1 }, { size: 2.5 }), 0)).toBeCloseTo(2.5, 9);
  expect(partNodeTypes(parts)[0].inputs).toEqual([]);
});

test('a mesh: every face flat and facing the way it is asked to', () => {
  const mesh = new Mesh();
  mesh.face([[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], [1, 1, 1], [0, 0, -1]);
  expect(mesh.normals.slice(0, 3)).toEqual([0, 0, -1]);
  expect(mesh.indices).toHaveLength(6);
  // A face with no size is left out, and so is a box with none.
  mesh.face([[0, 0, 0], [1, 0, 0], [2, 0, 0]], [1, 1, 1], [0, 1, 0]);
  mesh.box([0, 0, 0], [1, 0, 1], [1, 1, 1]);
  expect(mesh.positions).toHaveLength(12);

  // A round bar: a ring of corners at every point, each its radius from the line, and two closed ends.
  const bar = new Mesh();
  tube(bar, [[0, 0, 0], [0, 1, 0], [0, 2, 0]], 0.05, [1, 1, 1], 8);
  expect(bar.positions).toHaveLength((3 * 8 + 2 * 8) * 3);
  for (let i = 0; i < 3 * 8; i++) expect(Math.hypot(bar.positions[i * 3], bar.positions[i * 3 + 2])).toBeCloseTo(0.05, 9);
});

test('solids: closed and wound outward, whatever they are made from', () => {
  // A solid wound outward has the volume it should, and a positive one.
  expect(signedMeshVolume(facetedBox(2, 3, 4))).toBeCloseTo(24, 9);
  const square = (y: number, r: number) => [[-r, y, -r], [r, y, -r], [r, y, r], [-r, y, r]];
  expect(signedMeshVolume(loftPoints([square(0, 1), square(2, 1)]))).toBeCloseTo(8, 9);
  // A frustum: a third of its height times the sum of its ends and their mean.
  expect(signedMeshVolume(loftPoints([square(0, 1), square(3, 0.5)]))).toBeCloseTo(3 / 3 * (4 + 1 + 2), 9);
  expect(signedMeshVolume(strut([0, 0, 0], [0, 0, 5], 0.1))).toBeGreaterThan(0);
  // Half a ball in flat bands is a little less than the round one; a ring is moved by its offsets; a loft can be left open.
  const dome = signedMeshVolume(facetedDome(1, 1, 1, { sides: 16, bands: 8 }));
  expect(dome).toBeGreaterThan(1.8);
  expect(dome).toBeLessThan(2 / 3 * Math.PI);
  expect(chamferedRectRing(1, 2, 0.25, 5, 7).map(([x, z]) => [x - 5, z - 7])).toEqual(chamferedRectRing(1, 2, 0.25));
  expect(signedMeshVolume(facetedPrism(1, 1, 1, 1, 2, { chamfer: 0.25 }))).toBeCloseTo((4 - 4 * 0.25 * 0.25 / 2) * 2, 9);
  const ring = chamferedRectRing(1, 1);
  expect(loftRings([{ y: 0, ring }, { y: 1, ring }], { capTop: false }).indices.length).toBe(loftRings([{ y: 0, ring }, { y: 1, ring }]).indices.length - 8 * 3);
  // Flat-shaded: no corner is shared between triangles that face different ways, so every index is used once.
  const box = facetedBox(1, 1, 1);
  expect(new Set(box.indices).size).toBe(box.positions.length / 3);
});

test('a lofted shape has its edges turned by being built of more faces, and keeps its size', () => {
  const square = (z: number, half: number) => [[-half, -half, z], [half, -half, z], [half, half, z], [-half, half, z]];
  // A ring: four points for each corner, none of them at the corner, the sides still reaching as far as they did.
  const ring = roundedRing(square(0, 1), 0.2, 3);
  expect(ring).toHaveLength(16);
  expect(Math.max(...ring.map(p => Math.max(Math.abs(p[0]), Math.abs(p[1]))))).toBeCloseTo(1, 9);
  expect(Math.max(...ring.map(p => Math.hypot(p[0], p[1])))).toBeLessThan(Math.SQRT2 - 0.05);
  // The curve leaves each side 0.2 from the corner; on a side shorter than twice the radius, half-way along it.
  expect(ring.some(p => Math.abs(p[0] - 0.8) < 1e-9 && Math.abs(p[1] + 1) < 1e-9)).toBe(true);
  expect(roundedRing(square(0, 0.1), 0.2, 3).some(p => Math.abs(p[0]) < 1e-9 && Math.abs(p[1] + 0.1) < 1e-9)).toBe(true);

  // A box two long: as wide, as tall and as long as before, a little less in it, and sound.
  const plain = loftPoints([square(0, 1), square(2, 1)]), round = roundedLoft([square(0, 1), square(2, 1)], { radius: 0.2, along: 0.2 });
  for (const axis of [0, 1, 2]) expect(span(round, axis)).toBeCloseTo(span(plain, axis), 9);
  expect(signedMeshVolume(round)).toBeGreaterThan(7);
  expect(signedMeshVolume(round)).toBeLessThan(signedMeshVolume(plain) - 0.1);
  expect(round.positions.length).toBeGreaterThan(plain.positions.length * 4);
  // An end left square keeps its whole face: more in it than with both turned.
  const open = roundedLoft([square(0, 1), square(2, 1)], { radius: 0.2, along: 0.2, ends: [true, false] });
  expect(signedMeshVolume(open)).toBeGreaterThan(signedMeshVolume(round));
  // A bend along its length is turned too: three rings become more.
  const bent = roundedLoft([square(0, 1), square(1, 1), square(2, 0.5)], { ends: [false, false] });
  expect(bent.positions.length / 3).toBe(16 * 6 + 2);
});

test('a mesh says what its corners are made of, and how far across a stripe each corner of a face is', () => {
  const mesh = new Mesh(), square = (x: number): [number, number, number][] => [[x, 0, 0], [x, 0, 1], [x + 1, 0, 1], [x + 1, 0, 0]];
  mesh.face(square(0), [0.5, 0.5, 0.5], [0, 1, 0]);
  // Nothing said: no finishes at all.
  expect(mesh.finishes()).toBeUndefined();
  expect(made(mesh).finishes).toBeUndefined();
  mesh.finish(12);
  mesh.face(square(2), [0.5, 0.5, 0.5], [0, 1, 0]);
  mesh.finish(14);
  mesh.face(square(4), [1, 1, 0], [0, 1, 0]);
  mesh.across([0, 0, 1, 1]);
  const finishes = mesh.finishes()!;
  expect(finishes).toHaveLength(mesh.positions.length / 3);
  expect(finishes.slice(0, 8)).toEqual([0, 0, 0, 0, 12, 12, 12, 12]);
  // The share is carried in the fraction, nine tenths of it, so that a whole one is still this finish.
  finishes.slice(8).forEach((finish, k) => expect(finish).toBeCloseTo(k < 2 ? 14 : 14.9, 9));
  expect(made(mesh).finishes).toEqual(finishes);
});

test('a mesh set in another keeps what its corners are made of, where they lie and what that ground is made of', () => {
  const road = new Mesh(), square = (x: number): [number, number, number][] => [[x, 0, 0], [x, 0, 1], [x + 1, 0, 1], [x + 1, 0, 0]];
  road.pavement = { asphalt: { age: 9 } };
  road.finish(12);
  road.lay(4, 77);
  road.face(square(0), [0.2, 0.2, 0.2], [0, 1, 0]);
  road.on([[0, 0, 3, 1], [0, 1, 3, 1], [1, 1, 3, 1], [1, 0, 3, 1]]);
  const walk = new Mesh();
  walk.pavement = { concrete: { age: 30 }, asphalt: { age: 1 } };
  walk.finish(13);
  walk.face(square(0), [0.6, 0.6, 0.6], [0, 1, 0]);
  const plain = new Mesh();
  plain.face(square(0), [0.1, 0.4, 0.1], [0, 1, 0]);
  const all = new Mesh();
  all.face(square(9), [1, 1, 1], [0, 1, 0]);
  all.place({ ...made(road), glass: [] }, [10, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  all.add({ ...made(walk), glass: [] }, [20, 0, 0]);
  all.add({ ...made(plain), glass: [] }, [30, 0, 0]);
  const whole = made(all);
  expect(whole.finishes).toEqual([0, 0, 0, 0, 12, 12, 12, 12, 13, 13, 13, 13, 0, 0, 0, 0]);
  // Six numbers a corner: placed, age, seed, placed.
  expect(whole.lays!.slice(24, 30)).toEqual([0, 0, 4, 77, 3, 1]);
  expect(whole.lays!.slice(36, 42)).toEqual([1, 1, 4, 77, 3, 1]);
  expect(whole.lays!.slice(48, 54)).toEqual([0, 0, 0, 0, 0, 0]);
  // Of each material, the first brought is the one the whole is drawn with.
  expect(whole.pavement).toEqual({ asphalt: { age: 9 }, concrete: { age: 30 } });
  expect(whole.detail).toBe('fine');
});
