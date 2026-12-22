import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';
import { AdditiveBlending, BufferAttribute, BufferGeometry, Matrix4, Points, PointsMaterial, type Scene, ShaderMaterial, Vector3, type Vector4 } from 'three';

import {
  Constructive3DThreeScene, DOME_AIR, DOME_FACING, DOME_NARROWEST, DOME_UP, domeBefore, domeSeen, domeThrough, FAR_LIGHT_AUREOLE, FAR_LIGHT_BLUR, FAR_LIGHT_FIXTURE, FAR_LIGHT_FORWARD, FAR_LIGHT_MOST, FAR_LIGHT_NEAR,
  FAR_LIGHT_WIDER, FAR_LIGHT_WIDEST, farLightAureole, farLightBlur, farLightSeen,
  LIGHT_DOMES, lightDomes,
} from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const drawn = (text: string) => {
  const adapter = new Constructive3DThreeScene();
  adapter.applyFrameSnapshot(value(evaluateFrame(value(compileScene({ path: 'memory', text })), 0)));
  return adapter;
};
// A 900-pixel picture with a 62 degree view: about 750 pixels to the radian.
const perRadian = 450 / Math.tan(31 * Math.PI / 180);

test('a far light is as bright as its strength over the square of its distance, in a blur a pixel across', () => {
  // Faint enough to be in proportion: twice as far is a quarter, twice as strong is twice.
  const faint = farLightSeen(1, 4000, perRadian);
  expect(faint).toBeGreaterThan(0.005);
  expect(faint).toBeLessThan(0.02);
  expect(farLightSeen(1, 8000, perRadian) / faint).toBeCloseTo(0.25, 1);
  expect(farLightSeen(2, 4000, perRadian) / faint).toBeCloseTo(2, 1);
  // A lamp's spill of 4 at 400 units is several times white before it is held; a larger picture has more of it
  // in a pixel, since a pixel then takes in less of everything else.
  const whole = 4 * perRadian * perRadian / (400 * 400) / (2 * Math.PI * FAR_LIGHT_BLUR * FAR_LIGHT_BLUR);
  expect(whole).toBeGreaterThan(3);
  expect(farLightSeen(4, 400, perRadian)).toBeCloseTo(whole / (1 + whole / FAR_LIGHT_MOST), 6);
  expect(farLightSeen(4, 400, 2 * perRadian)).toBeGreaterThan(farLightSeen(4, 400, perRadian));
  // However strong, it is never more than a little over white, so it keeps its colour.
  expect(farLightSeen(1e6, 400, perRadian)).toBeLessThan(FAR_LIGHT_MOST);
  expect(farLightSeen(1e6, 400, perRadian)).toBeGreaterThan(0.99 * FAR_LIGHT_MOST);
  expect(FAR_LIGHT_MOST).toBeLessThan(1.5);
  // Half of it lost in the haze is half of it seen.
  expect(farLightSeen(1, 4000, perRadian, 0.5) / faint).toBeCloseTo(0.5, 1);
});

test('near enough for its lantern to be seen as a shape, the point of light is gone', () => {
  const [from, to] = FAR_LIGHT_NEAR;
  const at = (pixels: number) => FAR_LIGHT_FIXTURE * perRadian / pixels;
  // Whole where the fixture is under a pixel in radius, gone where it is two, and in between on the way.
  expect(farLightSeen(4, at(to), perRadian)).toBe(0);
  expect(farLightSeen(4, at(to) / 2, perRadian)).toBe(0);
  // (Half way, a faint one is half of what its distance alone would make it.)
  const half = at((from + to) / 2), whole = (far: number) => 0.001 * perRadian * perRadian / (far * far) / (2 * Math.PI * FAR_LIGHT_BLUR * FAR_LIGHT_BLUR);
  expect(farLightSeen(0.001, half, perRadian) / whole(half)).toBeCloseTo(0.5, 1);
  expect(farLightSeen(0.001, at(from), perRadian) / whole(at(from))).toBeCloseTo(1, 1);
  // For this picture that is from about 110 units off down to 55.
  expect(at(from)).toBeGreaterThan(100);
  expect(at(from)).toBeLessThan(125);
});

