import {
  arithmetic, type ContextValue, type ContextValues, type ExtensionNodeEvalContext, type ExtensionNodeType, fail, freeze, isOrient,
  isRecord, lsystem, type Orient, placement, seededRandom, type Vec3, vector,
} from '@constructive-3d/core';

import { type BarkPattern, barkPatterns, barkSurface } from './bark-image.js';
import { type CrownShape, crownShapes, growCrown } from './crown.js';
import { type LeafImage, leafImage, sprayImage, sprayRelief, type Venation, venations } from './leaf-image.js';
import { plantKinds } from './plant-kinds.js';

// Held here because looking `Math` up as a global in every inner loop is slow where globals are wrapped, as they are
// under a test runner.
const math = Math;

const { cross, dot, matrix, normalize, point: transformed, scale: scaled, sub } = vector;

type Invalid = (message: string) => never;
type Rgb = [number, number, number];
export type PlantMesh = {
  primitive: 'mesh'; positions: number[]; indices: number[]; normals?: number[]; colors?: number[]; uvs?: number[];
  /** An image the mesh is drawn with: its colours, and where it is see-through. Both faces are then drawn. */
  image?: LeafImage;
  /** With an image: how the surface stands, as slopes, for the light to fall on. */
  normalImage?: LeafImage;
  /** With an image: how much of it each corner takes, from 0 to 1. Left out, all of it everywhere. */
  imageShares?: number[];
};

/** A number, or a string of arithmetic over the names. */
function numberOf(value: unknown, names: Readonly<Record<string, number>>, label: string, invalid: Invalid): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') return arithmetic(value, names, invalid);
  return invalid(label + ' must be a number or arithmetic over the parameters');
}

/** Replaces each `${...}` in a string with its value. */
function fill(text: string, names: Readonly<Record<string, number>>, invalid: Invalid): string {
  return text.replace(/\$\{([^}]*)\}/g, (_, inner: string) => String(Number(arithmetic(inner, names, invalid).toFixed(6))));
}

function rgb(value: unknown, label: string, invalid: Invalid): Rgb {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)) {
    // A hex colour is sRGB, as on a screen; vertex colours are linear.
    return [1, 3, 5].map(i => {
      const c = parseInt(value.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    }) as Rgb;
  }
  if (Array.isArray(value) && value.length === 3 && value.every(c => typeof c === 'number' && Number.isFinite(c))) return value as Rgb;
  return invalid(label + ' must be #rrggbb or linear [r, g, b]');
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// ---- A leaf. It grows from the origin along +X, its blade lies across Z, and it bends toward -Y. ----

/** How wide a leaf is along its length, 0 at the stem to 1 at the tip, as a share of its full width. */
const shapes: Record<string, (t: number) => number> = {
  strap: t => math.min(1, 0.55 + t * 5) * math.max(0, 1 - t ** 3.2) ** 0.75,
  sword: t => math.min(1, 0.6 + t * 3.5) * math.max(0, 1 - t) ** 0.7,
  lance: t => math.sin(math.PI * math.min(1, t) ** 0.7) ** 0.85,
  ovate: t => math.sin(math.PI * math.min(1, t) ** 0.62) ** 0.6,
  heart: t => math.min(1, 0.72 + t * 2.2) * math.max(0, 1 - t ** 1.9) ** 0.62,
  round: t => math.sqrt(math.max(0, 1 - (2 * t - 1) ** 2)),
  needle: t => math.max(0, 1 - t ** 4),
  spoon: t => math.sin(math.PI * math.min(1, t) ** 1.7) ** 0.7,
};
/** The names of the leaf and petal shapes. */
export const leafShapes: readonly string[] = Object.keys(shapes);

/** sRGB bytes of a colour, for an image. */
function bytes(value: unknown, label: string, invalid: Invalid): [number, number, number] {
  if (typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value)) return [1, 3, 5].map(i => parseInt(value.slice(i, i + 2), 16)) as [number, number, number];
  return rgb(value, label, invalid).map(c => 255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)) as [number, number, number];
}

export const leafDefaults = {
  length: 1, width: 0.25, arch: 30, fold: 0.2, twist: 0, segments: 5, stalk: 0, shade: 1,
  lobes: 0, lobeDepth: 0.5, wave: 0, veins: 0, teeth: 0, toothDepth: 0.15, holes: 0, resolution: 128,
  baseTaper: 0.6, tipTaper: 1,
  // A spray: this many leaves on a twig, drawn as one image, the twig this many leaf lengths long.
  spray: 0, sprayLength: 2.2,
};

/** Corners across the blade: edge, midrib, edge; and half-way points when there is detail to carry. */
const plain = [1, 0, -1], detailed = [1, 0.5, 0, -0.5, -1];

export function leafMesh(props: ContextValues, node: string): PlantMesh {
  const invalid: Invalid = message => fail('invalid-geometry', `${node}: ${message}`);
  const read = (name: keyof typeof leafDefaults) => {
    const value = props[name] ?? leafDefaults[name];
    if (typeof value !== 'number' || !Number.isFinite(value)) return invalid(name + ' must be a finite number');
    return value;
  };
  const length = read('length'), width = read('width'), fold = read('fold'), stalk = read('stalk'), shade = read('shade');
  const arch = read('arch') * (math.PI / 180), twist = read('twist') * (math.PI / 180);
  const lobes = read('lobes'), lobeDepth = read('lobeDepth'), wave = read('wave'), veins = read('veins');
  if (!(length > 0) || !(width > 0)) return invalid('length and width must be positive');
  if (!Number.isInteger(read('segments')) || read('segments') < 1 || read('segments') > 64) {
    return invalid('segments must be a whole number from 1 to 64');
  }
  if (!Number.isInteger(lobes) || lobes < 0 || lobes > 16) return invalid('lobes must be a whole number from 0 to 16');
  if (lobeDepth < 0 || lobeDepth > 1) return invalid('lobeDepth must be from 0 to 1');
  if (stalk < 0 || veins < 0) return invalid('stalk and veins cannot be negative');
  // Lobes and veins need enough rows to show.
  const segments = math.min(64, math.max(read('segments'), lobes * 6, props.ribColor === undefined ? 0 : math.ceil(veins) * 2));
  const shape = props.shape ?? 'lance';
  // `taper` is the outline as two numbers: how slowly it widens from the stalk and how slowly it narrows to the tip.
  const baseTaper = read('baseTaper'), tipTaper = read('tipTaper');
  if (!(baseTaper > 0) || !(tipTaper > 0)) return invalid('baseTaper and tipTaper must be positive');
  const widest = baseTaper / (baseTaper + tipTaper), most = widest ** baseTaper * (1 - widest) ** tipTaper;
  const profile = shape === 'taper' ? (t: number) => math.max(0, t) ** baseTaper * math.max(0, 1 - t) ** tipTaper / most
    : typeof shape === 'string' ? shapes[shape] : undefined;
  if (!profile) return invalid('shape must be taper or one of ' + Object.keys(shapes).join(', '));
  const spray = read('spray');
  if (!Number.isInteger(spray) || spray < 0 || spray > 24 || spray === 1) return invalid('spray must be 0, or a whole number of leaves from 2 to 24');
  if (!(read('sprayLength') > 0)) return invalid('sprayLength must be positive');
  // A spray is an image whatever the rest of the plant is.
  const detail = spray ? 'image' : props.detail ?? 'mesh';
  if (detail !== 'mesh' && detail !== 'image') return invalid('detail must be mesh or image');
  if (detail === 'image') return imageLeaf(props, profile, { length, width, fold, stalk, shade, arch, twist, segments: read('segments'), lobes, lobeDepth, veins }, read, invalid);
  const colour = (name: string) => props[name] === undefined ? undefined : scaled(rgb(props[name], name, invalid), shade) as Rgb;
  const base = colour('color') ?? scaled(rgb('#2f6b2a', 'color', invalid), shade) as Rgb;
  const tip = colour('tipColor') ?? base, rib = colour('ribColor'), edge = colour('edgeColor');

  const across = (veins && rib) || wave || edge ? detailed : plain;
  const positions: number[] = [], colors: number[] = [], indices: number[] = [], uvs: number[] = [];
  const vertex = (p: Vec3, c: Rgb, u: number, v: number) => {
    positions.push(p[0], p[1], p[2]);
    colors.push(c[0], c[1], c[2]);
    uvs.push(u, v);
    return positions.length / 3 - 1;
  };
  let at: Vec3 = [0, 0, 0];
  if (stalk > 0) {
    // A thin strip from the stem to the blade, in the midrib's colour.
    const half = math.max(width * 0.04, length * 0.004), tone = rib ?? base;
    const a = vertex([0, 0, -half], tone, 0.5, 0), b = vertex([0, 0, half], tone, 0.5, 0);
    const c = vertex([stalk, 0, half], tone, 0.5, 0), d = vertex([stalk, 0, -half], tone, 0.5, 0);
    indices.push(a, b, c, a, c, d);
    at = [stalk, 0, 0];
  }
  let bend = 0;
  const rows: number[][] = [];
  for (let k = 0; k <= segments; k++) {
    const t = k / segments;
    const heading: Vec3 = [math.cos(bend), -math.sin(bend), 0], normal: Vec3 = [math.sin(bend), math.cos(bend), 0];
    // The blade twists about its own midrib toward the tip.
    const turn = twist * t;
    const side: Vec3 = [normal[0] * -math.sin(turn), normal[1] * -math.sin(turn), math.cos(turn)];
    const lifted = cross(side, heading);
    // Lobes cut notches into the outline: full width between them, `lobeDepth` of it gone at each notch.
    // The notches are narrow slits; the lobes between them keep their width.
    const notch = lobes ? 1 - lobeDepth * (0.5 + 0.5 * math.cos(2 * math.PI * lobes * t)) ** 3 : 1;
    const half = math.max(width * 0.02, width / 2 * profile(t) * notch);
    const tone = mix(base, tip, t ** 1.4);
    // Side veins: thin bands of the midrib's colour running out from it.
    const vein = veins && rib ? math.abs(math.sin(math.PI * veins * t)) ** 8 * 0.7 : 0;
    rows.push(across.map(offset => {
      const out = math.abs(offset);
      const lift = fold * half * out + wave * width * 0.5 * out * out * math.sin(t * 6 * math.PI + (offset > 0 ? 0 : 1.7));
      let shade = tone;
      if (edge) shade = mix(shade, edge, out * out);
      if (rib) shade = offset === 0 ? mix(rib, tone, t * 0.5) : out === 0.5 ? mix(shade, rib, vein) : shade;
      return vertex([
        at[0] + side[0] * half * offset + lifted[0] * lift, at[1] + side[1] * half * offset + lifted[1] * lift,
        at[2] + side[2] * half * offset + lifted[2] * lift,
      ], shade, (offset + 1) / 2, t);
    }));
    if (k < segments) {
      at = [at[0] + heading[0] * length / segments, at[1] + heading[1] * length / segments, at[2]];
      // It bends more toward the tip, where the blade is thinner.
      bend += arch * 2 * (k + 1) / (segments * (segments + 1));
    }
  }
  for (let k = 0; k < segments; k++) {
    for (let j = 0; j < across.length - 1; j++) {
      const a = rows[k][j], b = rows[k][j + 1], c = rows[k + 1][j], d = rows[k + 1][j + 1];
      indices.push(a, b, d, a, d, c);
    }
  }
  // A leaf is seen from above and below: every face is given again, facing the other way.
  for (let i = 0, count = indices.length; i < count; i += 3) indices.push(indices[i], indices[i + 2], indices[i + 1]);
  return { primitive: 'mesh', positions, indices, colors, uvs };
}

/**
 * A leaf whose outline, veins and colours are an image: the mesh is a plain strip as wide as the blade's widest
 * point, bent and folded like any leaf, and the image cuts the outline out of it.
 */
