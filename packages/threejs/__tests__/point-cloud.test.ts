import { compileScene, DIPPED_CUT, evaluateFrame, type Result } from '@constructive-3d/core';
import { Mesh, MeshPhongMaterial, Object3D, PointLight, ShaderChunk, SpotLight, Vector3 } from 'three';

import { Constructive3DThreeScene, DIPPED_AROUND, DIPPED_ASIDE, DIPPED_NEAR, dippedBeam, dippedBeamShader, dippedToward, EYE_DARK, EYE_LIT, EYE_SKY, FIXTURE_CLEAR, isDipped, lampLightAt, lightShares, LIVE_LEAST, LIVE_LIGHTS, NEAR_LIGHTS, NEAR_SHADOWS, nearLights, POINT_SHADOW_MAP, SHADOW_EASE, skySeen } from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

test('updates actual point lights and vertex colors on subsequent frames', () => {
  const scene = value(compileScene({ path: 'points.c3d', text: [
    'add light', 'name emitters', 'light point',
    'add /geo/path resample', 'set loop true', 'set count 1',
    'set curve {"primitive":"curve","vertices":[[0,0,0],[2,0,0]]}', 'expr /geo/path/phase "$F / 4"',
    'add /geo/cloud attributeSet', 'set attributes [{"name":"color","value":[1,0,0]}]',
    'connect /geo/path/points /geo/cloud/points', 'connect /geo/cloud/points /obj/emitters/points',
    'add geo', 'name surface', 'add /geo/mesh mesh', 'set positions [0,0,0,2,0,0,0,0,2]',
    'set indices [0,1,2]', 'add /geo/tint pointTint', 'set baseColor [0,0,1]',
    'connect /geo/mesh/geometry /geo/tint/geometry', 'connect /geo/cloud/points /geo/tint/points',
    'connect /geo/tint/geometry /obj/surface/geometry',
  ].join('\n') }));
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 0)));
  const group = adapter.getObject('/obj/emitters');
  const lights = group.children as PointLight[];
  expect(lights).toHaveLength(1);
  const [light] = lights;
  expect(light).toBeInstanceOf(PointLight);
  expect(light.color.toArray()).toEqual([1, 0, 0]);
  expect(light.matrixWorld.elements.slice(12, 15)).toEqual([0, 0, 0]);
  const surface = () => adapter.getObject('/obj/surface').children[0] as Mesh;
  expect((surface().material as MeshPhongMaterial).vertexColors).toBe(true);
  expect(Array.from(surface().geometry.getAttribute('color').array)).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 1]);
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 1)));
  adapter.scene.updateMatrixWorld(true);
  expect(lights[0]).toBe(light);
  expect(light.matrixWorld.elements.slice(12, 15)).toEqual([1, 0, 0]);
  expect(Array.from(surface().geometry.getAttribute('color').array)).toEqual([0, 0, 1, 0, 0, 1, 0, 0, 1]);
  adapter.applyFrameSnapshot({ ...value(evaluateFrame(scene, 0)), objects: [] });
  expect(light.parent).toBeNull();
  adapter.dispose();
});

test('a spot stood at every point is a spot light there, looking the way its template does', () => {
  const lines = (kind: string) => ['add light', 'name lamps', kind, 'light intensity 22',
    'add /geo/cloud attributeSet', 'set points [[0,3,0],[5,3,2]]', 'set attributes []',
    'connect /geo/cloud/points /obj/lamps/points'].join('\n');
  const frame = (kind: string) => value(evaluateFrame(value(compileScene({ path: 'spots.c3d', text: lines(kind) })), 0));
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(frame('light spot 0 -1 0\nlight cone 80\nlight penumbra 1'));
  const lights = () => adapter.getObject('/obj/lamps').children as (PointLight | SpotLight)[];
  expect(lights()).toHaveLength(2);
  for (const [index, place] of [[0, 3, 0], [5, 3, 2]].entries()) {
    const light = lights()[index] as SpotLight;
    expect(light).toBeInstanceOf(SpotLight);
    expect(light.intensity).toBe(22);
    expect(light.angle).toBeCloseTo(80 * Math.PI / 180, 9);
    expect(light.penumbra).toBe(1);
    // Over its own place, and its target straight under it.
    const at = new Vector3().setFromMatrixPosition(light.matrixWorld), aim = new Vector3().setFromMatrixPosition(light.target.matrixWorld).sub(at);
    place.forEach((part, axis) => expect(at.getComponent(axis)).toBeCloseTo(part, 9));
    [0, -1, 0].forEach((part, axis) => expect(aim.getComponent(axis)).toBeCloseTo(part, 9));
  }
  // The same object made a point light again: the spots are done away with, not kept as they were.
  adapter.applyFrameSnapshot(frame('light point'));
  expect(lights()).toHaveLength(2);
  for (const light of lights()) expect(light).toBeInstanceOf(PointLight);
});

