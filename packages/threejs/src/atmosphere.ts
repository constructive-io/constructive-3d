/**
 * The colour of the air, worked out and not painted.
 *
 * Sunlight is followed through an atmosphere of the Earth's size. Air scatters it (Rayleigh: which is why noon is
 * blue and dusk is red), haze scatters it (Mie: which is why there is a glow round the sun) and ozone takes some of
 * the orange out of it (which is why the hour after sunset is blue). The answer for every direction is kept as one
 * small picture, laid out the way an environment map is, so the dome that is seen, the light that falls on a wall and
 * the mirror of a pond all read the same sky. The sun's own colour comes from the same air: white at noon, amber
 * low down, gone below the horizon. So noon, dusk and night cannot disagree between them.
 *
 * It is worked out here on the processor, so that it needs no renderer and can be tested. The scattering
 * coefficients are the Earth's.
 */
import type { Vec3 } from '@constructive-3d/core';

/** What the air is made of, as `world environment nishita` gives it. */
export interface AtmosphereSettings {
  /** How much air there is, as a multiple of the Earth's. More is a deeper blue and a redder dusk. */
  readonly air: number;
  /** How much dust and haze, as a multiple of a clear day's. More is a whiter sky and a wider glow round the sun. */
  readonly dust: number;
  /** How much ozone, as a multiple of the Earth's. */
  readonly ozone: number;
  /** How high the viewer stands, in metres. */
  readonly altitude: number;
  /**
   * The light of the towns around, in the air after dark: how many times a dark sky's own glow it adds to the sky
   * overhead. 0 is open country, 1 a village's edge, 5 a small town, 40 a city, 100 the middle of a great one.
   */
  readonly town?: number;
}

/** The moon, as a sky needs it: where it is and how much of it is lit. */
export interface MoonSettings {
  /** Toward the moon, a unit vector (y is up). */
  readonly direction: Vec3;
  /** Degrees between the sun and the Earth as seen from the moon: 0 at full moon, 180 at new. */
  readonly phase: number;
}

/** The light a scene is lit by at a moment: the sun by day, the moon by night when it is up. */
export interface AtmosphereLight {
  /** Toward the light, a unit vector. By night this is the moon; with no moon up there is no light, and it is straight up. */
  readonly direction: Vec3;
  /** Its colour, the brightest channel 1. */
  readonly color: Vec3;
  /** How strong it is, in the units a scene's sun is given in: about 1.8 at noon. */
  readonly power: number;
  /** The sun's own colour times its strength as it reaches the ground: zero once it has set. */
  readonly sun: Vec3;
  /** 0 by day, 1 in full night. */
  readonly night: number;
  /** 0 by day, 1 once lamps and windows are lit, which is at sunset and well before the stars. */
  readonly lamps: number;
  /** True when the light is the moon. */
  readonly moon: boolean;
  /** What a lux of the night's own light (moon, stars, the glow of the air) is in a scene's units at this moment. */
  readonly gain: number;
}

// The air, in kilometres. Scattering per kilometre at sea level for red, green and blue.
const GROUND = 6360, TOP = 6460;
const RAYLEIGH = [5.802e-3, 13.558e-3, 33.1e-3], RAYLEIGH_HEIGHT = 8;
const MIE = 3.996e-3, MIE_EXTINCTION = 4.4e-3, MIE_HEIGHT = 1.2, MIE_G = 0.8;
const OZONE = [0.65e-3, 1.881e-3, 0.085e-3];
/** The settings of the Earth on a clear day. */
export const clearAir: AtmosphereSettings = { air: 1, dust: 1, ozone: 1, altitude: 0 };
/** Sunlight above the air. With the gain below it makes the noon sun about 1.8 on the ground, as a scene's sun is. */
const SUN = [5.6, 5.5, 5.35];
/** From the model's units to a scene's: its noon sun is 4.9, a scene's is 1.8. */
const UNIT = 1.8 / 4.9;
/** A camera exposes for the ground and lets the sky run bright; this is that, for the sky's own radiance. */
const SKY_GAIN = 2.6;
/**
 * A scene's light is in the units a camera set for daylight gives: the noon sun is 1.8, which is 55,000 lux to the
 * unit. Kept to after dark, a full moon would be a five-millionth of a unit and night would be black, as it is to
 * a camera left at its noon setting. So the light of the sky after sunset is given as an eye or a camera that has
 * followed the dusk down has it: this is how many units a lux is, by the height of the sun in degrees and by how
 * much light the night has of its own (`lux`: the moon's and the stars' on the ground, from `nightLux`).
 *
 * Through the dusk it is the sky's own twilight that sets it (the painted dusk over the true one), and it goes on
 * rising as the twilight goes. What stops it is the night's own light, and sooner the brighter the night: under a
 * full moon at about 1.4, where the moon's quarter of a lux is 0.3, a sixth of the noon sun; with no moon at 14,
 * when the sun is eighteen degrees down and the last twilight has gone. An eye follows the dark only part of the
 * way, so a night with a hundredth of the light is given a tenth of it: starlight is dark beside moonlight, and
 * can still be seen by. The two are put together as two resistances side by side are, so that one gives way to
 * the other with no corner in it.
 *
 * Everything the night has of its own is put through this one number: the moon, the stars, the glow of the air. So
 * they keep their true strengths beside one another at every moment, the moon's light is nothing beside the dusk
 * until the dusk is nearly gone, and no light is switched on. And a night with no moon has more stars in it than
 * one with a moon, as it has.
 */
