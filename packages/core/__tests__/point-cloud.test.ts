import { compileScene, DIPPED_CUT, evaluateFrame, fromStorageGraph, LAMP_APART, lampChance, LAMPS_ON, LAMPS_WARM, lampsOn, lampVaried, type Result, toStorageGraph } from '../dist/index.js';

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

test('a spot may say the pattern of its light: a dipped beam, and no other', () => {
  const lamps = (place: string) => evaluateFrame(compile('add /geo/lamp attributeSet', 'set points [' + place + ']', 'set attributes []',
    'add light', 'name lamps', 'light point', 'connect /geo/lamp/points /obj/lamps/points'), 0);
  const [beam, plain, bulb] = value(lamps('{"position":[0,0.7,0],"kind":"spot","aim":[1,-0.3,0],"cone":48,"pattern":"dipped"},{"position":[0,0.7,0],"kind":"spot","aim":[1,-0.3,0],"cone":48},{"position":[0,0.7,0],"kind":"point","pattern":"dipped"}')).lights[0].lightInstances;
  expect(beam.pattern).toBe('dipped');
  // One that says none has none, and a light that shines every way has no cone to lay one across.
  expect(plain.pattern).toBeUndefined();
  expect(bulb.pattern).toBeUndefined();
  expect(JSON.stringify(lamps('{"position":[0,1,0],"kind":"spot","pattern":"high"}'))).toContain('pattern must be dipped');
  // A light may say how far the eye gets used to it: a tail lamp says 0, being there to be seen. Left out, nothing is said.
  const [marker, half] = value(lamps('{"position":[0,0.7,0],"kind":"spot","aim":[-1,0,0],"eye":0},{"position":[0,5,0],"eye":0.5}')).lights[0].lightInstances!;
  expect([marker.eye, half.eye, beam.eye, bulb.eye]).toEqual([0, 0.5, undefined, undefined]);
  expect(JSON.stringify(lamps('{"position":[0,1,0],"eye":2}'))).toContain('eye');
  // The level line of the pattern is three tenths of the way up the cone.
  expect(DIPPED_CUT).toBe(0.3);
});

test('a lamp may say how far it is unlike its fellows, and how much of its light the ground gives back', () => {
  const lamps = (...places: string[]) => evaluateFrame(compile('add /geo/lamp attributeSet', 'set points [' + places.join(',') + ']', 'set attributes []',
    'add light', 'name lamps', 'light point', 'light intensity 10', 'connect /geo/lamp/points /obj/lamps/points'), 0);
  const along = [0, 30, 60, 90, 120, 150, 180, 210].map(x => '{"position":[' + x + ',5,7],"color":[1,0.9,0.7],"vary":0.1}');
  const varied = value(lamps(...along)).lights[0].lightInstances!, plain = value(lamps('{"position":[0,5,7],"color":[1,0.9,0.7]}', '{"position":[30,5,7],"color":[1,0.9,0.7]}')).lights[0].lightInstances!;
  // One that says nothing is the light's own, as it was.
  expect(plain.map(lamp => [lamp.intensity, lamp.color])).toEqual([[10, [1, 0.9, 0.7]], [10, [1, 0.9, 0.7]]]);
  // Down a street the lamps differ: no brighter or duller than a twentieth at `vary` 0.1, and not all alike.
  const strengths = varied.map(lamp => lamp.intensity);
  for (const strength of strengths) expect(Math.abs(strength - 10)).toBeLessThanOrEqual(0.5 + 1e-9);
  expect(Math.max(...strengths) - Math.min(...strengths)).toBeGreaterThan(0.2);
  // And in warmth: red and blue go opposite ways, green stays.
  for (const lamp of varied) {
    expect(lamp.color[1]).toBeCloseTo(0.9, 9);
    expect(Math.sign(lamp.color[0] - 1 + 1e-12) * Math.sign(lamp.color[2] - 0.7)).toBeLessThanOrEqual(0);
    expect(lamp.color[0]).toBeLessThanOrEqual(1);
    expect(Math.abs(lamp.color[2] - 0.7)).toBeLessThanOrEqual(0.7 * 0.025 + 1e-9);
  }
  expect(new Set(varied.map(lamp => lamp.color[2].toFixed(4))).size).toBeGreaterThan(3);
  // The same place is the same lamp every time, and both lights of one lantern are varied alike.
  const [pool, spill] = value(lamps('{"position":[60,5,7],"color":[1,0.9,0.7],"vary":0.1,"kind":"spot","aim":[0,-1,0]}', '{"position":[60,5,7],"color":[1,0.9,0.7],"vary":0.1}')).lights[0].lightInstances!;
  expect([pool.intensity, pool.color]).toEqual([varied[2].intensity, varied[2].color]);
  expect([spill.intensity, spill.color]).toEqual([varied[2].intensity, varied[2].color]);
  // `lampVaried` is that: at 1, from half to one and a half times as bright.
  for (const x of [0, 13, 57, 300]) {
    const [bright, tint] = lampVaried(x, 7, 1);
    expect(bright).toBeGreaterThanOrEqual(0.5);
    expect(bright).toBeLessThanOrEqual(1.5);
    expect(tint[1]).toBe(1);
    expect(lampVaried(x, 7, 0)).toEqual([1, [1, 1, 1]]);
  }
  // What the ground gives back is passed on as it is said, and nothing where it is not or is none.
  const [gives, none, unsaid] = value(lamps('{"position":[0,5,0],"bounce":0.25}', '{"position":[9,5,0],"bounce":0}', '{"position":[18,5,0]}')).lights[0].lightInstances!;
  expect([gives.bounce, none.bounce, unsaid.bounce]).toEqual([0.25, undefined, undefined]);
  expect(JSON.stringify(lamps('{"position":[0,1,0],"bounce":2}'))).toContain('bounce');
  expect(JSON.stringify(lamps('{"position":[0,1,0],"vary":-1}'))).toContain('vary');
});

