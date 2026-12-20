import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';
import { Mesh, MeshPhongMaterial, Object3D, PointLight, SpotLight, Vector3 } from 'three';

import { Constructive3DThreeScene, NEAR_LIGHTS, nearLights } from '../dist/index.js';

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

test('of lights set out at many places, only the nearest the eye are lights, the furthest of them dimmed', () => {
  expect(NEAR_LIGHTS).toBe(16);
  // A street of forty lamps, ten units apart, and an eye at its near end.
  const lamps = Array.from({ length: 40 }, (_, index) => {
    const lamp = new PointLight(0xffffff, 60);
    lamp.matrixWorld.makeTranslation(10 * index, 6, 0);
    lamp.userData.constructive3dAuthored = [true, 60];
    return lamp;
  });
  const eye = new Object3D();
  nearLights(lamps, eye);
  // Sixteen are lights, the nearest sixteen: the count is the same wherever the eye is, so nothing is built again as it moves.
  expect(lamps.filter(lamp => lamp.visible)).toHaveLength(16);
  expect(lamps.findIndex(lamp => !lamp.visible)).toBe(16);
  // The near ones are as bright as they were made, and the last of them is nearly out.
  expect(lamps[0].intensity).toBe(60);
  expect(lamps[11].intensity).toBe(60);
  expect(lamps[15].intensity).toBeGreaterThan(0);
  expect(lamps[15].intensity).toBeLessThan(20);
  expect(lamps[14].intensity).toBeGreaterThan(lamps[15].intensity);
  // The eye at the far end: the far sixteen.
  eye.matrixWorld.makeTranslation(390, 0, 0);
  nearLights(lamps, eye);
  expect(lamps.filter(lamp => lamp.visible)).toHaveLength(16);
  expect(lamps[39].intensity).toBe(60);
  expect(lamps[0].visible).toBe(false);
  // A lamp that was hidden stays hidden however near it is, and a handful of lights are all lights.
  lamps[39].userData.constructive3dAuthored = [false, 60];
  nearLights(lamps, eye);
  expect(lamps[39].visible).toBe(false);
  const few = lamps.slice(0, 5);
  nearLights(few, eye);
  expect(few.every(lamp => lamp.visible && lamp.intensity === 60)).toBe(true);
});
