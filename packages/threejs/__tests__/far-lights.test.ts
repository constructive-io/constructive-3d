import { compileScene, evaluateFrame, type Result } from '@constructive-3d/core';
import { AdditiveBlending, type BufferGeometry, Points, PointsMaterial, ShaderMaterial } from 'three';

import {
  Constructive3DThreeScene, FAR_LIGHT_BLUR, FAR_LIGHT_FIXTURE, FAR_LIGHT_MOST, FAR_LIGHT_NEAR, farLightSeen,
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
  expect(vertexShader).toContain('exp(-tau) * perRadian * perRadian / (away * away)');
  expect(vertexShader).toContain('hazeOpticalDepth(cameraPosition, at.xyz, constructive3dHazeDensity, constructive3dHazeHeight) + mistOpticalDepth(cameraPosition, at.xyz, constructive3dMist)');
  expect(vertexShader).toContain('max(dot(normalize(mat3(modelMatrix) * facing), normalize(cameraPosition - at.xyz)), 0.0)');
  expect(vertexShader).toContain(`1.0 - smoothstep(${FAR_LIGHT_NEAR[0]}.0, ${FAR_LIGHT_NEAR[1]}.0, ${FAR_LIGHT_FIXTURE} * perRadian / away)`);
  expect(vertexShader).toContain(`max(far - ${2 * FAR_LIGHT_FIXTURE}, 0.5 * far) / far`);
  expect(fragmentShader).toContain(`seen / (1.0 + max(seen.r, max(seen.g, seen.b)) / ${FAR_LIGHT_MOST})`);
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
