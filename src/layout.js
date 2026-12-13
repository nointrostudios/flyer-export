// Where the flyer goes inside an output size.

export const FIT_MODES = ['contain', 'cover', 'blur', 'stretch'];

/**
 * Work out the rectangle the flyer fills inside the output.
 *
 * contain  whole flyer visible, centered, empty space filled with the background color
 * blur     like contain, with a blurred copy of the flyer filling the empty space
 * cover    flyer fills the whole output, edges cropped as needed
 * stretch  flyer squashed to the output size (rarely what you want)
 *
 * @param {{w:number,h:number}} native   flyer size
 * @param {{w:number,h:number}} target   output size
 * @param {string} mode
 * @param {number} [padding=0]  space kept clear on every side, in output units (contain and blur only)
 * @returns {{x:number,y:number,w:number,h:number, letterboxed:boolean}}
 */
export function fitRect(native, target, mode = 'contain', padding = 0) {
  if (!FIT_MODES.includes(mode)) throw new Error(`Unknown fit "${mode}". Use one of: ${FIT_MODES.join(', ')}.`);
  if (!(native.w > 0 && native.h > 0)) throw new Error('The flyer has no size.');
  if (mode === 'stretch') return { x: 0, y: 0, w: target.w, h: target.h, letterboxed: false };

  const pad = mode === 'cover' ? 0 : Math.max(0, Math.min(padding || 0, Math.min(target.w, target.h) / 2 - 1));
  const boxW = target.w - 2 * pad, boxH = target.h - 2 * pad;
  const s = mode === 'cover'
    ? Math.max(boxW / native.w, boxH / native.h)
    : Math.min(boxW / native.w, boxH / native.h);
  const w = native.w * s, h = native.h * s;
  const x = (target.w - w) / 2, y = (target.h - h) / 2;
  const letterboxed = x > 0.5 || y > 0.5;
  return { x, y, w, h, letterboxed };
}

/** True when two sizes have the same shape (within half a percent). */
export function sameAspect(a, b) {
  return Math.abs(a.w / a.h - b.w / b.h) / (b.w / b.h) < 0.005;
}

/** Scale a rect from one coordinate space to another. */
export function scaleRect(r, k) {
  return { ...r, x: r.x * k, y: r.y * k, w: r.w * k, h: r.h * k };
}
