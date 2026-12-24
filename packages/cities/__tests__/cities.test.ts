import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { buildings, evaluateRow } from '@constructive-3d/buildings';
import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';
import { type Made, withRealism } from '@constructive-3d/kit';
import { plants } from '@constructive-3d/plants';
import { streets } from '@constructive-3d/streets';
import { vehicles } from '@constructive-3d/vehicles';

import { cities, cityBuilt, cityCatalog, cityCatalogMarkdown, cityChoices, cityKinds, cityNodeTypes, cityParts, COUNTRY_FINE, COUNTRY_MOST, SIGNAL_CLEAR, STREET_FINISH } from '../dist/index.js';

const pictureBase = '../gallery/catalog/cities';
const gallery = [process.env.CONSTRUCTIVE3D_GALLERY, resolve(__dirname, '../../../docs/gallery')].map(dir => dir && resolve(dir, 'catalog/cities')).find(dir => dir && existsSync(dir));
const missingPictures = (shown: readonly string[]): string[] => (gallery ? shown.filter(link => !existsSync(resolve(gallery, link.slice(pictureBase.length + 1)))) : []);

const contexts = withRealism(cities(buildings(plants(streets(vehicles())))));
function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const build = (text: string) => value(evaluateFrame(value(compileScene({ path: '/s/s.c3d', text }, { contexts })), 0));
const refused = (text: string) => {
  const compiled = compileScene({ path: '/s/s.c3d', text }, { contexts });
  if ('diagnostics' in compiled) return compiled.diagnostics[0];
  const made = evaluateFrame(compiled.value, 0);
  return 'diagnostics' in made ? made.diagnostics[0] : undefined;
};
const sound = (mesh: Made): void => {
  expect(mesh.indices.length % 3).toBe(0);
  expect(mesh.positions.length).toBe(mesh.normals.length);
  expect(mesh.positions.length).toBe(mesh.colors.length);
  expect(mesh.positions.every(Number.isFinite) && mesh.colors.every(c => c >= 0 && c <= 1)).toBe(true);
  expect(mesh.indices.every(index => index < mesh.positions.length / 3)).toBe(true);
  for (let i = 0; i < mesh.normals.length; i += 3) expect(Math.abs(Math.hypot(mesh.normals[i], mesh.normals[i + 1], mesh.normals[i + 2]) - 1)).toBeLessThan(1e-4);
};
/** The height of a grid at a place, between its four nearest heights. */
const heightAt = (grid: { extent: readonly number[]; columns: number; rows: number; heights: number[] }, x: number, z: number): number => {
  const [x0, z0, x1, z1] = grid.extent, u = (x - x0) / (x1 - x0) * (grid.columns - 1), v = (z - z0) / (z1 - z0) * (grid.rows - 1);
  const i = Math.min(grid.columns - 2, Math.floor(u)), j = Math.min(grid.rows - 2, Math.floor(v)), f = u - i, g = v - j, at = j * grid.columns + i;
  return (grid.heights[at] * (1 - f) + grid.heights[at + 1] * f) * (1 - g) + (grid.heights[at + grid.columns] * (1 - f) + grid.heights[at + grid.columns + 1] * f) * g;
};

test('a city: every kind is land, a street and lots, each a sound mesh', () => {
  expect(cityNodeTypes().map(node => node.type)).toEqual(['c3d::city']);
  for (const kind of Object.keys(cityKinds)) {
    // A plan of several streets is some hundreds of houses, which the tests of a row look at: here its houses are left to one.
    const city = cityBuilt({ kind, ...(['grid', 'quarter'].includes(kind) && { build: 'lots' }) }, '/geo/city'), { width, depth } = cityKinds[kind].numbers;
    sound(city.land);
    sound(city.streets);
    expect(city.grid.extent).toEqual([-width / 2, -depth / 2, width / 2, depth / 2]);
    expect(city.grid.heights).toHaveLength(city.grid.columns * city.grid.rows);
    expect(city.lots.points.length).toBeGreaterThan(30);
    expect(city.trees.points.length).toBeGreaterThan(4);
    expect(city.lamps.points.length).toBeGreaterThan(2);
    expect(city.parking.points.length).toBeGreaterThan(4);
    // No lamp stands under a street tree: its crown would take the light.
    const apart = (a: readonly number[], b: readonly number[]): number => Math.hypot(a[0] - b[0], a[2] - b[2]);
    for (const lamp of city.lamps.points) expect(Math.min(...city.trees.points.map(tree => apart(lamp.position, tree.position)))).toBeGreaterThan(3.5);
  }
});

test('the road is no steeper than its grade, and the land is under it from curb to curb', () => {
  for (const kind of Object.keys(cityKinds)) {
    const city = cityBuilt({ kind }, '/geo/city'), { grade, road } = cityKinds[kind].numbers, route = city.route.vertices;
    for (let k = 1; k < route.length; k++) {
      const run = Math.hypot(route[k][0] - route[k - 1][0], route[k][2] - route[k - 1][2]);
      expect(Math.abs(route[k][1] - route[k - 1][1])).toBeLessThanOrEqual(grade * run + 1e-9);
    }
    for (let k = 4; k < route.length - 4; k += 7) {
      const [x, y, z] = route[k], ax = route[k + 1][0] - x, az = route[k + 1][2] - z, length = Math.hypot(ax, az);
      for (const across of [-road / 2, 0, road / 2]) expect(heightAt(city.grid, x + az / length * across, z - ax / length * across)).toBeLessThan(y);
    }
  }
});

test('a lot is level and clear: no two lie over one another, none lies in the road, and the land is under each', () => {
  const city = cityBuilt({}, '/geo/city'), { road, walk } = cityKinds.switchback.numbers, lots = city.lots.points, route = city.route.vertices;
  for (const [i, one] of lots.entries()) {
    const [x, y, z] = one.position, [width, deep] = one.lot!;
    expect(Math.hypot(one.side![0], one.side![2])).toBeCloseTo(1, 6);
    expect(heightAt(city.grid, x, z)).toBeLessThan(y);
    // Its middle is half its depth behind the sidewalk, or further on the outside of a bend.
    const nearest = Math.min(...route.map(point => Math.hypot(point[0] - x, point[2] - z)));
    expect(nearest).toBeGreaterThan(road / 2 + walk + deep / 2 - 0.5);
    for (const other of lots.slice(i + 1)) expect(Math.hypot(other.position[0] - x, other.position[2] - z)).toBeGreaterThan(Math.min(width, deep) - 0.5);
  }
  // Inside a bend there is no room for a lot: fewer lots than the road's two sides would hold.
  const length = route.slice(1).reduce((sum, point, k) => sum + Math.hypot(point[0] - route[k][0], point[2] - route[k][2]), 0);
  expect(lots.length).toBeLessThan(2 * length / cityKinds.switchback.numbers.lot);
});

