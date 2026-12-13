// Command-line interface.
import { parseArgs } from 'node:util';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { exportFlyer, launchBrowser, DEFAULTS } from './export.js';
import { describeSizes } from './sizes.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

export const HELP = `flyer-export ${pkg.version}
Turn an HTML flyer into Story, post and print files: PNG, JPG, PDF and MP4.

Usage:
  flyer-export <flyer.html | folder | url> [more...] [options]

Examples:
  flyer-export flyer.html                          PNG at the flyer's own size
  flyer-export flyer.html -s story,post,square     three social sizes
  flyer-export flyer.html -s social -f png,mp4     social sizes, image and video
  flyer-export flyer.html -s print-4x6 -f pdf      print-ready PDF with bleed
  flyer-export flyer.html -s story --fit blur      Story with a blurred background
  flyer-export templates/ -s all                   every flyer in a folder

Options:
  -s, --size <list>      sizes, comma separated (default: native). Run --list-sizes.
  -f, --format <list>    png, jpg, pdf, mp4 (default: png)
  -o, --out <dir>        output folder (default: ./exports)
      --fit <mode>       contain, blur, cover or stretch (default: contain)
      --bg <color>       background around the flyer: auto, transparent (PNG) or any CSS color (default: auto)
      --padding <px>     space kept clear around the flyer, in pixels (default: 0)
      --scale <n>        pixel density for PNG, JPG and MP4, like 2 for retina (default: 1)
      --fps <n>          video frames per second (default: 30)
      --duration <s>     video length in seconds (default: one loop, or 6 for still flyers)
      --poster-time <s>  moment of an animated flyer used for PNG, JPG and PDF (default: middle)
      --selector <css>   which element is the flyer (default: [data-flyer], #flyer, .flyer, else the page)
      --native <WxH>     the flyer's own size, if it can't be detected (like 1080x1350)
      --bleed <in>       bleed on print sizes in inches (default: 0.125)
      --name <name>      base name for output files (one input only)
      --pdf <mode>       vector (sharp text, can be large) or raster (one 300 dpi image) (default: vector)
      --quality <n>      JPG quality 1 to 100 (default: 92)
      --wait <ms>        extra wait after the page loads (default: 250)
      --list-sizes       show every size preset
  -q, --quiet            only print errors
  -h, --help             show this help
  -v, --version          show the version

Docs: ${pkg.homepage}`;

