import { AdditiveBlending, BufferAttribute, BufferGeometry, DoubleSide, Mesh, ShaderMaterial, UniformsLib, UniformsUtils, Vector2, Vector3, Vector4 } from 'three';

/** How many drops are drawn at once in a downpour (`world rain 1`); fewer in lighter rain, by its square root. */
export const RAIN_DROPS = 26000;
/** The rain is drawn in a box about the eye this far across, up and deep. A drop that falls out of it comes in at the top. */
export const RAIN_BOX: readonly [number, number, number] = [30, 18, 30];
/** How fast a large drop falls, in units a second: one 3 mm across. */
export const RAIN_FALL = 8;
/** A drop is drawn as the streak it makes while the shutter is open, this long: a quarter of a unit at `RAIN_FALL`. */
export const RAIN_SHUTTER = 1 / 30;
/**
 * The drops that are drawn are from this wide to this wide, in millimetres. The many that are smaller are the veil:
 * drawn, most of the streaks would be too faint to see and the rain would look thin for what light it has.
 */
export const RAIN_SIZES: readonly [number, number] = [1.5, 5];
/** How much rain falls in a downpour (`world rain 1`), in millimetres an hour. */
export const RAIN_RATE = 50;
/**
 * Drops are not of one size. There are many small ones and few large, fewer by the same part for each millimetre
 * wider, and the harder it rains the more of the large: by this much a millimetre, for rain of 1 mm an hour, and
 * falling off by this power of the rate (the measured sizes of drops in rain).
 */
export const RAIN_SLOPE: readonly [number, number] = [4.1, 0.21];
/**
 * A drop falls as fast as the air lets it, a large one faster than a small one: this many units a second, less
 * this much for a drop of no width, which comes off by this part for each millimetre (the measured speeds of drops).
 */
export const RAIN_SPEEDS: readonly [number, number, number] = [9.65, 10.3, 0.6];
/**
 * How wide a streak is, in units, whose drop sends on `RAIN_SHINE` of its light when it is seen whole. A streak
 * narrower than a dot of the picture is one dot wide and that much fainter, so rain thins and fades with distance.
 */
export const RAIN_SEEN = 0.00243;
/**
 * The camera is focused on the street, not on the rain. A drop nearer than what is in focus is blurred: this wide
 * is the lens, in units, and this far off is what is sharp. So the nearest drops are wide and soft and faint, those
 * further off thin and bright, and those far off thin and faint.
 */
export const RAIN_LENS: readonly [number, number] = [0.006, 12];
/** How much of the light that falls on a drop it sends to the eye, taken all round. */
export const RAIN_SHINE = 0.1;
/**
 * A drop is clear water: it sends most of its light on the way the light was going. So rain is bright between the
 * eye and a lamp and nearly nothing with the lamp behind the eye: this much each way, and how tightly about the
 * way on (a power of the cosine).
 */
export const RAIN_ONWARD: readonly [number, number, number] = [0.3, 5, 6];
/** How much the air is thickened by a downpour, a unit: a street's length off is pale, and a kilometre is gone. */
export const RAIN_VEIL = 0.0012;
/** How wet the ground is while it rains at all, and in a downpour. */
export const RAIN_WET: readonly [number, number] = [0.7, 1];

/** How wet the ground is, given what the scene says of the ground and of the rain: rain wets it. */
export function rainWet(wet: number, rain: number): number {
  return rain > 0 ? Math.max(wet, RAIN_WET[0] + (RAIN_WET[1] - RAIN_WET[0]) * rain) : wet;
}

/** How fast the sizes of drops fall off, a millimetre, in rain of this strength. */
export function rainSlope(rain: number): number {
  return RAIN_SLOPE[0] * Math.pow(Math.max(RAIN_RATE * Math.min(Math.max(rain, 0), 1), 0.1), -RAIN_SLOPE[1]);
}

/** How wide a drop is, in millimetres: `chance` (0 to 1) picks it from the sizes of drops in rain of this strength. */
export function rainSize(chance: number, rain: number): number {
  const slope = rainSlope(rain), [least, most] = RAIN_SIZES;
  return least - Math.log(1 - Math.min(Math.max(chance, 0), 1) * (1 - Math.exp(-slope * (most - least)))) / slope;
}

/** How fast a drop this wide (millimetres) falls, in units a second. */
export function rainSpeed(size: number): number {
  return RAIN_SPEEDS[0] - RAIN_SPEEDS[1] * Math.exp(-RAIN_SPEEDS[2] * size);
}

/**
 * How bright a drop's streak is beside that of a large drop's width alone: a drop sends on light by its face, the
 * square of its width, and spreads it along as far as it falls. A wide drop is brighter though it falls further.
 */
export function rainGlint(size: number): number {
  return size * size * RAIN_FALL / rainSpeed(size);
}

/** The mean of `rainGlint` over the drops of a rain of this strength. */
export function rainGlintMean(rain: number): number {
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += rainGlint(rainSize((i + 0.5) / 256, rain));
  return sum / 256;
}

