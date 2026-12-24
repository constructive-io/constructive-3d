/**
 * Windows: the glass of a building, drawn with a room behind it.
 *
 * A window is not a dark rectangle. By day it is a mirror of the sky at a glancing angle and a view into a dim room
 * head on, with curtains or a blind just behind the glass in full daylight. After dark it is the other way about: the
 * room is the brightest thing in the street, and what shows is its lamp, its walls and the cloth across it.
 *
 * The room is not built. Each pane knows which window it belongs to (`windowRooms`), and for every pixel the line of
 * sight is followed through the glass into a box behind it, to the wall, floor or ceiling it meets: interior mapping
 * (van Dongen, *Interior Mapping*, CGI 2008). That place is lit as a room is: by its lamp, falling off with the
 * square of the distance and with the angle it strikes at, plus what comes back off the other walls; and by day by
 * the sky through the window, which is a patch of light of the window's size. Glass passes less and mirrors more
 * the more it is seen aslant (Fresnel, by Schlick's approximation); the mirror is the material's own.
 *
 * Lights come on by themselves. Each room has an hour of dusk at which it is lit, and fewer are lit the later it
 * gets; `lights` on a building says how many are lit in the evening.
 *
 * A window too small to see into is drawn as the one colour all of that comes to, so there is nothing to shimmer.
 * Glass that is not marked `detail: 'fine'` is a flat pane, dark by day and lit at night: the cheap level of the same.
 */
import { type BufferGeometry, Float32BufferAttribute, type Material, MeshStandardMaterial, Vector2, Vector3, Vector4 } from 'three';

import { glassStreet, glassStreetUniforms } from './glass-street.js';
import { lampGlintCapped, patchMaterialShader } from './material-shader.js';

/** What a pane of glass carries in its `c3dFinish` where a shop is behind it: this and the number of its trade (the buildings' `glassRooms`). */
export const GLASS_ROOMS = 20;

/** What every window reads each frame: the scene keeps it up to date. */
export const windowFrame = {
  /** How dark it is out, 0 (day) to 1 (night); how many of the evening's lights are still on at this hour; the time; unused. */
  night: { value: new Vector4(0, 1, 0, 0) },
  /** The light of the sky, which lights a room by day. */
  sky: { value: new Vector3(0.6, 0.72, 0.95) },
};

/** How many of the lights of an evening are on at an hour of the clock: all of them until ten, few by two, some before dawn. */
export function lightsAt(hour: number): number {
  const h = ((hour % 24) + 24) % 24, between = (a: number, b: number, from: number, to: number) => from + (to - from) * Math.min(1, Math.max(0, (h - a) / (b - a)));
  if (h >= 16 && h < 22) return 1;
  if (h >= 22) return between(22, 24.5, 1, 0.3);
  if (h < 0.5) return between(-2, 0.5, 1, 0.3);
  if (h < 2) return between(0.5, 2, 0.3, 0.1);
  if (h < 5) return 0.1;
  if (h < 7) return between(5, 7, 0.1, 0.4);
  return 0.4;
}

/**
 * The hour of the clock where a scene is: by its time zone, or failing that by its longitude, fifteen degrees to the
 * hour. With neither, or no time, it is taken to be evening.
 */
export function hourAt(world?: { readonly epochMs?: number; readonly timezone?: string; readonly origin?: { readonly lon: number } }): number {
  if (world?.epochMs === undefined) return 20;
  if (world.timezone) {
    try {
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone: world.timezone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(world.epochMs));
      const part = (type: string): number => +(parts.find(one => one.type === type)?.value ?? 0);
      return part('hour') % 24 + part('minute') / 60;
    } catch { /* A zone this machine does not know: by the longitude. */ }
  }
  const hours = world.epochMs / 3600000 + (world.origin?.lon ?? 0) / 15;
  return ((hours % 24) + 24) % 24;
}

/** The most a pane of glass gives back of a lamp: no more than a lantern's own image in it. (See `lampGlintCapped`.) */
/** A show window: glass at least this wide and this high, each way from its middle, as a shop has and a house has not. */
export const SHOW_WIDE = 1.0, SHOW_HIGH = 0.6;
/** How many show windows are lit of an evening; half of them stay lit all night. */
export const SHOW_LIT = 0.8;
/**
 * The white of a tube or a shop's white lamps, as it is seen from a street lit by warmer ones: a pale white with
 * no blue in it (nothing behind a window but a screen is bluer than daylight), and less of it than a bulb gives, so
 * that a white room under a white lamp is a lit room and not a blank white card in the wall.
 */
export const WHITE_LAMP = [0.75, 0.77, 0.71] as const;
/**
 * The most that the light through a window's cloth, or from a room too far off to make out, is brighter on the side
 * of its lamp than in its middle, and the least it is on the other side (one over this).
 */
export const WINDOW_TOWARD = 2;
/**
 * How much of a room's light its curtains pass where they are drawn across the glass: lined cloth, which passes a
 * sixth or so. (A blind passes a third and a net most of it.) At a third, every curtained room in a street was a
 * card of one bright cream, as bright as a room looked into; and those are most of the lit windows there are.
 */
export const CURTAIN_PASSES = 0.15;
/**
 * How much of a lit room's light is drawn. A lit wall is some thirty times as bright as the sidewalk under a street
 * lamp, and a picture that holds the street cannot hold that: drawn in full, every lit window is a card of one
 * cream with nothing to be made out in it. At this the room is still the brightest thing in its street after the
 * lamps, and its lamp, its walls and what hangs at its window can be told apart. (A shop's show window is not
 * turned down: it is lit to be seen from across the street.)
 */
export const ROOM_DRAWN = 0.6;
export const GLASS_GLINT = 0.3;

/** How dark it is out for a sun so many degrees above the horizon: lights begin to come on with the sun still up, and all are on by the end of dusk. */
export const darkAt = (elevation: number): number => Math.min(1, Math.max(0, (6 - elevation) / 12));

/**
 * Says of each pane of glass which window it is part of: `c3dRoom`, the middle of the window, and `c3dPane`, half its
 * width and height. Triangles that share corners are a pane; panes facing one way, within a sash's thickness of one
 * plane, with less than a hand's width of frame between them are a window, so the two sashes of a window, or its small panes, have one room behind them.
 *
 * `proud` is how far the glass has been brought out from where its window is, for a plain shape of the building to
 * show it: the window is still where it was, so it is the same room, lit or dark, that it is from near.
 */
