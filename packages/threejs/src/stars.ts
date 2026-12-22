/**
 * The stars: the real ones bright enough to know by sight, where the catalogue has them, and a seeded field of
 * the faint ones between. Each is a point of light with its true strength, so nothing decides when a star comes
 * out but the sky behind it: the brightest show in the dusk, and the faint ones not until it is night.
 */
import {
  AdditiveBlending, BackSide, BufferAttribute, BufferGeometry, type Camera, DataTexture, DataUtils, HalfFloatType, IcosahedronGeometry, LinearFilter, Matrix4,
  Mesh, type PerspectiveCamera, Points, RepeatWrapping, RGFormat, ShaderMaterial, Vector2, Vector3, Vector4, type WebGLRenderer,
} from 'three';

import { faintSkyPicture, GALAXIES, galaxyLight } from './milky-way.js';

import { STAR_COUNT, STAR_TABLE } from './star-table.js';

/** The light of a star of magnitude 0 above the air, in lux. Each magnitude fainter is 2.512 times less. */
const ZERO_MAGNITUDE = 2.54e-6;
/** How many faint stars are made up, between the catalogue's limit and the faintest an eye can find. */
const FAINT = 6800, FAINT_FROM = 5, FAINT_TO = 6.5;

/** What a lux must be worth, in the scene's units, before the faint light of the sky is drawn: under it the brightest of the Milky Way is a ten-thousandth of white. */
export const FAINT_SKY_FROM = 0.05;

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
/**
 * The veil an eye spreads round a point of light, beside the sharp image of it: how bright the veil is, in
 * candelas to the square metre for each lux the point sends, at an angle from the point in degrees. (The glare
 * a lamp throws over what is near it in the field of view is the same thing. Its measured form for a young eye
 * is ten over the cube of the angle and five over its square, from a tenth of a degree out; inside that the eye's
 * sharp image takes over, so the angle is not let under `STAR_VEIL_WITHIN`.)
 * It is why a bright star looks bigger than a faint one though both are points: the veil of a first-magnitude
 * star is brighter than a dark sky for a third of a degree round it, and the veil of a faint one is nowhere
 * brighter than the star's own image.
 */
export const STAR_VEIL_WITHIN = 0.1;
/**
 * How many times an eye's own veil the veil is drawn. (More than once: a picture of the sky is looked at smaller
 * than the sky it shows, a view ninety degrees wide on a screen that fills a third of that, so a veil drawn to
 * the sky's measure is seen at under half its size. Not much more: a veil falls as the cube of the angle, so
 * one half as strong again is a seventh wider, and a bright star drawn wider than that is a disc and not a point.)
 */
export const STAR_VEIL = 1.5;
/**
 * The most a pixel of a star is drawn, in whites: its light is taken in less and less as it nears this, which the
 * very brightest only come close to. Without it the Dog Star's middle is thirteen whites and Rigel's three (in a
 * picture 1,000 high with a 60 degree view, on a night with no moon), and both spread into discs when a picture
 * is opened up; with it they are 3.1 and 1.8. A star of the first magnitude is still over white, one of the
 * second is an eighth less at its middle and one of the third a twentieth.
 */
export const STAR_MOST = 4;
export function starVeil(degrees: number): number {
  const angle = Math.hypot(degrees, STAR_VEIL_WITHIN);
  return STAR_VEIL * (10 / angle ** 3 + 5 / angle ** 2);
}
/** A veil dimmer than this, in the scene's units, is not drawn: an eighth of what a moonless sky is. */
export const STAR_VEIL_LEAST = 0.0003;
/** Square degrees to the steradian. */
const SQUARE_DEGREES = (180 / Math.PI) ** 2;
/** How much of a star's light is in its veil out to an angle in degrees, less the veil's brightness at that angle taken off all of it. */
export function starVeilShare(degrees: number): number {
  const edge = Math.hypot(degrees, STAR_VEIL_WITHIN);
  const whole = STAR_VEIL * (20 * Math.PI * (1 / STAR_VEIL_WITHIN - 1 / edge) + 10 * Math.PI * Math.log(edge / STAR_VEIL_WITHIN));
  return (whole - Math.PI * degrees * degrees * starVeil(degrees)) / SQUARE_DEGREES;
}
/**
 * How a star is drawn: `light` is what it sends in the scene's units (its lux times what a lux is worth now),
 * `scale` the pixels to the radian, `wide` the width of the sharp image in pixels, `most` the widest a point may
 * be drawn. Gives the radius drawn, in pixels, and the brightness at a distance from the star's middle in pixels:
 * the sharp image and the veil together hold the star's light, neither more nor less.
 */
