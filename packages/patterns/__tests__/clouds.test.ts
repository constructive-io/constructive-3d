import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';

import { bakePattern, CLOUD_RINGS, cloudDepths, cloudGlow, cloudHeights, cloudKinds, cloudLayer, iceDrawn, iceLeft, iceTrails, LAMP_UP, type PatternImage, patternNodeTypes, patterns, patternsCatalog } from '../dist/index.js';

const contexts = patterns();
function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
type Sheet = { positions: number[]; indices: number[]; uvs: number[]; image: PatternImage; sky: boolean; opacity?: number };
const build = (text: string) => value(evaluateFrame(value(compileScene({ path: 'c.c3d', text }, { contexts })), 0)).contexts.geo;
const refused = (text: string): string => {
  const made = evaluateFrame(value(compileScene({ path: 'c.c3d', text }, { contexts })), 0);
  return 'diagnostics' in made ? made.diagnostics[0].message : 'built';
};
const names = Object.keys(cloudKinds);
const clouds = patternNodeTypes().find(node => node.type === 'c3d::clouds')!;
const made = (props: Record<string, unknown>, time?: number) => (clouds.evaluate({
  path: '/geo/sky', props: { ...Object.fromEntries((clouds.props ?? []).filter(prop => prop.default !== undefined).map(prop => [prop.name, prop.default])), ...props },
  inputs: time === undefined ? {} : { time },
} as never) as { geometry: Sheet; image: PatternImage }).geometry;
/** How much of an image is cloud: its alpha, averaged, from 0 to 1. */
const cover = (image: PatternImage) => image.pixels.reduce((sum, byte, i) => (i % 4 === 3 ? sum + byte : sum), 0) / (image.pixels.length / 4) / 255;

test('every kind of cloud is a pattern with sky between its clouds, the same every time, repeating with no seam', () => {
  expect(names).toEqual(['cumulus', 'stratocumulus', 'altocumulus', 'cirrus', 'stratus', 'overcast', 'towering', 'puffs', 'nimbus']);
  for (const name of names) {
    const { image } = bakePattern(cloudKinds[name], { resolution: 64, params: { coverage: 0.5 } }, name), n = 64;
    expect(bakePattern(cloudKinds[name], { resolution: 64, params: { coverage: 0.5 } }, name).image.pixels).toEqual(image.pixels);
    expect(Object.keys(cloudHeights)).toContain(name);
    // Half covered, there is cloud and there is clear sky; overcast thins but does not break, and as it comes is cloud all over.
    const alphas = image.pixels.filter((_, i) => i % 4 === 3);
    // (Cirrus is thin: sky shows through even its thickest strand.)
    expect([name, name === 'overcast' || Math.min(...alphas) < 40, Math.max(...alphas) > (name === 'cirrus' ? 90 : 150)]).toEqual([name, true, true]);
    if (name === 'overcast') expect(Math.min(...bakePattern(cloudKinds[name], { resolution: 32 }).image.pixels.filter((_, i) => i % 4 === 3))).toBe(255);
    // Where there is cloud changes no more across the image's edge than between two lines of pixels somewhere inside.
    const step = (i: number) => {
      let across = 0, up = 0;
      for (let k = 0; k < n; k++) for (let c = 0; c < 4; c++) { across += Math.abs(image.pixels[(k * n + i % n) * 4 + c] - image.pixels[(k * n + (i + 1) % n) * 4 + c]); up += Math.abs(image.pixels[((i % n) * n + k) * 4 + c] - image.pixels[(((i + 1) % n) * n + k) * 4 + c]); }
      return Math.max(across, up);
    };
    let inside = 0;
    for (let i = 0; i < n - 1; i++) inside = Math.max(inside, step(i));
    expect([name, step(n - 1) <= inside * 1.5 + 64]).toEqual([name, true]);
  }
});

test('more coverage is more cloud, for every kind', () => {
  for (const name of names) {
    const at = (coverage: number) => cover(bakePattern(cloudKinds[name], { resolution: 48, params: { coverage } }).image);
    expect([name, at(0.1) < at(0.5), at(0.5) < at(0.9)]).toEqual([name, true, true]);
  }
  expect(cover(bakePattern(cloudKinds.cumulus, { resolution: 48, params: { coverage: 0 } }).image)).toBeLessThan(0.05);
  // Softer edges fade further: more pixels are neither clear nor solid.
  const partly = (softness: number) => bakePattern(cloudKinds.cumulus, { resolution: 48, params: { softness } }).image.pixels.filter((byte, i) => i % 4 === 3 && byte > 20 && byte < 235).length;
  expect(partly(0.4)).toBeGreaterThan(partly(0.03));
});

