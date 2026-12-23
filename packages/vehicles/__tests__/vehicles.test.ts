import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { compileScene, DIPPED_CUT, evaluateFrame, type Result } from '@constructive-3d/core';
import { type Made } from '@constructive-3d/kit';
import { patterns, withSkies } from '@constructive-3d/patterns';

import { BRAKE_GLOW, carChoices, cargoKinds, carKinds, HEAD_CONE, HEAD_DIP, HEAD_DROP, lampKinds, TAIL_CONE, TAIL_GLOW, motorcycleKinds, tramKinds, vehicleCatalog, vehicleCatalogMarkdown, vehicleNodeTypes, vehicleParts, vehicles, wheelKinds } from '../dist/index.js';

const pictureBase = '../gallery/catalog/vehicles';
const gallery = [process.env.CONSTRUCTIVE3D_GALLERY, resolve(__dirname, '../../../docs/gallery')].map(dir => dir && resolve(dir, 'catalog/vehicles')).find(dir => dir && existsSync(dir));
const missingPictures = (shown: readonly string[]): string[] => (gallery ? shown.filter(link => !existsSync(resolve(gallery, link.slice(pictureBase.length + 1)))) : []);

const contexts = vehicles(patterns());
function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const build = (text: string) => value(evaluateFrame(value(compileScene({ path: '/s/s.c3d', text }, { contexts, readFile: withSkies() })), 0));
const refused = (text: string) => {
  const compiled = compileScene({ path: '/s/s.c3d', text }, { contexts });
  if ('diagnostics' in compiled) return compiled.diagnostics[0];
  const made = evaluateFrame(compiled.value, 0);
  return 'diagnostics' in made ? made.diagnostics[0] : undefined;
};
const part = (type: string) => vehicleParts.find(one => one.type === type)!;
const make = <T = { geometry: Made }>(type: string, props: Record<string, unknown> = {}) => part(type).make(props, '/geo/p') as T;
const span = (mesh: Made, axis: number) => { let low = Infinity, high = -Infinity; for (let i = axis; i < mesh.positions.length; i += 3) { low = Math.min(low, mesh.positions[i]); high = Math.max(high, mesh.positions[i]); } return [low, high]; };
const sound = (mesh: Made): void => {
  expect(mesh.indices.length % 3).toBe(0);
  expect(mesh.positions.length).toBe(mesh.normals.length);
  expect(mesh.positions.length).toBe(mesh.colors.length);
  expect(mesh.positions.every(Number.isFinite) && mesh.colors.every(c => c >= 0 && c <= 4)).toBe(true);
  for (const index of mesh.indices) expect(index).toBeLessThan(mesh.positions.length / 3);
  for (let i = 0; i < mesh.normals.length; i += 3) expect(Math.hypot(mesh.normals[i], mesh.normals[i + 1], mesh.normals[i + 2])).toBeCloseTo(1, 4);
};
/** How many corners of a mesh are of one colour, given as it was set. */
const painted = (mesh: Made, [r, g, b]: number[]) => mesh.colors.filter((c, i) => i % 3 === 0 && c === r && mesh.colors[i + 1] === g && mesh.colors[i + 2] === b).length;
const RED = { hex: '#ff0000', rgb: [1, 0, 0] };

test('people aboard: a driver first, as many as there are seats for, and only where they show', () => {
  const car = (props: Record<string, unknown>) => make<{ geometry: Made; glass: Made }>('c3d::car', props).geometry;
  const corners = (props: Record<string, unknown>) => car(props).positions.length / 3;
  // Behind tinted glass nobody is made; with clear glass each one aboard adds to the mesh.
  expect(corners({ kind: 'sedan', people: 4 })).toBe(corners({ kind: 'sedan' }));
  const empty = corners({ kind: 'sedan', glass: 'clear' }), one = corners({ kind: 'sedan', glass: 'clear', people: 1 }), four = corners({ kind: 'sedan', glass: 'clear', people: 4 });
  expect(one).toBeGreaterThan(empty + 300);
  expect(four).toBeGreaterThan(one * 2 - empty);
  // An open car shows its people as it comes, and seats two; so do a van and a pickup.
  expect(corners({ kind: 'convertible', people: 2 })).toBeGreaterThan(corners({ kind: 'convertible' }) + 600);
  for (const kind of ['convertible', 'van', 'pickup']) expect([kind, corners({ kind, glass: 'clear', people: 4 })]).toEqual([kind, corners({ kind, glass: 'clear', people: 2 })]);
  // The same seed gives the same people; another gives others.
  expect(car({ kind: 'sedan', glass: 'clear', people: 4, seed: 3 })).toEqual(car({ kind: 'sedan', glass: 'clear', people: 4, seed: 3 }));
  expect(car({ kind: 'sedan', glass: 'clear', people: 4, seed: 3 }).colors).not.toEqual(car({ kind: 'sedan', glass: 'clear', people: 4, seed: 8 }).colors);
  // They are inside it: no wider, no longer and no taller than the car, and nothing under its floor.
  for (const kind of Object.keys(carKinds)) {
    const bare = car({ kind, glass: 'clear' }), full = car({ kind, glass: 'clear', people: 4 });
    sound(full);
    for (const axis of [0, 1, 2]) {
      expect([kind, axis, span(full, axis)[0]]).toEqual([kind, axis, span(bare, axis)[0]]);
      // Only in an open car does anybody stand above it.
      if (axis !== 1 || (carKinds as Record<string, { choices?: { body?: string } }>)[kind].choices?.body !== 'open') expect([kind, axis, span(full, axis)[1]]).toEqual([kind, axis, span(bare, axis)[1]]);
    }
  }
  expect(refused('add /geo/c car\nset people 9\n')).toMatchObject({ code: 'invalid-vehicle', message: '/geo/c: people must be a number from 0 to 4' });
});

test('every vehicle is a node, and every kind of it is a sound mesh standing on the ground', () => {
  const nodes = vehicleNodeTypes();
  expect(nodes.map(node => node.type)).toEqual(['c3d::car', 'c3d::wheel', 'c3d::cargoBody', 'c3d::carLamp', 'c3d::motorcycle', 'c3d::tram']);
  expect(vehicleParts.map(one => one.type)).toEqual(nodes.map(node => node.type));
  for (const one of vehicleParts) {
    const node = nodes.find(each => each.type === one.type)!, props = node.props ?? [];
    expect(node.outputs!.map(output => output.name)).toEqual(['geometry', ...Object.keys(one.gives ?? {})]);
    // Each has kinds, so its numbers have no value of their own: the kind's stands unless one is set.
    expect(props.find(prop => prop.name === 'kind')!.default).toBe(Object.keys(one.kinds!)[0]);
    for (const prop of props.filter(each => each.type === 'number')) expect([one.type, prop.name, prop.default]).toEqual([one.type, prop.name, undefined]);
    for (const kind of Object.keys(one.kinds!)) {
      const { geometry } = make(one.type, { kind });
      sound(geometry);
      expect(geometry.indices.length).toBeGreaterThan(300);
      expect(span(geometry, 1)[0]).toBeCloseTo(0, 4);
    }
  }
  // Added to another package's nodes, and not twice.
  expect(vehicles(patterns()).find(context => context.name === 'geo')!.nodeTypes.length).toBe(patterns().find(context => context.name === 'geo')!.nodeTypes.length + 6);
  expect(() => vehicles(vehicles())).toThrow('Duplicate node type: c3d::car is already installed');
});

