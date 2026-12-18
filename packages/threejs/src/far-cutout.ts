import type { Material } from 'three';
import { patchMaterialShader } from './material-shader.js';

/**
 * A cut-out image that keeps its cover when it is drawn small.
 *
 * A leaf, or a spray of leaves, is an image with see-through places, and a pixel of it is drawn or not by whether
 * the image is more than half solid there. Drawn small, the image is read averaged over many of its pixels; a spray
 * is mostly gaps, so its average is under a half everywhere, and all of it is left out. A tree across a field
 * stands bare while the same tree close by is in full leaf.
 *
 * What should survive is the cover: where a third of the image is leaf, a third of the pixels should be drawn. So
 * as the image is read more coarsely the test stops being against a half and becomes a test against a number that
 * differs from pixel to pixel, evenly spread from 0 to 1: a place a third solid passes it at a third of its pixels
 * (Wyman and McGuire, Hashed Alpha Testing, 2017; the numbers are interleaved gradient noise, which has no clumps
 * for the eye to find). Read finely, the image is cut as it always was, and its outline is as sharp.
 */
export function farCutout(material: Material): () => void {
  return patchMaterialShader(material, 'constructive-3d-far-cutout', shader => {
    shader.fragmentShader = shader.fragmentShader.replace('#include <alphatest_fragment>', /* glsl */`
      #if defined( USE_ALPHATEST ) && defined( USE_MAP ) && ! defined( ALPHA_TO_COVERAGE )
      {
        // How many of the image's pixels one pixel of the picture covers, as a level of the image's pyramid.
        vec2 c3dCutTexels = vec2(textureSize(map, 0));
        vec2 c3dCutAcross = dFdx(vMapUv) * c3dCutTexels, c3dCutDown = dFdy(vMapUv) * c3dCutTexels;
        float c3dCutLevel = 0.5 * log2(max(max(dot(c3dCutAcross, c3dCutAcross), dot(c3dCutDown, c3dCutDown)), 1e-8));
        float c3dCutSpread = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
        if (diffuseColor.a < mix(alphaTest, 0.06 + 0.88 * c3dCutSpread, smoothstep(1.0, 3.0, c3dCutLevel))) discard;
      }
      #else
        #include <alphatest_fragment>
      #endif`);
  });
}
