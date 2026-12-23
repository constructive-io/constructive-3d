/**
 * The ground of a street, drawn by the material: asphalt, concrete and the paint on a road.
 *
 * A mesh says which of them a face is (`finishes`: 12 asphalt, 13 concrete, 14 road paint), what each is made of as
 * numbers (`pavement`: the settings of the asphalt, the concrete and the paint, by name), and of each corner where
 * it is on its road or its slab, how old that is and a seed of its own (`lays`). From those and the place on the
 * ground everything here is worked out. Nothing is an image, and every number that decides how it looks is one of
 * the settings.
 *
 * Asphalt is crushed stone packed in tar. It is drawn as a surface with a height at every place, and the colour,
 * the roughness and the lean of the surface all come from that one height, so they agree: a stone that stands
 * proud is the one the tyres have worn bare, and it is the one that catches the light. The height is the sum of
 * what happens at each size, and each size has its own cause, its own noise and its own seed:
 *
 * - 3 to 20 m: loads of asphalt, passes of the paver and the seams between them, and what has been cut out and
 *   mended since (rectangles, trenches), each younger than the road round it.
 * - 0.5 to 3 m: wheel paths polished by tyres, oil where cars stand, weathering, dust toward the gutter.
 * - 2 to 15 cm: how tightly the roller packed it: places rich in tar and places where the stone stands bare.
 * - 4 to 12 mm: the stones, one to each cell of a scatter of points (cellular noise), packed side by side with
 *   only a thread of tar between: each has its own rock, its own height and its own tilt.
 * - 1 to 4 mm: the fine stone that fills between them.
 * - under 1 mm: sand and dust, which is drawn only as how rough the surface is.
 *
 * A size is not drawn once it is smaller than a pixel. Its colour goes to its average and its relief becomes
 * roughness (a surface whose slopes can no longer be told apart scatters light as a rougher surface does), so the
 * road is the same material down the whole block and does not turn to plastic where its stones run out.
 *
 * The numbers every noise here starts from are whole numbers mixed as whole numbers (a permuted congruential
 * generator), not the sine of a large number: far from the middle of a scene a sine has only a few digits left
 * after the point, and its noise falls into stripes that run across the road.
 */

/** The numbers a mesh's `finishes` carries for the ground of a street. */
export const STREET_FINISHES = { asphalt: 12, concrete: 13, paint: 14 } as const;

/** How narrow the return of light from the beads in road paint is (a power of the cosine). */
export const BEAD_NARROW = 48;

/**
 * The settings of each material, in the order the material is handed them, each with what it is unless a mesh
 * says. They are the first kind of each in the kit's `pavement.ts`, which is where they are described.
 */
export const PAVEMENT_NUMBERS = {
  asphalt: {
    age: 9, stone: 0.008, stones: 0.7, fines: 0.7, relief: 1, binder: 0.82, oxidation: 0.6, warmth: 0.1, contrast: 1, mottle: 0.45, patchy: 0.4, lifts: 0.35, cracks: 0.3, sealed: 0.5,
    crack: 0.004, stains: 0.35, polish: 0.4, ravel: 0.25, seams: 0.3, repairs: 0.12, trenches: 0.1, gloss: 0.35, dust: 0.3, lane: 3.2, parked: 2.3, seed: 1,
  },
  concrete: {
    age: 25, warmth: 0.15, vary: 0.5, cure: 0.45, broom: 0.5, pores: 0.4, grains: 0.45, stains: 0.4, rust: 0.15, grime: 0.5, chips: 0.35, joints: 0.55, scuffs: 0.5, cracks: 0.3,
    relief: 1, gloss: 0.12, renewed: 0.12, margin: 0.05, stone: 0.008, seed: 1,
  },
  paint: { age: 5, fade: 0.6, wear: 0.6, crossed: 0.5, chips: 0.5, thick: 0.45, uneven: 0.5, beads: 0.5, ghost: 0.25, dirt: 0.4, seed: 1 },
} as const;
/** The colours of each material (linear), by name. */
export const PAVEMENT_COLORS = {
  asphalt: { stoneColor: [0.266, 0.254, 0.231], stoneColor2: [0.098, 0.094, 0.09], tarColor: [0.0319, 0.0284, 0.0273] },
  concrete: { sandColor: [0.262, 0.238, 0.195] },
  paint: {},
} as const;

export type PavementRecord = Readonly<Record<string, number | readonly number[]>>;
export interface PavementGiven { readonly asphalt?: PavementRecord; readonly concrete?: PavementRecord; readonly paint?: PavementRecord }

/** What a material is handed for a mesh's `pavement`: each material's numbers in order, and its colours. What a mesh does not say is as the first kind has it. */
export function pavementUniforms(given: PavementGiven = {}): Record<string, { value: unknown }> {
  const row = (material: keyof typeof PAVEMENT_NUMBERS): number[] => Object.entries(PAVEMENT_NUMBERS[material]).map(([name, usual]) => {
    const value = given[material]?.[name];
    return typeof value === 'number' && Number.isFinite(value) ? value : usual;
  });
  const tone = (material: 'asphalt' | 'concrete', name: string): number[] => {
    const value = given[material]?.[name], usual = (PAVEMENT_COLORS[material] as Record<string, readonly number[]>)[name];
    return Array.isArray(value) && value.length === 3 && value.every(n => typeof n === 'number' && Number.isFinite(n)) ? [...value] as number[] : [...usual];
  };
  return {
    c3dPaveA: { value: row('asphalt') }, c3dPaveC: { value: row('concrete') }, c3dPaveP: { value: row('paint') },
    c3dPaveStone: { value: tone('asphalt', 'stoneColor') }, c3dPaveStone2: { value: tone('asphalt', 'stoneColor2') }, c3dPaveTar: { value: tone('asphalt', 'tarColor') },
    c3dPaveSand: { value: tone('concrete', 'sandColor') },
  };
}

/** One name of a material's numbers as the shader reads it: `A_stone` is `c3dPaveA[1]`. */
const names = (letter: string, numbers: Readonly<Record<string, number>>): string =>
  Object.keys(numbers).map((name, index) => `#define ${letter}_${name} c3dPave${letter}[${index}]`).join('\n');
const count = (numbers: Readonly<Record<string, number>>): number => Object.keys(numbers).length;

/** In the vertex shader: what each corner says of where it lies. */
const vertex = {
  declarations: /* glsl */`
attribute vec4 c3dLay;
attribute vec2 c3dLay2;
varying vec4 c3dPaveLay;
varying vec2 c3dPaveOn;`,
  project: /* glsl */`
        c3dPaveLay = c3dLay;
        c3dPaveOn = c3dLay2;`,
};