export function starImage(light: number, scale: number, wide: number, most = Infinity): { radius: number; at: (pixels: number) => number } {
  const degree = scale * Math.PI / 180;
  // Where the veil has fallen to the least that is drawn (the cube's share alone says near enough where).
  const radius = Math.min(Math.max(Math.cbrt(10 * STAR_VEIL * light / STAR_VEIL_LEAST) * degree, 3 * wide + 0.5), most / 2);
  const edge = starVeil(radius / degree), sharp = (1 - starVeilShare(radius / degree)) * scale * scale / (2 * Math.PI * wide * wide);
  return { radius, at: pixels => pixels > radius ? 0 : light * (sharp * Math.exp(-pixels * pixels / (2 * wide * wide)) + starVeil(pixels / degree) - edge) };
}

/** A number as the shader's language writes one. */
const glsl = (value: number): string => Number.isInteger(value) ? `${value}.0` : String(value);

const veil = /* glsl */ `
float starVeil(float degrees) {
  float square = degrees * degrees + ${glsl(STAR_VEIL_WITHIN * STAR_VEIL_WITHIN)};
  return ${glsl(STAR_VEIL)} * (10.0 / (square * sqrt(square)) + 5.0 / square);
}`;

const vertex = /* glsl */ `
attribute vec3 light;
// What a lux is in the scene's units now; pixels to the radian; how wide a star's sharp image is drawn, in pixels.
uniform vec3 view;
// The widest a point may be drawn, in pixels.
uniform float most;
uniform vec2 sunHaze;
uniform vec3 mist;
varying vec3 vLight;
// The radius drawn, in pixels; the sharp image's strength; the veil's brightness at that radius; pixels to the degree.
varying vec4 vImage;
${veil}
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
  vLight = light * through * past * view.x * smoothstep(-0.01, 0.02, h);
  // A star has no width. Most of its light falls in the little blur a lens makes of a point: its light, over the
  // piece of sky one pixel takes in, is how bright that pixel would be if it had it all, and the blur shares it
  // out. The rest is the veil an eye spreads round a point, which is all that makes a bright star look bigger
  // than a faint one: it is drawn out to where it is too dim to tell, so a faint star is as small as its blur.
  float degree = view.y * 0.017453293, wide = view.z;
  float radius = min(max(pow(${glsl(10 * STAR_VEIL)} * max(vLight.r, max(vLight.g, vLight.b)) / ${glsl(STAR_VEIL_LEAST)}, 1.0 / 3.0) * degree, 3.0 * wide + 0.5), most * 0.5);
  float edge = radius / degree, far = sqrt(edge * edge + ${glsl(STAR_VEIL_WITHIN * STAR_VEIL_WITHIN)});
  float share = (${glsl(STAR_VEIL)} * (62.831853 * (${glsl(1 / STAR_VEIL_WITHIN)} - 1.0 / far) + 31.415927 * log(far * ${glsl(1 / STAR_VEIL_WITHIN)})) - 3.1415927 * edge * edge * starVeil(edge)) / 3282.8064;
  vImage = vec4(radius, (1.0 - share) * view.y * view.y / (6.2831853 * wide * wide), starVeil(edge), degree);
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * dir, 1.0);
  gl_Position = vec4(clip.xy, clip.w * 0.99999, clip.w);
  gl_PointSize = 2.0 * radius;
}`;

const fragment = /* glsl */ `
uniform vec3 view;
uniform bool transformSky;
varying vec3 vLight;
varying vec4 vImage;
${veil}
void main() {
  vec2 from = (gl_PointCoord - 0.5) * 2.0 * vImage.x;
  float square = dot(from, from);
  vec3 seen = vLight * (vImage.y * exp(-square / (2.0 * view.z * view.z)) + max(starVeil(sqrt(square) / vImage.w) - vImage.z, 0.0));
  // No eye and no film answers in proportion to a point many times white: what is over white is taken in less
  // and less, with its colour kept, so the brightest stars stay points and stay the colours they are.
  gl_FragColor = vec4(seen / (1.0 + dot(seen, vec3(0.2126, 0.7152, 0.0722)) / ${glsl(STAR_MOST)}), 1.0);
  if (transformSky) {
    #include <tonemapping_fragment>
  }
  #include <colorspace_fragment>
}`;

