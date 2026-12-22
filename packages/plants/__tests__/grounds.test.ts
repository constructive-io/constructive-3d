import { compileScene, evaluateFrame, type GroundMark, groundMarks, measureGeometry, type Result } from '@constructive-3d/core';

import { bedKinds, bedMost, hedgeKinds, herbsOf, lawnKinds, lawnMost, plants, swardOf } from '../dist/index.js';

const contexts = plants();
function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
type Mesh = { positions: number[]; normals?: number[]; colors: number[]; indices: number[] };
type Instances = { kind: 'instances'; geometry: Mesh; matrices: number[] };
type Merge = { kind: 'merge'; geometries: (Mesh | Instances)[] };
type Lod = { kind: 'lod'; levels: { distance: number; geometry: Merge }[] };
const made = <T = Merge>(type: string, ...lines: string[]) => value(evaluateFrame(value(compileScene({ path: 'g.c3d', text: [`add /geo/g ${type}`, ...lines].join('\n') }, { contexts })), 0))
  .contexts.geo[0].outputs as unknown as { geometry: T; points?: { points: { position: number[]; kind: string }[] } };
const refused = (type: string, ...lines: string[]): string => {
  const frame = evaluateFrame(value(compileScene({ path: 'g.c3d', text: [`add /geo/g ${type}`, ...lines].join('\n') }, { contexts })), 0);
  return 'diagnostics' in frame ? `${frame.diagnostics[0].code}: ${frame.diagnostics[0].message}` : 'built';
};
const places = (one: Instances) => Array.from({ length: one.matrices.length / 16 }, (_, i) => one.matrices.slice(i * 16 + 12, i * 16 + 15));
const span = (mesh: Mesh, axis: number) => { const all = mesh.positions.filter((_, i) => i % 3 === axis); return [Math.min(...all), Math.max(...all)].map(v => +v.toFixed(6)); };
const sound = (mesh: Mesh): void => {
  expect(mesh.indices.length % 3).toBe(0);
  expect(mesh.positions.length).toBe(mesh.colors.length);
  expect(mesh.positions.every(Number.isFinite) && mesh.colors.every(c => c >= 0 && c <= 2)).toBe(true);
  for (const index of mesh.indices) expect(index).toBeLessThan(mesh.positions.length / 3);
  if (mesh.normals) for (let i = 0; i < mesh.normals.length; i += 3) expect(Math.hypot(mesh.normals[i], mesh.normals[i + 1], mesh.normals[i + 2])).toBeCloseTo(1, 4);
};

test('a lawn is one sheet of ground and a few tufts, each drawn all over it', () => {
  const { geometry } = made<Lod>('c3d::lawn');
  // From far off, the ground alone.
  expect([geometry.kind, geometry.levels.map(level => [level.distance, level.geometry.geometries.length])]).toEqual(['lod', [[0, 5], [60, 1]]]);
  const [ground, ...tufts] = geometry.levels[0].geometry.geometries as [Mesh, ...Instances[]];
  sound(ground);
  expect([span(ground, 0), span(ground, 1), span(ground, 2)]).toEqual([[-5, 5], [0.012, 0.012], [-5, 5]]);
  // Mown in stripes: twelve bands across ten units at 0.9 each, and two shades of them.
  expect(ground.indices).toHaveLength(12 * 6);
  expect(new Set(ground.colors.filter((_, i) => i % 3 === 1).map(c => c.toFixed(4))).size).toBe(2);
  // 36 tufts to a square unit: one to each square of a grid, every one on the ground it covers.
  const all = tufts.flatMap(places);
  expect(all).toHaveLength(3600);
  for (const [x, y, z] of all) expect(Math.abs(x) <= 5 && Math.abs(z) <= 5 && y === 0.012).toBe(true);
  for (const one of tufts) {
    sound(one.geometry);
    // A tuft is five blades, each three triangles seen from both sides, and no taller than the grass. It has no normals: each side is lit as it is.
    expect(one.geometry.indices).toHaveLength(5 * 3 * 2 * 3);
    expect(one.geometry.normals).toBeUndefined();
    expect(span(one.geometry, 1)[0]).toBe(0);
    expect(span(one.geometry, 1)[1]).toBeLessThan(0.06 * 1.2);
  }
  const { drawn, stored } = measureGeometry(geometry);
  expect([drawn, stored]).toEqual([24 + 3600 * 30, 24 + 4 * 30]);
  // The same lawn twice is the same; another seed is another scattering.
  expect(made('c3d::lawn').geometry).toEqual(geometry);
  expect(places((made<Lod>('c3d::lawn', 'set seed 5').geometry.levels[0].geometry.geometries[1]) as Instances)[0]).not.toEqual(places(tufts[0])[0]);
});

