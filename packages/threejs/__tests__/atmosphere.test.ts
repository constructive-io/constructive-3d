import {
  atmosphereLight, clearAir, cloudedPicture, type CloudSheet, moonAt, moonlight, nightGain, nightLux, skyPicture, sunAt, TOWN_SEEN, TOWN_SKY_LUX,
  TOWN_HAZE, TOWN_UNDER, townAir, townAirShader, townGlow, townSky, townUnder, transmittance,
} from '../src/atmosphere';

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
  const full = { direction: [-0.5, 0.6, -0.2] as const, phase: 0 };
  const noon = atmosphereLight([0, 1, 0]), dusk = atmosphereLight([1, 0.04, 0]), night = atmosphereLight([0.5, -0.6, 0.2], clearAir, full);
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
  // It is the moon of the scene's place and time: where that moon is, a sixth of the noon sun when it is full
  // and high, and nearly white. A crescent four days old has a hundredth of that light, and is given as a tenth, as
  // an eye that has followed it into the dark has it. A moon that is down gives nothing.
  const length = Math.hypot(...full.direction);
  expect(night.direction[0]).toBeCloseTo(full.direction[0] / length, 9);
  expect(night.power).toBeGreaterThan(0.2);
  expect(night.power).toBeLessThan(0.34);
  expect(Math.min(...night.color)).toBeGreaterThan(0.7);
  expect(Math.max(...night.color)).toBe(1);
  const crescent = atmosphereLight([0.5, -0.6, 0.2], clearAir, { ...full, phase: 135 });
  expect(crescent.moon).toBe(true);
  expect(crescent.power).toBeLessThan(night.power * 0.15);
  expect(crescent.power).toBeGreaterThan(night.power * 0.04);
  expect(crescent.gain).toBeGreaterThan(night.gain * 4);
  for (const none of [atmosphereLight([0.5, -0.6, 0.2]), atmosphereLight([0.5, -0.6, 0.2], clearAir, { direction: [0.3, -0.4, 0.1], phase: 0 })]) {
    expect(none.moon).toBe(false);
    expect(none.power).toBe(0);
    expect(none.direction).toEqual([0, 1, 0]);
    expect(none.night).toBe(1);
  }
  // With the sun up the moon changes nothing, though it is in the sky.
  const both = atmosphereLight([1, 0.04, 0], clearAir, full);
  expect({ ...both, gain: 0 }).toEqual({ ...dusk, gain: 0 });
  expect(both.gain / dusk.gain).toBeCloseTo(1, 3);
});