test('places that say their own light: a pool and a spill at one lantern are a spot and a point light, each as its place says', () => {
  const fitting = (order: string[]) => 'set points [' + order.map(kind => kind === 'spot'
    ? '{"position":[0,4,1],"kind":"spot","aim":[0,-1,0],"cone":80,"penumbra":1,"intensity":22,"range":30}'
    : '{"position":[0,4,1],"kind":"point","intensity":3,"range":30}').join(',') + ']';
  const frame = (order: string[]) => value(evaluateFrame(value(compileScene({ path: 'fitting.c3d', text: ['add light', 'name lamps', 'light point',
    'add /geo/lamp attributeSet', fitting(order), 'set attributes []', 'connect /geo/lamp/points /obj/lamps/points'].join('\n') })), 0));
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(frame(['spot', 'point']));
  const lights = () => adapter.getObject('/obj/lamps').children as (PointLight | SpotLight)[];
  expect(lights()).toHaveLength(2);
  const [pool, spill] = lights() as [SpotLight, PointLight];
  expect(pool).toBeInstanceOf(SpotLight);
  expect(pool.intensity).toBe(22);
  expect(pool.angle).toBeCloseTo(80 * Math.PI / 180, 9);
  expect(pool.distance).toBe(30);
  const at = new Vector3().setFromMatrixPosition(pool.matrixWorld), aim = new Vector3().setFromMatrixPosition(pool.target.matrixWorld).sub(at);
  [0, 4, 1].forEach((part, axis) => expect(at.getComponent(axis)).toBeCloseTo(part, 9));
  [0, -1, 0].forEach((part, axis) => expect(aim.getComponent(axis)).toBeCloseTo(part, 9));
  expect(spill).toBeInstanceOf(PointLight);
  expect(spill).not.toBeInstanceOf(SpotLight);
  expect(spill.intensity).toBe(3);
  // The places the other way round: each light is the kind its place now says.
  adapter.applyFrameSnapshot(frame(['point', 'spot']));
  expect(lights()).toHaveLength(2);
  expect(lights()[0]).not.toBeInstanceOf(SpotLight);
  expect(lights()[1]).toBeInstanceOf(SpotLight);
});

test('a dipped beam: nothing above its level line, strongest just under it, even on the road, soft at the sides, and gone before the edge of its cone', () => {
  const cone = 48, reach = Math.tan(cone * Math.PI / 180), level = Math.atan(DIPPED_CUT * reach) * 180 / Math.PI;
  // Toward a way `down` degrees below the level line and `across` degrees to the side.
  const toward = (down: number, across = 0): number => dippedBeam(Math.tan(across * Math.PI / 180) / reach, Math.tan((level - down) * Math.PI / 180) / reach, cone);
  // Its strongest is 4.5 degrees under the line, straight ahead: 1.
  expect(toward(4.5)).toBeCloseTo(1, 6);
  for (let down = 0; down <= 60; down += 0.5) for (const across of [0, 10, 25]) expect(toward(down, across)).toBeLessThanOrEqual(1 + 1e-9);
  // Above the line there is next to nothing: under a hundredth, all the way up the cone.
  for (let up = 0.5; up < 30; up += 0.5) expect(toward(-up)).toBeLessThan(0.01);
  // Under the strongest it falls as the cube of the sine, so a level road is lit evenly: lit by I sin^3(a) / h^2.
  const onRoad = (down: number): number => toward(down) * Math.sin(down * Math.PI / 180) ** 3;
  for (const down of [6, 9, 14, 22, 35]) expect(onRoad(down) / onRoad(4.5)).toBeCloseTo(1, 2);
  // Beyond where its strongest lands the road is darker by degrees.
  expect(onRoad(3)).toBeLessThan(onRoad(4.5));
  expect(onRoad(1.5)).toBeLessThan(onRoad(3));
  // It is the same to left and right, less to the sides, and wider near the car than far off.
  for (const down of [4.5, 15]) for (const across of [5, 15, 30]) { expect(toward(down, across)).toBeCloseTo(toward(down, -across), 12); expect(toward(down, across)).toBeLessThan(toward(down, across - 5)); }
  expect(toward(20, 20) / toward(20)).toBeGreaterThan(toward(4.5, 20) / toward(4.5));
  // To the sides it is gone by degrees, well inside the cone: full to DIPPED_ASIDE[0] degrees across and nothing by DIPPED_ASIDE[1].
  expect(DIPPED_ASIDE[1]).toBeLessThan(cone);
  expect(toward(15, DIPPED_ASIDE[1])).toBe(0);
  expect(toward(15, (DIPPED_ASIDE[0] + DIPPED_ASIDE[1]) / 2)).toBeGreaterThan(0);
  // And under the lamp: the road is lit evenly from DIPPED_NEAR[0] degrees below the level outward (two paces ahead
  // of a lamp at knee height), less by degrees nearer than that, and not at all by DIPPED_NEAR[1], which is still
  // inside the cone. So the road is not lit up to a line under the bumper.
  expect(onRoad(DIPPED_NEAR[0]) / onRoad(4.5)).toBeCloseTo(1, 2);
  expect(onRoad(48)).toBeLessThan(onRoad(DIPPED_NEAR[0]));
  expect(onRoad(48)).toBeGreaterThan(0);
  expect(toward(DIPPED_NEAR[1])).toBe(0);
  expect(level + cone).toBeGreaterThan(DIPPED_NEAR[1]);
  // (To the side as well: a place beside the lamp and close under it is as far below the level as one ahead.)
  expect(dippedBeam(0.5, -0.9, cone)).toBe(0);
  // And it is nothing at the edge of its cone, every way: the cone's own edge is never seen.
  for (let turn = 0; turn < 360; turn += 15) expect(dippedBeam(Math.cos(turn * Math.PI / 180), Math.sin(turn * Math.PI / 180), cone)).toBe(0);
});

