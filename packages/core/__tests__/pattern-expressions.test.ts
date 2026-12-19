import {
  bias, billow, brick, brickid, cell, cellx, celly, checker, compileExpression, fbm, gain, noise2, parseExpression, ridged, worley, worley2,
} from '../dist/index.js';

const source = { file: 'pattern.c3d', line: 1 };
const compile = (text: string, names: string[] = ['@x', '@y'], seed = 0) => compileExpression(parseExpression(text, source, { attributes: true }), names, { seed, source });
/** A spread of places that are not whole numbers. */
const places = Array.from({ length: 400 }, (_, i) => [(i % 20) * 0.37 - 3.1, Math.floor(i / 20) * 0.41 - 2.7] as const);

test('noise over a plane is smooth, bounded, the same every time, and different for each seed', () => {
  const values = places.map(([x, y]) => noise2(x, y));
  expect(Math.min(...values)).toBeGreaterThanOrEqual(-1);
  expect(Math.max(...values)).toBeLessThanOrEqual(1);
  expect(Math.max(...values) - Math.min(...values)).toBeGreaterThan(1);
  // It is 0 at every whole-numbered point, and moves little over a small step.
  for (const [x, y] of [[0, 0], [3, -2], [-7, 5]]) expect(Math.abs(noise2(x, y))).toBe(0);
  for (const [x, y] of places) expect(Math.abs(noise2(x + 0.001, y) - noise2(x, y))).toBeLessThan(0.01);
  expect(places.map(([x, y]) => noise2(x, y))).toEqual(values);
  expect(places.filter(([x, y]) => noise2(x, y, 1) !== noise2(x, y)).length).toBeGreaterThan(350);
  // Known values, so a change to the hash is noticed: a pattern must not change from one release to the next.
  expect([noise2(0.5, 0.5), noise2(1.25, 2.75, 3), fbm(0.3, 0.7), worley(0.3, 0.7), cell(0.3, 0.7), ridged(2.2, -1.4, 5, 0.6, 2), brickid(0.2, 0.2, 2, 1)].map(v => +v.toFixed(6)))
    .toEqual([0.103553, -0.016995, -0.149801, 0.474091, 0.16263, 0.760567, 0.361557]);
  expect(noise2(Infinity, 0)).toBeNaN();
});

test('with a period, every noise repeats, so an image of it has no seam', () => {
  for (const [x, y] of places) {
    for (const period of [1, 4, 7]) {
      expect(noise2(x + period, y - period, 2, period)).toBeCloseTo(noise2(x, y, 2, period), 9);
      expect(fbm(x + period, y, 5, 0.5, 2, period)).toBeCloseTo(fbm(x, y, 5, 0.5, 2, period), 9);
      expect(ridged(x, y + period, 3, 0.6, 0, period)).toBeCloseTo(ridged(x, y, 3, 0.6, 0, period), 9);
      expect(worley(x + period, y + period, 1, period)).toBeCloseTo(worley(x, y, 1, period), 9);
      expect(worley2(x - period, y, 1, period)).toBeCloseTo(worley2(x, y, 1, period), 9);
      expect(cell(x, y - period, 1, period)).toBe(cell(x, y, 1, period));
      expect(cellx(x + period, y - period, 1, period)).toBeCloseTo(cellx(x, y, 1, period), 9);
      expect(celly(x - period, y + period, 1, period)).toBeCloseTo(celly(x, y, 1, period), 9);
    }
    // Without one it does not.
  }
  expect(places.filter(([x, y]) => Math.abs(noise2(x + 4, y) - noise2(x, y)) > 1e-6).length).toBeGreaterThan(300);
});