test('its country is the heights of all its land: the town\'s own, and the country around it as it is drawn', () => {
  expect([COUNTRY_FINE, COUNTRY_MOST]).toEqual([20, 385]);
  const { width, depth } = cityKinds.grid.numbers;
  // With no country round it, they are the land's own heights.
  const alone = cityBuilt({ kind: 'grid', build: 'lots', around: 0 }, '/geo/city');
  expect(alone.country).toEqual(alone.grid);

  const city = cityBuilt({ kind: 'grid', build: 'lots', around: 6000, hills: 300 }, '/geo/city'), { country, grid, land } = city;
  // A square of heights over the circle the country ends at, no more of them than the most.
  const radius = Math.hypot(width / 2 + 6000, depth / 2 + 6000);
  expect(country.extent.map(part => Math.round(part))).toEqual([-radius, -radius, radius, radius].map(part => Math.round(part)));
  expect([country.columns, country.rows]).toEqual([COUNTRY_MOST, COUNTRY_MOST]);
  expect(country.heights).toHaveLength(country.columns * country.rows);
  expect(country.heights.every(Number.isFinite)).toBe(true);
  // The town's own grid does not reach out there: asked for a place in the country it says the height of its edge.
  // The country's heights are the land as it is drawn, to a unit or two at every corner of it past the town's edge,
  // where the town's grid is tens of units out: so what a scene stands on them stands on the ground.
  const positions = land.positions;
  let count = 0, off = 0, most = 0, edge = 0, low = Infinity, high = -Infinity;
  for (let at = 0; at < positions.length; at += 3) {
    const x = positions[at], y = positions[at + 1], z = positions[at + 2];
    if (Math.hypot(x - Math.min(width / 2, Math.max(-width / 2, x)), z - Math.min(depth / 2, Math.max(-depth / 2, z))) < 300) continue;
    const wrong = Math.abs(heightAt(country, x, z) - y);
    const u = Math.min(width / 2, Math.max(-width / 2, x)), v = Math.min(depth / 2, Math.max(-depth / 2, z));
    count++; off += wrong; most = Math.max(most, wrong); edge += Math.abs(heightAt(grid, Math.min(width / 2 - 1e-6, u), Math.min(depth / 2 - 1e-6, v)) - y);
    low = Math.min(low, y); high = Math.max(high, y);
  }
  expect(count).toBeGreaterThan(10000);
  // (Hills some hundreds of units high.)
  expect(high - low).toBeGreaterThan(250);
  expect(off / count).toBeLessThan(0.5);
  expect(most).toBeLessThan(5);
  expect(edge / count).toBeGreaterThan(20);
  // And inside the town they are the town's heights.
  const col = (COUNTRY_MOST - 1) / 2, middle = country.heights[col * country.columns + col];
  expect(middle).toBeCloseTo(heightAt(grid, 0, 0), 2);
});

test('the same seed is the same city, and another seed another', () => {
  const one = cityBuilt({ seed: 4 }, '/geo/city'), again = cityBuilt({ seed: 4 }, '/geo/city'), other = cityBuilt({ seed: 5 }, '/geo/city');
  expect(again.grid.heights).toEqual(one.grid.heights);
  expect(again.parking).toEqual(one.parking);
  expect(other.grid.heights).not.toEqual(one.grid.heights);
});

test('a cross street at each end adds to the street and moves nothing else', () => {
  const plain = cityBuilt({ kind: 'climb' }, '/geo/city'), none = cityBuilt({ kind: 'climb', cross: 0 }, '/geo/city'), crossed = cityBuilt({ kind: 'climb', cross: 6 }, '/geo/city');
  expect(none.streets).toEqual(plain.streets);
  expect(JSON.stringify(crossed.streets).length).toBeGreaterThan(JSON.stringify(plain.streets).length);
  // The same lots, houses, trees, lamps and parking.
  for (const key of ['sites', 'trees', 'lamps', 'parking'] as const) expect(crossed[key]).toEqual(plain[key]);
  // The same lots too, but for the four at the corners, which now have a side to the cross street: their houses
  // have windows there, and every other house is as it was.
  const corners = crossed.lots.points.filter(point => 'corner' in point);
  expect(corners.map(point => (point as unknown as { corner: number }).corner).sort()).toEqual([1, 1, 2, 2]);
  expect(crossed.lots.points.map(({ position, side, lot, attributes }) => ({ position, side, lot, attributes }))).toEqual(plain.lots.points.map(({ position, side, lot, attributes }) => ({ position, side, lot, attributes })));
  expect(plain.lots.points.some(point => 'corner' in point)).toBe(false);
  // The land is cut and filled to it, so its heights are not what they were.
  expect(crossed.grid.heights).not.toEqual(plain.grid.heights);
});

test('streets of a scene\'s own are a network: a junction where two cross and where one ends on another', () => {
  // The houses are left to a row (`build lots`): the streets, the lots and the places are what is looked at.
  const props = { kind: 'climb', width: 240, depth: 240, fall: 16, grade: 0.12, build: 'lots', routes: [[[0, 120], [0, -120]], { path: [[-120, 0], [120, 0]], name: 'MAIN ST', road: 9 }, [[60, 0], [60, 120]]] };
  const city = cityBuilt(props, '/geo/city');
  sound(city.streets);
  sound(city.land);
  // A crossroads and a street that ends on another: four ways in, and three. Six pieces of street between them and the land's edge.
  expect(city.junctions.points.map(point => point.attributes.arms).sort()).toEqual([3, 4]);
  expect(city.pieces).toHaveLength(6);
  // No piece is steeper than the grade, and each comes to its junction at the junction's height.
  const centres = city.junctions.points.map(point => point.position);
  for (const { vertices } of city.pieces) {
    for (let k = 1; k < vertices.length; k++) {
      const run = Math.hypot(vertices[k][0] - vertices[k - 1][0], vertices[k][2] - vertices[k - 1][2]);
      expect(Math.abs(vertices[k][1] - vertices[k - 1][1])).toBeLessThanOrEqual(0.12 * run + 1e-9);
    }
    for (const end of [vertices[0], vertices[vertices.length - 1]]) {
      const junction = centres.find(centre => Math.hypot(centre[0] - end[0], centre[2] - end[2]) < 12);
      if (junction) expect(end[1]).toBeCloseTo(junction[1], 9);
    }
  }
  // The lots of all the streets lie clear of every street and of one another.
  const lots = city.lots.points, all = city.pieces.flatMap(piece => piece.vertices);
  expect(lots.length).toBeGreaterThan(60);
  for (const [i, one] of lots.entries()) {
    const [x, , z] = one.position, [wide, deep] = one.lot!;
    // Its middle is half its depth behind its own street's sidewalk, and no part of it is in any street.
    expect(Math.min(...city.pieces[one.attributes.street].vertices.map(point => Math.hypot(point[0] - x, point[2] - z)))).toBeGreaterThan(7.5 / 2 + 2.6 + deep / 2 - 0.5);
    expect(Math.min(...all.map(point => Math.hypot(point[0] - x, point[2] - z)))).toBeGreaterThan(7.5 / 2 + 2.6 + wide / 2 - 0.5);
    for (const other of lots.slice(i + 1)) expect(Math.hypot(other.position[0] - x, other.position[2] - z)).toBeGreaterThan(Math.min(wide, deep) - 0.5);
  }
  expect(new Set(lots.map(lot => lot.attributes.lot)).size).toBe(lots.length);
  expect(new Set(lots.map(lot => lot.attributes.street)).size).toBeGreaterThan(3);
  // A house by a corner has a side to the other street.
  expect(lots.filter(point => 'corner' in point).length).toBeGreaterThanOrEqual(4);
  // What stands at a junction: a stop sign for each way in, the streets' names, a hydrant, a cover, drains.
  expect(city.signs.points).toHaveLength(7);
  expect(city.signs.points.every(point => (point as unknown as { kind: string }).kind === 'stop')).toBe(true);
  expect(city.names.points.map(point => (point as unknown as { text: string; cross: string })).some(({ text, cross }) => text === 'MAIN ST' || cross === 'MAIN ST')).toBe(true);
  expect([city.hydrants.points.length, city.covers.points.length]).toEqual([2, 2]);
  expect(city.drains.points.length).toBeGreaterThan(2);
  expect(cityBuilt({ ...props, control: 'signals' }, '/geo/city').signals.points).toHaveLength(7);
  // Each signal says which street of its junction it stands on: the two that face each other along the widest street
  // say 0, and those of the street across it say 1. Signals that go round take their turn by it.
  {
    const places = cityBuilt({ ...props, control: 'signals' }, '/geo/city').signals.points as unknown as { tangent: number[]; attributes: { junction: number; phase: number } }[];
    for (const place of places) expect([0, 1]).toContain(place.attributes.phase);
    expect(new Set(places.map(place => place.attributes.phase)).size).toBe(2);
    for (const a of places) for (const b of places) {
      if (a === b || a.attributes.junction !== b.attributes.junction) continue;
      // At one junction: ways in that lie along each other share a phase, and ways in that cross do not.
      const along = Math.abs(a.tangent[0] * b.tangent[0] + a.tangent[2] * b.tangent[2]);
      if (along > 0.95) expect(a.attributes.phase).toBe(b.attributes.phase);
      if (along < 0.3) expect(a.attributes.phase).not.toBe(b.attributes.phase);
    }
  }
  // A signal stands across its junction from the way in it faces, where one who waits looks: at a crossroads all four
  // do. A way in that ends on another street has nothing across from it, and its signal is at its own corner; and with
  // `signalSide near` every signal is.
  {
    type Stood = { position: number[]; tangent: number[]; side: number[]; attributes: { junction: number } };
    const sides = (signalSide?: string): Map<number, number[]> => {
      const built = cityBuilt({ ...props, control: 'signals', ...(signalSide && { signalSide }) }, '/geo/city'), centres = new Map((built.junctions.points as unknown as Stood[]).map(point => [point.attributes.junction, point.position]));
      const found = new Map<number, number[]>();
      for (const place of built.signals.points as unknown as Stood[]) {
        const centre = centres.get(place.attributes.junction)!, side = Math.sign((place.position[0] - centre[0]) * place.tangent[0] + (place.position[2] - centre[2]) * place.tangent[2]);
        found.set(place.attributes.junction, [...(found.get(place.attributes.junction) ?? []), side]);
        // Its arm reaches square to the way it faces, and it stands on a sidewalk: off the middle of its junction.
        expect(Math.abs(place.tangent[0] * place.side[0] + place.tangent[2] * place.side[2])).toBeLessThan(1e-9);
        expect(Math.hypot(place.position[0] - centre[0], place.position[2] - centre[2])).toBeGreaterThan(2);
      }
      return found;
    };
    const far = sides(), near = sides('near');
    expect([...sides('far')]).toEqual([...far]);
    for (const ways of near.values()) expect(new Set(ways)).toEqual(new Set([1]));
    for (const ways of far.values()) expect(ways.filter(side => side < 0)).toHaveLength(ways.length === 4 ? 4 : 2);
    expect([...far.values()].flat()).toHaveLength(7);
    // No two signals of a junction share a corner, and none of the city's own trees stands where its crown would hide one.
    for (const signalSide of ['far', 'near']) {
      const built = cityBuilt({ ...props, control: 'signals', signalSide }, '/geo/city'), stood = built.signals.points as unknown as Stood[];
      for (const a of stood) for (const b of stood) if (a !== b) expect(Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2])).toBeGreaterThan(1);
      expect(built.trees.points.length).toBeGreaterThan(0);
      for (const a of stood) for (const tree of built.trees.points) expect(Math.hypot(a.position[0] - tree.position[0], a.position[2] - tree.position[2])).toBeGreaterThanOrEqual(SIGNAL_CLEAR - 1e-9);
    }
    expect(SIGNAL_CLEAR).toBe(5);
  }
  expect(() => cityBuilt({ ...props, control: 'signals', signalSide: 'middle' }, '/geo/city')).toThrow('signalSide must be one of far, near');
  expect(cityBuilt({ ...props, control: 'none' }, '/geo/city').signs.points).toHaveLength(0);
  // Each crossing is painted its own way, and paint that is not worn is all one white.
  const painted = (crossing: string): number => cityBuilt({ ...props, crossing }, '/geo/city').streets.indices.length;
  expect(painted('none')).toBeLessThan(painted('lines'));
  expect(painted('lines')).toBeLessThan(painted('ladder'));
  // One street given as `routes` is the street given as `route`.
  const path = [[-110, 60], [-20, 60], [30, 10], [30, -50], [110, -70]];
  expect(cityBuilt({ routes: [path], build: 'lots' }, '/geo/city').streets).toEqual(cityBuilt({ route: path, build: 'lots' }, '/geo/city').streets);
  // What is wrong with streets is said.
  expect(() => cityBuilt({ routes: [[[0, 100], [0, -100]], [[-100, -40], [100, 40]], [[-100, -52], [100, 28]]], width: 240, depth: 240 }, '/geo/city')).toThrow(/too close together/);
  expect(() => cityBuilt({ routes: [[[0, 100], [0, -100]], [[-30, 100], [30, -100]]], width: 240, depth: 240 }, '/geo/city')).toThrow(/too sharp an angle/);
  expect(() => cityBuilt({ routes: [[[0, 0]]] }, '/geo/city')).toThrow(/routes\[0\] must be a list of 2 to 400 places/);
});

