import { compileScene, evaluateFrame, fromStorageGraph, type Result, toStorageGraph } from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}
const compile = (...lines: string[]) => compileScene({ path: 'memory', text: lines.join('\n') });
const frame = (n: number, ...lines: string[]) => value(evaluateFrame(value(compile(...lines)), n));
const code = (...lines: string[]) => {
  const result = compile(...lines);
  return 'diagnostics' in result ? result.diagnostics[0].code : 'ok';
};

test('scenes without haze have none', () => {
  expect(frame(0, 'world sky on').world?.haze).toBeUndefined();
});

test('world haze fields with defaults reach every frame', () => {
  const lines = ['world haze density 0.01', 'world haze height 30'];
  expect(frame(0, ...lines).world?.haze).toEqual({ density: 0.01, color: [1, 1, 1], anisotropy: 0.7, height: 30 });
  expect(frame(5, ...lines, 'world haze color 0.9 0.95 1', 'world haze anisotropy -0.2').world?.haze)
    .toEqual({ density: 0.01, color: [0.9, 0.95, 1], anisotropy: -0.2, height: 30 });
});

test('world haze patches says how uneven the haze is: left out when it is even, kept with the rest, and from 0 to 1', () => {
  const lines = ['world haze density 0.02', 'world haze height 6'];
  expect(frame(0, ...lines, 'world haze patches 0.6').world?.haze).toEqual({ density: 0.02, color: [1, 1, 1], anisotropy: 0.7, height: 6, patches: 0.6 });
  // Before or after the rest, it is the same haze.
  expect(frame(0, 'world haze patches 0.6', ...lines).world?.haze).toEqual({ density: 0.02, color: [1, 1, 1], anisotropy: 0.7, height: 6, patches: 0.6 });
  // Even haze says nothing of patches: a scene that asks for none is as one that never said.
  expect(frame(0, ...lines, 'world haze patches 0').world?.haze).toEqual(frame(0, ...lines).world?.haze);
  expect(frame(0, ...lines, 'world haze patches 0.6', 'world haze patches 0').world?.haze).toEqual(frame(0, ...lines).world?.haze);
  expect(value(fromStorageGraph(toStorageGraph(value(compile(...lines, 'world haze patches 0.4'))))).world?.haze?.patches).toBe(0.4);
  expect(code('world haze patches 1.5')).toBe('invalid-operands');
  expect(code('world haze patches -0.1')).toBe('invalid-operands');
  expect(code('world haze patches')).not.toBeUndefined();
});

test('world haze banks says how far the haze lies in banks: left out when it does not, kept with the rest, and from 0 to 1', () => {
  const lines = ['world haze density 0.02', 'world haze height 80'];
  expect(frame(0, ...lines, 'world haze banks 0.7').world?.haze).toEqual({ density: 0.02, color: [1, 1, 1], anisotropy: 0.7, height: 80, banks: 0.7 });
  expect(frame(0, 'world haze banks 0.7', 'world haze patches 0.5', ...lines).world?.haze).toEqual({ density: 0.02, color: [1, 1, 1], anisotropy: 0.7, height: 80, patches: 0.5, banks: 0.7 });
  expect(frame(0, ...lines, 'world haze banks 0').world?.haze).toEqual(frame(0, ...lines).world?.haze);
  expect(frame(0, ...lines, 'world haze banks 0.7', 'world haze banks 0').world?.haze).toEqual(frame(0, ...lines).world?.haze);
  expect(value(fromStorageGraph(toStorageGraph(value(compile(...lines, 'world haze banks 0.4'))))).world?.haze?.banks).toBe(0.4);
  expect(code('world haze banks 1.5')).toBe('invalid-operands');
  expect(code('world haze banks -0.1')).toBe('invalid-operands');
});

test('world haze wisps says how far the haze goes by in wisps: left out when it does not, kept with the rest, and from 0 to 1', () => {
  const lines = ['world haze density 0.02', 'world haze height 80'];
  expect(frame(0, ...lines, 'world haze wisps 0.7').world?.haze).toEqual({ density: 0.02, color: [1, 1, 1], anisotropy: 0.7, height: 80, wisps: 0.7 });
  expect(frame(0, 'world haze wisps 0.7', 'world haze banks 0.5', ...lines).world?.haze).toEqual({ density: 0.02, color: [1, 1, 1], anisotropy: 0.7, height: 80, banks: 0.5, wisps: 0.7 });
  expect(frame(0, ...lines, 'world haze wisps 0').world?.haze).toEqual(frame(0, ...lines).world?.haze);
  expect(frame(0, ...lines, 'world haze wisps 0.7', 'world haze wisps 0').world?.haze).toEqual(frame(0, ...lines).world?.haze);
  expect(value(fromStorageGraph(toStorageGraph(value(compile(...lines, 'world haze wisps 0.4'))))).world?.haze?.wisps).toBe(0.4);
  expect(code('world haze wisps 1.5')).toBe('invalid-operands');
  expect(code('world haze wisps -0.1')).toBe('invalid-operands');
});