test('sums of noise, cells and shapes keep to their ranges', () => {
  for (const [x, y] of places) {
    expect(Math.abs(fbm(x, y, 6))).toBeLessThanOrEqual(1);
    for (const value of [ridged(x, y), billow(x, y), cell(x, y)]) { expect(value).toBeGreaterThanOrEqual(0); expect(value).toBeLessThanOrEqual(1); }
    // The nearest point is never further than the second nearest, nor further than a square's diagonal.
    expect(worley(x, y)).toBeGreaterThanOrEqual(0);
    expect(worley(x, y)).toBeLessThan(1.5);
    expect(worley2(x, y)).toBeGreaterThanOrEqual(0);
    expect([0, 1]).toContain(checker(x, y));
  }
  // One octave is the noise itself; more octaves add detail to it.
  for (const [x, y] of places.slice(0, 50)) expect(fbm(x, y, 1)).toBe(noise2(x, y));
  expect(places.filter(([x, y]) => Math.abs(fbm(x, y, 6) - fbm(x, y, 1)) > 0.01).length).toBeGreaterThan(300);
  // A cell's number is the same all over the cell: two places very close together nearly always agree.
  expect(places.filter(([x, y]) => cell(x + 0.001, y) === cell(x, y)).length).toBeGreaterThan(390);
  expect(new Set(places.map(([x, y]) => cell(x, y))).size).toBeGreaterThan(30);
  // Where a place is in its cell: the two together are as long as the nearest point is far, and a small step
  // within a cell moves the place by that step and no more, since the point has not moved.
  let stepped = 0;
  for (const [x, y] of places) {
    expect(Math.hypot(cellx(x, y, 3), celly(x, y, 3))).toBeCloseTo(worley(x, y, 3), 9);
    if (cell(x + 0.01, y - 0.02, 3) !== cell(x, y, 3)) continue;
    stepped++;
    expect(cellx(x + 0.01, y - 0.02, 3) - cellx(x, y, 3)).toBeCloseTo(0.01, 9);
    expect(celly(x + 0.01, y - 0.02, 3) - celly(x, y, 3)).toBeCloseTo(-0.02, 9);
  }
  expect(stepped).toBeGreaterThan(300);
  // In an expression they take the seed and the period as `worley` does.
  const shape = compile('hypot(cellx(@x * 5, @y * 5, 2, 5), celly(@x * 5, @y * 5, 2, 5)) - worley(@x * 5, @y * 5, 2, 5)', ['@x', '@y'], 6);
  for (const [x, y] of places.slice(0, 40)) expect(Math.abs(shape([x, y]))).toBeLessThan(1e-9);
});

test('bricks are laid in courses, half a brick along from the course below', () => {
  // In a joint it is 0, and in the middle of a brick it is half the brick's height less half the joint.
  expect(brick(0, 0.5, 2, 1, 0.1)).toBe(0);
  expect(brick(1, 0.02, 2, 1, 0.1)).toBe(0);
  expect(brick(1, 0.5, 2, 1, 0.1)).toBeCloseTo(0.45, 9);
  // The course above is half a brick along: its joint is over this brick's middle.
  expect(brick(1, 1.5, 2, 1, 0.1)).toBe(0);
  expect(brick(2, 1.5, 2, 1, 0.1)).toBeCloseTo(0.45, 9);
  // Each brick has its own number, the same all over it.
  expect(brickid(0.2, 0.2, 2, 1)).toBe(brickid(1.8, 0.9, 2, 1));
  expect(brickid(0.2, 0.2, 2, 1)).not.toBe(brickid(2.2, 0.2, 2, 1));
  expect(brickid(0.2, 0.2, 2, 1)).not.toBe(brickid(0.2, 0.2, 2, 1, 5));
  // Told how many bricks and courses an image holds, the numbers repeat, so the brick cut by its edge is one colour.
  expect(brickid(0.2, 1.5, 2, 1, 0, 5, 4)).toBe(brickid(10.2, 1.5, 2, 1, 0, 5, 4));
  expect(brickid(0.2, 1.5, 2, 1, 0, 5, 4)).toBe(brickid(0.2, 5.5, 2, 1, 0, 5, 4));
  expect(brickid(0.2, 1.5, 2, 1)).not.toBe(brickid(10.2, 1.5, 2, 1));
  // A noise stretched one way takes a period each way.
  for (const [x, y] of places.slice(0, 60)) {
    expect(noise2(x + 3, y - 40, 0, 3, 40)).toBeCloseTo(noise2(x, y, 0, 3, 40), 9);
    expect(fbm(x - 3, y + 40, 4, 0.5, 1, 3, 40)).toBeCloseTo(fbm(x, y, 4, 0.5, 1, 3, 40), 9);
    expect(worley(x + 3, y + 40, 0, 3, 40)).toBeCloseTo(worley(x, y, 0, 3, 40), 9);
  }
  expect(brick(1, 1, 0, 1)).toBeNaN();
  // Bias and gain bend a value and keep its ends.
  expect([bias(0, 0.3), bias(1, 0.3), bias(0.5, 0.5), gain(0.5, 0.2), gain(0, 0.2), gain(1, 0.2)].map(v => +v.toFixed(9))).toEqual([0, 1, 0.5, 0.5, 0, 1]);
  expect(bias(0.5, 0.2)).toBeLessThan(0.5);
  expect(gain(0.25, 0.2)).toBeLessThan(0.25);
});

