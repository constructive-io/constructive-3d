/**
 * Geometry that is made when it is wanted.
 *
 * A scene of a few hundred houses is several gigabytes of corners if every house is made in full before anything is
 * drawn, and most of them are never seen from near enough to need it. So a node may hand over, in place of a
 * geometry, a description of one: a `key` that names it, and the making of it kept here under that key. Whoever
 * draws the scene asks for the geometry when something that uses it comes near, shares it between everything with
 * the same key, and lets it go again when it is far away and room is short.
 *
 * The making is a function of the key alone: the same key is always the same geometry, whenever it is asked for
 * and in whatever order. So what is drawn does not depend on where the camera has been.
 *
 * A host says that it can draw such geometry (`evaluateFrame` with `deferGeometry`). For one that does not, a
 * node's `deferGeometry` makes the geometry there and then, and nothing is different.
 */
export interface DeferredGeometry { readonly kind: 'deferred'; readonly key: string }

const makers = new Map<string, () => unknown>();
let deferring = false;

/** Runs `work` with geometry deferred or not, as the host of this evaluation can draw it. */
export function withDeferredGeometry<T>(on: boolean, work: () => T): T {
  const before = deferring;
  deferring = on;
  try { return work(); } finally { deferring = before; }
}

/** Whether a node's geometry is being deferred in the evaluation now running. */
export const deferringGeometry = (): boolean => deferring;

/**
 * For a node: the geometry `make` gives, or where the host can draw deferred geometry a description of it under
 * `key`. The key must say everything the geometry depends on, since one key is one geometry wherever it is used.
 */
export function deferGeometry(key: string, make: () => unknown): unknown {
  if (!deferring) return make();
  makers.set(key, make);
  return { kind: 'deferred', key } satisfies DeferredGeometry;
}

export const isDeferredGeometry = (value: unknown): value is DeferredGeometry =>
  typeof value === 'object' && value !== null && (value as { kind?: unknown }).kind === 'deferred' && typeof (value as { key?: unknown }).key === 'string';

/** The geometry of a key, made now. Nothing is kept: whoever asks keeps what it needs. Undefined for a key nothing gave. */
export function resolveDeferredGeometry(key: string): unknown {
  return makers.get(key)?.();
}

/** A geometry with every description in it made: for a reader that wants all of a scene at once, as an exporter does. */
export function settledGeometry(value: unknown): unknown {
  if (isDeferredGeometry(value)) return settledGeometry(resolveDeferredGeometry(value.key));
  if (Array.isArray(value)) { const next = value.map(settledGeometry); return next.some((item, i) => item !== value[i]) ? next : value; }
  if (typeof value !== 'object' || value === null || ArrayBuffer.isView(value)) return value;
  const { kind } = value as { kind?: unknown };
  if (kind !== 'merge' && kind !== 'instances' && kind !== 'lod' && kind !== 'transform' && kind !== undefined) return value;
  let next: Record<string, unknown> | undefined;
  for (const name of ['geometry', 'geometries', 'levels', 'base', 'cutters']) {
    const had = (value as Record<string, unknown>)[name];
    if (had === undefined || typeof had !== 'object') continue;
    const now = settledGeometry(had);
    if (now !== had) (next ??= { ...value as Record<string, unknown> })[name] = now;
  }
  return next ?? value;
}