test('what a lux is worth rises as the dusk falls, so the night keeps its own strengths and nothing is switched on', () => {
  const sine = (degrees: number) => Math.sin(degrees * Math.PI / 180);
  // By day a unit is 55,000 lux, which is the noon sun at 1.8. By night a full moon's quarter of a lux is 0.3.
  expect(1 / nightGain(sine(60))).toBeGreaterThan(50000);
  expect(1 / nightGain(sine(60))).toBeLessThan(60000);
  // By night it is what the night's own light lets it be: 1.2 under a full moon above the air, whose quarter of
  // a lux is then 0.3; and with a hundredth of that light ten times as much, so a tenth is what is seen. With no
  // moon there is starlight, two thousandths of a lux, and a lux is worth 14.
  expect(nightGain(-1, moonlight(0))).toBeCloseTo(1.2, 1);
  expect(moonlight(0) * nightGain(-1, moonlight(0))).toBeGreaterThan(0.28);
  expect(moonlight(0) * nightGain(-1, moonlight(0))).toBeLessThan(0.34);
  expect(nightGain(-1, moonlight(0) / 100) / nightGain(-1, moonlight(0))).toBeCloseTo(10, 0);
  expect(nightGain(-1)).toBeGreaterThan(13);
  expect(nightGain(-1)).toBeLessThan(14);
  expect(nightGain(-1, 0)).toBe(nightGain(-1));
  expect(nightLux()).toBe(0.002);
  expect(nightLux({ direction: [0, 1, 0], phase: 0 })).toBeGreaterThan(0.2);
  expect(nightLux({ direction: [0, 1, 0], phase: 0 })).toBeLessThan(moonlight(0));
  expect(nightLux({ direction: [1, -0.2, 0], phase: 0 })).toBe(0.002);
  // Under a full moon it has done rising when the sun is some fourteen degrees down; with no moon it goes on to eighteen.
  expect(nightGain(sine(-14), 0.2) / nightGain(-1, 0.2)).toBeGreaterThan(0.9);
  expect(nightGain(sine(-14)) / nightGain(-1)).toBeLessThan(0.7);
  expect(nightGain(sine(-18)) / nightGain(-1)).toBeGreaterThan(0.97);
  // It only ever rises as the sun goes down, and never by a jump.
  for (let degrees = 40; degrees > -20; degrees -= 0.25) {
    const before = nightGain(sine(degrees)), after = nightGain(sine(degrees - 0.25));
    expect(after).toBeGreaterThanOrEqual(before);
    expect(after).toBeLessThan(before * 1.3);
  }
  // The moon above the air: a quarter of a lux when full, a tenth of that at the half (not a half: rough ground
  // shades itself), a hundredth as a crescent three days old, and next to nothing when new.
  expect(moonlight(0)).toBeCloseTo(0.263, 2);
  expect(moonlight(90) / moonlight(0)).toBeGreaterThan(0.07);
  expect(moonlight(90) / moonlight(0)).toBeLessThan(0.13);
  expect(moonlight(135) / moonlight(0)).toBeGreaterThan(0.007);
  expect(moonlight(135) / moonlight(0)).toBeLessThan(0.02);
  expect(moonlight(-135)).toBe(moonlight(135));
  expect(moonlight(180) / moonlight(0)).toBeLessThan(0.0005);
  // While there is any dusk left the moon is nothing beside it: when the sun is two degrees down, where the
  // moon takes the sun's place as the light, a full moon overhead gives a thousandth of a unit, and the sky then
  // gives a twentieth. And a moon near the horizon is dim and warm, as a low sun is.
  const full = { direction: [0, 1, 0] as const, phase: 0 }, early = moonAt(full, sine(-2), 0.02), late = moonAt(full, sine(-18), 0.02);
  expect(Math.max(...early)).toBeLessThan(0.001);
  const dusk = skyPicture([1, sine(-2), 0], clearAir, undefined, 64, 32);
  expect(Math.max(...early)).toBeLessThan(Math.max(...dusk.zenith) * 0.05);
  expect(Math.max(...late)).toBeGreaterThan(0.2);
  const rising = moonAt({ direction: [1, 0.03, 0], phase: 0 }, sine(-18), 0.02);
  expect(Math.max(...rising)).toBeLessThan(Math.max(...late));
  expect(Math.max(...rising) / nightGain(sine(-18), nightLux({ direction: [1, 0.03, 0], phase: 0 }))).toBeLessThan(Math.max(...late) / nightGain(sine(-18), nightLux(full)) * 0.5);
  // (As amber as a low sun, with most of that gone, as a dim light is seen.)
  expect(rising[0]).toBeGreaterThan(rising[2] * 1.15);
  expect(rising[0]).toBeLessThan(rising[2] * 2);
  expect(late[2]).toBeGreaterThan(late[0]);
  // A cloud nine kilometres up sees a moon that the ground cannot yet.
  expect(Math.max(...moonAt({ direction: [1, -0.02, 0], phase: 0 }, sine(-18), 9))).toBeGreaterThan(Math.max(...moonAt({ direction: [1, -0.02, 0], phase: 0 }, sine(-18), 0.02)) * 3);
});

