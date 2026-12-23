import { type PartKinds, setUp, sphere } from './furniture.js';
import { arc, type Made, made, Mesh, oneOf, type Places, type Props, type Rgb, shade, tube, type Vec3 } from './kit.js';

export const lampKinds: PartKinds = {
  acorn: { about: 'An old street lamp: a fluted iron post with an acorn-shaped lantern on top.', numbers: { height: 4.2, arm: 0, arms: 1, base: 0.2, bounce: 0.25, vary: 0.1, wide: 0.4 } },
  lantern: { about: 'A gas lamp: a four-sided glass lantern with a little roof, on an iron post.', numbers: { height: 3.4, arm: 0, arms: 1, base: 0.18, bounce: 0.25, vary: 0.1, wide: 0.35 } },
  globe: { about: 'A post with a round white globe: a park or a promenade.', numbers: { height: 3.6, arm: 0, arms: 1, base: 0.16, bounce: 0.25, vary: 0.1, wide: 0.45 } },
  twin: { about: 'An iron post with globes on curved brackets: two as it comes, or three or four round it.', numbers: { height: 4.4, arm: 0.5, arms: 2, base: 0.22, bounce: 0.25, vary: 0.1, wide: 0.4 } },
  triple: { about: 'A tall ornate standard for a grand street: a lantern at its top and one on a bracket each side, or three or four round it.', numbers: { height: 7.6, arm: 0.6, arms: 2, base: 0.26, bounce: 0.25, vary: 0.1, wide: 0.4 }, colors: { color: '#5c5935', lightColor: '#f1dda9' } },
  crook: { about: 'A post that bends over at the top like a shepherd\'s crook, with a lantern hanging from the end.', numbers: { height: 5, arm: 1.1, arms: 1, base: 0.18, bounce: 0.25, vary: 0.1, wide: 0.35 } },
  cobra: { about: 'A highway light: a tall steel pole with an arm reaching over the road and a flat head. With two arms it stands in the middle of a road.', numbers: { height: 9, arm: 2.2, arms: 1, base: 0.16, bounce: 0.25, vary: 0.1, wide: 0.6 }, colors: { color: '#8c9196' } },
  modern: { about: 'A square post with a flat head cantilevered from its top.', numbers: { height: 6, arm: 0.9, arms: 1, base: 0.14, bounce: 0.25, vary: 0.1, wide: 0.5 }, colors: { color: '#3a3f44' } },
  path: { about: 'A low light beside a path: a short post with a lit band under its cap.', numbers: { height: 1, arm: 0, arms: 1, base: 0.07, bounce: 0.25, vary: 0.1, wide: 0.15 }, colors: { color: '#3a3f44' } },
};
export const lampColors = { color: '#1f2b27', lightColor: '#fff1c8' };

/**
 * A street lamp standing at the origin. An arm reaches toward +z; more arms are set evenly round the post.
 * `geometry` is its post and `lantern` the part that is lit, for a scene to make glow; `points` are where its
 * lights are.
 */
/** A lantern this high lights the ground under it as a street lamp does; one higher is stronger by the square of its height, to light it the same. */
export const LAMP_HANGS = 4.7;
/** A street lamp's light down onto the street: how strong, at `LAMP_HANGS`, and how wide (a spot's half-angle, in degrees). */
export const LAMP_POOL = 22, LAMP_CONE = 88;
/** And the little it sends every other way, which is what shows the post, the wall behind and the leaves beside it. */
export const LAMP_SPILL = 4;
/** How far its light reaches, in lantern heights. */
export const LAMP_REACH = 6.4;
/**
 * How much of its pool the pavement gives back to what stands by: a quarter, which is what worn concrete and
 * asphalt together send back of the light that falls on them. It is why the wall beside a lamp is not black below
 * the lantern's own light, and why there is a little light under a parked car.
 */
