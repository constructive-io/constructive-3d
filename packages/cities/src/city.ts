import { buildingKinds, evaluateRow, rowChoices, rowDefaults, rowKinds } from '@constructive-3d/buildings';
import { type ContextValues } from '@constructive-3d/core';
import { chance, type Made, made, Mesh, type PartKinds, type Places, type Props, type Rgb, setUp, shade, type Vec3 } from '@constructive-3d/kit';
import { gradientNoise } from '@constructive-3d/patterns';

/**
 * A city on a hill.
 *
 * A street on a slope is four things that depend on one another. The land has a shape of its own. A road is laid
 * over it, never steeper than a car can climb, so it is cut into the hill in one place and carried on fill in the
 * next. Lots are set out along both sides of the road, each level, so each is a step above or below its
 * neighbour. And a house stands on every lot, its door to the street. `city` makes all four from a kind and a few
 * numbers: the land answers the road, the lots answer the land, and the houses are the buildings package's own,
 * whichever kinds are asked for.
 *
 * The kinds are plans of road: a `switchback` that climbs in long runs joined by hairpin bends, a `crescent` that
 * crosses the slope in one curve, a `climb` that goes straight up it. A `route` of a scene's own takes their place.
 */
export const cityKinds: PartKinds = {
  switchback: {
    about: 'A road that climbs a hill in long runs joined by hairpin bends, with houses along both sides of every run and round the outside of every bend.',
    numbers: {
      width: 250, depth: 230, fall: 26, rise: 7, long: 150, runs: 3, run: 92, apart: 66, bow: 0, road: 6.4, park: 2.3, walk: 2.6, curb: 0.15, grade: 0.13, bank: 9, cross: 0,
      lot: 8, plot: 25, house: 13, gap: 0.3, variety: 8, floors: 0, cell: 2, trees: 16, lamps: 32, cars: 0.5, near: 120, far: 420, seed: 1,
    },
    choices: { plan: 'switchback' },
  },
  crescent: {
    about: 'A street that crosses a slope in one long curve, houses on both sides.',
    numbers: {
      width: 240, depth: 150, fall: 14, rise: 5, long: 130, runs: 1, run: 0, apart: 0, bow: 34, road: 6.4, park: 2.3, walk: 2.6, curb: 0.15, grade: 0.13, bank: 9, cross: 0,
      lot: 8, plot: 28, house: 13, gap: 0.3, variety: 8, floors: 0, cell: 2, trees: 16, lamps: 32, cars: 0.5, near: 120, far: 420, seed: 1,
    },
    choices: { plan: 'crescent' },
  },
  climb: {
    about: 'A street straight up a steep hill, each house a step above the one below it.',
    numbers: {
      width: 150, depth: 220, fall: 34, rise: 4, long: 150, runs: 1, run: 0, apart: 0, bow: 0, road: 6.4, park: 2.3, walk: 2.6, curb: 0.15, grade: 0.18, bank: 9, cross: 0,
      lot: 8, plot: 28, house: 13, gap: 0, variety: 8, floors: 0, cell: 2, trees: 16, lamps: 32, cars: 0.5, near: 120, far: 420, seed: 1,
    },
    choices: { plan: 'climb' },
  },
};

export const cityChoices = {
  plan: ['switchback', 'crescent', 'climb'], sides: ['both', 'left', 'right'], lines: ['double', 'dashed', 'none'], parking: ['both', 'left', 'right', 'none'],
  detail: ['lod', 'full', 'panels', 'mass'], land: ['hill', 'none'], planting: ['wells', 'strip'], build: ['houses', 'lots'],
} as const;
export const cityColors = { grass: '#6f8552', dry: '#9a9460', earth: '#7d6a52', asphalt: '#3d3f43', paving: '#b4b0a6', curbstone: '#9d9a92', line: '#e0a92a', base: '#a39d92', yard: '#aaa59b' };

type Flat = [number, number];
/** A place along the route: where it is, which way the road goes there, its left, how far along, and how high. */
interface Station { at: Flat; along: Flat; left: Flat; s: number; y: number }
/** A lot: its middle, the way its front looks, the way along its front, its size, the height it is level at, and its corners. */
interface Lot { middle: Flat; out: Flat; along: Flat; width: number; deep: number; y: number; corners: Flat[]; station: number; way: number; slope: number; lean: number }

/** Places that carry data: each point has `attributes`, for `copy` and `attributeSet` to read. */
export type Sites = { points: (Places['points'][number] & { attributes: Record<string, number> })[] };

export interface BuiltCity {
  land: Made; streets: Made; houses: unknown; glass: unknown; yards: unknown; lots: Sites; sites: Sites; trees: Sites; lamps: Sites; parking: Sites;
  grid: { extent: readonly [number, number, number, number]; columns: number; rows: number; heights: number[] };
  route: { primitive: 'curve'; vertices: Vec3[] };
}

const smooth = (t: number): number => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A line of points a `step` apart along a path, its ends kept. */
function stepped(path: readonly Flat[], step: number): Flat[] {
  const lengths = [0];
  for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  const total = lengths[lengths.length - 1], count = Math.max(2, Math.round(total / step) + 1), out: Flat[] = [];
  let at = 0;
  for (let k = 0; k < count; k++) {
    const s = total * k / (count - 1);
    while (at < path.length - 2 && lengths[at + 1] < s) at++;
    const t = (s - lengths[at]) / Math.max(1e-9, lengths[at + 1] - lengths[at]);
    out.push([path[at][0] + (path[at + 1][0] - path[at][0]) * t, path[at][1] + (path[at + 1][1] - path[at][1]) * t]);
  }
  return out;
}

/** A path with its corners cut, twice: every corner becomes a short curve. */
function rounded(path: readonly Flat[]): Flat[] {
  let line = [...path];
  for (let pass = 0; pass < 3; pass++) {
    const next: Flat[] = [line[0]];
    for (let i = 0; i < line.length - 1; i++) {
      const [a, b] = [line[i], line[i + 1]];
      next.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]);
    }
    next.push(line[line.length - 1]);
    line = next;
  }
  return line;
}

/** How far a place is from a rectangle given by its middle, the way along it and the way through it: 0 inside. */
const beyond = (lot: Lot, x: number, z: number): number => {
  const dx = x - lot.middle[0], dz = z - lot.middle[1];
  const u = Math.abs(dx * lot.along[0] + dz * lot.along[1]) - lot.width / 2, v = Math.abs(dx * lot.out[0] + dz * lot.out[1]) - lot.deep / 2;
  return Math.hypot(Math.max(0, u), Math.max(0, v));
};

/** Whether two lots lie over one another: no line along a side of either parts them. */
function overlap(a: Lot, b: Lot): boolean {
  for (const axis of [a.along, a.out, b.along, b.out]) {
    const span = (lot: Lot): [number, number] => {
      const all = lot.corners.map(corner => corner[0] * axis[0] + corner[1] * axis[1]);
      return [Math.min(...all), Math.max(...all)];
    };
    const [a0, a1] = span(a), [b0, b1] = span(b);
    if (a1 - 0.2 <= b0 || b1 - 0.2 <= a0) return false;
  }
  return true;
}

