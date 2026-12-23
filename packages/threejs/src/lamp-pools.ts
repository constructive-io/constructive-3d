import { type BufferGeometry, ClampToEdgeWrapping, DataTexture, FloatType, LinearFilter, type Material, type Matrix4, RGBAFormat, Vector2, Vector3, Vector4 } from 'three';

import { patchMaterialShader } from './material-shader.js';

/**
 * The light of a town's lamps on the ground, past the few that are lights of the picture.
 *
 * A picture is lit by the lamps nearest the eye and no more (`nearLights`). The rest were seen by their lanterns
 * alone, with nothing lit under them: a street dark past its second lamp, and a town from the air whose windows
 * were all that showed where its streets ran. But what a lamp does to the ground under it is the same wherever
 * the eye is, so it is worked out once for every lamp and kept as a map of the town seen from above: how much
 * light falls on level ground at each place. Every surface reads the map where it stands, and takes from it what
 * the lamps that are not lights would have given. Nothing is drawn for it and no light is added to the picture.
 *
 * It is the light on level ground under the lamp, so a wall takes a part of it and a roof above the lanterns
 * none; and it casts no shadow, as a lamp far off is not seen to. Where the lamps are lights the map gives
 * nothing, and it comes in over the same stretch they go out, so no place is lit twice or left unlit between.
 */

/** A lamp's light reaches this many times the height it hangs at: so a light that says how far it reaches says how high it hangs. */
export const POOL_REACH = 6.4;
/** How high a lamp is taken to hang that does not say how far its light reaches. */
export const POOL_HANGS = 5;
/** The map is this fine where the town is small enough, in units to a square, and never more squares across than `POOL_MOST`. */
export const POOL_FINE = 1;
export const POOL_MOST = 1024;
/** What a wall takes of the light that level ground would, and how far above the lanterns the light is gone. */
export const POOL_WALL = 0.3;
export const POOL_OVER = 1.5;

/** A lamp for the map: where it is, its light (colour times strength), how far it reaches, and for a spot its half-angle and soft edge. */
export interface PoolLamp {
  readonly at: readonly [number, number, number];
  readonly light: readonly [number, number, number];
  readonly range?: number;
  readonly cone?: number;
  readonly penumbra?: number;
  /** How much of the light it gives the ground the ground gives back (0 to 1): left out, none. */
  readonly bounce?: number;
}

/** The light a lamp hung `high` over level ground gives it, `out` from under the lamp: its strength by the cosine of the fall over the square of the way. */
export function poolLight(lamp: PoolLamp, high: number, out: number): number {
  const way = Math.hypot(high, out), fall = high / way;
  let light = fall / (way * way);
  if (lamp.range !== undefined && lamp.range > 0) light *= Math.max(0, 1 - (way / lamp.range) ** 4) ** 2;
  if (lamp.cone !== undefined) {
    const edge = Math.cos(lamp.cone * Math.PI / 180), full = Math.cos(lamp.cone * (1 - (lamp.penumbra ?? 0)) * Math.PI / 180);
    const t = Math.min(1, Math.max(0, (fall - edge) / Math.max(full - edge, 1e-6)));
    light *= t * t * (3 - 2 * t);
  }
  return light;
}

/** The map of some lamps: its squares (red, green, blue, and the height of the lanterns there), how many across and down, and the ground it covers. */
export interface PoolMap { readonly data: Float32Array; readonly across: number; readonly down: number; readonly low: readonly [number, number]; readonly size: readonly [number, number] }

