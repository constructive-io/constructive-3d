#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { hostLibraries, withSkies } from '@constructive-3d/assets';
import { compileScene, evaluateFrame, type FrameSnapshot, RENDER_PASSES, type RenderPass } from '@constructive-3d/core';

import { toRenderScene } from './export.js';
import { renderWithBlender } from './render.js';

const usage = `Usage: constructive-3d-blender <scene.c3d> -o <out.png|out.exr> [options]
  --frame N        frame to render (default 0)
  --width N        image width (default 1280)
  --height N       image height (default 720)
  --engine cycles|eevee   render engine (default cycles)
  --samples N      render samples (default 128)
  --no-denoise     turn off the Cycles denoiser
  --gpu            use a compatible GPU for Cycles
  --beam-power N   beam spot W/sr per unit intensity (default 1000)
  --beam-glow N    beam shaft radiance per unit intensity (default 1)
  --lens-glow N    beam lens emission per unit intensity (default 20, 0 = off)
  --bloom N        glare about bright light, 0 to 1 (default: the scene's view glare)
  --passes A,B     passes of an .exr output (default: the scene's view pass)
  --view-transform standard|agx   override the scene's display transform
  --blender PATH   Blender executable (default $BLENDER or blender)
  --scene FILE     also write the exported render scene JSON
  --report FILE    write the render profile and degradations as JSON
  --use MODULE     add a project's own asset package (may be given more than once)`;

async function main(argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv, allowPositionals: true, options: {
      out: { type: 'string', short: 'o' }, frame: { type: 'string' }, width: { type: 'string' }, height: { type: 'string' },
      samples: { type: 'string' }, 'no-denoise': { type: 'boolean' }, blender: { type: 'string' }, scene: { type: 'string' },
      engine: { type: 'string' }, report: { type: 'string' },
      gpu: { type: 'boolean' }, 'beam-power': { type: 'string' }, 'beam-glow': { type: 'string' }, 'lens-glow': { type: 'string' }, bloom: { type: 'string' },
      passes: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
      'view-transform': { type: 'string' },
      use: { type: 'string', multiple: true },
    },
  });
  if (values.help || positionals.length !== 1 || !values.out) {
    console.error(usage);
    return values.help ? 0 : 2;
  }
  const requestedTransform = values['view-transform'];
  const engine = values.engine;
  if (engine !== undefined && engine !== 'cycles' && engine !== 'eevee') {
    throw new Error('Expected cycles or eevee for --engine');
  }
  const viewTransform = requestedTransform === 'standard' || requestedTransform === 'agx' ? requestedTransform : undefined;
  if (requestedTransform !== undefined && viewTransform === undefined) {
    throw new Error('Expected standard or agx for --view-transform');
  }
  const integer = (value: string | undefined, fallback: number, label: string) => {
    if (value === undefined) return fallback;
    const n = Number(value);
    if (!Number.isInteger(n) || n < 0) throw new Error(`Expected a non-negative integer for --${label}`);
    return n;
  };
  const number = (value: string | undefined, fallback: number, label: string) => {
    if (value === undefined) return fallback;
    const n = Number(value);
    if (!Number.isFinite(n) || n < 0) throw new Error(`Expected a non-negative number for --${label}`);
    return n;
  };
  const passes = values.passes?.split(',') as RenderPass[] | undefined;
  if (passes) {
    if (!passes.every(name => RENDER_PASSES.includes(name))) throw new Error('--passes takes a comma-separated list of ' + RENDER_PASSES.join(', '));
    if (!values.out.toLowerCase().endsWith('.exr')) throw new Error('--passes needs an .exr output');
  }
  const path = resolve(positionals[0]);
  const text = readFileSync(path, 'utf8');
  const used = (values.use ?? []).map(file => resolve(file));
  const modules = await Promise.all(used.map(file => import(pathToFileURL(file).href) as Promise<unknown>));
  const compiled = compileScene({ path, text }, { ...hostLibraries({ modules, moduleNames: used }), readFile: withSkies(file => {
    try {
      return readFileSync(resolve(dirname(path), file));
    } catch (error) {
      const { code } = error as NodeJS.ErrnoException;
      if (code === 'ENOENT' || code === 'ENOTDIR') return null;
      throw error;
    }
  }) });
  if ('diagnostics' in compiled) {
    for (const d of compiled.diagnostics) console.error(`${d.source?.file ?? path}:${d.source?.line ?? 0}: ${d.code}: ${d.message}`);
    return 1;
  }
  const index = integer(values.frame, 0, 'frame');
  const frame = evaluateFrame(compiled.value, index);
  if ('diagnostics' in frame) {
    for (const d of frame.diagnostics) console.error(`${d.code}: ${d.message}`);
    return 1;
  }
  let next: FrameSnapshot | undefined;
  if (frame.value.cameras.some(camera => camera.camera?.optics?.shutter)) {
    const after = evaluateFrame(compiled.value, index + 1);
    if ('value' in after) next = after.value;
    else console.error('No motion blur: there is no frame after ' + index);
  }
  await renderWithBlender(toRenderScene(compiled.value, frame.value, { baseDir: dirname(path), next }), values.out, {
    width: integer(values.width, 1280, 'width'), height: integer(values.height, 720, 'height'),
    samples: integer(values.samples, 128, 'samples'), denoise: !values['no-denoise'],
    device: values.gpu ? 'GPU' : 'CPU', beamPower: number(values['beam-power'], 1000, 'beam-power'),
    beamGlow: number(values['beam-glow'], 1, 'beam-glow'), lensGlow: number(values['lens-glow'], 20, 'lens-glow'), ...(values.bloom !== undefined && { bloom: Math.min(1, number(values.bloom, 0, 'bloom')) }),
    ...(passes && { passes }),
    ...(values.blender && { blender: values.blender }), ...(values.scene && { sceneFile: values.scene }),
    ...(viewTransform && { viewTransform }),
    engine: engine === 'eevee' ? 'eevee' : 'cycles',
    ...(values.report && { reportFile: values.report }),
  });
  return 0;
}

main(process.argv.slice(2)).then(code => { process.exitCode = code; }, (error: Error) => {
  console.error(error.message);
  process.exitCode = 1;
});