const declarations = /* glsl */`
uniform float c3dPaveA[${count(PAVEMENT_NUMBERS.asphalt)}];
uniform float c3dPaveC[${count(PAVEMENT_NUMBERS.concrete)}];
uniform float c3dPaveP[${count(PAVEMENT_NUMBERS.paint)}];
uniform vec3 c3dPaveStone, c3dPaveStone2, c3dPaveTar, c3dPaveSand;
varying vec4 c3dPaveLay;
varying vec2 c3dPaveOn;
${names('A', PAVEMENT_NUMBERS.asphalt)}
${names('C', PAVEMENT_NUMBERS.concrete)}
${names('P', PAVEMENT_NUMBERS.paint)}
// What of the ground of a street this is: asphalt, concrete, paint on a road. And what the street's material found:
// how rough it is here, how the surface leans (in the world, x and z), how much light its beads send back.
float c3dPaveIsTar = 0.0, c3dPaveIsConcrete = 0.0, c3dPaveIsLine = 0.0;
float c3dPaveRough = 0.9, c3dPaveBeads = 0.0, c3dPaveLamp = 0.0;
vec2 c3dPaveLean = vec2(0.0);
vec3 c3dPaveGlow = vec3(0.0);
// How the place on the ground changes from one pixel to the next: across the picture and down it.
vec4 c3dPaveAcross = vec4(0.0);
uint c3dPaveMix(uint v) {
  v = v * 747796405u + 2891336453u;
  uint w = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u;
  return (w >> 22u) ^ w;
}
uint c3dPaveSeed(vec2 p, float k) { ivec2 q = ivec2(floor(p)); return c3dPaveMix(uint(q.x) + c3dPaveMix(uint(q.y) + c3dPaveMix(uint(k)))); }
float c3dPaveHash(vec2 p, float k) { return float(c3dPaveSeed(p, k)) * (1.0 / 4294967295.0); }
vec2 c3dPaveHash2(vec2 p, float k) { uint h = c3dPaveSeed(p, k); return vec2(float(h & 65535u), float(h >> 16u)) * (1.0 / 65535.0); }
float c3dPaveNoise(vec2 p, float k) {
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(c3dPaveHash(i, k), c3dPaveHash(i + vec2(1.0, 0.0), k), u.x), mix(c3dPaveHash(i + vec2(0.0, 1.0), k), c3dPaveHash(i + vec2(1.0, 1.0), k), u.x), u.y);
}
/** Noise of three sizes, each half the last and turned from it, so that no rows or squares show. About 0 to 1. */
float c3dPaveCloud(vec2 p, float k) {
  const mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
  float sum = c3dPaveNoise(p, k) * 0.57;
  p = turn * p * 2.03 + 17.3; sum += c3dPaveNoise(p, k + 1.0) * 0.29;
  p = turn * p * 2.01 + 5.1; sum += c3dPaveNoise(p, k + 2.0) * 0.14;
  return sum;
}
/**
 * A scatter of points, one to a square, each somewhere in its own: how far the nearest is and the next nearest,
 * which way the nearest lies, and two numbers of its own from 0 to 1.
 */
vec2 c3dPaveScatter(vec2 p, float k, out vec2 toward, out vec2 own) {
  vec2 cell = floor(p), within = p - cell;
  float first = 8.0, second = 8.0;
  toward = vec2(0.0); own = vec2(0.0);
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 other = vec2(float(i), float(j)), spot = c3dPaveHash2(cell + other, k), at = other + 0.04 + 0.92 * spot - within;
    float d = dot(at, at);
    if (d < first) { second = first; first = d; toward = at; own = fract(spot * vec2(37.0, 91.0) + spot.yx * vec2(17.0, 53.0)); } else if (d < second) second = d;
  }
  return sqrt(vec2(first, second));
}
/** How much of a thing whose parts are \`size\` across is still to be drawn, where a pixel covers \`pixel\` of ground. */
float c3dPaveSeen(float size, float pixel) { return 1.0 - smoothstep(size * 0.14, size * 0.5, pixel); }
/**
 * Grain at every size from a stride down to a fingertip, each size as strong as the last (so there is always some
 * of it near the size of a pixel, and a road has a texture at any distance), each left out as it becomes too small
 * to draw. About -0.5 to 0.5.
 */
float c3dPaveGrain(vec2 p, float pixel, float k) {
  const mat2 turn = mat2(0.7374, 0.6755, -0.6755, 0.7374);
  float sum = 0.0, period = 0.5;
  p *= 2.0;
  for (int i = 0; i < 9; i++) {
    // (A size is drawn only while one of its squares is some pixels across: nearer a pixel than that, noise on a
    // lattice shows the lattice, as rows of dots.)
    sum += (c3dPaveNoise(p, k + float(i)) - 0.5) * (1.0 - smoothstep(period * 0.09, period * 0.3, pixel)) * min(1.0, 0.2 + 0.2 * float(i));
    p = turn * p * 2.0 + 3.7; period *= 0.5;
  }
  return sum * 0.5;
}
/**
 * Speckle at any distance: squares of ground each with a number of its own, the squares a few pixels wide however
 * far off they are (twice as wide at each step back, the two nearest steps blended), and differing less the more
 * ground each holds. \`size\` is how wide the smallest is. About -0.5 to 0.5 at its nearest.
 */
float c3dPaveSpeck(vec2 p, float pixel, float size, float k) {
  float lod = max(0.0, log2(max(pixel * 3.6 / size, 1e-6))), level = floor(lod), part = smoothstep(0.4, 1.0, lod - level), sum = 0.0;
  for (int n = 0; n < 2; n++) {
    float l = level + float(n), scale = exp2(l);
    vec2 toward, own;
    c3dPaveScatter(p / (size * scale) + l * 5.1, k + l * 13.0, toward, own);
    sum += (n == 0 ? 1.0 - part : part) * (own.x - 0.5) / scale;
  }
  return sum;
}
/** Which way across the ground a number grows, and how fast, from how it changes from pixel to pixel. */
vec2 c3dPaveSlope(float dx, float dy) {
  vec2 px = c3dPaveAcross.xy, py = c3dPaveAcross.zw;
  float det = px.x * py.y - py.x * px.y;
  return abs(det) > 1e-14 ? vec2(dx * py.y - dy * px.y, dy * px.x - dx * py.x) / det : vec2(0.0);
}
/** How far inside a rectangle a place is (less than nothing: outside it). */
float c3dPaveBox(vec2 p, vec2 middle, vec2 half_) { vec2 d = half_ - abs(p - middle); return min(d.x, d.y); }
/**
 * What stones too small to tell apart still do to a picture. A pixel that holds a few stones is not the colour of
 * the average road: it is the colour of those few, and its neighbour of a different few. Averaged over a patch P
 * across, stones of one size differ from patch to patch in proportion to 1 / P. So: noise fixed to the ground at
 * every size from twice a stone up, each as strong as 1 / its size, each left out once it is too small to draw.
 * \`p\` and \`foot\` (a pixel) are in stones. About -1 to 1 where a pixel is two stones, less beyond.
 */
float c3dPaveUnseen(vec2 p, float foot, float k) {
  const mat2 turn = mat2(0.7374, 0.6755, -0.6755, 0.7374);
  float sum = 0.0, period = 1.0;
  for (int i = 0; i < 10; i++) {
    // (Patches scattered, not on a lattice: a lattice near the size of a pixel shows as rows of dots.)
    float shown = 1.0 - smoothstep(period * 0.3, period * 0.7, foot);
    if (shown > 0.0) {
      vec2 toward, own;
      c3dPaveScatter(p, k + float(i), toward, own);
      sum += (own.x - 0.5) * (2.6 / period) * shown;
    }
    p = turn * p * 0.5 + 3.7; period *= 2.0;
  }
  return sum;
}
/**
 * One spread of crushed stone: lumps scattered on the ground, each of its own size, with five faces set unevenly
 * round it, flat on top and tilted its own way. They are not cells: a lump overlaps its neighbours or stands clear
 * of them. Gives how high the highest lump stands here (0: none), and a number that lump alone has.
 */
vec2 c3dPaveLumps(vec2 p, float k) {
  vec2 cell = floor(p), within = p - cell;
  float best = 0.0, id = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 o = vec2(float(i), float(j)), h = c3dPaveHash2(cell + o, k), g = c3dPaveHash2(cell + o, k + 0.5 + 211.0);
    vec2 d = within - o - h;
    float r = 0.34 + 0.3 * g.x, t = 0.0, turn = g.y * 6.2832;
    for (int n = 0; n < 5; n++) {
      float a = turn + (float(n) + 0.7 * fract(g.x * 21.3 * float(n + 2))) * 1.2566;
      t = max(t, dot(d, vec2(cos(a), sin(a))) / (r * (0.7 + 0.3 * fract(g.y * 11.7 * float(n + 3)))));
    }
    t = mix(length(d) / r, t, 0.75);
    float tall = 0.5 + 0.5 * fract(g.x * 11.3 + g.y * 3.7);
    float lump = (tall + dot(d, g - 0.5) * 1.5 - 0.25 * t * t) * (1.0 - smoothstep(0.45, 1.0, t));
    if (lump > best) { best = lump; id = fract(g.x * 5.3 + g.y * 9.1); }
  }
  return vec2(best, id);
}
/**
 * How high a road stands at a place: stone of three sizes (the small filling between the large) sunk in binder
 * that lies at \`level\` and is itself uneven, nothing higher than \`cap\` (tyres have worn it down to that).
 * \`seen\` is how far each size can be told at this distance. Gives the height (about 0 to 1), how far out of the
 * binder the place stands (0 in it, 1 on a stone), and the number of the stone it is on.
 */
vec3 c3dPaveHigh(vec2 q, float k, float level, float cap, vec3 seen) {
  vec2 a = c3dPaveLumps(q, k + 5.0), b = c3dPaveLumps(q * 2.17 + 31.7, k + 6.0), c = c3dPaveLumps(q * 4.9 + 77.1, k + 7.0);
  a.x *= seen.x; b.x *= 0.75 * seen.y; c.x *= 0.55 * seen.z;
  float stone = max(a.x, max(b.x, c.x)), id = a.x >= stone ? a.y : b.x >= stone ? b.y : c.y;
  float binder = min(level, 1.0) + (c3dPaveNoise(q * 0.8, k + 8.0) - 0.5) * 0.24 * seen.x + (c3dPaveNoise(q * 2.9, k + 9.0) - 0.5) * 0.16 * seen.y + (c3dPaveNoise(q * 7.3, k + 10.0) - 0.5) * 0.14 * seen.z + (c3dPaveNoise(q * 17.0, k + 12.0) - 0.5) * 0.08 * seen.z * seen.z;
  float out_ = level > 1.5 ? 0.0 : smoothstep(0.0, 0.06, stone - binder);
  float high = min(mix(binder, max(stone, binder), step(level, 1.5)), cap) + (c3dPaveNoise(q * 11.0, k + 11.0) - 0.5) * 0.1 * seen.z;
  return vec3(high, out_, id);
}
/**
 * Asphalt at a place on the ground. \`lay\` is where the place is on its road (how far along, how far left of the
 * middle), how many years it has lain and its seed; \`on\` how far it is from the curb, and whether it knows any of
 * that. It gives the colour, and leaves how rough the road is there in c3dPaveRough and how its surface leans in
 * c3dPaveLean. \`top\` is how high the place stands among the stones, 0 in the tar between them to 1 on the proudest.
 */
vec3 c3dPaveAsphalt(vec2 at, vec4 lay, vec2 on, float pixel, out float top) {
  const mat2 askew = mat2(0.8829, 0.4695, -0.4695, 0.8829);
  float sd = mod(A_seed * 13.0 + floor(lay.w + 0.5) * 7.0, 60000.0);
  float age = lay.z > 0.0 ? lay.z : A_age;
  bool road = on.y > 0.5;
  float along = lay.x, off = lay.y, curb = road ? on.x : 9.0;
  // 3 to 20 m. What has been cut out and mended since it was laid: each mend is younger, and another load of asphalt.
  float mend = -1.0;
  if (road) {
    // Rectangles, where something under the road was dug down to.
    vec2 cell = vec2(floor(along / 11.0), 0.0), h = c3dPaveHash2(cell, sd + 101.0), g = c3dPaveHash2(cell, sd + 102.0);
    if (h.x < A_repairs * 0.6) mend = max(mend, c3dPaveBox(vec2(along, off), vec2((cell.x + 0.3 + 0.4 * h.y) * 11.0, (g.x - 0.5) * 5.0), vec2(0.8 + 1.8 * g.y, 0.5 + 0.9 * fract(h.y * 7.0))));
    // A trench across the road, from a main to a house.
    cell = vec2(floor(along / 23.0), 1.0); h = c3dPaveHash2(cell, sd + 103.0); g = c3dPaveHash2(cell, sd + 104.0);
    if (h.x < A_trenches * 0.55) { float side = g.x < 0.5 ? -1.0 : 1.0; mend = max(mend, min(0.28 + 0.14 * g.y - abs(along - (cell.x + 0.2 + 0.6 * h.y) * 23.0), (off - (h.y - 0.5) * 2.0) * side)); }
    // And one along it, over a pipe.
    cell = vec2(floor(along / 37.0), 2.0); h = c3dPaveHash2(cell, sd + 105.0); g = c3dPaveHash2(cell, sd + 106.0);
    if (h.x < A_trenches * 0.4) mend = max(mend, c3dPaveBox(vec2(along, off), vec2((cell.x + 0.5) * 37.0, (g.x < 0.5 ? -1.0 : 1.0) * (1.0 + 1.5 * g.y)), vec2(6.0 + 10.0 * h.y, 0.3 + 0.12 * g.y)));
    // (The saw does not cut quite straight, and the edge of a mend crumbles.)
    mend += (c3dPaveCloud(at * 7.0, sd + 107.0) - 0.5) * 0.02;
  }
  float mended = smoothstep(-0.004 - pixel * 0.5, 0.004 + pixel * 0.5, mend);
  if (mended > 0.5) { age *= 0.15 + 0.5 * c3dPaveHash(vec2(floor(along / 11.0), 3.0), sd + 108.0); sd += 31.0; }
  // The paver lays it in passes a lane wide, and one pass is not quite the next.
  float pass = road ? floor(off / 3.6 + 0.5) : 0.0, seam = road ? abs(fract(off / 3.6 + 0.5) - 0.5) * 3.6 : 9.0;
  // What age has done to it: quickly at first, and all of it by twenty-five years.
  float aged = pow(clamp(age / 25.0, 0.0, 1.0), 0.7);
  float load = c3dPaveCloud(at * 0.06 + sd, sd + 11.0) - 0.5 + (c3dPaveHash(vec2(pass, 5.0), sd + 12.0) - 0.5) * 0.5 * A_seams;
  aged = clamp(aged + load * 0.3 * A_lifts, 0.0, 1.0);
  // 0.5 to 3 m. Weather does not fall evenly.
  float weather = (c3dPaveCloud(askew * at * 0.45 + 40.0, sd + 23.0) - 0.5) * c3dPaveSeen(2.2, pixel) + (c3dPaveCloud(at * 1.7, sd + 29.0) - 0.5) * 0.6 * c3dPaveSeen(0.6, pixel);
  // Where tyres run it is polished: two paths to a lane. A road that does not know its lanes is polished in patches.
  float lane = max(A_lane, 1.0), from = abs(off), track = abs(abs(from - (floor(from / lane) + 0.5) * lane) - 0.8);
  float path = road ? (1.0 - smoothstep(0.1, 0.5, track + (c3dPaveCloud(at * vec2(0.3, 1.3), sd + 43.0) - 0.5) * 0.3)) * smoothstep(A_parked - 0.4, A_parked + 0.3, curb)
    : smoothstep(0.4, 0.75, c3dPaveCloud(at * 0.23 + 3.0, sd + 43.0)) * 0.6;
  float polish = path * A_polish * (0.35 + 0.65 * aged);
  // Oil drips where cars stand, in spots that spread, and a little down the middle of each lane.
  vec2 spotWay, spotOwn;
  vec2 spot = c3dPaveScatter(at * 0.55 + sd, sd + 31.0, spotWay, spotOwn);
  float standing = road ? (1.0 - smoothstep(A_parked - 0.5, A_parked, curb)) * smoothstep(0.25, 0.7, curb) : 0.12;
  float running = road ? (1.0 - smoothstep(0.1, 0.45, abs(from - (floor(from / lane) + 0.5) * lane))) * 0.35 * smoothstep(A_parked, A_parked + 0.5, curb) : 0.0;
  float oil = (1.0 - smoothstep(0.08, 0.2 + 0.25 * spotOwn.x, spot.x / 0.55 + (c3dPaveCloud(at * 2.5, sd + 33.0) - 0.5) * 0.2)) * step(1.0 - 0.75 * A_stains * max(standing, running), spotOwn.y)
    + running * A_stains * 0.5 * smoothstep(0.45, 0.8, c3dPaveCloud(at * vec2(0.4, 2.0), sd + 35.0));
  oil = clamp(oil, 0.0, 1.0) * (1.0 - smoothstep(0.03, 0.12, pixel));
  // Dust and grit, washed toward the gutter.
  float dust = A_dust * (0.25 + 0.75 * (1.0 - smoothstep(0.0, 0.9, curb))) * smoothstep(0.3, 0.8, c3dPaveCloud(at * vec2(0.5, 2.2) + 7.0, sd + 37.0) + 0.35 * (1.0 - smoothstep(0.0, 0.5, curb)));
  // 2 to 15 cm. How the roller packed it: here rich in tar and smooth, there lean, the stone open.
  // (Seen aslant, a pixel is much longer on the ground than it is wide. What is fine is kept while it can be told
  // across the pixel's width and a little more, not lost as soon as its length covers it: the grain of a road seen
  // along itself is drawn out, not gone.)
  float foot = min(pixel, sqrt(max(length(c3dPaveAcross.xy) * length(c3dPaveAcross.zw), 1e-12)) * 1.25);
  float packed = c3dPaveGrain(askew * at, foot, sd + 41.0);
  // An old surface loses stones in places and is left pitted there.
  float ravel = smoothstep(0.62, 0.82, c3dPaveCloud(at * 3.3 + 70.0, sd + 47.0) + 0.25 * (1.0 - smoothstep(0.0, 0.06, abs(mend))) * step(-1.0, mend)) * aged * A_ravel * c3dPaveSeen(0.3, pixel);
  // How much of each stone shows through the tar over it: hardly any on a new road, most of it on an old one,
  // more where tyres have rubbed, less where oil has soaked in or the tar lies thick.
  float bare = clamp(aged * (0.25 + 0.75 * A_stones) + 0.3 * polish + packed * 0.9 * A_mottle - 0.35 * oil, 0.03, 1.0);
  // Tar, new, is nearly black; the sun takes the oils out of it and it greys, and the dust of years warms it.
  // (Measured against photographs: a road of ten years in the sun is a mid grey, four or five times as light as new.)
  vec3 tar = mix(c3dPaveTar * mix(1.6, 1.0, A_binder), vec3(0.19, 0.185, 0.175), clamp(aged * (0.5 + A_oxidation), 0.0, 1.0) * 0.9);
  tar *= mix(vec3(1.0), mix(vec3(0.93, 0.99, 1.1), vec3(1.1, 1.0, 0.88), 0.5 + 0.5 * A_warmth), 0.4 + 0.6 * aged);
  // Stone under a skin of tar is the colour of the tar; worn bare it is the colour of the rock.
  vec3 rock = mix(c3dPaveStone, c3dPaveStone2, 0.4) * mix(vec3(1.0), mix(vec3(0.95, 1.0, 1.06), vec3(1.07, 1.0, 0.9), 0.5 + 0.5 * A_warmth), 0.6);
  float tone = 1.0 + weather * 0.16 * A_patchy + load * 0.4 * A_lifts + packed * 0.55 * A_mottle;
  // How much of the surface is stone standing out of the binder, and how high the binder must lie for that.
  float share = clamp((0.62 + 0.3 * bare) * smoothstep(0.0, 0.25, A_stones) * (0.75 + 0.25 * A_stones) - 0.3 * ravel, 0.0, 0.88);
  float level = share > 0.001 ? 0.9 - 0.8 * share - 4.0 * pow(max(share - 0.7, 0.0), 2.0) + 0.08 * (1.0 - smoothstep(0.0, 0.1, share)) : 1.6;
  // A stone's face is clean only as far as the tar has worn off it.
  float clean = clamp(bare * 1.15, 0.0, 1.0) * 0.85;
  vec3 warm = mix(vec3(1.0), mix(vec3(0.95, 1.0, 1.06), vec3(1.07, 1.0, 0.9), 0.5 + 0.5 * A_warmth), 0.6);
  float smoothTar = mix(0.62, 0.42, A_gloss), binderRough = mix(smoothTar, 0.9, aged), stoneRough = mix(0.88, 0.6, polish);
  // The binder lies low between the stones, and less light finds its way down there.
  float pit = 1.0 - 0.42 * share * min(A_relief, 1.15);
  // What it is from too far to tell one stone from the next: their average.
  // (The 0.8: what the stones' own slopes and the dark at their feet take from it, measured from pictures.)
  vec3 mean = mix(tar * pit, mix(tar * 1.08, rock, clean), share) * tone * 0.77;
  float meanRough = mix(binderRough, mix(binderRough, stoneRough, clean), share);
  float size = max(A_stone, 0.002);
  vec3 seen = 1.0 - smoothstep(vec3(0.28, 0.12, 0.05) * size, vec3(0.7, 0.3, 0.13) * size, vec3(foot));
  // Past where a stone can be told, the road is still the grain of its stones, a few to a pixel.
  float unseen = c3dPaveUnseen(askew * at / size, foot / size, sd + 44.0) * (1.0 - seen.x);
  // The sun, where it is low, leaves the lee of every stone in shadow.
  float sunFlat = max(length(c3dDetailSun.xz), 1e-4), sunRise = max(c3dDetailSun.y, 0.0) / sunFlat;
  float direct = step(0.0, c3dDetailSun.y) * smoothstep(0.0, 1.2, max(c3dDetailSunColor.r, max(c3dDetailSunColor.g, c3dDetailSunColor.b)));
  float shadowed = 0.3 * min(A_relief, 1.5) * (1.0 - smoothstep(0.0, 1.6, sunRise)) * direct;
  mean *= 1.0 - 0.8 * shadowed;
  vec3 color = mean * max(0.3, 1.0 + unseen * (0.45 + 1.3 * clean * A_contrast + 1.2 * shadowed) * (0.4 + 0.6 * share));
  vec3 afar = color;
  float rough = meanRough, hidden = 0.5;
  top = 0.5;
  // And leans as they do, so a low light does not lie on it as on a sheet.
  // (Only what is near a pixel in size: the slopes of many stones together come to nothing, and a road lit from
  // low down by a lamp is grainy, not blotched.)
  vec2 leanAfar = (vec2(unseen, c3dPaveUnseen(askew * at / size + 41.0, foot / size, sd + 45.0) * (1.0 - seen.x))
    - vec2(c3dPaveUnseen(askew * at / size, foot / size * 4.0, sd + 44.0), c3dPaveUnseen(askew * at / size + 41.0, foot / size * 4.0, sd + 45.0)) * (1.0 - seen.x)) * 0.2 * A_relief;
  c3dPaveLean = leanAfar;
  if (seen.x > 0.0) {
    // The ground is bent before the stones are set in it, so nothing of them lies on a line or a lattice.
    vec2 q0 = askew * at / size;
    vec2 q = q0 + (vec2(c3dPaveNoise(q0 * 0.37, sd + 3.0), c3dPaveNoise(q0 * 0.37 + 9.0, sd + 4.0)) - 0.5) * 0.9
      + (vec2(c3dPaveNoise(q0 * 1.9, sd + 13.0), c3dPaveNoise(q0 * 1.9 + 5.0, sd + 14.0)) - 0.5) * 0.22;
    float cap = 1.02 - 0.3 * polish;
    vec3 here = c3dPaveHigh(q, sd, level, cap, seen);
    // Its slope, from its height a little way off each way: no finer than a pixel can show.
    float step_ = max(foot / size * 0.8, 0.02);
    vec2 slope = vec2(c3dPaveHigh(q + vec2(step_, 0.0), sd, level, cap, seen).x, c3dPaveHigh(q + vec2(0.0, step_), sd, level, cap, seen).x) - here.x;
    vec2 lean = -(slope / step_) * askew * 0.26 * A_relief;
    float steep = length(lean);
    if (steep > 1.6) lean *= 1.6 / steep;
    float out_ = here.y;
    // (No two stones are one grey, and the tar has worn off one further than off the next: a spread, not two sorts.)
    vec3 face = mix(c3dPaveStone, c3dPaveStone2, step(0.55, here.z)) * mix(0.62, 1.34, fract(here.z * 7.3)) * warm;
    face = mix(face, vec3(0.42), step(0.975, fract(here.z * 3.7)) * 0.5);
    float worn = mix(clean, clamp(clean * (0.3 + 1.5 * fract(here.z * 5.1)), 0.0, 1.0), A_contrast);
    // (What differs from one stone to the next can be turned down, to nothing: then only relief and sheen tell them.)
    face = mix(rock, face, A_contrast);
    // Low in the binder it is darker; a stone is the colour of its tar until that is worn off.
    // (Darker the deeper, and faster than the depth: the bottom of a pit sees almost none of the sky.)
    float deep = clamp((level - here.x) * 2.5 + 0.5, 0.0, 1.0) * (1.0 - out_);
    vec3 close = mix(tar * (1.0 - min(0.96, 1.5 * min(1.3 * share, 1.0) * min(A_relief, 1.15) * deep * deep)), mix(tar * 1.08, face, worn), out_);
    // Is the sun hidden from here by what stands toward it?
    float reach = 0.4, rise = (c3dPaveHigh(q + askew * (c3dDetailSun.xz / sunFlat) * reach, sd, level, cap, seen).x - here.x) * 0.26 * A_relief - reach * sunRise;
    float shade = smoothstep(0.0, 0.1, rise) * direct;
    close = mix(mean / tone / 0.77 / (1.0 - 0.8 * shadowed), close, mix(0.25, 1.0, A_contrast)) * (1.0 - 0.8 * shade) * tone * (1.0 + (c3dPaveNoise(q * 6.1, sd + 10.0) - 0.5) * 0.1 * seen.z);
    color = mix(afar, close, seen.x);
    rough = mix(meanRough, mix(binderRough, mix(binderRough, stoneRough, clean), out_), seen.x);
    c3dPaveLean = mix(leanAfar, lean, seen.x);
    hidden = mix(0.5, (1.0 - seen.z) * 0.22 + (1.0 - seen.y) * 0.14, seen.x);
    top = mix(0.5, clamp(here.x, 0.0, 1.0), seen.x);
  }
  // How much light a road throws back, set against the sidewalk beside it, both measured from above at noon: the
  // sidewalk six times a new road, a little over twice one of nine years, and near twice an old one (asphalt
  // new 0.04 to 0.06, aged 0.10 to 0.15; aged concrete 0.20 to 0.30). An old road pales no further than that.
  color *= mix(2.0, 1.6, smoothstep(0.0, 9.0, age)) - 0.3 * smoothstep(9.0, 28.0, age);
  // Oil darkens it and fills its pores; dust pales it and dulls it.
  color *= 1.0 - 0.45 * oil;
  rough = mix(rough, 0.4, oil * 0.7);
  color = mix(color, vec3(0.2, 0.19, 0.17), dust * 0.3);
  rough = mix(rough, 0.95, dust * 0.5);
  // Polished stone is smoother.
  rough -= 0.18 * polish * (1.0 - ravel);
  color *= 1.0 - 0.1 * ravel;
  // The seam between two passes of the paver: a line that opens with age.
  float joint = (1.0 - smoothstep(0.004, 0.012 + pixel * 0.6, seam + (c3dPaveCloud(at * 4.0, sd + 49.0) - 0.5) * 0.03)) * A_seams * (0.35 + 0.65 * aged) * c3dPaveSeen(0.25, pixel) * step(0.5, on.y);
  // Cracks run from one weak place to the next and gather where the road is old. A crack is not a closed ring: it
  // runs a way and stops.
  vec2 bent = at + (vec2(c3dPaveCloud(at * 0.9, sd + 51.0), c3dPaveCloud(at * 0.9 + 30.0, sd + 52.0)) - 0.5) * 1.6;
  vec2 way, which;
  vec2 edge = c3dPaveScatter(askew * bent * 0.3, sd + 55.0, way, which);
  float split = edge.y - edge.x, runs = smoothstep(0.42, 0.56, c3dPaveCloud(at * 0.55 + 14.0, sd + 56.0));
  float broken = smoothstep(1.0 - A_cracks * aged * 1.3, 1.25 - A_cracks * aged * 1.3, c3dPaveCloud(at * 0.12 + 60.0, sd + 57.0) + 0.3) * runs;
  float wide = A_crack * 0.3;
  float crack = max((1.0 - smoothstep(0.0, wide + pixel * 0.3, split)) * broken, joint) * c3dPaveSeen(0.2, pixel);
  // Some have been sealed: a band of tar poured along the crack, black and smooth, a few fingers wide and never even.
  // So has the edge of every mend.
  float band = 0.008 + 0.006 * c3dPaveNoise(at * 5.0, sd + 58.0);
  float sealed = (1.0 - smoothstep(band, band + 0.002 + pixel * 0.3, split)) * broken * step(1.0 - A_sealed, c3dPaveCloud(at * 0.07 + 80.0, sd + 59.0) * 0.9 + 0.05);
  sealed = max(sealed, (1.0 - smoothstep(0.018 + 0.012 * c3dPaveNoise(at * 6.0, sd + 60.0), 0.034 + pixel * 0.3, abs(mend))) * step(-1.0, mend) * step(0.25, A_sealed)) * c3dPaveSeen(0.5, pixel);
  color = mix(color, c3dPaveTar * 1.5, sealed * 0.94);
  color *= 1.0 - 0.7 * crack * (1.0 - sealed);
  rough = sqrt(rough * rough + hidden * hidden * A_relief * A_relief * 0.5) + (c3dPaveCloud(at * 2.7 + 13.0, sd + 53.0) - 0.5) * 0.1;
  c3dPaveRough = clamp(mix(rough, 0.5, sealed), 0.2, 1.0);
  c3dPaveLean *= 1.0 - sealed;
  top = mix(top, 0.15, sealed);
  return color;
}
/**
 * How high poured concrete stands at a place. \`q\` is the place in broom bristles (2.5 mm), \`way\` the way people
 * walk over it (the broom was drawn across that). Cement paste, with the furrows the broom left in it, the sand in
 * it and the holes air left; and where the paste has worn down to \`level\`, the stone of the mix standing out of
 * it. \`seen\` is how far the stone, the furrows and the sand can each be told at this distance. Gives the height
 * (about 0 to 1), how far the place is on a stone (0 paste, 1 stone), and that stone's number.
 */
vec3 c3dPaveCast(vec2 q, vec2 way, float k, float broom, float level, float stone, float pores, vec3 seen) {
  float u = dot(q, way), v = dot(q, vec2(-way.y, way.x));
  // (A furrow wavers as the broom did, and breaks off where a bristle lifted.)
  float waver = c3dPaveNoise(vec2(u * 0.11, v * 0.02), k + 1.0) * 3.0;
  // A broom leaves ridges side by side the whole way across, a few millimetres apart and never evenly: each runs
  // on unbroken, shallower where the bristles pressed less. (Scattered dashes read as streaks, not as a broomed face.)
  float pitch = u * 0.62 + waver * 0.5 + c3dPaveNoise(vec2(u * 0.31, v * 0.006), k + 2.0) * 2.4;
  float ridge = 0.5 + 0.5 * sin(6.2832 * pitch);
  float pressed = 0.45 + 0.55 * c3dPaveNoise(vec2(u * 0.9 + waver, v * 0.03), k + 3.0);
  float furrow = ridge * sqrt(ridge) * pressed * 1.1 * broom * seen.y;
  float sand = (c3dPaveNoise(q * 2.6, k + 4.0) - 0.5) * 0.24 * seen.z + (c3dPaveNoise(q * 6.3, k + 5.0) - 0.5) * 0.12 * seen.z * seen.z;
  float paste = 0.62 - 0.6 * furrow + sand;
  vec2 toward, own;
  vec2 pit = c3dPaveScatter(q * 0.18 + 5.0, k + 6.0, toward, own);
  paste -= 0.7 * step(1.0 - 0.09 * pores, own.y) * (1.0 - smoothstep(0.06 + 0.12 * own.x, 0.14 + 0.16 * own.x, pit.x)) * seen.y;
  if (level > 1.5) return vec3(paste, 0.0, 0.0);
  vec2 lump = c3dPaveLumps(q * (0.0025 / stone) + 17.3, k + 7.0), small = c3dPaveLumps(q * (0.0025 / stone) * 1.8 + 3.1, k + 8.0);
  small.x *= 0.82;
  if (small.x > lump.x) lump = small;
  float proud = lump.x * seen.x - level - sand * 0.3;
  return vec3(max(paste, 0.62 + proud * 0.7), smoothstep(0.0, 0.07, proud), lump.y);
}
/**
 * Concrete at a place: a sidewalk, a curb, a gutter. \`lay\` is where the place is in its slab, from one corner
 * (along it, across it), how many years the slab has lain and the slab's seed; \`on\` is how long and how wide the
 * slab is (nothing: it is not known to be a slab). \`base\` is the colour it was given. \`alongWay\` and
 * \`acrossWay\` are the ways along the ground that the slab's own two measures grow.
 */
vec3 c3dPavePaved(vec3 base, vec2 at, vec4 lay, vec2 on, float height, float flatness, float pixel, vec2 alongWay, vec2 acrossWay) {
  const mat2 askew = mat2(0.7986, 0.6018, -0.6018, 0.7986);
  float sd = mod(C_seed * 13.0 + 500.0, 60000.0);
  bool slab = on.x > 0.0 && on.y > 0.0;
  float piece = floor(lay.w + 0.5);
  // Flat concrete that was never said to be in slabs is in slabs all the same, a stride and a half square, as
  // the ground lies. And a run of paving longer or wider than one slab is cut into its slabs here: each is the
  // next piece along, with a seed of its own.
  if (!slab && flatness > 0.5) { slab = true; lay.xy = at; on = vec2(1.5); }
  if (slab) {
    vec2 cell = floor(lay.xy / on) * (1.0 - step(0.0, lay.xy) * step(lay.xy, on * 1.0001));
    lay.xy -= cell * on;
    piece += cell.x * 131.0 + cell.y * 17.0;
  }
  vec2 one = c3dPaveHash2(vec2(piece, 1.0), sd + 61.0), two = c3dPaveHash2(vec2(piece, 2.0), sd + 62.0);
  // A slab that has been replaced is younger than the walk it is in.
  float age = lay.z > 0.0 ? lay.z : C_age;
  if (slab && one.x < C_renewed) age *= 0.04 + 0.3 * two.x;
  float aged = pow(clamp(age / 50.0, 0.0, 1.0), 0.6);
  // Each pour has its own cement and its own sand: warmer or cooler, paler or darker. New concrete is pale and even.
  vec3 color = base * (1.0 + (one.y - 0.5) * 0.2 * C_vary) * mix(1.12, 0.86, aged);
  color *= mix(vec3(0.95, 0.99, 1.06), vec3(1.07, 1.0, 0.9), clamp(0.5 + 0.5 * C_warmth + (two.y - 0.5) * 0.4 * C_vary, 0.0, 1.0));
  vec2 p = at + one * 37.0;
  // It dries unevenly and stays clouded: across a stride, and across a hand.
  color *= 1.0 + ((c3dPaveCloud(askew * p * 0.9 + 21.0, sd + 63.0) - 0.5) * 0.16 * c3dPaveSeen(1.0, pixel) + (c3dPaveCloud(p * 4.3 + 11.0, sd + 64.0) - 0.5) * 0.1 * c3dPaveSeen(0.25, pixel)) * C_cure;
  // Water stains it in blots, and rust runs from whatever iron is set in it.
  float stain = smoothstep(0.62 - 0.2 * C_stains * aged, 0.82 - 0.2 * C_stains * aged, c3dPaveCloud(p * 1.3 + 90.0, sd + 65.0)) * C_stains * (0.3 + 0.7 * aged) * c3dPaveSeen(0.6, pixel);
  color *= 1.0 - 0.3 * stain;
  float rust = smoothstep(0.86 - 0.12 * C_rust, 0.93 - 0.1 * C_rust, c3dPaveCloud(askew * p * 0.6 + 33.0, sd + 67.0)) * step(0.01, C_rust) * aged * c3dPaveSeen(1.0, pixel);
  color = mix(color, color * vec3(1.1, 0.8, 0.56), rust * 0.55);
  // Dirt gathers on a face that stands (a curb) toward its foot, and tyres mark it in dark streaks along it.
  float standing = 1.0 - flatness;
  float foot = smoothstep(0.3, 0.85, c3dPaveCloud(vec2((at.x + at.y) * 1.4, height * 9.0), sd + 71.0));
  color *= 1.0 - standing * C_grime * 0.22 * foot;
  float scuff = smoothstep(0.66, 0.9, c3dPaveCloud(vec2((at.x + at.y) * 0.5, height * 40.0), sd + 72.0)) * standing * C_scuffs * c3dPaveSeen(0.1, pixel);
  color = mix(color, vec3(0.03), scuff * 0.22);
  float rough = mix(0.9, 0.72, C_gloss) - 0.1 * stain;
  vec2 edgeLean = vec2(0.0);
  float recess = 0.0, band = 0.0, score = 0.0, chip = 0.0;
  if (slab) {
    // The edges of a slab: run round with a tool before it set, which leaves the edge rounded and a smooth band
    // inside it that the broom did not reach; dirt lying in the joint and creeping onto the slab; chips out of it.
    vec2 to = min(lay.xy, on - lay.xy);
    float least = min(on.x, on.y), corner = min(0.012, 0.2 * least), inside = min(to.x, to.y);
    // (How far in from the edge, measured round the corner where two edges meet.)
    float rounded = to.x < corner && to.y < corner ? corner - length(vec2(corner) - to) : inside;
    float chipNoise = c3dPaveCloud(p * 6.0, sd + 73.0), cornerNoise = c3dPaveCloud(p * 19.0, sd + 74.0);
    // Chips: here and there along an edge a piece has come away, a finger or two deep and never more than a quarter of the slab.
    float chipped = step(1.0 - C_chips * (0.3 + 0.7 * aged), c3dPaveHash(floor(p * 2.5), sd + 75.0)) * smoothstep(0.5, 0.75, chipNoise);
    float eaten = 0.003 + chipped * min(0.012 + 0.03 * cornerNoise, 0.25 * least) + C_chips * 0.003 * cornerNoise;
    recess = (1.0 - smoothstep(0.0015 - pixel * 0.4, 0.0045 + pixel * 0.4, rounded)) * c3dPaveSeen(0.02, pixel);
    chip = (1.0 - smoothstep(eaten - 0.002 - pixel * 0.4, eaten + 0.002 + pixel * 0.4, rounded)) * step(0.5, chipped) * c3dPaveSeen(0.02, pixel);
    float dirty = (1.0 - smoothstep(0.0, min(0.03 + 0.09 * chipNoise, 0.3 * least), min(to.x, to.y))) * C_joints * (0.25 + 0.75 * aged) * c3dPaveSeen(0.06, pixel);
    color *= 1.0 - 0.38 * dirty;
    // The rounded edge leans toward its joint: one side of a joint takes the light and the other loses it.
    vec2 outward = to.x < to.y ? alongWay * (lay.x * 2.0 < on.x ? -1.0 : 1.0) : acrossWay * (lay.y * 2.0 < on.y ? -1.0 : 1.0);
    edgeLean = outward * (1.0 - smoothstep(0.0, 0.011, rounded)) * 0.9 * flatness * c3dPaveSeen(0.03, pixel);
    // The band the edging tool left: smooth, a little paler, ending at the line its other side scored. Worn off with age.
    float wide = min(C_margin, 0.22 * least) * (0.85 + 0.3 * c3dPaveNoise(p * 2.0, sd + 58.0));
    if (wide > 0.002) {
      float kept = (1.0 - 0.75 * aged * C_grains) * flatness;
      band = (1.0 - smoothstep(wide - 0.002, wide + 0.002 + pixel * 0.5, inside)) * kept;
      score = (1.0 - smoothstep(0.0006, 0.0016 + pixel * 0.5, abs(inside - wide))) * kept * c3dPaveSeen(0.012, pixel);
    }
    // An old slab may be cracked across: one line from side to side, not straight.
    if (two.x < C_cracks * aged) {
      vec2 mid = on * (0.3 + 0.4 * one), n = normalize(vec2(two.y - 0.5, 0.35 + 0.3 * one.x) * (one.y < 0.5 ? vec2(1.0) : vec2(1.0, -1.0)));
      float line = abs(dot(lay.xy - mid, n) + (c3dPaveCloud(p * 3.0, sd + 76.0) - 0.5) * 0.12);
      recess = max(recess, (1.0 - smoothstep(0.0012, 0.003 + pixel * 0.4, line)) * c3dPaveSeen(0.05, pixel));
    }
  }
  color *= 1.0 + 0.03 * band - 0.2 * score - 0.22 * chip;
  rough -= 0.07 * band;
  // The surface itself, from one height: furrows of the broom, sand, air holes, and the stone of the mix where the
  // paste has worn off it (in patches: where feet fall, where water runs).
  float fine = min(pixel, sqrt(max(length(c3dPaveAcross.xy) * length(c3dPaveAcross.zw), 1e-12)) * 1.25);
  float stone = max(C_stone, 0.002);
  vec3 pebbleTone = c3dPaveSand * mix(vec3(0.95, 1.0, 1.06), vec3(1.08, 1.0, 0.88), 0.5 + 0.5 * C_warmth);
  float broom = C_broom * (1.0 - 0.6 * aged * C_grains) * flatness * (1.0 - band) * (1.0 - chip);
  float bare = max(chip, clamp(C_grains * (aged * 1.3 - 0.35) * (1.0 + (c3dPaveCloud(askew * p * 1.1 + 50.0, sd + 59.0) - 0.5) * 1.2), 0.0, 1.0));
  // Where the paste has worn, what is left between the stones is the sand of the mix, darker and browner.
  color = mix(color, color * 0.3 + pebbleTone * 0.35, bare);
  float level = bare > 0.02 ? mix(1.0, 0.25, bare) : 1.6;
  float share = level > 1.5 ? 0.0 : clamp((1.02 - level) * 1.15, 0.0, 0.85);
  vec3 seen = 1.0 - smoothstep(vec3(0.28 * stone, 0.0007, 0.00035), vec3(0.7 * stone, 0.0018, 0.0009), vec3(fine));
  // The sun, where it is low, leaves one side of every furrow dark.
  float sunFlat = max(length(c3dDetailSun.xz), 1e-4), sunRise = max(c3dDetailSun.y, 0.0) / sunFlat;
  float direct = step(0.0, c3dDetailSun.y) * smoothstep(0.0, 1.2, max(c3dDetailSunColor.r, max(c3dDetailSunColor.g, c3dDetailSunColor.b)));
  float shadowed = 0.22 * min(C_relief, 1.5) * (broom + share) * (1.0 - smoothstep(0.0, 1.4, sunRise)) * direct;
  // What cannot be told apart is still there as its average, and as the grain of a few of them to a pixel.
  color *= 1.0 - (0.2 * broom + 0.5 * shadowed) * (1.0 - seen.y);
  color = mix(color, mix(color, pebbleTone * 0.9, 0.85), share * (1.0 - seen.x));
  // (Sand is the same every way; what the broom left is drawn out along its strokes, five to one.)
  vec2 drawn = vec2(dot(p, alongWay), dot(p, vec2(-alongWay.y, alongWay.x)) * 0.2);
  float grainy = c3dPaveGrain(askew * p, fine, sd + 69.0) * 0.07 + c3dPaveUnseen(askew * p / 0.0025, fine / 0.0025, sd + 70.0) * (0.22 + 0.25 * C_grains) * (1.0 - 0.6 * share) * (1.0 - seen.z)
    + c3dPaveUnseen(drawn / 0.0025, fine / 0.0025, sd + 66.0) * 0.14 * broom * (1.0 - seen.y)
    + c3dPaveUnseen(askew * p / stone + 9.0, fine / stone, sd + 68.0) * 0.5 * share * (1.0 - seen.x);
  // (A face cast against a form is smoother than one that was brushed.)
  color *= max(0.4, 1.0 + grainy * (0.3 + 0.7 * flatness));
  c3dPaveLean = vec2(0.0);
  float hidden = (1.0 - seen.y) * 0.25 * broom + (1.0 - seen.z) * 0.15 + (1.0 - seen.x) * 0.3 * share;
  if (seen.x * share + seen.y > 0.0) {
    vec2 q = askew * p / 0.0025, way = askew * alongWay;
    vec3 here = c3dPaveCast(q, way, sd + 77.0, broom, level, stone, C_pores, seen);
    float step_ = max(fine / 0.0025 * 0.8, 0.06);
    vec2 slope = vec2(c3dPaveCast(q + vec2(step_, 0.0), way, sd + 77.0, broom, level, stone, C_pores, seen).x, c3dPaveCast(q + vec2(0.0, step_), way, sd + 77.0, broom, level, stone, C_pores, seen).x) - here.x;
    vec2 lean = -(slope / step_) * askew * 0.3 * C_relief;
    float steep = length(lean);
    if (steep > 1.4) lean *= 1.4 / steep;
    // Down in a furrow or a hole less light arrives; a grain of sand is its own colour, a few of them dark.
    float low = clamp((0.6 - here.x) * 1.8, 0.0, 1.0) * (1.0 - here.y);
    vec2 toward, own;
    c3dPaveScatter(q * 1.4, sd + 78.0, toward, own);
    vec3 close = color * (1.0 - 0.8 * low * min(C_relief, 1.2)) * (1.0 + ((own.x - 0.5) * 0.2 - step(0.97, own.y) * 0.2) * seen.z * (0.5 + 0.5 * C_grains));
    // A stone of the mix: river gravel of every colour, most of it the colour of the sand.
    float id = here.z;
    vec3 face = pebbleTone * mix(0.6, 1.5, fract(id * 7.3)) * mix(vec3(1.12, 1.0, 0.84), vec3(0.94, 1.0, 1.08), fract(id * 3.1));
    // (Half of them grey, a third of them dark, a few nearly white.)
    face = mix(face, vec3(dot(face, vec3(0.3, 0.55, 0.15))), step(0.5, fract(id * 13.7)) * 0.8) * (1.0 - 0.5 * step(0.66, fract(id * 5.7)));
    face = mix(face, vec3(0.6, 0.58, 0.54), step(0.96, fract(id * 11.3)) * 0.7);
    close = mix(close, face, here.y);
    float reach = 0.5, rise = (c3dPaveCast(q + askew * (c3dDetailSun.xz / sunFlat) * reach, way, sd + 77.0, broom, level, stone, C_pores, seen).x - here.x) * 0.3 * C_relief - reach * sunRise;
    close *= 1.0 - 0.7 * smoothstep(0.0, 0.1, rise) * direct;
    color = close;
    c3dPaveLean = lean;
    rough += 0.05 * here.y - 0.04 * low;
  }
  c3dPaveLean += edgeLean;
  // A joint, a chip and a crack are dark: dirt lies in them.
  color = mix(color, vec3(0.05, 0.047, 0.042) * (1.0 + 0.6 * C_joints), recess * 0.9);
  c3dPaveLean *= 1.0 - recess;
  c3dPaveRough = clamp(sqrt(rough * rough + hidden * hidden * C_relief * C_relief * 0.4) + (c3dPaveCloud(p * 3.1, sd + 82.0) - 0.5) * 0.1, 0.4, 1.0);
  return color;
}
/**
 * Paint on a road at a place. \`share\` is how far across its stripe the place is (0 and 1 its edges) and
 * \`shares\` how that changes from pixel to pixel. \`base\` is the colour of the paint when new.
 */
vec3 c3dPavePaint(vec3 base, float share, vec2 shares, vec2 at, vec4 lay, vec2 on, float pixel) {
  float top, sd = mod(P_seed * 13.0 + 900.0, 60000.0);
  vec3 under = c3dPaveAsphalt(at, vec4(lay.xy, 0.0, lay.w), vec2(on.x, 0.0), pixel, top);
  float underRough = c3dPaveRough;
  float age = lay.z > 0.0 ? lay.z : P_age, aged = pow(clamp(age / 10.0, 0.0, 1.0), 0.7);
  // How worn: a stripe is older in one stretch than the next, and wears where wheels cross it.
  float stretch = c3dPaveCloud(at * 0.4 + 8.0, sd + 81.0) - 0.5, crossed = smoothstep(0.5, 0.8, c3dPaveCloud(at * vec2(1.1, 0.35) + 3.0, sd + 82.0));
  float worn = clamp(P_wear * aged * (1.0 + stretch * 0.9) + P_crossed * crossed * aged * 0.6 + (c3dPaveCloud(at * 2.3, sd + 83.0) - 0.5) * 0.25 * aged, 0.0, 1.0);
  // How thick it lies, which is not even: the spray passed faster here than there.
  float thick = clamp(P_thick * (1.0 + (c3dPaveCloud(at * vec2(7.0, 1.5), sd + 84.0) - 0.5) * 1.4 * P_uneven), 0.0, 1.0);
  // The paint comes off the tops of the stones first and stays in the gaps between them.
  float gone = smoothstep(1.05 - worn * 1.0, 1.3 - worn * 0.95, top + (c3dPaveCloud(at * 23.0, sd + 85.0) - 0.5) * 0.5 - thick * 0.25);
  // Further off, worn paint is the road showing through it.
  gone = mix(worn * worn * 0.6, gone, c3dPaveSeen(max(A_stone, 0.002) * 1.1, pixel));
  // Its edges are not a ruled line: they waver by a few millimetres, and where it is old pieces have come away.
  vec2 slope = c3dPaveSlope(shares.x, shares.y);
  float wide = length(slope) > 1e-5 ? 1.0 / length(slope) : 0.0;
  float older = 0.0;
  if (wide > 0.0) {
    float edge = min(share, 1.0 - share) * wide;
    float ragged = 0.002 + 0.006 * c3dPaveCloud(at * 9.0, sd + 87.0) * (0.4 + P_chips) + P_chips * aged * 0.035 * smoothstep(0.55, 0.8, c3dPaveCloud(at * 4.0 + 2.0, sd + 89.0));
    gone = max(gone, (1.0 - smoothstep(ragged, ragged + 0.0015 + pixel * 0.7, edge)) * c3dPaveSeen(0.03, pixel));
    // Repainted, the new line did not fall quite on the old, and a strip of the old one shows along one side.
    older = (1.0 - smoothstep(0.012, 0.016 + pixel * 0.5, share * wide - 0.004 * c3dPaveNoise(at * 3.0, sd + 90.0))) * P_ghost * c3dPaveSeen(0.03, pixel);
  }
  // Paint that has lain for years is paler, greyer and dirtier than new, and takes the grain of the road under it.
  float fade = clamp(P_fade * aged + older * 0.5, 0.0, 1.0);
  float grey = dot(base, vec3(0.3, 0.55, 0.15));
  vec3 paint = mix(base, mix(vec3(grey), base, 0.55) * 0.82 + vec3(0.03, 0.028, 0.02), fade);
  paint *= (0.86 + 0.2 * top) * (1.0 + (c3dPaveCloud(at * 3.0 + 50.0, sd + 91.0) - 0.5) * 0.2) * (1.0 - 0.35 * P_dirt * aged * smoothstep(0.35, 0.75, c3dPaveCloud(at * 1.6 + 5.0, sd + 92.0)));
  gone = max(gone, older * 0.45 * step(0.5, top + 0.2));
  c3dPaveRough = mix(mix(0.5, 0.82, max(worn, fade)), underRough, gone);
  c3dPaveBeads = (1.0 - gone) * P_beads * (1.0 - 0.7 * worn);
  // The road's texture shows through it, less the thicker it lies.
  c3dPaveLean *= mix(1.0 - 0.6 * thick, 1.0, gone);
  return mix(paint, under, gone);
}`;

