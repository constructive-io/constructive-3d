import { type ContextValue, type ContextValues, type ExtensionNodeType, fail, freeze, operatorNamed } from '@constructive-3d/core';
import { evaluateStamps } from '@constructive-3d/plants';

/**
 * `stamp`: a node of any type made at every point, each with settings of its own.
 *
 * `copy` puts one finished thing at many places, and every copy is the same. A street is not like that: no two
 * houses on it are one house, the cars along it are of different makes and colours, and its trees are of different
 * ages. What differs is data, and it belongs to the place: this lot is 8 wide, has seed 4127 and is to be a Queen
 * Anne. `stamp` reads that data. `bind` names, for a setting of the node, the field of the point to take it from (the
 * point's own, then its `attributes`); points that give the same values share one copy. So a list of points with
 * data on them is a description of everything that stands there, and `attributeRandom` and `attributeSet` write
 * that data.
 *
 * Each different copy is made once and drawn at every point that asked for it (`instances on`, as it comes), so a
 * street of two hundred houses of twenty-four sorts stores twenty-four. With `instances off` meshes are joined
 * into one.
 *
 * What the node gives besides `geometry` that is drawn apart (the `glass` of a building or a car) is given the
 * same way, as `glass`.
 */
/** What each kind of thing is made of, where a renderer draws that in a way of its own. */
const surfaces: Readonly<Record<string, string>> = { 'c3d::car': 'paint', 'c3d::motorcycle': 'paint', 'c3d::tram': 'paint', 'c3d::person': 'soft' };

const marked = (value: ContextValue, surface: string | undefined): ContextValue => {
  if (!surface || typeof value !== 'object' || value === null || Array.isArray(value)) return value;
  const one = value as Record<string, unknown>;
  if (one.kind === 'merge' && Array.isArray(one.geometries)) return { ...one, geometries: one.geometries.map(each => marked(each as ContextValue, surface)) } as unknown as ContextValue;
  return (one.kind === 'transform' || one.kind === 'instances' ? { ...one, geometry: marked(one.geometry as ContextValue, surface) } : { ...one, surface }) as unknown as ContextValue;
};

/** The `stamp` node. `others` are the node types it may make: every one a host has, but a stamp. */
export function stampNodeType(others: readonly ExtensionNodeType[]): ExtensionNodeType {
  return {
    type: 'c3d::stamp', inputs: [{ name: 'points', type: 'object' }], outputs: [{ name: 'geometry', type: 'object' }, { name: 'glass', type: 'object' }],
    props: [{ name: 'type', type: 'string', required: true }, { name: 'props', type: 'object' }, { name: 'bind', type: 'object' },
      { name: 'points', type: 'object' }, { name: 'orient', type: 'string', default: 'full' }, { name: 'instances', type: 'string', default: 'on' }],
    evaluate: context => {
      const found = typeof context.props.type === 'string' ? operatorNamed(others, context.props.type) : undefined;
      const { instances } = context.props;
      if (instances !== 'on' && instances !== 'off') return fail('invalid-stamp', `${context.path}: instances must be one of on, off`);
      const made = evaluateStamps(context, type => operatorNamed(others, type), { outputs: ['geometry', 'glass'], refused: ['c3d::stamp', 'c3d::plantStamp'], instances: instances === 'on' });
      const surface = found ? surfaces[found.type] : undefined;
      return freeze({ geometry: marked(made.geometry, surface), glass: made.glass }) as unknown as ContextValues;
    },
  };
}
