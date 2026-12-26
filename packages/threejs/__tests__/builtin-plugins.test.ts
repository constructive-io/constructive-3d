import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { type CompiledScene, compileScene } from '@constructive-3d/core';
import {
  Color, DataUtils, type Mesh, MeshPhongMaterial, MeshPhysicalMaterial, NoToneMapping, type ShaderMaterial, type Vector2, type Vector3, Vector4,
  type WebGLProgramParametersWithUniforms, WebGLRenderer, type WebGLRenderTarget,
} from 'three';

import {
  Constructive3DPlayer, type Constructive3DRenderPlugin,
  createBloomPlugin, createDepthFogPlugin, createExposurePlugin, createFilmLookPlugin, createGradePlugin, createLightShaftsPlugin, createPhysicalSkyPlugin, createWaterPlugin, FILM_METER, FILM_METER_FINE, filmExposure, patchMaterialShader,
  type RenderMaterialContext, } from '../dist/index.js';

function compiled(text: string): CompiledScene {
  const result = compileScene({ path: 'memory', text }, { fps: 24, frameCount: 4 });
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

function mockRenderer(width = 800, height = 600, reversedDepthBuffer = false) {
  const viewport = new Vector4(0, 0, width, height);
  let activeTarget: WebGLRenderTarget | null = null;
  const targets: (WebGLRenderTarget | null)[] = [];
  const materials: ShaderMaterial[] = [];
  return Object.assign(Object.create(WebGLRenderer.prototype) as WebGLRenderer, {
    capabilities: { reversedDepthBuffer },
    toneMapping: NoToneMapping,
    getCurrentViewport: (target: Vector4) => target.copy(viewport),
    getRenderTarget: () => activeTarget,
    getActiveCubeFace: () => 0,
    getActiveMipmapLevel: () => 0,
    getClearColor: (target: Color) => target.set(0),
    getClearAlpha: () => 1,
    setClearColor: jest.fn(),
    setRenderTarget: jest.fn((target: WebGLRenderTarget | null) => { activeTarget = target; }),
    shadowMap: { enabled: false, autoUpdate: true, needsUpdate: true, type: 0 },
    render: jest.fn((scene: { children: { material?: ShaderMaterial }[] }) => {
      targets.push(activeTarget);
      materials.push(scene.children[0]?.material as ShaderMaterial);
    }),
    viewport,
    /** Render targets drawn into, in order. */
    targets,
    /** Material of the first child of each rendered scene, in order: the full-screen material for post passes. */
    materials,
  });
}

// The parts of Three's lit shaders that the built-in material patches hook into.
function litShader(): WebGLProgramParametersWithUniforms {
  return {
    uniforms: {},
    vertexShader: '#include <common>\nvoid main() {\n#include <project_vertex>\n}',
    fragmentShader: '#include <common>\nvoid main() {\n#include <normal_fragment_maps>\n#include <emissivemap_fragment>\n}',
  } as unknown as WebGLProgramParametersWithUniforms;
}

const waterfront = [
  'world origin 37.7749 -122.4194 0',
  'world datetime 2026-06-21T19:35:00-07:00',
  'world sky on',
  'world sun on',
  'world haze density 0.004',
  'world haze color 0.85 0.72 0.6',
  'world haze height 60',
  'view transform agx',
  'add cube', 'name bay', 'diffuse 0.03 0.13 0.2 1', 'roughness 0.4', 'tag water',
  'add cube', 'name pond', 'diffuse 0.1 0.2 0.3 1', 'tag water pond',
  'add cube', 'name water', 'diffuse 0.5 0.5 0.5 1', 'roughness 0.9',
].join('\n');

test('onMaterial receives authored tags so plugins match on meaning instead of names', () => {
  const seen = new Map<string, readonly string[]>();
  const plugin: Constructive3DRenderPlugin = {
    onMaterial: (_material, { path, tags, snapshot }: RenderMaterialContext) => {
      seen.set(path!, tags);
      expect(snapshot?.tags ?? []).toEqual(tags);
    },
  };
  const player = new Constructive3DPlayer(compiled(waterfront), { renderer: mockRenderer(), plugins: [plugin] });
  player.seek(0);
  expect(Object.fromEntries(seen)).toEqual({ '/obj/bay': ['water'], '/obj/pond': ['pond', 'water'], '/obj/water': [] });
  player.dispose();
});

test('patchMaterialShader composes patches, is idempotent per key and restores cleanly in any order', () => {
  const material = new MeshPhongMaterial();
  const baseKey = material.customProgramCacheKey();
  const order: string[] = [];
  const removeA = patchMaterialShader(material, 'a', () => order.push('a'));
  expect(patchMaterialShader(material, 'a', () => order.push('a-again'))).toBe(removeA);
  const removeB = patchMaterialShader(material, 'b', () => order.push('b'));
  material.onBeforeCompile(litShader(), {} as WebGLRenderer);
  expect(order).toEqual(['a', 'b']);
  expect(material.customProgramCacheKey()).toMatch(/\}:a:b$/);

  // Removing the inner patch first leaves the outer one working.
  removeA();
  order.length = 0;
  material.onBeforeCompile(litShader(), {} as WebGLRenderer);
  expect(order).toEqual(['b']);
  expect(material.customProgramCacheKey()).toMatch(/\}:b$/);
  removeB();
  order.length = 0;
  material.onBeforeCompile(litShader(), {} as WebGLRenderer);
  expect(order).toEqual([]);
  expect(material.customProgramCacheKey()).toBe(baseKey);
  material.dispose();
});

