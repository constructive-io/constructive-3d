import { type BufferGeometry, type Camera, type Group, type Material, Matrix4, type Object3D, type PerspectiveCamera, type Scene, Vector4, type WebGLRenderer } from 'three';

import { drawMirror, type MirrorPicture, mirrorDrawn, ofSky, type WaterMirrorUniforms } from './water-mirror.js';

/**
 * Wet ground that mirrors what stands on it, and not only the sky and the highlights of the lights.
 *
 * A wet road at night is known by what is in it: the red, amber and green of a signal drawn out toward the eye, a
 * car's headlamps coming before the car does, a lit window lying across the pavement. None of those is a light of
 * the scene's that a wet surface could show a highlight of: they are things that glow, and a thing is seen in a
 * mirror only if the mirror has a picture of it.
 *
 * So where a scene says its wet ground mirrors (`world wet mirror`, a height), the scene is drawn once more for each
 * picture, from the eye's own place turned over in that height, as still water has it drawn (`drawMirror`): a
 * film of water on level ground is a plane mirror too, a rougher one. Ground that lies at that height and is wet
 * looks its image up there, drawn out toward the eye by as much as its film is rough, and standing water shows it
 * sharp. Ground higher or lower than that by a pace has none: a plane's image is not a slope's.
 *
 * One picture serves all the ground of a scene, and is drawn when the first wet ground of a picture is.
 */
export const wetMirrorUniforms: WaterMirrorUniforms = { map: { value: null }, matrix: { value: new Matrix4() }, how: { value: new Vector4(0, 0, 0, 0) } };

/**
 * What a scene says of the picture about to be drawn: the height its wet ground mirrors at (nothing: it does not),
 * the eye the picture is taken from, and whether the image for that picture is still to draw.
 */
export const wetMirror: { level?: number; camera?: Camera; pending: boolean } = { pending: false };

/** How far above its own level a wet mirror begins: the ground that lies in it is not in its image. */
export const WET_MIRROR_LIFT = 0.04;
/** How many times the mirror image of wet ground has been drawn: each is the scene once over, at half size. */
export const wetMirrorDrawn = { count: 0 };

const picture: MirrorPicture = {};
let users = 0;

/** Says there is no image: wet ground mirrors the sky alone, as it does with no mirror asked for. */
export function wetMirrorOff(): void {
  wetMirror.pending = false;
  wetMirrorUniforms.map.value = null;
  wetMirrorUniforms.how.value.set(0, 0, 0, 0);
}

/**
 * Has ground of `material` draw the scene's mirror image before it is drawn, if the scene asked for one and it is
 * not yet drawn for this picture (its shader reads `wetMirrorUniforms`). Returns what takes that off again.
 */
export function wetMirrored(material: Material): () => void {
  const earlier = material.onBeforeRender;
  users++;
  material.onBeforeRender = function (this: Material, renderer: WebGLRenderer, scene: Scene, camera: Camera, geometry: BufferGeometry, object: Object3D, group: Group): void {
    earlier.call(this, renderer, scene, camera, geometry, object, group);
    if (!wetMirror.pending || wetMirror.level === undefined || mirrorDrawn.busy || scene.overrideMaterial || camera !== wetMirror.camera || !(camera as PerspectiveCamera).isPerspectiveCamera) return;
    wetMirror.pending = false;
    if (!drawMirror(renderer, scene, camera as PerspectiveCamera, wetMirror.level, picture, wetMirrorUniforms, ofSky, WET_MIRROR_LIFT)) return;
    wetMirrorDrawn.count++;
    // The ground about to be drawn was in that picture too, and was left placed as its eye saw it.
    object.modelViewMatrix.multiplyMatrices(camera.matrixWorldInverse, object.matrixWorld);
    object.normalMatrix.getNormalMatrix(object.modelViewMatrix);
  };
  return () => {
    material.onBeforeRender = earlier;
    if (--users > 0) return;
    picture.target?.dispose();
    picture.target = undefined;
    wetMirrorOff();
  };
}
