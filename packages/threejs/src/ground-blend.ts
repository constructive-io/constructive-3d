import type { Material, Texture } from 'three';

import { patchMaterialShader } from './material-shader.js';

/**
 * Ground of more than one kind, in one surface.
 *
 * Grass does not stop at a line and gravel begin. Where two kinds of ground meet there is a strip that is both: the
 * taller parts of one stand up through the other, stones lie out in the grass and grass comes up between the stones.
 * So a ground is drawn as a cover (its own image) with up to three more kinds laid over it, each by a weight that
 * an image the size of the whole ground gives (`mask`: its red, green and blue, one for each kind), and where a
 * weight is near a half the choice between the two is made grain by grain: by how high each kind stands there (its
 * lighter parts are its higher ones: the tops of stones, the crumbs of earth) and by a fine grain of chance. That is
 * how terrain is drawn in games (a "splat map" with a height blend); it costs one image of weights and no geometry.
 *
 * The mask's fourth part is the vigour of the cover itself, 0.5 for as it is: lower and it goes to straw and then thin, as
 * grass does where it is trodden or starved; higher and it is deep and dark, as it is in damp shade.
 */
export interface GroundBlendLayer {
  /** The kind's colours, repeating every `size` metres. */
  readonly map: Texture;
  /** Its relief, laid the same way. */
  readonly normalMap?: Texture;
  readonly size: number;
  /** How rough it is, 0 to 1. */
  readonly roughness: number;
  /** How light it is on the whole, 0 to 1: what is lighter than this stands higher. */
  readonly mean: number;
}

export interface GroundBlend {
  readonly mask: Texture;
  /** What the mask covers, in the mesh's own x and z: where it starts, and how wide and deep it is. */
  readonly rect: readonly [number, number, number, number];
  readonly layers: readonly GroundBlendLayer[];
}

const numbered = (count: number, make: (i: number) => string): string => Array.from({ length: count }, (_, i) => make(i)).join('\n');

