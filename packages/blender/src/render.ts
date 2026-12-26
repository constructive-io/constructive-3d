import { spawn } from 'node:child_process';
import { closeSync, existsSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import type { DisplayTransform, RenderPass } from '@constructive-3d/core';

import { cyclesSource } from './cycles-source.js';
import type { RenderScene } from './export.js';

export type BlenderEngine = 'cycles' | 'eevee';

export interface BlenderDegradation {
  readonly feature: string;
  readonly reason: string;
  readonly severity: 'approximation' | 'degraded' | 'unsupported';
}

export interface BlenderRenderReport {
  readonly engine: BlenderEngine;
  readonly blenderEngine: string;
  readonly blenderVersion: string;
  readonly device: 'CPU' | 'GPU' | 'unknown';
  readonly samples: number;
  readonly width: number;
  readonly height: number;
  readonly degradations: readonly BlenderDegradation[];
}

export interface BlenderRenderOptions {
  /** Blender executable (default `$BLENDER` or `blender` on PATH). */
  readonly blender?: string;
  readonly width?: number;
  readonly height?: number;
  /** Render engine (default Cycles). */
  readonly engine?: BlenderEngine;
  /** Samples per pixel (default 128). */
  readonly samples?: number;
  readonly denoise?: boolean;
  /** `GPU` uses OptiX, CUDA, HIP or oneAPI when Blender finds one (default `CPU`). */
  readonly device?: 'CPU' | 'GPU';
  /** Spot light radiant intensity (W/sr) per unit `beam intensity` (default 1000). */
  readonly beamPower?: number;
  /** Shaft radiance per unit `beam intensity` (default 1). */
  readonly beamGlow?: number;
  /** Emission strength of each beam's lens per unit intensity (default 20, 0 = no lens). */
  readonly lensGlow?: number;
  /** Glare about light brighter than the threshold, 0 (none) to 1: overrides the scene's amount. */
  readonly bloom?: number;
  /** Overrides the scene's display transform. */
  readonly viewTransform?: DisplayTransform;
  /** Overrides the passes the scene names; they are written to an `.exr` output. */
  readonly passes?: readonly RenderPass[];
  /** Keep the exported scene JSON here instead of a temp file. */
  readonly sceneFile?: string;
  /** Save the render profile as JSON. */
  readonly reportFile?: string;
  /** Path to a scene builder to run instead of the bundled `constructive3d_cycles.py`. */
  readonly script?: string;
}


function writeSceneJson(file: string, scene: RenderScene): void {
  const fd = openSync(file, 'w');
  let chunk = '';
  const emit = (part: string): void => {
    chunk += part;
    if (chunk.length < 64 * 1024) return;
    writeFileSync(fd, chunk);
    chunk = '';
  };
  const write = (value: unknown): void => {
    if (Array.isArray(value)) {
      emit('[');
      for (let i = 0; i < value.length; i++) {
        if (i) emit(',');
        write(value[i]);
      }
      emit(']');
    } else if (value !== null && typeof value === 'object') {
      emit('{');
      let first = true;
      for (const [key, part] of Object.entries(value)) {
        if (part === undefined) continue;
        if (!first) emit(',');
        first = false;
        emit(JSON.stringify(key));
        emit(':');
        write(part);
      }
      emit('}');
    } else emit(JSON.stringify(value) ?? 'null');
  };
  try {
    write(scene);
    if (chunk) writeFileSync(fd, chunk);
  } finally {
    closeSync(fd);
  }
}

/**
 * Renders `scene` to `output` with Blender in background mode: a `.exr` name gets the scene-linear light and its
 * passes, any other a finished PNG.
 */
export async function renderWithBlender(scene: RenderScene, output: string, options: BlenderRenderOptions = {}): Promise<BlenderRenderReport> {
  const out = resolve(output);
  const savedReport = options.reportFile && resolve(options.reportFile);
  if (savedReport && (savedReport === out || (options.sceneFile && savedReport === resolve(options.sceneFile)))) {
    throw new Error('Blender reportFile must differ from the render output and sceneFile');
  }
  const temp = mkdtempSync(join(tmpdir(), 'constructive-3d-blender-'));
  try {
    const file = options.sceneFile ?? join(temp, 'scene.json');
    writeSceneJson(file, scene);
    let script = options.script;
    if (!script) writeFileSync(script = join(temp, 'constructive3d_cycles.py'), cyclesSource);
    const reportFile = join(temp, 'report.json');
    const engine = options.engine ?? 'cycles';
    const width = options.width ?? 1280, height = options.height ?? 720, samples = options.samples ?? 128;
    const settings = JSON.stringify({
      engine, reportFile, width, height, samples, denoise: options.denoise ?? true,
      device: options.device ?? 'CPU', beamPower: options.beamPower ?? 1000, beamGlow: options.beamGlow ?? 1, lensGlow: options.lensGlow ?? 20, bloom: options.bloom,
      viewTransform: options.viewTransform, passes: options.passes,
    });
    const blender = options.blender ?? process.env.BLENDER ?? 'blender';
    await new Promise<void>((done, failed) => {
      const child = spawn(blender, ['--background', '--factory-startup', '--python-exit-code', '1', '--python', script, '--', file, out, settings],
        { stdio: ['ignore', 'pipe', 'pipe'] });
      let log = '';
      child.stdout.on('data', chunk => { log += chunk; });
      child.stderr.on('data', chunk => { log += chunk; });
      child.on('error', failed);
      child.on('close', code => {
        if (code !== 0) failed(new Error(`Blender exited with ${code}\n${log.slice(-4000)}`));
        else if (!existsSync(out)) failed(new Error(`Blender wrote no image to ${out}\n${log.slice(-4000)}`));
        else done();
      });
    });
    const report: BlenderRenderReport = existsSync(reportFile)
      ? JSON.parse(readFileSync(reportFile, 'utf8'))
      : { engine, blenderEngine: 'unknown', blenderVersion: 'unknown', device: 'unknown', width, height, samples, degradations: [] };
    if (savedReport) writeFileSync(savedReport, JSON.stringify(report, null, 2) + '\n');
    return report;
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