export const LAMP_BOUNCE = 0.25;
/** And how far one lamp is unlike the next, in how bright and how warm it is: a tenth of the way to twice as unlike as old and new. */
export const LAMP_VARY = 0.1;
/** How wide the lit part of a lantern is, in units, where nothing says: a shadow under it is soft by that. */
export const LAMP_WIDE = 0.35;

/**
 * What lights a lantern is, at a place and in a colour: a pool cast down, soft at its edge, which casts shadows,
 * and a spill all round, which casts none. Each says all that it is (`kind`, `aim`, `cone`, `penumbra`, `intensity`, `range`, `shadow`), so one
 * `light` object joined to them is the whole lamp's light, and a lamp that is copied, moved or turned takes its
 * light with it. Each says `dusk` too: a street lamp comes on at dusk and goes off at dawn. The pool says how much
 * of it the pavement gives back (`bounce`) and how wide the lantern is (`wide`: its shadows are soft by that), and
 * both say how far one lamp is unlike the next (`vary`).
 */
export function lampFittings(at: Vec3, color: Vec3, bounce = LAMP_BOUNCE, vary = LAMP_VARY, wide = LAMP_WIDE): Places['points'] {
  const strong = (Math.max(at[1], 0.5) / LAMP_HANGS) ** 2, range = Math.round(Math.max(at[1], 0.5) * LAMP_REACH * 10) / 10;
  return [
    { position: at, color, kind: 'spot', aim: [0, -1, 0], cone: LAMP_CONE, penumbra: 1, intensity: LAMP_POOL * strong, range, shadow: 1, dusk: 1, ...(bounce > 0 && { bounce }), ...(vary > 0 && { vary }), ...(wide > 0 && { wide }) },
    // (The spill casts no shadow: a light that shines every way casts six, and it is the pool's that are seen.)
    { position: at, color, kind: 'point', intensity: LAMP_SPILL * strong, range, shadow: 0, dusk: 1, ...(vary > 0 && { vary }) },
  ] as unknown as Places['points'];
}

