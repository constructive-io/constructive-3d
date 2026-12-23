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
 * mirrors whatever the scene is lit by.
 *
 * How the ripples are worked out. Water waves add: the surface is a sum of trains, each of one length, and on deep
 * water a train of wave number k turns at sqrt(g k), so long ripples outrun short ones (the linear theory; Tessendorf,
 * "Simulating Ocean Water", 2001). A wind raises ripples of every length, most of them running near the wind and
 * fewer the further off it they bear. Summed as plain trains, a handful of them cross in a regular hatch that no
 * water has, because each real train is a group of finite length and width. So each ripple here is a packet: strong
 * in some places and absent in others, its crests bent, and the places it is strong travel at half its own speed,
 * which is the speed of a group on deep water. Nothing in it repeats: no image is laid over the water in tiles.
 *
 * What is too small for a pixel is not drawn, or it would flicker as the eye moves. What it would have done to the
 * light is kept, as roughness: the slopes of a sea are spread about the mean as a bell curve whose width grows with
 * the wind (Cox and Munk, 1954), and a rougher mirror is what many unseen slopes amount to (Bruneton, Neyret and
 * Holzschuch, "Real-time Realistic Ocean Lighting", 2010).
 */
import { type Material, Matrix4, MeshPhysicalMaterial, Vector2, Vector3, Vector4 } from 'three';

import { gridNumberShader } from './grid-number.js';
import { patchMaterialShader } from './material-shader.js';
import { waterMirrorUniforms } from './water-mirror.js';

/** What every water surface reads each frame: the scene keeps it up to date. */
export const waterFrame = {
  time: { value: 0 },
  /** Toward the sun (or the moon), in the world. */
  sun: { value: new Vector3(0, 1, 0) },
  /** The sun's colour times its strength. */
  sunColor: { value: new Vector3(1, 1, 1) },
  /** How wet the ground is, 0 to 1 (\`world wet\`): read by what is drawn as a fine surface. */
  wet: { value: 0 },
  /** How hard it is raining, 0 to 1 (\`world rain\`): rings where the drops fall on standing water. */
  rain: { value: 0 },
};

export interface WaterSurface {
  /** How rough the small ripples are, 0 (a mirror) to 1 (open sea). */
  readonly chop: number;
  /** How much the crests break into foam, 0 to 1. */
  readonly foam: number;
  /** Where the surface lies when still, and how far above that its highest crest stands. Foam and the light through a crest need both. */
  readonly level?: number;
  readonly swell?: number;
  /** The compass bearing its ripples run toward, in degrees (north is -z, east is +x). East where it does not say. */
  readonly toward?: number;
  /** How widely the ripples' bearings spread about that: 0 all one way, 1 from every side. 0.5 where it does not say. */
  readonly spread?: number;
  /** How big the squares are that its built waves are cut into, and how steep those waves are (the root mean square of their slope). */
  readonly square?: number;
  readonly slope?: number;
  /** How steep the waves are that were too short to build: they are drawn as roughness everywhere. */
  readonly unbuilt?: number;
  /** How hard it is raining on it, 0 (not at all) to 1 (a downpour): rings where the drops fall. */
  readonly rain?: number;
  /**
   * A shore along one edge. The mesh then carries \`c3dShore\` at each corner: how deep the water is there (less than
   * 0 up the beach) and how much of its waves has broken. This is the bed's slope, how far the swash runs up the
   * beach from the still waterline, the seconds from one wave to the next, the way the shore lies (x and z) and
   * the colour of the bed.
   */
  readonly shore?: { readonly slope: number; readonly swash: number; readonly period: number; readonly to: readonly [number, number]; readonly bed?: readonly [number, number, number] };
}

