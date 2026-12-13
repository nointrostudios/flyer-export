import { test } from 'node:test';
import assert from 'node:assert/strict';
import { expandSizes, resolveSize, describeSizes, PRESETS } from '../src/sizes.js';

const native = { w: 1080, h: 1350 };

test('social presets resolve to exact pixels', () => {
  assert.deepEqual(
    ['story', 'post', 'square', 'wide'].map((s) => { const r = resolveSize(s, native); return [r.w, r.h]; }),
    [[1080, 1920], [1080, 1350], [1080, 1080], [1920, 1080]],
  );
});

test('native uses the flyer size', () => {
  const r = resolveSize('native', { w: 1275, h: 1875 });
  assert.equal(r.w, 1275);
  assert.equal(r.h, 1875);
  assert.equal(r.pdf.width, '1275px');
});

test('print presets add 0.125 in bleed at 300 dpi', () => {
  const r = resolveSize('print-4x6', native);
  assert.equal(r.w, 1275);
  assert.equal(r.h, 1875);
  assert.equal(r.pdf.width, '4.25in');
  assert.equal(r.pdf.height, '6.25in');
  assert.equal(r.css.w, 408);
  assert.equal(r.print, true);
});

test('bleed can be changed or turned off', () => {
  assert.equal(resolveSize('print-4x6', native, { bleed: 0 }).w, 1200);
  assert.equal(resolveSize('print-4x6', native, { bleed: 0.25 }).w, 1350);
});

test('letter and a4 have no bleed', () => {
  assert.equal(resolveSize('letter', native).w, 2550);
  const a4 = resolveSize('a4', native);
  assert.equal(a4.w, 2480);
  assert.equal(a4.h, 3508);
});

test('custom sizes in px, in and mm', () => {
  assert.deepEqual([resolveSize('1200x628', native).w, resolveSize('1200x628', native).h], [1200, 628]);
  assert.equal(resolveSize('1200X628PX', native).w, 1200);
  assert.equal(resolveSize('4x6in', native).w, 1200);
  const mm = resolveSize('148x210mm', native);
  assert.equal(mm.w, 1748);
  assert.equal(mm.pdf.width, '5.8268in');
});

test('unknown sizes explain what to do', () => {
  assert.throws(() => resolveSize('banner', native), /Unknown size "banner".*list-sizes/);
});

test('groups expand and duplicates drop', () => {
  assert.deepEqual(expandSizes('social'), ['story', 'post', 'square']);
  assert.deepEqual(expandSizes('story, social ,STORY'), ['story', 'post', 'square']);
  assert.deepEqual(expandSizes(undefined), ['native']);
  assert.deepEqual(expandSizes(['post', 'wide']), ['post', 'wide']);
});

test('the size list mentions every preset', () => {
  const text = describeSizes();
  for (const name of Object.keys(PRESETS)) assert.match(text, new RegExp(`\\b${name}\\b`));
});