test('a place that says a dipped pattern is a spot whose pattern the shader works out, with no texture and no shadow to draw; one that says none shines plain', () => {
  const frame = (pattern: string) => value(evaluateFrame(value(compileScene({ path: 'beam.c3d', text: ['add light', 'name beams', 'light point',
    'add /geo/lamp attributeSet', `set points [{"position":[0,0.7,0],"kind":"spot","aim":[1,-0.3,0],"cone":48,"intensity":500,"range":90${pattern}}]`, 'set attributes []', 'connect /geo/lamp/points /obj/beams/points'].join('\n') })), 0));
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(frame(',"pattern":"dipped"'));
  const beam = () => (adapter.getObject('/obj/beams').children as SpotLight[])[0];
  expect(beam()).toBeInstanceOf(SpotLight);
  // It says so by its decay: three has that number for every spot, and a renderer has only sixteen textures to a
  // surface, so a street of cars could not each have a picture of its beam.
  expect(isDipped(beam())).toBe(true);
  expect(beam().decay).toBe(-2);
  expect(beam().map).toBeNull();
  expect(beam().castShadow).toBe(false);
  expect(beam().shadow.focus).toBe(1);
  expect(beam().shadow.camera.near).toBeLessThanOrEqual(0.02);
  adapter.applyFrameSnapshot(frame(''));
  expect(isDipped(beam())).toBe(false);
  expect(beam().decay).toBe(2);
  expect(beam().map).toBeNull();

  // The spot light of every lit material: the pattern where the decay is below nothing, and three's own working for the rest.
  const spot = ShaderChunk.lights_pars_begin;
  expect(spot).toContain(dippedBeamShader);
  expect(spot.indexOf('float c3dDippedBeam(vec3 toward, vec3 axis, float coneCos)')).toBeLessThan(spot.indexOf('void getSpotLightInfo('));
  expect(spot).toContain('if ( spotLight.decay < 0.0 ) spotAttenuation *= c3dDippedBeam( - light.direction, - spotLight.direction, spotLight.coneCos );');
  expect(spot).toContain('getDistanceAttenuation( lightDistance, spotLight.distance, abs( spotLight.decay ) )');
  expect(spot.split('c3dDippedBeam(')).toHaveLength(3);
  // It is the same working as `dippedBeam`: the same cut, the same full strength 4.5 degrees under it, the same widths.
  for (const part of [`atan(${DIPPED_CUT.toFixed(3)} * reach)`, 'sin(4.5 / degrees)', '14.0 + 14.0 * smoothstep(2.0, 12.0, below)', '0.88 * exp(', '0.12 * exp(', '0.006 * exp(', 'smoothstep(0.8, 1.0,', 'smoothstep(0.7, 1.0,', `smoothstep(${DIPPED_ASIDE[0].toFixed(1)}, ${DIPPED_ASIDE[1].toFixed(1)}, abs(across))`, `smoothstep(${Math.sin(DIPPED_NEAR[0] * Math.PI / 180).toFixed(4)}, ${Math.sin(DIPPED_NEAR[1] * Math.PI / 180).toFixed(4)}, steep)`]) expect(dippedBeamShader).toContain(part);
});

