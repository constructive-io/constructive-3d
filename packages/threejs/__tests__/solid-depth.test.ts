import { compileScene, type ContextValue, evaluateFrame, type Result } from '@constructive-3d/core';
import { BoxGeometry, Color, type DepthTexture, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, type Object3D, OrthographicCamera, PerspectiveCamera, Scene, type ShaderMaterial, type Vector2, type Vector4, type WebGLRenderer } from 'three';

import { Constructive3DThreeScene } from '../dist/index.js';
import { Constructive3DSolidDepth, solidTop } from '../dist/solid-depth.js';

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

/** A scene with a hill and two layers of sky: fog from 100 to 400 metres, and a sheet with no depth far over it. */
function country() {
  const scene = new Scene(), hill = new Scene() as Object3D, fog = new Scene() as Object3D, sheet = new Scene() as Object3D;
  fog.userData.constructive3dLayer = { base: 100, top: 400, deep: true };
  sheet.userData.constructive3dLayer = { base: 3000, top: 3000, deep: false };
  scene.add(hill, fog, sheet);
  scene.background = new Color(0x224466);
  scene.updateMatrixWorld();
  return { scene, hill, fog, sheet };
}

const eyeAt = (height: number) => {
  const eye = new PerspectiveCamera(45, 1.6, 1, 50000);
  eye.position.set(0, height, 0);
  eye.updateMatrixWorld();
  return eye;
};

test('a picture from over a layer with depth, or from inside it, has the scene drawn first for its depth alone', () => {
  const { scene, hill, fog, sheet } = country(), gl = renderer(), solid = new Constructive3DSolidDepth();
  // Under every layer the walk through a layer ends in open sky: nothing is drawn for it.
  solid.update(gl, scene, eyeAt(50));
  expect(gl.render).not.toHaveBeenCalled();
  expect(scene.userData.constructive3dSolid).toBeUndefined();
  // Over the fog: drawn once, with neither layer of the sky in it and nothing behind it, into a picture of its own.
  const seen: unknown[] = [];
  gl.render.mockImplementation(() => { seen.push([hill.visible, fog.visible, sheet.visible, scene.background, gl.setRenderTarget.mock.calls.at(-1)?.[0]?.texture?.name]); });
  const eye = eyeAt(560);
  solid.update(gl, scene, eye);
  expect(gl.render.mock.calls).toEqual([[scene, eye]]);
  expect(seen).toEqual([[true, false, false, null, 'constructive3d-solid-depth']]);
  expect(gl.clear).toHaveBeenCalledTimes(1);
  expect(gl.state.buffers.depth.setMask).toHaveBeenCalledWith(true);
  // Afterwards the scene is as it was, and the renderer is drawing where it was.
  expect([fog.visible, sheet.visible, (scene.background as Color).getHex()]).toEqual([true, true, 0x224466]);
  expect(gl.setRenderTarget.mock.calls.at(-1)).toEqual([null, 0, 0]);
  // What a layer reads: the depth, a pixel's size in it, that nearer is less, the way back from a depth to a place, and whose eye it was.
  const drawn = scene.userData.constructive3dSolid as { depth: DepthTexture; view: Vector4; inverse: unknown; camera: unknown };
  expect(drawn.depth.isDepthTexture).toBe(true);
  expect([drawn.depth.image.width, drawn.depth.image.height]).toEqual([640, 400]);
  expect(drawn.view.toArray()).toEqual([1 / 640, 1 / 400, 1, 0]);
  expect(drawn.inverse).toBe(eye.projectionMatrixInverse);
  expect(drawn.camera).toBe(eye);
  // From inside the fog too. And a renderer whose nearer depths are the greater says so.
  (gl.capabilities as { reversedDepthBuffer: boolean }).reversedDepthBuffer = true;
  solid.update(gl, scene, eyeAt(250));
  expect(gl.render).toHaveBeenCalledTimes(2);
  expect((scene.userData.constructive3dSolid as { view: Vector4 }).view.w).toBe(1);
  // A drawing with no perspective has no sky, and a hidden layer is no layer.
  const plan = new OrthographicCamera(-1, 1, 1, -1, 0, 1000);
  plan.position.set(0, 560, 0);
  plan.updateMatrixWorld();
  solid.update(gl, scene, plan);
  fog.visible = false;
  solid.update(gl, scene, eye);
  expect(gl.render).toHaveBeenCalledTimes(2);
  expect(scene.userData.constructive3dSolid).toBeUndefined();
  solid.dispose();
});