test('a field of cumulus is heaps of many sizes, gathered in one place and few in another', () => {
  const n = 128, image = bakePattern(cloudKinds.cumulus, { resolution: n }).image;
  const solid = (i: number, j: number) => image.pixels[(((j + n) % n) * n + (i + n) % n) * 4 + 3] > 128;
  // Each cloud, as the pixels of it that touch, the image taken to repeat.
  const seen = new Uint8Array(n * n), sizes: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    if (seen[j * n + i] || !solid(i, j)) continue;
    let size = 0;
    const waiting = [[i, j]];
    seen[j * n + i] = 1;
    while (waiting.length) {
      const [a, b] = waiting.pop()!;
      size++;
      for (const [da, db] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = (a + da + n) % n, y = (b + db + n) % n;
        if (!seen[y * n + x] && solid(x, y)) { seen[y * n + x] = 1; waiting.push([x, y]); }
      }
    }
    sizes.push(size);
  }
  sizes.sort((a, b) => a - b);
  // Many clouds, most of them small, and a few each many times the size of the one in the middle of the list.
  expect(sizes.length).toBeGreaterThan(20);
  const middle = sizes[sizes.length >> 1];
  expect(sizes.at(-1)!).toBeGreaterThan(middle * 12);
  expect(sizes.filter(size => size > middle * 4).length).toBeGreaterThanOrEqual(3);
  expect(sizes.filter(size => size < middle / 3).length).toBeGreaterThanOrEqual(5);
  // And not evenly spread: of the image's sixteen squares, the fullest holds several times what the emptiest does.
  const squares = new Array<number>(16).fill(0);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (solid(i, j)) squares[Math.floor(j / 32) * 4 + Math.floor(i / 32)]++;
  expect(Math.max(...squares)).toBeGreaterThan((Math.min(...squares) + 20) * 3);
});

test('c3d::clouds gives a level sheet at the height of its kind, marked for the sky', () => {
  const sheet = made({});
  expect(sheet.sky).toBe(true);
  expect(sheet.positions).toHaveLength(25 * 25 * 3);
  expect(sheet.indices).toHaveLength(24 * 24 * 6);
  // Cumulus floats at 1500 and the sheet reaches 40 heights each way.
  expect(new Set(sheet.positions.filter((_, i) => i % 3 === 1))).toEqual(new Set([1500]));
  expect([Math.min(...sheet.positions), Math.max(...sheet.positions)]).toEqual([-60000, 60000]);
  expect(made({ kind: 'cirrus' }).positions[1]).toBe(9000);
  expect(made({ kind: 'cirrus', height: 6000, reach: 5 }).positions.slice(0, 3)).toEqual([-30000, 6000, -30000]);
  // A cloud is laid at its true size: one tile of cumulus is 6000 across, and twice that at scale 2.
  const span = (one: Sheet) => Math.max(...one.uvs.filter((_, i) => i % 2 === 0)) - Math.min(...one.uvs.filter((_, i) => i % 2 === 0));
  expect(span(sheet)).toBeCloseTo(120000 / 6000, 9);
  expect(span(made({ scale: 2 }))).toBeCloseTo(120000 / 12000, 9);
  // Settings reach the pattern: more coverage, another seed, other colours.
  expect(cover(made({ coverage: 0.9 }).image)).toBeGreaterThan(cover(sheet.image));
  expect(made({ seed: 3 }).image.pixels).not.toEqual(sheet.image.pixels);
  expect(made({ colors: { lit: '#ff0000', base: '#ff0000' } }).image.pixels.slice(0, 3)).toEqual([255, 0, 0]);
  expect(made({}).image).toBe(sheet.image);
  expect(made({ opacity: 0.5 }).opacity).toBe(0.5);
  expect(sheet.opacity).toBeUndefined();
});

test('the layer drifts downwind with time, and its image stays the one image', () => {
  const still = made({ speed: 10 }, 0), later = made({ speed: 10 }, 60);
  expect(later.image).toBe(still.image);
  expect(later.positions).toEqual(still.positions);
  // A wind from the west (270) carries the clouds east: after a minute at 10 a second, what was overhead is 600 east.
  const overhead = (sheet: Sheet, x: number, z: number) => { const at = sheet.positions.findIndex((v, i) => i % 3 === 0 && v === x && sheet.positions[i + 2] === z) / 3; return [sheet.uvs[at * 2], sheet.uvs[at * 2 + 1]]; };
  expect(overhead(later, 0, 0)[0]).toBeCloseTo(overhead(still, 0, 0)[0] - 600 / 6000, 9);
  expect(overhead(later, 0, 0)[1]).toBeCloseTo(overhead(still, 0, 0)[1], 9);
  // From the north (0) it is carried south, which is +z.
  const south = made({ speed: 10, wind: 0 }, 60);
  expect(overhead(south, 0, 0)[0]).toBeCloseTo(overhead(still, 0, 0)[0], 9);
  expect(overhead(south, 0, 0)[1]).toBeCloseTo(overhead(still, 0, 0)[1] + 600 / 6000, 9);
  // With no wind speed, time changes nothing.
  expect(made({}, 500).uvs).toEqual(made({}, 0).uvs);
});

test('in a scene: a kind by name, a cloud written as a pattern, and what is wrong said by name', () => {
  const [sky] = build('add /geo/sky clouds\nset kind altocumulus\nset coverage 0.7\nset resolution 32\nadd geo\nname clouds\nconnect /geo/sky/geometry /obj/clouds/geometry');
  expect((sky.outputs.geometry as unknown as Sheet).sky).toBe(true);
  expect((sky.outputs.image as unknown as PatternImage).width).toBe(32);
  const [own] = build('add /geo/sky clouds\nset definition {"size": 3000, "color": "#ffffff", "alpha": "step(0.5, @u)"}\nset resolution 8\nset height 800');
  const sheet = own.outputs.geometry as unknown as Sheet;
  expect(sheet.positions[1]).toBe(800);
  expect(cover(sheet.image)).toBe(0.5);
  expect(refused('add /geo/sky clouds\nset kind fog')).toContain('/geo/sky: kind must be one of cumulus, stratocumulus, altocumulus, cirrus, stratus, overcast, towering, puffs, nimbus');
  expect(refused('add /geo/sky clouds\nset coverage 2')).toContain('coverage must be a number from 0 to 1');
  expect(refused('add /geo/sky clouds\nset height 0')).toContain('height must be a number from 1 to 100000');
  expect(refused('add /geo/sky clouds\nset colors {"sky": "#000000"}')).toContain("this pattern has no colour 'sky': it has lit, base");
  // A host adds kinds of cloud of its own.
  const [, mine] = patternNodeTypes({ clouds: { smoke: { size: 500, color: '#333333', alpha: '0.5' } } });
  expect((mine.evaluate({ path: '/geo/s', props: { kind: 'smoke', resolution: 4 }, inputs: {} } as never) as { geometry: Sheet }).geometry.positions[1]).toBe(1500);
});