test('a lawn takes a kind, its numbers, and ground of any shape', () => {
  expect(Object.keys(lawnKinds)).toEqual(['lawn', 'rough', 'meadow', 'dry', 'clover']);
  for (const kind of Object.keys(lawnKinds)) for (const one of made<Lod>('c3d::lawn', `set kind ${kind}`, 'set width 3', 'set depth 3').geometry.levels[0].geometry.geometries.slice(1)) sound((one as Instances).geometry);
  // A meadow has flowers in it: two more things drawn, and they stand taller than a lawn.
  const meadow = made<Lod>('c3d::lawn', 'set kind meadow', 'set width 4', 'set depth 4').geometry.levels[0].geometry.geometries;
  expect(meadow).toHaveLength(1 + 4 + 2);
  expect(span((meadow[1] as Instances).geometry, 1)[1]).toBeGreaterThan(0.25);
  // Its own numbers: taller, thinner, no stripes; with far 0 it is one level, and with no grass, the ground.
  const own = made('c3d::lawn', 'set height 0.2', 'set density 4', 'set stripes 0', 'set far 0', 'set width 4', 'set depth 4').geometry;
  expect(own.kind).toBe('merge');
  expect((own.geometries[0] as Mesh).indices).toHaveLength(6);
  expect(own.geometries.slice(1).flatMap(one => places(one as Instances))).toHaveLength(64);
  expect(made('c3d::lawn', 'set density 0').geometry.geometries).toHaveLength(1);
  // An outline: an L of ground. No tuft stands in the corner that is cut away, and the ground is the L.
  const shaped = made<Lod>('c3d::lawn', 'set outline [[0,0],[6,0],[6,2],[2,2],[2,6],[0,6]]').geometry.levels[0].geometry.geometries;
  const sheet = shaped[0] as Mesh, standing = shaped.slice(1).flatMap(one => places(one as Instances));
  expect(sheet.indices).toHaveLength(4 * 3);
  expect(standing.length).toBeGreaterThan(20 * 36 * 0.9);
  expect(standing.length).toBeLessThan(20 * 36 * 1.1);
  for (const [x, , z] of standing) expect(x > 2 && z > 2).toBe(false);
  // Its faces look up, whichever way round the outline is given.
  for (const order of ['[[0,0],[4,0],[4,4],[0,4]]', '[[0,0],[0,4],[4,4],[4,0]]']) {
    const { positions: p, indices: n } = made('c3d::lawn', `set outline ${order}`, 'set density 0').geometry.geometries[0] as Mesh;
    for (let i = 0; i < n.length; i += 3) {
      const [a, b, c] = [n[i] * 3, n[i + 1] * 3, n[i + 2] * 3];
      expect((p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2])).toBeGreaterThan(0);
    }
  }
  // A very large lawn is thinned, not refused.
  const park = made<Lod>('c3d::lawn', 'set width 200', 'set depth 200').geometry.levels[0].geometry.geometries.slice(1).flatMap(one => places(one as Instances));
  expect(park.length).toBeLessThanOrEqual(lawnMost);
  expect(park.length).toBeGreaterThan(lawnMost * 0.9);
  expect(refused('c3d::lawn', 'set kind astroturf')).toBe('invalid-planting: /geo/g: kind must be one of lawn, rough, meadow, dry, clover');
  expect(refused('c3d::lawn', 'set height 9')).toContain('height must be a number from 0.01 to 3');
  expect(refused('c3d::lawn', 'set color "green"')).toContain('color must be a colour such as "#3f7a2c"');
  expect(refused('c3d::lawn', 'set outline [[0,0],[1,1]]')).toContain('outline must be a list of 3 to 256 corners, each [x, z]');
  expect(refused('c3d::lawn', 'set outline [[0,0],[4,4],[4,0],[0,4]]')).toContain('outline must not cross itself');
  expect(refused('c3d::lawn', 'set outline [[0,0],[4,0],[4,4],[2,-2],[0,4]]')).toContain('outline must not cross itself');
  expect(refused('c3d::lawn', 'set outline [[0,0],[1,1],[2,2]]')).toContain('outline must enclose some ground');
});

test('a hedge is a body along a path, with sprays of leaves set on it', () => {
  expect(Object.keys(hedgeKinds)).toEqual(['box', 'low', 'round', 'tall', 'loose']);
  const { geometry } = made<Lod>('c3d::hedge');
  expect(geometry.levels.map(level => [level.distance, level.geometry.geometries.length])).toEqual([[0, 4], [40, 1]]);
  const [body, ...sprays] = geometry.levels[0].geometry.geometries as [Mesh, ...Instances[]];
  sound(body);
  // Six long, about 1.1 tall and 0.6 wide, give or take how far it swells; and standing on the ground.
  const [x, y, z] = [span(body, 0), span(body, 1), span(body, 2)];
  expect(x[0]).toBeGreaterThan(-3.1); expect(x[1]).toBeLessThan(3.1); expect(x[1] - x[0]).toBeGreaterThan(5.9);
  expect(y[0]).toBe(0); expect(y[1]).toBeGreaterThan(1.05); expect(y[1]).toBeLessThan(1.16);
  expect(z[1] - z[0]).toBeGreaterThan(0.56); expect(z[1] - z[0]).toBeLessThan(0.68);
  // Its faces look outward: each corner's normal points away from the line down its middle.
  for (let i = 0; i < body.positions.length; i += 3) {
    const out = [0, body.positions[i + 1] - 0.5, body.positions[i + 2]];
    if (Math.abs(body.positions[i]) < 2.8 && Math.hypot(out[1], out[2]) > 0.2) expect(out[1] * body.normals![i + 1] + out[2] * body.normals![i + 2]).toBeGreaterThan(0);
  }
  // Leaves: about 90 sprays to a square unit of it, each set on its surface.
  const on = sprays.flatMap(places), surface = 6 * (1.1 * 2 + 0.6);
  expect(on.length).toBeGreaterThan(surface * 90 * 0.8);
  expect(on.length).toBeLessThan(surface * 90 * 1.25);
  for (const [px, py, pz] of on) expect(Math.abs(px) < 3.15 && py >= 0 && py < 1.2 && Math.abs(pz) < 0.4).toBe(true);
  for (const one of sprays) {
    sound(one.geometry);
    expect(one.geometry.indices).toHaveLength(4 * 2 * 2 * 3);
    // Each is turned and scaled, never sheared: its three directions are square to each other.
    const m = one.matrices.slice(0, 16), dot = (a: number, b: number) => m[a] * m[b] + m[a + 1] * m[b + 1] + m[a + 2] * m[b + 2];
    expect([dot(0, 4), dot(0, 8), dot(4, 8)].map(v => +v.toFixed(9) + 0)).toEqual([0, 0, 0]);
  }
  // Taller, wider, with a round top and no leaves: one mesh, as tall as it is told.
  const plain = made('c3d::hedge', 'set kind round', 'set height 2', 'set width 1', 'set bumps 0', 'set leaves 0', 'set far 0').geometry;
  expect(plain.geometries).toHaveLength(1);
  expect([span(plain.geometries[0] as Mesh, 1), span(plain.geometries[0] as Mesh, 2)]).toEqual([[0, 2], [-0.5, 0.5]]);
  expect(refused('c3d::hedge', 'set kind yew')).toContain('kind must be one of box, low, round, tall, loose');
  expect(refused('c3d::hedge', 'set round 2')).toContain('round must be a number from 0 to 1');
  expect(refused('c3d::hedge', 'set path [[0,0]]')).toContain('path must be a list of 2 to 512 places, each [x, z]');
  expect(refused('c3d::hedge', 'set path [[1,1],[1,1]]')).toContain('path must have two places that are apart');
});

