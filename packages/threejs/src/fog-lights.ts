const glsl = (value: number): string => Number.isInteger(value) ? value + '.0' : String(value);

/**
 * The side of a square of the map of a town's light for its fog, in scene units, and the most squares that map has
 * each way. Twelve is less than a street is wide with its yards: a road with lamps along it is a line on the map.
 */
export const FOG_FINE = 12, FOG_MOST = 1024;
/**
 * Fog turns light aside and takes almost none of it, and most of what it turns goes on nearly the way it was
 * going: this much of it, for each time it is turned (the mean cosine for drops of fog). So a town's light is not
 * lost in the fog over it. It soaks up through the fog, spreading as it goes, and nearly all of it comes out of the
 * top: of the light that goes into a sheet of fog of optical depth t, `1 / (1 + FOG_SOAK t)` comes out the far side.
 */
export const FOG_FORWARD = 0.85, FOG_SOAK = 0.75 * (1 - FOG_FORWARD);
/**
 * Of the light going up through a place in the fog, for each unit of it to the unit of area (as the map has it:
 * so much to the steradian, straight up), what the fog there sends the eye to the steradian, looking level. A
 * thick fog over a town is a sheet that glows: all the town's light that goes up comes out of its top, spread
 * every way, and a sheet that glows so is brightest from straight over it and four tenths as bright seen from
 * its edge (`FOG_LEAN`). The two together give the town's light back whole: this much level, and two and a half
 * times it straight down.
 */
export const FOG_SENDS = 0.5;
/**
 * And it sends more the way the light is going, which is up: the light of a town soaking up through its fog is
 * seen at its brightest from over it, looking down against it. Beside what goes level, `1 + FOG_LEAN` times the
 * sine of how steeply the eye looks down.
 */
export const FOG_LEAN = 1.5;
/** A place in the fog is never taken as nearer a town's lights than this: they stand on poles and in windows, over a street that is itself as wide. */
export const FOG_LOW = 12;
/** A line of sight through the fog is looked at in this many places, each with as much of what the eye sees of the fog as the next. */
export const FOG_PLACES = 6;
/**
 * From what density a scene's haze is a fog that the town lights street by street, and where it is wholly that:
 * from where the eye sees a few hundred metres into it, less than a district is wide. (Falling rain is thinner.)
 * Thinner, it is air: the town's light in it is the glows', a town's whole sky seen from far off.
 */
export const FOG_FROM: readonly [number, number] = [1.5e-3, 4e-3];
/**
 * The light that comes up to a place in the fog has spread as it came: from as far round as the place is over the
 * lights (`h`), mostly, and some from further. It is read from the map twice, at the levels whose squares are this
 * many `h` across, for these shares of it.
 */
export const FOG_WIDE: readonly { readonly across: number; readonly share: number }[] = [{ across: 2, share: 0.65 }, { across: 8, share: 0.35 }];

/** How far a haze of this density is a fog lit street by street: 0 for air, 1 for fog (`FOG_FROM`). */
export function fogShare(density: number): number {
  const t = Math.min(Math.max((density - FOG_FROM[0]) / (FOG_FROM[1] - FOG_FROM[0]), 0), 1);
  return t * t * (3 - 2 * t);
}

/**
 * The town's plan in its fog is what an eye over the fog sees. An eye in the fog sees no plan: it is in the light
 * of the lamps round it, and the fog over the far end of its street and over its head is lit as the town's glows
 * light it (`domeGlow`). So the map is for an eye over the fog, from this many of the heights the fog thins over
 * (wholly from the second), and the glows for one in it; between the two, a part of each.
 */
export const FOG_OVER: readonly [number, number] = [1.2, 3];

