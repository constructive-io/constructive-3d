// A wheel, built of the parts a real one is made of: a tyre, a rim, a face (spokes, a pressed disc, a cover or
// wires), a hub with its nuts, and a brake behind it. Each is made the way it is made in a factory. What is turned
// on a lathe is a profile turned about the axle. What repeats round the wheel (spokes, nuts, holes, the blocks of
// the tread) is one of them made and set round it. A spoke is a strip swept along a path, and the path is drawn by
// a small rule that can branch, so a spoke that splits in two, and a lattice of them, are the same thing as a plain one.
//
// The wheel is built about its own middle: the axle is x, and its outer face looks toward +x.
import { type P, type Solid, strut } from '@constructive-3d/kit';

import { clamp, mix, type Paint, sheet, type Smooth, smooth, tri, turned } from '../cars/sculpt/surface.js';

export interface WheelSpec {
  /** To the tread, and across the tyre. */
  radius: number; width: number;
  /** The radius of the rim, where the tyre sits on it. */
  rim: number;
  /** How far in from the lip of the rim its face is set, and how far the hub stands out of that face (or, less than 0, in). */
  dish: number; offset: number;
  /** How round the wall of the tyre is: 0 upright, 1 a balloon. */
  sidewall: number;
  face: 'spokes' | 'disc' | 'cover' | 'wire';
  /** The colour slot its face is painted in. */
  metal: string;
  spokes: number;
  /** How far a spoke leans from straight out, and how far a branch turns from the spoke it leaves, in degrees. */
  twist: number; fork: number;
  /** How wide a spoke is at the hub, as a share of the rim's radius. */
  spokeWidth: number;
  /** The path of one spoke: `F` a step outward, `+` and `-` a turn by `fork`, `[` and `]` a branch. `rule` is written in place of every `F`, `branching` times. */
  spoke: string; rule: string; branching: number;
  /** Holes round a pressed disc. */
  holes: number;
  /** The radius of the cap over the middle, as a share of the rim's radius. */
  cap: number;
  bolts: number;
  /** The radius of the circle the nuts stand on. */
  boltCircle: number;
  tread: 'road' | 'rib' | 'block' | 'slick';
  treadDepth: number;
  /** A white band on the wall of the tyre, as a share of the wall. */
  whitewall: number;
  brake: 'disc' | 'drilled' | 'drum' | 'none';
  /** The radius of the brake, as a share of the rim's radius. */
  rotor: number;
  /** A second wheel beside it, inboard. */
  twin: boolean;
  /** How worn the tyre is: 0 new, 1 bald. */
  wear: number;
  /** How far it has rolled round, in degrees. */
  roll: number;
  /** How much the car's weight flattens the tyre where it meets the road: 0 not at all, 1 a soft tyre. */
  squash?: number;
  /** A stripe of chalk across the tread and down the outer wall at one place, to see how far the wheel has turned. */
  mark?: boolean;
  /** How much of it is built: 0 a shape for far off, 1 for the street, 2 close, 3 everything. */
  detail: number;
}

const TAU = 2 * Math.PI;
const polar = (x: number, r: number, a: number): P => [x, r * Math.cos(a), r * Math.sin(a)];

/** A flat four-sided face, turned to face `toward`. */
function quad(mesh: Smooth, a: P, b: P, c: P, d: P, toward: P): void {
  tri(mesh, a, b, c, toward, toward, toward);
  tri(mesh, a, c, d, toward, toward, toward);
}

/**
 * Blocks of tread round a tyre: `count` of them, each from one place across the tread to another and standing
 * `depth` out of the tyre. `skew` leans them, as the bars of a tread are leant to throw water aside.
 */
