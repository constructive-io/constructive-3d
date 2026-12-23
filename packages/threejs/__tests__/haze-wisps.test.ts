import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';
import { type IUniform, type Material, type Mesh, type Points, type ShaderMaterial, type Vector2 } from 'three';

import {
  Constructive3DThreeScene, gridNumber, HAZE_DRIFT, HAZE_WISP, HAZE_WISP_CHURN, HAZE_WISP_FINE, HAZE_WISP_FLAT, HAZE_WISP_LEAST, HAZE_WISP_PLACES, HAZE_WISP_REACH, hazeWispAt, hazeWispNoise,
  hazeWisps, hazeWispsShader, lampGlowShader,
} from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const drawn = (time: number, ...lines: string[]): Constructive3DThreeScene => {
  const three = new Constructive3DThreeScene();
  three.applyFrameSnapshot(value(evaluateFrame(value(compileScene({ path: 'memory', text: lines.join('\n') })), time)));
  return three;
};

test('the noise the wisps are made of is the same wherever it is worked out: the numbers of the whole places, smoothed between', () => {
  for (const [x, y, z] of [[0, 0, 0], [3, -2, 7], [-11, 4, -5]]) expect(hazeWispNoise(x, y, z)).toBe(gridNumber(x, y, z));
  // Half way between two places along one line: half of each.
  expect(hazeWispNoise(3.5, -2, 7)).toBeCloseTo((gridNumber(3, -2, 7) + gridNumber(4, -2, 7)) / 2, 12);
  // No step at a whole place.
  expect(hazeWispNoise(3 - 1e-9, -2, 7)).toBeCloseTo(hazeWispNoise(3 + 1e-9, -2, 7), 6);
  let low = 1, high = 0;
  for (let i = 0; i < 2000; i++) { const n = hazeWispNoise(i * 0.37, i * 0.11 - 40, i * 0.23 + 9); low = Math.min(low, n); high = Math.max(high, n); }
  expect(low).toBeGreaterThanOrEqual(0);
  expect(high).toBeLessThan(1);
});

test('a wisp is fog from a fifth of what there is over all to as much again over it, and 1 over all', () => {
  let sum = 0, low = Infinity, high = -Infinity;
  const count = 20000;
  for (let i = 0; i < count; i++) {
    const wisp = hazeWispAt([i * 1.93 - 300, (i % 40) * 0.7, i * 2.71 + 50], 0, HAZE_DRIFT);
    sum += wisp; low = Math.min(low, wisp); high = Math.max(high, wisp);
  }
  expect(sum / count).toBeGreaterThan(0.93);
  expect(sum / count).toBeLessThan(1.07);
  expect(low).toBeGreaterThanOrEqual(HAZE_WISP_LEAST);
  expect(high).toBeLessThanOrEqual(2 - HAZE_WISP_LEAST);
  // Both ends are met: there are thin places and thick ones.
  expect(low).toBeLessThan(HAZE_WISP_LEAST + 0.05);
  expect(high).toBeGreaterThan(2 - HAZE_WISP_LEAST - 0.05);
  // A wisp is a few units across: a step of a tenth of one changes little, and three wisps off is another fog.
  let near = 0, far = 0;
  for (let i = 0; i < 2000; i++) {
    const at = [i * 3.1, 2, i * 1.7] as const, here = hazeWispAt(at, 0, HAZE_DRIFT);
    near += Math.abs(hazeWispAt([at[0] + HAZE_WISP / 10, at[1], at[2]], 0, HAZE_DRIFT) - here);
    far += Math.abs(hazeWispAt([at[0] + HAZE_WISP * 3, at[1], at[2]], 0, HAZE_DRIFT) - here);
  }
  expect(near).toBeLessThan(far * 0.35);
  // And flatter than it is wide: the same step upward changes more.
  let up = 0, along = 0;
  for (let i = 0; i < 2000; i++) {
    const at = [i * 3.1, (i % 37) * 0.9, i * 1.7] as const, here = hazeWispAt(at, 0, HAZE_DRIFT);
    up += Math.abs(hazeWispAt([at[0], at[1] + 0.6, at[2]], 0, HAZE_DRIFT) - here);
    along += Math.abs(hazeWispAt([at[0] + 0.6, at[1], at[2]], 0, HAZE_DRIFT) - here);
  }
  expect(up).toBeGreaterThan(along * 1.3);
  expect(HAZE_WISP_FLAT).toBeGreaterThan(1);
});

test('wisps go with the air, as the fog\'s patches do, and rise through it as they go', () => {
  const at = [12.5, 3, -40] as const;
  for (const time of [1, 7.5, 60]) {
    expect(hazeWispAt(at, time, HAZE_DRIFT)).toBeCloseTo(hazeWispAt([at[0] + HAZE_DRIFT[0] * time, at[1] + HAZE_WISP_CHURN * time, at[2] + HAZE_DRIFT[1] * time], 0, HAZE_DRIFT), 9);
  }
  // In ten seconds the fog at a place is another fog.
  let changed = 0;
  for (let i = 0; i < 500; i++) changed += Math.abs(hazeWispAt([i * 3.1, 2, i * 1.7], 10, HAZE_DRIFT) - hazeWispAt([i * 3.1, 2, i * 1.7], 0, HAZE_DRIFT));
  expect(changed / 500).toBeGreaterThan(0.2);
});

