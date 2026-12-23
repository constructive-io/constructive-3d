import { compileScene, type ContextValue, evaluateFrame, type Result } from '@constructive-3d/core';
import { type Mesh, PerspectiveCamera, type ShaderMaterial, Vector4, type WebGLRenderer } from 'three';

import { bandPieceRows, LAYER_BAND, LAYER_BAND_FIRST, LAYER_BAND_TIME, LAYER_BAND_TRIED, LAYER_REST, LAYER_REST_FROM, LAYER_REST_MOST, layerBands, layerClock, layerRestFor, layerSet, nextBandRows } from '../dist/geometry.js';
import { Constructive3DThreeScene } from '../dist/index.js';

function value<T>(result: Result<T>): T {
  if ('diagnostics' in result) throw new Error(JSON.stringify(result.diagnostics));
  return result.value;
}

/** A scene whose one object is a fog from 100 to 400 metres. */
function fogged() {
  const adapter = new Constructive3DThreeScene(), path = '/obj/geo1';
  const regular = value(evaluateFrame(value(compileScene({ path: 'memory', text: 'add cube' })), 0));
  const image = { width: 2, height: 2, pixels: Array.from({ length: 4 }, () => [250, 250, 250, 128]).flat(), repeat: true };
  const fog = { primitive: 'mesh', positions: [-500, 100, -500, 500, 100, -500, 500, 100, 500, -500, 100, 500], indices: [0, 1, 2, 0, 2, 3],
    colors: Array.from({ length: 12 }, () => 1), uvs: [0, 0, 1, 0, 1, 1, 0, 1], image, sky: true, depth: 300, heap: 0.1, density: 1.5 };
  adapter.applyFrameSnapshot({ ...regular, objects: regular.objects.map(object => object.path === path ? { ...object, proceduralGeometry: fog as unknown as ContextValue } : object) });
  adapter.scene.updateMatrixWorld(true);
  return { adapter, layer: adapter.getObject(path)!.children[0] as Mesh };
}

/** An eye at a height. */
function eyeAt(height: number): PerspectiveCamera {
  const eye = new PerspectiveCamera(45, 16 / 9, 1, 50000);
  eye.position.set(0, height, 0);
  eye.updateMatrixWorld();
  return eye;
}

// A clock that goes on by a thousandth of a second each time it is read, and by `waitTakes` each time the card is waited for.
// (`waitTakes` may go by what was sent last: which part of a band, and how many rows.)
let clock = 0, waitTakes: number | ((part: number, rows: number) => number) = 0, watched: Mesh | undefined;
beforeEach(() => {
  clock = 0;
  waitTakes = 0;
  watched = undefined;
  layerClock.now = () => clock++;
});
/** Which part of a band the layer being drawn is set to draw: 1 its sixteenth, 2 the rest, 0 all of it. */
const partNow = (): number => watched ? ((watched.material as ShaderMaterial).uniforms.bandPart.value as number) : -1;

/** A renderer drawing a picture so wide and so high, that notes what it is asked. */
function drawing(width: number, height: number, cutting = false) {
  const boxes: number[][] = [], said: string[] = [], parts: number[] = [];
  const made = {
    boxes, said, parts,
    getRenderTarget: () => null, getScissorTest: () => cutting, getPixelRatio: () => 1,
    getCurrentViewport: (view: Vector4) => view.set(0, 0, width, height), getScissor: (box: Vector4) => box.set(0, 0, width, height),
    getContext: () => ({ flush: () => { said.push('wait'); clock += typeof waitTakes === 'number' ? waitTakes : waitTakes(parts.at(-1) ?? 0, boxes.at(-1)?.[3] ?? 0); } }),
    state: { scissor: (box: Vector4) => { boxes.push(box.toArray()); parts.push(partNow()); said.push('box'); }, setScissorTest: (on: boolean) => { said.push(on ? 'cut' : 'whole'); } },
    renderBufferDirect: jest.fn(() => { said.push('draw'); }),
  };
  return made as typeof made & WebGLRenderer;
}