test('of lights set out at many places, only the nearest the eye are lights, the furthest of them dimmed', () => {
  expect(NEAR_LIGHTS).toBe(32);
  // A street of eighty lamps, ten units apart, and an eye at its near end.
  const lamps = Array.from({ length: 80 }, (_, index) => {
    const lamp = new PointLight(0xffffff, 60);
    lamp.matrixWorld.makeTranslation(10 * index, 6, 0);
    lamp.userData.constructive3dAuthored = [true, 60];
    return lamp;
  });
  const eye = new Object3D();
  nearLights(lamps, eye);
  // Thirty-two are lights, the nearest thirty-two: the count is the same wherever the eye is, so nothing is built again as it moves.
  expect(lamps.filter(lamp => lamp.visible)).toHaveLength(32);
  expect(lamps.findIndex(lamp => !lamp.visible)).toBe(32);
  // The near ones are as bright as they were made, and the last of them is nearly out.
  expect(lamps[0].intensity).toBe(60);
  expect(lamps[23].intensity).toBe(60);
  expect(lamps[31].intensity).toBeGreaterThan(0);
  expect(lamps[31].intensity).toBeLessThan(20);
  expect(lamps[30].intensity).toBeGreaterThan(lamps[31].intensity);
  // The eye at the far end: the far thirty-two.
  eye.matrixWorld.makeTranslation(790, 0, 0);
  nearLights(lamps, eye);
  expect(lamps.filter(lamp => lamp.visible)).toHaveLength(32);
  expect(lamps[79].intensity).toBe(60);
  expect(lamps[0].visible).toBe(false);
  // A lamp that was hidden stays hidden however near it is, and a handful of lights are all lights.
  lamps[79].userData.constructive3dAuthored = [false, 60];
  nearLights(lamps, eye);
  expect(lamps[79].visible).toBe(false);
  const few = lamps.slice(0, 5);
  nearLights(few, eye);
  expect(few.every(lamp => lamp.visible && lamp.intensity === 60)).toBe(true);
});

test('of lights at many places told to cast shadows, the two nearest the eye do', () => {
  expect(NEAR_SHADOWS).toBe(2);
  const lamps = Array.from({ length: 40 }, (_, index) => {
    const lamp = new SpotLight(0xffffff, 22);
    lamp.matrixWorld.makeTranslation(10 * index, 6, 0);
    lamp.userData.constructive3dAuthored = [true, 22, true];
    return lamp;
  });
  const eye = new Object3D();
  nearLights(lamps, eye);
  expect(lamps.map((lamp, index) => lamp.castShadow ? index : -1).filter(index => index >= 0)).toEqual([0, 1]);
  // The same count wherever the eye is, so nothing is built again as it moves: the two it is nearest now.
  eye.matrixWorld.makeTranslation(204, 0, 0);
  nearLights(lamps, eye);
  expect(lamps.map((lamp, index) => lamp.castShadow ? index : -1).filter(index => index >= 0)).toEqual([20, 21]);
  // A hidden lamp casts none, and the next nearest does in its place. Lamps not told to cast do not.
  lamps[20].userData.constructive3dAuthored = [false, 22, true];
  nearLights(lamps, eye);
  expect(lamps.map((lamp, index) => lamp.castShadow ? index : -1).filter(index => index >= 0)).toEqual([19, 21]);
  for (const lamp of lamps) lamp.userData.constructive3dAuthored = [true, 22, false];
  nearLights(lamps, eye);
  expect(lamps.some(lamp => lamp.castShadow)).toBe(false);
  // And lights that say nothing of shadows are left as they are.
  const plain = new PointLight(0xffffff, 60);
  plain.castShadow = true;
  plain.userData.constructive3dAuthored = [true, 60];
  nearLights([plain], eye);
  expect(plain.castShadow).toBe(true);
});

test('a lamp\'s shadow comes and goes by degrees as the eye walks past: nothing at the place where two lamps change places', () => {
  // Three lamps along a street, 20 apart, and an eye walking from the first toward the last.
  const lamps = [0, 20, 40].map(x => {
    const lamp = new SpotLight(0xffffff, 22);
    lamp.matrixWorld.makeTranslation(x, 3, 0);
    lamp.userData.constructive3dAuthored = [true, 22, true];
    return lamp;
  });
  const eye = new Object3D(), at = (x: number) => {
    eye.matrixWorld.makeTranslation(x, 3, 0);
    nearLights(lamps, eye);
    return lamps.map(lamp => lamp.castShadow ? lamp.shadow.intensity : 0);
  };
  // Beside the first lamp: it and the second cast, at full strength, the third being twice as far as the second.
  expect(at(5)).toEqual([1, 1, 0]);
  // Halfway between the first and the last, those two are as far off as each other. Whichever of them casts, its
  // shadow is nothing there; just short of that place and just past it, next to nothing.
  expect(at(20)).toEqual([0, 1, 0]);
  expect(at(19.9)[0]).toBeCloseTo((20.1 - 19.9) / (SHADOW_EASE * 20.1), 9);
  expect(at(19.9)[0]).toBeLessThan(0.05);
  expect(at(20.1)).toEqual([0, 1, expect.any(Number)]);
  expect(at(20.1)[2]).toBeLessThan(0.05);
  // Walked through in small steps, no shadow's strength changes by more than a step's worth, which lamps cast or not.
  let last = at(0), most = 0;
  for (let x = 0.05; x <= 40; x += 0.05) {
    const now = at(x);
    most = Math.max(most, ...now.map((strength, index) => Math.abs(strength - last[index])));
    last = now;
  }
  expect(most).toBeLessThan(0.05);
  // An eye that stops is told the same again and again: nothing is remembered from one picture to the next.
  expect(at(18)).toEqual(at(18));
  expect(at(18)[0]).toBeCloseTo((22 - 18) / (SHADOW_EASE * 22), 9);
  // With no lamp left over to take a shadow's place, every shadow is whole.
  nearLights(lamps.slice(0, 2), eye);
  expect(lamps.slice(0, 2).map(lamp => lamp.shadow.intensity)).toEqual([1, 1]);
});

