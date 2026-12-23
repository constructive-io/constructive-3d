import { spawnSync } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const cli = resolve(__dirname, '../dist/cli.js');
const example = resolve(__dirname, '../../../docs/examples/camera-path.c3d');

test.each([
  [['--frames', '1:2'], 'Expected --frames <start-end[:step]>'],
  [['--frames', '2-1'], 'Frame range must be in ascending order'],
  [['--frames', '1-2:0'], 'Frame step must be positive'],
  [['--frames', '1-2', '--frame', '1'], 'Use either --frame or --frames, not both'],
  [['--frames', '1-2', '--t', '0.5'], 'exactly one of --t'],
  [['--frames', '1-2', '--frame-count', '2'], '[invalid-frame]'],
  [['--frames', '1-4:2', '--frame-count', '4'], '[invalid-frame] Frame is outside the scene: 4'],
  [['--frames', '4-5', '--frame-count', '4'], '[invalid-frame]'],
  [['--frames', '0-0', '--ao-radius', '0'], 'Invalid --ao-radius'],
  [['--frames', '0-0', '--ao-strength', '2'], 'Invalid --ao-strength'],
  [['--frames', '0-0', '--ao-samples', '2.5'], 'Invalid --ao-samples'],
  [['--frames', '0-0', '--ao-resolution-scale', '0'], 'Invalid --ao-resolution-scale'],
  [['--frames', '0-0', '--shadow-map-size', '1000'], 'Invalid --shadow-map-size'],
  [['--frames', '0-0', '--wait', '0'], 'Invalid --wait'],
  [['--frames', '0-0', '--wait', 'long'], 'Invalid --wait'],
  [['--frames', '0-0', '--size', '1200'], 'Invalid --size'],
  [['--frames', '0-0', '--size', '8x9000'], 'Invalid --size'],
  [['--frames', '0-0', '--cloud-cut=1800 0 0'], 'Invalid --cloud-cut'],
  [['--frames', '0-0', '--cloud-cut=1800 0 0 0'], 'Invalid --cloud-cut'],
  [['--frames', '0-0', '--cloud-cut=0 0 9 0 2000 1000'], 'Invalid --cloud-cut'],
] as const)('rejects invalid render arguments %j', (args, message) => {
  const result = spawnSync(process.execPath, [cli, 'render', example, '--out', 'unused', ...args], { encoding: 'utf8' });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain(message);
});

test('rejects invalid progress and a camera with no follow constraint before launching Chrome', () => {
  const args = [cli, 'render', example, '--out', 'unused'];
  const invalid = spawnSync(process.execPath, [...args, '--t', '0,1.1'], { encoding: 'utf8' });
  expect(invalid.status).toBe(1);
  expect(invalid.stderr).toContain('Invalid camera path progress');
  const missing = spawnSync(process.execPath, [...args, '--t', '0', '--camera', 'Cam0'], { encoding: 'utf8' });
  expect(missing.status).toBe(1);
  expect(missing.stderr).toContain('[missing-camera-path]');
});