const night = 'world origin 37.77 -122.42 10\nworld timezone America/Los_Angeles\nworld datetime 2026-06-15T00:30:00-07:00\nworld sky on\nworld environment nishita\n';
const places = [
  'add /geo/town attributeSet',
  'set points [{"position":[0,4,300],"color":[1,0.6,0.3],"intensity":2},{"position":[10,4,300],"normal":[0,0,-1]},[20,4,300]]',
  'set attributes [{"name":"lamp","value":1}]',
  'add geo', 'name glow', 'emission 4 3 2 1', 'connect /geo/town/lights /obj/glow/geometry',
  'add geo', 'name marks', 'emission 4 3 2 1', 'connect /geo/town/geometry /obj/marks/geometry',
].join('\n');

test('places drawn from `lights` are points of light, each its own colour and strength, and a window faces one way', () => {
  const adapter = drawn(night + places);
  const [glow] = adapter.getObject('/obj/glow').children as Points<BufferGeometry, ShaderMaterial>[];
  expect(glow).toBeInstanceOf(Points);
  expect(glow.material).toBeInstanceOf(ShaderMaterial);
  expect(glow.material.blending).toBe(AdditiveBlending);
  expect(glow.material.depthWrite).toBe(false);
  expect(glow.material.depthTest).toBe(true);
  expect(Array.from(glow.geometry.getAttribute('position').array)).toEqual([0, 4, 300, 10, 4, 300, 20, 4, 300]);
  // Its own colour times its own strength; white and 1 where a place gives neither.
  const light = Array.from(glow.geometry.getAttribute('light').array);
  [2, 1.2, 0.6, 1, 1, 1, 1, 1, 1].forEach((part, i) => expect(light[i]).toBeCloseTo(part, 6));
  expect(Array.from(glow.geometry.getAttribute('facing').array)).toEqual([0, 0, 0, 0, 0, -1, 0, 0, 0]);
  // The object's emission is how strong a place of 1 is.
  expect(glow.material.uniforms.emission.value.toArray()).toEqual([4, 3, 2]);
  // After midnight the lamps are lit.
  expect(glow.material.uniforms.lit.value).toBe(1);
  // The shader: strength over distance squared by the pixels to the radian squared, through the haze and the
  // mist; a facing light by the cosine; held near white by its strongest part; drawn a little nearer the eye.
  const { vertexShader, fragmentShader } = glow.material;
  expect(vertexShader).toContain('emission * light * lit * perRadian * perRadian / (away * away)');
  expect(vertexShader).toContain('vLight = sent * exp(-tau) /');
  // And the glow the air puts round it: the forward share of what it took, wider in thicker air.
  expect(vertexShader).toContain(`vWide = min(${FAR_LIGHT_AUREOLE} * perRadian * (1.0 + tau), ${FAR_LIGHT_WIDEST}.0)`);
  expect(vertexShader).toContain(`sent * ${FAR_LIGHT_FORWARD} * (1.0 - exp(-tau)) * exp(-tau * ${1 - FAR_LIGHT_FORWARD}) / (6.2831853 * vWide * vWide)`);
  expect(vertexShader).toContain('hazeOpticalDepth(cameraPosition, at.xyz, constructive3dHazeDensity, constructive3dHazeHeight) * hazePatches(cameraPosition, at.xyz, constructive3dHazePatches) + mistOpticalDepth(cameraPosition, at.xyz, constructive3dMist)');
  expect(vertexShader).toContain('max(dot(normalize(mat3(modelMatrix) * facing), normalize(cameraPosition - at.xyz)), 0.0)');
  expect(vertexShader).toContain(`1.0 - smoothstep(${FAR_LIGHT_NEAR[0]}.0, ${FAR_LIGHT_NEAR[1]}.0, ${FAR_LIGHT_FIXTURE} * perRadian / away)`);
  expect(vertexShader).toContain(`max(far - ${2 * FAR_LIGHT_FIXTURE}, 0.5 * far) / far`);
  // Held near white by its strongest part, in the colour it has; and what is over is a wider light, not a brighter.
  expect(vertexShader).toContain(`vLight /= 1.0 + most / ${FAR_LIGHT_MOST}.0`);
  expect(vertexShader).toContain(`vBlur = ${FAR_LIGHT_BLUR} * min(1.0 + ${FAR_LIGHT_WIDER[0]} * log2(1.0 + most / ${FAR_LIGHT_MOST}.0), ${FAR_LIGHT_WIDER[1]}.0)`);
  expect(fragmentShader).toContain('vLight * exp(-out2 / (2.0 * vBlur * vBlur))');
  // The same places drawn from `geometry` are the square marks they always were.
  const [marks] = adapter.getObject('/obj/marks').children as Points[];
  expect(marks.material).toBeInstanceOf(PointsMaterial);
  expect(marks.geometry.getAttribute('light')).toBeUndefined();
  adapter.dispose();
});

