// Reads copy protected parts of a disc through jellyupload-dvdcss, a small program that dvdcss.sh installs for those who want it.
import { spawn } from 'node:child_process';

const SECTOR = 2048;
const MOST = 64; // sectors at a time
const PATIENCE = 90000; // finding a key can take a while when the drive will not give it

// Returns { read(start, sector, count), close() }, where start is the first sector of the video file, or null when it is not installed.
export async function unlock(path, { program = process.env.JELLYUPLOAD_DVDCSS || '/usr/local/bin/jellyupload-dvdcss', cache, signal } = {}) {
  const child = spawn(program, [path], { stdio: ['pipe', 'pipe', 'ignore'], signal, killSignal: 'SIGKILL', env: { ...process.env, ...(cache && { DVDCSS_CACHE: cache }) } });
  const started = await new Promise((resolve) => { child.once('spawn', () => resolve(true)); child.once('error', () => resolve(false)); });
  child.on('error', () => {});
  if (!started) return null;
  child.stdin.on('error', () => {});
  let data = Buffer.alloc(0);
  let ended = false;
  let wake = () => {};
  child.stdout.on('data', (part) => { data = Buffer.concat([data, part]); wake(); });
  child.on('close', () => { ended = true; wake(); });
  const take = async (size) => {
    const timer = setTimeout(() => child.kill('SIGKILL'), PATIENCE);
    try {
      while (data.length < size) {
        if (ended) throw new Error('The protected part could not be read');
        await new Promise((resolve) => { wake = resolve; });
      }
    } finally { clearTimeout(timer); }
    const part = data.subarray(0, size);
    data = data.subarray(size);
    return part;
  };
  return {
    async read(start, sector, count) {
      const parts = [];
      for (let done = 0; done < count;) {
        child.stdin.write(`${start} ${sector + done} ${Math.min(MOST, count - done)}\n`);
        const got = (await take(4)).readUInt32LE(0);
        if (!got) throw new Error('The protected part could not be read');
        parts.push(await take(got * SECTOR));
        done += got;
      }
      return Buffer.concat(parts);
    },
    close() { child.stdin.end(); },
  };
}
