import { type EnvironmentSettings, fail, type GeoOrigin, type MoonSnapshot, type SourceLocation, type SunSnapshot, type Vec3, type WorldSettings, type WorldSnapshot } from './types.js';

const WGS84_A = 6378137;
const WGS84_F = 1 / 298.257223563;
const WGS84_E2 = WGS84_F * (2 - WGS84_F);
const DEG = Math.PI / 180;
const DAY_MS = 86400000;

type Ecef = readonly [number, number, number];

function toEcef(lat: number, lon: number, height: number): Ecef {
  const phi = lat * DEG, lambda = lon * DEG;
  const sinPhi = Math.sin(phi), cosPhi = Math.cos(phi);
  const n = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinPhi * sinPhi);
  return [(n + height) * cosPhi * Math.cos(lambda), (n + height) * cosPhi * Math.sin(lambda), (n * (1 - WGS84_E2) + height) * sinPhi];
}

function fromEcef([x, y, z]: Ecef): GeoOrigin {
  const lon = Math.atan2(y, x);
  const p = Math.hypot(x, y);
  let phi = Math.atan2(z, p * (1 - WGS84_E2));
  let height = 0;
  for (let i = 0; i < 8; i++) {
    const sinPhi = Math.sin(phi);
    const n = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinPhi * sinPhi);
    height = p / Math.cos(phi) - n;
    phi = Math.atan2(z, p * (1 - WGS84_E2 * n / (n + height)));
  }
  return { lat: phi / DEG, lon: lon / DEG, elevation: height };
}

/** WGS84 latitude/longitude/ellipsoid height to scene metres: +X east, +Y up, -Z north of `origin`. */
export function geodeticToScene(origin: GeoOrigin, lat: number, lon: number, elevation = origin.elevation): Vec3 {
  const [x0, y0, z0] = toEcef(origin.lat, origin.lon, origin.elevation);
  const [x, y, z] = toEcef(lat, lon, elevation);
  const dx = x - x0, dy = y - y0, dz = z - z0;
  const phi = origin.lat * DEG, lambda = origin.lon * DEG;
  const sinPhi = Math.sin(phi), cosPhi = Math.cos(phi), sinLambda = Math.sin(lambda), cosLambda = Math.cos(lambda);
  const east = -sinLambda * dx + cosLambda * dy;
  const north = -sinPhi * cosLambda * dx - sinPhi * sinLambda * dy + cosPhi * dz;
  const up = cosPhi * cosLambda * dx + cosPhi * sinLambda * dy + sinPhi * dz;
  return [east, up, north === 0 ? 0 : -north];
}

/** Inverse of {@link geodeticToScene}. */
export function sceneToGeodetic(origin: GeoOrigin, [x, y, z]: Vec3): GeoOrigin {
  const east = x, up = y, north = -z;
  const phi = origin.lat * DEG, lambda = origin.lon * DEG;
  const sinPhi = Math.sin(phi), cosPhi = Math.cos(phi), sinLambda = Math.sin(lambda), cosLambda = Math.cos(lambda);
  const [x0, y0, z0] = toEcef(origin.lat, origin.lon, origin.elevation);
  return fromEcef([
    x0 - sinLambda * east - sinPhi * cosLambda * north + cosPhi * cosLambda * up,
    y0 + cosLambda * east - sinPhi * sinLambda * north + cosPhi * sinLambda * up,
    z0 + cosPhi * north + sinPhi * up,
  ]);
}

const sinD = (degrees: number) => Math.sin(degrees * DEG);
const cosD = (degrees: number) => Math.cos(degrees * DEG);
const mod = (value: number, n: number) => ((value % n) + n) % n;

function refraction(elevation: number): number {
  if (elevation > 85) return 0;
  const t = Math.tan(elevation * DEG);
  const arcseconds = elevation > 5 ? 58.1 / t - 0.07 / t ** 3 + 0.000086 / t ** 5
    : elevation > -0.575 ? 1735 + elevation * (-518.2 + elevation * (103.4 + elevation * (-12.79 + elevation * 0.711)))
      : -20.772 / t;
  return arcseconds / 3600;
}

