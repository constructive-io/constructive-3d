import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { compileScene, evaluateFrame, groundMarks, type Result } from '@constructive-3d/core';

import { plantKinds, plants } from '../dist/index.js';

const contexts = plants();

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

type Mesh = { primitive: string; positions: number[]; indices: number[]; colors?: number[]; normals?: number[] };
type Curve = { vertices: number[][]; radii?: number[] };
type Mark = { position: number[]; tangent: number[]; up: number[]; symbol: string; value?: number; radius: number };
const evaluate = (text: string) => evaluateFrame(value(compileScene({ path: 'plant.c3d', text }, { contexts })), 0);
const node = (path: string, text: string) => {
  const found = value(evaluate(text)).contexts.geo.find(entry => entry.path === path);
  if (!found) throw new Error('no node ' + path);
  return found.outputs;
};
const codes = (text: string) => {
  const result = evaluate(text);
  return 'diagnostics' in result ? result.diagnostics.map(diagnostic => diagnostic.code) : [];
};
const round = (n: number) => Number(n.toFixed(6)) || 0;
const lsystem = (...props: string[]) => node('/geo/l', ['add /geo/l lsystem', 'set seed 1', ...props].join('\n'));
const extent = (mesh: Mesh) => {
  let top = 0, reach = 0;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    top = Math.max(top, mesh.positions[i + 1]);
    reach = Math.max(reach, Math.hypot(mesh.positions[i], mesh.positions[i + 2]));
  }
  return { top, reach };
};

test('an L-system marks where the turtle stands at the letters it is asked to mark', () => {
  const { points, polylines } = lsystem('set axiom "F(2)[+(90)F(1)K(3)]^(90)F(1)K"', 'set marks K');
  expect((points as Mark[]).map(mark => ({
    ...mark, position: mark.position.map(round), tangent: mark.tangent.map(round), up: mark.up.map(round),
  }))).toEqual([
    { position: [2, 0, -1], tangent: [0, 0, -1], up: [0, 1, 0], symbol: 'K', value: 3, radius: 1 },
    { position: [2, 1, 0], tangent: [0, 1, 0], up: [-1, 0, 0], symbol: 'K', radius: 1 },
  ]);
  // No radius was set, so the curves are as they always were.
  expect((polylines as Curve[]).every(line => line.radii === undefined)).toBe(true);
  expect(lsystem('set axiom "FKF"').points).toEqual([]);
});

test('! sets the radius a stem is drawn to, and a branch starts at its own', () => {
  const { polylines, points } = lsystem('set axiom "!(0.4)F!(0.2)F[!(0.1)FK]!(0.05)F"', 'set marks K');
  expect((polylines as Curve[]).map(line => line.radii)).toEqual([[0.4, 0.4, 0.2], [0.1, 0.1], [0.2, 0.05]]);
  expect((points as Mark[])[0].radius).toBe(0.1);
});

test('/ and \\ roll the turtle about the way it faces', () => {
  const { polylines } = lsystem('set axiom "/(90)+(90)F"');
  expect((polylines as Curve[])[0].vertices[1].map(round)).toEqual([0, 1, 0]);
  const back = lsystem('set axiom "\\(90)+(90)F"').polylines as Curve[];
  expect(back[0].vertices[1].map(round)).toEqual([0, -1, 0]);
  // Rules are a JSON array, where a backslash is written twice.
  const ruled = lsystem('set axiom A', 'set rules ["A = \\\\(90)+(90)F"]').polylines as Curve[];
  expect(ruled[0].vertices[1].map(round)).toEqual([0, -1, 0]);
});

test('bad radii and marks are refused', () => {
  const bad = (...props: string[]) => codes(['add /geo/l lsystem', 'set seed 1', ...props].join('\n'));
  expect(bad('set axiom "!F"')).toEqual(['invalid-geometry']);
  expect(bad('set axiom "!(0)F"')).toEqual(['invalid-geometry']);
  expect(bad('set axiom F', 'set marks F')).toEqual(['invalid-geometry']);
});

test('a tube follows each curve at its radii and closes the far end', () => {
  const tube = node('/geo/t', ['add /geo/l lsystem', 'set seed 1', 'set axiom "^(90)!(0.5)F(2)!(0.25)F(2)"',
    'add /geo/t branchTube', 'set sides 4', 'set radius 2', 'connect /geo/l/polylines /geo/t/paths'].join('\n')).geometry as Mesh;
  // Each ring repeats its first corner, so a texture can wrap round the stem.
  expect(tube.positions).toHaveLength(3 * 5 * 3);
  expect((tube as Mesh & { uvs: number[] }).uvs).toHaveLength(2 * 5 * 3);
  expect(tube.indices).toHaveLength(3 * (2 * 4 * 2 + 2));
  const radius = (ring: number) => Math.hypot(tube.positions[ring * 15], tube.positions[ring * 15 + 2]);
  expect([0, 1, 2].map(ring => round(radius(ring)))).toEqual([1, 1, 0.5]);
  expect(tube.positions[31]).toBeCloseTo(4);
  expect(Object.isFrozen(tube.positions)).toBe(true);
});

test('a leaf grows along +X, is two-sided, and takes a colour', () => {
  const leaf = node('/geo/leaf', 'add /geo/leaf leaf\nset length 2\nset width 0.5\nset arch 0\nset fold 0\nset color "#ffffff"').geometry as Mesh;
  const xs = leaf.positions.filter((_, i) => i % 3 === 0), ys = leaf.positions.filter((_, i) => i % 3 === 1);
  expect([Math.min(...xs), Math.max(...xs)].map(round)).toEqual([0, 2]);
  expect(ys.every(y => Math.abs(y) < 1e-9)).toBe(true);
  expect(leaf.indices.length % 6).toBe(0);
  expect(leaf.colors!.slice(0, 3)).toEqual([1, 1, 1]);
  expect(codes('add /geo/leaf leaf\nset shape square')).toEqual(['invalid-geometry']);
});

test('a stamp makes its node afresh at each point, with parameters taken from the point', () => {
  const scene = (extra: string) => ['add /geo/l lsystem', 'set seed 1', 'set axiom "F(1)K(1)F(1)K(3)F(1)K(1)"', 'set marks K',
    'add /geo/s plantStamp', 'set type leaf', 'set props {"arch": 0, "fold": 0}', extra,
    'connect /geo/l/points /geo/s/points'].join('\n');
  const stamped = node('/geo/s', scene('set bind {"length": "value"}')).geometry as Mesh;
  const one = node('/geo/leaf', 'add /geo/leaf leaf').geometry as Mesh;
  expect(stamped.primitive).toBe('mesh');
  expect(stamped.positions).toHaveLength(one.positions.length * 3);
  const xs = stamped.positions.filter((_, i) => i % 3 === 0);
  // The middle leaf starts at x = 2 and is three long.
  expect(round(Math.max(...xs))).toBe(5);
  expect(codes(scene('set type plantStamp'))).toEqual(['invalid-stamp']);
});

test('a plant of a built-in kind stands as tall and as wide as it is told', () => {
  const plant = (...props: string[]) => node('/geo/p', ['add /geo/p plant', ...props].join('\n'));
  for (const kind of ['tree', 'oak', 'conifer', 'palm', 'shrub', 'willow', 'blossom', 'citrus', 'flower', 'bamboo', 'tropical']) {
    const { stems, leaves, points } = plant('set kind ' + kind, 'set height 2.5', 'set spread 1.5', 'set seed 2');
    const { top, reach } = extent(stems as unknown as Mesh);
    expect(top).toBeGreaterThan(2.45);
    expect(top).toBeLessThan(2.6);
    expect(reach).toBeGreaterThan(0.3);
    expect(reach).toBeLessThan(1);
    expect((points as Mark[]).length).toBeGreaterThan(7);
    expect((leaves as unknown as Mesh).colors).toHaveLength((leaves as unknown as Mesh).positions.length);
  }
  const first = plant('set kind tree', 'set seed 1').stems as unknown as Mesh;
  expect(plant('set kind tree', 'set seed 1').stems).toEqual(first);
  expect(plant('set kind tree', 'set seed 2').stems).not.toEqual(first);
  expect(codes('add /geo/p plant\nset kind cactus')).toEqual(['invalid-plant']);
  expect(codes('add /geo/p plant\nset kind tree\nset params {"petals": 3}')).toEqual(['invalid-plant']);
});

test('a plant can be defined in the scene, and can carry plants at its marks', () => {
  const frond = { fit: false, skeleton: { axiom: '!(0.01)F(1)L' }, stems: { sides: 3 }, leaves: { L: { length: 0.5 } } };
  const definition = {
    fit: false, params: { fronds: { default: 3, min: 1, max: 5 } }, derive: { rise: 'fronds/10' },
    skeleton: { axiom: '^(90)!(0.05)F(${rise})C(${fronds})', rules: ['C(n) ? n > 0 = [&(90)R]/(120)C(n-1)'], generations: 6 },
    leaves: { R: { type: 'c3d::plant', definition: frond } },
  };
  const scene = (extra = '') => `add /geo/p plant\nset definition ${JSON.stringify(definition)}\n${extra}`;
  const { points, leaves, stems } = node('/geo/p', scene());
  expect((points as Mark[]).map(mark => mark.symbol)).toEqual(['R', 'R', 'R']);
  expect(extent(stems as unknown as Mesh).top).toBeCloseTo(0.3);
  // Three fronds, each a metre of stem and a leaf, 120 degrees apart at the top of the stalk.
  const { top, reach } = extent(leaves as unknown as Mesh);
  expect(reach).toBeGreaterThan(1.4);
  expect(reach).toBeLessThan(1.6);
  expect(top).toBeLessThan(0.4);
  // A parameter is held to its limits.
  expect((node('/geo/p', scene('set params {"fronds": 9}')).points as Mark[])).toHaveLength(5);
});

test('the plants example evaluates', () => {
  const text = readFileSync(resolve(__dirname, '../../../docs/examples/plants.c3d'), 'utf8');
  const geo = value(evaluateFrame(value(compileScene({ path: 'plants.c3d', text }, { contexts })), 0)).contexts.geo;
  expect(geo.filter(entry => entry.type === 'c3d::plant')).toHaveLength(14);
});