test('far lights are lit by how dark it is out, as windows are, and always in a scene with no clock', () => {
  const lit = (text: string) => {
    const adapter = drawn(text + places);
    const [glow] = adapter.getObject('/obj/glow').children as Points<BufferGeometry, ShaderMaterial>[];
    const { value: on } = glow.material.uniforms.lit;
    adapter.dispose();
    return on as number;
  };
  expect(lit(night.replace('T00:30', 'T13:00'))).toBe(0);
  expect(lit(night)).toBe(1);
  // At sunset some are on and not all.
  const dusk = lit(night.replace('T00:30', 'T20:30'));
  expect(dusk).toBeGreaterThan(0.2);
  expect(dusk).toBeLessThan(0.9);
  expect(lit('')).toBe(1);
});

test('an object with no emission draws its lights white, at the strength each gives', () => {
  const adapter = drawn(places.replace('name glow\nemission 4 3 2 1', 'name glow'));
  const [glow] = adapter.getObject('/obj/glow').children as Points<BufferGeometry, ShaderMaterial>[];
  expect(glow.material.uniforms.emission.value.toArray()).toEqual([1, 1, 1]);
  adapter.dispose();
});

// A block of lights as the renderer keeps them: places, and each one's colour and strength.
const block = (places: number[][], light: number[], facing?: number[]) => {
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places.flat()), 3));
  geometry.setAttribute('light', new BufferAttribute(new Float32Array(places.flatMap(() => light)), 3));
  geometry.setAttribute('facing', new BufferAttribute(new Float32Array(places.flatMap(() => facing ?? [0, 0, 0])), 3));
  return geometry;
};
const white = new Vector3(1, 1, 1);

test('the lights of a town are gathered into one glow: at the middle of them, as wide as they spread, with all their light', () => {
  const town = block([[-100, 4, 0], [100, 4, 0], [0, 4, -100], [0, 4, 100]], [1, 0.8, 0.5]);
  const [glow, ...rest] = lightDomes([{ geometry: town, matrix: new Matrix4().makeTranslation(0, 0, 500), emission: new Vector3(4, 4, 4) }]);
  expect(rest).toHaveLength(0);
  expect(glow.at.toArray().map(v => +v.toFixed(6))).toEqual([0, 4, 500]);
  expect(glow.spread).toBeCloseTo(100, 5);
  // Four lamps of 4, each sending up `DOME_UP` of what it sends sideways, in the colour of the lamps.
  expect(glow.light.toArray().map(v => +v.toFixed(4))).toEqual([16 * DOME_UP, 12.8 * DOME_UP, 8 * DOME_UP]);
  // A window faces one way and sends less of its light up; a block with no light is no glow at all.
  const windows = lightDomes([{ geometry: block([[0, 4, 0]], [1, 1, 1], [0, 0, 1]), matrix: new Matrix4(), emission: white }]);
  expect(windows[0].light.x).toBeCloseTo(DOME_UP * DOME_FACING, 6);
  expect(lightDomes([{ geometry: block([[0, 4, 0]], [0, 0, 0]), matrix: new Matrix4(), emission: white }])).toHaveLength(0);
  expect(lightDomes([{ geometry: town, matrix: new Matrix4(), emission: new Vector3() }])).toHaveLength(0);
});

