import { freeze } from '@constructive-3d/core';

import { type LeafImage } from './leaf-image.js';

// Held here because an image is drawn a pixel at a time, and looking `Math` up as a global each time is slow where
// globals are wrapped, as they are under a test runner.
const math = Math;

/**
 * Bark drawn into a small image that repeats in both directions: across the image is once round the stem, up the
 * image is along it. It is a shade to multiply the stem's own colour by: white on the ridges, `furrow` in the cracks.
 *
 * Bark is seen at three sizes at once, and a stem with only one of them is not bark. The stem's own shape is the
 * largest, and is the mesh's. The image holds the other two. In the middle are the plates: ridges that run along
 * the stem, each a cell with a crack round it, no two of a height or a colour, the long ones broken across into
 * blocks, the cracks wide in one place and tight in the next. The smallest is what a hand feels: fine cracks in
 * each plate, grain along it, and pits. With the shade goes a second image of how the bark stands, as slopes, so
 * that the light falls on it as on something cracked and not on something painted.
 */
export type BarkPattern = 'furrowed' | 'plates' | 'bands' | 'smooth';
export const barkPatterns: readonly BarkPattern[] = ['furrowed', 'plates', 'bands', 'smooth'];

export interface BarkLook {
  readonly pattern: BarkPattern;
  /** How many ridges, plates or marks there are round the stem. */
  readonly ridges: number;
  /** 0 to 1: how dark and wide the cracks are. */
  readonly depth: number;
  /** The shade in the cracks, each of red, green and blue from 0 to 1. */
  readonly furrow: readonly [number, number, number];
  readonly seed: number;
  /** Pixels across; the image is twice as tall. */
  readonly resolution: number;
}

/** A fixed number from 0 to 1 for whole numbers. */
function hash(x: number, y: number, seed: number): number {
  let bits = math.imul(x | 0, 0x27d4eb2d) ^ math.imul(y | 0, 0x165667b1) ^ math.imul(seed | 0, 0x9e3779b1);
  bits = math.imul(bits ^ (bits >>> 15), 0x85ebca6b);
  bits = math.imul(bits ^ (bits >>> 13), 0xc2b2ae35);
  return ((bits ^ (bits >>> 16)) >>> 0) / 0x100000000;
}

const wrap = (n: number, period: number) => ((n % period) + period) % period;
const smooth = (t: number) => t * t * (3 - 2 * t);
const step = (low: number, high: number, value: number) => smooth(math.max(0, math.min(1, (value - low) / (high - low))));

/** Smooth noise from 0 to 1 that repeats every `px` by `py`. */
function noise(x: number, y: number, px: number, py: number, seed: number): number {
  const x0 = math.floor(x), y0 = math.floor(y), fx = smooth(x - x0), fy = smooth(y - y0);
  const at = (i: number, j: number) => hash(wrap(x0 + i, px), wrap(y0 + j, py), seed);
  return (at(0, 0) * (1 - fx) + at(1, 0) * fx) * (1 - fy) + (at(0, 1) * (1 - fx) + at(1, 1) * fx) * fy;
}

/** Noise summed over `octaves` scales, each twice as fine and half as strong, repeating every `px` by `py`. */
function fractal(x: number, y: number, px: number, py: number, seed: number, octaves: number): number {
  let sum = 0, weight = 0;
  for (let o = 0, scale = 1; o < octaves; o++, scale *= 2) {
    sum += noise(x * scale, y * scale, px * scale, py * scale, seed + o) / scale;
    weight += 1 / scale;
  }
  return sum / weight;
}

/**
 * Cells, one scattered point in each square of a `px` by `py` grid that repeats: the distance to the nearest point
 * and to the next nearest. Their difference is 0 on the lines where two cells meet, which is where bark cracks.
 */
function cells(x: number, y: number, px: number, py: number, seed: number): [number, number, number, number] {
  const cx = math.floor(x), cy = math.floor(y);
  let nearest = Infinity, next = Infinity, which = 0, ax = 0, ay = 0, bx = 0, by = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const gx = cx + i, gy = cy + j, wx = wrap(gx, px), wy = wrap(gy, py);
    const sx = gx + 0.15 + 0.7 * hash(wx, wy, seed), sy = gy + 0.15 + 0.7 * hash(wx, wy, seed + 1);
    const d = math.hypot(sx - x, sy - y);
    if (d < nearest) { next = nearest; bx = ax; by = ay; nearest = d; ax = sx; ay = sy; which = hash(wx, wy, seed + 2); }
    else if (d < next) { next = d; bx = sx; by = sy; }
  }
  // The third is a number of the cell's own, from 0 to 1. The fourth says which way the nearest line between two
  // cells runs: 1 where the two lie side by side and the line runs up the image, 0 where one is above the other.
  return [nearest, next, which, math.abs(bx - ax) / math.max(1e-9, math.hypot(bx - ax, by - ay))];
}

