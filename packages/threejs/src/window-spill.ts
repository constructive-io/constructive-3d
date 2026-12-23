import { type BufferGeometry, InstancedMesh, type Material, Matrix4, Mesh, type Object3D, Vector3, Vector4 } from 'three';

import { patchMaterialShader } from './material-shader.js';
import { SHOW_HIGH, SHOW_LIT, SHOW_WIDE, windowFrame, windowLights } from './window-glass.js';

/**
 * The light of lit windows on what is outside them.
 *
 * A lit window was the brightest thing in a street at night and lit nothing: its sill, the boards beside it, the
 * steps under it and the pavement in front were as dark as under a window with no light on. But a window is a
 * lamp, a sheet of light as large as itself that shines the way it faces. So the lit windows nearest the eye are
 * given to every surface as that: a patch of light of the window's size and colour, which falls on a surface by
 * how squarely the window faces it and it the window, over the square of the way between them.
 *
 * Which windows are lit, and in what colour, is the glass's own to say (`window-glass`), by where the room stands;
 * it is worked out here the same way, so the light on a sill is of the room seen over it, a screen's light
 * wavers on the wall across from it, and a dark window gives none. It is light without a shadow, and it reaches
 * a few strides: enough for a house's own front and the ground before it. No light is added to the picture and
 * nothing is drawn for it.
 */

/** How many windows light what is about them at once: the nearest the eye. */
export const SPILL_MOST = 32;
/** How far a window's light reaches, in metres: it is gone by there. */
export const SPILL_REACH = 9;
/** And how far off the eye a window is whose light is not worked out at all. */
export const SPILL_FAR = 60;
/**
 * A room is shown through its glass dimmer than it is, so that its colour is not lost in the picture. The light it
 * gives the street is of the room as it is: this many times what the glass shows.
 */
export const SPILL_SHARE = 3;

const f = Math.fround, fract = (x: number): number => f(x - Math.floor(x));

/** The glass's own hash of a place (`c3dWinHash`), worked out as the picture works it out: in single precision. */
export function windowHash(x: number, y: number, z: number): number {
  let px = fract(f(f(x) * f(0.1031))), py = fract(f(f(y) * f(0.1030))), pz = fract(f(f(z) * f(0.0973)));
  const dot = f(f(f(px * f(py + f(33.33))) + f(py * f(px + f(33.33)))) + f(pz * f(pz + f(33.33))));
  px = f(px + dot); py = f(py + dot); pz = f(pz + dot);
  return fract(f(f(px + py) * pz));
}

const lampOf = (h: number): [number, number, number] => (h < 0.5 ? [1, 0.56, 0.22] : h < 0.78 ? [1, 0.7, 0.38] : h < 0.9 ? [0.82, 0.9, 1] : [0.42, 0.58, 1]);
const wallOf = (h: number): [number, number, number] => (h < 0.3 ? [0.82, 0.8, 0.74] : h < 0.5 ? [0.8, 0.72, 0.58] : h < 0.62 ? [0.62, 0.7, 0.66] : h < 0.74 ? [0.6, 0.67, 0.76]
  : h < 0.86 ? [0.76, 0.58, 0.46] : h < 0.94 ? [0.7, 0.66, 0.5] : [0.52, 0.3, 0.26]);

/**
 * The light a window gives the street: of the room behind a window whose middle is at `mid` and that faces `way`,
 * where `lights` of the windows are lit of an evening, at a moment of the night (`night`: how dark it is out, how
 * many of the evening's lights are still on, the time). Undefined for a room that is dark. `room` is whether the
 * glass has a room behind it (its `fine` level) or is a flat pane, which is lit window by window.
 */
