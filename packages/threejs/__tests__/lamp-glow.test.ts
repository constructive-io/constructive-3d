import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';
import { PerspectiveCamera, Vector3, Vector4 } from 'three';

import {
  Constructive3DThreeScene, EYE_SKY, eyeSky, LAMP_GLOW_FADE, LAMP_GLOW_FIXTURE, LAMP_GLOW_LEAST, LAMP_GLOW_ONWARD, LAMP_GLOW_SHARE, LAMP_GLOWS, lampGlowSeen, lampGlowShader, lampGlowShare, lampGlowUniforms, lampLit, nearestLamps,
} from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const fog = 0.05;
// A lamp ten units ahead of an eye at the origin, and a line of sight that passes `beside` it.
const lamp = { at: new Vector3(0, 0, 10) }, to = new Vector3(0, 0, 10);
const past = (beside: number) => new Vector3(beside, 0, 10).normalize();

test('a lamp lights the haze about it: brighter the nearer a line of sight passes it, and by how much haze there is', () => {
  const near = lampGlowSeen(to, past(0.5), 1e5, lamp, fog), further = lampGlowSeen(to, past(2), 1e5, lamp, fog);
  expect(near).toBeGreaterThan(0);
  // About as one over how near the line passes: four times as far off is about a quarter.
  expect(near / further).toBeGreaterThan(3);
  expect(near / further).toBeLessThan(5);
  // Through the lamp itself the line is not without end: the lamp has a size.
  expect(lampGlowSeen(to, past(0), 1e5, lamp, fog)).toBeLessThan(fog * LAMP_GLOW_SHARE * (LAMP_GLOW_ONWARD[0] + LAMP_GLOW_ONWARD[1]) * Math.PI / LAMP_GLOW_FIXTURE);
  // Thin haze, less glow; and in clear air none, and none is worked out.
  expect(lampGlowSeen(to, past(0.5), 1e5, lamp, fog / 4)).toBeLessThan(near / 2);
  expect(lampGlowSeen(to, past(0.5), 1e5, lamp, LAMP_GLOW_LEAST / 2)).toBe(0);
  expect(lampGlowSeen(to, past(0.5), 1e5, lamp, 0)).toBe(0);
});

test('it is the sum of the lamp\'s light along the line, sent to the eye and lost on the way', () => {
  // Stepped along the line, for a lamp that shines every way in a haze that sends its light evenly.
  const way = past(1.5), beside = Math.sqrt(to.lengthSq() - to.dot(way) ** 2);
  let stepped = 0;
  for (let at = 0.005; at < 400; at += 0.01) stepped += 0.01 / (way.clone().multiplyScalar(at).sub(to).lengthSq() + LAMP_GLOW_FIXTURE ** 2);
  const seen = lampGlowSeen(to, way, 1e5, lamp, fog), onward = Math.sin(0.5 * (Math.atan(to.dot(way) / Math.hypot(beside, LAMP_GLOW_FIXTURE)) - Math.PI / 2 + Math.PI / 2 - Math.atan(to.dot(way) / Math.hypot(beside, LAMP_GLOW_FIXTURE)))) ** 2;
  expect(onward).toBeCloseTo(0, 6);
  const even = fog * lampGlowShare(fog * (to.dot(way) + beside)) * LAMP_GLOW_ONWARD[0] * stepped * Math.exp(-fog * (to.dot(way) + beside));
  expect(seen / even).toBeGreaterThan(0.9);
  expect(seen / even).toBeLessThan(1.5);
});

test('light that has come far through the haze has been sent on many times: a near lamp has a small halo, a far one a wide glow', () => {
  // Sent on once, one part in 4 pi; again and again, five.
  expect(lampGlowShare(0)).toBeCloseTo(1 / (4 * Math.PI), 9);
  expect(lampGlowShare(50)).toBeCloseTo(LAMP_GLOW_SHARE, 9);
  expect(lampGlowShare(1)).toBeCloseTo((1 + 4 * (1 - Math.exp(-1))) / (4 * Math.PI), 9);
  for (let depth = 0; depth < 4; depth += 0.25) expect(lampGlowShare(depth + 0.25)).toBeGreaterThan(lampGlowShare(depth));
  // A lamp five steps off in thick fog: its glow is under half what it would be were it all of light sent on many times.
  const close = new Vector3(0, 0, 5), by = new Vector3(0.5, 0, 5).normalize();
  const seen = lampGlowSeen(close, by, 1e5, { at: close }, 0.05), depth = 0.05 * (close.dot(by) + Math.sqrt(close.lengthSq() - close.dot(by) ** 2));
  expect(seen * LAMP_GLOW_SHARE / lampGlowShare(depth)).toBeGreaterThan(2 * seen);
  // The shader does the same.
  expect(lampGlowShader('lamp', 'glow')).toContain('share = (1.0 + 4.0 * (1.0 - exp(-depth))) * 0.07957');
});