export function windowRooms(geometry: BufferGeometry, proud = 0): void {
  const position = geometry.getAttribute('position'), normal = geometry.getAttribute('normal');
  if (!position || !normal || geometry.getAttribute('c3dRoom')) return;
  const count = position.count, index = geometry.getIndex();
  const corner = (i: number): number => (index ? index.getX(i) : i), triangles = (index ? index.count : count) / 3;
  const parent = Int32Array.from({ length: count }, (_, i) => i);
  const find = (i: number): number => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const join = (a: number, b: number): void => { const ra = find(a), rb = find(b); if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb); };
  // Corners at one place that face one way are one corner.
  const places = new Map<string, number>();
  for (let i = 0; i < count; i++) {
    const key = `${Math.round(position.getX(i) * 500)} ${Math.round(position.getY(i) * 500)} ${Math.round(position.getZ(i) * 500)} ${Math.round(normal.getX(i) * 8)} ${Math.round(normal.getY(i) * 8)} ${Math.round(normal.getZ(i) * 8)}`;
    const first = places.get(key);
    if (first === undefined) places.set(key, i);
    else join(first, i);
  }
  for (let t = 0; t < triangles; t++) { join(corner(t * 3), corner(t * 3 + 1)); join(corner(t * 3), corner(t * 3 + 2)); }
  // Each pane: which way it faces, and how far it reaches across, up and out, in a frame that stands upright.
  type Pane = { way: [number, number, number]; across: [number, number, number]; up: [number, number, number]; low: [number, number, number]; high: [number, number, number]; root: number };
  const panes = new Map<number, Pane>();
  for (let i = 0; i < count; i++) {
    const root = find(i);
    let pane = panes.get(root);
    if (!pane) {
      const way: [number, number, number] = [normal.getX(root), normal.getY(root), normal.getZ(root)], long = Math.hypot(...way) || 1;
      for (let k = 0; k < 3; k++) way[k] /= long;
      // Across: level, along the wall. A pane that lies flat has no wall to be along, and takes x.
      let across: [number, number, number] = [way[2], 0, -way[0]];
      const wide = Math.hypot(...across);
      across = wide > 0.05 ? [across[0] / wide, 0, across[2] / wide] : [1, 0, 0];
      const up: [number, number, number] = [way[1] * across[2] - way[2] * across[1], way[2] * across[0] - way[0] * across[2], way[0] * across[1] - way[1] * across[0]];
      panes.set(root, pane = { way, across, up, low: [Infinity, Infinity, Infinity], high: [-Infinity, -Infinity, -Infinity], root });
    }
    const at = [position.getX(i), position.getY(i), position.getZ(i)];
    const along = [pane.across, pane.up, pane.way].map(axis => axis[0] * at[0] + axis[1] * at[1] + axis[2] * at[2]);
    for (let k = 0; k < 3; k++) { pane.low[k] = Math.min(pane.low[k], along[k]); pane.high[k] = Math.max(pane.high[k], along[k]); }
  }
  // Windows: panes facing one way, in one plane, close together. Found by squares of two metres in their own plane.
  const gap = 0.22, square = 2, cells = new Map<string, Pane[]>(), window = new Map<number, number>();
  for (const pane of panes.values()) window.set(pane.root, pane.root);
  const whole = (root: number): number => { let at = root; while (window.get(at) !== at) at = window.get(at)!; window.set(root, at); return at; };
  for (const pane of panes.values()) {
    const facing = `${Math.round(pane.way[0] * 12)} ${Math.round(pane.way[1] * 12)} ${Math.round(pane.way[2] * 12)}`;
    for (let x = Math.floor((pane.low[0] - gap) / square); x <= Math.floor((pane.high[0] + gap) / square); x++) {
      for (let y = Math.floor((pane.low[1] - gap) / square); y <= Math.floor((pane.high[1] + gap) / square); y++) {
        const key = `${facing} ${x} ${y}`, others = cells.get(key);
        if (!others) { cells.set(key, [pane]); continue; }
        for (const other of others) {
          const near = pane.way[0] * other.way[0] + pane.way[1] * other.way[1] + pane.way[2] * other.way[2] > 0.985 && Math.abs(pane.low[2] - other.low[2]) < 0.08
            && pane.low[0] - other.high[0] < gap && other.low[0] - pane.high[0] < gap && pane.low[1] - other.high[1] < gap && other.low[1] - pane.high[1] < gap;
          if (near) { const a = whole(pane.root), b = whole(other.root); if (a !== b) window.set(Math.max(a, b), Math.min(a, b)); }
        }
        others.push(pane);
      }
    }
  }
  // Each window: its middle and half its size, in the frame of its first pane.
  const rooms = new Map<number, { frame: Pane; low: [number, number, number]; high: [number, number, number] }>();
  for (const pane of panes.values()) {
    const root = whole(pane.root);
    let room = rooms.get(root);
    if (!room) rooms.set(root, room = { frame: panes.get(root)!, low: [Infinity, Infinity, Infinity], high: [-Infinity, -Infinity, -Infinity] });
    for (let k = 0; k < 3; k++) { room.low[k] = Math.min(room.low[k], pane.low[k]); room.high[k] = Math.max(room.high[k], pane.high[k]); }
  }
  const middle = new Float32Array(count * 3), half = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const room = rooms.get(whole(find(i)))!, { across, up, way } = room.frame;
    const mid = [0, 1, 2].map(k => (room.low[k] + room.high[k]) / 2);
    mid[2] -= proud;
    for (let k = 0; k < 3; k++) middle[i * 3 + k] = across[k] * mid[0] + up[k] * mid[1] + way[k] * mid[2];
    half[i * 2] = (room.high[0] - room.low[0]) / 2;
    half[i * 2 + 1] = (room.high[1] - room.low[1]) / 2;
  }
  // And the windows themselves, for what they light outside (`window-spill`): each its middle, the way it faces, and half its size.
  const windows: number[] = [];
  for (const room of rooms.values()) {
    const { across, up, way } = room.frame, mid = [0, 1, 2].map(k => (room.low[k] + room.high[k]) / 2);
    mid[2] -= proud;
    windows.push(...[0, 1, 2].map(k => across[k] * mid[0] + up[k] * mid[1] + way[k] * mid[2]), ...way, (room.high[0] - room.low[0]) / 2, (room.high[1] - room.low[1]) / 2);
  }
  geometry.userData.constructive3dWindows = new Float32Array(windows);
  geometry.setAttribute('c3dRoom', new Float32BufferAttribute(middle, 3));
  geometry.setAttribute('c3dPane', new Float32BufferAttribute(half, 2));
}

const vertex = /* glsl */`
  attribute vec3 c3dRoom;
  attribute vec2 c3dPane;
  attribute float c3dFinish;
  varying float c3dWinTrade;
  varying vec3 c3dWinAt;
  varying vec3 c3dWinMid;
  varying vec3 c3dWinFace;
  varying vec2 c3dWinHalf;`;

const project = /* glsl */`
  {
    vec4 c3dWinPlace = vec4(transformed, 1.0), c3dWinMiddle = vec4(c3dRoom, 1.0);
    vec3 c3dWinWay = objectNormal;
    #ifdef USE_INSTANCING
      c3dWinPlace = instanceMatrix * c3dWinPlace;
      c3dWinMiddle = instanceMatrix * c3dWinMiddle;
      c3dWinWay = mat3(instanceMatrix) * c3dWinWay;
    #endif
    c3dWinAt = (modelMatrix * c3dWinPlace).xyz;
    c3dWinMid = (modelMatrix * c3dWinMiddle).xyz;
    c3dWinFace = normalize(mat3(modelMatrix) * c3dWinWay);
    c3dWinHalf = c3dPane;
    c3dWinTrade = c3dFinish;
  }`;