test('the catalogue has every kind of cloud, each with a scene that builds', () => {
  const catalog = patternsCatalog();
  expect(catalog.clouds.map(cloud => cloud.name)).toEqual(names);
  for (const cloud of catalog.clouds) {
    expect(cloud.about.length).toBeGreaterThan(50);
    expect(cloud.height).toBe(cloudHeights[cloud.name]);
    expect(cloud.colors.map(color => color.name)).toEqual(['lit', 'base']);
    expect(cloud.params.map(param => param.name)).toEqual(['coverage', 'softness']);
    expect(build(cloud.picture.scene).filter(entry => entry.type === 'c3d::clouds')).toHaveLength(1);
  }
  expect(catalog.cloudsByDay.map(one => one.name)).toEqual(['clouds-at-dawn', 'clouds-at-noon', 'clouds-at-dusk', 'clouds-at-night']);
  for (const one of catalog.cloudsByDay) expect(build(one.scene).filter(entry => entry.type === 'c3d::clouds')).toHaveLength(1);
});

test('a layer that holds to the horizon reaches it: looked down on from a height, no row of sky is left past its edge', () => {
  // A fog 170 to 470 m deep, as a marine layer is.
  const fog = made({ kind: 'stratus', height: 170, depth: 300, resolution: 8 }) as Sheet & { horizon?: number[] };
  expect(fog.horizon?.[3]).toBeGreaterThan(0);
  const level = fog.positions.filter((_, i) => i % 3 === 1 && fog.positions[i] === 170).length;
  const far = Math.max(...fog.positions.filter((_, i) => i % 3 === 0)), last = CLOUD_RINGS[CLOUD_RINGS.length - 1];
  expect(far).toBe(last * 40 * 170);
  expect(level).toBeGreaterThan(25 * 25);
  // From an eye over its top, the layer's edge lies under the horizon by the eye's height over how far off the edge
  // is. In pixels, for a picture 2160 tall through a 45 degree lens: well under one from 1,800 m, and from 12 km.
  const pixels = (eye: number) => (eye - 470) / far * (1080 / Math.tan(Math.PI / 8));
  expect(pixels(1800)).toBeLessThan(0.05);
  expect(pixels(12000)).toBeLessThan(0.25);
  // (A thousand kilometres out, which is where it used to end, left more than a row at 1000 tall from 1,800 m.)
  expect((1800 - 470) / (150 * 40 * 170) * (500 / Math.tan(Math.PI / 8))).toBeGreaterThan(1);
  // And still passes under the horizon at the last: a ring below the level of the origin.
  expect(Math.min(...fog.positions.filter((_, i) => i % 3 === 1))).toBeCloseTo(-0.06 * last * 40 * 170, 0);
});

test('a kind of cloud is one definition: its pattern, and the layer it makes', () => {
  type Deep = Sheet & { depth?: number; heap?: number; density?: number; horizon?: number[] };
  // Every built-in kind says how high it floats, how deep it is and how heaped; nothing about a kind is kept elsewhere.
  for (const name of names) {
    const { layer } = cloudKinds[name];
    expect(Object.keys(layer!)).toEqual(expect.arrayContaining(['height', 'depth', 'heap']));
    const sheet = made({ kind: name, resolution: 8 }) as Deep;
    expect(sheet.positions[1]).toBe(layer!.height);
    expect(sheet.depth).toBe(layer!.depth || undefined);
    expect(sheet.density).toBe(layer!.density);
  }
  // A cloud written in a scene says its layer the same way, and is then whole: nothing else need be set.
  const mist = { size: 2000, layer: { height: 300, depth: 120, heap: 0.2, density: 0.5, horizon: 1, resolution: 8 }, color: '#dddddd', alpha: '0.8' };
  const low = made({ definition: mist }) as Deep;
  expect([low.positions[1], low.depth, low.heap, low.density, low.image.width, low.horizon?.[3]]).toEqual([300, 120, 0.2, 0.5, 8, 0.8]);
  // What the node sets still stands over the kind's own; what the kind does not say is as any layer is.
  expect((made({ definition: mist, height: 900 }) as Deep).positions[1]).toBe(900);
  const bare = made({ definition: { size: 2000, color: '#ffffff', alpha: '1' }, resolution: 4 }) as Deep;
  expect([bare.positions[1], bare.depth, bare.density, bare.horizon]).toEqual([cloudLayer.height, undefined, undefined, undefined]);
  // And a layer is checked as the node's own settings are.
  const said = (layer: unknown) => { try { made({ definition: { ...mist, layer } }); return 'built'; } catch (error) { return (error as Error).message; } };
  expect(said({ thickness: 3 })).toContain("a layer has no 'thickness': it has height, depth, heap, density, horizon, resolution, fall, shear, veer, fuzz, lens, roll, mist");
  expect(said({ heap: 2 })).toContain('layer.heap must be a number from 0 to 1');
  expect(said(4)).toContain('layer must be an object');
  // A host's kind carries its layer too.
  const [, mine] = patternNodeTypes({ clouds: { smoke: { size: 500, layer: { height: 200, depth: 90 }, color: '#333333', alpha: '0.5' } } });
  const smoke = (mine.evaluate({ path: '/geo/s', props: { kind: 'smoke', resolution: 4 }, inputs: {} } as never) as { geometry: Deep }).geometry;
  expect([smoke.positions[1], smoke.depth]).toEqual([200, 90]);
});

