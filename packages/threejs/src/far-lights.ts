import { AdditiveBlending, type BufferGeometry, type IUniform, type Matrix4, ShaderMaterial, Vector2, Vector3, Vector4 } from 'three';

import type { FogLight } from './fog-lights.js';
import { DOME_AIR, domeHazeShader, hazeOpticalDepth, hazePatches, LIGHT_DOMES, mistOpticalDepth } from './haze.js';

export { DOME_AIR, LIGHT_DOMES };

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
 * taken in less and less, as a star is. White and no more, so that a lamp keeps its colour, is not a white dot,
 * and is not bright enough for a picture's bloom to make a ball of it.
 */
export const FAR_LIGHT_MOST = 1;
/**
 * A light too bright for the picture is seen larger, not brighter: its blur is wider by this much of itself for
 * each doubling of its light over the most a pixel holds, and never more than `FAR_LIGHT_WIDER[1]` times as wide.
 * So the near lamps of a town are a little larger than the far ones and soft at the edge, and none is a disc.
 */
export const FAR_LIGHT_WIDER: readonly [number, number] = [0.16, 2];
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

/** How wide a far light's blur is, in pixels, for the light `farLightSeen` would give it were it not held: `peak` is that light before it is held. */
export function farLightBlur(peak: number): number {
  return FAR_LIGHT_BLUR * Math.min(1 + FAR_LIGHT_WIDER[0] * Math.log2(1 + peak / FAR_LIGHT_MOST), FAR_LIGHT_WIDER[1]);
}

/**
 * The air between does not only take light away: most of what haze takes from a beam it sends on nearly the way it
 * was going, and that light arrives round the lamp and not from it. One lamp's is too faint to see in clear air.
 * A thousand close together are a soft light about the middle of a town, and in fog a lamp is more glow than
 * lamp. `FAR_LIGHT_FORWARD` is the share of the light taken that goes on so; `FAR_LIGHT_AUREOLE` how wide the
 * glow is in clear air, in radians, as the width of a bell curve. Thicker air makes it wider, by one more of that
 * width for each time over the light has been scattered, to `FAR_LIGHT_WIDEST` pixels.
 */
export const FAR_LIGHT_FORWARD = 0.5;
export const FAR_LIGHT_AUREOLE = 0.006;
export const FAR_LIGHT_WIDEST = 16;

/**
 * The glow round a far light, in the middle of it, as `farLightSeen` gives the light itself: `depth` is how much
 * air is in the way (its optical depth: the light itself is left `exp(-depth)`). Of the light the air takes, the
 * share sent forward goes on, and is taken from only by what is not sent forward again.
 */
