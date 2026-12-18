/**
 * A frame goes to the page that draws it as text. An image a pattern made is a list of numbers from 0 to 255, four to
 * a pixel, and as text that is some four characters a number: an image 1024 across is 16 million characters, and
 * every surface carries three. So each image's pixels are sent as its bytes instead (base64, a third larger than the
 * bytes), and the page turns them back with `unpackImages`.
 *
 * An image is known by its shape: a `width`, a `height`, and `pixels` four times their product long.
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

/** The same value with every image's pixels as bytes. What holds no image is handed back as it is, not copied. */
export function packImages<T>(value: T): T {
  const seen = new Map<object, unknown>();
  const walk = (at: unknown): unknown => {
    if (at === null || typeof at !== 'object') return at;
    const before = seen.get(at);
    if (before !== undefined) return before;
    if (Array.isArray(at)) {
      // A list of numbers holds no image, and most of a frame is lists of numbers.
      if (at.length === 0 || typeof at[0] === 'number') return at;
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
      for (let k = 0; k < at.length; k++) at[k] = walk(at[k]);
      return at;
    }
    const record = at as Record<string, unknown>, { pixels, width, height } = record;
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