test('a layer has depth: how deep and how heaped, by its kind or as set, for a renderer to draw as a volume', () => {
  type Deep = Sheet & { depth?: number; heap?: number; drift?: number; density?: number };
  for (const name of names) expect(Object.keys(cloudDepths)).toContain(name);
  // A towering cloud is as tall as it is broad or taller: its layer is deeper than a third of a tile of its image,
  // and a cloud is a part of a tile.
  expect(cloudDepths.towering).toBeGreaterThan(cloudKinds.towering.size! / 3);
  expect(cloudDepths.towering).toBeGreaterThan(cloudDepths.cumulus * 4);
  const heap = made({ kind: 'cumulus' }) as Deep;
  expect([heap.depth, heap.heap, heap.drift, heap.density]).toEqual([cloudDepths.cumulus, 1, 0, undefined]);
  // Cirrus is too thin to have any: it stays a sheet.
  const ice = made({ kind: 'cirrus' }) as Deep;
  expect([ice.depth, ice.heap]).toEqual([undefined, undefined]);
  // Set on the node, and a layer told to have none is a sheet too.
  const set = made({ kind: 'cumulus', depth: 1500, heap: 0.4, density: 2 }) as Deep;
  expect([set.depth, set.heap, set.density]).toEqual([1500, 0.4, 2]);
  expect((made({ kind: 'cumulus', depth: 0 }) as Deep).depth).toBeUndefined();
  // How far it has drifted, for billows that turn over as it goes.
  expect((made({ kind: 'cumulus', speed: 8 }, 10) as Deep).drift).toBe(80);
  // A cloud written as a pattern has no depth unless it is given one.
  const own = { size: 3000, color: '#ffffff', alpha: 'step(0.5, @u)' };
  expect((made({ kind: undefined, definition: own }) as Deep).depth).toBeUndefined();
  expect((made({ kind: undefined, definition: own, depth: 600 }) as Deep).depth).toBe(600);
});

test('cirrus is filaments, so its image is finer than the others unless a scene says how fine', () => {
  expect(made({ kind: 'cirrus' }).image.width).toBe(512);
  expect(made({ kind: 'cumulus' }).image.width).toBe(256);
  expect(made({ kind: 'cirrus', resolution: 64 }).image.width).toBe(64);
  // And it is thin: the mesh says how much less light it stops than the common run of cloud, though it has no depth.
  expect((made({ kind: 'cirrus' }) as unknown as { density?: number; depth?: number })).toMatchObject({ density: cloudKinds.cirrus.layer!.density });
  expect(cloudKinds.cirrus.layer!.density).toBeLessThan(1);
  expect((made({ kind: 'cirrus' }) as unknown as { depth?: number }).depth).toBeUndefined();
  expect((made({ kind: 'cumulus' }) as unknown as { density?: number }).density).toBeUndefined();
  expect((made({ kind: 'cirrus', density: 1 }) as unknown as { density?: number }).density).toBeUndefined();
  // Its trails lie one way: across them the cloud comes and goes many times more often than along them.
  const { pixels, width } = made({ kind: 'cirrus', resolution: 128, coverage: 0.9 }).image;
  const turns = (step: number): number => {
    let count = 0;
    for (let i = 0; i + step < width * width; i += 1) {
      if (step === 1 && i % width === width - 1) continue;
      const a = pixels[i * 4 + 3], b = pixels[(i + step) * 4 + 3];
      if ((a > 60) !== (b > 60)) count++;
    }
    return count;
  };
  expect(turns(width)).toBeGreaterThan(turns(1) * 2);
});

