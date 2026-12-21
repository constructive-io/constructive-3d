import { celestialToScene } from '@constructive-3d/core';
import { AdditiveBlending, Vector3 } from 'three';

import { DUST_LIGHT, FAINT_STAR_LUX, FAINT_STARS_EVERYWHERE, MILKY_WAY_COLOUR, MILKY_WAY_COLOUR_USUAL, faintSkyPicture, faintStarLight, GALAXIES, galaxyLight, skyPatch } from '../dist/milky-way.js';
import {
  catalogueStars, Constructive3DStars, FAINT_SKY_FROM, faintStars, STAR_BLUR_LEAST, STAR_MOST, STAR_VEIL, STAR_VEIL_LEAST, STAR_VEIL_WITHIN, starBlur, starColour,
  starImage, starLux, starSteadiness, starVeil, starVeilShare,
} from '../dist/stars.js';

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
    'vLight = light * through * past * view.x * smoothstep(-0.01, 0.02, h);',
    'float past = exp(-sunHaze.x * exp(-max(cameraPosition.y, 0.0) / sunHaze.y) / max(h + 0.02, 0.03));',
    'if (mist.y > 0.0 && over >= 0.0) past *= exp(-mist.y * mist.z * exp(-min(over / mist.z, 40.0)) / max(h, 0.0005));'])
    expect(material.vertexShader).toContain(part);
  expect(material.fragmentShader).toContain('vec3 seen = vLight * (vImage.y * exp(-square / (2.0 * view.z * view.z)) + max(starVeil(sqrt(square) / vImage.w) - vImage.z, 0.0));');
  // What is over white is taken in less and less, with its colour kept: no pixel of a star is over four whites.
  expect(STAR_MOST).toBe(4);
  expect(material.fragmentShader).toContain('gl_FragColor = vec4(seen / (1.0 + dot(seen, vec3(0.2126, 0.7152, 0.0722)) / 4.0), 1.0);');
  // (In a picture 1,000 high with a 60 degree view on a moonless night: the Dog Star's middle is 13 whites and is
  // drawn at 3; a first-magnitude star's is 1.45 and is still over white; a third-magnitude star's is hardly changed.)
  const middle = (magnitude: number) => starImage(13.8 * starLux(magnitude), 500 / Math.tan(Math.PI / 6), starBlur(1000)).at(0), most = (light: number) => light / (1 + light / STAR_MOST);
  expect(middle(-1.46)).toBeGreaterThan(12);
  expect(most(middle(-1.46))).toBeLessThan(3.2);
  expect(most(middle(1))).toBeGreaterThan(1);
  expect(most(middle(3)) / middle(3)).toBeGreaterThan(0.94);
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

