import { type ContextValues, deferGeometry, type ExtensionContextDefinition, type ExtensionNodeType, fail, isDeferredGeometry, resolveDeferredGeometry } from '@constructive-3d/core';

/**
 * How real an asset is drawn: `plain`, shapes with a colour each, or `fine`, with the detail of real surfaces laid
 * over them by the renderer: grain and weathering, leaves that move and let light through, glass that mirrors.
 * `fine` adds no geometry and fades out with distance, so it is a level of detail and not a second model.
 */
export const realismLevels = ['plain', 'fine'] as const;
export type Realism = typeof realismLevels[number];

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
/**
 * What a thing is made of, where the renderer treats it in a way of its own: `glass`, the windows of a building, with
 * rooms behind them; `clear`, the glass of a car; the paint of a car; (`soft`) cloth and skin, which are left as
 * they are; or a `plant`, whose wood stands among its own leaves and is lit as they are.
 */
export type Surface = 'glass' | 'clear' | 'paint' | 'soft' | 'plant';
const marked = new Map<string, WeakMap<object, unknown>>();

/**
 * Geometry marked for the renderer as `detail: 'fine'`, with its `surface` where it has one: the same geometry,
 * every part of it (the parts of a merge, what is repeated, each level of detail) carrying the mark. What it is
 * made of is not copied, and the same geometry is marked once. Geometry that is made when it is wanted is marked when it is made.
 */
export function withDetail<T>(value: T, surface?: Surface, fine = true, lights?: number): T {
  const sort = `${surface ?? ''} ${fine} ${lights ?? ''}`;
  if (!marked.has(sort)) marked.set(sort, new WeakMap());
  const kept = marked.get(sort)!;
  const mark = (one: unknown): unknown => {
    if (Array.isArray(one)) return typeof one[0] === 'object' && one[0] !== null ? remembered(one, () => Object.freeze(one.map(mark))) : one;
    // An image is not geometry, and is known to a renderer by being the same one.
    if (!isRecord(one) || 'pixels' in one) return one;
    // A description of a geometry that is made when it is wanted: a description of that geometry, marked.
    if (isDeferredGeometry(one)) return remembered(one, () => deferGeometry(`${one.key} marked ${sort}`, () => withDetail(resolveDeferredGeometry(one.key), surface, fine, lights)));
    return remembered(one, () => {
      const copy: Record<string, unknown> = {};
      for (const [key, part] of Object.entries(one)) copy[key] = typeof part === 'object' && part !== null ? mark(part) : part;
      if (typeof one.primitive === 'string' || typeof one.kind === 'string') {
        if (fine) copy.detail = 'fine';
        // What already says what it is made of keeps saying so: a car in a street is still paint.
        if (surface && typeof one.surface !== 'string') copy.surface = surface;
        if (lights !== undefined && one.primitive === 'mesh') copy.lights = lights;
      }
      return Object.freeze(copy);
    });
  };
  const remembered = (one: object, make: () => unknown): unknown => {
    let made = kept.get(one);
    if (made === undefined) kept.set(one, made = make());
    return made;
  };
  return mark(value) as T;
}

/**
 * A node type with `realism` added to its settings: at `fine`, every geometry it gives is marked (`withDetail`) as
 * `surface`. Its `glass` says that it is glass at either level, so that a renderer can light windows after dark, and
 * a building takes `lights` as well: how many of its windows are lit then.
 */
export function realistic(type: ExtensionNodeType, surface?: Surface): ExtensionNodeType {
  if (type.props.some(prop => prop.name === 'realism')) return type;
  const windows = surface !== 'paint' && type.outputs.some(output => output.name === 'glass') && !type.props.some(prop => prop.name === 'lights');
  return {
    ...type,
    props: [...type.props, { name: 'realism', type: 'string', default: 'plain' }, ...(windows ? [{ name: 'lights', type: 'number' as const, default: -1 }] : [])],
    evaluate: context => {
      const made = type.evaluate(context), level = context.props.realism ?? 'plain';
      if (!made) return made;
      if (level !== 'plain' && level !== 'fine') return fail('invalid-realism', `${context.path}: realism must be one of ${realismLevels.join(', ')}`);
      const lights = windows ? context.props.lights ?? -1 : -1;
      if (typeof lights !== 'number' || !(lights === -1 || lights >= 0 && lights <= 1)) return fail('invalid-realism', `${context.path}: lights must be a number from 0 to 1`);
      const fine = level === 'fine';
      if (!fine && !('glass' in made)) return made;
      return Object.freeze(Object.fromEntries(Object.entries(made).map(([name, value]) => [name, name === 'glass'
        ? withDetail(value, surface === 'paint' ? 'clear' : 'glass', fine, lights === -1 ? undefined : lights) : fine ? withDetail(value, surface) : value]))) as ContextValues;
    },
  };
}

/**
 * Gives every asset in the contexts the `realism` setting. `skip` names the node types that are left as they are:
 * those a renderer already draws in a way of their own.
 */
export function withRealism(contexts: readonly ExtensionContextDefinition[], skip: readonly string[] = [],
  surfaces: Readonly<Record<string, Surface>> = {}): readonly ExtensionContextDefinition[] {
  return contexts.map(context => ({
    ...context,
    nodeTypes: context.nodeTypes.map(type => type.type.startsWith('c3d::') && !skip.includes(type.type) ? realistic(type, surfaces[type.type]) : type),
  }));
}
