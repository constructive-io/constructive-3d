import type { Vec3, WorldSnapshot } from '@constructive-3d/core';
import { type FogLights, fogGlowShader, fogShare } from './fog-lights.js';
import { gridNumberShader } from './grid-number.js';
import { HAZE_WISP_REACH, hazeWispsShader } from './haze-wisps.js';
import { LAMP_GLOWS, lampGlowShader } from './lamp-glow.js';
import { RAIN_VEIL } from './rain.js';
import { ClampToEdgeWrapping, Color, DataTexture, FloatType, FogExp2, LinearFilter, LinearMipmapLinearFilter, type Material, RGBAFormat, type Scene, type Texture, Vector2, Vector3, Vector4 } from 'three';

/** How many glows the sky draws at once. Lights further apart than can be told from the eye's place are still one glow each until there are more than this; then the two nearest each other are made one, and so on. */
export const LIGHT_DOMES = 8;
/** The height over which the air that scatters a town's light thins, by e in each. */
export const DOME_AIR = 1500;
/**
 * For a shader that draws the glows: how much haze is on the way from a height along a line for so far (the haze
 * is `thins` in a unit at height 0 and thins by e in each `high` upward, or not at all where that is 0), and how
 * far along a line the eye sees into it: to an optical depth of 1, or without end where the line climbs out of
 * the haze before that; and how much of a glow's light is left at the eye from the place on a line that is `near`
 * along it. `domeHaze`, `domeReach` and `domeLeft` are the same in numbers.
 */
export const domeHazeShader = (name: string, thins: string, high: string): string => /* glsl */ `
float ${name}Haze(float from, vec3 way, float far) {
  float column = far;
  if (${high} > 0.0) {
    float span = max(way.y * far / ${high}, -40.0);
    column *= exp(clamp(-from / ${high}, -40.0, 40.0)) * (abs(span) < 0.001 ? 1.0 : (1.0 - exp(-span)) / span);
  }
  return ${thins} * column;
}
float ${name}Reach(vec3 way) {
  if (${thins} <= 0.0) return 1.0e9;
  float base = ${thins} * (${high} > 0.0 ? exp(clamp(-cameraPosition.y / ${high}, -40.0, 40.0)) : 1.0);
  float climb = ${high} > 0.0 ? way.y / ${high} : 0.0, part = climb / base;
  if (abs(part) < 0.001) return 1.0 / base;
  return part >= 1.0 ? 1.0e9 : -log(1.0 - part) / climb;
}
float ${name}Edge(float away, float spread) { return sqrt(away * away + spread * spread) - spread; }
float ${name}Left(vec3 to, vec3 way, float near, float spread) {
  vec3 rest = to - way * near;
  float off = length(rest);
  return exp(-${name}Haze(cameraPosition.y, way, min(near, ${name}Edge(length(to), spread))) - ${name}Haze(cameraPosition.y + way.y * near, rest / max(off, 1e-4), ${name}Edge(off, spread)));
}`;

/**
 * A surface's part of the glow over a scene's far lights: the light of those glows in the air between the eye and
 * the surface. It is what puts a town's light in front of the hills beyond it, and makes the far side of a lit
 * valley paler than the near. (The whole reckoning is with the sky's part, `domeGlow`.)
 */
