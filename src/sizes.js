// Output sizes: social presets, print presets with bleed, and custom sizes.

/** Pixels per inch used for print presets. */
export const PRINT_DPI = 300;
/** CSS pixels per inch (what Chrome uses when it lays out a PDF page). */
export const CSS_PPI = 96;
/** Default bleed added on every side of a print preset, in inches. */
export const DEFAULT_BLEED_IN = 0.125;

/**
 * Built-in presets. Social sizes are in pixels. Print sizes are the trim size
 * in inches; bleed is added when the size is resolved.
 */
export const PRESETS = {
  story: { w: 1080, h: 1920, unit: 'px', label: 'Instagram and Facebook Stories, Reels, TikTok' },
  post: { w: 1080, h: 1350, unit: 'px', label: 'Instagram and Facebook feed, portrait 4:5' },
  square: { w: 1080, h: 1080, unit: 'px', label: 'Square feed post, 1:1' },
  wide: { w: 1920, h: 1080, unit: 'px', label: 'YouTube, event pages, venue screens, 16:9' },
  'print-4x6': { w: 4, h: 6, unit: 'in', bleed: true, label: '4 x 6 in handbill' },
  'print-5x7': { w: 5, h: 7, unit: 'in', bleed: true, label: '5 x 7 in flyer' },
  letter: { w: 8.5, h: 11, unit: 'in', bleed: false, label: 'US Letter, home or office printer' },
  a4: { w: 210 / 25.4, h: 297 / 25.4, unit: 'in', bleed: false, label: 'A4, home or office printer' },
  'poster-11x17': { w: 11, h: 17, unit: 'in', bleed: true, label: '11 x 17 in tabloid poster' },
  'poster-18x24': { w: 18, h: 24, unit: 'in', bleed: true, label: '18 x 24 in poster' },
};

/** Names that expand to several presets. */
export const GROUPS = {
  social: ['story', 'post', 'square'],
  print: ['print-4x6', 'letter'],
  all: ['story', 'post', 'square', 'wide', 'print-4x6'],
};

const px = (n) => Math.max(1, Math.round(n));

/**
 * Turn the --size value into a list of size names, expanding groups and
 * dropping duplicates. Accepts a comma list or an array.
 */
export function expandSizes(value) {
  const list = (Array.isArray(value) ? value : String(value || 'native').split(','))
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const out = [];
  for (const name of list) {
    for (const n of GROUPS[name] || [name]) if (!out.includes(n)) out.push(n);
  }
  return out;
}

/**
 * Resolve one size name into exact dimensions.
 *
 * @param {string} name  a preset, "native", "1200x628", "1200x628px" or "4x6in" / "100x150mm"
 * @param {{w:number,h:number}} native  the flyer's own size in pixels
 * @param {{bleed?: number|null}} [opts]  bleed in inches for print sizes (null = preset default)
 * @returns {{name:string, w:number, h:number, pdf:{width:string,height:string}, css:{w:number,h:number}, print:boolean}}
 *   w and h are output pixels for PNG, JPG and MP4. css is the PDF page size in CSS pixels.
 */
export function resolveSize(name, native, opts = {}) {
  const key = String(name).trim().toLowerCase();
  if (key === 'native') {
    if (!native) throw new Error('The flyer size is not known yet.');
    const w = Math.round(native.w), h = Math.round(native.h);
    return { name: 'native', w, h, css: { w, h }, pdf: { width: `${w}px`, height: `${h}px` }, print: false };
  }

  let spec = PRESETS[key];
  if (!spec) {
    const m = key.match(/^(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(px|in|mm)?$/);
    if (!m) {
      throw new Error(`Unknown size "${name}". Use a preset (run --list-sizes), "native", or a custom size like 1200x628 or 4x6in.`);
    }
    let [, a, b, unit = 'px'] = m;
    let w = parseFloat(a), h = parseFloat(b);
    if (unit === 'mm') { w /= 25.4; h /= 25.4; unit = 'in'; }
    spec = { w, h, unit, bleed: false, custom: true };
  }

  if (spec.unit === 'px') {
    const w = px(spec.w), h = px(spec.h);
    return { name: key, w, h, css: { w, h }, pdf: { width: `${w}px`, height: `${h}px` }, print: false };
  }

  const bleed = spec.bleed ? (opts.bleed ?? DEFAULT_BLEED_IN) : (opts.bleed && spec.custom ? opts.bleed : 0);
  const win = spec.w + 2 * bleed, hin = spec.h + 2 * bleed;
  const r = (n) => Math.round(n * 10000) / 10000;
  return {
    name: key,
    w: px(win * PRINT_DPI),
    h: px(hin * PRINT_DPI),
    css: { w: Math.round(win * CSS_PPI), h: Math.round(hin * CSS_PPI) },
    pdf: { width: `${r(win)}in`, height: `${r(hin)}in` },
    print: true,
    bleed,
  };
}

/** Human-readable preset table for --list-sizes. */
export function describeSizes() {
  const rows = Object.entries(PRESETS).map(([k, p]) => {
    const dims = p.unit === 'px' ? `${p.w} x ${p.h} px` : `${+p.w.toFixed(2)} x ${+p.h.toFixed(2)} in${p.bleed ? ` + ${DEFAULT_BLEED_IN} in bleed` : ''}`;
    return `  ${k.padEnd(14)} ${dims.padEnd(30)} ${p.label}`;
  });
  const groups = Object.entries(GROUPS).map(([k, v]) => `  ${k.padEnd(14)} ${v.join(', ')}`);
  return [
    'Sizes:',
    '  native         the flyer\'s own size (default)',
    ...rows,
    '',
    'Groups:',
    ...groups,
    '',
    'Custom sizes: 1200x628 (pixels), 4x6in or 148x210mm (print, at 300 dpi).',
  ].join('\n');
}