test('a spot may say how wide its lantern is: its shadows are soft by that', () => {
  const lamps = (...places: string[]) => evaluateFrame(compile('add /geo/lamp attributeSet', 'set points [' + places.join(',') + ']', 'set attributes []',
    'add light', 'name lamps', 'light point', 'connect /geo/lamp/points /obj/lamps/points'), 0);
  const [pool, pin, none, spill] = value(lamps('{"position":[0,5,0],"kind":"spot","aim":[0,-1,0],"wide":0.35}', '{"position":[9,5,0],"kind":"spot","aim":[0,-1,0]}',
    '{"position":[18,5,0],"kind":"spot","aim":[0,-1,0],"wide":0}', '{"position":[27,5,0],"wide":0.35}')).lights[0].lightInstances!;
  // A lantern that is a pinpoint says nothing, and a light that shines every way has no one shadow map to soften.
  expect([pool.wide, pin.wide, none.wide, spill.wide]).toEqual([0.35, undefined, undefined, undefined]);
  expect(JSON.stringify(lamps('{"position":[0,1,0],"kind":"spot","wide":-1}'))).toContain('wide');
  expect(JSON.stringify(lamps('{"position":[0,1,0],"kind":"spot","wide":11}'))).toContain('wide');
});

test('a place that says dusk is a lamp that comes on at dusk and goes off at dawn, by the scene\'s clock', () => {
  // How far on, by where the sun stands: off with the sun up and for the first minutes after it sets, on by the
  // time the sky is deep blue, and smooth between.
  expect(LAMPS_ON).toEqual([-1, -5.5]);
  expect(LAMPS_WARM).toBe(2.5);
  for (const chance of [0, 0.3, 0.5, 1]) expect([lampsOn(40, chance), lampsOn(0, chance), lampsOn(LAMPS_ON[0], chance), lampsOn(LAMPS_ON[1], chance), lampsOn(-30, chance)]).toEqual([0, 0, 0, 1, 1]);
  expect(lampsOn(-1.5)).toBeLessThan(lampsOn(-2.5));
  // A lamp warms up: it takes the sun two degrees and a half (a quarter of an hour) from its first light to its full light.
  expect(lampsOn(LAMPS_ON[0] - LAMPS_WARM, 0)).toBe(1);
  expect(lampsOn(LAMPS_ON[0] - LAMPS_WARM / 2, 0)).toBeCloseTo(0.5, 9);
  expect(lampsOn(LAMPS_ON[0] - LAMPS_WARM / 4, 0)).toBeGreaterThan(0);
  expect(lampsOn(LAMPS_ON[0] - LAMPS_WARM / 4, 0)).toBeLessThan(0.2);
  // And they do not all begin together: the first is well on as the last begins, and the last is lit by the end.
  expect(lampsOn(LAMPS_ON[1] + LAMPS_WARM, 1)).toBe(0);
  expect(lampsOn(LAMPS_ON[1] + LAMPS_WARM, 0)).toBeGreaterThan(0.8);
  expect(LAMPS_ON[0] - LAMPS_ON[1]).toBeGreaterThan(LAMPS_WARM + 1);
  expect(lampsOn(-2, 0.5)).toBe(lampsOn(-2));
  for (let chance = 0; chance < 1; chance += 0.125) expect(lampsOn(-2, chance)).toBeGreaterThanOrEqual(lampsOn(-2, chance + 0.125));
  // Which a lamp is goes by where it stands: the same for the same place, nearly the same a step away (the two
  // lanterns of a post, a lantern and its light), and unlike from one post to the next.
  expect(lampChance(31.4, -7.7)).toBe(lampChance(31.4, -7.7));
  let near = 0, apart = 0, least = 1, most = 0;
  for (let i = 0; i < 300; i++) {
    const x = i * 27.3 - 3000, z = i * 41.9 - 5000, here = lampChance(x, z);
    expect(here).toBeGreaterThanOrEqual(0);
    expect(here).toBeLessThanOrEqual(1);
    near = Math.max(near, Math.abs(lampChance(x + 0.6, z + 0.3) - here)); apart += Math.abs(lampChance(x + 28, z) - here) / 300;
    least = Math.min(least, here); most = Math.max(most, here);
  }
  expect(near).toBeLessThan(0.12);
  expect(apart).toBeGreaterThan(0.2);
  expect(least).toBeLessThan(0.15);
  expect(most).toBeGreaterThan(0.85);
  expect(LAMP_APART).toBeGreaterThan(4);
  // Places under one light: a street lamp (dusk), a headlight (which says nothing), a lamp half on a switch, and
  // two more street lamps, the first of their street to come on and the last.
  expect([lampChance(60, 0), lampChance(0, 0), lampChance(0, 36)]).toEqual([0.5, 0, 1]);
  const at = (when: string) => {
    const scene = compile('world origin 37.7749 -122.4194 10', 'world timezone America/Los_Angeles', `world datetime 2026-06-15T${when}-07:00`,
      'add light', 'name lamps', 'light point', 'light intensity 4',
      'add /geo/cloud attributeSet', 'set points [{"position":[60,5,0],"dusk":1},{"position":[3,1,0]},{"position":[6,5,0],"dusk":0.5,"intensity":10},{"position":[0,5,0],"dusk":1},{"position":[0,5,36],"dusk":1},{"position":[0,1,36],"dusk":1,"chance":0},{"position":[0,1,0],"dusk":1,"chance":1}]', 'set attributes []',
      'connect /geo/cloud/points /obj/lamps/points');
    const frame = value(evaluateFrame(scene, 0));
    return { sun: frame.world!.sun!.elevation, lit: frame.lights[0].lightInstances!.map(light => light.intensity) };
  };
  const noon = at('13:00:00'), golden = at('19:55:00'), dusk = at('20:46:00'), night = at('23:30:00');
  expect(noon.lit).toEqual([0, 4, 5, 0, 0, 0, 0]);
  // Golden hour: the sun is still up and no street lamp is lit.
  expect(golden.sun).toBeGreaterThan(2);
  expect(golden.lit).toEqual([0, 4, 5, 0, 0, 0, 0]);
  // A quarter of an hour after sunset they are coming on.
  expect(dusk.sun).toBeLessThan(LAMPS_ON[0]);
  expect(dusk.sun).toBeGreaterThan(LAMPS_ON[1]);
  expect(dusk.lit[0]).toBeCloseTo(4 * lampsOn(dusk.sun), 9);
  // Each at its own moment: the first of the street is further on than the middle one, and the last further off.
  expect(dusk.lit[3]).toBeGreaterThan(dusk.lit[0]);
  expect(dusk.lit[4]).toBeLessThan(dusk.lit[0]);
  expect(dusk.lit[3]).toBeCloseTo(4 * lampsOn(dusk.sun, 0), 9);
  expect(dusk.lit[4]).toBeCloseTo(4 * lampsOn(dusk.sun, 1), 9);
  expect(dusk.lit[0]).toBeGreaterThan(0);
  expect(dusk.lit[0]).toBeLessThan(4);
  expect(dusk.lit[1]).toBe(4);
  // A lamp that says its own `chance` goes by that and not by where it stands: the lamps of a car, which come on
  // together and stay as they are wherever it drives. One that says 0 where the street's last lamp stands is on
  // with the first, and one that says 1 where the first stands is on with the last.
  expect(dusk.lit[5]).toBeCloseTo(dusk.lit[3], 9);
  expect(dusk.lit[6]).toBeCloseTo(dusk.lit[4], 9);
  expect(night.lit).toEqual([4, 4, 10, 4, 4, 4, 4]);
  // With no clock a lamp is on, as it is written.
  const plain = compile('add light', 'name lamps', 'light point', 'light intensity 4',
    'add /geo/cloud attributeSet', 'set points [{"position":[0,5,0],"dusk":1}]', 'set attributes []', 'connect /geo/cloud/points /obj/lamps/points');
  expect(value(evaluateFrame(plain, 0)).lights[0].lightInstances!.map(light => light.intensity)).toEqual([4]);
  // And `dusk` is from 0 to 1.
  const bad = compile('add light', 'name lamps', 'light point',
    'add /geo/cloud attributeSet', 'set points [{"position":[0,5,0],"dusk":2}]', 'set attributes []', 'connect /geo/cloud/points /obj/lamps/points');
  expect(JSON.stringify(evaluateFrame(bad, 0))).toContain('dusk must be from 0 to 1');
});

