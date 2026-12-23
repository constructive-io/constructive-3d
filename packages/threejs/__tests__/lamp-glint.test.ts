import { MeshPhysicalMaterial, ShaderChunk } from 'three';

import { clearGlass, dippedGlintPressed, GLASS_GLINT, LAMP_GLINT, lampGlintCapped, lampGlintPressed, ROAD_GLINT, surfaceDetail, windowGlass } from '../dist/index.js';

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

test('a dry road gives back of the lamps a sheen and not a patch of white: their glint is pressed, in their colour, and a wet road is left', () => {
  const pressed = lampGlintPressed('#include <lights_fragment_begin>', 0.03, 'c3dDetailTar * (1.0 - c3dDetailDamp)');
  const press = 'if (c3dGlintIs > 0.0) reflectedLight.directSpecular *= mix(1.0, 0.030 * log(1.0 + c3dGlintIs / 0.030) / c3dGlintIs, clamp(c3dDetailTar * (1.0 - c3dDetailDamp), 0.0, 1.0));';
  // Once, after the last lamp and before the sun, whose glint is as it was.
  expect(pressed.split(press)).toHaveLength(2);
  expect(pressed.indexOf(press)).toBeGreaterThan(pressed.indexOf('getSpotLightInfo( spotLight, geometryPosition, directLight );'));
  expect(pressed.indexOf(press)).toBeLessThan(pressed.indexOf(SUN));
  // By its strongest colour, so a warm lamp's sheen is warm: every colour is made less by the same share.
  expect(pressed).toContain('float c3dGlintIs = max(reflectedLight.directSpecular.r, max(reflectedLight.directSpecular.g, reflectedLight.directSpecular.b));');
  // What it comes to: less than it was, never less for more, and growing ever more slowly. A glint a hundred times
  // ROAD_GLINT, which is a patch of white, is given back as under five times it.
  const given = (glint: number): number => ROAD_GLINT * Math.log(1 + glint / ROAD_GLINT);
  let before = 0;
  for (let glint = 0.001; glint < 20; glint *= 1.3) { expect(given(glint)).toBeLessThan(glint); expect(given(glint)).toBeGreaterThan(before); before = given(glint); }
  expect(given(ROAD_GLINT * 0.05) / (ROAD_GLINT * 0.05)).toBeGreaterThan(0.97);
  expect(given(ROAD_GLINT * 100)).toBeLessThan(ROAD_GLINT * 5);
  expect(ROAD_GLINT).toBeLessThan(LAMP_GLINT);
  // The detail of a surface has it for whatever is road and dry; paint is cut as it was, and glass has its own.
  const shaderOf = (surface?: 'paint' | 'glass') => { const material = new MeshPhysicalMaterial({ vertexColors: true }), shader = lit(); surfaceDetail(material, surface ? { surface } : {}); material.onBeforeCompile(shader as never, undefined as never); return shader.fragmentShader; };
  const road = `mix(1.0, ${ROAD_GLINT.toFixed(3)} * log(1.0 + c3dGlintIs / ${ROAD_GLINT.toFixed(3)}) / c3dGlintIs, clamp(c3dDetailTar * (1.0 - c3dDetailDamp), 0.0, 1.0))`;
  expect(shaderOf()).toContain(road);
  expect(shaderOf()).not.toContain(`min(reflectedLight.directSpecular, vec3(${LAMP_GLINT.toFixed(2)}))`);
  expect(shaderOf('paint')).not.toContain('c3dGlintIs');
  expect(shaderOf('paint')).toContain(`min(reflectedLight.directSpecular, vec3(${LAMP_GLINT.toFixed(2)}))`);
  expect(shaderOf('glass')).not.toContain('c3dGlintIs');

  // A wet road mirrors the headlamp itself, so of a dipped beam it too gives back only the sheen: each dipped
  // beam's own glint is pressed as it is counted, where the road is wet. Other lamps on a wet road are as they were.
  const own = dippedGlintPressed('#include <lights_fragment_begin>', 0.03, 'c3dDetailTar * c3dDetailDamp');
  const spot = own.indexOf('getSpotLightInfo( spotLight, geometryPosition, directLight );'), counted = own.indexOf('RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );', spot);
  const was = own.indexOf('c3dBeamWas = reflectedLight.directSpecular;'), beam = own.indexOf('if ( spotLight.decay < 0.0 ) {');
  // What the lamps before it gave is noted before the spot is counted, and its own share worked out after.
  expect(own.split('vec3 c3dBeamWas = vec3( 0.0 );')).toHaveLength(2);
  expect(own.indexOf('vec3 c3dBeamWas = vec3( 0.0 );')).toBeLessThan(own.indexOf('#pragma unroll_loop_start', own.indexOf('SpotLight spotLight;')));
  expect(was).toBeGreaterThan(0);
  expect(was).toBeLessThan(spot);
  expect(beam).toBeGreaterThan(counted);
  expect(beam).toBeLessThan(own.indexOf('#pragma unroll_loop_end', counted));
  expect(own).toContain('vec3 c3dBeamOwn = reflectedLight.directSpecular - c3dBeamWas;');
  expect(own).toContain('reflectedLight.directSpecular = c3dBeamWas + c3dBeamOwn * mix( 1.0, 0.030 * log( 1.0 + c3dBeamIs / 0.030 ) / c3dBeamIs, clamp( c3dDetailTar * c3dDetailDamp, 0.0, 1.0 ) );');
  // (Nothing is declared in the loop, which three.js writes out once for each light.)
  expect(own.slice(own.indexOf('#pragma unroll_loop_start', own.indexOf('SpotLight spotLight;')), own.indexOf('#pragma unroll_loop_end', counted)).replace(/\{[^{}]*\}/g, '')).not.toMatch(/\b(vec3|float) c3dBeam/);
  // Done twice it is done once, and the two go together on a surface: dry by all the lamps, wet by the beams.
  expect(dippedGlintPressed(own, 0.03, 'c3dDetailTar * c3dDetailDamp')).toBe(own);
  // (Of all that lies flat: a wet street, and the paint of a crossing wet or dry. Dry asphalt has it from the first.)
  expect(shaderOf()).toContain('clamp( smoothstep(0.8, 0.97, c3dDetailFacing.y) * (1.0 - c3dDetailTar * (1.0 - c3dDetailDamp)), 0.0, 1.0 )');
  expect(shaderOf('paint')).not.toContain('c3dBeamWas');
});
