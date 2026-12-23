import { compileScene, type ContextValue, evaluateFrame, type Result } from '@constructive-3d/core';
import { type Mesh, PerspectiveCamera, Scene, type ShaderMaterial, type Vector4, type WebGLRenderer } from 'three';

import { type LayerLamps, layerSet, skyCloudFunctions } from '../dist/geometry.js';
import { Constructive3DThreeScene, LAMP_GLOWS } from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

/** A scene whose one object is a lid of cloud from 1200 metres up, or a sheet with no depth there. */
function lidded(depth: number) {
  const adapter = new Constructive3DThreeScene(), path = '/obj/geo1';
  const regular = value(evaluateFrame(value(compileScene({ path: 'memory', text: 'add cube' })), 0));
  const image = { width: 2, height: 2, pixels: Array.from({ length: 4 }, () => [250, 250, 250, 128]).flat(), repeat: true };
  const lid = { primitive: 'mesh', positions: [-500, 1200, -500, 500, 1200, -500, 500, 1200, 500, -500, 1200, 500], indices: [0, 1, 2, 0, 2, 3],
    colors: Array.from({ length: 12 }, () => 1), uvs: [0, 0, 1, 0, 1, 1, 0, 1], image, sky: true, depth, heap: 0.1, density: 1.5 };
  adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: lid as unknown as ContextValue } : object) });
  adapter.scene.updateMatrixWorld(true);
  return { adapter, layer: adapter.getObject(path)!.children[0] as Mesh };
}

const eye = new PerspectiveCamera(45, 16 / 9, 1, 50000);
eye.position.set(0, 2, 0);
eye.updateMatrixWorld();
/** A renderer that only has to be there: nothing is cut when a layer is only set. */
const gl = { getRenderTarget: () => null, getScissorTest: () => false, getPixelRatio: () => 1, getCurrentViewport: (view: Vector4) => view.set(0, 0, 320, 180) } as unknown as WebGLRenderer;

test('a layer is drawn behind the light that is in the air before it, as a hill and the sky are', () => {
  for (const depth of [500, 0]) {
    const fragment = (lidded(depth).layer.material as ShaderMaterial).fragmentShader;
    // The far towns' light in the air between, bluer overhead as the sky has it, and the near lamps' in the haze.
    // (And a fog's hue on it; and from over a fog, the town's light in the fog street by street.)
    expect(fragment).toContain('vec3 constructive3dDomeBefore(vec3 way, float far) {');
    expect(fragment).toContain('vec3 townAir(float sine) {');
    expect(fragment).toContain('vec3 layerLampGlow(vec3 eye, vec3 way, float far) {');
    // As far as the cloud that is seen, where the layer has depth, and as far as the sheet where it has none.
    expect(fragment).toContain('shown * skySeen + constructive3dDomeBefore(dir, away) * townAir(dir.y) * constructive3dFogTint * hazeWispsAlong(cameraPosition, dir, away, layerLampWisps) + constructive3dFogGlow(dir, away, 1.0) * constructive3dFogTint * townAir(dir.y) + layerLampGlow(cameraPosition, dir, away)');
    expect(fragment).toContain('* skySeen + constructive3dDomeBefore(dir, far) * townAir(dir.y) * constructive3dFogTint * hazeWispsAlong(cameraPosition, dir, far, layerLampWisps) + constructive3dFogGlow(dir, far, 1.0) * constructive3dFogTint * townAir(dir.y) + layerLampGlow(cameraPosition, dir, far)');
  }
  // What only reads a layer's cloud (its shadow on the ground, its cut) has none of it.
  for (const part of ['constructive3dDomeBefore', 'layerLampGlow', 'townAir']) expect(skyCloudFunctions).not.toContain(part);
});

test('the towns and lamps are the scene\'s own, the same that light the haze on every surface', () => {
  const { adapter, layer } = lidded(500), uniforms = (layer.material as ShaderMaterial).uniforms;
  const shared = adapter.scene.userData.constructive3dAirGlow as LayerLamps;
  expect(shared.at.value).toHaveLength(LAMP_GLOWS);
  shared.air.value = 0.004;
  shared.thins.value = 120;
  shared.domeThins.value = 0.00002;
  layerSet(layer, gl, adapter.scene, eye);
  expect(uniforms.layerLampAt.value).toBe(shared.at.value);
  expect(uniforms.layerLampLight.value).toBe(shared.light.value);
  expect(uniforms.layerLampAim.value).toBe(shared.aim.value);
  expect(uniforms.layerLampAir.value).toBe(0.004);
  expect(uniforms.layerLampThins.value).toBe(120);
  expect(uniforms.constructive3dDomeAt.value).toBe(shared.domeAt.value);
  expect(uniforms.constructive3dDomeLight.value).toBe(shared.domeLight.value);
  expect(uniforms.constructive3dDomeThins.value).toBe(0.00002);
});

test('in a scene that shares none, a layer has no towns and no lamps', () => {
  const { layer } = lidded(500), uniforms = (layer.material as ShaderMaterial).uniforms;
  layerSet(layer, gl, new Scene(), eye);
  expect(uniforms.layerLampAir.value).toBe(0);
  expect(uniforms.constructive3dDomeThins.value).toBe(0);
  for (const light of uniforms.layerLampLight.value as Vector4[]) expect(light.x + light.y + light.z).toBe(0);
  for (const light of uniforms.constructive3dDomeLight.value as { x: number; y: number; z: number }[]) expect(light.x + light.y + light.z).toBe(0);
});
