import { type Material, ShaderChunk } from 'three';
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
 *
 * A cut-out is a sheet, seen and lit from both sides, and it is one of many that cross: the leaves of a spray.
 * Where a shadow is looked up, a solid thing's surface is moved a little along its normal first, out of its own
 * shadow; a sheet whose normal points away from the light is moved behind itself by that, and half the leaves on
 * the sunny side of a tree are dark. And a shadow map cannot tell a leaf from the leaf a finger's width in front
 * of it: every spray shades itself, and the sunny side of the tree is as dark as the other. So under the sun a
 * cut-out is looked up some way toward the light, \`sheetLift\` scene units: what is nearer than that does not
 * shade it and what is further does. Sunlight goes about that far into a crown before the leaves have taken it
 * all, so the outside of a tree is lit on its sunny side, to that depth, and the inside of it and its far side
 * are in shade. (The way to the light is read from the shadow's own matrix, whose depth runs along it.)
 */
export const sheetLift = 0.9;
export function farCutout(material: Material): () => void {
  return patchMaterialShader(material, 'constructive-3d-far-cutout', shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <shadowmap_vertex>', ShaderChunk.shadowmap_vertex
      .replace('transformNormalByInverseViewMatrix( transformedNormal, viewMatrix )', 'vec3( 0.0 )')
      .replace('worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 )',
        `worldPosition - vec4( normalize( vec3( directionalShadowMatrix[ i ][ 0 ][ 2 ], directionalShadowMatrix[ i ][ 1 ][ 2 ], directionalShadowMatrix[ i ][ 2 ][ 2 ] ) ) * ${sheetLift.toFixed(2)}, 0 )`));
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