test('a bright star is bigger than a faint one by the veil an eye spreads round a point, and has the same light', () => {
  // The veil: ten over the cube of the angle and five over its square, a stated number of times, never nearer than a tenth of a degree.
  expect(STAR_VEIL).toBe(1.5);
  expect(starVeil(1)).toBeCloseTo(STAR_VEIL * (10 / Math.hypot(1, STAR_VEIL_WITHIN) ** 3 + 5 / Math.hypot(1, STAR_VEIL_WITHIN) ** 2), 9);
  expect(starVeil(0)).toBeCloseTo(STAR_VEIL * 10500, 6);
  expect(starVeil(2) / starVeil(1)).toBeLessThan(0.2);
  // How a star is drawn in a picture 1,000 pixels high with a 45 degree view: a lux worth 13.8 at night.
  const scale = 500 / Math.tan(22.5 * Math.PI / 180), wide = starBlur(1000), degree = scale * Math.PI / 180;
  const sum = (light: number, most?: number) => {
    const image = starImage(light, scale, wide, most);
    let all = 0;
    for (let y = -70; y <= 70; y++) for (let x = -70; x <= 70; x++) all += image.at(Math.hypot(x, y));
    return { image, all: all / (light * scale * scale) };
  };
  const bright = sum(13.8 * starLux(0)), middling = sum(13.8 * starLux(3)), faint = sum(13.8 * starLux(6.5));
  // All of each star's light is in its picture, and no more: within 2 in 100, the sharp image and the veil together.
  for (const star of [bright, middling, faint]) expect(Math.abs(star.all - 1)).toBeLessThan(0.02);
  // A faint star is hardly wider than its blur, and a fainter one no wider; a first-magnitude one is drawn many times wider.
  expect(faint.image.radius).toBeLessThan(3 * wide + 1.5);
  expect(sum(13.8 * starLux(9)).image.radius).toBeCloseTo(3 * wide + 0.5, 9);
  expect(bright.image.radius).toBeGreaterThan(4 * faint.image.radius);
  expect(middling.image.radius).toBeGreaterThan(faint.image.radius);
  expect(middling.image.radius).toBeLessThan(bright.image.radius);
  // The veil is dropped where it is too dim to tell, and nothing is left at the edge of what is drawn.
  expect(bright.image.at(bright.image.radius)).toBeCloseTo(0, 9);
  expect(bright.image.at(bright.image.radius + 1)).toBe(0);
  expect(starVeil(bright.image.radius / degree) * 13.8 * starLux(0)).toBeLessThan(2.5 * STAR_VEIL_LEAST);
  // What a bright star's veil is beside the sky: brighter than a dark sky's own glow a fifth of a degree off; a
  // faint star's is under it at twice the blur from the star's middle.
  const sky = 13.8 * 2e-4;
  expect(bright.image.at(0.2 * degree)).toBeGreaterThan(5 * sky);
  expect(faint.image.at(0.2 * degree)).toBeLessThan(0.5 * sky);
  // The veil's share of the light: a fifth for a wide star, less for a small one, and it is taken from the sharp image.
  expect(starVeilShare(2)).toBeGreaterThan(0.3);
  expect(starVeilShare(2)).toBeLessThan(0.6);
  expect(starVeilShare(0.15)).toBeLessThan(starVeilShare(2));
  // A point is never drawn wider than it is allowed.
  expect(sum(13.8 * starLux(-1.46), 40).image.radius).toBe(20);
  const stars = new Constructive3DStars();
  expect(stars.points.material.vertexShader).toContain('gl_PointSize = 2.0 * radius;');
  expect(stars.points.material.uniforms.most.value).toBe(64);
});

