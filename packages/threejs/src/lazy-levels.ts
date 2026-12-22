import { isDeferredGeometry, resolveDeferredGeometry } from '@constructive-3d/core';
import { type BufferGeometry, type Camera, type Color, InstancedMesh, LOD, type Material, Matrix4, type Mesh, MeshLambertMaterial, type Object3D, Vector3 } from 'three';

/**
 * Levels of detail whose geometry is made when it is wanted.
 *
 * A thing drawn at many places has a mesh for each of its levels. A level may be given as a description of its
 * geometry (`deferred`, see core) and not the geometry: then nothing of it is made until one of the squares of
 * ground the places are grouped by comes near enough to show it. It is asked for a little before that, while the
 * level below is still what is drawn, so it is there when it is wanted; until it is there the nearest level that
 * is there is drawn in its place, so nothing is ever missing. All the squares that show a level draw the one
 * geometry. When what is held is more than the room allowed for it (`budget`), what has been longest out of
 * anyone's range is let go, and is made again, the same, if the camera comes back. A picture made whole
 * (`settleLazyGeometry`) keeps all it draws until the next one is made, whatever the room.
 *
 * A square changes level a little further out than it changes back (`slack`), so one that sits on a threshold does
 * not flicker between two, and nothing is let go while any square is within the range it is asked for at.
 */
export interface LazyGeometryOptions {
  /** How many bytes of geometry made on demand may be held before what is out of range is let go. Default 1.5 GB. */
  budget?: number;
  /** A level is asked for when a square is within its distance times this. Default 1.3. */
  ahead?: number;
  /** A square stays at its level until it is this share past the threshold. Default 0.06. */
  slack?: number;
  /** Gives the geometry of a key: at once, or later. Left out, the making kept in core is run, here. */
  resolve?: (key: string) => unknown;
  /** For looking at the levels themselves: each is drawn in a colour of its own, the nearest green, then yellow, orange, red and violet. */
  showLevels?: boolean;
  /** For looking at the changes of level: a square that shows another level than in the picture before is drawn in its new level's colour, and all else as it is. */
  showChanges?: boolean;
  /** The objects (by path, as `/obj/trees`) those two colour: every other is drawn as it is. None: all of them. */
  showOnly?: readonly string[];
}

const settings = { budget: 1.5e9, ahead: 1.3, slack: 0.06, resolve: resolveDeferredGeometry as (key: string) => unknown, showLevels: false, showChanges: false, showOnly: [] as readonly string[] };
const levelColors = [0x3fae4a, 0xe6d23a, 0xe8892b, 0xd23c3c, 0x8b55c9], levelMaterials: MeshLambertMaterial[] = [];
const levelMaterial = (level: number): MeshLambertMaterial => levelMaterials[level] ??= new MeshLambertMaterial({ color: levelColors[Math.min(level, levelColors.length - 1)] });

export function configureLazyGeometry(options: LazyGeometryOptions): void {
  if (options.budget !== undefined && options.budget >= 0) settings.budget = options.budget;
  if (options.ahead !== undefined && options.ahead >= 1) settings.ahead = options.ahead;
  if (options.slack !== undefined && options.slack >= 0 && options.slack < 0.5) settings.slack = options.slack;
  if (options.resolve) settings.resolve = options.resolve;
  if (options.showLevels !== undefined) settings.showLevels = options.showLevels;
  if (options.showChanges !== undefined) settings.showChanges = options.showChanges;
  if (options.showOnly !== undefined) settings.showOnly = options.showOnly;
}

/** What is held now, for a host to show or to measure. */
export const lazyGeometryStats = { bytes: 0, held: 0, made: 0, released: 0, pending: 0 };

/** One mesh of a level, and where it lies in the thing if not at its origin. */
export interface Part { readonly mesh: Mesh; readonly local?: Matrix4 }

interface Slot {
  readonly distance: number;
  /** The key of a level given as a description; undefined for one given whole. */
  readonly key?: string;
  /** Its meshes, each where it lies in the thing: undefined while it is not made, empty where it has none. */
  parts?: readonly Part[];
  state: 'none' | 'pending' | 'ready';
  bytes: number;
  /** What was made with its meshes and is let go with them (`madeWith`). */
  own?: { dispose(): void }[];
  /** When a square last showed it or was within the range it is asked for at. */
  wanted: number;
}

/**
 * What is made for a geometry as it is made into meshes and belongs to it alone: the textures of the images it
 * brought, and the materials that hold them. While `now` is a list, whatever makes one adds it; a level that is let
 * go lets go of its own with its geometry, or a town walked through again and again keeps the pictures of every
 * tree it ever drew. A copy of such a material is its owner's too (`madeFrom`): the copies are what is drawn, and
 * what draws shadows keeps a material's picture until the material is let go. (One still in use elsewhere is only
 * sent to the graphics card again.)
 */