/** NOAA solar position: azimuth clockwise from north and apparent elevation (with refraction), in degrees. */
export function solarPosition(epochMs: number, lat: number, lon: number): SunSnapshot {
  const t = centuries(epochMs);
  const l0 = mod(280.46646 + t * (36000.76983 + t * 0.0003032), 360);
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const c = sinD(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) + sinD(2 * m) * (0.019993 - 0.000101 * t)
    + sinD(3 * m) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const lambda = l0 + c - 0.00569 - 0.00478 * sinD(omega);
  const obliquity = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * cosD(omega);
  const declination = Math.asin(sinD(obliquity) * sinD(lambda)) / DEG;
  const y = Math.tan(obliquity / 2 * DEG) ** 2;
  const equationOfTime = 4 / DEG * (y * sinD(2 * l0) - 2 * e * sinD(m) + 4 * e * y * sinD(m) * cosD(2 * l0)
    - 0.5 * y * y * sinD(4 * l0) - 1.25 * e * e * sinD(2 * m));
  const solarMinutes = mod(mod(epochMs, DAY_MS) / 60000 + equationOfTime + 4 * lon, 1440);
  const hourAngle = solarMinutes / 4 < 0 ? solarMinutes / 4 + 180 : solarMinutes / 4 - 180;
  const cosZenith = Math.min(1, Math.max(-1, sinD(lat) * sinD(declination) + cosD(lat) * cosD(declination) * cosD(hourAngle)));
  const geometric = 90 - Math.acos(cosZenith) / DEG;
  const azimuth = mod(Math.atan2(sinD(hourAngle), cosD(hourAngle) * sinD(lat) - Math.tan(declination * DEG) * cosD(lat)) / DEG + 180, 360);
  const elevation = geometric + refraction(geometric);
  const horizontal = cosD(elevation);
  return { azimuth, elevation, direction: [horizontal * sinD(azimuth), sinD(elevation), -horizontal * cosD(azimuth)] };
}

/** Julian centuries from noon on 1 January 2000. */
const centuries = (epochMs: number) => (epochMs / DAY_MS + 2440587.5 - 2451545) / 36525;

/**
 * Local sidereal time in degrees: the right ascension that is on the meridian of longitude `lon` (east positive).
 * A star's hour angle is this less its right ascension, so this one number turns the whole sky.
 */
export function siderealTime(epochMs: number, lon: number): number {
  const t = centuries(epochMs);
  return mod(280.46061837 + 360.98564736629 * t * 36525 + 0.000387933 * t * t + lon, 360);
}

/**
 * Where something on the celestial sphere is in a scene: a unit vector (+X east, +Y up, -Z north) for a right
 * ascension and declination in degrees, at latitude `lat` when the local sidereal time is `sidereal`. No
 * refraction: that is for whoever draws it low down.
 */
export function celestialToScene(rightAscension: number, declination: number, lat: number, sidereal: number): Vec3 {
  const hour = sidereal - rightAscension, flat = cosD(declination);
  const east = -flat * sinD(hour), north = cosD(lat) * sinD(declination) - sinD(lat) * flat * cosD(hour);
  return [east, sinD(lat) * sinD(declination) + cosD(lat) * flat * cosD(hour), -north];
}

/**
 * The moon, by the low-precision series of the Astronomical Almanac: within a third of a degree in longitude and
 * a fifth in latitude, which is less than its own width. Its place is as seen from `lat`, `lon` and not from the
 * centre of the Earth (the two differ by up to a degree, twice the moon's width), with refraction.
 */