test('the kinds that are plans of streets: blocks on a hill, and a quarter that grew', () => {
  const grid = cityBuilt({ kind: 'grid', build: 'lots' }, '/geo/city'), quarter = cityBuilt({ kind: 'quarter', build: 'lots' }, '/geo/city');
  expect(grid.junctions.points.map(point => point.attributes.arms)).toEqual(Array.from({ length: 9 }, () => 4));
  expect(quarter.junctions.points.map(point => point.attributes.arms).sort()).toEqual([3, 3, 3, 4]);
  // The streets up the hill have the lots; a cross street runs past the sides of their corner houses.
  expect(grid.lots.points.length).toBeGreaterThan(150);
  // Corners have shops and flats, most of a side of a block is of one kind, and some back yards have a tree.
  const said = grid.lots.points as unknown as { kind?: string; floors?: number; params?: { shop?: number }; corner?: number }[];
  expect(said.filter(lot => lot.params?.shop === 1).length).toBeGreaterThan(2);
  expect(said.filter(lot => lot.params?.shop === 1).every(lot => lot.corner !== undefined && lot.kind === 'edwardian')).toBe(true);
  expect(said.filter(lot => lot.kind !== undefined).length).toBeGreaterThan(said.length / 2);
  expect(grid.gardenTrees.points.length).toBeGreaterThan(20);
  // The land goes on past its edge: it is wider than the grid of heights.
  const xs = grid.land.positions.filter((_, i) => i % 3 === 0);
  expect(Math.max(...xs)).toBeGreaterThan(grid.grid.extent[2] + 1000);
  // And the town goes on past it: roads beyond the edge, none of them on the land itself, and lots along them that
  // are lots as the land's are, each numbered on from the land's and saying that it is beyond.
  sound(grid.outskirts);
  expect(grid.outskirts.indices.length / 3).toBeGreaterThan(500);
  const outer = grid.lots.points.filter(lot => lot.attributes.outskirt === 1), inner = grid.lots.points.filter(lot => lot.attributes.outskirt === undefined);
  expect(outer.length).toBeGreaterThan(40);
  for (const lot of outer) {
    const [x, , z] = lot.position;
    expect(x < grid.grid.extent[0] || x > grid.grid.extent[2] || z < grid.grid.extent[1] || z > grid.grid.extent[3]).toBe(true);
    expect(lot.attributes.order).toBeGreaterThanOrEqual(inner.length);
  }
  expect(grid.gardenTrees.points.some(tree => tree.attributes.outskirt === 1)).toBe(true);
  const none = cityBuilt({ kind: 'grid', build: 'lots', outskirts: 0 }, '/geo/city');
  expect(none.lots.points.map(lot => lot.position)).toEqual(inner.map(lot => lot.position));
  const [x0, z0, x1, z1] = grid.grid.extent, p = grid.outskirts.positions;
  for (let i = 0; i < p.length; i += 3) expect(p[i] < x0 + 0.01 || p[i] > x1 - 0.01 || p[i + 2] < z0 + 0.01 || p[i + 2] > z1 - 0.01).toBe(true);
  expect(cityBuilt({ kind: 'grid', build: 'lots', outskirts: 0 }, '/geo/city').outskirts.indices).toHaveLength(0);
  // A plain street has none of this.
  const plain = cityBuilt({ kind: 'climb', build: 'lots' }, '/geo/city');
  expect((plain.lots.points as unknown as { kind?: string }[]).some(lot => lot.kind !== undefined)).toBe(false);
  expect([plain.gardenTrees.points.length, plain.junctions.points.length, plain.signs.points.length, plain.outskirts.indices.length]).toEqual([0, 0, 0, 0]);
});