export const madeWith: { now?: { dispose(): void }[]; readonly of: WeakMap<object, { dispose(): void }[]> } = { of: new WeakMap() };
/** Says that `copy` was made from `from`: it belongs to what `from` belongs to, and goes with it. */
export function madeFrom(from: object, copy: { dispose(): void }): void {
  const own = madeWith.of.get(from);
  if (!own) return;
  own.push(copy);
  madeWith.of.set(copy, own);
}

export interface LazyLevels {
  readonly slots: Slot[];
  readonly cells: LazyCell[];
  /** Makes a mesh of a geometry, with the materials of the object these levels belong to. */
  readonly make: (geometry: unknown) => readonly Part[];
  readonly material: (material: Material | Material[]) => Material;
  readonly places: readonly number[];
  readonly tints?: readonly number[];
  gone: boolean;
}

const groups = new Set<LazyLevels>(), waiting = new Set<Promise<void>>();
let settling = false, marked = false, began = 0, hurry = 0;
const eye = new Vector3(), there = new Vector3(), place = new Matrix4();

const size = (geometry: BufferGeometry): number => {
  let bytes = geometry.index ? geometry.index.array.byteLength : 0;
  for (const attribute of Object.values(geometry.attributes)) bytes += (attribute.array as { byteLength: number }).byteLength;
  return bytes;
};

function arrived(levels: LazyLevels, slot: Slot, geometry: unknown): void {
  lazyGeometryStats.pending--;
  if (levels.gone) { slot.state = 'none'; return; }
  const before = madeWith.now;
  madeWith.now = slot.own = [];
  try { slot.parts = geometry === undefined || geometry === null ? [] : levels.make(geometry); } finally { madeWith.now = before; }
  slot.state = 'ready';
  slot.bytes = slot.parts.reduce((sum, part) => sum + size(part.mesh.geometry), 0);
  lazyGeometryStats.bytes += slot.bytes;
  lazyGeometryStats.held++;
  lazyGeometryStats.made++;
  release();
}

function ask(levels: LazyLevels, slot: Slot): void {
  if (slot.state !== 'none' || slot.key === undefined) return;
  // Made here, a geometry takes a moment: one for each picture drawn, unless every one is being waited for.
  const now = performance.now();
  let given: unknown;
  slot.state = 'pending';
  lazyGeometryStats.pending++;
  try { given = settings.resolve(slot.key); } catch { given = undefined; }
  if (given instanceof Promise) {
    const done: Promise<void> = given.then(value => arrived(levels, slot, value), () => arrived(levels, slot, undefined)).finally(() => waiting.delete(done));
    waiting.add(done);
  } else {
    arrived(levels, slot, given);
    hurry = now;
  }
}

/** Lets go of what is made on demand and out of everyone's range, the longest unwanted first, until what is held fits. */
function release(): void {
  if (lazyGeometryStats.bytes <= settings.budget) return;
  // (A picture being made whole has first to say all it wants: until it has gone over everything once, what the
  // picture before it drew may be what it draws too, and letting that go would be making it again a moment later.)
  if (settling && !marked) return;
  const now = performance.now(), idle: [LazyLevels, Slot, number][] = [];
  for (const levels of groups) levels.slots.forEach((slot, level) => {
    // (What a picture made whole has asked for is wanted however long the picture takes to come and to be drawn:
    // a picture that needs more than there is room for is given the room.)
    if (slot.key !== undefined && slot.state === 'ready' && slot.bytes > 0 && now - slot.wanted > 1500 && !(began > 0 && slot.wanted >= began)) idle.push([levels, slot, level]);
  });
  idle.sort((a, b) => a[1].wanted - b[1].wanted);
  for (const [levels, slot, level] of idle) {
    if (lazyGeometryStats.bytes <= settings.budget) break;
    drop(levels, slot, level);
  }
}

function drop(levels: LazyLevels, slot: Slot, level: number): void {
  for (const cell of levels.cells) cell.forget(level);
  for (const part of slot.parts ?? []) part.mesh.geometry.dispose();
  for (const one of slot.own ?? []) one.dispose();
  slot.own = undefined;
  lazyGeometryStats.bytes -= slot.bytes;
  lazyGeometryStats.held--;
  lazyGeometryStats.released++;
  slot.parts = undefined;
  slot.bytes = 0;
  slot.state = 'none';
}

