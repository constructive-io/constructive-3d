import { compileScene, type ContextValue, evaluateFrame, type Result } from '@constructive-3d/core';
import { Color, type Mesh, MeshBasicMaterial, Object3D, PerspectiveCamera, type ShaderMaterial, type Vector2, Vector3, type WebGLRenderer } from 'three';

import { skyMist } from '../dist/geometry.js';
import { mistDistance, mistOpticalDepth, sunGlare, thinAir } from '../dist/haze.js';
import { Constructive3DThreeScene } from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

const renderer = () => {
  const made = {
    shadowMap: { autoUpdate: true, needsUpdate: false }, xr: { enabled: false }, capabilities: { reversedDepthBuffer: false },
    state: { buffers: { depth: { setMask: jest.fn() } } },
    getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, getDrawingBufferSize: (size: Vector2) => size.set(640, 400),
    getClearColor: (colour: unknown) => colour, getClearAlpha: () => 1, setClearColor: jest.fn(), autoClear: true,
    setRenderTarget: jest.fn(), clear: jest.fn(), render: jest.fn(),
  };
  return made as typeof made & WebGLRenderer;
};

/** A scene whose one object is a fog from 100 to 400 metres, with whatever else is said of it. */
function fogged(more: Record<string, unknown>) {
  const adapter = new Constructive3DThreeScene(), path = '/obj/geo1';
  const regular = value(evaluateFrame(value(compileScene({ path: 'memory', text: 'add cube' })), 0));
  const image = { width: 2, height: 2, pixels: Array.from({ length: 4 }, () => [250, 250, 250, 128]).flat(), repeat: true };
  const fog = { primitive: 'mesh', positions: [-500, 100, -500, 500, 100, -500, 500, 100, 500, -500, 100, 500], indices: [0, 1, 2, 0, 2, 3],
    colors: Array.from({ length: 12 }, () => 1), uvs: [0, 0, 1, 0, 1, 1, 0, 1], image, sky: true, depth: 300, heap: 0.1, density: 1.5, ...more };
  adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: fog as unknown as ContextValue } : object) });
  adapter.scene.updateMatrixWorld(true);
  return { adapter, layer: adapter.getObject(path)!.children[0] as Mesh };
}

/** The shader's own sum, worked here: how much mist lies along a way. */
function along(start: [number, number, number], end: [number, number, number], [top, density, height]: [number, number, number]): number {
  if (density <= 0 || height <= 0) return 0;
  const a = start[1] - top, b = end[1] - top, low = Math.max(Math.min(a, b), 0), high = Math.max(a, b);
  if (high <= 0) return 0;
  const rise = Math.abs(b - a), span = (high - low) / height;
  const column = Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]) * (rise > 1e-3 ? (high - low) / rise : 1);
  return density * column * Math.exp(-Math.min(low / height, 40)) * (span < 0.001 ? 1 : (1 - Math.exp(-span)) / span);
}

