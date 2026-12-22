import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';
import { AdditiveBlending, DoubleSide, Mesh, type ShaderMaterial, Vector2, Vector4, type WebGLRenderer } from 'three';

import {
  Constructive3DRain, Constructive3DThreeScene, RAIN_DROPS, RAIN_FALL, RAIN_LENS, RAIN_ONWARD, RAIN_SEEN, RAIN_SHINE, RAIN_SHUTTER, RAIN_SIZES, RAIN_STEADY, RAIN_VEIL, RAIN_WET,
  rainDrops, rainFragment, rainGlint, rainGlintMean, rainSize, rainSlope, rainSpeed, rainVertex, rainWet, waterFrame,
} from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const drawn = (...world: string[]) => {
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(value(evaluateFrame(value(compileScene({ path: 'memory', text: ['world origin 37.77 -122.42 10', 'world datetime 2026-06-15T23:00:00-07:00', ...world].join('\n') })), 0)));
  return adapter;
};

test('rain wets the ground: any rain most of the way, a downpour wholly, and ground already wetter stays so', () => {
  expect(rainWet(0, 0)).toBe(0);
  expect(rainWet(0.3, 0)).toBe(0.3);
  expect(rainWet(0, 0.01)).toBeGreaterThan(RAIN_WET[0]);
  expect(rainWet(0, 1)).toBe(RAIN_WET[1]);
  expect(rainWet(0, 0.5)).toBeCloseTo((RAIN_WET[0] + RAIN_WET[1]) / 2, 6);
  expect(rainWet(1, 0.2)).toBe(1);
});

test('harder rain is more drops, by the square root, so a light rain is still seen as rain', () => {
  expect(rainDrops(0)).toBe(0);
  expect(rainDrops(1)).toBe(RAIN_DROPS);
  expect(rainDrops(0.25)).toBe(RAIN_DROPS / 2);
  expect(rainDrops(4)).toBe(RAIN_DROPS);
  expect(rainDrops(-1)).toBe(0);
});

test('the drops are one thing to draw: streaks added to the picture, lit by the scene, the same drops every time', () => {
  const rain = new Constructive3DRain(), again = new Constructive3DRain();
  expect(rain.drops).toBeInstanceOf(Mesh);
  expect(rain.drops.visible).toBe(false);
  expect(rain.drops.geometry.getAttribute('drop').count).toBe(RAIN_DROPS * 4);
  expect(rain.drops.geometry.getIndex()!.count).toBe(RAIN_DROPS * 6);
  expect(Array.from(rain.drops.geometry.getAttribute('drop').array.slice(0, 64))).toEqual(Array.from(again.drops.geometry.getAttribute('drop').array.slice(0, 64)));
  // The four corners of a streak are one place: its two ends, each on one side and on the other. Two triangles make it.
  const drop = rain.drops.geometry.getAttribute('drop');
  for (let corner = 0; corner < 4; corner++) expect([drop.getX(corner), drop.getY(corner), drop.getZ(corner), drop.getW(corner)]).toEqual([drop.getX(0), drop.getY(0), drop.getZ(0), corner]);
  expect(Array.from(rain.drops.geometry.getIndex()!.array.slice(0, 12))).toEqual([0, 1, 2, 2, 1, 3, 4, 5, 6, 6, 5, 7]);
  const { material } = rain.drops;
  expect(material.blending).toBe(AdditiveBlending);
  expect(material.depthWrite).toBe(false);
  expect(material.lights).toBe(true);
  // (A streak leans any way on the picture, so its two triangles are seen from either side.)
  expect(material.side).toBe(DoubleSide);
  rain.apply(0.25, 3);
  expect(rain.drops.visible).toBe(true);
  expect(rain.drops.geometry.drawRange.count).toBe(RAIN_DROPS / 2 * 6);
  expect(material.uniforms.rainTime.value).toBe(3);
  rain.apply(0, 3);
  expect(rain.drops.visible).toBe(false);
});