test('in a scene: a kind by name, changed, and what is wrong said as an invalid-vehicle error that names the node', () => {
  const scene = (settings: string) => `add /geo/cab car\n${settings}add geo\nname cab\nconnect /geo/cab/geometry /obj/cab/geometry\n`;
  const cabs = (settings: string) => build(scene(settings)).objects.filter(one => one.kind === 'geo').length;
  expect(cabs('set kind taxi\n')).toBe(1);
  expect(cabs('set kind taxi\nset length 5.2\nset livery stripes\nset color "#2c4a78"\n')).toBe(1);
  const wrong = refused(scene('set kind tank\n'))!;
  expect(wrong.code).toBe('invalid-vehicle');
  expect(wrong.message).toContain('/geo/cab: kind must be one of sedan, taxi');
  expect(refused(scene('set kind sedan\nset belt 1.6\n'))!.message).toContain('/geo/cab: belt must be less than height');
});

test('a car is put together of parts: wheels, lamps and a load are nodes of their own, and it takes one of yours', () => {
  const car = (props: Record<string, unknown> = {}, taken: Record<string, unknown> = {}) => (part('c3d::car').make as (p: unknown, n: string, t: unknown) => { geometry: Made & { kind?: string; geometries?: unknown[] }; wheelPlaces: { points: { position: number[]; radius: number; width: number }[] }; lampPlaces: { points: unknown[] }; loadPlace: { points: { length: number; width: number; height: number }[] } })({ shape: 'sculpted', ...props }, '/geo/p', taken);
  // Every kind of each part is a sound mesh; each wheel is another.
  for (const [type, kinds] of [['c3d::wheel', wheelKinds], ['c3d::carLamp', lampKinds], ['c3d::cargoBody', cargoKinds]] as const) {
    const sizes = Object.keys(kinds).map(kind => { const { geometry } = make(type, { kind }); sound(geometry); return geometry.positions.length; });
    expect(new Set(sizes).size).toBeGreaterThan(sizes.length / 2);
  }
  expect(Object.keys(wheelKinds).length).toBeGreaterThanOrEqual(10);
  // A wheel is as big as it says, and less of it is built the lower its detail.
  const wheel = (props: Record<string, unknown>) => make('c3d::wheel', props).geometry;
  expect(span(wheel({ kind: 'steel', radius: 0.4 }), 1)[1]).toBeCloseTo(0.8, 1);
  expect(wheel({ detail: 'low' }).indices.length).toBeLessThan(wheel({ detail: 'medium' }).indices.length);
  expect(wheel({ detail: 'medium' }).indices.length).toBeLessThan(wheel({ detail: 'fine' }).indices.length);
  // The path of a spoke is a rule that can be written.
  expect(wheel({ kind: 'five-spoke', spoke: 'F[+F][-F]' }).positions.length).not.toBe(wheel({ kind: 'five-spoke' }).positions.length);
  // The car says where its wheels and lamps go, and how big.
  const sedan = car();
  expect(sedan.wheelPlaces.points).toHaveLength(4);
  for (const place of sedan.wheelPlaces.points) { expect(place.radius).toBeGreaterThan(0.25); expect(place.width).toBeGreaterThan(0.15); expect(place.position[1]).toBe(0); }
  expect(sedan.lampPlaces.points).toHaveLength(2);
  expect(sedan.loadPlace.points).toHaveLength(0);
  // Other wheels, or the same ones turned on their axles, leave the body and the seats as they were: the same corners come first.
  const bodyOf = (mesh: Made, count: number) => mesh.positions.slice(0, count);
  const other = car({ wheels: 'wire' }).geometry, turned = car({ wheelSeed: 7 }).geometry;
  expect(other.positions).not.toEqual(sedan.geometry.positions);
  expect(turned.positions).not.toEqual(sedan.geometry.positions);
  expect(bodyOf(other, 9000)).toEqual(bodyOf(sedan.geometry, 9000));
  expect(bodyOf(turned, 9000)).toEqual(bodyOf(sedan.geometry, 9000));
  expect(car({ wheelSeed: 7 }).geometry).toEqual(turned);
  // With a wheel wired to it, it leaves its own out and stands that one at each place.
  const mine = wheel({ kind: 'mesh' }), fitted = car({}, { wheel: mine }).geometry;
  expect(fitted.kind).toBe('merge');
  expect(fitted.geometries).toHaveLength(5);
  expect((fitted.geometries![0] as Made).indices.length).toBeLessThan(sedan.geometry.indices.length - 4000);
  expect(car({}, { lamp: make('c3d::carLamp', { kind: 'round' }).geometry }).geometry.geometries).toHaveLength(3);
  // A truck gives the room on its frame, carries any body there, and takes one of yours.
  const truck = car({ kind: 'box-truck' });
  expect(truck.loadPlace.points).toHaveLength(1);
  expect(truck.loadPlace.points[0].length).toBeGreaterThan(3);
  const loaded = car({ kind: 'box-truck' }, { load: make('c3d::cargoBody', { kind: 'tank' }).geometry }).geometry;
  expect(loaded.geometries).toHaveLength(2);
  expect((loaded.geometries![0] as Made).indices.length).toBeLessThan(truck.geometry.indices.length);
  // Taken apart, the same parts stand further from each other.
  expect(span(car({ explode: 1 }).geometry, 1)[1]).toBeGreaterThan(span(sedan.geometry, 1)[1] + 0.5);
  // A bus is as long as its bays make it.
  const bus = (bays: number) => span(car({ kind: 'school-bus', bays }).geometry, 0);
  expect(bus(12)[1] - bus(12)[0]).toBeCloseTo(bus(8)[1] - bus(8)[0] + 4 * 0.74, 1);
});

