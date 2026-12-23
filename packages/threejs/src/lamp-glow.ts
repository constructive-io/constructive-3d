import { Vector3, Vector4 } from 'three';

/** How many lamps near the eye light the haze about them at once: the nearest. */
export const LAMP_GLOWS = 16;
/** A lamp is not a point: the air nearer its middle than this is inside its fixture, and a line of sight through it is not without end. */
export const LAMP_GLOW_FIXTURE = 0.15;
/**
 * How much of the light the haze takes from a lamp's beam, in each unit of the way, it sends toward the eye:
 * evenly all round, one part in 4 pi, and up to five times that, since haze takes no light, and what it has sent on
 * once it sends on again and again until it is out of the haze: most of a fog's glow has been sent on more than once.
 * `LAMP_GLOW_SHARE` is the most it is.
 */
export const LAMP_GLOW_MANY = 5;
export const LAMP_GLOW_SHARE = LAMP_GLOW_MANY / (4 * Math.PI);
/**
 * And how much of it, for light that has come this far through the haze from its lamp to the eye (`depth`: the
 * way times the haze's density). Light sent on once has not gone far; what has been sent on many times has. So
 * close about a lamp near the eye the glow is of light sent on once, one part in 4 pi, and the lamp is seen in
 * the middle of a small halo; and the glow of a lamp far off in fog is nearly all of light sent on again and again.
 */
export function lampGlowShare(depth: number): number {
  return (1 + (LAMP_GLOW_MANY - 1) * (1 - Math.exp(-Math.max(depth, 0)))) / (4 * Math.PI);
}
/**
 * Haze is small drops, and sends more of a beam on the way it was going than back. A lamp shining toward the eye
 * has a wide bright glow and one shining away a faint one: this much every way, and this much more by the square
 * of how nearly the light goes on toward the eye.
 */
export const LAMP_GLOW_ONWARD: readonly [number, number] = [0.6, 3];
/** Thinner haze than this, a unit, shows no glow round a lamp, and none is worked out: clear air's is a thousandth of the lamp. */
export const LAMP_GLOW_LEAST = 0.0004;

export interface LampGlow {
  /** Where the lamp is. */
  readonly at: Vector3;
  /** Which way it shines, a unit vector, and the half angle of its cone in degrees: left out, it shines every way. */
  readonly aim?: Vector3;
  readonly cone?: number;
  /** How much of the cone is its soft edge, 0 (none: as bright at the edge as on the axis) to 1 (fading all the way from the axis). */
  readonly penumbra?: number;
  /** How far its light goes: left out or 0, without end. */
  readonly range?: number;
}

/**
 * The part of a line of sight that is in a lamp's light: from where to where along it, or nothing. `to` is from
 * the eye to the lamp and `way` the line (a unit vector). A lamp that shines every way lights the whole line; a
 * spot lights the part of it inside its cone, which is found exactly (a line crosses a cone at the roots of a
 * quadratic); and a lamp with a range lights no further from itself than that.
 */
export function lampLit(to: Vector3, way: Vector3, far: number, lamp: LampGlow): [number, number] | undefined {
  const along = to.dot(way);
  let from = 0, end = far;
  if (lamp.aim && lamp.cone !== undefined) {
    const c = Math.cos(lamp.cone * Math.PI / 180), c2 = c * c, a = way.dot(lamp.aim), b = -to.dot(lamp.aim);
    const qa = a * a - c2, qb = a * b + c2 * along, qc = b * b - c2 * to.lengthSq(), disc = qb * qb - qa * qc;
    if (disc < 0 || Math.abs(qa) < 1e-7) {
      // (It never crosses the cone: it is all outside it, or the line goes through the lamp itself.)
      if (qa <= 0) return undefined;
      if (a > 0) from = Math.max(from, -b / a); else end = Math.min(end, -b / a);
    } else {
      const root = Math.sqrt(disc), one = (-qb - root) / qa, other = (-qb + root) / qa, low = Math.min(one, other), high = Math.max(one, other);
      if (qa < 0) {
        // Across the cone: in at one side and out at the other, if it is the cone before the lamp and not behind it.
        if (b + a * 0.5 * (low + high) <= 0) return undefined;
        from = Math.max(from, low); end = Math.min(end, high);
      } else if (a > 0) from = Math.max(from, high);
      else end = Math.min(end, low);
    }
  }
  if (lamp.range) {
    const reach = lamp.range * lamp.range - (to.lengthSq() - along * along);
    if (reach <= 0) return undefined;
    from = Math.max(from, along - Math.sqrt(reach)); end = Math.min(end, along + Math.sqrt(reach));
  }
  return end > from ? [from, end] : undefined;
}