export const domeBeforeGlow = /* glsl */ `
uniform vec4 constructive3dDomeAt[${LIGHT_DOMES}];
uniform vec3 constructive3dDomeLight[${LIGHT_DOMES}];
uniform float constructive3dDomeThins;
uniform float constructive3dDomeHigh;
${domeHazeShader('constructive3dDome', 'constructive3dDomeThins', 'constructive3dDomeHigh')}
vec3 constructive3dDomeBefore(vec3 way, float far) {
  vec3 glow = vec3(0.0);
  float deep = constructive3dDomeHigh > 0.0 ? constructive3dDomeHigh : ${DOME_AIR}.0, sight = constructive3dDomeReach(way);
  for (int i = 0; i < ${LIGHT_DOMES}; i++) {
    if (constructive3dDomeLight[i].r + constructive3dDomeLight[i].g + constructive3dDomeLight[i].b <= 0.0) continue;
    vec3 to = constructive3dDomeAt[i].xyz - cameraPosition;
    float along = dot(to, way), off = sqrt(max(dot(to, to) - along * along, 0.0) + constructive3dDomeAt[i].w * constructive3dDomeAt[i].w);
    // (The light in the air is counted as far as the thing; as far into the glow as the eye sees through the haze;
    // and, on a line that climbs or comes down, for no more of the way than has all the air there is on that
    // line, at its low end: \`domeBefore\`.)
    float seen = min(min(far, constructive3dDomeEdge(length(to), constructive3dDomeAt[i].w) + sight), deep / max(way.y, 1e-4));
    float begun = way.y < 0.0 ? max(seen - deep / max(-way.y, 1e-4), 0.0) : 0.0, near = clamp(along, begun, seen);
    float over = max(cameraPosition.y + near * way.y - constructive3dDomeAt[i].y, 0.0);
    glow += constructive3dDomeLight[i] * (atan((seen - along) / off) + atan((along - begun) / off)) / off * exp(-over / deep) * constructive3dDomeLeft(to, way, near, constructive3dDomeAt[i].w);
  }
  return glow;
}
`;

export const hazeOpticalDepth = /* glsl */ `
float hazeOpticalDepth(vec3 start, vec3 end, float density, float height) {
  float column = distance(start, end);
  if (height > 0.0) {
    float span = abs(end.y - start.y) / height;
    float falloff = span < 0.001 ? 1.0 : (1.0 - exp(-span)) / span;
    column *= exp(clamp(-min(start.y, end.y) / height, -40.0, 40.0)) * falloff;
  }
  return density * column;
}
`;

/** A patch of thick or thin haze is about this far across, in units; and it goes with the air this far a second. */
export const HAZE_PATCH = 45, HAZE_DRIFT: readonly [number, number] = [0.8, 0.3];
/** A way through the haze is looked at this far, at this many places; past that so many patches have been crossed that it is as the haze is taken all together. */
export const HAZE_PATCH_FAR = 240, HAZE_PATCH_PLACES = 6;
/** Where the haze is thinnest it is this much of what it is taken all together, when it is as uneven as can be. */
export const HAZE_PATCH_LEAST = 0.08;
/** How much of its patches a ground fog shows an eye well over it. */
export const HAZE_PATCH_OVER = 0.3;
/** The fog's wisps as a shader has them (`hazeWispsShader`), carried by the same air as its patches. */
export const hazeWisps = hazeWispsShader(HAZE_DRIFT);
/** A bank of fog is about this far across, and the lesser swells in it this far (`world haze banks`). */
export const HAZE_BANK = 900, HAZE_BANK_LESS = 310;

/** How thick the haze is at a place on the ground beside what it is taken all together: from nearly none to nearly twice, and 1 over all. `noise` is 0 to 1. */
export function hazePatchOf(noise: number): number {
  const t = Math.min(Math.max((noise - 0.3) / 0.4, 0), 1);
  return HAZE_PATCH_LEAST + (2 - 2 * HAZE_PATCH_LEAST) * t * t * (3 - 2 * t);
}

/**
 * Ground fog is not the same everywhere (\`world haze patches\`): it lies thick in one place and thin in the next,
 * and goes slowly with the air. \`hazePatches(start, end, patches)\` is how much of the haze taken all together
 * there is along a way: what the haze is at a few places along it, each beside what it is over all. \`patches\` is how
 * uneven it is (0: the same everywhere) and the scene's time. A long way crosses many patches, thick and thin,
 * and is as the haze is over all: only the first part of it is looked at.
 */