test('a tropism bends each step toward its pull, and not at all when the turtle already faces it', () => {
  const end = (...props: string[]) => (lsystem('set axiom "FFFF"', ...props).polylines as Curve[])[0].vertices[4];
  expect(end().map(round)).toEqual([4, 0, 0]);
  const drooped = end('set bend 20');
  expect(drooped[1]).toBeLessThan(-0.5);
  expect(drooped[0]).toBeLessThan(4);
  expect(round(drooped[2])).toBe(0);
  expect(end('set bend 20', 'set tropism [0, 1, 0]')[1]).toBeCloseTo(-drooped[1]);
  expect(end('set bend 20', 'set tropism [1, 0, 0]').map(round)).toEqual([4, 0, 0]);
  expect(codes('add /geo/l lsystem\nset seed 1\nset axiom F\nset bend 5\nset tropism [0, 0, 0]')).toEqual(['invalid-geometry']);
});

test('bark roughens a tube and cuts long stretches into shorter rings', () => {
  const tube = (extra: string) => node('/geo/t', ['add /geo/l lsystem', 'set seed 1', 'set axiom "^(90)F(2)F(2)"',
    'add /geo/t branchTube', 'set sides 12', 'set radius 0.2', extra, 'connect /geo/l/polylines /geo/t/paths'].join('\n')).geometry as Mesh;
  const smooth = tube('set bark 0'), rough = tube('set bark 0.3\nset ridges 4');
  expect(smooth.positions).toHaveLength(3 * 13 * 3);
  expect(rough.positions.length).toBeGreaterThan(smooth.positions.length);
  const radii = (mesh: Mesh) => [...Array(12).keys()].map(j => Math.hypot(mesh.positions[j * 3], mesh.positions[j * 3 + 2]));
  expect(new Set(radii(smooth).map(round)).size).toBe(1);
  expect(Math.max(...radii(rough)) - Math.min(...radii(rough))).toBeGreaterThan(0.02);
  expect(tube('set bark 0.3\nset ridges 4')).toEqual(rough);
});

test('lobes, veins and an edge colour add detail to a leaf', () => {
  const leaf = (extra = '') => node('/geo/leaf', 'add /geo/leaf leaf\nset arch 0\nset fold 0\n' + extra).geometry as Mesh;
  const plain = leaf(), split = leaf('set lobes 3\nset lobeDepth 0.8');
  expect(plain.positions).toHaveLength(3 * 3 * 6);
  expect(split.positions.length).toBeGreaterThan(plain.positions.length);
  const widths = (mesh: Mesh) => mesh.positions.filter((_, i) => i % 3 === 2).map(Math.abs);
  // A notch: somewhere along the middle of the blade it narrows and widens again.
  const edge = widths(split).filter((_, i) => i % 3 === 0).slice(2, -2);
  expect(edge.some((w, i) => i > 0 && i < edge.length - 1 && w < edge[i - 1] && w < edge[i + 1])).toBe(true);
  expect(leaf('set veins 4\nset ribColor "#ffffff"').positions).toHaveLength(3 * 5 * 9);
  expect(codes('add /geo/leaf leaf\nset lobes 99')).toEqual(['invalid-geometry']);
});

test('a flower opens round +X and a fruit hangs below its stem', () => {
  const flower = node('/geo/f', 'add /geo/f flower\nset petals 6\nset length 1\nset open 90\nset curl 0\nset center 0').geometry as Mesh;
  const ys = flower.positions.filter((_, i) => i % 3 === 1), zs = flower.positions.filter((_, i) => i % 3 === 2);
  expect(Math.max(...ys)).toBeCloseTo(1, 1);
  expect(Math.min(...ys)).toBeCloseTo(-1, 1);
  expect(Math.max(...zs)).toBeGreaterThan(0.8);
  const more = node('/geo/f', 'add /geo/f flower\nset petals 6\nset layers 2').geometry as Mesh;
  expect(more.positions.length).toBeGreaterThan(flower.positions.length);
  const fruit = node('/geo/q', 'add /geo/q fruit\nset size 0.2\nset length 1.5\nset stalk 0.05').geometry as Mesh;
  const down = fruit.positions.filter((_, i) => i % 3 === 1);
  expect(Math.max(...down)).toBeCloseTo(-0.05);
  expect(Math.min(...down)).toBeCloseTo(-0.35);
  expect(codes('add /geo/f flower\nset petals 0')).toEqual(['invalid-geometry']);
});

test('grass is all leaves, and a weeping tree hangs below its boughs', () => {
  const grass = node('/geo/p', 'add /geo/p plant\nset kind grass\nset height 0.5');
  expect((grass.stems as unknown as Mesh).positions).toHaveLength(0);
  expect(extent(grass.leaves as unknown as Mesh).top).toBeGreaterThan(0.3);
  const willow = node('/geo/p', 'add /geo/p plant\nset kind willow').points as Mark[];
  // Most leaves on the withes point downward.
  expect(willow.filter(mark => mark.tangent[1] < 0).length).toBeGreaterThan(willow.length / 2);
});

type Image = { width: number; height: number; pixels: number[] };

test('a leaf can be drawn from a generated image on a plain strip', () => {
  const leaf = (extra = '') => node('/geo/leaf', 'add /geo/leaf leaf\nset detail image\nset segments 4\n' + extra).geometry as Mesh & { image: Image; uvs: number[] };
  const plain = leaf();
  expect(plain.positions).toHaveLength(3 * 3 * 5);
  expect(plain.indices).toHaveLength(3 * 2 * 2 * 4);
  expect(plain.uvs).toHaveLength(2 * 3 * 5);
  const { width, height, pixels } = plain.image;
  expect([width, height, pixels.length]).toEqual([128, 256, 128 * 256 * 4]);
  const alpha = (image: Image, x: number, y: number) => image.pixels[(y * image.width + x) * 4 + 3];
  // The middle of the blade is leaf and its corners are not.
  expect(alpha(plain.image, 64, 128)).toBe(255);
  expect(alpha(plain.image, 2, 250)).toBe(0);
  // The midrib is a different colour from the blade beside it.
  const green = (x: number) => plain.image.pixels[(128 * width + x) * 4 + 1];
  expect(Math.abs(green(64) - green(40))).toBeGreaterThan(10);
  // The same numbers give the same image, so leaves share it; a different seed grows different fine veins.
  expect(leaf().image).toBe(plain.image);
  expect(leaf('set seed 2').image).not.toBe(plain.image);
  const covered = (image: Image) => image.pixels.filter((value, i) => i % 4 === 3 && value).length;
  expect(covered(leaf('set lobes 4\nset lobeDepth 0.8').image)).toBeLessThan(covered(plain.image));
  expect(covered(leaf('set shape heart\nset width 0.8\nset holes 0.8').image))
    .toBeLessThan(covered(leaf('set shape heart\nset width 0.8').image));
  for (const venation of ['palmate', 'parallel', 'open', 'none']) expect(covered(leaf('set venation ' + venation).image)).toBeGreaterThan(2000);
  expect(codes('add /geo/leaf leaf\nset detail image\nset venation spiral')).toEqual(['invalid-geometry']);
  expect(codes('add /geo/leaf leaf\nset detail photo')).toEqual(['invalid-geometry']);
});

test('a spray is a twig of leaves drawn as one image, and a tuft is several leaves at a mark', () => {
  const leaf = (extra = '') => node('/geo/leaf', 'add /geo/leaf leaf\nset length 0.2\nset width 0.1\n' + extra).geometry as Mesh & { image?: Image; uvs?: number[] };
  const one = leaf('set detail image'), spray = leaf('set spray 9');
  // A spray is an image whatever `detail` says: a strip of two rows, 2.2 leaves long and as wide as its leaves reach.
  expect(spray.indices).toHaveLength(3 * 2 * 2 * 2);
  const size = extent(spray), image = spray.image as Image & { proportion: number };
  expect(size.reach).toBeGreaterThan(0.36);
  expect(size.reach).toBeLessThan(0.48);
  expect(image.proportion).toBeGreaterThan(0.4);
  expect(image.proportion).toBeLessThan(0.9);
  expect([image.width, image.height]).toEqual([Math.round(512 * image.proportion / 2) * 2, 512]);
  expect(leaf('set spray 9\nset sprayLength 3').image).toBe(image);
  expect(leaf('set spray 5').image).not.toBe(image);
  // Leaves cover less of a spray than a leaf covers of its own image, and what lies between them is leaf-coloured
  // though it is not drawn, so a far spray does not go dark at its edges.
  const share = (picture: Image) => picture.pixels.filter((value, i) => i % 4 === 3 && value).length / (picture.width * picture.height);
  expect(share(image)).toBeGreaterThan(0.15);
  expect(share(image)).toBeLessThan(share(one.image!));
  const corner = image.pixels.slice(0, 4);
  expect(corner[3]).toBe(0);
  expect(corner[1]).toBeGreaterThan(corner[0]);
  expect(corner[1]).toBeGreaterThan(corner[2]);
  // A shoot is not ruled: of nine leaves one or two may be missing, and those there are no two a size. (Each
  // leaf's own shade marks it out: a spray of nine has several, and never more than nine.)
  const shades = new Set<string>();
  for (let at = 0; at < image.pixels.length; at += 4) if (image.pixels[at + 3]) shades.add(image.pixels.slice(at, at + 3).join(','));
  expect(shades.size).toBeGreaterThan(20);
  // The twig runs up the middle from the bottom edge.
  const middle = (image.width / 2) * 4 + 8 * image.width * 4;
  expect(image.pixels[middle + 3]).toBe(255);
  // With a spray goes how its leaves lie, as slopes: flat where there is no leaf, and on the leaves no two alike,
  // each turned about its midrib, lifted or fallen, and curving over to its tip. One leaf alone has its own shape.
  const relief = (spray as unknown as { normalImage: Image }).normalImage;
  expect([relief.width, relief.height, relief.pixels.length]).toEqual([image.width, image.height, image.pixels.length]);
  expect((one as unknown as { normalImage?: Image }).normalImage).toBeUndefined();
  expect(relief.pixels.slice(0, 4)).toEqual([128, 128, 255, 255]);
  const lies = new Set<string>();
  let leaning = 0, leafy = 0;
  for (let at = 0; at < relief.pixels.length; at += 4) {
    const flat = relief.pixels[at] === 128 && relief.pixels[at + 1] === 128;
    if (image.pixels[at + 3] === 0) expect(flat).toBe(true);
    else {
      leafy++;
      if (Math.hypot(relief.pixels[at] - 127.5, relief.pixels[at + 1] - 127.5) > 12) leaning++;
      lies.add(`${Math.round(relief.pixels[at] / 16)},${Math.round(relief.pixels[at + 1] / 16)}`);
    }
    // Every slope faces out of the strip.
    expect(relief.pixels[at + 2]).toBeGreaterThan(127);
  }
  expect(leaning).toBeGreaterThan(leafy * 0.6);
  expect(lies.size).toBeGreaterThan(20);
  expect((leaf('set spray 9') as unknown as { normalImage: Image }).normalImage).toBe(relief);
  expect(codes('add /geo/leaf leaf\nset spray 1')).toEqual(['invalid-geometry']);
  expect(codes('add /geo/leaf leaf\nset spray 40')).toEqual(['invalid-geometry']);
  expect(codes('add /geo/leaf leaf\nset spray 6\nset sprayLength 0')).toEqual(['invalid-geometry']);

  // In a plant: `tuft` leaves at each mark, each leaning its own way, and `fine` kept for `realism fine`.
  const grown = (more: string) => node('/geo/p', `add /geo/p plant\nset definition {"skeleton": {"axiom": "^(90)F[+(40)L]F[-(40)L]FL", "generations": 1}, "leaves": {"L": {"length": 0.3, "width": 0.15${more}}}}`).leaves as unknown as Mesh & { image?: Image };
  const single = grown(''), tufted = grown(', "tuft": 3'), kept = grown(', "fine": {"spray": 9, "tuft": 3}');
  expect(tufted.indices).toHaveLength(single.indices.length * 3);
  expect(kept.indices).toEqual(single.indices);
  expect(kept.image).toBeUndefined();
  expect(grown(', "spray": 7, "tuft": 2').indices).toHaveLength(3 * 8 * 3 * 2);
  expect(codes('add /geo/p plant\nset definition {"skeleton": {"axiom": "FL"}, "leaves": {"L": {"tuft": 0}}}')).toEqual(['invalid-plant']);
});