/**
 * How bright the haze is along a line of sight for one lamp of strength 1: the light the haze sends to the eye
 * from the part of the line the lamp lights, as far as the first solid thing (`far`). At a place `r` from the
 * lamp its light is 1 over `r` squared, and along a straight line that adds up to the angle the lit part takes
 * up, seen from the lamp, over how near the line passes it. The haze sends on `density` of it in each unit,
 * `lampGlowShare` of that to the eye and more where it goes on nearly the way it was going
 * (`LAMP_GLOW_ONWARD`), and takes as much again on the way from the lamp to the line and from there to the eye.
 * It is the glow round a street lamp in fog and the cone before a headlight, and in clear air it is nothing.
 * `height` is the height over which the haze thins: a lamp high over a ground fog has less about it.
 */
export function lampGlowSeen(to: Vector3, way: Vector3, far: number, lamp: LampGlow, density: number, height = 0): number {
  const air = density * (height > 0 ? Math.exp(-Math.max(lamp.at.y, 0) / height) : 1);
  if (!(air > LAMP_GLOW_LEAST)) return 0;
  const lit = lampLit(to, way, far, lamp);
  if (!lit) return 0;
  const along = to.dot(way), beside = Math.sqrt(Math.max(to.lengthSq() - along * along, 0)), off = Math.hypot(beside, LAMP_GLOW_FIXTURE);
  const first = Math.atan((lit[0] - along) / off), last = Math.atan((lit[1] - along) / off);
  // (Which way the light is going where most of it is sent from: the middle of the angle. Before the place the line
  // passes the lamp nearest, the light is going on toward the eye; past it, it is coming back.)
  const middle = 0.5 * (first + last), onward = Math.max(-Math.sin(middle), 0);
  const near = Math.min(Math.max(along, lit[0]), lit[1]);
  // (A spot is dimmer toward the edge of its cone. The lit part is taken as bright as its middle is: so the glow
  // has no edge where the cone has none.)
  let soft = 1;
  if (lamp.aim && lamp.cone !== undefined && lamp.penumbra) {
    const from = way.clone().multiplyScalar(along + off * Math.tan(middle)).sub(to), edge = Math.cos(lamp.cone * Math.PI / 180), full = Math.cos(lamp.cone * (1 - lamp.penumbra) * Math.PI / 180);
    const within = Math.min(Math.max((from.normalize().dot(lamp.aim) - edge) / Math.max(full - edge, 1e-6), 0), 1);
    soft = within * within * (3 - 2 * within);
  }
  const depth = air * (near + beside);
  return soft * air * lampGlowShare(depth) * (LAMP_GLOW_ONWARD[0] + LAMP_GLOW_ONWARD[1] * onward * onward) * (last - first) / off * Math.exp(-depth);
}

/**
 * The lamps as a shader takes them: where and how far, the light (and the cosine of the angle its cone is at full
 * strength within), and the aim and the cosine of the cone (-2 for one that shines every way). The rest are nothing.
 */
export function lampGlowUniforms(lamps: readonly (LampGlow & { readonly light: Vector3 })[], at: Vector4[], light: Vector4[], aim: Vector4[]): void {
  for (let i = 0; i < at.length; i++) {
    const lamp = lamps[i];
    if (lamp) {
      at[i].set(lamp.at.x, lamp.at.y, lamp.at.z, lamp.range ?? 0);
      light[i].set(lamp.light.x, lamp.light.y, lamp.light.z, lamp.cone !== undefined ? Math.cos(lamp.cone * (1 - (lamp.penumbra ?? 0)) * Math.PI / 180) : 1);
      if (lamp.aim && lamp.cone !== undefined) aim[i].set(lamp.aim.x, lamp.aim.y, lamp.aim.z, Math.cos(lamp.cone * Math.PI / 180));
      else aim[i].set(0, -1, 0, -2);
    } else { at[i].set(0, 0, 0, 0); light[i].set(0, 0, 0, 1); aim[i].set(0, -1, 0, -2); }
  }
}

const f = (value: number): string => Number.isInteger(value) ? value.toFixed(1) : String(value);

/**
 * The shader's part, as `lampGlowSeen`: `name(eye, way, far)` gives the light of the haze about the scene's near
 * lamps along a line of sight. The uniforms are `prefix` + `At`, `Light`, `Aim`, `Air` (the haze's density) and
 * `Thins` (the height it thins over).
 */
