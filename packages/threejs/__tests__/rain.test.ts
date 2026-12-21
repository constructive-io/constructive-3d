import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';
import { AdditiveBlending, type LineSegments, type ShaderMaterial } from 'three';

import {
  Constructive3DRain, Constructive3DThreeScene, RAIN_DROPS, RAIN_FALL, RAIN_ONWARD, RAIN_SHUTTER, RAIN_VEIL, RAIN_WET, rainDrops, rainVertex, rainWet, waterFrame,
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

test('the drops are one thing to draw: lines added to the picture, lit by the scene, the same drops every time', () => {
  const rain = new Constructive3DRain(), again = new Constructive3DRain();
  expect(rain.lines.visible).toBe(false);
  expect(rain.lines.geometry.getAttribute('drop').count).toBe(RAIN_DROPS * 2);
  expect(Array.from(rain.lines.geometry.getAttribute('drop').array.slice(0, 64))).toEqual(Array.from(again.lines.geometry.getAttribute('drop').array.slice(0, 64)));
  // The two ends of a drop are one place, and the second is where it is when the shutter shuts.
  const drop = rain.lines.geometry.getAttribute('drop');
  expect([drop.getX(0), drop.getY(0), drop.getZ(0), drop.getW(0)]).toEqual([drop.getX(1), drop.getY(1), drop.getZ(1), 0]);
  expect(drop.getW(1)).toBe(1);
  const { material } = rain.lines;
  expect(material.blending).toBe(AdditiveBlending);
  expect(material.depthWrite).toBe(false);
  expect(material.lights).toBe(true);
  rain.apply(0.25, 3);
  expect(rain.lines.visible).toBe(true);
  expect(rain.lines.geometry.drawRange.count).toBe(RAIN_DROPS);
  expect(material.uniforms.rainTime.value).toBe(3);
  rain.apply(0, 3);
  expect(rain.lines.visible).toBe(false);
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
  const lines = wet.scene.getObjectByName('@world/rain') as LineSegments;
  expect(lines.visible).toBe(true);
  expect(lines.geometry.drawRange.count).toBe(rainDrops(0.5) * 2);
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
