import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';

import { type PatternImage, patternNodeTypes, patterns, patternsCatalog, waterKinds, waveAt } from '../dist/index.js';

const contexts = patterns();
function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
type Surface = { positions: number[]; indices: number[]; normals: number[]; uvs: number[]; image: PatternImage; normalImage?: PatternImage; roughness: number; water: boolean };
const build = (text: string) => value(evaluateFrame(value(compileScene({ path: 'w.c3d', text }, { contexts })), 0)).contexts.geo;
const refused = (text: string): string => {
  const made = evaluateFrame(value(compileScene({ path: 'w.c3d', text }, { contexts })), 0);
  return 'diagnostics' in made ? made.diagnostics[0].message : 'built';
};
const names = Object.keys(waterKinds);
const water = patternNodeTypes().find(node => node.type === 'c3d::water')!;
const made = (props: Record<string, unknown>, time?: number) => (water.evaluate({
  path: '/geo/w', props: { ...Object.fromEntries((water.props ?? []).filter(prop => prop.default !== undefined).map(prop => [prop.name, prop.default])), ...props },
  inputs: time === undefined ? {} : { time },
} as never) as { geometry: Surface }).geometry;
const heights = (surface: Surface) => surface.positions.filter((_, i) => i % 3 === 1);

test('a wave carries the surface up and down by its height, and runs toward its bearing', () => {
  const wave = [{ length: 10, height: 0.5, toward: 90, steep: 0 }];
  // With no steepness a corner only rises and falls, by the height each way.
  const seen = Array.from({ length: 200 }, (_, i) => waveAt(wave, i * 0.05, 3, 0));
  expect(Math.max(...seen.map(at => at.position[1]))).toBeCloseTo(0.5, 2);
  expect(Math.min(...seen.map(at => at.position[1]))).toBeCloseTo(-0.5, 2);
  for (const at of seen) expect([at.position[2], Math.hypot(...at.normal)].map(v => +v.toFixed(9))).toEqual([3, 1]);
  // It is the same all along its crest (here, along z), and repeats every length along its run.
  expect(waveAt(wave, 2, 0, 1).position[1]).toBeCloseTo(waveAt(wave, 2, 40, 1).position[1], 9);
  expect(waveAt(wave, 2, 0, 1).position[1]).toBeCloseTo(waveAt(wave, 12, 0, 1).position[1], 9);
  // Toward 90 is east, +x: a moment later the same height is found a little further east. In deep water a wave
  // ten long runs at about four a second.
  const speed = Math.sqrt(9.81 * 10 / (2 * Math.PI));
  expect(speed).toBeCloseTo(3.95, 2);
  expect(waveAt(wave, 2 + speed * 0.5, 0, 0.5).position[1]).toBeCloseTo(waveAt(wave, 2, 0, 0).position[1], 9);
  // Toward 0 is north, -z.
  const north = [{ length: 10, height: 0.5, toward: 0, steep: 0 }];
  expect(waveAt(north, 0, 2 - speed * 0.5, 0.5).position[1]).toBeCloseTo(waveAt(north, 0, 2, 0).position[1], 9);
  // The surface leans away from the rise: where the water climbs toward +x, it faces back toward -x.
  const rising = waveAt(wave, 0, 0, 0);
  expect(rising.normal[0]).toBeLessThan(-0.1);
  expect(rising.normal[1]).toBeGreaterThan(0.9);
  // Steepness draws the water toward the crests, and never so far that the surface folds: every normal still faces up.
  const steep = waterKinds.sea.waves!.map(each => ({ ...each, steep: 1 }));
  for (let i = 0; i < 400; i++) expect(waveAt(steep, i * 0.37, i * 0.11, 2).normal[1]).toBeGreaterThan(0);
  expect(waveAt([{ length: 10, height: 0.5, toward: 90, steep: 1 }], 0, 0, 0).position[0]).toBeCloseTo(0.5, 9);
  // Calmer is lower, and with no waves the surface is level.
  expect(waveAt(wave, 2.5, 0, 0, 0.5).position[1]).toBeCloseTo(waveAt(wave, 2.5, 0, 0).position[1] / 2, 9);
  expect(waveAt([], 4, 5, 6)).toEqual({ position: [4, 0, 5], normal: [0, 1, 0] });
});

