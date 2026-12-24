import { buildingKinds, evaluateRow, rowChoices, rowDefaults, rowKinds } from '@constructive-3d/buildings';
import { type ContextValues } from '@constructive-3d/core';
import { chance, groundOf, type Made, made, Mesh, type PartKinds, type Places, type Props, type Rgb, setUp, shade, type Vec3 } from '@constructive-3d/kit';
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
      lot: 8, plot: 25, house: 13, gap: 0.3, variety: 8, floors: 0, cell: 2, trees: 16, lamps: 32, cars: 0.5, neat: 1, crown: 0.018, worn: 0.35, mains: 0, around: 0, hills: 0, districts: 0, outskirts: 0, vacant: 0, shops: 0, flats: 0, families: 0, gardens: 0, near: 120, far: 420, seed: 1,
    },
    choices: { plan: 'switchback' },
  },
  crescent: {
    about: 'A street that crosses a slope in one long curve, houses on both sides.',
    numbers: {
      width: 240, depth: 150, fall: 14, rise: 5, long: 130, runs: 1, run: 0, apart: 0, bow: 34, road: 6.4, park: 2.3, walk: 2.6, curb: 0.15, grade: 0.13, bank: 9, cross: 0,
      lot: 8, plot: 28, house: 13, gap: 0.3, variety: 8, floors: 0, cell: 2, trees: 16, lamps: 32, cars: 0.5, neat: 1, crown: 0.018, worn: 0.35, mains: 0, around: 0, hills: 0, districts: 0, outskirts: 0, vacant: 0, shops: 0, flats: 0, families: 0, gardens: 0, near: 120, far: 420, seed: 1,
    },
    choices: { plan: 'crescent' },
  },
  climb: {
    about: 'A street straight up a steep hill, each house a step above the one below it.',
    numbers: {
      width: 150, depth: 220, fall: 34, rise: 4, long: 150, runs: 1, run: 0, apart: 0, bow: 0, road: 6.4, park: 2.3, walk: 2.6, curb: 0.15, grade: 0.18, bank: 9, cross: 0,
      lot: 8, plot: 28, house: 13, gap: 0, variety: 8, floors: 0, cell: 2, trees: 16, lamps: 32, cars: 0.5, neat: 1, crown: 0.018, worn: 0.35, mains: 0, around: 0, hills: 0, districts: 0, outskirts: 0, vacant: 0, shops: 0, flats: 0, families: 0, gardens: 0, near: 120, far: 420, seed: 1,
    },
    choices: { plan: 'climb' },
  },
  grid: {
    about: 'Blocks of houses on a hill: streets straight up it, `apart` from one to the next, and cross streets every `run`, with a junction wherever two meet.',
    numbers: {
      width: 240, depth: 298, fall: 36, rise: 3, long: 160, runs: 3, run: 112.2, apart: 72.2, bow: 0, road: 6.4, park: 2.3, walk: 2.6, curb: 0.15, grade: 0.18, bank: 9, cross: 0,
      lot: 8, plot: 28, house: 13, gap: 0, variety: 8, floors: 0, cell: 2, trees: 16, lamps: 32, cars: 0.5, neat: 1, crown: 0.018, worn: 0.35, mains: 0, around: 4000, hills: 0, districts: 0, outskirts: 340, vacant: 0.02, shops: 0.3, flats: 0.3, families: 0.7, gardens: 0.45, near: 120, far: 420, seed: 1,
    },
    choices: { plan: 'grid' },
  },
  quarter: {
    about: 'A quarter of a town that grew: a curving avenue across the slope, a street that crosses it, one that ends at it, and a curved street that joins those two.',
    numbers: {
      width: 300, depth: 280, fall: 22, rise: 4, long: 150, runs: 1, run: 0, apart: 0, bow: 0, road: 6.4, park: 2.3, walk: 2.6, curb: 0.15, grade: 0.16, bank: 9, cross: 0,
      lot: 8, plot: 28, house: 13, gap: 0, variety: 8, floors: 0, cell: 2, trees: 16, lamps: 32, cars: 0.5, neat: 1, crown: 0.018, worn: 0.35, mains: 0, around: 4000, hills: 0, districts: 0, outskirts: 340, vacant: 0.02, shops: 0.3, flats: 0.3, families: 0.7, gardens: 0.45, near: 120, far: 420, seed: 1,
    },
    choices: { plan: 'quarter' },
  },
};

export const cityChoices = {
  plan: ['switchback', 'crescent', 'climb', 'grid', 'quarter'], sides: ['both', 'left', 'right'], lines: ['double', 'dashed', 'none'], parking: ['both', 'left', 'right', 'none'],
  detail: ['lod', 'full', 'panels', 'mass'], land: ['hill', 'none'], planting: ['wells', 'strip'], build: ['houses', 'lots'],
  crossing: ['lines', 'ladder', 'bars', 'none'], control: ['stops', 'signals', 'mains', 'none'], signalSide: ['far', 'near'],
} as const;
/**
 * What the ground of a street is made of, as the number its corners carry in the mesh's `finishes`: asphalt, concrete
 * (sidewalk, curb and gutter), and road paint. A corner of paint may add up to 0.9: how far across its stripe it is.
 */
export const STREET_FINISH = { asphalt: 12, concrete: 13, paint: 14 } as const;
export const cityColors = { grass: '#6f8552', dry: '#9a9460', earth: '#7d6a52', asphalt: '#3d3f43', paving: '#b4b0a6', curbstone: '#9d9a92', line: '#e0a92a', base: '#a39d92', yard: '#aaa59b', stripe: '#cccbc6', tactile: '#c9a534' };

type Flat = [number, number];
/** A place along the route: where it is, which way the road goes there, its left, how far along, and how high. */
interface Station { at: Flat; along: Flat; left: Flat; s: number; y: number }
/** A street as it was asked for: its path, how wide its road and its sidewalks are, and its name. */
interface Asked { path: Flat[]; road: number; walk: number; name: string; rank?: StreetRank }
/** A piece of street between two ends, each the edge of the land (-1) or a junction: its widths, its stations, and its place among the pieces. */
interface Road { index: number; route: number; name: string; half: number; walk: number; edge: number; stations: Station[]; total: number; ends: [number, number]; /** Its middle line with the corners cut finer, a point for each station: what its paint is laid along. */ soft: Flat[] }
/** A way into a junction: the piece of street, which end of it, the way it leaves, how far out it is cut square, and its widths. */
interface Arm { route: number; road: number; end: 0 | 1; out: Flat; turn: number; cut: number; half: number; walk: number; edge: number; name: string }
/** A junction: where streets meet, level, with its ways in in order round it. */
interface Junction { at: Flat; y: number; arms: Arm[]; reach: number }
/** A lot: its middle, the way its front looks, the way along its front, its size, the height it is level at, and its corners. */
interface Lot { middle: Flat; out: Flat; along: Flat; width: number; deep: number; y: number; corners: Flat[]; station: number; way: number; slope: number; lean: number; road: number }

/** Places that carry data: each point has `attributes`, for `copy` and `attributeSet` to read. */
export type Sites = { points: (Places['points'][number] & { attributes: Record<string, number> })[] };

/** The heights of a city's country (`country`): no finer than this many units apart, and no more of them than this each way. */
export const COUNTRY_FINE = 20, COUNTRY_MOST = 385;

export interface BuiltCity {
  land: Made; streets: Made; outskirts: Made;
  /** A sheet over each wall of the outskirts' houses, where a renderer draws their windows, lit after dark. */
  outskirtsWindows: Made; houses: unknown; glass: unknown; yards: unknown; lots: Sites; sites: Sites; trees: Sites; lamps: Sites; parking: Sites;
  curbs: Sites; junctions: Sites; signs: Sites; names: Sites; signals: Sites; shoplights: Sites; hydrants: Sites; drains: Sites; covers: Sites; gardenTrees: Sites;
  grid: { extent: readonly [number, number, number, number]; columns: number; rows: number; heights: number[] };
  /** The heights of all its land: the town's own and the country `around` it, as far as that goes. */
  country: { extent: readonly [number, number, number, number]; columns: number; rows: number; heights: number[] };
  route: { primitive: 'curve'; vertices: Vec3[] }; pieces: { primitive: 'curve'; vertices: Vec3[] }[];
}

/** A lamp stands this far along the curb from a street tree where it can: past the reach of the tree's crown. */
export const LAMP_CLEAR = 5;
/** No street tree of the city's own planting stands within this far of a signal: its crown would hide the lights from those they are for. */
export const SIGNAL_CLEAR = 5;
/**
 * Where the signal of one way into a junction stands, and how it is turned. With `far` it is across the junction
 * from that way in, where one who waits at the line looks: at the start of the street that carries on (the way out
 * within half a right angle of straight across), on the right of who drives into it, its lights turned back across
 * the junction and its arm over the lanes they leave by. A way in that ends on another street has nothing across
 * from it, and its signal stands at its own corner, on the right of who drives up; as every signal does without `far`.
 * `on` is the way it stands beside and `side` which side of it, `tangent` the way its lights face and `reach` its arm's.
 */
const signalStand = (arms: readonly Arm[], arm: Arm, far: boolean): { on: Arm; side: Flat; tangent: Flat; reach: Flat } => {
  const facing = (other: Arm): number => Math.cos(other.turn - arm.turn), rest = arms.filter(other => other !== arm);
  const over = far && rest.length ? rest.reduce((a, b) => (facing(b) < facing(a) ? b : a)) : undefined;
  if (over && facing(over) <= -Math.SQRT1_2) return { on: over, side: [-over.out[1], over.out[0]], tangent: [-over.out[0], -over.out[1]], reach: [over.out[1], -over.out[0]] };
  return { on: arm, side: [arm.out[1], -arm.out[0]], tangent: [arm.out[0], arm.out[1]], reach: [-arm.out[1], arm.out[0]] };
};
/** How far along the way it stands beside a signal is, from the middle of its junction, and how far to the side. */
const signalSet = (on: Arm): [number, number] => [on.cut + 0.7, on.half + (on.walk > 0 ? 0.55 : 0.8)];
/** Along a main street shops come in runs this long: a few doors together, then perhaps houses again. */
export const SHOP_RUN = 30;
/**
 * What a street can be said to be: a main street (the shopping street of a neighbourhood), an ordinary one (where
 * people live), or a quiet one; and two more that are busier than a main street: an arterial, which carries the
 * town's traffic, and a street of downtown.
 */
export const STREET_RANKS = ['main', 'plain', 'quiet', 'arterial', 'downtown'] as const;
export type StreetRank = typeof STREET_RANKS[number];
/**
 * What being a street of a rank comes to, all of it together: how far apart its lamps are (`lamps`, as a share of
 * the town's), how many of its runs of lots are shops where the town has any (`shops` times the town's `shops`,
 * and no more than `most`), how many floors its shops and flats have (`floors`, from and to), how many of its
 * other lots are flats of that height and not houses (`flats`), and whether `control mains` gives its junctions
 * signals (`signals`). A scene changes any of them for any rank with `classes`.
 */
export interface StreetClass { lamps: number; shops: number; most: number; floors: readonly [number, number]; flats: number; signals: number }
export const STREET_CLASSES: Readonly<Record<StreetRank, StreetClass>> = {
  main: { lamps: 0.5, shops: 2, most: 0.85, floors: [3, 3], flats: 0, signals: 1 },
  plain: { lamps: 1, shops: 0, most: 0, floors: [3, 3], flats: 0, signals: 0 },
  quiet: { lamps: 1, shops: 0, most: 0, floors: [3, 3], flats: 0, signals: 0 },
  arterial: { lamps: 0.5, shops: 1.5, most: 0.7, floors: [3, 4], flats: 0.6, signals: 1 },
  downtown: { lamps: 0.4, shops: 4, most: 1, floors: [4, 6], flats: 1, signals: 1 },
};
/** A main street has a lamp this much as far apart as an ordinary one. (A quiet street has its lamps on one side only.) */
export const MAIN_LAMPS = STREET_CLASSES.main.lamps;
/** Where a street comes to a crossing its corner has a lamp, and the street's own lamps on that side begin this far from the corner. */
export const CORNER_LAMP_KEEPS = 12;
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