function lugs(mesh: Smooth, { count, phase, x0, x1, skew, gap, top, depth }: { count: number; phase: number; x0: number; x1: number; skew: number; gap: number; top: (x: number) => number; depth: number }): void {
  const pitch = TAU / count, steps = Math.max(1, Math.ceil(pitch * (1 - gap) / (TAU / 56)));
  for (let k = 0; k < count; k++) {
    const from = (k + phase) * pitch, span = pitch * (1 - gap);
    const at = (x: number, t: number, sunk: number): P => polar(x, top(x) - sunk, from + span * t + (x === x1 ? skew : 0));
    const out = (x: number, t: number): P => { const a = from + span * t + (x === x1 ? skew : 0); return [0, Math.cos(a), Math.sin(a)]; };
    for (let i = 0; i < steps; i++) {
      const t0 = i / steps, t1 = (i + 1) / steps;
      tri(mesh, at(x0, t0, 0), at(x1, t0, 0), at(x1, t1, 0), out(x0, t0), out(x1, t0), out(x1, t1));
      tri(mesh, at(x0, t0, 0), at(x1, t1, 0), at(x0, t1, 0), out(x0, t0), out(x1, t1), out(x0, t1));
      quad(mesh, at(x0, t0, 0), at(x0, t1, 0), at(x0, t1, depth), at(x0, t0, depth), [x0 < x1 ? -1 : 1, 0, 0]);
      quad(mesh, at(x1, t0, 0), at(x1, t1, 0), at(x1, t1, depth), at(x1, t0, depth), [x0 < x1 ? 1 : -1, 0, 0]);
    }
    for (const [t, way] of [[0, -1], [1, 1]]) {
      const a = from + span * t;
      quad(mesh, at(x0, t, 0), at(x1, t, 0), at(x1, t, depth), at(x0, t, depth), [0, -way * Math.sin(a), way * Math.cos(a)]);
    }
  }
}

/** The paths of one spoke, as its rule draws them: each a run of points [radius, angle] and how thick it is there, from the hub to the rim. */
function spokePaths({ spoke, rule, branching, twist, fork }: WheelSpec, from: number, to: number): { points: P[]; level: number }[] {
  let text = spoke;
  for (let i = 0; i < branching && text.length < 400; i++) text = text.replace(/F/g, rule);
  // How many steps the longest way out is: every way out is given the same share of the radius a step, so all of them end on the rim.
  let depth = 0, most = 0;
  const stack: number[] = [];
  for (const letter of text) {
    if (letter === 'F') most = Math.max(most, ++depth);
    else if (letter === '[') stack.push(depth);
    else if (letter === ']') depth = stack.pop() ?? 0;
  }
  if (!most) return [];
  const radiusAt = (level: number): number => mix(from, to, level / most), paths: { points: P[]; level: number }[] = [];
  const states: { level: number; angle: number; heading: number }[] = [];
  let state = { level: 0, angle: 0, heading: twist };
  for (const letter of text) {
    if (letter === 'F') {
      // A path that keeps one angle to the radius is a spiral of equal angles: its angle about the axle goes as the logarithm of its radius.
      const r0 = radiusAt(state.level), r1 = radiusAt(state.level + 1), lean = Math.tan(clamp(state.heading, -75, 75) * Math.PI / 180), points: P[] = [];
      for (let i = 0; i <= 6; i++) { const r = mix(r0, r1, i / 6); points.push([r, state.angle + lean * Math.log(r / r0)]); }
      paths.push({ points, level: state.level });
      state = { level: state.level + 1, angle: points[6][1], heading: state.heading };
    } else if (letter === '+') state = { ...state, heading: state.heading + fork };
    else if (letter === '-') state = { ...state, heading: state.heading - fork };
    else if (letter === '[') states.push(state);
    else if (letter === ']') state = states.pop() ?? state;
  }
  return paths.map(path => ({ ...path, level: path.level / most }));
}