/** One square of ground's places, showing the level for its distance of those that are made. */
export class LazyCell extends LOD {
  readonly isLazyCell = true;
  readonly drawn: (InstancedMesh[] | undefined)[] = [];
  private named = '';
  private level = -1;
  /** The level drawn now (-1 nothing), and the one drawn in the picture before (-2 before there was one). */
  shownNow = -1;
  shownBefore = -2;
  /** How far off it was when last asked. */
  away = 0;

  constructor(private readonly of: LazyLevels, private readonly members: readonly number[], private readonly middle: readonly number[], private readonly tint: Color, private readonly finish: (mesh: InstancedMesh, from: Mesh) => InstancedMesh) {
    super();
    this.position.fromArray(middle as number[]);
  }

  forget(level: number): void {
    for (const mesh of this.drawn[level] ?? []) {
      this.remove(mesh);
      mesh.dispose();
    }
    this.drawn[level] = undefined;
  }

  /** This square's own drawing of a level that is made: each of its meshes at every place of the square. */
  private show(level: number): InstancedMesh[] | undefined {
    const parts = this.of.slots[level].parts;
    if (!parts) return;
    const had = this.drawn[level];
    if (had && had.length === parts.length && had.every((mesh, i) => mesh.geometry === parts[i].mesh.geometry)) return had;
    if (had) this.forget(level);
    const { places, tints } = this.of, [mx, my, mz] = this.middle;
    return this.drawn[level] = parts.map(({ mesh: from, local }) => {
      const mesh = new InstancedMesh(from.geometry, this.of.material(from.material), this.members.length);
      const array = mesh.instanceMatrix.array as Float32Array;
      this.members.forEach((i, n) => {
        if (local) {
          place.fromArray(places as number[], i).multiply(local);
          for (let k = 0; k < 16; k++) array[n * 16 + k] = place.elements[k];
        } else for (let k = 0; k < 16; k++) array[n * 16 + k] = places[i + k];
        array[n * 16 + 12] -= mx;
        array[n * 16 + 13] -= my;
        array[n * 16 + 14] -= mz;
        if (tints) mesh.setColorAt(n, this.tint.setRGB(tints[i / 16 * 3], tints[i / 16 * 3 + 1], tints[i / 16 * 3 + 2]));
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.userData = { primitive: 'instances' };
      mesh.userData.own = mesh.material;
      mesh.userData.tints = mesh.instanceColor;
      this.finish(mesh, from);
      this.add(mesh);
      mesh.updateMatrixWorld(true);
      return mesh;
    });
  }

  override update(camera: Camera): void {
    this.showAt(eye.setFromMatrixPosition(camera.matrixWorld).distanceTo(there.setFromMatrixPosition(this.matrixWorld)) / ((camera as { zoom?: number }).zoom ?? 1));
  }

  /** The path of the object this is part of: the nearest above it that is named as one (`/obj/trees`). */
  owner(): string {
    if (this.named) return this.named;
    let above = this.parent;
    while (above && !above.name.startsWith('/')) above = above.parent;
    return above ? this.named = above.name : '';
  }

  /** Shows the level for a distance: what `update` does for a camera, for a reader that has only the distance. */
  showAt(distance: number): void {
    const { slots } = this.of, { ahead, slack } = settings;
    if (!slots.length) return;
    // The level for this distance; and the level it is at stays until it is a little past the threshold it would leave by.
    let level = 0;
    for (let i = 1; i < slots.length && distance >= slots[i].distance; i++) level = i;
    const at = this.level;
    if (at >= 0 && level !== at && !settling) {
      const low = slots[at].distance * (1 - slack), high = at + 1 < slots.length ? slots[at + 1].distance * (1 + slack) : Infinity;
      if (distance >= low && distance < high) level = at;
    }
    this.level = level;
    const now = performance.now();
    slots[level].wanted = now;
    if (slots[level].state === 'none' && (settling || now - hurry > 12)) ask(this.of, slots[level]);
    // The level nearer than this one is asked for before it is wanted. (Not when every picture is waited for: then only
    // what is drawn is made. Nor when there is no room left: it would be let go before it was drawn.)
    if (level > 0 && !settling && lazyGeometryStats.bytes < settings.budget && distance < slots[level].distance * ahead) {
      slots[level - 1].wanted = now;
      if (slots[level - 1].state === 'none' && now - hurry > 12) ask(this.of, slots[level - 1]);
    }
    // What is drawn: this level if it is made, or else the nearest that is, the plainer before the finer.
    let shown = -1;
    for (let i = level; i < slots.length && shown < 0; i++) if (slots[i].state === 'ready') shown = i;
    for (let i = level - 1; i >= 0 && shown < 0; i--) if (slots[i].state === 'ready') shown = i;
    if (shown >= 0 && shown !== level) slots[shown].wanted = now;
    const meshes = shown >= 0 ? this.show(shown) : undefined;
    this.shownNow = meshes ? shown : -1;
    this.away = distance;
    const colours = settings.showLevels || settings.showChanges;
    if (meshes?.length && (colours || meshes[0].material !== meshes[0].userData.own)) {
      // In its level's colour and no other: what tints it at each place is left off while it is.
      const marked = colours && (settings.showLevels || (this.shownBefore !== -2 && this.shownBefore !== shown)) && (!settings.showOnly.length || settings.showOnly.includes(this.owner()));
      for (const mesh of meshes) {
        mesh.material = marked ? levelMaterial(shown) : mesh.userData.own as Material;
        mesh.instanceColor = marked ? null : mesh.userData.tints as InstancedMesh['instanceColor'];
      }
    }
    for (const others of this.drawn) if (others) for (const other of others) other.visible = others === meshes;
  }
}

/** Levels for the places of one thing: those given whole are made now, those given as descriptions when wanted. */
export function lazyLevels(steps: readonly { distance: number; geometry?: unknown }[], places: readonly number[], tints: readonly number[] | undefined,
  make: (geometry: unknown) => readonly Part[], material: (material: Material | Material[]) => Material): LazyLevels {
  const levels: LazyLevels = {
    slots: steps.map((step): Slot => {
      if (isDeferredGeometry(step.geometry)) return { distance: step.distance, key: step.geometry.key, state: 'none', bytes: 0, wanted: 0 };
      return { distance: step.distance, parts: step.geometry === null || step.geometry === undefined ? [] : make(step.geometry), state: 'ready', bytes: 0, wanted: 0 };
    }),
    cells: [], make, material, places, tints, gone: false,
  };
  groups.add(levels);
  return levels;
}

/** Lets go of everything these levels hold: the object they belong to is gone. */
export function disposeLazyLevels(levels: LazyLevels): void {
  if (levels.gone) return;
  levels.gone = true;
  groups.delete(levels);
  levels.slots.forEach((slot, level) => {
    if (slot.key !== undefined && slot.state === 'ready') drop(levels, slot, level);
    else { for (const cell of levels.cells) cell.forget(level); for (const part of slot.parts ?? []) part.mesh.geometry.dispose(); }
  });
}

/** A change of level between one picture and the next: what changed, from which level to which (-1 is nothing drawn), how far off, and where. */
export interface LazyLevelChange { readonly object: string; readonly from: number; readonly to: number; readonly distance: number; readonly at: readonly number[]; readonly radius: number }

/** Marks the start of a picture: the changes of level are counted from what each square shows now. */
export function beginLazyPicture(): void {
  for (const levels of groups) for (const cell of levels.cells) cell.shownBefore = cell.shownNow === -1 && cell.shownBefore === -2 ? -2 : cell.shownNow;
}

/** The squares that show another level than when the picture began (see `beginLazyPicture`). */
export function lazyLevelChanges(): LazyLevelChange[] {
  const changes: LazyLevelChange[] = [];
  for (const levels of groups) for (const cell of levels.cells) {
    if (cell.shownBefore === -2 || cell.shownBefore === cell.shownNow) continue;
    // (How big it is: the ball round what it draws now, or drew before if it draws nothing.)
    const drawn = cell.drawn[cell.shownNow >= 0 ? cell.shownNow : cell.shownBefore] ?? [];
    const radius = drawn.reduce((most, mesh) => Math.max(most, mesh.boundingSphere?.radius ?? 0), 0);
    changes.push({ object: cell.owner(), from: cell.shownBefore, to: cell.shownNow, distance: cell.away, at: there.setFromMatrixPosition(cell.matrixWorld).toArray(), radius });
  }
  return changes;
}

/**
 * Makes everything a picture from this camera draws, and resolves when it is all there: for a picture that must
 * be whole, as a rendered frame must. Nothing is asked for ahead while it runs.
 */
export async function settleLazyGeometry(scene: Object3D, camera: Camera): Promise<void> {
  settling = true;
  marked = false;
  began = performance.now();
  try {
    for (let pass = 0; pass < 64; pass++) {
      scene.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      const before = lazyGeometryStats.made;
      scene.traverseVisible(object => { if ((object as { isLazyCell?: boolean }).isLazyCell) (object as LazyCell).update(camera); });
      marked = true;
      release();
      if (!waiting.size && lazyGeometryStats.made === before) return;
      await Promise.all(waiting);
    }
  } finally {
    settling = false;
  }
}
