import { AdditiveBlending, type BufferGeometry, type IUniform, type Matrix4, ShaderMaterial, type Vector2, Vector3, Vector4 } from 'three';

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

/**
 * The glow over a town, from outside it. A town's lamps light the air over it, and from across a valley that is a
 * dome of light standing over the town: brightest low down toward it, fading up the sky and to either side, and
 * the colour of its lamps. It is not the same all round the horizon unless the town is.
 *
 * So the lights a scene draws are gathered into a few glows, each a place, a width and the light it sends up, and
 * the sky adds each one's light as the air along a line of sight scatters it: at a place a distance `r` from the
 * glow the light is its strength over `r` squared, the air scatters `density` of it in each unit of the way and
 * sends it evenly all round, and along a straight line that adds up in closed form (see `domeSeen`).
 */

/** How many glows the sky draws at once. Lights further apart than can be told from the eye's place are still one glow each until there are more than this; then the two nearest each other are made one, and so on. */
export const LIGHT_DOMES = 8;
/**
 * How much of a light's strength goes up into the air, for one that shines every way: twice what it sends
 * sideways, since under a lantern's cap most of its light goes down and the pavement sends a part of that back up.
 */
export const DOME_UP = 2;
/** And for a light that faces one way (a window): a quarter of that, since it sends its light over a quarter of the directions and half of those are down. */
export const DOME_FACING = 0.25;
/** How many candela to the square metre one unit of a lamp-lit surface is: the pavement under a street lamp, 2, is 0.15. */
export const LAMP_LUX = 12.5;
/** The height over which the air that scatters a town's light thins, by e in each. */
export const DOME_AIR = 1500;

export interface LightDome {
  /** Where its middle is, and how far its lights spread from that (the root of the mean square). */
  at: Vector3;
  spread: number;
  /** The light all its lights send up, red, green and blue. */
  light: Vector3;
}

/** One object's lights as a glow, in the object's own space: worked out once for a geometry and kept with it. */
function gathered(geometry: BufferGeometry): LightDome | undefined {
  const kept = geometry.userData.constructive3dDome as LightDome | undefined;
  if (kept) return kept;
  const places = geometry.getAttribute('position'), lights = geometry.getAttribute('light'), facings = geometry.getAttribute('facing');
  if (!places || !lights) return;
  const at = new Vector3(), light = new Vector3(), up: number[] = [];
  let whole = 0;
  for (let i = 0; i < places.count; i++) {
    const faces = facings && (facings.getX(i) !== 0 || facings.getY(i) !== 0 || facings.getZ(i) !== 0);
    const share = faces ? DOME_FACING * DOME_UP : DOME_UP, weight = share * (0.2126 * lights.getX(i) + 0.7152 * lights.getY(i) + 0.0722 * lights.getZ(i));
    up.push(weight);
    whole += weight;
    at.x += weight * places.getX(i); at.y += weight * places.getY(i); at.z += weight * places.getZ(i);
    light.x += share * lights.getX(i); light.y += share * lights.getY(i); light.z += share * lights.getZ(i);
  }
  if (!(whole > 0)) return;
  at.divideScalar(whole);
  let square = 0;
  for (let i = 0; i < places.count; i++) square += up[i] * ((places.getX(i) - at.x) ** 2 + (places.getY(i) - at.y) ** 2 + (places.getZ(i) - at.z) ** 2);
  return geometry.userData.constructive3dDome = { at, spread: Math.sqrt(square / whole), light };
}

const bright = (light: Vector3): number => 0.2126 * light.x + 0.7152 * light.y + 0.0722 * light.z;

/**
 * The glows of a scene's far lights: each object's lights as one, where it stands (`matrix`) and as strong as its
 * `emission` makes them, and then the nearest two made one until there are no more than `most`. Two made one
 * stand at the middle of their light, as wide as both together.
 */