test.each(['shot-0042.png', 'shot-2.png'])('refuses to render over %s before launching Chrome', name => {
  const out = mkdtempSync(join(tmpdir(), 'constructive-3d-render-test-'));
  try {
    const file = join(out, name);
    writeFileSync(file, 'existing file');
    const result = spawnSync(process.execPath, [
      cli, 'render', example, '--frames', '0-1', '--out', out, '--browser', join(out, 'missing-browser'),
    ], { encoding: 'utf8' });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Output directory already contains ' + name);
    expect(result.stderr).toContain('Choose an empty directory or remove the old shots first.');
    expect(result.stdout).toBe('');
    expect(readdirSync(out)).toEqual([name]);
    expect(readFileSync(file, 'utf8')).toBe('existing file');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('Chrome draws with its software as a rule, and with the graphics card where it is asked to', () => {
  const { chromeGraphics } = jest.requireActual('../dist/render.js') as typeof import('../src/render');
  expect(chromeGraphics()).toEqual(['--use-angle=swiftshader', '--enable-unsafe-swiftshader']);
  expect(chromeGraphics(true, 'darwin')).toEqual(['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']);
  // For a report the page can collect before it measures, and measures exactly.
  const { chromeMeasured } = jest.requireActual('../dist/render.js') as typeof import('../src/render');
  expect(chromeMeasured).toEqual(['--js-flags=--expose-gc', '--enable-precise-memory-info']);
  expect(chromeGraphics(true, 'win32')[0]).toBe('--use-angle=d3d11');
  expect(chromeGraphics(true, 'linux')[0]).toBe('--use-angle=gl');
});

const browserTest = process.platform === 'win32' ? test.skip : test;
browserTest('sends the selected camera poses to Chrome and writes PNGs in progress order', () => {
  const dir = mkdtempSync(join(tmpdir(), 'constructive-3d-render-test-'));
  const browser = join(dir, 'browser');
  const out = join(dir, 'shots');
  const sceneDir = join(dir, 'scene');
  const scene = join(sceneDir, 'camera.c3d');
  const png = '89504e470d0a1a0a';
  try {
    mkdirSync(sceneDir);
    copyFileSync(example, scene);
    appendFileSync(scene, '\nao on\nao radius 2\n');
    writeFileSync(join(sceneDir, 'texture.png'), Buffer.from(png, 'hex'));
    writeFileSync(join(sceneDir, 'studio.exr'), 'environment');
    writeFileSync(join(dir, 'outside.png'), Buffer.from(png, 'hex'));
    symlinkSync(join(dir, 'outside.png'), join(sceneDir, 'linked.png'));
    writeFileSync(browser, `#!${process.execPath}
const assert = require('node:assert/strict');
const fs = require('node:fs');
const launch = new URL(process.argv.at(-1));
assert.equal(launch.protocol, 'file:');
assert.ok(process.argv.includes('--use-angle=swiftshader'));
const url = new URL(JSON.parse(fs.readFileSync(launch, 'utf8').split('location.replace(')[1].split(')</script>')[0]));
const origin = url.origin;
const route = path => new URL(path, url);
(async () => {
  assert.equal((await fetch(origin + '/render.json')).status, 404);
  assert.equal((await fetch(origin + '/frames/0.json')).status, 404);
  assert.equal((await fetch(origin + '/threejs.js')).status, 404);
  assert.equal((await fetch(origin + '/capture/0', { method: 'POST', headers: { Origin: origin } })).status, 404);
  const texture = await fetch(route('assets/texture.png'));
  assert.equal(texture.headers.get('content-type'), 'image/png');
  assert.equal(Buffer.from(await texture.arrayBuffer()).toString('hex'), '${png}');
  const environment = await fetch(route('assets/studio.exr'));
  assert.equal(environment.headers.get('content-type'), 'application/octet-stream');
  assert.equal(await environment.text(), 'environment');
  assert.equal((await fetch(route('assets/..%2Foutside.png'))).status, 404);
  assert.equal((await fetch(route('assets/linked.png'))).status, 404);
  const data = await (await fetch(route('render.json'))).json();
  assert.equal(data.camera, '/obj/Tour');
  assert.equal(data.count, 2);
  assert.equal(data.frames, undefined);
  assert.deepEqual(data.ambientOcclusion, { radius: 1.25, strength: 0.7, samples: 24, resolutionScale: 0.75 });
  assert.equal(data.shadowMapSize, 1024);
  assert.deepEqual(data.size, [1200, 500]);
  assert.equal((await fetch(route('frames/1.json'))).status, 404);
  const frames = [];
  for (let i = 0; i < data.count; i++) {
    // (An object the same as in the frame before is not sent again, and one that changed comes as a text of its own.)
    const frame = await (await fetch(route('frames/' + i + '.json'))).json();
    for (let k = 0; k < frame.objects.length; k++) {
      if (typeof frame.objects[k].$kept === 'number') frame.objects[k] = frames[i - 1].objects[frame.objects[k].$kept];
      else if (typeof frame.objects[k].$piece === 'number') frame.objects[k] = await (await fetch(route('frames/' + i + '/pieces/' + k + '.json'))).json();
    }
    frames.push(frame);
    if (i === data.count - 1) {
      assert.deepEqual(frames.map(frame => frame.frame), [7, 7]);
      assert.deepEqual(frames[0].ambientOcclusion, { enabled: true, radius: 2, strength: 1 });
      assert.deepEqual(frames.map(frame => frame.cameras[1].camera.position), [[12, 1.7, 0], [0, 1.7, 6]]);
    }
    const response = await fetch(route('capture/' + i), {
      method: 'POST', headers: { Origin: origin },
      body: Buffer.concat([Buffer.from('${png}', 'hex'), Buffer.of(i)]),
    });
    assert.equal(response.status, 204);
  }
})().catch(() => process.exit(1));`, { mode: 0o755 });
    const result = spawnSync(process.execPath, [
      cli, 'render', scene, '--t', '1,0.25', '--frame', '7', '--out', out, '--browser', browser,
      '--ao', '--ao-radius', '1.25', '--ao-strength', '0.7', '--ao-samples', '24',
      '--ao-resolution-scale', '0.75', '--shadow-map-size', '1024', '--size', '1200x500',
    ], { encoding: 'utf8', timeout: 5000 });
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    expect(readFileSync(join(out, 'shot-1.png')).toString('hex')).toBe(png + '00');
    expect(readFileSync(join(out, 'shot-2.png')).toString('hex')).toBe(png + '01');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

browserTest('captures authored camera motion and beam animation at each selected frame', () => {
  const dir = mkdtempSync(join(tmpdir(), 'constructive-3d-render-test-'));
  const browser = join(dir, 'browser');
  const out = join(dir, 'shots');
  const scene = join(dir, 'camera.c3d');
  const png = '89504e470d0a1a0a';
  try {
    mkdirSync(out);
    writeFileSync(join(out, 'shot-draft.png'), 'unrelated');
    writeFileSync(scene, readFileSync(example, 'utf8') + '\nadd beam\nname Welcome\nexpr /obj/Welcome/intensity "$F / 120"\n');
    writeFileSync(browser, `#!${process.execPath}
const fs = require('node:fs');
const launch = fs.readFileSync(new URL(process.argv.at(-1)), 'utf8');
const url = new URL(JSON.parse(launch.split('location.replace(')[1].split(')</script>')[0]));
(async () => {
  const data = await (await fetch(new URL('render.json', url))).json();
  const frames = [];
  for (let i = 0; i < data.count; i++) {
    const frame = await (await fetch(new URL('frames/' + i + '.json', url))).json();
    for (let k = 0; k < frame.objects.length; k++) {
      if (typeof frame.objects[k].$kept === 'number') frame.objects[k] = frames[i - 1].objects[frame.objects[k].$kept];
      else if (typeof frame.objects[k].$piece === 'number') frame.objects[k] = await (await fetch(new URL('frames/' + i + '/pieces/' + k + '.json', url))).json();
    }
    frames.push(frame);
    if (i === data.count - 1) fs.writeFileSync(${JSON.stringify(join(dir, 'render.json'))}, JSON.stringify({ ...data, frames }));
    const response = await fetch(new URL('capture/' + i, url), {
      method: 'POST', headers: { Origin: url.origin },
      body: Buffer.concat([Buffer.from('${png}', 'hex'), Buffer.of(i)]),
    });
    if (!response.ok) process.exit(1);
  }
})().catch(() => process.exit(1));`, { mode: 0o755 });
    const result = spawnSync(process.execPath, [
      cli, 'render', scene, '--frames', '0-240:120', '--out', out, '--browser', browser,
    ], { encoding: 'utf8', timeout: 5000 });
    expect(result.stderr).toBe('');
    expect(result.status).toBe(0);
    const { camera, frames } = JSON.parse(readFileSync(join(dir, 'render.json'), 'utf8'));
    expect(camera).toBe('/obj/Tour');
    expect(frames.map(frame => frame.frame)).toEqual([0, 120, 240]);
    expect(frames.map(frame => frame.cameras[1].camera.position)).toEqual([[0, 1.7, 12], [0, 1.7, 0], [12, 1.7, 0]]);
    expect(frames.map(frame => frame.objects.find(object => object.path === '/obj/Welcome').beam.intensity)).toEqual([0, 1, 2]);
    expect(readFileSync(join(out, 'shot-0001.png')).toString('hex')).toBe(png + '00');
    expect(readFileSync(join(out, 'shot-0002.png')).toString('hex')).toBe(png + '01');
    expect(readFileSync(join(out, 'shot-0003.png')).toString('hex')).toBe(png + '02');
    expect(readdirSync(out).sort()).toEqual([
      'shot-0001.png', 'shot-0002.png', 'shot-0003.png', 'shot-draft.png',
    ]);
    expect(readFileSync(join(out, 'shot-draft.png'), 'utf8')).toBe('unrelated');

    writeFileSync(scene, readFileSync(scene, 'utf8').replace('$F / 120', '1 / (1 - $F)'));
    const failedOut = join(dir, 'failed-shots');
    mkdirSync(failedOut);
    const failed = spawnSync(process.execPath, [
      cli, 'render', scene, '--frames', '0-1', '--out', failedOut, '--browser', browser,
    ], { encoding: 'utf8', timeout: 5000 });
    expect(failed.status).toBe(1);
    expect(failed.stderr).toContain('[non-finite]');
    expect(failed.stdout).toBe('');
    expect(readdirSync(failedOut)).toEqual([]);
    expect(readFileSync(join(out, 'shot-0003.png')).toString('hex')).toBe(png + '02');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});


browserTest('a picture the graphics card gave up on is drawn again by a browser started afresh, from that picture', () => {
  const dir = mkdtempSync(join(tmpdir(), 'constructive-3d-render-test-'));
  const browser = join(dir, 'browser');
  const scene = join(dir, 'camera.c3d');
  const png = '89504e470d0a1a0a';
  // A stand-in for the browser whose card gives up at picture `at` on each of its first `times` runs.
  const standIn = (at: number, times: number): void => writeFileSync(browser, `#!${process.execPath}
const fs = require('node:fs');
const launch = fs.readFileSync(new URL(process.argv.at(-1)), 'utf8');
const url = new URL(JSON.parse(launch.split('location.replace(')[1].split(')</script>')[0]));
const runs = ${JSON.stringify(join(dir, 'runs'))};
const run = fs.existsSync(runs) ? fs.readFileSync(runs, 'utf8').split(',').length : 0;
(async () => {
  const data = await (await fetch(new URL('render.json', url))).json();
  fs.appendFileSync(runs, (run ? ',' : '') + (data.start ?? 0));
  for (let i = data.start ?? 0; i < data.count; i++) {
    const frame = await (await fetch(new URL('frames/' + i + '.json', url))).json();
    // A page that has just started holds nothing: the first frame it is sent keeps nothing from one before.
    if (i === (data.start ?? 0) && frame.objects.some(object => typeof object.$kept === 'number')) process.exit(3);
    if (run < ${times} && i === ${at}) {
      await fetch(new URL('error', url), { method: 'POST', headers: { Origin: url.origin },
        body: 'Error: the graphics card stopped drawing at picture ' + (i + 1) + ' (the WebGL context was lost)' });
      // (And waits to be stopped, as a page does.)
      setInterval(() => {}, 1000);
      return;
    }
    const response = await fetch(new URL('capture/' + i, url), {
      method: 'POST', headers: { Origin: url.origin },
      body: Buffer.concat([Buffer.from('${png}', 'hex'), Buffer.of(i)]),
    });
    if (!response.ok) process.exit(1);
  }
})().catch(() => process.exit(1));`, { mode: 0o755 });
  const render = (out: string) => spawnSync(process.execPath, [
    cli, 'render', scene, '--frames', '0-240:120', '--out', out, '--browser', browser, '--gpu',
  ], { encoding: 'utf8', timeout: 30000 });
  try {
    writeFileSync(scene, readFileSync(example, 'utf8') + '\nadd beam\nname Welcome\nexpr /obj/Welcome/intensity "$F / 120"\n');
    // It gives up once at the second picture: that picture and the third are drawn by a second browser.
    standIn(1, 1);
    const out = join(dir, 'shots');
    const result = render(out);
    expect(result.stderr).toBe('the graphics card stopped drawing at picture 2 of 3: drawing it again (1 of 4)\n');
    expect(result.status).toBe(0);
    expect(readFileSync(join(dir, 'runs'), 'utf8')).toBe('0,1');
    expect(readdirSync(out).sort()).toEqual(['shot-0001.png', 'shot-0002.png', 'shot-0003.png']);
    expect(readFileSync(join(out, 'shot-0001.png')).toString('hex')).toBe(png + '00');
    expect(readFileSync(join(out, 'shot-0002.png')).toString('hex')).toBe(png + '01');
    expect(readFileSync(join(out, 'shot-0003.png')).toString('hex')).toBe(png + '02');

    // It gives up on the first picture every time: four more tries, and then the render says so and keeps nothing.
    rmSync(join(dir, 'runs'));
    standIn(0, 99);
    const failedOut = join(dir, 'failed-shots');
    const failed = render(failedOut);
    expect(failed.status).toBe(1);
    expect(readFileSync(join(dir, 'runs'), 'utf8')).toBe('0,0,0,0,0');
    expect(failed.stderr).toContain('drawing it again (4 of 4)');
    expect(failed.stderr).not.toContain('(5 of 4)');
    expect(failed.stderr).toContain('Chrome render failed: Error: the graphics card stopped drawing at picture 1');
    expect(existsSync(failedOut) ? readdirSync(failedOut) : []).toEqual([]);

    // And drawn by Chrome's own software a lost card is not tried again: there is none to have other work.
    rmSync(join(dir, 'runs'));
    const soft = spawnSync(process.execPath, [cli, 'render', scene, '--frames', '0-240:120', '--out', join(dir, 'soft-shots'), '--browser', browser], { encoding: 'utf8', timeout: 30000 });
    expect(soft.status).toBe(1);
    expect(readFileSync(join(dir, 'runs'), 'utf8')).toBe('0');
    expect(soft.stderr).not.toContain('drawing it again');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('two geometries made when wanted that carry the same image are one image on the page', () => {
  const { packImages, unpackImages } = require('../dist/pack-images.js') as typeof import('../src/pack-images');
  // Each is made, sent and not kept, so each brings its own copy of the picture it was made with.
  const bark = () => ({ width: 16, height: 32, pixels: Array.from({ length: 16 * 32 * 4 }, (_, k) => k % 251), repeat: true });
  const tree = (lean: number) => ({ primitive: 'mesh', positions: [0, 0, 0, lean, 4, 0, 1, 0, 0], indices: [0, 1, 2], image: bark() });
  const [one, two] = [tree(0.1), tree(0.4)].map(made => unpackImages(JSON.parse(JSON.stringify(packImages(made)))) as ReturnType<typeof tree>);
  expect(two.image).toBe(one.image);
  expect(Array.from(one.image.pixels)).toEqual(bark().pixels);
  expect(two.positions).not.toEqual(one.positions);
});

test('a frame is sent with its images as bytes, and the page gets them back, the same image for the same bytes', () => {
   
  const { packImages, unpackImages } = require('../dist/pack-images.js') as typeof import('../src/pack-images');
  const pixels = Array.from({ length: 16 * 16 * 4 }, (_, i) => (i * 7) % 256), image = { width: 16, height: 16, pixels, repeat: true };
  const positions = [0, 0, 0, 1, 0, 0, 1, 1, 0];
  const frame = { frame: 0, objects: [{ path: '/obj/a', geometry: { primitive: 'mesh', positions, image, normalImage: image } }, { path: '/obj/b', geometry: { primitive: 'mesh', positions } }] };
  const packed = packImages(frame);
  // What holds no image is handed on as it was, and the frame given is not changed.
  expect(packed.objects[1]).toBe(frame.objects[1]);
  expect(packed.objects[0].geometry.positions).toBe(positions);
  expect(frame.objects[0].geometry.image.pixels).toBe(pixels);
  const text = JSON.stringify(packed);
  expect(text.length).toBeLessThan(JSON.stringify(frame).length / 2);
  const back = unpackImages(JSON.parse(text)) as typeof frame, again = unpackImages(JSON.parse(text)) as typeof frame;
  expect(Array.from(back.objects[0].geometry.image.pixels)).toEqual(pixels);
  expect(back.objects[0].geometry.image).toMatchObject({ width: 16, height: 16, repeat: true });
  expect(back.objects[0].geometry.normalImage).toBe(back.objects[0].geometry.image);
  expect(again.objects[0].geometry.image).toBe(back.objects[0].geometry.image);
  // A list of numbers that only looks like an image's pixels is one only with a width and a height that fit it.
  const not = { width: 3, height: 3, pixels };
  expect(packImages(not)).toBe(not);
});

test('a long list of numbers is sent as bytes and comes back a list, and one that would lose by it is sent as it is', () => {
   
  const { packImages, unpackImages } = require('../dist/pack-images.js') as typeof import('../src/pack-images');
  const positions = Array.from({ length: 6000 }, (_, i) => Math.fround(Math.sin(i) * 250)), indices = Array.from({ length: 6000 }, (_, i) => i * 3);
  const far = Array.from({ length: 6000 }, (_, i) => i * 1e7 + 0.5), short = [0.1, 0.2, 0.3];
  const frame = { objects: [{ geometry: { positions, indices, far, short, parts: [positions, [positions]] } }] };
  const packed = packImages(frame), text = JSON.stringify(packed);
  expect(text.length).toBeLessThan(JSON.stringify(frame).length / 2);
  // The frame given is not changed, and what is short or too large for it is handed on as it was.
  expect(frame.objects[0].geometry.positions).toBe(positions);
  expect((packed.objects[0].geometry as { far: unknown }).far).toBe(far);
  expect((packed.objects[0].geometry as { short: unknown }).short).toBe(short);
  const back = unpackImages(JSON.parse(text)) as typeof frame;
  expect(Array.isArray(back.objects[0].geometry.positions)).toBe(true);
  expect(back.objects[0].geometry.positions).toEqual(positions);
  expect(back.objects[0].geometry.indices).toEqual(indices);
  expect(back.objects[0].geometry.parts[0]).toEqual(positions);
  expect((back.objects[0].geometry.parts[1] as number[][])[0]).toEqual(positions);
  expect(back.objects[0].geometry.far).toEqual(far);
});

test('a frame too large for one text is sent as a head and a text for each object, and comes back the same frame', async () => {
  const { framePieces, joinPieces } = require('../dist/pack-images.js') as typeof import('../src/pack-images');
  const frame = { frame: 0, objects: [{ name: 'a', geometry: { positions: [1, 2, 3] } }, { name: 'b', geometry: { positions: [4, 5, 6] } }], lights: [] };
  // A small frame is one text, as it always was.
  const small = framePieces(frame);
  expect(small.pieces).toEqual([]);
  expect(JSON.parse(small.head)).toEqual(frame);
  expect(await joinPieces(JSON.parse(small.head) as typeof frame, () => Promise.reject(new Error('no piece is asked for')))).toEqual(frame);
  // Past the limit the head holds a mark for each object, and each object is a text of its own.
  const large = framePieces(frame, 10);
  expect(large.pieces).toHaveLength(2);
  expect(JSON.parse(large.head)).toEqual({ frame: 0, objects: [{ $piece: 0 }, { $piece: 1 }], lights: [] });
  const asked: number[] = [];
  const back = await joinPieces(JSON.parse(large.head) as typeof frame, index => { asked.push(index); return Promise.resolve(JSON.parse(large.pieces[index]!)); });
  expect(back).toEqual(frame);
  expect(asked).toEqual([0, 1]);
  // In a film, an object the page has from the frame before is not sent again: the page keeps the one it has.
  const told: string[] = [];
  const next = framePieces({ ...frame, frame: 1 }, undefined, (index, text) => { told[index] = text; return index === 1; });
  expect(told.map(text => JSON.parse(text))).toEqual(frame.objects);
  expect(next.pieces).toEqual([JSON.stringify(frame.objects[0]), undefined]);
  expect(JSON.parse(next.head)).toEqual({ frame: 1, objects: [{ $piece: 0 }, { $kept: 1 }], lights: [] });
  const again = await joinPieces(JSON.parse(next.head) as typeof frame, index => Promise.resolve(JSON.parse(next.pieces[index]!)), index => back.objects[index]);
  expect(again).toEqual({ ...frame, frame: 1 });
  expect(again.objects[1]).toBe(back.objects[1]);
  expect(again.objects[0]).not.toBe(back.objects[0]);
  await expect(joinPieces(JSON.parse(next.head) as typeof frame, index => Promise.resolve(JSON.parse(next.pieces[index]!)))).rejects.toThrow('keeps an object the page does not have');
  // Nothing kept and a small frame: one text still.
  expect(framePieces(frame, undefined, () => false).pieces).toEqual([]);
});
