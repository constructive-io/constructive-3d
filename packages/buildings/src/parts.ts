import { fail } from '@constructive-3d/core';
import { written } from '@constructive-3d/kit';

/**
 * The parts a building is finished with: a window, a door, a roof. Each is a function of a few numbers.
 *
 * A window or a door fills an opening in a wall. It is built in the opening's own frame: x across it, y up it, and z
 * out of the wall, with the opening's lower left corner at the origin. A roof covers a rectangle: x and y along its
 * two sides and z up.
 */
import { colorOf, type Invalid, isOn, Mesh, oneOf, type PartMesh, type Props, reader, type Rgb, shade, type Vec3 } from './mesh.js';
import { balusterKinds, balusterRun, capitals, consoleBracket, friezeBand, newelPost, roundColumn } from './ornament.js';
import { area2, loopsOf, outlined, type Pt, skeleton, triangulate, within } from './skeleton.js';
import { surfaceImage } from './surface-image.js';

export { glassOf, type PartMesh } from './mesh.js';

/** The opening cut back into the wall: its sides, and the wall left above an arched top. Returns the arch's points. */
function opening(mesh: Mesh, w: number, h: number, depth: number, arch: number, wall: Rgb, inside: Rgb): Vec3[] {
  const rise = Math.min(arch * w / 2, h * 0.6), spring = h - rise;
  // The top edge of the opening, left to right: a straight line, or half an ellipse.
  const top: [number, number][] = [];
  const steps = rise > 1e-9 ? 10 : 1;
  for (let i = 0; i <= steps; i++) {
    const a = Math.PI * i / steps;
    top.push(rise > 1e-9 ? [w / 2 - w / 2 * Math.cos(a), spring + rise * Math.sin(a)] : [i * w, h]);
  }
  for (let i = 0; i < steps; i++) {
    const [ax, ay] = top[i], [bx, by] = top[i + 1];
    // The wall between the arch and the top of the piece, and the underside of the arch.
    if (rise > 1e-9) mesh.face([[ax, ay, 0], [bx, by, 0], [bx, h, 0], [ax, h, 0]], wall, [0, 0, 1]);
    mesh.face([[ax, ay, 0], [bx, by, 0], [bx, by, -depth], [ax, ay, -depth]], inside, [w / 2 - (ax + bx) / 2, -1, 0]);
  }
  mesh.face([[0, 0, 0], [0, spring, 0], [0, spring, -depth], [0, 0, -depth]], inside, [1, 0, 0]);
  mesh.face([[w, 0, 0], [w, spring, 0], [w, spring, -depth], [w, 0, -depth]], inside, [-1, 0, 0]);
  mesh.face([[0, 0, 0], [w, 0, 0], [w, 0, -depth], [0, 0, -depth]], inside, [0, 1, 0]);
  return top.map(([x, y]) => [x, y, -depth]);
}

/** A band that follows an arch over an opening `w` wide: from `inner` to `outer` beyond the opening's edge, standing `depth` out. */
function archBand(mesh: Mesh, w: number, spring: number, rise: number, inner: number, outer: number, depth: number, color: Rgb): void {
  const steps = 10, at = (i: number, by: number): [number, number] => {
    const a = Math.PI * i / steps;
    return [w / 2 - (w / 2 + by) * Math.cos(a), spring + (rise + by) * Math.sin(a)];
  };
  for (let i = 0; i < steps; i++) {
    const [ax, ay] = at(i, inner), [bx, by] = at(i + 1, inner), [cx, cy] = at(i + 1, outer), [dx, dy] = at(i, outer);
    mesh.face([[ax, ay, depth], [bx, by, depth], [cx, cy, depth], [dx, dy, depth]], color, [0, 0, 1]);
    mesh.face([[dx, dy, 0], [cx, cy, 0], [cx, cy, depth], [dx, dy, depth]], color, [(cx + dx) / 2 - w / 2, 1, 0]);
    if (inner > 1e-9) mesh.face([[ax, ay, 0], [bx, by, 0], [bx, by, depth], [ax, ay, depth]], shade(color, 0.85), [w / 2 - (ax + bx) / 2, -1, 0]);
  }
}

interface Surround {
  arch: number; trim: number; sill: number; hood: number; color: Rgb; sillColor: Rgb;
  scroll?: boolean; keystone?: number; keyColor?: Rgb; colonnettes?: number; capitalColor?: Rgb;
}

/**
 * The casing round an opening, a sill under it and a hood over it, standing out from the wall. Over an arch the
 * casing and the hood follow the arch. A keystone sits at the top, and a slim column can stand at each side.
 */
function surround(mesh: Mesh, w: number, h: number, { arch, trim, sill, hood, color, sillColor, scroll = false, keystone = 0, keyColor = color, colonnettes = 0, capitalColor = color }: Surround): void {
  const stand = 0.04, rise = arch > 0 ? Math.min(arch * w / 2, h * 0.6) : 0, top = h - rise;
  if (trim > 0) {
    mesh.box([-trim, 0, 0], [0, top, stand], color);
    mesh.box([w, 0, 0], [w + trim, top, stand], color);
    if (rise > 0) archBand(mesh, w, top, rise, 0, trim, stand, color);
    else mesh.box([-trim, h, 0], [w + trim, h + trim, stand], color);
  }
  if (sill > 0) {
    // The sill stands out past the casing each side and falls to its front edge; a board under it closes the
    // joint with the wall, and the sill's nose throws a line of shade on that.
    const x0 = -trim - 0.04, x1 = w + trim + 0.04, fall = Math.min(0.02, sill * 0.25);
    mesh.box([x0, -0.07, 0], [x1, -fall, sill], sillColor);
    mesh.face([[x0, 0, 0], [x1, 0, 0], [x1, -fall, sill], [x0, -fall, sill]], sillColor, [0, 1, 0.2]);
    mesh.face([[x0, -fall, 0], [x0, 0, 0], [x0, -fall, sill]], shade(sillColor, 0.9), [-1, 0, 0]);
    mesh.face([[x1, -fall, 0], [x1, 0, 0], [x1, -fall, sill]], shade(sillColor, 0.9), [1, 0, 0]);
    mesh.box([-trim, -0.15, 0], [w + trim, -0.07, Math.min(0.022, sill * 0.4)], shade(sillColor, 0.97));
  }
  if (hood > 0 && rise > 0) {
    // A hood that follows the arch, further out than the casing, coming down on a block each side.
    archBand(mesh, w, top, rise, trim, trim + 0.08, hood * 0.6, color);
    for (const x of [-trim - 0.09, w + trim - 0.01]) mesh.box([x, top - 0.16, 0], [x + 0.1, top, hood * 0.7], color);
  } else if (hood > 0) {
    const base = h + trim;
    mesh.box([-trim - hood * 0.6, base, 0], [w + trim + hood * 0.6, base + 0.09, hood], color);
    // Two brackets carry the hood.
    consoleBracket(mesh, -trim, -trim + 0.08, base, scroll ? 0.3 : 0.16, hood * 0.7, scroll, color);
    consoleBracket(mesh, w + trim - 0.08, w + trim, base, scroll ? 0.3 : 0.16, hood * 0.7, scroll, color);
  }
  if (keystone > 0) {
    const low = h + (rise > 0 ? -0.02 : trim * 0.15), high = h + trim + (hood > 0 ? 0.09 : 0) + keystone * 0.5, z = stand + (hood > 0 ? hood * 0.6 : 0) + 0.025;
    mesh.face([[w / 2 - keystone * 0.36, low, z], [w / 2 + keystone * 0.36, low, z], [w / 2 + keystone * 0.5, high, z], [w / 2 - keystone * 0.5, high, z]], keyColor, [0, 0, 1]);
    mesh.box([w / 2 - keystone * 0.36, low, 0], [w / 2 + keystone * 0.36, high, z - 0.001], shade(keyColor, 0.85));
  }
  if (colonnettes > 0) {
    const radius = colonnettes / 2;
    for (const x of [-Math.max(trim, colonnettes) / 2, w + Math.max(trim, colonnettes) / 2]) {
      roundColumn(mesh, x, stand + radius, 0, top, radius / 1.36, { sides: 8, capital: 'corinthian', color, capitalColor });
    }
  }
}

/**
 * A double-hung window, as a joiner makes it. The frame lines the opening: a jamb each side and a head, and a sill
 * that slopes out to shed water. In it two sashes, each a frame of stiles and rails round its own glass: the upper
 * is the outer one, the lower stands a sash's thickness behind it, and their meeting rails overlap. So from the
 * street the glass of the lower half is deeper in the wall than the glass of the upper, each sash throws its own
 * line of shade, and the jamb shows its depth. `depth` is from the face of the wall to the lower sash's glass.
 */
function hung(mesh: Mesh, w: number, h: number, depth: number, frame: number, columns: number, tones: { wall: Rgb; trimColor: Rgb; frameColor: Rgb; sash: Rgb; glass: Rgb }): void {
  const { wall, trimColor, frameColor, sash, glass } = tones;
  opening(mesh, w, h, depth, 0, wall, shade(trimColor, 0.8));
  // From the back: the lower sash's glass, the lower sash, the upper sash's glass, the upper sash.
  const thick = 0.036, set = 0.018, lower = -depth + set, upper = lower + thick + 0.004, stop = upper + 0.012;
  const stile = frame * 0.8, rail = frame * 0.8, foot = frame * 1.35, meet = (h + frame * 0.6) / 2, lap = frame * 0.42;
  // The frame: jambs and head as deep as both sashes and the stop that keeps the outer one in.
  mesh.box([0, 0, -depth], [frame * 0.55, h, stop], frameColor, false, 'bld');
  mesh.box([w - frame * 0.55, 0, -depth], [w, h, stop], frameColor, false, 'brd');
  mesh.box([frame * 0.55, h - frame * 0.55, -depth], [w - frame * 0.55, h, stop], frameColor, false, 'blr');
  // The sill inside the opening: it rises a little toward the sash, so rain runs off its front.
  const lip = frame * 0.5;
  mesh.face([[0, 0, 0], [w, 0, 0], [w, lip, lower], [0, lip, lower]], shade(frameColor, 1.02), [0, 1, 0.2]);
  const x0 = frame * 0.55, x1 = w - frame * 0.55;
  const one = (y0: number, y1: number, face: number, low: number, high: number): void => {
    // A sash: two stiles, a rail under and a rail over, its glass set back from their face, and its bars.
    // (What of a sash is behind its glass is not seen, and is not made.)
    const back = face - set;
    mesh.box([x0, y0, back], [x0 + stile, y1, face], sash, false, 'bl');
    mesh.box([x1 - stile, y0, back], [x1, y1, face], sash, false, 'br');
    mesh.box([x0 + stile, y0, back], [x1 - stile, y0 + low, face], sash, false, 'blr');
    mesh.box([x0 + stile, y1 - high, back], [x1 - stile, y1, face], sash, false, 'blr');
    mesh.face([[x0 + stile, y0 + low, face - set], [x1 - stile, y0 + low, face - set], [x1 - stile, y1 - high, face - set], [x0 + stile, y1 - high, face - set]], glass, [0, 0, 1], true);
    for (let i = 1; i < columns; i++) {
      const x = x0 + stile + (x1 - x0 - 2 * stile) * i / columns, bar = frame * 0.4;
      mesh.box([x - bar / 2, y0 + low, face - set], [x + bar / 2, y1 - high, face - 0.006], sash, false, 'btd');
    }
  };
  one(lip, meet + lap, lower, foot, rail);
  one(meet - lap, h - frame * 0.55, upper, rail, rail);
}

export const windowDefaults = {
  width: 1.1, height: 1.5, depth: 0.12, frame: 0.06, columns: 1, rows: 2, arch: 0, trim: 0.1, sill: 0.08, hood: 0, pediment: 0, scroll: 0, keystone: 0,
  colonnettes: 0,
};

/**
 * A window: the opening set back into the wall, glass, a frame with glazing bars, and its surround. The sashes can be
 * painted their own colour (`sashColor`), as can a keystone (`keyColor`) and the heads of the slim columns beside it.
 */
export function windowMesh(props: Props, node: string): PartMesh {
  const invalid: Invalid = message => fail('invalid-geometry', `${node}: ${message}`);
  const read = reader(props, windowDefaults, invalid);
  const w = read('width', 0.05), h = read('height', 0.05), depth = read('depth', 0, 2), frame = Math.min(read('frame', 0, 1), w / 4, h / 4);
  const columns = Math.round(read('columns', 1, 24)), rows = Math.round(read('rows', 1, 24)), arch = read('arch', 0, 1);
  const frameColor = colorOf(props, 'frameColor', '#f2efe6', invalid), glass = colorOf(props, 'glassColor', '#27384a', invalid);
  const wall = colorOf(props, 'wallColor', '#c9b79a', invalid);
  const trimColor = props.trimColor === undefined ? frameColor : colorOf(props, 'trimColor', '', invalid);
  const sillColor = props.sillColor === undefined ? trimColor : colorOf(props, 'sillColor', '', invalid);
  const mesh = new Mesh();
  const sash = props.sashColor === undefined ? frameColor : colorOf(props, 'sashColor', '', invalid);
  // A window of two sashes that slide past each other, one over the other, is built as that: see `hung`.
  if (rows === 2 && !(arch > 0) && h > 0.8) hung(mesh, w, h, Math.max(depth, 0.13), frame, columns, { wall, trimColor, frameColor, sash, glass });
  else {
    const top = opening(mesh, w, h, depth, arch, wall, shade(trimColor, 0.8));
    const spring = top[0][1];
    // The glass, in one piece: the upright part and whatever is under the arch.
    mesh.face([[0, 0, -depth], [w, 0, -depth], ...[...top].reverse()], glass, [0, 0, 1], true);
    // The frame and its bars stand a little proud of the glass.
    const front = -depth + 0.035, bar = frame * 0.55;
    mesh.box([0, 0, -depth], [frame, spring, front], frameColor, false, 'bld');
    mesh.box([w - frame, 0, -depth], [w, spring, front], frameColor, false, 'brd');
    mesh.box([frame, 0, -depth], [w - frame, frame, front], frameColor, false, 'bdlr');
    mesh.box([frame, spring - frame, -depth], [w - frame, spring, front], frameColor, false, 'blr');
    if (props.sashColor !== undefined) {
    // The sash inside the frame, in its own colour.
      const edge = frame * 0.6, proud = front - 0.008;
      mesh.box([frame, frame, -depth], [frame + edge, spring - frame, proud], sash);
      mesh.box([w - frame - edge, frame, -depth], [w - frame, spring - frame, proud], sash);
      mesh.box([frame + edge, frame, -depth], [w - frame - edge, frame + edge, proud], sash);
      mesh.box([frame + edge, spring - frame - edge, -depth], [w - frame - edge, spring - frame, proud], sash);
    }
    for (let i = 1; i < columns; i++) {
      const x = frame + (w - 2 * frame) * i / columns;
      mesh.box([x - bar / 2, frame, -depth], [x + bar / 2, spring - frame, front], sash, false, 'btd');
    }
    for (let i = 1; i < rows; i++) {
      const y = frame + (spring - 2 * frame) * i / rows;
      mesh.box([frame, y - bar / 2, -depth], [w - frame, y + bar / 2, front], sash, false, 'blr');
    }
  }
  const trim = read('trim', 0, 1), hood = read('hood', 0, 1), pediment = read('pediment', 0, 1);
  surround(mesh, w, h, {
    arch, trim, sill: read('sill', 0, 1), hood, color: trimColor, sillColor, scroll: isOn(read('scroll')), keystone: read('keystone', 0, 1),
    keyColor: props.keyColor === undefined ? trimColor : colorOf(props, 'keyColor', '', invalid), colonnettes: read('colonnettes', 0, 0.5),
    capitalColor: props.capitalColor === undefined ? trimColor : colorOf(props, 'capitalColor', '', invalid),
  });
  if (pediment > 0 && hood > 0 && !(arch > 0)) gablet(mesh, -trim - hood * 0.6, w + trim + hood * 0.6, h + trim + 0.09, pediment, hood, trimColor);
  return mesh.mesh;
}

/** A small triangular gable, as over a window or a porch: `pitch` 1 rises a quarter of its width. */
function gablet(mesh: Mesh, x0: number, x1: number, y: number, pitch: number, out: number, color: Rgb): void {
  const mid = (x0 + x1) / 2, top = y + (x1 - x0) * 0.25 * pitch, edge = 0.06;
  mesh.face([[x0, y, out], [x1, y, out], [mid, top, out]], shade(color, 0.92), [0, 0, 1]);
  mesh.face([[x0, y, 0], [x0, y, out], [mid, top, out], [mid, top, 0]], color, [-1, 1, 0]);
  mesh.face([[x1, y, 0], [x1, y, out], [mid, top, out], [mid, top, 0]], color, [1, 1, 0]);
  // A raised edge along the two slopes.
  for (const [ax, bx] of [[x0, mid], [x1, mid]]) {
    const lean = (top - y) / Math.abs(bx - ax) * edge;
    mesh.face([[ax, y, out + 0.03], [ax + Math.sign(bx - ax) * edge * 1.6, y, out + 0.03], [bx, top - lean * 1.6, out + 0.03], [bx, top, out + 0.03]], color, [0, 0, 1]);
  }
}

