/**
 * How the finished picture is graded and written (SPEC.md Scene view): the named looks, the grade they and `view
 * grade` make, glare, and the passes a renderer can write beside the picture. Every renderer takes them from here.
 */

/** A grade of the scene's light, done after the exposure and before the display transform. */
export interface ColorGrade {
  /** Spread of tones about middle grey: the power of luminance over 0.18. 1 leaves them. */
  readonly contrast: number;
  /** How far colours stand from their grey: 0 is monochrome, 1 leaves them. */
  readonly saturation: number;
  /** White balance, -1 (cool, blue) to 1 (warm, amber). */
  readonly temperature: number;
  /** White balance, -1 (green) to 1 (magenta). */
  readonly tint: number;
  /** How much the corners are darkened, 0 to 1. */
  readonly vignette: number;
}

export const NEUTRAL_GRADE: ColorGrade = Object.freeze({ contrast: 1, saturation: 1, temperature: 0, tint: 0, vignette: 0 });

export const GRADE_RANGES: Readonly<Record<keyof ColorGrade, readonly [number, number]>> = {
  contrast: [0.5, 2], saturation: [0, 2], temperature: [-1, 1], tint: [-1, 1], vignette: [0, 1],
};

/** The looks `view look` names. `film` is metered and graded by the renderer; the others are these grades. */
export const DISPLAY_LOOKS = ['film', 'punchy', 'soft', 'warm', 'cool', 'mono'] as const;
export type DisplayLook = typeof DISPLAY_LOOKS[number];

export const LOOK_GRADES: Readonly<Record<DisplayLook, Partial<ColorGrade>>> = {
  film: {},
  punchy: { contrast: 1.25, saturation: 1.15, vignette: 0.2 },
  soft: { contrast: 0.85, saturation: 0.9 },
  warm: { temperature: 0.35 },
  cool: { temperature: -0.35 },
  mono: { contrast: 1.15, saturation: 0, vignette: 0.25 },
};

export function isDisplayLook(value: unknown): value is DisplayLook {
  return (DISPLAY_LOOKS as readonly unknown[]).includes(value);
}

export function isGradeValue(key: string, value: unknown): boolean {
  if (!Object.hasOwn(GRADE_RANGES, key) || typeof value !== 'number') return false;
  const [least, most] = GRADE_RANGES[key as keyof ColorGrade];
  return value >= least && value <= most;
}

/** The grade a picture is given: the look's, with what `view grade` sets over it. Undefined where it changes nothing. */
export function resolveGrade(look: DisplayLook | undefined, authored: Partial<ColorGrade> = {}): ColorGrade | undefined {
  const grade = { ...NEUTRAL_GRADE, ...(look && LOOK_GRADES[look]), ...authored };
  return (Object.keys(NEUTRAL_GRADE) as (keyof ColorGrade)[]).every(key => grade[key] === NEUTRAL_GRADE[key]) ? undefined : Object.freeze(grade);
}

/** The factors a white balance multiplies red, green and blue by. */
export function whiteBalance({ temperature, tint }: ColorGrade): [number, number, number] {
  return [1 + 0.2 * temperature, 1 - 0.2 * tint, 1 - 0.2 * temperature];
}

/**
 * The grade of one pixel of scene-linear light at (`u`, `v`), each 0 to 1 across the picture: white balance,
 * contrast about middle grey, saturation, then vignette.
 */
export function gradeColor(color: readonly [number, number, number], grade: ColorGrade, u = 0.5, v = 0.5): [number, number, number] {
  const luma = (c: readonly number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const balance = whiteBalance(grade), balanced = color.map((value, i) => value * balance[i]);
  const l = Math.max(luma(balanced), 1e-5), spread = 0.18 * (l / 0.18) ** grade.contrast;
  const edge = 1 - grade.vignette * ((u - 0.5) ** 2 + (v - 0.5) ** 2);
  return balanced.map(value => Math.max(spread + (value * spread / l - spread) * grade.saturation, 0) * edge) as [number, number, number];
}

/** Glow about light brighter than `threshold` (scene-linear, before the exposure). */
export interface GlareSettings {
  /** How strong the glow is, 0 (none) to 1. */
  readonly amount: number;
  readonly threshold: number;
}

/** The passes `view pass` names: what a renderer can write beside the picture, scene-linear. */
export const RENDER_PASSES = [
  'depth', 'normal', 'position', 'albedo', 'diffuse-direct', 'diffuse-indirect', 'glossy-direct', 'glossy-indirect',
  'transmission-direct', 'transmission-indirect', 'emission', 'environment', 'ao',
] as const;
export type RenderPass = typeof RENDER_PASSES[number];

export function isRenderPass(value: unknown): value is RenderPass {
  return (RENDER_PASSES as readonly unknown[]).includes(value);
}
