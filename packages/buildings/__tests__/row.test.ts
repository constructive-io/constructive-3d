import { compileScene, type ContextValues, evaluateFrame, measureGeometry, type Result } from '@constructive-3d/core';
import { isDeferredGeometry, resolveDeferredGeometry, withDeferredGeometry } from '@constructive-3d/core';
import { withRealism } from '@constructive-3d/kit';

import { buildingNodeTypes, buildings, evaluateRow, rowDefaults, rowKinds, rowMost, rowNotes } from '../dist/index.js';

type Mesh = { positions: number[]; indices: number[] };
type Placed = { kind: 'instances'; matrices: number[]; cell?: number; geometry?: Mesh; levels?: { distance: number; geometry: Mesh | null }[] };
const row = (props: Record<string, unknown> = {}, points?: unknown) => evaluateRow({ path: '/geo/row', props: props as ContextValues, inputs: (points === undefined ? {} : { points }) as ContextValues }) as unknown as
  { geometry: { kind: 'merge'; geometries: Placed[] }; glass: { kind: 'merge'; geometries: Placed[] } };
const places = (placed: Placed) => Array.from({ length: placed.matrices.length / 16 }, (_, i) => placed.matrices.slice(i * 16, i * 16 + 16));
function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const refused = (text: string): string => {
  const compiled = compileScene({ path: '/s/s.c3d', text }, { contexts: withRealism(buildings()) });
  if ('diagnostics' in compiled) return compiled.diagnostics[0].message;
  const made = evaluateFrame(compiled.value, 0);
  return 'diagnostics' in made ? made.diagnostics[0].message : 'built';
};

test('a row of houses each to its own plan: a few made and each drawn where it is given, no two neighbours alike', () => {
  const built = row({ count: 40, run: 1, histories: 1 });
  // Every different building is one thing drawn at its lots, with its five levels of detail: in full, the same
  // building twice in fewer triangles, its flat panels and its box.
  expect(built.geometry.geometries).toHaveLength(rowDefaults.variety);
  expect(built.geometry.geometries.reduce((sum, one) => sum + one.matrices.length / 16, 0)).toBe(40);
  for (const one of built.geometry.geometries) {
    expect([one.kind, one.cell, one.levels!.map(level => level.distance)]).toEqual(['instances', rowDefaults.cell, [0, rowDefaults.near * 0.4, rowDefaults.near * 0.65, rowDefaults.near, rowDefaults.far]]);
    const [full, plainer, plainest, panels, mass] = one.levels!.map(level => level.geometry!.indices.length / 3);
    expect(full).toBeGreaterThan(plainer * 1.8);
    expect(plainer).toBeGreaterThan(plainest * 1.4);
    expect(plainest).toBeGreaterThan(panels);
    expect(full).toBeGreaterThan(panels * 5);
    expect(mass).toBe(12);
    // The plainer two are the building itself: as wide, as deep and as tall, to within the size left out of them.
    const reach = (level: number): number[] => { const { positions } = one.levels![level].geometry as unknown as { positions: number[] }; return [0, 1, 2].flatMap(k => { const all = positions.filter((_, i) => i % 3 === k); return [Math.min(...all), Math.max(...all)]; }); };
    reach(1).forEach((most, k) => expect(Math.abs(most - reach(0)[k])).toBeLessThan(0.15));
    reach(2).forEach((most, k) => expect(Math.abs(most - reach(0)[k])).toBeLessThan(0.35));
  }
  // Beyond `far` its glass is still its own panes, and no rows of windows drawn on a sheet over each wall.
  expect(built.glass.geometries.every(one => (one.levels![4].geometry as unknown as { grid?: number[] }).grid === undefined && (one.levels![4].geometry as unknown as { proud: number }).proud > 0 && (one.levels![0].geometry as unknown as { grid?: number[] }).grid === undefined
    && one.levels![0].geometry!.indices.length > 0)).toBe(true);
  // Lots 8 wide, side by side along x about the origin, and no building is the same one as the one beside it.
  const stands = built.geometry.geometries.flatMap((one, which) => places(one).map(place => ({ x: place[12], z: place[14], which }))).sort((a, b) => a.x - b.x);
  expect(stands.map(each => +each.x.toFixed(6))).toEqual(Array.from({ length: 40 }, (_, i) => (i + 0.5 - 20) * 8));
  expect(stands.filter((each, i) => i > 0 && each.which === stands[i - 1].which)).toEqual([]);
  // In one line: every front wall as far back as the longest steps of the row reach, and no step past the lots' fronts.
  expect(new Set(stands.map(each => +each.z.toFixed(6))).size).toBe(1);
  const reach = Math.max(...built.geometry.geometries.map(one => Math.max(...one.levels![0].geometry!.positions.filter((_, i) => i % 3 === 2)) + one.matrices[14]));
  expect(reach).toBeCloseTo(0, 6);
  expect(stands[0].z).toBeLessThan(-rowDefaults.depth / 2 - 2);
  // A longer row stores no more, and draws more.
  const long = measureGeometry(row({ count: 400, run: 1, histories: 1 }).geometry), short = measureGeometry(built.geometry);
  expect(long.stored).toBe(short.stored);
  expect(long.drawn).toBeGreaterThan(short.drawn * 8);
  // The same seed is the same row; another is another.
  expect(row({ count: 40, run: 1, histories: 1 })).toEqual(built);
  expect(row({ count: 40, seed: 2, run: 1, histories: 1 })).not.toEqual(built);
});