export function lunarPosition(epochMs: number, lat: number, lon: number): MoonSnapshot {
  const t = centuries(epochMs);
  const longitude = 218.32 + 481267.881 * t + 6.29 * sinD(135.0 + 477198.87 * t) - 1.27 * sinD(259.3 - 413335.36 * t)
    + 0.66 * sinD(235.7 + 890534.22 * t) + 0.21 * sinD(269.9 + 954397.74 * t) - 0.19 * sinD(357.5 + 35999.05 * t)
    - 0.11 * sinD(186.5 + 966404.03 * t);
  const latitude = 5.13 * sinD(93.3 + 483202.02 * t) + 0.28 * sinD(228.2 + 960400.89 * t) - 0.28 * sinD(318.3 + 6003.15 * t)
    - 0.17 * sinD(217.6 - 407332.21 * t);
  const parallax = 0.9508 + 0.0518 * cosD(135.0 + 477198.87 * t) + 0.0095 * cosD(259.3 - 413335.36 * t)
    + 0.0078 * cosD(235.7 + 890534.22 * t) + 0.0028 * cosD(269.9 + 954397.74 * t);
  const distance = 6378.14 / sinD(parallax);
  // From the ecliptic to the equator, then to the horizon of the place.
  const obliquity = 23.4393 - 0.013 * t;
  const x = cosD(latitude) * cosD(longitude), y = cosD(obliquity) * cosD(latitude) * sinD(longitude) - sinD(obliquity) * sinD(latitude);
  const z = sinD(obliquity) * cosD(latitude) * sinD(longitude) + cosD(obliquity) * sinD(latitude);
  const [east, up, south] = celestialToScene(Math.atan2(y, x) / DEG, Math.asin(z) / DEG, lat, siderealTime(epochMs, lon));
  const azimuth = mod(Math.atan2(east, -south) / DEG, 360), centred = Math.asin(Math.min(1, Math.max(-1, up))) / DEG;
  // Seen from the Earth's surface the moon stands lower than from its centre, most of all at the horizon.
  const geometric = centred - Math.asin(sinD(parallax) * cosD(centred)) / DEG;
  const elevation = geometric + refraction(geometric), horizontal = cosD(elevation);
  // How far round from the sun it is, and so how much of its lit half is turned to the Earth.
  const m = 357.52911 + t * 35999.05029, sun = mod(280.46646 + t * 36000.76983 + 1.914602 * sinD(m) + 0.019993 * sinD(2 * m), 360);
  const elongation = Math.acos(Math.min(1, Math.max(-1, cosD(latitude) * cosD(longitude - sun)))) / DEG;
  const phase = Math.atan2(149597870.7 * sinD(elongation), distance - 149597870.7 * cosD(elongation)) / DEG;
  return {
    azimuth, elevation, direction: [horizontal * sinD(azimuth), sinD(elevation), -horizontal * cosD(azimuth)],
    phase, illuminated: (1 + cosD(phase)) / 2, distance,
  };
}

/**
 * Where the sun stands, in degrees above the horizon, as the first of the lamps that come on at dusk begins to
 * come on, and as the last of them is fully lit. A street's lamps are switched by how dark it is: a few minutes
 * after sunset, with the sky still bright. At dawn it is the same the other way round.
 */
export const LAMPS_ON: readonly [number, number] = [-1, -5.5];
/**
 * A lamp does not come on at once: it warms up, over as long as the sun takes to go down this many degrees (a
 * quarter of an hour: a street's lamps are slow to their full light). And the lamps of a street do not all begin together, since each is switched by its own eye: each
 * begins at its own moment between the first and the last that leaves it time to warm (`lampChance`).
 */
export const LAMPS_WARM = 2.5;
/** Lamps nearer each other than this, in units, begin at nearly the same moment: the two lanterns of one post do, and a lantern and its own light. */
export const LAMP_APART = 12;

/**
 * How far on a lamp that comes on at dusk is, for a sun so many degrees above the horizon: 0 by day, 1 at night.
 * `chance` (0 to 1) is whether it is among the first of its street to begin or the last; the middle, if not said.
 */
export function lampsOn(elevation: number, chance = 0.5): number {
  const begins = LAMPS_ON[0] - Math.min(1, Math.max(0, chance)) * (LAMPS_ON[0] - LAMPS_ON[1] - LAMPS_WARM);
  const x = Math.min(1, Math.max(0, (begins - elevation) / LAMPS_WARM));
  return x * x * (3 - 2 * x);
}

/**
 * How the lamp at a place on the ground is unlike its fellows, for a lamp that says how far lamps differ (`vary`,
 * 0 to 1): how many times as bright, and what its colour is multiplied by. At `vary` 1 a lamp is from half to one
 * and a half times as bright, and as much warmer or cooler as an old lamp is than a new one (a seventh more red
 * and a quarter less blue, or the other way); at 0.1, the tenth of that, which is what is seen down a real street.
 * The same for the same place every time, and all the lights of one lantern (they stand at one place) are varied alike.
 */
export function lampVaried(x: number, z: number, vary: number): readonly [number, readonly [number, number, number]] {
  const amount = Math.min(1, Math.max(0, vary));
  const bright = lampChance(x + 37.7, z - 91.3) * 2 - 1, warm = lampChance(z + 53.1, x + 11.9) * 2 - 1;
  return [1 + 0.5 * amount * bright, [1 + 0.14 * amount * warm, 1, 1 - 0.25 * amount * warm]];
}

