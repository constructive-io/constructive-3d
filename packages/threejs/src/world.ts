import type { EnvironmentSettings, Vec3, WorldSnapshot } from '@constructive-3d/core';
import {
  BackSide, Box3, type Camera, Color, DataTexture, DataUtils, DefaultLoadingManager, DirectionalLight, EquirectangularReflectionMapping, Group,
  HalfFloatType, HemisphereLight, LinearFilter, LoadingManager, Mesh, RepeatWrapping, RGBAFormat, type Scene, ShaderMaterial, Sphere, SphereGeometry, type Texture, Vector2, Vector3, Vector4,
} from 'three';

import { type AtmosphereLight, atmosphereLight, type AtmosphereSettings, cloudedPicture, type CloudSheet, moonAt, type MoonSettings, nightLux, type SkyPicture, skyPicture, sunAt, townAirShader, townUnder } from './atmosphere.js';
import { domeGlow, domeUniforms, LAMP_LUX, LIGHT_DOMES, type LightDome } from './far-lights.js';
import { fogGlowShader, fogOver } from './fog-lights.js';
import { AIR_HEIGHT, hazeWisps } from './haze.js';
import { mistDistance, sunGlare, thinAir } from './haze.js';
import { LAMP_GLOWS, lampGlowShader } from './lamp-glow.js';
import { Constructive3DStars } from './stars.js';

const skyVertex = /* glsl */`
varying vec3 vDirection;
void main() {
  vDirection = normalize(position);
  vec4 clip = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
  gl_Position = vec4(clip.xy, clip.w * 0.99999, clip.w);
}`;