const declarations = /* glsl */`
  uniform vec4 c3dWindowNight;
  uniform vec3 c3dWindowSky;
  uniform float c3dWindowLights;
  uniform float c3dWindowShows;
  varying vec3 c3dWinAt;
  varying vec3 c3dWinMid;
  varying vec3 c3dWinFace;
  varying vec2 c3dWinHalf;
  varying float c3dWinTrade;
  uniform vec2 c3dWindowGrid;
  vec3 c3dWinGlow = vec3(0.0);
  float c3dWinPane = 1.0;
  float c3dWinHash(vec3 p) {
    p = fract(p * vec3(0.1031, 0.1030, 0.0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  // The paint of a room: whites and creams mostly, now and then a colour.
  vec3 c3dWinWall(float h) {
    if (h < 0.3) return vec3(0.82, 0.8, 0.74);
    if (h < 0.5) return vec3(0.8, 0.72, 0.58);
    if (h < 0.62) return vec3(0.62, 0.7, 0.66);
    if (h < 0.74) return vec3(0.6, 0.67, 0.76);
    if (h < 0.86) return vec3(0.76, 0.58, 0.46);
    if (h < 0.94) return vec3(0.7, 0.66, 0.5);
    return vec3(0.52, 0.3, 0.26);
  }
  // Cloth at a window: white and cream mostly.
  vec3 c3dWinCloth(float h) {
    if (h < 0.34) return vec3(0.88, 0.86, 0.8);
    if (h < 0.54) return vec3(0.8, 0.72, 0.58);
    if (h < 0.66) return vec3(0.62, 0.42, 0.36);
    if (h < 0.78) return vec3(0.42, 0.52, 0.46);
    if (h < 0.9) return vec3(0.34, 0.4, 0.56);
    return vec3(0.7, 0.56, 0.3);
  }
  // A show window: glass wider than a room's window and not a slit, as a shop has. It is lit for the street and
  // not for a household: four in five of an evening, and half of those all night; whiter and stronger than a room.
  // Whether it is goes by where it stands alone, so it is the same window lit at every distance.
  float c3dWinShow(vec2 halfSize) { return step(${SHOW_WIDE.toFixed(2)}, halfSize.x) * step(${SHOW_HIGH.toFixed(2)}, halfSize.y); }
  float c3dWinShowLit(vec3 key) {
    return step(c3dWinHash(key + 733.0), ${SHOW_LIT.toFixed(2)} * (0.5 + 0.5 * c3dWindowNight.y)) * step(0.15 + 0.2 * c3dWinHash(key + 757.0), c3dWindowNight.x);
  }
  vec3 c3dWinShowLamp(vec3 key) { return c3dWinHash(key + 769.0) < 0.55 ? vec3(1.0, 0.82, 0.6) : vec3(${WHITE_LAMP.map(part => part.toFixed(2)).join(', ')}); }
  // What is behind the glass, where the glass says (its \`finishes\`, from ${GLASS_ROOMS} up): 0 a household's room, and
  // then a shop by its trade: 1 a cafe, 2 a grocery, 3 a restaurant, 4 a laundromat, 5 a bookstore, 6 a bar, 7 one that is shut.
  float c3dWinTradeOf() { return max(floor(c3dWinTrade - ${(GLASS_ROOMS - 0.5).toFixed(1)}), 0.0); }
  // A trade's lamps, and how strong they are: a cafe's warm bulbs, a grocery's and a laundromat's tubes, a restaurant
  // low and amber, a bookstore's shaded lamps, a bar that is mostly dark and red, and behind a shutter next to nothing.
  vec4 c3dWinTradeLamp(float t) {
    if (t < 1.5) return vec4(1.0, 0.74, 0.44, 0.95);
    if (t < 2.5) return vec4(0.82, 0.93, 0.8, 0.8);
    if (t < 3.5) return vec4(1.0, 0.6, 0.3, 0.75);
    if (t < 4.5) return vec4(0.72, 0.86, 1.0, 0.6);
    if (t < 5.5) return vec4(1.0, 0.8, 0.55, 0.55);
    if (t < 6.5) return vec4(1.0, 0.3, 0.22, 0.32);
    return vec4(0.6, 0.7, 0.9, 0.05);
  }
  // Whether it is open: each trade keeps its hours, a cafe and a bookstore shut before a restaurant, and a grocery, a
  // laundromat and a bar are open into the small hours. Shut, one lamp is left on at the back.
  float c3dWinTradeOpen(float t) {
    float until = t < 1.5 ? 0.9 : t < 2.5 ? 0.25 : t < 3.5 ? 0.7 : t < 4.5 ? 0.2 : t < 5.5 ? 0.9 : t < 6.5 ? 0.2 : 2.0;
    return mix(0.07, 1.0, step(until, c3dWindowNight.y)) * step(0.2, c3dWindowNight.x);
  }
  // Shelves from wall to wall with what is kept on them: a grocery's packets, wide and bright, or the spines of books.
  vec3 c3dWinShelves(vec2 at, float grocery, vec3 back) {
    float pitch = mix(0.33, 0.42, grocery), item = mix(0.045, 0.16, grocery);
    float row = floor(at.y / pitch), column = floor(at.x / item), r = fract(sin(column * 91.7 + row * 37.3) * 43758.5453);
    vec3 kept = mix(0.25 + 0.2 * cos(6.2832 * (r * 0.6 + vec3(0.05, 0.2, 0.45))), 0.4 + 0.2 * cos(6.2832 * (r + vec3(0.0, 0.3, 0.6))), grocery);
    kept *= 0.7 + 0.3 * step(0.1, fract(at.x / item));
    float fill = step(fract(at.y / pitch), 0.1 + 0.9 * (0.62 + 0.3 * r)), board = step(fract(at.y / pitch), 0.1);
    return mix(back, mix(mix(back * 0.35, kept, fill), vec3(0.32, 0.24, 0.16), board), step(0.12, at.y) * step(at.y, 2.1));
  }
  // A lamp: mostly the warm light of a bulb, some whiter, a few the cold white of a tube, and here and there a screen.
  vec3 c3dWinLamp(float h) {
    if (h < 0.5) return vec3(1.0, 0.56, 0.22);
    if (h < 0.78) return vec3(1.0, 0.7, 0.38);
    if (h < 0.9) return vec3(${WHITE_LAMP.map(part => part.toFixed(2)).join(', ')});
    return vec3(0.42, 0.58, 1.0);
  }`;

const flat = /* glsl */`
  {
    // A flat pane: dark by day, and after dark the colour of the lamp behind it, a little brighter toward its top.
    vec3 key = floor(c3dWinMid * 3.0 + 0.5);
    float h1 = c3dWinHash(key), h2 = c3dWinHash(key + 17.0), h3 = c3dWinHash(key + 41.0), h4 = c3dWinHash(key + 73.0);
    float lit = step(h1, c3dWindowLights * c3dWindowNight.y) * step(h2 * 0.8 + 0.1, c3dWindowNight.x) * step(0.001, c3dWinHalf.x);
    float rise = clamp((c3dWinAt.y - c3dWinMid.y) / max(c3dWinHalf.y, 0.05), -1.0, 1.0);
    float show = c3dWinShow(c3dWinHalf);
    lit = mix(lit, c3dWinShowLit(key), show);
    // The lamp of its room stands to one side of the window and over or under its middle: the pane is brighter
    // toward it, as the cloth of a window whose room is drawn is, and is not one flat colour.
    vec3 c3dN = normalize(c3dWinFace);
    vec3 across = abs(c3dN.y) < 0.7 ? normalize(cross(vec3(0.0, 1.0, 0.0), c3dN)) : vec3(1.0, 0.0, 0.0);
    vec3 from = c3dWinAt - c3dWinMid;
    vec3 lampAt = vec3((h4 - 0.5) * 2.6, mix(c3dWinHalf.y - 0.25, 0.7 - c3dWinHalf.y, step(0.55, h2)), 1.1 + 2.0 * h1);
    vec3 toPane = lampAt - vec3(dot(from, across), from.y, 0.0);
    float paneSpan = dot(toPane, toPane), midSpan = dot(lampAt, lampAt);
    float toward = clamp((lampAt.z * inversesqrt(paneSpan) / max(paneSpan, 0.5) * 1.15 + 0.17) / (lampAt.z * inversesqrt(midSpan) / max(midSpan, 0.5) * 1.15 + 0.17), ${(1 / WINDOW_TOWARD).toFixed(3)}, ${WINDOW_TOWARD.toFixed(3)});
    c3dWinGlow = lit * mix(c3dWinLamp(h3) * c3dWinWall(h4) * (0.55 + 0.45 * h4) * ${(1.6 * ROOM_DRAWN).toFixed(2)} * toward, c3dWinShowLamp(key) * 0.8 * (1.6 + 0.35 * rise), show);
    // A shop of a trade is lit as that trade is, every pane of it alike.
    float trade = c3dWinTradeOf();
    if (trade > 0.5) {
      vec4 shop = c3dWinTradeLamp(trade);
      lit = c3dWinTradeOpen(trade);
      c3dWinGlow = lit * shop.rgb * shop.a * 0.8 * (1.6 + 0.35 * rise);
    }
    diffuseColor.rgb *= 1.0 - 0.8 * lit;
  }`;

