import { compileScene, type ContextValue, evaluateFrame, type Result } from '@constructive-3d/core';
import { DirectionalLight, type Mesh, MeshPhysicalMaterial, MeshStandardMaterial, PerspectiveCamera, ShaderLib, type ShaderMaterial, type Vector2, type Vector4, type WebGLRenderer } from 'three';

import { cloudShadeFragment, Constructive3DCloudShade, drawCloudCut } from '../dist/cloud-shade.js';
import { Constructive3DThreeScene, surfaceDetail } from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

/** A lit material as the renderer compiles it, after the shade has had its say. */
function compiledWith(shade: Constructive3DCloudShade) {
  const material = shade.use(new MeshStandardMaterial());
  const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader as never, null as never);
  return shader;
}

const renderer = () => {
  const made = {
    autoClear: true, shadowMap: { autoUpdate: true, needsUpdate: false }, xr: { enabled: false },
    getRenderTarget: () => null, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0, getClearColor: (colour: unknown) => colour, getClearAlpha: () => 1,
    setRenderTarget: jest.fn(), setClearColor: jest.fn(), clear: jest.fn(), render: jest.fn(),
  };
  return made as typeof made & WebGLRenderer;
};

test('every lit material has the light of the sun dimmed by the clouds it comes through', () => {
  const shader = compiledWith(new Constructive3DCloudShade());
  expect(Object.keys(shader.uniforms)).toEqual(['constructive3dShadeMap', 'constructive3dShadeRegion', 'constructive3dShadeToward']);
  // Each directional light, once, before it is shaded by anything else: and only the light the map was made for.
  expect(shader.fragmentShader.split('directLight.color *= constructive3dCloudShade( directionalLight.direction );')).toHaveLength(2);
  expect(shader.fragmentShader).not.toContain('#include <lights_fragment_begin>');
  for (const part of ['if (constructive3dShadeRegion.w <= 0.0) return 1.0;', 'if (dot(toLight, constructive3dShadeToward.xyz) < 0.9995) return 1.0;',
    // A place above the ground is in the shade of where its beam comes down, and one above the clouds is in none.
    'vec2 foot = place.xz - toLight.xz / max(toLight.y, 0.03) * place.y;', 'return mix(reached, 1.0, smoothstep(-80.0, 120.0, place.y - constructive3dShadeToward.w));',
    // Past the map's edge, as much light as gets down on the whole.
    'reached = mix(reached, onTheWhole, smoothstep(0.42, 0.5, max(abs(across.x), abs(across.y))));']) expect(shader.fragmentShader).toContain(part);
  expect(shader.vertexShader).toContain('constructive3dShadeAt = (modelMatrix * constructive3dShadePlace).xyz;');
  // A material with no lights of its own is left as it is.
  const plain = { uniforms: {}, vertexShader: 'void main() {}', fragmentShader: 'void main() {}' };
  new Constructive3DCloudShade().use(new MeshStandardMaterial()).onBeforeCompile(plain as never, null as never);
  expect(plain).toEqual({ uniforms: {}, vertexShader: 'void main() {}', fragmentShader: 'void main() {}' });
});

test('the shade is that of the cloud that is drawn: a beam followed up from the ground through each layer', () => {
  for (const part of ['vec3 climb = shadeSun / max(shadeSun.y, 0.03);', 'vec3 enters = ground + climb * (lay.z - ground.y);',
    'tau += cloudAt(from + climb.xz * t * depth * perMetre, t, 0.0, lod);', 'tau *= volume.z * depth * length(climb) / 20.0;',
    'gl_FragColor = vec4(vec3(exp(-tau)), 1.0);', 'float cloudAt(vec2 at, float t, float fine, float lod) {']) expect(cloudShadeFragment).toContain(part);
  expect(cloudShadeFragment.split('void main() {')).toHaveLength(2);
  // The map is written the way round it is read. A place is looked up by how far east and south of the region's
  // middle it is, each growing across the map; so each texel of the map is of the place that far east and south.
  // (Written with south running the other way, every shadow lies mirrored north to south from its cloud.)
  expect(cloudShadeFragment).toContain('vec3 ground = vec3(shadeRegion.x + vShade.x * shadeRegion.z, shadeRegion.w, shadeRegion.y + vShade.y * shadeRegion.z);');
  const reader = new Constructive3DCloudShade().use(new MeshStandardMaterial()), read = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader };
  reader.onBeforeCompile(read as never, undefined as never);
  expect(read.fragmentShader).toContain('vec2 across = (foot - constructive3dShadeRegion.xy) / (2.0 * constructive3dShadeRegion.z);');
  expect(read.fragmentShader).toContain('texture2D(constructive3dShadeMap, across + 0.5).r');
});

