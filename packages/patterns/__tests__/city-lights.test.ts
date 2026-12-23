import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';

import { type CityLight, cityLights, type District, patterns, reliefAt, reliefGrid, towerMesh } from '../dist/index.js';

const contexts = patterns();
function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const build = (text: string) => value(evaluateFrame(value(compileScene({ path: 'c.c3d', text }, { contexts })), 0)).contexts.geo;
const refused = (text: string): string => {
  const made = evaluateFrame(value(compileScene({ path: 'c.c3d', text }, { contexts })), 0);
  return 'diagnostics' in made ? made.diagnostics[0].message : 'built';
};
const of = (lights: readonly CityLight[], district: District) => lights.filter(light => light.attributes.district === district);
const out = (light: CityLight) => Math.hypot(light.position[0], light.position[2]);
const mean = (values: number[]) => values.reduce((sum, each) => sum + each, 0) / Math.max(1, values.length);

const city = cityLights({ seed: 3, size: 4400, centre: 0.8, suburbs: 0.7, works: 0.6, roads: 6, lit: 0.45 });

test('the same numbers are the same town, another seed another, and every light is a place with a colour and a strength', () => {
  const again = cityLights({ seed: 3, size: 4400, centre: 0.8, suburbs: 0.7, works: 0.6, roads: 6, lit: 0.45 });
  expect(again.lights).toEqual(city.lights);
  expect(again.towers).toEqual(city.towers);
  expect(cityLights({ seed: 4, size: 4400, centre: 0.8 }).lights[100]).not.toEqual(city.lights[100]);
  expect(city.lights.length).toBeGreaterThan(5000);
  expect(city.lights.length).toBeLessThanOrEqual(20000);
  for (const light of city.lights) {
    expect(light.position.every(Number.isFinite)).toBe(true);
    expect(light.color.every(part => part >= 0 && part <= 1)).toBe(true);
    expect(light.intensity).toBeGreaterThan(0);
    if (light.normal) expect(Math.hypot(...light.normal)).toBeCloseTo(1, 2);
  }
  // Every kind of place a town has is there.
  for (const district of ['homes', 'centre', 'shops', 'works', 'roads', 'outlying'] as const) expect(of(city.lights, district).length).toBeGreaterThan(20);
});

test('houses are many, dim and warm, in rows along streets; they thin toward the edge and no two are the same strength', () => {
  const homes = of(city.lights, 'homes'), windows = homes.filter(light => light.normal), lamps = homes.filter(light => !light.normal);
  expect(windows.length).toBeGreaterThan(lamps.length);
  // Warm: more red than blue, by a good deal.
  expect(mean(windows.map(light => light.color[0] / Math.max(light.color[2], 0.05)))).toBeGreaterThan(1.6);
  // A few are the blue of a screen, and a few white.
  expect(windows.some(light => light.color[2] > light.color[0])).toBe(true);
  // Dimmer than a shop or a road's lamp, and varied: the strongest several times the weakest.
  const strengths = windows.map(light => light.intensity).sort((a, b) => a - b);
  expect(mean(strengths)).toBeLessThan(mean(of(city.lights, 'shops').map(light => light.intensity)) * 0.7);
  expect(strengths[Math.floor(strengths.length * 0.95)] / strengths[Math.floor(strengths.length * 0.05)]).toBeGreaterThan(3);
  // Thinning outward: as many again to the square kilometre in the inner ring as in the outer.
  const ring = (from: number, to: number) => homes.filter(light => out(light) >= from && out(light) < to).length / (Math.PI * (to * to - from * from));
  expect(ring(500, 1200)).toBeGreaterThan(ring(1200, 2200) * 1.6);
  expect(ring(1200, 2200)).toBeGreaterThan(ring(2200, 3600) * 2);
  // And not cut off at an edge: some houses are well past where most stop.
  expect(homes.some(light => out(light) > 2600)).toBe(true);
  // A street's lamps stand at one height and are in two colours, a neighbourhood one or the other.
  expect(new Set(lamps.map(light => Math.round(light.position[1]))).size).toBe(1);
  expect(lamps.filter(light => light.color[2] < 0.4).length).toBeGreaterThan(lamps.length * 0.3);
  expect(lamps.filter(light => light.color[2] > 0.6).length).toBeGreaterThan(lamps.length * 0.1);
});

