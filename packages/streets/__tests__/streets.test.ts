import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { buildings } from '@constructive-3d/buildings';
import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';
import { patterns, withSkies } from '@constructive-3d/patterns';
import { plants } from '@constructive-3d/plants';
import { BRAKE_GLOW, vehicles } from '@constructive-3d/vehicles';

const pictureBase = '../gallery/catalog/streets';
const gallery = [process.env.CONSTRUCTIVE3D_GALLERY, resolve(__dirname, '../../../docs/gallery')].map(dir => dir && resolve(dir, 'catalog/streets')).find(dir => dir && existsSync(dir));
const missingPictures = (shown: readonly string[]): string[] => (gallery ? shown.filter(link => !existsSync(resolve(gallery, link.slice(pictureBase.length + 1)))) : []);

import {
  arc, armNames, aside, barrierKinds, coneKinds, coverKinds, gridOf, junctionKinds, junctionOf,
  LAMP_BOUNCE, LAMP_CONE, LAMP_HANGS, LAMP_POOL, LAMP_REACH, LAMP_SPILL, LAMP_VARY, LAMP_WIDE, lampsAndSignals, SIGNAL_AMBER, SIGNAL_BEZEL, SIGNAL_BULGE, SIGNAL_CLEAR, SIGNAL_CONE, SIGNAL_GLOW, SIGNAL_HOOD, SIGNAL_PURE, SIGNAL_REACH, SIGNAL_ROUND, signalAt, signalTraffic, TRAFFIC_BRAKE, TRAFFIC_PULL, trafficBraking, trafficGone, BRAKE_ON_ROAD, carLights, streetLights, laneTypes, lettering, lineKinds, type Made, markingKinds, newsboxKinds, patchKinds, pavingKinds, pavingMost, type Places, poleKinds, roadKinds, roadTraffic, roadWidth,
  shelterKinds, signKinds,
  standingParts,   streetCatalog, streetCatalogMarkdown, streetKinds, streetNodeTypes, streetOf, streetParts, streets, tube, written,
} from '../dist/index.js';

const contexts = buildings(streets(vehicles(plants(patterns()))));
function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const build = (text: string) => value(evaluateFrame(value(compileScene({ path: '/s/s.c3d', text }, { contexts, readFile: withSkies() })), 0));
const refused = (text: string): string => {
  const compiled = compileScene({ path: '/s/s.c3d', text }, { contexts });
  if ('diagnostics' in compiled) return compiled.diagnostics[0].message;
  const made = evaluateFrame(compiled.value, 0);
  return 'diagnostics' in made ? made.diagnostics[0].message : 'built';
};
// A street's own parts, and the vehicles it parks and drives.
const part = (type: string) => standingParts.find(one => one.type === type)!;
const make = <T = { geometry: Made }>(type: string, props: Record<string, unknown> = {}) => part(type).make(props, '/geo/p') as T;
const ys = (mesh: Made) => mesh.positions.filter((_, i) => i % 3 === 1);
const span = (mesh: Made, axis: number) => { const all = mesh.positions.filter((_, i) => i % 3 === axis); return [Math.min(...all), Math.max(...all)]; };
type Instances = { kind: 'instances'; matrices: number[]; geometry: Made };
type Merge = { kind: 'merge'; geometries: (Made | Instances)[] };
const sound = (mesh: Made): void => {
  expect(mesh.indices.length % 3).toBe(0);
  expect(mesh.positions.length).toBe(mesh.normals.length);
  expect(mesh.positions.length).toBe(mesh.colors.length);
  expect(mesh.positions.every(Number.isFinite) && mesh.colors.every(c => c >= 0 && c <= 4)).toBe(true);
  for (const index of mesh.indices) expect(index).toBeLessThan(mesh.positions.length / 3);
  for (let i = 0; i < mesh.normals.length; i += 3) expect(Math.hypot(mesh.normals[i], mesh.normals[i + 1], mesh.normals[i + 2])).toBeCloseTo(1, 4);
};

test('every part is a node, and every kind of every part is a sound mesh standing on the ground', () => {
  const nodes = streetNodeTypes();
  expect(nodes.map(node => node.type)).toEqual([...streetParts.map(one => one.type), 'c3d::street', 'c3d::junction', 'c3d::streetGrid']);
  expect(streetParts.map(one => one.type)).toEqual(['c3d::asphalt', 'c3d::concrete', 'c3d::roadPaint', 'c3d::road', 'c3d::curb', 'c3d::sidewalk', 'c3d::roadLine', 'c3d::roadMarking', 'c3d::utilityCover', 'c3d::roadPatch', 'c3d::bench', 'c3d::streetLamp', 'c3d::trafficSignal', 'c3d::bollard', 'c3d::litterBin', 'c3d::hydrant',
    'c3d::bikeRack', 'c3d::planter', 'c3d::parkingMeter', 'c3d::streetSign', 'c3d::mailbox', 'c3d::treeGrate', 'c3d::busShelter', 'c3d::utilityPole', 'c3d::trafficCone', 'c3d::barrier', 'c3d::newsbox']);
  // The vehicles and the people are other packages': a street knows them to set them out, and does not make them nodes again.
  expect(standingParts.map(one => one.type)).toEqual([...streetParts.map(one => one.type), 'c3d::car', 'c3d::wheel', 'c3d::cargoBody', 'c3d::carLamp', 'c3d::motorcycle', 'c3d::tram', 'c3d::person']);
  for (const one of streetParts) {
    const node = nodes.find(each => each.type === one.type)!, props = node.props ?? [];
    expect(node.outputs!.map(output => output.name)).toEqual(['geometry', ...Object.keys(one.gives ?? {})]);
    // A part with kinds takes a kind, and its numbers have no value of their own: the kind's stands unless one is set.
    expect(props.some(prop => prop.name === 'kind')).toBe(Boolean(one.kinds));
    for (const prop of props.filter(each => each.type === 'number')) expect([one.type, prop.name, prop.default === undefined]).toEqual([one.type, prop.name, Boolean(one.kinds)]);
    for (const kind of Object.keys(one.kinds ?? { '': 0 })) {
      const built = make<Record<string, Made>>(one.type, kind ? { kind } : {});
      sound(built.geometry);
      // Paint can be as little as one stripe, and a material is shown on a flat piece of ground (concrete's with the dirt of its joints just under it).
      const swatch = one.gives?.pavement !== undefined;
      expect([one.type, kind, built.geometry.indices.length > (one.group === 'paint' || swatch ? 5 : 29)]).toEqual([one.type, kind, true]);
      expect(Math.min(...ys(built.geometry))).toBeGreaterThanOrEqual(one.type === 'c3d::road' ? -0.26 : swatch ? -0.005 : -1e-9);
      expect(Math.max(...ys(built.geometry))).toBeLessThan(13);
      if (built.lantern) sound(built.lantern);
    }
  }
});

test('a kind is the numbers it comes with: one that is set is used, and what is wrong is said by name', () => {
  const park = make('c3d::bench').geometry, long = make('c3d::bench', { length: 3 }).geometry;
  expect(span(park, 0)).toEqual([-0.9, 0.9]);
  expect(span(long, 0)).toEqual([-1.5, 1.5]);
  // A long bench has a third pair of legs.
  expect(long.indices.length).toBeGreaterThan(park.indices.length);
  expect(Math.max(...ys(make('c3d::bench', { kind: 'backless' }).geometry))).toBeCloseTo(0.45, 9);
  expect(Math.max(...ys(park))).toBeCloseTo(0.87, 9);
  // Colours are the part's, or a kind's own, or the scene's.
  const red = make('c3d::hydrant').geometry.colors.slice(0, 3), blue = make('c3d::hydrant', { color: '#0000ff' }).geometry.colors.slice(0, 3);
  expect(red[0]).toBeGreaterThan(red[2] * 5);
  expect(blue).toEqual([0, 0, 1]);
  expect(make('c3d::streetLamp', { kind: 'cobra' }).geometry.colors.slice(0, 3)).not.toEqual(make('c3d::streetLamp', { kind: 'acorn' }).geometry.colors.slice(0, 3));
  expect(refused('add /geo/b bench\nset kind sofa')).toContain('/geo/b: kind must be one of park, backless, modern, slab');
  expect(refused('add /geo/b bench\nset length 0')).toContain('length must be a number from 0.4 to 20');
  expect(refused('add /geo/b litterBin\nset color "green"')).toContain('color must be a colour such as "#a0522d"');
  expect(refused('add /geo/r road\nset centre "wavy"')).toContain('centre must be one of double, solid, dashed, solid-dashed, dashed-solid, none');
  expect(refused('add /geo/r road\nset width 4\nset parking 2')).toContain('width must leave room for traffic');
  expect(refused('add /geo/w sidewalk\nset drives {"at": 1}')).toContain('drives must be a list of numbers');
});

test('a lamp gives its post, its lantern and where its lights are', () => {
  type Lamp = { geometry: Made; lantern: Made; points: Places; fittings: Places };
  for (const kind of ['acorn', 'lantern', 'globe', 'twin', 'triple', 'crook', 'cobra', 'modern', 'path']) {
    const lamp = make<Lamp>('c3d::streetLamp', { kind });
    expect([kind, lamp.lantern.indices.length > 0]).toEqual([kind, true]);
    expect(lamp.points.points).toHaveLength(kind === 'twin' ? 2 : kind === 'triple' ? 3 : 1);
    // And its lights, whole: at each lantern a pool cast down and a spill all round, in the lantern's colour, each
    // saying all that it is. A taller lamp is the stronger, and reaches the further.
    const fittings = lamp.fittings.points as unknown as { position: number[]; color: number[]; kind: string; aim?: number[]; cone?: number; intensity: number; range: number; shadow: number }[];
    expect(fittings).toHaveLength(lamp.points.points.length * 2);
    // A street lamp comes on at dusk: its lights say so, and so do its places and the part of it that is lit.
    for (const place of [...fittings, ...lamp.points.points] as { dusk?: number }[]) expect(place.dusk).toBe(1);
    expect((lamp.lantern as { dusk?: boolean }).dusk).toBe(true);
    lamp.points.points.forEach((point, index) => {
      const [pool, spill] = fittings.slice(index * 2, index * 2 + 2);
      expect([pool.kind, spill.kind]).toEqual(['spot', 'point']);
      expect(pool.position).toEqual(point.position);
      expect(spill.position).toEqual(point.position);
      expect(pool.color).toEqual(point.color);
      expect(pool.aim).toEqual([0, -1, 0]);
      expect(pool.cone).toBe(LAMP_CONE);
      expect(pool.intensity / spill.intensity).toBeCloseTo(LAMP_POOL / LAMP_SPILL, 9);
      expect(pool.intensity).toBeCloseTo(LAMP_POOL * (Math.max(point.position[1], 0.5) / LAMP_HANGS) ** 2, 9);
      expect(pool.range).toBeCloseTo(Math.max(point.position[1], 0.5) * LAMP_REACH, 1);
      // The pool casts shadows; the spill, which shines every way, casts none.
      expect([pool.shadow, spill.shadow]).toEqual([1, 0]);
      // The pavement gives a quarter of the pool back, and each lamp is a little unlike the next: both lights alike.
      const says = [pool, spill] as unknown as { bounce?: number; vary?: number }[];
      expect([says[0].bounce, says[1].bounce]).toEqual([LAMP_BOUNCE, undefined]);
      expect([says[0].vary, says[1].vary]).toEqual([LAMP_VARY, LAMP_VARY]);
      // And the pool says how wide its lantern is, so its shadows are soft by how far they fall: a highway head the
      // widest, a path light the narrowest.
      const wide = [pool, spill] as unknown as { wide?: number }[];
      expect(wide[0].wide).toBe(({ acorn: 0.4, lantern: 0.35, globe: 0.45, twin: 0.4, triple: 0.4, crook: 0.35, cobra: 0.6, modern: 0.5, path: 0.15 } as Record<string, number>)[kind]);
      expect(wide[1].wide).toBeUndefined();
    });
    expect('wide' in (make<Lamp>('c3d::streetLamp', { kind, wide: 0 }).fittings.points[0] as object)).toBe(false);
    expect(LAMP_WIDE).toBe(0.35);
    // Both are the lamp's to set, and a lamp that says 0 says nothing of them.
    const set = make<Lamp>('c3d::streetLamp', { kind, bounce: 0.6, vary: 0 }).fittings.points as unknown as { bounce?: number; vary?: number }[];
    expect([set[0].bounce, set[0].vary, set[1].bounce, set[1].vary]).toEqual([0.6, undefined, undefined, undefined]);
    const bare = make<Lamp>('c3d::streetLamp', { kind, bounce: 0 }).fittings.points as unknown as { bounce?: number }[];
    expect('bounce' in bare[0]).toBe(false);
    // Each light is inside the lantern it is the light of, and the post is as tall as it says.
    const [low, high] = span(lamp.lantern, 1);
    for (const light of lamp.points.points) {
      expect(light.position[1]).toBeGreaterThanOrEqual(low - 0.15);
      expect(light.position[1]).toBeLessThanOrEqual(high + 0.01);
    }
  }
  expect(Math.max(...ys(make('c3d::streetLamp', { kind: 'acorn', height: 5 }).geometry))).toBeCloseTo(5, 6);
  // More arms: lanterns set evenly round the post; a highway light with two reaches both ways.
  const four = make<Lamp>('c3d::streetLamp', { kind: 'twin', arms: 4 }).points.points.map(point => point.position.map(v => Math.round(v * 1000) / 1000 + 0));
  expect(four).toEqual([[0, 3.9, 0.5], [-0.5, 3.9, 0], [0, 3.9, -0.5], [0.5, 3.9, 0]]);
  // A standard with three lanterns: the one at its top is at its full height, and one more for each arm.
  const triple = make<Lamp>('c3d::streetLamp', { kind: 'triple' });
  expect(Math.max(...ys(triple.geometry))).toBeCloseTo(7.6, 6);
  expect(triple.points.points.map(point => +point.position[1].toFixed(2))).toEqual([7.37, 6.87, 6.87]);
  expect(make<Lamp>('c3d::streetLamp', { kind: 'triple', arms: 4 }).points.points).toHaveLength(5);
  const both = make<Lamp>('c3d::streetLamp', { kind: 'cobra', arms: 2 });
  expect(both.points.points.map(point => Math.sign(point.position[2]))).toEqual([1, -1]);
  expect(span(both.geometry, 2)[0]).toBeCloseTo(-span(both.geometry, 2)[1], 6);
  // A signal: the light that is on is the lantern, and with none on there is none.
  type Signal = { lantern: Made; points: Places };
  const green = make<Signal>('c3d::trafficSignal', { kind: 'mast' }), red = make<Signal>('c3d::trafficSignal', { kind: 'mast', lit: 'red' }), off = make<Signal>('c3d::trafficSignal', { lit: 'none' });
  expect(green.points.points).toHaveLength(3);
  expect(green.lantern.colors[1]).toBeGreaterThan(green.lantern.colors[0]);
  expect(red.lantern.colors[0]).toBeGreaterThan(red.lantern.colors[1]);
  expect(red.points.points[0].position[1]).toBeGreaterThan(green.points.points[0].position[1]);
  expect(off.lantern.indices).toHaveLength(0);
  // Its head. The lit lens is a shallow dome, brighter at its middle than at its rim, and stands out of the face by its bulge.
  const post = make<Signal>('c3d::trafficSignal', { kind: 'post' }), lens = post.lantern, greens = Array.from({ length: lens.colors.length / 3 }, (_, i) => lens.colors[i * 3 + 1]);
  expect(span(lens, 0)[1] - span(lens, 0)[0]).toBeCloseTo(SIGNAL_BULGE, 6);
  expect(Math.max(...greens)).toBeGreaterThan(Math.min(...greens) * 1.5);
  // Over each of its three lights a hood reaches out past the lens, black inside, and round each is a black ring:
  // so the housing has black in it, and stands further out than its lens by most of the hood.
  const body = post.geometry as unknown as Made, black = Array.from({ length: body.colors.length / 3 }, (_, i) => Math.max(body.colors[i * 3], body.colors[i * 3 + 1], body.colors[i * 3 + 2])).filter(most => most < 0.02);
  expect(black.length).toBeGreaterThan(3 * 14 * 4);
  expect(span(body, 0)[1] - span(lens, 0)[1]).toBeGreaterThan(SIGNAL_HOOD * 0.8);
  expect(span(body, 0)[1] - span(lens, 0)[1]).toBeLessThan(SIGNAL_HOOD + 0.01);
  expect([SIGNAL_BULGE, SIGNAL_BEZEL, SIGNAL_HOOD]).toEqual([0.022, 0.03, 0.22]);
  // A head for people on foot has none of that: a flat face.
  const walk = make<Signal>('c3d::trafficSignal', { kind: 'walk' });
  expect(span(walk.lantern, 0)[1] - span(walk.lantern, 0)[0]).toBeLessThan(1e-6);
  expect(refused('add /geo/s trafficSignal\nset lit "blue"')).toContain('lit must be one of red, amber, green, none');
});