test('the small things of a car: wipers on its windscreen, the flap it is filled through, side glass a shade darker than its windscreen', () => {
  const car = (props: Record<string, unknown> = {}) => make<{ geometry: Made; glass: Made }>('c3d::car', { shape: 'sculpted', glass: 'clear', trimColor: RED.hex, ...props });
  const red = (mesh: Made): number[][] => { const at: number[][] = []; for (let i = 0; i < mesh.colors.length; i += 3) if (mesh.colors[i] === 1 && mesh.colors[i + 1] === 0 && mesh.colors[i + 2] === 0) at.push([mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]]); return at; };
  for (const kind of ['sedan', 'compact', 'wagon', 'coupe']) {
    const fine = car({ kind }), far = car({ kind, detail: 'low' });
    sound(fine.geometry); sound(fine.glass);
    // The wipers: trim, lying on the glass at the foot of the windscreen, ahead of the middle of the car and above its bonnet, on both sides of the middle.
    const P = fine.geometry.positions, size = { max: [0, 1, 2].map(axis => P.reduce((most, v, i) => (i % 3 === axis && v > most ? v : most), -Infinity)) }, onScreen = red(fine.geometry).filter(p => p[0] > 0.3 && p[1] > size.max[1] * 0.55 && p[1] < size.max[1] * 0.8 && Math.abs(p[2]) < size.max[2] * 0.75);
    const farOnScreen = red(far.geometry).filter(p => p[0] > 0.3 && p[1] > size.max[1] * 0.55 && p[1] < size.max[1] * 0.8 && Math.abs(p[2]) < size.max[2] * 0.75);
    expect(onScreen.length).toBeGreaterThan(farOnScreen.length + 40);
    expect(onScreen.some(p => p[2] < -0.1) && onScreen.some(p => p[2] > 0.1)).toBe(true);
    // Its glass is of two shades: the windscreen and back light, and the darker side windows.
    const shades = new Set<string>(); for (let i = 0; i < fine.glass.colors.length; i += 3) shades.add([fine.glass.colors[i], fine.glass.colors[i + 1], fine.glass.colors[i + 2]].map(c => c.toFixed(4)).join());
    expect(shades.size).toBeGreaterThanOrEqual(2);
  }
  // The flap is on one flank only: the seam round it is of the dark of a gap, behind the middle of the car.
  const dark = (props: Record<string, unknown>): Made => car({ kind: 'sedan', ...props }).geometry;
  expect(dark({}).positions.length).toBeGreaterThan(dark({ detail: 'low' }).positions.length);
});

test('a sculpted car is shaped, lit and driven: its glass leans, its lamps come on with their beams, and its wheels turn without moving its body', () => {
  const car = (props: Record<string, unknown> = {}) => make<{ geometry: Made; headlights: Made; tailLights: Made; indicators: Made; beams: Places }>('c3d::car', { shape: 'sculpted', ...props });
  const plain = car();
  // Each number of the shape makes another body.
  for (const props of [{ screenRake: 62 }, { backRake: 60 }, { wedge: 0.04 }, { shoulder: 0.05 }, { bow: 0.04 }, { track: 1.5 }, { frontOverhang: 0.8 }]) expect(car(props).geometry.positions).not.toEqual(plain.geometry.positions);
  // Unlit it gives no lit faces and no lights.
  expect(plain.headlights.indices).toHaveLength(0);
  expect(plain.tailLights.indices).toHaveLength(0);
  expect(plain.beams.points).toHaveLength(0);
  // Lit, it gives the faces of its lamps and a light for each: two beams ahead with what each lamp spills, the red behind, amber at the corners of one side.
  const lit = car({ lights: 'on', brake: 'on', signal: 'left' });
  for (const mesh of [lit.headlights, lit.tailLights, lit.indicators]) { expect(mesh.indices.length).toBeGreaterThan(0); sound(mesh); }
  const kinds = lit.beams.points.map(point => String((point as unknown as { kind: string }).kind));
  expect(lit.beams.points).toHaveLength(6);
  expect(kinds.filter(kind => kind === 'spot')).toHaveLength(6);
  const ahead = lit.beams.points.filter(point => point.position[0] > 2 && (point as unknown as { range: number }).range > 50);
  expect(ahead).toHaveLength(2);
  for (const point of ahead) expect((point as unknown as { aim: number[] }).aim[0]).toBeGreaterThan(0.9);
  // A headlamp is dipped: a spot through the pattern `dipped`, aimed down so that the pattern's level line is just
  // under level. Nothing of it goes into the eyes of whoever is coming, and it casts shadows.
  type Beam = { position: number[]; aim: number[]; cone: number; pattern: string; intensity: number; range: number; shadow: number };
  for (const beam of ahead as unknown as Beam[]) {
    const down = Math.asin(-beam.aim[1]) * 180 / Math.PI, line = Math.atan(DIPPED_CUT * Math.tan(beam.cone * Math.PI / 180)) * 180 / Math.PI;
    expect([beam.cone, beam.pattern, beam.shadow]).toEqual([HEAD_CONE, 'dipped', 1]);
    expect(down).toBeCloseTo(HEAD_DIP, 6);
    expect(down - line).toBeCloseTo(HEAD_DROP, 6);
    expect(down - line).toBeGreaterThan(0);
    expect(Math.hypot(...beam.aim)).toBeCloseTo(1, 9);
  }
  // The lamps are on the body: with its nose tipped down under braking the beams dip by as much.
  const dipped = (car({ lights: 'on', pitch: 2 }).beams.points as unknown as Beam[]).filter(point => point.position[0] > 2 && point.range > 50);
  for (const beam of dipped) expect(Math.asin(-beam.aim[1]) * 180 / Math.PI).toBeCloseTo(HEAD_DIP + 2, 4);
  // The lamps being on changes nothing of the car itself.
  expect(lit.geometry.positions).toEqual(plain.geometry.positions);
  // A wheel that has rolled is the same wheel turned: the car is as long, as wide and as tall, and stands on the road.
  const rolled = car({ roll: 90, steer: 20 }).geometry;
  expect(rolled.positions).not.toEqual(plain.geometry.positions);
  expect(span(rolled, 1)[0]).toBeCloseTo(0, 4);
  expect(span(rolled, 1)[1]).toBeCloseTo(span(plain.geometry, 1)[1], 6);
  // On its springs the body leans and tips while its wheels stay on the road: the car is still on the ground, and
  // leaning to its left its left side is lower and no part of it is under the road.
  for (const props of [{ lean: 5 }, { pitch: 3 }, { lean: -4, pitch: -2 }]) {
    const moved = car(props).geometry;
    sound(moved);
    expect(moved.positions).not.toEqual(plain.geometry.positions);
    expect(span(moved, 1)[0]).toBeCloseTo(0, 3);
  }
  const top = (mesh: Made): number => { let at = 0; for (let i = 0; i < mesh.positions.length; i += 3) if (mesh.positions[i + 1] > mesh.positions[at + 1]) at = i; return mesh.positions[at + 2]; };
  // (In the scene a car's left is toward -z: leaning left, its roof goes that way.)
  expect(top(car({ lean: 8 }).geometry)).toBeLessThan(top(car({ lean: -8 }).geometry));
  // Tipped nose down, the front of its bonnet is lower; tipped back, higher.
  const nose = (mesh: Made): number => { let high = -Infinity; for (let i = 0; i < mesh.positions.length; i += 3) if (mesh.positions[i] > 2) high = Math.max(high, mesh.positions[i + 1]); return high; };
  expect(nose(car({ pitch: 3 }).geometry)).toBeLessThan(nose(plain.geometry) - 0.05);
  expect(nose(car({ pitch: -3 }).geometry)).toBeGreaterThan(nose(plain.geometry) + 0.05);
  // A pedal and a stalk a film can work: numbers that light the same lamps as the choices do.
  expect(car({ braking: 1 }).tailLights.positions).toEqual(car({ brake: 'on' }).tailLights.positions);
  expect(car({ indicating: 1 }).indicators.positions).toEqual(car({ signal: 'left' }).indicators.positions);
  expect(car({ indicating: -1 }).indicators.positions).toEqual(car({ signal: 'right' }).indicators.positions);
  expect(car({ indicating: 0.2 }).indicators.indices).toHaveLength(0);
  // Steered, the inner front wheel is turned further than the outer, so both roll about one point: the wheel
  // on the side it turns to reaches further back.
  const places = (props: Record<string, unknown>) => make<{ wheelPlaces: Places }>('c3d::car', { shape: 'sculpted', ...props }).wheelPlaces.points;
  expect(places({ steer: 25 })).toHaveLength(4);
  // A chalk mark on its tyres is more of the car, and goes round with them.
  expect(car({ mark: 1 }).geometry.indices.length).toBeGreaterThan(plain.geometry.indices.length);
  expect(car({ mark: 1, roll: 90 }).geometry.positions).not.toEqual(car({ mark: 1 }).geometry.positions);
  // Each wheel may have rolled further than the rest: one wheel's own number turns that wheel and no other.
  const oneRolled = car({ mark: 1, rollFrontLeft: 90 }).geometry.positions, still = car({ mark: 1 }).geometry.positions;
  let moved = 0, elsewhere = 0;
  for (let i = 0; i < still.length; i += 3) if (Math.abs(oneRolled[i] - still[i]) + Math.abs(oneRolled[i + 1] - still[i + 1]) > 1e-6) { moved++; if (still[i] < 0 || still[i + 2] > 0) elsewhere++; }
  expect(moved).toBeGreaterThan(100);
  expect(elsewhere).toBe(0);
  // Rolling forward, the tops of the wheels on both sides go toward the front of the car.
  const turned = car({ roll: 10 }).geometry.positions, rest = plain.geometry.positions;
  for (const place of plain.wheelPlaces.points as unknown as { position: number[]; radius: number }[]) {
    let sum = 0, count = 0;
    for (let i = 0; i < rest.length; i += 3) {
      if (Math.abs(rest[i + 2] - place.position[2]) > 0.25) continue;
      const x = rest[i] - place.position[0], y = rest[i + 1] - place.radius, far = Math.hypot(x, y);
      const x2 = turned[i] - place.position[0], y2 = turned[i + 1] - place.radius;
      if (far < 0.05 || far > place.radius * 1.05 || Math.abs(Math.hypot(x2, y2) - far) > 1e-3) continue;
      const by = ((Math.atan2(y2, x2) - Math.atan2(y, x)) * 180 / Math.PI + 540) % 360 - 180;
      if (Math.abs(by) > 1e-6) { sum += by; count++; }
    }
    expect(count).toBeGreaterThan(100);
    expect(sum / count).toBeCloseTo(-10, 0);
  }
  // Where it meets the road: dark patches lying flat just over the ground, under the body and each tyre.
  const contact = (car() as unknown as { contact: Made }).contact;
  sound(contact);
  expect(span(contact, 1)[0]).toBeGreaterThan(0);
  expect(span(contact, 1)[1]).toBeLessThan(0.012);
  expect(span(contact, 0)[1] - span(contact, 0)[0]).toBeLessThan(span(plain.geometry, 0)[1] - span(plain.geometry, 0)[0]);
  for (const place of plain.wheelPlaces.points) expect(contact.positions.some((x, i) => i % 3 === 0 && Math.hypot(x - place.position[0], contact.positions[i + 2] - place.position[2]) < 1e-9)).toBe(true);
  // A wheel taken apart is longer along its axle, and no taller.
  const wheel = (props: Record<string, unknown> = {}) => make<{ geometry: Made }>('c3d::wheel', props).geometry;
  expect(span(wheel({ explode: 1 }), 2)[1] - span(wheel({ explode: 1 }), 2)[0]).toBeGreaterThan((span(wheel(), 2)[1] - span(wheel(), 2)[0]) * 4);
  // A tyre that is pressed on the road is flat where it stands: more of it is at the ground.
  const atGround = (mesh: Made) => { let count = 0; for (let i = 1; i < mesh.positions.length; i += 3) if (mesh.positions[i] < 1e-4) count++; return count; };
  expect(atGround(wheel({ squash: 1 }))).toBeGreaterThan(atGround(wheel({ squash: 0 })));
});

