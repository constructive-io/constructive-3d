import {
  type Camera, Color, HalfFloatType, LinearFilter, LinearMipmapLinearFilter, type Material, Matrix4, type Mesh, type Object3D, PerspectiveCamera, Plane,
  type Scene, Vector2, Vector3, Vector4, type WebGLRenderer,
  WebGLRenderTarget, } from 'three';

/**
 * Water that mirrors the scene, and not only its sky.
 *
 * Still water is a plane mirror, and what a plane mirror shows is what an eye as far behind it as the real eye is in
 * front would see through it. So before the water is drawn the scene is drawn once more, from the eye's own place
 * turned over in the water's level, into a picture; and each place on the water looks its mirror image up in that
 * picture, where it would be if the water were flat (the planar reflection of Blinn and Newell, 1976, as games have
 * used it since). Ripples move where it looks: a slope that leans toward the eye by an angle swings what it mirrors
 * up by twice that angle, a slope that leans to one side swings it across by far less when the water is seen
 * along. That is why a lamp across a harbour is a long broken road of light on the water and not a spot.
 *
 * Only what stands on or over the water is drawn into the picture: nothing under its level, and not the sky, which
 * the water mirrors already from the light the scene is lit by. Where the picture is empty the sky shows.
 */
export interface WaterMirrorUniforms {
  /** The picture of the scene from under the water, or nothing when the water mirrors only the sky. */
  readonly map: { value: unknown };
  /** What takes a place in the world to its place in the picture. */
  readonly matrix: { value: Matrix4 };
  /** 1 while there is a picture; the water's level in the world; how far a slope of one moves the picture, across and up. */
  readonly how: { value: { x: number; y: number; z: number; w: number; set(x: number, y: number, z: number, w: number): unknown } };
}

/** A mirror image kept from one picture to the next: what it is drawn into. */
export interface MirrorPicture { target?: WebGLRenderTarget }
interface Mirror extends MirrorPicture { frame: number }

const mirrors = new WeakMap<Material, Mirror>();
const eye = new PerspectiveCamera(), bias = new Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
const place = new Vector3(), forward = new Vector3(), aim = new Vector3(), size = new Vector2(), cleared = new Color(), level = new Plane();
const cut = new Vector4(), corner = new Vector4();
/**
 * Whether a mirror image is being drawn now. What is drawn then is drawn for an eye under the mirror, which is not
 * the picture's eye: nothing that is worked out for the picture's eye should be worked out again for this one.
 */
export const mirrorDrawn = { busy: false };

/** The uniforms a water's material reads its mirror by: made once for a material and kept on it. */
export function waterMirrorUniforms(material: Material, make: () => WaterMirrorUniforms): WaterMirrorUniforms {
  return (material.userData.constructive3dWaterMirror ??= make()) as WaterMirrorUniforms;
}

/** Whether a thing is part of the sky: drawn before everything else, behind it. */
export const ofSky = (object: Object3D): boolean => object.renderOrder <= -1e8;

/**
 * Draws the scene's mirror image in the level `world` (a height in the world) for the eye `camera`, into `mirror`,
 * and sets `uniforms` to read it by. What `hide` says yes to is left out, and so is everything under the level, or
 * under `lift` above it (ground that lies in the mirror's own level is not in its image). The picture is half the
 * size of the frame. Gives false, and no picture, for an eye under the level.
 */