test('no two drops are alike: many small and few large, a large one faster, longer and brighter, and more of them the harder it rains', () => {
  // The sizes that are drawn, least to most, by chance: half of them are in the first part of a millimetre.
  expect(rainSize(0, 0.7)).toBe(RAIN_SIZES[0]);
  expect(rainSize(1, 0.7)).toBeCloseTo(RAIN_SIZES[1], 9);
  expect(rainSize(0.5, 0.7) - RAIN_SIZES[0]).toBeLessThan(0.45);
  expect(rainSize(0.95, 0.7)).toBeGreaterThan(2.3);
  for (let chance = 0.1; chance < 1; chance += 0.1) expect(rainSize(chance, 0.7)).toBeGreaterThan(rainSize(chance - 0.1, 0.7));
  // Harder rain has larger drops: the sizes fall off more slowly.
  expect(rainSlope(1)).toBeLessThan(rainSlope(0.1));
  expect(rainSlope(1)).toBeCloseTo(4.1 * 50 ** -0.21, 9);
  expect(rainSize(0.9, 1)).toBeGreaterThan(rainSize(0.9, 0.1));
  // A drop falls as fast as the air lets it: 4 m a second at a millimetre, 6.5 at two, 8 at three, never 10.
  expect(rainSpeed(1)).toBeCloseTo(4.0, 1);
  expect(rainSpeed(2)).toBeCloseTo(6.55, 1);
  expect(Math.abs(rainSpeed(3) - RAIN_FALL)).toBeLessThan(0.1);
  expect(rainSpeed(RAIN_SIZES[1])).toBeLessThan(9.65);
  // So the streaks are of many lengths, the longest half as long again as the shortest, and of many brightnesses, by five times and more.
  expect(rainSpeed(RAIN_SIZES[1]) / rainSpeed(RAIN_SIZES[0])).toBeGreaterThan(1.5);
  expect(rainGlint(RAIN_SIZES[1]) / rainGlint(RAIN_SIZES[0])).toBeGreaterThan(5);
  expect(rainGlint(3) / rainGlint(1)).toBeGreaterThan(4);
  // Most of the drops that are drawn are bright enough to be seen: the middle one is over two thirds as bright as they are taken together.
  expect(rainGlint(rainSize(0.5, RAIN_STEADY)) / rainGlintMean(RAIN_STEADY)).toBeGreaterThan(0.67);
  expect(rainGlint(3)).toBeCloseTo(9 * RAIN_FALL / rainSpeed(3), 9);
  // In a steady rain they are together as bright as before: the mean of them is what each is measured against.
  const rain = new Constructive3DRain();
  rain.apply(RAIN_STEADY, 0);
  const sizes = rain.drops.material.uniforms.rainSizes.value as { x: number; y: number; z: number };
  expect(sizes.x).toBeCloseTo(rainSlope(RAIN_STEADY), 9);
  expect(sizes.y).toBeCloseTo(1 - Math.exp(-rainSlope(RAIN_STEADY) * (RAIN_SIZES[1] - RAIN_SIZES[0])), 9);
  expect(sizes.z).toBeCloseTo(rainGlintMean(RAIN_STEADY), 9);
  let mean = 0;
  for (let i = 0; i < 4000; i++) mean += rainGlint(rainSize((i + 0.5) / 4000, RAIN_STEADY)) / 4000;
  expect(rainGlintMean(RAIN_STEADY)).toBeCloseTo(mean, 1);
  // A downpour's drops are brighter, a drizzle's fainter, against the same measure.
  expect(rainGlintMean(1)).toBeGreaterThan(rainGlintMean(RAIN_STEADY));
  expect(rainGlintMean(0.1)).toBeLessThan(rainGlintMean(RAIN_STEADY));
  rain.apply(1, 0);
  expect((rain.drops.material.uniforms.rainSizes.value as { z: number }).z).toBeCloseTo(rainGlintMean(RAIN_STEADY), 9);
  // The shader has the same sizes, speeds and brightness, and a slow drop goes further with the wind for its fall.
  expect(rainVertex).toContain(`float size = ${RAIN_SIZES[0].toFixed(1)} - log(1.0 - fract(drop.x * 91.7 + drop.z * 37.3) * rainSizes.y) / rainSizes.x;`);
  expect(rainVertex).toContain('float speed = 9.65 - 10.30 * exp(-0.60 * size);');
  expect(rainVertex).toContain('vec3 way = vec3(rainWind.x * 8.0, -speed, rainWind.z * 8.0);');
  expect(rainVertex).toContain('float glint = size * size * 8.0 / (speed * rainSizes.z);');
});