test('mist lies over a layer\'s top and thins upward: how much of it a line of sight goes through', () => {
  for (const part of ['float mistOpticalDepth(vec3 start, vec3 end, vec3 mist) {', 'if (mist.y <= 0.0 || mist.z <= 0.0) return 0.0;',
    'float a = start.y - mist.x, b = end.y - mist.x, low = max(min(a, b), 0.0), high = max(a, b);', 'if (high <= 0.0) return 0.0;',
    'float rise = abs(b - a), span = (high - low) / mist.z;', 'float column = distance(start, end) * (rise > 1e-3 ? (high - low) / rise : 1.0);',
    'return mist.y * column * exp(-min(low / mist.z, 40.0)) * (span < 0.001 ? 1.0 : (1.0 - exp(-span)) / span);']) expect(mistOpticalDepth).toContain(part);
  // A fog whose top is at 470 metres, with a thousandth in a metre of mist on it, thinning by e each 40.
  const mist: [number, number, number] = [470, 0.001, 40], eye: [number, number, number] = [0, 560, 0];
  // Just over the top, a kilometre of it is a kilometre's worth; forty metres up, 1/e of that; none to speak of at 400.
  expect(along([0, 470.004, 0], [1000, 470.004, 0], mist)).toBeCloseTo(1, 3);
  expect(along([0, 510, 0], [1000, 510, 0], mist)).toBeCloseTo(Math.exp(-1), 6);
  expect(along([0, 870, 0], [1000, 870, 0], mist)).toBeLessThan(1e-3);
  // Straight down from far over it, all the mist there is: its density by its height. From just over it, looking
  // along it at a hill nine kilometres off, the hill's foot is behind several times that and its crest behind little.
  expect(along([0, 5000, 0], [0, 470, 0], mist)).toBeCloseTo(0.04, 4);
  const foot = along(eye, [9000, 470, 0], mist), flank = along(eye, [9000, 550, 0], mist), crest = along(eye, [9000, 750, 0], mist);
  expect(foot).toBeGreaterThan(3);
  expect(flank).toBeGreaterThan(0.8);
  expect(flank).toBeLessThan(0.5 * foot);
  expect(crest).toBeLessThan(0.3);
  // The same either way along it. Under the top there is none (that is the cloud itself): a way that ends under it
  // counts for as much of it as is over, and one wholly under for nothing.
  expect(along([9000, 550, 0], eye, mist)).toBeCloseTo(flank, 9);
  expect(along(eye, [900, 380, 0], mist)).toBeCloseTo(along(eye, [450, 470, 0], mist), 9);
  expect(along([0, 300, 0], [5000, 469, 0], mist)).toBe(0);
  expect(along(eye, [9000, 550, 0], [470, 0, 40])).toBe(0);
});

/** The shader's own place, worked here: how far off the mist along a way is. */
function off(start: [number, number, number], dir: [number, number, number], depth: number, [top, density, height]: [number, number, number]): number {
  if (density <= 0 || height <= 0 || depth <= 0) return 0;
  let over = start[1] - top, before = 0;
  if (over < 0) {
    if (dir[1] <= 1e-6) return 0;
    before = -over / dir[1];
    over = 0;
  }
  const here = Math.max(density * Math.exp(-Math.min(over / height, 40)), 1e-30), mid = -Math.log(1 - 0.5 * (1 - Math.exp(-depth)));
  const turn = mid * dir[1] / (height * here);
  return Math.min(before + (Math.abs(turn) < 1e-3 ? mid / here : -Math.log(Math.max(1 - turn, 1e-6)) * height / dir[1]), 1e7);
}

test('mist is as far off as where half its light has been met: near from just over a fog, far from high over it', () => {
  for (const part of ['float mistDistance(vec3 start, vec3 dir, float depth, vec3 mist) {', 'if (mist.y <= 0.0 || mist.z <= 0.0 || depth <= 0.0) return 0.0;',
    'float over = start.y - mist.x, before = 0.0;', 'before = -over / dir.y;',
    'float here = max(mist.y * exp(-min(over / mist.z, 40.0)), 1e-30), mid = -log(1.0 - 0.5 * (1.0 - exp(-depth)));', 'float turn = mid * dir.y / (mist.z * here);',
    'return min(before + (abs(turn) < 1e-3 ? mid / here : -log(max(1.0 - turn, 1e-6)) * mist.z / dir.y), 1e7);']) expect(mistDistance).toContain(part);
  const mist: [number, number, number] = [470, 0.001, 40];
  const to = (eye: [number, number, number], dir: [number, number, number], far: number): [number, number, number] => [eye[0] + dir[0] * far, eye[1] + dir[1] * far, eye[2] + dir[2] * far];
  // Whichever way the line of sight goes, the mist nearer than that place is the half: of thick mist, the mist
  // that stops half the light (0.69 of depth); of thin mist, half of what there is.
  const ways: [[number, number, number], [number, number, number], number][] = [
    [[0, 560, 0], [1, 0, 0], 60000], [[0, 560, 0], [Math.cos(0.02), -Math.sin(0.02), 0], 4000], [[0, 560, 0], [Math.cos(0.05), Math.sin(0.05), 0], 30000],
    [[0, 1800, 0], [Math.cos(0.01), -Math.sin(0.01), 0], 132000], [[0, 300, 0], [Math.cos(0.3), Math.sin(0.3), 0], 9000], [[0, 600, 0], [1, 0, 0], 300]];
  for (const [eye, dir, far] of ways) {
    const depth = along(eye, to(eye, dir, far), mist), place = off(eye, dir, depth, mist);
    expect(depth).toBeGreaterThan(0);
    expect(place).toBeLessThan(far);
    expect(along(eye, to(eye, dir, place), mist)).toBeCloseTo(-Math.log(1 - 0.5 * (1 - Math.exp(-depth))), 6);
  }
  expect(along([0, 600, 0], [300, 600, 0], mist)).toBeLessThan(0.02);
  expect(off([0, 600, 0], [1, 0, 0], along([0, 600, 0], [300, 600, 0], mist), mist)).toBeCloseTo(150, 0);
  // From 90 metres over the fog, looking level, the mist is the mist about the eye: a few kilometres off. From
  // 1,330 metres over it, looking a tenth of a degree under level, all of it is where the line of sight comes down
  // to it at last, hundreds of kilometres away, and is lost in the air between.
  const level = off([0, 560, 0], [1, 0, 0], 100, mist), high = off([0, 1800, 0], [Math.cos(0.002), -Math.sin(0.002), 0], 100, mist);
  expect(level).toBeGreaterThan(5000);
  expect(level).toBeLessThan(8000);
  expect(high).toBeGreaterThan(550000);
  expect(high).toBeLessThan(1330 / Math.sin(0.002));
  // None where there is no mist, and none along a way that never climbs to it.
  expect(off([0, 560, 0], [1, 0, 0], 0, mist)).toBe(0);
  expect(off([0, 560, 0], [1, 0, 0], 1, [470, 0, 40])).toBe(0);
  expect(off([0, 300, 0], [1, 0, 0], 1, mist)).toBe(0);
});

