import { lightsShown, readPoints } from './attributes.js';
import { isRecord, matches } from './contexts.js';
import { deferGeometry, deferringGeometry } from './deferred.js';
import { groundMarks, placeMarks } from './marks.js';
import { cross, direction, length, point as moved, worldUp } from './math.js';
import { plainerGeometry } from './plainer.js';
import { type ContextValue, type ContextValues, type ExtensionNodeEvalContext, fail, type Matrix4, type Vec3 } from './types.js';

type Invalid = (message: string) => never;
export type Orient = 'full' | 'horizontal' | 'none';
export type Placement = { translate: Vec3; scale: Vec3; rotate?: Vec3 };

export function isOrient(value: unknown): value is Orient {
  return value === 'full' || value === 'horizontal' || value === 'none';
}

const right: Vec3 = [1, 0, 0], forward: Vec3 = [0, 0, 1], one: Vec3 = [1, 1, 1];
function vector(value: unknown, label: string, invalid: Invalid): Vec3 {
  if (!matches(value, 'vector3')) return invalid(label + ' must be a finite XYZ vector');
  return value as Vec3;
}

function unit(v: Vec3, invalid: Invalid, minimum = 0): Vec3 {
  const max = Math.max(...v.map(Math.abs));
  if (max <= minimum) return invalid('degenerate frame: zero-length or collinear axes');
  const scaled: Vec3 = [v[0] / max, v[1] / max, v[2] / max];
  const n = length(scaled);
  return [scaled[0] / n, scaled[1] / n, scaled[2] / n];
}

const epsilon = 1e-12;
const degrees = 180 / Math.PI;
function xyz(x: Vec3, y: Vec3, z: Vec3): Vec3 {
  const cos = Math.hypot(x[0], y[0]);
  // Three.js intrinsic XYZ; the third angle is redundant at gimbal lock.
  return cos > epsilon
    ? [Math.atan2(-z[1], z[2]) * degrees, Math.atan2(z[0], cos) * degrees, Math.atan2(-y[0], x[0]) * degrees]
    : [Math.atan2(y[2], y[1]) * degrees, Math.atan2(z[0], cos) * degrees, 0];
}

export function placement(point: unknown, orient: Orient, invalid: Invalid): Placement {
  if (Array.isArray(point)) return { translate: vector(point, 'point', invalid), scale: one };
  if (!isRecord(point)) return invalid('expected an XYZ tuple or sample object');
  const translate = vector(point.position, 'position', invalid);
  const scale: Vec3 = point.scale === undefined ? one : matches(point.scale, 'number')
    ? [point.scale as number, point.scale as number, point.scale as number] : vector(point.scale, 'scale', invalid);
  const optional = (key: string) => point[key] === undefined ? undefined : vector(point[key], key, invalid);
  const tangent = optional('tangent'), side = optional('side'), normal = optional('normal'), up = optional('up');
  if (orient === 'none') return { translate, scale };
  const xHint = tangent && unit(tangent, invalid), zHint = side && unit(side, invalid);
  if (orient === 'horizontal') {
    const x = xHint && Math.hypot(xHint[0], xHint[2]) > epsilon && xHint;
    const z = zHint && Math.hypot(zHint[0], zHint[2]) > epsilon && zHint;
    if (!x && !z) {
      if (xHint || zHint) return invalid('degenerate frame: no horizontal direction');
      return { translate, scale };
    }
    const yaw = (x ? Math.atan2(-x[2], x[0]) : Math.atan2(z[0], z[2])) * degrees;
    return { translate, scale, rotate: [0, yaw, 0] as Vec3 };
  }
  const yHint = (up ?? normal) && unit(up ?? normal, invalid);
  if (!xHint && !zHint && !yHint) return { translate, scale };
  const orthogonal = (a: Vec3, b: Vec3) => unit(cross(a, b), invalid, epsilon);
  if (xHint) {
    const y = zHint ? orthogonal(zHint, xHint) : undefined;
    const hint = yHint ?? (length(cross(xHint, worldUp)) > epsilon ? worldUp : forward);
    const z = y ? cross(xHint, y) : orthogonal(xHint, hint);
    return { translate, scale, rotate: xyz(xHint, y ?? cross(z, xHint), z) };
  }
  if (zHint) {
    const hint = yHint ?? (length(cross(worldUp, zHint)) > epsilon ? worldUp : right);
    const x = orthogonal(hint, zHint);
    return { translate, scale, rotate: xyz(x, cross(zHint, x), zHint) };
  }
  const hint = length(cross(right, yHint)) > epsilon ? right : forward;
  const z = orthogonal(hint, yHint);
  return { translate, scale, rotate: xyz(cross(yHint, z), yHint, z) };
}