export const hazePatches = /* glsl */ `
// The number of a square (p is whole), in whole numbers (gridNumberShader): the same patches of fog in any renderer.
${gridNumberShader('hazePatch')}
float hazePatchHash(vec2 p) { highp ivec2 cell = ivec2(floor(p + 0.5)); return hazePatchUnit(uvec3(uvec2(cell), 0x85ebca6bu)); }
float hazePatchNoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hazePatchHash(i), hazePatchHash(i + vec2(1.0, 0.0)), f.x), mix(hazePatchHash(i + vec2(0.0, 1.0)), hazePatchHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float hazePatchAt(vec2 at, float time) {
  vec2 p = at / ${HAZE_PATCH.toFixed(1)} + vec2(${(HAZE_DRIFT[0] / HAZE_PATCH).toFixed(5)}, ${(HAZE_DRIFT[1] / HAZE_PATCH).toFixed(5)}) * time;
  float n = 0.62 * hazePatchNoise(p) + 0.38 * hazePatchNoise(p * 2.3 + 17.0);
  return ${HAZE_PATCH_LEAST.toFixed(2)} + ${(2 - 2 * HAZE_PATCH_LEAST).toFixed(2)} * smoothstep(0.3, 0.7, n);
}
float hazePatches(vec3 start, vec3 end, vec2 patches) {
  if (patches.x <= 0.0) return 1.0;
  float far = distance(start.xz, end.xz), near = min(far, ${HAZE_PATCH_FAR.toFixed(1)}), sum = 0.0;
  vec2 way = far > 1e-4 ? (end.xz - start.xz) / far : vec2(0.0);
  for (int i = 0; i < ${HAZE_PATCH_PLACES}; i++) sum += hazePatchAt(start.xz + way * near * (float(i) + 0.5) / ${HAZE_PATCH_PLACES}.0, patches.y);
  return mix(1.0, sum / ${HAZE_PATCH_PLACES}.0, patches.x * (far > 1e-4 ? near / far : 1.0));
}
// (From over a ground fog the way is looked at from where it comes down into the fog, three times the height the
// fog thins over: the patches an eye in the air sees are those of the fog under its line of sight, not of the
// clear air about itself. \`high\` is that height, 0 for a haze that is the same at every height.)
// (And \`banks\`: how far the fog lies in banks some hundreds of metres across with thin places between, which go
// with the air as the patches do. A way is in the bank it begins in, and partly in the one two hundred metres on.)
float hazeBankAt(vec2 at, float time) {
  vec2 p = at / ${HAZE_BANK.toFixed(1)} + vec2(${(HAZE_DRIFT[0] / HAZE_BANK).toFixed(6)}, ${(HAZE_DRIFT[1] / HAZE_BANK).toFixed(6)}) * time + 7.3;
  float n = 0.6 * hazePatchNoise(p) + 0.4 * hazePatchNoise(p * ${(HAZE_BANK / HAZE_BANK_LESS).toFixed(3)} + 31.0);
  return ${HAZE_PATCH_LEAST.toFixed(2)} + ${(2 - 2 * HAZE_PATCH_LEAST).toFixed(2)} * smoothstep(0.32, 0.68, n);
}
float hazePatchesIn(vec3 start, vec3 end, vec2 patches, float high, float banks) {
  float even = 1.0;
  if (high > 0.0 && start.y > 3.0 * high && end.y < start.y) {
    // (And a patch too far off to be told from the next is the haze taken all together: a pixel there is wider
    // than a patch, and the more so the more aslant the fog is seen.)
    vec3 line = end - start;
    float far = length(line);
    float wide = far * far * 0.0015 / max(-line.y, 0.02 * far);
    // (Patches are a street's: a block thick and the next thin. From well over the fog they are a third as
    // strong: its top is one soft surface, and what is seen of its unevenness is its banks.)
    patches.x *= clamp(1.5 - wide / ${(HAZE_PATCH / 3).toFixed(1)}, 0.0, 1.0) * mix(1.0, ${HAZE_PATCH_OVER.toFixed(2)}, smoothstep(3.0 * high, 8.0 * high, start.y));
    even = clamp(1.5 - wide / ${(HAZE_BANK_LESS / 3).toFixed(1)}, 0.0, 1.0);
    start = mix(start, end, min((start.y - 3.0 * high) / (start.y - end.y), 1.0));
  }
  float thick = hazePatches(start, end, patches);
  if (banks > 0.0) {
    vec2 line = end.xz - start.xz;
    float far = length(line);
    thick *= mix(1.0, 0.65 * hazeBankAt(start.xz, patches.y) + 0.35 * hazeBankAt(start.xz + line * min(200.0 / max(far, 1e-4), 1.0), patches.y), banks * even);
  }
  return thick;
}
`;