/** Works the map out. Undefined where there are no lamps. */
export function poolMap(lamps: readonly PoolLamp[], fine = POOL_FINE, most = POOL_MOST): PoolMap | undefined {
  if (!lamps.length) return undefined;
  const hangs = lamps.map(lamp => (lamp.range !== undefined && lamp.range > 0 && Number.isFinite(lamp.range) ? lamp.range / POOL_REACH : POOL_HANGS));
  const reach = lamps.map((lamp, i) => (lamp.range !== undefined && lamp.range > 0 && Number.isFinite(lamp.range) ? lamp.range : hangs[i] * POOL_REACH));
  let lowX = Infinity, lowZ = Infinity, highX = -Infinity, highZ = -Infinity;
  lamps.forEach((lamp, i) => {
    lowX = Math.min(lowX, lamp.at[0] - reach[i]); highX = Math.max(highX, lamp.at[0] + reach[i]);
    lowZ = Math.min(lowZ, lamp.at[2] - reach[i]); highZ = Math.max(highZ, lamp.at[2] + reach[i]);
  });
  const wide = highX - lowX, deep = highZ - lowZ, square = Math.max(fine, wide / most, deep / most);
  const across = Math.max(2, Math.ceil(wide / square)), down = Math.max(2, Math.ceil(deep / square));
  const data = new Float32Array(across * down * 4), weight = new Float32Array(across * down);
  lamps.forEach((lamp, i) => {
    const high = hangs[i], far = reach[i];
    const x0 = Math.max(0, Math.floor((lamp.at[0] - far - lowX) / square)), x1 = Math.min(across - 1, Math.ceil((lamp.at[0] + far - lowX) / square));
    const z0 = Math.max(0, Math.floor((lamp.at[2] - far - lowZ) / square)), z1 = Math.min(down - 1, Math.ceil((lamp.at[2] + far - lowZ) / square));
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const out = Math.hypot(lowX + (x + 0.5) * square - lamp.at[0], lowZ + (z + 0.5) * square - lamp.at[2]);
        if (out > far) continue;
        const light = poolLight(lamp, high, out);
        if (!(light > 0)) continue;
        const at = (z * across + x) * 4;
        data[at] += lamp.light[0] * light; data[at + 1] += lamp.light[1] * light; data[at + 2] += lamp.light[2] * light;
        // (The height of the lanterns at a place is that of the lamps that light it, each by how much it does.)
        data[at + 3] += lamp.at[1] * light; weight[z * across + x] += light;
      }
    }
  });
  for (let i = 0; i < weight.length; i++) data[i * 4 + 3] = weight[i] > 0 ? data[i * 4 + 3] / weight[i] : -1e6;
  return { data, across, down, low: [lowX, lowZ], size: [across * square, down * square] };
}

/** The side of a square of the map of light given back, in scene units, and the most squares it has across or down. */
export const BOUNCE_FINE = 2, BOUNCE_MOST = 512;
/**
 * How far the light a lit patch of ground gives back spreads before it lands again, in scene units: what is lit by
 * it is a few steps from the patch, on a wall beside it or on the road past its edge.
 */
export const BOUNCE_SPREAD = 3;
/** The height over the ground at which a wall has half of it: a lit patch some paces across is seen less and less from higher up. */
export const BOUNCE_REACH = 6;
/**
 * How much of it each way of facing takes. What faces down (the underside of a car, a soffit) sees nothing but
 * the ground and takes all of it; a wall sees ground in the lower half of what it faces and takes half; and what
 * faces up sees no ground at all, and has only what the walls, cars and leaves about it send down again, a fifth.
 */
export const BOUNCE_DOWN = 1, BOUNCE_WALL = 0.5, BOUNCE_UP = 0.2;

/**
 * The light that lit ground gives back, as a map of the town from above: at each place, the light of the lamps on
 * level ground there times how much of it the ground gives back (each lamp's `bounce`), spread over
 * `BOUNCE_SPREAD` each way. Its fourth number is the height of the lanterns there, as the other map's is.
 * Undefined where no lamp says `bounce`.
 */