/** A whole number for each crossing of a grid, 0 to 1, as unlike its neighbours' as chance: the same in a shader, which has no better arithmetic than this. */
const lampLattice = (i: number, j: number): number => {
  const mod = (a: number, b: number) => a - b * Math.floor(a / b);
  return mod(i * 5 + j * 11 + mod(i * j, 7) * 3, 17) / 16;
};

/**
 * Whether the lamp at a place on the ground is among the first to come on or the last (0 to 1): the same for the
 * same place every time, nearly the same for places within a few units of each other, and unlike from one lamp
 * post to the next.
 */
export function lampChance(x: number, z: number): number {
  const px = x / LAMP_APART, pz = z / LAMP_APART, i = Math.floor(px), j = Math.floor(pz);
  const fx = px - i, fz = pz - j, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const near = lampLattice(i, j) + (lampLattice(i + 1, j) - lampLattice(i, j)) * sx, far = lampLattice(i, j + 1) + (lampLattice(i + 1, j + 1) - lampLattice(i, j + 1)) * sx;
  return near + (far - near) * sz;
}

/** 0 at night (sun 6 degrees or more below the horizon), 1 in daylight (6 degrees or more above), smooth between. */
export function daylight(elevation: number): number {
  const x = Math.min(1, Math.max(0, (elevation + 6) / 12));
  return x * x * (3 - 2 * x);
}

const isoPattern = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/;

export function parseDatetime(text: string, source?: SourceLocation): number {
  const match = isoPattern.exec(text);
  const [year, month, day, hour, minute, second] = match ? match.slice(1, 7).map(Number) : [];
  const calendar = match ? new Date(Date.UTC(year, month - 1, day)) : undefined;
  const valid = calendar && calendar.getUTCFullYear() === year && calendar.getUTCMonth() === month - 1
    && calendar.getUTCDate() === day && hour < 24 && minute < 60 && (Number.isNaN(second) || second < 60);
  const ms = valid ? Date.parse(text) : NaN;
  if (!Number.isFinite(ms)) fail('invalid-datetime', 'Expected an ISO 8601 date-time with Z or a UTC offset, got ' + JSON.stringify(text), source);
  return ms;
}

export function checkTimezone(name: string, source?: SourceLocation): void {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: name });
  } catch {
    fail('invalid-timezone', 'Unknown IANA time zone: ' + name, source);
  }
}

export function checkOrigin(origin: GeoOrigin, source?: SourceLocation): void {
  if (!(Math.abs(origin.lat) <= 90) || !(Math.abs(origin.lon) <= 180) || !Number.isFinite(origin.elevation)) {
    fail('invalid-origin', 'Expected latitude in [-90, 90], longitude in [-180, 180] and a finite elevation', source);
  }
}

export function worldSnapshot(world: WorldSettings, time: number): WorldSnapshot {
  const { origin, datetime, timezone, timescale, sky, skyLighting = false, sun: sunLight, skyLightIntensity = 1, sunIntensity = 1, haze, wet, wetMirror, rain, environment } = world;
  const epochMs = datetime === undefined ? undefined : parseDatetime(datetime) + time * 1000 * timescale;
  const sun = origin && epochMs !== undefined ? solarPosition(epochMs, origin.lat, origin.lon)
    : environment?.kind === 'nishita' ? environmentSun(environment.elevation, environment.rotation) : undefined;
  return {
    ...(origin && { origin }), ...(timezone && { timezone }),
    ...(epochMs !== undefined && { time: new Date(epochMs).toISOString(), epochMs }),
    ...(sun && { sun }),
    ...(origin && epochMs !== undefined && { moon: lunarPosition(epochMs, origin.lat, origin.lon), sidereal: siderealTime(epochMs, origin.lon) }),
    daylight: sun ? daylight(sun.elevation) : 1, sky, skyLighting, sunLight, skyLightIntensity, sunIntensity,
    ...(haze && { haze }),
    ...(wet !== undefined && wet > 0 && { wet }),
    ...(((wet ?? 0) > 0 || (rain ?? 0) > 0) && wetMirror !== undefined && { wetMirror }),
    ...(rain !== undefined && rain > 0 && { rain }),
    ...(environment && { environment }),
  };
}

