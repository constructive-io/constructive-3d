import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';
import { type Camera, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, type Object3D, PerspectiveCamera, PlaneGeometry, Scene, ShaderLib, Vector3, type WebGLRenderer } from 'three';

import {
  Constructive3DThreeScene, drawMirror, eyeLit, glassStreetDrawn, mirrorDrawn, type MirrorPicture, surfaceDetail, WET_DRAWN, WET_DRAWN_MOST, WET_LIGHTS, WET_MIRROR_LIFT, WET_MIRROR_NEAR, wetMirror, wetMirrorDrawn,
  wetMirrored, wetMirrorOff, wetMirrorUniforms, windowGlass,
} from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

/** A renderer that keeps what it is asked: every `render` is a pass, and what was drawn into is remembered. */
function recording() {
  const info = { render: { frame: 0 } }, passes: { camera: Camera; into: unknown; held: unknown; on: number; busy: boolean; hidden: boolean[] }[] = [];
  let into: unknown = null;
  const watched: Object3D[] = [];
  const renderer = {
    info, xr: { enabled: false }, shadowMap: { autoUpdate: true }, state: { buffers: { depth: { setMask: () => undefined } } },
    getDrawingBufferSize: (size: { set(x: number, y: number): unknown }) => size.set(1280, 720),
    getRenderTarget: () => into, setRenderTarget: (target: unknown) => { into = target; },
    getClearColor: () => undefined, getClearAlpha: () => 1, setClearColor: () => undefined, clear: () => undefined,
    render: (_scene: Scene, camera: Camera) => {
      info.render.frame++;
      passes.push({ camera: camera.clone(), into, held: wetMirrorUniforms.map.value, on: wetMirrorUniforms.how.value.x, busy: mirrorDrawn.busy, hidden: watched.map(one => !one.visible) });
    },
  };
  return { renderer: renderer as unknown as WebGLRenderer, passes, watched, into: () => into };
}

test('a mirror image is the scene drawn for the eye turned over in the mirror, with nothing held that is drawn into', () => {
  const { renderer, passes, watched, into } = recording(), scene = new Scene(), camera = new PerspectiveCamera(50, 16 / 9, 0.1, 1000);
  const sky = new Mesh(new PlaneGeometry(), new MeshStandardMaterial()), house = new Mesh(new PlaneGeometry(), new MeshStandardMaterial());
  sky.renderOrder = -1e9;
  scene.add(sky, house);
  watched.push(sky, house);
  camera.position.set(4, 1.8, 10);
  camera.lookAt(4, 1, 0);
  camera.updateMatrixWorld(true);
  const picture: MirrorPicture = {};
  wetMirrorOff();
  expect(drawMirror(renderer, scene, camera, 0.5, picture, wetMirrorUniforms, object => object.renderOrder <= -1e8, WET_MIRROR_LIFT)).toBe(true);
  // One pass, into the mirror's own picture, half the size of the frame, from as far under the mirror as the eye is over it.
  expect(passes).toHaveLength(1);
  expect(passes[0].into).toBe(picture.target);
  expect([picture.target!.width, picture.target!.height]).toEqual([640, 360]);
  const under = new Vector3().setFromMatrixPosition(passes[0].camera.matrixWorld);
  expect(under.toArray().map(part => Math.round(part * 1e6) / 1e6)).toEqual([4, 2 * 0.5 - 1.8, 10]);
  // It looks at what the eye looks at, turned over: up where the eye looks down.
  const looks = passes[0].camera.getWorldDirection(new Vector3()), real = camera.getWorldDirection(new Vector3());
  expect(looks.x).toBeCloseTo(real.x, 6);
  expect(looks.y).toBeCloseTo(-real.y, 6);
  expect(looks.z).toBeCloseTo(real.z, 6);
  // While it was drawn nothing held the picture, the sky was hidden and the house was not, and it was known to be a mirror's.
  expect(passes[0]).toMatchObject({ held: null, on: 0, busy: true, hidden: [true, false] });
  // After: the picture is held, at the mirror's height, with how far a slope swings it; and everything is as it was.
  expect(wetMirrorUniforms.map.value).toBe(picture.target!.texture);
  expect(wetMirrorUniforms.how.value.x).toBe(1);
  expect(wetMirrorUniforms.how.value.y).toBe(0.5);
  expect(wetMirrorUniforms.how.value.z).toBeCloseTo(camera.projectionMatrix.elements[0], 9);
  expect(wetMirrorUniforms.how.value.w).toBeCloseTo(camera.projectionMatrix.elements[5], 9);
  expect(mirrorDrawn.busy).toBe(false);
  expect(into()).toBe(null);
  expect(sky.visible && house.visible).toBe(true);
  expect(renderer.shadowMap.autoUpdate).toBe(true);
  // A place on the mirror is in the picture where the eye sees it on the screen: the mirror's own level maps to itself.
  const at = new Vector3(4, 0.5, 2), seen = at.clone().project(camera), inPicture = at.clone().applyMatrix4(wetMirrorUniforms.matrix.value as never);
  expect(inPicture.x).toBeCloseTo(seen.x * 0.5 + 0.5, 5);
  expect(inPicture.y).toBeCloseTo(seen.y * 0.5 + 0.5, 5);
  // From under the mirror there is nothing to mirror: no pass, no picture held.
  camera.position.set(4, 0.2, 10);
  camera.updateMatrixWorld(true);
  expect(drawMirror(renderer, scene, camera, 0.5, picture, wetMirrorUniforms, () => false)).toBe(false);
  expect(passes).toHaveLength(1);
  expect(wetMirrorUniforms.map.value).toBe(null);
  expect(wetMirrorUniforms.how.value.x).toBe(0);
  picture.target!.dispose();
});