test('the country round a city ends at one distance all round, with far hills where they are asked for', () => {
  const furthest = (land: Made): number[] => {
    let most = 0;
    for (let i = 0; i < land.positions.length; i += 3) most = Math.max(most, Math.hypot(land.positions[i], land.positions[i + 2]));
    const rim: number[] = [];
    for (let i = 0; i < land.positions.length; i += 3) if (Math.hypot(land.positions[i], land.positions[i + 2]) > most * 0.999) rim.push(i / 3);
    return rim;
  };
  const flat = cityBuilt({ kind: 'climb', around: 30000 }, '/geo/city').land, hilly = cityBuilt({ kind: 'climb', around: 30000, hills: 300 }, '/geo/city').land;
  sound(flat);
  sound(hilly);
  // No corner: the last ring is a circle, as many places as the land has round its edge.
  const rim = furthest(flat);
  expect(rim.length).toBeGreaterThan(100);
  expect(Math.hypot(flat.positions[rim[0] * 3], flat.positions[rim[0] * 3 + 2])).toBeGreaterThan(30000);
  // The hills stand past the town and not in it, and no ring is so wide as to step over one.
  const top = (land: Made, from: number, to: number): number => {
    let most = -Infinity;
    for (let i = 0; i < land.positions.length; i += 3) { const r = Math.hypot(land.positions[i], land.positions[i + 2]); if (r >= from && r < to) most = Math.max(most, land.positions[i + 1]); }
    return most;
  };
  expect(top(hilly, 3000, 30000) - top(flat, 3000, 30000)).toBeGreaterThan(120);
  expect(Math.abs(top(hilly, 0, 300) - top(flat, 0, 300))).toBeLessThan(0.01);
  expect(hilly.positions.length).toBe(flat.positions.length);
  // Two places next to one another on a ring past the town lie the same way, where there are no hills: no roll of the ground is drawn where
  // the rings are too wide for it, which would be a streak.
  const at = (i: number): number => Math.hypot(flat.positions[i * 3], flat.positions[i * 3 + 2]);
  let pairs = 0;
  for (let i = 0; i + 1 < flat.positions.length / 3; i++) {
    if (at(i) < 1500 || at(i) > 2500 || Math.abs(at(i + 1) - at(i)) > 60) continue;
    const dot = flat.normals[i * 3] * flat.normals[i * 3 + 3] + flat.normals[i * 3 + 1] * flat.normals[i * 3 + 4] + flat.normals[i * 3 + 2] * flat.normals[i * 3 + 5];
    expect(dot).toBeGreaterThan(0.9995);
    pairs++;
  }
  expect(pairs).toBeGreaterThan(100);
});

test('cars stand in the curb that is free: each space in a stretch of free curb, no two over one another', () => {
  for (const props of [{ kind: 'climb', cars: 1, build: 'lots' }, { kind: 'grid', cars: 1, build: 'lots' }]) {
    const city = cityBuilt(props, '/geo/city'), spaces = city.parking.points, curbs = city.curbs.points;
    expect(spaces.length).toBeGreaterThan(10);
    const same = (a: { attributes: Record<string, number> }, b: { attributes: Record<string, number> }): boolean => a.attributes.way === b.attributes.way && a.attributes.street === b.attributes.street;
    for (const [i, space] of spaces.entries()) {
      expect([3.2, 4.6, 5.2, 5.9]).toContain(space.attributes.length);
      expect(curbs.some(curb => same(curb, space) && Math.abs(space.attributes.station - curb.attributes.station) <= (curb.attributes.length - space.attributes.length) / 2 + 0.01)).toBe(true);
      for (const other of spaces.slice(i + 1)) if (same(other, space)) expect(Math.abs(other.attributes.station - space.attributes.station)).toBeGreaterThanOrEqual((other.attributes.length + space.attributes.length) / 2 - 0.01);
    }
    // With fewer cars, the same spaces, some of them empty.
    const fewer = cityBuilt({ ...props, cars: 0.4 }, '/geo/city').parking.points;
    expect(fewer.length).toBeLessThan(spaces.length);
    for (const space of fewer) expect(spaces).toContainEqual(space);
    expect(cityBuilt({ ...props, cars: 0 }, '/geo/city').curbs).toEqual(city.curbs);
  }
});

test('cars parked as people park: off the line a little, askew a little, unevenly apart, wheels turned to the curb on a hill, and none out of its space', () => {
  const props = { kind: 'climb', cars: 1, build: 'lots' };
  const neat = cityBuilt(props, '/geo/city').parking.points, loose = cityBuilt({ ...props, neat: 0 }, '/geo/city').parking.points;
  // Neat is what a city is unless it is told otherwise, and less neat it has as many cars, of the same lengths.
  expect(cityBuilt({ ...props, neat: 1 }, '/geo/city').parking.points).toEqual(neat);
  expect(loose.map(car => car.attributes.length)).toEqual(neat.map(car => car.attributes.length));
  const flat = (v: readonly number[]): number => Math.hypot(v[0], v[2]);
  // On the inside of a bend two cars are nearer each other than their spaces are long, however they are parked: by this share at most.
  const row = (a: { attributes: Record<string, unknown> }, b: { attributes: Record<string, unknown> }): boolean => a.attributes.way === b.attributes.way && a.attributes.street === b.attributes.street;
  const between = (a: typeof neat[number], b: typeof neat[number]): number => Math.hypot(b.position[0] - a.position[0], b.position[2] - a.position[2]);
  let bend = 1;
  for (const [i, car] of neat.entries()) for (const other of neat.slice(i + 1)) if (row(car, other)) bend = Math.min(bend, between(car, other) / (((other.attributes.length as number) + (car.attributes.length as number)) / 2));
  expect(bend).toBeGreaterThan(0.8);
  const gaps = new Set<number>();
  let askew = 0, turned = 0;
  for (const [i, car] of loose.entries()) {
    const was = neat[i], side = car.side as number[], along = car.tangent as number[], wasAlong = was.tangent as number[];
    // Off the line by no more than 0.15 m, and along its space by little.
    const moved = [car.position[0] - was.position[0], 0, car.position[2] - was.position[2]], across = moved[0] * (was.side as number[])[0] + moved[2] * (was.side as number[])[2];
    expect(Math.abs(across)).toBeLessThanOrEqual(0.151);
    // Askew by no more than 2.5 degrees, its side still square to it.
    const turn = Math.acos(Math.min(1, (along[0] * wasAlong[0] + along[2] * wasAlong[2]) / (flat(along) * flat(wasAlong)))) * 180 / Math.PI;
    expect(turn).toBeLessThanOrEqual(2.51);
    expect(along[0] * side[0] + along[2] * side[2]).toBeCloseTo(0, 9);
    askew = Math.max(askew, turn);
    // Its wheels: straight on the level; on a hill toward the curb (to its right) facing down, and away from it facing up.
    const steer = car.attributes.steer as number, faces = along[1];
    if (Math.abs(car.attributes.slope as number) <= 0.03) expect(steer).toBe(0);
    else if (steer !== 0) { expect(Math.sign(steer)).toBe(faces < 0 ? -1 : 1); expect(Math.abs(steer)).toBeGreaterThanOrEqual(22); expect(Math.abs(steer)).toBeLessThanOrEqual(30); turned++; }
    // No two in one row nearer than their spaces let them be, less the little each may have moved.
    for (const other of loose.slice(i + 1)) if (row(car, other)) {
      const apart = between(car, other);
      expect(apart).toBeGreaterThanOrEqual(((other.attributes.length as number) + (car.attributes.length as number)) / 2 * bend - 0.25);
      gaps.add(Math.round(apart * 20));
    }
  }
  expect(askew).toBeGreaterThan(1.5);
  expect(turned).toBeGreaterThan(loose.length / 4);
  expect(gaps.size).toBeGreaterThan(10);
  // Parked neatly their wheels are turned as well: that is how a car is left on a hill.
  expect(neat.filter(car => car.attributes.steer !== 0).length).toBeGreaterThan(neat.length / 4);
});

