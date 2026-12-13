// The export pipeline: open a flyer in headless Chrome, then write each size
// and format.
import { mkdir, writeFile, stat, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { expandSizes, resolveSize } from './sizes.js';
import { fitRect, sameAspect, FIT_MODES } from './layout.js';
import { findFfmpeg, startEncoder } from './ffmpeg.js';
import * as ps from './page-scripts.js';

export const FORMATS = ['png', 'jpg', 'pdf', 'mp4'];

export const DEFAULTS = {
  sizes: 'native',
  formats: 'png',
  fit: 'contain',
  bg: 'auto',
  padding: 0,
  scale: 1,
  fps: 30,
  duration: null,
  posterTime: null,
  stillSeconds: 6,
  wait: 250,
  quality: 92,
  pdf: 'vector',
  crf: 18,
  bleed: null,
  selector: null,
  native: null,
  outDir: 'exports',
  name: null,
  timeout: 60000,
};

const silent = { info() {}, step() {}, warn() {} };

/** Turn a file path or URL into a URL Chrome can open. */
export function toUrl(input) {
  if (/^(https?|file|data):/i.test(input)) return input;
  const abs = path.resolve(input);
  if (!existsSync(abs)) throw new Error(`File not found: ${input}`);
  return pathToFileURL(abs).href;
}

/**
 * A short base name for output files. "templates/club-night/index.html"
 * becomes "club-night"; "summer-jam.html" becomes "summer-jam".
 */
export function baseName(input) {
  let p = input;
  if (/^https?:/i.test(p)) {
    const u = new URL(p);
    p = u.pathname.replace(/\/$/, '/index.html') || '/index.html';
    if (p === '/index.html') return u.hostname.replace(/^www\./, '').replace(/[^\w.-]+/g, '-');
  } else if (/^file:/i.test(p)) {
    p = new URL(p).pathname;
  }
  const parsed = path.parse(p);
  let name = parsed.name;
  if (/^index$/i.test(name) && parsed.dir) name = path.basename(parsed.dir) || name;
  return name.replace(/[^\w.-]+/g, '-').replace(/^-+|-+$/g, '') || 'flyer';
}

export function parseList(v, allowed, what) {
  const list = (Array.isArray(v) ? v : String(v).split(','))
    .map((s) => s.trim().toLowerCase().replace(/^jpeg$/, 'jpg'))
    .filter(Boolean);
  for (const x of list) {
    if (!allowed.includes(x)) throw new Error(`Unknown ${what} "${x}". Use: ${allowed.join(', ')}.`);
  }
  return [...new Set(list)];
}

/** Read the width and height out of a PNG file's header. */
export function pngSize(buf) {
  if (buf.length < 24 || buf.readUInt32BE(12) !== 0x49484452) return null;
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

/** Wrap one image in a one-page PDF of the target's page size. */
async function imagePdf(browser, jpg, target) {
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: target.css.w, height: target.css.h });
    const src = `data:image/jpeg;base64,${Buffer.from(jpg).toString('base64')}`;
    await page.setContent(`<!doctype html><style>@page{size:${target.pdf.width} ${target.pdf.height};margin:0}
      html,body{margin:0;height:100%;overflow:hidden}img{display:block;width:100%;height:100%}</style><img src="${src}">`, { waitUntil: 'load' });
    return await page.pdf({ width: target.pdf.width, height: target.pdf.height, printBackground: true, pageRanges: '1', margin: { top: 0, right: 0, bottom: 0, left: 0 } });
  } finally {
    await page.close().catch(() => {});
  }
}

/**
 * Launch the browser used for exports. Pass the result to exportFlyer() to
 * reuse it for several flyers, and close it when you are done.
 */
export async function launchBrowser(opts = {}) {
  let puppeteer;
  try {
    puppeteer = (await import('puppeteer')).default;
  } catch {
    throw new Error('Puppeteer is missing. Run "npm install" in the flyer-export folder, or "npm install -g flyer-export".');
  }
  const args = ['--disable-background-networking', '--disable-component-update', '--no-first-run', '--no-pings',
    '--disable-domain-reliability', '--disable-sync', '--disable-client-side-phishing-detection', '--disable-features=Translate,OptimizationHints,MediaRouter,AutofillServerCommunication,CertificateTransparencyComponentUpdater', '--font-render-hinting=none', '--disable-lcd-text', '--hide-scrollbars', '--force-color-profile=srgb'];
  if (process.platform === 'linux' && (process.getuid?.() === 0 || process.env.CI)) args.push('--no-sandbox');
  return puppeteer.launch({ headless: true, args, executablePath: opts.chromePath || process.env.FLYER_EXPORT_CHROME || undefined });
}