/**
 * How much mist lies along a way. Mist is what a layer of cloud thins into over its top: \`mist\` is that top's
 * height, how much the mist scatters in a metre there, and the height over which it thins (by e in each). Under the
 * top there is none: that is the cloud itself. So only as much of the way as is over the top is counted.
 */
export const mistOpticalDepth = /* glsl */ `
float mistOpticalDepth(vec3 start, vec3 end, vec3 mist) {
  if (mist.y <= 0.0 || mist.z <= 0.0) return 0.0;
  float a = start.y - mist.x, b = end.y - mist.x, low = max(min(a, b), 0.0), high = max(a, b);
  if (high <= 0.0) return 0.0;
  float rise = abs(b - a), span = (high - low) / mist.z;
  float column = distance(start, end) * (rise > 1e-3 ? (high - low) / rise : 1.0);
  return mist.y * column * exp(-min(low / mist.z, 40.0)) * (span < 0.001 ? 1.0 : (1.0 - exp(-span)) / span);
}
`;

/**
 * How far off the mist along a way is: by where half the light the eye has from it has been met. \`depth\` is all
 * the mist along the way (what \`mistOpticalDepth\` gives). Mist thins by e in each \`mist.z\` of height, so along a
 * way that climbs or sinks it thins or thickens as evenly, and the place has a closed form. A way that starts
 * under the mist's foot meets none until it has climbed there.
 */
export const mistDistance = /* glsl */ `
float mistDistance(vec3 start, vec3 dir, float depth, vec3 mist) {
  if (mist.y <= 0.0 || mist.z <= 0.0 || depth <= 0.0) return 0.0;
  float over = start.y - mist.x, before = 0.0;
  if (over < 0.0) {
    if (dir.y <= 1e-6) return 0.0;
    before = -over / dir.y;
    over = 0.0;
  }
  float here = max(mist.y * exp(-min(over / mist.z, 40.0)), 1e-30), mid = -log(1.0 - 0.5 * (1.0 - exp(-depth)));
  float turn = mid * dir.y / (mist.z * here);
  return min(before + (abs(turn) < 1e-3 ? mid / here : -log(max(1.0 - turn, 1e-6)) * mist.z / dir.y), 1e7);
}
`;

/**
 * The glare round the sun, as the air, a scene's haze and the mist over a fog throw it on: everything of the sun
 * in the sky but its disc. \`toward\` is the cosine of the angle from the sun, \`past\` how much of the sun's light
 * comes through what is in the way. The sky draws it, and so does a layer of cloud looked down on, over as much
 * of itself as is lost in the same air: so the glow does not end where the far fog begins.
 * (What haze throws on forward is not the sun's own colour close in. The light nearest the sun's line has been
 * turned least, by the largest drops, which turn every colour alike and many times over: it is pale, a cream
 * where the sun itself is orange, and the colour comes back with the angle.)
 */