function imageLeaf(
  props: ContextValues, profile: (t: number) => number, size: Record<string, number>,
  read: (name: keyof typeof leafDefaults) => number, invalid: Invalid,
): PlantMesh {
  const { fold, stalk, shade, arch, twist, lobes, lobeDepth, veins } = size;
  let { length, width } = size;
  const venation = (props.venation ?? 'pinnate') as Venation;
  if (!venations.includes(venation)) return invalid('venation must be one of ' + venations.join(', '));
  const teeth = read('teeth'), toothDepth = read('toothDepth'), holes = read('holes'), resolution = read('resolution');
  if (!Number.isInteger(resolution) || resolution < 16 || resolution > 512) return invalid('resolution must be a whole number from 16 to 512');
  if (teeth < 0 || toothDepth < 0 || toothDepth > 1 || holes < 0 || holes > 1) return invalid('teeth, toothDepth and holes are out of range');
  const seed = props.seed ?? 0;
  if (typeof seed !== 'number' || !Number.isSafeInteger(seed)) return invalid('seed must be a safe integer');
  const color = bytes(props.color ?? '#2f6b2a', 'color', invalid);
  const look = {
    // Leaves of one kind differ a little in size but share one image, drawn at the kind's own proportions.
    profile, aspect: typeof props.proportion === 'number' && props.proportion > 0 ? props.proportion : width / length, lobes, lobeDepth, teeth, toothDepth, venation, veins: veins || 6, holes, color,
    tipColor: props.tipColor === undefined ? color : bytes(props.tipColor, 'tipColor', invalid),
    // Without a colour of their own, veins are a paler shade of the leaf.
    veinColor: props.veinColor ?? props.ribColor
      ? bytes(props.veinColor ?? props.ribColor, 'veinColor', invalid)
      : color.map(c => math.min(255, c * 1.17 + 13)) as [number, number, number],
    ...(props.edgeColor !== undefined && { edgeColor: bytes(props.edgeColor, 'edgeColor', invalid) }),
    seed, resolution,
  };
  const key = JSON.stringify([props.shape ?? 'lance', read('baseTaper'), read('tipTaper'), look]);
  let image = leafImage(look, key);
  const spray = read('spray');
  if (spray) {
    // The strip is the whole spray: as long as the twig with its last leaf, and as wide as the leaves reach.
    const twig = bytes(props.twigColor ?? '#5b5a34', 'twigColor', invalid);
    const made = sprayImage(image, look.aspect, spray, twig, seed, JSON.stringify([key, spray, twig]));
    image = made;
    length *= read('sprayLength');
    width = length * made.proportion;
  }

  // Few rows are needed: the strip only has to carry the bend.
  const segments = math.max(1, math.min(spray ? 2 : size.segments, 8));
  const positions: number[] = [], colors: number[] = [], indices: number[] = [], uvs: number[] = [];
  let at: Vec3 = [stalk, 0, 0], bend = 0;
  for (let k = 0; k <= segments; k++) {
    const t = k / segments, turn = twist * t;
    const heading: Vec3 = [math.cos(bend), -math.sin(bend), 0], normal: Vec3 = [math.sin(bend), math.cos(bend), 0];
    const side: Vec3 = [normal[0] * -math.sin(turn), normal[1] * -math.sin(turn), math.cos(turn)];
    const lifted = cross(side, heading), half = width / 2;
    for (const offset of plain) {
      const lift = fold * half * math.abs(offset);
      positions.push(at[0] + side[0] * half * offset + lifted[0] * lift, at[1] + side[1] * half * offset + lifted[1] * lift,
        at[2] + side[2] * half * offset + lifted[2] * lift);
      colors.push(shade, shade, shade);
      uvs.push((offset + 1) / 2, t);
    }
    if (k < segments) {
      at = [at[0] + heading[0] * length / segments, at[1] + heading[1] * length / segments, at[2]];
      bend += arch * 2 * (k + 1) / (segments * (segments + 1));
    }
  }
  for (let k = 0; k < segments; k++) {
    for (let j = 0; j < 2; j++) {
      const a = k * 3 + j, b = a + 1, c = a + 3, d = c + 1;
      indices.push(a, b, d, a, d, c);
    }
  }
  // A spray says how each of its leaves lies.
  const relief = spray ? sprayRelief(image) : undefined;
  return { primitive: 'mesh', positions, indices, colors, uvs, image, ...(relief && { normalImage: relief }) };
}

// ---- A flower and a fruit. Both sit at the end of a stem that runs along +X. ----

export const flowerDefaults = {
  petals: 5, length: 0.1, width: 0.05, open: 65, curl: 25, layers: 1, center: 0.02, fold: 0.15, shade: 1,
};

export function flowerMesh(props: ContextValues, node: string): PlantMesh {
  const invalid: Invalid = message => fail('invalid-geometry', `${node}: ${message}`);
  const read = (name: keyof typeof flowerDefaults) => {
    const value = props[name] ?? flowerDefaults[name];
    if (typeof value !== 'number' || !Number.isFinite(value)) return invalid(name + ' must be a finite number');
    return value;
  };
  const petals = read('petals'), layers = read('layers'), center = read('center'), shade = read('shade');
  if (!Number.isInteger(petals) || petals < 1 || petals > 64) return invalid('petals must be a whole number from 1 to 64');
  if (!Number.isInteger(layers) || layers < 1 || layers > 6) return invalid('layers must be a whole number from 1 to 6');
  if (center < 0) return invalid('center cannot be negative');
  const mesh: PlantMesh = { primitive: 'mesh', positions: [], indices: [], colors: [], uvs: [] };
  for (let layer = 0; layer < layers; layer++) {
    // Inner layers are smaller and stand more upright.
    const inward = layer / layers;
    const open = read('open') * (1 - inward * 0.6) * (math.PI / 180);
    const petal = leafMesh({
      length: read('length') * (1 - inward * 0.35), width: read('width') * (1 - inward * 0.3), arch: read('curl'),
      fold: read('fold'), shade, segments: 4, shape: props.shape ?? 'spoon', color: props.color ?? '#f4f1ea',
      ...(props.tipColor !== undefined && { tipColor: props.tipColor }),
      ...(props.edgeColor !== undefined && { edgeColor: props.edgeColor }),
    }, node);
    for (let k = 0; k < petals; k++) {
      const a = 2 * math.PI * (k + layer * 0.5) / petals;
      const out: Vec3 = [0, math.cos(a), math.sin(a)];
      addPlaced(mesh, petal, {
        position: [0, out[1] * center * 0.6, out[2] * center * 0.6],
        tangent: [math.cos(open), out[1] * math.sin(open), out[2] * math.sin(open)], up: [1, 0, 0],
      }, 'full', invalid);
    }
  }
  if (center > 0) {
    // The middle: a low dome.
    const tone = scaled(rgb(props.centerColor ?? '#e0b020', 'centerColor', invalid), shade) as Rgb;
    const first = mesh.positions.length / 3, around = 8;
    const add = (p: Vec3, k: number) => {
      mesh.positions.push(...p);
      mesh.colors!.push(tone[0] * k, tone[1] * k, tone[2] * k);
      mesh.uvs!.push(0.5, 0.5);
    };
    add([center * 0.7, 0, 0], 1);
    for (let k = 0; k < around; k++) {
      const a = 2 * math.PI * k / around;
      add([center * 0.35, math.cos(a) * center * 0.8, math.sin(a) * center * 0.8], 0.85);
      add([0, math.cos(a) * center, math.sin(a) * center], 0.6);
    }
    for (let k = 0; k < around; k++) {
      const a = first + 1 + k * 2, b = first + 1 + (k + 1) % around * 2;
      mesh.indices.push(first, a, b, a, a + 1, b + 1, a, b + 1, b);
    }
  }
  return mesh;
}

export const fruitDefaults = { size: 0.08, length: 1, stalk: 0.02, shade: 1, sides: 8 };

/** A fruit hanging from the origin toward -Y: a stalk, then a rounded body. */
export function fruitMesh(props: ContextValues, node: string): PlantMesh {
  const invalid: Invalid = message => fail('invalid-geometry', `${node}: ${message}`);
  const read = (name: keyof typeof fruitDefaults) => {
    const value = props[name] ?? fruitDefaults[name];
    if (typeof value !== 'number' || !Number.isFinite(value)) return invalid(name + ' must be a finite number');
    return value;
  };
  const size = read('size'), long = read('length'), stalk = read('stalk'), shade = read('shade'), sides = read('sides');
  if (!(size > 0) || !(long > 0) || stalk < 0) return invalid('size and length must be positive');
  if (!Number.isInteger(sides) || sides < 4 || sides > 32) return invalid('sides must be a whole number from 4 to 32');
  const body = scaled(rgb(props.color ?? '#d9772b', 'color', invalid), shade) as Rgb;
  const blush = props.tipColor === undefined ? body : scaled(rgb(props.tipColor, 'tipColor', invalid), shade) as Rgb;
  const positions: number[] = [], colors: number[] = [], indices: number[] = [], normals: number[] = [];
  const rings = math.max(4, sides / 2 | 0), radius = size / 2, height = size * long;
  for (let i = 0; i <= rings; i++) {
    const v = i / rings, polar = math.PI * v;
    const tone = mix(body, blush, v ** 1.5);
    for (let j = 0; j < sides; j++) {
      const a = 2 * math.PI * j / sides;
      const n: Vec3 = [math.sin(polar) * math.cos(a), math.cos(polar), math.sin(polar) * math.sin(a)];
      positions.push(n[0] * radius, -stalk - height / 2 + n[1] * height / 2, n[2] * radius);
      normals.push(...normalize([n[0] / radius, n[1] / (height / 2), n[2] / radius]));
      colors.push(...tone);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let j = 0; j < sides; j++) {
      const a = i * sides + j, b = i * sides + (j + 1) % sides, c = a + sides, d = b + sides;
      if (i > 0) indices.push(a, b, d);
      if (i < rings - 1) indices.push(a, d, c);
    }
  }
  return { primitive: 'mesh', positions, indices, colors, normals };
}

// ---- Tubes round curves: a stem with thickness, tapering where the curve says so. ----

type Curve = { vertices: Vec3[]; radii?: number[] };

function curvesOf(value: unknown, invalid: Invalid): Curve[] {
  const list = Array.isArray(value) && value.every(isRecord) ? value : isRecord(value) && Array.isArray(value.geometries)
    ? value.geometries : isRecord(value) ? [value] : undefined;
  if (!list) return invalid('paths must be a curve or a list of curves');
  return list.map((entry, index) => {
    if (!isRecord(entry) || !Array.isArray(entry.vertices)) return invalid(`path ${index} is not a curve`);
    const vertices = entry.vertices as unknown[];
    if (!vertices.every(p => Array.isArray(p) && p.length === 3 && p.every(c => typeof c === 'number' && Number.isFinite(c)))) {
      return invalid(`path ${index} must hold finite XYZ points`);
    }
    const radii = entry.radii;
    if (radii !== undefined && !(Array.isArray(radii) && radii.length === vertices.length
        && radii.every(r => typeof r === 'number' && r > 0 && Number.isFinite(r)))) {
      return invalid(`path ${index}: radii must give one positive radius per point`);
    }
    return { vertices: vertices as Vec3[], ...(radii !== undefined && { radii: radii as number[] }) };
  });
}

export interface TubeOptions {
  /** `image` draws the bark as an image on a plain tube; `mesh` (the default) shapes and colours the tube. */
  readonly detail?: string;
  readonly pattern?: BarkPattern;
  readonly seed?: number;
  /** The radius where a curve has none of its own; curves with radii are multiplied by it. */
  readonly radius: number;
  readonly sides: number;
  /** Colour of the thick wood, and of the thin growth (below `thin` in radius). Both or neither. */
  readonly color?: Rgb;
  readonly thinColor?: Rgb;
  readonly thin?: number;
  /** Bark: how deep the furrows are as a share of the radius, how many run round the stem, and their colour. */
  readonly bark?: number;
  readonly ridges?: number;
  readonly barkColor?: Rgb;
  /** How much wider the first curve is where it starts: a trunk spreading into the ground. */
  readonly flare?: number;
  /**
   * Where the flare stands out as buttresses: the way each faces (an angle about the upright, from +x toward +z)
   * and how far it stands out, from 0 to 1. With none the flare is the same all the way round.
   */
  readonly buttresses?: readonly { readonly angle: number; readonly weight: number }[];
  /**
   * How much wider a stem is where it leaves the one it grew from, as a share of its width: the collar of wood a
   * tree lays down round the foot of every branch. It is gone within a few widths. Left out or 0, none.
   */
  readonly collar?: number;
  /**
   * The width under which wood is young and its bark has not cracked yet. A stem no wider has an eighth of the
   * bark that the thick wood has, one three times as wide has all of it, and between the two it comes on. Left
   * out or 0, bark is the same on every stem.
   */
  readonly young?: number;
  /**
   * For bark drawn as an image: how much bark one image is across, in the units the stems are measured in. A stem
   * that is more than that round carries the image twice round, or three times, so that a ridge of bark is as wide
   * on the trunk as on a bough. Left out or 0, every stem carries the image once round, whatever its width.
   */
  readonly span?: number;
  /** For bark drawn as an image: its pixels across (128). */
  readonly resolution?: number;
  /**
   * How high the wet of the ground stands in the wood: below it a stem is darker, and greener on one side, most at
   * the ground and fading over this height. Left out or 0, none.
   */
  readonly damp?: number;
}

