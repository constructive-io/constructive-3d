import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { compileScene, evaluateFrame } from '@constructive-3d/core';

import { assetPackages, assets, usedTools, withSkies } from '../dist/index.js';

test('one call installs every package, each of its nodes once', () => {
  const geo = assets().find(context => context.name === 'geo')!, types = geo.nodeTypes.map(node => node.type);
  expect(new Set(types).size).toBe(types.length);
  for (const type of ['c3d::surfacePattern', 'c3d::water', 'c3d::car', 'c3d::tram', 'c3d::person', 'c3d::street', 'c3d::streetGrid', 'c3d::streetLamp', 'c3d::plant', 'c3d::hedge', 'c3d::building', 'c3d::buildingRow']) expect(types).toContain(type);
  // Each package adds to what is there: the count is the sum of them one at a time.
  let count = 0;
  for (const one of assetPackages) count += one.install([]).find(context => context.name === 'geo')!.nodeTypes.length;
  expect(types.length).toBe(count);
  // Added to a host's own contexts, which are kept.
  const host = [{ name: 'host', stage: 'geo' as const, nodeTypes: [] }];
  expect(assets(host).map(context => context.name)).toContain('host');
});

test('a scene uses a node of every package with nothing to import, and a sky by name', () => {
  const text = `include skies/fair.c3d
add /geo/street street
add /geo/cab car
add /geo/tree plant
set kind oak
add /geo/house building
add /geo/wall surfacePattern
set kind brick
add geo
name street
connect /geo/street/geometry /obj/street/geometry
add geo
name cab
connect /geo/cab/geometry /obj/cab/geometry
add geo
name tree
connect /geo/tree/geometry /obj/tree/geometry
add geo
name house
connect /geo/house/geometry /obj/house/geometry
`;
  const compiled = compileScene({ path: '/s/s.c3d', text }, { contexts: assets(), readFile: withSkies() });
  if ('diagnostics' in compiled) throw new Error(JSON.stringify(compiled.diagnostics));
  const frame = evaluateFrame(compiled.value, 0);
  if ('diagnostics' in frame) throw new Error(JSON.stringify(frame.diagnostics));
  expect(frame.value.objects.filter(one => one.kind === 'geo').length).toBeGreaterThanOrEqual(4);
});

test('a host adds kinds of its own to any asset that has kinds, and a scene asks for them by name or writes a definition', () => {
  const contexts = assets([], { kinds: { 'c3d::car': { patrol: { from: 'sedan', choices: { top: 'sign' }, colors: { color: '#101820' } } }, 'c3d::person': { guard: { from: 'professional', choices: { hat: 'cap' } } }, 'c3d::bench': { long: { from: 'park', numbers: { length: 4 } } } } });
  const outputs = (text: string) => {
    const compiled = compileScene({ path: '/s/s.c3d', text }, { contexts });
    if ('diagnostics' in compiled) throw new Error(JSON.stringify(compiled.diagnostics));
    const frame = evaluateFrame(compiled.value, 0);
    if ('diagnostics' in frame) throw new Error(JSON.stringify(frame.diagnostics));
    return frame.value.contexts.geo.map(node => node.outputs.geometry as unknown as { positions: number[] });
  };
  const [patrol, written, guard, capped, long, park, street] = outputs(`add /geo/a car\nset kind patrol
add /geo/b car\nset definition {"from": "sedan", "choices": {"top": "sign"}, "colors": {"color": "#101820"}}
add /geo/c person\nset kind guard\nadd /geo/d person\nset kind professional\nset hat cap
add /geo/e bench\nset kind long\nadd /geo/f bench\nset kind park
add /geo/g street\nset length 30\nset people 0\nset cars 0\nset definition {"road": {"width": 7}, "walk": {"width": 3}, "furniture": [{"type": "c3d::bench", "props": {"kind": "long"}, "every": 10, "start": 5}]}\n`);
  // A host's kind is the same thing as its definition written in the scene, and as the settings set one by one.
  expect(patrol).toEqual(written);
  expect(guard).toEqual(capped);
  const wide = (mesh: { positions: number[] }) => { const xs = mesh.positions.filter((_, i) => i % 3 === 0); return Math.max(...xs) - Math.min(...xs); };
  expect(wide(long)).toBeCloseTo(4, 1);
  expect(wide(park)).toBeLessThan(3);
  // A street stands a host's kind of a part along itself.
  expect((street as unknown as { geometries: unknown[] }).geometries.length).toBeGreaterThan(1);
  expect(() => assets([], { kinds: { 'c3d::plant': { fig: {} } } })).toThrow('No asset c3d::plant that takes kinds: there are c3d::car, c3d::wheel, c3d::cargoBody, c3d::carLamp, c3d::motorcycle, c3d::tram, c3d::person');
});