test('a hedge follows its path round corners, and a path that closes is a ring', () => {
  const bent = made('c3d::hedge', 'set path [[0,0],[4,0],[4,4]]', 'set bumps 0', 'set leaves 0', 'set far 0', 'set round 0').geometry.geometries[0] as Mesh;
  // It keeps its width round the corner: the outside of the bend reaches the corner of the square it turns in.
  expect([span(bent, 0), span(bent, 2)]).toEqual([[0, 4.3], [-0.3, 4]]);
  const corner = bent.positions.some((value, i) => i % 3 === 0 && Math.abs(value - 4.3) < 1e-6 && Math.abs(bent.positions[i + 2] + 0.3) < 1e-6);
  expect(corner).toBe(true);
  // A ring has no ends: every edge of it is shared by two faces.
  const ring = made('c3d::hedge', 'set path [[0,0],[4,0],[4,4],[0,4],[0,0]]', 'set leaves 0', 'set far 0').geometry.geometries[0] as Mesh;
  const open = made('c3d::hedge', 'set path [[0,0],[4,0],[4,4],[0,4]]', 'set leaves 0', 'set far 0').geometry.geometries[0] as Mesh;
  // A ring is open only along the ground: every other edge of it is shared by two faces. An open hedge is the same, its ends closed over.
  for (const mesh of [ring, open]) {
    const count = new Map<string, number>();
    for (let i = 0; i < mesh.indices.length; i += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const key = [mesh.indices[i + a], mesh.indices[i + b]].sort((p, q) => p - q).join(); count.set(key, (count.get(key) ?? 0) + 1); }
    for (const [key, times] of count) {
      expect(times).toBeLessThanOrEqual(2);
      if (times === 1) for (const index of key.split(',')) expect(mesh.positions[Number(index) * 3 + 1]).toBe(0);
    }
  }
  // The ring comes round to where it began, on the far side of its first corner; the open one stops at its last place.
  expect([span(ring, 0)[0], span(ring, 2)[0]].every(low => low < -0.25)).toBe(true);
  expect(span(open, 0)[0]).toBeGreaterThan(-0.1);
});

test('a bed is soil, an edging and plants, each kind grown a few times and drawn where it stands', () => {
  expect(Object.keys(bedKinds)).toEqual(['border', 'roses', 'shade', 'dry', 'flowers']);
  const { geometry, points } = made('c3d::plantBed', 'set width 8', 'set depth 3');
  const [soil, ...standing] = geometry.geometries as [Mesh, ...Instances[]];
  sound(soil);
  // Soil a little proud of the ground, and an edging 0.07 thick round it, 0.1 high.
  expect([span(soil, 0), span(soil, 1), span(soil, 2)]).toEqual([[-4.07, 4.07], [0, 0.1], [-1.57, 1.57]]);
  // One point for each plant, saying which; most are lavender, some boxwood.
  const kinds = points!.points.map(point => point.kind);
  expect(new Set(kinds)).toEqual(new Set(['lavender', 'boxwood']));
  expect(kinds.filter(kind => kind === 'lavender').length).toBeGreaterThan(kinds.filter(kind => kind === 'boxwood').length);
  for (const { position: [x, y, z] } of points!.points) expect(Math.abs(x) < 4 && Math.abs(z) < 1.5 && y === 0.06).toBe(true);
  // Every plant is drawn once: the places of the first mesh of each grown plant, together, are the points.
  const first = standing.filter((one, i) => i === 0 || one.matrices !== standing[i - 1].matrices);
  expect(first.flatMap(places).map(place => place.join()).sort()).toEqual(points!.points.map(point => point.position.join()).sort());
  // Two of each kind are grown (two sorts), each of them stems and leaves.
  expect(first.length).toBeLessThanOrEqual(4);
  const { drawn, stored } = measureGeometry(geometry);
  expect(stored).toBeLessThan(drawn * 0.6);
  // Its own plants, by share, with settings; closer together; of any shape; with no edging.
  const own = made('c3d::plantBed', 'set plants ["fern", {"kind": "agave", "share": 0.2, "props": {"height": 0.4}}]', 'set spacing 0.6', 'set edge 0', 'set sorts 1', 'set detail image',
    'set outline [[0,0],[5,0],[5,2],[0,4]]');
  expect(new Set(own.points!.points.map(point => point.kind))).toEqual(new Set(['fern', 'agave']));
  expect(span(own.geometry.geometries[0] as Mesh, 1)).toEqual([0.02, 0.02]);
  expect(own.points!.points.length).toBeGreaterThan(made('c3d::plantBed', 'set kind shade', 'set outline [[0,0],[5,0],[5,2],[0,4]]').points!.points.length);
  // From far off, with far set, only the soil.
  const far = made<Lod>('c3d::plantBed', 'set far 30').geometry;
  expect(far.levels.map(level => [level.distance, level.geometry.geometries.length > 1])).toEqual([[0, true], [30, false]]);
  expect(refused('c3d::plantBed', 'set kind rockery')).toContain('kind must be one of border, roses, shade, dry, flowers');
  expect(refused('c3d::plantBed', 'set plants ["triffid"]')).toContain('invalid-plant');
  expect(refused('c3d::plantBed', 'set plants []')).toContain('plants must be a list of 1 to 12 kinds of plant');
  expect(refused('c3d::plantBed', 'set plants [{"kind": "fern", "share": 0}]')).toContain('plant 1: share must be a number above 0');
  expect(refused('c3d::plantBed', 'set detail "sketch"')).toContain('detail must be mesh or image');
  expect(refused('c3d::plantBed', 'set width 100', 'set depth 100', 'set spacing 0.1')).toContain(`at most ${bedMost} plants`);
});

test('the bushes are plants by name, each standing on the ground at its own size', () => {
  const sizes: Record<string, [number, number]> = { boxwood: [0.9, 1], lavender: [0.6, 0.7], hydrangea: [1.2, 1.5], fern: [0.7, 1.3], agave: [0.8, 1.3], rose: [1.1, 1.1], fountain: [1.1, 1.2] };
  for (const [kind, [height, spread]] of Object.entries(sizes)) {
    for (const detail of ['mesh', 'image']) {
      const { box, drawn } = measureGeometry(made('c3d::plant', `set kind ${kind}`, `set detail ${detail}`).geometry);
      // Light enough to plant in numbers, no deeper than a hand in the ground, and about as tall and wide as it says.
      expect([kind, detail, drawn < 20000 && drawn > 300]).toEqual([kind, detail, true]);
      expect([kind, box[1] > -0.1, box[4] > height * 0.6 && box[4] < height * 1.4]).toEqual([kind, true, true]);
      expect([kind, box[3] - box[0] > spread * 0.6 && box[3] - box[0] < spread * 1.8]).toEqual([kind, true]);
    }
    // Another seed is another bush; a taller one is taller.
    const one = measureGeometry(made('c3d::plant', `set kind ${kind}`).geometry).box, tall = measureGeometry(made('c3d::plant', `set kind ${kind}`, `set height ${height * 1.6}`).geometry).box;
    expect(tall[4]).toBeGreaterThan(one[4] * 1.3);
  }
});