const GAIN: readonly (readonly [number, number])[] = [[-18, 2.89], [-10.8, 0.08], [-10, -0.23], [-8, -1.08], [-6, -1.83], [-4, -2.41], [-2, -3.11], [0, -3.6], [1, -3.72], [5, -4.23], [10, -4.62], [30, -4.74]];
/** The light a night with no moon has on the ground from the whole of its sky, in lux. */
const STARLIGHT = 0.002;
export function nightGain(sine: number, lux = STARLIGHT): number {
  const degrees = Math.asin(Math.min(1, Math.max(-1, sine))) * 180 / Math.PI;
  let dusk = GAIN[GAIN.length - 1][1];
  if (degrees <= GAIN[0][0]) dusk = GAIN[0][1];
  else for (let i = 1; i < GAIN.length; i++) {
    if (degrees <= GAIN[i][0]) {
      dusk = GAIN[i - 1][1] + (GAIN[i][1] - GAIN[i - 1][1]) * (degrees - GAIN[i - 1][0]) / (GAIN[i][0] - GAIN[i - 1][0]);
      break;
    }
  }
  // As far as the night's own light lets it rise: 1.2 for a full moon above the air, and more by the square root
  // of how much less light there is.
  const most = 10 ** 0.08 * Math.sqrt(moonlight(0) / Math.max(lux, STARLIGHT));
  return 1 / (1 / 10 ** dusk + 1 / most);
}
/**
 * Moonlight is sunlight off grey rock, and comes down through the same air: it is as white as a sun at the same
 * height, a touch cooler. A moonlit night is blue because its sky is, and its shadows are lit by that sky.
 */
const MOON_TINT = [0.94, 0.97, 1];
/**
 * The light of the whole moon above the air, in lux, by its phase angle in degrees. A full moon is a quarter of a
 * lux, a half moon a tenth of that and not a half (the lit ground is rough and shades itself), and a crescent
 * three days old a hundredth.
 */
export function moonlight(phase: number): number {
  const angle = Math.min(180, Math.abs(phase));
  return 10 ** (-0.4 * (-12.73 + 0.026 * angle + 4e-9 * angle ** 4 + 14.18));
}
/** The cool white a dim light is seen as: as bright as white. */
const NIGHT_TINT = [0.92, 1, 1.19];
/** The glow of a night sky with no moon and no town under it (air glow and the stars too faint to see one by one), in lux to the steradian. */
const NIGHT_SKY = 2e-4;

/**
 * A town's lamps light the air over it, and the air sends some of that light back down: the sky of a town is never
 * dark. Two things in the air send it back, and they give a town's sky its two colours.
 *
 * The air itself scatters blue light far more than red: the numbers that make noon blue. Overhead the line of
 * sight is short in it, so what comes back is the lamps' light with its blue kept and most of its red gone on up:
 * the sky over a town is a dull blue and not the amber of its lamps. Lower down the line is longer and each colour
 * nears all it can be, (1 - exp(-depth / sine)) for a colour the air stops `depth` of on the way straight up.
 *
 * The haze that lies low over a town (`TOWN_HAZE` straight up, times the air's dust) sends on every colour alike,
 * and mostly onward: overhead, where it would have to send the light back, it gives `TOWN_BACK` of what it gives
 * along the horizon, where the line of sight is all in it. What it sends is the colour of all a town's lights
 * together, its lamps, its windows and its cars (`TOWN_TINT`, as bright as white: a pale amber), a little redder
 * for the level kilometres it has come (`TOWN_FAR`), and the blue air behind is seen through it. So the warm glow
 * of a town is low: the last few degrees over the horizon are the colour of its lights, eight times as bright as
 * overhead, and thirty degrees up the sky is blue-grey and twice as bright as overhead.
 *
 * Overhead it is as bright as the town is large (`town`, in dark skies). `townSky` is how many times that each
 * colour is at a height, and `townGlow` how bright that is.
 */