const faintVertex = /* glsl */ `
varying vec3 vCelestial;
varying vec3 vDirection;
void main() {
  vCelestial = position;
  vDirection = mat3(modelMatrix) * position;
  vec4 clip = projectionMatrix * vec4(mat3(viewMatrix) * vDirection, 1.0);
  gl_Position = vec4(clip.xy, clip.w * 0.99999, clip.w);
}`;

const faintFragment = /* glsl */ `
#define GALAXIES ${GALAXIES.length}
uniform sampler2D faint;
uniform vec3 view;
uniform vec2 sunHaze;
uniform vec3 mist;
// Each galaxy: where it is and the light at its middle; its longer axis and one over its length; its ratio and colour index.
uniform vec4 galaxyAt[GALAXIES];
uniform vec4 galaxyAlong[GALAXIES];
uniform vec2 galaxyShape[GALAXIES];
uniform bool transformSky;
varying vec3 vCelestial;
varying vec3 vDirection;
// A colour index as a colour with the same light in it whatever it is.
vec3 tint(float index) {
  float t = clamp((index + 0.4) / 2.4, 0.0, 1.0);
  vec3 colour = min(vec3(0.62 + 1.1 * t, 0.78 + 0.5 * t - 0.42 * t * t, 1.25 - 1.05 * t), 1.0);
  return colour / dot(colour, vec3(0.2126, 0.7152, 0.0722));
}
void main() {
  vec3 at = normalize(vCelestial), dir = normalize(vDirection);
  // The stars too faint to draw: a picture of the whole sky, right ascension across and declination up.
  vec2 here = texture2D(faint, vec2(atan(at.y, at.x) / 6.2831853, asin(clamp(at.z, -1.0, 1.0)) / 3.1415927 + 0.5)).rg;
  vec3 light = tint(here.g) * here.r * 1e-4;
  // The galaxies: each a glow that falls off evenly from its middle, faster across than along.
  for (int i = 0; i < GALAXIES; i++) {
    if (dot(at, galaxyAt[i].xyz) < 0.9) continue;
    vec3 from = at - galaxyAt[i].xyz;
    float along = dot(from, galaxyAlong[i].xyz), across = dot(from, cross(galaxyAt[i].xyz, galaxyAlong[i].xyz));
    light += tint(galaxyShape[i].y) * galaxyAt[i].w * exp(-length(vec2(along, across / galaxyShape[i].x)) * galaxyAlong[i].w);
  }
  // Through the air, the scene's haze and the mist over its fog, as a star there is.
  float h = dir.y, up = max(h, 0.0);
  float mass = 1.0 / (up + 0.025 * exp(-11.0 * up));
  vec3 through = exp(-vec3(0.11, 0.16, 0.26) * mass);
  float past = exp(-sunHaze.x * exp(-max(cameraPosition.y, 0.0) / sunHaze.y) / max(h + 0.02, 0.03));
  float over = cameraPosition.y - mist.x;
  if (mist.y > 0.0 && over >= 0.0) past *= exp(-mist.y * mist.z * exp(-min(over / mist.z, 40.0)) / max(h, 0.0005));
  gl_FragColor = vec4(light * through * past * view.x * smoothstep(-0.01, 0.02, h), 1.0);
  if (transformSky) {
    #include <tonemapping_fragment>
  }
  #include <colorspace_fragment>
}`;

/** The picture of the faint stars' light, made once and kept: it is the same for every sky. */
let faintPicture: DataTexture | undefined;
function faintTexture(): DataTexture {
  if (faintPicture) return faintPicture;
  const { width, height, data } = faintSkyPicture(), half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) half[i] = DataUtils.toHalfFloat(data[i]);
  faintPicture = new DataTexture(half, width, height, RGFormat, HalfFloatType);
  faintPicture.wrapS = RepeatWrapping;
  faintPicture.magFilter = faintPicture.minFilter = LinearFilter;
  faintPicture.needsUpdate = true;
  return faintPicture;
}

/**
 * The stars as a thing to draw: after the sky and before everything else, so that land and cloud are in front of
 * them. `turn` lays the celestial sphere on the scene for a latitude and a sidereal time, both in degrees.
 */
