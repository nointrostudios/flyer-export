// Renders the test flyers in headless Chrome. Set SKIP_BROWSER_TESTS=1 to skip.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, rm, mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportFlyer, launchBrowser, pngSize } from '../src/index.js';
import { findFfmpeg } from '../src/ffmpeg.js';
import { pixels, near, probe } from './helpers.js';

const skip = !!process.env.SKIP_BROWSER_TESTS;
const fx = (name) => path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures', name);
const RED = [255, 0, 0], BLUE = [0, 0, 255], GREEN = [0, 255, 0], BLACK = [0, 0, 0], WHITE = [255, 255, 255];

let browser, out;
const run = (file, opts) => exportFlyer(fx(file), { outDir: out, wait: 0, ...opts }, { browser });

before(async () => {
  if (skip) return;
  browser = await launchBrowser();
  out = await mkdtemp(path.join(os.tmpdir(), 'flyer-export-test-'));
});
after(async () => {
  if (browser) await browser.close();
  if (out) await rm(out, { recursive: true, force: true });
});

test('a plain HTML flyer exports at its own size, without the rest of the page', { skip }, async () => {
  const [r] = await run('static.html');
  assert.equal(path.basename(r.file), 'static-native.png');
  assert.deepEqual(pngSize(await readFile(r.file)), { w: 400, h: 500 });
  const [corner, center, guide] = await pixels(browser, r.file, [[5, 495], [200, 250], [10, 10]]);
  assert.ok(near(corner, RED), `corner ${corner}`);
  assert.ok(near(center, BLUE), `center ${center}`);
  assert.ok(near(guide, RED), `data-export="no" should be hidden, got ${guide}`);
});

test('contain letterboxes with the chosen color', { skip }, async () => {
  const [r] = await run('static.html', { sizes: 'story', bg: '#00ff00', name: 'contain' });
  assert.deepEqual([r.width, r.height], [1080, 1920]);
  const [top, mid] = await pixels(browser, r.file, [[540, 50], [540, 960]]);
  assert.ok(near(top, GREEN), `top ${top}`);
  assert.ok(near(mid, BLUE), `middle ${mid}`);
});

test('auto background matches the flyer edge', { skip }, async () => {
  const [r] = await run('static.html', { sizes: 'story', name: 'auto' });
  const [top] = await pixels(browser, r.file, [[540, 20]]);
  assert.ok(near(top, RED, 40), `top ${top}`);
});

test('transparent PNGs keep the empty space clear', { skip }, async () => {
  const [r] = await run('static.html', { sizes: 'square', bg: 'transparent', name: 'clear' });
  const page = await browser.newPage();
  const buf = await readFile(r.file);
  const alpha = await page.evaluate(async (src) => {
    const img = new Image(); img.src = src; await img.decode();
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
    return [ctx.getImageData(10, 540, 1, 1).data[3], ctx.getImageData(540, 540, 1, 1).data[3]];
  }, `data:image/png;base64,${buf.toString('base64')}`);
  await page.close();
  assert.deepEqual(alpha, [0, 255]);
});

test('cover fills the frame', { skip }, async () => {
  const [r] = await run('static.html', { sizes: 'wide', fit: 'cover', name: 'cover' });
  const [corner, mid] = await pixels(browser, r.file, [[2, 2], [960, 540]]);
  assert.ok(near(corner, RED), `corner ${corner}`);
  assert.ok(near(mid, BLUE), `middle ${mid}`);
});

test('blur fills the empty space with the flyer', { skip }, async () => {
  const [r] = await run('static.html', { sizes: 'wide', fit: 'blur', bg: '#00ff00', name: 'blur' });
  const [edge] = await pixels(browser, r.file, [[30, 540]]);
  assert.ok(!near(edge, GREEN, 60), `edge should be blurred flyer, got ${edge}`);
});

test('scale makes retina images', { skip }, async () => {
  const [r] = await run('static.html', { scale: 2, name: 'x2' });
  assert.deepEqual(pngSize(await readFile(r.file)), { w: 800, h: 1000 });
});

test('a responsive SVG is found and uses its viewBox size', { skip }, async () => {
  const [r] = await run('svg.html', { formats: 'png,jpg' });
  assert.deepEqual(pngSize(await readFile(r.file)), { w: 600, h: 300 });
  const [c] = await pixels(browser, r.file, [[300, 150]]);
  assert.ok(near(c, [255, 0, 255]), `center ${c}`);
});

test('PDFs get the print page size', { skip }, async () => {
  for (const mode of ['vector', 'raster']) {
    const [r] = await run('static.html', { sizes: 'print-4x6', formats: 'pdf', pdf: mode, name: `pdf-${mode}` });
    const pdf = await readFile(r.file, 'latin1');
    assert.ok(pdf.startsWith('%PDF'));
    const box = pdf.match(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/);
    assert.ok(box, 'has a MediaBox');
    assert.equal(Math.round(+box[1]), 306); // 4.25 in
    assert.equal(Math.round(+box[2]), 450); // 6.25 in
  }
});

test('animated flyers: the poster frame follows --poster-time', { skip }, async () => {
  const [a] = await run('animated.html', { posterTime: 0, name: 'poster0' });
  const [b] = await run('animated.html', { posterTime: 1, name: 'poster1' });
  const [left0, mid0] = await pixels(browser, a.file, [[20, 160], [160, 160]]);
  const [left1, mid1] = await pixels(browser, b.file, [[20, 160], [160, 160]]);
  assert.ok(near(left0, WHITE) && near(mid0, BLACK), `t=0 ${left0} ${mid0}`);
  assert.ok(near(left1, BLACK) && near(mid1, WHITE), `t=1 ${left1} ${mid1}`);
});

test('animated flyers export one loop as MP4', { skip }, async (t) => {
  if (!(await findFfmpeg())) return t.skip('no ffmpeg');
  const [r] = await run('animated.html', { formats: 'mp4', fps: 10 });
  assert.equal(r.format, 'mp4');
  const info = probe(r.file);
  if (!info) return t.skip('no ffprobe');
  assert.equal(info.frames, 20);
  assert.deepEqual([info.width, info.height], [320, 320]);
});

test('still flyers can be turned into a short MP4', { skip }, async (t) => {
  if (!(await findFfmpeg())) return t.skip('no ffmpeg');
  const [r] = await run('static.html', { formats: 'mp4', fps: 5, duration: 2, name: 'still' });
  const info = probe(r.file);
  if (!info) return t.skip('no ffprobe');
  assert.equal(info.frames, 10);
});

test('pages that animate with their own script can expose window.flyerExport', { skip }, async () => {
  const [a] = await run('hook.html', { posterTime: 0.2, name: 'hook-a' });
  const [b] = await run('hook.html', { posterTime: 0.8, name: 'hook-b' });
  assert.ok(near((await pixels(browser, a.file, [[100, 100]]))[0], RED));
  assert.ok(near((await pixels(browser, b.file, [[100, 100]]))[0], BLUE));
});

test('identical sizes are rendered once and copied', { skip }, async () => {
  const res = await run('static.html', { sizes: 'native,400x500', name: 'dupe' });
  assert.equal(res.length, 2);
  assert.deepEqual(await readFile(res[0].file), await readFile(res[1].file));
});

test('a selector that matches nothing is a clear error', { skip }, async () => {
  await assert.rejects(run('static.html', { selector: '#nope' }), /Nothing on the page matches/);
});