const skyFragment = /* glsl */`
uniform vec3 sunDirection;
uniform float daylight;
uniform float sunVisible;
uniform bool transformSky;
uniform bool hasGround;
uniform vec3 groundColor;
uniform bool computed;
uniform sampler2D skyPicture;
uniform vec3 sunColor;
uniform vec3 moonDirection;
uniform vec3 moonLight;
uniform vec2 sunHaze;
uniform vec3 mist;
uniform vec3 mistLight;
uniform float clearRange;
uniform float seen;
varying vec3 vDirection;
${domeGlow}
${fogGlowShader('fog')}
uniform vec3 fogTint;
${townAirShader}
${hazeWisps}
${lampGlowShader('lamp', 'lampGlow')}
${mistDistance}
${thinAir}
${sunGlare}
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  vec3 dir = normalize(vDirection);
  float h = clamp(dir.y, -1.0, 1.0);
  float up = pow(max(h, 0.0), 0.45);
  vec3 dayZenith = vec3(0.18, 0.42, 0.85), dayHorizon = vec3(0.70, 0.82, 0.95);
  vec3 nightZenith = vec3(0.004, 0.008, 0.03), nightHorizon = vec3(0.02, 0.035, 0.08);
  vec3 sky = mix(mix(nightHorizon, dayHorizon, daylight), mix(nightZenith, dayZenith, daylight), up);
  float twilight = daylight * (1.0 - daylight) * 4.0;
  float toward = max(dot(normalize(vec3(dir.x, 0.0, dir.z) + 1e-5), normalize(vec3(sunDirection.x, 0.0, sunDirection.z) + 1e-5)), 0.0);
  sky += vec3(1.0, 0.45, 0.15) * twilight * pow(1.0 - abs(h), 6.0) * (0.35 + 0.65 * toward);
  float cosSun = dot(dir, normalize(sunDirection));
  sky += sunVisible * vec3(1.0, 0.92, 0.75) * (smoothstep(0.9994, 0.9997, cosSun) * 4.0 + pow(max(cosSun, 0.0), 64.0) * 0.4 * daylight);
  vec3 cell = floor(dir * 300.0);
  float star = step(0.9985, hash(cell)) * (1.0 - daylight) * smoothstep(0.0, 0.15, h);
  sky += vec3(star);
  if (computed) {
    // The air worked out: the picture of the sky, with the sun's disc and the glare round it laid over it.
    // Below the horizon the dome goes on as the haze at the horizon does: a scene's own ground is what is seen there.
    sky = texture2D(skyPicture, vec2(atan(dir.z, dir.x) / 6.2831853 + 0.5, asin(max(h, 0.012)) / 3.14159265 + 0.5)).rgb;
    // A scene's haze is between the eye and the sun too. What it takes from the disc it throws about it: through a
    // thick haze and low down the sun has no edge, and is a wide soft light with its brightest place where the sun is.
    // (How much haze the line of sight goes through: what is over the eye, by how aslant the line is.)
    float past = exp(-sunHaze.x * exp(-max(cameraPosition.y, 0.0) / sunHaze.y) / max(h + 0.02, 0.03)), toward = max(cosSun, 0.0);
    // And the sky itself is seen through it: low down, where the line of sight is long in the haze, the sky is the
    // haze's own colour, which is the sky a degree up, and the last dark degree over the horizon is not seen.
    // (Low down only. Higher, the haze between the eye and the sky is lit by the sky over it, and is not that bright.)
    if (sunHaze.x > 0.0) sky = mix(sky, texture2D(skyPicture, vec2(atan(dir.z, dir.x) / 6.2831853 + 0.5, asin(0.02) / 3.14159265 + 0.5)).rgb, (1.0 - past) * (1.0 - smoothstep(0.02, 0.12, h)));
    // And the light of the scene's own towns in the air over them: brightest toward each, low down. (It is laid over
    // the haze, as it is over what stands in the haze, having lost in the haze what it loses: so the horizon behind a
    // street in fog is as bright as the street's far end.)
    // (The night's own light, and the far towns' in it, as the eye of the picture sees them: less among lamps.)
    // (Their light is their lamps' colour low down, where the haze sends it on as it is, and bluer the higher,
    // where the air sends it back: one town's sky, whether the town is the scene's or is all round it.)
    // (A fog's hue is on the town's light it sends on. And from over a fog the fog is lit street by street, as
    // it is before everything else: the glows are then the clear air's, over the fog.)
    // (And the fog's wisps are in that light as they are over the far end of a street: the fog overhead goes by.)
    sky = sky * seen + domeGlow(normalize(vec3(dir.x, max(h, 0.012), dir.z))) * townAir(h) * fogTint * hazeWispsAlong(cameraPosition, normalize(vec3(dir.x, max(h, 0.012), dir.z)), 1.0e5, lampWisps)
      + fogGlow(normalize(vec3(dir.x, max(h, 0.0), dir.z)), 1.0e5, 1.0) * fogTint * townAir(h);
    // And the light of the lamps near the eye in the haze about them, where the sky is what is behind a lamp.
    sky += lampGlow(cameraPosition, normalize(vec3(dir.x, max(h, 0.0), dir.z)), 1.0e5);
    // And through the mist over a layer of cloud, from an eye that is over that layer: all the mist there is over the
    // eye, by how aslant the line of sight is. It is a degree or so of the sky, next the horizon, and it is why a
    // fog seen from just over it has no far edge: the fog goes into the mist, and the mist into the sky.
    // (Mist is thin cloud, and half the colour of cloud in this light. And the sun is seen through it as through haze.)
    float over = cameraPosition.y - mist.x;
    if (mist.y > 0.0 && over >= 0.0) {
      float column = mist.y * mist.z * exp(-min(over / mist.z, 40.0)) / max(h, 0.0005), damp = exp(-column);
      vec3 level = texture2D(skyPicture, vec2(atan(dir.z, dir.x) / 6.2831853 + 0.5, asin(0.02) / 3.14159265 + 0.5)).rgb;
      // (The mist is itself seen through the air between, as far off as it is, as it is over the fog under it: so
      // the two meet at the horizon in one colour.)
      float off = mistDistance(cameraPosition, vec3(dir.x, max(h, 0.0005), dir.z), column, mist);
      sky = mix(mix(level, mix(level, mistLight, 0.5), exp(-off * thinAir(cameraPosition.y, cameraPosition.y + max(h, 0.0005) * off) / clearRange)), sky, damp);
      past *= damp;
    }
    // The disc, and the glare round it that the air, the haze and the mist throw on.
    sky += sunVisible * (sunColor * smoothstep(0.99985, 0.99994, cosSun) * 8.0 * past + sunGlare(toward, past, sunColor)) * smoothstep(-0.02, 0.02, h);
    // The moon: a ball half a degree across, lit from where the sun is, so its phase and the way its horns point
    // are worked out and not drawn. Seen through the haze and the mist as the sun is. Its dark part is not quite
    // dark: the Earth lights it.
    float toMoon = dot(dir, moonDirection);
    if (moonLight.g > 0.0 && toMoon > 0.99998) {
      vec3 across = normalize(cross(moonDirection, vec3(0.0, 1.0, 0.0))), upward = cross(across, moonDirection);
      vec2 on = vec2(dot(dir, across), dot(dir, upward)) / 0.00452;
      float out2 = dot(on, on);
      if (out2 < 1.0) {
        vec3 face = on.x * across + on.y * upward - sqrt(1.0 - out2) * moonDirection;
        float struck = dot(face, normalize(sunDirection));
        sky += moonLight * (smoothstep(-0.02, 0.1, struck) * (0.55 + 0.45 * max(struck, 0.0)) + 0.004) * past * smoothstep(1.0, 0.86, out2) * smoothstep(-0.01, 0.01, h);
      }
    }
  }
  bool useGround = hasGround && h < 0.0;
  if (useGround) {
    sky = groundColor;
  } else if (!hasGround && !computed) {
    sky = mix(sky, mix(nightHorizon, dayHorizon * 0.8, daylight), smoothstep(0.0, -0.05, h));
  }
  gl_FragColor = vec4(sky, 1.0);
  if (transformSky) {
    #include <tonemapping_fragment>
  }
  if (transformSky || useGround || computed) {
    #include <colorspace_fragment>
  }
}`;

const SUN_DISTANCE = 1000;
const warm = new Color(1, 0.62, 0.36), white = new Color(1, 0.97, 0.92), moon = new Color(0.55, 0.62, 0.85);

export type EnvironmentLoader = (asset: string) => Promise<DataTexture>;