const draw = (layer: Mesh, gl: WebGLRenderer, scene: unknown, eye: PerspectiveCamera): void => {
  watched = layer;
  layer.onBeforeRender(gl, scene as never, eye, layer.geometry, layer.material as ShaderMaterial, null as never);
  // (The renderer draws the mesh here, in the first box.)
  layer.onAfterRender(gl, scene as never, eye, layer.geometry, layer.material as ShaderMaterial, null as never);
};

test('a picture is so many bands, by how many pixels it is', () => {
  expect(LAYER_BAND).toBe(102400);
  expect(layerBands(1280, 720)).toBe(9);
  expect(layerBands(1920, 1080)).toBe(21);
  expect(layerBands(640, 360)).toBe(3);
  expect(layerBands(320, 180)).toBe(1);
  // (Never more bands than it has rows.)
  expect(layerBands(1000000, 3)).toBe(3);
});

test('the next band is as many rows as would take a tenth of a second, and a band that was work is rested after', () => {
  expect([LAYER_BAND_FIRST, LAYER_BAND_TIME]).toEqual([6400, 100]);
  // A piece that was quick is followed by one twice as many rows, and never more than the most.
  expect(nextBandRows(5, 0, 80)).toBe(10);
  expect(nextBandRows(5, 50, 80)).toBe(10);
  expect(nextBandRows(40, 10, 80)).toBe(80);
  expect(nextBandRows(80, 10, 80)).toBe(80);
  // One that took the time aimed at by as many again; one that took four times it by a quarter as many; never none.
  expect(nextBandRows(40, 100, 80)).toBe(40);
  expect(nextBandRows(40, 400, 80)).toBe(10);
  expect(nextBandRows(1, 5000, 80)).toBe(1);
  // The card is left alone after a band for half as long as the band took: not after a quick one, and never long.
  expect([LAYER_REST, LAYER_REST_FROM, LAYER_REST_MOST]).toEqual([0.5, 20, 250]);
  expect(layerRestFor(10)).toBe(0);
  expect(layerRestFor(20)).toBe(10);
  expect(layerRestFor(100)).toBe(50);
  expect(layerRestFor(2000)).toBe(250);
});

test('from inside, a layer with depth is drawn a band at a time: a sixteenth of each first, then the rest, each waited for', () => {
  const { adapter, layer } = fogged(), gl = drawing(1280, 720);
  draw(layer, gl, adapter.scene, eyeAt(250));
  // Nine bands of 80 rows (102400 pixels). Of each, one block of pixels in sixteen is drawn first, and on a card
  // that is quick the rest of it in one piece. The first drawing is the renderer's own.
  expect(LAYER_BAND_TRIED).toBe(16);
  expect(gl.renderBufferDirect).toHaveBeenCalledTimes(17);
  const bands = gl.boxes.slice(0, -1);
  expect(bands).toEqual(Array.from({ length: 18 }, (_, at) => [0, Math.floor(at / 2) * 80, 1280, 80]));
  expect(gl.parts.slice(0, -1)).toEqual(Array.from({ length: 18 }, (_, at) => at % 2 ? 2 : 1));
  // The last box is the renderer's own again, and the layer is set to draw all of itself.
  expect(gl.boxes.at(-1)).toEqual([0, 0, 1280, 720]);
  expect(gl.parts.at(-1)).toBe(0);
  expect((layer.material as ShaderMaterial).uniforms.bandPart.value).toBe(0);
  // What was sent before is waited for, then each part of each band before the next is sent, and the last before going on.
  expect(gl.said.join(' ')).toBe('wait cut box wait' + ' box draw wait'.repeat(17) + ' whole box');
  // The shader draws the part it is told to: blocks of two pixels by two, one in sixteen.
  const fragment = (layer.material as ShaderMaterial).fragmentShader;
  expect(fragment).toContain('if (bandPart > 0.5 && (mod(floor(gl_FragCoord.x * 0.5) + 5.0 * floor(gl_FragCoord.y * 0.5), 16.0) < 1.0) != (bandPart < 1.5)) {');
  expect(fragment.indexOf('if (bandPart > 0.5')).toBeLessThan(fragment.indexOf('vec4 cloud = cloudSheet(vUv);'));
});