test('a layer with depth says what mist is over it, and a scene has the lowest such layer\'s', () => {
  // A twenty-fifth as much in a metre as the cloud itself, just over its top, thinning by e each `mist` metres.
  const { adapter, layer } = fogged({ mist: 40 }), sigma = Math.max(4.5 / 300, 0.03 * (0.3 + 0.7 * 0.1)) * 1.5;
  const said = layer.userData.constructive3dLayer as { base: number; top: number; deep: boolean; mist: [number, number] };
  expect(said).toMatchObject({ base: 100, top: 400, deep: true });
  expect(said.mist[0]).toBeCloseTo(sigma * 0.04, 9);
  expect(said.mist[1]).toBe(40);
  const found = skyMist(adapter.scene);
  expect(found).toBe(adapter.scene.userData.constructive3dMist);
  expect(found.toArray()).toEqual([400, said.mist[0], 40]);
  // A hidden layer has none, nor one inside something hidden.
  layer.parent!.visible = false;
  expect(skyMist(adapter.scene).toArray()).toEqual([0, 0, 0]);
  layer.parent!.visible = true;
  adapter.dispose();
  // No mist asked for, none; and a sheet with no depth has no top for it to lie on.
  for (const more of [{}, { mist: 0 }, { mist: 40, depth: 0 }]) {
    const plain = fogged(more);
    expect(plain.layer.userData.constructive3dLayer).not.toHaveProperty('mist');
    expect(skyMist(plain.adapter.scene).toArray()).toEqual([0, 0, 0]);
    plain.adapter.dispose();
  }
  // Of two layers with mist, the lower: that is the fog a scene is looked at across. (Where each is, not where it was made.)
  const scene = new Object3D(), high = new Object3D(), low = new Object3D();
  high.userData.constructive3dLayer = { base: 2000, top: 2600, deep: true, mist: [0.002, 90] };
  low.userData.constructive3dLayer = { base: 900, top: 1000, deep: true, mist: [0.001, 30] };
  low.position.y = -500;
  scene.add(high, low);
  scene.updateMatrixWorld(true);
  expect(skyMist(scene).toArray()).toEqual([500, 0.001, 30]);
  // Its colour is thin cloud's in the light there is: the sun's on it at that height and the sky's from over it.
  const light = scene.userData.constructive3dMistLight as Color;
  expect(light.toArray()).toEqual([1, 1, 1]);
  scene.userData.constructive3dSky = { light: new Color(0.5, 0.4, 0.3) };
  skyMist(scene);
  expect(light.toArray()).toEqual([0.5, 0.4, 0.3]);
  const asked: number[] = [];
  scene.userData.constructive3dSky = { light: new Color(1, 1, 1), computed: { cloudSun: new Color(9, 9, 9), above: new Color(0.1, 0.2, 0.4),
    cloudSunAt: (height: number, target: Color) => { asked.push(height); return target.setRGB(1, 0.5, 0.2); } } };
  skyMist(scene);
  expect(asked).toEqual([500]);
  expect(light.r).toBeCloseTo(0.55 * 1 + 0.9 * 0.1, 6);
  expect(light.g).toBeCloseTo(0.55 * 0.5 + 0.9 * 0.2, 6);
  expect(light.b).toBeCloseTo(0.55 * 0.2 + 0.9 * 0.4, 6);
});