test('a sidewalk has its curb, its paving in slabs, and pits, a strip and driveways as asked', () => {
  type Walk = { geometry: Made; trees: Places };
  const plain = make<Walk>('c3d::sidewalk'), top = Math.max(...ys(plain.geometry));
  expect(top).toBeCloseTo(0.15, 9);
  expect([span(plain.geometry, 0), span(plain.geometry, 2)]).toEqual([[-20, 20], [-0.45, 3]]);
  expect(plain.trees.points).toHaveLength(0);
  // Tree pits every so far, just behind the curb, each with a place for its tree.
  const pits = make<Walk>('c3d::sidewalk', { pits: 8 });
  expect(pits.trees.points.map(point => point.position[0])).toEqual([-16, -8, 0, 8, 16]);
  for (const tree of pits.trees.points) expect(tree.position[2]).toBeCloseTo(0.15 + 0.12 + 0.6, 9);
  // A driveway takes the pit it would cross, and the curb drops there.
  const drive = make<Walk>('c3d::sidewalk', { pits: 8, drives: [0.5] });
  expect(drive.trees.points.map(point => point.position[0])).toEqual([-16, -8, 8, 16]);
  const dropped = (mesh: Made) => mesh.positions.some((y, i) => i % 3 === 1 && Math.abs(y - 0.025) < 1e-9
    && mesh.positions[i - 1] >= -1 && mesh.positions[i - 1] <= 2 && mesh.positions[i + 1] >= 0 && mesh.positions[i + 1] <= 0.15);
  expect([dropped(drive.geometry), dropped(plain.geometry)]).toEqual([true, false]);
  // A planted strip, with trees along it.
  const strip = make<Walk>('c3d::sidewalk', { strip: 1.2 });
  expect(strip.trees.points.length).toBeGreaterThan(3);
  for (const tree of strip.trees.points) expect(tree.position[2]).toBeCloseTo(0.75, 9);
  expect(refused('add /geo/w sidewalk\nset width 1\nset strip 0.9')).toContain('width must leave room for paving');
  // A road's paint: more lanes, more lines; a crossing at an end.
  const count = (props: Record<string, unknown>) => make('c3d::road', props).geometry.indices.length;
  expect(count({ lanes: 4, width: 18 })).toBeGreaterThan(count({ width: 18 }));
  expect(count({ crosswalks: 'both' })).toBeGreaterThan(count({ crosswalks: 'start' }));
  // (Four sides, and a top in two halves: each half knows how far it is from its own curb.)
  expect(count({ line: 0 })).toBe(36);
});

test('a street makes each thing once and draws it at every place it stands', () => {
  const main = streetOf({ kind: 'main', length: 90, cars: 0, traffic: 0, people: 0 }, '/geo/s') as { geometry: Merge; lanterns: Merge; trees: Places; lamps: Places };
  const [ground, ...standing] = main.geometry.geometries as [Made, ...Instances[]];
  sound(ground);
  expect([span(ground, 0), span(ground, 2)]).toEqual([[-45, 45], [-11.5, 11.5]]);
  expect(standing.every(one => one.kind === 'instances' && one.matrices.length % 16 === 0)).toBe(true);
  // The grates first, one for each tree; then its furniture, in the order the kind lists it.
  expect(standing).toHaveLength(1 + streetKinds.main.furniture!.length);
  expect(standing[0].matrices.length / 16).toBe(main.trees.points.length);
  expect(main.trees.points).toHaveLength(22);
  const lamps = standing[1];
  expect(lamps.matrices.length / 16).toBe(12);
  expect(lamps.geometry).toEqual(make('c3d::streetLamp', { kind: 'twin' }).geometry);
  // Every place is on a sidewalk, upright, on top of the curb.
  for (let i = 0; i < lamps.matrices.length; i += 16) {
    const [, , , , ux, uy, uz, , , , , , x, y, z] = lamps.matrices.slice(i);
    expect([ux, uy, uz, y]).toEqual([0, 1, 0, 0.15]);
    expect(Math.abs(x)).toBeLessThan(45);
    expect(Math.abs(z)).toBeCloseTo(7.5, 9);
  }
  // Lanterns: those of the lamps and of the signals, at the same places as their posts; and a place for every light.
  expect(main.lanterns.geometries).toHaveLength(3);
  expect((main.lanterns.geometries[0] as Instances).matrices).toEqual(lamps.matrices);
  expect(main.lamps.points).toHaveLength(12 * 2 + 2 * 3 + 2);
  // The same street twice is the same; longer has more on it.
  expect(streetOf({ kind: 'main', length: 90, cars: 0, traffic: 0, people: 0 }, '/geo/s')).toEqual(main);
  const longer = streetOf({ kind: 'main', length: 180, cars: 0, traffic: 0, people: 0 }, '/geo/s') as { geometry: Merge };
  expect((longer.geometry.geometries[2] as Instances).matrices.length).toBeGreaterThan(lamps.matrices.length * 1.8);
  expect((longer.geometry.geometries[2] as Instances).geometry).toEqual(lamps.geometry);
});

test('in a scene: a kind by name, changed, written out, and seen from far off', () => {
  const street = (more = '') => build(`add /geo/s street\n${more}add geo\nname street\nconnect /geo/s/geometry /obj/street/geometry`).contexts.geo[0].outputs as unknown as { geometry: Merge; trees: Places; lamps: Places };
  expect(Object.keys(streetKinds)).toEqual(['residential', 'main', 'avenue', 'bikeway', 'transit', 'cable', 'streetcar', 'alley', 'path']);
  for (const kind of Object.keys(streetKinds)) expect((street(`set kind ${kind}\n`).geometry.geometries[0] as Made).indices.length).toBeGreaterThan(20);
  // Trees: as the kind has them, further apart, or none.
  expect(street().trees.points).toHaveLength(14);
  expect(street('set trees 20\n').trees.points).toHaveLength(6);
  expect(street('set trees 0\n').trees.points).toHaveLength(0);
  // The road and the walk are the kind's with what is set laid over them.
  const narrow = street('set road {"width": 8, "parking": 0}\nset walk {"width": 2}\n').geometry.geometries[0] as Made;
  expect(span(narrow, 2)).toEqual([-6, 6]);
  // Its own furniture, in place of the kind's; and an avenue has an island with trees and lights down its middle.
  const benches = street('set cars 0\nset people 0\nset furniture [{"type": "c3d::bench", "every": 10, "start": 5, "sides": "right", "back": 1}]\n').geometry.geometries;
  expect(benches).toHaveLength(2);
  expect((benches[1] as Instances).matrices.length / 16).toBe(6);
  const avenue = street('set kind avenue\nset length 100\n');
  expect(avenue.trees.points.filter(tree => tree.position[2] === 0).length).toBeGreaterThan(5);
  expect(avenue.lamps.points.filter(light => Math.abs(light.position[2]) < 4).length).toBeGreaterThan(3);
  // An alley and a path have no sidewalk: what stands along them stands on the ground.
  expect(Math.max(...ys(street('set kind alley\n').geometry.geometries[0] as Made))).toBeLessThan(0.03);
  // Written out in the scene.
  const own = street('set length 40\nset definition {"road": {"width": 7, "parking": 0}, "walk": {"width": 2.4}, "furniture": [{"type": "c3d::streetLamp", "props": {"kind": "crook"}, "every": 12, "start": 3, "sides": "alternate"}]}\n');
  expect((own.geometry.geometries[1] as Instances).matrices.length / 16).toBe(4);
  expect(own.lamps.points.map(light => Math.sign(light.position[2]))).toEqual([1, -1, 1, -1]);
  // From far off only the ground and what stands tall is drawn.
  const far = street('set kind main\nset far 150\nset cars 0\nset traffic 0\nset people 0\n').geometry as unknown as { kind: string; levels: { distance: number; geometry: Merge }[] };
  expect([far.kind, far.levels.map(level => level.distance)]).toEqual(['lod', [0, 150]]);
  expect(far.levels[0].geometry.geometries).toHaveLength(2 + streetKinds.main.furniture!.length);
  expect(far.levels[1].geometry.geometries).toHaveLength(5);
  expect(refused('add /geo/s street\nset kind boulevard')).toContain('/geo/s: kind must be one of residential, main, avenue, bikeway, transit, cable, streetcar, alley, path');
  expect(refused('add /geo/s street\nset furniture [{"type": "c3d::fountain", "every": 5}]')).toContain('there is no part c3d::fountain');
  expect(refused('add /geo/s street\nset furniture [{"type": "c3d::bench"}]')).toContain('furniture 1: every must be a number from 0.5 up');
  expect(refused('add /geo/s street\nset furniture [{"type": "c3d::bench", "every": 5, "sides": "top"}]')).toContain('sides must be one of both, left, right, alternate, middle');
  expect(refused('add /geo/s street\nset road [4]')).toContain('road must be an object of settings');
  // A host adds streets of its own, and the nodes cannot be installed twice.
  const mine = streetNodeTypes({ kinds: { lane: { road: { width: 4, parking: 0, lanes: 1 } } } }).find(node => node.type === 'c3d::street')!;
  expect(((mine.evaluate({ path: '/geo/l', props: { kind: 'lane', length: 20 }, inputs: {} } as never) as unknown as { geometry: Merge }).geometry.geometries[0] as Made).indices.length).toBeGreaterThan(5);
  expect(() => streets(streets())).toThrow('Duplicate node type: c3d::asphalt is already installed');
});

test('cars: a street parks them in its spaces and drives them in its lanes', () => {
  // Where they go on a road: a space between each two ticks of a parking lane, facing the way of its side.
  const road = { width: 14, lanes: 2, parking: 2.4, length: 60 }, { stalls, lanes } = roadTraffic(road, '/geo/r');
  expect(lanes.map(lane => [lane.type, lane.way])).toEqual([['parking', -1], ['drive', -1], ['drive', 1], ['parking', 1]]);
  expect(stalls).toHaveLength(2 * 9);
  expect(stalls.every(stall => Math.abs(stall.z) === 5.8 && stall.way === Math.sign(stall.z) && Math.abs(stall.x) <= 24)).toBe(true);
  expect(roadTraffic({ ...road, crosswalks: 'both' }, '/geo/r').stalls).toHaveLength(2 * 7);
  expect(roadTraffic({ ...road, parking: 0 }, '/geo/r').stalls).toHaveLength(0);
  expect(roadTraffic({ kind: 'transit', length: 60 }, '/geo/r').lanes.filter(lane => lane.type === 'bus').map(lane => lane.way)).toEqual([-1, 1]);

  // On a street: none, every space full, and the same for the same seed. A car is one mesh, drawn wherever one stands.
  const cars = (props: Record<string, unknown>) => {
    const all = drawn(streetOf({ kind: 'main', length: 90, people: 0, ...props }, '/geo/s')), bare = drawn(streetOf({ kind: 'main', length: 90, ...props, cars: 0, traffic: 0, people: 0 }, '/geo/s'));
    return all.slice(bare.length).filter(one => clear(one) === only);
  };
  // A car's windows are a mesh of their own, of clear glass, drawn wherever the car is: counted apart from the cars.
  let only = false;
  const clear = (one: Instances): boolean => (one.geometry as { surface?: string }).surface === 'clear';
  const places = (which: Instances[]) => which.flatMap(one => Array.from({ length: one.matrices.length / 16 }, (_, i) => one.matrices.slice(i * 16, i * 16 + 16)));
  expect(cars({ cars: 0, traffic: 0, people: 0 })).toHaveLength(0);
  const full = cars({ cars: 1, traffic: 0 });
  // 90 long with a crossing at each end: eleven spaces a side.
  expect(places(full)).toHaveLength(2 * 12);
  expect(full.length).toBeGreaterThan(5);
  expect(full.length).toBeLessThanOrEqual(18);
  for (const one of full) sound(one.geometry);
  // Parked: in the parking lane, facing the way of that side, clear of the curb and of the lane of traffic.
  for (const [way, , , , , , , , , , , , , y, z] of places(full)) expect([way, y, +Math.abs(z).toFixed(6)]).toEqual([Math.sign(z), 0, 5.8]);
  const xs = places(full).filter(place => place[14] > 0).map(place => place[12]).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(5.4);
  expect(cars({ cars: 1, traffic: 0 })).toEqual(full);
  only = true;
  const panes = cars({ cars: 1, traffic: 0 });
  expect(panes.length).toBeGreaterThan(3);
  for (const pane of panes) expect(full.some(one => String(one.matrices) === String(pane.matrices))).toBe(true);
  expect(cars({ cars: 1, traffic: 0, glass: 'tinted' })).toHaveLength(0);
  only = false;
  expect(places(cars({ cars: 1, traffic: 0, glass: 'tinted' }))).toHaveLength(2 * 12);
  expect(places(cars({ cars: 0.5, traffic: 0 })).length).toBeLessThan(20);
  expect(places(cars({ cars: 0.5, traffic: 0, seed: 3 }))).not.toEqual(places(cars({ cars: 0.5, traffic: 0 })));
  // Traffic: in the lanes, each going the way of its lane.
  const moving = places(cars({ cars: 0, traffic: 1 }));
  expect(moving.length).toBeGreaterThan(5);
  for (const [way, , , , , , , , , , , , , , z] of moving) expect([way, +Math.abs(z).toFixed(6)]).toEqual([Math.sign(z), 2.3]);
  // As the kind has them when nothing is said; a path has none.
  expect(cars({}).length).toBeGreaterThan(3);
  expect(drawn(streetOf({ kind: 'path', people: 0 }, '/geo/s')).length).toBe(drawn(streetOf({ kind: 'path', cars: 0, traffic: 0, people: 0 }, '/geo/s')).length);
  expect(() => streetOf({ cars: 2 }, '/geo/s')).toThrow('/geo/s: cars must be a number from 0 to 1');

  // A grid: each stretch of street has cars of its own, of the same few meshes.
  const town = (props: Record<string, unknown>) => drawn(gridOf({ people: 0, ...props }, '/geo/g')), empty = town({ cars: 0, traffic: 0, people: 0 }).length;
  const small = town({}).slice(empty).filter(one => !clear(one)), large = town({ columns: 4, rows: 4 }).slice(empty).filter(one => !clear(one));
  expect(small.length).toBeGreaterThan(5);
  expect(large.length).toBeLessThanOrEqual(26);
  expect(places(large).length).toBeGreaterThan(places(small).length * 2);
  // Not one stretch repeated: the cars along one street differ from block to block.
  const row = (from: number) => places(small).filter(place => Math.abs(place[14] - 4.4) < 0.5 && place[12] > from && place[12] < from + 100).map(place => +(place[12] - from).toFixed(2)).sort();
  expect(row(-100)).not.toEqual(row(0));
});

test('through time: those who walk go along the street in step and traffic drives, and the street is built once', () => {
  const places = (which: Instances[]) => which.flatMap(one => Array.from({ length: one.matrices.length / 16 }, (_, i) => one.matrices.slice(i * 16, i * 16 + 16)));
  const at = (time: number | undefined, props: Record<string, unknown> = {}) => drawn(streetOf({ kind: 'main', length: 90, people: 1, ...props, ...(time !== undefined && { time }) }, '/geo/s')).filter(one => one.kind === 'instances');
  // With no time, and at time 0, it is the street it was.
  expect(at(0)).toEqual(at(undefined));
  const then = at(0), now = at(2);
  expect(now).toHaveLength(then.length);
  // The same things stand at as many places: nobody is lost going round the end, and all are on the street.
  expect(now.map(one => one.matrices.length)).toEqual(then.map(one => one.matrices.length));
  for (const [, , , , , , , , , , , , x] of places(now)) expect(Math.abs(x)).toBeLessThanOrEqual(45);
  // What has not moved is the very same mesh, kept: the ground, what stands along it, the cars.
  const same = then.filter((one, i) => one.geometry === now[i].geometry), moved = then.filter((one, i) => one.geometry !== now[i].geometry);
  expect(same.length).toBeGreaterThan(10);
  // Those who walk are made again in another step of their walk, and each is 2 seconds of its pace further along.
  expect(moved.length).toBeGreaterThan(3);
  expect(moved.length).toBeLessThanOrEqual(16);
  for (const one of moved) { sound(now[then.indexOf(one)].geometry); expect(span(now[then.indexOf(one)].geometry, 1)[0]).toBeCloseTo(0, 9); }
  const steps = then.flatMap((one, i) => (one.geometry === now[i].geometry ? [] : places([one]).map((was, j) => Math.abs(places([now[i]])[j][12] - was[12]))));
  expect(steps.filter(step => [1.4, 1.1, 1.2, 3, 1.3].some(pace => Math.abs(step - pace * 2) < 1e-6)).length).toBeGreaterThan(steps.length * 0.8);
  // Cars in the lanes have driven on 18 (a bus 14); cars at the curb have stayed.
  const drives = then.flatMap((one, i) => (one.geometry === now[i].geometry ? places([one]).map((was, j) => Math.abs(places([now[i]])[j][12] - was[12])) : []));
  expect(drives.filter(step => Math.abs(step - 18) < 1e-6).length).toBeGreaterThan(2);
  expect(drives.filter(step => step === 0).length).toBeGreaterThan(20);
  expect(() => streetOf({ kind: 'main', time: 'noon' }, '/geo/s')).toThrow('/geo/s: time must be a number of seconds');

  // As a node, time is an input an expression drives; a junction and a grid have it too.
  const nodes = streetNodeTypes();
  for (const type of ['c3d::street', 'c3d::junction', 'c3d::streetGrid']) expect([type, nodes.find(node => node.type === type)!.inputs]).toEqual([type, [{ name: 'time', type: 'number' }, ...['asphalt', 'concrete', 'paint'].map(name => ({ name, type: 'object' }))]]);
  const scene = value(compileScene({ path: '/s/s.c3d', text: 'add /geo/g streetGrid\nset people 1\nexpr /geo/g/time "$T"\n' }, { contexts }));
  const grid = (frame: number) => JSON.stringify((value(evaluateFrame(scene, frame)).contexts.geo![0].outputs.geometry as unknown as { geometries: Instances[] }).geometries.map(one => one.matrices ?? []));
  expect(grid(0)).not.toBe(grid(30));
  expect(grid(30)).toBe(grid(30));
});