test('a row is built a run at a time: the houses of one builder to one plan, some as mirrored pairs, each with a life of its own', () => {
  const built = row({ count: 60, detail: 'full' });
  type One = { matrices: number[]; geometry: { positions: number[]; colors: number[]; indices: number[] } };
  const all = built.geometry.geometries as unknown as One[];
  // More different houses than plans, and no more than a plan's lives and its two hands allow.
  expect(all.length).toBeGreaterThan(rowDefaults.variety);
  expect(all.length).toBeLessThanOrEqual(rowDefaults.variety * rowDefaults.histories * 2);
  expect(all.reduce((sum, one) => sum + one.matrices.length / 16, 0)).toBe(60);
  const stands = all.flatMap((one, which) => places(one as never).map(place => ({ x: place[12], which }))).sort((a, b) => a.x - b.x);
  // No house is the same one as the house beside it.
  expect(stands.filter((each, i) => i > 0 && each.which === stands[i - 1].which)).toEqual([]);
  // Neighbours of one builder are alike to the millimetre; houses of different plans are not.
  // (What stands on a roof is the house's own history, so the height is taken at the front: how far its bay and
  // its steps come forward is the builder's.)
  const high = (one: One) => +Math.max(...one.geometry.positions.filter((_, i) => i % 3 === 2)).toFixed(3);
  const tops = stands.map(each => high(all[each.which]));
  const alike = tops.filter((top, i) => i > 0 && top === tops[i - 1]).length;
  expect(alike).toBeGreaterThan(15);
  expect(alike).toBeLessThan(50);
  // With `run 1` and `histories 1` a plan is one house.
  expect(row({ count: 60, detail: 'full', run: 1, histories: 1 }).geometry.geometries).toHaveLength(rowDefaults.variety);
  expect(row({ count: 60, detail: 'full' })).toEqual(built);
  for (const [props, wrong] of [[{ run: 0 }, 'run must be a whole number from 1 to 12'], [{ histories: 9 }, 'histories must be a whole number from 1 to 8']] as const) {
    expect(() => row(props)).toThrow(wrong);
  }
});