const lattice = /* glsl */`
  {
    // A far wall: rows and columns of windows on a wall of its own colour, each window dark or lit.
    vec3 c3dN = normalize(c3dWinFace);
    vec3 across = abs(c3dN.y) < 0.7 ? normalize(cross(vec3(0.0, 1.0, 0.0), c3dN)) : vec3(1.0, 0.0, 0.0), up = cross(c3dN, across);
    vec3 from = c3dWinAt - c3dWinMid;
    vec2 at = vec2(dot(from, across), dot(from, up)) + c3dWinHalf;
    // As many windows as fit, spread evenly from corner to corner and floor to roof.
    vec2 size = 2.0 * c3dWinHalf / max(floor(2.0 * c3dWinHalf / c3dWindowGrid + 0.5), 1.0);
    vec2 cell = floor(at / size), edge = abs(fract(at / size) - vec2(0.5, 0.55));
    float pixel = max(length(dFdx(c3dWinAt)), length(dFdy(c3dWinAt)));
    vec2 soft = clamp(vec2(pixel) / size, 0.001, 0.5);
    c3dWinPane = (1.0 - smoothstep(0.23 - soft.x, 0.23 + soft.x, edge.x)) * (1.0 - smoothstep(0.29 - soft.y, 0.29 + soft.y, edge.y)) * step(0.001, c3dWinHalf.x);
    vec3 key = floor(c3dWinMid * 3.0 + 0.5) + vec3(cell.x, cell.y, cell.x * 7.0 + cell.y * 13.0);
    float h1 = c3dWinHash(key), h2 = c3dWinHash(key + 17.0), h3 = c3dWinHash(key + 41.0), h4 = c3dWinHash(key + 73.0);
    float lit = step(h1, c3dWindowLights * c3dWindowNight.y) * step(h2 * 0.8 + 0.1, c3dWindowNight.x);
    vec3 glow = c3dWinLamp(h3) * c3dWinWall(h4) * (0.55 + 0.45 * h4) * 1.6;
    // Windows smaller than a pixel are the light of all of them together: nothing twinkles.
    float all = smoothstep(0.25, 0.5, max(soft.x, soft.y));
    float share = c3dWindowLights * c3dWindowNight.y * smoothstep(0.1, 0.9, c3dWindowNight.x);
    c3dWinGlow = mix(lit * glow, share * vec3(0.72, 0.45, 0.22), all) * c3dWinPane;
    // By day a pane is dark with a little of the sky in it, and one in four has its curtains drawn.
    float drawn = step(0.75, h2) * (1.0 - all) + 0.25 * all;
    vec3 pane = mix(vec3(0.03, 0.04, 0.05), vec3(0.5, 0.47, 0.42) * (0.7 + 0.3 * h4), drawn * 0.7);
    c3dWinGlow += c3dWindowSky * (0.05 + 0.05 * h3) * (1.0 - drawn * 0.7) * c3dWinPane;
    diffuseColor.rgb = mix(diffuseColor.rgb, pane, c3dWinPane);
  }`;

