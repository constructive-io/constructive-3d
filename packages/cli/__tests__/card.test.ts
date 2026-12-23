import { CARD_PROOF, type CardContext, cardDraws } from '../viewer/card';

/** A context that says what was asked of it: `reads` is what a pixel read back is, `makes` whether it makes anything. */
function context(reads: readonly number[], options: { makes?: boolean; lost?: boolean; scissor?: boolean } = {}): { gl: CardContext; asked: string[] } {
  const asked: string[] = [];
  const say = (name: string) => (...values: unknown[]): void => { asked.push(name + '(' + values.map(value => value === null ? 'null' : typeof value === 'object' ? 'object' : String(value)).join(',') + ')'); };
  const gl = {
    FRAMEBUFFER: 1, FRAMEBUFFER_BINDING: 2, TEXTURE_2D: 3, TEXTURE_BINDING_2D: 4, COLOR_ATTACHMENT0: 5, RGBA: 6, UNSIGNED_BYTE: 7, COLOR_BUFFER_BIT: 8,
    SCISSOR_TEST: 9, COLOR_CLEAR_VALUE: 10, COLOR_WRITEMASK: 11,
    isContextLost: () => options.lost ?? false,
    getParameter: (name: number): unknown => name === 2 ? 'the frame before' : name === 4 ? 'the texture before' : name === 10 ? [0.1, 0.2, 0.3, 0.4] : name === 11 ? [true, false, true, false] : undefined,
    isEnabled: () => options.scissor ?? false,
    enable: say('enable'), disable: say('disable'),
    createFramebuffer: () => options.makes === false ? null : 'frame', createTexture: () => options.makes === false ? null : 'texture',
    bindFramebuffer: say('bindFramebuffer'), bindTexture: say('bindTexture'), texImage2D: say('texImage2D'), framebufferTexture2D: say('framebufferTexture2D'),
    colorMask: say('colorMask'), clearColor: say('clearColor'), clear: say('clear'),
    readPixels: (_x: number, _y: number, _width: number, _height: number, _format: number, _type: number, into: Uint8Array): void => { into.set(reads); asked.push('readPixels'); },
    deleteFramebuffer: say('deleteFramebuffer'), deleteTexture: say('deleteTexture'),
  };
  return { gl: gl as unknown as CardContext, asked };
}

test('a card that draws reads back the colour it was asked for', () => {
  expect(cardDraws(context(CARD_PROOF).gl)).toBe(true);
});

test('a card that has given up reads back nothing, though the browser has not yet said that it gave up', () => {
  // (This is the fault: three pictures of a film were saved black before `isContextLost` was true.)
  expect(cardDraws(context([0, 0, 0, 0]).gl)).toBe(false);
  expect(cardDraws(context([51, 102, 153, 0]).gl)).toBe(false);
});

test('a card that makes nothing to draw into has given up, and so has one the browser says is lost', () => {
  const none = context(CARD_PROOF, { makes: false });
  expect(cardDraws(none.gl)).toBe(false);
  expect(none.asked).toEqual([]);
  const lost = context(CARD_PROOF, { lost: true });
  expect(cardDraws(lost.gl)).toBe(false);
  expect(lost.asked).toEqual([]);
});

test('the proof is one pixel of a picture of its own, and the context is left as it was found', () => {
  const { gl, asked } = context(CARD_PROOF, { scissor: true });
  cardDraws(gl);
  // It draws into its own one-pixel picture, with nothing cut off and every channel written.
  expect(asked.slice(0, 9)).toEqual([
    'bindTexture(3,texture)', 'texImage2D(3,0,6,1,1,0,6,7,null)', 'bindFramebuffer(1,frame)', 'framebufferTexture2D(1,5,3,texture,0)',
    'disable(9)', 'colorMask(true,true,true,true)', `clearColor(${CARD_PROOF.map(part => part / 255).join(',')})`, 'clear(8)', 'readPixels',
  ]);
  // And what it changed is put back: the picture and texture that were bound, the clear colour, the mask, the scissor.
  expect(asked.slice(9)).toEqual([
    'bindFramebuffer(1,the frame before)', 'bindTexture(3,the texture before)', 'clearColor(0.1,0.2,0.3,0.4)', 'colorMask(true,false,true,false)', 'enable(9)',
    'deleteFramebuffer(frame)', 'deleteTexture(texture)',
  ]);
  // (A scissor that was off is left off.)
  const off = context(CARD_PROOF);
  cardDraws(off.gl);
  expect(off.asked).not.toContain('enable(9)');
});
