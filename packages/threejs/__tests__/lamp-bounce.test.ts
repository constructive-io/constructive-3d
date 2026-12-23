import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';
import { type Mesh, type MeshStandardMaterial, PerspectiveCamera, type Vector4 } from 'three';

import { BOUNCE_DOWN, BOUNCE_FINE, BOUNCE_REACH, BOUNCE_SPREAD, BOUNCE_UP, BOUNCE_WALL, bounceMap, Constructive3DThreeScene, POOL_HANGS, poolLight, poolMap } from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

const lamp = { at: [10, 5, 20] as const, light: [2, 1, 0.5] as const, range: 32, cone: 88, penumbra: 1 };

test('the light that lit ground gives back is the lamps\' light on the ground, times what each says, spread a few steps', () => {
  expect([BOUNCE_FINE, BOUNCE_SPREAD, BOUNCE_REACH]).toEqual([2, 3, 6]);
  expect([BOUNCE_DOWN, BOUNCE_WALL, BOUNCE_UP]).toEqual([1, 0.5, 0.2]);
  // No lamp that says it gives any back: no map.
  expect(bounceMap([])).toBeUndefined();
  expect(bounceMap([lamp, { ...lamp, bounce: 0 }])).toBeUndefined();
  const map = bounceMap([{ ...lamp, bounce: 0.25 }])!, sharp = poolMap([lamp], BOUNCE_FINE)!;
  expect([map.across, map.down, map.low, map.size]).toEqual([sharp.across, sharp.down, sharp.low, sharp.size]);
  const at = (from: typeof map, x: number, z: number): number[] => {
    const square = from.size[0] / from.across, i = Math.floor((x - from.low[0]) / square), j = Math.floor((z - from.low[1]) / square);
    return Array.from(from.data.slice((j * from.across + i) * 4, (j * from.across + i) * 4 + 4));
  };
  // Under the lamp: less than a quarter of what falls there (it is spread), and more than a tenth; in the lamp's colour.
  const under = at(map, 10, 20), falls = at(sharp, 10, 20);
  expect(under[0]).toBeLessThan(falls[0] * 0.25);
  expect(under[0]).toBeGreaterThan(falls[0] * 0.1);
  expect(under[1] / under[0]).toBeCloseTo(0.5, 5);
  expect(under[2] / under[0]).toBeCloseTo(0.25, 5);
  // Nothing is made or lost by the spreading: all of it together is a quarter of all that falls.
  const all = (from: typeof map) => { let sum = 0; for (let i = 0; i < from.data.length; i += 4) sum += from.data[i]; return sum; };
  expect(all(map) / all(sharp)).toBeCloseTo(0.25, 2);
  // It falls away more gently than the pool does: ten steps out there is more of it, for what there was under the lamp.
  expect(at(map, 20, 20)[0] / under[0]).toBeGreaterThan(at(sharp, 20, 20)[0] / falls[0]);
  // And the lanterns' height is known wherever any of it lies.
  expect(under[3]).toBeCloseTo(5, 5);
  expect(at(map, 20, 20)[3]).toBeCloseTo(5, 5);
  // Two lamps, one of which gives twice as much back: twice as much under it.
  const two = bounceMap([{ ...lamp, bounce: 0.2 }, { ...lamp, at: [90, 5, 20], bounce: 0.4 }])!;
  expect(at(two, 90, 20)[0] / at(two, 10, 20)[0]).toBeCloseTo(2, 1);
  expect(poolLight(lamp, POOL_HANGS, 0)).toBeGreaterThan(0);
});

test('a scene reads it on every lit surface, from the lamps at places that say bounce, few or many', () => {
  const scene = (bounce: string) => value(evaluateFrame(value(compileScene({ path: 'memory', text: [
    'add /geo/lamp attributeSet', 'set points [{"position":[0,5,0],"kind":"spot","aim":[0,-1,0],"cone":88,"penumbra":1,"range":32' + bounce + '},{"position":[30,5,0],"kind":"spot","aim":[0,-1,0],"cone":88,"range":32' + bounce + '}]', 'set attributes []',
    'add light', 'name lamps', 'light point', 'light intensity 20', 'connect /geo/lamp/points /obj/lamps/points', 'add cube'].join('\n') })), 0));
  const eye = new PerspectiveCamera(45, 16 / 9, 0.1, 500);
  eye.position.set(0, 2, 10);
  eye.updateMatrixWorld();
  const boxOf = (bounce: string): Vector4 => {
    const adapter = new Constructive3DThreeScene();
    adapter.applyFrameSnapshot(scene(bounce));
    adapter.scene.updateMatrixWorld(true);
    adapter.scene.onBeforeRender(undefined as never, adapter.scene, eye, undefined as never, undefined as never, undefined as never);
    let mesh: Mesh | undefined;
    adapter.scene.traverse(object => { if (!mesh && (object as Mesh).isMesh && !object.name.startsWith('@')) mesh = object as Mesh; });
    const material = mesh!.material as MeshStandardMaterial;
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <common>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <lights_fragment_end>' };
    material.onBeforeCompile(shader as never, undefined as never);
    expect(shader.fragmentShader).toContain('uniform sampler2D constructive3dBounceMap;');
    expect(shader.fragmentShader).toContain('reflectedLight.indirectDiffuse += constructive3dBounce.rgb * constructive3dBounceTakes / (1.0 + constructive3dBounceHigh * constructive3dBounceHigh) * BRDF_Lambert(material.diffuseColor);');
    return shader.uniforms.constructive3dBounceBox.value as Vector4;
  };
  // Two lamps that say bounce: the map lies over both, a little past the reach of each.
  const box = boxOf(',"bounce":0.25');
  expect(box.x).toBeLessThan(-30);
  expect(1 / box.z).toBeGreaterThan(90);
  expect(box.w).toBeGreaterThan(0);
  // Lamps that say none: no map, and nothing is read.
  expect(boxOf('').toArray()).toEqual([0, 0, 0, 0]);
});