test('the night sky is the glow of the air with no moon, and the same air lit by the moon with one', () => {
  const luma = (c: readonly number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const sun = [0.2, -0.8, 0.1] as const;
  const dark = skyPicture(sun, clearAir, undefined, 64, 32);
  // A natural night sky is two ten-thousandths of a lux to the steradian: with a lux at 14, fourteen times that.
  expect(luma(dark.zenith)).toBeGreaterThan(2e-3);
  expect(luma(dark.zenith)).toBeLessThan(3.5e-3);
  expect(luma(dark.horizon)).toBeGreaterThan(luma(dark.zenith));
  for (const value of dark.data) expect(Number.isFinite(value)).toBe(true);
  // A full moon makes the sky some fifty times that in light, which is seen as several times: and blue, and
  // brightest round the moon.
  const moon = { direction: [-1, 0.5, 0] as const, phase: 0 }, moonlit = skyPicture(sun, clearAir, undefined, 64, 32, moon);
  const worth = (m?: typeof moon) => nightGain(sun[1] / Math.hypot(...sun), nightLux(m));
  expect(luma(moonlit.zenith) / worth(moon)).toBeGreaterThan(luma(dark.zenith) / worth() * 20);
  expect(luma(moonlit.zenith) / worth(moon)).toBeLessThan(luma(dark.zenith) / worth() * 200);
  expect(luma(moonlit.zenith)).toBeGreaterThan(luma(dark.zenith) * 2.5);
  expect(luma(moonlit.zenith)).toBeLessThan(luma(dark.zenith) * 10);
  expect(moonlit.zenith[2]).toBeGreaterThan(moonlit.zenith[0] * 2);
  // (Columns run round from -x, where this moon is: column 0, a third of the way up the sky.)
  expect(luma(at(moonlit, 0, 21))).toBeGreaterThan(luma(at(moonlit, 32, 21)) * 1.5);
  // A crescent adds little to the glow of the air: its sky is seen much as a sky with no moon is. A moon that is
  // down adds nothing.
  const thin = { ...moon, phase: 135 }, crescent = skyPicture(sun, clearAir, undefined, 64, 32, thin);
  expect(luma(crescent.zenith) / worth(thin)).toBeGreaterThan(luma(dark.zenith) / worth());
  expect(luma(crescent.zenith) / worth(thin)).toBeLessThan(luma(dark.zenith) / worth() * 2);
  expect(luma(crescent.zenith) / luma(dark.zenith)).toBeGreaterThan(0.8);
  expect(luma(crescent.zenith) / luma(dark.zenith)).toBeLessThan(1.25);
  expect(Array.from(skyPicture(sun, clearAir, undefined, 64, 32, { direction: [-1, -0.5, 0], phase: 0 }).data)).toEqual(Array.from(dark.data));
  // And by day or at sunset the moon is in the sky and does not show in it: not by a thousandth.
  const sunset = skyPicture([1, 0.01, 0], clearAir, undefined, 64, 32), withMoon = skyPicture([1, 0.01, 0], clearAir, undefined, 64, 32, moon);
  for (let i = 0; i < sunset.data.length; i += 4) expect(Math.abs(withMoon.data[i + 1] - sunset.data[i + 1])).toBeLessThanOrEqual(sunset.data[i + 1] * 0.001);
  // From sunset to night the sky only darkens (to a fiftieth), and never by a jump: less than a third in half a
  // degree of the sun.
  let last = Infinity;
  for (let degrees = 0; degrees >= -20; degrees -= 0.5) {
    const sky = skyPicture([Math.cos(degrees * Math.PI / 180), Math.sin(degrees * Math.PI / 180), 0], clearAir, undefined, 32, 16), light = luma(sky.zenith);
    expect(light).toBeLessThanOrEqual(last * 1.02);
    if (last < Infinity) expect(light).toBeGreaterThan(last * 0.6);
    last = light;
  }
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
  expect(Math.max(...night.zenith)).toBeLessThan(0.005);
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

test('clouds are put into the picture the scene is lit by: where they are, as thick as they are, hazed with distance', () => {
  const picture = skyPicture([0.3, 0.8, 0.2], clearAir, undefined, 64, 32), sun: [number, number, number] = [1.6, 1.5, 1.3], above: [number, number, number] = [0.3, 0.4, 0.6];
  // A sheet 2 km up and 40 km across, white, solid over its +x half and clear over the other.
  const size = 16, pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) pixels.set([255, 255, 255, x >= size / 2 ? 255 : 0], (y * size + x) * 4);
  const sheet: CloudSheet = { image: { width: size, height: size, pixels }, height: 2000, origin: [0.5, 0.5], per: [1 / 40000, 1 / 40000], opacity: 1, veil: 0 };
  const clouded = cloudedPicture(picture, [sheet], [0.3, 0.8, 0.2], sun, above);
  const pixel = (data: Float32Array, azimuth: number, elevation: number) => {
    const x = Math.floor((azimuth / 360 + 0.5) * 64), y = Math.floor((elevation / 180 + 0.5) * 32);
    return Array.from(data.slice((y * 64 + x) * 4, (y * 64 + x) * 4 + 3));
  };
  // High toward +x there is cloud: brighter than the blue it covers, and nearly white.
  const cloud = pixel(clouded, 5, 60), sky = pixel(picture.data, 5, 60);
  expect(cloud[2]).not.toBeCloseTo(sky[2], 2);
  expect(cloud[0] / cloud[2]).toBeGreaterThan(sky[0] / sky[2] * 1.5);
  // High toward -x there is none: the sky is as it was. Nor below the horizon, nor past the sheet's edge.
  expect(pixel(clouded, 175, 60)).toEqual(pixel(picture.data, 175, 60));
  expect(pixel(clouded, 5, -30)).toEqual(pixel(picture.data, 5, -30));
  expect(pixel(clouded, 5, 3)).toEqual(pixel(picture.data, 5, 3));
  // Half as solid a sheet covers half as much; a sheet lit by less is darker.
  const thin = cloudedPicture(picture, [{ ...sheet, opacity: 0.5 }], [0.3, 0.8, 0.2], sun, above);
  expect(pixel(thin, 5, 60)[0]).toBeCloseTo((cloud[0] + sky[0]) / 2, 3);
  expect(pixel(cloudedPicture(picture, [sheet], [0.3, 0.8, 0.2], [0.1, 0.1, 0.1], [0.05, 0.05, 0.05]), 5, 60)[0]).toBeLessThan(cloud[0] / 3);
  // A sheet whose image repeats has no edge, and near the horizon is the colour of the haze there.
  const endless = cloudedPicture(picture, [{ ...sheet, image: { width: size, height: size, pixels: pixels.map((value, i) => i % 4 === 3 ? 255 : value), repeat: true } }], [0.3, 0.8, 0.2], sun, above);
  const hazeRow = Math.floor((Math.asin(0.02) / Math.PI + 0.5) * 32), far = pixel(endless, 5, 2), haze = Array.from(picture.data.slice((hazeRow * 64 + 32) * 4, (hazeRow * 64 + 32) * 4 + 3));
  expect(Math.abs(far[2] - haze[2])).toBeLessThan(Math.abs(pixel(endless, 5, 60)[2] - haze[2]));
  // With no clouds it is the sky's picture.
  expect(Array.from(cloudedPicture(picture, [], [0.3, 0.8, 0.2], sun, above))).toEqual(Array.from(picture.data));
});

test('a town lights the air over it: its sky is never dark, brighter low down, and has fewer stars', () => {
  const luma = (c: readonly number[]) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const sine = (degrees: number) => Math.sin(degrees * Math.PI / 180);
  // How a town's glow lies in the sky: one overhead, nearly twice that thirty degrees up, four and a half times ten
  // degrees up and eight times along the horizon, where the line of sight is all in the haze that lies low.
  expect(townGlow(1)).toBeCloseTo(1, 12);
  expect(townGlow(sine(30))).toBeGreaterThan(1.85);
  expect(townGlow(sine(30))).toBeLessThan(2.05);
  expect(townGlow(sine(10))).toBeGreaterThan(4.3);
  expect(townGlow(sine(10))).toBeLessThan(4.9);
  expect(townGlow(0)).toBeGreaterThan(7.5);
  expect(townGlow(0)).toBeLessThan(8.6);
  expect(townGlow(0)).toBe(townGlow(0.03));
  // And its two colours. Overhead the air sends back the lamps' blue and lets most of their red go on up: a dull
  // blue, with over half as much blue again as green and near half as much red. Low down it is the lamps' own
  // colour, come far through the haze: warm, more red than green and a third less blue.
  const overhead = townSky(1), low = townSky(sine(1)), between = townSky(sine(10));
  expect(overhead[2] / overhead[1]).toBeGreaterThan(1.6);
  expect(overhead[2] / overhead[1]).toBeLessThan(1.9);
  expect(overhead[0] / overhead[1]).toBeGreaterThan(0.5);
  expect(overhead[0] / overhead[1]).toBeLessThan(0.65);
  expect(low[0] / low[1]).toBeGreaterThan(1.1);
  expect(low[2] / low[1]).toBeLessThan(0.75);
  // It goes from the one to the other with no step: bluer than it is red until a few degrees up, and brighter the
  // lower, in its red and its green all the way. (Its blue is all there by five degrees up, and the haze in front
  // takes a little of it below that.)
  expect(between[2]).toBeGreaterThan(between[0]);
  const heights = [90, 60, 40, 25, 15, 10, 7, 5, 3, 2].map(degrees => townSky(sine(degrees)));
  heights.slice(1).forEach((lower, i) => { for (const c of [0, 1]) expect(lower[c]).toBeGreaterThan(heights[i][c]); expect(luma(lower)).toBeGreaterThan(luma(heights[i])); });
  heights.slice(1, 8).forEach((lower, i) => expect(lower[2]).toBeGreaterThan(heights[i][2]));
  heights.slice(1).forEach((lower, i) => expect(lower[0] / lower[2]).toBeGreaterThan(heights[i][0] / heights[i][2]));
  // Dustier air has more of the low haze in it: a warmer sky higher up, and no bluer overhead.
  const dusty = { ...clearAir, dust: 4 };
  expect(townSky(sine(10), dusty)[0] / townSky(sine(10), dusty)[2]).toBeGreaterThan(between[0] / between[2] * 1.2);
  expect(townSky(1, dusty)[2] / townSky(1, dusty)[1]).toBeLessThan(overhead[2] / overhead[1]);
  expect(TOWN_HAZE).toBe(0.04);
  // The air's part in that, with the lights' own colour and how bright it is taken out, is what the glow over a
  // scene's own far lights is coloured by: over twice as blue as it is green overhead and half as red, and within a
  // fifth of no colour at all along the horizon. Always as bright as it was.
  const up = townAir(1), along = townAir(sine(1));
  expect(up[2] / up[1]).toBeGreaterThan(2);
  expect(up[0] / up[1]).toBeLessThan(0.55);
  for (const part of along) { expect(part).toBeGreaterThan(0.8); expect(part).toBeLessThan(1.2); }
  for (const degrees of [90, 30, 10, 3, 1]) expect(luma(townAir(sine(degrees)))).toBeCloseTo(1, 9);
  // A shader has the same reckoning, from the same numbers.
  expect(townAirShader).toContain('vec3 townAir(float sine)');
  expect(townAirShader).toContain(`haze = exp(-${TOWN_HAZE.toFixed(4)} / s)`);
  expect(townAirShader).toContain('return air / dot(air, vec3(0.2126, 0.7152, 0.0722));');
  // The light it sheds on level ground, for a lux to the steradian overhead.
  expect(TOWN_SKY_LUX).toBeGreaterThan(5.4);
  expect(TOWN_SKY_LUX).toBeLessThan(5.7);
  // What an eye is used to under it: a quarter of its light is counted with the night's own.
  const city = { ...clearAir, town: 40 }, village = { ...clearAir, town: 1 };
  expect(nightLux(undefined, { ...clearAir, town: 0 })).toBe(nightLux());
  expect(nightLux(undefined, city)).toBeCloseTo(0.002 + TOWN_SEEN * 40 * 2e-4 * TOWN_SKY_LUX, 12);
  expect(TOWN_SEEN).toBe(0.25);
  // So a lux is worth less under a city: stars are fainter there by a little over a half, and none are brighter.
  const sun = [0.2, -0.8, 0.1] as const, deep = sun[1] / Math.hypot(...sun);
  const worth = (air = clearAir) => nightGain(deep, nightLux(undefined, air));
  expect(worth(city) / worth()).toBeGreaterThan(0.38);
  expect(worth(city) / worth()).toBeLessThan(0.48);
  expect(worth(village) / worth()).toBeGreaterThan(0.93);
  expect(atmosphereLight(sun, city).gain).toBeCloseTo(worth(city), 9);
  // The sky itself: overhead, a city's is forty-one dark skies' worth of light to an eye used to it, which is
  // seventeen times as bright as open country's is to an eye used to that; and far brighter near the horizon.
  const dark = skyPicture(sun, clearAir, undefined, 64, 32), lit = skyPicture(sun, city, undefined, 64, 32), edge = skyPicture(sun, village, undefined, 64, 32);
  // (The top rows of the picture are a few degrees from the zenith, where a town's glow is 1.01.)
  expect(luma(lit.zenith) / worth(city)).toBeGreaterThan(luma(dark.zenith) / worth() * 38);
  expect(luma(lit.zenith) / worth(city)).toBeLessThan(luma(dark.zenith) / worth() * 44);
  expect(luma(lit.zenith) / luma(dark.zenith)).toBeGreaterThan(15);
  expect(luma(lit.zenith) / luma(dark.zenith)).toBeLessThan(21);
  expect(luma(lit.horizon)).toBeGreaterThan(luma(lit.zenith) * 2.5);
  expect(luma(edge.zenith) / luma(dark.zenith)).toBeGreaterThan(1.7);
  expect(luma(edge.zenith) / luma(dark.zenith)).toBeLessThan(2.1);
  // Overhead it is the blue the air sends back of the lamps' light, and warmer the lower: in a picture this small
  // the lowest row is eight degrees up, where it has twice the red to its blue that it has overhead; a finer
  // picture's lowest row is the lamps' own colour.
  expect(lit.zenith[2]).toBeGreaterThan(lit.zenith[0] * 2);
  expect(lit.horizon[0] / lit.horizon[2]).toBeGreaterThan(lit.zenith[0] / lit.zenith[2] * 2);
  const fine = skyPicture(sun, city, undefined, 256, 128);
  expect(fine.horizon[0]).toBeGreaterThan(fine.horizon[2] * 1.2);
  expect(dark.zenith[2]).toBeGreaterThan(dark.zenith[0]);
  // A sky with no town is the sky there was.
  expect(Array.from(skyPicture(sun, { ...clearAir, town: 0 }, undefined, 64, 32).data)).toEqual(Array.from(dark.data));
  // The lamps are not on by day: a town's noon sky is the sky's own.
  const noon = [0.3, 0.9, 0.2] as const;
  expect(Array.from(skyPicture(noon, city, undefined, 32, 16).data)).toEqual(Array.from(skyPicture(noon, clearAir, undefined, 32, 16).data));
});

test('the towns around light the base of a cloud over them: by night only, ten times their clear sky, in their lamps\' colour', () => {
  const city = { ...clearAir, town: 40 }, night = townUnder(-0.5, city), dusk = townUnder(-0.03, city);
  // Nothing by day, and nothing with no town.
  expect(townUnder(0.5, city)).toEqual([0, 0, 0]);
  expect(townUnder(-0.5, clearAir)).toEqual([0, 0, 0]);
  // The lamps' colour: more red than green, more green than blue.
  expect(night[0]).toBeGreaterThan(night[1]);
  expect(night[1]).toBeGreaterThan(night[2]);
  expect(night[2]).toBeGreaterThan(0);
  // As the lamps come on, part of it; and twice the town, twice the light.
  expect(dusk[1]).toBeGreaterThan(0);
  expect(dusk[1]).toBeLessThan(night[1] * nightGain(-0.03, nightLux(undefined, city)) / nightGain(-0.5, nightLux(undefined, city)));
  // It is the town's glow straight overhead, `TOWN_UNDER` times over: a picture of the sky with the town less the
  // same sky without it, at the zenith.
  const sun: [number, number, number] = [0.5, -0.5, 0.7], lit = skyPicture(sun, city, undefined, 32, 16), dark = skyPicture(sun, { ...clearAir, town: 0 }, undefined, 32, 16);
  const unit = lit.zenith[1] - dark.zenith[1] * nightGain(-0.5 / Math.hypot(...sun), nightLux(undefined, city)) / nightGain(-0.5 / Math.hypot(...sun), nightLux(undefined, clearAir));
  const under = townUnder(-0.5 / Math.hypot(...sun), city);
  expect(under[1] / unit).toBeGreaterThan(TOWN_UNDER * 0.7);
  expect(under[1] / unit).toBeLessThan(TOWN_UNDER * 1.4);
});