test('wet ground draws its mirror image once for a picture, for the picture\'s own eye, and only where a scene asks', () => {
  const { renderer, passes } = recording(), scene = new Scene(), camera = new PerspectiveCamera(), other = new PerspectiveCamera();
  const road = new MeshStandardMaterial(), wall = new MeshStandardMaterial(), ground = new Mesh(new PlaneGeometry(), road);
  let earlier = 0;
  road.onBeforeRender = () => { earlier++; };
  const removeRoad = wetMirrored(road), removeWall = wetMirrored(wall);
  camera.position.set(0, 1.7, 5);
  camera.updateMatrixWorld(true);
  other.position.set(0, 1.7, 5);
  other.updateMatrixWorld(true);
  const draw = (material: MeshStandardMaterial, eye: Camera = camera): void => material.onBeforeRender(renderer, scene, eye, ground.geometry, ground, null as never);
  const before = wetMirrorDrawn.count;
  try {
    // Nothing asked for: nothing drawn. What the material did before a picture it still does.
    wetMirrorOff();
    draw(road);
    expect(earlier).toBe(1);
    expect(passes).toHaveLength(0);
    // A scene asks, for this eye: the first of its ground to be drawn draws the image, and the rest of the picture has it.
    Object.assign(wetMirror, { level: 0, camera, pending: true });
    draw(wall, other);
    expect(passes).toHaveLength(0);
    ground.modelViewMatrix.identity();
    draw(wall);
    expect(passes).toHaveLength(1);
    expect(wetMirror.pending).toBe(false);
    expect(wetMirrorDrawn.count - before).toBe(1);
    // (The ground about to be drawn is placed again for the picture's eye: the image's eye had moved it.)
    expect(ground.modelViewMatrix.elements[14]).toBeCloseTo(-5, 9);
    draw(road);
    draw(wall);
    expect(passes).toHaveLength(1);
    // The next picture: once more.
    wetMirror.pending = true;
    draw(road);
    draw(road);
    expect(passes).toHaveLength(2);
    // Not while another mirror image is being drawn, which is not the picture.
    wetMirror.pending = true;
    mirrorDrawn.busy = true;
    draw(road);
    mirrorDrawn.busy = false;
    expect(passes).toHaveLength(2);
    expect(wetMirror.pending).toBe(true);
  } finally {
    mirrorDrawn.busy = false;
    removeRoad();
    // With one user left the picture is kept; with none it is let go, and the ground mirrors the sky alone.
    expect(wetMirrorUniforms.map.value).not.toBe(null);
    removeWall();
    expect(wetMirrorUniforms.map.value).toBe(null);
    expect(wetMirrorUniforms.how.value.x).toBe(0);
    expect(wetMirror.pending).toBe(false);
  }
  // Taken off, the material is as it was.
  road.onBeforeRender(renderer, scene, camera, ground.geometry, ground, null as never);
  expect(earlier).toBeGreaterThan(1);
  expect(passes).toHaveLength(2);
});