test('c3d::water gives a surface of its size at its level, cut to follow the waves, with its edge left level', () => {
  expect(names).toEqual(['pond', 'pool', 'lake', 'river', 'harbour', 'sea']);
  const lake = made({ width: 80, depth: 40, level: 2 });
  // Cut 64 along its longer side and in proportion along the other.
  expect(lake.positions).toHaveLength(65 * 33 * 3);
  expect(lake.indices).toHaveLength(64 * 32 * 6);
  const xs = lake.positions.filter((_, i) => i % 3 === 0), zs = lake.positions.filter((_, i) => i % 3 === 2);
  expect([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]).toEqual([-40, 40, -20, 20]);
  // Its edge is at the level, and inside it the water rises and falls about it by no more than its waves together.
  const edge = heights(lake).filter((_, i) => i % 65 === 0 || i % 65 === 64 || i < 65 || i >= 65 * 32);
  expect(new Set(edge)).toEqual(new Set([2]));
  const most = waterKinds.lake.waves!.reduce((sum, wave) => sum + wave.height, 0), inside = heights(lake).map(y => y - 2);
  expect(Math.max(...inside)).toBeGreaterThan(most * 0.3);
  expect(Math.max(...inside.map(Math.abs))).toBeLessThanOrEqual(most + 1e-9);
  // Triangles face up, and it carries its colour, its ripples and how sharply it mirrors.
  const [a, b, c] = lake.indices.slice(0, 3).map(i => lake.positions.slice(i * 3, i * 3 + 3));
  expect((b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])).toBeGreaterThan(0);
  expect(lake.normals.filter((_, i) => i % 3 === 1).every(y => y > 0.5)).toBe(true);
  expect([lake.image.width, lake.normalImage!.width, lake.water]).toEqual([256, 256, true]);
  expect(lake.roughness).toBeCloseTo(0.06, 2);
  // A pond has no waves at all: it is level; calm 0 levels any water.
  expect(new Set(heights(made({ kind: 'pond', level: 1 })))).toEqual(new Set([1]));
  expect(new Set(heights(made({ kind: 'sea', calm: 0 })))).toEqual(new Set([0]));
  // Rougher is higher.
  const reach = (surface: Surface) => Math.max(...heights(surface)) - Math.min(...heights(surface));
  expect(reach(made({ kind: 'sea', width: 400, depth: 400, calm: 2 }))).toBeGreaterThan(reach(made({ kind: 'sea', width: 400, depth: 400 })) * 1.5);
});

test('waves come in groups: higher in some places than others, and the groups travel at half the waves\' speed', () => {
  const wave = [{ length: 10, height: 0.5, toward: 90, steep: 0 }], speed = Math.sqrt(9.81 * 10 / (2 * Math.PI));
  // The highest the water gets within one wave of a place.
  const crest = (x: number, z: number, time: number, groups: number) => Math.max(...Array.from({ length: 41 }, (_, i) => waveAt(wave, x + i * 0.25, z, time, 1, 0, groups).position[1]));
  // With no groups every crest is the wave's height; with them crests differ from place to place, by up to 0.8 of it.
  const plain = Array.from({ length: 30 }, (_, i) => crest(i * 37, i * 53, 0, 0)), grouped = Array.from({ length: 30 }, (_, i) => crest(i * 37, i * 53, 0, 1));
  expect(Math.max(...plain) - Math.min(...plain)).toBeLessThan(0.01);
  expect(Math.max(...grouped) - Math.min(...grouped)).toBeGreaterThan(0.25);
  expect(Math.max(...grouped)).toBeLessThanOrEqual(0.5 * 1.8 + 1e-9);
  expect(Math.min(...grouped)).toBeGreaterThanOrEqual(0.5 * 0.2 - 0.02);
  // A group is where it was, half a wave's travel on.
  for (const x of [3, 120, 777]) expect(Math.abs(crest(x + speed * 0.5 * 8, 40, 8, 1) - crest(x, 40, 0, 1))).toBeLessThan(0.09);
  // And not where it would be had it kept up with the waves.
  expect([3, 120, 777].some(x => Math.abs(crest(x + speed * 8, 40, 8, 1) - crest(x, 40, 0, 1)) > 0.09)).toBe(true);
  // The node says which way its ripples run and how widely they spread, for a renderer.
  const sea = made({ kind: 'sea', wind: 30 }) as Surface & { toward: number; spread: number };
  expect([sea.toward, sea.spread]).toEqual([120, 0.45]);
  expect((made({ kind: 'harbour' }) as Surface & { spread: number }).spread).toBe(1);
});

