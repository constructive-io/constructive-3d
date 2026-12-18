import { atmosphereLight, clearAir, skyPicture, sunAt, transmittance } from '../src/atmosphere';

const at = (picture: ReturnType<typeof skyPicture>, x: number, y: number) =>
  Array.from(picture.data.slice((y * picture.width + x) * 4, (y * picture.width + x) * 4 + 3));

test('the air takes blue out of a low sun and leaves a high one nearly white', () => {
  const noon = transmittance(1, clearAir), low = transmittance(0.03, clearAir);
  expect(noon[0]).toBeGreaterThan(0.85);
  expect(noon[2]).toBeGreaterThan(0.6);
  expect(low[0]).toBeGreaterThan(low[1]);
  expect(low[1]).toBeGreaterThan(low[2] * 2);
});

test('the light is a white sun at noon, an amber one low down and the moon at night', () => {
  const noon = atmosphereLight([0, 1, 0]), dusk = atmosphereLight([1, 0.04, 0]), night = atmosphereLight([0.5, -0.6, 0.2]);
  expect(noon.moon).toBe(false);
  expect(noon.power).toBeGreaterThan(1.5);
  expect(noon.power).toBeLessThan(2.1);
  expect(noon.color[2]).toBeGreaterThan(0.75);
  expect(dusk.power).toBeLessThan(noon.power * 0.6);
  expect(dusk.color[2]).toBeLessThan(0.45);
  expect(dusk.direction[1]).toBeGreaterThan(0.045);
  expect(night.moon).toBe(true);
  expect(night.night).toBe(1);
  expect(night.direction[1]).toBeGreaterThan(0.4);
  expect(night.sun).toEqual([0, 0, 0]);
});

test('a cloud is still lit after the ground is dark', () => {
  const ground = atmosphereLight([1, -0.05, 0]).sun, cloud = sunAt(-0.05, 9);
  expect(Math.max(...ground)).toBeLessThan(0.01);
  expect(cloud[0]).toBeGreaterThan(0.05);
  expect(cloud[0]).toBeGreaterThan(cloud[2]);
});

test('the sky at noon is blue, deeper overhead and paler at the horizon', () => {
  const sky = skyPicture([0.3, 0.9, 0.2], clearAir, undefined, 64, 32);
  expect(sky.zenith[2]).toBeGreaterThan(sky.zenith[0] * 2);
  expect(sky.horizon[0]).toBeGreaterThan(sky.zenith[0] * 1.5);
  expect(Math.max(...sky.horizon)).toBeLessThan(4);
  for (const value of sky.data) expect(Number.isFinite(value)).toBe(true);
});

test('the sky at sunset is warm toward the sun and dark at night', () => {
  // Columns run round from -x: the sun is at +x, column width/2.
  const dusk = skyPicture([1, 0.02, 0], clearAir, undefined, 64, 32);
  const toward = at(dusk, 32, 17), away = at(dusk, 0, 17);
  expect(toward[0]).toBeGreaterThan(toward[2]);
  expect(toward[0]).toBeGreaterThan(away[0] * 1.5);
  const night = skyPicture([0.2, -0.8, 0.1], clearAir, undefined, 64, 32);
  expect(Math.max(...night.zenith)).toBeLessThan(0.03);
  expect(night.zenith[2]).toBeGreaterThan(night.zenith[0]);
});

test('more dust whitens the sky, and a ground colour fills the lower half', () => {
  const clear = skyPicture([0.3, 0.6, 0.2], clearAir, undefined, 64, 32), dusty = skyPicture([0.3, 0.6, 0.2], { ...clearAir, dust: 6 }, undefined, 64, 32);
  expect(dusty.horizon[0] / dusty.horizon[2]).toBeGreaterThan(clear.horizon[0] / clear.horizon[2]);
  const ground = skyPicture([0, 1, 0], clearAir, [0.5, 0.25, 0.125], 64, 32);
  expect(at(ground, 10, 0)).toEqual([0.5, 0.25, 0.125]);
  expect(at(ground, 40, 15)).toEqual([0.5, 0.25, 0.125]);
  expect(at(clear, 10, 0)[1]).toBeLessThan(clear.horizon[1] * 0.6);
});
