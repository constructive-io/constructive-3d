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
          uniform vec2 constructive3dPoolFrom;`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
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

  dispose(): void { this.map.value.dispose(); }
}
