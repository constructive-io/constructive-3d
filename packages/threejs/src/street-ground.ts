/**
 * The ground of a street, drawn by the material: asphalt, concrete and the paint on a road.
 *
 * A mesh says which of them a face is (`finishes`: 12 asphalt, 13 concrete, 14 road paint), and the colour of the
 * face says how old it is: asphalt is laid nearly black and the sun greys it, so a paler road is an older one. From
 * those two things and the place on the ground everything here is worked out. Nothing is an image.
 *
 * Asphalt is stones in tar, and it is drawn at each size separately, because each has its own cause:
 *
 * - 5 to 30 m: when a stretch was laid, and how far it has greyed since (`laid`, `old`).
 * - 0.5 to 5 m: weathering and stains: what has dripped on it and where water has stood.
 * - 5 to 50 cm: where the surface has lost its stones (ravelling), cracks, and cracks sealed with tar.
 * - 2 to 15 mm: the stones themselves, a scatter of points with one stone at each (cellular noise): each has its
 *   own size and its own rock, and shows more of itself the more the tar has worn off it.
 * - under 2 mm: the grain of tar and sand between them.
 *
 * Each size is left out before it is as small as a pixel and its average kept, so the road is the same grey at
 * any distance and nothing crawls as the eye moves. Colour, roughness, the lean of the surface and the dark
 * between stones are each worked out from their own noise: a road polished smooth is not thereby paler.
 *
 * The numbers every noise here starts from are whole numbers mixed as whole numbers (a permuted congruential
 * generator), not the sine of a large number: far from the middle of a scene a sine has only a few digits left
 * after the point, and its noise falls into stripes that run across the road.
 *
 * Paint on a road is a skin a few millimetres thick on the stones. It wears off their tops first and stays in the
 * gaps between them, its edges chip, and under a lamp held near the eye the glass beads in it send the light back.
 */

/** The numbers a mesh's `finishes` carries for the ground of a street. */
export const STREET_FINISHES = { asphalt: 12, concrete: 13, paint: 14 } as const;

/** How strongly the beads in road paint send a lamp's light back toward it, and how narrow that return is (a power of the cosine). */
export const BEAD_RETURN = 0.55, BEAD_NARROW = 48;

/** The colour of the road under paint that has worn through, where the paint's own face does not know it (linear). */
export const UNDER_PAINT = [0.045, 0.047, 0.052] as const;

