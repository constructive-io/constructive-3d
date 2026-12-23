import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';
import { type IUniform, type Material, type Mesh, type ShaderMaterial, Vector2, Vector3 } from 'three';

import { Constructive3DThreeScene, farLightMaterial, gridNumber, HAZE_DRIFT, HAZE_PATCH, HAZE_PATCH_FAR, HAZE_PATCH_LEAST, HAZE_PATCH_PLACES, hazePatches, hazePatchOf } from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const drawn = (...lines: string[]): Constructive3DThreeScene => {
  const three = new Constructive3DThreeScene();
  three.applyFrameSnapshot(value(evaluateFrame(value(compileScene({ path: 'memory', text: lines.join('\n') })), 0)));
  return three;
};

/** The shader's working, here: the same noise, the same places along a way. */
const fract = (x: number) => x - Math.floor(x);
const hash = (x: number, y: number) => gridNumber(x, y, 0x85ebca6b | 0);
const noise = (x: number, y: number) => {
  const ix = Math.floor(x), iy = Math.floor(y), fx = fract(x), fy = fract(y), sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
};
const patchAt = (x: number, z: number, time = 0) => {
  const px = x / HAZE_PATCH + HAZE_DRIFT[0] / HAZE_PATCH * time, pz = z / HAZE_PATCH + HAZE_DRIFT[1] / HAZE_PATCH * time;
  return hazePatchOf(0.62 * noise(px, pz) + 0.38 * noise(px * 2.3 + 17, pz * 2.3 + 17));
};
const along = (from: [number, number], to: [number, number], patches: number, time = 0) => {
  if (patches <= 0) return 1;
  const far = Math.hypot(to[0] - from[0], to[1] - from[1]), near = Math.min(far, HAZE_PATCH_FAR);
  let sum = 0;
  for (let i = 0; i < HAZE_PATCH_PLACES; i++) {
    const t = near * (i + 0.5) / HAZE_PATCH_PLACES / far;
    sum += patchAt(from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t, time);
  }
  return 1 + (sum / HAZE_PATCH_PLACES - 1) * patches * near / far;
};

test('ground fog lies in patches: nearly none in one place and nearly twice as much in the next, and as much over all', () => {
  expect(hazePatchOf(0)).toBe(HAZE_PATCH_LEAST);
  expect(hazePatchOf(1)).toBeCloseTo(2 - HAZE_PATCH_LEAST, 9);
  expect(hazePatchOf(0.5)).toBeCloseTo(1, 9);
  // Over a wide stretch of ground it is, taken together, what it would be if it were even: patches move fog about and make none.
  let sum = 0, least = 9, most = 0, count = 0;
  for (let x = -2000; x < 2000; x += 13) for (let z = -2000; z < 2000; z += 13) { const here = patchAt(x, z); sum += here; least = Math.min(least, here); most = Math.max(most, here); count++; }
  expect(sum / count).toBeGreaterThan(0.9);
  expect(sum / count).toBeLessThan(1.1);
  expect(least).toBeLessThan(0.2);
  expect(most).toBeGreaterThan(1.8);
  // A patch is some tens of units across: two places a few steps apart are in the same fog, and two a street apart are not.
  let nearBy = 0, farOff = 0;
  for (let i = 0; i < 400; i++) { const x = i * 37.7, z = i * 91.3; nearBy += Math.abs(patchAt(x + 5, z) - patchAt(x, z)) / 400; farOff += Math.abs(patchAt(x + 150, z) - patchAt(x, z)) / 400; }
  expect(nearBy).toBeLessThan(0.15);
  expect(farOff).toBeGreaterThan(0.4);
  // And it goes with the air: in a minute a patch has gone most of its width.
  expect(patchAt(100, 40, 60)).toBeCloseTo(patchAt(100 + HAZE_DRIFT[0] * 60, 40 + HAZE_DRIFT[1] * 60, 0), 9);
  expect(Math.hypot(...HAZE_DRIFT) * 60).toBeGreaterThan(HAZE_PATCH / 2);
});

