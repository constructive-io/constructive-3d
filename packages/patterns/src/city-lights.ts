import { type ContextValue, type ExtensionNodeType, fail, lightsShown } from '@constructive-3d/core';

import { gradientNoise, isReliefGrid, reliefAt, type ReliefGrid } from './relief.js';

/**
 * A town as it is seen at night from outside it: its lights, and nothing else.
 *
 * Across a valley no house is made out, and a town is still read at a glance: where its middle is and how tall,
 * which way its roads go out, where people live and where they work. That is all in how its lights lie.
 *
 * - Houses: warm windows along streets, a few to a house and most houses dark, each street's lamps a dim row.
 *   The streets of one neighbourhood lie one way and those of the next another; there are gaps where nothing is
 *   built; and it thins toward the edge, further out along a road than between two.
 * - The middle: buildings that stand up. Lit floors in rows up each face, a building one colour of light and the
 *   next another, shops lit along their feet, a red lamp on top of the tall ones.
 * - Shops: along the main roads, brighter than houses and at ground level, some of them coloured signs, and
 *   more of them where two roads cross.
 * - Works: a few yards under floodlights on masts, each yard one tight group, and wide dark ground between.
 * - Roads out: an unbroken chain of lamps, thinning past the edge of town and going on into the dark.
 * - Outlying: groups of houses out along the roads with dark land between them and the town, a lane of lamps
 *   joining each to its road, and single houses further out still.
 *
 * `cityLights` gives those lights as places, each with a colour, a strength and, for a window, the way it faces:
 * drawn as far lights they are one thing to draw, and the sky glows over them. Nothing is built. The same numbers
 * give the same town.
 */
export const cityLightsDefaults = {
  seed: 0, size: 4000, centre: 0.5, suburbs: 0.5, works: 0.5, roads: 5, lit: 0.4, most: 20000, x: 0, z: 0, clear: 0, clearX: 0, clearZ: 0, steep: 0.3, fill: 0,
} as const;

type Vec3 = [number, number, number];
export interface CityLight {
  position: Vec3;
  color: Vec3;
  intensity: number;
  normal?: Vec3;
  attributes: { district: District };
}
export type District = 'homes' | 'centre' | 'shops' | 'works' | 'roads' | 'outlying';
/** A building of the middle of town: where it stands, how it is turned, and its size. For a scene that wants its dark shape as well as its lights. */
export interface CityTower { position: Vec3; turn: number; width: number; depth: number; height: number }

// The colours of light a town has, as linear red, green and blue: the orange of sodium, the lamps of rooms from
// candle-warm to daylight, a screen's blue, and the colours of signs.
const SODIUM: Vec3 = [1, 0.55, 0.18], WARM: Vec3 = [1, 0.68, 0.36], SOFT: Vec3 = [1, 0.8, 0.56], WHITE: Vec3 = [1, 0.93, 0.82], COOL: Vec3 = [0.8, 0.89, 1];
const SCREEN: Vec3 = [0.5, 0.66, 1], RED: Vec3 = [1, 0.07, 0.04];
const SIGNS: Vec3[] = [[1, 0.1, 0.06], [0.2, 0.45, 1], [0.15, 1, 0.4], [1, 0.55, 0.05], [1, 0.15, 0.65], [0.3, 0.9, 1]];

/** How far apart things are, in metres: streets, the lamps along them, house lots, and the lamps of a main road. */
const STREET = 80, CROSS = 160, LAMP = 45, LOT = 15, SETBACK = 12, CHAIN = 38;

