// Preview images for Jellyfin's timeline ("trickplay"), in the form Jellyfin itself saves next to a video:
// "Name.trickplay/320 - 10x10/0.jpg", where every file holds 10 x 10 images, 10 seconds apart.
import { spawn } from 'node:child_process';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';

export const FOLDER = '320 - 10x10';
export const trickplayDir = (path) => `${path.replace(/\.[^./]+$/, '')}.trickplay/${FOLDER}`;

// Returns the number of files made. Only key frames are read, which is much faster and accurate enough.
export async function makeTrickplay(source, dir, signal) {
  await fs.rm(dir, { recursive: true, force: true });
  await fs.mkdir(dir, { recursive: true });
  const args = ['-n', '10', 'ffmpeg', '-v', 'error', '-nostdin', '-skip_frame', 'nokey', '-i', source, '-map', '0:v:0',
    '-vf', 'fps=1/10,yadif=deint=interlaced,scale=320:trunc(320/dar/2)*2,setsar=1,format=yuvj420p,tile=10x10', '-q:v', '4', '-start_number', '0', join(dir, '%d.jpg')];
  await new Promise((resolve, reject) => {
    let message = '';
    const child = spawn('nice', args, { stdio: ['ignore', 'ignore', 'pipe'], signal, killSignal: 'SIGKILL' });
    child.stderr.setEncoding('utf8').on('data', (d) => { message = (message + d).slice(-500); });
    child.on('error', reject);
    child.on('close', (code) => (code ? reject(new Error(message.trim() || `ffmpeg stopped with ${code}`)) : resolve()));
  });
  const { length } = await fs.readdir(dir);
  if (!length) throw new Error('No images were made');
  return length;
}