test('altocumulus is cloudlets in banks, with clear sky between the banks, and no firm edge to a cloudlet', () => {
  // A bank is packed and the sky between banks is clear: looked at a kilometre at a time, most of the sky is
  // either nearly all cloud or nearly none, and there is plenty of each.
  const { pixels, width } = bakePattern(cloudKinds.altocumulus, { resolution: 128 }).image, block = 16;
  let full = 0, clear = 0, blocks = 0;
  for (let by = 0; by < width; by += block) for (let bx = 0; bx < width; bx += block) {
    let sum = 0;
    for (let y = 0; y < block; y++) for (let x = 0; x < block; x++) sum += pixels[((by + y) * width + bx + x) * 4 + 3] / 255;
    const share = sum / (block * block);
    blocks++;
    if (share > 0.55) full++;
    if (share < 0.08) clear++;
  }
  expect(full / blocks).toBeGreaterThan(0.15);
  expect(clear / blocks).toBeGreaterThan(0.15);
  // More coverage is more of the sky in banks, not thicker cloudlets everywhere.
  const banks = (coverage: number) => cover(bakePattern(cloudKinds.altocumulus, { resolution: 64, params: { coverage } }).image);
  expect(banks(0.8)).toBeGreaterThan(banks(0.55) * 1.2);
  expect(banks(0.3)).toBeLessThan(banks(0.55) * 0.8);
  // Its cloudlets thin away from their middles: the layer says so, for the renderer; a heap does not.
  type Soft = Sheet & { fuzz?: number };
  expect((made({ kind: 'altocumulus', resolution: 16 }) as Soft).fuzz).toBe(cloudKinds.altocumulus.layer!.fuzz);
  expect(cloudKinds.altocumulus.layer!.fuzz).toBeGreaterThan(0.5);
  expect((made({ kind: 'cumulus', resolution: 16 }) as Soft).fuzz).toBeUndefined();
  expect((made({ kind: 'cumulus', resolution: 16, fuzz: 0.4 }) as Soft).fuzz).toBe(0.4);
  // (It is of a layer with depth: a sheet has no skin to be firm or not.)
  expect((made({ kind: 'cumulus', resolution: 16, fuzz: 0.4, depth: 0 }) as Soft).fuzz).toBeUndefined();
  expect(refused('add /geo/sky clouds\nset fuzz 2')).toContain('fuzz must be a number from 0 to 1');
  // And how much each cloud of it is a lens, thinning toward its edge from above and below at once.
  type Lens = Sheet & { lens?: number };
  expect((made({ kind: 'stratocumulus', resolution: 16 }) as Lens).lens).toBe(1);
  expect((made({ kind: 'cumulus', resolution: 16 }) as Lens).lens).toBeUndefined();
  expect((made({ kind: 'cumulus', resolution: 16, lens: 0.5 }) as Lens).lens).toBe(0.5);
  expect((made({ kind: 'stratocumulus', resolution: 16, depth: 0 }) as Lens).lens).toBeUndefined();
  expect(refused('add /geo/sky clouds\nset lens 2')).toContain('lens must be a number from 0 to 1');
  // And how much its top rolls in swells: a level sheet's does, a field of heaps has none unless it is asked for.
  type Rolling = Sheet & { roll?: number };
  expect((made({ kind: 'stratus', resolution: 16 }) as Rolling).roll).toBe(0.6);
  expect((made({ kind: 'cumulus', resolution: 16 }) as Rolling).roll).toBeUndefined();
  expect((made({ kind: 'cumulus', resolution: 16, roll: 0.5 }) as Rolling).roll).toBe(0.5);
  expect((made({ kind: 'stratus', resolution: 16, roll: 0 }) as Rolling).roll).toBeUndefined();
  expect((made({ kind: 'stratus', resolution: 16, depth: 0 }) as Rolling).roll).toBeUndefined();
  expect(refused('add /geo/sky clouds\nset roll 2')).toContain('roll must be a number from 0 to 1');
  // And the height over which it thins into the air over its top: none as a kind comes, and none for a sheet with
  // no depth, which has no top for mist to lie on.
  type Misty = Sheet & { mist?: number };
  expect((made({ kind: 'stratus', resolution: 16 }) as Misty).mist).toBeUndefined();
  expect((made({ kind: 'stratus', resolution: 16, mist: 40 }) as Misty).mist).toBe(40);
  expect((made({ kind: 'cumulus', resolution: 16, mist: 120 }) as Misty).mist).toBe(120);
  expect((made({ kind: 'stratus', resolution: 16, mist: 0 }) as Misty).mist).toBeUndefined();
  expect((made({ kind: 'stratus', resolution: 16, depth: 0, mist: 40 }) as Misty).mist).toBeUndefined();
  expect(refused('add /geo/sky clouds\nset mist 2500')).toContain('mist must be a number from 0 to 2000');
  // And how much it is banks and thin air inside, as fog in a street is: none as any kind comes, and none for a
  // sheet with no depth, which has no inside.
  type Wispy = Sheet & { wisps?: number };
  expect((made({ kind: 'stratus', resolution: 16 }) as Wispy).wisps).toBeUndefined();
  expect((made({ kind: 'stratus', resolution: 16, wisps: 0.7 }) as Wispy).wisps).toBe(0.7);
  expect((made({ kind: 'cumulus', resolution: 16, wisps: 1 }) as Wispy).wisps).toBe(1);
  expect((made({ kind: 'stratus', resolution: 16, wisps: 0 }) as Wispy).wisps).toBeUndefined();
  expect((made({ kind: 'stratus', resolution: 16, depth: 0, wisps: 1 }) as Wispy).wisps).toBeUndefined();
  expect(refused('add /geo/sky clouds\nset wisps 2')).toContain('wisps must be a number from 0 to 1');
});

test('puffs stand in groups with lanes of clear sky between, a few of some size among more that are small', () => {
  const { pixels, width } = bakePattern(cloudKinds.puffs, { resolution: 256 }).image, block = 32;
  // Looked at a kilometre at a time, most of the sky has no puff in it at all, and some of it has plenty.
  let empty = 0, busy = 0, blocks = 0;
  for (let by = 0; by < width; by += block) for (let bx = 0; bx < width; bx += block) {
    let sum = 0;
    for (let y = 0; y < block; y++) for (let x = 0; x < block; x++) sum += pixels[((by + y) * width + bx + x) * 4 + 3] / 255;
    blocks++;
    if (sum / (block * block) < 0.01) empty++;
    if (sum / (block * block) > 0.12) busy++;
  }
  expect(empty / blocks).toBeGreaterThan(0.35);
  expect(busy / blocks).toBeGreaterThan(0.08);
  // The puffs are of every size: counted by the runs of cloud along each row, the longest is several times the middling.
  const runs: number[] = [];
  for (let y = 0; y < width; y++) {
    let run = 0;
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] > 128) run++;
      else if (run) { runs.push(run); run = 0; }
    }
  }
  runs.sort((a, b) => a - b);
  expect(runs.length).toBeGreaterThan(40);
  expect(runs[runs.length - 1]).toBeGreaterThan(runs[Math.floor(runs.length / 2)] * 3);
  // And some are shreds, thinner than the rest: cloud that is neither clear sky nor solid.
  let shreds = 0, solid = 0;
  for (let i = 3; i < pixels.length; i += 4) {
    if (pixels[i] > 230) solid++;
    else if (pixels[i] > 70 && pixels[i] < 120) shreds++;
  }
  expect(shreds).toBeGreaterThan(solid * 0.04);
});