test('a sward is grass planted by what the ground is: none on a path, thin through earth, pale where it grows poorly', () => {
  // A land twenty metres square: a path down its middle, bare earth in one corner, poor growth along one side and
  // good growth in another corner, and a slope of one in twenty from west to east.
  const n = 80, pixels: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -10 + (i + 0.5) / n * 20, z = -10 + (j + 0.5) / n * 20;
    pixels.push(x > 5 && z > 5 ? 255 : 0, Math.abs(x) < 1 ? 255 : 0, 0, x < -6 ? 40 : x > 6 && z < -6 ? 220 : 128);
  }
  const land = { rect: [-10, -10, 20, 20], mask: { width: n, height: n, pixels }, grid: { extent: [-10, -10, 10, 10], columns: 2, rows: 2, heights: [-0.5, 0.5, -0.5, 0.5] } };
  type Blades = Mesh & { castShadow?: boolean; facesAlike?: boolean };
  type Sort = { kind: string; matrices: number[]; tints: number[]; cell: number; levels: { distance: number; geometry: Blades | null }[] };
  const sward = (props: Record<string, unknown> = {}, on: unknown = land) => (swardOf(props, on, '/geo/s').geometry as unknown as { kind: string; geometries: Sort[] }).geometries;
  const sorts = sward(), at = (one: Sort) => Array.from({ length: one.matrices.length / 16 }, (_, i) => one.matrices.slice(i * 16 + 12, i * 16 + 15));
  const all = sorts.flatMap(at);
  // Sods a third of a metre across, edge to edge over the whole land but the path.
  expect(all.length).toBeGreaterThan(2500);
  expect(all.length).toBeLessThan(3300);
  expect(all.filter(([x]) => Math.abs(x) < 0.6)).toEqual([]);
  expect(new Set(all.map(([x, , z]) => x.toFixed(3) + ' ' + z.toFixed(3))).size).toBe(all.length);
  // Each stands on the ground where it is.
  for (const [x, y] of all) expect(y).toBeCloseTo(x * 0.05, 6);
  // Through the bare earth: about one in three.
  const inEarth = all.filter(([x, , z]) => x > 5.4 && z > 5.4).length, asMuchLawn = all.filter(([x, , z]) => x > 5.4 && z < -5.4).length;
  expect(inEarth).toBeGreaterThan(asMuchLawn * 0.2);
  expect(inEarth).toBeLessThan(asMuchLawn * 0.55);
  const blades = (mesh: Mesh): number => mesh.indices.length / 3;
  for (const sort of sorts) {
    // Near, all its blades; from `near` a third as many; from `middle` a ninth; from `far`, nothing.
    expect(sort.kind).toBe('instances');
    expect(sort.levels.map(level => level.distance)).toEqual([0, 9, 22, 45]);
    const [close, mid, off] = sort.levels.map(level => level.geometry);
    expect(sort.levels[3].geometry).toBeNull();
    for (const mesh of [close!, mid!, off!]) { sound(mesh); expect(mesh.castShadow).toBe(false); expect(span(mesh, 1)[0]).toBe(0); expect(span(mesh, 1)[1]).toBeLessThan(0.11); }
    // A blade near is one sheet of five faces: three lengths and a tip. Further off it is one face.
    expect(close!.positions.length / 3 / (blades(close!) / 5)).toBe(7);
    expect(mid!.positions.length / 3 / blades(mid!)).toBe(3);
    expect(Math.abs(blades(close!) / 5 / blades(mid!) - 3)).toBeLessThan(0.2);
    expect(Math.abs(blades(close!) / 5 / blades(off!) - 9)).toBeLessThan(0.7);
    // One sheet, seen from both sides and lit alike from both: it says so.
    for (const mesh of [close!, mid!, off!]) expect(mesh.facesAlike).toBe(true);
    // Its blades stand all over its square and no further.
    expect(span(close!, 0)[0]).toBeGreaterThan(-0.24);
    expect(span(close!, 0)[1]).toBeLessThan(0.24);
    expect(span(close!, 0)[1] - span(close!, 0)[0]).toBeGreaterThan(0.3);
  }
  // A blade is narrow at its foot, widest a third of the way up, and narrower again two thirds up: it draws in to
  // its tip in a curve, and is not a kite. (Its seven corners: two at the foot, two a third up, two higher, the tip
  // made first.)
  const first = sorts[0].levels[0].geometry!, corner = (i: number) => [first.positions[i * 3], first.positions[i * 3 + 1], first.positions[i * 3 + 2]];
  const acrossBlade = (a: number, b: number) => Math.hypot(...corner(a).map((v, c) => v - corner(b)[c]));
  for (let blade = 0; blade < 20; blade++) {
    const from = blade * 7, [foot, widest, upper] = [acrossBlade(from + 1, from + 2), acrossBlade(from + 3, from + 4), acrossBlade(from + 5, from + 6)];
    expect(foot / widest).toBeCloseTo(0.6, 6);
    expect(upper / widest).toBeCloseTo(0.68, 6);
    expect(corner(from)[1]).toBeGreaterThan(corner(from + 5)[1]);
    expect(corner(from + 5)[1]).toBeGreaterThan(corner(from + 3)[1]);
    expect(corner(from + 1)[1]).toBe(0);
  }
  // Whole sods are 173 blades (1500 to the square metre), thin ones three in ten of that.
  const count = (sort: Sort): number => blades(sort.levels[0].geometry!) / 5;
  expect([...new Set(sorts.map(count))].sort((a, b) => a - b)).toEqual([52, 173]);
  // Where the land grows poorly the grass is thin, short and pale (redder for its green); where it grows well,
  // whole, long and deep.
  const tall = (sort: Sort): number => span(sort.levels[0].geometry!, 1)[1];
  const warm = (sort: Sort): number => { const c = sort.levels[0].geometry!.colors; let r = 0, g = 0; for (let k = 0; k < c.length; k += 3) { r += c[k]; g += c[k + 1]; } return r / g; };
  const standing = (inside: (x: number, z: number) => boolean) => {
    let sods = 0, height = 0, red = 0, thin = 0;
    for (const sort of sorts) for (const [x, , z] of at(sort)) if (inside(x, z)) { sods++; height += tall(sort); red += warm(sort); thin += count(sort) < 100 ? 1 : 0; }
    return { sods, height: height / sods, red: red / sods, thin: thin / sods };
  };
  const poor = standing(x => x < -6.4), lush = standing((x, z) => x > 6.4 && z < -6.4), plain = standing((x, z) => x > 1.6 && x < 5 && z < 4);
  expect(poor.height).toBeLessThan(plain.height);
  expect(plain.height).toBeLessThan(lush.height);
  expect(poor.red).toBeGreaterThan(plain.red * 1.15);
  expect(lush.red).toBeLessThan(plain.red * 1.02);
  expect(poor.thin).toBeGreaterThan(0.6);
  expect(lush.thin).toBe(0);
  expect(plain.thin).toBeLessThan(0.1);
  // A sod is tinted where it stands, three numbers to each: toward straw where the land grows poorly (more red and
  // less green than it had), deep where it grows well (less of everything, and of red most).
  for (const sort of sorts) expect(sort.tints).toHaveLength(sort.matrices.length / 16 * 3);
  const tinted = (inside: (x: number, z: number) => boolean) => {
    const sum = [0, 0, 0]; let sods = 0;
    for (const sort of sorts) at(sort).forEach(([x, , z], i) => { if (inside(x, z)) { sods++; for (let k = 0; k < 3; k++) sum[k] += sort.tints[i * 3 + k]; } });
    return sum.map(part => part / sods);
  };
  const dry = tinted(x => x < -6.4), deep = tinted((x, z) => x > 6.4 && z < -6.4), fair = tinted((x, z) => x > 1.6 && x < 5 && z < 4);
  expect(dry[0] / dry[1]).toBeGreaterThan(fair[0] / fair[1] * 1.15);
  expect(deep[0] / deep[1]).toBeLessThan(fair[0] / fair[1] * 0.92);
  expect(deep[1]).toBeLessThan(fair[1] * 0.95);
  // Grass is of more than one sort, in stands: over lawn that grows the same everywhere, some sods are bluer and
  // some yellower, and a sod is more like the sod beside it than like one taken anywhere.
  const even = (() => {
    const flat = { rect: [-10, -10, 20, 20], mask: { width: 1, height: 1, pixels: [0, 0, 0, 128] } };
    const byPlace = new Map<string, { hue: number; lean: [number, number]; long: number }>();
    for (const sort of sward({}, flat)) for (let i = 0; i < sort.matrices.length / 16; i++) {
      const m = sort.matrices.slice(i * 16, i * 16 + 16);
      byPlace.set(Math.round((m[12] + 10) / 0.34 - 0.5) + ' ' + Math.round((m[14] + 10) / 0.34 - 0.5), { hue: sort.tints[i * 3] / sort.tints[i * 3 + 2], lean: [m[4] / m[5], m[6] / m[5]], long: m[5] });
    }
    return byPlace;
  })();
  const hues = [...even.values()].map(one => one.hue);
  expect(Math.max(...hues)).toBeGreaterThan(1.2);
  expect(Math.min(...hues)).toBeLessThan(0.9);
  let near = 0, apart = 0, pairs = 0, leanNear = 0, leanApart = 0;
  for (const [key, one] of even) {
    const [i, j] = key.split(' ').map(Number), next = even.get((i + 1) + ' ' + j), other = even.get(((i * 7 + 13) % 58) + ' ' + ((j * 11 + 29) % 58));
    if (!next || !other) continue;
    near += Math.abs(one.hue - next.hue); apart += Math.abs(one.hue - other.hue); pairs++;
    leanNear += Math.hypot(one.lean[0] - next.lean[0], one.lean[1] - next.lean[1]); leanApart += Math.hypot(one.lean[0] - other.lean[0], one.lean[1] - other.lean[1]);
  }
  expect(pairs).toBeGreaterThan(2000);
  expect(near).toBeLessThan(apart * 0.6);
  // It lies over, the same way as the grass beside it, and nowhere flat: its upright leans by a third at most.
  expect(leanNear).toBeLessThan(leanApart * 0.45);
  const leans = [...even.values()].map(one => Math.hypot(...one.lean));
  expect(Math.max(...leans)).toBeLessThan(0.36);
  expect(Math.max(...leans)).toBeGreaterThan(0.15);
  expect(Math.min(...leans)).toBeGreaterThan(0.04);
  // And it is longer in one place than in another.
  const longs = [...even.values()].map(one => one.long);
  expect(Math.max(...longs) / Math.min(...longs)).toBeGreaterThan(1.3);
  // In a sod, blades are fine and broad together, and stand in tufts: nearer to one another than blades stood evenly.
  // (The blades of a sod drawn from further off stand evenly, and are all of one width.)
  const standsIn = (mesh: Mesh, each: number, blades: number) => {
    const feet: number[][] = [], widths: number[] = [];
    for (let b = 0; b < blades; b++) {
      // (A blade's tip is its first corner, and the two corners of its foot the next.)
      const p = mesh.positions.slice((b * each + 1) * 3, (b * each + 1) * 3 + 6);
      feet.push([(p[0] + p[3]) / 2, (p[2] + p[5]) / 2]); widths.push(Math.hypot(p[3] - p[0], p[5] - p[2]));
    }
    const nearest = feet.map((a, i) => Math.min(...feet.filter((_, k) => k !== i).map(b => Math.hypot(a[0] - b[0], a[1] - b[1])))).sort((a, b) => a - b);
    // How near a blade's nearest neighbour is, for the middle blade, as a share of the way between blades stood in rows.
    return { widths: Math.max(...widths) / Math.min(...widths), gathered: nearest[Math.floor(nearest.length / 2)] / (0.34 / Math.sqrt(blades)) };
  };
  const whole = sorts.find(sort => count(sort) === 173)!, tufted = standsIn(whole.levels[0].geometry!, 7, 173), spread = standsIn(whole.levels[1].geometry!, 3, 58);
  expect(tufted.widths).toBeGreaterThan(2.2);
  expect(spread.widths).toBeCloseTo(1, 6);
  expect(tufted.gathered).toBeLessThan(spread.gathered * 0.9);
  // From further off a sod's blades are more alike: what one blade differs from the next by would only glitter there.
  const varied = (mesh: Mesh): number => { const g = Array.from({ length: mesh.colors.length / 3 }, (_, k) => mesh.colors[k * 3 + 1]), mean = g.reduce((a, b) => a + b, 0) / g.length; return Math.sqrt(g.reduce((a, b) => a + (b - mean) ** 2, 0) / g.length) / mean; };
  const drawn = sorts.find(sort => count(sort) === 173)!.levels.map(level => level.geometry);
  expect(varied(drawn[2]!)).toBeLessThan(varied(drawn[1]!) * 0.85);
  // From above the tufts are not in rows. A tuft's heart is anywhere in its square of the sod and a blade is of the
  // nearest: were each tuft kept to its own square (four to a sod each way) there would be lanes between them, and
  // the feet of the blades would fall in step with the squares. How far they do: 0 is not at all, 1 is wholly.
  const inStep = (mesh: Mesh, axis: number): number => {
    let re = 0, im = 0, feet = 0;
    for (let i = 0; i < mesh.positions.length; i += 3) if (Math.abs(mesh.positions[i + 1]) < 1e-9) {
      const turn = 2 * Math.PI * 4 * (mesh.positions[i + axis] / 0.34 + 0.5);
      re += Math.cos(turn); im += Math.sin(turn); feet++;
    }
    return Math.hypot(re, im) / feet;
  };
  const fullSods = sorts.filter(sort => count(sort) === 173).map(sort => sort.levels[0].geometry!);
  expect(fullSods.length).toBeGreaterThanOrEqual(3);
  expect(fullSods.flatMap(mesh => [inStep(mesh, 0), inStep(mesh, 2)]).reduce((a, b) => a + b, 0) / (fullSods.length * 2)).toBeLessThan(0.17);
  // Its settings: longer grass, fewer blades, only about a place, never more sods than `most`; the same again the same.
  expect(Math.max(...sward({ kind: 'meadow' }).map(tall))).toBeGreaterThan(0.4);
  expect(Math.max(...sward({ blades: 100 }).map(count))).toBe(12);
  expect(sward({ blades: 0 })).toEqual([]);
  for (const [x, , z] of sward({ around: [4, 0, 4], reach: 3 }).flatMap(at)) expect(Math.hypot(x - 4, z - 4)).toBeLessThanOrEqual(3);
  // It does not stop at a line. Out to `far` it sinks into the ground over `fade` of that distance (`sink`, for the
  // renderer), done before the furthest square of it is dropped whole: a square 8 across is dropped by its middle.
  const sinks = (props: Record<string, unknown> = {}) => (sward(props) as unknown as { sink?: number[] }[]).map(sort => sort.sink);
  expect(sinks().every(sink => sink![0] === +(45 - 8 * Math.SQRT1_2 - 45 * 0.4).toFixed(2) && sink![1] === +(45 - 8 * Math.SQRT1_2).toFixed(2))).toBe(true);
  expect(sinks({ far: 60, fade: 0.5, middle: 22 })[0]).toEqual([24.34, 54.34]);
  expect(sinks({ near: 5, middle: 8, far: 10, fade: 1 })[0]).toEqual([0, 4.34]);
  expect(sinks({ fade: 0 }).every(sink => sink === undefined)).toBe(true);
  // Toward the end of its reach every sod is shorter, down to nothing; and so toward the edge of its land, where asked.
  const sodHeights = (props: Record<string, unknown>, far: (x: number, z: number) => number) => (sward(props) as Sort[])
    .flatMap(sort => Array.from({ length: sort.matrices.length / 16 }, (_, i) => ({ long: sort.matrices[i * 16 + 5], out: far(sort.matrices[i * 16 + 12], sort.matrices[i * 16 + 14]) })));
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  const reached = sodHeights({ around: [-5, 0, -4], reach: 4 }, (x, z) => Math.hypot(x + 5, z + 4) / 4);
  const inner = mean(reached.filter(sod => sod.out < 0.5).map(sod => sod.long)), outer = mean(reached.filter(sod => sod.out > 0.85).map(sod => sod.long));
  expect(outer).toBeLessThan(inner * 0.45);
  expect(Math.min(...reached.filter(sod => sod.out > 0.9).map(sod => sod.long))).toBeLessThan(inner * 0.15);
  const stopped = sodHeights({ around: [-5, 0, -4], reach: 4, fade: 0 }, (x, z) => Math.hypot(x + 5, z + 4) / 4);
  expect(mean(stopped.filter(sod => sod.out > 0.85).map(sod => sod.long))).toBeGreaterThan(inner * 0.8);
  expect(stopped.length).toBeGreaterThan(reached.length);
  const edged = sodHeights({ edge: 2 }, (x, z) => 10 - Math.max(Math.abs(x), Math.abs(z)));
  const field = mean(edged.filter(sod => sod.out > 3).map(sod => sod.long)), rim = edged.filter(sod => sod.out < 0.5).map(sod => sod.long);
  expect(mean(rim)).toBeLessThan(field * 0.3);
  expect(mean(sodHeights({}, (x, z) => 10 - Math.max(Math.abs(x), Math.abs(z))).filter(sod => sod.out < 0.5).map(sod => sod.long))).toBeGreaterThan(field * 0.8);
  expect(() => swardOf({ fade: 2 }, land, '/geo/s')).toThrow('fade must be a number from 0 to 1');
  expect(sward({ most: 400 }).flatMap(at).length).toBeLessThanOrEqual(400);
  expect(sward({ far: 22 })[0].levels.map(level => level.distance)).toEqual([0, 9, 22]);
  expect(sward({ near: 0, middle: 0, far: 30 })[0].levels.map(level => level.distance)).toEqual([0, 30]);
  expect(sward()).toEqual(sorts);
  expect(sward({ seed: 3 })).not.toEqual(sorts);
  // On flat land with no heights it stands at the level.
  expect(sward({}, { rect: land.rect, mask: land.mask }).flatMap(at).every(([, y]) => y === 0)).toBe(true);
  expect(() => swardOf({}, undefined, '/geo/s')).toThrow('land must be what a ground hands on');
  expect(() => swardOf({ far: 2 }, land, '/geo/s')).toThrow('near, middle and far must be in that order');
  expect(() => swardOf({ around: 'here' }, land, '/geo/s')).toThrow('around must be a place');
  expect(refused('c3d::sward')).toContain('land must be what a ground hands on');
});

