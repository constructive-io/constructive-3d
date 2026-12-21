/**
 * The stars: the real ones bright enough to know by sight, where the catalogue has them, and a seeded field of
 * the faint ones between. Each is a point of light with its true strength, so nothing decides when a star comes
 * out but the sky behind it: the brightest show in the dusk, and the faint ones not until it is night.
 */
import { AdditiveBlending, BufferAttribute, BufferGeometry, type Camera, Matrix4, type PerspectiveCamera, Points, ShaderMaterial, Vector2, Vector3, Vector4, type WebGLRenderer } from 'three';

import { STAR_COUNT, STAR_TABLE } from './star-table.js';

/** The light of a star of magnitude 0 above the air, in lux. Each magnitude fainter is 2.512 times less. */
const ZERO_MAGNITUDE = 2.54e-6;
/** How many faint stars are made up, between the catalogue's limit and the faintest an eye can find. */
const FAINT = 6800, FAINT_FROM = 5, FAINT_TO = 6.5;

export const starLux = (magnitude: number): number => ZERO_MAGNITUDE * 10 ** (-0.4 * magnitude);

/** A star's colour by its colour index (B-V): blue-white under 0, white at 0.3, yellow at 0.65, orange past 1.2. */
export function starColour(index: number): [number, number, number] {
  const t = Math.min(1, Math.max(0, (index + 0.4) / 2.4));
  const red = Math.min(1, 0.62 + 1.1 * t), blue = Math.min(1, 1.25 - 1.05 * t), green = Math.min(1, 0.78 + 0.5 * t - 0.42 * t * t);
  const peak = Math.max(red, green, blue);
  return [red / peak, green / peak, blue / peak];
}

/** One star: its right ascension and declination in degrees, its magnitude and its colour index. */
export interface Star { readonly rightAscension: number; readonly declination: number; readonly magnitude: number; readonly colour: number }

/** The catalogue's stars, brightest first. */
export function catalogueStars(): Star[] {
  const text = atob(STAR_TABLE), stars: Star[] = [];
  for (let i = 0; i < STAR_COUNT; i++) {
    const at = i * 6, byte = (k: number) => text.charCodeAt(at + k);
    stars.push({
      rightAscension: (byte(0) + byte(1) * 256) / 65536 * 360, declination: (byte(2) + byte(3) * 256) / 65535 * 180 - 90,
      magnitude: byte(4) / 39 - 1.5, colour: byte(5) / 100 - 0.4,
    });
  }
  return stars;
}

/**
 * The faint stars, made up from a seed: spread evenly over the sphere, and as many more at each magnitude fainter
 * as the real sky has (1.7 times as many for each half magnitude).
 */
