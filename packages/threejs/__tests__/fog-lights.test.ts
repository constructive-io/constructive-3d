import { Vector3 } from 'three';

import {
  domeHaze, FOG_FINE, FOG_FROM, FOG_LEAN, FOG_LOW, FOG_MOST, FOG_OVER, FOG_PLACES, FOG_SENDS, FOG_SOAK, FOG_WIDE, type FogLight, fogFar, fogGlow, fogGlowShader, fogLightAt, fogLightFrom, fogLights,
  fogOver, fogShare, HAZE_BANK, HAZE_PATCH_OVER, hazePatches, RAIN_VEIL,
} from '../dist/index.js';

/** A road with a lamp every thirty metres, two kilometres long, along x at z 0; and a district of houses, lit windows on a forty-metre grid, a kilometre to the side of it. */
const road: FogLight[] = Array.from({ length: 67 }, (_, i) => ({ at: [-990 + i * 30, 8, 0] as const, light: [2, 1.5, 0.9] as const }));
const houses: FogLight[] = [];
for (let i = 0; i < 20; i++) for (let j = 0; j < 20; j++) houses.push({ at: [-380 + i * 40, 4, 1000 + j * 40], light: [0.2, 0.17, 0.12] });
const bright = (light: readonly number[]): number => 0.2126 * light[0] + 0.7152 * light[1] + 0.0722 * light[2];

test('a haze is a fog lit street by street from where the eye sees only a few hundred metres into it; rain and clear air are not', () => {
  expect(fogShare(0)).toBe(0);
  expect(fogShare(4e-5)).toBe(0);
  // (Falling rain thickens the air, and is still air: a town in the rain has its glows.)
  expect(fogShare(RAIN_VEIL + 4e-5)).toBe(0);
  expect(fogShare(FOG_FROM[0])).toBe(0);
  expect(fogShare((FOG_FROM[0] + FOG_FROM[1]) / 2)).toBeCloseTo(0.5, 12);
  expect(fogShare(FOG_FROM[1])).toBe(1);
  expect(fogShare(0.02)).toBe(1);
});

test('the plan is for an eye over the fog: an eye in it has the town\'s glows, as in any haze', () => {
  expect(fogOver(1.7, 80)).toBe(0);
  expect(fogOver(44, 80)).toBe(0);
  expect(fogOver(FOG_OVER[0] * 80, 80)).toBe(0);
  expect(fogOver((FOG_OVER[0] + FOG_OVER[1]) / 2 * 80, 80)).toBeCloseTo(0.5, 12);
  expect(fogOver(FOG_OVER[1] * 80, 80)).toBe(1);
  expect(fogOver(650, 80)).toBe(1);
  // A haze that is the same at every height has nothing over it.
  expect(fogOver(650, 0)).toBe(0);
});

test('the map of a town\'s light is its plan: all the light its lights send up, where they are, and the same light at every coarser level', () => {
  expect(fogLights([])).toBeUndefined();
  expect(fogLights([{ at: [0, 0, 0], light: [0, 0, 0] }])).toBeUndefined();
  const map = fogLights([...road, ...houses])!;
  const first = map.levels[0];
  // A square map, a power of two each way, its squares no finer than they are said to be, and every level half the last down to one square.
  expect(first.width).toBe(first.height);
  expect(Math.log2(first.width) % 1).toBe(0);
  expect(first.width).toBeLessThanOrEqual(FOG_MOST);
  expect(map.square).toBeGreaterThanOrEqual(FOG_FINE);
  expect(map.side).toBeCloseTo(first.width * map.square, 9);
  expect(map.levels.map(level => level.width)).toEqual(Array.from({ length: Math.log2(first.width) + 1 }, (_, k) => first.width >> k));
  // All the light is in it, at every level: so much to the unit of area, over the map's area.
  const whole = [...road, ...houses].reduce((sum, { light }) => sum + light[0], 0);
  for (const level of map.levels) {
    let sum = 0;
    for (let k = 0; k < level.data.length; k += 4) sum += level.data[k];
    expect(sum * (map.side / level.width) ** 2).toBeCloseTo(whole, 3);
  }
  // The road is a line on it: light on the road, none a hundred metres to the side, and dark land between it and the houses.
  expect(bright(fogLightAt(map, 0, 0))).toBeGreaterThan(0);
  expect(bright(fogLightAt(map, 0, 100))).toBe(0);
  expect(bright(fogLightAt(map, 0, 500))).toBe(0);
  // (Houses forty metres apart are a field at the level whose squares are a hundred across, and points at the finest.)
  expect(bright(fogLightAt(map, 0, 1400, 3))).toBeGreaterThan(0);
  // Its fourth number is the height the lights stand at, times how bright they are: the road's lamps at 8, the houses' windows at 4.
  const lamp = fogLightAt(map, 0, 0), window = fogLightAt(map, 0, 1400, 3);
  expect(lamp[3] / bright(lamp)).toBeCloseTo(8, 4);
  expect(window[3] / bright(window)).toBeCloseTo(4, 4);
  // A light moved a little is a map changed a little: it is shared between the squares about it.
  const one = fogLights([{ at: [3, 0, 0], light: [1, 1, 1] }, { at: [600, 0, 600], light: [1, 1, 1] }, { at: [-600, 0, -600], light: [1, 1, 1] }])!;
  const other = fogLights([{ at: [3.5, 0, 0], light: [1, 1, 1] }, { at: [600, 0, 600], light: [1, 1, 1] }, { at: [-600, 0, -600], light: [1, 1, 1] }])!;
  let most = 0, changed = 0;
  for (let k = 0; k < one.levels[0].data.length; k++) { most = Math.max(most, one.levels[0].data[k]); changed = Math.max(changed, Math.abs(one.levels[0].data[k] - other.levels[0].data[k])); }
  expect(changed).toBeGreaterThan(0);
  expect(changed).toBeLessThan(most * 0.1);
});