test('settings: sides, a route of its own, the houses and the places', () => {
  const both = cityBuilt({ kind: 'crescent' }, '/geo/city'), left = cityBuilt({ kind: 'crescent', sides: 'left' }, '/geo/city');
  expect(left.lots.points.length).toBeLessThan(both.lots.points.length);
  expect(left.lots.points.length).toBeGreaterThan(10);
  const own = cityBuilt({ route: [[-110, 60], [-20, 60], [30, 10], [30, -50], [110, -70]] }, '/geo/city');
  expect(own.route.vertices[0].filter((_, i) => i !== 1)).toEqual([-110, 60]);
  expect(own.lots.points.length).toBeGreaterThan(20);
  const bare = cityBuilt({ trees: 0, lamps: 0, cars: 0 }, '/geo/city');
  expect([bare.trees.points, bare.lamps.points, bare.parking.points].map(points => points.length)).toEqual([0, 0, 0]);
  // A car at the curb is the right way up: its side, its nose and the upright make a right hand.
  for (const car of cityBuilt({ kind: 'climb' }, '/geo/city').parking.points) {
    const [tx, , tz] = car.tangent!, [sx, , sz] = car.side!;
    expect(sz * tx - sx * tz).toBeGreaterThan(0.9);
  }
  const shops = cityBuilt({ kind: 'crescent', houses: ['edwardian'], params: { shop: 1, awning: 1.1 }, detail: 'full' }, '/geo/city');
  const plain = cityBuilt({ kind: 'crescent', houses: ['edwardian'], detail: 'full' }, '/geo/city');
  const triangles = (row: unknown): number => (row as { geometries: { geometry: Made }[] }).geometries.reduce((sum, one) => sum + one.geometry.indices.length / 3, 0);
  expect(triangles(shops.houses)).not.toBe(triangles(plain.houses));
});

test('in a scene: a city gives geometry, glass and places, and a ground lies on its grid', () => {
  const frame = build(`add /geo/hill city
set kind crescent
set definition {"numbers": {"road": 9}, "choices": {"lines": "dashed"}}
add geo
name hill
connect /geo/hill/geometry /obj/hill/geometry
add /geo/tree plant
set kind tree
add /geo/trees copy
set orient none
set instances on
connect /geo/hill/trees /geo/trees/points
connect /geo/tree/geometry /geo/trees/geometry
add /geo/row buildingRow
set kinds ["georgian"]
set variety 2
connect /geo/hill/lots /geo/row/points
`) as unknown as { contexts: { geo: { path: string; outputs: Record<string, unknown> }[] } };
  const node = (path: string) => frame.contexts.geo.find(one => one.path === path)!.outputs;
  expect(Object.keys(node('/geo/hill')).sort()).toEqual(['country', 'covers', 'curbs', 'drains', 'gardenTrees', 'geometry', 'glass', 'grid', 'houses', 'hydrants', 'junctions', 'lamps', 'land', 'lots', 'names', 'outskirts', 'parking', 'pieces', 'route', 'shoplights', 'signals', 'signs', 'sites', 'streets', 'trees', 'yards']);
  expect((node('/geo/hill').geometry as { geometries: unknown[] }).geometries).toHaveLength(4);
  expect((node('/geo/trees').geometry as { kind: string }).kind).toBeDefined();
  expect((node('/geo/row').geometry as { geometries: unknown[] }).geometries.length).toBeGreaterThan(0);
});

test('every place carries data, and a house stands where its site says', () => {
  const city = cityBuilt({ detail: 'full' }, '/geo/city'), { lot, gap, house } = cityKinds.switchback.numbers;
  for (const places of [city.lots, city.sites, city.trees, city.lamps, city.parking]) {
    for (const point of places.points) {
      expect(Number.isSafeInteger(point.attributes.seed) && point.attributes.seed > 0).toBe(true);
      expect(Math.abs(point.attributes.way)).toBe(1);
      expect(point.attributes.station).toBeGreaterThanOrEqual(0);
    }
  }
  expect(new Set(city.sites.points.map(point => point.attributes.seed)).size).toBeGreaterThan(city.sites.points.length * 0.95);
  expect(city.sites.points.every(point => point.attributes.width === lot - gap && point.attributes.depth === house)).toBe(true);
  // The row's own houses stand at the sites: each of its copies is at one of them.
  const drawn = (city.houses as { geometries: { matrices: number[] }[] }).geometries.flatMap(one => Array.from({ length: one.matrices.length / 16 }, (_, i) => [one.matrices[i * 16 + 12], one.matrices[i * 16 + 13], one.matrices[i * 16 + 14]]));
  expect(drawn).toHaveLength(city.sites.points.length);
  for (const [x, y, z] of drawn) expect(Math.min(...city.sites.points.map(({ position }) => Math.hypot(position[0] - x, position[1] - y, position[2] - z)))).toBeLessThan(1e-6);
});

test('copy makes a house at every site from the data of the site, a car at every space, and each different one once', () => {
  const frame = build(`add /geo/hill city
set kind crescent
add /geo/lots attributeRandom
set seed 3
set attributes [{"name": "kind", "type": "choice", "choices": ["victorian", "edwardian"]}, {"name": "sort", "type": "integer", "min": 1, "max": 2}]
connect /geo/hill/sites /geo/lots/points
add /geo/houses copy
set instances on
set type building
set props {"detail": "panels"}
set bind {"seed": "sort", "kind": "kind", "width": "width", "depth": "depth"}
connect /geo/lots/points /geo/houses/points
add /geo/cars copy
set instances on
set type car
set props {"realism": "fine"}
set points [{"position": [0, 0, 0], "kind": "taxi"}, {"position": [6, 0, 0], "attributes": {"kind": "van"}}, [12, 0, 0]]
set bind {"kind": "kind"}
`) as unknown as { contexts: { geo: { path: string; outputs: Record<string, unknown> }[] } };
  const node = (path: string) => frame.contexts.geo.find(one => one.path === path)!.outputs;
  type Drawn = { kind: string; geometries: { kind: string; matrices: number[]; geometry: Made & { surface?: string } }[] };
  const houses = node('/geo/houses').geometry as Drawn, glass = node('/geo/houses').glass as Drawn, sites = (node('/geo/hill').sites as { points: unknown[] }).points.length;
  // Two kinds and two seeds: four different houses, drawn at every site between them, each with its glass.
  const places = new Set(houses.geometries.map(one => one.matrices.length));
  expect(new Set(houses.geometries.map(one => one.matrices.join())).size).toBe(4);
  expect([...new Set(houses.geometries.map(one => one.matrices.join()))].reduce((sum, one) => sum + one.split(',').length / 16, 0)).toBe(sites);
  expect(places.size).toBeGreaterThan(0);
  expect(glass.geometries.length).toBeGreaterThanOrEqual(4);
  for (const one of houses.geometries) sound(one.geometry);
  // A word from the point itself, from its attributes, or left to the node.
  const cars = node('/geo/cars').geometry as Drawn;
  expect(new Set(cars.geometries.map(one => one.matrices.join())).size).toBe(3);
});