test('water plugin restyles only water-tagged surfaces, on physical and Phong materials, and composes with other patches', () => {
  const output = mockRenderer();
  const other: Constructive3DRenderPlugin = {
    onMaterial: material => { patchMaterialShader(material, 'tint', shader => { shader.uniforms.tint = { value: 1 }; }); },
  };
  const water = createWaterPlugin({ waveLength: 8, waveStrength: 0.2, waveSpeed: 2, roughness: 0.05, reflectivity: 0.5 });
  const player = new Constructive3DPlayer(compiled(waterfront), { renderer: output, plugins: [other, water] });
  player.seek(0);
  player.seek(2);

  const material = (name: string) => (player.adapter.getObject('/obj/' + name) as Mesh).material as MeshPhysicalMaterial & MeshPhongMaterial;
  const bay = material('bay'), pond = material('pond'), named = material('water');
  expect(bay).toBeInstanceOf(MeshPhysicalMaterial);
  expect(bay.roughness).toBe(0.05);
  expect(pond).toBeInstanceOf(MeshPhongMaterial);
  expect(pond.shininess).toBeGreaterThan(700);
  // An object merely named "water" is left alone.
  expect(named.roughness).toBeCloseTo(0.9);
  expect(named.customProgramCacheKey()).not.toContain('constructive-3d-water');

  for (const tagged of [bay, pond]) {
    expect(tagged.customProgramCacheKey()).toContain(':tint:constructive-3d-water');
    const shader = litShader();
    tagged.onBeforeCompile(shader, output);
    expect(Object.keys(shader.uniforms)).toEqual(expect.arrayContaining(['tint', 'constructive3dWaterTime', 'constructive3dWaterWave', 'constructive3dWaterReflection']));
    expect(shader.vertexShader).toContain('constructive3dWaterPosition = ');
    expect(shader.fragmentShader).toContain('constructive3dWaterSlope(constructive3dWaterPosition.xz, constructive3dWaterTime)');
    expect(shader.fragmentShader).toContain('totalEmissiveRadiance += constructive3dWaterReflection.rgb');
    expect(shader.uniforms.constructive3dWaterTime.value).toBeCloseTo(2 / 24);
    expect((shader.uniforms.constructive3dWaterWave.value as Vector3).toArray()).toEqual([8, 0.2, 2]);
    // Reflection strength follows the world's daylight.
    expect(shader.uniforms.constructive3dWaterReflection.value[3]).toBeGreaterThan(0);
    expect(shader.uniforms.constructive3dWaterReflection.value[3]).toBeLessThanOrEqual(0.5);
  }

  const key = bay.customProgramCacheKey();
  player.seek(3);
  expect(material('bay')).toBe(bay);
  expect(bay.customProgramCacheKey()).toBe(key);

  water.dispose!();
  expect(bay.customProgramCacheKey()).not.toContain('constructive-3d-water');
  const shader = litShader();
  bay.onBeforeCompile(shader, output);
  expect(shader.uniforms.constructive3dWaterTime).toBeUndefined();
  expect(shader.uniforms.tint).toBeDefined();
  player.dispose();
});

