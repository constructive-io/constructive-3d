import { compileScene, evaluateFrame, fromStorageGraph, gradeColor, NEUTRAL_GRADE, resolveGrade, toStorageGraph } from '../dist/index.js';
import type { Result } from '../dist/types.js';

const value = <T>(result: Result<T>): T => {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
};
const compile = (...lines: string[]) => compileScene({ path: 'grade.c3d', text: lines.join('\n') });
const shown = (...lines: string[]) => value(evaluateFrame(value(compile(...lines)), 0));

test('a named look is a grade, and view grade sets values over it', () => {
  expect(shown('view look warm').displayGrade).toEqual({ ...NEUTRAL_GRADE, temperature: 0.35 });
  expect(shown('view grade saturation 0.5', 'view look mono').displayGrade).toEqual({ contrast: 1.15, saturation: 0.5, temperature: 0, tint: 0, vignette: 0.25 });
  expect(shown('view look film').displayGrade).toBeUndefined();
  expect(shown('view look film', 'view grade contrast 1.2').displayGrade).toEqual({ ...NEUTRAL_GRADE, contrast: 1.2 });
  expect(shown('view grade tint 0.5', 'view grade none').displayGrade).toBeUndefined();
});

test('glare and passes are carried to the snapshot and through storage', () => {
  const scene = value(compile('view look cool', 'view grade vignette 0.3', 'view glare 0.4 2', 'view pass depth normal depth'));
  for (const one of [scene, value(fromStorageGraph(toStorageGraph(scene)))]) {
    const snapshot = value(evaluateFrame(one, 0));
    expect(snapshot.displayGrade).toEqual({ ...NEUTRAL_GRADE, temperature: -0.35, vignette: 0.3 });
    expect(snapshot.displayGlare).toEqual({ amount: 0.4, threshold: 2 });
    expect(snapshot.renderPasses).toEqual(['depth', 'normal']);
  }
  expect(shown('view glare 0').displayGlare).toEqual({ amount: 0, threshold: 1 });
  expect(shown('view glare 0.5', 'view glare auto').displayGlare).toBeUndefined();
  expect(shown('view pass ao', 'view pass none').renderPasses).toBeUndefined();
});

test.each([
  'view look sepia', 'view grade gamma 1', 'view grade contrast 3', 'view grade saturation', 'view glare 2',
  'view glare 0.5 -1', 'view pass', 'view pass depth velocity',
])('rejects %s', line => {
  expect(compile(line)).toHaveProperty('diagnostics');
});

test('the grade keeps middle grey through contrast and takes the colour out at saturation 0', () => {
  expect(gradeColor([0.18, 0.18, 0.18], { ...NEUTRAL_GRADE, contrast: 1.5 })[0]).toBeCloseTo(0.18);
  expect(gradeColor([0.36, 0.36, 0.36], { ...NEUTRAL_GRADE, contrast: 1.5 })[0]).toBeCloseTo(0.18 * 2 ** 1.5);
  const grey = gradeColor([0.5, 0.2, 0.1], { ...NEUTRAL_GRADE, saturation: 0 });
  expect(new Set(grey.map(x => x.toFixed(6))).size).toBe(1);
  const [r, , b] = gradeColor([0.2, 0.2, 0.2], resolveGrade('warm')!);
  expect(r).toBeGreaterThan(b);
  expect(gradeColor([0.2, 0.2, 0.2], { ...NEUTRAL_GRADE, vignette: 1 }, 0, 0)[0]).toBeCloseTo(0.1);
});