test('the middle stands up: buildings of many heights, tallest toward the middle, lit floor by floor on their faces', () => {
  const { towers } = city, centre = of(city.lights, 'centre');
  expect(towers.length).toBeGreaterThan(30);
  const heights = towers.map(tower => tower.height).sort((a, b) => a - b);
  expect(heights[heights.length - 1]).toBeGreaterThan(150);
  expect(heights[0]).toBeLessThan(40);
  expect(heights[Math.floor(heights.length / 2)]).toBeLessThan(heights[heights.length - 1] * 0.6);
  // Taller nearer the middle of it.
  const far = towers.map(tower => Math.hypot(tower.position[0], tower.position[2])), half = [...far].sort((a, b) => a - b)[Math.floor(far.length / 2)];
  expect(mean(towers.filter((_, i) => far[i] <= half).map(tower => tower.height))).toBeGreaterThan(mean(towers.filter((_, i) => far[i] > half).map(tower => tower.height)) * 1.3);
  // No two on one lot.
  expect(new Set(towers.map(tower => tower.position[0] + ',' + tower.position[2])).size).toBe(towers.length);
  // Their lights go up as high as they do, in rows a floor or two apart, and each faces out of a wall.
  const heightsLit = centre.filter(light => light.normal).map(light => light.position[1]);
  expect(Math.max(...heightsLit)).toBeGreaterThan(heights[heights.length - 1] * 0.8);
  expect(new Set(heightsLit.map(height => Math.round(height * 10))).size).toBeLessThan(60);
  expect(centre.filter(light => light.normal).every(light => Math.abs(light.normal![1]) < 1e-6)).toBe(true);
  // The tall ones carry a red lamp on top.
  const red = centre.filter(light => !light.normal && light.color[0] === 1 && light.color[1] < 0.2);
  expect(red.length).toBeGreaterThan(3);
  expect(Math.min(...red.map(light => light.position[1]))).toBeGreaterThan(85);
  // A town with no middle has no tall buildings.
  const village = cityLights({ seed: 5, size: 900, centre: 0, works: 0.3, roads: 3 });
  expect(village.towers).toHaveLength(0);
  expect(of(village.lights, 'centre')).toHaveLength(0);
  expect(village.lights.length).toBeGreaterThan(150);
  expect(village.lights.length).toBeLessThan(1500);
});

test('roads go out as unbroken chains of lamps and on past the town; shops line them; works are tight bright groups', () => {
  const roads = of(city.lights, 'roads'), shops = of(city.lights, 'shops'), works = of(city.lights, 'works');
  // Out past the edge of town, to twice its radius.
  expect(Math.max(...roads.map(out))).toBeGreaterThan(3600);
  // A chain: every lamp of a road in town has another within sixty metres of it.
  const inTown = roads.filter(light => out(light) < 1500);
  for (const light of inTown.slice(0, 80)) {
    expect(inTown.some(other => other !== light && Math.hypot(other.position[0] - light.position[0], other.position[2] - light.position[2]) < 60)).toBe(true);
  }
  // All about one strength, well over a house's.
  expect(mean(roads.map(light => light.intensity))).toBeGreaterThan(14);
  // Shops are near a road, at ground level or a sign a little over it, and some are the colours of signs.
  for (const shop of shops.slice(0, 60)) expect(roads.some(lamp => Math.hypot(lamp.position[0] - shop.position[0], lamp.position[2] - shop.position[2]) < 90)).toBe(true);
  expect(Math.max(...shops.map(light => light.position[1]))).toBeLessThan(20);
  expect(shops.filter(light => Math.min(...light.color) < 0.25 && light.color[1] > light.color[0]).length).toBeGreaterThan(5);
  // Works: few lights, each strong, on masts; and no houses in among them.
  expect(works.length).toBeLessThan(shops.length);
  expect(mean(works.filter(light => light.color[1] > 0.2).map(light => light.intensity))).toBeGreaterThan(40);
  const yard = works[0], homes = of(city.lights, 'homes');
  expect(homes.filter(home => Math.hypot(home.position[0] - yard.position[0], home.position[2] - yard.position[2]) < 100)).toHaveLength(0);
  // A town with no roads has no shops along them and still has its houses.
  const roadless = cityLights({ seed: 3, size: 2000, roads: 0 });
  expect(of(roadless.lights, 'roads')).toHaveLength(0);
  expect(of(roadless.lights, 'shops')).toHaveLength(0);
  expect(of(roadless.lights, 'homes').length).toBeGreaterThan(500);
});