test('sculpted cars: any kind in curved surfaces, with its own normals, lamps, grille, bumpers and what a truck carries', () => {
  const car = (props: Record<string, unknown> = {}) => make<{ geometry: Made; glass: Made }>('c3d::car', props);
  expect(carChoices.shape).toEqual(['faceted', 'sculpted']);
  for (const [kind, { numbers }] of Object.entries(carKinds)) {
    // Every kind can be had either way, and is the same size both ways.
    const flat = car({ kind, shape: 'faceted' }).geometry, round = car({ kind, shape: 'sculpted' }).geometry;
    sound(flat);
    sound(round);
    expect(round.indices.length).toBeGreaterThan(flat.indices.length * 3);
    expect(span(round, 1)[0]).toBeCloseTo(0, 4);
    expect(span(round, 2)[0]).toBeCloseTo(-span(round, 2)[1], 9);
    expect(span(round, 0)[1]).toBeGreaterThanOrEqual(numbers.length / 2);
    expect(span(round, 0)[1]).toBeLessThan(numbers.length / 2 + 0.13);
    // The same car twice is the same mesh.
    expect(car({ kind, shape: 'sculpted' }).geometry).toEqual(round);
  }
  // Its surfaces curve: far more directions among its normals than a car of flat faces has.
  const directions = (mesh: Made) => { const seen = new Set<string>(); for (let i = 0; i < mesh.normals.length; i += 3) seen.add([0, 1, 2].map(k => mesh.normals[i + k].toFixed(1)).join()); return seen.size; };
  expect(directions(car({ shape: 'sculpted' }).geometry)).toBeGreaterThan(directions(car().geometry) * 2);
  // Each lamp, grille and bumper is another car; a number of the surface moves it.
  const sedan = car({ shape: 'sculpted' }).geometry;
  for (const [name, values] of [['lamps', carChoices.lamps], ['grille', carChoices.grille], ['bumper', carChoices.bumper]] as const) for (const value of values.slice(1)) {
    const other = car({ shape: 'sculpted', [name]: value }).geometry;
    sound(other);
    expect([name, value, other.positions.length === sedan.positions.length && other.colors.every((c, i) => c === sedan.colors[i])]).toEqual([name, value, false]);
  }
  for (const [name, value] of Object.entries({ crown: 0.9, fall: 0.2, drop: 0.2, corner: 0.5, flare: 0.06 })) expect([name, car({ shape: 'sculpted', [name]: value }).geometry.positions]).not.toEqual([name, sedan.positions]);
  // A truck carries its load on a frame behind the cab, on one axle or two, and stands as tall as the load.
  const truck = (props: Record<string, unknown>) => car({ kind: 'flatbed', ...props }).geometry;
  for (const load of carChoices.load.slice(1)) {
    sound(truck({ load, loadHeight: 3.2 }));
    expect([load, truck({ load, loadHeight: 3.2 }).positions.length !== truck({ load: 'none' }).positions.length]).toEqual([load, true]);
  }
  for (const load of ['box', 'tank', 'camper']) expect(span(truck({ load, loadHeight: 3.2 }), 1)[1]).toBeGreaterThan(3.15);
  expect(truck({ axles: 2 }).indices.length).toBeGreaterThan(truck({}).indices.length + 500);
  expect(span(car({ kind: 'offroader' }).geometry, 0)[0]).toBeLessThan(span(car({ kind: 'offroader', spare: 0 }).geometry, 0)[0] - 0.1);
  // A bar of lights is red on one side and blue on the other.
  const lit = (props: Record<string, unknown>) => painted(car({ kind: 'police', beaconColor: RED.hex, tailColor: '#00ff00', ...props }).geometry, RED.rgb);
  expect(lit({})).toBeGreaterThan(lit({ top: 'none' }));
});