test('a row takes its kinds, its lots as points with the way each faces, and what every building of it takes', () => {
  expect(rowKinds).toEqual(['italianate', 'victorian', 'queenanne', 'edwardian']);
  // One level asked for: plain instances of that level.
  const panels = row({ detail: 'panels', kinds: ['edwardian'], variety: 3, count: 9, run: 1, histories: 1 });
  expect(panels.geometry.geometries.map(one => [one.kind, one.levels, one.geometry!.indices.length < 2400])).toEqual(Array(3).fill(['instances', undefined, true]));
  expect(row({ detail: 'mass', count: 3 }).glass.geometries.map(one => (one.geometry as unknown as { grid: number[] }).grid[0])).toEqual([3.4, 3.4, 3.4]);
  // Each building is a `building` of one of the kinds, as wide as its lot less the gap.
  const node = buildingNodeTypes().find(one => one.type === 'c3d::building')!;
  const alone = node.evaluate!({ path: '/geo/row', props: { kind: 'edwardian', seed: 1 * 131 + 1, width: 8, depth: 14, detail: 'panels', surfaces: 'mesh', instances: 'off', fronts: 'facing' }, inputs: {} } as never) as unknown as { geometry: Mesh };
  expect(panels.geometry.geometries.some(one => one.geometry!.positions.length === alone.geometry.positions.length && one.geometry!.positions.every((v, i) => v === alone.geometry.positions[i]))).toBe(true);
  // What is set for the row is set for every building of it.
  const low = row({ detail: 'mass', kinds: ['edwardian'], floors: 2, count: 4 }), high = row({ detail: 'mass', kinds: ['edwardian'], floors: 3, count: 4 });
  const top = (built: ReturnType<typeof row>) => measureGeometry(built.geometry).box[4];
  expect(top(high)).toBeGreaterThan(top(low) + 2);

  // Lots as points: the middle of each lot, the way its front looks, and its width and depth.
  const lots = [{ position: [0, 0.15, 0], side: [1, 0, 0], lot: [8, 20] }, { position: [0, 0.15, 30], side: [0, 0, -1], lot: [10, 20] }, [50, 0, 0]];
  const turned = row({ detail: 'mass', setback: 4, variety: 1 }, { points: lots }).geometry.geometries;
  const each = turned.flatMap(one => places(one).map(place => ({ place, box: measureGeometry(one.geometry).box })));
  expect(each).toHaveLength(3);
  const east = each.find(one => one.place[13] === 0.15 && one.place[14] === 0)!, north = each.find(one => one.place[14] > 20)!, plain = each.find(one => one.place[13] === 0)!;
  // Facing +x: its +z is turned to +x, its front wall 4 back from the lot's front at x = 10, and 14 deep.
  expect(east.place.slice(8, 11)).toEqual([1, 0, 0]);
  expect(east.place[12]).toBeCloseTo(10 - 4 - 14 / 2, 6);
  expect(east.box[3] - east.box[0]).toBeCloseTo(8 - rowDefaults.gap, 6);
  // Facing -z, on a lot 10 wide.
  expect(north.place.slice(8, 11)).toEqual([0, 0, -1]);
  expect(north.place[14]).toBeCloseTo(30 - 10 + 4 + 14 / 2, 6);
  expect(north.box[3] - north.box[0]).toBeCloseTo(10 - rowDefaults.gap, 6);
  // A bare place is the middle of a lot as deep as the building and its setback, looking toward +z.
  expect(plain.place.slice(8, 11)).toEqual([0, 0, 1]);
  expect(plain.place[14]).toBeCloseTo((14 + 4) / 2 - 4 - 14 / 2, 6);
  // A lot too shallow for the depth asked leaves a shallower building.
  const shallow = row({ detail: 'mass', setback: 2, variety: 1 }, [{ position: [0, 0, 0], lot: [8, 9] }]).geometry.geometries[0];
  // 9 deep with 2 for the steps leaves 7: its middle is 4.5 - 2 - 3.5 from the middle of the lot.
  expect(shallow.matrices[14]).toBeCloseTo(-1, 6);
});