export function windowLight(mid: readonly [number, number, number], way: readonly [number, number, number], lights = windowLights,
  night: readonly [number, number, number] = [1, 1, 0], room = true, half?: readonly [number, number]): [number, number, number] | undefined {
  if (half && half[0] >= SHOW_WIDE && half[1] >= SHOW_HIGH) {
    // A show window (see the glass): lit for the street, by where it stands alone.
    const kx = Math.floor(f(f(mid[0]) * 3) + 0.5), ky = Math.floor(f(f(mid[1]) * 3) + 0.5), kz = Math.floor(f(f(mid[2]) * 3) + 0.5);
    if (!(f(SHOW_LIT * f(0.5 + 0.5 * night[1])) >= windowHash(kx + 733, ky + 733, kz + 733)) || !(night[0] >= f(0.15 + 0.2 * windowHash(kx + 757, ky + 757, kz + 757)))) return;
    const lamp = windowHash(kx + 769, ky + 769, kz + 769) < 0.55 ? [1, 0.82, 0.6] : [0.85, 0.92, 1], power = 1 + 0.3 * windowHash(Math.floor(f(f(f(mid[0]) - f(f(way[0]) * 1.25)) / f(3.4))) + 73, Math.floor(f(f(f(mid[1]) - f(f(way[1]) * 1.25)) / 3)) + 73, Math.floor(f(f(f(mid[2]) - f(f(way[2]) * 1.25)) / f(3.4))) + 73);
    return [0, 1, 2].map(k => lamp[k] * (room ? power * SPILL_SHARE : 0.8 * 1.6)) as [number, number, number];
  }
  if (!room) {
    const kx = Math.floor(f(f(mid[0]) * 3) + 0.5), ky = Math.floor(f(f(mid[1]) * 3) + 0.5), kz = Math.floor(f(f(mid[2]) * 3) + 0.5);
    if (!(lights * night[1] >= windowHash(kx, ky, kz)) || !(night[0] >= f(windowHash(kx + 17, ky + 17, kz + 17) * 0.8 + 0.1))) return;
    const lamp = lampOf(windowHash(kx + 41, ky + 41, kz + 41)), h4 = windowHash(kx + 73, ky + 73, kz + 73), wall = wallOf(h4), power = (0.55 + 0.45 * h4) * 1.6;
    return [lamp[0] * wall[0] * power, lamp[1] * wall[1] * power, lamp[2] * wall[2] * power];
  }
  const kx = Math.floor(f(f(f(mid[0]) - f(f(way[0]) * 1.25)) / f(3.4))), ky = Math.floor(f(f(f(mid[1]) - f(f(way[1]) * 1.25)) / 3)), kz = Math.floor(f(f(f(mid[2]) - f(f(way[2]) * 1.25)) / f(3.4)));
  const r1 = windowHash(kx + 733, ky + 733, kz + 733), r2 = windowHash(kx + 23, ky + 23, kz + 23);
  // (Its household: see the glass. Some are wholly dark, some have a room or two lit, a few every light on.)
  const home = windowHash(Math.floor(kx * 0.5), 911, Math.floor(kz * 0.5)), keeps = home < 0.16 ? 0 : home < 0.4 ? 0.6 : home < 0.85 ? 1.2 : 1.8;
  if (keeps === 0 || !(f(f(lights * night[1]) * keeps) >= r1) || !(night[0] >= f(r2 * 0.8 + 0.1))) return;
  const dim = windowHash(kx + 173, ky + 173, kz + 173) <= 0.2 ? 0.4 : 1;
  const r3 = windowHash(kx + 41, ky + 41, kz + 41), r4 = windowHash(kx + 73, ky + 73, kz + 73), r5 = windowHash(kx + 101, ky + 101, kz + 101);
  const lamp = lampOf(r3), wall = wallOf(r5);
  // A screen is dimmer than a lamp, and never still.
  const power = r3 >= 0.9 ? 0.4 + 0.14 * Math.sin(night[2] * 7 + r1 * 40) * Math.sin(night[2] * 2.3 + r2 * 9) : (0.65 + 0.45 * r4) * dim;
  // (What comes out is the room's light off its walls and through its cloth: between the wall's colour and the lamp's.)
  return [0, 1, 2].map(k => lamp[k] * power * SPILL_SHARE * (0.7 * wall[k] + 0.3)) as [number, number, number];
}

