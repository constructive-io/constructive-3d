// (The kit's own file, not its package: the renderer does not depend on the kit, and this is what keeps the two in step.)
import { asphaltKinds, asphaltNumbers, concreteKinds, concreteNumbers, roadPaintKinds, roadPaintNumbers } from '../../kit/src/pavement';
import { BEAD_NARROW, PAVEMENT_NUMBERS, pavementUniforms, STREET_FINISHES, streetGround } from '../src/street-ground';

test('the ground of a street: asphalt, concrete and road paint, each drawn from where it is and a hash that is exact anywhere', () => {
  expect(STREET_FINISHES).toEqual({ asphalt: 12, concrete: 13, paint: 14 });
  const code = streetGround.declarations;
  // Every random number is from an integer hash: none from the sine of a large number, which loses its digits far
  // from the middle of the world and shows as a weave across a road.
  expect(code).toContain('uint c3dPaveMix(uint v)');
  expect(code).not.toMatch(/fract\(sin\(/);
  // The layers: value noise, a fractal sum of it, a scatter; a fade for what is finer than the picture, and what
  // the unseen still does to it; lumps of stone and the heights asphalt and concrete are drawn from.
  for (const name of ['c3dPaveNoise', 'c3dPaveCloud', 'c3dPaveScatter', 'c3dPaveSeen', 'c3dPaveUnseen', 'c3dPaveLumps', 'c3dPaveHigh', 'c3dPaveCast', 'c3dPaveAsphalt', 'c3dPavePaved', 'c3dPavePaint'])
    expect(code).toContain(name + '(');
  // Each of the three is told from the finish a corner carries, and each sets colour, roughness and facing.
  for (const part of [streetGround.color, streetGround.roughness, streetGround.normal, streetGround.glow]) expect(part.length).toBeGreaterThan(0);
  expect(streetGround.color).toContain('c3dDetailFinish');
  // A piece's seed is rounded before it is hashed: across a triangle it is not quite a whole number.
  expect(code).toContain('floor(lay.w + 0.5)');
  // Paint sends light back toward a lamp, and not toward the sun.
  expect(code).toContain('c3dPaveBeads');
  expect(streetGround.beads).toContain('c3dPaveLamp');
  expect(BEAD_NARROW).toBeGreaterThan(1);
});

test('what a material is handed is the kit\'s numbers, in the kit\'s order, each as its first kind has it', () => {
  const kit = { asphalt: [asphaltNumbers, asphaltKinds], concrete: [concreteNumbers, concreteKinds], paint: [roadPaintNumbers, roadPaintKinds] } as const;
  for (const material of ['asphalt', 'concrete', 'paint'] as const) {
    const [numbers, kinds] = kit[material], first = Object.values(kinds)[0].numbers!;
    expect(Object.keys(PAVEMENT_NUMBERS[material])).toEqual(Object.keys(numbers));
    expect(PAVEMENT_NUMBERS[material]).toEqual(first);
    // Every name is a number the shader reads.
    const letter = { asphalt: 'A', concrete: 'C', paint: 'P' }[material];
    for (const name of Object.keys(numbers)) expect(streetGround.declarations).toContain(`#define ${letter}_${name} `);
    // And every kind says every number, within what the number may be.
    for (const kind of Object.values(kinds)) for (const [name, [, least, most]] of Object.entries(numbers)) {
      expect(kind.numbers![name]).toBeGreaterThanOrEqual(least);
      expect(kind.numbers![name]).toBeLessThanOrEqual(most);
    }
  }
  const usual = pavementUniforms(), told = pavementUniforms({ asphalt: { age: 29, stoneColor: [0.5, 0.4, 0.3] }, concrete: { margin: 0 } });
  expect(usual.c3dPaveA.value).toEqual(Object.values(PAVEMENT_NUMBERS.asphalt));
  expect((told.c3dPaveA.value as number[])[0]).toBe(29);
  expect((told.c3dPaveC.value as number[])[Object.keys(PAVEMENT_NUMBERS.concrete).indexOf('margin')]).toBe(0);
  expect(told.c3dPaveStone.value).toEqual([0.5, 0.4, 0.3]);
});
