import { fail, type SourceLocation } from './types.js';

/** What the lens, sensor and shutter of a camera do to its picture. Lengths on the camera are millimetres. */
export interface CameraOptics {
  /** Set by `focal`; left out, `fovy` gives the field of view. */
  readonly focalLength?: number;
  /** Width and height of the sensor. */
  readonly sensor: readonly [number, number];
  /** Set by `fstop`; left out, everything is sharp. */
  readonly aperture?: {
    readonly fstop: number;
    /** Distance of the sharp plane along the view axis, in scene units (metres). */
    readonly focusDistance: number;
    /** Diaphragm blades, which give out-of-focus points their shape; 0 is round. */
    readonly blades: number;
    readonly rotation: number;
    /** Above 1 draws out-of-focus points tall, as an anamorphic lens does. */
    readonly ratio: number;
  };
  /** Shutter angle in degrees: the part of a frame the shutter is open, out of 360. */
  readonly shutter?: number;
  readonly bloom?: { readonly strength: number; readonly threshold: number; readonly size: number };
  readonly glare?: { readonly strength: number; readonly streaks: number; readonly angle: number; readonly threshold: number };
}

export const opticsDefaults = {
  focal: 0, sensorw: 36, sensorh: 24, fstop: 0, focus: 10, blades: 0, bladeangle: 0, bokehratio: 1, shutter: 0,
  bloom: 0, bloomthreshold: 1, bloomsize: 0.5, glare: 0, glarestreaks: 4, glareangle: 0, glarethreshold: 1,
};

type OpticsParameter = keyof typeof opticsDefaults;

interface Operand {
  readonly parameter: OpticsParameter;
  readonly min: number;
  readonly max: number;
  readonly integer?: boolean;
}

const operand = (parameter: OpticsParameter, min: number, max = Infinity, integer = false): Operand =>
  ({ parameter, min, max, integer });
const positive = Number.MIN_VALUE;

/** Operands of each optics command; all but the first `required` may be left out. */
export const opticsCommands: Readonly<Record<string, { readonly operands: readonly Operand[]; readonly required: number; readonly off?: boolean }>> = {
  focal: { operands: [operand('focal', positive)], required: 1 },
  sensor: { operands: [operand('sensorw', positive), operand('sensorh', positive)], required: 2 },
  fstop: { operands: [operand('fstop', positive)], required: 1, off: true },
  focus: { operands: [operand('focus', positive)], required: 1 },
  bokeh: { operands: [operand('blades', 0, 16, true), operand('bladeangle', -360, 360), operand('bokehratio', 0.5, 2)], required: 1 },
  shutter: { operands: [operand('shutter', 0, 360)], required: 1, off: true },
  bloom: { operands: [operand('bloom', 0, 1), operand('bloomthreshold', 0), operand('bloomsize', 0, 1)], required: 1, off: true },
  glare: {
    operands: [operand('glare', 0, 1), operand('glarestreaks', 2, 16, true), operand('glareangle', -360, 360), operand('glarethreshold', 0)],
    required: 1, off: true,
  },
};

/** The camera parameters that an optics command sets. */
export function opticsValues(command: string, args: readonly string[], read: (text: string) => number,
  source: SourceLocation): Partial<Record<OpticsParameter, number>> {
  const { operands, required, off } = opticsCommands[command];
  if (off && args.length === 1 && args[0] === 'off') return { [operands[0].parameter]: 0 };
  if (args.length < required || args.length > operands.length) fail('invalid-operands', command + ': invalid argument count', source);
  return Object.fromEntries(args.map((text, i) => {
    const { parameter, min, max, integer } = operands[i];
    const value = read(text);
    if (value < min || value > max || (integer && !Number.isInteger(value)) || (parameter === 'blades' && (value === 1 || value === 2))) {
      fail('invalid-operands', command + ' out of range: ' + text, source);
    }
    return [parameter, value];
  }));
}

const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** The optics of a camera's evaluated parameters, or nothing for a pinhole camera with no lens effects. */
export function cameraOptics(p: Readonly<Record<string, number>>): CameraOptics | undefined {
  const { focal, fstop, shutter, bloom, glare } = p;
  if (!(focal > 0 || fstop > 0 || shutter > 0 || bloom > 0 || glare > 0)) return undefined;
  const blades = Math.round(clamp(p.blades, 0, 16));
  return {
    ...(focal > 0 && { focalLength: focal }),
    sensor: [Math.max(p.sensorw, 1e-3), Math.max(p.sensorh, 1e-3)],
    ...(fstop > 0 && { aperture: {
      fstop, focusDistance: Math.max(p.focus, 1e-3), blades: blades < 3 ? 0 : blades,
      rotation: p.bladeangle, ratio: clamp(p.bokehratio, 0.5, 2),
    } }),
    ...(shutter > 0 && { shutter: Math.min(shutter, 360) }),
    ...(bloom > 0 && { bloom: { strength: Math.min(bloom, 1), threshold: Math.max(p.bloomthreshold, 0), size: clamp(p.bloomsize, 0, 1) } }),
    ...(glare > 0 && { glare: {
      strength: Math.min(glare, 1), streaks: Math.round(clamp(p.glarestreaks, 2, 16)), angle: p.glareangle,
      threshold: Math.max(p.glarethreshold, 0),
    } }),
  };
}

/**
 * Height in millimetres of the part of the sensor a picture of this shape uses: the largest rectangle of the
 * picture's aspect (width over height) that the sensor holds.
 */
export function usedSensorHeight(sensor: readonly [number, number], aspect: number): number {
  return Math.min(sensor[1], sensor[0] / aspect);
}

/** Vertical field of view in degrees for a picture of this aspect. */
export function verticalFov(camera: { readonly fovy: number; readonly optics?: CameraOptics }, aspect: number): number {
  const { focalLength, sensor } = camera.optics ?? {};
  if (!focalLength || !sensor) return camera.fovy;
  return 2 * Math.atan(usedSensorHeight(sensor, aspect) / (2 * focalLength)) * (180 / Math.PI);
}