/** Gives `material` the other kinds of ground laid over its own, in place. Returns what takes them off again. */
export function groundBlend(material: Material, blend: GroundBlend): () => void {
  const layers = blend.layers.slice(0, 3), count = layers.length;
  const key = 'constructive-3d-ground-' + layers.map(layer => (layer.normalMap ? 'n' : 'c')).join('');
  material.userData.constructive3dGround = count;
  const remove = patchMaterialShader(material, key, shader => {
    shader.uniforms.c3dBlendMask = { value: blend.mask };
    shader.uniforms.c3dBlendRect = { value: blend.rect };
    layers.forEach((layer, i) => {
      shader.uniforms['c3dBlendMap' + i] = { value: layer.map };
      if (layer.normalMap) shader.uniforms['c3dBlendNormal' + i] = { value: layer.normalMap };
      shader.uniforms['c3dBlendLayer' + i] = { value: [layer.size, layer.roughness, Math.max(layer.mean, 0.02)] };
    });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 c3dBlendAt;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  c3dBlendAt = transformed;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', /* glsl */`#define C3D_GROUND_BLEND
#include <common>
uniform sampler2D c3dBlendMask;
uniform vec4 c3dBlendRect;
${numbered(count, i => `uniform sampler2D c3dBlendMap${i};\nuniform vec3 c3dBlendLayer${i};${layers[i].normalMap ? `\nuniform sampler2D c3dBlendNormal${i};` : ''}`)}
varying vec3 c3dBlendAt;
// How much of each kind is here, and how much of the ground here is not its own cover.
vec3 c3dBlendWeight = vec3(0.0);
float c3dBlendCover = 0.0;
float c3dBlendHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
float c3dBlendNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(c3dBlendHash(i), c3dBlendHash(i + vec2(1.0, 0.0)), u.x), mix(c3dBlendHash(i + vec2(0.0, 1.0)), c3dBlendHash(i + vec2(1.0, 1.0)), u.x), u.y);
}`)
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
  {
    // The weights are read a little to one side, a different way at every hand's width: the image of them is
    // made of squares some inches across, and read straight its squares would show in every edge.
    vec2 c3dBlendAside = (vec2(c3dBlendNoise(c3dBlendAt.xz * 4.3 + 1.7), c3dBlendNoise(c3dBlendAt.xz * 4.3 + 23.1)) - 0.5) * 0.3
      + (vec2(c3dBlendNoise(c3dBlendAt.xz * 13.0 + 5.1), c3dBlendNoise(c3dBlendAt.xz * 13.0 + 41.7)) - 0.5) * 0.1;
    vec2 c3dBlendUv = (c3dBlendAt.xz + c3dBlendAside - c3dBlendRect.xy) / c3dBlendRect.zw;
    vec4 c3dBlendIs = texture2D(c3dBlendMask, clamp(c3dBlendUv, 0.0, 1.0));
    // The cover's own vigour: deep and dark above a half. Below it the cover loses its green, as grass does that
    // goes to straw: it is as light as it was, or a little lighter, and of straw's colour and not a brighter green.
    // Where it does worst it is thin as well, and the soil shows through it, duller and darker.
    float c3dBlendVigour = c3dBlendIs.a * 2.0 - 1.0;
    vec3 c3dBlendStraw = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1)) * vec3(1.42, 1.2, 0.74);
    diffuseColor.rgb = c3dBlendVigour < 0.0
      ? mix(mix(diffuseColor.rgb, c3dBlendStraw, min(1.0, -c3dBlendVigour * 2.0) * 0.8), c3dBlendStraw * vec3(0.72, 0.62, 0.56), max(0.0, -c3dBlendVigour * 2.0 - 1.0) * 0.8)
      : diffuseColor.rgb * mix(vec3(1.0), vec3(0.6, 0.78, 0.62), c3dBlendVigour);
    // A grain of chance at two sizes, a hand's width and a finger's. It is left out as it gets finer than a pixel:
    // far off the line between two kinds is where the weights say, and is soft.
    // (A pixel's size on the ground, taken between its length and its breadth: seen aslant it is long and narrow,
    // and judged by its length the grain would be given up while it can still be seen across.)
    float c3dBlendPixel = sqrt(length(dFdx(c3dBlendAt.xz)) * length(dFdy(c3dBlendAt.xz)));
    float c3dBlendGrain = (c3dBlendNoise(c3dBlendAt.xz * 2.7 + 3.9) - 0.5) * 0.8 * (1.0 - smoothstep(0.1, 0.6, c3dBlendPixel))
      + (c3dBlendNoise(c3dBlendAt.xz * 9.0) - 0.5) * (1.0 - smoothstep(0.03, 0.2, c3dBlendPixel))
      + (c3dBlendNoise(c3dBlendAt.xz * 41.0 + 7.3) - 0.5) * 0.6 * (1.0 - smoothstep(0.006, 0.04, c3dBlendPixel));
    float c3dBlendEdge = 0.035 + 0.5 * smoothstep(0.02, 0.3, c3dBlendPixel);
    float c3dBlendSeen = 1.0 - smoothstep(0.004, 0.03, c3dBlendPixel);
${numbered(count, i => `    {
      vec4 kind = texture2D(c3dBlendMap${i}, vec2(c3dBlendAt.x, -c3dBlendAt.z) / c3dBlendLayer${i}.x);
      // Its lighter parts stand higher, and are the first to show through and the last to be covered.
      float stands = (dot(kind.rgb, vec3(0.3333)) / c3dBlendLayer${i}.z - 1.0) * c3dBlendSeen;
      float weight = smoothstep(0.5 - c3dBlendEdge, 0.5 + c3dBlendEdge, c3dBlendIs.${'rgb'[i]} + stands * 0.22 + c3dBlendGrain * 0.34);
      // (Where there is none of it at all, or nothing else, chance does not put it there or take it away.)
      weight = mix(weight, step(0.5, c3dBlendIs.${'rgb'[i]}), smoothstep(0.42, 0.5, abs(c3dBlendIs.${'rgb'[i]} - 0.5)));
      diffuseColor.rgb = mix(diffuseColor.rgb, kind.rgb, weight);
      c3dBlendWeight.${'xyz'[i]} = weight;
      c3dBlendCover = max(c3dBlendCover, weight);
    }`)}
  }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + numbered(count, i => `  roughnessFactor = mix(roughnessFactor, c3dBlendLayer${i}.y, c3dBlendWeight.${'xyz'[i]});`))
      .replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
  #ifdef USE_NORMALMAP_TANGENTSPACE
${numbered(count, i => layers[i].normalMap ? `    if (c3dBlendWeight.${'xyz'[i]} > 0.0) normal = normalize(mix(normal, normalize(tbn * (texture2D(c3dBlendNormal${i}, vec2(c3dBlendAt.x, -c3dBlendAt.z) / c3dBlendLayer${i}.x).xyz * 2.0 - 1.0)), c3dBlendWeight.${'xyz'[i]}));` : '')}
  #endif`);
  });
  return () => {
    remove();
    delete material.userData.constructive3dGround;
  };
}