test('water plugin drops its patch when a timed edit removes the tag, and honours a custom tag, colour and clock', () => {
  const scene = compiled(['add cube', 'name pool', 'roughness 0.5', 'tag lagoon', 'at 2 tag none'].join('\n'));
  const plugin = createWaterPlugin({ tag: 'lagoon', color: [0, 0.5, 1], time: () => 42 });
  const output = mockRenderer();
  const player = new Constructive3DPlayer(scene, { renderer: output, plugins: [plugin] });
  player.seek(0);
  const pool = (player.adapter.getObject('/obj/pool') as Mesh).material as MeshPhysicalMaterial;
  expect(pool.color.toArray()).toEqual([0, 0.5, 1]);
  const shader = litShader();
  pool.onBeforeCompile(shader, output);
  expect(shader.uniforms.constructive3dWaterTime.value).toBe(42);
  player.seek(2);
  expect(pool.customProgramCacheKey()).not.toContain('constructive-3d-water');
  expect(pool.roughness).toBeCloseTo(0.5);
  player.dispose();
});

test('physical sky replaces the default dome, follows the world sun and cleans up', () => {
  const plugin = createPhysicalSkyPlugin({ environment: false, turbidity: 4 });
  expect(plugin.overrides).toEqual({ sky: true });
  const output = mockRenderer();
  const player = new Constructive3DPlayer(compiled(waterfront), { renderer: output, plugins: [plugin] });
  player.seek(0);

  const { scene, world } = player.adapter;
  expect(world.sky.visible).toBe(false);
  expect(world.sun.visible).toBe(true);
  expect(plugin.sky.parent).toBe(scene);
  const uniforms = plugin.sky.material.uniforms;
  expect(uniforms.turbidity.value).toBe(4);
  const sun = uniforms.sunDirection.value as Vector3;
  // Late June evening in San Francisco: the sun is low in the west-north-west (-X is west, -Z is north).
  expect(sun.length()).toBeCloseTo(1);
  expect(sun.x).toBeLessThan(-0.8);
  expect(sun.y).toBeGreaterThan(0.1);
  expect(sun.y).toBeLessThan(0.3);
  expect(sun.z).toBeLessThan(0);
  expect(scene.environment).toBeNull();
  // No post passes: the sky draws inside the normal scene render.
  expect(output.render).toHaveBeenCalledTimes(1);

  player.dispose();
  expect(plugin.sky.parent).toBeNull();
});

test('physical sky falls back to its own sun direction without a world', () => {
  const plugin = createPhysicalSkyPlugin({ environment: false, sunDirection: [0, 3, 4] });
  const player = new Constructive3DPlayer(compiled('add cube'), { renderer: mockRenderer(), plugins: [plugin] });
  player.seek(0);
  const sun = plugin.sky.material.uniforms.sunDirection.value as Vector3;
  expect(sun.x).toBe(0);
  expect(sun.y).toBeCloseTo(0.6);
  expect(sun.z).toBeCloseTo(0.8);
  player.dispose();
});

test('depth fog replaces material haze with one depth pass driven by the world haze', () => {
  const plugin = createDepthFogPlugin({ sky: 0.25 });
  expect(plugin.overrides).toEqual({ haze: true });
  expect(plugin.needsDepth).toBe(true);
  const output = mockRenderer(800, 600, true);
  const player = new Constructive3DPlayer(compiled(waterfront), { renderer: output, plugins: [plugin] });
  player.seek(0);

  expect(player.adapter.scene.fog).toBeNull();
  // Scene render, the fog pass into an HDR buffer, then the tone-mapping blit to the canvas.
  expect(output.render).toHaveBeenCalledTimes(3);
  expect(output.targets[1]).not.toBeNull();
  expect(output.targets[1]).not.toBe(output.targets[0]);
  expect(output.targets[2]).toBeNull();
  const { uniforms } = output.materials[1];
  expect(uniforms.tColor.value).toBe(output.targets[0]!.texture);
  expect(uniforms.tDepth.value).toBe(output.targets[0]!.depthTexture);
  expect(uniforms.fogDensity.value).toBe(0.004);
  expect(uniforms.fogHeight.value).toBe(60);
  expect((uniforms.fogColor.value as Color).toArray().map(v => +v.toFixed(2))).toEqual([0.85, 0.72, 0.6]);
  expect(uniforms.fogSky.value).toBe(0.25);
  expect(uniforms.reversedDepth.value).toBe(true);
  const camera = player.adapter.getCamera()!;
  expect(uniforms.cameraWorld.value.equals(camera.matrixWorld)).toBe(true);
  expect(uniforms.inverseProjection.value.equals(camera.projectionMatrixInverse)).toBe(true);
  // The blit reads what the fog pass wrote.
  expect(output.materials[2].uniforms.tDiffuse.value).toBe(output.targets[1]!.texture);
  player.dispose();
});