export function lampParts(props: Props, node: string): { geometry: Made; lantern: Made; points: Places; fittings: Places } {
  const { kind, read, tone, mesh } = setUp(props, node, lampKinds, lampColors);
  const height = read('height', 0.3, 30), arm = read('arm', 0, 10), arms = Math.round(read('arms', 1, 4)), base = read('base', 0.03, 1), bounce = read('bounce', 0, 1), vary = read('vary', 0, 1), wide = read('wide', 0, 3);
  const post = tone('color'), light = tone('lightColor'), glow = new Mesh(), points: Places = { points: [] }, fittings: Places = { points: [] };
  // A light there takes the lantern's colour, no brighter than 1 in any part.
  const most = Math.max(1, ...light), lit = (at: Vec3): void => {
    const color: Vec3 = [light[0] / most, light[1] / most, light[2] / most];
    points.points.push({ position: at, color, dusk: 1 });
    fittings.points.push(...lampFittings(at, color, bounce, vary, wide));
  };
  // An old iron post: a fluted foot, a slender shaft, and a collar at its top.
  const iron = (top: number): void => mesh.lathe(0, 0, [[0, base], [0.12, base], [0.2, base * 0.75], [Math.min(0.7, top * 0.25), base * 0.55], [Math.min(0.85, top * 0.3), base * 0.42],
    [Math.min(0.95, top * 0.34), 0.075], [top - 0.07, 0.055], [top - 0.04, 0.1], [top, 0.1], [top, 0]], 12, post);
  // The ways its arms go, the first toward +z.
  const ways = Array.from({ length: arms }, (_, i): Vec3 => [Math.cos((90 + i * 360 / arms) * Math.PI / 180), 0, Math.sin((90 + i * 360 / arms) * Math.PI / 180)]);
  if (kind === 'acorn') {
    iron(height - 0.66);
    mesh.lathe(0, 0, [[height - 0.66, 0.07], [height - 0.55, 0.16]], 12, post);
    glow.lathe(0, 0, [[height - 0.55, 0.15], [height - 0.4, 0.21], [height - 0.25, 0.19], [height - 0.08, 0.08]], 12, light);
    mesh.lathe(0, 0, [[height - 0.08, 0.1], [height - 0.04, 0.05], [height, 0.012], [height, 0]], 12, post);
    lit([0, height - 0.35, 0]);
  } else if (kind === 'lantern') {
    iron(height - 0.78);
    // Four panes that lean out, under a roof with a finial.
    mesh.lathe(0, 0, [[height - 0.78, 0.05], [height - 0.74, 0.13]], 4, post);
    glow.lathe(0, 0, [[height - 0.74, 0.12], [height - 0.3, 0.2]], 4, light);
    mesh.lathe(0, 0, [[height - 0.3, 0.24], [height - 0.13, 0.07], [height - 0.06, 0.035], [height, 0.012], [height, 0]], 4, post);
    lit([0, height - 0.5, 0]);
  } else if (kind === 'globe') {
    mesh.lathe(0, 0, [[0, base], [0.1, base], [0.18, 0.07], [height - 0.5, 0.05], [height - 0.46, 0.09], [height - 0.42, 0.09]], 12, post);
    glow.lathe(0, 0, sphere(height - 0.22, 0.22, -80, 90, 8), 14, light);
    lit([0, height - 0.22, 0]);
  } else if (kind === 'twin') {
    const reach = Math.max(arm, 0.25), top = height - 0.2;
    iron(top - 0.55);
    mesh.lathe(0, 0, [[top - 0.55, 0.05], [top - 0.1, 0.035], [top, 0.05], [top + 0.06, 0.012], [top + 0.06, 0]], 10, post);
    for (const way of ways) {
      // A bracket that swings out and up to hold its globe.
      tube(mesh, arc([0, top - 0.55, 0], [way[0], 0, way[2]], [0, -1, 0], reach, 90, 0, 8).map(([x, y, z]): Vec3 => [x, top - 0.55 - (top - 0.55 - y) * (0.4 / reach), z]), 0.022, post, 6);
      mesh.lathe(way[0] * reach, way[2] * reach, [[top - 0.55, 0.03], [top - 0.5, 0.08], [top - 0.46, 0.08]], 10, post);
      glow.lathe(way[0] * reach, way[2] * reach, sphere(top - 0.3, 0.17, -75, 90, 7), 12, light);
      lit([way[0] * reach, top - 0.3, way[2] * reach]);
    }
  } else if (kind === 'triple') {
    const reach = Math.max(arm, 0.3), neck = height - 0.9;
    iron(neck);
    mesh.lathe(0, 0, [[neck, 0.06], [height - 0.42, 0.05]], 10, post);
    // A lantern: a cup, a glass that swells and narrows, and a finial. `y` is the foot of its glass.
    const lantern = (x: number, z: number, y: number): void => {
      mesh.lathe(x, z, [[y - 0.06, 0.03], [y, 0.1]], 10, post);
      glow.lathe(x, z, [[y, 0.12], [y + 0.14, 0.15], [y + 0.23, 0.12], [y + 0.33, 0.035]], 10, light);
      mesh.lathe(x, z, [[y + 0.33, 0.05], [y + 0.38, 0.012], [y + 0.38, 0]], 10, post);
      lit([x, y + 0.15, z]);
    };
    lantern(0, 0, height - 0.38);
    for (const way of ways) {
      // A bracket that curves out and up to a lantern lower than the one at the top.
      tube(mesh, [[0, neck - 0.32, 0], [way[0] * reach * 0.55, neck - 0.26, way[2] * reach * 0.55], [way[0] * reach, neck - 0.04, way[2] * reach]], 0.027, post, 6);
      lantern(way[0] * reach, way[2] * reach, neck + 0.02);
    }
  } else if (kind === 'crook') {
    const r = Math.max(arm, 0.3) / 2, spring = height - r;
    mesh.lathe(0, 0, [[0, base], [0.12, base], [0.25, base * 0.6], [0.6, 0.07], [spring, 0.05]], 12, post);
    for (const way of ways) {
      tube(mesh, arc([way[0] * r, spring, way[2] * r], [way[0], 0, way[2]], [0, 1, 0], r, 180, -25, 12), 0.04, post);
      const [x, y, z] = arc([way[0] * r, spring, way[2] * r], [way[0], 0, way[2]], [0, 1, 0], r, -25, -25, 1)[0];
      // A shade like a bell, and the light under it.
      mesh.lathe(x, z, [[y - 0.34, 0.21], [y - 0.16, 0.12], [y - 0.06, 0.045], [y, 0.035]], 12, post);
      glow.lathe(x, z, sphere(y - 0.34, 0.14, -90, 0, 4), 12, light);
      lit([x, y - 0.4, z]);
    }
  } else if (kind === 'cobra' || kind === 'modern') {
    const reach = Math.max(arm, 0.3);
    if (kind === 'cobra') mesh.lathe(0, 0, [[0, base], [0.5, base * 0.8], [0.55, 0.11], [height, 0.07], [height, 0]], 10, post);
    else {
      mesh.box([-base, 0, -base], [base, 0.03, base], post, false, 'd');
      mesh.box([-0.06, 0.03, -0.06], [0.06, height, 0.06], post, false, 'd');
    }
    // One arm over the road, or one each way from a post in the middle of it.
    for (const side of arms > 1 ? [1, -1] : [1]) {
      const span = (a: number, b: number): [number, number] => [Math.min(side * a, side * b), Math.max(side * a, side * b)];
      if (kind === 'cobra') {
        const path: Vec3[] = [];
        for (let i = 0; i <= 8; i++) path.push([0, height - 0.25 + 0.75 * (1 - (1 - i / 8) ** 2), side * reach * i / 8]);
        tube(mesh, path, 0.045, post);
        const y = path[8][1], [z0, z1] = span(reach - 0.1, reach + 0.55), [l0, l1] = span(reach + 0.05, reach + 0.5);
        mesh.box([-0.14, y - 0.06, z0], [0.14, y + 0.05, z1], post);
        glow.face([[-0.11, y - 0.07, l0], [0.11, y - 0.07, l0], [0.11, y - 0.07, l1], [-0.11, y - 0.07, l1]], light, [0, -1, 0]);
        lit([0, y - 0.12, side * (reach + 0.27)]);
      } else {
        const [z0, z1] = span(0.06, reach), [l0, l1] = span(reach - 0.5, reach - 0.04);
        mesh.box([-0.09, height - 0.07, z0], [0.09, height, z1], post);
        glow.face([[-0.07, height - 0.08, l0], [0.07, height - 0.08, l0], [0.07, height - 0.08, l1], [-0.07, height - 0.08, l1]], light, [0, -1, 0]);
        lit([0, height - 0.13, side * (reach - 0.27)]);
      }
    }
  } else {
    mesh.lathe(0, 0, [[0, base * 1.3], [0.03, base * 1.3], [0.05, base], [height - 0.22, base]], 12, post);
    glow.lathe(0, 0, [[height - 0.22, base * 0.9], [height - 0.06, base * 0.9]], 12, light);
    mesh.lathe(0, 0, [[height - 0.06, base * 1.25], [height, base * 1.15], [height, 0]], 12, post);
    lit([0, height - 0.14, 0]);
  }
  // The lantern is lit when the lamp is: from dusk to dawn.
  return { geometry: made(mesh), lantern: { ...made(glow), dusk: true }, points, fittings };
}

