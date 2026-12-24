import { type ContextValue, type ContextValues, deferGeometry, deferringGeometry, fail, freeze, isDeferredGeometry, plainerGeometry } from '@constructive-3d/core';
import { tiled } from '@constructive-3d/kit';

import { evaluateBuilding } from './grammar.js';
import { type BuildingKind, buildingKinds } from './kinds.js';
import { colorOf, type Invalid, Mesh as Builder, type Rgb, shade } from './mesh.js';
import { fenceMesh } from './ornament.js';

/**
 * One building's mesh, to be made when it is wanted: its key is everything it is made from, so the same building
 * is one geometry in every row that has it. (Out here, so that it keeps hold of nothing of the row that asked.)
 */
const later = (path: string, props: ContextValues, kinds: Readonly<Record<string, BuildingKind>>, which: string): unknown =>
  deferGeometry(`building ${kinds === buildingKinds ? '' : path + ' '}${which} ${JSON.stringify(props)}`, () => evaluateBuilding({ path, props }, kinds)[which]);

/** The numbers of a row, as they come. */
export const rowDefaults = { count: 6, lot: 8, depth: 14, yard: 0, gap: 0, setback: -1, variety: 8, run: 3, histories: 3, near: 120, far: 420, cell: 64, porchLights: 0.45, seed: 1 };
/** How strong a light over a door is, as a rule: a street lamp's pool is some thirty times as strong. */
export const PORCH_LIGHT = 0.7;
/** A yard's fence is made in lengths from this, each this many times the last, and at this height: see where a row lays its fences. */
export const FENCE_LEAST = 0.6, FENCE_STEP = 1.125, FENCE_HEIGHT = 1.8;
export const rowChoices = { detail: ['lod', 'full', 'panels', 'mass'], surfaces: ['mesh', 'image'], ground: ['none', 'lots'] } as const;
/** The kinds a row is made of when none are named: San Francisco's painted houses. */
export const rowKinds = ['italianate', 'victorian', 'queenanne', 'edwardian'] as const;
export const rowNotes: Readonly<Record<string, string>> = {
  count: 'Without `points`: how many lots there are, side by side along x.',
  lot: 'The width of each lot, where a point does not give its own.',
  depth: 'How deep each building is, front wall to back. A shallow lot leaves less.',
  yard: 'Without `points`: how deep the open ground behind each building is. A point\'s lot has what its own depth leaves.',
  gap: 'The slot left between two neighbours. None, as a rule: the houses of a row stand wall to wall.',
  setback: 'How far the front wall stands back from the front of the lot, for the steps. -1: as far as the longest steps of the row reach, so that no step is on the sidewalk.',
  variety: 'How many different buildings are made. Each is drawn on every lot it is given to, and no two neighbours are the same one.',
  run: 'The most lots in a row that one builder built: houses to one plan, some as mirrored pairs. 1: every house to a plan of its own.',
  histories: 'How many lives a house of one plan can have had since: each its own paint and its own back. 1: houses of a plan are all alike.',
  near: 'With `detail lod`: from here, a group of buildings is drawn as flat panels. Nearer, each is itself: in full to two fifths of the way here, and from there in fewer triangles, with what is too small to see from so far left out.',
  far: 'With `detail lod`: from here, as plain boxes.',
  cell: 'With `detail lod`: buildings are grouped by squares of ground this wide, and each group changes its level by its own distance.',
  porchLights: 'How many of the houses leave a light on over the front door of an evening, from 0, none, to 1, all. About a fifth as many have one over the garage. They are in `lantern`, for a scene to make glow, and `fittings` says what light each is.',
  seed: 'Another row: other buildings, in another order.',
};
/** The rows already built from lots that say how they are built on, by those lots. */
const rows = new WeakMap<object, { kinds: unknown; row: ContextValues }>();
/** The glass of a house brought out to stand on its plain shape, made once for each. */
const stoodOut = new WeakMap<object, object>();
/** And the flat panes of a house that say how much of each window is glass. */
const plainPanes = new WeakMap<object, object>();
/** How much of a window's opening is glass that shows its room: its frame and its sashes hide about a fifth. */
export const PANE_SHOWS = 0.78;
/** A row makes at most this many different meshes at each level. */
export const rowMost = 192;

