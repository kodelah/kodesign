import { expect, test } from 'bun:test';
import { parseDevArgs } from './dev';
test('dev arguments default, select directory and validate host/port', () => {
  expect(parseDevArgs([])).toEqual({ dir: process.cwd(), hostname: '127.0.0.1', port: 4321, allowedHosts: [] });
  expect(parseDevArgs(['sample', '--host', '--port', '5000'])).toEqual({ dir: 'sample', hostname: '0.0.0.0', port: 5000, allowedHosts: [] });
  expect(parseDevArgs(['--allow-host', 'box.tail.ts.net', '--allow-host', 'b.example'])).toMatchObject({ allowedHosts: ['box.tail.ts.net', 'b.example'] });
  expect(() => parseDevArgs(['--allow-host'])).toThrow();
  for (const args of [['--port'], ['--port', 'no'], ['--port', '0'], ['--port', '99999'], ['a', 'b'], ['--bad']]) expect(() => parseDevArgs(args)).toThrow();
});

import { runDev, LAN_WARNING } from './dev';

test('--host prints a QR and the warning', async () => {
  const lines: string[] = [];
  const server = await runDev('test/fixtures/kopitiam', { hostname: '0.0.0.0', port: 0, snapshots: false, watch: false, out: l => lines.push(l) });
  try {
    expect(lines.some(l => /[▀▄█]/.test(l))).toBe(true);
    expect(lines.at(-1)).toBe(LAN_WARNING);
    expect(LAN_WARNING).toBe('warning: anyone on this network can read this project\'s files, review.md included, and add review notes');
  } finally { await server.close(); }
});

test('version and help', async () => {
  const run = (...args: string[]) => Bun.spawnSync(['bun', 'bin/kodesign.ts', ...args]);
  const version = run('--version');
  expect(version.exitCode).toBe(0);
  expect(version.stdout.toString().trim()).toBe((await Bun.file('package.json').json()).version);
  const help = run('--help');
  expect(help.exitCode).toBe(0);
  expect(help.stdout.toString()).toContain('usage: kodesign init [dir] | check [dir] | snap [dir] [--force] | dev [dir] [--host] [--port <n>] [--allow-host <name>]');
  expect(run().exitCode).toBe(2);
});