export const signalKinds: PartKinds = {
  post: { about: 'A traffic light on a post at the side of the road.', numbers: { height: 3.2, arm: 0, heads: 1, cycle: 0, time: 0, phase: 0 } },
  mast: { about: 'A tall pole with an arm over the road that carries the lights above the lanes, and one more on the pole.', numbers: { height: 6, arm: 6, heads: 2, cycle: 0, time: 0, phase: 0 } },
  walk: { about: 'A signal for people on foot: one box on a short post.', numbers: { height: 2.6, arm: 0, heads: 1, cycle: 0, time: 0, phase: 0 } },
};
/**
 * The lights of a street, in two: those that come on at dusk (its lamps), and those lit all day (its signals).
 * They are two things for a scene to join a light to, because only so many of one light's places are lights at
 * once, and a crossing's signals would take them from its lamps.
 */
export function lampsAndSignals(all: Places): { fittings: Places; signals: Places } {
  const dusk = (light: Places['points'][number]) => ((light as { dusk?: number }).dusk ?? 0) > 0;
  return { fittings: { points: all.points.filter(dusk) }, signals: { points: all.points.filter(light => !dusk(light)) } };
}

export const signalLit = ['red', 'amber', 'green', 'none'] as const;
/** How many seconds a signal is amber after its green, and how many more every way is red before the street across has green. */
export const SIGNAL_AMBER = 4, SIGNAL_CLEAR = 2;
/** The shortest round a crossing's signals make, in seconds: each street its green, its amber and the red for all. */
export const SIGNAL_ROUND = 24;

