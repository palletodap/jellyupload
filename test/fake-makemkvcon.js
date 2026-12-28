#!/usr/bin/env node
// Imitates makemkvcon: three episodes, a combined "play all" title and a slow rip.
import fs from 'node:fs';
const [, , ...args] = process.argv;
const at = args.findIndex((a) => a === 'info' || a === 'mkv');
const say = (s) => fs.writeSync(1, `${s}\n`);
if (args[at] === 'info' && process.env.FAKE_SCAN === 'bad') {
  say('MSG:5010,0,0,"Failed to open disc","Failed to open disc"');
} else if (args[at] === 'info' && process.env.FAKE_SCAN === 'key') {
  say('MSG:5021,0,0,"This application version is too old.","This application version is too old."');
  say('MSG:5010,0,0,"Failed to open disc","Failed to open disc"');
} else if (args[at] === 'info') {
  say('CINFO:32,0,"THE_BEAR_S2_D1"');
  (process.env.FAKE_MOVIE ? ['0:33:00'] : ['0:11:00', '0:11:12', '0:10:48', '0:33:00']).forEach((d, i) => { say(`TINFO:${i},9,0,"${d}"`); say(`TINFO:${i},11,0,"1000"`); });
} else if (args[at] === 'mkv' && args[at + 2] === 'all') {
  // All four titles from one opening of the disc. The log tells how often it was opened.
  fs.appendFileSync(`${args[at + 1].replace(/^\w+:/, '')}.log`, 'all\n');
  say('PRGT:3100,0,"Opening DVD disc"');
  say('PRGT:5024,0,"Saving all titles to MKV files"');
  say('MSG:5014,131072,2,"Saving 4 titles","Saving %1 titles into directory %2","4","dir"');
  for (let n = 0; n < 4; n++) {
    say(`PRGC:5057,${n},"Analyzing seamless segments"`);
    say(`PRGC:5017,${n},"Saving to MKV file"`);
    for (let i = 1; i <= 5; i++) { say(`PRGV:0,${Math.round((n + i / 5) * 16384)},65536`); await new Promise((r) => setTimeout(r, 40)); }
    if (n === Number(process.env.FAKE_FAIL ?? -1)) say(`MSG:5003,0,2,"Failed to save title ${n}","Failed to save title %1 to file %2","${n}","x"`);
    else fs.writeFileSync(`${args[at + 3]}/title_t0${n}.mkv`, `rip ${n}`);
  }
  say('MSG:5005,128,1,"4 titles saved","%1 titles saved","4"');
} else if (args[at] === 'mkv') {
  fs.appendFileSync(`${args[at + 1].replace(/^\w+:/, '')}.log`, `${args[at + 2]}\n`);
  if (args[at + 2] === process.env.FAKE_STUCK) { say('PRGV:0,100,65536'); await new Promise((r) => setTimeout(r, 60000)); }
  for (let i = 1; i <= 5; i++) { say(`PRGV:${i},${i * 13107},65536`); await new Promise((r) => setTimeout(r, 40)); }
  if (args[at + 2] === process.env.FAKE_READ) say('MSG:2003,0,3,"Error reading the disc","Error"');
  if (args[at + 2] === process.env.FAKE_FAIL) say('MSG:5004,0,2,"0 titles saved, 1 failed","%1 titles saved, %2 failed","0","1"');
  else fs.writeFileSync(`${args[at + 3]}/title_t0${args[at + 2]}.mkv`, `rip ${args[at + 2]}`);
  if (args[at + 2] !== process.env.FAKE_FAIL) say('MSG:5004,0,2,"1 titles saved","%1 titles saved, %2 failed","1","0"');
}
