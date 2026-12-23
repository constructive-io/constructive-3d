/**
 * Whether the graphics card still draws.
 *
 * A card that is asked for more than it will do drops the page's context, and every picture after is black. The
 * browser says so (`isContextLost`), but not at once: it is told by the process that had the card, some time
 * after, and a page that draws a picture in half a second has saved three black ones by then. So the card is
 * asked to prove itself after every picture: one pixel of a small picture of its own is cleared to a colour and
 * read back. A card that has given up makes nothing to draw into, or reads back nothing.
 *
 * What it changes of the context is put back as it was, so whoever draws next finds what they left.
 */

/** The colour the card is asked for. */
export const CARD_PROOF: readonly [number, number, number, number] = [51, 102, 153, 255];

/** As much of a WebGL context as the proof uses. */
export interface CardContext {
  readonly FRAMEBUFFER: number; readonly FRAMEBUFFER_BINDING: number; readonly TEXTURE_2D: number; readonly TEXTURE_BINDING_2D: number;
  readonly COLOR_ATTACHMENT0: number; readonly RGBA: number; readonly UNSIGNED_BYTE: number; readonly COLOR_BUFFER_BIT: number;
  readonly SCISSOR_TEST: number; readonly COLOR_CLEAR_VALUE: number; readonly COLOR_WRITEMASK: number;
  isContextLost(): boolean;
  getParameter(name: number): unknown;
  isEnabled(what: number): boolean;
  enable(what: number): void;
  disable(what: number): void;
  createFramebuffer(): unknown;
  createTexture(): unknown;
  bindFramebuffer(target: number, frame: never): void;
  bindTexture(target: number, texture: never): void;
  texImage2D(target: number, level: number, format: number, width: number, height: number, border: number, as: number, type: number, pixels: null): void;
  framebufferTexture2D(target: number, attachment: number, kind: number, texture: never, level: number): void;
  colorMask(red: boolean, green: boolean, blue: boolean, alpha: boolean): void;
  clearColor(red: number, green: number, blue: number, alpha: number): void;
  clear(mask: number): void;
  readPixels(x: number, y: number, width: number, height: number, format: number, type: number, into: Uint8Array): void;
  deleteFramebuffer(frame: never): void;
  deleteTexture(texture: never): void;
}

export function cardDraws(gl: CardContext): boolean {
  if (gl.isContextLost()) return false;
  const frame = gl.createFramebuffer(), texture = gl.createTexture();
  if (!frame || !texture) return false;
  const wasFrame = gl.getParameter(gl.FRAMEBUFFER_BINDING), wasTexture = gl.getParameter(gl.TEXTURE_BINDING_2D);
  const wasClear = gl.getParameter(gl.COLOR_CLEAR_VALUE) as ArrayLike<number> | null, wasMask = gl.getParameter(gl.COLOR_WRITEMASK) as ArrayLike<boolean> | null;
  const wasScissor = gl.isEnabled(gl.SCISSOR_TEST);
  gl.bindTexture(gl.TEXTURE_2D, texture as never);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame as never);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture as never, 0);
  gl.disable(gl.SCISSOR_TEST);
  gl.colorMask(true, true, true, true);
  gl.clearColor(CARD_PROOF[0] / 255, CARD_PROOF[1] / 255, CARD_PROOF[2] / 255, CARD_PROOF[3] / 255);
  gl.clear(gl.COLOR_BUFFER_BIT);
  const read = new Uint8Array(4);
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, read);
  // As it was.
  gl.bindFramebuffer(gl.FRAMEBUFFER, (wasFrame ?? null) as never);
  gl.bindTexture(gl.TEXTURE_2D, (wasTexture ?? null) as never);
  if (wasClear) gl.clearColor(wasClear[0], wasClear[1], wasClear[2], wasClear[3]);
  if (wasMask) gl.colorMask(wasMask[0], wasMask[1], wasMask[2], wasMask[3]);
  if (wasScissor) gl.enable(gl.SCISSOR_TEST);
  gl.deleteFramebuffer(frame as never);
  gl.deleteTexture(texture as never);
  return CARD_PROOF.every((part, index) => read[index] === part) && !gl.isContextLost();
}
