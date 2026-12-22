import { AdditiveBlending, BufferAttribute, BufferGeometry, LineSegments, ShaderMaterial, UniformsLib, UniformsUtils, Vector3 } from 'three';

/** How many drops are drawn at once in a downpour (`world rain 1`); fewer in lighter rain, by its square root. */
export const RAIN_DROPS = 26000;
/** The rain is drawn in a box about the eye this far across, up and deep. A drop that falls out of it comes in at the top. */
export const RAIN_BOX: readonly [number, number, number] = [30, 18, 30];
/** How fast a large drop falls, in units a second. */
export const RAIN_FALL = 8;
/** A drop is drawn as the streak it makes while the shutter is open, this long: a quarter of a unit at `RAIN_FALL`. */
export const RAIN_SHUTTER = 1 / 30;
/** How much of the light that falls on a drop it sends to the eye, taken all round. */
export const RAIN_SHINE = 0.07;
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

/** How many drops are drawn for a rain of this strength. */
export function rainDrops(rain: number): number {
  return Math.round(RAIN_DROPS * Math.sqrt(Math.min(Math.max(rain, 0), 1)));
}

/**
 * Falling rain (`world rain`). Rain is not seen as water: by day it is a grey veil, and by night nothing at all
 * but where a lamp or a headlight shines through it, and there every drop is a short bright streak. So the drops
 * are lines, each as long as a drop falls while a shutter is open, lit by the lights of the scene that are near
 * them and a little by the sky, and added to the picture. They are in a box that goes with the eye, and each
 * keeps its own place in the world as the eye moves through them.
 */
export class Constructive3DRain {
  readonly lines: LineSegments<BufferGeometry, ShaderMaterial>;

  constructor() {
    const seeds = new Float32Array(RAIN_DROPS * 2 * 4);
    // (The same drops every time: a little generator of its own, so a picture is the same picture drawn twice.)
    let state = 0x2545f491;
    const next = (): number => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296; };
    for (let drop = 0; drop < RAIN_DROPS; drop++) {
      const x = next(), y = next(), z = next();
      for (let end = 0; end < 2; end++) seeds.set([x, y, z, end], (drop * 2 + end) * 4);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(RAIN_DROPS * 2 * 3), 3));
    geometry.setAttribute('drop', new BufferAttribute(seeds, 4));
    const material = new ShaderMaterial({
      lights: true, transparent: true, depthWrite: false, blending: AdditiveBlending, fog: false,
      uniforms: UniformsUtils.merge([UniformsLib.lights, {
        rainTime: { value: 0 }, rainBox: { value: new Vector3(...RAIN_BOX) }, rainWind: { value: new Vector3(0.12, 0, 0.05) }, rainSky: { value: new Vector3() },
      }]),
      vertexShader: rainVertex, fragmentShader: rainFragment,
    });
    this.lines = new LineSegments(geometry, material);
    this.lines.name = '@world/rain';
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    this.lines.renderOrder = 10;
  }

  /** Sets the rain for a picture: how hard, the scene's time, and the light of the sky on a drop. */
  apply(rain: number, time: number, sky: readonly [number, number, number] = [0, 0, 0]): void {
    this.lines.visible = rain > 0;
    this.lines.geometry.setDrawRange(0, rainDrops(rain) * 2);
    const { uniforms } = this.lines.material;
    uniforms.rainTime.value = time;
    (uniforms.rainSky.value as Vector3).set(...sky);
  }
}

export const rainVertex = /* glsl */ `
#include <common>
#include <lights_pars_begin>
attribute vec4 drop;
uniform float rainTime;
uniform vec3 rainBox, rainWind, rainSky;
varying vec3 vRain;
float rainOnward(float toward) {
  return ${RAIN_ONWARD[0].toFixed(2)} + ${RAIN_ONWARD[1].toFixed(2)} * pow(max(toward, 0.0), ${RAIN_ONWARD[2].toFixed(1)});
}
void main() {
  // Where the drop is in the box: it falls, each a little faster or slower, and goes with the wind as it falls.
  float speed = ${RAIN_FALL.toFixed(1)} * (0.8 + 0.4 * fract(drop.x * 91.7 + drop.z * 37.3));
  vec3 way = vec3(rainWind.x, -1.0, rainWind.z);
  vec3 at = drop.xyz * rainBox + way * speed * rainTime;
  // It keeps its place in the world, and the box goes with the eye.
  at = mod(at - cameraPosition, rainBox) - 0.5 * rainBox + cameraPosition;
  at += drop.w * way * speed * ${RAIN_SHUTTER.toFixed(5)};
  vec4 seen = viewMatrix * vec4(at, 1.0);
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
  // A drop far off is thinner than the line it is drawn with, and near the edge of the box it fades out.
  float away = -seen.z;
  vRain = lit * ${RAIN_SHINE.toFixed(2)} * clamp(3.0 / max(away, 0.5), 0.0, 1.0) * (1.0 - smoothstep(0.38, 0.5, away / rainBox.z));
  gl_Position = projectionMatrix * seen;
}
`;

export const rainFragment = /* glsl */ `
varying vec3 vRain;
void main() {
  gl_FragColor = vec4(vRain, 1.0);
}
`;