test('the shader has the same wisps, looked at in a few places near the eye; with none it works nothing out', () => {
  expect(hazeWisps).toBe(hazeWispsShader(HAZE_DRIFT));
  expect(hazeWisps).toContain(`vec3 p = vec3(at.x + ${HAZE_DRIFT[0]} * time, (at.y + ${HAZE_WISP_CHURN} * time) * ${HAZE_WISP_FLAT.toFixed(1)}, at.z + ${HAZE_DRIFT[1]} * time) / ${HAZE_WISP.toFixed(1)};`);
  expect(hazeWisps).toContain(`* ${HAZE_WISP_FINE} + 19.0);`);
  expect(hazeWisps).toContain(`return ${HAZE_WISP_LEAST} + ${2 - 2 * HAZE_WISP_LEAST} * smoothstep(0.3, 0.7, n);`);
  expect(hazeWisps).toContain('if (wisps.x <= 0.0) return 1.0;');
  expect(hazeWisps).toContain(`float near = min(far, ${HAZE_WISP_REACH.toFixed(1)}), sum = 0.0;`);
  expect(hazeWisps).toContain(`for (int i = 0; i < ${HAZE_WISP_PLACES}; i++)`);
});

test('world haze wisps reaches the fog over every surface, the glow round each lamp, the sky and a layer of cloud', () => {
  const lines = ['world sky on', 'world haze density 0.02', 'world haze height 80', 'add /geo/a mesh', 'set positions [0,0,0,1,0,0,0,1,0]', 'add geo', 'name a', 'connect /geo/a/geometry /obj/a/geometry'];
  const shaderOf = (three: Constructive3DThreeScene): { fragment: string; uniforms: Record<string, IUniform> } => {
    const material = (three.scene.getObjectByName('/obj/a')!.children[0] as Mesh).material as Material;
    const shader = { uniforms: {} as Record<string, IUniform>, vertexShader: '#include <fog_pars_vertex>\n#include <fog_vertex>', fragmentShader: '#include <fog_pars_fragment>\n#include <fog_fragment>' };
    material.onBeforeCompile(shader as never, undefined as never);
    return { fragment: shader.fragmentShader, uniforms: shader.uniforms };
  };
  const wispy = drawn(0, ...lines, 'world haze wisps 0.7'), surface = shaderOf(wispy);
  expect((surface.uniforms.constructive3dHazeWisps as IUniform<Vector2>).value.x).toBe(0.7);
  // The glow round a lamp reads the same wisps.
  expect(surface.uniforms.constructive3dLampWisps).toBe(surface.uniforms.constructive3dHazeWisps);
  // Over a surface: the fog's thickness near the eye, and the town's light in it.
  expect(surface.fragment).toContain('float constructive3dWisp = hazeWispsAlong(cameraPosition, normalize(constructive3dLine), length(constructive3dLine), constructive3dHazeWisps);');
  expect(surface.fragment).toContain(`constructive3dThick *= 1.0 + (constructive3dWisp - 1.0) * min(${HAZE_WISP_REACH.toFixed(1)} / max(length(constructive3dLine), 1e-4), 1.0);`);
  expect(surface.fragment).toContain('* constructive3dGlowTint * constructive3dWisp;');
  // The sky is behind the same fog.
  const sky = (wispy.scene.getObjectByName('@world/sky') as Points).material as ShaderMaterial;
  expect(sky.uniforms.lampWisps).toBe(surface.uniforms.constructive3dHazeWisps);
  expect(sky.fragmentShader).toContain('* fogTint * hazeWispsAlong(cameraPosition, normalize(vec3(dir.x, max(h, 0.012), dir.z)), 1.0e5, lampWisps)');
  // With none said there are none; and they go with the scene's time.
  expect((shaderOf(drawn(0, ...lines)).uniforms.constructive3dHazeWisps as IUniform<Vector2>).value.x).toBe(0);
  const later = new Constructive3DThreeScene(), scene = value(compileScene({ path: 'memory', text: [...lines, 'world haze wisps 0.7'].join('\n') }));
  later.applyFrameSnapshot(value(evaluateFrame(scene, 48)));
  expect(later.haze.wisps.value.y).toBeGreaterThan(0);
  expect(later.haze.wisps.value.y).toBe(later.haze.patches.value.y);
});

test('a lamp\'s glow is where the wisps are seen: the fog at two places on the line of sight, where it passes the lamp nearest and a little nearer the eye', () => {
  const shader = lampGlowShader('lamp', 'lampGlow');
  expect(shader).toContain('uniform vec2 lampWisps;');
  expect(shader).toContain('if (lampWisps.x > 0.0) {');
  expect(shader).toContain('float nearest = clamp(along, 0.0, far), nearer = clamp(along - max(1.5 * off, 1.0), 0.0, far);');
  expect(shader).toContain('wisp = mix(1.0, 0.5 * (hazeWispAt(eye + way * nearest, lampWisps.y) + hazeWispAt(eye + way * nearer, lampWisps.y)), lampWisps.x);');
  expect(shader).toContain('glow += light * (soft * air * share * wisp * (');
});