test('a streak is as wide as its drop and the blur of the lens, never narrower than a dot of the picture: wide and soft near, thin and faint far', () => {
  // What the shader does, here: how many dots wide a streak is and how bright, for a drop this wide this far off, in a picture this high.
  const seen = (size: number, away: number, high = 900, lens = 2.747) => {
    const dot = 2 * away / (lens * high), wide = size * 0.001 + RAIN_LENS[0] * Math.abs(away - RAIN_LENS[1]) / RAIN_LENS[1];
    return { dots: Math.max(wide / dot, 1), bright: RAIN_SHINE * RAIN_SEEN / Math.max(wide, dot) };
  };
  expect(rainVertex).toContain('float away = -seen.z, dot1 = 2.0 * away / (projectionMatrix[1][1] * rainView.y);');
  expect(rainVertex).toContain(`float wide = size * 0.001 + ${RAIN_LENS[0].toFixed(4)} * abs(away - ${RAIN_LENS[1].toFixed(1)}) / ${RAIN_LENS[1].toFixed(1)};`);
  expect(rainVertex).toContain(`* ${RAIN_SEEN.toFixed(5)} / max(wide, dot1)`);
  // A drop an arm's length off is several dots wide; one across the street is one dot.
  expect(seen(2, 0.8).dots).toBeGreaterThan(3);
  expect(seen(2, 2).dots).toBeGreaterThan(1.5);
  expect(seen(2, 8).dots).toBe(1);
  expect(seen(2, 14).dots).toBe(1);
  // Thinner with distance, all the way to one dot.
  for (let away = 1; away < 6; away += 0.5) expect(seen(2, away + 0.5).dots).toBeLessThanOrEqual(seen(2, away).dots);
  // Past where it is a dot wide it fades as it goes off: at twice as far, half as bright. As it was: 3 over how far, in a picture 900 high.
  expect(seen(2, 16).bright / seen(2, 8).bright).toBeCloseTo(0.5, 6);
  expect(seen(2, 8).bright).toBeCloseTo(RAIN_SHINE * 3 / 8, 3);
  // Near, its light is spread over its width: fainter by the dot than one a few steps off, with as much light in all.
  expect(seen(2, 1).bright).toBeLessThan(seen(2, 4).bright);
  expect(seen(2, 1).bright * seen(2, 1).dots * (2 * 1 / (2.747 * 900))).toBeCloseTo(RAIN_SHINE * RAIN_SEEN, 9);
  // In a larger picture a far streak is still a dot wide: thinner on the page, and as bright in all.
  expect(seen(2, 12, 1800).dots).toBe(1);
  expect(seen(2, 12, 1800).bright).toBeCloseTo(2 * seen(2, 12).bright, 6);
  // The picture's size is taken from what is being drawn into, each time it is drawn.
  const rain = new Constructive3DRain(), view = rain.drops.material.uniforms.rainView.value as Vector2;
  expect([view.x, view.y]).toEqual([1600, 900]);
  const renderer = { getCurrentViewport: (target: Vector4) => target.set(0, 0, 1280, 720) } as unknown as WebGLRenderer;
  (rain.drops.onBeforeRender as unknown as (renderer: WebGLRenderer) => void)(renderer);
  expect([view.x, view.y]).toEqual([1280, 720]);
  // Its edge is soft by half a dot each side, and a streak behind the eye is not drawn.
  expect(rainVertex).toContain('float half1 = 0.5 * dots + 0.5;');
  expect(rainVertex).toContain('if (min(-from.z, -to2.z) < 0.08)');
  expect(rainFragment).toContain('clamp(vAcross.y + 0.5 - abs(vAcross.x), 0.0, 1.0)');
});

test('a drop is a streak as long as it falls while the shutter is open, brightest with a lamp beyond it', () => {
  expect(RAIN_FALL * RAIN_SHUTTER).toBeGreaterThan(0.15);
  expect(RAIN_FALL * RAIN_SHUTTER).toBeLessThan(0.4);
  // Toward the lamp it is many times what it is away from it.
  expect((RAIN_ONWARD[0] + RAIN_ONWARD[1]) / RAIN_ONWARD[0]).toBeGreaterThan(8);
  expect(rainVertex).toContain('pointLights[i].color * rainOnward(');
  expect(rainVertex).toContain('spotLights[i].color * within * rainOnward(');
  // It keeps its place as the eye moves, and falls out of the bottom of the box and in at the top.
  expect(rainVertex).toContain('mod(at - cameraPosition, rainBox)');
});

test('world rain draws the rain, thickens the air, and wets the ground and rings its puddles; without it there is none', () => {
  const dry = drawn('world sky on');
  expect(dry.scene.getObjectByName('@world/rain')).toBeUndefined();
  expect(waterFrame.rain.value).toBe(0);
  const clear = dry.scene.fog ? (dry.scene.fog as unknown as { density: number }).density : 0;
  const wet = drawn('world sky on', 'world rain 0.5');
  const lines = wet.scene.getObjectByName('@world/rain') as Mesh;
  expect(lines.visible).toBe(true);
  expect(lines.geometry.drawRange.count).toBe(rainDrops(0.5) * 6);
  expect((lines.material as ShaderMaterial).uniforms.rainTime.value).toBe(0);
  expect(waterFrame.rain.value).toBe(0.5);
  expect(waterFrame.wet.value).toBe(rainWet(0, 0.5));
  if (wet.scene.fog) expect((wet.scene.fog as unknown as { density: number }).density - clear).toBeCloseTo(0.5 * RAIN_VEIL, 6);
  // When it stops, the rain is taken away, and the ground is as wet as the scene says.
  wet.applyFrameSnapshot(value(evaluateFrame(value(compileScene({ path: 'memory', text: 'world sky on\nworld wet 0.4' })), 0)));
  expect(wet.scene.getObjectByName('@world/rain')).toBeUndefined();
  expect(waterFrame.wet.value).toBe(0.4);
  expect(waterFrame.rain.value).toBe(0);
});