test('people: a street has them on its sidewalks, a few made and each drawn wherever one stands', () => {
  const people = (props: Record<string, unknown>) => {
    const all = drawn(streetOf({ kind: 'main', length: 90, cars: 0, traffic: 0, ...props }, '/geo/s')), bare = drawn(streetOf({ kind: 'main', length: 90, cars: 0, traffic: 0, ...props, people: 0 }, '/geo/s'));
    return all.slice(bare.length);
  };
  const places = (which: Instances[]) => which.flatMap(one => Array.from({ length: one.matrices.length / 16 }, (_, i) => one.matrices.slice(i * 16, i * 16 + 16)));
  expect(people({ people: 0 })).toHaveLength(0);
  const crowd = people({ people: 1 });
  expect(places(crowd).length).toBeGreaterThan(20);
  // No more are made than there are different ones.
  expect(crowd.length).toBeLessThanOrEqual(16);
  for (const one of crowd) {
    sound(one.geometry);
    expect(span(one.geometry, 1)[0]).toBeCloseTo(0, 9);
    expect(span(one.geometry, 1)[1]).toBeLessThan(2.2);
  }
  // Each stands on the sidewalk, which is 0.15 above a road 14 wide with 4.5 of sidewalk, turned about the upright only.
  for (const [ax, ay, az, , , up, , , zx, zy, zz, , , y, z] of places(crowd)) {
    expect(y).toBeCloseTo(0.15, 9);
    expect(Math.abs(z)).toBeGreaterThan(7 + 1.8);
    expect(Math.abs(z)).toBeLessThan(7 + 4.5);
    expect([ay, up, zy]).toEqual([0, 1, 0]);
    expect(Math.hypot(ax, az)).toBeCloseTo(1, 9);
    expect(ax * zx + az * zz).toBeCloseTo(0, 9);
  }
  // Both sides, the same for the same seed, others for another, fewer for less, and as the kind has them when nothing is said.
  expect(new Set(places(crowd).map(place => Math.sign(place[14]))).size).toBe(2);
  expect(people({ people: 1 })).toEqual(crowd);
  expect(places(people({ people: 1, seed: 5 }))).not.toEqual(places(crowd));
  expect(places(people({ people: 0.3 })).length).toBeLessThan(places(crowd).length / 2);
  expect(places(people({})).length).toBeGreaterThan(5);
  expect(() => streetOf({ people: 2 }, '/geo/s')).toThrow('/geo/s: people must be a number from 0 to 1');
  // With no sidewalk they walk on the road itself, within its width, where there are no cars; where there are, there are none.
  const bare = drawn(streetOf({ kind: 'path', length: 90, people: 0 }, '/geo/s')).length, strollers = places(drawn(streetOf({ kind: 'path', length: 90, people: 1 }, '/geo/s')).slice(bare));
  expect(strollers.length).toBeGreaterThan(8);
  for (const place of strollers) expect([place[13], Math.abs(place[14]) < 1.2]).toEqual([0, true]);
  expect(places(drawn(streetOf({ kind: 'path', length: 90 }, '/geo/s')).slice(bare)).length).toBeGreaterThan(1);
  const lane = { road: { width: 7 }, people: 1 };
  expect(drawn(streetOf({ definition: { ...lane, cars: 0.5 } }, '/geo/s'))).toHaveLength(drawn(streetOf({ definition: { ...lane, cars: 0.5, people: 0 } }, '/geo/s')).length);
  // In a grid every stretch of street has its own, of the same few meshes; from far off none are drawn.
  const town = (props: Record<string, unknown>) => drawn(gridOf({ cars: 0, traffic: 0, ...props }, '/geo/g'));
  const few = town({}).slice(town({ people: 0 }).length), many = town({ columns: 4, rows: 4 }).slice(town({ columns: 4, rows: 4, people: 0 }).length);
  expect(few.length).toBeGreaterThan(3);
  expect(many.length).toBeLessThanOrEqual(16);
  expect(places(many).length).toBeGreaterThan(places(few).length * 2);
});

test('lettering: signs say what they say, and a street turns them to those who drive on their side', () => {
  const blank = (): Made => ({ primitive: 'mesh', positions: [], indices: [], normals: [], colors: [] });
  const write = (text: string, right: number[], up: number[], most?: number) => {
    const mesh = blank() as Made & { face: (corners: number[][], color: number[], toward: number[]) => void };
    // A mesh that takes flat faces, as the parts' own does.
    mesh.face = (corners, color, toward) => {
      const first = mesh.positions.length / 3;
      for (const corner of corners) { mesh.positions.push(...corner); mesh.normals.push(...toward); mesh.colors.push(...color); }
      for (let i = 1; i < corners.length - 1; i++) mesh.indices.push(first, first + i, first + i + 1);
    };
    written(mesh as never, text, [0, 1, 0], right as never, up as never, 0.6, [1, 0, 0], most);
    return mesh;
  };
  // An L is 4 wide and 6 tall on its grid: 0.4 by 0.6 here, about its middle, and half a stroke more all round.
  const letter = write('L', [1, 0, 0], [0, 1, 0]), half = 0.6 * 0.15 / 2;
  expect(span(letter, 0).map(x => +x.toFixed(6))).toEqual([-0.2 - half, 0.2 + half].map(x => +x.toFixed(6)));
  expect(span(letter, 1).map(y => +y.toFixed(6))).toEqual([0.7 - half, 1.3 + half].map(y => +y.toFixed(6)));
  expect(span(letter, 2)).toEqual([0, 0]);
  expect(quads(letter)).toBe(2);
  // It is read from the side `right` and `up` turn toward.
  expect(letter.normals.slice(0, 3)).toEqual([0, 0, 1]);
  expect(write('L', [0, 0, -1], [0, 1, 0]).normals.slice(0, 3)).toEqual([1, 0, 0]);
  // A line too long for its room is made narrower, not shorter; a `/` starts a new line; a lone I is a stroke.
  const long = write('WWWW', [1, 0, 0], [0, 1, 0], 0.5);
  expect(span(long, 0)[1] - span(long, 0)[0]).toBeGreaterThan(0.5);
  expect(span(long, 0)[1] - span(long, 0)[0]).toBeLessThan(0.5 + 3 * half);
  expect(span(long, 1)[1] - span(long, 1)[0]).toBeGreaterThan(0.6);
  expect(span(long, 1)[1] - span(long, 1)[0]).toBeLessThan(0.6 + 3 * half);
  const two = write('L/L', [1, 0, 0], [0, 1, 0]);
  expect(span(two, 1)[1] - span(two, 1)[0]).toBeCloseTo(0.6 * 2.45 + 2 * half, 9);
  expect(quads(write('I', [1, 0, 0], [0, 1, 0]))).toBe(1);
  expect(quads(write('', [1, 0, 0], [0, 1, 0]))).toBe(0);

  // Signs: each kind comes with its words, in its own ink; `text` writes others, and nothing is written for ''.
  expect(Object.keys(signKinds)).toEqual(['stop', 'yield', 'round', 'panel', 'name', 'speed', 'oneway', 'warning', 'bus']);
  const sign = (props: Record<string, unknown>) => make('c3d::streetSign', props).geometry;
  const stop = sign({ kind: 'stop', textColor: RED.hex }), bare = sign({ kind: 'stop', text: '', textColor: RED.hex });
  expect(painted(bare, RED.rgb)).toBe(0);
  expect(painted(stop, RED.rgb)).toBeGreaterThan(40);
  expect(painted(sign({ kind: 'stop', text: 'HALT', textColor: RED.hex }), RED.rgb)).not.toBe(painted(stop, RED.rgb));
  expect(stop.indices.length).toBeGreaterThan(bare.indices.length);
  // The letters lie on the plate, within it, and face the way the sign does.
  const inked = (mesh: Made, axis: number) => mesh.positions.filter((_, i) => i % 3 === axis && mesh.colors[i - axis] === 1 && mesh.colors[i - axis + 1] === 0 && mesh.colors[i - axis + 2] === 0);
  expect(Math.max(...inked(stop, 0).map(Math.abs))).toBeLessThan(0.75 / 2);
  expect(Math.min(...inked(stop, 1))).toBeGreaterThan(2.1);
  expect(Math.max(...inked(stop, 1))).toBeLessThan(2.1 + 0.75);
  expect(new Set(inked(stop, 2))).toEqual(new Set([0.006]));
  // A speed limit has its number large; street names are read from both sides of each blade.
  const speed = sign({ kind: 'speed', text: 'SPEED/LIMIT/40', textColor: RED.hex });
  expect(painted(speed, RED.rgb)).toBeGreaterThan(painted(sign({ kind: 'speed', text: '40', textColor: RED.hex }), RED.rgb));
  const names = sign({ kind: 'name', text: 'ELM ST', cross: 'FIR AVE', textColor: RED.hex });
  const ways = new Set<string>();
  for (let i = 0; i < names.colors.length; i += 3) if (names.colors[i] === 1 && names.colors[i + 1] === 0 && names.colors[i + 2] === 0) ways.add(names.normals.slice(i, i + 3).map(n => Math.round(n)).join());
  expect(ways).toEqual(new Set(['0,0,1', '0,0,-1', '1,0,0', '-1,0,0']));
  expect(refused(`add /geo/s streetSign\nset text "${'A'.repeat(61)}"`)).toBe('/geo/s: text must be text, no more than 60 letters');
  for (const kind of Object.keys(signKinds)) sound(sign({ kind }));

  // On a street: `face traffic` looks back at those who drive on its side, and `from end` is measured from where they leave.
  const stood = (item: Record<string, unknown>) => drawn(streetOf({ length: 60, trees: 0, cars: 0, furniture: [{ type: 'c3d::streetSign', every: 100000, start: 1.3, back: 0.5, ...item }] }, '/geo/s'))[1].matrices;
  const at = (matrices: number[]) => Array.from({ length: matrices.length / 16 }, (_, i) => [matrices[i * 16 + 8], matrices[i * 16 + 10], matrices[i * 16 + 12], matrices[i * 16 + 14]]);
  expect(at(stood({ sides: 'right', face: 'along' }))).toEqual([[1, 0, -28.7, 6]]);
  expect(at(stood({ sides: 'right', face: 'traffic' }))).toEqual([[-1, 0, -28.7, 6]]);
  // A stop sign: at the far end on the right, facing those who come to it; and the same for the other way.
  expect(at(stood({ sides: 'both', face: 'traffic', from: 'end' }))).toEqual([[-1, 0, 28.7, 6], [1, 0, -28.7, -6]]);
  expect(refused('add /geo/s street\nset furniture [{"type": "c3d::streetSign", "every": 5, "from": "middle"}]')).toContain('furniture 1: from must be start or end');
  expect(refused('add /geo/s street\nset furniture [{"type": "c3d::streetSign", "every": 5, "face": "up"}]')).toContain('face one of road, walk, along, traffic');
});

test('at the roadside: shelters, poles joined by their wires, cones, barriers and newspaper boxes', () => {
  expect([shelterKinds, poleKinds, coneKinds, barrierKinds, newsboxKinds].map(kinds => Object.keys(kinds))).toEqual([
    ['glass', 'canopy', 'classic'], ['wood', 'double', 'service'], ['cone', 'tall', 'drum', 'post'], ['sawhorse', 'jersey', 'water', 'rail', 'fence'], ['box', 'rack', 'cabinet']]);
  // A shelter: its back wall on the line z = 0, open toward +z, as long as it says (its roof a little more).
  for (const kind of Object.keys(shelterKinds)) {
    const { geometry } = make('c3d::busShelter', { kind, length: 5 });
    expect(span(geometry, 0)[1]).toBeGreaterThanOrEqual(2.5);
    expect(span(geometry, 0)[1]).toBeLessThan(2.7);
    expect(span(geometry, 2)[0]).toBeGreaterThan(-0.2);
    expect(span(geometry, 1)[1]).toBeGreaterThan(shelterKinds[kind].numbers.height);
  }
  expect(make('c3d::busShelter', { bench: 0 }).geometry.indices.length).toBeLessThan(make('c3d::busShelter').geometry.indices.length);

  // A pole: as tall as it says, its wires half a span each way and a little more, lowest where two poles' wires meet.
  type Pole = { geometry: Made; lantern: Made; points: Places };
  const pole = make<Pole>('c3d::utilityPole', { kind: 'wood', span: 40, wireColor: RED.hex });
  expect(span(pole.geometry, 1)[1]).toBeCloseTo(10.5, 1);
  expect(span(pole.geometry, 0).map(x => +x.toFixed(2))).toEqual([-21.1, 21.1]);
  const wire = (mesh: Made) => Array.from({ length: mesh.positions.length / 3 }, (_, i) => i).filter(i => mesh.colors[i * 3] === 1 && mesh.colors[i * 3 + 1] === 0 && mesh.colors[i * 3 + 2] === 0).map(i => mesh.positions.slice(i * 3, i * 3 + 3));
  const top = (x: number) => Math.max(...wire(pole.geometry).filter(point => Math.abs(point[0] - x) < 0.5).map(point => point[1]));
  // The highest wire sags 0.7 from the pole to the middle of the span.
  expect(top(0) - top(21.1)).toBeCloseTo(0.7, 1);
  // Three wires on the arm and two cables under it, each two ways.
  expect(new Set(wire(pole.geometry).filter(point => Math.abs(point[0]) < 1e-9).map(point => `${point[1].toFixed(0)} ${point[2].toFixed(0)}`)).size).toBeGreaterThanOrEqual(4);
  expect(wire(make<Pole>('c3d::utilityPole', { span: 0, wireColor: RED.hex }).geometry)).toHaveLength(0);
  expect(span(make<Pole>('c3d::utilityPole', { span: 0 }).geometry, 0)[1]).toBeLessThan(0.5);
  expect(pole.points.points).toHaveLength(0);
  expect(pole.lantern.indices).toHaveLength(0);
  // One with a street light gives its lantern and a place for a light, out over the road.
  const lit = make<Pole>('c3d::utilityPole', { kind: 'service' });
  sound(lit.lantern);
  expect(lit.lantern.indices.length).toBeGreaterThan(5);
  expect(lit.points.points.map(light => light.position.map(n => +n.toFixed(2)))).toEqual([[0, 7.5, 2.4]]);
  // One way can be another length: the wires that way reach half of it.
  expect(span(make<Pole>('c3d::utilityPole', { span: 40, ahead: 10 }).geometry, 0).map(x => +x.toFixed(2))).toEqual([-21.1, 6.1]);
  expect(span(make<Pole>('c3d::utilityPole', { span: 40, back: 0 }).geometry, 0).map(x => +x.toFixed(2))[1]).toBe(21.1);

  // On a street, poles stand evenly from end to end, whatever its length: their wires run the whole of it and no
  // further, and their lights are lights of the street.
  const alley = streetOf({ kind: 'alley', length: 100 }, '/geo/s') as { geometry: Merge; lamps: Places };
  expect(alley.lamps.points.map(light => +light.position[0].toFixed(3))).toEqual([-33.333, 0, 33.333]);
  // Where each mesh of poles reaches along a street that lies along x, for every place it stands.
  const reaches = (which: Instances[], tall: number) => which.filter(one => one.geometry && Math.abs(span(one.geometry, 1)[1] - tall) < 0.01 && Math.abs(one.matrices[0]) === 1).flatMap(one => {
    const [low, high] = span(one.geometry, 0);
    return Array.from({ length: one.matrices.length / 16 }, (_, i) => { const a = one.matrices[i * 16], x = one.matrices[i * 16 + 12]; return { x, z: one.matrices[i * 16 + 14], from: x + Math.min(a * low, a * high), to: x + Math.max(a * low, a * high) }; });
  }).sort((a, b) => a.from - b.from);
  const unbroken = (all: { from: number; to: number }[]) => all.every((one, i) => i === 0 || one.from <= all[i - 1].to);
  const lane = reaches(drawn(alley), 8);
  expect(lane).toHaveLength(3);
  expect(unbroken(lane)).toBe(true);
  expect([lane[0].from, lane[2].to].map(x => Math.round(x))).toEqual([-51, 51]);

  // At a junction the poles keep to one side of their street on every way in, a pole stands at each corner, and
  // the wires of the two corner poles meet over the middle: one line, from the end of one street to the end of the other.
  const crossing = reaches(drawn(junctionOf({ length: 60, cars: 0, traffic: 0, people: 0 }, '/geo/j')), 10.5);
  // (Each within a step of its place: one that would stand in a tree pit is moved clear of it.)
  expect(crossing).toHaveLength(4);
  crossing.forEach((pole, i) => expect(Math.abs(pole.x - [-48.9, -9.7, 9.7, 48.9][i])).toBeLessThan(1.1));
  expect(new Set(crossing.map(pole => +pole.z.toFixed(2)))).toEqual(new Set([-5.95]));
  expect(unbroken(crossing)).toBe(true);
  // The streets end 68.5 from the middle.
  expect(crossing[0].from).toBeLessThan(-68.5);
  expect(crossing[3].to).toBeGreaterThan(68.5);
  // In a grid the same poles are drawn at every block: a larger one makes no more.
  const wired = (props: Record<string, unknown>) => drawn(gridOf({ cars: 0, traffic: 0, people: 0, ...props }, '/geo/g')).filter(one => Math.abs(span(one.geometry, 1)[1] - 10.5) < 0.01);
  expect(wired({ columns: 5, rows: 5 }).length).toBe(wired({}).length);
  expect(unbroken(reaches(wired({}), 10.5).filter(pole => Math.abs(pole.z - reaches(wired({}), 10.5)[0].z) < 1e-6))).toBe(true);

  // Cones stand on the road; a barrier is as long as it says, about its middle.
  for (const [kind, { numbers }] of Object.entries(coneKinds)) expect(span(make('c3d::trafficCone', { kind }).geometry, 1)).toEqual([0, numbers.height]);
  for (const kind of Object.keys(barrierKinds)) {
    const { geometry } = make('c3d::barrier', { kind, length: 4 });
    expect(span(geometry, 0).map(x => +x.toFixed(1))).toEqual([-2, 2]);
    expect(span(geometry, 1)[0]).toBeCloseTo(0, 9);
  }
  expect(painted(make('c3d::barrier', { kind: 'sawhorse', stripeColor: RED.hex }).geometry, RED.rgb)).toBeGreaterThan(8);
  // Newspaper boxes: so many side by side, each with the paper's name.
  const boxes = (count: number) => make('c3d::newsbox', { kind: 'rack', count, text: 'POST', textColor: RED.hex }).geometry;
  expect(span(boxes(4), 0)[1] - span(boxes(4), 0)[0]).toBeCloseTo(4 * 0.46 + 3 * 0.03, 9);
  expect(painted(boxes(4), RED.rgb)).toBe(2 * painted(boxes(2), RED.rgb));
  expect(painted(make('c3d::newsbox', { text: '', textColor: RED.hex }).geometry, RED.rgb)).toBe(0);
});

