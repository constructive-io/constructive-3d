import { celestialToScene } from '@constructive-3d/core';
import { AdditiveBlending, Vector3 } from 'three';

import { catalogueStars, Constructive3DStars, faintStars, STAR_BLUR_LEAST, starBlur, starColour, starLux, starSteadiness } from '../dist/stars.js';

test('the bright stars are the real ones, where the catalogue has them', () => {
  const stars = catalogueStars();
  expect(stars).toHaveLength(1630);
  // Brightest first: the Dog Star, then Canopus.
  expect(stars[0].magnitude).toBeCloseTo(-1.46, 1);
  expect(stars[0].rightAscension).toBeCloseTo(101.287, 1);
  expect(stars[0].declination).toBeCloseTo(-16.716, 1);
  expect(stars[1].declination).toBeCloseTo(-52.7, 1);
  for (let i = 1; i < stars.length; i++) expect(stars[i].magnitude).toBeGreaterThanOrEqual(stars[i - 1].magnitude);
  expect(stars[stars.length - 1].magnitude).toBeLessThan(5.02);
  const near = (ra: number, dec: number) => stars.find(star => Math.abs(star.rightAscension - ra) < 0.2 && Math.abs(star.declination - dec) < 0.2);
  // Vega is blue-white, Betelgeuse is red, and the pole star is within a degree of the pole.
  expect(near(279.23, 38.78)!.magnitude).toBeCloseTo(0.03, 1);
  expect(near(279.23, 38.78)!.colour).toBeLessThan(0.1);
  expect(near(88.79, 7.41)!.colour).toBeGreaterThan(1.5);
  expect(stars.find(star => star.declination > 89 && star.magnitude < 2.5)).toBeDefined();
  // As many more at each magnitude as the sky has: about 50 to the second, 170 to the third, 520 to the fourth.
  const count = (limit: number) => stars.filter(star => star.magnitude <= limit).length;
  expect(count(2)).toBeGreaterThan(40);
  expect(count(2)).toBeLessThan(60);
  expect(count(4)).toBeGreaterThan(480);
  expect(count(4)).toBeLessThan(560);
});

test('the faint stars come from a seed: the same every time, even over the sphere, more of them the fainter', () => {
  const stars = faintStars(), again = faintStars(), other = faintStars(7);
  expect(stars).toEqual(again);
  expect(other[0]).not.toEqual(stars[0]);
  expect(stars).toHaveLength(6800);
  for (const star of stars) {
    expect(star.magnitude).toBeGreaterThanOrEqual(5);
    expect(star.magnitude).toBeLessThanOrEqual(6.5);
    expect(Math.abs(star.declination)).toBeLessThanOrEqual(90);
  }
  const between = (from: number, to: number) => stars.filter(star => star.magnitude >= from && star.magnitude < to).length;
  expect(between(6, 6.5)).toBeGreaterThan(between(5.5, 6) * 1.4);
  expect(between(5.5, 6)).toBeGreaterThan(between(5, 5.5) * 1.4);
  // Half of them north of the equator, and a quarter in each quarter of the clock.
  const north = stars.filter(star => star.declination > 0).length, first = stars.filter(star => star.rightAscension < 90).length;
  expect(Math.abs(north / stars.length - 0.5)).toBeLessThan(0.03);
  expect(Math.abs(first / stars.length - 0.25)).toBeLessThan(0.03);
});

test('a star has its true light and its colour', () => {
  expect(starLux(0)).toBeCloseTo(2.54e-6, 8);
  expect(starLux(0) / starLux(5)).toBeCloseTo(100, 6);
  const blue = starColour(-0.2), white = starColour(0.3), red = starColour(1.6);
  expect(blue[2]).toBe(1);
  expect(blue[0]).toBeLessThan(0.8);
  expect(Math.min(...white)).toBeGreaterThan(0.85);
  expect(red[0]).toBe(1);
  expect(red[2]).toBeLessThan(0.5);
});