const declarations = /* glsl */`
// What of the ground of a street this is: asphalt, concrete, paint on a road. And what the street's material found:
// how rough it is here, how the surface leans (in the world, x and z), how far the dark between stones goes.
float c3dStreetTar = 0.0, c3dStreetConcrete = 0.0, c3dStreetLine = 0.0;
float c3dStreetRough = 0.9, c3dStreetBeads = 0.0, c3dStreetLamp = 0.0;
vec2 c3dStreetLean = vec2(0.0);
// How the place on the ground, and the share across a stripe, change from one pixel to the next: across the picture and down it.
vec4 c3dStreetAcross = vec4(0.0);
vec2 c3dStreetShares = vec2(0.0);
uint c3dStreetMix(uint v) {
  v = v * 747796405u + 2891336453u;
  uint w = ((v >> ((v >> 28u) + 4u)) ^ v) * 277803737u;
  return (w >> 22u) ^ w;
}
uint c3dStreetSeed(vec2 p, float k) { ivec2 q = ivec2(floor(p)); return c3dStreetMix(uint(q.x) + c3dStreetMix(uint(q.y) + c3dStreetMix(uint(k)))); }
float c3dStreetHash(vec2 p, float k) { return float(c3dStreetSeed(p, k)) * (1.0 / 4294967295.0); }
vec2 c3dStreetHash2(vec2 p, float k) { uint h = c3dStreetSeed(p, k); return vec2(float(h & 65535u), float(h >> 16u)) * (1.0 / 65535.0); }
float c3dStreetNoise(vec2 p, float k) {
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(c3dStreetHash(i, k), c3dStreetHash(i + vec2(1.0, 0.0), k), u.x), mix(c3dStreetHash(i + vec2(0.0, 1.0), k), c3dStreetHash(i + vec2(1.0, 1.0), k), u.x), u.y);
}
/** Noise of three sizes, each half the last and turned from it, so that no rows or squares show. About 0 to 1. */
float c3dStreetCloud(vec2 p, float k) {
  const mat2 turn = mat2(0.8, 0.6, -0.6, 0.8);
  float sum = c3dStreetNoise(p, k) * 0.57;
  p = turn * p * 2.03 + 17.3; sum += c3dStreetNoise(p, k + 1.0) * 0.29;
  p = turn * p * 2.01 + 5.1; sum += c3dStreetNoise(p, k + 2.0) * 0.14;
  return sum;
}
/**
 * A scatter of points, one to a square, each somewhere in its own: how far the nearest is and the next nearest,
 * which way the nearest lies, and a number of its own from 0 to 1.
 */
vec2 c3dStreetScatter(vec2 p, float k, out vec2 toward, out float own) {
  vec2 cell = floor(p), within = p - cell;
  float first = 8.0, second = 8.0;
  toward = vec2(0.0); own = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 other = vec2(float(i), float(j)), spot = c3dStreetHash2(cell + other, k), at = other + spot - within;
    float d = dot(at, at);
    if (d < first) { second = first; first = d; toward = at; own = fract(spot.x * 37.0 + spot.y * 91.0); } else if (d < second) second = d;
  }
  return sqrt(vec2(first, second));
}
/** How much of a thing whose parts are \`size\` across is still to be drawn, where a pixel covers \`pixel\` of ground. */
float c3dStreetSeen(float size, float pixel) { return 1.0 - smoothstep(size * 0.3, size * 0.9, pixel); }
/**
 * Asphalt at a place on the ground. \`base\` is the colour it is laid in. It gives the colour, and leaves how rough
 * the road is there in c3dStreetRough and how its surface leans in c3dStreetLean. \`top\` is how far up the stones
 * this place is, 0 in the tar between them to 1 on a stone, as the paint on a road needs to know.
 */
vec3 c3dStreetAsphalt(vec3 base, vec2 at, float pixel, out float top) {
  const mat2 askew = mat2(0.8829, 0.4695, -0.4695, 0.8829);
  // 5 to 30 m. When it was laid: the colour says, and one stretch differs from the next.
  float laid = c3dStreetCloud(at * 0.045, 11.0);
  float old = clamp(smoothstep(0.02, 0.085, dot(base, vec3(0.3333))) * 0.55 + (laid - 0.5) * 0.9 + 0.22, 0.0, 1.0);
  // New, it is tar: nearly black and a little blue. The sun takes the oils out of the tar and it turns grey, then brown-grey.
  vec3 tar = base * mix(0.6, 1.18, old) * mix(vec3(0.96, 0.99, 1.05), vec3(1.07, 1.0, 0.9), old);
  // 0.5 to 5 m. Weather does not fall evenly, and things drip.
  float weather = c3dStreetCloud(askew * at * 0.5 + 40.0, 23.0), blot = c3dStreetCloud(at * 1.9, 29.0);
  tar *= 1.0 + (weather - 0.5) * 0.34 * c3dStreetSeen(2.0, pixel) + (blot - 0.5) * 0.16 * c3dStreetSeen(0.5, pixel);
  float oil = smoothstep(0.72, 0.86, c3dStreetCloud(askew * at * 0.8 + 9.0, 31.0)) * c3dStreetSeen(1.2, pixel);
  tar *= 1.0 - 0.2 * oil;
  // Where tyres have run it is polished, and that is its own pattern: a smooth road is not thereby a paler one.
  float polish = smoothstep(0.35, 0.75, c3dStreetCloud(at * 0.23 + 3.0, 43.0));
  // 5 to 50 cm. An old surface loses stones in patches and is left pitted there, darker and rougher.
  float ravel = smoothstep(0.66, 0.84, c3dStreetCloud(at * 3.3 + 70.0, 37.0)) * smoothstep(0.45, 0.9, old) * c3dStreetSeen(0.3, pixel);
  float mottle = (c3dStreetCloud(askew * at * 8.0, 41.0) - 0.5) * 0.2 * c3dStreetSeen(0.12, pixel);
  // How much of each stone shows through the tar over it: hardly any on a new road, most of it on an old one.
  float bare = mix(0.1, 0.82, old) * (1.0 - 0.7 * ravel);
  // Seen from too far to tell the stones apart, the road is their average.
  vec3 color = tar * (0.8 + 0.92 * bare) * (1.0 + mottle) * (1.0 - 0.12 * ravel);
  top = 0.4;
  c3dStreetLean = vec2(0.0);
  float near = c3dStreetSeen(0.008, pixel);
  if (near > 0.0) {
    // 2 to 15 mm. The stones: about eight millimetres apart, each its own size and its own rock.
    vec2 toward; float own;
    vec2 q = askew * at * 125.0, reach = c3dStreetScatter(q, 3.0, toward, own);
    // Crushed rock is not round: each stone fills its own patch of the scatter up to the tar that parts it from
    // the next, so it has flat sides and corners. Some patches hold no stone that reaches the surface, only tar
    // and grit, and a stone is smaller or larger in its patch.
    float size = mix(0.34, 0.62, fract(own * 7.31)), parted = reach.y - reach.x;
    float stone = smoothstep(0.05, 0.16, parted) * (1.0 - smoothstep(size * 0.8, size, reach.x)) * step(0.2, fract(own * 3.9));
    if (stone < 0.5) {
      // Between the large stones lie small ones, a third the size.
      vec2 towardSmall; float ownSmall;
      vec2 small = c3dStreetScatter(q * 2.9 + 11.0, 5.0, towardSmall, ownSmall);
      float chip = smoothstep(0.06, 0.2, small.y - small.x) * (1.0 - smoothstep(0.3, 0.42, small.x)) * step(0.35, ownSmall) * (1.0 - stone) * c3dStreetSeen(0.004, pixel);
      if (chip > stone) { stone = chip * 0.85; own = ownSmall; reach = small / 2.9; toward = towardSmall / 2.9; size /= 2.9; }
    }
    float pick = fract(own * 13.7);
    // Mostly grey, some of it brown, a few dark and a few nearly white.
    vec3 rock = mix(vec3(0.74, 0.77, 0.81), vec3(0.97, 0.84, 0.68), step(0.62, pick)) * mix(0.45, 1.5, fract(own * 5.3));
    rock = mix(rock, vec3(2.1), step(0.95, pick));
    // The tar lies deepest between three stones, and is darkest there.
    float deep = 1.0 - smoothstep(0.0, 0.3, parted);
    vec3 close = tar * (0.8 - 0.22 * deep * (1.0 - stone) + stone * bare * rock * 3.1) * (1.0 + mottle) * (1.0 - 0.12 * ravel);
    // Under 2 mm. Sand in the tar.
    float fine = c3dStreetSeen(0.0025, pixel);
    if (fine > 0.0) close *= 1.0 + (c3dStreetHash(q * 5.3, 7.0) - 0.5) * 0.3 * fine * (1.0 - 0.6 * stone);
    color = mix(color, close, near);
    // A stone stands out of the tar, and its sides lean away from its middle.
    float rim = stone * (1.0 - stone) * 4.0;
    c3dStreetLean = -(toward / max(reach.x, 1e-3)) * askew * rim * near * 0.55 * (0.4 + 0.6 * bare);
    top = mix(0.4, stone, near);
  }
  // Cracks run from one weak place to the next, some metres apart, and gather where the road is old. A crack is
  // not a closed ring: it runs a way and stops.
  vec2 bent = at + (vec2(c3dStreetCloud(at * 0.9, 51.0), c3dStreetCloud(at * 0.9 + 30.0, 52.0)) - 0.5) * 1.6;
  vec2 way; float which;
  vec2 edge = c3dStreetScatter(askew * bent * 0.3, 55.0, way, which);
  float split = edge.y - edge.x, runs = smoothstep(0.42, 0.56, c3dStreetCloud(at * 0.55 + 14.0, 56.0));
  float broken = smoothstep(0.5, 0.8, c3dStreetCloud(at * 0.12 + 60.0, 57.0) * 0.6 + old * 0.5) * runs;
  float crack = (1.0 - smoothstep(0.0, 0.0025 + pixel * 0.3, split)) * broken * c3dStreetSeen(0.2, pixel);
  // Some have been sealed: a band of tar poured along the crack, black and smooth, a few fingers wide and never even.
  float band = 0.008 + 0.006 * c3dStreetNoise(at * 5.0, 58.0);
  float sealed = (1.0 - smoothstep(band, band + 0.002 + pixel * 0.3, split)) * broken * step(0.6, c3dStreetCloud(at * 0.07 + 80.0, 59.0) + 0.12) * c3dStreetSeen(0.5, pixel);
  color = mix(color, base * 0.34, sealed * 0.92);
  color *= 1.0 - 0.68 * crack * (1.0 - sealed);
  // How rough it is: tar new or polished is smoother than stones laid bare, and tar poured on a crack is smooth.
  float rough = mix(0.74, 0.93, old) - 0.16 * polish * (1.0 - ravel) + 0.05 * ravel - 0.3 * oil + (c3dStreetCloud(at * 2.7 + 13.0, 53.0) - 0.5) * 0.12;
  c3dStreetRough = clamp(mix(rough, 0.38, sealed), 0.2, 1.0);
  c3dStreetLean *= 1.0 - sealed;
  top = mix(top, 0.2, sealed);
  return color;
}
/** Concrete at a place: a sidewalk, a curb, a gutter. Sand and small stones in cement, brushed while wet. */
vec3 c3dStreetPaved(vec3 base, vec2 at, float height, float flatness, float pixel) {
  const mat2 askew = mat2(0.7986, 0.6018, -0.6018, 0.7986);
  // One pour is not the colour of the next, and minerals come out of it unevenly as it cures: a step or two across.
  float cure = c3dStreetCloud(askew * at * 0.9 + 21.0, 61.0), tint = c3dStreetCloud(at * 0.35 + 4.0, 63.0);
  vec3 color = base * (1.0 + (cure - 0.5) * 0.26 * c3dStreetSeen(1.0, pixel)) * mix(vec3(0.97, 0.99, 1.04), vec3(1.05, 1.0, 0.93), tint);
  // Dirt and water stain it in blots, and rust runs from whatever iron is set in it.
  float stain = smoothstep(0.58, 0.78, c3dStreetCloud(at * 1.3 + 90.0, 65.0)) * c3dStreetSeen(0.6, pixel);
  color *= 1.0 - 0.2 * stain;
  float rust = smoothstep(0.8, 0.9, c3dStreetCloud(askew * at * 0.6 + 33.0, 67.0)) * c3dStreetSeen(1.0, pixel);
  color = mix(color, color * vec3(1.12, 0.82, 0.58), rust * 0.5);
  // A hand across: the mottle of the cement paste.
  color *= 1.0 + (c3dStreetCloud(at * 11.0, 69.0) - 0.5) * 0.16 * c3dStreetSeen(0.09, pixel);
  // A face that stands (a curb) is grimed toward its foot, where tyres rub it and the gutter splashes.
  float standing = 1.0 - flatness;
  color *= 1.0 - standing * 0.34 * smoothstep(0.35, 0.8, c3dStreetCloud(vec2(at.x + at.y, height * 9.0) * vec2(1.4, 1.0), 71.0));
  c3dStreetLean = vec2(0.0);
  float near = c3dStreetSeen(0.006, pixel);
  if (near > 0.0) {
    // Sand, and here and there a small stone the trowel left at the surface, or the pit where one came out.
    vec2 toward; float own;
    vec2 q = askew * at * 170.0, reach = c3dStreetScatter(q, 73.0, toward, own);
    float shows = step(0.7, own), size = mix(0.2, 0.42, fract(own * 9.1));
    float grain = shows * (1.0 - smoothstep(size * 0.7, size, reach.x));
    float pit = step(own, 0.06) * (1.0 - smoothstep(0.16, 0.26, reach.x));
    float sand = (c3dStreetHash(q * 2.7, 75.0) - 0.5) * c3dStreetSeen(0.0022, pixel);
    color *= 1.0 + near * (sand * 0.2 + grain * (fract(own * 21.0) - 0.45) * 0.7 - pit * 0.5);
    // Brushed with a broom before it set: fine grooves, all one way over a step or two.
    vec2 swept = normalize(mix(vec2(1.0, 0.12), vec2(0.12, 1.0), step(0.5, c3dStreetHash(at * 0.6, 77.0))));
    float broom = cos(dot(at, swept) * 1500.0) * c3dStreetSeen(0.0021, pixel);
    c3dStreetLean = swept * broom * 0.1 * flatness - (toward / max(reach.x, 1e-3)) * askew * pit * near * 0.4;
  }
  c3dStreetRough = clamp(0.9 - 0.12 * stain + (c3dStreetCloud(at * 3.1, 79.0) - 0.5) * 0.1, 0.5, 1.0);
  return color;
}
/**
 * Paint on a road at a place. \`share\` is how far across its stripe the place is (0 and 1 its edges; where the mesh
 * does not say, the stripe has no edges here). The paint is worn the more, the further its colour has gone toward
 * the road's.
 */
vec3 c3dStreetPaint(vec3 base, float share, vec2 at, float pixel) {
  float top;
  vec3 under = c3dStreetAsphalt(vec3(${UNDER_PAINT.map(c => c.toFixed(4)).join(', ')}), at, pixel, top);
  float underRough = c3dStreetRough;
  // How worn: a stripe is older in one stretch than the next, and wears where wheels cross it.
  float bright = max(base.r, max(base.g, base.b));
  float worn = clamp(0.34 + 1.5 * (1.0 - smoothstep(0.2, 0.7, bright)) + (c3dStreetCloud(at * 0.4 + 8.0, 81.0) - 0.5) * 0.7 + (c3dStreetCloud(at * 2.3, 83.0) - 0.5) * 0.35, 0.0, 1.0);
  // The paint comes off the tops of the stones first and stays in the gaps between them.
  float gone = smoothstep(1.02 - worn * 0.95, 1.2 - worn * 0.9, top + (c3dStreetCloud(at * 23.0, 85.0) - 0.5) * 0.5);
  // Further off, worn paint is the road showing through it.
  gone = mix(worn * worn * 0.55, gone, c3dStreetSeen(0.011, pixel));
  // Its edges are not a ruled line: they waver by a few millimetres and chips have come out of them.
  vec2 px = c3dStreetAcross.xy, py = c3dStreetAcross.zw;
  float dx = c3dStreetShares.x, dy = c3dStreetShares.y, det = px.x * py.y - py.x * px.y;
  if (abs(det) > 1e-12 && abs(dx) + abs(dy) > 1e-7) {
    vec2 slope = vec2(dx * py.y - dy * px.y, dy * px.x - dx * py.x) / det;
    float edge = min(share, 1.0 - share) / max(length(slope), 1e-4);
    float ragged = 0.003 + 0.007 * c3dStreetCloud(at * 26.0, 87.0) + worn * 0.03 * smoothstep(0.55, 0.8, c3dStreetCloud(at * 6.0 + 2.0, 89.0));
    gone = max(gone, (1.0 - smoothstep(ragged, ragged + 0.002 + pixel, edge)) * c3dStreetSeen(0.05, pixel));
  }
  // Paint that has lain for years is duller and dirtier than new, and takes the grain of the road under it.
  vec3 paint = base * (1.0 - 0.18 * worn) * (0.9 + 0.2 * top) * (1.0 + (c3dStreetCloud(at * 3.0 + 50.0, 91.0) - 0.5) * 0.22);
  c3dStreetRough = mix(mix(0.55, 0.8, worn), underRough, gone);
  c3dStreetBeads = (1.0 - gone) * (1.0 - 0.6 * worn);
  c3dStreetLean *= mix(0.5, 1.0, gone);
  return mix(paint, under, gone);
}`;

