import { compileScene, evaluateFrame, type GroundMark, type Result } from '@constructive-3d/core';

import { groundAnswer, groundFieldsOf, patterns } from '../dist/index.js';

const contexts = patterns();
function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const build = (text: string) => value(evaluateFrame(value(compileScene({ path: 'g.c3d', text }, { contexts })), 0)).contexts.geo;
const refused = (text: string): string => {
  const made = evaluateFrame(value(compileScene({ path: 'g.c3d', text }, { contexts })), 0);
  return 'diagnostics' in made ? made.diagnostics[0].message : 'built';
};
type Image = { width: number; height: number; pixels: number[] };
type Ground = { primitive: string; image: Image; blend?: { mask: Image; rect: number[]; layers: { image: Image; normalImage?: Image; size: number; roughness: number }[] } };
const output = (text: string, path: string, name: string) => build(text).find(node => node.path === path)!.outputs[name] as unknown;

test('land with nothing on it is its cover; with something on it, it answers', () => {
  const bare = output('add /geo/land ground\nset resolution 16\nset uneven 0', '/geo/land', 'geometry') as Ground;
  expect(bare.primitive).toBe('mesh');
  expect(bare.blend).toBeUndefined();

  const scene = [
    'add /geo/walk path', 'set points [[0, 0, 30], [0, 0, -30]]', 'set width 3',
    'add /geo/corner groundMark', 'set points [[-10, 0, 10]]', 'set radius 2',
    'add /geo/land ground', 'set resolution 16', 'set width 40', 'set depth 40', 'set uneven 0',
    'connect /geo/walk/geometry /geo/land/paths', 'connect /geo/corner/geometry /geo/land/marks',
  ].join('\n');
  const land = output(scene, '/geo/land', 'geometry') as Ground;
  const { mask, rect, layers } = land.blend!;
  expect(rect).toEqual([-20, -20, 40, 40]);
  // Bare earth, the path's surface, fallen leaves: each an image that repeats over so many metres.
  expect(layers).toHaveLength(3);
  for (const layer of layers) {
    expect(layer.image.pixels).toHaveLength(layer.image.width * layer.image.height * 4);
    expect(layer.size).toBeGreaterThan(0);
  }
  expect(layers[0].image).not.toBe(layers[2].image);
  // A hand's width to the pixel on a ground this small.
  expect(mask.width).toBe(500);
  const at = (x: number, z: number): number[] => {
    const i = Math.floor((x + 20) / 40 * mask.width), j = Math.floor((z + 20) / 40 * mask.height);
    return mask.pixels.slice((j * mask.width + i) * 4, (j * mask.width + i) * 4 + 4);
  };
  // In the middle of the path it is the path's surface and nothing else; out on the lawn it is none of the three.
  expect(at(0, 5)[1]).toBe(255);
  expect(at(0, 5)[0]).toBe(0);
  expect(at(12, 5).slice(0, 3)).toEqual([0, 0, 0]);
  // The grass grows as it does out on the lawn, give or take; where feet cut the corner it is thin, and partly earth.
  expect(Math.abs(at(12, 5)[3] - 128)).toBeLessThan(22);
  expect(at(-10, 10)[3]).toBeLessThan(60);
  let earth = 0;
  for (let x = -11.5; x <= -8.5; x += 0.25) for (let z = 8.5; z <= 11.5; z += 0.25) if (at(x, z)[0] > 127) earth++;
  expect(earth).toBeGreaterThan(30);
  // Beside the path the grass is yellowed, and there is earth along it in places but not all along it.
  let trodden = 0, strip = 0;
  for (let z = -19; z < 19; z += 0.2) { strip++; if (at(2.1, z)[0] > 127) trodden++; }
  expect(trodden).toBeGreaterThan(strip * 0.03);
  expect(trodden).toBeLessThan(strip * 0.92);
  let beside = 0, lawn = 0;
  for (let z = -19; z < 19; z += 0.2) { beside += at(2.2, z)[3]; lawn += at(12, z)[3]; }
  expect(beside).toBeLessThan(lawn * 0.93);
  // The same ground twice is the same; another seed is another ground.
  expect((output(scene, '/geo/land', 'geometry') as Ground).blend!.mask.pixels).toEqual(mask.pixels);
  expect((output(scene + '\nset seed 4', '/geo/land', 'geometry') as Ground).blend!.mask.pixels).not.toEqual(mask.pixels);
  // `response 0` is the ground that takes no notice.
  expect((output(scene + '\nset response 0', '/geo/land', 'geometry') as Ground).blend).toBeUndefined();
});