test('a shoot is a tuft set along its twig, and leaves deep in a crown are darker and bluer than those at its edge', () => {
  const grown = (leaf: object) => node('/geo/p', `add /geo/p plant\nset seed 3\nset definition ${JSON.stringify({
    fit: false, params: { height: 6, spread: 5, thickness: 0.2 }, skeleton: { crown: { points: 260 } }, stems: { exponent: 2.3, tip: 0.01 },
    leaves: { L: { length: 0.3, width: 0.15, segments: 1, arch: 0, fold: 0, droop: false, ...leaf } } })}`) as unknown as
    { leaves: Mesh & { colors: number[] }; points: { position: number[]; tangent: number[]; along: number[]; back: number }[] };
  // A leaf here is one strip of four triangles on six corners; its first corner is at its stalk's side, where it stands.
  const feet = (mesh: Mesh) => Array.from({ length: mesh.positions.length / 18 }, (_, n) =>
    [0, 1, 2].map(c => (mesh.positions[n * 18 + c] + mesh.positions[n * 18 + 6 + c]) / 2));
  const ways = (mesh: Mesh) => Array.from({ length: mesh.positions.length / 18 }, (_, n) => {
    const d = [0, 1, 2].map(c => mesh.positions[n * 18 + 12 + c] - mesh.positions[n * 18 + 6 + c] + mesh.positions[n * 18 + 9 + c] - mesh.positions[n * 18 + c]), size = Math.hypot(...d);
    return d.map(part => part / size);
  });
  const burst = grown({ tuft: 4 }), shoot = grown({ tuft: 4, shoot: 1 }), { points } = shoot;
  expect(shoot.leaves.positions).toHaveLength(burst.leaves.positions.length);
  expect(points.length * 4 * 18).toBe(shoot.leaves.positions.length);
  // A crown says of each mark which way its twig runs there and how far back the twig is straight.
  for (const point of points) {
    expect(Math.hypot(...point.along)).toBeCloseTo(1, 6);
    expect(point.back).toBeGreaterThan(0);
  }
  let off = 0, behind = 0, burstLean = 0, shootLean = 0, burstRise = 0, shootRise = 0;
  const burstFeet = feet(burst.leaves), shootFeet = feet(shoot.leaves), burstWays = ways(burst.leaves), shootWays = ways(shoot.leaves);
  points.forEach((point, n) => {
    for (let k = 0; k < 4; k++) {
      const at = n * 4 + k, from = (foot: number[]) => foot.map((part, c) => part - point.position[c]);
      // A tuft's leaves all stand at the mark. A shoot's first does; each of the rest stands back along the twig,
      // no further than the twig is straight.
      expect(Math.hypot(...from(burstFeet[at]))).toBeLessThan(1e-6);
      const back = -from(shootFeet[at]).reduce((sum, part, c) => sum + part * point.along[c], 0), aside = Math.hypot(...from(shootFeet[at]).map((part, c) => part + point.along[c] * back));
      expect(aside).toBeLessThan(1e-6);
      if (k === 0) expect(Math.abs(back)).toBeLessThan(1e-6);
      else {
        expect(back).toBeGreaterThan(0);
        expect(back).toBeLessThanOrEqual(point.back + 1e-9);
        behind++;
      }
      const lean = (way: number[]) => Math.acos(Math.max(-1, Math.min(1, way.reduce((sum, part, c) => sum + part * point.along[c], 0))));
      burstLean += lean(burstWays[at]); shootLean += lean(shootWays[at]);
      burstRise += Math.abs(burstWays[at][1]); shootRise += Math.abs(shootWays[at][1]);
      off++;
    }
  });
  expect(behind).toBe(points.length * 3);
  // They lean on along the twig more than out from it, and lie nearer level.
  expect(shootLean / off).toBeLessThan(burstLean / off * 0.8);
  expect(shootRise / off).toBeLessThan(burstRise / off * 0.75);
  // Half a shoot is half way between.
  const half = ways(grown({ tuft: 4, shoot: 0.5 }).leaves);
  let halfRise = 0;
  for (const way of half) halfRise += Math.abs(way[1]);
  expect(halfRise / off).toBeLessThan(burstRise / off);
  expect(halfRise / off).toBeGreaterThan(shootRise / off);

  // `inner`: each leaf is one shade all over, as it was made. Deep in the crown it is darker, and bluer; at the edge it is not.
  const plain = grown({}), shaded = grown({ inner: 1 }), halfway = grown({ inner: 0.5 });
  expect(shaded.leaves.positions).toEqual(plain.leaves.positions);
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (const point of plain.points) for (let c = 0; c < 3; c++) { low[c] = Math.min(low[c], point.position[c]); high[c] = Math.max(high[c], point.position[c]); }
  let deep = 0, deepLight = 0, deepBlue = 0, rim = 0, rimLight = 0;
  plain.points.forEach((point, n) => {
    const far = Math.hypot(...point.position.map((part, c) => (part - (low[c] + high[c]) / 2) / ((high[c] - low[c]) / 2) * (c === 1 && part < (low[1] + high[1]) / 2 ? Math.sqrt(0.35) : 1)));
    const [r, g, b] = [0, 1, 2].map(c => shaded.leaves.colors[n * 18 + c] / plain.leaves.colors[n * 18 + c]);
    // One leaf, one tint: every corner the same.
    for (let corner = 1; corner < 6; corner++) expect(shaded.leaves.colors[n * 18 + corner * 3 + 1] / plain.leaves.colors[n * 18 + corner * 3 + 1]).toBeCloseTo(g, 6);
    expect(halfway.leaves.colors[n * 18 + 1] / plain.leaves.colors[n * 18 + 1]).toBeCloseTo((1 + g) / 2, 6);
    if (far < 0.35) { deep++; deepLight += g; deepBlue += b / r; expect([round(r), round(g), round(b)]).toEqual([0.62, 0.72, 0.8]); }
    if (far > 0.95) { rim++; rimLight += g; expect([round(r), round(g), round(b)]).toEqual([1.08, 1.05, 0.9]); }
    expect(g).toBeGreaterThanOrEqual(0.72 - 1e-9);
    expect(g).toBeLessThanOrEqual(1.05 + 1e-9);
  });
  expect(deep).toBeGreaterThan(0);
  expect(rim).toBeGreaterThan(0);
  expect(deepLight / deep).toBeLessThan(rimLight / rim - 0.25);
  expect(deepBlue / deep).toBeGreaterThan(1.2);
  const bad = (leaf: string) => codes(`add /geo/p plant\nset definition {"skeleton": {"axiom": "FL"}, "leaves": {"L": {${leaf}}}}`);
  expect([bad('"shoot": 2'), bad('"shoot": -0.1'), bad('"inner": 1.5')]).toEqual([['invalid-plant'], ['invalid-plant'], ['invalid-plant']]);
  // The oak is in shoots at `realism fine`, and shaded within at any.
  expect((plantKinds.oak.leaves as { L: { inner: number; fine: { shoot: number; tuft: number } } }).L).toMatchObject({ inner: 0.7, fine: { shoot: 1, tuft: 5 } });
});

test('a plant drawn with leaf images uses far fewer triangles, and its leaves share one image', () => {
  const plant = (detail: string) => node('/geo/p', `add /geo/p plant\nset kind tree\nset detail ${detail}`).leaves as unknown as Mesh & { image?: Image };
  const mesh = plant('mesh'), image = plant('image');
  expect(mesh.image).toBeUndefined();
  expect(image.image!.pixels).toHaveLength(128 * 256 * 4);
  expect(image.indices.length * 4).toBeLessThan(mesh.indices.length);
  // A blossom tree has leaves drawn with an image and flowers that are not: two meshes.
  const mixed = node('/geo/p', 'add /geo/p plant\nset kind blossom\nset detail image').leaves as unknown as { kind: string; geometries: Mesh[] };
  expect(mixed.kind).toBe('merge');
  expect(mixed.geometries).toHaveLength(2);
});