test('a wave too short for the squares the water is cut into is not built, and a longer one is', () => {
  const spread = (surface: Surface) => Math.max(...heights(surface)) - Math.min(...heights(surface));
  type Built = Surface & { swell: number; square: number; slope: number; unbuilt: number };
  // A harbour's waves are 2 to 7.5 long. Cut into squares of 0.3 they are all there; in squares of 37 none is, and
  // the water is level (a renderer's ripples are what is seen at that size).
  const near = made({ kind: 'harbour', width: 40, depth: 40, cuts: 128 }) as Built;
  expect(spread(near)).toBeGreaterThan(0.2);
  expect([near.square, near.unbuilt]).toEqual([0.3125, 0]);
  const wide = made({ kind: 'harbour', width: 6000, depth: 6000, cuts: 160 }) as Built;
  expect([spread(wide), wide.swell, wide.slope, wide.square]).toEqual([0, 0, 0, 37.5]);
  // What was not built is told to the renderer as how steep it was: all of it here, which is what the near water has as built.
  expect(wide.unbuilt).toBeCloseTo(near.slope, 6);
  // The open sea's long swell (46 and 27) is built in squares of 5; its shorter waves are left out.
  const whole = made({ kind: 'sea', width: 200, depth: 200, cuts: 200 }) as Built, far = made({ kind: 'sea', width: 1000, depth: 1000, cuts: 200 }) as Built;
  expect(spread(far)).toBeGreaterThan(0.8);
  // `swell` is the height of all that was built: 1.63 for the whole sea, 1.22 for the two long swells.
  expect(whole.swell).toBeCloseTo(1.63, 6);
  expect(far.swell).toBeCloseTo(1.22, 6);
  expect(far.slope ** 2 + far.unbuilt ** 2).toBeCloseTo(whole.slope ** 2, 5);
});

test('the water moves with time: its waves run and its ripples slide, on the one image', () => {
  const now = made({ kind: 'river', width: 60, depth: 60 }, 0), later = made({ kind: 'river', width: 60, depth: 60 }, 2);
  expect(later.image).toBe(now.image);
  expect(heights(later)).not.toEqual(heights(now));
  // A river flows toward 90, east, at 1.2 a second: after two seconds its ripples are 2.4 further east.
  expect(later.uvs[0]).toBeCloseTo(now.uvs[0] - 2.4 / 8, 9);
  expect(later.uvs[1]).toBeCloseTo(now.uvs[1], 9);
  // Wind turns the flow: at 90 more it runs south, +z.
  const turned = made({ kind: 'river', width: 60, depth: 60, wind: 90 }, 2);
  expect(turned.uvs[0]).toBeCloseTo(now.uvs[0], 9);
  expect(turned.uvs[1]).toBeCloseTo(now.uvs[1] + 2.4 / 8, 9);
  // The same time is the same water.
  expect(made({ kind: 'river', width: 60, depth: 60 }, 2).positions).toEqual(later.positions);
});

test('in a scene: a kind by name, colours changed, water written out, and what is wrong said by name', () => {
  const [bay] = build('add /geo/bay water\nset kind harbour\nset width 200\nset depth 120\nset resolution 16\nadd geo\nname bay\nconnect /geo/bay/geometry /obj/bay/geometry');
  expect((bay.outputs.geometry as unknown as Surface).water).toBe(true);
  expect((bay.outputs.image as unknown as PatternImage).width).toBe(16);
  const red = made({ kind: 'pond', resolution: 4, colors: { deep: '#ff0000', shallow: '#ff0000' } });
  expect(red.image.pixels.slice(0, 3)).toEqual([255, 0, 0]);
  const [own] = build('add /geo/w water\nset definition {"waves": [{"length": 8, "height": 0.2, "toward": 45}], "surface": {"color": "#204060", "roughness": "0.2"}}\nset resolution 4');
  const surface = own.outputs.geometry as unknown as Surface;
  expect(surface.roughness).toBeCloseTo(0.2, 2);
  expect(surface.normalImage).toBeUndefined();
  expect(Math.max(...heights(surface))).toBeGreaterThan(0.1);
  expect(refused('add /geo/w water\nset kind ocean')).toContain('/geo/w: kind must be one of pond, pool, lake, river, harbour, sea');
  expect(refused('add /geo/w water\nset width 0')).toContain('width must be a number from 0.01 to 100000');
  expect(refused('add /geo/w water\nset definition {"waves": [{"length": 0, "height": 1, "toward": 0}], "surface": {"color": "#204060"}}')).toContain('waves must each have a length above 0');
  expect(refused('add /geo/w water\nset definition {"waves": []}')).toContain('definition must be an object with a surface');
  expect(refused('add /geo/w water\nset colors {"foam": "#ffffff"}')).toContain("this pattern has no colour 'foam': it has deep, shallow");
  // A host adds waters of its own.
  const mine = patternNodeTypes({ waters: { mud: { surface: { color: '#5a4a35' } } } }).find(node => node.type === 'c3d::water')!;
  expect((mine.evaluate({ path: '/geo/m', props: { kind: 'mud', resolution: 4 }, inputs: {} } as never) as { geometry: Surface }).geometry.image.pixels.slice(0, 3)).toEqual([0x5a, 0x4a, 0x35]);
});