/** How far an eye at a height is over a fog that thins by e in each `high`: 0 in it, 1 over it. A haze that is the same at every height has no over. */
export function fogOver(eye: number, high: number): number {
  if (!(high > 0)) return 0;
  const t = Math.min(Math.max((eye / high - FOG_OVER[0]) / (FOG_OVER[1] - FOG_OVER[0]), 0), 1);
  return t * t * (3 - 2 * t);
}

/** A light for the map: where it is, and the light it sends up (colour times strength). */
export interface FogLight {
  readonly at: readonly [number, number, number];
  readonly light: readonly [number, number, number];
}

/**
 * The map of a town's light for its fog: a square picture from above, and the same picture at half the size, and
 * half that, down to one square. A square's first three numbers are the light sent up from it for each unit of its
 * area, and its fourth the height its lights stand at, times how bright they are (so that a coarser level's is the
 * mean height of the light and not of the land).
 */
export interface FogLights {
  readonly levels: readonly { readonly data: Float32Array; readonly width: number; readonly height: number }[];
  /** Its low corner (x and z), the length of its side, and of one square of its finest level. */
  readonly low: readonly [number, number];
  readonly side: number;
  readonly square: number;
}

/**
 * A town under fog, seen from the air, is its own plan drawn in light: the roads with lamps along them are bright
 * lines, a district of houses is a dim field, a park is dark. That is because fog is lit by the lamps that are in
 * it, and a lamp lights the fog about itself and little a block away. So the fog is lit from a map of where the
 * scene's far lights are, and not from the few glows that stand for them in clear air.
 *
 * Each light is shared between the four squares about it (a light moved a little is a map changed a little).
 * Undefined where no light shines.
 */
export function fogLights(lights: readonly FogLight[], fine = FOG_FINE, most = FOG_MOST): FogLights | undefined {
  const kept = lights.filter(({ at, light }) => light[0] + light[1] + light[2] > 0 && at.every(Number.isFinite));
  if (!kept.length) return undefined;
  let lowX = Infinity, lowZ = Infinity, highX = -Infinity, highZ = -Infinity;
  for (const { at } of kept) { lowX = Math.min(lowX, at[0]); highX = Math.max(highX, at[0]); lowZ = Math.min(lowZ, at[2]); highZ = Math.max(highZ, at[2]); }
  // A square map, a power of two each way, with room round the lights for their light to come to nothing in.
  const wide = Math.max(highX - lowX, highZ - lowZ, fine) * 1.2 + 16 * fine;
  let across = 16;
  while (across < most && across * fine < wide) across *= 2;
  const square = Math.max(fine, wide / across), side = across * square;
  lowX = (lowX + highX) / 2 - side / 2; lowZ = (lowZ + highZ) / 2 - side / 2;
  const first = new Float32Array(across * across * 4);
  for (const { at, light } of kept) {
    const fx = (at[0] - lowX) / square - 0.5, fz = (at[2] - lowZ) / square - 0.5, x = Math.floor(fx), z = Math.floor(fz), u = fx - x, v = fz - z;
    const sends = 1 / (square * square), bright = 0.2126 * light[0] + 0.7152 * light[1] + 0.0722 * light[2];
    for (const [dx, dz, part] of [[0, 0, (1 - u) * (1 - v)], [1, 0, u * (1 - v)], [0, 1, (1 - u) * v], [1, 1, u * v]] as const) {
      const i = x + dx, j = z + dz;
      if (i < 0 || j < 0 || i >= across || j >= across || !(part > 0)) continue;
      const to = (j * across + i) * 4;
      first[to] += light[0] * sends * part; first[to + 1] += light[1] * sends * part; first[to + 2] += light[2] * sends * part;
      first[to + 3] += bright * sends * part * at[1];
    }
  }
  // Each coarser level is the last one smoothed as it is halved (weights 1 3 3 1 each way, and not the plain mean
  // of four squares): read between its squares it has no squares to be seen, where the mean of four shows the
  // map's grid in the fog over a town. A square gives three parts in four to the square it is in and one to the
  // neighbour it is nearer, each way; at the map's edge, all to its own. So every level holds all the light.
  const levels = [{ data: first, width: across, height: across }];
  for (let size = across >> 1; size >= 1; size >>= 1) {
    const from = levels[levels.length - 1], data = new Float32Array(size * size * 4);
    for (let j = 0; j < from.width; j++) {
      const j0 = j >> 1, j1 = Math.min(Math.max(j0 + (j & 1 ? 1 : -1), 0), size - 1);
      for (let i = 0; i < from.width; i++) {
        const at = (j * from.width + i) * 4;
        if (!(from.data[at] + from.data[at + 1] + from.data[at + 2] > 0)) continue;
        const i0 = i >> 1, i1 = Math.min(Math.max(i0 + (i & 1 ? 1 : -1), 0), size - 1);
        for (const [to, part] of [[j0 * size + i0, 9 / 64], [j0 * size + i1, 3 / 64], [j1 * size + i0, 3 / 64], [j1 * size + i1, 1 / 64]] as const) {
          for (let k = 0; k < 4; k++) data[to * 4 + k] += from.data[at + k] * part;
        }
      }
    }
    levels.push({ data, width: size, height: size });
  }
  return { levels, low: [lowX, lowZ], side, square };
}

