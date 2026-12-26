import { type ColorGrade, GRADE_RANGES, type Vec3, whiteBalance } from '@constructive-3d/core';
import {
  BackSide, Color, DataUtils, FloatType, HalfFloatType, type IUniform, type Material, Matrix4, Mesh, MeshPhongMaterial, MeshPhysicalMaterial, NearestFilter,
  OrthographicCamera, PlaneGeometry, PMREMGenerator, Scene, ShaderMaterial, SphereGeometry, type Texture,
  type TextureDataType, Vector2, Vector3, Vector4, type WebGLRenderer, WebGLRenderTarget,
} from 'three';

import { hazeOpticalDepth } from './haze.js';
import { patchMaterialShader } from './material-shader.js';
import type { Constructive3DRenderPlugin,RenderPassContext } from './plugins.js';
import { waterFrame } from './water-surface.js';

function check(name: string, value: number, min: number, max = Infinity): number {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(max === Infinity ? `${name} must be finite and at least ${min}` : `${name} must be between ${min} and ${max}`);
  }
  return value;
}

const fullscreenVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Draws one full-screen shader into a target; shared by the built-in post passes. */
class Fullscreen {
  private readonly geometry = new PlaneGeometry(2, 2);
  private readonly mesh = new Mesh<PlaneGeometry, Material>(this.geometry);
  private readonly scene = new Scene().add(this.mesh);
  private readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);

  constructor() {
    this.mesh.frustumCulled = false;
  }

  material(fragmentShader: string, uniforms: Record<string, IUniform>): ShaderMaterial {
    return new ShaderMaterial({
      vertexShader: fullscreenVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false,
    });
  }

  render(renderer: WebGLRenderer, material: Material, target: WebGLRenderTarget | null): void {
    this.mesh.material = material;
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    this.geometry.dispose();
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Water

export interface WaterPluginOptions {
  /** Material tag that marks a water surface (`tag water` in the scene). Default `water`. */
  readonly tag?: string;
  /** Water body colour; defaults to the material's authored diffuse. */
  readonly color?: Vec3;
  /** Sky colour mirrored at grazing angles, scaled by the world's daylight. Default `[0.55, 0.7, 0.9]`. */
  readonly reflection?: Vec3;
  /** Strength of the grazing-angle reflection, 0 to disable. Default 0.35. */
  readonly reflectivity?: number;
  /** Wavelength of the largest ripple in scene units. Default 12. */
  readonly waveLength?: number;
  /** Ripple steepness, 0 for a flat mirror. Default 0.06. */
  readonly waveStrength?: number;
  /** Ripple travel speed in scene units per second. Default 1.5. */
  readonly waveSpeed?: number;
  /** Surface roughness on PBR materials. Default 0.08. */
  readonly roughness?: number;
  /** Clock in seconds; defaults to the frame snapshot's scene time so renders are repeatable. */
  readonly time?: () => number;
}

const waterNormal = /* glsl */ `
uniform float constructive3dWaterTime;
uniform vec3 constructive3dWaterWave;
uniform vec4 constructive3dWaterReflection;
varying vec3 constructive3dWaterPosition;
vec2 constructive3dWaterSlope(vec2 p, float t) {
  vec2 slope = vec2(0.0);
  float k = 6.2831853 / constructive3dWaterWave.x, amp = 1.0;
  vec2 dir = vec2(0.8, 0.6);
  for (int i = 0; i < 5; i++) {
    float phase = dot(p, dir) * k + t * constructive3dWaterWave.z * k * (1.0 + 0.23 * float(i));
    slope += dir * cos(phase) * amp;
    dir = mat2(0.5403, -0.8415, 0.8415, 0.5403) * dir;
    k *= 1.87;
    amp *= 0.62;
  }
  return slope * constructive3dWaterWave.y;
}`;

/**
 * Animated water for every surface tagged `water`: travelling ripple normals, a glossy surface and a
 * grazing-angle sky reflection, composed onto the scene's own Phong or physical material.
 */
export function createWaterPlugin(options: WaterPluginOptions = {}): Constructive3DRenderPlugin {
  const {
    tag = 'water', color, reflection = [0.55, 0.7, 0.9], reflectivity = 0.35, waveLength = 12, waveStrength = 0.06,
    waveSpeed = 1.5, roughness = 0.08, time,
  } = options;
  check('Water reflectivity', reflectivity, 0);
  check('Water wave length', waveLength, Number.MIN_VALUE);
  check('Water wave strength', waveStrength, 0);
  check('Water wave speed', waveSpeed, -Infinity);
  check('Water roughness', roughness, 0, 1);
  const clock = { value: 0 };
  const wave = { value: new Vector3(waveLength, waveStrength, waveSpeed) };
  const mirror = { value: new Color(...reflection).toArray().concat(reflectivity) };
  const restores = new Map<Material, () => void>();

  return {
    name: 'constructive-3d-water',
    onMaterial(material, { tags }) {
      if (!(material instanceof MeshPhysicalMaterial || material instanceof MeshPhongMaterial)) return;
      if (!tags.includes(tag)) {
        restores.get(material)?.();
        restores.delete(material);
        return;
      }
      if (color) material.color.setRGB(...color);
      if (material instanceof MeshPhysicalMaterial) {
        material.roughness = roughness;
        material.metalness = 0;
      } else {
        material.specular.setScalar(0.9);
        material.shininess = Math.max(material.shininess, 2 / Math.max(roughness * roughness, 1e-3));
      }
      if (restores.has(material)) return;
      restores.set(material, patchMaterialShader(material, 'constructive-3d-water', shader => {
        Object.assign(shader.uniforms, { constructive3dWaterTime: clock, constructive3dWaterWave: wave, constructive3dWaterReflection: mirror });
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 constructive3dWaterPosition;')
          .replace('#include <project_vertex>', `#include <project_vertex>
            vec4 constructive3dWaterWorld = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
              constructive3dWaterWorld = instanceMatrix * constructive3dWaterWorld;
            #endif
            constructive3dWaterPosition = (modelMatrix * constructive3dWaterWorld).xyz;`);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\n' + waterNormal)
          .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
            vec3 constructive3dWaterUp = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
            float constructive3dWaterFlat = smoothstep(0.6, 0.95, abs(dot(normal, constructive3dWaterUp)));
            // Fade ripples out where they shrink below a pixel, so the distance does not shimmer.
            float constructive3dWaterPixel = length(fwidth(constructive3dWaterPosition.xz));
            constructive3dWaterFlat *= 1.0 - smoothstep(0.1, 0.6, constructive3dWaterPixel / constructive3dWaterWave.x);
            vec2 constructive3dWaterTilt = constructive3dWaterSlope(constructive3dWaterPosition.xz, constructive3dWaterTime) * constructive3dWaterFlat;
            normal = normalize(normal - (viewMatrix * vec4(constructive3dWaterTilt.x, 0.0, constructive3dWaterTilt.y, 0.0)).xyz * sign(dot(normal, constructive3dWaterUp)));`)
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            vec3 constructive3dWaterView = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
            float constructive3dWaterFresnel = pow(1.0 - clamp(dot(normal, constructive3dWaterView), 0.0, 1.0), 5.0);
            totalEmissiveRadiance += constructive3dWaterReflection.rgb * constructive3dWaterReflection.a * mix(0.02, 1.0, constructive3dWaterFresnel);`);
      }));
    },
    beforeScene({ snapshot, world }) {
      clock.value = time ? time() : snapshot?.time ?? 0;
      mirror.value[3] = reflectivity * (world?.daylight ?? 1);
    },
    dispose() {
      for (const restore of restores.values()) restore();
      restores.clear();
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Physical sky

export interface PhysicalSkyPluginOptions {
  /** Atmospheric haziness; 2 is a clear day, 10 is thick haze. Default 2.5. */
  readonly turbidity?: number;
  /** Rayleigh scattering strength (how blue the sky is). Default 1.5. */
  readonly rayleigh?: number;
  /** Mie scattering strength (the glow around the sun). Default 0.005. */
  readonly mieCoefficient?: number;
  /** Mie scattering direction, 0 to under 1. Default 0.8. */
  readonly mieDirectionalG?: number;
  /** Radiance multiplier. Default 0.6. */
  readonly intensity?: number;
  /** Sun disc size as a multiple of the real sun's half-degree. Default 3. */
  readonly sunSize?: number;
  /** Sun direction used when the scene has no `world datetime` sun. Default 45 degrees up in the south-east. */
  readonly sunDirection?: Vec3;
  /**
   * Light the scene with the sky (`scene.environment`), re-baked only when the sun moves.
   * Defaults to the scene's `world sky lighting` setting, and on when the scene has no world.
   */
  readonly environment?: boolean;
  /** Strength of that environment light; defaults to the scene's sky light intensity, else 1. */
  readonly environmentIntensity?: number;
}

export interface PhysicalSkyPlugin extends Constructive3DRenderPlugin {
  /** The sky dome, added to the scene while the plugin is active. */
  readonly sky: Mesh<SphereGeometry, ShaderMaterial>;
}

const skyVertex = /* glsl */ `
varying vec3 vDirection;
void main() {
  vDirection = position;
  vec4 clip = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
  gl_Position = vec4(clip.xy, clip.w * 0.99999, clip.w);
}`;

// Preetham analytic daylight model, after Three.js' Sky example (MIT), with coefficients evaluated per fragment.
const skyFragment = /* glsl */ `
uniform vec3 sunDirection;
uniform float turbidity;
uniform float rayleigh;
uniform float mieCoefficient;
uniform float mieDirectionalG;
uniform float intensity;
uniform float sunCos;
varying vec3 vDirection;
const float PI_SKY = 3.141592653589793;
const vec3 totalRayleigh = vec3(5.804542996261093e-6, 1.3562911419845635e-5, 3.0265902468824876e-5);
const vec3 mieConst = vec3(1.8399918514433978e14, 2.7798023919660528e14, 4.0790479543861094e14);
float sunIntensity(float zenithCos) {
  return 1000.0 * max(0.0, 1.0 - exp(-((1.6110731556870734 - acos(clamp(zenithCos, -1.0, 1.0))) / 1.5)));
}
void main() {
  vec3 dir = normalize(vDirection);
  vec3 sun = normalize(sunDirection);
  float sunE = sunIntensity(sun.y);
  float sunFade = 1.0 - clamp(1.0 - exp(sun.y), 0.0, 1.0);
  vec3 betaR = totalRayleigh * (rayleigh - 1.0 + sunFade);
  vec3 betaM = 0.434 * (0.2 * turbidity) * 1e-17 * mieConst * mieCoefficient;
  float zenith = acos(max(0.0, dir.y));
  float inverse = 1.0 / (cos(zenith) + 0.15 * pow(93.885 - degrees(zenith), -1.253));
  vec3 Fex = exp(-(betaR * 8.4e3 * inverse + betaM * 1.25e3 * inverse));
  float cosTheta = dot(dir, sun);
  float rPhase = (3.0 / (16.0 * PI_SKY)) * (1.0 + pow(cosTheta * 0.5 + 0.5, 2.0));
  float g2 = mieDirectionalG * mieDirectionalG;
  float mPhase = (1.0 / (4.0 * PI_SKY)) * (1.0 - g2) / pow(1.0 - 2.0 * mieDirectionalG * cosTheta + g2, 1.5);
  vec3 scatter = (betaR * rPhase + betaM * mPhase) / (betaR + betaM);
  vec3 Lin = pow(sunE * scatter * (1.0 - Fex), vec3(1.5));
  Lin *= mix(vec3(1.0), pow(sunE * scatter * Fex, vec3(0.5)), clamp(pow(1.0 - sun.y, 5.0), 0.0, 1.0));
  vec3 L0 = vec3(0.1) * Fex;
  L0 += sunE * 19000.0 * Fex * smoothstep(sunCos, sunCos + 2e-5, cosTheta) * step(sunCos, 1.0);
  vec3 radiance = (Lin + L0) * 0.04 + vec3(0.0, 0.0003, 0.00075);
  radiance = pow(radiance, vec3(1.0 / (1.2 + 1.2 * sunFade)));
  gl_FragColor = vec4(radiance * intensity, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/**
 * Physically based daylight sky (Preetham scattering) driven by the scene's `world` sun. It replaces the
 * default `@world` sky dome and its environment light, and keeps the world's sun and fill lights.
 */
export function createPhysicalSkyPlugin(options: PhysicalSkyPluginOptions = {}): PhysicalSkyPlugin {
  const {
    turbidity = 2.5, rayleigh = 1.5, mieCoefficient = 0.005, mieDirectionalG = 0.8, intensity = 0.6, sunSize = 3,
    sunDirection = [0.5, 0.7071, 0.5], environment, environmentIntensity,
  } = options;
  check('Sky turbidity', turbidity, 0);
  check('Sky rayleigh', rayleigh, 0);
  check('Sky mie coefficient', mieCoefficient, 0);
  check('Sky mie directional g', mieDirectionalG, 0, 0.999);
  check('Sky intensity', intensity, 0);
  check('Sky sun size', sunSize, 0);
  if (environmentIntensity !== undefined) check('Sky environment intensity', environmentIntensity, 0);
  const sun = new Vector3(...sunDirection).normalize();
  const sky = new Mesh(new SphereGeometry(1, 32, 16), new ShaderMaterial({
    vertexShader: skyVertex, fragmentShader: skyFragment, side: BackSide, depthWrite: false, depthTest: false,
    uniforms: {
      sunDirection: { value: sun.clone() }, turbidity: { value: turbidity }, rayleigh: { value: rayleigh },
      mieCoefficient: { value: mieCoefficient }, mieDirectionalG: { value: mieDirectionalG }, intensity: { value: intensity },
      sunCos: { value: Math.cos(sunSize * 0.00465) },
    },
  }));
  sky.name = '@plugin/physical-sky';
  sky.frustumCulled = false;
  sky.renderOrder = -Infinity;
  let host: Scene | undefined;
  let pmrem: PMREMGenerator | undefined;
  let baked: WebGLRenderTarget | undefined;
  let bakedSun: Vector3 | undefined;
  let previous: { texture: Texture | null; intensity: number } | undefined;

  const releaseEnvironment = () => {
    if (host && baked && host.environment === baked.texture) {
      host.environment = previous?.texture ?? null;
      host.environmentIntensity = previous?.intensity ?? 1;
    }
    baked?.dispose();
    baked = bakedSun = previous = undefined;
  };

  const release = () => {
    releaseEnvironment();
    sky.removeFromParent();
    pmrem?.dispose();
    host = pmrem = undefined;
  };

  return {
    name: 'constructive-3d-physical-sky',
    overrides: { sky: true },
    sky,
    beforeScene({ renderer, scene, world }) {
      if (host !== scene) {
        release();
        host = scene;
      }
      const direction = sky.material.uniforms.sunDirection.value as Vector3;
      if (world?.sun) direction.set(...world.sun.direction).normalize();
      else direction.copy(sun);
      if (sky.parent !== scene) scene.add(sky);
      if (!(environment ?? (world ? world.skyLighting || Boolean(world.environment) : true))) {
        releaseEnvironment();
        return;
      }
      // Re-bake the environment light only after the sun has moved about half a degree.
      if (!baked || !bakedSun || bakedSun.angleTo(direction) > 0.01) {
        const target = renderer.getRenderTarget();
        const cubeFace = renderer.getActiveCubeFace();
        const mipLevel = renderer.getActiveMipmapLevel();
        const stage = new Scene().add(sky);
        const { sunCos } = sky.material.uniforms;
        const disc = sunCos.value;
        try {
          // The directional sun already lights the scene, so bake the sky without its disc.
          sunCos.value = 2;
          pmrem ??= new PMREMGenerator(renderer);
          const next = pmrem.fromScene(stage, 0, 0.1, 10);
          if (baked && scene.environment === baked.texture) scene.environment = next.texture;
          baked?.dispose();
          baked = next;
          bakedSun = direction.clone();
        } finally {
          sunCos.value = disc;
          scene.add(sky);
          renderer.setRenderTarget(target, cubeFace, mipLevel);
        }
      }
      if (scene.environment !== baked.texture) {
        previous = { texture: scene.environment, intensity: scene.environmentIntensity };
        scene.environment = baked.texture;
      }
      scene.environmentIntensity = environmentIntensity ?? world?.environment?.intensity ?? world?.skyLightIntensity ?? 1;
    },
    dispose: release,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Depth fog

export interface DepthFogPluginOptions {
  /** Fog colour; defaults to the scene's `world haze color`, else a pale horizon grey. */
  readonly color?: Vec3;
  /** Extinction per scene unit; defaults to the scene's `world haze density`. */
  readonly density?: number;
  /** Scale height: fog thins by 1/e every `height` units up, 0 for uniform fog. Defaults to `world haze height`. */
  readonly height?: number;
  /** How much fog covers the sky background, 0 to 1. Default 0. */
  readonly sky?: number;
}

const fogFragment = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform mat4 inverseProjection;
uniform mat4 cameraWorld;
uniform vec3 fogColor;
uniform float fogDensity;
uniform float fogHeight;
uniform float fogSky;
uniform bool reversedDepth;
varying vec2 vUv;
${hazeOpticalDepth}
void main() {
  vec4 color = texture2D(tColor, vUv);
  float depth = texture2D(tDepth, vUv).r;
  // A reversed depth buffer stores 1 at the near plane and 0 at the far plane, and the camera's projection maps
  // clip z to that 0..1 range directly; a conventional one stores 0..1 for clip z -1..1.
  bool background = reversedDepth ? depth <= 0.0 : depth >= 1.0;
  float amount = fogSky;
  if (!background) {
    vec4 view = inverseProjection * vec4(vUv * 2.0 - 1.0, reversedDepth ? depth : depth * 2.0 - 1.0, 1.0);
    vec3 world = (cameraWorld * vec4(view.xyz / view.w, 1.0)).xyz;
    vec4 eye = inverseProjection * vec4(vUv * 2.0 - 1.0, reversedDepth ? 1.0 : -1.0, 1.0);
    vec3 start = (cameraWorld * vec4(eye.xyz / eye.w, 1.0)).xyz;
    amount = 1.0 - exp(-hazeOpticalDepth(start, world, fogDensity, fogHeight));
  }
  gl_FragColor = vec4(mix(color.rgb, fogColor, clamp(amount, 0.0, 1.0)), color.a);
}`;

/**
 * Screen-space distance and height fog computed from the shared depth buffer in one pass. It replaces the
 * per-material `world haze` shader, so it also fogs materials that plugins or hosts supply themselves.
 */
export function createDepthFogPlugin(options: DepthFogPluginOptions = {}): Constructive3DRenderPlugin {
  if (options.density !== undefined) check('Fog density', options.density, 0);
  if (options.height !== undefined) check('Fog height', options.height, 0);
  const skyAmount = check('Fog sky', options.sky ?? 0, 0, 1);
  const quad = new Fullscreen();
  const uniforms = {
    tColor: { value: null as Texture | null }, tDepth: { value: null as Texture | null },
    inverseProjection: { value: new Matrix4() }, cameraWorld: { value: new Matrix4() },
    fogColor: { value: new Color() }, fogDensity: { value: 0 }, fogHeight: { value: 0 }, fogSky: { value: 0 },
    reversedDepth: { value: false },
  };
  const material = quad.material(fogFragment, uniforms);

  return {
    name: 'constructive-3d-depth-fog',
    overrides: { haze: true },
    needsDepth: true,
    passes: [{
      name: 'constructive-3d-depth-fog',
      stage: 'hdr',
      writesHdr: true,
      render({ renderer, camera, world, hdrIn, hdrOut, depth, reversedDepth }) {
        const haze = world?.haze;
        const density = options.density ?? haze?.density ?? 0;
        uniforms.tColor.value = hdrIn.texture;
        uniforms.tDepth.value = depth;
        uniforms.inverseProjection.value.copy(camera.projectionMatrixInverse);
        uniforms.cameraWorld.value.copy(camera.matrixWorld);
        uniforms.fogColor.value.setRGB(...(options.color ?? haze?.color ?? [0.78, 0.84, 0.9]));
        uniforms.fogDensity.value = density;
        uniforms.fogHeight.value = options.height ?? haze?.height ?? 0;
        uniforms.fogSky.value = density > 0 ? skyAmount : 0;
        uniforms.reversedDepth.value = reversedDepth;
        quad.render(renderer, material, hdrOut);
      },
    }],
    dispose() {
      material.dispose();
      quad.dispose();
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Light shafts

export interface LightShaftsPluginOptions {
  /** How strong the shafts are. Default 1. */
  readonly strength?: number;
  /** How bright sky has to be, in scene light, before it counts as a source of shafts. Default 1.4. */
  readonly threshold?: number;
  /** Toward the sun, in the world, and its colour times its strength: asked for each frame. Default: the scene's own sun. */
  readonly sun?: () => { readonly x: number; readonly y: number; readonly z: number };
  readonly color?: () => { readonly x: number; readonly y: number; readonly z: number };
}

const shaftsFragment = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform bool reversedDepth;
uniform vec3 sunColor;
uniform vec3 sunAt;
uniform float threshold;
uniform float aspect;
varying vec2 vUv;
void main() {
  const int N = 30;
  vec2 stride = (sunAt.xy - vUv) / float(N) * 0.94;
  // Each pixel starts a little way along its line, by a different amount, so the steps do not show as bands.
  vec2 uv = vUv + stride * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float sum = 0.0, weight = 1.0;
  for (int i = 0; i < N; i++) {
    uv += stride;
    if (uv.x >= 0.0 && uv.y >= 0.0 && uv.x <= 1.0 && uv.y <= 1.0) {
      // Only sky counts, and only as much of it as is brighter than a sunlit wall: the sun, its glare, lit cloud near it.
      float depth = texture2D(tDepth, uv).r;
      if (reversedDepth ? depth <= 0.0 : depth >= 1.0) sum += min(max(0.0, dot(texture2D(tColor, uv).rgb, vec3(0.3, 0.5, 0.2)) - threshold), 9.0) * weight;
    }
    weight *= 0.95;
  }
  // Shafts are strongest close to the sun on the screen and gone by the far side of it.
  vec2 off = (sunAt.xy - vUv) * vec2(aspect, 1.0);
  gl_FragColor = vec4(sunColor * (sum / float(N)) * exp(-dot(off, off) * 1.6) * sunAt.z, 1.0);
}`;

const shaftsAdd = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tShafts;
varying vec2 vUv;
void main() {
  vec4 base = texture2D(tColor, vUv);
  gl_FragColor = vec4(base.rgb + texture2D(tShafts, vUv).rgb, base.a);
}`;

/**
 * Shafts of light. When the sun is in front of the camera and something stands partly in its way (a tower, a
 * tree, the edge of a cloud), the lit air beside the shadow shows as rays. For every pixel this walks across the
 * screen toward the sun and adds up how much bright sky lies along the way; where a building blocks that line the
 * pixel gets less, and the difference is the ray. It runs at a quarter of the picture's size: rays are soft.
 */
export function createLightShaftsPlugin(options: LightShaftsPluginOptions = {}): Constructive3DRenderPlugin {
  const strength = check('Light shafts strength', options.strength ?? 1, 0), threshold = check('Light shafts threshold', options.threshold ?? 1.4, 0);
  const sun = options.sun ?? (() => waterFrame.sun.value), color = options.color ?? (() => waterFrame.sunColor.value);
  const quad = new Fullscreen();
  const march = quad.material(shaftsFragment, {
    tColor: { value: null }, tDepth: { value: null }, reversedDepth: { value: false }, sunColor: { value: new Vector3() }, sunAt: { value: new Vector3() },
    threshold: { value: threshold }, aspect: { value: 1 },
  });
  const add = quad.material(shaftsAdd, { tColor: { value: null }, tShafts: { value: null } });
  let rays: WebGLRenderTarget | undefined;
  const toward = new Vector3(), at = new Vector3();
  const release = () => { rays?.dispose(); rays = undefined; };
  return {
    name: 'constructive-3d-light-shafts',
    needsDepth: true,
    passes: [{
      name: 'constructive-3d-light-shafts',
      stage: 'hdr',
      writesHdr: true,
      render({ renderer, camera, hdrIn, hdrOut, depth, reversedDepth, width, height }) {
        // Where the sun is on the screen. Behind the camera, or once it is well down, there are no shafts to draw.
        const { x, y, z } = sun(), light = color(), bright = Math.max(light.x, light.y, light.z);
        toward.set(x, y, z).normalize();
        const facing = camera.getWorldDirection(at).dot(toward);
        const show = Math.max(0, Math.min(1, (facing - 0.05) * 4)) * Math.max(0, Math.min(1, (toward.y + 0.06) * 12)) * Math.min(1, bright / 0.5) * strength;
        add.uniforms.tColor.value = hdrIn.texture;
        if (show > 0.01) {
          const w = Math.max(2, Math.ceil(width / 4)), h = Math.max(2, Math.ceil(height / 4));
          if (!rays || rays.width !== w || rays.height !== h || rays.texture.type !== hdrIn.texture.type) {
            release();
            rays = new WebGLRenderTarget(w, h, { type: hdrIn.texture.type, depthBuffer: false });
          }
          at.setFromMatrixPosition(camera.matrixWorld).addScaledVector(toward, 1000).project(camera);
          march.uniforms.tColor.value = hdrIn.texture;
          march.uniforms.tDepth.value = depth;
          march.uniforms.reversedDepth.value = reversedDepth;
          march.uniforms.sunAt.value.set(at.x * 0.5 + 0.5, at.y * 0.5 + 0.5, show * 0.16);
          march.uniforms.sunColor.value.set(light.x, light.y, light.z).divideScalar(Math.max(bright, 1e-4));
          march.uniforms.aspect.value = width / Math.max(1, height);
          quad.render(renderer, march, rays);
        }
        add.uniforms.tShafts.value = show > 0.01 && rays ? rays.texture : null;
        quad.render(renderer, add, hdrOut);
      },
    }],
    resize: release,
    dispose() {
      release();
      march.dispose();
      add.dispose();
      quad.dispose();
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Film look

export interface FilmLookPluginOptions {
  /** How much the picture's tones are spread about middle grey: 1 leaves them. Default 1.3. */
  readonly contrast?: number;
  /** How much dull colours are deepened; vivid ones are left nearly alone. Default 0.3. */
  readonly vibrance?: number;
  /** How far the light is warmed and the shadows cooled when the sun is low, 0 to 1. Default 1. */
  readonly tone?: number;
  /** How much the corners are darkened, 0 to 1. Default 0.35. */
  readonly vignette?: number;
  /** How much each pixel is pushed away from its neighbours, 0 to 1. Default 0.3. */
  readonly sharpen?: number;
  /** How much the brightest light is rolled off toward white and not cut off there, 0 to 1. Default 1. */
  readonly shoulder?: number;
  /** How low the sun is, 0 (high) to 1 (on the horizon): asked for each frame. Default: no low sun. */
  readonly golden?: () => number;
  /**
   * How far the exposure follows what is in view, 0 (not at all) to 1 (every view comes out a middle grey).
   * Default 0.6: enough to open up a shaded street and close down into the sun.
   */
  readonly meter?: number;
  /** The most the exposure may open, as a factor: asked for each frame, so night need not come out as day. Default 1.7. */
  readonly open?: () => number;
  /** The grey the meter aims the picture at: asked for each frame, so dusk can be left darker than noon. Default 0.18, a grey card. */
  readonly key?: () => number;
  /** How far the picture is seen as an eye in the dark sees, without colour and a little blue, 0 to 1: asked for each frame. Default 0. */
  readonly night?: () => number;
  /** A fixed exposure, as a factor on the scene's light, in place of the meter: asked for each frame. Default: the meter. */
  readonly exposure?: () => number | undefined;
  /**
   * How far the picture is balanced for a high sun, 0 to 1: asked for each frame. At 1 what the noon sun lights is
   * white and the sky is bluer than it measures, as on daylight film; at 0 colours are as they measure, which is
   * what leaves a sunset its warmth. Default 0.
   */
  readonly daylight?: () => number;
  /**
   * Told the exposure each picture was drawn with, as a factor on its light (see `filmExposure`). The meter is read
   * back from the graphics card for it, which waits for the card: it is for measuring a film, not for a player.
   */
  readonly exposed?: (exposure: number) => void;
}

/** How many readings the film look's meter takes across the picture, and as many down it. */
export const FILM_METER = 8;

/**
 * The exposure the film look gives a picture, as a factor on its light, from its meter's readings: the mean of the
 * log of the light in each of `FILM_METER` by `FILM_METER` parts of the picture, a row at a time. It is what the
 * grade works out for itself as it draws, for a reader that wants the number: `meter` is how far the exposure
 * follows what is in view, `open` the most it may open and `key` the grey it aims at.
 * (Weighted to the middle of the picture; no lower than 0.45; and never closed further than leaves the brightest
 * part of the picture white.)
 */
export function filmExposure(readings: ArrayLike<number>, meter = 0.6, open = 1.7, key = 0.18): number {
  let seen = 0, weight = 0, most = -20;
  for (let y = 0; y < FILM_METER; y++) for (let x = 0; x < FILM_METER; x++) {
    const far = Math.hypot((x + 0.5) / FILM_METER - 0.5, (y + 0.5) / FILM_METER - 0.5), t = Math.min(1, Math.max(0, (far - 0.2) / 0.5));
    const part = 1 - 0.6 * t * t * (3 - 2 * t), reading = readings[y * FILM_METER + x];
    most = Math.max(most, reading);
    seen += reading * part;
    weight += part;
  }
  return Math.max(Math.min(open, Math.max(0.45, (key / Math.exp(seen / weight)) ** meter)), Math.min(1, 0.6 / Math.exp(most)));
}

/**
 * How finely the film look's meter reads a picture before it sums it: this many readings across and as many down,
 * each of sixteen places in its own small part. A meter that reads a thousand places of a picture reads a lamp
 * when one of them falls on it and not in the picture after, and the exposure of a film flutters by a few parts
 * in a hundred from one picture to the next. Read this finely there is no part of a picture it passes over.
 */
export const FILM_METER_FINE = 256;

/** The light meter's first reading: the mean of the log of the light over each small part of the picture. */
const filmMeterFine = /* glsl */ `
uniform sampler2D tColor;
varying vec2 vUv;
void main() {
  float sum = 0.0;
  for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) {
    vec3 c = texture2D(tColor, vUv + (vec2(float(x), float(y)) - 1.5) / ${(FILM_METER_FINE * 4).toFixed(1)}).rgb;
    sum += log(max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-4));
  }
  gl_FragColor = vec4(sum / 16.0, 0.0, 0.0, 1.0);
}`;

/** The light meter: each of its few pixels is the mean of those readings over its part of the picture. */
const filmMeter = /* glsl */ `
uniform sampler2D tColor;
varying vec2 vUv;
void main() {
  float sum = 0.0;
  for (int y = 0; y < ${FILM_METER_FINE / FILM_METER}; y++) for (int x = 0; x < ${FILM_METER_FINE / FILM_METER}; x++)
    sum += texture2D(tColor, vUv + (vec2(float(x), float(y)) - ${(FILM_METER_FINE / FILM_METER / 2 - 0.5).toFixed(1)}) / ${FILM_METER_FINE.toFixed(1)}).r;
  gl_FragColor = vec4(sum / ${((FILM_METER_FINE / FILM_METER) ** 2).toFixed(1)}, 0.0, 0.0, 1.0);
}`;

const filmLook = /* glsl */ `
uniform sampler2D tColor;
uniform vec2 texel;
uniform vec4 look;
uniform float sharpen;
uniform float golden;
uniform vec3 dark;
uniform sampler2D tMeter;
uniform vec3 meter;
uniform float shoulder;
varying vec2 vUv;
const vec3 LUMA = vec3(0.2126, 0.7152, 0.0722);
void main() {
  vec4 base = texture2D(tColor, vUv);
  vec3 c = base.rgb;
  // The exposure: the meter read the picture's light, weighted to its middle as a camera's is. It is moved part
  // of the way toward making that a middle grey.
  float seen = 0.0, weight = 0.0, most = -20.0;
  for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) {
    vec2 at = (vec2(float(x), float(y)) + 0.5) / 8.0;
    float w = 1.0 - 0.6 * smoothstep(0.2, 0.7, length(at - 0.5));
    most = max(most, texture2D(tMeter, at).r);
    seen += texture2D(tMeter, at).r * w;
    weight += w;
  }
  // Sharpen: each pixel is pushed away from the mean of its four neighbours, by no more than a share of itself, so
  // a lamp against the night does not ring.
  vec3 around = (texture2D(tColor, vUv + vec2(texel.x, 0.0)).rgb + texture2D(tColor, vUv - vec2(texel.x, 0.0)).rgb
    + texture2D(tColor, vUv + vec2(0.0, texel.y)).rgb + texture2D(tColor, vUv - vec2(0.0, texel.y)).rgb) * 0.25;
  c = max(c + clamp(c - around, -0.5 * c, 0.5 * c) * sharpen, 0.0);
  // (It closes down on a picture with something too bright in it, and not on one that is only white: a view
  // filled with fog in the sun, or snow, has nothing in it brighter than white paper, and closed down to a middle
  // grey it is a grey fog under a black sky. So it is never closed further than leaves the brightest part white.)
  float metered = clamp(pow(meter.z / exp(seen / weight), meter.x), 0.45, meter.y);
  c *= dark.y > 0.0 ? dark.y : max(metered, min(1.0, 0.6 / exp(most)));
  // Daylight: the sun high in the sky is a little yellow, having lost some of its blue to the air on the way
  // down, and a camera is set for it: what that sun lights squarely comes out white, and the sky, which has
  // the blue the sun lost, comes out bluer than it measures. (These are what make white of a noon sun.)
  c *= mix(vec3(1.0), vec3(0.955, 1.005, 1.09), dark.z);
  // Night: an eye in the dark sees by its rods, which have no colour and answer best to blue-green light. What they
  // see of the picture takes the place of part of it, a little blue: a moonlit night is silver. Only what is dim
  // is seen so: a lamp, a lit window and the moon itself are bright enough to keep their colour.
  c = mix(c, max(dot(c, vec3(-0.06, 0.544, 0.36)), 0.0) * vec3(0.8, 1.0, 1.42), dark.x * (1.0 - smoothstep(0.08, 0.5, dot(c, LUMA))));
  // Contrast about middle grey, in light: what is darker than a grey card goes darker, what is brighter, brighter.
  float l = max(dot(c, LUMA), 1e-5), spread = 0.18 * pow(l / 0.18, look.x);
  c *= spread / l;
  l = spread;
  // Dull colours gain more than vivid ones, so nothing turns to paint.
  float peak = max(c.r, max(c.g, c.b)), vivid = peak > 0.0 ? (peak - min(c.r, min(c.g, c.b))) / peak : 0.0;
  c = max(mix(vec3(l), c, 1.0 + look.y * (1.0 - vivid)), 0.0);
  // The brightest light is rolled off, as film does it, and not cut off: up to three fifths of white a colour is
  // left as it is, and past that it nears white and never gets there. Done to each of red, green and blue by itself
  // that bleaches whatever is bright (a red sky goes yellow and then white); done to the brightest of the three and
  // the others kept in step, the colour is kept and nothing ever burns out. Half of each keeps a sunset red and
  // still lets the sun burn.
  peak = max(c.r, max(c.g, c.b));
  if (peak > 0.6) {
    vec3 each = mix(c, 0.6 + 0.4 * (1.0 - exp(-(c - 0.6) / 0.4)), step(0.6, c));
    c = mix(c, mix(each, c / peak * (0.6 + 0.4 * (1.0 - exp(-(peak - 0.6) / 0.4))), 0.5), shoulder);
    l = max(dot(c, LUMA), 1e-5);
  }
  // Low sun: warm where it is bright, cool where it is not.
  float bright = smoothstep(0.18, 1.2, l), dark = 1.0 - smoothstep(0.0, 0.14, l), low = golden * look.z;
  c *= mix(vec3(1.0), vec3(1.08, 1.0, 0.88), bright * low) * mix(vec3(1.0), vec3(0.92, 1.0, 1.12), dark * low);
  // The corners fall away, as through a lens.
  vec2 q = vUv - 0.5;
  c *= 1.0 - dot(q, q) * look.w;
  gl_FragColor = vec4(c, base.a);
}`;

/**
 * What a camera and a colourist do to a picture, done to the scene's light before the display transform: a little
 * more contrast, dull colours deepened, light warmed and shadow cooled when the sun is low, the corners darkened,
 * edges sharpened. A scene asks for it with `view look film`.
 */
export function createFilmLookPlugin(options: FilmLookPluginOptions = {}): Constructive3DRenderPlugin {
  const { contrast = 1.3, vibrance = 0.3, tone = 1, vignette = 0.35, sharpen = 0.3, shoulder = 1, golden, meter = 0.6, open, key, night, exposure, daylight, exposed } = options;
  check('Film look contrast', contrast, 0.5, 2);
  check('Film look vibrance', vibrance, 0, 1);
  check('Film look tone', tone, 0, 1);
  check('Film look vignette', vignette, 0, 1);
  check('Film look sharpen', sharpen, 0, 1);
  check('Film look shoulder', shoulder, 0, 1);
  check('Film look meter', meter, 0, 1);
  const quad = new Fullscreen();
  const reading = quad.material(filmMeterFine, { tColor: { value: null } }), metering = quad.material(filmMeter, { tColor: { value: null } });
  let fine: WebGLRenderTarget | undefined, read: WebGLRenderTarget | undefined;
  const material = quad.material(filmLook, {
    tColor: { value: null }, texel: { value: new Vector2() }, look: { value: new Vector4(contrast, vibrance, tone, vignette) },
    sharpen: { value: sharpen }, shoulder: { value: shoulder }, golden: { value: 0 }, dark: { value: new Vector3() }, tMeter: { value: null }, meter: { value: new Vector3(meter, 1.7, 0.18) },
  });
  return {
    name: 'constructive-3d-film-look',
    needsHdr: true,
    passes: [{
      name: 'constructive-3d-film-look',
      stage: 'hdr',
      writesHdr: true,
      render({ renderer, hdrIn, hdrOut }) {
        read ??= new WebGLRenderTarget(FILM_METER, FILM_METER, { type: hdrIn.texture.type, depthBuffer: false });
        // (Read finely first, so that no part of the picture is passed over, and then summed.)
        fine ??= new WebGLRenderTarget(FILM_METER_FINE, FILM_METER_FINE, { type: hdrIn.texture.type, depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter });
        reading.uniforms.tColor.value = hdrIn.texture;
        quad.render(renderer, reading, fine);
        metering.uniforms.tColor.value = fine.texture;
        quad.render(renderer, metering, read);
        material.uniforms.tMeter.value = read.texture;
        material.uniforms.meter.value.y = Math.max(1, open?.() ?? 1.7);
        material.uniforms.meter.value.z = Math.min(1, Math.max(0.01, key?.() ?? 0.18));
        material.uniforms.tColor.value = hdrIn.texture;
        material.uniforms.texel.value.set(1 / hdrIn.width, 1 / hdrIn.height);
        material.uniforms.golden.value = Math.min(1, Math.max(0, golden?.() ?? 0));
        material.uniforms.dark.value.set(Math.min(1, Math.max(0, night?.() ?? 0)), Math.max(0, exposure?.() ?? 0), Math.min(1, Math.max(0, daylight?.() ?? 0)));
        quad.render(renderer, material, hdrOut);
        if (!exposed) return;
        // What it was drawn with: the exposure that was fixed, or the meter's readings by the grade's own sum.
        const fixed = material.uniforms.dark.value.y as number, { type } = read.texture;
        if (fixed > 0) { exposed(fixed); return; }
        if (type !== HalfFloatType && type !== FloatType) return;
        const raw = type === HalfFloatType ? new Uint16Array(FILM_METER * FILM_METER * 4) : new Float32Array(FILM_METER * FILM_METER * 4);
        renderer.readRenderTargetPixels(read, 0, 0, FILM_METER, FILM_METER, raw);
        const readings = Array.from({ length: FILM_METER * FILM_METER }, (_, part) => type === HalfFloatType ? DataUtils.fromHalfFloat(raw[part * 4]) : raw[part * 4]);
        exposed(filmExposure(readings, meter, material.uniforms.meter.value.y as number, material.uniforms.meter.value.z as number));
      },
    }],
    dispose() {
      fine?.dispose();
      read?.dispose();
      reading.dispose();
      metering.dispose();
      material.dispose();
      quad.dispose();
    },
  };
}

// Exposure

const exposureFragment = /* glsl */ `
uniform sampler2D tColor;
uniform float exposure;
varying vec2 vUv;
void main() {
  vec4 base = texture2D(tColor, vUv);
  gl_FragColor = vec4(base.rgb * exposure, base.a);
}`;

/** A fixed exposure, as a factor on the scene's light before the display transform. A scene asks for it with `view exposure`. */
export function createExposurePlugin(exposure: number | (() => number)): Constructive3DRenderPlugin {
  const factor = typeof exposure === 'function' ? exposure : () => exposure;
  if (typeof exposure === 'number') check('Exposure', exposure, 0, 4096);
  const quad = new Fullscreen();
  const material = quad.material(exposureFragment, { tColor: { value: null }, exposure: { value: 1 } });
  return {
    name: 'constructive-3d-exposure',
    needsHdr: true,
    passes: [{
      name: 'constructive-3d-exposure',
      stage: 'hdr',
      writesHdr: true,
      render({ renderer, hdrIn, hdrOut }) {
        material.uniforms.tColor.value = hdrIn.texture;
        material.uniforms.exposure.value = Math.max(0, factor());
        quad.render(renderer, material, hdrOut);
      },
    }],
    dispose() {
      material.dispose();
      quad.dispose();
    },
  };
}

// Grade

const gradeFragment = /* glsl */ `
uniform sampler2D tColor;
uniform vec3 balance;
uniform vec3 look;
varying vec2 vUv;
void main() {
  vec4 base = texture2D(tColor, vUv);
  vec3 c = base.rgb * balance;
  float l = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-5), spread = 0.18 * pow(l / 0.18, look.x);
  c = max(mix(vec3(spread), c * spread / l, look.y), 0.0);
  vec2 q = vUv - 0.5;
  c *= 1.0 - dot(q, q) * look.z;
  gl_FragColor = vec4(c, base.a);
}`;

/** A colour grade of the scene's exposed light, before the display transform: core's `gradeColor`. */
export function createGradePlugin(grade: ColorGrade): Constructive3DRenderPlugin {
  for (const [key, [least, most]] of Object.entries(GRADE_RANGES)) check('Grade ' + key, grade[key as keyof ColorGrade], least, most);
  const quad = new Fullscreen();
  const material = quad.material(gradeFragment, {
    tColor: { value: null }, balance: { value: new Vector3(...whiteBalance(grade)) }, look: { value: new Vector3(grade.contrast, grade.saturation, grade.vignette) },
  });
  return {
    name: 'constructive-3d-grade',
    needsHdr: true,
    passes: [{
      name: 'constructive-3d-grade',
      stage: 'hdr',
      writesHdr: true,
      render({ renderer, hdrIn, hdrOut }) {
        material.uniforms.tColor.value = hdrIn.texture;
        quad.render(renderer, material, hdrOut);
      },
    }],
    dispose() {
      material.dispose();
      quad.dispose();
    },
  };
}

// Bloom

export interface BloomPluginOptions {
  /** Scene-linear luminance above which pixels glow. Default 1. */
  readonly threshold?: number;
  /** Softness of the threshold, 0 (hard) to 1. Default 0.5. */
  readonly knee?: number;
  /** Glow strength added back to the image. Default 0.6. */
  readonly intensity?: number;
  /** Glow spread, 0 to 1: how much each wider blur level contributes. Default 0.65. */
  readonly radius?: number;
  /** Number of half-resolution blur levels, 1 to 8. Default 5. */
  readonly levels?: number;
}

const bloomDown = /* glsl */ `
uniform sampler2D tColor;
uniform vec2 texel;
uniform vec3 curve;
uniform bool prefilter;
varying vec2 vUv;
vec3 bright(vec3 c) {
  // Guard against NaN/Inf fireflies before they spread through the blur chain: no more than 64 of any glows,
  // though the threshold is held against all of it.
  c = min(max(c, 0.0), 65504.0);
  if (!prefilter) return min(c, 64.0);
  float luma = max(c.r, max(c.g, c.b));
  float soft = clamp(luma - curve.x + curve.y, 0.0, 2.0 * curve.y);
  soft = soft * soft / (4.0 * curve.y + 1e-5);
  return min(c * max(soft, luma - curve.x) / max(luma, 1e-5), 64.0);
}
void main() {
  vec4 o = texel.xyxy * vec4(-1.0, -1.0, 1.0, 1.0);
  vec3 sum = bright(texture2D(tColor, vUv + o.xy).rgb) + bright(texture2D(tColor, vUv + o.zy).rgb)
    + bright(texture2D(tColor, vUv + o.xw).rgb) + bright(texture2D(tColor, vUv + o.zw).rgb);
  gl_FragColor = vec4(sum * 0.25, 1.0);
}`;

const bloomUp = /* glsl */ `
uniform sampler2D tColor;
uniform sampler2D tBase;
uniform vec2 texel;
uniform float weight;
uniform float baseWeight;
varying vec2 vUv;
void main() {
  vec4 o = texel.xyxy * vec4(1.0, 1.0, -1.0, 0.0);
  vec3 blur = texture2D(tColor, vUv).rgb * 4.0;
  blur += (texture2D(tColor, vUv - o.xw).rgb + texture2D(tColor, vUv + o.xw).rgb
    + texture2D(tColor, vUv - o.wy).rgb + texture2D(tColor, vUv + o.wy).rgb) * 2.0;
  blur += texture2D(tColor, vUv - o.xy).rgb + texture2D(tColor, vUv + o.xy).rgb
    + texture2D(tColor, vUv - o.zy).rgb + texture2D(tColor, vUv + o.zy).rgb;
  vec4 base = texture2D(tBase, vUv);
  gl_FragColor = vec4(base.rgb * baseWeight + blur * (weight / 16.0), base.a);
}`;

/** HDR bloom: bright pixels are thresholded, blurred down a mip chain and added back before tone mapping. */
export function createBloomPlugin(options: BloomPluginOptions = {}): Constructive3DRenderPlugin {
  const { threshold = 1, knee = 0.5, intensity = 0.6, radius = 0.65, levels = 5 } = options;
  check('Bloom threshold', threshold, 0);
  check('Bloom knee', knee, 0, 1);
  check('Bloom intensity', intensity, 0);
  check('Bloom radius', radius, 0, 1);
  if (!Number.isInteger(levels) || levels < 1 || levels > 8) throw new RangeError('Bloom levels must be an integer from 1 to 8');
  const quad = new Fullscreen();
  const down = quad.material(bloomDown, {
    tColor: { value: null }, texel: { value: new Vector2() }, curve: { value: new Vector3(threshold, threshold * knee, 0) },
    prefilter: { value: false },
  });
  const up = quad.material(bloomUp, {
    tColor: { value: null }, tBase: { value: null }, texel: { value: new Vector2() }, weight: { value: 1 }, baseWeight: { value: 1 },
  });
  let mips: WebGLRenderTarget[] = [];
  let blends: WebGLRenderTarget[] = [];
  let type: TextureDataType | undefined;

  const releaseTargets = () => {
    for (const target of [...mips, ...blends]) target.dispose();
    mips = [];
    blends = [];
  };

  const ensureTargets = ({ width, height, hdrIn }: RenderPassContext) => {
    const first = mips[0];
    const w = Math.max(1, width >> 1), h = Math.max(1, height >> 1);
    if (first && first.width === w && first.height === h && type === hdrIn.texture.type) return;
    releaseTargets();
    type = hdrIn.texture.type;
    for (let level = 0; level < levels; level++) {
      const size = [Math.max(1, width >> (level + 1)), Math.max(1, height >> (level + 1))] as const;
      mips.push(new WebGLRenderTarget(...size, { type, depthBuffer: false }));
      if (level < levels - 1) blends.push(new WebGLRenderTarget(...size, { type, depthBuffer: false }));
      if (size[0] === 1 && size[1] === 1) break;
    }
  };

  return {
    name: 'constructive-3d-bloom',
    needsHdr: true,
    passes: [{
      name: 'constructive-3d-bloom',
      stage: 'hdr',
      writesHdr: true,
      render(context) {
        const { renderer, hdrIn, hdrOut } = context;
        ensureTargets(context);
        let source: WebGLRenderTarget = hdrIn;
        mips.forEach((mip, level) => {
          down.uniforms.tColor.value = source.texture;
          down.uniforms.texel.value.set(0.5 / mip.width, 0.5 / mip.height);
          down.uniforms.prefilter.value = level === 0;
          quad.render(renderer, down, mip);
          source = mip;
        });
        // Walk back up, adding each wider blur onto the next sharper level.
        for (let level = mips.length - 2; level >= 0; level--) {
          up.uniforms.tColor.value = source.texture;
          up.uniforms.tBase.value = mips[level].texture;
          up.uniforms.texel.value.set(1 / source.width, 1 / source.height);
          up.uniforms.weight.value = radius;
          up.uniforms.baseWeight.value = 1;
          quad.render(renderer, up, blends[level]);
          source = blends[level];
        }
        up.uniforms.tColor.value = source.texture;
        up.uniforms.tBase.value = hdrIn.texture;
        up.uniforms.texel.value.set(1 / source.width, 1 / source.height);
        up.uniforms.weight.value = intensity;
        up.uniforms.baseWeight.value = 1;
        quad.render(renderer, up, hdrOut);
      },
    }],
    resize: releaseTargets,
    dispose() {
      releaseTargets();
      down.dispose();
      up.dispose();
      quad.dispose();
    },
  };
}
