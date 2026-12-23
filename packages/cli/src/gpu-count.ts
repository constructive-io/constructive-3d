/**
 * What the page holds on the graphics card, counted as it is made and let go: a browser does not say. Each buffer,
 * texture, framebuffer, renderbuffer, program and vertex array made through the context and not yet deleted, and the
 * bytes of the buffers (as given) and of the textures and renderbuffers (worked out from their size and format: an
 * estimate, without their smaller copies).
 */
export interface GpuCount { buffers: number; textures: number; framebuffers: number; renderbuffers: number; programs: number; vertexArrays: number; bufferBytes: number; textureBytes: number; renderbufferBytes: number }

/** Bytes a pixel of a format takes, near enough: by its name in the context. */
export function pixelBytes(gl: Record<string, unknown>, format: number): number {
  const named = (names: string[]): boolean => names.some(name => gl[name] === format);
  if (named(['RGBA32F'])) return 16;
  if (named(['RGBA16F', 'RGB32F', 'DEPTH32F_STENCIL8'])) return 8;
  if (named(['R8', 'RED', 'LUMINANCE', 'ALPHA'])) return 1;
  if (named(['RG8', 'R16F', 'DEPTH_COMPONENT16'])) return 2;
  if (named(['RGB8', 'RGB', 'SRGB8', 'DEPTH_COMPONENT24'])) return 3;
  if (named(['RGB16F'])) return 6;
  return 4;
}

/** The textures held that are alike: of one size, format and shape. `sort` says which, as `4096×4096 DEPTH_COMPONENT32F`, with `cube` for six faces, `×n` for layers and `mips` where it has its smaller copies. */
export interface TextureSort { sort: string; count: number; bytes: number }

/** The formats a texture is named by here, most used first: what is not among them is named by its number. */
const FORMATS = ['RGBA8', 'SRGB8_ALPHA8', 'RGBA16F', 'RGBA32F', 'RGB8', 'SRGB8', 'RGB16F', 'RGB32F', 'R11F_G11F_B10F', 'RG8', 'RG16F', 'RG32F', 'R8', 'R16F', 'R32F',
  'DEPTH_COMPONENT16', 'DEPTH_COMPONENT24', 'DEPTH_COMPONENT32F', 'DEPTH24_STENCIL8', 'DEPTH32F_STENCIL8', 'RGBA', 'RGB', 'RED', 'LUMINANCE', 'ALPHA', 'DEPTH_COMPONENT'];

type Calls = Record<string, (...given: unknown[]) => unknown>;