/** What the map holds at a place, at one of its levels (a whole number, or between two): as a graphics card reads it, each level smoothed between its squares. */
export function fogLightAt(map: FogLights, x: number, z: number, level = 0): [number, number, number, number] {
  const most = map.levels.length - 1, l = Math.min(Math.max(level, 0), most), low = Math.floor(l), part = l - low;
  const read = (which: number): number[] => {
    const { data, width } = map.levels[Math.min(which, most)];
    const fx = Math.min(Math.max((x - map.low[0]) / map.side, 0), 1) * width - 0.5, fz = Math.min(Math.max((z - map.low[1]) / map.side, 0), 1) * width - 0.5;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, at = (a: number, b: number): number => (Math.min(Math.max(b, 0), width - 1) * width + Math.min(Math.max(a, 0), width - 1)) * 4;
    return [0, 1, 2, 3].map(k => (data[at(i, j) + k] * (1 - u) + data[at(i + 1, j) + k] * u) * (1 - v) + (data[at(i, j + 1) + k] * (1 - u) + data[at(i + 1, j + 1) + k] * u) * v);
  };
  const a = read(low), b = part > 0 ? read(low + 1) : a;
  return [0, 1, 2, 3].map(k => a[k] * (1 - part) + b[k] * part) as [number, number, number, number];
}

/**
 * The town's light that the fog at a place sends the eye, to the steradian. The town's light comes in at the
 * bottom of the fog and soaks up through it (`FOG_SOAK`), spreading as it comes: so just over a street the street's
 * own lamps count for most, and high in the fog the whole district does. A street is a line in the first and lost
 * in the second (`FOG_WIDE`). At the bottom of a thick fog there is more light than came in, since much is on its
 * way back down; at the top there is what such a sheet lets through. `density` is the fog's at height 0, `high`
 * the height it thins over (0: the same at every height, and then it is taken as a thin sheet).
 */