test('the fields are the marks drawn on the ground, and a tree\'s marks give shade, leaves and bare roots', () => {
  const tree: GroundMark[] = [
    { field: 'shade', at: [0, 0], radius: 5, strength: 0.85, soft: 0.45 },
    { field: 'litter', at: [0, 0], radius: 6, strength: 0.9, soft: 0.7 },
    { field: 'roots', at: [0, 0], radius: 1.2, soft: 0.7 },
    { field: 'unheard-of', at: [0, 0], radius: 3 },
  ];
  const fields = groundFieldsOf(tree, 20, 20, 100, 100), middle = 50 * 100 + 50, out = 50 * 100 + 95;
  expect(fields.shade[middle]).toBeCloseTo(0.85, 2);
  expect(fields.shade[out]).toBe(0);
  expect(fields.roots[middle]).toBeGreaterThan(0.95);
  // Two crowns over one place shade it more than either, and never more than wholly.
  const two = groundFieldsOf([tree[0], tree[0]], 20, 20, 100, 100);
  expect(two.shade[middle]).toBeCloseTo(1 - 0.15 * 0.15, 2);
  const answer = groundAnswer(fields, 20, 20, 100, 100, 0);
  const pixel = (index: number): number[] => answer.pixels.slice(index * 4, index * 4 + 4);
  // At the foot of the trunk: bare earth. Out beyond the crown: lawn as it was.
  expect(pixel(middle)[0]).toBeGreaterThan(127);
  expect(pixel(out).slice(0, 3)).toEqual([0, 0, 0]);
  // Leaves lie thick somewhere under the crown and not everywhere; and the grass in its shade is deeper than outside.
  let thick = 0, under = 0, vigour = 0;
  for (let j = 30; j < 70; j++) for (let i = 30; i < 70; i++) { under++; if (pixel(j * 100 + i)[2] > 127) thick++; vigour += pixel(j * 100 + i)[3]; }
  expect(thick).toBeGreaterThan(under * 0.1);
  expect(thick).toBeLessThan(under * 0.95);
  expect(vigour / under).toBeGreaterThan(pixel(out)[3] + 20);
});