test('from under a layer with depth it is drawn only where something solid stands up through the layer\'s base', () => {
  // How high a thing reaches is the top of its box where it stands, however it is turned and whatever its size.
  const box = (wide: number, high: number, x: number, y: number, z: number): Mesh => {
    const mesh = new Mesh(new BoxGeometry(wide, high, wide), new MeshBasicMaterial());
    mesh.position.set(x, y, z);
    mesh.updateMatrixWorld();
    return mesh;
  };
  expect(solidTop(box(10, 60, 0, 30, 0))).toBeCloseTo(60, 6);
  const leaning = box(10, 60, 0, 30, 0);
  leaning.rotation.z = Math.PI / 2;
  leaning.scale.set(2, 2, 2);
  leaning.updateMatrixWorld();
  // (On its side and twice the size: twenty across, so ten over its middle.)
  expect(solidTop(leaning)).toBeCloseTo(40, 6);
  // Many copies of one thing: the box about them all.
  const copies = new InstancedMesh(new BoxGeometry(4, 4, 4), new MeshBasicMaterial(), 2);
  copies.setMatrixAt(0, new Matrix4().makeTranslation(0, 2, 0));
  copies.setMatrixAt(1, new Matrix4().makeTranslation(300, 250, 0));
  copies.updateMatrixWorld();
  expect(solidTop(copies)).toBeCloseTo(252, 6);
  // What is no mesh, or writes no depth (glass, a light), is not solid.
  expect(solidTop(new Scene())).toBe(-Infinity);
  const glass = box(10, 500, 0, 250, 0);
  (glass.material as MeshBasicMaterial).depthWrite = false;
  expect(solidTop(glass)).toBe(-Infinity);

  // A town under the fog, its roofs below the fog's base (100): nothing more is drawn for a picture from the street.
  const { scene } = country(), gl = renderer(), solid = new Constructive3DSolidDepth(), eye = eyeAt(2);
  scene.add(box(12, 30, 40, 15, 0), glass);
  scene.updateMatrixWorld();
  solid.update(gl, scene, eye);
  expect(gl.render).not.toHaveBeenCalled();
  expect(scene.userData.constructive3dSolid).toBeUndefined();
  // A hill behind the town with its head in the fog: the scene is drawn for its depth, as from over the fog, and
  // the fog's walk ends at the hill.
  const hill = box(800, 260, 0, 130, -3000);
  scene.add(hill);
  scene.updateMatrixWorld();
  solid.update(gl, scene, eye);
  expect(gl.render.mock.calls).toEqual([[scene, eye]]);
  expect((scene.userData.constructive3dSolid as { camera: unknown }).camera).toBe(eye);
  solid.done();
  // The hill hidden, or the fog gone: nothing again.
  gl.render.mockClear();
  hill.visible = false;
  solid.update(gl, scene, eye);
  expect(gl.render).not.toHaveBeenCalled();
  expect(scene.userData.constructive3dSolid).toBeUndefined();
  // (A sheet with no depth has no inside for a hill to stand in, however low it is.)
  hill.visible = true;
  const { scene: flat, fog, sheet } = country();
  fog.visible = false;
  (sheet.userData.constructive3dLayer as { base: number }).base = 50;
  flat.add(box(800, 260, 0, 130, -3000));
  flat.updateMatrixWorld();
  solid.update(gl, flat, eye);
  expect(gl.render).not.toHaveBeenCalled();
});

test('the shadows are drawn with the depth, and not a second time with the picture', () => {
  const { scene } = country(), gl = renderer(), solid = new Constructive3DSolidDepth();
  // (A lit surface drawn before any shadow has been is not drawn at all: so the depth cannot be drawn without them.)
  gl.render.mockImplementation(() => { expect(gl.shadowMap.autoUpdate).toBe(true); });
  solid.update(gl, scene, eyeAt(560));
  expect(gl.shadowMap.autoUpdate).toBe(false);
  solid.done();
  expect(gl.shadowMap.autoUpdate).toBe(true);
  // A renderer that is told when to draw its shadows is left to be told.
  gl.render.mockReset();
  gl.shadowMap.autoUpdate = false;
  solid.update(gl, scene, eyeAt(560));
  solid.done();
  expect(gl.shadowMap.autoUpdate).toBe(false);
  // And while it draws, it is not asked to draw again.
  gl.shadowMap.autoUpdate = true;
  gl.render.mockReset();
  gl.render.mockImplementation(() => solid.update(gl, scene, eyeAt(560)));
  solid.update(gl, scene, eyeAt(560));
  expect(gl.render).toHaveBeenCalledTimes(1);
  solid.dispose();
  expect(gl.shadowMap.autoUpdate).toBe(true);
});