test('more glows than the sky draws are made fewer by joining the two nearest, and no light is lost', () => {
  const blocks = Array.from({ length: LIGHT_DOMES + 3 }, (_, i) => ({
    geometry: block([[0, 0, 0]], [1, 1, 1]), emission: white,
    // Three of them close together at one end, the rest a long way apart.
    matrix: new Matrix4().makeTranslation(i < 3 ? i * 300 : i * 2000, 0, 0),
  }));
  const glows = lightDomes(blocks);
  expect(glows).toHaveLength(LIGHT_DOMES);
  expect(glows.reduce((sum, glow) => sum + glow.light.x, 0)).toBeCloseTo((LIGHT_DOMES + 3) * DOME_UP, 6);
  // The three close together are one, at the middle of them and as wide as they stood apart.
  const joined = glows.find(glow => glow.light.x > 2.5 * DOME_UP)!;
  expect(joined.at.x).toBeCloseTo(300, 6);
  expect(joined.spread).toBeCloseTo(Math.sqrt(180000 / 3), 6);
  // A town far from the rest is left where it was. Its lights are all in one place, and no glow is taken as
  // narrower than a street or two: a lamp close by is not a town a pace across.
  expect(glows.some(glow => glow.at.x === (LIGHT_DOMES + 2) * 2000 && glow.spread === DOME_NARROWEST)).toBe(true);
  expect(glows.every(glow => glow.spread >= DOME_NARROWEST)).toBe(true);
});