test('a thing in the way cuts the glow off: there is none behind a wall that stands before the lamp', () => {
  const whole = lampGlowSeen(to, past(1), 1e5, lamp, fog);
  expect(lampGlowSeen(to, past(1), 2, lamp, fog)).toBeLessThan(whole * 0.1);
  expect(lampGlowSeen(to, past(1), 30, lamp, fog)).toBeGreaterThan(whole * 0.9);
});

test('a spot lights only the haze in its cone, and more of it is sent on toward an eye it shines at than back', () => {
  const toward = { at: lamp.at, aim: new Vector3(0, 0, -1), cone: 30 }, away = { at: lamp.at, aim: new Vector3(0, 0, 1), cone: 30 }, aside = { at: lamp.at, aim: new Vector3(1, 0, 0), cone: 30 };
  // Shining at the eye: the line is in its light from the eye until just before the lamp.
  const lit = lampLit(to, past(1), 1e5, toward)!;
  expect(lit[0]).toBe(0);
  expect(lit[1]).toBeGreaterThan(7);
  expect(lit[1]).toBeLessThan(10);
  // Shining away: from just past the lamp on.
  const beyond = lampLit(to, past(1), 1e5, away)!;
  expect(beyond[0]).toBeGreaterThan(10);
  expect(beyond[1]).toBe(1e5);
  expect(lampGlowSeen(to, past(1), 1e5, toward, fog)).toBeGreaterThan(lampGlowSeen(to, past(1), 1e5, away, fog) * 3);
  // Shining to one side: a line that passes on that side crosses the cone, and one on the other side never meets it.
  const across = lampLit(to, past(3), 1e5, aside)!;
  expect(across[1] - across[0]).toBeGreaterThan(1);
  expect(across[1] - across[0]).toBeLessThan(10);
  expect(lampLit(to, past(-3), 1e5, aside)).toBeUndefined();
  expect(lampGlowSeen(to, past(-3), 1e5, aside, fog)).toBe(0);
  // A soft edge. A lamp three units over the eye's height shining straight down, its cone 45 degrees: a level line
  // of sight that passes under its middle is in the brightest of its light, and one that passes just inside the
  // cone's side is in next to none, where a cone with a hard edge is still lit there.
  const over = new Vector3(0, 3, 10), down = { at: over, aim: new Vector3(0, -1, 0), cone: 45 }, fading = { ...down, penumbra: 1 };
  const under = (beside: number) => new Vector3(beside, 0, 10).normalize();
  expect(lampGlowSeen(over, under(0.3), 1e5, fading, fog)).toBeGreaterThan(lampGlowSeen(over, under(0.3), 1e5, down, fog) * 0.9);
  expect(lampGlowSeen(over, under(2.9), 1e5, down, fog)).toBeGreaterThan(0);
  expect(lampGlowSeen(over, under(2.9), 1e5, fading, fog)).toBeLessThan(lampGlowSeen(over, under(2.9), 1e5, down, fog) * 0.05);
  expect(lampGlowSeen(over, under(3.5), 1e5, fading, fog)).toBe(0);
});

test('a lamp with a range lights no further off than that, and one high over a ground fog has less about it', () => {
  expect(lampLit(to, past(1), 1e5, { at: lamp.at, range: 3 })![1]).toBeLessThan(13.1);
  expect(lampLit(to, past(4), 1e5, { at: lamp.at, range: 3 })).toBeUndefined();
  const low = { at: new Vector3(0, 1, 10) }, high = { at: new Vector3(0, 20, 10) };
  const ratio = lampGlowSeen(new Vector3(0, 0, 10), past(1), 1e5, high, fog, 9) / lampGlowSeen(new Vector3(0, 0, 10), past(1), 1e5, low, fog, 9);
  expect(ratio).toBeLessThan(0.2);
});