const OPTIONS = {
  size: { type: 'string', short: 's', multiple: true },
  format: { type: 'string', short: 'f', multiple: true },
  out: { type: 'string', short: 'o' },
  fit: { type: 'string' },
  bg: { type: 'string' },
  padding: { type: 'string' },
  scale: { type: 'string' },
  fps: { type: 'string' },
  duration: { type: 'string' },
  'poster-time': { type: 'string' },
  selector: { type: 'string' },
  native: { type: 'string' },
  bleed: { type: 'string' },
  name: { type: 'string' },
  quality: { type: 'string' },
  pdf: { type: 'string' },
  wait: { type: 'string' },
  'list-sizes': { type: 'boolean' },
  quiet: { type: 'boolean', short: 'q' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
};

function num(v, name, { min = -Infinity, max = Infinity } = {}) {
  if (v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`--${name} needs a number${Number.isFinite(min) ? ` from ${min}` : ''}${Number.isFinite(max) ? ` to ${max}` : ''}.`);
  return n;
}

/** Parse command-line arguments into { inputs, options, flags }. */
export function parseCli(argv) {
  const { values: v, positionals } = parseArgs({ args: argv, options: OPTIONS, allowPositionals: true, strict: true });
  const options = {
    sizes: v.size ? v.size.join(',') : undefined,
    formats: v.format ? v.format.join(',') : undefined,
    outDir: v.out,
    fit: v.fit?.toLowerCase(),
    bg: v.bg,
    padding: num(v.padding, 'padding', { min: 0 }),
    scale: num(v.scale, 'scale', { min: 0.1, max: 4 }),
    fps: num(v.fps, 'fps', { min: 1, max: 120 }),
    duration: num(v.duration, 'duration', { min: 0.1, max: 120 }),
    posterTime: num(v['poster-time'], 'poster-time', { min: 0 }),
    selector: v.selector,
    native: v.native,
    bleed: num(v.bleed, 'bleed', { min: 0, max: 1 }),
    name: v.name,
    quality: num(v.quality, 'quality', { min: 1, max: 100 }),
    wait: num(v.wait, 'wait', { min: 0 }),
    pdf: v.pdf?.toLowerCase(),
  };
  return { inputs: positionals, options, flags: { listSizes: !!v['list-sizes'], quiet: !!v.quiet, help: !!v.help, version: !!v.version } };
}

/** Expand folders into the HTML flyers inside them (index.html files, or any .html). */
export function collectInputs(inputs) {
  const out = [];
  for (const input of inputs) {
    if (/^(https?|file|data):/i.test(input) || !existsSync(input) || !statSync(input).isDirectory()) { out.push(input); continue; }
    const found = [];
    const walk = (dir, depth) => {
      for (const ent of readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
        if (ent.name.startsWith('.') || ent.name === 'node_modules' || ent.name === 'exports') continue;
        const p = path.join(dir, ent.name);
        if (ent.isDirectory() && depth < 3) walk(p, depth + 1);
        else if (ent.isFile() && /\.html?$/i.test(ent.name)) found.push(p);
      }
    };
    walk(input, 0);
    // In a folder of template folders, take each folder's index.html and skip the top gallery page.
    const nested = found.filter((f) => path.dirname(f) !== path.resolve(input) && path.dirname(f) !== input);
    out.push(...(nested.length ? nested.filter((f) => /index\.html?$/i.test(f) || !found.some((g) => g !== f && path.dirname(g) === path.dirname(f) && /index\.html?$/i.test(g))) : found));
  }
  return out;
}

export async function main(argv = process.argv.slice(2)) {
  let parsed;
  try {
    parsed = parseCli(argv);
  } catch (e) {
    console.error(`flyer-export: ${e.message}\nRun flyer-export --help for usage.`);
    return 2;
  }
  const { inputs, options, flags } = parsed;
  if (flags.version) { console.log(pkg.version); return 0; }
  if (flags.listSizes) { console.log(describeSizes()); return 0; }
  if (flags.help || inputs.length === 0) { console.log(HELP); return flags.help ? 0 : 2; }

  const files = collectInputs(inputs);
  if (!files.length) { console.error('flyer-export: no HTML files found.'); return 1; }
  if (options.name && files.length > 1) { console.error('flyer-export: --name works with one input only.'); return 2; }

  const log = flags.quiet
    ? { info() {}, step() {}, warn() {} }
    : {
      info: (m) => console.log(m),
      step: (m) => { if (process.stderr.isTTY) process.stderr.write(`\r  ${m}\x1b[K`); },
      warn: (m) => console.warn(`  warning: ${m}`),
    };
  const clearLine = () => { if (!flags.quiet && process.stderr.isTTY) process.stderr.write('\r\x1b[K'); };

  let browser;
  let failed = 0, written = 0;
  try {
    browser = await launchBrowser(options);
    for (const file of files) {
      try {
        const res = await exportFlyer(file, options, {
          browser,
          log: { ...log, info: (m) => { clearLine(); log.info(m); } },
        });
        clearLine();
        written += res.length;
      } catch (e) {
        clearLine();
        failed++;
        console.error(`flyer-export: ${file}: ${e.message}`);
      }
    }
  } catch (e) {
    console.error(`flyer-export: ${e.message}`);
    return 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
  if (!flags.quiet) console.log(`Done: ${written} file${written === 1 ? '' : 's'} in ${path.resolve(options.outDir || DEFAULTS.outDir)}${failed ? `, ${failed} flyer${failed === 1 ? '' : 's'} failed` : ''}.`);
  return failed ? 1 : 0;
}

export const isMain = (meta) => process.argv[1] && fileURLToPath(meta.url) === path.resolve(process.argv[1]);