test('in a scene, and what is wrong is said', () => {
  const scene = value(evaluateFrame(value(compileScene({
    path: '/s/s.c3d',
    text: 'add /geo/row buildingRow\nset points [[0,0,0],{"position":[20,0,0],"side":[1,0,0]}]\nset kinds ["victorian","queenanne"]\nadd geo\nname row\nconnect /geo/row/geometry /obj/row/geometry\nadd geo\nname glass\nconnect /geo/row/glass /obj/glass/geometry',
  }, { contexts: buildings() })), 0));
  expect(scene.objects.map(object => object.path)).toEqual(expect.arrayContaining(['/obj/row', '/obj/glass']));
  const node = buildingNodeTypes().find(one => one.type === 'c3d::buildingRow')!;
  expect(node.props!.filter(prop => prop.type === 'number' && prop.name !== 'floors').map(prop => prop.name)).toEqual(Object.keys(rowDefaults));
  expect(Object.keys(rowNotes)).toEqual(Object.keys(rowDefaults));
  expect(rowMost).toBeGreaterThanOrEqual(32);
  expect(refused('add /geo/row buildingRow\nset kinds ["castle"]')).toMatch(/^\/geo\/row: kinds must be a list of kinds of building: italianate, /);
  expect(refused('add /geo/row buildingRow\nset variety 0')).toBe('/geo/row: variety must be a whole number from 1 to 32');
  expect(refused('add /geo/row buildingRow\nset detail "auto"')).toBe('/geo/row: detail must be one of lod, full, panels, mass');
  expect(refused('add /geo/row buildingRow\nset near 500')).toBe('/geo/row: far must be more than near');
  expect(refused('add /geo/row buildingRow\nset points [[0,0]]')).toBe('/geo/row: points[0] must be a place: three numbers, or an object with a position');
  expect(refused('add /geo/row buildingRow\nset points [{"position":[0,0,0],"side":[0,1,0]}]')).toBe('/geo/row: points[0].side must be a direction along the ground');
});

