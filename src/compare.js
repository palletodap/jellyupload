// Short clips with the original and the copy next to each other in one video, so that they can never get out of step.
import { execFile, spawn } from 'node:child_process';
import { join } from 'node:path';

const PLACES = [0.2, 0.4, 0.6, 0.8]; // of the film
const LENGTH = 6; // seconds
const W = 64;
const H = 48;
const nice = ['-n', '15', 'ffmpeg', '-v', 'error', '-nostdin', '-y'];

// The frames as tiny grey pictures, to see which ones belong together.
function small(path, at, filter, signal) {
  return new Promise((resolve, reject) => {
    const child = spawn('nice', [...nice, '-ss', String(at), '-t', '3', '-i', path, '-an', '-sn', '-vf', `${filter}scale=${W}:${H}:flags=area,format=gray`, '-fps_mode', 'passthrough', '-f', 'rawvideo', 'pipe:1'], { signal, killSignal: 'SIGKILL', stdio: ['ignore', 'pipe', 'ignore'] });
    const parts = [];
    child.stdout.on('data', (d) => parts.push(d));
    child.on('error', reject);
    child.on('close', (code) => {
      const all = Buffer.concat(parts);
      if (code) reject(new Error(`ffmpeg stopped with ${code}`));
      else resolve(Array.from({ length: Math.floor(all.length / W / H) }, (_, n) => all.subarray(n * W * H, (n + 1) * W * H)));
    });
  });
}
// How many frames to leave out of each, so that the first ones are the same picture. The two files do not count time quite alike.
export function align(a, b) {
  let best = { skip: [0, 0], sum: Infinity };
  for (const shift of [0, 1, -1, 2, -2, 3, -3]) {
    const skip = [Math.max(0, shift), Math.max(0, -shift)];
    const count = Math.min(a.length - skip[0], b.length - skip[1]);
    if (count < 5) continue;
    let sum = 0;
    for (let n = 0; n < count; n++) {
      const [x, y] = [a[n + skip[0]], b[n + skip[1]]];
      for (let i = 0; i < x.length; i++) sum += (x[i] - y[i]) ** 2;
    }
    if (sum / count < best.sum) best = { skip, sum: sum / count };
  }
  return best.skip;
}
// Makes compare-0.mp4 and so on in `folder`, and returns where in the film they are, in seconds. `filter` is what the original
// went through before it was compressed, which is also what it takes to show a DVD on a screen.
export async function compareClips({ source, copy, folder, filter, seconds, rate, signal, onProgress = () => {} }) {
  const places = seconds > 60 ? PLACES.map((p) => Math.round(seconds * p)) : [0];
  for (const [n, at] of places.entries()) {
    const [a, b] = await Promise.all([small(source, at, `${filter},`, signal), small(copy, at, '', signal)]);
    const [first, second] = align(a, b);
    // Frames are counted instead of timed. Rounded times would now and then put two different frames together.
    const same = (skip) => `trim=start_frame=${skip},settb=${rate.split('/').reverse().join('/')},setpts=N,setsar=1`;
    const graph = `[0:v:0]${filter},${same(first)}[a];[1:v:0]${same(second)}[b];[a][b]hstack=shortest=1[v]`;
    await new Promise((resolve, reject) => {
      execFile('nice', [...nice, ...[source, copy].flatMap((path) => ['-ss', String(at), '-t', String(LENGTH), '-i', path]), '-filter_complex', graph, '-map', '[v]', '-fps_mode', 'passthrough', '-an', '-sn', '-map_metadata', '-1', '-map_chapters', '-1',
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '8', '-pix_fmt', 'yuv420p', '-g', '25', '-movflags', '+faststart', join(folder, `compare-${n}.mp4`)], { signal, killSignal: 'SIGKILL' }, (e, out, err) => (e ? reject(err ? new Error(err.trim().split('\n').at(-1)) : e) : resolve()));
    });
    onProgress((n + 1) / places.length);
  }
  return places;
}