export const sunGlare = /* glsl */ `
vec3 sunGlare(float toward, float past, vec3 sunColor) {
  vec3 cream = max(sunColor.r, max(sunColor.g, sunColor.b)) * vec3(1.0, 0.86, 0.7);
  return sunColor * (pow(toward, 1800.0) * 0.9 * past + pow(toward, 90.0) * 0.04)
    + (1.0 - past) * (mix(sunColor, cream, 0.6) * pow(toward, 7000.0) * 2.0 + mix(sunColor, cream, 0.3) * pow(toward, 420.0) * 2.4
      + sunColor * (pow(toward, 60.0) * 0.5 + pow(toward, 9.0) * 0.07));
}
/** How much of the sun's light comes down a line of sight \`h\` over level (its sine) to an eye at a height: through a scene's haze (\`sunHaze\`) and the mist over its fog. */
float skyPast(float h, float eye, vec2 sunHaze, vec3 mist) {
  float past = exp(-sunHaze.x * exp(-max(eye, 0.0) / sunHaze.y) / max(h + 0.02, 0.03)), over = eye - mist.x;
  if (mist.y > 0.0 && over >= 0.0) past *= exp(-mist.y * mist.z * exp(-min(over / mist.z, 40.0)) / max(h, 0.0005));
  return past;
}
`;

export const thinAir = /* glsl */ `
/**
 * How much thinner the air is between an eye at one height and a cloud at another than between the ground and that
 * cloud. Haze lies low: it is most of it gone two kilometres up. So far cloud seen from the ground is lost in
 * it, and the same cloud seen from over it is clear to several times the distance.
 */
float thinAir(float eye, float cloud) {
  float low = max(min(eye, cloud), 0.0) / 2000.0, high = max(max(eye, cloud), 0.0) / 2000.0, up = max(cloud, 0.0) / 2000.0;
  float between = high - low > 1e-3 ? (exp(-low) - exp(-high)) / (high - low) : exp(-low);
  float fromGround = up > 1e-3 ? (1.0 - exp(-up)) / up : 1.0;
  return between / fromGround;
}
`;

/** Clear air: how much it scatters in a metre at the ground (a hill pales by a third in ten kilometres), and the height over which it thins. */
export const AIR_DENSITY = 4e-5, AIR_HEIGHT = 1500;

export class Constructive3DHaze {
  private readonly fog = new FogExp2(0xffffff, 0);
  private readonly density = { value: 0 };
  private readonly height = { value: 0 };
  private readonly picture: { value: Texture | null } = { value: null };
  private readonly tint = { value: new Vector3(1, 1, 1) };
  private readonly toward = { value: 0 };
  /** How uneven the haze is over the ground (`world haze patches`), and the scene's time: its patches go with the air. */
  readonly patches = { value: new Vector2() };
  /** And how far it lies in banks (`world haze banks`). */
  readonly banks = { value: 0 };
  /** The mist over the scene's lowest layer of cloud that has any: its top, how much it scatters in a metre there, the height over which it thins. */
  readonly mist = { value: new Vector3() };
  /** And that mist's own colour in the light there is. */
  readonly mistLight = { value: new Color(1, 1, 1) };
  /** The glows of the scene's far lights, as the sky draws them: a place and width each, and the light. Set for each picture by the sky. */
  readonly domeAt = { value: Array.from({ length: LIGHT_DOMES }, () => new Vector4(0, 0, 0, 1)) };
  readonly domeLight = { value: Array.from({ length: LIGHT_DOMES }, () => new Vector3()) };
  /** How much of a glow's light the air takes in each unit of the way from its town to the eye: the haze's density. */
  readonly domeThins = { value: 0 };
  /** And the height that haze thins over, upward: 0 where it is the same at every height. */
  readonly domeHigh = { value: 0 };
  /**
   * A fog lit street by street (`fogGlowShader`): the map of the town's light, where that map lies, what its
   * numbers are times in the picture's units (set for each picture by the sky: nothing where the haze is not
   * fog), and the fog's density and the height it thins over.
   */
  readonly fogMap: { value: Texture | null } = { value: null };
  readonly fogBox = { value: new Vector4() };
  readonly fogLight = { value: new Vector3() };
  readonly fogAir = { value: new Vector2() };
  /**
   * How far the scene's haze is such a fog, 0 to 1 (`fogShare`); the air's own density, which is over a fog as it
   * is anywhere; and the hue a fog puts on the town's light it sends on. A fog with a blue cast is a cool grey
   * over warm lamps, with each lamp's own glow still warm about it. A thin haze puts none: the town's light in
   * clear air is the colour the air makes it (`townAir`).
   */
  foggy = 0;
  dry = 0;
  readonly glowTint = { value: new Vector3(1, 1, 1) };
  /** How far the haze goes by in wisps (`world haze wisps`), and the scene's time: `hazeWispsShader`. */
  readonly wisps = { value: new Vector2() };
  get tinted(): Vector3 { return this.glowTint.value; }
  private fogKey = '';
  /** The lamps near the eye that light the haze about them: where and how far each shines, its light, its aim and cone. Set for each picture by the scene. */
  readonly lampAt = { value: Array.from({ length: LAMP_GLOWS }, () => new Vector4()) };
  readonly lampLight = { value: Array.from({ length: LAMP_GLOWS }, () => new Vector4(0, 0, 0, 1)) };
  readonly lampAim = { value: Array.from({ length: LAMP_GLOWS }, () => new Vector4(0, -1, 0, -2)) };