/** A placement as a matrix, sixteen numbers a column at a time: scaled, turned about x, then y, then z, then moved. */
export function placementMatrix({ translate, scale, rotate = [0, 0, 0] }: Placement): number[] {
  const [x, y, z] = rotate.map(angle => angle / degrees);
  const a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
  const columns = [[c * e, a * f + b * e * d, b * f - a * e * d], [-c * f, a * e - b * f * d, b * e + a * f * d], [d, -b * c, a * c]];
  return [...columns.flatMap((column, i) => [...column.map(v => v * scale[i]), 0]), ...translate, 1];
}

export function evaluatePlace({ path, props, inputs }: ExtensionNodeEvalContext): ContextValue {
  const invalid = (message: string): never => fail('invalid-place', path + ': ' + message);
  const { orient } = props;
  if (!isOrient(orient)) return invalid('orient must be full, horizontal or none');
  const geometry = inputs.geometry;
  if (!isRecord(geometry)) return invalid('geometry must be a descriptor object');
  const point = inputs.point ?? props.point;
  if (point === undefined) return invalid('expected a point');
  return { kind: 'transform', geometry, ...placement(point, orient, invalid) };
}

/** A point's own field, then one of its `attributes`, as a number or a word. */
function fieldOf(point: unknown, name: string): number | string | undefined {
  if (!isRecord(point)) return;
  const direct = point[name], held = isRecord(point.attributes) ? point.attributes[name] : undefined;
  if (typeof direct === 'number' || typeof direct === 'string') return direct;
  return typeof held === 'number' || typeof held === 'string' ? held : undefined;
}

const copySettings = new Set(['points', 'orient', 'instances', 'type', 'props', 'bind', 'levels', 'cell', 'where']);

/**
 * `copy` with a `type`: the thing copied is not a finished geometry but a node, made afresh for each point from
 * the point's own data. `bind` names, for a setting of the node, the field of the point to take it from; points
 * that give the same values share one making. Gives the node's `geometry`, and its `glass` where it has one.
 *
 * With `instances on` it may have `levels`: from each `distance` outward the thing is made with those `props` over
 * its own (a plainer tree, say), or with `props` null is not drawn. A level may also say `plainer`, a size in
 * metres: the thing as that level makes it, with whatever of it is smaller than that left out (see `plainerGeometry`),
 * which is a far level for a thing that has no plainer making of its own. The places are grouped by squares of ground
 * `cell` wide and each square shows the level for its own distance. And where the host can draw geometry that is
 * made when it is wanted, every level is a description and nothing is kept here: a thing is made when a square
 * that has it comes near, the same thing whenever that is.
 */
/** A node made again from its settings: the last is kept, since a thing's `geometry` and its `glass` are asked for one after the other. */
let last: { type: unknown; key: string; values: ContextValues } | undefined;
function remade(found: { type: string; evaluate: (context: ExtensionNodeEvalContext) => unknown }, context: ExtensionNodeEvalContext): ContextValues {
  const key = JSON.stringify(context.props);
  if (last?.type !== found || last.key !== key) last = { type: found, key, values: (found.evaluate(context) as ContextValues | undefined) ?? {} };
  return last.values;
}

/** One output of a node, to be made when it is wanted. (Out here, so that it keeps hold of nothing that was made to find its places.) */
const later = (found: { type: string; evaluate: (context: ExtensionNodeEvalContext) => unknown }, context: ExtensionNodeEvalContext, name: string): unknown =>
  deferGeometry(`copy ${found.type} ${name} ${JSON.stringify(context.props)}`, () => remade(found, context)[name]);
const laterPlainer = (found: { type: string; evaluate: (context: ExtensionNodeEvalContext) => unknown }, context: ExtensionNodeEvalContext, name: string, size: number): unknown =>
  deferGeometry(`copy ${found.type} ${name} ${JSON.stringify(context.props)} plainer ${size}`, () => plainerGeometry(remade(found, context)[name], size));