test('depth fog options override the world haze and stay clear without any haze', () => {
  const output = mockRenderer();
  const plugin = createDepthFogPlugin({ color: [1, 0, 0], density: 0.02, height: 10 });
  const player = new Constructive3DPlayer(compiled(waterfront), { renderer: output, plugins: [plugin] });
  player.seek(0);
  expect(output.materials[1].uniforms).toMatchObject({ fogDensity: { value: 0.02 }, fogHeight: { value: 10 }, fogSky: { value: 0 } });
  expect((output.materials[1].uniforms.fogColor.value as Color).toArray()).toEqual([1, 0, 0]);
  player.dispose();

  const clear = mockRenderer();
  const clearPlayer = new Constructive3DPlayer(compiled('add cube'), { renderer: clear, plugins: [createDepthFogPlugin({ sky: 1 })] });
  clearPlayer.seek(0);
  expect(clear.materials[1].uniforms).toMatchObject({ fogDensity: { value: 0 }, fogSky: { value: 0 } });
  clearPlayer.dispose();
});

test('bloom blurs down and back up a mip chain and writes the composite to the HDR buffer', () => {
  const output = mockRenderer(800, 600);
  const plugin = createBloomPlugin({ threshold: 1.5, knee: 0.5, intensity: 0.8, radius: 0.5, levels: 3 });
  expect(plugin.needsHdr).toBe(true);
  const player = new Constructive3DPlayer(compiled('add cube\nemission 8 4 1 1'), { renderer: output, plugins: [plugin] });
  player.seek(0);

  // Scene, 3 downsamples, 2 upsamples, composite, blit.
  expect(output.render).toHaveBeenCalledTimes(8);
  const sizes = output.targets.slice(1, 7).map(target => [target!.width, target!.height]);
  expect(sizes).toEqual([[400, 300], [200, 150], [100, 75], [200, 150], [400, 300], [800, 600]]);
  const sceneTarget = output.targets[0]!;
  const composite = output.targets[6]!;
  expect(composite).not.toBe(sceneTarget);
  expect(output.targets[7]).toBeNull();
  expect(output.materials[7].uniforms.tDiffuse.value).toBe(composite.texture);
  const down = output.materials[1].uniforms, up = output.materials[6].uniforms;
  expect((down.curve.value as Vector3).toArray()).toEqual([1.5, 0.75, 0]);
  expect(up.tBase.value).toBe(sceneTarget.texture);
  expect(up.weight.value).toBe(0.8);

  // Mip targets are reused across frames and released on resize and dispose.
  const mip = output.targets[1]!;
  const disposed = jest.fn();
  mip.addEventListener('dispose', disposed);
  player.seek(1);
  expect(output.targets[9]).toBe(mip);
  expect(disposed).not.toHaveBeenCalled();
  player.dispose();
  expect(disposed).toHaveBeenCalledTimes(1);
});

