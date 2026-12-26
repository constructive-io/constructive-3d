import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';

import { compileScene, evaluateFrame } from '@constructive-3d/core';

import { toRenderScene } from '../src/export';
import { renderWithBlender } from '../src/render';

const lines = [
  'add camera', 'name eye', 'position 0 0 40', 'camera lookat 0 0 0', 'view camera eye', 'view bgcolor 0.18 0.18 0.18',
  'add sphere', 'diffuse 0.8 0.15 0.1 1', 'add light', 'light dir', 'position 0 0 1', 'diffuse 1 1 1 1',
];

function exported(...more: string[]) {
  const compiled = compileScene({ path: 'color.c3d', text: [...lines, ...more].join('\n') });
  if ('diagnostics' in compiled) throw new Error(JSON.stringify(compiled.diagnostics));
  const snapshot = evaluateFrame(compiled.value, 0);
  if ('diagnostics' in snapshot) throw new Error(JSON.stringify(snapshot.diagnostics));
  return toRenderScene(compiled.value, snapshot.value);
}

/** The 8-bit samples of a PNG, four to a pixel. */
function pixels(path: string): number[] {
  const png = readFileSync(path), data: Buffer[] = [];
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  expect([png[24], png[25]]).toEqual([8, 6]);
  for (let offset = 8; offset < png.length;) {
    const size = png.readUInt32BE(offset);
    if (png.toString('ascii', offset + 4, offset + 8) === 'IDAT') data.push(png.subarray(offset + 8, offset + 8 + size));
    offset += size + 12;
  }
  const raw = inflateSync(Buffer.concat(data)), line = width * 4, out: number[] = [];
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (line + 1)];
    for (let i = 0; i < line; i++) {
      const a = i >= 4 ? out[y * line + i - 4] : 0, b = y ? out[(y - 1) * line + i] : 0, c = i >= 4 && y ? out[(y - 1) * line + i - 4] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      const by = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      out.push((raw[y * (line + 1) + 1 + i] + by) & 255);
    }
  }
  return out;
}

test('the scene\'s exposure, film look, grade, glare and passes are exported', () => {
  const scene = exported('view exposure -1', 'view look film', 'view grade saturation 0.5', 'view glare 0.4 2', 'view pass depth ao');
  expect(scene).toMatchObject({ exposure: -1, glare: { amount: 0.4, threshold: 2 }, passes: ['depth', 'ao'], grade: { saturation: 0.5, contrast: 1 } });
  expect(scene.film).toEqual({ golden: 0, daylight: 1, open: expect.closeTo(1.7), key: expect.closeTo(0.18), night: 0 });
  const plain = exported();
  for (const key of ['exposure', 'film', 'grade', 'glare', 'passes']) expect(plain).not.toHaveProperty(key);
});

test('the film look\'s eye is used to the lamps the viewer counts, and to no area light', () => {
  const night = ['world origin 48.85 2.35 35', 'world datetime 2026-12-21T00:00:00Z', 'world environment nishita', 'view look film'];
  const lamp = ['add light', 'name lamp', 'position 1 1 38', 'diffuse 1 1 1 1', 'light intensity 40'];
  const dark = exported(...night).film!;
  expect(dark.night).toBeGreaterThan(0);
  expect(exported(...night, ...lamp, 'light point').film!.night).toBeLessThan(dark.night);
  expect(exported(...night, ...lamp, 'light area 1 1').film).toEqual(dark);
  expect(exported(...night, ...lamp, 'light area 1 1', 'light off').film).toEqual(dark);
});