/** A window that lights the street: its middle, the way it faces, its area, and its light. */
export interface SpillWindow {
  readonly at: readonly [number, number, number];
  readonly way: readonly [number, number, number];
  readonly area: number;
  readonly light: readonly [number, number, number];
}

/**
 * What a window gives a place that faces `facing`: its light by its area, by how squarely it faces the place and
 * the place it, over the square of the way between them (and no more than a surface against the glass would have),
 * falling to nothing at `SPILL_REACH`. A window sends its light forward, out of the depth of its wall and past
 * its own frame and whatever hangs in it, so how squarely it faces the place counts twice: the post beside a
 * window and the wall next door get little of it. For each of red, green and blue.
 */
export function spillAt(window: SpillWindow, place: readonly [number, number, number], facing: readonly [number, number, number]): [number, number, number] {
  const to = [place[0] - window.at[0], place[1] - window.at[1], place[2] - window.at[2]], far2 = to[0] * to[0] + to[1] * to[1] + to[2] * to[2];
  if (far2 >= SPILL_REACH * SPILL_REACH || far2 < 1e-8) return [0, 0, 0];
  const far = Math.sqrt(far2), out = Math.max(0, (to[0] * window.way[0] + to[1] * window.way[1] + to[2] * window.way[2]) / far);
  const takes = Math.max(0, -(to[0] * facing[0] + to[1] * facing[1] + to[2] * facing[2]) / far);
  const share = window.area * out * out * takes / (far2 + window.area) * (1 - far2 / (SPILL_REACH * SPILL_REACH)) ** 2;
  return [window.light[0] * share, window.light[1] * share, window.light[2] * share];
}

/** The windows of a pane of glass, eight numbers each: its middle, the way it faces, half its width and half its height. Set by `windowRooms`. */
export const windowsOf = (geometry: BufferGeometry): Float32Array | undefined => geometry.userData.constructive3dWindows as Float32Array | undefined;

const place = new Matrix4(), mid = new Vector3(), way = new Vector3();

/**
 * The lit windows about an eye, nearest first: of every pane of glass under `root` that is a building's, at each
 * place it is drawn. A window drawn twice (a building's glass at two levels of detail) is one window.
 */