/** A fixed number from -1 to 1 for three whole numbers, so bark is the same every time. */
function scatter(a: number, b: number, c: number): number {
  let h = math.imul(a + 1, 0x9e3779b1) ^ math.imul(b + 1, 0x85ebca6b) ^ math.imul(c + 1, 0xc2b2ae35);
  h ^= h >>> 15;
  h = math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 0x7fffffff - 1;
}

/** The colours a tube node was given, read from its props. */
export function tubeColors(props: Readonly<Record<string, unknown>>, node: string): Pick<TubeOptions, 'color' | 'barkColor'> {
  const invalid: Invalid = message => fail('invalid-geometry', `${node}: ${message}`);
  return {
    ...(props.color !== undefined && { color: rgb(props.color, 'color', invalid) }),
    ...(props.barkColor !== undefined && { barkColor: rgb(props.barkColor, 'barkColor', invalid) }),
  };
}

/** From 0 to 1 as a number goes from 0 to 1, eased at both ends. */
const step01 = (t: number): number => { const s = math.max(0, math.min(1, t)); return s * s * (3 - 2 * s); };

export function tubeMesh(paths: unknown, options: TubeOptions, node: string): PlantMesh {
  const { radius, sides, thinColor, thin = 0, ridges = 0, flare = 0, detail = 'mesh', pattern = 'furrowed', buttresses = [], span = 0, damp = 0, resolution = 128, collar = 0, young = 0 } = options;
  // A buttress is as wide as there is room for between it and the next.
  const narrow = math.max(2, buttresses.length * buttresses.length * 0.55);
  // Drawn as an image, bark costs no triangles: the stem stays a plain tube and the image carries the cracks.
  const drawn = detail === 'image' && (options.bark ?? 0) > 0;
  const bark = drawn ? 0 : options.bark ?? 0;
  const color = options.color ?? (drawn ? [1, 1, 1] as Rgb : undefined);
  const invalid: Invalid = message => fail('invalid-geometry', `${node}: ${message}`);
  if (!(radius > 0) || !Number.isFinite(radius)) return invalid('radius must be positive');
  if (!Number.isInteger(sides) || sides < 3 || sides > 64) return invalid('sides must be a whole number from 3 to 64');
  if (!((options.bark ?? 0) >= 0 && (options.bark ?? 0) <= 1) || !(ridges >= 0) || !(flare >= 0)) return invalid('bark is from 0 to 1; ridges and flare cannot be negative');
  if (detail !== 'mesh' && detail !== 'image') return invalid('detail must be mesh or image');
  if (!(collar >= 0 && collar <= 1)) return invalid('collar is from 0 to 1');
  if (!(young >= 0) || !Number.isFinite(young)) return invalid('young must be 0 or more');
  if (!(span >= 0) || !(damp >= 0) || !Number.isInteger(resolution) || resolution < 16 || resolution > 512) return invalid('span and damp cannot be negative; resolution is a whole number from 16 to 512');
  if (!barkPatterns.includes(pattern)) return invalid('pattern must be one of ' + barkPatterns.join(', '));
  const tall = 2;
  const barkColor = options.barkColor ?? (color && scaled(color, 0.55) as Rgb);
  const positions: number[] = [], normals: number[] = [], indices: number[] = [], colors: number[] = [], uvs: number[] = [];
  // How much of its bark each corner has: all of it, or less on young wood.
  const shares: number[] = [];
  const curves = curvesOf(paths, invalid);
  // Twigs are seen small, so a curve much thinner than the thickest is given half the sides.
  let thickest = 0;
  for (const curve of curves) for (const r of curve.radii ?? [1]) thickest = math.max(thickest, r);
  const full = sides;
  // What is at every point of every curve, and how thick: a stem that leaves another starts at one of its points,
  // and its collar is never wider than the wood it leaves.
  const joints = new Map<string, [number, number, number][]>(), joint = (p: Vec3): string => p.map(part => math.round(part * 1e4)).join(' ');
  if (collar) curves.forEach((curve, which) => curve.vertices.forEach((p, i) => {
    const key = joint(p);
    if (!joints.has(key)) joints.set(key, []);
    joints.get(key)!.push([which, (curve.radii?.[i] ?? 1) * radius, i]);
  }));
  // How thick every stem is at each of its points, and the stem each grew from: one that passes through its first
  // point, or ends there. Where a stem forks, the wood of what it forks into is less than its own (it is shared
  // out), and a limb that began at its own width would stand on the end of the stem like a thinner pipe pushed
  // into a thicker. So the thickest of the limbs a stem forks into, the one that carries it on, begins as wide as
  // the stem and draws in to its own width over a few widths of the stem: wood does not step, it tapers. (Less so
  // the more it turns aside; and only the one, or a fork would be a knot of stubs each as thick as the stem.)
  const widths = curves.map(curve => curve.vertices.map((_, i) => (curve.radii?.[i] ?? 1) * radius));
  const grown = curves.map((curve, which): [number, number, boolean] => {
    let from = -1, wide = 0, ended = false;
    if (collar) for (const [other, r, at] of joints.get(joint(curve.vertices[0])) ?? []) if (other !== which && at > 0 && r > wide) { from = other; wide = r; ended = at === curves[other].vertices.length - 1; }
    return [from, wide, ended];
  });
  const leads = curves.map((curve, which) => {
    // (Only where the stem ends: a stem that goes on past where a limb leaves it carries itself on.)
    const [from, , ended] = grown[which], own = (curve.radii?.[0] ?? 1) * radius;
    return from >= 0 && ended && curve.vertices.length > 1 && !(joints.get(joint(curve.vertices[0])) ?? []).some(([other, r, at]) => other !== which && at === 0 && grown[other][0] === from && (r > own || (r === own && other < which)));
  });
  if (collar) curves.forEach((curve, which) => {
    const [from, wide] = grown[which], own = widths[which][0], stem = from >= 0 ? curves[from].vertices : [];
    // (`leads` is only ever so where the stem ends at this limb's first point.)
    if (!leads[which] || own >= wide || stem.length < 2) return;
    // How nearly it goes the way the stem was going where it left it.
    const at = stem.findIndex(p => joint(p) === joint(curve.vertices[0])), was = normalize(sub(stem[at], stem[at - 1])), goes = normalize(sub(curve.vertices[1], curve.vertices[0]));
    const straight = math.max(0, dot(was, goes)) ** 2;
    let along = 0;
    widths[which] = widths[which].map((r, i) => {
      if (i) along += math.hypot(...sub(curve.vertices[i], curve.vertices[i - 1]));
      return r + (wide - own) * straight * math.exp(-along / (wide * 1.6));
    });
  });
  /**
   * How far a place is from the wood of some stems (less than nothing inside it), and which way is out of it: the
   * stem as a row of round-ended lengths, each as thick at either end as the stem is there.
   */
  const woodOf = (stems: readonly number[], about: Vec3, within: number) => {
    const lengths: [Vec3, Vec3, number, number][] = [];
    for (const stem of stems) for (let i = 0; i + 1 < curves[stem].vertices.length; i++) {
      const a = curves[stem].vertices[i], b = curves[stem].vertices[i + 1], ra = widths[stem][i], rb = widths[stem][i + 1];
      if (math.min(math.hypot(...sub(a, about)), math.hypot(...sub(b, about))) < within + math.max(ra, rb) * 2.5) lengths.push([a, b, ra, rb]);
    }
    return (x: Vec3): [number, Vec3] => {
      let least = Infinity, way: Vec3 = [0, 1, 0];
      for (const [a, b, ra, rb] of lengths) {
        const ab = sub(b, a), size = dot(ab, ab), s = size > 1e-18 ? math.max(0, math.min(1, dot(sub(x, a), ab) / size)) : 0;
        const from = sub(x, [a[0] + ab[0] * s, a[1] + ab[1] * s, a[2] + ab[2] * s]), far = math.hypot(...from), d = far - (ra + (rb - ra) * s);
        if (d < least) { least = d; way = far > 1e-9 ? scaled(from, 1 / far) : way; }
      }
      return [least, way];
    };
  };
  curves.forEach((curve, which) => {
    let widest = 0;
    for (const r of curve.radii ?? [1]) widest = math.max(widest, r);
    const sides = widest < thickest * 0.2 ? math.max(3, math.ceil(full / 2)) : full;
    const stride = sides + 1;
    // How many times round this stem the image of its bark goes.
    const round = drawn && span > 0 ? math.max(1, math.round(2 * math.PI * widest * radius / span)) : 1;
    // Points that sit on top of the one before add nothing and have no direction.
    const centers: Vec3[] = [], sizes: number[] = [];
    curve.vertices.forEach((p, i) => {
      const last = centers[centers.length - 1];
      if (last && math.hypot(p[0] - last[0], p[1] - last[1], p[2] - last[2]) <= 1e-9) return;
      centers.push(p);
      sizes.push(widths[which][i]);
    });
    if (centers.length < 2) return;
    // Its collar: as asked, and no wider than nine tenths of the stem it leaves. A limb as thick as its trunk has none.
    let left = 0;
    for (const [other, r] of joints.get(joint(curve.vertices[0])) ?? []) if (other !== which) left = math.max(left, r);
    const collared = which > 0 && collar ? (left > 0 ? math.max(0, math.min(collar, 0.9 * left / sizes[0] - 1)) : collar) : 0;
    // A limb of any size does not stand in the stem it leaves as a peg in a hole. It grows out of it: the wood of
    // the two runs together round its foot, more the nearer, and their surfaces meet in a curve and not at an
    // edge. So where a limb is near the stem it grew from (one that passes through the limb's first point, or ends
    // there), its surface is not its own round one but where the two together have their surface: each place on
    // it moved out along its own spoke to where the lesser of the two distances, the one to its own wood and the
    // one to the stem's, eased into each other over `blend`, comes to nothing. The limb is then lit there by the
    // way that eased distance grows, which turns from the limb's own way to the stem's: so light runs across the
    // join with no break. A spoke that only goes deeper into the stem ends inside it. The reach of it, `blend`, is
    // the collar of the limb's width. (Twigs are left with a plain collar: theirs is too small to see.)
    // (And it runs into the thicker limbs that leave the stem at the same place as it runs into the stem: between
    // two limbs of a fork there is a valley with a floor, not a slit.)
    const [grewFrom, grewAt] = grown[which], own = (curve.radii?.[0] ?? 1) * radius;
    const beside = (joints.get(joint(curve.vertices[0])) ?? []).filter(([other, , at]) => other !== which && at === 0 && grown[other][0] === grewFrom && leads[other]).map(([other]) => other);
    // (The limb that carries the stem on is the stem, drawn in: it has no join to make with it.)
    const blend = collar && grewFrom >= 0 && !leads[which] && own >= thickest * radius * 0.1 ? collar * math.min(own, grewAt) : 0;
    const wood = blend ? woodOf([grewFrom, ...beside], centers[0], sizes[0] * 4 + blend) : undefined;
    if (wood) {
      // A limb begins inside the stem, back down the stem's own middle from where it leaves it: begun at that
      // place itself, the open end of it, which is square to the way the limb goes and not to the stem, would
      // stand out of the stem's side on a limb that leaves at a small angle.
      const stem = curves[grewFrom].vertices, at = stem.findIndex(p => joint(p) === joint(curve.vertices[0]));
      // (As that middle line goes, round its turns: straight back from where the limb leaves would come out of
      // the far side of a stem that had just turned.)
      const start = sizes[0];
      for (let back = at - 1, left = grewAt * 1.2; back >= 0 && left > 1e-9; back--) {
        const from = centers[0], to = stem[back], length = math.hypot(...sub(to, from));
        if (length < 1e-9) continue;
        const share = math.min(1, left / length);
        centers.unshift([from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share, from[2] + (to[2] - from[2]) * share]);
        sizes.unshift(start);
        left -= length;
      }
      // The join needs rings close enough together to hold its curve: about the stem's surface, one to every
      // half of the blend's reach.
      for (let k = centers.length - 2; k >= 0; k--) {
        // (A stretch that begins inside the stem and ends outside it crosses its surface, however far off both ends are.)
        const a = centers[k], b = centers[k + 1], da = wood(a)[0], db = wood(b)[0], near = math.min(math.abs(da) - sizes[k], math.abs(db) - sizes[k + 1]);
        if (near > blend * 1.5 && da * db > 0) continue;
        const pieces = math.min(12, math.ceil(math.hypot(...sub(b, a)) / math.max(blend * 0.5, sizes[k] * 0.25)));
        for (let i = pieces - 1; i >= 1; i--) {
          const s = i / pieces;
          centers.splice(k + 1, 0, [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s]);
          sizes.splice(k + 1, 0, sizes[k] + (sizes[k + 1 + (pieces - 1 - i)] - sizes[k]) * s);
        }
      }
    }
    // How far under the stem's surface the limb's skin is drawn where it is the stem's own: the stem as drawn is
    // not the round thing the join is worked out against (it has flat sides, and bark cut into it), so skin laid
    // exactly on it would show through it in patches, with a rim, and its bark running the limb's way.
    const under = blend ? grewAt * (0.05 + bark * 0.5) : 0;
    /**
     * Where along a spoke the surface is, as a width; which way it faces there; how near the join's crease (0 to
     * 1); and how far to draw it under the stem's surface, with the way that is (the stem's outward way there).
     */
    const joined = (center: Vec3, out: Vec3, own: number): [number, Vec3, number, number, Vec3] | undefined => {
      if (!wood) return undefined;
      const eased = (t: number): [number, number, Vec3, number, number, number] => {
        const [a, way] = wood([center[0] + out[0] * t, center[1] + out[1] * t, center[2] + out[2] * t]), b = t - own, h = math.max(blend - math.abs(a - b), 0) / blend;
        return [math.min(a, b) - h * h * blend / 4, a < b ? 1 - h / 2 : h / 2, way, b, a, h];
      };
      // From the outside in: the last place the two together still have wood.
      // (As far out as twice the join's reach: a spoke that runs nearly along the stem's side is in the join a long way.)
      let high = own + blend * 2, low = -1;
      const last = eased(high);
      // Still in the wood there: this spoke is not followed to its end, and where it is left it may stand a little
      // way out of the stem (the join is as much as a quarter of its reach proud of both). It is put under.
      if (last[0] <= 0) return [high, normalize(last[2]), 0, under + math.max(0, last[4]), normalize(last[2])];
      for (let step = 1; step <= 12 && low < 0; step++) { const t = own + blend * 2 * (1 - step / 12); if (eased(t)[0] <= 0) low = t; else high = t; }
      if (low < 0) return undefined;
      for (let step = 0; step < 10; step++) { const mid = (low + high) / 2; if (eased(mid)[0] <= 0) low = mid; else high = mid; }
      // (The crease is where the two woods are equally near: there the join is deepest, and there is 1.)
      const [, share, way, beyond, , crease] = eased(high), face = normalize([way[0] * share + out[0] * (1 - share), way[1] * share + out[1] * (1 - share), way[2] * share + out[2] * (1 - share)]);
      // (The stem's share of the surface there is from a half, in the crease, to all of it, where the join has run
      // out into the stem: over the last quarter of that the skin goes under.)
      return beyond < blend * 0.02 ? undefined : [high, face, crease, under * step01((share - 0.75) / 0.25), way];
    };
    if (bark) {
      // Bark needs rings close enough together to show: long stretches of thick wood are cut into shorter ones.
      for (let k = centers.length - 2; k >= 0; k--) {
        const a = centers[k], b = centers[k + 1], thickest = math.max(sizes[k], sizes[k + 1]);
        if (thickest < thin) continue;
        const pieces = math.min(16, math.floor(math.hypot(...sub(b, a)) / (thickest * 2.5)));
        for (let i = pieces - 1; i >= 1; i--) {
          const s = i / pieces;
          centers.splice(k + 1, 0, [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s, a[2] + (b[2] - a[2]) * s]);
          sizes.splice(k + 1, 0, sizes[k] + (sizes[k + 1 + (pieces - 1 - i)] - sizes[k]) * s);
        }
      }
    }
    // (The end of the stem before, flat or rounded over, is as its last ring was.)
    filled(shares, positions.length / 3);
    const first = positions.length / 3;
    // A trunk with buttresses: its shape without its bark, to light it by.
    const shaped = which === 0 && flare > 0 && buttresses.length > 0, shape: number[] = [];
    let u: Vec3 | undefined, travelled = 0, wound = 0;
    centers.forEach((center, k) => {
      if (k) {
        const length = math.hypot(...sub(center, centers[k - 1]));
        travelled += length;
        // For an image: how far along counts in turns round the stem, so the bark keeps its shape as the stem narrows.
        wound += length / (math.PI * (sizes[k] + sizes[k - 1]) * tall);
      }
      const tangent = normalize(sub(centers[math.min(k + 1, centers.length - 1)], centers[math.max(k - 1, 0)]));
      // Carry the ring's start direction along the curve, so the tube does not twist.
      const hint: Vec3 = u ?? (math.abs(tangent[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]);
      const flat = sub(hint, scaled(tangent, dot(hint, tangent)));
      u = normalize(math.hypot(...flat) > 1e-9 ? flat : cross(tangent, math.abs(tangent[0]) < 0.9 ? [1, 0, 0] : [0, 0, 1]));
      const v = cross(tangent, u);
      const thick = sizes[k] >= thin;
      const tone = color && (thick || !thinColor ? color : thinColor);
      const aged = young > 0 ? 0.125 + 0.875 * step01((sizes[k] - young) / (2 * young)) : 1;
      // The first stem spreads where it meets the ground; every other is wider where it leaves its parent.
      const swell = which === 0 && flare ? flare * math.exp(-travelled / (sizes[0] * 3)) : which > 0 && collared && !wood && !leads[which] ? collared * math.exp(-travelled / (sizes[0] * 2.5)) : 0;
      // Whether any of this ring is near enough the stem the limb grew from to run into it.
      const off = wood ? wood(center)[0] : Infinity, joins = off < sizes[k] + blend * 2 && off > -(sizes[k] + blend);
      for (let j = 0; j <= sides; j++) {
        const a = 2 * math.PI * j / sides, c = math.cos(a), s = math.sin(a);
        const out: Vec3 = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s];
        // Bark on the thick wood: furrows that run up the stem, wandering a little, and roughness between them.
        let furrow = 0, rough = 0;
        if (bark && thick) {
          rough = scatter(j % sides, k, which);
          furrow = ridges ? 0.5 + 0.5 * math.cos(ridges * a + travelled / sizes[k] * 0.35 + scatter(k >> 1, which, 7) * 0.9) : 0.5 + 0.5 * rough;
        }
        // Where the trunk meets the ground it spreads: evenly, or as buttresses, each running down into a root.
        let wider = swell;
        if (swell && which === 0 && buttresses.length) {
          const about = math.atan2(out[2], out[0]);
          let most = 0;
          for (const one of buttresses) most = math.max(most, one.weight * math.max(0, math.cos(about - one.angle)) ** narrow);
          wider = swell * (0.3 + 1.7 * most);
        }
        const met = joins ? joined(center, out, sizes[k]) : undefined;
        if (met) wider = met[0] / sizes[k] - 1;
        const r = sizes[k] * (1 + wider) * (1 + aged * (bark * (0.5 - furrow) + bark * 0.3 * rough));
        shares.push(aged);
        if (shaped) shape.push(center[0] + out[0] * sizes[k] * (1 + wider), center[1] + out[1] * sizes[k] * (1 + wider), center[2] + out[2] * sizes[k] * (1 + wider));
        const sunk = met ? met[3] : 0, down = met ? met[4] : out;
        positions.push(center[0] + out[0] * r - down[0] * sunk, center[1] + out[1] * r - down[1] * sunk, center[2] + out[2] * r - down[2] * sunk);
        const face = met ? met[1] : out;
        normals.push(face[0], face[1], face[2]);
        uvs.push(j / sides * round, drawn ? wound * round : travelled);
        if (tone) {
          let shade = bark && thick && barkColor ? mix(tone, barkColor, aged * math.max(0, math.min(1, furrow * 0.85 + rough * 0.15))) : tone;
          // In the crease of the join the bark is pressed into a ridge, and darker.
          if (met) shade = scaled(shade, 1 - 0.3 * met[2] ** 1.5) as Rgb;
          if (damp > 0 && thick) {
            // Near the ground wood is darker with the wet, and on the side the wet lingers something green grows on it.
            const wet = math.exp(-math.max(0, center[1] + out[1] * r) / damp), green = wet * math.max(0, math.cos(math.atan2(out[2], out[0]) - 2.2)) ** 2;
            shade = mix(scaled(shade, 1 - 0.34 * wet) as Rgb, [shade[0] * 0.62, shade[1] * 0.78, shade[2] * 0.42], 0.6 * green);
          }
          colors.push(shade[0], shade[1], shade[2]);
        }
      }
    });
    for (let k = 0; k < centers.length - 1; k++) {
      for (let j = 0; j < sides; j++) {
        const a = first + k * stride + j, b = a + 1, c = a + stride, d = b + stride;
        indices.push(a, b, d, a, d, c);
      }
    }
    // Close the far end; the near end sits in the soil or inside the stem it branches from.
    const end = first + (centers.length - 1) * stride;
    // A stem that others grow on from where it ends does not end in a flat cut with thinner wood standing on it:
    // its end is rounded over, as far out as it is thick, and the limbs that leave it run into that.
    const last = centers.length - 1, onward = (joints.get(joint(curve.vertices[curve.vertices.length - 1])) ?? []).some(([other, , at]) => other !== which && at === 0);
    if (onward && last > 0) {
      const along = normalize(sub(centers[last], centers[last - 1])), turns = [math.PI / 6, math.PI / 3, math.PI * 0.45];
      turns.forEach((turn, n) => {
        for (let j = 0; j <= sides; j++) {
          const from = (end + j) * 3, spoke: Vec3 = [positions[from] - centers[last][0], positions[from + 1] - centers[last][1], positions[from + 2] - centers[last][2]];
          const reach = math.hypot(...spoke), out = scaled(spoke, 1 / math.max(reach, 1e-9));
          positions.push(centers[last][0] + spoke[0] * math.cos(turn) + along[0] * reach * math.sin(turn), centers[last][1] + spoke[1] * math.cos(turn) + along[1] * reach * math.sin(turn), centers[last][2] + spoke[2] * math.cos(turn) + along[2] * reach * math.sin(turn));
          // (A ring that is part of a join is not all in one plane across the stem, so its spokes are not square to it.)
          const faced = normalize([out[0] * math.cos(turn) + along[0] * math.sin(turn), out[1] * math.cos(turn) + along[1] * math.sin(turn), out[2] * math.cos(turn) + along[2] * math.sin(turn)]);
          normals.push(faced[0], faced[1], faced[2]);
          uvs.push(uvs[(end + j) * 2], uvs[(end + j) * 2 + 1] + (uvs[(end + j) * 2 + 1] - uvs[(end - stride + j) * 2 + 1]) * (n + 1) * 0.5);
          if (color) colors.push(colors[from], colors[from + 1], colors[from + 2]);
        }
        const ring = end + (n + 1) * stride;
        for (let j = 0; j < sides; j++) indices.push(ring - stride + j, ring - stride + j + 1, ring + j + 1, ring - stride + j, ring + j + 1, ring + j);
      });
      const top = end + turns.length * stride;
      for (let j = 1; j < sides - 1; j++) indices.push(top, top + j, top + j + 1);
    } else
      for (let j = 1; j < sides - 1; j++) indices.push(end, end + j, end + j + 1);
    if (shaped) {
      // A trunk with buttresses is not round, so it is lit by its own shape and not as a round thing: each place
      // by the faces of that shape that meet there, the larger counting for more. (Its bark is left out of this:
      // furrows are finer than the tube's sides, and lit by them would be lit by chance.)
      const last = first + centers.length * stride;
      for (let i = first * 3; i < last * 3; i++) normals[i] = 0;
      for (let k = 0; k < centers.length - 1; k++) for (let j = 0; j < sides; j++) {
        const a = first + k * stride + j, corners = [[a, a + 1, a + 1 + stride], [a, a + 1 + stride, a + stride]];
        for (const [p, q, r] of corners) {
          const e1 = [0, 1, 2].map(c => shape[(q - first) * 3 + c] - shape[(p - first) * 3 + c]), e2 = [0, 1, 2].map(c => shape[(r - first) * 3 + c] - shape[(p - first) * 3 + c]);
          const face = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
          for (const corner of [p, q, r]) for (let c = 0; c < 3; c++) normals[corner * 3 + c] += face[c];
        }
      }
      for (let k = 0; k < centers.length; k++) {
        // The ring's first place and its last are one place.
        const a = (first + k * stride) * 3, b = (first + k * stride + sides) * 3;
        for (let c = 0; c < 3; c++) normals[a + c] = normals[b + c] = normals[a + c] + normals[b + c];
        for (let j = 0; j <= sides; j++) {
          const at = (first + k * stride + j) * 3, size = math.hypot(normals[at], normals[at + 1], normals[at + 2]);
          // Faces wind so that they face inward here or outward: outward is away from the ring's middle.
          const outward = (positions[at] - centers[k][0]) * normals[at] + (positions[at + 1] - centers[k][1]) * normals[at + 1] + (positions[at + 2] - centers[k][2]) * normals[at + 2] < 0 ? -1 : 1;
          for (let c = 0; c < 3; c++) normals[at + c] = size > 1e-12 ? normals[at + c] / size * outward : 0;
        }
      }
    }
  });
  if (!drawn) return { primitive: 'mesh', positions, indices, normals, uvs, ...(color && { colors }) };
  // The cracks are the bark colour over the stem's own, as a share of it.
  const base = options.color ?? [1, 1, 1], dark = options.barkColor ?? scaled(base, 0.55) as Rgb;
  const { image, normalImage } = barkSurface({
    pattern, ridges: ridges || 7, depth: options.bark!, seed: options.seed ?? 0, resolution,
    furrow: [0, 1, 2].map(c => math.min(1, dark[c] / math.max(base[c], 1e-6))) as [number, number, number],
  });
  return { primitive: 'mesh', positions, indices, normals, uvs, colors, image, normalImage, ...(young > 0 && { imageShares: filled(shares, positions.length / 3) }) };
}