test('rails: a lane with tracks or a cable in it, and a street runs the cars that go on them', () => {
  // In a road: a lane of traffic of the kind `tracks` or `cable` has two rails, a cable line a slot between them.
  const rails = (props: Record<string, unknown>) => {
    const mesh = make('c3d::road', { length: 30, railColor: RED.hex, ...props }).geometry;
    return [...new Set(mesh.positions.filter((_, i) => i % 3 === 2 && mesh.colors[i - 2] === 1 && mesh.colors[i - 1] === 0 && mesh.colors[i] === 0).map(z => +z.toFixed(3)))].sort((a, b) => a - b);
  };
  expect(rails({})).toEqual([]);
  // Lanes 3.3 wide either side of the middle: rails 1.07 apart about 1.65, each 0.07 wide.
  expect(rails({ kind: 'cable' })).toEqual([-2.22, -2.15, -1.15, -1.08, 1.08, 1.15, 2.15, 2.22]);
  expect(rails({ section: ['drive tracks'] })).toEqual([-0.753, -0.682, 0.682, 0.753]);
  expect(roadTraffic({ kind: 'streetcar' }, '/geo/r').lanes.map(lane => `${lane.type} ${lane.kind} ${lane.way}`)).toEqual([
    'parking parallel -1', 'drive plain -1', 'drive tracks -1', 'drive tracks 1', 'drive plain 1', 'parking parallel 1']);

  // In a junction the rails run on from each way in to the middle: steel from one side of it to the other.
  const colours = (mesh: Made) => new Set(Array.from({ length: mesh.colors.length / 3 }, (_, i) => mesh.colors.slice(i * 3, i * 3 + 3).join()));
  const plain = colours(make('c3d::road', {}).geometry), steel = [...colours(make('c3d::road', { section: ['drive tracks'] }).geometry)].filter(colour => !plain.has(colour));
  expect(steel.length).toBeGreaterThanOrEqual(2);
  const middle = (props: Record<string, unknown>) => drawn(junctionOf(props, '/geo/j'))[0].geometry;
  const railed = (mesh: Made, axis: number) => mesh.positions.filter((_, i) => i % 3 === axis && steel.includes(mesh.colors.slice(i - axis, i - axis + 3).join()));
  expect(railed(middle({}), 0)).toHaveLength(0);
  // A streetcar street is 18 wide with sidewalks of 4: its junction with itself reaches 13 each way.
  const crossed = middle({ street: 'streetcar' });
  expect([Math.min(...railed(crossed, 0)), Math.max(...railed(crossed, 0)), Math.min(...railed(crossed, 2)), Math.max(...railed(crossed, 2))]).toEqual([-13, 13, -13, 13]);
  // Only where there is a way in: at a tee with no street to the north, the rails of the one that ends stop at the middle.
  const tee = middle({ street: 'residential', cross: 'streetcar', kind: 'tee' });
  expect(Math.min(...railed(tee, 2))).toBeCloseTo(0, 9);
  expect(Math.max(...railed(tee, 2))).toBeGreaterThan(8);

  // On a street: a lane with rails has the cars that run on rails and nothing else; the other lanes have traffic.
  const moving = (kind: string) => {
    const all = drawn(streetOf({ kind, length: 300, cars: 0, traffic: 1, people: 0 }, '/geo/s')), bare = drawn(streetOf({ kind, length: 300, cars: 0, traffic: 0, people: 0 }, '/geo/s'));
    return all.slice(bare.length).flatMap(one => Array.from({ length: one.matrices.length / 16 }, (_, i) => ({ long: span(one.geometry, 0)[1] * 2, way: one.matrices[i * 16], z: +one.matrices[i * 16 + 14].toFixed(2), geometry: one.geometry })));
  };
  const cable = moving('cable');
  expect(cable.length).toBeGreaterThan(4);
  expect(cable.every(one => one.long > 8 && Math.abs(one.z) === 1.65 && one.way === Math.sign(one.z))).toBe(true);
  // It is the tram itself, and says what it is made of, for a renderer that draws a fine surface.
  expect(cable[0].geometry).toEqual({ ...make('c3d::tram', { kind: 'cablecar' }).geometry, surface: 'paint' });
  const mixed = moving('streetcar');
  expect(mixed.filter(one => Math.abs(one.z) === 1.65).every(one => one.long > 13.9)).toBe(true);
  expect(mixed.filter(one => Math.abs(one.z) === 4.95).every(one => one.long < 7.2)).toBe(true);
  expect(mixed.filter(one => Math.abs(one.z) === 1.65).length).toBeGreaterThan(3);
  expect(mixed.filter(one => Math.abs(one.z) === 4.95).length).toBeGreaterThan(20);
});

const quads = (mesh: Made) => mesh.indices.length / 6;
/** How many corners of a mesh are of one colour, given as it was set. */
const painted = (mesh: Made, [r, g, b]: number[]) => mesh.colors.filter((c, i) => i % 3 === 0 && c === r && mesh.colors[i + 1] === g && mesh.colors[i + 2] === b).length;
const RED = { hex: '#ff0000', rgb: [1, 0, 0] }, GREEN = { hex: '#00ff00', rgb: [0, 1, 0] }, BLUE = { hex: '#0000ff', rgb: [0, 0, 1] };

test('a painted line is its stripes, whole or dashed, in any paint, and keeps its width round a corner', () => {
  expect(Object.keys(lineKinds)).toEqual(['solid', 'dashed', 'dotted', 'double', 'solid-dashed', 'dashed-solid', 'double-dashed', 'wide']);
  const line = (props: Record<string, unknown> = {}) => make('c3d::roadLine', props).geometry;
  // 24 long: one stripe; three dashes of 3 with 6 between; and so on for each kind.
  expect(Object.keys(lineKinds).map(kind => quads(line({ kind })))).toEqual([1, 3, 13, 2, 4, 4, 6, 1]);
  expect([span(line(), 0), span(line(), 2)]).toEqual([[-12, 12], [-0.06, 0.06]]);
  expect(span(line({ kind: 'wide' }), 2)).toEqual([-0.12, 0.12]);
  // Two stripes lie a stripe's width apart; the dashes of a solid-dashed line are on the right, toward +z.
  expect(span(line({ kind: 'double' }), 2).map(z => +z.toFixed(6))).toEqual([-0.18, 0.18]);
  const mixed = line({ kind: 'solid-dashed' }), dashes = mixed.positions.filter((x, i) => i % 3 === 0 && mixed.positions[i + 2] > 0);
  expect([Math.min(...dashes), Math.max(...dashes)]).toEqual([-9, 12]);
  expect(quads(line({ kind: 'dashed', dash: 1, gap: 1 }))).toBe(12);
  // Paint by name or any colour.
  const yellow = line({ color: 'yellow' }).colors, own = line({ color: RED.hex }).colors;
  expect(yellow[0]).toBeGreaterThan(yellow[2] * 3);
  expect(own.slice(0, 3)).toEqual(RED.rgb);
  // Along a path: the corner is mitred, so the stripe is as wide after it as before; a path that closes goes all round.
  const bent = line({ width: 0.2, path: [[0, 0], [10, 0], [10, 10]] }), corners: string[] = [];
  for (let i = 0; i < bent.positions.length; i += 3) corners.push(`${+bent.positions[i].toFixed(6)},${+bent.positions[i + 2].toFixed(6)}`);
  expect(corners).toEqual(expect.arrayContaining(['10.1,-0.1', '9.9,0.1', '0,-0.1', '0,0.1', '10.1,10', '9.9,10']));
  expect(quads(line({ path: [[0, 0], [4, 0], [4, 4], [0, 4], [0, 0]] }))).toBe(4);
  expect(quads(line({ kind: 'dashed', dash: 1, gap: 1, path: [[0, 0], [4, 0], [4, 4]] }))).toBe(4);
  expect(refused('add /geo/l roadLine\nset kind wavy')).toContain('kind must be one of solid, dashed, dotted, double');
  expect(refused('add /geo/l roadLine\nset color pink')).toContain('color must be a paint (white, yellow, green, red, blue, black) or a colour such as "#a0522d"');
  expect(refused('add /geo/l roadLine\nset path [[0, 0]]')).toContain('path must be a list of 2 to 512 places, each [x, z]');
});

test('a marking is drawn in its box for traffic along +x, and a word is written in strokes', () => {
  const marking = (props: Record<string, unknown> = {}) => make('c3d::roadMarking', props).geometry;
  for (const [name, kind] of Object.entries(markingKinds)) {
    const mesh = marking({ kind: name }), { length, width } = kind.numbers;
    // Each lies within its length and width, flat, just above the road.
    expect([name, span(mesh, 0)[0] >= -length / 2 - 0.08, span(mesh, 0)[1] <= length / 2 + 0.08]).toEqual([name, true, true]);
    expect([name, span(mesh, 2)[0] >= -width / 2 - 0.08, span(mesh, 2)[1] <= width / 2 + 0.08]).toEqual([name, true, true]);
    expect(new Set(ys(mesh)).size).toBe(1);
    expect(ys(mesh)[0]).toBeCloseTo(0.012, 9);
  }
  // An arrow points along +x: its head, the widest part, is ahead of its foot. A left arrow's head is to the left, toward -z.
  const arrow = marking(), wide = arrow.positions.filter((_, i) => i % 3 === 0 && Math.abs(arrow.positions[i + 2]) > 0.3);
  expect(Math.min(...wide)).toBeGreaterThan(0);
  expect(span(marking({ kind: 'left' }), 2)[0]).toBeCloseTo(-0.65, 9);
  expect(span(marking({ kind: 'right' }), 2)[1]).toBeCloseTo(0.65, 9);
  // A crossing has a bar every so far across its width; a longer hatch has more bars.
  expect(quads(marking({ kind: 'zebra', width: 9 }))).toBe(10);
  expect(quads(marking({ kind: 'zebra', width: 4.5 }))).toBe(5);
  expect(quads(marking({ kind: 'hatch', length: 24 }))).toBeGreaterThan(quads(marking({ kind: 'hatch' })));
  // Words: each letter a few strokes, each word a row; letters it has not got are left as gaps.
  expect(lettering('STOP').wide).toBe(4 * 4 + 3 * 1.5);
  expect(lettering('I').strokes).toEqual([[[0, 0], [0, 6]]]);
  expect(lettering('a?b').strokes).toHaveLength(lettering('AB').strokes.length);
  for (const letter of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-') expect([letter, lettering(letter).strokes.length > 0]).toEqual([letter, true]);
  const stop = marking({ kind: 'word' }), two = marking({ kind: 'word', text: 'BUS ONLY', length: 5 });
  expect(quads(two)).toBeGreaterThan(quads(stop));
  // The rows fill the length; a sharp corner of a letter may run a little past it.
  expect(span(two, 0)[0]).toBeCloseTo(-2.5, 9);
  expect(Math.abs(span(two, 0)[1] - 2.5)).toBeLessThan(0.1);
  // Only a word takes text.
  expect(marking({ text: 'HELLO' })).toEqual(arrow);
  expect(refused('add /geo/m roadMarking\nset kind word\nset text "' + 'A'.repeat(41) + '"')).toContain('text must be a word or a few, up to 40 letters');
  expect(refused('add /geo/m roadMarking\nset kind star')).toContain('kind must be one of arrow, left, right');
});

test('a road is its lanes: each kind a section, the lines between lanes following from them', () => {
  const road = (props: Record<string, unknown> = {}) => make('c3d::road', { centreColor: RED.hex, lineColor: GREEN.hex, bikeColor: BLUE.hex, busColor: BLUE.hex, ...props }).geometry;
  expect(Object.keys(roadKinds)).toEqual(['two-way', 'one-way', 'four-lane', 'turn-lane', 'country', 'bike-lanes', 'green-lanes', 'protected', 'transit', 'boulevard', 'cable', 'streetcar']);
  // As wide as its lanes come to.
  expect(Object.keys(roadKinds).map(kind => +roadWidth({ kind }, '/geo/r').toFixed(2))).toEqual([11, 11.4, 13.2, 14.7, 9.4, 14.6, 11.6, 16.8, 18.4, 21, 11.4, 18]);
  for (const kind of Object.keys(roadKinds)) expect(span(road({ kind }), 2).map(z => +z.toFixed(2))).toEqual([-roadWidth({ kind }, '/geo/r') / 2, roadWidth({ kind }, '/geo/r') / 2].map(z => +z.toFixed(2)));
  // Yellow between opposite ways, white between lanes that go the same way: a one-way road has no yellow.
  expect(painted(road({ kind: 'four-lane' }), RED.rgb)).toBe(8);
  expect(painted(road({ kind: 'four-lane', centre: 'none' }), RED.rgb)).toBe(0);
  expect(painted(road({ kind: 'four-lane', centre: 'solid' }), RED.rgb)).toBe(4);
  expect(painted(road({ kind: 'one-way' }), RED.rgb)).toBe(0);
  expect(painted(road({ kind: 'one-way' }), GREEN.rgb)).toBeGreaterThan(20);
  expect(painted(road({ section: ['drive', 'drive'] }), RED.rgb)).toBe(8);
  expect(painted(road({ section: ['drive', 'drive'], ways: 'one' }), RED.rgb)).toBe(0);
  expect(painted(road({ section: ['drive back', 'drive back'] }), RED.rgb)).toBe(0);
  // A line named between two lanes is painted in place of the one they call for; one named at an edge runs along it.
  expect(painted(road({ section: ['drive', 'white dashed', 'drive'] }), RED.rgb)).toBe(0);
  expect(painted(road({ section: ['drive', 'none', 'drive'], symbols: 0 }), GREEN.rgb)).toBe(0);
  expect(painted(road({ section: ['drive', 'yellow solid-dashed', 'drive'] }), RED.rgb)).toBe(4 + 4 * 5);
  expect(painted(road({ section: ['white solid', 'drive', 'none', 'drive', 'white solid'] }), GREEN.rgb)).toBe(8);
  expect(painted(road({ section: [{ type: 'drive' }, { line: 'double', color: 'blue' }, { type: 'drive', way: 'forward', width: 4 }] }), RED.rgb)).toBe(0);
  expect(roadWidth({ section: [{ type: 'drive' }, { type: 'drive', way: 'forward', width: 4 }] }, '/geo/r')).toBeCloseTo(7.3, 9);
  // A turning lane has a solid and a dashed yellow line each side, the dashes on its own side.
  const turn = road({ kind: 'turn-lane', symbols: 0 }), dashedAt = new Set<number>();
  for (let i = 0; i < turn.positions.length; i += 12) {
    const yellow = turn.colors[i] === 1 && turn.colors[i + 1] === 0, long = Math.abs(turn.positions[i + 3] - turn.positions[i]) > 30;
    if (yellow && !long) dashedAt.add(+((turn.positions[i + 2] + turn.positions[i + 8]) / 2).toFixed(2));
  }
  expect([...dashedAt].sort()).toEqual([-1.53, 1.53]);
  // Bike lanes and bus lanes: painted all over where asked, with a low curb or posts beside them.
  expect(painted(road({ kind: 'green-lanes', symbols: 0 }), BLUE.rgb)).toBe(8);
  expect(painted(road({ kind: 'bike-lanes', symbols: 0 }), BLUE.rgb)).toBe(0);
  expect(painted(road({ kind: 'transit', symbols: 0 }), BLUE.rgb)).toBe(8);
  expect(Math.max(...ys(road({ kind: 'green-lanes' })))).toBeCloseTo(0.85, 9);
  expect(Math.max(...ys(road({ kind: 'protected' })))).toBeCloseTo(0.14, 9);
  expect(Math.max(...ys(road({ kind: 'boulevard' })))).toBeCloseTo(0.144, 9);
  expect(Math.max(...ys(road({ kind: 'bike-lanes' })))).toBeLessThan(0.02);
  // Bicycles are painted along a bike lane every so far; none with symbols 0.
  expect(quads(road({ kind: 'bike-lanes' }))).toBeGreaterThan(quads(road({ kind: 'bike-lanes', symbols: 0 })) + 100);
  expect(quads(road({ kind: 'bike-lanes', length: 100, symbols: 15 }))).toBeGreaterThan(quads(road({ kind: 'bike-lanes', length: 100 })) + 200);
  // A width set as well is made up by the lanes of traffic.
  expect(span(road({ kind: 'bike-lanes', width: 16 }), 2)).toEqual([-8, 8]);
  expect(refused('add /geo/r road\nset kind bike-lanes\nset width 10')).toContain('width must leave each lane of traffic 2 wide: the other lanes of the section take 8');
  // Stop lines lie across the lanes that come to that end: with traffic on the right, the left half of the start.
  const stopped = road({ kind: 'four-lane', stops: 'start', lineColor: '#010203' }), plain = road({ kind: 'four-lane', lineColor: '#010203' });
  expect(span(plain, 0)).toEqual(span(stopped, 0));
  expect(stopped.positions.slice(-12).filter((_, i) => i % 3 === 0).sort((a, b) => a - b)).toEqual([-19.2, -19.2, -18.8, -18.8]);
  const bar = stopped.positions.slice(-12).filter((_, i) => i % 3 === 2);
  expect([Math.min(...bar), Math.max(...bar)].map(z => +z.toFixed(2))).toEqual([-6.35, -0.25]);
  const kept = road({ kind: 'four-lane', stops: 'start', traffic: 'left' }).positions.slice(-12).filter((_, i) => i % 3 === 2);
  expect(Math.min(...kept)).toBeCloseTo(0.25, 9);
  // A crossing of each kind: bars, bars between two lines, or the two lines alone.
  expect(['zebra', 'ladder', 'lines'].map(crossing => painted(road({ crosswalks: 'end', crossing, crossingColor: '#00ffff' }), [0, 1, 1]) / 4)).toEqual([12, 14, 2]);
  expect(refused('add /geo/r road\nset kind motorway')).toContain('kind must be one of two-way, one-way, four-lane');
  expect(refused('add /geo/r road\nset section ["tram"]')).toContain('section 1: must start with a lane (drive, parking, bike, bus, turn, buffer, median, shoulder) or the paint of a line');
  expect(refused('add /geo/r road\nset section ["drive", "bike purple"]')).toContain('section 2: "purple" is not a width from 0.2 to 30, a direction (forward, back, both) or a kind of bike lane (painted, green)');
  expect(refused('add /geo/r road\nset section ["drive", "yellow wavy", "drive"]')).toContain('section 2: "wavy" is not a kind of line');
  expect(refused('add /geo/r road\nset section ["drive", "yellow", "white", "drive"]')).toContain('section 3: two lines side by side');
  expect(refused('add /geo/r road\nset section ["yellow double"]')).toContain('section must have a lane in it');
  expect(refused('add /geo/r road\nset section {"a": 1}')).toContain('section must be a list of up to 40 lanes');
  expect(Object.keys(laneTypes)).toEqual(['drive', 'parking', 'bike', 'bus', 'turn', 'buffer', 'median', 'shoulder']);
});

test('covers and wear: iron in the road and the marks of age, the same for the same seed', () => {
  const road = (props: Record<string, unknown> = {}) => make('c3d::road', { length: 100, ...props }).geometry;
  const bare = road(), iron = road({ covers: 20, drains: 25 }), old = road({ wear: 0.6 });
  expect(quads(iron)).toBeGreaterThan(quads(bare) + 300);
  expect(quads(old)).toBeGreaterThan(quads(bare) + 50);
  expect(quads(road({ wear: 1 }))).toBeGreaterThan(quads(old));
  // All of it lies flat on the road, inside its edges, and under nothing it should be over.
  for (const mesh of [iron, old]) {
    sound(mesh);
    expect(Math.max(...ys(mesh))).toBeLessThan(0.025);
    expect([span(mesh, 0), span(mesh, 2)]).toEqual([[-50, 50], [-5.5, 5.5]]);
  }
  expect(road({ wear: 0.6, covers: 20 })).toEqual(road({ wear: 0.6, covers: 20 }));
  expect(road({ wear: 0.6, seed: 2 }).positions).not.toEqual(old.positions);
  // One at a time: a manhole is round and as wide as it says; a grate has the bars it is given.
  const cover = (props: Record<string, unknown> = {}) => make('c3d::utilityCover', props).geometry, hole = cover();
  expect(Object.keys(coverKinds)).toEqual(['manhole', 'drain', 'utility', 'valve', 'vault']);
  for (let i = 0; i < hole.positions.length; i += 3) expect(Math.hypot(hole.positions[i], hole.positions[i + 2])).toBeLessThanOrEqual(0.34 + 1e-9);
  expect(span(cover({ width: 1 }), 2).map(z => +z.toFixed(6))).toEqual([-0.5, 0.5]);
  expect(quads(cover({ kind: 'drain', bars: 12 }))).toBe(quads(cover({ kind: 'drain' })) + 4);
  expect([span(cover({ kind: 'vault' }), 0), span(cover({ kind: 'vault' }), 2)]).toEqual([[-0.75, 0.75], [-0.4, 0.4]]);
  // Wear of each kind, of the size it is given, another shape for another seed.
  expect(Object.keys(patchKinds)).toEqual(['patch', 'trench', 'crack', 'pothole', 'stain']);
  for (const kind of Object.keys(patchKinds)) {
    const mesh = make('c3d::roadPatch', { kind }).geometry, { length, width } = patchKinds[kind].numbers;
    expect([kind, span(mesh, 0)[0] >= -length / 2 - 0.3, span(mesh, 0)[1] <= length / 2 + 0.3, span(mesh, 2)[0] >= -width / 2 - 0.3, span(mesh, 2)[1] <= width / 2 + 0.3]).toEqual([kind, true, true, true, true]);
    expect(make('c3d::roadPatch', { kind, seed: 3 }).geometry.positions).not.toEqual(mesh.positions);
    // Every part of it faces up.
    for (let i = 0; i < mesh.indices.length; i += 3) {
      const [a, b, c] = [0, 1, 2].map(k => mesh.positions.slice(mesh.indices[i + k] * 3, mesh.indices[i + k] * 3 + 3));
      expect((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])).toBeGreaterThanOrEqual(-1e-12);
    }
  }
});