/** Builds a wheel about its middle. `add` takes each part with the name of what it is made of. */
export function buildWheel(add: Paint, w: WheelSpec): void {
  const R = w.radius, out = w.width / 2, rim = Math.min(w.rim, R - 0.03), detail = w.detail;
  const sides = [12, 20, 28, 40][detail] ?? 28, spin = w.roll * Math.PI / 180;
  // Each piece is of the tyre, the rim or the brake: an assembly can be taken apart by these.
  const parts: [string, Smooth][] = [], groups: string[] = [];
  let group = 'tire';
  const lathe = (slot: string, profile: P[], crease?: number, n = sides): void => { if (profile.length > 1) parts.push([slot, turned(profile, n, crease)]); };

  // The tyre. Its tread is nearly flat across, its shoulders are turned, and its walls bulge before they come in to the rim.
  const flange = 0.012, H = R - rim - flange, tw = out * (w.tread === 'block' ? 0.9 : 0.86), fall = 0.003 + 0.006 * w.sidewall;
  const top = (x: number): number => R - fall * (x / tw) ** 2;
  const depth = (w.tread === 'slick' ? 0 : w.treadDepth) * (1 - 0.85 * clamp(w.wear)), bead = out * (0.9 - 0.16 * w.sidewall), shoulderY = R - H * (0.1 + 0.22 * w.sidewall);
  // Grooves that run round the tyre: where each is across the tread, and how wide.
  const grooves: number[][] = depth <= 0 || detail < 1 ? [] : w.tread === 'road' ? [[0.2, 0.07], [0.6, 0.07]] : w.tread === 'rib' ? [[0, 0.06], [0.36, 0.06], [0.7, 0.06]] : [[0.36, 0.1]];
  // At its finest the blocks of the tread are built: the bars at the shoulders of a road tyre, all of a tyre for rough ground.
  const blocks = depth > 0 && detail >= 3 && (w.tread === 'road' || w.tread === 'block'), sunk = blocks && w.tread === 'block' ? depth : 0;
  const shoulderFrom = blocks && w.tread === 'road' ? 0.6 + 0.035 : 1;
  const half: P[] = [];
  const cuts = grooves.flatMap(([at, wide]) => (at === 0 ? [[0, wide / 2]] : [[at - wide / 2, at + wide / 2]])).map(([a, b]) => [a * tw, b * tw]);
  if (sunk) half.push([0, top(0) - sunk], [tw, top(tw) - sunk]);
  else {
    let x = 0;
    for (const [a, b] of cuts) {
      if (a > 0) half.push([x, top(x)], [a, top(a)]);
      half.push([a + (a > 0 ? 0.0015 : 0), top(a) - depth], [b - 0.0015, top(b) - depth]);
      x = b;
    }
    const edge = shoulderFrom * tw;
    if (edge < tw) half.push([x, top(x)], [edge, top(edge)], [edge + 0.0015, top(edge) - depth], [tw, top(tw) - depth]);
    else half.push([x, top(x)], [tw, top(tw)]);
  }
  const lowEdge = half[half.length - 1][1];
  for (const degrees of [22, 45, 68, 90]) { const a = degrees * Math.PI / 180; half.push([tw + (out - tw) * Math.sin(a), shoulderY + (lowEdge - shoulderY) * Math.cos(a)]); }
  // The wall bows out between the shoulder and the rim, more for a taller tyre, before it comes in to its bead.
  const bulge = 0.004 + 0.012 * w.sidewall;
  const wallAt = (t: number): P => [out + bulge * Math.sin(Math.PI * t ** 0.85) - (out - bead) * t ** 2.4, mix(shoulderY, rim + flange * 0.4, t)];
  // The wall has a raised band where its name is moulded, and a rib that guards the rim from a curb.
  const raised = (t: number, by: number): P => { const [x, r] = wallAt(t); return [x + by, r]; };
  if (detail >= 2 && w.whitewall > 0) half.push(wallAt(0.25), wallAt(0.5), wallAt(0.78), raised(0.82, 0.004), raised(0.9, 0.003), wallAt(1));
  else if (detail >= 2) half.push(wallAt(0.2), wallAt(0.36), raised(0.38, 0.0022), raised(0.6, 0.0022), wallAt(0.62), wallAt(0.78), raised(0.82, 0.004), raised(0.9, 0.003), wallAt(1));
  else for (const t of [0.25, 0.5, 0.72, 0.9, 1]) half.push(wallAt(t));
  const tyre = [...half.slice(half[0][0] === 0 ? 1 : 0).map(([x, r]): P => [-x, r]).reverse(), ...half];
  // A worn tyre is greyer, and where it is built to be seen far off it is a plainer shape.
  lathe('tire', tyre, 50);
  if (w.whitewall > 0) {
    const from = 0.76 - 0.6 * clamp(w.whitewall), band: P[] = [];
    for (let i = 0; i <= 5; i++) { const [x, r] = wallAt(mix(from, 0.76, i / 5)); band.push([x + 0.0018, r]); }
    lathe('whitewall', band.reverse());
  }
  if (blocks) {
    const tread = smooth(), count = Math.max(12, Math.round(TAU * R / (w.tread === 'road' ? 0.034 : 0.085)));
    if (w.tread === 'road') {
      for (const side of [1, -1]) lugs(tread, { count, phase: side > 0 ? 0 : 0.5, x0: side * (shoulderFrom * tw + 0.0015), x1: side * tw, skew: 0.35 * TAU / count, gap: 0.24, top, depth });
    } else {
      // Three rows of blocks: one down the middle, and one at each shoulder, set between those of the middle.
      lugs(tread, { count, phase: 0, x0: -0.3 * tw, x1: 0.3 * tw, skew: 0, gap: 0.36, top, depth });
      for (const side of [1, -1]) lugs(tread, { count, phase: 0.5, x0: side * 0.42 * tw, x1: side * tw, skew: 0.3 * TAU / count, gap: 0.42, top, depth });
    }
    parts.push(['tire', tread]);
  }

  const said = (): void => { while (groups.length < parts.length) groups.push(group); };
  said();
  group = 'rim';
  // The rim: the flange the tyre sits against, a lip, and the barrel that falls away behind it to where the face is set.
  const edge = bead + 0.004, faceX = edge + 0.01 - Math.max(0.004, w.dish), hubX = faceX + w.offset, backX = Math.min(faceX, hubX, 0) - 0.07;
  lathe(w.metal, [[edge, rim + flange], [edge + 0.009, rim + flange - 0.002], [edge + 0.012, rim + 0.002], [edge + 0.01, rim - 0.008], [faceX, rim - 0.012 - Math.min(0.02, w.dish * 0.12)]], 60);
  lathe('shadow', [[faceX, rim - 0.014], [backX, rim * 0.9], [backX, 0]]);
  // The valve, where the tyre is blown up.
  if (detail >= 2) parts.push(['trim', strut(polar(faceX + 0.006, rim - 0.022, 0.4), polar(Math.min(edge + 0.008, faceX + 0.03), rim - 0.03, 0.4), 0.004, 5) as Smooth]);

  const capR = rim * clamp(w.cap, 0, 0.9), hubR = Math.max(w.bolts > 0 ? w.boltCircle + 0.024 : 0, capR + 0.008, rim * 0.22), faceR = rim - 0.013;
  const nuts = (x: number, radius = 0.0105): void => {
    if (detail < 2 || w.bolts <= 0) return;
    said();
    for (let i = 0; i < w.bolts; i++) {
      // Each nut sits down in a seat of its own: a dark counterbore round it, and the nut sunk into it.
      const a = (i + 0.5) * TAU / w.bolts, nut = turned([[-0.006, radius], [0.005, radius], [0.008, radius * 0.6], [0.008, 0]], 6, 30), seat = turned([[0.0006, radius * 1.75], [0.0012, radius * 1.75], [0.0012, 0]], 12, 30);
      for (const one of [nut, seat]) for (let k = 0; k < one.positions.length; k += 3) { one.positions[k] += x; one.positions[k + 1] += w.boltCircle * Math.cos(a); one.positions[k + 2] += w.boltCircle * Math.sin(a); }
      parts.push(['shadow', seat], ['chrome', nut]);
    }
    held();
  };
  // The nuts and the cap are the hub's, whatever face they are set on.
  const held = (): void => { const was = group; group = 'hub'; said(); group = was; };
  const cap = (x: number, slot: string): void => { if (capR <= 0) return; said(); lathe(slot, [[x, capR], [x + 0.008, capR * 0.92], [x + 0.014, capR * 0.5], [x + 0.016, 0]], 50); held(); };
  said();
  group = 'face';

  if (w.face === 'spokes') {
    // The hub: a boss the nuts go through, with a cap over the end of the axle.
    const boss = hubX + 0.008;
    lathe(w.metal, [[backX + 0.02, hubR], [boss - 0.004, hubR], [boss, hubR - 0.006], [boss, capR]], 50);
    cap(boss, 'hub');
    nuts(boss);
    // Each spoke is a strip swept along its path: crowned across, with a side that falls away behind.
    const paths = spokePaths(w, hubR * 0.86, faceR + 0.004), count = Math.max(1, Math.round(w.spokes)), wide0 = rim * w.spokeWidth, thick = 0.022;
    const xAt = (r: number): number => { const t = clamp((r - hubR) / Math.max(1e-6, faceR - hubR)); return mix(boss - 0.003, faceX, t ** 1.4) - 0.012 * Math.sin(Math.PI * t) * Math.sign(w.offset || 1); };
    const across = detail ? [[-0.5, -thick], [-0.47, -0.004], [-0.26, 0.002], [0, 0.005], [0.26, 0.002], [0.47, -0.004], [0.5, -thick]] : [[-0.5, -thick], [-0.45, 0], [0.45, 0], [0.5, -thick]];
    for (let k = 0; k < count; k++) {
      for (const path of paths) {
        const rows = path.points.filter((_, i) => detail || i % 2 === 0).map(([r, a], i, all) => {
          const before = all[Math.max(0, i - 1)], after = all[Math.min(all.length - 1, i + 1)];
          const angle = a + k * TAU / count + spin, here = polar(0, r, angle), ahead = polar(0, after[0], after[1] + k * TAU / count + spin), behind = polar(0, before[0], before[1] + k * TAU / count + spin);
          const along = [ahead[1] - behind[1], ahead[2] - behind[2]], long = Math.hypot(along[0], along[1]) || 1, side = [-along[1] / long, along[0] / long];
          // A spoke narrows toward the rim, and a branch is narrower than what it left; it widens again where it meets the rim.
          const t = clamp((r - hubR) / Math.max(1e-6, faceR - hubR)), wide = wide0 * (1 - 0.42 * path.level) * (1 - 0.3 * t + 0.45 * clamp((t - 0.82) / 0.18) ** 2);
          return across.map(([share, proud]): P => [xAt(r) + proud, here[1] + side[0] * wide * share, here[2] + side[1] * wide * share]);
        });
        sheet((slot, mesh) => parts.push([slot, mesh as Smooth]), rows, { slot: w.metal, toward: () => [1, 0, 0] });
      }
    }
  } else if (w.face === 'disc') {
    // A wheel pressed from sheet: dished, with holes round it to let air to the brake, and a cap pressed on its middle.
    const profile: P[] = [[faceR, faceX], [rim * 0.86, faceX - 0.012], [rim * 0.78, faceX - 0.016], [rim * 0.7, faceX - 0.014], [rim * 0.62, faceX - 0.008], [Math.max(hubR + 0.01, rim * 0.5), hubX + 0.004], [hubR, hubX + 0.008], [Math.max(capR, 0.012), hubX + 0.008]];
    const holes = detail ? Math.max(0, Math.round(w.holes)) : 0, sector = holes ? [0, 0.2, 0.5, 0.8, 1] : [0, 0.25, 0.5, 0.75, 1], sectors = holes || Math.ceil(sides / 4);
    const rows: P[][] = [];
    for (let k = 0; k <= sectors; k++) {
      (k === sectors ? [0] : sector.slice(0, -1)).forEach((share, c) => {
        // A hole is the middle of its sector, between the second ring and the fifth: its corners are drawn in, so that it is round.
        rows.push(profile.map(([r, x], j) => polar(x, r, (k + (holes && (j === 1 || j === 4) && c % 2 ? mix(share, 0.5, 0.4) : share)) * TAU / sectors + spin)));
      });
    }
    const steps = sector.length - 1;
    sheet((slot, mesh) => parts.push([slot, mesh as Smooth]), rows, {
      slot: w.metal, toward: () => [1, 0, 0], slotOf: (i, j) => { const c = i % steps; return holes && j >= 1 && j <= 3 && (c === 1 || c === 2) ? '' : w.metal; },
    });
    cap(hubX + 0.008, 'chrome');
    if (capR < w.boltCircle - 0.012) nuts(hubX + 0.008);
  } else if (w.face === 'cover') {
    // A cover over the whole wheel, spun from one sheet: rings pressed into it, and a dome in its middle.
    const x = faceX + 0.004, cover = faceR * 0.995;
    lathe('chrome', [[x - 0.01, cover], [x, cover * 0.97], [x + 0.004, cover * 0.9], [x - 0.004, cover * 0.84], [x + 0.002, cover * 0.78], [x + 0.008, cover * 0.62], [x + 0.004, cover * 0.56], [x + 0.012 + w.offset, Math.max(capR, cover * 0.3)]], 34);
    lathe(capR > 0 ? 'hub' : 'chrome', [[x + 0.012 + w.offset, Math.max(capR, cover * 0.3)], [x + 0.024 + w.offset, Math.max(capR, cover * 0.3) * 0.7], [x + 0.03 + w.offset, 0]], 50);
  } else {
    // Wire spokes: laced from two flanges of the hub to the rim, each leaning across the next, so that the wheel is braced both ways.
    const shell = Math.max(0.035, rim * 0.17), inner = hubX - 0.045, outer = hubX + 0.02, count = Math.max(8, Math.round(w.spokes)), wire = detail ? 0.0034 : 0.006;
    lathe('chrome', [[inner - 0.01, shell * 1.25], [inner, shell * 1.25], [inner + 0.008, shell], [outer - 0.008, shell * 0.8], [outer, shell * 1.05], [outer + 0.006, shell * 0.9]], 50);
    for (let i = 0; i < (detail ? count : Math.ceil(count / 3)); i++) {
      const a = i * TAU / (detail ? count : Math.ceil(count / 3)) + spin, back = i % 2 === 0, lean = (i % 4 < 2 ? 1 : -1) * 0.42;
      parts.push(['chrome', strut(polar(back ? inner : outer, shell * (back ? 1.2 : 1), a), polar(faceX - (back ? 0.004 : 0.016), faceR, a + lean), wire, 4) as Smooth]);
    }
    // A nut with two ears holds it on.
    lathe('chrome', [[outer + 0.006, shell * 0.9], [outer + 0.02, shell * 0.8], [outer + 0.034, shell * 0.45], [outer + 0.04, 0]], 50, 6);
    if (detail >= 2) for (const side of [1, -1]) parts.push(['chrome', strut(polar(outer + 0.022, shell * 0.6, spin + (side > 0 ? 0 : Math.PI)), polar(outer + 0.03, shell * 1.5, spin + (side > 0 ? 0 : Math.PI)), 0.011, 5) as Smooth]);
  }

  said();
  group = 'brake';
  // The brake, seen between the spokes: a disc with a hat in its middle and a caliper gripping its edge, or a drum.
  const open = w.face === 'spokes' || w.face === 'wire' || (w.face === 'disc' && w.holes > 0);
  if (w.brake !== 'none' && open && detail >= 1) {
    const x = Math.min(faceX, hubX) - 0.055, r = Math.min(rim * clamp(w.rotor, 0.3, 0.92), rim - 0.03);
    if (w.brake === 'drum') lathe('rotor', [[x - 0.03, r * 0.8], [x, r * 0.8], [x + 0.006, r * 0.74], [x + 0.006, hubR * 0.9]], 50);
    else {
      lathe('rotor', [[x - 0.022, r], [x, r], [x, r * 0.52], [x + 0.022, r * 0.48], [x + 0.022, hubR * 0.8]], 50);
      if (w.brake === 'drilled' && detail >= 2) {
        // Holes drilled through the disc, on arcs that sweep back from the hub.
        const holes = smooth();
        for (let arm = 0; arm < 12; arm++) for (let i = 0; i < 3; i++) {
          const a = arm * TAU / 12 + i * 0.13, c = polar(x + 0.0012, r * (0.62 + 0.13 * i), a), s = 0.0055;
          for (let k = 0; k < 6; k++) tri(holes, c, [c[0], c[1] + s * Math.cos(k * TAU / 6), c[2] + s * Math.sin(k * TAU / 6)], [c[0], c[1] + s * Math.cos((k + 1) * TAU / 6), c[2] + s * Math.sin((k + 1) * TAU / 6)], [1, 0, 0], [1, 0, 0], [1, 0, 0]);
        }
        parts.push(['shadow', holes]);
      }
      if (detail >= 2) {
        said();
        group = 'caliper';
        // The caliper: a casting that reaches over the edge of the disc, above the axle and behind it. It is rounded off at each end.
        const from = -1.3, to = -0.35, low = r * 0.68, high = Math.min(r + 0.02, rim - 0.018), rows: P[][] = [], ends = [0, 0.7, 1, 1, 1, 1, 1, 0.7, 0];
        ends.forEach((full, i) => {
          const a = mix(from, to, [0, 0.03, 0.1, 0.3, 0.5, 0.7, 0.9, 0.97, 1][i]), back = x - 0.02, front = mix(back, x + 0.026, full), l = mix((low + high) / 2, low, full), h = mix((low + high) / 2, high, full);
          rows.push([polar(back, l, a), polar(front - 0.004, l, a), polar(front, mix(l, h, 0.25), a), polar(front, mix(l, h, 0.75), a), polar(front - 0.004, h, a), polar(back, h, a)]);
        });
        sheet((slot, mesh) => parts.push([slot, mesh as Smooth]), rows, { slot: 'caliper', toward: () => [1, 0, 0] });
      }
    }
  }

  said();
  group = 'twin';
  // A truck's back wheels are two side by side: the second is the same tyre on a plain rim, its dish turned the other way.
  if (w.twin) {
    const shift = -(w.width + 0.035);
    const moved = (profile: P[]): P[] => profile.map(([x, r]) => [x + shift, r]);
    lathe('tire', moved(tyre), 50);
    lathe('shadow', moved([[edge, rim + flange], [edge + 0.008, rim], [edge - 0.02, rim * 0.9], [edge - 0.02, 0]]));
  }
  said();

  // A chalk mark, at the top of an unrolled wheel: it goes round with the wheel's `roll`.
  if (w.mark) {
    group = 'tire';
    parts.push(['mark', strut(polar(out + 0.012, rim + flange, spin), polar(out + 0.012, R - 0.012, spin), 0.016, 6) as Smooth]);
    parts.push(['mark', strut(polar(out + 0.012, R + 0.003, spin), polar(-out, R + 0.003, spin), 0.016, 6) as Smooth]);
    said();
  }

  // Where it meets the road a tyre is pressed flat, and its walls bow out a little above the flat; the axle
  // rides that much lower, so the wheel still stands on the ground at its radius below its middle.
  const press = 0.045 * R * clamp(w.squash ?? 0), wallFrom = rim * 0.9;
  if (press > 0) parts.forEach(([slot, mesh], i) => {
    const rubber = (slot === 'tire' || slot === 'whitewall'), mid = groups[i] === 'twin' ? -(w.width + 0.035) : 0;
    for (let k = 0; k < mesh.positions.length; k += 3) {
      if (rubber) {
        const y = mesh.positions[k + 1], t = clamp((-y - wallFrom) / Math.max(1e-6, R - wallFrom)), near = clamp(1 - Math.abs(mesh.positions[k + 2]) / (R * 0.6));
        if (t > 0 && near > 0) mesh.positions[k] += Math.sign(mesh.positions[k] - mid) * press * 1.3 * Math.sin(Math.PI * t) * near;
        mesh.positions[k + 1] = Math.max(y, -R + press);
      }
      mesh.positions[k + 1] -= press;
    }
  });
  parts.forEach(([slot, mesh], i) => {
    // A part that came without normals is flat-faced: it is given them here, a face at a time.
    add(slot, mesh.normals ? mesh : faceted(mesh), groups[i] ?? 'rim');
  });
}

/** A flat-faced solid as a mesh with normals: every corner of a face has the face's own. */
function faceted(solid: Solid): Smooth {
  const mesh = smooth();
  for (let i = 0; i < solid.indices.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map(k => { const at = solid.indices[i + k] * 3; return [solid.positions[at], solid.positions[at + 1], solid.positions[at + 2]] as P; });
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n: P = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const long = Math.hypot(n[0], n[1], n[2]);
    if (long < 1e-12) continue;
    const unit: P = [n[0] / long, n[1] / long, n[2] / long];
    tri(mesh, a, b, c, unit, unit, unit);
  }
  return mesh;
}
