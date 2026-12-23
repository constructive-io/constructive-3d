import { compileScene, evaluateFrame, lampChance, lampsOn, LAMP_APART, LAMPS_ON, LAMPS_WARM, type Result } from '@constructive-3d/core';
import { Color, MeshPhysicalMaterial } from 'three';

import { Constructive3DThreeScene, duskGlow, LAMP_GLASS, lampOnShader, lampsSun, LENS_DARK, LENS_DEEP, LENS_PURE, LENS_THROUGH, lensGlow, lensGlowOf, lensPasses, patchMaterialShader, shareLensGlow, surfaceDetail, syncMaterialShaderPatches } from '../dist/index.js';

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
  // The lenses of a signal: their own colour made purer, and of the strongest part of it what a filter lets through.
  for (const lens of [[0.184, 0.769, 0.416], [0.941, 0.706, 0.157], [0.878, 0.227, 0.165]]) {
    const passed = lensPasses(lens), most = Math.max(...lens);
    expect(Math.max(...passed)).toBeCloseTo(LENS_THROUGH, 9);
    lens.forEach((part, i) => expect(passed[i]).toBeCloseTo((part / most) ** LENS_PURE * LENS_THROUGH, 9));
    // Purer: each weaker part is a smaller share of the strongest than it is in the paint.
    lens.forEach((part, i) => { if (part < most) expect(passed[i] / LENS_THROUGH).toBeLessThan(part / most); });
  }
  // A green lens is green and not mint: its red a tenth of its green, its blue under four tenths. And it is not as
  // bright as a bare lamp, so a camera set for the night does not burn it white.
  const green = lensPasses([0.184, 0.769, 0.416]);
  expect(green[0] / green[1]).toBeLessThan(0.11);
  expect(green[2] / green[1]).toBeLessThan(0.4);
  expect(LENS_PURE).toBeGreaterThan(1);
  expect(LENS_THROUGH).toBeLessThan(0.5);
  expect(LENS_THROUGH).toBeGreaterThan(0.2);
  // To light from outside a lens is dark glass: a street lamp beside it does not wash it pale.
  expect(LENS_DARK).toBeLessThan(0.2);
  // Between the two it comes on by degrees.
  const half = lensPasses([1, 1 - (LENS_DEEP[0] + LENS_DEEP[1]) / 2, 1 - (LENS_DEEP[0] + LENS_DEEP[1]) / 2]);
  expect(half[1]).toBeGreaterThan(lensPasses([1, 0.2, 0.2])[1]);
  expect(half[1]).toBeLessThan(1);
  expect(half[0]).toBeGreaterThan(LENS_THROUGH);
  expect(half[0]).toBeLessThan(1);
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
  expect(made.fragmentShader).toMatch(/#include <emissivemap_fragment>\s*\{\s*float c3dLensOn = 1\.0;\s*vec3 c3dLensPass = vec3\(1\.0\);\s*#ifdef USE_COLOR[\s\S]*c3dLensPass = mix\(vec3\(1\.0\), pow\(max\(vColor\.rgb, vec3\(0\.0\)\) \/ max\(c3dLensMost, 1\.0e-4\), vec3\(1\.60\)\) \* 0\.35, c3dLensDeep\);[\s\S]*#endif\s*totalEmissiveRadiance \+= c3dLensGlow \* \(c3dLensPass \* c3dLensOn - 1\.0\);/);
  expect(made.fragmentShader).toContain(`smoothstep(${LENS_DEEP[0].toFixed(2)}, ${LENS_DEEP[1].toFixed(2)},`);
  // And where it glows, a lens gives back little of the light that falls on it.
  expect(made.fragmentShader).toContain(`diffuseColor.rgb *= mix(1.0, ${LENS_DARK.toFixed(2)}, c3dLensDeep * step(1.0e-5, max(c3dLensGlow.r, max(c3dLensGlow.g, c3dLensGlow.b))));`);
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
  expect(plain.uniforms.c3dLampsSun).toBeUndefined();
  expect(lit.fragmentShader).toContain('uniform float c3dLampsSun;');
  // (The glass is looked at and the pool looked by: it comes on as its lamp's light squared, dull while the pool is nothing yet.)
  expect(lit.fragmentShader).toContain('float c3dLensOn = pow(c3dLampOn(c3dLampAt, c3dLampsSun), 2.00);');
  expect(LAMP_GLASS).toBe(2);
  expect(lit.fragmentShader).toContain(lampOnShader);
  expect(lit.uniforms.c3dLampsSun).toBe(lampsSun);
  // With a chance of its own it does not go by where it stands: every copy comes on together, among the first of
  // the lamps (0) or the last (1). The lamps of a car, which drives from one street lamp's place to the next.
  const early = duskGlow(first, copied, 0), late = duskGlow(first, copied, 1), driven = shader();
  expect(early).not.toBe(lamp);
  expect(late).not.toBe(early);
  expect(duskGlow(first, copied, 0)).toBe(early);
  expect(duskGlow(first, copied, -3)).toBe(early);
  expect(lensGlowOf(early)).toBe(glow);
  early.onBeforeCompile(driven as never, undefined as never);
  expect(driven.fragmentShader).toContain('float c3dLensOn = pow(c3dLampOnBy(0.0000, c3dLampsSun), 2.00);');
  expect(driven.fragmentShader).not.toContain('c3dLampOn(c3dLampAt, c3dLampsSun)');
  expect(lampOnShader).toContain('float c3dLampOnBy(float chance, float sun)');
  expect(lampOnShader).toMatch(/float c3dLampOn\(vec2 place, float sun\) \{[^}]*return c3dLampOnBy\(/);
  // Where on the ground a lantern is, is where its own matrix puts it: each of many copies comes on at its own moment.
  expect(lit.vertexShader).toContain('varying vec2 c3dLampAt;');
  expect(lit.vertexShader).toMatch(/#ifdef USE_INSTANCING\s*c3dLampPlace = instanceMatrix \* c3dLampPlace;\s*#endif\s*c3dLampAt = \(modelMatrix \* c3dLampPlace\)\.xz;/);
  expect(plain.vertexShader).not.toContain('c3dLampAt');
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
  // The scene says where the sun stands, and a lantern is as far on as a lamp is where it stands (`lampsOn`, `lampChance`).
  const golden = at('19:55:00')!;
  expect(lampsSun.value).toBe(golden);
  expect(lampsOn(lampsSun.value, 0)).toBe(0);
  const dusk = at('20:46:00')!;
  expect(lampsSun.value).toBe(dusk);
  expect(lampsOn(dusk, 0)).toBeGreaterThan(0);
  expect(lampsOn(dusk, 1)).toBeLessThan(1);
  at('23:30:00');
  expect(lampsOn(lampsSun.value, 1)).toBe(1);
  at('13:00:00');
  expect(lampsOn(lampsSun.value, 0)).toBe(0);
  // With no clock it is night, and every lamp is on.
  at();
  expect(lampsSun.value).toBe(-90);
  expect(lampsOn(lampsSun.value, 1)).toBe(1);
});

test('the shader works out how far on a lamp is as the scene does: the same lattice, the same moments', () => {
  // The shader's lattice and its smooth step between crossings, here, against `lampChance`.
  const mod = (a: number, b: number) => a - b * Math.floor(a / b);
  const lattice = (x: number, y: number) => mod(x * 5 + y * 11 + mod(x * y, 7) * 3, 17) / 16;
  const chance = (x: number, z: number) => {
    const px = x / LAMP_APART, pz = z / LAMP_APART, i = Math.floor(px), j = Math.floor(pz), f = (t: number) => t * t * (3 - 2 * t), fx = f(px - i), fz = f(pz - j);
    const mix = (a: number, b: number, t: number) => a + (b - a) * t;
    return mix(mix(lattice(i, j), lattice(i + 1, j), fx), mix(lattice(i, j + 1), lattice(i + 1, j + 1), fx), fz);
  };
  for (const [x, z] of [[0, 0], [31.4, -7.7], [-120.5, 64.25], [5000.1, -3999.9], [12, 24]]) expect(chance(x, z)).toBeCloseTo(lampChance(x, z), 12);
  expect(lampOnShader).toContain('float c3dLampLattice(vec2 at) { return mod(at.x * 5.0 + at.y * 11.0 + mod(at.x * at.y, 7.0) * 3.0, 17.0) / 16.0; }');
  expect(lampOnShader).toContain(`vec2 p = place / ${LAMP_APART.toFixed(1)}, i = floor(p), f = fract(p);`);
  expect(lampOnShader).toContain(`float begins = ${LAMPS_ON[0].toFixed(2)} - clamp(chance, 0.0, 1.0) * ${(LAMPS_ON[0] - LAMPS_ON[1] - LAMPS_WARM).toFixed(2)};`);
  expect(lampOnShader).toContain(`return smoothstep(0.0, 1.0, (begins - sun) / ${LAMPS_WARM.toFixed(2)});`);
});
