/**
 * A frame goes to the page that draws it as text. An image a pattern made is a list of numbers from 0 to 255, four to
 * a pixel, and as text that is some four characters a number: an image 1024 across is 16 million characters, and
 * every surface carries three. So each image's pixels are sent as its bytes instead (base64, a third larger than the
 * bytes), and the page turns them back with `unpackImages`.
 *
 * An image is known by its shape: a `width`, a `height`, and `pixels` four times their product long.
 *
 * The same goes for a mesh. A long list of numbers (a city's corners, a tree's) is a dozen characters a number as
 * text, and a frame is one text, which can be only so long: a street of fine houses with its trees came to 450 MB
 * of the 537 MB there is room for, and a few more blocks would not load at all. So a long list is sent as its
 * bytes too: whole numbers four bytes each, others as single-precision numbers, which is what a renderer draws
 * with. A list that would lose by it (a number too large, or not a number) is sent as text, as before.
 */
const packed = new WeakMap<object, string>();

const isImage = (value: Record<string, unknown>): value is { width: number; height: number; pixels: number[] } => {
  const { width, height, pixels } = value;
  return typeof width === 'number' && typeof height === 'number' && Array.isArray(pixels) && pixels.length === width * height * 4 && pixels.length >= 1024;
};

/** Bytes as base64, with what a page and Node both have. */
function base64(bytes: Uint8Array): string {
  let text = '';
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(text);
}

/** How long a list of numbers is before it is sent as bytes. */
const longList = 4096;
const lists = new WeakMap<object, object>();

/** A long list of numbers as its bytes, or the list itself where it is short or would lose by it. */
function packNumbers(list: number[]): number[] | { $i32: string } | { $f32: string } {
  if (list.length < longList) return list;
  const before = lists.get(list);
  if (before) return before as { $i32: string };
  let whole = true;
  for (let k = 0; k < list.length; k++) {
    const each = list[k];
    if (typeof each !== 'number' || !Number.isFinite(each) || Math.abs(each) > 1e6) return list;
    if (whole && (!Number.isInteger(each) || Object.is(each, -0))) whole = false;
  }
  const made = whole
    ? { $i32: base64(new Uint8Array(Int32Array.from(list).buffer)) }
    : { $f32: base64(new Uint8Array(Float32Array.from(list).buffer)) };
  lists.set(list, made);
  return made;
}

/** A list of numbers back from its bytes: a plain list, as it was sent from. */
function unpackNumbers(text: string, whole: boolean): number[] {
  const raw = atob(text), bytes = new Uint8Array(raw.length);
  for (let k = 0; k < raw.length; k++) bytes[k] = raw.charCodeAt(k);
  return Array.from(whole ? new Int32Array(bytes.buffer) : new Float32Array(bytes.buffer));
}

/** The same value with every image's pixels, and every long list of numbers, as bytes. What holds no image is handed back as it is, not copied. */
export function packImages<T>(value: T): T {
  const seen = new Map<object, unknown>();
  const walk = (at: unknown): unknown => {
    if (at === null || typeof at !== 'object') return at;
    const before = seen.get(at);
    if (before !== undefined) return before;
    if (Array.isArray(at)) {
      // A list of numbers holds no image, and most of a frame is lists of numbers: a long one goes as bytes.
      if (at.length === 0) return at;
      if (typeof at[0] === 'number') {
        const made = packNumbers(at as number[]);
        if (made !== at) seen.set(at, made);
        return made;
      }
      let changed = false;
      const next = at.map(each => { const made = walk(each); if (made !== each) changed = true; return made; });
      const result = changed ? next : at;
      seen.set(at, result);
      return result;
    }
    const record = at as Record<string, unknown>;
    if (isImage(record)) {
      // An image is made once and carried by every frame, so its bytes are worked out once.
      let bytes = packed.get(record.pixels);
      if (bytes === undefined) packed.set(record.pixels, bytes = base64(Uint8Array.from(record.pixels)));
      const result = { ...record, pixels: { bytes } };
      seen.set(at, result);
      return result;
    }
    let changed = false;
    const next: Record<string, unknown> = {};
    for (const key of Object.keys(record)) {
      const made = walk(record[key]);
      if (made !== record[key]) changed = true;
      next[key] = made;
    }
    const result = changed ? next : at;
    seen.set(at, result);
    return result;
  };
  return walk(value) as T;
}

/**
 * Turns the images of a frame back from bytes. The same bytes give the same image every time, not a copy: a renderer
 * keeps a texture for each image it has seen, so a surface whose image has not changed from one frame to the next
 * keeps its texture. Run in the page, so it uses nothing that only Node has.
 */
const known = new Map<string, Uint8Array>(), images = new Map<string, WeakMap<Uint8Array, object>>();