test('a glow is brightest looked at low down toward its town, and fades up the sky, to either side and with distance', () => {
  const to = new Vector3(0, 0, 3000), spread = 400;
  const at = (azimuth: number, height: number) => {
    const a = azimuth * Math.PI / 180, h = height * Math.PI / 180;
    return domeSeen(to, new Vector3(Math.sin(a) * Math.cos(h), Math.sin(h), Math.cos(a) * Math.cos(h)), spread);
  };
  const low = at(0, 1);
  expect(at(0, 10)).toBeLessThan(low * 0.6);
  expect(at(0, 45)).toBeLessThan(at(0, 10) * 0.5);
  expect(at(30, 1)).toBeLessThan(low * 0.25);
  // (Turned away from it there is still a little: the air about the eye is lit by the town behind.)
  expect(at(180, 1)).toBeLessThan(low * 0.06);
  expect(at(180, 1)).toBeGreaterThan(0);
  // Through the middle of it the width keeps it from being without end: all the way across, over its width.
  expect(domeSeen(to, new Vector3(0, 0, 1), spread)).toBeCloseTo((Math.PI / 2 + Math.atan(3000 / spread)) / spread, 5);
  // Twice as far off, looked at the same way, it is less than half as bright.
  expect(domeSeen(new Vector3(0, 0, 6000), new Vector3(0, Math.sin(0.2), Math.cos(0.2)), spread)).toBeLessThan(domeSeen(to, new Vector3(0, Math.sin(0.2), Math.cos(0.2)), spread) * 0.5);
  // The air thins upward. Straight up from five kilometres off, only the first kilometre or two of the line has
  // air to light: the sum is what adding it up in small steps gives, and a fifth of what it would be if the air
  // did not thin. Low toward the town nearly all of it is still there.
  const beside = new Vector3(5000, 0, 0), up = new Vector3(0, 1, 0);
  let stepped = 0;
  for (let at = 5; at < 60000; at += 10) stepped += Math.exp(-at / DOME_AIR) / (5000 * 5000 + spread * spread + at * at) * 10;
  expect(domeSeen(beside, up, spread) / stepped).toBeGreaterThan(0.85);
  expect(domeSeen(beside, up, spread) / stepped).toBeLessThan(1.15);
  expect(domeSeen(beside, up, spread)).toBeLessThan(Math.PI / 2 / Math.hypot(5000, spread) * 0.25);
  const shallow = new Vector3(Math.cos(0.03), Math.sin(0.03), 0);
  let level = 0;
  for (let at = 5; at < 200000; at += 10) level += Math.exp(-at * shallow.y / DOME_AIR) / (spread * spread + (5000 * shallow.y) ** 2 + (at - 5000 * shallow.x) ** 2) * 10;
  expect(domeSeen(beside, shallow, spread) / level).toBeGreaterThan(0.85);
  expect(domeSeen(beside, shallow, spread) / level).toBeLessThan(1.15);
  // An eye high over the town has thinner air about it.
  expect(domeSeen(beside, up, spread, 1500, 0) / domeSeen(beside, up, spread)).toBeCloseTo(Math.exp(-1), 6);
  // The air takes some of the glow on its way: what a beam straight from the town would have left. In clear air
  // over five kilometres that is most of it; in fog, none, so a town's glow is not seen from inside a fog.
  expect(domeSeen(beside, shallow, spread, 0, 0, 4e-5) / domeSeen(beside, shallow, spread)).toBeCloseTo(Math.exp(-0.2), 6);
  expect(domeThrough(beside, 4e-5)).toBeCloseTo(Math.exp(-0.2), 9);
  expect(domeSeen(beside, shallow, spread, 0, 0, 0.02)).toBeLessThan(1e-40);
  expect(domeBefore(beside, new Vector3(1, 0, 0), spread, 5000, 0, 0, 0.02)).toBeLessThan(1e-40);
  // And in front of a hill there is only the air up to it: nothing at no distance, all of it far beyond the town.
  const flat = new Vector3(1, 0, 0);
  expect(domeBefore(beside, flat, spread, 0)).toBeCloseTo(0, 9);
  expect(domeBefore(beside, flat, spread, 5000) / domeSeen(beside, flat, spread)).toBeGreaterThan(0.45);
  expect(domeBefore(beside, flat, spread, 5000)).toBeCloseTo(Math.atan(5000 / spread) / spread, 9);
  expect(domeBefore(beside, flat, spread, 5000) / domeSeen(beside, flat, spread)).toBeLessThan(0.55);
  expect(domeBefore(beside, flat, spread, 1e7) / domeSeen(beside, flat, spread)).toBeCloseTo(1, 3);
});