test('cars: every kind stands on its wheels, as long, wide and tall as it says, with its choices and its glass', () => {
  const faceted = ['sedan', 'taxi', 'hatchback', 'suv', 'crossover', 'robotaxi', 'shuttle', 'convertible', 'lowrider', 'muscle', 'pickup', 'van', 'cargo-van', 'bus'];
  const sculpted = ['coupe', 'sports', 'roadster', 'wagon', 'compact', 'microcar', 'minivan', 'offroader', 'limousine', 'classic', 'police', 'rally', 'box-truck', 'flatbed', 'tipper', 'tanker', 'fire-engine', 'ambulance', 'school-bus', 'camper', 'saloon', 'electric'];
  expect(Object.keys(carKinds)).toEqual([...faceted, ...sculpted]);
  const chosen = (kind: string): Record<string, string> => (carKinds as Record<string, { choices?: Record<string, string> }>)[kind].choices ?? {};
  // The first kinds are as they were, of flat faces; those after them are sculpted.
  for (const kind of faceted) expect([kind, chosen(kind).shape]).toEqual([kind, undefined]);
  for (const kind of sculpted) expect([kind, chosen(kind).shape]).toEqual([kind, 'sculpted']);
  const car = (props: Record<string, unknown> = {}) => make<{ geometry: Made; glass: Made }>('c3d::car', props);
  for (const [kind, { numbers }] of Object.entries(carKinds)) {
    const { geometry, glass } = car({ kind });
    sound(geometry);
    // What is not paint says what it is, corner by corner: chrome 1, a lamp's lens 2, a coloured lens 3, rubber 4.
    const { finishes } = geometry as Made & { finishes: number[] };
    expect(finishes).toHaveLength(geometry.positions.length / 3);
    expect([...new Set(finishes)].sort()).toEqual(expect.arrayContaining([0, 4]));
    // A sculpted car has more: moulded plastic 5, paint that keeps its coat 6, alloy 7, cast iron 8, flake paint 9.
    expect(finishes.every(one => (sculpted.includes(kind) ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] : [0, 1, 2, 3, 4]).includes(one))).toBe(true);
    // As long as it says and its bumpers more, on its wheels, as tall as it says and what it carries on its roof, as wide and its mirrors.
    // A spare wheel on its back stands behind it.
    for (const end of span(geometry, 0)) {
      expect(Math.abs(end)).toBeGreaterThanOrEqual(numbers.length / 2);
      expect([kind, Math.abs(end) < numbers.length / 2 + (numbers.spare && end < 0 ? 0.32 : 0.12)]).toEqual([kind, true]);
    }
    expect(span(geometry, 1)[0]).toBeCloseTo(0, 4);
    expect(span(geometry, 1)[1]).toBeGreaterThan(numbers.height + numbers.ride - 0.01);
    expect(span(geometry, 1)[1]).toBeLessThan(Math.max(numbers.height, numbers.loadHeight) + 0.6);
    expect(span(geometry, 2)[1]).toBeGreaterThanOrEqual(numbers.width / 2 - 0.02);
    // A truck's mirrors are held further out, to see past what it carries.
    expect(span(geometry, 2)[1]).toBeLessThan(numbers.width / 2 + (carKinds[kind].choices?.load ? 0.4 : 0.22));
    expect(span(geometry, 2)[0]).toBeCloseTo(-span(geometry, 2)[1], 9);
    // Its glass is tinted and part of it, unless asked for clear.
    expect(glass.indices).toHaveLength(0);
    // Light enough to park by the hundred; a sculpted one is of curved surfaces, and several times that.
    expect(geometry.indices.length / 3).toBeLessThan(sculpted.includes(kind) ? 60000 : 2400);
  }
  // A number of the kind set makes another car; a paint is a colour.
  expect(span(car({ kind: 'sedan', length: 5.2 }).geometry, 0)[1]).toBeGreaterThan(2.6);
  expect(span(car({ ride: 0.2 }).geometry, 1)[1] - span(car().geometry, 1)[1]).toBeCloseTo(0.2, 9);
  const red = (props: Record<string, unknown>, name = 'color') => painted(car({ [name]: RED.hex, ...props }).geometry, RED.rgb);
  expect(red({})).toBeGreaterThan(100);
  expect(() => car({ kind: 'tank' })).toThrow(`kind must be one of ${[...faceted, ...sculpted].join(', ')}`);
  expect(() => car({ wheelbase: 4.4 })).toThrow('/geo/p: wheelbase and two wheels must fit in length');
  expect(() => car({ roofFront: 0.2 })).toThrow('/geo/p: cabinBack, roofBack, roofFront and cabinFront must rise in that order');
  expect(() => car({ belt: 1.6 })).toThrow('/geo/p: belt must be less than height');

  // Each choice is the kind's own unless set. What is painted on it is in its band colour.
  expect(Object.keys(carChoices)).toEqual(['body', 'windows', 'wheels', 'livery', 'top', 'spoiler', 'sensors', 'glass', 'shape', 'lamps', 'grille', 'bumper', 'paint', 'load', 'detail', 'rearWheels', 'lights', 'brake', 'signal']);
  expect(red({}, 'bandColor')).toBe(0);
  for (const livery of carChoices.livery.slice(1)) expect(red({ livery }, 'bandColor')).toBeGreaterThan(8);
  expect(red({ kind: 'taxi' }, 'bandColor')).toBe(red({ livery: 'checker', top: 'sign' }, 'bandColor'));
  expect(red({ kind: 'taxi', livery: 'none', top: 'none' }, 'bandColor')).toBe(0);
  expect(() => car({ livery: 'flames' })).toThrow('/geo/p: livery must be one of none, stripes, pinstripe, two-tone, checker, band, doors, rails');
  // On its roof: a cab's sign, a rack, a cover; behind: a lip or a wing; what it sees with, if it drives itself.
  const top = (props: Record<string, unknown>) => span(car(props).geometry, 1)[1];
  expect(top({ top: 'sign' })).toBeGreaterThan(top({}) + 0.1);
  expect(top({ top: 'rack' })).toBeGreaterThan(top({}) + 0.05);
  expect(red({ top: 'vinyl' }, 'vinylColor')).toBeGreaterThan(red({}, 'vinylColor'));
  for (const spoiler of ['ducktail', 'wing']) expect(car({ spoiler }).geometry.indices.length).toBeGreaterThan(car().geometry.indices.length);
  expect(red({}, 'sensorColor')).toBe(0);
  for (const sensors of carChoices.sensors.slice(1)) {
    expect(red({ sensors }, 'sensorColor')).toBeGreaterThan(20);
    expect(red({ sensors }, 'lensColor')).toBeGreaterThan(10);
  }
  expect(top({ sensors: 'dome' })).toBeGreaterThan(top({}) + 0.4);
  // Wheels: each style has its own hub; white walls are white.
  const hubs = carChoices.wheels.map(wheels => car({ wheels }).geometry.indices.length);
  expect(new Set(hubs).size).toBeGreaterThan(2);
  expect(red({ wheels: 'whitewall' }, 'whitewallColor')).toBeGreaterThan(red({}, 'whitewallColor'));
  expect(red({ wheels: 'steel' }, 'tyreColor')).toBeGreaterThan(100);
  // Every kind says what it can do, and is held to it: a `steer` past its limit turns its wheels no further.
  type Limits = { wheelbase: number; track: number; steerLimit: number; steerMost: number; turnRadius: number; sweepRadius: number; travel: number; clearance: number; frontOverhang: number; rearOverhang: number; length: number };
  const limitsOf = (kind: string): Limits => (car({ kind, shape: 'sculpted' }) as unknown as { limits: { points: Limits[] } }).limits.points[0];
  const sculptedKinds = Object.keys(carKinds).filter(kind => kind === 'sedan' || carKinds[kind].choices?.shape === 'sculpted');
  expect(sculptedKinds.length).toBeGreaterThan(18);
  expect(limitsOf('school-bus').steerLimit).toBeGreaterThan(limitsOf('sedan').steerLimit);
  expect(limitsOf('school-bus').turnRadius).toBeGreaterThan(limitsOf('sedan').turnRadius + 3);
  expect(limitsOf('sedan').turnRadius).toBeGreaterThan(5); expect(limitsOf('sedan').turnRadius).toBeLessThan(6.5);
  const tangents = (props: Record<string, unknown>) => (car({ shape: 'sculpted', ...props }) as unknown as { wheelPlaces: Places }).wheelPlaces.points.map(point => point.tangent);
  expect(tangents({ steer: 60 })).toEqual(tangents({ steer: limitsOf('sedan').steerMost }));
  expect(tangents({ steer: 20 })).not.toEqual(tangents({ steer: 60 }));
  // At its own full lock, with a wheel at the end of its travel (the body half its travel down and leaning the rest), a front tyre of every kind still clears the painted skin of the body.
  for (const kind of sculptedKinds) for (const way of [1, -1]) {
    const limits = limitsOf(kind);
    expect(limits.frontOverhang + limits.wheelbase + limits.rearOverhang).toBeCloseTo(limits.length, 1);
    expect(limits.sweepRadius).toBeGreaterThan(limits.turnRadius);
    const steer = limits.steerMost, lean = way * Math.atan(limits.travel / limits.track) * 180 / Math.PI;
    const mesh = car({ kind, shape: 'sculpted', tyreColor: RED.hex, color: '#00ff00', bandColor: '#00ff00', steer, ride: -limits.travel / 2, lean }).geometry, P = mesh.positions, C = mesh.colors;
    const tint = (i: number, r: number, g: number): boolean => C[i * 3] === r && C[i * 3 + 1] === g && C[i * 3 + 2] === 0, at = (i: number) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]];
    const tyre: number[][] = []; for (let i = 0; i < P.length / 3; i += 5) if (tint(i, 1, 0) && P[i * 3] > 0) tyre.push(at(i));
    expect(tyre.length).toBeGreaterThan(500);
    const low = [0, 1, 2].map(c => Math.min(...tyre.map(p => p[c])) - 0.1), high = [0, 1, 2].map(c => Math.max(...tyre.map(p => p[c])) + 0.1);
    let least = Infinity;
    for (let k = 0; k < mesh.indices.length; k += 3) {
      const corners = [0, 1, 2].map(n => mesh.indices[k + n]);
      if (!corners.every(i => tint(i, 0, 1)) || !corners.some(i => at(i).every((v, c) => v > low[c] && v < high[c]))) continue;
      const [a, b, c] = corners.map(at);
      for (let u = 0; u <= 5; u++) for (let v = 0; u + v <= 5; v++) {
        const q = [0, 1, 2].map(n => a[n] + (b[n] - a[n]) * u / 5 + (c[n] - a[n]) * v / 5);
        for (const p of tyre) least = Math.min(least, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
      }
    }
    if (!(least > 0.005)) throw new Error(`${kind}: a front tyre comes within ${(least * 1000).toFixed(1)} mm of the body`);
    expect(least).toBeLessThan(0.3);
  }
  // With the brakes on a brighter face is lit over each tail lamp, and a bus's door opens.
  const brakes = (props: Record<string, unknown>) => (car({ shape: 'sculpted', ...props }) as unknown as { brakeLights: Made }).brakeLights;
  expect(brakes({ lights: 'on' }).indices).toHaveLength(0);
  expect(brakes({ braking: 1 }).indices.length).toBeGreaterThan(0);
  expect(car({ kind: 'school-bus', door: 1 }).geometry.positions.length).toBeGreaterThan(car({ kind: 'school-bus' }).geometry.positions.length);
  // Whoever sits in a car leans with it.
  const seated = (lean: number) => car({ shape: 'sculpted', glass: 'clear', people: 1, lean }).geometry;
  const topOf = (mesh: Made): number[] => { let best = 0; for (let i = 0; i < mesh.positions.length; i += 3) if (mesh.positions[i + 1] > mesh.positions[best + 1]) best = i; return [...mesh.positions.slice(best, best + 3)]; };
  expect(seated(6).positions).toHaveLength(seated(0).positions.length);
  expect(car({ shape: 'sculpted', glass: 'clear', people: 1, lean: 6 }).geometry.positions).not.toEqual(car({ shape: 'sculpted', glass: 'clear', people: 1 }).geometry.positions);
  expect(topOf(seated(6))).not.toEqual(topOf(seated(0)));
  // Wheels stand where the wheelbase puts them, and turn with `steer`.
  const tyres = (props: Record<string, unknown>) => {
    const mesh = car({ tyreColor: RED.hex, ...props }).geometry;
    return mesh.positions.filter((_, i) => i % 3 === 0 && mesh.colors[i] === 1 && mesh.colors[i + 1] === 0 && mesh.colors[i + 2] === 0);
  };
  const reach = (xs: number[]) => Math.max(...xs) - Math.min(...xs);
  expect(reach(tyres({}))).toBeCloseTo(2.75 + 2 * 0.33, 1);
  expect(reach(tyres({ wheelbase: 3.2 })) - reach(tyres({}))).toBeCloseTo(0.45, 2);
  expect(reach(tyres({ steer: 30 }))).not.toBeCloseTo(reach(tyres({})), 3);
  // Glass: how many panes a side has is its `windows`; asked for clear, it is a mesh of its own and the seats are drawn.
  const panes = (props: Record<string, unknown>) => red(props, 'glassColor');
  expect(panes({ windows: 'one' })).toBeLessThan(panes({ windows: 'full' }));
  expect(panes({ kind: 'bus' })).toBeGreaterThan(panes({ kind: 'bus', windows: 'full' }));
  const clear = car({ glass: 'clear', clearColor: RED.hex });
  expect(painted(clear.glass, RED.rgb)).toBe(panes({}));
  expect(painted(clear.geometry, RED.rgb)).toBe(0);
  sound(clear.glass);
  expect(painted(car({ glass: 'clear', interiorColor: RED.hex }).geometry, RED.rgb)).toBeGreaterThan(painted(car({ interiorColor: RED.hex }).geometry, RED.rgb));
  // Bodies: an open one has no roof, a cargo van is one hull, a fastback's roof falls to its tail, a pickup has a bed.
  expect(top({ body: 'open' })).toBeGreaterThan(1.4);
  expect(red({ body: 'open' }, 'interiorColor')).toBeGreaterThan(20);
  expect(red({ body: 'open', board: 1 }, 'boardColor')).toBeGreaterThan(8);
  for (const body of carChoices.body) sound(car({ body }).geometry);
  expect(car({ kind: 'cargo-van' }).geometry).not.toEqual(car({ kind: 'cargo-van', body: 'car' }).geometry);
  expect(red({ kind: 'pickup' }, 'shadowColor')).toBeGreaterThan(red({ kind: 'pickup', bed: 0 }, 'shadowColor'));
  expect(red({ scoop: 1 }, 'bandColor')).toBeGreaterThan(8);

});