test('stratocumulus is a deck of pads with channels between them, not a field of separate clouds', () => {
  // (The layer is of lenses: there is cloud over a place where the image is a tenth cloud or more, a sliver of it
  // there and the layer's whole depth where the image is nearly all cloud.)
  const LEAST = 26;
  const size = 256, deck = (coverage: number) => bakePattern(cloudKinds.stratocumulus, { resolution: size, params: { coverage } }).image.pixels;
  // How much of the cloud is in its one largest piece, the image being a tile that repeats.
  const largest = (pixels: ArrayLike<number>) => {
    const cloud = (i: number) => pixels[i * 4 + 3] > LEAST, seen = new Uint8Array(size * size);
    let all = 0, most = 0;
    for (let start = 0; start < size * size; start++) {
      if (!cloud(start)) continue;
      all++;
      if (seen[start]) continue;
      let piece = 0;
      const stack = [start];
      seen[start] = 1;
      while (stack.length) {
        const i = stack.pop()!, x = i % size, y = (i - x) / size;
        piece++;
        for (const j of [y * size + (x + 1) % size, y * size + (x + size - 1) % size, ((y + 1) % size) * size + x, ((y + size - 1) % size) * size + x]) {
          if (!seen[j] && cloud(j)) { seen[j] = 1; stack.push(j); }
        }
      }
      most = Math.max(most, piece);
    }
    return { share: all / (size * size), joined: most / all };
  };
  // As it comes, most of the sky is cloud, and most of that cloud is one piece: the pads are joined. (The rest is
  // the pads standing apart where the deck is breaking up.)
  const usual = largest(deck(0.7));
  expect(usual.share).toBeGreaterThan(0.6);
  expect(usual.share).toBeLessThan(0.92);
  expect(usual.joined).toBeGreaterThan(0.7);
  // And a pad is not a slab. It is thick in its middle and thins all the way to the channel: of the sky that is
  // cloud, a good part is thin, a good part thick, and the rest between.
  const whole = deck(0.7), amounts = Array.from({ length: size * size }, (_, i) => whole[i * 4 + 3]).filter(amount => amount > LEAST);
  const part = (from: number, to: number) => amounts.filter(amount => amount > from && amount <= to).length / amounts.length;
  expect(part(LEAST, 110)).toBeGreaterThan(0.2);
  expect(part(110, 190)).toBeGreaterThan(0.2);
  expect(part(190, 255)).toBeGreaterThan(0.2);
  expect(cloudKinds.stratocumulus.layer!.lens).toBe(1);
  // The clear sky in it is channels and lanes, many of them, not one hole: clear pixels are near cloud.
  const pixels = deck(0.7);
  let clear = 0, edged = 0;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (pixels[(y * size + x) * 4 + 3] > LEAST) continue;
    clear++;
    let near = false;
    for (let d = 1; d <= 12 && !near; d++) for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
      if (pixels[(((y + dy + size) % size) * size + (x + dx + size) % size) * 4 + 3] > LEAST) { near = true; break; }
    }
    if (near) edged++;
  }
  expect(edged / clear).toBeGreaterThan(0.7);
  // More coverage closes the deck; less breaks it into pads and pieces.
  expect(largest(deck(0.95)).share).toBeGreaterThan(0.85);
  const broken = largest(deck(0.4));
  expect(broken.share).toBeLessThan(usual.share - 0.15);
  expect(broken.share).toBeGreaterThan(0.15);
});

test('towering cumulus stands on updrafts: strong cores of unequal strength, smaller ones round them, clear sky between', () => {
  const size = 256, { pixels } = bakePattern(cloudKinds.towering, { resolution: size }).image;
  const cloud = (i: number) => pixels[i * 4 + 3] > 128, seen = new Uint8Array(size * size), pieces: number[] = [];
  for (let start = 0; start < size * size; start++) {
    if (!cloud(start) || seen[start]) continue;
    let piece = 0;
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop()!, x = i % size, y = (i - x) / size;
      piece++;
      for (const j of [y * size + (x + 1) % size, y * size + (x + size - 1) % size, ((y + 1) % size) * size + x, ((y + size - 1) % size) * size + x]) {
        if (!seen[j] && cloud(j)) { seen[j] = 1; stack.push(j); }
      }
    }
    pieces.push(piece);
  }
  pieces.sort((a, b) => a - b);
  const all = pieces.reduce((sum, piece) => sum + piece, 0), metres = cloudKinds.towering.size! / size;
  // Most of the sky is clear, and the cloud is in several masses, not one and not a scatter of specks.
  expect(all / (size * size)).toBeGreaterThan(0.05);
  expect(all / (size * size)).toBeLessThan(0.4);
  const masses = pieces.filter(piece => piece * metres * metres > 500 * 500);
  expect(masses.length).toBeGreaterThanOrEqual(3);
  // They are not of a size: the greatest is several times the least of them, and is kilometres across.
  expect(masses[masses.length - 1]).toBeGreaterThan(masses[0] * 3);
  expect(Math.sqrt(masses[masses.length - 1]) * metres).toBeGreaterThan(2000);
  // More coverage is more of the country with towers over it.
  const share = (coverage: number) => cover(bakePattern(cloudKinds.towering, { resolution: 64, params: { coverage } }).image);
  expect(share(0.6)).toBeGreaterThan(share(0.3) * 1.4);
  expect(share(0.1)).toBeLessThan(share(0.3) * 0.6);
});