test('the leaves example evaluates', () => {
  const text = readFileSync(resolve(__dirname, '../../../docs/examples/leaves.c3d'), 'utf8');
  const geo = value(evaluateFrame(value(compileScene({ path: 'leaves.c3d', text }, { contexts })), 0)).contexts.geo;
  expect(geo.filter(entry => entry.type === 'c3d::leaf')).toHaveLength(7);
});

type Lines = { vertices: number[][]; radii: number[] }[];

test('stem widths follow Leonardo\'s rule, and thicken toward the ground when both ends are given', () => {
  const lines = (stems: object) => node('/geo/p', `add /geo/p plant\nset definition ${JSON.stringify({
    fit: false, skeleton: { axiom: '^(90)F[+F[+F][-F]][-F]', rules: [], generations: 0, angle: 30, step: 1 }, stems,
  })}`).polylines as unknown as Lines;
  // Three end shoots of width w: the fork below two of them is w * 2^(1/2), the trunk w * 3^(1/2).
  const [trunk, bough, twig, , other] = lines({ exponent: 2, base: 0.3 });
  const w = 0.3 / Math.sqrt(3);
  expect(trunk.radii.map(round)).toEqual([0.3, 0.3]);
  expect(bough.radii[1]).toBeCloseTo(w * Math.SQRT2);
  expect(twig.radii[1]).toBeCloseTo(w);
  expect(other.radii[1]).toBeCloseTo(w);
  expect(bough.radii[1] ** 2 + other.radii[1] ** 2).toBeCloseTo(trunk.radii[1] ** 2);
  // Only the end width given: every end shoot is that wide.
  expect(lines({ exponent: 2, tip: 0.01 })[0].radii[0]).toBeCloseTo(0.01 * Math.sqrt(3));
  // Both: ends at `tip`, the ground at `base`, each stem narrowing along its length, the rule still holding at forks.
  const both = lines({ exponent: 2, base: 0.3, tip: 0.01 });
  expect(both[0].radii[0]).toBeCloseTo(0.3);
  expect(both[2].radii[1]).toBeCloseTo(0.01);
  expect(both[0].radii[1]).toBeLessThan(both[0].radii[0]);
  expect(both[1].radii[0] ** 2 + both[4].radii[0] ** 2).toBeCloseTo(both[0].radii[1] ** 2);
  expect(codes(`add /geo/p plant\nset definition ${JSON.stringify({ skeleton: { axiom: 'F', rules: [], generations: 0 }, stems: { exponent: 9, base: 1 } })}`))
    .toEqual(['invalid-plant']);
  expect(codes(`add /geo/p plant\nset definition ${JSON.stringify({ skeleton: { axiom: 'F', rules: [], generations: 0 }, stems: { exponent: 2 } })}`))
    .toEqual(['invalid-plant']);
});

test('a plant sags under its own weight: thin stems hang, thick ones hold, upright ones stand', () => {
  const grow = (axiom: string, sag: number, stems: object = { radius: 1 }) => {
    const outputs = node('/geo/p', `add /geo/p plant\nset definition ${JSON.stringify({
      fit: false, skeleton: { axiom, rules: [], generations: 0, angle: 30, step: 1, sag }, stems, leaves: { L: { length: 0.2 } },
    })}`);
    return { lines: outputs.polylines as unknown as Lines, marks: outputs.points as unknown as { position: number[]; tangent: number[] }[] };
  };
  const end = (lines: Lines) => lines[lines.length - 1].vertices.at(-1)!;
  const pieces = (lines: Lines) => lines.flatMap(line => line.vertices.slice(1).map((p, k) => [line.vertices[k], p]));
  // A level stem of four pieces, one width throughout.
  const level = '!(0.05)FFFFL';
  expect(end(grow(level, 0).lines)[1]).toBeCloseTo(0);
  const hung = grow(level, 20);
  expect(end(hung.lines)[1]).toBeLessThan(-0.1);
  // It bends most at the held end, where it carries the most.
  const drop = pieces(hung.lines).map(([from, to]) => from[1] - to[1]);
  expect(drop).toHaveLength(4);
  expect(drop[0]).toBeGreaterThan(0);
  expect(drop[1] - drop[0]).toBeGreaterThan(drop[3] - drop[2]);
  // The leaf at its end moves and turns with it.
  expect(hung.marks[0].position).toEqual(end(hung.lines));
  expect(hung.marks[0].tangent[1]).toBeLessThan(-0.05);
  // Pieces keep their length.
  for (const [from, to] of pieces(hung.lines)) expect(Math.hypot(...to.map((c, i) => c - from[i]))).toBeCloseTo(1);
  // A thin shoot off a thick stem hangs far more than the stem does.
  const forked = grow('!(0.2)FF[!(0.02)+FFL]FF', 6).lines;
  const straight = grow('!(0.2)FF[!(0.02)+FFL]FF', 0).lines;
  const fall = (line: number) => end([straight[line]])[1] - end([forked[line]])[1];
  expect(forked).toHaveLength(3);
  expect(fall(1)).toBeGreaterThan(fall(0) * 5);
  // Straight up: nothing to bend it.
  expect(end(grow('^(90)!(0.05)FFFF', 50).lines).map(round)).toEqual([0, 4, 0]);
  expect(codes(`add /geo/p plant\nset definition ${JSON.stringify({ skeleton: { axiom: 'F', rules: [], generations: 0, sag: -1 } })}`)).toEqual(['invalid-plant']);
});

test('bark can be drawn from a repeating image on a plain tube', () => {
  const tube = (extra: string) => node('/geo/t', ['add /geo/l lsystem', 'set seed 1', 'set axiom "^(90)!(0.5)F(6)!(0.25)F(6)"',
    'add /geo/t branchTube', 'set sides 8', 'set bark 0.6', extra, 'connect /geo/l/polylines /geo/t/paths'].join('\n'))
    .geometry as Mesh & { uvs: number[]; colors?: number[]; image?: Image & { repeat?: boolean } };
  const shaped = tube(''), drawn = tube('set detail image\nset color "#806040"');
  expect(shaped.image).toBeUndefined();
  const image = drawn.image!;
  expect([image.width, image.height, image.pixels.length, image.repeat]).toEqual([128, 256, 128 * 256 * 4, true]);
  // The tube is not cut up to carry the bark, so it has far fewer triangles.
  expect(drawn.indices.length * 2).toBeLessThan(shaped.indices.length);
  expect(drawn.positions).toHaveLength(3 * 9 * 3);
  // Opaque everywhere, with cracks darker than ridges.
  const shades = image.pixels.filter((_, i) => i % 4 === 0);
  expect(image.pixels.filter((value, i) => i % 4 === 3 && value !== 255)).toHaveLength(0);
  expect(Math.max(...shades) - Math.min(...shades)).toBeGreaterThan(60);
  // Along the stem counts in turns round it, the image being twice as tall as wide: a stretch of length l and mean
  // radius r adds l / (2 pi r * 2). The first is 0.5 throughout; the second narrows to 0.25 and winds faster.
  const along = (ring: number) => drawn.uvs[ring * 9 * 2 + 1];
  expect(along(0)).toBe(0);
  expect(along(1)).toBeCloseTo(6 / (2 * Math.PI * 0.5 * 2));
  expect(along(2) - along(1)).toBeCloseTo(6 / (2 * Math.PI * 0.375 * 2));
  // It repeats: the two edges are no more different than neighbours are.
  const row = (y: number) => Array.from({ length: 128 }, (_, x) => image.pixels[(y * 128 + x) * 4]);
  const jump = (a: number[], b: number[]) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
  expect(jump(row(0), row(255))).toBeLessThan(jump(row(0), row(40)));
  // Each pattern is its own image, and the same numbers give the same one.
  const images = ['furrowed', 'plates', 'bands', 'smooth'].map(pattern => tube(`set detail image\nset pattern ${pattern}`).image);
  expect(new Set(images).size).toBe(4);
  expect(tube('set detail image\nset pattern plates').image).toBe(images[1]);
  expect(codes(['add /geo/t branchTube', 'set paths []', 'set detail image', 'set bark 0.5', 'set pattern stripes'].join('\n'))).toEqual(['invalid-geometry']);
  // A plant told to use images does so for its bark as well as its leaves.
  const stems = node('/geo/p', 'add /geo/p plant\nset kind tree\nset detail image').stems as unknown as { image?: Image };
  expect(stems.image!.pixels).toHaveLength(128 * 256 * 4);
});

