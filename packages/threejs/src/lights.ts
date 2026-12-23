import { DIPPED_CUT, type LightSnapshot } from '@constructive-3d/core';
import {
  AmbientLight, DirectionalLight, Group, HemisphereLight, MathUtils, Matrix4, PointLight, ShaderChunk, Sphere, SpotLight,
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
 * before the edge of its cone on every side, so the cone's own edge is never seen: by degrees to the sides
 * (from `DIPPED_ASIDE` degrees across), and by degrees under the lamp, where the car's own front is in the way
 * (from `DIPPED_NEAR` degrees below the level: the road is lit from a pace ahead of the lamp, and fully from two).
 */
export const DIPPED_ASIDE = [26, 45] as const, DIPPED_NEAR = [36, 60] as const;
export function dippedBeam(x: number, y: number, cone: number): number {
  const reach = Math.tan(cone * Math.PI / 180), degrees = 180 / Math.PI;
  const below = (Math.atan(DIPPED_CUT * reach) - Math.atan(y * reach)) * degrees, across = Math.atan(x * reach) * degrees;
  const step = (a: number, b: number, v: number): number => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  const full = 4.5, down = Math.max(below, full), fall = (Math.sin(full / degrees) / Math.sin(Math.min(89, down) / degrees)) ** 3;
  const wide = 14 + 14 * step(2, 12, below), sides = 0.88 * Math.exp(-((across / wide) ** 2)) + 0.12 * Math.exp(-((across / 36) ** 2));
  const lit = step(0, 0.9, below) * fall * sides, glare = 0.006 * Math.exp(-((across / 30) ** 2)) * step(-12, 0, below);
  // (How far below the level that way looks, whichever side it is to: its sine.)
  const cut = Math.atan(DIPPED_CUT * reach), steep = (Math.sin(cut) - y * reach * Math.cos(cut)) / Math.hypot(1, x * reach, y * reach);
  const soft = (1 - step(DIPPED_ASIDE[0], DIPPED_ASIDE[1], Math.abs(across))) * (1 - step(Math.sin(DIPPED_NEAR[0] / degrees), Math.sin(DIPPED_NEAR[1] / degrees), steep));
  return Math.max(lit, below < 0.9 ? glare : 0) * soft * (1 - step(0.8, 1, Math.hypot(x, y))) * (1 - step(0.7, 1, Math.abs(x)));
}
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
/**
 * The same working in a shader, for a spot that says it is a dipped beam: `c3dDippedBeam(toward, axis, coneCos)`,
 * `toward` the way from the lamp to the place lit and `axis` the way the beam points, both as the eye sees them.
 *
 * It is worked out for each place lit and not looked up in a picture of the beam. A picture is one more texture for
 * every lamp and a renderer has sixteen to a surface, so a street of cars could not all have dipped beams; and it
 * was drawn only for a lamp that cast shadows.
 */
export const dippedBeamShader = /* glsl */ `
float c3dDippedBeam(vec3 toward, vec3 axis, float coneCos) {
  float ahead = dot(toward, axis);
  vec3 up = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz;
  up -= axis * dot(up, axis);
  // (A beam that points straight up or down has no level line: it shines plain.)
  if (dot(up, up) < 1.0e-8) return 1.0;
  if (ahead <= 0.0) return 0.0;
  up = normalize(up);
  const float degrees = 57.29577951;
  float reach = sqrt(max(1.0 - coneCos * coneCos, 0.0)) / max(coneCos, 1.0e-4);
  float tx = dot(toward, cross(axis, up)) / ahead, ty = dot(toward, up) / ahead;
  float below = (atan(${DIPPED_CUT.toFixed(3)} * reach) - atan(ty)) * degrees, across = atan(tx) * degrees;
  float fall = sin(4.5 / degrees) / sin(min(89.0, max(below, 4.5)) / degrees);
  float wide = 14.0 + 14.0 * smoothstep(2.0, 12.0, below);
  float sides = 0.88 * exp(-(across / wide) * (across / wide)) + 0.12 * exp(-(across / 36.0) * (across / 36.0));
  float lit = smoothstep(0.0, 0.9, below) * fall * fall * fall * sides;
  float glare = 0.006 * exp(-(across / 30.0) * (across / 30.0)) * smoothstep(-12.0, 0.0, below);
  float cut = atan(${DIPPED_CUT.toFixed(3)} * reach), steep = (sin(cut) - ty * cos(cut)) / sqrt(1.0 + tx * tx + ty * ty);
  float soft = (1.0 - smoothstep(${DIPPED_ASIDE[0].toFixed(1)}, ${DIPPED_ASIDE[1].toFixed(1)}, abs(across))) * (1.0 - smoothstep(${Math.sin(DIPPED_NEAR[0] * Math.PI / 180).toFixed(4)}, ${Math.sin(DIPPED_NEAR[1] * Math.PI / 180).toFixed(4)}, steep));
  return max(lit, below < 0.9 ? glare : 0.0) * soft * (1.0 - smoothstep(0.8, 1.0, length(vec2(tx, ty)) / max(reach, 1.0e-4))) * (1.0 - smoothstep(0.7, 1.0, abs(tx) / max(reach, 1.0e-4)));
}
`;
// A spot says it is a dipped beam by how its light falls away with distance: three has that as a number to each
// spot, 2 for every light there is, and a dipped beam has it as -2. So the working is three's own for every other
// light, and no light needs a texture or a shadow to have a pattern.
const SPOT = 'void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {';
const SPOT_CONE = 'float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );';
const SPOT_FAR = 'getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay )';
if ([SPOT, SPOT_CONE, SPOT_FAR].every(text => ShaderChunk.lights_pars_begin.includes(text)) && !ShaderChunk.lights_pars_begin.includes('c3dDippedBeam')) {
  ShaderChunk.lights_pars_begin = ShaderChunk.lights_pars_begin
    .replace(SPOT, dippedBeamShader + SPOT)
    .replace(SPOT_CONE, SPOT_CONE + '\n\t\tif ( spotLight.decay < 0.0 ) spotAttenuation *= c3dDippedBeam( - light.direction, - spotLight.direction, spotLight.coneCos );')
    .replace(SPOT_FAR, 'getDistanceAttenuation( lightDistance, spotLight.distance, abs( spotLight.decay ) )');
}
/**
 * How much of a dipped beam's strength goes toward a place: its pattern that way, and the soft edge of its cone.
 * An eye that stands above the beam's level line has only its glare, as with a car's dipped lamps.
 */
export function dippedToward(light: SpotLight, place: Vector3): number {
  const from = new Vector3().setFromMatrixPosition(light.matrixWorld), axis = new Vector3().setFromMatrixPosition(light.target.matrixWorld).sub(from).normalize();
  const toward = place.clone().sub(from).normalize(), ahead = toward.dot(axis), edge = Math.cos(light.angle), soft = Math.cos(light.angle * (1 - light.penumbra));
  if (ahead <= edge) return 0;
  const t = soft > edge ? Math.min(1, (ahead - edge) / (soft - edge)) : 1, up = new Vector3(0, 1, 0).addScaledVector(axis, -axis.y);
  if (up.lengthSq() < 1e-8) return t * t * (3 - 2 * t);
  up.normalize();
  const reach = Math.tan(light.angle);
  return t * t * (3 - 2 * t) * dippedBeam(toward.dot(new Vector3().crossVectors(axis, up)) / ahead / reach, toward.dot(up) / ahead / reach, light.angle * 180 / Math.PI);
}
/** Whether a spot is a dipped beam: what its `decay` says (see above). */
export const isDipped = (light: unknown): boolean => light instanceof SpotLight && light.decay < 0;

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
  if (light instanceof PointLight || light instanceof SpotLight) {
    light.distance = sample.range ?? 0;
    // How far the eye gets used to it (`lampLightAt`): a lamp that says 0 is one to be seen, not to see by.
    light.userData.constructive3dEye = sample.eye ?? 1;
    // And how much of what it gives the ground the ground gives back (the map of `Constructive3DLampPools`).
    light.userData.constructive3dBounce = sample.bounce ?? 0;
  }
  if (light instanceof SpotLight) {
    light.angle = MathUtils.degToRad(Math.max(0.001, sample.coneAngle ?? 60));
    light.penumbra = sample.penumbra ?? 0;
    // A dipped beam says so by its decay, and the shader works its pattern out (`dippedBeamShader`).
    light.decay = sample.pattern === 'dipped' ? -2 : 2;
    light.map = null;
    light.shadow.focus = 1;
    // (Its shadows begin close to the lamp, which is set into the bodywork.)
    if (light.decay < 0 && light.shadow.camera.near > 0.02) {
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
    shadow.camera.near = Math.min(isDipped(light) ? 0.02 : 0.05, shadow.camera.far / 10);
    if (light instanceof SpotLight) {
      // (A shadow is a picture taken from the light, and a picture cannot take in a half-space: a spot wider than
      // 75 degrees from its axis has its shadows inside that, and lights what is outside it unshadowed.)
      light.shadow.focus = Math.min(1, 75 / MathUtils.radToDeg(light.angle));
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