test('world rain says how hard it is raining: it reaches every frame, survives storage, and is left out when it is not', () => {
  expect(frame(0, 'world rain 0.6').world?.rain).toBe(0.6);
  expect(frame(0, 'world rain 0').world?.rain).toBeUndefined();
  expect(frame(0, 'world sky on').world?.rain).toBeUndefined();
  expect(value(fromStorageGraph(toStorageGraph(value(compile('world rain 0.4'))))).world?.rain).toBe(0.4);
  expect(code('world rain 1.5')).toBe('invalid-operands');
  expect(code('world rain -0.1')).toBe('invalid-operands');
  expect(code('world rain')).not.toBeUndefined();
});

test('world wet says how wet the ground is: it reaches every frame, survives storage, and is left out when dry', () => {
  expect(frame(0, 'world wet 0.6').world?.wet).toBe(0.6);
  expect(frame(5, 'world wet 0.6', 'world wet 1').world?.wet).toBe(1);
  expect(frame(0, 'world wet 0').world?.wet).toBeUndefined();
  expect(frame(0, 'world sky on').world?.wet).toBeUndefined();
  const scene = value(compile('world wet 0.4'));
  expect(value(fromStorageGraph(toStorageGraph(scene))).world?.wet).toBe(0.4);
  expect(code('world wet 1.5')).toBe('invalid-operands');
  // Wet ground can be told to mirror what stands on it, at a height: it reaches a frame only while the ground is wet.
  expect(frame(0, 'world wet 0.9', 'world wet mirror 0').world?.wetMirror).toBe(0);
  expect(frame(0, 'world wet 0.9', 'world wet mirror 12.5').world?.wetMirror).toBe(12.5);
  expect(frame(0, 'world wet 0.9', 'world wet mirror 0').world?.wet).toBe(0.9);
  expect(frame(0, 'world wet 0.9').world?.wetMirror).toBeUndefined();
  expect(frame(0, 'world wet 0.9', 'world wet mirror 0', 'world wet mirror off').world?.wetMirror).toBeUndefined();
  expect(frame(0, 'world wet mirror 0').world?.wetMirror).toBeUndefined();
  expect(frame(0, 'world rain 0.5', 'world wet mirror 0').world?.wetMirror).toBe(0);
  expect(value(fromStorageGraph(toStorageGraph(value(compile('world wet 0.4', 'world wet mirror 2'))))).world?.wetMirror).toBe(2);
  expect(code('world wet mirror')).not.toBe('ok');
  expect(code('world wet mirror low')).not.toBe('ok');
  expect(code('world wet -0.1')).toBe('invalid-operands');
  expect(code('world wet')).not.toBeUndefined();
});

test('haze survives storage', () => {
  const scene = value(compile('world haze density 0.02', 'world haze color 1 0.9 0.8'));
  const loaded = value(fromStorageGraph(toStorageGraph(scene)));
  expect(loaded.world?.haze).toEqual(scene.world?.haze);
});

test('invalid haze values are rejected', () => {
  expect(code('world haze density -1')).toBe('invalid-operands');
  expect(code('world haze anisotropy 1')).toBe('invalid-operands');
  expect(code('world haze height -5')).toBe('invalid-operands');
  expect(code('world haze color 1 -1 1')).toBe('invalid-operands');
  expect(code('world haze thickness 2')).toBe('invalid-operands');
  expect(code('world haze density 1 2')).not.toBe('ok');
});

test('beam light defaults off and toggles, also in timed events', () => {
  const beam = (n: number, ...lines: string[]) => frame(n, 'add beam', ...lines).objects.find(o => o.kind === 'beam')?.beam;
  expect(beam(0)?.light).toBe(false);
  expect(beam(0, 'beam light on')?.light).toBe(true);
  expect(beam(20, 'beam light on', 'at 10 beam light off')?.light).toBe(false);
  expect(code('add beam', 'beam light maybe')).toBe('invalid-operands');
});