test('just over a street the fog is lit by that street, and high in the fog by the whole district', () => {
  const map = fogLights([...road, ...houses])!;
  // At lamp height: bright on the road, dark a hundred and fifty metres off it.
  const on = bright(fogLightFrom(map, [0, 8, 0], 0.02, 80)), beside = bright(fogLightFrom(map, [0, 8, 150], 0.02, 80));
  expect(on).toBeGreaterThan(0);
  expect(beside).toBeLessThan(on * 0.05);
  // Three hundred metres up the road is lost in the light of everything round: the two places are within a few times of each other, and both far dimmer than the street.
  const over = bright(fogLightFrom(map, [0, 300, 0], 0.02, 80)), overBeside = bright(fogLightFrom(map, [0, 300, 150], 0.02, 80));
  expect(over).toBeGreaterThan(0);
  expect(overBeside).toBeGreaterThan(over * 0.4);
  expect(over).toBeLessThan(on * 0.2);
  // No nearer the lights than a street is wide: at the lamps' own height the fog is lit as it is just over them.
  expect(bright(fogLightFrom(map, [0, 8 + FOG_LOW, 0], 0.02, 80))).toBeCloseTo(on, 1);
  // Past the edge of the map there is none.
  expect(bright(fogLightFrom(map, [map.low[0] - 50, 8, 0], 0.02, 80))).toBe(0);
});

test('a town\'s light soaks up through its fog: more than came in at the bottom of a thick one, and what the sheet lets through at its top', () => {
  // A wide even field of lights, closer together than the map's squares: so how far the light has spread is nothing to how much there is.
  const field: FogLight[] = [];
  for (let i = 0; i < 400; i++) for (let j = 0; j < 400; j++) field.push({ at: [-1197 + i * 6, 0, -1197 + j * 6], light: [1, 1, 1] });
  const map = fogLights(field)!, each = 1 / 36;
  const read = (y: number, density: number, high: number): number => fogLightFrom(map, [0, y, 0], density, high)[0];
  // With no fog to speak of: so much of the light going up, whether the place is just over the lights or well up.
  expect(read(FOG_LOW, 1e-9, 80) / (each * FOG_SENDS)).toBeCloseTo(1, 3);
  expect(read(40, 1e-9, 80) / (each * FOG_SENDS)).toBeCloseTo(1, 3);
  // In a fog of optical depth 1.6 from the ground up: at the ground, more by what is on its way back down; over the top, less by what did not come through.
  const depth = 0.02 * 80, soaked = (y: number): number => read(y, 0.02, 80) / read(y, 1e-9, 80);
  expect(soaked(0)).toBeCloseTo((1 + 2 * FOG_SOAK * depth) / (1 + FOG_SOAK * depth), 6);
  expect(soaked(40)).toBeCloseTo((1 + 2 * FOG_SOAK * depth * Math.exp(-0.5)) / (1 + FOG_SOAK * depth), 6);
  expect(soaked(2000)).toBeCloseTo(1 / (1 + FOG_SOAK * depth), 6);
  expect(soaked(0)).toBeGreaterThan(soaked(2000));
  // Nearly all of it comes through: fog turns light aside and takes none.
  expect(soaked(2000)).toBeGreaterThan(0.8);
  // The shares the light is read at add up to all of it.
  expect(FOG_WIDE.reduce((sum, wide) => sum + wide.share, 0)).toBeCloseTo(1, 12);
});