export function faintStars(seed = 1): Star[] {
  let state = seed >>> 0 || 1;
  const random = (): number => {
    state = state + 0x6D2B79F5 | 0;
    let t = Math.imul(state ^ state >>> 15, 1 | state);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const stars: Star[] = [], rate = 0.46, span = 10 ** (rate * (FAINT_TO - FAINT_FROM)) - 1;
  for (let i = 0; i < FAINT; i++) {
    stars.push({
      rightAscension: random() * 360, declination: Math.asin(2 * random() - 1) * 180 / Math.PI,
      magnitude: FAINT_FROM + Math.log10(1 + random() * span) / rate, colour: -0.1 + 1.5 * random() ** 1.5,
    });
  }
  return stars;
}

/**
 * How wide a star's blur is drawn, in pixels, in a picture so many pixels high: the same share of any picture, and
 * never under `STAR_BLUR_LEAST`. (A blur narrower than a pixel puts a star's light in one pixel when the star is
 * at the middle of it and in four when it is at a corner, so as a camera turns each star's brightest pixel rises
 * and falls: at 0.7 of a pixel by two fifths, at one pixel by a fifth. The stars of a moving picture shimmer by
 * that much, and those of a still one are unequal by it though they are the same stars.)
 */
export const STAR_BLUR_LEAST = 1;
export const starBlur = (height: number): number => Math.max(STAR_BLUR_LEAST, 0.8 * height / 1000);
/** How much of its brightest a star's brightest pixel keeps when the star is at the corner of four pixels: one when it does not change at all. */
export const starSteadiness = (blur: number): number => Math.exp(-1 / (4 * blur * blur));

const vertex = /* glsl */ `
attribute vec3 light;
// What a lux is in the scene's units now; pixels to the radian; how wide a star is drawn, in pixels.
uniform vec3 view;
uniform vec2 sunHaze;
uniform vec3 mist;
varying vec3 vLight;
varying float vWide;
void main() {
  vec3 dir = normalize(mat3(modelMatrix) * position);
  float h = dir.y, up = max(h, 0.0);
  // The air takes more of a star's light the lower it stands, and more of the blue than of the red: a star near
  // the horizon is seen through forty times the air of one overhead, and is faint and yellow.
  float mass = 1.0 / (up + 0.025 * exp(-11.0 * up));
  vec3 through = exp(-vec3(0.11, 0.16, 0.26) * mass);
  // And the scene's own haze, and the mist over its fog, as the sun's disc is seen through them.
  float past = exp(-sunHaze.x * exp(-max(cameraPosition.y, 0.0) / sunHaze.y) / max(h + 0.02, 0.03));
  float over = cameraPosition.y - mist.x;
  if (mist.y > 0.0 && over >= 0.0) past *= exp(-mist.y * mist.z * exp(-min(over / mist.z, 40.0)) / max(h, 0.0005));
  // A star has no width: all its light falls in the little blur a lens makes of a point. Its light in lux, over the
  // piece of sky one pixel takes in, is how bright that pixel would be if it had it all; the blur shares it out.
  vWide = view.z;
  vLight = light * through * past * view.x * view.y * view.y / (6.2831853 * vWide * vWide) * smoothstep(-0.01, 0.02, h);
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * dir, 1.0);
  gl_Position = vec4(clip.xy, clip.w * 0.99999, clip.w);
  gl_PointSize = max(2.0, 6.0 * vWide + 1.0);
}`;

const fragment = /* glsl */ `
uniform bool transformSky;
varying vec3 vLight;
varying float vWide;
void main() {
  vec2 from = (gl_PointCoord - 0.5) * max(2.0, 6.0 * vWide + 1.0);
  gl_FragColor = vec4(vLight * exp(-dot(from, from) / (2.0 * vWide * vWide)), 1.0);
  if (transformSky) {
    #include <tonemapping_fragment>
  }
  #include <colorspace_fragment>
}`;

/**
 * The stars as a thing to draw: after the sky and before everything else, so that land and cloud are in front of
 * them. `turn` lays the celestial sphere on the scene for a latitude and a sidereal time, both in degrees.
 */
export class Constructive3DStars {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  /** What a lux is in the scene's units at this moment: set by whoever knows how dark it is. */
  gain = 0;
  private readonly size = new Vector2();
  private readonly viewport = new Vector4();

  constructor(stars: readonly Star[] = [...catalogueStars(), ...faintStars()]) {
    const positions = new Float32Array(stars.length * 3), light = new Float32Array(stars.length * 3);
    stars.forEach((star, i) => {
      const ra = star.rightAscension * Math.PI / 180, dec = star.declination * Math.PI / 180, lux = starLux(star.magnitude), colour = starColour(star.colour);
      positions.set([Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)], i * 3);
      // (A colour that has the same light in it whatever it is.)
      const luma = 0.2126 * colour[0] + 0.7152 * colour[1] + 0.0722 * colour[2];
      light.set([lux * colour[0] / luma, lux * colour[1] / luma, lux * colour[2] / luma], i * 3);
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(positions, 3));
    geometry.setAttribute('light', new BufferAttribute(light, 3));
    this.points = new Points(geometry, new ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, blending: AdditiveBlending, depthTest: false, depthWrite: false,
      uniforms: { view: { value: new Vector3(0, 1000, 0.8) }, sunHaze: { value: new Vector2(0, 1) }, mist: { value: new Vector3() }, transformSky: { value: false } },
    }));
    this.points.name = '@world/stars';
    this.points.frustumCulled = false;
    this.points.matrixAutoUpdate = false;
    // Just after the sky, which is first of all.
    this.points.renderOrder = -1e30;
    this.points.onBeforeRender = (renderer: WebGLRenderer, scene, camera: Camera) => {
      const uniforms = this.points.material.uniforms, target = renderer.getRenderTarget();
      const height = target ? target.height : renderer.getDrawingBufferSize(this.size).y;
      // Pixels to the radian at the middle of the picture, and a blur that is the same share of any picture.
      const slope = (camera as PerspectiveCamera).projectionMatrix.elements[5] || 1;
      uniforms.view.value.set(this.gain, height * slope / 2, starBlur(height));
      const mist = scene.userData.constructive3dMist as Vector3 | undefined;
      if (mist) uniforms.mist.value.copy(mist); else uniforms.mist.value.set(0, 0, 0);
    };
    this.turn(0, 0);
  }

  /** Lays the celestial sphere on the scene (+X east, +Y up, -Z north) for a latitude and a local sidereal time in degrees. */
  turn(latitude: number, sidereal: number): void {
    const lat = latitude * Math.PI / 180, time = sidereal * Math.PI / 180;
    const sl = Math.sin(lat), cl = Math.cos(lat), st = Math.sin(time), ct = Math.cos(time);
    // Rows: east, up and south of a place on the sphere given by its equatorial x, y and z.
    this.points.matrix.copy(new Matrix4().set(
      -st, ct, 0, 0,
      cl * ct, cl * st, sl, 0,
      sl * ct, sl * st, -cl, 0,
      0, 0, 0, 1,
    ));
    this.points.matrixWorldNeedsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
  }
}