test('a lamp that comes into the count comes in from nothing, so a film has no fog lit in one frame', () => {
  const eye = new Vector3(), still = Array.from({ length: LAMP_GLOWS }, (_, i) => ({ at: new Vector3(0, 0, 2 + 0.1 * i), light: new Vector3(1, 1, 1) }));
  // Sixteen lamps near the eye, one at ten units that is left out, and a car that drives up from far off.
  const out = { at: new Vector3(0, 0, 10), light: new Vector3(1, 1, 1) };
  const shown = (z: number): number => {
    const car = { at: new Vector3(3, 0, z), light: new Vector3(1, 1, 1) };
    const kept = nearestLamps([...still.slice(1), out, car], eye).find(one => one.at.x === 3);
    return kept ? kept.light.x : 0;
  };
  expect(shown(30)).toBe(0);
  // Just nearer than the lamp it puts out, it has next to none of its light; it has all of it once it is
  // `LAMP_GLOW_FADE` times as bright at the eye as that lamp.
  expect(shown(9.5)).toBeLessThan(0.02);
  expect(shown(8.6)).toBeGreaterThan(0.2);
  expect(shown(8.6)).toBeLessThan(0.8);
  expect(shown(Math.sqrt(100 / LAMP_GLOW_FADE - 9) - 0.01)).toBe(1);
  // And no step on the way of more than a little.
  let last = shown(10), most = 0;
  for (let z = 10; z > 5; z -= 0.05) { const now = shown(z); most = Math.max(most, Math.abs(now - last)); last = now; }
  expect(most).toBeLessThan(0.08);
  // The lamp it put out went the same way, and the lamps well inside the count are as they were.
  expect(nearestLamps([...still.slice(1), out, { at: new Vector3(3, 0, 9.5), light: new Vector3(1, 1, 1) }], eye).find(one => one.at.z === 2.1)?.light.x).toBe(1);
});

test('of many lamps the brightest at the eye are kept, and the shader is given each one\'s place, light, aim and cone', () => {
  const eye = new Vector3(), many = Array.from({ length: LAMP_GLOWS + 4 }, (_, i) => ({ at: new Vector3(0, 0, 5 + i), light: new Vector3(1, 1, 1) }));
  // A strong lamp far off, a dark lamp close by.
  many.push({ at: new Vector3(0, 0, 60), light: new Vector3(70, 70, 70) }, { at: new Vector3(0, 0, 1), light: new Vector3() });
  const kept = nearestLamps(many, eye);
  expect(kept).toHaveLength(LAMP_GLOWS);
  expect(kept.some(one => one.at.z === 60)).toBe(true);
  expect(kept.some(one => one.at.z === 1)).toBe(false);
  expect(kept.some(one => one.at.z === 5)).toBe(true);
  expect(kept.some(one => one.at.z === 5 + LAMP_GLOWS + 3)).toBe(false);
  const at = [new Vector4(), new Vector4()], light = [new Vector4(), new Vector4()], aim = [new Vector4(), new Vector4()];
  lampGlowUniforms([{ at: new Vector3(1, 2, 3), light: new Vector3(4, 5, 6), range: 30, aim: new Vector3(0, -1, 0), cone: 60, penumbra: 0.5 }], at, light, aim);
  expect(at[0].toArray()).toEqual([1, 2, 3, 30]);
  expect(light[0].toArray().slice(0, 3)).toEqual([4, 5, 6]);
  expect(light[0].w).toBeCloseTo(Math.cos(Math.PI / 6), 6);
  expect(aim[0].toArray().slice(0, 3)).toEqual([0, -1, 0]);
  expect(aim[0].w).toBeCloseTo(0.5, 6);
  expect(light[1].toArray()).toEqual([0, 0, 0, 1]);
  expect(aim[1].w).toBe(-2);
  expect(lampGlowShader('lamp', 'lampGlow')).toContain(`uniform vec4 lampAt[${LAMP_GLOWS}];`);
});

