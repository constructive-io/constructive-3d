import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import { constants, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { type Diagnostic, type FrameSnapshot, resolveDeferredGeometry, type Result } from '@constructive-3d/core';

import { assetIn, environmentTypes, imageTypes, sendVideo, videoTypes } from './assets.js';
import { framePieces, packImages } from './pack-images.js';
import type { PhotoFit } from './photo-fit.js';
import { type RenderData, type RenderReport, type RenderReportFrame, reportSummary } from './render-data.js';
import { viewerDirectory } from './view.js';

const pngHeader = Buffer.from('89504e470d0a1a0a', 'hex');
const renderAssets = new Map([...imageTypes, ...environmentTypes, ...videoTypes]);

/**
 * What the page that draws a frame needs of it. A frame also carries what every geometry node made, and the page
 * reads none of that: each object has its own geometry already. Left in, every mesh and every image would be sent twice or more.
 */
function lean(frame: FrameSnapshot): FrameSnapshot {
  if (!frame.contexts?.geo) return frame;
  const { geo: _geo, ...contexts } = frame.contexts;
  return { ...frame, contexts };
}

function checkOutput(output: string): void {
  let entries: string[];
  try {
    entries = readdirSync(output);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  const shot = entries.find(name => /^shot-\d+\.png$/.test(name));
  if (shot !== undefined) {
    throw new Error(`Output directory already contains ${shot}: ${output}. Choose an empty directory or remove the old shots first.`);
  }
}

/** How many seconds a render waits for its next picture before it gives up, unless told otherwise (`--wait`). */
export const RENDER_WAIT = 300;

/**
 * How many times a render draws one picture again when the graphics card gave up on it, before it stops: four.
 * A card that has other work at the same time gives up now and then on a picture it draws at once when asked
 * again; one that gives up five times running on the same picture is being asked for more than it will do.
 */
export const RENDER_AGAIN = 4;
/** What the page says when the graphics card gave up on a picture (see the viewer's `capturePngs`). */
export const CARD_STOPPED = 'the graphics card stopped drawing';

/**
 * What Chrome is told to draw with. As a rule it is its software rasteriser: the same picture on every machine,
 * and one that needs no graphics card, as a machine that only checks the work has none. With `gpu` it is the
 * machine's graphics card, by the interface that machine has: a picture of a town that took minutes takes under a
 * second, and may differ from the software's in the last place of a colour.
 */
export function chromeGraphics(gpu = false, platform: string = process.platform): string[] {
  if (!gpu) return ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  return ['--use-angle=' + (platform === 'darwin' ? 'metal' : platform === 'win32' ? 'd3d11' : 'gl'), '--enable-gpu', '--ignore-gpu-blocklist'];
}

/**
 * For a report Chrome is started so that its page can collect what it no longer holds before it says how much it
 * holds, and says that exactly: the heap in the report is what is kept from one picture to the next.
 */
export const chromeMeasured = ['--js-flags=--expose-gc', '--enable-precise-memory-info'];

export async function renderPngs(
  data: RenderData, frameAt: (index: number) => Result<FrameSnapshot>,
  sceneDirectory: string, output: string, browser = 'google-chrome', digits = 1,
  photo?: { path: string; onFit: (fit: PhotoFit) => void }, gpu = false,
  wait = RENDER_WAIT,
): Promise<readonly Diagnostic[] | undefined> {
  const began = Date.now();
  let first: Result<FrameSnapshot> | undefined = frameAt(0);
  const firstTook = Date.now() - began;
  if ('diagnostics' in first) return first.diagnostics;
  checkOutput(output);
  const assets = photo && !existsSync(sceneDirectory) ? undefined : realpathSync(sceneDirectory);
  const bundle = readFileSync(join(viewerDirectory, 'threejs.js'));
  const payload = JSON.stringify(data);
  const photoType = photo && imageTypes.get(extname(photo.path).toLowerCase());
  if (photo && !photoType) throw new Error('Photo must be an image supported by Chrome (for example JPEG or PNG)');
  const photoImage = photo && readFileSync(photo.path);
  const profile = mkdtempSync(join(tmpdir(), 'constructive-3d-render-'));
  const prefix = '/' + randomBytes(32).toString('hex');
  const shotName = (index: number) => 'shot-' + String(index + 1).padStart(digits, '0') + '.png';
  let captured = 0;
  // How many times running the card has given up on the picture now wanted, and the browser started again for it.
  let again = 0, startBrowser: (() => void) | undefined;
  // With `report`: what each picture cost, here and in the page (see `RenderReport`).
  const frames: RenderReportFrame[] = [];
  let now: (Omit<RenderReportFrame, 'took'> & { began: number }) | undefined, peak = 0;
  let held: (string | undefined)[] = [], sentBefore: string[] = [];
  let fitted = false;
  let origin: string;
  let finish: (diagnostics?: readonly Diagnostic[]) => void;
  let fail: (error: Error) => void;
  let timeout: NodeJS.Timeout | undefined;
  const server = createServer(async (request, response) => {
    const send = (status: number, type = 'text/plain', body?: string | Buffer) => {
      response.writeHead(status, {
        'content-type': type, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer',
      }).end(body);
    };
    if (request.headers.host !== origin?.slice('http://'.length)) return send(403);
    if (!request.url?.startsWith(prefix + '/')) return send(404);
    const path = request.url.slice(prefix.length);
    if (request.method === 'GET') {
      if (path === '/render') return send(200, 'text/html', '<!doctype html><title>Constructive3D render</title><script defer src="./threejs.js"></script>');
      if (path === '/threejs.js') return send(200, 'text/javascript', bundle);
      // (A page started again begins at the picture that is wanted next.)
      if (path === '/render.json') return send(200, 'application/json', captured > 0 ? JSON.stringify({ ...data, start: captured }) : payload);
      if (path === '/photo' && photoImage) return send(200, photoType, photoImage);
      if (captured < data.count && path === '/frames/' + captured + '.json') {
        try {
          const start = Date.now();
          const result = first ?? frameAt(captured);
          const evaluated = Date.now() - start;
          first = undefined;
          if ('diagnostics' in result) {
            send(422);
            finish(result.diagnostics);
            return;
          }
          // A large frame goes as a head and a text for each object (see `framePieces`).
          // What the page has from the frame before is not sent again: each object's text is known by its hash.
          const marks: string[] = [];
          const { head, pieces } = framePieces(packImages(lean(result.value)), undefined, (index, text) => {
            marks[index] = createHash('sha1').update(text).digest('base64');
            return marks[index] === sentBefore[index];
          });
          sentBefore = marks;
          held = pieces;
          if (data.report) {
            const memory = process.memoryUsage();
            peak = Math.max(peak, memory.rss);
            now = {
              frame: captured, evaluated: captured === 0 ? firstTook : evaluated, sent: pieces.reduce((sum, piece) => sum + (piece?.length ?? 0), head.length),
              heap: memory.heapUsed, memory: memory.rss, asked: 0, askedBytes: 0, began: Date.now(),
            };
          }
          return send(200, 'application/json', head);
        } catch (error) {
          send(500);
          fail(error instanceof Error ? error : new Error(String(error)));
          return;
        }
      }
      // A geometry that is made when it is wanted (see core's `deferGeometry`): the page asks for it by its key when
      // something that uses it is near enough to be drawn in full. It is made, sent and not kept.
      if (path.startsWith('/geometry/')) {
        try {
          const made = resolveDeferredGeometry(decodeURIComponent(path.slice('/geometry/'.length)));
          // (Its images go as bytes, as a frame's do: the page then knows the same image when it comes again with
          // the next geometry, and a street of trees has the few pictures of bark it was made with and not one a tree.)
          const text = made === undefined ? undefined : JSON.stringify(packImages(made));
          if (now && text !== undefined) { now.asked++; now.askedBytes += text.length; }
          // (The page is at work while it asks: a picture that wants much made is not a page that has stopped.)
          timeout?.refresh();
          return text === undefined ? send(404) : send(200, 'application/json', text);
        } catch (error) {
          send(500);
          fail(error instanceof Error ? error : new Error(String(error)));
          return;
        }
      }
      const piece = /^\/frames\/(\d+)\/pieces\/(\d+)\.json$/.exec(path);
      if (piece && Number(piece[1]) === captured && held[Number(piece[2])] !== undefined) {
        // Each is asked for once, and let go when it has been sent.
        const text = held[Number(piece[2])];
        held[Number(piece[2])] = undefined;
        return send(200, 'application/json', text);
      }
      if (path.startsWith('/assets/')) {
        const image = assets && assetIn(assets, path.slice('/assets/'.length), renderAssets);
        if (!image) return send(404);
        return 'body' in image ? send(200, image.type, image.body) : sendVideo(request, response, image);
      }
    }
    const fit = path === '/photo-fit' && photo && !fitted;
    if (request.method !== 'POST' || request.headers.origin !== origin ||
      (!fit && path !== '/error' && (captured >= data.count || path !== '/capture/' + captured))) return send(404);
    try {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of request) {
        size += chunk.length;
        if (size > (fit ? 1024 : 8 * 1024 * 1024)) throw new Error('Chrome returned an oversized capture');
        chunks.push(chunk);
      }
      const body = Buffer.concat(chunks);
      if (path === '/error') {
        const said = body.toString();
        // A graphics card that gave up on a picture draws it when it is asked again, more often than not: it had
        // other work at the same time. The browser is stopped and another started, which begins at that picture
        // with nothing held from before. The pictures taken so far are kept.
        if (gpu && !photo && said.includes(CARD_STOPPED) && again < RENDER_AGAIN && startBrowser && child) {
          again++;
          console.error(`the graphics card stopped drawing at picture ${captured + 1} of ${data.count}: drawing it again (${again} of ${RENDER_AGAIN})`);
          send(204);
          sentBefore = [];
          held = [];
          now = undefined;
          const stopped = child;
          child = undefined;
          stopped.once('close', () => startBrowser?.());
          stopped.kill();
          timeout?.refresh();
          return;
        }
        throw new Error('Chrome render failed: ' + said);
      }
      if (fit) {
        const { heading, pitch, east, north, score } = JSON.parse(body.toString()) as PhotoFit;
        if (![heading, pitch, east, north, score].every(Number.isFinite) || heading < 0 || heading >= 360 || Math.abs(pitch) >= 90) {
          throw new Error('Chrome returned an invalid photo pose');
        }
        fitted = true;
        photo.onFit({ heading, pitch, east, north, score });
        return send(204);
      }
      if (!body.subarray(0, pngHeader.length).equals(pngHeader)) throw new Error('Chrome did not return a PNG');
      writeFileSync(join(profile, shotName(captured)), body);
      if (now) {
        // What the page says of the picture it drew comes with the picture.
        let page: Record<string, number> = {};
        try {
          const said = JSON.parse(String(request.headers['x-constructive3d-report'] ?? '{}')) as Record<string, unknown>;
          page = Object.fromEntries(Object.entries(said).filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1])));
        } catch { /* a page that says nothing */ }
        const { began: since, ...rest } = now;
        const memory = process.memoryUsage();
        peak = Math.max(peak, memory.rss);
        // (What each object shows comes as `shown <path>`: kept apart, as a table of its own.)
        const shown = Object.fromEntries(Object.entries(page).filter(([name]) => name.startsWith('shown ')).map(([name, triangles]) => [name.slice(6), triangles]));
        for (const name of Object.keys(shown)) delete page['shown ' + name];
        const apart = (prefix: string): Record<string, number> => {
          const found = Object.fromEntries(Object.entries(page).filter(([name]) => name.startsWith(prefix)).map(([name, value]) => [name.slice(prefix.length), value]));
          for (const name of Object.keys(found)) delete page[prefix + name];
          return found;
        };
        const meshes = apart('meshes '), changed = apart('changed ');
        // (The textures the page holds, alike ones together: `textures <sort> x<how many>`, with their bytes.)
        const gpuTextureSorts = Object.entries(apart('textures ')).flatMap(([name, bytes]) => {
          const told = /^(.*) x(\d+)$/.exec(name);
          return told ? [{ sort: told[1], count: Number(told[2]), bytes }] : [];
        }).sort((a, b) => b.bytes - a.bytes);
        // (And the nearest of those changes one by one: `change <object> <x>,<z> <from>><to> <pixels>px`, with how far off.)
        const changes = Object.entries(apart('change ')).flatMap(([name, distance]) => {
          const told = /^(.*) (-?\d+),(-?\d+) (-?\d+)>(-?\d+) (\d+)px$/.exec(name);
          return told ? [{ object: told[1], at: [Number(told[2]), Number(told[3])], from: Number(told[4]), to: Number(told[5]), distance, pixels: Number(told[6]) }] : [];
        }).sort((a, b) => a.distance - b.distance);
        frames.push({ ...rest, took: Date.now() - since, ...page, ...(Object.keys(shown).length && { shown }), ...(Object.keys(meshes).length && { meshes }), ...(Object.keys(changed).length && { changed }), ...(changes.length && { changes }), ...(gpuTextureSorts.length && { gpuTextureSorts }) });
        console.error(`picture ${frames.length} of ${data.count}: ${((rest.evaluated + Date.now() - since) / 1000).toFixed(1)} s, ${rest.asked} geometries asked for`);
        now = undefined;
      }
      captured++;
      again = 0;
      send(204);
      if (captured === data.count) finish();
      else timeout?.refresh();
    } catch (error) {
      send(500);
      fail(error instanceof Error ? error : new Error(String(error)));
    }
  });
  let child: ReturnType<typeof spawn> | undefined;
  let closed: Promise<unknown> | undefined;
  try {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Could not start the render server');
    origin = 'http://127.0.0.1:' + address.port;
    const launch = join(profile, 'launch.html');
    writeFileSync(launch, '<!doctype html><script>location.replace(' + JSON.stringify(origin + prefix + '/render') + ')</script>', { mode: 0o600 });
    const done = new Promise<readonly Diagnostic[] | undefined>((resolve, reject) => { finish = resolve; fail = reject; });
    startBrowser = () => {
      const started = spawn(browser, [
        '--headless', '--no-first-run', ...chromeGraphics(gpu), ...(data.report ? chromeMeasured : []),
        '--user-data-dir=' + profile, pathToFileURL(launch).href,
      ], { stdio: 'ignore' });
      child = started;
      started.once('error', error => fail(new Error('Could not launch Chrome (set --browser): ' + error.message)));
      closed = new Promise(resolve => started.once('close', code => {
        // (A browser that was stopped for another to be started has not failed.)
        if (child === started) fail(new Error('Chrome exited before capturing all PNGs (exit ' + code + ')'));
        resolve(code);
      }));
    };
    startBrowser();
    // Chrome builds the scene before its first picture, and a scene with a lawn's grass in it takes a minute of that.
    // (How long is the caller's to say: on a machine busy with other work a large scene takes longer than that to build.)
    timeout = setTimeout(() => fail(new Error('Timed out waiting for Chrome to capture PNGs (after ' + wait + ' s with none: --wait <seconds> waits longer)')), wait * 1000);
    const diagnostics = await done;
    if (diagnostics) return diagnostics;
    mkdirSync(output, { recursive: true });
    checkOutput(output);
    for (let index = 0; index < captured; index++) {
      const name = shotName(index);
      const path = join(output, name);
      copyFileSync(join(profile, name), path, constants.COPYFILE_EXCL);
      console.log(path);
    }
    if (data.report && frames.length) {
      const report: RenderReport = { frames, firstFrame: frames[0].evaluated + frames[0].took, peakMemory: peak };
      const path = join(output, 'report.json');
      writeFileSync(path, JSON.stringify(report, null, 1) + '\n');
      console.log(path);
      console.error(reportSummary(report));
    }
  } finally {
    clearTimeout(timeout);
    startBrowser = undefined;
    server.close();
    server.closeAllConnections();
    child?.kill();
    await closed;
    await rm(profile, { recursive: true, force: true, maxRetries: 3 });
  }
}