test('it stands on the land it is given, leaves steep ground and a cleared place alone, and gives no more lights than asked for', () => {
  const land = reliefGrid({ width: 12000, depth: 12000, cell: 40, hills: 900, beyond: 1500, ridge: 3000, ranges: 1, seed: 9 });
  const flat = cityLights({ seed: 3, size: 4000 }), onLand = cityLights({ seed: 3, size: 4000 }, land);
  // On the flat every house window is at a house's height; on land they are at the land's.
  expect(Math.max(...of(flat.lights, 'homes').map(light => light.position[1]))).toBeLessThan(25);
  expect(Math.max(...of(onLand.lights, 'outlying').map(light => light.position[1]))).toBeGreaterThan(40);
  // Nothing stands on ground much steeper than `steep`; with no limit asked for, some does.
  const slope = (light: CityLight) => Math.hypot(reliefAt(land, light.position[0] + 15, light.position[2]) - reliefAt(land, light.position[0] - 15, light.position[2]),
    reliefAt(land, light.position[0], light.position[2] + 15) - reliefAt(land, light.position[0], light.position[2] - 15)) / 30;
  expect(Math.max(...onLand.lights.map(slope))).toBeLessThan(0.3 + 0.12);
  expect(Math.max(...cityLights({ seed: 3, size: 4000, steep: 0 }, land).lights.map(slope))).toBeGreaterThan(0.45);
  // Moved: every light moves with the town's middle.
  const moved = cityLights({ seed: 3, size: 4000, x: 500, z: -300 });
  expect(moved.lights.length).toBe(flat.lights.length);
  expect(moved.lights[10].position[0]).toBeCloseTo(flat.lights[10].position[0] + 500, 1);
  expect(moved.lights[10].position[2]).toBeCloseTo(flat.lights[10].position[2] - 300, 1);
  // Cleared: none within the place a scene has built itself.
  const cleared = cityLights({ seed: 3, size: 4000, clear: 400, clearX: 600, clearZ: 200 });
  expect(cleared.lights.some(light => Math.hypot(light.position[0] - 600, light.position[2] - 200) < 400)).toBe(false);
  expect(flat.lights.some(light => Math.hypot(light.position[0] - 600, light.position[2] - 200) < 400)).toBe(true);
  // No more than asked for, of every kind still.
  const few = cityLights({ seed: 3, size: 4400, centre: 0.8, most: 2000 });
  expect(few.lights.length).toBeLessThanOrEqual(2000);
  expect(few.lights.length).toBeGreaterThan(1800);
  for (const district of ['homes', 'centre', 'roads'] as const) expect(of(few.lights, district).length).toBeGreaterThan(50);
  // More people at home is more windows and the same lamps.
  const dark = cityLights({ seed: 3, size: 3000, lit: 0.15 }), bright = cityLights({ seed: 3, size: 3000, lit: 0.7 });
  expect(of(bright.lights, 'homes').length).toBeGreaterThan(of(dark.lights, 'homes').length * 1.5);
});

test('a town may be built up evenly to its edge (`fill`), and its streets are then lit along their whole length', () => {
  const thin = cityLights({ seed: 11, size: 4400, most: 60000 }), full = cityLights({ seed: 11, size: 4400, most: 60000, fill: 1 }), half = cityLights({ seed: 11, size: 4400, most: 60000, fill: 0.5 });
  // More of it is built, so there are more houses lit and more lamps, by how much it is filled.
  expect(of(full.lights, 'homes').length).toBeGreaterThan(of(thin.lights, 'homes').length * 1.8);
  expect(of(half.lights, 'homes').length).toBeGreaterThan(of(thin.lights, 'homes').length * 1.4);
  expect(of(half.lights, 'homes').length).toBeLessThan(of(full.lights, 'homes').length);
  // The same roads and the same middle: only how it thins outward has changed. (A lamp or two of a road in
  // twenty differ, where it passes a yard of the works that stands elsewhere.)
  expect(Math.abs(of(full.lights, 'roads').length / of(thin.lights, 'roads').length - 1)).toBeLessThan(0.1);
  expect(full.towers.length).toBe(thin.towers.length);
  // A town that thins has most of its houses near its middle. One that is filled has them out to its edge: in the
  // ring from half way out to three quarters there are twice as many, and the town goes no further for it.
  const ring = (lights: readonly CityLight[], from: number, to: number) => of(lights, 'homes').filter(light => out(light) >= from * 2200 && out(light) < to * 2200).length;
  expect(ring(full.lights, 0.5, 0.75)).toBeGreaterThan(ring(thin.lights, 0.5, 0.75) * 1.8);
  expect(Math.max(...of(full.lights, 'homes').map(out))).toBeLessThan(Math.max(...of(thin.lights, 'homes').map(out)) + 1);
  // Evener: a filled town's ring holds more than half as many houses to its area as the ring inside it (its edge
  // is nearer one way than another, so not as many), where a town that thins holds less than half.
  const inner = ring(full.lights, 0.25, 0.5) / (0.5 ** 2 - 0.25 ** 2), outer = ring(full.lights, 0.5, 0.75) / (0.75 ** 2 - 0.5 ** 2);
  expect(outer / inner).toBeGreaterThan(0.55);
  expect(ring(thin.lights, 0.5, 0.75) / (0.75 ** 2 - 0.5 ** 2) / (ring(thin.lights, 0.25, 0.5) / (0.5 ** 2 - 0.25 ** 2))).toBeLessThan(0.5);
  // With none of it the town is as it was.
  expect(cityLights({ seed: 11, size: 4400, most: 60000, fill: 0 }).lights).toEqual(thin.lights);
});