test('light shafts are marched toward the sun at a quarter size and added, and left out with the sun behind the eye', () => {
  const output = mockRenderer(800, 600);
  // The default camera looks down -z. A sun ahead of it and up a little; then one behind it.
  let sun = { x: 0.2, y: 0.3, z: -1 };
  const plugin = createLightShaftsPlugin({ strength: 0.5, threshold: 2, sun: () => sun, color: () => ({ x: 1.8, y: 1.2, z: 0.6 }) });
  expect(plugin.needsDepth).toBe(true);
  const player = new Constructive3DPlayer(compiled('add cube'), { renderer: output, plugins: [plugin] });
  player.seek(0);

  // Scene, march, add, blit.
  expect(output.render).toHaveBeenCalledTimes(4);
  const sceneTarget = output.targets[0]!, rays = output.targets[1]!, added = output.targets[2]!;
  expect([rays.width, rays.height]).toEqual([200, 150]);
  const march = output.materials[1].uniforms, add = output.materials[2].uniforms;
  expect(march.tColor.value).toBe(sceneTarget.texture);
  expect(march.tDepth.value).toBe(sceneTarget.depthTexture);
  expect(march.threshold.value).toBe(2);
  // The sun's colour, without its strength; where it is on the screen; and how much it shows.
  expect((march.sunColor.value as Vector3).toArray().map(value => +value.toFixed(3))).toEqual([1, 0.667, 0.333]);
  const at = march.sunAt.value as Vector3;
  expect(at.x).toBeGreaterThan(0.5);
  expect(at.y).toBeGreaterThan(0.5);
  expect(at.z).toBeCloseTo(0.5 * 0.16, 6);
  expect(add.tColor.value).toBe(sceneTarget.texture);
  expect(add.tShafts.value).toBe(rays.texture);
  expect(added).not.toBe(sceneTarget);

  // Behind the eye there is nothing to march: the picture is passed on as it is.
  sun = { x: 0, y: 0.3, z: 1 };
  player.seek(1);
  expect(output.render).toHaveBeenCalledTimes(7);
  expect(output.materials[5].uniforms.tShafts.value).toBeNull();
  const disposed = jest.fn();
  rays.addEventListener('dispose', disposed);
  player.dispose();
  expect(disposed).toHaveBeenCalledTimes(1);
  expect(() => createLightShaftsPlugin({ strength: -1 })).toThrow(RangeError);
});

test('the film look says what exposure it gave a picture, by the same sum as its grade', () => {
  // A picture of middle grey everywhere is left as it is; one a quarter as bright is opened, part of the way.
  const even = (light: number): number[] => new Array<number>(FILM_METER * FILM_METER).fill(Math.log(light));
  expect(filmExposure(even(0.18))).toBeCloseTo(1, 6);
  expect(filmExposure(even(0.045))).toBeCloseTo(1.7, 6);
  expect(filmExposure(even(0.045), 0.6, 12)).toBeCloseTo(4 ** 0.6, 6);
  expect(filmExposure(even(0.045), 1, 12)).toBeCloseTo(4, 6);
  // It closes no further than 0.45, and never further than leaves the brightest part of the picture white.
  expect(filmExposure(even(18))).toBeCloseTo(0.45, 6);
  expect(filmExposure(even(0.9))).toBeCloseTo(0.6 / 0.9, 6);
  // The middle of the picture counts for more than its corners.
  const lit = (part: number): number[] => even(0.02).map((reading, at) => at === part ? Math.log(0.5) : reading);
  expect(filmExposure(lit(3 * FILM_METER + 3), 0.6, 12)).toBeLessThan(filmExposure(lit(0), 0.6, 12));
  // And the aim is the scene's: a darker key leaves the same picture darker.
  expect(filmExposure(even(0.045), 0.6, 12, 0.04)).toBeLessThan(filmExposure(even(0.045), 0.6, 12, 0.18));

  // Asked for, it is read back from the meter after the picture is drawn: half floats, as the picture is held.
  const output = mockRenderer(800, 600), told: number[] = [];
  const read = jest.fn((_target: unknown, _x: number, _y: number, _width: number, _height: number, into: Uint16Array) => {
    for (let part = 0; part < FILM_METER * FILM_METER; part++) into[part * 4] = DataUtils.toHalfFloat(Math.log(0.045));
  });
  Object.assign(output, { readRenderTargetPixels: read });
  let fixed: number | undefined;
  const player = new Constructive3DPlayer(compiled('add cube'), { renderer: output, plugins: [createFilmLookPlugin({ open: () => 12, key: () => 0.18, exposed: value => told.push(value), exposure: () => fixed })] });
  player.seek(0);
  expect(read).toHaveBeenCalledTimes(1);
  expect(read.mock.calls[0].slice(1, 5)).toEqual([0, 0, FILM_METER, FILM_METER]);
  expect(told).toHaveLength(1);
  expect(told[0]).toBeCloseTo(4 ** 0.6, 2);
  // A fixed exposure is said as it is, and the meter is not read for it.
  fixed = 2;
  player.seek(1);
  expect(told[1]).toBe(2);
  expect(read).toHaveBeenCalledTimes(1);
  player.dispose();

  // And a look that is not asked reads nothing back.
  const quiet = mockRenderer(800, 600), unread = jest.fn();
  Object.assign(quiet, { readRenderTargetPixels: unread });
  const other = new Constructive3DPlayer(compiled('add cube'), { renderer: quiet, plugins: [createFilmLookPlugin()] });
  other.seek(0);
  expect(unread).not.toHaveBeenCalled();
  other.dispose();
});