  /**
   * `air`, where the sky is worked out, is that sky at the horizon and how much dust is in it. Then distance fades
   * into the sky's own colour: the scene's haze takes its brightness from the sky and keeps only its tint, and a
   * scene with no haze still has the air itself, which pales a hill a few kilometres off and hides one at fifty.
   * With the sky's `picture` a thing fades into the sky at the horizon behind it, and not into the horizon all round
   * taken as one colour: at sunset a hill toward the sun is lost in the glow, and one the other way in the dusk.
   */
  apply(scene: Scene, world?: WorldSnapshot, air?: { readonly horizon: Vec3; readonly dust: number; readonly picture?: Texture }): void {
    const set = world?.haze && world.haze.density > 0 ? world.haze : undefined;
    const dry = set ?? (air && world ? { density: AIR_DENSITY * Math.max(air.dust, 0.05), height: AIR_HEIGHT, color: [1, 1, 1] as Vec3 } : undefined);
    // Falling rain thickens the air: a street's length off is pale in a downpour.
    const veil = (world?.rain ?? 0) * RAIN_VEIL;
    const haze = dry && veil > 0 ? { ...dry, density: dry.density + veil } : dry;
    this.density.value = haze?.density ?? 0;
    this.height.value = haze?.height ?? 0;
    this.patches.value.x = set?.patches ?? 0;
    this.banks.value = set?.banks ?? 0;
    this.wisps.value.x = set?.wisps ?? 0;
    this.foggy = fogShare(this.density.value);
    this.dry = air ? AIR_DENSITY * Math.max(air.dust, 0.05) : 0;
    this.fogAir.value.set(this.density.value, this.height.value);
    this.picture.value = haze && air?.picture ? air.picture : null;
    this.toward.value = this.picture.value ? 1 : 0;
    if (haze) { const peak = Math.max(...haze.color, 1e-6); this.tint.value.set(haze.color[0] / peak, haze.color[1] / peak, haze.color[2] / peak); }
    this.glowTint.value.set(1, 1, 1);
    if (haze) this.glowTint.value.lerp(this.tint.value, this.foggy);
    if (haze && haze.density > 0) {
      if (air) {
        const peak = Math.max(...haze.color, 1e-6);
        this.fog.color.setRGB(air.horizon[0] * haze.color[0] / peak, air.horizon[1] * haze.color[1] / peak, air.horizon[2] * haze.color[2] / peak);
      } else this.fog.color.setRGB(...haze.color);
      this.fog.density = haze.density;
      scene.fog = this.fog;
    } else if (scene.fog === this.fog) {
      scene.fog = null;
    }
  }

  /** The haze is the sky's colour, and is as much of it as the eye of the picture sees of the sky (`skySeen`). */
  see(share: number): void { if (this.toward.value > 0) this.toward.value = share; }