/** In the colour of a surface: what the ground of a street is here. It replaces the colour worked out for a plain surface. */
const color = /* glsl */`
          c3dStreetTar = step(11.5, c3dDetailFinish) * step(c3dDetailFinish, 12.5);
          c3dStreetConcrete = step(12.5, c3dDetailFinish) * step(c3dDetailFinish, 13.5);
          c3dStreetLine = step(13.9, c3dDetailFinish) * step(c3dDetailFinish, 14.95);
          float c3dStreetShare = clamp((c3dDetailFinish - 14.0) / 0.9, 0.0, 1.0);
          c3dStreetAcross = vec4(dFdx(c3dDetailAt.xz), dFdy(c3dDetailAt.xz));
          c3dStreetShares = vec2(dFdx(c3dStreetShare), dFdy(c3dStreetShare));
          if (c3dStreetTar > 0.5) { float c3dStreetTop; plain = c3dStreetAsphalt(diffuseColor.rgb, c3dDetailAt.xz, pixel, c3dStreetTop); }
          else if (c3dStreetConcrete > 0.5) plain = c3dStreetPaved(diffuseColor.rgb, abs(c3dDetailFacing.y) > 0.7 ? c3dDetailAt.xz : flat2, c3dDetailAt.y, smoothstep(0.5, 0.9, abs(c3dDetailFacing.y)), pixel);
          else if (c3dStreetLine > 0.5) plain = c3dStreetPaint(diffuseColor.rgb, c3dStreetShare, c3dDetailAt.xz, pixel);
          // (What is wet, and where water stands, goes by the road as before.)
          c3dDetailTar = max(c3dDetailTar * step(c3dDetailFinish, 11.5), c3dStreetTar);`;

