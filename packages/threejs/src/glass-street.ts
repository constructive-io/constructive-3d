import { type BufferGeometry, type Camera, Color, CubeCamera, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, type Material, type Object3D, type Scene, Vector3, WebGLCubeRenderTarget, type WebGLRenderer } from 'three';

import { mirrorDrawn } from './water-mirror.js';

/**
 * Glass that mirrors the street, and not only its sky.
 *
 * A window across the road from a row of houses shows that row, its trees and its pavement, sliding over the
 * curtains as one walks by; and the three faces of a bay show three different pieces of it. The light a scene is
 * lit by is its sky alone, so glass that mirrors only that is the same blank sheet in every pane.
 *
 * So the scene is drawn once more, all round, from where the eye is, into the six faces of a cube (the environment
 * map of Blinn and Newell, 1976, taken from the scene itself as Greene did, 1986), and the glass looks there for
 * what it mirrors. What a mirror shows is strictly what an eye behind it would see, and this is what the eye itself
 * sees in that direction: the two agree for whatever is much farther from the glass than the eye is, which across a
 * street it is. Only things are drawn into the cube, not the sky: where the cube is empty the glass mirrors the
 * sky as it did, from the light the scene is lit by, which has no sun's disc in it to be counted twice.
 * A layer of cloud with depth is sky here too. It is walked through for every pixel that looks at it, and drawn
 * into six faces for each pass of a picture it was several times the work of the picture itself: a camera over a
 * marine layer took twice as long a picture, and at some places the graphics card gave the whole of it up.
 *
 * The cube is drawn again when the eye has moved or a quarter of a second has gone by, and one cube serves every
 * window. While it is drawn, the windows in it mirror the sky alone, and hold no picture of the street at all.
 */
export const glassStreetUniforms = {
  /** The street round the eye, or nothing before it has been drawn. */
  c3dStreet: { value: null as unknown },
  /** 1 while there is a picture to mirror. */
  c3dStreetOn: { value: 0 },
};

/** How many times the street has been drawn for the glass: each is the scene six times over. */
export const glassStreetDrawn = { count: 0 };

/** How big each face of the cube is. A mirror image seen across a street is small in it, so it wants to be sharp. */
const face = 512;
/** Whether a thing is part of the sky: drawn before everything else, behind it, or a layer of cloud with depth. */
export const leftOutOfStreet = (object: Object3D): boolean => object.renderOrder <= -1e8 || (object.userData.constructive3dLayer as { deep?: boolean } | undefined)?.deep === true;

const place = new Vector3(), at = new Vector3(Infinity, 0, 0), cleared = new Color();
let target: WebGLCubeRenderTarget | undefined, eye: CubeCamera | undefined, when = -Infinity, pass = -1, users = 0, busy = false;

/** Has window glass of `material` mirror the scene round the eye (its shader reads `glassStreetUniforms`). Returns what takes that off again. */
export function glassStreet(material: Material): () => void {
  const earlier = material.onBeforeRender;
  users++;
  material.onBeforeRender = (renderer: WebGLRenderer, scene: Scene, camera: Camera, _geometry: BufferGeometry, object: Object3D): void => {
    // (Nor for a mirror image, which is drawn for an eye under the mirror: the street round that eye is not wanted.)
    if (busy || mirrorDrawn.busy || scene.overrideMaterial) return;
    camera.getWorldPosition(place);
    const now = typeof performance === 'undefined' ? Date.now() : performance.now();
    // One picture of the street serves an eye that has not moved: for the whole of the pass it was drawn in, however long
    // that pass takes (a slow renderer is still on the same picture a quarter of a second later), and after it for a moment.
    if (target && place.distanceToSquared(at) <= 4e-4 && (renderer.info.render.frame === pass || now - when <= 250)) return;
    if (!target || !eye) {
      target = new WebGLCubeRenderTarget(face, { type: HalfFloatType, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
      eye = new CubeCamera(0.3, 4000, target);
    }
    glassStreetDrawn.count++;
    at.copy(place);
    when = now;
    eye.position.copy(place);
    const hidden: Object3D[] = [];
    scene.traverse(one => { if (one.visible && leftOutOfStreet(one)) { hidden.push(one); one.visible = false; } });
    const shadows = renderer.shadowMap.autoUpdate, xr = renderer.xr.enabled, background = scene.background, alpha = renderer.getClearAlpha();
    renderer.getClearColor(cleared);
    busy = true;
    try {
      // A texture cannot be read while it is being drawn into, nor so much as held by a shader that draws into it:
      // a pane drawn into the picture with the picture still in its hand is refused by the machine and left out.
      glassStreetUniforms.c3dStreetOn.value = 0;
      glassStreetUniforms.c3dStreet.value = null;
      scene.background = null;
      renderer.setClearColor(0x000000, 0);
      renderer.shadowMap.autoUpdate = false;
      renderer.xr.enabled = false;
      eye.update(renderer, scene);
    } finally {
      // (Each face was a pass of its own; the pass that asked goes on from here under the last one's number.)
      pass = renderer.info.render.frame;
      busy = false;
      scene.background = background;
      renderer.setClearColor(cleared, alpha);
      renderer.shadowMap.autoUpdate = shadows;
      renderer.xr.enabled = xr;
      for (const one of hidden) one.visible = true;
    }
    glassStreetUniforms.c3dStreet.value = target.texture;
    glassStreetUniforms.c3dStreetOn.value = 1;
    // The pane about to be drawn was in that picture too, and was left placed as its last face saw it.
    object.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld);
    object.normalMatrix.getNormalMatrix(object.modelViewMatrix);
  };
  return () => {
    material.onBeforeRender = earlier;
    if (--users > 0) return;
    target?.dispose();
    target = eye = undefined;
    at.set(Infinity, 0, 0);
    glassStreetUniforms.c3dStreet.value = null;
    glassStreetUniforms.c3dStreetOn.value = 0;
  };
}
