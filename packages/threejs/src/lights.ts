import { DIPPED_CUT, type LightSnapshot } from '@constructive-3d/core';
import {
  AmbientLight, DataTexture, DataUtils, DirectionalLight, Group, HalfFloatType, HemisphereLight, LinearFilter, MathUtils, Matrix4, PointLight, RGBAFormat, ShaderChunk, Sphere, SpotLight,
  Vector3,
} from 'three';

export type AuthoredLight = AmbientLight | HemisphereLight | DirectionalLight | PointLight | SpotLight | AreaLight;
type ShadowLight = DirectionalLight | PointLight | SpotLight;

export class AreaLight extends Group {
  readonly samples = Array.from({ length: 4 }, () => new SpotLight());

  constructor() {
    super();
    for (const sample of this.samples) {
      sample.angle = Math.PI / 2 - 0.001;
      sample.penumbra = 1;
      this.add(sample, sample.target);
    }
  }

  dispose(): void {
    for (const sample of this.samples) sample.dispose();
  }
}

/**
 * How strong a dipped beam is toward a place in its cone: `x` and `y` from -1 to 1 across it (as tangents, `y` up),
 * `cone` its half-angle in degrees. 1 is its strongest.
 *
 * A headlamp lights a road that lies nearly edge-on to it. The road `d` ahead of a lamp `h` up is lit by
 * `I sin³(a) / h²`, `a` being how far below level the lamp looks there (`tan(a) = h / d`): to light the road evenly
 * a beam must be stronger toward the level as `1 / sin³(a)`. So a dipped beam is that, up to its strongest a few
 * degrees under the level line, and there it stops: above the line there is next to nothing, so that it does not
 * shine in the eyes of whoever is coming. Beyond where its strongest part lands the road grows darker by degrees.
 * It is narrow where it is strong (14 degrees to either side) and wide near the car (28), and it fades to nothing
 * before the edge of its cone on every side, so the cone's own edge is never seen.
 */
export function dippedBeam(x: number, y: number, cone: number): number {
  const reach = Math.tan(cone * Math.PI / 180), degrees = 180 / Math.PI;
  const below = (Math.atan(DIPPED_CUT * reach) - Math.atan(y * reach)) * degrees, across = Math.atan(x * reach) * degrees;
  const step = (a: number, b: number, v: number): number => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const full = 4.5, down = Math.max(below, full), fall = (Math.sin(full / degrees) / Math.sin(Math.min(89, down) / degrees)) ** 3;
  const wide = 14 + 14 * step(2, 12, below), sides = 0.88 * Math.exp(-((across / wide) ** 2)) + 0.12 * Math.exp(-((across / 36) ** 2));
  const lit = step(0, 0.9, below) * fall * sides, glare = 0.006 * Math.exp(-((across / 30) ** 2)) * step(-12, 0, below);
  return Math.max(lit, below < 0.9 ? glare : 0) * (1 - step(0.8, 1, Math.hypot(x, y))) * (1 - step(0.7, 1, Math.abs(x)));
}
/**
 * A patterned spot's picture is drawn a little wider than its cone. three lights what is in a spot's cone but
 * outside its picture at full strength, and a cone that only just touches the picture's edge leaves slivers there.
 */
const PATTERN_SPREAD = 1.05;
/**
 * What of a dipped beam lights the air before it: its strong part, as a plain soft spot. Its middle is 4.5 degrees
 * under the beam's level line and it is 14 degrees to its edge, the rest of the cone being too faint to see in haze.
 */