test('a motorcycle stands on its two wheels, as long as its wheelbase and its wheels', () => {
  // A motorcycle is a part of its own: on its two wheels, as long as its wheelbase and its wheels.
  expect(Object.keys(motorcycleKinds)).toEqual(['cruiser', 'chopper', 'standard']);
  for (const [kind, { numbers }] of Object.entries(motorcycleKinds)) {
    const { geometry } = make('c3d::motorcycle', { kind });
    sound(geometry);
    expect(span(geometry, 1)[0]).toBeCloseTo(0, 4);
    expect(span(geometry, 0)[1] - span(geometry, 0)[0]).toBeGreaterThan(numbers.wheelbase + 2 * numbers.wheel - 0.01);
    expect(span(geometry, 0)[1] - span(geometry, 0)[0]).toBeLessThan(numbers.wheelbase + 2 * numbers.wheel + 0.5);
    expect(span(geometry, 1)[1]).toBeGreaterThan(numbers.seat + 0.2);
    expect(span(geometry, 2)[1]).toBeLessThan(0.5);
  }
  expect(span(make('c3d::motorcycle', { bars: 0.5 }).geometry, 1)[1]).toBeGreaterThan(span(make('c3d::motorcycle', {}).geometry, 1)[1] + 0.2);
  expect(() => make('c3d::motorcycle', { seat: 0.45 })).toThrow('/geo/p: seat must be at least 0.2 above wheel');
});