test('fine ground reads the mirror image where it is wet and at the mirror\'s height; paint and glass do not', () => {
  const compiled = (surface?: 'paint' | 'glass') => {
    const material = new MeshPhysicalMaterial(), remove = surfaceDetail(material, surface ? { surface } : {});
    const shader = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader };
    material.onBeforeCompile(shader as never, null as never);
    remove();
    return shader;
  };
  const ground = compiled();
  expect(ground.uniforms.c3dWetMirror).toBe(wetMirrorUniforms.map);
  expect(ground.uniforms.c3dWetMirrorMatrix).toBe(wetMirrorUniforms.matrix);
  expect(ground.uniforms.c3dWetMirrorHow).toBe(wetMirrorUniforms.how);
  const text = ground.fragmentShader;
  // Only with an image, only where the ground is wet, less the further it lies from the mirror's height.
  expect(text).toContain('if (c3dWetMirrorHow.x > 0.5 && c3dDetailDamp > 0.0) {');
  expect(text).toContain(`float c3dWetHere = c3dDetailDamp * (1.0 - smoothstep(${WET_MIRROR_NEAR.toFixed(3)}, ${(WET_MIRROR_NEAR * 2.5).toFixed(3)}, abs(c3dDetailAt.y - c3dWetMirrorHow.y)));`);
  // Drawn out toward the eye by the film's roughness, read nine times, each light given back some of its brightness.
  expect(text).toContain(`float c3dWetReach = min(material.roughness * material.roughness * ${WET_DRAWN.toFixed(2)}, ${WET_DRAWN_MOST.toFixed(3)}) * c3dWetMirrorHow.w;`);
  expect(text).toContain('for (int i = -4; i <= 4; i++) {');
  expect(text).toContain(`c3dWetOne.rgb *= 1.0 + ${WET_LIGHTS.toFixed(1)} * smoothstep(0.5, 2.0, max(c3dWetOne.r, max(c3dWetOne.g, c3dWetOne.b)));`);
  // It takes the place of the sky's light there, which still shows where the image is empty; the surface's own gloss decides how much is seen.
  expect(text).toContain('radiance = mix(radiance, c3dWetSeen.rgb + radiance * (1.0 - c3dWetSeen.a), c3dWetKept);');
  expect(text.indexOf('radiance = mix(radiance, c3dWetSeen.rgb')).toBeGreaterThan(text.indexOf('radiance += getIBLRadiance'));
  expect([WET_DRAWN, WET_DRAWN_MOST, WET_LIGHTS, WET_MIRROR_NEAR, WET_MIRROR_LIFT]).toEqual([1.2, 0.09, 8, 0.3, 0.04]);
  for (const surface of ['paint', 'glass'] as const) {
    expect(compiled(surface).uniforms.c3dWetMirror).toBeUndefined();
    expect(compiled(surface).fragmentShader).not.toContain('c3dWetMirror');
  }
});

