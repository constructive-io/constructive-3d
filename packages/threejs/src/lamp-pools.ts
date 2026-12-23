import { ClampToEdgeWrapping, DataTexture, FloatType, LinearFilter, type Material, RGBAFormat, Vector2, Vector4 } from 'three';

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
          uniform vec4 constructive3dBounceBox;`)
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

  dispose(): void { this.map.value.dispose(); this.given.value.dispose(); }
}
