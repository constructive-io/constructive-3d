import type { CameraSnapshot, FrameSnapshot, GeometrySnapshot, LightSnapshot, MaterialSnapshot, ObjectSnapshot } from '@constructive-3d/core';
import {
  AgXToneMapping, AmbientLight, Box3, BufferGeometry, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, Line, LineBasicMaterial,
  type Material, type Matrix4, Mesh, MeshPhongMaterial, MeshPhysicalMaterial, NoToneMapping, Object3D, PerspectiveCamera, PointLight, Points, PointsMaterial,
  Scene, type ShaderMaterial, Sphere, SpotLight, type ToneMapping, Vector2, Vector3, type WebGLRenderer,
} from 'three';

import type { CloudSheet } from './atmosphere.js';
import { applyBeam, type BeamMesh, configureBeamLightShadow, createBeam } from './beam.js';
import { Constructive3DCloudShade } from './cloud-shade.js';
import { farLightMaterial, fogLightsOf, type LightDome, lightDomes } from './far-lights.js';
import { fogLights } from './fog-lights.js';
import { createGeometry, disposeProceduralGeometry, isLine, orderSky, skyMist, type SurfaceMaterial, updateProceduralGeometry } from './geometry.js';
import { Constructive3DHaze } from './haze.js';
import { type LampGlow, lampGlowUniforms, nearestLamps } from './lamp-glow.js';
import { eyeSky } from './eye.js';
import { Constructive3DLampPools, type PoolLamp, townLights } from './lamp-pools.js';
import { lampsSun, lensGlow } from './lens.js';
import { applyLight, applyLightShadow, AreaLight, type AuthoredLight, dippedGlow, dippedToward, isAuthoredLight, isDipped } from './lights.js';
import { setCameraLens } from './lens-effects.js';
import type { Constructive3DRenderPlugin,RenderPluginOverrides } from './plugins.js';
import { ProjectorPreviews } from './projector.js';
import { Constructive3DRain, rainWet } from './rain.js';
import { Constructive3DSolidDepth } from './solid-depth.js';
import { TextureCache, type TextureLoaderFunction } from './textures.js';
import { waterFrame } from './water-surface.js';
import { wetMirror, wetMirrorOff } from './wet-mirror.js';
import { darkAt, hourAt, lightsAt, windowFrame } from './window-glass.js';
import { Constructive3DWindowSpill } from './window-spill.js';
import { Constructive3DWorld,type EnvironmentLoader } from './world.js';

type Surface = Mesh<BufferGeometry, SurfaceMaterial> | Line<BufferGeometry, LineBasicMaterial>;
type RenderObject = Surface | AuthoredLight | Group | PerspectiveCamera | BeamMesh;
interface Entry {
  object: RenderObject;
  type: string;
  geometry?: GeometrySnapshot;
  ownedMaterial?: SurfaceMaterial | LineBasicMaterial;
  proceduralMaterial?: SurfaceMaterial;
  proceduralColor?: SurfaceMaterial;
  proceduralLine?: LineBasicMaterial;
  proceduralPoints?: PointsMaterial;
  proceduralFarLights?: ShaderMaterial;
  roofMaterials?: Map<string, SurfaceMaterial>;
}

function isPbrMaterial(sample?: MaterialSnapshot): boolean {
  return sample !== undefined && (
    sample.roughness !== undefined || sample.metalness !== undefined ||
    sample.transmission !== undefined || sample.ior !== undefined || sample.roughnessMap !== undefined ||
    sample.clearcoat !== undefined || sample.clearcoatRoughness !== undefined ||
    sample.sheen !== undefined || sample.sheenRoughness !== undefined || sample.anisotropy !== undefined ||
    sample.subsurface !== undefined || sample.bumpScale !== undefined || sample.bumpMap !== undefined ||
    sample.wetness !== undefined
  );
}

function renderType(snapshot: ObjectSnapshot): string {
  if (snapshot.camera) return 'camera';
  if (snapshot.beam) return 'beam';
  if (snapshot.lightInstances) return 'light-instances';
  if (snapshot.light) return snapshot.light.kind;
  if (snapshot.proceduralGeometry !== undefined) return 'procedural';
  if (!snapshot.geometry) return 'group';
  return isLine(snapshot.geometry.primitive) ? 'line' : 'mesh';
}

function surfaceMaterial(physical: boolean): SurfaceMaterial {
  return physical ? new MeshPhysicalMaterial({ side: DoubleSide }) : new MeshPhongMaterial({ side: DoubleSide });
}