test('a band whose sixteenth is slow is drawn in pieces of as many rows as take a tenth of a second', () => {
  // The rest of a band is fifteen times its sixteenth. Whole, where that is no more than a tenth of a second.
  expect(bandPieceRows(80, 0)).toBe(80);
  expect(bandPieceRows(80, 6)).toBe(80);
  expect(bandPieceRows(80, 7)).toBe(76);
  expect(bandPieceRows(80, 20)).toBe(26);
  expect(bandPieceRows(80, 100)).toBe(5);
  expect(bandPieceRows(80, 2000)).toBe(1);
  // A picture whose rows toward the top are the work: the upper half takes a thousandth of a second for every
  // sixteen pixels drawn, the lower half nothing. (As a fog looked along is, toward the horizon.)
  const { adapter, layer } = fogged(), gl = drawing(1280, 720);
  waitTakes = (part, rows) => (gl.boxes.at(-1)?.[1] ?? 0) >= 320 ? rows * 1280 / (part === 1 ? 16 : 1) / 16 * (part === 1 ? 1 : 15 / 16) : 0;
  draw(layer, gl, adapter.scene, eyeAt(250));
  const bands = gl.boxes.slice(0, -1), parts = gl.parts.slice(0, -1);
  // Every row is drawn once as its sixteenth and once as the rest.
  for (const which of [1, 2]) {
    let row = 0;
    for (const [at, box] of bands.entries()) {
      if (parts[at] !== which) continue;
      expect(box[1]).toBe(row);
      row += box[3];
    }
    expect(row).toBe(720);
  }
  // Below, a band is two drawings. Above, its sixteenth takes four tenths of a second, and the rest of it is
  // drawn a row or two at a time: no piece of it is the six seconds the whole band would have been.
  const low = bands.filter((box, at) => parts[at] === 2 && box[1] < 320), high = bands.filter((box, at) => parts[at] === 2 && box[1] >= 320);
  expect(low.map(box => box[3])).toEqual([80, 80, 80, 80]);
  expect(Math.max(...high.map(box => box[3]))).toBeLessThanOrEqual(2);
  expect(high.length).toBeGreaterThanOrEqual(200);
});

test('where a band is slow it is drawn in fewer rows at a time, and the card is rested between them', () => {
  // (A picture twenty rows high, which is one band. Each drawing takes the card three tenths of a second, however few rows it is.)
  const { adapter, layer } = fogged(), gl = drawing(1280, 20);
  waitTakes = 300;
  draw(layer, gl, adapter.scene, eyeAt(250));
  // Its sixteenth first, and then the rest a row at a time.
  const bands = gl.boxes.slice(0, -1);
  expect(bands.map(box => box[3])).toEqual([20, ...Array.from({ length: 20 }, () => 1)]);
  expect(bands.map(box => box[1])).toEqual([0, ...Array.from({ length: 20 }, (_, row) => row)]);
  // The time that went by: one wait for what was before, twenty-one for the drawings, and after each drawing a
  // rest of half the time it took.
  expect(clock).toBeGreaterThan(22 * 300 + 21 * 150);
  expect(clock).toBeLessThan(22 * 300 + 21 * 150 + 600);

  // On a quick card nothing is rested: the same picture takes no time to speak of.
  const quick = drawing(1280, 20);
  clock = 0;
  waitTakes = 0;
  draw(layer, quick, adapter.scene, eyeAt(250));
  expect(quick.boxes.slice(0, -1).map(box => box[3])).toEqual([20, 20]);
  expect(clock).toBeLessThan(40);
});