const room = /* glsl */`
  {
    vec3 c3dN = normalize(c3dWinFace);
    vec3 c3dEye = isOrthographic ? vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) : normalize(cameraPosition - c3dWinAt);
    if (dot(c3dN, c3dEye) < 0.0) c3dN = -c3dN;
    vec3 key = floor(c3dWinMid * 3.0 + 0.5);
    float h1 = c3dWinHash(key), h2 = c3dWinHash(key + 17.0), h3 = c3dWinHash(key + 41.0), h4 = c3dWinHash(key + 73.0), h5 = c3dWinHash(key + 101.0), h6 = c3dWinHash(key + 139.0);
    // Whose room it is. The faces of a bay look three ways out of one room, so which way a window faces is no part
    // of it: only where it stands, a stride and a quarter in from its glass, where the lines in from a bay's faces meet. Whether the room is lit, the colour of its lamp, how
    // strong it is and the colour of its walls are the room's, and every window of it shows the same.
    vec3 roomKey = floor((c3dWinMid - c3dN * 1.25) / vec3(3.4, 3.0, 3.4));
    float r1 = c3dWinHash(roomKey + 733.0), r2 = c3dWinHash(roomKey + 23.0), r3 = c3dWinHash(roomKey + 41.0), r4 = c3dWinHash(roomKey + 73.0), r5 = c3dWinHash(roomKey + 101.0);
    // Whose household it is: the rooms of a couple of strides of street, at every height, go together. One in six
    // is out or asleep and wholly dark, a quarter have a room or two lit, and a few have every light on: a street
    // after dark is dark houses and bright ones, and not every house lit the same.
    float home = c3dWinHash(vec3(floor(roomKey.x * 0.5), 911.0, floor(roomKey.z * 0.5)));
    float keeps = home < 0.16 ? 0.0 : home < 0.4 ? 0.6 : home < 0.85 ? 1.2 : 1.8;
    float lit = step(r1, c3dWindowLights * c3dWindowNight.y * keeps) * step(r2 * 0.8 + 0.1, c3dWindowNight.x) * step(0.16, home);
    vec3 lamp = c3dWinLamp(r3);
    // A screen is dimmer than a lamp, and never still.
    float screen = step(0.9, r3);
    // A lit room is brighter than a street under its lamps, but not so bright that its colour is lost (\`ROOM_DRAWN\`).
    // (One lit room in five has only a small lamp on: a bedroom, a hall.)
    float dim = mix(1.0, 0.4, step(c3dWinHash(roomKey + 173.0), 0.2));
    float power = mix((0.65 + 0.45 * r4) * dim, 0.4 + 0.14 * sin(c3dWindowNight.z * 7.0 + r1 * 40.0) * sin(c3dWindowNight.z * 2.3 + r2 * 9.0), screen);
    // (A shop's show window is lit for the street, whoever is at home over it.)
    float show = c3dWinShow(c3dWinHalf);
    lit = mix(lit, c3dWinShowLit(key), show);
    lamp = mix(lamp, c3dWinShowLamp(key), show);
    power = mix(power * ${ROOM_DRAWN.toFixed(2)}, 1.0 + 0.3 * r4, show);
    vec3 wall = c3dWinWall(r5);
    // A shop of a trade: every pane of it looks into the one shop, lit and furnished as that trade is.
    float trade = c3dWinTradeOf();
    if (trade > 0.5) {
      vec4 shop = c3dWinTradeLamp(trade);
      show = 1.0;
      screen = 0.0;
      lit = c3dWinTradeOpen(trade);
      lamp = shop.rgb;
      power = shop.a;
      wall = trade < 2.5 ? (trade < 1.5 ? vec3(0.78, 0.7, 0.58) : vec3(0.84, 0.86, 0.82)) : trade < 4.5 ? (trade < 3.5 ? vec3(0.7, 0.5, 0.36) : vec3(0.8, 0.84, 0.86)) : trade < 5.5 ? vec3(0.62, 0.56, 0.46) : vec3(0.2, 0.12, 0.1);
    }
    float pixel = max(length(dFdx(c3dWinAt)), length(dFdy(c3dWinAt)));
    // How much of the room can be made out: none of it once the window is a few pixels across.
    float seen = 1.0 - smoothstep(0.1, 0.4, pixel / max(min(c3dWinHalf.x, c3dWinHalf.y), 0.05));
    // What a room comes to, taken all together.
    float opening = 4.0 * c3dWinHalf.x * c3dWinHalf.y;
    vec3 mean = wall * (lit * lamp * power * 0.4 + c3dWindowSky * opening * 0.008);
    float through = 0.9;
    vec3 inside = mean;
    float cover = 0.0, sheer = 0.0, pleat = 1.0, toward = 1.0;
    float hangs = 0.0;
    vec2 rod2 = vec2(-1.0, 0.0);
    // What hangs at a window goes by its room: two windows of one room have the same, as a rule, and a small
    // window, a bathroom's or a pantry's, has a blind or nets and not curtains.
    // (The faces of a bay look three ways out of one room, so which way a window faces is no part of it: only
    // whether it faces more to the front or the back, the left or the right, of where it stands.)
    float hc = mix(c3dWinHash(roomKey + 139.0), h6, step(0.7, h5));
    hc = mix(hc, 0.6 + 0.39 * h6, step(c3dWinHalf.x, 0.3) * step(0.05, c3dWinHalf.x));
    vec3 cloth = c3dWinCloth(hc);
    if (abs(c3dN.y) < 0.7 && c3dWinHalf.x > 0.0) {
      // The window's own frame: across it, up it, and into the room.
      vec3 across = normalize(cross(vec3(0.0, 1.0, 0.0), c3dN)), up = cross(c3dN, across);
      vec3 from = c3dWinAt - c3dWinMid;
      vec3 o = vec3(dot(from, across), dot(from, up), 0.0);
      vec3 d = vec3(-dot(c3dEye, across), -dot(c3dEye, up), max(dot(c3dEye, c3dN), 0.03));
      // Glass passes less the more it is seen aslant.
      through = (1.0 - (0.04 + 0.96 * pow(1.0 - d.z, 5.0))) * 0.92;
      // The room: wider than its window, which is not in the middle of its wall; a sill's height of wall under the
      // window, unless the glass comes down to the floor as a door's or a shop's does.
      float tall = step(1.05, c3dWinHalf.y);
      float low = -c3dWinHalf.y - mix(0.5 + 0.4 * h4, 0.06, tall), high = max(c3dWinHalf.y + 0.25, low + 2.5 + 0.5 * h2);
      float wide = max(c3dWinHalf.x * 2.0 + 1.4, 3.0 + 2.4 * h3), slide = (h4 - 0.5) * (wide - c3dWinHalf.x * 2.0 - 0.5);
      float left = slide - wide * 0.5, right = slide + wide * 0.5, deep = 3.0 + 2.6 * h2;
      // A shop is the whole ground floor: deep, and its side walls far off, whichever of its panes is looked through.
      float street = o.x + dot(c3dWinMid, across);
      if (trade > 0.5) { low = -c3dWinHalf.y - 0.55; high = low + 3.3; wide = 16.0; left = -8.0; right = 8.0; deep = 5.5; }
      float tx = ((d.x > 0.0 ? right : left) - o.x) / (abs(d.x) > 1e-4 ? d.x : 1e-4);
      float ty = ((d.y > 0.0 ? high : low) - o.y) / (abs(d.y) > 1e-4 ? d.y : 1e-4);
      float tz = deep / d.z, far = min(tz, min(tx, ty));
      vec3 q = o + d * far, facing, tone;
      float skirt = 1.0 - step(low + 0.11, q.y);
      if (far == tz) {
        // The far wall: a door, a picture, a cupboard.
        facing = vec3(0.0, 0.0, -1.0);
        tone = wall;
        float doorAt = left + wide * (0.18 + 0.64 * h6);
        float door = step(abs(q.x - doorAt), 0.41) * step(q.y, low + 2.03);
        float panel = step(abs(q.x - doorAt), 0.33) * step(low + 0.2, q.y) * step(q.y, low + 1.93) * step(0.06, abs(q.y - low - 1.0));
        vec2 hung = vec2(left + wide * fract(h6 + 0.42 + 0.2 * h1), low + 1.3 + 0.6 * h5), size = vec2(0.2 + 0.3 * h1, 0.18 + 0.3 * h2);
        vec2 off = abs(q.xy - hung);
        // Two rooms in five have no picture on this wall; one that has it has a pale mount round it inside the frame.
        float has = step(0.4, fract(h3 * 5.3 + h6));
        float frame = has * step(off.x, size.x + 0.03) * step(off.y, size.y + 0.03), mount = has * step(off.x, size.x) * step(off.y, size.y);
        float canvas = has * step(off.x, size.x * 0.72) * step(off.y, size.y * 0.72);
        float chestAt = left + wide * fract(h6 + 0.74), chest = step(abs(q.x - chestAt), 0.5 + 0.3 * h2) * step(q.y, low + 0.75 + 0.5 * h1);
        tone = mix(tone, vec3(0.9), skirt);
        tone = mix(tone, mix(vec3(0.34, 0.24, 0.16), vec3(0.2, 0.2, 0.22), step(0.5, h2)), chest * (1.0 - door));
        tone = mix(tone, vec3(0.16, 0.12, 0.1), frame * (1.0 - door));
        // A picture: two quiet colours, the lower the darker, as land under a sky is.
        vec3 paint = (0.4 + 0.07 * cos(6.2832 * (h1 * 3.0 + vec3(0.0, 0.33, 0.67)))) * mix(0.7, 1.08, step(hung.y - size.y * (0.36 - 0.72 * h2), q.y));
        tone = mix(tone, vec3(0.8, 0.78, 0.72), mount * (1.0 - door));
        tone = mix(tone, paint, canvas * (1.0 - door));
        tone = mix(tone, mix(vec3(0.86), vec3(0.42, 0.28, 0.18), step(0.55, h5)) * (0.86 + 0.14 * panel), door);
      } else if (far == tx) {
        facing = vec3(-sign(d.x), 0.0, 0.0);
        tone = mix(wall * 0.97, vec3(0.9), skirt);
        // Shelves on one of the side walls, with what is kept on them.
        float shelves = step(0.55, fract(h1 * 7.0 + step(0.0, d.x) * 0.5)) * step(abs(q.z - deep * 0.6), 0.7) * step(low + 0.3, q.y) * step(q.y, low + 1.95);
        float board = step(fract((q.y - low) / 0.36), 0.12);
        vec3 kept = 0.3 + 0.1 * cos(6.2832 * (floor(q.z / 0.07) * 0.37 + floor((q.y - low) / 0.36) * 0.21 + vec3(0.0, 0.3, 0.6))) + 0.12 * fract(sin(floor(q.z / 0.07) * 91.7 + h1 * 40.0) * 43758.5453);
        tone = mix(tone, mix(kept, vec3(0.3, 0.22, 0.15), board), shelves);
      } else if (d.y > 0.0) {
        facing = vec3(0.0, -1.0, 0.0);
        tone = vec3(0.86, 0.85, 0.82);
      } else {
        // The floor: boards running away from the window, or a carpet.
        facing = vec3(0.0, 1.0, 0.0);
        float board = floor(q.x / 0.13);
        vec3 wood = mix(vec3(0.42, 0.28, 0.16), vec3(0.56, 0.4, 0.25), fract(sin(board * 12.9898 + h1 * 78.0) * 43758.5453)) * (0.92 + 0.08 * step(0.06, fract(q.x / 0.13)));
        float rug = step(abs(q.x - (left + right) * 0.5), wide * 0.3) * step(abs(q.z - deep * 0.55), deep * 0.28);
        tone = mix(wood, mix(vec3(0.5, 0.46, 0.4), cloth * 0.8, rug), step(0.5, h5) * max(rug, step(0.8, h5)));
      }
      if (trade > 0.5) {
        // What is in the shop, laid out along the street so that one pane takes up where the last left off.
        float rise = q.y - low, run = street + d.x * far;
        if (far == tz) {
          tone = wall;
          if (trade < 1.5) {
            // A cafe: its counter with the machine on it, and the board of what it sells over them.
            vec2 board = vec2(fract(run / 3.2) - 0.5, rise - 2.0) * vec2(3.2, 1.0);
            float chalk = step(fract(rise / 0.11), 0.4) * step(fract(run / 0.62), 0.8);
            tone = mix(tone, mix(vec3(0.05), vec3(0.75, 0.72, 0.62), chalk * 0.6), step(abs(board.x), 1.1) * step(abs(board.y), 0.36));
            tone = mix(tone, vec3(0.55, 0.56, 0.58), step(abs(fract(run / 3.2 + 0.32) - 0.5) * 3.2, 0.3) * step(1.05, rise) * step(rise, 1.5));
            tone = mix(tone, vec3(0.22, 0.14, 0.09) * (0.8 + 0.2 * step(0.97, rise)), step(rise, 1.05));
          } else if (trade < 2.5) tone = c3dWinShelves(vec2(run, rise), 1.0, wall);
          else if (trade < 3.5) {
            // A restaurant: dark panelling to the height of a chair, and pictures over it.
            vec2 hung = vec2(fract(run / 1.3) - 0.5, rise - 1.65) * vec2(1.3, 1.0);
            tone = mix(tone, vec3(0.12, 0.1, 0.08), step(abs(hung.x), 0.3) * step(abs(hung.y), 0.26));
            tone = mix(tone, 0.45 + 0.2 * cos(6.2832 * (floor(run / 1.3) * 0.37 + vec3(0.0, 0.33, 0.67))), step(abs(hung.x), 0.24) * step(abs(hung.y), 0.2));
            tone = mix(tone, vec3(0.2, 0.1, 0.07), step(rise, 1.0));
          } else if (trade < 4.5) {
            // A laundromat: machines in two rows along the wall, each with its round door.
            vec2 cell = (vec2(fract(run / 0.72), fract(rise / 0.95)) - 0.5) * vec2(0.72, 0.95);
            float ring = length(cell - vec2(0.0, -0.05));
            vec3 machine = mix(vec3(0.86, 0.88, 0.9), vec3(0.5, 0.52, 0.56), max(step(0.34, abs(cell.x)), step(0.455, abs(cell.y))));
            machine = mix(machine, vec3(0.6, 0.62, 0.66), step(ring, 0.26));
            machine = mix(machine, vec3(0.05, 0.07, 0.1), step(ring, 0.21));
            tone = mix(tone, machine, step(rise, 1.9));
          } else if (trade < 5.5) tone = c3dWinShelves(vec2(run, rise), 0.0, wall);
          else if (trade < 6.5) {
            // A bar: bottles on shelves behind it with a light under them, and the bar itself.
            float glass = fract(sin(floor(run / 0.09) * 91.7 + floor(rise / 0.36) * 37.3) * 43758.5453);
            float stands = step(0.12, fract(rise / 0.36)) * step(fract(rise / 0.36), 0.5 + 0.4 * glass) * step(0.25, fract(run / 0.09));
            tone = mix(tone, (0.35 + 0.35 * cos(6.2832 * (glass + vec3(0.0, 0.25, 0.55)))) * 2.4, stands * step(1.1, rise) * step(rise, 2.2));
            tone = mix(tone, vec3(0.16, 0.09, 0.06), step(rise, 1.1));
          }
        } else if (far == tx) {
          tone = trade > 1.5 && trade < 2.5 ? c3dWinShelves(vec2(q.z, rise), 1.0, wall) : trade > 4.5 && trade < 5.5 ? c3dWinShelves(vec2(q.z, rise), 0.0, wall) : wall;
        } else if (d.y > 0.0) {
          // Tubes run back from the window over a grocery and a laundromat.
          float tubes = (step(1.5, trade) * step(trade, 2.5) + step(3.5, trade) * step(trade, 4.5)) * step(abs(fract(run / 1.8) - 0.5) * 1.8, 0.09) * step(0.6, q.z) * step(q.z, deep - 0.6);
          tone = mix(vec3(0.8, 0.8, 0.77), vec3(6.0), tubes);
        } else {
          // The floor: tables where people eat and drink, tiles where they shop and wash.
          vec2 table = (vec2(fract(run / 1.7), fract(q.z / 1.6)) - 0.5) * vec2(1.7, 1.6);
          float eats = step(trade, 1.5) + step(2.5, trade) * step(trade, 3.5) + step(5.5, trade) * step(trade, 6.5);
          float tiles = mod(floor(run / 0.3) + floor(q.z / 0.3), 2.0);
          tone = mix(mix(vec3(0.74, 0.74, 0.7), vec3(0.56, 0.58, 0.57), tiles), mix(vec3(0.3, 0.21, 0.14), vec3(0.12, 0.08, 0.07), step(5.5, trade)), max(eats, step(4.5, trade) * step(trade, 5.5)));
          tone = mix(tone, trade < 1.5 ? vec3(0.42, 0.3, 0.2) : trade < 3.5 ? vec3(0.86, 0.83, 0.77) : vec3(0.2, 0.12, 0.09), eats * step(length(table), 0.4) * step(0.8, q.z) * step(q.z, deep - 1.3));
        }
      }
      // The lamp: hung from the ceiling, or standing by a wall.
      float standing = step(0.55, h5) * (1.0 - step(0.5, trade));
      vec3 lampAt = vec3(left + wide * mix(0.35 + 0.3 * h6, 0.12 + 0.76 * step(0.5, h6), standing), mix(high - 0.5, low + 1.4, standing), deep * (0.38 + 0.3 * h1));
      vec2 screenAt = vec2(left + wide * (0.3 + 0.4 * h4), low + 1.05);
      // A room with a screen on is lit by the screen, from low on its far wall.
      lampAt = mix(lampAt, vec3(screenAt, deep - 1.1), screen);
      // A shop's lamps hang in a row down its middle, one to each pane.
      if (trade > 0.5) lampAt = vec3(0.0, high - 0.55, deep * 0.42);
      // What the lamp sends to a place on the window, against what it sends to the middle of it: the cloth at a
      // window, and a room too far off to make out, are brighter toward the lamp and are not one flat colour.
      vec3 toPane = lampAt - vec3(o.xy, 0.0);
      float paneSpan = dot(toPane, toPane), midSpan = dot(lampAt, lampAt);
      toward = clamp((lampAt.z * inversesqrt(paneSpan) / max(paneSpan, 0.5) * 1.15 + 0.17) / (lampAt.z * inversesqrt(midSpan) / max(midSpan, 0.5) * 1.15 + 0.17), ${(1 / WINDOW_TOWARD).toFixed(3)}, ${WINDOW_TOWARD.toFixed(3)});
      vec3 toLamp = lampAt - q;
      float span = dot(toLamp, toLamp);
      // Its light falls off with the square of the distance and with the angle it strikes at; the rest of the room's
      // light has come off the other walls and is everywhere alike.
      float direct = max(dot(facing, toLamp) * inversesqrt(span), 0.0) / max(span, 0.5);
      float shone = lit * power * (direct * mix(1.15, 0.4, screen) + 0.17);
      // By day the window is the lamp: a patch of sky of its own size.
      float reach = dot(q, q);
      // What a patch of sky that size sends to a place: by the angle it leaves at, the angle it arrives at and the
      // square of the distance, over pi; and a little that has come off the other walls.
      float day = opening * (max(dot(facing, -q) * inversesqrt(max(reach, 1e-4)), 0.0) * q.z * inversesqrt(max(reach, 1e-4)) / (reach + opening) * 0.5 + 0.011);
      inside = tone * (lamp * shone + c3dWindowSky * day);
      // The lamp itself, where it is in sight: a shade, brightest in its middle.
      float along = dot(lampAt - o, d);
      float miss = length(lampAt - o - d * along);
      if (along > 0.0 && along < far) inside = mix(inside, lamp * power * mix(2.0, 1.0, screen) * (1.0 - 0.5 * miss / 0.155), lit * (1.0 - smoothstep(0.13, 0.155, miss)) * (1.0 - screen));
      // A screen is a bright rectangle low on a wall.
      if (far == tz) {
        // A dark frame on a low cabinet, and in it a picture: some of it bright, more of it not, and none of it
        // brighter than the wall beside a lamp.
        vec2 off = abs(q.xy - screenAt);
        float set = lit * screen * step(off.x, 0.52) * step(off.y, 0.31), shown = lit * screen * step(off.x, 0.49) * step(off.y, 0.28);
        float stand = lit * screen * step(abs(q.x - screenAt.x), 0.7) * step(q.y, screenAt.y - 0.38) * step(low + 0.11, q.y);
        // Its picture is soft shapes in quiet colours that drift and change.
        vec2 on = (q.xy - screenAt) / vec2(0.49, 0.28);
        float drift = c3dWindowNight.z * 0.35 + h1 * 30.0;
        float content = 0.36 + 0.2 * sin(on.x * 2.3 + drift) * sin(on.y * 1.9 - drift * 0.7) + 0.14 * sin(on.x * 4.1 - on.y * 3.2 + drift * 1.3);
        vec3 hue = 0.8 + 0.2 * cos(6.2832 * (on.x * 0.21 + on.y * 0.13 + drift * 0.05 + vec3(0.0, 0.33, 0.67)));
        inside = mix(inside, inside * 0.35, stand);
        inside = mix(inside, vec3(0.012), set);
        inside = mix(inside, lamp * hue * power * content * 2.6, shown);
      }
      inside = mix(mean + wall * lit * lamp * power * 0.4 * (toward - 1.0), inside, seen);
      // Cloth, a hand's width behind the glass.
      vec2 c = (o.xy + d.xy / d.z * 0.09) / max(c3dWinHalf, vec2(0.05));
      float hung = hc * 0.999 + lit * 0.12 * step(hc, 0.24);
      // (Nothing hangs in a show window: it is there to be looked into.)
      hung *= 1.0 - show;
      // Folds: no two the same width, and none of them quite straight.
      float run = c.x * c3dWinHalf.x * (30.0 + 20.0 * h2);
      float folds = 0.82 + 0.13 * cos(run + sin(c.y * c3dWinHalf.y * 1.4 + h1 * 6.0) * 1.3 + 1.7 * sin(run * 0.37 + h2 * 5.0)) + 0.05 * cos(run * 2.3 + h1 * 9.0);
      // Under the rod the cloth is gathered: twice the folds, and closer.
      folds *= mix(1.0, 0.86 + 0.14 * cos(run * 2.0 + h2 * 4.0), smoothstep(0.66, 0.86, c.y));
      // The edge of a curtain wavers as its folds do.
      float waver = 0.007 * sin(c.y * c3dWinHalf.y * 5.0 + h1 * 7.0) + 0.004 * sin(c.y * c3dWinHalf.y * 13.0 + h2 * 9.0);
      float fine = 1.0 - smoothstep(0.012, 0.05, pixel);
      hangs = step(0.15, hung) * step(hung, 0.58);
      rod2 = vec2(c.y - 0.9, 0.018 / max(c3dWinHalf.y, 0.05));
      if (hung < 0.15) {
        // Nothing at the window: the few rooms that are left so.
      } else if (hung < 0.21) {
        // Curtains drawn back to each side and gathered at a tie: the few rooms that are dressed so.
        // Widest at the tie, a third of the way up; closing a little toward the rail, and hanging straight below.
        float above = max(c.y + 0.3, 0.0);
        float gap = clamp(0.46 + 0.3 * h1 - 0.17 * above * above - 0.05 * min(c.y + 0.3, 0.0), 0.3, 0.92);
        gap += waver;
        cover = smoothstep(gap - 0.008, gap + 0.008, abs(c.x));
        pleat = mix(1.0, folds, fine) * mix(0.72, 1.0, smoothstep(gap, gap + 0.09, abs(c.x)));
      } else if (hung < 0.44) {
        // Curtains pushed to each side and left to hang: straight edges, one side often further over than the other.
        float gap = 0.42 + 0.4 * h1, lean = (h2 - 0.5) * 0.5;
        gap += waver;
        cover = smoothstep(gap - 0.008, gap + 0.008, abs(c.x - lean * (1.0 - gap)));
        pleat = mix(1.0, folds, fine) * mix(0.72, 1.0, smoothstep(gap, gap + 0.09, abs(c.x - lean * (1.0 - gap))));
      } else if (hung < 0.58) {
        // Curtains drawn.
        cover = 1.0;
        pleat = mix(1.0, folds, fine) * (1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.04, abs(c.x - (h1 - 0.5) * 0.2))) * fine);
      } else if (hung < 0.84) {
        // A blind, pulled part of the way down: one sheet, or slats.
        float down = 1.0 - 2.0 * (0.25 + 0.7 * h1);
        cover = step(down, c.y);
        cloth = mix(vec3(0.88, 0.86, 0.8), cloth, 0.3);
        float slat = fract(c.y * c3dWinHalf.y / 0.05);
        pleat = mix(1.0, mix(1.0, 0.55 + 0.45 * smoothstep(0.0, 0.5, slat), fine), step(0.5, h2));
      } else {
        // Net: white, and half seen through.
        cover = 1.0;
        sheer = 1.0;
        cloth = vec3(0.9, 0.9, 0.88);
        pleat = mix(1.0, 0.86 + 0.14 * folds, fine);
      }
    }
    // Curtains hang from a rod across the head of the window, and the room shows over it.
    if (hangs > 0.5) {
      cover *= step(rod2.x, 0.0);
      float rod = step(abs(rod2.x), rod2.y) * (1.0 - smoothstep(0.03, 0.08, pixel));
      cloth = mix(cloth, vec3(0.2, 0.15, 0.1), rod);
      pleat = mix(pleat, 1.0, rod);
      cover = max(cover, rod);
    }
    float hides = cover * mix(1.0, 0.55, sheer);
    // The cloth is lit from outside as anything in the street is; glass itself has no colour of its own.
    diffuseColor.rgb = cloth * pleat * hides * through;
    // The room, where it shows; and after dark its light coming through the cloth.
    float head = 1.0 - 0.45 * smoothstep(0.55, 1.0, (c3dWinAt.y - c3dWinMid.y) / max(c3dWinHalf.y, 0.05));
    vec3 shows = lit * lamp * power * mix(cloth, vec3(1.0), 0.2) * pleat * pleat * head * toward * mix(mix(0.34, ${CURTAIN_PASSES.toFixed(2)}, hangs), 0.8, sheer);
    c3dWinGlow = (inside * (1.0 - hides) + shows * hides) * through;
  }`;