test('the ground of each lot: paving and a driveway in front, a yard behind, a fence on each line, and where the garages are', () => {
  type Ground = { ground: { geometries: (Mesh & Partial<Placed> & { surface?: string })[] }; drives: { points: { position: number[]; side: number[]; width: number }[] } };
  const none = row({ count: 6, seed: 4 }) as unknown as Ground & ReturnType<typeof row>;
  expect([none.ground.geometries.length, none.drives.points.length]).toEqual([0, 0]);
  const lots = row({ count: 6, seed: 4, ground: 'lots', yard: 9 }) as unknown as Ground & ReturnType<typeof row>;
  // The houses are as they were: the ground is its own thing.
  expect(lots.geometry.geometries.map(one => one.matrices.filter((_, i) => i % 16 !== 14))).toEqual(none.geometry.geometries.map(one => one.matrices.filter((_, i) => i % 16 !== 14)));
  const flat = lots.ground.geometries.filter(one => !one.matrices), fences = lots.ground.geometries.filter(one => one.matrices);
  // Paving, and grass marked as grass.
  expect(flat.map(one => one.surface).sort()).toEqual(['grass', undefined]);
  // A fence along the back of every lot and one on every line between two yards, and at each end: none twice.
  const runs = fences.flatMap(one => places(one as Placed));
  const along = (m: number[]): number => Math.abs(m[0]) / Math.hypot(m[0], m[2]);
  expect(runs.filter(m => along(m) > 0.99)).toHaveLength(6);
  const sides = runs.filter(m => along(m) < 0.01).map(m => +m[12].toFixed(2)).sort((a, b) => a - b);
  expect(sides).toEqual([-24, -16, -8, 0, 8, 16, 24]);
  expect(new Set(fences.map(one => one.levels![0].geometry!.positions.length)).size).toBeGreaterThan(1);
  // A fence is made in one of a few lengths and drawn as long and as high as it is, in its own wood: so a street's
  // fences are a few things to draw. Six back fences of one length are one of them, and no fence is drawn more than
  // a sixteenth longer or shorter than it was made.
  const backs = fences.filter(one => places(one as Placed).some(m => along(m) > 0.99));
  expect(backs).toHaveLength(1);
  for (const one of fences) {
    const made = Math.max(...one.levels![0].geometry!.positions.filter((_, i) => i % 3 === 0)), tints = (one as unknown as { tints: number[] }).tints;
    expect(tints).toHaveLength(one.matrices!.length / 16 * 3);
    expect(tints.every(part => part > 0 && part < 1)).toBe(true);
    for (const m of places(one as Placed)) {
      const long = Math.hypot(m[0], m[2]);
      expect(Math.abs(long - 1)).toBeLessThan(0.065);
      expect([1.5, 1.65, 1.8, 1.95]).toContain(+(m[5] * 1.8).toFixed(2));
      expect(made * long).toBeGreaterThan(0.59);
    }
  }
  expect(new Set(backs[0].matrices!.filter((_, i) => i % 16 === 5).map(high => high.toFixed(3))).size).toBeGreaterThan(1);
  // A driveway for each garage, at the front of its lot and looking the way the lot does.
  expect(lots.drives.points.length).toBeGreaterThan(1);
  for (const drive of lots.drives.points) {
    expect([+drive.position[2].toFixed(3), drive.side]).toEqual([0, [0, 0, 1]]);
    expect(drive.width).toBeGreaterThan(2.4);
  }
  // Where the street climbs across a lot, its paving meets the sidewalk at the lot's line and is level at the wall.
  const point = (slope: number) => ({ points: [{ position: [0, 0, 0], side: [0, 0, 1], lot: [8, 22], slope }] });
  const heights = (slope: number) => {
    const { positions } = (row({ seed: 4, ground: 'lots', detail: 'full' }, point(slope)) as unknown as Ground).ground.geometries.find(one => !one.matrices && !one.surface)!;
    const front = Array.from({ length: positions.length / 3 }, (_, i) => positions.slice(i * 3, i * 3 + 3)).filter(([, y, z]) => Math.abs(z - 11) < 1e-6 && y > -1).map(([, y]) => y);
    return [Math.min(...front), Math.max(...front)].map(y => +y.toFixed(1));
  };
  expect(heights(0)).toEqual([0, 0]);
  expect(heights(0.1)).toEqual([-0.4, 0.4]);
  expect(refused('add /geo/r buildingRow\nset points [{"position": [0, 0, 0], "slope": 3}]\n')).toContain('slope must be how much the street rises');
});

test('where the host makes geometry when it is wanted, a row gives each building in full as a description of it', () => {
  const props = { count: 5, variety: 2, seed: 4 };
  const whole = row(props) as unknown as { geometry: { geometries: { matrices: number[]; levels: { distance: number; geometry: { positions: number[] } | null }[] }[] }; glass: typeof whole.geometry };
  const lazy = withDeferredGeometry(true, () => row(props)) as unknown as typeof whole;
  for (const which of ['geometry', 'glass'] as const) {
    expect(lazy[which].geometries.length).toBe(whole[which].geometries.length);
    lazy[which].geometries.forEach((one, i) => {
      const full = one.levels[0].geometry as unknown as { kind: string; key: string } | null, same = whole[which].geometries[i];
      expect(one.matrices).toEqual(same.matrices);
      // The panels and the box are there as they were; the building in full is made when its key is asked for, the
      // same building, and so are the two plainer forms of it, each under a key of its own.
      expect(one.levels.slice(3)).toEqual(same.levels.slice(3));
      for (const k of [1, 2]) {
        const plainer = one.levels[k].geometry as unknown as { kind: string; key: string } | null;
        if (same.levels[k].geometry === null) { expect(plainer).toBeNull(); continue; }
        expect(isDeferredGeometry(plainer)).toBe(true);
        if (which === 'geometry') expect(plainer!.key).toBe(`${full!.key} plainer ${[0.15, 0.35][k - 1]}`);
        else expect(plainer!.key).toBe(full!.key);
        expect((resolveDeferredGeometry(plainer!.key) as { positions: number[] }).positions).toEqual(same.levels[k].geometry!.positions);
      }
      if (same.levels[0].geometry === null) return void expect(full).toBeNull();
      expect(isDeferredGeometry(full)).toBe(true);
      expect((resolveDeferredGeometry(full!.key) as { positions: number[] }).positions).toEqual(same.levels[0].geometry.positions);
    });
  }
  // Two rows with the same building in them name it by the same key: it is one geometry wherever it stands.
  const again = withDeferredGeometry(true, () => evaluateRow({ path: '/geo/other', props: props as never, inputs: {} })) as unknown as typeof whole;
  expect(again.geometry.geometries.map(one => (one.levels[0].geometry as unknown as { key: string }).key)).toEqual(lazy.geometry.geometries.map(one => (one.levels[0].geometry as unknown as { key: string }).key));
});

