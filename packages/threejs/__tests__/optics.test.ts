import type { CompiledScene } from '@constructive-3d/core';

const { compileScene, evaluateFrame } = require('@constructive-3d/core') as typeof import('@constructive-3d/core');
const { Constructive3DThreeScene, fitCameraLens, unsupportedOptics } = require('../dist/index.js') as typeof import('../dist/index.js');

function frame(text: string) {
  const compiled = compileScene({ path: 'scene.c3d', text: 'add camera\nname eye\nview camera eye\n' + text });
  if ('diagnostics' in compiled) throw new Error(compiled.diagnostics[0].message);
  const snapshot = evaluateFrame(compiled.value as CompiledScene, 0);
  if ('diagnostics' in snapshot) throw new Error(snapshot.diagnostics[0].message);
  return snapshot.value;
}

const eye = (text: string) => frame(text).cameras.find(object => object.path === '/obj/eye')?.camera?.optics;

describe('camera optics in Three.js', () => {
  it('fits the field of view of a focal length to the shape of the picture', () => {
    const adapter = new Constructive3DThreeScene();
    adapter.applyFrameSnapshot(frame('focal 50'));
    const camera = adapter.getCamera('/obj/eye') as import('three').PerspectiveCamera;
    camera.aspect = 1;
    fitCameraLens(camera);
    expect(camera.fov).toBeCloseTo(26.99, 2);
    camera.aspect = 16 / 9;
    fitCameraLens(camera);
    expect(camera.fov).toBeCloseTo(22.895, 2);
    adapter.dispose();
  });

  it('reports motion blur as left out', () => {
    expect(unsupportedOptics(eye('shutter 180'))).toHaveLength(1);
    expect(unsupportedOptics(eye('fstop 2\nbloom 0.5\nglare 0.5'))).toEqual([]);
    expect(unsupportedOptics(undefined)).toEqual([]);
  });
});