export function dippedGlow(aim: Vector3, cone: number): { aim: Vector3; cone: number; penumbra: number } {
  const up = new Vector3(0, 1, 0).addScaledVector(aim, -aim.y);
  if (up.lengthSq() < 1e-9) return { aim, cone, penumbra: 1 };
  const lift = Math.atan(DIPPED_CUT * Math.tan(cone * Math.PI / 180)) - 4.5 * Math.PI / 180;
  return { aim: aim.clone().multiplyScalar(Math.cos(lift)).addScaledVector(up.normalize(), Math.sin(lift)).normalize(), cone: 14, penumbra: 1 };
}
// three lights whatever is in a spot's cone but outside its picture (nearer than the picture begins, or past its
// edge) at the light's full strength. A patterned beam gives no light there: its picture is all the light it has.
const OUTSIDE = 'directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;';
if (ShaderChunk.lights_fragment_begin.includes(OUTSIDE)) ShaderChunk.lights_fragment_begin = ShaderChunk.lights_fragment_begin.replace(OUTSIDE, 'directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : vec3( 0.0 );');
const beams = new Map<number, DataTexture>();
/** The picture of a dipped beam that a spot light of that cone is given to shine through. */
function dippedMap(cone: number): DataTexture {
  const key = Math.round(cone * 10), made = beams.get(key);
  if (made) return made;
  const size = 384, data = new Uint16Array(size * size * 4), one = DataUtils.toHalfFloat(1), wider = Math.tan(cone * PATTERN_SPREAD * Math.PI / 180) / Math.tan(cone * Math.PI / 180);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const v = DataUtils.toHalfFloat(dippedBeam(((i + 0.5) / size * 2 - 1) * wider, ((j + 0.5) / size * 2 - 1) * wider, cone)), at = (j * size + i) * 4;
    data[at] = data[at + 1] = data[at + 2] = v; data[at + 3] = one;
  }
  const map = new DataTexture(data, size, size, RGBAFormat, HalfFloatType);
  map.magFilter = map.minFilter = LinearFilter;
  map.needsUpdate = true;
  beams.set(key, map);
  return map;
}

export function isAuthoredLight(object: unknown): object is AuthoredLight {
  return object instanceof AmbientLight || object instanceof HemisphereLight || object instanceof DirectionalLight ||
    object instanceof PointLight || object instanceof SpotLight || object instanceof AreaLight;
}

export function applyLight(light: AuthoredLight, sample: LightSnapshot, worldMatrix: Matrix4): void {
  light.position.fromArray(sample.position);
  light.visible &&= sample.enabled;
  if (light instanceof AreaLight) {
    const z = new Vector3(...sample.direction).negate().normalize();
    if (!z.lengthSq()) z.set(0, 0, 1);
    const x = new Vector3().setFromMatrixColumn(worldMatrix, 1).cross(z).normalize();
    if (!x.lengthSq()) x.set(Math.abs(z.x) < 0.9 ? 1 : 0, Math.abs(z.x) < 0.9 ? 0 : 1, 0).cross(z).normalize();
    const y = z.clone().cross(x);
    light.matrixWorld.makeBasis(x, y, z).setPosition(light.position);
    return;
  }
  light.color.setRGB(...sample.color);
  light.intensity = sample.intensity;
  if (light instanceof HemisphereLight) {
    light.groundColor.setRGB(...(sample.groundColor ?? [0, 0, 0]));
    light.matrixWorld.setPosition(0, 1, 0);
  }
  if (light instanceof PointLight || light instanceof SpotLight) light.distance = sample.range ?? 0;
  if (light instanceof SpotLight) {
    light.angle = MathUtils.degToRad(Math.max(0.001, sample.coneAngle ?? 60));
    light.penumbra = sample.penumbra ?? 0;
    // A beam with a pattern shines through a picture of it (which three draws only for a light that casts shadows).
    light.map = sample.pattern === 'dipped' ? dippedMap(sample.coneAngle ?? 60) : null;
    light.shadow.focus = light.map ? PATTERN_SPREAD : 1;
    // (And from close to the lamp: what is nearer than the picture begins would be lit at full strength too.)
    if (light.map && light.shadow.camera.near > 0.02) {
      light.shadow.camera.near = 0.02;
      light.shadow.camera.updateProjectionMatrix();
    }
  }
  if (light instanceof SpotLight || light instanceof DirectionalLight) {
    light.target.position.fromArray(sample.direction).add(light.position);
    light.target.updateMatrixWorld();
  }
}