test('grass grows unevenly of itself: in patches of several sizes, each place like its neighbours', () => {
  // Land with nothing on it, sixty metres square. Its cover is grass, so how well it grows is not one number.
  const grown = (more = '') => (output('add /geo/land ground\nset resolution 16\nset width 60\nset depth 60' + more, '/geo/land', 'geometry') as Ground).blend;
  const mask = grown()!.mask, n = mask.width, vigour = (i: number, j: number): number => mask.pixels[(j * n + i) * 4 + 3];
  expect(n).toBe(750);
  // Nothing else is on it: no earth, no path, no leaves.
  for (let k = 0; k < mask.pixels.length; k += 4) expect(mask.pixels[k] + mask.pixels[k + 1] + mask.pixels[k + 2]).toBe(0);
  // The mean of squares so many metres across, over the land.
  const means = (metres: number): number[] => {
    const side = Math.round(metres / 60 * n), out: number[] = [];
    for (let j = 0; j + side <= n; j += side) for (let i = 0; i + side <= n; i += side) {
      let sum = 0;
      for (let y = j; y < j + side; y += 3) for (let x = i; x < i + side; x += 3) sum += vigour(x, y);
      out.push(sum / Math.ceil(side / 3) ** 2);
    }
    return out;
  };
  const spread = (list: number[]): number => { const mean = list.reduce((a, b) => a + b, 0) / list.length; return Math.sqrt(list.reduce((a, b) => a + (b - mean) ** 2, 0) / list.length); };
  const all = means(0.24);
  // About a half, as a cover that is as it is; and well spread about it.
  expect(Math.abs(all.reduce((a, b) => a + b, 0) / all.length - 128)).toBeLessThan(12);
  expect(spread(all)).toBeGreaterThan(9);
  expect(Math.max(...all) - Math.min(...all)).toBeGreaterThan(60);
  // It differs from one stretch of fifteen metres to the next, and from one of three metres to the next: chance
  // that was fresh at every place would be the same in both, to within one part in a hundred.
  expect(spread(means(15))).toBeGreaterThan(3);
  expect(spread(means(3))).toBeGreaterThan(6);
  // And a place is like the place beside it: far more than it is like one taken anywhere.
  let beside = 0, anywhere = 0, count = 0;
  for (let j = 0; j < n; j += 7) for (let i = 0; i + 1 < n; i += 7) { beside += Math.abs(vigour(i, j) - vigour(i + 1, j)); anywhere += Math.abs(vigour(i, j) - vigour((i * 31 + 377) % n, (j * 17 + 211) % n)); count++; }
  expect(beside / count).toBeLessThan(anywhere / count * 0.15);
  // `uneven` is how much: none and the land is its cover and no more; and the more, the wider the spread.
  expect(grown('\nset uneven 0')).toBeUndefined();
  const less = grown('\nset uneven 0.3')!.mask.pixels.filter((_, k) => k % 4 === 3), more = grown('\nset uneven 1')!.mask.pixels.filter((_, k) => k % 4 === 3);
  expect(spread(less)).toBeLessThan(spread(more) * 0.4);
  // Only what lives grows unevenly: a ground of brick or gravel is even unless it is told otherwise.
  expect(grown('\nset kind brick')).toBeUndefined();
  expect(grown('\nset kind gravel\nset uneven 0.5')).toBeDefined();
  // The same ground twice is the same; another seed, other patches.
  expect(grown()!.mask.pixels).toEqual(mask.pixels);
  expect(grown('\nset seed 9')!.mask.pixels).not.toEqual(mask.pixels);
});

test('what a ground, a path and a mark refuse', () => {
  expect(refused('add /geo/land ground\nset kind lawn')).toContain('kind must be one of brick');
  expect(refused('add /geo/land ground\nset width 0')).toContain('width and depth must be numbers above 0');
  expect(refused('add /geo/land ground\nset response 2')).toContain('response must be a number from 0 to 1');
  expect(refused('add /geo/land ground\nset uneven 2')).toContain('uneven must be a number from 0 to 1');
  expect(refused('add /geo/walk path')).toContain('points must be a list of places');
  expect(refused('add /geo/walk path\nset points [[0, 0, 0]]')).toContain('a path needs two points or more');
  expect(refused('add /geo/walk path\nset points [[0, 0], [1, 1]]\nset kind pebbles')).toContain('kind must be one of');
  expect(refused('add /geo/m groundMark\nset points [[0, 0]]\nset field mud')).toContain('field must be one of shade, litter, roots, wear, surface, spill');
  expect(refused('add /geo/m groundMark\nset points [[0, 0]]\nset radius 0')).toContain('radius must be a number above 0');
  // A path says what it is made of and how far its stones are thrown.
  const marks = output('add /geo/walk path\nset points [[0, 0], [0, 10]]\nset width 2\nset kind cobbles', '/geo/walk', 'marks') as GroundMark[];
  expect(marks.map(mark => mark.field)).toEqual(['surface', 'spill']);
  expect(marks[0]).toMatchObject({ kind: 'cobbles', radius: 1.25, line: [[0, 0], [0, 10]] });
  expect(marks[1].radius).toBeCloseTo(2.25, 9);
});