export const doorDefaults = {
  width: 1.1, height: 2.3, depth: 0.15, frame: 0.07, panels: 3, columns: 2, transom: 0, arch: 0, trim: 0.12, hood: 0, glazed: 0, doors: 1, bell: 0, number: 0,
};

/**
 * A door: the opening, a leaf with raised panels, a light over it, and its surround. `doors` over 1 is that many
 * doors side by side in the one opening, as the flats of a house have: a post between them, and each with its own
 * panels, handle and letter plate. An opening 0.6 deep or more is a vestibule: its floor is tiled, and its sides
 * are panelled to the height of a chair rail.
 */
/** The ten figures, each a line drawn through points on a grid two wide and four high. */
const figures: readonly (readonly [number, number])[][] = [
  [[0, 0.6], [0.6, 0], [1.4, 0], [2, 0.6], [2, 3.4], [1.4, 4], [0.6, 4], [0, 3.4], [0, 0.6]],
  [[0.5, 3.2], [1.2, 4], [1.2, 0]],
  [[0, 3.4], [0.6, 4], [1.4, 4], [2, 3.4], [2, 2.6], [0, 0], [2, 0]],
  [[0, 4], [2, 4], [1, 2.4], [2, 1.6], [2, 0.6], [1.4, 0], [0.6, 0], [0, 0.6]],
  [[1.5, 0], [1.5, 4], [0, 1.2], [2, 1.2]],
  [[2, 4], [0, 4], [0, 2.3], [1.4, 2.3], [2, 1.7], [2, 0.6], [1.4, 0], [0, 0]],
  [[2, 4], [0.8, 4], [0, 3], [0, 0.6], [0.6, 0], [1.4, 0], [2, 0.6], [2, 1.6], [1.4, 2.2], [0, 2.2]],
  [[0, 4], [2, 4], [0.7, 0]],
  [[0.5, 2.1], [0, 2.7], [0, 3.4], [0.6, 4], [1.4, 4], [2, 3.4], [2, 2.7], [1.5, 2.1], [0.5, 2.1], [0, 1.5], [0, 0.6], [0.6, 0], [1.4, 0], [2, 0.6], [2, 1.5], [1.5, 2.1]],
  [[0, 0], [1.2, 0], [2, 1], [2, 3.4], [1.4, 4], [0.6, 4], [0, 3.4], [0, 2.4], [0.6, 1.8], [2, 1.8]],
];

/**
 * A house's number: a dark plate on the wall with brass figures standing off it, `tall` high. `x` and `y` are the
 * plate's left (its middle, with `middle`) and foot; `proud` is how far what it is fixed to stands off the wall. Each stroke of a figure is a flat strip between two points of its line.
 */
function numberPlate(mesh: Mesh, number: number, x: number, y: number, tall: number, proud = 0, middle = false): void {
  const digits = String(Math.round(number)), unit = tall / 4, pad = tall * 0.3, step = unit * 3.1, thick = unit * 0.42;
  const wide = pad * 2 + step * digits.length - unit * 1.1;
  if (middle) x -= wide / 2;
  mesh.box([x, y, 0], [x + wide, y + tall + pad * 2, proud + 0.012], [0.09, 0.09, 0.1]);
  const brass: Rgb = [0.72, 0.6, 0.26];
  [...digits].forEach((digit, place) => {
    const line = figures[Number(digit)], ox = x + pad + place * step, oy = y + pad;
    for (let i = 0; i + 1 < line.length; i++) {
      const [ax, ay] = line[i], [bx, by] = line[i + 1], long = Math.hypot(bx - ax, by - ay) || 1;
      // Across the stroke, half its thickness; and along it, as much again past each end, so strokes meet.
      const nx = -(by - ay) / long * thick / 2, ny = (bx - ax) / long * thick / 2, ex = (bx - ax) / long * thick / 2, ey = (by - ay) / long * thick / 2;
      const at = (px: number, py: number): Vec3 => [ox + px, oy + py, proud + 0.017];
      mesh.face([at(ax * unit - ex - nx, ay * unit - ey - ny), at(bx * unit + ex - nx, by * unit + ey - ny), at(bx * unit + ex + nx, by * unit + ey + ny), at(ax * unit - ex + nx, ay * unit - ey + ny)], brass, [0, 0, 1]);
    }
  });
}

export function doorMesh(props: Props, node: string): PartMesh {
  const invalid: Invalid = message => fail('invalid-geometry', `${node}: ${message}`);
  const read = reader(props, doorDefaults, invalid);
  const w = read('width', 0.05), h = read('height', 0.05), depth = read('depth', 0, 2), frame = Math.min(read('frame', 0, 1), w / 4, h / 4);
  const panels = Math.round(read('panels', 0, 12)), columns = Math.round(read('columns', 1, 6));
  const transom = read('transom', 0, 0.5), arch = read('arch', 0, 1), glazed = read('glazed', 0, 1);
  const leaf = colorOf(props, 'color', '#5a3a22', invalid), frameColor = colorOf(props, 'frameColor', '#f2efe6', invalid);
  const glass = colorOf(props, 'glassColor', '#27384a', invalid), wall = colorOf(props, 'wallColor', '#c9b79a', invalid);
  const trimColor = props.trimColor === undefined ? frameColor : colorOf(props, 'trimColor', '', invalid);
  const mesh = new Mesh();
  const top = opening(mesh, w, h, depth, arch, wall, shade(trimColor, 0.8));
  const spring = top[0][1], front = -depth + 0.04;
  // The leaf reaches up to the light over the door, if there is one; the arch, if any, is glass.
  const head = arch > 0 ? spring : h * (1 - transom);
  mesh.face([[0, 0, -depth], [w, 0, -depth], [w, head, -depth], [0, head, -depth]], leaf, [0, 0, 1]);
  if (head < h - 1e-9 || arch > 0) {
    const light: Vec3[] = [[0, head, -depth], [w, head, -depth], ...[...top].reverse()];
    mesh.face(light.filter((p, i, all) => !i || p.join() !== all[i - 1].join()), glass, [0, 0, 1], true);
    mesh.box([0, head - frame / 2, -depth], [w, head + frame / 2, front], frameColor);
  }
  mesh.box([0, 0, -depth], [frame, spring, front], frameColor);
  mesh.box([w - frame, 0, -depth], [w, spring, front], frameColor);
  if (!(arch > 0)) mesh.box([frame, h - frame, -depth], [w - frame, h, front], frameColor);
  const doors = Math.round(read('doors', 1, 4));
  // A wide door is two leaves that meet in the middle, each with its own panels and its own handle.
  const leaves = doors === 1 && w > 1.35 ? 2 : 1, across = Math.max(columns, leaves);
  // Dark paint still has to show its panels: the raised field is lifted a little whatever the colour, and the
  // groove round it is darker.
  const lift = (tone: Rgb, by: number): Rgb => [Math.min(1, tone[0] * 1.2 + by), Math.min(1, tone[1] * 1.2 + by), Math.min(1, tone[2] * 1.2 + by)];
  const field = lift(leaf, 0.03), groove = shade(leaf, 0.55), stileTone = lift(leaf, 0.012);
  // Raised panels, in rows; the upper `glazed` share of the rows is glass. The bottom rail is deeper than the rest.
  const gap = 0.09, kick = Math.min(0.22, head * 0.1), inner = [frame + gap, w - frame - gap], low = kick, high = head - frame / 2 - gap;
  const brass: Rgb = [0.6, 0.5, 0.2], grip = head * 0.43;
  const each = (w - frame * (doors + 1)) / doors;
  for (let door = 0; door < doors && doors > 1; door++) {
    // One door of several: between its posts, a bottom rail, its panels, a handle at its right and a plate for letters.
    const a = frame + door * (each + frame), b = a + each, cols = Math.max(1, Math.round(columns / doors));
    if (door) {
      mesh.box([a - frame, 0, -depth], [a, h, front], frameColor);
      mesh.box([a - frame - 0.012, 0, front], [a + 0.012, h, front + 0.012], shade(frameColor, 0.94));
    }
    mesh.box([a, 0.03, -depth], [b, kick - 0.03, -depth + 0.012], stileTone);
    for (let row = 0; row < panels; row++) for (let column = 0; column < cols; column++) {
      const x0 = a + gap + (each - 2 * gap) * column / cols + (column ? gap / 2 : 0), x1 = a + gap + (each - 2 * gap) * (column + 1) / cols - (column < cols - 1 ? gap / 2 : 0);
      const y0 = low + (high - low) * row / panels + (row ? gap / 2 : 0), y1 = low + (high - low) * (row + 1) / panels - (row < panels - 1 ? gap / 2 : 0);
      if (row >= panels - Math.round(glazed * panels)) { mesh.box([x0, y0, -depth], [x1, y1, -depth + 0.008], glass, true); continue; }
      mesh.box([x0, y0, -depth], [x1, y1, -depth + 0.004], groove);
      const edge = Math.min(0.035, (x1 - x0) / 5, (y1 - y0) / 5);
      mesh.box([x0 + edge, y0 + edge, -depth], [x1 - edge, y1 - edge, -depth + 0.024], field);
    }
    mesh.box([b - 0.075, grip - 0.09, -depth], [b - 0.025, grip + 0.09, -depth + 0.012], shade(brass, 0.8));
    mesh.box([b - 0.07, grip - 0.02, -depth], [b - 0.03, grip + 0.02, -depth + 0.065], brass);
    mesh.box([(a + b) / 2 - 0.11, grip - 0.3, -depth], [(a + b) / 2 + 0.11, grip - 0.25, -depth + 0.03], shade(brass, 0.9));
  }
  if (doors === 1) mesh.box([frame, 0.03, -depth], [w - frame, kick - 0.03, -depth + 0.012], stileTone);
  for (let row = 0; row < panels && doors === 1; row++) {
    for (let column = 0; column < across; column++) {
      const x0 = inner[0] + (inner[1] - inner[0]) * column / across + (column ? gap / 2 : 0);
      const x1 = inner[0] + (inner[1] - inner[0]) * (column + 1) / across - (column < across - 1 ? gap / 2 : 0);
      const y0 = low + (high - low) * row / panels + (row ? gap / 2 : 0), y1 = low + (high - low) * (row + 1) / panels - (row < panels - 1 ? gap / 2 : 0);
      const isGlass = row >= panels - Math.round(glazed * panels);
      if (isGlass) { mesh.box([x0, y0, -depth], [x1, y1, -depth + 0.008], glass, true); continue; }
      // A groove, then the field standing out of it with a narrower face.
      mesh.box([x0, y0, -depth], [x1, y1, -depth + 0.004], groove);
      const edge = Math.min(0.035, (x1 - x0) / 5, (y1 - y0) / 5);
      mesh.box([x0 + edge, y0 + edge, -depth], [x1 - edge, y1 - edge, -depth + 0.024], field);
    }
  }
  if (leaves === 2) mesh.box([w / 2 - 0.007, 0.03, -depth], [w / 2 + 0.007, head - frame / 2, -depth + 0.006], shade(leaf, 0.35));
  // The handle: a plate on the stile and a knob standing off it. On two leaves, one each side of where they meet.
  for (const x of doors > 1 ? [] : leaves === 2 ? [w / 2 - 0.085, w / 2 + 0.035] : [w - frame - 0.14]) {
    mesh.box([x, grip - 0.09, -depth], [x + 0.05, grip + 0.09, -depth + 0.012], shade(brass, 0.8));
    mesh.box([x + 0.005, grip - 0.02, -depth], [x + 0.045, grip + 0.02, -depth + 0.065], brass);
  }
  // The threshold: a worn board across the foot of the opening, its nose a little out past the frame.
  mesh.box([0, 0, -depth], [w, 0.035, 0.025], colorOf(props, 'sillColor', '#8d8478', invalid));
  if (depth >= 0.6) {
    // A vestibule. Its floor: small tiles of two colours, laid as a chequer inside a border.
    const pale: Rgb = [0.72, 0.69, 0.62], dark: Rgb = [0.3, 0.22, 0.19], edge = 0.07, tile = 0.14;
    const nx = Math.max(1, Math.round((w - 2 * edge) / tile)), nz = Math.max(1, Math.round((depth - 0.06 - 2 * edge) / tile));
    mesh.face([[0, 0.036, -depth + 0.04], [w, 0.036, -depth + 0.04], [w, 0.036, 0], [0, 0.036, 0]], shade(dark, 1.1), [0, 1, 0]);
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
      const x0 = edge + (w - 2 * edge) * i / nx, x1 = edge + (w - 2 * edge) * (i + 1) / nx, z0 = -depth + 0.04 + edge + (depth - 0.04 - 2 * edge) * k / nz, z1 = -depth + 0.04 + edge + (depth - 0.04 - 2 * edge) * (k + 1) / nz;
      if ((i + k) % 2 === 0) mesh.face([[x0, 0.0375, z0], [x1, 0.0375, z0], [x1, 0.0375, z1], [x0, 0.0375, z1]], pale, [0, 1, 0]);
    }
    // A lamp hung from its ceiling: a short rod and a pale glass shade.
    mesh.box([w / 2 - 0.012, h - 0.1, -depth / 2 - 0.012], [w / 2 + 0.012, h, -depth / 2 + 0.012], [0.3, 0.26, 0.16]);
    mesh.box([w / 2 - 0.05, h - 0.13, -depth / 2 - 0.05], [w / 2 + 0.05, h - 0.1, -depth / 2 + 0.05], [0.42, 0.36, 0.2]);
    mesh.box([w / 2 - 0.085, h - 0.3, -depth / 2 - 0.085], [w / 2 + 0.085, h - 0.13, -depth / 2 + 0.085], [0.95, 0.92, 0.82]);
    // Its sides: a skirting, a panel in a frame, and a rail over them.
    for (const [x, out] of [[0, 1], [w, -1]] as const) {
      const z0 = -depth + 0.06, z1 = -0.04, rail = Math.min(1.0, spring * 0.42), sx = (by: number): number => x + out * by;
      const slab = (y0: number, y1: number, za: number, zb: number, by: number, tone: Rgb) => mesh.box([Math.min(x, sx(by)), y0, za], [Math.max(x, sx(by)), y1, zb], tone);
      slab(0.036, 0.16, z0, z1, 0.022, frameColor);
      slab(rail - 0.05, rail, z0, z1, 0.03, frameColor);
      slab(0.16, rail - 0.05, z0, z0 + 0.08, 0.014, frameColor);
      slab(0.16, rail - 0.05, z1 - 0.08, z1, 0.014, frameColor);
      slab(0.24, rail - 0.13, z0 + 0.16, z1 - 0.16, 0.01, shade(frameColor, 0.95));
    }
  }
  const cased = read('trim', 0, 1);
  surround(mesh, w, h, { arch, trim: cased, sill: 0, hood: read('hood', 0, 1), color: trimColor, sillColor: trimColor });
  // A bell for each door, on the casing by the latch: a brass plate and its button.
  if (isOn(read('bell'))) for (let door = 0; door < doors; door++) {
    // (One door's is on its own frame, where a column beside the door cannot hide it.)
    const x = doors === 1 ? w - frame / 2 : w + Math.max(cased, 0.06) / 2, y = 1.18 + door * 0.13, z = doors === 1 ? front : 0.04;
    mesh.box([x - 0.02, y - 0.045, z - 0.04], [x + 0.02, y + 0.045, z + 0.008], shade(brass, 1.15));
    mesh.box([x - 0.009, y - 0.009, z + 0.008], [x + 0.009, y + 0.009, z + 0.016], [0.12, 0.1, 0.08]);
  }
  // The house's number on the wall beside the door, and the next one under it for each further door.
  const number = Math.round(read('number', 0, 99999));
  // One door with a casing wide enough has it over the door, in the middle of the casing's head.
  if (number > 0 && doors === 1 && cased >= 0.075 && !(arch > 0)) numberPlate(mesh, number, w / 2, h + cased / 2 - 0.036, 0.045, 0.05, true);
  else if (number > 0) for (let door = 0; door < doors; door++) numberPlate(mesh, number + door * 2, w + cased + 0.07, 1.55 - door * 0.15, 0.075);
  return mesh.mesh;
}

export const roofKinds = ['flat', 'hip', 'gable', 'shed', 'mansard'] as const;
export const roofDefaults = {
  width: 8, depth: 10, pitch: 30, overhang: 0.3, parapet: 0.5, rise: 2.4, dormers: 0, dormerWidth: 1.3, dormerHeight: 1.4,
  fall: 0, drain: -1, age: 0, courses: 0, gutter: 0, bars: 0, cross: 0, crossSide: 0, crossAt: 0.5,
};
/** What a flat roof is covered with. */
export const roofFinishes = ['plain', 'gravel', 'mineral', 'membrane'] as const;
/** A number from 0 to 1 that is always the same for the same two numbers: where a patch is, how pale a strip. */
const roofChance = (a: number, b: number): number => { const v = Math.sin(a * 127.1 + b * 311.7 + 0.5) * 43758.5453; return v - Math.floor(v); };

