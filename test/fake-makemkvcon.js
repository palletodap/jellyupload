#!/usr/bin/env node
// Imitates makemkvcon: three episodes, a combined "play all" title and a slow rip.
import fs from 'node:fs';
const [, , ...args] = process.argv;
const at = args.findIndex((a) => a === 'info' || a === 'mkv');
const say = (s) => fs.writeSync(1, `${s}\n`);
if (args[at] === 'info') {
  say('CINFO:32,0,"THE_BEAR_S2_D1"');
  ['0:11:00', '0:11:12', '0:10:48', '0:33:00'].forEach((d, i) => { say(`TINFO:${i},9,0,"${d}"`); say(`TINFO:${i},11,0,"1000"`); });
} else if (args[at] === 'mkv') {
  for (let i = 1; i <= 5; i++) { say(`PRGV:${i},${i * 13107},65536`); await new Promise((r) => setTimeout(r, 40)); }
  fs.writeFileSync(`${args[at + 3]}/title_t0${args[at + 2]}.mkv`, `rip ${args[at + 2]}`);
  say('MSG:5004,0,2,"1 titles saved","%1 titles saved, %2 failed","1","0"');
}
