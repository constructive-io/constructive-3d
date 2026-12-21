import { AdditiveBlending, type IUniform, ShaderMaterial, type Vector2, Vector3 } from 'three';

import { hazeOpticalDepth, mistOpticalDepth } from './haze.js';

/**
 * Lights seen from far off. A lamp a kilometre away lights nothing the eye can see, and its lantern is smaller
 * than a pixel: a shape that small is drawn or missed by chance, and at the brightness it is given to look right
 * close by it would be nothing if it were drawn. But a lamp is not seen by its shape. All the light it sends the
 * eye arrives in one point of the picture, however far off it is, and that is how a town across a valley is seen:
 * as points, long after its houses are lost.
 *
 * So points drawn with an `emission` are lights: each sends the eye its strength over the square of how far off it
 * is, through whatever haze and mist is in the way, and that light is put in the picture as a lens puts a point,
 * in a blur a pixel or so across. One with a `normal` is a flat thing that glows (a window): it sends most straight
 * out from its face, less to the side by the cosine of the angle, and nothing behind. One without shines all ways. Nothing else is worked out for them, and thousands are one thing to draw.
 */

/** How wide the blur a point of light is drawn in, in pixels: the same as a star's. */
export const FAR_LIGHT_BLUR = 0.7;
/**
 * How bright the middle of a far light is at most, in its strongest part of red, green and blue: over that it is
 * taken in less and less, as a star is. Little over white, so that a lamp keeps its colour and is not a white dot.
 */
export const FAR_LIGHT_MOST = 1.2;
/**
 * Half the width of the thing a light is in (a lantern, a window), in units. Once that is wider than a pixel or
 * two the thing itself is seen, and is drawn as a shape, so the point fades out as it comes that near: at full
 * strength where the fixture is under `FAR_LIGHT_NEAR[0]` pixels in radius, gone by `FAR_LIGHT_NEAR[1]`.
 */
export const FAR_LIGHT_FIXTURE = 0.15;
export const FAR_LIGHT_NEAR: readonly [number, number] = [1, 2];

/**
 * The light of one far light in the middle pixel of its blur, in the units a surface's brightness is in: `strength`
 * is its radiant intensity (what a light of the scene has as its `intensity`), `far` how far off it is in units,
 * `perRadian` how many pixels of the picture a radian takes, `through` how much of its light the air lets by.
 * (Its light at the eye is its strength over the distance squared; a pixel takes in one over `perRadian` squared
 * of solid angle, so that light is as bright as a surface filling the pixel at their product, and the blur shares
 * that out.) The shader's reckoning, for tests and for working out what a scene will show.
 */
export function farLightSeen(strength: number, far: number, perRadian: number, through = 1): number {
  const near = FAR_LIGHT_FIXTURE * perRadian / far, edge = Math.min(1, Math.max(0, (near - FAR_LIGHT_NEAR[0]) / (FAR_LIGHT_NEAR[1] - FAR_LIGHT_NEAR[0])));
  const whole = strength * through * perRadian * perRadian / (far * far) * (1 - edge * edge * (3 - 2 * edge));
  const peak = whole / (2 * Math.PI * FAR_LIGHT_BLUR * FAR_LIGHT_BLUR);
  return peak / (1 + peak / FAR_LIGHT_MOST);
}

const glsl = (value: number): string => Number.isInteger(value) ? value + '.0' : String(value);

const vertex = /* glsl */ `
attribute vec3 light;
attribute vec3 facing;
uniform vec3 emission;
uniform vec2 picture;
uniform float lit;
uniform float constructive3dHazeDensity;
uniform float constructive3dHazeHeight;
uniform vec3 constructive3dMist;
varying vec3 vLight;
varying float vRadius;
${hazeOpticalDepth}
${mistOpticalDepth}
void main() {
  vec4 at = modelMatrix * vec4(position, 1.0);
  vec4 seen = viewMatrix * at;
  float far = max(length(seen.xyz), 1e-3);
  // How many pixels a radian takes in the middle of the picture. (A picture with no perspective has no such
  // thing: there a light is drawn as if it were a hundred units off.)
  bool flat_ = projectionMatrix[3][3] > 0.5;
  float perRadian = flat_ ? projectionMatrix[1][1] * picture.y * 50.0 : projectionMatrix[1][1] * picture.y * 0.5;
  float away = flat_ ? 100.0 : far;
  float tau = hazeOpticalDepth(cameraPosition, at.xyz, constructive3dHazeDensity, constructive3dHazeHeight) + mistOpticalDepth(cameraPosition, at.xyz, constructive3dMist);
  // Lamps are lit by how dark it is out, as windows are.
  vec3 whole = emission * light * lit * exp(-tau) * perRadian * perRadian / (away * away);
  // A light that faces one way (a window in its wall) sends most straight out, less to the side, none behind.
  if (dot(facing, facing) > 0.0) whole *= max(dot(normalize(mat3(modelMatrix) * facing), normalize(cameraPosition - at.xyz)), 0.0);
  // Near enough for its fixture to be seen as a shape, the shape is what is drawn.
  whole *= 1.0 - smoothstep(${glsl(FAR_LIGHT_NEAR[0])}, ${glsl(FAR_LIGHT_NEAR[1])}, ${glsl(FAR_LIGHT_FIXTURE)} * perRadian / away);
  vLight = whole / ${glsl(2 * Math.PI * FAR_LIGHT_BLUR * FAR_LIGHT_BLUR)};
  vRadius = ${glsl(3 * FAR_LIGHT_BLUR + 0.5)};
  // It is drawn a fixture's width nearer the eye than it is, so that its own lantern or wall does not hide it.
  seen.xyz *= max(far - ${glsl(2 * FAR_LIGHT_FIXTURE)}, 0.5 * far) / far;
  gl_Position = projectionMatrix * seen;
  // One too faint to tell is not drawn.
  if (max(vLight.r, max(vLight.g, vLight.b)) < 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = 2.0 * vRadius;
}`;

const fragment = /* glsl */ `
varying vec3 vLight;
varying float vRadius;
void main() {
  vec2 from = (gl_PointCoord - 0.5) * 2.0 * vRadius;
  vec3 seen = vLight * exp(-dot(from, from) / ${glsl(2 * FAR_LIGHT_BLUR * FAR_LIGHT_BLUR)});
  // Over white it is taken in less and less, with its colour kept: at its brightest its strongest part is the most
  // and the others in proportion, so a sodium lamp stays orange however near it is.
  gl_FragColor = vec4(seen / (1.0 + max(seen.r, max(seen.g, seen.b)) / ${glsl(FAR_LIGHT_MOST)}), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** What the lights are seen through and when they are lit: the scene's haze and mist, and how dark it is out. */
export interface FarLightAir {
  readonly density: IUniform<number>;
  readonly height: IUniform<number>;
  readonly mist: IUniform<Vector3>;
  readonly lit: IUniform<number>;
  /** The picture's width and height in pixels. */
  readonly picture: IUniform<Vector2>;
}

/** The material points with an `emission` are drawn with. `emission` is set on it for each object. */
export function farLightMaterial(air: FarLightAir): ShaderMaterial {
  const material = new ShaderMaterial({
    uniforms: {
      emission: { value: new Vector3(1, 1, 1) }, picture: air.picture, lit: air.lit,
      constructive3dHazeDensity: air.density, constructive3dHazeHeight: air.height, constructive3dMist: air.mist,
    },
    vertexShader: vertex, fragmentShader: fragment, blending: AdditiveBlending, transparent: true, depthWrite: false,
  });
  return material;
}
