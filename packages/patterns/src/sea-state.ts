import type { Wave } from './water-kinds.js';

/** What a wind raises on water: its trains of waves, how rough its ripples are and how much it breaks, and the sea's own numbers. */
export interface SeaState {
  readonly waves: readonly Wave[];
  /** How rough the ripples are, 0 to 1. */
  readonly chop: number;
  /** How much the crests break into foam, 0 to 1. */
  readonly foam: number;
  /** The significant wave height: the mean height, trough to crest, of the highest third of the waves. */
  readonly height: number;
  /** The period of the waves that carry the most energy, in seconds, and their length from crest to crest. */
  readonly period: number;
  readonly length: number;
}

const g = 9.81;
/** How far off the wind each train runs, in degrees: the long waves near it, the short ones well to either side. */
const off = [-6, 11, -24, 33, -47, 58, -66, 72];
/** Each train's frequency, in peak frequencies. Most of a sea's energy lies between just under its peak and three times it. */
const steps = [0.86, 1, 1.22, 1.55, 2.0, 2.6, 3.4, 4.4];

/**
 * The sea a steady wind raises: how fast it blows, in metres a second, over how many metres of water (`fetch`; 0 is
 * open sea, where the wind has blown long and far enough for the waves to stop growing), toward a compass bearing.
 *
 * Open sea is the spectrum of Pierson and Moskowitz (1964): how much energy the waves of each frequency carry,
 * S(w) = a g^2 w^-5 exp(-1.25 (wp / w)^4), with a = 0.0081 and the peak at wp = 0.877 g / U. Water the wind has
 * crossed only so far has shorter, steeper waves, with their energy gathered about the peak (JONSWAP, Hasselmann and
 * others 1973): wp = 22 (g / U) (g F / U^2)^-0.33, a = 0.076 (g F / U^2)^-0.22, and the peak 3.3 times as high.
 *
 * The spectrum is cut into bands, and each band is one train of waves with the band's energy: its amplitude is
 * the square root of twice the band's energy, and its length is what deep water gives its frequency, 2 pi g / w^2.
 * Ripples roughen with the wind as Cox and Munk (1954) measured from the sun's glitter (mean square slope
 * 0.003 + 0.00512 U), and crests break as Monahan and O'Muircheartaigh (1980) counted whitecaps (3.84e-6 U^3.41 of
 * the surface).
 */
export function seaState(speed: number, fetch = 0, toward = 0, trains = 6): SeaState {
  const U = Math.max(speed, 0.1), full = 0.877 * g / U;
  let peak = full, alpha = 0.0081, gamma = 1;
  if (fetch > 0) {
    const far = g * fetch / (U * U), young = 22 * (g / U) * far ** -0.33;
    // Water never has more sea on it than the wind could raise with all the room there is.
    if (young > full) { peak = young; alpha = 0.076 * far ** -0.22; gamma = 3.3; }
  }
  const energy = (w: number): number => {
    const sigma = w <= peak ? 0.07 : 0.09, lift = gamma ** Math.exp(-((w - peak) ** 2) / (2 * sigma * sigma * peak * peak));
    return alpha * g * g * w ** -5 * Math.exp(-1.25 * (peak / w) ** 4) * lift;
  };
  const count = Math.min(steps.length, Math.max(1, Math.round(trains)));
  const waves: Wave[] = [];
  let total = 0;
  for (let i = 0; i < count; i++) {
    const w = steps[i] * peak, low = i === 0 ? 0.72 * peak : Math.sqrt(steps[i - 1] * steps[i]) * peak, high = i === count - 1 ? w * 1.3 : Math.sqrt(steps[i] * steps[i + 1]) * peak;
    // The band's energy, by Simpson's rule.
    const band = (high - low) / 6 * (energy(low) + 4 * energy((low + high) / 2) + energy(high)), amplitude = Math.sqrt(2 * band);
    total += band;
    waves.push({ length: +(2 * Math.PI * g / (w * w)).toFixed(3), height: +amplitude.toFixed(4), toward: +((((toward + off[i]) % 360) + 360) % 360).toFixed(1), ...(i < 2 && { steep: 0.6 }) });
  }
  const caps = 3.84e-6 * U ** 3.41;
  return {
    waves, chop: +Math.min(1, Math.max(0.05, (0.003 + 0.00512 * U) / 0.054)).toFixed(3), foam: U < 3.5 ? 0 : +Math.min(1, Math.sqrt(caps / 0.04)).toFixed(3),
    height: +(4 * Math.sqrt(total)).toFixed(3), period: +(2 * Math.PI / peak).toFixed(3), length: +(2 * Math.PI * g / (peak * peak)).toFixed(3),
  };
}
