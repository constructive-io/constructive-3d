import { MeshPhysicalMaterial, ShaderChunk } from 'three';

import { clearGlass, GLASS_GLINT, LAMP_GLINT, lampGlintCapped, surfaceDetail, windowGlass } from '../dist/index.js';

const SUN = '#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )';
const lit = (): { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string } =>
  ({ uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>', fragmentShader: '#include <common>\n#include <normal_fragment_maps>\n#include <lights_physical_fragment>\n#include <lights_fragment_begin>\n#include <lights_fragment_end>' });

test('no lamp glints brighter than a glint, at any hour: the lamps are cut as the last of them is counted, and the sun is left', () => {
  const capped = lampGlintCapped('#include <lights_fragment_begin>', 0.12);
  const cut = 'reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.12));';
  // Once, after the last lamp (point lights, then spot lights) and before the sun.
  expect(capped.split(cut)).toHaveLength(2);
  expect(capped.indexOf(cut)).toBeGreaterThan(capped.indexOf('getSpotLightInfo( spotLight, geometryPosition, directLight );'));
  expect(capped.indexOf(cut)).toBeGreaterThan(capped.indexOf('getPointLightInfo( pointLight, geometryPosition, directLight );'));
  expect(capped.indexOf(cut)).toBeLessThan(capped.indexOf(SUN));
  expect(capped.indexOf(cut)).toBeLessThan(capped.indexOf('getDirectionalLightInfo( directionalLight, directLight );'));
  // A clear coat's glint with it, where there is one.
  expect(capped).toContain('#ifdef USE_CLEARCOAT\n  clearcoatSpecularDirect = min(clearcoatSpecularDirect, vec3(0.12));\n#endif\n' + SUN);
  // The rest of the lights are as three.js has them, and a shader already written out is cut the same.
  expect(capped.replace(cut + '\n#ifdef USE_CLEARCOAT\n  clearcoatSpecularDirect = min(clearcoatSpecularDirect, vec3(0.12));\n#endif\n', '')).toBe(ShaderChunk.lights_fragment_begin);
  expect(lampGlintCapped(ShaderChunk.lights_fragment_begin, 0.12)).toBe(capped);
  // It does not go by how dark it is: at dusk the lamps are lit and the sky is not yet dark.
  expect(capped).not.toMatch(/Night/);

  expect([LAMP_GLINT, GLASS_GLINT]).toEqual([0.12, 0.3]);
  // A car's coat and its plate.
  const car = new MeshPhysicalMaterial(), painted = lit();
  surfaceDetail(car, { surface: 'paint' });
  car.onBeforeCompile(painted as never, undefined as never);
  expect(painted.fragmentShader).toContain('reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.12));');
  expect(painted.fragmentShader).not.toMatch(/c3dDetailNight|mix\(1000\.0/);
  expect(painted.uniforms.c3dDetailNight).toBeUndefined();
  // A car's glass, and a window's.
  const screen = new MeshPhysicalMaterial(), clear = lit();
  clearGlass(screen);
  screen.onBeforeCompile(clear as never, undefined as never);
  expect(clear.fragmentShader).toContain('reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.30));');
  expect(clear.fragmentShader).not.toMatch(/c3dWindowNight|mix\(1000\.0/);
  const pane = new MeshPhysicalMaterial(), glazed = lit();
  windowGlass(pane, { fine: true });
  pane.onBeforeCompile(glazed as never, undefined as never);
  expect(glazed.fragmentShader).toContain('reflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.30));');
  expect(glazed.fragmentShader).not.toMatch(/mix\(1000\.0/);
  // A road is not cut: a wet street's streak of lamplight is a lamp's glint.
  const road = new MeshPhysicalMaterial(), ground = lit();
  surfaceDetail(road, {});
  road.onBeforeCompile(ground as never, undefined as never);
  expect(ground.fragmentShader).not.toContain('min(reflectedLight.directSpecular, vec3(');
});