export function applyLightShadow(light: AuthoredLight, sample: LightSnapshot, bounds: Sphere | undefined,
  enabled: boolean, mapSize?: number): void {
  const casts = enabled && light.visible && !!sample.shadow?.enabled;
  const softness = sample.shadow?.softness ?? 0;
  if (light instanceof AreaLight) {
    const [width, height] = sample.size ?? [1, 1];
    for (const [i, emitter] of light.samples.entries()) {
      if (casts && i !== 0) {
        if (emitter.parent) light.remove(emitter, emitter.target);
        continue;
      }
      if (!emitter.parent) light.add(emitter, emitter.target);
      emitter.position.set(casts ? 0 : (i % 2 ? 1 : -1) * width / 4,
        casts ? 0 : (i < 2 ? 1 : -1) * height / 4, 0);
      emitter.target.position.copy(emitter.position).z = -1;
      emitter.color.setRGB(...sample.color);
      emitter.intensity = sample.intensity * width * height / (casts ? 1 : light.samples.length);
    }
    light.updateMatrixWorld(true);
    fitShadow(light.samples[0], casts, Math.min(width, height) / 4, bounds, mapSize, true);
  } else if (light instanceof DirectionalLight || light instanceof SpotLight || light instanceof PointLight) {
    if (casts && bounds && light instanceof DirectionalLight) light.target.position.fromArray(sample.direction).add(light.position);
    fitShadow(light, casts, softness, bounds, mapSize);
  }
}

function fitShadow(light: ShadowLight, casts: boolean, softness: number, bounds: Sphere | undefined,
  mapSize?: number, areaSample = false): void {
  light.castShadow = casts;
  if (!casts || !bounds) return;
  const { shadow } = light;
  if (mapSize !== undefined && shadow.mapSize.x !== mapSize) {
    shadow.map?.dispose();
    shadow.map = null;
    shadow.mapSize.setScalar(mapSize);
  }
  const radius = Math.max(0.01, bounds.radius);
  shadow.bias = -0.0005;
  shadow.normalBias = 0.002 * radius;
  if (light instanceof DirectionalLight) {
    const direction = light.target.position.clone().sub(light.position).normalize();
    const camera = light.shadow.camera;
    camera.left = camera.bottom = -radius;
    camera.right = camera.top = radius;
    camera.near = radius * 0.01;
    camera.far = radius * 4;
    const eye = bounds.center.clone().addScaledVector(direction, -radius * 2);
    light.matrixWorld.setPosition(eye);
    light.target.position.copy(bounds.center);
    light.target.updateMatrixWorld();
    shadow.radius = Math.tan(MathUtils.degToRad(Math.min(softness, 179) / 2)) * shadow.mapSize.x / 2;
    camera.updateProjectionMatrix();
  } else {
    const position = new Vector3().setFromMatrixPosition(light.matrixWorld);
    const distance = Math.max(position.distanceTo(bounds.center), 0.05);
    shadow.camera.far = light.distance || distance + radius;
    shadow.camera.near = Math.min(light instanceof SpotLight && light.map ? 0.02 : 0.05, shadow.camera.far / 10);
    if (light instanceof SpotLight) {
      // (A shadow is a picture taken from the light, and a picture cannot take in a half-space: a spot wider than
      // 75 degrees from its axis has its shadows inside that, and lights what is outside it unshadowed.)
      light.shadow.focus = Math.min(light.map ? PATTERN_SPREAD : 1, 75 / MathUtils.radToDeg(light.angle));
      const frustumWidthPerMetre = 2 * Math.tan(light.angle * light.shadow.focus);
      const texel = distance * frustumWidthPerMetre / shadow.mapSize.x;
      const referenceMapSize = 512;
      const referenceTexel = distance * frustumWidthPerMetre / referenceMapSize;
      const { far } = shadow.camera;
      const biasMapSize = softness === 0 ? Math.max(referenceMapSize, shadow.mapSize.x) : referenceMapSize;
      shadow.normalBias = Math.min(2 * far * frustumWidthPerMetre / biasMapSize, 0.01 * far);
      shadow.bias = -1e-7;
      const referenceBlur = Math.max(referenceTexel, shadow.normalBias - 2 * referenceTexel);
      const bilinearMargin = 2 * texel;
      const maxSoftness = areaSample ? referenceBlur : Math.max(0, Math.min(referenceBlur, shadow.normalBias - bilinearMargin));
      shadow.radius = Math.min(softness, maxSoftness) / texel;
    } else {
      shadow.radius = softness * shadow.mapSize.x / distance;
    }
    shadow.camera.updateProjectionMatrix();
  }
}