export class Constructive3DStars {
  readonly points: Points<BufferGeometry, ShaderMaterial>;
  /**
   * The light that is not points: the stars too faint to draw one by one (the Milky Way and the two Clouds) and
   * the galaxies an eye can find. A child of the points, so it turns with them and is shown when they are.
   */
  readonly faint: Mesh<IcosahedronGeometry, ShaderMaterial>;
  private worth = 0;
  /** What a lux is in the scene's units at this moment: set by whoever knows how dark it is. */
  get gain(): number { return this.worth; }
  set gain(value: number) {
    this.worth = value;
    // The faint light is drawn only when a lux is worth enough for the brightest of it to show at all.
    this.faint.visible = value > FAINT_SKY_FROM;
    if (this.faint.visible && !this.faint.material.uniforms.faint.value) this.faint.material.uniforms.faint.value = faintTexture();
  }
  /** How much of their light the eye of the picture sees, 1 for all: an eye among lamps sees less of the night's own. */
  seen = 1;
  private readonly size = new Vector2();
  private widest = 0;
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
      uniforms: { view: { value: new Vector3(0, 1000, 0.8) }, most: { value: 64 }, sunHaze: { value: new Vector2(0, 1) }, mist: { value: new Vector3() }, transformSky: { value: false } },
    }));
    this.points.name = '@world/stars';
    const uniforms = this.points.material.uniforms, DEG = Math.PI / 180;
    const place = (ra: number, dec: number) => new Vector3(Math.cos(dec * DEG) * Math.cos(ra * DEG), Math.cos(dec * DEG) * Math.sin(ra * DEG), Math.sin(dec * DEG));
    this.faint = new Mesh(new IcosahedronGeometry(1, 3), new ShaderMaterial({
      vertexShader: faintVertex, fragmentShader: faintFragment, blending: AdditiveBlending, depthTest: false, depthWrite: false, side: BackSide,
      uniforms: {
        faint: { value: null }, view: uniforms.view, sunHaze: uniforms.sunHaze, mist: uniforms.mist, transformSky: uniforms.transformSky,
        galaxyAt: { value: GALAXIES.map(galaxy => new Vector4(...place(galaxy.rightAscension, galaxy.declination).toArray(), galaxyLight(galaxy))) },
        // (North at a place on the sphere is toward the pole, and east is round it: the longer axis is turned from north toward east.)
        galaxyAlong: { value: GALAXIES.map(galaxy => {
          const at = place(galaxy.rightAscension, galaxy.declination), east = new Vector3(0, 0, 1).cross(at).normalize(), north = at.clone().cross(east);
          return new Vector4(...north.multiplyScalar(Math.cos(galaxy.angle * DEG)).addScaledVector(east, Math.sin(galaxy.angle * DEG)).toArray(), 1 / (galaxy.length * DEG));
        }) },
        galaxyShape: { value: GALAXIES.map(galaxy => new Vector2(galaxy.ratio, galaxy.colour)) },
      },
    }));
    this.faint.name = '@world/faint-sky';
    this.faint.frustumCulled = false;
    this.faint.matrixAutoUpdate = false;
    this.faint.renderOrder = -1e30;
    this.faint.visible = false;
    this.points.add(this.faint);
    this.points.frustumCulled = false;
    this.points.matrixAutoUpdate = false;
    // Just after the sky, which is first of all.
    this.points.renderOrder = -1e30;
    this.points.onBeforeRender = (renderer: WebGLRenderer, scene, camera: Camera) => {
      const uniforms = this.points.material.uniforms, target = renderer.getRenderTarget();
      const height = target ? target.height : renderer.getDrawingBufferSize(this.size).y;
      // Pixels to the radian at the middle of the picture, and a blur that is the same share of any picture.
      const slope = (camera as PerspectiveCamera).projectionMatrix.elements[5] || 1;
      uniforms.view.value.set(this.gain * this.seen, height * slope / 2, starBlur(height));
      // (A point is drawn no wider than the machine draws points, nor than a tenth of the picture.)
      if (!this.widest) this.widest = (renderer.getContext?.().getParameter(0x846d) as number[] | null)?.[1] ?? 64;
      uniforms.most.value = Math.min(this.widest, height / 10);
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
    this.faint.geometry.dispose();
    this.faint.material.dispose();
  }
}
