import { BEAD_RETURN, STREET_FINISHES, streetGround } from '../src/street-ground';

test('the ground of a street: asphalt, concrete and road paint, each drawn from where it is and a hash that is exact anywhere', () => {
  expect(STREET_FINISHES).toEqual({ asphalt: 12, concrete: 13, paint: 14 });
  const code = streetGround.declarations;
  // Every random number is from an integer hash: none from the sine of a large number, which loses its digits far
  // from the middle of the world and shows as a weave across a road.
  expect(code).toContain('uint c3dStreetMix(uint v)');
  expect(code).not.toMatch(/fract\(sin\(/);
  // The layers: value noise, a fractal sum of it, and a scatter of cells; and a fade for what is finer than the picture.
  for (const name of ['c3dStreetNoise', 'c3dStreetCloud', 'c3dStreetScatter', 'c3dStreetSeen', 'c3dStreetAsphalt', 'c3dStreetPaved', 'c3dStreetPaint'])
    expect(code).toContain(name + '(');
  // Each of the three is told from the finish a corner carries, and each sets colour, roughness and facing.
  for (const part of [streetGround.color, streetGround.roughness, streetGround.normal]) expect(part.length).toBeGreaterThan(0);
  expect(streetGround.color).toContain('c3dDetailFinish');
  // Paint sends light back toward a lamp, and not toward the sun.
  expect(code).toContain('c3dStreetBeads');
  expect(streetGround.beads).toContain('c3dStreetLamp');
  expect(BEAD_RETURN).toBeGreaterThan(0);
  expect(BEAD_RETURN).toBeLessThan(1);
});