export function litWindows(root: Object3D, eye: Vector3, night: readonly [number, number, number], far = SPILL_FAR): (SpillWindow & { away: number })[] {
  const found = new Map<string, SpillWindow & { away: number }>();
  const from = (matrix: Matrix4, windows: Float32Array, lights: number, room: boolean): void => {
    for (let i = 0; i < windows.length; i += 8) {
      // A pane with no width is no window, and one that lies flat is a skylight: neither lights the street.
      if (!(windows[i + 6] > 0.05) || Math.abs(windows[i + 4]) > 0.7) continue;
      mid.set(windows[i], windows[i + 1], windows[i + 2]).applyMatrix4(matrix);
      const away = mid.distanceTo(eye);
      if (away > far) continue;
      way.set(windows[i + 3], windows[i + 4], windows[i + 5]).transformDirection(matrix);
      const key = `${Math.round(mid.x * 10)} ${Math.round(mid.y * 10)} ${Math.round(mid.z * 10)}`;
      if (found.has(key)) continue;
      const light = windowLight([mid.x, mid.y, mid.z], [way.x, way.y, way.z], lights, night, room, [windows[i + 6], windows[i + 7]]);
      if (!light) continue;
      // (A scale on the place it is drawn at is a larger window.)
      const scale = Math.cbrt(Math.abs(matrix.determinant()));
      found.set(key, { at: [mid.x, mid.y, mid.z], way: [way.x, way.y, way.z], area: 4 * windows[i + 6] * windows[i + 7] * scale * scale, light, away });
    }
  };
  const walk = (object: Object3D): void => {
    // (Which level of a thing is shown is settled as the picture is drawn; its glass is the same at each.)
    if (!object.visible && !(object.parent as { isLOD?: boolean } | null)?.isLOD) return;
    if (object instanceof Mesh) {
      const windows = windowsOf(object.geometry as BufferGeometry), material = (Array.isArray(object.material) ? object.material[0] : object.material) as Material | undefined;
      const detail = material?.userData.constructive3dDetail as string | undefined;
      if (windows?.length && (detail === 'window' || detail === 'pane')) {
        const lights = typeof material!.userData.constructive3dWindowLights === 'number' ? material!.userData.constructive3dWindowLights as number : windowLights;
        if (object instanceof InstancedMesh) {
          const array = object.instanceMatrix.array as Float32Array, world = object.matrixWorld.elements, reach = far + 40;
          for (let n = 0; n < object.count; n++) {
            // (A building further off than its own size and the reach of the search has no window in it.)
            if (Math.hypot(array[n * 16 + 12] + world[12] - eye.x, array[n * 16 + 13] + world[13] - eye.y, array[n * 16 + 14] + world[14] - eye.z) > reach) continue;
            from(place.fromArray(array, n * 16).premultiply(object.matrixWorld), windows, lights, detail === 'window');
          }
        } else from(object.matrixWorld, windows, lights, detail === 'window');
      }
    }
    for (const child of object.children) walk(child);
  };
  walk(root);
  return [...found.values()].sort((a, b) => a.away - b.away || a.at[0] - b.at[0] || a.at[1] - b.at[1] || a.at[2] - b.at[2]);
}

/**
 * How much of its light each of the nearest `SPILL_MOST` windows gives, of windows given nearest first by how far
 * off they are: all of it near the eye, and less toward the furthest that is counted, which is the first window
 * left out or, where none is, `far`. The last gives nothing, so a window comes in and goes out from nothing.
 */
export function spillShares(away: readonly number[], far = SPILL_FAR): number[] {
  const edge = away.length > SPILL_MOST ? Math.min(far, away[SPILL_MOST]) : far;
  return away.slice(0, SPILL_MOST).map(one => Math.min(1, Math.max(0, (edge - one) / Math.max(0.25 * edge, 1e-6))));
}

export class Constructive3DWindowSpill {
  private readonly at = { value: Array.from({ length: SPILL_MOST }, () => new Vector4()) };
  private readonly way = { value: Array.from({ length: SPILL_MOST }, () => new Vector3()) };
  private readonly light = { value: Array.from({ length: SPILL_MOST }, () => new Vector3()) };
  private readonly count = { value: 0 };
  /** A ball that holds everything the windows light: outside it nothing is worked out. */
  private readonly ball = { value: new Vector4(0, 0, 0, 0) };