/** A list of numbers, one to a corner, where some corners were made without one: each takes the one before it. */
function filled(numbers: number[], count: number): number[] {
  while (numbers.length < count) numbers.push(numbers[numbers.length - 1] ?? 1);
  return numbers;
}

// ---- Stamping: one node type made afresh at every point, each point free to set some of its parameters. ----

function pointsOf(value: unknown, invalid: Invalid): unknown[] {
  const samples = isRecord(value) ? value.points ?? value.samples : value;
  if (!Array.isArray(samples)) return invalid('points must be an array or a wrapper with a points or samples array');
  return samples;
}

/** Adds a mesh to another, moved to a point's frame. Normals are dropped: the copies are shaded by face. */
/** A point's frame as a matrix: where a copy stood there is, and how it is turned and scaled. */
function frameOf(point: unknown, orient: Orient, invalid: Invalid): ReturnType<typeof matrix> {
  const { translate, scale, rotate } = placement(point, orient, invalid);
  // A placement's angles are the renderer's: X, then Y, then Z, each about the turned axes.
  const [sx, sy, sz] = (rotate ?? [0, 0, 0]).map(a => math.sin(a * math.PI / 180));
  const [cx, cy, cz] = (rotate ?? [0, 0, 0]).map(a => math.cos(a * math.PI / 180));
  return matrix(translate, [
    [cy * cz, cx * sz + sx * sy * cz, sx * sz - cx * sy * cz],
    [-cy * sz, cx * cz - sx * sy * sz, sx * cz + cx * sy * sz],
    [sy, -sx * cy, cx * cy],
  ], scale);
}

