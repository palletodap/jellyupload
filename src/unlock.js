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
      // Everything is asked for at once, so that the drive never waits for the next question.
      const parts = new Map();
      let left = [];
      for (let done = 0; done < count; done += MOST) left.push([done, Math.min(MOST, count - done)]);
      while (left.length) {
        child.stdin.write(left.map(([at, size]) => `${start} ${sector + at} ${size}\n`).join(''));
        const again = [];
        let failed = false;
        for (const [at, size] of left) { // all answers are taken, also after an error, so that the next question gets its own
          const got = (await take(4)).readUInt32LE(0);
          if (got) parts.set(at, await take(got * SECTOR)); else failed = true;
          if (got < size) again.push([at + got, size - got]);
        }
        if (failed) throw new Error('The protected part could not be read');
        left = again;
      }
      return Buffer.concat([...parts].sort(([a], [b]) => a - b).map(([, part]) => part));
    },
    close() { child.stdin.end(); },
  };
}