test('the film look meters the picture and grades it into the HDR buffer', () => {
  const output = mockRenderer(800, 600);
  let low = 0.5;
  const plugin = createFilmLookPlugin({ contrast: 1.2, vibrance: 0.4, tone: 0.5, vignette: 0.2, sharpen: 0.1, meter: 0.5, golden: () => low, open: () => 1.3, key: () => 0.1 });
  expect(plugin.needsHdr).toBe(true);
  const player = new Constructive3DPlayer(compiled('add cube'), { renderer: output, plugins: [plugin] });
  player.seek(0);

  // Scene, the meter's fine reading of all of it, the meter, grade, blit.
  expect(output.render).toHaveBeenCalledTimes(5);
  const sceneTarget = output.targets[0]!, fine = output.targets[1]!, meter = output.targets[2]!, graded = output.targets[3]!;
  expect([fine.width, fine.height]).toEqual([FILM_METER_FINE, FILM_METER_FINE]);
  expect([meter.width, meter.height]).toEqual([FILM_METER, FILM_METER]);
  expect(output.materials[1].uniforms.tColor.value).toBe(sceneTarget.texture);
  // (Sixteen places in each small part, a quarter of a part apart: none of the picture is passed over. And the
  // meter sums every one of those readings that lies in its part, each at its own middle.)
  expect(output.materials[1].fragmentShader).toContain('(vec2(float(x), float(y)) - 1.5) / 1024.0');
  expect(output.materials[2].uniforms.tColor.value).toBe(fine.texture);
  expect(output.materials[2].fragmentShader).toContain('for (int y = 0; y < 32; y++) for (int x = 0; x < 32; x++)');
  expect(output.materials[2].fragmentShader).toContain('(vec2(float(x), float(y)) - 15.5) / 256.0).r;');
  expect(output.materials[2].fragmentShader).toContain('sum / 1024.0');
  const grade = output.materials[3].uniforms;
  expect(grade.tColor.value).toBe(sceneTarget.texture);
  expect(grade.tMeter.value).toBe(meter.texture);
  expect((grade.look.value as { toArray(): number[] }).toArray()).toEqual([1.2, 0.4, 0.5, 0.2]);
  expect([...(grade.meter.value as Vector3).toArray(), grade.sharpen.value, grade.golden.value]).toEqual([0.5, 1.3, 0.1, 0.1, 0.5]);
  // The brightest light is rolled off toward white, half by each colour and half by the brightest of the three.
  expect(grade.shoulder.value).toBe(1);
  expect(output.materials[3].fragmentShader).toContain('c = mix(c, mix(each, c / peak * (0.6 + 0.4 * (1.0 - exp(-(peak - 0.6) / 0.4))), 0.5), shoulder);');
  expect([graded.width, graded.height]).toEqual([800, 600]);
  expect(graded).not.toBe(sceneTarget);
  expect(output.materials[4].uniforms.tDiffuse.value).toBe(graded.texture);

  // The sun is asked about each frame; the meter is kept between frames and released with the plugin.
  low = 2;
  const disposed = jest.fn();
  meter.addEventListener('dispose', disposed);
  player.seek(1);
  expect(output.targets[6]).toBe(fine);
  expect(output.targets[7]).toBe(meter);
  expect(output.materials[8].uniforms.golden.value).toBe(1);
  player.dispose();
  expect(disposed).toHaveBeenCalledTimes(1);
  expect(() => createFilmLookPlugin({ contrast: 3 })).toThrow(RangeError);
  expect(() => createFilmLookPlugin({ meter: -1 })).toThrow(RangeError);
  expect(() => createFilmLookPlugin({ shoulder: 2 })).toThrow(RangeError);
});

