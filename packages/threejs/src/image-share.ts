import type { Material } from 'three';

import { patchMaterialShader } from './material-shader.js';

/**
 * A mesh that takes less of its image in one place than another.
 *
 * One image is laid over the whole of a mesh, and says the same thing everywhere: the bark on a tree's young limbs
 * is as deeply cracked as the bark at the foot of its trunk, since it is the same image. With `imageShares`, one
 * number to a corner from 0 to 1, a mesh says how much of the image each place takes. Where it takes less, the
 * image's shade is drawn toward the image's own mean (`mean`, in light), so the place is no lighter or darker
 * for it, only plainer; and the image's relief (`normalImage`) is as much shallower.
 */
export function imageShare(material: Material, mean: number): () => void {
  return patchMaterialShader(material, 'constructive-3d-image-share', shader => {
    shader.uniforms.c3dImageMean = { value: mean };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float c3dImageShare;\nvarying float c3dImageTakes;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nc3dImageTakes = c3dImageShare;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float c3dImageMean;\nvarying float c3dImageTakes;')
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
      #ifdef USE_MAP
      {
        // What the image gave is taken back and given again in part.
        vec3 c3dShareGiven = texture2D(map, vMapUv).rgb;
        diffuseColor.rgb *= mix(vec3(c3dImageMean), c3dShareGiven, clamp(c3dImageTakes, 0.0, 1.0)) / max(c3dShareGiven, vec3(1e-3));
      }
      #endif`)
      .replace('#include <normal_fragment_maps>', /* glsl */`vec3 c3dSharePlain = normal;
      #include <normal_fragment_maps>
      #ifdef USE_NORMALMAP
      normal = normalize(mix(c3dSharePlain, normal, clamp(c3dImageTakes, 0.0, 1.0)));
      #endif`);
  });
}