export function fogLightFrom(map: FogLights, at: readonly [number, number, number], density = 0, high = 0): [number, number, number] {
  const u = (at[0] - map.low[0]) / map.side, v = (at[2] - map.low[1]) / map.side;
  const ramp = (t: number): number => { const s = Math.min(Math.max(t / 0.03, 0), 1); return s * s * (3 - 2 * s); };
  const edge = ramp(u) * ramp(1 - u) * ramp(v) * ramp(1 - v);
  const about = fogLightAt(map, at[0], at[2], Math.log2(Math.max(96 / map.square, 1))), bright = 0.2126 * about[0] + 0.7152 * about[1] + 0.0722 * about[2];
  const ground = bright > 0 ? about[3] / bright : 0, h = Math.max(Math.abs(at[1] - ground), FOG_LOW);
  const over = (height: number): number => high > 0 ? density * high * Math.exp(Math.min(Math.max(-height / high, -40), 40)) : 0;
  const soaked = (1 + 2 * FOG_SOAK * over(Math.max(at[1], ground))) / (1 + FOG_SOAK * over(ground));
  const sum = [0, 0, 0];
  for (const wide of FOG_WIDE) {
    const light = fogLightAt(map, at[0], at[2], Math.log2(Math.max(wide.across * h / map.square, 1)));
    for (let k = 0; k < 3; k++) sum[k] += light[k] * wide.share;
  }
  return [sum[0] * FOG_SENDS * soaked * edge, sum[1] * FOG_SENDS * soaked * edge, sum[2] * FOG_SENDS * soaked * edge];
}

/**
 * How far along a line from a place at height `from` the fog's optical depth comes to `depth`; Infinity where the
 * line climbs out of the fog first. `way` is how steeply it climbs (its direction's y).
 */
export function fogFar(depth: number, from: number, way: number, density: number, high = 0): number {
  const here = density * (high > 0 ? Math.exp(Math.min(Math.max(-from / high, -40), 40)) : 1);
  if (!(here > 0)) return Infinity;
  const slope = high > 0 ? way / high : 0;
  if (Math.abs(slope) < 1e-6) return depth / here;
  const left = 1 - depth * slope / here;
  return left > 0 ? -Math.log(left) / slope : Infinity;
}

/**
 * The light of a town in its fog along a line of sight from the eye, as far as `far`: at `FOG_PLACES` places on
 * the line, each with as much of what the eye sees of the fog as the next (so none is spent where the fog hides
 * it), the town's light there (`fogLightFrom`); their mean, times how much of the line the fog takes. An eye in a
 * lit street has the veil of its own lamps over the far end of it; an eye over the fog sees the fog bright along
 * the roads, dim over the houses and dark over a park, the deeper into the fog its line goes the more.
 * `thick` is how thick the fog is along this line beside what it is over all (its patches).
 */
export function fogGlow(map: FogLights, eye: readonly [number, number, number], way: readonly [number, number, number], far: number, density: number, high = 0, thick = 1): [number, number, number] {
  let from = [eye[0], eye[1], eye[2]] as [number, number, number], reach = far;
  // (From far over the fog the line is taken from where it comes down to the fog: twelve times its height.)
  if (high > 0 && eye[1] > 12 * high) {
    if (!(way[1] < 0)) return [0, 0, 0];
    const skip = (eye[1] - 12 * high) / -way[1];
    if (skip >= far) return [0, 0, 0];
    from = [eye[0] + way[0] * skip, eye[1] + way[1] * skip, eye[2] + way[2] * skip]; reach = far - skip;
  }
  const here = density * thick * (high > 0 ? Math.exp(Math.min(Math.max(-from[1] / high, -40), 40)) : 1), slope = high > 0 ? way[1] / high : 0, span = Math.max(slope * reach, -40);
  const whole = here * reach * (Math.abs(span) < 1e-3 ? 1 : (1 - Math.exp(-span)) / span), taken = 1 - Math.exp(-whole);
  if (!(taken > 1e-4)) return [0, 0, 0];
  const sum = [0, 0, 0];
  for (let i = 0; i < FOG_PLACES; i++) {
    const s = Math.min(fogFar(-Math.log(1 - (i + 0.5) / FOG_PLACES * taken), from[1], way[1], density * thick, high), reach);
    const light = fogLightFrom(map, [from[0] + way[0] * s, from[1] + way[1] * s, from[2] + way[2] * s], density * thick, high);
    for (let k = 0; k < 3; k++) sum[k] += light[k];
  }
  const lean = (1 + FOG_LEAN * Math.max(-way[1], 0)) * taken / FOG_PLACES;
  return [sum[0] * lean, sum[1] * lean, sum[2] * lean];
}