export function bounceMap(lamps: readonly PoolLamp[], fine = BOUNCE_FINE, most = BOUNCE_MOST, spread = BOUNCE_SPREAD): PoolMap | undefined {
  const lit = lamps.filter(lamp => (lamp.bounce ?? 0) > 0);
  if (!lit.length) return undefined;
  // (The ground a little past each lamp's reach is in the map, for what is spread to lie on.)
  const sharp = poolMap(lit.map(lamp => ({ ...lamp, light: [lamp.light[0] * lamp.bounce!, lamp.light[1] * lamp.bounce!, lamp.light[2] * lamp.bounce!] as const })), fine, most);
  if (!sharp) return undefined;
  const { across, down, low, size } = sharp, square = size[0] / across;
  // Spread: once along and once down, by a bell curve as wide as `spread`. The lanterns' height is spread with the
  // light (each place's by how much light it has) so that it is known where the light has spread to.
  const reach = Math.max(1, Math.ceil(spread * 2.5 / square)), bell = Array.from({ length: reach * 2 + 1 }, (_, i) => Math.exp(-0.5 * ((i - reach) * square / spread) ** 2));
  const total = bell.reduce((sum, part) => sum + part, 0);
  const weight = new Float32Array(across * down), high = new Float32Array(across * down);
  for (let i = 0; i < weight.length; i++) {
    const known = sharp.data[i * 4 + 3] > -1e5;
    weight[i] = known ? sharp.data[i * 4] + sharp.data[i * 4 + 1] + sharp.data[i * 4 + 2] : 0;
    high[i] = known ? sharp.data[i * 4 + 3] * weight[i] : 0;
  }
  const blur = (from: Float32Array, parts: number, along: boolean): Float32Array => {
    const to = new Float32Array(from.length);
    for (let z = 0; z < down; z++) {
      for (let x = 0; x < across; x++) {
        for (let part = 0; part < parts; part++) {
          let sum = 0;
          for (let k = -reach; k <= reach; k++) {
            const ax = along ? x + k : x, az = along ? z : z + k;
            if (ax >= 0 && ax < across && az >= 0 && az < down) sum += from[(az * across + ax) * parts + part] * bell[k + reach];
          }
          to[(z * across + x) * parts + part] = sum / total;
        }
      }
    }
    return to;
  };
  const blurred = (from: Float32Array, parts: number): Float32Array => blur(blur(from, parts, true), parts, false);
  const light = blurred(sharp.data, 4), spreadWeight = blurred(weight, 1), spreadHigh = blurred(high, 1);
  for (let i = 0; i < weight.length; i++) light[i * 4 + 3] = spreadWeight[i] > 1e-12 ? spreadHigh[i] / spreadWeight[i] : -1e6;
  return { data: light, across, down, low, size };
}

/** The side of a square of the map of a town's light on its land, in scene units, and the most squares it has across or down. */
export const TOWN_FINE = 24, TOWN_MOST = 512;
/**
 * Of the light a far light sends below the level, the share that reaches the ground (roofs, walls and trees take
 * the rest). And how much it sends there, for its strength as it is seen from far off. One that faces one way (a
 * window) sends half of all its light below the level: a quarter of what a light as strong every way would
 * (`TOWN_FACING`). One that shines every way is a lamp under a cap, seen from the side by the little that leaves
 * its lantern sideways, and sends down five and a half times that (`TOWN_DOWN`: a street lamp's pool is 22 and
 * what it spills all round is 4).
 */
export const TOWN_REACHES = 0.5, TOWN_FACING = 0.25, TOWN_DOWN = 5.5;
/** How far a far light's light on the ground is spread, in squares of the map each way: a lamp lights a street's length, a window its yard. */
export const TOWN_SPREAD = 2;
/** From how far off the eye the map's light begins, and where it has come to its full strength, in scene units: nearer, things are lit by the lights themselves. */
export const TOWN_NEAR: readonly [number, number] = [150, 400];
/** A far light is left out of the map that stands this near a lamp of the scene, level: it is that lamp's own lantern, seen from far off. */
export const TOWN_SAME = 3;

/** A far light for the map: where it is, its light (colour times strength), and whether it faces one way. */
export interface TownLight {
  readonly at: readonly [number, number, number];
  readonly light: readonly [number, number, number];
  readonly faces?: boolean;
}

/**
 * The light of a town on its own land, as a map of it from above. A town seen from the air is not points on
 * black: every lamp and window lights the ground about it, and at the distance where a town's lights are points
 * that ground is a few pixels, so the town is a faint continuous glow with its lights on it, brighter where they
 * stand closer, along its roads and in its middle.
 *
 * What one light does to the ground a kilometre off the eye cannot be seen for itself, so it is not worked out
 * lamp by lamp: each square of the map holds the mean of the light on level ground there. A light that sent I
 * every way would send two pi I below the level; a lamp sends `TOWN_DOWN` times that for the I it is seen by, a
 * window `TOWN_FACING` of it. `TOWN_REACHES` of that comes to the ground, and it is shared over the squares
 * about the light (`TOWN_SPREAD`), each square's share over its area. Its
 * fourth number is not used. Undefined where there are no lights. `not` are lamps of the scene whose light on
 * the ground is worked out for itself: a far light at one of them is that lamp, and is left out.
 */