function addPlaced(into: PlantMesh, mesh: PlantMesh, point: unknown, orient: Orient, invalid: Invalid, tint?: Vec3): void {
  const frame = frameOf(point, orient, invalid);
  const first = into.positions.length / 3;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const p = transformed(frame, [mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]]);
    into.positions.push(p[0], p[1], p[2]);
  }
  for (const index of mesh.indices) into.indices.push(first + index);
  if (mesh.colors) {
    const colors = into.colors ??= [];
    if (tint) for (let i = 0; i < mesh.colors.length; i++) colors.push(mesh.colors[i] * tint[i % 3]);
    else for (const c of mesh.colors) colors.push(c);
  }
  if (mesh.image) into.image = mesh.image;
  // Texture coordinates are kept only while every mesh added has them.
  if (mesh.uvs && (into.uvs?.length ?? 0) === first * 2) {
    const uvs = into.uvs ??= [];
    for (const c of mesh.uvs) uvs.push(c);
  } else delete into.uvs;
}

function isMesh(value: unknown): value is PlantMesh {
  return isRecord(value) && value.primitive === 'mesh' && Array.isArray(value.positions) && Array.isArray(value.indices);
}

type Binding = { from: string; scale: number; offset: number };

function bindings(raw: unknown, invalid: Invalid): [string, Binding][] {
  if (raw === undefined) return [];
  if (!isRecord(raw)) return invalid('bind must be an object of parameter: point field');
  return Object.entries(raw).map(([name, value]) => {
    if (typeof value === 'string') return [name, { from: value, scale: 1, offset: 0 }];
    if (isRecord(value) && typeof value.from === 'string') {
      const scale = value.scale ?? 1, offset = value.offset ?? 0;
      if (typeof scale !== 'number' || typeof offset !== 'number') return invalid(`bind ${name}: scale and offset must be numbers`);
      return [name, { from: value.from, scale, offset }];
    }
    return invalid(`bind ${name} must name a point field, or be { from, scale?, offset? }`);
  });
}

/** A point's own field, then its `attributes`, as a number or a word; undefined if it has neither. */
function fieldOf(point: unknown, name: string): number | string | undefined {
  if (!isRecord(point)) return;
  const direct = point[name], attributes = point.attributes;
  if (typeof direct === 'number' || typeof direct === 'string') return direct;
  const held = isRecord(attributes) ? attributes[name] : undefined;
  return typeof held === 'number' || typeof held === 'string' ? held : undefined;
}

/** What a stamp is asked for besides the node's `geometry`, and what it may not stamp. */
export interface StampOptions {
  /** The outputs of the stamped node to place, each as `evaluateStamps` gives it back. `geometry` alone, left out. */
  readonly outputs?: readonly string[];
  /** Node types it refuses: a stamp may not stamp itself. */
  readonly refused?: readonly string[];

}

/** A stamp's `geometry`: a node of `type` made at every point, with settings bound to the point's own data. */
export function evaluateStamp(context: ExtensionNodeEvalContext, lookup: (type: string) => ExtensionNodeType | undefined): ContextValue {
  return evaluateStamps(context, lookup, { refused: ['c3d::plantStamp', 'c3d::plant'] }).geometry;
}

/**
 * A node of `type` made at every point and moved there, once for each output asked for. A point that has no value
 * for an output (a node with no glass) is left out of that output.
 */
export function evaluateStamps(
  context: ExtensionNodeEvalContext, lookup: (type: string) => ExtensionNodeType | undefined, options: StampOptions = {},
): Record<string, ContextValue> {
  const { path, props, inputs } = context, wanted = options.outputs ?? ['geometry'];
  const invalid = (message: string): never => fail('invalid-stamp', path + ': ' + message);
  const { orient, type } = props;
  if (!isOrient(orient)) return invalid('orient must be full, horizontal or none');
  if (typeof type !== 'string') return invalid('type must name a geometry node type, such as leaf');
  const template = lookup(type);
  if (!template || (options.refused ?? []).includes(template.type)) return invalid(`cannot stamp ${type}`);
  if (props.props !== undefined && !isRecord(props.props)) return invalid('props must be an object');
  const base: Record<string, ContextValue> = {};
  for (const prop of template.props ?? []) if (prop.default !== undefined) base[prop.name] = prop.default;
  Object.assign(base, props.props);
  const bound = bindings(props.bind, invalid);
  const samples = pointsOf(inputs.points ?? props.points, invalid);
  // Points that set the same values share one copy of the template.
  const made = new Map<string, ContextValues>();
  const gathered = wanted.map(() => ({ meshes: new Gathered(), placed: [] as ContextValue[], allMeshes: true }));
  samples.forEach((point, index) => {
    const own: Record<string, ContextValue> = { ...base };
    for (const [name, { from, scale, offset }] of bound) {
      const value = fieldOf(point, from);
      // A word is given as it is; a number may be scaled and moved.
      if (value !== undefined) own[name] = typeof value === 'number' ? value * scale + offset : value;
    }
    const key = JSON.stringify(bound.map(([name]) => own[name]));
    let outputs = made.get(key);
    if (outputs === undefined) {
      const given: ContextValues = (template.evaluate({ ...context, path: `${path}/${index}`, props: own, inputs: {} }) as ContextValues | undefined) ?? {};
      outputs = given;
      if (!isRecord(given[wanted[0]])) return invalid(`${type} gave no ${wanted[0]} at point ${index}`);
      made.set(key, outputs);
    }
    const wrong = (message: string) => invalid(`point ${index}: ${message}`);
    wanted.forEach((name, which) => {
      const geometry = outputs![name], into = gathered[which];
      if (!isRecord(geometry)) return;
      if (into.allMeshes && isMesh(geometry)) addPlaced(into.meshes.into(geometry), geometry, point, orient, wrong);
      else into.allMeshes = false;
      into.placed.push({ kind: 'transform', geometry, ...placement(point, orient, wrong) });
    });
  });
  // Meshes are joined into one, so a thousand leaves are one object to draw. Anything else is placed as copy does.
  return Object.fromEntries(wanted.map((name, which): [string, ContextValue] => {
    const { meshes, placed, allMeshes } = gathered[which];
    if (!allMeshes) return [name, { kind: 'merge', geometries: placed }];
    const joined = meshes.meshes;
    for (const mesh of joined) if (mesh.colors && mesh.colors.length !== mesh.positions.length) delete mesh.colors;
    return [name, (joined.length === 1 ? joined[0] : { kind: 'merge', geometries: joined }) as unknown as ContextValue];
  }));
}

// ---- A plant: a definition (skeleton, stems, leaves) and a few numbers. ----

type Line = { primitive: 'curve'; vertices: Vec3[]; radii?: number[] };
type Mark = { position: Vec3; tangent: Vec3; up: Vec3; symbol: string; value?: number; radius: number };

/**
 * What a plant does to the ground about it, for a ground to answer (`GroundMark` in the core). A tree shades the
 * ground under its crown, drops its leaves there, and leaves the earth bare among its roots. Read off where its
 * leaves are: the crown reaches as far as nearly all of them do. Anything lower than a tree leaves no mark.
 */
function groundMarksOf(leaves: readonly { position: Vec3 }[]): unknown[] {
  if (leaves.length < 8) return [];
  let x = 0, z = 0, top = 0;
  for (const { position } of leaves) { x += position[0] / leaves.length; z += position[2] / leaves.length; top = math.max(top, position[1]); }
  const reach = leaves.map(({ position }) => math.hypot(position[0] - x, position[2] - z)).sort((a, b) => a - b);
  const crown = reach[math.floor(reach.length * 0.9)];
  if (!(top > 2.5) || !(crown > 0.8)) return [];
  const round = (value: number): number => +value.toFixed(3);
  return [
    { field: 'shade', at: [round(x), round(z)], radius: round(crown * 1.1), strength: 0.85, soft: 0.45 },
    // (Leaves fall a little wider than the crown: the wind has them on the way down.)
    { field: 'litter', at: [round(x), round(z)], radius: round(crown * 1.3), strength: 0.9, soft: 0.7 },
    { field: 'roots', at: [0, 0], radius: round(0.45 + top * 0.07), strength: 1, soft: 0.7 },
  ];
}

const place = (p: Vec3) => p.map(c => math.round(c * 1e6)).join(',');

/** Which line each line grows from: the earlier one that ends where it starts. -1 for a line from the ground. */
function parents(lines: readonly Line[]): number[] {
  const ends = new Map<string, number>();
  return lines.map((line, index) => {
    const parent = ends.get(place(line.vertices[0])) ?? -1;
    ends.set(place(line.vertices[line.vertices.length - 1]), index);
    return parent;
  });
}

const lengthOf = (line: Line) => line.vertices.reduce((sum, p, k) => k ? sum + math.hypot(...sub(p, line.vertices[k - 1])) : 0, 0);

/**
 * Stem widths by Leonardo's rule: where a stem forks, r^n of the stem is the sum of r^n of what it forks into.
 * With only `base` or only `tip`, every end shoot is alike and the whole is scaled to fit the one given. With both,
 * a stem also thickens steadily toward the ground, as if each stretch carried its share of leaves (the pipe model):
 * r^n = (end shoots above) * tip^n + (length of plant above) * k, with k chosen so the thickest stem comes to `base`.
 */