test('a sidewalk is paved as asked, and its curb is painted where a zone lies', () => {
  const walk = (props: Record<string, unknown> = {}) => make('c3d::sidewalk', { length: 12, ...props }).geometry;
  expect(Object.keys(pavingKinds)).toEqual(['slabs', 'scored', 'plain', 'tinted', 'brick', 'herringbone', 'basket', 'flags', 'setts', 'checker']);
  const pieces = Object.fromEntries(Object.keys(pavingKinds).map(paving => [paving, quads(walk({ paving }))]));
  for (const paving of Object.keys(pavingKinds)) {
    const mesh = walk({ paving });
    sound(mesh);
    // Whatever the paving, the walk is the same size, and nothing of it is outside.
    expect([paving, span(mesh, 0), span(mesh, 2), Math.max(...ys(mesh))]).toEqual([paving, [-6, 6], [-0.45, 3], 0.15]);
  }
  expect(pieces.plain).toBeLessThan(pieces.slabs);
  expect(pieces.slabs).toBeLessThan(pieces.scored);
  expect(pieces.scored).toBeLessThan(pieces.flags);
  expect(pieces.flags).toBeLessThan(pieces.brick);
  // Bricks 0.22 by 0.11 on 12 by 2.85: about 1,400 of them, in a zigzag as many as in rows.
  expect(pieces.brick).toBeGreaterThan(1300);
  expect(pieces.brick).toBeLessThan(1600);
  expect(Math.abs(pieces.herringbone - pieces.brick)).toBeLessThan(200);
  expect(Math.abs(pieces.basket - pieces.brick)).toBeLessThan(200);
  // Larger pieces, fewer of them; and a long walk of small pieces is given larger ones.
  expect(quads(walk({ paving: 'brick', slab: 0.44 }))).toBeLessThan(pieces.brick / 3);
  expect(quads(make('c3d::sidewalk', { paving: 'setts', length: 400, width: 8 }).geometry)).toBeLessThan(pavingMost * 1.2);
  // A paving comes with its colours: brick is red, lampblack concrete dark; a colour that is set is used.
  const top = (mesh: Made) => { const at = mesh.positions.findIndex((y, i) => i % 3 === 1 && y === 0.15 && mesh.positions[i + 1] > 1); return mesh.colors.slice(at - 1, at + 2); };
  expect(top(walk({ paving: 'brick' }))[0]).toBeGreaterThan(top(walk({ paving: 'brick' }))[2] * 2);
  expect(top(walk({ paving: 'tinted' }))[1]).toBeLessThan(top(walk())[1] / 2);
  const blue = top(walk({ paving: 'brick', color: BLUE.hex }));
  expect(blue[2]).toBeGreaterThan(blue[0] + 0.5);
  // Two colours by turns.
  const checker = walk({ paving: 'checker' }), tones = new Set<number>();
  for (let i = 1; i < checker.positions.length; i += 3) if (checker.positions[i] === 0.15 && checker.positions[i + 1] > 0.5) tones.add(Math.round(checker.colors[i] * 4));
  expect(tones.size).toBe(2);
  // A zone is a length of curb in a paint: red from -4 to 2, and none of it outside.
  const red = (mesh: Made) => mesh.positions.filter((_, i) => i % 3 === 0 && mesh.colors[i] > mesh.colors[i + 2] * 5 && mesh.colors[i] > 0.3);
  const zoned = red(walk({ zones: [[-4, 2, 'red'], [3, 5, BLUE.hex]] }));
  expect([Math.min(...zoned), Math.max(...zoned)]).toEqual([-4, 2]);
  expect(red(walk())).toHaveLength(0);
  expect(painted(walk({ zones: [[3, 5, BLUE.hex]] }), BLUE.rgb)).toBeGreaterThan(8);
  expect(red(make('c3d::curb', { paint: 'red' }).geometry).length).toBeGreaterThan(8);
  expect(refused('add /geo/w sidewalk\nset zones [[2, 1, "red"]]')).toContain('zones must be a list of painted lengths of curb, each [from, to, paint]');
  expect(refused('add /geo/w sidewalk\nset zones [[1, 2, "pink"]]')).toContain('zones: paint must be a paint');
  expect(refused('add /geo/w sidewalk\nset paving cobbles')).toContain('paving must be one of slabs, scored, plain, tinted, brick');
  expect(refused('add /geo/c curb\nset paint purple')).toContain('paint must be one of none, red, yellow, white, green, blue');
});

test('a street takes any road, and its lights are places for lights of the scene', () => {
  // The sidewalks stand at the edges of whatever road it is given.
  const wide = streetOf({ kind: 'residential', road: { kind: 'boulevard' } }, '/geo/s') as { geometry: Merge };
  expect(span(wide.geometry.geometries[0] as Made, 2)).toEqual([-13.5, 13.5]);
  const own = streetOf({ kind: 'residential', road: { section: ['bike green', 'drive', 'drive', 'bike green'] } }, '/geo/s') as { geometry: Merge };
  expect(span(own.geometry.geometries[0] as Made, 2).map(z => +z.toFixed(6))).toEqual([-7.9, 7.9]);
  for (const kind of ['bikeway', 'transit']) {
    const built = streetOf({ kind, length: 90 }, '/geo/s') as { geometry: Merge; lamps: Places };
    sound(built.geometry.geometries[0] as Made);
    expect(span(built.geometry.geometries[0] as Made, 2)[1]).toBeCloseTo(roadWidth(streetKinds[kind].road!, '/geo/s') / 2 + (streetKinds[kind].walk!.width as number), 9);
    expect(built.lamps.points.length).toBeGreaterThan(5);
  }
  // Each light has the colour of its lantern; a signal's is its own colour, and fainter.
  const main = streetOf({ kind: 'main', length: 90 }, '/geo/s') as { lamps: Places };
  expect(main.lamps.points.every(light => light.color!.length === 3 && Math.max(...light.color!) <= 1 && Math.max(...light.color!) > 0.5)).toBe(true);
  expect(main.lamps.points.filter(light => light.intensity !== undefined)).toHaveLength(2 * 3 + 2);
  // In a scene, one light given the street's lamps shines at every one of them.
  const lit = build('add /geo/s street\nset kind main\nset length 90\nadd geo\nname street\nconnect /geo/s/geometry /obj/street/geometry\nadd light\nname lights\nlight point\nlight intensity 60\nconnect /geo/s/lamps /obj/lights/points');
  const lights = lit.objects.find(object => object.path === '/obj/lights') as unknown as { lightInstances: { intensity: number; color: number[] }[] };
  expect(lights.lightInstances).toHaveLength(main.lamps.points.length);
  expect(new Set(lights.lightInstances.map(light => light.intensity))).toEqual(new Set([60, 1.5]));
});

const drawn = (built: { geometry: unknown }): Instances[] => (built.geometry as { geometries: Instances[] }).geometries;
const weight = (built: { geometry: unknown }): number => drawn(built).reduce((sum, one) => sum + one.geometry.indices.length / 3, 0);

test('a junction is its ways in: a corner between two, a sidewalk across from one that ends, and a street on each', () => {
  expect(Object.keys(junctionKinds)).toEqual(['cross', 'tee', 'bend']);
  // The line beside a line keeps its distance round a corner.
  expect(aside([[0, 0], [4, 0], [4, 4]], 1)).toEqual([[0, 1], [3, 1], [3, 4]]);
  // Alone, it is the square where two streets with their sidewalks would overlap, and no more.
  const sizes: number[] = [];
  for (const kind of Object.keys(junctionKinds)) {
    const alone = junctionOf({ kind }, '/geo/j'), [middle] = drawn(alone);
    expect(drawn(alone)).toHaveLength(1);
    sound(middle.geometry);
    expect([span(middle.geometry, 0), span(middle.geometry, 2)]).toEqual([[-8.5, 8.5], [-8.5, 8.5]]);
    expect(Math.max(...ys(middle.geometry))).toBeLessThan(0.16);
    sizes.push(middle.geometry.indices.length);
  }
  // Fewer ways in, fewer rounded corners and crossings.
  expect(sizes[0]).toBeGreaterThan(sizes[1]);
  expect(sizes[1]).toBeGreaterThan(sizes[2]);
  // With a length, one street along x and one along z, each drawn on every way in of its own.
  const places = (built: { geometry: unknown }) => drawn(built).slice(0, 3).map(one => one.matrices.length / 16);
  expect(places(junctionOf({ length: 20 }, '/geo/j'))).toEqual([1, 2, 2]);
  expect(places(junctionOf({ kind: 'tee', length: 20 }, '/geo/j'))).toEqual([1, 2, 1]);
  expect(drawn(junctionOf({ arms: ['north'], length: 20 }, '/geo/j')).slice(0, 2).map(one => one.matrices.length / 16)).toEqual([1, 1]);
  // Each way in starts at the junction's edge and runs outward: an east street lies wholly beyond x = 8.5.
  const cross = junctionOf({ length: 20 }, '/geo/j'), [, east] = drawn(cross);
  const xs = [0, 16].map(from => { const [x0, x1] = span(east.geometry, 0), m = east.matrices.slice(from, from + 16); return [m[0] * x0 + m[12], m[0] * x1 + m[12]].sort((a, b) => a - b); });
  expect(xs).toEqual([[8.5, 28.5], [-28.5, -8.5]]);
  expect(cross.trees.points.every(tree => Math.max(Math.abs(tree.position[0]), Math.abs(tree.position[2])) > 8.5)).toBe(true);
  expect(cross.trees.points.length % 4).toBe(0);
  // Streets that come to a junction paint no crossings of their own: the junction does.
  expect(weight(cross)).toBeLessThan(weight(junctionOf({ length: 20, crossing: 'ladder' }, '/geo/j')));
  expect(drawn(junctionOf({ length: 20, crossing: 'none' }, '/geo/j'))[1].geometry.indices).toEqual(east.geometry.indices);

  // Stop signs: one on each way in. Signals: one on each, lit green along x and red along z, with a light at each.
  const plain = junctionOf({ street: 'main', cross: 'residential', length: 30 }, '/geo/j');
  const stops = junctionOf({ street: 'main', cross: 'residential', length: 30, control: 'stop' }, '/geo/j'), signals = junctionOf({ street: 'main', cross: 'residential', length: 30, control: 'signals' }, '/geo/j');
  expect(drawn(stops).length - drawn(plain).length).toBe(1);
  expect(drawn(stops).at(-1)!.matrices).toHaveLength(4 * 16);
  expect(drawn(signals).slice(-2).map(one => one.matrices.length / 16)).toEqual([2, 2]);
  const lights = signals.lamps.points.filter(light => !plain.lamps.points.some(other => other.position.join() === light.position.join()));
  expect(lights).toHaveLength(signals.lamps.points.length - plain.lamps.points.length);
  expect(lights.length).toBeGreaterThanOrEqual(4);
  expect(new Set(lights.map(light => (light.color![1] > light.color![0] ? 'green' : 'red')))).toEqual(new Set(['green', 'red']));
  // A stop sign stands on the corner to the right of those who arrive, facing them: from the east, the south and so on.
  const post = drawn(stops).at(-1)!.matrices;
  const stands = [0, 1, 2, 3].map(i => [Math.sign(post[i * 16 + 12]), Math.sign(post[i * 16 + 14]), +post[i * 16 + 13].toFixed(2)]);
  expect(stands).toEqual([[1, -1, 0.15], [-1, 1, 0.15], [1, 1, 0.15], [-1, -1, 0.15]]);

  // A street with no sidewalk meets one that has them: its mouth is asphalt, and the sidewalk goes on across from it.
  const mouth = junctionOf({ kind: 'tee', street: 'main', cross: 'alley' }, '/geo/j'), [ground] = drawn(mouth);
  sound(ground.geometry);
  expect(span(ground.geometry, 2)).toEqual([-11.5, 11.5]);
  expect(span(ground.geometry, 0)[1]).toBeCloseTo(roadWidth(streetKinds.alley.road!, '/geo/j') / 2, 9);
  expect(Math.max(...ys(ground.geometry))).toBeGreaterThan(0.14);
  sound(drawn(junctionOf({ street: 'alley', cross: 'main', length: 12, control: 'signals' }, '/geo/j'))[0].geometry);
  for (const street of Object.keys(streetKinds)) for (const other of ['residential', 'alley']) expect(weight(junctionOf({ street, cross: other, length: 12, control: 'stop' }, '/geo/j'))).toBeGreaterThan(200);

  // From far off, only the ground and what stands tall.
  const far = junctionOf({ street: 'main', length: 30, far: 80 }, '/geo/j').geometry as { kind: string; levels: { distance: number; geometry: { geometries: Instances[] } }[] };
  expect([far.kind, far.levels.map(level => level.distance)]).toEqual(['lod', [0, 80]]);
  expect(far.levels[1].geometry.geometries.length).toBeLessThan(far.levels[0].geometry.geometries.length);

  expect(() => junctionOf({ arms: ['east', 'east'] }, '/geo/j')).toThrow();
  expect(refused('add /geo/j junction\nset arms ["up"]')).toBe(`/geo/j: arms must be a list of ways in, each once: ${armNames.join(', ')}`);
  expect(refused('add /geo/j junction\nset length 1')).toBe('/geo/j: length must be 0, or 2 or more');
  expect(refused('add /geo/j junction\nset street lane')).toBe(`/geo/j: street must be a kind of street: ${Object.keys(streetKinds).join(', ')}`);
  expect(refused('add /geo/j junction\nset control lights')).toBe('/geo/j: control must be one of none, stop, signals');
  expect(refused('add /geo/j junction\nset signalSide middle')).toBe('/geo/j: signalSide must be one of far, near');
});

