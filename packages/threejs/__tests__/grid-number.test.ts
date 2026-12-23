import { MeshPhysicalMaterial, MeshStandardMaterial } from 'three';

import {
  cloudShadeFragment, gridNumber, gridNumberShader, hazePatches, lampGlintCapped, lampLightCapped, LENS_GLINT, LENS_LIT, lensGlow, surfaceDetail,
} from '../dist/index.js';

const SUN = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )';
const lit = (): { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string } =>
  ({ uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <emissivemap_pars_fragment>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>\n#include <lights_physical_fragment>\n#include <lights_fragment_begin>\n#include <lights_fragment_end>' });

test('the number of a square of a grid is worked out in whole numbers, so it is the same in every renderer', () => {
  const shader = gridNumberShader('some');
  expect(shader).toContain('highp uint someBits(highp uvec3 v)');
  expect(shader).toContain('float someUnit(highp uvec3 v)');
  expect(shader).toContain('v * 1664525u + 1013904223u');
  // No sine, and nothing else whose last digits a graphics card is free to choose.
  expect(shader).not.toMatch(/sin\(|cos\(|fract\(|pow\(|exp\(/);

  // The same working here: from 0 to 1 and never 1, the same each time it is asked.
  const all: number[] = [];
  for (let y = -60; y < 60; y++) for (let x = -60; x < 60; x++) all.push(gridNumber(x, y));
  expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...all)).toBeLessThan(1);
  expect(gridNumber(7, -3)).toBe(gridNumber(7, -3));
  expect(gridNumber(3, 4)).toBe(gridNumber(3, 4, 0));
  // Even: as many in each tenth as in the next, within what chance gives 14,400 numbers.
  const tenths = Array.from({ length: 10 }, () => 0);
  for (const n of all) tenths[Math.floor(n * 10)]++;
  for (const count of tenths) expect(Math.abs(count - 1440)).toBeLessThan(160);
  const mean = all.reduce((sum, n) => sum + n, 0) / all.length;
  expect(mean).toBeCloseTo(0.5, 1);
  // A square says nothing of the next one, along, across or aslant, nor of the same square asked for another number.
  const together = (other: (x: number, y: number) => number): number => {
    let sum = 0, n = 0;
    for (let y = -60; y < 60; y++) for (let x = -60; x < 60; x++) { sum += (gridNumber(x, y) - 0.5) * (other(x, y) - 0.5); n++; }
    return sum / n * 12;
  };
  expect(Math.abs(together((x, y) => gridNumber(x + 1, y)))).toBeLessThan(0.04);
  expect(Math.abs(together((x, y) => gridNumber(x, y + 1)))).toBeLessThan(0.04);
  expect(Math.abs(together((x, y) => gridNumber(x + 1, y + 1)))).toBeLessThan(0.04);
  expect(Math.abs(together((x, y) => gridNumber(x, y, 1)))).toBeLessThan(0.04);
  expect(Math.abs(together((x, y) => gridNumber(y, x)))).toBeLessThan(0.04);
  expect(together((x, y) => gridNumber(x, y))).toBeCloseTo(1, 1);
});

test('clouds, patches of fog and the grain of the ground are made of it: none of them of the sine of a large number', () => {
  const ground = new MeshPhysicalMaterial(), drawn = lit();
  surfaceDetail(ground, {});
  ground.onBeforeCompile(drawn as never, undefined as never);
  for (const [text, name] of [[cloudShadeFragment, 'cloud'], [hazePatches, 'hazePatch'], [drawn.fragmentShader, 'c3dDetail']] as const) {
    expect(text).toContain(`highp uint ${name}Bits(highp uvec3 v)`);
    expect(text).not.toMatch(/fract\(\s*sin\(/);
    expect(text).not.toContain('43758.5453');
  }
  // Each asks by a square's own whole coordinates.
  expect(cloudShadeFragment).toMatch(/float cloudHash\(vec2 p\) \{\s*highp ivec2 cell = ivec2\(floor\(p\)\);/);
  expect(cloudShadeFragment).toMatch(/float cloudHash3\(vec3 p\) \{\s*highp ivec3 cell = ivec3\(floor\(p \+ 0\.5\)\);/);
  expect(hazePatches).toContain('float hazePatchHash(vec2 p) { highp ivec2 cell = ivec2(floor(p + 0.5));');
  expect(drawn.fragmentShader).toContain('float c3dDetailHash(vec2 p) { highp ivec2 cell = ivec2(floor(p + 0.5));');
});

test('glass that is lit is seen by its own light: the lamps neither light it nor glint in it brighter than a part of that', () => {
  expect([LENS_GLINT, LENS_LIT]).toEqual([0.3, 0.5]);
  // The matt light of the lamps is cut as their glint is: after the last of them and before the sun.
  const matt = lampLightCapped('#include <lights_fragment_begin>', 0.5);
  const cut = 'reflectedLight.directDiffuse = min(reflectedLight.directDiffuse, vec3(0.50));';
  expect(matt.split(cut)).toHaveLength(2);
  expect(matt.indexOf(cut)).toBeGreaterThan(matt.indexOf('getSpotLightInfo( spotLight, geometryPosition, directLight );'));
  expect(matt.indexOf(cut)).toBeLessThan(matt.indexOf(SUN));
  // Either may be cut only where something holds.
  expect(lampLightCapped('#include <lights_fragment_begin>', 0.5, 'lit > 0.0')).toContain('if (lit > 0.0) ' + cut + '\n' + SUN);
  expect(lampGlintCapped('#include <lights_fragment_begin>', 0.3, 'lit > 0.0')).toContain('if (lit > 0.0) {\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.30));');
  expect(lampGlintCapped('#include <lights_fragment_begin>', 0.3, 'lit > 0.0')).toContain('#endif\n}\n' + SUN);

  // A lantern's globe: both, and only where the glass glows.
  const globe = new MeshStandardMaterial({ vertexColors: true }), drawn = lit();
  lensGlow(globe).value.setRGB(2, 1.7, 1.05);
  globe.onBeforeCompile(drawn as never, undefined as never);
  const glows = 'if (max(c3dLensGlow.r, max(c3dLensGlow.g, c3dLensGlow.b)) > 0.0)';
  expect(drawn.fragmentShader).toContain(glows + ' {\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.30));');
  expect(drawn.fragmentShader).toContain(glows + ' reflectedLight.directDiffuse = min(reflectedLight.directDiffuse, vec3(0.50));');
  // The sun still lights it as it did: both come before the sun is counted.
  expect(drawn.fragmentShader.lastIndexOf('min(reflectedLight.directDiffuse')).toBeLessThan(drawn.fragmentShader.indexOf(SUN));
});