test('a scene draws it for the picture itself, and a layer reads it only in that picture', () => {
  const adapter = new Constructive3DThreeScene(), gl = renderer();
  const regular = value(evaluateFrame(value(compileScene({ path: 'memory', text: 'add cube' })), 0)), path = '/obj/geo1';
  const image = { width: 2, height: 2, pixels: Array.from({ length: 4 }, () => [250, 250, 250, 128]).flat(), repeat: true };
  const fog = { primitive: 'mesh', positions: [-500, 100, -500, 500, 100, -500, 500, 100, 500, -500, 100, 500], indices: [0, 1, 2, 0, 2, 3],
    colors: Array.from({ length: 12 }, () => 1), uvs: [0, 0, 1, 0, 1, 1, 0, 1], image, sky: true, depth: 300 };
  adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: fog as unknown as ContextValue } : object) });
  adapter.scene.updateMatrixWorld();
  const layer = adapter.getObject(path)!.children[0] as Mesh;
  expect(layer.userData.constructive3dLayer).toEqual({ base: 100, top: 400, deep: true });
  const eye = eyeAt(560), mirrored = eyeAt(560), uniforms = (layer.material as ShaderMaterial).uniforms;
  // The picture: drawn for depth once. A picture drawn inside it (water's mirror image) is from another eye, and
  // does not have the depth drawn again over the first.
  adapter.scene.onBeforeRender(gl, adapter.scene, eye, null as never);
  expect(gl.render).toHaveBeenCalledTimes(1);
  adapter.scene.onBeforeRender(gl, adapter.scene, mirrored, null as never);
  expect(gl.render).toHaveBeenCalledTimes(1);
  // In that inner picture the layer does not read a depth that is another eye's.
  layer.onBeforeRender(gl, adapter.scene, mirrored, layer.geometry, layer.material as ShaderMaterial, null as never);
  expect([uniforms.solid.value, uniforms.solidView.value.z]).toEqual([null, 0]);
  adapter.scene.onAfterRender(gl, adapter.scene, mirrored);
  // In the picture itself it does.
  layer.onBeforeRender(gl, adapter.scene, eye, layer.geometry, layer.material as ShaderMaterial, null as never);
  expect(uniforms.solid.value.isDepthTexture).toBe(true);
  expect(uniforms.solidView.value.toArray()).toEqual([1 / 640, 1 / 400, 1, 0]);
  expect(uniforms.solidInverse.value.equals(eye.projectionMatrixInverse)).toBe(true);
  // The shadows are the renderer's own again when the picture is done, and the next picture has its depth drawn afresh.
  expect(gl.shadowMap.autoUpdate).toBe(false);
  adapter.scene.onAfterRender(gl, adapter.scene, eye);
  expect(gl.shadowMap.autoUpdate).toBe(true);
  adapter.scene.onBeforeRender(gl, adapter.scene, eye, null as never);
  expect(gl.render).toHaveBeenCalledTimes(2);
  adapter.scene.onAfterRender(gl, adapter.scene, eye);
  // The walk through the layer stops there.
  const fragment = (layer.material as ShaderMaterial).fragmentShader;
  for (const part of ['uniform sampler2D solid;', 'if (solidView.z < 0.5) return 1e9;', 'vec2 uv = (gl_FragCoord.xy + aside) * solidView.xy;', 'if (reversed ? depth <= 0.0 : depth >= 1.0) return 1e9;',
    'vec4 view = solidInverse * vec4(uv * 2.0 - 1.0, reversed ? depth : depth * 2.0 - 1.0, 1.0);', 'return length(view.xyz / view.w);',
    'ends = min(ends, nearest);\n      if (ends <= far) discard;']) expect(fragment).toContain(part);
  // The depth is of a pixel's middle. On the outline of a hill against fog a pixel whose middle is hill is part fog,
  // and that part is drawn as the fog its neighbours see: left undrawn it is a notch of bare sky in the outline.
  for (const part of ['float nearest = solidAt(vec2(0.0));', 'if (solidView.z > 0.5 && nearest <= far) {',
    'vec4 beside = vec4(solidAt(vec2(-1.0, -1.0)), solidAt(vec2(1.0, -1.0)), solidAt(vec2(-1.0, 1.0)), solidAt(vec2(1.0, 1.0)));',
    'nearest = max(max(beside.x, beside.y), max(beside.z, beside.w));']) expect(fragment).toContain(part);
  adapter.dispose();
});