test('a picture of no more pixels than the first band is drawn in one piece', () => {
  const { adapter, layer } = fogged(), gl = drawing(80, 80);
  draw(layer, gl, adapter.scene, eyeAt(250));
  expect(gl.said).toEqual([]);
  expect(gl.renderBufferDirect).not.toHaveBeenCalled();
});

test('a picture whose rows do not divide evenly is still each row once', () => {
  const { adapter, layer } = fogged(), gl = drawing(1000, 601);
  draw(layer, gl, adapter.scene, eyeAt(250));
  const bands = gl.boxes.slice(0, -1).filter((_, at) => gl.parts[at] === 2);
  // (No fewer bands than a picture so large is cut into at the least.)
  expect(bands.length).toBeGreaterThanOrEqual(layerBands(1000, 601));
  let row = 0;
  for (const [x, y, wide, high] of bands) {
    expect([x, y, wide]).toEqual([0, row, 1000]);
    expect(high).toBeGreaterThan(0);
    row += high;
  }
  expect(row).toBe(601);
});

test('from over a layer it is drawn in bands as from inside it', () => {
  const { adapter, layer } = fogged();
  for (const height of [400, 900, 12000]) {
    const gl = drawing(1280, 720);
    draw(layer, gl, adapter.scene, eyeAt(height));
    expect(gl.renderBufferDirect).toHaveBeenCalledTimes(17);
    expect(gl.boxes).toHaveLength(19);
  }
});

test('from under a layer it is drawn in bands too', () => {
  const { adapter, layer } = fogged();
  for (const height of [2, 50, 100]) {
    const gl = drawing(1280, 720);
    draw(layer, gl, adapter.scene, eyeAt(height));
    expect(gl.renderBufferDirect).toHaveBeenCalledTimes(17);
    expect(gl.boxes).toHaveLength(19);
  }
});

test('where the picture is already cut, it is drawn as it was', () => {
  const { adapter, layer } = fogged();
  for (const [height, cutting] of [[2, true], [250, true], [900, true]] as const) {
    const gl = drawing(1280, 720, cutting);
    draw(layer, gl, adapter.scene, eyeAt(height));
    expect(gl.said).toEqual([]);
    expect(gl.renderBufferDirect).not.toHaveBeenCalled();
  }
});

test('a pass that only sets the layer for its own drawing cuts nothing', () => {
  const { adapter, layer } = fogged(), gl = drawing(1280, 720), uniforms = (layer.material as ShaderMaterial).uniforms;
  uniforms.volume.value.set(0, 0, 0, 0);
  layerSet(layer, gl, adapter.scene, eyeAt(250));
  expect(uniforms.volume.value.x).toBe(300);
  expect(gl.said).toEqual([]);
  // And the next drawing of the mesh itself is in bands again.
  draw(layer, gl, adapter.scene, eyeAt(250));
  expect(gl.renderBufferDirect).toHaveBeenCalledTimes(17);
});

