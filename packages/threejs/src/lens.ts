import { LAMP_APART, LAMPS_ON, LAMPS_WARM } from '@constructive-3d/core';
import { Color, type Material } from 'three';

import { lampGlintCapped, lampLightCapped, patchMaterialShader } from './material-shader.js';

/**
 * How deep a colour must be for glass of it to be a lens: below the first, glass passes all of the lamp behind it,
 * and from the second it passes only its own colour. Depth is how far the colour's least part falls short of its
 * greatest, 0 for a grey and 1 for a pure colour.
 */
export const LENS_DEEP: readonly [number, number] = [0.45, 0.72];
/**
 * A lens is a filter, and a filter's light is purer than its paint: light goes through all its thickness, so what
 * it stops in part it stops nearly all of. Each part of a lens's colour is raised to this power for the light it
 * passes. So a green lens is green and not mint, however bright its lamp.
 */
export const LENS_PURE = 1.6;
/** And a filter stops most of its lamp: of the part it passes best, this much. A lit lens is not as bright as a bare lamp. */
export const LENS_THROUGH = 0.35;
/**
 * A lens is dark glass to the light that falls on it from outside: it gives back this much of its colour. So a lit
 * lens beside a street lamp is still its own colour, and is not washed pale by the lamp.
 */
export const LENS_DARK = 0.1;
/** The most the lamps glint in glass that is itself lit, and the most they light it, in the picture's light (`lampGlintCapped`, `lampLightCapped`). */
export const LENS_GLINT = 0.3;
export const LENS_LIT = 0.5;

/**
 * What glass of a colour passes of the lamp behind it, as a share of each of red, green and blue.
 *
 * The pale glass of a street lamp scatters its lamp's light and keeps none of it: the lamp is seen as it is, whatever
 * tint the glass has unlit. The lens of a signal is a filter: it passes its own colour and stops the rest, which is
 * why a green light is green whatever lamp is in it. So a face of deep colour on a thing that glows passes the glow
 * in its own colour made purer (`LENS_PURE`), and `LENS_THROUGH` of it in the part the colour is strongest in.
 */