/** The streaks are as bright, taken together, as `RAIN_SHINE` says in a steady rain of this strength; in a harder rain the drops are larger and brighter. */
export const RAIN_STEADY = 0.7;

/** How many drops are drawn for a rain of this strength. */
export function rainDrops(rain: number): number {
  return Math.round(RAIN_DROPS * Math.sqrt(Math.min(Math.max(rain, 0), 1)));
}

/**
 * Falling rain (`world rain`). Rain is not seen as water: by day it is a grey veil, and by night nothing at all
 * but where a lamp or a headlight shines through it, and there every drop is a short bright streak. So the drops
 * are streaks, each as long as a drop falls while a shutter is open, lit by the lights of the scene that are near
 * them and a little by the sky, and added to the picture. They are in a box that goes with the eye, and each
 * keeps its own place in the world as the eye moves through them.
 *
 * No two are alike. Each drop has its own width, from the sizes of drops in rain that hard; a wide drop falls
 * faster, so its streak is longer, and brighter by its face; a small one is slower and goes further with the wind,
 * so the streaks do not all lean one way. And each is seen through a camera: as wide as the drop and the blur of
 * a lens focused beyond it, so the nearest are wide and soft, and never narrower than a dot of the picture, so
 * those far off are thin and faint.
 */
export class Constructive3DRain {
  readonly drops: Mesh<BufferGeometry, ShaderMaterial>;

  constructor() {
    const seeds = new Float32Array(RAIN_DROPS * 4 * 4), corners = new Uint32Array(RAIN_DROPS * 6);
    // (The same drops every time: a little generator of its own, so a picture is the same picture drawn twice.)
    let state = 0x2545f491;
    const next = (): number => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296; };
    for (let drop = 0; drop < RAIN_DROPS; drop++) {
      const x = next(), y = next(), z = next();
      // A streak is four corners: its two ends (0 and 1), each on one side (0, 1) and the other (2, 3).
      for (let corner = 0; corner < 4; corner++) seeds.set([x, y, z, corner], (drop * 4 + corner) * 4);
      corners.set([0, 1, 2, 2, 1, 3].map(corner => drop * 4 + corner), drop * 6);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(RAIN_DROPS * 4 * 3), 3));
    geometry.setAttribute('drop', new BufferAttribute(seeds, 4));
    geometry.setIndex(new BufferAttribute(corners, 1));
    const material = new ShaderMaterial({
      lights: true, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false, side: DoubleSide,
      uniforms: UniformsUtils.merge([UniformsLib.lights, {
        rainTime: { value: 0 }, rainBox: { value: new Vector3(...RAIN_BOX) }, rainWind: { value: new Vector3(0.12, 0, 0.05) }, rainSky: { value: new Vector3() },
        rainSizes: { value: new Vector3(rainSlope(RAIN_STEADY), 1, rainGlintMean(RAIN_STEADY)) }, rainView: { value: new Vector2(1600, 900) },
      }]),
      vertexShader: rainVertex, fragmentShader: rainFragment,
    });
    this.drops = new Mesh(geometry, material);
    this.drops.name = '@world/rain';
    this.drops.frustumCulled = false;
    this.drops.visible = false;
    this.drops.renderOrder = 10;
    // How wide a streak is drawn depends on how large a dot of the picture is: the size of what is being drawn into.
    const view = new Vector4();
    this.drops.onBeforeRender = renderer => {
      renderer.getCurrentViewport(view);
      if (view.z > 0 && view.w > 0) (material.uniforms.rainView.value as Vector2).set(view.z, view.w);
      material.uniformsNeedUpdate = true;
    };
  }

  /** Sets the rain for a picture: how hard, the scene's time, and the light of the sky on a drop. */
  apply(rain: number, time: number, sky: readonly [number, number, number] = [0, 0, 0]): void {
    this.drops.visible = rain > 0;
    this.drops.geometry.setDrawRange(0, rainDrops(rain) * 6);
    const { uniforms } = this.drops.material;
    uniforms.rainTime.value = time;
    // The sizes of its drops: how fast they fall off, how much of them all is between the least and the most that are drawn, and how bright the streaks of a steady rain are together.
    const slope = rainSlope(rain);
    (uniforms.rainSizes.value as Vector3).set(slope, 1 - Math.exp(-slope * (RAIN_SIZES[1] - RAIN_SIZES[0])), rainGlintMean(RAIN_STEADY));
    (uniforms.rainSky.value as Vector3).set(...sky);
  }
}