test('the film look sees a night as an eye does, and takes a fixed exposure in place of its meter', () => {
  const output = mockRenderer(800, 600);
  let night = 0.4, exposure: number | undefined = 4;
  const plugin = createFilmLookPlugin({ night: () => night, exposure: () => exposure });
  const player = new Constructive3DPlayer(compiled('add cube'), { renderer: output, plugins: [plugin] });
  player.seek(0);
  const grade = output.materials[3];
  // With neither asked for there is no night in the picture and the meter sets the exposure.
  expect((grade.uniforms.dark.value as Vector3).toArray()).toEqual([0.4, 4, 0]);
  expect(grade.fragmentShader).toContain('c *= dark.y > 0.0 ? dark.y : max(metered, min(1.0, 0.6 / exp(most)));');
  // What the rods see of the picture, a little blue, takes the place of part of it.
  // Only of what is dim: a lamp keeps its colour.
  expect(grade.fragmentShader).toContain('c = mix(c, max(dot(c, vec3(-0.06, 0.544, 0.36)), 0.0) * vec3(0.8, 1.0, 1.42), dark.x * (1.0 - smoothstep(0.08, 0.5, dot(c, LUMA))));');
  // (A grey is left a sixth darker, and blue: the rods' answer to white is 0.844, and the blue they give it is as bright as white.)
  expect((-0.06 + 0.544 + 0.36) * (0.2126 * 0.8 + 0.7152 * 1.0 + 0.0722 * 1.42)).toBeCloseTo(0.833, 2);
  night = 3;
  exposure = undefined;
  player.seek(1);
  expect((output.materials[8].uniforms.dark.value as Vector3).toArray()).toEqual([1, 0, 0]);
  player.dispose();
  const plain = mockRenderer(800, 600);
  const metered = new Constructive3DPlayer(compiled('add cube'), { renderer: plain, plugins: [createFilmLookPlugin()] });
  metered.seek(0);
  expect((plain.materials[3].uniforms.dark.value as Vector3).toArray()).toEqual([0, 0, 0]);
  metered.dispose();
});

test('the film look is balanced for a high sun, and its meter does not make grey of a picture that is only white', () => {
  const output = mockRenderer(800, 600);
  let daylight = 0.5;
  const player = new Constructive3DPlayer(compiled('add cube'), { renderer: output, plugins: [createFilmLookPlugin({ daylight: () => daylight })] });
  player.seek(0);
  const grade = output.materials[3];
  expect((grade.uniforms.dark.value as Vector3).z).toBe(0.5);
  // What the noon sun lights squarely is made white: the sun there is a little yellow (red 1, green 0.9, blue 0.77
  // of what it is above the air), and the balance takes back half of that, the sky's blue being in the light too.
  expect(grade.fragmentShader).toContain('c *= mix(vec3(1.0), vec3(0.955, 1.005, 1.09), dark.z);');
  // (It leaves a grey as bright as it was.)
  expect(0.2126 * 0.955 + 0.7152 * 1.005 + 0.0722 * 1.09).toBeCloseTo(1, 2);
  // The meter is never closed further than leaves the brightest part of the picture white, and never opened by this.
  expect(grade.fragmentShader).toContain('most = max(most, texture2D(tMeter, at).r);');
  expect(grade.fragmentShader).toContain('float metered = clamp(pow(meter.z / exp(seen / weight), meter.x), 0.45, meter.y);');
  const exposed = (mean: number, most: number) => Math.max(Math.min(1.7, Math.max(0.45, (0.18 / mean) ** 0.6)), Math.min(1, 0.6 / most));
  // A view filled with fog in the sun, 0.6 of white all over, is left as it is: the meter alone would halve it.
  expect((0.18 / 0.55) ** 0.6).toBeLessThan(0.52);
  expect(exposed(0.55, 0.6)).toBe(1);
  // A street with a bright sky over it is closed down as before, and a dim room opened as before.
  expect(exposed(0.5, 3)).toBeCloseTo((0.18 / 0.5) ** 0.6, 6);
  expect(exposed(0.05, 0.1)).toBeCloseTo(1.7, 6);
  daylight = 4;
  player.seek(1);
  expect((output.materials[8].uniforms.dark.value as Vector3).z).toBe(1);
  player.dispose();
});