test('a stand is one kind of tree at many places, and no two of them alike', () => {
  type Tree = { kind: string; geometry: Mesh; matrices: number[] };
  const points = [[0, 0, 0], [10, 0, 0], [20, 1, 5], [30, 0, 0], [40, 0, 0], [50, 0, 0]];
  const stand = (...lines: string[]) => made<{ kind: string; geometries: Tree[]; marks: GroundMark[] }>('c3d::stand', `set points ${JSON.stringify(points)}`, ...lines);
  const { geometry, points: stood } = stand('set sorts 3');
  // Three trees are grown, each a mesh of wood and a mesh of leaves, and each is drawn at every place it stands.
  expect(geometry.kind).toBe('merge');
  expect(geometry.geometries).toHaveLength(6);
  for (const one of geometry.geometries) { expect(one.kind).toBe('instances'); sound(one.geometry); }
  const wood = geometry.geometries.filter((_, index) => index % 2 === 0), at = (one: Tree) => places(one as unknown as Instances);
  // Every place has one tree, and no place two.
  expect(wood.flatMap(at).map(p => p.join()).sort()).toEqual(points.map(p => p.join()).sort());
  // No tree stands next in the list to itself.
  const which = points.map(p => wood.findIndex(one => at(one).some(q => q.join() === p.join())));
  for (let i = 1; i < which.length; i++) expect(which[i]).not.toBe(which[i - 1]);
  // The trees differ: in build, and in height within what `vary` allows of an oak eight metres tall.
  const tall = wood.map(one => span(one.geometry, 1)[1]);
  expect(new Set(tall).size).toBe(3);
  for (const height of tall) { expect(height).toBeGreaterThan(8 * 0.75 * 0.9); expect(height).toBeLessThan(8 * 1.25 * 1.1); }
  expect(wood[0].geometry.positions).not.toEqual(wood[1].geometry.positions);
  // Each is turned its own way and is a little larger or smaller again.
  const turns = wood.flatMap(one => Array.from({ length: one.matrices.length / 16 }, (_, i) => Math.atan2(one.matrices[i * 16 + 8], one.matrices[i * 16]).toFixed(3)));
  expect(new Set(turns).size).toBe(6);
  for (const one of wood) for (let i = 0; i < one.matrices.length; i += 16) {
    const size = Math.hypot(one.matrices[i], one.matrices[i + 2]);
    expect(size).toBeGreaterThan(0.89);
    expect(size).toBeLessThan(1.11);
    expect(one.matrices[i + 5]).toBeCloseTo(size);
  }
  // What each tree does to the ground goes with it: shade, fallen leaves and bare earth at each of the six.
  const marks = groundMarks(geometry);
  expect(marks.map(mark => mark.field).sort()).toEqual([...Array(6).fill('litter'), ...Array(6).fill('roots'), ...Array(6).fill('shade')]);
  expect(marks.filter(mark => mark.field === 'roots').map(mark => mark.at!.map(c => Math.round(c)).join()).sort()).toEqual(points.map(p => [p[0], p[2]].join()).sort());
  expect(stood!.points.map(point => point.position)).toEqual(points);
  expect(stood!.points[0].kind).toBe('oak');
  // Its settings. One sort: one tree at every place, still turned. No varying: each of the kind's own height, still its own tree.
  const one = stand('set sorts 1').geometry.geometries;
  expect(one).toHaveLength(2);
  expect(one[0].matrices).toHaveLength(6 * 16);
  const level = stand('set sorts 3', 'set vary 0').geometry.geometries.filter((_, index) => index % 2 === 0);
  const levelled = level.map(tree => span(tree.geometry, 1)[1]);
  expect(Math.max(...levelled) - Math.min(...levelled)).toBeLessThan(0.3);
  expect(Math.max(...tall) - Math.min(...tall)).toBeGreaterThan(0.5);
  expect(level[0].geometry.positions).not.toEqual(level[1].geometry.positions);
  const small = stand('set sorts 2', 'set kind conifer', 'set props {"height": 3}').geometry.geometries;
  for (const tree of small.filter((_, index) => index % 2 === 0)) expect(span(tree.geometry, 1)[1]).toBeLessThan(3 * 1.25 * 1.1);
  expect(stand('set sorts 3').geometry).toEqual(geometry);
  expect(stand('set sorts 3', 'set seed 4').geometry).not.toEqual(geometry);
  // Places as other nodes give them.
  expect(made<{ geometries: Tree[] }>('c3d::stand', 'set points {"points": [{"position": [1, 0, 2]}, [5, 6]]}').geometry.geometries.flatMap(tree => places(tree as unknown as Instances)).map(p => p.join()))
    .toEqual(expect.arrayContaining(['1,0,2', '5,0,6']));
  expect(refused('c3d::stand')).toContain('points must be a list of places');
  expect(refused('c3d::stand', 'set points [[0, 0]]', 'set kind cactus')).toContain('kind must be one of');
  expect(refused('c3d::stand', 'set points [[0, 0]]', 'set sorts 0')).toContain('sorts must be a whole number from 1 to 12');
  expect(refused('c3d::stand', 'set points [[0, 0]]', 'set vary 1')).toContain('vary must be a number from 0 to 0.6');
  expect(refused('c3d::stand', 'set points [[0]]')).toContain('points[0] must be [x, z], [x, y, z] or have such a position');

  // With levels, each tree is one thing with the tree itself and the tree grown for each distance, or nothing there.
  type Leveled = { kind: string; cell: number; matrices: number[]; levels: { distance: number; geometry: { kind: string; geometries: Mesh[] } | null }[] };
  const leveled = stand('set sorts 3', 'set levels [{"distance": 80, "props": {"coarse": 8}}, {"distance": 400, "props": null}]', 'set cell 32').geometry.geometries as unknown as Leveled[];
  expect(leveled).toHaveLength(3);
  const size = (tree: { geometries: Mesh[] }) => tree.geometries.reduce((sum, mesh) => sum + mesh.indices.length / 3, 0);
  for (const [which, one] of leveled.entries()) {
    expect([one.kind, one.cell, one.levels.map(level => level.distance)]).toEqual(['instances', 32, [0, 80, 400]]);
    // The same places as without levels, and the same tree in full; from 80 off, the same tree of much less.
    expect(one.matrices).toEqual(wood[which].matrices);
    expect(one.levels[0].geometry!.geometries[0]).toEqual(wood[which].geometry);
    expect(size(one.levels[1].geometry!)).toBeLessThan(size(one.levels[0].geometry!) / 3);
    expect(one.levels[2].geometry).toBeNull();
  }
  expect(refused('c3d::stand', 'set points [[0, 0]]', 'set levels {"distance": 5}')).toContain('levels must be a list of { distance, props }');
  expect(refused('c3d::stand', 'set points [[0, 0]]', 'set levels [{"distance": 9, "props": null}, {"distance": 9, "props": null}]')).toContain('levels[1].distance must be a number, more than the one before it');
  expect(refused('c3d::stand', 'set points [[0, 0]]', 'set levels [{"distance": 9, "props": 3}]')).toContain('levels[0].props must be settings, or null for nothing');
  expect(refused('c3d::stand', 'set points [[0, 0]]', 'set cell 0')).toContain('cell must be a number more than 0');
});