test('a building made when it is wanted is marked as the row is: its glass is glass, and fine where the row is', () => {
  const scene = compileScene({ path: 'row.c3d', text: 'add /geo/row buildingRow\nset count 3\nset variety 2\nset realism fine\nset lights 0.5' }, { contexts: withRealism(buildings()) });
  if ('diagnostics' in scene) throw new Error(JSON.stringify(scene.diagnostics));
  const outputs = (options?: { deferGeometry: boolean }) => {
    const frame = evaluateFrame(scene.value, 0, options);
    if ('diagnostics' in frame) throw new Error(JSON.stringify(frame.diagnostics));
    return frame.value.contexts.geo[0].outputs as unknown as Record<'geometry' | 'glass', { geometries: { levels: { geometry: Record<string, unknown> }[] }[] }>;
  };
  const whole = outputs(), lazy = outputs({ deferGeometry: true });
  for (const which of ['geometry', 'glass'] as const) {
    const given = lazy[which].geometries[0].levels[0].geometry, same = whole[which].geometries[0].levels[0].geometry;
    expect(isDeferredGeometry(given)).toBe(true);
    const made = resolveDeferredGeometry((given as unknown as { key: string }).key) as Record<string, unknown>;
    expect([made.detail, made.surface, made.lights]).toEqual([same.detail, same.surface, same.lights]);
    expect(made.positions).toEqual(same.positions);
  }
  expect(whole.glass.geometries[0].levels[0].geometry).toMatchObject({ detail: 'fine', surface: 'glass', lights: 0.5 });
});

it('draws a house in the tone its lot gives, and makes no other house for it', () => {
  type Toned = { matrices: number[]; tints?: number[] };
  const at = (x: number, more: object = {}) => ({ position: [x, 0, 0], side: [0, 0, 1], lot: [8, 30], ...more });
  const plain = row({ kinds: ['victorian'], run: 4, histories: 1, detail: 'mass' }, { points: [at(0), at(8), at(16)] });
  const toned = row({ kinds: ['victorian'], run: 4, histories: 1, detail: 'mass' }, { points: [at(0), at(8, { tint: [1.1, 1, 0.9] }), at(16)] });
  const plainOnes = plain.geometry.geometries as unknown as Toned[], tonedOnes = toned.geometry.geometries as unknown as Toned[];
  expect(plainOnes.every(one => one.tints === undefined)).toBe(true);
  expect(tonedOnes.map(one => one.matrices)).toEqual(plainOnes.map(one => one.matrices));
  const all = tonedOnes.flatMap(one => one.tints ?? []);
  for (const one of tonedOnes) if (one.tints) expect(one.tints).toHaveLength(one.matrices.length / 16 * 3);
  expect(all.filter(part => part !== 1).sort()).toEqual([0.9, 1.1]);
  expect((toned.glass.geometries as unknown as Toned[]).every(one => one.tints === undefined)).toBe(true);
  expect(() => row({}, { points: [at(0, { tint: [3, 1, 1] })] })).toThrow();
});

