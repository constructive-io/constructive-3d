import { compileScene, evaluateFrame, lampsOn, type Result } from '@constructive-3d/core';
import { Color, MeshPhysicalMaterial } from 'three';

import { Constructive3DThreeScene, duskGlow, lampsLit, LENS_DEEP, lensGlow, lensGlowOf, lensPasses, patchMaterialShader, shareLensGlow, surfaceDetail, syncMaterialShaderPatches } from '../dist/index.js';

const shader = () => ({
  uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <common>\n#include <begin_vertex>\n#include <project_vertex>',
  fragmentShader: '#include <common>\n#include <emissivemap_pars_fragment>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>\n#include <lights_physical_pars_fragment>\n#include <lights_fragment_end>',
});

test('glass of a deep colour passes a lamp in its own colour, and pale glass passes all of it', () => {
  // The pale glass of a street lamp: all of the lamp, whichever way its colour is written.
  expect(lensPasses([1, 0.945, 0.784])).toEqual([1, 1, 1]);
  expect(lensPasses([1, 0.88, 0.58])).toEqual([1, 1, 1]);
  expect(lensPasses([0.9, 0.9, 0.9])).toEqual([1, 1, 1]);
  expect(lensPasses([0, 0, 0])).toEqual([1, 1, 1]);
  // The lenses of a signal: their own colour, the strongest part of it whole.
  for (const lens of [[0.184, 0.769, 0.416], [0.941, 0.706, 0.157], [0.878, 0.227, 0.165]]) {
    const passed = lensPasses(lens), most = Math.max(...lens);
    expect(Math.max(...passed)).toBe(1);
    lens.forEach((part, i) => expect(passed[i]).toBeCloseTo(part / most, 1));
  }
  const green = lensPasses([0.184, 0.769, 0.416]);
  expect(green[1]).toBe(1);
  expect(green[0]).toBeLessThan(0.4);
  expect(green[2]).toBeLessThan(0.65);
  // Between the two it comes on by degrees.
  const half = lensPasses([1, 1 - (LENS_DEEP[0] + LENS_DEEP[1]) / 2, 1 - (LENS_DEEP[0] + LENS_DEEP[1]) / 2]);
  expect(half[1]).toBeGreaterThan(1 - (LENS_DEEP[0] + LENS_DEEP[1]) / 2);
  expect(half[1]).toBeLessThan(1);
});