export function drawMirror(renderer: WebGLRenderer, scene: Scene, camera: PerspectiveCamera, world: number, mirror: MirrorPicture, uniforms: WaterMirrorUniforms,
  hide: (object: Object3D) => boolean, lift = 0): boolean {
  camera.getWorldPosition(place);
  // From under the mirror there is nothing to mirror.
  if (place.y <= world + 1e-3) { uniforms.map.value = null; uniforms.how.value.set(0, world, 0, 0); return false; }
  renderer.getDrawingBufferSize(size);
  const wide = Math.max(2, Math.min(2048, Math.round(size.x / 2))), high = Math.max(2, Math.min(2048, Math.round(size.y / 2)));
  if (!mirror.target || mirror.target.width !== wide || mirror.target.height !== high) {
    mirror.target?.dispose();
    // Light is kept as it is, far brighter than white where a lamp is: a lamp's image on water is a lamp's.
    mirror.target = new WebGLRenderTarget(wide, high, { type: HalfFloatType, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter, generateMipmaps: true });
  }
  // The eye turned over in the mirror: as far under it, looking as far up as the real one looks down.
  const real = camera;
  real.getWorldDirection(forward);
  aim.copy(place).add(forward);
  eye.position.set(place.x, 2 * world - place.y, place.z);
  eye.up.set(0, 1, 0).applyQuaternion(real.getWorldQuaternion(eye.quaternion));
  eye.up.y = -eye.up.y;
  eye.lookAt(aim.x, 2 * world - aim.y, aim.z);
  eye.near = real.near; eye.far = real.far;
  eye.projectionMatrix.copy(real.projectionMatrix);
  eye.projectionMatrixInverse.copy(real.projectionMatrixInverse);
  eye.updateMatrixWorld(true);
  uniforms.matrix.value.copy(bias).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
  // Nothing under the mirror's level is in a mirror image. The near side of what this eye sees is laid in that
  // level, by leaning its projection (Lengyel, Oblique View Frustum Depth Projection and Clipping, 2005):
  // the renderer's own clipping planes would stay set for the rest of the frame this is drawn in the middle of.
  level.set(forward.set(0, 1, 0), -(world + lift)).applyMatrix4(eye.matrixWorldInverse);
  cut.set(level.normal.x, level.normal.y, level.normal.z, level.constant);
  const lens = eye.projectionMatrix.elements;
  corner.set((Math.sign(cut.x) + lens[8]) / lens[0], (Math.sign(cut.y) + lens[9]) / lens[5], -1, (1 + lens[10]) / lens[14]);
  cut.multiplyScalar(2 / cut.dot(corner));
  lens[2] = cut.x; lens[6] = cut.y; lens[10] = cut.z + 1 - 0.003; lens[14] = cut.w;

  // Drawn without what is hidden, and without anything under the mirror's level.
  const hidden: Object3D[] = [];
  scene.traverse(object => { if (object.visible && hide(object)) { hidden.push(object); object.visible = false; } });
  const target = renderer.getRenderTarget(), shadows = renderer.shadowMap.autoUpdate, xr = renderer.xr.enabled;
  const background = scene.background, alpha = renderer.getClearAlpha();
  renderer.getClearColor(cleared);
  mirrorDrawn.busy = true;
  try {
    // A picture cannot be read while it is drawn into, nor so much as held by a shader that draws into it.
    uniforms.map.value = null;
    uniforms.how.value.set(0, world, 0, 0);
    scene.background = null;
    renderer.shadowMap.autoUpdate = false;
    renderer.xr.enabled = false;
    renderer.setRenderTarget(mirror.target);
    renderer.setClearColor(0x000000, 0);
    // What was drawn last may have left depth unwritable, and then it would not be cleared.
    renderer.state.buffers.depth.setMask(true);
    renderer.clear();
    renderer.render(scene, eye);
  } finally {
    mirrorDrawn.busy = false;
    scene.background = background;
    renderer.shadowMap.autoUpdate = shadows;
    renderer.xr.enabled = xr;
    renderer.setClearColor(cleared, alpha);
    renderer.setRenderTarget(target);
    for (const object of hidden) object.visible = true;
  }
  uniforms.map.value = mirror.target.texture;
  // A slope of one swings what is mirrored by two radians; this is how far that is in the picture, across and up.
  uniforms.how.value.set(1, world, real.projectionMatrix.elements[0], real.projectionMatrix.elements[5]);
  return true;
}

/**
 * Has a water mesh draw the scene's mirror image for itself before it is drawn. `height` is the water's level in
 * the mesh's own space. The picture is half the size of the frame, and is drawn once a frame however many times the
 * mesh is.
 */
export function waterMirror(mesh: Mesh, height: number): void {
  mesh.onBeforeRender = (renderer: WebGLRenderer, scene: Scene, camera: Camera): void => {
    const material = mesh.material as Material, uniforms = material.userData?.constructive3dWaterMirror as WaterMirrorUniforms | undefined;
    if (!uniforms || mirrorDrawn.busy || scene.overrideMaterial || !(camera as PerspectiveCamera).isPerspectiveCamera) return;
    let mirror = mirrors.get(material);
    if (!mirror) {
      mirrors.set(material, mirror = { frame: -1 });
      const made = mirror;
      material.addEventListener('dispose', () => { made.target?.dispose(); made.target = undefined; uniforms.map.value = null; uniforms.how.value.set(0, 0, 0, 0); });
    }
    if (mirror.frame === renderer.info.render.frame) return;
    mirror.frame = renderer.info.render.frame;
    // Drawn without the water itself, without the sky, and without anything under the water's level.
    drawMirror(renderer, scene, camera as PerspectiveCamera, place.set(0, height, 0).applyMatrix4(mesh.matrixWorld).y, mirror, uniforms,
      object => object === mesh || ofSky(object) || (object as Mesh).material === material);
  };
}