/**
 * The shader's part (`fogGlow`): `<name>Glow(way, far, thick)`, from uniforms `<name>Map` (the map, with its
 * levels), `<name>Box` (its low corner, one over its side, and how many squares it has across: 0 for no map),
 * `<name>Light` (what its numbers are times, in the picture's units: nothing where the haze is not fog) and
 * `<name>Air` (the fog's density at height 0 and the height it thins over).
 */
export const fogGlowShader = (name: string): string => /* glsl */ `
uniform sampler2D ${name}Map;
uniform vec4 ${name}Box;
uniform vec3 ${name}Light;
uniform vec2 ${name}Air;
vec3 ${name}From(vec3 at, float thick) {
  vec2 uv = (at.xz - ${name}Box.xy) * ${name}Box.z, edge = smoothstep(0.0, 0.03, uv) * smoothstep(0.0, 0.03, 1.0 - uv);
  float square = 1.0 / (${name}Box.z * ${name}Box.w);
  vec4 about = textureLod(${name}Map, uv, log2(max(96.0 / square, 1.0)));
  float bright = dot(about.rgb, vec3(0.2126, 0.7152, 0.0722));
  float ground = bright > 0.0 ? about.a / bright : 0.0, h = max(abs(at.y - ground), ${glsl(FOG_LOW)});
  float column = ${name}Air.y > 0.0 ? ${name}Air.x * thick * ${name}Air.y : 0.0;
  float above = column * exp(clamp(-max(at.y, ground) / max(${name}Air.y, 1e-6), -40.0, 40.0)), whole = column * exp(clamp(-ground / max(${name}Air.y, 1e-6), -40.0, 40.0));
  vec3 sum = vec3(0.0);
${FOG_WIDE.map(wide => `  sum += textureLod(${name}Map, uv, log2(max(${glsl(wide.across)} * h / square, 1.0))).rgb * ${glsl(wide.share)};`).join('\n')}
  return sum * ${glsl(FOG_SENDS)} * (1.0 + ${glsl(2 * FOG_SOAK)} * above) / (1.0 + ${glsl(FOG_SOAK)} * whole) * edge.x * edge.y;
}
vec3 ${name}Glow(vec3 way, float far, float thick) {
  if (${name}Box.w <= 0.0 || ${name}Light.r + ${name}Light.g + ${name}Light.b <= 0.0) return vec3(0.0);
  vec3 from = cameraPosition;
  float high = ${name}Air.y;
  if (high > 0.0 && from.y > 12.0 * high) {
    if (way.y >= 0.0) return vec3(0.0);
    float skip = (from.y - 12.0 * high) / -way.y;
    if (skip >= far) return vec3(0.0);
    from += way * skip; far -= skip;
  }
  float here = ${name}Air.x * thick * (high > 0.0 ? exp(clamp(-from.y / high, -40.0, 40.0)) : 1.0), slope = high > 0.0 ? way.y / high : 0.0, span = max(slope * far, -40.0);
  float whole = here * far * (abs(span) < 1e-3 ? 1.0 : (1.0 - exp(-span)) / span), taken = 1.0 - exp(-whole);
  if (taken <= 1e-4) return vec3(0.0);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${FOG_PLACES}; i++) {
    float depth = -log(1.0 - (float(i) + 0.5) / ${FOG_PLACES}.0 * taken), left = 1.0 - depth * slope / max(here, 1e-30);
    float s = abs(slope) < 1e-6 ? depth / max(here, 1e-30) : (left > 0.0 ? -log(left) / slope : far);
    sum += ${name}From(from + way * min(s, far), thick);
  }
  return ${name}Light * sum * taken * (1.0 + ${glsl(FOG_LEAN)} * max(-way.y, 0.0)) / ${FOG_PLACES}.0;
}
`;