test('a lamp\'s light told to cast shadows: fitted at every lamp, cast by the nearest two, and clear of its own fixture', () => {
  const places = Array.from({ length: 5 }, (_, index) => [8 * index, 3.45, 0]);
  const scene = value(compileScene({ path: 'lamps.c3d', text: ['add light', 'name pools', 'light spot 0 -1 0', 'light cone 88', 'light penumbra 1', 'light intensity 22',
    'light range 40', 'light shadow on', 'add /geo/cloud attributeSet', 'set points ' + JSON.stringify(places), 'set attributes []',
    'connect /geo/cloud/points /obj/pools/points', 'add geo', 'name ground', 'add /geo/floor box', 'set width 60', 'set height 0.2', 'set depth 20',
    'connect /geo/floor/geometry /obj/ground/geometry'].join('\n') }));
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 0)));
  adapter.refitShadows();
  const lamps = adapter.getObject('/obj/pools').children as SpotLight[];
  expect(lamps).toHaveLength(5);
  for (const lamp of lamps) {
    expect(lamp).toBeInstanceOf(SpotLight);
    expect((lamp.userData.constructive3dAuthored as unknown[])[2]).toBe(true);
    // As far as the light reaches, and from clear of the lantern it stands in.
    expect(lamp.shadow.camera.far).toBe(40);
    expect(lamp.shadow.camera.near).toBe(FIXTURE_CLEAR);
    // A spot this wide has its shadows within 75 degrees of straight down.
    expect(lamp.shadow.focus).toBeCloseTo(75 / 88, 9);
  }
  const eye = new Object3D();
  eye.matrixWorld.makeTranslation(30, 1.7, 4);
  adapter.scene.onBeforeRender(null as never, adapter.scene, eye as never, null as never);
  expect(lamps.map(lamp => lamp.castShadow)).toEqual([false, false, false, true, true]);
  expect(lamps.every(lamp => lamp.visible)).toBe(true);
  adapter.dispose();
});

test('the beams of a street of cars: the nearest are lights, and none is drawn into the map of what standing lamps give the ground', () => {
  // Forty cars in a row, eight units apart, each with a dipped beam ahead of it; and the same as plain lamps overhead.
  const field = (pattern: string, y: number, aim: string) => value(compileScene({ path: 'cars.c3d', text: ['add light', 'name beams', 'light spot',
    'add /geo/cloud attributeSet', 'set points ' + JSON.stringify(Array.from({ length: 40 }, (_, index) => JSON.parse(`{"position":[${8 * index},${y},0],"kind":"spot","aim":${aim},"cone":48,"intensity":1040,"range":90${pattern}}`))), 'set attributes []',
    'connect /geo/cloud/points /obj/beams/points'].join('\n') }));
  const drawn = (pattern: string, y: number, aim: string) => {
    const adapter = new Constructive3DThreeScene();
    adapter.applyFrameSnapshot(value(evaluateFrame(field(pattern, y, aim), 0)));
    const eye = new Object3D();
    eye.matrixWorld.makeTranslation(0, 1.7, 4);
    adapter.scene.onBeforeRender(null as never, adapter.scene, eye as never, null as never);
    const lights = adapter.getObject('/obj/beams').children as SpotLight[], key = (adapter as unknown as { pools: { key: string } }).pools.key;
    const out = { on: lights.filter(light => light.visible).length, first: lights[0].visible, last: lights[39].visible, dipped: lights.every(isDipped), key };
    adapter.dispose();
    return out;
  };
  const cars = drawn(',"pattern":"dipped"', 0.65, '[0.945,-0.326,0]'), lamps = drawn('', 5, '[0,-1,0]');
  // Of either, the nearest the eye are lights and the far ones are not.
  for (const one of [cars, lamps]) { expect(one.on).toBeGreaterThan(0); expect(one.on).toBeLessThanOrEqual(NEAR_LIGHTS); expect(one.first).toBe(true); expect(one.last).toBe(false); }
  expect(cars.dipped).toBe(true);
  expect(lamps.dipped).toBe(false);
  // The lamps that stand are drawn into the map of what they give the ground, which is read past the last that is a
  // light. A car is somewhere else at the next frame and lights the road ahead of it, not under it: its beam is not.
  expect(lamps.key.startsWith('40 ')).toBe(true);
  expect(cars.key).toBe('0 0');
});

