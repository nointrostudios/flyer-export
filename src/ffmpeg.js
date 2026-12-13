// Finding and running ffmpeg for MP4 output.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';

let cached;

/**
 * Find an ffmpeg binary: the FFMPEG_PATH environment variable, then the
 * ffmpeg-static package (installed with flyer-export by default), then
 * "ffmpeg" on the PATH.
 * @returns {Promise<string|null>}
 */
export async function findFfmpeg() {
  if (cached !== undefined) return cached;
  const candidates = [];
  if (process.env.FFMPEG_PATH) candidates.push(process.env.FFMPEG_PATH);
  try {
    const mod = await import('ffmpeg-static');
    if (mod.default) candidates.push(mod.default);
  } catch { /* optional */ }
  candidates.push('ffmpeg');
  for (const c of candidates) {
    if (c !== 'ffmpeg' && !existsSync(c)) continue;
    const r = spawnSync(c, ['-hide_banner', '-version'], { stdio: 'ignore' });
    if (r.status === 0) return (cached = c);
  }
  return (cached = null);
}

/**
 * Start an ffmpeg process that reads images on stdin and writes an H.264 MP4
 * that plays on phones and in Instagram, TikTok and browsers.
 */
export function startEncoder(ffmpeg, { fps, out, crf = 18, frameFormat = 'png' }) {
  const args = [
    '-hide_banner', '-loglevel', 'error', '-y',
    '-f', 'image2pipe', '-framerate', String(fps),
    '-c:v', frameFormat === 'jpeg' ? 'mjpeg' : 'png',
    '-i', '-',
    // H.264 needs an even width and height: trim one pixel if needed.
    '-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-profile:v', 'high',
    '-crf', String(crf), '-preset', 'medium', '-r', String(fps),
    '-movflags', '+faststart',
    out,
  ];
  const proc = spawn(ffmpeg, args, { stdio: ['pipe', 'ignore', 'pipe'] });
  let stderr = '';
  proc.stderr.on('data', (d) => { stderr += d; });
  const done = new Promise((resolve, reject) => {
    proc.on('error', reject);
    proc.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg failed (exit ${code}): ${stderr.trim()}`))));
  });
  return {
    async write(buf) {
      if (!proc.stdin.write(buf)) await new Promise((r) => proc.stdin.once('drain', r));
    },
    async end() { proc.stdin.end(); await done; },
    abort() { try { proc.kill('SIGKILL'); } catch { /* gone */ } },
  };
}
