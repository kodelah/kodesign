#!/usr/bin/env bun
import { runCheck } from '../src/cli/check';
import { runInit } from '../src/cli/init';
import { runSnap } from '../src/cli/snap';
import { parseDevArgs, runDev } from '../src/cli/dev';

const USAGE = 'usage: kodesign init [dir] | check [dir] | snap [dir] [--force] | dev [dir] [--host] [--port <n>] [--allow-host <name>]';
const [cmd, ...args] = Bun.argv.slice(2);
if (cmd === '--version' || cmd === '-v') {
  console.log((await import('../package.json')).version);
  process.exit(0);
}
if (cmd === '--help' || cmd === '-h' || cmd === 'help') {
  console.log(USAGE);
  process.exit(0);
}
if (cmd === 'init' && args.length <= 1 && !args[0]?.startsWith('-')) {
  process.exit(runInit(args[0] ?? process.cwd(), l => console.log(l)));
}
if (cmd === 'check' && args.length <= 1) {
  process.exit(await runCheck(args[0] ?? process.cwd(), l => console.log(l)));
}
if (cmd === 'snap' && args.filter(a => a !== '--force').length <= 1 && !args.some(a => a.startsWith('--') && a !== '--force')) {
  const dir = args.find(a => a !== '--force') ?? process.cwd();
  process.exit(await runSnap(dir, l => console.log(l), { force: args.includes('--force') }));
}
if (cmd === 'dev') {
  try {
    const { dir, ...opts } = parseDevArgs(args);
    const server = await runDev(dir, opts);
    const stop = async () => { await server.close(); process.exit(0); };
    process.once('SIGINT', stop); process.once('SIGTERM', stop);
  } catch (e) { console.error((e as Error).message); process.exit(1); }
} else {
console.error(USAGE);
process.exit(2);
}
