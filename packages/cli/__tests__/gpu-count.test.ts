import { countGpu, pixelBytes } from '../dist/gpu-count.js';

test('what a page holds on the graphics card is counted as it is made and let go', () => {
  const made: object[] = [];
  const make = (): object => { const one = {}; made.push(one); return one; };
  const gl = {
    ARRAY_BUFFER: 1, TEXTURE_2D: 2, TEXTURE_CUBE_MAP: 3, TEXTURE_CUBE_MAP_POSITIVE_X: 10, TEXTURE_CUBE_MAP_NEGATIVE_Z: 15, RENDERBUFFER: 4, RGBA8: 20, RGBA16F: 21, DEPTH_COMPONENT24: 22,
    createBuffer: make, deleteBuffer: () => undefined, bindBuffer: () => undefined, bufferData: () => undefined,
    createTexture: make, deleteTexture: () => undefined, bindTexture: () => undefined, texImage2D: () => undefined, texStorage2D: () => undefined,
    createFramebuffer: make, deleteFramebuffer: () => undefined,
    createRenderbuffer: make, deleteRenderbuffer: () => undefined, bindRenderbuffer: () => undefined, renderbufferStorageMultisample: () => undefined,
    createProgram: make, deleteProgram: () => undefined,
  } as unknown as Record<string, (...given: unknown[]) => unknown> & Record<string, number>;
  const count = countGpu(gl);
  expect(pixelBytes(gl, gl.RGBA16F)).toBe(8);
  // A buffer and its bytes: given again, it is the new size and not both.
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(100), 0);
  gl.bufferData(gl.ARRAY_BUFFER, 64, 0);
  expect([count.buffers, count.bufferBytes]).toEqual([1, 64]);
  // A flat texture, and a cube of six faces.
  const flat = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, flat);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 16, 16);
  const cube = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_CUBE_MAP, cube);
  for (let side = 0; side < 6; side++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + side, 0, gl.RGBA16F, 8, 8, 0, 0, 0, null);
  expect([count.textures, count.textureBytes]).toEqual([2, 16 * 16 * 4 + 6 * 8 * 8 * 8]);
  // The textures by sort, the heaviest first: a second flat one like the first is of its sort.
  const like = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, like);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 16, 16);
  expect(count.textureSorts()).toEqual([{ sort: '8×8 cube RGBA16F', count: 1, bytes: 6 * 8 * 8 * 8 }, { sort: '16×16 RGBA8', count: 2, bytes: 2 * 16 * 16 * 4 }]);
  gl.deleteTexture(like);
  expect(count.textureSorts().map(one => one.count)).toEqual([1, 1]);
  // A framebuffer with a renderbuffer of four samples, and a program.
  gl.createFramebuffer();
  const depth = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, 4, gl.DEPTH_COMPONENT24, 10, 10);
  gl.createProgram();
  expect([count.framebuffers, count.renderbuffers, count.renderbufferBytes, count.programs]).toEqual([1, 1, 1200, 1]);
  // Let go, each takes its bytes with it.
  gl.deleteTexture(cube);
  gl.deleteBuffer(buffer);
  gl.deleteRenderbuffer(depth);
  expect([count.textures, count.textureBytes, count.buffers, count.bufferBytes, count.renderbuffers, count.renderbufferBytes]).toEqual([1, 1024, 0, 0, 0, 0]);
});
