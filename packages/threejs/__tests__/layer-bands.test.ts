import { compileScene, type ContextValue, evaluateFrame, type Result } from '@constructive-3d/core';
import { type Mesh, PerspectiveCamera, type ShaderMaterial, Vector4, type WebGLRenderer } from 'three';

import { LAYER_BAND, layerBands, layerSet } from '../dist/geometry.js';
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

/** A renderer drawing a picture so wide and so high, that notes what it is asked. */
function drawing(width: number, height: number, cutting = false) {
  const boxes: number[][] = [], said: string[] = [];
  const made = {
    boxes, said,
    getRenderTarget: () => null, getScissorTest: () => cutting, getPixelRatio: () => 1,
    getCurrentViewport: (view: Vector4) => view.set(0, 0, width, height), getScissor: (box: Vector4) => box.set(0, 0, width, height),
    getContext: () => ({ flush: () => { said.push('wait'); } }),
    state: { scissor: (box: Vector4) => { boxes.push(box.toArray()); said.push('box'); }, setScissorTest: (on: boolean) => { said.push(on ? 'cut' : 'whole'); } },
    renderBufferDirect: jest.fn(() => { said.push('draw'); }),
  };
  return made as typeof made & WebGLRenderer;
}

const draw = (layer: Mesh, gl: WebGLRenderer, scene: unknown, eye: PerspectiveCamera): void => {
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

test('from inside, a layer with depth is drawn a band at a time, each waited for', () => {
  const { adapter, layer } = fogged(), gl = drawing(1280, 720);
  draw(layer, gl, adapter.scene, eyeAt(250));
  // The first band is the renderer's own drawing of the mesh; the other eight are drawn after it.
  expect(gl.renderBufferDirect).toHaveBeenCalledTimes(8);
  // The bands are the whole picture, each row of it once, and the last box is the renderer's own again.
  expect(gl.boxes.slice(0, 9)).toEqual(Array.from({ length: 9 }, (_, band) => [0, band * 80, 1280, 80]));
  expect(gl.boxes[9]).toEqual([0, 0, 1280, 720]);
  expect(gl.boxes).toHaveLength(10);
  // What was sent before is waited for, then each band before the next is sent, and the last before going on.
  expect(gl.said.join(' ')).toBe('wait cut box ' + 'wait box draw '.repeat(8) + 'wait whole box');
});

test('a picture whose rows do not divide evenly is still each row once', () => {
  const { adapter, layer } = fogged(), gl = drawing(1000, 601);
  draw(layer, gl, adapter.scene, eyeAt(250));
  const bands = gl.boxes.slice(0, -1);
  expect(bands).toHaveLength(layerBands(1000, 601));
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
    expect(gl.renderBufferDirect).toHaveBeenCalledTimes(8);
    expect(gl.boxes).toHaveLength(10);
  }
});

test('from under a layer it is drawn in bands too', () => {
  const { adapter, layer } = fogged();
  for (const height of [2, 50, 100]) {
    const gl = drawing(1280, 720);
    draw(layer, gl, adapter.scene, eyeAt(height));
    expect(gl.renderBufferDirect).toHaveBeenCalledTimes(8);
    expect(gl.boxes).toHaveLength(10);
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
  expect(gl.renderBufferDirect).toHaveBeenCalledTimes(8);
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
  // Three bands: a wait before the first, between each, and after the last. What is drawn to has four samples a
  // pixel, so each wait copies its first pixel to a picture of one pixel of the same kind, whole, and reads that.
  const wait = (cutting: boolean) => [...(cutting ? ['whole'] : []), 'copy 0,0,1,1,0,0,1,1 from target to probe', ...(cutting ? ['cut'] : []), 'read 0,0 1x1 17 21 Uint16Array from probe'];
  expect(calls).toEqual(['store 22 1x1', ...wait(false), ...wait(true), ...wait(true), ...wait(true)]);
  expect(made).toBe(1);
  // And what was being drawn to and read from is what it was.
  expect(drawTo).toBe(target);
  expect(readFrom).toBe(read);
});

test('an eye in cloud walks it in steps that suit the cloud, until it comes out', () => {
  const { layer } = fogged(), fragment = (layer.material as ShaderMaterial).fragmentShader;
  for (const part of ['bool amid = false;', 'if (i == 0) amid = within && here > 0.002;', 'else if (here <= 0.002) amid = false;',
    'if (!close && !amid && here > 0.002 && i < fineUntil) {', 'stepped = close ? dt * 0.25 : amid ? max(dt * 0.25, min(dt, 0.12 / sigma)) : dt;']) expect(fragment).toContain(part);
});