test('drawn bark stands in relief, is as wide on a trunk as on a bough, and is darker where the ground wets it', () => {
  const tube = (extra: string) => node('/geo/t', ['add /geo/l lsystem', 'set seed 1', 'set axiom "^(90)!(0.5)F(6)!(0.125)F(6)"',
    'add /geo/t branchTube', 'set sides 8', 'set bark 0.6', 'set detail image', 'set color "#806040"', extra, 'connect /geo/l/polylines /geo/t/paths'].join('\n'))
    .geometry as Mesh & { uvs: number[]; colors: number[]; image: Image; normalImage: Image & { repeat?: boolean } };
  const plain = tube('');
  // With the shade goes how the bark stands, as slopes: an image of the same size, flat on the whole and not flat
  // anywhere much, since bark is all cracks.
  const slopes = plain.normalImage;
  expect([slopes.width, slopes.height, slopes.pixels.length, slopes.repeat]).toEqual([128, 256, 128 * 256 * 4, true]);
  const channel = (c: number) => slopes.pixels.filter((_, i) => i % 4 === c);
  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  expect(Math.abs(mean(channel(0)) - 127.5)).toBeLessThan(3);
  expect(Math.abs(mean(channel(1)) - 127.5)).toBeLessThan(3);
  expect(Math.min(...channel(2))).toBeGreaterThan(127);
  expect(channel(0).filter(value => Math.abs(value - 127.5) > 20).length).toBeGreaterThan(128 * 256 * 0.05);
  // Open cracks run along the stem: the slopes across it are the steeper.
  const steep = (values: number[]) => mean(values.map(value => Math.abs(value - 127.5)));
  expect(steep(channel(0))).toBeGreaterThan(steep(channel(1)) * 1.5);
  // A finer image is the same bark looked at closer.
  expect(tube('set resolution 256').image.pixels).toHaveLength(256 * 512 * 4);
  // `span` is how much bark one image is across. A stem 0.5 in radius is 3.14 round: with a span of 0.8 it carries
  // the image four times round, where the 0.125 stem above it, 0.79 round, carries it once. So a ridge is as wide
  // on the one as on the other, and both stretches carry the image at its own proportions.
  const spanned = tube('set span 0.8');
  const round = (ring: number) => spanned.uvs[(ring * 9 + 8) * 2], along = (mesh: typeof spanned, ring: number) => mesh.uvs[ring * 9 * 2 + 1];
  expect(round(0)).toBe(4);
  expect(Math.max(...plain.uvs.filter((_, i) => i % 2 === 0))).toBe(1);
  expect(along(spanned, 1)).toBeCloseTo(along(plain, 1) * 4);
  // `damp` is how high the wet of the ground stands in the wood: darker at the foot, and no different well above it.
  const wet = tube('set damp 1.5'), light = (mesh: typeof wet, ring: number) => mesh.colors[ring * 9 * 3] + mesh.colors[ring * 9 * 3 + 1] + mesh.colors[ring * 9 * 3 + 2];
  expect(light(wet, 0)).toBeLessThan(light(plain, 0) * 0.8);
  expect(light(wet, 2)).toBeGreaterThan(light(plain, 2) * 0.98);
  for (const refused of ['set span -1', 'set damp -1', 'set resolution 1000', 'set resolution 100.5']) {
    expect(codes(['add /geo/t branchTube', 'set paths []', 'set detail image', 'set bark 0.5', refused].join('\n'))).toEqual(['invalid-geometry']);
  }
});

test('young wood has less bark than old: by `young`, cut into the mesh or drawn', () => {
  // A stem that narrows from 0.5 to 0.02 over its length.
  const tube = (...extra: string[]) => node('/geo/t', ['add /geo/t branchTube', 'set sides 8', 'set bark 0.4', 'set ridges 4', 'set color "#806040"', 'set barkColor "#201810"', ...extra,
    'set paths [{"vertices": [[0, 0, 0], [0, 4, 0], [0, 8, 0], [0, 12, 0]], "radii": [0.5, 0.3, 0.1, 0.02]}]'].join('\n')).geometry as Mesh & { imageShares?: number[]; image?: Image };
  // Drawn: without `young` the mesh says nothing and every corner takes all of the image. With it, each corner
  // says how much it takes: all of it where the stem is three times `young` wide or more, an eighth where it is
  // no wider than `young`, and between the two more as it widens.
  const whole = tube('set detail image'), aged = tube('set detail image', 'set young 0.1');
  expect(whole.imageShares).toBeUndefined();
  expect(aged.positions).toEqual(whole.positions);
  expect(aged.imageShares).toHaveLength(aged.positions.length / 3);
  const wide = (mesh: Mesh, i: number) => Math.hypot(mesh.positions[i * 3], mesh.positions[i * 3 + 2]);
  aged.imageShares!.forEach((share, i) => {
    // (The last corner is the middle of the stem's flat end, and is as the ring round it.)
    const width = i === aged.imageShares!.length - 1 ? 0.02 : wide(aged, i), eased = Math.max(0, Math.min(1, (width - 0.1) / 0.2));
    expect(share).toBeCloseTo(0.125 + 0.875 * eased * eased * (3 - 2 * eased), 6);
  });
  expect(Math.max(...aged.imageShares!)).toBe(1);
  expect(Math.min(...aged.imageShares!)).toBe(0.125);
  // Cut into the mesh: the thin end is as much nearer a plain tube, and as much less dark in its furrows.
  const cut = tube(), smooth = tube('set young 0.1');
  // How rough a stretch of it is: how far its corners are from the round of their ring, as a share of its width.
  const rough = (mesh: Mesh, from: number, to: number) => {
    const rings = new Map<number, number[]>();
    for (let i = 0; i < mesh.positions.length / 3 - 1; i++) {
      const y = +mesh.positions[i * 3 + 1].toFixed(6);
      if (y >= from && y <= to) rings.set(y, [...(rings.get(y) ?? []), wide(mesh, i)]);
    }
    let sum = 0, count = 0;
    for (const ring of rings.values()) {
      const middle = ring.reduce((a, b) => a + b, 0) / ring.length;
      for (const one of ring) { sum += Math.abs(one - middle) / middle; count++; }
    }
    return sum / count;
  };
  expect(smooth.positions).toHaveLength(cut.positions.length);
  expect(rough(smooth, 0, 2)).toBeCloseTo(rough(cut, 0, 2), 9);
  expect(rough(smooth, 9, 12)).toBeLessThan(rough(cut, 9, 12) * 0.2);
  const darkest = (mesh: Mesh, from: number) => Math.min(...mesh.colors!.filter((_, i) => i % 3 === 0 && mesh.positions[Math.floor(i / 3) * 3 + 1] >= from));
  expect(darkest(smooth, 0)).toBeCloseTo(darkest(cut, 0), 9);
  expect(darkest(smooth, 9)).toBeGreaterThan(darkest(cut, 9) * 1.5);
  expect(codes('add /geo/t branchTube\nset paths []\nset young -1')).toEqual(['invalid-geometry']);
});

test('furrowed bark is long ridges that run together and part, not closed cells, and is cut by finer cracks', () => {
  const bark = (pattern: string) => (node('/geo/t', ['add /geo/l lsystem', 'set seed 1', 'set axiom "^(90)!(0.5)F(6)"',
    'add /geo/t branchTube', 'set sides 8', 'set bark 0.3', 'set ridges 12', 'set detail image', 'set resolution 256', `set pattern ${pattern}`,
    'connect /geo/l/polylines /geo/t/paths'].join('\n')).geometry as Mesh & { image: Image }).image;
  const furrowed = bark('furrowed'), plates = bark('plates'), { width, height } = furrowed;
  // What is furrow: the darkest of the image. A share of it, and the ridges the larger share.
  const light = (image: Image, column: number, row: number) => image.pixels[(((row % height) + height) % height * width + ((column % width) + width) % width) * 4 + 1];
  const floor = (image: Image) => {
    const sorted = image.pixels.filter((_, i) => i % 4 === 1).sort((a, b) => a - b);
    return (sorted[Math.floor(sorted.length * 0.5)] + sorted[0]) / 2;
  };
  // How far the dark runs, up the stem and round it, on average: the image repeats, so runs go round its edges.
  const runs = (image: Image) => {
    const under = floor(image), is = (column: number, row: number) => light(image, column, row) < under;
    let dark = 0, up = 0, ups = 0, across = 0, crosses = 0;
    for (let row = 0; row < height; row++) for (let column = 0; column < width; column++) {
      if (!is(column, row)) continue;
      dark++;
      if (!is(column, row - 1)) { let n = 1; while (n < height && is(column, row + n)) n++; up += n; ups++; }
      if (!is(column - 1, row)) { let n = 1; while (n < width && is(column + n, row)) n++; across += n; crosses++; }
    }
    return { share: dark / (width * height), up: up / ups, across: across / crosses };
  };
  const long = runs(furrowed), square = runs(plates);
  expect(long.share).toBeGreaterThan(0.04);
  expect(long.share).toBeLessThan(0.4);
  // A furrow runs many times further along the stem than it is wide, and far more so than the crack round a plate.
  expect(long.up / long.across).toBeGreaterThan(5);
  expect(long.up / long.across).toBeGreaterThan(square.up / square.across * 1.8);
  // No closed cells: a cell has a crack across its top and its bottom, so a line drawn round the stem through
  // plates meets long stretches of crack lying along it. Round furrowed bark it never runs along a furrow for long.
  const lying = (image: Image) => {
    const under = floor(image);
    let most = 0;
    for (let row = 0; row < height; row++) for (let column = 0, run = 0; column < width * 2; column++) {
      run = light(image, column, row) < under ? run + 1 : 0;
      most = Math.max(most, Math.min(run, width));
    }
    return most;
  };
  expect(lying(furrowed)).toBeLessThan(width / 12 * 1.5);
  // A furrow is not one line from root to crown: in stretches it is shut, or all but, and opens again further on.
  // Up any one line of the stem, the dark comes in many separate lengths, and none of them is most of the image.
  const lengths: number[] = [], dark = floor(furrowed);
  for (let column = 0; column < width; column += 4) for (let row = 0, run = 0; row <= height; row++) {
    if (row < height && light(furrowed, column, row) < dark) run++;
    else { if (run) lengths.push(run); run = 0; }
  }
  expect(Math.max(...lengths)).toBeLessThan(height * 0.6);
  expect(lengths.length).toBeGreaterThan(width / 4 * 2);
  // Orders of crack: there is detail at the width of a ridge, at a third of it and at a tenth, each weaker than the
  // last and none of them missing. (The difference between the image and itself moved so far round the stem.)
  const differs = (shift: number) => {
    let sum = 0;
    for (let row = 0; row < height; row += 3) for (let column = 0; column < width; column += 3) sum += Math.abs(light(furrowed, column, row) - light(furrowed, column + shift, row));
    return sum;
  };
  const ridge = width / 12;
  expect(differs(Math.round(ridge / 10))).toBeGreaterThan(differs(Math.round(ridge)) * 0.25);
  expect(differs(Math.round(ridge / 3))).toBeGreaterThan(differs(Math.round(ridge / 10)) * 1.2);
  expect(differs(Math.round(ridge))).toBeGreaterThan(differs(Math.round(ridge / 3)) * 1.05);
  // It repeats: its two sides meet, and its top and bottom.
  let seam = 0, inside = 0;
  for (let row = 0; row < height; row++) { seam += Math.abs(light(furrowed, 0, row) - light(furrowed, width - 1, row)); inside += Math.abs(light(furrowed, 100, row) - light(furrowed, 99, row)); }
  expect(seam).toBeLessThan(inside * 2);
  expect(bark('furrowed').pixels).toEqual(furrowed.pixels);
});