test('the tall buildings are also a mesh of plain boxes, walls facing out, for the lights behind them to be hidden by', () => {
  const mesh = towerMesh([{ position: [10, 2, 20], turn: 0, width: 20, depth: 30, height: 50 }]);
  // Four walls and a roof: five faces of four corners.
  expect(mesh.positions).toHaveLength(5 * 4 * 3);
  expect(mesh.indices).toHaveLength(5 * 6);
  const xs = mesh.positions.filter((_, i) => i % 3 === 0), ys = mesh.positions.filter((_, i) => i % 3 === 1), zs = mesh.positions.filter((_, i) => i % 3 === 2);
  expect([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]).toEqual([0, 20, 5, 35]);
  // From under the ground it stands on to its height over it.
  expect([Math.min(...ys), Math.max(...ys)]).toEqual([0, 52]);
  // Each face is wound to face the way its normal says.
  for (let f = 0; f < 5; f++) {
    const [a, b, c] = [0, 1, 2].map(k => mesh.indices[f * 6 + k]).map(i => mesh.positions.slice(i * 3, i * 3 + 3));
    const u = b.map((part, i) => part - a[i]), v = c.map((part, i) => part - a[i]);
    const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], normal = mesh.normals.slice(mesh.indices[f * 6] * 3, mesh.indices[f * 6] * 3 + 3);
    expect(cross[0] * normal[0] + cross[1] * normal[1] + cross[2] * normal[2]).toBeGreaterThan(0);
  }
});

test('the node gives the lights as places and as far lights, and the tall buildings as a mesh; and says what it cannot do', () => {
  const made = build('use @constructive-3d/patterns\nadd /geo/land relief\nset width 6000\nset depth 6000\nset cell 40\nadd /geo/town cityLights\nset seed 2\nset size 1600\nset centre 0.6\nconnect /geo/land/grid /geo/town/relief\n');
  const outputs = made.find(node => node.path === '/geo/town')!.outputs as Record<string, any>;
  expect(outputs.points.length).toBeGreaterThan(500);
  expect(outputs.lights.primitive).toBe('lights');
  expect(outputs.lights.vertices).toHaveLength(outputs.points.length);
  expect(outputs.lights.colors).toHaveLength(outputs.points.length);
  expect(outputs.lights.intensities).toHaveLength(outputs.points.length);
  expect(outputs.lights.normals).toHaveLength(outputs.points.length);
  expect(outputs.geometry.primitive).toBe('mesh');
  expect(outputs.geometry.positions.length).toBe(outputs.towers.length * 60);
  expect(outputs.points[0].attributes.district).toBeDefined();
  expect(refused('use @constructive-3d/patterns\nadd /geo/town cityLights\nset size 50\n')).toMatch(/size is from 200 to 20000/);
  expect(refused('use @constructive-3d/patterns\nadd /geo/town cityLights\nset centre 2\n')).toMatch(/centre is from 0 to 1/);
  expect(refused('use @constructive-3d/patterns\nadd /geo/town cityLights\nset fill 1.5\n')).toMatch(/fill is from 0 to 1/);
  expect(refused('use @constructive-3d/patterns\nadd /geo/town cityLights\nset roads 2.5\n')).toMatch(/roads must be a whole number/);
  expect(refused('use @constructive-3d/patterns\nadd /geo/town cityLights\nset most 100000\n')).toMatch(/most must be a whole number/);
});