function createObject(type: string, physical: boolean, geometry?: GeometrySnapshot): RenderObject {
  switch (type) {
  case 'camera': return new PerspectiveCamera();
  case 'beam': return createBeam();
  case 'point': return new PointLight();
  case 'spot': return new SpotLight();
  case 'directional': return new DirectionalLight();
  case 'ambient': return new AmbientLight();
  case 'hemisphere': return new HemisphereLight();
  case 'area': return new AreaLight();
  case 'line': return new Line(createGeometry(geometry), new LineBasicMaterial());
  case 'mesh': {
    const mesh = new Mesh(createGeometry(geometry), surfaceMaterial(physical));
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
  default: return new Group();
  }
}

function applyCamera(camera: PerspectiveCamera, sample: CameraSnapshot): void {
  const { position, direction, up, znear, zfar } = sample;
  camera.position.fromArray(position);
  camera.up.fromArray(up);
  const z = new Vector3(...direction).negate().normalize();
  if (z.lengthSq() === 0) z.set(0, 0, 1);
  const x = new Vector3().crossVectors(camera.up, z);
  if (x.lengthSq() < Number.EPSILON) {
    if (Math.abs(z.x) < 0.9) x.set(1, 0, 0);
    else x.set(0, 1, 0);
    x.cross(z);
  }
  x.normalize();
  const y = new Vector3().crossVectors(z, x);
  camera.matrix.makeBasis(x, y, z).setPosition(camera.position);
  camera.quaternion.setFromRotationMatrix(camera.matrix);
  camera.scale.setScalar(1);
  setCameraLens(camera, sample);
  camera.near = znear;
  camera.far = zfar;
  camera.updateProjectionMatrix();
}

function applyMaterial(material: SurfaceMaterial | LineBasicMaterial | PointsMaterial, sample?: MaterialSnapshot,
  textures?: TextureCache, applyWetness = true): void {
  const [red, green, blue, alpha] = sample?.diffuse ?? [1, 1, 1, 1];
  const [er, eg, eb] = sample?.emission ?? [0, 0, 0];
  material.color.setRGB(red, green, blue);
  material.opacity = alpha;
  material.transparent = alpha < 1;
  material.depthWrite = !material.transparent;
  if (material instanceof MeshPhysicalMaterial) {
    const [ar, ag, ab] = sample?.ambient ?? [0, 0, 0];
    const [sr, sg, sb] = sample?.specular ?? [0, 0, 0];
    material.emissive.setRGB(ar + er, ag + eg, ab + eb);
    if (sr > 0 || sg > 0 || sb > 0 || !isPbrMaterial(sample)) material.specularColor.setRGB(sr, sg, sb);
    else material.specularColor.setRGB(1, 1, 1);
    material.roughness = sample?.roughness ?? (sample?.roughnessMap ? 1 : Math.min(1, Math.sqrt(2 / (Math.max(0, sample?.shininess ?? 0) + 2))));
    material.metalness = sample?.metalness ?? 0;
    material.transmission = sample?.transmission ?? 0;
    material.ior = sample?.ior ?? 1.5;
    const wetness = applyWetness ? sample?.wetness ?? 0 : 0;
    material.color.multiplyScalar(1 - 0.55 * wetness);
    material.roughness *= 1 - 0.72 * wetness;
    material.clearcoat = Math.max(sample?.clearcoat ?? 0, 0.85 * wetness);
    const coatRoughness = sample?.clearcoatRoughness ?? 0;
    material.clearcoatRoughness = wetness > 0 ? Math.min(coatRoughness, 0.08) : coatRoughness;
    material.sheen = sample?.sheen ?? 0;
    material.sheenRoughness = sample?.sheenRoughness ?? 1;
    material.sheenColor.setRGB(1, 1, 1);
    material.anisotropy = sample?.anisotropy ?? 0;
    material.bumpScale = sample?.bumpScale ?? 1;
    const texture = sample?.texture;
    const map = texture && textures ? textures.get(texture.asset, texture.repeat) ?? null : null;
    const normalMap = sample?.normalMap && textures
      ? textures.getDataMap(sample.normalMap.asset, sample.normalMap.repeat, true) ?? null
      : texture && textures ? textures.getNormalMap(texture.asset, texture.repeat) ?? null : null;
    const roughnessMap = sample?.roughnessMap && textures
      ? textures.getDataMap(sample.roughnessMap.asset, sample.roughnessMap.repeat) ?? null : null;
    const bumpMap = sample?.bumpMap && textures
      ? textures.getDataMap(sample.bumpMap.asset, sample.bumpMap.repeat) ?? null : null;
    if (material.map !== map || material.normalMap !== normalMap || material.roughnessMap !== roughnessMap || material.bumpMap !== bumpMap) {
      material.map = map;
      material.normalMap = normalMap;
      material.roughnessMap = roughnessMap;
      material.bumpMap = bumpMap;
      material.needsUpdate = true;
    }
    material.userData.constructive3dTexture = texture;
  } else if (material instanceof MeshPhongMaterial) {
    const [ar, ag, ab] = sample?.ambient ?? [0, 0, 0];
    const [sr, sg, sb] = sample?.specular ?? [0, 0, 0];
    material.emissive.setRGB(ar + er, ag + eg, ab + eb);
    material.specular.setRGB(sr, sg, sb);
    material.shininess = sample?.shininess ?? 0;
    const texture = sample?.texture;
    const map = texture && textures ? textures.get(texture.asset, texture.repeat) ?? null : null;
    const normalMap = sample?.normalMap && textures
      ? textures.getDataMap(sample.normalMap.asset, sample.normalMap.repeat, true) ?? null
      : texture && textures ? textures.getNormalMap(texture.asset, texture.repeat) ?? null : null;
    if (material.map !== map || material.normalMap !== normalMap) {
      material.map = map;
      material.normalMap = normalMap;
      material.needsUpdate = true;
    }
    material.userData.constructive3dTexture = texture;
  } else {
    material.color.setRGB(red + er, green + eg, blue + eb);
  }
}

function roofSample(sample: MaterialSnapshot | undefined, asset: string): MaterialSnapshot | undefined {
  return sample && asset ? { ...sample, texture: { asset, repeat: [1, 1] } } : sample;
}

function disposeEntry({ object, type, ownedMaterial, proceduralMaterial, proceduralColor, proceduralLine, proceduralPoints, proceduralFarLights, roofMaterials }: Entry): void {
  object.removeFromParent();
  if (type === 'beam') (object as BeamMesh).spotlight?.dispose();
  if (type === 'light-instances') {
    for (const light of object.children as PointLight[]) light.dispose();
    object.clear();
  }
  if (proceduralMaterial) {
    disposeProceduralGeometry(object);
    proceduralMaterial.dispose();
    proceduralColor?.dispose();
    proceduralLine?.dispose();
    proceduralPoints?.dispose();
    proceduralFarLights?.dispose();
    for (const material of roofMaterials?.values() ?? []) material.dispose();
  } else if (object instanceof Mesh || object instanceof Line) {
    object.geometry.dispose();
    (ownedMaterial ?? object.material).dispose();
  } else if (isAuthoredLight(object)) {
    if (object instanceof SpotLight || object instanceof DirectionalLight) object.target.removeFromParent();
    object.dispose();
  }
}

/**
 * Of lights set out at many places, as a town's lamps are, how many are lights at once: the nearest the eye. A
 * lantern is two of them (its pool and its spill), so this is the lamps of a street for some way along it, and
 * the far end of a street at night is not left dark.
 */
export const NEAR_LIGHTS = 32;
/**
 * And of all the lights of a picture that are set out so, however many things they are set out by (a town's
 * lamps, the lights over its doors, its signals), how many are lights at once. A picture is drawn with every
 * light that is on in it, and with too many it is not drawn at all.
 */
export const LIVE_LIGHTS = 96;
/** How many of them each thing that sets lights out has at the least. */
export const LIVE_LEAST = 8;
/**
 * How many lights each of several things that set lights out may have at once, where together they ask for
 * more than a picture has. Each says how many it has and how strong its lights are. Each has a few whatever
 * the others ask; what is left goes to the stronger first, each up to what it asks: a street's lamps keep
 * theirs, and the faint lights of signals share what the lamps leave.
 */
export function lightShares(fields: readonly { count: number; strength: number }[], most = LIVE_LIGHTS): number[] {
  const wants = fields.map(field => Math.min(field.count, NEAR_LIGHTS));
  if (wants.reduce((sum, want) => sum + want, 0) <= most) return wants;
  const least = Math.min(LIVE_LEAST, Math.floor(most / Math.max(fields.length, 1)));
  const shares = wants.map(want => Math.min(want, least));
  let left = most - shares.reduce((sum, share) => sum + share, 0);
  const open = new Set(fields.map((_, index) => index).filter(index => wants[index] > shares[index]));
  while (left > 0 && open.size > 0) {
    const weight = [...open].reduce((sum, index) => sum + Math.max(fields[index].strength, 1e-9), 0);
    // (One that asks for less than its part has all it asks, and the rest is shared out again.)
    const full = [...open].filter(index => left * Math.max(fields[index].strength, 1e-9) / weight >= wants[index] - shares[index]);
    if (full.length > 0) { for (const index of full) { left -= wants[index] - shares[index]; shares[index] = wants[index]; open.delete(index); } continue; }
    for (const index of open) shares[index] += Math.floor(left * Math.max(fields[index].strength, 1e-9) / weight);
    break;
  }
  return shares;
}
/** And of those, how many cast shadows, where the light they were stood from is told to: the nearest of all. */
export const NEAR_SHADOWS = 2;
/** How much nearer than the nearest lamp that casts no shadow a lamp is when its own shadow is at full strength, as a share of that lamp's distance. */
export const SHADOW_EASE = 0.25;
/** A light stood at a place is inside its fixture: nothing nearer it than this casts a shadow in its light. */
export const FIXTURE_CLEAR = 0.4;
/** The most the width of one of the six shadow pictures of a light stood at many places that shines every way. */
export const POINT_SHADOW_MAP = 1024;
const eyeAt = new Vector3();

/**
 * An eye in the dark sees by its rods, without colour, and an eye that stands in lamp light does not: it is
 * used to the lamps, and sees the colour of what is dim beside them. How much lamp light falls on the eye where it
 * sees as in the dark (`EYE_DARK`), and where it sees wholly by the lamps (`EYE_LIT`): a street lamp six metres off
 * is 0.7, one forty metres off 0.016.
 */
export const EYE_DARK = 0.02, EYE_LIT = 0.25;
/**
 * And how much of what its rods see an eye wholly used to lamps still has: a street under lamps is seen by rods
 * and cones together, about a third by the rods. (At 1 lamps change nothing, and a street at night is as grey as
 * a field under the moon.)
 */
export const EYE_MESOPIC = 0.35;
/** How far the eye of the picture now drawn is used to lamp light, 0 to 1: a finishing look asks it each frame. */
export const eyeLit = { value: 0 };

/**
 * And the night's own light in the sky is dim beside lamps. An eye in a lit street is used to light a thousand
 * times the night sky's, and a camera set for the street is closed down to it: the sky over a town, its stars and
 * the glow of the towns far off are then a small part of what they are from a dark field. Of all that light this
 * share is drawn for an eye wholly used to lamps, once the night is deep. (Not the fiftieth that the measured
 * lights would make it, which is a black sky: part of the way, as an eye goes. And what the sky lights is lit as
 * it was: that light stands for all a street has from its walls and windows, which is not worked out.)
 */
export const EYE_SKY = 0.2;
export { eyeSky };
/**
 * `eyeSky` for an eye used to lamps by `lit` (0 to 1), with the sun `degrees` high: all of it until the sun is six
 * degrees down (the dusk is brighter than the lamps), `EYE_SKY` among lamps once it is thirteen down.
 */
export function skySeen(lit: number, degrees: number): number {
  const t = Math.min(1, Math.max(0, (-6 - degrees) / 7));
  return 1 - (1 - EYE_SKY) * Math.min(1, Math.max(0, lit)) * t * t * (3 - 2 * t);
}

/**
 * The share of a dipped beam that an eye near it gets used to wherever it stands, from the road the beam lights:
 * behind the lamps as a driver is, beside the car, or above the beam's level line. A twentieth: the eye of one who
 * drives or follows a car is wholly used to its lamps (within some fourteen metres of them), and a car that passes
 * a walker closes the eye no more than standing under a street lamp does, and by degrees.
 */
export const DIPPED_AROUND = 0.05;

/**
 * The lamp light at the eye: each light that is on by its strength over the square of how far off it is (no nearer
 * than a metre, fading out toward the end of its range as its light on things does, and nothing past it), whether or not it is one of the nearest that are lights of the
 * picture, and by the share of it the light says the eye is to have (`eye` on its place). Then how far that is from `EYE_DARK` to `EYE_LIT`, by its doublings, eased at both ends.
 */
export function lampLightAt(lights: readonly Object3D[], eye: Vector3): number {
  let sum = 0;
  for (const light of lights) {
    if (!(light instanceof PointLight || light instanceof SpotLight)) continue;
    const stood = light.userData.constructive3dAuthored as [boolean, number, boolean?] | undefined;
    const on = stood ? stood[0] : light.visible, strength = stood ? stood[1] : light.intensity;
    if (!on || !(strength > 0)) continue;
    const at = light.matrixWorld.elements, far = Math.hypot(at[12] - eye.x, at[13] - eye.y, at[14] - eye.z);
    if (light.distance > 0 && far >= light.distance) continue;
    // (A dipped beam is thrown at the road. An eye down in it is lit by all of it. Any other has `DIPPED_AROUND`
    // of it, from the road it lights: one who drives behind those lamps, or follows the car, sees a lit street in
    // its colours, and one who walks by is not dazzled by every car that passes.)
    // (And a lamp that is there to be seen, a tail lamp or a brake lamp, says how little the eye is to make of it:
    // the car ahead braking does not close the eye.)
    const toward = ((light.userData.constructive3dEye as number | undefined) ?? 1) * (isDipped(light) ? Math.max(DIPPED_AROUND, dippedToward(light as SpotLight, eye)) : 1);
    // (Toward the end of its range a lamp gives less and less, as it does to what it lights: the eye does not open
    // or close all at once as a lamp far down the street comes within range.)
    const reach = light.distance > 0 ? (1 - (far / light.distance) ** 4) ** 2 : 1;
    sum += toward * reach * strength * (0.2126 * light.color.r + 0.7152 * light.color.g + 0.0722 * light.color.b) / Math.max(far, 1) ** 2;
  }
  const t = Math.min(1, Math.max(0, Math.log(Math.max(sum, 1e-9) / EYE_DARK) / Math.log(EYE_LIT / EYE_DARK)));
  return t * t * (3 - 2 * t);
}

/**
 * A town has hundreds of lamps, and a picture can be lit by a few lights at once. Of lights set out at more places
 * than that, the nearest the eye are lights and the rest are not: a lamp far down the street is seen by its
 * lantern, and what it lights is too far off to be missed. The furthest of those that are lights are dimmed, the
 * last of them to nothing, so that none goes out all at once as the eye moves.
 * A shadow is a picture of the scene drawn from the light, so where the lights are told to cast shadows only the
 * nearest two do: what a lamp across the street lights goes unshadowed, and what the lamp beside the eye lights
 * does not.
 */
export function nearLights(lights: readonly (PointLight | SpotLight)[], camera: Object3D, most = NEAR_LIGHTS): number | undefined {
  eyeAt.setFromMatrixPosition(camera.matrixWorld);
  const far = lights.map(light => { const at = light.matrixWorld.elements; return Math.hypot(at[12] - eyeAt.x, at[13] - eyeAt.y, at[14] - eyeAt.z); });
  const edge = [...far].sort((a, b) => a - b)[Math.min(most, far.length - 1)];
  // (The nearest of those that are lit and told to cast: a lamp that is hidden gives its place to the next.)
  const able = far.map((_, index) => index).filter(index => { const [visible, , casts] = lights[index].userData.constructive3dAuthored as [boolean, number, boolean?]; return visible && casts; })
    .sort((a, b) => far[a] - far[b]);
  const casting = new Set(able.slice(0, NEAR_SHADOWS));
  // (And no shadow comes or goes all at once as the eye moves. A lamp's shadow is as strong as the lamp is nearer
  // than the nearest that casts none: at full strength a quarter nearer, and at nothing as far off as that one,
  // which is where the two change places. It is worked out from where the eye is and nothing before, so an eye
  // that stops between two lamps sees a faint shadow that holds still, and a still picture is the same however
  // the eye came there.)
  const next = able.length > NEAR_SHADOWS ? far[able[NEAR_SHADOWS]] : Infinity;
  lights.forEach((light, index) => {
    const [visible, intensity, casts] = light.userData.constructive3dAuthored as [boolean, number, boolean?];
    const share = far.length > most ? Math.min(1, Math.max(0, (edge - far[index]) / Math.max(0.25 * edge, 1e-6))) : 1;
    light.visible = visible && share > 0;
    light.intensity = intensity * share;
    if (casts !== undefined) {
      light.castShadow = light.visible && casting.has(index);
      light.shadow.intensity = next === Infinity ? 1 : Math.min(1, Math.max(0, (next - far[index]) / Math.max(SHADOW_EASE * next, 1e-6)));
    }
  });
  // (How far off the last of them goes out, where some are not lights: what lights the ground past there is `lamp-pools`.)
  return far.length > most ? edge : undefined;
}

export class Constructive3DThreeScene {
  readonly scene: Scene = new Scene();
  readonly world: Constructive3DWorld;
  /** The height at which this scene's wet ground mirrors what stands on it, if it does. */
  private wetMirrorLevel?: number;
  readonly textures = new TextureCache();
  private transform?: ToneMapping;
  get toneMapping(): ToneMapping | undefined { return this.transform; }
  private readonly haze = new Constructive3DHaze();
  private readonly cloudShade = new Constructive3DCloudShade();
  /** Lights set out at more places than can all be lights at once: of each, only the nearest the eye are. */
  private readonly lampFields = new Set<Object3D>();
  /** The objects whose lights at places say that the ground gives some of their light back (`bounce`). */
  private readonly bounceFields = new Set<Object3D>();
  /** What the lamps that are not lights give the ground under them. */
  private readonly pools = new Constructive3DLampPools();
  /** What the lit windows nearest the eye give the walls and the ground outside them. */
  private readonly spill = new Constructive3DWindowSpill();
  private readonly rain = new Constructive3DRain();
  /** For lights seen from far off: whether lamps are lit, by how dark it is out, and the size of the picture being drawn. */
  private readonly farLit = { value: 1 };
  private readonly farPicture = { value: new Vector2(1, 1) };
  private farKey = '';
  private farDomes: LightDome[] = [];
  private readonly solidDepth = new Constructive3DSolidDepth();
  /** How many pictures of the scene are being drawn, one inside another. */
  private pictures = 0;
  private readonly entries = new Map<string, Entry>();
  private cameraPaths: string[] = [];
  private readonly boundsObjects = new Set<Object3D>();
  private beamShadows = true;
  private beamShadowMapSize?: number;
  private lights: [AuthoredLight, LightSnapshot, boolean][] = [];
  private readonly lamps: (LampGlow & { light: Vector3; at: Vector3 })[] = [];
  private shadows = true;
  private shadowMapSize?: number;
  private sunShadowBounds?: Box3;
  private readonly projectors?: ProjectorPreviews;
  private pluginOverrides: RenderPluginOverrides = {};
  private materialHooks: readonly Constructive3DRenderPlugin[] = [];

  constructor(options: { readonly loadTexture?: TextureLoaderFunction; readonly loadEnvironment?: EnvironmentLoader;
    readonly onEnvironmentChange?: () => void; readonly onMediaChange?: () => void; readonly previewProjectors?: boolean } = {}) {
    this.world = new Constructive3DWorld(options.loadEnvironment, options.onEnvironmentChange);
    // (The glows of the scene's far lights are the sky's to set, and every surface is seen through them.)
    this.world.shareDomes(this.haze.domeAt, this.haze.domeLight, this.haze.domeThins, this.haze.domeHigh);
    this.world.shareFog(this.haze.fogMap, this.haze.fogBox, this.haze.fogLight, this.haze.fogAir);
    this.world.shareLamps(this.haze.lampAt, this.haze.lampLight, this.haze.lampAim, this.haze.air.density, this.haze.air.height, this.haze.wisps);
    // (And a layer of cloud is behind those glows as the sky is: it reads the same towns and lamps when it is drawn.)
    this.scene.userData.constructive3dAirGlow = { domeAt: this.haze.domeAt, domeLight: this.haze.domeLight, domeThins: this.haze.domeThins, domeHigh: this.haze.domeHigh, fogMap: this.haze.fogMap, fogBox: this.haze.fogBox, fogLight: this.haze.fogLight, fogAir: this.haze.fogAir, fogTint: this.haze.tinted, at: this.haze.lampAt, light: this.haze.lampLight, aim: this.haze.lampAim, air: this.haze.air.density, thins: this.haze.air.height, wisps: this.haze.wisps };
    if (options.loadTexture) this.textures.load = options.loadTexture;
    if (options.previewProjectors !== false) this.projectors = new ProjectorPreviews(options.loadTexture, options.onMediaChange);
    // Before each picture, the sun's shadow map is laid about the eye the picture is taken from, and the layers of
    // the sky are put in the order they are drawn for an eye at its height.
    this.scene.onBeforeRender = (renderer, _scene, camera) => {
      if (this.sunShadowBounds && this.world.sun.visible) this.world.fitShadow(this.sunShadowBounds, camera);
      orderSky(this.scene, camera.matrixWorld.elements[13]);
      if (renderer && 'getDrawingBufferSize' in renderer) {
        const target = (renderer as WebGLRenderer).getRenderTarget();
        if (target) this.farPicture.value.set(target.width, target.height);
        else (renderer as WebGLRenderer).getDrawingBufferSize(this.farPicture.value);
      }
      // What follows is worked out for the eye of the picture itself, and is the same in a picture drawn inside it
      // (a mirror image is drawn for an eye under the mirror, which is no place to choose a street's lamps from).
      if (this.pictures === 0) {
        let lampsEnd: number | undefined;
        const beyond: PoolLamp[] = [], bounced: PoolLamp[] = [];
        for (const field of this.bounceFields) {
          if (!field.parent) { this.bounceFields.delete(field); continue; }
          // (What the ground gives back of a lamp's light is in a map of its own, for every lamp that says it gives any.)
          for (const light of field.children as (PointLight | SpotLight)[]) {
            const bounce = (light.userData.constructive3dBounce as number | undefined) ?? 0, authored = light.userData.constructive3dAuthored as [boolean, number, boolean?] | undefined;
            if (!(bounce > 0) || !authored || !authored[0] || !(authored[1] > 0)) continue;
            const at = light.matrixWorld.elements;
            bounced.push({
              at: [at[12], at[13], at[14]], light: [light.color.r * authored[1], light.color.g * authored[1], light.color.b * authored[1]], bounce,
              ...(light.distance > 0 && { range: light.distance }),
              ...(light instanceof SpotLight && { cone: light.angle * 180 / Math.PI, penumbra: light.penumbra }),
            });
          }
        }
        for (const field of this.lampFields) if (!field.parent) this.lampFields.delete(field);
        // (All of them together are no more than a picture has: `lightShares`.)
        const fields = [...this.lampFields], shares = lightShares(fields.map(field => ({
          count: field.children.length,
          strength: Math.max(0, ...(field.children as (PointLight | SpotLight)[]).map(light => (light.userData.constructive3dAuthored as [boolean, number, boolean?] | undefined)?.[1] ?? 0)),
        })));
        for (const [index, field] of fields.entries()) {
          const edge = nearLights(field.children as (PointLight | SpotLight)[], camera, shares[index]);
          if (edge === undefined) continue;
          // (The map is of lamps that hang over the ground and stand still. The lights of what drives are neither:
          // a dipped beam lights the road ahead of a car that will be somewhere else at the next frame. So the
          // nearest of them are lights and the rest are seen by their lamps alone.)
          if (field.children.some(isDipped)) continue;
          lampsEnd = Math.min(lampsEnd ?? Infinity, edge);
          // (Every lamp of such a field is in the map of what lamps give the ground: it is read only past the lamps that are lights.)
          for (const light of field.children as (PointLight | SpotLight)[]) {
            const [visible, intensity] = light.userData.constructive3dAuthored as [boolean, number, boolean?];
            if (!visible || !(intensity > 0)) continue;
            const at = light.matrixWorld.elements;
            beyond.push({
              at: [at[12], at[13], at[14]], light: [light.color.r * intensity, light.color.g * intensity, light.color.b * intensity],
              ...(light.distance > 0 && { range: light.distance }),
              ...(light instanceof SpotLight && { cone: light.angle * 180 / Math.PI, penumbra: light.penumbra }),
            });
          }
        }
        this.pools.set(beyond);
        this.pools.bounce(bounced);
        this.pools.near(lampsEnd, lampsEnd === undefined ? 0 : 0.25 * lampsEnd);
        // And the lit windows about the eye light what is outside them.
        this.spill.update(this.scene, eyeAt.setFromMatrixPosition(camera.matrixWorld));
        // And the lamps nearest the eye light the haze about them: every surface and the sky draw that glow.
        this.glowLamps(camera);
        // And an eye among lamps is used to them.
        eyeLit.value = this.eyeLitAt(eyeAt.setFromMatrixPosition(camera.matrixWorld));
        // And sees less of the night's own light in the sky, and in the haze that is the sky's colour.
        this.world.see(eyeSky.value = skySeen(eyeLit.value, this.world.sunHeight));
        this.haze.see(eyeSky.value);
        // And wet ground that mirrors what stands on it has its image to draw for this eye, when the first of it is drawn.
        if (this.wetMirrorLevel === undefined) wetMirrorOff();
        else Object.assign(wetMirror, { level: this.wetMirrorLevel, camera, pending: true });
      }
      // And the mist over its cloud is found: every surface is seen through it as through the haze. (For the picture
      // itself: in one drawn inside it the cloud may be hidden, and the mist is the same.)
      if (this.pictures === 0) { this.haze.mist.value.copy(skyMist(this.scene)); this.haze.mistLight.value.copy(this.scene.userData.constructive3dMistLight as Color); }
      // And where the eye is over a layer of cloud with depth, or in one, how far off the first solid thing is on each line of sight.
      // (For the picture itself: one drawn inside it, as water draws its mirror image, is from another eye.)
      if (this.pictures++ === 0 && renderer && 'shadowMap' in renderer && 'getRenderTarget' in renderer) this.solidDepth.update(renderer as WebGLRenderer, this.scene, camera);
      // And the shade its clouds cast on the ground is worked out, for the light there is and the ground about the eye.
      if (renderer && 'shadowMap' in renderer && 'getRenderTarget' in renderer) this.cloudShade.update(renderer as WebGLRenderer, this.scene, camera, this.world.group.parent && this.world.group.visible ? this.world.sun : undefined);
    };
    this.scene.onAfterRender = () => {
      this.pictures = Math.max(0, this.pictures - 1);
      if (this.pictures === 0) this.solidDepth.done();
    };
  }

  /** How far an eye at this place is used to the scene's lamps (`lampLightAt`). */
  eyeLitAt(eye: Vector3): number {
    return lampLightAt(this.lights.map(([light]) => light), eye);
  }

  getObject(path: string): Object3D | undefined {
    return this.entries.get(path)?.object ?? this.projectors?.get(path);
  }

  whenProjectorMediaReady(): Promise<void> | undefined {
    return this.projectors?.whenMediaReady();
  }

  getCamera(path?: string): PerspectiveCamera | undefined {
    if (path !== undefined) {
      const object = this.getObject(path);
      return object instanceof PerspectiveCamera ? object : undefined;
    }
    for (const path of this.cameraPaths) {
      const camera = this.getCamera(path);
      if (camera?.visible) return camera;
    }
  }

  configureBeamShadows(enabled: boolean, mapSize?: number): void {
    if (this.beamShadows === enabled && this.beamShadowMapSize === mapSize) return;
    this.beamShadows = enabled;
    this.beamShadowMapSize = mapSize;
    for (const { object, type } of this.entries.values()) {
      if (type !== 'beam') continue;
      const spot = (object as BeamMesh).spotlight;
      if (spot) configureBeamLightShadow(spot, enabled, mapSize);
    }
  }

  configureAuthoredShadows(enabled: boolean, mapSize?: number): void {
    this.shadows = enabled;
    this.shadowMapSize = mapSize;
  }

  /**
   * The scene's lamps as they light the haze for a picture from `camera`: every point and spot light that is lit
   * (of lights stood at many places, those the eye is near enough to have as lights), the brightest at the eye first.
   */
  private glowLamps(camera: Object3D): void {
    this.lamps.length = 0;
    if (this.haze.air.density.value > 0) {
      for (const [light, sample] of this.lights) {
        if (!(light instanceof PointLight || light instanceof SpotLight) || !light.visible || !(light.intensity > 0)) continue;
        const at = new Vector3().setFromMatrixPosition(light.matrixWorld), shine = new Vector3(light.color.r, light.color.g, light.color.b).multiplyScalar(light.intensity);
        const aim = new Vector3(...sample.direction).normalize();
        this.lamps.push(sample.kind === 'spot'
          // (A beam with a pattern lights the air with its strong part, not with the whole of its cone.)
          ? { at, light: shine, range: sample.range, ...(sample.pattern === 'dipped' ? dippedGlow(aim, sample.coneAngle ?? 30) : { aim, cone: sample.coneAngle ?? 30, penumbra: sample.penumbra ?? 0 }) }
          : { at, light: shine, range: sample.range });
      }
    }
    lampGlowUniforms(nearestLamps(this.lamps, eyeAt.setFromMatrixPosition(camera.matrixWorld)), this.haze.lampAt.value, this.haze.lampLight.value, this.haze.lampAim.value);
  }

  /** Applies render-plugin override flags so overridden world/haze defaults are skipped cleanly. */
  setPluginOverrides(overrides: RenderPluginOverrides): void {
    const hadLightsOverride = Boolean(this.pluginOverrides.lights);
    const hadAuthoredLightsOverride = Boolean(this.pluginOverrides.authoredLights);
    this.pluginOverrides = overrides;
    if (overrides.sky) {
      this.world.sky.visible = false;
      this.world.clearEnvironment(this.scene);
    }
    if (overrides.lights) {
      this.world.sun.visible = false;
      this.world.ambient.visible = false;
    } else if (hadLightsOverride) {
      this.world.ambient.visible = true;
    }
    if (overrides.authoredLights) {
      for (const [light] of this.lights) light.visible = false;
      if (!hadAuthoredLightsOverride) this.refitShadows();
    } else if (hadAuthoredLightsOverride) {
      for (const [light, , visible] of this.lights) light.visible = visible;
      this.refitShadows();
    }
    if (overrides.sky && overrides.lights) {
      this.world.group.visible = false;
    }
    if (overrides.haze) {
      this.haze.apply(this.scene);
    }
  }

  /** Registers render plugins whose `onMaterial` hooks run when scene materials are created or updated. */
  setMaterialHooks(plugins: readonly Constructive3DRenderPlugin[]): void {
    this.materialHooks = plugins.filter(plugin => plugin.onMaterial);
  }

  private prepareMaterial<T extends Material>(material: T): T {
    return this.spill.use(this.pools.use(this.cloudShade.use(this.pluginOverrides.haze ? material : this.haze.use(material))));
  }

  private resolveMaterial(material: Material, object: Object3D, path: string, snapshot?: MaterialSnapshot): Material {
    let current = material;
    const tags = snapshot?.tags ?? [];
    for (const plugin of this.materialHooks) {
      const replaced = plugin.onMaterial?.(current, { object, path, snapshot, tags });
      if (replaced) current = replaced;
    }
    return current;
  }

  applyFrameSnapshot(snapshot: FrameSnapshot, { applyWetness = true } = {}): void {
    this.cameraPaths = snapshot.cameras.map(camera => camera.path);
    const { sky: overrideSky, lights: overrideLights, haze: overrideHaze } = this.pluginOverrides;
    if (snapshot.world && !(overrideSky && overrideLights) && !this.world.group.parent) this.scene.add(this.world.group);
    // Under a computed sky, its clouds are part of what lights the scene and of what its water mirrors.
    const [sheets, sheetsKey] = snapshot.world?.environment?.kind === 'nishita' && !overrideSky ? cloudSheets(snapshot) : [[], ''];
    this.world.setClouds(sheets, sheetsKey);
    this.world.apply(snapshot.world);
    if (overrideSky) {
      this.world.sky.visible = false;
      this.world.clearEnvironment(this.scene);
    } else {
      this.world.applyEnvironment(this.scene, snapshot.world);
    }
    if (overrideLights) {
      this.world.sun.visible = false;
      this.world.ambient.visible = false;
    }
    if (overrideSky && overrideLights) this.world.group.visible = false;
    this.transform = snapshot.displayTransform === 'agx' ? AgXToneMapping
      : snapshot.displayTransform === 'standard' ? NoToneMapping : undefined;
    this.world.sky.material.uniforms.transformSky.value = this.world.stars.points.material.uniforms.transformSky.value = this.transform === AgXToneMapping;
    // Whatever else is drawn in the sky (clouds) is lit and written as the sky is.
    // Water moves with the scene's time and glitters under its sun.
    waterFrame.time.value = snapshot.time ?? 0;
    // Rain (`world rain`): it falls through the lights, wets the ground, and rings the water that stands on it.
    const raining = snapshot.world?.rain ?? 0, day = snapshot.world?.daylight ?? 0;
    if (raining > 0 && !this.rain.drops.parent) this.scene.add(this.rain.drops);
    else if (!(raining > 0) && this.rain.drops.parent) this.rain.drops.removeFromParent();
    this.rain.apply(raining, snapshot.time ?? 0, [0.11 * day + 0.004, 0.12 * day + 0.004, 0.13 * day + 0.005]);
    waterFrame.wet.value = rainWet(snapshot.world?.wet ?? 0, raining);
    this.wetMirrorLevel = snapshot.world?.wetMirror;
    waterFrame.rain.value = raining;
    waterFrame.sun.value.copy(this.world.sun.position).sub(this.world.sun.target.position).normalize();
    const sunLit = snapshot.world && this.world.sun.visible ? this.world.sun.intensity : 0;
    waterFrame.sunColor.value.set(this.world.sun.color.r * sunLit, this.world.sun.color.g * sunLit, this.world.sun.color.b * sunLit);
    const atmosphere = snapshot.world && !overrideSky ? this.world.atmosphere : undefined;
    // Windows are lit by the hour: how dark it is out, and how late.
    const sunUp = snapshot.world?.sun?.elevation;
    windowFrame.night.value.set(snapshot.world ? sunUp !== undefined ? darkAt(sunUp) : 1 - snapshot.world.daylight : 0, lightsAt(hourAt(snapshot.world)), snapshot.time ?? 0, sunUp ?? 90);
    this.farLit.value = snapshot.world ? windowFrame.night.value.x : 1;
    this.pools.lit(this.farLit.value);
    // Lamps that come on at dusk: on by the sun, and on where there is no clock.
    lampsSun.value = sunUp ?? -90;
    if (atmosphere) windowFrame.sky.value.set(this.world.skyAbove.r, this.world.skyAbove.g, this.world.skyAbove.b);
    else windowFrame.sky.value.set(0.62, 0.74, 0.95).multiplyScalar(snapshot.world?.daylight ?? 1);
    this.scene.userData.constructive3dSky = { light: snapshot.world ? this.world.cloudLight : new Color(1, 1, 1), transform: this.transform === AgXToneMapping,
      ...(atmosphere && { computed: { picture: atmosphere.texture, sunDirection: this.world.sunDirection, cloudSun: this.world.cloudSun, cloudSunAt: this.world.cloudSunAt, sunDirectionAt: this.world.cloudSunDirectionAt, above: this.world.skyAbove, overhead: this.world.skyOverhead, town: this.world.townUnder,
        // The dustier the air, the nearer a cloud is lost in it.
        clear: 60000 / (1.5 + atmosphere.air.dust),
        // The glare round the sun is in the air in front of a far cloud as it is in front of the sky.
        glare: this.world.glare,
        // And a scene's own haze is between the eye and its clouds as it is between the eye and its hills.
        ...(!overrideHaze && snapshot.world?.haze && snapshot.world.haze.density > 0 && { haze: (({ density, height, color }) => { const peak = Math.max(...color, 1e-6); return [density, height, color[0] / peak, color[1] / peak, color[2] / peak] as const; })(snapshot.world.haze) }) } }) };
    this.haze.apply(this.scene, overrideHaze ? undefined : snapshot.world,
      atmosphere && { horizon: atmosphere.horizon, dust: atmosphere.air.dust, picture: atmosphere.texture });
    this.haze.patches.value.y = snapshot.time ?? 0;
    this.haze.wisps.value.y = snapshot.time ?? 0;
    const seen = new Set<string>();
    const lights: [AuthoredLight, LightSnapshot, boolean][] = [];
    for (const sample of snapshot.objects) {
      const { path, geometry } = sample;
      seen.add(path);
      const type = renderType(sample);
      const physical = ((snapshot.world?.skyLighting === true || Boolean(snapshot.world?.environment))
        && (type === 'mesh' || type === 'procedural')) || isPbrMaterial(sample.material);
      let entry = this.entries.get(path);
      if (!entry || entry.type !== type) {
        const object = createObject(type, physical, geometry);
        if (entry) disposeEntry(entry);
        object.name = path;
        object.matrixAutoUpdate = false;
        object.matrixWorldAutoUpdate = false;
        this.scene.add(object);
        if (object instanceof SpotLight || object instanceof DirectionalLight) this.scene.add(object.target);
        if (type !== 'beam' && (object instanceof Mesh || object instanceof Line)) this.prepareMaterial(object.material);
        entry = { object, type, geometry,
          ...(type !== 'beam' && (object instanceof Mesh || object instanceof Line) && {
            ownedMaterial: object.material as SurfaceMaterial | LineBasicMaterial,
          }),
          ...(type === 'procedural' && {
            proceduralMaterial: this.prepareMaterial(surfaceMaterial(physical)), roofMaterials: new Map(),
          }) };
        this.entries.set(path, entry);
      }
      const { object } = entry;
      if (object instanceof PerspectiveCamera && sample.camera) {
        applyCamera(object, sample.camera);
      } else if (entry.type === 'beam' && sample.beam) {
        applyBeam(object as BeamMesh, sample.beam, sample.visible, snapshot.world?.haze, this.beamShadows, this.beamShadowMapSize);
        continue;
      } else {
        object.matrix.fromArray(sample.worldMatrix);
      }
      object.matrixWorld.copy(object.matrix);
      object.matrixWorldNeedsUpdate = true;
      object.visible = sample.visible;
      if (entry.proceduralMaterial && object instanceof Group) {
        if ((entry.proceduralMaterial instanceof MeshPhysicalMaterial) !== physical) {
          entry.proceduralMaterial.dispose();
          entry.proceduralMaterial = this.prepareMaterial(surfaceMaterial(physical));
          entry.proceduralColor?.dispose();
          entry.proceduralColor = undefined;
          for (const material of entry.roofMaterials?.values() ?? []) material.dispose();
          entry.roofMaterials?.clear();
          disposeProceduralGeometry(object);
        }
        applyMaterial(entry.proceduralMaterial, sample.material, this.textures, applyWetness);
        const resolvedProcedural = this.resolveMaterial(entry.proceduralMaterial, object, path, sample.material) as SurfaceMaterial;
        const roofs = entry.roofMaterials ??= new Map();
        updateProceduralGeometry(object, sample.proceduralGeometry, resolvedProcedural, asset => {
          const key = asset ?? '';
          let material = roofs.get(key);
          if (!material) roofs.set(key, material = this.prepareMaterial(surfaceMaterial(physical)));
          const roofMat = roofSample(sample.material, asset);
          applyMaterial(material, roofMat, this.textures, applyWetness);
          return this.resolveMaterial(material, object, path, roofMat) as SurfaceMaterial;
        }, {
          line: () => {
            const material = entry.proceduralLine ??= this.prepareMaterial(new LineBasicMaterial());
            applyMaterial(material, sample.material);
            return this.resolveMaterial(material, object, path, sample.material) as LineBasicMaterial;
          },
          points: () => {
            const material = entry.proceduralPoints ??= this.prepareMaterial(new PointsMaterial({ size: 4, sizeAttenuation: false }));
            applyMaterial(material, sample.material);
            return this.resolveMaterial(material, object, path, sample.material) as PointsMaterial;
          },
          lights: () => {
            // Lights seen from far off: as strong and of the colour the object's emission gives (white, 1, without one).
            const [er, eg, eb] = sample.material?.emission ?? [0, 0, 0], unset = !(er > 0 || eg > 0 || eb > 0);
            const lights = entry.proceduralFarLights ??= farLightMaterial({ ...this.haze.air, patches: this.haze.patches, banks: this.haze.banks, mist: this.haze.mist, lit: this.farLit, picture: this.farPicture });
            lights.uniforms.emission.value.set(unset ? 1 : er, unset ? 1 : eg, unset ? 1 : eb);
            return lights;
          },
          color: () => {
            if (!entry.proceduralColor) {
              entry.proceduralColor = this.prepareMaterial(surfaceMaterial(physical));
              entry.proceduralColor.vertexColors = true;
            }
            applyMaterial(entry.proceduralColor, sample.material, this.textures, applyWetness);
            // What glows through glass of a deep colour glows in that colour: a signal's lens.
            lensGlow(entry.proceduralColor).value.setRGB(...(sample.material?.emission ?? [0, 0, 0]).slice(0, 3) as [number, number, number]);
            return this.resolveMaterial(entry.proceduralColor, object, path, sample.material) as SurfaceMaterial;
          },
        });
      } else if (object instanceof Mesh || object instanceof Line) {
        if (geometry !== entry.geometry) {
          const next = createGeometry(geometry);
          object.geometry.dispose();
          object.geometry = next;
          entry.geometry = geometry;
        }
        let owned = entry.ownedMaterial ?? (object.material as SurfaceMaterial | LineBasicMaterial);
        if (object instanceof Mesh && (owned instanceof MeshPhysicalMaterial) !== physical) {
          owned.dispose();
          owned = this.prepareMaterial(surfaceMaterial(physical));
          entry.ownedMaterial = owned;
        }
        applyMaterial(owned, sample.material, this.textures, applyWetness);
        object.material = this.resolveMaterial(owned, object, path, sample.material) as SurfaceMaterial & LineBasicMaterial;
      } else if (object instanceof PerspectiveCamera) {
        object.updateMatrixWorld();
      } else if (sample.lightInstances) {
        const children = object.children as (PointLight | SpotLight)[];
        // (Each place may be a light of its own kind. A light of the other kind than is now asked for at its place is
        // done away with, and those after it.)
        const instances = sample.lightInstances, kept = children.findIndex((light, index) => index < instances.length && light instanceof SpotLight !== (instances[index].kind === 'spot'));
        while (children.length > (kept < 0 ? instances.length : Math.min(kept, instances.length))) {
          const light = children[children.length - 1];
          light.removeFromParent();
          light.dispose();
        }
        for (const [index, instance] of instances.entries()) {
          let light = children[index];
          if (!light) {
            light = instance.kind === 'spot' ? new SpotLight() : new PointLight();
            light.name = path + '/@points/' + index;
            light.matrixAutoUpdate = false;
            light.matrixWorldAutoUpdate = false;
            object.add(light);
          }
          light.matrixWorld.makeTranslation(...instance.position);
          light.visible = sample.visible;
          applyLight(light, instance, light.matrixWorld);
          const authoredVisible = light.visible;
          if (this.pluginOverrides.authoredLights) light.visible = false;
          light.userData.constructive3dAuthored = [light.visible, light.intensity];
          lights.push([light, instance, authoredVisible]);
        }
        if (sample.lightInstances.length > NEAR_LIGHTS || sample.lightInstances.length > NEAR_SHADOWS && sample.lightInstances[0]?.shadow?.enabled) this.lampFields.add(object);
        else this.lampFields.delete(object);
        // (And of any lights, few or many, some may say that the ground gives their light back.)
        if (sample.lightInstances.some(instance => (instance.bounce ?? 0) > 0)) this.bounceFields.add(object);
        else this.bounceFields.delete(object);
      } else if (sample.light && isAuthoredLight(object)) {
        applyLight(object, sample.light, object.matrix);
        const authoredVisible = object.visible;
        if (this.pluginOverrides.authoredLights) object.visible = false;
        lights.push([object, sample.light, authoredVisible]);
      }
    }
    for (const [path, entry] of this.entries) {
      if (!seen.has(path)) {
        disposeEntry(entry);
        this.entries.delete(path);
      }
    }
    this.lights = lights;
    // The glow of the scene's far lights in the air over them, for the sky to draw: gathered again only when a
    // light has moved, changed or gone.
    const far: { geometry: BufferGeometry; matrix: Matrix4; emission: Vector3 }[] = [];
    for (const { object } of this.entries.values()) {
      if (!object.visible || !(object instanceof Group)) continue;
      for (const child of object.children) {
        if (child instanceof Points && child.userData.primitive === 'lights') far.push({ geometry: child.geometry as BufferGeometry, matrix: object.matrixWorld, emission: (child.material as ShaderMaterial).uniforms.emission.value as Vector3 });
      }
    }
    const farKey = far.map(({ geometry, matrix, emission }) => geometry.uuid + matrix.elements.join() + emission.toArray().join()).join(';');
    if (farKey !== this.farKey) { this.farKey = farKey; this.farDomes = lightDomes(far); }
    // (And where the haze is a fog, the map of their light that it is lit from, street by street.)
    this.haze.town(farKey, () => fogLights(fogLightsOf(far)));
    // And their light on the land they stand on, as a map of it: all but those that are lamps of the scene, whose
    // light on the ground is worked out for itself.
    this.pools.town(farKey, () => townLights(far), lights.filter(([light, , visible]) => visible && (light as { intensity?: number }).intensity !== 0).map(([light]) => {
      const at = (light.matrixWorldAutoUpdate ? light.matrix : light.matrixWorld).elements;
      return [at[12], at[13], at[14]] as const;
    }));
    this.scene.userData.constructive3dLightDomes = { domes: this.farDomes, density: this.haze.air.density.value, height: this.haze.air.height.value, lit: this.farLit.value, fog: this.haze.foggy, dry: this.haze.dry, tint: this.haze.tinted };
    // (The sky sets the glows as it is drawn, for itself and for every surface. With no sky drawn there are none.)
    for (const light of this.haze.domeLight.value) light.set(0, 0, 0);
    this.haze.fogLight.value.set(0, 0, 0);
    if (this.projectors) {
      const roots = snapshot.objects.flatMap(sample => sample.kind === 'geo' ? [this.entries.get(sample.path).object] : []);
      this.projectors.apply(snapshot, this.scene, roots);
    }
    this.refitShadows();
  }

  /** Includes an externally managed scene object in scene and shadow bounds. */
  addBoundsObject(object: Object3D): () => void {
    this.boundsObjects.add(object);
    return () => { this.boundsObjects.delete(object); };
  }

  refitShadows(): void {
    const sunShadow = this.shadows && this.world.group.visible && this.world.sun.visible;
    const bounds = sunShadow || (this.shadows && this.lights.some(([light, sample]) => light.visible && sample.shadow?.enabled))
      ? this.shadowBounds() : undefined;
    if (sunShadow && bounds) this.world.fitShadow(bounds);
    // And again for each picture, about the eye it is taken from: the renderer asks before it draws the shadows.
    this.sunShadowBounds = sunShadow && bounds ? bounds : undefined;
    const sphere = bounds && !bounds.isEmpty() ? bounds.getBoundingSphere(new Sphere()) : undefined;
    for (const [light, sample] of this.lights) {
      const stood = light.userData.constructive3dAuthored as [boolean, number, boolean?] | undefined;
      if (!stood) { applyLightShadow(light, sample, sphere, this.shadows, this.shadowMapSize); continue; }
      // A light stood at one of many places: its shadow is fitted as if it were lit, since which of them are lit
      // is found for each picture, and so is which of them cast. And its own fixture, which it is inside, casts none.
      const shown = light.visible;
      light.visible = stood[0];
      applyLightShadow(light, sample, sphere, this.shadows, this.shadowMapSize);
      stood[2] = light.castShadow;
      light.visible = shown;
      // A lantern that says how wide it is: three keeps the softness of a shadow as a number of the map's squares,
      // and less than nothing is the lantern's width in units (`wideShadowShader`).
      if (light.castShadow && light instanceof SpotLight && (light.userData.constructive3dWide as number) > 0) light.shadow.radius = -(light.userData.constructive3dWide as number);
      if (light.castShadow && (light instanceof SpotLight || light instanceof PointLight)) {
        light.shadow.camera.near = Math.min(FIXTURE_CLEAR, light.shadow.camera.far / 10);
        light.shadow.camera.updateProjectionMatrix();
        // (A light with no direction looks up what is in its way a little off the face it lights, and by the size
        // of the whole scene that is metres: by the size of a square of its own picture at its range, it is not.)
        // And its picture is six, one for each way it shines, so each is kept small.
        if (light instanceof PointLight) {
          const size = Math.min(light.shadow.mapSize.x, POINT_SHADOW_MAP);
          if (light.shadow.mapSize.x !== size) { light.shadow.map?.dispose(); light.shadow.map = null; light.shadow.mapSize.setScalar(size); }
          light.shadow.normalBias = Math.min(4 * light.shadow.camera.far / size, 0.01 * light.shadow.camera.far);
        }
      }
    }
  }

  /**
   * World-space bounds of what casts a shadow, which the sun's shadow camera covers. A sheet of cloud or a sea
   * casts none, and is left out: counted in, it would spread the shadow map over miles and leave no shadow at all
   * under a car. So is flat ground at the feet of everything else, however wide: it has nothing to cast a shadow
   * on, and a town on a plain a kilometre across would otherwise have no shadow of a lamp post or a person.
   * Where nothing casts one, the bounds of everything.
   */
  shadowBounds(): Box3 {
    const box = new Box3(), flats: Box3[] = [];
    const grow = (object: Object3D): void => {
      if (!object.visible) return;
      // Where it stands in the world, worked out now and from the top down. A part inside a group of its own (a
      // level of detail, a set of copies) is otherwise taken to stand where that group last was drawn, which before
      // the first frame is the middle of the world: and the shadow map would be laid there, not under the tree.
      object.updateWorldMatrix(false, false);
      if (object instanceof Mesh) {
        if (!object.castShadow) return;
        const own = new Box3().setFromObject(object);
        if (own.isEmpty()) return;
        // Flat: no taller than a thousandth of how far it reaches.
        if (own.max.y - own.min.y <= 0.001 * Math.max(own.max.x - own.min.x, own.max.z - own.min.z)) flats.push(own);
        else box.union(own);
        return;
      }
      for (const child of object.children) grow(child);
    };
    for (const { object, type } of this.entries.values()) {
      if (type !== 'beam' && (object instanceof Mesh || object instanceof Group)) grow(object);
    }
    // A flat thing above the ground (an awning, a deck) does shade what is under it, and is counted in.
    for (const flat of flats) if (box.isEmpty() || flat.max.y > box.min.y + 0.5) box.union(flat);
    // What a host asked to have counted in is counted in whole.
    for (const object of this.boundsObjects) if (object.visible && object.parent) box.expandByObject(object);
    return box.isEmpty() ? this.bounds() : box;
  }

  /** World-space bounds of the visible meshes. */
  bounds(): Box3 {
    const box = new Box3();
    for (const { object, type } of this.entries.values()) {
      if (type !== 'beam' && object.visible && (object instanceof Mesh || object instanceof Group)) box.expandByObject(object);
    }
    for (const object of this.boundsObjects) {
      if (object.visible && object.parent) box.expandByObject(object);
    }
    return box;
  }

  dispose(): void {
    this.projectors?.dispose();
    for (const entry of this.entries.values()) disposeEntry(entry);
    this.entries.clear();
    this.cameraPaths = [];
    this.haze.apply(this.scene);
    this.cloudShade.dispose();
    this.solidDepth.dispose();
    this.pools.dispose();
    this.boundsObjects.clear();
    this.lights = [];
    this.world.clearEnvironment(this.scene);
    this.world.dispose();
    this.textures.dispose();
  }
}

const sheetOf = new WeakMap<object, CloudSheet | null>(), imageNames = new WeakMap<object, number>();
let imagesNamed = 0;
/** A part drawn in the sky, as the sheet of cloud it is: how high, and where its image lies over the scene. */
function cloudSheet(part: Record<string, unknown>): CloudSheet | null {
  let sheet = sheetOf.get(part);
  if (sheet !== undefined) return sheet;
  const { positions, uvs, image, opacity, horizon } = part as { positions?: number[]; uvs?: number[]; image?: CloudSheet['image']; opacity?: unknown; horizon?: unknown };
  sheet = null;
  if (Array.isArray(positions) && Array.isArray(uvs) && image && typeof image === 'object' && image.pixels) {
    // How far the image moves for a step across the sheet, from two corners that differ along one axis each.
    let perX = 0, perZ = 0;
    for (let i = 1; i < positions.length / 3 && !(perX && perZ); i++) {
      const dx = positions[i * 3] - positions[0], dz = positions[i * 3 + 2] - positions[2];
      if (!perX && Math.abs(dx) > 1e-6 && Math.abs(dz) < 1e-6) perX = (uvs[i * 2] - uvs[0]) / dx;
      if (!perZ && Math.abs(dz) > 1e-6 && Math.abs(dx) < 1e-6) perZ = (uvs[i * 2 + 1] - uvs[1]) / dz;
    }
    if (perX && perZ) {
      sheet = { image, height: Math.abs(positions[1]), origin: [uvs[0] - positions[0] * perX, uvs[1] - positions[2] * perZ], per: [perX, perZ],
        opacity: typeof opacity === 'number' ? opacity : 1, veil: Array.isArray(horizon) && typeof horizon[3] === 'number' ? horizon[3] : 0 };
    }
  }
  sheetOf.set(part, sheet);
  return sheet;
}
/** The sheets of cloud in a frame, lowest last so that it is laid over the higher, and a key that changes when they do. */
function cloudSheets(snapshot: FrameSnapshot): [CloudSheet[], string] {
  const sheets: CloudSheet[] = [];
  const look = (value: unknown, depth: number): void => {
    if (typeof value !== 'object' || value === null || depth > 3) return;
    const part = value as Record<string, unknown>;
    if (part.sky === true && part.primitive === 'mesh') {
      const sheet = cloudSheet(part);
      if (sheet) sheets.push(sheet);
    } else if (part.kind === 'merge' && Array.isArray(part.geometries)) for (const one of part.geometries) look(one, depth + 1);
  };
  for (const object of snapshot.objects) if (object.proceduralGeometry) look(object.proceduralGeometry, 0);
  sheets.sort((a, b) => b.height - a.height);
  const name = (image: object): number => {
    if (!imageNames.has(image)) imageNames.set(image, ++imagesNamed);
    return imageNames.get(image)!;
  };
  return [sheets, sheets.map(sheet => [name(sheet.image), sheet.height, sheet.opacity, sheet.veil].join(' ')).join('|')];
}