test('a scene says before each picture whether its wet ground mirrors, and a picture drawn inside another changes nothing', () => {
  const made = (lines: string) => {
    const adapter = new Constructive3DThreeScene();
    adapter.applyFrameSnapshot(value(evaluateFrame(value(compileScene({ path: 'memory', text: `world sky on
${lines}
add /geo/h attributeSet
set points [{"position": [0, 4.7, 0], "kind": "spot", "aim": [0, -1, 0], "cone": 88, "penumbra": 1, "intensity": 22, "range": 30}]
set attributes []
add light
name lamps
light point
connect /geo/h/points /obj/lamps/points
` })), 0)));
    adapter.scene.updateMatrixWorld();
    return adapter;
  };
  const eye = (x: number, y = 1.8) => { const camera = new PerspectiveCamera(); camera.position.set(x, y, 0); camera.updateMatrixWorld(); return camera; };
  const begin = (adapter: Constructive3DThreeScene, camera: Camera) => adapter.scene.onBeforeRender(undefined as never, adapter.scene, camera, undefined as never, undefined as never, undefined as never);
  const end = (adapter: Constructive3DThreeScene) => adapter.scene.onAfterRender(undefined as never, adapter.scene, undefined as never, undefined as never, undefined as never, undefined as never);
  // Wet, with a mirror at a height: wanted for the picture's eye.
  const wet = made('world wet 0.9\nworld wet mirror 0.25'), camera = eye(3);
  begin(wet, camera);
  expect(wetMirror).toMatchObject({ level: 0.25, pending: true });
  expect(wetMirror.camera).toBe(camera);
  const near = eyeLit.value;
  expect(near).toBe(1);
  // A picture drawn inside it, from under the ground and far off: the mirror is not asked for again, nor is the
  // eye's own light worked out for that place.
  wetMirror.pending = false;
  begin(wet, eye(200, -1.8));
  expect(wetMirror.pending).toBe(false);
  expect(wetMirror.camera).toBe(camera);
  expect(eyeLit.value).toBe(near);
  end(wet);
  end(wet);
  // The next picture asks again; and from far off the eye is in the dark, as it is.
  begin(wet, eye(200));
  expect(wetMirror.pending).toBe(true);
  expect(eyeLit.value).toBe(0);
  end(wet);
  // Wet with no mirror asked for, and dry with one: none.
  for (const lines of ['world wet 0.9', 'world wet mirror 0']) {
    wetMirror.pending = true;
    const plain = made(lines);
    begin(plain, camera);
    expect(wetMirror.pending).toBe(false);
    expect(wetMirrorUniforms.how.value.x).toBe(0);
    end(plain);
  }
  // Rain wets the ground, and a scene in rain may ask.
  const rain = made('world rain 0.6\nworld wet mirror 0');
  begin(rain, camera);
  expect(wetMirror).toMatchObject({ level: 0, pending: true });
  end(rain);
  wetMirrorOff();
});

test('window glass does not draw its street again for a mirror image\'s eye', () => {
  const material = new MeshStandardMaterial(), remove = windowGlass(material, { fine: true });
  const { renderer } = recording(), scene = new Scene(), camera = new PerspectiveCamera(), pane = new Mesh(new PlaneGeometry(), material);
  Object.assign(renderer, { coordinateSystem: 2000, getActiveCubeFace: () => 0, getActiveMipmapLevel: () => 0 });
  try {
    const before = glassStreetDrawn.count;
    mirrorDrawn.busy = true;
    material.onBeforeRender(renderer, scene, camera, pane.geometry, pane, null as never);
    expect(glassStreetDrawn.count - before).toBe(0);
    mirrorDrawn.busy = false;
    material.onBeforeRender(renderer, scene, camera, pane.geometry, pane, null as never);
    expect(glassStreetDrawn.count - before).toBe(1);
  } finally {
    mirrorDrawn.busy = false;
    remove();
  }
});