test('a scene in haze hands its lit lamps to the haze for each picture, and to the sky; a scene in clear air hands none', () => {
  const scene = (haze: string) => {
    const adapter = new Constructive3DThreeScene();
    adapter.applyFrameSnapshot(value(evaluateFrame(value(compileScene({ path: 'memory', text: `world sky on
${haze}
add /geo/h attributeSet
set points [{"position": [0, 4.7, 0], "kind": "spot", "aim": [0, -1, 0], "cone": 88, "penumbra": 1, "intensity": 22, "range": 30}, {"position": [0, 4.7, 0], "intensity": 4, "range": 30}]
set attributes []
add light
name lamps
position 10 0 0
light point
connect /geo/h/points /obj/lamps/points
` })), 0)));
    const camera = new PerspectiveCamera();
    camera.position.set(0, 1.8, 0);
    camera.updateMatrixWorld();
    adapter.scene.updateMatrixWorld();
    adapter.scene.onBeforeRender(undefined as never, adapter.scene, camera, undefined as never, undefined as never, undefined as never);
    return adapter as unknown as { haze: { lampAt: { value: Vector4[] }; lampLight: { value: Vector4[] }; lampAim: { value: Vector4[] } }; world: { sky: { material: { uniforms: Record<string, { value: unknown }> } } } };
  };
  const foggy = scene('world haze density 0.05\nworld haze height 9');
  expect(foggy.haze.lampAt.value[0].toArray()).toEqual([10, 4.7, 0, 30]);
  expect(foggy.haze.lampLight.value.slice(0, 2).map(light => light.x).sort()).toEqual([22, 4]);
  expect(foggy.haze.lampAim.value.map(aim => aim.w).filter(cone => cone > -1.5)).toHaveLength(1);
  expect(foggy.haze.lampLight.value[2].x).toBe(0);
  // The sky draws the same lamps.
  expect(foggy.world.sky.material.uniforms.lampAt.value).toBe(foggy.haze.lampAt.value);
  expect(foggy.world.sky.material.uniforms.lampLight.value).toBe(foggy.haze.lampLight.value);
  const clear = scene('');
  expect(clear.haze.lampLight.value.every(light => light.x === 0)).toBe(true);
});

test('a scene dims the night sky, its stars and its haze for an eye among lit lamps, and for no other', () => {
  const scene = (hour: string, eyeX: number) => {
    const adapter = new Constructive3DThreeScene();
    adapter.applyFrameSnapshot(value(evaluateFrame(value(compileScene({ path: 'memory', text: `world origin 37.77 -122.42 10
world timezone America/Los_Angeles
world datetime 2026-06-15T${hour}:00-07:00
world sky on
world environment nishita
world environment town 12
world haze density 0.01
world haze height 30
add /geo/h attributeSet
set points [{"position": [0, 4.7, 0], "kind": "spot", "aim": [0, -1, 0], "cone": 88, "penumbra": 1, "intensity": 22, "range": 30}, {"position": [0, 4.7, 0], "intensity": 4, "range": 30}]
set attributes []
add light
name lamps
light point
connect /geo/h/points /obj/lamps/points
` })), 0)));
    const camera = new PerspectiveCamera();
    camera.position.set(eyeX, 1.8, 0);
    camera.updateMatrixWorld();
    adapter.scene.updateMatrixWorld();
    adapter.scene.onBeforeRender(undefined as never, adapter.scene, camera, undefined as never, undefined as never, undefined as never);
    const made = adapter as unknown as { haze: { toward: { value: number } }; world: { stars: { seen: number }; sky: { material: { uniforms: Record<string, { value: unknown }> } } } };
    return { eye: eyeSky.value, sky: made.world.sky.material.uniforms.seen.value, stars: made.world.stars.seen, haze: made.haze.toward.value };
  };
  // Midnight, three paces from a lamp: the sky, the stars and the haze, which is the sky's colour, are all a fifth.
  for (const seen of Object.values(scene('01:44', 3))) expect(seen).toBeCloseTo(EYE_SKY, 12);
  // The same midnight from out in the dark, past the lamp's reach: as they are.
  expect(scene('01:44', 200)).toEqual({ eye: 1, sky: 1, stars: 1, haze: 1 });
  // And under the same lamp at sunset, and at noon: as they are, the lamp or no.
  expect(scene('20:40', 3)).toEqual({ eye: 1, sky: 1, stars: 1, haze: 1 });
  expect(scene('12:00', 3)).toEqual({ eye: 1, sky: 1, stars: 1, haze: 1 });
});