export function farLightAureole(strength: number, far: number, perRadian: number, depth: number): number {
  const wide = Math.min(FAR_LIGHT_AUREOLE * perRadian * (1 + depth), FAR_LIGHT_WIDEST);
  return strength * FAR_LIGHT_FORWARD * (1 - Math.exp(-depth)) * Math.exp(-depth * (1 - FAR_LIGHT_FORWARD)) * perRadian * perRadian / (far * far) / (2 * Math.PI * wide * wide);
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
uniform vec2 constructive3dHazePatches;
uniform float constructive3dHazeBanks;
uniform vec3 constructive3dMist;
varying vec3 vLight;
varying vec3 vGlow;
varying float vWide;
varying float vBlur;
varying float vRadius;
${hazeOpticalDepth}
${hazePatches}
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
  // (Through ground fog that lies in patches one lamp down the street is dimmer than the next.)
  float tau = hazeOpticalDepth(cameraPosition, at.xyz, constructive3dHazeDensity, constructive3dHazeHeight) * hazePatchesIn(cameraPosition, at.xyz, constructive3dHazePatches, constructive3dHazeHeight, constructive3dHazeBanks) + mistOpticalDepth(cameraPosition, at.xyz, constructive3dMist);
  // Lamps are lit by how dark it is out, as windows are.
  vec3 sent = emission * light * lit * perRadian * perRadian / (away * away);
  // A light that faces one way (a window in its wall) sends most straight out, less to the side, none behind.
  if (dot(facing, facing) > 0.0) sent *= max(dot(normalize(mat3(modelMatrix) * facing), normalize(cameraPosition - at.xyz)), 0.0);
  // Near enough for its fixture to be seen as a shape, the shape is what is drawn.
  sent *= 1.0 - smoothstep(${glsl(FAR_LIGHT_NEAR[0])}, ${glsl(FAR_LIGHT_NEAR[1])}, ${glsl(FAR_LIGHT_FIXTURE)} * perRadian / away);
  vLight = sent * exp(-tau) / ${glsl(2 * Math.PI * FAR_LIGHT_BLUR * FAR_LIGHT_BLUR)};
  // Over white it is taken in less and less, with its colour kept: at its brightest its strongest part is the most
  // and the others in proportion, so a sodium lamp stays orange however near it is. And what is over is seen as
  // a wider light and not a brighter one.
  float most = max(vLight.r, max(vLight.g, vLight.b));
  vBlur = ${glsl(FAR_LIGHT_BLUR)} * min(1.0 + ${glsl(FAR_LIGHT_WIDER[0])} * log2(1.0 + most / ${glsl(FAR_LIGHT_MOST)}), ${glsl(FAR_LIGHT_WIDER[1])});
  vLight /= 1.0 + most / ${glsl(FAR_LIGHT_MOST)};
  vRadius = 3.0 * vBlur + 0.5;
  // And the glow round it: the part of what the air took that it sent on forward. One too faint to add to
  // anything, with a great many others, is left out, and the light is then only as large as its point.
  vWide = min(${glsl(FAR_LIGHT_AUREOLE)} * perRadian * (1.0 + tau), ${glsl(FAR_LIGHT_WIDEST)});
  vGlow = sent * ${glsl(FAR_LIGHT_FORWARD)} * (1.0 - exp(-tau)) * exp(-tau * ${glsl(1 - FAR_LIGHT_FORWARD)}) / (6.2831853 * vWide * vWide);
  if (max(vGlow.r, max(vGlow.g, vGlow.b)) < 0.00002) vGlow = vec3(0.0);
  else vRadius = max(vRadius, 2.5 * vWide);
  // It is drawn a fixture's width nearer the eye than it is, so that its own lantern or wall does not hide it.
  seen.xyz *= max(far - ${glsl(2 * FAR_LIGHT_FIXTURE)}, 0.5 * far) / far;
  gl_Position = projectionMatrix * seen;
  // One too faint to tell is not drawn.
  if (most < 0.002 && vGlow.r + vGlow.g + vGlow.b <= 0.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = 2.0 * vRadius;
}`;

const fragment = /* glsl */ `
varying vec3 vLight;
varying vec3 vGlow;
varying float vWide;
varying float vBlur;
varying float vRadius;
void main() {
  vec2 from = (gl_PointCoord - 0.5) * 2.0 * vRadius;
  float out2 = dot(from, from);
  // (The glow goes to nothing at the edge of what is drawn of it, and is not cut off there.)
  vec3 seen = vLight * exp(-out2 / (2.0 * vBlur * vBlur)) + vGlow * max(exp(-out2 / (2.0 * vWide * vWide)) - 0.0439, 0.0);
  gl_FragColor = vec4(seen, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** What the lights are seen through and when they are lit: the scene's haze and mist, and how dark it is out. */
export interface FarLightAir {
  readonly density: IUniform<number>;
  readonly height: IUniform<number>;
  readonly mist: IUniform<Vector3>;
  /** How uneven the haze is over the ground, and the scene's time (`world haze patches`). None: it is even. */
  readonly patches?: IUniform<Vector2>;
  /** And how far it lies in banks (`world haze banks`). None: it does not. */
  readonly banks?: IUniform<number>;
  readonly lit: IUniform<number>;
  /** The picture's width and height in pixels. */
  readonly picture: IUniform<Vector2>;
}

/** The material points with an `emission` are drawn with. `emission` is set on it for each object. */
export function farLightMaterial(air: FarLightAir): ShaderMaterial {
  const material = new ShaderMaterial({
    uniforms: {
      emission: { value: new Vector3(1, 1, 1) }, picture: air.picture, lit: air.lit,
      constructive3dHazeDensity: air.density, constructive3dHazeHeight: air.height, constructive3dHazePatches: air.patches ?? { value: new Vector2() }, constructive3dHazeBanks: air.banks ?? { value: 0 }, constructive3dMist: air.mist,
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

/**
 * How much of a light's strength goes up into the air, for one that shines every way: twice what it sends
 * sideways, since under a lantern's cap most of its light goes down and the pavement sends a part of that back up.
 */
export const DOME_UP = 2;
/** And for a light that faces one way (a window): a quarter of that, since it sends its light over a quarter of the directions and half of those are down. */
export const DOME_FACING = 0.25;
/** How many candela to the square metre one unit of a lamp-lit surface is: the pavement under a street lamp, 2, is 0.15. */
export const LAMP_LUX = 12.5;
/**
 * No glow is taken as narrower than this. The glow is a town's, seen from outside it: the light of many lamps in
 * a great deal of air. A lamp or two close by light the air about them too, but that is the glow round each
 * (`farLightAureole`), and taken as a town a pace across they would light the whole street's air as a town lights
 * its sky.
 */
export const DOME_NARROWEST = 100;

export interface LightDome {
  /** Where its middle is, and how far its lights spread from that (the root of the mean square). */
  at: Vector3;
  spread: number;
  /** The light all its lights send up, red, green and blue. */
  light: Vector3;
}

/**
 * One object's lights as glows, in the object's own space: worked out once for a geometry and kept with it. A few
 * lights, or lights all in one place, are one glow. A whole town in one object is several: its lights are parted
 * into up to `LIGHT_DOMES` groups, each light with the group whose middle it is nearest, so that the bright middle
 * of a town, its works and its houses each light the sky over themselves in their own colour.
 */
function gathered(geometry: BufferGeometry): LightDome[] {
  const kept = geometry.userData.constructive3dDomes as LightDome[] | undefined;
  if (kept) return kept;
  const places = geometry.getAttribute('position'), lights = geometry.getAttribute('light'), facings = geometry.getAttribute('facing');
  if (!places || !lights) return [];
  const count = places.count, up = new Float32Array(count), share = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const faces = facings && (facings.getX(i) !== 0 || facings.getY(i) !== 0 || facings.getZ(i) !== 0);
    share[i] = faces ? DOME_FACING * DOME_UP : DOME_UP;
    up[i] = share[i] * (0.2126 * lights.getX(i) + 0.7152 * lights.getY(i) + 0.0722 * lights.getZ(i));
  }
  // The groups: begun at lights as far from one another as there are, then each light given to the nearest
  // group's middle and the middles found again, a few times over. (Only lights that shine count.)
  const lit: number[] = [];
  for (let i = 0; i < count; i++) if (up[i] > 0) lit.push(i);
  if (!lit.length) return geometry.userData.constructive3dDomes = [];
  const groups = lit.length < 64 ? 1 : LIGHT_DOMES, middles: number[][] = [[places.getX(lit[0]), places.getY(lit[0]), places.getZ(lit[0])]];
  const of = new Int32Array(count), far2 = (i: number, middle: number[]): number => (places.getX(i) - middle[0]) ** 2 + (places.getY(i) - middle[1]) ** 2 + (places.getZ(i) - middle[2]) ** 2;
  while (middles.length < groups) {
    let most = -1, at = lit[0];
    for (const i of lit) { const near = Math.min(...middles.map(middle => far2(i, middle))); if (near > most) { most = near; at = i; } }
    if (!(most > 0)) break;
    middles.push([places.getX(at), places.getY(at), places.getZ(at)]);
  }
  for (let pass = 0; pass < (middles.length > 1 ? 6 : 1); pass++) {
    const sums = middles.map(() => [0, 0, 0, 0]);
    for (const i of lit) {
      let best = 0, least = Infinity;
      for (let g = 0; g < middles.length; g++) { const far = far2(i, middles[g]); if (far < least) { least = far; best = g; } }
      of[i] = best;
      const sum = sums[best];
      sum[0] += up[i] * places.getX(i); sum[1] += up[i] * places.getY(i); sum[2] += up[i] * places.getZ(i); sum[3] += up[i];
    }
    for (let g = 0; g < middles.length; g++) if (sums[g][3] > 0) middles[g] = [sums[g][0] / sums[g][3], sums[g][1] / sums[g][3], sums[g][2] / sums[g][3]];
  }
  const domes = middles.map(middle => ({ at: new Vector3(...middle), spread: 0, light: new Vector3(), whole: 0 }));
  for (const i of lit) {
    const dome = domes[of[i]];
    dome.spread += up[i] * far2(i, middles[of[i]]);
    dome.whole += up[i];
    dome.light.x += share[i] * lights.getX(i); dome.light.y += share[i] * lights.getY(i); dome.light.z += share[i] * lights.getZ(i);
  }
  return geometry.userData.constructive3dDomes = domes.filter(dome => dome.whole > 0).map(({ at, spread, light, whole }) => ({ at, spread: Math.sqrt(spread / whole), light }));
}

const bright = (light: Vector3): number => 0.2126 * light.x + 0.7152 * light.y + 0.0722 * light.z;

/**
 * The glows of a scene's far lights: each object's lights as one or a few, where it stands (`matrix`) and as strong as its
 * `emission` makes them, and then the nearest two made one until there are no more than `most`. Two made one
 * stand at the middle of their light, as wide as both together. None is narrower than `DOME_NARROWEST`.
 */
export function lightDomes(objects: readonly { geometry: BufferGeometry; matrix: Matrix4; emission: Vector3 }[], most = LIGHT_DOMES): LightDome[] {
  const domes: LightDome[] = [];
  for (const { geometry, matrix, emission } of objects) {
    for (const own of gathered(geometry)) {
      const light = own.light.clone().multiply(emission);
      if (bright(light) > 0) domes.push({ at: own.at.clone().applyMatrix4(matrix), spread: own.spread * matrix.getMaxScaleOnAxis(), light });
    }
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
  for (const dome of domes) dome.spread = Math.max(dome.spread, DOME_NARROWEST);
  return domes;
}

/**
 * The air thins upward, so a line of sight that climbs has less and less air to light. The way is taken in
 * parts, each so many times the length in which the air along the line thins by e (`DOME_AIR` over how steeply
 * the line climbs), and each part's air is the mean over it: all the air to a quarter of that length, then less,
 * and past three times it very little.
 */
export const DOME_PARTS: readonly number[] = [0.25, 0.6, 1.1, 1.8, 3];
const partAir = (from: number, to: number): number => (Math.exp(-from) - Math.exp(-to)) / (to - from);
const DOME_PART_AIR: readonly number[] = [...DOME_PARTS.map((to, i) => partAir(i ? DOME_PARTS[i - 1] : 0, to)), Math.exp(-3.7)];

/**
 * How bright the sky is along a line of sight for one glow of strength 1, before the air's density and the
 * eye's exposure: `to` is from the eye to the glow, `way` the line of sight (a unit vector), `spread` the glow's
 * width. The light at a place `r` from the glow is 1 over `r` squared; summed along a part of the line that is
 * the angle that part takes up, seen from the glow, over how near the line passes it (with the glow's width
 * counted into that, so a line through its middle is not without end). Each part counts for as much air as it
 * has (`DOME_PARTS`): along the ground the air is all there and the whole line counts, and straight up only the
 * first kilometre or two does. So a town lights the sky low down toward itself and leaves it dark overhead. An
 * eye over the glow has less air about it too. The sky's shader does the same.
 */
export function domeSeen(to: Vector3, way: Vector3, spread: number, eyeHeight = 0, domeHeight = 0, density = 0, high = 0): number {
  const along = to.dot(way), off = Math.sqrt(Math.max(to.lengthSq() - along * along, 0) + spread * spread);
  const deep = domeDeep(high), reach = deep / Math.max(way.y, 1e-4), nearest = along / reach;
  // (As far into the glow as the eye sees through the haze, and no further: `domeReach`.)
  const seen = domeEdge(to.length(), spread) + domeReach(way, density, eyeHeight, high);
  let from = Math.atan(-along / off), sum = 0;
  for (let k = 0; k <= DOME_PARTS.length; k++) {
    const upTo = Math.min(k < DOME_PARTS.length ? DOME_PARTS[k] * reach : Infinity, seen), end = Math.max(from, Number.isFinite(upTo) ? Math.atan((upTo - along) / off) : Math.PI / 2);
    // (Where the glow is beside the first part and narrow in it, that part's air is the air beside the glow.)
    const air = k === 0 ? DOME_PART_AIR[0] + (Math.exp(-Math.min(Math.max(nearest, 0), DOME_PARTS[0])) - DOME_PART_AIR[0]) * Math.min(1, Math.max(0, 1 - off / (DOME_PARTS[0] * reach))) : DOME_PART_AIR[k];
    sum += air * (end - from);
    from = end;
  }
  return sum / off * Math.exp(-Math.max(eyeHeight - domeHeight, 0) / deep) * domeLeft(to, way, Math.min(Math.max(along, 0), seen), spread, density, eyeHeight, high);
}

/**
 * The same between the eye and a thing `far` off, for the air in front of a hill or a street: the part of the
 * line up to it, and the air taken as it is where the line passes the glow nearest (lines to things on the ground
 * are nearly level, and that is near enough). A surface's shader does the same.
 */
export function domeBefore(to: Vector3, way: Vector3, spread: number, far: number, eyeHeight = 0, domeHeight = 0, density = 0, high = 0): number {
  const along = to.dot(way), off = Math.sqrt(Math.max(to.lengthSq() - along * along, 0) + spread * spread), deep = domeDeep(high);
  // As far as the thing; as far into the glow as the eye sees through the haze (`domeReach`); and, on a line that
  // climbs or comes down, for no more of the way than has all the air there is on that line, at its low end. (An
  // eye over a ground fog looks down a long line of clear air, and only the end of it is in the fog.)
  const seen = Math.min(far, domeEdge(to.length(), spread) + domeReach(way, density, eyeHeight, high), deep / Math.max(way.y, 1e-4));
  const begun = way.y < 0 ? Math.max(seen - deep / Math.max(-way.y, 1e-4), 0) : 0, near = Math.min(Math.max(along, begun), seen);
  const over = Math.max(eyeHeight + near * way.y - domeHeight, 0);
  return (Math.atan((seen - along) / off) + Math.atan((along - begun) / off)) / off * Math.exp(-over / deep) * domeLeft(to, way, near, spread, density, eyeHeight, high);
}

/**
 * The height over which the air that a glow lights thins by e: the scene's haze's own (`world haze height`), and
 * where it has none, or one that is the same at every height, the air's (`DOME_AIR`). A town under a ground fog
 * lights the fog's depth, and not a kilometre and a half of it.
 */
export function domeDeep(high = 0): number { return high > 0 ? high : DOME_AIR; }

/**
 * How much haze is on the way from a place at the height `eyeHeight` along the line `way` for `far`: `density` of it in a unit
 * at height 0, thinning by e in each `high` upward (0: the same at every height).
 */
export function domeHaze(way: Vector3, far: number, density: number, eyeHeight = 0, high = 0): number {
  if (!(high > 0)) return density * far;
  const span = Math.max(-40, way.y * far / high);
  return density * far * Math.exp(Math.min(40, Math.max(-40, -eyeHeight / high))) * (Math.abs(span) < 0.001 ? 1 : (1 - Math.exp(-span)) / span);
}

/**
 * How far along a line the eye sees into the haze: to where there is an optical depth of 1 on the way. A glow's
 * light in the air is counted that far into the glow and no further (`domeSeen`, `domeBefore`: from the nearest of
 * its lights, so a far town is counted whole and is less by the haze before it, `domeLeft`): what the haze sends
 * the eye from beyond it, the haze takes again on the way. So in a fog a town's light is a veil that is whole a few tens of
 * units off and no brighter beyond, and not a light that grows with every unit of the way. A line that climbs out
 * of the haze before then has no end (Infinity), and neither has any line in air with no haze.
 */
export function domeReach(way: Vector3, density: number, eyeHeight = 0, high = 0): number {
  if (!(density > 0)) return Infinity;
  const base = density * (high > 0 ? Math.exp(Math.min(40, Math.max(-40, -eyeHeight / high))) : 1), climb = high > 0 ? way.y / high : 0, part = climb / base;
  if (Math.abs(part) < 0.001) return 1 / base;
  return part >= 1 ? Infinity : -Math.log(1 - part) / climb;
}

/**
 * How much of a glow's light is left when it has come through the air to the eye by way of the place `near` along
 * the line of sight `way` (the place on the counted line nearest the glow, which gives most of what is seen along
 * it). The light goes from the town to that place and from there to the eye, and the haze takes its share on both
 * legs, as much as there is at the heights each goes through (`domeHaze`). In clear air nearly all of it is left
 * over a few kilometres, and in fog none, which is why a far town's glow is not seen from inside a fog.
 *
 * From the town is from the nearest of its lights, and not from its middle: both legs are less by the glow's
 * `spread` (`domeEdge`). So an eye among a town's lights has all of their light in the air about it, however thick the air:
 * the fog of a lit town is lit. And fog a long way from the town has none of it: seen from over a ground fog, a
 * town lights the fog over itself and not the fog over the country round it.
 */
export function domeLeft(to: Vector3, way: Vector3, near: number, spread = 0, density = 0, eyeHeight = 0, high = 0): number {
  const rest = to.clone().addScaledVector(way, -near), off = rest.length();
  return Math.exp(-domeHaze(way, Math.min(near, domeEdge(to.length(), spread)), density, eyeHeight, high)
    - domeHaze(off > 0 ? rest.divideScalar(off) : rest, domeEdge(off, spread), density, eyeHeight + way.y * near, high));
}

/**
 * How far a place `away` from a glow's middle is from the nearest of its lights that count: nothing at the
 * middle, `away` less the glow's `spread` far outside it, and between the two without a step. A town's lights
 * thin out toward its edge and do not stop at a line, so its lit fog has no rim.
 */
export function domeEdge(away: number, spread: number): number { return Math.hypot(away, spread) - spread; }

/**
 * What is left of it along the line straight to the town: what a beam from the nearest of the town's lights
 * would have left at the eye.
 */
export function domeThrough(to: Vector3, density: number, spread = 0, eyeHeight = 0, high = 0): number {
  const away = to.length();
  return Math.exp(-domeHaze(away > 0 ? to.clone().divideScalar(away) : to, domeEdge(away, spread), density, eyeHeight, high));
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
uniform float domeThins;
uniform float domeHigh;
${domeHazeShader('dome', 'domeThins', 'domeHigh')}
vec3 domeGlow(vec3 way) {
  vec3 glow = vec3(0.0);
  float deep = domeHigh > 0.0 ? domeHigh : ${glsl(DOME_AIR)}, reach = deep / max(way.y, 1e-4), sight = domeReach(way);
  for (int i = 0; i < ${LIGHT_DOMES}; i++) {
    if (domeLight[i].r + domeLight[i].g + domeLight[i].b <= 0.0) continue;
    vec3 to = domeAt[i].xyz - cameraPosition;
    float along = dot(to, way), off = sqrt(max(dot(to, to) - along * along, 0.0) + domeAt[i].w * domeAt[i].w);
    // (Each part as far into the glow as the eye sees through the haze, and no further: \`domeReach\`.)
    float seen = domeEdge(length(to), domeAt[i].w) + sight;
    float from = atan(-along / off), end = max(from, atan((min(${glsl(DOME_PARTS[0])} * reach, seen) - along) / off));
    float sum = mix(${glsl(DOME_PART_AIR[0])}, exp(-clamp(along / reach, 0.0, ${glsl(DOME_PARTS[0])})), clamp(1.0 - off / (${glsl(DOME_PARTS[0])} * reach), 0.0, 1.0)) * (end - from);
${DOME_PARTS.slice(1).map((part, k) => `    from = end; end = max(from, atan((min(${glsl(part)} * reach, seen) - along) / off)); sum += ${glsl(DOME_PART_AIR[k + 1])} * (end - from);`).join('\n')}
    sum += ${glsl(DOME_PART_AIR[DOME_PARTS.length])} * max((seen < 1.0e8 ? atan((seen - along) / off) : 1.5707963) - end, 0.0);
    glow += domeLight[i] * sum / off * exp(-max(cameraPosition.y - domeAt[i].y, 0.0) / deep) * domeLeft(to, way, clamp(along, 0.0, seen), domeAt[i].w);
  }
  return glow;
}
`;

/**
 * The far lights of some objects as the map of a town's light for its fog takes them (`fogLights`): each where it
 * stands in the scene, with the light it sends up. That is as the glows take it: `DOME_UP` times its strength,
 * and for one that faces one way `DOME_FACING` of that.
 */
export function fogLightsOf(objects: readonly { geometry: BufferGeometry; matrix: Matrix4; emission: Vector3 }[]): FogLight[] {
  const lights: FogLight[] = [], at = new Vector3();
  for (const { geometry, matrix, emission } of objects) {
    const places = geometry.getAttribute('position'), light = geometry.getAttribute('light'), facings = geometry.getAttribute('facing');
    if (!places || !light) continue;
    for (let i = 0; i < places.count; i++) {
      const up = facings && (facings.getX(i) !== 0 || facings.getY(i) !== 0 || facings.getZ(i) !== 0) ? DOME_FACING * DOME_UP : DOME_UP;
      at.fromBufferAttribute(places, i).applyMatrix4(matrix);
      lights.push({ at: [at.x, at.y, at.z], light: [light.getX(i) * emission.x * up, light.getY(i) * emission.y * up, light.getZ(i) * emission.z * up] });
    }
  }
  return lights;
}