function environmentSun(elevation: number, azimuth: number): SunSnapshot {
  const alt = elevation * DEG, bearing = azimuth * DEG;
  return { elevation, azimuth, direction: [Math.cos(alt) * Math.sin(bearing), Math.sin(alt), -Math.cos(alt) * Math.cos(bearing)] };
}

export function checkEnvironment(env: EnvironmentSettings, source?: SourceLocation): void {
  if (env && Number.isFinite(env.intensity) && env.intensity >= 0 && Number.isFinite(env.rotation)) {
    if (env.kind === 'hdr' && typeof env.asset === 'string') {
      if (/^https?:\/\//i.test(env.asset)) {
        if (/^https?:\/\/[^/?#]+\/[^?#]*\.(hdr|exr)(?:[?#].*)?$/i.test(env.asset)) return;
      } else if ((!/^[a-z][a-z\d+.-]*:/i.test(env.asset) || /^[a-z]:[\\/]/i.test(env.asset))
        && !env.asset.startsWith('//') && /\.(hdr|exr)$/i.test(env.asset)) return;
    }
    const inRange = (value: number, max: number) => Number.isFinite(value) && value >= 0 && value <= max;
    if (env.kind === 'nishita' && inRange(env.elevation, 90) && inRange(env.altitude, 60000)
      && [env.air, env.dust, env.ozone].every(value => inRange(value, 10)) && (env.town === undefined || inRange(env.town, 1000))
      && (env.ground === undefined || Array.isArray(env.ground) && env.ground.length === 3
        && env.ground.every(value => inRange(value, 1)))) return;
  }
  fail('invalid-operands', 'Invalid world environment settings', source);
}

export function checkWorld(world: WorldSettings, source?: SourceLocation): void {
  if (world.origin) checkOrigin(world.origin, source);
  if (world.datetime !== undefined) {
    if (!world.origin) fail('world-origin-required', 'world datetime requires world origin', source);
    parseDatetime(world.datetime, source);
  }
  if (world.timezone !== undefined) checkTimezone(world.timezone, source);
  if (!Number.isFinite(world.timescale)) fail('non-finite', 'world timescale must be finite', source);
  for (const key of ['skyLightIntensity', 'sunIntensity'] as const) {
    const value = world[key];
    if (value !== undefined && !(Number.isFinite(value) && value >= 0)) fail('invalid-operands', 'world ' + key + ' must be >= 0', source);
  }
  if (world.haze !== undefined) {
    const { density, color, anisotropy, height, patches, banks, wisps } = world.haze;
    if (!(density >= 0 && height >= 0 && anisotropy > -1 && anisotropy < 1 && Array.isArray(color) && color.length === 3
      && color.every(v => Number.isFinite(v) && v >= 0) && Number.isFinite(density) && Number.isFinite(height))) {
      fail('invalid-operands', 'world haze needs density >= 0, height >= 0, anisotropy in (-1, 1) and color >= 0', source);
    }
    if (patches !== undefined && !(patches >= 0 && patches <= 1)) fail('invalid-operands', 'world haze patches must be from 0 to 1', source);
    if (banks !== undefined && !(banks >= 0 && banks <= 1)) fail('invalid-operands', 'world haze banks must be from 0 to 1', source);
    if (wisps !== undefined && !(wisps >= 0 && wisps <= 1)) fail('invalid-operands', 'world haze wisps must be from 0 to 1', source);
  }
  if (world.wet !== undefined && !(world.wet >= 0 && world.wet <= 1)) fail('invalid-operands', 'world wet must be from 0 to 1', source);
  if (world.wetMirror !== undefined && !Number.isFinite(world.wetMirror)) fail('invalid-operands', 'world wet mirror needs a height, or off', source);
  if (world.rain !== undefined && !(world.rain >= 0 && world.rain <= 1)) fail('invalid-operands', 'world rain must be from 0 to 1', source);
  if (typeof world.sky !== 'boolean' || typeof world.sun !== 'boolean') fail('invalid-operands', 'world sky and sun must be on or off', source);
  if (world.skyLighting !== undefined && typeof world.skyLighting !== 'boolean') fail('invalid-operands', 'world sky lighting must be on or off', source);
  if (world.environment !== undefined) checkEnvironment(world.environment, source);
}