test('an expression compiles to a function of the values it names', () => {
  expect(compile('@x * 2 + @y')([3, 4])).toBe(10);
  expect(compile('smoothstep(0, 1, @x) + step(0.5, @y) + fract(2.25) + mix(10, 20, 0.5) + hypot(3, 4) - 2 ^ 3 % 5')([0.5, 0.7])).toBeCloseTo(0.5 + 1 + 0.25 + 15 + 5 - 3, 9);
  expect(compile('$PI + $TAU + $E + $T', ['$T'])([1])).toBeCloseTo(Math.PI * 3 + Math.E + 1, 9);
  // It gives what the function called directly gives, at every place.
  const made = compile('fbm(@x * 2, @y * 2, 5, 0.6) * 0.5 + worley(@x, @y) + brick(@x, @y, 0.4, 0.2, 0.02)');
  for (const [x, y] of places) expect(made([x, y])).toBe(fbm(x * 2, y * 2, 5, 0.6) * 0.5 + worley(x, y) + brick(x, y, 0.4, 0.2, 0.02));
  // A seed is added to the seed of every noise, written or not, and to nothing else.
  const seededAll = compile('noise2(@x, @y) + fbm(@x, @y) + ridged(@x, @y, 3) + worley(@x, @y, 2) + cell(@x, @y) + brickid(@x, @y, 2, 1) + checker(@x, @y)', ['@x', '@y'], 9);
  for (const [x, y] of places.slice(0, 50)) {
    expect(seededAll([x, y])).toBe(noise2(x, y, 9) + fbm(x, y, 4, 0.5, 9) + ridged(x, y, 3, 0.5, 9) + worley(x, y, 11) + cell(x, y, 9) + brickid(x, y, 2, 1, 9) + checker(x, y));
  }
  // What it may not read is refused when it is compiled, by name.
  expect(() => compile('@z + 1')).toThrow('Unknown name @z');
  expect(() => compile('$T')).toThrow('Unknown name $T');
  expect(() => compile('@x.y')).toThrow('with no .y');
  expect(() => compile('ch("/obj/a/tx")')).toThrow('Channels cannot be read');
  expect(() => parseExpression('fbm(1)', source)).toThrow('Wrong number of arguments to fbm');
});

test('a 256 by 256 image of a pattern is quick to make', () => {
  const made = compile('smoothstep(0.4, 0.6, 0.5 + 0.5 * fbm(@x * 8, @y * 8, 5, 0.5, 0, 8)) * (1 - 0.3 * worley2(@x * 16, @y * 16, 1, 16))');
  const started = Date.now(), values = new Float64Array(2);
  let sum = 0;
  for (let j = 0; j < 256; j++) for (let i = 0; i < 256; i++) { values[0] = i / 256; values[1] = j / 256; sum += made(values); }
  expect(Number.isFinite(sum)).toBe(true);
  expect(Date.now() - started).toBeLessThan(3000);
});

test('span multiplies the period of every noise: what repeated every tile repeats every so many', () => {
  const text = 'fbm(@x * 4, @y * 4, 3, 0.5, 0, 4) + cell(@x * 5, @y * 5, 1, 5) + noise2(@x * 3, @y * 3, 2, 3)';
  const one = compile(text), three = compileExpression(parseExpression(text, source, { attributes: true }), ['@x', '@y'], { span: 3, source });
  const at = (made: (values: ArrayLike<number>) => number, x: number, y: number) => made([x, y]);
  // As written it is the same one tile along; over a span of three it is not, and is the same three along.
  expect(at(one, 0.37, 0.21)).toBeCloseTo(at(one, 1.37, 0.21), 12);
  expect(at(three, 0.37, 0.21)).not.toBeCloseTo(at(three, 1.37, 0.21), 3);
  expect(at(three, 0.37, 0.21)).toBeCloseTo(at(three, 3.37, 0.21), 12);
  expect(at(three, 0.37, 0.21)).toBeCloseTo(at(three, 0.37, 3.21), 12);
  // A noise written with no period has none still.
  const free = compileExpression(parseExpression('noise2(@x, @y)', source, { attributes: true }), ['@x', '@y'], { span: 3, source });
  expect(at(free, 0.4, 0.2)).toBeCloseTo(at(compile('noise2(@x, @y)'), 0.4, 0.2), 12);
});
