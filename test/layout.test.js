import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitRect, sameAspect } from '../src/layout.js';

const post = { w: 1080, h: 1350 };
const story = { w: 1080, h: 1920 };

test('contain centers a post inside a story', () => {
  const r = fitRect(post, story, 'contain');
  assert.equal(r.w, 1080);
  assert.equal(r.h, 1350);
  assert.equal(r.x, 0);
  assert.equal(r.y, 285);
  assert.equal(r.letterboxed, true);
});

test('cover fills and crops', () => {
  const r = fitRect(post, story, 'cover');
  assert.equal(r.h, 1920);
  assert.ok(Math.abs(r.w - 1536) < 1e-9);
  assert.ok(Math.abs(r.x - -228) < 1e-9);
  assert.equal(r.letterboxed, false);
});

test('blur places the flyer like contain', () => {
  assert.deepEqual(fitRect(post, story, 'blur'), fitRect(post, story, 'contain'));
});

test('stretch fills exactly', () => {
  assert.deepEqual(fitRect(post, story, 'stretch'), { x: 0, y: 0, w: 1080, h: 1920, letterboxed: false });
});

test('same shape means no letterbox', () => {
  const r = fitRect({ w: 540, h: 675 }, post, 'contain');
  assert.equal(r.w, 1080);
  assert.equal(r.letterboxed, false);
  assert.ok(sameAspect({ w: 540, h: 675 }, post));
  assert.ok(!sameAspect(post, story));
});

test('padding keeps space clear on every side', () => {
  const r = fitRect(post, story, 'contain', 60);
  assert.equal(r.x, 60);
  assert.equal(r.w, 960);
  assert.equal(r.h, 1200);
  assert.equal(r.y, 360);
});

test('bad input is refused', () => {
  assert.throws(() => fitRect(post, story, 'zoom'), /Unknown fit/);
  assert.throws(() => fitRect({ w: 0, h: 10 }, story, 'contain'), /no size/);
});