export const lampGlowShader = (prefix: string, name: string): string => /* glsl */ `
uniform vec4 ${prefix}At[${LAMP_GLOWS}];
uniform vec4 ${prefix}Light[${LAMP_GLOWS}];
uniform vec4 ${prefix}Aim[${LAMP_GLOWS}];
uniform float ${prefix}Air;
uniform float ${prefix}Thins;
uniform vec2 ${prefix}Wisps;
vec3 ${name}(vec3 eye, vec3 way, float far) {
  vec3 glow = vec3(0.0);
  if (${prefix}Air <= ${f(LAMP_GLOW_LEAST)}) return glow;
  for (int i = 0; i < ${LAMP_GLOWS}; i++) {
    vec3 light = ${prefix}Light[i].rgb;
    if (light.r + light.g + light.b <= 0.0) continue;
    float air = ${prefix}Air * (${prefix}Thins > 0.0 ? exp(-max(${prefix}At[i].y, 0.0) / ${prefix}Thins) : 1.0);
    if (air <= ${f(LAMP_GLOW_LEAST)}) continue;
    vec3 to = ${prefix}At[i].xyz - eye;
    float along = dot(to, way), whole = dot(to, to), from = 0.0, end = far;
    vec4 aim = ${prefix}Aim[i];
    if (aim.w > -1.5) {
      float c2 = aim.w * aim.w, a = dot(way, aim.xyz), b = -dot(to, aim.xyz);
      float qa = a * a - c2, qb = a * b + c2 * along, qc = b * b - c2 * whole, disc = qb * qb - qa * qc;
      if (disc < 0.0 || abs(qa) < 1e-7) {
        if (qa <= 0.0) continue;
        if (a > 0.0) from = max(from, -b / a); else end = min(end, -b / a);
      } else {
        float root = sqrt(disc), one = (-qb - root) / qa, other = (-qb + root) / qa, low = min(one, other), high = max(one, other);
        if (qa < 0.0) {
          if (b + a * 0.5 * (low + high) <= 0.0) continue;
          from = max(from, low); end = min(end, high);
        } else if (a > 0.0) from = max(from, high);
        else end = min(end, low);
      }
    }
    float range = ${prefix}At[i].w;
    if (range > 0.0) {
      float reach = range * range - (whole - along * along);
      if (reach <= 0.0) continue;
      from = max(from, along - sqrt(reach)); end = min(end, along + sqrt(reach));
    }
    if (end <= from) continue;
    float beside = sqrt(max(whole - along * along, 0.0)), off = sqrt(beside * beside + ${f(LAMP_GLOW_FIXTURE * LAMP_GLOW_FIXTURE)});
    float first = atan((from - along) / off), last = atan((end - along) / off);
    float middle = 0.5 * (first + last), onward = max(-sin(middle), 0.0), soft = 1.0;
    if (aim.w > -1.5 && ${prefix}Light[i].a > aim.w + 1e-5) soft = smoothstep(aim.w, ${prefix}Light[i].a, dot(normalize(way * (along + off * tan(middle)) - to), aim.xyz));
    // (Light that has come far through the haze has been sent on many times, and there is more of it: lampGlowShare.)
    float depth = air * (clamp(along, from, end) + beside), share = (1.0 + ${f(LAMP_GLOW_MANY - 1)} * (1.0 - exp(-depth))) * ${f(1 / (4 * Math.PI))};
    // (The fog goes by in wisps, and a lamp's glow is where they are seen: the fog at two places on the line,
    // where it passes the lamp nearest and a little nearer the eye than that. Not where the line comes into the
    // lamp's cone: those places lie on the cone, and wisps read on a cone seen from in front are rings round the
    // lamp. \`hazeWispAt\` is the shader's that this one is put together with.)
    float wisp = 1.0;
    if (${prefix}Wisps.x > 0.0) {
      float nearest = clamp(along, 0.0, far), nearer = clamp(along - max(1.5 * off, 1.0), 0.0, far);
      wisp = mix(1.0, 0.5 * (hazeWispAt(eye + way * nearest, ${prefix}Wisps.y) + hazeWispAt(eye + way * nearer, ${prefix}Wisps.y)), ${prefix}Wisps.x);
    }
    glow += light * (soft * air * share * wisp * (${f(LAMP_GLOW_ONWARD[0])} + ${f(LAMP_GLOW_ONWARD[1])} * onward * onward) * (last - first) / off * exp(-depth));
  }
  return glow;
}
`;

/**
 * The lamps of a scene that light the haze about them: of all that are lit, the `most` that are brightest at the
 * eye, which is each one's strength over the square of how far off it is. So a headlight across the street is
 * kept before the dim side of a lamp beside the eye.
 *
 * Where there are more than `most`, one that is kept comes in from nothing: it has none of its light where it is
 * only as bright at the eye as the brightest lamp left out, and all of it from `LAMP_GLOW_FADE` times that. So in a
 * film a headlight that drives up into the count does not light the fog in one frame, nor a lamp left behind go
 * out in one.
 */
export const LAMP_GLOW_FADE = 1.5;
export function nearestLamps<T extends { readonly at: Vector3; readonly light: Vector3 }>(lamps: readonly T[], eye: Vector3, most = LAMP_GLOWS): T[] {
  const lit = lamps.filter(lamp => lamp.light.x + lamp.light.y + lamp.light.z > 0);
  if (lit.length <= most) return lit;
  const brightest = lit.map(lamp => [(lamp.light.x + lamp.light.y + lamp.light.z) / Math.max(lamp.at.distanceToSquared(eye), 1), lamp] as const).sort((a, b) => b[0] - a[0]);
  const out = brightest[most][0];
  return brightest.slice(0, most).map(([bright, lamp]) => {
    const t = Math.min(Math.max((bright / out - 1) / (LAMP_GLOW_FADE - 1), 0), 1), share = t * t * (3 - 2 * t);
    return share >= 1 ? lamp : { ...lamp, light: lamp.light.clone().multiplyScalar(share) };
  });
}