test('a row given a city\'s lots stands the city\'s own houses, each on its own lot in whatever order the lots come', () => {
  const props = { kind: 'crescent', width: 120, depth: 100, long: 60, detail: 'panels', variety: 3, cars: 0 };
  const whole = cityBuilt(props, '/geo/city'), bare = cityBuilt({ ...props, build: 'lots' }, '/geo/city');
  const empty = { kind: 'merge', geometries: [] };
  expect([bare.houses, bare.glass, bare.yards]).toEqual([empty, empty, empty]);
  // Everything that is not a house is as it was: the street with its dropped curbs, the land and every place.
  expect(bare.streets).toEqual(whole.streets);
  expect(bare.land).toEqual(whole.land);
  for (const name of ['sites', 'trees', 'lamps'] as const) expect(bare[name]).toEqual(whole[name]);
  expect(bare.lots.points).toEqual(whole.lots.points);
  // A lot has a number of its own and a place in the order of building.
  const lots = bare.lots.points;
  expect(lots.length).toBeGreaterThan(8);
  expect(new Set(lots.map(lot => lot.attributes.lot)).size).toBe(lots.length);
  expect(lots.map(lot => lot.attributes.order)).toEqual(lots.map((_, index) => index));
  // The row needs nothing but the lots, and settings of its own that would change the houses are not followed.
  const row = (points: unknown, set: Record<string, unknown> = {}) => evaluateRow({ path: '/geo/row', props: set as never, inputs: { points } as never });
  const built = row(bare.lots);
  expect(built.geometry).toEqual(whole.houses);
  expect(built.glass).toEqual(whole.glass);
  expect(built.ground).toEqual(whole.yards);
  const turned = row({ ...bare.lots, points: [...lots].reverse() }, { variety: 9, seed: 77, run: 4, kinds: ['georgian'] });
  expect(turned.geometry).toEqual(whole.houses);
  expect(turned.glass).toEqual(whole.glass);
  expect(turned.ground).toEqual(whole.yards);
  expect(turned.drives).toEqual(built.drives);
  // In a scene: the city with `build lots`, and a row on its lots.
  const frame = build('add /geo/city city\nset kind crescent\nset width 120\nset depth 100\nset long 60\nset detail panels\nset variety 3\nset cars 0\nset build lots\nadd /geo/row buildingRow\nset variety 9\nconnect /geo/city/lots /geo/row/points\n') as unknown as { contexts: { geo: { path: string; outputs: Record<string, unknown> }[] } };
  const node = (path: string) => frame.contexts.geo.find(one => one.path === path)!.outputs;
  expect(node('/geo/row').geometry).toEqual(whole.houses);
  expect(node('/geo/city').houses).toEqual(empty);
  // As the city comes, its lots say nothing of how to build: a row on them is as the row itself is set.
  expect(Object.keys(whole.lots)).toEqual(['points']);
  expect(row(whole.lots, { kinds: ['georgian'], variety: 2, detail: 'panels' }).geometry).not.toEqual(whole.houses);
});

test('what is wrong with a setting is an error that names it', () => {
  const error = (setting: string) => refused(`add /geo/hill city\n${setting}\n`);
  expect(error('set kind village')).toMatchObject({ code: 'invalid-city', message: expect.stringContaining('kind must be one of switchback, crescent, climb, grid, quarter') });
  expect(error('set grade 2')).toMatchObject({ code: 'invalid-city', message: expect.stringContaining('grade must be a number from 0.01 to 0.5') });
  expect(error('set apart 8')).toMatchObject({ code: 'invalid-city', message: expect.stringContaining('apart must be at least') });
  expect(error('set run 400')).toMatchObject({ code: 'invalid-city', message: expect.stringContaining('width must be more') });
  expect(error('set route [[0, 0]]')).toMatchObject({ code: 'invalid-city', message: expect.stringContaining('route must be a list') });
  expect(error('set sides "front"')).toMatchObject({ code: 'invalid-city', message: expect.stringContaining('sides must be one of both, left, right') });
  expect(error('set houses ["castle"]')).toMatchObject({ message: expect.stringContaining('kinds must be a list of kinds of building') });
  expect(error('set cell 0.01')).toMatchObject({ code: 'invalid-city' });
  expect(cityChoices.plan).toEqual(['switchback', 'crescent', 'climb', 'grid', 'quarter']);
});

test('a scene can say what a street is, whatever lot it drew', () => {
  const town = (more: Record<string, unknown>) => cityBuilt({ kind: 'grid', runs: 6, width: 420, depth: 420, trees: 0, cars: 0, mains: 0.3, ...more }, '/geo/city');
  const drawn = town({}).lamps.points;
  const rankOf = (points: typeof drawn) => {
    const streets = new Map<unknown, string>();
    for (const lamp of points) streets.set(lamp.attributes?.street, lamp.attributes?.main ? 'main' : lamp.attributes?.quiet ? 'quiet' : 'plain');
    return streets;
  };
  // Every street said to be plain: none is main or quiet, though the lot would have made some so.
  const all = Array.from({ length: 10 }, (_, n) => [n, 'plain']);
  expect([...rankOf(drawn).values()].some(rank => rank !== 'plain')).toBe(true);
  expect([...rankOf(town({ ranks: all }).lamps.points).values()].every(rank => rank === 'plain')).toBe(true);
  // One street said to be main is main in every piece of it, and nothing else changes.
  const said = town({ ranks: [...all.slice(1), [0, 'main']] }).lamps.points;
  expect([...rankOf(said).values()].filter(rank => rank === 'main').length).toBeGreaterThan(0);
  expect([...rankOf(said).values()].some(rank => rank === 'quiet')).toBe(false);
  // A street of a scene's own says it where it is drawn.
  const own = cityBuilt({ routes: [{ path: [[0, 120], [0, -120]], rank: 'quiet' }, { path: [[-120, 0], [120, 0]], rank: 'main' }], width: 240, depth: 240, trees: 0, cars: 0 }, '/geo/city').lamps.points;
  expect(new Set(rankOf(own).values())).toEqual(new Set(['main', 'quiet']));
  // What cannot be meant is refused.
  const error = (setting: string) => refused(`add /geo/hill city\nset kind grid\n${setting}\n`);
  expect(error('set ranks [[99, "main"]]')).toMatchObject({ code: 'invalid-city', message: expect.stringContaining('does not have') });
  expect(error('set ranks [[0, "grand"]]')).toMatchObject({ code: 'invalid-city', message: expect.stringContaining('main, plain, quiet') });
});

test('with control mains a main street has signals at its junctions and the rest have stop signs', () => {
  const none = Array.from({ length: 10 }, (_, n) => [n, 'plain']);
  const town = (ranks: unknown[]) => cityBuilt({ kind: 'grid', runs: 6, width: 420, depth: 420, trees: 0, cars: 0, lamps: 0, control: 'mains', ranks }, '/geo/city');
  const one = town([...none.slice(1), [0, 'main']]);
  const lit = new Set(one.signals.points.map(point => point.attributes.junction)), signed = new Set(one.signs.points.map(point => point.attributes.junction));
  expect(lit.size).toBeGreaterThan(1);
  expect(signed.size).toBeGreaterThan(lit.size);
  for (const junction of lit) expect(signed.has(junction)).toBe(false);
  // With no main street it is stop signs everywhere.
  const plain = town(none);
  expect(plain.signals.points.length).toBe(0);
  expect(new Set(plain.signs.points.map(point => point.attributes.junction)).size).toBe(lit.size + signed.size);
});