test('from furthest off a house has the windows it has near, brought out onto its plain shape', () => {
  const lod = row({ detail: 'lod', kinds: ['edwardian'], variety: 1, count: 2, run: 1, histories: 1 });
  const levels = (lod.glass.geometries[0] as unknown as { levels: { geometry: Mesh & { normals: number[]; proud?: number; grid?: number[] } }[] }).levels;
  const panels = levels[levels.length - 2].geometry, far = levels[levels.length - 1].geometry;
  // The same panes, and no rows of windows drawn where the house has none.
  expect(far.grid).toBeUndefined();
  expect(far.indices).toEqual(panels.indices);
  // Each stands out from where it is by one distance, which the glass says, so a renderer knows where its window is.
  expect(far.proud).toBeGreaterThan(0.05);
  expect(far.proud).toBeLessThan(2.6);
  expect(far.positions.every((at, i) => Math.abs(at - (panels.positions[i] + panels.normals[i] * far.proud!)) < 1e-9)).toBe(true);
  // A flat pane is its whole window, frame and all, and says how much of that is glass: so both give the light the
  // windows give near. Glass with its frames about it says nothing.
  expect([levels[0], levels[1], levels[2]].every(level => (level.geometry as unknown as { shows?: number } | null)?.shows === undefined)).toBe(true);
  expect([(panels as unknown as { shows: number }).shows, (far as unknown as { shows: number }).shows]).toEqual([0.78, 0.78]);
});

test('some houses leave a light on over the door, and a few over the garage: the same ones each time', () => {
  const lit = (props: Record<string, unknown>) => row({ count: 40, seed: 3, ...props }) as unknown as { fittings: { points: { position: number[]; color: number[]; kind: string; aim: number[]; intensity: number; range: number; dusk: number }[] }; lantern: { geometries: { matrices: number[]; geometry: { dusk: boolean; indices: number[] } }[] } };
  const some = lit({}), again = lit({}), none = lit({ porchLights: 0 }), all = lit({ porchLights: 1 });
  expect(some.fittings).toEqual(again.fittings);
  expect(none.fittings.points).toHaveLength(0);
  expect(none.lantern.geometries).toHaveLength(0);
  // About half the houses, as it comes; every house with a front door when all are asked for, and some garages besides.
  expect(some.fittings.points.length).toBeGreaterThan(10);
  expect(some.fittings.points.length).toBeLessThan(30);
  expect(all.fittings.points.length).toBeGreaterThanOrEqual(40);
  // Each is a lantern drawn where its light is, that glows from dusk, and a light thrown down that comes on then.
  expect(some.lantern.geometries.reduce((sum, one) => sum + one.matrices.length / 16, 0)).toBe(some.fittings.points.length);
  expect(some.lantern.geometries.every(one => one.geometry.dusk && one.geometry.indices.length > 0)).toBe(true);
  for (const light of some.fittings.points) {
    expect(light.kind).toBe('spot');
    expect(light.aim[1]).toBe(-1);
    expect(light.dusk).toBe(1);
    expect(light.intensity).toBeGreaterThan(0.3);
    expect(light.intensity).toBeLessThan(1.4);
    // Over a door: above head height, and it says how high it hangs by how far it reaches.
    expect(light.position[1]).toBeGreaterThan(2);
    expect(light.range).toBeCloseTo(Math.max(2.4, light.position[1]) * 6.4, 0);
  }
  // No two quite as strong, and not all one colour.
  expect(new Set(some.fittings.points.map(light => light.intensity)).size).toBeGreaterThan(8);
  expect(new Set(some.fittings.points.map(light => light.color.join())).size).toBeGreaterThan(1);
});