test('the command line takes passes only by name and only into an EXR', () => {
  const dir = mkdtempSync(join(tmpdir(), 'constructive-3d-color-'));
  try {
    writeFileSync(join(dir, 'scene.c3d'), lines.join('\n'));
    const run = (out: string, passes: string) => spawnSync(process.execPath,
      [join(__dirname, '../dist/cli.js'), join(dir, 'scene.c3d'), '-o', join(dir, out), '--passes', passes], { encoding: 'utf8' });
    expect(run('a.png', 'depth').stderr).toContain('--passes needs an .exr output');
    expect(run('a.exr', 'velocity').stderr).toContain('--passes takes a comma-separated list of depth');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('grades in Cycles through the same display transform, and writes linear EXR passes, when Blender is installed', async () => {
  const blender = process.env.BLENDER;
  if (!blender) return;
  const dir = mkdtempSync(join(tmpdir(), 'constructive-3d-color-'));
  try {
    const render = async (file: string, ...more: string[]) => {
      const path = join(dir, file);
      await renderWithBlender(exported(...more), path, { blender, width: 48, height: 32, samples: 4, denoise: false });
      return path;
    };
    const shown = async (name: string, ...more: string[]) => pixels(await render(name + '.png', ...more));
    const plain = await shown('plain'), centre = (16 * 48 + 24) * 4;
    const apart = (a: number[], b: number[]) => Math.max(...a.map((value, i) => Math.abs(value - b[i])));
    // A grade that changes nothing to speak of goes the graded way and comes out as Blender's own render does.
    expect(apart(plain, await shown('neutral', 'view grade saturation 1.00001'))).toBeLessThanOrEqual(2);
    // A fixed exposure is the same whether Blender applies it or the grade does.
    const darker = await shown('darker', 'view exposure -1');
    expect(darker[centre]).toBeLessThan(plain[centre] - 20);
    expect(apart(darker, await shown('darker-graded', 'view exposure -1', 'view grade saturation 1.00001'))).toBeLessThanOrEqual(2);
    const mono = await shown('mono', 'view look mono');
    expect(Math.abs(mono[centre] - mono[centre + 2])).toBeLessThanOrEqual(2);
    expect(plain[centre] - plain[centre + 2]).toBeGreaterThan(30);
    const glare = await shown('glare', 'view glare 1 0');
    expect(glare[0]).toBeGreaterThan(plain[0] + 5);
    // A threshold far above white still finds what is brighter than it.
    const hot = ['add sphere', 'scale 0.2 0.2 0.2', 'position 16 0 0', 'emission 300 300 300 1'];
    const unlit = await shown('hot', ...hot), lit = await shown('hot-glare', ...hot, 'view glare 1 200');
    expect(apart(unlit, lit)).toBeGreaterThan(5);
    const film = await shown('film', 'view look film');
    expect(apart(plain, film)).toBeGreaterThan(5);

    // Sunlight under the computed sky is exposed like the scene's own lamps, not six stops over.
    const sunlit = await shown('sunlit', 'world datetime 2026-06-21T12:00:00Z', 'world origin 48.85 2.35 35', 'world environment nishita');
    expect(sunlit[centre]).toBeLessThan(250);
    expect(sunlit[centre]).toBeGreaterThan(60);

    const exr = readFileSync(await render('passes.exr', 'view exposure -4', 'view pass depth normal albedo diffuse-direct ao'));
    expect(exr.readUInt32LE(0)).toBe(20000630);
    for (const channel of ['ViewLayer.Combined.R', 'ViewLayer.Depth.Z', 'ViewLayer.Normal.X', 'ViewLayer.DiffCol.R', 'ViewLayer.GlossCol.R', 'ViewLayer.TransCol.R', 'ViewLayer.DiffDir.R', 'ViewLayer.AO.R']) {
      expect(exr.includes(channel)).toBe(true);
    }
    expect(exr.includes('ViewLayer.Position.X')).toBe(false);
    const preview = await renderWithBlender(exported('view pass depth diffuse-indirect'), join(dir, 'eevee.exr'),
      { blender, engine: 'eevee', width: 48, height: 32, samples: 4 });
    expect(preview.degradations).toContainEqual({
      feature: 'passes', severity: 'unsupported', reason: 'EEVEE does not write these passes: diffuse-indirect.',
    });
    const single = readFileSync(await render('beauty.exr'));
    expect(single.includes('ViewLayer.Combined')).toBe(false);
    if (spawnSync('ffmpeg', ['-version']).status === 0) {
      // Scene-linear: the background is the authored 0.18, not its display value.
      const corner = execFileSync('ffmpeg', ['-v', 'error', '-i', join(dir, 'beauty.exr'), '-vf', 'crop=1:1:0:0', '-f', 'rawvideo', '-pix_fmt', 'gbrpf32le', '-']);
      expect(corner.readFloatLE(0)).toBeCloseTo(0.18, 2);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}, 180_000);
