import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

import { buildings } from '@constructive-3d/buildings';
import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';
import { type Made, withRealism } from '@constructive-3d/kit';
import { plants } from '@constructive-3d/plants';
import { streets } from '@constructive-3d/streets';
import { vehicles } from '@constructive-3d/vehicles';

import { cities, cityBuilt, cityCatalog, cityCatalogMarkdown, cityChoices, cityKinds, cityNodeTypes, cityParts } from '../dist/index.js';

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
  expect(cityNodeTypes().map(node => node.type)).toEqual(['c3d::city', 'c3d::stamp']);
  for (const kind of Object.keys(cityKinds)) {
    const city = cityBuilt({ kind }, '/geo/city'), { width, depth } = cityKinds[kind].numbers;
    sound(city.land);
    sound(city.streets);
    expect(city.grid.extent).toEqual([-width / 2, -depth / 2, width / 2, depth / 2]);
    expect(city.grid.heights).toHaveLength(city.grid.columns * city.grid.rows);
    expect(city.lots.points.length).toBeGreaterThan(30);
    expect(city.trees.points.length).toBeGreaterThan(4);
    expect(city.lamps.points.length).toBeGreaterThan(2);
    expect(city.parking.points.length).toBeGreaterThan(4);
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

test('the same seed is the same city, and another seed another', () => {
  const one = cityBuilt({ seed: 4 }, '/geo/city'), again = cityBuilt({ seed: 4 }, '/geo/city'), other = cityBuilt({ seed: 5 }, '/geo/city');
  expect(again.grid.heights).toEqual(one.grid.heights);
  expect(again.parking).toEqual(one.parking);
  expect(other.grid.heights).not.toEqual(one.grid.heights);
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
  expect(Object.keys(node('/geo/hill')).sort()).toEqual(['geometry', 'glass', 'grid', 'houses', 'lamps', 'land', 'lots', 'parking', 'route', 'sites', 'streets', 'trees']);
  expect((node('/geo/hill').geometry as { geometries: unknown[] }).geometries).toHaveLength(3);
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

test('stamp: a node at every point, its settings from the point, one copy for each different set of values', () => {
  const frame = build(`add /geo/hill city
set kind crescent
add /geo/lots attributeRandom
set seed 3
set attributes [{"name": "kind", "type": "choice", "choices": ["victorian", "edwardian"]}, {"name": "sort", "type": "integer", "min": 1, "max": 2}]
connect /geo/hill/sites /geo/lots/points
add /geo/houses stamp
set type building
set props {"detail": "panels"}
set bind {"seed": "sort", "kind": "kind", "width": "width", "depth": "depth"}
connect /geo/lots/points /geo/houses/points
add /geo/joined stamp
set type leaf
set instances off
set bind {"length": {"from": "way", "scale": 0.5, "offset": 2}}
connect /geo/hill/sites /geo/joined/points
add /geo/cars stamp
set type car
set realism fine
set points [{"position": [0, 0, 0], "kind": "taxi"}, {"position": [6, 0, 0], "attributes": {"kind": "van"}}, [12, 0, 0]]
set bind {"kind": "kind"}
`) as unknown as { contexts: { geo: { path: string; outputs: Record<string, unknown> }[] } };
  const node = (path: string) => frame.contexts.geo.find(one => one.path === path)!.outputs;
  type Drawn = { kind: string; geometries: { kind: string; matrices: number[]; geometry: Made & { surface?: string } }[] };
  const houses = node('/geo/houses').geometry as Drawn, glass = node('/geo/houses').glass as Drawn, sites = (node('/geo/hill').sites as { points: unknown[] }).points.length;
  // Two kinds and two seeds: four different houses, drawn at every site between them, each with its glass.
  expect(houses.geometries).toHaveLength(4);
  expect(houses.geometries.reduce((sum, one) => sum + one.matrices.length / 16, 0)).toBe(sites);
  expect(glass.geometries).toHaveLength(4);
  for (const one of houses.geometries) sound(one.geometry);
  // Joined: one mesh, and a number scaled and moved on its way.
  const joined = node('/geo/joined').geometry as Made;
  expect(joined.primitive).toBe('mesh');
  expect((joined.positions.length / 3) % sites).toBe(0);
  // A word from the point itself, from its attributes, or left to the node; and a car is paint.
  const cars = node('/geo/cars').geometry as Drawn;
  expect(cars.geometries).toHaveLength(3);
  expect(cars.geometries.every(one => one.geometry.surface === 'paint')).toBe(true);
  for (const wrong of ['set type stamp', 'set type plantStamp', 'set type nothing']) expect(refused(`add /geo/s stamp\n${wrong}\nset points [[0, 0, 0]]\n`)).toMatchObject({ code: 'invalid-stamp', message: expect.stringContaining('cannot stamp') });
  expect(refused('add /geo/s stamp\nset type box\nset instances maybe\nset points [[0, 0, 0]]\n')).toMatchObject({ code: 'invalid-stamp', message: expect.stringContaining('instances must be one of on, off') });
});

test('what is wrong with a setting is an error that names it', () => {
  const error = (setting: string) => refused(`add /geo/hill city\n${setting}\n`);
  expect(error('set kind village')).toMatchObject({ code: 'invalid-city', message: expect.stringContaining('kind must be one of switchback, crescent, climb') });
  expect(error('set grade 2')).toMatchObject({ code: 'invalid-city', message: expect.stringContaining('grade must be a number from 0.01 to 0.5') });
  expect(error('set apart 8')).toMatchObject({ code: 'invalid-city', message: expect.stringContaining('apart must be at least') });
  expect(error('set run 400')).toMatchObject({ code: 'invalid-city', message: expect.stringContaining('width must be more') });
  expect(error('set route [[0, 0]]')).toMatchObject({ code: 'invalid-city', message: expect.stringContaining('route must be a list') });
  expect(error('set sides "front"')).toMatchObject({ code: 'invalid-city', message: expect.stringContaining('sides must be one of both, left, right') });
  expect(error('set houses ["castle"]')).toMatchObject({ message: expect.stringContaining('kinds must be a list of kinds of building') });
  expect(error('set cell 0.01')).toMatchObject({ code: 'invalid-city' });
  expect(cityChoices.plan).toEqual(['switchback', 'crescent', 'climb']);
});

test('the catalogue lists every kind, and its page shows a picture that exists for each', () => {
  const catalog = cityCatalog(), page = cityCatalogMarkdown(catalog);
  expect(catalog.parts.map(part => part.type)).toEqual(cityParts.map(part => part.type));
  expect(catalog.parts[0].kinds.map(kind => kind.name)).toEqual(Object.keys(cityKinds));
  expect(catalog.parts[0].numbers.every(number => number.note.length > 0)).toBe(true);
  for (const picture of catalog.parts[0].pictures) expect(() => build(picture.scene.replace(/^include .*$/m, '').replace(/^use .*$/gm, '').replace(/add \/geo\/ground[\s\S]*?(?=\nadd \/geo\/city)/, ''))).not.toThrow();
  const shown = [...page.matchAll(/\]\((\.\.\/gallery\/catalog\/cities\/[^)]+)\)/g)].map(match => match[1]);
  expect(shown.length).toBe(catalog.parts[0].pictures.length);
  expect(missingPictures(shown)).toEqual([]);
});