test('a copy with `where` is of the points that say what it asks, and of no others', () => {
  // Four places: two say phase 0 on themselves, one says phase 1 in its attributes, and one says nothing.
  const places = 'set points [{"position":[0,0,0],"phase":0},{"position":[10,0,0],"attributes":{"phase":1,"street":"north"}},{"position":[20,0,0],"phase":0,"street":"north"},{"position":[30,0,0]}]';
  const copied = (...where: string[]) => {
    const scene = compile('add /geo/lamp attributeSet', 'set points [{"position":[0,4,0],"intensity":2}]', 'set attributes []',
      'add /geo/row copy', places, 'set orient none', ...where, 'connect /geo/lamp/points /geo/row/geometry',
      'add light', 'name lamps', 'light point', 'connect /geo/row/points /obj/lamps/points');
    return value(evaluateFrame(scene, 0)).lights[0].lightInstances.map(light => light.position[0]);
  };
  expect(copied()).toEqual([0, 10, 20, 30]);
  expect(copied('set where {"phase": 0}')).toEqual([0, 20]);
  expect(copied('set where {"phase": 1}')).toEqual([10]);
  expect(copied('set where {"street": "north"}')).toEqual([10, 20]);
  expect(copied('set where {"phase": 0, "street": "north"}')).toEqual([20]);
  expect(copied('set where {"phase": 2}')).toEqual([]);
  expect(copied('set where {}')).toEqual([0, 10, 20, 30]);
  // A shape is copied to the same share.
  const shapes = (where: string) => {
    const scene = compile('add /geo/box box', 'add /geo/row copy', places, 'set orient none', where, 'connect /geo/box/geometry /geo/row/geometry', 'add geo', 'name row', 'connect /geo/row/geometry /obj/row/geometry');
    return (value(evaluateFrame(scene, 0)).contexts.geo.find(entry => entry.path === '/geo/row')!.outputs.geometry as unknown as { geometries: unknown[] }).geometries.length;
  };
  expect(shapes('set where {"phase": 0}')).toBe(2);
  expect(shapes('set where {"street": "north"}')).toBe(2);
  // What it asks must be a number or a word for each field.
  const bad = evaluateFrame(compile('add /geo/box box', 'add /geo/row copy', places, 'set where {"phase": [0]}', 'connect /geo/box/geometry /geo/row/geometry', 'add geo', 'name row', 'connect /geo/row/geometry /obj/row/geometry'), 0);
  expect(JSON.stringify(bad)).toContain('where must be an object of point field: the number or word it must be');
});