/**
 * Export one flyer to every requested size and format.
 *
 * @param {string} input  path or URL of an HTML file
 * @param {object} [options]  see DEFAULTS; sizes and formats can be arrays or comma lists
 * @param {object} [ctx]  { browser, log }
 * @returns {Promise<Array<{file:string, size:string, format:string, width:number, height:number}>>}
 */
export async function exportFlyer(input, options = {}, ctx = {}) {
  const o = { ...DEFAULTS, ...Object.fromEntries(Object.entries(options).filter(([, v]) => v !== undefined)) };
  const log = ctx.log || silent;
  const sizes = expandSizes(o.sizes);
  const formats = parseList(o.formats, FORMATS, 'format');
  if (!['vector', 'raster'].includes(o.pdf)) throw new Error('--pdf must be vector or raster.');
  if (!FIT_MODES.includes(o.fit)) throw new Error(`Unknown fit "${o.fit}". Use one of: ${FIT_MODES.join(', ')}.`);
  if (!(o.scale > 0 && o.scale <= 4)) throw new Error('--scale must be between 0 and 4.');
  if (!(o.fps >= 1 && o.fps <= 120)) throw new Error('--fps must be between 1 and 120.');

  const url = toUrl(input);
  const base = o.name || baseName(input);
  await mkdir(o.outDir, { recursive: true });

  let ffmpeg = null;
  if (formats.includes('mp4')) {
    ffmpeg = await findFfmpeg();
    if (!ffmpeg) throw new Error('MP4 needs ffmpeg. Reinstall flyer-export (it brings its own), install ffmpeg, or set FFMPEG_PATH.');
  }

  const ownBrowser = !ctx.browser;
  const browser = ctx.browser || (await launchBrowser(o));
  const page = await browser.newPage();
  const results = [];
  try {
    page.setDefaultTimeout(o.timeout);
    await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
    await page.emulateMediaType('screen');
    await page.setViewport({ width: 1080, height: 1350, deviceScaleFactor: 1 });
    page.on('pageerror', (e) => log.warn(`Page error: ${e.message}`));
    await page.goto(url, { waitUntil: ['load', 'networkidle2'], timeout: o.timeout });
    await page.evaluate(ps.settle, o.wait);

    // Find the flyer and its own size.
    const found = await page.evaluate(ps.findFlyer, o.selector);
    if (found.error) throw new Error(found.error);
    let native = { w: found.w, h: found.h };
    if (o.native) {
      const m = String(o.native).match(/^(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)$/i);
      if (!m) throw new Error('--native must look like 1080x1350.');
      native = { w: +m[1], h: +m[2] };
    }
    // Lay the page out at the flyer's own size and look again, so pages that
    // scale with the window settle into their natural layout.
    await page.setViewport({ width: Math.round(native.w), height: Math.round(native.h), deviceScaleFactor: 1 });
    await page.evaluate(ps.settle, 50);
    if (!o.native && found.from === 'layout' && found.how !== 'page') {
      const again = await page.evaluate(ps.findFlyer, o.selector);
      native = { w: again.w, h: again.h };
    }
    log.info(`${base}: flyer ${found.label} at ${Math.round(native.w)} x ${Math.round(native.h)} (${o.native ? '--native' : found.from})`);

    // Animation.
    const anim = await page.evaluate(ps.inspectAnimation);
    let duration = o.duration ?? (anim.animated ? anim.duration : null);
    if (anim.animated && !(duration > 0)) duration = 5;
    if (duration) duration = Math.min(duration, 120);
    const poster = o.posterTime ?? (anim.animated ? duration * 0.5 : 0);
    if (anim.animated) {
      log.info(`${base}: animated, ${+duration.toFixed(2)} s ${anim.loops ? 'loop' : 'animation'} (${anim.count} animation${anim.count === 1 ? '' : 's'})`);
      await page.evaluate(ps.seekTo, poster);
    }

    // A native-size snapshot, used for the automatic background color and the
    // blurred backdrop. Only made when some output needs it.
    const resolved = sizes.map((s) => resolveSize(s, native, { bleed: o.bleed }));
    let snapshot = null;
    const needsSnapshot = resolved.some((t) => !sameAspect(native, t) && o.fit !== 'cover' && o.fit !== 'stretch' && (o.bg === 'auto' || o.fit === 'blur'));
    if (needsSnapshot) {
      const sw = Math.min(1080, Math.round(native.w));
      const sh = Math.round((native.h * sw) / native.w);
      await page.setViewport({ width: sw, height: sh, deviceScaleFactor: 1 });
      await page.evaluate(ps.placeFlyer, { rect: { x: 0, y: 0, w: sw, h: sh }, bg: '#000' });
      await page.evaluate(ps.settle, 0);
      const png = await page.screenshot({ type: 'png' });
      snapshot = `data:image/png;base64,${Buffer.from(png).toString('base64')}`;
    }
    const transparent = /^(transparent|none)$/i.test(String(o.bg));
    const bg = transparent ? 'transparent' : o.bg === 'auto' ? (snapshot ? await page.evaluate(ps.edgeColor, snapshot) : '#000000') : o.bg;

    const made = new Map(); // identical outputs (like native and post for a 4:5 flyer) are copied, not re-rendered
    for (const target of resolved) {
      for (const format of formats) {
        const file = path.join(o.outDir, `${base}-${target.name}${format === 'jpg' ? '.jpg' : '.' + format}`);
        const t0 = Date.now();
        const key = `${format}|${target.w}x${target.h}|${target.pdf.width}x${target.pdf.height}`;
        if (made.has(key)) {
          const prev = made.get(key);
          await copyFile(prev.file, file);
          results.push({ ...prev, file, size: target.name });
          log.info(`  ${file}  same as ${path.basename(prev.file)}`);
          continue;
        }
        // PDF pages are laid out in CSS pixels; images and video in output pixels.
        const vectorPdf = format === 'pdf' && o.pdf !== 'raster';
        const vp = vectorPdf ? target.css : target;
        const rect = fitRect(native, vp, o.fit, o.padding * (vp.w / target.w));
        const backdrop = o.fit === 'blur' && rect.letterboxed ? snapshot : null;
        const dpr = format === 'pdf' ? 1 : o.scale;
        await page.setViewport({ width: vp.w, height: vp.h, deviceScaleFactor: dpr });
        await page.evaluate(ps.placeFlyer, { rect, bg, backdrop, blur: Math.round(Math.min(vp.w, vp.h) * 0.06), page: target.pdf });
        await page.evaluate(ps.backdropReady);
        if (anim.animated) await page.evaluate(ps.seekTo, poster);

        let width = Math.round(vp.w * dpr), height = Math.round(vp.h * dpr);
        if (format === 'png' || format === 'jpg') {
          const clear = format === 'png' && transparent;
          const buf = await page.screenshot(format === 'png' ? { type: 'png', omitBackground: clear } : { type: 'jpeg', quality: o.quality });
          await writeFile(file, buf);
        } else if (format === 'pdf' && !vectorPdf) {
          const jpg = await page.screenshot({ type: 'jpeg', quality: 95 });
          await writeFile(file, await imagePdf(browser, jpg, target));
          width = target.w; height = target.h;
        } else if (format === 'pdf') {
          const buf = await page.pdf({
            width: target.pdf.width, height: target.pdf.height, printBackground: true,
            pageRanges: '1', margin: { top: 0, right: 0, bottom: 0, left: 0 }, preferCSSPageSize: false,
          });
          await writeFile(file, buf);
          width = target.w; height = target.h;
        } else if (format === 'mp4') {
          const seconds = anim.animated ? duration : (o.duration || o.stillSeconds);
          const frames = Math.max(1, Math.round(seconds * o.fps));
          const enc = startEncoder(ffmpeg, { fps: o.fps, out: file, crf: o.crf, frameFormat: 'png' });
          try {
            for (let i = 0; i < frames; i++) {
              if (anim.animated) await page.evaluate(ps.seekTo, i / o.fps);
              const shot = await page.screenshot({ type: 'png', optimizeForSpeed: true });
              await enc.write(Buffer.from(shot));
              if (ctx.onFrame) ctx.onFrame(i + 1, frames);
              if (i % Math.max(1, Math.round(o.fps)) === 0) log.step(`${path.basename(file)} frame ${i + 1}/${frames}`);
              if (!anim.animated && i === 0) {
                // A still flyer: repeat the one frame.
                for (let k = 1; k < frames; k++) await enc.write(Buffer.from(shot));
                break;
              }
            }
            await enc.end();
          } catch (e) {
            enc.abort();
            throw e;
          }
        }
        if (format === 'mp4') { width -= width % 2; height -= height % 2; }
        const { size } = await stat(file);
        const result = { file, size: target.name, format, width, height, bytes: size };
        results.push(result);
        made.set(key, result);
        log.info(`  ${file}  ${width} x ${height}  ${(size / 1024).toFixed(0)} KB  ${((Date.now() - t0) / 1000).toFixed(1)} s`);
      }
    }
  } finally {
    await page.close().catch(() => {});
    if (ownBrowser) await browser.close().catch(() => {});
  }
  return results;
}