const TOWN_TINT = [1.15, 0.975, 0.8];
/** The colour of the lamps of a street, as bright as white: what a cloud close over them sends back. */
const TOWN_LAMPS = [1.29, 0.96, 0.52];
export const TOWN_HAZE = 0.04, TOWN_BACK = 0.3, TOWN_FAR = 15;
const townLit = (sine: number, air: AtmosphereSettings): Vec3 => {
  const haze = Math.exp(-TOWN_HAZE * air.dust / sine), share = TOWN_BACK + (1 - TOWN_BACK) * (1 - sine) ** 2;
  return [0, 1, 2].map(c => TOWN_TINT[c] * ((1 - Math.exp(-RAYLEIGH[c] * RAYLEIGH_HEIGHT * air.air / sine)) * haze
    + (1 - haze) * share * Math.exp(-RAYLEIGH[c] * air.air * TOWN_FAR))) as unknown as Vec3;
};
const luminance = (colour: Vec3): number => 0.2126 * colour[0] + 0.7152 * colour[1] + 0.0722 * colour[2];
export function townSky(sine: number, air: AtmosphereSettings = clearAir): Vec3 {
  const lit = townLit(Math.min(1, Math.max(sine, 0.03)), air), overhead = luminance(townLit(1, air));
  return [lit[0] / overhead, lit[1] / overhead, lit[2] / overhead];
}
export function townGlow(sine: number, air: AtmosphereSettings = clearAir): number {
  return luminance(townSky(sine, air));
}
/**
 * What the air does to the colour of a town's light at a height, with how bright it is taken out: by this a light
 * of any colour sent up into the air comes back bluer overhead and as it was along the horizon. It is what the
 * glow over a scene's own far lights is multiplied by, whose colour is theirs and not `TOWN_TINT`.
 */
export function townAir(sine: number, air: AtmosphereSettings = clearAir): Vec3 {
  const lit = townLit(Math.min(1, Math.max(sine, 0.03)), air), bare: Vec3 = [lit[0] / TOWN_TINT[0], lit[1] / TOWN_TINT[1], lit[2] / TOWN_TINT[2]], bright = luminance(bare);
  return [bare[0] / bright, bare[1] / bright, bare[2] / bright];
}
const triple = (values: readonly number[]): string => `vec3(${values.map(value => value.toExponential(6)).join(', ')})`;
/** `townAir` in clear air, for a shader: `vec3 townAir(float sine)`. */
export const townAirShader = /* glsl */ `
vec3 townAir(float sine) {
  float s = clamp(sine, 0.03, 1.0), haze = exp(-${TOWN_HAZE.toFixed(4)} / s), share = ${TOWN_BACK.toFixed(4)} + ${(1 - TOWN_BACK).toFixed(4)} * (1.0 - s) * (1.0 - s);
  vec3 air = (1.0 - exp(-${triple(RAYLEIGH.map(part => part * RAYLEIGH_HEIGHT))} / s)) * haze + (1.0 - haze) * share * ${triple(RAYLEIGH.map(part => Math.exp(-part * TOWN_FAR)))};
  return air / dot(air, vec3(0.2126, 0.7152, 0.0722));
}
`;
/**
 * How much of a town's sky an eye looking up at it grows used to: a quarter. (All of it, and the stars a town
 * still has would be dull grey points under a dull sky; they are not, they are few and as sharp as ever.)
 */