const emissive = /* glsl */`
  totalEmissiveRadiance += c3dWinGlow * c3dWindowShows;`;

export interface WindowGlass {
  /** Whether the room is drawn. Without it the pane is flat: dark by day, lit at night. */
  readonly fine?: boolean;
  /** How many of the windows are lit in the evening, from 0 to 1. */
  readonly lights?: number;
  /**
   * How much of the pane is glass that shows its room: 1 as a rule. A plain pane that stands for a whole window,
   * frame and sashes and all, says less, and gives the light its window gives when it is drawn in full.
   */
  readonly shows?: number;
  /**
   * For a far wall: how far apart its windows are, across and from floor to floor. The mesh is then a sheet over the
   * wall, in the wall's colour, and rows of windows are drawn on it.
   */
  readonly grid?: readonly [number, number];
}

/** How many windows are lit in the evening where a building does not say. */
export const windowLights = 0.62;

/** Makes `material` window glass, in place. Returns what takes it off again; doing it twice is harmless. */
export function windowGlass(material: Material, options: WindowGlass = {}): () => void {
  const far = options.grid !== undefined, fine = options.fine === true && !far, lights = { value: options.lights ?? windowLights }, shows = { value: options.shows ?? 1 };
  const grid = { value: new Vector2(options.grid?.[0] ?? 3, options.grid?.[1] ?? 3) };
  const before = material instanceof MeshStandardMaterial ? { roughness: material.roughness, metalness: material.metalness } : undefined;
  if (fine && material instanceof MeshStandardMaterial) {
    // Glass is smooth and is not a metal: it mirrors a little head on and wholly at a glancing angle.
    material.roughness = Math.min(material.roughness, 0.05);
    material.metalness = 0;
  }
  // A window with a room behind it mirrors the street it looks on, not only the sky (see `glassStreet`).
  const street = fine ? glassStreet(material) : undefined;
  material.userData.constructive3dDetail = far ? 'windows' : fine ? 'window' : 'pane';
  material.userData.constructive3dWindowLights = lights.value;
  const remove = patchMaterialShader(material, 'constructive-3d-window-' + (far ? 'far' : fine ? 'fine' : 'plain'), shader => {
    Object.assign(shader.uniforms, { c3dWindowNight: windowFrame.night, c3dWindowSky: windowFrame.sky, c3dWindowLights: lights, c3dWindowShows: shows, c3dWindowGrid: grid }, fine ? glassStreetUniforms : {});
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + vertex)
      .replace('#include <project_vertex>', '#include <project_vertex>' + project);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\n' + declarations)
      .replace('#include <color_fragment>', '#include <color_fragment>' + (far ? lattice : fine ? room : flat))
      // A far wall is a wall between its windows, and rough as one.
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>' + (far ? '\n  roughnessFactor = mix(max(roughnessFactor, 0.8), 0.1, c3dWinPane);' : ''))
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + emissive);
    // What the glass mirrors of the street: where the picture of it holds something, that, as strongly as glass
    // mirrors at the angle it is seen at; elsewhere the sky, as the material mirrors it already.
    if (fine) shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform samplerCube c3dStreet;\nuniform float c3dStreetOn;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  if (c3dStreetOn > 0.5) {
    vec3 c3dStreetWay = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
    vec4 c3dStreetSeen = textureCube(c3dStreet, c3dStreetWay);
    float c3dStreetShare = 0.04 + 0.96 * pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 5.0);
    reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, c3dStreetSeen.rgb * c3dStreetShare, saturate(c3dStreetSeen.a));
  }`);
    // A lamp of the street is a point to the renderer, with all its light in it, and its glint in a pane would be a
    // blaze many times the size of the lantern. The glass shows no lamp brighter than a lantern's own image in it,
    // whenever a lamp is lit; the sun's glint is as it was.
    shader.fragmentShader = lampGlintCapped(shader.fragmentShader, GLASS_GLINT);
  });
  return () => {
    remove();
    street?.();
    if (fine && before && material instanceof MeshStandardMaterial) Object.assign(material, before);
    delete material.userData.constructive3dDetail;
    delete material.userData.constructive3dWindowLights;
  };
}

/**
 * Makes `material` glass that is seen through, as a car's is, in place: a tint over what is behind it, thin head on
 * and a mirror at a glancing angle, where glass passes least (Fresnel, by Schlick's approximation). Returns what
 * takes it off again.
 */
export function clearGlass(material: Material): () => void {
  const before = { transparent: material.transparent, depthWrite: material.depthWrite, ...(material instanceof MeshStandardMaterial && { roughness: material.roughness, metalness: material.metalness }) };
  material.transparent = true;
  material.depthWrite = false;
  if (material instanceof MeshStandardMaterial) {
    material.roughness = Math.min(material.roughness, 0.04);
    material.metalness = 0;
  }
  material.userData.constructive3dDetail = 'clear';
  // It mirrors the street it stands in, as a window does: trees and house fronts slide over a windscreen.
  const street = glassStreet(material);
  const remove = patchMaterialShader(material, 'constructive-3d-clear-glass', shader => {
    Object.assign(shader.uniforms, glassStreetUniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform samplerCube c3dStreet;\nuniform float c3dStreetOn;')
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      if (c3dStreetOn > 0.5) {
        vec3 c3dStreetWay = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
        vec4 c3dStreetSeen = textureCube(c3dStreet, c3dStreetWay);
        float c3dStreetShare = 0.04 + 0.96 * pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 5.0);
        // (What is drawn is this light times how solid the glass is there: the mirror image is given whole.)
        reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, c3dStreetSeen.rgb * c3dStreetShare / max(diffuseColor.a, 0.2), saturate(c3dStreetSeen.a));
      }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      {
        vec3 c3dClearEye = isOrthographic ? vec3(0.0, 0.0, 1.0) : normalize(vViewPosition);
        float c3dClearAslant = pow(1.0 - abs(dot(normal, c3dClearEye)), 5.0);
        // The tint is a film of colour; the mirror on it is as strong as glass mirrors at that angle.
        diffuseColor.rgb *= 0.35;
        diffuseColor.a = mix(0.5, 0.96, 0.04 + 0.96 * c3dClearAslant);
      }`);
    // A lamp's glint in it is no brighter than the lantern's own image, at dusk as at midnight.
    shader.fragmentShader = lampGlintCapped(shader.fragmentShader, GLASS_GLINT);
  });
  return () => {
    remove();
    street();
    Object.assign(material, before);
    delete material.userData.constructive3dDetail;
  };
}