test('cirrus is ice that falls and is drawn out by the wind under it', () => {
  type Ice = Sheet & { ice?: { sources: PatternImage; fall: number; trail: number[]; veer: number }; depth?: number };
  const { fall, shear, veer } = cloudKinds.cirrus.layer!;
  expect([fall, shear, veer].every(part => typeof part === 'number' && part > 0)).toBe(true);
  // Ice falls a unit a second into wind slower by `shear` a unit: fallen `fall`, it lies half of shear times fall
  // squared upwind of where it formed. The wind is from the west as it comes, so the trail's far end is to the west.
  const sheet = made({ kind: 'cirrus', resolution: 64 }) as Ice, long = 0.5 * shear! * fall! ** 2;
  expect(sheet.ice).toMatchObject({ fall, veer, trail: [-long, 0] });
  // From the north, it lies to the north (-z); stronger shear draws it further, by as much; a longer fall by its square.
  expect((made({ kind: 'cirrus', resolution: 64, wind: 0 }) as Ice).ice!.trail).toEqual([0, -long]);
  expect((made({ kind: 'cirrus', resolution: 64, shear: shear! * 2 }) as Ice).ice!.trail[0]).toBeCloseTo(-long * 2, 6);
  expect((made({ kind: 'cirrus', resolution: 64, fall: fall! / 2 }) as Ice).ice!.trail[0]).toBeCloseTo(-long / 4, 6);
  // The pattern is where the ice forms, and the sheet keeps it. Its image is the trails seen from underneath:
  // the same size, and far more of the sky.
  const sources = sheet.ice!.sources;
  expect([sources.width, sheet.image.width]).toEqual([64, 64]);
  expect(sources.pixels).toEqual(bakePattern(cloudKinds.cirrus, { resolution: 64 }).image.pixels);
  expect(cover(sheet.image)).toBeGreaterThan(cover(sources) * 1.5);
  expect(made({ kind: 'cirrus', resolution: 64 }).image).toBe(sheet.image);
  // With no shear the ice falls straight down: still falling ice, with a trail of no length.
  const still = made({ kind: 'cirrus', resolution: 64, shear: 0 }) as Ice;
  expect(still.ice).toMatchObject({ fall, trail: [0, 0] });
  // With no fall it is a sheet as any other is, and its image the pattern's own; so is a layer with depth.
  const flat = made({ kind: 'cirrus', resolution: 64, fall: 0 }) as Ice;
  expect(flat.ice).toBeUndefined();
  expect(flat.image.pixels).toEqual(sources.pixels);
  expect((made({ kind: 'cirrus', resolution: 64, depth: 300 }) as Ice).ice).toBeUndefined();
  expect((made({ kind: 'cumulus', resolution: 64 }) as Ice).ice).toBeUndefined();
  // Any cloud a scene writes can be one of falling ice.
  const own = made({ definition: { size: 4000, layer: { height: 7000, fall: 900, shear: 0.01, veer: 0, resolution: 16 }, color: '#ffffff', alpha: 'step(0.8, @u)' } }) as Ice;
  expect(own.ice).toMatchObject({ fall: 900, trail: [-4050, 0], veer: 0 });
  // Where ice lies by how far it has fallen: by the square of its fall along the trail, turned as the wind turns.
  expect(iceDrawn(1, [3, 0], 0)).toEqual([3, 0]);
  expect(iceDrawn(0.5, [3, 0], 0)).toEqual([0.75, 0]);
  const [u, v] = iceDrawn(1, [1, 0], Math.PI / 2);
  expect([Math.abs(u) < 1e-9, v]).toEqual([true, -1]);
  // And how much of it there is: none where it forms, most a third of the way down, none where it is gone.
  expect([iceLeft(0), iceLeft(1)]).toEqual([0, 0]);
  expect(iceLeft(0.35)).toBeGreaterThan(iceLeft(0.1));
  expect(iceLeft(0.35)).toBeGreaterThan(iceLeft(0.8));
  // A trail seen from underneath is as long as it is said to be: one cell of ice, a quarter of the image long.
  const dot: PatternImage = { width: 32, height: 32, repeat: true, pixels: Array.from({ length: 32 * 32 * 4 }, (_, i) => (i % 4 === 3 ? (Math.floor(i / 4) === 16 * 32 + 24 ? 255 : 0) : 255)) };
  const seen = iceTrails(dot, [-0.25, 0], 0), row = (x: number) => seen.pixels[(16 * 32 + x) * 4 + 3];
  expect(row(22)).toBeGreaterThan(0);
  expect(row(17)).toBeGreaterThan(0);
  expect(row(14)).toBe(0);
  expect(row(26)).toBe(0);
  expect(seen.pixels[(20 * 32 + 20) * 4 + 3]).toBe(0);
  expect(refused('add /geo/sky clouds\nset kind cirrus\nset fall 9000')).toContain('fall must be a number from 0 to 5000');
  expect(refused('add /geo/sky clouds\nset kind cirrus\nset veer 120')).toContain('veer must be a number from 0 to 90');
});