export function isExrEnvironment(asset: string): boolean {
  return /\.exr$/i.test(asset.split(/[?#]/, 1)[0]);
}

async function loadEnvironment(asset: string): Promise<DataTexture> {
  const url = DefaultLoadingManager.resolveURL(asset);
  const manager = new LoadingManager();
  const loader = isExrEnvironment(asset)
    ? new (await import('three/addons/loaders/EXRLoader.js')).EXRLoader(manager)
    : new (await import('three/addons/loaders/RGBELoader.js')).RGBELoader(manager);
  return loader.loadAsync(url);
}

function prepareEnvironment(texture: DataTexture): void {
  const { data, width, height } = texture.image;
  // Three's PMREM generator needs at least a 16px cube face (64px equirectangular width).
  if (width < 64 && width > 0 && height > 0 && data && texture.format === RGBAFormat) {
    const scale = Math.ceil(64 / width), w = width * scale, h = height * scale;
    const result = data.slice(0, 0);
    const resized = new (result.constructor as { new(size: number): typeof result })(4 * w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const index = 4 * (Math.floor(y / scale) * width + Math.floor(x / scale));
        resized.set(data.subarray(index, index + 4), 4 * (y * w + x));
      }
    }
    texture.image = { data: resized, width: w, height: h };
    texture.needsUpdate = true;
  }
  texture.mapping = EquirectangularReflectionMapping;
}

function skyEnvironment(daylight: number, groundColor?: Vec3): DataTexture {
  const width = 128, height = 64;
  const data = new Uint16Array(width * height * 4);
  const zenith = new Color(0.004, 0.008, 0.03).lerp(new Color(0.18, 0.42, 0.85), daylight);
  const horizon = new Color(0.02, 0.035, 0.08).lerp(new Color(0.70, 0.82, 0.95), daylight);
  const ground = groundColor ? new Color(...groundColor)
    : new Color(0.02, 0.035, 0.08).lerp(new Color(0.56, 0.656, 0.76), daylight);
  const color = new Color();
  for (let y = 0; y < height; y++) {
    const up = Math.sin(Math.PI * ((y + 0.5) / height - 0.5));
    const below = Math.min(1, Math.max(0, -up / 0.05));
    if (groundColor && up < 0) color.copy(ground);
    else color.copy(horizon).lerp(zenith, Math.pow(Math.max(0, up), 0.45)).lerp(ground, below * below * (3 - 2 * below));
    const row = [color.r, color.g, color.b, 1].map(DataUtils.toHalfFloat);
    for (let x = 0; x < width; x++) data.set(row, 4 * (y * width + x));
  }
  const texture = new DataTexture(data, width, height, RGBAFormat, HalfFloatType);
  texture.mapping = EquirectangularReflectionMapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

function pictureTexture(data: Float32Array, width: number, height: number): DataTexture {
  const half = new Uint16Array(data.length);
  for (let i = 0; i < data.length; i++) half[i] = DataUtils.toHalfFloat(Math.min(data[i], 65000));
  const texture = new DataTexture(half, width, height, RGBAFormat, HalfFloatType);
  texture.mapping = EquirectangularReflectionMapping;
  texture.magFilter = texture.minFilter = LinearFilter;
  texture.wrapS = RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

/** The computed sky of a `world environment nishita` scene: its light, and the picture everything reads. */
export interface WorldAtmosphere {
  readonly light: AtmosphereLight;
  /** The sky in every direction, an equirectangular picture in linear light, with no sun disc in it. */
  readonly texture: DataTexture;
  readonly zenith: Vec3;
  readonly horizon: Vec3;
  readonly air: AtmosphereSettings;
}

type Nishita = Extract<EnvironmentSettings, { kind: 'nishita' }>;

/**
 * Light soaks through a cloud and comes out paler than it went in, so the deep red of a setting sun is orange on
 * it: by this much of how coloured the sun is.
 */
const PALE = 0.3;

/** Sky dome, sun and ambient light driven by a frame's `world` snapshot. */
export class Constructive3DWorld {
  readonly group = new Group();
  readonly sky: Mesh<SphereGeometry, ShaderMaterial>;
  readonly sun = new DirectionalLight();
  readonly ambient = new HemisphereLight();
  /** What cloud is lit by at this time of day: white by day, warm as the sun sets, dim and blue by night. */
  readonly cloudLight = new Color(1, 1, 1);
  /** Under a computed sky: the sun as it lights a cloud up where the cloud is, and the light of the sky on it. */
  readonly cloudSun = new Color();
  /** The sun as it lights a cloud at each height asked about (in kilometres, by tenths), until the sun has moved. */
  private readonly cloudSuns = new Map<number, readonly [number, number, number, number]>();
  /** Red, green and blue of the light on a cloud so high, and 1 when that light is the moon's. */
  private cloudSunOf?: (kilometres: number) => readonly [number, number, number, number];
  /**
   * The sun as it lights a cloud \`height\` scene units up, written into \`target\`: the sun at the height of a
   * middling deck where the sky is not a computed one.
   */
  readonly cloudSunAt = (height: number, target: Color): Color => {
    if (!this.cloudSunOf) return target.copy(this.cloudSun);
    const found = this.cloudLightOf(height);
    return target.setRGB(found[0], found[1], found[2]);
  };
  /**
   * Where the light on a cloud \`height\` scene units up comes from, written into \`target\`: the sun, or the moon
   * once the sun has left that height and the moon gives it more. (A high cloud is still in the sun when a low one
   * is in moonlight.)
   */
  readonly cloudSunDirectionAt = (height: number, target: Vector3): Vector3 => {
    if (!this.cloudSunOf) return target.copy(this.sunDirection);
    return this.cloudLightOf(height)[3] ? target.copy(this.moonDirection) : target.copy(this.trueSun);
  };
  private cloudLightOf(height: number): readonly [number, number, number, number] {
    const kilometres = Math.max(0.1, Math.min(14, Math.round(height / 100) / 10));
    let found = this.cloudSuns.get(kilometres);
    if (!found) this.cloudSuns.set(kilometres, found = this.cloudSunOf!(kilometres));
    return found;
  }
  /** The stars, under a computed sky. */
  readonly stars = new Constructive3DStars();
  private readonly moonDirection = new Vector3(0, 1, 0);
  private readonly trueSun = new Vector3(0, 1, 0);
  readonly skyAbove = new Color();
  /** The sun as the sky draws its glare: where it is, its colour there, whether it is drawn, and the scene's haze in its way. A cloud looked down on draws the same glare over itself. */
  get glare(): { readonly direction: Vector3; readonly color: Vector3; readonly visible: () => number; readonly haze: Vector2 } {
    const uniforms = this.sky.material.uniforms;
    return { direction: uniforms.sunDirection.value as Vector3, color: uniforms.sunColor.value as Vector3, visible: () => uniforms.sunVisible.value as number, haze: uniforms.sunHaze.value as Vector2 };
  }
  /** The part of that light that comes from overhead, without the part from round the horizon: what the floor of a hollow in the top of a cloud layer is lit by. */
  readonly skyOverhead = new Color();
  /** The light of the towns around on the base of a cloud over them: nothing by day. */
  readonly townUnder = new Color();
  readonly sunDirection = new Vector3(0, 1, 0);
  /** The computed sky, while the scene has one (`world environment nishita`). */
  atmosphere?: WorldAtmosphere;
  private atmosphereKey?: string;
  private picture?: SkyPicture;
  private clouds: readonly CloudSheet[] = [];
  private cloudsKey = '';
  private clouded?: DataTexture;
  private cloudedKey?: string;
  private environment?: DataTexture;
  private environmentDaylight?: number;
  private environmentGround?: Vec3;
  private image?: DataTexture;
  private savedBackground: Scene['background'] = null;
  private savedBackgroundRotation = 0;
  private asset?: string;
  private loading?: Promise<void>;
  private currentWorld?: WorldSnapshot;

  constructor(private readonly loadImage: EnvironmentLoader | undefined = typeof document === 'undefined' ? undefined : loadEnvironment,
    private readonly onEnvironmentChange?: () => void) {
    this.group.name = '@world';
    this.group.userData.constructive3dWorld = true;
    this.sky = new Mesh(new SphereGeometry(1, 32, 16), new ShaderMaterial({
      vertexShader: skyVertex, fragmentShader: skyFragment, side: BackSide, depthWrite: false, depthTest: false,
      uniforms: { sunDirection: { value: new Vector3(0, 1, 0) }, daylight: { value: 1 }, sunVisible: { value: 1 },
        transformSky: { value: false }, hasGround: { value: false }, groundColor: { value: new Color() },
        computed: { value: false }, skyPicture: { value: null }, sunColor: { value: new Vector3() }, moonDirection: { value: new Vector3(0, 1, 0) }, moonLight: { value: new Vector3() }, sunHaze: { value: new Vector2(0, 1) }, mist: { value: new Vector3() }, mistLight: { value: new Color() }, clearRange: { value: 24000 }, seen: { value: 1 },
        lampAt: { value: Array.from({ length: LAMP_GLOWS }, () => new Vector4()) }, lampLight: { value: Array.from({ length: LAMP_GLOWS }, () => new Vector4(0, 0, 0, 1)) },
        lampAim: { value: Array.from({ length: LAMP_GLOWS }, () => new Vector4(0, -1, 0, -2)) }, lampAir: { value: 0 }, lampThins: { value: 0 }, lampWisps: { value: new Vector2() },
        domeAt: { value: Array.from({ length: LIGHT_DOMES }, () => new Vector4(0, 0, 0, 1)) }, domeLight: { value: Array.from({ length: LIGHT_DOMES }, () => new Vector3()) }, domeThins: { value: 0 }, domeHigh: { value: 0 },
        fogMap: { value: null }, fogBox: { value: new Vector4() }, fogLight: { value: new Vector3() }, fogAir: { value: new Vector2() }, fogTint: { value: new Vector3(1, 1, 1) } },
    }));
    this.sky.name = '@world/sky';
    this.sky.frustumCulled = false;
    this.sky.renderOrder = -Infinity;
    // The sky is seen through the mist over a scene's cloud, which a scene finds before each picture.
    this.sky.onBeforeRender = (_renderer, scene, camera) => {
      const uniforms = this.sky.material.uniforms, mist = scene.userData.constructive3dMist as Vector3 | undefined;
      if (mist) { uniforms.mist.value.copy(mist); uniforms.mistLight.value.copy(scene.userData.constructive3dMistLight as Color); }
      else uniforms.mist.value.set(0, 0, 0);
      uniforms.clearRange.value = (scene.userData.constructive3dSky as { computed?: { clear?: number } } | undefined)?.computed?.clear ?? 24000;
      // And the glows of the scene's far lights, as bright beside the sky as the night's own light is: in the
      // units the eye that has followed the dusk down has, a lamp's unit being so many lux to the steradian.
      const domes = scene.userData.constructive3dLightDomes as { domes: readonly LightDome[]; density: number; height?: number; lit: number; fog?: number; dry?: number; tint?: Vector3 } | undefined;
      // (A haze that is a fog, seen from over it, is lit street by street, from a map of the town's light:
      // `fogGlow`. The glows are then the light in the clear air that is over the fog as it is over anything. An
      // eye in the fog has the glows as they are in any haze: `fogOver`. Between the two, a part of each.)
      const foggy = domes?.fog ?? 0, fog = foggy > 0 ? foggy * fogOver(camera.matrixWorld.elements[13], domes?.height ?? 0) : 0, thins = domes ? domes.density * (1 - fog) + (domes.dry ?? 0) * fog : 0;
      const bright = domes ? LAMP_LUX * this.stars.gain * this.stars.seen * domes.lit : 0;
      domeUniforms(domes?.domes ?? [], thins / (4 * Math.PI) * bright, uniforms.domeAt.value as Vector4[], uniforms.domeLight.value as Vector3[]);
      uniforms.domeThins.value = thins;
      uniforms.domeHigh.value = fog > 0 ? (domes?.height ?? 0) * (1 - fog) + AIR_HEIGHT * fog : domes?.height ?? 0;
      (uniforms.fogLight.value as Vector3).setScalar(bright * fog);
      if (domes?.tint) (uniforms.fogTint.value as Vector3).copy(domes.tint);
    };
    this.sun.name = '@world/sun';
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0005;
    this.sun.shadow.normalBias = 0.05;
    this.ambient.name = '@world/ambient';
    this.stars.points.visible = false;
    this.group.add(this.sky, this.stars.points, this.sun, this.sun.target, this.ambient);
  }

  /** The glows the sky draws are given to whatever else is seen through them: the same numbers, set once for each picture. */
  /** The lamps that light the haze about them are the scene's, as surfaces have them: the sky draws the same glow where it is behind a lamp. */
  shareLamps(at: { value: Vector4[] }, light: { value: Vector4[] }, aim: { value: Vector4[] }, air: { value: number }, thins: { value: number }, wisps?: { value: Vector2 }): void {
    Object.assign(this.sky.material.uniforms, { lampAt: at, lampLight: light, lampAim: aim, lampAir: air, lampThins: thins, ...(wisps && { lampWisps: wisps }) });
  }

  /**
   * How much of the night's own light in the sky the eye of the picture about to be drawn sees, 1 for all of it:
   * the dome, the stars and the glows of far towns are drawn that bright. (What the sky lights is lit as it was.)
   */
  see(share: number): void {
    this.sky.material.uniforms.seen.value = share;
    this.stars.seen = share;
  }
  /** How high the sun is, in degrees: 90 where the sky is not worked out, which has no night to be deep in. */
  get sunHeight(): number { return this.sky.material.uniforms.computed.value ? Math.asin(Math.min(1, Math.max(-1, this.trueSun.y))) * 180 / Math.PI : 90; }

  /** And the map a fog is lit from, where it lies, what it is times and the fog's own measures: the haze's, set for each picture. */
  shareFog(map: { value: Texture | null }, box: { value: Vector4 }, light: { value: Vector3 }, air: { value: Vector2 }): void {
    Object.assign(this.sky.material.uniforms, { fogMap: map, fogBox: box, fogLight: light, fogAir: air });
  }

  shareDomes(at: { value: Vector4[] }, light: { value: Vector3[] }, thins: { value: number }, high: { value: number }): void {
    this.sky.material.uniforms.domeAt = at;
    this.sky.material.uniforms.domeLight = light;
    this.sky.material.uniforms.domeThins = thins;
    this.sky.material.uniforms.domeHigh = high;
  }

  apply(world: WorldSnapshot | undefined): void {
    this.group.visible = Boolean(world);
    if (!world) return;
    const { daylight, sun } = world;
    // Night, then the warm light of a low sun where day and night meet, then day.
    const low = daylight * (1 - daylight) * 4;
    this.cloudLight.setRGB(0.07, 0.085, 0.14).lerp(new Color(1, 1, 1), daylight).lerp(new Color(1, 0.7, 0.5), low * low * 0.7);
    const uniforms = this.sky.material.uniforms;
    const ground = world.environment?.kind === 'nishita' ? world.environment.ground : undefined;
    uniforms.hasGround.value = ground !== undefined;
    if (ground) uniforms.groundColor.value.setRGB(...ground);
    uniforms.daylight.value = daylight;
    uniforms.sunVisible.value = sun && sun.elevation > -1 && (world.environment?.kind !== 'nishita' || world.sunLight && world.sunIntensity > 0) ? 1 : 0;
    this.sky.visible = world.sky;
    this.sun.visible = world.sunLight && Boolean(sun) && (world.environment?.kind !== 'nishita' || sun.elevation >= 0);
    this.ambient.color.setRGB(0.16, 0.2, 0.34).lerp(new Color(0.62, 0.74, 0.95), daylight);
    this.ambient.groundColor.setRGB(0.05, 0.05, 0.07).lerp(new Color(0.35, 0.32, 0.28), daylight);
    this.ambient.intensity = world.skyLighting || world.environment ? 0 : (0.6 + 0.25 * daylight) * (world.skyLightIntensity ?? 1);
    // The moon of the scene's place and time, when it has them. (A sun put somewhere by hand is never below the
    // horizon, so a sky with no date has no night to want a moon for.)
    const lunar: MoonSettings | undefined = world.moon && { direction: world.moon.direction, phase: world.moon.phase };
    const computed = world.environment?.kind === 'nishita' && sun ? this.compute(world.environment, sun.direction, lunar) : undefined;
    this.stars.points.visible = Boolean(computed) && world.sky;
    if (!computed) this.clearAtmosphere();
    uniforms.computed.value = Boolean(computed);
    uniforms.skyPicture.value = computed?.texture ?? null;
    if (!sun) return;
    const direction = new Vector3(...sun.direction).normalize();
    uniforms.sunDirection.value.copy(direction);
    if (computed && world.environment) {
      // The sun is the colour the air has left it, and as strong: white at noon, amber low down.
      const { light } = computed;
      uniforms.sunColor.value.set(...light.sun);
      // The haze over the ground, as an optical depth straight up, and the height it thins over.
      const haze = world.haze && world.haze.density > 0 ? world.haze : undefined, over = haze ? haze.height > 0 ? haze.height : 1500 : 1;
      uniforms.sunHaze.value.set(haze ? haze.density * over : 0, over);
      // The stars turn with the clock, and are as bright beside the sky as the dusk has left them.
      if (world.origin && world.sidereal !== undefined) this.stars.turn(world.origin.lat, world.sidereal);
      this.stars.gain = light.gain;
      this.stars.points.material.uniforms.sunHaze.value.copy(uniforms.sunHaze.value);
      // The moon's face: all the light of a full moon, from a disc that is 64 millionths of the sky.
      if (lunar) {
        const face = moonAt({ direction: lunar.direction, phase: 0 }, direction.y, 0.02 + computed.air.altitude / 1000, computed.air, nightLux(lunar, computed.air));
        uniforms.moonDirection.value.set(...lunar.direction).normalize();
        // (By night that is thousands of times what a picture exposed for the night can hold, and all of it past
        // the first little would only be glare, which makes a ball of a crescent: a lens that kept the moon's shape
        // is what is drawn, and its face is no more than 2, which is white in such a picture with some over to glow.)
        const glare = Math.min(1, 2 * 6.4e-5 / Math.max(face[0], face[1], face[2], 1e-12));
        uniforms.moonLight.value.set(face[0] / 6.4e-5 * glare, face[1] / 6.4e-5 * glare, face[2] / 6.4e-5 * glare);
        this.moonDirection.copy(uniforms.moonDirection.value);
      } else uniforms.moonLight.value.set(0, 0, 0);
      this.trueSun.copy(direction);
      this.sun.position.set(...light.direction).multiplyScalar(SUN_DISTANCE);
      this.sun.color.setRGB(...light.color);
      // By night the light is the moon's when it is up, and with no moon there is none but the sky's.
      this.sun.visible = world.sunLight;
      this.sun.intensity = light.power * (world.sunIntensity ?? 1) * world.environment.intensity;
      // Cloud is lit by the sun as it is up where the cloud is, which is whiter and later than the sun on the ground,
      // and by the sky above it.
      // Light soaks through a cloud and comes out paler than it went in, so the deep red of a setting sun is orange on
      // it: by as much as the sun is coloured. A high sun is left as it is, and cloud under it is white.
      // (And by the sun as it is at the cloud's own height. Near sunset that is a great deal: fog lying on the sea
      // is in light that has come the length of the lower air and is red, and ice nine kilometres up is still in
      // gold. All lit as cloud at one height, a sunset's layers are one colour, and it is a dull one.)
      const { zenith, horizon, air } = computed, sine = direction.y;
      this.cloudSuns.clear();
      this.cloudSunOf = (kilometres: number) => {
        const red = sunAt(sine, kilometres, air), peak = Math.max(...red);
        const coloured = Math.min(1, Math.max(0, (1 - Math.min(...red) / Math.max(peak, 1e-9) - 0.25) * 2)), pale = PALE * coloured;
        // The scene's haze is between the sun and the cloud too, as much of it as is above the cloud and by how aslant
        // the sun's light comes through it. (Three tenths of what it takes from the beam: the rest it throws on forward,
        // and that lights the cloud all the same.)
        const through = haze ? Math.exp(-0.3 * haze.density * over * Math.exp(-kilometres * 1000 / over) / Math.max(sine + 0.02, 0.03)) : 1;
        const lit: [number, number, number] = [(red[0] * (1 - pale) + peak * pale) * through, (red[1] * (1 - pale) + peak * pale * 0.7) * through, (red[2] * (1 - pale) + peak * pale * 0.48) * through];
        // Once the sun has left a cloud, the moon is its light, if the moon is up where the cloud is.
        if (!lunar || peak > 0.02) return [...lit, 0];
        const shone = moonAt(lunar, sine, kilometres, air), by = haze ? Math.exp(-0.3 * haze.density * over * Math.exp(-kilometres * 1000 / over) / Math.max(this.moonDirection.y + 0.02, 0.03)) : 1;
        return Math.max(...shone) * by > Math.max(...lit) ? [shone[0] * by, shone[1] * by, shone[2] * by, 1] : [...lit, 0];
      };
      const high = this.cloudSunOf(2.7);
      this.cloudSun.setRGB(high[0], high[1], high[2]);
      this.skyAbove.setRGB(zenith[0] * 0.85 + horizon[0] * 0.42, zenith[1] * 0.85 + horizon[1] * 0.42, zenith[2] * 0.85 + horizon[2] * 0.42);
      this.skyOverhead.setRGB(zenith[0] * 0.85, zenith[1] * 0.85, zenith[2] * 0.85);
      this.townUnder.setRGB(...townUnder(direction.y, computed.air, lunar));
      this.sunDirection.copy(high[3] ? this.moonDirection : direction);
      this.cloud(high[3] ? [this.moonDirection.x, this.moonDirection.y, this.moonDirection.z] : sun.direction);
      this.cloudLight.setRGB(high[0] * 0.33 + (zenith[0] * 0.85 + horizon[0] * 0.42) * 1.6, high[1] * 0.33 + (zenith[1] * 0.85 + horizon[1] * 0.42) * 1.6,
        high[2] * 0.33 + (zenith[2] * 0.85 + horizon[2] * 0.42) * 1.6);
      this.sun.target.position.set(0, 0, 0);
      this.sun.updateMatrixWorld();
      this.sun.target.updateMatrixWorld();
      return;
    }
    const above = Math.max(0, Math.min(1, (sun.elevation + 1) / 10));
    if (sun.elevation > -2) {
      this.sun.position.copy(direction).multiplyScalar(SUN_DISTANCE);
      this.sun.color.copy(warm).lerp(white, above);
      this.sun.intensity = 1.8 * above * (world.sunIntensity ?? 1) * (world.environment?.kind === 'nishita' ? world.environment.intensity : 1);
    } else {
      this.sun.position.set(-direction.x, Math.abs(direction.y), -direction.z).multiplyScalar(SUN_DISTANCE);
      this.sun.color.copy(moon);
      this.sun.intensity = 0.45 * (world.sunIntensity ?? 1);
    }
    this.sun.target.position.set(0, 0, 0);
    this.sun.updateMatrixWorld();
    this.sun.target.updateMatrixWorld();
  }

  applyEnvironment(scene: Scene, world?: WorldSnapshot): boolean {
    this.currentWorld = world;
    const settings = world?.environment;
    const asset = settings?.kind === 'hdr' ? settings.asset : undefined;
    if (asset !== this.asset) {
      this.clearImage(scene);
      this.asset = asset;
      if (asset && this.loadImage) {
        const loading = Promise.resolve().then(() => this.loadImage(asset)).then(texture => {
          if (this.loading !== loading) {
            texture.dispose();
            return;
          }
          prepareEnvironment(texture);
          this.image = texture;
          this.applyEnvironment(scene, this.currentWorld);
          this.onEnvironmentChange?.();
        }, () => {});
        this.loading = loading;
      }
    }
    const intensity = settings?.intensity ?? (world?.skyLighting && world.sky ? world.skyLightIntensity : 0);
    const rotation = this.image && settings ? -settings.rotation * Math.PI / 180 : 0;
    this.sky.visible = Boolean(world?.sky && !this.image);
    if (this.image && world?.sky) {
      if (scene.background !== this.image) {
        this.savedBackground = scene.background;
        this.savedBackgroundRotation = scene.backgroundRotation.y;
      }
      scene.background = this.image;
      scene.backgroundRotation.y = rotation;
    } else this.restoreBackground(scene);
    if (this.image) {
      scene.environment = this.image;
      scene.environmentRotation.y = rotation;
      scene.environmentIntensity = intensity;
      this.clearSkyEnvironment(scene);
      return true;
    }
    if (!world || intensity <= 0) {
      this.clearSkyEnvironment(scene);
      if (this.atmosphere && scene.environment === this.lit) {
        scene.environment = null;
        scene.environmentIntensity = 1;
      }
      return false;
    }
    if (this.atmosphere && settings?.kind === 'nishita') {
      this.clearSkyEnvironment(scene);
      scene.environment = this.lit!;
      scene.environmentIntensity = intensity;
      return true;
    }
    const daylight = settings ? Math.round(world.daylight * 32) / 32 : world.daylight;
    const ground = settings?.kind === 'nishita' ? settings.ground : undefined;
    const previous = this.environmentGround;
    if (!this.environment || this.environmentDaylight !== daylight
      || ground?.[0] !== previous?.[0] || ground?.[1] !== previous?.[1] || ground?.[2] !== previous?.[2]) {
      this.environment?.dispose();
      this.environment = skyEnvironment(daylight, ground);
      this.environmentDaylight = daylight;
      this.environmentGround = ground;
    }
    scene.environment = this.environment;
    scene.environmentIntensity = intensity;
    return true;
  }

  /** The sky for this sun and this air: worked out again only when either has changed enough to show. */
  private compute(settings: Nishita, direction: Vec3, moon?: MoonSettings): WorldAtmosphere {
    const round = (value: number) => Math.round(value * 400) / 400;
    const air: AtmosphereSettings = { air: settings.air, dust: settings.dust, ozone: settings.ozone, altitude: settings.altitude, town: settings.town ?? 0 };
    const key = JSON.stringify([direction.map(round), air, settings.ground, moon && [moon.direction.map(round), Math.round(moon.phase)]]);
    if (this.atmosphere && key === this.atmosphereKey) return this.atmosphere;
    const picture = skyPicture(direction, air, settings.ground, 128, 64, moon), old = this.atmosphere?.texture;
    this.picture = picture;
    this.atmosphere = { light: atmosphereLight(direction, air, moon), texture: pictureTexture(picture.data, picture.width, picture.height),
      zenith: picture.zenith, horizon: picture.horizon, air };
    this.atmosphereKey = key;
    // Whoever is lit by the old picture is given the new one before the old is let go.
    const scene = this.group.parent as Scene | null;
    if (old && scene?.environment === old) scene.environment = this.atmosphere.texture;
    old?.dispose();
    // The clouds are put into the new picture once the light on them is known (`cloud`).
    return this.atmosphere;
  }

  private clearAtmosphere(): void {
    const old = this.atmosphere?.texture, scene = this.group.parent as Scene | null;
    if (scene?.environment && (scene.environment === old || scene.environment === this.clouded)) {
      scene.environment = null;
      scene.environmentIntensity = 1;
    }
    old?.dispose();
    this.clouded?.dispose();
    this.atmosphere = this.atmosphereKey = this.picture = this.clouded = this.cloudedKey = undefined;
  }

  /**
   * The sheets of cloud over the scene, and a key that changes when they do. Under a computed sky they are put
   * into the picture the scene is lit by and mirrors (`lit`), so water shows them and an overcast sky lights grey.
   */
  setClouds(sheets: readonly CloudSheet[], key: string): void {
    this.clouds = sheets;
    this.cloudsKey = key;
  }

  /** What a scene under the computed sky is lit by and mirrors: the sky's picture, with its clouds in it when it has any. */
  get lit(): DataTexture | undefined {
    return this.clouded ?? this.atmosphere?.texture;
  }

  /** Brings `lit` up to date with the sky and the clouds. Whoever is lit by the old picture is given the new one. */
  private cloud(direction: Vec3): void {
    const key = this.atmosphere && this.picture && this.clouds.length ? this.atmosphereKey + this.cloudsKey : undefined;
    if (key === this.cloudedKey) return;
    const scene = this.group.parent as Scene | null, was = this.lit, old = this.clouded;
    const lit = scene !== null && was !== undefined && scene.environment === was;
    this.clouded = key && this.picture
      ? pictureTexture(cloudedPicture(this.picture, this.clouds, direction, [this.cloudSun.r, this.cloudSun.g, this.cloudSun.b], [this.skyAbove.r, this.skyAbove.g, this.skyAbove.b]), this.picture.width, this.picture.height)
      : undefined;
    this.cloudedKey = key;
    if (lit) scene.environment = this.lit ?? null;
    old?.dispose();
  }

  clearEnvironment(scene: Scene): void {
    this.clearImage(scene);
    this.clearSkyEnvironment(scene);
    if (scene.environment && scene.environment === this.lit) {
      scene.environment = null;
      scene.environmentIntensity = 1;
    }
    this.currentWorld = undefined;
  }

  whenEnvironmentReady(): Promise<void> | undefined {
    return this.loading;
  }

  private restoreBackground(scene: Scene): void {
    if (this.image && scene.background === this.image) {
      scene.background = this.savedBackground;
      scene.backgroundRotation.y = this.savedBackgroundRotation;
    }
  }

  private clearImage(scene: Scene): void {
    this.restoreBackground(scene);
    if (this.image && scene.environment === this.image) {
      scene.environment = null;
      scene.environmentIntensity = 1;
      scene.environmentRotation.y = 0;
    }
    this.image?.dispose();
    this.image = undefined;
    this.asset = undefined;
    this.loading = undefined;
  }

  private clearSkyEnvironment(scene: Scene): void {
    if (this.environment && scene.environment === this.environment) {
      scene.environment = null;
      scene.environmentIntensity = 1;
    }
    this.environment?.dispose();
    this.environment = undefined;
  }

  /**
   * How far from the eye the sun's shadows are drawn, in scene units, where the scene is wider than that: the
   * shadow map is then laid over the ground before the eye and not over the whole scene. Left out, it is as far as
   * keeps a texel of the map to six hundredths of a unit (123 for a map 4096 across); 0 is the whole scene always.
   */
  shadowReach?: number;

  /**
   * Aims the sun's orthographic shadow camera at `bounds` along the current light direction.
   *
   * One map over a whole scene is fine while the scene is a street. Over open country it is a texel to the metre,
   * and the shadow of a tree is a grey smear with nothing in it. So where the scene is wider than `shadowReach`
   * and the eye is known, the map covers a circle of that radius, most of it before the eye: what is near is
   * shadowed leaf by leaf, and what is beyond it, which is small in the picture, casts none. Whatever stands
   * between the sun and that circle still casts into it, however far off. The circle moves by whole texels, so a
   * shadow's edge does not crawl as the eye moves.
   */
  fitShadow(bounds: Box3, eye?: Camera): void {
    if (bounds.isEmpty()) return;
    const whole = bounds.getBoundingSphere(new Sphere()), { shadow } = this.sun;
    const direction = this.sun.position.clone().sub(this.sun.target.position).normalize();
    const reach = this.shadowReach ?? shadow.mapSize.x * 0.03;
    let center = whole.center, radius = whole.radius, back = radius * 2;
    if (eye && reach > 0 && whole.radius > reach) {
      eye.updateWorldMatrix(true, false);
      const at = new Vector3().setFromMatrixPosition(eye.matrixWorld), ahead = new Vector3(0, 0, -1).transformDirection(eye.matrixWorld);
      ahead.y = 0;
      if (ahead.lengthSq() > 1e-6) ahead.normalize();
      radius = reach;
      center = at.addScaledVector(ahead, reach * 0.6);
      center.y = Math.min(bounds.max.y, Math.max(bounds.min.y, center.y));
      // Moved to the nearest whole texel, each way across the light.
      const right = new Vector3().crossVectors(Math.abs(direction.y) > 0.99 ? new Vector3(1, 0, 0) : new Vector3(0, 1, 0), direction).normalize();
      const up = new Vector3().crossVectors(direction, right), texel = 2 * radius / shadow.mapSize.x;
      center.addScaledVector(right, Math.round(center.dot(right) / texel) * texel - center.dot(right));
      center.addScaledVector(up, Math.round(center.dot(up) / texel) * texel - center.dot(up));
      // The light stands back far enough to be behind everything in the scene that could shade the circle.
      back = whole.center.distanceTo(center) + whole.radius + radius;
    }
    const camera = shadow.camera;
    camera.left = camera.bottom = -radius;
    camera.right = camera.top = radius;
    camera.near = radius * 0.01;
    camera.far = back + radius * 2;
    camera.updateProjectionMatrix();
    // How far a surface is taken to stand off from its own shadow is a length, a texel and a half of the map (a
    // surface aslant to the light is that much deeper from one texel to the next), and not a share of the map's
    // depth: over a scene a kilometre deep a share of it is metres, and nothing low has a shadow at all.
    const texel = 2 * radius / shadow.mapSize.x, off = Math.max(0.02, texel * 1.5);
    shadow.bias = -off / (camera.far - camera.near);
    shadow.normalBias = off;
    this.sun.position.copy(direction).multiplyScalar(back).add(center);
    this.sun.target.position.copy(center);
    this.sun.updateMatrixWorld();
    this.sun.target.updateMatrixWorld();
  }

  dispose(): void {
    this.clearAtmosphere();
    this.group.removeFromParent();
    this.sky.geometry.dispose();
    this.sky.material.dispose();
    this.sun.dispose();
    this.ambient.dispose();
  }
}