test('a lamp\'s light that shines every way casts shadows too: six small pictures, looked up close to what it lights', () => {
  const places = Array.from({ length: 3 }, (_, index) => [8 * index, 3.45, 0]);
  const scene = value(compileScene({ path: 'spill.c3d', text: ['add light', 'name spill', 'light point', 'light intensity 4', 'light range 30', 'light shadow on',
    'add /geo/cloud attributeSet', 'set points ' + JSON.stringify(places), 'set attributes []', 'connect /geo/cloud/points /obj/spill/points',
    'add geo', 'name ground', 'add /geo/floor box', 'set width 4000', 'set height 0.2', 'set depth 4000', 'connect /geo/floor/geometry /obj/ground/geometry'].join('\n') }));
  const adapter = new Constructive3DThreeScene();
  adapter.configureAuthoredShadows(true, 4096);
  adapter.applyFrameSnapshot(value(evaluateFrame(scene, 0)));
  adapter.refitShadows();
  const lamps = adapter.getObject('/obj/spill').children as PointLight[];
  expect(lamps).toHaveLength(3);
  for (const lamp of lamps) {
    expect(lamp).toBeInstanceOf(PointLight);
    expect(lamp.shadow.camera.far).toBe(30);
    expect(lamp.shadow.camera.near).toBe(FIXTURE_CLEAR);
    expect(lamp.shadow.mapSize.x).toBe(POINT_SHADOW_MAP);
    // Four squares of its picture at the end of its range: centimetres, in a scene kilometres across.
    expect(lamp.shadow.normalBias).toBeCloseTo(4 * 30 / POINT_SHADOW_MAP, 9);
  }
  adapter.dispose();
});