export const TOWN_SEEN = 0.25;
/** The light on level ground from the whole of a town's sky whose glow overhead is one lux to the steradian, in lux: 5. */
export const TOWN_SKY_LUX = (() => {
  let sum = 0;
  for (let i = 0; i < 400; i++) { const sine = (i + 0.5) / 400; sum += townGlow(sine) * sine / 400; }
  return 2 * Math.PI * sum;
})();

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));
const smoothstep = (a: number, b: number, value: number): number => {
  const t = clamp01((value - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * How much of each colour of sunlight is left after coming through the air to a point `altitude` kilometres up,
 * from a sun whose angle above that point's horizon has the sine `sin`.
 */
export function transmittance(sin: number, air: AtmosphereSettings, altitude = 0.02): Vec3 {
  const r0 = GROUND + altitude, b = r0 * sin, end = -b + Math.sqrt(Math.max(0, b * b - r0 * r0 + TOP * TOP)), steps = 48;
  let ray = 0, mie = 0, ozone = 0;
  for (let i = 0; i < steps; i++) {
    const t = end * (i + 0.5) / steps, h = Math.sqrt(r0 * r0 + t * t + 2 * r0 * t * sin) - GROUND, dt = end / steps;
    ray += Math.exp(-h / RAYLEIGH_HEIGHT) * dt;
    mie += Math.exp(-h / MIE_HEIGHT) * dt;
    ozone += Math.max(0, 1 - Math.abs(h - 25) / 15) * dt;
  }
  ray *= air.air;
  mie *= air.dust;
  ozone *= air.ozone;
  return [0, 1, 2].map(c => Math.exp(-(RAYLEIGH[c] * ray + MIE_EXTINCTION * mie + OZONE[c] * ozone))) as unknown as Vec3;
}

/**
 * The sun as it lights something `altitude` kilometres up, in a scene's units. Height sees over the curve of the
 * Earth, so a cloud is lit after the ground is dark, and redder all the while.
 */
export function sunAt(sin: number, altitude: number, air: AtmosphereSettings = clearAir): Vec3 {
  // Geometry says a cloud goes dark the moment the sun drops below its horizon. Light bent and scattered round the
  // curve of the Earth keeps it glowing for some minutes more, and that afterglow is kept here.
  const dip = Math.sqrt(1 - (GROUND / (GROUND + altitude)) ** 2);
  const through = transmittance(Math.max(sin, -dip + 0.005), air, altitude), up = smoothstep(-dip - 0.05, -dip + 0.02, sin);
  return [SUN[0] * through[0] * up * UNIT, SUN[1] * through[1] * up * UNIT, SUN[2] * through[2] * up * UNIT];
}

/**
 * The moon as it lights something `altitude` kilometres up, in a scene's units, when the sun's height has the sine
 * `sunSine`: its light above the air by its phase, what the air leaves of it, and what a lux is worth at that moment.
 */
export function moonAt(moon: MoonSettings, sunSine: number, altitude: number, air: AtmosphereSettings = clearAir, night = nightLux(moon, air)): Vec3 {
  const lit = moonThrough(moon, altitude, air), lux = moonlight(moon.phase) * nightGain(sunSine, night);
  return [lux * lit[0], lux * lit[1], lux * lit[2]];
}

/** What the air leaves of the moon's light `altitude` kilometres up, by colour: none of it once the moon is under the horizon there. */
function moonThrough(moon: MoonSettings, altitude: number, air: AtmosphereSettings): Vec3 {
  const length = Math.hypot(...moon.direction) || 1, sin = moon.direction[1] / length;
  const dip = Math.sqrt(1 - (GROUND / (GROUND + altitude)) ** 2);
  const through = transmittance(Math.max(sin, -dip + 0.005), air, altitude), up = smoothstep(-dip - 0.035, -dip + 0.03, sin);
  // (As it is seen: an eye in the dark has little colour left, and what it has leans to blue. So a low moon's
  // light, which is as amber as a low sun's, is given with most of that gone, and moonlight is silver.)
  const red = MOON_TINT[0] * through[0], green = MOON_TINT[1] * through[1], blue = MOON_TINT[2] * through[2], grey = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  return [(0.3 * red + 0.7 * grey * NIGHT_TINT[0]) * up, (0.3 * green + 0.7 * grey * NIGHT_TINT[1]) * up, (0.3 * blue + 0.7 * grey * NIGHT_TINT[2]) * up];
}

/**
 * The night's own light on the ground, in lux: the stars' and the air's glow, the moon's when a scene has a
 * moon and it is up, and the glow of the towns around. It is what `nightGain` goes by: an eye under a town's sky
 * is used to more light than one in open country, and sees fewer stars for that as well as for the brighter sky.
 */
/**
 * A cloud over a town is lit from beneath, and is far brighter than the town's clear sky: the lamps' light that
 * goes up and is scattered back by a little air is what the clear sky's glow is, and a cloud sends back most of
 * it. Ten times the glow overhead, which is what is measured of a city under cloud.
 */
export const TOWN_UNDER = 10;
/**
 * The light of the towns around (`town`) on the base of a cloud over them, as bright as the base is seen from
 * beneath where the cloud is thick, in the sky picture's units: nothing by day, and from when the lamps come on
 * the town's glow overhead `TOWN_UNDER` times over, in the lamps' colour. `sine` is the sine of the sun's height.
 */
export function townUnder(sine: number, air: AtmosphereSettings = clearAir, moon?: MoonSettings): Vec3 {
  const town = (air.town ?? 0) * NIGHT_SKY * nightGain(sine, nightLux(moon, air)) * (1 - smoothstep(-0.1, 0.03, sine)) * TOWN_UNDER;
  return [TOWN_LAMPS[0] * town, TOWN_LAMPS[1] * town, TOWN_LAMPS[2] * town];
}

export function nightLux(moon?: MoonSettings, air: AtmosphereSettings = clearAir): number {
  const dark = STARLIGHT + TOWN_SEEN * (air.town ?? 0) * NIGHT_SKY * TOWN_SKY_LUX;
  if (!moon) return dark;
  const lit = moonThrough(moon, 0.02 + air.altitude / 1000, air);
  return dark + moonlight(moon.phase) * (0.2126 * lit[0] + 0.7152 * lit[1] + 0.0722 * lit[2]);
}

/**
 * The light of the moment the sun is at `direction` (a unit vector toward it; y is up). `moon`, when a scene has
 * a place and a time, is the moon of that moment: it is the light once it is stronger than what is left of the sun.
 */
export function atmosphereLight(direction: Vec3, air: AtmosphereSettings = clearAir, moon?: MoonSettings): AtmosphereLight {
  const length = Math.hypot(...direction) || 1, [x, y, z] = [direction[0] / length, direction[1] / length, direction[2] / length];
  const night = 1 - smoothstep(-0.26, -0.06, y), lamps = 1 - smoothstep(-0.1, 0.03, y), gain = nightGain(y, nightLux(moon, air));
  const through = transmittance(Math.max(y, -0.08), air, 0.02 + air.altitude / 1000), up = smoothstep(-0.035, 0.03, y);
  const sun: Vec3 = [SUN[0] * through[0] * up * UNIT, SUN[1] * through[1] * up * UNIT, SUN[2] * through[2] * up * UNIT];
  const power = Math.max(...sun);
  // The moon is the light once the sun is down and has less left than the moon gives: by then either is a
  // hundredth of the dusk the sky still has, and which of them it is cannot be seen to change.
  if (power < 0.02 * UNIT) {
    const lunar = moon ? moonAt(moon, y, 0.02 + air.altitude / 1000, air) : [0, 0, 0], strength = Math.max(...lunar);
    if (moon && strength > power) {
      const ml = Math.hypot(...moon.direction) || 1, my = Math.max(moon.direction[1] / ml, 0.05), mx = moon.direction[0] / ml, mz = moon.direction[2] / ml, flat = Math.hypot(mx, my, mz);
      return { direction: [mx / flat, my / flat, mz / flat], color: [lunar[0] / strength, lunar[1] / strength, lunar[2] / strength], power: strength, sun, night, lamps, moon: true, gain };
    }
    // No moon up: what light there is comes from the whole sky, and nothing casts a shadow.
    if (power <= 0) return { direction: [0, 1, 0], color: [1, 1, 1], power: 0, sun, night, lamps, moon: false, gain };
  }
  // A sun on the horizon still lights from a little above it, so shadows are long and not endless.
  const ly = Math.max(y, 0.05), ll = Math.hypot(x, ly, z) || 1;
  return { direction: [x / ll, ly / ll, z / ll], color: [sun[0] / power, sun[1] / power, sun[2] / power], power, sun, night, lamps, moon: false, gain };
}

/** How far along a ray from `r0` kilometres out, heading with sine `sin` above the horizon, a sphere of `radius` is. */
const sphere = (r0: number, sin: number, radius: number, far: boolean): number => {
  const b = r0 * sin, q = b * b - r0 * r0 + radius * radius;
  if (q < 0) return -1;
  return far ? -b + Math.sqrt(q) : -b - Math.sqrt(q);
};

/** A picture of the sky: `width` by `height` linear RGBA values, laid out as an equirectangular environment map. */
export interface SkyPicture {
  readonly width: number;
  readonly height: number;
  /** Four numbers a pixel, rows from straight down to straight up, columns round from -x through +z. */
  readonly data: Float32Array;
  /** The mean colour of the sky overhead, and at the horizon. */
  readonly zenith: Vec3;
  readonly horizon: Vec3;
}

/**
 * The sky for a sun at `direction`, as a picture. `ground`, when given, is the colour of everything below the
 * horizon; without it the lower half is the dull ground a street actually reflects, under a hazy horizon.
 *
 * The picture has no sun disc in it: the sun is a light of its own, and whoever draws the dome adds the disc.
 */
export function skyPicture(direction: Vec3, air: AtmosphereSettings = clearAir, ground?: Vec3, width = 256, height = 128, moon?: MoonSettings): SkyPicture {
  const length = Math.hypot(...direction) || 1, sunX = direction[0] / length, sunY = direction[1] / length, sunZ = direction[2] / length;
  const eye = GROUND + 0.002 + Math.max(0, air.altitude) / 1000;
  // What a lux of the night's own light is worth at this moment, under this moon.
  const worth = nightGain(sunY, nightLux(moon, air));
  // How much sunlight reaches a point `h` kilometres up where the sun stands `mu` (a cosine) from straight overhead:
  // worked out once for a grid of both, and read from it for every step of every line of sight.
  const HS = 24, MS = 48, MU0 = -0.35, table = new Float32Array(HS * MS * 3);
  for (let hi = 0; hi < HS; hi++) {
    const h = (TOP - GROUND) * (hi / (HS - 1)) ** 2, r = GROUND + h;
    for (let mi = 0; mi < MS; mi++) {
      const mu = MU0 + (1 - MU0) * mi / (MS - 1), at = (hi * MS + mi) * 3;
      // The Earth itself is in the way, softly: its shadow has an edge of bent light.
      const near = sphere(r, mu, GROUND, false);
      if (near > 0) continue;
      const end = sphere(r, mu, TOP, true), steps = 8;
      let ray = 0, mie = 0, ozone = 0;
      for (let i = 0; i < steps; i++) {
        const t = end * (i + 0.5) / steps, hh = Math.sqrt(r * r + t * t + 2 * r * t * mu) - GROUND, dt = end / steps;
        ray += Math.exp(-hh / RAYLEIGH_HEIGHT) * dt;
        mie += Math.exp(-hh / MIE_HEIGHT) * dt;
        ozone += Math.max(0, 1 - Math.abs(hh - 25) / 15) * dt;
      }
      for (let c = 0; c < 3; c++) table[at + c] = Math.exp(-(RAYLEIGH[c] * ray * air.air + MIE_EXTINCTION * mie * air.dust + OZONE[c] * ozone * air.ozone));
    }
  }
  const sunlight = (h: number, mu: number, out: number[]): void => {
    const hf = Math.sqrt(clamp01(h / (TOP - GROUND))) * (HS - 1), mf = clamp01((mu - MU0) / (1 - MU0)) * (MS - 1);
    const h0 = Math.min(HS - 2, Math.floor(hf)), m0 = Math.min(MS - 2, Math.floor(mf)), ht = hf - h0, mt = mf - m0;
    for (let c = 0; c < 3; c++) {
      const a = table[(h0 * MS + m0) * 3 + c], b = table[(h0 * MS + m0 + 1) * 3 + c], d = table[((h0 + 1) * MS + m0) * 3 + c], e = table[((h0 + 1) * MS + m0 + 1) * 3 + c];
      out[c] = (a + (b - a) * mt) * (1 - ht) + (d + (e - d) * mt) * ht;
    }
  };

  const data = new Float32Array(width * height * 4), sun = [0, 0, 0], light = [0, 0, 0];
  // Rows below the horizon repeat the row just under it: what is there is ground, drawn by whoever has one.
  const lowest = Math.max(0, Math.floor(height * (0.5 - 6 / 180)));
  const steps = 22, K = Math.max(3, Math.floor(width / 2) + 1), half = new Float32Array(K * 3);
  // The air lit by one light, the sun or the moon: \`above\` is that light over the air in a scene's units, each
  // colour as a share of the sun's. The sun's pass makes the picture and has the dusk in it; the moon's is added.
  const lit = (sx: number, sy: number, sz: number, above: Vec3 | undefined): void => {
    // After sunset the high air is still lit, and light that has bounced about in it reaches the ground from
    // everywhere. That second-hand light is what makes twilight pink and long instead of grey and short.
    const dusk = 1 - smoothstep(0, 0.22, sy);
    const blue = smoothstep(-0.3, -0.03, sy) * (1 - smoothstep(-0.03, 0.1, sy));
    // What a sky with the sun up or just down has beside what the air scatters: gone by the time the sun is eleven
    // degrees down, where the night's own light is all there is.
    const kept = 0.4 * smoothstep(-0.2, -0.02, sy);
    // The night's own: the glow of the air and of the stars too faint to be seen one by one. It is always there,
    // and is seen when nothing else is. (Brighter low down, where the line of sight is long in the layer that glows.)
    const glow = NIGHT_SKY * worth;
    // And a town's: the light of its lamps in the air over it, from when they come on.
    const town = (air.town ?? 0) * NIGHT_SKY * worth * (1 - smoothstep(-0.1, 0.03, sy));
    // The sky is the same on either side of the light, so half of it is worked out, by how far round from the light
    // a direction is, and each column of the picture reads from that half.
    const sunFlat = Math.hypot(sx, sz), sunTurn = Math.atan2(sz, sx);
    for (let y = lowest; y < height; y++) {
      const el = Math.PI * ((y + 0.5) / height - 0.5), sin = Math.sin(el), cos = Math.cos(el);
      let end = sphere(eye, sin, TOP, true);
      const floor = sphere(eye, sin, GROUND, false);
      if (floor > 0) end = floor;
      const up = Math.max(sin, 0), band = (sin - 0.13) / 0.1, lamps = townSky(up, air);
      for (let k = 0; k < K; k++) {
        // \`along\` is how far the direction leans toward the light's side of the sky.
        const along = cos * Math.cos(Math.PI * k / (K - 1)), mu = along * sunFlat + sin * sy, g = MIE_G;
        const pr = 3 / (16 * Math.PI) * (1 + mu * mu);
        const pm = 3 / (8 * Math.PI) * ((1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * (1 + g * g - 2 * g * mu) ** 1.5);
        let odR = 0, odM = 0, odO = 0;
        light[0] = light[1] = light[2] = 0;
        for (let i = 0; i < steps; i++) {
          // Steps are short near the eye, where the air is thick, and long far away.
          const a = i / steps, b = (i + 1) / steps, t0 = end * a * a, t1 = end * b * b, t = (t0 + t1) / 2, dt = t1 - t0;
          // The point, and how the light stands over it.
          const flat = cos * t, py = eye + sin * t, r = Math.hypot(flat, py), h = r - GROUND;
          const denR = Math.exp(-h / RAYLEIGH_HEIGHT) * air.air, denM = Math.exp(-h / MIE_HEIGHT) * air.dust, denO = Math.max(0, 1 - Math.abs(h - 25) / 15) * air.ozone;
          odR += denR * dt / 2; odM += denM * dt / 2; odO += denO * dt / 2;
          sunlight(Math.max(0, h), (along * t * sunFlat + py * sy) / r, sun);
          const scatterR = denR * (pr + 0.028 + 0.05 * dusk), scatterM = MIE * denM * (pm + 0.02 + 0.03 * dusk);
          for (let c = 0; c < 3; c++) {
            const through = Math.exp(-(RAYLEIGH[c] * odR + MIE_EXTINCTION * odM + OZONE[c] * odO));
            light[c] += through * sun[c] * (RAYLEIGH[c] * scatterR + scatterM) * dt;
          }
          odR += denR * dt / 2; odM += denM * dt / 2; odO += denO * dt / 2;
        }
        if (above) {
          for (let c = 0; c < 3; c++) half[k * 3 + c] = light[c] * SKY_GAIN * above[c];
          continue;
        }
        // Away from the sun, low in the sky: the band of rose that stands opposite a sun just set.
        const rose = blue * Math.max(0, -Math.cos(Math.PI * k / (K - 1))) * Math.exp(-band * band);
        // The blue hour, and what the sky keeps while the sun is near the horizon.
        const dark = kept * (1 - 0.5 * up), hour = blue * (0.5 + 0.5 * up), own = glow * (1 + 0.7 * (1 - up) ** 3);
        half[k * 3] = (light[0] * SUN[0] * SKY_GAIN + 0.01 * dark + 0.03 * hour + 0.15 * rose) * UNIT + 0.9 * own + town * lamps[0];
        half[k * 3 + 1] = (light[1] * SUN[1] * SKY_GAIN + 0.017 * dark + 0.055 * hour + 0.06 * rose) * UNIT + own + town * lamps[1];
        half[k * 3 + 2] = (light[2] * SUN[2] * SKY_GAIN + 0.04 * dark + 0.13 * hour + 0.085 * rose) * UNIT + 1.15 * own + town * lamps[2];
      }
      for (let x = 0; x < width; x++) {
        let turn = Math.abs(((x + 0.5) / width - 0.5) * 2 * Math.PI - sunTurn);
        if (turn > Math.PI) turn = 2 * Math.PI - turn;
        const f = turn / Math.PI * (K - 1), k = Math.min(K - 2, Math.floor(f)), w = f - k, at = (y * width + x) * 4;
        for (let c = 0; c < 3; c++) data[at + c] = (above ? data[at + c] : 0) + half[k * 3 + c] * (1 - w) + half[(k + 1) * 3 + c] * w;
        data[at + 3] = 1;
      }
    }
  };
  lit(sunX, sunY, sunZ, undefined);
  // A moonlit sky is the same air lit by the moon: blue, with a glow round the moon, and a great deal fainter.
  if (moon) {
    const ml = Math.hypot(...moon.direction) || 1, lux = moonlight(moon.phase) * worth;
    if (moon.direction[1] / ml > -0.1 && lux > 1e-7) lit(moon.direction[0] / ml, moon.direction[1] / ml, moon.direction[2] / ml, [lux * MOON_TINT[0], lux * MOON_TINT[1], lux * MOON_TINT[2]]);
  }
  const mean = (row: number): Vec3 => {
    const sum = [0, 0, 0];
    for (let x = 0; x < width; x++) for (let c = 0; c < 3; c++) sum[c] += data[(row * width + x) * 4 + c];
    return [sum[0] / width, sum[1] / width, sum[2] / width];
  };
  const zenith = mean(height - 4), horizon = mean(Math.min(height - 1, Math.ceil(height * (0.5 + 2.5 / 180))));
  // Below the horizon. A ground of its own colour is that colour; otherwise it is the dull ground a street reflects.
  const through = transmittance(Math.max(sunY, -0.08), air, 0.02 + air.altitude / 1000), struck = smoothstep(-0.035, 0.03, sunY) * Math.max(sunY, 0) * 0.32 * UNIT;
  const dull: Vec3 = [(horizon[0] * 0.5 + SUN[0] * through[0] * struck) * 0.22, (horizon[1] * 0.5 + SUN[1] * through[1] * struck) * 0.21, (horizon[2] * 0.5 + SUN[2] * through[2] * struck) * 0.2];
  for (let y = 0; y < height / 2; y++) {
    const sin = Math.sin(Math.PI * ((y + 0.5) / height - 0.5)), down = ground ? 1 : smoothstep(0.02, -0.12, sin), from = Math.max(y, lowest), target = ground ?? dull;
    for (let x = 0; x < width; x++) {
      const at = (y * width + x) * 4, source = (from * width + x) * 4;
      for (let c = 0; c < 3; c++) data[at + c] = data[source + c] + (target[c] - data[source + c]) * down;
      data[at + 3] = 1;
    }
  }
  return { width, height, data, zenith, horizon };
}

/** A level sheet of cloud over the scene, as the sky's picture needs it: what is on it and where that lies. */
export interface CloudSheet {
  /** The sheet's image: four bytes a pixel, the fourth how much cloud there is. */
  readonly image: { readonly width: number; readonly height: number; readonly pixels: ArrayLike<number>; readonly repeat?: unknown };
  /** How high it lies over the eye, in metres. */
  readonly height: number;
  /** Where on the image the point straight overhead is, and how far the image moves for a metre along x and along z. */
  readonly origin: readonly [number, number];
  readonly per: readonly [number, number];
  /** How solid it is drawn, and how solid it is at the horizon, each 0 to 1. */
  readonly opacity: number;
  readonly veil: number;
}

/** An image of cloud, made small: its colour in light (times how much cloud there is) and how much cloud there is. */
const small = new WeakMap<object, { width: number; height: number; data: Float32Array }>();
function reduced(image: CloudSheet['image']): { width: number; height: number; data: Float32Array } {
  let made = small.get(image);
  if (made) return made;
  const step = Math.max(1, Math.ceil(Math.max(image.width, image.height) / 96));
  const width = Math.ceil(image.width / step), height = Math.ceil(image.height / step), data = new Float32Array(width * height * 4);
  for (let y = 0; y < image.height; y++) for (let x = 0; x < image.width; x++) {
    const from = (y * image.width + x) * 4, to = (Math.floor(y / step) * width + Math.floor(x / step)) * 4, amount = image.pixels[from + 3] / 255;
    for (let k = 0; k < 3; k++) data[to + k] += (image.pixels[from + k] / 255) ** 2.2 * amount;
    data[to + 3] += amount;
  }
  // Each small pixel is the mean of a block; the blocks at the far edges can be short of a full one.
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const count = Math.min(step, image.width - x * step) * Math.min(step, image.height - y * step), to = (y * width + x) * 4;
    for (let k = 0; k < 4; k++) data[to + k] /= count;
  }
  small.set(image, made = { width, height, data });
  return made;
}

const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/**
 * The sky's picture with its clouds in it: what a scene under those clouds is lit by, and what its water and its
 * windows mirror. The picture drawn behind the scene has none, since there the clouds are drawn themselves.
 *
 * Each sheet is lit as it is when drawn: by `sun`, the sun as it is up where the cloud is, less where the cloud is
 * thick, and by `above`, the sky over it; and it goes the colour of the horizon with distance. So a sky that is
 * overcast lights the street under it grey. The numbers are those of the renderer's cloud, without its fine billows.
 */
/** How bright a cloud is as a light on the scene, against how bright it is drawn. */
const CLOUD_LIGHT = 0.4;

export function cloudedPicture(picture: SkyPicture, sheets: readonly CloudSheet[], direction: Vec3, sun: Vec3, above: Vec3): Float32Array {
  const { width, height } = picture, data = Float32Array.from(picture.data);
  if (!sheets.length) return data;
  const length = Math.hypot(...direction) || 1, low = Math.min(1, Math.max(0, 1 - direction[1] / length * 3.2));
  const hazeRow = Math.min(height - 1, Math.floor((Math.asin(0.02) / Math.PI + 0.5) * height));
  const TAPS = [[-0.25, -1 / 3], [0.25, 0], [-0.25, 1 / 3], [0.25, -1 / 3], [-0.25, 0], [0.25, 1 / 3]];
  for (let j = Math.floor(height / 2); j < height; j++) {
    for (let i = 0; i < width; i++) {
      const at = (j * width + i) * 4, haze = (hazeRow * width + i) * 4;
      for (const sheet of sheets) {
        const image = reduced(sheet.image), wrap = sheet.image.repeat === true;
        // A pixel of the picture is some degrees of sky, and near the horizon that is miles of cloud: several lines of sight are tried.
        let red = 0, green = 0, blue = 0, solid = 0;
        for (const [du, dv] of TAPS) {
          const azimuth = ((i + 0.5 + du) / width - 0.5) * 2 * Math.PI, elevation = ((j + 0.5 + dv) / height - 0.5) * Math.PI, up = Math.sin(elevation);
          if (up < 0.012 || sheet.height <= 0) continue;
          const far = sheet.height / up, reach = far * Math.cos(elevation);
          let u = sheet.origin[0] + Math.cos(azimuth) * reach * sheet.per[0], v = sheet.origin[1] + Math.sin(azimuth) * reach * sheet.per[1];
          if (wrap) { u -= Math.floor(u); v -= Math.floor(v); }
          const veil = sheet.veil * (1 - smooth(0.012, 0.09, up));
          let amount = 0, own = [1, 1, 1];
          if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
            const x = Math.min(image.width - 1, Math.floor(u * image.width)), y = Math.min(image.height - 1, Math.floor(v * image.height)), from = (y * image.width + x) * 4;
            amount = image.data[from + 3];
            if (amount > 0) own = [image.data[from] / amount, image.data[from + 1] / amount, image.data[from + 2] / amount];
          }
          const tau = amount * 5, through = 1 / (1 + tau * 0.55), lit = through * (1 - 0.45 * amount) * (1 - low) + Math.exp(-amount * 2.3) * low;
          const clear = Math.exp(-far / 60000), cover = Math.min(1, (1 - Math.exp(-tau * 1.4)) * smooth(0.012, 0.06, up) + veil) * sheet.opacity;
          // On the screen a cloud is drawn as white as the eye expects it, which is brighter than it is beside the
          // ground under the same sun. As a light on the scene it is what it is: a white thing in that sun sends
          // back a third of what falls on it toward any one eye. Left as drawn, a fair sky would out-shine the sun,
          // and nothing under it would cast a shadow worth the name.
          const tint = (k: number): number => (sun[k] * 0.8 * (0.22 + 0.78 * lit) + above[k] * (0.7 + 0.5 * through)) * (0.15 + 0.85 * own[k]) * CLOUD_LIGHT;
          red += (data[haze] * (1 - clear) + tint(0) * clear) * cover;
          green += (data[haze + 1] * (1 - clear) + tint(1) * clear) * cover;
          blue += (data[haze + 2] * (1 - clear) + tint(2) * clear) * cover;
          solid += cover;
        }
        const share = solid / TAPS.length;
        if (share <= 0) continue;
        data[at] = data[at] * (1 - share) + red / TAPS.length;
        data[at + 1] = data[at + 1] * (1 - share) + green / TAPS.length;
        data[at + 2] = data[at + 2] * (1 - share) + blue / TAPS.length;
      }
    }
  }
  return data;
}