test('the map of shade is made for the clouds there are, the light there is and the ground about the eye, and only when one of them changes', () => {
  const adapter = new Constructive3DThreeScene(), path = '/obj/geo1';
  const regular = value(evaluateFrame(value(compileScene({ path: 'memory', text: 'add cube' })), 0));
  const image = { width: 2, height: 2, pixels: Array.from({ length: 4 }, () => [250, 250, 250, 128]).flat(), repeat: true };
  const sheet = { primitive: 'mesh', positions: [-9, 5, -9, 9, 5, -9, 9, 5, 9, -9, 5, 9], indices: [0, 1, 2, 0, 2, 3], colors: Array.from({ length: 12 }, () => 1), uvs: [0, 0, 1, 0, 1, 1, 0, 1], image, sky: true, depth: 1000 };
  adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: sheet as unknown as ContextValue } : object) });
  adapter.scene.updateMatrixWorld(true);
  const cloud = adapter.getObject(path)!.children[0] as Mesh;
  const shade = new Constructive3DCloudShade(), shader = compiledWith(shade), camera = new PerspectiveCamera(), sun = new DirectionalLight();
  const region = shader.uniforms.constructive3dShadeRegion.value as Vector4, toward = shader.uniforms.constructive3dShadeToward.value as Vector4;
  camera.updateMatrixWorld(true);
  sun.position.set(3, 4, 0);

  // No light, or no cloud: nothing is shaded and nothing is drawn.
  const none = renderer();
  shade.update(none, adapter.scene, camera);
  cloud.visible = false;
  shade.update(none, adapter.scene, camera, sun);
  cloud.visible = true;
  sun.position.set(3, -4, 0);
  shade.update(none, adapter.scene, camera, sun);
  expect([region.w, none.render.mock.calls.length]).toEqual([0, 0]);

  // A cloud and a light: the ground for nine kilometres round a place before the eye, the way to the light, and
  // the level of the lowest cloud's base.
  sun.position.set(3, 4, 0);
  const first = renderer();
  shade.update(first, adapter.scene, camera, sun);
  expect(region.toArray()).toEqual([0, -3656.25, 9000, 1]);
  expect(toward.toArray().map(part => Math.round(part * 1e4) / 1e4)).toEqual([0.6, 0.8, 0, 5]);
  expect(shader.uniforms.constructive3dShadeMap.value).toBeTruthy();
  expect(first.render).toHaveBeenCalledTimes(1);
  expect(first.clear).toHaveBeenCalledTimes(1);
  // (What was being drawn to, and how, is as it was.)
  expect(first.setRenderTarget).toHaveBeenLastCalledWith(null, 0, 0);
  expect([first.autoClear, first.shadowMap.autoUpdate, first.shadowMap.needsUpdate]).toEqual([true, true, false]);
  // Its pass is given this layer's own place and thickness, and where the ground is under it.
  const pass = (first.render.mock.calls[0][0] as { children: Mesh[] }).children[0].material as ShaderMaterial;
  expect(pass.uniforms.volume).toBe((cloud.material as ShaderMaterial).uniforms.volume);
  expect((pass.uniforms.volume.value as Vector4).x).toBe(1000);
  expect((pass.uniforms.shadeRegion.value as Vector4).toArray()).toEqual([0, -3656.25, 9000, -0]);
  expect(pass.uniforms.shadeGrain.value).toBe(18000 / 1024);

  // Nothing has changed: nothing is drawn. The sun has moved: it is drawn again.
  shade.update(first, adapter.scene, camera, sun);
  expect(first.render).toHaveBeenCalledTimes(1);
  sun.position.set(1, 4, 0);
  shade.update(first, adapter.scene, camera, sun);
  expect(first.render).toHaveBeenCalledTimes(2);
  // The eye has gone up: more ground is covered.
  camera.position.set(0, 2000, 0);
  camera.updateMatrixWorld(true);
  shade.update(first, adapter.scene, camera, sun);
  expect(region.z).toBe(17000);
  shade.dispose();
  expect(region.w).toBe(0);
});