test('a grid is blocks of streets: a few things made, drawn at every block, with lots that face their streets', () => {
  const small = gridOf({ cars: 0, traffic: 0, people: 0 }, '/geo/g'), large = gridOf({ columns: 6, rows: 6, cars: 0, traffic: 0, people: 0 }, '/geo/g');
  // Open at its edges, every junction is the same crossroads: one mesh, at every place two streets meet.
  expect(drawn(small)[1].matrices).toHaveLength(9 * 16);
  expect(drawn(large)[1].matrices).toHaveLength(49 * 16);
  // A larger grid is made as little as a small one. It is only drawn more.
  expect(weight(large)).toBe(weight(small));
  expect(drawn(large).map(one => one.matrices.length / 16)).toEqual([36, 49, 98, 98, 196, 98, 98, 49, 49, 49, 49, 49, 49]);
  for (const one of drawn(small)) sound(one.geometry);
  // Closed, a street stops at the outermost junctions: bends at the corners of the grid, and tees along its sides.
  const closed = drawn(gridOf({ edges: 'closed' }, '/geo/g'));
  expect(closed.slice(1, 10).map(one => one.matrices.length / 16)).toEqual(Array(9).fill(1));
  expect(closed[10].matrices).toHaveLength(12 * 16);
  // The blocks, and the lots round the edge of each: every lot faces away from the middle of its block, to its street.
  expect(small.blocks.points.map(block => block.position)).toEqual([[-50, 0.15, -30], [-50, 0.15, 30], [50, 0.15, -30], [50, 0.15, 30]]);
  const blockOf = (lot: Places['points'][number]) => small.blocks.points.reduce((near, each) => (Math.hypot(each.position[0] - lot.position[0], each.position[2] - lot.position[2]) < Math.hypot(near.position[0] - lot.position[0], near.position[2] - lot.position[2]) ? each : near));
  // A block is 83 by 43 inside its sidewalks. Lots 20 deep at its two ends face the cross streets; between them five face each street along x.
  expect(small.lots.points).toHaveLength(4 * 2 * (5 + 5));
  const ground = (lot: Places['points'][number]) => {
    const [width, deep] = lot.lot!, [sx, , sz] = lot.side!, half = sz ? [width / 2, deep / 2] : [deep / 2, width / 2];
    expect(Math.abs(sx) + Math.abs(sz)).toBe(1);
    return [lot.position[0] - half[0], lot.position[2] - half[1], lot.position[0] + half[0], lot.position[2] + half[1]];
  };
  for (const lot of small.lots.points) {
    const block = blockOf(lot), [x0, z0, x1, z1] = ground(lot), from = [lot.position[0] - block.position[0], lot.position[2] - block.position[2]];
    // Its front is on the edge of its block, at the back of the sidewalk, and it lies within the block.
    expect(lot.side![0] ? lot.side![0] * (from[0] + lot.side![0] * 10) : lot.side![2] * (from[1] + lot.side![2] * 10)).toBeCloseTo(lot.side![0] ? 41.5 : 21.5, 9);
    expect([x0 - block.position[0], x1 - block.position[0]].every(x => Math.abs(x) <= 41.5 + 1e-9) && [z0 - block.position[2], z1 - block.position[2]].every(z => Math.abs(z) <= 21.5 + 1e-9)).toBe(true);
    expect(lot.lot).toEqual([8.6, 20]);
  }
  // No two lots share ground.
  const first = small.lots.points.filter(lot => blockOf(lot) === small.blocks.points[0]).map(ground);
  for (const a of first) for (const b of first) if (a !== b) expect(Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 1e-9 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 1e-9).toBe(false);
  // `fronts along`: only the streets along x have lots, the whole length of the block.
  const along = gridOf({ fronts: 'along' }, '/geo/g');
  expect(along.lots.points).toHaveLength(4 * 2 * 10);
  expect(along.lots.points.every(lot => lot.side![0] === 0 && lot.lot![0] === 8.3 && lot.lot![1] === 20)).toBe(true);
  const wide = gridOf({ lot: 20, lotDepth: 500, fronts: 'along' }, '/geo/g');
  expect(wide.lots.points).toHaveLength(4 * 2 * 4);
  expect(new Set(wide.lots.points.map(lot => +Math.abs(lot.position[2]).toFixed(6)))).toEqual(new Set([30 - 21.5 / 2, 30 + 21.5 / 2]));
  // A block too short for lots at its ends and one between has none at its ends.
  expect(gridOf({ width: 70, lot: 20 }, '/geo/g').lots.points.every(lot => lot.side![0] === 0)).toBe(true);
  expect(drawn(gridOf({ ground: 'none', cars: 0, traffic: 0, people: 0 }, '/geo/g'))).toHaveLength(drawn(small).length - 1);

  // In a scene: a building stood on every lot, turned to face its street, and a light at every lamp.
  const scene = build(`add /geo/town streetGrid
set street main
set cross residential
set control signals
add geo
name town
connect /geo/town/geometry /obj/town/geometry
add /geo/shed bench
add /geo/sheds copy
set orient horizontal
connect /geo/town/lots /geo/sheds/points
connect /geo/shed/geometry /geo/sheds/geometry
add geo
name sheds
connect /geo/sheds/geometry /obj/sheds/geometry
add /geo/houses buildingRow
set detail "mass"
connect /geo/town/lots /geo/houses/points
add geo
name houses
connect /geo/houses/geometry /obj/houses/geometry
add light
name lights
light point
light intensity 60
connect /geo/town/lamps /obj/lights/points`);
  expect(scene.objects.map(object => object.path)).toEqual(expect.arrayContaining(['/obj/town', '/obj/sheds', '/obj/houses', '/obj/lights']));
  const town = gridOf({ street: 'main', cross: 'residential', control: 'signals' }, '/geo/town');
  expect((scene.objects.find(object => object.path === '/obj/lights') as unknown as { lightInstances: unknown[] }).lightInstances).toHaveLength(town.lamps.points.length);
  expect(refused('add /geo/g streetGrid\nset width 20')).toBe('/geo/g: width must be at least 21 and depth at least 21: room for the junctions and a street between them');
  expect(refused('add /geo/g streetGrid\nset columns 30\nset rows 30')).toBe('/geo/g: columns and rows must make no more than 400 junctions');
});

test('a tube is round, as thick as it says, and closed', () => {
  const { Mesh } = jest.requireActual('@constructive-3d/buildings') as typeof import('@constructive-3d/buildings');
  const mesh = new Mesh(), path = arc([0, 1, 0], [1, 0, 0], [0, 1, 0], 0.5, 180, 0, 12);
  tube(mesh, path, 0.03, [1, 1, 1], 8);
  expect(mesh.positions).toHaveLength((13 * 8 + 2 * 8) * 3);
  // Every corner of the bar is its radius from the line it follows, and faces away from it.
  for (let i = 0; i < 13 * 8; i++) {
    const at = path[Math.floor(i / 8)], p = mesh.positions.slice(i * 3, i * 3 + 3), n = mesh.normals.slice(i * 3, i * 3 + 3);
    expect(Math.hypot(p[0] - at[0], p[1] - at[1], p[2] - at[2])).toBeCloseTo(0.03, 9);
    expect((p[0] - at[0]) * n[0] + (p[1] - at[1]) * n[1] + (p[2] - at[2]) * n[2]).toBeCloseTo(0.03, 9);
  }
  expect(path[0].map(v => +v.toFixed(9))).toEqual([-0.5, 1, 0]);
  expect(path[12].map(v => +v.toFixed(9))).toEqual([0.5, 1, 0]);
});

describe('the catalogue', () => {
  const docs = resolve(__dirname, '../../../docs/streets'), catalog = streetCatalog();
  const pictures = [...catalog.streets.map(street => street.picture), catalog.night, ...catalog.networks.flatMap(one => one.pictures), ...catalog.parts.flatMap(one => one.pictures)];

  test('the page is what the package writes, and every picture it shows is there', () => {
    // Out of step? `node scripts/catalog.mts` writes it again.
    const page = readFileSync(resolve(docs, 'README.md'), 'utf8');
    expect(page).toBe(streetCatalogMarkdown(catalog));
    const shown = [...page.matchAll(/\]\(([^)]+)\)/g)].map(match => match[1]).filter(link => link.startsWith(pictureBase));
    expect(shown.sort()).toEqual(pictures.map(picture => `${pictureBase}/${picture.name}.jpg`).sort());
    expect(missingPictures(shown)).toEqual([]);
  });

  test('every part and every street is described: what it is, each number, each kind', () => {
    expect(catalog.parts.map(one => one.type)).toEqual(streetParts.map(one => one.type));
    for (const one of catalog.parts) {
      expect(one.about.length).toBeGreaterThan(15);
      expect(one.numbers.filter(number => !number.note).map(number => one.type + '.' + number.name)).toEqual([]);
      // A kind is its numbers, every one of them; a kind of road is its lanes, and the road's numbers are the road's own.
      const own = one.numbers.some(number => number.value !== undefined);
      for (const kind of one.kinds) expect([kind.name, kind.about.length > 20, own || Object.keys(kind.numbers)]).toEqual([kind.name, true, own || one.numbers.map(number => number.name)]);
      for (const table of one.tables) expect(table.rows.filter(each => each.about.length < 20).map(each => each.name)).toEqual([]);
      expect(one.pictures[0]).toBe(one.picture);
      expect(one.colors.length).toBeGreaterThan(0);
    }
    expect(catalog.networks.map(one => one.type)).toEqual(['c3d::junction', 'c3d::streetGrid']);
    for (const one of catalog.networks) {
      expect(one.settings.filter(setting => !setting.note || setting.note.length < 12).map(setting => setting.name)).toEqual([]);
      expect(one.weight.made).toBeLessThan(one.weight.drawn);
      expect(streetNodeTypes().find(type => type.type === one.type)!.props!.map(prop => prop.name).sort()).toEqual(one.settings.map(setting => setting.name).sort());
    }
    expect(catalog.networks[0].kinds.map(kind => kind.name)).toEqual(Object.keys(junctionKinds));
    expect(catalog.streets.map(street => street.name)).toEqual(Object.keys(streetKinds));
    for (const street of catalog.streets) {
      expect(street.about.length).toBeGreaterThan(60);
      // What is made is less than what is drawn: that is what drawing a part at many places saves.
      expect(street.weight.made).toBeLessThan(street.weight.drawn);
      expect(street.weight.things).toBeGreaterThan(5);
    }
  });

  test('every picture is a scene that builds, and so is every scene written out on the page and in the README', () => {
    expect(new Set(pictures.map(picture => picture.name)).size).toBe(pictures.length);
    for (const picture of pictures) {
      expect(build(picture.scene).objects.length).toBeGreaterThan(picture.labels.length);
      expect(picture.size[0]).toBe(1200);
    }
    const page = readFileSync(resolve(docs, 'README.md'), 'utf8'), readme = readFileSync(resolve(__dirname, '../README.md'), 'utf8');
    const indented = [...page.matchAll(/(?:^ {4}\S.*\n)+/gm)].map(match => match[0].replace(/^ {4}/gm, ''));
    const fenced = [...readme.matchAll(/^```\n([\s\S]*?)^```/gm)].map(match => match[1]);
    const scenes = [...indented, ...fenced].filter(text => text.startsWith('add /'));
    expect(scenes.length).toBeGreaterThanOrEqual(8);
    for (const text of scenes) expect([text, build(text).contexts.geo.length > 0]).toEqual([text, true]);
  });
});

test('a street gives the light of every lamp and signal where its housing stands, turned as the housing is turned', () => {
  type Fit = { position: number[]; color: number[]; kind: string; aim?: number[]; cone?: number; penumbra?: number; intensity: number; range: number; shadow: number; dusk?: number };
  type Part = { geometry: Made; lantern: Made; points: Places; fittings: Places };
  const part = (type: string, props: Record<string, unknown>) => streetParts.find(one => one.type === type)!.make(props, '/geo/p') as unknown as Part;
  // A signal's own light: at the middle of the lens that is lit, in its colour, thrown the way the lens faces. It is not a lamp that comes on at dusk.
  for (const lit of ['red', 'amber', 'green']) {
    const signal = part('c3d::trafficSignal', { kind: 'mast', lit }), fits = signal.fittings.points as unknown as Fit[];
    expect(fits).toHaveLength(signal.points.points.length);
    expect(fits).toHaveLength(3);
    fits.forEach((fit, index) => {
      const place = signal.points.points[index];
      expect([fit.position, fit.color]).toEqual([place.position, place.color]);
      expect(fit).toMatchObject({ kind: 'spot', aim: [1, -0.12, 0], cone: SIGNAL_CONE, penumbra: 1, intensity: SIGNAL_GLOW, range: SIGNAL_REACH, shadow: 0 });
      // About a tenth of a lamp's pool, and thrown ahead in a narrower cone than a lamp's: it does not paint what is beside it.
      expect(SIGNAL_GLOW).toBeGreaterThan(LAMP_POOL / 16);
      expect(SIGNAL_GLOW).toBeLessThan(LAMP_POOL / 6);
      expect(SIGNAL_CONE).toBeLessThan(LAMP_CONE / 2 + 1);
      expect(fit.dusk).toBeUndefined();
      // Its colour is the lens's: the strongest part of it red for red, green for green.
      expect(fit.color.indexOf(Math.max(...fit.color))).toBe(lit === 'green' ? 1 : 0);
      // And purer than the lens's paint, as light through a filter is: green light is green, with a tenth as much red in it.
      if (lit === 'green') expect(fit.color[0] / fit.color[1]).toBeLessThan(0.11);
      if (lit === 'green') expect(fit.color[2] / fit.color[1]).toBeLessThan(0.4);
      if (lit === 'red') expect(Math.max(fit.color[1], fit.color[2]) / fit.color[0]).toBeLessThan(0.13);
      expect(SIGNAL_PURE).toBeGreaterThan(1);
    });
    // The light is on the face of the lens that is lit: within the lantern's own bounds across and up, and just in front of it.
    const [x0, x1] = span(signal.lantern, 0), [y0, y1] = span(signal.lantern, 1), [z0, z1] = span(signal.lantern, 2);
    for (const fit of fits) {
      // Exactly at the middle of its own lens, up and across: the corners of the lens that are round it are as far
      // to one side of the light as to the other. (A light that sat off its lens, or moved, would fail here.)
      const lens: number[][] = [];
      for (let i = 0; i < signal.lantern.positions.length; i += 3) {
        const corner = signal.lantern.positions.slice(i, i + 3);
        if (Math.hypot(corner[1] - fit.position[1], corner[2] - fit.position[2]) < 0.2) lens.push(corner);
      }
      expect(lens.length).toBeGreaterThanOrEqual(14);
      for (const axis of [1, 2]) {
        const parts = lens.map(corner => corner[axis]);
        expect((Math.min(...parts) + Math.max(...parts)) / 2).toBeCloseTo(fit.position[axis], 9);
        expect(Math.max(...parts) - Math.min(...parts)).toBeGreaterThan(0.2);
      }
      expect(fit.position[0]).toBeGreaterThan(x1 - 0.05);
      expect(fit.position[0]).toBeLessThan(x1 + 0.1);
      expect(fit.position[1]).toBeGreaterThanOrEqual(y0);
      expect(fit.position[1]).toBeLessThanOrEqual(y1);
      expect(fit.position[2]).toBeGreaterThanOrEqual(z0 - 0.2);
      expect(fit.position[2]).toBeLessThanOrEqual(z1 + 0.2);
    }
  }
  expect(part('c3d::trafficSignal', { lit: 'none' }).fittings.points).toHaveLength(0);
  // At a crossing with signals: each housing is an instance of the signal at a matrix, and its light is the signal's
  // own light moved and turned by that same matrix. So a lens, its glow and its light cannot come apart.
  const crossing = junctionOf({ length: 40, control: 'signals', cars: 0, traffic: 0, people: 0 }, '/geo/j') as unknown as { lanterns: { geometries: { matrices: number[]; geometry: Made }[] }; lamps: Places; fittings: Places; signals: Places };
  // Its lamps' lights and its signals' are two things to join a light to: those that come on at dusk, and those lit all day.
  const lamps = crossing.fittings.points as unknown as Fit[], signals = crossing.signals.points as unknown as Fit[], gathered = [...lamps, ...signals];
  expect(lamps.length).toBeGreaterThan(0);
  for (const fit of lamps) expect(fit.dusk).toBe(1);
  for (const fit of signals) expect(fit.dusk).toBeUndefined();
  expect(lampsAndSignals({ points: gathered as unknown as Places['points'] })).toEqual({ fittings: crossing.fittings, signals: crossing.signals });
  expect(signals).toHaveLength(4 * 3);
  const near = (a: readonly number[], b: readonly number[]) => a.every((part, axis) => Math.abs(part - b[axis]) < 1e-6);
  let matched = 0;
  for (const lit of ['red', 'green']) {
    const signal = part('c3d::trafficSignal', { kind: 'mast', lit, arm: 0 }), own = signal.fittings.points as unknown as Fit[];
    for (const drawn of crossing.lanterns.geometries) {
      // The lanterns of signals lit this colour: the instances whose mesh has that many lit lenses of that colour.
      const colors = drawn.geometry.colors, strong = colors[0] > colors[1] ? 'red' : 'green';
      if (drawn.geometry.positions.length !== signal.lantern.positions.length || strong !== lit) continue;
      for (let at = 0; at < drawn.matrices.length; at += 16) {
        const m = drawn.matrices.slice(at, at + 16);
        for (const fit of own) {
          const way = [m[0] * fit.aim![0] + m[8] * fit.aim![2], fit.aim![1], m[2] * fit.aim![0] + m[10] * fit.aim![2]];
          // (The arm of a signal at a crossing is as long as the road is wide, so its lights are along the arm from where the part alone has them: the same height, the same way.)
          const found = signals.filter(one => near(one.aim!, way) && Math.abs(one.position[1] - (fit.position[1] + m[13])) < 1e-6 && near(one.color, fit.color));
          expect(found.length).toBeGreaterThan(0);
          matched++;
        }
      }
    }
  }
  expect(matched).toBe(12);
  // Every signal's light is where one of the crossing's `lamps` places is, and every lamp's two lights likewise.
  for (const fit of gathered) expect(crossing.lamps.points.some(place => near(place.position, fit.position))).toBe(true);
  expect(lamps.length).toBe(crossing.lamps.points.filter(place => (place as { dusk?: number }).dusk === 1).length * 2);
  // Along the street the signals show green and aim back along it at those who arrive; across it, red.
  for (const fit of signals) {
    const along = Math.abs(fit.aim![0]) > 0.9, green = fit.color[1] > fit.color[0];
    expect(Math.hypot(fit.aim![0], fit.aim![2])).toBeCloseTo(1, 6);
    expect(along).toBe(green);
    // Its light is thrown away from the middle of the crossing, toward the way in that it faces.
    expect(along ? Math.sign(fit.aim![0]) : Math.sign(fit.aim![2])).not.toBe(0);
  }
  // Each signal stands across the crossing from the way in it shines at, where one who waits at the line looks: its
  // light is on the far side of the middle from where it is thrown. With `signalSide near` it is at their own corner.
  const sides = (props: Record<string, unknown>): number[] => ((junctionOf({ length: 40, control: 'signals', cars: 0, traffic: 0, people: 0, ...props }, '/geo/j') as unknown as { signals: Places }).signals.points as unknown as Fit[])
    .map(fit => Math.sign(fit.position[0] * fit.aim![0] + fit.position[2] * fit.aim![2]));
  expect(new Set(sides({}))).toEqual(new Set([-1]));
  expect(sides({ signalSide: 'far' })).toEqual(sides({}));
  expect(new Set(sides({ signalSide: 'near' }))).toEqual(new Set([1]));
  expect(sides({})).toHaveLength(sides({ signalSide: 'near' }).length);
  // Where three streets meet, the two that carry on have theirs across from them, and the one that ends has its own corner.
  {
    const tee = (junctionOf({ arms: ['east', 'west', 'south'], length: 40, control: 'signals', cars: 0, traffic: 0, people: 0 }, '/geo/j') as unknown as { signals: Places }).signals.points as unknown as Fit[];
    for (const fit of tee) expect(Math.sign(fit.position[0] * fit.aim![0] + fit.position[2] * fit.aim![2])).toBe(Math.abs(fit.aim![0]) > 0.9 ? -1 : 1);
    expect(new Set(tee.map(fit => (Math.abs(fit.aim![0]) > 0.9 ? 'along' : 'stem')))).toEqual(new Set(['along', 'stem']));
  }
  // A street and a grid give them too.
  const main = streetOf({ kind: 'main', length: 80 }, '/geo/s') as unknown as { fittings: Places; signals: Places };
  expect(main.fittings.points.length).toBeGreaterThan(0);
  // (A main street has signals at the crossings at its ends, and they are not among its lamps.)
  for (const fit of main.signals.points as unknown as Fit[]) expect(fit.dusk).toBeUndefined();
  for (const fit of main.fittings.points as unknown as Fit[]) expect(fit.dusk).toBe(1);
  const grid = gridOf({ columns: 2, rows: 2, control: 'signals', cars: 0, traffic: 0, people: 0 }, '/geo/g') as unknown as { fittings: Places; signals: Places };
  expect(grid.fittings.points.length).toBeGreaterThan(0);
  expect(grid.signals.points.length).toBeGreaterThan(0);
});