export function lightDomes(objects: readonly { geometry: BufferGeometry; matrix: Matrix4; emission: Vector3 }[], most = LIGHT_DOMES): LightDome[] {
  const domes: LightDome[] = [];
  for (const { geometry, matrix, emission } of objects) {
    const own = gathered(geometry);
    if (!own) continue;
    const light = own.light.clone().multiply(emission);
    if (bright(light) > 0) domes.push({ at: own.at.clone().applyMatrix4(matrix), spread: own.spread * matrix.getMaxScaleOnAxis(), light });
  }
  while (domes.length > most) {
    let a = 0, b = 1, least = Infinity;
    for (let i = 0; i < domes.length; i++) for (let j = i + 1; j < domes.length; j++) {
      const far = domes[i].at.distanceToSquared(domes[j].at);
      if (far < least) { least = far; a = i; b = j; }
    }
    const one = domes[a], other = domes[b], p = bright(one.light), q = bright(other.light), at = one.at.clone().multiplyScalar(p).addScaledVector(other.at, q).divideScalar(p + q);
    const spread = Math.sqrt((p * (one.spread ** 2 + one.at.distanceToSquared(at)) + q * (other.spread ** 2 + other.at.distanceToSquared(at))) / (p + q));
    domes[a] = { at, spread, light: one.light.clone().add(other.light) };
    domes.splice(b, 1);
  }
  return domes;
}

/**
 * How bright the sky is along a line of sight for one glow of strength 1, before the air's density and the
 * eye's exposure: `to` is from the eye to the glow, `way` the line of sight (a unit vector), `spread` the glow's
 * width. The light at a place `r` from the glow is 1 over `r` squared; summed along the line from the eye, that is
 * (a quarter turn plus the angle the glow is past the eye, seen from where the line passes nearest it) over how
 * near the line passes, with the glow's width counted into that so a line through its middle is not without end.
 * And less by how high over the glow the line passes it, as the air thins. The sky's shader does the same.
 */
export function domeSeen(to: Vector3, way: Vector3, spread: number, eyeHeight = 0, domeHeight = 0): number {
  const along = to.dot(way), off = Math.sqrt(Math.max(to.lengthSq() - along * along, 0) + spread * spread);
  const over = Math.max(eyeHeight + Math.max(along, 0) * way.y - domeHeight, 0);
  return (Math.PI / 2 + Math.atan(along / off)) / off * Math.exp(-over / DOME_AIR);
}

/** The glows as the sky's shader takes them: a place and width each, and the light, less by `scale`; the rest are nothing. */
export function domeUniforms(domes: readonly LightDome[], scale: number, at: Vector4[], light: Vector3[]): void {
  for (let i = 0; i < at.length; i++) {
    const dome = domes[i];
    if (dome) { at[i].set(dome.at.x, dome.at.y, dome.at.z, dome.spread); light[i].copy(dome.light).multiplyScalar(scale); }
    else { at[i].set(0, 0, 0, 1); light[i].set(0, 0, 0); }
  }
}

/** The sky shader's part: the light of the scene's glows along a line of sight. */
export const domeGlow = /* glsl */ `
uniform vec4 domeAt[${LIGHT_DOMES}];
uniform vec3 domeLight[${LIGHT_DOMES}];
vec3 domeGlow(vec3 way) {
  vec3 glow = vec3(0.0);
  for (int i = 0; i < ${LIGHT_DOMES}; i++) {
    if (domeLight[i].r + domeLight[i].g + domeLight[i].b <= 0.0) continue;
    vec3 to = domeAt[i].xyz - cameraPosition;
    float along = dot(to, way), off = sqrt(max(dot(to, to) - along * along, 0.0) + domeAt[i].w * domeAt[i].w);
    float over = max(cameraPosition.y + max(along, 0.0) * way.y - domeAt[i].y, 0.0);
    glow += domeLight[i] * (1.5707963 + atan(along / off)) / off * exp(-over / ${glsl(DOME_AIR)});
  }
  return glow;
}
`;