export function unpackImages<T>(value: T): T {
  const walk = (at: unknown): unknown => {
    if (at === null || typeof at !== 'object') return at;
    if (Array.isArray(at)) {
      if (at.length === 0 || typeof at[0] === 'number') return at;
      for (let k = 0; k < at.length; k++) {
        const held = at[k] as { $i32?: unknown; $f32?: unknown } | null;
        if (held !== null && typeof held === 'object' && typeof held.$i32 === 'string') at[k] = unpackNumbers(held.$i32, true);
        else if (held !== null && typeof held === 'object' && typeof held.$f32 === 'string') at[k] = unpackNumbers(held.$f32, false);
        else at[k] = walk(at[k]);
      }
      return at;
    }
    const record = at as Record<string, unknown>, { pixels, width, height } = record;
    for (const key of Object.keys(record)) {
      const held = record[key] as { $i32?: unknown; $f32?: unknown } | null;
      if (held !== null && typeof held === 'object' && !Array.isArray(held)) {
        if (typeof held.$i32 === 'string') record[key] = unpackNumbers(held.$i32, true);
        else if (typeof held.$f32 === 'string') record[key] = unpackNumbers(held.$f32, false);
      }
    }
    if (typeof width === 'number' && typeof height === 'number' && pixels !== null && typeof pixels === 'object' && typeof (pixels as { bytes?: unknown }).bytes === 'string') {
      const text = (pixels as { bytes: string }).bytes;
      let bytes = known.get(text);
      if (!bytes) {
        const raw = atob(text);
        bytes = new Uint8Array(raw.length);
        for (let k = 0; k < raw.length; k++) bytes[k] = raw.charCodeAt(k);
        // Kept for as long as the page draws: a scene has a handful of images, and each frame carries them all.
        if (known.size >= 256) known.delete(known.keys().next().value!);
        known.set(text, bytes);
      }
      // One image object for the same bytes with the same shape and settings.
      const { pixels: _pixels, ...rest } = record, shape = JSON.stringify(rest);
      let made = images.get(shape);
      if (!made) images.set(shape, made = new WeakMap());
      let image = made.get(bytes);
      if (!image) made.set(bytes, image = { ...rest, pixels: bytes });
      return image;
    }
    for (const key of Object.keys(record)) record[key] = walk(record[key]);
    return at;
  };
  return walk(value) as T;
}

/**
 * A frame as the texts it is sent in. Packed or not, a frame is one text, and a text can be only so long (some
 * 537 MB): a neighbourhood of fine streets is more. So a frame whose objects come to more than `limit` characters
 * is sent as a head, with a mark where each object was (`{ $piece: n }`), and each object as a text of its own,
 * which the page asks for one at a time and puts back with `joinPieces`. A smaller frame is one text, as before.
 *
 * In a film most objects are the same from one frame to the next: the street stands while the camera moves. `same`
 * says of an object's text that the page already has it from the frame before (it is told each text in turn), and
 * then the object is not sent again: its mark is `{ $kept: n }`, and the page keeps the object it has, which a
 * renderer knows for the same one and does not build again.
 */
export function framePieces(frame: { readonly objects: readonly unknown[] }, limit = 64e6, same?: (index: number, text: string) => boolean): { head: string; pieces: (string | undefined)[] } {
  const pieces: (string | undefined)[] = frame.objects.map(object => {
    try {
      return JSON.stringify(object);
    } catch (error) {
      // One object's text can be no longer than the longest string there can be (about half a gigabyte).
      const named = object as { path?: unknown; name?: unknown } | null, name = typeof named?.path === 'string' ? named.path : typeof named?.name === 'string' ? named.name : 'an object';
      if (error instanceof RangeError) throw new Error(`${name} is too big to send to the renderer in one piece: give it levels (\`levels\` on a copy or a stand), or split it`, { cause: error });
      throw error;
    }
  });
  const kept = same ? pieces.map((piece, index) => same(index, piece!)) : [];
  if (!kept.some(Boolean) && pieces.reduce((sum, piece) => sum + piece!.length, 0) < limit) return { head: JSON.stringify(frame), pieces: [] };
  kept.forEach((held, index) => { if (held) pieces[index] = undefined; });
  return { head: JSON.stringify({ ...frame, objects: pieces.map((piece, index) => (piece === undefined ? { $kept: index } : { $piece: index })) }), pieces };
}

/** A frame's head with each mark replaced by its object: one that `piece` fetches, or the one `kept` has from the frame before. */
export async function joinPieces<T extends { readonly objects: readonly unknown[] }>(head: T, piece: (index: number) => Promise<unknown>, kept?: (index: number) => unknown): Promise<T> {
  const marked = (object: unknown): object is { $piece: number } => typeof object === 'object' && object !== null && typeof (object as { $piece?: unknown }).$piece === 'number';
  const held = (object: unknown): object is { $kept: number } => typeof object === 'object' && object !== null && typeof (object as { $kept?: unknown }).$kept === 'number';
  if (!head.objects.some(object => marked(object) || held(object))) return head;
  const objects: unknown[] = [];
  // One at a time: each is large, and the page holds no more of them as text than it must.
  for (const object of head.objects) {
    if (held(object)) {
      const before = kept?.(object.$kept);
      if (before === undefined) throw new Error('A frame keeps an object the page does not have');
      objects.push(before);
    } else objects.push(marked(object) ? await piece(object.$piece) : object);
  }
  return { ...head, objects };
}
