import {
  type Camera, Color, CustomBlending, type DirectionalLight, DstColorFactor, LinearFilter, LinearMipmapLinearFilter, type Material, MaxEquation, Mesh, OneFactor, OrthographicCamera,
  PlaneGeometry, Scene, ShaderChunk, ShaderMaterial, type Texture, Vector2, Vector3, Vector4, type WebGLRenderer, WebGLRenderTarget, ZeroFactor,
} from 'three';

import { skyCloudFunctions } from './geometry.js';
import { lightsWrittenOut } from './material-shader.js';

/** How many pixels the map of shade is across, and how many places along a ray through a layer are looked at. */
const SIZE = 1024, STEPS = 20;
/** Where a lit material's shader counts the sun: its shade from the clouds is put in after this. */
const SUN_COUNTED = 'getDirectionalLightInfo( directionalLight, directLight );';

const shadeVertex = /* glsl */`
varying vec2 vShade;
varying vec2 vUv;
varying vec3 vDirection;
varying vec3 vEye;
void main() {
  vShade = position.xy;
  vUv = uv;
  vDirection = vec3(0.0, 1.0, 0.0);
  vEye = vec3(0.0);
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * How much of a beam of light gets down through one layer of cloud to each place on the ground: the beam is followed
 * up from the ground toward the light, through the layer, and what cloud it meets on the way is added up. It is the
 * cloud the sky's own shader draws, so a shadow lies under the cloud that casts it, further off the lower the light.
 */
export const cloudShadeFragment = skyCloudFunctions + /* glsl */`
uniform vec4 lay;
uniform vec4 shadeRegion;
uniform vec3 shadeSun;
uniform float shadeGrain;
varying vec2 vShade;
void main() {
  // The place on the ground, in the layer's own space, and the way to the light for each metre climbed.
  // (The map is read by where a place is, east and south of the region's middle: it is written the same way round.)
  vec3 ground = vec3(shadeRegion.x + vShade.x * shadeRegion.z, shadeRegion.w, shadeRegion.y + vShade.y * shadeRegion.z);
  vec3 climb = shadeSun / max(shadeSun.y, 0.03);
  vec3 enters = ground + climb * (lay.z - ground.y);
  vec2 from = lay.xy + enters.xz * perMetre;
  float pixels = float(textureSize(map, 0).x), lod = max(0.0, log2(shadeGrain * abs(perMetre.x) * pixels));
  float tau = 0.0;
  cloudGrain = shadeGrain;
  if (volume.x > 0.0) {
    float depth = volume.x;
    for (int i = 0; i < ${STEPS}; i++) {
      float t = (float(i) + 0.5) / ${STEPS}.0;
      tau += cloudAt(from + climb.xz * t * depth * perMetre, t, 0.0, lod);
    }
    tau *= volume.z * depth * length(climb) / ${STEPS}.0;
  } else {
    vec2 across = vec2(shadeGrain * perMetre.x, 0.0), along = vec2(0.0, shadeGrain * perMetre.y);
    float amount = cloudSheetOf(map, from, across, along).a;
    // (A sheet of falling ice is where its ice has fallen to, which its image does not say: the image of where it
    // forms is spread over the length of a trail.)
    if (trail.z > 0.0) amount = 0.5 * (cloudSheetOf(ice, from - trail.xy * 0.25, across + abs(trail.xy) * 0.5, along).a + cloudSheetOf(ice, from - trail.xy * 0.7, across + abs(trail.xy) * 0.6, along).a);
    tau = amount * 5.0 * stops * 0.9 * length(climb);
  }
  gl_FragColor = vec4(vec3(exp(-tau)), 1.0);
}
`;

/**
 * How much cloud there is at each place on a cut through a layer: upright, along a line on the ground and from one
 * level up to another, or level, a square of sky at one height. White is cloud at its thickest and black is none.
 */
const cutFragment = skyCloudFunctions + /* glsl */`
uniform vec4 lay;
uniform vec4 cutFrom;
uniform vec4 cutTo;
uniform float shadeGrain;
varying vec2 vShade;
void main() {
  vec2 across = vShade * 0.5 + 0.5;
  // Upright: from one place on the ground to another, and from a level up to a level. Level: a square, north at the top.
  vec3 place = cutTo.w > 0.5 ? vec3(mix(cutFrom.x, cutTo.x, across.x), cutFrom.z, mix(cutTo.y, cutFrom.y, across.y))
    : vec3(mix(cutFrom.x, cutTo.x, across.x), mix(cutFrom.z, cutFrom.w, across.y), mix(cutFrom.y, cutTo.y, across.x));
  cloudGrain = shadeGrain;
  float amount = volume.x > 0.0 ? cloudAt(lay.xy + place.xz * perMetre, (place.y - lay.z) / volume.x, 1.0, 0.0) : 0.0;
  gl_FragColor = vec4(vec3(amount), 1.0);
}
`;

/** A cut through the clouds: four numbers for a level one (its height, its middle x and z, how far it reaches each way), six for an upright one (from x, z to x, z, and from a level up to a level). */
export type CloudCut = readonly [level: number, x: number, z: number, half: number] | readonly [x1: number, z1: number, x2: number, z2: number, low: number, high: number];

const cutMaterials = new WeakMap<Material, ShaderMaterial>();

/**
 * Draws a cut through the scene's layers of cloud in place of its picture: how much cloud the sky's shader finds at
 * each place on it. It is for looking at what a kind of cloud is inside, and is no part of a scene.
 */
export function drawCloudCut(renderer: WebGLRenderer, scene: Scene, camera: Camera, cut: CloudCut): void {
  const upright = cut.length === 6, size = renderer.getDrawingBufferSize(new Vector2());
  const from = { value: new Vector4() }, to = { value: new Vector4() };
  const grain = { value: (upright ? Math.hypot(cut[2] - cut[0], cut[3] - cut[1]) : 2 * cut[3]) / Math.max(1, size.x) };
  const quad = new Mesh(new PlaneGeometry(2, 2)), stage = new Scene(), eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  quad.frustumCulled = false;
  stage.add(quad);
  const { autoClear } = renderer, colour = renderer.getClearColor(new Color()), alpha = renderer.getClearAlpha();
  try {
    renderer.setRenderTarget(null);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, true);
    renderer.autoClear = false;
    scene.traverseVisible(object => {
      const mesh = object as Mesh, sky = mesh.material as ShaderMaterial | undefined;
      if (!object.userData.constructive3dLayer || !sky?.userData.constructive3dSky) return;
      mesh.onBeforeRender(renderer, scene, camera, mesh.geometry, sky, null as never);
      const lifted = mesh.matrixWorld.elements;
      if (upright) {
        from.value.set(cut[0] - lifted[12], cut[1] - lifted[14], cut[4] - lifted[13], cut[5] - lifted[13]);
        to.value.set(cut[2] - lifted[12], cut[3] - lifted[14], 0, 0);
      } else {
        from.value.set(cut[1] - cut[3] - lifted[12], cut[2] - cut[3] - lifted[14], cut[0] - lifted[13], 0);
        to.value.set(cut[1] + cut[3] - lifted[12], cut[2] + cut[3] - lifted[14], 0, 1);
      }
      let made = cutMaterials.get(sky);
      if (!made) {
        made = new ShaderMaterial({
          vertexShader: shadeVertex, fragmentShader: cutFragment, depthTest: false, depthWrite: false, fog: false, toneMapped: false,
          blending: CustomBlending, blendEquation: MaxEquation, blendSrc: OneFactor, blendDst: OneFactor,
          uniforms: { ...sky.uniforms, cutFrom: from, cutTo: to, shadeGrain: grain },
        });
        cutMaterials.set(sky, made);
      }
      made.uniforms.cutFrom = from;
      made.uniforms.cutTo = to;
      made.uniforms.shadeGrain = grain;
      quad.material = made;
      renderer.render(stage, eye);
    });
  } finally {
    renderer.autoClear = autoClear;
    renderer.setClearColor(colour, alpha);
    quad.geometry.dispose();
  }
}

interface Layer { readonly base: number; readonly top: number }

/**
 * The shade clouds cast on the ground. A map is kept of how much of the sun's beam (or the moon's) reaches each
 * place on the ground round the eye, through every layer of cloud in the scene, and every lit material dims that
 * light by it. What a cloud scatters down is not lost: it is in the light of the sky the scene is lit by.
 */
export class Constructive3DCloudShade {
  private readonly target = new WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, generateMipmaps: true, minFilter: LinearMipmapLinearFilter, magFilter: LinearFilter });
  private readonly map = { value: null as Texture | null };
  /** The middle of the ground the map covers (x, z), how far it reaches each way, and 1 while there is any shade. */
  private readonly region = { value: new Vector4(0, 0, 1, 0) };
  /** The way to the light the map was made for, and the level above which nothing is under a cloud. */
  private readonly toward = { value: new Vector4(0, 1, 0, 0) };
  private readonly passRegion = { value: new Vector4() };
  private readonly passSun = { value: new Vector3(0, 1, 0) };
  private readonly passGrain = { value: 1 };
  private readonly quad = new Mesh(new PlaneGeometry(2, 2));
  private readonly stage = new Scene();
  private readonly eye = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly materials = new WeakMap<Material, ShaderMaterial>();
  private key = '';

  constructor() {
    this.quad.frustumCulled = false;
    this.stage.add(this.quad);
    this.target.texture.name = 'constructive3d-cloud-shade';
  }

  /** Makes the map again if the clouds, the light or the eye's place have changed. Called before each picture. */
  update(renderer: WebGLRenderer, scene: Scene, camera: Camera, sun?: DirectionalLight): void {
    const layers: Mesh[] = [];
    if (sun?.visible && sun.intensity > 0) scene.traverseVisible(object => {
      if (object.userData.constructive3dLayer && ((object as Mesh).material as Material | undefined)?.userData.constructive3dSky) layers.push(object as Mesh);
    });
    const light = sun ? new Vector3().subVectors(sun.position, sun.target.position).normalize() : new Vector3(0, 1, 0);
    if (!layers.length || light.y <= 0) {
      this.region.value.w = 0;
      this.key = '';
      return;
    }
    // The ground round the eye and before it: further each way the higher the eye is.
    const at = new Vector3().setFromMatrixPosition(camera.matrixWorld), ahead = new Vector3(0, 0, -1).transformDirection(camera.matrixWorld);
    ahead.y = 0;
    const half = Math.min(48000, 9000 + Math.max(0, at.y) * 4), texel = 2 * half / SIZE, cell = texel * 16;
    const centreX = Math.round((at.x + ahead.x * half * 0.4) / cell) * cell, centreZ = Math.round((at.z + ahead.z * half * 0.4) / cell) * cell;
    let lowest = Infinity;
    const parts: unknown[] = [centreX, centreZ, half, light.x.toFixed(4), light.y.toFixed(4), light.z.toFixed(4)];
    for (const mesh of layers) {
      mesh.onBeforeRender(renderer, scene, camera, mesh.geometry, mesh.material as Material, null as never);
      const uniforms = (mesh.material as ShaderMaterial).uniforms, lifted = mesh.matrixWorld.elements;
      lowest = Math.min(lowest, (mesh.userData.constructive3dLayer as Layer).base + lifted[13]);
      parts.push(uniforms.map.value?.uuid, uniforms.ice.value?.uuid, uniforms.soft.value?.uuid, ...uniforms.lay.value.toArray(), ...uniforms.volume.value.toArray(),
        ...uniforms.perMetre.value.toArray(), ...uniforms.trail.value.toArray(), uniforms.stops.value, uniforms.fuzz.value, lifted[12], lifted[13], lifted[14]);
    }
    this.region.value.set(centreX, centreZ, half, 1);
    this.toward.value.set(light.x, light.y, light.z, lowest);
    this.map.value = this.target.texture;
    const key = parts.join(' ');
    if (key === this.key) return;
    this.key = key;

    const target = renderer.getRenderTarget(), face = renderer.getActiveCubeFace(), level = renderer.getActiveMipmapLevel();
    const { autoClear } = renderer, { autoUpdate, needsUpdate } = renderer.shadowMap, xr = renderer.xr.enabled;
    const colour = renderer.getClearColor(new Color()), alpha = renderer.getClearAlpha();
    try {
      renderer.xr.enabled = false;
      renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
      renderer.setRenderTarget(this.target);
      renderer.setClearColor(0xffffff, 1);
      renderer.clear(true, false, false);
      renderer.autoClear = false;
      this.passSun.value.copy(light);
      this.passGrain.value = texel;
      for (const mesh of layers) {
        // (One material is shared by every mesh of an image: what it holds is this mesh's only until the next is asked.)
        mesh.onBeforeRender(renderer, scene, camera, mesh.geometry, mesh.material as Material, null as never);
        const lifted = mesh.matrixWorld.elements;
        this.passRegion.value.set(centreX - lifted[12], centreZ - lifted[14], half, -lifted[13]);
        this.quad.material = this.pass(mesh.material as ShaderMaterial);
        renderer.render(this.stage, this.eye);
      }
    } finally {
      renderer.autoClear = autoClear;
      renderer.setClearColor(colour, alpha);
      renderer.shadowMap.autoUpdate = autoUpdate;
      renderer.shadowMap.needsUpdate = needsUpdate;
      renderer.xr.enabled = xr;
      renderer.setRenderTarget(target, face, level);
    }
  }

  private pass(sky: ShaderMaterial): ShaderMaterial {
    let made = this.materials.get(sky);
    if (!made) {
      made = new ShaderMaterial({
        vertexShader: shadeVertex, fragmentShader: cloudShadeFragment, depthTest: false, depthWrite: false, fog: false,
        blending: CustomBlending, blendSrc: DstColorFactor, blendDst: ZeroFactor,
        uniforms: { ...sky.uniforms, shadeRegion: this.passRegion, shadeSun: this.passSun, shadeGrain: this.passGrain },
      });
      this.materials.set(sky, made);
      sky.addEventListener('dispose', () => { made!.dispose(); this.materials.delete(sky); });
    }
    return made;
  }

  /** Has a material's light from the sun dimmed by the clouds between it and the sun. */
  use<T extends Material>(material: T): T {
    const compile = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer);
      if (!lightsWrittenOut(shader.fragmentShader).includes(SUN_COUNTED) || shader.fragmentShader.includes('constructive3dCloudShade( directionalLight.direction )')) return;
      shader.uniforms.constructive3dShadeMap = this.map;
      shader.uniforms.constructive3dShadeRegion = this.region;
      shader.uniforms.constructive3dShadeToward = this.toward;
      shader.vertexShader = shader.vertexShader
        .replace('#include <fog_pars_vertex>', `#include <fog_pars_vertex>
          varying vec3 constructive3dShadeAt;`)
        .replace('#include <fog_vertex>', `#include <fog_vertex>
          {
            vec4 constructive3dShadePlace = vec4(transformed, 1.0);
            #ifdef USE_BATCHING
              constructive3dShadePlace = batchingMatrix * constructive3dShadePlace;
            #endif
            #ifdef USE_INSTANCING
              constructive3dShadePlace = instanceMatrix * constructive3dShadePlace;
            #endif
            constructive3dShadeAt = (modelMatrix * constructive3dShadePlace).xyz;
          }`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>
          varying vec3 constructive3dShadeAt;
          uniform sampler2D constructive3dShadeMap;
          uniform vec4 constructive3dShadeRegion;
          uniform vec4 constructive3dShadeToward;
          // How much of a light's beam reaches this place through the clouds: all of it for a light that is not the
          // one the map was made for, and for a place that is above the clouds.
          float constructive3dCloudShade(vec3 toLightSeen) {
            if (constructive3dShadeRegion.w <= 0.0) return 1.0;
            vec3 toLight = normalize((vec4(toLightSeen, 0.0) * viewMatrix).xyz);
            if (dot(toLight, constructive3dShadeToward.xyz) < 0.9995) return 1.0;
            vec3 place = constructive3dShadeAt;
            // The map is of the ground at level 0: a place above it is in the shade of where its beam comes down.
            vec2 foot = place.xz - toLight.xz / max(toLight.y, 0.03) * place.y;
            vec2 across = (foot - constructive3dShadeRegion.xy) / (2.0 * constructive3dShadeRegion.z);
            float reached = texture2D(constructive3dShadeMap, across + 0.5).r, onTheWhole = textureLod(constructive3dShadeMap, vec2(0.5), 16.0).r;
            // Past the map's edge, as much as gets down on the whole.
            reached = mix(reached, onTheWhole, smoothstep(0.42, 0.5, max(abs(across.x), abs(across.y))));
            return mix(reached, 1.0, smoothstep(-80.0, 120.0, place.y - constructive3dShadeToward.w));
          }`)
        .replace('#include <lights_fragment_begin>', ShaderChunk.lights_fragment_begin).replace(SUN_COUNTED,
          `${SUN_COUNTED}
		directLight.color *= constructive3dCloudShade( directionalLight.direction );`);
    };
    return material;
  }

  dispose(): void {
    this.target.dispose();
    this.quad.geometry.dispose();
    this.map.value = null;
    this.region.value.w = 0;
    this.key = '';
  }
}