test('a fixed exposure with no look is a factor on the light before the display transform', () => {
  const output = mockRenderer(800, 600);
  let factor = 0.25;
  const player = new Constructive3DPlayer(compiled('add cube'), { renderer: output, plugins: [createExposurePlugin(() => factor)] });
  player.seek(0);
  // Scene, exposure, blit.
  expect(output.render).toHaveBeenCalledTimes(3);
  const sceneTarget = output.targets[0]!, exposed = output.targets[1]!;
  expect(output.materials[1].uniforms.tColor.value).toBe(sceneTarget.texture);
  expect(output.materials[1].uniforms.exposure.value).toBe(0.25);
  expect(output.materials[1].fragmentShader).toContain('gl_FragColor = vec4(base.rgb * exposure, base.a);');
  expect(output.materials[2].uniforms.tDiffuse.value).toBe(exposed.texture);
  factor = 8;
  player.seek(1);
  expect(output.materials[4].uniforms.exposure.value).toBe(8);
  player.dispose();
  expect(createExposurePlugin(2).name).toBe('constructive-3d-exposure');
  expect(() => createExposurePlugin(-1)).toThrow(RangeError);
});

test('fog then bloom chain through the HDR ping-pong in plugin order alongside water and sky', () => {
  const output = mockRenderer();
  const plugins = [
    createWaterPlugin(), createPhysicalSkyPlugin({ environment: false }), createDepthFogPlugin(), createBloomPlugin({ levels: 2 }),
  ];
  const example = readFileSync(join(__dirname, '../../../docs/examples/tagged-water.c3d'), 'utf8');
  const player = new Constructive3DPlayer(compiled(example), { renderer: output, plugins });
  player.seek(0);
  const bay = (player.adapter.getObject('/obj/bay') as Mesh).material as MeshPhysicalMaterial;
  expect(bay.customProgramCacheKey()).toContain('constructive-3d-water');
  // Scene, fog, 2 downsamples, 1 upsample, composite, blit.
  expect(output.render).toHaveBeenCalledTimes(7);
  const fogged = output.targets[1]!;
  expect(output.materials[5].uniforms.tBase.value).toBe(fogged.texture);
  expect(output.targets[5]).not.toBe(fogged);
  expect(output.materials[6].uniforms.tDiffuse.value).toBe(output.targets[5]!.texture);
  player.dispose();
});

test('built-in plugins reject invalid options', () => {
  expect(() => createWaterPlugin({ roughness: 2 })).toThrow(RangeError);
  expect(() => createWaterPlugin({ waveLength: 0 })).toThrow(RangeError);
  expect(() => createPhysicalSkyPlugin({ mieDirectionalG: 1 })).toThrow(RangeError);
  expect(() => createPhysicalSkyPlugin({ turbidity: Number.NaN })).toThrow(RangeError);
  expect(() => createDepthFogPlugin({ density: -1 })).toThrow(RangeError);
  expect(() => createDepthFogPlugin({ sky: 2 })).toThrow(RangeError);
  expect(() => createBloomPlugin({ levels: 0 })).toThrow(RangeError);
  expect(() => createBloomPlugin({ knee: 1.5 })).toThrow(RangeError);
});

test('a grade is applied to the light before the display transform', () => {
  const output = mockRenderer(800, 600);
  const grade = { contrast: 1.2, saturation: 0, temperature: 0.5, tint: 0, vignette: 0.25 };
  const player = new Constructive3DPlayer(compiled('add cube'), { renderer: output, plugins: [createGradePlugin(grade)] });
  player.seek(0);
  const material = output.materials[1];
  expect((material.uniforms.balance.value as Vector3).toArray()).toEqual([1.1, 1, 0.9]);
  expect((material.uniforms.look.value as Vector3).toArray()).toEqual([1.2, 0, 0.25]);
  expect(output.materials[2].uniforms.tDiffuse.value).toBe(output.targets[1]!.texture);
  player.dispose();
  expect(() => createGradePlugin({ ...grade, contrast: 9 })).toThrow(RangeError);
});