export function townMap(lights: readonly TownLight[], not: readonly (readonly [number, number, number])[] = [], fine = TOWN_FINE, most = TOWN_MOST, spread = TOWN_SPREAD): PoolMap | undefined {
  // The lamps to leave out, by squares of the ground twice `TOWN_SAME` across.
  const cell = TOWN_SAME * 2, taken = new Map<string, (readonly [number, number, number])[]>();
  for (const lamp of not) {
    const key = Math.floor(lamp[0] / cell) + ' ' + Math.floor(lamp[2] / cell), held = taken.get(key);
    if (held) held.push(lamp); else taken.set(key, [lamp]);
  }
  const same = (at: readonly [number, number, number]): boolean => {
    if (!taken.size) return false;
    const x = Math.floor(at[0] / cell), z = Math.floor(at[2] / cell);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      for (const lamp of taken.get((x + dx) + ' ' + (z + dz)) ?? []) if (Math.hypot(lamp[0] - at[0], lamp[2] - at[2]) <= TOWN_SAME) return true;
    }
    return false;
  };
  const kept = lights.filter(light => light.light[0] + light.light[1] + light.light[2] > 0 && light.at.every(Number.isFinite) && !same(light.at));
  if (!kept.length) return undefined;
  let lowX = Infinity, lowZ = Infinity, highX = -Infinity, highZ = -Infinity;
  for (const { at } of kept) { lowX = Math.min(lowX, at[0]); highX = Math.max(highX, at[0]); lowZ = Math.min(lowZ, at[2]); highZ = Math.max(highZ, at[2]); }
  // (Room round the edge for the light to spread into, and to come to nothing in.)
  const square = Math.max(fine, (highX - lowX) / (most - 2 * spread - 4), (highZ - lowZ) / (most - 2 * spread - 4)), room = (spread + 2) * square;
  lowX -= room; lowZ -= room; highX += room; highZ += room;
  const across = Math.max(2, Math.ceil((highX - lowX) / square)), down = Math.max(2, Math.ceil((highZ - lowZ) / square));
  let data = new Float32Array(across * down * 4);
  for (const { at, light, faces } of kept) {
    // Shared between the four squares whose middles are about it, so that a light moved a little is a map changed a little.
    const fx = (at[0] - lowX) / square - 0.5, fz = (at[2] - lowZ) / square - 0.5, x = Math.floor(fx), z = Math.floor(fz), u = fx - x, v = fz - z;
    const sends = 2 * Math.PI * TOWN_REACHES * (faces ? TOWN_FACING : TOWN_DOWN) / (square * square);
    for (const [dx, dz, part] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]] as const) {
      const i = x + dx, j = z + dz;
      if (i < 0 || j < 0 || i >= across || j >= down || !(part > 0)) continue;
      const to = (j * across + i) * 4;
      data[to] += light[0] * sends * part; data[to + 1] += light[1] * sends * part; data[to + 2] += light[2] * sends * part;
    }
  }
  // Spread: a tent `spread` squares each way, across and then down. (Nothing is lost at the edge: there is room.)
  const reach = Math.max(0, Math.round(spread));
  if (reach > 0) {
    let whole = 0;
    for (let k = -reach; k <= reach; k++) whole += reach + 1 - Math.abs(k);
    for (const along of [true, false]) {
      const to = new Float32Array(data.length);
      for (let z = 0; z < down; z++) for (let x = 0; x < across; x++) {
        for (let k = -reach; k <= reach; k++) {
          const i = along ? x + k : x, j = along ? z : z + k;
          if (i < 0 || j < 0 || i >= across || j >= down) continue;
          const from = (j * across + i) * 4, at = (z * across + x) * 4, weight = (reach + 1 - Math.abs(k)) / whole;
          to[at] += data[from] * weight; to[at + 1] += data[from + 1] * weight; to[at + 2] += data[from + 2] * weight;
        }
      }
      data = to;
    }
  }
  return { data, across, down, low: [lowX, lowZ], size: [across * square, down * square] };
}