/** A path with its corners cut, three times over: every corner becomes a short curve. */
function rounded(path: readonly Flat[], passes = 3): Flat[] {
  let line = [...path];
  for (let pass = 0; pass < passes; pass++) {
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

/**
 * `count` points evenly along a path whose corners are cut twice more. After three cuts a corner is still eight
 * short straights, and a painted line along it shows each of them; after five it is thirty-two, none turning by
 * more than a degree or two. A street is laid out and built along the path as it was (so a town is the same town);
 * its paint is laid along this one, which is nowhere more than a finger's width from it.
 */
function eased(path: readonly Flat[], count: number): Flat[] {
  const fine = rounded(path, 2), lengths = measured(fine), total = lengths[lengths.length - 1];
  return Array.from({ length: count }, (_, k) => (k === 0 ? fine[0] : k === count - 1 ? fine[fine.length - 1] : along(fine, lengths, total * k / (count - 1))));
}

/** How far along a path each of its points is. */
function measured(path: readonly Flat[]): number[] {
  const lengths = [0];
  for (let i = 1; i < path.length; i++) lengths.push(lengths[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]));
  return lengths;
}

/** The place a distance along a path. */
function along(path: readonly Flat[], lengths: readonly number[], s: number): Flat {
  let k = 0;
  while (k < path.length - 2 && lengths[k + 1] < s) k++;
  const t = Math.min(1, Math.max(0, (s - lengths[k]) / Math.max(1e-9, lengths[k + 1] - lengths[k])));
  return [path[k][0] + (path[k + 1][0] - path[k][0]) * t, path[k][1] + (path[k + 1][1] - path[k][1]) * t];
}

/** The part of a path between two distances along it. */
function between(path: readonly Flat[], lengths: readonly number[], from: number, to: number): Flat[] {
  const out: Flat[] = [along(path, lengths, from)];
  for (let k = 0; k < path.length; k++) if (lengths[k] > from + 1e-6 && lengths[k] < to - 1e-6) out.push(path[k]);
  out.push(along(path, lengths, to));
  return out;
}

/**
 * Streets as a network. Where two cross, or one ends on another, is a junction; each street is cut at its
 * junctions into pieces. A short end left over past a junction, where a street was drawn a little through another,
 * is dropped.
 */
function network(paths: readonly (readonly Flat[])[]): { nodes: Flat[]; pieces: { street: number; from: number; to: number; ends: [number, number] }[] } {
  const nodes: Flat[] = [], hits: { s: number; node: number }[][] = paths.map((): { s: number; node: number }[] => []), lengths = paths.map(measured);
  const nodeAt = (place: Flat): number => {
    const found = nodes.findIndex(node => Math.hypot(node[0] - place[0], node[1] - place[1]) < 2);
    return found >= 0 ? found : nodes.push(place) - 1;
  };
  const hit = (street: number, s: number, node: number): void => { if (!hits[street].some(one => one.node === node)) hits[street].push({ s, node }); };
  for (let i = 0; i < paths.length; i++) for (let j = i + 1; j < paths.length; j++) {
    const p = paths[i], q = paths[j];
    for (let a = 0; a + 1 < p.length; a++) for (let b = 0; b + 1 < q.length; b++) {
      const [p1, p2, q1, q2] = [p[a], p[a + 1], q[b], q[b + 1]];
      if (Math.max(p1[0], p2[0]) < Math.min(q1[0], q2[0]) || Math.max(q1[0], q2[0]) < Math.min(p1[0], p2[0]) || Math.max(p1[1], p2[1]) < Math.min(q1[1], q2[1]) || Math.max(q1[1], q2[1]) < Math.min(p1[1], p2[1])) continue;
      const rx = p2[0] - p1[0], rz = p2[1] - p1[1], sx = q2[0] - q1[0], sz = q2[1] - q1[1], d = rx * sz - rz * sx;
      if (Math.abs(d) < 1e-9) continue;
      const t = ((q1[0] - p1[0]) * sz - (q1[1] - p1[1]) * sx) / d, u = ((q1[0] - p1[0]) * rz - (q1[1] - p1[1]) * rx) / d;
      if (t < 0 || t > 1 || u < 0 || u > 1) continue;
      const node = nodeAt([p1[0] + rx * t, p1[1] + rz * t]);
      hit(i, lengths[i][a] + t * Math.hypot(rx, rz), node);
      hit(j, lengths[j][b] + u * Math.hypot(sx, sz), node);
    }
  }
  // A street that ends on another, or close by it, meets it there.
  for (let i = 0; i < paths.length; i++) for (const end of [0, 1]) {
    const p = paths[i], [x, z] = p[end ? p.length - 1 : 0];
    for (let j = 0; j < paths.length; j++) {
      if (j === i) continue;
      const q = paths[j];
      let least = Infinity, where = 0, place: Flat = [0, 0];
      for (let b = 0; b + 1 < q.length; b++) {
        const sx = q[b + 1][0] - q[b][0], sz = q[b + 1][1] - q[b][1], long = sx * sx + sz * sz || 1, u = Math.min(1, Math.max(0, ((x - q[b][0]) * sx + (z - q[b][1]) * sz) / long));
        const at: Flat = [q[b][0] + sx * u, q[b][1] + sz * u], away = Math.hypot(at[0] - x, at[1] - z);
        if (away < least) { least = away; where = lengths[j][b] + u * Math.sqrt(long); place = at; }
      }
      if (least > 1.5) continue;
      const node = nodeAt(place);
      hit(i, end ? lengths[i][p.length - 1] : 0, node);
      hit(j, where, node);
    }
  }
  const pieces: { street: number; from: number; to: number; ends: [number, number] }[] = [];
  paths.forEach((p, street) => {
    const total = lengths[street][p.length - 1], marks = [...hits[street]].sort((a, b) => a.s - b.s);
    const stops = [...(marks.length && marks[0].s < 14 ? [] : [{ s: 0, node: -1 }]), ...marks, ...(marks.length && total - marks[marks.length - 1].s < 14 ? [] : [{ s: total, node: -1 }])];
    for (let k = 0; k + 1 < stops.length; k++) if (stops[k + 1].s - stops[k].s > 1e-6) pieces.push({ street, from: stops[k].s, to: stops[k + 1].s, ends: [stops[k].node, stops[k + 1].node] });
  });
  return { nodes, pieces };
}

/**
 * How two ways into a junction meet, the second the next round from the first: the angle between them, and what
 * lies between. Less than a straight line apart, a `corner` of sidewalk: `curbA` and `curbB` are how far out along
 * each its curb meets the other's, and `backA` and `backB` the same for the backs of their sidewalks. About a
 * straight line apart, the sidewalk runs `straight` on from one to the other. More, they are the `outside` of a bend.
 */
function meeting(a: Arm, b: Arm): { angle: number; kind: 'corner' | 'straight' | 'outside'; curbA: number; curbB: number; backA: number; backB: number } {
  const whole = 2 * Math.PI, angle = (((b.turn - a.turn) % whole) + whole) % whole || whole, sin = Math.sin(angle), cos = Math.cos(angle);
  const kind = angle < Math.PI - 0.18 ? 'corner' : angle <= Math.PI + 0.18 ? 'straight' : 'outside', over = Math.abs(sin) < 1e-6 ? 1e-6 : sin;
  return { angle, kind, curbA: (b.half + a.half * cos) / over, curbB: (a.half + b.half * cos) / over, backA: (b.edge + a.edge * cos) / over, backB: (a.edge + b.edge * cos) / over };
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
  const runs = Math.round(read('runs', 1, 48)), run = read('run', 0, 2000), apart = read('apart', 0, 1000), bow = read('bow', -1000, 1000);
  const road = read('road', 3, 40), park = read('park', 0, 6), walk = read('walk', 0, 12), curb = read('curb', 0, 0.4), grade = read('grade', 0.01, 0.5), bank = read('bank', 0.5, 100), cross = read('cross', 0, 40);
  const lot = read('lot', 4, 60), plot = read('plot', 6, 120), house = read('house', 3, 100), gap = read('gap', 0, 20), variety = Math.round(read('variety', 1, 32));
  const floors = Math.round(read('floors', 0, 60)), cell = read('cell', 0.25, 50), treesApart = read('trees', 0, 500), lampsEvery = read('lamps', 0, 500), mains = read('mains', 0, 0.5), cars = read('cars', 0, 1), untidy = 1 - read('neat', 0, 1), crown = read('crown', 0, 0.05), paintWear = read('worn', 0, 1), around = read('around', 0, 100000), hills = read('hills', 0, 3000), districts = Math.round(read('districts', 0, 24)), outskirts = read('outskirts', 0, 5000), banks = true;
  const vacant = read('vacant', 0, 0.9), shops = read('shops', 0, 1), flats = read('flats', 0, 1), families = read('families', 0, 1), gardens = read('gardens', 0, 1);
  const near = read('near', 1, 100000), far = read('far', 2, 1000000), seed = Math.round(read('seed', -1000000, 1000000));
  const plan = pick('plan', cityChoices.plan), sides = pick('sides', cityChoices.sides), lines = pick('lines', cityChoices.lines), parked = pick('parking', cityChoices.parking), detail = pick('detail', cityChoices.detail), planting = pick('planting', cityChoices.planting), build = pick('build', cityChoices.build), crossing = pick('crossing', cityChoices.crossing), control = pick('control', cityChoices.control), signalSide = pick('signalSide', cityChoices.signalSide);
  const columns = Math.round(width / cell) + 1, rows = Math.round(depth / cell) + 1;
  if (columns * rows > 1000000) return invalid('cell must be larger: the land is at most a million heights');
  // The street from curb to curb is the road that is driven on and a row of parked cars on each side that has one:
  // a street that is parked on is that much wider, and one that is not is not left too wide for its traffic.
  const parkedOn = { 1: parked === 'both' || parked === 'left' ? 1 : 0, [-1]: parked === 'both' || parked === 'right' ? 1 : 0 } as Record<number, number>;
  // The middle of what is driven on is off the middle of the street where only one side is parked on.
  const parks = park * (parkedOn[1] + parkedOn[-1]), half = (road + parks) / 2, edge = half + walk, mid = (parkedOn[-1] - parkedOn[1]) * park / 2;

  // The streets: a network of a scene's own (`routes`), one road of its own (`route`), or the plan's.
  const asked: Asked[] = [];
  const isPlace = (point: unknown): boolean => Array.isArray(point) && (point.length === 2 || point.length === 3) && point.every(Number.isFinite);
  const level = (point: number[]): Flat => [point[0], point[point.length - 1]];
  let path: Flat[] = [];
  if (props.routes !== undefined) {
    const given = props.routes;
    if (!Array.isArray(given) || given.length < 1 || given.length > 60) return invalid('routes must be a list of 1 to 60 streets, each a list of places `[x, z]` or `{"path": […], "road": 9, "walk": 3, "name": "MAIN ST"}`');
    for (const [i, one] of (given as unknown[]).entries()) {
      const record = (Array.isArray(one) ? { path: one } : one) as Record<string, unknown> | null;
      const line = record && typeof record === 'object' ? record.path : undefined;
      if (!Array.isArray(line) || line.length < 2 || line.length > 400 || !line.every(isPlace)) return invalid(`routes[${i}] must be a list of 2 to 400 places, each [x, z], or an object with such a \`path\``);
      const wide = record!.road ?? road, beside = record!.walk ?? walk, name = record!.name ?? '';
      if (typeof wide !== 'number' || !(wide >= 3 && wide <= 40)) return invalid(`routes[${i}].road must be a number from 3 to 40`);
      if (typeof beside !== 'number' || !(beside >= 0 && beside <= 12)) return invalid(`routes[${i}].walk must be a number from 0 to 12`);
      if (typeof name !== 'string' || name.length > 24) return invalid(`routes[${i}].name must be text, no more than 24 letters`);
      const rank = record!.rank;
      if (rank !== undefined && !STREET_RANKS.includes(rank as StreetRank)) return invalid(`routes[${i}].rank must be one of ${STREET_RANKS.join(', ')}`);
      asked.push({ path: rounded((line as number[][]).map(level)), road: wide, walk: beside, name, ...(rank === undefined ? {} : { rank: rank as StreetRank }) });
    }
  } else if (props.route !== undefined) {
    const given = props.route;
    if (!Array.isArray(given) || given.length < 2 || given.length > 400 || !given.every(isPlace)) {
      return invalid('route must be a list of 2 to 400 places, each [x, z] or [x, y, z]');
    }
    path = rounded((given as number[][]).map(level));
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
  } else if (plan === 'grid') {
    // Streets up the hill, `apart` from one to the next, and streets across it every `run`: each runs out to the
    // edge of the land. The streets up the hill come first, so the lots are theirs and a cross street runs past
    // the sides of their corner houses, as it does where a town was laid out in blocks.
    if (!(apart >= 2 * edge + 12)) return invalid(`apart must be at least ${+(2 * edge + 12).toFixed(2)}: a street, and room for a lot between it and the next`);
    if (!(run >= 2 * edge + 24)) return invalid(`run must be at least ${+(2 * edge + 24).toFixed(2)}: a cross street, and a block between it and the next`);
    if ((runs - 1) * apart / 2 + edge > width / 2 - 2) return invalid('width must be more: the streets do not fit across the land');
    const lanes = Math.max(1, Math.floor((depth - 2 * edge - 16) / run) + 1);
    for (let i = 0; i < runs; i++) { const x = (i - (runs - 1) / 2) * apart; asked.push({ path: [[x, depth / 2], [x, -depth / 2]], road, walk, name: '' }); }
    for (let j = 0; j < lanes; j++) { const z = ((lanes - 1) / 2 - j) * run; asked.push({ path: [[-width / 2, z], [width / 2, z]], road, walk, name: '' }); }
  } else if (plan === 'quarter') {
    // A town that grew: an avenue that curves across the slope, a street straight through it, one that ends at it,
    // and a curved street behind that joins those two.
    const w = width / 2, d = depth / 2;
    const avenue = rounded([[-w, 0.36 * d], [-0.4 * w, 0.4 * d], [0.2 * w, 0.14 * d], [w, 0.04 * d]]);
    const onAvenue = (x: number): number => { for (let k = 1; k < avenue.length; k++) if (avenue[k][0] >= x) { const [a, b] = [avenue[k - 1], avenue[k]]; return a[1] + (b[1] - a[1]) * (x - a[0]) / Math.max(1e-9, b[0] - a[0]); } return avenue[avenue.length - 1][1]; };
    asked.push({ path: avenue, road, walk, name: '' });
    asked.push({ path: [[0.4 * w, d], [0.4 * w, -d]], road, walk, name: '' });
    asked.push({ path: [[-0.44 * w, onAvenue(-0.44 * w)], [-0.44 * w, -d]], road, walk, name: '' });
    asked.push({ path: rounded([[-0.44 * w, -0.42 * d], [-0.04 * w, -0.62 * d], [0.4 * w, -0.4 * d]]), road, walk, name: '' });
  } else {
    path = Array.from({ length: 49 }, (_, k): Flat => { const z = depth / 2 - depth * k / 48; return [bow / 2 * Math.sin(2 * Math.PI * z / depth), z]; });
  }
  if (!asked.length) asked.push({ path, road, walk, name: '' });
  // A street with no name has one of these, by where it comes among the streets.
  const titles = ['OAK ST', 'LAUREL ST', 'CEDAR ST', 'WALNUT ST', 'MAPLE AVE', 'HAZEL ST', 'LINDEN ST', 'ALDER ST', 'WILLOW ST', 'ASH ST', 'ELM ST', 'PINE ST'];
  const routes = asked.map((one, i) => ({ ...one, name: one.name || titles[(i + Math.abs(seed)) % titles.length], lengths: measured(one.path) }));
  // Which streets are main and which quiet is drawn by lot (`mains`), but a scene can say for any street what it is:
  // in `routes`, or in `ranks` for a street of the plan's, by its number among the streets or by its name.
  if (props.ranks !== undefined) {
    const given = props.ranks;
    if (!Array.isArray(given) || given.length > 200) return invalid('ranks must be a list of no more than 200, each `[which street, "main"]`: the street by its number from 0 or its name');
    for (const [i, one] of (given as unknown[]).entries()) {
      const [which, rank] = Array.isArray(one) && one.length === 2 ? one as unknown[] : [];
      if (!STREET_RANKS.includes(rank as StreetRank)) return invalid(`ranks[${i}] must be \`[which street, rank]\`, the rank one of ${STREET_RANKS.join(', ')}`);
      const found = routes.filter((route, n) => (typeof which === 'number' ? n === which : route.name === which));
      if (!found.length) return invalid(`ranks[${i}] names a street the city does not have: ${JSON.stringify(which)} (it has ${routes.length}, numbered from 0)`);
      for (const route of found) route.rank = rank as StreetRank;
    }
  }
  // And what a street of a rank comes to (`STREET_CLASSES`), any number of it changed by the scene: `classes`.
  const classes: Record<string, StreetClass> = Object.fromEntries(STREET_RANKS.map(rank => [rank, { ...STREET_CLASSES[rank] }]));
  if (props.classes !== undefined) {
    const given = props.classes;
    if (typeof given !== 'object' || given === null || Array.isArray(given)) return invalid('classes must say, for a rank of street, what it comes to: such as `{"main": {"floors": [4, 5], "lamps": 0.4}}`');
    for (const [rank, said] of Object.entries(given as Record<string, unknown>)) {
      if (!STREET_RANKS.includes(rank as StreetRank)) return invalid(`classes.${rank} is no rank of street: they are ${STREET_RANKS.join(', ')}`);
      if (typeof said !== 'object' || said === null || Array.isArray(said)) return invalid(`classes.${rank} must be names and numbers: lamps, shops, most, floors, flats, signals`);
      for (const [name, value] of Object.entries(said as Record<string, unknown>)) {
        const limits: Record<string, [number, number]> = { lamps: [0.2, 4], shops: [0, 10], most: [0, 1], flats: [0, 1], signals: [0, 1] };
        if (name === 'floors') {
          if (!Array.isArray(value) || value.length !== 2 || !value.every(one => Number.isInteger(one) && one >= 2 && one <= 12) || value[1] < value[0]) return invalid(`classes.${rank}.floors must be two whole numbers from 2 to 12, the least and the most`);
          classes[rank].floors = [value[0] as number, value[1] as number];
        } else if (limits[name]) {
          if (typeof value !== 'number' || !(value >= limits[name][0] && value <= limits[name][1])) return invalid(`classes.${rank}.${name} must be a number from ${limits[name][0]} to ${limits[name][1]}`);
          (classes[rank] as unknown as Record<string, number>)[name] = value;
        } else return invalid(`classes.${rank}.${name} is not something a street's rank says: it says lamps, shops, most, floors, flats, signals`);
      }
    }
  }
  /** What a street is: what the scene said, or else the lot it drew. */
  const rankOf = (route: number): StreetRank => {
    const said = routes[route]?.rank, sort = chance(route, 61, seed);
    return said ?? (sort < mains ? 'main' : sort >= 1 - mains ? 'quiet' : 'plain');
  };

  // The land as it lies: a slope that climbs away from the front, and hills on it.
  const lie = gradientNoise(seed * 7 + 11), swell = gradientNoise(seed * 7 + 12);
  const natural = (x: number, z: number): number => fall * (0.5 - z / depth) + rise * 1.25 * (lie(x * 2 / long, z * 2 / long) + 0.4 * swell(x * 4.6 / long + 9.1, z * 4.6 / long + 3.7));

  // Where streets meet there is a junction, and between two junctions, or a junction and the edge of the land, a
  // piece of street. Each way into a junction leaves it in a direction of its own; taken in order round it, each
  // two neighbours have a corner between them, and a way in is cut square where the corners each side of it end.
  const laid = network(asked.map(one => one.path));
  const junctions: Junction[] = laid.nodes.map((at): Junction => ({ at, y: 0, arms: [], reach: 0 }));
  laid.pieces.forEach((piece, index) => {
    const route = routes[piece.street], reach = Math.min(10, (piece.to - piece.from) * 0.45);
    piece.ends.forEach((node, end) => {
      if (node < 0) return;
      const at = junctions[node].at, toward = along(route.path, route.lengths, end ? piece.to - reach : piece.from + reach), length = Math.hypot(toward[0] - at[0], toward[1] - at[1]) || 1;
      const out: Flat = [(toward[0] - at[0]) / length, (toward[1] - at[1]) / length];
      junctions[node].arms.push({ road: index, route: piece.street, end: end as 0 | 1, out, turn: Math.atan2(out[1], out[0]), cut: 0, half: (route.road + parks) / 2, walk: route.walk, edge: (route.road + parks) / 2 + route.walk, name: route.name });
    });
  });
  for (const junction of junctions) {
    junction.arms.sort((a, b) => a.turn - b.turn);
    const arms = junction.arms;
    // One way in is no junction: the street ends there as it would at the edge of the land.
    if (arms.length < 2) { for (const arm of arms) laid.pieces[arm.road].ends[arm.end] = -1; junction.arms = []; continue; }
    for (let i = 0; i < arms.length; i++) {
      const a = arms[i], b = arms[(i + 1) % arms.length], met = meeting(a, b);
      if (met.angle < 0.5) return invalid('two streets meet at too sharp an angle: they must be at least 30 degrees apart');
      if (met.kind === 'corner') { a.cut = Math.max(a.cut, met.backA); b.cut = Math.max(b.cut, met.backB); }
    }
    for (const arm of arms) arm.cut = Math.max(arm.cut, 1.5, ...arms.filter(other => other !== arm).map(other => other.half * Math.abs(Math.sin(other.turn - arm.turn)) + 0.3));
    junction.reach = Math.max(...arms.map(arm => Math.hypot(arm.cut, arm.edge)));
  }
  // What tells traffic to stop at a junction: the same at every one, or with `control mains` signals where a main
  // street comes to it and stop signs where none does.
  const controlAt = (junction: Junction): string => (control !== 'mains' ? control : junction.arms.some(arm => classes[rankOf(arm.route)].signals > 0.5) ? 'signals' : 'stops');
  // Where the signals will stand, for the trees to keep clear of.
  const signalSpots: Flat[] = junctions.flatMap(junction => (junction.arms.length < 3 || controlAt(junction) !== 'signals' ? [] : junction.arms.map((arm): Flat => {
    const { on, side } = signalStand(junction.arms, arm, signalSide === 'far'), [t, off] = signalSet(on);
    return [junction.at[0] + on.out[0] * t + side[0] * off, junction.at[1] + on.out[1] * t + side[1] * off];
  })));

  // Each piece of street: its stations a metre apart, and the land's heights along it, evened out.
  const roads: Road[] = [], highs: number[][] = [];
  for (const [index, piece] of laid.pieces.entries()) {
    const route = routes[piece.street];
    const arms = piece.ends.map((node, end) => (node < 0 ? undefined : junctions[node].arms.find(arm => arm.road === index && arm.end === end)));
    const from = piece.from + (arms[0]?.cut ?? 0), to = piece.to - (arms[1]?.cut ?? 0);
    if (to - from < 6) return invalid('two junctions are too close together along a street: there is no room for the street between them');
    const line = !arms[0] && !arms[1] && piece.from === 0 && piece.to === route.lengths[route.lengths.length - 1] ? route.path : between(route.path, route.lengths, from, to);
    arms.forEach((arm, end) => { if (arm) { const at = junctions[piece.ends[end]].at; line[end ? line.length - 1 : 0] = [at[0] + arm.out[0] * arm.cut, at[1] + arm.out[1] * arm.cut]; } });
    const points = stepped(line, 1), count = points.length;
    if (roads.reduce((sum, one) => sum + one.stations.length, count) > 200000) return invalid(roads.length ? 'the streets are too long: at most 200 kilometres in all' : 'the route is too long: at most 200 kilometres');
    let high = points.map(([x, z]) => natural(x, z));
    for (let pass = 0; pass < 3; pass++) {
      high = high.map((_, k) => { let sum = 0, n = 0; for (let j = Math.max(0, k - 28); j <= Math.min(count - 1, k + 28); j++) { sum += high[j]; n++; } return sum / n; });
    }
    const stations: Station[] = points.map((at, k) => {
      const a = points[Math.max(0, k - 1)], b = points[Math.min(count - 1, k + 1)], length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const along: Flat = [(b[0] - a[0]) / length, (b[1] - a[1]) / length];
      return { at, along, left: [along[1], -along[0]], s: 0, y: 0 };
    });
    // At a junction a street is cut square to the way it comes in.
    arms.forEach((arm, end) => {
      if (!arm) return;
      const station = stations[end ? count - 1 : 0], way = end ? -1 : 1;
      station.along = [arm.out[0] * way, arm.out[1] * way];
      station.left = [station.along[1], -station.along[0]];
    });
    for (let k = 1; k < count; k++) stations[k].s = stations[k - 1].s + Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]);
    roads.push({ index, route: piece.street, name: route.name, half: (route.road + parks) / 2, walk: route.walk, edge: (route.road + parks) / 2 + route.walk, stations, total: stations[count - 1].s, ends: [piece.ends[0], piece.ends[1]], soft: eased(line, count) });
    highs.push(high);
  }
  // A junction is level, at the height its streets come to it at; and no two are further apart in height than the
  // street between them can climb.
  for (const junction of junctions) if (junction.arms.length) junction.y = junction.arms.reduce((sum, arm) => sum + highs[arm.road][arm.end ? highs[arm.road].length - 1 : 0], 0) / junction.arms.length;
  for (let pass = 0; pass < 80; pass++) for (const one of roads) {
    const [a, b] = one.ends;
    if (a < 0 || b < 0) continue;
    const most = grade * Math.max(1, one.total - 16), over = Math.abs(junctions[b].y - junctions[a].y) - most;
    if (over > 0) { const shift = over / 2 * Math.sign(junctions[b].y - junctions[a].y); junctions[a].y += shift; junctions[b].y -= shift; }
  }
  // The road's heights: the land's along it, brought to its junctions and eased level into them, and nowhere steeper than `grade`.
  for (const [index, one] of roads.entries()) {
    const high = highs[index], { stations, total } = one, count = stations.length, [a, b] = one.ends;
    if (a >= 0 || b >= 0) {
      const da = a >= 0 ? junctions[a].y - high[0] : 0, db = b >= 0 ? junctions[b].y - high[count - 1] : 0, ease = Math.min(10, total / 3);
      for (let k = 0; k < count; k++) {
        const t = stations[k].s / total;
        high[k] += da * (1 - t) + db * t;
        if (a >= 0) high[k] = junctions[a].y + (high[k] - junctions[a].y) * smooth(stations[k].s / ease);
        if (b >= 0) high[k] = junctions[b].y + (high[k] - junctions[b].y) * smooth((total - stations[k].s) / ease);
      }
    }
    for (let k = 1; k < count; k++) { const most = grade * (stations[k].s - stations[k - 1].s); high[k] = Math.min(high[k - 1] + most, Math.max(high[k - 1] - most, high[k])); }
    if (b >= 0) high[count - 1] = junctions[b].y;
    for (let k = count - 2; k >= 0; k--) { const most = grade * (stations[k + 1].s - stations[k].s); high[k] = Math.min(high[k + 1] + most, Math.max(high[k + 1] - most, high[k])); }
    stations.forEach((station, k) => { station.y = high[k]; });
  }
  /** The station nearest a place: which piece of street it is on, which of its stations, and how far it is. */
  // (The stations are kept by the square of ground they are in, and the squares round a place are asked ring by
  // ring until none further out could be nearer: the answer is the one asking every station would give, the first
  // of them in the streets' order where two are as near.)
  const square = 12, held = new Map<number, number[]>(), ordered: { on: number; k: number; x: number; z: number }[] = [];
  const squareOf = (v: number): number => Math.floor(v / square), keyOf = (i: number, j: number): number => (i + 32768) * 65536 + (j + 32768);
  let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
  for (const one of roads) one.stations.forEach((station, k) => {
    const i = squareOf(station.at[0]), j = squareOf(station.at[1]), key = keyOf(i, j);
    (held.get(key) ?? held.set(key, []).get(key)!).push(ordered.length);
    ordered.push({ on: one.index, k, x: station.at[0], z: station.at[1] });
    west = Math.min(west, i); east = Math.max(east, i); south = Math.min(south, j); north = Math.max(north, j);
  });
  const nearest = (x: number, z: number): [number, number, number] => {
    const ci = squareOf(x), cj = squareOf(z), furthest = Math.max(ci - west, east - ci, cj - south, north - cj, 0);
    let first = -1, least = Infinity;
    const ask = (i: number, j: number): void => {
      const all = held.get(keyOf(i, j));
      if (all) for (const n of all) {
        const dx = x - ordered[n].x, dz = z - ordered[n].z, d = dx * dx + dz * dz;
        if (d < least || (d === least && n < first)) { least = d; first = n; }
      }
    };
    for (let ring = 0; ring <= furthest; ring++) {
      // Whatever is outside the rings asked so far is at least this far off.
      if (ring > 0 && least <= ((ring - 1) * square) ** 2) break;
      if (!ring) { ask(ci, cj); continue; }
      for (let i = ci - ring; i <= ci + ring; i++) { ask(i, cj - ring); ask(i, cj + ring); }
      for (let j = cj - ring + 1; j < cj + ring; j++) { ask(ci - ring, j); ask(ci + ring, j); }
    }
    return first < 0 ? [0, 0, Infinity] : [ordered[first].on, ordered[first].k, Math.sqrt(least)];
  };
  const widest = Math.max(...roads.map(one => one.edge));

  // The lots: along the back of each sidewalk, one after another, each as wide as `lot`. One that would lie in the
  // road (inside a bend), over another, or off the land is left out. Streets are built on in the order they come:
  // where a later street runs past the side of an earlier one's lots, its own lots fill the frontage that is left.
  const lots: Lot[] = [];
  // (The lots too are kept by the square of ground their middle is in: what is near a place is asked of the lots
  // that could be, in the order they were made, and not of every lot.)
  const plotSquare = 24, plots = new Map<number, number[]>();
  let kept = 0, widestLot = 0;
  const lotsNear = (x: number, z: number, within: number): number[] => {
    for (; kept < lots.length; kept++) {
      const one = lots[kept], key = keyOf(Math.floor(one.middle[0] / plotSquare), Math.floor(one.middle[1] / plotSquare));
      (plots.get(key) ?? plots.set(key, []).get(key)!).push(kept);
      widestLot = Math.max(widestLot, Math.hypot(one.width, one.deep) / 2);
    }
    const far = within + widestLot + 1e-6, found: number[] = [];
    for (let i = Math.floor((x - far) / plotSquare); i <= Math.floor((x + far) / plotSquare); i++) for (let j = Math.floor((z - far) / plotSquare); j <= Math.floor((z + far) / plotSquare); j++) {
      const all = plots.get(keyOf(i, j));
      if (all) for (const n of all) found.push(n);
    }
    return found.sort((a, b) => a - b);
  };
  for (const street of roads) for (const way of sides === 'both' ? [1, -1] : sides === 'left' ? [1] : [-1]) {
    const { stations, edge } = street, count = stations.length;
    const line = stations.map(({ at, left }): Flat => [at[0] + left[0] * edge * way, at[1] + left[1] * edge * way]);
    const lengths = [0];
    for (let k = 1; k < count; k++) lengths.push(lengths[k - 1] + Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]));
    const total = lengths[count - 1];
    let k = 0;
    const where = (s: number): [Flat, number, number] => {
      while (k > 0 && lengths[k] > s) k--;
      while (k < count - 2 && lengths[k + 1] < s) k++;
      const t = (s - lengths[k]) / Math.max(1e-9, lengths[k + 1] - lengths[k]);
      return [[line[k][0] + (line[k + 1][0] - line[k][0]) * t, line[k][1] + (line[k + 1][1] - line[k][1]) * t], t < 0.5 ? k : k + 1, stations[k].y + (stations[k + 1].y - stations[k].y) * t];
    };
    // The frontage that is free: all of it, but for what the lots of streets before this one have taken.
    const free: [number, number][] = [];
    const own = lots.findIndex(other => other.road === street.index), before = own < 0 ? lots.length : own;
    if (!before) free.push([0, total]);
    else {
      let open = -1;
      for (let s = 0; s <= total + 1e-9; s += 0.5) {
        const [at, mid] = where(Math.min(total, s)), side = stations[mid].left, back: Flat = [side[0] * way, side[1] * way];
        const probe = (v: number): Flat => [at[0] + back[0] * v, at[1] + back[1] * v];
        const taken = [0.3, plot * 0.25, plot * 0.5, plot * 0.75, plot - 0.3].some(v => { const [x, z] = probe(v); return lotsNear(x, z, 0.05).some(n => n < before && beyond(lots[n], x, z) <= 0.05); });
        if (!taken && open < 0) open = s;
        if ((taken || s + 0.5 > total + 1e-9) && open >= 0) { if ((taken ? s - 0.5 : s) - open >= lot) free.push([open, taken ? s - 0.5 : s]); open = -1; }
      }
    }
    for (const [begin, end] of free) {
      const fit = Math.floor((end - begin) / lot), lead = (end - begin - fit * lot) / 2 + begin;
      for (let j = 0; j < fit; j++) {
        const [a, , ya] = where(lead + j * lot), [, mid] = where(lead + (j + 0.5) * lot), [b, , yb] = where(lead + (j + 1) * lot);
        const chord = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (chord < lot - 0.6) continue;
        const along: Flat = [(b[0] - a[0]) / chord, (b[1] - a[1]) / chord], side = stations[mid].left;
        // Its back is away from the road.
        const turn = (along[1] * side[0] - along[0] * side[1]) * way > 0 ? 1 : -1, back: Flat = [along[1] * turn, -along[0] * turn];
        const front: Flat = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], middle: Flat = [front[0] + back[0] * plot / 2, front[1] + back[1] * plot / 2];
        const corner = (u: number, v: number): Flat => [front[0] + along[0] * u + back[0] * v, front[1] + along[1] * u + back[1] * v];
        const one: Lot = { middle, out: [-back[0], -back[1]], along, width: lot, deep: plot, y: (ya + yb) / 2 + curb, corners: [corner(-lot / 2, 0), corner(lot / 2, 0), corner(lot / 2, plot), corner(-lot / 2, plot)], station: stations[mid].s, way, slope: (stations[Math.min(count - 1, mid + 2)].y - stations[Math.max(0, mid - 2)].y) / Math.max(1e-9, stations[Math.min(count - 1, mid + 2)].s - stations[Math.max(0, mid - 2)].s), lean: turn * (yb - ya) / chord, road: street.index };
        if (one.corners.some(([x, z]) => Math.abs(x) > width / 2 - 2 || Math.abs(z) > depth / 2 - 2)) continue;
        let clear = true;
        for (let u = -2; u <= 2 && clear; u++) for (let v = 0; v <= 4 && clear; v++) {
          const [x, z] = corner(u / 2 * (lot / 2 - 0.2), 0.2 + v / 4 * (plot - 0.4)), [on, , away] = nearest(x, z);
          if (away < roads[on].edge - 0.25) clear = false;
        }
        // Here and there a lot was never built on, or its house is gone.
        if (vacant > 0 && chance(Math.round(one.station * 10), way + 3 * street.index, seed + 81) < vacant) continue;
        if (clear && !lotsNear(one.middle[0], one.middle[1], Math.hypot(one.width, one.deep) / 2).some(n => overlap(one, lots[n]))) lots.push(one);
      }
    }
  }

  // The land as it is left: cut and filled to the road and to each lot, and running back into the hill over `bank`.
  const sink = 0.3, heights = new Array<number>(columns * rows), reach = cell * 1.5;
  for (let row = 0; row < rows; row++) {
    const z = -depth / 2 + depth * row / (rows - 1);
    for (let col = 0; col < columns; col++) {
      const x = -width / 2 + width * col / (columns - 1), own = natural(x, z);
      const [on, k, d] = nearest(x, z), street = roads[on];
      let under = Infinity, most = 0, sum = 0, weights = 0;
      const answer = (away: number, level: number): void => {
        if (away <= 0) { under = Math.min(under, level); return; }
        if (away >= bank) return;
        const weight = 1 - smooth(away / bank), sharp = weight ** 8;
        most = Math.max(most, weight); sum += sharp * level; weights += sharp;
      };
      answer(d - street.edge - reach, street.stations[k].y - sink);
      // And to each junction, which is level.
      for (const junction of junctions) if (junction.arms.length) answer(Math.hypot(x - junction.at[0], z - junction.at[1]) - junction.reach - reach, junction.y - sink);
      if (d < widest + plot + bank + lot) for (const n of lotsNear(x, z, bank + reach)) answer(beyond(lots[n], x, z) - reach, lots[n].y - sink);
      // And to the cross street at each end, which is level.
      if (cross > 0) for (const one of roads) for (const [end, out, node] of [[one.stations[0], -1, one.ends[0]], [one.stations[one.stations.length - 1], 1, one.ends[1]]] as const) {
        if (node >= 0) continue;
        const u = (x - end.at[0]) * end.left[0] + (z - end.at[1]) * end.left[1], t = ((x - end.at[0]) * end.along[0] + (z - end.at[1]) * end.along[1]) * out;
        if (t > -reach) answer(Math.max(Math.abs(u) - one.edge - plot, t - one.walk - cross, -t) - reach, end.y - sink);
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

  /** The colour of the ground at a place: green, drier in patches. */
  const turf = (x: number, z: number): Rgb => mix(grass, dry, smooth(0.5 + 1.4 * patch(x / 23, z / 23) + 0.5 * patch(x / 5.1 + 40, z / 5.1)));
  // Where open ground lies beside a lot or behind a sidewalk it comes up to it in a bank of earth, so that no edge
  // of a slab stands bare above the grass. Where the ground is far below, there is no bank: the side of the slab is
  // a retaining wall.
  const onLand = (x: number, z: number): boolean => Math.abs(x) < width / 2 - 0.05 && Math.abs(z) < depth / 2 - 0.05;
  const open = (x: number, z: number, but?: Lot): boolean => {
    if (!onLand(x, z) || lotsNear(x, z, 0.3).some(n => lots[n] !== but && beyond(lots[n], x, z) <= 0.3)) return false;
    const [on, , away] = nearest(x, z);
    return away > roads[on].edge + 0.3 && !junctions.some(junction => junction.arms.length > 0 && Math.hypot(x - junction.at[0], z - junction.at[1]) < junction.reach + 0.3);
  };
  const verge = (a: Flat, b: Flat, out: Flat, ya: number, yb: number, but?: Lot): void => {
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]), parts = Math.max(1, Math.ceil(long / 2)), reach = 1.3;
    for (let n = 0; n < parts; n++) {
      const [t0, t1] = [n / parts, (n + 1) / parts], at = (t: number): Flat => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const [p0, p1] = [at(t0), at(t1)], middle = at((t0 + t1) / 2), q0: Flat = [p0[0] + out[0] * reach, p0[1] + out[1] * reach], q1: Flat = [p1[0] + out[0] * reach, p1[1] + out[1] * reach];
      if (!open(middle[0] + out[0] * 0.7, middle[1] + out[1] * 0.7, but) || !onLand(q0[0], q0[1]) || !onLand(q1[0], q1[1])) continue;
      const y0 = ya + (yb - ya) * t0, y1 = ya + (yb - ya) * t1, h0 = heightAt(q0[0], q0[1]) - 0.05, h1 = heightAt(q1[0], q1[1]) - 0.05;
      if (y0 - h0 > 1.1 || y1 - h1 > 1.1 || h0 > y0 || h1 > y1) continue;
      const color = turf(middle[0], middle[1]);
      land.face([[p0[0], y0, p0[1]], [p1[0], y1, p1[1]], [q1[0], h1, q1[1]]], color, [0, 1, 0]);
      land.face([[p0[0], y0, p0[1]], [q1[0], h1, q1[1]], [q0[0], h0, q0[1]]], color, [0, 1, 0]);
    }
  };
  if (banks) {
    for (const one of lots) {
      const [a, b, c, d] = one.corners, top = one.y - 0.02;
      for (const [from, to] of [[b, c], [c, d], [d, a]]) {
        const middle: Flat = [(from[0] + to[0]) / 2 - one.middle[0], (from[1] + to[1]) / 2 - one.middle[1]], size = Math.hypot(middle[0], middle[1]) || 1;
        verge(from, to, [middle[0] / size, middle[1] / size], top, top, one);
      }
    }
    for (const street of roads) for (const way of [1, -1]) for (let k = 0; k + 1 < street.stations.length; k++) {
      const a = street.stations[k], b = street.stations[k + 1], lip = street.walk > 0 ? curb : 0;
      verge([a.at[0] + a.left[0] * street.edge * way, a.at[1] + a.left[1] * street.edge * way], [b.at[0] + b.left[0] * street.edge * way, b.at[1] + b.left[1] * street.edge * way], [a.left[0] * way, a.left[1] * way], a.y + lip, b.y + lip);
    }
  }

  // Beyond its edge the land goes on (`around`): the same slope, easing level into a height behind and a valley
  // in front, in rings that are wider the further out they are. What was cut and filled for the streets fades out
  // over the first of them, and far off the country rolls in long hills of its own.
  const town = new Mesh(), panes = new Mesh();
  // The lots of the town beyond the land (`outskirts`), and the trees behind them: places as the land's own are.
  const outlying: { middle: Flat; out: Flat; y: number; road: number; way: number; station: number }[] = [], beyondTrees: { at: Vec3; tall: number; way: number; station: number }[] = [];
  let wide: BuiltCity['country'] | undefined;
  if (around > 0) {
    const far = gradientNoise(seed * 7 + 15), level = depth / 2 + 240, reach = Math.min(outskirts, around - 40);
    // Far hills (`hills`): ranges some kilometres long with level valleys between, that begin past the town.
    const range = gradientNoise(seed * 7 + 16), crest = gradientNoise(seed * 7 + 17);
    const high = (x: number, z: number, away: number): number => (hills > 0 ? smooth((away - 300) / 2200) * Math.max(0, 0.3 + 1.3 * range(x / 6500 + 2.3, z / 6500 + 5.1) + 0.35 * (1 - smooth((away - 6000) / 8000)) * crest(x / 2100 + 7.7, z / 2100 + 1.9)) : 0);
    // (Each roll of the ground ends where the rings are too wide to draw it: drawn there, it would be a streak.)
    const close = (away: number): number => 1 - smooth((away - reach - 30) / Math.max(300, long));
    const country = (x: number, z: number, away: number): number => fall * (0.5 - level * Math.tanh(z / level) / depth) + rise * 1.25 * close(away) * (lie(x * 2 / long, z * 2 / long) + 0.4 * swell(x * 4.6 / long + 9.1, z * 4.6 / long + 3.7)) + 16 * smooth(away / 500) * (1 - smooth((away - 3000) / 6000)) * far(x / 1300, z / 1300) + hills * high(x, z, away);
    const wood = shade(grass, 0.55);
    let ring: number[] = [];
    for (let col = 0; col < columns - 1; col++) ring.push(col);
    for (let row = 0; row < rows - 1; row++) ring.push(row * columns + columns - 1);
    for (let col = columns - 1; col > 0; col--) ring.push((rows - 1) * columns + col);
    for (let row = rows - 1; row > 0; row--) ring.push(row * columns);
    const edgeAt = ring.map((at): [number, number, number] => [land.positions[at * 3], land.positions[at * 3 + 1], land.positions[at * 3 + 2]]);
    // (Where the town goes on, the rings stay close together, so what stands there stands on the ground.)
    // (Past the town the rings turn from the land's rectangle into a circle, so the country ends at one distance
    // all round and has no corner to be seen from the air; and they are never so wide as to miss a hill.)
    const widen = (step: number, out: number): number => Math.min(step * 2, Math.max(12, out * 0.1));
    for (let out = Math.min(around, 6), step = 12; ; out = Math.min(around, out + (out < reach + 30 ? 6 : step)), step = out < reach + 30 ? step : widen(step, out)) {
      const next: number[] = [], round = smooth((out - reach - 30) / Math.max(width, depth)), radius = Math.hypot(width / 2 + out, depth / 2 + out);
      for (const [x0, y0, z0] of edgeAt) {
        const xr = x0 * (width / 2 + out) / (width / 2), zr = z0 * (depth / 2 + out) / (depth / 2), r0 = Math.hypot(x0, z0) || 1;
        const x = xr + (x0 / r0 * radius - xr) * round, z = zr + (z0 / r0 * radius - zr) * round, away = Math.hypot(x - x0, z - z0);
        const y = country(x, z, away) + (y0 - country(x0, z0, 0)) * (1 - smooth(away / 60));
        const sx = (country(x + 2, z, away) - country(x - 2, z, away)) / 4, sz = (country(x, z + 2, away) - country(x, z - 2, away)) / 4, length = Math.hypot(sx, 1, sz);
        next.push(land.positions.length / 3);
        land.positions.push(x, Math.round(y * 1e4) / 1e4, z);
        land.normals.push(-sx / length, 1 / length, -sz / length);
        // Close in, the patches of the land itself; further out, where the rings are wide, only what is wider than they are.
        const near = 1 - smooth(away / 14);
        // (Patches narrower than a few rings would be drawn out into streaks along the rings' spokes.)
        const fine = 1 - smooth((step - 20) / 60), mid = 1 - smooth((step - 60) / 200);
        const open = mix(grass, dry, smooth(0.5 + near * 1.4 * patch(x / 23, z / 23) + (1 - near) * (0.7 * fine * patch(x / 310 + 3, z / 310) + 0.9 * mid * patch(x / 900 + 7, z / 900) + 0.9 * (1 - mid) * patch(x / 5200 + 4, z / 5200))));
        // (The far hills are wooded where they are high.)
        land.colors.push(...(hills > 0 ? mix(open, wood, 0.75 * smooth(high(x, z, away) * 1.6 - 0.1)) : open));
      }
      for (let i = 0; i < ring.length; i++) {
        const j = (i + 1) % ring.length;
        land.indices.push(next[i], ring[i], next[j], next[j], ring[i], ring[j]);
      }
      ring = next;
      if (out >= around) break;
    }
    // The heights of all of it (`country`), for what a scene stands out there itself: a far town's lights, a wood.
    // A square of heights over the circle the country ends at, no more than `COUNTRY_MOST` each way, and no finer
    // than the land's own.
    {
      const radius = Math.hypot(width / 2 + around, depth / 2 + around), across = Math.max(2, Math.min(COUNTRY_MOST, Math.ceil(2 * radius / Math.max(cell, COUNTRY_FINE)) + 1)), heights = new Array<number>(across * across);
      for (let row = 0; row < across; row++) {
        for (let col = 0; col < across; col++) {
          const x = -radius + 2 * radius * col / (across - 1), z = -radius + 2 * radius * row / (across - 1);
          // (As the rings have it: the country's own height, and near the town's edge what was cut and filled there.)
          const x0 = Math.min(width / 2, Math.max(-width / 2, x)), z0 = Math.min(depth / 2, Math.max(-depth / 2, z)), away = Math.hypot(x - x0, z - z0);
          heights[row * across + col] = Math.round((away > 0 ? country(x, z, away) + (heightAt(x0, z0) - country(x0, z0, 0)) * (1 - smooth(away / 60)) : heightAt(x, z)) * 1e3) / 1e3;
        }
      }
      wide = { extent: [-radius, -radius, radius, radius], columns: across, rows: across, heights };
    }

    // The town goes on past the land's edge (`outskirts`): every street that runs off the land runs on over the
    // country, with lots along it that thin out the further they are, and trees behind them. They are lots as the
    // land's are, so the houses on them are the same houses: any one of them can be walked up to.
    if (reach > 20) {
      const ground = (x: number, z: number): number => {
        const out = Math.max(Math.abs(x) - width / 2, Math.abs(z) - depth / 2, 0), x0 = x * (width / 2) / (width / 2 + out), z0 = z * (depth / 2) / (depth / 2 + out), away = Math.hypot(x - x0, z - z0);
        return country(x, z, away) + (heightAt(x0, z0) - country(x0, z0, 0)) * (1 - smooth(away / 60));
      };
      const tar = tone('asphalt'), walked = tone('paving');
      const stood: [number, number][] = [];
      for (const street of roads) for (const end of [0, 1]) {
        if (street.ends[end] !== -1) continue;
        const from = street.stations[end ? street.stations.length - 1 : 0], [px, pz] = from.at;
        if (Math.max(Math.abs(px) - width / 2, Math.abs(pz) - depth / 2) < -4) continue;
        const ux = end ? from.along[0] : -from.along[0], uz = end ? from.along[1] : -from.along[1], lx = uz, lz = -ux;
        // Its road, laid on the country: asphalt between two sidewalks, with a skirt down each side into the ground.
        const steps = Math.ceil(reach / 4), rows: Vec3[][] = [];
        for (let k = 0; k <= steps; k++) {
          const along = k * reach / steps, x = px + ux * along, z = pz + uz * along, y = from.y + (ground(x, z) + 0.3 - from.y) * smooth(along / 10);
          rows.push([-street.edge, -street.edge, -street.half, street.half, street.edge, street.edge].map((across, i): Vec3 => [x + lx * across, y + (i === 0 || i === 5 ? -1.6 : i === 1 || i === 4 ? 0.12 : 0), z + lz * across]));
        }
        for (let k = 0; k < steps; k++) for (let i = 0; i < 5; i++) {
          town.face([rows[k][i], rows[k][i + 1], rows[k + 1][i + 1], rows[k + 1][i]], i === 2 ? tar : walked, i === 0 ? [-lx, 0, -lz] : i === 4 ? [lx, 0, lz] : [0, 1, 0]);
        }
        // Its lots: most of them near the land and few of them far from it, each level at the height of its road.
        const mine: [number, number][] = [];
        for (const way of [1, -1]) for (let k = 0; ; k++) {
          const along = 5 + lot / 2 + k * lot;
          if (along > reach - lot) break;
          const luck = chance(k, way + 3 * street.index + 40 * end, seed + 91);
          if (luck > 1 - 0.85 * smooth(along / reach)) continue;
          const across = (street.edge + plot / 2) * way, x = px + ux * along + lx * across, z = pz + uz * along + lz * across;
          if (stood.some(([ox, oz]) => Math.hypot(ox - x, oz - z) < Math.max(lot, plot) + 6)) continue;
          mine.push([x, z]);
          const y = from.y + (ground(px + ux * along, pz + uz * along) + 0.3 - from.y) * smooth(along / 10) + 0.12;
          outlying.push({ middle: [x, z], out: [-lx * way, -lz * way], y, road: street.index + 1000 * (end + 1), way, station: along });
          // And behind some, a tree.
          if (chance(k, way + 17 * street.index, seed + 95) < 0.55) {
            const back = (street.edge + plot - 2.6 - 2.4 * chance(k, way + 19 * street.index, seed + 96)) * way, aside = (chance(k, way + 23 * street.index, seed + 97) - 0.5) * (lot - 4.4);
            beyondTrees.push({ at: [px + ux * (along + aside) + lx * back, y, pz + uz * (along + aside) + lz * back], tall: 3.5 + 3.5 * chance(k, way + 29 * street.index, seed + 98), way, station: along });
          }
        }
        stood.push(...mine);
      }
    }
  }

  // Round the land's edge a wall of earth, down below its lowest place: the land is a piece cut from a country.
  const foot = heights.reduce((least, height) => Math.min(least, height), Infinity) - 3, rim = shade(earth, 0.8);
  const wall = (a: number, b: number, out: Vec3): void => {
    const [ax, ay, az] = land.positions.slice(a * 3, a * 3 + 3), [bx, by, bz] = land.positions.slice(b * 3, b * 3 + 3);
    land.face([[ax, foot, az], [bx, foot, bz], [bx, by, bz], [ax, ay, az]], rim, out);
  };
  if (!(around > 0)) for (let col = 0; col < columns - 1; col++) { wall(col, col + 1, [0, 0, -1]); wall((rows - 1) * columns + col, (rows - 1) * columns + col + 1, [0, 0, 1]); }
  if (!(around > 0)) for (let row = 0; row < rows - 1; row++) { wall(row * columns, (row + 1) * columns, [-1, 0, 0]); wall(row * columns + columns - 1, (row + 1) * columns + columns - 1, [1, 0, 0]); }

  // A house on every lot, by the buildings package: a few made, each drawn on every lot it is given to.
  const named = props.houses ?? rowKinds;
  // Every place a city gives carries data: a seed of its own, where it is along the road and on which side.
  const own = (index: number, sort: number): number => 1 + Math.floor(chance(index, sort, seed) * 999983);
  const round = (value: number): number => Math.round(value * 1000) / 1000;
  // With a cross street at each end, the last lot of each side at each end has a side to it: its house has
  // windows there. Which side that is, is seen from the street: 1 the left of the house's front, 2 the right.
  const corners = new Map<number, number>();
  /** Whether a piece of street has a corner of sidewalk at one end on one side: a street to turn into there. */
  const turns = (street: Road, end: 0 | 1, way: number): boolean => {
    const node = street.ends[end];
    if (node < 0) return cross > 0;
    const arms = junctions[node].arms, i = arms.findIndex(arm => arm.road === street.index && arm.end === end), next = end === 0 ? way < 0 : way > 0;
    return (next ? meeting(arms[i], arms[(i + 1) % arms.length]) : meeting(arms[(i + arms.length - 1) % arms.length], arms[i])).kind === 'corner';
  };
  for (const street of roads) for (const way of [1, -1]) {
    const side = lots.map((one, index) => ({ one, index })).filter(each => each.one.road === street.index && each.one.way === way).sort((a, b) => a.one.station - b.one.station);
    const { stations, total } = street, count = stations.length;
    for (const [each, toward, end] of [[side[0], -1, 0], [side[side.length - 1], 1, 1]] as const) {
      if (!each || !turns(street, end, way)) continue;
      // At the edge of the land a street with one lot has no corner house; at a junction the lot must be the one by the corner.
      if (street.ends[end] < 0 ? side.length < 2 : (end ? total - each.one.station : each.one.station) > lot) continue;
      // The house looks out at the road; its right, seen from the street, is where `along` turned a quarter that way points.
      const { one } = each, k = Math.min(count - 1, Math.max(0, Math.round(one.station / total * (count - 1)))), along = stations[k].along;
      const right = (along[0] * toward) * one.out[1] - (along[1] * toward) * one.out[0];
      corners.set(each.index, right > 0 ? 2 : 1);
    }
  }
  // What a lot says of its own house. At a corner, a shop with flats over it or a block of flats, as corners have;
  // along a street, most houses of one side of a block are of one kind, as a builder put them up (`families`).
  const kindsNamed = Array.isArray(named) && named.every(kind => typeof kind === 'string') ? named as string[] : [];
  // A town is not one neighbourhood (`districts`): it is several, each round a middle of its own, and a lot is of
  // the one whose middle is nearest, by a way that wanders so that no boundary is a straight line. Each district
  // has a kind of house most of it was built in, more or fewer shops and flats at its corners, some of it flats
  // along the street too, and a tone: a town's paint is warmer and paler in one part than in another. Within it
  // each side of a block has a tone of its own, a little; and each house its own paint, as before.
  const wander = gradientNoise(seed * 7 + 18);
  const quarters = Array.from({ length: districts }, (_, d) => {
    const at: Flat = [(chance(d, 1, seed + 301) - 0.5) * width * 0.9, (chance(d, 2, seed + 301) - 0.5) * depth * 0.9];
    const warm = chance(d, 3, seed + 301) * 2 - 1, pale = chance(d, 4, seed + 301) * 2 - 1, built = chance(d, 5, seed + 301);
    return {
      at, tone: [1 + 0.09 * warm + 0.07 * pale, 1 + 0.02 * warm + 0.07 * pale, 1 - 0.11 * warm + 0.07 * pale] as Rgb,
      // What it was built as: mostly houses of one kind; or a district of flats; or one with a shop on most corners.
      favourite: Math.floor(chance(d, 6, seed + 301) * Math.max(1, kindsNamed.length)), flats: built > 0.78 ? 0.45 : 0, corners: built > 0.78 ? 2.5 : built < 0.2 ? 2 : 1,
    };
  });
  const quarterOf = (one: Lot): number => {
    let nearest = -1, least = Infinity;
    const [x, z] = one.middle, span = Math.max(width, depth) / Math.max(2, Math.sqrt(districts));
    quarters.forEach((quarter, d) => {
      const far = Math.hypot(x - quarter.at[0], z - quarter.at[1]) + span * 0.35 * wander(x / span * 1.7 + d * 3.1, z / span * 1.7 - d * 1.7);
      if (far < least) { least = far; nearest = d; }
    });
    return nearest;
  };
  // A shop, and what it sells: its own lot's draw, more cafes, groceries and places to eat than anything else,
  // and now and then one that is shut.
  const TRADES = [1, 1, 2, 2, 3, 3, 3, 4, 5, 6, 0, 7];
  // (How tall a building is along a street goes by what the street is: its own lot's draw between the least and the most.)
  const tall = (one: Lot, floors: readonly [number, number]): number => floors[0] + Math.floor(chance(one.road * 131 + (one.way > 0 ? 1 : 0) + Math.round(one.station * 10) * 7, 29, seed + 103) * (floors[1] - floors[0] + 1));
  const shopOf = (one: Lot, floors: readonly [number, number] = [3, 3]): Record<string, unknown> => {
    const lot = chance(one.road * 131 + (one.way > 0 ? 1 : 0) + Math.round(one.station * 10) * 7, 23, seed + 97);
    return { kind: 'edwardian', floors: tall(one, floors), params: { shop: 1, awning: 1.1, trade: TRADES[Math.floor(lot * TRADES.length) % TRADES.length] } };
  };
  const said = (one: Lot, index: number): Record<string, unknown> => {
    const quarter = districts > 0 ? quarters[quarterOf(one)] : undefined, more = quarter?.corners ?? 1;
    if (corners.has(index) && shops + flats > 0) {
      const luck = chance(index, 7, seed + 82);
      if (luck < Math.min(0.9, shops * more)) return shopOf(one);
      if (luck < Math.min(1, (shops + flats) * more)) return { kind: 'edwardian', floors: 3 + Math.floor(chance(index, 8, seed + 82) * 2) };
    }
    // A main street is where the shops are: along it they come in runs, a few doors together, with flats over them,
    // and not at its corners only. (A lot beyond the land is on no street that has a rank.)
    const street = roads[one.road] ? classes[rankOf(roads[one.road].route)] : undefined;
    if (shops > 0 && street && street.shops > 0
      && chance(one.road * 4 + (one.way > 0 ? 1 : 0) + Math.floor(one.station / SHOP_RUN) * 97, 11, seed + 89) < Math.min(street.most, shops * street.shops)) {
      return shopOf(one, street.floors);
    }
    // And along a busier street the lots that are not shops are flats as tall, not houses.
    if (street && street.flats > 0 && chance(one.road * 4 + (one.way > 0 ? 1 : 0) + Math.round(one.station * 10) * 13, 12, seed + 91) < street.flats) return { kind: 'edwardian', floors: tall(one, street.floors) };
    // (In a district of flats, some lots along a street are flats too: a run of them, as one builder put up.)
    if (quarter && quarter.flats > 0 && chance(one.road * 4 + (one.way > 0 ? 1 : 0) + Math.floor(one.station / 40) * 97, 6, seed + 85) < quarter.flats) return { kind: 'edwardian', floors: 3 + Math.floor(chance(index, 8, seed + 86) * 2) };
    if (quarter && kindsNamed.length > 1 && chance(index, 10, seed + 87) < 0.62) return { kind: kindsNamed[quarter.favourite] };
    if (families > 0 && kindsNamed.length > 1 && chance(index, 9, seed + 83) < families) return { kind: kindsNamed[Math.floor(chance(one.road * 4 + (one.way > 0 ? 1 : 0), 5, seed + 84) * kindsNamed.length)] };
    return {};
  };
  // The light an open shop throws on its pavement, by its trade (0, one that does not say): its colour and how strong.
  // (As the glass of a shop is lit: a grocery's and a laundromat's tubes, a cafe's bulbs, a bar that is mostly dark.)
  const SHOP_LIGHTS: readonly (readonly [Rgb, number] | undefined)[] = [
    [[1, 0.82, 0.6], 6], [[1, 0.74, 0.44], 6], [[0.82, 0.93, 0.8], 9], [[1, 0.6, 0.3], 5], [[0.72, 0.86, 1], 9], [[1, 0.8, 0.55], 4], [[1, 0.3, 0.22], 2.5], undefined,
  ];
  /** The tone of a lot: its district's, and a little of its own side of its block. */
  const toneOf = (one: Lot): Rgb | undefined => {
    if (!(districts > 0)) return undefined;
    const { tone } = quarters[quarterOf(one)], block = 1 + 0.07 * (chance(one.road * 4 + (one.way > 0 ? 1 : 0), 7, seed + 88) - 0.5);
    return [round(tone[0] * block), round(tone[1] * block), round(tone[2] * block)];
  };
  const places: Sites = { points: lots.map((one, index) => ({
    position: [one.middle[0], one.y, one.middle[1]], side: [one.out[0], 0, one.out[1]], lot: [one.width, one.deep], slope: one.lean,
    ...(corners.has(index) && { corner: corners.get(index) }), ...said(one, index), ...(districts > 0 && { tint: toneOf(one) }),
    // A lot is known by where it is along the road and on which side (`lot`), and is built on in its `order`.
    attributes: { ...(districts > 0 && { district: quarterOf(one) }), seed: own(index, 1), lot: one.road * 1000000 + Math.round(one.station * 10) * 2 + (one.way > 0 ? 1 : 0), order: index, ...(roads.length > 1 && { street: one.road }), station: round(one.station), way: one.way, height: round(one.y), slope: round(one.slope) },
  })) };
  // Over the pavement before each shop that is open, a light of its trade's colour cast down and out from the head
  // of its window: fittings for a scene's lights, as a lamp's are. A shop that is shut gives none.
  const shoplights: Sites = { points: places.points.flatMap((site, index) => {
    const one = lots[index], given = (site as { params?: { shop?: number; trade?: number } }).params;
    const lit = given?.shop ? SHOP_LIGHTS[given.trade ?? 0] : undefined;
    if (!lit) return [];
    const front = one.deep / 2 - 0.4;
    return [{
      position: [round(one.middle[0] + one.out[0] * front), round(one.y + 2.7), round(one.middle[1] + one.out[1] * front)], color: lit[0], kind: 'spot',
      aim: [round(one.out[0] * 0.45), -1, round(one.out[1] * 0.45)], cone: 75, penumbra: 1, intensity: lit[1], range: 8, shadow: 0, dusk: 1,
      attributes: { trade: given?.trade ?? 0, order: index, ...(roads.length > 1 && { street: one.road }) },
    }] as unknown as Sites['points'];
  }) };
  // The lots beyond the land come after the land's, numbered on from them, and say that they are (`outskirt`).
  outlying.forEach((one, k) => {
    const index = lots.length + k, as = one as unknown as Lot;
    places.points.push({
      position: [round(one.middle[0]), round(one.y), round(one.middle[1])], side: [one.out[0], 0, one.out[1]], lot: [lot, plot], slope: 0,
      ...said(as, index), ...(districts > 0 && { tint: toneOf(as) }),
      attributes: { ...(districts > 0 && { district: quarterOf(as) }), seed: own(index, 1), lot: one.road * 1000000 + Math.round(one.station * 10) * 2 + (one.way > 0 ? 1 : 0), order: index, outskirt: 1, station: round(one.station), way: one.way, height: round(one.y), slope: 0 },
    } as Sites['points'][number]);
  });
  // How the lots are to be built on. With `build lots` the lots the city gives carry it, so a row of the scene's own
  // builds the same houses; as it comes they do not, and a row on them is built as the row itself is set.
  const row = {
    ...rowDefaults, ...Object.fromEntries(Object.entries(rowChoices).map(([name, [first]]) => [name, first])),
    kinds: named, depth: Math.min(house, plot - 1), gap, variety, detail, near, far, seed, ground: 'lots',
    ...(props.params !== undefined && { params: props.params }), ...(props.parts !== undefined && { parts: props.parts }), ...(props.houseColors !== undefined && { colors: props.houseColors }),
    ...(props.paint !== undefined && props.paint !== '' && { paint: props.paint }), ...(floors > 0 && { floors }),
  };
  (places as Sites & { row?: unknown }).row = row;
  const built = places.points.length ? evaluateRow({ path: node, inputs: {}, props: { points: places as unknown as ContextValues[string] } as ContextValues }, buildingKinds) : { geometry: { kind: 'merge', geometries: [] as unknown[] }, glass: { kind: 'merge', geometries: [] as unknown[] }, ground: { kind: 'merge', geometries: [] as unknown[] }, drives: { points: [] as unknown[] } };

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
  const driveways: { road: number; s: number; way: number; half: number }[] = [];
  for (const drive of (built.drives as unknown as { points: { position: Vec3; width: number }[] }).points) {
    // (A house beyond the land has no curb of the land's to drop.)
    if (Math.max(Math.abs(drive.position[0]) - width / 2, Math.abs(drive.position[2]) - depth / 2) > 0) continue;
    const [on, k] = nearest(drive.position[0], drive.position[2]), station = roads[on].stations[k], dx = drive.position[0] - station.at[0], dz = drive.position[2] - station.at[1];
    driveways.push({ road: on, s: station.s + dx * station.along[0] + dz * station.along[1], way: dx * station.left[0] + dz * station.left[1] > 0 ? 1 : -1, half: drive.width / 2 + 0.25 });
  }
  const streets = new Mesh(), mulch = shade(tone('earth'), 0.68), asphalt = tone('asphalt'), paving = tone('paving'), stone = tone('curbstone'), paint = tone('line'), base = tone('base'), yard = tone('yard');
  const white = tone('stripe'), tactile = tone('tactile'), scuff = gradientNoise(seed * 7 + 14);
  // What each face of the streets is made of goes into the mesh with it (`finishes`), so that a renderer draws
  // asphalt as asphalt, concrete as concrete and paint as paint. Paint says so where it is laid (`painted`): white
  // paint and grey concrete are not to be told apart by colour. Everything else is the nearest of the grounds below.
  const grounds: [Rgb, number][] = [[asphalt, STREET_FINISH.asphalt], [paving, STREET_FINISH.concrete], [stone, STREET_FINISH.concrete], [base, STREET_FINISH.concrete], [yard, STREET_FINISH.concrete],
    [mulch, 0], [tone('earth'), 0], [tone('dry'), 0], [tone('grass'), 0]];
  const colourGap = (a: Rgb, b: Rgb): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  // (Shaded darker or lighter, a face is still what it was: the colours are compared at one brightness too.)
  const evened = (c: Rgb): Rgb => { const sum = Math.max(1e-6, c[0] + c[1] + c[2]); return [c[0] / sum, c[1] / sum, c[2] / sum]; };
  const madeOf = (color: Rgb): number => {
    let best = 0, least = Infinity;
    for (const [one, kind] of grounds) { const d = colourGap(color, one) + 2 * colourGap(evened(color), evened(one)); if (d < least) { least = d; best = kind; } }
    return best;
  };
  let painting = false;
  /** Lays what `lay` lays as paint on the road. */
  const painted = (lay: () => void): void => { painting = true; lay(); painting = false; };
  let laying = 0;
  const faceOf = streets.face.bind(streets);
  // What the ground is made of: a kind of each material by name, or the pavement of a node wired to the city.
  // (`roadAsphalt`, `walkConcrete`, `roadPaint`: `asphalt` and `paint` are a colour and the houses' paint here.)
  const ground = (material: 'asphalt' | 'concrete' | 'paint', name: string): ReturnType<typeof groundOf> => {
    const given = props[name], wired = typeof given === 'object' && given !== null;
    return groundOf(material, wired ? {} : { [name]: given }, node, wired ? { [name]: given } : undefined, 'invalid-city', name);
  };
  streets.pavement = { asphalt: ground('asphalt', 'roadAsphalt'), concrete: ground('concrete', 'walkConcrete'), paint: ground('paint', 'roadPaint') };
  // And every face says where it lies on its street, where it is laid by one (`across`): how far along it and how
  // far from its middle. A road's wheel paths and the slabs of a sidewalk are drawn from that. A sidewalk is in
  // slabs `SLAB` long, in rows from the back of its curb.
  const SLAB = 1.5, placedAt = new WeakMap<object, readonly [number, number, number, number]>();
  streets.face = (corners, color, toward, glass): void => {
    streets.finish(laying = painting ? STREET_FINISH.paint : madeOf(color));
    faceOf(corners, color, toward, glass);
    const marks = corners.map(corner => placedAt.get(corner));
    if (laying === 0 || toward[1] < 0.7 || marks.some(mark => !mark)) return;
    if (laying === STREET_FINISH.concrete) streets.on(marks.map(mark => { const [s, offset, half, walked] = mark!, top = Math.min(0.15, walked / 3), wide = Math.max(0.3, walked - top); return [s, Math.abs(offset) - half - top, SLAB, wide / Math.max(1, Math.round(wide / 1.3))] as const; }));
    else streets.on(marks.map(mark => { const [s, offset, half] = mark!; return [s, offset, half - Math.abs(offset), 1] as const; }));
  };
  const trees: Sites = { points: [] }, lamps: Sites = { points: [] }, parking: Sites = { points: [] }, curbs: Sites = { points: [] };
  const crossings: Sites = { points: [] }, signs: Sites = { points: [] }, names: Sites = { points: [] }, signals: Sites = { points: [] }, hydrants: Sites = { points: [] }, drains: Sites = { points: [] }, covers: Sites = { points: [] };
  const city = seed, drainsWanted = true;
  /**
   * Paint on the road, as it is after some years: a patch `wide` by `long`, laid by `spot` from 0 to 1 each way.
   * It is in pieces along its longer side, each a little more or less worn into the grey of the road.
   */
  const daub = (spot: (u: number, v: number) => Vec3, wide: number, long: number, color: Rgb, key: number): void => {
    const turned = wide > long, parts = Math.max(1, Math.round(Math.max(wide, long) / 0.5));
    for (let n = 0; n < parts; n++) {
      const [a, b] = [n / parts, (n + 1) / parts], corners = turned ? [spot(a, 0), spot(b, 0), spot(b, 1), spot(a, 1)] : [spot(0, a), spot(1, a), spot(1, b), spot(0, b)];
      const [x, , z] = corners[0], rubbed = paintWear * Math.min(1, Math.max(0, 0.42 + 0.9 * scuff(x / 5.3, z / 5.3) + 0.5 * (chance(key, n, seed + 61) - 0.5)));
      painted(() => streets.face(corners, mix(color, asphalt, rubbed * 0.8), [0, 1, 0]));
    }
  };
  // Each piece of street is laid in turn: its road and sidewalks, and the places along it.
  const lay = (street: Road, seed: number): void => {
    const { stations, half, walk, edge } = street, count = stations.length, cuts = driveways.filter(cut => cut.road === street.index);
    const own = (index: number, sort: number): number => 1 + Math.floor(chance(index, sort, seed) * 999983);
    const named = roads.length > 1 ? { street: street.index } : {};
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
      const wanted: [number, number, number][] = [], placed = props.treePlaces !== undefined && street.index === 0;
      if (props.treePlaces !== undefined && street.index === 0) {
        const given = props.treePlaces;
        if (!Array.isArray(given) || given.length > 2000 || !given.every(one => Array.isArray(one) && (one.length === 2 || one.length === 3) && one.every(n => typeof n === 'number' && Number.isFinite(n))))
          return invalid('treePlaces must be a list of at most 2000 places, each [how far along the road, 1 or -1 for its side] and, if wanted, what it has done to the paving: 0 to 3');
        for (const [far, side, wear] of given as [number, number, number?][]) wanted.push([far, side < 0 ? -1 : 1, wear === undefined ? -1 : Math.min(3, Math.max(0, Math.round(wear)))]);
      } else if (treesApart > 0) for (const way of [1, -1]) for (let far = treesApart * (way > 0 ? 0.5 : 1); far < total; far += treesApart) wanted.push([far, way, -1]);
      for (const [far, way, asked] of wanted) {
        const here = place(far), offset = way * (half + Math.min(0.9, walk / 2));
        if (far <= wellLong || far >= total - wellLong || !within(here.at[0] + here.left[0] * offset, here.at[1] + here.left[1] * offset)) continue;
        // None of the city's own planting by a signal, where its crown would hide the lights. (A tree a scene places stays.)
        if (!placed && signalSpots.some(([x, z]) => Math.hypot(x - here.at[0] - here.left[0] * offset, z - here.at[1] - here.left[1] * offset) < SIGNAL_CLEAR)) continue;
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
    // A road is not flat across: it is highest down its middle and falls to each gutter, so that rain runs off it
    // (`crown`, the fall as a share of half its width; the fall steepens from nothing at the middle to twice that
    // at the curb). Toward each end it flattens, to meet a junction or a cross street, which are level.
    const rise = (station: Station, offset: number): number => {
      const t = Math.abs(offset) / half;
      return t >= 1 ? 0 : crown * half * (1 - t * t) * smooth(Math.min(station.s, total - station.s) / 12);
    };
    /** How steeply the road falls toward the curb at a place across it. */
    const fallAt = (station: Station, offset: number): number => (Math.abs(offset) >= half ? 0 : 2 * crown * Math.abs(offset) / half * smooth(Math.min(station.s, total - station.s) / 12));
    const across = (station: Station, offset: number, lift: number): Vec3 => {
      const corner: Vec3 = [station.at[0] + station.left[0] * offset, station.y + lift + rise(station, offset), station.at[1] + station.left[1] * offset];
      placedAt.set(corner, [station.s, offset, half, walk]);
      return corner;
    };
    const strip = (k: number, from: number, to: number, liftFrom: number, liftTo: number, color: Rgb, toward: (station: Station) => Vec3): void => {
      const a = stations[k], b = stations[k + 1];
      streets.face([across(a, from, liftFrom), across(a, to, liftTo), across(b, to, liftTo), across(b, from, liftFrom)], color, toward(a));
      // (A painted line says where its two edges are.)
      if (laying === STREET_FINISH.paint && Math.abs(to - from) < 0.6) streets.across([0, 1, 1, 0]);
    };
    const up = (): Vec3 => [0, 1, 0];
    for (let k = 0; k < count - 1; k++) {
      // A road is not one grey: it is a little lighter or darker from one stretch to the next.
      // (In eight strips across, to follow its crown.)
      for (let n = -4; n < 4; n++) strip(k, half * n / 4, half * (n + 1) / 4, 0, 0, shade(asphalt, 0.94 + 0.12 * chance(Math.floor(stations[k].s / 14), 3, seed)), up);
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
          // (A place part of the way along a stretch looks across the road part of the way between its two ends:
          // on a bend each stretch would otherwise end square to its own start, and leave a wedge open to the next.)
          const turned = (a: readonly [number, number], b: readonly [number, number], t: number): [number, number] => { const x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t, l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
          const part = (t: number): Station => ({ ...from, s: from.s + long * t, y: from.y + (to.y - from.y) * t, at: [from.at[0] + (to.at[0] - from.at[0]) * t, from.at[1] + (to.at[1] - from.at[1]) * t], left: turned(from.left, to.left, t), along: turned(from.along, to.along, t) });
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
      // Paint wears: a line is paler in one stretch than the next.
      const faded = (way: number): Rgb => mix(paint, asphalt, 0.8 * paintWear * Math.min(1, Math.max(0, 0.42 + 0.9 * scuff(stations[k].at[0] / 5.3, stations[k].at[1] / 5.3) + 0.5 * (chance(k, way, seed + 63) - 0.5))));
      // (Laid along the street's line with its corners cut finer, so that it bends as a painted line does.)
      const line = (from: number, to: number, color: Rgb): void => painted(() => {
        const corner = (n: number, offset: number): Vec3 => {
          const station = stations[n], [x, z] = street.soft[n], before = street.soft[Math.max(0, n - 1)], after = street.soft[Math.min(count - 1, n + 1)];
          const long = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1, left: Flat = n === 0 || n === count - 1 ? station.left : [(after[1] - before[1]) / long, -(after[0] - before[0]) / long];
          return [x + left[0] * offset, station.y + 0.012 + rise(station, offset), z + left[1] * offset];
        };
        streets.face([corner(k, from), corner(k, to), corner(k + 1, to), corner(k + 1, from)], color, [0, 1, 0]);
        streets.across([0, 1, 1, 0]);
      });
      if (lines === 'double') { for (const way of [1, -1]) line(mid + way * 0.09, mid + way * 0.21, faded(way)); }
      else if (lines === 'dashed' && Math.floor(stations[k].s / 3) % 3 === 0) line(mid - 0.06, mid + 0.06, faded(0));
    }

    // A cross street at each end (`cross`): the street's own half of it, level, as a street is where two meet on a
    // hill. Past the last lot the sidewalk turns the corner, round, and runs along the lots' side; the road goes on
    // through it to the cross street's asphalt, with a crosswalk painted where people cross and a line to stop at
    // before it.
    if (cross > 0) for (const [end, out, far, node] of [[stations[0], -1, 0, street.ends[0]], [stations[count - 1], 1, total, street.ends[1]]] as const) {
      if (node >= 0) continue;
      const span = edge + plot, lip = walk > 0 ? curb : 0, round = Math.min(walk, 2.4), white: Rgb = [0.8, 0.8, 0.78];
      const o: Flat = [end.along[0] * out, end.along[1] * out], outward: Vec3 = [o[0], 0, o[1]], inward: Vec3 = [-o[0], 0, -o[1]];
      const at = (x: number, t: number, lift: number): Vec3 => [end.at[0] + end.left[0] * x + o[0] * t, end.y + lift, end.at[1] + end.left[1] * x + o[1] * t];
      const flat = (x0: number, x1: number, t0: number, t1: number, lift: number, color: Rgb): void => {
        streets.face([at(x0, t0, lift), at(x1, t0, lift), at(x1, t1, lift), at(x0, t1, lift)], color, [0, 1, 0]);
        if (laying === STREET_FINISH.paint && Math.abs(t1 - t0) < 0.6) streets.across([0, 0, 1, 1]);
      };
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
      if (walk >= 1.6) for (const t of [0.2, walk - 0.5]) painted(() => flat(-half + 0.2, half - 0.2, t, t + 0.3, 0.012, white));
      if (total > 12) {
        const a = place(far - out * 1.3), b = place(far - out * 1.0), from = -out * 0.35, to = -out * (half - 0.15);
        painted(() => { streets.face([across(a, from, 0.012), across(a, to, 0.012), across(b, to, 0.012), across(b, from, 0.012)], white, [0, 1, 0]); streets.across([0, 0, 1, 1]); });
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
    // Places along the street, for a scene to stand things at: trees and lamps in the sidewalk by the curb, and cars
    // at the curb where there is room for one.
    // A crossing is lit: at the end of each street that comes to one there is a lamp at the corner, on one side,
    // so each corner of a crossing has its own and the crossing is the brightest place in the street.
    // Streets are not all lit alike. Of every street, `mains` are main streets, with a lamp twice as often, and as
    // many again are quiet ones with lamps down one side only: from the air a town is a few bright lines and the
    // dim streets between them. Which a street is goes by the whole street and not by its blocks: it is one or the
    // other from end to end.
    const rank = rankOf(street.route), main = classes[rank].lamps < 1, quiet = rank === 'quiet';
    const lampsApart = lampsEvery * classes[rank].lamps, ranked = main ? { main: 1 } : quiet ? { quiet: 1 } : {};
    const cornerLit = (end: 0 | 1): boolean => lampsApart > 0 && walk >= 1.2 && total > 2 * CORNER_LAMP_KEEPS && street.ends[end] >= 0 && junctions[street.ends[end]].arms.length >= 3;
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
          trees.points.push({ position, attributes: { seed: own(Math.round(one.s * 10), 2 + way), station: round(one.s), way, wear: one.wear, root: one.toward, ...aims, ...named } });
        }
        if (lampsApart > 0 && !(quiet && way < 0)) for (let s = lampsApart * (way > 0 ? 0.25 : 0.75); s < total; s += lampsApart) {
          // (Where the street meets a crossing, the crossing's own lamp stands on this side: see below.)
          if (cornerLit(way > 0 ? 0 : 1) && Math.abs(s - (way > 0 ? 0 : total)) < CORNER_LAMP_KEEPS) continue;
          // A lamp does not stand under a tree, whose crown would take its light and blaze with it: where one is
          // nearer than a crown's reach, the lamp is moved along the curb, no further than a quarter of the way to
          // the next lamp, to where the trees on its side are furthest off (and at the least it is past the well).
          const off = (at: number): number => planted.reduce((least, one) => (one.way === way ? Math.min(least, Math.abs(one.s - at)) : least), Infinity);
          let clear = s;
          if (off(s) < LAMP_CLEAR) {
            for (let step = 0.5; step <= lampsApart / 4 && off(clear) < LAMP_CLEAR; step += 0.5) {
              for (const to of [s + step, s - step]) if (to > 1 && to < total - 1 && off(to) > off(clear) + 1e-9) clear = to;
            }
            if (off(clear) < wellLong / 2 + 0.5) clear = s + wellLong / 2 + 0.8;
          }
          const station = place(clear), position = across(station, way * (half + 0.45), bedded(clear, way) ? curb - soil : curb);
          if (inside(position) && !dropped(s, way)) lamps.points.push({ position, tangent: [station.along[0] * way, 0, station.along[1] * way], side: [-station.left[0] * way, 0, -station.left[1] * way], attributes: { seed: own(lamps.points.length, 5 + way), station: round(s), way, ...ranked, ...named } });
        }
      }
    }
    // At a junction: a line to stop at on the side that drives up to it, a drain in each gutter where the street
    // runs down to it, and by one of a junction's corners a hydrant.
    const fire: { s: number; way: number }[] = [];
    for (const end of [0, 1] as const) {
      const node = street.ends[end];
      if (node < 0) continue;
      const junction = junctions[node], out = end ? 1 : -1, far = end ? total : 0, near = -out;
      if (junction.arms.length >= 3 && control !== 'none' && total > 12) {
        const a = place(far - out * 0.85), b = place(far - out * 0.5), from = near * (lines === 'none' ? 0.1 : 0.32), to = near * (half - 0.15);
        daub((u, v) => { const here = place(a.s + (b.s - a.s) * v); return across(here, from + (to - from) * u, 0.012); }, Math.abs(to - from), Math.abs(b.s - a.s), white, node * 16 + end + 3);
      }
      const falls = place(far - out * Math.min(14, total / 2)).y - junction.y;
      if (drainsWanted && falls > -0.15) for (const way of [1, -1]) {
        const s = far - out * 1.9, station = place(s), slope = tilt(s), length = Math.hypot(1, slope);
        drains.points.push({ position: across(station, way * (half - 0.3), 0.004), tangent: [station.along[0] / length, slope / length, station.along[1] / length], side: [-station.along[1], 0, station.along[0]], attributes: { seed: own(node * 4 + end * 2 + (way > 0 ? 1 : 0), 31), station: round(s), way, ...named } });
      }
      if (cornerLit(end)) {
        // (As near the corner as the trees on its side leave it clear of their crowns, and no further back than a few strides.)
        const clearOf = (at: number): number => planted.reduce((least, one) => (one.way === near ? Math.min(least, Math.abs(one.s - at)) : least), Infinity);
        let back = 1.6;
        for (let to = 1.6; to <= 8.01 && clearOf(far - out * back) < LAMP_CLEAR; to += 0.8) if (clearOf(far - out * to) > clearOf(far - out * back)) back = to;
        const s = far - out * back, station = place(s), position = across(station, near * (half + 0.45), curb);
        if (inside(position)) lamps.points.push({ position, tangent: [station.along[0] * near, 0, station.along[1] * near], side: [-station.left[0] * near, 0, -station.left[1] * near], attributes: { seed: own(node * 4 + end, 6 + near), station: round(s), way: near, corner: 1, ...ranked, ...named } });
      }
      const chosen = junction.arms[Math.floor(chance(node, 3, city + 41) * junction.arms.length)];
      if (walk >= 1.2 && chosen.road === street.index && chosen.end === end) {
        const s = far - out * 3.1, station = place(s);
        hydrants.points.push({ position: across(station, near * (half + 0.5), curb), tangent: [station.along[0] * near, 0, station.along[1] * near], side: [-station.left[0] * near, 0, -station.left[1] * near], attributes: { seed: own(node, 33), station: round(s), way: near, ...named } });
        fire.push({ s, way: near });
      }
    }
    // The curb that is free to stand at: what a driveway, a hydrant and the approach to a junction leave. Each free
    // length is a place of its own (`curbs`), and holds as many cars as fit in it, none of them forced: a short
    // length takes a short car or none, and no car stands across a driveway.
    if (park >= 1.6) for (const way of [1, -1].filter(side => parkedOn[side])) {
      const taken: [number, number][] = [[-Infinity, street.ends[0] >= 0 ? 6.5 : 2.6], [total - (street.ends[1] >= 0 ? 6.5 : 2.6), Infinity]];
      for (const cut of cuts) if (cut.way === way) taken.push([cut.s - cut.half - 0.1, cut.s + cut.half + 0.1]);
      for (const one of fire) if (one.way === way) taken.push([one.s - 3, one.s + 3]);
      taken.sort((a, b) => a[0] - b[0]);
      let from = taken[0][1];
      for (const [begin, finish] of taken.slice(1)) {
        const room = begin - from, start = from;
        from = Math.max(from, finish);
        if (room < 3.2) continue;
        const middle = start + room / 2, station = at(middle), slope = tilt(middle), length = Math.hypot(1, slope), key = Math.round(middle * 10);
        const lie = (s: number, space: number): Sites['points'][number] => {
          // People do not park to a line. Less `neat`, each car stands a little nearer the curb or further from it
          // (never over it), a little askew, and a little forward or back in its space (never out of it).
          const id = Math.round(s * 10), off = (n: number): number => untidy * (chance(id, n + way, seed + 9) * 2 - 1);
          // All of it within the row that is parked in (`park` wide): a car 1.9 m wide and 2.5° askew, 0.08 m nearer the
          // curb than the middle of the row, is still clear of the curb, and one 0.15 m further out is still in the row.
          const here = at(s + 0.12 * off(71)), lean = tilt(s), long = Math.hypot(1, lean), slack = Math.max(0, Math.min(1, (park - 2.1) / 0.2)), out = slack * (0.035 * untidy + 0.115 * off(72)), askew = slack * 2.5 * off(73) * Math.PI / 180;
          const c = Math.cos(askew), d = Math.sin(askew), along: [number, number] = [here.along[0] * c - here.along[1] * d, here.along[0] * d + here.along[1] * c];
          // On a hill a driver turns the wheels so that a car that rolls is stopped by the curb: toward it facing down
          // the hill, away from it facing up. A car keeps to the right, so the curb is on its right. Most do; some forget.
          const down = way * lean > 0, steer = Math.abs(lean) > 0.03 && chance(id, 74 + way, seed + 9) < 0.8 ? (down ? -1 : 1) * (chance(id, 75, seed + 9) < 0.5 ? 24 : 30) : 0;
          // A car keeps to the right: on the left of the route it faces back down it.
          // (A car stands on the road as it slopes to the gutter: its curb side a little lower.)
          return { position: across(here, way * (half - Math.max(1.08, park / 2) - out), 0), tangent: [-way * along[0] / long, -way * lean / long, -way * along[1] / long], side: [way * along[1], -fallAt(here, half - Math.max(1.08, park / 2) - out), -way * along[0]], attributes: { seed: own(id, 8 + way), station: round(s), way, slope: round(lean), length: round(space), steer, ...named } };
        };
        const whole = { position: across(station, way * (half - Math.max(1.08, park / 2)), 0), tangent: [-way * station.along[0] / length, -way * slope / length, -way * station.along[1] / length] as Vec3, side: [way * station.along[1], 0, -way * station.along[0]] as Vec3, attributes: { seed: own(key, 12 + way), station: round(middle), way, slope: round(slope), length: round(room), ...named } };
        if (inside(whole.position)) curbs.points.push(whole);
        if (!(cars > 0)) continue;
        // The cars that fit, each in a space of its own size, and what is left over shared out between them.
        const spaces: number[] = [];
        for (let left = room, n = 0; ; n++) {
          // A space for a small car, a middling one or a long one; and where none of those fits, for a very short car if that does.
          const sizes = [4.6, 5.2, 5.9].filter(space => space <= left), fits = sizes.length ? sizes : left >= 3.2 ? [3.2] : [];
          if (!fits.length) break;
          const space = fits[Math.floor(chance(key + n, way, seed + 6) * fits.length)];
          spaces.push(space);
          left -= space;
        }
        // What is left over lies between them: shared out evenly where people park neatly, unevenly where they do not.
        const over = room - spaces.reduce((sum, space) => sum + space, 0), shares = Array.from({ length: spaces.length + 1 }, (_, n) => 1 + untidy * 0.9 * (chance(key + n, way, seed + 7) * 2 - 1)), shared = shares.reduce((sum, share) => sum + share, 0);
        let s = start;
        spaces.forEach((space, n) => {
          s += over * shares[n] / shared;
          const one = lie(s + space / 2, space);
          if (chance(key + n, way, seed + 5) < cars && inside(one.position)) parking.points.push(one);
          s += space;
        });
      }
    }
  };
  for (const street of roads) { streets.lay(0, 1 + street.index * 131 + Math.abs(seed % 1000) * 7919); lay(street, seed + street.index * 7919); }
  streets.lay(0, 0);

  // The junctions. Each is level. Its asphalt reaches out to where each way in is cut square; between each two
  // ways in is a corner of sidewalk with a rounded curb, and where people cross from it the curb is let down in a
  // ramp, with a strip of raised domes at its foot for a cane or a foot to find. A crossing is painted over each
  // way in. Where the sidewalk runs straight past a street that ends, it is carried on unbroken.
  const ccw = (v: Flat): Flat => [-v[1], v[0]], cw = (v: Flat): Flat => [v[1], -v[0]];
  for (const [index, junction] of junctions.entries()) {
    const arms = junction.arms, n = arms.length;
    if (!n) continue;
    const { at: centre, y } = junction, key = index + 1, ownSeed = (sort: number): number => 1 + Math.floor(chance(key, sort, seed + 70) * 999983);
    const spot = (arm: Arm, t: number, side: Flat, off: number, lift = 0): Vec3 => [centre[0] + arm.out[0] * t + side[0] * off, y + lift, centre[1] + arm.out[1] * t + side[1] * off];
    const flatOf = (v: Vec3): Flat => [v[0], v[2]], outward = (v: Vec3): Vec3 => [v[0] - centre[0], 0, v[2] - centre[1]];
    const dark = shade(asphalt, 0.94 + 0.12 * chance(key, 3, seed + 50)), rim: Vec3[] = [];
    const skirt = (a: Vec3, b: Vec3): void => streets.face([a, b, [b[0], y - 1.2, b[2]], [a[0], y - 1.2, a[2]]], base, outward([(a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2]));
    const kerb = (a: Vec3, b: Vec3, liftA: number, liftB: number): void => {
      if (liftA <= 0 && liftB <= 0) return;
      streets.face([a, b, [b[0], y + liftB, b[2]], [a[0], y + liftA, a[2]]], stone, [centre[0] - (a[0] + b[0]) / 2, 0, centre[1] - (a[2] + b[2]) / 2]);
    };
    let namedAt = 0;
    for (let i = 0; i < n; i++) {
      const a = arms[i], b = arms[(i + 1) % n], met = meeting(a, b), pa = ccw(a.out), pb = cw(b.out);
      const lipA = a.walk > 0 ? curb : 0, lipB = b.walk > 0 ? curb : 0, tone = shade(paving, 0.95 + 0.1 * chance(key, i, seed + 51));
      rim.push(spot(a, a.cut, cw(a.out), a.half), spot(a, a.cut, pa, a.half));
      const aCurb = spot(a, a.cut, pa, a.half), bCurb = spot(b, b.cut, pb, b.half), aBack = spot(a, a.cut, pa, a.edge, lipA), bBack = spot(b, b.cut, pb, b.edge, lipB);
      const up = (v: Vec3, lift: number): Vec3 => [v[0], y + lift, v[2]];
      if (met.kind === 'straight') {
        // No street on this side: the sidewalk goes straight on, scored as it is along the street.
        if (a.walk > 0 && b.walk > 0) {
          streets.face([up(aCurb, lipA), up(bCurb, lipB), bBack, aBack], tone, [0, 1, 0]);
          kerb(aCurb, bCurb, lipA, lipB);
          const long = Math.hypot(bCurb[0] - aCurb[0], bCurb[2] - aCurb[2]), top = Math.min(0.15, a.walk / 3);
          for (let s = 1.5; s < long - 0.3; s += 1.5) {
            const t = s / long, inner = up(aCurb, lipA + 0.004).map((c, j) => c + (up(bCurb, lipB + 0.004)[j] - c) * t) as Vec3, outer = up(aBack, 0.004).map((c, j) => c + (up(bBack, 0.004)[j] - c) * t) as Vec3;
            const dx = (bCurb[0] - aCurb[0]) / long * 0.0055, dz = (bCurb[2] - aCurb[2]) / long * 0.0055, begin = top / Math.max(0.1, a.walk);
            const from: Vec3 = [inner[0] + (outer[0] - inner[0]) * begin, inner[1], inner[2] + (outer[2] - inner[2]) * begin];
            streets.face([[from[0] - dx, from[1], from[2] - dz], [from[0] + dx, from[1], from[2] + dz], [outer[0] + dx, outer[1], outer[2] + dz], [outer[0] - dx, outer[1], outer[2] - dz]], shade(paving, 0.8), [0, 1, 0]);
          }
        }
        skirt(aBack, bBack);
        continue;
      }
      if (met.kind === 'outside' || !(a.walk > 0 && b.walk > 0)) {
        // The outside of a bend, or streets with no sidewalk: the curbs run on to where they meet.
        const meets = spot(a, met.curbA, pa, a.half), behind = spot(a, met.backA, pa, a.edge, Math.max(lipA, lipB));
        rim.push(meets);
        if (a.walk > 0) { streets.face([up(aCurb, lipA), up(meets, lipA), behind, aBack], tone, [0, 1, 0]); kerb(aCurb, meets, lipA, lipA); }
        if (b.walk > 0) { streets.face([up(meets, lipB), up(bCurb, lipB), bBack, behind], tone, [0, 1, 0]); kerb(meets, bCurb, lipB, lipB); }
        skirt(aBack, behind);
        skirt(behind, bBack);
        continue;
      }
      // A corner. Its curb is a part of a circle that touches both curbs.
      const lip = curb, r = Math.min(a.walk, b.walk, 2.4), cot = 1 / Math.tan(met.angle / 2), ta = met.curbA + r * cot, tb = met.curbB + r * cot;
      const middle = flatOf(spot(a, ta, pa, a.half + r)), sweep = Math.PI - met.angle;
      const ray = (phi: number): Flat => { const c = Math.cos(phi), s = Math.sin(phi); return [-pa[0] * c - pa[1] * s, pa[0] * s - pa[1] * c]; };
      // The ramp: at the middle of the corner, as wide as two people, flared each side, and as long as the curb is high eight times over.
      const ramped = n >= 3 && r >= 1.6, mid = sweep / 2, alpha = Math.min(0.72 / r, sweep * 0.3), beta = alpha + Math.min(0.5 / r, sweep * 0.15), reach = Math.min(1.3, r - 0.3);
      const liftAt = (rho: number, phi: number): number => {
        if (!ramped) return lip;
        const off = Math.abs(phi - mid), f = off <= alpha ? 1 : Math.max(0, 1 - (off - alpha) / (beta - alpha)), g = Math.min(1, Math.max(0, (rho - (r - reach)) / reach));
        return lip * (1 - 0.92 * f * g);
      };
      const point = (rho: number, phi: number, extra = 0): Vec3 => { const [dx, dz] = ray(phi); return [middle[0] + dx * rho, y + liftAt(rho, phi) + extra, middle[1] + dz * rho]; };
      const steps = Math.max(6, Math.ceil(sweep / (Math.PI / 2) * 14));
      const turnsAt = [...new Set([...Array.from({ length: steps + 1 }, (_, k) => sweep * k / steps), ...(ramped ? [mid - beta, mid - alpha, mid + alpha, mid + beta] : [])].map(phi => Math.round(phi * 1e6) / 1e6))].sort((p, q) => p - q);
      const rings = ramped ? [0, r - reach, r - 0.72, r - 0.1, r] : [0, r];
      for (let k = 0; k + 1 < turnsAt.length; k++) {
        const [p0, p1] = [turnsAt[k], turnsAt[k + 1]];
        for (let j = 0; j + 1 < rings.length; j++) {
          const [r0, r1] = [rings[j], rings[j + 1]], domed = ramped && j === 2 && p0 >= mid - alpha - 1e-6 && p1 <= mid + alpha + 1e-6;
          const color = domed ? tactile : ramped && liftAt(r1, (p0 + p1) / 2) < lip - 1e-4 ? shade(tone, 0.94) : tone;
          streets.face([point(r0, p0), point(r1, p0), point(r1, p1)], color, [0, 1, 0]);
          if (r0 > 0) streets.face([point(r0, p0), point(r1, p1), point(r0, p1)], color, [0, 1, 0]);
        }
        const [c0, c1] = [point(r, p0), point(r, p1)];
        kerb([c0[0], y, c0[2]], [c1[0], y, c1[2]], c0[1] - y, c1[1] - y);
      }
      for (const phi of turnsAt.slice(1, -1)) { const [dx, dz] = ray(phi); rim.push([middle[0] + dx * r, y, middle[1] + dz * r]); }
      const tanA = spot(a, ta, pa, a.half), tanB = spot(b, tb, pb, b.half);
      if (ta < a.cut - 1e-3) { rim.splice(rim.length - (turnsAt.length - 2), 0, tanA); kerb(aCurb, tanA, lip, lip); }
      if (tb < b.cut - 1e-3) { rim.push(tanB); kerb(tanB, bCurb, lip, lip); }
      // The domes: rows of small studs across the foot of the ramp.
      if (ramped) for (let rho = r - 0.66; rho < r - 0.14; rho += 0.1) for (let arc = -alpha * rho + 0.06; arc < alpha * rho - 0.04; arc += 0.1) {
        const phi = mid + arc / rho, w = 0.021 / rho, stud = (dr: number, dp: number): Vec3 => point(rho + dr, phi + dp, 0.005);
        streets.face([stud(-0.021, -w), stud(0.021, -w), stud(0.021, w), stud(-0.021, w)], shade(tactile, 1.16), [0, 1, 0]);
      }
      // The rest of the corner, out to the backs of the two sidewalks, is level.
      const behind = spot(a, met.backA, pa, a.edge, lip), fan = [aBack, up(aCurb, lip), up(tanA, lip), [middle[0], y + lip, middle[1]] as Vec3, up(tanB, lip), up(bCurb, lip), bBack];
      for (let k = 0; k + 1 < fan.length; k++) streets.face([behind, fan[k], fan[k + 1]], tone, [0, 1, 0]);
      skirt(aBack, behind);
      skirt(behind, bBack);
      // A joint where the corner's paving meets each street's.
      for (const [arm, side] of [[a, pa], [b, pb]] as const) {
        const top = Math.min(0.15, arm.walk / 3);
        streets.face([spot(arm, arm.cut - 0.022, side, arm.half + top, lip + 0.004), spot(arm, arm.cut, side, arm.half + top, lip + 0.004), spot(arm, arm.cut, side, arm.edge, lip + 0.004), spot(arm, arm.cut - 0.022, side, arm.edge, lip + 0.004)], shade(paving, 0.6), [0, 1, 0]);
      }
      // The names of the two streets, on a post at the corner; at a crossroads, at two corners of it.
      if (n >= 3 && (namedAt === 0 || (namedAt === 1 && i >= 2))) {
        const [dx, dz] = ray(sweep * 0.2), post: Vec3 = [middle[0] + dx * (r - 0.5), y + lip, middle[1] + dz * (r - 0.5)], side = ccw(a.out);
        names.points.push({ position: post, tangent: [a.out[0], 0, a.out[1]], side: [side[0], 0, side[1]], text: a.name, cross: b.name, attributes: { seed: ownSeed(40 + i), junction: index } } as Sites['points'][number]);
        namedAt++;
      }
    }
    for (let k = 0; k < rim.length; k++) streets.face([[centre[0], y, centre[1]], rim[k], rim[(k + 1) % rim.length]], dark, [0, 1, 0]);
    crossings.points.push({ position: [centre[0], y, centre[1]], attributes: { seed: ownSeed(1), arms: n, junction: index } });
    if (n < 3) continue;
    // A cover over the sewer where the streets cross.
    const first = arms[0], lid = ccw(first.out);
    covers.points.push({ position: [centre[0] + first.out[0] * 1.1 + lid[0] * 0.8, y + 0.004, centre[1] + first.out[1] * 1.1 + lid[1] * 0.8], tangent: [first.out[0], 0, first.out[1]], side: [lid[0], 0, lid[1]], attributes: { seed: ownSeed(2), junction: index } });
    for (const [i, arm] of arms.entries()) {
      const left = ccw(arm.out), right = cw(arm.out), lip = arm.walk > 0 ? curb : 0;
      // A crossing over each way in, between the corners each side of it.
      const inner = Math.max(...arms.filter(other => other !== arm).map(other => other.half * Math.abs(Math.sin(other.turn - arm.turn)))) + 0.15, t1 = arm.cut - 0.12, t0 = Math.max(inner, t1 - 2.6), reach = arm.half - 0.2;
      if (crossing !== 'none' && t1 - t0 >= 1.2) {
        const bar = (from: number, to: number, u0: number, u1: number, mark: number): void => daub((u, v) => spot(arm, from + (to - from) * v, left, u0 + (u1 - u0) * u, 0.012), Math.abs(u1 - u0), Math.abs(to - from), white, key * 64 + i * 16 + mark);
        if (crossing !== 'bars') { bar(t0, t0 + 0.3, -reach, reach, 0); bar(t1 - 0.3, t1, -reach, reach, 1); }
        if (crossing !== 'lines') {
          const wide = crossing === 'bars' ? 0.6 : 0.4, apart = crossing === 'bars' ? 1.2 : 0.9, count = Math.max(1, Math.floor((2 * reach - wide) / apart) + 1), begin = -(count - 1) * apart / 2;
          for (let k = 0; k < count; k++) bar(crossing === 'bars' ? t0 : t0 + 0.3, crossing === 'bars' ? t1 : t1 - 0.3, begin + k * apart - wide / 2, begin + k * apart + wide / 2, 2 + k);
        }
      }
      // What tells traffic to stop, on its right as it drives up: a sign at its own corner, or a signal on a mast over
      // the road, across the junction from it (`signalSide far`) where one who waits at the line looks.
      if (controlAt(junction) === 'stops') signs.points.push({ position: spot(arm, arm.cut + 1, right, arm.half + (arm.walk > 0 ? 0.5 : 0.7), lip), tangent: [right[0], 0, right[1]], side: [arm.out[0], 0, arm.out[1]], kind: 'stop', attributes: { seed: ownSeed(10 + i), junction: index, street: arm.road } } as Sites['points'][number]);
      else if (controlAt(junction) === 'signals') {
        // Which street of the junction it stands on: 0 for the widest way in and the way across from it, 1 for the
        // street that crosses them. Signals that go round take their turn by it.
        const lead = arms.reduce((a, b) => (b.half > a.half + 1e-9 ? b : a)), along = Math.abs(arm.out[0] * lead.out[0] + arm.out[1] * lead.out[1]) / (Math.hypot(arm.out[0], arm.out[1]) * Math.hypot(lead.out[0], lead.out[1]) || 1);
        const { on, side, tangent, reach } = signalStand(arms, arm, signalSide === 'far'), [t, off] = signalSet(on);
        const stands = { position: spot(on, t, side, off, on.walk > 0 ? curb : 0), tangent: [tangent[0], 0, tangent[1]] as Vec3, side: [reach[0], 0, reach[1]] as Vec3 };
        signals.points.push({ ...stands, attributes: { seed: ownSeed(20 + i), junction: index, street: arm.road, phase: along >= Math.SQRT1_2 ? 0 : 1 } });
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

  // A tree in some back yards (`gardens`): toward the back of the lot, to one side or the other.
  const gardenTrees: Sites = { points: [] };
  if (gardens > 0) lots.forEach((one, index) => {
    if (chance(index, 11, seed + 85) >= gardens) return;
    const back = one.deep / 2 - 2.6 - 2.4 * chance(index, 12, seed + 85), aside = (chance(index, 13, seed + 85) - 0.5) * Math.max(0, one.width - 4.4);
    gardenTrees.points.push({ position: [one.middle[0] - one.out[0] * back + one.along[0] * aside, one.y, one.middle[1] - one.out[1] * back + one.along[1] * aside], attributes: { seed: own(index, 14), station: round(one.station), way: one.way, height: round(3.5 + 3.5 * chance(index, 15, seed + 85)), ...(roads.length > 1 && { street: one.road }) } });
  });
  beyondTrees.forEach((one, k) => gardenTrees.points.push({ position: [round(one.at[0]), round(one.at[1]), round(one.at[2])], attributes: { seed: own(lots.length + k, 14), station: round(one.station), way: one.way, height: round(one.tall), outskirt: 1 } }));

  // With `build lots` the city stands no houses: a row of the scene's own does, from the lots.
  const none = { kind: 'merge', geometries: [] as unknown[] };
  const sites: Sites = { points: lots.map((one, index) => {
    const from = one.deep / 2 - behind - stood / 2;
    return {
      position: [one.middle[0] + one.out[0] * from, one.y, one.middle[1] + one.out[1] * from], side: [one.out[0], 0, one.out[1]],
      attributes: { seed: own(index, 1), width: round(Math.max(2, one.width - gap)), depth: round(stood), station: round(one.station), way: one.way, height: round(one.y), slope: round(one.slope) },
    };
  }) };

  return {
    land: { ...made(land), surface: 'grass' } as Made, streets: made(streets), outskirts: made(town), outskirtsWindows: made(panes), ...(build === 'lots' ? { houses: none, glass: none, yards: none } : { houses: built.geometry, glass: built.glass, yards: built.ground }), lots: build === 'lots' ? places : { points: places.points }, sites, trees, lamps, parking,
    curbs, junctions: crossings, signs, names, signals, shoplights, hydrants, drains, covers, gardenTrees,
    grid: { extent: [-width / 2, -depth / 2, width / 2, depth / 2], columns, rows, heights },
    country: wide ?? { extent: [-width / 2, -depth / 2, width / 2, depth / 2], columns, rows, heights },
    route: { primitive: 'curve', vertices: roads[0].stations.map((station): Vec3 => [station.at[0], station.y, station.at[1]]) },
    // (Each piece's line is the top of its road's crown.)
    pieces: roads.map(one => ({ primitive: 'curve', vertices: one.stations.map((station): Vec3 => [station.at[0], station.y + crown * one.half * smooth(Math.min(station.s, one.total - station.s) / 12), station.at[1]]) })),
  };
}
