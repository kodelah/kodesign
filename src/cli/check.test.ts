import { expect, test } from 'bun:test';
import { mkdtempSync, cpSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runCheck } from './check';

async function run(dir: string) {
  const out: string[] = [];
  const code = await runCheck(dir, l => out.push(l));
  return { code, out };
}

test('valid fixture prints ok and returns 0', async () => {
  const { code, out } = await run('test/fixtures/kopitiam');
  expect(code).toBe(0);
  expect(out).toEqual(['ok: 12 frames, 3 flows, 1 components']);
});

test('broken config prints one line per problem and returns 1', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'kodesign-'));
  cpSync('test/fixtures/kopitiam', dir, { recursive: true });
  const cfg = join(dir, 'kodesign.config.js');
  writeFileSync(cfg, readFileSync(cfg, 'utf8').replace("{ from: 'splash', to: 'menu', label: 'Order now' }", "{ from: 'splash', to: 'zzz' }"));
  const { code, out } = await run(dir);
  expect(code).toBe(1);
  expect(out).toEqual(["groups[0].flows[0].edges[0]: unknown view 'zzz' in flow 'order'"]);
});

test('missing config prints one line and returns 1', async () => {
  const { code, out } = await run('test/fixtures/nope');
  expect(code).toBe(1);
  expect(out.length).toBe(1);
  expect(out[0].startsWith('kodesign.config.js:')).toBe(true);
  expect(out[0]).not.toContain('\n    at ');
  expect(out[0]).not.toContain('?t=');
});
