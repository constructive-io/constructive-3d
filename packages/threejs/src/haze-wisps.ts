import { gridNumber, gridNumberShader } from './grid-number.js';

/**
 * Fog in a street is not one grey. It goes by in shreds a few units across, thick and thin, that the air carries
 * along and that change as they go: what is seen where a lamp lights them, and as a veil that is never quite the
 * same over the far end of the street (`world haze wisps`). They are in the air, at a place and a height, and not
 * on the picture: a near one goes by fast and a far one slowly, and an eye that moves goes among them.
 *
 * A wisp is `HAZE_WISP` units across and `HAZE_WISP_FLAT` times as wide as it is tall, with lesser shreds
 * `HAZE_WISP_FINE` to the one. The fog in one is from `HAZE_WISP_LEAST` of what the fog is over all to as much
 * again over it, and 1 over all. They go with the air as the fog's patches do, and rise through it as they go
 * (`HAZE_WISP_CHURN` units a second), which is how they change.
 */
export const HAZE_WISP = 6, HAZE_WISP_FLAT = 2, HAZE_WISP_FINE = 2.6, HAZE_WISP_LEAST = 0.2, HAZE_WISP_CHURN = 0.12;
/**
 * Along a line of sight the wisps are looked at in `HAZE_WISP_PLACES` places in the first `HAZE_WISP_REACH` units:
 * as far as the eye sees into a fog, which is where the veil over a street is made.
 */
export const HAZE_WISP_REACH = 48, HAZE_WISP_PLACES = 5;

const smooth = (t: number): number => t * t * (3 - 2 * t);

/** A number from 0 to 1 at a place, the same wherever it is worked out: the numbers of the whole places about it (`gridNumber`), smoothed between. */
export function hazeWispNoise(x: number, y: number, z: number): number {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), u = smooth(x - i), v = smooth(y - j), w = smooth(z - k);
  const at = (a: number, b: number, c: number): number => gridNumber(i + a, j + b, k + c);
  const low = (at(0, 0, 0) * (1 - u) + at(1, 0, 0) * u) * (1 - v) + (at(0, 1, 0) * (1 - u) + at(1, 1, 0) * u) * v;
  const high = (at(0, 0, 1) * (1 - u) + at(1, 0, 1) * u) * (1 - v) + (at(0, 1, 1) * (1 - u) + at(1, 1, 1) * u) * v;
  return low * (1 - w) + high * w;
}

/** How thick the fog is at a place and a time beside what it is over all: its wisps. `drift` is how far the air carries them each second, along x and z. */
export function hazeWispAt(at: readonly [number, number, number], time: number, drift: readonly [number, number]): number {
  const x = (at[0] + drift[0] * time) / HAZE_WISP, y = (at[1] + HAZE_WISP_CHURN * time) * HAZE_WISP_FLAT / HAZE_WISP, z = (at[2] + drift[1] * time) / HAZE_WISP;
  // (The lesser shreds are turned beside the greater, so that neither lies along the other's rows.)
  const n = 0.62 * hazeWispNoise(x, y, z) + 0.38 * hazeWispNoise((0.8 * x - 0.6 * z) * HAZE_WISP_FINE + 19, y * HAZE_WISP_FINE + 19, (0.6 * x + 0.8 * z) * HAZE_WISP_FINE + 19);
  const t = Math.min(Math.max((n - 0.3) / 0.4, 0), 1);
  return HAZE_WISP_LEAST + (2 - 2 * HAZE_WISP_LEAST) * smooth(t);
}

const f = (value: number): string => Number.isInteger(value) ? value.toFixed(1) : String(value);

/**
 * The shader's part: `hazeWispAt(at, time)`, as `hazeWispAt` here, and `hazeWispsAlong(eye, way, far, wisps)`, the
 * mean of it at the places a line of sight is looked at. `wisps` is how much of them there is, 0 to 1, and the
 * scene's time. With none it is 1 and nothing is worked out.
 */
export const hazeWispsShader = (drift: readonly [number, number]): string => /* glsl */ `
${gridNumberShader('hazeWisp')}
float hazeWispHash(vec3 p) { highp ivec3 cell = ivec3(floor(p + 0.5)); return hazeWispUnit(uvec3(cell)); }
float hazeWispNoise(vec3 p) {
  vec3 i = floor(p), t = fract(p);
  t = t * t * (3.0 - 2.0 * t);
  float low = mix(mix(hazeWispHash(i), hazeWispHash(i + vec3(1.0, 0.0, 0.0)), t.x), mix(hazeWispHash(i + vec3(0.0, 1.0, 0.0)), hazeWispHash(i + vec3(1.0, 1.0, 0.0)), t.x), t.y);
  float high = mix(mix(hazeWispHash(i + vec3(0.0, 0.0, 1.0)), hazeWispHash(i + vec3(1.0, 0.0, 1.0)), t.x), mix(hazeWispHash(i + vec3(0.0, 1.0, 1.0)), hazeWispHash(i + vec3(1.0, 1.0, 1.0)), t.x), t.y);
  return mix(low, high, t.z);
}
float hazeWispAt(vec3 at, float time) {
  vec3 p = vec3(at.x + ${f(drift[0])} * time, (at.y + ${f(HAZE_WISP_CHURN)} * time) * ${f(HAZE_WISP_FLAT)}, at.z + ${f(drift[1])} * time) / ${f(HAZE_WISP)};
  float n = 0.62 * hazeWispNoise(p) + 0.38 * hazeWispNoise(vec3(0.8 * p.x - 0.6 * p.z, p.y, 0.6 * p.x + 0.8 * p.z) * ${f(HAZE_WISP_FINE)} + 19.0);
  return ${f(HAZE_WISP_LEAST)} + ${f(2 - 2 * HAZE_WISP_LEAST)} * smoothstep(0.3, 0.7, n);
}
float hazeWispsAlong(vec3 eye, vec3 way, float far, vec2 wisps) {
  if (wisps.x <= 0.0) return 1.0;
  float near = min(far, ${f(HAZE_WISP_REACH)}), sum = 0.0;
  for (int i = 0; i < ${HAZE_WISP_PLACES}; i++) sum += hazeWispAt(eye + way * near * (float(i) + 0.5) / ${HAZE_WISP_PLACES}.0, wisps.y);
  return mix(1.0, sum / ${HAZE_WISP_PLACES}.0, wisps.x);
}
`;