/** The far lights of some objects, as the map takes them: each point where it stands in the scene, with its light times the object's `emission`. */
export function townLights(objects: readonly { geometry: BufferGeometry; matrix: Matrix4; emission: Vector3 }[]): TownLight[] {
  const lights: TownLight[] = [], at = new Vector3();
  for (const { geometry, matrix, emission } of objects) {
    const places = geometry.getAttribute('position'), light = geometry.getAttribute('light'), facings = geometry.getAttribute('facing');
    if (!places || !light) continue;
    for (let i = 0; i < places.count; i++) {
      at.fromBufferAttribute(places, i).applyMatrix4(matrix);
      lights.push({
        at: [at.x, at.y, at.z], light: [light.getX(i) * emission.x, light.getY(i) * emission.y, light.getZ(i) * emission.z],
        ...(facings && (facings.getX(i) !== 0 || facings.getY(i) !== 0 || facings.getZ(i) !== 0) && { faces: true }),
      });
    }
  }
  return lights;
}

const empty = (): DataTexture => {
  const texture = new DataTexture(new Float32Array([0, 0, 0, -1e6]), 1, 1, RGBAFormat, FloatType);
  texture.needsUpdate = true;
  return texture;
};

export class Constructive3DLampPools {
  private readonly map = { value: empty() };
  /** Where the map lies: its low corner, and one over its size each way. */
  private readonly box = { value: new Vector4(0, 0, 0, 0) };
  /** From how far off the eye the map's light begins, and over how much further it comes to its full strength: 0 and 0 with no map. */
  private readonly from = { value: new Vector2(0, 0) };
  private key = '';
  /** The light that lit ground gives back (`bounceMap`), and where that map lies: nothing across where there is none. */
  private readonly given = { value: empty() };
  private readonly givenBox = { value: new Vector4(0, 0, 0, 0) };
  private givenKey = '';
  /** A town's light on its own land (`townMap`), where that map lies, and how much of it there is now (lamps are lit by how dark it is out). */
  private readonly land = { value: empty() };
  private readonly landBox = { value: new Vector4(0, 0, 0, 0) };
  private readonly landLit = { value: 0 };
  private landKey = '';

  /** Takes the lamps of the scene: the map is worked out again only when they are other lamps than before. */
  set(lamps: readonly PoolLamp[]): void {
    let sum = lamps.length;
    for (const lamp of lamps) sum = (sum * 31 + lamp.at[0] * 7 + lamp.at[1] * 13 + lamp.at[2] * 17 + lamp.light[0] + lamp.light[1] * 3 + lamp.light[2] * 5 + (lamp.range ?? 0)) % 1e9;
    const key = lamps.length + ' ' + sum;
    if (key === this.key) return;
    this.key = key;
    const made = poolMap(lamps);
    this.map.value.dispose();
    if (!made) {
      this.map.value = empty();
      this.box.value.set(0, 0, 0, 0);
      return;
    }
    const texture = new DataTexture(made.data, made.across, made.down, RGBAFormat, FloatType);
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
    texture.needsUpdate = true;
    this.map.value = texture;
    this.box.value.set(made.low[0], made.low[1], 1 / made.size[0], 1 / made.size[1]);
  }

  /**
   * Takes the lamps whose light the ground gives back (those that say `bounce`), every one of them, near the eye
   * or far: what the ground gives back is read from its map wherever the lamp is, since no light of the picture
   * gives it. Worked out again only when they are other lamps than before.
   */
  bounce(lamps: readonly PoolLamp[]): void {
    let sum = lamps.length;
    for (const lamp of lamps) sum = (sum * 31 + lamp.at[0] * 7 + lamp.at[1] * 13 + lamp.at[2] * 17 + (lamp.light[0] + lamp.light[1] * 3 + lamp.light[2] * 5) * (lamp.bounce ?? 0) + (lamp.range ?? 0)) % 1e9;
    const key = lamps.length + ' ' + sum;
    if (key === this.givenKey) return;
    this.givenKey = key;
    const made = bounceMap(lamps);
    this.given.value.dispose();
    if (!made) {
      this.given.value = empty();
      this.givenBox.value.set(0, 0, 0, 0);
      return;
    }
    const texture = new DataTexture(made.data, made.across, made.down, RGBAFormat, FloatType);
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
    texture.needsUpdate = true;
    this.given.value = texture;
    this.givenBox.value.set(made.low[0], made.low[1], 1 / made.size[0], 1 / made.size[1]);
  }