test('the catalogue has every kind of water, each with a scene that builds', () => {
  const catalog = patternsCatalog();
  expect(catalog.waters.map(one => one.name)).toEqual(names);
  for (const one of catalog.waters) {
    expect(one.about.length).toBeGreaterThan(50);
    expect(one.surface.colors.map(color => color.name)).toEqual(['deep', 'shallow']);
    expect(one.waves).toEqual(waterKinds[one.name].waves ?? []);
    expect(build(one.picture.scene).filter(entry => entry.type === 'c3d::water')).toHaveLength(1);
  }
});

test('a wind raises a sea: its waves, roughness and foam are worked out from how hard it blows and how far', () => {
  const { seaState } = jest.requireActual('../dist/index.js') as typeof import('../src/index');
  // Open sea under ten metres a second: the highest third of the waves about 2.1 metres, 7.3 seconds and 83 metres apart.
  const fresh = seaState(10);
  expect(fresh.height).toBeGreaterThan(1.8);
  expect(fresh.height).toBeLessThan(2.3);
  expect(fresh.period).toBeCloseTo(7.3, 1);
  expect(fresh.length).toBeCloseTo(83, 0);
  expect(fresh.waves.length).toBe(6);
  // Each train is as long as deep water makes a wave of its frequency, and the long ones run nearest the wind.
  expect(fresh.waves[1].length).toBeCloseTo(fresh.length, 1);
  expect(fresh.waves.map(wave => wave.length)).toEqual([...fresh.waves.map(wave => wave.length)].sort((a, b) => b - a));
  const off = (toward: number) => Math.min(toward, 360 - toward);
  expect(off(seaState(10, 0, 0).waves[0].toward)).toBeLessThan(off(seaState(10, 0, 0).waves[5].toward));
  // More wind, more sea, by the square of the wind; rougher, and more of it breaking. A light breeze breaks nothing.
  const light = seaState(3), gale = seaState(18);
  expect(gale.height / fresh.height).toBeCloseTo(3.24, 1);
  expect([light.foam, light.chop < fresh.chop, fresh.foam < gale.foam, gale.chop]).toEqual([0, true, true, 1]);
  // A wind that has crossed only a kilometre of water raises a lower, shorter sea than the same wind at sea.
  const young = seaState(10, 1000);
  expect(young.height).toBeLessThan(fresh.height * 0.4);
  expect(young.length).toBeLessThan(fresh.length * 0.3);
  // With room enough it is the open sea, and never more.
  expect(seaState(10, 1e7)).toEqual(fresh);
  // On the node: the sea's own waves are set aside for the wind's.
  const sea = (more: Record<string, unknown>) => made({ kind: 'sea', width: 400, depth: 400, ...more }) as { swell: number; chop: number; foam?: number; positions: number[] };
  const rise = (surface: { positions: number[] }) => Math.max(...surface.positions.filter((_, i) => i % 3 === 1));
  expect(rise(sea({ windSpeed: 18 }))).toBeGreaterThan(rise(sea({ windSpeed: 9 })) * 1.8);
  expect(sea({ windSpeed: 3 }).foam).toBeUndefined();
  expect(sea({ windSpeed: 3 }).chop).toBeLessThan(sea({}).chop);
  expect(refused('add /geo/w water\nset windSpeed 50')).toContain('windSpeed must be a number from 0 to 40');
});

