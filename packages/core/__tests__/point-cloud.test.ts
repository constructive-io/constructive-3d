import { compileScene, evaluateFrame, fromStorageGraph, type Result, toStorageGraph } from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

const compile = (...lines: string[]) => value(compileScene({ path: 'points.c3d', text: lines.join('\n') }));

test('instances a point light in object space with point overrides and round-trips the wire', () => {
  const scene = compile('add null', 'name rig', 'position 1 2 3',
    'add light', 'name lamp', 'position 4 0 0', 'scale 2 2 2', 'parent lamp rig',
    'light point', 'light intensity 6', 'light range 8', 'light shadow on', 'light softness 0.2',
    'add /geo/cloud attributeSet',
    'set points [[0,0,0],{"position":[1,2,3],"color":[1,0,0],"attributes":{"color":[0,1,0],"intensity":0}}]',
    'set attributes []', 'connect /geo/cloud/points /obj/lamp/points');
  const snapshot = value(evaluateFrame(scene, 0));
  const lights = snapshot.lights[0].lightInstances;
  expect(lights).toEqual([
    expect.objectContaining({ position: [5, 2, 3], enabled: true, intensity: 6, range: 8,
      shadow: { enabled: true, softness: 0.2 } }),
    expect.objectContaining({ position: [7, 6, 9], color: [1, 0, 0], intensity: 0 }),
  ]);
  expect(Object.isFrozen(lights[1])).toBe(true);
  expect(value(evaluateFrame(value(fromStorageGraph(toStorageGraph(scene))), 0))).toEqual(snapshot);
});

test('stands a spot at every point, aimed as its template is and not turned by that aim', () => {
  // Aimed straight down, and stood in a rig that is moved: each copy is over its own place, the rig's move
  // and the light's own added, and every one looks down.
  const scene = compile('add null', 'name rig', 'position 0 10 0',
    'add light', 'name lamp', 'position 1 0 0', 'parent lamp rig',
    'light spot 0 -1 0', 'light cone 80', 'light penumbra 1', 'light intensity 22',
    'add /geo/cloud attributeSet', 'set points [[0,3,0],[5,3,2]]', 'set attributes []',
    'connect /geo/cloud/points /obj/lamp/points');
  const lights = value(evaluateFrame(scene, 0)).lights[0].lightInstances;
  expect(lights).toHaveLength(2);
  for (const [index, place] of [[1, 13, 0], [6, 13, 2]].entries()) {
    expect(lights[index]).toMatchObject({ kind: 'spot', intensity: 22, coneAngle: 80, penumbra: 1 });
    lights[index].position.forEach((part: number, axis: number) => expect(part).toBeCloseTo(place[axis], 9));
    [0, -1, 0].forEach((part, axis) => expect(lights[index].direction[axis]).toBeCloseTo(part, 9));
  }
});

test('inherits the template color governed by an explicit range', () => {
  const scene = compile('add light', 'name lamp', 'light point',
    'expr /obj/lamp/diffr "2"', 'range /obj/lamp/diffr 0 3',
    'add /geo/cloud attributeSet', 'set points [[0,0,0],{"position":[1,0,0],"color":[0.5,1,0]}]',
    'set attributes []', 'connect /geo/cloud/points /obj/lamp/points');
  const [lamp] = value(evaluateFrame(scene, 0)).lights;
  expect(lamp.light.color[0]).toBe(2);
  expect(lamp.lightInstances.map(instance => instance.color)).toEqual([lamp.light.color, [0.5, 1, 0]]);
});

test.each([
  ['directional', '[]', 'only point and spot lights'],
  ['point', '[{"position":[0,0,0],"attributes":{"intensity":-1}}]', 'intensity must be finite and nonnegative'],
  ['point', '[{"position":[0,0,0],"color":[2,0,0]}]', 'color must be linear RGB'],
])('rejects invalid point instances for a %s template', (kind, points, message) => {
  const scene = compile('add light', 'name lamp', 'light ' + kind,
    'add /geo/cloud attributeSet', 'set points ' + points, 'set attributes []',
    'connect /geo/cloud/points /obj/lamp/points');
  expect(evaluateFrame(scene, 0)).toMatchObject({
    diagnostics: [expect.objectContaining({ code: 'invalid-light-points', message: expect.stringContaining(message) })],
  });
});