test('signals go round by the clock: each street its green, its amber and its red, and never both streets at once', () => {
  // A round of a minute: 24 seconds green, 4 amber, and red until the street across has had the same; the last 2 of each half every way is red.
  expect([SIGNAL_AMBER, SIGNAL_CLEAR, SIGNAL_ROUND]).toEqual([4, 2, 24]);
  expect([0, 23.9, 24, 27.9, 28, 30, 59.9, 60, 84].map(time => signalAt(time, 60))).toEqual(['green', 'green', 'amber', 'amber', 'red', 'red', 'red', 'green', 'amber']);
  expect([0, 29.9, 30, 53.9, 54, 57.9, 58, 60].map(time => signalAt(time, 60, 1))).toEqual(['red', 'red', 'green', 'green', 'amber', 'amber', 'red', 'red']);
  for (let time = -130; time < 250; time += 0.25) {
    const [along, across] = [signalAt(time, 60, 0), signalAt(time, 60, 1)];
    expect(along === 'red' || across === 'red').toBe(true);
    // Two that face each other say the same phase, and a phase two on is the same again.
    expect(signalAt(time, 60, 2)).toBe(along);
    expect(signalAt(time, 60, 3)).toBe(across);
    expect(signalAt(time + 60, 60, 1)).toBe(across);
  }
  // A signal with a `cycle` is lit by its `time` and its `phase`: it is the signal that is told that light.
  type Signal = { geometry: Made; lantern: Made; points: Places; fittings: Places };
  for (const [time, phase, lit] of [[0, 0, 'green'], [25, 0, 'amber'], [29, 0, 'red'], [29, 1, 'red'], [31, 1, 'green'], [55, 1, 'amber'], [0, 1, 'red']] as const) {
    for (const kind of ['post', 'mast']) expect(make<Signal>('c3d::trafficSignal', { kind, cycle: 60, time, phase })).toEqual(make<Signal>('c3d::trafficSignal', { kind, lit }));
  }
  // An expression may drive its `time`, as the clock of a scene does.
  expect(value(compileScene({ path: '/s/s.c3d', text: 'add /geo/g trafficSignal\nset cycle 60\nexpr /geo/g/time "$T"\n' }, { contexts }))).toBeDefined();
  // With no `cycle` it stays as it is told, whatever the time.
  expect(make<Signal>('c3d::trafficSignal', { lit: 'amber', time: 500, phase: 1 })).toEqual(make<Signal>('c3d::trafficSignal', { lit: 'amber' }));
  expect(() => make('c3d::trafficSignal', { cycle: 10 })).toThrow('cycle must be 0, or 24 or more');
  // At a crossing: with no `cycle`, green along x and red along z, as ever. With one, the same at the start of the
  // round, the other way half a round on, amber between, and for two seconds every way red.
  type Fit = { position: number[]; color: number[]; aim: number[] };
  const lights = (props: Record<string, unknown>) => (junctionOf({ length: 40, control: 'signals', cars: 0, traffic: 0, people: 0, ...props }, '/geo/j') as unknown as { signals: Places }).signals.points as unknown as Fit[];
  const said = (fit: Fit) => (fit.color[1] > fit.color[0] ? 'green' : fit.color[1] > fit.color[0] * 0.3 ? 'amber' : 'red');
  const count = (fits: Fit[]) => ['green', 'amber', 'red'].map(lit => [fits.filter(fit => Math.abs(fit.aim[0]) > 0.5 && said(fit) === lit).length, fits.filter(fit => Math.abs(fit.aim[2]) > 0.5 && said(fit) === lit).length]);
  // (Each of the four ways in has a mast with three sets of lights: six face along x and six along z.)
  expect(count(lights({}))).toEqual([[6, 0], [0, 0], [0, 6]]);
  expect(lights({ cycle: 60 })).toEqual(lights({}));
  expect(count(lights({ cycle: 60, time: 12 }))).toEqual([[6, 0], [0, 0], [0, 6]]);
  expect(count(lights({ cycle: 60, time: 25 }))).toEqual([[0, 0], [6, 0], [0, 6]]);
  expect(count(lights({ cycle: 60, time: 29 }))).toEqual([[0, 0], [0, 0], [6, 6]]);
  expect(count(lights({ cycle: 60, time: 31 }))).toEqual([[0, 6], [0, 0], [6, 0]]);
  expect(count(lights({ cycle: 60, time: 56 }))).toEqual([[0, 0], [0, 6], [6, 0]]);
  expect(count(lights({ cycle: 60, time: 60 }))).toEqual(count(lights({})));
  // Every light is still at the middle of its own lens, whichever is lit: the lights of a round are those of the signal told that light.
  expect(lights({ cycle: 60, time: 31 }).map(fit => fit.position).sort()).not.toEqual(lights({}).map(fit => fit.position).sort());
  expect(() => junctionOf({ control: 'signals', cycle: 5 }, '/geo/j')).toThrow('/geo/j: cycle must be 0, or 24 or more');
  // In a grid each crossing is half a round after the next one along: where one has green along x, its neighbours have red.
  const grid = (gridOf({ columns: 1, rows: 1, width: 100, depth: 80, control: 'signals', cycle: 60, time: 5, cars: 0, traffic: 0, people: 0 }, '/geo/g') as unknown as { signals: Places }).signals.points as unknown as Fit[];
  const corner = (x: number, z: number) => count(grid.filter(fit => Math.sign(fit.position[0]) === x && Math.sign(fit.position[2]) === z));
  expect(corner(-1, -1)[0][0]).toBeGreaterThan(0);
  expect(corner(-1, -1)[2][1]).toBeGreaterThan(0);
  expect(corner(1, -1)[0]).toEqual([0, corner(1, -1)[0][1]]);
  expect(corner(1, -1)[0][1]).toBeGreaterThan(0);
  expect(corner(1, 1)).toEqual(corner(-1, -1));
  expect(corner(-1, 1)).toEqual(corner(1, -1));
});

test('what drives goes by the signals: it waits at red, moves off on green, and is never in a crossing on the other street\'s green', () => {
  // How one moves off and comes to a stand: from rest, to rest, never backward, never faster than it may.
  expect(trafficGone(-3, 136, 11, 24)).toBe(0);
  expect(trafficGone(0, 136, 11, 24)).toBe(0);
  expect(trafficGone(24, 136, 11, 24)).toBe(136);
  expect(trafficGone(400, 136, 11, 24)).toBe(136);
  expect(trafficGone(1, 136, 11, 24)).toBeCloseTo(TRAFFIC_PULL / 2, 9);
  for (const [pitch, speed, within] of [[136, 11, 24], [136, 7, 20], [60, 11, 12], [400, 9, 28], [30, 11, 10]]) {
    let before = 0;
    for (let since = 0; since <= within + 1; since += 0.05) {
      const gone = trafficGone(since, pitch, speed, within);
      expect(gone).toBeGreaterThanOrEqual(before - 1e-9);
      // (It goes faster than it would only where it has to, to be there in time.)
      expect(gone - before).toBeLessThanOrEqual(Math.max(speed, pitch / within * 1.6) * 0.05 + 1e-6);
      before = gone;
    }
    expect(trafficGone(within, pitch, speed, within)).toBeCloseTo(pitch, 6);
  }
  expect(TRAFFIC_BRAKE).toBeGreaterThan(TRAFFIC_PULL);
  // One crossing of two streets, each with a lane each way, as busy as can be.
  const lanes = [{ type: 'drive', kind: '', way: 1, z0: 0, z1: 3.2 }, { type: 'drive', kind: '', way: -1, z0: -3.2, z1: 0 }];
  const reach = 8, long = 60, cycle = 60, arms = ['east', 'west', 'south', 'north'] as const;
  type Car = { name: string; at: number; beside: number; way: number };
  const driving = (nodes: { at: [number, number]; arms: readonly typeof arms[number][]; turn?: number }[], lies: boolean, time: number, busy = 1): Car[] => {
    const cars: Car[] = [];
    for (const [name, matrices] of signalTraffic({ nodes, lies, reach, long, lanes, busy, drives: (_lane, pick) => 'car' + pick.toFixed(9), time, cycle, seed: 3 })) {
      for (let i = 0; i < matrices.length; i += 16) cars.push({ name, at: matrices[i + (lies ? 12 : 14)], beside: matrices[i + (lies ? 14 : 12)], way: lies ? matrices[i] : matrices[i + 2] });
    }
    return cars;
  };
  const one = [{ at: [0, 0] as [number, number], arms }];
  // As the green begins those who waited are in a row behind the line, on their own side of the road, facing the crossing.
  const waiting = driving(one, true, 0.5), east = waiting.filter(car => car.way > 0).sort((a, b) => b.at - a.at), west = waiting.filter(car => car.way < 0);
  expect(east.length).toBeGreaterThanOrEqual(3);
  expect(west).toHaveLength(east.length);
  expect(east[0].at).toBeCloseTo(-(reach + 1.4 + 2.4), 9);
  east.forEach((car, slot) => { expect(car.at).toBeCloseTo(east[0].at - slot * 6.6, 9); expect(car.beside).toBeCloseTo(1.6, 9); });
  west.forEach(car => { expect(car.at).toBeGreaterThan(reach); expect(car.beside).toBeCloseTo(-1.6, 9); });
  // The street across has none yet: its own come up to their red light while this one's drive off.
  expect(driving(one, false, 0.5)).toHaveLength(0);
  const across = driving(one, false, 29);
  expect(across).toHaveLength(waiting.length);
  // (Going south a car keeps to the west side, and waits north of the crossing.)
  for (const car of across) expect(Math.sign(car.at)).toBe(-car.way);
  for (const car of across.filter(car => car.way > 0)) expect(car.beside).toBeCloseTo(-1.6, 9);
  // Through three rounds, a quarter of a second at a time.
  const inside = (cars: Car[]) => cars.filter(car => Math.abs(car.at) < reach + 2.4).length;
  let moved = 0, most = 0;
  for (let time = 0; time < 180; time += 0.25) {
    for (const lies of [true, false]) {
      const now = driving(one, lies, time), next = driving(one, lies, time + 0.25), own = signalAt(time, cycle, lies ? 0 : 1), other = signalAt(time, cycle, lies ? 1 : 0);
      // Nothing is in the crossing, nor over its stop line, unless its own light is green or amber.
      if (own === 'red') expect(inside(now)).toBe(0);
      if (other !== 'red') expect(inside(now)).toBe(0);
      most = Math.max(most, inside(now));
      // Nothing waits on a green light that it could go through: by the end of the green the row has gone.
      // Nothing jumps and nothing backs: each is where it was, or further on by no more than it can drive.
      for (const car of next) {
        const was = now.find(old => old.name === car.name && old.way === car.way && old.beside === car.beside);
        if (!was) { expect(Math.abs(car.at)).toBeGreaterThan(reach + long - 14 * 0.25 - 1e-6); continue; }
        const gone = (car.at - was.at) * car.way;
        expect(gone).toBeGreaterThanOrEqual(-1e-9);
        expect(gone).toBeLessThanOrEqual(14 * 0.25);
        moved += gone;
      }
      // And none is nearer the one ahead than their two lengths leave room for.
      for (const way of [1, -1]) {
        const row = now.filter(car => car.way === way).map(car => car.at).sort((a, b) => a - b);
        for (let i = 1; i < row.length; i++) expect(row[i] - row[i - 1]).toBeGreaterThan(4.8);
      }
    }
  }
  expect(most).toBeGreaterThan(0);
  expect(moved).toBeGreaterThan(3 * 2 * 2 * 3 * (2 * reach + long));
  // It is the same at the same time, and a quiet street has fewer.
  expect(driving(one, true, 41.5)).toEqual(driving(one, true, 41.5));
  expect(driving(one, true, 0.5, 0.4).length).toBeLessThan(waiting.length);
  expect(driving(one, true, 0.5, 0)).toHaveLength(0);
  // Along a street of three crossings, each half a round after the last: one that leaves the middle one on green
  // is at the next as that one turns green, and is the same car there. Its neighbours' rows are empty meanwhile.
  const three = [-1, 0, 1].map((i): { at: [number, number]; arms: typeof arms; turn: number } => ({ at: [i * 2 * (reach + long), 0], arms, turn: (i + 2) % 2 }));
  const pitch = 2 * (reach + long), lead = driving(three, true, 0.5).filter(car => car.way > 0 && Math.abs(car.at - (three[1].at[0] - reach - 1.4 - 2.4)) < 1e-6);
  expect(lead).toHaveLength(1);
  const later = driving(three, true, 30.5).filter(car => car.name === lead[0].name && car.way > 0);
  expect(later.map(car => car.at)).toContain(lead[0].at + pitch);
  // Where a street does not go on, what drives is not drawn beyond the crossing.
  const tee = [{ at: [0, 0] as [number, number], arms: ['east', 'west', 'south'] as const }];
  for (let time = 0; time < 120; time += 1) for (const car of driving(tee, false, time)) expect(car.at).toBeGreaterThanOrEqual(-reach);
  // A crossing with signals that go round has its traffic so, and with none that go round, as it ever had.
  const cars = (props: Record<string, unknown>) => {
    const made = junctionOf({ length: 60, street: 'main', control: 'signals', cars: 0, traffic: 1, people: 0, ...props }, '/geo/j') as unknown as { geometry: Merge };
    return made.geometry.geometries.filter((each): each is Instances => each.kind === 'instances').map(each => each.matrices.length / 16);
  };
  expect(cars({ cycle: 60, time: 3 })).not.toEqual(cars({ time: 3 }));
  expect(cars({ time: 3 })).toEqual(cars({ cycle: 0, time: 3 }));
});

test('pavement: asphalt, concrete and road paint are nodes, every number of each a setting, wired to what lays ground', () => {
  type Ground = { geometry: Made; pavement: Record<string, Record<string, number | number[]>> };
  for (const [type, material, finish] of [['c3d::asphalt', 'asphalt', 12], ['c3d::concrete', 'concrete', 13], ['c3d::roadPaint', 'paint', 14]] as const) {
    const one = part(type), kinds = Object.keys(one.kinds);
    expect(kinds.length).toBeGreaterThanOrEqual(3);
    // Every number of the material can be driven by an expression.
    const numbers = Object.keys(Object.values(one.kinds)[0].numbers!).filter(name => name !== 'length' && name !== 'width');
    expect(one.driven).toEqual(numbers);
    for (const kind of kinds) {
      const built = make<Ground>(type, { kind });
      sound(built.geometry);
      expect(built.geometry.finishes).toContain(finish);
      expect(built.geometry.detail).toBe('fine');
      expect(built.geometry.lays!.length).toBe(built.geometry.positions.length * 2);
      // What it gives is every number of the kind, and what its own mesh carries is the same.
      expect(Object.keys(built.pavement)).toEqual([material]);
      for (const name of numbers) expect(built.pavement[material][name]).toBeCloseTo(one.kinds[kind].numbers![name], 5);
      expect(built.geometry.pavement).toEqual(built.pavement);
    }
    // A number that is set is the number given; one out of range is refused by name.
    expect(make<Ground>(type, { age: 3 }).pavement[material].age).toBe(3);
    expect(() => make(type, { age: -1 })).toThrow(/age/);
  }
  // A road is laid with the asphalt and paint wired to it, or with a kind of each by name; a sidewalk and a curb with concrete.
  const old = make<Ground>('c3d::asphalt', { kind: 'old', stone: 0.012 }).pavement, faded = make<Ground>('c3d::roadPaint', { kind: 'faded' }).pavement;
  const wired = part('c3d::road').make({}, '/geo/road', { asphalt: old, paint: faded }) as { geometry: Made };
  expect(wired.geometry.pavement).toEqual({ asphalt: old.asphalt, paint: faded.paint });
  expect(wired.geometry.pavement!.asphalt!.stone).toBe(0.012);
  const named = make('c3d::road', { asphalt: 'fresh' }).geometry.pavement!;
  expect(named.asphalt!.age).toBe(make<Ground>('c3d::asphalt', { kind: 'fresh' }).pavement.asphalt.age);
  expect(() => make('c3d::road', { asphalt: 'marble' })).toThrow(/asphalt/);
  const worn = make<Ground>('c3d::concrete', { kind: 'worn' }).pavement;
  for (const type of ['c3d::sidewalk', 'c3d::curb']) {
    expect((part(type).make({}, '/geo/p', { concrete: worn }) as { geometry: Made }).geometry.pavement).toEqual({ concrete: worn.concrete });
    expect(make(type, { concrete: 'new' }).geometry.pavement!.concrete!.age).toBe(0.5);
  }
});

