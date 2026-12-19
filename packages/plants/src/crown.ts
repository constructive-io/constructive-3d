import { seededRandom } from '@constructive-3d/core';

// Held here because looking `Math` up as a global in every inner loop is slow where globals are wrapped, as they are
// under a test runner.
const math = Math;

/**
 * A tree grown into a crown by competing for space (after Runions, Lane and Prusinkiewicz, 2007).
 *
 * Points are scattered through the shape the crown is to fill. Each pulls on the nearest twig within `reach`; a twig
 * grows one `step` toward the average of the points pulling on it; a point is used up when a twig comes within
 * `clear` of it. Branches end up evenly spread through the shape, never crossing, and denser where there is room.
 *
 * A shape that is the same all the way round grows a ball of leaves, and no tree is one. A tree's crown is what was
 * left of the space after its neighbours, the wind and its own lost limbs: further out on one side than another,
 * lower on one side, leaning to the light, and made of a few great boughs with sky between them. So the shape can be
 * `uneven` (its outline pushed out and in by a few waves round it that turn with height, its underside raised on one
 * side, its middle leaning as it rises) and `open`. An open crown is grown full, as a young tree is, and then sheds
 * what its own leaves have put in the shade: a twig goes where a leaf would have least light, which is deep inside
 * the crown and in pockets (a noise about a bough across), unless it carries wood that is still in the light. What
 * is left is boughs that go out from the trunk bare, as they grew, to a shell of foliage in masses with gaps
 * between them. And a trunk can `bend`: it leans one way and swings back, and the crown stands where the trunk
 * arrives. `smooth` eases the turns a bough took step by step, as wood does when it thickens over them.
 */
export type CrownShape = 'round' | 'dome' | 'cone' | 'column' | 'vase' | 'weeping';
export const crownShapes: readonly CrownShape[] = ['round', 'dome', 'cone', 'column', 'vase', 'weeping'];

export interface CrownOptions {
  readonly shape: CrownShape;
  readonly height: number;
  readonly spread: number;
  /** How far up the bare trunk runs, as a share of the height. */
  readonly trunk: number;
  /** How many points are scattered: more make a denser, twiggier crown. */
  readonly points: number;
  readonly reach: number;
  readonly step: number;
  readonly clear: number;
  /** Below zero the shoots lean down as they grow, above zero up. */
  readonly lift: number;
  readonly seed: number;
  /** How far from round the crown is, from 0 (the shape itself) to 1. */
  readonly uneven?: number;
  /** How much of the crown is not foliage: its inside, and gaps between its masses. From 0 (none) to 0.8. */
  readonly open?: number;
  /** How far the trunk leans and swings on its way up, as a share of the height: from 0 (straight) to 0.5. */
  readonly bend?: number;
  /** How far the turns of each bough are eased, from 0 (as grown, every step one length) to 1. */
  readonly smooth?: number;
}

type Vec3 = [number, number, number];
export type CrownLine = { primitive: 'curve'; vertices: Vec3[] };
export type CrownMark = {
  position: Vec3; tangent: Vec3; up: Vec3; symbol: string; value: number; radius: number;
  /** The way the twig runs at the mark, and how far back along it the twig is straight: where a shoot's leaves can stand. */
  along: Vec3; back: number;
};

/** The crown's radius at height `t` (0 at its base, 1 at its top), as a share of half the spread. */
function outline(shape: CrownShape, t: number): number {
  switch (shape) {
  case 'round': return math.sqrt(math.max(0, 1 - (2 * t - 1) ** 2));
  case 'dome': return math.sqrt(math.max(0, 1 - t * t));
  case 'cone': return 1 - t;
  case 'column': return math.min(1, 6 * t, 4 * (1 - t)) * 0.9 + 0.1 * math.sin(math.PI * t);
  case 'vase': return math.min(1, 0.25 + 0.75 * t) * math.sqrt(math.max(0, 1 - math.max(0, (t - 0.7) / 0.3) ** 2));
  default: return math.sqrt(math.max(0, 1 - (1.6 * t - 0.6) ** 2)) * (t < 0.375 ? 0.85 + 0.4 * t : 1);
  }
}

const maxNodes = 6000;