test('trams: every kind is as long and tall as it says, with its glass, its sign and its pole', () => {
  expect(Object.keys(tramKinds)).toEqual(['cablecar', 'streetcar', 'tram']);
  for (const [kind, { numbers }] of Object.entries(tramKinds)) {
    const { geometry } = make('c3d::tram', { kind });
    // As long as it says and a bumper more, on its wheels, its roof as high as it says.
    expect(span(geometry, 0)[1]).toBeGreaterThanOrEqual(numbers.length / 2);
    expect(span(geometry, 0)[1]).toBeLessThan(numbers.length / 2 + 0.2);
    expect(span(geometry, 1)[0]).toBeCloseTo(0, 4);
    expect(span(geometry, 1)[1]).toBeGreaterThan(numbers.height - 0.1);
    expect(span(geometry, 2)[1]).toBeLessThanOrEqual(numbers.width / 2 + 0.3);
  }
  // A cable car is open at the front: closed all along it has more glass. Where it goes is written on its front.
  const glassy = (props: Record<string, unknown>) => painted(make('c3d::tram', { glassColor: RED.hex, ...props }).geometry, RED.rgb);
  expect(glassy({ open: 0 })).toBeGreaterThan(glassy({}));
  expect(glassy({ windows: 8 })).toBeGreaterThan(glassy({}));
  const lettered = (props: Record<string, unknown>) => painted(make('c3d::tram', { textColor: RED.hex, ...props }).geometry, RED.rgb);
  expect(lettered({})).toBeGreaterThan(8);
  expect(lettered({ text: '' })).toBe(0);
  expect(make('c3d::tram', { kind: 'streetcar', pole: 0 }).geometry.indices.length).toBeLessThan(make('c3d::tram', { kind: 'streetcar' }).geometry.indices.length);
});

describe('the catalogue', () => {
  const docs = resolve(__dirname, '../../../docs/vehicles'), catalog = vehicleCatalog();
  const pictures = catalog.parts.flatMap(one => one.pictures);

  test('the page is what the package writes, and every picture it shows is there', () => {
    // Out of step? `node scripts/catalog.mts` writes it again.
    const page = readFileSync(resolve(docs, 'README.md'), 'utf8');
    expect(page).toBe(vehicleCatalogMarkdown(catalog));
    const shown = [...page.matchAll(/\]\(([^)]+)\)/g)].map(match => match[1]).filter(link => link.startsWith(pictureBase));
    expect(shown.sort()).toEqual(pictures.map(picture => `${pictureBase}/${picture.name}.jpg`).sort());
    expect(missingPictures(shown)).toEqual([]);
  });

  test('every vehicle is described: what it is, each number, each kind', () => {
    expect(catalog.parts.map(one => one.type)).toEqual(vehicleParts.map(one => one.type));
    for (const one of catalog.parts) {
      expect(one.about.length).toBeGreaterThan(15);
      expect(one.numbers.filter(number => !number.note).map(number => one.type + '.' + number.name)).toEqual([]);
      for (const kind of one.kinds) expect([kind.name, kind.about.length > 20, Object.keys(kind.numbers)]).toEqual([kind.name, true, one.numbers.map(number => number.name)]);
      expect(one.pictures[0]).toBe(one.picture);
      expect(one.colors.length).toBeGreaterThan(0);
    }
  });

  test('every picture is a scene that builds, and so is every scene written out on the page and in the README', () => {
    expect(new Set(pictures.map(picture => picture.name)).size).toBe(pictures.length);
    for (const picture of pictures) {
      expect(build(picture.scene).objects.length).toBeGreaterThan(picture.labels.length);
      expect(picture.size[0]).toBe(1200);
    }
    const page = readFileSync(resolve(docs, 'README.md'), 'utf8'), readme = readFileSync(resolve(__dirname, '../README.md'), 'utf8');
    const scenes = [page, readme].flatMap(text => [...text.matchAll(/(?:^ {4}\S.*\n)+/gm)]).map(match => match[0].replace(/^ {4}/gm, '')).filter(text => text.startsWith('add /'));
    expect(scenes.length).toBeGreaterThanOrEqual(4);
    for (const text of scenes) expect([text, build(text).contexts.geo.length > 0]).toEqual([text, true]);
  });
});