function widths(lines: readonly Line[], exponent: number, base: number | undefined, tip: number | undefined): Line[] {
  const parent = parents(lines);
  const ends = lines.map(() => 0), above = lines.map(lengthOf), forks = lines.map(() => false);
  let root = -1;
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!forks[i]) ends[i] = 1;
    if (parent[i] >= 0) {
      forks[parent[i]] = true;
      ends[parent[i]] += ends[i];
      above[parent[i]] += above[i];
    } else if (root < 0 || ends[i] > ends[root] || (ends[i] === ends[root] && above[i] > above[root])) root = i;
  }
  if (root < 0) return [...lines];
  const unit = tip === undefined ? base! ** exponent / ends[root] : tip ** exponent;
  const growth = base !== undefined && tip !== undefined ? math.max(0, (base ** exponent - ends[root] * unit) / (above[root] || 1)) : 0;
  // When there are too many end shoots for `base` to hold them, the whole is scaled down to it.
  const fit = base === undefined ? 1 : base / (ends[root] * unit + growth * above[root]) ** (1 / exponent);
  return lines.map((line, i) => {
    let along = 0;
    return { ...line, radii: line.vertices.map((p, k) => {
      if (k) along += math.hypot(...sub(p, line.vertices[k - 1]));
      return fit * (ends[i] * unit + growth * (above[i] - along)) ** (1 / exponent);
    }) };
  });
}

/**
 * Sag under the plant's own weight, by the law for a beam held at one end: a stem bends in proportion to the length
 * of plant it carries and to 1 / r^k, so a twig hangs and a bough hardly moves. `amount` is in degrees.
 */
function sag(lines: readonly Line[], marks: readonly Mark[], amount: number, stiffness: number): { lines: Line[]; marks: Mark[] } {
  const parent = parents(lines);
  const carried = lines.map(lengthOf);
  const beyond = lines.map(() => 0);
  let whole = 0, stoutest = 0, low = Infinity, high = -Infinity;
  for (const line of lines) for (const p of line.vertices) { low = math.min(low, p[1]); high = math.max(high, p[1]); }
  for (let i = lines.length - 1; i >= 0; i--) {
    carried[i] += beyond[i];
    if (parent[i] >= 0) beyond[parent[i]] += carried[i];
    else {
      whole = math.max(whole, carried[i]);
      stoutest = math.max(stoutest, lines[i].radii?.[0] ?? 1);
    }
  }
  const tall = high - low || whole || 1;
  // Which line and vertex each mark stands on.
  const stands = new Map<string, [number, number]>();
  lines.forEach((line, i) => line.vertices.forEach((p, k) => { if (k || parent[i] < 0) stands.set(place(p), [i, k]); }));
  type Turn = [Vec3, Vec3, Vec3];
  const identity: Turn = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const apply = (m: Turn, v: Vec3): Vec3 => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];
  const about = (axis: Vec3, angle: number, m: Turn): Turn => {
    const c = math.cos(angle), s = math.sin(angle);
    const turn = (v: Vec3): Vec3 => {
      const side = cross(axis, v), along = dot(axis, v) * (1 - c);
      return [v[0] * c + side[0] * s + axis[0] * along, v[1] * c + side[1] * s + axis[1] * along, v[2] * c + side[2] * s + axis[2] * along];
    };
    // The columns of the new turn are the old columns turned.
    const cols = [0, 1, 2].map(j => turn([m[0][j], m[1][j], m[2][j]]));
    return [[cols[0][0], cols[1][0], cols[2][0]], [cols[0][1], cols[1][1], cols[2][1]], [cols[0][2], cols[1][2], cols[2][2]]];
  };
  const bent: Line[] = [], turns: Turn[][] = [];
  lines.forEach((line, i) => {
    const from = parent[i];
    let turn = from < 0 ? identity : turns[from][turns[from].length - 1];
    const vertices: Vec3[] = [from < 0 ? line.vertices[0] : bent[from].vertices[bent[from].vertices.length - 1]];
    const here: Turn[] = [turn];
    let left = carried[i];
    for (let k = 1; k < line.vertices.length; k++) {
      const step = sub(line.vertices[k], line.vertices[k - 1]);
      const way = normalize(apply(turn, step));
      const axis = cross(way, [0, -1, 0]), across = math.hypot(...axis);
      const radius = line.radii?.[k - 1] ?? 1;
      if (across > 1e-9) {
        // Bending is spread along the stem, so cutting a stem into more pieces does not bend it more.
        const share = math.hypot(...step) / tall;
        const angle = math.min(14, amount * share * across * (left / whole) * (stoutest / radius) ** stiffness) * (math.PI / 180);
        // Never past hanging straight down.
        turn = about(scaled(axis, 1 / across), math.min(angle, math.atan2(across, -way[1]) * 0.6), turn);
      }
      vertices.push(add3(vertices[k - 1], apply(turn, step)));
      here.push(turn);
      left -= math.hypot(...step);
    }
    bent.push({ ...line, vertices });
    turns.push(here);
  });
  return { lines: bent, marks: marks.map(mark => {
    const at = stands.get(place(mark.position));
    if (!at) return mark;
    const turn = turns[at[0]][at[1]];
    return { ...mark, position: bent[at[0]].vertices[at[1]], tangent: apply(turn, mark.tangent), up: apply(turn, mark.up) };
  }) };
}

const add3 = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

/** Meshes being gathered, one for each image they are drawn with (and one for those with none). */
class Gathered {
  private readonly byImage = new Map<unknown, PlantMesh>([[undefined, { primitive: 'mesh', positions: [], indices: [], colors: [] }]]);
  into(mesh: PlantMesh): PlantMesh {
    let found = this.byImage.get(mesh.image);
    if (!found) this.byImage.set(mesh.image, found = { primitive: 'mesh', positions: [], indices: [], colors: [] });
    return found;
  }
  /** The meshes that hold anything, or the empty plain one if none does. */
  get meshes(): PlantMesh[] {
    const filled = [...this.byImage.values()].filter(mesh => mesh.positions.length);
    return filled.length ? filled : [this.byImage.get(undefined)!];
  }
}

/**
 * The lumps a crown's leaves fill: the space the leaves take is cut into cubes, `across` of them along its longest
 * side, and each cube with leaves in it is one lump of eight faces about the middle of what it holds, as big as
 * the cube where it is full and smaller where it holds little, and the colour of its leaves.
 */
function lumps(leaves: readonly PlantMesh[], across: number): PlantMesh {
  const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
  for (const mesh of leaves) for (let i = 0; i < mesh.positions.length; i++) { const axis = i % 3, value = mesh.positions[i]; if (value < low[axis]) low[axis] = value; if (value > high[axis]) high[axis] = value; }
  const made: PlantMesh = { primitive: 'mesh', positions: [], indices: [], colors: [] };
  if (!(high[0] >= low[0])) return made;
  // (As many cubes as `across` each way in a crown as wide as it is tall: a tall narrow one has more up it than across it.)
  const side = math.max(math.cbrt(math.max(high[0] - low[0], 1e-3) * math.max(high[1] - low[1], 1e-3) * math.max(high[2] - low[2], 1e-3)), 1e-6) / across;
  const cubes = new Map<number, number[]>();
  for (const mesh of leaves) {
    // A leaf drawn with an image is the colour of the image where it is not see-through, over its own.
    const paint = [1, 1, 1];
    if (mesh.image) {
      const { pixels } = mesh.image, sum = [0, 0, 0];
      let solid = 0;
      for (let i = 0; i < pixels.length; i += 4) { const share = pixels[i + 3] / 255; solid += share; for (let c = 0; c < 3; c++) sum[c] += ((pixels[i + c] / 255) ** 2.2) * share; }
      if (solid > 0) for (let c = 0; c < 3; c++) paint[c] = sum[c] / solid;
    }
    for (let i = 0; i < mesh.positions.length; i += 3) {
      const at = [0, 1, 2].map(axis => math.min(4095, math.floor((mesh.positions[i + axis] - low[axis]) / side)));
      const key = (at[0] * 4096 + at[1]) * 4096 + at[2];
      let sum = cubes.get(key);
      if (!sum) cubes.set(key, sum = [0, 0, 0, 0, 0, 0, 0]);
      for (let axis = 0; axis < 3; axis++) { sum[axis] += mesh.positions[i + axis]; sum[3 + axis] += (mesh.colors?.[i + axis] ?? 1) * paint[axis]; }
      sum[6]++;
    }
  }
  let most = 0;
  for (const sum of cubes.values()) most = math.max(most, sum[6]);
  for (const key of [...cubes.keys()].sort((a, b) => a - b)) {
    const sum = cubes.get(key)!, count = sum[6], middle = [sum[0] / count, sum[1] / count, sum[2] / count];
    // A lump is as wide as its cube where the cube is as full as any, and no less than half of it: leaves lie over one another.
    const reach = side * (0.42 + 0.22 * math.cbrt(count / most)), turn = (key * 2.39996) % (2 * math.PI), cos = math.cos(turn), sin = math.sin(turn), first = made.positions.length / 3;
    for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
      // (Each turned its own way about the upright, so a crown is not rows of one shape.)
      made.positions.push(middle[0] + (x * cos - z * sin) * reach, middle[1] + y * reach * 0.85, middle[2] + (x * sin + z * cos) * reach);
      // The underside of a crown is in its own shade.
      // (And its top is lit as leaves are, which let light through: brighter than one flat face would be.)
      const shade = y < 0 ? 0.75 : y > 0 ? 1.3 : 1.1;
      made.colors.push(sum[3] / count * shade, sum[4] / count * shade, sum[5] / count * shade);
    }
    for (const [a, b, c] of [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]]) made.indices.push(first + a, first + b, first + c);
  }
  return made;
}

/** Every mesh in a geometry made of meshes and merges of them. */
function meshesIn(geometry: unknown, invalid: Invalid): PlantMesh[] {
  if (isMesh(geometry)) return [geometry];
  if (isRecord(geometry) && geometry.kind === 'merge' && Array.isArray(geometry.geometries)) {
    return geometry.geometries.flatMap(child => meshesIn(child, invalid));
  }
  return invalid('a plant can only carry nodes that give meshes');
}

/** Plant definitions by name. */
export type PlantKinds = Readonly<Record<string, Readonly<Record<string, unknown>>>>;

// Plants already grown, for each set of kinds they were grown from.
const grownFrom = new WeakMap<PlantKinds, Map<string, ContextValues>>();