test('a scene hands the sky the glows of its far lights, lit by how dark it is, and the sky draws them', () => {
  const places = JSON.stringify(Array.from({ length: 40 }, (_, i) => [(i % 8) * 30 - 105, 4, Math.floor(i / 8) * 30 + 940]));
  const town = (hour: string) => drawn(`world origin 37.77 -122.42 10\nworld timezone America/Los_Angeles\nworld datetime 2026-06-15T${hour}:00-07:00
world sky on\nworld environment nishita
add /geo/town attributeSet\nset points ${places}\nset attributes [{"name":"color","value":[1,0.8,0.5]}]
add geo\nname lamps\nemission 4 4 4 1\nconnect /geo/town/lights /obj/lamps/geometry`.replace(/\\n/g, '\n'));
  const night = town('23:00'), handed = night.scene.userData.constructive3dLightDomes as { domes: { at: Vector3; light: Vector3 }[]; density: number; lit: number };
  expect(handed.domes).toHaveLength(1);
  expect(handed.domes[0].at.z).toBeCloseTo(1000, 3);
  expect(handed.domes[0].light.x).toBeCloseTo(40 * 4 * DOME_UP, 3);
  expect(handed.lit).toBe(1);
  expect(handed.density).toBeGreaterThan(0);
  // The sky takes them when it is drawn: the place and width of each, and its light in what the night's eye sees.
  const sky = night.scene.getObjectByName('@world/sky') as Points, uniforms = (sky.material as ShaderMaterial).uniforms;
  sky.onBeforeRender(undefined as never, night.scene as Scene, undefined as never, undefined as never, undefined as never, undefined as never);
  const at = (uniforms.domeAt.value as Vector4[])[0], light = (uniforms.domeLight.value as Vector3[])[0];
  expect(at.z).toBeCloseTo(1000, 3);
  expect(at.w).toBeGreaterThan(50);
  expect(light.x).toBeGreaterThan(light.z);
  expect(light.z).toBeGreaterThan(0);
  expect((uniforms.domeLight.value as Vector3[])[1].toArray()).toEqual([0, 0, 0]);
  // The glows are added to the sky, which an eye among lamps sees less of: and then less of the glows too, by the same share.
  expect((sky.material as ShaderMaterial).fragmentShader).toContain('sky = sky * seen + domeGlow(');
  // And they are a town's sky: their lamps' colour low down and bluer the higher, as the air sends light back.
  expect((sky.material as ShaderMaterial).fragmentShader).toContain('domeGlow(normalize(vec3(dir.x, max(h, 0.012), dir.z))) * townAir(h);');
  expect((sky.material as ShaderMaterial).fragmentShader).toContain('vec3 townAir(float sine)');
  expect(uniforms.seen.value).toBe(1);
  const whole = light.x;
  night.world.see(0.2);
  sky.onBeforeRender(undefined as never, night.scene as Scene, undefined as never, undefined as never, undefined as never, undefined as never);
  expect(uniforms.seen.value).toBe(0.2);
  expect((uniforms.domeLight.value as Vector3[])[0].x).toBeCloseTo(whole * 0.2, 9);
  night.world.see(1);
  // By day the lamps are off and there is no glow.
  const noon = town('12:00'), day = noon.scene.getObjectByName('@world/sky') as Points;
  day.onBeforeRender(undefined as never, noon.scene as Scene, undefined as never, undefined as never, undefined as never, undefined as never);
  expect(((day.material as ShaderMaterial).uniforms.domeLight.value as Vector3[])[0].toArray()).toEqual([0, 0, 0]);
});

test('the air sends on part of the light it takes, as a glow round the lamp: nothing in clear air, most of the lamp in fog', () => {
  const far = 3000, lamp = farLightSeen(10, far, perRadian);
  // Clear air to three kilometres takes a ninth of a lamp's light: the glow of one lamp is a thousandth of the lamp.
  const clear = farLightAureole(10, far, perRadian, 4e-5 * far);
  expect(clear / lamp).toBeGreaterThan(0.0003);
  expect(clear / lamp).toBeLessThan(0.003);
  // With no air in the way there is none; twice the lamp is twice the glow.
  expect(farLightAureole(10, far, perRadian, 0)).toBe(0);
  expect(farLightAureole(20, far, perRadian, 0.12) / farLightAureole(10, far, perRadian, 0.12)).toBeCloseTo(2, 9);
  // All the glow's light, summed over its width, is the forward share of what was taken, less what is taken from that.
  const depth = 0.5, wide = Math.min(FAR_LIGHT_AUREOLE * perRadian * (1 + depth), FAR_LIGHT_WIDEST), sent = 10 * perRadian * perRadian / (far * far);
  expect(farLightAureole(10, far, perRadian, depth) * 2 * Math.PI * wide * wide / sent).toBeCloseTo(FAR_LIGHT_FORWARD * (1 - Math.exp(-depth)) * Math.exp(-depth * (1 - FAR_LIGHT_FORWARD)), 9);
  // In fog four deep the lamp itself is one fiftieth and the glow holds several times its light, spread wide.
  const fog = 4, glow = FAR_LIGHT_FORWARD * (1 - Math.exp(-fog)) * Math.exp(-fog * (1 - FAR_LIGHT_FORWARD));
  expect(glow / Math.exp(-fog)).toBeGreaterThan(3);
  expect(Math.min(FAR_LIGHT_AUREOLE * perRadian * (1 + 40), FAR_LIGHT_WIDEST)).toBe(FAR_LIGHT_WIDEST);
});