/** A number from 0 up to 1 that is the same every time for the same whole numbers. */
function hashed(x: number, y: number, z: number, seed: number): number {
  let h = (math.imul(x, 374761393) ^ math.imul(y, 668265263) ^ math.imul(z, 2147483647) ^ math.imul(seed, 1274126177)) >>> 0;
  h = math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth noise through space, from 0 to 1, one wave to a unit. */
function cloud(x: number, y: number, z: number, seed: number): number {
  const ix = math.floor(x), iy = math.floor(y), iz = math.floor(z), fx = x - ix, fy = y - iy, fz = z - iz;
  const ease = (f: number): number => f * f * (3 - 2 * f), ux = ease(fx), uy = ease(fy), uz = ease(fz);
  const at = (i: number, j: number, k: number): number => hashed(ix + i, iy + j, iz + k, seed);
  const along = (j: number, k: number): number => at(0, j, k) + (at(1, j, k) - at(0, j, k)) * ux;
  const across = (k: number): number => along(0, k) + (along(1, k) - along(0, k)) * uy;
  return across(0) + (across(1) - across(0)) * uz;
}

export function growCrown(options: CrownOptions, leaf: string): { lines: CrownLine[]; marks: CrownMark[] } {
  const { shape, height, spread, reach, step, clear, lift, uneven = 0, open = 0, bend = 0, smooth = 0 } = options;
  const random = seededRandom(options.seed);
  const base = height * options.trunk, tall = height - base, half = spread / 2;
  // What makes this tree unlike the next is drawn apart from what scatters the points, so that a crown with none
  // of it is the crown it always was.
  const own = seededRandom(options.seed + 104729);
  const turn = (): number => own() * 2 * math.PI;
  const phase = [turn(), turn(), turn()], weight = [0.55 + 0.3 * own(), 0.3 + 0.3 * own(), 0.12 + 0.2 * own()], twist = [(own() - 0.5) * 3, (own() - 0.5) * 4];
  const low = turn(), lowBy = 0.16 + 0.2 * own(), toLight = turn(), leanBy = 0.2 + 0.25 * own();
  const way = turn(), swing = way + (own() < 0.5 ? 1 : -1) * (1.1 + own()), swingBy = 0.1 + 0.2 * own();
  // Where the middle of the trunk is at a height: leaning one way more and more, and swung aside in between.
  const stem = (y: number): [number, number] => {
    if (!bend) return [0, 0];
    const s = math.min(1, y / math.max(base, 1e-9)), lean = bend * height * s ** 1.7, aside = bend * height * swingBy * math.sin(math.PI * s);
    return [math.cos(way) * lean + math.cos(swing) * aside, math.sin(way) * lean + math.sin(swing) * aside];
  };
  const [topX, topZ] = stem(base);

  // The points to grow toward, scattered evenly through the shape.
  const targets: Vec3[] = [];
  // How far in from the crown's surface each is: 0 on it, 1 at its heart.
  const deep: number[] = [];
  const inward = (t: number, out: number): number => math.max(0, 1 - math.max(out, (2 * t - 1) ** 2));
  const wide = uneven ? 1 + uneven * 0.6 : 1;
  for (let tries = 0; targets.length < options.points && tries < options.points * 40 * wide * wide; tries++) {
    const t = random(), x = (random() * 2 - 1) * wide, z = (random() * 2 - 1) * wide;
    if (!uneven) {
      if (math.hypot(x, z) <= outline(shape, t)) { targets.push([x * half + topX, base + t * tall, z * half + topZ]); deep.push(inward(t, math.hypot(x, z) / math.max(outline(shape, t), 1e-9))); }
      continue;
    }
    // Round the crown its outline goes out and in by one wave, two and three, each turning as it rises; its
    // underside is higher on one side; and its middle leans as it rises.
    const about = math.atan2(z, x);
    const waves = weight[0] * math.cos(about - phase[0] - twist[0] * t) + weight[1] * math.cos(2 * about - phase[1] - twist[1] * t) + weight[2] * math.cos(3 * about - phase[2]);
    if (t < uneven * lowBy * (1 + math.cos(about - low)) * math.min(1, math.hypot(x, z) * 2.5)) continue;
    const edge = outline(shape, t) * math.max(0.3, 1 + uneven * 0.55 * waves);
    if (math.hypot(x, z) > edge) continue;
    deep.push(inward(t, math.hypot(x, z) / math.max(edge, 1e-9)));
    const lean = uneven * leanBy * t;
    targets.push([(x + math.cos(toLight) * lean) * half + topX, base + t * tall, (z + math.sin(toLight) * lean) * half + topZ]);
  }
  // How much light a leaf would have at a place: less the deeper in it is, and less in pockets, by a noise a quarter
  // of the crown across with a finer one on it. `least` is the light below which the share `open` of the crown is.
  const size = math.max(spread, tall) * 0.26, part = options.seed + 31;
  const light = (p: Vec3, depth: number): number => 0.68 * cloud(p[0] / size, p[1] / size, p[2] / size, part) + 0.32 * cloud(p[0] / size * 2.3 + 9.1, p[1] / size * 2.3, p[2] / size * 2.3, part + 1) - 0.42 * depth;
  let least = -Infinity;
  if (open > 0 && targets.length > 4) {
    const sorted = targets.map((p, index) => light(p, deep[index])).sort((a, b) => a - b);
    least = sorted[math.min(sorted.length - 1, math.floor(sorted.length * open))];
  }
  /** How far in from the crown's surface a place is, the way round it took account of. */
  const depthAt = (p: Vec3): number => {
    const t = (p[1] - base) / math.max(tall, 1e-9);
    if (t <= 0) return 0;
    const lean = uneven * leanBy * t, x = (p[0] - topX) / half - math.cos(toLight) * lean, z = (p[2] - topZ) / half - math.sin(toLight) * lean, about = math.atan2(z, x);
    const waves = weight[0] * math.cos(about - phase[0] - twist[0] * t) + weight[1] * math.cos(2 * about - phase[1] - twist[1] * t) + weight[2] * math.cos(3 * about - phase[2]);
    return inward(math.min(1, t), math.hypot(x, z) / math.max(outline(shape, math.min(1, t)) * (uneven ? math.max(0.3, 1 + uneven * 0.55 * waves) : 1), 1e-9));
  };

  // The twigs so far: where each is, and which it grew from. The trunk comes first, straight up to the crown.
  const at: Vec3[] = [[0, 0, 0]], from: number[] = [-1];
  // A grid of the twigs, so the nearest to a point is found without looking at them all.
  const cell = reach, grid = new Map<string, number[]>();
  const slot = (p: Vec3) => `${math.floor(p[0] / cell)},${math.floor(p[1] / cell)},${math.floor(p[2] / cell)}`;
  const add = (p: Vec3, parent: number) => {
    at.push(p);
    from.push(parent);
    const key = slot(p), held = grid.get(key);
    if (held) held.push(at.length - 1);
    else grid.set(key, [at.length - 1]);
  };
  grid.set(slot(at[0]), [0]);
  // The trunk stops a reach short of the lowest points, so the first boughs leave it at different heights.
  let lowest = height;
  for (const p of targets) lowest = math.min(lowest, p[1]);
  for (let y = step; y < math.max(step * 2, math.min(base, lowest) - reach * 0.4); y += step) add([stem(y)[0], y, stem(y)[1]], at.length - 1);

  let left = targets.length;
  const used = targets.map(() => false);
  for (let round = 0; round < 400 && left && at.length < maxNodes; round++) {
    const pull = new Map<number, Vec3>();
    let pulled = false;
    targets.forEach((p, index) => {
      if (used[index]) return;
      let nearest = -1, distance = Infinity;
      const cx = math.floor(p[0] / cell), cy = math.floor(p[1] / cell), cz = math.floor(p[2] / cell);
      const near: number[] = [];
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
        const held = grid.get(`${cx + i},${cy + j},${cz + k}`);
        if (held) for (const node of held) near.push(node);
      }
      for (const node of near) {
        const d = math.hypot(p[0] - at[node][0], p[1] - at[node][1], p[2] - at[node][2]);
        if (d < distance && d <= reach) { distance = d; nearest = node; }
      }
      if (nearest < 0) return;
      if (distance < clear) {
        used[index] = true;
        left--;
        return;
      }
      const sum = pull.get(nearest) ?? [0, 0, 0];
      sum[0] += (p[0] - at[nearest][0]) / distance;
      sum[1] += (p[1] - at[nearest][1]) / distance;
      sum[2] += (p[2] - at[nearest][2]) / distance;
      pull.set(nearest, sum);
      pulled = true;
    });
    if (!pulled) {
      // Nothing is within reach of any twig. The twig nearest to a point that is left grows a step toward it, and
      // so a bare bough goes out to foliage that stands apart. (Of the points left, some four dozen spread among
      // them are tried: enough to find a near one, and few enough to try against every twig.)
      const waiting: number[] = [];
      used.forEach((done, index) => { if (!done) waiting.push(index); });
      const every = math.max(1, math.ceil(waiting.length / 48));
      let near = Infinity, twig = -1, toward: Vec3 | undefined;
      for (let w = 0; w < waiting.length; w += every) {
        const p = targets[waiting[w]];
        for (let node = 0; node < at.length; node++) {
          const d = math.hypot(p[0] - at[node][0], p[1] - at[node][1], p[2] - at[node][2]);
          if (d < near) { near = d; twig = node; toward = p; }
        }
      }
      if (!toward || !(near > 1e-9) || at.length >= maxNodes) break;
      add([at[twig][0] + (toward[0] - at[twig][0]) / near * step, at[twig][1] + (toward[1] - at[twig][1]) / near * step, at[twig][2] + (toward[2] - at[twig][2]) / near * step], twig);
      continue;
    }
    const before = at.length;
    for (const [node, sum] of pull) {
      sum[1] += lift;
      const size = math.hypot(...sum);
      if (size < 1e-6) continue;
      const next: Vec3 = [at[node][0] + sum[0] / size * step, at[node][1] + sum[1] / size * step, at[node][2] + sum[2] / size * step];
      // Two points pulling the same way round after round would grow the same twig again.
      let twin = false;
      for (const other of grid.get(slot(next)) ?? []) {
        if (from[other] === node && math.hypot(next[0] - at[other][0], next[1] - at[other][1], next[2] - at[other][2]) < step * 0.3) twin = true;
      }
      if (!twin && at.length < maxNodes) add(next, node);
    }
    if (at.length === before) break;
  }

  // What is shed: a twig in too little light that carries nothing in the light. (A twig is always after the one it
  // grew from, so going back through them each has heard from all it carries.) The trunk stays.
  const stays = at.map(() => true);
  if (open > 0) {
    const carries = at.map(() => false);
    for (let i = at.length - 1; i >= 1; i--) {
      stays[i] = carries[i] || at[i][1] <= base || light(at[i], depthAt(at[i])) >= least;
      if (stays[i]) carries[from[i]] = true;
    }
  }
  const children: number[][] = at.map((): number[] => []);
  for (let i = 1; i < at.length; i++) if (stays[i]) children[from[i]].push(i);
  if (smooth > 0) {
    // A bough's turns are eased: each place along it, between its forks, moves toward the middle of its neighbours.
    for (let pass = 0; pass < 4; pass++) {
      const eased = at.map((p, i): Vec3 => {
        if (i === 0 || !stays[i] || children[i].length !== 1) return p;
        const a = at[from[i]], b = at[children[i][0]], by = smooth * 0.5;
        return [p[0] + ((a[0] + b[0]) / 2 - p[0]) * by, p[1] + ((a[1] + b[1]) / 2 - p[1]) * by, p[2] + ((a[2] + b[2]) / 2 - p[2]) * by];
      });
      eased.forEach((p, i) => { at[i] = p; });
    }
  }
  const lines: CrownLine[] = [], marks: CrownMark[] = [];
  const starts: number[] = [0];
  let leaves = 0;
  const golden = 137.5 * math.PI / 180;
  while (starts.length) {
    const start = starts.shift()!;
    for (const first of children[start]) {
      const vertices: Vec3[] = [at[start]];
      let node = first;
      for (;;) {
        vertices.push(at[node]);
        if (children[node].length !== 1) break;
        node = children[node][0];
      }
      lines.push({ primitive: 'curve', vertices });
      if (children[node].length) { starts.push(node); continue; }
      // A twig that forks no further carries leaves: one at its end and one at each step back along it, turning
      // round the twig by the golden angle so that none shades the next.
      for (let k = vertices.length - 1; k >= math.max(1, vertices.length - 6); k--) {
        const a = vertices[k - 1], b = vertices[k];
        const length = math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
        const along: Vec3 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length, (b[2] - a[2]) / length];
        // Two directions square to the twig, to lean the leaf out by.
        const hint: Vec3 = math.abs(along[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        const dotted = hint[0] * along[0] + hint[1] * along[1] + hint[2] * along[2];
        let u: Vec3 = [hint[0] - along[0] * dotted, hint[1] - along[1] * dotted, hint[2] - along[2] * dotted];
        const size = math.hypot(...u);
        u = [u[0] / size, u[1] / size, u[2] / size];
        const v: Vec3 = [along[1] * u[2] - along[2] * u[1], along[2] * u[0] - along[0] * u[2], along[0] * u[1] - along[1] * u[0]];
        const end = k === vertices.length - 1;
        // Leaves in pairs, one each side of the twig, each pair turned on from the last by the golden angle. At the
        // end of the twig they carry on along it; further back they lean out to the side.
        const turn = golden * leaves++, lean = end ? 0.3 : 0.8;
        for (const side of [0, math.PI]) {
          const c = math.cos(turn + side), s = math.sin(turn + side);
          const out: Vec3 = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
          const tangent: Vec3 = [along[0] * (1 - lean) + out[0] * lean, along[1] * (1 - lean) + out[1] * lean, along[2] * (1 - lean) + out[2] * lean];
          const tangentSize = math.hypot(...tangent);
          marks.push({
            position: b, tangent: [tangent[0] / tangentSize, tangent[1] / tangentSize, tangent[2] / tangentSize],
            up: [-out[0] * (1 - lean) + along[0] * lean, -out[1] * (1 - lean) + along[1] * lean, -out[2] * (1 - lean) + along[2] * lean],
            symbol: leaf, value: 1, radius: 1, along, back: length,
          });
        }
      }
    }
  }
  return { lines, marks };
}
