import { exposureRange, type RenderReportFrame, reportSummary } from '../dist/render-data.js';

const picture = (frame: number, exposure?: number): RenderReportFrame =>
  ({ frame, evaluated: 10, sent: 0, asked: 0, askedBytes: 0, heap: 0, memory: 0, took: 20, ...(exposure !== undefined && { exposure }) });

test('a report says how the exposure went over its pictures, and where it changed most', () => {
  // A walk from a lamp into the dark and back: it opens a stop, most of it between the third picture and the fourth.
  const frames = [picture(0, 1), picture(1, 1.05), picture(2, 1.1), picture(3, 1.9), picture(4, 2), picture(5, 1.8)];
  const went = exposureRange(frames)!;
  expect([went.least, went.most]).toEqual([1, 2]);
  expect(went.stops).toBeCloseTo(1, 9);
  expect(went.step).toBeCloseTo(Math.log2(1.9 / 1.1), 9);
  expect(went.at).toBe(3);
  expect(reportSummary({ frames, firstFrame: 30, peakMemory: 0 })).toContain('exposure 1.00 to 2.00 (1.00 stops apart); the most it changed between two pictures 0.788 stops, at frame 4');

  // Pictures that do not say it (no film look) are passed over, and with fewer than two that do there is nothing to say.
  expect(exposureRange([picture(0, 1), picture(1), picture(2, 2)])).toEqual({ least: 1, most: 2, stops: 1, step: 1, at: 2 });
  expect(exposureRange([picture(0), picture(1, 1.2)])).toBeUndefined();
  expect(reportSummary({ frames: [picture(0), picture(1)], firstFrame: 30, peakMemory: 0 })).not.toContain('exposure');
});
