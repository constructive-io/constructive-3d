import { compileScene, evaluateFrame, fromStorageGraph, toStorageGraph, usedSensorHeight, verticalFov } from '../dist/index.js';

function compile(text: string) {
  const compiled = compileScene({ path: 'scene.c3d', text }, { frameCount: 2 });
  if ('diagnostics' in compiled) throw new Error(compiled.diagnostics[0].message);
  return compiled.value;
}

function camera(text: string, frame = 0) {
  const snapshot = evaluateFrame(compile('add camera\nname eye\n' + text), frame);
  if ('diagnostics' in snapshot) throw new Error(snapshot.diagnostics[0].message);
  return snapshot.value.cameras.find(object => object.path === '/obj/eye')!.camera!;
}

describe('camera optics', () => {
  it('leaves a camera without lens commands a pinhole', () => {
    const plain = camera('fovy 30\nsensor 23.5 15.6\nfocus 4');
    expect(plain.fovy).toBe(30);
    expect(plain.optics).toBeUndefined();
  });

  it('takes its field of view from the focal length and the sensor', () => {
    const lens = camera('focal 50');
    expect(lens.fovy).toBeCloseTo(26.99, 2);
    expect(lens.optics).toEqual({ focalLength: 50, sensor: [36, 24] });
    // A picture wider than the sensor uses its whole width, a narrower one its whole height.
    expect(usedSensorHeight([36, 24], 16 / 9)).toBeCloseTo(20.25);
    expect(verticalFov(lens, 16 / 9)).toBeCloseTo(22.895, 2);
    expect(verticalFov(lens, 1)).toBeCloseTo(26.99, 2);
  });

  it('lets the later of focal and fovy set the field of view', () => {
    expect(camera('focal 50\nfovy 40')).toMatchObject({ fovy: 40 });
    expect(camera('fovy 40\nfocal 50').fovy).toBeCloseTo(26.99, 2);
  });

  it('records aperture, shutter, bloom and glare', () => {
    expect(camera('fstop 2.8\nfocus 6\nbokeh 7 15 1.5\nshutter 180\nbloom 0.3\nglare 0.2 6 30 2').optics).toEqual({
      sensor: [36, 24], aperture: { fstop: 2.8, focusDistance: 6, blades: 7, rotation: 15, ratio: 1.5 }, shutter: 180,
      bloom: { strength: 0.3, threshold: 1, size: 0.5 }, glare: { strength: 0.2, streaks: 6, angle: 30, threshold: 2 },
    });
    expect(camera('fstop 2\nshutter 90\nbloom 1\nglare 1\nfstop off\nshutter off\nbloom off\nglare off').optics).toBeUndefined();
  });

  it('animates optics parameters through channels', () => {
    const text = 'fstop 2\nat 1 focus 3';
    expect(camera(text, 1).optics?.aperture?.focusDistance).toBe(3);
  });

  it('keeps the optics through a storage graph', () => {
    const restored = fromStorageGraph(toStorageGraph(compile('add camera\nname eye\nfocal 85\nfstop 1.4')));
    if ('diagnostics' in restored) throw new Error(restored.diagnostics[0].message);
    const snapshot = evaluateFrame(restored.value, 0);
    if ('diagnostics' in snapshot) throw new Error(snapshot.diagnostics[0].message);
    expect(snapshot.value.cameras.find(o => o.path === '/obj/eye')?.camera?.optics?.focalLength).toBe(85);
  });

  it.each(['focal 0', 'sensor 36', 'fstop -1', 'focus 0', 'bokeh 2', 'bokeh 5.5', 'bokeh 6 0 3', 'shutter 400', 'bloom 2', 'glare 0.5 1'])(
    'rejects %s', command => {
      expect(() => camera(command)).toThrow();
    });

  it('rejects lens commands on anything but a camera', () => {
    expect(() => compile('add cube\nfstop 2')).toThrow('requires a camera');
  });
});