export const rainVertex = /* glsl */ `
#include <common>
#include <lights_pars_begin>
attribute vec4 drop;
uniform float rainTime;
uniform vec3 rainBox, rainWind, rainSky, rainSizes;
uniform vec2 rainView;
varying vec3 vRain;
varying vec2 vAcross;
float rainOnward(float toward) {
  return ${RAIN_ONWARD[0].toFixed(2)} + ${RAIN_ONWARD[1].toFixed(2)} * pow(max(toward, 0.0), ${RAIN_ONWARD[2].toFixed(1)});
}
void main() {
  // How wide the drop is (millimetres): many small, few large. A wide drop falls faster.
  float size = ${RAIN_SIZES[0].toFixed(1)} - log(1.0 - fract(drop.x * 91.7 + drop.z * 37.3) * rainSizes.y) / rainSizes.x;
  float speed = ${RAIN_SPEEDS[0].toFixed(2)} - ${RAIN_SPEEDS[1].toFixed(2)} * exp(-${RAIN_SPEEDS[2].toFixed(2)} * size);
  // Where the drop is in the box: it falls, and goes with the wind as it falls, a slow drop further for its fall.
  vec3 way = vec3(rainWind.x * ${RAIN_FALL.toFixed(1)}, -speed, rainWind.z * ${RAIN_FALL.toFixed(1)});
  vec3 at = drop.xyz * rainBox + way * rainTime;
  // It keeps its place in the world, and the box goes with the eye.
  at = mod(at - cameraPosition, rainBox) - 0.5 * rainBox + cameraPosition;
  // Its streak: from where it is to where it is when the shutter shuts.
  float end = mod(drop.w, 2.0), side = drop.w < 1.5 ? -1.0 : 1.0;
  vec4 from = viewMatrix * vec4(at, 1.0), to2 = viewMatrix * vec4(at + way * ${RAIN_SHUTTER.toFixed(5)}, 1.0);
  vec4 seen = end < 0.5 ? from : to2;
  // What lights it: every lamp near it, by the square of how far, most where the lamp is beyond it; and the sky a little.
  vec3 lit = rainSky, sight = normalize(seen.xyz);
  #if NUM_POINT_LIGHTS > 0
  for (int i = 0; i < NUM_POINT_LIGHTS; i++) {
    vec3 to = pointLights[i].position - seen.xyz;
    float far = length(to);
    lit += pointLights[i].color * rainOnward(dot(to / max(far, 1e-4), sight)) / max(far * far, 1.0) * (pointLights[i].distance > 0.0 ? clamp(1.0 - far / pointLights[i].distance, 0.0, 1.0) : 1.0);
  }
  #endif
  #if NUM_SPOT_LIGHTS > 0
  for (int i = 0; i < NUM_SPOT_LIGHTS; i++) {
    vec3 to = spotLights[i].position - seen.xyz;
    float far = length(to);
    float within = smoothstep(spotLights[i].coneCos, spotLights[i].penumbraCos, dot(to / max(far, 1e-4), spotLights[i].direction));
    lit += spotLights[i].color * within * rainOnward(dot(to / max(far, 1e-4), sight)) / max(far * far, 1.0) * (spotLights[i].distance > 0.0 ? clamp(1.0 - far / spotLights[i].distance, 0.0, 1.0) : 1.0);
  }
  #endif
  // A streak that passes behind the eye is not drawn.
  if (min(-from.z, -to2.z) < 0.08) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vRain = vec3(0.0); vAcross = vec2(0.0, 1.0); return; }
  // How wide it is seen: the drop, and the blur of a lens that is focused beyond it or before it. A dot of the
  // picture is this wide where the drop is; a streak narrower than a dot is a dot wide, and that much fainter.
  float away = -seen.z, dot1 = 2.0 * away / (projectionMatrix[1][1] * rainView.y);
  float wide = size * 0.001 + ${RAIN_LENS[0].toFixed(4)} * abs(away - ${RAIN_LENS[1].toFixed(1)}) / ${RAIN_LENS[1].toFixed(1)};
  float dots = max(wide / dot1, 1.0);
  // A drop sends on light by its face and spreads it along its fall. Near the edge of the box it fades out.
  float glint = size * size * ${RAIN_FALL.toFixed(1)} / (speed * rainSizes.z);
  vRain = lit * ${RAIN_SHINE.toFixed(2)} * glint * ${RAIN_SEEN.toFixed(5)} / max(wide, dot1) * (1.0 - smoothstep(0.38, 0.5, away / rainBox.z));
  // Its corners: half its width to each side of its line, and half a dot more for a soft edge.
  vec4 a = projectionMatrix * from, b = projectionMatrix * to2;
  vec2 along = (b.xy / b.w - a.xy / a.w) * rainView;
  along = dot(along, along) > 1e-8 ? normalize(along) : vec2(0.0, 1.0);
  float half1 = 0.5 * dots + 0.5;
  gl_Position = end < 0.5 ? a : b;
  gl_Position.xy += vec2(-along.y, along.x) * side * half1 * 2.0 / rainView * gl_Position.w;
  vAcross = vec2(side * half1, 0.5 * dots);
}
`;

export const rainFragment = /* glsl */ `
varying vec3 vRain;
varying vec2 vAcross;
void main() {
  // Across a thin streak: all of each dot it covers. Across a blurred one: a disc drawn out, brightest along its middle.
  float thin = clamp(vAcross.y + 0.5 - abs(vAcross.x), 0.0, 1.0);
  float part = vAcross.x / (vAcross.y + 0.5);
  float soft = sqrt(max(1.0 - part * part, 0.0)) * 1.2732;
  gl_FragColor = vec4(vRain * mix(thin, soft, smoothstep(1.0, 3.0, vAcross.y)), 1.0);
}
`;