test('a cut through the clouds is drawn in place of the picture: how much cloud there is at each place on it', () => {
  const adapter = new Constructive3DThreeScene(), path = '/obj/geo1';
  const regular = value(evaluateFrame(value(compileScene({ path: 'memory', text: 'add cube' })), 0));
  const image = { width: 2, height: 2, pixels: Array.from({ length: 4 }, () => [250, 250, 250, 128]).flat(), repeat: true };
  const sheet = { primitive: 'mesh', positions: [-9, 5, -9, 9, 5, -9, 9, 5, 9, -9, 5, 9], indices: [0, 1, 2, 0, 2, 3], colors: Array.from({ length: 12 }, () => 1), uvs: [0, 0, 1, 0, 1, 1, 0, 1], image, sky: true, depth: 1000 };
  adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: sheet as unknown as ContextValue } : object) });
  adapter.scene.updateMatrixWorld(true);
  const drawn = (cut: Parameters<typeof drawCloudCut>[3]) => {
    const made = Object.assign(renderer(), { getDrawingBufferSize: (size: Vector2) => size.set(600, 300) });
    drawCloudCut(made, adapter.scene, new PerspectiveCamera(), cut);
    expect(made.render).toHaveBeenCalledTimes(1);
    expect(made.setRenderTarget).toHaveBeenCalledWith(null);
    const pass = (made.render.mock.calls[0][0] as { children: Mesh[] }).children[0].material as ShaderMaterial;
    return { from: (pass.uniforms.cutFrom.value as Vector4).toArray(), to: (pass.uniforms.cutTo.value as Vector4).toArray(), grain: pass.uniforms.shadeGrain.value as number, pass };
  };
  // Level: a height, a middle and how far each way. A pixel of it is so many units across.
  const level = drawn([500, 100, -200, 3000]);
  expect([level.from, level.to, level.grain]).toEqual([[-2900, -3200, 500, 0], [3100, 2800, 0, 1], 10]);
  // Upright: from a place to a place, and from a level up to a level.
  const upright = drawn([-3000, -2000, 3000, -2000, -100, 1200]);
  expect([upright.from, upright.to, upright.grain]).toEqual([[-3000, -2000, -100, 1200], [3000, -2000, 0, 0], 10]);
  expect(upright.pass.fragmentShader).toContain('float amount = volume.x > 0.0 ? cloudAt(lay.xy + place.xz * perMetre, (place.y - lay.z) / volume.x, 1.0, 0.0) : 0.0;');
  expect(upright.pass.toneMapped).toBe(false);
});

test('the clouds shade a surface whose lights another patch has already written out, and once only', () => {
  // A fine surface counts its lamps one by one (a leaf is lit by chance by a lamp that casts no shadow), and writes
  // the lights out to do it. The shade from the clouds is put in all the same, whichever of the two comes first.
  const material = new MeshPhysicalMaterial(), remove = surfaceDetail(material);
  new Constructive3DCloudShade().use(material);
  const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader };
  material.onBeforeCompile(shader as never, null as never);
  expect(shader.fragmentShader).not.toContain('#include <lights_fragment_begin>');
  expect(shader.fragmentShader.split('directLight.color *= constructive3dCloudShade( directionalLight.direction );')).toHaveLength(2);
  expect(shader.fragmentShader.split('c3dDetailBare = 1.0; c3dDetailLamp = 1.0; c3dDetailFar = distance( pointLight.position, geometryPosition );')).toHaveLength(2);
  expect(shader.uniforms.constructive3dShadeMap).toBeDefined();
  // Compiled a second time, as when a material is used by another program, it is not shaded twice.
  material.onBeforeCompile(shader as never, null as never);
  expect(shader.fragmentShader.split('directLight.color *= constructive3dCloudShade( directionalLight.direction );')).toHaveLength(2);
  remove();
});
