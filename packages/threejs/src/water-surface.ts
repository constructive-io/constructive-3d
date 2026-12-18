/**
 * What makes a mesh marked `water` look like water.
 *
 * The mesh brings the water's colour, its long waves as geometry and how sharply it mirrors. What is added here is
 * what is too small or too quick to build: ripples at three sizes that travel with time and catch the sun as
 * glitter, each fading out where it shrinks below a pixel so the distance does not shimmer; a body that is dark
 * seen from above and a mirror of the sky seen along it, which is how water reflects; light coming through the
 * crest of a wave that has the sun behind it; and foam on the crests of water rough enough to break.
 *
 * It is a patch on the scene's own material, so the water is lit, shadowed and fogged as everything else is, and
 * mirrors whatever the scene is lit by. The treatment follows the sea of Fly for Fog by William Chen.
 */
import { type Material, MeshPhysicalMaterial, Vector3, Vector4 } from 'three';

import { patchMaterialShader } from './material-shader.js';

/** What every water surface reads each frame: the scene keeps it up to date. */
export const waterFrame = {
  time: { value: 0 },
  /** Toward the sun (or the moon), in the world. */
  sun: { value: new Vector3(0, 1, 0) },
  /** The sun's colour times its strength. */
  sunColor: { value: new Vector3(1, 1, 1) },
  /** How wet the ground is, 0 to 1 (\`world wet\`): read by what is drawn as a fine surface. */
  wet: { value: 0 },
};

export interface WaterSurface {
  /** How rough the small ripples are, 0 (a mirror) to 1 (open sea). */
  readonly chop: number;
  /** How much the crests break into foam, 0 to 1. */
  readonly foam: number;
  /** Where the surface lies when still, and how far above that its highest crest stands. Foam and the light through a crest need both. */
  readonly level?: number;
  readonly swell?: number;
}

const declarations = /* glsl */`
uniform float c3dWaterTime;
uniform vec3 c3dWaterSun;
uniform vec3 c3dWaterSunColor;
uniform vec4 c3dWaterKind;
varying vec3 c3dWaterAt;
varying float c3dWaterLift;
float c3dWaterHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float c3dWaterNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(c3dWaterHash(i), c3dWaterHash(i + vec2(1.0, 0.0)), u.x), mix(c3dWaterHash(i + vec2(0.0, 1.0)), c3dWaterHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
/** The slope of five trains of ripples, the longest \`size\` from crest to crest, each shorter one running another way. */
vec2 c3dWaterTrains(vec2 p, float t, float size, float pixel) {
  vec2 slope = vec2(0.0), dir = vec2(0.8, 0.6);
  float k = 6.2831853 / size, amp = 1.0;
  for (int i = 0; i < 5; i++) {
    // Deep water: a longer ripple runs faster.
    float phase = dot(p, dir) * k + t * sqrt(9.81 * k) * (1.0 + 0.07 * float(i));
    // Sharpened: crests are narrower than troughs.
    float s = sin(phase), c = cos(phase);
    // A ripple smaller than a few pixels is not drawn: it would only shimmer.
    slope += dir * c * (1.0 + 0.6 * s) * amp * (1.0 - smoothstep(0.08, 0.3, pixel * k / 6.2831853));
    dir = mat2(0.5403, -0.8415, 0.8415, 0.5403) * dir;
    k *= 1.63;
    amp *= 0.74;
  }
  return slope;
}`;