test('a whole town in one object is several glows: its bright middle and its far ends each light their own sky', () => {
  // Two hundred warm lights about the origin, a hundred white ones three kilometres east, fifty orange ones four north.
  const spot = (n: number, x: number, z: number, wide: number) => Array.from({ length: n }, (_, i) => [x + Math.cos(i * 2.4) * wide * Math.sqrt((i + 0.5) / n), 5, z + Math.sin(i * 2.4) * wide * Math.sqrt((i + 0.5) / n)]);
  const places = [...spot(200, 0, 0, 300), ...spot(100, 3000, 0, 200), ...spot(50, 0, 4000, 150)];
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(new Float32Array(places.flat()), 3));
  geometry.setAttribute('light', new BufferAttribute(new Float32Array(places.flatMap((_, i) => i < 200 ? [1, 0.7, 0.4] : i < 300 ? [1, 1, 1] : [1, 0.5, 0.1])), 3));
  const glows = lightDomes([{ geometry, matrix: new Matrix4(), emission: white }]);
  expect(glows.length).toBeGreaterThan(2);
  expect(glows.length).toBeLessThanOrEqual(LIGHT_DOMES);
  // No light is lost, and none is in two glows.
  expect(glows.reduce((sum, glow) => sum + glow.light.x, 0)).toBeCloseTo(350 * DOME_UP, 3);
  // The east end's glows are white and stand there; the north end's are orange and stand there.
  const east = glows.filter(glow => glow.at.x > 2000), north = glows.filter(glow => glow.at.z > 3000);
  expect(east.reduce((sum, glow) => sum + glow.light.z, 0)).toBeCloseTo(100 * DOME_UP, 3);
  expect(north.reduce((sum, glow) => sum + glow.light.z, 0)).toBeCloseTo(50 * 0.1 * DOME_UP, 3);
  for (const glow of east) expect(glow.spread).toBeLessThan(260);
  // Worked out once for a geometry: asked again, the same.
  expect(lightDomes([{ geometry, matrix: new Matrix4(), emission: white }]).map(glow => glow.at.toArray())).toEqual(glows.map(glow => glow.at.toArray()));
  // A few lights are one glow however far apart.
  const few = new BufferGeometry();
  few.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 5000, 0, 0]), 3));
  few.setAttribute('light', new BufferAttribute(new Float32Array([1, 1, 1, 1, 1, 1]), 3));
  expect(lightDomes([{ geometry: few, matrix: new Matrix4(), emission: white }])).toHaveLength(1);
});

test('a light too bright for the picture is drawn wider, not brighter, and never as a disc', () => {
  expect(FAR_LIGHT_MOST).toBe(1);
  // One the picture holds is a point as wide as a star's.
  expect(farLightBlur(0.01)).toBeCloseTo(FAR_LIGHT_BLUR, 2);
  // Each doubling over the most adds a sixth of its width; a lamp fifty times too bright is under twice as wide.
  expect(farLightBlur(3) / FAR_LIGHT_BLUR).toBeCloseTo(1 + 2 * FAR_LIGHT_WIDER[0], 9);
  expect(farLightBlur(50) / FAR_LIGHT_BLUR).toBeGreaterThan(1.8);
  expect(farLightBlur(1e6) / FAR_LIGHT_BLUR).toBe(FAR_LIGHT_WIDER[1]);
  // And its middle is never over the most, however strong or near.
  expect(farLightSeen(4000, 300, perRadian)).toBeLessThan(FAR_LIGHT_MOST);
});