function evaluateCopyOf(context: ExtensionNodeEvalContext): ContextValues {
  const { path, props, inputs } = context;
  const invalid = (message: string): never => fail('invalid-copy', path + ': ' + message);
  const { orient, instances = 'off', type, bind } = props;
  if (!isOrient(orient)) return invalid('orient must be full, horizontal or none');
  if (instances !== 'off' && instances !== 'on') return invalid('instances must be off or on');
  const found = typeof type === 'string' ? context.nodeType?.(type) : undefined;
  if (!found || found.type === 'c3d::copy') return invalid(`type must name a node type to make at each point, and not copy: ${String(type)}`);
  if (props.props !== undefined && !isRecord(props.props)) return invalid('props must be an object of settings');
  if (bind !== undefined && !isRecord(bind)) return invalid('bind must be an object of setting: point field');
  const bound = Object.entries((bind ?? {}) as Record<string, unknown>).map(([name, value]) => {
    if (typeof value === 'string') return { name, from: value, scale: 1, offset: 0 };
    if (isRecord(value) && typeof value.from === 'string') {
      const { scale = 1, offset = 0 } = value;
      if (typeof scale !== 'number' || typeof offset !== 'number') return invalid(`bind ${name}: scale and offset must be numbers`);
      return { name, from: value.from, scale, offset };
    }
    return invalid(`bind ${name} must name a point field, or be { from, scale, offset }`);
  });
  const known = new Map(found.props.map(prop => [prop.name, prop]));
  for (const name of [...Object.keys((props.props ?? {}) as object), ...bound.map(one => one.name)]) {
    if (!known.has(name)) return invalid(`${found.type} has no setting ${name}`);
  }
  // The node's own defaults, then what a host set on every node and so on this one, then `props`.
  const base: Record<string, ContextValue> = {};
  for (const prop of found.props) if (prop.default !== undefined) base[prop.name] = prop.default;
  for (const [name, value] of Object.entries(props)) if (!copySettings.has(name) && known.has(name) && value !== undefined) base[name] = value;
  Object.assign(base, props.props);
  const points = inputs.points ?? props.points, samples = isRecord(points) ? points.points ?? points.samples : points;
  if (!Array.isArray(samples)) return invalid('points must be an array or a wrapper with a points or samples array');
  // Levels of detail: from each distance outward, other settings over the thing's own, or nothing.
  const steps: { distance: number; props: Record<string, ContextValue> | null; plainer?: number }[] = [];
  if (props.levels !== undefined) {
    if (instances !== 'on') return invalid('levels need instances on');
    if (!Array.isArray(props.levels)) return invalid('levels must be a list of { distance, props, plainer }');
    for (const [i, level] of (props.levels as unknown[]).entries()) {
      if (!isRecord(level) || typeof level.distance !== 'number' || !(level.distance > (steps[i - 1]?.distance ?? 0))) return invalid(`levels[${i}].distance must be a number, more than the one before it`);
      const plainer = level.plainer as number | undefined;
      if (plainer !== undefined && !(typeof plainer === 'number' && plainer > 0)) return invalid(`levels[${i}].plainer must be a size in metres, more than 0`);
      if (level.props === undefined && plainer !== undefined) { steps.push({ distance: level.distance, props: {}, plainer }); continue; }
      if (level.props !== null && !isRecord(level.props)) return invalid(`levels[${i}].props must be settings of ${found.type}, or null for nothing drawn`);
      for (const name of Object.keys(level.props ?? {})) if (!known.has(name)) return invalid(`levels[${i}]: ${found.type} has no setting ${name}`);
      steps.push({ distance: level.distance, props: level.props as Record<string, ContextValue> | null, ...(plainer !== undefined && level.props !== null && { plainer }) });
    }
  }
  const { cell = 64 } = props;
  if (typeof cell !== 'number' || !(cell > 0)) return invalid('cell must be a number more than 0');
  const lazy = instances === 'on' && (steps.length > 0 || deferringGeometry());
  const passing = lazy && deferringGeometry();
  const made = new Map<string, { index: number; own: Record<string, ContextValue>; values: ContextValues; marks?: ReturnType<typeof groundMarks>; places: Placement[] }>();
  samples.forEach((point, index) => {
    const own = { ...base };
    for (const { name, from, scale, offset } of bound) {
      const value = from === 'index' ? index : fieldOf(point, from);
      // A word is given as it is; a number may be scaled and moved.
      if (value !== undefined) own[name] = typeof value === 'number' ? value * scale + offset : value;
    }
    for (const prop of found.props) if (prop.required && own[prop.name] === undefined) invalid(`point ${index}: ${found.type} needs ${prop.name}`);
    const key = JSON.stringify(bound.map(({ name }) => own[name]));
    let one = made.get(key);
    if (!one) {
      const values: ContextValues = (found.evaluate({ ...context, path: `${path}/${index}`, props: own, inputs: {} }) as ContextValues | undefined) ?? {};
      if (!isRecord(values.geometry)) return invalid(`${found.type} gives no geometry`);
      // Where the thing is made again when it is wanted, what was made to learn of it is not kept: only what it gives, and its marks on the ground.
      made.set(key, one = passing ? { index, own, values: Object.fromEntries(['geometry', 'glass'].map(name => [name, isRecord(values[name]) ? {} : null])), marks: groundMarks(values.geometry), places: [] } : { index, own, values, places: [] });
    }
    one.places.push(placement(point, orient, message => invalid(`point ${index}: ${message}`)));
  });
  const meshes = (value: unknown): ContextValue[] => (isRecord(value) && value.kind === 'merge' && Array.isArray(value.geometries) ? value.geometries.flatMap(meshes) : [value as ContextValue]);
  return Object.fromEntries(['geometry', 'glass'].map(name => {
    const geometries: ContextValue[] = [], all: unknown[] = [];
    for (const { index, own, values, marks: kept, places } of made.values()) {
      const geometry = values[name];
      if (!isRecord(geometry)) continue;
      const marks = name === 'geometry' ? kept ?? groundMarks(geometry) : [];
      if (marks.length) all.push(...places.flatMap(place => placeMarks(marks, placementMatrix(place))));
      if (lazy) {
        // Each different making at its levels, and every place it stands. A level is the whole of the thing, made
        // when it is wanted where the host can do that: its key is all it is made from.
        const level = (settings: Record<string, ContextValue>, plainer?: number): unknown => {
          const at = { ...context, path: `${path}/${index}`, props: settings, inputs: {} };
          if (plainer !== undefined) return deferringGeometry() ? laterPlainer(found, at, name, plainer) : plainerGeometry(remade(found, at)[name], plainer);
          return deferringGeometry() ? later(found, at, name) : settings === own ? geometry : remade(found, at)[name];
        };
        geometries.push({ kind: 'instances', matrices: places.flatMap(placementMatrix), cell, levels: [{ distance: 0, geometry: level(own) },
          ...steps.map(step => ({ distance: step.distance, geometry: step.props ? level({ ...own, ...step.props }, step.plainer) : null }))] } as unknown as ContextValue);
      } else if (instances === 'on') {
        // Each mesh of each different making once, and every place it stands.
        const matrices = places.flatMap(placementMatrix);
        geometries.push(...meshes(geometry).map(mesh => ({ kind: 'instances', geometry: mesh, matrices })));
      } else geometries.push(...places.map(place => ({ kind: 'transform', geometry, ...place })));
    }
    return [name, { kind: 'merge', geometries, ...(all.length && { marks: all as unknown as ContextValue }) }];
  }));
}