test('a crown is grown into its shape by competing for space', () => {
  const grow = (crown: object, extra = '') => node('/geo/p', `add /geo/p plant\nset definition ${JSON.stringify({
    fit: false, params: { height: 6, spread: 4, thickness: 0.2 }, skeleton: { crown: { points: 150, ...crown } },
    stems: { exponent: 2.3, tip: 0.01 }, leaves: { L: { length: 0.2 } },
  })}\n${extra}`);
  const round = grow({ shape: 'round', trunk: 0.25 });
  const lines = round.polylines as unknown as Lines;
  expect(lines.length).toBeGreaterThan(40);
  // One tree: every line but the trunk starts where an earlier line ends.
  const ends = new Set<string>();
  lines.forEach((line, index) => {
    if (index) expect(ends.has(line.vertices[0].join())).toBe(true);
    ends.add(line.vertices.at(-1)!.join());
  });
  expect(lines[0].vertices[0]).toEqual([0, 0, 0]);
  // It stays inside its shape (give or take a step) and fills most of it.
  const all = lines.flatMap(line => line.vertices);
  const step = 6 * 0.035;
  expect(Math.max(...all.map(p => p[1]))).toBeLessThan(6 + step);
  expect(Math.max(...all.map(p => p[1]))).toBeGreaterThan(5);
  expect(Math.max(...all.map(p => Math.hypot(p[0], p[2])))).toBeLessThan(2 + step);
  expect(Math.max(...all.map(p => Math.hypot(p[0], p[2])))).toBeGreaterThan(1.5);
  // Nothing branches below the crown.
  expect(Math.min(...lines.slice(1).map(line => line.vertices[0][1]))).toBeGreaterThan(0.5);
  // Steps are all one length.
  for (const line of lines.slice(0, 20)) for (let k = 1; k < line.vertices.length; k++) {
    expect(Math.hypot(...line.vertices[k].map((c, i) => c - line.vertices[k - 1][i]))).toBeCloseTo(step);
  }
  // The trunk is the thickest stem and the twigs end at `tip`, with leaves in pairs on them.
  expect(lines[0].radii[0]).toBeCloseTo(0.2);
  expect(Math.min(...lines.flatMap(line => line.radii))).toBeCloseTo(0.01);
  const marks = round.points as unknown as { position: number[] }[];
  expect(marks.length).toBeGreaterThan(100);
  expect(marks[0].position).toEqual(marks[1].position);
  // A cone is narrow at the top where a dome is wide at the bottom.
  const widthAt = (shape: string, low: number, high: number) => Math.max(...(grow({ shape, trunk: 0.2 }).polylines as unknown as Lines)
    .flatMap(line => line.vertices).filter(p => p[1] >= low && p[1] < high).map(p => Math.hypot(p[0], p[2])));
  expect(widthAt('cone', 5, 6.5)).toBeLessThan(widthAt('cone', 1.5, 2.5) * 0.6);
  // The seed scatters the points: the same seed gives the same tree.
  expect(grow({ shape: 'round', trunk: 0.25 }).polylines).toEqual(round.polylines);
  expect(grow({ shape: 'round', trunk: 0.25 }, 'set seed 9').polylines).not.toEqual(round.polylines);
  const bad = (crown: object, stems: object = { exponent: 2.3, tip: 0.01 }) => codes(`add /geo/p plant\nset definition ${JSON.stringify({
    params: { height: 6, spread: 4, thickness: 0.2 }, skeleton: { crown }, stems })}`);
  expect(bad({ shape: 'cube' })).toEqual(['invalid-plant']);
  expect(bad({ points: 0 })).toEqual(['invalid-plant']);
  expect(bad({ reach: 0.01 })).toEqual(['invalid-plant']);
  expect(bad({}, {})).toEqual(['invalid-plant']);
});

test('a crown can be uneven and open, on a trunk that bends, and is then no ball of leaves', () => {
  const grow = (crown: object, seed = 1) => node('/geo/p', `add /geo/p plant\nset definition ${JSON.stringify({
    fit: false, params: { height: 6, spread: 4, thickness: 0.2 }, skeleton: { crown: { points: 300, trunk: 0.25, ...crown } },
    stems: { exponent: 2.3, tip: 0.01 }, leaves: { L: { length: 0.2 } },
  })}\nset seed ${seed}`);
  const step = 6 * 0.035;
  // How far the crown reaches in each of eight directions, and where its middle is.
  const read = (crown: object, seed = 1) => {
    const grown = grow(crown, seed), lines = grown.polylines as unknown as Lines, all = lines.flatMap(line => line.vertices).filter(p => p[1] > 2);
    const reach = Array.from({ length: 8 }, () => 0);
    for (const p of all) { const k = Math.floor((Math.atan2(p[2], p[0]) + Math.PI) / (Math.PI / 4)) % 8; reach[k] = Math.max(reach[k], Math.hypot(p[0], p[2])); }
    const middle = [0, 2].map(c => all.reduce((sum, p) => sum + p[c], 0) / all.length);
    return { lines, reach, off: Math.hypot(middle[0], middle[1]), marks: (grown.points as unknown as Mark[]).length, top: Math.max(...all.map(p => p[1])) };
  };
  for (const seed of [1, 2, 3, 9]) {
    // The shape itself is the same all the way round, and stands over its trunk.
    const even = read({}, seed);
    expect(Math.min(...even.reach)).toBeGreaterThan(Math.max(...even.reach) * 0.7);
    expect(even.off).toBeLessThan(0.2);
    // Uneven: far out one way and close in another, and beyond the shape's own outline.
    const uneven = read({ uneven: 1 }, seed);
    expect(Math.min(...uneven.reach)).toBeLessThan(Math.max(...uneven.reach) * 0.6);
    expect(Math.max(...uneven.reach)).toBeGreaterThan(2 + step);
    expect(uneven.top).toBeLessThan(6 + step);
    // Open: the same crown grown, with its shaded twigs shed: far fewer twigs and leaves, in the same shape.
    const open = read({ open: 0.5 }, seed);
    expect(open.marks).toBeLessThan(even.marks * 0.9);
    expect(open.marks).toBeGreaterThan(even.marks * 0.3);
    expect(Math.max(...open.reach)).toBeLessThan(2 + step);
    // A bent trunk carries the crown aside with it.
    const bent = read({ bend: 0.2 }, seed);
    expect(bent.off).toBeGreaterThan(0.5);
    expect(bent.lines[0].vertices[0]).toEqual([0, 0, 0]);
    // Whatever it is, it is one tree: every line but the trunk starts where an earlier line ends.
    for (const { lines } of [uneven, open, bent, read({ uneven: 0.7, open: 0.55, bend: 0.05 }, seed)]) {
      const ends = new Set<string>();
      lines.forEach((line, index) => {
        if (index) expect(ends.has(line.vertices[0].join())).toBe(true);
        ends.add(line.vertices.at(-1)!.join());
      });
    }
  }
  // With none of it a crown is the crown it was; and each is the same again for the same seed.
  expect(grow({ uneven: 0, open: 0, bend: 0, smooth: 0 }).polylines).toEqual(grow({}).polylines);
  expect(grow({ uneven: 0.7, open: 0.5, bend: 0.1 }).polylines).toEqual(grow({ uneven: 0.7, open: 0.5, bend: 0.1 }).polylines);
  expect(grow({ uneven: 0.7 }).polylines).not.toEqual(grow({}).polylines);
  const bad = (crown: object) => codes(`add /geo/p plant\nset definition ${JSON.stringify({
    params: { height: 6, spread: 4, thickness: 0.2 }, skeleton: { crown }, stems: { exponent: 2.3, tip: 0.01 } })}`);
  expect(bad({ uneven: 2 })).toEqual(['invalid-plant']);
  expect(bad({ open: 0.9 })).toEqual(['invalid-plant']);
  expect(bad({ bend: 1 })).toEqual(['invalid-plant']);
  expect(bad({ smooth: 2 })).toEqual(['invalid-plant']);
  // What an open crown keeps is what the full crown grew: every bough of it is a bough of the full one.
  const places = (crown: object) => new Set((grow(crown).polylines as unknown as Lines).flatMap(line => line.vertices.map(p => p.join())));
  const full = places({}), shed = places({ open: 0.7 });
  expect(shed.size).toBeLessThan(full.size * 0.8);
  for (const place of shed) expect(full.has(place)).toBe(true);
  // Eased, a bough turns less from step to step, and forks and tips stay where they grew.
  const turning = (crown: object) => {
    let sum = 0, count = 0;
    for (const { vertices } of grow(crown).polylines as unknown as Lines) for (let k = 1; k < vertices.length - 1; k++) {
      const a = vertices[k].map((c, i) => c - vertices[k - 1][i]), b = vertices[k + 1].map((c, i) => c - vertices[k][i]);
      sum += Math.acos(Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b)))); count++;
    }
    return sum / count;
  };
  expect(turning({ smooth: 0.8 })).toBeLessThan(turning({}) * 0.6);
  const ends = (crown: object) => (grow(crown).polylines as unknown as Lines).map(line => line.vertices.at(-1)!.join());
  expect(ends({ smooth: 0.8 })).toEqual(ends({}));
});