/** A city of a kind: its land, its road, its lots and a house on every lot. */
export function cityBuilt(props: Props, node: string, kinds: PartKinds = cityKinds): BuiltCity {
  const { read, tone, pick, invalid } = setUp(props, node, kinds, cityColors, 'invalid-city');
  const width = read('width', 40, 2000), depth = read('depth', 40, 2000), fall = read('fall', -400, 400), rise = read('rise', 0, 200), long = read('long', 10, 5000);
  const runs = Math.round(read('runs', 1, 12)), run = read('run', 0, 2000), apart = read('apart', 0, 1000), bow = read('bow', -1000, 1000);
  const road = read('road', 3, 40), park = read('park', 0, 6), walk = read('walk', 0, 12), curb = read('curb', 0, 0.4), grade = read('grade', 0.01, 0.5), bank = read('bank', 0.5, 100), cross = read('cross', 0, 40);
  const lot = read('lot', 4, 60), plot = read('plot', 6, 120), house = read('house', 3, 100), gap = read('gap', 0, 20), variety = Math.round(read('variety', 1, 32));
  const floors = Math.round(read('floors', 0, 60)), cell = read('cell', 0.25, 50), treesApart = read('trees', 0, 500), lampsApart = read('lamps', 0, 500), cars = read('cars', 0, 1);
  const near = read('near', 1, 100000), far = read('far', 2, 1000000), seed = Math.round(read('seed', -1000000, 1000000));
  const plan = pick('plan', cityChoices.plan), sides = pick('sides', cityChoices.sides), lines = pick('lines', cityChoices.lines), parked = pick('parking', cityChoices.parking), detail = pick('detail', cityChoices.detail), planting = pick('planting', cityChoices.planting), build = pick('build', cityChoices.build);
  const columns = Math.round(width / cell) + 1, rows = Math.round(depth / cell) + 1;
  if (columns * rows > 1000000) return invalid('cell must be larger: the land is at most a million heights');
  // The street from curb to curb is the road that is driven on and a row of parked cars on each side that has one:
  // a street that is parked on is that much wider, and one that is not is not left too wide for its traffic.
  const parkedOn = { 1: parked === 'both' || parked === 'left' ? 1 : 0, [-1]: parked === 'both' || parked === 'right' ? 1 : 0 } as Record<number, number>;
  // The middle of what is driven on is off the middle of the street where only one side is parked on.
  const half = (road + park * (parkedOn[1] + parkedOn[-1])) / 2, edge = half + walk, mid = (parkedOn[-1] - parkedOn[1]) * park / 2;

  // The route: a path of a scene's own with its corners rounded, or the plan's.
  let path: Flat[];
  if (props.route !== undefined) {
    const given = props.route;
    if (!Array.isArray(given) || given.length < 2 || given.length > 400 || !given.every(point => Array.isArray(point) && (point.length === 2 || point.length === 3) && point.every(Number.isFinite))) {
      return invalid('route must be a list of 2 to 400 places, each [x, z] or [x, y, z]');
    }
    path = rounded((given as number[][]).map((point): Flat => [point[0], point[point.length - 1]]));
  } else if (plan === 'switchback') {
    const turn = apart / 2;
    if (runs > 1 && turn < edge + 2) return invalid(`apart must be at least ${+(2 * (edge + 2)).toFixed(2)}: a bend is half of it across, and the road and its sidewalks must fit round it`);
    if (run / 2 + (runs > 1 ? turn + edge : 0) > width / 2) return invalid('width must be more: the runs and their bends do not fit across the land');
    if ((runs - 1) * apart / 2 + edge > depth / 2) return invalid('depth must be more: the runs do not fit up the land');
    path = [];
    for (let i = 0; i < runs; i++) {
      const z = (runs - 1) * apart / 2 - i * apart, way = i % 2 ? -1 : 1;
      // The first run comes in from the edge of the land and the last goes out to it.
      path.push([way * (i === 0 ? -width / 2 : -run / 2), z], [way * (i === runs - 1 ? width / 2 : run / 2), z]);
      if (i < runs - 1) for (let k = 1; k < 16; k++) path.push([way * (run / 2 + Math.sin(Math.PI * k / 16) * turn), z - turn + Math.cos(Math.PI * k / 16) * turn]);
    }
  } else if (plan === 'crescent') {
    path = Array.from({ length: 49 }, (_, k): Flat => { const x = -width / 2 + width * k / 48; return [x, bow / 2 * Math.cos(2 * Math.PI * x / width)]; });
  } else {
    path = Array.from({ length: 49 }, (_, k): Flat => { const z = depth / 2 - depth * k / 48; return [bow / 2 * Math.sin(2 * Math.PI * z / depth), z]; });
  }
  const points = stepped(path, 1);
  if (points.length > 20000) return invalid('the route is too long: at most 20 kilometres');

  // The land as it lies: a slope that climbs away from the front, and hills on it.
  const lie = gradientNoise(seed * 7 + 11), swell = gradientNoise(seed * 7 + 12);
  const natural = (x: number, z: number): number => fall * (0.5 - z / depth) + rise * 1.25 * (lie(x * 2 / long, z * 2 / long) + 0.4 * swell(x * 4.6 / long + 9.1, z * 4.6 / long + 3.7));

  // The road's heights: the land's along it, evened out, and nowhere steeper than `grade`.
  const count = points.length;
  let high = points.map(([x, z]) => natural(x, z));
  for (let pass = 0; pass < 3; pass++) {
    high = high.map((_, k) => { let sum = 0, n = 0; for (let j = Math.max(0, k - 28); j <= Math.min(count - 1, k + 28); j++) { sum += high[j]; n++; } return sum / n; });
  }
  const stations: Station[] = points.map((at, k) => {
    const a = points[Math.max(0, k - 1)], b = points[Math.min(count - 1, k + 1)], length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const along: Flat = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
    return { at, along, left: [along[1], -along[0]], s: 0, y: 0 };
  });
  for (let k = 1; k < count; k++) stations[k].s = stations[k - 1].s + Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]);
  for (let k = 1; k < count; k++) { const most = grade * (stations[k].s - stations[k - 1].s); high[k] = Math.min(high[k - 1] + most, Math.max(high[k - 1] - most, high[k])); }
  for (let k = count - 2; k >= 0; k--) { const most = grade * (stations[k + 1].s - stations[k].s); high[k] = Math.min(high[k + 1] + most, Math.max(high[k + 1] - most, high[k])); }
  stations.forEach((station, k) => { station.y = high[k]; });
  /** The station nearest a place, and how far it is. */
  const nearest = (x: number, z: number): [number, number] => {
    let best = 0, least = Infinity;
    for (let k = 0; k < count; k++) {
      const dx = x - points[k][0], dz = z - points[k][1], d = dx * dx + dz * dz;
      if (d < least) { least = d; best = k; }
    }
    return [best, Math.sqrt(least)];
  };

  // The lots: along the back of each sidewalk, one after another, each as wide as `lot`. One that would lie in the
  // road (inside a bend), over another, or off the land is left out.
  const lots: Lot[] = [];
  for (const way of sides === 'both' ? [1, -1] : sides === 'left' ? [1] : [-1]) {
    const line = stations.map(({ at, left }): Flat => [at[0] + left[0] * edge * way, at[1] + left[1] * edge * way]);
    const lengths = [0];
    for (let k = 1; k < count; k++) lengths.push(lengths[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]));
    const total = lengths[count - 1], fit = Math.floor(total / lot), lead = (total - fit * lot) / 2;
    let k = 0;
    const where = (s: number): [Flat, number, number] => {
      while (k < count - 2 && lengths[k + 1] < s) k++;
      const t = (s - lengths[k]) / Math.max(1e-9, lengths[k + 1] - lengths[k]);
      return [[line[k][0] + (line[k + 1][0] - line[k][0]) * t, line[k][1] + (line[k + 1][1] - line[k][1]) * t], t < 0.5 ? k : k + 1, stations[k].y + (stations[k + 1].y - stations[k].y) * t];
    };
    for (let j = 0; j < fit; j++) {
      const [a, , ya] = where(lead + j * lot), [, mid] = where(lead + (j + 0.5) * lot), [b, , yb] = where(lead + (j + 1) * lot);
      const chord = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (chord < lot - 0.6) continue;
      const along: Flat = [(b[0] - a[0]) / chord, (b[1] - a[1]) / chord], side = stations[mid].left;
      // Its back is away from the road.
      const turn = (along[1] * side[0] - along[0] * side[1]) * way > 0 ? 1 : -1, back: Flat = [along[1] * turn, -along[0] * turn];
      const front: Flat = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], middle: Flat = [front[0] + back[0] * plot / 2, front[1] + back[1] * plot / 2];
      const corner = (u: number, v: number): Flat => [front[0] + along[0] * u + back[0] * v, front[1] + along[1] * u + back[1] * v];
      const one: Lot = { middle, out: [-back[0], -back[1]], along, width: lot, deep: plot, y: (ya + yb) / 2 + curb, corners: [corner(-lot / 2, 0), corner(lot / 2, 0), corner(lot / 2, plot), corner(-lot / 2, plot)], station: stations[mid].s, way, slope: (stations[Math.min(count - 1, mid + 2)].y - stations[Math.max(0, mid - 2)].y) / Math.max(1e-9, stations[Math.min(count - 1, mid + 2)].s - stations[Math.max(0, mid - 2)].s), lean: turn * (yb - ya) / chord };
      if (one.corners.some(([x, z]) => Math.abs(x) > width / 2 - 2 || Math.abs(z) > depth / 2 - 2)) continue;
      let clear = true;
      for (let u = -2; u <= 2 && clear; u++) for (let v = 0; v <= 4 && clear; v++) {
        const [x, z] = corner(u / 2 * (lot / 2 - 0.2), 0.2 + v / 4 * (plot - 0.4));
        if (nearest(x, z)[1] < edge - 0.25) clear = false;
      }
      if (clear && !lots.some(other => overlap(one, other))) lots.push(one);
    }
  }

  // The land as it is left: cut and filled to the road and to each lot, and running back into the hill over `bank`.
  const sink = 0.3, heights = new Array<number>(columns * rows), reach = cell * 1.5;
  for (let row = 0; row < rows; row++) {
    const z = -depth / 2 + depth * row / (rows - 1);
    for (let col = 0; col < columns; col++) {
      const x = -width / 2 + width * col / (columns - 1), own = natural(x, z);
      const [k, d] = nearest(x, z);
      let under = Infinity, most = 0, sum = 0, weights = 0;
      const answer = (away: number, level: number): void => {
        if (away <= 0) { under = Math.min(under, level); return; }
        if (away >= bank) return;
        const weight = 1 - smooth(away / bank), sharp = weight ** 8;
        most = Math.max(most, weight); sum += sharp * level; weights += sharp;
      };
      answer(d - edge - reach, stations[k].y - sink);
      if (d < edge + plot + bank + lot) for (const one of lots) answer(beyond(one, x, z) - reach, one.y - sink);
      // And to the cross street at each end, which is level.
      if (cross > 0) for (const [end, out] of [[stations[0], -1], [stations[count - 1], 1]] as const) {
        const u = (x - end.at[0]) * end.left[0] + (z - end.at[1]) * end.left[1], t = ((x - end.at[0]) * end.along[0] + (z - end.at[1]) * end.along[1]) * out;
        if (t > -reach) answer(Math.max(Math.abs(u) - edge - plot, t - walk - cross, -t) - reach, end.y - sink);
      }
      heights[row * columns + col] = Math.round((under < Infinity ? under : weights > 0 ? own + most * (sum / weights - own) : own) * 1e4) / 1e4;
    }
  }
  const heightAt = (x: number, z: number): number => {
    const u = Math.min(columns - 1, Math.max(0, (x + width / 2) / width * (columns - 1))), v = Math.min(rows - 1, Math.max(0, (z + depth / 2) / depth * (rows - 1)));
    const i = Math.min(columns - 2, Math.floor(u)), j = Math.min(rows - 2, Math.floor(v)), f = u - i, g = v - j, at = j * columns + i;
    return (heights[at] * (1 - f) + heights[at + 1] * f) * (1 - g) + (heights[at + columns] * (1 - f) + heights[at + columns + 1] * f) * g;
  };

  // The land's mesh: green where it lies easy, drier in patches, and bare earth where it was cut steep.
  const land = new Mesh(), grass = tone('grass'), dry = tone('dry'), earth = tone('earth'), patch = gradientNoise(seed * 7 + 13);
  const dx = width / (columns - 1), dz = depth / (rows - 1);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const x = -width / 2 + col * dx, z = -depth / 2 + row * dz, at = row * columns + col;
      const sx = (heights[row * columns + Math.min(columns - 1, col + 1)] - heights[row * columns + Math.max(0, col - 1)]) / ((Math.min(columns - 1, col + 1) - Math.max(0, col - 1)) * dx);
      const sz = (heights[Math.min(rows - 1, row + 1) * columns + col] - heights[Math.max(0, row - 1) * columns + col]) / ((Math.min(rows - 1, row + 1) - Math.max(0, row - 1)) * dz);
      const length = Math.hypot(sx, 1, sz), steep = smooth((Math.hypot(sx, sz) - 0.95) / 0.4);
      land.positions.push(x, heights[at], z);
      land.normals.push(-sx / length, 1 / length, -sz / length);
      land.colors.push(...mix(mix(grass, dry, smooth(0.5 + 1.4 * patch(x / 23, z / 23) + 0.5 * patch(x / 5.1 + 40, z / 5.1))), earth, steep));
    }
  }
  for (let row = 0; row < rows - 1; row++) for (let col = 0; col < columns - 1; col++) {
    const a = row * columns + col;
    land.indices.push(a, a + columns, a + 1, a + 1, a + columns, a + columns + 1);
  }

  // Round the land's edge a wall of earth, down below its lowest place: the land is a piece cut from a country.
  const foot = heights.reduce((least, height) => Math.min(least, height), Infinity) - 3, rim = shade(earth, 0.8);
  const wall = (a: number, b: number, out: Vec3): void => {
    const [ax, ay, az] = land.positions.slice(a * 3, a * 3 + 3), [bx, by, bz] = land.positions.slice(b * 3, b * 3 + 3);
    land.face([[ax, foot, az], [bx, foot, bz], [bx, by, bz], [ax, ay, az]], rim, out);
  };
  for (let col = 0; col < columns - 1; col++) { wall(col, col + 1, [0, 0, -1]); wall((rows - 1) * columns + col, (rows - 1) * columns + col + 1, [0, 0, 1]); }
  for (let row = 0; row < rows - 1; row++) { wall(row * columns, (row + 1) * columns, [-1, 0, 0]); wall(row * columns + columns - 1, (row + 1) * columns + columns - 1, [1, 0, 0]); }

  // A house on every lot, by the buildings package: a few made, each drawn on every lot it is given to.
  const named = props.houses ?? rowKinds;
  // Every place a city gives carries data: a seed of its own, where it is along the road and on which side.
  const own = (index: number, sort: number): number => 1 + Math.floor(chance(index, sort, seed) * 999983);
  const round = (value: number): number => Math.round(value * 1000) / 1000;
  // With a cross street at each end, the last lot of each side at each end has a side to it: its house has
  // windows there. Which side that is, is seen from the street: 1 the left of the house's front, 2 the right.
  const corners = new Map<number, number>();
  if (cross > 0) for (const way of [1, -1]) {
    const side = lots.map((one, index) => ({ one, index })).filter(each => each.one.way === way).sort((a, b) => a.one.station - b.one.station);
    if (side.length < 2) continue;
    for (const [each, toward] of [[side[0], -1], [side[side.length - 1], 1]] as const) {
      // The house looks out at the road; its right, seen from the street, is where `along` turned a quarter that way points.
      const { one } = each, k = Math.min(count - 1, Math.max(0, Math.round(one.station / stations[count - 1].s * (count - 1)))), along = stations[k].along;
      const right = (along[0] * toward) * one.out[1] - (along[1] * toward) * one.out[0];
      corners.set(each.index, right > 0 ? 2 : 1);
    }
  }
  const places: Sites = { points: lots.map((one, index) => ({
    position: [one.middle[0], one.y, one.middle[1]], side: [one.out[0], 0, one.out[1]], lot: [one.width, one.deep], slope: one.lean,
    ...(corners.has(index) && { corner: corners.get(index) }),
    // A lot is known by where it is along the road and on which side (`lot`), and is built on in its `order`.
    attributes: { seed: own(index, 1), lot: Math.round(one.station * 10) * 2 + (one.way > 0 ? 1 : 0), order: index, station: round(one.station), way: one.way, height: round(one.y), slope: round(one.slope) },
  })) };
  // How the lots are to be built on. With `build lots` the lots the city gives carry it, so a row of the scene's own
  // builds the same houses; as it comes they do not, and a row on them is built as the row itself is set.
  const row = {
    ...rowDefaults, ...Object.fromEntries(Object.entries(rowChoices).map(([name, [first]]) => [name, first])),
    kinds: named, depth: Math.min(house, plot - 1), gap, variety, detail, near, far, seed, ground: 'lots',
    ...(props.params !== undefined && { params: props.params }), ...(props.parts !== undefined && { parts: props.parts }), ...(props.houseColors !== undefined && { colors: props.houseColors }),
    ...(props.paint !== undefined && props.paint !== '' && { paint: props.paint }), ...(floors > 0 && { floors }),
  };
  (places as Sites & { row?: unknown }).row = row;
  const built = lots.length ? evaluateRow({ path: node, inputs: {}, props: { points: places as unknown as ContextValues[string] } as ContextValues }, buildingKinds) : { geometry: { kind: 'merge', geometries: [] as unknown[] }, glass: { kind: 'merge', geometries: [] as unknown[] }, ground: { kind: 'merge', geometries: [] as unknown[] }, drives: { points: [] as unknown[] } };

  // Where each house stands, for a scene that makes its own: the middle of the house the row stood on the lot, with
  // its width and depth. The row sets every house of a size the same way back, so one of its houses says how far.
  let stood = Math.min(house, plot - 1), behind = (plot - stood) / 2;
  const first = (built.geometry as { geometries: { matrices: number[] }[] }).geometries[0]?.matrices;
  if (first) {
    const x = first[12], z = first[14], one = lots.reduce((best, each) => (Math.hypot(each.middle[0] - x, each.middle[1] - z) < Math.hypot(best.middle[0] - x, best.middle[1] - z) ? each : best));
    const offset = (x - one.middle[0]) * one.out[0] + (z - one.middle[1]) * one.out[1], back = plot / 2 - offset - house / 2;
    if (house <= plot - back + 1e-6) { stood = house; behind = back; } else { behind = -2 * offset; stood = plot - behind; }
  }
  // Where a garage opens on the street the curb drops for it. Each is found along the road, and on its side.
  const cuts: { s: number; way: number; half: number }[] = [];
  for (const drive of (built.drives as unknown as { points: { position: Vec3; width: number }[] }).points) {
    const [k] = nearest(drive.position[0], drive.position[2]), station = stations[k], dx = drive.position[0] - station.at[0], dz = drive.position[2] - station.at[1];
    cuts.push({ s: station.s + dx * station.along[0] + dz * station.along[1], way: dx * station.left[0] + dz * station.left[1] > 0 ? 1 : -1, half: drive.width / 2 + 0.25 });
  }
  /** How far the curb is dropped at a place along the road, on one side: 1 across a driveway, less on the flare each side of it. */
  const dropped = (s: number, way: number): number => {
    let most = 0;
    for (const cut of cuts) if (cut.way === way) most = Math.max(most, Math.min(1, (cut.half + 0.7 - Math.abs(s - cut.s)) / 0.7));
    return most;
  };

  // Where street trees stand: every so far along each side, or at the places a scene gives (`treePlaces`, each
  // `[how far along the road, side]`), and never across a driveway. The sidewalk is laid round them: each has a
  // well of soil a little below the paving, and the paving's joints stop at it. A tree that is moved takes its
  // well with it, and nothing else changes.
  const total = stations[count - 1].s;
  /** The road at any distance along it, between its stations. */
  const place = (s: number): Station => {
    const f = Math.min(count - 1, Math.max(0, s / total * (count - 1))), k = Math.min(count - 2, Math.floor(f)), t = f - k, a = stations[k], b = stations[k + 1];
    return { ...a, s: a.s + (b.s - a.s) * t, y: a.y + (b.y - a.y) * t, at: [a.at[0] + (b.at[0] - a.at[0]) * t, a.at[1] + (b.at[1] - a.at[1]) * t] };
  };
  const within = (x: number, z: number): boolean => Math.abs(x) < width / 2 - 1 && Math.abs(z) < depth / 2 - 1;
  const wellLong = 1.3, wellNear = half + 0.35, wellFar = Math.min(half + 1.45, edge - 1.22), soil = 0.045, welled = walk >= 1.2 && wellFar - wellNear >= 0.5;
  /**
   * A tree, and what it has done to the paving by it: nothing (`wear` 0), lifted the corner of the next slab
   * along (1), had that lip ground down since (2), or had the slab laid again (3). `toward` is which way along
   * the road its root runs, `from` and `to` the slab it runs under, and `sink` how far its soil lies below the paving.
   */
  type Planted = { s: number; way: number; wear: number; toward: number; from: number; to: number; sink: number };
  const planted: Planted[] = [];
  const heave = 0.04;
  if (walk >= 1.2) {
    const wanted: [number, number, number][] = [];
    if (props.treePlaces !== undefined) {
      const given = props.treePlaces;
      if (!Array.isArray(given) || given.length > 2000 || !given.every(one => Array.isArray(one) && (one.length === 2 || one.length === 3) && one.every(n => typeof n === 'number' && Number.isFinite(n))))
        return invalid('treePlaces must be a list of at most 2000 places, each [how far along the road, 1 or -1 for its side] and, if wanted, what it has done to the paving: 0 to 3');
      for (const [far, side, wear] of given as [number, number, number?][]) wanted.push([far, side < 0 ? -1 : 1, wear === undefined ? -1 : Math.min(3, Math.max(0, Math.round(wear)))]);
    } else if (treesApart > 0) for (const way of [1, -1]) for (let far = treesApart * (way > 0 ? 0.5 : 1); far < total; far += treesApart) wanted.push([far, way, -1]);
    for (const [far, way, asked] of wanted) {
      const here = place(far), offset = way * (half + Math.min(0.9, walk / 2));
      if (far <= wellLong || far >= total - wellLong || !within(here.at[0] + here.left[0] * offset, here.at[1] + here.left[1] * offset)) continue;
      if (dropped(far, way) || dropped(far - wellLong / 2, way) || dropped(far + wellLong / 2, way)) continue;
      if (planted.some(one => one.way === way && Math.abs(one.s - far) < wellLong + 0.3)) continue;
      // What a tree has done to its sidewalk is its own, by where it stands: most have done nothing.
      const key = Math.round(far * 10), luck = chance(key, way, seed + 11), toward = chance(key, way, seed + 12) < 0.5 ? -1 : 1, end = far + toward * wellLong / 2;
      let wear = asked >= 0 ? asked : luck < 0.72 ? 0 : luck < 0.86 ? 1 : luck < 0.94 ? 2 : 3;
      // The slab its root runs under: from the end of its well to the next line scored across the paving.
      let other = toward > 0 ? Math.ceil((end + 0.5) / 1.5) * 1.5 : Math.floor((end - 0.5) / 1.5) * 1.5;
      other = Math.min(total - 0.2, Math.max(0.2, other));
      const from = Math.min(end, other), to = Math.max(end, other);
      if (!welled || planting === 'strip' || to - from < 0.4 || dropped(from, way) || dropped(to, way) || planted.some(one => one.way === way && one.wear > 0 && one.from < to + 0.2 && from < one.to + 0.2)) wear = 0;
      planted.push({ s: far, way, wear, toward, from, to, sink: planting === 'strip' ? soil : soil * (0.7 + 0.7 * chance(key, way, seed + 13)) });
    }
  }
  /** The well a place along one side's sidewalk is in, if it is in one. */
  const well = (far: number, way: number): Planted | undefined => (welled ? planted.find(one => one.way === way && Math.abs(far - one.s) < wellLong / 2) : undefined);

  // A planting strip: soil all along the curb in place of a well for each tree, broken where a driveway crosses.
  const stripped = welled && planting === 'strip', bed: Planted = { s: 0, way: 0, wear: 0, toward: 1, from: 0, to: 0, sink: soil };
  const bedded = (far: number, way: number): boolean => stripped && far > 1 && far < total - 1 && dropped(far, way) <= 0;

  /** The slab a place along one side's sidewalk is on, if a tree's root has run under it. */
  const worn = (far: number, way: number): Planted | undefined => planted.find(one => one.way === way && one.wear > 0 && far > one.from && far < one.to);

  // The road: asphalt from curb to curb, a curb and a sidewalk each side, and a wall down from the back of each
  // sidewalk, so that where the land falls away beside it nothing is seen under the street.
  const streets = new Mesh(), mulch = shade(tone('earth'), 0.68), asphalt = tone('asphalt'), paving = tone('paving'), stone = tone('curbstone'), paint = tone('line'), base = tone('base'), yard = tone('yard');
  const across = (station: Station, offset: number, lift: number): Vec3 => [station.at[0] + station.left[0] * offset, station.y + lift, station.at[1] + station.left[1] * offset];
  const strip = (k: number, from: number, to: number, liftFrom: number, liftTo: number, color: Rgb, toward: (station: Station) => Vec3): void => {
    const a = stations[k], b = stations[k + 1];
    streets.face([across(a, from, liftFrom), across(a, to, liftTo), across(b, to, liftTo), across(b, from, liftFrom)], color, toward(a));
  };
  const up = (): Vec3 => [0, 1, 0];
  for (let k = 0; k < count - 1; k++) {
    // A road is not one grey: it is a little lighter or darker from one stretch to the next.
    strip(k, -half, half, 0, 0, shade(asphalt, 0.94 + 0.12 * chance(Math.floor(stations[k].s / 14), 3, seed)), up);
    for (const way of [1, -1]) {
      if (walk > 0) {
        const tone = shade(paving, 0.95 + 0.1 * chance(Math.floor(stations[k].s / 1.5), way, seed)), from = stations[k], to = stations[k + 1];
        // A stretch between two stations is cut where a driveway's flare begins, where its curb is fully down, and
        // where each ends: a driveway is narrower than a stretch, and would otherwise be missed or smeared along it.
        const long = to.s - from.s, marks = [0, 1];
        for (const cut of cuts) if (cut.way === way && long > 1e-6) for (const reach of [-cut.half - 0.7, -cut.half, cut.half, cut.half + 0.7]) {
          const t = (cut.s + reach - from.s) / long;
          if (t > 1e-4 && t < 1 - 1e-4) marks.push(t);
        }
        // And where a tree's well begins and ends.
        if (welled && long > 1e-6) for (const one of planted) if (one.way === way) {
          const cuts = [one.s - wellLong / 2, one.s + wellLong / 2];
          // And where the slab its root runs under begins and ends, and how far along it a lip was ground down.
          if (one.wear > 0) cuts.push(one.from, one.to);
          for (const where of cuts) {
            const t = (where - from.s) / long;
            if (t > 1e-4 && t < 1 - 1e-4) marks.push(t);
          }
        }
        if (stripped && long > 1e-6) for (const where of [1, total - 1]) {
          const t = (where - from.s) / long;
          if (t > 1e-4 && t < 1 - 1e-4) marks.push(t);
        }
        marks.sort((one, other) => one - other);
        const part = (t: number): Station => ({ ...from, s: from.s + long * t, y: from.y + (to.y - from.y) * t, at: [from.at[0] + (to.at[0] - from.at[0]) * t, from.at[1] + (to.at[1] - from.at[1]) * t] });
        const band = (a: Station, b: Station, near: number, far: number, liftNear: number, liftFar: number, color: Rgb, toward: Vec3): void => {
          streets.face([across(a, near, liftNear), across(a, far, liftFar), across(b, far, liftFar), across(b, near, liftNear)], color, toward);
        };
        const outward: Vec3 = [-from.left[0] * way, 0, -from.left[1] * way];
        for (let m = 0; m + 1 < marks.length; m++) {
          if (marks[m + 1] - marks[m] < 1e-6) continue;
          const a = part(marks[m]), b = part(marks[m + 1]), da = dropped(a.s, way), db = dropped(b.s, way);
          if (da > 0 || db > 0) {
            // A driveway: the curb is low, and the walk ramps up from it to its own height.
            const la = curb * (1 - 0.85 * da), lb = curb * (1 - 0.85 * db), ramp = Math.min(walk * 0.6, 0.9);
            streets.face([across(a, way * half, la), across(a, way * (half + ramp), curb), across(b, way * (half + ramp), curb), across(b, way * half, lb)], shade(tone, 0.93), [0, 1, 0]);
            band(a, b, way * (half + ramp), way * edge, curb, curb, tone, [0, 1, 0]);
            if (curb > 0) streets.face([across(a, way * half, 0), across(a, way * half, la), across(b, way * half, lb), across(b, way * half, 0)], stone, outward);
          } else {
            // The curb's own top, then the paving; and in a tree's well, soil a little below it between four edges.
            const top = Math.min(0.15, walk / 3), open = stripped ? (bedded((a.s + b.s) / 2, way) ? bed : undefined) : well((a.s + b.s) / 2, way);
            band(a, b, way * half, way * (half + top), curb, curb, shade(stone, 1.04), [0, 1, 0]);
            if (open) {
              const inward: Vec3 = [from.left[0] * way, 0, from.left[1] * way], along: Vec3 = [from.along[0], 0, from.along[1]], back: Vec3 = [-from.along[0], 0, -from.along[1]], rim = shade(paving, 0.72);
              band(a, b, way * (half + top), way * wellNear, curb, curb, tone, [0, 1, 0]);
              band(a, b, way * wellNear, way * wellFar, curb - open.sink, curb - open.sink, shade(mulch, 0.85 + 0.3 * chance(Math.round(a.s * 7), way, seed + 3)), [0, 1, 0]);
              band(a, b, way * wellFar, way * edge, curb, curb, tone, [0, 1, 0]);
              band(a, b, way * wellNear, way * wellNear, curb - open.sink, curb, rim, inward);
              band(a, b, way * wellFar, way * wellFar, curb - open.sink, curb, rim, outward);
              if (stripped ? !bedded(a.s - 0.05, way) : Math.abs(a.s - (open.s - wellLong / 2)) < 1e-4) streets.face([across(a, way * wellNear, curb - open.sink), across(a, way * wellFar, curb - open.sink), across(a, way * wellFar, curb), across(a, way * wellNear, curb)], rim, along);
              if (stripped ? !bedded(b.s + 0.05, way) : Math.abs(b.s - (open.s + wellLong / 2)) < 1e-4) streets.face([across(b, way * wellNear, curb - open.sink), across(b, way * wellFar, curb - open.sink), across(b, way * wellFar, curb), across(b, way * wellNear, curb)], rim, back);
            } else {
              const slab = worn((a.s + b.s) / 2, way);
              if (slab && slab.wear === 1) {
                // A root under a slab lifts one corner of the square of paving next to the well: the corner by the
                // walk, where the root runs. The square stays stiff and tilts, hinged on its far joint and on the
                // curb, so only that corner stands proud; its two free edges show the thickness of the concrete.
                const end = slab.toward > 0 ? slab.from : slab.to, span = slab.to - slab.from, near = half + top;
                const rise = (place: Station): number => heave * Math.max(0, 1 - Math.abs(place.s - end) / span);
                const ra = rise(a), rb = rise(b), toLots: Vec3 = [from.left[0] * way, 0, from.left[1] * way], cutFace = shade(paving, 0.55), cutTop = shade(paving, 0.84);
                streets.face([across(a, way * near, curb), across(a, way * wellFar, curb + ra), across(b, way * wellFar, curb + rb), across(b, way * near, curb)], tone, [0, 1, 0]);
                band(a, b, way * wellFar, way * edge, curb, curb, tone, [0, 1, 0]);
                // The edge of the concrete is not a black slot: its upper part catches the light of the paving beside it,
                // and only the foot of it, down in the gap, is dark.
                streets.face([across(a, way * wellFar, curb), across(a, way * wellFar, curb + ra * 0.4), across(b, way * wellFar, curb + rb * 0.4), across(b, way * wellFar, curb)], cutFace, toLots);
                streets.face([across(a, way * wellFar, curb + ra * 0.4), across(a, way * wellFar, curb + ra), across(b, way * wellFar, curb + rb), across(b, way * wellFar, curb + rb * 0.4)], cutTop, toLots);
                const lip = Math.abs(a.s - end) < 1e-4 ? a : Math.abs(b.s - end) < 1e-4 ? b : undefined;
                if (lip) {
                  const faces: Vec3 = [-from.along[0] * slab.toward, 0, -from.along[1] * slab.toward], high = rise(lip);
                  streets.face([across(lip, way * near, curb), across(lip, way * wellFar, curb + high * 0.4), across(lip, way * wellFar, curb)], cutFace, faces);
                  streets.face([across(lip, way * near, curb), across(lip, way * wellFar, curb + high), across(lip, way * wellFar, curb + high * 0.4)], cutTop, faces);
                }
              } else if (slab && slab.wear === 3) {
                // A slab laid again is paler and plainer than those that have lain there for years.
                band(a, b, way * (half + top), way * edge, curb, curb, shade(paving, 1.22), [0, 1, 0]);
              } else band(a, b, way * (half + top), way * edge, curb, curb, tone, [0, 1, 0]);
            }
            if (curb > 0) band(a, b, way * half, way * half, 0, curb, stone, outward);
          }
        }
      }
      strip(k, way * edge, way * edge, walk > 0 ? curb : 0, -1.2, base, station => [station.left[0] * way, 0, station.left[1] * way]);
    }
    if (lines === 'double') for (const way of [1, -1]) strip(k, mid + way * 0.09, mid + way * 0.21, 0.012, 0.012, paint, up);
    else if (lines === 'dashed' && Math.floor(stations[k].s / 3) % 3 === 0) strip(k, mid - 0.06, mid + 0.06, 0.012, 0.012, paint, up);
  }

  // A cross street at each end (`cross`): the street's own half of it, level, as a street is where two meet on a
  // hill. Past the last lot the sidewalk turns the corner, round, and runs along the lots' side; the road goes on
  // through it to the cross street's asphalt, with a crosswalk painted where people cross and a line to stop at
  // before it.
  if (cross > 0) for (const [end, out, far] of [[stations[0], -1, 0], [stations[count - 1], 1, total]] as const) {
    const span = edge + plot, lip = walk > 0 ? curb : 0, round = Math.min(walk, 2.4), white: Rgb = [0.8, 0.8, 0.78];
    const o: Flat = [end.along[0] * out, end.along[1] * out], outward: Vec3 = [o[0], 0, o[1]], inward: Vec3 = [-o[0], 0, -o[1]];
    const at = (x: number, t: number, lift: number): Vec3 => [end.at[0] + end.left[0] * x + o[0] * t, end.y + lift, end.at[1] + end.left[1] * x + o[1] * t];
    const flat = (x0: number, x1: number, t0: number, t1: number, lift: number, color: Rgb): void => streets.face([at(x0, t0, lift), at(x1, t0, lift), at(x1, t1, lift), at(x0, t1, lift)], color, [0, 1, 0]);
    const dark = shade(asphalt, 0.94 + 0.12 * chance(far > 0 ? 91 : 90, 3, seed));
    flat(-half, half, 0, walk, 0, dark);
    flat(-span, span, walk, walk + cross, 0, dark);
    // Nothing is seen under it where the land falls away.
    streets.face([at(-span, walk + cross, 0), at(span, walk + cross, 0), at(span, walk + cross, -1.2), at(-span, walk + cross, -1.2)], base, outward);
    for (const way of [1, -1]) {
      const side: Vec3 = [end.left[0] * way, 0, end.left[1] * way], back: Vec3 = [-side[0], 0, -side[2]];
      streets.face([at(way * span, 0, lip), at(way * span, walk, lip), at(way * span, walk, -1.2), at(way * span, 0, -1.2)], base, side);
      streets.face([at(way * span, walk, 0), at(way * span, walk + cross, 0), at(way * span, walk + cross, -1.2), at(way * span, walk, -1.2)], base, side);
      streets.face([at(way * edge, 0, lip), at(way * span, 0, lip), at(way * span, 0, -1.2), at(way * edge, 0, -1.2)], base, inward);
      if (walk <= 0) continue;
      // The corner: paving out to a quarter circle, asphalt past it, and the curb's face between them.
      const tone = shade(paving, 0.95 + 0.1 * chance(far > 0 ? 7 : 8, way, seed)), steps = 12;
      const arc = (n: number): [number, number] => [half + round - round * Math.cos(n / steps * Math.PI / 2), walk - round + round * Math.sin(n / steps * Math.PI / 2)];
      if (walk - round > 1e-3) {
        flat(way * half, way * (half + round), 0, walk - round, lip, tone);
        if (lip > 0) streets.face([at(way * half, 0, 0), at(way * half, walk - round, 0), at(way * half, walk - round, lip), at(way * half, 0, lip)], stone, back);
      }
      flat(way * (half + round), way * span, 0, walk, lip, tone);
      if (lip > 0) streets.face([at(way * (half + round), walk, 0), at(way * span, walk, 0), at(way * span, walk, lip), at(way * (half + round), walk, lip)], stone, outward);
      for (let n = 0; n < steps; n++) {
        const [x0, t0] = arc(n), [x1, t1] = arc(n + 1);
        streets.face([at(way * (half + round), walk - round, lip), at(way * x0, t0, lip), at(way * x1, t1, lip)], tone, [0, 1, 0]);
        streets.face([at(way * half, walk, 0), at(way * x0, t0, 0), at(way * x1, t1, 0)], dark, [0, 1, 0]);
        if (lip > 0) {
          const mid = (n + 0.5) / steps * Math.PI / 2, faces: Vec3 = [-Math.cos(mid) * side[0] + Math.sin(mid) * o[0], 0, -Math.cos(mid) * side[2] + Math.sin(mid) * o[1]];
          streets.face([at(way * x0, t0, 0), at(way * x1, t1, 0), at(way * x1, t1, lip), at(way * x0, t0, lip)], stone, faces);
        }
      }
      // Scored across like the rest, every slab along the lots' side.
      for (let x = half + round + 1.5; x < span - 0.1; x += 1.5) flat(way * (x - 0.0055), way * (x + 0.0055), 0, walk, lip + 0.004, shade(paving, 0.8));
    }
    // The crosswalk: two lines across the road. And the line to stop at, on the side that drives up to it.
    if (walk >= 1.6) for (const t of [0.2, walk - 0.5]) flat(-half + 0.2, half - 0.2, t, t + 0.3, 0.012, white);
    if (total > 12) {
      const a = place(far - out * 1.3), b = place(far - out * 1.0), from = -out * 0.35, to = -out * (half - 0.15);
      streets.face([across(a, from, 0.012), across(a, to, 0.012), across(b, to, 0.012), across(b, from, 0.012)], white, [0, 1, 0]);
    }
  }

  // The lines in a sidewalk: a scored line across it every slab, a wider joint between one pour and the next,
  // none across a driveway's ramp, and at a tree's well only on the walking side of it.
  if (walk >= 1.2) for (const way of [1, -1]) for (let n = 1, far = 1.5; far < total - 0.1; far += 1.5, n++) {
    if (dropped(far, way)) continue;
    const pour = n % 4 === 0, thick = pour ? 0.022 : 0.011, a = place(far - thick / 2), b = place(far + thick / 2);
    const begin = (stripped ? bedded(far, way) : well(far, way)) ? wellFar : half + Math.min(0.15, walk / 3);
    streets.face([across(a, way * begin, curb + 0.004), across(a, way * edge, curb + 0.004), across(b, way * edge, curb + 0.004), across(b, way * begin, curb + 0.004)], shade(paving, pour ? 0.6 : 0.8), [0, 1, 0]);
  }

  // And one line along it, so that the paving lies in squares, as a sidewalk is scored when it is poured: from one
  // line across to the next, not through a driveway's ramp, a tree's well or its strip, or a slab a root has moved.
  if (walk >= 2.2) for (const way of [1, -1]) for (let far = 1.5; far < total - 0.1; far += 1.5) {
    const middle = far - 0.75, inner = half + Math.min(0.15, walk / 3), at = (inner + edge) / 2;
    if (dropped(far - 1.5, way) || dropped(middle, way) || dropped(far, way) || well(far - 1.4, way) || well(middle, way) || well(far - 0.1, way) || (stripped && at < wellFar + 0.05) || worn(middle, way)) continue;
    const a = place(far - 1.5), b = place(far);
    streets.face([across(a, way * (at - 0.0055), curb + 0.004), across(a, way * (at + 0.0055), curb + 0.004), across(b, way * (at + 0.0055), curb + 0.004), across(b, way * (at - 0.0055), curb + 0.004)], shade(paving, 0.8), [0, 1, 0]);
  }

  // In a well the soil is not level: it dips at the trunk, where the roots stand out of it, and rises in a low
  // ring round that; it is darker close in, where the tree shades it, and leaves lie on it. By a worn slab: the crack a lifted corner has run, or the marks of its repair.
  if (welled) for (const one of planted) {
    const middle = (wellNear + wellFar) / 2, low = curb - one.sink, key = Math.round(one.s * 10), near = half + Math.min(0.15, walk / 3);
    const spot = (far: number, offset: number, lift: number): Vec3 => across(place(far), one.way * offset, lift);
    const rings = [[0.2, 0.006, 0.72], [0.36, 0.014, 0.9], [0.52, 0.004, 1.05]], sides = 10;
    const ring = (n: number, turn: number): Vec3 => {
      const [reach, lift] = n < 0 ? [0, 0.002] : rings[n], lumpy = 0.85 + 0.3 * chance(key + Math.round(turn * 7), n + 5, seed + 26);
      return spot(one.s + Math.cos(turn) * reach * lumpy * 1.08, middle + Math.sin(turn) * reach * lumpy * 0.92, low + lift);
    };
    for (let n = 0; n < rings.length; n++) for (let k = 0; k < sides; k++) {
      const t0 = k / sides * Math.PI * 2, t1 = (k + 1) / sides * Math.PI * 2;
      streets.face([ring(n - 1, t0), ring(n, t0), ring(n, t1), ring(n - 1, t1)], shade(mulch, rings[n][2] * (0.92 + 0.16 * chance(key + k, n, seed + 27))), [0, 1, 0]);
    }
    // Beyond the ring the soil is in patches, some raked, some trodden, each a little higher or lower and its own
    // shade; and bark and small stones lie on it.
    const cols = 7, lines = 5, wide = wellFar - wellNear;
    const knot = (i: number, j: number): Vec3 => {
      const rim = i === 0 || i === cols || j === 0 || j === lines;
      const along = (i / cols - 0.5) * wellLong + (rim ? 0 : (chance(key + i * 13 + j, 31, seed + 28) - 0.5) * 0.09);
      const over = wellNear + j / lines * wide + (rim ? 0 : (chance(key + i * 13 + j, 32, seed + 28) - 0.5) * 0.09);
      return spot(one.s + along, over, low + 0.0006 + (rim ? 0 : 0.003 * chance(key + i * 13 + j, 33, seed + 28)));
    };
    for (let i = 0; i < cols; i++) for (let j = 0; j < lines; j++) {
      const along = ((i + 0.5) / cols - 0.5) * wellLong, over = wellNear + (j + 0.5) / lines * wide;
      if (Math.hypot(along / 1.08, (over - middle) / 0.92) < 0.5) continue;
      streets.face([knot(i, j), knot(i, j + 1), knot(i + 1, j + 1), knot(i + 1, j)], shade(mulch, 0.8 + 0.34 * chance(key + i * 7 + j, 34, seed + 28)), [0, 1, 0]);
    }
    for (let n = 0; n < 44; n++) {
      const along = (chance(key + n, 41, seed + 29) - 0.5) * (wellLong - 0.1), over = wellNear + 0.05 + chance(key + n, 42, seed + 29) * (wide - 0.1);
      const sort = chance(key + n, 43, seed + 29), turn = chance(key + n, 44, seed + 29) * Math.PI, long = (sort < 0.7 ? 0.012 + 0.022 * chance(key + n, 45, seed + 29) : 0.007 + 0.008 * chance(key + n, 45, seed + 29)), across2 = long * (sort < 0.7 ? 0.38 : 0.8);
      const away = Math.hypot(along / 1.08, (over - middle) / 0.92), lift = low + 0.0055 + (away < 0.52 ? 0.012 : 0);
      const c = Math.cos(turn), d = Math.sin(turn), at = (u: number, v: number): Vec3 => spot(one.s + along + c * u - d * v, over + d * u + c * v, lift);
      // Seven in ten are chips of bark, the rest small stones, grey.
      streets.face([at(-long, -across2 * 0.6), at(-long * 0.7, across2), at(long, across2 * 0.7), at(long * 0.8, -across2)], sort < 0.7 ? shade(mulch, 0.55 + 0.9 * chance(key + n, 46, seed + 29)) : shade(paving, 0.36 + 0.3 * chance(key + n, 46, seed + 29)), [0, 1, 0]);
    }
    // A leaf: a small pointed shape lying its own way.
    for (let n = 0; n < 26; n++) {
      const along = (chance(key + n, one.way, seed + 21) - 0.5) * (wellLong - 0.14), over = wellNear + 0.07 + chance(key + n, one.way, seed + 22) * (wellFar - wellNear - 0.14);
      const kind = chance(key + n, one.way, seed + 23), turn = chance(key + n, one.way, seed + 24) * Math.PI, long = 0.022 + 0.02 * kind, wide = long * 0.45;
      const away = Math.hypot(along / 1.08, (over - middle) / 0.92), lift = low + 0.004 + (away < 0.52 ? 0.016 : 0);
      const c = Math.cos(turn), d = Math.sin(turn), at = (u: number, v: number): Vec3 => spot(one.s + along + c * u - d * v, over + d * u + c * v, lift);
      streets.face([at(-long, 0), at(0, wide), at(long, 0), at(0, -wide)], kind < 0.55 ? shade(dry, 0.4 + 0.3 * kind) : shade(mulch, 1.3 + 0.4 * kind), [0, 1, 0]);
    }
    if (one.wear === 0) continue;
    const end = one.toward > 0 ? one.from : one.to, span = one.to - one.from, other = one.toward > 0 ? one.to : one.from;
    // (`thins`: it narrows to a hair at its far end, as a crack does where it has not yet run on.)
    const line = (points: [number, number, number][], wide: number, color: Rgb, thins = false): void => {
      for (let n = 0; n + 1 < points.length; n++) {
        const [s0, o0, h0] = points[n], [s1, o1, h1] = points[n + 1], run = Math.hypot(s1 - s0, o1 - o0) || 1, us = -(o1 - o0) / run / 2, uo = (s1 - s0) / run / 2;
        const w0 = wide * (thins ? 1 - 0.85 * n / (points.length - 1) : 1), w1 = wide * (thins ? 1 - 0.85 * (n + 1) / (points.length - 1) : 1);
        streets.face([spot(s0 - us * w0, o0 - uo * w0, h0), spot(s0 + us * w0, o0 + uo * w0, h0), spot(s1 + us * w1, o1 + uo * w1, h1), spot(s1 - us * w1, o1 - uo * w1, h1)], thins ? shade(color, 1 + 0.45 * n / (points.length - 1)) : color, [0, 1, 0]);
      }
    };
    if (one.wear === 3) {
      // A slab laid again has fresh, sharp joints all round it.
      for (const far of [one.from, one.to]) line([[far, near, curb + 0.005], [far, edge, curb + 0.005]], 0.016, shade(paving, 0.62));
      continue;
    }
    if (one.wear === 1) {
      // Lifted by one corner, the square has broken from that corner's neighbours: a crack from the corner of
      // the well at the curb to the far joint at the walk, the line the lifted piece hinges on. And a finer one
      // runs on from the lifted corner over the next square toward the lots.
      const steps = 6, hinge: [number, number, number][] = [], onward: [number, number, number][] = [];
      for (let n = 0; n <= steps; n++) {
        const t = n / steps, stray = n > 0 && n < steps ? 0.05 * (chance(key + n, one.way, seed + 31) - 0.5) : 0;
        const far = end + (other - end) * t + stray * one.toward, offset = near + 0.02 + (wellFar - near - 0.02) * t + stray;
        hinge.push([far, offset, curb + 0.004 + heave * Math.max(0, 1 - Math.abs(far - end) / span) * Math.min(1, Math.max(0, (offset - near) / (wellFar - near)))]);
        onward.push([end + one.toward * (0.04 + 0.34 * t + (n > 0 ? 0.06 * (chance(key + n, one.way, seed + 32) - 0.5) : 0)), wellFar + 0.012 + (edge - wellFar) * 0.7 * t, curb + 0.004]);
      }
      line(hinge, 0.007, shade(paving, 0.5));
      line(onward, 0.007, shade(paving, 0.55), true);
    } else {
      // A lip that was ground down: a pale wedge where the corner stood up, widest at the corner, and across it
      // the fine marks of the cut.
      const reach = Math.min(0.38, span * 0.6), corner = curb + 0.003;
      streets.face([spot(end, near + (wellFar - near) * 0.35, corner), spot(end, wellFar, corner), spot(end + one.toward * reach, wellFar, corner)], shade(paving, 1.2), [0, 1, 0]);
      for (let n = 1; n <= 5; n++) {
        const t = n / 6, far = end + one.toward * reach * t, inside = wellFar - (wellFar - near) * 0.65 * (1 - t);
        line([[far, inside + 0.01, corner + 0.002], [far, wellFar - 0.01, corner + 0.002]], 0.005, shade(paving, 1.02));
      }
    }
  }

  // Under each lot a level slab, down into the hill: a lot is a step above the one below it. It begins at the
  // house's front wall: the ground in front of that is the row's, and leans to meet the sidewalk.
  for (const one of lots) {
    const low = Math.min(...one.corners.map(([x, z]) => Math.min(natural(x, z), heightAt(x, z))), one.y - sink) - 0.8;
    const share = Math.min(1, Math.max(0, (plot - behind - stood) / plot)), [a, b, c, d] = one.corners;
    const under: Flat[] = [[a[0] + (d[0] - a[0]) * share, a[1] + (d[1] - a[1]) * share], [b[0] + (c[0] - b[0]) * share, b[1] + (c[1] - b[1]) * share], c, d];
    const top = under.map(([x, z]): Vec3 => [x, one.y - 0.03, z]), foot = under.map(([x, z]): Vec3 => [x, low, z]);
    streets.face(top, yard, [0, 1, 0]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4, out: Vec3 = [(top[i][0] + top[j][0]) / 2 - one.middle[0], 0, (top[i][2] + top[j][2]) / 2 - one.middle[1]];
      streets.face([foot[i], foot[j], top[j], top[i]], base, out);
    }
  }

  // With `build lots` the city stands no houses: a row of the scene's own does, from the lots.
  const none = { kind: 'merge', geometries: [] as unknown[] };
  const sites: Sites = { points: lots.map((one, index) => {
    const from = one.deep / 2 - behind - stood / 2;
    return {
      position: [one.middle[0] + one.out[0] * from, one.y, one.middle[1] + one.out[1] * from], side: [one.out[0], 0, one.out[1]],
      attributes: { seed: own(index, 1), width: round(Math.max(2, one.width - gap)), depth: round(stood), station: round(one.station), way: one.way, height: round(one.y), slope: round(one.slope) },
    };
  }) };

  // Places along the street, for a scene to stand things at: trees and lamps in the sidewalk by the curb, and cars
  // at the curb in some of the spaces.
  const trees: Sites = { points: [] }, lamps: Sites = { points: [] }, parking: Sites = { points: [] };
  const at = (s: number): Station => stations[Math.min(count - 1, Math.max(0, Math.round(s / total * (count - 1))))];
  const tilt = (s: number): number => { const a = at(Math.max(0, s - 2)), b = at(Math.min(total, s + 2)); return (b.y - a.y) / Math.max(1e-9, b.s - a.s); };
  const inside = (place: Vec3): boolean => Math.abs(place[0]) < width / 2 - 1 && Math.abs(place[2]) < depth / 2 - 1;
  if (walk >= 1.2) {
    for (const way of [1, -1]) {
      // A tree stands in the soil of its well.
      for (const one of planted) if (one.way === way) {
        const position = across(place(one.s), way * (welled ? (wellNear + wellFar) / 2 : half + Math.min(0.9, walk / 2)), welled ? curb - one.sink : curb);
        // Where its root runs under a slab, which way that is, for the tree to turn its strongest root to.
        const stood = place(one.s), aims = one.wear > 0 ? { heading: round(Math.atan2(stood.along[1] * one.toward * wellLong / 2 + stood.left[1] * way * (wellFar - wellNear) * 0.42, stood.along[0] * one.toward * wellLong / 2 + stood.left[0] * way * (wellFar - wellNear) * 0.42)) } : {};
        trees.points.push({ position, attributes: { seed: own(Math.round(one.s * 10), 2 + way), station: round(one.s), way, wear: one.wear, root: one.toward, ...aims } });
      }
      if (lampsApart > 0) for (let s = lampsApart * (way > 0 ? 0.25 : 0.75); s < total; s += lampsApart) {
        // A lamp does not stand in a tree's well: it is a step past it.
        const clear = planted.some(one => one.way === way && Math.abs(one.s - s) < wellLong / 2 + 0.5) ? s + wellLong / 2 + 0.8 : s;
        const station = place(clear), position = across(station, way * (half + 0.45), bedded(clear, way) ? curb - soil : curb);
        if (inside(position) && !dropped(s, way)) lamps.points.push({ position, tangent: [station.along[0] * way, 0, station.along[1] * way], side: [-station.left[0] * way, 0, -station.left[1] * way], attributes: { seed: own(lamps.points.length, 5 + way), station: round(s), way } });
      }
    }
  }
  if (cars > 0 && park >= 1.6) {
    for (const way of [1, -1].filter(side => parkedOn[side])) for (let n = 0, s = 5; s < total - 5; s += 6.1, n++) {
      if (chance(n, way, seed + 5) >= cars) continue;
      const station = at(s), position = across(station, way * (half - Math.max(1.08, park / 2)), 0), slope = tilt(s), length = Math.hypot(1, slope);
      // A car keeps to the right: on the left of the route it faces back down it.
      // No one parks across a driveway.
      if (inside(position) && !dropped(s - 2.2, way) && !dropped(s, way) && !dropped(s + 2.2, way)) parking.points.push({ position, tangent: [-way * station.along[0] / length, -way * slope / length, -way * station.along[1] / length], side: [way * station.along[1], 0, -way * station.along[0]], attributes: { seed: own(n, 8 + way), station: round(s), way, slope: round(slope) } });
    }
  }

  return {
    land: { ...made(land), surface: 'grass' } as Made, streets: made(streets), ...(build === 'lots' ? { houses: none, glass: none, yards: none } : { houses: built.geometry, glass: built.glass, yards: built.ground }), lots: build === 'lots' ? places : { points: places.points }, sites, trees, lamps, parking,
    grid: { extent: [-width / 2, -depth / 2, width / 2, depth / 2], columns, rows, heights },
    route: { primitive: 'curve', vertices: stations.map((station): Vec3 => [station.at[0], station.y, station.at[1]]) },
  };
}
