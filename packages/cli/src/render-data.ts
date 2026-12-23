import type { Vec3 } from '@constructive-3d/core';
import type { PresentationOptions } from '@constructive-3d/threejs';

import type { PhotoSearch } from './photo-fit.js';
import type { BeamPlan } from './photo-terrain.js';

/**
 * What one picture cost, for `render --report`. Here: the milliseconds its frame took to evaluate, the bytes of it
 * sent to the page, the geometries the page then asked for (those made when they are wanted) and their bytes, this
 * process's heap and memory when the frame was sent, and the milliseconds from then until the picture came back.
 * From the page, where it says: draw calls and triangles of the picture, the geometries and textures the renderer
 * holds, the bytes and the count of the geometry made when wanted that it holds, how many it has made and let go
 * since it began, its own heap, and where the triangles are (`shown`).
 */
export interface RenderReportFrame {
  frame: number;
  evaluated: number;
  sent: number;
  asked: number;
  askedBytes: number;
  heap: number;
  memory: number;
  took: number;
  calls?: number;
  triangles?: number;
  geometries?: number;
  textures?: number;
  lazyBytes?: number;
  lazyHeld?: number;
  lazyMade?: number;
  lazyReleased?: number;
  /** How many times the street was drawn again for window glass to mirror: each is the scene six times over. */
  mirrors?: number;
  pageHeap?: number;
  /**
   * The exposure the film look gave the picture, as a factor on its light (twice it is a stop more open): what its
   * meter read of this picture, or the exposure the scene fixes. Only under `view look film`.
   */
  exposure?: number;
  /** How far the eye of the picture is used to lamp light, 0 (as in the dark) to 1 (wholly). */
  eye?: number;
  /**
   * What the page holds on the graphics card, counted as it is made and deleted: buffers, textures, framebuffers,
   * renderbuffers and programs, and the bytes of the buffers (as given) and of the textures and renderbuffers (from
   * their size and format, without their smaller copies).
   */
  gpuBuffers?: number;
  gpuTextures?: number;
  gpuFramebuffers?: number;
  gpuRenderbuffers?: number;
  gpuPrograms?: number;
  gpuBufferBytes?: number;
  gpuTextureBytes?: number;
  gpuRenderbufferBytes?: number;
  /** The textures held, alike ones together, the heaviest sixteen sorts first: each sort's size, shape and format, how many, and their bytes. */
  gpuTextureSorts?: { sort: string; count: number; bytes: number }[];
  /** The meshes each object shows in one pass (a draw call each, where it is in view), for the dozen with most. */
  meshes?: Record<string, number>;
  /** What changed its level since the picture before: squares of ground, by `<object> <from>><to>` (-1 is nothing drawn). */
  changed?: Record<string, number>;
  /** The two dozen nearest of those changes, each by itself: the object, the middle of its square on the ground (x, z), the level before and now, how far from the eye, and how many pixels across it is. */
  changes?: { object: string; at: number[]; from: number; to: number; distance: number; pixels: number }[];
  /** The triangles each object shows in one pass of the picture, for the dozen that show most. */
  shown?: Record<string, number>;
}

/** A render's report: each picture, the milliseconds until the first was back, and the most memory this process held. */
export interface RenderReport {
  frames: RenderReportFrame[];
  firstFrame: number;
  peakMemory: number;
}

/**
 * How the exposure went over a report's pictures, where they say it: the least and the most, how many stops apart
 * those are, and the largest change from one picture to the next, in stops, with the frame it came at. A film
 * whose exposure jumps has a step here many times the size of the rest.
 */
