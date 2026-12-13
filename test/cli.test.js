import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCli, collectInputs } from '../src/cli.js';
import { baseName, parseList, pngSize, toUrl } from '../src/export.js';

const here = path.dirname(fileURLToPath(import.meta.url));

test('options are parsed', () => {
  const { inputs, options, flags } = parseCli(['a.html', '-s', 'story,post', '-s', 'square', '-f', 'png', '--fit', 'BLUR', '--scale', '2', '-q']);
  assert.deepEqual(inputs, ['a.html']);
  assert.equal(options.sizes, 'story,post,square');
  assert.equal(options.formats, 'png');
  assert.equal(options.fit, 'blur');
  assert.equal(options.scale, 2);
  assert.equal(flags.quiet, true);
});

test('numbers are checked', () => {
  assert.throws(() => parseCli(['a.html', '--fps', 'fast']), /--fps needs a number/);
  assert.throws(() => parseCli(['a.html', '--quality', '400']), /--quality/);
});

test('unknown options are refused', () => {
  assert.throws(() => parseCli(['a.html', '--colour', 'red']));
});

test('a folder expands to the HTML files inside it', () => {
  const files = collectInputs([path.join(here, 'fixtures')]).map((f) => path.basename(f)).sort();
  assert.deepEqual(files, ['animated.html', 'hook.html', 'static.html', 'svg.html']);
});

test('output names come from the file or its folder', () => {
  assert.equal(baseName('templates/club-night/index.html'), 'club-night');
  assert.equal(baseName('Summer Jam Flyer.html'), 'Summer-Jam-Flyer');
  assert.equal(baseName('https://example.com/'), 'example.com');
  assert.equal(baseName('https://example.com/flyers/june.html'), 'june');
});

test('format lists are checked', () => {
  assert.deepEqual(parseList('PNG, jpeg,png', ['png', 'jpg'], 'format'), ['png', 'jpg']);
  assert.throws(() => parseList('gif', ['png'], 'format'), /Unknown format "gif"/);
});

test('PNG headers are read', () => {
  const b = Buffer.alloc(24);
  b.writeUInt32BE(0x49484452, 12);
  b.writeUInt32BE(1080, 16);
  b.writeUInt32BE(1920, 20);
  assert.deepEqual(pngSize(b), { w: 1080, h: 1920 });
});

test('missing files are reported', () => {
  assert.throws(() => toUrl('nope/missing.html'), /File not found/);
  assert.equal(toUrl('https://example.com/a.html'), 'https://example.com/a.html');
});