test('the guide to digital assets: every scene on it builds, and it lists every package and every node that takes a definition', () => {
  const guide = readFileSync(resolve(__dirname, '../../../docs/assets.md'), 'utf8');
  const contexts = assets([], { kinds: { 'c3d::car': { patrol: { from: 'sedan', choices: { top: 'sign' }, colors: { color: '#101820' } } }, 'c3d::person': { guard: { from: 'professional', choices: { hat: 'cap' } } }, 'c3d::bench': { long: { from: 'park', numbers: { length: 4 } } } } });
  const scenes = [...guide.matchAll(/(?:^ {4}\S.*\n)+/gm)].map(match => match[0].replace(/^ {4}/gm, '')).filter(text => text.startsWith('add /'));
  expect(scenes.length).toBeGreaterThanOrEqual(4);
  for (const text of scenes) {
    const compiled = compileScene({ path: '/s/s.c3d', text }, { contexts });
    if ('diagnostics' in compiled) throw new Error(text + JSON.stringify(compiled.diagnostics));
    const frame = evaluateFrame(compiled.value, 0);
    expect([text, 'diagnostics' in frame ? frame.diagnostics : []]).toEqual([text, []]);
  }
  // The host's kinds it shows are the ones built here.
  expect(guide).toContain("'c3d::car': { patrol: { from: 'sedan', choices: { top: 'sign' }, colors: { color: '#101820' } } },");
  for (const one of assetPackages) {
    expect(guide).toContain('`' + one.name + '`');
    for (const type of one.kinded) expect([type, guide.includes('`' + type.split('::')[1] + '`')]).toEqual([type, true]);
  }
});

test('every node of every package is on its package\'s page and in the specification, and the scenes that show a definition build', () => {
  const root = resolve(__dirname, '../../..'), spec = readFileSync(resolve(root, 'docs/SPEC.md'), 'utf8');
  for (const one of assetPackages) {
    const page = readFileSync(resolve(root, one.page), 'utf8');
    for (const node of one.install([]).find(context => context.name === 'geo')!.nodeTypes) {
      expect([one.name, node.type, (page.includes('`' + node.type + '`') || page.includes('`' + node.type.split('::')[1] + '`'))]).toEqual([one.name, node.type, true]);
      expect([node.type, spec.includes('`' + node.type.split('::')[1] + '`')]).toEqual([node.type, true]);
    }
  }
  const builds = (file: string, heading: string, count: number): void => {
    const page = readFileSync(resolve(root, file), 'utf8'), section = page.slice(page.indexOf(heading));
    expect(page).toContain(heading);
    const scenes = [...section.matchAll(/(?:^ {4}\S.*\n)+/gm)].map(match => match[0].replace(/^ {4}/gm, '')).filter(text => text.startsWith('add /')).slice(0, count);
    expect(scenes).toHaveLength(count);
    for (const text of scenes) {
      const compiled = compileScene({ path: '/s/s.c3d', text }, { contexts: assets() });
      if ('diagnostics' in compiled) throw new Error(text + JSON.stringify(compiled.diagnostics));
      const frame = evaluateFrame(compiled.value, 0);
      expect([text, 'diagnostics' in frame ? frame.diagnostics : []]).toEqual([text, []]);
    }
  };
  builds('docs/plants/README.md', '## A plant of your own', 2);
  builds('docs/buildings/README.md', '## A building from rules', 1);
  builds('docs/cities/README.md', '## Stamped from data', 1);
  builds('docs/cities/README.md', '## A road of your own', 1);
  builds('docs/vehicles/README.md', '## A kind of your own', 1);
  builds('docs/people/README.md', '## A kind of your own', 1);
  builds('docs/streets/README.md', '## A kind of your own', 1);
});

