// Functions that run inside the browser page. Each one must be self-contained,
// because Puppeteer sends its source text to the page.

/**
 * Find the flyer on the page and work out its own size.
 * Looks for, in order: the --selector, [data-flyer], #flyer, .flyer, then the
 * largest <svg>, <canvas>, <img> or <video>, and finally the whole page.
 */
export function findFlyer(selector) {
  const ATTR = 'data-flyer-export-target';
  document.querySelectorAll(`[${ATTR}]`).forEach((n) => n.removeAttribute(ATTR));

  let el = null;
  let how = '';
  if (selector) {
    el = document.querySelector(selector);
    if (!el) return { error: `Nothing on the page matches the selector "${selector}".` };
    how = 'selector';
  }
  if (!el) {
    el = document.querySelector('[data-flyer]') || document.getElementById('flyer') || document.querySelector('.flyer');
    if (el) how = 'marker';
  }
  if (!el) {
    const vw = innerWidth, vh = innerHeight;
    let best = null, bestArea = 0;
    for (const c of document.querySelectorAll('svg, canvas, img, video')) {
      if (c.tagName.toLowerCase() === 'svg' && c.parentElement && c.parentElement.closest('svg')) continue;
      const r = c.getBoundingClientRect();
      const area = r.width * r.height;
      if (area > bestArea) { best = c; bestArea = area; }
    }
    if (best && bestArea > 0.25 * vw * vh) { el = best; how = 'largest'; }
  }
  if (!el) { el = document.body; how = 'page'; }
  el.setAttribute(ATTR, '');

  const num = (v) => { const n = parseFloat(v); return Number.isFinite(n) && n > 0 && !/%|em|vw|vh/.test(String(v)) ? n : 0; };
  let w = 0, h = 0, from = '';
  const ds = el.dataset || {}, bds = document.body.dataset || {};
  if (num(ds.w) && num(ds.h)) { w = num(ds.w); h = num(ds.h); from = 'data-w/data-h'; }
  else if (how !== 'page' && num(bds.w) && num(bds.h)) { w = num(bds.w); h = num(bds.h); from = 'data-w/data-h'; }
  else if (el.tagName.toLowerCase() === 'svg') {
    w = num(el.getAttribute('width')); h = num(el.getAttribute('height'));
    if (w && h) from = 'svg size';
    else if (el.viewBox && el.viewBox.baseVal && el.viewBox.baseVal.width) {
      w = el.viewBox.baseVal.width; h = el.viewBox.baseVal.height; from = 'svg viewBox';
    }
  } else if (el.tagName.toLowerCase() === 'canvas') { w = el.width; h = el.height; from = 'canvas size'; }
  else if (el.tagName.toLowerCase() === 'img' && el.naturalWidth) { w = el.naturalWidth; h = el.naturalHeight; from = 'image size'; }
  else if (el.tagName.toLowerCase() === 'video' && el.videoWidth) { w = el.videoWidth; h = el.videoHeight; from = 'video size'; }
  if (!w || !h) {
    if (how === 'page') {
      w = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth);
      h = Math.max(document.documentElement.scrollHeight, document.body.scrollHeight);
    } else {
      const r = el.getBoundingClientRect(); w = r.width; h = r.height;
    }
    from = 'layout';
  }
  const label = el.id ? `#${el.id}` : el.tagName.toLowerCase();
  return { how, label, w: Math.round(w * 100) / 100, h: Math.round(h * 100) / 100, from };
}

/** Wait for web fonts and two painted frames, plus an optional extra delay. */
export async function settle(extraMs) {
  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  if (extraMs) await new Promise((r) => setTimeout(r, extraMs));
}

/**
 * Look at the page's animations. Supports CSS animations, CSS transitions and
 * the Web Animations API. A page can also define window.flyerExport =
 * { duration: seconds, seek(seconds) } for animation driven by its own script.
 */
export function inspectAnimation() {
  const hook = window.flyerExport;
  if (hook && typeof hook.seek === 'function') {
    return { animated: true, duration: Number(hook.duration) || 0, source: 'window.flyerExport', count: 1 };
  }
  const anims = document.getAnimations ? document.getAnimations() : [];
  let loop = 0, end = 0, infinite = false;
  for (const a of anims) {
    const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null;
    if (!t) continue;
    const dur = typeof t.duration === 'number' ? t.duration : 0;
    const delay = t.delay || 0;
    if (t.iterations === Infinity) { infinite = true; loop = Math.max(loop, delay + dur); }
    else end = Math.max(end, t.endTime || 0);
  }
  const ms = infinite ? Math.max(loop, end) : end;
  return { animated: anims.length > 0, duration: ms / 1000, source: 'css', count: anims.length, loops: infinite };
}

