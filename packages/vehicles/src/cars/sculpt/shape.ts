// The shape of a sculpted body, as curves along the car. A body is described the way a car is drawn: a side view
// (the line of its shoulders, the line down the middle of its bonnet and boot, and its underside), a plan (how wide
// it is at each station, narrowing to its ends), and a section at every station that joins them (a wall that tucks
// under at the sill and leans in toward the shoulder, a turn over the shoulder, and a crowned top). Both ends are
// turned through a quarter circle in plan and in side view at once, so a nose is rounded the way a pressed panel is.
import { type P } from '@constructive-3d/kit';

import { type Body, carAxles, type Spec } from '../build.js';
import { clamp, mix, through, turn } from './surface.js';

/** One station of the body: the right half of its section from the sill up and over to the middle, and what it was drawn from. */
export interface Section {
  z: number;
  /** [x, y] from the lowest point of the wall to the middle of the top, or to the edge of an opening in it. */
  points: P[];
  /** How many of the points are on the wall, before the turn over the shoulder. */
  wall: number;
  /** How many are on the wall and the turn together: the rest are the top. */
  turned: number;
  half: number; bottom: number; shoulder: number; centre: number; waist: number;
}

export interface Shape {
  b: Body; spec: Spec;
  L: number; W: number; lift: number; y0: number; hood: number; belt: number; deck: number; top: number;
  zR: number; zF: number; zr0: number; zr1: number; zf1: number; zf0: number;
  frontZ: number; rearZs: number[]; r: number;
  crown: number; open: boolean; truck: boolean; bed: boolean; clear: boolean;
  /** A bus, and where its body ends and its bonnet begins. */
  coach: boolean; zCowl: number;
  /** Where a truck's cab ends and its frame begins. */
  zCab: number;
  /** How far from each end the body begins to turn in. */
  cF: number; cR: number;
  half: (z: number) => number; shoulder: (z: number) => number; centre: (z: number) => number; bottom: (z: number) => number;
  /** How high the body is cut away over a wheel at a station, or nothing. */
  arch: (z: number) => number;
  archRadius: (axle: number) => number;
  /** The wheels that stand in the body, each an axle and the radius of its wheel. */
  axles: { z: number; r: number; width: number; steer: boolean }[];
  section: (z: number, low?: number, open?: number) => Section;
  /** How far out the wall is at a height. */
  wallX: (z: number, y: number) => number;
  /** How high the top is, a way out from the middle. */
  topY: (z: number, x: number) => number;
  /** The half-width, front and back of the cabin's glass at a share `v` of its height: 0 at the belt, 1 where the roof begins to turn. */
  ring: (v: number) => { a: number; zf: number; zr: number; y: number };
  /** The exponent of the cabin's plan: the higher, the squarer its corners. */
  plan: number;
  railY: number;
  /** Where a point of the body is once the line under its glass is sloped: itself, where there is no wedge. */
  warp: (p: P) => P;
  /** How far the roof turns in above the glass, and how far it rises in its middle. */
  roofRound: number; roofCrown: number;
}

/**
 * How the wall and the top are shared out among the points of a section. Some of them stand close together in
 * fours: a line that runs along the body (where a bumper meets it, where a bonnet shuts) is a groove between the
 * middle two, sunk where the line is and level with the rest where it is not.
 */
const WALL = [0, 0.075, 0.2, 0.35, 0.354, 0.362, 0.366, 0.48, 0.6, 0.72, 0.8, 0.835, 0.92, 1], TURN = [0.2, 0.4, 0.6, 0.8], TOP = [0, 0.09, 0.093, 0.099, 0.102, 0.3, 0.5, 0.72, 0.88, 1];
/** Which points of a section those are: the two in the floor of the groove where a bumper ends, the same for the edge of a bonnet, and the one a line along the shoulder stands out at. */
/** Between which rails of the wall a lamp is let into the corner of the body: a block of a lamp, or a slim one. */
export const LAMP_RAILS = { block: [8, 12], slim: [9, 11] };
export const RAILS = { bumper: [4, 5], lid: [WALL.length + TURN.length + 2, WALL.length + TURN.length + 3], line: 10 };