test('how far along a line the fog comes to an optical depth is the other way round from how much fog a way has', () => {
  for (const [from, way, depth] of [[0, 0, 1], [44, 0.3, 0.2], [300, -0.6, 0.5], [44, -0.2, 2]] as const) {
    const far = fogFar(depth, from, way, 0.02, 80), level = Math.sqrt(1 - way * way);
    expect(domeHaze(new Vector3(level, way, 0), far, 0.02, from, 80)).toBeCloseTo(depth, 6);
  }
  // Level through an even haze: so many metres.
  expect(fogFar(1, 0, 0, 0.02)).toBeCloseTo(50, 9);
  // A line that climbs out of the fog never comes to more than there is over it.
  expect(fogFar(5, 0, 0.5, 0.02, 80)).toBe(Infinity);
  expect(fogFar(1, 0, 0, 0)).toBe(Infinity);
});

test('an eye over the fog sees it bright along a road and dark over empty land; along a lit street the light is whole a block or two off', () => {
  const map = fogLights([...road, ...houses])!;
  const down = (x: number, z: number): number => {
    const eye = [x - 600, 1200, z] as const, way = new Vector3(600, -1200, 0).normalize();
    return bright(fogGlow(map, eye, [way.x, way.y, way.z], 1200 / -way.y, 0.02, 80));
  };
  const overRoad = down(0, 0), overDark = down(0, 500), overHouses = down(0, 1400);
  expect(overRoad).toBeGreaterThan(0);
  expect(overHouses).toBeGreaterThan(0);
  // (Dark land half a kilometre from any light has a little of the light of both, spread wide: a few parts in a hundred.)
  expect(overDark).toBeLessThan(overRoad * 0.1);
  // The road's lamps are stronger and closer together than the houses' windows: its fog is the brighter.
  expect(overRoad).toBeGreaterThan(overHouses);
  // From over the fog, looking up or level: no fog, no light.
  expect(fogGlow(map, [0, 1200, 0], [0, 1, 0], 1e5, 0.02, 80)).toEqual([0, 0, 0]);
  expect(fogGlow(map, [0, 1200, 0], [1, 0, 0], 1e5, 0.02, 80)).toEqual([0, 0, 0]);
  // In the street, looking along it: the veil is whole a block or two off, and no brighter beyond.
  const along = (far: number): number => bright(fogGlow(map, [-900, 8, 0], [1, 0, 0], far, 0.02, 80));
  expect(along(20)).toBeLessThan(along(400) * 0.5);
  expect(along(4000)).toBeCloseTo(along(400), 4);
  // A thinner place in the fog (its patches) has less of it in the way, and less light in that.
  expect(bright(fogGlow(map, [-900, 8, 0], [1, 0, 0], 30, 0.02, 80, 0.3))).toBeLessThan(along(30));
  // Looking down against the light it is brighter than looking level at the same fog, by the lean.
  expect(FOG_LEAN).toBeGreaterThan(0);
  expect(FOG_PLACES).toBeGreaterThanOrEqual(4);
});

test('the shader reads the same map at the same levels, and the haze\'s patches are taken where the fog is under an eye in the air', () => {
  const shader = fogGlowShader('town');
  expect(shader).toContain('uniform sampler2D townMap;');
  expect(shader).toContain('vec3 townGlow(vec3 way, float far, float thick)');
  expect(shader.match(/textureLod\(townMap/g)).toHaveLength(1 + FOG_WIDE.length);
  for (const wide of FOG_WIDE) expect(shader).toContain(`log2(max(${Number.isInteger(wide.across) ? wide.across + '.0' : wide.across} * h / square, 1.0))).rgb * ${wide.share}`);
  expect(shader).toContain(String(FOG_SENDS));
  expect(shader).toContain(`for (int i = 0; i < ${FOG_PLACES}; i++)`);
  expect(hazePatches).toContain('float hazePatchesIn(vec3 start, vec3 end, vec2 patches, float high, float banks)');
  expect(hazePatches).toContain('start.y > 3.0 * high');
  expect(hazePatches).toContain(HAZE_PATCH_OVER.toFixed(2));
  expect(hazePatches).toContain(`at / ${HAZE_BANK.toFixed(1)}`);
});