test('an eye among lamps is used to them, and one out in the dark is not', () => {
  // A street lamp: a pool of 22 and a spill of 4, both reaching 30, at the lantern's height.
  const lampAt = (x: number, on = true) => [22, 4].map(strength => {
    const lamp = strength === 22 ? new SpotLight(0xffffff, strength) : new PointLight(0xffffff, strength);
    lamp.distance = 30;
    lamp.matrixWorld.makeTranslation(x, 4.7, 0);
    lamp.userData.constructive3dAuthored = [on, strength];
    return lamp;
  });
  const eye = (x: number) => new Vector3(x, 1.7, 0);
  // A car's dipped beam is thrown at the road. An eye down in the beam is lit by all of it. One that stands above
  // its level line, or behind the lamp, has a twentieth of it, from the road it lights (`DIPPED_AROUND`): enough that
  // one who drives or follows the car is wholly used to its lamps, and little enough that a car across the street
  // leaves a walker's eye as the street lamps have it.
  const beam = (to: number) => {
    const lamp = new SpotLight(0xffffff, 1040, 90, 48 * Math.PI / 180, 0.25);
    lamp.decay = -2;
    lamp.matrixWorld.makeTranslation(0, 0.65, 0);
    lamp.target.matrixWorld.makeTranslation(to * 0.945, 0.65 - 0.326, 0);
    lamp.userData.constructive3dAuthored = [true, 1040];
    return lamp;
  };
  expect(isDipped(beam(1))).toBe(true);
  expect(dippedToward(beam(1), new Vector3(6, 0.05, 0))).toBeGreaterThan(0.2);
  expect(dippedToward(beam(1), new Vector3(6, 1.7, 0))).toBeLessThan(0.01);
  expect(dippedToward(beam(1), new Vector3(-6, 0.05, 0))).toBe(0);
  expect(dippedToward(beam(-1), new Vector3(-6, 0.05, 0))).toBeCloseTo(dippedToward(beam(1), new Vector3(6, 0.05, 0)), 9);
  expect(DIPPED_AROUND).toBe(0.05);
  // Behind the lamps, where a driver sits and where a camera follows: wholly used to them.
  expect(lampLightAt([beam(1)], eye(-2))).toBe(1);
  expect(lampLightAt([beam(1)], new Vector3(-7, 3.4, 2.6))).toBe(1);
  // A walker forty metres up the street from a car that comes on: hardly, and what there is by degrees as it nears.
  expect(lampLightAt([beam(1)], eye(40))).toBeLessThan(0.1);
  for (let x = 60; x > 2; x -= 0.25) {
    expect(lampLightAt([beam(1)], eye(x - 0.25))).toBeGreaterThanOrEqual(lampLightAt([beam(1)], eye(x)) - 1e-9);
    expect(lampLightAt([beam(1)], eye(x - 0.25)) - lampLightAt([beam(1)], eye(x))).toBeLessThan(0.03);
  }
  // And a twentieth is what it is: as a plain lamp a twentieth as strong would be.
  const plain = (strength: number) => { const lamp = new PointLight(0xffffff, strength); lamp.distance = 90; lamp.matrixWorld.makeTranslation(0, 0.65, 0); lamp.userData.constructive3dAuthored = [true, strength]; return lamp; };
  expect(lampLightAt([beam(1)], eye(25))).toBeCloseTo(lampLightAt([plain(1040 * DIPPED_AROUND)], eye(25)), 9);
  expect(lampLightAt([beam(1)], new Vector3(6, 0.05, 0))).toBe(1);
  // A lamp that is there to be seen says how little the eye is to make of it (`eye` on its place): the brake lamps
  // of the car ahead, strong as a lantern and three metres off, leave the eye as it was.
  const seen = (share?: number) => lampAt(0).map(lamp => { if (share !== undefined) lamp.userData.constructive3dEye = share; return lamp; });
  expect(lampLightAt(seen(0), eye(3))).toBe(0);
  expect(lampLightAt(seen(1), eye(3))).toBe(lampLightAt(lampAt(0), eye(3)));
  expect(lampLightAt(seen(0.02), eye(12))).toBeLessThan(lampLightAt(seen(1), eye(12)));
  expect(lampLightAt([...seen(0), ...lampAt(0)], eye(12))).toBe(lampLightAt(lampAt(0), eye(12)));
  // No lamps, or lamps that are off: the eye is in the dark.
  expect(lampLightAt([], eye(0))).toBe(0);
  expect(lampLightAt(lampAt(0, false), eye(3))).toBe(0);
  // Under a lamp and a few metres from it the eye is wholly used to it; forty metres off, past its reach, not at all.
  expect(lampLightAt(lampAt(0), eye(0))).toBe(1);
  expect(lampLightAt(lampAt(0), eye(8))).toBe(1);
  expect(lampLightAt(lampAt(0), eye(40))).toBe(0);
  // Toward the end of a lamp's range the eye has less and less of it, and nothing all at once: a step along the
  // way never changes it by much, right up to the edge of its range (30 here).
  // (Lamps strong enough that at the edge of their range, cut off there, the eye would lose a third of its way to the dark at once.)
  const strong = lampAt(0).map(lamp => { lamp.userData.constructive3dAuthored = [true, lamp.intensity * 2.5]; return lamp; });
  for (let x = 12; x < 31; x += 0.05) expect(Math.abs(lampLightAt(strong, eye(x + 0.05)) - lampLightAt(strong, eye(x)))).toBeLessThan(0.02);
  expect(lampLightAt(strong, eye(24))).toBeGreaterThan(0.05);
  expect(lampLightAt(strong, eye(29.5))).toBe(0);
  // Between, it comes on by degrees and never goes back as the eye nears.
  const walk = Array.from({ length: 30 }, (_, i) => lampLightAt(lampAt(0), eye(29.5 - i)));
  walk.slice(1).forEach((lit, i) => expect(lit).toBeGreaterThanOrEqual(walk[i]));
  expect(walk.filter(lit => lit > 0 && lit < 1).length).toBeGreaterThan(8);
  // A lamp that is one of the far ones and no light of the picture is still a lamp the eye sees: it counts as it was made.
  const far = lampAt(0);
  far.forEach(lamp => { lamp.visible = false; lamp.intensity = 0; });
  expect(lampLightAt(far, eye(8))).toBe(1);
  // The two ends: the lamp light of one candle a metre off times these.
  const one = (strength: number) => { const lamp = new PointLight(0xffffff, strength); lamp.matrixWorld.makeTranslation(0, 1, 0); return lamp; };
  expect(lampLightAt([one(EYE_DARK)], new Vector3())).toBe(0);
  expect(lampLightAt([one(EYE_LIT)], new Vector3())).toBe(1);
  expect(lampLightAt([one(Math.sqrt(EYE_DARK * EYE_LIT))], new Vector3())).toBeCloseTo(0.5, 9);
});