test('waiting reads a pixel of what is being drawn, and leaves it as it was', () => {
  const { adapter, layer } = fogged(), gl = drawing(640, 360);
  const calls: string[] = [], target = { name: 'target' }, store = { name: 'store' }, read = { name: 'read' };
  let drawTo: unknown = target, readFrom: unknown = read, cut = false, made = 0;
  const context = {
    READ_FRAMEBUFFER: 1, DRAW_FRAMEBUFFER: 2, DRAW_FRAMEBUFFER_BINDING: 3, READ_FRAMEBUFFER_BINDING: 4, SAMPLES: 5, COLOR_ATTACHMENT0: 6,
    FRAMEBUFFER_ATTACHMENT_OBJECT_NAME: 7, FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE: 8, RENDERBUFFER: 9, RENDERBUFFER_BINDING: 10, RENDERBUFFER_INTERNAL_FORMAT: 11,
    SCISSOR_TEST: 12, COLOR_BUFFER_BIT: 13, NEAREST: 14, IMPLEMENTATION_COLOR_READ_TYPE: 15, IMPLEMENTATION_COLOR_READ_FORMAT: 16, RGBA: 17, UNSIGNED_BYTE: 18, FLOAT: 19,
    UNSIGNED_INT_2_10_10_10_REV: 20, HALF_FLOAT: 21, RGBA16F: 22,
    getParameter: (name: number) => name === 3 ? drawTo : name === 4 ? readFrom : name === 5 ? 4 : name === 10 ? null : name === 15 ? 21 : name === 16 ? 17 : undefined,
    getFramebufferAttachmentParameter: (_target: number, _attachment: number, name: number) => name === 7 ? store : 9,
    getRenderbufferParameter: () => 22, bindRenderbuffer: () => undefined, isFramebuffer: () => true,
    createRenderbuffer: () => ({}), createFramebuffer: () => { made++; return { name: 'probe' }; }, renderbufferStorage: (_target: number, format: number, wide: number, high: number) => { calls.push(`store ${format} ${wide}x${high}`); },
    framebufferRenderbuffer: () => undefined,
    bindFramebuffer: (which: number, to: unknown) => { if (which === 1) readFrom = to; else drawTo = to; },
    isEnabled: () => cut, enable: () => { cut = true; calls.push('cut'); }, disable: () => { cut = false; calls.push('whole'); },
    blitFramebuffer: (...box: number[]) => { calls.push(`copy ${box.slice(0, 8).join(',')} from ${(readFrom as { name: string }).name} to ${(drawTo as { name: string }).name}${cut ? ' cut' : ''}`); },
    readPixels: (x: number, y: number, wide: number, high: number, format: number, type: number, into: ArrayBufferView) => {
      calls.push(`read ${x},${y} ${wide}x${high} ${format} ${type} ${into.constructor.name} from ${(readFrom as { name: string }).name}`);
    },
    flush: () => { calls.push('flush'); },
  };
  (gl as unknown as { getContext: () => unknown }).getContext = () => context;
  (gl.state as unknown as { setScissorTest: (on: boolean) => void }).setScissorTest = on => { cut = on; };
  draw(layer, gl, adapter.scene, eyeAt(250));
  // Three bands of 120 rows, each drawn as its sixteenth and then the rest: a wait before the first drawing, between
  // each, and after the last. What
  // is drawn to has four samples a pixel, so each wait copies its first pixel to a picture of one pixel of the
  // same kind, whole, and reads that.
  const wait = (cutting: boolean) => [...(cutting ? ['whole'] : []), 'copy 0,0,1,1,0,0,1,1 from target to probe', ...(cutting ? ['cut'] : []), 'read 0,0 1x1 17 21 Uint16Array from probe'];
  expect(calls).toEqual(['store 22 1x1', ...wait(false), ...Array.from({ length: 6 }, () => wait(true)).flat()]);
  expect(made).toBe(1);
  // And what was being drawn to and read from is what it was.
  expect(drawTo).toBe(target);
  expect(readFrom).toBe(read);
});

test('an eye in cloud walks it in steps that suit the cloud, until it comes out', () => {
  const { layer } = fogged(), fragment = (layer.material as ShaderMaterial).fragmentShader;
  for (const part of ['bool amid = false;', 'if (i == 0) amid = within && here > 0.002;', 'else if (here <= 0.002) amid = false;',
    'if (!close && !amid && here > 0.002 && i < fineUntil && wisps <= 0.0) {', 'stepped = close ? dt * 0.25 : amid ? max(dt * 0.25, min(dt, 0.12 / sigma)) : dt;']) expect(fragment).toContain(part);
});