test('the faint stars are summed by patch of sky: the Milky Way, its dark lanes and the two Clouds, in true measure', () => {
  // A patch of the sky by its direction: twelve faces of side by side patches, a patch's quarters together.
  expect(skyPatch(1, 45, 80)).toBe(0);
  expect(skyPatch(1, 135, 80)).toBe(1);
  expect(skyPatch(1, 0, 0)).toBe(4);
  expect(skyPatch(1, 45, -80)).toBe(8);
  for (const [ra, dec] of [[10, 20], [200, -47], [359, 88], [123, -5]]) expect(skyPatch(128, ra, dec) >> 2).toBe(skyPatch(64, ra, dec));
  const seen = new Set<number>();
  for (let dec = -89.5; dec < 90; dec += 0.7) for (let ra = 0.1; ra < 360; ra += 0.7 / Math.max(Math.cos(dec * Math.PI / 180), 0.02)) seen.add(skyPatch(16, ra, dec));
  expect(seen.size).toBe(12 * 16 * 16);
  const { side, light, colourSide, colour } = faintStarLight();
  expect(side).toBe(128);
  expect(light).toHaveLength(12 * 128 * 128);
  expect(colour).toHaveLength(12 * colourSide * colourSide);
  expect(faintStarLight().light).toBe(light);
  // Where things are, by galactic longitude and latitude (the pole of the Milky Way and its middle among the stars).
  const pole = [192.8595, 27.1283], centre = [266.405, -28.936];
  const rad = Math.PI / 180, unit = ([ra, dec]: number[]) => [Math.cos(dec * rad) * Math.cos(ra * rad), Math.cos(dec * rad) * Math.sin(ra * rad), Math.sin(dec * rad)];
  const z = unit(pole), x = unit(centre), y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const at = (l: number, b: number) => {
    const v = [0, 1, 2].map(i => Math.cos(b * rad) * (Math.cos(l * rad) * x[i] + Math.sin(l * rad) * y[i]) + Math.sin(b * rad) * z[i]);
    return light[skyPatch(side, (Math.atan2(v[1], v[0]) / rad + 360) % 360, Math.asin(v[2]) / rad)];
  };
  const mean = (b: number) => { let sum = 0; for (let l = 0; l < 360; l += 2) sum += at(l, b); return sum / 180; };
  // In tenth-magnitude stars to the square degree: 25 to 30 at the poles, some hundreds along the band, over a
  // thousand in the great cloud below the centre; and the dark lane through Aquila far under the band either side.
  expect(at(0, 89)).toBeGreaterThan(20);
  expect(at(0, 89)).toBeLessThan(36);
  expect(at(0, -89)).toBeLessThan(36);
  expect(FAINT_STARS_EVERYWHERE).toBe(27);
  expect(mean(0)).toBeGreaterThan(6 * mean(60));
  expect(mean(-3)).toBeGreaterThan(200);
  expect(at(1, -3.5)).toBeGreaterThan(700);
  expect(at(30, 3)).toBeLessThan(0.25 * at(27, -3));
  expect(at(180, 0)).toBeLessThan(0.4 * at(27, -3));
  // The two Clouds are in it, far from the band, each many times what is round it.
  expect(at(280.5, -32.9)).toBeGreaterThan(5 * at(270, -45));
  expect(at(302.8, -44.3)).toBeGreaterThan(4 * at(315, -55));
  // The colour of the summed light: warm toward the centre, where the stars are old and seen through dust.
  const tint = (l: number, b: number) => {
    const v = [0, 1, 2].map(i => Math.cos(b * rad) * (Math.cos(l * rad) * x[i] + Math.sin(l * rad) * y[i]) + Math.sin(b * rad) * z[i]);
    return colour[skyPatch(colourSide, (Math.atan2(v[1], v[0]) / rad + 360) % 360, Math.asin(v[2]) / rad)];
  };
  expect(tint(2, -4)).toBeGreaterThan(tint(180, -4) + 0.2);
  // One of those to the square degree, in lux to the steradian.
  expect(FAINT_STAR_LUX).toBeCloseTo(8.34e-7, 9);
});

test('the faint light of the sky is a picture of the whole sky, with only what is over the stars there are everywhere', () => {
  const { width, height, data } = faintSkyPicture(256);
  expect([width, height, data.length]).toEqual([256, 128, 256 * 128 * 2]);
  const at = (ra: number, dec: number) => data[(Math.floor((dec + 90) / 180 * height) * width + Math.floor(ra / 360 * width)) * 2];
  // Nothing at the pole of the Milky Way; the great cloud of Sagittarius several times a dark sky's own two
  // ten-thousandths of a lux to the steradian.
  expect(at(192.86, 27.13)).toBeLessThan(0.1);
  expect(at(270, -30)).toBeGreaterThan(4);
  expect(at(270, -30)).toBeLessThan(15);
  for (let i = 0; i < data.length; i += 2) expect(data[i]).toBeGreaterThanOrEqual(0);
  // It is the stars' light and a third as much again, which the dust between them sends on; and its colour is
  // told from the sky's usual by half as much again as it measures: warm toward the centre, pale along the arms.
  expect(DUST_LIGHT).toBe(1.3);
  expect([MILKY_WAY_COLOUR, MILKY_WAY_COLOUR_USUAL]).toEqual([1.5, 0.85]);
  const colour = (ra: number, dec: number) => data[(Math.floor((dec + 90) / 180 * height) * width + Math.floor(ra / 360 * width)) * 2 + 1];
  expect(colour(268, -30)).toBeGreaterThan(1.2);
  expect(colour(192.86, 27.13)).toBeLessThan(0.85);
  // The galaxies an eye can find, as facts: where, how bright in all, how long, how narrow, which way.
  expect(GALAXIES.map(galaxy => galaxy.name)).toEqual(['Andromeda', 'Triangulum']);
  const [andromeda, triangulum] = GALAXIES;
  expect(andromeda.rightAscension).toBeCloseTo(10.68, 1);
  expect(andromeda.declination).toBeCloseTo(41.27, 1);
  // All of a galaxy's light is the light at its middle times 6.28 times its length squared times its ratio.
  const whole = (galaxy: typeof andromeda) => galaxyLight(galaxy) * 2 * Math.PI * (galaxy.length * Math.PI / 180) ** 2 * galaxy.ratio;
  expect(whole(andromeda)).toBeCloseTo(starLux(3.44), 12);
  expect(whole(triangulum)).toBeCloseTo(starLux(5.72), 12);
  // Its middle is several times a dark sky; three lengths out it is under a third of one.
  expect(galaxyLight(andromeda)).toBeGreaterThan(4 * 2e-4);
  expect(galaxyLight(andromeda) * Math.exp(-3)).toBeLessThan(0.33 * 2e-4);
});