/** In the colour of a surface: what the ground of a street is here. It replaces the colour worked out for a plain surface. */
const color = /* glsl */`
          c3dPaveIsTar = step(11.5, c3dDetailFinish) * step(c3dDetailFinish, 12.5);
          c3dPaveIsConcrete = step(12.5, c3dDetailFinish) * step(c3dDetailFinish, 13.5);
          c3dPaveIsLine = step(13.9, c3dDetailFinish) * step(c3dDetailFinish, 14.95);
          if (c3dPaveIsTar + c3dPaveIsConcrete + c3dPaveIsLine > 0.5) {
            c3dPaveAcross = vec4(dFdx(c3dDetailAt.xz), dFdy(c3dDetailAt.xz));
            if (c3dPaveIsTar > 0.5) { float c3dPaveTop; plain = c3dPaveAsphalt(c3dDetailAt.xz, c3dPaveLay, c3dPaveOn, pixel, c3dPaveTop); }
            else if (c3dPaveIsConcrete > 0.5) {
              // Which way along the ground a slab runs: the way its own measure along itself grows.
              vec2 c3dPaveWay = c3dPaveSlope(dFdx(c3dPaveLay.x), dFdy(c3dPaveLay.x)), c3dPaveOver = c3dPaveSlope(dFdx(c3dPaveLay.y), dFdy(c3dPaveLay.y));
              c3dPaveWay = dot(c3dPaveWay, c3dPaveWay) > 0.25 ? normalize(c3dPaveWay) : vec2(1.0, 0.0);
              c3dPaveOver = dot(c3dPaveOver, c3dPaveOver) > 0.25 ? normalize(c3dPaveOver) : vec2(-c3dPaveWay.y, c3dPaveWay.x);
              plain = c3dPavePaved(diffuseColor.rgb, abs(c3dDetailFacing.y) > 0.7 ? c3dDetailAt.xz : flat2, c3dPaveLay, c3dPaveOn, c3dDetailAt.y, smoothstep(0.5, 0.9, abs(c3dDetailFacing.y)), pixel, c3dPaveWay, c3dPaveOver);
              // A face that stands over sunlit ground is lit by that ground as well as by the sky: a curb by the
              // gutter at its foot, which is pale and fills most of what the face looks down on (about 0.4 of its
              // view, throwing back about 0.4 of the sun). Less when the sun is behind the curb and the curb's own
              // shadow lies over the gutter.
              vec2 c3dPaveOut = c3dDetailFacing.xz;
              float c3dPaveStands = (1.0 - smoothstep(0.5, 0.9, abs(c3dDetailFacing.y))) * step(1e-3, length(c3dPaveOut));
              if (c3dPaveStands > 0.0 && c3dDetailSun.y > 0.0) {
                float c3dPaveBehind = max(-dot(c3dDetailSun.xz, normalize(c3dPaveOut)), 0.0);
                c3dPaveGlow = plain * c3dDetailSunColor * c3dDetailSun.y * 0.16 * RECIPROCAL_PI * c3dPaveStands * clamp(1.0 - 0.33 * c3dPaveBehind / max(c3dDetailSun.y, 0.02), 0.0, 1.0);
              }
            } else {
              float c3dPaveShare = clamp((c3dDetailFinish - 14.0) / 0.9, 0.0, 1.0);
              plain = c3dPavePaint(diffuseColor.rgb, c3dPaveShare, vec2(dFdx(c3dPaveShare), dFdy(c3dPaveShare)), c3dDetailAt.xz, c3dPaveLay, c3dPaveOn, pixel);
            }
          }
          // (What is wet, and where water stands, goes by the road as before.)
          c3dDetailTar = max(c3dDetailTar * step(c3dDetailFinish, 11.5), c3dPaveIsTar);`;

