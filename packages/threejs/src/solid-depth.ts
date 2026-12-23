import { type BufferGeometry, type Camera, DepthTexture, FloatType, type Material, type Mesh, NearestFilter, type Object3D, type Scene, Vector2, Vector4, type WebGLRenderer, WebGLRenderTarget } from 'three';

/**
 * How far off the first solid thing is, on every line of sight.
 *
 * A layer of cloud with depth is walked through by each line of sight, from where it comes into the layer to where it
 * leaves. But a line of sight that meets a hillside inside the layer goes no further: the cloud past the hillside is
 * not seen, and what cloud there is before it is all that lies over the hillside. Walked to the layer's far side
 * regardless, a hill standing out of fog is cut off level at the layer's top, as land is by water, when what is
 * seen of real fog is a slope going into it and paling as it goes (the light gathered and the light stopped along a
 * line of sight are added up only as far as the first surface: Pharr, Jakob and Humphreys, Physically Based
 * Rendering, on the equation of transfer).
 *
 * So before a picture with such a layer under the eye or round it, the scene is drawn once more without its sky, for
 * its depth alone, and each layer reads from that how far its walk may go.
 *
 * And before a picture from under such a layer, where something solid stands up through the layer's base: a hill
 * with its head in the fog, a tower. What stands in a fog pales into it from the base up, and what is behind the
 * fog is not seen. (Where nothing stands so high there is nothing for a walk to end at, and nothing more is drawn:
 * a street under fair-weather heaps costs what it did.)
 */

/**
 * How high a solid thing reaches, in the scene: the top of the box about it. (Of a mesh that is many copies, the box
 * about them all, worked out once.) Nothing that does not write depth is solid.
 */
export function solidTop(object: Object3D): number {
  const mesh = object as Mesh & { isInstancedMesh?: boolean; isBatchedMesh?: boolean; boundingBox?: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } } | null; computeBoundingBox?: () => void };
  if (!mesh.isMesh || !mesh.geometry) return -Infinity;
  const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as Material | undefined;
  if (!material || material.depthWrite === false || material.visible === false) return -Infinity;
  let box: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } } | null | undefined;
  if (mesh.isInstancedMesh || mesh.isBatchedMesh) {
    if (!mesh.boundingBox) mesh.computeBoundingBox?.();
    box = mesh.boundingBox;
  } else {
    const geometry = mesh.geometry as BufferGeometry;
    if (!geometry.boundingBox) geometry.computeBoundingBox();
    box = geometry.boundingBox;
  }
  if (!box || !(box.max.y >= box.min.y)) return -Infinity;
  // The highest corner of the box where it stands: each of its three ways adds the more of its two ends.
  const m = mesh.matrixWorld.elements;
  const top = m[13] + Math.max(m[1] * box.min.x, m[1] * box.max.x) + Math.max(m[5] * box.min.y, m[5] * box.max.y) + Math.max(m[9] * box.min.z, m[9] * box.max.z);
  return Number.isFinite(top) ? top : -Infinity;
}

export class Constructive3DSolidDepth {
  private target?: WebGLRenderTarget;
  private busy = false;
  /** The renderer whose shadows were drawn with the depth, and so are not drawn again with the picture. */
  private shadowed?: WebGLRenderer;

  /**
   * Draws it, where a layer of the scene needs it; and says on the scene what was drawn. Called before each picture:
   * but not before one that is drawn inside another (a mirror's), which is from another eye.
   */
  update(renderer: WebGLRenderer, scene: Scene, camera: Camera): void {
    if (this.busy) return;
    this.done();
    const eye = camera.matrixWorld.elements[13], sky: Object3D[] = [];
    let needed = false, over = Infinity;
    scene.traverseVisible(object => {
      const layer = object.userData.constructive3dLayer as { base: number; top: number; deep?: boolean } | undefined;
      if (!layer) return;
      sky.push(object);
      if (!layer.deep) return;
      const base = layer.base + object.matrixWorld.elements[13];
      if (eye > base) needed = true;
      else over = Math.min(over, base);
    });
    // Under every such layer: only where something solid stands up through the lowest of them.
    if (!needed && over < Infinity) {
      scene.traverseVisible(object => {
        if (!needed && !object.userData.constructive3dLayer && solidTop(object) > over) needed = true;
      });
    }
    if (!needed || !(camera as Camera & { isPerspectiveCamera?: boolean }).isPerspectiveCamera) {
      scene.userData.constructive3dSolid = undefined;
      return;
    }
    const outer = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const size = outer ? { x: outer.width, y: outer.height } : renderer.getDrawingBufferSize(new Vector2());
    const width = Math.max(1, Math.floor(size.x)), height = Math.max(1, Math.floor(size.y));
    if (!this.target || this.target.width !== width || this.target.height !== height) {
      this.dispose();
      const depth = new DepthTexture(width, height);
      depth.type = FloatType;
      depth.minFilter = depth.magFilter = NearestFilter;
      this.target = new WebGLRenderTarget(width, height, { depthTexture: depth, minFilter: NearestFilter, magFilter: NearestFilter });
      this.target.texture.name = 'constructive3d-solid-depth';
    }
    const xr = renderer.xr.enabled, background = scene.background;
    this.busy = true;
    try {
      for (const object of sky) object.visible = false;
      scene.background = null;
      renderer.xr.enabled = false;
      renderer.setRenderTarget(this.target);
      // What was drawn last may have left depth unwritable, and then it would not be cleared.
      renderer.state.buffers.depth.setMask(true);
      renderer.clear();
      renderer.render(scene, camera);
    } finally {
      this.busy = false;
      for (const object of sky) object.visible = true;
      scene.background = background;
      renderer.xr.enabled = xr;
      renderer.setRenderTarget(outer, face, level);
    }
    // The scene's shadows were drawn with it, as they have to be (a lit surface drawn before any shadow has been
    // is not drawn at all), and they are the picture's own: it does not draw them a second time.
    if (renderer.shadowMap.autoUpdate) {
      renderer.shadowMap.autoUpdate = false;
      this.shadowed = renderer;
    }
    // (Its depth, the size of a pixel of it, whether nearer is more, how a depth is turned back into a place before the
    // eye, and whose eye it is.)
    scene.userData.constructive3dSolid = {
      depth: this.target.depthTexture, view: new Vector4(1 / width, 1 / height, 1, renderer.capabilities?.reversedDepthBuffer ? 1 : 0),
      inverse: camera.projectionMatrixInverse, camera,
    };
  }

  /** After the picture: its renderer draws shadows for itself again. */
  done(): void {
    if (this.shadowed) this.shadowed.shadowMap.autoUpdate = true;
    this.shadowed = undefined;
  }

  dispose(): void {
    this.done();
    this.target?.depthTexture?.dispose();
    this.target?.dispose();
    this.target = undefined;
  }
}