test('the faint sky is drawn with the stars: it turns with them, is dimmed as they are, and only when a lux is worth enough', () => {
  const stars = new Constructive3DStars(), { faint, points } = stars;
  expect(faint.parent).toBe(points);
  expect(faint.name).toBe('@world/faint-sky');
  expect(faint.renderOrder).toBe(points.renderOrder);
  expect(faint.frustumCulled).toBe(false);
  expect(faint.material.blending).toBe(AdditiveBlending);
  expect(faint.material.depthTest).toBe(false);
  expect(faint.material.depthWrite).toBe(false);
  // It shares what the stars are told: what a lux is worth, the haze, the mist.
  for (const name of ['view', 'sunHaze', 'mist', 'transformSky']) expect(faint.material.uniforms[name]).toBe(points.material.uniforms[name]);
  // By day and at dusk it is not drawn at all, and its picture is not made until it is wanted.
  expect(faint.visible).toBe(false);
  expect(faint.material.uniforms.faint.value).toBeNull();
  stars.gain = FAINT_SKY_FROM / 2;
  expect(faint.visible).toBe(false);
  expect(faint.material.uniforms.faint.value).toBeNull();
  stars.gain = 13.8;
  expect(stars.gain).toBe(13.8);
  expect(faint.visible).toBe(true);
  const picture = faint.material.uniforms.faint.value;
  expect([picture.image.width, picture.image.height]).toEqual([1024, 512]);
  stars.gain = 0.001;
  expect(faint.visible).toBe(false);
  // The galaxies are where the catalogue's stars would be: a unit direction each, and the light at the middle.
  const at = faint.material.uniforms.galaxyAt.value[0], there = celestialToScene(GALAXIES[0].rightAscension, GALAXIES[0].declination, 37.78, 77);
  stars.turn(37.78, 77);
  const seen = new Vector3(at.x, at.y, at.z).applyMatrix4(points.matrix);
  expect(seen.x).toBeCloseTo(there[0], 5);
  expect(seen.y).toBeCloseTo(there[1], 5);
  expect(seen.z).toBeCloseTo(there[2], 5);
  expect(at.w).toBeCloseTo(galaxyLight(GALAXIES[0]), 12);
  // Its longer axis lies across the line of sight, and one over its length is in radians.
  const along = faint.material.uniforms.galaxyAlong.value[0];
  expect(along.x * at.x + along.y * at.y + along.z * at.z).toBeCloseTo(0, 6);
  expect(along.w).toBeCloseTo(1 / (GALAXIES[0].length * Math.PI / 180), 6);
  for (const part of ['float mass = 1.0 / (up + 0.025 * exp(-11.0 * up));', 'vec3 through = exp(-vec3(0.11, 0.16, 0.26) * mass);',
    'gl_FragColor = vec4(light * through * past * view.x * smoothstep(-0.01, 0.02, h), 1.0);'])
    expect(faint.material.fragmentShader).toContain(part);
});