/**
 * `where`: only the points that say these things are copied to. `{"phase": 1}` keeps the points whose `phase` is
 * 1, read from the point itself and then from its `attributes`. So one set of places serves several copies, each
 * of its own share of them: the signals of one street of a crossing, and those of the street across.
 */
function chosen(context: ExtensionNodeEvalContext): ExtensionNodeEvalContext {
  const { where } = context.props;
  if (where === undefined) return context;
  const asked = isRecord(where) ? Object.entries(where) : undefined;
  if (!asked || !asked.every(([, value]) => typeof value === 'number' || typeof value === 'string')) return fail('invalid-copy', context.path + ': where must be an object of point field: the number or word it must be');
  const points = context.inputs.points ?? context.props.points, samples = isRecord(points) ? points.points ?? points.samples : points;
  // (What is not a list of points is refused further on, in its own words.)
  if (!Array.isArray(samples)) return context;
  const kept = samples.filter(point => asked.every(([name, value]) => fieldOf(point, name) === value)) as ContextValue[];
  return { ...context, inputs: { ...context.inputs, points: isRecord(points) ? { ...points, [points.points !== undefined ? 'points' : 'samples']: kept } : kept } };
}

/** What `copy` gives: one geometry at every point, or with a `type` a node made for each point from its data. */
export function evaluateCopies(given: ExtensionNodeEvalContext): ContextValues {
  const none: ContextValues = { points: { points: [] }, lights: { primitive: 'lights', vertices: [] } }, context = chosen(given);
  if (context.props.type !== undefined) return { ...evaluateCopyOf(context), ...none };
  const places = copiedPoints(context);
  if (places) {
    return { geometry: { primitive: 'points', vertices: places.map(place => place.position) }, glass: { kind: 'merge', geometries: [] },
      points: { points: places as unknown as ContextValue }, lights: lightsShown(places) };
  }
  return { geometry: evaluateCopy(context), glass: { kind: 'merge', geometries: [] }, ...none };
}