test('what a street is sets everything along it together: its lamps, its shops, how tall it is built and its signals; and a scene can change any of it', () => {
  const none = Array.from({ length: 10 }, (_, n) => [n, 'plain']);
  // (A town is a lot to hold: each is asked for what is looked at here and let go.)
  type Site = { corner?: unknown; kind?: string; floors?: number; params?: { shop?: number }; attributes: { street: number } };
  const town = (rank: string, more: Record<string, unknown> = {}) => {
    const built = cityBuilt({ kind: 'grid', build: 'lots', runs: 6, width: 420, depth: 420, trees: 0, cars: 0, shops: 0.3, control: 'mains', ranks: [...none.slice(1), [0, rank]], ...more }, '/geo/city');
    // (The first street of this town is its first five stretches between junctions: a lot and a lamp say which stretch they are on.)
    return {
      along: (built.lots.points as unknown as Site[]).filter(site => site.attributes.street <= 4 && site.corner === undefined).map(site => ({ kind: site.kind, floors: site.floors, params: { shop: site.params?.shop }, attributes: { street: site.attributes.street } } as Site)),
      lamps: built.lamps.points.filter(lamp => (lamp.attributes?.street as number) <= 4).length,
      signals: built.signals.points.length,
    };
  };
  const along = (built: ReturnType<typeof town>) => built.along;
  const lamps = (built: ReturnType<typeof town>) => built.lamps;
  const plain = town('plain'), main = town('main'), arterial = town('arterial'), downtown = town('downtown');
  const shops = (sites: Site[]) => sites.filter(site => site.params?.shop).length;
  // A street people live on has no shops between its corners, no signals, and the town's lamps.
  expect(shops(along(plain))).toBe(0);
  expect(plain.signals).toBe(0);
  // A main street has runs of shops under three floors, signals where it crosses, and lamps twice as often.
  expect(shops(along(main))).toBeGreaterThan(0);
  expect(shops(along(downtown))).toBeGreaterThan(shops(along(main)));
  expect(along(main).filter(site => site.params?.shop).every(site => site.floors === 3)).toBe(true);
  expect(main.signals).toBeGreaterThan(0);
  expect(lamps(main)).toBeGreaterThan(lamps(plain) * 1.5);
  // An arterial is taller, with flats between its shops.
  expect(along(arterial).some(site => site.floors === 4)).toBe(true);
  expect(along(arterial).some(site => site.kind === 'edwardian' && !site.params?.shop)).toBe(true);
  expect(arterial.signals).toBeGreaterThan(0);
  // Downtown is a shop in every lot, under four to six floors, and lit closest of all.
  expect(along(downtown).length).toBeGreaterThan(10);
  expect(along(downtown).every(site => site.params?.shop && site.floors! >= 4 && site.floors! <= 6)).toBe(true);
  expect(new Set(along(downtown).map(site => site.floors)).size).toBeGreaterThan(1);
  expect(lamps(downtown)).toBeGreaterThan(lamps(main));
  // A scene says otherwise for any rank, any number of it: a main street five floors high with no house on it, and unlit junctions.
  const said = town('main', { classes: { main: { floors: [5, 5], flats: 1, signals: 0 } } });
  expect(along(said).every(site => site.kind === 'edwardian' && site.floors === 5)).toBe(true);
  expect(said.signals).toBe(0);
  expect(() => town('main', { classes: { grand: {} } })).toThrow('classes.grand is no rank of street');
  expect(() => town('main', { classes: { main: { floors: [5, 3] } } })).toThrow('classes.main.floors must be two whole numbers');
  expect(() => town('main', { classes: { main: { trams: 1 } } })).toThrow('classes.main.trams is not something');
});

test('an open shop lights its pavement in its trade\'s colour, and one that is shut does not', () => {
  const built = cityBuilt({ kind: 'grid', build: 'lots', runs: 6, width: 420, depth: 420, trees: 0, cars: 0, lamps: 0, shops: 0.3, ranks: [[0, 'main']] }, '/geo/city');
  const sites = built.lots.points as unknown as { position: number[]; side: number[]; lot: number[]; params?: { shop?: number; trade?: number }; attributes: { order: number } }[];
  const lights = built.shoplights.points as unknown as { position: number[]; aim: number[]; color: number[]; intensity: number; kind: string; attributes: { trade: number; order: number } }[];
  const open = sites.filter(site => site.params?.shop && site.params.trade !== 7);
  expect(open.length).toBeGreaterThan(10);
  expect(lights.map(light => light.attributes.order)).toEqual(open.map(site => site.attributes.order));
  for (const light of lights) {
    const site = sites.find(one => one.attributes.order === light.attributes.order)!;
    expect(light.attributes.trade).toBe(site.params!.trade);
    // Over the front of its own lot, above a head, cast down and out to the street.
    const out = (light.position[0] - site.position[0]) * site.side[0] + (light.position[2] - site.position[2]) * site.side[2];
    expect(out).toBeCloseTo(site.lot[1] / 2 - 0.4, 1);
    expect(light.position[1] - site.position[1]).toBeCloseTo(2.7, 1);
    expect(light.aim[1]).toBe(-1);
    expect(light.aim[0] * site.side[0] + light.aim[2] * site.side[2]).toBeGreaterThan(0.4);
    expect(light.kind).toBe('spot');
  }
  // A laundromat's light is whiter and stronger than a bar's.
  const of = (trade: number) => lights.find(light => light.attributes.trade === trade);
  if (of(4) && of(6)) { expect(of(4)!.intensity).toBeGreaterThan(of(6)!.intensity); expect(of(4)!.color[2]).toBeGreaterThan(of(6)!.color[2]); }
});

test('a main street is where the shops are: runs of them along it, and none more on the others', () => {
  const town = (more: Record<string, unknown>) => cityBuilt({ kind: 'grid', runs: 6, width: 420, depth: 420, trees: 0, cars: 0, lamps: 0, shops: 0.3, ...more }, '/geo/city').lots.points as unknown as { corner?: unknown; params?: { shop?: number }; attributes: { street: number; order: number } }[];
  const none = Array.from({ length: 10 }, (_, n) => [n, 'plain']);
  const plain = town({ ranks: none }), one = town({ ranks: [...none.slice(1), [0, 'main']] });
  const shopsOf = (sites: typeof plain) => sites.filter(site => site.params?.shop);
  // Without a main street the shops are at corners only.
  expect(shopsOf(plain).length).toBeGreaterThan(0);
  expect(shopsOf(plain).every(site => site.corner !== undefined)).toBe(true);
  // With one, there are shops along it between its corners, and every lot that changed is a shop now.
  const along = shopsOf(one).filter(site => site.corner === undefined);
  expect(along.length).toBeGreaterThan(4);
  const was = new Map(plain.map(site => [site.attributes.order, JSON.stringify(site)]));
  for (const site of one) if (was.get(site.attributes.order) !== JSON.stringify(site)) expect(site.params?.shop).toBe(1);
  // They are all on the one street: the pieces of it between crossings.
  const mainPieces = new Set(along.map(site => site.attributes.street));
  expect(one.filter(site => !mainPieces.has(site.attributes.street) && site.corner === undefined && site.params?.shop).length).toBe(0);
  // A town with no shops has none on its main streets either.
  expect(shopsOf(town({ shops: 0, mains: 0.3 })).length).toBe(0);
});

test('some streets are main streets with more lamps, and as many are quiet ones with fewer', () => {
  const lampsOf = (mains: number) => cityBuilt({ kind: 'grid', runs: 6, width: 420, depth: 420, trees: 0, cars: 0, mains }, '/geo/city').lamps.points;
  const plain = lampsOf(0), ranked = lampsOf(0.3);
  // With none, no lamp says which street it is on, and the town is as it was.
  expect(plain.some(lamp => lamp.attributes?.main || lamp.attributes?.quiet)).toBe(false);
  const along = (points: typeof plain, pick: (lamp: typeof plain[number]) => unknown) => {
    const streets = new Map<unknown, number>();
    for (const lamp of points) if (!lamp.attributes?.corner && pick(lamp)) streets.set(lamp.attributes?.street, (streets.get(lamp.attributes?.street) ?? 0) + 1);
    return streets;
  };
  const main = along(ranked, lamp => lamp.attributes?.main), quiet = along(ranked, lamp => lamp.attributes?.quiet), each = along(plain, () => true);
  expect(main.size).toBeGreaterThan(0);
  expect(quiet.size).toBeGreaterThan(0);
  // A piece of street is one or the other, and main streets have near twice the lamps between crossings, quiet ones fewer.
  const sum = (streets: Map<unknown, number>, of: Map<unknown, number> = streets) => [...streets.keys()].reduce((total: number, street) => total + (of.get(street) ?? 0), 0);
  for (const street of main.keys()) expect(quiet.has(street)).toBe(false);
  expect(sum(main)).toBeGreaterThan(sum(main, each) * 1.5);
  // (Not half: a lamp is not stood in a driveway, and the two sides of a street do not lose the same number to them.)
  expect(sum(quiet)).toBeLessThan(sum(quiet, each) * 0.8);
  // The same town again is the same streets.
  expect(lampsOf(0.3)).toEqual(ranked);
});