test('a way through patchy fog has more of it or less; even fog is as it was; and a long way is as the fog is over all', () => {
  // Even: nothing is changed.
  expect(along([0, 0], [80, 0], 0)).toBe(1);
  expect(hazePatches).toContain('if (patches.x <= 0.0) return 1.0;');
  // Down one street there is more fog than down another.
  const ways = Array.from({ length: 60 }, (_, i) => along([0, 0], [90 * Math.cos(i * 0.105), 90 * Math.sin(i * 0.105)], 1));
  expect(Math.max(...ways) - Math.min(...ways)).toBeGreaterThan(0.5);
  // Half as uneven, half as far from even.
  for (let i = 0; i < 60; i += 7) expect(along([0, 0], [90 * Math.cos(i * 0.105), 90 * Math.sin(i * 0.105)], 0.5) - 1).toBeCloseTo((ways[i] - 1) / 2, 9);
  // A way many patches long is nearer the fog over all than a short one: only its first part is looked at.
  const spread = (far: number) => { const all = Array.from({ length: 60 }, (_, i) => along([0, 0], [far * Math.cos(i * 0.105), far * Math.sin(i * 0.105)], 1)); return Math.max(...all) - Math.min(...all); };
  expect(spread(4000)).toBeLessThan(spread(90) / 4);
  // The shader looks at the same places.
  expect(hazePatches).toContain(`float far = distance(start.xz, end.xz), near = min(far, ${HAZE_PATCH_FAR.toFixed(1)}), sum = 0.0;`);
  expect(hazePatches).toContain(`for (int i = 0; i < ${HAZE_PATCH_PLACES}; i++) sum += hazePatchAt(start.xz + way * near * (float(i) + 0.5) / ${HAZE_PATCH_PLACES}.0, patches.y);`);
  expect(hazePatches).toContain(`return ${HAZE_PATCH_LEAST.toFixed(2)} + ${(2 - 2 * HAZE_PATCH_LEAST).toFixed(2)} * smoothstep(0.3, 0.7, n);`);
});

test('world haze patches reaches what is drawn through the haze: every surface and the lamps far down the street', () => {
  const scene = (patches: string[]) => drawn('world sky on', 'world haze density 0.02', 'world haze height 6', ...patches, 'add /geo/a mesh', 'set positions [0,0,0,1,0,0,0,1,0]', 'add geo', 'name a', 'connect /geo/a/geometry /obj/a/geometry');
  const uniformOf = (three: Constructive3DThreeScene): { fragment: string; patches: IUniform<Vector2> } => {
    const material = (three.scene.getObjectByName('/obj/a')!.children[0] as Mesh).material as Material;
    const shader = { uniforms: {} as Record<string, IUniform>, vertexShader: '#include <fog_pars_vertex>\n#include <fog_vertex>', fragmentShader: '#include <fog_pars_fragment>\n#include <fog_fragment>' };
    material.onBeforeCompile(shader as never, undefined as never);
    return { fragment: shader.fragmentShader, patches: shader.uniforms.constructive3dHazePatches as IUniform<Vector2> };
  };
  const patchy = uniformOf(scene(['world haze patches 0.6']));
  expect(patchy.patches.value.x).toBe(0.6);
  expect(patchy.fragment).toContain('float constructive3dThick = hazePatchesIn(cameraPosition, constructive3dWorldPosition, constructive3dHazePatches, constructive3dHazeHeight, constructive3dHazeBanks);');
  expect(patchy.fragment).toContain('tau *= constructive3dThick;');
  expect(uniformOf(scene([])).patches.value.x).toBe(0);
  // Its patches go with the scene's time.
  const later = new Constructive3DThreeScene();
  later.applyFrameSnapshot(value(evaluateFrame(value(compileScene({ path: 'memory', text: 'world sky on\nworld haze density 0.02\nworld haze patches 1\nadd /geo/a mesh\nset positions [0,0,0,1,0,0,0,1,0]\nadd geo\nname a\nconnect /geo/a/geometry /obj/a/geometry' })), 90)));
  expect(uniformOf(later).patches.value.y).toBeCloseTo(3, 6);
  // The lamps far down a street are dimmed by the same fog.
  const patches = { value: new Vector2(0.6, 0) };
  const lights = farLightMaterial({ density: { value: 0.02 }, height: { value: 6 }, patches, mist: { value: new Vector3() }, lit: { value: 1 }, picture: { value: new Vector2(1600, 900) } }) as ShaderMaterial;
  expect(lights.uniforms.constructive3dHazePatches).toBe(patches);
  expect(lights.vertexShader).toContain('* hazePatchesIn(cameraPosition, at.xyz, constructive3dHazePatches, constructive3dHazeHeight, constructive3dHazeBanks)');
  const even = farLightMaterial({ density: { value: 0.02 }, height: { value: 6 }, mist: { value: new Vector3() }, lit: { value: 1 }, picture: { value: new Vector2(1600, 900) } }) as ShaderMaterial;
  expect((even.uniforms.constructive3dHazePatches.value as Vector2).x).toBe(0);
});