/** In the roughness of a surface. */
const roughness = /* glsl */`
        if (c3dPaveIsTar + c3dPaveIsConcrete + c3dPaveIsLine > 0.5) roughnessFactor = c3dPaveRough;`;

/** In the normal of a surface, after the grain every surface has: the street's own lean, given in the world. */
const normal = /* glsl */`
        if (c3dPaveIsTar + c3dPaveIsConcrete + c3dPaveIsLine > 0.5) {
          vec3 c3dPaveBent = normal + (viewMatrix * vec4(c3dPaveLean.x, 0.0, c3dPaveLean.y, 0.0)).xyz;
          float c3dPaveLong = dot(c3dPaveBent, c3dPaveBent);
          if (c3dPaveLong > 1e-12) normal = c3dPaveBent * inversesqrt(c3dPaveLong);
        }`;

/** Where a lamp's light is counted: the beads in road paint send some of it back the way it came. */
const beads = /* glsl */`
          if (c3dPaveBeads > 0.0 && c3dPaveLamp > 0.0) reflectedLight.directSpecular += lit.color * saturate(dot(geometryNormal, lit.direction)) * c3dPaveBeads * pow(saturate(dot(geometryViewDir, lit.direction)), ${BEAD_NARROW.toFixed(1)});`;

/** In what a surface gives off: the light a standing face has from the ground at its foot. */
const glow = /* glsl */`
        totalEmissiveRadiance += c3dPaveGlow;`;

export const streetGround = { vertex, declarations, color, roughness, normal, beads, glow };