export function shapeOf(spec: Spec): Shape {
  const b = spec.body, L = b.lengthM, W = b.widthM / 2, lift = spec.rideHeightM, sculpt = b.sculpt;
  const y0 = Math.max(0.06, b.clearanceM + lift), hood = b.hoodM + lift, belt = b.beltM + lift, deck = b.deckM + lift, top = b.heightM + lift;
  const zR = -L / 2, zF = L / 2, at = (share: number): number => zR + share * L;
  const zr0 = at(b.cabin.rearBase), zr1 = at(b.cabin.rearTop), zf1 = at(b.cabin.frontTop), zf0 = at(b.cabin.frontBase);
  const r = b.wheelRadiusM, [frontZ, rearZ] = carAxles(b), crown = sculpt.crown;
  const open = b.windows === 'open', truck = (spec.load ?? 'none') !== 'none', bed = !!b.bed && !truck, clear = !!spec.clear;
  const rearScale = b.rearWheelScale ?? 1, rr = r * rearScale, gap = rr + 0.07;
  const rearZs = (b.rearAxles ?? 1) >= 2 ? [rearZ + gap, rearZ - gap] : [rearZ];
  const zCab = zr0 - 0.02, frame = W * 0.44;
  const framed = (z: number): boolean => truck && z < zCab;
  // A bus has a bonnet that is narrower and lower than its body, which ends in a wall of its own above it.
  const coach = !!b.coach && !truck, zCowl = zf0 + 0.03, hooded = (z: number): boolean => coach && z > zCowl;

  // An arch stands clear of its tyre by what the wheel needs to rise and to steer: a hand's breadth, not more.
  const archRadius = (radius: number): number => radius * 1.07 + 0.028;
  const cF = clamp(sculpt.corner, 0.05, Math.max(0.08, zF - frontZ - archRadius(r) - 0.06));
  const cR = truck ? 0.02 : clamp(sculpt.corner * 0.85, 0.05, Math.max(0.08, rearZs[rearZs.length - 1] - zR - archRadius(rr) - 0.06));
  const uF = (z: number): number => clamp((z - (zF - cF)) / cF), uR = (z: number): number => clamp((zR + cR - z) / cR);
  const noseW = W * b.noseTaper, tailW = W * b.tailTaper;
  const cwF = Math.min(cF * 0.9, noseW * 0.5), cwR = Math.min(cR * 0.9, tailW * 0.5);
  const tyF = 0.06 + 0.12 * crown, tyR = truck ? 0.01 : 0.05 + 0.1 * crown, rb = 0.05;

  const half = (z: number): number => {
    if (framed(z)) return frame;
    if (coach) return (hooded(z) ? W * b.noseTaper - cwF * turn(uF(z)) : W) - cwR * turn(uR(z));
    const tF = clamp((z - frontZ) / Math.max(0.05, zF - cF - frontZ)), tR = clamp((rearZ - z) / Math.max(0.05, rearZ - zR - cR));
    return W * (1 - (1 - b.noseTaper) * tF * tF - (truck ? 0 : (1 - b.tailTaper) * tR * tR)) - cwF * turn(uF(z)) - (truck ? 0 : cwR * turn(uR(z)));
  };

  // The shoulder runs level under the glass, falls along the bonnet to the nose, and steps to the boot behind.
  const noseLine = Math.min(belt - 0.02, hood - 0.03) - sculpt.fall, rearLine = bed ? deck + 0.1 : deck - (0.02 + 0.03 * crown);
  const line: P[] = [[zr0, belt], [zf0, belt], [Math.max(zf0 + 0.3, zF - cF), noseLine], [zF + 0.3, noseLine - 0.01]];
  if (zr0 - 0.14 > zR + 0.06) line.unshift([zr0 - 0.14, rearLine]);
  line.unshift([zR, rearLine - sculpt.drop]);
  const shoulderLine = through(line);
  const level = (z: number): number => shoulderLine(z) - tyF * turn(uF(z)) - tyR * turn(uR(z));
  // A fender rises over its wheel where the body is low, so that there is always metal above an arch.
  const fenders = (z: number): number => {
    let high = -Infinity;
    for (const [axleZ, radius] of [[frontZ, r], ...rearZs.map(one => [one, rr])]) {
      const reach = archRadius(radius), away = (z - axleZ) / (reach * 1.5);
      if (Math.abs(away) < 1.6) high = Math.max(high, radius + reach + 0.085 - 0.5 * reach * away * away);
    }
    return high;
  };
  const hoodLine = through([[zCowl, hood], [zF - cF, hood - sculpt.fall], [zF + 0.3, hood - sculpt.fall - 0.01]]);
  const shoulder = (z: number): number => {
    if (framed(z)) return deck;
    if (coach) return (hooded(z) ? hoodLine(z) - tyF * turn(uF(z)) : belt) - tyR * turn(uR(z));
    const flat = level(z), bump = Math.min(fenders(z), flat + 0.5) - (tyF * turn(uF(z)) + tyR * turn(uR(z)));
    return Number.isFinite(bump) ? 0.5 * (flat + bump + Math.sqrt((flat - bump) ** 2 + 0.0012)) : flat;
  };

  const bow = sculpt.bow ?? 0, hoodCrown = Math.max(0, 0.025 + 0.045 * crown + bow), deckCrown = bed ? 0 : Math.max(0, 0.02 + 0.03 * crown + bow * 0.7);
  const rise = through([[zR, deckCrown * 0.7], [Math.min(zr0 - 0.15, zR + 0.3), deckCrown], [zr0, 0.012], [zf0, 0.012], [(zf0 + zF) / 2, hoodCrown], [zF, hoodCrown * 0.7]]);
  const centre = (z: number): number => framed(z) ? deck : coach ? shoulder(z) + (hooded(z) ? hoodCrown * (1 - 0.5 * turn(uF(z))) : 0.012) : level(z) + rise(z) * (1 - 0.5 * Math.max(turn(uF(z)), turn(uR(z))));

  const bottom = (z: number): number => {
    if (framed(z)) return Math.max(y0, deck - 0.24);
    if (coach) return y0 + (hooded(z) ? 0.06 : 0) + rb * (turn(uF(z)) + turn(uR(z)));
    const sF = clamp((z - frontZ - r) / Math.max(0.05, zF - frontZ - r)), sR = clamp((rearZs[rearZs.length - 1] - rr - z) / Math.max(0.05, rearZs[rearZs.length - 1] - rr - zR));
    return y0 + 0.06 * sF * sF + 0.08 * sR * sR + rb * (turn(uF(z)) + turn(uR(z)));
  };

  const track = (width: number): number => b.widthM / 2 - width / 2 + (b.wheelOutsetM ?? 0.03);
  const axles = [{ z: frontZ, r, width: b.wheelWidthM, steer: true }, ...rearZs.map(z => ({ z, r: rr, width: b.wheelWidthM * rearScale, steer: false }))];
  const arch = (z: number): number => {
    let high = -Infinity;
    for (const axle of axles) {
      const reach = archRadius(axle.r), away = Math.abs(z - axle.z);
      // A wheel that stands outside a narrow frame has nothing over it to cut.
      if (away < reach && track(axle.width) - axle.width / 2 < half(axle.z)) high = Math.max(high, axle.r + Math.sqrt(reach * reach - away * away));
    }
    return high;
  };

  const numbers = (z: number) => {
    const hw = half(z), ys = shoulder(z), yb = Math.min(bottom(z), ys - 0.12), box = framed(z);
    const upright = coach && !hooded(z), waist = yb + 0.45 * (ys - yb), tuck = box ? 0 : Math.min(hw * 0.3, (upright ? 0.012 : 0.035) + 0.05 * crown), lean = box || upright ? 0 : 0.008 + 0.035 * crown;
    const round = box || upright ? 0.012 : Math.min(Math.max(0.012, 0.03 + 0.14 * crown + (sculpt.shoulder ?? 0)), 0.42 * (ys - waist), 0.36 * hw);
    return { hw, ys, yb, waist, tuck, lean, round, cr: centre(z) - ys };
  };
  const wallAt = ({ hw, ys, yb, waist, tuck, lean }: ReturnType<typeof numbers>, y: number): number =>
    y < waist ? hw - tuck * ((waist - y) / Math.max(1e-6, waist - yb)) ** 2 : hw - lean * ((y - waist) / Math.max(1e-6, ys - waist)) ** 2;
  // The top is crowned; where the fenders stand higher than the middle, it is level between them and rises to each.
  const topAt = ({ hw, ys, lean, cr }: ReturnType<typeof numbers>, x: number): number => ys + cr * (1 - (x / Math.max(1e-6, hw - lean)) ** (cr < 0 ? 4 : 2));

  const section = (z: number, low = -Infinity, opening = 0): Section => {
    const n = numbers(z), { ys, yb, waist, lean, round, cr } = n, corner = n.hw - lean, box = framed(z);
    // The turn over the shoulder: from a point on the wall to a point on the top, bent toward where their tangents meet.
    const yA = ys - round, A: P = [wallAt(n, yA), yA], xC = corner - round, C: P = [xC, topAt(n, xC)];
    const slopeA = -2 * lean * (yA - waist) / Math.max(1e-6, ys - waist) ** 2, slopeC = cr < 0 ? -4 * cr * xC ** 3 / Math.max(1e-6, corner) ** 4 : -2 * cr * xC / Math.max(1e-6, corner) ** 2;
    // A + p (slopeA, 1) = C + q (1, slopeC)
    const p = ((C[1] - A[1]) - slopeC * (C[0] - A[0])) / (1 - slopeC * slopeA), B: P = [A[0] + p * slopeA, A[1] + p];
    const from = clamp(Math.max(yb, low), yb, yA - 0.02), points: P[] = [];
    // A line along the shoulder: the wall stands out a little under it, and the light breaks there. It dies away toward each end.
    // The rails of the wall keep their own heights along the body. Over a wheel the arch pushes up the ones it
    // reaches, close under one another along its edge, and the rest run on level: so a line along the wall stays level.
    const floor = clamp(yb, yb, yA - 0.02), step = Math.min(0.003, (yA - from) / (2 * WALL.length));
    const line = box || coach ? 0 : 0.0055 * (1 - Math.max(turn(uF(z)), turn(uR(z)))) * clamp((mix(floor, yA, WALL[RAILS.line - 1]) - from) / 0.06);
    WALL.forEach((f, i) => { const y = Math.max(mix(floor, yA, f), from + i * step); points.push([wallAt(n, y) + (i === RAILS.line ? line : i === RAILS.line - 1 ? line * 0.6 : 0), y]); });
    for (const t of TURN) points.push([(1 - t) ** 2 * A[0] + 2 * t * (1 - t) * B[0] + t * t * C[0], (1 - t) ** 2 * A[1] + 2 * t * (1 - t) * B[1] + t * t * C[1]]);
    const edge = clamp(opening, 0, xC - 0.01);
    for (const g of TOP) { const x = mix(xC, edge, g); points.push([x, topAt(n, x)]); }
    return { z, points, wall: WALL.length, turned: WALL.length + TURN.length, half: n.hw, bottom: yb, shoulder: ys, centre: ys + cr, waist };
  };

  // The cabin: rings of glass and pillar that narrow as they rise, the windscreen and the back window leaning in.
  const roofRound = 0.06 + 0.07 * crown + (sculpt.dome ?? 0), roofCrown = 0.025 + 0.03 * crown + (sculpt.dome ?? 0) * 0.25, railY = open ? top : top - roofCrown - roofRound;
  // The walls of a bus go straight up into its glass; a car's glass stands in from its shoulders.
  const a0 = coach ? W - 0.014 : half((zr0 + zf0) / 2) * 0.93 - 0.01, a1 = coach ? W * b.roofInset - 0.014 : W * b.roofInset * 0.93;
  const back = b.cabin.fastback
    ? through([[0, zr0], [b.cabin.fastback[0][1], at(b.cabin.fastback[0][0])], [1, at(b.cabin.fastback[1][0])]])
    : (v: number): number => zr0 + (zr1 - zr0) * Math.sign(v) * Math.abs(v) ** 0.88;
  const ring = (v: number) => ({ a: mix(a0, a1, v), zf: zf0 + (zf1 - zf0) * Math.sign(v) * Math.abs(v) ** 0.92, zr: back(v), y: mix(belt, railY, v) });

  // A wedge: the line under the glass rises toward the back. The whole body between the tops of its wheels and
  // its roof is sheared with it, so that the glass, the doors and what is fitted to them stay together.
  const wedge = truck || coach ? 0 : sculpt.wedge ?? 0, zMid = (zr0 + zf0) / 2, lowY = Math.min(2 * r + 0.05, belt - 0.2);
  const warp = (p: P): P => {
    if (!wedge) return p;
    const share = p[1] <= lowY ? 0 : p[1] <= belt ? (p[1] - lowY) / (belt - lowY) : clamp((railY - p[1]) / Math.max(1e-6, railY - belt));
    return [p[0], p[1] - wedge * (clamp(p[2], zr0 - 0.2, zf0 + 0.2) - zMid) * share * share * (3 - 2 * share), p[2]];
  };

  return {
    b, spec, L, W, lift, y0, hood, belt, deck, top, zR, zF, zr0, zr1, zf1, zf0, frontZ, rearZs, r, crown, open, truck, bed, clear, zCab, cF, cR, coach, zCowl,
    half, shoulder, centre, bottom, arch, archRadius, axles, section,
    warp, wallX: (z, y) => wallAt(numbers(z), y), topY: (z, x) => topAt(numbers(z), x), ring, plan: coach ? 9 : 4.6, railY, roofRound, roofCrown,
  };
}