/**
 * A roof over a rectangle `width` by `depth`.
 *
 * - `flat`: a deck with a low wall (`parapet`) round it.
 * - `hip`: four slopes at `pitch`, meeting in a ridge along the longer side. Its height is half the shorter side
 *   times tan(pitch).
 * - `gable`: two slopes and an upright triangle of wall at each end. `ridge` (`x` or `y`) says which way it runs.
 * - `shed`: one slope, rising along y; with `low back` it falls along y, as a lean-to against a house does.
 * - `mansard`: steep slopes `rise` high, then a flat top.
 *
 * `dormers` puts that many windows in small gabled boxes along each of the two slopes beside the ridge of a hip or
 * a gable, or along the front and back of a mansard. Over an outline they go on every slope that looks out of the
 * building and has the room.
 */
/** The edges of an outline that stand as gable ends: the short ends of its wings, or those across the ridge. */
function gableEnds(points: readonly Pt[], ridge: unknown): boolean[] {
  const n = points.length;
  const edge = (i: number) => [points[(i + 1) % n][0] - points[i % n][0], points[(i + 1) % n][1] - points[i % n][1]];
  const length = (i: number) => Math.hypot(...edge((i + n) % n) as [number, number]);
  const convex = (i: number) => {
    const [ax, ay] = edge((i + n - 1) % n), [bx, by] = edge(i % n);
    return ax * by - ay * bx > 0;
  };
  const ends = (test: (i: number) => boolean) => points.map((_, i) => convex(i) && convex(i + 1) && test(i));
  // Across the ridge: an edge that runs more the other way than along it.
  const across = (axis: number) => ends(i => Math.abs(edge(i)[axis]) < length(i) * 0.5);
  let found = ridge === 'x' ? across(0) : ridge === 'y' ? across(1) : ends(i => length(i) < length(i - 1) - 1e-9 && length(i) < length(i + 1) - 1e-9);
  if (!found.some(Boolean)) found = across(0);
  // With every edge standing nothing would slope: then it is a hip.
  return found.every(Boolean) ? found.map(() => false) : found;
}

/** A roof over any outline, with any courtyards left open, from its straight skeleton. */
function outlineRoof(mesh: Mesh, kind: string, points: Pt[], holes: Pt[][], read: (name: string, min?: number, max?: number) => number,
  ridge: unknown, color: Rgb, wall: Rgb, gableColor: Rgb, rakeColor: Rgb | undefined, paneOf: (width: number, height: number) => PartMesh, capColor: Rgb, lining: Rgb): void {
  const loops = [points, ...holes], tan = Math.tan(read('pitch', 0, 85) * Math.PI / 180);
  // The way an edge faces, out of the building: for a courtyard's edge, into the courtyard.
  const out = (i: number, loop = 0): [number, number] => {
    const ring = loops[loop], [ax, ay] = ring[i], [bx, by] = ring[(i + 1) % ring.length], length = Math.hypot(bx - ax, by - ay);
    return [(by - ay) / length, -(bx - ax) / length];
  };
  const cap = (ring: readonly Pt[], open: readonly (readonly Pt[])[], lift: (p: Pt) => number, tone: Rgb, toward: Vec3 = [0, 0, 1]) => {
    const all = [...ring, ...open.flat()], cut = triangulate(ring, open);
    for (let i = 0; i < cut.length; i += 3) mesh.face([0, 1, 2].map(k => [all[cut[i + k]][0], all[cut[i + k]][1], lift(all[cut[i + k]])] as Vec3), tone, toward);
  };
  // What a shrinking outline has left: each piece that runs anticlockwise, with the courtyards inside it.
  const left = (rings: readonly (readonly Pt[])[]) => rings.filter(ring => area2(ring) > 0)
    .map(ring => ({ ring, open: rings.filter(other => area2(other) < 0 && within(other[0], ring)) }));
  const walls = (top: (p: Pt) => number) => loops.forEach((ring, loop) => ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], above = [[b[0], b[1], top(b)] as Vec3, [a[0], a[1], top(a)] as Vec3].filter(corner => corner[2] > 1e-9);
    if (above.length) mesh.face([[a[0], a[1], 0], [b[0], b[1], 0], ...above], wall, [...out(i, loop), 0]);
  }));
  // Dormers on the slopes that look out of the building: on each slope with the room, as many as fit, up to the
  // number asked for. A slope is one face of the skeleton, measured along its wall (`s`) and in from it (`t`).
  const dormers = (faces: readonly { corners: readonly (readonly number[])[]; edge: number; loop: number }[], steep: number, top?: number) => {
    const count = Math.round(read('dormers', 0, 40));
    if (!(count > 0) || !(steep > 0.05)) return;
    const wd = read('dormerWidth', 0.3), hd = read('dormerHeight', 0.3), paneWide = wd * 0.62;
    let pane: PartMesh | undefined;
    for (const face of faces) {
      if (face.loop !== 0) continue;
      const a = points[face.edge], b = points[(face.edge + 1) % points.length], length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const u: Pt = [(b[0] - a[0]) / length, (b[1] - a[1]) / length], o = out(face.edge), flat = face.corners.map(([x, y, time]): Pt => [(x - a[0]) * u[0] + (y - a[1]) * u[1], time]);
      const limit = top ?? Math.max(...flat.map(corner => corner[1])) * steep;
      const foot = top === undefined ? Math.max(0.35, limit * 0.14) : limit * 0.12, eave = foot + hd, peak = Math.min(eave + wd * 0.32, limit * 0.98);
      if (!(eave < limit * 0.92)) continue;
      const tf = foot / steep, te = eave / steep, tr = peak / steep;
      // Where the slope is, along the wall, at every depth the dormer reaches: the widest stretch they share.
      let free: [number, number][] = [[-Infinity, Infinity]];
      for (let k = 0; k <= 4; k++) {
        const level = tf + (tr - tf) * k / 4 + (k === 4 ? -1e-6 : 1e-6), cuts: number[] = [];
        flat.forEach((p, i) => { const q = flat[(i + 1) % flat.length]; if ((p[1] > level) !== (q[1] > level)) cuts.push(p[0] + (level - p[1]) / (q[1] - p[1]) * (q[0] - p[0])); });
        cuts.sort((x, y) => x - y);
        const next: [number, number][] = [];
        for (let i = 0; i + 1 < cuts.length; i += 2) for (const [lo, hi] of free) if (Math.min(hi, cuts[i + 1]) > Math.max(lo, cuts[i])) next.push([Math.max(lo, cuts[i]), Math.min(hi, cuts[i + 1])]);
        free = next;
      }
      const [lo, hi] = free.reduce((best, span) => (span[1] - span[0] > best[1] - best[0] ? span : best), [0, 0] as [number, number]), room = hi - lo - wd - 0.4;
      if (!(room >= 0)) continue;
      const fit = Math.min(count, Math.floor(room / (wd * 1.6)) + 1);
      const at = (s: number, time: number, z: number): Vec3 => [a[0] + u[0] * s - o[0] * time, a[1] + u[1] * s - o[1] * time, z];
      const outward: Vec3 = [o[0], o[1], 0];
      pane ??= paneOf(paneWide, hd);
      for (let i = 0; i < fit; i++) {
        const xc = (lo + hi) / 2 + (fit > 1 ? (i / (fit - 1) - 0.5) * room : 0), xa = xc - wd / 2, xb = xc + wd / 2;
        // A wall with a window standing on the slope, a triangle of wall each side back to the slope, and a small
        // roof of two slopes running back into it.
        mesh.face([at(xa, tf, foot), at(xb, tf, foot), at(xb, tf, eave), at(xa, tf, eave)], wall, outward);
        mesh.face([at(xa, tf, eave), at(xb, tf, eave), at(xc, tf, peak)], gableColor, outward);
        for (const [x, way] of [[xa, -1], [xb, 1]] as const) {
          const side: Vec3 = [u[0] * way, u[1] * way, 0], edge = x + way * 0.06;
          mesh.face([at(x, tf, foot), at(x, tf, eave), at(x, te, eave)], wall, side);
          mesh.face([at(edge, tf - 0.1, eave - 0.03), at(xc, tf - 0.1, peak), at(xc, tr, peak), at(edge, te, eave - 0.03)], color, [side[0], side[1], 1]);
          if (rakeColor) mesh.face([at(edge, tf - 0.1, eave - 0.03), at(xc, tf - 0.1, peak), at(xc, tf - 0.1, peak - 0.1), at(edge, tf - 0.1, eave - 0.13)], rakeColor, outward);
        }
        mesh.place(pane, at(xc - paneWide / 2, tf - 0.02, foot + hd * 0.13), [u[0], u[1], 0], [0, 0, 1], outward);
      }
    }
  };
  if (kind === 'flat') {
    const p = read('parapet', 0, 5);
    cap(points, holes, () => 0, color);
    if (!(p > 0)) return;
    // The low wall round each edge: its top is the strip the outline sweeps in moving in by its thickness.
    const inner = skeleton(loops, { until: 0.22 });
    for (const face of inner.faces) mesh.face(face.corners.map(([x, y]) => [x, y, p] as Vec3), capColor, [0, 0, 1]);
    walls(() => p);
    const up = Math.min(p * 0.55, 0.16);
    for (const ring of inner.loops) {
      ring.forEach((a, i) => {
        const b = ring[(i + 1) % ring.length], toward: Vec3 = [-(b[1] - a[1]), b[0] - a[0], 0];
        mesh.face([[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], up], [a[0], a[1], up]], shade(color, 0.9), toward);
        mesh.face([[a[0], a[1], up], [b[0], b[1], up], [b[0], b[1], p], [a[0], a[1], p]], lining, toward);
      });
    }
    return;
  }
  if (kind === 'mansard') {
    const steep = Math.tan(70 * Math.PI / 180), rise = read('rise', 0.05);
    const made = skeleton(loops, { until: rise / steep });
    for (const face of made.faces) mesh.face(face.corners.map(([x, y, t]) => [x, y, t * steep] as Vec3), color, [...out(face.edge, face.loop), 0.3]);
    for (const { ring, open } of left(made.loops)) cap(ring, open, () => made.end * steep, shade(color, 0.85));
    dormers(made.faces, steep, made.end * steep);
    return;
  }
  if (kind === 'shed') {
    // One plane over the whole outline. It climbs away from the edge that most faces the front, y = 0, starting
    // at the outline's furthest point that way, and each wall goes up to meet it.
    let low = 0;
    points.forEach((_, i) => { if (out(i)[1] < out(low)[1] - 1e-9) low = i; });
    const [ox, oy] = out(low), base = Math.max(...points.map(p => p[0] * ox + p[1] * oy));
    const over = read('overhang', 0, 5), lifted = (p: Pt) => (base + over - (p[0] * ox + p[1] * oy)) * tan;
    cap(points, holes, lifted, color, [ox, oy, 1]);
    walls(lifted);
    // The eaves: the same plane carried on past every wall, and into a courtyard, by the overhang. Its low edge is
    // level with the wall top, as it is on a rectangular roof.
    if (over > 0) {
      for (const face of skeleton(loops, { from: -over, until: 0 }).faces) mesh.face(face.corners.map(([x, y]) => [x, y, lifted([x, y])] as Vec3), color, [ox, oy, 1]);
    }
    return;
  }
  const over = read('overhang', 0, 5), stands = kind === 'gable' ? gableEnds(points, ridge) : points.map(() => false);
  // A courtyard's edges all slope: its eaves run round it.
  const made = skeleton(loops, { weights: [stands.map(still => (still ? 0 : 1)), ...holes.map(hole => hole.map(() => 1))], from: -over });
  for (const face of made.faces) {
    const still = face.loop === 0 && stands[face.edge];
    mesh.face(face.corners.map(([x, y, t]) => [x, y, t * tan] as Vec3), still ? gableColor : color, [...out(face.edge, face.loop), still ? 0 : 1]);
  }
  dormers(made.faces.filter(face => !(face.loop === 0 && stands[face.edge])), tan);
}