test('a material keeps its glow apart from what else it gives off, and filters only the glow', () => {
  const material = new MeshPhysicalMaterial({ vertexColors: true }), glow = lensGlow(material), made = shader();
  expect(lensGlow(material)).toBe(glow);
  expect(lensGlowOf(material)).toBe(glow);
  expect(lensGlowOf(new MeshPhysicalMaterial())).toBeUndefined();
  material.onBeforeCompile(made as never, undefined as never);
  expect(made.uniforms.c3dLensGlow).toBe(glow);
  expect(made.fragmentShader).toContain('#include <emissivemap_pars_fragment>\nuniform vec3 c3dLensGlow;');
  // Only where the mesh has colours, and only the glow: what is added is the glow, less the glow, through the lens.
  expect(made.fragmentShader).toMatch(/#include <emissivemap_fragment>\s*\{\s*float c3dLensOn = 1\.0;\s*vec3 c3dLensPass = vec3\(1\.0\);\s*#ifdef USE_COLOR[\s\S]*c3dLensPass = mix\(vec3\(1\.0\), vColor\.rgb \/ max\(c3dLensMost, 1\.0e-4\), c3dLensDeep\);[\s\S]*#endif\s*totalEmissiveRadiance \+= c3dLensGlow \* \(c3dLensPass \* c3dLensOn - 1\.0\);/);
  expect(made.fragmentShader).toContain(`smoothstep(${LENS_DEEP[0].toFixed(2)}, ${LENS_DEEP[1].toFixed(2)},`);
  expect(material.customProgramCacheKey()).toContain('constructive-3d-lens');
  // A copy of it has the same glow.
  const copy = material.clone();
  shareLensGlow(material, copy);
  expect(lensGlowOf(copy)).toBe(glow);
});

test('nothing sways that glows, says what it is made of, or is paint or glass: only what may be a leaf', () => {
  // A leaf is known by its green. The green lens of a signal is green and is not a leaf.
  const lit = new MeshPhysicalMaterial({ vertexColors: true }), glow = lensGlow(lit), made = shader();
  surfaceDetail(lit);
  lit.onBeforeCompile(made as never, undefined as never);
  expect(made.uniforms.c3dDetailGlow).toBe(glow);
  expect(made.vertexShader).toContain('uniform vec3 c3dDetailGlow;');
  expect(made.vertexShader).toContain('float c3dDetailStill = step(c3dDetailGlow.r + c3dDetailGlow.g + c3dDetailGlow.b, 0.0) * step(c3dFinish, 0.5);');
  expect(made.vertexShader).toMatch(/float c3dDetailSway = c3dDetailGreen \* min\(max\(position\.y, 0\.0\), 12\.0\) \* 0\.012 \* c3dDetailStill;/);
  // A material with no glow of its own is given none.
  const plain = new MeshPhysicalMaterial(), other = shader();
  surfaceDetail(plain);
  plain.onBeforeCompile(other as never, undefined as never);
  expect((other.uniforms.c3dDetailGlow.value as Color).toArray()).toEqual([0, 0, 0]);
  // Paint and glass never sway.
  for (const surface of ['paint', 'glass'] as const) {
    const hard = new MeshPhysicalMaterial(), built = shader();
    surfaceDetail(hard, { surface });
    hard.onBeforeCompile(built as never, undefined as never);
    expect(built.vertexShader).toContain('float c3dDetailStill = 0.0;');
  }
});

test('a copy of a material with a glow has its patches by name, so one given to both is written once', () => {
  // A part drawn in fine detail is drawn with a copy of its object's material. What draws the picture (ambient
  // occlusion, say) then patches every material it finds, the first and the copy alike. A copy that was handed the
  // first one's patched hook had such a patch written into its shader twice, would not compile, and was not drawn.
  const first = new MeshPhysicalMaterial({ vertexColors: true }), glow = lensGlow(first), copy = first.clone();
  syncMaterialShaderPatches(first, copy);
  shareLensGlow(first, copy);
  for (const material of [first, copy]) patchMaterialShader(material, 'later', made => { made.fragmentShader += '\nLATER'; });
  const made = shader();
  copy.onBeforeCompile(made as never, undefined as never);
  expect(made.fragmentShader.split('LATER')).toHaveLength(2);
  expect(made.fragmentShader.split('uniform vec3 c3dLensGlow;')).toHaveLength(2);
  expect(made.uniforms.c3dLensGlow).toBe(glow);
  expect(copy.customProgramCacheKey()).toBe(first.customProgramCacheKey());
});

test('the lit part of a lamp that comes on at dusk glows by how far such lamps are on', () => {
  const copied = <T extends MeshPhysicalMaterial>(material: T): T => {
    const own = material.clone() as T;
    syncMaterialShaderPatches(material, own);
    return own;
  };
  const first = new MeshPhysicalMaterial({ vertexColors: true }), glow = lensGlow(first), lamp = duskGlow(first, copied);
  // A copy, kept, with the same glow; the first is as it was.
  expect(lamp).not.toBe(first);
  expect(duskGlow(first, copied)).toBe(lamp);
  expect(lensGlowOf(lamp)).toBe(glow);
  const plain = shader(), lit = shader();
  first.onBeforeCompile(plain as never, undefined as never);
  lamp.onBeforeCompile(lit as never, undefined as never);
  expect(plain.fragmentShader).toContain('float c3dLensOn = 1.0;');
  expect(plain.uniforms.c3dLampsLit).toBeUndefined();
  expect(lit.fragmentShader).toContain('uniform float c3dLampsLit;');
  expect(lit.fragmentShader).toContain('float c3dLensOn = c3dLampsLit;');
  expect(lit.uniforms.c3dLampsLit).toBe(lampsLit);
  expect(lamp.customProgramCacheKey()).not.toBe(first.customProgramCacheKey());
  // A material with no glow has none to switch.
  const bare = new MeshPhysicalMaterial();
  expect(duskGlow(bare, copied)).toBe(bare);
});

test('the scene says how far on such lamps are, by its sun: off at golden hour, on at night, on with no clock', () => {
  const value = <T>(result: Result<T>): T => {
    if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
    return result.value;
  };
  const adapter = new Constructive3DThreeScene();
  const at = (when?: string) => {
    const frame = value(evaluateFrame(value(compileScene({ path: 'memory', text: (when ? `world origin 37.7749 -122.4194 10\nworld timezone America/Los_Angeles\nworld datetime 2026-06-15T${when}-07:00\n` : '') + 'add null\n' })), 0));
    adapter.applyFrameSnapshot(frame);
    return frame.world?.sun?.elevation;
  };
  at('19:55:00');
  expect(lampsLit.value).toBe(0);
  const dusk = at('20:46:00')!;
  expect(lampsLit.value).toBeCloseTo(lampsOn(dusk), 9);
  expect(lampsLit.value).toBeGreaterThan(0);
  expect(lampsLit.value).toBeLessThan(1);
  at('23:30:00');
  expect(lampsLit.value).toBe(1);
  at('13:00:00');
  expect(lampsLit.value).toBe(0);
  at();
  expect(lampsLit.value).toBe(1);
});