  /**
   * The map of the town's light that a fog is lit from: made (by `make`) only when the lights are others than they
   * were (`key`), and only for a haze that is a fog.
   */
  town(key: string, make: () => FogLights | undefined): void {
    if (!(this.foggy > 0) || key === this.fogKey) return;
    this.fogKey = key;
    this.fogMap.value?.dispose();
    const made = key ? make() : undefined;
    if (!made) { this.fogMap.value = null; this.fogBox.value.set(0, 0, 0, 0); return; }
    const first = made.levels[0], texture = new DataTexture(first.data, first.width, first.height, RGBAFormat, FloatType);
    texture.mipmaps = made.levels.map(({ data, width, height }) => ({ data, width, height })) as unknown as typeof texture.mipmaps;
    texture.generateMipmaps = false;
    texture.minFilter = LinearMipmapLinearFilter;
    texture.magFilter = LinearFilter;
    texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
    texture.needsUpdate = true;
    this.fogMap.value = texture;
    this.fogBox.value.set(made.low[0], made.low[1], 1 / made.side, first.width);
  }

  /** How much haze there is and the height it thins over, for a thing that works its own fading out. */
  get air(): { readonly density: { value: number }; readonly height: { value: number } } { return { density: this.density, height: this.height }; }

  use<T extends Material>(material: T): T {
    const compile = material.onBeforeCompile;
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer);
      shader.uniforms.constructive3dHazeDensity = this.density;
      shader.uniforms.constructive3dHazeHeight = this.height;
      shader.uniforms.constructive3dHazePicture = this.picture;
      shader.uniforms.constructive3dHazeTint = this.tint;
      shader.uniforms.constructive3dHazeToward = this.toward;
      shader.uniforms.constructive3dHazePatches = this.patches;
      shader.uniforms.constructive3dHazeBanks = this.banks;
      shader.uniforms.constructive3dMist = this.mist;
      shader.uniforms.constructive3dMistLight = this.mistLight;
      shader.uniforms.constructive3dDomeAt = this.domeAt;
      shader.uniforms.constructive3dDomeLight = this.domeLight;
      shader.uniforms.constructive3dDomeThins = this.domeThins;
      shader.uniforms.constructive3dDomeHigh = this.domeHigh;
      shader.uniforms.constructive3dFogMap = this.fogMap;
      shader.uniforms.constructive3dFogBox = this.fogBox;
      shader.uniforms.constructive3dFogLight = this.fogLight;
      shader.uniforms.constructive3dFogAir = this.fogAir;
      shader.uniforms.constructive3dGlowTint = this.glowTint;
      shader.uniforms.constructive3dLampAt = this.lampAt;
      shader.uniforms.constructive3dLampLight = this.lampLight;
      shader.uniforms.constructive3dLampAim = this.lampAim;
      shader.uniforms.constructive3dLampAir = this.density;
      shader.uniforms.constructive3dLampThins = this.height;
      shader.uniforms.constructive3dLampWisps = this.wisps;
      shader.uniforms.constructive3dHazeWisps = this.wisps;
      shader.vertexShader = shader.vertexShader
        .replace('#include <fog_pars_vertex>', `#include <fog_pars_vertex>
          #ifdef USE_FOG
            varying vec3 constructive3dWorldPosition;
          #endif`)
        .replace('#include <fog_vertex>', `#include <fog_vertex>
          #ifdef USE_FOG
            // Where this is in the world. One of many copies stands where its own matrix puts it, not where the
            // one they are copies of was built: without it every copy was hazed as if it stood at the origin.
            vec4 constructive3dHazeAt = vec4(transformed, 1.0);
            #ifdef USE_BATCHING
              constructive3dHazeAt = batchingMatrix * constructive3dHazeAt;
            #endif
            #ifdef USE_INSTANCING
              constructive3dHazeAt = instanceMatrix * constructive3dHazeAt;
            #endif
            constructive3dWorldPosition = (modelMatrix * constructive3dHazeAt).xyz;
          #endif`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>
          #ifdef USE_FOG
            varying vec3 constructive3dWorldPosition;
            uniform float constructive3dHazeDensity;
            uniform float constructive3dHazeHeight;
            uniform sampler2D constructive3dHazePicture;
            uniform vec3 constructive3dHazeTint;
            uniform float constructive3dHazeToward;
            uniform vec2 constructive3dHazePatches;
            uniform float constructive3dHazeBanks;
            uniform vec3 constructive3dGlowTint;
            uniform vec2 constructive3dHazeWisps;
            uniform vec3 constructive3dMist;
            uniform vec3 constructive3dMistLight;
            ${hazeOpticalDepth}
            ${hazePatches}
            ${mistOpticalDepth}
            ${domeBeforeGlow}
            ${fogGlowShader('constructive3dFog')}
            ${hazeWisps}
            ${lampGlowShader('constructive3dLamp', 'constructive3dLampGlow')}
          #endif`)
        .replace('#include <fog_fragment>', `
          #ifdef USE_FOG
            if (constructive3dHazeDensity > 0.0) {
              float tau = hazeOpticalDepth(cameraPosition, constructive3dWorldPosition, constructive3dHazeDensity, constructive3dHazeHeight);
              // Ground fog lies in patches: thick along this way, thin along the next.
              float constructive3dThick = hazePatchesIn(cameraPosition, constructive3dWorldPosition, constructive3dHazePatches, constructive3dHazeHeight, constructive3dHazeBanks);
              // And it goes by in wisps. They are what is seen of it near the eye, where the veil over a street is
              // made: a long way through the fog crosses many, and is as thick as the fog is over all.
              vec3 constructive3dLine = constructive3dWorldPosition - cameraPosition;
              float constructive3dWisp = hazeWispsAlong(cameraPosition, normalize(constructive3dLine), length(constructive3dLine), constructive3dHazeWisps);
              constructive3dThick *= 1.0 + (constructive3dWisp - 1.0) * min(${HAZE_WISP_REACH.toFixed(1)} / max(length(constructive3dLine), 1e-4), 1.0);
              tau *= constructive3dThick;
              vec3 constructive3dInto = fogColor;
              if (constructive3dHazeToward > 0.0) {
                vec3 way = normalize(constructive3dWorldPosition - cameraPosition);
                constructive3dInto = texture2D(constructive3dHazePicture, vec2(atan(way.z, way.x) / 6.2831853 + 0.5, asin(0.02) / 3.14159265 + 0.5)).rgb * constructive3dHazeTint * constructive3dHazeToward;
              }
              // And through the mist over a layer of cloud, for as much of the way as is over that layer's top. (Mist
              // is not dust: it is thin cloud, and half the colour of cloud in this light.)
              float constructive3dDamp = mistOpticalDepth(cameraPosition, constructive3dWorldPosition, constructive3dMist);
              if (constructive3dDamp > 0.0) {
                constructive3dInto = mix(constructive3dInto, mix(constructive3dInto, constructive3dMistLight, 0.5), constructive3dDamp / (tau + constructive3dDamp));
                tau += constructive3dDamp;
              }
              gl_FragColor.rgb = mix(gl_FragColor.rgb, constructive3dInto, 1.0 - exp(-tau));
              // And the light of the scene's towns in the air between: what is beyond a town is seen through its glow.
              gl_FragColor.rgb += constructive3dDomeBefore(normalize(constructive3dLine), length(constructive3dLine)) * constructive3dGlowTint * constructive3dWisp;
              // And where the haze is a fog, the town's light in it street by street: bright along a road with
              // lamps, dim over houses, dark over a park. (The fog's own tint is on the light it sends on.)
              gl_FragColor.rgb += constructive3dFogGlow(normalize(constructive3dLine), length(constructive3dLine), constructive3dThick) * constructive3dGlowTint;
              // And the light of the lamps near the eye in the haze between: the glow round a street lamp in fog.
              gl_FragColor.rgb += constructive3dLampGlow(cameraPosition, normalize(constructive3dLine), length(constructive3dLine));
            } else {
              #include <fog_fragment>
            }
          #endif`);
    };
    return material;
  }
}