test('every package has a name, a line about it and a page that is there, and the README lists them all', () => {
  const root = resolve(__dirname, '../../..'), readme = readFileSync(resolve(__dirname, '../README.md'), 'utf8');
  expect(assetPackages.map(one => one.name)).toEqual(['@constructive-3d/patterns', '@constructive-3d/vehicles', '@constructive-3d/people', '@constructive-3d/streets', '@constructive-3d/structures', '@constructive-3d/parks', '@constructive-3d/plants', '@constructive-3d/buildings', '@constructive-3d/cities']);
  for (const one of assetPackages) {
    expect(one.about.length).toBeGreaterThan(20);
    expect(readFileSync(resolve(root, one.page), 'utf8').length).toBeGreaterThan(500);
    expect(readme).toContain(`| \`${one.name}\` | ${one.about} |`);
  }
});

test('every asset takes realism: at fine its geometry is marked for the renderer, glass as glass and a car as paint', () => {
  const made = (lines: string[]) => {
    const compiled = compileScene({ path: '/s/s.c3d', text: lines.join('\n') }, { contexts: assets(), readFile: withSkies() });
    if ('diagnostics' in compiled) throw new Error(JSON.stringify(compiled.diagnostics));
    const frame = evaluateFrame(compiled.value, 0);
    if ('diagnostics' in frame) throw new Error(JSON.stringify(frame.diagnostics));
    return frame.value;
  };
  const marks = (value: unknown, found: string[] = []): string[] => {
    if (Array.isArray(value)) { if (typeof value[0] === 'object') value.forEach(one => marks(one, found)); return found; }
    if (typeof value !== 'object' || value === null) return found;
    const one = value as Record<string, unknown>;
    if (typeof one.primitive === 'string' || typeof one.kind === 'string') found.push(`${one.detail ?? 'plain'}:${one.surface ?? ''}`);
    for (const part of Object.values(one)) if (typeof part === 'object') marks(part, found);
    return found;
  };
  const scene = (realism: string[]) => ['add /geo/row buildingRow', 'set count 2', ...realism, 'add geo', 'name row', 'connect /geo/row/geometry /obj/row/geometry',
    'add geo', 'name glass', 'connect /geo/row/glass /obj/glass/geometry', 'add /geo/car car', ...realism, 'add geo', 'name car', 'connect /geo/car/geometry /obj/car/geometry'];
  const geometry = (frame: ReturnType<typeof made>, name: string) => frame.objects.find(object => object.path === '/obj/' + name)!.proceduralGeometry;
  const plain = made(scene([])), fine = made(scene(['set realism fine']));
  for (const name of ['row', 'car']) expect(new Set(marks(geometry(plain, name)))).toEqual(new Set(['plain:']));
  // Glass says that it is glass at either level, so that windows can be lit after dark; and how many, where the building says.
  expect(new Set(marks(geometry(plain, 'glass')))).toEqual(new Set(['plain:glass']));
  const lights = (frame: ReturnType<typeof made>) => { const found = new Set<unknown>(); JSON.stringify(geometry(frame, 'glass'), (key, value) => { if (key === 'lights') found.add(value); return key === 'positions' || key === 'indices' || key === 'normals' || key === 'colors' || key === 'matrices' ? undefined : value; }); return [...found]; };
  expect(lights(plain)).toEqual([]);
  expect(lights(made(scene([]).map(line => line === 'add /geo/row buildingRow' ? line + '\nset lights 0.9' : line).join('\n').split('\n')))).toEqual([0.9]);
  const dim = compileScene({ path: '/s/s.c3d', text: 'add /geo/row buildingRow\nset lights 2\nadd geo\nconnect /geo/row/glass /obj/geo1/geometry' }, { contexts: assets() });
  const refused = 'diagnostics' in dim ? dim : evaluateFrame(dim.value, 0);
  expect(JSON.stringify('diagnostics' in refused ? refused.diagnostics : [])).toMatch(/invalid-realism.*\/geo\/row: lights must be a number from 0 to 1/);
  expect(new Set(marks(geometry(fine, 'row')))).toEqual(new Set(['fine:']));
  expect(new Set(marks(geometry(fine, 'glass')))).toEqual(new Set(['fine:glass']));
  expect(new Set(marks(geometry(fine, 'car')))).toEqual(new Set(['fine:paint']));
  // The same geometry is marked once: a renderer knows it again.
  const plainRow = geometry(plain, 'row'), { withDetail } = usedTools.kit;
  expect(withDetail(plainRow)).toBe(withDetail(plainRow));
  expect(withDetail(plainRow)).not.toBe(withDetail(plainRow, 'paint'));
  // What is round on a car is rounder at fine: its wheels have twice the sides, so it has more corners.
  const corners = (frame: ReturnType<typeof made>) => ((geometry(frame, 'car') as { positions: number[] }).positions.length);
  expect(corners(fine)).toBeGreaterThan(corners(plain));
  // Its body is built of more faces too, every edge turned, and is the size it was.
  expect(corners(fine)).toBeGreaterThan(corners(plain) * 1.5);
  const size = (frame: ReturnType<typeof made>) => [0, 1, 2].map(axis => {
    const all = (geometry(frame, 'car') as { positions: number[] }).positions.filter((_, i) => i % 3 === axis);
    return Math.max(...all) - Math.min(...all);
  });
  size(fine).forEach((long, axis) => expect(Math.abs(long - size(plain)[axis])).toBeLessThan(0.02));
  // Any other word is an error that names the node; clouds and water do not take it.
  // A tree at fine is in full leaf: sprays of small leaves, several to a shoot, for fewer triangles than its plain leaves.
  const tree = (realism: string[]) => {
    const built = made(['add /geo/tree plant', 'set kind tree', ...realism, 'add geo', 'name tree', 'connect /geo/tree/leaves /obj/tree/geometry']);
    return built.objects.find(object => object.path === '/obj/tree')!.proceduralGeometry as unknown as { indices: number[]; image?: { proportion?: number }; detail?: string; surface?: string };
  };
  const leafy = tree(['set realism fine']), bare = tree([]);
  expect(bare.image).toBeUndefined();
  expect(leafy.image!.proportion).toBeGreaterThan(0);
  expect(leafy.detail).toBe('fine');
  // And it says it is a plant, so that its wood is lit by a lamp as its leaves are.
  expect([leafy.surface, bare.surface]).toEqual(['plant', undefined]);
  expect(leafy.indices.length).toBeLessThan(bare.indices.length / 3);
  // Three sprays of eight triangles at every shoot.
  expect(leafy.indices.length % (3 * 8 * 3)).toBe(0);
  // And its bark is drawn, finely, with how it stands; told how to be made, a plant is made that way.
  const wood = (lines: string[]) => {
    const built = made(['add /geo/tree plant', 'set kind tree', ...lines, 'add geo', 'name tree', 'connect /geo/tree/stems /obj/tree/geometry']);
    return built.objects.find(object => object.path === '/obj/tree')!.proceduralGeometry as unknown as { image?: { width: number }; normalImage?: { width: number } };
  };
  expect(wood([]).image).toBeUndefined();
  expect([wood(['set realism fine']).image!.width, wood(['set realism fine']).normalImage!.width]).toEqual([512, 512]);
  expect(wood(['set realism fine', 'set detail mesh']).image).toBeUndefined();

  const wrong = compileScene({ path: '/s/s.c3d', text: 'add /geo/car car\nset realism shiny\nadd geo\nconnect /geo/car/geometry /obj/geo1/geometry' }, { contexts: assets() });
  const failed = 'diagnostics' in wrong ? wrong : evaluateFrame(wrong.value, 0);
  expect(JSON.stringify('diagnostics' in failed ? failed.diagnostics : [])).toMatch(/invalid-realism.*\/geo\/car: realism must be one of plain, fine/);
  const geo = assets().find(context => context.name === 'geo')!, takes = (type: string) => geo.nodeTypes.find(node => node.type === type)!.props.some(prop => prop.name === 'realism');
  expect(['c3d::street', 'c3d::plant', 'c3d::person', 'c3d::water', 'c3d::clouds'].map(takes)).toEqual([true, true, true, false, false]);
});