/** Counts what is made through `gl` from now on. What it returns is kept up to date. */
export function countGpu(gl: object): GpuCount & { textureSorts(): TextureSort[] } {
  const count: GpuCount = { buffers: 0, textures: 0, framebuffers: 0, renderbuffers: 0, programs: 0, vertexArrays: 0, bufferBytes: 0, textureBytes: 0, renderbufferBytes: 0 };
  const calls = gl as Calls, names = gl as Record<string, unknown>;
  const wrap = (name: string, after: (given: unknown[], made: unknown) => void): void => {
    const real = calls[name];
    if (typeof real !== 'function') return;
    calls[name] = (...given: unknown[]): unknown => { const made = real.apply(gl, given); after(given, made); return made; };
  };
  const sizes = new Map<unknown, number>(), bound = new Map<unknown, unknown>(), sorts = new Map<unknown, string>();
  const formatOf = (format: unknown): string => FORMATS.find(name => names[name] === format) ?? `format ${String(format)}`;
  const sorted = (thing: unknown, width: unknown, height: unknown, format: unknown, more = ''): void => { if (thing) sorts.set(thing, `${String(width)}×${String(height)}${more} ${formatOf(format)}`); };
  const kinds: [string, keyof GpuCount, keyof GpuCount | undefined][] = [['Buffer', 'buffers', 'bufferBytes'], ['Texture', 'textures', 'textureBytes'], ['Framebuffer', 'framebuffers', undefined],
    ['Renderbuffer', 'renderbuffers', 'renderbufferBytes'], ['Program', 'programs', undefined], ['VertexArray', 'vertexArrays', undefined]];
  for (const [kind, held, bytes] of kinds) {
    wrap('create' + kind, (_given, made) => { if (made) count[held]++; });
    wrap('delete' + kind, ([gone]) => {
      if (!gone) return;
      count[held]--;
      if (bytes) { count[bytes] -= sizes.get(gone) ?? 0; sizes.delete(gone); }
      sorts.delete(gone);
    });
  }
  const sized = (thing: unknown, bytes: keyof GpuCount, size: number, add = false): void => {
    if (!thing) return;
    const before = sizes.get(thing) ?? 0, now = add ? before + size : Math.max(before, size);
    sizes.set(thing, now);
    count[bytes] += now - before;
  };
  for (const kind of ['Buffer', 'Texture', 'Renderbuffer']) wrap('bind' + kind, ([target, thing]) => { bound.set(kind + target, thing); });
  wrap('bufferData', ([target, data]) => {
    const thing = bound.get('Buffer' + target), size = typeof data === 'number' ? data : (data as { byteLength?: number } | null)?.byteLength ?? 0;
    if (!thing) return;
    count.bufferBytes += size - (sizes.get(thing) ?? 0);
    sizes.set(thing, size);
  });
  // (A cube's six faces are six pictures of one texture: each adds to it. A flat texture given again is the larger of the two.)
  const face = (target: unknown): boolean => typeof target === 'number' && target >= (names.TEXTURE_CUBE_MAP_POSITIVE_X as number) && target <= (names.TEXTURE_CUBE_MAP_NEGATIVE_Z as number);
  const of = (target: unknown): unknown => bound.get('Texture' + (face(target) ? names.TEXTURE_CUBE_MAP : target));
  wrap('texImage2D', given => {
    const [target, level, format] = given as number[];
    if (level !== 0 || given.length < 9) return;
    sized(of(target), 'textureBytes', (given[3] as number) * (given[4] as number) * pixelBytes(names, format), face(target) && target !== names.TEXTURE_CUBE_MAP_POSITIVE_X);
    sorted(of(target), given[3], given[4], format, face(target) ? ' cube' : '');
  });
  wrap('texStorage2D', ([target, levels, format, width, height]) => {
    sized(of(target), 'textureBytes', (width as number) * (height as number) * pixelBytes(names, format as number) * (target === names.TEXTURE_CUBE_MAP ? 6 : 1));
    sorted(of(target), width, height, format, (target === names.TEXTURE_CUBE_MAP ? ' cube' : '') + ((levels as number) > 1 ? ' mips' : ''));
  });
  wrap('texStorage3D', ([target, levels, format, width, height, depth]) => {
    sized(of(target), 'textureBytes', (width as number) * (height as number) * (depth as number) * pixelBytes(names, format as number));
    sorted(of(target), width, height, format, `×${String(depth)}` + ((levels as number) > 1 ? ' mips' : ''));
  });
  wrap('texImage3D', given => {
    if (given[1] !== 0) return;
    sized(of(given[0]), 'textureBytes', (given[3] as number) * (given[4] as number) * (given[5] as number) * pixelBytes(names, given[2] as number));
    sorted(of(given[0]), given[3], given[4], given[2], `×${String(given[5])}`);
  });
  // (Its smaller copies made after: a third as much again, which the bytes here leave out.)
  wrap('generateMipmap', ([target]) => { const thing = bound.get('Texture' + String(target)), sort = thing && sorts.get(thing); if (sort && !sort.includes(' mips')) sorts.set(thing, sort.replace(/ (?=\S+$)/, ' mips ')); });
  wrap('renderbufferStorage', ([target, format, width, height]) => sized(bound.get('Renderbuffer' + target), 'renderbufferBytes', (width as number) * (height as number) * pixelBytes(names, format as number)));
  wrap('renderbufferStorageMultisample', ([target, samples, format, width, height]) => sized(bound.get('Renderbuffer' + target), 'renderbufferBytes', (width as number) * (height as number) * pixelBytes(names, format as number) * Math.max(1, samples as number)));
  // The textures by sort, the heaviest first.
  const textureSorts = (): TextureSort[] => {
    const found = new Map<string, TextureSort>();
    for (const [thing, sort] of sorts) {
      const one = found.get(sort) ?? { sort, count: 0, bytes: 0 };
      one.count++; one.bytes += sizes.get(thing) ?? 0;
      found.set(sort, one);
    }
    return [...found.values()].sort((a, b) => b.bytes - a.bytes || (a.sort < b.sort ? -1 : 1));
  };
  return Object.defineProperty(count, 'textureSorts', { value: textureSorts, enumerable: false }) as GpuCount & { textureSorts(): TextureSort[] };
}