test('a limb grows out of the stem it leaves: it runs into it in a curve, tapers out of its end, and is lit across the join', () => {
  const tube = (paths: object, extra = '') => node('/geo/t', ['add /geo/t branchTube', 'set sides 8', extra, `set paths ${JSON.stringify(paths)}`].join('\n')).geometry as Mesh;
  const corner = (mesh: Mesh, i: number) => [0, 1, 2].map(c => mesh.positions[i * 3 + c]), facing = (mesh: Mesh, i: number) => [0, 1, 2].map(c => mesh.normals![i * 3 + c]);
  // A trunk 0.4 thick, and a bough of a quarter its width that leaves it half way up.
  const bough = [{ vertices: [[0, 0, 0], [0, 2, 0], [0, 4, 0]], radii: [0.4, 0.4, 0.4] }, { vertices: [[0, 2, 0], [0.6, 2.3, 0], [1.2, 2.6, 0], [3, 3.5, 0]], radii: [0.1, 0.1, 0.1, 0.1] }];
  const plain = tube(bough), joined = tube(bough, 'set collar 0.5');
  // Where a place of the bough is: how far from the bough's own middle line, how far outside the trunk, and how far along.
  const way = [0.6, 0.3, 0].map(v => v / Math.hypot(0.6, 0.3));
  const places = (mesh: Mesh) => Array.from({ length: mesh.positions.length / 3 - 27 }, (_, n) => {
    const i = n + 27, [x, y, z] = corner(mesh, i), along = x * way[0] + (y - 2) * way[1], round = Math.hypot(x, z);
    return { own: Math.hypot(x - way[0] * along, y - 2 - way[1] * along, z), outside: round - 0.4, along, lean: (facing(mesh, i)[0] * x + facing(mesh, i)[2] * z) / round };
  });
  // Plain, it is a tube of its own width standing in the trunk. The trunk is the same either way: it left nothing,
  // and it goes on past the bough, so it is not rounded over.
  expect(places(plain).every(place => Math.abs(place.own - 0.1) < 1e-9)).toBe(true);
  expect(joined.positions.slice(0, 81)).toEqual(plain.positions.slice(0, 81));
  // Joined, it begins inside the trunk, back down the trunk's middle from where it leaves (so its open end does
  // not stand out of the trunk's side), and turns into its own way there: all of that is within the trunk.
  const begun = places(joined).filter(place => place.along < 0.3);
  expect(begun.length).toBeGreaterThanOrEqual(9);
  expect(begun.every(place => place.outside < 0)).toBe(true);
  expect(Math.min(...Array.from({ length: 9 }, (_, j) => corner(joined, 27 + j)[1]))).toBeCloseTo(2 - 0.4 * 1.2, 1);
  // Past that, no place of it that can be seen is nearer its middle than its own width, nor further than the
  // join is followed beyond that: twice its reach, which is the collar of the lesser of the two widths.
  const all = places(joined).filter(place => place.along >= 0.3);
  expect(Math.min(...all.filter(place => place.outside > 0).map(place => place.own))).toBeGreaterThan(0.1 - 1e-9);
  expect(Math.max(...all.filter(place => place.outside > 0).map(place => place.own))).toBeLessThanOrEqual(0.1 + 2 * 0.5 * 0.1 + 1e-9);
  // What is the trunk's own skin and not the bough's is drawn under the trunk's, a twentieth of its width at the
  // most (and what was left standing out of it where a spoke was not followed to its end, as far again as it stood).
  expect(Math.min(...all.map(place => place.outside))).toBeGreaterThan(-(0.4 + 0.1));
  expect(all.filter(place => place.own > 0.1 + 1e-4 && place.outside < 0 && place.outside > -0.4 * 0.05 - 1e-9).length).toBeGreaterThan(0);
  // What is moved and can be seen lies just off the trunk's surface, where the two run together, and faces partly
  // the way the trunk faces there: more the nearer the crease. Away from the trunk the bough faces only its own way.
  const seen = all.filter(place => place.own > 0.1 + 1e-4 && place.outside > 1e-6);
  expect(seen.length).toBeGreaterThanOrEqual(5);
  expect(Math.max(...seen.map(place => place.outside))).toBeLessThan(0.05);
  expect(Math.min(...seen.map(place => place.lean))).toBeGreaterThan(0.2);
  expect(Math.max(...seen.map(place => place.lean))).toBeGreaterThan(0.9);
  const clear = all.filter(place => place.along > 1.5);
  expect(clear.length).toBeGreaterThan(8);
  expect(clear.every(place => Math.abs(place.own - 0.1) < 1e-9)).toBe(true);
  // What is moved and cannot be seen ended inside the trunk. And the join has rings of its own to hold its curve.
  expect(all.filter(place => place.own > 0.1 + 1e-4 && place.outside <= 1e-6).length).toBeGreaterThan(0);
  expect(joined.positions.length).toBeGreaterThan(plain.positions.length * 2);
  // Darker toward the crease, where it has a colour.
  const toned = tube(bough, 'set collar 0.5\nset color "#808080"'), flat = tube(bough, 'set color "#808080"');
  expect(Math.min(...toned.colors!.slice(81))).toBeLessThan(Math.min(...flat.colors!) * 0.75);
  expect(Math.max(...toned.colors!.slice(81))).toBeCloseTo(Math.max(...flat.colors!), 9);

  // A fork: a stem ends, and a limb three quarters as thick carries it on while one half as thick leaves sideways.
  const fork = [{ vertices: [[0, 0, 0], [0, 2, 0]], radii: [0.4, 0.4] }, { vertices: [[0, 2, 0], [0, 2.5, 0], [0, 3, 0], [0, 6, 0]], radii: [0.3, 0.3, 0.3, 0.3] }, { vertices: [[0, 2, 0], [1, 2.5, 0], [3, 3.5, 0]], radii: [0.2, 0.2, 0.2] }];
  const cut = tube(fork), grown = tube(fork, 'set collar 0.5');
  // How wide a ring about the upright is, from one corner of it.
  const wide = (mesh: Mesh, ring: number) => Math.hypot(corner(mesh, ring * 9)[0], corner(mesh, ring * 9)[2]);
  // Cut, the stem is two rings and the limb the four after, at its own width from the first.
  expect([2, 3, 4, 5].map(ring => +wide(cut, ring).toFixed(6))).toEqual([0.3, 0.3, 0.3, 0.3]);
  // Grown, the stem is rounded over where it ends (three more rings, each narrower), and the limb that carries it
  // on begins as wide as the stem and draws in: by exp(-s / (1.6 x 0.4)) of the difference.
  expect([1, 2, 3, 4].map(ring => +wide(grown, ring).toFixed(4))).toEqual([0.4, +(0.4 * Math.cos(Math.PI / 6)).toFixed(4), 0.2, +(0.4 * Math.cos(Math.PI * 0.45)).toFixed(4)]);
  expect(corner(grown, 4 * 9)[1]).toBeCloseTo(2 + 0.4 * Math.sin(Math.PI * 0.45), 9);
  expect([5, 6, 7, 8].map(ring => +wide(grown, ring).toFixed(4))).toEqual([0.4, +(0.3 + 0.1 * Math.exp(-0.5 / 0.64)).toFixed(4), +(0.3 + 0.1 * Math.exp(-1 / 0.64)).toFixed(4), +(0.3 + 0.1 * Math.exp(-4 / 0.64)).toFixed(4)]);
  // The side limb is not widened so: it runs into the stem and into the limb that carries it on, and far out is its own width.
  const last = grown.positions.length / 3 - 9, far = corner(grown, last), across = corner(grown, last + 4);
  expect(Math.hypot(...far.map((v, c) => v - across[c])) / 2).toBeCloseTo(0.2, 6);
  // A limb that turns aside at a right angle or more is not drawn out of the stem at all; one that turns half aside, by a half.
  const turned = (to: number[]) => wide(tube([{ vertices: [[0, 0, 0], [0, 2, 0]], radii: [0.4, 0.4] }, { vertices: [[0, 2, 0], to], radii: [0.3, 0.3] }], 'set collar 0.5'), 5);
  expect(Math.hypot(...[0, 1, 2].map(c => corner(tube([{ vertices: [[0, 0, 0], [0, 2, 0]], radii: [0.4, 0.4] }, { vertices: [[0, 2, 0], [3, 2, 0]], radii: [0.3, 0.3] }], 'set collar 0.5'), 5 * 9)[c] - [0, 2, 0][c]))).toBeCloseTo(0.3, 6);
  expect(turned([0, 5, 0])).toBeCloseTo(0.4, 6);
  // A twig, under a tenth of the thickest stem, only has a wider foot: half as wide again, and its own width by its end.
  const twig = [{ vertices: [[0, 0, 0], [0, 2, 0], [0, 4, 0]], radii: [0.4, 0.4, 0.4] }, { vertices: [[0, 2, 0], [0.6, 2.3, 0], [1.2, 2.6, 0], [3, 3.5, 0]], radii: [0.03, 0.03, 0.03, 0.03] }];
  const small = tube(twig, 'set collar 0.5'), foot = (mesh: Mesh, ring: number) => Math.hypot(...corner(mesh, ring * 5 + 27).map((v, c) => v - corner(mesh, ring * 5 + 27 + 2)[c])) / 2;
  expect(small.positions).toHaveLength(tube(twig).positions.length);
  expect(foot(small, 0)).toBeCloseTo(0.045, 6);
  expect(foot(small, 3)).toBeCloseTo(0.03, 3);
  expect(codes('add /geo/t branchTube\nset paths []\nset collar 1.5')).toEqual(['invalid-geometry']);
  // A plant's stems take it as `stems.collar`.
  const grow = (stems: object) => node('/geo/p', `add /geo/p plant\nset definition ${JSON.stringify({
    fit: false, params: { height: 6, spread: 4, thickness: 0.2 }, skeleton: { crown: { points: 200, trunk: 0.25 } },
    stems: { exponent: 2.3, tip: 0.01, sides: 8, ...stems }, leaves: { L: { length: 0.2 } },
  })}\nset seed 2`).stems as unknown as Mesh;
  const bare = grow({}), given = grow({ collar: 0.5 });
  expect(given.positions.length).toBeGreaterThan(bare.positions.length);
});