test('an eye among lamps sees less of the night sky, once the night is deep', () => {
  // By day, at sunset and through the blue hour the sky is as it is, lamps or none: the dusk is brighter than they are.
  for (const degrees of [40, 0, -4, -6]) expect(skySeen(1, degrees)).toBe(1);
  // In the dark it is as it is at any hour.
  for (const degrees of [-6, -10, -13, -40]) expect(skySeen(0, degrees)).toBe(1);
  // Among lamps in deep night: this share of it, and no less however many lamps.
  expect(skySeen(1, -13)).toBeCloseTo(EYE_SKY, 12);
  expect(skySeen(1, -40)).toBeCloseTo(EYE_SKY, 12);
  expect(skySeen(5, -40)).toBeCloseTo(EYE_SKY, 12);
  expect(EYE_SKY).toBeGreaterThan(0.05);
  expect(EYE_SKY).toBeLessThan(0.5);
  // It goes there by degrees, with the sun and with the lamps, and never back.
  const dusk = Array.from({ length: 29 }, (_, i) => skySeen(1, -6 - i / 4)), near = Array.from({ length: 21 }, (_, i) => skySeen(i / 20, -30));
  for (const run of [dusk, near]) {
    run.slice(1).forEach((seen, i) => { expect(seen).toBeLessThanOrEqual(run[i]); expect(run[i] - seen).toBeLessThan(0.12); });
    expect(run[0]).toBe(1);
    expect(run[run.length - 1]).toBeCloseTo(EYE_SKY, 12);
  }
});

test('no lamp comes on or goes out at once as the eye moves down a street of more lamps than are lights', () => {
  // A street of eighty lamps ten units apart, each a pool of 22, and an eye walking its length half a unit at a time.
  const lamps = Array.from({ length: 80 }, (_, index) => {
    const lamp = new PointLight(0xffffff, 22);
    lamp.matrixWorld.makeTranslation(10 * index, 4.7, 0);
    lamp.userData.constructive3dAuthored = [true, 22];
    return lamp;
  });
  const eye = new Object3D();
  let before: number[] | undefined, most = 0, changed = 0;
  for (let x = 0; x <= 790; x += 0.5) {
    eye.matrixWorld.makeTranslation(x, 1.7, 0);
    nearLights(lamps, eye);
    const now = lamps.map(lamp => lamp.visible ? lamp.intensity : 0);
    expect(now.filter(strength => strength > 0).length).toBeLessThanOrEqual(NEAR_LIGHTS);
    if (before) now.forEach((strength, index) => { const step = Math.abs(strength - before![index]) / 22; most = Math.max(most, step); if (step > 0) changed++; });
    // The lamps about the eye are whole: what is dimmed is a hundred units off and more.
    lamps.forEach((lamp, index) => { if (Math.abs(10 * index - x) < 100) expect(lamp.intensity).toBe(22); });
    before = now;
  }
  // Lamps do change as the eye goes (the far ones give way to those ahead), and none by more than a twentieth of itself in a step.
  expect(changed).toBeGreaterThan(1000);
  expect(most).toBeLessThan(0.05);
});

it('the lights of a picture are no more than it can be drawn with, however many things set them out', () => {
  // A town's lamps and the lights over its doors: each has its nearest thirty-two, as each had alone.
  expect(lightShares([{ count: 700, strength: 60 }, { count: 400, strength: 12 }])).toEqual([NEAR_LIGHTS, NEAR_LIGHTS]);
  // With the signals of two streets as well they ask for more than a picture has. The lamps and the doors keep
  // theirs, being stronger, and the signals share what is left.
  const shares = lightShares([{ count: 700, strength: 60 }, { count: 400, strength: 12 }, { count: 40, strength: 2 }, { count: 40, strength: 2 }]);
  expect(shares).toEqual([NEAR_LIGHTS, NEAR_LIGHTS, 16, 16]);
  expect(shares.reduce((sum, share) => sum + share, 0)).toBeLessThanOrEqual(LIVE_LIGHTS);
  // The faintest of many still has a few, and all together are never more than the picture has.
  const many = lightShares(Array.from({ length: 9 }, (_, index) => ({ count: 100, strength: index === 8 ? 0.001 : 50 })));
  expect(many[8]).toBe(LIVE_LEAST);
  expect(many.reduce((sum, share) => sum + share, 0)).toBeLessThanOrEqual(LIVE_LIGHTS);
  // And a thing told how many it may have has that many lights, the nearest.
  const lamps = Array.from({ length: 80 }, (_, index) => {
    const lamp = new PointLight(0xffffff, 60);
    lamp.matrixWorld.makeTranslation(10 * index, 6, 0);
    lamp.userData.constructive3dAuthored = [true, 60];
    return lamp;
  });
  nearLights(lamps, new Object3D(), 16);
  expect(lamps.filter(lamp => lamp.visible)).toHaveLength(16);
  expect(lamps.findIndex(lamp => !lamp.visible)).toBe(16);
});