/** Freeze every animation at a moment in time (seconds). */
export async function seekTo(seconds) {
  const hook = window.flyerExport;
  if (hook && typeof hook.seek === 'function') {
    await hook.seek(seconds);
  } else if (document.getAnimations) {
    for (const a of document.getAnimations()) {
      a.pause();
      a.currentTime = seconds * 1000;
    }
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}

/**
 * Put the flyer at an exact rectangle in the window and hide everything else.
 * The page's own CSS keeps working, because nothing is moved in the document:
 * the page body is scaled and shifted with a transform.
 *
 * @param {{rect:{x:number,y:number,w:number,h:number}, bg:string, backdrop?:string|null, blur?:number, page?:{width:string,height:string}}} o
 */
export function placeFlyer(o) {
  const ATTR = 'data-flyer-export-target';
  const el = document.querySelector(`[${ATTR}]`);
  if (!el) throw new Error('Flyer not found');
  const isBody = el === document.body;

  let style = document.getElementById('__flyer_export_style');
  if (!style) {
    style = document.createElement('style');
    style.id = '__flyer_export_style';
    document.head.appendChild(style);
  }
  const pageRule = o.page ? `@page { size: ${o.page.width} ${o.page.height}; margin: 0; }` : '';
  style.textContent = `
    ${pageRule}
    html { background: ${o.bg} !important; overflow: hidden !important; scrollbar-width: none !important; }
    html::-webkit-scrollbar { display: none !important; }
    body { margin: 0 !important; position: relative !important; transform-origin: 0 0 !important;
      ${isBody ? '' : 'visibility: hidden !important; background: transparent !important;'} }
    [${ATTR}] { visibility: visible !important; }
    [data-export="no"], [data-flyer-export="hide"] { display: none !important; }
    #__flyer_export_backdrop { position: fixed; inset: 0; overflow: hidden; z-index: 0; visibility: visible; pointer-events: none; }
    #__flyer_export_backdrop img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover;
      transform: scale(1.15); filter: blur(${o.blur || 40}px) brightness(0.62) saturate(1.1); }
  `;

  let bd = document.getElementById('__flyer_export_backdrop');
  if (o.backdrop) {
    if (!bd) {
      bd = document.createElement('div');
      bd.id = '__flyer_export_backdrop';
      bd.appendChild(document.createElement('img'));
      document.documentElement.insertBefore(bd, document.body);
    }
    const img = bd.querySelector('img');
    if (img.getAttribute('src') !== o.backdrop) img.setAttribute('src', o.backdrop);
  } else if (bd) {
    bd.remove();
  }

  const body = document.body;
  body.style.removeProperty('transform');
  window.scrollTo(0, 0);
  const b = body.getBoundingClientRect();
  const r = el.getBoundingClientRect();
  if (!(r.width > 0 && r.height > 0)) throw new Error('The flyer has no visible size on the page.');
  const sx = o.rect.w / r.width, sy = o.rect.h / r.height;
  const tx = o.rect.x - b.left - sx * (r.left - b.left);
  const ty = o.rect.y - b.top - sy * (r.top - b.top);
  body.style.setProperty('transform', `translate(${tx}px, ${ty}px) scale(${sx}, ${sy})`, 'important');
  return { sx, sy };
}

/** Wait until the backdrop image (if any) has loaded. */
export async function backdropReady() {
  const img = document.querySelector('#__flyer_export_backdrop img');
  if (img && !img.complete) await new Promise((r) => { img.onload = img.onerror = r; });
  if (img && img.decode) { try { await img.decode(); } catch { /* ignore */ } }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}

/** Average color of the outer edge of an image (a data URL), as a hex string. */
export async function edgeColor(dataUrl) {
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const W = 96, H = Math.max(1, Math.round((96 * img.naturalHeight) / img.naturalWidth));
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  let r = 0, g = 0, b = 0, n = 0;
  const band = 3;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (x >= band && x < W - band && y >= band && y < H - band) continue;
      const i = (y * W + x) * 4;
      r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
    }
  }
  const hex = (v) => Math.round(v / n).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}