type Vec3 = [number, number, number];
type Mesh = { positions: readonly number[]; indices: readonly number[] };
/** What a lot says of its own building, where it says anything: its kind, its floors and its options. */
interface Own { kind?: string; floors?: number; params?: Record<string, unknown> }
interface Lot { at: Vec3; side: readonly [number, number]; width: number; deep: number; slope: number; corner: number; own?: Own; tint?: Vec3 }

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const triple = (value: unknown): value is Vec3 => Array.isArray(value) && value.length === 3 && value.every(Number.isFinite);
/** A number from 0 up to 1 for a whole number and a seed, the same every time. */
const chance = (i: number, seed: number): number => {
  let h = (Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(seed + 7, 0x85ebca6b)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39) >>> 0;
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

/**
 * `buildingRow`: a building on every lot, each lot's front to its street, no two neighbours alike. A few different
 * buildings are made (`variety`) and each is drawn at every lot it is given to. The lots are `points` (each a
 * place, with `side` the way its front looks and `lot` its width and depth), or `count` lots side by side along x
 * with their fronts on the x axis, looking toward +z.
 */
export function evaluateRow({ path, props: asked, inputs }: { path: string; props: ContextValues; inputs: ContextValues }, kinds: Readonly<Record<string, BuildingKind>> = buildingKinds): ContextValues {
  const invalid: Invalid = message => fail('invalid-geometry', `${path}: ${message}`);
  // The lots: the points given, or a row along x. Lots that say how they are to be built on (a city's do, as `row`)
  // are built that way, whatever the row's own settings: the street was laid out for those houses.
  const places = inputs.points ?? asked.points;
  const told = isRecord(places) && places.row !== undefined ? places.row : {};
  if (!isRecord(told)) return invalid('points.row must be settings of a row: names and values');
  const props: ContextValues = { ...asked, ...told as ContextValues };
  // Lots that say how they are built on are built on once: whoever asks again with the same lots has the same row.
  const kept = isRecord(places) && places.row !== undefined ? rows.get(places) : undefined;
  if (kept && kept.kinds === kinds) return kept.row;
  const number = (name: keyof typeof rowDefaults, least: number, most: number, whole = false): number => {
    const value = props[name] ?? rowDefaults[name];
    return typeof value === 'number' && Number.isFinite(value) && value >= least && value <= most && (!whole || Number.isInteger(value))
      ? value : invalid(`${name} must be a ${whole ? 'whole ' : ''}number from ${least} to ${most}`);
  };
  const choice = <T extends string>(name: keyof typeof rowChoices, from: readonly T[]): T => {
    const value = props[name] ?? from[0];
    return (from as readonly unknown[]).includes(value) ? value as T : invalid(`${name} must be one of ${from.join(', ')}`);
  };
  const count = number('count', 1, 2000, true), lot = number('lot', 3, 200), depth = number('depth', 3, 200), gap = number('gap', 0, 20);
  const variety = number('variety', 1, 32, true), near = number('near', 1, 100000), far = number('far', 2, 1000000), cell = number('cell', 10, 100000);
  const seed = number('seed', -1000000, 1000000, true), given = number('setback', -1, 50);
  const run = number('run', 1, 12, true), histories = number('histories', 1, 8, true);
  const detail = choice('detail', rowChoices.detail), surfaces = choice('surfaces', rowChoices.surfaces), ground = choice('ground', rowChoices.ground), yard = number('yard', 0, 200), porchLights = number('porchLights', 0, 1);
  if (detail === 'lod' && !(far > near)) return invalid('far must be more than near');
  const named = props.kinds ?? rowKinds;
  if (!Array.isArray(named) || !named.length || !named.every(kind => typeof kind === 'string' && Object.hasOwn(kinds, kind))) {
    return invalid('kinds must be a list of kinds of building: ' + Object.keys(kinds).join(', '));
  }
  const { params, parts, colors, paint, floors } = props;

  let lots: Lot[];
  if (places === undefined) {
    lots = Array.from({ length: count }, (_, i) => ({ at: [(i + 0.5 - count / 2) * lot, 0, 0] as Vec3, side: [0, 1] as const, width: lot, deep: -1, slope: 0, corner: 0 }));
  } else {
    const list = Array.isArray(places) ? places : isRecord(places) ? places.points : undefined;
    if (!Array.isArray(list)) return invalid('points must be a list of places, or what a node gives as places');
    if (list.length > 20000) return invalid('points must be no more than 20000 places');
    lots = list.map((point: unknown, i): Lot => {
      const at = triple(point) ? point : isRecord(point) && triple(point.position) ? point.position : invalid(`points[${i}] must be a place: three numbers, or an object with a position`);
      const record = isRecord(point) ? point : {}, side = record.side ?? [0, 0, 1], size = record.lot;
      if (!triple(side) || Math.hypot(side[0], side[2]) < 1e-9) return invalid(`points[${i}].side must be a direction along the ground`);
      if (size !== undefined && !(Array.isArray(size) && size.length === 2 && size.every(each => Number.isFinite(each) && each > 0))) return invalid(`points[${i}].lot must be a width and a depth`);
      const length = Math.hypot(side[0], side[2]), [width, deep] = (size as [number, number] | undefined) ?? [lot, -1];
      // A point is the middle of its lot: its front is half the lot's depth toward `side`.
      const slope = record.slope ?? 0;
      if (typeof slope !== 'number' || !(Math.abs(slope) <= 1)) return invalid(`points[${i}].slope must be how much the street rises in a metre along the lot's front: a number from -1 to 1`);
      // A lot at a street corner has a side to the cross street (`corner`: 1 its left, 2 its right), and its house windows there.
      const corner = record.corner ?? 0;
      if (corner !== 0 && corner !== 1 && corner !== 2) return invalid(`points[${i}].corner must be 0 (no side to a street), 1 (the left side) or 2 (the right)`);
      // A lot may say what is built on it: a `kind` of building, its `floors`, and `params` of its own, as a corner
      // shop does. A kind the row is made of is one of the row's own houses of that kind; any other is built for the lot.
      const own: Own = {};
      if (record.kind !== undefined) own.kind = typeof record.kind === 'string' && Object.hasOwn(kinds, record.kind) ? record.kind : invalid(`points[${i}].kind must be a kind of building: ` + Object.keys(kinds).join(', '));
      if (record.floors !== undefined) own.floors = typeof record.floors === 'number' && Number.isInteger(record.floors) && record.floors >= 0 && record.floors <= 60 ? record.floors : invalid(`points[${i}].floors must be a whole number from 0 to 60`);
      if (record.params !== undefined) own.params = isRecord(record.params) ? record.params : invalid(`points[${i}].params must be options of a building: names and values`);
      // And a `tint`, which its house's colours are multiplied by: the tone of its district and its block, over the
      // paint that is the house's own. It makes no other house: the same one is drawn there in that tone.
      const { tint } = record;
      if (tint !== undefined && !(triple(tint) && tint.every(part => part >= 0 && part <= 2))) return invalid(`points[${i}].tint must be three numbers from 0 to 2: what its red, green and blue are multiplied by`);
      return { at: [at[0], at[1], at[2]], side: [side[0] / length, side[2] / length], width, deep, slope, corner, ...(Object.keys(own).length > 0 && { own }), ...(tint !== undefined && { tint: tint as Vec3 }) };
    });
    // Lots that are numbered (`attributes.order`) are built on in that order, whatever order they come in: a lot
    // keeps its house when the list is sorted another way, or passes through a node that moves places about.
    const orders = list.map((point: unknown) => (isRecord(point) && isRecord(point.attributes) ? point.attributes.order : undefined));
    if (orders.length && orders.every(order => typeof order === 'number' && Number.isFinite(order))) {
      lots = lots.map((each, i) => ({ each, order: orders[i] as number, i })).sort((a, b) => a.order - b.order || a.i - b.i).map(one => one.each);
    }
  }

  // One building: a variant of a size, at a level. The same one is asked for many times and made once.
  // (Where the host makes geometry when it is wanted, a building in full is not kept here past its use: the row
  // reads a few things off each, its neighbours' walls among them, and the renderer asks for it again if it is ever near.)
  const made = new Map<string, ContextValues>(), wanted = new Map<string, ContextValues>(), has = new Map<string, Record<string, boolean>>();
  const passing = deferringGeometry() && detail === 'lod', lately: string[] = [];
  const said = (own?: Own): string => (own ? JSON.stringify([own.kind ?? '', own.floors ?? '', own.params ?? '']) : '');
  const build = (variant: number, width: number, deep: number, level: string, life = 0, flip = -1, corner = 0, own?: Own): ContextValues => {
    const key = `${variant} ${width} ${deep} ${level} ${life} ${flip} ${corner} ${said(own)}`, before = made.get(key);
    if (before) return before;
    if (made.size >= rowMost * 6) return invalid(`the lots are of too many sizes: a row makes no more than ${rowMost * 2} different buildings`);
    const props = {
      kind: own?.kind ?? named[variant % named.length] as string, seed: seed * 131 + variant * 17 + 1, width, depth: deep, detail: level, surfaces, instances: 'off', fronts: 'facing',
      // A life is the house's history; the side its door is on is the builder's, set for each house of a run.
      ...(life > 0 && { history: seed * 977 + variant * 31 + life }),
      ...((params !== undefined || flip >= 0 || corner > 0 || own?.params !== undefined) && { params: { ...(flip >= 0 && { flip }), ...(corner > 0 && { corner }), ...params as object, ...own?.params } }), ...(parts !== undefined && { parts }), ...(colors !== undefined && { colors }), ...(paint !== undefined && { paint }),
      ...(own?.floors !== undefined ? own.floors > 0 && { floors: own.floors } : floors !== undefined && { floors }),
    } as ContextValues;
    wanted.set(key, props);
    const built = evaluateBuilding({ path, props }, kinds);
    if (passing && level === 'full') {
      has.set(key, Object.fromEntries(['geometry', 'glass'].map(which => [which, ((built[which] as unknown as Mesh | undefined)?.indices?.length ?? 0) > 0])));
      // The last few stay, since a house is asked about again when its neighbours are laid.
      if (lately.length >= 6) made.delete(lately.shift()!);
      lately.push(key);
    }
    made.set(key, built);
    return built;
  };
  const round = (value: number): number => Math.round(value * 100) / 100;
  // How far the steps of the row come forward of its front walls: the buildings stand that far back, in one line.
  const reach = (width: number, deep: number): number => {
    let most = 0;
    for (let variant = 0; variant < variety; variant++) {
      const { positions } = build(variant, width, deep, 'full').geometry as unknown as Mesh;
      for (let i = 2; i < positions.length; i += 3) most = Math.max(most, positions[i] - deep / 2);
    }
    return most;
  };
  const backs = new Map<string, number>();

  // Each lot's building: which one, how large, and where it stands.
  // Lots are built on a few at a time. A builder put up a run of houses to one plan, often in pairs that mirror
  // each other; then every house had owners, and each has the paint and the back that its own life gave it.
  const drawn = new Map<string, { variant: number; width: number; deep: number; life: number; flip: number; corner: number; own?: Own; matrices: number[]; tints: number[] }>();
  const plans: { variant: number; life: number; flip: number }[] = [];
  const stood: { variant: number; width: number; deep: number; life: number; flip: number; corner: number; own?: Own; back: number; behind: number; matrix: number[] }[] = [];
  for (let i = 0, last = -1, before = 0; i < lots.length;) {
    let variant = Math.floor(chance(i, seed) * variety);
    if (variant === last && variety > 1) variant = (variant + 1 + Math.floor(chance(i, seed + 1) * (variety - 1))) % variety;
    last = variant;
    const length = Math.min(lots.length - i, 1 + Math.floor(chance(i, seed + 7) * run));
    const pairs = chance(i, seed + 9) < 0.6, side = chance(i, seed + 11) < 0.5 ? 0 : 1;
    for (let k = 0; k < length; k++) {
      let life = histories > 1 ? 1 + Math.floor(chance(i + k, seed + 13) * histories) : 0;
      if (life === before && histories > 1) life = 1 + life % histories;
      before = life;
      // In a row of houses each to its own plan with one life, nothing is set: the house is as its seed has it.
      plans.push({ variant, life, flip: run > 1 ? (pairs ? (side + k) % 2 : side) : -1 });
    }
    i += length;
  }
  lots.forEach((each, i) => {
    const { life, flip } = plans[i], corner = each.corner;
    // A lot that names a kind the row is made of has the row's own house of that kind: the nearest of its variants.
    let variant = plans[i].variant, own = each.own;
    if (own?.kind !== undefined && named.includes(own.kind)) {
      const wanted = named.indexOf(own.kind), of = Array.from({ length: variety }, (_, v) => v).filter(v => v % named.length === wanted);
      if (of.length) {
        variant = of[(Math.floor(variant / named.length) + i) % of.length];
        const rest: Own = { ...(own.floors !== undefined && { floors: own.floors }), ...(own.params !== undefined && { params: own.params }) };
        own = Object.keys(rest).length ? rest : undefined;
      }
    }
    const width = round(Math.max(2, each.width - gap));
    // Without a depth of its own, a lot is as deep as the building and its steps.
    const size = `${width} ${each.deep < 0 ? depth : each.deep}`;
    let back = given;
    if (back < 0) {
      if (!backs.has(size)) backs.set(size, Math.min(reach(width, round(each.deep < 0 ? depth : Math.max(3, Math.min(depth, each.deep * 0.7)))), each.deep < 0 ? 50 : each.deep * 0.4));
      back = backs.get(size)!;
    }
    const deep = round(each.deep < 0 ? depth : Math.max(3, Math.min(depth, each.deep - back)));
    const whole = each.deep < 0 ? deep + back + yard : each.deep, [sx, sz] = each.side;
    // With `points` the place is the middle of the lot; in a row of its own, the lots' fronts are on the x axis.
    const front = places === undefined ? 0 : whole / 2, out = front - back - deep / 2;
    const key = `${variant} ${width} ${deep} ${life} ${flip} ${corner} ${said(own)}`;
    let one = drawn.get(key);
    if (!one) drawn.set(key, one = { variant, width, deep, life, flip, corner, ...(own && { own }), matrices: [], tints: [] });
    // Its +z is turned to `side`, about the upright.
    const matrix = [sz, 0, -sx, 0, 0, 1, 0, 0, sx, 0, sz, 0, each.at[0] + sx * out, each.at[1], each.at[2] + sz * out, 1];
    one.matrices.push(...matrix);
    one.tints.push(...(each.tint ?? [1, 1, 1]));
    stood.push({ variant, width, deep, life, flip, corner, ...(own && { own }), back, behind: Math.max(0, whole - back - deep), matrix });
  });

  // The ground of each lot, where it is asked for: the paving between the sidewalk and the front wall, with a
  // driveway to each garage; the yard behind; and a fence on each line between two yards and along the back.
  // A fence belongs to its line, not to a house: each has its own height and its own wood.
  const paved = new Builder(), grown = new Builder();
  const fences = new Map<string, { kind: string; length: number; height: number; color: string; matrices: number[]; tints: number[] }>();
  const drives: { position: Vec3; side: Vec3; width: number }[] = [];
  if (ground === 'lots') {
    const tone = (hex: string): Rgb => colorOf({}, 'color', hex, invalid);
    const woods = ['#8f8a80', '#a58462', '#7c5440', '#6b6158', '#9a9084', '#b39a78'];
    const concretes = ['#b9b5aa', '#aeaaa0', '#c2beb4', '#a8a59c'].map(tone), soil = tone('#4d3d2f'), stone = tone('#8e8a82');
    const grasses = ['#6c8450', '#7a8b54', '#5f7a4a', '#878c5a'].map(tone), beds = ['#4f6b3c', '#5d7444', '#46603a'].map(tone);
    stood.forEach((one, i) => {
      const { width, deep, back, behind, matrix: m } = one, lot = lots[i], half = lot.width / 2, y = 0.012;
      const to = (x: number, up: number, z: number): Vec3 => [m[12] + m[0] * x + m[8] * z, m[13] + up, m[14] + m[2] * x + m[10] * z];
      const lay = (into: Builder, x0: number, x1: number, z0: number, z1: number, up: number, color: Rgb): void => {
        if (x1 - x0 > 0.02 && z1 - z0 > 0.02) into.face([to(x0, up, z0), to(x1, up, z0), to(x1, up, z1), to(x0, up, z1)], color, [0, 1, 0]);
      };
      const block = (x0: number, x1: number, z0: number, z1: number, tall: number, color: Rgb, low = 0): void => {
        lay(paved, x0, x1, z0, z1, tall, color);
        for (const [a, b] of [[[x0, z0], [x1, z0]], [[x1, z0], [x1, z1]], [[x1, z1], [x0, z1]], [[x0, z1], [x0, z0]]]) {
          paved.face([to(a[0], low, a[1]), to(b[0], low, b[1]), to(b[0], tall, b[1]), to(a[0], tall, a[1])], shade(color, 0.82), [m[0] * (a[1] - b[1]) + m[8] * (b[0] - a[0]), 0, m[2] * (a[1] - b[1]) + m[10] * (b[0] - a[0])]);
        }
      };
      // Something clipped and green: a low dome of leaves, a little uneven.
      const shrub = (x: number, z: number, wide: number, tall: number, color: Rgb, mark: number, base = 0): void => {
        // A shrub is a mound of leaves, not a cut stone: round in plan and in section, with two or three swellings
        // where it has grown more one way than another, and no two alike. Each face says it faces the way the mound
        // does there, so the light goes round it and not from flat to flat.
        const rings = [[0, 0.7], [0.15, 0.93], [0.35, 1], [0.55, 0.96], [0.75, 0.8], [0.9, 0.52], [1, 0.14]], sides = 12, turn = chance(mark, seed + 81) * 6.28;
        const p1 = chance(mark, seed + 87) * 6.28, p2 = chance(mark, seed + 89) * 6.28;
        const at = (ring: number, k: number): Vec3 => {
          const a = turn + k / sides * 6.283, t = rings[ring][0];
          const swell = 1 + 0.13 * Math.sin(3 * a + p1 + 2.2 * t) + 0.08 * Math.sin(5 * a + p2 - 3 * t) + (chance(mark * 7 + (k % sides) + ring * 13, seed + 83) - 0.5) * 0.08;
          const r = wide / 2 * rings[ring][1] * swell;
          return to(x + Math.cos(a) * r, base + tall * (t + (ring > 0 && ring < rings.length - 1 ? (chance(mark * 11 + (k % sides) + ring * 17, seed + 91) - 0.5) * 0.06 : 0)), z + Math.sin(a) * r);
        };
        // Every corner is shared by the faces round it and faces the way the mound does there, taken from its
        // neighbours each way: so the light goes round it and not from flat to flat.
        const first = paved.positions.length / 3, last = rings.length - 1;
        for (let ring = 0; ring <= last; ring++) for (let k = 0; k < sides; k++) {
          const here = at(ring, k), east = at(ring, (k + 1) % sides), west = at(ring, (k + sides - 1) % sides), over = at(Math.min(last, ring + 1), k), under = at(Math.max(0, ring - 1), k);
          const round: Vec3 = [east[0] - west[0], east[1] - west[1], east[2] - west[2]], up: Vec3 = [over[0] - under[0], over[1] - under[1], over[2] - under[2]];
          let normal: Vec3 = [up[1] * round[2] - up[2] * round[1], up[2] * round[0] - up[0] * round[2], up[0] * round[1] - up[1] * round[0]];
          // Outward is away from the shrub's own middle.
          const middle = to(x, base + tall * 0.4, z), away: Vec3 = [here[0] - middle[0], here[1] - middle[1], here[2] - middle[2]];
          if (normal[0] * away[0] + normal[1] * away[1] + normal[2] * away[2] < 0) normal = [-normal[0], -normal[1], -normal[2]];
          const size = Math.hypot(...normal) || 1, a = turn + k / sides * 6.283;
          paved.positions.push(...here);
          paved.normals.push(normal[0] / size, normal[1] / size, normal[2] / size);
          // Darker low down and inside the swellings, lighter where the top takes the sky.
          paved.colors.push(...shade(color, 0.8 + rings[ring][0] * 0.34 + 0.05 * Math.sin(3 * a + p1 + 2.2 * rings[ring][0])));
        }
        // Which way round a face goes: found once, from one face, since the lot may be turned or mirrored.
        const p = at(0, 0), q = at(0, 1), r = at(1, 0), c = to(x, base + tall * 0.4, z);
        const wound = ((q[1] - p[1]) * (r[2] - p[2]) - (q[2] - p[2]) * (r[1] - p[1])) * (p[0] - c[0]) + ((q[2] - p[2]) * (r[0] - p[0]) - (q[0] - p[0]) * (r[2] - p[2])) * (p[1] - c[1]) + ((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) * (p[2] - c[2]) > 0;
        for (let ring = 0; ring < last; ring++) for (let k = 0; k < sides; k++) {
          const a = first + ring * sides + k, b = first + ring * sides + (k + 1) % sides, d = a + sides, e = b + sides;
          if (wound) paved.indices.push(a, b, d, b, e, d); else paved.indices.push(a, d, b, b, d, e);
        }
        paved.face(Array.from({ length: sides }, (_, k) => at(last, k)), shade(color, 1.14), [0, 1, 0]);
      };
      const built = build(one.variant, width, deep, 'full', one.life, one.flip, one.corner, one.own);
      const { positions } = built.geometry as unknown as Mesh;
      const front = deep / 2, line = front + back, rear = -deep / 2, end = rear - behind;
      const concrete = concretes[Math.floor(chance(i, seed + 31) * concretes.length)];
      // In front: paving from the lot's front to the wall, a slab scored across for each garage, and a joint on each side line.
      if (back > 0.3) {
        // The street may climb across the lot's front. The paving is level at the wall and meets the sidewalk at
        // the lot's line, and between them it leans.
        const lean = lot.slope, level = Math.min(0.4, back * 0.3);
        const lift = (x: number, z: number): number => lean * x * Math.min(1, Math.max(0, (z - front - level) / (back - level)));
        const drape = (x0: number, x1: number, z0: number, z1: number, up: number, color: Rgb): void => {
          if (!(x1 - x0 > 0.005 && z1 - z0 > 0.005)) return;
          const parts = lean ? Math.ceil((x1 - x0) / 1.2) : 1, xs = Array.from({ length: parts + 1 }, (_, k) => x0 + (x1 - x0) * k / parts);
          const zs = lean && z0 < front + level - 0.01 && z1 > front + level + 0.01 ? [z0, front + level, z1] : [z0, z1];
          for (let a = 0; a < xs.length - 1; a++) for (let b = 0; b < zs.length - 1; b++) {
            const corner = (x: number, z: number): Vec3 => to(x, up + lift(x, z), z);
            const [p, q, r, t] = [corner(xs[a], zs[b]), corner(xs[a + 1], zs[b]), corner(xs[a + 1], zs[b + 1]), corner(xs[a], zs[b + 1])];
            if (lean) { paved.face([p, q, r], color, [0, 1, 0]); paved.face([p, r, t], color, [0, 1, 0]); } else paved.face([p, q, r, t], color, [0, 1, 0]);
          }
        };
        drape(-half, half, front, line, y, concrete);
        for (const side of [-half, half - 0.02]) drape(side, side + 0.02, front, line, y + 0.002, shade(concrete, 0.6));
        // Under the lean, each side of the paving is closed down to the ground.
        if (lean) for (const side of [-half, half]) {
          const top = (z: number): Vec3 => to(side, y + lift(side, z), z);
          paved.face([to(side, -1.6, front), to(side, -1.6, line), top(line), top(front + level), top(front)], shade(concrete, 0.72), [m[0] * side, 0, m[2] * side]);
        }
        // What comes forward of the wall, steps and all, by where it stands across the front.
        let from = Infinity, until = -Infinity, reach = front;
        for (let k = 0; k < positions.length; k += 3) if (positions[k + 2] > front + 0.45 && positions[k + 1] < 1.2) { from = Math.min(from, positions[k]); until = Math.max(until, positions[k]); reach = Math.max(reach, positions[k + 2]); }
        const taken: [number, number][] = from < until ? [[from - 0.15, until + 0.15]] : [];
        // Steps stand level: where the paving leans away under them they have a footing down to it.
        if (lean && from < until) {
          const x0 = from - 0.06, x1 = until + 0.06, z1 = Math.min(line, reach + 0.06), tone = shade(concrete, 0.9);
          lay(paved, x0, x1, front, z1, y + 0.001, tone);
          // It is a low retaining wall, darker than the paving, under a coping that stands out past its face and
          // throws a line of shade on it.
          const lip = 0.045, cap = 0.07, pale = shade(concrete, 1.03);
          for (const [a, b] of [[[x0, front], [x0, z1]], [[x0, z1], [x1, z1]], [[x1, z1], [x1, front]]]) {
            const toward: Vec3 = [m[0] * (b[1] - a[1]) + m[8] * (a[0] - b[0]), 0, m[2] * (b[1] - a[1]) + m[10] * (a[0] - b[0])];
            paved.face([to(a[0], -1.2, a[1]), to(b[0], -1.2, b[1]), to(b[0], y, b[1]), to(a[0], y, a[1])], shade(tone, 0.7), toward);
          }
          const ring: [number, number][] = [[x0 - lip, front], [x0 - lip, z1 + lip], [x1 + lip, z1 + lip], [x1 + lip, front]];
          lay(paved, x0 - lip, x1 + lip, front, z1 + lip, y + 0.012, pale);
          for (let k = 0; k + 1 < ring.length; k++) {
            const a = ring[k], b = ring[k + 1], toward: Vec3 = [m[0] * (b[1] - a[1]) + m[8] * (a[0] - b[0]), 0, m[2] * (b[1] - a[1]) + m[10] * (a[0] - b[0])];
            paved.face([to(a[0], y + 0.012 - cap, a[1]), to(b[0], y + 0.012 - cap, b[1]), to(b[0], y + 0.012, b[1]), to(a[0], y + 0.012, a[1])], shade(pale, 0.9), toward);
          }
        }
        for (const piece of (built.points as unknown as { symbol: string; position: Vec3; tangent: Vec3; normal: Vec3; size: Vec3 }[] | undefined) ?? []) {
          if (!/garage/i.test(piece.symbol) || !(piece.normal[2] > 0.7) || piece.position[1] > 0.5) continue;
          const a = piece.position[0], b = a + piece.tangent[0] * piece.size[0], x0 = Math.min(a, b) - 0.2, x1 = Math.max(a, b) + 0.2, slab = shade(concrete, 0.84);
          drape(x0, x1, front, line, y + 0.003, slab);
          for (let z = front + 1.1; z < line - 0.3; z += 1.1) drape(x0, x1, z, z + 0.018, y + 0.005, shade(slab, 0.5));
          for (const side of [x0, x1 - 0.018]) drape(side, side + 0.018, front, line, y + 0.005, shade(slab, 0.6));
          taken.push([x0, x1]);
          drives.push({ position: to((x0 + x1) / 2, lift((x0 + x1) / 2, line), line), side: [m[8], 0, m[10]], width: x1 - x0 });
        }
        // A door at the level of the paving keeps a way to it.
        const ways: [number, number][] = [];
        for (const piece of (built.points as unknown as { symbol: string; position: Vec3; tangent: Vec3; normal: Vec3; size: Vec3 }[] | undefined) ?? []) {
          if (!/door|service|entry/i.test(piece.symbol) || /garage/i.test(piece.symbol) || !(piece.normal[2] > 0.7) || piece.position[1] > 0.8 || piece.position[2] < front - 1.5) continue;
          const a = piece.position[0], b = a + piece.tangent[0] * piece.size[0];
          ways.push([Math.min(a, b) - 0.25, Math.max(a, b) + 0.25]);
        }
        // Where the wall stands well back from the lot's line, most owners have planted what the steps, the
        // driveway and the way to a door leave: a garden out to the line behind a kerb or a low wall, with a
        // hedge along its front in some, and a lawn or a bed of shrubs within.
        const garden = back > 2.2 && chance(i, seed + 71) < 0.85;
        if (garden) {
          const kept = [...taken, ...ways].sort((a, b) => a[0] - b[0]);
          const bed = beds[Math.floor(chance(i, seed + 39) * beds.length)], grass = grasses[Math.floor(chance(i, seed + 73) * grasses.length)];
          const tall = chance(i, seed + 75) < 0.3 ? 0.3 + chance(i, seed + 76) * 0.15 : 0.15, far = line - 0.1, lawn = chance(i, seed + 77) < 0.45, hedge = chance(i, seed + 78) < 0.5;
          const kerb = tall;
          let x = -half + 0.12;
          for (const [a, b] of [...kept, [half - 0.12, half] as [number, number]]) {
            const x0 = x, x1 = a - 0.08;
            // Where the street climbs across the lot the paving leans, and a garden does not: it is level, as high
            // as the paving's high side, and its wall goes down to the paving on the low side.
            const high = (z: number): number => Math.max(0, lift(x0, z), lift(x1, z)), deep = (z: number): number => Math.min(0, lift(x0, z), lift(x1, z)) - 0.05;
            const tall = kerb + high(far);
            if (x1 - x0 > 0.8 && x1 - x0 <= 1.8) {
              // Too narrow a strip for a garden: a bed at the wall's foot.
              const top = 0.14 + high(front + 0.7);
              block(x0, x1, front, front + 0.7, top, stone, deep(front + 0.7));
              lay(paved, x0 + 0.07, x1 - 0.07, front + 0.04, front + 0.63, top + 0.005, soil);
              for (let u = x0 + 0.4; u < x1 - 0.3; u += 0.62) {
                const mark = i * 5003 + Math.round(u * 20);
                if (chance(mark, seed + 96) < 0.85) shrub(u, front + 0.33, 0.5 + chance(mark, seed + 97) * 0.15, 0.3 + chance(mark, seed + 98) * 0.4, shade(bed, 0.85 + chance(mark, seed + 99) * 0.3), mark, top - 0.14);
              }
            } else if (x1 - x0 > 1.8) {
              block(x0, x1, front, far, tall, stone, deep(far));
              lay(paved, x0 + 0.09, x1 - 0.09, front + 0.03, far - 0.09, tall + 0.004, soil);
              if (lawn && x1 - x0 > 1.6) lay(grown, x0 + 0.3, x1 - 0.3, front + 0.75, far - (hedge ? 0.75 : 0.3), tall + 0.012, grass);
              // Along the wall something taller; along the front a clipped hedge, or a few low things.
              for (let u = x0 + 0.5; u < x1 - 0.4; u += 0.85) {
                const mark = i * 2003 + Math.round(u * 20);
                if (chance(mark, seed + 79) < 0.8) shrub(u, front + 0.42, 0.7 + chance(mark, seed + 80) * 0.25, 0.55 + chance(mark, seed + 82) * 0.7, shade(bed, 0.8 + chance(mark, seed + 84) * 0.3), mark, tall);
              }
              if (hedge) {
                const clipped = 0.45 + chance(i, seed + 86) * 0.3, green = shade(bed, 0.92);
                block(x0 + 0.14, x1 - 0.14, far - 0.6, far - 0.14, tall + clipped, green, tall);
              } else {
                for (let u = x0 + 0.45; u < x1 - 0.4; u += 0.7) {
                  const mark = i * 3001 + Math.round(u * 20);
                  if (chance(mark, seed + 87) < 0.6) shrub(u, far - 0.45, 0.5 + chance(mark, seed + 88) * 0.2, 0.25 + chance(mark, seed + 89) * 0.3, shade(bed, 0.95 + chance(mark, seed + 90) * 0.25), mark, tall);
                }
              }
              if (!lawn) for (let u = x0 + 0.9; u < x1 - 0.6; u += 1.3) {
                const mark = i * 4001 + Math.round(u * 20), z = front + 0.9 + chance(mark, seed + 91) * Math.max(0, far - front - 2);
                if (chance(mark, seed + 92) < 0.7) shrub(u, z, 0.6 + chance(mark, seed + 93) * 0.5, 0.3 + chance(mark, seed + 94) * 0.5, shade(bed, 0.85 + chance(mark, seed + 95) * 0.35), mark, tall);
              }
            }
            x = Math.max(x, b + 0.08);
          }
        }
        // What is left along the wall's foot, in some lots, is a bed: a stone edge, soil, and something green in it.
        if (!garden && back > 0.9 && Math.abs(lean) < 0.02 && chance(i, seed + 37) < 0.6) {
          taken.sort((a, b) => a[0] - b[0]);
          let x = -half + 0.25;
          const bed = beds[Math.floor(chance(i, seed + 39) * beds.length)], out = Math.min(back - 0.5, 0.55 + chance(i, seed + 41) * 0.5);
          for (const [a, b] of [...taken, [half - 0.25, half] as [number, number]]) {
            if (a - x > 0.8) {
              block(x, a - 0.1, front, front + out, 0.14, stone);
              lay(paved, x + 0.07, a - 0.17, front + 0.04, front + out - 0.07, 0.145, soil);
              const tall = 0.3 + chance(i + Math.round(x * 10), seed + 43) * 0.45;
              const each = Math.min(0.75, out - 0.12);
              for (let u = x + 0.12 + each / 2; u < a - 0.2 - each / 2; u += each * 0.92) {
                const mark = i * 1009 + Math.round(u * 20);
                if (chance(mark, seed + 44) < 0.85) shrub(u, front + out / 2 - 0.02, each * (0.85 + chance(mark, seed + 45) * 0.3), tall * (0.75 + chance(mark, seed + 46) * 0.5), shade(bed, 0.85 + chance(mark, seed + 47) * 0.3), mark);
              }
            }
            x = Math.max(x, b + 0.1);
          }
        }
      }
      if (behind < 0.6) return;
      // Behind: a paved place at the back wall, then what the owner made of the rest.
      const kind = chance(i, seed + 51), patio = Math.min(behind, 1.8 + chance(i, seed + 53) * 1.6), grass = grasses[Math.floor(chance(i, seed + 55) * grasses.length)];
      const edge = 0.05;
      if (kind < 0.24) lay(paved, -half + edge, half - edge, end, rear, y, concrete);
      else {
        lay(paved, -half + edge, half - edge, rear - patio, rear, y, kind < 0.6 ? concrete : tone('#9c6b52'));
        lay(kind < 0.86 ? grown : paved, -half + edge, half - edge, end, rear - patio, y, kind < 0.86 ? grass : tone('#a39a84'));
        // A path of slabs from the paving to the back of the lot, to one side.
        if (kind >= 0.45) {
          const px = (chance(i, seed + 57) < 0.5 ? -1 : 1) * (half - 1.1);
          for (let z = rear - patio - 0.35; z > end + 1.1; z -= 0.75) lay(paved, px - 0.3, px + 0.3, z - 0.5, z, y + 0.012, shade(concrete, 0.95));
        }
      }
      // A bed along the back fence, in most yards.
      if (behind > 4 && chance(i, seed + 59) < 0.7) {
        const bed = beds[Math.floor(chance(i, seed + 61) * beds.length)], out = 0.7 + chance(i, seed + 63) * 0.7;
        lay(paved, -half + 0.12, half - 0.12, end + 0.1, end + 0.1 + out, y + 0.014, soil);
        for (let u = -half + 0.6; u < half - 0.5; u += 0.75 + chance(i * 31 + Math.round(u * 10), seed + 64) * 0.7) {
          const mark = i * 2003 + Math.round(u * 10), wide = Math.min(out + 0.3, 0.7 + chance(mark, seed + 65) * 0.7);
          if (chance(mark, seed + 66) < 0.8) shrub(u, end + 0.1 + out / 2, wide, 0.5 + chance(mark, seed + 67) * 1.1, shade(bed, 0.8 + chance(mark, seed + 68) * 0.35), mark);
        }
      }
      // How far back the walls stand on each side line: no fence is wanted beside a wall.
      const wall = (which: number, of = positions, wide = width, far = deep): number => {
        let least = far / 2;
        for (let k = 0; k < of.length; k += 3) if (of[k] * which > wide / 2 - 0.08 && of[k + 1] > 2.4) least = Math.min(least, of[k + 2]);
        return least;
      };
      const fence = (a: Vec3, b: Vec3, mark: number, base = a[1]): void => {
        const length = Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) * 20) / 20;
        if (length < 0.6) return;
        const height = [1.5, 1.65, 1.8, 1.8, 1.95][Math.floor(chance(mark, seed + 71) * 5)], color = woods[Math.floor(chance(mark, seed + 73) * woods.length)];
        // (A town's fences are of thousands of lengths, a few heights and a few woods, and each different fence
        // made is a thing to draw wherever it stands. So a fence is made in one of a few lengths, each an eighth
        // more than the last, at one height and unpainted; and where it stands it is drawn as long and as high as
        // it is, and in its own wood. No board is more than a sixteenth wider or narrower for it.)
        const made = FENCE_LEAST * FENCE_STEP ** Math.round(Math.log(length / FENCE_LEAST) / Math.log(FENCE_STEP));
        const key = made.toFixed(3), ux = (b[0] - a[0]) / length, uz = (b[2] - a[2]) / length, long = length / made, high = height / FENCE_HEIGHT;
        let run = fences.get(key);
        if (!run) fences.set(key, run = { kind: 'board', length: made, height: FENCE_HEIGHT, color: '#ffffff', matrices: [], tints: [] });
        run.matrices.push(ux * long, 0, uz * long, 0, 0, high, 0, 0, -uz, 0, ux, 0, a[0], base, a[2], 1);
        run.tints.push(...colorOf({}, 'color', color, invalid));
      };
      // The line on the right is this lot's to fence, from where both it and its neighbour have left off building;
      // the line on the left is too, where no lot stands against it.
      const next = stood[i + 1], other = lots[i + 1];
      const joined = (near: typeof one | undefined, beside: Lot | undefined, way: number): boolean => {
        if (!near || !beside) return false;
        const mine = to(way * half, 0, line), n = near.matrix, theirs: Vec3 = [n[12] - n[0] * way * beside.width / 2 + n[8] * (near.deep / 2 + near.back), n[13], n[14] - n[2] * way * beside.width / 2 + n[10] * (near.deep / 2 + near.back)];
        return Math.hypot(mine[0] - theirs[0], mine[2] - theirs[2]) < 0.8;
      };
      let start = wall(1), base = m[13];
      if (joined(next, other, 1)) {
        // Between a higher lot and a lower one the fence stands on the higher.
        base = Math.max(base, next.matrix[13]);
        const theirs = build(next.variant, next.width, next.deep, 'full', next.life, next.flip, next.corner, next.own).geometry as unknown as Mesh, n = next.matrix;
        const z = wall(-1, theirs.positions, next.width, next.deep), wx = n[12] - n[0] * next.width / 2 + n[8] * z, wz = n[14] - n[2] * next.width / 2 + n[10] * z;
        start = Math.min(start, (wx - m[12]) * m[8] + (wz - m[14]) * m[10]);
      }
      fence(to(half, 0, end), to(half, 0, Math.min(start, rear + 0.001)), i * 2 + 1, base);
      if (!joined(stood[i - 1], lots[i - 1], -1)) fence(to(-half, 0, end), to(-half, 0, Math.min(wall(-1), rear + 0.001)), i * 2);
      fence(to(-half, 0, end), to(half, 0, end), 100003 + i);
    });
  }

  // Each different building is one mesh at each level, drawn at all its lots. With levels, the renderer groups the
  // lots by squares of ground and shows each group at the level for its own distance.
  const laid = (): unknown[] => {
    const all: unknown[] = [];
    // (The paving and the grass of a great many lots are given by squares of ground where geometry is made when wanted.)
    const from = `row ground ${path} ${JSON.stringify([props, inputs])}`;
    // From far off the steps, beds and paths of a yard are themselves in fewer triangles: a town seen from the air
    // is mostly yards, and each has a thousand triangles that are then smaller than a dot.
    const plainer = detail === 'lod' ? [{ distance: near, size: 0.5 }, { distance: far, size: 2 }] : [];
    if (paved.mesh.indices.length) all.push(tiled(paved.mesh, from + ' paved', undefined, plainer));
    if (grown.mesh.indices.length) all.push(tiled({ ...grown.mesh, surface: 'grass' }, from + ' grown'));
    for (const run of fences.values()) {
      const fine = (): unknown => fenceMesh({ kind: run.kind, width: run.length, height: run.height, color: run.color, posts: 0.09, picket: 0.14, bay: 2.4 }, path);
      const plain = (): unknown => {
        const slab = new Builder();
        slab.box([0, 0, -0.02], [run.length, run.height, 0.02], colorOf({}, 'color', run.color, invalid));
        return slab.mesh;
      };
      all.push(detail === 'lod'
        ? { kind: 'instances', matrices: run.matrices, tints: run.tints, cell, levels: [{ distance: 0, geometry: fine() }, { distance: near, geometry: plain() }] }
        : { kind: 'instances', matrices: run.matrices, tints: run.tints, geometry: detail === 'full' ? fine() : plain() });
    }
    return all;
  };
  const output = (which: 'geometry' | 'glass'): ContextValue => {
    const mesh = (one: { variant: number; width: number; deep: number; life: number; flip: number; corner: number; own?: Own }, level: string): Mesh | null => {
      const found = build(one.variant, one.width, one.deep, level, one.life, one.flip, one.corner, one.own)[which] as unknown as Mesh | undefined;
      return found?.indices?.length ? found : null;
    };
    // From furthest off a house is its plain shape, and its windows are still its own: the panes it has, brought out
    // far enough to stand on that shape's walls, and saying by how much, so each is lit as the same window is near.
    // How far is found by looking out from each corner of each pane to the shape's walls: a window beside a bay
    // is a bay's depth behind them.
    const proud = (glass: Mesh | null, shape: Mesh | null): unknown => {
      if (!glass) return null;
      let out = stoodOut.get(glass);
      if (out) return out;
      const { positions, normals } = glass as Mesh & { normals: readonly number[] };
      let reach = 0;
      if (shape?.positions && shape.indices) {
        const at = shape.positions, corners = shape.indices;
        for (let i = 0; i < positions.length; i += 3) {
          const [ox, oy, oz, dx, dy, dz] = [positions[i], positions[i + 1], positions[i + 2], normals[i], normals[i + 1], normals[i + 2]];
          for (let t = 0; t < corners.length; t += 3) {
            const a = corners[t] * 3, b = corners[t + 1] * 3, c = corners[t + 2] * 3;
            const e1x = at[b] - at[a], e1y = at[b + 1] - at[a + 1], e1z = at[b + 2] - at[a + 2], e2x = at[c] - at[a], e2y = at[c + 1] - at[a + 1], e2z = at[c + 2] - at[a + 2];
            const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz;
            if (Math.abs(det) < 1e-9) continue;
            const sx = ox - at[a], sy = oy - at[a + 1], sz = oz - at[a + 2], u = (sx * px + sy * py + sz * pz) / det;
            if (u < 0 || u > 1) continue;
            const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) / det;
            if (v < 0 || u + v > 1) continue;
            const far = (e2x * qx + e2y * qy + e2z * qz) / det;
            if (far > reach && far < 2.5) reach = far;
          }
        }
      }
      const by = +(reach + 0.06).toFixed(3);
      stoodOut.set(glass, out = { ...glass, positions: positions.map((one, i) => one + normals[i] * by), proud: by, shows: PANE_SHOWS });
      return out;
    };
    // A flat pane stands for its whole window, and says how much of that is glass: so a house far off gives the
    // light its windows give near, where their frames and sashes are in front of the rooms.
    const wholePane = (glass: Mesh | null): unknown => {
      if (!glass) return glass;
      let out = plainPanes.get(glass);
      if (!out) plainPanes.set(glass, out = { ...glass, shows: PANE_SHOWS });
      return out;
    };
    // (A house's tone is of its walls and not of its glass; and where no lot gave one, nothing is said.)
    const toned = (one: { tints: number[] }): { tints?: number[] } => (which === 'geometry' && one.tints.some(part => part !== 1) ? { tints: one.tints } : {});
    return {
      kind: 'merge',
      geometries: [...[...drawn.values()].flatMap((one): unknown[] => {
        if (detail !== 'lod') {
          const only = mesh(one, detail);
          return only ? [{ kind: 'instances', matrices: one.matrices, ...toned(one), geometry: only }] : [];
        }
        // The building in full is the heavy one, and few of a city's are ever near enough to want it: where the host
        // can draw geometry that is made when it is wanted, that level is a description of the mesh and not the mesh.
        const key = `${one.variant} ${one.width} ${one.deep} full ${one.life} ${one.flip} ${one.corner} ${said(one.own)}`;
        const full = passing ? (has.get(key) ?? (build(one.variant, one.width, one.deep, 'full', one.life, one.flip, one.corner, one.own), has.get(key)!))[which] : mesh(one, 'full');
        const whole = full === true ? later(path, wanted.get(key)!, kinds, which) : full === false ? null : full;
        // Between the building in full and its flat panels, the building itself in fewer triangles, twice: what of
        // it is smaller than a hand's breadth is left out from two fifths of the way to the panels, and what is
        // smaller than a step from two thirds. So it is the same house all the way, and most of a street is light.
        // (Its glass is a few panes, and stays as it is.)
        const plainer = (size: number): unknown => (which !== 'geometry' || !whole ? whole
          : isDeferredGeometry(whole) ? deferGeometry(`${whole.key} plainer ${size}`, () => plainerGeometry(whole, size)) : plainerGeometry(whole, size));
        return [{ kind: 'instances', matrices: one.matrices, ...toned(one), cell, levels: [{ distance: 0, geometry: whole }, { distance: near * 0.4, geometry: plainer(0.15) }, { distance: near * 0.65, geometry: plainer(0.35) }, { distance: near, geometry: which === 'glass' ? wholePane(mesh(one, 'panels')) : mesh(one, 'panels') }, { distance: far, geometry: which === 'glass' ? proud(mesh(one, 'panels'), build(one.variant, one.width, one.deep, 'mass', one.life, one.flip, one.corner, one.own).geometry as unknown as Mesh | null) : mesh(one, 'mass') }] }];
      })],
    } as unknown as ContextValue;
  };
  const geometry = output('geometry'), glass = output('glass');
  // The lights people leave on outside. Most houses have one over the front door and about half of those are on of
  // an evening: a small lantern on the wall over the door, its light warm, as a rule, and no two quite as strong.
  // And here and there one over a garage door, whiter and stronger, that an owner put up against the dark. Which
  // house has what is its own, by its place in the row, and the same from wherever it is seen.
  const lanterns = new Map<string, { color: Rgb; matrices: number[] }>(), fittings: Record<string, unknown>[] = [];
  stood.forEach((one, i) => {
    const m = one.matrix, pieces = (build(one.variant, one.width, one.deep, 'mass', one.life, one.flip, one.corner, one.own).points as unknown as { symbol: string; position: Vec3; tangent: Vec3; up: Vec3; normal: Vec3; size: Vec3 }[] | undefined) ?? [];
    const hang = (piece: typeof pieces[number], color: Rgb, strength: number): void => {
      // Over the middle of the door, a hand's width above it and out from the wall.
      const [w, h] = piece.size, at = [0, 1, 2].map(k => piece.position[k] + piece.tangent[k] * w / 2 + piece.up[k] * (h + 0.16) + piece.normal[k] * 0.13) as Vec3;
      const name = color.join(' ');
      if (!lanterns.has(name)) lanterns.set(name, { color, matrices: [] });
      // (The lantern is made facing +z, and is turned as its door is and then as its house is.)
      const tx = m[0] * piece.tangent[0] + m[8] * piece.tangent[2], tz = m[2] * piece.tangent[0] + m[10] * piece.tangent[2];
      const nx = m[0] * piece.normal[0] + m[8] * piece.normal[2], nz = m[2] * piece.normal[0] + m[10] * piece.normal[2];
      const place: Vec3 = [m[12] + m[0] * at[0] + m[8] * at[2], m[13] + at[1], m[14] + m[2] * at[0] + m[10] * at[2]];
      lanterns.get(name)!.matrices.push(tx, 0, tz, 0, 0, 1, 0, 0, nx, 0, nz, 0, ...place, 1);
      // A light that says how far it reaches says how high it hangs (six and two fifths of its height).
      // (It is thrown down and a little out from the wall, as from under a shade: the porch over it and the wall above stay dark.)
      fittings.push({ position: place.map(part => +part.toFixed(3)), color, kind: 'spot', aim: [+(nx * 0.35).toFixed(3), -1, +(nz * 0.35).toFixed(3)], cone: 80, penumbra: 1, intensity: +strength.toFixed(3), range: +(Math.max(2.4, at[1]) * 6.4).toFixed(2), shadow: 0, dusk: 1 });
    };
    const front = (piece: typeof pieces[number]): boolean => piece.normal[2] > 0.7 && piece.size[0] > 0.5 && piece.size[1] > 1.6;
    const door = pieces.filter(piece => /door/i.test(piece.symbol) && !/garage|back|yard/i.test(piece.symbol) && front(piece)).sort((a, b) => b.position[2] - a.position[2])[0];
    if (door && chance(i, seed + 211) < porchLights) {
      const warm = chance(i, seed + 213);
      hang(door, warm < 0.6 ? [1, 0.74, 0.44] : warm < 0.88 ? [1, 0.64, 0.32] : [0.86, 0.92, 1], PORCH_LIGHT * (0.55 + 0.75 * chance(i, seed + 215)));
    }
    const garage = pieces.filter(piece => /garage/i.test(piece.symbol) && piece.normal[2] > 0.7 && piece.size[0] > 1.5)[0];
    if (garage && chance(i, seed + 217) < porchLights * 0.22) hang(garage, [0.9, 0.95, 1], PORCH_LIGHT * 1.8);
  });
  // A lantern: a small box of glass, a little taller than wide, standing off the wall.
  const lantern = (color: Rgb): unknown => {
    const box = new Builder(), w = 0.07, h = 0.2, d = 0.09;
    box.face([[-w, 0, d], [w, 0, d], [w, h, d], [-w, h, d]], color, [0, 0, 1]);
    box.face([[w, 0, d], [w, 0, -0.02], [w, h, -0.02], [w, h, d]], color, [1, 0, 0]);
    box.face([[-w, 0, -0.02], [-w, 0, d], [-w, h, d], [-w, h, -0.02]], color, [-1, 0, 0]);
    box.face([[-w, 0, -0.02], [w, 0, -0.02], [w, 0, d], [-w, 0, d]], color, [0, -1, 0]);
    box.face([[-w, h, d], [w, h, d], [w, h, -0.02], [-w, h, -0.02]], color, [0, 1, 0]);
    return { ...box.mesh, dusk: true };
  };
  const lit = { kind: 'merge', geometries: [...lanterns.values()].map(one => ({ kind: 'instances', matrices: one.matrices, geometry: lantern(one.color) })) };
  const whole = freeze({ geometry, glass, ground: { kind: 'merge', geometries: laid() } as unknown as ContextValue, drives: { points: drives } as unknown as ContextValue,
    lantern: lit as unknown as ContextValue, fittings: { points: fittings } as unknown as ContextValue }) as ContextValues;
  if (isRecord(places) && places.row !== undefined) rows.set(places, { kinds, row: whole });
  return whole;
}