test('the stars are points of light drawn just after the sky, and turn with the sidereal time about the pole', () => {
  const stars = new Constructive3DStars(), { points } = stars, material = points.material;
  expect(points.geometry.getAttribute('position').count).toBe(1630 + 6800);
  expect(material.blending).toBe(AdditiveBlending);
  expect(material.transparent).toBe(false);
  expect(material.depthTest).toBe(false);
  expect(material.depthWrite).toBe(false);
  expect(points.renderOrder).toBe(-1e30);
  expect(points.frustumCulled).toBe(false);
  // The light of the first is the Dog Star's, in lux, whatever its colour.
  const light = points.geometry.getAttribute('light');
  expect((0.2126 * light.getX(0) + 0.7152 * light.getY(0) + 0.0722 * light.getZ(0)) / starLux(-1.46)).toBeCloseTo(1, 1);
  // Where the sphere is laid on the scene is where the core says a right ascension and declination are.
  const lat = 37.78, catalogue = catalogueStars();
  for (const sidereal of [0, 77, 213.4]) {
    stars.turn(lat, sidereal);
    for (const i of [0, 4, 100, 1629]) {
      const position = points.geometry.getAttribute('position'), seen = new Vector3(position.getX(i), position.getY(i), position.getZ(i)).applyMatrix4(points.matrix);
      const there = celestialToScene(catalogue[i].rightAscension, catalogue[i].declination, lat, sidereal);
      expect(seen.x).toBeCloseTo(there[0], 5);
      expect(seen.y).toBeCloseTo(there[1], 5);
      expect(seen.z).toBeCloseTo(there[2], 5);
    }
  }
  // The pole star keeps its place, due north and as high as the latitude; a star on the equator crosses the sky.
  const pole = catalogue.findIndex(star => star.declination > 89), equator = catalogue.findIndex(star => Math.abs(star.declination) < 1);
  const at = (index: number, sidereal: number) => {
    stars.turn(lat, sidereal);
    const position = points.geometry.getAttribute('position');
    return new Vector3(position.getX(index), position.getY(index), position.getZ(index)).applyMatrix4(points.matrix);
  };
  expect(at(pole, 0).distanceTo(at(pole, 180))).toBeLessThan(0.03);
  expect(Math.asin(at(pole, 0).y) * 180 / Math.PI).toBeGreaterThan(lat - 1);
  expect(at(pole, 0).z).toBeLessThan(0);
  expect(at(equator, 0).distanceTo(at(equator, 90))).toBeGreaterThan(1);
  // What draws them: each star's light over the piece of sky a pixel takes in, shared out over a small blur; less
  // of it the lower the star, and less blue than red; through the scene's haze and the mist over its fog.
  for (const part of ['float mass = 1.0 / (up + 0.025 * exp(-11.0 * up));', 'vec3 through = exp(-vec3(0.11, 0.16, 0.26) * mass);',
    'vLight = light * through * past * view.x * view.y * view.y / (6.2831853 * vWide * vWide) * smoothstep(-0.01, 0.02, h);',
    'float past = exp(-sunHaze.x * exp(-max(cameraPosition.y, 0.0) / sunHaze.y) / max(h + 0.02, 0.03));',
    'if (mist.y > 0.0 && over >= 0.0) past *= exp(-mist.y * mist.z * exp(-min(over / mist.z, 40.0)) / max(h, 0.0005));'])
    expect(material.vertexShader).toContain(part);
  expect(material.fragmentShader).toContain('gl_FragColor = vec4(vLight * exp(-dot(from, from) / (2.0 * vWide * vWide)), 1.0);');
  // Before each picture they are told what a lux is worth, how many pixels there are to the radian, and the mist.
  stars.gain = 1.2;
  const renderer = { getRenderTarget: () => ({ width: 1600, height: 1000 }) }, camera = { projectionMatrix: { elements: Object.assign(new Array(16).fill(0), { 5: 1 / Math.tan(22.5 * Math.PI / 180) }) } };
  const scene = { userData: { constructive3dMist: new Vector3(470, 0.0009, 40) } };
  (points.onBeforeRender as unknown as (...args: unknown[]) => void)(renderer, scene, camera);
  expect(material.uniforms.view.value.x).toBe(1.2);
  expect(material.uniforms.view.value.y).toBeCloseTo(500 / Math.tan(22.5 * Math.PI / 180), 6);
  expect(material.uniforms.view.value.z).toBeCloseTo(1, 9);
  expect(material.uniforms.mist.value.toArray()).toEqual([470, 0.0009, 40]);
  (points.onBeforeRender as unknown as (...args: unknown[]) => void)(renderer, { userData: {} }, camera);
  expect(material.uniforms.mist.value.toArray()).toEqual([0, 0, 0]);
  stars.dispose();
});

test('a star is blurred widely enough to be steady as a camera turns, in a picture of any size', () => {
  // The same share of a large picture, and a whole pixel in a small one.
  expect(STAR_BLUR_LEAST).toBe(1);
  expect(starBlur(600)).toBe(1);
  expect(starBlur(1000)).toBe(1);
  expect(starBlur(2160)).toBeCloseTo(1.728, 9);
  // The light of a blurred point, read at the middles of the pixels, with the point anywhere in a pixel.
  const read = (blur: number, x: number, y: number) => {
    let most = 0, sum = 0;
    for (let j = -8; j <= 8; j++) for (let i = -8; i <= 8; i++) {
      const light = Math.exp(-((i - x) ** 2 + (j - y) ** 2) / (2 * blur * blur)) / (2 * Math.PI * blur * blur);
      most = Math.max(most, light);
      sum += light;
    }
    return { most, sum };
  };
  for (const height of [318, 600, 1000, 2160]) {
    const blur = starBlur(height), middle = read(blur, 0, 0), corner = read(blur, 0.5, 0.5);
    // All its light is there wherever it is, to a part in ten thousand.
    for (const [x, y] of [[0, 0], [0.5, 0.5], [0.5, 0], [0.31, 0.17]]) expect(read(blur, x, y).sum).toBeCloseTo(1, 4);
    // Its brightest pixel keeps over three quarters of its light at the worst place (it kept three fifths at 0.7).
    expect(corner.most / middle.most).toBeCloseTo(starSteadiness(blur), 9);
    expect(corner.most / middle.most).toBeGreaterThan(0.77);
  }
  expect(starSteadiness(0.7)).toBeLessThan(0.61);
  // Before each picture the stars are told the blur for that picture's height.
  const stars = new Constructive3DStars(), camera = { projectionMatrix: { elements: Object.assign(new Array(16).fill(0), { 5: 2 }) } };
  for (const height of [318, 600, 2160]) {
    (stars.points.onBeforeRender as unknown as (...args: unknown[]) => void)({ getRenderTarget: () => ({ width: height * 1.6, height }) }, { userData: {} }, camera);
    expect(stars.points.material.uniforms.view.value.z).toBeCloseTo(starBlur(height), 9);
  }
});