test('every surface, every cloud and the sky are seen through it', () => {
  const { adapter, layer } = fogged({ mist: 40 }), gl = renderer(), eye = new PerspectiveCamera(45, 1.6, 1, 50000);
  eye.position.set(0, 560, 0);
  eye.updateMatrixWorld();
  const program = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: '#include <fog_pars_vertex>\n#include <fog_vertex>', fragmentShader: '#include <fog_pars_fragment>\n#include <fog_fragment>' };
  (adapter as unknown as { haze: { use<T>(material: T): T } }).haze.use(new MeshBasicMaterial()).onBeforeCompile(program as never, undefined as never);
  const surface = program.uniforms.constructive3dMist.value as Vector3, lit = program.uniforms.constructive3dMistLight.value as Color;
  expect(surface.toArray()).toEqual([0, 0, 0]);
  // Before a picture the mist is found. The scene is then drawn for its depth with its cloud hidden, inside that
  // picture: the mist is what it was found to be, not none.
  gl.render.mockImplementation(() => {
    expect(layer.visible).toBe(false);
    adapter.scene.onBeforeRender(gl, adapter.scene, eye, null as never);
    adapter.scene.onAfterRender(gl, adapter.scene, eye);
  });
  adapter.scene.userData.constructive3dSky = { light: new Color(0.5, 0.4, 0.3) };
  adapter.scene.onBeforeRender(gl, adapter.scene, eye, null as never);
  expect(gl.render).toHaveBeenCalledTimes(1);
  expect(surface.x).toBe(400);
  expect(surface.y).toBeCloseTo(0.0225 * 0.04, 9);
  expect(surface.z).toBe(40);
  expect(lit.toArray()).toEqual([0.5, 0.4, 0.3]);
  // A surface: through the haze and the mist together, and into a colour that is the haze's by the haze's share
  // and the mist's by the mist's. Mist is half the sky behind it and half thin cloud.
  for (const part of ['uniform vec3 constructive3dMist;', 'uniform vec3 constructive3dMistLight;', 'float mistOpticalDepth(vec3 start, vec3 end, vec3 mist) {',
    'float constructive3dDamp = mistOpticalDepth(cameraPosition, constructive3dWorldPosition, constructive3dMist);',
    'constructive3dInto = mix(constructive3dInto, mix(constructive3dInto, constructive3dMistLight, 0.5), constructive3dDamp / (tau + constructive3dDamp));',
    'tau += constructive3dDamp;']) expect(program.fragmentShader).toContain(part);
  // A layer of cloud, the fog itself or one over it: as far as the cloud that is seen.
  const uniforms = (layer.material as ShaderMaterial).uniforms, fragment = (layer.material as ShaderMaterial).fragmentShader;
  layer.onBeforeRender(gl, adapter.scene, eye, layer.geometry, layer.material as ShaderMaterial, null as never);
  expect(uniforms.mistAir.value.toArray()).toEqual(surface.toArray());
  expect(uniforms.mistLight.value.toArray()).toEqual([0.5, 0.4, 0.3]);
  for (const part of ['uniform vec3 mistAir;', 'uniform vec3 mistLight;', 'float damp = mistOpticalDepth(cameraPosition, cameraPosition + dir * away, mistAir);',
    'float damp = mistOpticalDepth(cameraPosition, cameraPosition + vDirection, mistAir);']) expect(fragment).toContain(part);
  // And the sky, from an eye over the layer: all the mist over the eye, by how aslant the line of sight is. Next
  // the horizon the sky is mist, so that a fog has no far edge; and the sun is seen through it as through haze.
  const dome = adapter.world.sky, sky = dome.material.uniforms;
  dome.onBeforeRender(gl, adapter.scene, eye, dome.geometry, dome.material, null as never);
  expect(sky.mist.value.toArray()).toEqual(surface.toArray());
  expect(sky.mistLight.value.toArray()).toEqual([0.5, 0.4, 0.3]);
  for (const part of ['float over = cameraPosition.y - mist.x;', 'if (mist.y > 0.0 && over >= 0.0) {', 'float column = mist.y * mist.z * exp(-min(over / mist.z, 40.0)) / max(h, 0.0005), damp = exp(-column);',
    // The mist next the horizon is seen through the air between, as the mist over the fog under it is: one colour both sides.
    'float off = mistDistance(cameraPosition, vec3(dir.x, max(h, 0.0005), dir.z), column, mist);',
    'sky = mix(mix(level, mix(level, mistLight, 0.5), exp(-off * thinAir(cameraPosition.y, cameraPosition.y + max(h, 0.0005) * off) / clearRange)), sky, damp);',
    'past *= damp;', mistDistance, thinAir]) expect(dome.material.fragmentShader).toContain(part);
  // And the glare round the sun is the sky's own, handed to the layer: the same sun, the same colour, the same haze
  // in its way, worked by the one function, so that the glow is the same on both sides of where the far fog begins.
  expect(uniforms.glareDirection.value.toArray()).toEqual(sky.sunDirection.value.toArray());
  expect(uniforms.glareSun.value.toArray()).toEqual([...sky.sunColor.value.toArray(), sky.sunVisible.value]);
  expect(uniforms.glareHaze.value.toArray()).toEqual(sky.sunHaze.value.toArray());
  for (const shader of [fragment, dome.material.fragmentShader]) expect(shader).toContain(sunGlare);
  for (const part of ['float skyPast(float h, float eye, vec2 sunHaze, vec3 mist) {', 'float past = exp(-sunHaze.x * exp(-max(eye, 0.0) / sunHaze.y) / max(h + 0.02, 0.03)), over = eye - mist.x;',
    'if (mist.y > 0.0 && over >= 0.0) past *= exp(-mist.y * mist.z * exp(-min(over / mist.z, 40.0)) / max(h, 0.0005));']) expect(sunGlare).toContain(part);
  expect(sky.clearRange.value).toBe((adapter.scene.userData.constructive3dSky as { computed?: { clear?: number } } | undefined)?.computed?.clear ?? 24000);
  adapter.scene.onAfterRender(gl, adapter.scene, eye);
  // The layer gone, so is its mist, in the next picture.
  layer.parent!.visible = false;
  gl.render.mockReset();
  adapter.scene.onBeforeRender(gl, adapter.scene, eye, null as never);
  adapter.scene.onAfterRender(gl, adapter.scene, eye);
  expect(surface.toArray()).toEqual([0, 0, 0]);
  layer.onBeforeRender(gl, adapter.scene, eye, layer.geometry, layer.material as ShaderMaterial, null as never);
  expect(uniforms.mistAir.value.toArray()).toEqual([0, 0, 0]);
  adapter.dispose();
});

test('a layer works out the way to each pixel where it covers the pixel, so its edge at the horizon is not drawn turned round', () => {
  // A layer looked down on ends at the horizon. A pixel the horizon runs through is only part layer, and its middle
  // can be over the horizon, where the layer's own plane is behind the eye: worked out there, the way to it comes
  // out turned round, and that part of the pixel is drawn as the far cloud on the other side of the sky.
  const { adapter, layer } = fogged({ roll: 0.6 });
  const material = layer.material as ShaderMaterial;
  expect(material.vertexShader).toContain('centroid varying vec3 vDirection;');
  expect(material.fragmentShader).toContain('centroid varying vec3 vDirection;');
  expect(material.fragmentShader).not.toMatch(/^varying vec3 vDirection;/m);
  adapter.dispose();
});