const declarations = /* glsl */`
uniform float c3dWaterTime;
uniform vec3 c3dWaterSun;
uniform vec3 c3dWaterSunColor;
uniform vec4 c3dWaterKind;
uniform vec4 c3dWaterWind;
uniform vec3 c3dWaterBuilt;
uniform vec4 c3dWaterShore;
uniform vec2 c3dWaterShoreTo;
uniform vec3 c3dWaterBed;
uniform sampler2D c3dWaterMirror;
uniform vec4 c3dWaterMirrorHow;
varying vec4 c3dWaterMirrorAt;
varying vec3 c3dWaterAt;
varying float c3dWaterLift;
varying vec2 c3dWaterShelf;
// At a shore: how much of the place is foam, how much is sand the water has just left, and how shallow it is (1 at the waterline).
float c3dWaterWhite = 0.0, c3dWaterSand = 0.0, c3dWaterShoal = 0.0;
// How far under the horizon a face would have mirrored, 0 to 1.
float c3dWaterUnder = 0.0;
// The number of a square (p is whole), in whole numbers (gridNumberShader): the same water in any renderer. And
// another of it for each turn of its ring and each thing asked of it (which: 1 to 7).
${gridNumberShader('c3dWater')}
float c3dWaterHash(vec2 p) { highp ivec2 cell = ivec2(floor(p + 0.5)); return c3dWaterUnit(uvec3(uvec2(cell), 0x27d4eb2fu)); }
float c3dWaterHash(vec2 p, float turn, int which) { highp ivec2 cell = ivec2(floor(p + 0.5)); return c3dWaterUnit(uvec3(uvec2(cell), uint(int(floor(turn + 0.5))) * 8u + uint(which))); }
float c3dWaterNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(c3dWaterHash(i), c3dWaterHash(i + vec2(1.0, 0.0)), u.x), mix(c3dWaterHash(i + vec2(0.0, 1.0)), c3dWaterHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
/**
 * How much of the water one pixel covers, across its longer way. Measured on the surface as it lies it would be too
 * small on the face of a wave that leans toward the eye, and the far water is all such faces, the backs being hidden:
 * so it is also worked out for level water (the angle of a pixel, times the distance squared, over the eye's height
 * above the water), and the larger is taken.
 */
/**
 * Rain: how the rings of the drops that have fallen near a place tilt the surface there.
 *
 * A drop sets off waves of every length. The slowest waves water has are 1.7 centimetres long and travel at 23
 * centimetres a second: shorter ones are drawn by surface tension and longer ones by gravity, and both are
 * quicker. So nothing spreads slower than that, the ring a drop makes is a packet a few centimetres long that
 * runs out at about 30 centimetres a second, and it is calm again inside. Its height falls as its
 * circumference grows, and it is gone in a second or so (the ripples of capillary-gravity waves; Lamb,
 * Hydrodynamics, 1932). Drops fall on a grid of squares, one square in every so many at a time, each at a
 * place and a moment of its own; two grids of different sizes are laid over each other so that neither shows.
 */
vec2 c3dWaterRings(vec2 p, float t, float rain) {
  vec2 tilt = vec2(0.0);
  for (int layer = 0; layer < 2; layer++) {
    float size = layer == 0 ? 0.74 : 1.07, lasts = layer == 0 ? 1.25 : 1.6;
    vec2 q = mat2(0.8, 0.6, -0.6, 0.8) * p / size + float(layer) * 17.3, cell = floor(q);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 c = cell + vec2(float(i), float(j));
      float beat = t / lasts + c3dWaterHash(c, 0.0, 1) * 7.0, turn = floor(beat), age = fract(beat);
      if (c3dWaterHash(c, turn, 2) > rain) continue;
      vec2 d = (q - c - vec2(c3dWaterHash(c, turn, 3), c3dWaterHash(c, turn, 4))) * size;
      float r = length(d), front = 0.3 * age * lasts + 0.012, x = r - front;
      tilt += d / max(r, 1e-3) * sin(x * 125.0) * exp(-x * x * 420.0) * (1.0 - age) * (1.0 - age) * 0.5 / sqrt(front * 30.0);
    }
  }
  return tilt;
}
float c3dWaterFootprint() {
  float lying = max(length(dFdx(c3dWaterAt.xz)), length(dFdy(c3dWaterAt.xz)));
  if (isOrthographic) return lying;
  vec3 toward = normalize(vViewPosition);
  float angle = max(length(dFdx(toward)), length(dFdy(toward))), far = length(vViewPosition);
  return max(lying, angle * far * far / max(abs(cameraPosition.y - c3dWaterKind.z), 0.3));
}
/**
 * The slope of eight packets of ripples, the longest \`size\` from crest to crest. Each bears a different way off the
 * wind, most of them near it; each is there in about half of all places, in patches some five ripples long and
 * eight wide, and absent between, so that which ripples cross differs from place to place and no weave of them
 * runs on; the patches travel at half the ripple's speed; each has its crests bent. \`band\` tells one call from another.
 *
 * Crests on real water are short and crooked. Two trains of straight ones that cross weave a lattice of diamonds,
 * which is seen at once in the sun's road, so every crest is also pushed along its way by up to half its length,
 * differently from place to place and for each packet. What pushes it drifts downwind with the group.
 */
// Which way along the water the eye looks at this place, and how much narrower a pixel is there than it is long.
vec2 c3dWaterLook = vec2(1.0, 0.0);
float c3dWaterNarrow = 1.0;
vec2 c3dWaterPackets(vec2 p, float t, float size, float pixel, float band) {
  vec2 slope = vec2(0.0), wind = c3dWaterWind.xy;
  float k = 6.2831853 / size, amp = 1.0;
  vec2 knot = (p - wind * 0.5 * sqrt(9.81 * size / 6.2831853) * t) / size;
  vec2 wide = vec2(c3dWaterNoise(knot * 0.45 + vec2(band * 7.3, 3.1)), c3dWaterNoise(knot * 0.45 + vec2(31.7, band * 4.9))) - 0.5;
  vec2 fine = vec2(c3dWaterNoise(knot * 1.7 + vec2(band * 2.3, 57.0)), c3dWaterNoise(knot * 1.7 + vec2(83.1, band * 6.1))) - 0.5;
  for (int i = 0; i < 8; i++) {
    float fi = float(i);
    // How far off the wind it bears, -1 to 1: no two the same, and more of them near the wind than far from it.
    float off = fract(0.5 + fi * 0.618034 + band * 0.37) * 2.0 - 1.0;
    // The shorter the ripple, the more widely it strays: long waves keep to the wind and short ones do not.
    float angle = off * (0.35 + 0.65 * abs(off)) * 2.4 * min(1.3, c3dWaterWind.z * (1.0 + 0.3 * band));
    vec2 dir = vec2(wind.x * cos(angle) - wind.y * sin(angle), wind.x * sin(angle) + wind.y * cos(angle));
    // Deep water: a longer ripple runs faster, and a group of them at half that.
    float turns = sqrt(9.81 * k), along = dot(p, dir), across = dot(p, vec2(-dir.y, dir.x));
    vec2 group = vec2((along - 0.5 * turns / k * t) / 5.0, across / 8.0) * k / 6.2831853 + vec2(fi * 13.7, band * 5.1);
    float strength = smoothstep(0.36, 0.64, c3dWaterNoise(group)) * 2.0, bend = c3dWaterNoise(group * 0.53 + 41.0) - 0.5;
    float crook = dot(mix(wide, fine, fi / 7.0), vec2(cos(fi * 2.4), sin(fi * 2.4)));
    float phase = along * k - turns * t + bend * (9.0 + 4.0 * band) + crook * 5.0 + fi * 2.4;
    // Sharpened: crests are narrower than troughs.
    float s = sin(phase), c = cos(phase);
    // A ripple smaller than a few pixels is not drawn: it would only shimmer. But a pixel on water seen along is
    // many times longer than it is wide, and a ripple is small in it only by how far the pixel reaches the way the
    // ripple runs. One that runs across the line of sight is still drawn where one running along it is long gone:
    // those are the streaks the eye sees water by from low down. (The footprint of a pixel is an ellipse, and each
    // wave is filtered by the ellipse's width its own way: Heckbert, Fundamentals of Texture Mapping, 1989.)
    float runs = dot(dir, c3dWaterLook), span = pixel * sqrt(runs * runs + (1.0 - runs * runs) * c3dWaterNarrow * c3dWaterNarrow);
    slope += dir * c * (1.0 + 0.6 * s) * amp * strength * (1.0 - smoothstep(0.08, 0.3, span * k / 6.2831853));
    k *= 1.27 + 0.09 * fract(fi * 0.754877 + band * 0.3);
    amp *= 0.85;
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
  // A compass bearing: north is -z and east is +x.
  const bearing = (surface.toward ?? 90) * Math.PI / 180;
  const wind = { value: new Vector4(Math.sin(bearing), -Math.cos(bearing), Math.min(1, Math.max(0, surface.spread ?? 0.5)), Math.min(1, Math.max(0, surface.rain ?? 0))) };
  const built = { value: new Vector3(Math.max(1e-3, surface.square ?? 1), Math.max(0, surface.slope ?? 0), Math.max(0, surface.unbuilt ?? 0)) };
  const beach = surface.shore, bed = beach?.bed ?? [0.585, 0.447, 0.228];
  const shore = { value: new Vector4(beach?.slope ?? 0, beach?.swash ?? 0, beach && beach.period > 0 ? Math.PI * 2 / beach.period : 0, beach ? 1 : 0) };
  const shoreTo = { value: new Vector2(beach?.to[0] ?? 0, beach?.to[1] ?? 1) }, bedColor = { value: new Vector3(bed[0], bed[1], bed[2]) };
  material.userData.constructive3dWater = true;
  // What the water mirrors of the scene, where a mesh of it draws that: nothing until one does (see `waterMirror`).
  const mirror = waterMirrorUniforms(material, () => ({ map: { value: null }, matrix: { value: new Matrix4() }, how: { value: new Vector4(0, 0, 0, 0) } }));
  patchMaterialShader(material, 'constructive-3d-water-surface', shader => {
    Object.assign(shader.uniforms, { c3dWaterTime: waterFrame.time, c3dWaterSun: waterFrame.sun, c3dWaterSunColor: waterFrame.sunColor, c3dWaterKind: kind, c3dWaterWind: wind, c3dWaterBuilt: built, c3dWaterShore: shore, c3dWaterShoreTo: shoreTo, c3dWaterBed: bedColor,
      c3dWaterMirror: mirror.map, c3dWaterMirrorMatrix: mirror.matrix, c3dWaterMirrorHow: mirror.how });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 c3dShore;\nuniform mat4 c3dWaterMirrorMatrix;\nuniform vec4 c3dWaterMirrorHow;\nvarying vec4 c3dWaterMirrorAt;\nvarying vec3 c3dWaterAt;\nvarying float c3dWaterLift;\nvarying vec2 c3dWaterShelf;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        c3dWaterShelf = c3dShore;
        c3dWaterAt = (modelMatrix * vec4(transformed, 1.0)).xyz;
        // Where this place is in the picture of the scene mirrored, were the water level here (see \`waterMirror\`).
        c3dWaterMirrorAt = c3dWaterMirrorMatrix * vec4(c3dWaterAt.x, c3dWaterMirrorHow.y, c3dWaterAt.z, 1.0);
        // How far the surface leans here: it is steepest on the face of a wave.
        c3dWaterLift = transformed.y;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + declarations)
      .replace('#include <map_fragment>', `
        #ifdef USE_MAP
        {
          // The water's colour comes as an image that repeats. Laid as it is the repeat shows, as a lattice of the
          // same pale and dark places. So it is read twice, each at a size and a turn of its own, far larger than it
          // was made, and the two are mixed by a noise that does not repeat: its tones are kept, in drifts a street
          // across, and no two places are alike.
          vec2 c3dWaterLaid = vMapUv * 0.37 + 0.11 * vec2(c3dWaterNoise(c3dWaterAt.xz * 0.021), c3dWaterNoise(c3dWaterAt.zx * 0.021 + 9.0));
          vec2 c3dWaterTurned = mat2(0.7986, -0.6018, 0.6018, 0.7986) * vMapUv * 0.171 + 0.37;
          diffuseColor *= mix(texture2D(map, c3dWaterLaid), texture2D(map, c3dWaterTurned), c3dWaterNoise(c3dWaterAt.xz * 0.013 + 5.0));
        }
        #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        // Seen from above, water is the dark of its depth; little light comes back out of it.
        diffuseColor.rgb *= 0.32;
        if (c3dWaterShore.w > 0.0) {
          float deep = c3dWaterShelf.x, t = c3dWaterTime;
          vec2 p = c3dWaterAt.xz, lie = vec2(-c3dWaterShoreTo.y, c3dWaterShoreTo.x);
          // Foam is a lace: a web of white with clear water in its holes, carried in toward the beach.
          vec2 q = p - c3dWaterShoreTo * t * 0.7;
          float web = 1.0 - smoothstep(0.0, 0.16, abs(c3dWaterNoise(q * 1.3) - 0.5)) * smoothstep(0.0, 0.2, abs(c3dWaterNoise(q * 3.1 + 7.0) - 0.5));
          float froth = c3dWaterNoise(q * 0.45 + vec2(0.0, t * 0.05));
          if (deep > 0.0) {
            // Shallow water is clear: the bed shows through it, and red light is lost first, so over sand it is
            // green and then blue before it is the dark of deep water (Beer's law, there and back).
            vec3 through = exp(-deep * 2.0 * vec3(0.45, 0.12, 0.09));
            c3dWaterShoal = exp(-deep * 0.8);
            diffuseColor.rgb = mix(diffuseColor.rgb, c3dWaterBed * 0.55 * through, c3dWaterShoal * 0.85);
            // Where the waves have broken there is foam, more of it the more has broken, and it is left lying on
            // the water behind them all the way in.
            float broken = c3dWaterShelf.y;
            // It is thickest on the crest that is breaking, a white line along the beach, and between crests it is
            // what the last one left: lace, in drifts.
            float crest = clamp((c3dWaterLift - c3dWaterKind.z) / max(deep * 0.39, 0.03), 0.0, 1.0);
            c3dWaterWhite = smoothstep(0.3, 0.6, broken * (0.16 + 0.5 * froth + 0.9 * crest * crest) + (web - 0.5) * 0.35 * broken);
          } else {
            // Up the beach from the still waterline: the swash runs up and drains back with each wave, a little out
            // of step from one stretch of beach to the next, and what it has left is wet sand.
            float up = -deep / max(c3dWaterShore.x * c3dWaterShore.y, 1e-4);
            float along = dot(p, lie);
            float beat = c3dWaterShore.z * t + 6.2831853 * (c3dWaterNoise(vec2(along * 0.045, 3.0)) + 0.35 * c3dWaterNoise(vec2(along * 0.21, 9.0)));
            // It comes up quickly and goes back slowly, and no two waves run as far.
            float wave = floor(beat / 6.2831853), turn = fract(beat / 6.2831853);
            float far = 0.5 + 0.45 * c3dWaterHash(vec2(wave, floor(along * 0.02)));
            float front = far * (turn < 0.3 ? smoothstep(0.0, 0.3, turn) : 1.0 - smoothstep(0.3, 1.0, turn) * 0.9) + 0.06 * (c3dWaterNoise(vec2(along * 0.6, wave)) - 0.5);
            // The sand is wet as far as the last few waves ran, and its edge is ragged.
            if (up > 0.86 + 0.14 * c3dWaterNoise(vec2(along * 0.35, 1.0)) || up > 1.0) discard;
            float covered = 1.0 - smoothstep(front - 0.015, front + 0.015, up);
            vec3 sand = c3dWaterBed * mix(0.42, 0.62, smoothstep(0.5, 1.0, up));
            diffuseColor.rgb = mix(sand, sand * 0.9 + vec3(0.03, 0.045, 0.05), covered);
            // The front of the swash is a line of foam, and lace lies on the water behind it.
            c3dWaterWhite = covered * clamp(smoothstep(front - 0.12, front, up) * 0.95 + web * 0.5 * smoothstep(front - 0.6, front, up), 0.0, 1.0);
            c3dWaterSand = 1.0 - covered;
            c3dWaterShoal = 1.0;
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.93), c3dWaterWhite);
        }`)
      // The image of its ripples is not laid over it: it repeats, and the packets below are the ripples.
      .replace('#include <normal_fragment_maps>', `
        vec3 c3dWaterUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
        // Seen from above, water shows its top. Where a steep crest has folded over, what is seen is still the top.
        if (dot(normal, c3dWaterUp) < 0.0 && cameraPosition.y > c3dWaterAt.y) normal = -normal;
        float c3dWaterFace = sign(dot(normal, c3dWaterUp));
        // The long waves are built into the surface, corner by corner. Where a square of it is smaller than a pixel
        // they can no longer be told apart, and drawn they would be ruled lines that crawl. So there the surface is
        // shaded as level; what the waves did to the light is kept as roughness (below).
        float c3dWaterLevel = smoothstep(0.4, 1.6, c3dWaterFootprint() / c3dWaterBuilt.x);
        normal = normalize(mix(normal, c3dWaterUp * c3dWaterFace, c3dWaterLevel));
        // The renderer also roughens a surface by how fast its built normals turn from pixel to pixel. Far off they
        // turn many times within one pixel, and that roughness would be the same ruled lines.
        nonPerturbedNormal = normalize(mix(nonPerturbedNormal, c3dWaterUp * sign(dot(nonPerturbedNormal, c3dWaterUp)), c3dWaterLevel));
        // A ripple smaller than a pixel is not drawn: it would only shimmer. What it would have done is kept as roughness.
        float c3dWaterPixel = c3dWaterFootprint(), c3dWaterChop = c3dWaterKind.x;
        if (!isOrthographic) {
          vec3 c3dWaterToward = normalize(vViewPosition);
          vec2 c3dWaterFrom = c3dWaterAt.xz - cameraPosition.xz;
          c3dWaterLook = c3dWaterFrom / max(length(c3dWaterFrom), 1e-4);
          // Across the line of sight a pixel is as wide as its angle times how far off it is.
          c3dWaterNarrow = clamp(max(length(dFdx(c3dWaterToward)), length(dFdy(c3dWaterToward))) * length(vViewPosition) / max(c3dWaterPixel, 1e-6), 0.04, 1.0);
        }
        vec2 c3dWaterTilt = c3dWaterPackets(c3dWaterAt.xz, c3dWaterTime, 7.0, c3dWaterPixel, 0.0) * 0.035
          + c3dWaterPackets(c3dWaterAt.xz, c3dWaterTime, 1.9, c3dWaterPixel, 1.0) * 0.05
          + c3dWaterPackets(c3dWaterAt.xz, c3dWaterTime, 0.45, c3dWaterPixel, 2.0) * 0.045;
        // Where the surface is cut too coarsely to have built its shorter waves, they are ripples too: from the
        // length the squares stop at, down to where the ripples above begin.
        if (c3dWaterBuilt.x * 3.3 > 9.0) c3dWaterTilt += c3dWaterPackets(c3dWaterAt.xz, c3dWaterTime, c3dWaterBuilt.x * 3.3, c3dWaterPixel, 3.0) * 0.04;
        // The wind does not blow evenly: there are streets of smoother water between the rougher.
        // Seen from a height that is most of what water looks like: ruffled where a gust is on it, and slick between.
        float c3dWaterGust = 0.3 + 1.3 * smoothstep(0.3, 0.72, c3dWaterNoise(c3dWaterAt.xz * 0.035 + vec2(c3dWaterTime * 0.02, 0.0)) * 0.65
          + c3dWaterNoise(c3dWaterAt.xz * 0.11 - vec2(0.0, c3dWaterTime * 0.03)) * 0.35);
        // Very shallow water cannot carry ripples of any size, and sand has none.
        c3dWaterTilt *= c3dWaterChop * c3dWaterGust * (1.0 - 0.8 * c3dWaterShoal) * (1.0 - c3dWaterSand);
        // Rain: the rings of its drops, as far off as a ring is still a few pixels across.
        if (c3dWaterWind.w > 0.0 && c3dWaterPixel < 0.07) c3dWaterTilt += c3dWaterRings(c3dWaterAt.xz, c3dWaterTime, c3dWaterWind.w) * (1.0 - smoothstep(0.025, 0.07, c3dWaterPixel)) * (1.0 - c3dWaterSand);
        normal = normalize(normal - (viewMatrix * vec4(c3dWaterTilt.x, 0.0, c3dWaterTilt.y, 0.0)).xyz * c3dWaterFace);
        // A wave turned away from the eye would mirror what is under the horizon, and nothing is: over water that is
        // more water, as bright as the sky just above it. So such a face is turned toward the eye until what it
        // mirrors is the sky at the horizon.
        if (c3dWaterFace > 0.0 && !isOrthographic) {
          vec3 c3dWaterEye = normalize(vViewPosition);
          float c3dWaterNeed = (0.03 + max(dot(c3dWaterEye, c3dWaterUp), 0.0)) * 0.5 - dot(normal, c3dWaterEye);
          if (c3dWaterNeed > 0.0) { normal = normalize(normal + c3dWaterEye * c3dWaterNeed); c3dWaterUnder = smoothstep(0.0, 0.16, c3dWaterNeed); }
        }`)
      .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
        #if defined( RE_IndirectSpecular )
        // The back of a wave that would have mirrored under the horizon mirrors the sea beyond it: the face of the
        // next wave, which leans toward it and is dark, as any water looked down into is. The steeper the back, the
        // less of what it shows is sky. Without this every back is the one flat grey of the horizon.
        radiance *= 1.0 - 0.5 * c3dWaterUnder;
        if (c3dWaterMirrorHow.x > 0.5 && c3dWaterMirrorAt.w > 0.0) {
          // What stands on or over the water is mirrored in it. A level place mirrors what the picture has at its own
          // place; a slope swings that: up or down by twice its lean toward the eye, and across by twice its lean
          // to the side times how steeply the water is looked down on, which seen along the water is very little.
          vec3 facing = inverseTransformDirection(normal, viewMatrix);
          vec2 lean = facing.xz / max(abs(facing.y), 0.3), toEye = cameraPosition.xz - c3dWaterAt.xz;
          float away = length(toEye);
          toEye /= max(away, 1e-4);
          float down = clamp((cameraPosition.y - c3dWaterAt.y) / max(length(cameraPosition - c3dWaterAt), 1e-4), 0.0, 1.0);
          vec2 swing = vec2(dot(lean, vec2(-toEye.y, toEye.x)) * down * c3dWaterMirrorHow.z, -dot(lean, toEye) * c3dWaterMirrorHow.w);
          vec2 at = c3dWaterMirrorAt.xy / c3dWaterMirrorAt.w;
          swing = clamp(swing, vec2(-0.03, -0.2), vec2(0.03, 0.2));
          // Slopes too small to see spread it the same two ways, mostly up and down: the image is drawn out toward
          // the eye. It is read five times along that, from a picture as blurred as the spread is wide.
          float spread = min(material.roughness * material.roughness * 0.7, 0.05);
          vec2 reach = vec2(spread * down * c3dWaterMirrorHow.z, spread * c3dWaterMirrorHow.w);
          float lod = min(log2(1.0 + max(reach.x, reach.y * 0.25) * float(textureSize(c3dWaterMirror, 0).y)), 2.5);
          vec4 seen = vec4(0.0);
          for (int i = -2; i <= 2; i++) {
            float w = i == 0 ? 0.36 : abs(float(i)) < 1.5 ? 0.24 : 0.08;
            seen += w * textureLod(c3dWaterMirror, clamp(at + swing + vec2(0.0, reach.y * float(i) * 0.5), 0.002, 0.998), lod);
          }
          // A lamp is thousands of times as bright as the wall it lights, and a scene's lamps are drawn only a few
          // times as bright: a picture cannot hold more. Spread out by the ripples, their images would be lost,
          // where a real lamp's is the brightest thing on the water. So what is brighter than white in the
          // picture is taken to be a light, and its image is given back some of what the picture could not hold.
          seen.rgb *= 1.0 + 5.0 * smoothstep(0.5, 2.0, dot(seen.rgb, vec3(0.2126, 0.7152, 0.0722)));
          // The picture holds light over what it covered: where it is empty the sky shows, as it did.
          float kept = (1.0 - c3dWaterWhite) * (1.0 - smoothstep(0.985, 1.0, max(abs(at.x * 2.0 - 1.0), abs(at.y * 2.0 - 1.0))));
          radiance = mix(radiance, seen.rgb + radiance * (1.0 - seen.a), kept);
        }
        #endif`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        {
          float pixel = c3dWaterFootprint();
          // Far water is rougher to the eye: the ripples that are no longer drawn still scatter the light.
          roughnessFactor = clamp(roughnessFactor + c3dWaterKind.x * (0.06 * smoothstep(0.05, 0.5, pixel / 0.45) + 0.1 * smoothstep(0.05, 0.5, pixel / 1.9) + 0.1 * smoothstep(0.05, 0.5, pixel / 7.0)), 0.0, 1.0);
          // And so do the built waves, where they are shaded as level. A mirror with slopes of variance s on it is as
          // rough as one whose alpha squared is 2s more (alpha is roughness squared).
          float level = smoothstep(0.4, 1.6, pixel / c3dWaterBuilt.x);
          // Waves too short to have been built at all are that everywhere.
          // And rain's rings, further off than they can be drawn: water in rain is dull, a mirror gone matt.
          float rained = c3dWaterWind.w * 0.004 * smoothstep(0.025, 0.07, pixel);
          roughnessFactor = clamp(pow(pow(roughnessFactor, 4.0) + 2.0 * (c3dWaterBuilt.y * c3dWaterBuilt.y * level + c3dWaterBuilt.z * c3dWaterBuilt.z + rained), 0.25), 0.0, 1.0);
          // Foam scatters light every way. Sand the water has just left has a film on it still, and mirrors the sky.
          roughnessFactor = mix(mix(roughnessFactor, 0.3, c3dWaterSand), 0.9, c3dWaterWhite);
        }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          vec3 view = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
          vec3 sun = normalize((viewMatrix * vec4(c3dWaterSun, 0.0)).xyz);
          // Light through a crest: where the surface leans and the sun is ahead of the eye and low, the water glows its own green.
          // How near the top of a wave this is: 0 at the level, 1 at the highest crest.
          // Where the built waves can no longer be told apart, neither can their crests.
          float crest = c3dWaterKind.w > 0.0 ? clamp((c3dWaterLift - c3dWaterKind.z) / c3dWaterKind.w, -1.0, 1.0) * (1.0 - smoothstep(0.4, 1.6, c3dWaterFootprint() / c3dWaterBuilt.x)) : 0.0;
          float ahead = pow(max(dot(-view, sun), 0.0), 3.0), thin = smoothstep(0.25, 0.9, crest);
          totalEmissiveRadiance += diffuseColor.rgb * vec3(0.55, 1.0, 0.8) * c3dWaterSunColor * ahead * thin * 0.9;
          // Foam is white in any light: it scatters what little there is.
          totalEmissiveRadiance += c3dWaterWhite * (c3dWaterSunColor * 0.2 + vec3(0.08));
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