test('a trunk can stand on buttresses, each running into a root that goes under the ground', () => {
  const grow = (stems: object, spread = 4) => node('/geo/p', `add /geo/p plant\nset definition ${JSON.stringify({
    fit: false, params: { height: 6, spread, thickness: 0.2 }, skeleton: { crown: { points: 200, trunk: 0.25 } },
    stems: { exponent: 2.3, tip: 0.01, sides: 16, flare: 0.8, ...stems }, leaves: { L: { length: 0.2 } },
  })}\nset seed 2`);
  const plain = grow({}), rooted = grow({ roots: 5 });
  const mesh = (plant: typeof plain) => plant.stems as unknown as Mesh;
  // The trunk's first ring, where it meets the ground: round without roots, and far from round with them.
  const foot = (one: Mesh) => Array.from({ length: 17 }, (_, j) => Math.hypot(one.positions[j * 3], one.positions[j * 3 + 2]));
  expect(Math.max(...foot(mesh(plain))) - Math.min(...foot(mesh(plain)))).toBeLessThan(1e-6);
  expect(Math.max(...foot(mesh(plain)))).toBeCloseTo(0.2 * 1.8);
  expect(Math.max(...foot(mesh(rooted)))).toBeGreaterThan(Math.min(...foot(mesh(rooted))) * 1.6);
  // Roots: wood near the ground well out beyond the trunk, and some of it under the ground.
  const low = (one: Mesh) => { let far = 0, under = 0; for (let i = 0; i < one.positions.length; i += 3) { under = Math.min(under, one.positions[i + 1]); if (one.positions[i + 1] < 0.15) far = Math.max(far, Math.hypot(one.positions[i], one.positions[i + 2])); } return { far, under }; };
  expect(low(mesh(plain))).toEqual({ far: expect.closeTo(0.36), under: 0 });
  expect(low(mesh(rooted)).far).toBeGreaterThan(0.9);
  expect(low(mesh(rooted)).under).toBeLessThan(-0.01);
  // They reach no further than the crown allows: a narrow tree has short roots.
  expect(low(mesh(grow({ roots: 5 }, 2))).far).toBeLessThan(low(mesh(rooted)).far);
  expect(low(mesh(grow({ roots: 5, rootReach: 0 }))).under).toBe(0);
  // The skeleton is what it was: roots are no part of what the tree is measured and leafed by.
  expect(rooted.polylines).toEqual(plain.polylines);
  expect(rooted.points).toEqual(plain.points);
  // A trunk that is not round is lit by its own shape: every normal has a length, and those of its foot lean out.
  const { normals, positions } = mesh(rooted);
  for (let i = 0; i < normals!.length; i += 3) expect(Math.hypot(normals![i], normals![i + 1], normals![i + 2])).toBeCloseTo(1, 4);
  for (let j = 0; j < 17; j++) expect(normals![j * 3] * positions[j * 3] + normals![j * 3 + 2] * positions[j * 3 + 2]).toBeGreaterThan(0);
  expect(mesh(grow({ roots: 5 }))).toEqual(mesh(rooted));
  const bad = (stems: object) => codes(`add /geo/p plant\nset definition ${JSON.stringify({
    params: { height: 6, spread: 4, thickness: 0.2 }, skeleton: { crown: {} }, stems: { exponent: 2.3, tip: 0.01, ...stems } })}`);
  expect(bad({ roots: 13 })).toEqual(['invalid-plant']);
  expect(bad({ roots: 4, rootReach: 40 })).toEqual(['invalid-plant']);
});

test('the nodes are installed beside a host\'s own, and a host can add kinds', () => {
  // Without the package a scene has no plant node.
  expect(compileScene({ path: 'p.c3d', text: 'add /geo/p plant\nset kind tree' })).toHaveProperty('diagnostics');
  // A host's other geometry nodes stay, and can be stamped.
  const dot = { type: 'host::dot', inputs: [], outputs: [{ name: 'geometry', type: 'object' as const }], props: [],
    evaluate: () => ({ geometry: { primitive: 'mesh', positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] } }) };
  const withHost = plants([{ name: 'geo', stage: 'geo', nodeTypes: [dot] }]);
  expect(withHost).toHaveLength(1);
  expect(withHost[0].nodeTypes.map(node => node.type)).toEqual(['host::dot', 'c3d::branchTube', 'c3d::leaf', 'c3d::flower', 'c3d::fruit', 'c3d::plantStamp', 'c3d::plant', 'c3d::lawn', 'c3d::sward', 'c3d::herbs', 'c3d::hedge', 'c3d::plantBed', 'c3d::stand']);
  const stamped = value(evaluateFrame(value(compileScene({ path: 'p.c3d', text:
    'add /geo/s plantStamp\nset type host::dot\nset points [{"position": [0, 0, 0]}, {"position": [5, 0, 0]}]' }, { contexts: withHost })), 0));
  expect((stamped.contexts.geo[0].outputs.geometry as unknown as Mesh).positions).toHaveLength(18);
  expect(() => plants(withHost)).toThrow('Duplicate node type: c3d::branchTube is already installed');
  // A kind of the host's own, by name.
  const mine = plants([], { kinds: { reed: { ...plantKinds.grass } } });
  const grown = value(evaluateFrame(value(compileScene({ path: 'p.c3d', text: 'add /geo/p plant\nset kind reed' }, { contexts: mine })), 0));
  expect((grown.contexts.geo[0].outputs.leaves as unknown as Mesh).indices.length).toBeGreaterThan(0);
  expect(codes('add /geo/p plant\nset kind reed')).toEqual(['invalid-plant']);
});

test('a tree says what it does to the ground under it, and a low plant says nothing', () => {
  type Left = { field: string; at: number[]; radius: number; strength?: number };
  const marks = (kind: string): Left[] => ((node('/geo/p', 'add /geo/p plant\nset kind ' + kind).geometry as unknown as { marks?: Left[] }).marks ?? []);
  const oak = marks('oak');
  expect(oak.map(mark => mark.field)).toEqual(['shade', 'litter', 'roots']);
  // Shade as far as the crown reaches, leaves a little wider, bare earth close about the trunk.
  expect(oak[0].radius).toBeGreaterThan(2);
  expect(oak[1].radius).toBeGreaterThan(oak[0].radius);
  expect(oak[2].radius).toBeLessThan(oak[0].radius / 2);
  expect(oak[2].at).toEqual([0, 0]);
  expect(marks('lavender')).toEqual([]);
  expect(marks('flower')).toEqual([]);
  // Copies of a tree each bring its marks to where they stand, drawn as meshes or as instances of one.
  for (const instances of ['off', 'on']) {
    const copied = node('/geo/c', ['add /geo/p plant', 'set kind oak', 'add /geo/c copy', 'set points [[-8, 0, 31], [9, 0, 19]]', 'set instances ' + instances, 'connect /geo/p/geometry /geo/c/geometry'].join('\n')).geometry;
    const left = groundMarks(copied);
    expect(left.map(mark => mark.field)).toEqual(['shade', 'litter', 'roots', 'shade', 'litter', 'roots']);
    // (Its roots are at its foot; its shade is about the middle of its crown, which is not quite over its foot.)
    expect(left[2].at).toEqual([-8, 31]);
    expect(left[0].at![0]).toBeCloseTo(-8 + oak[0].at[0], 6);
    expect(left[0].at![1]).toBeCloseTo(31 + oak[0].at[1], 6);
    expect(left[5].at).toEqual([9, 19]);
    expect(left[3].radius).toBeCloseTo(oak[0].radius, 9);
  }
});

test('a plant made coarse is the same plant of less: fewer, larger leaves in the same crown, and plainer wood', () => {
  const grown = (...more: string[]) => node('/geo/t', ['add /geo/t plant', 'set kind oak', 'set seed 3', 'set height 7.5', 'set spread 5.5', ...more].join('\n')) as unknown as { stems: Mesh; leaves: Mesh; points: unknown[] };
  const whole = grown(), less = grown('set coarse 6'), least = grown('set coarse 24');
  const triangles = (mesh: Mesh) => mesh.indices.length / 3;
  // The same skeleton, whatever is made of it.
  expect(less.points).toEqual(whole.points);
  expect(triangles(less.leaves)).toBeLessThan(triangles(whole.leaves) / 4);
  expect(triangles(least.leaves)).toBeLessThan(triangles(less.leaves) / 2);
  expect(triangles(less.stems)).toBeLessThan(triangles(whole.stems) / 2);
  expect(triangles(least.stems)).toBeLessThan(triangles(less.stems));
  // The crown keeps its place and near enough its size: no leaf reaches far past where the plant's own reached.
  const box = (mesh: Mesh): [number[], number[]] => {
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < mesh.positions.length; i++) { low[i % 3] = Math.min(low[i % 3], mesh.positions[i]); high[i % 3] = Math.max(high[i % 3], mesh.positions[i]); }
    return [low, high];
  };
  const [low, high] = box(whole.leaves), [lower, higher] = box(least.leaves);
  for (let c = 0; c < 3; c++) {
    expect(lower[c]).toBeGreaterThan(low[c] - 0.9);
    expect(higher[c]).toBeLessThan(high[c] + 0.9);
    expect(higher[c] - lower[c]).toBeGreaterThan((high[c] - low[c]) * 0.7);
  }
  // From the air (past 64) the crown is the lumps its leaves fill: a few hundred faces in the same place, the same
  // size near enough, coloured as the leaves are, and fewer the further off.
  const lumped = grown('set coarse 256'), fewest = grown('set coarse 1024');
  expect(lumped.points).toEqual(whole.points);
  expect(triangles(lumped.leaves)).toBeLessThan(triangles(less.leaves) / 2);
  expect(triangles(fewest.leaves)).toBeLessThan(triangles(lumped.leaves) / 2);
  expect(triangles(fewest.leaves)).toBeGreaterThan(40);
  expect(triangles(lumped.stems)).toBeLessThan(triangles(least.stems));
  for (const far of [lumped, fewest]) {
    const [lowest, highest] = box(far.leaves);
    for (let c = 0; c < 3; c++) {
      expect(lowest[c]).toBeGreaterThan(low[c] - 1.2);
      expect(highest[c]).toBeLessThan(high[c] + 1.2);
      expect(highest[c] - lowest[c]).toBeGreaterThan((high[c] - low[c]) * 0.7);
    }
    const colors = (far.leaves as unknown as { colors: number[] }).colors;
    expect(colors).toHaveLength(far.leaves.positions.length);
    // Green: more green in it than red or blue.
    let red = 0, green = 0, blue = 0;
    for (let i = 0; i < colors.length; i += 3) { red += colors[i]; green += colors[i + 1]; blue += colors[i + 2]; }
    expect(green).toBeGreaterThan(red);
    expect(green).toBeGreaterThan(blue);
  }
  expect(grown('set coarse 256')).toEqual(lumped);
  // The same every time, and 1 is the plant as it is.
  expect(grown('set coarse 6')).toEqual(less);
  expect(grown('set coarse 1')).toEqual(whole);
  expect(codes('add /geo/t plant\nset kind oak\nset coarse 0.5')).toEqual(['invalid-plant']);
  expect(codes('add /geo/t plant\nset kind oak\nset coarse 2000')).toEqual(['invalid-plant']);
});