test('the catalogue lists every kind, and its page shows a picture that exists for each', () => {
  const catalog = cityCatalog(), page = cityCatalogMarkdown(catalog);
  expect(catalog.parts.map(part => part.type)).toEqual(cityParts.map(part => part.type));
  expect(catalog.parts[0].kinds.map(kind => kind.name)).toEqual(Object.keys(cityKinds));
  expect(catalog.parts[0].numbers.every(number => number.note.length > 0)).toBe(true);
  // A neighbourhood is a few hundred houses, a picture's work and not a test's: its scene is read here without its row,
  // which the test of a row on a city's lots looks at.
  for (const picture of catalog.parts[0].pictures) {
    const scene = picture.scene.replace(/^include .*$/m, '').replace(/^use .*$/gm, '').replace(/add \/geo\/ground[\s\S]*?(?=\nadd \/geo\/city)/, '')
      .replace(/# The houses: a row[\s\S]*?connect \/geo\/row\/glass \/obj\/glass\/geometry\n/, '')
      .replace(/# A car in each space[\s\S]*?connect \/geo\/cars\/geometry \/obj\/cars\/geometry\n/, '')
      // (And a city's own houses as plain boxes: that every house of every picture can be made is the buildings' tests' to say.)
      .replace('add /geo/city city\n', 'add /geo/city city\nset detail mass\n');
    expect(() => build(scene)).not.toThrow();
  }
  const shown = [...page.matchAll(/\]\((\.\.\/gallery\/catalog\/cities\/[^)]+)\)/g)].map(match => match[1]);
  expect(shown.length).toBe(catalog.parts[0].pictures.length);
  expect(missingPictures(shown)).toEqual([]);
});

const lotsOf = (more: Record<string, unknown> = {}): Record<string, unknown>[] =>
  cityBuilt({ kind: 'grid', build: 'lots', seed: 5, width: 420, depth: 320, ...more }, '/geo/city').lots.points as unknown as Record<string, unknown>[];

describe('the districts of a city', () => {
  it('says nothing of districts where none are asked for', () => {
    for (const lot of lotsOf()) {
      expect(lot.tint).toBeUndefined();
      expect((lot.attributes as Record<string, unknown>).district).toBeUndefined();
    }
  });

  it('gives each lot a district, a tone near white, and the same ones every time', () => {
    const first = lotsOf({ districts: 4 }), again = lotsOf({ districts: 4 });
    expect(first).toEqual(again);
    const found = new Set(first.map(lot => (lot.attributes as Record<string, number>).district));
    expect(found.size).toBeGreaterThan(1);
    for (const each of found) expect(each >= 0 && each < 4 && Number.isInteger(each)).toBe(true);
    for (const lot of first) for (const part of lot.tint as number[]) expect(part > 0.7 && part < 1.3).toBe(true);
    // Lots of one district are of one tone but for their block's; lots of two are further apart.
    const tones = new Map<number, number[][]>();
    for (const lot of first) { const d = (lot.attributes as Record<string, number>).district; tones.set(d, [...(tones.get(d) ?? []), lot.tint as number[]]); }
    for (const list of tones.values()) {
      const warmth = list.map(tone => tone[0] / tone[2]);
      expect(Math.max(...warmth) / Math.min(...warmth)).toBeLessThan(1.01);
    }
  });

  it('leaves where the lots are as it was', () => {
    const plain = lotsOf(), parted = lotsOf({ districts: 4 });
    expect(parted.map(lot => lot.position)).toEqual(plain.map(lot => lot.position));
  });
});

test('a street says what its ground is made of, and its road falls from a crown to each gutter', () => {
  const props = { kind: 'climb', build: 'lots' };
  const city = cityBuilt(props, '/geo/city'), streets = city.streets as Made;
  // Each corner of the streets says what it is: asphalt (12), concrete (13) or road paint (14, with how far across its stripe).
  const finishes = streets.finishes!;
  expect(finishes).toHaveLength(streets.positions.length / 3);
  expect(STREET_FINISH).toEqual({ asphalt: 12, concrete: 13, paint: 14 });
  const kinds = new Set(finishes.map(Math.floor));
  for (const kind of [12, 13, 14]) expect(kinds.has(kind)).toBe(true);
  for (const finish of finishes) expect(finish === 0 || (finish >= 12 && finish < 15)).toBe(true);
  expect(finishes.some(finish => finish > 14.5)).toBe(true);
  // The middle of a road is higher than it is with no crown, by the crown's share of half its width at most, and the town is otherwise the same.
  const flat = cityBuilt({ ...props, crown: 0 }, '/geo/city');
  const top = (one: typeof city): number[] => one.pieces[0].vertices.map(vertex => vertex[1]);
  const lifts = top(city).map((y, k) => y - top(flat)[k]);
  expect(Math.max(...lifts)).toBeGreaterThan(0.05);
  expect(Math.max(...lifts)).toBeLessThan(0.12);
  // It flattens to meet what it ends at.
  expect(lifts[0]).toBeCloseTo(0, 6);
  expect(lifts[lifts.length - 1]).toBeCloseTo(0, 6);
  expect(flat.lots).toEqual(city.lots);
  expect(flat.trees.points.length).toBe(city.trees.points.length);
  expect(() => cityBuilt({ ...props, crown: 0.2 }, '/geo/city')).toThrow('crown must be a number from 0 to 0.05');
});

test('a city\'s streets are laid with asphalt, concrete and road paint by kind or by wire, and every face of a street says where on it it lies', () => {
  const props = { kind: 'climb', build: 'lots' };
  const streets = cityBuilt(props, '/geo/city').streets as Made & { pavement: Record<string, Record<string, number | number[]>> };
  expect(Object.keys(streets.pavement).sort()).toEqual(['asphalt', 'concrete', 'paint']);
  expect(streets.detail).toBe('fine');
  const finishes = streets.finishes!, lays = streets.lays!;
  expect(lays).toHaveLength(streets.positions.length * 2);
  // A corner of road says how far along its street it is, how far from its middle and from the curb, and that it
  // is road; a corner of sidewalk how far along and how far behind its curb, and the size of a slab.
  const corners = (finish: number): number[] => finishes.flatMap((kind, corner) => (Math.floor(kind) === finish && lays[corner * 6 + 5] > 0 ? [corner] : []));
  const road = corners(12), walk = corners(13);
  expect(road.length).toBeGreaterThan(100);
  expect(walk.length).toBeGreaterThan(100);
  for (const corner of road) {
    const [, offset, , , curb, one] = lays.slice(corner * 6, corner * 6 + 6);
    expect(one).toBe(1);
    expect(curb).toBeGreaterThanOrEqual(-1e-9);
    expect(Math.abs(offset) + curb).toBeGreaterThan(2);
  }
  for (const corner of walk) {
    const [, , , , long, wide] = lays.slice(corner * 6, corner * 6 + 6);
    expect(long).toBe(1.5);
    expect(wide).toBeGreaterThan(0.3);
    expect(wide).toBeLessThan(2);
  }
  // Each street is its own piece of ground.
  expect(new Set(road.map(corner => lays[corner * 6 + 3])).size).toBeGreaterThanOrEqual(1);
  expect(road.every(corner => lays[corner * 6 + 3] > 0)).toBe(true);
  // By name, and by wire.
  const named = cityBuilt({ ...props, roadAsphalt: 'old', walkConcrete: 'worn', roadPaint: 'faded' }, '/geo/city').streets as typeof streets;
  expect(named.pavement.asphalt.age).toBeGreaterThan(streets.pavement.asphalt.age as number);
  expect(named.pavement.concrete).not.toEqual(streets.pavement.concrete);
  expect(named.pavement.paint).not.toEqual(streets.pavement.paint);
  expect(() => cityBuilt({ ...props, roadAsphalt: 'marble' }, '/geo/city')).toThrow(/roadAsphalt/);
  const wired = cityParts[0].make(props, '/geo/city', { roadAsphalt: { asphalt: named.pavement.asphalt } }) as { streets: typeof streets };
  expect(wired.streets.pavement.asphalt).toEqual(named.pavement.asphalt);
  expect(wired.streets.pavement.concrete).toEqual(streets.pavement.concrete);
  const node = cityNodeTypes().find(one => one.type === 'c3d::city')!;
  for (const name of ['roadAsphalt', 'walkConcrete', 'roadPaint']) expect(node.inputs!.some(input => input.name === name)).toBe(true);
});