export function cityLights(options: Partial<Record<keyof typeof cityLightsDefaults, number>> = {}, relief?: ReliefGrid): { lights: CityLight[]; towers: CityTower[] } {
  const { seed, size, centre, suburbs, works, roads, lit, most, x: midX, z: midZ, clear, clearX, clearZ, steep, fill } = { ...cityLightsDefaults, ...options };
  let state = (Math.imul(seed | 0, 2654435761) ^ 0x9e3779b9) >>> 0;
  const random = (): number => { state = (Math.imul(state ^ (state >>> 15), 2246822519) + 0x6d2b79f5) >>> 0; const t = Math.imul(state ^ (state >>> 13), 3266489917); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
  const between = (a: number, b: number): number => a + (b - a) * random();
  const pick = <T>(choices: readonly T[], weights?: readonly number[]): T => {
    if (!weights) return choices[Math.min(choices.length - 1, Math.floor(random() * choices.length))];
    let at = random() * weights.reduce((sum, weight) => sum + weight, 0);
    for (let i = 0; i < choices.length; i++) { at -= weights[i]; if (at < 0) return choices[i]; }
    return choices[choices.length - 1];
  };
  // A strength about a middle one: most near it, a few much stronger, none the same.
  const about = (middle: number, spread = 0.35): number => middle * Math.exp((random() + random() + random() - 1.5) * spread * 1.6);
  const tint = (color: Vec3, by = 0.06): Vec3 => [Math.min(1, color[0] * between(1 - by, 1)), Math.min(1, color[1] * between(1 - by, 1 + by)), Math.min(1, color[2] * between(1 - by, 1 + by))];
  const hash = (i: number, j: number, k: number): number => {
    let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul((seed | 0) + k, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1103515245);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const edgeNoise = gradientNoise(seed + 11), patch = gradientNoise(seed + 12), wander = gradientNoise(seed + 13);
  const radius = size / 2, reach = size, lights: CityLight[] = [], towers: CityTower[] = [];
  const base = random() * Math.PI / 2;
  const round = (value: number): number => Math.round(value * 100) / 100;

  // The ground: how high it is at a place, and whether it is too steep to build on.
  // (Everything here is worked out about the town's own middle; `x` and `z` are where that is on the ground.)
  const ground = (x: number, z: number): number => relief ? reliefAt(relief, x + midX, z + midZ) : 0;
  const tooSteep = (x: number, z: number): boolean => relief !== undefined && steep > 0
    && Math.hypot(ground(x + 15, z) - ground(x - 15, z), ground(x, z + 15) - ground(x, z - 15)) / 30 > steep;
  const cleared = (x: number, z: number): boolean => clear > 0 && Math.hypot(x + midX - clearX, z + midZ - clearZ) < clear;
  const put = (district: District, x: number, height: number, z: number, color: Vec3, intensity: number, normal?: Vec3): void => {
    if (cleared(x, z)) return;
    lights.push({ position: [round(x + midX), round(ground(x, z) + height), round(z + midZ)], color: color.map(part => Math.round(part * 1000) / 1000) as Vec3, intensity: Math.round(intensity * 100) / 100,
      ...(normal && { normal: normal.map(part => Math.round(part * 1000) / 1000) as Vec3 }), attributes: { district } });
  };

  // The main roads: out from the middle, each a little off the straight, and on past the town.
  const ways: { x: number; z: number; out: number }[][] = [];
  for (let k = 0; k < roads; k++) {
    let heading = base + (k + between(-0.28, 0.28)) * Math.PI * 2 / roads, x = 0, z = 0;
    const way: { x: number; z: number; out: number }[] = [];
    for (let i = 0; Math.hypot(x, z) < reach && i < 2000; i++) {
      way.push({ x, z, out: Math.hypot(x, z) });
      const outward = Math.atan2(z, x), off = Math.atan2(Math.sin(outward - heading), Math.cos(outward - heading));
      heading += wander(i * CHAIN / 900, k * 7.31) * 0.16 + (way.length > 4 ? off * 0.03 : 0);
      x += Math.cos(heading) * CHAIN;
      z += Math.sin(heading) * CHAIN;
    }
    ways.push(way);
  }
  // How far a place is from the nearest main road, from a coarse map of it (a hundred metres to a square).
  const cells = Math.max(2, Math.ceil(2 * reach / 100) + 2), near = new Float32Array(cells * cells).fill(1e9);
  for (const way of ways) for (const { x, z } of way) {
    const ci = Math.floor((x + reach) / 100) + 1, cj = Math.floor((z + reach) / 100) + 1;
    for (let dj = -6; dj <= 6; dj++) for (let di = -6; di <= 6; di++) {
      const i = ci + di, j = cj + dj;
      if (i < 0 || j < 0 || i >= cells || j >= cells) continue;
      const far = Math.hypot((i - 0.5) * 100 - reach - x, (j - 0.5) * 100 - reach - z);
      if (far < near[j * cells + i]) near[j * cells + i] = far;
    }
  }
  const toRoad = (x: number, z: number): number => {
    const i = Math.floor((x + reach) / 100) + 1, j = Math.floor((z + reach) / 100) + 1;
    return i < 0 || j < 0 || i >= cells || j >= cells ? 1e9 : near[j * cells + i];
  };

  // How built up a place is, 0 to 1. The edge of town is nearer the middle one way than another, the town goes
  // further out along a road than between two, and it thins toward its edge and is not cut off there.
  const edge = (x: number, z: number): number => { const a = Math.atan2(z, x); return radius * (1 + 0.8 * edgeNoise(Math.cos(a) * 1.7 + 9, Math.sin(a) * 1.7 + 9)); };
  const out = (x: number, z: number): number => Math.hypot(x, z) / edge(x, z) * (1 - 0.3 * Math.exp(-toRoad(x, z) / 220));
  const middle = centre > 0 ? Math.max(90, radius * (0.08 + 0.14 * centre)) : 0;
  // The yards of its works, which no one lives in.
  const estates: { x: number; z: number; across: number }[] = [];
  const built = (x: number, z: number): number => {
    const s = out(x, z);
    if (s > 1.9) return 0;
    for (const estate of estates) if (Math.hypot(x - estate.x, z - estate.z) < estate.across) return 0;
    // (Gaps where nothing is built: a park, a river, a hill. Fewer of them nearer the middle.)
    const open = Math.min(1, Math.max(0, (patch(x / 520, z / 520) + 0.1) / 0.28)), filled = open * open * (3 - 2 * open);
    // (How it thins outward: from its middle on, as a town that grew along its roads does; or, by `fill`, built up
    // evenly out to three quarters of the way to its edge and gone a quarter past it, as a city is that has filled
    // its valley. Then its streets are lit along their whole length, and from the air it is one thing.)
    const outer = Math.min(1, Math.max(0, (1.25 - s) / 0.5)), even = outer * outer * (3 - 2 * outer), thins = Math.exp(-2.3 * s ** 1.7);
    return (thins + (even - thins) * fill) * Math.min(1, 0.2 + 0.8 * filled + Math.max(0, 0.5 - s));
  };

  // Neighbourhoods: each has its streets lying its own way, its own kind of street lamp, and its own evening.
  const PART = 620;
  const neighbourhood = (x: number, z: number): { turn: number; sodium: boolean; home: number; id: number } => {
    const ci = Math.floor(x / PART), cj = Math.floor(z / PART);
    let best = Infinity, bi = 0, bj = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const i = ci + di, j = cj + dj, far = Math.hypot((i + hash(i, j, 1)) * PART - x, (j + hash(i, j, 2)) * PART - z);
      if (far < best) { best = far; bi = i; bj = j; }
    }
    // (Near the middle the streets are all one grid; further out each part was laid out by itself.)
    const old = Math.hypot((bi + 0.5) * PART, (bj + 0.5) * PART) < radius * 0.42;
    return { turn: old ? base : base + (hash(bi, bj, 3) - 0.5) * 1.3, sodium: hash(bi, bj, 4) < 0.7, home: 0.55 + 0.9 * hash(bi, bj, 5), id: bi * 4099 + bj };
  };

  // Its works: yards under floodlights, a little way out and beside a road.
  for (let e = 0, wanted = Math.round(works * (1.5 + radius / 900)); e < wanted; e++) {
    const way = ways.length ? ways[Math.floor(random() * ways.length)] : undefined;
    const station = way?.[Math.min(way.length - 1, Math.floor(between(0.6, 1.1) * radius / CHAIN))];
    const turn = random() * Math.PI * 2, aside = between(260, 480), across = between(240, 420);
    const x = station ? station.x + Math.cos(turn) * aside : Math.cos(turn) * radius * between(0.6, 1.05), z = station ? station.z + Math.sin(turn) * aside : Math.sin(turn) * radius * between(0.6, 1.05);
    if (tooSteep(x, z)) continue;
    estates.push({ x, z, across });
    const yards: [number, number][] = [];
    for (let tries = 0, count = Math.round(between(3, 7)); yards.length < count && tries < 60; tries++) {
      const r = Math.sqrt(random()) * across * 0.85, a = random() * Math.PI * 2, yx = x + Math.cos(a) * r, yz = z + Math.sin(a) * r;
      if (yards.some(yard => Math.hypot(yard[0] - yx, yard[1] - yz) < 150)) continue;
      yards.push([yx, yz]);
      const color = pick([WHITE, COOL, SODIUM], [3, 2, 3]), strong = between(45, 110), wide = between(28, 80);
      for (let i = 0, masts = Math.round(between(4, 13)); i < masts; i++) {
        const mr = Math.sqrt(random()) * wide, ma = random() * Math.PI * 2;
        put('works', yx + Math.cos(ma) * mr, between(12, 28), yz + Math.sin(ma) * mr, tint(color), about(strong, 0.3));
      }
    }
    // A chimney or a tank with red lamps up it.
    if (random() < 0.7 && yards.length) for (let i = 0, [sx, sz] = yards[0], top = between(40, 75); i < 3; i++) put('works', sx + 20, top * (i + 1) / 3, sz + 12, RED, 14);
  }

  // The middle: buildings that stand up, tallest toward the middle of it, each lit floor by floor.
  const high = 26 + 260 * centre * Math.min(1, radius / 2500);
  if (middle > 0) {
    const taken = new Set<string>(), cos = Math.cos(base), sin = Math.sin(base);
    for (let t = 0, wanted = Math.min(150, Math.round(centre * (8 + 90 * (radius / 2500) ** 1.2))), tries = 0; t < wanted && tries < wanted * 12; tries++) {
      const landmark = t < 3, r = middle * (landmark ? between(0, 0.3) : random() ** 0.75), a = random() * Math.PI * 2;
      // (On the lots of a grid of blocks: no two on one lot, and streets between.)
      const u = Math.round(Math.cos(a) * r / 48) * 48, v = Math.round(Math.sin(a) * r / 48) * 48, key = u + ',' + v;
      if (taken.has(key)) continue;
      taken.add(key);
      const x = u * cos - v * sin, z = u * sin + v * cos;
      if (tooSteep(x, z) || cleared(x, z)) continue;
      t++;
      const inward = Math.max(0, 1 - Math.hypot(u, v) / middle);
      const height = Math.max(14, landmark ? high * between(0.8, 1) : 14 + (high - 14) * inward ** 1.3 * (0.2 + 0.8 * random() ** 1.7));
      const width = between(20, 40), depth = between(20, 40), floor = ground(x, z);
      towers.push({ position: [round(x + midX), round(floor), round(z + midZ)], turn: base, width: round(width), depth: round(depth), height: round(height) });
      // Its light: one kind through the building, its floors lit or not a whole floor at a time, and the rooms of
      // a lit floor mostly lit. (A cell here is two floors high and two windows wide: from this far off that is a pixel.)
      const color = pick([COOL, WHITE, SOFT, WARM], [3, 4, 3, 2]), busy = 0.2 + 0.6 * random() ** 1.2, strong = between(7, 13);
      const rows = Math.max(1, Math.floor(height / 7.5)), crown = height > high * 0.55 && random() < 0.45, crownColor = random() < 0.5 ? pick(SIGNS) : WHITE;
      for (const [nu, nv, across, offset] of [[0, 1, width, depth / 2], [0, -1, width, depth / 2], [1, 0, depth, width / 2], [-1, 0, depth, width / 2]] as const) {
        const columns = Math.max(1, Math.floor(across / 6)), normal: Vec3 = [nu * cos - nv * sin, 0, nu * sin + nv * cos];
        for (let row = 0; row < rows; row++) {
          const street = row === 0, top = crown && row === rows - 1;
          if (!street && !top && random() > 0.3 + 0.6 * busy) continue;
          const share = street ? 0.8 : top ? 1 : 0.35 + 0.6 * busy;
          for (let column = 0; column < columns; column++) {
            if (random() > share) continue;
            const along = (column + 0.5 - columns / 2) * 6, lu = u + nu * offset + (nu === 0 ? along : 0), lv = v + nv * offset + (nv === 0 ? along : 0);
            // (At its foot are shops, brighter and some of them signs.)
            const shop = street && random() < 0.3;
            put('centre', lu * cos - lv * sin, 3.5 + row * 7.5, lu * sin + lv * cos, shop ? pick(SIGNS) : top ? crownColor : tint(street ? SOFT : color, 0.1), about(street ? strong * 1.8 : top ? strong * 1.4 : strong, 0.3), normal);
          }
        }
      }
      if (height > 85) put('centre', x, height + 4, z, RED, 18);
    }
  }

  // The main roads' lamps: an unbroken chain through the town, one lamp in three beyond it. And along them in
  // town, shops: at ground level, brighter than a house, and more where a road crosses.
  for (const [k, way] of ways.entries()) {
    const color = random() < 0.8 ? SODIUM : WHITE, strong = between(16, 24);
    let crossing = between(200, 420);
    for (const [i, { x, z, out: far }] of way.entries()) {
      if (far < middle * 0.5 || tooSteep(x, z)) continue;
      const s = Math.hypot(x, z) / edge(x, z), next = way[Math.min(i + 1, way.length - 1)], before = way[Math.max(i - 1, 0)];
      const along = Math.atan2(next.z - before.z, next.x - before.x), sx = -Math.sin(along), sz = Math.cos(along);
      if (s < 1.3 || i % 3 === 0 && s < 2.4) put('roads', x + sx * (i % 2 ? 7 : -7), 10, z + sz * (i % 2 ? 7 : -7), tint(color, 0.04), about(s < 1.3 ? strong : strong * 0.8, 0.12));
      if (s > 1.05 || far < middle) continue;
      const here = built(x, z);
      for (const side of [-1, 1]) for (let j = 0; j < 2; j++) {
        if (random() > 0.5 * Math.min(1, here * 2.2)) continue;
        const at = between(-CHAIN / 2, CHAIN / 2);
        put('shops', x + sx * side * 17 + Math.cos(along) * at, between(2.8, 5), z + sz * side * 17 + Math.sin(along) * at, random() < 0.22 ? pick(SIGNS) : tint(pick([SOFT, WHITE, COOL, WARM], [5, 2, 1, 3]), 0.08), about(16, 0.45), [-sx * side, 0, -sz * side]);
      }
      crossing -= CHAIN;
      if (crossing > 0) continue;
      crossing = between(320, 560);
      for (let j = 0, count = Math.round(between(7, 14) * Math.min(1, here * 2 + 0.3)); j < count; j++) {
        const r = Math.sqrt(random()) * 55, a = random() * Math.PI * 2, sign = random() < 0.25;
        put('shops', x + Math.cos(a) * r, sign ? between(9, 16) : between(3, 7), z + Math.sin(a) * r, sign ? pick(SIGNS) : tint(pick([WHITE, COOL, SOFT, SODIUM], [3, 1, 3, 2]), 0.06), about(sign ? 24 : 26, 0.4));
      }
    }
    // (And a road round the town, part of the way, where the town is large enough to want one.)
    if (k === 0 && roads >= 3 && radius >= 1200) {
      const from = random() * Math.PI * 2, part = between(0.55, 0.8) * Math.PI * 2, ring = between(0.52, 0.68);
      for (let a = 0, step = CHAIN / (radius * ring); a < part; a += step) {
        const at = from + a, r = radius * ring * (1 + 0.5 * edgeNoise(Math.cos(at) * 1.7 + 9, Math.sin(at) * 1.7 + 9)), x = Math.cos(at) * r, z = Math.sin(at) * r;
        if (!tooSteep(x, z)) put('roads', x, 10, z, tint(SODIUM, 0.04), about(18, 0.12));
      }
    }
  }

  // Houses, on the lots of each neighbourhood's streets: a window or two lit in the houses that are lit, and a
  // street lamp here and there along the street. Nearer the middle they are flats, and lit some floors up.
  const house = (x: number, z: number, here: number, district: District, seen: Set<string>): void => {
    const part = neighbourhood(x, z), cos = Math.cos(part.turn), sin = Math.sin(part.turn), u = x * cos + z * sin, v = -x * sin + z * cos;
    const street = Math.round(v / STREET) * STREET;
    if (random() < 0.24) {
      // A street lamp: along the street, or along one of the streets across it.
      const across = random() < 0.3, lu = across ? Math.round(u / CROSS) * CROSS : Math.round(u / LAMP) * LAMP, lv = across ? Math.round(v / LAMP) * LAMP : street, key = part.id + 'l' + lu + ',' + lv;
      if (seen.has(key)) return;
      seen.add(key);
      const lx = lu * cos - lv * sin, lz = lu * sin + lv * cos;
      if (!tooSteep(lx, lz)) put(district, lx, 7, lz, tint(part.sodium ? SODIUM : WHITE, 0.05), about(7, 0.22));
      return;
    }
    const side = random() < 0.5 ? -1 : 1, lu = Math.round(u / LOT) * LOT, lv = street + side * SETBACK, key = part.id + 'h' + lu + ',' + lv;
    if (seen.has(key)) return;
    seen.add(key);
    // (Who is at home, and up: by the house, and more in one neighbourhood than the next.)
    if (random() > Math.min(0.95, lit * part.home)) return;
    const hx = lu * cos - lv * sin, hz = lu * sin + lv * cos;
    if (tooSteep(hx, hz)) return;
    const floors = middle > 0 && Math.hypot(x, z) < middle * 2.4 ? 2 + Math.floor(random() * 5 * here) : 2, color = pick([WARM, SOFT, WHITE, SCREEN], [5, 4, 1.4, 0.8]);
    for (let w = 0, windows = floors > 2 ? 1 + Math.floor(random() * floors * 1.3) : 1 + Math.floor(random() * random() * 3); w < windows; w++) {
      // (To the street, to the garden behind, or to the side.)
      const way = random(), nu = way < 0.82 ? 0 : way < 0.91 ? 1 : -1, nv = way < 0.5 ? -side : way < 0.82 ? side : 0, at = between(-4, 4);
      const wu = lu + (nu === 0 ? at : nu * 5), wv = lv + (nv === 0 ? at : nv * 4.5);
      put(district, wu * cos - wv * sin, 1.8 + Math.floor(random() * floors) * 2.9, wu * sin + wv * cos, tint(color, 0.1), about(8, 0.5), [nu * cos - nv * sin, 0, nu * sin + nv * cos]);
    }
  };
  const lots = new Set<string>(), span = radius * 1.9;
  // (As many lots as the land has, a lot to 600 square metres of it; or, for a town too large for the lights
  // asked for, as many as will give several times those, to be thinned with the rest.)
  const tries = Math.min(Math.PI * span * span / 600, most * 8);
  for (let i = 0; i < tries; i++) {
    const r = Math.sqrt(random()) * span, a = random() * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, luck = random();
    if (Math.hypot(x, z) < middle * 0.85) continue;
    const here = built(x, z);
    if (luck < here) house(x, z, here, 'homes', lots);
  }

  // Outlying: groups of houses out along the roads, dark land between them and the town, each with a lane of
  // lamps to its road; and single houses further out still, a lit window and sometimes a lamp in the yard.
  for (let c = 0, wanted = Math.round(suburbs * (4 + radius / 350)); c < wanted; c++) {
    const way = ways.length ? ways[Math.floor(random() * ways.length)] : undefined, turn = random() * Math.PI * 2;
    const station = way?.[Math.min(way.length - 1, Math.floor(between(1.05, 1.85) * radius / CHAIN))], aside = between(160, 620), across = between(110, 360);
    const x = station ? station.x + Math.cos(turn) * aside : Math.cos(turn) * radius * between(1.15, 1.8), z = station ? station.z + Math.sin(turn) * aside : Math.sin(turn) * radius * between(1.15, 1.8);
    if (tooSteep(x, z) || Math.hypot(x, z) > reach) continue;
    const shape = between(0, 50), group = new Set<string>();
    for (let i = 0, count = Math.PI * (across * 1.5) ** 2 / 700; i < count; i++) {
      const r = Math.sqrt(random()) * across * 1.5, a = random() * Math.PI * 2, wide = across * (1 + 0.9 * edgeNoise(Math.cos(a) * 1.4 + shape, Math.sin(a) * 1.4 + shape));
      if (random() < Math.exp(-2.2 * (r / wide) ** 2.4)) house(x + Math.cos(a) * r, z + Math.sin(a) * r, 0.5, 'outlying', group);
    }
    if (station) for (let i = 1, far = Math.hypot(station.x - x, station.z - z), steps = Math.floor(far / 55); i < steps; i++) {
      put('outlying', x + (station.x - x) * i / steps + between(-3, 3), 7, z + (station.z - z) * i / steps + between(-3, 3), tint(SODIUM, 0.05), about(6, 0.2));
    }
  }
  for (let i = 0, wanted = Math.round((10 + 36 * suburbs) * radius / 2000); i < wanted; i++) {
    const way = ways.length && random() < 0.6 ? ways[Math.floor(random() * ways.length)] : undefined, station = way?.[Math.floor(between(0.5, 1) * way.length)];
    const a = random() * Math.PI * 2, r = station ? between(40, 320) : radius * between(1, 1.95), x = (station?.x ?? 0) + Math.cos(a) * r, z = (station?.z ?? 0) + Math.sin(a) * r;
    if (tooSteep(x, z) || Math.hypot(x, z) > reach || built(x, z) > 0.25) continue;
    const face = random() * Math.PI * 2;
    put('outlying', x, 1.9, z, tint(pick([WARM, SOFT]), 0.1), about(6, 0.5), [Math.cos(face), 0, Math.sin(face)]);
    if (random() < 0.35) put('outlying', x + between(-14, 14), 6, z + between(-14, 14), tint(pick([WHITE, SODIUM]), 0.05), about(9, 0.3));
  }
  // No more than were asked for: every so-manyth is left out, of every kind alike.
  if (lights.length > most) { const keep = most / lights.length; let owed = 0; return { lights: lights.filter(() => (owed += keep) >= 1 && (owed -= 1, true)), towers }; }
  return { lights, towers };
}

/** The dark shapes of the buildings of the middle of town, as one mesh: a box each, with no floor. */
export function towerMesh(towers: readonly CityTower[]): { primitive: 'mesh'; positions: number[]; indices: number[]; normals: number[] } {
  const positions: number[] = [], indices: number[] = [], normals: number[] = [];
  for (const { position: [x, y, z], turn, width, depth, height } of towers) {
    const cos = Math.cos(turn), sin = Math.sin(turn), corner = (u: number, v: number, up: number): Vec3 => [x + u * cos - v * sin, y + up, z + u * sin + v * cos];
    const face = (a: Vec3, b: Vec3, c: Vec3, d: Vec3, normal: Vec3): void => {
      const first = positions.length / 3;
      positions.push(...a, ...b, ...c, ...d);
      for (let i = 0; i < 4; i++) normals.push(...normal);
      indices.push(first, first + 1, first + 2, first, first + 2, first + 3);
    };
    const w = width / 2, d = depth / 2;
    for (const [nu, nv] of [[0, 1], [1, 0], [0, -1], [-1, 0]] as const) {
      // (The corners of a wall, in turn, so that it faces out.)
      const tu = nv, tv = -nu, mu = nu * w, mv = nv * d, half = nu === 0 ? w : d;
      face(corner(mu - tu * half, mv - tv * half, -2), corner(mu + tu * half, mv + tv * half, -2), corner(mu + tu * half, mv + tv * half, height), corner(mu - tu * half, mv - tv * half, height),
        [nu * cos - nv * sin, 0, nu * sin + nv * cos]);
    }
    face(corner(-w, -d, height), corner(-w, d, height), corner(w, d, height), corner(w, -d, height), [0, 1, 0]);
  }
  return { primitive: 'mesh', positions: positions.map(value => Math.round(value * 100) / 100), indices, normals: normals.map(value => Math.round(value * 1000) / 1000) };
}

/** The node: `cityLights`, a town's lights as places, for a far-light object to draw. */
export function cityLightsNodeTypes(): ExtensionNodeType[] {
  const names = Object.keys(cityLightsDefaults) as (keyof typeof cityLightsDefaults)[];
  return [{
    type: 'c3d::cityLights', inputs: [{ name: 'relief', type: 'object' as const }],
    outputs: ['points', 'lights', 'geometry', 'towers'].map(name => ({ name, type: 'object' as const })),
    props: names.map(name => ({ name, type: 'number' as const, default: cityLightsDefaults[name] })),
    evaluate: ({ path, props, inputs }) => {
      const invalid = (message: string): never => fail('invalid-city-lights', `${path}: ${message}`);
      const read = { ...cityLightsDefaults, ...props } as Record<string, unknown>;
      for (const name of names) if (typeof read[name] !== 'number' || !Number.isFinite(read[name])) return invalid(`${name} must be a number`);
      const { size, centre, suburbs, works, roads, lit, most, clear, steep, fill } = read as Record<string, number>;
      if (!(size >= 200 && size <= 20000)) return invalid('size is from 200 to 20000');
      for (const [name, value] of [['centre', centre], ['suburbs', suburbs], ['works', works], ['lit', lit], ['fill', fill]] as const) if (!(value >= 0 && value <= 1)) return invalid(`${name} is from 0 to 1`);
      if (!Number.isInteger(roads) || roads < 0 || roads > 12) return invalid('roads must be a whole number from 0 to 12');
      if (!Number.isInteger(most) || most < 0 || most > 60000) return invalid('most must be a whole number from 0 to 60000');
      if (!(clear >= 0 && steep >= 0)) return invalid('clear and steep cannot be negative');
      if (inputs.relief !== undefined && !isReliefGrid(inputs.relief)) return invalid('relief must be a grid of heights, as `relief` gives');
      const { lights, towers } = cityLights(read as Record<keyof typeof cityLightsDefaults, number>, inputs.relief as unknown as ReliefGrid | undefined);
      return {
        points: lights as unknown as ContextValue, lights: lightsShown(lights as never),
        // The buildings of its middle as dark shapes, for the lights behind them to be hidden by; and what each is.
        geometry: towerMesh(towers) as unknown as ContextValue, towers: towers as unknown as ContextValue,
      };
    },
  }];
}
