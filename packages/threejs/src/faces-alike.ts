import type { Material } from 'three';

import { patchMaterialShader } from './material-shader.js';

/**
 * A sheet whose two faces are lit alike.
 *
 * A sheet drawn from both sides is lit, on its far side, as a thing facing the other way: a renderer turns its
 * normal about for the face that is seen from behind. That is right for a wall. It is wrong for a blade of grass,
 * which is given the normal of the ground it stands on so that a lawn is lit as a lawn: turned about, that normal
 * faces down into the earth, and every blade seen from behind is black. A mesh marked `facesAlike: true` is lit
 * by its normals as they are given, whichever face is seen.
 */
export function facesAlike(material: Material): () => void {
  return patchMaterialShader(material, 'constructive-3d-faces-alike', shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', /* glsl */`#include <normal_fragment_begin>
      #if defined(DOUBLE_SIDED) && !defined(FLAT_SHADED)
      // Turned about once for the far face, and here turned back.
      normal *= faceDirection;
      nonPerturbedNormal = normal;
      #endif`);
  });
}