/** Bark as a renderer takes it: the shade, and how the bark stands, as slopes. */
export interface BarkSurface { readonly image: LeafImage; readonly normalImage: LeafImage }
const images = new Map<string, BarkSurface>();

/** The shade alone. */
export function barkImage(look: BarkLook): LeafImage {
  return barkSurface(look).image;
}

export function barkSurface(look: BarkLook): BarkSurface {
  const key = JSON.stringify(look);
  const cached = images.get(key);
  if (cached) return cached;
  const width = look.resolution, height = width * 2;
  const stands = new Float32Array(width * height);
  const around = math.max(1, math.round(look.ridges));
  const { depth, seed } = look;
  const pixels = new Array<number>(width * height * 4);
  // How many cells the image holds along the stem. Furrowed bark has long cells; plates are nearer square.
  const stretch = look.pattern === 'furrowed' ? 6 : 1.6;
  const along = math.max(1, math.round(around * 2 / stretch));
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const u = column / width, v = row / height;
      let ridge: number, level = -1, tone = 1, crest = 1;
      if (look.pattern === 'furrowed') {
        // Furrowed bark is not cells. A cell is closed, and a trunk of closed cells with a dark line round each is
        // the skin of a lizard. Bark splits as the stem swells, along the stem, and what is left between the
        // splits is long ridges that run into one another and part again: a braid. The line where a slow noise,
        // drawn out along the stem, crosses its own middle is such a braid, and that is the furrow.
        // (Two crossings to a ridge, so the noise is twice as fine as the ridges are many.)
        // And long: a ridge runs a dozen widths and more before it ends.
        const fine = around * 2, rows = math.max(1, math.round(along / 2)), lie = v * rows, half = math.max(1, math.round(around * 0.5));
        // The ridges wander sideways as they go, by about their own width.
        const x = u * fine + 1.3 * (fractal(u * around * 0.5, v * along, half, along, seed + 20, 2) - 0.5) * 2;
        const first = fractal(x, lie, fine, rows, seed, 2);
        // How far a place is from the furrow's line, in ridge widths or so: how far the noise is from its middle,
        // over how fast it is changing there. (Without the second, a furrow pools wherever the noise lies flat.)
        const tilt = math.hypot((fractal(x + 0.02, lie, fine, rows, seed, 2) - first) / 0.02, (fractal(x, lie + 0.02, fine, rows, seed, 2) - first) / 0.02 * rows / (2 * fine));
        const open = math.min(1, math.abs(first - 0.5) / math.max(0.12, tilt));
        // A furrow is wide in one stretch and tight in the next, and its edge is torn.
        const torn = (fractal(u * around * 5, v * along * 12, around * 5, along * 12, seed + 65, 2) - 0.5) * 0.06;
        // And it is not one line from root to crown: in stretches the two ridges either side have grown together
        // and it is shut, or all but, and a way on it opens again. Where it is tight it is not deep either.
        const shut = step(0.36, 0.56, fractal(u * around * 0.5 + 7.7, v * along * 2.5, half, math.max(1, math.round(along * 2.5)), seed + 61, 2));
        const gape = math.min(0.5, math.max(0.012, ((0.1 + 0.4 * depth) * (0.45 + 1.1 * fractal(u * around * 0.5, v * along, half, along, seed + 60, 2)) + torn) * (0.08 + 0.92 * shut)));
        const deep = step(0.02, 0.14, gape);
        // The second order: fissures half the width, in the tops of the ridges, more in one part than another.
        const second = math.abs(fractal(x * 2 + 0.37, lie * 4, fine * 2, rows * 4, seed + 5, 2) - 0.5) * 2;
        const fissured = (1 - step(0.02, 0.11, second)) * (0.3 + 0.7 * step(0.38, 0.62, fractal(u * around, v * along * 2, around, along * 2, seed + 70, 2)));
        // The third: fractures a few millimetres wide, and the short breaks that cut a ridge across into blocks.
        const third = math.abs(noise(x * 4 + 1.9, lie * 16, fine * 4, rows * 16, seed + 6) - 0.5) * 2, fractured = 1 - step(0, 0.16, third);
        const [short, shorter, , upright] = cells(x * 0.5 + 3.3, lie * 12, around, rows * 12, seed + 9);
        const broken = (1 - step(0, 0.07, shorter - short)) * (1 - upright * upright) * step(0.36, 0.58, fractal(u * around, v * along * 1.5, around, math.max(1, math.round(along * 1.5)), seed + 71, 2));
        // How far up its ridge a place is: 0 at the furrow's lip, 1 along the top.
        // A ridge is round across and not a flat strip with a line either side: it goes on rising most of the way
        // to its middle.
        crest = step(gape, gape + 0.7, open);
        // The furrow has a floor, dark, and the ridge stands from it by a steep side; a tight one is a seam, not a pit.
        ridge = (1 - (1 - step(0, gape, open)) * (0.25 + 0.75 * deep)) * (1 - 0.6 * depth * fissured * crest) * (1 - 0.6 * depth * broken) * (1 - 0.25 * depth * fractured);
        level = (1 - (1 - step(gape * 0.15, gape * 1.5, open)) * (0.3 + 0.7 * deep)) * (0.55 + 0.45 * crest) * (1 - 0.42 * fissured * crest) * (1 - 0.4 * broken) * (1 - 0.12 * fractured);
        // The ridges either side of a furrow are of different ages, and weather pale along their tops; their sides,
        // which the sky sees less of, are darker.
        tone = (0.86 + (first > 0.5 ? 0.05 : 0) + 0.16 * fractal(u * around * 0.5 + 9.2, v * along * 0.5 + 4.4, half, math.max(1, math.round(along * 0.5)), seed + 72, 2)) * (0.78 + 0.26 * crest);
      } else if (look.pattern === 'plates') {
        // The cracks wander: the place looked up is pushed about by noise before the cells are found.
        const wander = 0.25;
        const x = u * around + wander * (fractal(u * around, v * along * 2, around, along * 2, seed + 20, 3) - 0.5) * 2;
        const y = v * along + wander * 0.5 * (fractal(u * around, v * along * 2, around, along * 2, seed + 30, 3) - 0.5) * 2;
        const [nearest, next, own] = cells(x, y, around, along, seed);
        // A crack is wide in one stretch and tight in the next. And bark splits as the stem grows wider, so its open
        // cracks are the ones that run along the stem: where one ridge ends and the next begins above it they are
        // only tight against each other. Its edge is broken, as a thing that has torn.
        const torn = (fractal(u * around * 5, v * along * 12, around * 5, along * 12, seed + 65, 2) - 0.5) * 0.09;
        const gape = (0.1 + 0.3 * depth) * (0.55 + 0.9 * fractal(u * around * 0.5, v * along, math.max(1, math.round(around * 0.5)), along, seed + 60, 2))
          + torn;
        // Long ridges break across into blocks: cells again, three to each ridge's length, where a slow noise says.
        // Fine cracks inside the big ridges, at three times the scale and a third of the strength.
        const [fine, finer] = cells(x * 3, y * 3, around * 3, along * 3, seed + 5);
        const cracked = 1 - step(0, 0.25, finer - fine);
        ridge = step(0, math.max(0.02, gape), next - nearest) * (1 - 0.3 * depth * cracked);
        // How it stands: a plate rises from its crack with a rounded shoulder to a top of its own height, and is cut
        // by what breaks it. And a plate has a tone of its own, some weathered pale and some dark.
        level = step(0, math.max(0.02, gape) * 2.4, next - nearest) * (0.7 + 0.3 * own) * (1 - 0.16 * cracked);
        tone = 0.86 + 0.26 * own;
      } else if (look.pattern === 'bands') {
        // Rings round the stem, as on a palm or bamboo: `ridges` of them in the image's height, each a little uneven.
        const y = v * around + 0.08 * (noise(u * 6, v * around, 6, around, seed) - 0.5);
        const from = y - math.floor(y);
        ridge = step(0, 0.08 + 0.12 * depth, math.min(from, 1 - from));
      } else {
        // Smooth bark with short marks across it (lenticels), as on a birch or cherry.
        const columns = around, rows = around * 3;
        const cx = math.floor(u * columns), cy = math.floor(v * rows);
        let mark = 0;
        for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const wx = wrap(cx + i, columns), wy = wrap(cy + j, rows);
          if (hash(wx, wy, seed + 3) > 0.45) continue;
          const dx = (u * columns - (cx + i + hash(wx, wy, seed))) / (0.25 + 0.35 * hash(wx, wy, seed + 2));
          const dy = (v * rows - (cy + j + hash(wx, wy, seed + 1))) / 0.07;
          mark = math.max(mark, 1 - step(0.6, 1, math.hypot(dx, dy)));
        }
        ridge = 1 - mark;
      }
      // Grain: fine streaks along the stem, and a slow mottling.
      const grain = 0.86 + 0.14 * fractal(u * around * 6, v * along * 3, around * 6, along * 3, seed + 40, 2);
      const mottle = 0.9 + 0.1 * fractal(u * 3, v * 4, 3, 4, seed + 50, 2);
      const dark = (1 - ridge) * math.min(1, 0.5 + depth);
      const at = (row * width + column) * 4;
      // Pits and specks, a pixel across: what makes bark dull.
      const pit = hash(column, row, seed + 80);
      // The top of a ridge is not smooth: it is split along its length into strips, a few to a ridge, some standing
      // higher than their neighbours, and it flakes.
      const strips = fractal(u * around * 9, v * along * 1.5, around * 9, math.max(1, math.round(along * 1.5)), seed + 85, 2);
      const split = 1 - step(0, 0.1, math.abs(strips - 0.5));
      const flake = fractal(u * around * 3, v * along * 7, around * 3, along * 7, seed + 88, 3);
      // (Furrowed bark is cut by its own finer orders, and its strips are faint.)
      const top = look.pattern === 'furrowed' ? 1 - 0.1 * split - 0.26 * (1 - flake) : look.pattern === 'plates' ? 1 - 0.3 * split - 0.28 * (1 - flake) : 1;
      stands[row * width + column] = (level < 0 ? ridge : level) * (0.94 + 0.06 * grain) * top - (pit > 0.93 ? 0.05 : 0);
      // Where the wet lingers something grows on it: grey-green, in patches a hand across and larger.
      const grown = step(0.56, 0.72, fractal(u * 2 + 5.5, v * 3, 2, 3, seed + 90, 3)) * ridge;
      const tint = [1 - 0.1 * grown, 1 + 0.03 * grown, 1 - 0.16 * grown];
      for (let c = 0; c < 3; c++) {
        const shade = (1 + (look.furrow[c] - 1) * dark) * grain * mottle * tone * tint[c] * (pit > 0.93 ? 0.88 : 1) * (0.72 + 0.28 * top) * (0.9 + 0.2 * (top < 1 ? flake : 0.5));
        // Stored as sRGB, as images are.
        pixels[at + c] = math.round(255 * math.max(0, math.min(1, shade)) ** (1 / 2.2));
      }
      pixels[at + 3] = 255;
    }
  }
  // The slope at each pixel, from its neighbours either side, taking the image to repeat. A ridge is some dozen
  // pixels across and stands as far out as a quarter of that where the bark is deepest.
  const slopes = new Array<number>(width * height * 4), relief = (1 + 5 * depth) * width / 128;
  const stood = (column: number, row: number): number => stands[wrap(row, height) * width + wrap(column, width)];
  for (let row = 0; row < height; row++) for (let column = 0; column < width; column++) {
    const dx = (stood(column + 1, row) - stood(column - 1, row)) / 2 * relief, dy = (stood(column, row + 1) - stood(column, row - 1)) / 2 * relief;
    const length = math.hypot(dx, dy, 1), at = (row * width + column) * 4;
    slopes[at] = math.round(255 * (0.5 - dx / length / 2)); slopes[at + 1] = math.round(255 * (0.5 - dy / length / 2)); slopes[at + 2] = math.round(255 * (0.5 + 1 / length / 2)); slopes[at + 3] = 255;
  }
  const surface: BarkSurface = { image: freeze({ width, height, pixels, repeat: true }) as LeafImage, normalImage: freeze({ width, height, pixels: slopes, repeat: true }) as LeafImage };
  if (images.size >= 24) images.delete(images.keys().next().value!);
  images.set(key, surface);
  return surface;
}