export function roofMesh(props: Props, node: string): PartMesh {
  const invalid: Invalid = message => fail('invalid-geometry', `${node}: ${message}`);
  const read = reader(props, roofDefaults, invalid);
  const kind = props.kind ?? 'hip';
  if (typeof kind !== 'string' || !(roofKinds as readonly string[]).includes(kind)) return invalid('kind must be one of ' + roofKinds.join(', '));
  const w = read('width', 0.05), d = read('depth', 0.05), tan = Math.tan(read('pitch', 0, 85) * Math.PI / 180);
  const over = kind === 'flat' || kind === 'mansard' ? 0 : read('overhang', 0, 5);
  const color = colorOf(props, 'color', '#5c5148', invalid), wall = colorOf(props, 'wallColor', '#c9b79a', invalid);
  const gableColor = props.gableColor === undefined ? wall : colorOf(props, 'gableColor', '', invalid);
  // A parapet's cap is folded metal, and its inside is lined: neither is the paint of the wall outside.
  const capColor = colorOf(props, 'capColor', '#9b9d99', invalid), lining = props.liningColor === undefined ? shade(capColor, 0.72) : colorOf(props, 'liningColor', '', invalid);
  const rakeColor = props.trimColor === undefined ? undefined : colorOf(props, 'trimColor', '', invalid);
  /** The window of a dormer. */
  const paneOf = (width: number, height: number) => windowMesh({
    width, height: height * 0.74, depth: 0, trim: 0.07, sill: 0.05, rows: 2, columns: 1, wallColor: props.wallColor ?? '#c9b79a',
    ...(props.glassColor !== undefined && { glassColor: props.glassColor }), ...(props.trimColor !== undefined && { frameColor: props.trimColor, trimColor: props.trimColor }),
  }, node);
  if (props.footprint !== undefined) {
    // Over an outline: its corners in order, `[x, y]` each, or the outline and then its courtyards.
    const loops = loopsOf(props.footprint, 400);
    if (!loops) return invalid('footprint must be a list of three or more [x, y] corners, or a list of such lists: the outline, then up to 16 courtyards');
    const made = outlined(loops);
    if (typeof made === 'string') return invalid(made);
    if (props.ridge !== undefined && props.ridge !== 'x' && props.ridge !== 'y') return invalid('ridge must be x or y');
    const mesh = new Mesh();
    outlineRoof(mesh, kind, made.outline, made.holes, read, props.ridge, color, wall, gableColor, rakeColor, paneOf, capColor, lining);
    return mesh.mesh;
  }
  const mesh = new Mesh();
  const ridge = props.ridge ?? (w >= d ? 'x' : 'y');
  if (ridge !== 'x' && ridge !== 'y') return invalid('ridge must be x or y');
  // Built with the ridge along x, then turned if it runs along y.
  const turned = ridge === 'y' && (kind === 'hip' || kind === 'gable');
  const [long, short] = turned ? [d, w] : [w, d];
  const at = (x: number, y: number, z: number): Vec3 => (turned ? [y, x, z] : [x, y, z]);
  const face = (corners: [number, number, number][], tone: Rgb, toward: [number, number, number]) => mesh.face(corners.map(c => at(...c)), tone, at(...toward));
  const x0 = -over, x1 = long + over, y0 = -over, y1 = short + over, mid = short / 2;
  if (kind === 'flat') {
    const p = read('parapet', 0, 5), t = Math.min(0.22, w / 4, d / 4);
    // A flat roof is not flat: it falls to its back edge, where the water leaves it. What stands on it stands on
    // the level of that low edge.
    const fall = read('fall', 0, 2), finish = oneOf(props, 'finish', roofFinishes, 'plain', invalid), age = read('age', 0, 1), drain = read('drain', -1, 1);
    const high = (y: number) => fall * (1 - y / d);
    mesh.face([[0, 0, fall], [w, 0, fall], [w, d, 0], [0, d, 0]], color, [0, 0, 1]);
    // A piece of the covering, a little over the deck: a lap, a patch, a stain.
    const sheet = (xa: number, ya: number, xb: number, yb: number, tone: Rgb, lift = 0.006) => mesh.face(
      [[xa, ya, high(ya) + lift], [xb, ya, high(ya) + lift], [xb, yb, high(yb) + lift], [xa, yb, high(yb) + lift]], tone, [0, 0, 1]);
    const inside = t + 0.02, x9 = w - inside, y9 = d - inside;
    if (finish === 'mineral') {
      // Rolls laid across the fall, each lapped over the one below it: a line every roll's width, and no two rolls
      // quite one colour.
      const rolls = Math.max(1, Math.round((d - 2 * inside) / 0.92)), deep = (d - 2 * inside) / rolls;
      for (let k = 0; k < rolls; k++) {
        const y = inside + k * deep, tint = 0.93 + 0.14 * roofChance(k, w);
        if (k % 2) sheet(inside, y, x9, y + deep, shade(color, tint), 0.004);
        if (k) sheet(inside, y - 0.02, x9, y + 0.02, shade(color, 0.72), 0.008);
      }
    } else if (finish === 'membrane') {
      // Wide sheets run down the fall, welded at their edges: a few long seams, barely paler than the sheet.
      const sheets = Math.max(1, Math.round((w - 2 * inside) / 2.4)), wide = (w - 2 * inside) / sheets;
      for (let k = 1; k < sheets; k++) sheet(inside + k * wide - 0.03, inside, inside + k * wide + 0.03, y9, shade(color, 0.9));
    } else if (finish === 'gravel') {
      // Stones in tar, held at the edge by a strip of metal, and washed thin where the water gathers.
      for (const [xa, ya, xb, yb] of [[inside, inside, x9, inside + 0.1], [inside, y9 - 0.1, x9, y9], [inside, inside, inside + 0.1, y9], [x9 - 0.1, inside, x9, y9]]) sheet(xa, ya, xb, yb, capColor, 0.03);
    }
    if (age > 0 && finish !== 'plain') {
      // Dirt where the water slows at the low edge, and a few patches of newer or older covering. More with age.
      sheet(inside, y9 - 0.5 - age * 0.7, x9, y9, shade(color, 0.86), 0.01);
      const patches = Math.round(age * 4);
      for (let k = 0; k < patches; k++) {
        const pw = 0.7 + 1.5 * roofChance(k, 3), pd = 0.6 + 1.3 * roofChance(k, 5);
        const px = inside + roofChance(k, w) * Math.max(0, x9 - inside - pw), py = inside + roofChance(k, d) * Math.max(0, y9 - inside - pd);
        sheet(px, py, Math.min(x9, px + pw), Math.min(y9, py + pd), shade(color, roofChance(k, 9) < 0.5 ? 0.7 : 1.22), 0.014 + k * 0.002);
      }
    }
    if (drain >= 0 && p > 0) {
      // Where the water leaves: a hole through the low wall at the back, dark, with a metal spout outside it, and
      // the stain of what has run to it.
      const dx = Math.min(w - t - 0.3, Math.max(t + 0.3, drain * w));
      mesh.face([[dx - 0.16, d - t - 0.004, 0.005], [dx + 0.16, d - t - 0.004, 0.005], [dx + 0.16, d - t - 0.004, 0.11], [dx - 0.16, d - t - 0.004, 0.11]], [0.012, 0.012, 0.012], [0, -1, 0]);
      mesh.box([dx - 0.19, d, -0.02], [dx + 0.19, d + 0.14, 0.13], capColor);
      if (finish !== 'plain') mesh.face([[dx - 0.2, y9, 0.012], [dx + 0.2, y9, 0.012], [dx + 0.9, y9 - 2.2, high(y9 - 2.2) + 0.012], [dx - 0.9, y9 - 2.2, high(y9 - 2.2) + 0.012]], shade(color, 0.8), [0, 0, 1]);
    }
    if (p > 0) {
      // The low wall round the edge, in three layers: the roofing turned up its inside, a lining over that, and a
      // folded metal cap across the top whose lip stands past both faces.
      const up = Math.min(p * 0.55, 0.16), lip = 0.03, fold = 0.035;
      const outer: Pt[] = [[0, 0], [w, 0], [w, d], [0, d]], inner: Pt[] = [[t, t], [w - t, t], [w - t, d - t], [t, d - t]];
      for (let i = 0; i < 4; i++) {
        const a = outer[i], b = outer[(i + 1) % 4], ia = inner[i], ib = inner[(i + 1) % 4];
        const n: Vec3 = [Math.sign(b[1] - a[1]), -Math.sign(b[0] - a[0]), 0], back: Vec3 = [-n[0], -n[1], 0];
        mesh.face([[a[0], a[1], 0], [b[0], b[1], 0], [b[0], b[1], p], [a[0], a[1], p]], wall, n);
        mesh.face([[ib[0], ib[1], 0], [ia[0], ia[1], 0], [ia[0], ia[1], up], [ib[0], ib[1], up]], shade(color, 0.9), back);
        mesh.face([[ib[0], ib[1], up], [ia[0], ia[1], up], [ia[0], ia[1], p], [ib[0], ib[1], p]], lining, back);
      }
      mesh.box([-lip, -lip, p], [w + lip, t + lip, p + fold], capColor);
      mesh.box([-lip, d - t - lip, p], [w + lip, d + lip, p + fold], capColor);
      mesh.box([-lip, t + lip, p], [t + lip, d - t - lip, p + fold], capColor);
      mesh.box([w - t - lip, t + lip, p], [w + lip, d - t - lip, p + fold], capColor);
    }
  } else if (kind === 'shed') {
    // `low back` turns it round: the high edge at y = 0, as a lean-to has it against the house it was built on to.
    const low = props.low ?? 'front';
    if (low !== 'front' && low !== 'back') return invalid('low must be one of front, back');
    const at = (x: number, y: number, z: number): Vec3 => (low === 'back' ? [x, d - y, z] : [x, y, z]), way = low === 'back' ? -1 : 1;
    const top = (y1 - y0) * tan;
    mesh.face([at(-over, y0, 0), at(w + over, y0, 0), at(w + over, y1, top), at(-over, y1, top)], color, [0, 0, 1]);
    // The wall under the high edge and the two triangles at the sides.
    mesh.face([at(0, d, 0), at(w, d, 0), at(w, d, (d + over) * tan), at(0, d, (d + over) * tan)], wall, [0, way, 0]);
    mesh.face([at(0, 0, over * tan), at(0, d, (d + over) * tan), at(0, d, 0), at(0, 0, 0)], wall, [-1, 0, 0]);
    mesh.face([at(w, 0, over * tan), at(w, d, (d + over) * tan), at(w, d, 0), at(w, 0, 0)], wall, [1, 0, 0]);
  } else if (kind === 'mansard') {
    const rise = read('rise', 0.05), inset = Math.min(rise / Math.tan(70 * Math.PI / 180), w / 2 - 0.05, d / 2 - 0.05);
    const a: Vec3[] = [[0, 0, 0], [w, 0, 0], [w, d, 0], [0, d, 0]];
    const b: Vec3[] = [[inset, inset, rise], [w - inset, inset, rise], [w - inset, d - inset, rise], [inset, d - inset, rise]];
    const out: Vec3[] = [[0, -1, 0.3], [1, 0, 0.3], [0, 1, 0.3], [-1, 0, 0.3]];
    for (let i = 0; i < 4; i++) mesh.face([a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]], color, out[i]);
    mesh.face(b, shade(color, 0.85), [0, 0, 1]);
  } else {
    // The ridge is as high as the slope climbs over half the shorter side. The eaves hang below the wall top.
    const height = (mid + over) * tan, drop = -over * tan;
    if (kind === 'gable') {
      face([[x0, y0, drop], [x1, y0, drop], [x1, mid, mid * tan], [x0, mid, mid * tan]], color, [0, -1, 1]);
      face([[x0, y1, drop], [x1, y1, drop], [x1, mid, mid * tan], [x0, mid, mid * tan]], color, [0, 1, 1]);
      face([[0, 0, 0], [0, short, 0], [0, mid, mid * tan]], gableColor, [-1, 0, 0]);
      face([[long, 0, 0], [long, short, 0], [long, mid, mid * tan]], gableColor, [1, 0, 0]);
      const courses = read('courses', 0, 5), bars = Math.round(read('bars', 0, 40));
      const rise = (y: number) => (y < mid ? y : short - y) * tan;
      if (courses > 0) {
        // Shingles lap in courses along the slope: a line of shadow under each few, and a cap folded over the ridge.
        const count = Math.min(60, Math.floor((mid + over) / courses));
        for (let k = 1; k <= count; k++) for (const y of [mid - k * courses, mid + k * courses]) {
          const way = y < mid ? -1 : 1, a = y - way * 0.03, lift = 0.008;
          face([[x0, y, rise(y) + lift], [x1, y, rise(y) + lift], [x1, a, rise(a) + lift], [x0, a, rise(a) + lift]], shade(color, 0.7), [0, way, 1]);
        }
        for (const way of [-1, 1]) face([[x0 - 0.01, mid, mid * tan + 0.03], [x1 + 0.01, mid, mid * tan + 0.03], [x1 + 0.01, mid + way * 0.14, rise(mid + way * 0.14) + 0.025], [x0 - 0.01, mid + way * 0.14, rise(mid + way * 0.14) + 0.025]], shade(color, 0.82), [0, way, 1]);
      }
      if (bars > 0) {
        // A glazed roof: a bar up each slope between the panes, and one along the ridge.
        const bar = rakeColor ?? capColor;
        for (let k = 0; k <= bars; k++) {
          const x = x0 + (x1 - x0) * k / bars, a = Math.max(x0, x - 0.02), b = Math.min(x1, x + 0.02);
          for (const y of [y0, y1]) face([[a, y, drop + 0.012], [b, y, drop + 0.012], [b, mid, mid * tan + 0.012], [a, mid, mid * tan + 0.012]], bar, [0, y < mid ? -1 : 1, 1]);
        }
        face([[x0, mid - 0.025, mid * tan + 0.015], [x1, mid - 0.025, mid * tan + 0.015], [x1, mid + 0.025, mid * tan + 0.015], [x0, mid + 0.025, mid * tan + 0.015]], bar, [0, 0, 1]);
      }
      if (over > 0.05) {
        // Under each eave, the boards that close it in: seen from the yard, looking up.
        const soffit = rakeColor ?? shade(wall, 0.92);
        face([[x0, y0, drop - 0.006], [x1, y0, drop - 0.006], [x1, 0, -0.006], [x0, 0, -0.006]], soffit, [0, -0.3, -1]);
        face([[x0, y1, drop - 0.006], [x1, y1, drop - 0.006], [x1, short, -0.006], [x0, short, -0.006]], soffit, [0, 0.3, -1]);
      }
      // A cross gable on a house in a row has no room to come down to the ground as a wing: the wall under it is the
      // lot line. So it stands on the roof, a little back from the eave: a wall with a window on a sill, a small
      // triangle of wall each side back to the slope, and a roof of two slopes whose ridge runs back into the main
      // roof. Where the two roofs meet there is a valley each side, lined with metal.
      const yin = 0.45, rises = 1.15, cw = Math.min(read('cross', 0, 30) / 2, mid * 0.94 - yin - rises / tan, long / 2 - 0.3);
      if (cw >= 0.7) {
        const far = isOn(read('crossSide')), yy = (y: number) => (far ? short - y : y), way = far ? 1 : -1;
        const xc = Math.min(long - cw - 0.2, Math.max(cw + 0.2, long * read('crossAt', 0, 1))), eave = 0.14;
        const z0 = yin * tan, z1 = z0 + rises, zr = z1 + cw * tan, ye = z1 / tan, yr = zr / tan, trim = rakeColor ?? shade(wall, 1.08);
        for (const side of [-1, 1]) {
          const xs = xc + side * cw, xe = xc + side * (cw + eave);
          face([[xe, yy(yin - eave), z1 - eave * tan], [xc, yy(yin - eave), zr], [xc, yy(yr), zr], [xe, yy(ye - eave), z1 - eave * tan]], color, [side * tan, 0, 1]);
          face([[xe, yy(ye - eave), z1 - eave * tan + 0.012], [xc, yy(yr), zr + 0.012], [xc + side * 0.16, yy(yr), zr + 0.012], [xe + side * 0.16, yy(ye - eave), z1 - eave * tan + 0.012]], capColor, [0, way, 1]);
          face([[xs, yy(yin), z0], [xs, yy(yin), z1], [xs, yy(ye), z1]], gableColor, [side, 0, 0]);
          // The board up each edge of its roof, and the end of the eave brought round the corner.
          face([[xe, yy(yin - eave), z1 - eave * tan], [xc, yy(yin - eave), zr], [xc, yy(yin - eave), zr - 0.15], [xe, yy(yin - eave), z1 - eave * tan - 0.15]], trim, [0, way, 0]);
          face([[xe, yy(yin - eave), z1 - eave * tan - 0.15], [xe, yy(yin - eave), z1 - eave * tan], [xe, yy(ye - eave), z1 - eave * tan], [xe, yy(ye - eave), z1 - eave * tan - 0.15]], trim, [side, 0, 0]);
          face([[xs, yy(yin - eave), z1 - eave * tan - 0.15], [xe, yy(yin - eave), z1 - eave * tan - 0.15], [xe, yy(ye - eave), z1 - eave * tan - 0.15], [xs, yy(ye - eave), z1 - eave * tan - 0.15]], shade(trim, 0.8), [0, 0, -1]);
        }
        face([[xc - cw, yy(yin), z0], [xc + cw, yy(yin), z0], [xc + cw, yy(yin), z1], [xc - cw, yy(yin), z1]], gableColor, [0, way, 0]);
        face([[xc - cw, yy(yin), z1], [xc + cw, yy(yin), z1], [xc, yy(yin), zr]], gableColor, [0, way, 0]);
        // Flashing along the foot of its wall, where it stands on the slope.
        face([[xc - cw - 0.05, yy(yin - 0.12), z0 - 0.12 * tan + 0.015], [xc + cw + 0.05, yy(yin - 0.12), z0 - 0.12 * tan + 0.015], [xc + cw + 0.05, yy(yin - 0.01), z0 + 0.1], [xc - cw - 0.05, yy(yin - 0.01), z0 + 0.1]], capColor, [0, way, 1]);
        // The window: a casing proud of the wall, the glass set back in it, a rail where the two sashes meet, and a
        // sill with a nose that throws a line of shadow.
        const ww = Math.min(0.55, cw * 0.34), w0 = z0 + 0.3, w1 = z1 + Math.min(0.25, cw * tan * 0.3);
        const sheet = (a: number, b: number, low: number, high: number, out: number, tone: Rgb) => face([[a, yy(yin - out), low], [b, yy(yin - out), low], [b, yy(yin - out), high], [a, yy(yin - out), high]], tone, [0, way, 0]);
        const block = (a: number, b: number, low: number, high: number, out: number, tone: Rgb) => {
          sheet(a, b, low, high, out, tone);
          face([[a, yy(yin - out), high], [b, yy(yin - out), high], [b, yy(yin), high], [a, yy(yin), high]], tone, [0, 0, 1]);
          face([[a, yy(yin - out), low], [b, yy(yin - out), low], [b, yy(yin), low], [a, yy(yin), low]], shade(tone, 0.75), [0, 0, -1]);
          for (const [x, side] of [[a, -1], [b, 1]] as const) face([[x, yy(yin - out), low], [x, yy(yin - out), high], [x, yy(yin), high], [x, yy(yin), low]], shade(tone, 0.9), [side, 0, 0]);
        };
        const glass: Rgb = props.glassColor === undefined ? [0.03, 0.045, 0.06] : colorOf(props, 'glassColor', '', invalid);
        for (const x of [xc - ww - 0.1, xc + ww]) block(x, x + 0.1, w0, w1, 0.045, trim);
        block(xc - ww - 0.13, xc + ww + 0.13, w1, w1 + 0.12, 0.06, trim);
        block(xc - ww - 0.15, xc + ww + 0.15, w0 - 0.07, w0, 0.11, trim);
        sheet(xc - ww, xc + ww, w0, w1, 0.004, glass);
        block(xc - ww, xc + ww, (w0 + w1) / 2 - 0.025, (w0 + w1) / 2 + 0.025, 0.03, trim);
        block(xc - 0.015, xc + 0.015, (w0 + w1) / 2, w1, 0.02, trim);
      }
      if (isOn(read('gutter'))) {
        // Along each eave a board under the edge of the roof, and a gutter on it.
        for (const [y, way] of [[y0, -1], [y1, 1]] as const) {
          const a = Math.min(y, y + way * 0.11), b = Math.max(y, y + way * 0.11);
          mesh.box(at(x0, a, drop - 0.12), at(x1, b, drop - 0.02), capColor);
          const board = Math.min(y, y - way * 0.03), edge = Math.max(y, y - way * 0.03);
          mesh.box(at(x0, board, drop - 0.2), at(x1, edge, drop - 0.02), rakeColor ?? wall);
        }
      }
      if (rakeColor) {
        // Boards along the two slopes of each gable, and one across its foot.
        const board = 0.24, top = mid * tan;
        for (const [x, way] of [[-over - 0.02, -1], [long + over + 0.02, 1]] as const) {
          face([[x, y0, drop], [x, mid, top], [x, mid, top - board], [x, y0, drop - board]], rakeColor, [way, 0, 0]);
          face([[x, y1, drop], [x, mid, top], [x, mid, top - board], [x, y1, drop - board]], rakeColor, [way, 0, 0]);
          face([[x, y0, drop], [x - way * (over + 0.02), y0, drop], [x - way * (over + 0.02), mid, top], [x, mid, top]], color, [0, -1, 1]);
        }
      }
    } else {
      // A hip's ridge stops half the shorter side short of each end.
      const top = height + drop, r0 = x0 + (mid + over), r1 = x1 - (mid + over);
      face([[x0, y0, drop], [x1, y0, drop], [r1, mid, top], [r0, mid, top]], color, [0, -1, 1]);
      face([[x0, y1, drop], [x1, y1, drop], [r1, mid, top], [r0, mid, top]], color, [0, 1, 1]);
      face([[x0, y0, drop], [x0, y1, drop], [r0, mid, top]], color, [-1, 0, 1]);
      face([[x1, y0, drop], [x1, y1, drop], [r1, mid, top]], color, [1, 0, 1]);
    }
  }
  const count = Math.round(read('dormers', 0, 40));
  if (count > 0 && (kind === 'hip' || kind === 'gable' || kind === 'mansard')) {
    // Each dormer: a wall with a window standing on the slope, a triangle of wall each side back to the slope,
    // and a small roof of two slopes running back into it.
    const wd = read('dormerWidth', 0.3), hd = read('dormerHeight', 0.3);
    const steep = kind === 'mansard' ? Math.tan(70 * Math.PI / 180) : tan;
    const limit = kind === 'mansard' ? read('rise', 0.05) : mid * steep;
    const foot = kind === 'mansard' ? limit * 0.12 : Math.max(0.35, limit * 0.14), eave = foot + hd, peak = Math.min(eave + wd * 0.32, limit * 0.98);
    // A hip's ends lean in, so its dormers keep clear of them at the height of their own ridge.
    const room = kind === 'gable' ? long - wd - 0.6 : long - 2 * (peak / steep) - wd - 0.3;
    if (steep > 0.05 && eave < limit * 0.92 && room >= 0) {
      const fit = Math.min(count, Math.max(1, Math.floor(room / (wd * 1.6)) + 1));
      const paneWide = wd * 0.62, yf = foot / steep, ye = eave / steep, yr = peak / steep;
      const pane = paneOf(paneWide, hd);
      for (const side of [0, 1]) {
        // Along the slope that faces y = 0, and the same mirrored for the one that faces the other way.
        const to = (x: number, y: number, z: number): [number, number, number] => [x, side ? short - y : y, z];
        const flip = side ? -1 : 1;
        for (let i = 0; i < fit; i++) {
          const xc = long / 2 + (fit > 1 ? (i / (fit - 1) - 0.5) * room : 0), xa = xc - wd / 2, xb = xc + wd / 2;
          face([to(xa, yf, foot), to(xb, yf, foot), to(xb, yf, eave), to(xa, yf, eave)], wall, [0, -flip, 0]);
          face([to(xa, yf, eave), to(xb, yf, eave), to(xc, yf, peak)], gableColor, [0, -flip, 0]);
          for (const [x, way] of [[xa, -1], [xb, 1]] as const) {
            face([to(x, yf, foot), to(x, yf, eave), to(x, ye, eave)], wall, [way, 0, 0]);
            face([to(x - way * 0.06, yf - 0.1, eave - 0.03), to(xc, yf - 0.1, peak), to(xc, yr, peak), to(x - way * 0.06, ye, eave - 0.03)], color, [way, 0, 1]);
            if (rakeColor) face([to(x - way * 0.06, yf - 0.1, eave - 0.03), to(xc, yf - 0.1, peak), to(xc, yf - 0.1, peak - 0.1), to(x - way * 0.06, yf - 0.1, eave - 0.13)], rakeColor, [0, -flip, 0]);
          }
          // The window stands a little proud of the dormer's wall. A frame turned with the ridge is a mirror
          // image, so there the window is set from its other edge to keep its faces the right way out.
          let origin = at(...to(xc - flip * paneWide / 2, yf - 0.02, foot + hd * 0.13)), across = at(flip, 0, 0);
          if (turned) [origin, across] = [[origin[0] + across[0] * paneWide, origin[1] + across[1] * paneWide, origin[2]], [-across[0], -across[1], 0]];
          mesh.place(pane, origin, across, [0, 0, 1], at(0, -flip, 0));
        }
      }
    }
  }
  return mesh.mesh;
}