  /**
   * Takes the scene's far lights (points drawn as lights), whatever is to be left out of them (`not`: the lamps
   * whose light on the ground is worked out for itself), and a key that is the same while the lights are. The
   * map is worked out again only when the key is another, or the lamps to leave out are.
   */
  town(key: string, lights: () => readonly TownLight[], not: readonly (readonly [number, number, number])[] = []): void {
    let sum = not.length;
    for (const lamp of not) sum = (sum * 31 + lamp[0] * 7 + lamp[1] * 13 + lamp[2] * 17) % 1e9;
    const whole = key + ' ' + not.length + ' ' + sum;
    if (whole === this.landKey) return;
    this.landKey = whole;
    const made = key ? townMap(lights(), not) : undefined;
    this.land.value.dispose();
    if (!made) {
      this.land.value = empty();
      this.landBox.value.set(0, 0, 0, 0);
      return;
    }
    const texture = new DataTexture(made.data, made.across, made.down, RGBAFormat, FloatType);
    texture.minFilter = texture.magFilter = LinearFilter;
    texture.wrapS = texture.wrapT = ClampToEdgeWrapping;
    texture.needsUpdate = true;
    this.land.value = texture;
    this.landBox.value.set(made.low[0], made.low[1], 1 / made.size[0], 1 / made.size[1]);
  }

  /** Says how much the far lights are lit, from 0 by day to 1 in the dark: the town's light on its land goes by it. */
  lit(share: number): void { this.landLit.value = Math.max(0, share); }

  /**
   * Says where the lamps that are lights end: at `edge` from the eye the last of them has gone out, having faded
   * over the last `ease` of the way. The map's light comes in over that same stretch. With no `edge` every lamp is
   * a light and the map gives nothing.
   */
  near(edge?: number, ease = 0): void {
    if (edge === undefined || !(edge > 0)) this.from.value.set(0, 0);
    else this.from.value.set(edge - ease, Math.max(ease, 1e-3));
  }