export function exposureRange(frames: readonly RenderReportFrame[]): { least: number; most: number; stops: number; step: number; at: number } | undefined {
  const told = frames.filter((frame): frame is RenderReportFrame & { exposure: number } => frame.exposure !== undefined && frame.exposure > 0);
  if (told.length < 2) return undefined;
  const least = Math.min(...told.map(frame => frame.exposure)), most = Math.max(...told.map(frame => frame.exposure));
  let step = 0, at = told[1].frame;
  for (let i = 1; i < told.length; i++) {
    const change = Math.abs(Math.log2(told[i].exposure / told[i - 1].exposure));
    if (change > step) { step = change; at = told[i].frame; }
  }
  return { least, most, stops: Math.log2(most / least), step, at };
}

/** A report in a few lines: the first picture, the last, and the most of each thing over them all. */
export function reportSummary(report: RenderReport): string {
  const mb = (bytes: number | undefined) => bytes === undefined ? '?' : (bytes / 1e6).toFixed(0) + ' MB';
  const most = (pick: (frame: RenderReportFrame) => number | undefined) => report.frames.reduce((best, frame) => Math.max(best, pick(frame) ?? 0), 0);
  const line = (frame: RenderReportFrame) => `frame ${frame.frame + 1}: ${frame.calls ?? '?'} draw calls, ${frame.triangles ?? '?'} triangles, ${frame.geometries ?? '?'} geometries; `
    + `made when wanted ${frame.lazyHeld ?? '?'} held (${mb(frame.lazyBytes)}), ${frame.asked} asked for; sent ${mb(frame.sent)}; heap ${mb(frame.heap)}, page heap ${mb(frame.pageHeap)}; ${(frame.evaluated + frame.took) / 1000} s`;
  const first = report.frames[0], last = report.frames[report.frames.length - 1];
  const exposed = exposureRange(report.frames);
  return [
    `first picture after ${(report.firstFrame / 1000).toFixed(1)} s; most memory ${mb(report.peakMemory)}`,
    line(first), ...(last !== first ? [line(last)] : []),
    ...(last.shown ? ['shown in one pass of the last picture: ' + Object.entries(last.shown).map(([name, triangles]) => `${name} ${(triangles / 1e6).toFixed(2)}M`).join(', ')] : []),
    ...(report.frames.length > 1 ? [`over ${report.frames.length} pictures: most ${most(frame => frame.calls)} draw calls, ${most(frame => frame.triangles)} triangles, `
      + `${mb(most(frame => frame.lazyBytes))} made when wanted, heap ${mb(most(frame => frame.heap))}, page heap ${mb(most(frame => frame.pageHeap))}; `
      + `slowest ${(most(frame => frame.evaluated + frame.took) / 1000).toFixed(1)} s`] : []),
    ...(exposed ? [`exposure ${exposed.least.toFixed(2)} to ${exposed.most.toFixed(2)} (${exposed.stops.toFixed(2)} stops apart); the most it changed between two pictures ${exposed.step.toFixed(3)} stops, at frame ${exposed.at + 1}`] : []),
  ].join('\n');
}

export interface RenderData extends PresentationOptions {
  camera: string;
  count: number;
  /** The picture the page begins at, where it is not the first: a render that is taken up again after a graphics card gave up. */
  start?: number;
  /** Each picture's cost is counted and written beside the pictures (`RenderReport`). */
  report?: boolean;
  /** Each level of detail is drawn in a colour of its own, to see where each is in use. */
  showLevels?: boolean;
  /** Only what changed its level since the picture before is drawn in its level's colour. */
  showChanges?: boolean;
  /** The objects those two colour, by path: every other is drawn as it is. */
  showOnly?: string[];
  /** How many bytes of geometry made on demand may be held before what is out of range is let go. */
  geometryBudget?: number;
  background?: Vec3;
  size?: readonly [width: number, height: number];
  /** A cut through the scene's clouds, drawn in place of its picture. */
  cloudCut?: readonly number[];
  photo?: PhotoSearch;
  beam?: BeamPlan & {
    mask?: readonly number[];
    targetLabel?: string;
    landmark?: { position: Vec3; label: string };
    markers?: { point: Vec3; hit: boolean }[];
  };
}
