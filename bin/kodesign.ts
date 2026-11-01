#!/usr/bin/env bun
import { runCheck } from '../src/cli/check';

const [cmd, arg] = Bun.argv.slice(2);
if (cmd === 'check') {
  process.exit(await runCheck(arg ?? process.cwd(), l => console.log(l)));
}
console.error('usage: kodesign check [dir]');
process.exit(2);
