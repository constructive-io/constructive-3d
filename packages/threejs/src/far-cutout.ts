import { DoubleSide, type Material, MeshDepthMaterial, RGBADepthPacking, ShaderChunk, type Texture } from 'three';
import type { MaterialShaderPatch } from './material-shader.js';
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
 * differs from place to place, evenly spread from 0 to 1: a place a third solid passes it at a third of its pixels
 * (Wyman and McGuire, Hashed Alpha Testing, 2017). Read finely, the image is cut as it always was, and its outline
 * is as sharp.
 *
 * The number belongs to the place on the sheet, not to the pixel of the picture. A crown is many sheets one behind
 * another, and a pixel should show sky only where every one of them lets it through: through six sheets each a
 * third solid, one pixel in eleven. A number that goes with the pixel is the same for all six, so each lets through
 * the same pixels, two in three of them, and the crown is a net with the sky showing through its meshes; and the
 * net is the pattern the numbers were dealt in, drawn across every far tree at one slant. So the number is hashed
 * from where on its own sheet a pixel falls, in steps about a pixel across: sheets differ, the cover of one behind
 * another multiplies up as it should, and what is left is grain with no weave in it, that stays on the leaves when
 * the eye moves. The steps are sized in powers of two, and between two sizes the two numbers are mixed, and the
 * mixture, which bunches toward the middle, is spread even again (the paper's equations 3 to 5).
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
 *
 * And the shadow a cut-out casts is drawn by the same test. A shadow is a picture of the scene from the light, a
 * coarse one: one pixel of it is some centimetres of leaf, where the image is read averaged, and cut against a
 * half a spray casts no shadow at all. So \`cutoutShadow\` gives the material a mesh of cut-outs is drawn into
 * shadows with: under a tree the shade is as thick as the tree.
 */
export const sheetLift = 0.9;
export function farCutout(material: Material): () => void {
  const { map } = material as Material & { map?: Texture | null };
  if (map && !shadows.has(map)) {
    const shadow = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map, alphaTest: material.alphaTest, side: DoubleSide });
    patchMaterialShader(shadow, 'constructive-3d-far-cutout', cut);
    shadows.set(map, shadow);
  }
  return patchMaterialShader(material, 'constructive-3d-far-cutout', (shader, renderer) => {
    shader.vertexShader = shader.vertexShader.replace('#include <shadowmap_vertex>', ShaderChunk.shadowmap_vertex
      .replace('transformNormalByInverseViewMatrix( transformedNormal, viewMatrix )', 'vec3( 0.0 )')
      .replace('worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 )',
        `worldPosition - vec4( normalize( vec3( directionalShadowMatrix[ i ][ 0 ][ 2 ], directionalShadowMatrix[ i ][ 1 ][ 2 ], directionalShadowMatrix[ i ][ 2 ][ 2 ] ) ) * ${sheetLift.toFixed(2)}, 0 )`));
    cut(shader, renderer);
  });
}

const shadows = new WeakMap<Texture, MeshDepthMaterial>();
/** The material a mesh of cut-outs is drawn into shadows with, or none when its material is not one made by \`farCutout\`. */
export function cutoutShadow(material: unknown): MeshDepthMaterial | undefined {
  const { map, alphaTest } = (material ?? {}) as { map?: Texture | null; alphaTest?: number };
  return map && alphaTest ? shadows.get(map) : undefined;
}

/** The test itself, written into a shader: the one a cut-out is drawn with, and the one its shadow is. */
const cut: MaterialShaderPatch = shader => {
    // Where on its own sheet a pixel falls: the place as the mesh has it, before it is stood anywhere or moved.
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 c3dCutAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nc3dCutAt = position;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      varying vec3 c3dCutAt;
      // A number from 0 to 1 for a whole-numbered place: no two places near each other alike.
      float c3dCutHash(vec3 cell) {
        uvec3 q = uvec3(ivec3(cell)) * uvec3(1597334673u, 3812015801u, 2798796415u);
        uint n = (q.x ^ q.y ^ q.z) * 1597334673u;
        n ^= n >> 16; n *= 2246822519u; n ^= n >> 13; n *= 3266489917u; n ^= n >> 16;
        return float(n >> 8) * (1.0 / 16777216.0);
      }`).replace('#include <alphatest_fragment>', /* glsl */`
      #if defined( USE_ALPHATEST ) && defined( USE_MAP ) && ! defined( ALPHA_TO_COVERAGE )
      {
        // How many of the image's pixels one pixel of the picture covers, as a level of the image's pyramid.
        vec2 c3dCutTexels = vec2(textureSize(map, 0));
        vec2 c3dCutAcross = dFdx(vMapUv) * c3dCutTexels, c3dCutDown = dFdy(vMapUv) * c3dCutTexels;
        float c3dCutLevel = 0.5 * log2(max(max(dot(c3dCutAcross, c3dCutAcross), dot(c3dCutDown, c3dCutDown)), 1e-8));
        // Steps on the sheet about a pixel across: the power of two under that size and the one over it.
        float c3dCutFine = -log2(max(max(length(dFdx(c3dCutAt)), length(dFdy(c3dCutAt))), 1e-7));
        float c3dCutPart = fract(c3dCutFine);
        float c3dCutMixed = mix(c3dCutHash(floor(exp2(floor(c3dCutFine)) * c3dCutAt)), c3dCutHash(floor(exp2(ceil(c3dCutFine)) * c3dCutAt)), c3dCutPart);
        // A mixture of two even numbers bunches toward a half: spread it even again.
        float c3dCutLess = clamp(min(c3dCutPart, 1.0 - c3dCutPart), 1e-4, 0.5);
        float c3dCutSpread = c3dCutMixed < 1.0 - c3dCutLess
          ? (c3dCutMixed < c3dCutLess ? c3dCutMixed * c3dCutMixed / (2.0 * c3dCutLess * (1.0 - c3dCutLess)) : (c3dCutMixed - 0.5 * c3dCutLess) / (1.0 - c3dCutLess))
          : 1.0 - (1.0 - c3dCutMixed) * (1.0 - c3dCutMixed) / (2.0 * c3dCutLess * (1.0 - c3dCutLess));
        if (diffuseColor.a < mix(alphaTest, 0.06 + 0.88 * c3dCutSpread, smoothstep(1.0, 3.0, c3dCutLevel))) discard;
      }
      #else
        #include <alphatest_fragment>
      #endif`);
};
