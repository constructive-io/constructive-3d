import { readPointAttribute, readPoints } from './attributes.js';
import { isRecord, matches } from './contexts.js';
import { direction, length, normalize, point } from './math.js';
import { type ContextValue, fail, type LightSnapshot, type Matrix4, type Vec3 } from './types.js';
import { lampChance, lampsOn, lampVaried } from './world.js';

function isColor(value: unknown): value is Vec3 {
  return matches(value, 'vector3') && (value as Vec3).every(component => component >= 0 && component <= 1);
}

/**
 * Where the level line of a dipped beam (a spot with `pattern` `dipped`) is: this share of the way from the axis of
 * its cone to the top of it, as tangents. Whoever aims a dipped lamp tips its axis down by
 * `atan(DIPPED_CUT * tan(cone))` and a little more, and nothing of the beam goes higher than level.
 */
export const DIPPED_CUT = 0.3;

/**
 * Lights stood at places. A place has what the light has, and may say what its own light is, which is how a
 * thing that is lit (a street lamp, a headlight, a porch light) carries its light with it: `color` and
 * `intensity`; `kind`, `point` or `spot`; `aim`, the way a spot points, which is turned with the place when it is
 * copied and with whatever the light stands in; `cone` and `penumbra`, a spot's; `range`; and `shadow`, 1 for a
 * light that casts shadows and 0 for one that casts none, whatever the light says. What a place says is used, and the light's own for the rest.
 * A place that says `dusk` 1 is a lamp that comes on at dusk and goes off at dawn: its light is multiplied by `lamps`, how
 * far such lamps are on. Each comes on at its own moment by where it stands, unless it says its `chance` (0 among
 * the first, 1 among the last): a car's lamps are switched by the car, and do not go by the street it is driving down.
 * A place may say `vary` (0 to 1): how far its lamp is unlike its fellows, as the lamps of a street are (`lampVaried`).
 * And `bounce` (0 to 1): how much of the light it gives the ground the ground gives back to what is near.
 * And `wide` (units, a spot's): how wide the lantern is. A shadow it casts is sharp where it touches what casts it and
 * softer the further it falls from it, as a shadow under a lantern is and one under a pinpoint is not.
 */
export function instancePointLights(points: unknown, light: LightSnapshot, world: Matrix4, path: string, sun?: number): LightSnapshot[] {
  const invalid = (error: string) => fail('invalid-light-points', path + ': ' + error);
  if (light.kind !== 'point' && light.kind !== 'spot') return invalid('only point and spot lights can be instanced');
  return readPoints(points, invalid).map((sample, index) => {
    const said = (name: string) => readPointAttribute(sample, name), bad = (error: string) => invalid('point ' + index + ': ' + error);
    const number = (name: string, least: number, most: number): number | undefined => {
      const value = said(name);
      if (value === undefined) return undefined;
      return typeof value === 'number' && value >= least && value <= most ? value : bad(name + ' must be from ' + least + ' to ' + most);
    };
    const pointColor = said('color'), pointIntensity = said('intensity'), pointKind = said('kind'), aim = said('aim');
    const color = pointColor === undefined ? light.color : isColor(pointColor) ? pointColor : bad('color must be linear RGB in [0, 1]');
    const lit = pointIntensity === undefined ? light.intensity : pointIntensity, dusk = number('dusk', 0, 1) ?? 0, chance = number('chance', 0, 1);
    const position = point(world, sample.position);
    // A lamp that comes on at dusk (`dusk`) is as far on as the sun is down, each at its own moment by where it stands.
    const lamps = dusk > 0 && sun !== undefined && position.every(Number.isFinite) ? lampsOn(sun, chance ?? lampChance(position[0], position[2])) : 1;
    const intensity = typeof lit === 'number' ? lit * (1 - dusk * (1 - lamps)) : lit;
    if (typeof intensity !== 'number' || !Number.isFinite(intensity) || intensity < 0) return bad('intensity must be finite and nonnegative');
    if (!position.every(Number.isFinite)) return bad('transformed position must be finite');
    if (pointKind !== undefined && pointKind !== 'point' && pointKind !== 'spot') return bad('kind must be point or spot');
    if (aim !== undefined && !(matches(aim, 'vector3') && length(aim as Vec3) > 0)) return bad('aim must be a direction');
    const kind = pointKind === 'point' || pointKind === 'spot' ? pointKind : light.kind, cone = number('cone', 0, 90), penumbra = number('penumbra', 0, 1), range = number('range', 0, Infinity);
    const shadow = number('shadow', 0, 1), pattern = said('pattern'), eye = number('eye', 0, 1), vary = number('vary', 0, 1), bounce = number('bounce', 0, 1), wide = number('wide', 0, 10);
    // No two lamps of a street are quite alike: each is a little brighter or duller and warmer or cooler, by where it stands.
    const [varied, tint] = vary && isColor(color) ? lampVaried(position[0], position[2], vary) : [1, [1, 1, 1] as const];
    if (pattern !== undefined && pattern !== 'dipped') return bad('pattern must be dipped');
    return {
      ...light, kind, position, color: vary && isColor(color) ? [Math.min(1, color[0] * tint[0]), Math.min(1, color[1] * tint[1]), Math.min(1, color[2] * tint[2])] as typeof color : color, intensity: intensity * varied,
      ...(aim !== undefined && { direction: normalize(direction(world, aim as Vec3)) }),
      ...(cone !== undefined && { coneAngle: cone }), ...(penumbra !== undefined && { penumbra }), ...(range !== undefined && { range }),
      ...(shadow !== undefined && light.shadow && { shadow: { ...light.shadow, enabled: shadow >= 0.5 } }),
      ...(pattern === 'dipped' && kind === 'spot' && { pattern }), ...(eye !== undefined && { eye }), ...(bounce !== undefined && bounce > 0 && { bounce }),
      ...(wide !== undefined && wide > 0 && kind === 'spot' && { wide }),
    };
  });
}

export function tintMesh(mesh: unknown, points: unknown, radius: number, baseColor: unknown, path: string): ContextValue {
  const invalid = (error: string) => fail('invalid-point-tint', path + ': ' + error);
  if (!isRecord(mesh) || mesh.primitive !== 'mesh' || !Array.isArray(mesh.positions)
      || mesh.positions.length < 9 || mesh.positions.length % 3 || !mesh.positions.every(Number.isFinite)) {
    return invalid('geometry must be a mesh with finite XYZ positions');
  }
  if (!Number.isFinite(radius) || radius <= 0) return invalid('radius must be positive and finite');
  if (!isColor(baseColor)) return invalid('baseColor must be linear RGB in [0, 1]');
  const samples = readPoints(points, invalid).map((sample, index) => {
    const color = readPointAttribute(sample, 'color');
    if (!isColor(color)) return invalid('point ' + index + ': color must be linear RGB in [0, 1]');
    return { position: sample.position, color };
  });
  const colors: number[] = [];
  const positions = mesh.positions as number[];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i], y = positions[i + 1], z = positions[i + 2];
    let r = 0, g = 0, b = 0, total = 0;
    for (const { position: [px, py, pz], color } of samples) {
      const weight = Math.max(0, 1 - Math.hypot(px - x, py - y, pz - z) / radius);
      r += weight * color[0];
      g += weight * color[1];
      b += weight * color[2];
      total += weight;
    }
    const base = Math.max(0, 1 - total), denominator = Math.max(1, total);
    colors.push(r / denominator + base * baseColor[0], g / denominator + base * baseColor[1],
      b / denominator + base * baseColor[2]);
  }
  return { ...mesh, colors } as ContextValue;
}