const turned = ['tangent', 'side', 'normal', 'up', 'aim'];

/**
 * Where the thing copied is not a shape but places (a lamp's lights, a tree's nests), the copies are places too:
 * each one of them set at every point, moved, turned and scaled as a shape would be, and keeping what else it
 * carries (its colour, its strength). So what stands at a place on one lamp stands at that place on every lamp.
 */
function copiedPoints({ path, props, inputs }: ExtensionNodeEvalContext): ReturnType<typeof readPoints> | undefined {
  const { geometry } = inputs;
  const held = isRecord(geometry) && (geometry.primitive === 'points' || Array.isArray(geometry.points) || Array.isArray(geometry.samples));
  if (!held && !Array.isArray(geometry)) return;
  const invalid = (message: string): never => fail('invalid-copy', path + ': ' + message);
  const { orient } = props;
  if (!isOrient(orient)) return invalid('orient must be full, horizontal or none');
  const points = inputs.points ?? props.points;
  const samples = isRecord(points) ? points.points ?? points.samples : points;
  if (!Array.isArray(samples)) return invalid('points must be an array or a wrapper with a points or samples array');
  const copied = readPoints(geometry, message => invalid('geometry: ' + message));
  return samples.flatMap((sample, index) => {
    const matrix = placementMatrix(placement(sample, orient, message => invalid(`point ${index}: ${message}`))) as unknown as Matrix4;
    return copied.map(each => ({
      ...each, position: moved(matrix, each.position),
      ...Object.fromEntries(turned.flatMap(name => matches(each[name], 'vector3') ? [[name, direction(matrix, each[name] as Vec3)]] : [])),
    }));
  });
}

export function evaluateCopy({ path, props, inputs }: ExtensionNodeEvalContext): ContextValue {
  const invalid = (message: string): never => fail('invalid-copy', path + ': ' + message);
  const { orient } = props;
  if (!isOrient(orient)) return invalid('orient must be full, horizontal or none');
  const geometry = inputs.geometry;
  if (!isRecord(geometry)) return invalid('geometry must be a descriptor object');
  const points = inputs.points ?? props.points;
  const samples = isRecord(points) ? points.points ?? points.samples : points;
  if (!Array.isArray(samples)) return invalid('points must be an array or a wrapper with a points or samples array');
  const placed = samples.map((point, index) => placement(point, orient, message => invalid(`point ${index}: ${message}`)));
  if (props.instances !== undefined && props.instances !== 'off' && props.instances !== 'on') return invalid('instances must be off or on');
  if (props.instances !== 'on') return { kind: 'merge', geometries: placed.map(place => ({ kind: 'transform', geometry, ...place })) };
  // Each mesh once, and where it stands: the places are the same for every mesh of the geometry.
  const matrices = placed.flatMap(placementMatrix), meshes: ContextValue[] = [];
  const gather = (value: unknown): void => {
    if (isRecord(value) && value.kind === 'merge' && Array.isArray(value.geometries)) value.geometries.forEach(gather);
    else if (isRecord(value) && value.kind === undefined) meshes.push(value as ContextValue);
    else invalid('with instances on, geometry must be a mesh or a merge of meshes');
  };
  gather(geometry);
  // What the thing does to the ground about it goes where each copy goes: once it is taken apart into meshes
  // there is nothing left to say so.
  const marks = groundMarks(geometry), all = marks.length ? placed.flatMap(place => placeMarks(marks, placementMatrix(place))) : [];
  return { kind: 'merge', geometries: matrices.length ? meshes.map(mesh => ({ kind: 'instances', geometry: mesh, matrices })) : [], ...(all.length && { marks: all as unknown as ContextValue }) };
}
