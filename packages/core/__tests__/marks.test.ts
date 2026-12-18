import { type GroundMark, groundMarks, isGroundMark, placeMarks } from '../dist/index.js';

const shade: GroundMark = { field: 'shade', at: [1, 0], radius: 2, strength: 0.8 };
const walk: GroundMark = { field: 'surface', line: [[0, 0], [0, 4]], radius: 1, kind: 'gravel' };

test('a mark is a named effect with a shape on the ground', () => {
  expect(isGroundMark(shade)).toBe(true);
  expect(isGroundMark(walk)).toBe(true);
  expect(isGroundMark({ field: 'shade', radius: 2 })).toBe(false);
  expect(isGroundMark({ field: 'shade', at: [0, 0], radius: 0 })).toBe(false);
  expect(isGroundMark({ field: 'shade', at: [0, 0], radius: 1, strength: 2 })).toBe(false);
  expect(isGroundMark({ field: 'wear', line: [[0, 0]], radius: 1 })).toBe(false);
  expect(isGroundMark({ field: 'wear', at: [0, 0], line: [[0, 0], [1, 1]], radius: 1 })).toBe(false);
  expect(isGroundMark({ at: [0, 0], radius: 1 })).toBe(false);
});

test('marks go where the thing that left them goes', () => {
  // Moved, turned a quarter about the upright, and made twice the size.
  const turned = [0, 0, -2, 0, 0, 2, 0, 0, 2, 0, 0, 0, 10, 0, 20, 1];
  const [moved, line] = placeMarks([shade, walk], turned);
  expect(moved.at![0]).toBeCloseTo(10, 9);
  expect(moved.at![1]).toBeCloseTo(18, 9);
  expect(moved.radius).toBeCloseTo(4, 9);
  expect(moved.strength).toBe(0.8);
  expect(line.line![1][0]).toBeCloseTo(18, 9);
  expect(line.line![1][1]).toBeCloseTo(20, 9);
  expect(line.kind).toBe('gravel');

  const tree = { kind: 'merge', geometries: [], marks: [shade, { field: 'nonsense' }] };
  // Read through a merge, through what was moved, through copies and through levels of detail.
  expect(groundMarks(tree)).toEqual([shade]);
  const placed = { kind: 'transform', geometry: tree, translate: [5, 0, -3], scale: [1, 1, 1] };
  expect(groundMarks({ kind: 'merge', geometries: [placed, { kind: 'merge', geometries: [], marks: [walk] }] }).map(mark => mark.at ?? mark.line![0])).toEqual([[6, -3], [0, 0]]);
  const many = { kind: 'instances', geometry: tree, matrices: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 0, 0, 1, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -4, 0, 9, 1] };
  expect(groundMarks(many).map(mark => mark.at)).toEqual([[3, 0], [-3, 9]]);
  expect(groundMarks({ kind: 'lod', levels: [{ distance: 0, geometry: tree }, { distance: 50, geometry: { kind: 'merge', geometries: [], marks: [walk] } }] })).toEqual([shade]);
  expect(groundMarks(undefined)).toEqual([]);
  expect(groundMarks({ primitive: 'mesh' })).toEqual([]);
});

test('things set down at places bring their marks to those places', () => {
  const marked = { primitive: 'mesh', positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2], marks: [shade] };
  const set = groundMarks({ kind: 'merge', geometries: [[4, 0, 0], [0, 0, -6]].map(translate => ({ kind: 'transform', geometry: marked, translate, scale: [1, 1, 1] })) });
  expect(set.map(mark => mark.at)).toEqual([[5, 0], [1, -6]]);
});
