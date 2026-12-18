import { isRecord } from './contexts.js';
import { type Placement, placementMatrix } from './place.js';

/**
 * What a thing does to the ground about it.
 *
 * A tree is more than a trunk and a crown: under it the ground is shaded, its leaves lie there, and where its roots
 * are the grass is thin. A path is more than a strip of gravel: the ground beside it is trodden, and its stones
 * get into the lawn. A generator says so by leaving marks with the geometry it gives (`marks`, on the value): each
 * a named effect (`field`), a shape on the ground in the geometry's own x and z, and how strong it is. Whatever
 * places the geometry places its marks with it, and a ground that is handed the placed things reads the marks and
 * answers them. So what stands on a piece of land has consequences for it, and no generator need know another.
 */
export interface GroundMark {
  /** The effect: `shade`, `litter`, `roots`, `wear`, `surface`, or any name a ground knows. */
  readonly field: string;
  /** A round mark: its middle, in x and z. */
  readonly at?: readonly [number, number];
  /** Or a drawn one: the line it follows, in x and z. */
  readonly line?: readonly (readonly [number, number])[];
  /** How far it reaches from its middle or its line, in metres. */
  readonly radius: number;
  /** How strong it is where it is strongest, 0 to 1 (1 when left out). */
  readonly strength?: number;
  /** How much of its reach is taken up by fading out, 0 (a hard edge) to 1 (fading from the middle); 0.5 when left out. */
  readonly soft?: number;
  /** For `surface`: what the ground is covered with there, by the name of a pattern. */
  readonly kind?: string;
}

const pair = (value: unknown): value is [number, number] => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);

/** Whether a value is a mark a ground can read. */
export function isGroundMark(value: unknown): value is GroundMark {
  if (!isRecord(value) || typeof value.field !== 'string' || !value.field) return false;
  if (typeof value.radius !== 'number' || !(value.radius > 0) || !Number.isFinite(value.radius)) return false;
  if (value.strength !== undefined && !(typeof value.strength === 'number' && value.strength >= 0 && value.strength <= 1)) return false;
  if (value.soft !== undefined && !(typeof value.soft === 'number' && value.soft >= 0 && value.soft <= 1)) return false;
  if (value.kind !== undefined && typeof value.kind !== 'string') return false;
  if (value.line !== undefined) return value.at === undefined && Array.isArray(value.line) && value.line.length >= 2 && value.line.every(pair);
  return pair(value.at);
}

/** Marks moved as the geometry they came with is moved: `matrix` is sixteen numbers, a column at a time. */
export function placeMarks(marks: readonly GroundMark[], matrix: readonly number[]): GroundMark[] {
  const move = ([x, z]: readonly [number, number]): [number, number] => [matrix[0] * x + matrix[8] * z + matrix[12], matrix[2] * x + matrix[10] * z + matrix[14]];
  // How much bigger the thing is on the ground, taken as the same both ways.
  const grown = Math.sqrt(Math.abs(matrix[0] * matrix[10] - matrix[8] * matrix[2])) || 1;
  return marks.map(mark => ({ ...mark, ...(mark.at && { at: move(mark.at) }), ...(mark.line && { line: mark.line.map(move) }), radius: mark.radius * grown }));
}

/**
 * Every mark left with a geometry and with what it is made of, where each has come to stand: through merges,
 * through what was moved (`transform`) and what was copied to many places (`instances`), and through levels of
 * detail (the nearest level speaks for the thing).
 */
export function groundMarks(value: unknown): GroundMark[] {
  const found: GroundMark[] = [];
  const gather = (one: unknown, matrix: readonly number[] | undefined, depth: number): void => {
    if (!isRecord(one) || depth > 32) return;
    const add = (marks: readonly GroundMark[]): void => { found.push(...(matrix ? placeMarks(marks, matrix) : marks)); };
    if (Array.isArray(one.marks)) add((one.marks as unknown[]).filter(isGroundMark));
    if (one.kind === 'merge' && Array.isArray(one.geometries)) for (const part of one.geometries) gather(part, matrix, depth + 1);
    else if (one.kind === 'transform' && Array.isArray(one.translate) && Array.isArray(one.scale)) {
      const own = placementMatrix(one as unknown as Placement);
      gather(one.geometry, matrix ? multiply(matrix, own) : own, depth + 1);
    } else if (one.kind === 'instances' && Array.isArray(one.matrices)) {
      const places = one.matrices as number[];
      for (let i = 0; i + 16 <= places.length; i += 16) {
        const own = places.slice(i, i + 16);
        gather(one.geometry, matrix ? multiply(matrix, own) : own, depth + 1);
      }
    } else if (one.kind === 'lod' && Array.isArray(one.levels) && isRecord(one.levels[0])) gather((one.levels[0] as Record<string, unknown>).geometry, matrix, depth + 1);
  };
  gather(value, undefined, 0);
  return found;
}

function multiply(a: readonly number[], b: readonly number[]): number[] {
  const out = new Array<number>(16).fill(0);
  for (let column = 0; column < 4; column++) for (let row = 0; row < 4; row++) {
    for (let k = 0; k < 4; k++) out[column * 4 + row] += a[k * 4 + row] * b[column * 4 + k];
  }
  return out;
}
