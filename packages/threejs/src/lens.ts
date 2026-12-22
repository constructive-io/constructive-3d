import { Color, type Material } from 'three';

import { patchMaterialShader } from './material-shader.js';

/**
 * How deep a colour must be for glass of it to be a lens: below the first, glass passes all of the lamp behind it,
 * and from the second it passes only its own colour. Depth is how far the colour's least part falls short of its
 * greatest, 0 for a grey and 1 for a pure colour.
 */
export const LENS_DEEP: readonly [number, number] = [0.45, 0.72];

/**
 * What glass of a colour passes of the lamp behind it, as a share of each of red, green and blue.
 *
 * The pale glass of a street lamp scatters its lamp's light and keeps none of it: the lamp is seen as it is, whatever
 * tint the glass has unlit. The lens of a signal is a filter: it passes its own colour and stops the rest, which is
 * why a green light is green whatever lamp is in it. So a face of deep colour on a thing that glows passes the glow
 * in its own colour, at the glow's strength in the part the colour is strongest in.
 */
export function lensPasses(color: readonly number[]): [number, number, number] {
  const most = Math.max(color[0], color[1], color[2]), least = Math.min(color[0], color[1], color[2]);
  const depth = most > 0 ? 1 - least / most : 0, edge = Math.min(1, Math.max(0, (depth - LENS_DEEP[0]) / (LENS_DEEP[1] - LENS_DEEP[0])));
  const deep = edge * edge * (3 - 2 * edge);
  return [0, 1, 2].map(part => 1 + ((most > 0 ? color[part] / most : 1) - 1) * deep) as [number, number, number];
}

const glows = new WeakMap<Material, { value: Color }>();

/** Where a material's glow is kept, if it was given one (`lensGlow`). */
export const lensGlowOf = (material: Material): { value: Color } | undefined => glows.get(material);

/** A copy of a material has the glow of the one it was copied from. */
export function shareLensGlow(from: Material, to: Material): void {
  const glow = glows.get(from);
  if (glow) glows.set(to, glow);
}

/**
 * Makes the faces of a material that are of deep colour pass its glow in their own colour (`lensPasses`), in place,
 * and returns where the glow is kept: an object's `emission`, which the caller sets. What else the material gives
 * off of itself (an `ambient`) is left as it is. Doing it twice is harmless.
 */
export function lensGlow(material: Material): { value: Color } {
  let glow = glows.get(material);
  if (glow) return glow;
  glows.set(material, glow = { value: new Color(0, 0, 0) });
  const kept = glow;
  patchMaterialShader(material, 'constructive-3d-lens', shader => {
    shader.uniforms.c3dLensGlow = kept;
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <emissivemap_pars_fragment>', '#include <emissivemap_pars_fragment>\nuniform vec3 c3dLensGlow;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          float c3dLensOn = 1.0;
          vec3 c3dLensPass = vec3(1.0);
          #ifdef USE_COLOR
          {
            float c3dLensMost = max(vColor.r, max(vColor.g, vColor.b)), c3dLensLeast = min(vColor.r, min(vColor.g, vColor.b));
            float c3dLensDeep = smoothstep(${LENS_DEEP[0].toFixed(2)}, ${LENS_DEEP[1].toFixed(2)}, c3dLensMost > 0.0 ? 1.0 - c3dLensLeast / c3dLensMost : 0.0);
            c3dLensPass = mix(vec3(1.0), vColor.rgb / max(c3dLensMost, 1.0e-4), c3dLensDeep);
          }
          #endif
          totalEmissiveRadiance += c3dLensGlow * (c3dLensPass * c3dLensOn - 1.0);
        }`);
  });
  return glow;
}

/** How far on the lamps that come on at dusk are, 0 to 1 (`lampsOn`). The scene sets it at each frame. */
export const lampsLit = { value: 1 };

const dusking = new WeakMap<Material, Material>();

/**
 * A material for the lit part of a lamp that comes on at dusk (a mesh that says `dusk`): a copy of `material`
 * whose glow is multiplied by how far such lamps are on (`lampsLit`), kept. The material must have a glow
 * (`lensGlow`); one that has none is given back as it is.
 */
export function duskGlow<T extends Material>(material: T, copied: (material: T) => T): T {
  if (!glows.has(material)) return material;
  let own = dusking.get(material) as T | undefined;
  if (!own) {
    own = copied(material);
    shareLensGlow(material, own);
    patchMaterialShader(own, 'constructive-3d-dusk', shader => {
      shader.uniforms.c3dLampsLit = lampsLit;
      shader.fragmentShader = shader.fragmentShader
        .replace('uniform vec3 c3dLensGlow;', 'uniform vec3 c3dLensGlow;\nuniform float c3dLampsLit;')
        .replace('float c3dLensOn = 1.0;', 'float c3dLensOn = c3dLampsLit;');
    });
    dusking.set(material, own);
  }
  return own;
}
