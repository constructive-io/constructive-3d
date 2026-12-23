/**
 * A number for each square of a grid, the same wherever a picture is drawn.
 *
 * Clouds, patches of fog, the grain of a road and the lit and unlit leaves of a crown are all made of noise, and
 * noise is made of one number from 0 to 1 for each square of a grid. The usual way to get it in a shader is the
 * sine of a large number, of which only the last digits are kept: but how those digits come out is left to whoever
 * made the graphics card, and no two agree. The same scene then had its clouds in one place drawn in software and
 * in another on a graphics card, so a street was under a cloud's shadow in one picture and in the sun in the next.
 *
 * Whole numbers have no such freedom: adding, multiplying and shifting them comes out the same everywhere. So the
 * number of a square is worked out from the square's own whole coordinates, and the noise built on it is the same
 * noise in every renderer.
 */

const MULTIPLY = 1664525, ADD = 1013904223;

/**
 * The shader's part. It defines `<name>Bits(uvec3)`, thirty-two mixed bits for three whole numbers, and
 * `<name>Unit(uvec3)`, a number from 0 to 1 (never 1) of them. A shader that is put together of several parts
 * gives each its own name.
 */
export const gridNumberShader = (name: string): string => /* glsl */ `
highp uint ${name}Bits(highp uvec3 v) {
  v = v * ${MULTIPLY}u + ${ADD}u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v.x ^ v.y ^ v.z;
}
float ${name}Unit(highp uvec3 v) { return float(${name}Bits(v) >> 8u) * (1.0 / 16777216.0); }
`;

/** The same number worked out here, for whole `x`, `y` and `z` (negative ones too): what `<name>Unit(uvec3(x, y, z))` gives in a shader. */
export function gridNumber(x: number, y: number, z = 0): number {
  let a = (Math.imul(x, MULTIPLY) + ADD) | 0, b = (Math.imul(y, MULTIPLY) + ADD) | 0, c = (Math.imul(z, MULTIPLY) + ADD) | 0;
  const round = (): void => {
    a = (a + Math.imul(b, c)) | 0;
    b = (b + Math.imul(c, a)) | 0;
    c = (c + Math.imul(a, b)) | 0;
  };
  round();
  a ^= a >>> 16; b ^= b >>> 16; c ^= c >>> 16;
  round();
  return ((a ^ b ^ c) >>> 8) / 16777216;
}