export function lensPasses(color: readonly number[]): [number, number, number] {
  const most = Math.max(color[0], color[1], color[2]), least = Math.min(color[0], color[1], color[2]);
  const depth = most > 0 ? 1 - least / most : 0, edge = Math.min(1, Math.max(0, (depth - LENS_DEEP[0]) / (LENS_DEEP[1] - LENS_DEEP[0])));
  const deep = edge * edge * (3 - 2 * edge);
  return [0, 1, 2].map(part => 1 + ((most > 0 ? Math.pow(color[part] / most, LENS_PURE) * LENS_THROUGH : 1) - 1) * deep) as [number, number, number];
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
            c3dLensPass = mix(vec3(1.0), pow(max(vColor.rgb, vec3(0.0)) / max(c3dLensMost, 1.0e-4), vec3(${LENS_PURE.toFixed(2)})) * ${LENS_THROUGH.toFixed(2)}, c3dLensDeep);
            // A lit lens is dark glass to light from outside.
            diffuseColor.rgb *= mix(1.0, ${LENS_DARK.toFixed(2)}, c3dLensDeep * step(1.0e-5, max(c3dLensGlow.r, max(c3dLensGlow.g, c3dLensGlow.b))));
          }
          #endif
          totalEmissiveRadiance += c3dLensGlow * (c3dLensPass * c3dLensOn - 1.0);
        }`);
    // A lit lamp's own glass. Its lamp is a point of all its light to the renderer, a hand's breadth inside the
    // glass, and lights whatever of the globe is turned to it hundreds of times brighter than the glass glows:
    // nothing of a whole globe is, but at its rim, where a pixel is part glass and part sky, the glass is worked
    // out a little beyond its own edge and may be. One renderer finds such pixels where the next finds none, and the
    // picture's bloom spreads each into a ring of glare round the globe. Glass that is lit is seen by its own
    // light: no lamps shine on it, or glint in it, brighter than this.
    const lit = 'max(c3dLensGlow.r, max(c3dLensGlow.g, c3dLensGlow.b)) > 0.0';
    shader.fragmentShader = lampLightCapped(lampGlintCapped(shader.fragmentShader, LENS_GLINT, lit), LENS_LIT, lit);
  });
  return glow;
}

/** Where the sun stands, in degrees above the horizon: the lamps that come on at dusk go by it (`lampsOn`). The scene sets it at each frame; with no sun it is night. */
export const lampsSun = { value: -90 };

/**
 * The shader's part of `lampsOn` and `lampChance`: `c3dLampOn(place, sun)` is how far on a lamp at a place on the
 * ground is, for a sun so many degrees up. It is the same working as a lamp's own light is dimmed by, so a lantern
 * and its pool come on together, each lamp at its own moment.
 */
export const lampOnShader = /* glsl */ `
float c3dLampLattice(vec2 at) { return mod(at.x * 5.0 + at.y * 11.0 + mod(at.x * at.y, 7.0) * 3.0, 17.0) / 16.0; }
float c3dLampOnBy(float chance, float sun) {
  float begins = ${LAMPS_ON[0].toFixed(2)} - clamp(chance, 0.0, 1.0) * ${(LAMPS_ON[0] - LAMPS_ON[1] - LAMPS_WARM).toFixed(2)};
  return smoothstep(0.0, 1.0, (begins - sun) / ${LAMPS_WARM.toFixed(2)});
}
float c3dLampOn(vec2 place, float sun) {
  vec2 p = place / ${LAMP_APART.toFixed(1)}, i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return c3dLampOnBy(mix(mix(c3dLampLattice(i), c3dLampLattice(i + vec2(1.0, 0.0)), f.x), mix(c3dLampLattice(i + vec2(0.0, 1.0)), c3dLampLattice(i + vec2(1.0, 1.0)), f.x), f.y), sun);
}
`;

/**
 * A lamp's glass is looked at and its pool is looked by. A tenth of a lamp's light is already a bright globe
 * against the dusk, while a tenth of its pool is nothing on the pavement yet: drawn in step, the globes of a
 * street would look lit minutes before they light anything. So the glass comes on as its lamp's light raised to
 * this power: dull at first, and bright as the pool under it fills.
 */
export const LAMP_GLASS = 2;

const dusking = new WeakMap<Material, Map<number, Material>>();

/**
 * A material for the lit part of a lamp that comes on at dusk (a mesh that says `dusk`): a copy of `material`
 * whose glow is multiplied by how far on a lamp is where it stands (`lampOnShader`, `lampsSun`), kept. The material must have a glow
 * (`lensGlow`); one that has none is given back as it is.
 *
 * With `chance` (0 to 1) it does not go by where it stands: all of it comes on together, among the first of the
 * lamps (0) or the last (1). That is for the lamps of what moves: a car's lamps are switched by the car, and do
 * not swell and fade as it drives from where one street lamp has come on to where the next has not.
 */
export function duskGlow<T extends Material>(material: T, copied: (material: T) => T, chance?: number): T {
  if (!glows.has(material)) return material;
  const key = chance === undefined ? -1 : Math.min(1, Math.max(0, chance));
  if (!dusking.has(material)) dusking.set(material, new Map());
  const kept = dusking.get(material)!;
  let own = kept.get(key) as T | undefined;
  if (!own) {
    own = copied(material);
    shareLensGlow(material, own);
    patchMaterialShader(own, 'constructive-3d-dusk', shader => {
      shader.uniforms.c3dLampsSun = lampsSun;
      // Where on the ground this is: a copy of many stands where its own matrix puts it.
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec2 c3dLampAt;')
        .replace('#include <project_vertex>', `#include <project_vertex>
          {
            vec4 c3dLampPlace = vec4(transformed, 1.0);
            #ifdef USE_BATCHING
              c3dLampPlace = batchingMatrix * c3dLampPlace;
            #endif
            #ifdef USE_INSTANCING
              c3dLampPlace = instanceMatrix * c3dLampPlace;
            #endif
            c3dLampAt = (modelMatrix * c3dLampPlace).xz;
          }`);
      shader.fragmentShader = shader.fragmentShader
        .replace('uniform vec3 c3dLensGlow;', `uniform vec3 c3dLensGlow;\nuniform float c3dLampsSun;\nvarying vec2 c3dLampAt;\n${lampOnShader}`)
        .replace('float c3dLensOn = 1.0;', `float c3dLensOn = pow(${key < 0 ? 'c3dLampOn(c3dLampAt, c3dLampsSun)' : `c3dLampOnBy(${key.toFixed(4)}, c3dLampsSun)`}, ${LAMP_GLASS.toFixed(2)});`);
    });
    kept.set(key, own);
  }
  return own;
}