test('herbs grow in grass by what the ground is: clover in patches, rosettes where it is trodden, seed heads where it is left', () => {
  // A land forty metres square: a path down its middle, bare earth in one corner, poor growth on the west side,
  // good growth on the east.
  const n = 80, pixels: number[] = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = -20 + (i + 0.5) / n * 40, z = -20 + (j + 0.5) / n * 40;
    pixels.push(x > 12 && z > 12 ? 255 : 0, Math.abs(x) < 1.5 ? 255 : 0, 0, x < -4 ? 50 : x > 4 ? 200 : 128);
  }
  const land = { rect: [-20, -20, 40, 40], mask: { width: n, height: n, pixels }, grid: { extent: [-20, -20, 20, 20], columns: 2, rows: 2, heights: [1, 1, 1, 1] } };
  type Sort = { kind: string; matrices: number[]; tints: number[]; cell: number; levels: { distance: number; geometry: (Mesh & { castShadow?: boolean }) | null }[] };
  const herbs = (props: Record<string, unknown> = {}, on: unknown = land) => (herbsOf(props, on, '/geo/h').geometry as unknown as { kind: string; geometries: Sort[] }).geometries;
  const at = (sorts: Sort[]) => sorts.flatMap(one => Array.from({ length: one.matrices.length / 16 }, (_, i) => one.matrices.slice(i * 16 + 12, i * 16 + 15)));
  // One thing at a time, so each can be counted: three shapes of each.
  const clover = herbs({ weeds: 0, heads: 0, flowers: 0 }), weeds = herbs({ clover: 0, heads: 0, flowers: 0 }), heads = herbs({ clover: 0, weeds: 0, flowers: 0 });
  for (const sorts of [clover, weeds, heads]) {
    expect(sorts).toHaveLength(3);
    for (const one of sorts) {
      expect(one.kind).toBe('instances');
      expect(one.tints).toHaveLength(one.matrices.length / 16 * 3);
      expect(one.levels.map(level => level.distance)).toEqual([0, 30]);
      expect(one.levels[0].geometry!.castShadow).toBe(false);
      expect(one.levels[1].geometry).toBeNull();
    }
  }
  const where = (places: number[][], test: (x: number, z: number) => boolean) => places.filter(([x, , z]) => test(x, z)).length;
  const west = (x: number) => x < -5, east = (x: number) => x > 5;
  // Nothing on the path or the bare earth, and everything on the land's own height.
  for (const places of [at(clover), at(weeds), at(heads)]) {
    expect(places.length).toBeGreaterThan(100);
    expect(where(places, x => Math.abs(x) < 1)).toBe(0);
    expect(where(places, (x, z) => x > 13 && z > 13)).toBe(0);
    expect(places.every(([, y]) => y === 1)).toBe(true);
  }
  // Clover and seed heads keep to where the cover does well enough; rosettes are many times thicker where it does badly.
  expect(where(at(clover), west)).toBe(0);
  expect(where(at(heads), west)).toBe(0);
  expect(where(at(clover), east)).toBeGreaterThan(500);
  expect(where(at(heads), east)).toBeGreaterThan(50);
  expect(where(at(weeds), west)).toBeGreaterThan(where(at(weeds), east) * 4);
  expect(where(at(weeds), east)).toBeGreaterThan(0);
  // Clover is in patches: of squares four metres across on the good side, some have a great deal and some none.
  const squares = new Map<string, number>();
  for (let gx = 6; gx < 12; gx += 4) for (let gz = -20; gz < 12; gz += 4) squares.set(`${gx},${gz}`, 0);
  for (const [x, , z] of at(clover)) { const key = `${6 + Math.floor((x - 6) / 4) * 4},${-20 + Math.floor((z + 20) / 4) * 4}`; if (squares.has(key)) squares.set(key, squares.get(key)! + 1); }
  const counts = [...squares.values()].sort((a, b) => a - b);
  expect(counts[0]).toBeLessThan(counts.at(-1)! * 0.1);
  expect(counts.at(-1)).toBeGreaterThan(16 * 10);
  // Flowers: on some of the rosettes and some of the clover, where those stand, and on none when told none.
  const flowering = herbs({ heads: 0 }), plain = herbs({ heads: 0, flowers: 0 });
  expect(flowering).toHaveLength(plain.length * 2);
  const stood = new Set(at(plain).map(place => place.join()));
  const blooms = at(flowering).length - at(plain).length;
  expect(blooms).toBeGreaterThan(at(weeds).length * 0.1);
  expect(blooms).toBeLessThan(at(plain).length * 0.5);
  expect(at(flowering).every(place => stood.has(place.join()))).toBe(true);
  // A clump of clover is leaflets in threes, held about as high as the grass; a rosette lies low; a seed head stands three times as tall.
  const tall = (one: Sort) => Math.max(...one.levels[0].geometry!.positions.filter((_, i) => i % 3 === 1));
  for (const one of clover) { expect(tall(one)).toBeGreaterThan(0.085 * 0.8); expect(tall(one)).toBeLessThan(0.085 * 1.4); expect(one.levels[0].geometry!.indices.length % 18).toBe(0); }
  // What lies is drawn once, by the face that looks up: two faces in one place are lit as the one turned from the
  // light. What stands has a face each way.
  const faces = (one: Sort) => {
    const { positions: p, indices } = one.levels[0].geometry!;
    let upward = 0, downward = 0;
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3];
      const y = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]);
      if (y > 1e-12) upward++; else if (y < -1e-12) downward++;
    }
    return { upward, downward, all: indices.length / 3 };
  };
  for (const one of [...clover, ...weeds]) { expect(faces(one).downward).toBe(0); expect(faces(one).upward).toBe(faces(one).all); }
  for (const one of heads) expect(faces(one).all).toBe(2 * 2 * 4 * 2);
  for (const one of weeds) expect(tall(one)).toBeLessThan(0.04);
  for (const one of heads) { expect(tall(one)).toBeGreaterThan(0.085 * 2.4); expect(tall(one)).toBeLessThan(0.085 * 3.8); }
  expect(tall(herbs({ weeds: 0, heads: 0, flowers: 0, height: 0.2 })[0])).toBeGreaterThan(0.16);
  // The settings: how far, how many, where, and another seed.
  expect(herbs({ far: 0 })[0].levels.map(level => level.distance)).toEqual([0]);
  // They sink into the ground before they are too far off to be drawn, as grass does, and do not stop at a line.
  const sinking = (props: Record<string, unknown> = {}) => (herbs(props) as unknown as { sink?: number[] }[]).map(one => one.sink);
  expect(sinking().every(sink => sink![0] === 12.34 && sink![1] === 24.34)).toBe(true);
  expect(sinking({ far: 0 }).every(sink => sink === undefined)).toBe(true);
  expect(sinking({ fade: 0 }).every(sink => sink === undefined)).toBe(true);
  for (const [x, , z] of at(herbs({ around: [10, 0, -5], reach: 4 }))) expect(Math.hypot(x - 10, z + 5)).toBeLessThanOrEqual(4 + 0.36);
  expect(at(herbs({ most: 300 })).length).toBeLessThan(400);
  expect(herbs({ clover: 0, weeds: 0, heads: 0 })).toEqual([]);
  expect(herbs()).toEqual(herbs());
  expect(at(herbs({ seed: 5 }))).not.toEqual(at(herbs()));
  expect(() => herbsOf({}, undefined, '/geo/h')).toThrow('land must be what a ground hands on');
  expect(() => herbsOf({ clover: 500 }, land, '/geo/h')).toThrow('clover must be a number from 0 to 400');
  expect(() => herbsOf({ cloverColor: 'green' }, land, '/geo/h')).toThrow('cloverColor must be a colour');
  expect(() => herbsOf({ around: 'here' }, land, '/geo/h')).toThrow('around must be a place');
  expect(refused('c3d::herbs')).toContain('land must be what a ground hands on');
});