/**
 * Which light of a signal is on at a time, in seconds, at a crossing whose signals go round once in `cycle`
 * seconds. Half the round is each street's: green, then amber for `SIGNAL_AMBER` seconds, then red, with every way
 * red for the last `SIGNAL_CLEAR` seconds before the street across has its green. `phase` 0 is the street that
 * has green first, and 1 the one across it (2 is 0 again, and so on): so two signals that face each other say the
 * same phase, and the two across them the other. A crossing and its traffic go by this one working.
 */
export function signalAt(time: number, cycle: number, phase = 0): 'green' | 'amber' | 'red' {
  const half = cycle / 2, at = time - phase * half, into = at - cycle * Math.floor(at / cycle);
  return into < half - SIGNAL_AMBER - SIGNAL_CLEAR ? 'green' : into < half - SIGNAL_CLEAR ? 'amber' : 'red';
}
/**
 * A signal's light: how strong, how wide a cone it is thrown in, and how far it reaches. A lit lens is a tenth as
 * strong as a street lamp's pool and is thrown ahead of it, not all round: it lies in a wet road before it and
 * touches what stands close in front of it, and is not what a street is seen by. (Stronger or wider, a red lens
 * paints the tree and the wall beside it red.)
 */
export const SIGNAL_GLOW = 2, SIGNAL_CONE = 40, SIGNAL_REACH = 30;
/**
 * A lens is a filter, and the light through a filter is purer than the filter's paint: each part of a lens's colour
 * is raised to this power for the light it throws. (The lens itself is drawn lit the same way.)
 */
export const SIGNAL_PURE = 1.6;
// (The housing's yellow is a dull one: a housing hangs beside a street lamp, and bright paint so near a lamp is
// burnt out by a camera set for the night.)
/** How far a lens stands out at its middle, how wide the black ring round it is, and how far the hood over it reaches. */
export const SIGNAL_BULGE = 0.022, SIGNAL_BEZEL = 0.03, SIGNAL_HOOD = 0.22;
export const signalColors = { color: '#2b2f33', housingColor: '#84691a', redColor: '#e03a2a', amberColor: '#f0b428', greenColor: '#2fc46a', walkColor: '#f2f0e6' };

/**
 * A traffic signal standing at the origin. Its lights face +x, toward traffic coming along the street from that
 * side, and the arm of a `mast` reaches toward +z, over the road. `lit` names the light that is on: it is in
 * `lantern`, for a scene to make glow, and the others are dark. `points` are where the lit lights are, and
 * `fittings` what light each is: its own colour, thrown the way it faces, at the middle of its lens. A signal
 * is lit all day. With a `cycle` it goes round by `time` (`signalAt`), `phase` saying which street of its crossing
 * it stands on; `lit` is then not asked.
 */