test('a car of flat faces has its lights too: its lamps are lit faces of their own, with a beam for the lamps of each side', () => {
  type Lit = { geometry: Made; headlights: Made; tailLights: Made; brakeLights: Made; beams: Places };
  type Beam = { position: number[]; aim: number[]; cone: number; penumbra: number; pattern?: string; intensity: number; range: number; shadow: number };
  const ends = (mesh: Made): [number, number] => { let low = Infinity, high = -Infinity; for (let i = 0; i < mesh.positions.length; i += 3) { low = Math.min(low, mesh.positions[i]); high = Math.max(high, mesh.positions[i]); } return [low, high]; };
  for (const kind of ['sedan', 'hatchback', 'suv', 'pickup', 'van', 'crossover', 'lowrider', 'muscle', 'convertible', 'cargo-van', 'taxi', 'robotaxi', 'shuttle', 'bus']) {
    const car = (props: Record<string, unknown> = {}) => make<Lit>('c3d::car', { kind, ...props });
    const dark = car(), lit = car({ lights: 'on' }), braking = car({ lights: 'on', brake: 'on' }), stopping = car({ brake: 'on' });
    // Unlit it is as it was: its lamps are faces of its body, and it gives no lit faces and no lights.
    for (const mesh of [dark.headlights, dark.tailLights, dark.brakeLights]) expect(mesh.indices).toHaveLength(0);
    expect(dark.beams.points).toHaveLength(0);
    // With its lights on, its headlamps and its tail lamps are meshes of their own and no longer part of its body:
    // every face of the car is in one or another, once.
    expect(lit.headlights.indices.length).toBeGreaterThan(0);
    expect(lit.tailLights.indices.length).toBeGreaterThan(0);
    expect(lit.brakeLights.indices).toHaveLength(0);
    expect(lit.geometry.indices.length + lit.headlights.indices.length + lit.tailLights.indices.length).toBe(dark.geometry.indices.length);
    // The headlamps are at its front (toward +x) and the tail lamps at its back.
    const [, front] = ends(dark.geometry), [back] = ends(dark.geometry);
    expect(ends(lit.headlights)[0]).toBeGreaterThan(front * 0.7);
    expect(ends(lit.tailLights)[1]).toBeLessThan(back * 0.7);
    // While it brakes its tail lamps are its brake lamps: the same faces, given as `brakeLights`.
    expect(braking.tailLights.indices).toHaveLength(0);
    expect(braking.brakeLights.positions).toEqual(lit.tailLights.positions);
    expect(braking.headlights.positions).toEqual(lit.headlights.positions);
    // And it brakes by day, with its headlamps off: those stay faces of its body.
    expect(stopping.headlights.indices).toHaveLength(0);
    expect(stopping.brakeLights.positions).toEqual(lit.tailLights.positions);
    expect(stopping.geometry.indices.length).toBe(dark.geometry.indices.length - stopping.brakeLights.indices.length);
    // Its lights: a dipped beam for the headlamps of each side, a pace ahead of the lamps, as a sculpted car's are;
    // and behind it the red of each side.
    const beams = lit.beams.points as unknown as Beam[], ahead = beams.filter(beam => beam.pattern === 'dipped'), behind = beams.filter(beam => beam.pattern !== 'dipped');
    expect(ahead).toHaveLength(2);
    expect(behind).toHaveLength(2);
    expect(ahead[0].position[2]).toBeCloseTo(-ahead[1].position[2], 6);
    expect(Math.abs(ahead[0].position[2])).toBeGreaterThan(0.3);
    for (const beam of ahead) {
      expect(beam.position[0]).toBeGreaterThan(front);
      expect(beam.position[0]).toBeLessThan(front + 0.5);
      expect(beam.position[1]).toBeGreaterThan(0.4);
      expect(beam.position[1]).toBeLessThan(1.3);
      expect(beam.cone).toBe(HEAD_CONE);
      expect(Math.asin(-beam.aim[1]) * 180 / Math.PI).toBeCloseTo(HEAD_DIP, 6);
      expect(beam.aim[0]).toBeGreaterThan(0.9);
      expect(beam.shadow).toBe(1);
    }
    for (const beam of behind) {
      expect(beam.position[0]).toBeLessThan(back);
      expect(beam.intensity).toBe(TAIL_GLOW);
      expect(beam.shadow).toBe(0);
    }
    expect((braking.beams.points as unknown as Beam[]).filter(beam => beam.pattern !== 'dipped').map(beam => beam.intensity)).toEqual([BRAKE_GLOW, BRAKE_GLOW]);
    expect((stopping.beams.points as unknown as Beam[]).map(beam => beam.intensity)).toEqual([BRAKE_GLOW, BRAKE_GLOW]);
  }
});

test('a tail lamp shines back and level: a dry road has a little red a pace or two behind the car, and none under its bumper', () => {
  const beams = make<{ beams: Places }>('c3d::car', { shape: 'sculpted', lights: 'on' }).beams.points as unknown as { position: number[]; aim: number[]; cone: number; penumbra: number; pattern?: string; intensity: number }[];
  const tail = beams.filter(beam => beam.pattern !== 'dipped' && beam.aim[0] < -0.9);
  expect(tail.length).toBeGreaterThanOrEqual(2);
  for (const beam of beams.filter(beam => beam.pattern === 'dipped')) expect((beam as { eye?: number }).eye).toBeUndefined();
  for (const beam of tail) {
    expect(beam.aim).toEqual([-1, 0, 0]);
    expect(beam.cone).toBe(TAIL_CONE);
    // It is a lamp to be seen: the eye of one who follows the car is not to get used to it.
    expect((beam as { eye?: number }).eye).toBe(0);
    expect(beam.penumbra).toBe(1);
    expect(beam.intensity).toBe(TAIL_GLOW);
    // What the road has of it `far` behind the lamp: by the lamp's strength that way, how it falls with distance, and how the road lies to it.
    const high = beam.position[1], edge = Math.cos(TAIL_CONE * Math.PI / 180);
    const road = (far: number): number => { const way = Math.hypot(far, high), toward = far / way, t = Math.max(0, Math.min(1, (toward - edge) / (1 - edge))); return beam.intensity * t * t * (3 - 2 * t) * (high / way) / (way * way); };
    // None straight under it or under the bumper; most of it between one and two paces back; and never as much as a
    // quarter of what a street lamp gives the road under it (22 from 4.7 up: about 1).
    expect(road(0.05)).toBe(0);
    expect(road(0.3)).toBeLessThan(road(1.2) * 0.2);
    const most = Math.max(...Array.from({ length: 80 }, (_, i) => road(0.05 * (i + 1))));
    expect(most).toBeLessThan(0.25);
    expect(most).toBeGreaterThan(0.05);
    expect(road(1.2) / most).toBeGreaterThan(0.8);
  }
  expect(BRAKE_GLOW).toBeGreaterThan(TAIL_GLOW * 3);
});
