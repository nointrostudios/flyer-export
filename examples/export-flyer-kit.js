#!/usr/bin/env node
// Export every template in the No Intro Studios Flyer Kit to social sizes,
// a print PDF and, for the motion templates, MP4 video.
//
//   git clone https://github.com/nointrostudios/flyer-template-kit
//   node examples/export-flyer-kit.js ./flyer-template-kit
import path from 'node:path';
import { existsSync, readdirSync } from 'node:fs';
import { exportFlyer, launchBrowser } from '../src/index.js';

const kit = process.argv[2] || 'flyer-template-kit';
const templates = path.join(kit, 'templates');
if (!existsSync(templates)) {
  console.error(`No templates folder in "${kit}". Usage: node examples/export-flyer-kit.js <path to flyer-template-kit>`);
  process.exit(1);
}

const out = path.resolve('examples/output');
const motion = new Set(['motion-loop', 'tonight-countdown']);
const log = { info: (m) => console.log(m), step() {}, warn: (m) => console.warn(m) };
const browser = await launchBrowser();
try {
  for (const name of readdirSync(templates).sort()) {
    const file = path.join(templates, name, 'index.html');
    if (!existsSync(file)) continue;
    await exportFlyer(file, { sizes: 'social', formats: motion.has(name) ? 'png,mp4' : 'png', fit: 'blur', outDir: out }, { browser, log });
    if (name === 'print-flyer') await exportFlyer(file, { sizes: 'print-4x6', formats: 'pdf', outDir: out }, { browser, log });
  }
} finally {
  await browser.close();
}
console.log(`Done. Files are in ${out}`);