export function evaluatePlant(
  context: ExtensionNodeEvalContext, lookup: (type: string) => ExtensionNodeType | undefined, kinds: PlantKinds = plantKinds,
): ContextValues {
  const { path, props } = context;
  const invalid = (message: string): never => fail('invalid-plant', path + ': ' + message);
  // A plant is a function of its props alone, so one grown before is handed back as it was.
  const memo = JSON.stringify(props);
  let grownPlants = grownFrom.get(kinds);
  if (!grownPlants) grownFrom.set(kinds, grownPlants = new Map());
  const before = grownPlants.get(memo);
  if (before) return before;
  const { kind, seed } = props;
  if (kind !== undefined && (typeof kind !== 'string' || !Object.hasOwn(kinds, kind))) {
    return invalid('kind must be one of ' + Object.keys(kinds).join(', '));
  }
  const definition = props.definition ?? (kind === undefined ? undefined : kinds[kind as string]);
  if (!isRecord(definition)) return invalid('set kind to a built-in plant, or definition to an object (see the specification)');
  if (typeof seed !== 'number' || !Number.isSafeInteger(seed)) return invalid('seed must be a safe integer');
  const { skeleton, stems = {}, leaves = {}, derive = {}, params = {} } = definition;
  if (!isRecord(skeleton) || !isRecord(stems) || !isRecord(leaves) || !isRecord(derive) || !isRecord(params)) {
    return invalid('skeleton, stems, leaves, derive and params must be objects');
  }
  if (props.params !== undefined && !isRecord(props.params)) return invalid('params must be an object');

  // The numbers a definition is written over: its own defaults, then what the node sets.
  const names: Record<string, number> = { seed };
  for (const [name, value] of Object.entries(params)) {
    const initial = isRecord(value) ? value.default : value;
    if (typeof initial !== 'number' || !Number.isFinite(initial)) return invalid(`params.${name} needs a numeric default`);
    names[name] = initial;
  }
  const given: Record<string, unknown> = { ...(props.params as object | undefined) };
  for (const name of ['height', 'spread', 'age', 'thickness'] as const) if (props[name] !== undefined) given[name] = props[name];
  for (const [name, value] of Object.entries(given)) {
    if (!Object.hasOwn(names, name)) return invalid(`this plant has no parameter '${name}'`);
    if (typeof value !== 'number' || !Number.isFinite(value)) return invalid(`${name} must be a finite number`);
    const limits = params[name];
    names[name] = isRecord(limits)
      ? math.max(typeof limits.min === 'number' ? limits.min : -Infinity, math.min(typeof limits.max === 'number' ? limits.max : Infinity, value))
      : value;
  }
  for (const [name, text] of Object.entries(derive)) names[name] = numberOf(text, names, `derive.${name}`, invalid);

  const marks = Object.keys(leaves).join('');
  if (!/^[A-Za-z]*$/.test(marks) || Object.keys(leaves).some(key => key.length !== 1)) return invalid('each leaf is keyed by the one letter that marks it');
  let polylines: Line[], points: Mark[];
  if (skeleton.crown !== undefined) {
    // The skeleton grown into a crown shape by competing for space. Its widths can only come from the law.
    const crown = skeleton.crown;
    if (!isRecord(crown)) return invalid('skeleton.crown must be an object');
    if (!Object.hasOwn(names, 'height') || !Object.hasOwn(names, 'spread')) return invalid('a crown needs height and spread parameters');
    const read = (name: string, otherwise: number | string) => numberOf(crown[name] ?? otherwise, names, 'skeleton.crown.' + name, invalid);
    const shape = (crown.shape ?? 'round') as CrownShape;
    if (!crownShapes.includes(shape)) return invalid('skeleton.crown.shape must be one of ' + crownShapes.join(', '));
    const step = read('step', 'height*0.035');
    const options = {
      shape, height: names.height, spread: names.spread, trunk: read('trunk', 0.3), points: math.round(read('points', 400)),
      reach: read('reach', step * 6), step, clear: read('clear', step * 2), lift: read('lift', 0), seed: seed as number,
      uneven: read('uneven', 0), open: read('open', 0), bend: read('bend', 0), smooth: read('smooth', 0),
    };
    if (!(options.step > 0) || !(options.reach > options.step) || !(options.clear > 0) || !(options.trunk >= 0 && options.trunk < 1)
      || !(options.points >= 1 && options.points <= 5000)) {
      return invalid('skeleton.crown: step and clear must be positive, reach more than step, trunk from 0 to under 1, points from 1 to 5000');
    }
    if (!(options.uneven >= 0 && options.uneven <= 1) || !(options.open >= 0 && options.open <= 0.8) || !(options.bend >= 0 && options.bend <= 0.5) || !(options.smooth >= 0 && options.smooth <= 1)) {
      return invalid('skeleton.crown: uneven and smooth are from 0 to 1, open from 0 to 0.8, bend from 0 to 0.5');
    }
    if (typeof seed !== 'number' || !Number.isSafeInteger(seed)) return invalid('seed must be a safe integer');
    if (stems.exponent === undefined) return invalid('a crown needs stems.exponent, for its widths');
    ({ lines: polylines, marks: points } = growCrown(options, typeof crown.leaf === 'string' ? crown.leaf : marks[0] ?? 'L'));
  } else {
    // The skeleton: Constructive3D's own L-system, marking where each kind of leaf goes.
    const { axiom, rules = [] } = skeleton;
    if (typeof axiom !== 'string') return invalid('skeleton.axiom must be a string');
    if (!Array.isArray(rules) || !rules.every(rule => typeof rule === 'string')) return invalid('skeleton.rules must be strings');
    const grown = lsystem({ path: path + '/skeleton', props: {
      axiom: fill(axiom, names, invalid), rules: (rules as string[]).map(rule => fill(rule, names, invalid)), marks, seed,
      generations: math.round(numberOf(skeleton.generations ?? 1, names, 'skeleton.generations', invalid)),
      angle: numberOf(skeleton.angle ?? 25, names, 'skeleton.angle', invalid),
      step: numberOf(skeleton.step ?? 1, names, 'skeleton.step', invalid),
      // How far a shoot bends toward the ground at each step; below zero it reaches up.
      bend: numberOf(skeleton.gravity ?? 0, names, 'skeleton.gravity', invalid),
    } });

    polylines = grown.polylines as unknown as Line[];
    points = grown.points as unknown as Mark[];
  }
  // Widths from one law in place of the rules' own, then sag under the plant's weight.
  if (stems.exponent !== undefined) {
    const exponent = numberOf(stems.exponent, names, 'stems.exponent', invalid);
    if (!(exponent >= 1 && exponent <= 4)) return invalid('stems.exponent must be from 1 to 4');
    const base = stems.base !== undefined ? numberOf(stems.base, names, 'stems.base', invalid)
      : Object.hasOwn(names, 'thickness') ? names.thickness : undefined;
    const tip = stems.tip === undefined ? undefined : numberOf(stems.tip, names, 'stems.tip', invalid);
    if ((tip !== undefined && !(tip > 0)) || (base !== undefined && !(base > 0))) return invalid('stems.base and stems.tip must be positive');
    if (base === undefined && tip === undefined) return invalid('stems.exponent needs stems.base, stems.tip or a thickness');
    polylines = widths(polylines, exponent, base, tip);
    // Marks stand on the stems, so they take the stems' new widths.
    const wide = new Map<string, number>();
    for (const line of polylines) line.vertices.forEach((p, k) => wide.set(place(p), line.radii![k]));
    points = points.map(mark => ({ ...mark, radius: wide.get(place(mark.position)) ?? mark.radius }));
  }
  if (skeleton.sag !== undefined) {
    const amount = numberOf(skeleton.sag, names, 'skeleton.sag', invalid);
    const stiffness = numberOf(skeleton.stiffness ?? 3, names, 'skeleton.stiffness', invalid);
    if (!(amount >= 0) || !(stiffness >= 0 && stiffness <= 4)) return invalid('skeleton.sag cannot be negative; stiffness is from 0 to 4');
    if (amount && polylines.length) ({ lines: polylines, marks: points } = sag(polylines, points, amount, stiffness));
  }
  // The fit: the skeleton is stretched so it stands `height` tall and `spread` wide, whatever the rules drew.
  // Stem thickness and leaf size are left as the definition gave them.
  if ((definition.fit ?? true) && Object.hasOwn(names, 'height') && Object.hasOwn(names, 'spread')) {
    let top = 0, reach = 0;
    for (const p of [...polylines.flatMap(line => line.vertices), ...points.map(mark => mark.position)]) {
      top = math.max(top, p[1]);
      reach = math.max(reach, math.hypot(p[0], p[2]));
    }
    const sy = top > 1e-9 ? names.height / top : 1, sxz = reach > 1e-9 ? names.spread / 2 / reach : 1;
    const fit = (p: Vec3): Vec3 => [p[0] * sxz, p[1] * sy, p[2] * sxz];
    polylines = polylines.map(line => ({ ...line, vertices: line.vertices.map(fit) }));
    points = points.map(mark => ({ ...mark, position: fit(mark.position), tangent: normalize(fit(mark.tangent)) }));
  }

  const detail = props.detail;
  // Seen from far off (`coarse`: how many times fewer leaves it is given), a plant is made of less, and fills the
  // same space: leaves are kept by chance and each kept is larger, by as much area as those left out had (the
  // way a crowd of small things is thinned without losing what it covers); its wood is rounder with fewer
  // sides and fewer turns, and the twigs too thin to be seen from there, and the roots, are left out.
  // From further off still (`coarse` past 64) its leaves are not leaves: the crown is the lumps the leaves fill, each
  // the colour of the leaves in it, so it keeps its outline, its colours and where it is dense and where open.
  const farness = props.coarse ?? 1;
  if (typeof farness !== 'number' || !(farness >= 1 && farness <= 1024)) return invalid('coarse must be a number from 1 to 1024');
  const lumped = farness > 64, coarse: number = lumped ? 6 : farness;
  const rough = math.sqrt(farness);
  if (detail !== undefined && detail !== 'mesh' && detail !== 'image') return invalid('detail must be mesh or image');

  // Roots: where its trunk meets the ground a tree stands on buttresses, and from the larger of them a root runs
  // out over the ground and goes under. Each is a line like a bough, its own width given.
  const rootCount = math.round(numberOf(stems.roots ?? 0, names, 'stems.roots', invalid));
  const rootReach = numberOf(stems.rootReach ?? 6, names, 'stems.rootReach', invalid);
  if (!(rootCount >= 0 && rootCount <= 12) || !(rootReach >= 0 && rootReach <= 30)) return invalid('stems.roots is a whole number from 0 to 12, and stems.rootReach from 0 to 30');
  const stemRadius = numberOf(stems.radius ?? 1, names, 'stems.radius', invalid), flare = numberOf(stems.flare ?? 0, names, 'stems.flare', invalid);
  const buttresses: { angle: number; weight: number }[] = [], roots: Line[] = [];
  if (rootCount && polylines.length && polylines[0].radii && typeof seed === 'number') {
    const chance = seededRandom(seed * 31 + 5), trunk = polylines[0], foot = trunk.vertices[0], girth = trunk.radii![0];
    const first = chance() * 2 * math.PI, least = numberOf(stems.thin ?? 0, names, 'stems.thin', invalid) * 1.15 / math.max(stemRadius, 1e-9);
    for (let i = 0; i < rootCount; i++) buttresses.push({ angle: first + (i + (chance() - 0.5) * 0.7) * 2 * math.PI / rootCount, weight: 0.4 + 0.6 * chance() });
    for (const one of buttresses) {
      // As coarse as its trunk is thick, and never out beyond the crown's own reach: a small tree has small roots.
      const length = math.min(girth * rootReach, Object.hasOwn(names, 'spread') ? names.spread * 0.3 : Infinity) * (0.45 + 0.75 * chance()) * one.weight, veer = (chance() - 0.5) * 1.1, wave = chance() * 6, pieces = 10;
      if (one.weight < 0.55 || !(length > 0)) continue;
      const vertices: Vec3[] = [], radii: number[] = [];
      // It starts inside its buttress, and comes out of it where the buttress meets the ground.
      const within = girth * (1 + flare * (0.3 + 1.7 * one.weight)) * 0.55;
      for (let k = 0; k <= pieces; k++) {
        const s = k / pieces, about = one.angle + veer * s * s + 0.2 * math.sin(s * 5 + wave) * s, out = within + length * s;
        const r = math.max(girth * (0.5 * one.weight * (1 - s) ** 1.6 + 0.03), least);
        // It is a ridge in the ground more than a thing lying on it: half out where it leaves the trunk, and under
        // by its end, and well under: a thin tail left at the surface is a hose lying on the ground.
        vertices.push([foot[0] + math.cos(about) * out, foot[1] + r * 0.25 - s ** 1.2 * math.max(2.6 * r, girth * 0.6), foot[2] + math.sin(about) * out]);
        radii.push(r);
      }
      roots.push({ primitive: 'curve', vertices, radii });
    }
  }

  const barked = numberOf(stems.bark ?? 0, names, 'stems.bark', invalid);
  // Stems: one tube round every line of the skeleton.
  // From far off: no line thinner than a share of the trunk, and of each line every few of its turns.
  const seen = (lines: readonly Line[]): Line[] => {
    if (coarse === 1) return lines as Line[];
    const girth = lines[0]?.radii?.[0] ?? 0, least = girth * 0.035 * rough, every = math.max(1, math.round(rough));
    return lines.filter((line, index) => index === 0 || !line.radii || math.max(...line.radii) >= least).map(line => {
      const keep = line.vertices.map((_, k) => k).filter(k => k % every === 0 || k === line.vertices.length - 1);
      return keep.length === line.vertices.length ? line : { ...line, vertices: keep.map(k => line.vertices[k]), ...(line.radii && { radii: keep.map(k => line.radii![k]) }) };
    });
  };
  const stemSides = math.round(numberOf(stems.sides ?? 6, names, 'stems.sides', invalid));
  const stemMesh = tubeMesh(coarse === 1 ? (roots.length ? [...polylines, ...roots] : polylines) : seen(polylines), {
    ...(buttresses.length && { buttresses }),
    radius: stemRadius,
    sides: coarse === 1 ? stemSides : math.max(4, math.round(stemSides / rough)),
    color: rgb(stems.color ?? '#6f5a3c', 'stems.color', invalid),
    thinColor: rgb(stems.thinColor ?? stems.color ?? '#6f5a3c', 'stems.thinColor', invalid),
    thin: numberOf(stems.thin ?? 0, names, 'stems.thin', invalid),
    bark: barked,
    ridges: math.round(numberOf(stems.ridges ?? 0, names, 'stems.ridges', invalid)),
    flare,
    ...(stems.barkColor !== undefined && { barkColor: rgb(stems.barkColor, 'stems.barkColor', invalid) }),
    // Seen close (`realism fine`), bark is drawn: an image can hold cracks finer than any tube has sides for.
    detail: (stems.detail ?? detail ?? (props.realism === 'fine' && barked > 0 ? 'image' : 'mesh')) as string, seed: typeof seed === 'number' ? seed : 0,
    span: numberOf(stems.span ?? 0, names, 'stems.span', invalid), damp: numberOf(stems.damp ?? 0, names, 'stems.damp', invalid),
    collar: numberOf(stems.collar ?? 0, names, 'stems.collar', invalid), young: numberOf(stems.young ?? 0, names, 'stems.young', invalid),
    ...(props.realism === 'fine' && { resolution: 512 }),
    ...(stems.pattern !== undefined && { pattern: stems.pattern as BarkPattern }),
  }, path + '/stems');

  // Leaves: each kind is a leaf made afresh at each of its marks. A mark's value scales the length, and `vary` gives
  // every leaf its own share of chance, from the plant's seed.
  const random = seededRandom(seed * 7919 + 13);
  const gathered = new Gathered();
  // Which marks keep their leaves from far off, where `thinned` times fewer are wanted already by other means: by
  // each mark's own chance, so the same marks whatever else is asked; and how much longer a leaf kept is then.
  const share = (thinned: number): number => math.min(1, thinned / coarse);
  const kept = (index: number, thinned: number): boolean => coarse === 1 || seededRandom(seed * 104729 + index * 31 + 7)() < share(thinned);
  // (Not by the whole of what was left out: leaves lie over one another, and a crown of fewer, larger ones that
  // covered as much as the sum of them would be a bigger crown.)
  const grown = (thinned: number): number => (thinned / share(thinned)) ** 0.44;
  for (const [symbol, raw] of Object.entries(leaves)) {
    if (!isRecord(raw)) return invalid(`leaves.${symbol} must be an object`);
    // What a plant is at `realism fine` is written with the leaf, as the values that change: more of them, smaller.
    const whole = props.realism === 'fine' && isRecord(raw.fine) ? { ...raw, ...raw.fine } : raw;
    const { vary = {}, type = 'c3d::leaf', bind, fine: _fine, tuft: tufted = 1, shoot: shot = 0, inner: within = 0, ...rest } = whole;
    const tuft = numberOf(tufted, names, `leaves.${symbol}.tuft`, invalid);
    if (!Number.isInteger(tuft) || tuft < 1 || tuft > 12) return invalid(`leaves.${symbol}.tuft must be a whole number from 1 to 12`);
    const shoot = numberOf(shot, names, `leaves.${symbol}.shoot`, invalid), inner = numberOf(within, names, `leaves.${symbol}.inner`, invalid);
    if (!(shoot >= 0 && shoot <= 1)) return invalid(`leaves.${symbol}.shoot must be a number from 0 to 1`);
    if (!(inner >= 0 && inner <= 1)) return invalid(`leaves.${symbol}.inner must be a number from 0 to 1`);
    // Where these leaves are, all together: what is deep among them and what is at their edge.
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity];
    if (inner) for (const point of points) {
      if (point.symbol !== symbol) continue;
      for (let c = 0; c < 3; c++) { low[c] = math.min(low[c], point.position[c]); high[c] = math.max(high[c], point.position[c]); }
    }
    // A leaf deep in a crown has the light of other leaves, and not much of it: darker, and bluer for want of the
    // yellow the sun brings. At the edge, and at the top most of all, it is as light as it was made or lighter.
    const placeTint = (at: Vec3): Vec3 | undefined => {
      if (!inner || !(high[0] >= low[0])) return undefined;
      let coarse = 0;
      for (let c = 0; c < 3; c++) {
        const half = math.max(1e-6, (high[c] - low[c]) / 2), off = (at[c] - (low[c] + high[c]) / 2) / half;
        // The underside of a crown is not its edge: it is under all the rest.
        coarse += (c === 1 && off < 0 ? 0.35 : 1) * off * off;
      }
      const edge = math.min(1, math.max(0, (math.sqrt(coarse) - 0.35) / 0.6)), eased = edge * edge * (3 - 2 * edge);
      return [1 + (0.62 + 0.46 * eased - 1) * inner, 1 + (0.72 + 0.33 * eased - 1) * inner, 1 + (0.8 + 0.1 * eased - 1) * inner];
    };
    // Leaves and fruit hang toward the ground whichever way their stem has rolled, unless told not to.
    const droop = raw.droop ?? (type === 'c3d::leaf' || type === 'c3d::fruit');
    delete rest.droop;
    if (!isRecord(vary)) return invalid(`leaves.${symbol}.vary must be an object`);
    if (type !== 'c3d::leaf') {
      // Something other than a leaf at each mark: any geometry node, a whole plant included (a frond, a flower).
      // It is made once for each set of values its marks give it, and copied to the marks that share them.
      const found = typeof type === 'string' ? lookup(type) : undefined, template = found?.type === 'c3d::plantStamp' ? undefined : found;
      if (!template) return invalid(`leaves.${symbol}.type must name a geometry node type`);
      const defaults: Record<string, ContextValue> = {};
      for (const prop of template.props ?? []) {
        if (prop.default !== undefined) defaults[prop.name] = prop.default;
        // A number can be given as arithmetic over the plant's parameters.
        if (prop.type === 'number' && typeof rest[prop.name] === 'string') {
          rest[prop.name] = numberOf(rest[prop.name], names, `leaves.${symbol}.${prop.name}`, invalid);
        }
      }
      const bound = bindings(bind, invalid);
      const made = new Map<string, PlantMesh[]>();
      for (const [index, point] of points.entries()) {
        if (point.symbol !== symbol || !kept(index, 1)) continue;
        const own: Record<string, ContextValue> = { ...defaults, ...rest as Record<string, ContextValue> };
        for (const [name, { from, scale, offset }] of bound) {
          const value = from === 'index' ? index : fieldOf(point, from);
          if (value !== undefined) own[name] = typeof value === 'number' ? value * scale + offset : value;
        }
        const key = JSON.stringify(bound.map(([name]) => own[name]));
        let parts = made.get(key);
        if (!parts) {
          const outputs = template.evaluate({ ...context, path: `${path}/leaves/${symbol}/${index}`, props: own, inputs: {} });
          parts = meshesIn(outputs ? outputs.geometry : undefined, invalid);
          made.set(key, parts);
        }
        // A mark's value is the size of what stands on it; fruit and the like hang straight down.
        const hung = droop
          ? { position: point.position, tangent: math.abs(point.tangent[1]) < 0.98 ? [point.tangent[0], 0, point.tangent[2]] : [1, 0, 0], up: [0, 1, 0] }
          : point;
        const placed = point.value === undefined && coarse === 1 ? hung : { ...hung, scale: (point.value ?? 1) * grown(1) };
        for (const part of parts) {
          if (!part.colors) return invalid(`leaves.${symbol}: ${type} gives a mesh without colours`);
          addPlaced(gathered.into(part), part, placed, 'full', message => invalid(`mark ${index}: ${message}`));
        }
      }
      continue;
    }
    const base: Record<string, ContextValue> = {};
    for (const [name, value] of Object.entries(rest)) {
      base[name] = Object.hasOwn(leafDefaults, name)
        ? numberOf(value, names, `leaves.${symbol}.${name}`, invalid) : value as ContextValue;
    }
    // From far off a tuft is fewer leaves, and then fewer marks have one; each leaf left is as much larger.
    const tufts = coarse === 1 ? tuft : math.max(1, math.round(tuft / coarse));
    for (const [index, point] of points.entries()) {
      if (point.symbol !== symbol || !kept(index, tuft / tufts)) continue;
      const own: Record<string, ContextValue> = { ...leafDefaults, ...(detail !== undefined && { detail }), ...base };
      own.proportion = (own.width as number) / (own.length as number);
      if (point.value !== undefined) own.length = (own.length as number) * point.value;
      // A larger leaf is set back along itself by half of what it gained, so it reaches no further out than
      // the leaf it stands for did by more than that half, and the crown keeps its outline.
      const gained = coarse === 1 ? 0 : (own.length as number) * (grown(tuft / tufts) - 1) / 2;
      const back = (position: readonly number[], way: readonly number[]): number[] => gained ? [0, 1, 2].map(c => position[c] - way[c] * gained) : position as number[];
      if (coarse !== 1) { own.length = (own.length as number) * grown(tuft / tufts); own.width = (own.width as number) * grown(tuft / tufts); }
      for (const [name, amount] of Object.entries(vary)) {
        if (!Object.hasOwn(leafDefaults, name) || typeof amount !== 'number') return invalid(`leaves.${symbol}.vary.${name} must be a number for a leaf value`);
        const chance = random() * 2 - 1;
        // Twist has no size of its own to vary about: its amount is the most it turns, either way, in degrees.
        own[name] = name === 'twist' ? (own.twist as number) + amount * chance : (own[name] as number) * (1 + amount * chance);
      }
      // A drooping leaf bends toward the ground whichever way its stem rolled; otherwise it keeps the turtle's up.
      const { tangent } = point;
      const placed = droop && math.abs(tangent[1]) < 0.98 ? { ...point, up: [0, 1, 0] } : point;
      const leaf = leafMesh(own, `${path}/leaves/${symbol}/${index}`);
      const tint = placeTint(point.position);
      // A shoot: the leaves of a tuft do not burst from one point. They stand back along the twig, one behind
      // another, lean on along it more than out from it, and lie nearer level than not, as leaves held to the light do.
      const twig = shoot ? (point as { along?: Vec3 }).along ?? tangent : tangent, room = shoot ? (point as { back?: number }).back ?? 0 : 0;
      const level = (way: Vec3): Vec3 => shoot ? normalize([way[0], way[1] * (1 - 0.6 * shoot) - 0.1 * shoot, way[2]]) : way;
      const toward = (share: number): Vec3 => normalize([tangent[0] + (twig[0] - tangent[0]) * share, tangent[1] + (twig[1] - tangent[1]) * share, tangent[2] + (twig[2] - tangent[2]) * share]);
      const first = shoot ? level(toward(0.45 * shoot)) : tangent;
      const upright = (way: Vec3) => droop && math.abs(way[1]) < 0.98 ? [0, 1, 0] : placed.up;
      addPlaced(gathered.into(leaf), leaf, shoot ? { ...placed, position: back(placed.position, first), tangent: first, up: upright(first) } : gained ? { ...placed, position: back(placed.position, tangent) } : placed, 'full', message => invalid(`leaf ${index}: ${message}`), tint);
      // A tuft: more of the same leaf at the mark, each leaning off the first a different way round it.
      for (let k = 1; k < tufts; k++) {
        const roll = (k * 137.5 + random() * 60) * (math.PI / 180), chance = random();
        const lean = ((38 + chance * 34) * (1 - shoot) + (20 + chance * 30) * shoot) * (math.PI / 180);
        const axis = shoot ? toward(shoot) : tangent;
        const up = placed.up as Vec3, side = normalize(cross(math.abs(dot(up, axis)) > 0.98 ? [1, 0, 0] : up, axis)), over = cross(axis, side);
        const way = (c: number) => axis[c] * math.cos(lean) + (side[c] * math.cos(roll) + over[c] * math.sin(roll)) * math.sin(lean);
        const heading = level([way(0), way(1), way(2)]);
        const behind = room * shoot * (k - 0.6 * (shoot ? random() : 0)) / tufts;
        const position = behind ? [0, 1, 2].map(c => point.position[c] - twig[c] * behind) : placed.position;
        addPlaced(gathered.into(leaf), leaf, { ...placed, position: back(position, heading), tangent: heading, ...(shoot && { up: upright(heading) }) }, 'full', message => invalid(`leaf ${index}: ${message}`), tint);
      }
    }
  }
  const leafMeshes = lumped ? [lumps(gathered.meshes, math.max(3, math.round(80 / rough)))] : gathered.meshes;
  const left = groundMarksOf(points);
  const result = freeze({
    geometry: { kind: 'merge', geometries: [stemMesh, ...leafMeshes] as unknown as ContextValue[], ...(left.length && { marks: left as unknown as ContextValue }) },
    // One mesh, or one for each image the leaves are drawn with.
    stems: stemMesh as unknown as ContextValue,
    leaves: (leafMeshes.length === 1 ? leafMeshes[0] : { kind: 'merge', geometries: leafMeshes }) as unknown as ContextValue,
    points: points as unknown as ContextValue, polylines: polylines as unknown as ContextValue,
  });
  if (grownPlants.size >= 64) grownPlants.delete(grownPlants.keys().next().value!);
  grownPlants.set(memo, result);
  return result;
}