test('the underside of a rain cloud is light in one place and dark in another', () => {
  // Nearly all of it is cloud, and what is seen is its underside: thick masses dark, thin places light.
  const { pixels, width } = bakePattern(cloudKinds.nimbus, { resolution: 128, params: { coverage: 0.95 } }).image;
  let least = 255, most = 0, cloud = 0;
  for (let i = 0; i < width * width; i++) {
    if (pixels[i * 4 + 3] > 250) cloud++;
    least = Math.min(least, pixels[i * 4 + 1]);
    most = Math.max(most, pixels[i * 4 + 1]);
  }
  expect(cloud).toBeGreaterThan(width * width * 0.9);
  expect(most - least).toBeGreaterThan(100);
});

test('a layer with depth takes the lamps under it, and carries their light on its base as a picture', () => {
  // One lamp, 170 units under the base: straight over it the base has the lamp's light over pi h squared, and a
  // height to the side a quarter of that.
  const one = cloudGlow({ points: [{ position: [100, 0, -50] }] }, 170)!;
  expect(one.region.slice(0, 2)).toEqual([100, -50]);
  expect(one.region[2]).toBeCloseTo(4 * 170, 6);
  expect(one.width).toBe(16);
  const light = (glow: typeof one, x: number, z: number, part = 0): number => {
    const pixel = 2 * glow.region[2] / glow.width, i = Math.floor((x - glow.region[0] + glow.region[2]) / pixel), j = Math.floor((z - glow.region[1] + glow.region[2]) / pixel);
    return (glow.pixels[(j * glow.width + i) * 4 + part] / 255) ** 2 * glow.peak;
  };
  // (Its picture is coarse: a pixel is half as wide as the cloud is high, and the lamp is where four of them meet,
  // so the middle of the nearest is an eighth of a height squared to the side.)
  expect(one.peak).toBeCloseTo(LAMP_UP / (Math.PI * 170 * 170) / (1 + 0.125) ** 2, 7);
  expect(light(one, 110, -40) / light(one, 110 + 170, -40)).toBeCloseTo((1 + 1.625) ** 2 / (1 + 0.125) ** 2, 1);
  // It is the warm light of a lamp unless the lamp says its own, and twice the strength is twice the light.
  expect(light(one, 110, -40, 2) / light(one, 110, -40, 0)).toBeCloseTo(0.46, 1);
  expect(cloudGlow({ points: [{ position: [100, 0, -50], color: [0, 0, 1] }] }, 170)!.pixels.slice(0, 3)).toEqual([0, 0, expect.any(Number)]);
  expect(cloudGlow({ points: [{ position: [100, 0, -50] }] }, 170, 2)!.peak).toBeCloseTo(2 * one.peak, 7);
  // A town: a lamp to every 1,600 square units for a kilometre each way. Over its middle the base has all the
  // light the town sends up from that much ground, and over its edge half of it; far to the side there is none.
  const town: { position: number[] }[] = [];
  for (let i = 0; i < 50; i++) for (let j = 0; j < 50; j++) town.push({ position: [i * 40 - 980, 2, j * 40 - 980] });
  const lit = cloudGlow({ points: town }, 172)!;
  expect(light(lit, 0, 0)).toBeGreaterThan(0.9 * LAMP_UP / 1600);
  expect(light(lit, 0, 0)).toBeLessThan(1.02 * LAMP_UP / 1600);
  expect(light(lit, 1000, 0) / light(lit, 0, 0)).toBeGreaterThan(0.35);
  expect(light(lit, 1000, 0) / light(lit, 0, 0)).toBeLessThan(0.6);
  expect(light(lit, 1000 + 3.5 * 170, 0) / light(lit, 0, 0)).toBeLessThan(0.03);
  // Points come in more than one form, and it is the same light from each.
  const places = [[100, 0, -50], [400, 0, 90]];
  const wrapped = cloudGlow({ points: places.map(position => ({ position })) }, 170)!;
  expect(cloudGlow(places, 170)).toEqual(wrapped);
  expect(cloudGlow({ samples: places.map(position => ({ position })) }, 170)).toEqual(wrapped);
  expect(cloudGlow({ primitive: 'points', vertices: places }, 170)).toEqual(wrapped);
  expect(cloudGlow({ points: places.map(position => ({ position, attributes: { color: [0, 0, 1] } })) }, 170)).toEqual(cloudGlow({ points: places.map(position => ({ position, color: [0, 0, 1] })) }, 170));
  // No lamps, or no strength: no picture.
  expect(cloudGlow({ points: [] }, 170)).toBeUndefined();
  expect(cloudGlow(undefined, 170)).toBeUndefined();
  expect(cloudGlow({ points: town }, 170, 0)).toBeUndefined();
  // The node takes them as its `lights`, for a layer with depth; a sheet with none has no base to light.
  const given = (props: Record<string, unknown>) => (clouds.evaluate({
    path: '/geo/sky', props: { ...Object.fromEntries((clouds.props ?? []).filter(prop => prop.default !== undefined).map(prop => [prop.name, prop.default])), ...props }, inputs: { lights: { points: town } },
  } as never) as { geometry: { glow?: typeof one } }).geometry.glow;
  expect(clouds.inputs?.map(input => input.name)).toEqual(['time', 'lights']);
  expect(given({ kind: 'stratus', height: 172 })).toEqual(lit);
  expect(given({ kind: 'stratus', height: 172, glow: 3 })!.peak).toBeCloseTo(3 * lit.peak, 4);
  expect(given({ kind: 'stratus', height: 172, glow: 0 })).toBeUndefined();
  expect(given({ kind: 'cirrus' })).toBeUndefined();
  expect(made({ kind: 'stratus' })).not.toHaveProperty('glow');
});