  /**
   * Takes the lit windows about the eye, nearest first (`litWindows`). The nearest `SPILL_MOST` light the street;
   * where there are more, the furthest of those are dimmed, the last to nothing, so none goes out all at once as
   * the eye moves. Where there are fewer, the same is done toward `far`, past which a window is not looked for: one
   * that comes within it as the eye moves comes in from nothing.
   */
  set(windows: readonly (SpillWindow & { away: number })[], far = SPILL_FAR): void {
    const shares = spillShares(windows.map(one => one.away), far), count = shares.length;
    let low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < count; i++) {
      const one = windows[i], share = shares[i];
      this.at.value[i].set(one.at[0], one.at[1], one.at[2], one.area);
      this.way.value[i].set(one.way[0], one.way[1], one.way[2]);
      this.light.value[i].set(one.light[0] * share, one.light[1] * share, one.light[2] * share);
      low = low.map((value, k) => Math.min(value, one.at[k])); high = high.map((value, k) => Math.max(value, one.at[k]));
    }
    this.count.value = count;
    if (count) this.ball.value.set((low[0] + high[0]) / 2, (low[1] + high[1]) / 2, (low[2] + high[2]) / 2, Math.hypot(high[0] - low[0], high[1] - low[1], high[2] - low[2]) / 2 + SPILL_REACH);
    else this.ball.value.set(0, 0, 0, 0);
  }

  /** Finds the lit windows about the eye of a picture and takes them. */
  update(root: Object3D, eye: Vector3): void {
    const night = windowFrame.night.value;
    // By day no room's lamp is seen on the street.
    this.set(night.x > 0.1 ? litWindows(root, eye, [night.x, night.y, night.z]) : []);
  }

  use<T extends Material>(material: T): T {
    patchMaterialShader(material, 'constructive3d-window-spill', shader => {
      if (!shader.fragmentShader.includes('#include <lights_fragment_end>') || !shader.vertexShader.includes('#include <project_vertex>')) return;
      shader.uniforms.constructive3dSpillAt = this.at;
      shader.uniforms.constructive3dSpillWay = this.way;
      shader.uniforms.constructive3dSpillLight = this.light;
      shader.uniforms.constructive3dSpillCount = this.count;
      shader.uniforms.constructive3dSpillBall = this.ball;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          varying vec3 constructive3dSpillPlace;`)
        .replace('#include <project_vertex>', `#include <project_vertex>
          {
            vec4 constructive3dSpillStood = vec4(transformed, 1.0);
            #ifdef USE_BATCHING
              constructive3dSpillStood = batchingMatrix * constructive3dSpillStood;
            #endif
            #ifdef USE_INSTANCING
              constructive3dSpillStood = instanceMatrix * constructive3dSpillStood;
            #endif
            constructive3dSpillPlace = (modelMatrix * constructive3dSpillStood).xyz;
          }`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 constructive3dSpillPlace;
          uniform vec4 constructive3dSpillAt[${SPILL_MOST}];
          uniform vec3 constructive3dSpillWay[${SPILL_MOST}];
          uniform vec3 constructive3dSpillLight[${SPILL_MOST}];
          uniform int constructive3dSpillCount;
          uniform vec4 constructive3dSpillBall;`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          if (constructive3dSpillCount > 0 && distance(constructive3dSpillPlace, constructive3dSpillBall.xyz) < constructive3dSpillBall.w) {
            vec3 constructive3dSpillFacing = inverseTransformDirection(normal, viewMatrix), constructive3dSpillSum = vec3(0.0);
            for (int i = 0; i < ${SPILL_MOST}; i++) {
              if (i >= constructive3dSpillCount) break;
              vec3 constructive3dSpillTo = constructive3dSpillPlace - constructive3dSpillAt[i].xyz;
              float constructive3dSpillFar = dot(constructive3dSpillTo, constructive3dSpillTo);
              if (constructive3dSpillFar >= ${(SPILL_REACH * SPILL_REACH).toFixed(1)} || constructive3dSpillFar < 1e-8) continue;
              vec3 constructive3dSpillAlong = constructive3dSpillTo * inversesqrt(constructive3dSpillFar);
              float constructive3dSpillOut = max(dot(constructive3dSpillAlong, constructive3dSpillWay[i]), 0.0), constructive3dSpillTakes = max(-dot(constructive3dSpillAlong, constructive3dSpillFacing), 0.0);
              float constructive3dSpillFade = 1.0 - constructive3dSpillFar / ${(SPILL_REACH * SPILL_REACH).toFixed(1)};
              constructive3dSpillSum += constructive3dSpillLight[i] * (constructive3dSpillAt[i].w * constructive3dSpillOut * constructive3dSpillOut * constructive3dSpillTakes / (constructive3dSpillFar + constructive3dSpillAt[i].w) * constructive3dSpillFade * constructive3dSpillFade);
            }
            reflectedLight.directDiffuse += constructive3dSpillSum * BRDF_Lambert(material.diffuseColor);
          }`);
    });
    return material;
  }
}