export const sidingDefaults = { width: 4, height: 3, board: 0.19, offset: 0, bond: 0, lip: 0.012 };
export const surfaces = ['mesh', 'image'] as const;

/**
 * A wall of boards laid across it, each with a line of shadow under its lower edge. The lines fall at whole numbers
 * of `board` above the ground, where `offset` is the height of the wall's lower edge, so two pieces of wall side by
 * side have their boards in line whatever their sizes.
 *
 * `surface` says how the lines are made: `mesh`, a strip for each board and each line; or `image`, one flat piece
 * with an image that repeats. With an image, `bond` (a brick's length) makes the wall brick: courses `board` high
 * with upright joints, each course half a brick along from the one below.
 */
export function sidingMesh(props: Props, node: string): PartMesh {
  const invalid: Invalid = message => fail('invalid-geometry', `${node}: ${message}`);
  const read = reader(props, sidingDefaults, invalid);
  const w = read('width', 0.001), h = read('height', 0.001), offset = read('offset', -1e6), bond = read('bond', 0);
  const color = colorOf(props, 'color', '#6f6a66', invalid);
  const line = props.lineColor === undefined ? shade(color, 0.5) : colorOf(props, 'lineColor', '', invalid);
  const mesh = new Mesh();
  if (oneOf(props, 'surface', surfaces, 'mesh', invalid) === 'image') {
    const board = read('board', 0.02), gap = Math.min(0.022, board * 0.14);
    // The image is drawn in its own colours, so the piece itself is white.
    mesh.face([[0, 0, 0], [w, 0, 0], [w, h, 0], [0, h, 0]], [1, 1, 1], [0, 0, 1]);
    const hex = (tone: Rgb) => '#' + tone.map(c => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('');
    // Along the wall the image is four bricks long, or a metre of board; up it, four courses or one board.
    const across = bond > 0 ? bond * 4 : 1, up = bond > 0 ? board * 4 : board;
    return {
      ...mesh.mesh, image: surfaceImage(hex(color), hex(line), gap / board, bond > 0),
      uvs: [0, offset / up, w / across, offset / up, w / across, (offset + h) / up, 0, (offset + h) / up],
    };
  }
  // Never more than 400 boards: on a very tall wall they are made taller.
  const board = Math.max(read('board', 0.02), h / 400);
  const gap = Math.min(0.022, board * 0.14);
  // The first line at or below the wall's lower edge.
  let from = Math.floor(offset / board + 1e-9) * board - offset;
  // Boards lap: the foot of each stands out over the head of the one below, by `lip`, and throws a line of shade on
  // it. Brick (`bond`) lies flat.
  const lip = bond > 0 ? 0 : Math.min(read('lip', 0, 0.05), board * 0.2);
  for (; from < h - 1e-9; from += board) {
    const y0 = Math.max(0, from), y1 = Math.min(h, from + gap), y2 = Math.min(h, from + board);
    if (lip > 0) {
      // The board, its foot out and its head in; the shade of the board above along its head; and under its foot.
      const top = from + board, shadow = Math.max(y0, Math.min(y2, top - gap * 0.6)), out = (y: number): number => lip * (top - y) / board;
      if (from > 1e-9) mesh.face([[0, y0, 0], [w, y0, 0], [w, y0, out(y0)], [0, y0, out(y0)]], shade(line, 0.85), [0, -1, 0]);
      if (shadow > y0 + 1e-9) mesh.face([[0, y0, out(y0)], [w, y0, out(y0)], [w, shadow, out(shadow)], [0, shadow, out(shadow)]], color, [0, 0, 1]);
      if (y2 > shadow + 1e-9) mesh.face([[0, shadow, out(shadow)], [w, shadow, out(shadow)], [w, y2, out(y2)], [0, y2, out(y2)]], line, [0, 0, 1]);
      continue;
    }
    if (y1 > y0 + 1e-9) mesh.face([[0, y0, 0], [w, y0, 0], [w, y1, 0], [0, y1, 0]], line, [0, 0, 1]);
    if (y2 > Math.max(y0, y1) + 1e-9) mesh.face([[0, Math.max(y0, y1), 0], [w, Math.max(y0, y1), 0], [w, y2, 0], [0, y2, 0]], color, [0, 0, 1]);
  }
  return mesh.mesh;
}

export const panelDefaults = { width: 1, height: 0.7, border: 0.08 };
export const panelMotifs = ['plain', 'diamond', 'sunburst', 'disc', 'cross'] as const;

/**
 * A raised panel: a moulded frame round a field, as under a window. `motif` puts a figure on the field: a diamond,
 * a sunburst (rays fanning up from the middle of the lower edge), a disc, or a cross of two boards.
 */
export function panelMesh(props: Props, node: string): PartMesh {
  const invalid: Invalid = message => fail('invalid-geometry', `${node}: ${message}`);
  const read = reader(props, panelDefaults, invalid);
  const w = read('width', 0.01), h = read('height', 0.01), b = Math.min(read('border', 0, 1), w / 4, h / 4);
  const color = colorOf(props, 'color', '#8fa9b8', invalid), frame = colorOf(props, 'frameColor', '#f2efe6', invalid);
  const motif = oneOf(props, 'motif', panelMotifs, 'plain', invalid);
  const tone = props.motifColor === undefined ? shade(color, 1.12) : colorOf(props, 'motifColor', '', invalid);
  const mesh = new Mesh();
  mesh.face([[0, 0, 0], [w, 0, 0], [w, h, 0], [0, h, 0]], color, [0, 0, 1]);
  mesh.box([0, 0, 0], [w, b, 0.035], frame);
  mesh.box([0, h - b, 0], [w, h, 0.035], frame);
  mesh.box([0, b, 0], [b, h - b, 0.035], frame);
  mesh.box([w - b, b, 0], [w, h - b, 0.035], frame);
  const x0 = b * 1.9, x1 = w - b * 1.9, y0 = b * 1.9, y1 = h - b * 1.9, mid = w / 2, half = h / 2, z = 0.02;
  if (!(x1 > x0 && y1 > y0)) return mesh.mesh;
  if (motif === 'plain') mesh.box([x0, y0, 0], [x1, y1, z], tone);
  else if (motif === 'diamond') mesh.face([[x0, half, z], [mid, y0, z], [x1, half, z], [mid, y1, z]], tone, [0, 0, 1]);
  else if (motif === 'disc') {
    const radius = Math.min(x1 - x0, y1 - y0) * 0.46;
    mesh.disc(mid, half, radius, z, 12, tone);
    mesh.disc(mid, half, radius * 0.4, z + 0.015, 8, shade(tone, 0.7));
  } else if (motif === 'cross') {
    const t = Math.min(x1 - x0, y1 - y0) * 0.09;
    mesh.face([[x0, y0, z], [x0 + t * 2, y0, z], [x1, y1, z], [x1 - t * 2, y1, z]], tone, [0, 0, 1]);
    mesh.face([[x1, y0, z], [x1 - t * 2, y0, z], [x0, y1, z], [x0 + t * 2, y1, z]], tone, [0, 0, 1]);
  } else {
    // Rays from the middle of the lower edge out to half an ellipse, every other one left as field.
    const rays = 14, rx = (x1 - x0) / 2, ry = y1 - y0;
    for (let i = 0; i < rays; i += 2) {
      const a0 = Math.PI * i / rays, a1 = Math.PI * (i + 1) / rays;
      mesh.face([[mid, y0, z], [mid + rx * Math.cos(a0), y0 + ry * Math.sin(a0), z], [mid + rx * Math.cos(a1), y0 + ry * Math.sin(a1), z]], tone, [0, 0, 1]);
    }
    const hub: Vec3[] = [];
    for (let i = 0; i <= 6; i++) hub.push([mid + rx * 0.22 * Math.cos(Math.PI * i / 6), y0 + ry * 0.22 * Math.sin(Math.PI * i / 6), z + 0.012]);
    mesh.face(hub, shade(tone, 0.75), [0, 0, 1]);
  }
  return mesh.mesh;
}

export const stairsDefaults = { width: 1.6, height: 2.6, tread: 0.28, landing: 1, wall: 0.16, balusters: 0, spacing: 0.15, timber: 0, pad: 0, under: 0, lifts: 0, lift: 0 };
export const stairsTurns = ['none', 'left', 'right'] as const;

/**
 * Steps down from a door to the ground, out from the wall. Each side has a low wall, or with `balusters` a rail on
 * turned balusters over a low string; a post with a ball on it stands at the foot of each.
 *
 * With `timber` it is a carpenter's flight and not a mason's: a board for each tread with nothing under it, carried
 * on a sloping string each side, with a pair of posts under the strings of a long flight. One can see through it.
 * A timber flight can `turn`: it comes down half its height to a landing on four posts, and a second flight comes
 * back beside the first, on its left or its right, to the ground near where the first began. It takes half the
 * yard a straight flight does.
 */
export function stairsMesh(props: Props, node: string): PartMesh {
  const invalid: Invalid = message => fail('invalid-geometry', `${node}: ${message}`);
  const read = reader(props, stairsDefaults, invalid);
  const w = read('width', 0.3), h = read('height', 0.05), tread = read('tread', 0.1, 1), landing = read('landing', 0, 5);
  const side = Math.min(read('wall', 0, 1), w / 4), open = isOn(read('balusters'));
  const color = colorOf(props, 'color', '#b9b4aa', invalid), wall = colorOf(props, 'wallColor', '#c9b79a', invalid);
  const cap = props.trimColor === undefined ? wall : colorOf(props, 'trimColor', '', invalid);
  const baluster = props.balusterColor === undefined ? cap : colorOf(props, 'balusterColor', '', invalid);
  const post = props.postColor === undefined ? wall : colorOf(props, 'postColor', '', invalid);
  const kind = oneOf(props, 'kind', balusterKinds, 'turned', invalid);
  const mesh = new Mesh();
  const steps = Math.max(1, Math.round(h / 0.18)), riser = h / steps, timber = isOn(read('timber'));
  const turn = oneOf(props, 'turn', stairsTurns, 'none', invalid);
  if (turn !== 'none' && timber && steps >= 6) {
    // Two flights and a landing between them. The upper has the odd step, so the lower ends short of the wall.
    const upper = Math.ceil(steps / 2), mid = h - upper * riser, out = landing + upper * tread, high = 0.92, thick = 0.1;
    const one = { ...props, turn: 'none' };
    mesh.place(stairsMesh({ ...one, height: upper * riser, pad: 0 }, node), [0, mid, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    const x0 = turn === 'right' ? 0 : -w, x1 = x0 + 2 * w, far = out + w;
    mesh.place(stairsMesh({ ...one, height: mid, landing: 0 }, node), [turn === 'right' ? 2 * w : 0, 0, out], [-1, 0, 0], [0, 1, 0], [0, 0, -1]);
    // The landing: boards across, a frame under them, a post at each corner. The outer posts carry its rail.
    const rows = Math.max(1, Math.round(w / 0.14));
    for (let k = 0; k < rows; k++) mesh.box([x0, mid - 0.045, out + w * k / rows + 0.004], [x1, mid, out + w * (k + 1) / rows - 0.004], k % 2 ? shade(color, 0.94) : color);
    mesh.box([x0, mid - 0.25, out], [x1, mid - 0.045, out + 0.06], wall);
    mesh.box([x0, mid - 0.25, far - 0.06], [x1, mid - 0.045, far], wall);
    for (const x of [x0, x1 - 0.06]) mesh.box([x, mid - 0.25, out + 0.06], [x + 0.06, mid - 0.045, far - 0.06], wall);
    // Where the flight stands on something that is itself off the ground, the landing's posts go on down past
    // the flight's foot to the ground: `under`, and `lifts` times `lift` more.
    const ground = -(read('under', 0, 60) + Math.round(read('lifts', 0, 40)) * read('lift', 0, 20));
    for (const x of [x0, x1 - thick]) {
      mesh.box([x, ground, out], [x + thick, mid - 0.25, out + thick], post);
      mesh.box([x, ground, far - thick], [x + thick, open ? mid + high : mid - 0.045, far], post);
      // Each stands on a block of concrete, clear of the earth.
      for (const z of [out, far - thick]) mesh.box([Math.max(x0, x - 0.07), ground, Math.max(out, z - 0.07)], [Math.min(x1, x + thick + 0.07), ground + 0.1, Math.min(far, z + thick + 0.07)], [0.42, 0.41, 0.38]);
    }
    if (open) {
      const spacing = read('spacing', 0.03), half = thick / 2;
      balusterRun(mesh, [x0 + thick, mid, far - half], [x1 - thick, mid, far - half], high, spacing, kind, 0.05, 0.06, baluster, cap);
      for (const x of [x0 + half, x1 - half]) balusterRun(mesh, [x, mid, out + 0.02], [x, mid, far - thick], high, spacing, kind, 0.05, 0.06, baluster, cap);
    }
    return mesh.mesh;
  }
  let z = 0;
  for (let k = 0; k < steps; k++) {
    const top = h - k * riser, run = k ? tread : landing + tread;
    mesh.box([side, timber ? top - 0.045 : 0, z], [w - side, top, z + run + (timber ? 0.025 : 0)], k % 2 && timber ? shade(color, 0.94) : color);
    z += run;
  }
  // What the foot of the flight stands on: a slab of paving as wide as the flight and a step deep.
  const pad = read('pad', 0, 5);
  if (pad > 0) mesh.box([-0.12, 0, z - 0.1], [w + 0.12, 0.035, z + pad], colorOf(props, 'padColor', '#a7a49c', invalid));
  if (timber) {
    // A string each side: a deep board on edge, its top the line the balusters stand on (or the treads' noses).
    const rail = open ? 0.2 : 0.06, foot = Math.max(rail, riser + rail), deep = 0.3, high = 0.72, thick = Math.max(side, 0.05);
    for (const x of side > 0 ? [0, w - side] : [0, w - thick]) {
      const a: Vec3[] = [[x, h + rail, landing], [x, foot, z], [x, Math.max(0, foot - deep), z], [x, h + rail - deep, landing]];
      const b = a.map(([, y, zz]): Vec3 => [x + thick, y, zz]);
      mesh.face(a, wall, [-1, 0, 0]);
      mesh.face(b, wall, [1, 0, 0]);
      mesh.face([a[0], b[0], b[1], a[1]], cap, [0, 1, 1]);
      mesh.face([a[3], b[3], b[2], a[2]], shade(wall, 0.8), [0, -1, -1]);
      mesh.face([a[1], b[1], b[2], a[2]], wall, [0, 0, 1]);
      if (landing > 0) mesh.box([x, h + rail - deep, 0], [x + thick, h + rail, landing], wall);
      // A long flight has a post under each string at the middle of its run.
      if (steps > 9) {
        const at = landing + (z - landing) / 2, under = (h + rail + foot) / 2 - deep;
        mesh.box([x, 0, at - 0.05], [x + thick, under, at + 0.05], post);
      }
      if (open && side > 0) {
        const mid = x + side / 2, spacing = read('spacing', 0.03);
        if (landing > 0.2) balusterRun(mesh, [mid, h + rail, 0.02], [mid, h + rail, landing], high, spacing, kind, side * 0.55, 0.06, baluster, cap);
        balusterRun(mesh, [mid, h + rail, landing], [mid, foot, z], high, spacing, kind, side * 0.55, 0.06, baluster, cap);
        newelPost(mesh, x + side / 2, 0, z + side / 2 + 0.04, side + 0.08, foot + high + 0.06, post, cap, props.accentColor === undefined ? undefined : colorOf(props, 'accentColor', '', invalid));
      }
    }
    return mesh.mesh;
  }
  if (side > 0) {
    // A wall each side: level beside the landing, then sloping down with the steps. With balusters it is a low
    // string, and the rail stands on that.
    const rail = open ? 0.2 : 0.8, foot = Math.max(rail, riser + rail), high = 0.72;
    for (const x of [0, w - side]) {
      mesh.box([x, 0, 0], [x + side, h + rail, landing], wall);
      const a: Vec3[] = [[x, 0, landing], [x, h + rail, landing], [x, foot, z], [x, 0, z]];
      const b = a.map(([, y, zz]): Vec3 => [x + side, y, zz]);
      mesh.face(a, wall, [-1, 0, 0]);
      mesh.face(b, wall, [1, 0, 0]);
      mesh.face([a[1], b[1], b[2], a[2]], cap, [0, 1, 1]);
      mesh.face([a[2], b[2], b[3], a[3]], wall, [0, 0, 1]);
      // A mason finishes such a wall as he does a house's: a coping on it that overhangs and sheds the rain, a
      // plinth at its foot a shade darker where the splash of the pavement reaches, and on a wall tall enough a
      // panel framed in a moulding, its top following the slope.
      const over = 0.022, thick = 0.05, top = (at: number): number => h + rail + (foot - h - rail) * (at - landing) / Math.max(z - landing, 1e-6);
      const coping = (z0: number, y0: number, z1: number, y1: number): void => {
        const l = x - over, r = x + side + over;
        mesh.face([[l, y0 + thick, z0], [r, y0 + thick, z0], [r, y1 + thick, z1], [l, y1 + thick, z1]], cap, [0, 1, y0 === y1 ? 0 : 1]);
        mesh.face([[l, y0, z0], [l, y0 + thick, z0], [l, y1 + thick, z1], [l, y1, z1]], shade(cap, 0.9), [-1, 0, 0]);
        mesh.face([[r, y0, z0], [r, y0 + thick, z0], [r, y1 + thick, z1], [r, y1, z1]], shade(cap, 0.9), [1, 0, 0]);
        mesh.face([[l, y0, z0], [r, y0, z0], [r, y1, z1], [l, y1, z1]], shade(cap, 0.7), [0, -1, 0]);
        mesh.face([[l, y1, z1], [r, y1, z1], [r, y1 + thick, z1], [l, y1 + thick, z1]], cap, [0, 0, 1]);
      };
      // (It is the top of the wall, not more on top of it: the flight is as tall as it was.)
      if (landing > 0) coping(0, h + rail - thick, landing, h + rail - thick);
      coping(landing, h + rail - thick, z, foot - thick);
      const plinth = Math.min(0.2, foot * 0.45), dark = shade(wall, 0.8);
      mesh.box([x - 0.014, 0, 0], [x + side + 0.014, plinth, z + 0.014], dark);
      // The panel: only where the wall stands a good way over its plinth, so a short flight has none.
      const margin = 0.16, band = 0.06, out = 0.016, low = plinth + margin, z0 = margin * 0.7;
      // (Its far end is where the wall is still tall enough to hold a panel a hand high.)
      const fall = (h + rail - foot) / Math.max(z - landing, 1e-6), z1 = Math.min(z - margin, fall > 1e-6 ? landing + (h + rail - margin - low - 0.3) / fall : z - margin);
      if (z1 - z0 > 0.8 && h + rail - margin - low > 0.5) {
        const lid = (at: number, drop: number): number => (at <= landing ? h + rail : top(at)) - thick - margin - drop;
        const moulding = shade(cap, 0.96);
        for (const [face, way] of [[x, -1], [x + side, 1]] as const) {
          const f = face + way * out;
          // The outer and the inner outline, each from its low near corner round: along the foot, up the far end,
          // back along the top (which bends where the landing ends), and down.
          const bend = landing > z0 + band && landing < z1 - band;
          const ring = (inset: number): Vec3[] => {
            const n = z0 + inset, e = z1 - inset, points: Vec3[] = [[f, low + inset, n], [f, low + inset, e], [f, lid(e, inset * Math.hypot(1, fall)), e]];
            if (bend) points.push([f, lid(landing, inset * Math.hypot(1, fall)), landing + inset * fall * 0.5]);
            points.push([f, lid(n, inset * (n > landing ? Math.hypot(1, fall) : 1)), n]);
            return points;
          };
          const outer = ring(0), inner = ring(band);
          for (let k = 0; k < outer.length; k++) {
            const j = (k + 1) % outer.length;
            mesh.face([outer[k], outer[j], inner[j], inner[k]], moulding, [way, 0, 0]);
          }
        }
      }
      if (open) {
        const mid = x + side / 2, spacing = read('spacing', 0.03);
        if (landing > 0.2) balusterRun(mesh, [mid, h + rail, 0.02], [mid, h + rail, landing], high, spacing, kind, side * 0.55, 0.06, baluster, cap);
        balusterRun(mesh, [mid, h + rail, landing], [mid, foot, z], high, spacing, kind, side * 0.55, 0.06, baluster, cap);
      }
      newelPost(mesh, x + side / 2, 0, z + side / 2 + 0.04, side + 0.08, (open ? foot + high : 1.15) + 0.06, post, cap, props.accentColor === undefined ? undefined : colorOf(props, 'accentColor', '', invalid));
    }
  }
  return mesh.mesh;
}

/** A colour as a part's props write it. */
const hexOf = (color: Rgb): string => '#' + color.map(c => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('');

export const deckDefaults = {
  width: 4, height: 2.6, out: 2.6, board: 0.14, rail: 1, posts: 0.14, spacing: 0.12, bay: 2.4, skirt: 0, steps: 1.1, tread: 0.28, turn: 0,
  iron: 0, ladder: 0, screen: 0, open: 0, at: -1,
};
export const deckStairs = ['none', 'front', 'left', 'right'] as const;

/**
 * A deck against a wall: a floor of boards `height` above the ground and `out` from the wall, on a frame carried by
 * posts no more than `bay` apart, with a railing round its three open sides (`rail` its height, 0 for none).
 * `stairs` runs a timber flight `steps` wide down to the ground from the front or from one side, and the railing leaves a
 * gap for it; with `turn` the flight comes down to a landing and back beside itself, toward the wall when it leaves
 * a side. With `iron` it is a platform of a fire escape and stands on nothing: a floor of flat bars in a frame, held
 * off the wall by a bracket at each end, with a rail of thin bars round it, and at one end a `ladder` that long
 * hanging down through a hole in the floor to the platform below. `skirt` closes in the space under the floor with upright boards. A low deck has no posts to see.
 */
export function deckMesh(props: Props, node: string): PartMesh {
  const invalid: Invalid = message => fail('invalid-geometry', `${node}: ${message}`);
  const read = reader(props, deckDefaults, invalid);
  const w = read('width', 0.5), h = read('height', 0.05), out = read('out', 0.4, 30), board = read('board', 0.05, 1);
  const rail = read('rail', 0, 2), post = Math.min(read('posts', 0.04, 0.6), w / 6, out / 4), bay = read('bay', 0.6, 20);
  const stairs = oneOf(props, 'stairs', deckStairs, 'none', invalid), kind = oneOf(props, 'kind', balusterKinds, 'square', invalid);
  const color = colorOf(props, 'color', '#9a7a58', invalid);
  const tone = (name: string, otherwise: Rgb) => (props[name] === undefined ? otherwise : colorOf(props, name, '', invalid));
  const frame = tone('frameColor', shade(color, 0.8)), postColor = tone('postColor', frame), railColor = tone('railColor', postColor);
  const baluster = tone('balusterColor', railColor), skirtColor = tone('skirtColor', frame);
  const mesh = new Mesh();
  if (isOn(read('iron'))) {
    const bar = 0.03, hole = 0.62, ladder = read('ladder', 0, 12), high = Math.max(rail, 0.9);
    // The frame, and flat bars across it from the wall out. The last stretch is left open for the ladder.
    for (const z of [0, out - bar]) mesh.box([0, h - 0.05, z], [w, h, z + bar], color);
    for (const x of [0, w - bar]) mesh.box([x, h - 0.05, 0], [x + bar, h, out], color);
    const slats = Math.max(2, Math.round(out / 0.11)), solid = ladder > 0 ? w - hole : w;
    for (let k = 0; k < slats; k++) mesh.box([0, h - 0.02, (k + 0.25) * out / slats], [solid, h - 0.008, (k + 0.75) * out / slats], frame);
    // A bracket under each end: a bar from the frame's outer edge back down to the wall.
    for (const x of [0, w - bar]) {
      mesh.face([[x, h - 0.05, out], [x + bar, h - 0.05, out], [x + bar, h - 0.05 - out * 0.8, 0], [x, h - 0.05 - out * 0.8, 0]], color, [0, -1, 1]);
      mesh.face([[x + bar, h - 0.05, out], [x, h - 0.05, out], [x, h - 0.05 - out * 0.8, 0], [x + bar, h - 0.05 - out * 0.8, 0]], color, [0, 1, -1]);
    }
    // The rail: two bars round the three open sides, and uprights between them.
    const edge = out - bar / 2;
    for (const y of [h + high, h + high * 0.5]) {
      mesh.box([0, y - 0.02, out - bar], [w, y, out], railColor);
      for (const x of [0, w - bar]) mesh.box([x, y - 0.02, 0], [x + bar, y, out - bar], railColor);
    }
    const posts = Math.max(2, Math.round(w / 0.16));
    for (let k = 0; k <= posts; k++) mesh.box([Math.min(w - 0.016, w * k / posts), h, edge - 0.008], [Math.min(w, w * k / posts + 0.016), h + high, edge + 0.008], baluster);
    for (const x of [bar / 2, w - bar / 2]) for (let k = 1; k * 0.16 < out - bar; k++) mesh.box([x - 0.008, h, k * 0.16 - 0.008], [x + 0.008, h + high, k * 0.16 + 0.008], baluster);
    if (ladder > 0) {
      // Two rails and a rung every 0.3, down from above the floor so there is something to hold.
      const x0 = w - hole + 0.1, x1 = w - 0.14, z = out * 0.55, low = h - ladder;
      for (const x of [x0, x1]) mesh.box([x - 0.015, low, z - 0.02], [x + 0.015, h + 0.9, z + 0.02], railColor);
      for (let y = low + 0.15; y < h + 0.85; y += 0.3) mesh.box([x0, y - 0.012, z - 0.012], [x1, y + 0.012, z + 0.012], railColor);
    }
    return mesh.mesh;
  }
  const thick = 0.04, beam = Math.min(0.22, h * 0.5), under = h - thick;
  // The floor: boards along the wall, a narrow gap between each. They pass the frame a little on the open sides.
  const rows = Math.max(1, Math.round(out / board)), deep = out / rows;
  for (let k = 0; k < rows; k++) mesh.box([-0.03, under, k * deep + (k ? 0.004 : 0)], [w + 0.03, h, (k + 1) * deep - (k === rows - 1 ? -0.03 : 0.004)], k % 2 ? shade(color, 0.94) : color);
  // The frame under them: a beam along the front and one each side, and joists between, seen from below.
  const half = post / 2;
  mesh.box([0, under - beam, out - 0.06], [w, under, out], frame);
  for (const x of [0, w - 0.06]) mesh.box([x, under - beam, 0], [x + 0.06, under, out - 0.06], frame);
  const joists = Math.max(1, Math.round(w / 0.6));
  for (let k = 1; k < joists; k++) mesh.box([w * k / joists - 0.025, under - beam * 0.8, 0], [w * k / joists + 0.025, under, out - 0.06], shade(frame, 0.9));
  // Where the stairs meet the deck, as a stretch of one of its open sides.
  const wide = Math.min(read('steps', 0.5, 10), (stairs === 'front' ? w : out) - 2 * post - 0.1);
  const flight = stairs !== 'none' && wide >= 0.5;
  // Posts: along the front no more than a bay apart, and at the wall each side. They carry the frame from the
  // ground when the deck is high enough to see under, and stand above the floor to carry the rail.
  const across = Math.max(1, Math.ceil((w - post) / bay)), back = Math.max(1, Math.ceil((out - post) / bay));
  const stands: [number, number][] = [];
  for (let k = 0; k <= across; k++) stands.push([half + (w - post) * k / across, out - half]);
  for (let k = 0; k < back; k++) for (const x of [half, w - half]) stands.push([x, half + (out - post) * k / back]);
  // The gap for the stairs is between two posts of its own.
  // From the front, a flight that turns comes back on its right: the two of them are in the middle together, or
  // the first is as far left as it can be, so that neither is past the deck's end.
  // `at` says where along the front the gap starts; without it the gap is in the middle.
  const placed = read('at', -1, 200);
  const turned = isOn(read('turn')), first = placed >= 0 ? Math.min(placed, w - post - wide) : turned ? Math.max(post + 0.05, (w - 2 * wide) / 2) : (w - wide) / 2;
  const gap: [number, number] = stairs === 'front' ? [first, first + wide] : [out - post - wide, out - post];
  if (flight && stairs === 'front') for (const x of gap) stands.push([x + (x < w / 2 ? -half : half), out - half]);
  if (flight && stairs !== 'front') stands.push([stairs === 'left' ? half : w - half, gap[0] - half]);
  const foot = h > 0.5 ? 0 : under - beam;
  // A post that would stand where the steps come up stops under the floor.
  const inGap = (x: number, z: number) => flight && (stairs === 'front'
    ? z > out - post && x > gap[0] && x < gap[1]
    : Math.abs(x - (stairs === 'left' ? half : w - half)) < 1e-6 && z > gap[0] && z < gap[1]);
  // A deck one can walk under shows how it stands: a ledger on the wall, a beam under the joists carried by the
  // front posts, a brace from each of those posts up to the beam, and a concrete footing under every post.
  const carried = foot === 0 && h >= 1.4, drop = Math.min(0.2, h * 0.1), footing: Rgb = [0.42, 0.41, 0.38];
  if (carried) {
    mesh.box([0.06, under - beam, 0], [w - 0.06, under - 0.02, 0.045], shade(frame, 0.92));
    mesh.box([-0.03, under - beam - drop, out - post - 0.07], [w + 0.03, under - beam, out - post + 0.02], shade(frame, 0.96));
  }
  for (const [x, z] of stands) {
    if (carried) mesh.box([Math.max(-0.03, x - half - 0.07), 0, Math.max(0, z - half - 0.07)], [Math.min(w + 0.03, x + half + 0.07), 0.1, Math.min(out + 0.03, z + half + 0.07)], footing);
    if (carried && z > out - post && !inGap(x, z) && h >= 1.9) {
      // The brace leans toward the middle of the deck, clear of where the steps come up.
      const way = x < w / 2 ? 1 : -1, reach = Math.min(0.6, h * 0.25, w / 4), top = under - beam - drop, x1 = x + way * (half + reach);
      if (!(flight && stairs === 'front' && Math.max(x, x1) > gap[0] - 0.02 && Math.min(x, x1) < gap[1] + 0.02)) {
        const a = x + way * half, t = 0.07, z0 = out - half - 0.035, z1 = out - half + 0.035;
        const shape: [number, number][] = [[a, top - reach - t], [a, top - reach], [x1, top], [x1 + way * t, top]];
        for (const [zz, toward] of [[z0, -1], [z1, 1]] as const) mesh.face(shape.map(([px, py]): Vec3 => [px, py, zz]), shade(frame, 0.95), [0, 0, toward]);
        mesh.face([[shape[1][0], shape[1][1], z0], [shape[2][0], shape[2][1], z0], [shape[2][0], shape[2][1], z1], [shape[1][0], shape[1][1], z1]], frame, [-way, 1, 0]);
        mesh.face([[shape[0][0], shape[0][1], z0], [shape[3][0], shape[3][1], z0], [shape[3][0], shape[3][1], z1], [shape[0][0], shape[0][1], z1]], shade(frame, 0.8), [way, -1, 0]);
      }
    }
    if (inGap(x, z)) { if (under - beam - foot > 0.01) mesh.box([x - half, foot, z - half], [x + half, under - beam, z + half], postColor); continue; }
    mesh.box([x - half, foot, z - half], [x + half, h + rail, z + half], postColor);
    if (rail > 0) mesh.box([x - half - 0.02, h + rail, Math.max(0, z - half - 0.02)], [x + half + 0.02, h + rail + 0.04, z + half + 0.02], railColor);
  }
  if (rail > 0) {
    // The railing between the posts, left open where the stairs come up.
    const spacing = read('spacing', 0.03), run = (a: Vec3, b: Vec3) => balusterRun(mesh, a, b, rail, spacing, kind, 0.035, 0.05, baluster, railColor);
    const along = (from: number, to: number, at: (v: number) => Vec3, open?: [number, number]) => {
      const cuts = open ? [from, open[0], open[1], to] : [from, to];
      for (let i = 0; i < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > 0.12) run(at(cuts[i]), at(cuts[i + 1]));
    };
    for (let k = 0; k < across; k++) {
      const a = half + (w - post) * k / across + half, b = half + (w - post) * (k + 1) / across - half;
      const open: [number, number] | undefined = flight && stairs === 'front' && gap[0] < b && gap[1] > a ? [Math.max(a, gap[0] - post), Math.min(b, gap[1] + post)] : undefined;
      along(a, b, x => [x, h, out - half], open);
    }
    for (const [side, x] of [['left', half], ['right', w - half]] as const) {
      for (let k = 0; k < back; k++) {
        const a = (k ? half + (out - post) * k / back + half : 0.02), b = k + 1 < back ? half + (out - post) * (k + 1) / back - half : out - post;
        const open: [number, number] | undefined = flight && stairs === side && gap[0] < b && gap[1] > a ? [Math.max(a, gap[0] - post), b] : undefined;
        along(a, b, z => [x, h, z], open);
      }
    }
  }
  const screen = read('screen', 0, 4);
  if (screen > 0) {
    // A screen along the side away from the stairs, toward the neighbour: upright boards with a gap between,
    // a rail under their tops and a cap on them. Taller than the railing, so nobody looks across.
    const x = stairs === 'left' ? w - half : half, boards = Math.max(2, Math.round(out / 0.14)), run = out / boards;
    for (let k = 0; k < boards; k++) mesh.box([x - 0.012, h + 0.06, k * run + 0.012], [x + 0.012, h + screen, (k + 1) * run - 0.012], k % 2 ? shade(skirtColor, 0.94) : skirtColor);
    for (const y of [h + 0.2, h + screen - 0.22]) mesh.box([x - 0.035, y, 0], [x + 0.035, y + 0.07, out], frame);
    mesh.box([x - 0.045, h + screen, 0], [x + 0.045, h + screen + 0.035, out + 0.02], railColor);
    mesh.box([x - half, h, out - post], [x + half, h + screen, out], postColor);
  }
  // `open` leaves the gap in the rail and builds no flight: something else comes up to it.
  if (flight && !isOn(read('open'))) {
    // The flight is the stairs part, turned to run down from the edge it leaves.
    const steps = stairsMesh({
      width: wide, height: h, landing: 0, tread: read('tread', 0.1, 1), wall: rail > 0 ? 0.09 : 0, balusters: rail > 0 ? 1 : 0, kind, spacing: read('spacing', 0.03), timber: 1, pad: 0.9,
      ...(turned && { turn: stairs === 'left' ? 'left' : 'right' }),
      color: hexOf(color), wallColor: hexOf(frame), trimColor: hexOf(railColor), balusterColor: hexOf(baluster), postColor: hexOf(postColor),
    }, node);
    if (stairs === 'front') mesh.place(steps, [gap[0], 0, out], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
    else if (stairs === 'left') mesh.place(steps, [0, 0, gap[0]], [0, 0, 1], [0, 1, 0], [-1, 0, 0]);
    else mesh.place(steps, [w, 0, gap[1]], [0, 0, -1], [0, 1, 0], [1, 0, 0]);
  }
  if (isOn(read('skirt')) && under - beam > 0.15) {
    // Upright boards under the frame on the three open sides, set just inside the posts.
    const low = under - beam, slats = (a: Vec3, b: Vec3, toward: Vec3) => {
      const length = Math.hypot(b[0] - a[0], b[2] - a[2]), count = Math.max(1, Math.round(length / 0.16));
      for (let k = 0; k < count; k++) {
        const at = (v: number, y: number): Vec3 => [a[0] + (b[0] - a[0]) * v, y, a[2] + (b[2] - a[2]) * v];
        mesh.face([at(k / count, 0), at((k + 1) / count - 0.02 / length, 0), at((k + 1) / count - 0.02 / length, low), at(k / count, low)], k % 2 ? shade(skirtColor, 0.93) : skirtColor, toward);
      }
    };
    slats([post, 0, out - post], [w - post, 0, out - post], [0, 0, 1]);
    slats([post, 0, 0], [post, 0, out - post], [-1, 0, 0]);
    slats([w - post, 0, 0], [w - post, 0, out - post], [1, 0, 0]);
  }
  return mesh.mesh;
}

export const porticoDefaults = {
  width: 1.7, height: 3, out: 0.9, column: 0.17, pediment: 1, round: 0, flutes: 0, arch: 0, spindles: 0, balcony: 0, dentils: 0,
};

/**
 * A porch over a door: two columns (square, or `round` with a `capital`) and two flat ones against the wall, a beam
 * across them, and a small gable. Between the columns under the beam there can be an arch (`arch`, 1 for a half
 * circle) or a row of spindles (`spindles`, its height); on a flat top, a balustrade (`balcony`, its height).
 */
export function porticoMesh(props: Props, node: string): PartMesh {
  const invalid: Invalid = message => fail('invalid-geometry', `${node}: ${message}`);
  const read = reader(props, porticoDefaults, invalid);
  const w = read('width', 0.3), h = read('height', 0.5), out = read('out', 0.1, 5), c = Math.min(read('column', 0.03, 1), w / 5);
  const pediment = read('pediment', 0, 2), round = isOn(read('round')), arch = read('arch', 0, 1), spindles = read('spindles', 0, 2), balcony = read('balcony', 0, 3);
  const color = colorOf(props, 'color', '#f2efe6', invalid);
  const tone = (name: string, otherwise: Rgb) => (props[name] === undefined ? otherwise : colorOf(props, name, '', invalid));
  const accent = tone('accentColor', color), capitalColor = tone('capitalColor', color), baluster = tone('balusterColor', color);
  const capital = oneOf(props, 'capital', capitals, 'doric', invalid);
  const mesh = new Mesh();
  const beam = Math.min(0.42, h * 0.16), top = h - beam;
  for (const x of [0, w - c]) {
    for (const [z0, z1] of [[out - c, out], [0, c * 0.4]]) {
      if (round && z0 > 0) {
        roundColumn(mesh, x + c / 2, out - c / 2, 0, top, c / 2, { flutes: isOn(read('flutes')), capital, color, capitalColor });
        continue;
      }
      mesh.box([x, 0.14, z0], [x + c, top - 0.1, z1], color);
      // A base and a head, wider than the shaft.
      mesh.box([x - 0.04, 0, z0 - (z0 ? 0.04 : 0)], [x + c + 0.04, 0.14, z1 + 0.04], color);
      mesh.box([x - 0.04, top - 0.1, z0 - (z0 ? 0.04 : 0)], [x + c + 0.04, top, z1 + 0.04], capitalColor);
    }
  }
  mesh.box([-0.06, top, 0], [w + 0.06, h - beam * 0.3, out + 0.06], color);
  mesh.box([-0.14, h - beam * 0.3, 0], [w + 0.14, h, out + 0.14], shade(color, 1.04));
  if (isOn(read('dentils'))) friezeBand(mesh, -0.06, w + 0.06, h - beam * 0.52, h - beam * 0.3, 'dentils', 0.11, accent, out + 0.06);
  const span = w - 2 * c;
  if (arch > 0 && span > 0.2) {
    // The wall between the beam and an arch that springs from the columns.
    const rise = Math.min(arch * span / 2, top * 0.6), z0 = out - c * 0.8, z1 = out - c * 0.2, steps = 10;
    const at = (i: number): [number, number] => [c + span / 2 - span / 2 * Math.cos(Math.PI * i / steps), top - rise + rise * Math.sin(Math.PI * i / steps)];
    for (let i = 0; i < steps; i++) {
      const [ax, ay] = at(i), [bx, by] = at(i + 1);
      for (const z of [z0, z1]) mesh.face([[ax, ay, z], [bx, by, z], [bx, top, z], [ax, top, z]], color, [0, 0, z === z1 ? 1 : -1]);
      mesh.face([[ax, ay, z0], [bx, by, z0], [bx, by, z1], [ax, ay, z1]], accent, [span / 2 + c - (ax + bx) / 2, -1, 0]);
    }
    mesh.disc(c + span * 0.1, top - rise * 0.2, Math.min(span * 0.07, rise * 0.16), z1 + 0.012, 10, accent);
    mesh.disc(w - c - span * 0.1, top - rise * 0.2, Math.min(span * 0.07, rise * 0.16), z1 + 0.012, 10, accent);
  } else if (spindles > 0 && span > 0.2) {
    balusterRun(mesh, [c, top - spindles - 0.05, out - c / 2], [w - c, top - spindles - 0.05, out - c / 2], spindles + 0.05, 0.1, 'spindle', 0.05, 0.045, baluster, color);
  }
  if (pediment > 0) gablet(mesh, -0.14, w + 0.14, h, pediment, out + 0.14, color);
  else if (balcony > 0) {
    // A balustrade round the flat top: across the front and back along each side.
    const edge = 0.08, front = out + 0.04, post = 0.13, tin: Rgb = [0.2, 0.21, 0.22];
    // The top is a roof: sheet metal laid to fall to the front, seamed, and turned up the wall behind it.
    mesh.face([[-edge + 0.03, h + 0.035, 0], [w + edge - 0.03, h + 0.035, 0], [w + edge - 0.03, h + 0.012, front - 0.03], [-edge + 0.03, h + 0.012, front - 0.03]], tin, [0, 1, 0]);
    mesh.box([-edge + 0.03, h + 0.035, 0], [w + edge - 0.03, h + 0.15, 0.012], shade(tin, 1.15));
    for (let k = 1, seams = Math.max(2, Math.round(w / 0.5)); k < seams; k++) {
      const x = -edge + (w + 2 * edge) * k / seams;
      mesh.face([[x - 0.008, h + 0.05, 0.012], [x + 0.008, h + 0.05, 0.012], [x + 0.008, h + 0.027, front - 0.04], [x - 0.008, h + 0.027, front - 0.04]], shade(tin, 1.2), [0, 1, 0]);
    }
    balusterRun(mesh, [-edge + post, h, front], [w + edge - post, h, front], balcony, 0.13, 'turned', 0.07, 0.06, baluster, color);
    for (const x of [-edge, w + edge]) {
      balusterRun(mesh, [x, h, 0.04], [x, h, front - post / 2], balcony, 0.13, 'turned', 0.07, 0.06, baluster, color);
      newelPost(mesh, x, h, front, post, balcony + 0.06, color, color);
    }
  }
  return mesh.mesh;
}

export const storefrontDefaults = {
  width: 5, height: 3.4, bulkhead: 0.5, transom: 0.55, fascia: 0.5, pier: 0.22, bays: 2, door: 1.05, doorAt: 0.5, recess: 0.9, awning: 0, trade: 0, sign: 0, blade: 0,
};
/**
 * What a shop sells, by `trade`: 0 is a shop that does not say. Each has the names it may carry over its door,
 * what its awning is (`stripes`, `plain` in one colour, or `none` whatever `awning` says), and its own paint for
 * the sign band and the awning where it has one.
 */
/** What a face that is lit from within carries in a mesh's `finishes` (the grammar's `lit` finish): letters of light; and one more, a whole panel of it, which is dimmer. */
const litFinish = 16;
export const storefrontTrades: readonly { trade: string; names: readonly string[]; awning: 'stripes' | 'plain' | 'none'; band?: Rgb; cloth?: Rgb; letters?: Rgb }[] = [
  { trade: 'shop', names: [''], awning: 'stripes' },
  { trade: 'cafe', names: ['CAFE', 'COFFEE', 'ESPRESSO', 'BAKERY'], awning: 'stripes', band: [0.16, 0.1, 0.07], letters: [0.92, 0.84, 0.66] },
  { trade: 'grocery', names: ['MARKET', 'GROCERY', 'PRODUCE', 'CORNER STORE'], awning: 'plain', band: [0.08, 0.26, 0.12], cloth: [0.08, 0.3, 0.14], letters: [0.95, 0.93, 0.8] },
  { trade: 'restaurant', names: ['NOODLES', 'TAQUERIA', 'PIZZA', 'DINER', 'GRILL'], awning: 'plain', band: [0.36, 0.06, 0.05], cloth: [0.4, 0.07, 0.06], letters: [0.96, 0.9, 0.7] },
  { trade: 'laundromat', names: ['LAUNDROMAT', 'COIN LAUNDRY', 'WASH - DRY'], awning: 'none', band: [0.82, 0.86, 0.9], letters: [0.05, 0.2, 0.55] },
  { trade: 'bookstore', names: ['BOOKS', 'USED BOOKS', 'BOOKSHOP'], awning: 'plain', band: [0.1, 0.13, 0.22], cloth: [0.12, 0.15, 0.26], letters: [0.85, 0.75, 0.45] },
  { trade: 'bar', names: ['BAR', 'TAVERN', 'COCKTAILS'], awning: 'none', band: [0.04, 0.04, 0.05], letters: [0.95, 0.25, 0.35] },
  { trade: 'closed', names: ['FOR LEASE', 'HARDWARE', 'SHOE REPAIR'], awning: 'none', band: [0.42, 0.4, 0.36], letters: [0.2, 0.2, 0.2] },
];

/**
 * A shop front: a pier each end, a sign band across the top, and between them show windows over a low solid base
 * with a row of small lights above. A door `door` wide is set back `recess` into the front, `doorAt` of the way
 * along (0 at the left, 1 at the right; a `door` of 0 is none). `bays` is the panes in each show window.
 * `awning` is how far an awning reaches out. `trade` is what it sells (`storefrontTrades`): its name is written
 * on the sign band, drawn by `sign` from the names of its trade, its awning and paint are
 * its trade's, and a shop that is `closed` has a shutter of slats down over its windows and its door. `blade` is a
 * board that hangs out from the front for those who walk along it, with the name on both faces.
 */
export function storefrontMesh(props: Props, node: string): PartMesh {
  const invalid: Invalid = message => fail('invalid-geometry', `${node}: ${message}`);
  const read = reader(props, storefrontDefaults, invalid);
  const w = read('width', 0.5), h = read('height', 1), pier = Math.min(read('pier', 0, 2), w / 6);
  const fascia = Math.min(read('fascia', 0, 3), h * 0.3), top = h - fascia;
  const bulkhead = Math.min(read('bulkhead', 0, 2), top * 0.4), transom = Math.min(read('transom', 0, 2), top * 0.3);
  const door = Math.min(read('door', 0, 5), w - 2 * pier - 0.4), recess = door > 0 ? read('recess', 0, 4) : 0, bays = Math.round(read('bays', 1, 24));
  const color = colorOf(props, 'color', '#2f3a34', invalid);
  const tone = (name: string, otherwise: Rgb) => (props[name] === undefined ? otherwise : colorOf(props, name, '', invalid));
  const base = tone('bulkheadColor', shade(color, 0.8)), glass = tone('glassColor', [0.02, 0.04, 0.07]);
  const wall = tone('wallColor', [0.6, 0.5, 0.35]), stripeSaid = tone('awningColor', [0.45, 0.05, 0.05]), stripeAltSaid = tone('awningAltColor', [0.9, 0.87, 0.8]);
  const which = Math.round(read('trade', 0, storefrontTrades.length - 1)), trade = storefrontTrades[which], shut = trade.trade === 'closed';
  const stripe = trade.cloth ?? stripeSaid, stripeAlt = trade.awning === 'plain' ? stripe : stripeAltSaid;
  const sign = trade.band ?? tone('fasciaColor', color), letters = trade.letters ?? shade(sign, 0.35);
  const name = trade.names[Math.floor(Math.abs(read('sign', 0)) * 7919) % trade.names.length];
  const mesh = new Mesh();
  // What is behind everything: the wall, seen only round the edges.
  mesh.face([[0, top, 0], [w, top, 0], [w, h, 0], [0, h, 0]], wall, [0, 0, 1]);
  for (const x of [0, w - pier]) mesh.box([x, 0, 0], [x + pier, top, 0.07], color, false, 'b');
  // After dark the name is lit from within: the lighter of the band and its letters is the one that shines, so a
  // pale band is a box of light with dark letters on it, and a dark one has letters of light. Not where it is shut.
  const bright = (one: Rgb): number => 0.2126 * one[0] + 0.7152 * one[1] + 0.0722 * one[2];
  const shines = name !== '' && !shut, boxed = shines && bright(sign) > bright(letters), lettered = shines && !boxed;
  if (boxed) mesh.finish(litFinish + 1);
  mesh.box([0, top, 0], [w, h - 0.07, 0.1], sign, false, 'b');
  mesh.finish(0);
  mesh.box([0, h - 0.07, 0], [w, h, 0.17], shade(sign, 1.1), false, 'b');
  if (lettered) mesh.finish(litFinish);
  if (name) written(mesh, name, [w / 2, top + (h - 0.07 - top) / 2, 0.105], [1, 0, 0], [0, 1, 0], Math.min(0.3, (h - 0.07 - top) * 0.6), letters, w - 2 * pier - 0.3);
  mesh.finish(0);
  // A shutter: slats from the sign band to the ground, a little proud of what they cover.
  const shutter = (a: number, b: number, z: number): void => {
    const slats = Math.max(4, Math.round(top / 0.09)), metal: Rgb = [0.36, 0.37, 0.38];
    for (let i = 0; i < slats; i++) {
      const y0 = top * i / slats, y1 = top * (i + 1) / slats;
      mesh.face([[a, y0, z + 0.012], [b, y0, z + 0.012], [b, y1, z], [a, y1, z]], shade(metal, i % 2 ? 1 : 0.86), [0, 0.13, 1]);
    }
  };
  const from = pier + (w - 2 * pier - door) * read('doorAt', 0, 1), light = top - transom, bar = 0.05, set = -0.06;
  // A show window from `a` to `b`: the base, the glass in panes, a bar, and the small lights over it.
  const show = (a: number, b: number) => {
    if (b - a < 0.15) return;
    if (shut) { shutter(a, b, 0.03); return; }
    mesh.box([a, 0, set], [b, bulkhead, 0.03], base, false, 'bd');
    mesh.box([a + 0.08, bulkhead * 0.18, 0.03], [b - 0.08, bulkhead * 0.82, 0.045], shade(base, 1.2), false, 'b');
    mesh.face([[a, bulkhead, set], [b, bulkhead, set], [b, top, set], [a, top, set]], glass, [0, 0, 1], true);
    mesh.box([a, bulkhead, set], [b, bulkhead + bar, 0.02], color, false, 'b');
    mesh.box([a, light - bar / 2, set], [b, light + bar / 2, 0.02], color, false, 'b');
    const panes = Math.max(1, Math.min(bays, Math.round((b - a) / 0.5))), small = Math.max(1, Math.round((b - a) / 0.42));
    for (let i = 0; i <= panes; i++) {
      const x = a + (b - a - bar) * i / panes;
      mesh.box([x, bulkhead + bar, set], [x + bar, light - bar / 2, 0.02], color, false, 'btd');
    }
    for (let i = 0; i <= small; i++) {
      const x = a + (b - a - bar * 0.7) * i / small;
      mesh.box([x, light + bar / 2, set], [x + bar * 0.7, top, 0.01], color, false, 'btd');
    }
  };
  show(pier, door > 0 ? from : w - pier);
  if (door > 0) {
    show(from + door, w - pier);
    // The way in: a floor, a ceiling, a glazed return each side, and the door at the back.
    const back = -recess;
    mesh.face([[from, 0.02, back], [from + door, 0.02, back], [from + door, 0.02, 0], [from, 0.02, 0]], shade(base, 1.3), [0, 1, 0]);
    mesh.face([[from, top, back], [from + door, top, back], [from + door, top, 0], [from, top, 0]], shade(sign, 0.8), [0, -1, 0]);
    for (const [x, way] of [[from, 1], [from + door, -1]] as const) {
      mesh.face([[x, 0, back], [x, 0, set], [x, bulkhead, set], [x, bulkhead, back]], base, [way, 0, 0]);
      mesh.face([[x, bulkhead, back], [x, bulkhead, set], [x, top, set], [x, top, back]], glass, [way, 0, 0], true);
    }
    if (shut) shutter(from, from + door, 0.03);
    const tall = Math.min(2.25, light);
    mesh.place(doorMesh({
      width: door, height: top, depth: 0, glazed: 0.67, panels: 3, columns: 1, trim: 0, frame: 0.06, transom: 1 - tall / top,
      color: props.doorColor ?? '#2f3a34', frameColor: props.color ?? '#2f3a34', ...(props.glassColor !== undefined && { glassColor: props.glassColor }),
    }, node), [from, 0, back], [1, 0, 0], [0, 1, 0], [0, 0, 1]);
  }
  const reach = trade.awning === 'none' ? 0 : read('awning', 0, 6);
  if (read('blade', 0, 99) > 0.5 && name) {
    // A board hung out from the pier on an arm, its name on both faces: read by one who walks along the front.
    const first = name.split(' ')[0], out = 0.85, high = 0.55, under = Math.max(2.5, top - high - 0.25), x = pier / 2;
    mesh.box([x - 0.015, under + high, 0.07], [x + 0.015, under + high + 0.03, out + 0.1], [0.08, 0.08, 0.08]);
    if (boxed) mesh.finish(litFinish + 1);
    mesh.box([x - 0.025, under, 0.2], [x + 0.025, under + high, out + 0.05], sign);
    mesh.finish(lettered ? litFinish : 0);
    for (const way of [1, -1]) written(mesh, first, [x + way * 0.027, under + high / 2, 0.2 + (out - 0.15) / 2], [0, 0, -way], [0, 1, 0], 0.16, letters, out - 0.25);
    mesh.finish(0);
  }
  if (reach > 0) {
    // An awning in stripes: from the sign band down and out, with a short hanging edge.
    const drop = Math.min(reach * 0.55, top * 0.3), stripes = Math.max(2, Math.round(w / 0.45)), hang = 0.2;
    for (let i = 0; i < stripes; i++) {
      const a = w * i / stripes, b = w * (i + 1) / stripes, paint = i % 2 ? stripeAlt : stripe;
      mesh.face([[a, top - drop, reach], [b, top - drop, reach], [b, top, 0.1], [a, top, 0.1]], paint, [0, 1, 1]);
      mesh.face([[a, top - drop - hang, reach], [b, top - drop - hang, reach], [b, top - drop, reach], [a, top - drop, reach]], paint, [0, 0, 1]);
    }
    for (const [x, way] of [[0, -1], [w, 1]] as const) mesh.face([[x, top, 0.1], [x, top - drop, reach], [x, top - drop, 0.1]], stripe, [way, 0, 0]);
  }
  // Its glass says what trade is behind it, for a renderer to light and furnish as that trade's.
  const finishes = mesh.finishes();
  return { ...mesh.mesh, ...(finishes && { finishes }), ...(which > 0 && { room: which }) };
}

export const chimneyDefaults = { width: 0.7, depth: 0.7, height: 2.4, cap: 0 };
export const chimneyKinds = ['brick', 'stub', 'flue', 'mushroom', 'cowl', 'dish', 'unit'] as const;

/**
 * What stands up from a roof, on a rectangle. `brick`: a shaft that steps out in three courses near its top, and
 * two round pots. `stub`: the same shaft cut down to a metre and capped with a sheet, the fireplace no longer
 * used. `flue`: a metal pipe with a cone over it, the vent of a furnace or a drain. `mushroom`: a short wide pipe
 * under a round hood, which lets the air out of a room below. `cowl`: a square duct under a flat cover on four
 * legs, the end of a kitchen's or a bathroom's fan. `dish`: a pole with a round dish on it, tilted to the sky, and
 * the arm that holds its eye. `unit`: a metal box on two feet with a grille in its top, the outside half of a
 * heater or a cooler. A brick chimney with a `cap` has a sheet on legs over its
 * flues in place of pots. Its brick shows a line every few courses.
 */
export function chimneyMesh(props: Props, node: string): PartMesh {
  const invalid: Invalid = message => fail('invalid-geometry', `${node}: ${message}`);
  const read = reader(props, chimneyDefaults, invalid);
  const w = read('width', 0.05), d = read('depth', 0.05), h = read('height', 0.1);
  const kind = props.kind ?? 'brick';
  if (!(chimneyKinds as readonly unknown[]).includes(kind)) return invalid('kind must be one of ' + chimneyKinds.join(', '));
  const color = colorOf(props, 'color', '#8a4f3d', invalid), pot = colorOf(props, 'potColor', '#b5694a', invalid);
  const mesh = new Mesh();
  // A round thing of eight sides about an upright through (cx, cy), from one height and radius to another.
  const round = (cx: number, cy: number, from: number, to: number, r0: number, r1: number, tone: Rgb, lid = true): void => {
    const at = (i: number, r: number, z: number): Vec3 => [cx + Math.cos(i * Math.PI / 4 + Math.PI / 8) * r, cy + Math.sin(i * Math.PI / 4 + Math.PI / 8) * r, z];
    for (let i = 0; i < 8; i++) {
      const mid = (i + 0.5) * Math.PI / 4 + Math.PI / 8;
      mesh.face([at(i, r0, from), at(i + 1, r0, from), at(i + 1, r1, to), at(i, r1, to)], tone, [Math.cos(mid), Math.sin(mid), (r0 - r1) / Math.max(1e-6, to - from)]);
    }
    if (lid && r1 > 1e-6) mesh.face(Array.from({ length: 8 }, (_, i) => at(i, r1, to)), shade(tone, 0.12), [0, 0, 1]);
  };
  if (kind === 'dish') {
    // The dish is a shallow cone of eight sides about a line tilted up from level, its face toward +y.
    const r = Math.min(w, d) / 2, cx = w / 2, cy = d * 0.35, top = h - r * 0.75, tilt = 0.6;
    mesh.box([cx - 0.025, cy - 0.025, 0], [cx + 0.025, cy + 0.025, top], shade(color, 0.6));
    mesh.box([cx - 0.09, cy - 0.09, 0], [cx + 0.09, cy + 0.09, 0.02], shade(color, 0.6));
    const way: Vec3 = [0, Math.cos(tilt), Math.sin(tilt)], up: Vec3 = [0, -Math.sin(tilt), Math.cos(tilt)];
    const rim = (i: number): Vec3 => { const a = i * Math.PI / 4, u = Math.cos(a) * r, v = Math.sin(a) * r; return [cx + u, cy + 0.05 + up[1] * v + way[1] * 0.07, top + up[2] * v + way[2] * 0.07]; };
    const hub: Vec3 = [cx, cy + 0.05, top];
    for (let i = 0; i < 8; i++) {
      mesh.face([hub, rim(i), rim(i + 1)], color, way);
      mesh.face([hub, rim(i + 1), rim(i)], shade(color, 0.7), [-way[0], -way[1], -way[2]]);
    }
    const eye: Vec3 = [cx, cy + 0.05 + way[1] * r * 0.9, top + way[2] * r * 0.9 - r * 0.35];
    mesh.box([eye[0] - 0.03, eye[1] - 0.03, eye[2] - 0.03], [eye[0] + 0.03, eye[1] + 0.03, eye[2] + 0.03], shade(color, 0.45));
    mesh.face([[cx - 0.012, cy + 0.05 - up[1] * -r, top - up[2] * r], [cx + 0.012, cy + 0.05 - up[1] * -r, top - up[2] * r], [eye[0] + 0.012, eye[1], eye[2]], [eye[0] - 0.012, eye[1], eye[2]]], shade(color, 0.45), [0, -0.5, 1]);
    return mesh.mesh;
  }
  if (kind === 'unit') {
    for (const x of [0.05, w - 0.13]) mesh.box([x, 0.04, 0], [x + 0.08, d - 0.04, 0.1], shade(color, 0.5));
    mesh.box([0, 0, 0.1], [w, d, h], color);
    mesh.face([[0.07, 0.07, h + 0.004], [w - 0.07, 0.07, h + 0.004], [w - 0.07, d - 0.07, h + 0.004], [0.07, d - 0.07, h + 0.004]], shade(color, 0.3), [0, 0, 1]);
    // Louvres down the side that faces the back.
    for (let z = 0.2; z < h - 0.1; z += 0.09) mesh.face([[0.06, d + 0.003, z], [w - 0.06, d + 0.003, z], [w - 0.06, d + 0.003, z + 0.035], [0.06, d + 0.003, z + 0.035]], shade(color, 0.45), [0, 1, 0]);
    return mesh.mesh;
  }
  if (kind === 'mushroom') {
    const r = Math.min(w, d) / 2, cx = w / 2, cy = d / 2;
    round(cx, cy, 0, 0.05, r * 1.6, r, shade(color, 0.8), false);
    round(cx, cy, 0, h * 0.7, r, r, color, false);
    round(cx, cy, h * 0.62, h * 0.66, r * 2.1, r * 2.1, shade(color, 0.7), false);
    round(cx, cy, h * 0.66, h, r * 2.1, r * 0.5, color);
    return mesh.mesh;
  }
  if (kind === 'cowl') {
    mesh.box([-0.05, -0.05, 0], [w + 0.05, d + 0.05, 0.05], shade(color, 0.75));
    mesh.box([0, 0, 0], [w, d, h - 0.14], color);
    mesh.box([0.02, 0.02, h - 0.14], [w - 0.02, d - 0.02, h - 0.05], [0.015, 0.015, 0.015]);
    mesh.box([-0.06, -0.06, h - 0.05], [w + 0.06, d + 0.06, h], shade(color, 1.1));
    return mesh.mesh;
  }
  if (kind === 'flue') {
    const r = Math.min(w, d) / 2, cx = w / 2, cy = d / 2;
    round(cx, cy, 0, 0.06, r * 1.9, r * 1.2, shade(color, 0.8), false);
    round(cx, cy, 0, h - 0.12, r, r, color);
    round(cx, cy, h - 0.07, h + 0.05, r * 1.7, 0, shade(color, 0.9), false);
    return mesh.mesh;
  }
  // Where masonry comes through a roof the roofing is turned up it, and a sheet of metal let into the brick laps
  // over that: an apron wider than the shaft, and a second edge above it.
  const flashing = colorOf(props, 'flashingColor', '#5b5e5d', invalid);
  mesh.box([-0.07, -0.07, 0], [w + 0.07, d + 0.07, 0.07], flashing);
  mesh.box([-0.025, -0.025, 0.07], [w + 0.025, d + 0.025, 0.2], shade(flashing, 1.25));
  if (kind === 'stub') {
    const low = Math.min(h, 1);
    mesh.box([0, 0, 0], [w, d, low], color);
    mesh.box([-0.06, -0.06, low], [w + 0.06, d + 0.06, low + 0.04], pot);
    return mesh.mesh;
  }
  mesh.box([0, 0, 0], [w, d, h - 0.34], color);
  // Three courses, each standing out past the one below, and one back in line over them.
  for (const [k, out] of [0.03, 0.06, 0.09].entries()) mesh.box([-out, -out, h - 0.34 + k * 0.08], [w + out, d + out, h - 0.26 + k * 0.08], shade(color, 0.96 - k * 0.04));
  mesh.box([0, 0, h - 0.1], [w, d, h], shade(color, 0.85));
  // Brick is laid in courses: a line of shadow at every third joint, up the shaft.
  for (let z = 0.42; z < h - 0.4; z += 0.225) {
    for (const [a, b, n] of [[[0, 0], [w, 0], [0, -1, 0]], [[w, 0], [w, d], [1, 0, 0]], [[w, d], [0, d], [0, 1, 0]], [[0, d], [0, 0], [-1, 0, 0]]] as [Pt, Pt, Vec3][]) {
      const o = 0.004;
      mesh.face([[a[0] + n[0] * o, a[1] + n[1] * o, z], [b[0] + n[0] * o, b[1] + n[1] * o, z], [b[0] + n[0] * o, b[1] + n[1] * o, z + 0.014], [a[0] + n[0] * o, a[1] + n[1] * o, z + 0.014]], shade(color, 0.62), n);
    }
  }
  if (isOn(read('cap'))) {
    // A sheet of metal on four legs keeps the rain out of flues that are still used.
    for (const [x, y] of [[0.04, 0.04], [w - 0.07, 0.04], [0.04, d - 0.07], [w - 0.07, d - 0.07]]) mesh.box([x, y, h], [x + 0.03, y + 0.03, h + 0.16], pot);
    mesh.box([-0.05, -0.05, h + 0.16], [w + 0.05, d + 0.05, h + 0.19], pot);
    mesh.box([0.08, 0.08, h], [w - 0.08, d - 0.08, h + 0.01], [0.015, 0.015, 0.015]);
    return mesh.mesh;
  }
  const r = Math.min(w * 0.16, d * 0.3);
  for (const x of [w * 0.28, w * 0.72]) {
    round(x, d / 2, h, h + 0.34, r, r * 0.8, pot);
    round(x, d / 2, h + 0.3, h + 0.36, r * 0.95, r * 0.95, shade(pot, 0.9), false);
  }
  return mesh.mesh;
}
