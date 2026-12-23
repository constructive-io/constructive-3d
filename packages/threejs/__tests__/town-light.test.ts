import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';
import { BufferGeometry, Float32BufferAttribute, Matrix4, type Mesh, type MeshStandardMaterial, PerspectiveCamera, Vector3, type Vector4 } from 'three';

import { Constructive3DThreeScene, TOWN_DOWN, TOWN_FACING, TOWN_FINE, TOWN_MOST, TOWN_NEAR, TOWN_REACHES, TOWN_SAME, TOWN_SPREAD, townLights, townMap } from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

const whole = (map: { data: Float32Array }, part = 0): number => { let sum = 0; for (let i = part; i < map.data.length; i += 4) sum += map.data[i]; return sum; };
const at = (map: NonNullable<ReturnType<typeof townMap>>, x: number, z: number): number[] => {
  const square = map.size[0] / map.across, i = Math.floor((x - map.low[0]) / square), j = Math.floor((z - map.low[1]) / square);
  return Array.from(map.data.slice((j * map.across + i) * 4, (j * map.across + i) * 4 + 3));
};

test('a town\'s light on its land is the mean of what its far lights send down, spread a few squares', () => {
  expect([TOWN_FINE, TOWN_MOST, TOWN_SPREAD, TOWN_SAME]).toEqual([24, 512, 2, 3]);
  expect([TOWN_REACHES, TOWN_FACING, TOWN_DOWN]).toEqual([0.5, 0.25, 5.5]);
  expect(TOWN_NEAR).toEqual([150, 400]);
  // No lights, or none that shine: no map.
  expect(townMap([])).toBeUndefined();
  expect(townMap([{ at: [0, 5, 0], light: [0, 0, 0] }])).toBeUndefined();

  // One light that shines all ways: a lamp. It sends down five and a half times what it is seen by, over the half
  // of all directions that is below the level; half of that reaches the ground, and the map holds all of it:
  // nothing is made or lost by the spreading.
  const one = townMap([{ at: [1000, 5, 2000], light: [4, 2, 1] }])!, square = one.size[0] / one.across;
  expect(square).toBe(TOWN_FINE);
  expect(whole(one) * square * square).toBeCloseTo(2 * Math.PI * 0.5 * 5.5 * 4, 2);
  // In its colour, brightest where it stands, less a square off, and nothing past where it is spread to.
  const under = at(one, 1000, 2000);
  expect(under[1] / under[0]).toBeCloseTo(0.5, 5);
  expect(under[2] / under[0]).toBeCloseTo(0.25, 5);
  expect(at(one, 1000 + TOWN_FINE, 2000)[0]).toBeLessThan(under[0]);
  expect(at(one, 1000 + TOWN_FINE, 2000)[0]).toBeGreaterThan(0);
  expect(at(one, 1000 + TOWN_FINE * 4, 2000)[0]).toBe(0);
  // There is room round it for that, and the edge of the map is dark.
  expect(one.low[0]).toBeLessThan(1000 - TOWN_FINE * 3);
  for (let i = 0; i < one.across; i++) expect(one.data[i * 4]).toBe(0);

  // A window sends down a quarter of what a light as strong every way would.
  const window = townMap([{ at: [1000, 5, 2000], light: [4, 2, 1], faces: true }])!;
  expect(whole(window) / whole(one)).toBeCloseTo(TOWN_FACING / TOWN_DOWN, 5);

  // Twice the lights in the same place: twice the light there. A street of them is a band, brighter than the land beside it.
  const street = Array.from({ length: 40 }, (_, i) => ({ at: [i * 30, 6, 0] as const, light: [1, 1, 1] as const }));
  const band = townMap(street)!, doubled = townMap([...street, ...street])!;
  expect(at(doubled, 600, 0)[0] / at(band, 600, 0)[0]).toBeCloseTo(2, 5);
  expect(at(band, 600, 0)[0]).toBeGreaterThan(at(band, 600, 40)[0] * 1.5);
  // Along it the light is even: one stretch of it is like the next to within a tenth.
  expect(at(band, 600, 0)[0] / at(band, 690, 0)[0]).toBeGreaterThan(0.9);
  expect(at(band, 600, 0)[0] / at(band, 690, 0)[0]).toBeLessThan(1.1);

  // A light moved a little is a map changed a little: the same in all.
  const moved = townMap([{ at: [1007, 5, 2003], light: [4, 2, 1] }])!;
  expect(whole(moved) / whole(one)).toBeCloseTo(1, 5);

  // A town wider than the map's squares would hold has larger squares, and no more of them than the most.
  const wide = townMap([{ at: [0, 5, 0], light: [1, 1, 1] }, { at: [40000, 5, 30000], light: [1, 1, 1] }])!;
  expect(wide.across).toBeLessThanOrEqual(TOWN_MOST);
  expect(wide.size[0] / wide.across).toBeGreaterThan(TOWN_FINE);
  expect(whole(wide) * (wide.size[0] / wide.across) ** 2).toBeCloseTo(2 * Math.PI * 0.5 * 5.5 * 2, 2);
});