test('a shore: waves shorten, turn to the beach, grow and break as the bed rises, and the swash has its reach', () => {
  const { shoreAt, shoreOf } = jest.requireActual('../dist/index.js') as typeof import('../src/index');
  // One swell 60 long and 0.5 high, running south-east onto a beach along the south edge of 400 by 400 of water.
  const swell = [{ length: 60, height: 0.5, toward: 135 }], shore = shoreOf(swell, 'south', 400, 400, 0.03);
  expect(shore.to).toEqual([0, 1]);
  // The swash runs sqrt(H L) up the beach, H being twice the height: sqrt(1 x 60).
  expect(shore.swash).toBeCloseTo(Math.sqrt(60), 6);
  expect(shore.period).toBeCloseTo(2 * Math.PI / Math.sqrt(9.81 * 2 * Math.PI / 60), 6);
  const [train] = shore.trains, last = train.k.length - 1;
  // Far out it is nearly the wave it was (it feels a bed twelve deep a little); coming in it shortens, and the part of it along the shore does not change, so it turns.
  expect(train.k[last] / train.k0).toBeGreaterThanOrEqual(1);
  expect(train.k[last] / train.k0).toBeLessThan(1.12);
  expect(train.k[8]).toBeGreaterThan(train.k[last] * 2);
  expect(Math.abs(train.toward[8]) / train.k[8]).toBeGreaterThan(0.95);
  expect(Math.abs(train.toward[last]) / train.k[last]).toBeLessThan(0.8);
  // It grows before it breaks.
  expect(Math.max(...train.grown)).toBeGreaterThan(1.15);
  // Deep water: nothing has broken and the depth is the slope times the distance out from the waterline.
  const out = shoreAt(shore, 0, -150, 0);
  expect(out.broken).toBe(0);
  expect(out.depth).toBeCloseTo(0.03 * (350 - shore.swash), 6);
  // In the shallows it has broken, and the surface stands no higher than the depth lets it.
  const inshore = shoreAt(shore, 0, 200 - shore.swash - 8, 0);
  expect(inshore.depth).toBeCloseTo(0.24, 6);
  expect(inshore.broken).toBeGreaterThan(0.5);
  for (let time = 0; time < 7; time += 0.7) expect(Math.abs(shoreAt(shore, 0, 200 - shore.swash - 8, time).position[1])).toBeLessThanOrEqual(0.39 * 0.24 + 1e-9);
  // Up the beach the surface is level and the depth is less than nothing.
  const beach = shoreAt(shore, 10, 199, 3);
  expect([beach.position, beach.normal, beach.depth < 0, beach.broken]).toEqual([[10, 0, 199], [0, 1, 0], true, 0]);
  // On the node: the mesh says how deep each corner is and how much has broken, and where the shore lies.
  const sea = made({ kind: 'sea', width: 400, depth: 400, shore: 'south', slope: 0.03 }) as unknown as { positions: number[]; shore: number[]; beach: number[]; bed: number[] };
  expect(sea.shore.length).toBe(sea.positions.length / 3 * 2);
  expect(sea.beach.slice(0, 1).concat(sea.beach.slice(3))).toEqual([0.03, 0, 1]);
  expect(sea.bed).toHaveLength(3);
  expect(Math.max(...sea.shore.filter((_, i) => i % 2 === 1))).toBeGreaterThan(0.5);
  expect((made({ kind: 'sea' }) as unknown as { shore?: number[] }).shore).toBeUndefined();
  expect(refused('add /geo/w water\nset shore up')).toContain('shore must be one of none, north, south, east, west');
});

test('water mirrors the sky, or the scene where it is asked to', () => {
  // Left as it comes the mesh says nothing: a renderer mirrors the sky in it. Asked, it says to mirror the scene.
  expect((made({ kind: 'harbour' }) as unknown as { mirror?: string }).mirror).toBeUndefined();
  expect((made({ kind: 'harbour', mirror: 'sky' }) as unknown as { mirror?: string }).mirror).toBeUndefined();
  expect((made({ kind: 'harbour', mirror: 'scene' }) as unknown as { mirror?: string }).mirror).toBe('scene');
  expect(refused('add /geo/w water\nset mirror glass')).toContain('mirror must be one of sky, scene');
});

test('rain on water: the mesh says how hard it rains, and says nothing when it does not', () => {
  expect((made({ kind: 'pond' }) as unknown as { rain?: number }).rain).toBeUndefined();
  expect((made({ kind: 'pond', rain: 0.6 }) as unknown as { rain?: number }).rain).toBe(0.6);
  expect(refused('add /geo/w water\nset rain 2')).toContain('rain must be a number from 0 to 1');
});