test('blends source colors by 3D distance and retains mesh topology', () => {
  const scene = compile('add /geo/mesh mesh', 'set positions [0,0,0,0,1,0,0,0,3]',
    'set indices [0,1,2]', 'add /geo/tint pointTint', 'set radius 2', 'set baseColor [0,0,1]',
    'set points [{"position":[0,0,0],"color":[1,0,0]},{"position":[0,-1,0],"attributes":{"color":[0,1,0]}}]',
    'connect /geo/mesh/geometry /geo/tint/geometry');
  const tint = value(evaluateFrame(scene, 0)).contexts.geo.find(node => node.path === '/geo/tint');
  expect(tint.outputs.geometry).toEqual({
    primitive: 'mesh', indices: [0, 1, 2], positions: [0, 0, 0, 0, 1, 0, 0, 0, 3],
    colors: [2 / 3, 1 / 3, 0, 0.5, 0, 0.5, 0, 0, 1],
  });
});

test('a place says what its own light is, and a copy turns its aim with it', () => {
  // A lamp's lights as places: a pool aimed down and out along +z, and a spill all round.
  const fitting = 'set points [{"position":[0,4,1],"kind":"spot","aim":[0,-1,1],"cone":70,"penumbra":0.5,"intensity":20,"range":25,"shadow":1},'
    + '{"position":[0,4,1],"kind":"point","intensity":3,"shadow":0}]';
  const scene = compile('add /geo/lamp attributeSet', fitting, 'set attributes []',
    // Two lamps: one as made, one stood at x 10 and turned a quarter turn, so its arm reaches toward +x.
    'add /geo/row copy', 'set points [{"position":[0,0,0]},{"position":[10,0,0],"tangent":[0,0,-1]}]', 'set orient horizontal',
    'connect /geo/lamp/points /geo/row/geometry',
    'add light', 'name lamps', 'light point', 'light intensity 1', 'light range 5', 'light shadow off',
    'connect /geo/row/points /obj/lamps/points');
  const lights = value(evaluateFrame(scene, 0)).lights[0].lightInstances;
  expect(lights.map(light => light.kind)).toEqual(['spot', 'point', 'spot', 'point']);
  // What the place says is used: its strength, cone, edge, reach, and whether it casts a shadow.
  expect(lights[0]).toEqual(expect.objectContaining({ intensity: 20, coneAngle: 70, penumbra: 0.5, range: 25 }));
  expect(lights[0].shadow.enabled).toBe(true);
  expect(lights[1].shadow.enabled).toBe(false);
  // And the light's own for what it does not say.
  expect(lights[1].range).toBe(5);
  // The first lamp's pool is aimed as it was made. The second's is turned with its lamp, and stands where its arm now reaches.
  const round = (v: readonly number[]) => v.map(n => Math.round(n * 1000) / 1000 + 0);
  expect(round(lights[0].direction)).toEqual(round([0, -Math.SQRT1_2, Math.SQRT1_2]));
  expect(Math.abs(lights[2].direction[1] + Math.SQRT1_2)).toBeLessThan(1e-6);
  expect(Math.abs(Math.abs(lights[2].direction[0]) - Math.SQRT1_2)).toBeLessThan(1e-6);
  expect(Math.abs(lights[2].direction[2])).toBeLessThan(1e-6);
  expect(Math.sign(lights[2].position[0] - 10)).toBe(Math.sign(lights[2].direction[0]));
  // A place that says what a light cannot be is refused.
  const bad = evaluateFrame(compile('add /geo/lamp attributeSet', 'set points [{"position":[0,4,1],"kind":"area"}]', 'set attributes []',
    'add light', 'name lamps', 'light point', 'connect /geo/lamp/points /obj/lamps/points'), 0);
  expect(JSON.stringify(bad)).toContain('kind must be point or spot');
});