test('a far light that is a lamp of the scene is left out: its light on the ground is worked out for itself', () => {
  const lights = [{ at: [0, 5, 0] as const, light: [1, 1, 1] as const }, { at: [500, 5, 0] as const, light: [1, 1, 1] as const }];
  const both = townMap(lights)!;
  // A lamp of the scene under the second light's place, a little off it: only the first is in the map.
  const first = townMap(lights, [[501, 4, -2]])!;
  expect(whole(first) * (first.size[0] / first.across) ** 2).toBeCloseTo(whole(both) * (both.size[0] / both.across) ** 2 / 2, 3);
  // One further off than `TOWN_SAME` is another lamp, and leaves nothing out.
  const neither = townMap(lights, [[500 + TOWN_SAME + 1, 5, 0]])!;
  expect(whole(neither)).toBeCloseTo(whole(both), 5);
  // And with every light a lamp of the scene there is no map.
  expect(townMap(lights, [[0, 5, 0], [500, 5, 0]])).toBeUndefined();
});

test('the points of an object are its far lights, where they stand in the scene and as bright as the object makes them', () => {
  const geometry = new BufferGeometry().setAttribute('position', new Float32BufferAttribute([1, 2, 3, 10, 20, 30], 3));
  geometry.setAttribute('light', new Float32BufferAttribute([1, 0.5, 0.25, 2, 2, 2], 3));
  geometry.setAttribute('facing', new Float32BufferAttribute([0, 0, 0, 0, 0, 1], 3));
  const lights = townLights([{ geometry, matrix: new Matrix4().makeTranslation(100, 0, -100), emission: new Vector3(2, 2, 4) }]);
  expect(lights).toEqual([{ at: [101, 2, -97], light: [2, 1, 1] }, { at: [110, 20, -70], light: [4, 4, 8], faces: true }]);
});

test('a scene reads the map on every lit surface, by how dark it is out', () => {
  const scene = (town: boolean) => value(evaluateFrame(value(compileScene({ path: 'memory', text: [
    ...(town ? ['add /geo/town attributeSet', 'set points [{"position":[1000,6,0]},{"position":[1030,6,0]},{"position":[1060,6,40]}]', 'set attributes []',
      'add geo', 'name town', 'emission 1 0.8 0.5 1', 'connect /geo/town/lights /obj/town/geometry'] : []),
    'add cube'].join('\n') })), 0));
  const eye = new PerspectiveCamera(45, 16 / 9, 0.1, 5000);
  eye.position.set(0, 2, 10);
  eye.updateMatrixWorld();
  const read = (town: boolean): { box: Vector4; lit: number } => {
    const adapter = new Constructive3DThreeScene();
    adapter.applyFrameSnapshot(scene(town));
    adapter.scene.updateMatrixWorld(true);
    adapter.scene.onBeforeRender(undefined as never, adapter.scene, eye, undefined as never, undefined as never, undefined as never);
    let mesh: Mesh | undefined;
    adapter.scene.traverse(object => { if (!mesh && (object as Mesh).isMesh && !object.name.startsWith('@')) mesh = object as Mesh; });
    const material = mesh!.material as MeshStandardMaterial;
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <lights_fragment_end>' };
    material.onBeforeCompile(shader as never, undefined as never);
    expect(shader.fragmentShader).toContain('uniform sampler2D constructive3dTownMap;');
    expect(shader.fragmentShader).toContain('reflectedLight.directDiffuse += texture2D(constructive3dTownMap, constructive3dTownUv).rgb * constructive3dTownShare * constructive3dTownTakes * BRDF_Lambert(material.diffuseColor);');
    // Not near the eye: there things are lit by the lights themselves.
    expect(shader.fragmentShader).toContain('smoothstep(150.0, 400.0, distance(constructive3dPoolAt, cameraPosition)) * constructive3dTownLit');
    return { box: shader.uniforms.constructive3dTownBox.value as Vector4, lit: shader.uniforms.constructive3dTownLit.value as number };
  };
  // Three far lights: the map lies over them with room round it.
  const { box, lit } = read(true);
  expect(box.x).toBeLessThan(1000 - TOWN_FINE * 3);
  expect(1 / box.z).toBeGreaterThan(60 + TOWN_FINE * 6);
  expect(box.w).toBeGreaterThan(0);
  // (A scene with no clock has its lamps lit.)
  expect(lit).toBe(1);
  // No far lights: no map, and nothing is read.
  expect(read(false).box.toArray()).toEqual([0, 0, 0, 0]);
});