/** In the roughness of a surface. */
const roughness = /* glsl */`
        if (c3dStreetTar + c3dStreetConcrete + c3dStreetLine > 0.5) roughnessFactor = c3dStreetRough;`;

/** In the normal of a surface, after the grain every surface has: the street's own lean, given in the world. */
const normal = /* glsl */`
        if (c3dStreetTar + c3dStreetConcrete + c3dStreetLine > 0.5) {
          vec3 c3dStreetBent = normal + (viewMatrix * vec4(c3dStreetLean.x, 0.0, c3dStreetLean.y, 0.0)).xyz;
          float c3dStreetLong = dot(c3dStreetBent, c3dStreetBent);
          if (c3dStreetLong > 1e-12) normal = c3dStreetBent * inversesqrt(c3dStreetLong);
        }`;

/** Where a lamp's light is counted: the beads in road paint send some of it back the way it came. */
const beads = /* glsl */`
          if (c3dStreetBeads > 0.0 && c3dStreetLamp > 0.0) reflectedLight.directSpecular += lit.color * saturate(dot(geometryNormal, lit.direction)) * c3dStreetBeads * ${BEAD_RETURN.toFixed(2)} * pow(saturate(dot(geometryViewDir, lit.direction)), ${BEAD_NARROW.toFixed(1)});`;

export const streetGround = { declarations, color, roughness, normal, beads };
