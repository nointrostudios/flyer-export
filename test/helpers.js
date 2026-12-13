import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';

/** Read pixel colors from an image file, using the browser to decode it. */
export async function pixels(browser, file, points) {
  const buf = await readFile(file);
  const type = file.endsWith('.jpg') ? 'jpeg' : 'png';
  const page = await browser.newPage();
  try {
    return await page.evaluate(async (src, pts) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth; c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0);
      return pts.map(([x, y]) => Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3)));
    }, `data:image/${type};base64,${buf.toString('base64')}`, points);
  } finally {
    await page.close();
  }
}

/** True when two RGB colors are within a small distance. */
export function near(a, b, tol = 24) {
  return a.every((v, i) => Math.abs(v - b[i]) <= tol);
}

/** Frame count and duration of a video, or null when ffprobe isn't available. */
export function probe(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-count_frames',
    '-show_entries', 'stream=nb_read_frames,width,height:format=duration', '-of', 'json', file], { encoding: 'utf8' });
  if (r.status !== 0) return null;
  const j = JSON.parse(r.stdout);
  return { frames: +j.streams[0].nb_read_frames, width: j.streams[0].width, height: j.streams[0].height, duration: +j.format.duration };
}