/** Makes `material` a water surface. Returns it; doing it twice is harmless. */
export function waterSurface<T extends Material>(material: T, surface: WaterSurface): T {
  if (material instanceof MeshPhysicalMaterial) {
    // Water bends light less than glass does, so head-on it mirrors only a fiftieth of what falls on it.
    material.ior = 1.333;
    material.metalness = 0;
  }
  const kind = { value: new Vector4(Math.min(1, Math.max(0, surface.chop)), Math.min(1, Math.max(0, surface.foam)), surface.level ?? 0, Math.max(0, surface.swell ?? 0)) };
  material.userData.constructive3dWater = true;
  patchMaterialShader(material, 'constructive-3d-water-surface', shader => {
    Object.assign(shader.uniforms, { c3dWaterTime: waterFrame.time, c3dWaterSun: waterFrame.sun, c3dWaterSunColor: waterFrame.sunColor, c3dWaterKind: kind });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 c3dWaterAt;\nvarying float c3dWaterLift;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        c3dWaterAt = (modelMatrix * vec4(transformed, 1.0)).xyz;
        // How far the surface leans here: it is steepest on the face of a wave.
        c3dWaterLift = transformed.y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + declarations)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Seen from above, water is the dark of its depth; little light comes back out of it.
        diffuseColor.rgb *= 0.32;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 c3dWaterUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        // Seen from above, water shows its top. Where a steep crest has folded over, what is seen is still the top.
        if (dot(normal, c3dWaterUp) < 0.0 && cameraPosition.y > c3dWaterAt.y) normal = -normal;
        float c3dWaterFace = sign(dot(normal, c3dWaterUp));
        // A ripple smaller than a pixel is not drawn: it would only shimmer. What it would have done is kept as roughness.
        float c3dWaterPixel = max(length(dFdx(c3dWaterAt.xz)), length(dFdy(c3dWaterAt.xz))), c3dWaterChop = c3dWaterKind.x;
        vec2 c3dWaterTilt = c3dWaterTrains(c3dWaterAt.xz, c3dWaterTime, 7.0, c3dWaterPixel) * 0.035
          + c3dWaterTrains(c3dWaterAt.zx * vec2(1.0, -1.0) + 13.0, c3dWaterTime, 1.9, c3dWaterPixel) * 0.05
          + c3dWaterTrains(c3dWaterAt.xz * mat2(0.6, -0.8, 0.8, 0.6) + 5.0, c3dWaterTime, 0.45, c3dWaterPixel) * 0.045;
        // The wind does not blow evenly: there are streets of smoother water between the rougher.
        float c3dWaterGust = 0.55 + 0.9 * c3dWaterNoise(c3dWaterAt.xz * 0.035 + vec2(c3dWaterTime * 0.02, 0.0));
        c3dWaterTilt *= c3dWaterChop * c3dWaterGust;
        normal = normalize(normal - (viewMatrix * vec4(c3dWaterTilt.x, 0.0, c3dWaterTilt.y, 0.0)).xyz * c3dWaterFace);
        // A wave turned away from the eye would mirror what is under the horizon, and nothing is: over water that is
        // more water, as bright as the sky just above it. So such a face is turned toward the eye until what it
        // mirrors is the sky at the horizon.
        if (c3dWaterFace > 0.0 && !isOrthographic) {
          vec3 c3dWaterEye = normalize(vViewPosition);
          float c3dWaterNeed = (0.03 + max(dot(c3dWaterEye, c3dWaterUp), 0.0)) * 0.5 - dot(normal, c3dWaterEye);
          if (c3dWaterNeed > 0.0) normal = normalize(normal + c3dWaterEye * c3dWaterNeed);
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        {
          float pixel = max(length(dFdx(c3dWaterAt.xz)), length(dFdy(c3dWaterAt.xz)));
          // Far water is rougher to the eye: the ripples that are no longer drawn still scatter the light.
          roughnessFactor = clamp(roughnessFactor + c3dWaterKind.x * (0.06 * smoothstep(0.05, 0.5, pixel / 0.45) + 0.1 * smoothstep(0.05, 0.5, pixel / 1.9) + 0.1 * smoothstep(0.05, 0.5, pixel / 7.0)), 0.0, 1.0);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 view = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
          vec3 sun = normalize((viewMatrix * vec4(c3dWaterSun, 0.0)).xyz);
          // Light through a crest: where the surface leans and the sun is ahead of the eye and low, the water glows its own green.
          // How near the top of a wave this is: 0 at the level, 1 at the highest crest.
          float crest = c3dWaterKind.w > 0.0 ? clamp((c3dWaterLift - c3dWaterKind.z) / c3dWaterKind.w, -1.0, 1.0) : 0.0;
          float ahead = pow(max(dot(-view, sun), 0.0), 3.0), thin = smoothstep(0.25, 0.9, crest);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(0.55, 1.0, 0.8) * c3dWaterSunColor * ahead * thin * 0.9;
          // Foam: on rough water the crests break, in patches, and the white is drawn out behind them.
          float foam = c3dWaterKind.y;
          if (foam > 0.0) {
            float streak = c3dWaterNoise(c3dWaterAt.xz * 0.9 + c3dWaterTime * 0.15) * 0.6 + c3dWaterNoise(c3dWaterAt.xz * 2.7 - c3dWaterTime * 0.1) * 0.4;
            float patchy = c3dWaterNoise(c3dWaterAt.xz * 0.05 + 3.0);
            float white = smoothstep(0.9, 1.05, crest * (0.5 + 0.5 * foam) + streak * 0.35 + patchy * 0.2 - 0.15);
            diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.95), white);
            // Foam is white in any light: it scatters what little there is.
            totalEmissiveRadiance += white * (c3dWaterSunColor * 0.22 + vec3(0.1));
          }
        }`);
  });
  return material;
}