test('a curb is one piece from its foot round its edge to its back: a face that leans, an edge run round, a top', () => {
  const curb = make('c3d::curb', { length: 6, height: 0.15, width: 0.15, gutter: 0 }).geometry;
  sound(curb);
  const corners = curb.positions.length / 3, outline = new Map<string, { y: number; z: number; ny: number; s: number; whole: number }>();
  for (let i = 0; i < corners; i++) {
    if (curb.finishes![i] !== 13 || curb.lays![i * 6 + 5] === 0) continue;
    const [y, z] = [curb.positions[i * 3 + 1], curb.positions[i * 3 + 2]];
    outline.set(`${y.toFixed(4)} ${z.toFixed(4)}`, { y, z, ny: curb.normals[i * 3 + 1], s: curb.lays![i * 6 + 1], whole: curb.lays![i * 6 + 5] });
  }
  const round = [...outline.values()].sort((a, b) => a.s - b.s);
  // From the foot, which stands a little toward the road, up and back and across the top: each place further round the outline.
  expect(round[0].y).toBe(0);
  expect(round[0].z).toBeLessThan(0);
  expect(round.at(-1)).toMatchObject({ y: 0.15, z: 0.15 });
  expect(round.at(-1)!.s).toBeCloseTo(round[0].whole, 6);
  expect(round.length).toBeGreaterThanOrEqual(7);
  for (let i = 1; i < round.length; i++) {
    expect(round[i].y).toBeGreaterThanOrEqual(round[i - 1].y - 1e-9);
    expect(round[i].z).toBeGreaterThanOrEqual(round[i - 1].z - 1e-9);
    // And it turns from facing the road to facing up, never back.
    expect(round[i].ny).toBeGreaterThanOrEqual(round[i - 1].ny - 1e-9);
    // (How far round is how far it is along the outline.)
    expect(round[i].s - round[i - 1].s).toBeCloseTo(Math.hypot(round[i].y - round[i - 1].y, round[i].z - round[i - 1].z), 2);
  }
  expect(round[0].ny).toBeGreaterThan(0);
  expect(round[0].ny).toBeLessThan(0.2);
  expect(round.at(-1)!.ny).toBe(1);
});

test('what drives has its lights on where the street says: lit lamps to make glow, a dipped beam ahead of each car, and brake lamps for a red light', () => {
  type Instances = { kind: 'instances'; matrices: number[]; geometry: Made & { dusk?: unknown } };
  type Lit = { geometry: unknown; headlights: { kind: 'merge'; geometries: Instances[] }; tailLights: { kind: 'merge'; geometries: Instances[] }; brakeLights: { kind: 'merge'; geometries: Instances[] }; beams: Places };
  type Beam = { position: number[]; aim: number[]; pattern?: string; intensity: number; dusk?: number; chance?: number; kind: string; cone: number; shadow: number };
  const count = (lit: { geometries: Instances[] }): number => lit.geometries.reduce((sum, one) => sum + one.matrices.length / 16, 0);
  const street = (props: Record<string, unknown> = {}) => streetOf({ kind: 'main', length: 200, cars: 0.5, traffic: 1, people: 0, seed: 4, ...props }, '/geo/s') as unknown as Lit;
  expect(streetLights).toEqual(['off', 'dusk', 'on']);
  expect(() => street({ lights: 'bright' })).toThrow('/geo/s: lights must be one of off, dusk, on');
  // Unless it says, nothing is lit and the street is as it was.
  const dark = street(), off = street({ lights: 'off' }), dusk = street({ lights: 'dusk' }), on = street({ lights: 'on' });
  expect(off).toEqual(dark);
  for (const lamps of [dark.headlights, dark.tailLights, dark.brakeLights]) expect(lamps).toEqual({ kind: 'merge', geometries: [] });
  expect(dark.beams.points).toHaveLength(0);
  // With lights, every car and bus that drives has its headlamps and its tail lamps lit, and those that are parked have not.
  const driving = count(dusk.headlights);
  expect(driving).toBeGreaterThan(8);
  expect(count(dusk.tailLights)).toBe(driving);
  // A street's own traffic drives on and does not brake.
  expect(count(dusk.brakeLights)).toBe(0);
  // One dipped beam for each, ahead of the car the way it drives, aimed down at the road, and no other light.
  const beams = dusk.beams.points as unknown as Beam[];
  expect(beams).toHaveLength(driving);
  const fronts = dusk.headlights.geometries.flatMap(one => Array.from({ length: one.matrices.length / 16 }, (_, i) => ({ way: one.matrices[i * 16], x: one.matrices[i * 16 + 12], z: one.matrices[i * 16 + 14] })));
  for (const beam of beams) {
    expect(beam.pattern).toBe('dipped');
    expect(beam.kind).toBe('spot');
    expect(beam.intensity).toBe(1040);
    expect(Math.abs(beam.aim[0])).toBeGreaterThan(0.9);
    expect(beam.aim[1]).toBeLessThan(-0.2);
    expect(beam.aim[2]).toBeCloseTo(0, 9);
    expect(beam.position[1]).toBeGreaterThan(0.4);
    // It is in the middle of its car's lane, a car's half length and a pace ahead of where the car is.
    const own = fronts.filter(car => Math.abs(car.z - beam.position[2]) < 1e-6 && Math.sign(car.way) === Math.sign(beam.aim[0]) && Math.abs((beam.position[0] - car.x) * car.way - 4.5) < 4);
    expect(own.length).toBeGreaterThan(0);
    // From dusk: on by the scene's clock, with the first of the lamps and all together, wherever it has driven to.
    expect(beam.dusk).toBe(1);
    expect(beam.chance).toBe(0);
  }
  // Half drive one way and half the other, each on its own side.
  expect(beams.filter(beam => beam.aim[0] > 0).length).toBeGreaterThan(2);
  expect(beams.filter(beam => beam.aim[0] < 0).length).toBeGreaterThan(2);
  for (const beam of beams) expect(Math.sign(beam.position[2])).toBe(Math.sign(beam.aim[0]));
  // The lit faces come on with them (`dusk` 0: all the lamps of what drives together, among the first).
  for (const one of [...dusk.headlights.geometries, ...dusk.tailLights.geometries]) expect(one.geometry.dusk).toBe(0);
  // `on`: lit whatever the hour.
  expect(count(on.headlights)).toBe(driving);
  for (const one of [...on.headlights.geometries, ...on.tailLights.geometries]) expect(one.geometry.dusk).toBeUndefined();
  for (const beam of on.beams.points as unknown as Beam[]) { expect(beam.dusk).toBeUndefined(); expect(beam.chance).toBeUndefined(); }
  // They move with the cars.
  const later = street({ lights: 'dusk', time: 3 }).beams.points as unknown as Beam[];
  expect(later).toHaveLength(driving);
  expect(later.map(beam => beam.position[0])).not.toEqual(beams.map(beam => beam.position[0]));

  // When it is braking: while it waits, as it slows for the next signal, and at a stand there.
  expect(trafficBraking(-2, 136, 11, 24)).toBe(true);
  expect(trafficBraking(0, 136, 11, 24)).toBe(true);
  expect(trafficBraking(0.5, 136, 11, 24)).toBe(false);
  expect(trafficBraking(9, 136, 11, 24)).toBe(false);
  expect(trafficBraking(24, 136, 11, 24)).toBe(true);
  expect(trafficBraking(400, 136, 11, 24)).toBe(true);
  // (Once it begins to brake it brakes until it stands: it does not let go and brake again.)
  for (const [pitch, speed, within] of [[136, 11, 24], [136, 7, 20], [60, 11, 12], [400, 9, 28]]) {
    let began = false, slower = 0, before = 0, last = 0;
    for (let since = 0.05; since <= within + 1; since += 0.05) {
      const braking = trafficBraking(since, pitch, speed, within), gone = trafficGone(since, pitch, speed, within), fast = gone - before;
      if (began) expect(braking).toBe(true);
      // While it brakes it does not gain speed.
      if (braking && began) { expect(fast).toBeLessThanOrEqual(last + 1e-9); slower++; }
      began = began || braking; before = gone; last = fast;
    }
    expect(slower).toBeGreaterThan(10);
  }
  // What drives by signals says so of each car, and a grid with lights has the brake lamps of those that wait.
  const lanes = [{ type: 'drive', kind: '', way: 1, z0: 0, z1: 3.2 }, { type: 'drive', kind: '', way: -1, z0: -3.2, z1: 0 }];
  const told = (time: number): string[] => [...signalTraffic({ nodes: [{ at: [0, 0], arms: ['east', 'west', 'south', 'north'] }], lies: true, reach: 8, long: 60, lanes, busy: 1, drives: (_lane, pick, braking) => (braking ? 'braking' : 'driving'), time, cycle: 60, seed: 3 })].flatMap(([name, matrices]) => Array.from({ length: matrices.length / 16 }, () => name));
  // As the green begins all of them still wait; a few seconds on the first have let go and the last have not; in the middle of the green none brakes.
  expect(new Set(told(0.5))).toEqual(new Set(['braking']));
  expect(new Set(told(4))).toEqual(new Set(['braking', 'driving']));
  expect(new Set(told(12))).toEqual(new Set(['driving']));
  const grid = (time: number, lights = 'dusk') => gridOf({ columns: 2, rows: 2, street: 'main', cross: 'residential', control: 'signals', cycle: 40, cars: 0.5, traffic: 1, people: 0, seed: 5, lights, time }, '/geo/g') as unknown as Lit;
  const waiting = grid(0.5), going = grid(9);
  expect(count(waiting.headlights)).toBeGreaterThan(10);
  expect(count(waiting.brakeLights)).toBeGreaterThan(5);
  // A car's tail lamps are its brake lamps while it brakes: each has one or the other.
  for (const one of [waiting, going]) expect(count(one.tailLights) + count(one.brakeLights)).toBe(count(one.headlights));
  expect(count(going.brakeLights)).toBeLessThan(count(waiting.brakeLights));
  // Brake lamps are lit at any hour, and what they throw on the road is a little red behind the car, from dusk.
  for (const one of waiting.brakeLights.geometries) expect(one.geometry.dusk).toBeUndefined();
  const thrown = waiting.beams.points as unknown as Beam[], red = thrown.filter(beam => beam.pattern !== 'dipped'), white = thrown.filter(beam => beam.pattern === 'dipped');
  expect(white).toHaveLength(count(waiting.headlights));
  expect(red).toHaveLength(count(waiting.brakeLights));
  for (const beam of red) {
    expect(beam.intensity).toBeCloseTo(2 * BRAKE_GLOW * BRAKE_ON_ROAD, 9);
    // (A lamp to be seen: one who walks behind the car does not have the eye closed by it.)
    expect((beam as { eye?: number }).eye).toBe(0);
    expect(beam.shadow).toBe(0);
    expect(beam.dusk).toBe(1);
    expect(beam.aim[1]).toBeCloseTo(0, 9);
    // It shines back from the car: the other way from a head beam that stands a car's length from it (a bus's, at most).
    const head = white.find(one => Math.hypot(one.position[0] - beam.position[0], one.position[2] - beam.position[2]) < 14 && Math.abs(one.aim[0] * beam.aim[0] + one.aim[2] * beam.aim[2] + 0.945) < 0.01);
    expect(head).toBeDefined();
  }
  expect(BRAKE_ON_ROAD).toBeLessThan(1);
  // Along both streets: beams aimed along x and along z.
  expect(white.some(beam => Math.abs(beam.aim[0]) > 0.9)).toBe(true);
  expect(white.some(beam => Math.abs(beam.aim[2]) > 0.9)).toBe(true);
  // And without lights a grid is as it was.
  expect(grid(0.5, 'off')).toEqual(gridOf({ columns: 2, rows: 2, street: 'main', cross: 'residential', control: 'signals', cycle: 40, cars: 0.5, traffic: 1, people: 0, seed: 5, time: 0.5 }, '/geo/g'));
  expect(count((grid(0.5, 'off') as Lit).headlights)).toBe(0);
  // `carLights` puts each car's lamps and beams where the car is: here one car, turned to drive toward -z.
  const one = carLights([[{ head: { primitive: 'mesh', positions: [], indices: [0], normals: [], colors: [] }, beams: [{ position: [2.5, 0.7, 0.4], aim: [0.945, -0.326, 0] } as never] }, [0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 10, 0, 20, 1]]]) as unknown as Lit;
  expect(one.headlights.geometries).toHaveLength(1);
  expect(one.tailLights.geometries).toHaveLength(0);
  expect((one.beams.points[0] as unknown as Beam).position).toEqual([10.4, 0.7, 17.5]);
  expect((one.beams.points[0] as unknown as Beam).aim.map(n => Math.round(n * 1000) / 1000)).toEqual([0, -0.326, -0.945]);
});

test('a street, a junction and a grid are laid with the materials their road and sidewalks are: by kind, or by what is wired to them', () => {
  type Ground = { pavement: Record<string, Record<string, number | number[]>> };
  const grounds = (geometry: unknown, found: Made[] = []): Made[] => {
    const one = geometry as { positions?: number[]; geometries?: unknown[]; levels?: { geometry: unknown }[]; geometry?: unknown };
    if (one.positions) { if ((one as Made).pavement) found.push(one as Made); }
    else { (one.geometries ?? []).forEach(each => grounds(each, found)); if (one.levels) grounds(one.levels[0].geometry, found); else if (one.geometry) grounds(one.geometry, found); }
    return found;
  };
  const still = { cars: 0, traffic: 0, people: 0 };
  // As it comes: the first kind of each, and every corner of asphalt, concrete and paint says so and where it lies.
  const [plain] = grounds(streetOf({ kind: 'residential', length: 40, ...still }, '/geo/s').geometry);
  expect(Object.keys(plain.pavement!).sort()).toEqual(['asphalt', 'concrete', 'paint']);
  expect(plain.pavement!.asphalt).toEqual(make<Ground>('c3d::asphalt').pavement.asphalt);
  expect(plain.detail).toBe('fine');
  const kinds = new Set(plain.finishes!.map(Math.floor));
  for (const kind of [12, 13, 14]) expect(kinds.has(kind)).toBe(true);
  expect(plain.lays).toHaveLength(plain.positions.length * 2);
  // (A slab knows its size; a piece of road knows it is road.)
  const sized = (mesh: Made, finish: number): boolean => mesh.finishes!.some((kind, corner) => Math.floor(kind) === finish && mesh.lays![corner * 6 + 5] > 0);
  expect([sized(plain, 12), sized(plain, 13)]).toEqual([true, true]);
  // By name.
  const [named] = grounds(streetOf({ kind: 'residential', length: 40, ...still, asphalt: 'old', concrete: 'worn', paint: 'faded' }, '/geo/s').geometry);
  expect(named.pavement).toEqual({ asphalt: make<Ground>('c3d::asphalt', { kind: 'old' }).pavement.asphalt, concrete: make<Ground>('c3d::concrete', { kind: 'worn' }).pavement.concrete, paint: make<Ground>('c3d::roadPaint', { kind: 'faded' }).pavement.paint });
  expect(() => streetOf({ kind: 'residential', length: 40, ...still, asphalt: 'marble' }, '/geo/s')).toThrow(/asphalt/);
  // By wire: the pavement of a node, with every setting of it.
  const tar = make<Ground>('c3d::asphalt', { kind: 'fresh', stone: 0.013 }).pavement;
  const [wired] = grounds(streetOf({ kind: 'residential', length: 40, ...still, asphalt: tar }, '/geo/s').geometry);
  expect(wired.pavement!.asphalt).toEqual(tar.asphalt);
  expect(wired.pavement!.concrete).toEqual(plain.pavement!.concrete);
  // A junction hands them to its streets and lays its own middle with them; so does a grid.
  for (const built of [junctionOf({ length: 20, ...still, asphalt: tar, concrete: 'worn' }, '/geo/j'), gridOf({ columns: 1, rows: 1, width: 60, depth: 60, ...still, asphalt: tar, concrete: 'worn' }, '/geo/g')]) {
    const all = grounds(built.geometry);
    expect(all.length).toBeGreaterThanOrEqual(2);
    for (const one of all) {
      if (one.pavement!.asphalt) expect(one.pavement!.asphalt).toEqual(tar.asphalt);
      if (one.pavement!.concrete) expect(one.pavement!.concrete).toEqual(named.pavement!.concrete);
    }
    // (The middle of a junction is asphalt, concrete and paint as well.)
    expect(all.some(one => [12, 13, 14].every(kind => one.finishes!.some(finish => Math.floor(finish) === kind)) && !one.lays)).toBe(true);
  }
  // The nodes take them as settings and as wires.
  for (const type of ['c3d::street', 'c3d::junction', 'c3d::streetGrid']) {
    const node = streetNodeTypes().find(one => one.type === type)!;
    for (const name of ['asphalt', 'concrete', 'paint']) {
      expect(node.props!.some(prop => prop.name === name && prop.type === 'string')).toBe(true);
      expect(node.inputs!.some(input => input.name === name)).toBe(true);
    }
  }
});