export function signalParts(props: Props, node: string): { geometry: Made; lantern: Made; points: Places; fittings: Places } {
  const { kind, read, tone, invalid, mesh } = setUp(props, node, signalKinds, signalColors);
  const height = read('height', 1, 20), arm = read('arm', 0, 30), heads = Math.round(read('heads', 1, 6));
  // With a `cycle` it goes round by the clock; with none, the light that is on is the one it is told.
  const cycle = read('cycle', 0, 86400), time = read('time', -1e7, 1e7), phase = read('phase', 0, 1e6);
  if (cycle > 0 && cycle < SIGNAL_ROUND) invalid(`cycle must be 0, or ${SIGNAL_ROUND} or more`);
  const on = cycle > 0 ? signalAt(time, cycle, Math.round(phase)) : oneOf(props, 'lit', signalLit, 'green', invalid), pole = tone('color'), housing = tone('housingColor');
  const glow = new Mesh(), points: Places = { points: [] }, fittings: Places = { points: [] };
  // A head, made facing +z with the foot of its box at the origin, then turned to face +x and set where it hangs.
  const head = (at: Vec3): void => {
    const box = new Mesh(), lamp = new Mesh(), walk = kind === 'walk';
    const lights: [string, Rgb][] = walk ? [['green', tone('walkColor')]] : [['green', tone('greenColor')], ['amber', tone('amberColor')], ['red', tone('redColor')]];
    const tall = walk ? 0.42 : 1.02, wide = walk ? 0.42 : 0.34;
    box.box([-wide / 2, 0, -0.1], [wide / 2, tall, 0.1], housing);
    // The door's two hinges down one side and its latch on the other.
    if (!walk) {
      for (const up of [0.2, 0.74]) box.box([-wide / 2 - 0.014, tall * up, 0.03], [-wide / 2, tall * up + 0.07, 0.1], shade(housing, 0.55));
      box.box([wide / 2, tall * 0.47, 0.05], [wide / 2 + 0.012, tall * 0.47 + 0.06, 0.1], shade(housing, 0.55));
    }
    lights.forEach(([name, color], i) => {
      const y = walk ? tall / 2 : 0.19 + i * 0.32, shown = walk ? on !== 'none' : on === name, radius = walk ? 0.15 : 0.105;
      const sides = walk ? 4 : 14, turn = (walk ? 45 : 0) * Math.PI / 180;
      const round = (k: number, far: number, out: number): Vec3 => [Math.cos(turn + k / sides * 2 * Math.PI) * far, y + Math.sin(turn + k / sides * 2 * Math.PI) * far, out];
      const into = shown ? lamp : box, tint = shown ? color : shade(color, 0.07);
      if (walk) into.face(Array.from({ length: sides }, (_, k) => round(k, radius, 0.104)), tint, [0, 0, 1]);
      else {
        // The lens is a shallow dome, brightest at its middle and dull toward its rim, as a lamp behind moulded glass is.
        const rings: [number, number][] = [[1, 0.62], [0.72, 0.86], [0.38, 1], [0, 1]];
        for (let ring = 0; ring + 1 < rings.length; ring++) {
          const [a, dull] = rings[ring], [b] = rings[ring + 1], za = 0.104 + SIGNAL_BULGE * (1 - a * a), zb = 0.104 + SIGNAL_BULGE * (1 - b * b);
          for (let k = 0; k < sides; k++) {
            const corners = b > 0 ? [round(k, radius * a, za), round(k + 1, radius * a, za), round(k + 1, radius * b, zb), round(k, radius * b, zb)] : [round(k, radius * a, za), round(k + 1, radius * a, za), [0, y, zb] as Vec3];
            into.face(corners, shade(tint, dull), [0, 0, 1]);
          }
        }
        // Round it a black ring, and over it a hood: a tunnel open underneath, long over the top and cut back down
        // its sides, black inside. It keeps the sun off the lens, and the lamp beside the signal off its face.
        const rim = radius + SIGNAL_BEZEL, black: Rgb = [0.012, 0.012, 0.014], outside = shade(housing, 0.42);
        for (let k = 0; k < sides; k++) box.face([round(k, radius, 0.102), round(k + 1, radius, 0.102), round(k + 1, rim, 0.102), round(k, rim, 0.102)], black, [0, 0, 1]);
        const steps = 10, from = -28 * Math.PI / 180, sweep = 236 * Math.PI / 180;
        const reach = (angle: number): number => 0.1 + SIGNAL_HOOD * (0.3 + 0.7 * Math.min(1, Math.max(0, (Math.sin(angle) + 0.47) / 0.9)));
        for (let k = 0; k < steps; k++) {
          const a = from + sweep * k / steps, b = from + sweep * (k + 1) / steps, mid = (a + b) / 2;
          for (const [far, tone2, way] of [[rim, outside, 1], [rim - 0.006, black, -1]] as const) {
            const at2 = (angle: number, out: number): Vec3 => [Math.cos(angle) * far, y + Math.sin(angle) * far, out];
            box.face([at2(a, 0.1), at2(b, 0.1), at2(b, reach(b)), at2(a, reach(a))], tone2, [Math.cos(mid) * way, Math.sin(mid) * way, 0]);
          }
        }
      }
      // A signal's light is its own colour, and faint beside a street lamp's.
      if (shown) {
        // The light is at the middle of the lens that is lit, a hand's width out from it, and is thrown the way the lens faces.
        const position: Vec3 = [at[0] + 0.12, at[1] + y, at[2]], most = Math.max(1e-6, ...color), own = color.map(part => Math.min(1, most) * (part / most) ** SIGNAL_PURE) as Vec3;
        points.points.push({ position, color: own, intensity: 1.5 });
        fittings.points.push({ position, color: own, kind: 'spot', aim: [1, -0.12, 0], cone: SIGNAL_CONE, penumbra: 1, intensity: SIGNAL_GLOW, range: SIGNAL_REACH, shadow: 0 } as unknown as Places['points'][number]);
      }
    });
    for (const [part, into] of [[box, mesh], [lamp, glow]] as const) into.place({ ...made(part), glass: [] }, at, [0, 0, -1], [0, 1, 0], [1, 0, 0]);
  };
  if (kind === 'mast') {
    mesh.lathe(0, 0, [[0, 0.2], [0.3, 0.2], [0.34, 0.13], [height, 0.09], [height, 0]], 12, pole);
    tube(mesh, [[0, height - 0.5, 0], [0, height - 0.32, arm * 0.3], [0, height - 0.25, arm]], 0.06, pole);
    for (let i = 0; i < heads; i++) {
      const z = arm * (heads === 1 ? 0.85 : 0.45 + 0.5 * i / (heads - 1));
      // Hung from the arm by a clamp round it, a drop pipe, and a plate on the head's top.
      const along = Math.min(1, Math.max(0, (z - arm * 0.3) / Math.max(arm * 0.7, 1e-6))), level = height - 0.32 + 0.07 * along;
      mesh.box([-0.02, height - 0.42, z - 0.02], [0.02, level, z + 0.02], pole);
      mesh.box([-0.08, level - 0.08, z - 0.035], [0.08, level + 0.08, z + 0.035], shade(pole, 1.25));
      mesh.box([0.04, height - 0.435, z - 0.07], [0.16, height - 0.42, z + 0.07], pole);
      head([0.1, height - 0.42 - 1.02, z]);
    }
    head([0.12, Math.min(3, height * 0.5), 0.26]);
    mesh.box([0, Math.min(3, height * 0.5) + 0.4, 0.05], [0.06, Math.min(3, height * 0.5) + 0.46, 0.26], pole);
  } else {
    const tall = kind === 'walk' ? 0.42 : 1.02;
    mesh.lathe(0, 0, [[0, 0.1], [0.04, 0.1], [0.08, 0.05], [height, 0.05], [height, 0]], 10, pole);
    for (let i = 0; i < heads; i++) head([0.11, height - tall - 0.05 - i * (tall + 0.08), 0]);
  }
  return { geometry: made(mesh), lantern: made(glow), points, fittings };
}
