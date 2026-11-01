#!/usr/bin/env bun
import { runCheck } from '../src/cli/check';
import { runSnap } from '../src/cli/snap';

const [cmd, ...args] = Bun.argv.slice(2);
if (cmd === 'check' && args.length <= 1) {
  process.exit(await runCheck(args[0] ?? process.cwd(), l => console.log(l)));
}
if (cmd === 'snap' && args.filter(a => a !== '--force').length <= 1 && !args.some(a => a.startsWith('--') && a !== '--force')) {
  const dir = args.find(a => a !== '--force') ?? process.cwd();
  process.exit(await runSnap(dir, l => console.log(l), { force: args.includes('--force') }));
}
console.error('usage: kodesign check [dir] | snap [dir] [--force]');
process.exit(2);