  use<T extends Material>(material: T): T {
    patchMaterialShader(material, 'constructive3d-lamp-pools', shader => {
      if (!shader.fragmentShader.includes('#include <lights_fragment_end>') || !shader.vertexShader.includes('#include <project_vertex>')) return;
      shader.uniforms.constructive3dPoolMap = this.map;
      shader.uniforms.constructive3dPoolBox = this.box;
      shader.uniforms.constructive3dPoolFrom = this.from;
      shader.uniforms.constructive3dBounceMap = this.given;
      shader.uniforms.constructive3dBounceBox = this.givenBox;
      shader.uniforms.constructive3dTownMap = this.land;
      shader.uniforms.constructive3dTownBox = this.landBox;
      shader.uniforms.constructive3dTownLit = this.landLit;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          varying vec3 constructive3dPoolAt;`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          {
            vec4 constructive3dPoolPlace = vec4(transformed, 1.0);
            #ifdef USE_BATCHING
              constructive3dPoolPlace = batchingMatrix * constructive3dPoolPlace;
            #endif
            #ifdef USE_INSTANCING
              constructive3dPoolPlace = instanceMatrix * constructive3dPoolPlace;
            #endif
            constructive3dPoolAt = (modelMatrix * constructive3dPoolPlace).xyz;
          }`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 constructive3dPoolAt;
          uniform sampler2D constructive3dPoolMap;
          uniform vec4 constructive3dPoolBox;
          uniform vec2 constructive3dPoolFrom;
          uniform sampler2D constructive3dBounceMap;
          uniform vec4 constructive3dBounceBox;
          uniform sampler2D constructive3dTownMap;
          uniform vec4 constructive3dTownBox;
          uniform float constructive3dTownLit;`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          // What the lit ground gives back, wherever the lamp is: it is no light of the picture's.
          if (constructive3dBounceBox.z > 0.0) {
            vec2 constructive3dBounceUv = (constructive3dPoolAt.xz - constructive3dBounceBox.xy) * constructive3dBounceBox.zw;
            if (all(greaterThanEqual(constructive3dBounceUv, vec2(0.0))) && all(lessThanEqual(constructive3dBounceUv, vec2(1.0)))) {
              vec4 constructive3dBounce = texture2D(constructive3dBounceMap, constructive3dBounceUv);
              float constructive3dBounceFaces = inverseTransformDirection(normal, viewMatrix).y;
              // What faces down takes all of it, a wall half, and what faces up the little that comes down again.
              float constructive3dBounceTakes = constructive3dBounceFaces < 0.0 ? mix(${BOUNCE_WALL.toFixed(2)}, ${BOUNCE_DOWN.toFixed(2)}, -constructive3dBounceFaces) : mix(${BOUNCE_WALL.toFixed(2)}, ${BOUNCE_UP.toFixed(2)}, constructive3dBounceFaces);
              // And less of it the higher over the ground (the lanterns hang ${POOL_HANGS.toFixed(1)} over it), and none above the lanterns' own light.
              float constructive3dBounceHigh = max(constructive3dPoolAt.y - (constructive3dBounce.a - ${POOL_HANGS.toFixed(1)}), 0.0) / ${BOUNCE_REACH.toFixed(1)};
              if (constructive3dBounce.a > -1.0e5) reflectedLight.indirectDiffuse += constructive3dBounce.rgb * constructive3dBounceTakes / (1.0 + constructive3dBounceHigh * constructive3dBounceHigh) * BRDF_Lambert(material.diffuseColor);
            }
          }
          // A town's light on its own land, past where its lights are things to be lit by themselves.
          if (constructive3dTownBox.z > 0.0 && constructive3dTownLit > 0.0) {
            vec2 constructive3dTownUv = (constructive3dPoolAt.xz - constructive3dTownBox.xy) * constructive3dTownBox.zw;
            float constructive3dTownShare = smoothstep(${TOWN_NEAR[0].toFixed(1)}, ${TOWN_NEAR[1].toFixed(1)}, distance(constructive3dPoolAt, cameraPosition)) * constructive3dTownLit;
            if (constructive3dTownShare > 0.0 && all(greaterThanEqual(constructive3dTownUv, vec2(0.0))) && all(lessThanEqual(constructive3dTownUv, vec2(1.0)))) {
              // Level ground takes all of it, a wall a part, and what faces down none.
              float constructive3dTownUp = inverseTransformDirection(normal, viewMatrix).y;
              float constructive3dTownTakes = constructive3dTownUp >= 0.0 ? mix(${POOL_WALL.toFixed(2)}, 1.0, constructive3dTownUp) : ${POOL_WALL.toFixed(2)} * (1.0 + constructive3dTownUp);
              reflectedLight.directDiffuse += texture2D(constructive3dTownMap, constructive3dTownUv).rgb * constructive3dTownShare * constructive3dTownTakes * BRDF_Lambert(material.diffuseColor);
            }
          }
          if (constructive3dPoolFrom.y > 0.0) {
            vec2 constructive3dPoolUv = (constructive3dPoolAt.xz - constructive3dPoolBox.xy) * constructive3dPoolBox.zw;
            float constructive3dPoolShare = clamp((distance(constructive3dPoolAt, cameraPosition) - constructive3dPoolFrom.x) / constructive3dPoolFrom.y, 0.0, 1.0);
            if (constructive3dPoolShare > 0.0 && all(greaterThanEqual(constructive3dPoolUv, vec2(0.0))) && all(lessThanEqual(constructive3dPoolUv, vec2(1.0)))) {
              vec4 constructive3dPool = texture2D(constructive3dPoolMap, constructive3dPoolUv);
              // Level ground takes all of it, a wall a part, and what is above the lanterns none.
              vec3 constructive3dPoolUp = inverseTransformDirection(normal, viewMatrix);
              float constructive3dPoolTakes = mix(${POOL_WALL.toFixed(2)}, 1.0, max(constructive3dPoolUp.y, 0.0)) * (1.0 - smoothstep(constructive3dPool.a - 0.5, constructive3dPool.a + ${POOL_OVER.toFixed(2)}, constructive3dPoolAt.y));
              reflectedLight.directDiffuse += constructive3dPool.rgb * constructive3dPoolShare * constructive3dPoolTakes * BRDF_Lambert(material.diffuseColor);
            }
          }`);
    });
    return material;
  }

  dispose(): void { this.map.value.dispose(); this.given.value.dispose(); this.land.value.dispose(); }
}
